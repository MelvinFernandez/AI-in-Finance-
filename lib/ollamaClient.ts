import type { LlmMessage, OllamaHealthResponse } from "@/types/portfolio";

const defaultBaseUrl = "http://localhost:11434";
const defaultModel = "llama3.1:8b";

type OllamaResponseFormat = "json" | Record<string, unknown>;

interface OllamaChatResponse {
  error?: string;
  message?: {
    role?: string;
    content?: string;
  };
}

interface OllamaTagsResponse {
  models?: Array<{
    name?: string;
    model?: string;
  }>;
}

interface CallOllamaOptions {
  format?: OllamaResponseFormat;
}

export function getOllamaConfig() {
  return {
    baseUrl: (process.env.OLLAMA_BASE_URL ?? defaultBaseUrl).replace(/\/$/, ""),
    model: process.env.OLLAMA_MODEL ?? defaultModel
  };
}

function buildOllamaErrorMessage(rawMessage: string, model: string) {
  const normalizedMessage = rawMessage.trim();

  if (
    normalizedMessage.toLowerCase().includes("not found") &&
    normalizedMessage.toLowerCase().includes("model")
  ) {
    return `${model} is not installed. Run: ollama pull ${model}`;
  }

  return `Ollama request failed: ${normalizedMessage}`;
}

function buildOllamaConnectionError(baseUrl: string, model: string) {
  return `Could not reach Ollama at ${baseUrl}. Make sure Ollama is running and ${model} is installed.`;
}

async function fetchOllamaTags() {
  const { baseUrl, model } = getOllamaConfig();

  try {
    const response = await fetch(`${baseUrl}/api/tags`, {
      headers: {
        "Content-Type": "application/json"
      },
      next: { revalidate: 0 }
    });

    if (!response.ok) {
      throw new Error(`Ollama tags request failed with status ${response.status}.`);
    }

    return {
      data: (await response.json()) as OllamaTagsResponse,
      baseUrl,
      model
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("fetch failed") ||
        error.message.includes("ECONNREFUSED") ||
        error.message.includes("Failed to fetch"))
    ) {
      throw new Error(buildOllamaConnectionError(baseUrl, model));
    }

    throw error;
  }
}

export async function checkOllamaHealth(): Promise<OllamaHealthResponse> {
  const { baseUrl, model } = getOllamaConfig();
  const checkedAt = new Date().toISOString();

  try {
    const { data } = await fetchOllamaTags();
    const availableModels = data.models ?? [];
    const modelAvailable = availableModels.some(
      (candidate) => candidate.name === model || candidate.model === model
    );

    return {
      connected: true,
      modelAvailable,
      modelName: model,
      checkedAt,
      error: modelAvailable ? undefined : `${model} is not installed. Run: ollama pull ${model}`
    };
  } catch (error) {
    return {
      connected: false,
      modelAvailable: false,
      modelName: model,
      checkedAt,
      error:
        error instanceof Error
          ? error.message
          : buildOllamaConnectionError(baseUrl, model)
    };
  }
}

async function callOllama(messages: LlmMessage[], options: CallOllamaOptions = {}) {
  const { baseUrl, model } = getOllamaConfig();

  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        stream: false,
        messages,
        ...(options.format ? { format: options.format } : {})
      })
    });

    const contentType = response.headers.get("content-type") ?? "";
    const data = contentType.includes("application/json")
      ? ((await response.json()) as OllamaChatResponse)
      : ({
          error: await response.text()
        } satisfies OllamaChatResponse);

    if (!response.ok || data.error) {
      throw new Error(buildOllamaErrorMessage(data.error ?? response.statusText, model));
    }

    const content = data.message?.content?.trim();

    if (!content) {
      throw new Error("Ollama returned an empty response.");
    }

    return content;
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("fetch failed") ||
        error.message.includes("ECONNREFUSED") ||
        error.message.includes("Failed to fetch")
      ) {
        throw new Error(buildOllamaConnectionError(baseUrl, model));
      }

      throw error;
    }

    throw new Error(buildOllamaConnectionError(baseUrl, model));
  }
}

export async function generateExplanation(prompt: string): Promise<string> {
  return callOllama([
    {
      role: "user",
      content: prompt
    }
  ]);
}

export async function generateChatResponse(
  messages: LlmMessage[],
  options: CallOllamaOptions = {}
): Promise<string> {
  return callOllama(messages, options);
}
