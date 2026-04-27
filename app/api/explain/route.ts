import { NextResponse } from "next/server";
import {
  buildDeterministicReportDraft,
  buildExplanationPrompt,
  buildExplanationRevisionPrompt
} from "@/lib/aiPrompt";
import {
  buildHoldingEvidencePackets,
  buildTopHeadlines
} from "@/lib/analystCore";
import {
  generateExplanation,
  getLlmConfig,
  missingApiKeyMessage
} from "@/lib/llmClient";
import { fetchRecentNewsForPortfolio } from "@/lib/newsClient";
import { rankNewsForPortfolio } from "@/lib/newsRelevance";
import {
  buildAdvisoryLanguageCriteria,
  checkExplanationQuality,
  checkGuardrails
} from "@/lib/guardrails";
import { validateRequestData } from "@/lib/reportValidation";
import type { ExplanationRequest, ExplanationResponse } from "@/types/portfolio";

export const dynamic = "force-dynamic";

function isValidRequest(payload: Partial<ExplanationRequest>): payload is ExplanationRequest {
  return Boolean(
    payload.asOfDate &&
      payload.holdings?.length &&
      payload.contributions?.length &&
      payload.summary &&
      payload.marketContext
  );
}

function mergeRevisionCriteria(qualityCriteria: string[], flaggedTerms: string[]) {
  return Array.from(
    new Set([...qualityCriteria, ...buildAdvisoryLanguageCriteria(flaggedTerms)])
  );
}

function buildFallbackResponse(
  payload: ExplanationRequest,
  model: string,
  newsArticleCount: number,
  warning: string
) {
  return {
    explanation: buildDeterministicReportDraft(payload),
    safe: true,
    warning,
    flaggedTerms: [],
    model,
    revised: true,
    qualityPassed: false,
    generatedAt: new Date().toISOString(),
    newsArticleCount,
    usingDemoNews: payload.usingDemoNews,
    researchQueriesChecked: payload.researchQueriesChecked,
    validationReport: payload.validationReport,
    holdingEvidence: payload.holdingEvidence,
    topHeadlines: payload.topHeadlines
  } satisfies ExplanationResponse;
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Partial<ExplanationRequest>;

    if (!isValidRequest(payload)) {
      return NextResponse.json(
        {
          error: "The explanation request is missing required portfolio data."
        },
        { status: 400 }
      );
    }

    const llmMode = payload.llmMode ?? "local";
    const { model } = getLlmConfig(llmMode);
    const newsResponse = await fetchRecentNewsForPortfolio(payload.holdings);
    const selectedNews = rankNewsForPortfolio(newsResponse.articles, payload, 20);

    let enrichedPayload: ExplanationRequest = {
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

    const prompt = buildExplanationPrompt(enrichedPayload);
    const rawExplanation = await generateExplanation({
      mode: llmMode,
      systemPrompt: prompt.systemPrompt,
      userPrompt: prompt.userPrompt
    });
    const rawGuardrailCheck = checkGuardrails(rawExplanation);
    const rawQualityCheck = checkExplanationQuality(rawExplanation, enrichedPayload);
    const rawRevisionCriteria = mergeRevisionCriteria(
      rawQualityCheck.missingCriteria,
      rawGuardrailCheck.flaggedTerms
    );

    if (rawRevisionCriteria.length === 0) {
      return NextResponse.json({
        explanation: rawExplanation,
        safe: true,
        flaggedTerms: [],
        model,
        revised: false,
        qualityPassed: true,
        generatedAt: new Date().toISOString(),
        newsArticleCount: selectedNews.length,
        usingDemoNews: enrichedPayload.usingDemoNews,
        researchQueriesChecked: enrichedPayload.researchQueriesChecked,
        validationReport,
        holdingEvidence,
        topHeadlines
      } satisfies ExplanationResponse);
    }

    const revisionPrompt = buildExplanationRevisionPrompt(
      enrichedPayload,
      rawExplanation,
      rawRevisionCriteria
    );
    const revisedExplanation = await generateExplanation({
      mode: llmMode,
      systemPrompt: revisionPrompt.systemPrompt,
      userPrompt: revisionPrompt.userPrompt
    });
    const revisedGuardrailCheck = checkGuardrails(revisedExplanation);
    const revisedQualityCheck = checkExplanationQuality(
      revisedExplanation,
      enrichedPayload
    );
    const revisedCriteria = mergeRevisionCriteria(
      revisedQualityCheck.missingCriteria,
      revisedGuardrailCheck.flaggedTerms
    );

    if (revisedCriteria.length > 0) {
      return NextResponse.json(
        buildFallbackResponse(
          enrichedPayload,
          model,
          selectedNews.length,
          "The model draft was too generic, too broad, or too certain, so MarketLens AI returned a deterministic evidence-based report instead."
        )
      );
    }

    return NextResponse.json({
      explanation: revisedExplanation,
      safe: true,
      warning:
        rawGuardrailCheck.flaggedTerms.length > 0
          ? "The first draft included advisory language or confidence issues, so MarketLens AI rewrote it as a tighter report."
          : "The first draft was too generic or incomplete, so MarketLens AI revised it for specificity.",
      flaggedTerms: [],
      model,
      revised: true,
      qualityPassed: true,
      generatedAt: new Date().toISOString(),
      newsArticleCount: selectedNews.length,
      usingDemoNews: enrichedPayload.usingDemoNews,
      researchQueriesChecked: enrichedPayload.researchQueriesChecked,
      validationReport,
      holdingEvidence,
      topHeadlines
    } satisfies ExplanationResponse);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "An unexpected error occurred while generating the explanation.";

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
