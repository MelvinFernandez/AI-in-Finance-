import { formatCurrency, formatSignedPercent } from "@/lib/portfolioMath";
import { validateExplanationAgainstHoldings } from "@/lib/reportValidation";
import type { ChatRequest, ExplanationRequest, PortfolioHolding } from "@/types/portfolio";

const prohibitedTerms = [
  "buy",
  "sell",
  "hold",
  "rebalance",
  "overweight",
  "underweight",
  "price target",
  "guaranteed",
  "should invest",
  "recommend",
  "allocation change",
  "increase position",
  "decrease position"
];

const prohibitedPatterns = prohibitedTerms.map((term) => ({
  term,
  pattern: new RegExp(`\\b${term.replace(/\s+/g, "\\s+")}\\b`, "i")
}));

function normalizeCompanyName(company: string) {
  return company
    .toLowerCase()
    .replace(/,?\s+(inc\.?|corporation|corp\.?|company|co\.?|plc|ltd\.?)$/i, "")
    .trim();
}

function includesOneOf(text: string, phrases: string[]) {
  const normalizedText = text.toLowerCase();
  return phrases.some((phrase) => normalizedText.includes(phrase.toLowerCase()));
}

function findFocusHolding(payload: ChatRequest) {
  const normalizedQuestion = payload.question.toLowerCase();

  return (
    payload.holdings.find((holding) => {
      const normalizedCompany = normalizeCompanyName(holding.company);
      return (
        normalizedQuestion.includes(holding.ticker.toLowerCase()) ||
        (normalizedCompany.length > 3 && normalizedQuestion.includes(normalizedCompany))
      );
    }) ?? null
  );
}

function contributionPhrases(holding: PortfolioHolding) {
  return holding.contribution >= 0
    ? ["helping the portfolio", "positive contributor", "largest positive contributor"]
    : ["hurting the portfolio", "negative contributor", "largest negative contributor"];
}

export function checkGuardrails(text: string) {
  const flaggedTerms = prohibitedPatterns
    .filter(({ pattern }) => pattern.test(text))
    .map(({ term }) => term);

  return {
    safe: flaggedTerms.length === 0,
    flaggedTerms
  };
}

export function buildAdvisoryLanguageCriteria(flaggedTerms: string[]) {
  if (flaggedTerms.length === 0) {
    return [];
  }

  return [
    `remove advisory or recommendation language such as: ${flaggedTerms.join(", ")}`
  ];
}

export const advisoryTerms = prohibitedTerms;

export function checkExplanationQuality(text: string, payload: ExplanationRequest) {
  const missingCriteria: string[] = [];
  const totalReturn = formatSignedPercent(payload.summary.totalDailyReturn);
  const totalValue = formatCurrency(payload.summary.totalPortfolioValue);
  const totalDollarChange = formatCurrency(Math.abs(payload.summary.totalDollarChange));

  if (!includesOneOf(text, [totalReturn, payload.summary.totalDailyReturn.toFixed(2)])) {
    missingCriteria.push(`the total portfolio return of ${totalReturn}`);
  }

  if (!includesOneOf(text, [totalValue, payload.summary.totalPortfolioValue.toFixed(2)])) {
    missingCriteria.push(`the total portfolio value of ${totalValue}`);
  }

  if (
    !includesOneOf(text, [
      totalDollarChange,
      Math.abs(payload.summary.totalDollarChange).toFixed(2)
    ])
  ) {
    missingCriteria.push("the total dollar change");
  }

  if (
    !includesOneOf(text, [
      payload.summary.topNegativeContributor.ticker,
      payload.summary.topNegativeContributor.company
    ])
  ) {
    missingCriteria.push(
      `the top negative contributor ${payload.summary.topNegativeContributor.ticker}`
    );
  }

  if (
    !includesOneOf(text, [
      payload.summary.topPositiveContributor.ticker,
      payload.summary.topPositiveContributor.company
    ])
  ) {
    missingCriteria.push(
      `the top positive contributor ${payload.summary.topPositiveContributor.ticker}`
    );
  }

  if (
    !includesOneOf(text, [
      "main explanation",
      "top drivers",
      "most important headlines",
      "limitations"
    ])
  ) {
    missingCriteria.push("the report structure with explanation, drivers, headlines, and limitations");
  }

  if (!includesOneOf(text, ["confirmed", "what is known", "inferred"])) {
    if (!includesOneOf(text, ["confidence", "unclear", "limitations"])) {
      missingCriteria.push("clear separation between what is confirmed and what is inferred");
    }
  }

  if (
    !includesOneOf(text, [
      "confidence and limitations",
      "confidence:",
      "limitation",
      "uncertain",
      "missing",
      "headline only",
      "not enough article level evidence"
    ])
  ) {
    missingCriteria.push("a limitation or uncertainty statement");
  }

  if (
    includesOneOf(text, ["positive market sentiment", "negative market sentiment"]) &&
    !includesOneOf(text, ["earnings", "analyst", "rates", "yield", "sector", "macro", "ai", "cloud"])
  ) {
    missingCriteria.push("replace generic sentiment language with concrete company, sector, or macro context");
  }

  const directionalCheck = validateExplanationAgainstHoldings(text, payload);
  missingCriteria.push(...directionalCheck.issues);

  return {
    passes: missingCriteria.length === 0,
    missingCriteria
  };
}

export function checkChatAnswerQuality(text: string, payload: ChatRequest) {
  const missingCriteria: string[] = [];
  const focusHolding = findFocusHolding(payload);

  if (!focusHolding) {
    if (
      !includesOneOf(text, [
        formatSignedPercent(payload.summary.totalDailyReturn),
        payload.summary.topPositiveContributor.ticker,
        payload.summary.topNegativeContributor.ticker
      ])
    ) {
      missingCriteria.push("a direct answer tied to the portfolio move or main contributors");
    }

    if (!includesOneOf(text, ["confirmed", "best explanation", "unclear", "confidence"])) {
      missingCriteria.push("the compact direct-answer structure with confirmed facts, explanation, and confidence");
    }

    return {
      passes: missingCriteria.length === 0,
      missingCriteria
    };
  }

  if (!includesOneOf(text, [focusHolding.ticker, focusHolding.company])) {
    missingCriteria.push(`${focusHolding.ticker} by name`);
  }

  if (
    !includesOneOf(text, [
      formatSignedPercent(focusHolding.dailyReturn),
      focusHolding.dailyReturn.toFixed(2)
    ])
  ) {
    missingCriteria.push(`${focusHolding.ticker}'s exact daily stock move`);
  }

  if (
    !includesOneOf(text, [
      formatSignedPercent(focusHolding.contribution),
      focusHolding.contribution.toFixed(2),
      ...contributionPhrases(focusHolding)
    ])
  ) {
    missingCriteria.push(`${focusHolding.ticker}'s effect on the portfolio`);
  }

  if (
    !includesOneOf(text, [
      "confirmed",
      "best explanation",
      "unclear",
      "confidence"
    ])
  ) {
    missingCriteria.push("the direct-answer, confirmed, explanation, unclear, and confidence structure");
  }

  if (
    !includesOneOf(text, [
      "earnings",
      "analyst",
      "guidance",
      "ai",
      "cloud",
      "enterprise software",
      "regulation",
      "product",
      "lawsuit",
      "supply chain",
      "broader market",
      "sector",
      "rates",
      "Treasury yields",
      "Nasdaq"
    ])
  ) {
    missingCriteria.push(
      `${focusHolding.ticker}'s main company-specific news or the broader market context affecting it`
    );
  }

  if (
    includesOneOf(text, ["positive market sentiment", "negative market sentiment"]) &&
    !includesOneOf(text, ["earnings", "analyst", "rates", "yield", "cloud", "ai", "nasdaq"])
  ) {
    missingCriteria.push("replace generic sentiment language with a specific driver");
  }

  return {
    passes: missingCriteria.length === 0,
    missingCriteria
  };
}
