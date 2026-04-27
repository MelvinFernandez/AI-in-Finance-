import type {
  ConfidenceLevel,
  DriverCategory,
  EditableHolding,
  MarketContext,
  PortfolioContribution,
  PortfolioHolding,
  PortfolioSummary,
  QuoteData
} from "../types/portfolio";

const sectorSensitiveTickers = new Set(["AAPL", "NVDA", "MSFT", "TSLA"]);

function round(value: number, digits = 2) {
  return Number(value.toFixed(digits));
}

function emptyHolding(ticker: string, shares: number, averageCost: number): PortfolioHolding {
  return {
    ticker,
    company: ticker || "Unknown holding",
    shares,
    averageCost,
    currentPrice: 0,
    previousClose: 0,
    dailyPriceChange: 0,
    dailyPercentReturn: 0,
    marketTimestamp: null,
    dataSource: "Unavailable",
    sector: "Unknown",
    marketValue: 0,
    weight: 0,
    dailyReturn: 0,
    contribution: 0
  };
}

export function normalizeHolding(holding: EditableHolding): EditableHolding {
  return {
    ticker: holding.ticker.trim().toUpperCase(),
    shares: Number.isFinite(holding.shares) ? Math.max(holding.shares, 0) : 0,
    averageCost: Number.isFinite(holding.averageCost) ? Math.max(holding.averageCost, 0) : 0
  };
}

export function calculatePortfolioHoldings(
  editableHoldings: EditableHolding[],
  quotes: QuoteData[]
): PortfolioContribution[] {
  const quoteMap = new Map(quotes.map((quote) => [quote.ticker.toUpperCase(), quote]));

  const preliminaryHoldings = editableHoldings.map((inputHolding) => {
    const holding = normalizeHolding(inputHolding);
    const quote = quoteMap.get(holding.ticker);

    if (!quote) {
      return emptyHolding(holding.ticker, holding.shares, holding.averageCost);
    }

    const marketValue = holding.shares * quote.currentPrice;
    const dailyReturn =
      quote.previousClose > 0
        ? ((quote.currentPrice - quote.previousClose) / quote.previousClose) * 100
        : 0;

    return {
      ...quote,
      ticker: holding.ticker,
      shares: holding.shares,
      averageCost: holding.averageCost,
      marketValue,
      weight: 0,
      dailyReturn,
      contribution: 0
    } satisfies PortfolioHolding;
  });

  const totalPortfolioValue = preliminaryHoldings.reduce(
    (total, holding) => total + holding.marketValue,
    0
  );

  return preliminaryHoldings.map((holding) => {
    const weight =
      totalPortfolioValue > 0 ? (holding.marketValue / totalPortfolioValue) * 100 : 0;
    const contribution = (weight * holding.dailyReturn) / 100;

    return {
      ...holding,
      marketValue: round(holding.marketValue),
      weight: round(weight),
      dailyReturn: round(dailyReturnMatchesQuote(holding), 2),
      contribution: round(contribution, 2),
      dailyPriceChange: round(holding.dailyPriceChange, 2),
      dailyPercentReturn: round(holding.dailyPercentReturn, 2)
    };
  });
}

export function calculateTotalPortfolioValue(contributions: PortfolioContribution[]) {
  return round(contributions.reduce((total, holding) => total + holding.marketValue, 0));
}

export function calculateTotalPortfolioReturn(contributions: PortfolioContribution[]) {
  return round(contributions.reduce((total, holding) => total + holding.contribution, 0));
}

export function calculateTotalDollarChange(contributions: PortfolioContribution[]) {
  return round(
    contributions.reduce(
      (total, holding) => total + holding.shares * holding.dailyPriceChange,
      0
    )
  );
}

export function dailyReturnMatchesQuote(holding: PortfolioHolding) {
  return holding.previousClose > 0
    ? ((holding.currentPrice - holding.previousClose) / holding.previousClose) * 100
    : 0;
}

export function getDirectionWord(value: number) {
  if (value > 0.05) {
    return "rose";
  }

  if (value < -0.05) {
    return "fell";
  }

  return "was roughly flat";
}

export function getImpactWord(value: number) {
  if (value > 0.02) {
    return "helped";
  }

  if (value < -0.02) {
    return "hurt";
  }

  return "had little effect on";
}

function determineMainDriverCategory(
  contributions: PortfolioContribution[],
  marketContext: MarketContext
): DriverCategory {
  const negativeContributors = contributions.filter((holding) => holding.contribution < 0);
  const positiveContributors = contributions.filter((holding) => holding.contribution > 0);
  const activeContributors = negativeContributors.length > 0 ? negativeContributors : positiveContributors;

  const totalMagnitude = Math.abs(
    activeContributors.reduce((total, holding) => total + holding.contribution, 0)
  );

  if (totalMagnitude === 0) {
    return "Company specific";
  }

  const sectorMagnitude = Math.abs(
    activeContributors
      .filter((holding) => sectorSensitiveTickers.has(holding.ticker))
      .reduce((total, holding) => total + holding.contribution, 0)
  );

  if (
    marketContext.sector.length > 0 &&
    activeContributors.filter((holding) => sectorSensitiveTickers.has(holding.ticker)).length >= 2 &&
    sectorMagnitude / totalMagnitude >= 0.5
  ) {
    return "Sector";
  }

  const broadMarketMagnitude = Math.abs(
    activeContributors
      .filter((holding) => holding.ticker === "SPY")
      .reduce((total, holding) => total + holding.contribution, 0)
  );

  if (marketContext.macro.length > 0 && broadMarketMagnitude / totalMagnitude >= 0.12) {
    return "Macro";
  }

  return "Company specific";
}

function determineConfidenceLevel(
  contributions: PortfolioContribution[],
  totalDailyReturn: number,
  mainDriverCategory: DriverCategory
): ConfidenceLevel {
  const sortedByMagnitude = [...contributions].sort(
    (left, right) => Math.abs(right.contribution) - Math.abs(left.contribution)
  );
  const topTwoImpact = sortedByMagnitude
    .slice(0, 2)
    .reduce((total, holding) => total + Math.abs(holding.contribution), 0);

  if (Math.abs(totalDailyReturn) >= 1 && topTwoImpact >= 0.8 && mainDriverCategory !== "Company specific") {
    return "High";
  }

  if (Math.abs(totalDailyReturn) >= 0.35 || topTwoImpact >= 0.45) {
    return "Medium";
  }

  return "Low";
}

export function buildPortfolioSummary(
  contributions: PortfolioContribution[],
  marketContext: MarketContext,
  dataUpdatedAt: string | null
): PortfolioSummary {
  const sortedByContribution = [...contributions].sort(
    (left, right) => left.contribution - right.contribution
  );
  const totalPortfolioValue = calculateTotalPortfolioValue(contributions);
  const totalDailyReturn = calculateTotalPortfolioReturn(contributions);
  const totalDollarChange = calculateTotalDollarChange(contributions);
  const mainDriverCategory = determineMainDriverCategory(contributions, marketContext);
  const confidenceLevel = determineConfidenceLevel(
    contributions,
    totalDailyReturn,
    mainDriverCategory
  );

  const fallbackHolding = sortedByContribution[0] ?? emptyHolding("CASH", 0, 0);

  return {
    totalPortfolioValue,
    totalDailyReturn,
    totalDollarChange,
    topNegativeContributor: sortedByContribution[0] ?? fallbackHolding,
    topPositiveContributor: [...sortedByContribution].reverse()[0] ?? fallbackHolding,
    mainDriverCategory,
    confidenceLevel,
    dataUpdatedAt
  };
}

export function formatCurrency(value: number, digits = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

export function formatPercent(value: number, digits = 2): string {
  return `${value.toFixed(digits)}%`;
}

export function formatSignedCurrency(value: number, digits = 2): string {
  const absolute = formatCurrency(Math.abs(value), digits);
  return `${value >= 0 ? "+" : "-"}${absolute}`;
}

export function formatSignedPercent(value: number, digits = 2): string {
  const formatted = value.toFixed(digits);
  return `${value > 0 ? "+" : ""}${formatted}%`;
}
