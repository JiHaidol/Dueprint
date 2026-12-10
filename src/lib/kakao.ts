// Parser for KakaoTalk "대화 내보내기" .txt files (PC, Android and iOS formats).
// Every message keeps its 1-based line number in the original file so evidence
// can cite and jump back to it.

export type KakaoMessage = {
  line: number;
  date?: string; // YYYY-MM-DD
  time?: string; // HH:mm (24h)
  speaker?: string;
  text: string;
};

// PC:      --------------- 2026년 11월 3일 월요일 ---------------
// Android: 2026년 11월 3일 월요일   (date header line)
const DATE_HEADER = /^-*\s*(\d{4})년 (\d{1,2})월 (\d{1,2})일 \S+요일\s*-*$/;
// PC:      [사장님] [오후 3:12] 메시지
const PC_MESSAGE = /^\[(.+?)\] \[(오전|오후) (\d{1,2}):(\d{2})\] (.*)$/;
// Android: 2026년 11월 3일 오후 3:12, 사장님 : 메시지
// iOS:     2026. 11. 3. 오후 3:12, 사장님 : 메시지
const MOBILE_MESSAGE =
  /^(\d{4})(?:년|\.) ?(\d{1,2})(?:월|\.) ?(\d{1,2})(?:일|\.)? (오전|오후) (\d{1,2}):(\d{2}),? (.+?) : (.*)$/;

const pad = (n: string | number) => String(n).padStart(2, "0");
const toDate = (y: string, m: string, d: string) => `${y}-${pad(m)}-${pad(d)}`;
function to24h(ampm: string, h: string, m: string) {
  let hour = Number(h) % 12;
  if (ampm === "오후") hour += 12;
  return `${pad(hour)}:${m}`;
}

export function isKakaoExport(text: string) {
  return text
    .split(/\r?\n/, 60)
    .some((l) => PC_MESSAGE.test(l) || MOBILE_MESSAGE.test(l));
}

export function parseKakao(text: string): KakaoMessage[] {
  const out: KakaoMessage[] = [];
  let currentDate: string | undefined;

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const l = raw.trim();
    if (!l) return;

    const header = l.match(DATE_HEADER);
    if (header) {
      currentDate = toDate(header[1], header[2], header[3]);
      return;
    }
    const pc = l.match(PC_MESSAGE);
    if (pc) {
      out.push({ line, date: currentDate, time: to24h(pc[2], pc[3], pc[4]), speaker: pc[1], text: pc[5] });
      return;
    }
    const mobile = l.match(MOBILE_MESSAGE);
    if (mobile) {
      currentDate = toDate(mobile[1], mobile[2], mobile[3]);
      out.push({ line, date: currentDate, time: to24h(mobile[4], mobile[5], mobile[6]), speaker: mobile[7], text: mobile[8] });
      return;
    }
    // Continuation of a multi-line message, or file header ("… 님과 카카오톡 대화", "저장한 날짜 : …").
    const prev = out[out.length - 1];
    if (prev) prev.text += `\n${l}`;
  });

  return out;
}

/** Compact, line-numbered form for prompts: `L12 [2026-11-03 15:12] 사장님: 텍스트` */
export function formatForPrompt(messages: KakaoMessage[]) {
  return messages
    .map((m) => {
      const when = [m.date, m.time].filter(Boolean).join(" ");
      return `L${m.line} [${when}] ${m.speaker ?? ""}: ${m.text.replace(/\n/g, " / ")}`;
    })
    .join("\n");
}

/** Line-numbered plain text, for sources that are not KakaoTalk exports. */
export function numberLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((l, i) => (l.trim() ? `L${i + 1} ${l}` : ""))
    .filter(Boolean)
    .join("\n");
}

/** Date and text per line, so evidence cites the parsed message, not a model copy. */
export function lineFacts(messages: KakaoMessage[]) {
  return new Map(messages.map((m) => [m.line, { date: m.date, text: m.text }]));
}
