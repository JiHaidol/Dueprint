import { CHARACTER_NAME } from "@/lib/character";
import { assertQwenKey, dashscope, errorResponse, MODELS, QwenError } from "@/lib/qwen";
import { fixTranscript } from "@/lib/transcript";

// POST /api/asr  (multipart/form-data)
//   audio: Blob   one recorded turn from MediaRecorder (webm/ogg/wav/mp3/m4a, ≤ 5 min)
// → { text, raw }   text: after fixTranscript(), raw: as recognized
// qwen-audio-3.1-asr-flash via the native DashScope endpoint, Korean hinted.
// On failure the UI keeps the text input (or Web Speech API) as fallback.

const MAX_BYTES = 10 * 1024 * 1024;

// Recognition biasing. Measured with TTS audio: without it "듀야" came back as
// "듀아" and "주휴수당" as "주요 수당"/"주유수당"; weight 4~5 hotwords did not fix
// 주휴수당, super hotwords (50, max 50 per request) did. Hangul hotwords ≤ 15 chars.
const HOTWORDS: Record<string, number> = {
  [CHARACTER_NAME]: 50,
  [`${CHARACTER_NAME}야`]: 50,
  주휴수당: 50,
  Dueprint: 4,
  진정서: 4,
  임금체불: 4,
  노동청: 4,
  대지급금: 4,
  최저임금: 4,
  퇴직금: 4,
};

// Context message placed before the audio (≤ 400 chars per turn).
const CONTEXT = `상담 도우미 이름은 ${CHARACTER_NAME}예요. 사용자는 "${CHARACTER_NAME}야", "${CHARACTER_NAME}"라고 불러요. 임금체불 상담 용어: 주휴수당, 진정서, 노동청, 대지급금, 최저임금, 퇴직금, 근로계약서.`;

/** DashScope `parameters.format` from the browser's MIME type. */
function formatOf(mime: string, name: string) {
  const sub = mime.split(";")[0].split("/")[1] ?? "";
  if (sub === "mpeg") return "mp3";
  if (sub === "mp4" || sub === "x-m4a") return "m4a";
  if (sub === "x-wav" || sub === "wave") return "wav";
  if (sub) return sub;
  return name.split(".").pop() ?? "webm";
}

type AsrResponse = { output?: { text?: string } };

export async function POST(req: Request) {
  try {
    assertQwenKey();
    const form = await req.formData();
    const audio = form.get("audio");
    if (!(audio instanceof Blob) || audio.size === 0) throw new QwenError("audio is required", 400);
    if (audio.size > MAX_BYTES) throw new QwenError("audio is too large (max 10MB)", 413);

    const mime = (audio.type || "audio/webm").split(";")[0];
    const name = audio instanceof File ? audio.name : "";
    const base64 = Buffer.from(await audio.arrayBuffer()).toString("base64");

    const result = await dashscope<AsrResponse>("services/aigc/multimodal-generation/generation", {
      model: MODELS.asr,
      input: {
        messages: [
          { role: "user", content: [{ type: "input_text", text: CONTEXT }] },
          {
            role: "user",
            content: [{ type: "input_audio", input_audio: { data: `data:${mime};base64,${base64}` } }],
          },
        ],
      },
      parameters: { format: formatOf(mime, name), language_hints: ["ko"], vocabulary: HOTWORDS },
    });

    const raw = result.output?.text?.trim() ?? "";
    return Response.json({ text: fixTranscript(raw), raw });
  } catch (err) {
    return errorResponse(err);
  }
}
