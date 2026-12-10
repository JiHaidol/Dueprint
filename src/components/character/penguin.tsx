"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { CHARACTER_NAME } from "@/lib/character";

/**
 * 상담 도우미 듀.
 *
 * Three layers on one canvas: the base pose, an eyes-closed patch and an
 * open-beak patch, cut from the other drawings and aligned to the base
 * (public/character/*.webp), so only the eyes and beak change.
 *
 * Lip sync: real speech is a continuous sound, so opening the beak only while
 * the volume is high leaves it open or shut for long stretches. Instead the
 * volume gates a syllable-rate flap (~5 per second, louder = wider/longer),
 * and the beak stays shut in pauses.
 * Without an analyser (browser speechSynthesis) it flaps while `speaking`.
 * Animation runs in requestAnimationFrame on refs, so React does not re-render.
 */
type Props = {
  analyser?: AnalyserNode | null;
  speaking?: boolean;
  caption?: string;
  className?: string;
  /** 말풍선 위치 */
  bubble?: "top" | "none";
};

const VOICE_ON = 0.012; // smoothed RMS above this counts as speech
const HOLD_MS = 140; // keep flapping briefly across tiny gaps between syllables

export function Penguin({ analyser, speaking = false, caption, className, bubble = "top" }: Props) {
  const talkRef = useRef<HTMLDivElement>(null);
  const blinkRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Lip sync
  useEffect(() => {
    const talk = talkRef.current;
    const body = bodyRef.current;
    if (!talk || !body) return;
    const render = (open: boolean, level = 0) => {
      talk.style.opacity = open ? "1" : "0";
      // 말할 때 몸이 살짝 들썩
      body.style.transform = `scale(${1 + (open ? Math.min(level * 0.6, 0.025) : 0)})`;
    };

    if (!analyser && !speaking) {
      render(false);
      return;
    }

    let raf = 0;
    let open = false;
    let nextFlip = 0;
    let level = 0;
    let lastVoiced = -Infinity;
    const buf = analyser ? new Float32Array(analyser.fftSize) : null;

    const tick = (t: number) => {
      let voiced = true;
      if (analyser && buf) {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        level = level * 0.6 + Math.sqrt(sum / buf.length) * 0.4;
        if (level > VOICE_ON) lastVoiced = t;
        voiced = t - lastVoiced < HOLD_MS;
      } else {
        level = 0.03;
      }

      if (!voiced) {
        open = false;
        nextFlip = t;
      } else if (t >= nextFlip) {
        open = !open;
        const loud = Math.min(level / 0.08, 1);
        nextFlip = t + (open ? 80 + loud * 70 : 55) + Math.random() * 60;
      }
      render(open, level);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      render(false);
    };
  }, [analyser, speaking]);

  // Blink every 2.5–5.5 s, sometimes twice.
  useEffect(() => {
    const el = blinkRef.current;
    if (!el) return;
    const timers: number[] = [];
    const blinkOnce = (at: number) => {
      timers.push(window.setTimeout(() => (el.style.opacity = "1"), at));
      timers.push(window.setTimeout(() => (el.style.opacity = "0"), at + 130));
    };
    const loop = () => {
      blinkOnce(0);
      if (Math.random() < 0.2) blinkOnce(260);
      timers.push(window.setTimeout(loop, 2500 + Math.random() * 3000));
    };
    timers.push(window.setTimeout(loop, 1500));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className={cn("relative flex flex-col items-center", className)}>
      {bubble === "top" && caption && (
        <div
          aria-live="polite"
          className="glass relative z-10 mb-1 w-max max-w-[min(340px,80vw)] rounded-[22px] px-5 py-3.5 text-[15px] leading-relaxed font-medium text-[var(--ink)]"
        >
          {caption}
          <span
            className="absolute -bottom-[7px] left-1/2 size-3.5 -translate-x-1/2 rotate-45 border-r border-b border-white bg-white/80"
            aria-hidden
          />
        </div>
      )}

      <div
        role="img"
        aria-label={`상담 도우미 ${CHARACTER_NAME}`}
        className="relative aspect-square w-full"
        style={{ animation: "penguin-bob 3.2s ease-in-out infinite", transformOrigin: "50% 90%" }}
      >
        {/* 발밑 그림자 */}
        <div
          aria-hidden
          className="absolute bottom-[5%] left-1/2 h-[7%] w-[52%] -translate-x-1/2 rounded-[50%] bg-indigo-900/15 blur-md"
        />
        <div ref={bodyRef} className="absolute inset-0 origin-bottom transition-transform duration-75">
          <Image src="/character/base.webp" alt="" fill unoptimized preload />
          <div ref={blinkRef} className="absolute inset-0 opacity-0">
            <Image src="/character/blink.webp" alt="" fill unoptimized loading="eager" />
          </div>
          <div ref={talkRef} className="absolute inset-0 opacity-0">
            <Image src="/character/talk.webp" alt="" fill unoptimized loading="eager" />
          </div>
        </div>
      </div>
    </div>
  );
}
