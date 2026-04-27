"use client";

import { useMemo, useState } from "react";
import type { ChartRange, ChartResponse, ChartSeries } from "@/types/portfolio";

interface StockChartPanelProps {
  activeTickers: string[];
  chartInputTicker: string;
  chartResponse: ChartResponse | null;
  isLoading: boolean;
  onAddTicker: () => void;
  onChartInputTickerChange: (ticker: string) => void;
  onRangeChange: (range: ChartRange) => void;
  onRemoveTicker: (ticker: string) => void;
  onToggleTicker: (ticker: string) => void;
  selectedRange: ChartRange;
  visibleTickers: string[];
}

const chartRanges: ChartRange[] = ["1D", "5D", "1M", "6M", "YTD", "1Y"];
const chartColors = ["#67e8f9", "#a78bfa", "#34d399", "#f59e0b", "#fb7185", "#facc15", "#60a5fa"];

function formatTimestamp(value: string, range: ChartRange) {
  const parsed = Date.parse(value);

  if (Number.isNaN(parsed)) {
    return value;
  }

  if (range === "1D") {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit"
    }).format(parsed);
  }

  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(parsed);
}

function buildPath(points: Array<{ x: number; y: number }>) {
  return points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
}

export default function StockChartPanel({
  activeTickers,
  chartInputTicker,
  chartResponse,
  isLoading,
  onAddTicker,
  onChartInputTickerChange,
  onRangeChange,
  onRemoveTicker,
  onToggleTicker,
  selectedRange,
  visibleTickers
}: StockChartPanelProps) {
  const [hoveredPoint, setHoveredPoint] = useState<{
    ticker: string;
    date: string;
    close: number;
    normalizedChangePercent: number;
    x: number;
    y: number;
    color: string;
  } | null>(null);

  const chartSeries = useMemo(() => {
    const filtered = (chartResponse?.series ?? []).filter(
      (series) => visibleTickers.includes(series.ticker) && series.points.length > 0
    );

    if (filtered.length === 0) {
      return {
        series: [] as Array<ChartSeries & { color: string; path: string; scaledPoints: Array<{ x: number; y: number }> }>,
        xLabels: [] as string[]
      };
    }

    const allValues = filtered.flatMap((series) =>
      series.points.map((point) => point.normalizedChangePercent)
    );
    const minValue = Math.min(...allValues, -1);
    const maxValue = Math.max(...allValues, 1);
    const width = 880;
    const height = 280;
    const padding = 28;

    const scaledSeries = filtered.map((series, index) => {
      const scaledPoints = series.points.map((point, pointIndex) => {
        const x =
          padding +
          (pointIndex / Math.max(series.points.length - 1, 1)) * (width - padding * 2);
        const normalized = (point.normalizedChangePercent - minValue) / Math.max(maxValue - minValue, 0.01);
        const y = height - padding - normalized * (height - padding * 2);

        return { x, y };
      });

      return {
        ...series,
        color: chartColors[index % chartColors.length],
        scaledPoints,
        path: buildPath(scaledPoints)
      };
    });

    return {
      series: scaledSeries,
      xLabels: filtered[0].points.map((point) => point.date)
    };
  }, [chartResponse, visibleTickers]);

  const emptyStateMessage =
    activeTickers.length === 0
      ? "Add at least one ticker to the chart."
      : visibleTickers.length === 0
        ? "Show at least one ticker to view the chart."
        : "No chart data is available for the selected range.";

  return (
    <section className="panel rounded-[2rem] p-6 sm:p-8">
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
            Price chart
          </p>
          <h2 className="display-font mt-2 text-3xl text-white">
            Portfolio stocks over time
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300/78">
            Compare portfolio names on a percentage basis so multi-stock moves stay readable.
          </p>
        </div>

        <div className="flex flex-col gap-3 xl:items-end">
          <div className="flex flex-wrap gap-2">
            {chartRanges.map((range) => (
              <button
                className={`rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                  selectedRange === range
                    ? "border-cyan-200/25 bg-cyan-300/15 text-cyan-50"
                    : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
                }`}
                key={range}
                onClick={() => onRangeChange(range)}
                type="button"
              >
                {range}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              className="w-32 rounded-full border border-white/10 bg-slate-950/35 px-4 py-2 text-sm uppercase text-white outline-none transition focus:border-cyan-200/30"
              onChange={(event) => onChartInputTickerChange(event.target.value)}
              placeholder="Add ticker"
              value={chartInputTicker}
            />
            <button
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"
              onClick={onAddTicker}
              type="button"
            >
              Add to chart
            </button>
          </div>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {activeTickers.map((ticker) => {
          const isVisible = visibleTickers.includes(ticker);

          return (
            <div
              className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs uppercase tracking-[0.18em] ${
                isVisible
                  ? "border-cyan-200/25 bg-cyan-300/12 text-cyan-50"
                  : "border-white/10 bg-white/5 text-slate-300"
              }`}
              key={ticker}
            >
              <button onClick={() => onToggleTicker(ticker)} type="button">
                {ticker}
              </button>
              <button
                aria-label={`Remove ${ticker} from the chart`}
                className="text-[10px] font-semibold text-slate-200/80 hover:text-white"
                onClick={() => onRemoveTicker(ticker)}
                type="button"
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>

      {chartResponse?.error ? (
        <div className="mb-4 rounded-[1.5rem] border border-amber-200/20 bg-amber-300/10 p-4 text-sm leading-6 text-amber-50/90">
          {chartResponse.error}
        </div>
      ) : null}

      <div className="relative rounded-[1.5rem] border border-white/8 bg-slate-950/25 p-4">
        {isLoading ? (
          <div className="flex h-[320px] items-center justify-center text-sm text-slate-300/78">
            Loading chart data...
          </div>
        ) : chartSeries.series.length === 0 ? (
          <div className="flex h-[320px] items-center justify-center text-sm text-slate-300/78">
            {emptyStateMessage}
          </div>
        ) : (
          <div className="relative">
            <svg className="h-[320px] w-full" viewBox="0 0 880 320">
              {[0, 1, 2, 3, 4].map((index) => {
                const y = 28 + index * 58;
                return (
                  <line
                    key={index}
                    x1="28"
                    x2="852"
                    y1={y}
                    y2={y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeDasharray="4 6"
                  />
                );
              })}

              {chartSeries.series.map((series) => (
                <g key={series.ticker}>
                  <path d={series.path} fill="none" stroke={series.color} strokeWidth="3" />
                  {series.points.map((point, index) => {
                    const scaledPoint = series.scaledPoints[index];

                    return (
                      <circle
                        cx={scaledPoint.x}
                        cy={scaledPoint.y}
                        fill={series.color}
                        key={`${series.ticker}-${point.date}`}
                        onMouseEnter={() =>
                          setHoveredPoint({
                            ticker: series.ticker,
                            date: point.date,
                            close: point.close,
                            normalizedChangePercent: point.normalizedChangePercent,
                            x: scaledPoint.x,
                            y: scaledPoint.y,
                            color: series.color
                          })
                        }
                        onMouseLeave={() => setHoveredPoint(null)}
                        r="4"
                      />
                    );
                  })}
                </g>
              ))}
            </svg>

            {hoveredPoint ? (
              <div
                className="pointer-events-none absolute rounded-2xl border border-white/10 bg-slate-950/95 px-4 py-3 text-xs text-white shadow-2xl"
                style={{
                  left: `${Math.min(Math.max(hoveredPoint.x / 8.8, 8), 78)}%`,
                  top: `${Math.max((hoveredPoint.y / 3.2) - 20, 4)}%`
                }}
              >
                <p className="font-semibold" style={{ color: hoveredPoint.color }}>
                  {hoveredPoint.ticker}
                </p>
                <p>{formatTimestamp(hoveredPoint.date, selectedRange)}</p>
                <p>Price: ${hoveredPoint.close.toFixed(2)}</p>
                <p>Change: {hoveredPoint.normalizedChangePercent.toFixed(2)}%</p>
              </div>
            ) : null}

            <div className="mt-3 flex justify-between text-xs uppercase tracking-[0.18em] text-slate-400/80">
              <span>
                {chartSeries.xLabels[0]
                  ? formatTimestamp(chartSeries.xLabels[0], selectedRange)
                  : ""}
              </span>
              <span>
                {chartSeries.xLabels.at(-1)
                  ? formatTimestamp(chartSeries.xLabels.at(-1) as string, selectedRange)
                  : ""}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
