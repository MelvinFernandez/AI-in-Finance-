import YahooFinance from "yahoo-finance2";
import { defaultSectorMap, demoQuoteMap } from "@/lib/mockData";
import type { QuoteData, QuoteResponse } from "@/types/portfolio";

const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"]
});

function round(value: number, digits = 2) {
  return Number(value.toFixed(digits));
}

function normalizeTicker(ticker: string) {
  return ticker.trim().toUpperCase();
}

function buildDemoQuote(ticker: string): QuoteData {
  return (
    demoQuoteMap[ticker] ?? {
      ticker,
      company: ticker || "Unknown holding",
      currentPrice: 0,
      previousClose: 0,
      dailyPriceChange: 0,
      dailyPercentReturn: 0,
      marketTimestamp: null,
      dataSource: "Demo price feed",
      sector: defaultSectorMap[ticker] ?? "Unknown"
    }
  );
}

async function fetchLiveQuote(ticker: string): Promise<QuoteData> {
  const result = await yahooFinance.quote(ticker);
  const currentPrice =
    result.regularMarketPrice ??
    result.postMarketPrice ??
    result.preMarketPrice ??
    0;
  const previousClose =
    result.regularMarketPreviousClose ??
    result.previousClose ??
    currentPrice;
  const dailyPriceChange = currentPrice - previousClose;
  const dailyPercentReturn =
    previousClose > 0 ? (dailyPriceChange / previousClose) * 100 : 0;

  return {
    ticker,
    company: result.longName ?? result.shortName ?? ticker,
    currentPrice: round(currentPrice),
    previousClose: round(previousClose),
    dailyPriceChange: round(dailyPriceChange),
    dailyPercentReturn: round(dailyPercentReturn),
    marketTimestamp: result.regularMarketTime
      ? new Date(result.regularMarketTime).toISOString()
      : null,
    dataSource: result.quoteSourceName ?? "Yahoo Finance",
    sector: defaultSectorMap[ticker] ?? "Unknown"
  };
}

export async function fetchQuotes(tickers: string[]): Promise<QuoteResponse> {
  const normalizedTickers = Array.from(
    new Set(
      tickers
        .map((ticker) => normalizeTicker(ticker))
        .filter(Boolean)
    )
  );

  if (normalizedTickers.length === 0) {
    return {
      quotes: [],
      usingDemoQuotes: true,
      lastUpdatedAt: new Date().toISOString(),
      error: "Live stock data could not be refreshed. Using demo prices."
    };
  }

  const results = await Promise.allSettled(
    normalizedTickers.map((ticker) => fetchLiveQuote(ticker))
  );

  const liveQuotes = results
    .flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));

  if (liveQuotes.length === normalizedTickers.length) {
    return {
      quotes: liveQuotes,
      usingDemoQuotes: false,
      lastUpdatedAt: new Date().toISOString()
    };
  }

  const quotes = normalizedTickers.map((ticker) => {
    const liveQuote = liveQuotes.find((quote) => quote.ticker === ticker);
    return liveQuote ?? buildDemoQuote(ticker);
  });

  return {
    quotes,
    usingDemoQuotes: true,
    lastUpdatedAt: new Date().toISOString(),
    error: "Live stock data could not be refreshed. Using demo prices."
  };
}
