import type { CaseInfo, Evidence, WageCalculation, WageLineItem } from "@/lib/types";

// 받을 돈 계산. Pure and deterministic (no model) so the numbers on screen,
// in the character's briefing and in the 진정서 always match.
// Safe to import from client components too.
//
// Rules (고용노동부 기준, simplified for a demo — always shown with a disclaimer):
// - 기본급 = 근무시간 × 시급. If the promised wage is below the 최저임금, the 최저임금 applies.
// - 주휴수당: 1주 소정근로 15시간 이상이면 (1주 근무시간 ÷ 40 × 8, 최대 8시간) × 시급, per full week.
// - 연장근로 가산(5인 이상 사업장): 주 40시간 초과분 × 시급 × 0.5.
// Not computed (noted instead): 야간·휴일 가산, 퇴직금, 지연이자.

/** 2026년 최저임금 (시간급) */
export const MINIMUM_WAGE_2026 = 10_320;

const DAY_MS = 24 * 60 * 60 * 1000;
const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
const hrs = (n: number) => `${Math.round(n * 10) / 10}시간`;

function daysBetween(start: string, end: string) {
  const diff = Date.parse(end) - Date.parse(start);
  return Number.isFinite(diff) && diff >= 0 ? Math.floor(diff / DAY_MS) + 1 : 0;
}

const idsOf = (evidence: Evidence[], ...kinds: Evidence["kind"][]) =>
  evidence.filter((e) => kinds.includes(e.kind)).map((e) => e.id);

export function calculateWage(caseInfo: CaseInfo, evidence: Evidence[] = []): WageCalculation {
  const notes: string[] = [];
  const items: WageLineItem[] = [];

  const promised = caseInfo.hourlyWage ?? 0;
  const wage = Math.max(promised, MINIMUM_WAGE_2026);
  if (promised > 0 && promised < MINIMUM_WAGE_2026) {
    notes.push(
      `약속한 시급 ${won(promised)}이 2026년 최저임금 ${won(MINIMUM_WAGE_2026)}보다 낮아 최저임금으로 계산했어요.`,
    );
  }
  if (!promised) notes.push("약속한 시급을 몰라 2026년 최저임금으로 계산했어요.");

  const days =
    caseInfo.startDate && caseInfo.endDate ? daysBetween(caseInfo.startDate, caseInfo.endDate) : 0;
  const weeks = days / 7;
  const fullWeeks = Math.floor(days / 7);
  const weeklyHours = caseInfo.weeklyHours ?? 0;

  // Prefer hours written in work records when they cover more than the estimate.
  const recordedHours = evidence
    .filter((e) => e.kind === "work_record" && e.hours)
    .reduce((sum, e) => sum + (e.hours ?? 0), 0);
  const estimatedHours = weeklyHours * weeks;
  const totalHours = Math.max(recordedHours, estimatedHours);
  if (!totalHours) notes.push("근무 기간이나 주당 근무시간을 몰라 기본급을 계산하지 못했어요.");

  items.push({
    label: "기본급",
    formula:
      recordedHours > estimatedHours
        ? `근무기록 합계 ${hrs(totalHours)} × ${won(wage)}`
        : `주 ${hrs(weeklyHours)} × ${Math.round(weeks * 10) / 10}주 × ${won(wage)}`,
    amount: Math.round(totalHours * wage),
    evidenceIds: idsOf(evidence, "wage_promise", "work_record"),
  });

  if (weeklyHours >= 15 && fullWeeks > 0) {
    const paidHoursPerWeek = (Math.min(weeklyHours, 40) / 40) * 8;
    items.push({
      label: "주휴수당",
      formula: `(주 ${hrs(Math.min(weeklyHours, 40))} ÷ 40 × 8시간) × ${won(wage)} × ${fullWeeks}주`,
      amount: Math.round(paidHoursPerWeek * wage * fullWeeks),
      evidenceIds: idsOf(evidence, "work_record"),
    });
  } else if (weeklyHours > 0 && weeklyHours < 15) {
    notes.push("1주 근무시간이 15시간 미만이면 주휴수당이 없어요.");
  }

  if (weeklyHours > 40) {
    if (caseInfo.fivePlusEmployees) {
      const overtime = (weeklyHours - 40) * weeks;
      items.push({
        label: "연장근로 가산수당",
        formula: `주 40시간 초과 ${hrs(overtime)} × ${won(wage)} × 0.5`,
        amount: Math.round(overtime * wage * 0.5),
        evidenceIds: idsOf(evidence, "work_record"),
      });
    } else {
      notes.push("상시 근로자 5인 미만 사업장은 연장근로 가산수당(50%)이 적용되지 않아요.");
    }
  }

  if (days >= 365 && weeklyHours >= 15) {
    notes.push("1년 이상 주 15시간 이상 일했다면 퇴직금도 받을 수 있어요(이 계산에는 포함하지 않았어요).");
  }
  notes.push("야간(22시~06시)·휴일 근로 가산수당과 지연이자는 계산에 포함하지 않았어요.");

  const totalDue = items.reduce((sum, i) => sum + i.amount, 0);
  const paidFromEvidence = evidence
    .filter((e) => e.kind === "payment" && e.amount)
    .reduce((sum, e) => sum + (e.amount ?? 0), 0);
  const paid = caseInfo.paidAmount ?? paidFromEvidence;

  return { items, totalDue, paid, unpaid: Math.max(0, totalDue - paid), notes };
}
