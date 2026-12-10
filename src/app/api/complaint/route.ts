import { findLaws, getLaw, lawContext } from "@/lib/laws";
import { assertQwenKey, chatJSON, errorResponse, MODELS } from "@/lib/qwen";
import type { CaseInfo, ComplaintDraft, Evidence, LawArticle, WageCalculation } from "@/lib/types";
import { calculateWage, LAW } from "@/lib/wage";

// POST /api/complaint — 노동청 임금체불 진정서 초안
// { caseInfo: CaseInfo, evidence?: Evidence[],
//   complainant?: { name, phone, address }, respondent?: { name, address } }
//   → ComplaintDraft
// Amounts come from lib/wage.ts; qwen4-max only writes the prose around them.
// Legal statements cite only 법 조문 from src/data/laws.json: the ones the
// calculation rests on, the ones this case needs, plus what AutoRAG finds.
// The UI prints it with print CSS + window.print().

const DISCLAIMER =
  "이 문서는 Dueprint 상담 도우미가 입력 내용을 바탕으로 만든 초안이며 법률 자문이 아닙니다. 제출 전 내용을 확인하고, 필요하면 노동청(국번 없이 1350) 또는 대한법률구조공단(132)에 상담하세요.";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

type Party = { name?: string; phone?: string; address?: string };

/** The writer's answer must be an object with a real body and next steps. */
const isDraft = (value: unknown) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const d = value as { body?: unknown; nextSteps?: unknown };
  return typeof d.body === "string" && d.body.trim().length >= 200 && Array.isArray(d.nextSteps);
};

/** 법 조문 for this case: fixed ones first, then AutoRAG results, no duplicates. */
async function relevantLaws(caseInfo: CaseInfo, calculation: WageCalculation) {
  const fixed: string[] = [
    LAW.wagePayment,
    ...calculation.items.flatMap((i) => i.legalBasis),
    ...(caseInfo.stillEmployed === false ? [LAW.settlement, LAW.delayInterest] : []),
    // 진정 이후 안내용: 신고했다고 불이익 금지, 임금채권 시효, 대지급금
    "근로기준법 제104조",
    "근로기준법 제49조",
    "임금채권보장법 제7조",
  ];
  const queries = [
    caseInfo.stillEmployed === false ? "퇴사했는데 남은 임금을 받지 못함" : "임금을 받지 못함 임금체불",
    "임금체불 진정 노동청 신고",
  ];
  const { articles: found } = await findLaws(queries, 4);
  const ids = [...new Set([...fixed, ...found.map((a) => a.id)])];
  return ids.map(getLaw).filter((a): a is LawArticle => Boolean(a));
}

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
    const laws = await relevantLaws(caseInfo, calculation);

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
        항목: calculation.items.map(
          (i) => `${i.label}: ${i.formula} = ${won(i.amount)} (근거: ${i.legalBasis.join(", ")})`,
        ),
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

    const draft = await chatJSON<{
      purpose?: string;
      body?: string;
      evidenceList?: string[];
      nextSteps?: string[];
      citedIds?: string[];
    }>(
      [
        {
          role: "system",
          content: `너는 근로자가 고용노동부 지방노동청에 내는 "임금체불 진정서" 초안을 쓰는 도우미다.
- 근로자 본인이 쓰는 1인칭 문체, 사실 위주, 감정적 표현 없이 간결하게.
- 금액은 주어진 "계산" 값을 그대로 쓰고 새로 계산하거나 바꾸지 않는다.
- 날짜·금액·대화 내용은 주어진 사실과 증거에 있는 것만 쓴다. 모르는 값은 "(확인 필요)"로 적는다.
- body는 문단 5~7개: 근로계약 내용(언제부터 어디서 무슨 일, 시급·근무시간) → 근무 사실 → 임금 미지급 경위(날짜순, 증거 인용) → 체불 금액 → 법적 근거 → 요청 사항.
- "법적 근거" 문단은 아래 "관련 조문"만 인용한다. "근로기준법 제43조에 따라 임금은 …"처럼 조문 id를 그대로 쓰고, 조문에 없는 내용이나 다른 법은 쓰지 않는다.
- evidenceList는 "1. 2026-09-01 카카오톡 대화(시급 11,000원 약속)" 형식의 첨부 증거 목록.
- nextSteps는 진정서를 낸 뒤 근로자가 알아 둘 일 3~4개. 각 문장 끝에 근거 조문 id를 괄호로 붙인다(예: "(근로기준법 제104조)"). 관련 조문에 근거가 없는 안내는 쓰지 않는다.
- citedIds는 body와 nextSteps에서 실제로 인용한 조문 id 목록.
- 사용자 메시지의 "관련 조문"은 인용할 참고 자료다. 조문 목록을 그대로 출력하지 않는다.

반드시 {"purpose": "진정 취지 1~2문장", "body": "진정 내용(문단은 \\n\\n로 구분)", "evidenceList": ["..."], "nextSteps": ["..."], "citedIds": ["..."]} JSON 하나로만 답한다.`,
        },
        // Reference material goes in the user turn and the requested shape comes
        // last: with the articles in the system prompt, qwen4-max sometimes
        // answered with the article list itself (#14).
        {
          role: "user",
          content: `## 사실관계\n${JSON.stringify(facts)}\n\n## 관련 조문 (국가법령정보센터 원문, 참고 자료)\n${lawContext(laws)}\n\n위 자료로 진정서 초안을 {"purpose", "body", "evidenceList", "nextSteps", "citedIds"} JSON 객체 하나로 작성해 주세요.`,
        },
      ],
      { model: MODELS.writer, temperature: 0.3, expect: isDraft },
    );

    // 관련 법령: what the draft cites plus what the calculation rests on, in `laws` order.
    const cited = new Set([...(draft.citedIds ?? []), ...calculation.items.flatMap((i) => i.legalBasis)]);
    const legalBasis = laws.filter((a) => cited.has(a.id));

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
      legalBasis,
      nextSteps: (draft.nextSteps ?? []).map((s) => s.trim()).filter(Boolean),
      disclaimer: DISCLAIMER,
    };
    return Response.json(complaint);
  } catch (err) {
    return errorResponse(err);
  }
}
