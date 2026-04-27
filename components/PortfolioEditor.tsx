interface PortfolioEditorProps {
  isRefreshingNews: boolean;
  isRefreshingQuotes: boolean;
  onAddHolding: () => void;
  onRefreshNews: () => void;
  onRefreshQuotes: () => void;
  onResetPortfolio: () => void;
  usingDemoNews: boolean;
  usingDemoQuotes: boolean;
}

export default function PortfolioEditor({
  isRefreshingNews,
  isRefreshingQuotes,
  onAddHolding,
  onRefreshNews,
  onRefreshQuotes,
  onResetPortfolio,
  usingDemoNews,
  usingDemoQuotes
}: PortfolioEditorProps) {
  return (
    <section className="panel rounded-[2rem] p-6 sm:p-8">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
            Portfolio editor
          </p>
          <h2 className="display-font mt-2 text-3xl text-white">
            Edit holdings and refresh the market snapshot
          </h2>
          <p className="mt-4 text-sm leading-7 text-slate-200/78 sm:text-base">
            Update tickers, share counts, and average cost, refresh live quotes,
            and rerun the explanation with the latest portfolio math, deeper
            market research, and your local Ollama model.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <div className="rounded-full border border-emerald-200/20 bg-emerald-300/10 px-4 py-2 text-xs uppercase tracking-[0.18em] text-emerald-50">
            Local Ollama mode
          </div>
          <div className="flex flex-wrap gap-2 text-xs uppercase tracking-[0.18em] text-slate-300/72">
            {usingDemoQuotes ? (
              <span className="rounded-full border border-amber-200/20 bg-amber-300/10 px-3 py-1 text-amber-100">
                Using demo stock data because live quotes are unavailable.
              </span>
            ) : null}
            {usingDemoNews ? (
              <span className="rounded-full border border-amber-200/20 bg-amber-300/10 px-3 py-1 text-amber-100">
                Using demo news because live news is unavailable.
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          className="rounded-full border border-cyan-200/25 bg-cyan-300/15 px-5 py-3 text-sm font-semibold text-cyan-50 transition hover:bg-cyan-300/22 disabled:cursor-not-allowed disabled:opacity-55"
          disabled={isRefreshingQuotes}
          onClick={onRefreshQuotes}
          type="button"
        >
          {isRefreshingQuotes ? "Refreshing prices..." : "Refresh stock prices"}
        </button>
        <button
          className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
          onClick={onAddHolding}
          type="button"
        >
          Add holding
        </button>
        <button
          className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-55"
          disabled={isRefreshingNews}
          onClick={onRefreshNews}
          type="button"
        >
          {isRefreshingNews ? "Refreshing news..." : "Refresh market news"}
        </button>
        <button
          className="rounded-full border border-rose-200/20 bg-rose-300/10 px-5 py-3 text-sm font-semibold text-rose-50 transition hover:bg-rose-300/18"
          onClick={onResetPortfolio}
          type="button"
        >
          Reset demo portfolio
        </button>
      </div>
    </section>
  );
}
