import {
  formatCurrency,
  formatPercent,
  formatSignedPercent
} from "@/lib/portfolioMath";
import type { PortfolioContribution } from "@/types/portfolio";

interface PortfolioTableProps {
  holdings: PortfolioContribution[];
  onAverageCostChange: (index: number, averageCost: number) => void;
  onRemoveHolding: (index: number) => void;
  onSharesChange: (index: number, shares: number) => void;
  onTickerChange: (index: number, ticker: string) => void;
}

export default function PortfolioTable({
  holdings,
  onAverageCostChange,
  onRemoveHolding,
  onSharesChange,
  onTickerChange
}: PortfolioTableProps) {
  return (
    <section className="panel rounded-[2rem] p-5 sm:p-6">
      <div className="mb-5 flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
            Portfolio holdings
          </p>
          <h2 className="display-font mt-2 text-3xl text-white">Holdings table</h2>
        </div>
        <p className="max-w-xl text-sm leading-6 text-slate-300/75">
          Daily contribution is portfolio weight multiplied by each holding&apos;s daily return.
        </p>
      </div>

      <div className="hidden lg:block">
        <div className="overflow-hidden rounded-[1.5rem] border border-white/8">
          <table className="w-full table-fixed text-left">
            <colgroup>
              <col className="w-[8%]" />
              <col className="w-[24%]" />
              <col className="w-[12%]" />
              <col className="w-[12%]" />
              <col className="w-[14%]" />
              <col className="w-[11%]" />
              <col className="w-[11%]" />
              <col className="w-[8%]" />
            </colgroup>
            <thead className="bg-white/5 text-[11px] uppercase tracking-[0.18em] text-slate-300/70">
              <tr>
                <th className="px-3 py-3 font-medium">Ticker</th>
                <th className="px-3 py-3 font-medium">Company</th>
                <th className="px-3 py-3 font-medium">Shares</th>
                <th className="px-3 py-3 font-medium">Current price</th>
                <th className="px-3 py-3 font-medium">Market value</th>
                <th className="px-3 py-3 font-medium">Weight</th>
                <th className="px-3 py-3 font-medium">Daily move</th>
                <th className="px-3 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 bg-slate-950/20 text-sm text-slate-100/90">
              {holdings.map((holding, index) => {
                const tone =
                  holding.contribution >= 0 ? "text-emerald-300" : "text-rose-300";

                return (
                  <tr key={`${holding.ticker}-${index}`} className="align-top transition hover:bg-white/4">
                    <td className="px-3 py-3">
                      <input
                        className="w-full rounded-full border border-white/10 bg-slate-950/35 px-3 py-2 text-xs uppercase text-white outline-none transition focus:border-cyan-200/30"
                        onChange={(event) => onTickerChange(index, event.target.value)}
                        value={holding.ticker}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <p className="max-w-[13rem] whitespace-normal leading-5 text-slate-200/88">
                        {holding.company}
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <span className="text-[11px] uppercase tracking-[0.18em] text-slate-400/80">
                          Avg cost
                        </span>
                        <input
                          className="w-24 rounded-full border border-white/10 bg-slate-950/35 px-3 py-2 text-xs text-white outline-none transition focus:border-cyan-200/30"
                          min={0}
                          onChange={(event) =>
                            onAverageCostChange(index, Number(event.target.value))
                          }
                          step="0.01"
                          type="number"
                          value={holding.averageCost}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        className="w-20 rounded-full border border-white/10 bg-slate-950/35 px-3 py-2 text-xs text-white outline-none transition focus:border-cyan-200/30"
                        min={0}
                        onChange={(event) => onSharesChange(index, Number(event.target.value))}
                        step="1"
                        type="number"
                        value={holding.shares}
                      />
                    </td>
                    <td className="px-3 py-3">{formatCurrency(holding.currentPrice)}</td>
                    <td className="px-3 py-3">{formatCurrency(holding.marketValue)}</td>
                    <td className="px-3 py-3">{formatPercent(holding.weight)}</td>
                    <td className="px-3 py-3">
                      <p className={tone}>{formatSignedPercent(holding.dailyReturn)}</p>
                      <p className={`mt-1 text-xs font-semibold ${tone}`}>
                        Contribution {formatSignedPercent(holding.contribution)}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <button
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] uppercase tracking-[0.18em] text-slate-200/78 transition hover:bg-white/10 hover:text-white"
                        onClick={() => onRemoveHolding(index)}
                        type="button"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:hidden">
        {holdings.map((holding, index) => {
          const tone =
            holding.contribution >= 0 ? "text-emerald-300" : "text-rose-300";

          return (
            <article
              className="rounded-[1.5rem] border border-white/8 bg-white/4 p-4"
              key={`${holding.ticker}-${index}`}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400/80">
                    Ticker
                  </label>
                  <input
                    className="mt-2 w-full rounded-full border border-white/10 bg-slate-950/35 px-4 py-2 text-sm uppercase text-white outline-none transition focus:border-cyan-200/30"
                    onChange={(event) => onTickerChange(index, event.target.value)}
                    value={holding.ticker}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400/80">
                    Shares
                  </label>
                  <input
                    className="mt-2 w-full rounded-full border border-white/10 bg-slate-950/35 px-4 py-2 text-sm text-white outline-none transition focus:border-cyan-200/30"
                    min={0}
                    onChange={(event) => onSharesChange(index, Number(event.target.value))}
                    step="1"
                    type="number"
                    value={holding.shares}
                  />
                </div>
              </div>

              <p className="mt-4 text-sm leading-6 text-slate-200/88">{holding.company}</p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400/80">
                    Average cost
                  </label>
                  <input
                    className="mt-2 w-full rounded-full border border-white/10 bg-slate-950/35 px-4 py-2 text-sm text-white outline-none transition focus:border-cyan-200/30"
                    min={0}
                    onChange={(event) => onAverageCostChange(index, Number(event.target.value))}
                    step="0.01"
                    type="number"
                    value={holding.averageCost}
                  />
                </div>
                <div className="rounded-2xl border border-white/8 bg-slate-950/25 p-4 text-sm text-slate-200/88">
                  <p>Current price: {formatCurrency(holding.currentPrice)}</p>
                  <p>Market value: {formatCurrency(holding.marketValue)}</p>
                  <p>Weight: {formatPercent(holding.weight)}</p>
                  <p className={tone}>Daily move: {formatSignedPercent(holding.dailyReturn)}</p>
                  <p className={tone}>Contribution: {formatSignedPercent(holding.contribution)}</p>
                </div>
              </div>

              <button
                className="mt-4 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase tracking-[0.18em] text-slate-200/78 transition hover:bg-white/10"
                onClick={() => onRemoveHolding(index)}
                type="button"
              >
                Remove holding
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
