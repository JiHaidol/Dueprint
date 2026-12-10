import { connection } from "next/server";
import { searchCorpus, warmUp, type SearchHit } from "@/lib/autorag";
import { buildTimeline, extractEvidence, KIND_LABEL } from "@/lib/evidence";
import { formatForPrompt, lineFacts, parseKakao } from "@/lib/kakao";
import { syncLawCorpus } from "@/lib/laws";
import { assertQwenKey, errorResponse, QwenError } from "@/lib/qwen";
import type { CaseInfo, Evidence, EvidenceKind, EvidenceSource } from "@/lib/types";

// POST /api/search — "내 기록에서 증거 자동 찾기"
// { sources: EvidenceSource[], caseInfo?: CaseInfo, queries?: string[] }
//   → { engine, evidence, timeline, speech, warnings }
// AutoRAG Agent finds the relevant passages, qwen3.8-flash turns them into
// Evidence, and `speech` is the line the 상담 도우미 reads out.

const DEFAULT_QUERIES = [
  "시급 얼마 줄게 급여 약속",
  "월급 아직 안 들어왔어요 다음 달에 줄게",
  "출근 퇴근 근무 시간",
  "입금 보냈어요 송금",
];

/** The hit's line range plus one line of context on each side. */
function hitLines(text: string, hit: SearchHit) {
  const start = hit.line ?? 1;
  const end = hit.lineEnd ?? start + Math.max(0, hit.content.split(/\r?\n/).length - 1);
  const total = text.split(/\r?\n/).length;
  const lines: number[] = [];
  for (let l = Math.max(1, start - 1); l <= Math.min(total, end + 1); l++) lines.push(l);
  return lines;
}

/** Only the lines AutoRAG pointed at, in the same `L<n> …` form /api/extract uses. */
function excerpt(source: EvidenceSource, lines: Set<number>) {
  if (source.type === "kakao") {
    return formatForPrompt(parseKakao(source.text).filter((m) => lines.has(m.line)));
  }
  const all = source.text.split(/\r?\n/);
  return [...lines].sort((a, b) => a - b).map((l) => `L${l} ${all[l - 1] ?? ""}`).join("\n");
}

function speechFor(evidence: Evidence[], sources: EvidenceSource[]) {
  if (evidence.length === 0) {
    return "기록에서 뚜렷한 증거를 찾지 못했어요. 급여 문자나 근무표를 더 올려 주시면 다시 찾아볼게요.";
  }
  const where = sources.some((s) => s.type === "kakao") ? "카톡" : "올려 주신 기록";
  const counts = new Map<EvidenceKind, number>();
  for (const e of evidence) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  const parts = [...counts]
    .filter(([kind]) => kind !== "other")
    .map(([kind, n]) => `${KIND_LABEL[kind]} ${n}개`);
  return `${where}에서 ${parts.join(", ") || `증거 ${evidence.length}개`}를 찾았어요. 타임라인에 날짜순으로 정리해 둘게요.`;
}

// GET /api/search — warm-up: loads AutoRAG, installs MinSync and indexes the
// 법 조문 ahead of the demo (covers /api/law too).
// → { engine, status: "ready" | "indexing" | "unavailable", ms, error? }
// Answers within ~45s even if indexing is slower; while "indexing", call again
// until "ready" (indexing keeps running in the background).
export async function GET() {
  await connection(); // run per request, never prerendered at build time
  await syncLawCorpus();
  return Response.json(await warmUp());
}

export async function POST(req: Request) {
  try {
    assertQwenKey();
    const body = (await req.json()) as {
      sources?: EvidenceSource[];
      caseInfo?: CaseInfo;
      queries?: string[];
    };
    const sources = (body.sources ?? []).filter((s) => s?.id && typeof s.text === "string");
    if (sources.length === 0) throw new QwenError("sources is required", 400);
    const queries = body.queries?.length ? body.queries : DEFAULT_QUERIES;

    const { engine, hits, warnings } = await searchCorpus("evidence", sources, queries);

    // Group hit lines per source, then let the model pick evidence from just those lines.
    const linesBySource = new Map<string, Set<number>>();
    for (const h of hits) {
      if (!h.line) continue;
      const source = sources.find((s) => s.id === h.docId)!;
      const set = linesBySource.get(h.docId) ?? new Set<number>();
      hitLines(source.text, h).forEach((l) => set.add(l));
      linesBySource.set(h.docId, set);
    }

    const evidence = (
      await Promise.all(
        [...linesBySource].map(([id, lines]) => {
          const source = sources.find((s) => s.id === id)!;
          const facts = source.type === "kakao" ? lineFacts(parseKakao(source.text)) : undefined;
          return extractEvidence(source, excerpt(source, lines), body.caseInfo, facts);
        }),
      )
    ).flat();

    return Response.json({
      engine,
      evidence,
      timeline: buildTimeline(evidence),
      speech: speechFor(evidence, sources),
      warnings,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
