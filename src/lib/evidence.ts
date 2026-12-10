import "server-only";
import { chatJSON, MODELS } from "@/lib/qwen";
import type {
  CaseInfo,
  Evidence,
  EvidenceKind,
  EvidenceSource,
  TimelineItem,
} from "@/lib/types";

// Turns model output into validated Evidence objects. Shared by /api/extract
// (whole files) and /api/search (AutoRAG hits).

const KINDS: EvidenceKind[] = ["wage_promise", "work_record", "payment", "unpaid", "other"];

export const KIND_LABEL: Record<EvidenceKind, string> = {
  wage_promise: "임금 약속",
  work_record: "근무 기록",
  payment: "입금 내역",
  unpaid: "미지급 대화",
  other: "기타",
};

export const EVIDENCE_JSON_GUIDE = `각 증거 항목:
{"kind": "wage_promise"(시급·월급 약속) | "work_record"(출근·근무시간 기록) | "payment"(실제로 받은 돈) | "unpaid"(미지급·지연·"다음 달에 줄게" 같은 대화) | "other",
 "line": 원문 줄 번호(L 뒤 숫자, 정수),
 "date": "YYYY-MM-DD" 또는 null,
 "amount": 원 단위 정수 또는 null,
 "hours": 근무시간 숫자 또는 null,
 "summary": "카드에 보일 한 줄 설명(30자 이내)",
 "quote": "원문에서 그대로 옮긴 핵심 문장"}
임금체불 진정에 쓸모 있는 것만 고르고, 인사·잡담은 제외한다. 날짜·금액은 원문에 있는 것만 쓰고 추측하지 않는다.
단, "11/10"처럼 연도 없이 월·일만 있으면 상담 정보의 근무기간(startDate~endDate)에 맞는 연도를 붙인다.`;

/** Short form for KakaoTalk: date and quote are filled from the parsed line. */
const KAKAO_JSON_GUIDE = `각 증거 항목:
{"kind": "wage_promise"(시급·월급 약속) | "work_record"(출근·근무시간 기록) | "payment"(실제로 받은 돈) | "unpaid"(미지급·지연·"다음 달에 줄게" 같은 대화) | "other",
 "line": 원문 줄 번호(L 뒤 숫자, 정수),
 "amount": 원 단위 정수 또는 null,
 "hours": 근무시간 숫자 또는 null,
 "summary": "카드에 보일 한 줄 설명(30자 이내)"}
날짜와 원문 인용은 줄 번호로 자동으로 채우므로 쓰지 않는다.
임금체불 진정에 쓸모 있는 것만 고르고, 인사·잡담은 제외한다. 금액은 원문에 있는 것만 쓰고 추측하지 않는다.`;

/** Parsed facts per 1-based line, used instead of the model's copy when present. */
export type LineFacts = Map<number, { date?: string; text: string }>;

export type RawEvidence = {
  kind?: string;
  line?: number | string | null;
  date?: string | null;
  amount?: number | string | null;
  hours?: number | string | null;
  summary?: string;
  quote?: string;
};

const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : undefined;
};

export function toEvidence(
  raw: RawEvidence[],
  source: Pick<EvidenceSource, "id" | "name" | "text">,
  lineFacts?: LineFacts,
): Evidence[] {
  const lineCount = source.text.split(/\r?\n/).length;
  return (Array.isArray(raw) ? raw : [])
    .filter((r) => r && (r.quote || r.summary))
    .map((r) => {
      const rawLine = num(r.line);
      const line = rawLine && rawLine >= 1 && rawLine <= lineCount ? Math.round(rawLine) : undefined;
      const facts = line ? lineFacts?.get(line) : undefined;
      const modelDate = typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : undefined;
      return {
        id: crypto.randomUUID(),
        sourceId: source.id,
        sourceName: source.name,
        kind: KINDS.includes(r.kind as EvidenceKind) ? (r.kind as EvidenceKind) : "other",
        date: facts?.date ?? modelDate,
        amount: num(r.amount),
        hours: num(r.hours),
        summary: (r.summary ?? r.quote ?? "").trim(),
        quote: (facts?.text ?? r.quote ?? "").trim(),
        line,
      };
    });
}

/**
 * Ask the model to pick evidence out of line-numbered text. With `lineFacts`
 * (KakaoTalk) the model only classifies; date and quote come from the parse,
 * which keeps the answer short and the citations exact.
 */
export async function extractEvidence(
  source: Pick<EvidenceSource, "id" | "name" | "text">,
  numberedText: string,
  caseInfo?: CaseInfo,
  lineFacts?: LineFacts,
): Promise<Evidence[]> {
  const result = await chatJSON<{ evidence?: RawEvidence[] }>([
    {
      role: "system",
      content: `너는 임금체불 진정을 돕기 위해 근로자의 기록에서 증거를 찾는 도우미다.
${lineFacts ? KAKAO_JSON_GUIDE : EVIDENCE_JSON_GUIDE}
상담에서 파악한 상황: ${JSON.stringify(caseInfo ?? {})}
반드시 {"evidence": [증거 항목, ...]} JSON 하나로만 답한다.`,
    },
    { role: "user", content: `파일 이름: ${source.name}\n\n${numberedText}` },
  ], { model: MODELS.chat });
  return toEvidence(result.evidence ?? [], source, lineFacts);
}

/** One timeline card per dated evidence item, oldest first. */
export function buildTimeline(evidence: Evidence[]): TimelineItem[] {
  return evidence
    .filter((e): e is Evidence & { date: string } => Boolean(e.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({
      id: `t-${e.id}`,
      date: e.date,
      title: e.summary || KIND_LABEL[e.kind],
      kind: e.kind,
      evidenceIds: [e.id],
    }));
}
