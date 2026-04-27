import {
  formatCurrency,
  formatSignedCurrency,
  formatSignedPercent
} from "@/lib/portfolioMath";
import type { PortfolioSummary } from "@/types/portfolio";

interface SummaryCardsProps {
  summary: PortfolioSummary;
}

function valueColor(value: number) {
  return value >= 0 ? "text-emerald-300" : "text-rose-300";
}

function formatTimestamp(value: string | null) {
  if (!value) {
    return "Not yet available";
  }

  const parsed = Date.parse(value);

  if (Number.isNaN(parsed)) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(parsed);
}

export default function SummaryCards({ summary }: SummaryCardsProps) {
  const cards = [
    {
      label: "Total portfolio value",
      value: formatCurrency(summary.totalPortfolioValue),
      tone: "text-white"
    },
    {
      label: "Total daily portfolio return",
      value: formatSignedPercent(summary.totalDailyReturn),
      tone: valueColor(summary.totalDailyReturn)
    },
    {
      label: "Dollar change",
      value: formatSignedCurrency(summary.totalDollarChange),
      tone: valueColor(summary.totalDollarChange)
    },
    {
      label: "Top negative contributor",
      value: `${summary.topNegativeContributor.ticker} (${formatSignedPercent(summary.topNegativeContributor.contribution)})`,
      tone: "text-rose-200"
    },
    {
      label: "Top positive contributor",
      value: `${summary.topPositiveContributor.ticker} (${formatSignedPercent(summary.topPositiveContributor.contribution)})`,
      tone: "text-emerald-200"
    },
    {
      label: "Data last updated",
      value: formatTimestamp(summary.dataUpdatedAt),
      tone: "text-cyan-100"
    }
  ];

  return (
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => (
        <article
          className="panel metric-glow rounded-[1.75rem] p-5"
          key={card.label}
        >
          <p className="text-xs uppercase tracking-[0.18em] text-slate-300/65">
            {card.label}
          </p>
          <p className={`mt-5 text-2xl font-semibold ${card.tone}`}>{card.value}</p>
        </article>
      ))}
    </section>
  );
}
