interface HeaderProps {
  asOfDate: string;
}

export default function Header({ asOfDate }: HeaderProps) {
  return (
    <header className="grid-lines relative overflow-hidden border-b border-white/5 px-6 pb-16 pt-8 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 inline-flex items-center rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-1 text-xs uppercase tracking-[0.24em] text-cyan-100/80">
          AI in Finance Capstone Demo
        </div>
        <div className="max-w-3xl">
          <p className="mb-4 text-sm uppercase tracking-[0.3em] text-slate-300/60">
            Demo market snapshot: {asOfDate}
          </p>
          <h1 className="display-font text-5xl leading-none text-white sm:text-6xl">
            MarketLens AI
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-200/80 sm:text-xl">
            Understand why your portfolio moved today.
          </p>
        </div>
      </div>
    </header>
  );
}

