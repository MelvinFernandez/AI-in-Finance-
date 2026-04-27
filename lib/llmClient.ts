import OpenAI from "openai";
import {
  generateChatResponse as generateLocalChatResponse,
  getOllamaConfig
} from "@/lib/ollamaClient";
import type { LlmMessage, LlmMode } from "@/types/portfolio";

const defaultHostedModel = "gpt-4o-mini";
const missingApiKeyMessage =
  "AI explanation is unavailable because the LLM API key is missing.";

let openAiClient: OpenAI | null = null;

interface StructuredOutputOptions {
  name: string;
  schema: Record<string, unknown>;
}

function getHostedModel() {
  return process.env.OPENAI_MODEL ?? defaultHostedModel;
}

function getHostedClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(missingApiKeyMessage);
  }

  if (!openAiClient) {
    openAiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }

  return openAiClient;
}

export function getLlmConfig(mode: LlmMode = "local") {
  if (mode === "local") {
    return {
      mode,
      model: getOllamaConfig().model
    };
  }

  return {
    mode,
    model: getHostedModel()
  };
}

async function generateHostedResponse(
  messages: LlmMessage[],
  structuredOutput?: StructuredOutputOptions
) {
  const client = getHostedClient();
  const response = await client.chat.completions.create({
    model: getHostedModel(),
    temperature: 0.2,
    messages,
    ...(structuredOutput
      ? {
          response_format: {
            type: "json_schema",
            json_schema: {
              name: structuredOutput.name,
              strict: true,
              schema: structuredOutput.schema
            }
          } as const
        }
      : {})
  });

  const content = response.choices[0]?.message?.content?.trim();

  if (!content) {
    throw new Error("The LLM returned an empty response.");
  }

  return content;
}

export async function generateExplanation(options: {
  mode?: LlmMode;
  systemPrompt: string;
  userPrompt: string;
  structuredOutput?: StructuredOutputOptions;
}) {
  const mode = options.mode ?? "local";

  if (mode === "local") {
    return generateLocalChatResponse([
      {
        role: "system",
        content: options.systemPrompt
      },
      {
        role: "user",
        content: options.userPrompt
      }
    ], {
      format: options.structuredOutput?.schema
    });
  }

  return generateHostedResponse([
    {
      role: "system",
      content: options.systemPrompt
    },
    {
      role: "user",
      content: options.userPrompt
    }
  ], options.structuredOutput);
}

export async function generateChatResponse(options: {
  mode?: LlmMode;
  messages: LlmMessage[];
  structuredOutput?: StructuredOutputOptions;
}) {
  const mode = options.mode ?? "local";

  if (mode === "local") {
    return generateLocalChatResponse(options.messages, {
      format: options.structuredOutput?.schema
    });
  }

  return generateHostedResponse(options.messages, options.structuredOutput);
}

export { missingApiKeyMessage };
