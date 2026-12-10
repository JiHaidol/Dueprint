// API 가 실패했을 때 화면이 멈추지 않도록 쓰는 대체 동작 (브라우저에서 실행).
// 정상일 때는 /api/* 결과를 쓰고, 여기 함수는 쓰지 않는다.

import { parseKakao } from "./kakao";
import type { CaseInfo, ComplaintDraft, Evidence, EvidenceKind, EvidenceSource } from "./types";
import { calculateWage } from "./wage";
import { CHARACTER_NAME } from "./character";

export const GREETING =
  `안녕하세요! 저는 Dueprint 상담 도우미 ${CHARACTER_NAME}예요. 못 받은 돈, 같이 찾아봐요! 어디에서 일하셨어요?`;

export const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;

export const byDate = (a: Evidence, b: Evidence) =>
  (a.date ?? "9999").localeCompare(b.date ?? "9999");

/* ---------- 상담 ---------- */

const ASK: [keyof CaseInfo, string][] = [
  ["workplace", "어디에서 일하셨어요? 가게 이름을 알려 주세요."],
  ["startDate", "언제부터 일하셨어요? 날짜로 말씀해 주세요."],
  ["endDate", "마지막으로 일한 날은 언제예요?"],
  ["hourlyWage", "시급은 얼마로 약속받으셨어요?"],
  ["weeklyHours", "일주일에 몇 시간 정도 일하셨어요?"],
  ["paidAmount", "지금까지 받은 돈은 얼마예요?"],
];

const missingKey = (c: CaseInfo) => ASK.find(([k]) => c[k] === undefined || c[k] === "")?.[0];

export function nextQuestion(c: CaseInfo) {
  const k = missingKey(c);
  return ASK.find(([key]) => key === k)?.[1] ?? "정리가 끝났어요! 이제 카톡 대화나 급여 문자를 올려 주세요.";
}

/** 마지막 질문에 대한 답을 해당 칸에 넣는다 (아주 단순한 규칙). */
export function fillFromAnswer(c: CaseInfo, answer: string): CaseInfo {
  const a = answer.trim();
  const num = () => {
    const man = a.match(/(\d[\d,]*)\s*만/);
    if (man) return Number(man[1].replace(/,/g, "")) * 10000;
    const n = a.match(/\d[\d,]*/);
    return n ? Number(n[0].replace(/,/g, "")) : /없|못|안/.test(a) ? 0 : undefined;
  };
  const date = () => {
    const m = a.match(/(\d{4})[.\-\s년]+(\d{1,2})[.\-\s월]+(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    const md = a.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    return md ? `2026-${md[1].padStart(2, "0")}-${md[2].padStart(2, "0")}` : undefined;
  };
  const k = missingKey(c);
  if (!k) return c;
  const v = k === "workplace" ? a : k === "startDate" || k === "endDate" ? date() : num();
  return v === undefined ? c : { ...c, [k]: v };
}

/* ---------- 증거 ---------- */

const KIND_WORDS: [EvidenceKind, RegExp][] = [
  ["payment", /입금|보냈|송금|이체/],
  ["wage_promise", /시급|일당|월급은|급여는|\d+원으로/],
  ["unpaid", /안\s*들어|아직|미루|다음\s*달|줄게|돈\s*없|못\s*줘|기다려/],
  ["work_record", /출근|퇴근|근무|시부터|주\s*\d일/],
];

const SUMMARY: Record<EvidenceKind, string> = {
  wage_promise: "임금 약속",
  work_record: "근무 기록",
  payment: "입금 내역",
  unpaid: "미지급 대화",
  other: "기타",
};

/** /api/extract 대신: 카톡 .txt 를 브라우저에서 읽어 키워드로 증거를 고른다. 이미지는 원본만 보관. */
export async function extractLocally(file: File): Promise<{ source: EvidenceSource; evidence: Evidence[] }> {
  const id = crypto.randomUUID();
  if (file.type.startsWith("image/")) {
    return {
      source: { id, name: file.name, type: "image", text: "", previewUrl: URL.createObjectURL(file) },
      evidence: [],
    };
  }
  const text = await file.text();
  const messages = parseKakao(text);
  const source: EvidenceSource = { id, name: file.name, type: messages.length ? "kakao" : "text", text };
  const evidence: Evidence[] = [];
  for (const m of messages) {
    const kind = KIND_WORDS.find(([, re]) => re.test(m.text))?.[0];
    if (!kind) continue;
    const amount = m.text.match(/(\d[\d,]*)\s*(만)?\s*원/);
    evidence.push({
      id: crypto.randomUUID(),
      sourceId: id,
      sourceName: file.name,
      kind,
      date: m.date,
      amount: amount ? Number(amount[1].replace(/,/g, "")) * (amount[2] ? 10000 : 1) : undefined,
      summary: `${SUMMARY[kind]} · ${m.speaker ?? ""}`.trim(),
      quote: m.text,
      line: m.line,
    });
  }
  return { source, evidence };
}

/** /api/search 대신: 이미 뽑힌 증거 중 약속·미지급을 고른다. */
export function searchLocally(evidence: Evidence[]) {
  const promise = evidence.filter((e) => e.kind === "wage_promise");
  const unpaid = evidence.filter((e) => e.kind === "unpaid");
  const ids = [...promise, ...unpaid].map((e) => e.id);
  const speech = ids.length
    ? `기록에서 임금 약속 ${promise.length}개와 미지급 대화 ${unpaid.length}개를 찾았어요.`
    : "기록에서 뚜렷한 증거를 찾지 못했어요. 파일을 더 올려 주세요.";
  return { ids, speech };
}

/** 검색 결과 증거를 기존 카드와 맞춘다: 같은 원문·같은 줄이면 같은 증거. */
export function mergeFound(existing: Evidence[], found: Evidence[]) {
  const ids: string[] = [];
  const added: Evidence[] = [];
  for (const f of found) {
    const same = existing.find(
      (e) => e.sourceId === f.sourceId && ((f.line && e.line === f.line) || (f.quote && e.quote === f.quote)),
    );
    if (same) ids.push(same.id);
    else {
      added.push(f);
      ids.push(f.id);
    }
  }
  return { ids: [...new Set(ids)], added };
}

/* ---------- 진정서 ---------- */

export function draftLocally(
  c: CaseInfo,
  evidence: Evidence[],
  complainant: ComplaintDraft["complainant"],
): ComplaintDraft {
  const calc = calculateWage(c, evidence);
  const sorted = [...evidence].sort(byDate);
  const promise = sorted.find((e) => e.kind === "wage_promise");
  const unpaid = sorted.filter((e) => e.kind === "unpaid");
  const body = [
    `진정인은 ${c.startDate ?? "(확인 필요)"}부터 ${c.endDate ?? "(확인 필요)"}까지 피진정인이 운영하는 ${c.workplace ?? "(확인 필요)"}에서 주 ${c.weeklyHours ?? "(확인 필요)"}시간 근무하였습니다.`,
    promise
      ? `채용 당시 피진정인은 ${promise.date ?? ""} 카카오톡 메시지("${promise.quote}")로 시급 ${won(c.hourlyWage ?? 0)}을 약속하였습니다.`
      : `약속한 시급은 ${won(c.hourlyWage ?? 0)}입니다.`,
    `근무 기간의 임금은 ${calc.items.map((i) => `${i.label} ${won(i.amount)}`).join(", ")}으로 합계 ${won(calc.totalDue)}이나, 진정인이 지급받은 금액은 ${won(calc.paid)}입니다.`,
    unpaid.length
      ? `진정인이 지급을 요청하였으나 피진정인은 ${unpaid.map((e) => `${e.date ?? ""} "${e.quote}"`).join(", ")}라며 지급을 미루었습니다.`
      : "",
    `이에 미지급 임금 ${won(calc.unpaid)}을 지급받을 수 있도록 조치하여 주시기 바랍니다.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    title: "임금체불 진정서",
    complainant,
    respondent: { name: c.employer ?? "", workplace: c.workplace ?? "", address: "" },
    purpose: `피진정인은 진정인에게 미지급 임금 ${won(calc.unpaid)}을 지급하라.`,
    body,
    evidenceList: sorted.map((e, i) => `${i + 1}. ${e.date ?? ""} ${e.sourceName} (${e.summary})`),
    calculation: calc,
    legalBasis: [], // 조문 원문은 서버(/api/complaint)에서만 붙는다
    nextSteps: [
      "고용노동부 민원마당(minwon.moel.go.kr) 또는 관할 지방고용노동청에 진정서를 제출해요.",
      "근로감독관 조사에 대비해 카톡·입금 내역 원본을 지우지 말고 보관해요.",
      "궁금한 점은 고용노동부 고객상담센터(국번 없이 1350)에 물어볼 수 있어요.",
    ],
    disclaimer:
      "이 문서는 Dueprint 상담 도우미가 입력 내용을 바탕으로 만든 초안이며 법률 자문이 아닙니다. 제출 전 내용을 확인하고, 필요하면 노동청(국번 없이 1350) 또는 대한법률구조공단(132)에 상담하세요.",
  };
}
