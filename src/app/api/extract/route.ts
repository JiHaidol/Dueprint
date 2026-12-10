import {
  buildTimeline,
  EVIDENCE_JSON_GUIDE,
  extractEvidence,
  toEvidence,
  type RawEvidence,
} from "@/lib/evidence";
import { formatForPrompt, isKakaoExport, lineFacts, numberLines, parseKakao } from "@/lib/kakao";
import { assertQwenKey, chatJSON, errorResponse, MODELS, QwenError } from "@/lib/qwen";
import type { CaseInfo, Evidence, EvidenceSource } from "@/lib/types";

// POST /api/extract  (multipart/form-data)
//   files: File[]       KakaoTalk export .txt, other .txt memos, or images
//   caseInfo?: string   JSON CaseInfo from /api/chat, helps the model judge relevance
// → { sources: EvidenceSource[], evidence: Evidence[], timeline: TimelineItem[] }
// Text goes to qwen3.8-flash; images are read (transcribed + evidence) by qwen4-max.

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const LINES_PER_CHUNK = 300;

async function fromText(file: File, caseInfo: CaseInfo) {
  const text = await file.text();
  const kakao = isKakaoExport(text);
  const source: EvidenceSource = {
    id: crypto.randomUUID(),
    name: file.name,
    type: kakao ? "kakao" : "text",
    text,
  };

  // Long chats are split so each request stays small; chunks run in parallel.
  const messages = kakao ? parseKakao(text) : [];
  const facts = kakao ? lineFacts(messages) : undefined;
  const lines = (kakao ? formatForPrompt(messages) : numberLines(text)).split("\n");
  const chunks: string[] = [];
  for (let i = 0; i < lines.length; i += LINES_PER_CHUNK) {
    chunks.push(lines.slice(i, i + LINES_PER_CHUNK).join("\n"));
  }
  const evidence = (
    await Promise.all(chunks.map((chunk) => extractEvidence(source, chunk, caseInfo, facts)))
  ).flat();
  return { source, evidence };
}

async function fromImage(file: File, caseInfo: CaseInfo) {
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const dataUrl = `data:${file.type};base64,${base64}`;

  const result = await chatJSON<{ transcript?: string; evidence?: RawEvidence[] }>(
    [
      {
        role: "system",
        content: `너는 급여 입금 문자 캡처, 근무표 사진, 카톡 캡처를 읽어 임금체불 증거를 정리하는 도우미다.
1) 이미지 속 글자를 위에서 아래로 한 줄씩 그대로 옮겨 transcript에 적는다(줄바꿈 \\n). 표는 칸을 " | "로 구분한다.
2) transcript의 줄 번호(1부터)를 line으로 써서 증거를 고른다.
${EVIDENCE_JSON_GUIDE}
상담에서 파악한 상황: ${JSON.stringify(caseInfo)}
반드시 {"transcript": "...", "evidence": [증거 항목, ...]} JSON 하나로만 답한다.`,
      },
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: dataUrl } },
          { type: "text", text: `파일 이름: ${file.name}` },
        ],
      },
    ],
    // Image reading keeps thinking on: it costs ~200 tokens (~1.5s) and avoids
    // occasional empty evidence lists seen without it.
    { model: MODELS.vision, thinking: true },
  );

  const source: EvidenceSource = {
    id: crypto.randomUUID(),
    name: file.name,
    type: "image",
    text: result.transcript?.trim() ?? "",
  };
  return { source, evidence: toEvidence(result.evidence ?? [], source) };
}

export async function POST(req: Request) {
  try {
    assertQwenKey();
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    if (files.length === 0) throw new QwenError("files is required", 400);

    let caseInfo: CaseInfo = {};
    const rawCase = form.get("caseInfo");
    if (typeof rawCase === "string" && rawCase) caseInfo = JSON.parse(rawCase);

    for (const f of files) {
      if (f.size > MAX_FILE_BYTES) throw new QwenError(`${f.name}: 10MB 이하 파일만 올릴 수 있어요`, 413);
      const isImage = f.type.startsWith("image/");
      const isText = f.type.startsWith("text/") || /\.(txt|csv|md)$/i.test(f.name);
      if (!isImage && !isText) throw new QwenError(`${f.name}: .txt 또는 이미지 파일만 지원해요`, 415);
    }

    const results = await Promise.all(
      files.map((f) => (f.type.startsWith("image/") ? fromImage(f, caseInfo) : fromText(f, caseInfo))),
    );

    const sources = results.map((r) => r.source);
    const evidence: Evidence[] = results.flatMap((r) => r.evidence);
    return Response.json({ sources, evidence, timeline: buildTimeline(evidence) });
  } catch (err) {
    return errorResponse(err);
  }
}
