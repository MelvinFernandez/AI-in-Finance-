import YahooFinance from "yahoo-finance2";
import { demoQuoteMap } from "@/lib/mockData";
import type { ChartPoint, ChartRange, ChartResponse, ChartSeries } from "@/types/portfolio";

const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"]
});

type ChartInterval = "5m" | "1d";

interface ChartResultQuote {
  close?: number | null;
  date: Date;
}

interface ChartResultLike {
  quotes: ChartResultQuote[];
  meta: {
    longName?: string;
    shortName?: string;
    currentTradingPeriod?: {
      regular?: {
        start?: Date | string;
        end?: Date | string;
      };
    };
  };
}

const dayMs = 24 * 60 * 60 * 1000;

function round(value: number, digits = 2) {
  return Number(value.toFixed(digits));
}

function getRangeConfig(range: ChartRange): { period1: Date; interval: ChartInterval } {
  switch (range) {
    case "1D":
      // Use a wider intraday lookback so weekends and holidays still surface
      // the latest session instead of an empty trailing 24-hour window.
      return { period1: new Date(Date.now() - 3 * dayMs), interval: "5m" };
    case "5D":
      return { period1: new Date(Date.now() - 5 * dayMs), interval: "1d" };
    case "1M":
      return { period1: new Date(Date.now() - 31 * dayMs), interval: "1d" };
    case "6M":
      return { period1: new Date(Date.now() - 183 * dayMs), interval: "1d" };
    case "YTD":
      return { period1: new Date(new Date().getFullYear(), 0, 1), interval: "1d" };
    case "1Y":
      return { period1: new Date(Date.now() - 365 * dayMs), interval: "1d" };
  }
}

function buildDemoSeries(ticker: string, range: ChartRange): ChartSeries {
  const quote = demoQuoteMap[ticker];
  const start = quote?.previousClose ?? 100;
  const end = quote?.currentPrice ?? start;
  const points: ChartPoint[] =
    range === "1D"
      ? Array.from({ length: 20 }, (_, index) => {
          const close = start + ((end - start) * index) / 19;

          return {
            date: new Date(Date.now() - (19 - index) * 20 * 60 * 1000).toISOString(),
            close: round(close),
            normalizedChangePercent: round(((close / start) - 1) * 100)
          };
        })
      : Array.from({ length: 20 }, (_, index) => {
          const close = start + ((end - start) * index) / 19;

          return {
            date: new Date(Date.now() - (19 - index) * dayMs).toISOString(),
            close: round(close),
            normalizedChangePercent: round(((close / start) - 1) * 100)
          };
        });

  return {
    ticker,
    company: quote?.company ?? ticker,
    points
  };
}

function parseTimestamp(value?: Date | string) {
  if (!value) {
    return null;
  }

  const parsed = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function selectValidQuotes(result: ChartResultLike, range: ChartRange) {
  const validQuotes = result.quotes.filter(
    (quote): quote is ChartResultQuote & { close: number } =>
      typeof quote.close === "number" && Number.isFinite(quote.close)
  );

  if (range !== "1D" || validQuotes.length === 0) {
    return validQuotes;
  }

  const regularStart = parseTimestamp(result.meta.currentTradingPeriod?.regular?.start);
  const regularEnd = parseTimestamp(result.meta.currentTradingPeriod?.regular?.end);

  if (regularStart !== null && regularEnd !== null) {
    const regularSessionQuotes = validQuotes.filter((quote) => {
      const timestamp = quote.date.getTime();
      return timestamp >= regularStart && timestamp <= regularEnd;
    });

    if (regularSessionQuotes.length > 0) {
      return regularSessionQuotes;
    }
  }

  const latestDay = validQuotes.at(-1)?.date.toISOString().slice(0, 10);

  if (!latestDay) {
    return validQuotes;
  }

  const latestDayQuotes = validQuotes.filter(
    (quote) => quote.date.toISOString().slice(0, 10) === latestDay
  );

  return latestDayQuotes.length > 0 ? latestDayQuotes : validQuotes;
}

async function fetchSeriesForTicker(ticker: string, range: ChartRange): Promise<ChartSeries> {
  const config = getRangeConfig(range);
  const result = await yahooFinance.chart(ticker, {
    period1: config.period1,
    interval: config.interval
  });

  const validQuotes = selectValidQuotes(result as ChartResultLike, range);

  if (validQuotes.length === 0) {
    throw new Error(`No chart points were returned for ${ticker}.`);
  }

  const baseClose = validQuotes[0]?.close ?? 0;

  return {
    ticker,
    company: result.meta.longName ?? result.meta.shortName ?? ticker,
    points: validQuotes.map((quote) => ({
      date: quote.date.toISOString(),
      close: round(quote.close ?? 0),
      normalizedChangePercent:
        baseClose > 0
          ? round((((quote.close ?? 0) / baseClose) - 1) * 100)
          : 0
    }))
  };
}

export async function fetchChartSeries(
  tickers: string[],
  range: ChartRange
): Promise<ChartResponse> {
  const normalizedTickers = Array.from(
    new Set(
      tickers.map((ticker) => ticker.trim().toUpperCase()).filter(Boolean)
    )
  );

  const results = await Promise.allSettled(
    normalizedTickers.map((ticker) => fetchSeriesForTicker(ticker, range))
  );
  const series = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : []
  );

  if (series.length === normalizedTickers.length) {
    return {
      series,
      range,
      usingDemoData: false,
      lastUpdatedAt: new Date().toISOString()
    };
  }

  return {
    series: normalizedTickers.map((ticker) => {
      const liveSeries = series.find((entry) => entry.ticker === ticker);
      return liveSeries ?? buildDemoSeries(ticker, range);
    }),
    range,
    usingDemoData: true,
    lastUpdatedAt: new Date().toISOString(),
    error: "Historical chart data could not be fully refreshed. Using demo chart data where needed."
  };
}
