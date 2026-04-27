import { portfolioCompanyKeywords } from "./mockData";
import type {
  ArticleRecencyBucket,
  EvidenceStrength,
  ExplanationRequest,
  NewsArticle,
  NewsCategory,
  NewsRelevanceLabel,
  PortfolioHolding,
  SourceQualityTier
} from "../types/portfolio";

const HIGH_QUALITY_SOURCES = [
  "reuters",
  "bloomberg",
  "cnbc",
  "wall street journal",
  "wsj",
  "marketwatch",
  "yahoo finance",
  "barron's",
  "barrons",
  "sec",
  "investor relations",
  "earnings transcript",
  "earnings call"
];

const MEDIUM_QUALITY_SOURCES = [
  "seeking alpha",
  "benzinga",
  "tipranks",
  "motley fool",
  "zacks",
  "investopedia",
  "investing.com",
  "argus research"
];

const DIRECT_MOVE_TERMS = [
  "shares rise",
  "shares fall",
  "stock today",
  "stock jumps",
  "stock falls",
  "shares jump",
  "shares drop",
  "shares rally",
  "shares sink",
  "gains",
  "slides",
  "slips",
  "drops",
  "surges",
  "falls",
  "rises",
  "down",
  "up"
];

const CATALYST_TERMS = [
  "earnings",
  "guidance",
  "analyst",
  "upgrade",
  "downgrade",
  "ai",
  "cloud",
  "enterprise software",
  "product",
  "launch",
  "regulation",
  "lawsuit",
  "supply chain",
  "revenue growth",
  "data center",
  "iphone",
  "china sales",
  "copilot",
  "deliveries",
  "fed",
  "treasury yields",
  "rates",
  "inflation"
];

const MACRO_SIGNALS = [
  { label: "Federal Reserve", terms: ["federal reserve", "fed", "powell", "fed commentary"] },
  { label: "Treasury yields", terms: ["treasury yield", "treasury yields", "bond yield", "yields"] },
  { label: "rates", terms: ["interest rate", "interest rates", "rate cut", "rate hike"] },
  { label: "inflation", terms: ["inflation", "cpi", "pce"] },
  { label: "Nasdaq", terms: ["nasdaq", "magnificent seven", "mag 7"] },
  { label: "S&P 500", terms: ["s&p 500", "stock market today", "wall street", "broad market"] },
  { label: "earnings season", terms: ["earnings season", "earnings week"] }
];

const SECTOR_SIGNALS = [
  { label: "technology", terms: ["technology stocks", "tech stocks", "mega cap tech", "big tech"] },
  { label: "semiconductors", terms: ["semiconductor", "semiconductor stocks", "chip stocks", "gpu", "ai chips"] },
  { label: "software", terms: ["software stocks", "cloud stocks", "enterprise software"] },
  { label: "consumer electronics", terms: ["consumer electronics", "iphone demand"] },
  { label: "electric vehicles", terms: ["ev stocks", "electric vehicle", "auto stocks"] },
  { label: "ai infrastructure", terms: ["ai infrastructure", "data center", "artificial intelligence"] }
];

const DUPLICATE_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "before",
  "by",
  "for",
  "from",
  "in",
  "into",
  "of",
  "on",
  "or",
  "share",
  "shares",
  "stock",
  "stocks",
  "the",
  "their",
  "to",
  "today",
  "with"
]);

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeDuplicateToken(token: string) {
  if (token.endsWith("ies") && token.length > 4) {
    return `${token.slice(0, -3)}y`;
  }

  if (token.endsWith("ing") && token.length > 5) {
    return token.slice(0, -3);
  }

  if (token.endsWith("ed") && token.length > 4) {
    return token.slice(0, -2);
  }

  if (token.endsWith("s") && token.length > 4) {
    return token.slice(0, -1);
  }

  return token;
}

function containsTerm(text: string, term: string) {
  const pattern = escapeRegExp(term.toLowerCase()).replace(/\s+/g, "\\s+");
  return new RegExp(`(^|\\W)${pattern}(?=\\W|$)`, "i").test(text);
}

function normalizeCompanyName(company: string) {
  return company
    .toLowerCase()
    .replace(/,?\s+(inc\.?|corporation|corp\.?|company|co\.?|plc|ltd\.?)$/i, "")
    .trim();
}

function normalizeText(article: NewsArticle) {
  return `${article.title} ${article.articleSummary ?? ""} ${article.snippet ?? ""}`.toLowerCase();
}

function getRecencyBucket(publishedAt: string): ArticleRecencyBucket {
  const publishedTime = Date.parse(publishedAt);

  if (Number.isNaN(publishedTime)) {
    return "last_2_weeks";
  }

  const ageHours = (Date.now() - publishedTime) / (1000 * 60 * 60);

  if (ageHours <= 24) {
    return "today";
  }

  if (ageHours <= 48) {
    return "last_48h";
  }

  return "last_2_weeks";
}

function recencyScore(publishedAt: string) {
  switch (getRecencyBucket(publishedAt)) {
    case "today":
      return 20;
    case "last_48h":
      return 15;
    default: {
      const publishedTime = Date.parse(publishedAt);

      if (Number.isNaN(publishedTime)) {
        return 1;
      }

      const ageDays = (Date.now() - publishedTime) / (1000 * 60 * 60 * 24);
      if (ageDays <= 7) {
        return 8;
      }

      return 3;
    }
  }
}

function toRelevanceLabel(score: number): NewsRelevanceLabel {
  if (score >= 58) {
    return "High";
  }

  if (score >= 34) {
    return "Medium";
  }

  return "Low";
}

function toSourceQualityTier(score: number): SourceQualityTier {
  if (score >= 12) {
    return "high";
  }

  if (score >= 6) {
    return "medium";
  }

  return "low";
}

function toEvidenceStrength(
  article: NewsArticle,
  score: number,
  directMoveEvidence: boolean
): EvidenceStrength {
  if (
    article.evidenceStrength === "High" ||
    article.contentType === "full_article_content" ||
    article.source.toLowerCase().includes("sec") ||
    article.source.toLowerCase().includes("investor")
  ) {
    return "High";
  }

  if (directMoveEvidence || score >= 42 || article.contentType === "summary_content") {
    return "Medium";
  }

  return "Low";
}

function getHoldingSignals(holding: PortfolioHolding) {
  const keywordSignals = portfolioCompanyKeywords[holding.ticker] ?? [];
  return [
    holding.ticker.toLowerCase(),
    normalizeCompanyName(holding.company),
    ...keywordSignals.map((keyword) => keyword.toLowerCase())
  ];
}

function getCategoryPriority(category: NewsCategory) {
  switch (category) {
    case "Company-specific":
      return 3;
    case "Sector":
      return 2;
    default:
      return 1;
  }
}

function determineCategory(
  article: NewsArticle,
  matchedSignals: string[],
  relatedTicker?: string
): NewsCategory {
  if (article.category) {
    return article.category;
  }

  if (relatedTicker || article.researchStage === "company") {
    return "Company-specific";
  }

  if (
    article.researchStage === "sector" ||
    matchedSignals.some((signal) =>
      ["technology", "semiconductors", "software", "consumer electronics", "electric vehicles", "ai infrastructure"].includes(signal)
    )
  ) {
    return "Sector";
  }

  return "Macro";
}

function buildWhyItMatters(
  article: NewsArticle,
  category: NewsCategory,
  relatedTicker: string | undefined,
  directMoveEvidence: boolean,
  matchedSignals: string[]
) {
  if (directMoveEvidence && relatedTicker) {
    return `${relatedTicker}-specific article that directly discusses the stock move and a likely catalyst.`;
  }

  if (category === "Company-specific" && relatedTicker) {
    return `${relatedTicker}-specific context that helps explain the company's move even if it does not prove one single catalyst.`;
  }

  if (category === "Sector") {
    return matchedSignals.length
      ? `Sector backdrop tied to ${matchedSignals.slice(0, 2).join(" and ")}.`
      : "Sector backdrop affecting the holding group.";
  }

  return matchedSignals.length
    ? `Macro backdrop tied to ${matchedSignals.slice(0, 2).join(" and ")}.`
    : "Broader macro context that could be affecting the move.";
}

export function getSourceQualityScore(source: string) {
  const normalizedSource = source.toLowerCase();

  if (HIGH_QUALITY_SOURCES.some((term) => normalizedSource.includes(term))) {
    return 12;
  }

  if (MEDIUM_QUALITY_SOURCES.some((term) => normalizedSource.includes(term))) {
    return 6;
  }

  return 1;
}

function directMoveScore(text: string, signals: string[]) {
  const hasMoveLanguage = DIRECT_MOVE_TERMS.some((term) => containsTerm(text, term));
  const hasCatalystLanguage = CATALYST_TERMS.some((term) => containsTerm(text, term));
  const hasSpecificSignal = signals.some((signal) => containsTerm(text, signal));

  if (hasMoveLanguage && hasCatalystLanguage && hasSpecificSignal) {
    return 18;
  }

  if (hasMoveLanguage && hasSpecificSignal) {
    return 10;
  }

  if (hasCatalystLanguage && hasSpecificSignal) {
    return 7;
  }

  return 0;
}

export function buildArticleFingerprint(article: NewsArticle) {
  const normalizedTitle = article.title
    .toLowerCase()
    .replace(/\s+-\s+[^-]+$/, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map(normalizeDuplicateToken)
    .filter((token) => token && !DUPLICATE_STOP_WORDS.has(token))
    .slice(0, 12)
    .join(" ");

  return normalizedTitle || article.title.toLowerCase().trim();
}

export function dedupeNearDuplicateArticles<T extends NewsArticle>(articles: T[]) {
  const buckets = new Map<string, T[]>();

  for (const article of articles) {
    const duplicateKey = article.duplicateKey ?? buildArticleFingerprint(article);
    const bucket = buckets.get(duplicateKey) ?? [];
    bucket.push({ ...article, duplicateKey } as T);
    buckets.set(duplicateKey, bucket);
  }

  return Array.from(buckets.values()).map((bucket) =>
    bucket.sort((left, right) => {
      const scoreDelta =
        (right.relevanceScore ?? 0) -
        (left.relevanceScore ?? 0);

      if (scoreDelta !== 0) {
        return scoreDelta;
      }

      const qualityDelta =
        (right.sourceQualityScore ?? getSourceQualityScore(right.source)) -
        (left.sourceQualityScore ?? getSourceQualityScore(left.source));

      if (qualityDelta !== 0) {
        return qualityDelta;
      }

      return Date.parse(right.publishedAt) - Date.parse(left.publishedAt);
    })[0]
  );
}

export function scoreGenericMarketNews(article: NewsArticle) {
  const text = normalizeText(article);
  let score = recencyScore(article.publishedAt) + getSourceQualityScore(article.source);

  for (const signal of [...MACRO_SIGNALS, ...SECTOR_SIGNALS]) {
    if (signal.terms.some((term) => containsTerm(text, term))) {
      score += 4;
    }
  }

  return score;
}

export function scoreNewsRelevance(
  article: NewsArticle,
  context: ExplanationRequest,
  focusTicker?: string | null
) {
  const text = normalizeText(article);
  let score = recencyScore(article.publishedAt) + getSourceQualityScore(article.source);
  const matchedSignals: string[] = [];
  let relatedTicker = article.relatedTicker?.toUpperCase();
  let focusMatched = false;

  for (const holding of context.holdings) {
    const signals = getHoldingSignals(holding);
    const matches = signals.filter((term) => containsTerm(text, term));

    if (matches.length === 0) {
      continue;
    }

    relatedTicker = relatedTicker ?? holding.ticker;
    matchedSignals.push(holding.ticker, ...matches);
    score += matches.some((term) => term === holding.ticker.toLowerCase()) ? 24 : 16;

    const moveScore = directMoveScore(text, signals);
    score += moveScore;

    if (focusTicker && holding.ticker === focusTicker) {
      score += 10;
      focusMatched = true;
    }
  }

  for (const signal of SECTOR_SIGNALS) {
    if (signal.terms.some((term) => containsTerm(text, term))) {
      matchedSignals.push(signal.label);
      score += 7;
    }
  }

  for (const signal of MACRO_SIGNALS) {
    if (signal.terms.some((term) => containsTerm(text, term))) {
      matchedSignals.push(signal.label);
      score += 6;
    }
  }

  const uniqueSignals = Array.from(new Set(matchedSignals));
  const category = determineCategory(article, uniqueSignals, relatedTicker);
  const categoryPriority = getCategoryPriority(category);
  const recencyBucket = getRecencyBucket(article.publishedAt);
  const olderContext = recencyBucket === "last_2_weeks";
  const sourceQualityScore = getSourceQualityScore(article.source);
  const holdingSignals = relatedTicker
    ? context.holdings.find((holding) => holding.ticker === relatedTicker)
    : undefined;
  const directMoveEvidence =
    directMoveScore(text, holdingSignals ? getHoldingSignals(holdingSignals) : uniqueSignals) >= 10;

  score += categoryPriority * 6;

  if (article.evidenceStrength === "High") {
    score += 8;
  } else if (article.evidenceStrength === "Medium") {
    score += 4;
  }

  if (article.contentType === "headline_only") {
    score -= 3;
  }

  if (olderContext) {
    score -= 6;
  }

  if (
    relatedTicker &&
    (context.summary.topNegativeContributor.ticker === relatedTicker ||
      context.summary.topPositiveContributor.ticker === relatedTicker)
  ) {
    score += 6;
  }

  if (focusMatched) {
    score += 6;
  }

  const evidenceStrength = toEvidenceStrength(article, score, directMoveEvidence);

  return {
    ...article,
    relatedTicker,
    category,
    isCompanySpecific: category === "Company-specific",
    relevanceScore: score,
    relevanceLabel: toRelevanceLabel(score),
    matchedSignals: uniqueSignals,
    evidenceStrength,
    sourceQualityScore,
    sourceQualityTier: toSourceQualityTier(sourceQualityScore),
    directMoveEvidence,
    olderContext,
    recencyBucket,
    duplicateKey: buildArticleFingerprint(article),
    whyItMatters: buildWhyItMatters(
      article,
      category,
      relatedTicker,
      directMoveEvidence,
      uniqueSignals
    )
  } satisfies NewsArticle;
}

function sortRankedArticles(left: NewsArticle, right: NewsArticle) {
  const scoreDelta = (right.relevanceScore ?? 0) - (left.relevanceScore ?? 0);

  if (scoreDelta !== 0) {
    return scoreDelta;
  }

  const qualityDelta = (right.sourceQualityScore ?? 0) - (left.sourceQualityScore ?? 0);

  if (qualityDelta !== 0) {
    return qualityDelta;
  }

  return Date.parse(right.publishedAt) - Date.parse(left.publishedAt);
}

export function rankNewsForPortfolio(
  articles: NewsArticle[],
  context: ExplanationRequest,
  limit = 20,
  options: {
    focusTicker?: string | null;
  } = {}
) {
  const scoredArticles = dedupeNearDuplicateArticles(
    articles
      .map((article) => scoreNewsRelevance(article, context, options.focusTicker))
      .filter((article) => (article.relevanceScore ?? 0) > 0)
  ).sort(sortRankedArticles);

  const focusCompany = options.focusTicker
    ? scoredArticles.filter(
        (article) =>
          article.category === "Company-specific" &&
          article.relatedTicker === options.focusTicker
      )
    : [];
  const otherCompany = scoredArticles.filter(
    (article) =>
      article.category === "Company-specific" &&
      article.relatedTicker !== options.focusTicker
  );
  const sector = scoredArticles.filter((article) => article.category === "Sector");
  const macro = scoredArticles.filter((article) => article.category === "Macro");

  const selection: NewsArticle[] = [];
  const targetCompany = Math.min(limit, Math.max(8, Math.ceil(limit * 0.5)));
  const targetSector = Math.min(limit - targetCompany, Math.max(4, Math.ceil(limit * 0.25)));

  selection.push(...focusCompany.slice(0, Math.min(6, limit)));
  selection.push(
    ...otherCompany.filter(
      (candidate) => !selection.some((article) => article.duplicateKey === candidate.duplicateKey)
    ).slice(0, Math.max(0, targetCompany - selection.length))
  );
  selection.push(
    ...sector.filter(
      (candidate) => !selection.some((article) => article.duplicateKey === candidate.duplicateKey)
    ).slice(0, targetSector)
  );
  selection.push(
    ...macro.filter(
      (candidate) => !selection.some((article) => article.duplicateKey === candidate.duplicateKey)
    ).slice(0, limit - selection.length)
  );

  if (selection.length < limit) {
    selection.push(
      ...scoredArticles.filter(
        (candidate) => !selection.some((article) => article.duplicateKey === candidate.duplicateKey)
      ).slice(0, limit - selection.length)
    );
  }

  return selection.slice(0, limit).sort(sortRankedArticles);
}
