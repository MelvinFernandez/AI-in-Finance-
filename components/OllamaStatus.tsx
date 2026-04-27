import type { OllamaHealthResponse } from "@/types/portfolio";

interface OllamaStatusProps {
  isChecking: boolean;
  status: OllamaHealthResponse | null;
}

function formatCheckedAt(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const parsed = Date.parse(value);

  if (Number.isNaN(parsed)) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(parsed);
}

export default function OllamaStatus({
  isChecking,
  status
}: OllamaStatusProps) {
  let label = "Checking local AI";
  let detail = "Looking for a local Ollama runtime and model.";
  let tone = "border-slate-200/15 bg-slate-200/10 text-slate-100";
  let compact = false;

  if (!isChecking && status?.connected && status.modelAvailable) {
    label = "Local AI connected";
    detail = `${status.modelName} is available locally through Ollama.`;
    tone = "border-emerald-200/20 bg-emerald-300/10 text-emerald-100";
    compact = true;
  } else if (!isChecking && status && !status.connected) {
    label = "Ollama not running";
    detail =
      status.error ??
      "Could not reach Ollama at http://localhost:11434. Make sure Ollama is running and llama3.1:8b is installed.";
    tone = "border-rose-200/20 bg-rose-300/10 text-rose-50";
  } else if (!isChecking && status && !status.modelAvailable) {
    label = "Model not installed";
    detail =
      status.error ??
      `${status.modelName} is not installed. Run: ollama pull ${status.modelName}`;
    tone = "border-amber-200/20 bg-amber-300/10 text-amber-50";
  }

  const checkedAt = formatCheckedAt(status?.checkedAt);

  if (compact) {
    return (
      <div className={`w-full rounded-[1.15rem] border px-4 py-3 xl:max-w-[19rem] ${tone}`}>
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-full border border-current/20 bg-black/10 px-3 py-1 text-[11px] uppercase tracking-[0.18em]">
            {label}
          </span>
          <span className="text-[11px] uppercase tracking-[0.18em] text-current/80">
            {status?.modelName}
          </span>
        </div>
        {checkedAt ? (
          <p className="mt-2 text-xs leading-5 text-current/80">
            Last checked {checkedAt}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`w-full rounded-[1.5rem] border px-4 py-4 xl:max-w-[19rem] ${tone}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full border border-current/20 bg-black/10 px-3 py-1 text-xs uppercase tracking-[0.18em]">
          {label}
        </span>
        {status ? (
          <span className="text-xs uppercase tracking-[0.18em] text-current/80">
            Model: {status.modelName}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-sm leading-6 text-current/90">{detail}</p>
      {checkedAt ? (
        <p className="mt-3 text-xs uppercase tracking-[0.18em] text-current/75">
          Last checked {checkedAt}
        </p>
      ) : null}
    </div>
  );
}
