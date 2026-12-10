import OpenAI from "openai";

// Qwen (DashScope) exposes an OpenAI-compatible endpoint.
// Server-only: never import this from a client component.
// Created lazily so `next build` works without QWEN_API_KEY set.
let client: OpenAI | null = null;

export function getQwen() {
  client ??= new OpenAI({
    apiKey: process.env.QWEN_API_KEY,
    baseURL:
      process.env.QWEN_BASE_URL ??
      "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  });
  return client;
}

export const QWEN_MODEL = process.env.QWEN_MODEL ?? "qwen-plus";
