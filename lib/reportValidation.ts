import {
  dailyReturnMatchesQuote,
  formatSignedPercent,
  getDirectionWord
} from "@/lib/portfolioMath";
import type {
  ExplanationRequest,
  NewsArticle,
  ValidationIssue,
  ValidationReport
} from "@/types/portfolio";

const negativeTerms = ["declined", "fell", "was down", "down", "dropped", "slipped", "lower"];
const positiveTerms = ["rose", "gained", "was up", "up", "jumped", "advanced", "higher"];

function containsAny(text: string, phrases: string[]) {
  const normalized = text.toLowerCase();
  return phrases.some((phrase) => normalized.includes(phrase));
}

function normalizeCompanyName(company: string) {
  return company
    .toLowerCase()
    .replace(/,?\s+(inc\.?|corporation|corp\.?|company|co\.?|plc|ltd\.?)$/i, "")
    .trim();
}

function buildDirectionalPatterns(ticker: string, company: string) {
  const companyRoot = company.replace(/[.,]/g, "");
  return {
    negative: new RegExp(`(${ticker}|${companyRoot}).{0,60}(${negativeTerms.join("|")})`, "i"),
    positive: new RegExp(`(${ticker}|${companyRoot}).{0,60}(${positiveTerms.join("|")})`, "i")
  };
}

export function validateRequestData(payload: ExplanationRequest): ValidationReport {
  const issues: ValidationIssue[] = [];

  for (const holding of payload.holdings) {
    if (!Number.isFinite(holding.currentPrice) || !Number.isFinite(holding.previousClose)) {
      issues.push({
        severity: "error",
        message: `${holding.ticker} is missing current price or previous close data.`
      });
      continue;
    }

    const computedDailyReturn = Number(dailyReturnMatchesQuote(holding).toFixed(2));

    if (Math.abs(computedDailyReturn - holding.dailyReturn) > 0.05) {
      issues.push({
        severity: "error",
        message: `${holding.ticker} daily return does not match current price and previous close.`
      });
    }

    const computedContribution = Number(((holding.weight * holding.dailyReturn) / 100).toFixed(2));

    if (Math.abs(computedContribution - holding.contribution) > 0.05) {
      issues.push({
        severity: "error",
        message: `${holding.ticker} contribution does not match weight times daily return.`
      });
    }
  }

  const staleArticles = (payload.newsArticles ?? []).filter((article) => {
    const ageMs = Date.now() - Date.parse(article.publishedAt);
    return Number.isNaN(ageMs) || ageMs > 14 * 24 * 60 * 60 * 1000;
  });

  if (staleArticles.length > 0) {
    issues.push({
      severity: "warning",
      message: "Some articles are older than the 14-day freshness window."
    });
  }

  const companySpecificCount = (payload.newsArticles ?? []).filter(
    (article) => article.isCompanySpecific
  ).length;

  if ((payload.newsArticles?.length ?? 0) > 0 && companySpecificCount / (payload.newsArticles?.length ?? 1) < 0.5) {
    issues.push({
      severity: "warning",
      message: "Most of the news context is not company-specific to the portfolio."
    });
  }

  const headlineOnlyCount = (payload.newsArticles ?? []).filter(
    (article) => article.contentType === "headline_only"
  ).length;

  const researchQueriesChecked = payload.researchQueriesChecked ?? [];
  const companyResearchAttempted = researchQueriesChecked.some((query) =>
    payload.holdings.some((holding) => {
      const normalizedQuery = query.toLowerCase();
      return (
        normalizedQuery.includes(holding.ticker.toLowerCase()) ||
        normalizedQuery.includes(normalizeCompanyName(holding.company))
      );
    })
  );
  const sectorResearchAttempted = researchQueriesChecked.some((query) =>
    containsAny(query, [
      "sector",
      "software",
      "enterprise software",
      "cloud",
      "semiconductor",
      "nasdaq",
      "tech",
      "technology stocks",
      "mega cap tech",
      "consumer electronics",
      "ev"
    ])
  );
  const macroResearchAttempted = researchQueriesChecked.some((query) =>
    containsAny(query, [
      "fed",
      "fed commentary",
      "treasury",
      "treasury yields",
      "inflation",
      "stock market",
      "rates",
      "earnings season",
      "nasdaq underperformance"
    ])
  );

  if (!companyResearchAttempted || !sectorResearchAttempted || !macroResearchAttempted) {
    issues.push({
      severity: "warning",
      message: "The app did not complete company, sector, and macro research before generating the explanation."
    });
  }

  return {
    passed: !issues.some((issue) => issue.severity === "error"),
    issues,
    articleLevelEvidenceOnly: headlineOnlyCount === (payload.newsArticles?.length ?? 0),
    companyResearchAttempted,
    sectorResearchAttempted,
    macroResearchAttempted
  };
}

export function validateExplanationAgainstHoldings(
  explanation: string,
  payload: ExplanationRequest
) {
  const issues: string[] = [];

  for (const holding of payload.holdings) {
    const patterns = buildDirectionalPatterns(holding.ticker, holding.company);
    const direction = getDirectionWord(holding.dailyReturn);

    if (holding.dailyReturn > 0.05 && patterns.negative.test(explanation)) {
      issues.push(`${holding.ticker} is up ${formatSignedPercent(holding.dailyReturn)}, so the explanation cannot say it declined.`);
    }

    if (holding.dailyReturn < -0.05 && patterns.positive.test(explanation)) {
      issues.push(`${holding.ticker} is down ${formatSignedPercent(holding.dailyReturn)}, so the explanation cannot say it rose.`);
    }

    if (!explanation.toLowerCase().includes(holding.ticker.toLowerCase())) {
      issues.push(`${holding.ticker} is missing from the company-specific section.`);
    }

    if (!explanation.toLowerCase().includes(direction.split(" ")[0])) {
      continue;
    }
  }

  if (!containsAny(explanation, ["confirmed", "inferred"])) {
    issues.push("The explanation should separate confirmed evidence from inferred interpretation.");
  }

  if (!containsAny(explanation, ["research checked", "sources checked", "queries checked"])) {
    issues.push("The explanation should describe what research paths were checked.");
  }

  return {
    passes: issues.length === 0,
    issues
  };
}

export function buildTickerEvidenceStatus(
  payload: ExplanationRequest,
  ticker: string
) {
  const evidencePacket = payload.holdingEvidence?.find(
    (packet) => packet.ticker === ticker
  );

  if (evidencePacket) {
    return {
      ticker,
      priceMovementVerified: evidencePacket.priceMoveVerified,
      companySpecificCatalystFound: evidencePacket.directCatalystFound,
      sectorContextFound: evidencePacket.topSectorArticles.length > 0,
      macroContextFound: evidencePacket.topMacroArticles.length > 0,
      explanationConfidence:
        evidencePacket.confidence === "high"
          ? "High"
          : evidencePacket.confidence === "medium"
            ? "Medium"
            : "Low",
      mainLimitation: evidencePacket.mainLimitation,
      confirmedDrivers: evidencePacket.topCompanyArticles
        .filter((article) => article.relevance === "high")
        .map((article) => article.headline)
        .slice(0, 2),
      inferredDrivers: [
        ...evidencePacket.topSectorArticles.map((article) => article.headline),
        ...evidencePacket.topMacroArticles.map((article) => article.headline)
      ].slice(0, 2)
    };
  }

  const articles = (payload.newsArticles ?? []).filter(
    (article) => article.relatedTicker === ticker || article.matchedSignals?.includes(ticker)
  );
  const sectorContextFound = (payload.newsArticles ?? []).some(
    (article) => article.category === "Sector"
  );
  const macroContextFound = (payload.newsArticles ?? []).some(
    (article) => article.category === "Macro"
  );
  const companySpecificCatalystFound = articles.some(
    (article) => article.category === "Company-specific" && article.evidenceStrength === "High"
  );

  const confirmedDrivers = articles
    .filter(
      (article) =>
        article.category === "Company-specific" && article.evidenceStrength === "High"
    )
    .map((article) => article.title)
    .slice(0, 2);
  const inferredDrivers = articles
    .filter(
      (article) =>
        article.category !== "Company-specific" || article.evidenceStrength !== "High"
    )
    .map((article) => article.title)
    .slice(0, 2);
  const verifiedInputs =
    !payload.usingDemoQuotes &&
    !payload.usingDemoNews &&
    payload.validationReport?.passed !== false;

  return {
    ticker,
    priceMovementVerified: payload.holdings.some((holding) => holding.ticker === ticker),
    companySpecificCatalystFound,
    sectorContextFound,
    macroContextFound,
    explanationConfidence: companySpecificCatalystFound && verifiedInputs
      ? "High"
      : companySpecificCatalystFound || sectorContextFound || macroContextFound
        ? "Medium"
        : "Low",
    mainLimitation: !verifiedInputs
      ? "Some quote or news inputs are still using fallback data, so confidence should stay below high."
      : companySpecificCatalystFound
        ? "Article-level evidence exists, but intraday attribution is still limited."
        : "No article directly links the move to one confirmed catalyst, so part of the explanation is inferred from broader context.",
    confirmedDrivers,
    inferredDrivers
  };
}

export function summarizeArticle(article: NewsArticle) {
  return article.articleSummary ?? article.snippet ?? article.title;
}
