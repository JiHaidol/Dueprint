"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_PRESET } from "@/lib/voices";
import { useSpeaker } from "./use-speaker";

const PRESET_KEY = "dueprint:voice";

/**
 * 상담 도우미의 귀와 입.
 * - say(text): /api/tts(Qwen) → 실패하면 브라우저 speechSynthesis
 * - startListening / stopListening: 마이크 녹음 → 16kHz WAV → /api/asr(Qwen)
 *   → 실패하면 브라우저 Web Speech API 로 다시 듣는다.
 * 한 번 실패한 엔진은 그 세션 동안 대체 엔진을 계속 쓴다(시연 중 지연 방지).
 */
export function useVoice() {
  const speaker = useSpeaker();
  const [listening, setListening] = useState(false);
  const [ttsEngine, setTtsEngine] = useState<"qwen" | "browser">("qwen");
  const [asrEngine, setAsrEngine] = useState<"qwen" | "browser">("qwen");
  const recRef = useRef<{ recorder: MediaRecorder; chunks: Blob[]; stream: MediaStream } | null>(null);
  const resolveRef = useRef<((text: string) => void) | null>(null);
  const sttRef = useRef<{ stop(): void } | null>(null);
  const [preset, setPresetState] = useState(DEFAULT_PRESET);

  useEffect(() => {
    const saved = localStorage.getItem(PRESET_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved voice once
    if (saved) setPresetState(saved);
  }, []);

  const setPreset = useCallback((id: string) => {
    setPresetState(id);
    localStorage.setItem(PRESET_KEY, id);
  }, []);

  const { play, speakWithBrowser } = speaker;

  const say = useCallback(
    async (text: string) => {
      if (ttsEngine === "qwen") {
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, preset }),
          });
          if (!res.ok) throw new Error((await res.json()).error);
          await play(await res.blob());
          return;
        } catch (e) {
          console.warn("[voice] Qwen TTS 실패, 브라우저 음성으로 대체:", e);
          setTtsEngine("browser");
        }
      }
      await speakWithBrowser(text);
    },
    [ttsEngine, preset, play, speakWithBrowser],
  );

  /** 듣기 시작. 반환된 Promise 는 stopListening() 후 인식된 문장으로 풀린다. */
  const startListening = useCallback(async (): Promise<string> => {
    speaker.stop();
    setListening(true);

    if (asrEngine === "browser") {
      return listenWithBrowser((h) => (sttRef.current = h)).finally(() => setListening(false));
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recRef.current = { recorder, chunks, stream };
    recorder.start();

    return new Promise<string>((resolve) => {
      resolveRef.current = resolve;
    });
  }, [asrEngine, speaker]);

  const stopListening = useCallback(async () => {
    if (sttRef.current) {
      sttRef.current.stop();
      sttRef.current = null;
      return;
    }
    const rec = recRef.current;
    const resolve = resolveRef.current;
    recRef.current = null;
    resolveRef.current = null;
    if (!rec || !resolve) return setListening(false);

    await new Promise<void>((r) => {
      rec.recorder.onstop = () => r();
      rec.recorder.stop();
    });
    rec.stream.getTracks().forEach((t) => t.stop());
    setListening(false);

    try {
      // /api/asr 는 multipart "audio". 브라우저 녹음(webm)을 16kHz WAV 로 바꿔 보낸다 (Qwen ASR 가 확실히 읽는 형식).
      const wav = await toWav(new Blob(rec.chunks, { type: rec.recorder.mimeType }));
      const form = new FormData();
      form.append("audio", wav, "turn.wav");
      const res = await fetch("/api/asr", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      resolve(String(data.text ?? "").trim());
    } catch (e) {
      console.warn("[voice] Qwen ASR 실패, 다음부터 브라우저 인식 사용:", e);
      setAsrEngine("browser");
      resolve("");
    }
  }, []);

  return {
    ...speaker,
    say,
    listening,
    startListening,
    stopListening,
    ttsEngine,
    asrEngine,
    preset,
    setPreset,
  };
}

/* ---------- helpers ---------- */

type BrowserRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  onerror: () => void;
  start(): void;
  stop(): void;
};

function listenWithBrowser(onHandle: (h: { stop(): void }) => void): Promise<string> {
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserRecognition;
    webkitSpeechRecognition?: new () => BrowserRecognition;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return Promise.resolve("");
  return new Promise((resolve) => {
    const r = new Ctor();
    r.lang = "ko-KR";
    r.interimResults = false;
    r.continuous = true;
    let text = "";
    r.onresult = (e) => {
      text = Array.from(e.results)
        .map((res) => res[0].transcript)
        .join(" ");
    };
    r.onend = () => resolve(text.trim());
    r.onerror = () => resolve(text.trim());
    onHandle({ stop: () => r.stop() });
    r.start();
  });
}

/** 녹음 Blob(webm/ogg) → 16kHz mono 16-bit WAV */
async function toWav(blob: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();

  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const pcm = (await offline.startRendering()).getChannelData(0);

  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + pcm.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buf], { type: "audio/wav" });
}
