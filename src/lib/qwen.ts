import "server-only";
import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

// Qwen (DashScope) exposes an OpenAI-compatible endpoint for text and vision.
// The audio models (TTS/ASR) only have the native DashScope API — see `dashscope()`.
// Server-only: never import this from a client component.
// Created lazily so `next build` works without QWEN_API_KEY set.
let client: OpenAI | null = null;

const COMPATIBLE_BASE_URL =
  process.env.QWEN_BASE_URL ||
  "https://dashscope-intl.aliyuncs.com/compatible-mode/v1";

// The SDK default is a 10-minute timeout with 2 retries, far longer than any
// screen waits. Fail within ~45s (one retry on network errors/429/5xx) instead.
const QWEN_TIMEOUT_MS = Number(process.env.QWEN_TIMEOUT_MS) || 45_000;
const QWEN_MAX_RETRIES = Number(process.env.QWEN_MAX_RETRIES ?? 1);

export function getQwen() {
  client ??= new OpenAI({
    apiKey: process.env.QWEN_API_KEY,
    baseURL: COMPATIBLE_BASE_URL,
    timeout: QWEN_TIMEOUT_MS,
    maxRetries: QWEN_MAX_RETRIES,
  });
  return client;
}

export const MODELS = {
  /** 상담 대화, 증거에서 날짜·금액 추출 */
  chat: process.env.QWEN_CHAT_MODEL || "qwen3.8-flash",
  /** 진정서 작성 */
  writer: process.env.QWEN_WRITER_MODEL || "qwen4-max",
  /** 급여 캡처·근무표 사진 읽기 */
  vision: process.env.QWEN_VISION_MODEL || "qwen4-max",
  tts: process.env.QWEN_TTS_MODEL || "qwen-audio-3.1-tts-flash",
  asr: process.env.QWEN_ASR_MODEL || "qwen-audio-3.1-asr-flash",
} as const;

export class QwenError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

export function assertQwenKey() {
  if (!process.env.QWEN_API_KEY) {
    throw new QwenError("QWEN_API_KEY is not set", 500);
  }
}

/** Turns any thrown error into the `{ error }` JSON the UI expects. */
export function errorResponse(err: unknown) {
  const status = err instanceof QwenError ? err.status : 502;
  const message = err instanceof Error ? err.message : "Unknown error";
  return Response.json({ error: message }, { status });
}

/**
 * Chat completion that must answer with a JSON object.
 * The prompt should describe the shape; the parsed object is returned as-is.
 *
 * Thinking is off by default: qwen3.8-flash otherwise thinks first and spent
 * ~7,000 reasoning tokens (~90s) on an 18-line chat extraction vs ~6s without.
 *
 * `expect` checks the parsed answer's shape. Without thinking the model
 * sometimes answers with valid JSON of the wrong shape (e.g. echoing the
 * reference material as an array), so a failed check retries once with
 * thinking on before giving up.
 */
export async function chatJSON<T>(
  messages: ChatCompletionMessageParam[],
  {
    model = MODELS.chat,
    temperature = 0.2,
    thinking = false,
    expect,
  }: {
    model?: string;
    temperature?: number;
    thinking?: boolean;
    expect?: (value: unknown) => boolean;
  } = {},
): Promise<T> {
  const attempt = async (withThinking: boolean) => {
    const completion = await getQwen().chat.completions.create({
      model,
      messages,
      temperature,
      response_format: { type: "json_object" },
      // DashScope extension, not in the OpenAI SDK types.
      ...({ enable_thinking: withThinking } as object),
    });
    const content = completion.choices[0]?.message?.content ?? "";
    try {
      return { value: JSON.parse(stripFence(content)) as unknown, content };
    } catch {
      return { value: undefined, content };
    }
  };

  let result = await attempt(thinking);
  const ok = (value: unknown) => value !== undefined && (!expect || expect(value));
  if (!ok(result.value) && !thinking) {
    console.warn(`[qwen] ${model} answered in the wrong shape, retrying with thinking`);
    result = await attempt(true);
  }
  if (!ok(result.value)) {
    throw new QwenError(`Model did not return the expected JSON: ${result.content.slice(0, 200)}`);
  }
  return result.value as T;
}

function stripFence(text: string) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
}

// Native DashScope API root, derived from the compatible-mode URL
// (…/compatible-mode/v1 → …/api/v1) unless set explicitly.
const NATIVE_BASE_URL =
  process.env.QWEN_NATIVE_BASE_URL ||
  COMPATIBLE_BASE_URL.replace(/\/compatible-mode\/v1\/?$/, "/api/v1");

/** POST to a native DashScope endpoint, e.g. `services/audio/tts/SpeechSynthesizer`. */
export async function dashscope<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${NATIVE_BASE_URL}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.QWEN_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      (data && (data.message ?? data.code)) || `DashScope ${res.status}`;
    throw new QwenError(String(message), res.status >= 500 ? 502 : res.status);
  }
  return data as T;
}
