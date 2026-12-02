
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { embed, embedMany } from "ai";

export type AIProviderName = "openai" | "google" | "none";

export interface AIStatus {
  configured: boolean;
  provider: AIProviderName;
  chatModel: string;
  embeddingModel: string;
}

export function getAIStatus(): AIStatus {
  const preferred = process.env.AI_PROVIDER?.toLowerCase();
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasGoogle = Boolean(
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  );

  if (
    (preferred === "google" && hasGoogle) ||
    (!preferred && !hasOpenAI && hasGoogle)
  ) {
    return {
      configured: true,
      provider: "google",
      chatModel:
        process.env.GOOGLE_CHAT_MODEL || "gemini-2.5-flash",
      embeddingModel:
        process.env.GOOGLE_EMBED_MODEL || "gemini-embedding-2",
    };
  }

  if (hasOpenAI) {
    return {
      configured: true,
      provider: "openai",
      chatModel:
        process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini",
      embeddingModel:
        process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small",
    };
  }

  return {
    configured: false,
    provider: "none",
    chatModel: "unconfigured",
    embeddingModel: "unconfigured",
  };
}

export function getChatModel() {
  const status = getAIStatus();

  if (!status.configured) {
    throw new Error(
      "No AI provider API key found. Set OPENAI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY in .env.local."
    );
  }

  if (status.provider === "google") {
    const google = createGoogleGenerativeAI({
      apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    });

    return google.chat(status.chatModel);
  }

  const openai = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  return openai.chat(status.chatModel);
}

export function getEmbeddingModel() {
  const status = getAIStatus();

  if (!status.configured) {
    throw new Error(
      "No AI provider API key found. Set OPENAI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY in .env.local."
    );
  }

  if (status.provider === "google") {
    const google = createGoogleGenerativeAI({
      apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    });

    return google.textEmbeddingModel(status.embeddingModel);
  }

  const openai = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  return openai.embedding(status.embeddingModel);
}

export async function embedText(value: string): Promise<number[]> {
  const model = getEmbeddingModel();

  const { embedding } = await embed({
    model,
    value,
  });

  return embedding;
}

export async function embedTexts(
  values: string[]
): Promise<number[][]> {
  if (values.length === 0) return [];

  const model = getEmbeddingModel();
  const batchSize = 64;
  const allEmbeddings: number[][] = [];

  for (let i = 0; i < values.length; i += batchSize) {
    const batch = values.slice(i, i + batchSize);

    const { embeddings } = await embedMany({
      model,
      values: batch,
    });

    allEmbeddings.push(...embeddings);
  }

  return allEmbeddings;
}
