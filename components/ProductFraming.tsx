export default function ProductFraming() {
  return (
    <section className="panel-strong rounded-[2rem] p-6 sm:p-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <p className="mb-3 text-xs uppercase tracking-[0.24em] text-cyan-100/70">
            Product framing
          </p>
          <h2 className="display-font text-3xl text-white">
            Deterministic portfolio math, AI-generated explanation
          </h2>
          <p className="mt-4 text-sm leading-7 text-slate-200/78 sm:text-base">
            MarketLens AI uses a local open source LLM through Ollama to turn
            live stock data, portfolio holdings, and recent market news into a
            plain English explanation of why your portfolio moved. The app
            calculates the math first, then sends only the structured holdings,
            quote data, contribution data, and recent headlines into the local
            model.
          </p>
        </div>
        <div className="rounded-3xl border border-cyan-200/15 bg-cyan-200/10 px-5 py-4 text-sm leading-6 text-cyan-50/85 lg:max-w-sm">
          <p className="font-semibold text-cyan-100">Explanation only</p>
          <p className="mt-2">
            The product explains past market movement only. It does not
            recommend buying, selling, holding, rebalancing, or changing the
            portfolio.
          </p>
        </div>
      </div>
    </section>
  );
}
