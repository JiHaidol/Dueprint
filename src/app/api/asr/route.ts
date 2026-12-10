import { assertQwenKey, dashscope, errorResponse, MODELS, QwenError } from "@/lib/qwen";

// POST /api/asr  (multipart/form-data)
//   audio: Blob   one recorded turn from MediaRecorder (webm/ogg/wav/mp3/m4a, ≤ 5 min)
// → { text }
// qwen-audio-3.1-asr-flash via the native DashScope endpoint, Korean hinted.
// On failure the UI keeps the text input (or Web Speech API) as fallback.

const MAX_BYTES = 10 * 1024 * 1024;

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
          {
            role: "user",
            content: [{ type: "input_audio", input_audio: { data: `data:${mime};base64,${base64}` } }],
          },
        ],
      },
      parameters: { format: formatOf(mime, name), language_hints: ["ko"] },
    });

    return Response.json({ text: result.output?.text?.trim() ?? "" });
  } catch (err) {
    return errorResponse(err);
  }
}
