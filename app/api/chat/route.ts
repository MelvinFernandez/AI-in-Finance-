import { NextResponse } from "next/server";
import {
  buildChatMessages,
  buildChatRevisionMessages
} from "@/lib/aiPrompt";
import {
  analystAnswerSchema,
  buildChatEvidenceSelection,
  buildDeterministicStructuredChatAnswer,
  buildHoldingEvidencePackets,
  buildTopHeadlines,
  parseStructuredAnalystAnswer,
  renderStructuredAnalystAnswer,
  routeChatQuestion,
  validateStructuredChatAnswer
} from "@/lib/analystCore";
import {
  generateChatResponse,
  getLlmConfig,
  missingApiKeyMessage
} from "@/lib/llmClient";
import { fetchRecentNewsForPortfolio } from "@/lib/newsClient";
import { rankNewsForPortfolio } from "@/lib/newsRelevance";
import {
  buildAdvisoryLanguageCriteria,
  checkGuardrails
} from "@/lib/guardrails";
import { validateRequestData } from "@/lib/reportValidation";
import type {
  ChatRequest,
  ChatResponse,
  StructuredAnalystAnswer
} from "@/types/portfolio";

export const dynamic = "force-dynamic";

function isValidChatRequest(payload: Partial<ChatRequest>): payload is ChatRequest {
  return Boolean(
    payload.question?.trim() &&
      payload.asOfDate &&
      payload.holdings?.length &&
      payload.contributions?.length &&
      payload.summary &&
      payload.marketContext &&
      Array.isArray(payload.messages)
  );
}

function mergeRevisionCriteria(criteria: string[], flaggedTerms: string[]) {
  return Array.from(
    new Set([...criteria, ...buildAdvisoryLanguageCriteria(flaggedTerms)])
  );
}

function finalizeResponse(
  answer: StructuredAnalystAnswer,
  enrichedPayload: ChatRequest,
  model: string,
  warning?: string
) {
  const selection = buildChatEvidenceSelection(enrichedPayload);

  return {
    answer: renderStructuredAnalystAnswer(answer),
    safe: true,
    warning,
    flaggedTerms: [],
    model,
    generatedAt: new Date().toISOString(),
    researchQueriesChecked: enrichedPayload.researchQueriesChecked,
    structuredAnswer: answer,
    routedQuestion: selection.route
  } satisfies ChatResponse;
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Partial<ChatRequest>;

    if (!isValidChatRequest(payload)) {
      return NextResponse.json(
        {
          error: "The chat request is missing required portfolio or question data."
        },
        { status: 400 }
      );
    }

    const llmMode = payload.llmMode ?? "local";
    const { model } = getLlmConfig(llmMode);
    const initialRoute = routeChatQuestion(payload.question, payload.holdings);
    const newsResponse = await fetchRecentNewsForPortfolio(payload.holdings, {
      focusTicker: initialRoute.focusTicker
    });
    const selectedNews = rankNewsForPortfolio(newsResponse.articles, payload, 20, {
      focusTicker: initialRoute.focusTicker
    });

    let enrichedPayload: ChatRequest = {
      ...payload,
      llmMode,
      newsArticles: selectedNews,
      usingDemoNews: newsResponse.usingDemoNews,
      newsLastRefreshedAt: newsResponse.lastRefreshedAt,
      researchQueriesChecked: newsResponse.queriesChecked
    };

    const validationReport = validateRequestData(enrichedPayload);
    const holdingEvidence = buildHoldingEvidencePackets({
      ...enrichedPayload,
      validationReport
    });
    const topHeadlines = buildTopHeadlines({
      ...enrichedPayload,
      validationReport,
      holdingEvidence
    });

    enrichedPayload = {
      ...enrichedPayload,
      validationReport,
      holdingEvidence,
      topHeadlines
    };

    const selection = buildChatEvidenceSelection(enrichedPayload);
    const deterministicStructuredAnswer = buildDeterministicStructuredChatAnswer(
      enrichedPayload,
      selection
    );

    const rawAnswer = await generateChatResponse({
      mode: llmMode,
      messages: buildChatMessages(enrichedPayload),
      structuredOutput: {
        name: "marketlens_chat_answer",
        schema: analystAnswerSchema
      }
    });

    const parsedRawAnswer = parseStructuredAnalystAnswer(rawAnswer);
    const rawRenderedAnswer = parsedRawAnswer
      ? renderStructuredAnalystAnswer(parsedRawAnswer)
      : rawAnswer;
    const rawGuardrailCheck = checkGuardrails(rawRenderedAnswer);
    const rawValidation = parsedRawAnswer
      ? validateStructuredChatAnswer(parsedRawAnswer, selection, enrichedPayload)
      : {
          passes: false,
          issues: ["Return valid JSON matching the required answer schema."]
        };
    const rawRevisionCriteria = mergeRevisionCriteria(
      rawValidation.issues,
      rawGuardrailCheck.flaggedTerms
    );

    if (parsedRawAnswer && rawRevisionCriteria.length === 0) {
      return NextResponse.json(
        finalizeResponse(parsedRawAnswer, enrichedPayload, model)
      );
    }

    const revisedAnswer = await generateChatResponse({
      mode: llmMode,
      messages: buildChatRevisionMessages(
        enrichedPayload,
        rawAnswer,
        rawRevisionCriteria
      ),
      structuredOutput: {
        name: "marketlens_chat_answer",
        schema: analystAnswerSchema
      }
    });
    const parsedRevisedAnswer = parseStructuredAnalystAnswer(revisedAnswer);
    const revisedRenderedAnswer = parsedRevisedAnswer
      ? renderStructuredAnalystAnswer(parsedRevisedAnswer)
      : revisedAnswer;
    const revisedGuardrailCheck = checkGuardrails(revisedRenderedAnswer);
    const revisedValidation = parsedRevisedAnswer
      ? validateStructuredChatAnswer(parsedRevisedAnswer, selection, enrichedPayload)
      : {
          passes: false,
          issues: ["Return valid JSON matching the required answer schema."]
        };
    const revisedCriteria = mergeRevisionCriteria(
      revisedValidation.issues,
      revisedGuardrailCheck.flaggedTerms
    );

    if (parsedRevisedAnswer && revisedCriteria.length === 0) {
      return NextResponse.json(
        finalizeResponse(
          parsedRevisedAnswer,
          enrichedPayload,
          model,
          rawGuardrailCheck.flaggedTerms.length > 0
            ? "The first answer included advisory language or schema issues, so MarketLens AI rewrote it as a tighter evidence-based answer."
            : "The first answer was too generic or too broad, so MarketLens AI rewrote it with tighter ticker or portfolio evidence."
        )
      );
    }

    return NextResponse.json(
      finalizeResponse(
        deterministicStructuredAnswer,
        enrichedPayload,
        model,
        "The model answer did not meet the evidence or formatting checks, so MarketLens AI returned a deterministic evidence-based answer instead."
      )
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "An unexpected error occurred while generating the chat response.";

    return NextResponse.json(
      {
        error: message
      },
      {
        status:
          message === missingApiKeyMessage ||
          message.includes("Could not reach Ollama") ||
          message.includes("is not installed")
            ? 503
            : 500
      }
    );
  }
}
