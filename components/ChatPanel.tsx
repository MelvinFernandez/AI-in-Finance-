"use client";

import { useState } from "react";
import type {
  ChatMessage,
  ChatResponse,
  ExplanationRequest,
  LlmMode,
  NewsArticle,
  StructuredAnalystAnswer
} from "@/types/portfolio";

interface ChatPanelProps {
  explanation: string | null;
  llmMode: LlmMode;
  newsArticles: NewsArticle[];
  portfolioContext: ExplanationRequest;
  usingDemoNews: boolean;
  usingDemoQuotes: boolean;
}

interface ConversationMessage extends ChatMessage {
  structuredAnswer?: StructuredAnalystAnswer | null;
}

const quickQuestions = [
  "Why did my portfolio move today?",
  "Which stock hurt me the most?",
  "Which stock helped me the most?",
  "What's going on with Apple?",
  "Why is AAPL down?",
  "What happened to Nvidia?",
  "Which news headlines mattered most?",
  "What does contribution to return mean?"
];

function renderAssistantMessage(message: ConversationMessage) {
  if (message.role !== "assistant" || !message.structuredAnswer) {
    return (
      <div className="whitespace-pre-wrap text-sm leading-6 text-slate-100/90">
        {message.content}
      </div>
    );
  }

  const answer = message.structuredAnswer;

  return (
    <div className="space-y-3 text-sm leading-6 text-slate-100/90">
      <div>
        <p className="text-[11px] uppercase tracking-[0.18em] text-cyan-100/72">
          Direct answer
        </p>
        <p className="mt-1">{answer.directAnswer}</p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.18em] text-cyan-100/72">
          Confirmed
        </p>
        <div className="mt-1 space-y-1 text-slate-200/84">
          {answer.confirmedFacts.map((fact) => (
            <p key={fact}>- {fact}</p>
          ))}
        </div>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.18em] text-cyan-100/72">
          Best explanation
        </p>
        <p className="mt-1">{answer.bestExplanation}</p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.18em] text-cyan-100/72">
          Unclear
        </p>
        <p className="mt-1">{answer.whatIsUnclear}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] uppercase tracking-[0.18em] text-slate-300/74">
        <span className="rounded-full border border-cyan-200/20 bg-cyan-200/10 px-3 py-1 text-cyan-100">
          Confidence: {answer.confidence}
        </span>
        {answer.evidenceUsed.length > 0 ? (
          <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1">
            Evidence used: {answer.evidenceUsed.length}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export default function ChatPanel({
  explanation,
  llmMode,
  newsArticles,
  portfolioContext,
  usingDemoNews,
  usingDemoQuotes
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function sendQuestion(question: string) {
    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || isLoading) {
      return;
    }

    const nextUserMessage: ConversationMessage = {
      role: "user",
      content: trimmedQuestion
    };
    const nextMessages = [...messages, nextUserMessage];

    setMessages(nextMessages);
    setInput("");
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...portfolioContext,
          llmMode,
          explanation,
          question: trimmedQuestion,
          messages: nextMessages.map(({ role, content }) => ({ role, content }))
        })
      });

      const data = (await response.json()) as ChatResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Chat response failed.");
      }

      setMessages((currentMessages) => [
        ...currentMessages,
        {
          role: "assistant",
          content: data.answer,
          structuredAnswer: data.structuredAnswer ?? null
        }
      ]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Chat response failed."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="panel rounded-[2rem] p-6 sm:p-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-cyan-100/70">
            Follow-up chat
          </p>
          <h2 className="display-font mt-2 text-3xl text-white">
            Ask MarketLens AI
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300/78">
            Ask follow-up questions about today&apos;s portfolio move. The chat
            routes ticker questions to ticker evidence, portfolio questions to
            top contributors, and concept questions to a simple explanation.
          </p>
        </div>
        <div className="rounded-full border border-cyan-200/20 bg-cyan-200/10 px-4 py-2 text-xs uppercase tracking-[0.18em] text-cyan-50/75">
          Local Ollama model
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {quickQuestions.map((question) => (
          <button
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-100/88 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isLoading}
            key={question}
            onClick={() => sendQuestion(question)}
            type="button"
          >
            {question}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-3 text-xs uppercase tracking-[0.18em] text-slate-300/72">
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
          News headlines in context: {newsArticles.length}
        </span>
        {usingDemoQuotes ? (
          <span className="rounded-full border border-amber-200/20 bg-amber-300/10 px-3 py-1 text-amber-100">
            Demo quotes active
          </span>
        ) : null}
        {usingDemoNews ? (
          <span className="rounded-full border border-amber-200/20 bg-amber-300/10 px-3 py-1 text-amber-100">
            Demo news active
          </span>
        ) : null}
      </div>

      <div className="rounded-[1.5rem] border border-white/8 bg-slate-950/20 p-4">
        <div className="flex max-h-[28rem] min-h-[16rem] flex-col gap-3 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <div className="rounded-[1.25rem] border border-dashed border-white/12 bg-white/4 p-4 text-sm leading-6 text-slate-300/80">
              Ask about the biggest drag, a single ticker, the portfolio move,
              or what contribution means.
            </div>
          ) : null}

          {messages.map((message, index) => {
            const isUser = message.role === "user";

            return (
              <div
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                key={`${message.role}-${index}`}
              >
                <div
                  className={`max-w-[90%] rounded-[1.25rem] px-4 py-3 text-sm leading-6 ${
                    isUser
                      ? "bg-cyan-300/18 text-cyan-50"
                      : "border border-white/8 bg-white/5 text-slate-100/90"
                  }`}
                >
                  {isUser ? message.content : renderAssistantMessage(message)}
                </div>
              </div>
            );
          })}

          {isLoading ? (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-[1.25rem] border border-cyan-200/20 bg-cyan-300/10 px-4 py-3 text-sm leading-6 text-cyan-50">
                MarketLens AI is ranking the freshest evidence, checking the
                contribution math, and drafting a compact answer.
              </div>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="mt-4 rounded-[1.25rem] border border-rose-200/20 bg-rose-300/10 p-4 text-sm leading-6 text-rose-50/90">
            {error}
          </div>
        ) : null}

        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void sendQuestion(input);
          }}
        >
          <input
            className="min-h-[3.25rem] flex-1 rounded-full border border-white/10 bg-slate-950/35 px-5 text-sm text-white outline-none transition placeholder:text-slate-400/80 focus:border-cyan-200/30"
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask about a ticker, your portfolio move, or what the evidence does not prove"
            value={input}
          />
          <button
            className="rounded-full border border-cyan-200/25 bg-cyan-300/15 px-6 py-3 text-sm font-semibold text-cyan-50 transition hover:bg-cyan-300/22 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/6 disabled:text-slate-300/55"
            disabled={isLoading || !input.trim()}
            type="submit"
          >
            Send
          </button>
        </form>
      </div>
    </section>
  );
}
