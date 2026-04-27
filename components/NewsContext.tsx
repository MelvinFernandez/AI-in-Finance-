"use client";

import { useMemo, useState } from "react";
import type { NewsArticle } from "@/types/portfolio";

interface NewsContextProps {
  articles: NewsArticle[];
  isRefreshing: boolean;
  lastRefreshedAt: string | null;
  message: string | null;
  onRefresh: () => void;
  queriesChecked: string[];
  usingDemoNews: boolean;
}

function formatTimestamp(value: string | null) {
  if (!value) {
    return "Not yet loaded";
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

export default function NewsContext({
  articles,
  isRefreshing,
  lastRefreshedAt,
  message,
  onRefresh,
  queriesChecked,
  usingDemoNews
}: NewsContextProps) {
  const [page, setPage] = useState(0);
  const paginatedArticles = useMemo(
    () => articles.slice(page * 10, page * 10 + 10),
    [articles, page]
  );
  const maxPage = Math.max(0, Math.ceil(articles.length / 10) - 1);

  return (
    <section className="panel rounded-[2rem] p-6 sm:p-8">
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
            News context
          </p>
          <h2 className="display-font mt-2 text-3xl text-white">
            Recent Market News Used
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300/78">
            The AI can use up to 20 ranked articles. This view shows 10 at a time so the page stays readable.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            className="rounded-full border border-cyan-200/25 bg-cyan-300/12 px-5 py-3 text-sm font-semibold text-cyan-50 transition hover:bg-cyan-300/20 disabled:cursor-not-allowed disabled:opacity-55"
            disabled={isRefreshing}
            onClick={onRefresh}
            type="button"
          >
            {isRefreshing ? "Refreshing..." : "Refresh market news"}
          </button>
          <button
            className="rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-white transition hover:bg-white/10 disabled:opacity-40"
            disabled={page === 0}
            onClick={() => setPage((currentPage) => Math.max(currentPage - 1, 0))}
            type="button"
          >
            Back
          </button>
          <button
            className="rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-white transition hover:bg-white/10 disabled:opacity-40"
            disabled={page >= maxPage}
            onClick={() => setPage((currentPage) => Math.min(currentPage + 1, maxPage))}
            type="button"
          >
            Next
          </button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-3 text-xs uppercase tracking-[0.18em] text-slate-300/72">
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
          News last refreshed: {formatTimestamp(lastRefreshedAt)}
        </span>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
          Articles in AI context: {articles.length}
        </span>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
          Showing: {articles.length === 0 ? 0 : page * 10 + 1}-{Math.min(page * 10 + 10, articles.length)}
        </span>
      </div>

      {usingDemoNews ? (
        <div className="mb-4 rounded-[1.5rem] border border-amber-200/20 bg-amber-100/10 p-4 text-sm leading-6 text-amber-50/92">
          Using demo news because live news is unavailable.
        </div>
      ) : null}

      {message ? (
        <div
          className={`mb-4 rounded-[1.5rem] border p-4 text-sm leading-6 ${
            usingDemoNews
              ? "border-amber-200/20 bg-amber-100/10 text-amber-50/92"
              : "border-cyan-200/20 bg-cyan-200/10 text-cyan-50/90"
          }`}
        >
          {message}
        </div>
      ) : null}

      <div className="mb-6 rounded-[1.5rem] border border-white/8 bg-slate-950/25 p-4">
        <p className="text-xs uppercase tracking-[0.18em] text-slate-300/72">
          Research checked
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {queriesChecked.slice(0, 18).map((query) => (
            <span
              className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200/82"
              key={query}
            >
              {query}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {paginatedArticles.map((article) => (
          <article
            className="rounded-[1.5rem] border border-white/8 bg-white/4 p-5"
            key={`${article.url}-${article.publishedAt}`}
          >
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-slate-300/72">
              <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1">
                {article.source}
              </span>
              {article.relevanceLabel ? (
                <span className="rounded-full border border-cyan-200/20 bg-cyan-200/10 px-3 py-1 text-cyan-100">
                  {article.relevanceLabel} relevance
                </span>
              ) : null}
              {article.category ? (
                <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1">
                  {article.category}
                </span>
              ) : null}
              {article.relatedTicker ? (
                <span className="rounded-full border border-emerald-200/20 bg-emerald-300/10 px-3 py-1 text-emerald-100">
                  {article.relatedTicker}
                </span>
              ) : null}
              {article.contentType ? (
                <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1">
                  {article.contentType.replace(/_/g, " ")}
                </span>
              ) : null}
            </div>
            <a
              className="text-lg font-semibold leading-7 text-white transition hover:text-cyan-100"
              href={article.url}
              rel="noreferrer"
              target="_blank"
            >
              {article.title}
            </a>
            <p className="mt-3 text-sm leading-6 text-slate-300/82">
              {article.articleSummary ?? article.snippet ?? "Headline only. No summary content was available."}
            </p>
            {article.keyPoints?.length ? (
              <div className="mt-3 space-y-1 text-sm leading-6 text-slate-300/78">
                {article.keyPoints.map((point) => (
                  <p key={point}>- {point}</p>
                ))}
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.18em] text-slate-400/80">
              <span>{formatTimestamp(article.publishedAt)}</span>
              {typeof article.relevanceScore === "number" ? <span>Score: {article.relevanceScore}</span> : null}
              {article.evidenceStrength ? <span>Evidence: {article.evidenceStrength}</span> : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
