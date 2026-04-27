import type { MarketContext } from "@/types/portfolio";

interface SourceContextProps {
  marketContext: MarketContext;
}

export default function SourceContext({ marketContext }: SourceContextProps) {
  return (
    <section className="panel rounded-[2rem] p-6 sm:p-8">
      <div className="mb-6">
        <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
          Source context
        </p>
        <h2 className="display-font mt-2 text-3xl text-white">
          Mock market context sent to the local model
        </h2>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <article className="rounded-[1.5rem] border border-white/8 bg-white/4 p-5">
          <h3 className="text-sm uppercase tracking-[0.18em] text-slate-200/75">
            Macro context
          </h3>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-100/88">
            {marketContext.macro.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article className="rounded-[1.5rem] border border-white/8 bg-white/4 p-5">
          <h3 className="text-sm uppercase tracking-[0.18em] text-slate-200/75">
            Sector context
          </h3>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-100/88">
            {marketContext.sector.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article className="rounded-[1.5rem] border border-white/8 bg-white/4 p-5">
          <h3 className="text-sm uppercase tracking-[0.18em] text-slate-200/75">
            Company context
          </h3>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-100/88">
            {Object.entries(marketContext.company).map(([ticker, note]) => (
              <li key={ticker}>
                <span className="font-semibold text-white">{ticker}:</span> {note}
              </li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
