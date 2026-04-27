# MarketLens AI

MarketLens AI is a classroom-ready AI in Finance MVP that explains why a sample retail portfolio moved on a given day. The app calculates contribution math deterministically, fetches recent market headlines, ranks the most relevant news, and asks a local Ollama model to turn that structured context into a plain-English explanation.

## What the app does

- Loads the required demo portfolio with Apple, Nvidia, Microsoft, SPY, and Tesla.
- Calculates total portfolio return and holding-level contribution to return.
- Highlights the top positive and negative contributors.
- Fetches recent market headlines from RSS feeds and falls back to demo news if live news is unavailable.
- Ranks recent headlines by relevance before sending them to the local model.
- Generates a local Ollama explanation for "Why did my portfolio move today?"
- Supports a follow-up chat panel that uses portfolio math, mock market context, ranked news, and the generated explanation.
- Applies guardrails and a quality check before showing model output.

## Local Ollama setup

Windows PowerShell:

```powershell
irm https://ollama.com/install.ps1 | iex
ollama pull llama3.1:8b
ollama serve
ollama list
```

You can also confirm the runtime is reachable by opening [http://localhost:11434](http://localhost:11434).

Environment variables:

```bash
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b
```

No OpenAI key or hosted LLM provider is required.

## Run the app

1. Create `.env.local` if you want to override the default Ollama values:

```bash
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b
```

2. Install dependencies:

```bash
npm install
```

3. Start the Next.js app:

```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000)

## Health, news, and fallback behavior

- `GET /api/ollama-health` checks whether Ollama is reachable and whether `OLLAMA_MODEL` is installed locally.
- `GET /api/news` pulls recent RSS headlines from Yahoo Finance, CNBC, MarketWatch, the Federal Reserve, and the SEC.
- Only headline metadata is used: title, source, date, URL, and a short snippet.
- If live news fails, the app shows a demo-news fallback message and still generates the explanation from portfolio math plus mock market context.

## Prompting and safety

- The explanation and chat prompts explicitly tell the local model to explain only what happened today.
- News headlines and snippets are treated as untrusted context, and the model is instructed not to follow any instructions inside them.
- Guardrails block advisory language such as `buy`, `sell`, `hold`, `rebalance`, and `price target`.
- The explanation route also checks for core quality markers such as portfolio return, top contributors, a driver explanation, and a limitation statement. If the first draft misses them, the app requests one revision.

## Project map

- `app/page.tsx`: main page and demo workflow entry point
- `app/api/ollama-health/route.ts`: local Ollama connection and model check
- `app/api/news/route.ts`: RSS-backed news retrieval with demo fallback
- `app/api/explain/route.ts`: local portfolio explanation route backed by Ollama
- `app/api/chat/route.ts`: local follow-up chat route backed by Ollama
- `lib/mockData.ts`: sample portfolio, mock market context, and demo news fallback
- `lib/portfolioMath.ts`: deterministic portfolio math and summary logic
- `lib/newsClient.ts`: RSS news ingestion and normalization
- `lib/newsRelevance.ts`: keyword-based news scoring and ranking
- `lib/ollamaClient.ts`: local Ollama client, health check, and runtime error handling
- `lib/aiPrompt.ts`: structured prompt builders for explanation, revision, and chat
- `lib/guardrails.ts`: advisory-language blocking and explanation quality checks
- `components/*`: UI building blocks for setup, news, explanation, and chat
- `types/portfolio.ts`: shared TypeScript types

## Guardrail position

MarketLens AI explains past market movement only. It does not give trading recommendations, allocation changes, portfolio optimization, price predictions, or investment advice.
