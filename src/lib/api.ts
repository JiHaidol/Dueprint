// 브라우저에서 부르는 API (이하경 님 /api/* 계약 그대로).
// 각 함수는 실패하면 throw 하고, 화면은 lib/fallback.ts 로 대체한다.

import type { SearchEngine, WarmUpStatus } from "./autorag"; // type-only: erased, so server-only code is not bundled
import type {
  CaseInfo,
  ChatMessage,
  ComplaintDraft,
  Evidence,
  EvidenceSource,
  TimelineItem,
} from "./types";

async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

const post = (url: string, body: unknown, timeoutMs = 90_000) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

export type ChatResult = { message: string; caseInfo: CaseInfo; missing: (keyof CaseInfo)[]; done: boolean };

/** 상담 한 턴. 답변과 함께 갱신된 caseInfo 가 온다. */
export const chat = (messages: ChatMessage[], caseInfo: CaseInfo) =>
  post("/api/chat", { messages, caseInfo }).then((r) => json<ChatResult>(r));

export type ExtractResult = { sources: EvidenceSource[]; evidence: Evidence[]; timeline: TimelineItem[] };

/** 파일 업로드 → 원문(sources) + 증거. 이미지는 qwen4-max 가 글자를 읽는다. */
export function extract(files: File[], caseInfo: CaseInfo) {
  const form = new FormData();
  files.forEach((f) => form.append("files", f));
  form.append("caseInfo", JSON.stringify(caseInfo));
  return fetch("/api/extract", { method: "POST", body: form }).then((r) => json<ExtractResult>(r));
}

export type SearchResult = {
  engine: SearchEngine;
  evidence: Evidence[];
  timeline: TimelineItem[];
  speech: string;
  warnings: string[];
  /** 내 카카오톡에서 찾은 대화 (AUTORAG_KAKAO=1 일 때). 카드가 이 원문을 가리킨다. */
  sources: EvidenceSource[];
  /** 내 카카오톡도 검색했는지 */
  kakao: boolean;
};

/** 내 기록에서 증거 자동 찾기 (AutoRAG Agent). previewUrl 은 서버에 보내지 않는다. */
export const search = (sources: EvidenceSource[], caseInfo: CaseInfo) =>
  post("/api/search", {
    sources: sources.map((s) => ({ ...s, previewUrl: undefined })),
    caseInfo,
  }, 40_000).then((r) => json<SearchResult>(r)); // AutoRAG 가 늦으면 40초 뒤 기본 검색으로

/** 데모 전에 AutoRAG 를 미리 띄워 둔다 (첫 검색 지연 방지). 카톡 연동 여부도 알려 준다. */
export const warmUpSearch = () =>
  fetch("/api/search")
    .then((r) => json<WarmUpStatus>(r))
    .catch(() => null);

export type Party = { name: string; phone: string; address: string };

export const complaint = (caseInfo: CaseInfo, evidence: Evidence[], complainant: Party) =>
  post("/api/complaint", { caseInfo, evidence, complainant }).then((r) => json<ComplaintDraft>(r));
