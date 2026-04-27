import { advisoryTerms } from "@/lib/guardrails";
import {
  analystAnswerSchema,
  buildChatEvidenceSelection,
  buildDeterministicStructuredChatAnswer,
  buildDriverSummaryLine,
  buildHoldingEvidencePackets,
  buildPortfolioLimitations,
  buildPortfolioMainExplanation,
  buildTopHeadlines,
  renderStructuredAnalystAnswer
} from "@/lib/analystCore";
import {
  formatCurrency,
  formatSignedCurrency,
  formatSignedPercent
} from "@/lib/portfolioMath";
import type {
  ChatRequest,
  EvidenceHeadline,
  ExplanationRequest,
  HoldingEvidencePacket,
  LlmMessage
} from "@/types/portfolio";

type EvidenceReadyPayload<T extends ExplanationRequest | ChatRequest> = T & {
  holdingEvidence: HoldingEvidencePacket[];
  topHeadlines: EvidenceHeadline[];
};

function withEvidence<T extends ExplanationRequest | ChatRequest>(
  payload: T
): EvidenceReadyPayload<T> {
  const holdingEvidence = payload.holdingEvidence ?? buildHoldingEvidencePackets(payload);
  const topHeadlines =
    payload.topHeadlines ?? buildTopHeadlines({ ...payload, holdingEvidence });

  return {
    ...payload,
    holdingEvidence,
    topHeadlines
  };
}

function formatPortfolioSummary(payload: ExplanationRequest | ChatRequest) {
  return [
    `As of date: ${payload.asOfDate}`,
    `Portfolio value: ${formatCurrency(payload.summary.totalPortfolioValue)}`,
    `Daily return: ${formatSignedPercent(payload.summary.totalDailyReturn)}`,
    `Dollar change: ${formatSignedCurrency(payload.summary.totalDollarChange)}`,
    `Top positive contributor: ${payload.summary.topPositiveContributor.ticker} (${formatSignedPercent(payload.summary.topPositiveContributor.contribution)})`,
    `Top negative contributor: ${payload.summary.topNegativeContributor.ticker} (${formatSignedPercent(payload.summary.topNegativeContributor.contribution)})`,
    `Main driver category: ${payload.summary.mainDriverCategory}`,
    payload.quoteLastUpdatedAt ? `Quote data last updated: ${payload.quoteLastUpdatedAt}` : null,
    payload.newsLastRefreshedAt ? `News last refreshed: ${payload.newsLastRefreshedAt}` : null,
    payload.usingDemoQuotes ? "Quote source note: Demo quotes are active." : null,
    payload.usingDemoNews ? "News source note: Demo news is active." : null
  ]
    .filter(Boolean)
    .join("\n");
}

function formatHeadline(headline: EvidenceHeadline) {
  return [
    `${headline.source} (${headline.date})`,
    headline.headline,
    `relevance ${headline.relevance}`,
    headline.olderContext ? "older context" : null,
    `why it matters: ${headline.whyItMatters}`
  ]
    .filter(Boolean)
    .join(" | ");
}

function formatHeadlines(headlines: EvidenceHeadline[]) {
  if (headlines.length === 0) {
    return "- No ranked headlines were available.";
  }

  return headlines.map((headline) => `- ${formatHeadline(headline)}`).join("\n");
}

function formatEvidencePackets(packets: HoldingEvidencePacket[]) {
  if (packets.length === 0) {
    return "[]";
  }

  return JSON.stringify(packets, null, 2);
}

function pickDriverPackets(payload: EvidenceReadyPayload<ExplanationRequest>) {
  const packets = payload.holdingEvidence;
  const packetByTicker = new Map(packets.map((packet) => [packet.ticker, packet]));
  const primaryDrivers = [
    packetByTicker.get(payload.summary.topPositiveContributor.ticker) ?? null,
    packetByTicker.get(payload.summary.topNegativeContributor.ticker) ?? null
  ].filter((packet): packet is HoldingEvidencePacket => packet !== null);

  if (primaryDrivers.length >= 2) {
    return primaryDrivers;
  }

  const seen = new Set(primaryDrivers.map((packet) => packet.ticker));
  const byMagnitude = [...packets].sort(
    (left, right) =>
      Math.abs(right.contributionToPortfolioReturn) -
      Math.abs(left.contributionToPortfolioReturn)
  );

  for (const packet of byMagnitude) {
    if (seen.has(packet.ticker)) {
      continue;
    }

    primaryDrivers.push(packet);
    seen.add(packet.ticker);

    if (primaryDrivers.length >= 2) {
      break;
    }
  }

  return primaryDrivers;
}

export function buildDeterministicReportDraft(payload: ExplanationRequest) {
  const enrichedPayload = withEvidence(payload);
  const driverPackets = pickDriverPackets(enrichedPayload);
  const limitations = buildPortfolioLimitations(enrichedPayload.holdingEvidence);

  return [
    "Why your portfolio moved today",
    "",
    "Portfolio summary:",
    `- Portfolio value: ${formatCurrency(enrichedPayload.summary.totalPortfolioValue)}`,
    `- Daily return: ${formatSignedPercent(enrichedPayload.summary.totalDailyReturn)}`,
    `- Dollar change: ${formatSignedCurrency(enrichedPayload.summary.totalDollarChange)}`,
    `- Top positive contributor: ${enrichedPayload.summary.topPositiveContributor.ticker} (${formatSignedPercent(enrichedPayload.summary.topPositiveContributor.contribution)})`,
    `- Top negative contributor: ${enrichedPayload.summary.topNegativeContributor.ticker} (${formatSignedPercent(enrichedPayload.summary.topNegativeContributor.contribution)})`,
    "",
    "Main explanation:",
    buildPortfolioMainExplanation(enrichedPayload, enrichedPayload.holdingEvidence),
    "",
    "Top drivers:",
    ...driverPackets.map((packet) => `- ${buildDriverSummaryLine(packet)}`),
    "",
    "Most important headlines:",
    ...(enrichedPayload.topHeadlines.length > 0
      ? enrichedPayload.topHeadlines.slice(0, 6).map((headline) => `- ${formatHeadline(headline)}`)
      : ["- No ranked headlines were available."]),
    "",
    "Limitations:",
    ...limitations.map((limitation) => `- ${limitation}`),
    "",
    "What this does not mean:",
    "- This explains what happened today. It is not a buy, sell, hold, or rebalance recommendation."
  ].join("\n");
}

export function buildExplanationPrompt(payload: ExplanationRequest) {
  const enrichedPayload = withEvidence(payload);
  const deterministicDraft = buildDeterministicReportDraft(enrichedPayload);

  const systemPrompt = [
    "You are MarketLens AI, a portfolio explanation assistant.",
    "Your job is to explain why the portfolio moved today using verified quote data, contribution math, ranked company evidence, sector context, and macro context.",
    "Follow this report structure exactly:",
    "Why your portfolio moved today",
    "Portfolio summary:",
    "Main explanation:",
    "Top drivers:",
    "Most important headlines:",
    "Limitations:",
    "What this does not mean:",
    "Rules:",
    "1. Use portfolio math as the source of truth.",
    "2. Explain whether the move was mostly company specific, sector driven, or market wide in plain English.",
    "3. For each top driver, include ticker, price move, portfolio contribution, best explanation, evidence level, and confidence.",
    "4. Rank headlines by importance, not just recency.",
    "5. State clearly when the price move is confirmed but the headlines do not prove one clear catalyst.",
    "6. Never claim high confidence for a holding unless that holding's evidence packet confidence is high.",
    "7. Separate confirmed facts from interpretation and do not overstate certainty.",
    "8. Use only the provided data and headlines. Do not invent evidence.",
    "9. Keep the report concise, specific, and useful.",
    "10. Do not give buy, sell, hold, or rebalance recommendations.",
    `11. Do not use these words or phrases: ${advisoryTerms.join(", ")}.`,
    "If no direct catalyst exists, say clearly that the price move is confirmed but the explanation depends on sector and macro context, so confidence is medium or low.",
    "Return only the final report."
  ].join("\n");

  const userPrompt = [
    "Generate the daily portfolio report.",
    "",
    "Portfolio summary:",
    formatPortfolioSummary(enrichedPayload),
    "",
    "Holding evidence packets:",
    formatEvidencePackets(enrichedPayload.holdingEvidence),
    "",
    "Ranked headlines:",
    formatHeadlines(enrichedPayload.topHeadlines),
    "",
    "Market context:",
    enrichedPayload.marketContext.macro.map((item) => `- ${item}`).join("\n") || "- None",
    "",
    "Sector context:",
    enrichedPayload.marketContext.sector.map((item) => `- ${item}`).join("\n") || "- None",
    "",
    "Research queries checked:",
    (enrichedPayload.researchQueriesChecked ?? []).map((query) => `- ${query}`).join("\n") || "- None",
    "",
    "Deterministic draft:",
    deterministicDraft
  ].join("\n");

  return { systemPrompt, userPrompt };
}

export function buildExplanationRevisionPrompt(
  payload: ExplanationRequest,
  originalExplanation: string,
  missingCriteria: string[]
) {
  const enrichedPayload = withEvidence(payload);
  const deterministicDraft = buildDeterministicReportDraft(enrichedPayload);

  const systemPrompt = [
    "Revise the report so it stays factual, concise, and explanation-only.",
    "Use only the provided portfolio math, evidence packets, ranked headlines, sector context, and macro context.",
    "Do not invent sources, prices, or catalysts.",
    "Do not add recommendations or advice.",
    "Never raise confidence above the confidence field in the evidence packet.",
    "Return only the revised report."
  ].join("\n");

  const userPrompt = [
    "Revise this report once.",
    `It is currently missing or violating: ${missingCriteria.join("; ")}.`,
    "",
    "Original report:",
    originalExplanation,
    "",
    "Portfolio summary:",
    formatPortfolioSummary(enrichedPayload),
    "",
    "Holding evidence packets:",
    formatEvidencePackets(enrichedPayload.holdingEvidence),
    "",
    "Ranked headlines:",
    formatHeadlines(enrichedPayload.topHeadlines),
    "",
    "Deterministic draft:",
    deterministicDraft
  ].join("\n");

  return { systemPrompt, userPrompt };
}

function formatChatHistory(messages: ChatRequest["messages"]): LlmMessage[] {
  return messages
    .slice(0, -1)
    .slice(-6)
    .map((message) => ({
      role: message.role,
      content: message.content
    }));
}

function buildRelevantHoldingEvidenceSection(payload: EvidenceReadyPayload<ChatRequest>) {
  const selection = buildChatEvidenceSelection(payload);

  if (selection.relevantHoldingEvidence) {
    return JSON.stringify(selection.relevantHoldingEvidence, null, 2);
  }

  return JSON.stringify(selection.topContributorEvidence, null, 2);
}

export function buildDeterministicChatAnswer(payload: ChatRequest) {
  const enrichedPayload = withEvidence(payload);
  const selection = buildChatEvidenceSelection(enrichedPayload);
  return renderStructuredAnalystAnswer(
    buildDeterministicStructuredChatAnswer(enrichedPayload, selection)
  );
}

export function buildChatMessages(payload: ChatRequest): LlmMessage[] {
  const enrichedPayload = withEvidence(payload);
  const selection = buildChatEvidenceSelection(enrichedPayload);
  const deterministicAnswer = renderStructuredAnalystAnswer(
    buildDeterministicStructuredChatAnswer(enrichedPayload, selection)
  );

  const systemPrompt = [
    "You are MarketLens AI, a portfolio explanation assistant.",
    "Your job is to answer the user's question directly using the provided portfolio data, quote data, contribution math, and ranked news evidence.",
    "Rules:",
    "1. Answer the exact question first.",
    "2. Do not simply reformat the portfolio report.",
    "3. Do not repeat the full portfolio summary unless the user asks for it.",
    "4. Separate confirmed facts from interpretation.",
    "5. Only use the headlines and evidence provided in the context.",
    "6. If the evidence does not clearly explain the move, say that clearly.",
    "7. Never claim high confidence unless the confidence field says high.",
    "8. For ticker questions, explain price move, portfolio impact, best company-level explanation, broader market or sector context, and confidence level.",
    "9. Keep the answer short, specific, and useful.",
    "10. Do not give buy, sell, hold, or rebalance recommendations.",
    "11. Do not say 'here is the reformatted text.'",
    "12. Do not summarize everything unless the user asks for a full report.",
    `13. Do not use these words or phrases: ${advisoryTerms.join(", ")}.`,
    "Return JSON only, matching this schema exactly:",
    JSON.stringify(analystAnswerSchema)
  ].join("\n");

  const latestUserPrompt = [
    "User question:",
    enrichedPayload.question,
    "",
    "Relevant portfolio data:",
    selection.relevantPortfolioData,
    "",
    "Relevant holding evidence:",
    buildRelevantHoldingEvidenceSection(enrichedPayload),
    "",
    "Ranked articles:",
    JSON.stringify(selection.rankedArticles, null, 2),
    "",
    "Market context:",
    selection.marketContext || "Market context is limited.",
    "",
    "Sector context:",
    selection.sectorContext || "Sector context is limited.",
    "",
    "Latest report summary:",
    selection.latestReportSummary,
    "",
    "Answer the user's question directly using this JSON structure:",
    JSON.stringify(analystAnswerSchema),
    "",
    "Deterministic fallback reference:",
    deterministicAnswer
  ].join("\n");

  return [
    { role: "system", content: systemPrompt },
    ...formatChatHistory(enrichedPayload.messages),
    { role: "user", content: latestUserPrompt }
  ];
}

export function buildChatRevisionMessages(
  payload: ChatRequest,
  originalAnswer: string,
  missingCriteria: string[]
): LlmMessage[] {
  const enrichedPayload = withEvidence(payload);
  const selection = buildChatEvidenceSelection(enrichedPayload);
  const deterministicAnswer = renderStructuredAnalystAnswer(
    buildDeterministicStructuredChatAnswer(enrichedPayload, selection)
  );

  return [
    {
      role: "system",
      content: [
        "Revise the answer so it stays factual, short, and useful.",
        "Use only the provided evidence.",
        "Do not invent sources, prices, or catalysts.",
        "Never raise confidence above the evidence packet confidence.",
        "Return JSON only, matching this schema exactly:",
        JSON.stringify(analystAnswerSchema)
      ].join("\n")
    },
    {
      role: "user",
      content: [
        "Revise this answer once.",
        `It is currently missing or violating: ${missingCriteria.join("; ")}.`,
        "",
        "Original answer:",
        originalAnswer,
        "",
        "User question:",
        enrichedPayload.question,
        "",
        "Relevant portfolio data:",
        selection.relevantPortfolioData,
        "",
        "Relevant holding evidence:",
        buildRelevantHoldingEvidenceSection(enrichedPayload),
        "",
        "Ranked articles:",
        JSON.stringify(selection.rankedArticles, null, 2),
        "",
        "Market context:",
        selection.marketContext || "Market context is limited.",
        "",
        "Sector context:",
        selection.sectorContext || "Sector context is limited.",
        "",
        "Latest report summary:",
        selection.latestReportSummary,
        "",
        "Deterministic fallback reference:",
        deterministicAnswer
      ].join("\n")
    }
  ];
}
