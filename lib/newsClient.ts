import YahooFinance from "yahoo-finance2";
import { XMLParser } from "fast-xml-parser";
import {
  demoNewsArticles,
  macroSearchQueries,
  portfolioCompanyKeywords,
  sectorSearchQueries
} from "@/lib/mockData";
import { advisoryTerms } from "@/lib/guardrails";
import { rankNewsForPortfolio } from "@/lib/newsRelevance";
import type {
  EditableHolding,
  EvidenceStrength,
  ExplanationRequest,
  NewsArticle,
  NewsContentType,
  NewsResponse,
  PortfolioHolding,
  ResearchStage
} from "@/types/portfolio";

const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"]
});

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  trimValues: true
});

const googleNewsBaseUrl = "https://news.google.com/rss/search";
const blockedSources = [
  "wnwn-fm",
  "latest news from azerbaijan",
  "foreignpolicyjournal.com",
  "moomoo"
];

const advisoryHeadlinePatterns = advisoryTerms
  .filter((term) => term !== "hold")
  .map((term) => new RegExp(`\\b${term.replace(/\s+/g, "\\s+")}\\b`, "i"));

interface GoogleNewsItem {
  title?: string;
  link?: string;
  pubDate?: string;
  description?: string;
  source?: string | { url?: string; "#text"?: string };
}

interface FetchNewsOptions {
  focusTicker?: string | null;
}

type ResearchDepth = "standard" | "deep";

function normalizeTicker(ticker: string) {
  return ticker.trim().toUpperCase();
}

function dedupeStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function getMaxAgeDays() {
  const value = Number(process.env.NEWS_MAX_AGE_DAYS ?? "14");
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 14;
}

function buildFallbackResponse(error?: string, queriesChecked: string[] = []): NewsResponse {
  return {
    articles: demoNewsArticles,
    usingDemoNews: true,
    lastRefreshedAt: new Date().toISOString(),
    error:
      error ??
      "News could not be refreshed. The explanation will use portfolio data and demo market context only.",
    queriesChecked
  };
}

function dedupeArticles(articles: NewsArticle[]) {
  const seen = new Set<string>();

  return articles.filter((article) => {
    const key = `${article.url.toLowerCase()}::${article.title.toLowerCase()}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function isSourceAllowed(source: string) {
  const normalizedSource = source.toLowerCase();

  if (blockedSources.some((blockedSource) => normalizedSource.includes(blockedSource))) {
    return false;
  }

  return true;
}

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtml(value: string) {
  return decodeHtml(value.replace(/<[^>]+>/g, " "));
}

function splitKeyPoints(summary?: string) {
  if (!summary) {
    return [];
  }

  return summary
    .split(/[.;]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 3);
}

function toContentType(summary?: string): NewsContentType {
  return summary ? "summary_content" : "headline_only";
}

function toEvidenceStrength(stage: ResearchStage, summary?: string): EvidenceStrength {
  if (stage === "company" && summary) {
    return "High";
  }

  if (summary) {
    return "Medium";
  }

  return "Low";
}

function parsePublishedAt(value?: string | Date) {
  if (!value) {
    return null;
  }

  const parsed = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function isRecentEnough(publishedAt: string, maxAgeDays: number) {
  const timestamp = Date.parse(publishedAt);

  if (Number.isNaN(timestamp)) {
    return false;
  }

  return Date.now() - timestamp <= maxAgeDays * 24 * 60 * 60 * 1000;
}

function isArticleAdvisory(title: string) {
  return advisoryHeadlinePatterns.some((pattern) => pattern.test(title));
}

function buildGoogleSearchUrl(query: string) {
  const searchParams = new URLSearchParams({
    q: query,
    hl: "en-US",
    gl: "US",
    ceid: "US:en"
  });

  return `${googleNewsBaseUrl}?${searchParams.toString()}`;
}

function getGoogleSourceName(item: GoogleNewsItem) {
  if (!item.source) {
    return "Google News";
  }

  if (typeof item.source === "string") {
    return item.source;
  }

  return item.source["#text"] ?? "Google News";
}

function cleanTitle(title?: string) {
  if (!title) {
    return "";
  }

  return decodeHtml(title).replace(/\s+-\s+[^-]+$/, "").trim();
}

function extractDescription(description?: string) {
  if (!description) {
    return undefined;
  }

  const cleaned = stripHtml(description);
  return cleaned || undefined;
}

function buildTickerQueries(
  holding: EditableHolding | PortfolioHolding,
  directionWord: "rise" | "fall"
) {
  const ticker = normalizeTicker(holding.ticker);
  const name =
    "company" in holding
      ? holding.company.replace(/, Inc\.| Inc\.| Corporation/g, "").trim()
      : ticker;
  const keywords = portfolioCompanyKeywords[ticker] ?? [];
  const keywordQueries = keywords.slice(0, 4).map((keyword) => `${name} ${keyword}`);

  return {
    primary: dedupeStrings([
      ticker,
      `${ticker} stock today`,
      `${name} stock today`,
      `${name} stock news`,
      `${name} shares ${directionWord} today`,
      `${name} shares ${directionWord === "rise" ? "rise" : "fall"} today`,
      `${name} shares ${directionWord === "rise" ? "jump" : "drop"} today`,
      `${name} earnings`,
      `${name} analyst`,
      `${name} analyst upgrade downgrade`,
      `${name} guidance`,
      `${name} revenue growth`,
      `${name} sector news`
    ]),
    fallback: dedupeStrings([
      `${name} analyst rating`,
      `${name} AI`,
      `${name} cloud`,
      `${name} enterprise software`,
      `${name} regulation`,
      `${name} product launch`,
      `${name} lawsuit`,
      `${name} supply chain`,
      ...keywordQueries
    ])
  };
}

async function fetchYahooSearchArticles(
  query: string,
  stage: ResearchStage,
  relatedTicker?: string
) {
  const result = await yahooFinance.search(query, {
    quotesCount: 0,
    newsCount: 8,
    enableFuzzyQuery: true
  });

  return result.news.map<NewsArticle | null>((item) => {
    const publishedAt = parsePublishedAt(item.providerPublishTime);
    const summary = undefined;

    if (!publishedAt || isArticleAdvisory(item.title)) {
      return null;
    }

    const article = {
      title: item.title,
      source: item.publisher,
      publishedAt,
      url: item.link,
      snippet: undefined,
      articleSummary: summary,
      keyPoints: [],
      contentType: "headline_only" as const,
      evidenceStrength: "Low" as const,
      relatedTicker: relatedTicker ?? item.relatedTickers?.[0],
      category: relatedTicker ? "Company-specific" : undefined,
      isCompanySpecific: Boolean(relatedTicker),
      researchStage: stage,
      checkedQuery: query
    } satisfies NewsArticle;

    return isSourceAllowed(article.source) ? article : null;
  }).filter((article): article is NewsArticle => article !== null);
}

async function fetchGoogleNewsArticles(
  query: string,
  stage: ResearchStage,
  relatedTicker?: string
) {
  const response = await fetch(buildGoogleSearchUrl(`${query} when:${getMaxAgeDays()}d`), {
    cache: "no-store",
    headers: {
      "User-Agent": "MarketLens-AI/1.0"
    }
  });

  if (!response.ok) {
    throw new Error(`Google News RSS request failed for query: ${query}`);
  }

  const xml = await response.text();
  const parsed = parser.parse(xml) as {
    rss?: {
      channel?: {
        item?: GoogleNewsItem | GoogleNewsItem[];
      };
    };
  };
  const items = parsed.rss?.channel?.item;
  const normalizedItems = !items ? [] : Array.isArray(items) ? items : [items];

  return normalizedItems
    .map<NewsArticle | null>((item) => {
      const publishedAt = parsePublishedAt(item.pubDate);
      const title = cleanTitle(item.title);
      const articleSummary = extractDescription(item.description);

      if (!publishedAt || !title || isArticleAdvisory(title)) {
        return null;
      }

      const article = {
        title,
        source: getGoogleSourceName(item),
        publishedAt,
        url: item.link ?? buildGoogleSearchUrl(query),
        snippet: articleSummary,
        articleSummary,
        keyPoints: splitKeyPoints(articleSummary),
        contentType: toContentType(articleSummary),
        evidenceStrength: toEvidenceStrength(stage, articleSummary),
        relatedTicker,
        category: relatedTicker ? "Company-specific" : undefined,
        isCompanySpecific: Boolean(relatedTicker),
        researchStage: stage,
        checkedQuery: query
      } satisfies NewsArticle;

      return isSourceAllowed(article.source) ? article : null;
    })
    .filter((article): article is NewsArticle => article !== null);
}

async function fetchInsightsArticles(
  holding: EditableHolding | PortfolioHolding
) {
  const ticker = normalizeTicker(holding.ticker);
  const insights = await yahooFinance.insights(ticker, { reportsCount: 4 });
  const articles: NewsArticle[] = [];

  for (const development of insights.sigDevs ?? []) {
    const publishedAt = parsePublishedAt(development.date);
    if (!publishedAt) {
      continue;
    }

    articles.push({
      title: development.headline,
      source: "Yahoo Finance Insights",
      publishedAt,
      url: `https://finance.yahoo.com/quote/${ticker}`,
      articleSummary: development.headline,
      keyPoints: [development.headline],
      contentType: "headline_only",
      evidenceStrength: "Medium",
      relatedTicker: ticker,
      category: "Company-specific",
      isCompanySpecific: true,
      researchStage: "company",
      checkedQuery: `${ticker} insights significant developments`
    });
  }

  for (const report of insights.reports ?? []) {
    const publishedAt = parsePublishedAt(report.reportDate);
    const cleanTitle = report.title?.trim() || report.reportTitle.trim();
    const summary = cleanTitle;

    if (!publishedAt) {
      continue;
    }

    articles.push({
      title: cleanTitle,
      source: report.provider,
      publishedAt,
      url: `https://finance.yahoo.com/quote/${ticker}`,
      articleSummary: summary,
      keyPoints: splitKeyPoints(summary),
      contentType: toContentType(summary),
      evidenceStrength: "High",
      relatedTicker: ticker,
      category: "Company-specific",
      isCompanySpecific: true,
      researchStage: "company",
      checkedQuery: `${ticker} research reports`
    });
  }

  for (const filing of insights.secReports ?? []) {
    const publishedAt = parsePublishedAt(filing.filingDate);
    const summary = filing.description?.trim();

    if (!publishedAt) {
      continue;
    }

    articles.push({
      title: filing.title,
      source: "SEC filing",
      publishedAt,
      url: filing.snapshotUrl,
      articleSummary: summary,
      keyPoints: splitKeyPoints(summary),
      contentType: toContentType(summary),
      evidenceStrength: "High",
      relatedTicker: ticker,
      category: "Company-specific",
      isCompanySpecific: true,
      researchStage: "company",
      checkedQuery: `${ticker} SEC filings`
    });
  }

  return articles;
}

function buildRankingContext(
  holdings: Array<EditableHolding | PortfolioHolding>,
  articles: NewsArticle[]
): ExplanationRequest {
  const normalizedHoldings = holdings.map((holding) => ({
    ticker: normalizeTicker(holding.ticker),
    company: "company" in holding ? holding.company : normalizeTicker(holding.ticker),
    shares: holding.shares,
    averageCost: "averageCost" in holding ? holding.averageCost : 0,
    currentPrice: "currentPrice" in holding ? holding.currentPrice : 0,
    previousClose: "previousClose" in holding ? holding.previousClose : 0,
    dailyPriceChange: "dailyPriceChange" in holding ? holding.dailyPriceChange : 0,
    dailyPercentReturn: "dailyPercentReturn" in holding ? holding.dailyPercentReturn : 0,
    marketTimestamp: "marketTimestamp" in holding ? holding.marketTimestamp : null,
    dataSource: "dataSource" in holding ? holding.dataSource : "News ranking context",
    sector: "sector" in holding ? holding.sector : "Unknown",
    marketValue: "marketValue" in holding ? holding.marketValue : 0,
    weight: "weight" in holding ? holding.weight : 0,
    dailyReturn: "dailyReturn" in holding ? holding.dailyReturn : 0,
    contribution: "contribution" in holding ? holding.contribution : 0
  }));

  return {
    asOfDate: new Date().toISOString().slice(0, 10),
    holdings: normalizedHoldings,
    contributions: normalizedHoldings,
    summary: {
      totalPortfolioValue: 0,
      totalDailyReturn: 0,
      totalDollarChange: 0,
      topNegativeContributor: normalizedHoldings[0],
      topPositiveContributor: normalizedHoldings[0],
      mainDriverCategory: "Macro",
      confidenceLevel: "Low",
      dataUpdatedAt: null
    },
    marketContext: {
      macro: [],
      sector: [],
      company: {}
    },
    newsArticles: articles,
    researchQueriesChecked: []
  };
}

function directionSearchWord(holding: EditableHolding | PortfolioHolding) {
  const dailyReturn = "dailyReturn" in holding ? holding.dailyReturn : 0;
  return dailyReturn >= 0 ? "rise" : "fall";
}

async function fetchTickerQueryBatch(
  queries: string[],
  stage: ResearchStage,
  ticker: string,
  queriesChecked: string[]
) {
  const results = await Promise.all(
    queries.map(async (query) => {
      queriesChecked.push(query);
      const [yahooArticles, googleArticles] = await Promise.allSettled([
        fetchYahooSearchArticles(query, stage, ticker),
        fetchGoogleNewsArticles(query, stage, ticker)
      ]);

      return [
        ...(yahooArticles.status === "fulfilled" ? yahooArticles.value : []),
        ...(googleArticles.status === "fulfilled" ? googleArticles.value : [])
      ];
    })
  );

  return results.flat();
}

function shouldDeepenCompanyResearch(
  articles: NewsArticle[],
  depth: ResearchDepth
) {
  if (depth === "deep") {
    return true;
  }

  const strongCompanyArticles = articles.filter(
    (article) =>
      article.category === "Company-specific" &&
      (article.contentType === "summary_content" || article.evidenceStrength === "High")
  );

  return strongCompanyArticles.length < 2;
}

async function fetchTickerResearch(
  holding: EditableHolding | PortfolioHolding,
  queriesChecked: string[],
  depth: ResearchDepth = "standard"
) {
  const ticker = normalizeTicker(holding.ticker);
  const stage: ResearchStage = "company";
  const queries = buildTickerQueries(holding, directionSearchWord(holding));
  const primaryArticles = await fetchTickerQueryBatch(
    queries.primary,
    stage,
    ticker,
    queriesChecked
  );
  const insightArticles = await fetchInsightsArticles(holding).catch(() => []);
  const initialArticles = [...primaryArticles, ...insightArticles];

  if (!shouldDeepenCompanyResearch(initialArticles, depth)) {
    return initialArticles;
  }

  const fallbackArticles = await fetchTickerQueryBatch(
    queries.fallback,
    stage,
    ticker,
    queriesChecked
  );

  return dedupeArticles([...initialArticles, ...fallbackArticles]);
}

async function fetchStageQueries(
  queries: string[],
  stage: ResearchStage,
  queriesChecked: string[]
) {
  const results = await Promise.all(
    queries.map(async (query) => {
      queriesChecked.push(query);
      const [yahooArticles, googleArticles] = await Promise.allSettled([
        fetchYahooSearchArticles(query, stage),
        fetchGoogleNewsArticles(query, stage)
      ]);

      return [
        ...(yahooArticles.status === "fulfilled" ? yahooArticles.value : []),
        ...(googleArticles.status === "fulfilled" ? googleArticles.value : [])
      ];
    })
  );

  return results.flat();
}

export function getFallbackNewsResponse(error?: string) {
  return buildFallbackResponse(error);
}

export async function fetchRecentNewsForPortfolio(
  holdings: Array<EditableHolding | PortfolioHolding>,
  options: FetchNewsOptions = {}
): Promise<NewsResponse> {
  const normalizedHoldings = holdings
    .map((holding) => ({
      ...holding,
      ticker: normalizeTicker(holding.ticker)
    }))
    .filter((holding) => holding.ticker);

  if (normalizedHoldings.length === 0) {
    return buildFallbackResponse();
  }

  const maxAgeDays = getMaxAgeDays();
  const queriesChecked: string[] = [];

  try {
    const prioritizedHoldings = options.focusTicker
      ? [
          ...normalizedHoldings.filter((holding) => holding.ticker === options.focusTicker),
          ...normalizedHoldings.filter((holding) => holding.ticker !== options.focusTicker)
        ]
      : normalizedHoldings;

    const companyArticles = (
      await Promise.all(
        prioritizedHoldings.map((holding) =>
          fetchTickerResearch(
            holding,
            queriesChecked,
            options.focusTicker === holding.ticker ? "deep" : "standard"
          )
        )
      )
    ).flat();

    const sectorQueries = Array.from(
      new Set(
        prioritizedHoldings.flatMap((holding) => sectorSearchQueries[holding.ticker] ?? [])
      )
    );
    const sectorArticles = await fetchStageQueries(sectorQueries, "sector", queriesChecked);
    const macroArticles = await fetchStageQueries(macroSearchQueries, "macro", queriesChecked);

    const dedupedArticles = dedupeArticles([
      ...companyArticles,
      ...sectorArticles,
      ...macroArticles
    ]).filter((article) => isRecentEnough(article.publishedAt, maxAgeDays));

    if (dedupedArticles.length === 0) {
      return buildFallbackResponse(undefined, queriesChecked);
    }

    const rankedArticles = rankNewsForPortfolio(
      dedupedArticles,
      buildRankingContext(prioritizedHoldings, dedupedArticles),
      20,
      {
        focusTicker: options.focusTicker ?? null
      }
    );

    return {
      articles: rankedArticles.slice(0, 20),
      usingDemoNews: false,
      lastRefreshedAt: new Date().toISOString(),
      queriesChecked
    };
  } catch (error) {
    return buildFallbackResponse(
      error instanceof Error
        ? error.message
        : "News could not be refreshed. The explanation will use portfolio data and demo market context only.",
      queriesChecked
    );
  }
}
