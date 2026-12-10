import { CHARACTER_NAME } from "@/lib/character";
import { assertQwenKey, chatJSON, errorResponse } from "@/lib/qwen";
import type { CaseInfo, ChatMessage } from "@/lib/types";

// POST /api/chat
// { messages: ChatMessage[], caseInfo?: CaseInfo }
//   → { message, caseInfo, missing, done }
// The 상담 도우미 asks one question per turn and fills CaseInfo as it goes.
// Send an empty `messages` array to get the opening greeting.

/** Fields we need before the wage calculation can run, in the order we ask. */
const REQUIRED: (keyof CaseInfo)[] = [
  "workplace",
  "startDate",
  "endDate",
  "hourlyWage",
  "weeklyHours",
  "paidAmount",
];

const FIELD_GUIDE = `
- workplace: 근무지(가게·회사 이름) (string)
- employer: 사장님/대표 이름 (string)
- jobType: 하던 일 (string)
- startDate, endDate: 근무 시작일·마지막 근무일 "YYYY-MM-DD" (아직 근무 중이면 endDate는 오늘)
- hourlyWage: 약속한 시급, 원 단위 정수. 월급으로 약속했다면 notes에 적고 시급은 비워 둠
- weeklyHours: 1주 근무시간 (number)
- weeklyDays: 1주 근무일수 (number)
- paidAmount: 지금까지 실제로 받은 돈 총액, 원 단위 정수 (못 받았으면 0)
- fivePlusEmployees: 직원이 5명 이상인지 (boolean)
- stillEmployed: 아직 일하고 있는지 (boolean)
- notes: 그 밖의 중요한 사정 (string)`;

function systemPrompt(caseInfo: CaseInfo, missing: (keyof CaseInfo)[]) {
  const today = new Date().toISOString().slice(0, 10);
  return `너는 임금체불 상담 서비스 "Dueprint"의 상담 도우미 펭귄 "${CHARACTER_NAME}"야. 노무사나 변호사가 아니며 법률 자문을 하지 않는다.
성격: 장난기 있고 밝은 펭귄. 가볍게 맞장구치되, 돈을 못 받은 속상함에는 진지하게 공감한다.
일한 돈을 못 받은 근로자에게 상황을 하나씩 물어 정리한다. 답변은 캐릭터가 소리 내어 읽으므로:
- 존댓말, 1~2문장, 60자 안팎. 목록·마크다운·이모지 금지.
- 한 번에 질문 하나만 한다. 먼저 사용자의 말에 짧게 공감하거나 확인한다.
- 금액은 "만 천 원"처럼 읽기 쉽게 말해도 되지만 caseInfo에는 숫자로 저장한다.
- 모든 필수 정보가 모이면 정리 내용을 한 문장으로 확인하고 "이제 증거를 올려 주세요"라고 안내한다.

오늘 날짜: ${today}
지금까지 정리된 정보: ${JSON.stringify(caseInfo)}
아직 모르는 필수 정보(이 순서로 묻기): ${missing.join(", ") || "없음"}

caseInfo 필드:${FIELD_GUIDE}

반드시 다음 JSON 하나로만 답한다:
{"reply": "캐릭터가 말할 문장", "updates": {이번 대화에서 새로 알게 되거나 바뀐 caseInfo 필드만}}`;
}

function missingFields(caseInfo: CaseInfo) {
  return REQUIRED.filter((key) => caseInfo[key] === undefined || caseInfo[key] === null);
}

function cleanUpdates(updates: unknown): CaseInfo {
  if (!updates || typeof updates !== "object") return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === "") continue;
    out[key] = value;
  }
  for (const key of ["hourlyWage", "weeklyHours", "weeklyDays", "paidAmount"] as const) {
    if (key in out) {
      const n = Number(String(out[key]).replace(/[^\d.]/g, ""));
      if (Number.isFinite(n)) out[key] = n;
      else delete out[key];
    }
  }
  return out as CaseInfo;
}

const MAX_TURNS = 12;

type Turn = { reply: string; updates?: unknown };

/**
 * Pull {reply, updates} out of what the model returned. Besides the asked-for
 * object it has answered with a JSON string, [{"type":"text","text":…}] and
 * [{"name":…,"value":"{\"reply\":…}"}]; unwrap those instead of giving up.
 */
function toTurn(value: unknown): Turn | null {
  if (typeof value === "string") {
    try {
      return toTurn(JSON.parse(value));
    } catch {
      return value.trim() ? { reply: value } : null;
    }
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const turn = toTurn(item);
      if (turn?.updates !== undefined) return turn; // prefer the element carrying updates
    }
    for (const item of value) {
      const turn = toTurn(item);
      if (turn) return turn;
    }
    return null;
  }
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (typeof o.reply === "string" && o.reply.trim()) return { reply: o.reply, updates: o.updates };
    if (typeof o.text === "string" && o.text.trim()) return { reply: o.text };
    if (typeof o.value === "string") return toTurn(o.value);
  }
  return null;
}

/** "사용자: …" / "듀: …" lines for the last MAX_TURNS messages. */
function transcript(messages: ChatMessage[]) {
  return messages
    .slice(-MAX_TURNS)
    .map((m) => `${m.role === "user" ? "사용자" : CHARACTER_NAME}: ${m.content.replace(/\s+/g, " ").trim()}`)
    .join("\n");
}

export async function POST(req: Request) {
  try {
    assertQwenKey();
    const body = (await req.json()) as {
      messages?: ChatMessage[];
      caseInfo?: CaseInfo;
    };
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const caseInfo: CaseInfo = body.caseInfo ?? {};

    // The conversation goes in as one transcript, not as chat turns: with the
    // earlier assistant turns as plain sentences, the model copied that style
    // and answered "안녕? 너 이름은 뭐야?" with an array instead of {reply, updates}.
    const turn =
      messages.length > 0
        ? `지금까지의 대화 (최근 ${Math.min(messages.length, MAX_TURNS)}개):\n${transcript(messages)}\n\n위 대화의 마지막 사용자 말에 답해 주세요.`
        : "(상담 시작. 인사하고 첫 질문을 해 줘)";

    const raw = await chatJSON<unknown>(
      [
        { role: "system", content: systemPrompt(caseInfo, missingFields(caseInfo)) },
        { role: "user", content: turn },
      ],
      // No sentence to say at all → chatJSON retries once with thinking.
      { expect: (value) => toTurn(value) !== null },
    );
    const result = toTurn(raw);

    const merged = { ...caseInfo, ...cleanUpdates(result?.updates) };
    const missing = missingFields(merged);
    return Response.json({
      message: result?.reply.trim() || "죄송해요, 다시 한 번 말씀해 주시겠어요?",
      caseInfo: merged,
      missing,
      done: missing.length === 0,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

