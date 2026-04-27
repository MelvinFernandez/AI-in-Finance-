import type {
  EditableHolding,
  MarketContext,
  NewsArticle,
  QuoteData
} from "../types/portfolio";

export const demoPortfolioUpdatedAt = "2026-04-24T16:00:00-04:00";

export const demoEditableHoldings: EditableHolding[] = [
  { ticker: "AAPL", shares: 10, averageCost: 225 },
  { ticker: "NVDA", shares: 5, averageCost: 780 },
  { ticker: "MSFT", shares: 8, averageCost: 390 },
  { ticker: "SPY", shares: 3, averageCost: 480 },
  { ticker: "TSLA", shares: 4, averageCost: 185 }
];

export const demoQuoteMap: Record<string, QuoteData> = {
  AAPL: {
    ticker: "AAPL",
    company: "Apple Inc.",
    currentPrice: 271.06,
    previousClose: 273.43,
    dailyPriceChange: -2.37,
    dailyPercentReturn: -0.87,
    marketTimestamp: "2026-04-24T20:00:01.000Z",
    dataSource: "Demo price feed",
    sector: "Technology"
  },
  NVDA: {
    ticker: "NVDA",
    company: "NVIDIA Corporation",
    currentPrice: 850.11,
    previousClose: 871.02,
    dailyPriceChange: -20.91,
    dailyPercentReturn: -2.4,
    marketTimestamp: "2026-04-24T20:00:01.000Z",
    dataSource: "Demo price feed",
    sector: "Semiconductors"
  },
  MSFT: {
    ticker: "MSFT",
    company: "Microsoft Corporation",
    currentPrice: 417.64,
    previousClose: 422.28,
    dailyPriceChange: -4.64,
    dailyPercentReturn: -1.1,
    marketTimestamp: "2026-04-24T20:00:01.000Z",
    dataSource: "Demo price feed",
    sector: "Software"
  },
  SPY: {
    ticker: "SPY",
    company: "SPDR S&P 500 ETF Trust",
    currentPrice: 503.15,
    previousClose: 506.19,
    dailyPriceChange: -3.04,
    dailyPercentReturn: -0.6,
    marketTimestamp: "2026-04-24T20:00:01.000Z",
    dataSource: "Demo price feed",
    sector: "Broad Market ETF"
  },
  TSLA: {
    ticker: "TSLA",
    company: "Tesla, Inc.",
    currentPrice: 171.55,
    previousClose: 169.02,
    dailyPriceChange: 2.53,
    dailyPercentReturn: 1.5,
    marketTimestamp: "2026-04-24T20:00:01.000Z",
    dataSource: "Demo price feed",
    sector: "Consumer Discretionary"
  }
};

export const portfolioCompanyKeywords: Record<string, string[]> = {
  AAPL: ["apple", "iphone", "ios", "mac", "services", "china sales", "app store", "supply chain"],
  NVDA: ["nvidia", "gpu", "ai chip", "data center", "semiconductor", "blackwell", "enterprise AI"],
  MSFT: ["microsoft", "azure", "windows", "software", "cloud", "copilot", "enterprise software", "AI"],
  SPY: ["s&p 500", "spy", "broad market", "index", "us equities", "stock market today"],
  TSLA: ["tesla", "deliveries", "ev", "electric vehicle", "autonomous", "model y", "regulation"]
};

export const defaultSectorMap: Record<string, string> = {
  AAPL: "Technology",
  NVDA: "Semiconductors",
  MSFT: "Software",
  SPY: "Broad Market ETF",
  TSLA: "Consumer Discretionary"
};

export const sectorSearchQueries: Record<string, string[]> = {
  AAPL: [
    "Apple sector news",
    "mega cap tech stocks today",
    "technology stocks today",
    "consumer electronics stocks today",
    "Magnificent Seven stocks today",
    "Nasdaq today"
  ],
  NVDA: [
    "Nvidia sector news",
    "semiconductor stocks today",
    "AI infrastructure stocks today",
    "semiconductor shares today",
    "technology stocks today",
    "Nasdaq today"
  ],
  MSFT: [
    "Microsoft sector news",
    "software stocks today",
    "cloud stocks today",
    "enterprise software stocks today",
    "mega cap tech stocks today",
    "Nasdaq today"
  ],
  SPY: [
    "S&P 500 today",
    "stock market today",
    "broad market ETF flows",
    "Magnificent Seven stocks today"
  ],
  TSLA: [
    "Tesla sector news",
    "EV stocks today",
    "auto stocks today",
    "consumer discretionary stocks today",
    "Nasdaq today"
  ]
};

export const macroSearchQueries = [
  "S&P 500 today",
  "Nasdaq today",
  "Treasury yields today",
  "Fed commentary today",
  "inflation data today",
  "earnings season today",
  "Magnificent Seven stocks today",
  "technology stocks today",
  "semiconductor stocks today",
  "stock market today"
];

export const sampleMarketContext: MarketContext = {
  macro: [
    "Higher Treasury yields pressured growth stocks.",
    "Investors became more cautious after recent Fed commentary.",
    "Nasdaq underperformed the broader market."
  ],
  sector: [
    "Technology stocks were broadly weaker.",
    "Semiconductors declined more than the broader market.",
    "Mega cap technology names were under pressure."
  ],
  company: {
    NVDA: "Semiconductor selling pressure mattered more than idiosyncratic company news in the base demo context.",
    MSFT: "Microsoft moved with the broader software complex in the base demo context.",
    AAPL: "Apple traded with the larger mega-cap technology group in the base demo context.",
    TSLA: "Tesla was supported by stronger delivery commentary in the base demo context.",
    SPY: "SPY reflected the broader market move."
  }
};

export const demoNewsArticles: NewsArticle[] = [
  {
    title: "Apple slips as mega-cap technology remains under pressure before a heavy earnings week",
    source: "Yahoo Finance",
    publishedAt: "2026-04-24T13:15:00-04:00",
    url: "https://finance.yahoo.com/topic/stock-market-news/",
    snippet:
      "Apple shares drifted lower alongside other large technology names as investors stayed cautious around rates.",
    articleSummary:
      "Apple traded lower in line with broader mega-cap technology weakness as investors focused on yields and upcoming earnings.",
    keyPoints: ["Apple traded lower with mega-cap tech", "Rates and earnings positioning weighed on sentiment"],
    category: "Company-specific",
    relatedTicker: "AAPL",
    isCompanySpecific: true,
    contentType: "summary_content",
    evidenceStrength: "Medium",
    researchStage: "company"
  },
  {
    title: "Nvidia falls with chip stocks as semiconductor weakness outpaces the broader market",
    source: "MarketWatch",
    publishedAt: "2026-04-24T11:00:00-04:00",
    url: "https://www.marketwatch.com/",
    snippet:
      "Semiconductor names moved lower through the session, adding pressure to Nvidia and the wider AI infrastructure trade.",
    articleSummary:
      "Nvidia underperformed as chip stocks sold off more than the broader market, making sector pressure the clearest available driver.",
    keyPoints: ["Semiconductors underperformed", "Nvidia was pressured by sector-wide weakness"],
    category: "Company-specific",
    relatedTicker: "NVDA",
    isCompanySpecific: true,
    contentType: "summary_content",
    evidenceStrength: "Medium",
    researchStage: "company"
  },
  {
    title: "Microsoft softens as software stocks react to higher yields and cautious risk appetite",
    source: "CNBC Technology",
    publishedAt: "2026-04-24T13:40:00-04:00",
    url: "https://www.cnbc.com/technology/",
    snippet:
      "Software shares lost ground as investors rotated away from growth exposure after yields moved higher.",
    articleSummary:
      "Microsoft declined with other software names as investors pulled back from growth stocks after yields moved higher.",
    keyPoints: ["Software shares weakened", "Higher yields hurt growth sentiment"],
    category: "Company-specific",
    relatedTicker: "MSFT",
    isCompanySpecific: true,
    contentType: "summary_content",
    evidenceStrength: "Medium",
    researchStage: "company"
  },
  {
    title: "Tesla gains after upbeat delivery commentary improves sentiment",
    source: "MarketWatch",
    publishedAt: "2026-04-24T12:10:00-04:00",
    url: "https://www.marketwatch.com/investing/stock/tsla",
    snippet:
      "Tesla outperformed after delivery commentary helped offset the broader market weakness in growth shares.",
    articleSummary:
      "Tesla outperformed on more constructive delivery commentary even as much of the growth complex traded lower.",
    keyPoints: ["Tesla outperformed peers", "Delivery commentary improved sentiment"],
    category: "Company-specific",
    relatedTicker: "TSLA",
    isCompanySpecific: true,
    contentType: "summary_content",
    evidenceStrength: "High",
    researchStage: "company"
  },
  {
    title: "SPY edges lower as the broader market loses momentum",
    source: "MarketWatch",
    publishedAt: "2026-04-24T14:10:00-04:00",
    url: "https://www.marketwatch.com/investing/fund/spy",
    snippet:
      "The broader market slipped modestly, leaving diversified index exposure lower on the day.",
    articleSummary:
      "SPY tracked a modestly weaker broad market session, reflecting softer index-level sentiment rather than one company catalyst.",
    keyPoints: ["SPY reflected the broad market move", "Index weakness was modest"],
    category: "Company-specific",
    relatedTicker: "SPY",
    isCompanySpecific: true,
    contentType: "summary_content",
    evidenceStrength: "Medium",
    researchStage: "company"
  },
  {
    title: "Mag 7 earnings week keeps investors focused on Apple, Microsoft, Nvidia, and the Nasdaq",
    source: "Yahoo Finance",
    publishedAt: "2026-04-24T09:05:00-04:00",
    url: "https://finance.yahoo.com/",
    snippet:
      "Large technology earnings and index concentration kept attention on several of the portfolio's biggest holdings.",
    articleSummary:
      "Upcoming mega-cap earnings kept investor attention on the largest technology names and reinforced index-level sensitivity.",
    keyPoints: ["Mega-cap earnings were in focus", "Large technology concentration mattered for market leadership"],
    category: "Sector",
    relatedTicker: "AAPL",
    isCompanySpecific: false,
    contentType: "summary_content",
    evidenceStrength: "Medium",
    researchStage: "sector"
  },
  {
    title: "Treasury yields rise as investors reassess the timing of Fed rate cuts",
    source: "Yahoo Finance",
    publishedAt: "2026-04-24T08:45:00-04:00",
    url: "https://finance.yahoo.com/",
    snippet:
      "Rising Treasury yields added pressure to growth-oriented equities as investors digested fresh Federal Reserve commentary.",
    articleSummary:
      "Higher yields created a headwind for growth stocks and helped explain weakness across technology-heavy holdings.",
    keyPoints: ["Treasury yields moved higher", "Growth stocks faced valuation pressure"],
    category: "Macro",
    contentType: "summary_content",
    evidenceStrength: "Medium",
    researchStage: "macro"
  },
  {
    title: "Nasdaq trails broader indexes as large technology shares lead market weakness",
    source: "CNBC Markets",
    publishedAt: "2026-04-24T10:05:00-04:00",
    url: "https://www.cnbc.com/markets/",
    snippet:
      "Mega-cap technology names were among the weakest groups as the Nasdaq underperformed the broader market.",
    articleSummary:
      "The Nasdaq lagged the broader market as mega-cap technology names led the downside, reinforcing the sector explanation.",
    keyPoints: ["Nasdaq underperformed", "Mega-cap technology stocks lagged"],
    category: "Sector",
    contentType: "summary_content",
    evidenceStrength: "Medium",
    researchStage: "sector"
  },
  {
    title: "Fed officials emphasize caution as investors look for clues on interest rates",
    source: "Federal Reserve",
    publishedAt: "2026-04-24T09:20:00-04:00",
    url: "https://www.federalreserve.gov/newsevents/pressreleases.htm",
    snippet:
      "Recent Fed remarks kept attention on interest rates and contributed to a more cautious tone across markets.",
    articleSummary:
      "Fed commentary kept rates in focus and supported a more cautious market tone, especially for long-duration growth names.",
    keyPoints: ["Fed commentary stayed cautious", "Rates remained a live market driver"],
    category: "Macro",
    contentType: "summary_content",
    evidenceStrength: "High",
    researchStage: "macro"
  }
];
