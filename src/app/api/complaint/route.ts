import { assertQwenKey, chatJSON, errorResponse, MODELS } from "@/lib/qwen";
import type { CaseInfo, ComplaintDraft, Evidence } from "@/lib/types";
import { calculateWage } from "@/lib/wage";

// POST /api/complaint — 노동청 임금체불 진정서 초안
// { caseInfo: CaseInfo, evidence?: Evidence[],
//   complainant?: { name, phone, address }, respondent?: { name, address } }
//   → ComplaintDraft
// Amounts come from lib/wage.ts; qwen4-max only writes the prose around them.
// The UI prints it with print CSS + window.print().

const DISCLAIMER =
  "이 문서는 받을돈 상담 도우미가 입력 내용을 바탕으로 만든 초안이며 법률 자문이 아닙니다. 제출 전 내용을 확인하고, 필요하면 노동청(국번 없이 1350) 또는 대한법률구조공단(132)에 상담하세요.";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

type Party = { name?: string; phone?: string; address?: string };

export async function POST(req: Request) {
  try {
    assertQwenKey();
    const body = (await req.json()) as {
      caseInfo?: CaseInfo;
      evidence?: Evidence[];
      complainant?: Party;
      respondent?: Party;
    };
    const caseInfo = body.caseInfo ?? {};
    const evidence = (body.evidence ?? []).slice().sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
    const calculation = calculateWage(caseInfo, evidence);

    const facts = {
      사업장: caseInfo.workplace,
      사업주: caseInfo.employer ?? body.respondent?.name,
      업무: caseInfo.jobType,
      근무기간: `${caseInfo.startDate ?? "?"} ~ ${caseInfo.endDate ?? "?"}`,
      약속한시급: caseInfo.hourlyWage,
      주당근무시간: caseInfo.weeklyHours,
      재직중: caseInfo.stillEmployed,
      기타사정: caseInfo.notes,
      계산: {
        항목: calculation.items.map((i) => `${i.label}: ${i.formula} = ${won(i.amount)}`),
        받아야할돈: won(calculation.totalDue),
        받은돈: won(calculation.paid),
        못받은돈: won(calculation.unpaid),
      },
      증거: evidence.map((e) => ({
        날짜: e.date,
        종류: e.kind,
        내용: e.summary,
        원문: e.quote,
        파일: e.sourceName,
      })),
    };

    const draft = await chatJSON<{ purpose?: string; body?: string; evidenceList?: string[] }>(
      [
        {
          role: "system",
          content: `너는 근로자가 고용노동부 지방노동청에 내는 "임금체불 진정서" 초안을 쓰는 도우미다.
- 근로자 본인이 쓰는 1인칭 문체, 사실 위주, 감정적 표현 없이 간결하게.
- 금액은 주어진 "계산" 값을 그대로 쓰고 새로 계산하거나 바꾸지 않는다.
- 날짜·금액·대화 내용은 주어진 사실과 증거에 있는 것만 쓴다. 모르는 값은 "(확인 필요)"로 적는다.
- body는 문단 4~6개: 근로계약 내용(언제부터 어디서 무슨 일, 시급·근무시간) → 근무 사실 → 임금 미지급 경위(날짜순, 증거 인용) → 체불 금액 → 요청 사항.
- evidenceList는 "1. 2026-09-01 카카오톡 대화(시급 11,000원 약속)" 형식의 첨부 증거 목록.
반드시 {"purpose": "진정 취지 1~2문장", "body": "진정 내용(문단은 \\n\\n로 구분)", "evidenceList": ["..."]} JSON 하나로만 답한다.`,
        },
        { role: "user", content: JSON.stringify(facts) },
      ],
      { model: MODELS.writer, temperature: 0.3 },
    );

    const complaint: ComplaintDraft = {
      title: "임금체불 진정서",
      complainant: {
        name: body.complainant?.name ?? "",
        phone: body.complainant?.phone ?? "",
        address: body.complainant?.address ?? "",
      },
      respondent: {
        name: caseInfo.employer ?? body.respondent?.name ?? "",
        workplace: caseInfo.workplace ?? "",
        address: body.respondent?.address ?? "",
      },
      purpose:
        draft.purpose?.trim() ||
        `피진정인은 진정인에게 미지급 임금 ${won(calculation.unpaid)}을 지급하라.`,
      body: draft.body?.trim() ?? "",
      evidenceList:
        draft.evidenceList?.length
          ? draft.evidenceList
          : evidence.map((e, i) => `${i + 1}. ${e.date ?? ""} ${e.sourceName} (${e.summary})`.replace(/\s+/g, " ")),
      calculation,
      disclaimer: DISCLAIMER,
    };
    return Response.json(complaint);
  } catch (err) {
    return errorResponse(err);
  }
}
