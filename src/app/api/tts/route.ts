import { assertQwenKey, dashscope, MODELS, QwenError } from "@/lib/qwen";
import { presetById } from "@/lib/voices";

// POST /api/tts — 상담 도우미 목소리
// { text: string, voice?: string, preset?: string } → audio/wav bytes
// preset: lib/voices.ts 의 펭이 목소리 (음성 + 음 높이·속도·말투 지시). voice 를 주면 음성 이름만 바꾼다.
// On failure → { error, fallback: "browser" } so the client can switch to
// window.speechSynthesis. The audio is proxied (not the DashScope URL) so the
// client can feed it to a Web Audio AnalyserNode for lip-sync without CORS issues.

const MAX_CHARS = 600;
// Multilingual voices that support Korean via language_hints: longanlingxin_v3.1,
// longanhuan_v3.1, longanfengyue_v3.1 (female), xunanchuan_v3.1 (male).
const DEFAULT_VOICE = process.env.QWEN_TTS_VOICE || "longanlingxin_v3.1";

type TtsResponse = { output?: { audio?: { url?: string; data?: string } } };

export async function POST(req: Request) {
  try {
    assertQwenKey();
    const { text, voice, preset } = (await req.json()) as { text?: string; voice?: string; preset?: string };
    const p = preset ? presetById(preset) : null;
    const input = text?.trim();
    if (!input) throw new QwenError("text is required", 400);

    const result = await dashscope<TtsResponse>("services/audio/tts/SpeechSynthesizer", {
      model: MODELS.tts,
      input: {
        text: input.slice(0, MAX_CHARS),
        voice: voice ?? p?.voice ?? DEFAULT_VOICE,
        format: "wav",
        sample_rate: 24000,
        language_hints: ["ko"],
        ...(p ? { pitch: p.pitch, rate: p.rate } : {}),
        ...(p?.instruction ? { instruction: p.instruction } : {}),
      },
    });

    const audio = result.output?.audio;
    let bytes: Uint8Array<ArrayBuffer> | ArrayBuffer;
    if (audio?.data) {
      bytes = new Uint8Array(Buffer.from(audio.data, "base64"));
    } else if (audio?.url) {
      const res = await fetch(audio.url);
      if (!res.ok) throw new QwenError(`audio download failed: ${res.status}`);
      bytes = await res.arrayBuffer();
    } else {
      throw new QwenError("TTS returned no audio");
    }

    return new Response(bytes, {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  } catch (err) {
    const status = err instanceof QwenError ? err.status : 502;
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json({ error: message, fallback: "browser" }, { status });
  }
}
