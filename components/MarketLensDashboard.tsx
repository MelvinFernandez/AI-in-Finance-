"use client";

import { useEffect, useMemo, useState } from "react";
import ChatPanel from "@/components/ChatPanel";
import Disclaimer from "@/components/Disclaimer";
import ExplanationPanel from "@/components/ExplanationPanel";
import LocalAISetup from "@/components/LocalAISetup";
import NewsContext from "@/components/NewsContext";
import PortfolioEditor from "@/components/PortfolioEditor";
import PortfolioTable from "@/components/PortfolioTable";
import ProductFraming from "@/components/ProductFraming";
import StockChartPanel from "@/components/StockChartPanel";
import SummaryCards from "@/components/SummaryCards";
import {
  defaultSectorMap,
  demoEditableHoldings,
  demoNewsArticles,
  demoQuoteMap
} from "@/lib/mockData";
import {
  buildPortfolioSummary,
  calculatePortfolioHoldings,
  normalizeHolding
} from "@/lib/portfolioMath";
import type {
  ChartRange,
  ChartResponse,
  EditableHolding,
  ExplanationRequest,
  ExplanationResponse,
  MarketContext,
  NewsResponse,
  OllamaHealthResponse,
  QuoteData,
  QuoteResponse
} from "@/types/portfolio";

interface MarketLensDashboardProps {
  asOfDate: string;
  marketContext: MarketContext;
}

function buildInitialQuoteResponse(): QuoteResponse {
  return {
    quotes: Object.values(demoQuoteMap),
    usingDemoQuotes: true,
    lastUpdatedAt: new Date().toISOString(),
    error: "Live stock data could not be refreshed. Using demo prices."
  };
}

function buildInitialNewsResponse(): NewsResponse {
  return {
    articles: demoNewsArticles,
    usingDemoNews: true,
    lastRefreshedAt: new Date().toISOString(),
    error:
      "News could not be refreshed. The explanation will use portfolio data and demo market context only.",
    queriesChecked: []
  };
}

export default function MarketLensDashboard({
  asOfDate,
  marketContext
}: MarketLensDashboardProps) {
  const [editableHoldings, setEditableHoldings] =
    useState<EditableHolding[]>(demoEditableHoldings);
  const [quoteResponse, setQuoteResponse] = useState<QuoteResponse>(
    buildInitialQuoteResponse()
  );
  const [newsResponse, setNewsResponse] = useState<NewsResponse>(
    buildInitialNewsResponse()
  );
  const [chartResponse, setChartResponse] = useState<ChartResponse | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>("1M");
  const [chartTickers, setChartTickers] = useState<string[]>(
    demoEditableHoldings.map((holding) => holding.ticker)
  );
  const [visibleChartTickers, setVisibleChartTickers] = useState<string[]>(
    demoEditableHoldings.map((holding) => holding.ticker)
  );
  const [chartInputTicker, setChartInputTicker] = useState("");
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [explanation, setExplanation] = useState<ExplanationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshingQuotes, setIsRefreshingQuotes] = useState(false);
  const [isRefreshingNews, setIsRefreshingNews] = useState(false);
  const [ollamaStatus, setOllamaStatus] = useState<OllamaHealthResponse | null>(null);
  const [isCheckingOllamaStatus, setIsCheckingOllamaStatus] = useState(false);

  const normalizedEditableHoldings = useMemo(
    () => editableHoldings.map(normalizeHolding),
    [editableHoldings]
  );

  const contributions = useMemo(
    () => calculatePortfolioHoldings(normalizedEditableHoldings, quoteResponse.quotes),
    [normalizedEditableHoldings, quoteResponse.quotes]
  );

  const tickerList = useMemo(
    () => normalizedEditableHoldings.map((holding) => holding.ticker).filter(Boolean),
    [normalizedEditableHoldings]
  );
  const tickerListKey = useMemo(() => tickerList.join("|"), [tickerList]);

  const summary = useMemo(
    () =>
      buildPortfolioSummary(
        contributions,
        marketContext,
        quoteResponse.lastUpdatedAt ?? null
      ),
    [contributions, marketContext, quoteResponse.lastUpdatedAt]
  );

  const explanationRequest: ExplanationRequest = useMemo(
    () => ({
      asOfDate,
      llmMode: "local",
      holdings: contributions,
      contributions,
      summary,
      marketContext,
      newsArticles: newsResponse.articles,
      usingDemoNews: newsResponse.usingDemoNews,
      newsLastRefreshedAt: newsResponse.lastRefreshedAt,
      usingDemoQuotes: quoteResponse.usingDemoQuotes,
      quoteLastUpdatedAt: quoteResponse.lastUpdatedAt,
      researchQueriesChecked: newsResponse.queriesChecked
    }),
    [asOfDate, contributions, marketContext, newsResponse, quoteResponse, summary]
  );

  useEffect(() => {
    void refreshQuotes();
  }, []);

  useEffect(() => {
    void refreshNews();
  }, [tickerListKey]);

  useEffect(() => {
    void refreshOllamaStatus();
  }, []);

  useEffect(() => {
    setChartTickers((currentTickers) =>
      Array.from(new Set([...currentTickers, ...tickerList])).filter(Boolean)
    );
    setVisibleChartTickers((currentTickers) =>
      Array.from(new Set([...currentTickers, ...tickerList])).filter(Boolean)
    );
  }, [tickerListKey]);

  useEffect(() => {
    if (chartTickers.length > 0) {
      void refreshChart();
      return;
    }

    setChartResponse(null);
  }, [chartRange, chartTickers.join("|")]);

  function clearGeneratedState() {
    setExplanation(null);
    setError(null);
  }

  function getTickers() {
    return normalizedEditableHoldings.map((holding) => holding.ticker).filter(Boolean);
  }

  async function refreshQuotes() {
    setIsRefreshingQuotes(true);

    try {
      const response = await fetch("/api/quotes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tickers: getTickers()
        })
      });
      const data = (await response.json()) as QuoteResponse & { error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Live stock data could not be refreshed. Using demo prices.");
      }

      setQuoteResponse(data);
    } catch (requestError) {
      const fallbackQuotes: QuoteData[] = getTickers().map((ticker) => {
        const quote = demoQuoteMap[ticker];

        return (
          quote ?? {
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
      });

      setQuoteResponse({
        quotes: fallbackQuotes,
        usingDemoQuotes: true,
        lastUpdatedAt: new Date().toISOString(),
        error:
          requestError instanceof Error
            ? requestError.message
            : "Live stock data could not be refreshed. Using demo prices."
      });
    } finally {
      clearGeneratedState();
      setIsRefreshingQuotes(false);
    }
  }

  async function refreshNews() {
    setIsRefreshingNews(true);

    try {
      const response = await fetch("/api/news", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          holdings: normalizedEditableHoldings
        })
      });
      const data = (await response.json()) as NewsResponse;
      setNewsResponse(data);
    } catch {
      setNewsResponse(buildInitialNewsResponse());
    } finally {
      clearGeneratedState();
      setIsRefreshingNews(false);
    }
  }

  async function refreshChart() {
    setIsLoadingChart(true);

    try {
      const response = await fetch("/api/chart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tickers: chartTickers,
          range: chartRange
        })
      });
      const data = (await response.json()) as ChartResponse & { error?: string };

      if (
        !response.ok ||
        !Array.isArray(data.series) ||
        data.series.every((series) => series.points.length === 0)
      ) {
        throw new Error(data.error ?? "Historical chart data could not be refreshed.");
      }

      setChartResponse(data);
    } catch (requestError) {
      setChartResponse({
        series: [],
        range: chartRange,
        usingDemoData: true,
        lastUpdatedAt: new Date().toISOString(),
        error:
          requestError instanceof Error
            ? requestError.message
            : "Historical chart data could not be refreshed."
      });
    } finally {
      setIsLoadingChart(false);
    }
  }

  async function refreshOllamaStatus() {
    setIsCheckingOllamaStatus(true);

    try {
      const response = await fetch("/api/ollama-health", {
        cache: "no-store"
      });
      const data = (await response.json()) as OllamaHealthResponse;
      setOllamaStatus(data);
    } catch {
      setOllamaStatus({
        connected: false,
        modelAvailable: false,
        modelName: "llama3.1:8b",
        checkedAt: new Date().toISOString(),
        error:
          "Could not reach Ollama at http://localhost:11434. Make sure Ollama is running and llama3.1:8b is installed."
      });
    } finally {
      setIsCheckingOllamaStatus(false);
    }
  }

  function updateHolding(index: number, nextHolding: EditableHolding) {
    setEditableHoldings((currentHoldings) =>
      currentHoldings.map((holding, currentIndex) =>
        currentIndex === index ? normalizeHolding(nextHolding) : holding
      )
    );
    clearGeneratedState();
  }

  async function handleGenerateExplanation() {
    setError(null);
    setExplanation(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(explanationRequest)
      });
      const data = (await response.json()) as ExplanationResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Explanation generation failed.");
      }

      setExplanation(data);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Explanation generation failed."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="px-6 py-8 sm:px-10 lg:px-14 lg:py-12">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6">
        <ProductFraming />
        <LocalAISetup
          isCheckingStatus={isCheckingOllamaStatus}
          onRefreshStatus={() => {
            void refreshOllamaStatus();
          }}
          status={ollamaStatus}
        />
        <PortfolioEditor
          isRefreshingNews={isRefreshingNews}
          isRefreshingQuotes={isRefreshingQuotes}
          onAddHolding={() => {
            setEditableHoldings((currentHoldings) => [
              ...currentHoldings,
              { ticker: "", shares: 0, averageCost: 0 }
            ]);
            clearGeneratedState();
          }}
          onRefreshNews={() => {
            void refreshNews();
          }}
          onRefreshQuotes={() => {
            void refreshQuotes();
          }}
          onResetPortfolio={() => {
            setEditableHoldings(demoEditableHoldings);
            setQuoteResponse(buildInitialQuoteResponse());
            setNewsResponse(buildInitialNewsResponse());
            setChartTickers(demoEditableHoldings.map((holding) => holding.ticker));
            setVisibleChartTickers(demoEditableHoldings.map((holding) => holding.ticker));
            clearGeneratedState();
          }}
          usingDemoNews={newsResponse.usingDemoNews}
          usingDemoQuotes={quoteResponse.usingDemoQuotes}
        />
        <SummaryCards summary={summary} />
        <PortfolioTable
          holdings={contributions}
          onAverageCostChange={(index, averageCost) => {
            updateHolding(index, {
              ...editableHoldings[index],
              averageCost
            });
          }}
          onRemoveHolding={(index) => {
            const removedTicker = editableHoldings[index]?.ticker?.trim().toUpperCase();

            setEditableHoldings((currentHoldings) =>
              currentHoldings.filter((_, currentIndex) => currentIndex !== index)
            );

            if (removedTicker) {
              setChartTickers((currentTickers) =>
                currentTickers.filter((ticker) => ticker !== removedTicker)
              );
              setVisibleChartTickers((currentTickers) =>
                currentTickers.filter((ticker) => ticker !== removedTicker)
              );
            }

            clearGeneratedState();
          }}
          onSharesChange={(index, shares) => {
            updateHolding(index, {
              ...editableHoldings[index],
              shares
            });
          }}
          onTickerChange={(index, ticker) => {
            updateHolding(index, {
              ...editableHoldings[index],
              ticker
            });
          }}
        />
        <StockChartPanel
          activeTickers={chartTickers}
          chartInputTicker={chartInputTicker}
          chartResponse={chartResponse}
          isLoading={isLoadingChart}
          onAddTicker={() => {
            const normalizedTicker = chartInputTicker.trim().toUpperCase();

            if (!normalizedTicker) {
              return;
            }

            setChartTickers((currentTickers) =>
              Array.from(new Set([...currentTickers, normalizedTicker]))
            );
            setVisibleChartTickers((currentTickers) =>
              Array.from(new Set([...currentTickers, normalizedTicker]))
            );
            setChartInputTicker("");
          }}
          onChartInputTickerChange={setChartInputTicker}
          onRangeChange={setChartRange}
          onRemoveTicker={(ticker) => {
            setChartTickers((currentTickers) =>
              currentTickers.filter((currentTicker) => currentTicker !== ticker)
            );
            setVisibleChartTickers((currentTickers) =>
              currentTickers.filter((currentTicker) => currentTicker !== ticker)
            );
          }}
          onToggleTicker={(ticker) => {
            setVisibleChartTickers((currentTickers) =>
              currentTickers.includes(ticker)
                ? currentTickers.filter((currentTicker) => currentTicker !== ticker)
                : [...currentTickers, ticker]
            );
          }}
          selectedRange={chartRange}
          visibleTickers={visibleChartTickers}
        />

        <div className="panel rounded-[2rem] p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
                Explain workflow
              </p>
              <h2 className="display-font mt-2 text-3xl text-white">
                Generate the daily explanation report
              </h2>
            </div>
            <button
              className="rounded-full border border-cyan-200/25 bg-cyan-300/15 px-6 py-3 text-sm font-semibold text-cyan-50 transition hover:bg-cyan-300/22 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/6 disabled:text-slate-300/55"
              disabled={isLoading}
              onClick={handleGenerateExplanation}
              type="button"
            >
              {isLoading ? "Generating..." : "Explain today's move with AI"}
            </button>
          </div>
        </div>

        <ExplanationPanel
          error={error}
          explanation={explanation}
          isLoading={isLoading}
          llmMode="local"
        />
        <ChatPanel
          explanation={explanation?.safe ? explanation.explanation : null}
          llmMode="local"
          newsArticles={newsResponse.articles}
          portfolioContext={explanationRequest}
          usingDemoNews={newsResponse.usingDemoNews}
          usingDemoQuotes={quoteResponse.usingDemoQuotes}
        />
        <NewsContext
          articles={newsResponse.articles}
          isRefreshing={isRefreshingNews}
          lastRefreshedAt={newsResponse.lastRefreshedAt}
          message={newsResponse.error ?? null}
          onRefresh={() => {
            void refreshNews();
          }}
          queriesChecked={newsResponse.queriesChecked}
          usingDemoNews={newsResponse.usingDemoNews}
        />
        <Disclaimer />
      </div>
    </div>
  );
}
