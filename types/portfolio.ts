export type DriverCategory = "Macro" | "Sector" | "Company specific";
export type ConfidenceLevel = "Low" | "Medium" | "High";
export type AnalystConfidence = "high" | "medium" | "low";
export type ChatRole = "user" | "assistant";
export type LlmRole = "system" | "user" | "assistant";
export type LlmMode = "hosted" | "local";
export type NewsRelevanceLabel = "High" | "Medium" | "Low";
export type NewsCategory = "Company-specific" | "Sector" | "Macro";
export type NewsContentType =
  | "full_article_content"
  | "summary_content"
  | "headline_only";
export type ResearchStage = "company" | "sector" | "macro";
export type EvidenceStrength = "High" | "Medium" | "Low";
export type ValidationSeverity = "warning" | "error";
export type ChartRange = "1D" | "5D" | "1M" | "6M" | "YTD" | "1Y";
export type ArticleRecencyBucket = "today" | "last_48h" | "last_2_weeks";
export type SourceQualityTier = "high" | "medium" | "low";
export type ChatIntent =
  | "ticker"
  | "portfolio_move"
  | "top_hurt"
  | "top_help"
  | "contribution_explainer"
  | "headlines"
  | "general";

export interface EditableHolding {
  ticker: string;
  shares: number;
  averageCost: number;
}

export interface QuoteData {
  ticker: string;
  company: string;
  currentPrice: number;
  previousClose: number;
  dailyPriceChange: number;
  dailyPercentReturn: number;
  marketTimestamp?: string | null;
  dataSource: string;
  sector: string;
}

export interface PortfolioHolding extends EditableHolding, QuoteData {
  marketValue: number;
  weight: number;
  dailyReturn: number;
  contribution: number;
}

export type PortfolioContribution = PortfolioHolding;

export interface MarketContext {
  macro: string[];
  sector: string[];
  company: Record<string, string>;
}

export interface NewsArticle {
  title: string;
  source: string;
  publishedAt: string;
  url: string;
  snippet?: string;
  articleSummary?: string;
  keyPoints?: string[];
  relevanceScore?: number;
  relevanceLabel?: NewsRelevanceLabel;
  matchedSignals?: string[];
  category?: NewsCategory;
  relatedTicker?: string;
  isCompanySpecific?: boolean;
  contentType?: NewsContentType;
  evidenceStrength?: EvidenceStrength;
  researchStage?: ResearchStage;
  checkedQuery?: string;
  sourceQualityScore?: number;
  sourceQualityTier?: SourceQualityTier;
  directMoveEvidence?: boolean;
  olderContext?: boolean;
  recencyBucket?: ArticleRecencyBucket;
  duplicateKey?: string;
  whyItMatters?: string;
}

export interface EvidenceHeadline {
  headline: string;
  source: string;
  date: string;
  relevance: AnalystConfidence;
  whyItMatters: string;
  url?: string;
  olderContext?: boolean;
}

export interface HoldingEvidencePacket {
  ticker: string;
  companyName: string;
  currentPrice: number;
  previousClose: number;
  dailyReturn: number;
  portfolioWeight: number;
  contributionToPortfolioReturn: number;
  sector: string;
  sectorContext: string;
  marketContext: string;
  topCompanyArticles: EvidenceHeadline[];
  topSectorArticles: EvidenceHeadline[];
  topMacroArticles: EvidenceHeadline[];
  directCatalystFound: boolean;
  confidence: AnalystConfidence;
  mainLimitation: string;
  priceMoveVerified: boolean;
  contributionMathVerified: boolean;
}

export interface ChatQuestionRoute {
  intent: ChatIntent;
  focusTicker: string | null;
}

export interface ChatEvidenceSelection {
  route: ChatQuestionRoute;
  relevantHoldingEvidence: HoldingEvidencePacket | null;
  topContributorEvidence: HoldingEvidencePacket[];
  rankedArticles: EvidenceHeadline[];
  marketContext: string;
  sectorContext: string;
  relevantPortfolioData: string;
  latestReportSummary: string;
}

export interface StructuredAnalystAnswer {
  directAnswer: string;
  confirmedFacts: string[];
  bestExplanation: string;
  evidenceUsed: EvidenceHeadline[];
  whatIsUnclear: string;
  confidence: AnalystConfidence;
  limitation: string;
}

export interface TickerEvidenceStatus {
  ticker: string;
  priceMovementVerified: boolean;
  companySpecificCatalystFound: boolean;
  sectorContextFound: boolean;
  macroContextFound: boolean;
  explanationConfidence: ConfidenceLevel;
  mainLimitation: string;
  confirmedDrivers: string[];
  inferredDrivers: string[];
}

export interface PortfolioSummary {
  totalPortfolioValue: number;
  totalDailyReturn: number;
  totalDollarChange: number;
  topNegativeContributor: PortfolioContribution;
  topPositiveContributor: PortfolioContribution;
  mainDriverCategory: DriverCategory;
  confidenceLevel: ConfidenceLevel;
  dataUpdatedAt: string | null;
}

export interface ValidationIssue {
  severity: ValidationSeverity;
  message: string;
}

export interface ValidationReport {
  passed: boolean;
  issues: ValidationIssue[];
  articleLevelEvidenceOnly: boolean;
  companyResearchAttempted: boolean;
  sectorResearchAttempted: boolean;
  macroResearchAttempted: boolean;
}

export interface ExplanationRequest {
  asOfDate: string;
  llmMode?: LlmMode;
  holdings: PortfolioHolding[];
  contributions: PortfolioContribution[];
  summary: PortfolioSummary;
  marketContext: MarketContext;
  newsArticles?: NewsArticle[];
  usingDemoNews?: boolean;
  newsLastRefreshedAt?: string;
  usingDemoQuotes?: boolean;
  quoteLastUpdatedAt?: string;
  researchQueriesChecked?: string[];
  validationReport?: ValidationReport;
  holdingEvidence?: HoldingEvidencePacket[];
  topHeadlines?: EvidenceHeadline[];
}

export interface ExplanationResponse {
  explanation: string;
  safe: boolean;
  warning?: string;
  flaggedTerms?: string[];
  model?: string;
  revised?: boolean;
  qualityPassed?: boolean;
  generatedAt?: string;
  newsArticleCount?: number;
  usingDemoNews?: boolean;
  researchQueriesChecked?: string[];
  validationReport?: ValidationReport;
  holdingEvidence?: HoldingEvidencePacket[];
  topHeadlines?: EvidenceHeadline[];
}

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest extends ExplanationRequest {
  question: string;
  messages: ChatMessage[];
  explanation?: string | null;
}

export interface ChatResponse {
  answer: string;
  safe: boolean;
  warning?: string;
  flaggedTerms?: string[];
  model?: string;
  generatedAt?: string;
  researchQueriesChecked?: string[];
  structuredAnswer?: StructuredAnalystAnswer;
  routedQuestion?: ChatQuestionRoute;
}

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface NewsResponse {
  articles: NewsArticle[];
  usingDemoNews: boolean;
  lastRefreshedAt: string;
  error?: string;
  queriesChecked: string[];
}

export interface QuoteResponse {
  quotes: QuoteData[];
  usingDemoQuotes: boolean;
  lastUpdatedAt: string;
  error?: string;
}

export interface OllamaHealthResponse {
  connected: boolean;
  modelAvailable: boolean;
  modelName: string;
  checkedAt: string;
  error?: string;
}

export interface ChartPoint {
  date: string;
  close: number;
  normalizedChangePercent: number;
}

export interface ChartSeries {
  ticker: string;
  company: string;
  points: ChartPoint[];
}

export interface ChartResponse {
  series: ChartSeries[];
  range: ChartRange;
  usingDemoData: boolean;
  lastUpdatedAt: string;
  error?: string;
}
