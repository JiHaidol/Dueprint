import { CHARACTER_NAME } from "@/lib/character";

// 듀 목소리 프리셋. 한국어를 읽을 수 있는 Qwen 음성만 사용
// (어린이·장난기 전용 음성은 한국어 합성이 안 돼서 음 높이·속도·지시문으로 톤을 만든다)
export type VoicePreset = {
  id: string;
  label: string;
  hint: string;
  voice: string;
  pitch: number;
  rate: number;
  instruction?: string;
};

const PLAYFUL = "장난기 많고 통통 튀는 귀여운 만화 캐릭터처럼, 밝고 신나게, 살짝 개구쟁이 같은 말투로 말해 줘.";

export const VOICE_PRESETS: VoicePreset[] = [
  { id: "playful", label: `개구쟁이 ${CHARACTER_NAME}`, hint: "높고 통통 튀는 톤 (기본)", voice: "longanlingxin_v3.1", pitch: 1.22, rate: 1.1, instruction: PLAYFUL },
  { id: "bright", label: `발랄한 ${CHARACTER_NAME}`, hint: "밝고 경쾌한 톤", voice: "longanfengyue_v3.1", pitch: 1.15, rate: 1.08, instruction: PLAYFUL },
  { id: "calm", label: `차분한 ${CHARACTER_NAME}`, hint: "또박또박 설명하는 톤", voice: "longanhuan_v3.1", pitch: 1.05, rate: 1.0 },
  { id: "boy", label: `소년 ${CHARACTER_NAME}`, hint: "장난스러운 남자 목소리", voice: "qwen-audio-3.1-tts-flash-haneul_ko", pitch: 1.2, rate: 1.08, instruction: PLAYFUL },
];

export const DEFAULT_PRESET = "playful";

export const presetById = (id?: string) =>
  VOICE_PRESETS.find((p) => p.id === id) ?? VOICE_PRESETS[0];
