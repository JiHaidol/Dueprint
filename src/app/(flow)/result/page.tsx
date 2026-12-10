"use client";

import { ArrowRight, Play, Square } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Disclaimer } from "@/components/app-header";
import { useCase } from "@/components/case-provider";
import { Penguin } from "@/components/character/penguin";
import { useVoice } from "@/components/character/use-voice";
import { EvidenceCard, OriginalDialog, formatDate } from "@/components/evidence-card";
import { byDate, won } from "@/lib/fallback";
import { calculateWage } from "@/lib/wage";
import type { Evidence } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CHARACTER_NAME } from "@/lib/character";

type Line = { text: string; evidenceId?: string };

export default function ResultPage() {
  const { ready: loaded, caseInfo: ci, sources, evidence, foundIds } = useCase();
  const voice = useVoice();
  const [opened, setOpened] = useState<Evidence | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [caption, setCaption] = useState<string>();
  const [briefing, setBriefing] = useState(false);
  const cancelRef = useRef(false);

  const ready = !!(ci.hourlyWage && ci.weeklyHours && ci.startDate && ci.endDate);
  const sourceOf = (e: Evidence) => sources.find((s) => s.id === e.sourceId);
  if (!loaded) return null;
  if (!ready) {
    return (
      <div className="m-auto flex max-w-sm flex-col items-center gap-4 text-center">
        <Penguin className="w-56" caption="계산하려면 근무 기간과 시급이 필요해요." />
        <Link href="/consult" className="rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-brand">
          상담으로 돌아가기
        </Link>
      </div>
    );
  }

  // 금액은 이하경 님 lib/wage.ts (진정서·서버와 같은 계산)
  const pay = calculateWage(ci, evidence);
  const timeline = [...evidence].sort(byDate);
  const paid = pay.paid;

  const promise = timeline.find((e) => e.kind === "wage_promise");
  const unpaid = timeline.filter((e) => e.kind === "unpaid");
  const payment = timeline.find((e) => e.kind === "payment");
  const script: Line[] = [
    { text: `정리해 보니 받으셔야 할 돈은 ${won(pay.unpaid)}이에요.` },
    promise && {
      text: `${formatDate(promise.date)} 대화에서 시급 ${won(ci.hourlyWage ?? 0)}을 약속받은 기록이 있어요.`,
      evidenceId: promise.id,
    },
    ...pay.items.map((i) => ({ text: `${i.label}는 ${won(i.amount)}이에요.`, evidenceId: i.evidenceIds[0] })),
    { text: `모두 합치면 ${won(pay.totalDue)}이에요.` },
    paid > 0 && { text: `그중 ${won(paid)}만 입금됐어요.`, evidenceId: payment?.id },
    unpaid[0] && {
      text: `지급을 미루거나 거부한 대화도 ${unpaid.length}개 있어요.`,
      evidenceId: unpaid[unpaid.length - 1].id,
    },
    { text: "이 내용으로 노동청 진정서 초안을 만들어 드릴게요." },
  ].filter(Boolean) as Line[];

  async function brief() {
    if (briefing) {
      cancelRef.current = true;
      voice.stop();
      return;
    }
    cancelRef.current = false;
    setBriefing(true);
    for (const line of script) {
      if (cancelRef.current) break;
      setCaption(line.text);
      setActiveId(line.evidenceId ?? null);
      if (line.evidenceId) {
        document.getElementById(`tl-${line.evidenceId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      await voice.say(line.text);
    }
    setActiveId(null);
    setBriefing(false);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-5">
        {/* 금액 */}
        <section className="relative overflow-hidden rounded-[28px] bg-[linear-gradient(140deg,#1d1a6b,#3a2fb5_60%,#6d5cf6)] text-white shadow-[0_30px_60px_-24px_rgb(40_35_160/0.6)]">
          <div aria-hidden className="absolute -top-20 -right-16 size-72 rounded-full bg-violet-400/40 blur-3xl" />
          <div aria-hidden className="absolute -bottom-24 left-10 size-64 rounded-full bg-indigo-300/20 blur-3xl" />
          <div className="relative flex flex-col gap-2 p-7 sm:p-9">
            <p className="text-sm text-white/70">
              {ci.workplace || "근무지"} · {formatDate(ci.startDate)} – {formatDate(ci.endDate)}
            </p>
            <h1 className="text-sm font-bold text-violet-200">받아야 할 돈</h1>
            <p className="text-[52px] leading-none font-black tracking-[-0.03em] tabular-nums sm:text-[64px]">
              {won(pay.unpaid)}
            </p>
          </div>
          <div className="relative mx-3 mb-3 overflow-hidden rounded-2xl bg-white/95 text-sm text-[var(--ink)] sm:mx-4 sm:mb-4">
            <table className="w-full">
              <tbody>
                {pay.items.map((i) => (
                  <tr key={i.label} className="border-b border-border/70">
                    <th className="w-28 px-5 py-3.5 text-left font-bold whitespace-nowrap">{i.label}</th>
                    <td className="px-2 py-3.5 text-muted-foreground">{i.formula}</td>
                    <td className="px-5 py-3.5 text-right font-medium tabular-nums">{won(i.amount)}</td>
                  </tr>
                ))}
                <tr className="border-b border-border/70">
                  <th className="px-5 py-3.5 text-left font-bold whitespace-nowrap">받은 금액</th>
                  <td className="px-2 py-3.5 text-muted-foreground">입금 확인분</td>
                  <td className="px-5 py-3.5 text-right font-medium text-rose-500 tabular-nums">− {won(paid)}</td>
                </tr>
                <tr className="bg-secondary/60">
                  <th className="px-5 py-3.5 text-left font-bold">합계</th>
                  <td className="px-2 py-3.5 text-muted-foreground">
                    {won(pay.totalDue)} − {won(paid)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-base font-black text-primary tabular-nums">{won(pay.unpaid)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {pay.notes.length > 0 && (
            <ul className="relative mx-5 mb-5 list-disc space-y-1 pl-4 text-xs text-white/75 sm:mx-6">
              {pay.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </section>

        {/* 타임라인 */}
        <section className="glass rounded-[28px] p-5 sm:p-6">
          <div className="mb-5 flex items-baseline justify-between">
            <h2 className="text-lg font-black tracking-tight text-[var(--ink)]">증거 타임라인</h2>
            <span className="text-xs text-muted-foreground">카드를 누르면 원본을 볼 수 있어요</span>
          </div>
          {timeline.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-primary/20 p-8 text-center text-sm text-muted-foreground">
              올린 증거가 없어요.{" "}
              <Link href="/consult" className="font-medium text-primary underline-offset-2 hover:underline">
                증거 올리기
              </Link>
            </p>
          ) : (
            <ol className="relative ml-2 flex flex-col gap-4 border-l-2 border-dashed border-primary/20 pl-6">
              {timeline.map((ev) => (
                <li key={ev.id} id={`tl-${ev.id}`} className="relative">
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-5 -left-[33px] size-4 rounded-full border-[3px] border-white shadow",
                      ev.id === activeId ? "bg-brand scale-125" : ev.kind === "unpaid" ? "bg-rose-400" : "bg-primary/40",
                    )}
                  />
                  <EvidenceCard ev={ev} source={sourceOf(ev)} found={foundIds.includes(ev.id)} active={ev.id === activeId} onOpen={() => setOpened(ev)} />
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* 듀 브리핑 */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="glass overflow-hidden rounded-[28px] p-5">
          <div className="relative">
            <div aria-hidden className="absolute inset-x-6 top-16 aspect-square rounded-full bg-[radial-gradient(circle,#ffffff_0%,#e6e4ff_50%,transparent_72%)]" />
            <Penguin
              className="relative"
              analyser={voice.analyser}
              speaking={voice.speaking}
              caption={caption ?? "제가 결과를 설명해 드릴까요?"}
            />
          </div>
          <button
            type="button"
            onClick={brief}
            className={cn(
              "mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition",
              briefing ? "border border-primary/30 bg-white text-primary" : "bg-[var(--ink)] text-white hover:bg-primary",
            )}
          >
            {briefing ? <Square className="size-4" /> : <Play className="size-4" />}
            {briefing ? "그만 듣기" : `${CHARACTER_NAME} 설명 듣기`}
          </button>
        </div>
        <Link
          href="/complaint"
          className="group flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand text-base font-bold text-white shadow-brand transition hover:-translate-y-0.5"
        >
          진정서 초안 만들기 <ArrowRight className="size-5 transition group-hover:translate-x-0.5" />
        </Link>
        <Disclaimer />
      </aside>

      <OriginalDialog ev={opened} source={opened ? sourceOf(opened) : undefined} onClose={() => setOpened(null)} />
    </div>
  );
}
