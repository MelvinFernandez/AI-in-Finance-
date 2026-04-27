import { portfolioCompanyKeywords } from "./mockData";
import {
  dailyReturnMatchesQuote,
  formatCurrency,
  formatSignedCurrency,
  formatSignedPercent,
  getDirectionWord,
  getImpactWord
} from "./portfolioMath";
import type {
  AnalystConfidence,
  ChatEvidenceSelection,
  ChatIntent,
  ChatQuestionRoute,
  ChatRequest,
  ConfidenceLevel,
  EvidenceHeadline,
  ExplanationRequest,
  HoldingEvidencePacket,
  NewsArticle,
  PortfolioHolding,
  StructuredAnalystAnswer
} from "../types/portfolio";

function normalizeCompanyName(company: string) {
  return company
    .toLowerCase()
    .replace(/,?\s+(inc\.?|corporation|corp\.?|company|co\.?|plc|ltd\.?)$/i, "")
    .trim();
}

function compareConfidence(left: AnalystConfidence, right: AnalystConfidence) {
  const order = {
    low: 0,
    medium: 1,
    high: 2
  } satisfies Record<AnalystConfidence, number>;

  return order[left] - order[right];
}

function normalizeConfidence(value?: string | ConfidenceLevel | null): AnalystConfidence {
  switch ((value ?? "").toString().toLowerCase()) {
    case "high":
      return "high";
    case "medium":
      return "medium";
    default:
      return "low";
  }
}

function buildQuestionText(question: string) {
  return question.toLowerCase();
}

function buildHoldingTerms(holding: PortfolioHolding) {
  const companyTerms = portfolioCompanyKeywords[holding.ticker] ?? [];
  return [
    holding.ticker.toLowerCase(),
    normalizeCompanyName(holding.company),
    ...companyTerms.map((term) => term.toLowerCase())
  ];
}

export function findFocusHolding(question: string, holdings: PortfolioHolding[]) {
  const normalizedQuestion = buildQuestionText(question);

  return (
    holdings.find((holding) =>
      buildHoldingTerms(holding).some(
        (term) => term.length > 2 && normalizedQuestion.includes(term)
      )
    ) ?? null
  );
}

export function routeChatQuestion(
  question: string,
  holdings: PortfolioHolding[]
): ChatQuestionRoute {
  const normalizedQuestion = buildQuestionText(question);
  const focusHolding = findFocusHolding(question, holdings);

  let intent: ChatIntent = "general";

  if (
    normalizedQuestion.includes("what does contribution mean") ||
    normalizedQuestion.includes("what is contribution") ||
    normalizedQuestion.includes("contribution to return")
  ) {
    intent = "contribution_explainer";
  } else if (
    normalizedQuestion.includes("hurt me most") ||
    normalizedQuestion.includes("biggest drag") ||
    normalizedQuestion.includes("hurt the most")
  ) {
    intent = "top_hurt";
  } else if (
    normalizedQuestion.includes("helped me most") ||
    normalizedQuestion.includes("help me most") ||
    normalizedQuestion.includes("best contributor")
  ) {
    intent = "top_help";
  } else if (
    normalizedQuestion.includes("portfolio move") ||
    normalizedQuestion.includes("why did my portfolio move") ||
    normalizedQuestion.includes("why did the portfolio move")
  ) {
    intent = "portfolio_move";
  } else if (
    normalizedQuestion.includes("headline") ||
    normalizedQuestion.includes("headlines mattered") ||
    normalizedQuestion.includes("news mattered")
  ) {
    intent = "headlines";
  } else if (focusHolding) {
    intent = "ticker";
  }

  return {
    intent,
    focusTicker: focusHolding?.ticker ?? null
  };
}

function articleToEvidenceHeadline(article: NewsArticle): EvidenceHeadline {
  return {
    headline: article.title,
    source: article.source,
    date: article.publishedAt,
    relevance: normalizeConfidence(article.relevanceLabel),
    whyItMatters:
      article.whyItMatters ??
      (article.category === "Company-specific"
        ? "Company-specific evidence connected to the holding."
        : article.category === "Sector"
          ? "Sector backdrop relevant to the stock move."
          : "Broader market context relevant to the stock move."),
    url: article.url,
    olderContext: article.olderContext
  };
}

function formatContextFromArticles(
  articles: NewsArticle[],
  fallbackLines: string[],
  fallbackLabel: string
) {
  if (articles.length === 0) {
    return fallbackLines.slice(0, 2).join(" ") || fallbackLabel;
  }

  return articles
    .slice(0, 2)
    .map((article) => {
      const base = `${article.source}: ${article.title}`;
      return article.olderContext ? `${base} (older context).` : `${base}.`;
    })
    .join(" ");
}

function verifyContributionMath(holding: PortfolioHolding) {
  const computedContribution = Number(((holding.weight * holding.dailyReturn) / 100).toFixed(2));
  return Math.abs(computedContribution - holding.contribution) <= 0.05;
}

function verifyPriceMove(holding: PortfolioHolding) {
  if (!Number.isFinite(holding.currentPrice) || !Number.isFinite(holding.previousClose)) {
    return false;
  }

  const computedDailyReturn = Number(dailyReturnMatchesQuote(holding).toFixed(2));
  return Math.abs(computedDailyReturn - holding.dailyReturn) <= 0.05;
}

function filterArticlesForTicker(payload: ExplanationRequest, ticker: string) {
  return (payload.newsArticles ?? []).filter(
    (article) => article.relatedTicker === ticker || article.matchedSignals?.includes(ticker)
  );
}

function pickCategoryArticles(
  articles: NewsArticle[],
  category: NewsArticle["category"],
  limit: number,
  ticker?: string
) {
  return articles
    .filter((article) => {
      if (article.category !== category) {
        return false;
      }

      if (ticker && category === "Company-specific") {
        return article.relatedTicker === ticker;
      }

      return true;
    })
    .slice(0, limit);
}

function buildMainLimitation(
  packet: {
    priceMoveVerified: boolean;
    contributionMathVerified: boolean;
    directCatalystFound: boolean;
    usingFallbackData: boolean;
    topCompanyArticles: NewsArticle[];
    topSectorArticles: NewsArticle[];
    topMacroArticles: NewsArticle[];
  }
) {
  if (!packet.priceMoveVerified || !packet.contributionMathVerified) {
    return "The price move or contribution math could not be fully verified from the inputs.";
  }

  if (packet.usingFallbackData) {
    return "Some quote or news inputs are still using fallback data, so confidence should stay below high.";
  }

  if (!packet.directCatalystFound && packet.topCompanyArticles.length === 0) {
    return "The price move is confirmed, but the available headlines do not point to one clear company catalyst.";
  }

  if (!packet.directCatalystFound) {
    return "The price move is confirmed, but the articles do not prove one single catalyst, so part of the explanation is inferred.";
  }

  if (packet.topSectorArticles.length === 0 && packet.topMacroArticles.length === 0) {
    return "There is company-specific context, but the broader sector and macro backdrop is thin.";
  }

  if (packet.topCompanyArticles.some((article) => article.olderContext)) {
    return "The closest company-specific evidence includes older context, not just same-day catalysts.";
  }

  return "Even strong same-day evidence does not prove the exact intraday attribution of every move.";
}

export function buildHoldingEvidencePacket(
  payload: ExplanationRequest,
  ticker: string
): HoldingEvidencePacket | null {
  const holding = payload.holdings.find((candidate) => candidate.ticker === ticker);

  if (!holding) {
    return null;
  }

  const tickerArticles = filterArticlesForTicker(payload, ticker);
  const topCompanyArticles = pickCategoryArticles(tickerArticles, "Company-specific", 3, ticker);
  const topSectorArticles = pickCategoryArticles(payload.newsArticles ?? [], "Sector", 2);
  const topMacroArticles = pickCategoryArticles(payload.newsArticles ?? [], "Macro", 2);
  const priceMoveVerified = verifyPriceMove(holding);
  const contributionMathVerified = verifyContributionMath(holding);
  const directCatalystFound = topCompanyArticles.some(
    (article) =>
      article.directMoveEvidence ||
      article.evidenceStrength === "High"
  );
  const usingFallbackData = Boolean(
    payload.usingDemoQuotes || payload.usingDemoNews || payload.validationReport?.passed === false
  );
  const supportingContext = topSectorArticles.length > 0 || topMacroArticles.length > 0;
  const anyRelevantEvidence =
    topCompanyArticles.length > 0 || topSectorArticles.length > 0 || topMacroArticles.length > 0;

  let confidence: AnalystConfidence = "low";

  if (
    priceMoveVerified &&
    contributionMathVerified &&
    directCatalystFound &&
    supportingContext &&
    !usingFallbackData
  ) {
    confidence = "high";
  } else if (priceMoveVerified && contributionMathVerified && anyRelevantEvidence) {
    confidence = "medium";
  }

  return {
    ticker: holding.ticker,
    companyName: holding.company,
    currentPrice: holding.currentPrice,
    previousClose: holding.previousClose,
    dailyReturn: holding.dailyReturn,
    portfolioWeight: holding.weight,
    contributionToPortfolioReturn: holding.contribution,
    sector: holding.sector,
    sectorContext: formatContextFromArticles(
      topSectorArticles,
      payload.marketContext.sector,
      "Sector context is limited."
    ),
    marketContext: formatContextFromArticles(
      topMacroArticles,
      payload.marketContext.macro,
      "Macro context is limited."
    ),
    topCompanyArticles: topCompanyArticles.map(articleToEvidenceHeadline),
    topSectorArticles: topSectorArticles.map(articleToEvidenceHeadline),
    topMacroArticles: topMacroArticles.map(articleToEvidenceHeadline),
    directCatalystFound,
    confidence,
    mainLimitation: buildMainLimitation({
      priceMoveVerified,
      contributionMathVerified,
      directCatalystFound,
      usingFallbackData,
      topCompanyArticles,
      topSectorArticles,
      topMacroArticles
    }),
    priceMoveVerified,
    contributionMathVerified
  };
}

export function buildHoldingEvidencePackets(payload: ExplanationRequest) {
  return payload.holdings
    .map((holding) => buildHoldingEvidencePacket(payload, holding.ticker))
    .filter((packet): packet is HoldingEvidencePacket => packet !== null);
}

export function buildTopHeadlines(payload: ExplanationRequest, limit = 6) {
  return (payload.newsArticles ?? []).slice(0, limit).map(articleToEvidenceHeadline);
}

function summarizeLatestExplanation(explanation?: string | null) {
  if (!explanation) {
    return "No full report summary is available yet.";
  }

  return explanation
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 6)
    .join(" ");
}

function buildRelevantPortfolioData(
  payload: ExplanationRequest,
  route: ChatQuestionRoute,
  focusHolding: HoldingEvidencePacket | null
) {
  if (route.intent === "ticker" && focusHolding) {
    return [
      `Portfolio value ${formatCurrency(payload.summary.totalPortfolioValue)}`,
      `Portfolio daily return ${formatSignedPercent(payload.summary.totalDailyReturn)}`,
      `${focusHolding.ticker} daily move ${formatSignedPercent(focusHolding.dailyReturn)}`,
      `${focusHolding.ticker} contribution ${formatSignedPercent(focusHolding.contributionToPortfolioReturn)}`
    ].join(" | ");
  }

  return [
    `Portfolio value ${formatCurrency(payload.summary.totalPortfolioValue)}`,
    `Portfolio daily return ${formatSignedPercent(payload.summary.totalDailyReturn)}`,
    `Dollar change ${formatSignedCurrency(payload.summary.totalDollarChange)}`,
    `Top positive contributor ${payload.summary.topPositiveContributor.ticker} ${formatSignedPercent(payload.summary.topPositiveContributor.contribution)}`,
    `Top negative contributor ${payload.summary.topNegativeContributor.ticker} ${formatSignedPercent(payload.summary.topNegativeContributor.contribution)}`
  ].join(" | ");
}

function buildSelectionHeadlines(
  payload: ExplanationRequest,
  route: ChatQuestionRoute,
  focusHolding: HoldingEvidencePacket | null
) {
  if (!focusHolding) {
    return buildTopHeadlines(payload, 6);
  }

  return [
    ...focusHolding.topCompanyArticles.slice(0, 3),
    ...focusHolding.topSectorArticles.slice(0, 2),
    ...focusHolding.topMacroArticles.slice(0, 2)
  ].slice(0, 6);
}

export function buildChatEvidenceSelection(payload: ChatRequest): ChatEvidenceSelection {
  const initialRoute = routeChatQuestion(payload.question, payload.holdings);
  const holdingEvidence = payload.holdingEvidence ?? buildHoldingEvidencePackets(payload);
  const evidenceByTicker = new Map(holdingEvidence.map((packet) => [packet.ticker, packet]));
  const topContributorEvidence = [...holdingEvidence]
    .sort(
      (left, right) =>
        Math.abs(right.contributionToPortfolioReturn) - Math.abs(left.contributionToPortfolioReturn)
    )
    .slice(0, 3);

  let route = initialRoute;

  if (route.intent === "top_hurt") {
    route = {
      intent: route.intent,
      focusTicker: payload.summary.topNegativeContributor.ticker
    };
  } else if (route.intent === "top_help") {
    route = {
      intent: route.intent,
      focusTicker: payload.summary.topPositiveContributor.ticker
    };
  }

  const relevantHoldingEvidence = route.focusTicker
    ? evidenceByTicker.get(route.focusTicker) ?? null
    : null;
  const marketContext = relevantHoldingEvidence?.marketContext
    ?? payload.marketContext.macro.slice(0, 2).join(" ");
  const sectorContext = relevantHoldingEvidence?.sectorContext
    ?? payload.marketContext.sector.slice(0, 2).join(" ");

  return {
    route,
    relevantHoldingEvidence,
    topContributorEvidence,
    rankedArticles: buildSelectionHeadlines(payload, route, relevantHoldingEvidence),
    marketContext,
    sectorContext,
    relevantPortfolioData: buildRelevantPortfolioData(payload, route, relevantHoldingEvidence),
    latestReportSummary: summarizeLatestExplanation(payload.explanation)
  };
}

function buildHoldingRole(payload: ExplanationRequest, packet: HoldingEvidencePacket) {
  if (
    packet.ticker === payload.summary.topPositiveContributor.ticker &&
    packet.contributionToPortfolioReturn > 0
  ) {
    return "the largest positive contributor";
  }

  if (
    packet.ticker === payload.summary.topNegativeContributor.ticker &&
    packet.contributionToPortfolioReturn < 0
  ) {
    return "the largest negative contributor";
  }

  return packet.contributionToPortfolioReturn >= 0
    ? "a positive contributor"
    : "a negative contributor";
}

function buildHoldingBestExplanation(packet: HoldingEvidencePacket) {
  const companyHeadline = packet.topCompanyArticles[0];
  const sectorHeadline = packet.topSectorArticles[0];
  const macroHeadline = packet.topMacroArticles[0];

  if (companyHeadline) {
    const supportLines = [sectorHeadline?.headline, macroHeadline?.headline]
      .filter(Boolean)
      .slice(0, 2)
      .join(" ");

    return [
      `${companyHeadline.headline} is the strongest company-specific clue for ${packet.ticker}.`,
      supportLines ? `The broader backdrop is supported by ${supportLines}` : null
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (sectorHeadline || macroHeadline) {
    return [
      sectorHeadline ? `${sectorHeadline.headline} is the clearest sector clue.` : null,
      macroHeadline ? `${macroHeadline.headline} adds the broader market backdrop.` : null
    ]
      .filter(Boolean)
      .join(" ");
  }

  return `The move is confirmed in the price data, but there is no strong recent article evidence to tie ${packet.ticker} to one clear catalyst.`;
}

function buildHoldingUnclear(packet: HoldingEvidencePacket) {
  if (packet.directCatalystFound) {
    return "The headlines help explain the move, but they still do not prove the exact intraday attribution.";
  }

  return "The available articles do not confirm one single catalyst, so the explanation leans on sector and macro context where needed.";
}

function overallConfidenceFromPackets(packets: HoldingEvidencePacket[]) {
  if (packets.length === 0) {
    return "low";
  }

  if (packets.every((packet) => packet.confidence === "high")) {
    return "high";
  }

  if (packets.some((packet) => packet.confidence !== "low")) {
    return "medium";
  }

  return "low";
}

function buildPortfolioBestExplanation(
  payload: ChatRequest,
  topContributorEvidence: HoldingEvidencePacket[]
) {
  const leadPackets = topContributorEvidence.slice(0, 2);

  if (leadPackets.length === 0) {
    return "The portfolio move is confirmed by the price and position data, but the article evidence is thin.";
  }

  const driverCategory = payload.summary.mainDriverCategory.toLowerCase();
  const driverLines = leadPackets.map((packet) => {
    const topCompany = packet.topCompanyArticles[0]?.headline;
    const topSector = packet.topSectorArticles[0]?.headline;
    const topMacro = packet.topMacroArticles[0]?.headline;

    return [
      `${packet.ticker} moved ${formatSignedPercent(packet.dailyReturn)} and contributed ${formatSignedPercent(packet.contributionToPortfolioReturn)}.`,
      topCompany ? `Company clue: ${topCompany}.` : null,
      topSector ? `Sector clue: ${topSector}.` : null,
      topMacro ? `Macro clue: ${topMacro}.` : null
    ]
      .filter(Boolean)
      .join(" ");
  });

  return `The move looks mostly ${driverCategory}, led by ${driverLines.join(" ")}`;
}

function buildPortfolioUnclear(topContributorEvidence: HoldingEvidencePacket[]) {
  if (topContributorEvidence.every((packet) => packet.directCatalystFound)) {
    return "The main contributors have decent supporting evidence, but the exact balance between company-specific and market-wide effects is still partly inferred.";
  }

  return "At least one major contributor lacks a direct confirmed catalyst, so part of the portfolio explanation still depends on sector and macro interpretation.";
}

export function buildDeterministicStructuredChatAnswer(
  payload: ChatRequest,
  selection: ChatEvidenceSelection
): StructuredAnalystAnswer {
  if (selection.route.intent === "contribution_explainer") {
    return {
      directAnswer:
        "Contribution to return means a holding's portfolio weight multiplied by its own daily return, so bigger positions with larger moves matter more.",
      confirmedFacts: [
        `${payload.summary.topPositiveContributor.ticker} contributed ${formatSignedPercent(payload.summary.topPositiveContributor.contribution)} today.`,
        `${payload.summary.topNegativeContributor.ticker} contributed ${formatSignedPercent(payload.summary.topNegativeContributor.contribution)} today.`,
        "The contribution math comes from each holding's current price, previous close, and position size."
      ],
      bestExplanation:
        "Contribution is portfolio math, not a news explanation. It tells you which holdings drove the result, then the news evidence helps explain why those holdings moved.",
      evidenceUsed: [],
      whatIsUnclear:
        "Contribution does not by itself prove the catalyst behind a stock move.",
      confidence: "high",
      limitation:
        "This explains the math concept clearly, but it does not identify a market catalyst on its own."
    };
  }

  if (selection.relevantHoldingEvidence) {
    const packet = selection.relevantHoldingEvidence;
    const role = buildHoldingRole(payload, packet);
    const topEvidence = [
      ...packet.topCompanyArticles.slice(0, 2),
      ...packet.topSectorArticles.slice(0, 1),
      ...packet.topMacroArticles.slice(0, 1)
    ].slice(0, 4);

    return {
      directAnswer: `${packet.ticker} is ${packet.dailyReturn >= 0 ? "up" : "down"} ${Math.abs(packet.dailyReturn).toFixed(2)}% today and is ${getImpactWord(packet.contributionToPortfolioReturn)} the portfolio by ${formatSignedPercent(packet.contributionToPortfolioReturn)}. Right now it is ${role}.`,
      confirmedFacts: [
        `${packet.ticker} is trading at ${formatCurrency(packet.currentPrice)} versus ${formatCurrency(packet.previousClose)} on the previous close.`,
        `${packet.ticker} carries a ${packet.portfolioWeight.toFixed(2)}% portfolio weight.`,
        `${packet.ticker} contributed ${formatSignedPercent(packet.contributionToPortfolioReturn)} to the portfolio's daily return.`,
        packet.topCompanyArticles[0]
          ? `Most relevant company evidence: ${packet.topCompanyArticles[0].source} - ${packet.topCompanyArticles[0].headline}.`
          : `No direct company-specific article made the final evidence set for ${packet.ticker}.`
      ],
      bestExplanation: buildHoldingBestExplanation(packet),
      evidenceUsed: topEvidence,
      whatIsUnclear: buildHoldingUnclear(packet),
      confidence: packet.confidence,
      limitation: packet.mainLimitation
    };
  }

  const overallConfidence = overallConfidenceFromPackets(selection.topContributorEvidence);

  return {
    directAnswer: `Your portfolio is ${payload.summary.totalDailyReturn >= 0 ? "up" : "down"} ${Math.abs(payload.summary.totalDailyReturn).toFixed(2)}% today, or ${formatSignedCurrency(payload.summary.totalDollarChange)}, with ${payload.summary.topPositiveContributor.ticker} helping most and ${payload.summary.topNegativeContributor.ticker} hurting most.`,
    confirmedFacts: [
      `Portfolio value is ${formatCurrency(payload.summary.totalPortfolioValue)}.`,
      `Daily return is ${formatSignedPercent(payload.summary.totalDailyReturn)}.`,
      `${payload.summary.topPositiveContributor.ticker} is the top positive contributor at ${formatSignedPercent(payload.summary.topPositiveContributor.contribution)}.`,
      `${payload.summary.topNegativeContributor.ticker} is the top negative contributor at ${formatSignedPercent(payload.summary.topNegativeContributor.contribution)}.`
    ],
    bestExplanation: buildPortfolioBestExplanation(payload, selection.topContributorEvidence),
    evidenceUsed: selection.rankedArticles.slice(0, 4),
    whatIsUnclear: buildPortfolioUnclear(selection.topContributorEvidence),
    confidence: overallConfidence,
    limitation:
      selection.topContributorEvidence.find((packet) => packet.confidence !== "high")?.mainLimitation
      ?? "The main contributors have decent supporting evidence, but intraday attribution is never perfect."
  };
}

export function renderStructuredAnalystAnswer(answer: StructuredAnalystAnswer) {
  return [
    "Direct answer:",
    answer.directAnswer,
    "",
    "Confirmed:",
    ...(answer.confirmedFacts.length > 0
      ? answer.confirmedFacts.map((fact) => `- ${fact}`)
      : ["- No confirmed facts were returned."]),
    "",
    "Best explanation:",
    answer.bestExplanation,
    "",
    "Unclear:",
    answer.whatIsUnclear,
    "",
    "Confidence:",
    answer.confidence[0].toUpperCase() + answer.confidence.slice(1),
    "",
    "Limitation:",
    answer.limitation
  ].join("\n");
}

function parseEvidenceUsed(value: unknown): EvidenceHeadline[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const headline = "headline" in item && typeof item.headline === "string" ? item.headline : null;
      const source = "source" in item && typeof item.source === "string" ? item.source : null;
      const date = "date" in item && typeof item.date === "string" ? item.date : null;
      const whyItMatters =
        "whyItMatters" in item && typeof item.whyItMatters === "string"
          ? item.whyItMatters
          : null;

      if (!headline || !source || !date || !whyItMatters) {
        return null;
      }

      return {
        headline,
        source,
        date,
        relevance: normalizeConfidence(
          "relevance" in item && typeof item.relevance === "string" ? item.relevance : "low"
        ),
        whyItMatters
      } satisfies EvidenceHeadline;
    })
    .filter((item): item is EvidenceHeadline => item !== null);
}

function extractJsonObject(raw: string) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  return raw.slice(start, end + 1);
}

export function parseStructuredAnalystAnswer(raw: string): StructuredAnalystAnswer | null {
  const candidateJson = extractJsonObject(raw) ?? raw;

  try {
    const parsed = JSON.parse(candidateJson) as Record<string, unknown>;
    const directAnswer =
      typeof parsed.directAnswer === "string" ? parsed.directAnswer.trim() : "";
    const bestExplanation =
      typeof parsed.bestExplanation === "string" ? parsed.bestExplanation.trim() : "";
    const whatIsUnclear =
      typeof parsed.whatIsUnclear === "string" ? parsed.whatIsUnclear.trim() : "";
    const limitation =
      typeof parsed.limitation === "string" ? parsed.limitation.trim() : "";

    if (!directAnswer || !bestExplanation || !whatIsUnclear || !limitation) {
      return null;
    }

    return {
      directAnswer,
      confirmedFacts: Array.isArray(parsed.confirmedFacts)
        ? parsed.confirmedFacts.filter((item): item is string => typeof item === "string")
        : [],
      bestExplanation,
      evidenceUsed: parseEvidenceUsed(parsed.evidenceUsed),
      whatIsUnclear,
      confidence: normalizeConfidence(
        typeof parsed.confidence === "string" ? parsed.confidence : "low"
      ),
      limitation
    };
  } catch {
    return null;
  }
}

function countOtherTickerMentions(text: string, payload: ChatRequest, focusTicker: string) {
  const normalized = text.toLowerCase();
  return payload.holdings.filter(
    (holding) =>
      holding.ticker !== focusTicker &&
      normalized.includes(holding.ticker.toLowerCase())
  ).length;
}

function buildFullAnswerText(answer: StructuredAnalystAnswer) {
  return [
    answer.directAnswer,
    answer.confirmedFacts.join(" "),
    answer.bestExplanation,
    answer.whatIsUnclear,
    answer.limitation
  ].join(" ");
}

function confidenceCeiling(selection: ChatEvidenceSelection) {
  if (selection.relevantHoldingEvidence) {
    return selection.relevantHoldingEvidence.confidence;
  }

  return overallConfidenceFromPackets(selection.topContributorEvidence);
}

export function validateStructuredChatAnswer(
  answer: StructuredAnalystAnswer,
  selection: ChatEvidenceSelection,
  payload: ChatRequest
) {
  const issues: string[] = [];
  const fullText = buildFullAnswerText(answer).toLowerCase();

  if (!answer.directAnswer.trim()) {
    issues.push("The direct answer is empty.");
  }

  if (fullText.includes("here is the reformatted text")) {
    issues.push("The answer should not say 'here is the reformatted text'.");
  }

  if (compareConfidence(answer.confidence, confidenceCeiling(selection)) > 0) {
    issues.push("The answer claims more confidence than the evidence packet allows.");
  }

  if (
    selection.route.intent === "ticker" ||
    selection.route.intent === "top_hurt" ||
    selection.route.intent === "top_help"
  ) {
    const focusTicker = selection.relevantHoldingEvidence?.ticker;

    if (focusTicker && !fullText.includes(focusTicker.toLowerCase())) {
      issues.push(`The answer should name ${focusTicker}.`);
    }

    if (
      focusTicker &&
      (fullText.includes("portfolio value") ||
        countOtherTickerMentions(fullText, payload, focusTicker) >= 3)
    ) {
      issues.push("A ticker-specific answer should stay focused and not repeat the whole portfolio summary.");
    }
  }

  return {
    passes: issues.length === 0,
    issues
  };
}

export const analystAnswerSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    directAnswer: {
      type: "string"
    },
    confirmedFacts: {
      type: "array",
      items: {
        type: "string"
      }
    },
    bestExplanation: {
      type: "string"
    },
    evidenceUsed: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          headline: { type: "string" },
          source: { type: "string" },
          date: { type: "string" },
          relevance: {
            type: "string",
            enum: ["high", "medium", "low"]
          },
          whyItMatters: { type: "string" }
        },
        required: ["headline", "source", "date", "relevance", "whyItMatters"]
      }
    },
    whatIsUnclear: {
      type: "string"
    },
    confidence: {
      type: "string",
      enum: ["high", "medium", "low"]
    },
    limitation: {
      type: "string"
    }
  },
  required: [
    "directAnswer",
    "confirmedFacts",
    "bestExplanation",
    "evidenceUsed",
    "whatIsUnclear",
    "confidence",
    "limitation"
  ]
} as const;

export function buildDriverSummaryLine(packet: HoldingEvidencePacket) {
  const explanation = buildHoldingBestExplanation(packet);
  const evidenceLevel = packet.directCatalystFound ? "Direct company evidence" : "Context-based";

  return `${packet.ticker}: price move ${formatSignedPercent(packet.dailyReturn)} | contribution ${formatSignedPercent(packet.contributionToPortfolioReturn)} | best explanation ${explanation} | evidence level ${evidenceLevel} | confidence ${packet.confidence}.`;
}

export function buildPortfolioMainExplanation(payload: ExplanationRequest, packets: HoldingEvidencePacket[]) {
  const sortedPackets = [...packets].sort(
    (left, right) =>
      Math.abs(right.contributionToPortfolioReturn) - Math.abs(left.contributionToPortfolioReturn)
  );
  const leadPackets = sortedPackets.slice(0, 2);

  if (leadPackets.length === 0) {
    return "The portfolio move is visible in the verified price data, but the article evidence is weak.";
  }

  return [
    `The move looks mostly ${payload.summary.mainDriverCategory.toLowerCase()}.`,
    ...leadPackets.map(
      (packet) =>
        `${packet.ticker} ${getDirectionWord(packet.dailyReturn)} ${Math.abs(packet.dailyReturn).toFixed(2)}% and ${getImpactWord(packet.contributionToPortfolioReturn)} the portfolio by ${formatSignedPercent(packet.contributionToPortfolioReturn)}.`
    )
  ].join(" ");
}

export function buildPortfolioLimitations(packets: HoldingEvidencePacket[]) {
  if (packets.length === 0) {
    return [
      "The price move is confirmed, but the available headlines do not point to one clear catalyst."
    ];
  }

  return Array.from(new Set(packets.map((packet) => packet.mainLimitation))).slice(0, 3);
}
