"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Plays the counselor's voice and exposes an AnalyserNode for lip sync.
 *
 * - play(src): Qwen TTS audio (URL or Blob). Mouth follows the real volume.
 * - speakWithBrowser(text): fallback when Korean TTS is unavailable.
 *   speechSynthesis can't be analysed, so the character flaps its beak
 *   while `speaking` is true.
 *
 * The AudioContext is created on the first call, which must come from a
 * user gesture (click, key press) or the browser will keep it suspended.
 */
export function useSpeaker() {
  const ctxRef = useRef<AudioContext | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const cleanup = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  const stop = useCallback(() => {
    cleanup();
    setSpeaking(false);
  }, [cleanup]);

  const play = useCallback(
    async (src: string | Blob) => {
      cleanup();
      const ctx = (ctxRef.current ??= new AudioContext());
      if (ctx.state === "suspended") await ctx.resume();

      const url = typeof src === "string" ? src : URL.createObjectURL(src);
      if (typeof src !== "string") urlRef.current = url;

      const audio = new Audio(url);
      audioRef.current = audio;

      const node = ctx.createAnalyser();
      node.fftSize = 1024;
      node.smoothingTimeConstant = 0.6;
      ctx.createMediaElementSource(audio).connect(node);
      node.connect(ctx.destination);
      setAnalyser(node);

      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error("오디오를 재생할 수 없어요."));
        setSpeaking(true);
        audio.play().catch(reject);
      }).finally(() => {
        if (audioRef.current === audio) {
          setSpeaking(false);
          setAnalyser(null);
        }
      });
    },
    [cleanup],
  );

  const speakWithBrowser = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        cleanup();
        setAnalyser(null);
        const synth = window.speechSynthesis;
        if (!synth) return resolve();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "ko-KR";
        u.rate = 1.05;
        const voice = synth.getVoices().find((v) => v.lang.startsWith("ko"));
        if (voice) u.voice = voice;
        u.onstart = () => setSpeaking(true);
        u.onend = u.onerror = () => {
          setSpeaking(false);
          resolve();
        };
        synth.speak(u);
      }),
    [cleanup],
  );

  useEffect(
    () => () => {
      cleanup();
      ctxRef.current?.close();
    },
    [cleanup],
  );

  return { analyser, speaking, play, speakWithBrowser, stop };
}
