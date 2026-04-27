import assert from "node:assert/strict";
import {
  buildChatEvidenceSelection,
  buildDeterministicStructuredChatAnswer,
  buildHoldingEvidencePackets,
  renderStructuredAnalystAnswer,
  validateStructuredChatAnswer
} from "../lib/analystCore";
import {
  demoEditableHoldings,
  demoQuoteMap,
  sampleMarketContext
} from "../lib/mockData";
import { rankNewsForPortfolio, dedupeNearDuplicateArticles } from "../lib/newsRankingCore";
import {
  buildPortfolioSummary,
  calculatePortfolioHoldings
} from "../lib/portfolioMath";
import type { ChatRequest, ExplanationRequest, NewsArticle } from "../types/portfolio";

function buildBasePayload(newsArticles: NewsArticle[]): ExplanationRequest {
  const contributions = calculatePortfolioHoldings(
    demoEditableHoldings,
    Object.values(demoQuoteMap)
  );
  const summary = buildPortfolioSummary(
    contributions,
    sampleMarketContext,
    "2026-04-24T20:00:01.000Z"
  );

  return {
    asOfDate: "2026-04-24",
    holdings: contributions,
    contributions,
    summary,
    marketContext: sampleMarketContext,
    newsArticles,
    usingDemoNews: false,
    usingDemoQuotes: false,
    quoteLastUpdatedAt: "2026-04-24T20:00:01.000Z",
    newsLastRefreshedAt: "2026-04-24T20:00:01.000Z",
    researchQueriesChecked: [
      "AAPL stock today",
      "NVDA stock today",
      "technology stocks today",
      "Treasury yields today"
    ]
  };
}

function buildChatPayload(question: string, newsArticles: NewsArticle[]): ChatRequest {
  const payload = buildBasePayload(newsArticles);

  return {
    ...payload,
    question,
    explanation: null,
    messages: [
      {
        role: "user",
        content: question
      }
    ]
  };
}

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

runTest("ranking prioritizes direct ticker-specific evidence over broader context", () => {
  const articles: NewsArticle[] = [
    {
      title: "Apple shares fall after China iPhone demand worries weigh on the stock today",
      source: "Reuters",
      publishedAt: "2026-04-24T14:00:00Z",
      url: "https://example.com/reuters-aapl",
      articleSummary:
        "Apple shares fell today as investors focused on weaker China iPhone demand.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "company"
    },
    {
      title: "Technology stocks slip as Treasury yields rise",
      source: "CNBC",
      publishedAt: "2026-04-24T13:00:00Z",
      url: "https://example.com/cnbc-tech",
      articleSummary: "Higher yields pressured growth stocks.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "sector"
    },
    {
      title: "S&P 500 eases as investors monitor Fed commentary",
      source: "MarketWatch",
      publishedAt: "2026-04-24T12:00:00Z",
      url: "https://example.com/mw-sp500",
      articleSummary: "Fed commentary kept markets cautious.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "macro"
    }
  ];

  const payload = buildBasePayload(articles);
  const ranked = rankNewsForPortfolio(articles, payload, 5, {
    focusTicker: "AAPL"
  });

  assert.equal(ranked[0]?.relatedTicker, "AAPL");
  assert.equal(ranked[0]?.category, "Company-specific");
});

runTest("near-duplicate syndicated headlines are reduced", () => {
  const articles: NewsArticle[] = [
    {
      title: "Apple shares fall after China iPhone demand worries",
      source: "Reuters",
      publishedAt: "2026-04-24T14:00:00Z",
      url: "https://example.com/reuters-aapl",
      articleSummary: "China iPhone demand worries weighed on Apple shares.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "company"
    },
    {
      title: "Apple stock falls after China iPhone demand worries",
      source: "Random Blog",
      publishedAt: "2026-04-24T14:05:00Z",
      url: "https://example.com/blog-aapl",
      articleSummary: "Syndicated coverage of the same Apple move.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "company"
    }
  ];

  const deduped = dedupeNearDuplicateArticles(articles);

  assert.equal(deduped.length, 1);
  assert.equal(deduped[0]?.source, "Reuters");
});

runTest("ticker questions select ticker-specific evidence", () => {
  const articles: NewsArticle[] = [
    {
      title: "Apple shares fall after China iPhone demand worries weigh on the stock today",
      source: "Reuters",
      publishedAt: "2026-04-24T14:00:00Z",
      url: "https://example.com/reuters-aapl",
      articleSummary:
        "Apple shares fell today as investors focused on weaker China iPhone demand.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "company"
    },
    {
      title: "Nvidia slips with chip stocks as AI infrastructure names cool",
      source: "CNBC",
      publishedAt: "2026-04-24T14:10:00Z",
      url: "https://example.com/cnbc-nvda",
      articleSummary: "Chip stocks weakened across the session.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "company"
    },
    {
      title: "Technology stocks slip as Treasury yields rise",
      source: "CNBC",
      publishedAt: "2026-04-24T13:00:00Z",
      url: "https://example.com/cnbc-tech",
      articleSummary: "Higher yields pressured growth stocks.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "sector"
    }
  ];

  const payload = buildChatPayload(
    "Why is AAPL down today?",
    rankNewsForPortfolio(articles, buildBasePayload(articles), 5, {
      focusTicker: "AAPL"
    })
  );
  const holdingEvidence = buildHoldingEvidencePackets(payload);
  const selection = buildChatEvidenceSelection({
    ...payload,
    holdingEvidence
  });

  assert.equal(selection.relevantHoldingEvidence?.ticker, "AAPL");
  assert.ok(
    selection.rankedArticles.some((headline) =>
      headline.headline.toLowerCase().includes("apple")
    )
  );
});

runTest("confidence never reaches high when no direct catalyst exists", () => {
  const articles: NewsArticle[] = [
    {
      title: "Technology stocks slip as Treasury yields rise",
      source: "CNBC",
      publishedAt: "2026-04-24T13:00:00Z",
      url: "https://example.com/cnbc-tech",
      articleSummary: "Higher yields pressured growth stocks.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "sector"
    },
    {
      title: "S&P 500 eases as investors monitor Fed commentary",
      source: "Reuters",
      publishedAt: "2026-04-24T12:00:00Z",
      url: "https://example.com/reuters-macro",
      articleSummary: "Fed commentary kept markets cautious.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "macro"
    }
  ];

  const ranked = rankNewsForPortfolio(articles, buildBasePayload(articles), 5, {
    focusTicker: "AAPL"
  });
  const holdingEvidence = buildHoldingEvidencePackets({
    ...buildBasePayload(ranked),
    newsArticles: ranked
  });
  const aaplPacket = holdingEvidence.find((packet) => packet.ticker === "AAPL");

  assert.ok(aaplPacket);
  assert.notEqual(aaplPacket?.confidence, "high");
});

runTest("deterministic ticker answers stay compact and avoid reformatted-text filler", () => {
  const articles: NewsArticle[] = [
    {
      title: "Apple shares fall after China iPhone demand worries weigh on the stock today",
      source: "Reuters",
      publishedAt: "2026-04-24T14:00:00Z",
      url: "https://example.com/reuters-aapl",
      articleSummary:
        "Apple shares fell today as investors focused on weaker China iPhone demand.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "company"
    },
    {
      title: "Technology stocks slip as Treasury yields rise",
      source: "CNBC",
      publishedAt: "2026-04-24T13:00:00Z",
      url: "https://example.com/cnbc-tech",
      articleSummary: "Higher yields pressured growth stocks.",
      contentType: "summary_content",
      evidenceStrength: "Medium",
      researchStage: "sector"
    }
  ];

  const ranked = rankNewsForPortfolio(articles, buildBasePayload(articles), 5, {
    focusTicker: "AAPL"
  });
  const payload = buildChatPayload("What's going on with Apple?", ranked);
  const holdingEvidence = buildHoldingEvidencePackets({
    ...payload,
    newsArticles: ranked
  });
  const enrichedPayload = {
    ...payload,
    newsArticles: ranked,
    holdingEvidence
  };
  const selection = buildChatEvidenceSelection(enrichedPayload);
  const answer = buildDeterministicStructuredChatAnswer(enrichedPayload, selection);
  const rendered = renderStructuredAnalystAnswer(answer).toLowerCase();
  const validation = validateStructuredChatAnswer(answer, selection, enrichedPayload);

  assert.equal(validation.passes, true);
  assert.ok(!rendered.includes("here is the reformatted text"));
  assert.ok(!rendered.includes("portfolio value"));
});
