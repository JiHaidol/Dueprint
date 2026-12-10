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
        <Penguin className="w-44" caption="계산하려면 근무 기간과 시급이 필요해요." />
        <Link href="/consult" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white">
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
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 print:p-0 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-4">
        {/* 금액 */}
        <section className="rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-1 px-6 pt-6 pb-5">
            <p className="text-xs text-muted-foreground">
              {ci.workplace || "근무지"} · {formatDate(ci.startDate)} – {formatDate(ci.endDate)}
            </p>
            <h1 className="mt-2 text-sm font-medium text-secondary-foreground">받아야 할 돈</h1>
            <p className="text-[36px] leading-tight font-bold tracking-[-0.03em] text-foreground tabular-nums">
              {won(pay.unpaid)}
            </p>
          </div>
          <table className="w-full border-t border-border text-[13px]">
            <tbody className="divide-y divide-border">
              {pay.items.map((i) => (
                <tr key={i.label}>
                  <th className="w-28 py-3 pl-6 text-left font-medium whitespace-nowrap text-foreground">{i.label}</th>
                  <td className="px-2 py-3 text-muted-foreground">{i.formula}</td>
                  <td className="py-3 pr-6 text-right text-foreground tabular-nums">{won(i.amount)}</td>
                </tr>
              ))}
              <tr>
                <th className="py-3 pl-6 text-left font-medium whitespace-nowrap text-foreground">받은 금액</th>
                <td className="px-2 py-3 text-muted-foreground">입금 확인분</td>
                <td className="py-3 pr-6 text-right text-foreground tabular-nums">− {won(paid)}</td>
              </tr>
              <tr className="bg-secondary/60">
                <th className="py-3 pl-6 text-left font-semibold text-foreground">합계</th>
                <td className="px-2 py-3 text-muted-foreground">
                  {won(pay.totalDue)} − {won(paid)}
                </td>
                <td className="py-3 pr-6 text-right text-sm font-semibold text-primary tabular-nums">{won(pay.unpaid)}</td>
              </tr>
            </tbody>
          </table>
          {pay.notes.length > 0 && (
            <ul className="list-disc space-y-0.5 border-t border-border py-4 pr-6 pl-10 text-xs leading-relaxed text-muted-foreground">
              {pay.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </section>

        {/* 타임라인 */}
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-foreground">증거 타임라인</h2>
            <span className="text-xs text-muted-foreground">카드를 누르면 원본을 볼 수 있어요</span>
          </div>
          {timeline.length === 0 ? (
            <p className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
              올린 증거가 없어요.{" "}
              <Link href="/consult" className="font-medium text-primary underline-offset-2 hover:underline">
                증거 올리기
              </Link>
            </p>
          ) : (
            <ol className="relative ml-1.5 flex flex-col gap-3 border-l border-border pl-5">
              {timeline.map((ev) => (
                <li key={ev.id} id={`tl-${ev.id}`} className="relative">
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-4 -left-[25px] size-2 rounded-full ring-4 ring-card transition",
                      ev.id === activeId ? "scale-150 bg-primary" : ev.kind === "unpaid" ? "bg-destructive" : "bg-muted-foreground/40",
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
      <aside className="flex flex-col gap-3 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="relative">
            <Penguin
              className="relative mx-auto max-w-[160px]"
              analyser={voice.analyser}
              speaking={voice.speaking}
              caption={caption ?? "제가 결과를 설명해 드릴까요?"}
            />
          </div>
          <button
            type="button"
            onClick={brief}
            className={cn(
              "mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium transition-colors",
              briefing ? "border border-border bg-card text-foreground hover:bg-secondary" : "bg-secondary text-foreground hover:bg-secondary/70",
            )}
          >
            {briefing ? <Square className="size-3.5" /> : <Play className="size-3.5" />}
            {briefing ? "그만 듣기" : `${CHARACTER_NAME} 설명 듣기`}
          </button>
        </div>
        <Link
          href="/complaint"
          className="group flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary/90"
        >
          진정서 초안 만들기 <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Disclaimer />
      </aside>

      <OriginalDialog ev={opened} source={opened ? sourceOf(opened) : undefined} onClose={() => setOpened(null)} />
    </div>
  );
}
