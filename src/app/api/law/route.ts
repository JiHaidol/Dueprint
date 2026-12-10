import { CHARACTER_NAME } from "@/lib/character";
import { findLaws, lawContext, LEGAL_DISCLAIMER } from "@/lib/laws";
import { assertQwenKey, chatJSON, errorResponse, QwenError } from "@/lib/qwen";
import type { CaseInfo } from "@/lib/types";

// POST /api/law — 관련 법 찾기
// { question: string, caseInfo?: CaseInfo, limit?: number }
//   → { engine, answer, speech, citedIds, articles, disclaimer, warnings }
// AutoRAG Agent finds the 법 조문 (src/data/laws.json) for the question, then
// qwen3.8-flash explains them in plain Korean, citing only those articles.

export async function POST(req: Request) {
  try {
    assertQwenKey();
    const body = (await req.json()) as { question?: string; caseInfo?: CaseInfo; limit?: number };
    const question = body.question?.trim();
    if (!question) throw new QwenError("question is required", 400);
    const limit = Math.min(Math.max(body.limit ?? 5, 1), 8);

    const { engine, articles, warnings } = await findLaws([question], limit);

    const result = await chatJSON<{ answer?: string; speech?: string; citedIds?: string[] }>([
      {
        role: "system",
        content: `너는 임금체불 상담 서비스 "Dueprint"의 상담 도우미 "${CHARACTER_NAME}"다. 노무사·변호사가 아니며 법률 자문을 하지 않는다.
사용자의 질문에 아래 "관련 조문"만 근거로 쉬운 말로 답한다.
- 조문에 없는 내용은 말하지 않는다. 조문으로 답할 수 없으면 그렇다고 말하고 고용노동부 상담(1350)을 안내한다.
- answer: 3~5문장. 근거가 되는 문장 끝에 (근로기준법 제36조)처럼 조문 id를 괄호로 붙인다.
- speech: 캐릭터가 소리 내어 읽을 1~2문장, 60자 안팎, 조문 번호는 한 개까지만.
- citedIds: 실제로 근거로 쓴 조문 id 목록 (아래 대괄호 안 이름에서 괄호 앞부분, 예: "근로기준법 제36조").
상담에서 파악한 상황: ${JSON.stringify(body.caseInfo ?? {})}

관련 조문:
${lawContext(articles)}

반드시 {"answer": "...", "speech": "...", "citedIds": ["..."]} JSON 하나로만 답한다.`,
      },
      { role: "user", content: question },
    ]);

    const known = new Set(articles.map((a) => a.id));
    const citedIds = (result.citedIds ?? []).filter((id) => known.has(id));
    const cited = new Set(citedIds);
    return Response.json({
      engine,
      answer: result.answer?.trim() ?? "",
      speech: result.speech?.trim() ?? "",
      citedIds,
      // Cited articles first, then the rest by search score.
      articles: [...articles].sort((a, b) => Number(cited.has(b.id)) - Number(cited.has(a.id))),
      disclaimer: LEGAL_DISCLAIMER,
      warnings,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
