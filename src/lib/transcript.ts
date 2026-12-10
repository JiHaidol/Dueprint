import { CHARACTER_NAME } from "@/lib/character";

// Safety net after ASR: fixes only mis-hearings we actually observed, and only
// in forms that cannot be ordinary words here (e.g. "뒤로 가기" is left alone).

const END = String.raw`(?=[\s,.!?~]|$)`;

const FIXES: [RegExp, string][] = [
  // "듀야" → "듀아" (seen without the context message)
  [new RegExp(`${CHARACTER_NAME}아${END}`, "g"), `${CHARACTER_NAME}야`],
  // "주휴수당" → "주요 수당" / "주유수당" (seen without super hotwords)
  [/주[요유]\s?수당/g, "주휴수당"],
];

export function fixTranscript(text: string) {
  return FIXES.reduce((t, [pattern, replacement]) => t.replace(pattern, replacement), text);
}
