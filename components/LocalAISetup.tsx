import OllamaStatus from "@/components/OllamaStatus";
import type { OllamaHealthResponse } from "@/types/portfolio";

interface LocalAISetupProps {
  isCheckingStatus: boolean;
  onRefreshStatus: () => void;
  status: OllamaHealthResponse | null;
}

const setupSections = [
  {
    title: "Windows setup",
    eyebrow: "Install and run Ollama",
    summary: "PowerShell install, pull the model, start the service, and confirm it is running.",
    content: `1. Install Ollama using PowerShell:
irm https://ollama.com/install.ps1 | iex

2. Pull the local model:
ollama pull llama3.1:8b

3. Start Ollama:
ollama serve

4. Confirm Ollama is running:
Open http://localhost:11434
or run:
ollama list`
  },
  {
    title: "Environment variables",
    eyebrow: "Local-only config",
    summary: "Set the local Ollama base URL and model name. No external API key is required.",
    content: `OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b`
  }
] as const;

export default function LocalAISetup({
  isCheckingStatus,
  onRefreshStatus,
  status
}: LocalAISetupProps) {
  return (
    <section className="panel rounded-[2rem] p-6 sm:p-8">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
            Local runtime
          </p>
          <h2 className="display-font mt-2 text-3xl text-white">
            Local AI Setup
          </h2>
          <p className="mt-4 text-sm leading-7 text-slate-200/78 sm:text-base">
            MarketLens AI runs its reasoning locally through Ollama. Install the
            runtime once, pull the model, then keep Ollama running while the app
            fetches market headlines and asks the local model to explain the move.
          </p>
        </div>

        <div className="flex flex-col gap-3 xl:min-w-[19rem] xl:items-end">
          <OllamaStatus isChecking={isCheckingStatus} status={status} />
          <button
            className="rounded-full border border-cyan-200/25 bg-cyan-300/12 px-5 py-2.5 text-sm font-semibold text-cyan-50 transition hover:bg-cyan-300/20 xl:self-end"
            onClick={onRefreshStatus}
            type="button"
          >
            {isCheckingStatus ? "Checking local AI..." : "Refresh local AI status"}
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-3">
        {setupSections.map((section) => (
          <details
            className="group overflow-hidden rounded-[1.35rem] border border-white/8 bg-white/4 transition open:bg-white/[0.055]"
            key={section.title}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-cyan-100/70">
                  {section.eyebrow}
                </p>
                <h3 className="mt-1 text-sm font-semibold uppercase tracking-[0.18em] text-slate-100/90">
                  {section.title}
                </h3>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300/75">
                  {section.summary}
                </p>
              </div>

              <span className="rounded-full border border-white/10 bg-slate-950/35 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-slate-200/80">
                View
              </span>
            </summary>

            <div className="border-t border-white/8 px-5 pb-5 pt-4">
              <pre className="overflow-x-auto rounded-2xl bg-slate-950/40 p-4 text-sm leading-7 text-slate-100/88">
                {section.content}
              </pre>

              {section.title === "Environment variables" ? (
                <p className="mt-4 text-sm leading-6 text-slate-300/75">
                  No external API key is required. The app uses local Ollama only.
                </p>
              ) : null}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
