import type { CaseInfo, Evidence, WageCalculation, WageLineItem } from "@/lib/types";

// 받을 돈 계산. Pure and deterministic (no model) so the numbers on screen,
// in the character's briefing and in the 진정서 always match.
// Safe to import from client components too.
//
// Every line carries `legalBasis`: ids of the 법 조문 in src/data/laws.json it
// rests on (look them up with getLaw() on the server, or show the id as is).
//
// Rules (simplified for a demo — always shown with a disclaimer):
// - 기본급 = 근무시간 × 시급, per calendar year. A promised wage below that
//   year's 최저임금 is replaced by the 최저임금 (최저임금법 제6조).
// - 주휴수당: 1주 소정근로 15시간 이상이면 (1주 근무시간 ÷ 40 × 8, 최대 8시간) × 시급,
//   per full week (근로기준법 제55조, 시행령 제30조; 15시간 미만은 제18조로 제외).
// - 연장근로 가산(5인 이상 사업장): 주 40시간 초과분 × 시급 × 0.5 (제56조, 제50조, 제11조).
// Not computed (noted instead): 야간·휴일 가산, 퇴직금, 지연이자.

/** 연도별 최저임금 (시간급), 최저임금위원회 결정현황 — src/data/laws.json "최저임금 결정현황" */
export const MINIMUM_WAGE: Record<number, number> = {
  2025: 10_030,
  2026: 10_320,
  2027: 10_700,
};

const KNOWN_YEARS = Object.keys(MINIMUM_WAGE).map(Number).sort();
export function minimumWageFor(year: number) {
  const y = Math.min(Math.max(year, KNOWN_YEARS[0]), KNOWN_YEARS[KNOWN_YEARS.length - 1]);
  return MINIMUM_WAGE[y];
}

/** 법 조문 ids used below (all present in src/data/laws.json). */
export const LAW = {
  wagePayment: "근로기준법 제43조",
  minimumWage: "최저임금법 제6조",
  minimumWageTable: "최저임금 결정현황",
  weeklyHoliday: "근로기준법 제55조",
  weeklyHolidayDecree: "근로기준법 시행령 제30조",
  partTime: "근로기준법 제18조",
  workingHours: "근로기준법 제50조",
  overtime: "근로기준법 제56조",
  scope: "근로기준법 제11조",
  severance: "근로자퇴직급여 보장법 제8조",
  severanceScope: "근로자퇴직급여 보장법 제4조",
  settlement: "근로기준법 제36조",
  delayInterest: "근로기준법 제37조",
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
const hrs = (n: number) => `${Math.round(n * 10) / 10}시간`;
const round1 = (n: number) => Math.round(n * 10) / 10;

type YearSegment = { year: number; days: number; fullWeeks: number };

/** Split [start, end] (inclusive) into calendar-year segments. */
function splitByYear(start: string, end: string): YearSegment[] {
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return [];
  const segments: YearSegment[] = [];
  for (let y = new Date(s).getUTCFullYear(); y <= new Date(e).getUTCFullYear(); y++) {
    const from = Math.max(s, Date.UTC(y, 0, 1));
    const to = Math.min(e, Date.UTC(y, 11, 31));
    const days = Math.floor((to - from) / DAY_MS) + 1;
    segments.push({ year: y, days, fullWeeks: Math.floor(days / 7) });
  }
  // Weeks spanning New Year are lost per segment; give them to the last year.
  const totalWeeks = Math.floor(segments.reduce((sum, g) => sum + g.days, 0) / 7);
  const counted = segments.reduce((sum, g) => sum + g.fullWeeks, 0);
  if (segments.length) segments[segments.length - 1].fullWeeks += totalWeeks - counted;
  return segments;
}

const idsOf = (evidence: Evidence[], ...kinds: Evidence["kind"][]) =>
  evidence.filter((e) => kinds.includes(e.kind)).map((e) => e.id);

export function calculateWage(caseInfo: CaseInfo, evidence: Evidence[] = []): WageCalculation {
  const notes: string[] = [];
  const items: WageLineItem[] = [];

  const promised = caseInfo.hourlyWage ?? 0;
  const weeklyHours = caseInfo.weeklyHours ?? 0;
  const segments =
    caseInfo.startDate && caseInfo.endDate ? splitByYear(caseInfo.startDate, caseInfo.endDate) : [];
  const totalDays = segments.reduce((sum, g) => sum + g.days, 0);
  const multiYear = segments.length > 1;

  if (!promised) notes.push("약속한 시급을 몰라 그해 최저임금으로 계산했어요 (최저임금법 제6조).");
  if (!segments.length || !weeklyHours) {
    notes.push("근무 기간이나 주당 근무시간을 몰라 기본급을 계산하지 못했어요.");
  }

  // Hours written in work records win when they cover more than the estimate;
  // they are spread over the years in proportion to the days worked.
  const recordedHours = evidence
    .filter((e) => e.kind === "work_record" && e.hours)
    .reduce((sum, e) => sum + (e.hours ?? 0), 0);
  const useRecords = recordedHours > (weeklyHours * totalDays) / 7;

  for (const seg of segments) {
    const minimum = minimumWageFor(seg.year);
    const wage = Math.max(promised, minimum);
    const label = (name: string) => (multiYear ? `${name} (${seg.year}년)` : name);
    const belowMinimum = promised > 0 && promised < minimum;
    if (belowMinimum) {
      notes.push(
        `${seg.year}년 최저임금은 ${won(minimum)}이에요. 약속한 시급 ${won(promised)}이 더 낮아 최저임금으로 계산했어요 (최저임금법 제6조).`,
      );
    }
    const wageBasis = [LAW.wagePayment, ...(belowMinimum || !promised ? [LAW.minimumWage, LAW.minimumWageTable] : [])];

    const weeks = seg.days / 7;
    const hours = useRecords ? (recordedHours * seg.days) / totalDays : weeklyHours * weeks;
    items.push({
      label: label("기본급"),
      formula: useRecords
        ? `근무기록 ${hrs(hours)} × ${won(wage)}`
        : `주 ${hrs(weeklyHours)} × ${round1(weeks)}주 × ${won(wage)}`,
      amount: Math.round(hours * wage),
      evidenceIds: idsOf(evidence, "wage_promise", "work_record"),
      legalBasis: wageBasis,
    });

    if (weeklyHours >= 15 && seg.fullWeeks > 0) {
      const paidHoursPerWeek = (Math.min(weeklyHours, 40) / 40) * 8;
      items.push({
        label: label("주휴수당"),
        formula: `(주 ${hrs(Math.min(weeklyHours, 40))} ÷ 40 × 8시간) × ${won(wage)} × ${seg.fullWeeks}주`,
        amount: Math.round(paidHoursPerWeek * wage * seg.fullWeeks),
        evidenceIds: idsOf(evidence, "work_record"),
        legalBasis: [LAW.weeklyHoliday, LAW.weeklyHolidayDecree],
      });
    }

    if (weeklyHours > 40 && caseInfo.fivePlusEmployees) {
      const overtime = (weeklyHours - 40) * weeks;
      items.push({
        label: label("연장근로 가산수당"),
        formula: `주 40시간 초과 ${hrs(overtime)} × ${won(wage)} × 0.5`,
        amount: Math.round(overtime * wage * 0.5),
        evidenceIds: idsOf(evidence, "work_record"),
        legalBasis: [LAW.overtime, LAW.workingHours, LAW.scope],
      });
    }
  }

  if (weeklyHours > 0 && weeklyHours < 15) {
    notes.push("1주 근무시간이 15시간 미만이면 주휴일 규정이 적용되지 않아 주휴수당이 없어요 (근로기준법 제18조).");
  } else if (weeklyHours >= 15) {
    notes.push("주휴수당은 그 주의 소정근로일을 개근한 주에만 생겨요. 결근한 주가 있으면 줄어들 수 있어요 (근로기준법 시행령 제30조).");
  }
  if (weeklyHours > 40 && !caseInfo.fivePlusEmployees) {
    notes.push("상시 근로자 5인 미만 사업장은 근로기준법 일부만 적용돼 연장근로 가산수당은 넣지 않았어요 (근로기준법 제11조).");
  }
  if (totalDays >= 365 && weeklyHours >= 15) {
    notes.push(
      "1년 이상, 주 15시간 이상 일했다면 퇴직금(계속근로 1년에 30일분 이상의 평균임금)도 받을 수 있어요. 이 계산에는 넣지 않았어요 (근로자퇴직급여 보장법 제4조, 제8조).",
    );
  }
  if (caseInfo.stillEmployed === false) {
    notes.push(
      "퇴직하면 14일 안에 남은 임금을 모두 받아야 하고, 늦어지면 지연이자도 청구할 수 있어요. 지연이자는 이 계산에 넣지 않았어요 (근로기준법 제36조, 제37조).",
    );
  }
  notes.push("야간(22시~06시)·휴일 근로 가산수당은 계산에 포함하지 않았어요 (근로기준법 제56조).");

  const totalDue = items.reduce((sum, i) => sum + i.amount, 0);
  const paidFromEvidence = evidence
    .filter((e) => e.kind === "payment" && e.amount)
    .reduce((sum, e) => sum + (e.amount ?? 0), 0);
  const paid = caseInfo.paidAmount ?? paidFromEvidence;

  return { items, totalDue, paid, unpaid: Math.max(0, totalDue - paid), notes };
}
