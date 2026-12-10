"use client";

import { ArrowRight, Play, Square } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Disclaimer } from "@/components/app-header";
import { CalcFlow } from "@/components/calc-flow";
import { useCase } from "@/components/case-provider";
import { Penguin } from "@/components/character/penguin";
import { useVoice } from "@/components/character/use-voice";
import { EvidenceCard, OriginalDialog, formatDate } from "@/components/evidence-card";
import { LawList } from "@/components/law-list";
import { byDate, won } from "@/lib/fallback";
import { citedLawIds, LAWS_SOURCE } from "@/lib/law-data";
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

  // 계산에 쓴 조문 (항목별) + 안내 문구가 인용한 조문
  const usedBy: Record<string, string[]> = {};
  for (const item of pay.items) {
    // "기본급 (2026년)" → "기본급": 여러 해에 걸쳐도 꼬리표는 한 번만
    const label = item.label.replace(/\s*\(\d{4}년\)$/, "");
    for (const id of item.legalBasis) {
      const labels = (usedBy[id] ??= []);
      if (!labels.includes(label)) labels.push(label);
    }
  }
  const calcLaws = Object.keys(usedBy);
  const noteLaws = [...new Set(pay.notes.flatMap(citedLawIds))].filter((id) => !usedBy[id]);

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
    <div className="grid lg:h-[calc(100dvh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
      {/* 왼쪽: 금액 + 근거 */}
      <div className="min-h-0 overflow-y-auto px-4 sm:px-6">
        <div className="mx-auto w-full max-w-2xl py-10">
          {/* 금액 */}
          <section>
            <p className="text-xs text-muted-foreground">
              {ci.workplace || "근무지"} · {formatDate(ci.startDate)} – {formatDate(ci.endDate)}
            </p>
            <h1 className="mt-3 text-sm font-medium text-secondary-foreground">받아야 할 돈</h1>
            <p className="mt-1 text-[40px] leading-tight font-bold tracking-[-0.03em] text-foreground tabular-nums">
              {won(pay.unpaid)}
            </p>

            <dl className="mt-8 divide-y divide-border border-y border-border text-sm">
              {pay.items.map((i) => (
                <div key={i.label} className="flex items-baseline gap-4 py-3.5">
                  <dt className="w-24 shrink-0 font-medium text-foreground">{i.label}</dt>
                  <dd className="min-w-0 flex-1 text-[13px] text-muted-foreground">{i.formula}</dd>
                  <dd className="text-foreground tabular-nums">{won(i.amount)}</dd>
                </div>
              ))}
              <div className="flex items-baseline gap-4 py-3.5">
                <dt className="w-24 shrink-0 font-medium text-foreground">받은 금액</dt>
                <dd className="min-w-0 flex-1 text-[13px] text-muted-foreground">입금 확인분</dd>
                <dd className="text-foreground tabular-nums">− {won(paid)}</dd>
              </div>
              <div className="flex items-baseline gap-4 py-3.5">
                <dt className="w-24 shrink-0 font-semibold text-foreground">합계</dt>
                <dd className="min-w-0 flex-1 text-[13px] text-muted-foreground">
                  {won(pay.totalDue)} − {won(paid)}
                </dd>
                <dd className="font-semibold text-primary tabular-nums">{won(pay.unpaid)}</dd>
              </div>
            </dl>

            {pay.notes.length > 0 && (
              <ul className="mt-4 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                {pay.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </section>

          {/* 계산 흐름 */}
          <section className="mt-14">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold text-foreground">이렇게 계산했어요</h2>
              <span className="text-xs text-muted-foreground">법 조문을 누르면 원문이 펼쳐져요</span>
            </div>
            <CalcFlow pay={pay} evidence={evidence} activeId={activeId} />
          </section>

          {/* 적용된 법 조문 */}
          <section className="mt-14">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2 className="text-[15px] font-semibold text-foreground">근거가 된 법 조문</h2>
              <span className="text-right text-xs text-muted-foreground">{LAWS_SOURCE}에서 가져온 원문 그대로예요</span>
            </div>
            <LawList ids={calcLaws} usedBy={usedBy} />
            {noteLaws.length > 0 && (
              <>
                <h3 className="mt-6 mb-2 text-[13px] font-medium text-secondary-foreground">함께 알아 두면 좋은 조문</h3>
                <LawList ids={noteLaws} />
              </>
            )}
          </section>

          {/* 타임라인 */}
          <section className="mt-14">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold text-foreground">증거 타임라인</h2>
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
                        "absolute top-4 -left-[25px] size-2 rounded-full ring-4 ring-background transition",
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
      </div>

      {/* 오른쪽: 듀 브리핑 */}
      <aside className="flex min-h-0 flex-col border-t border-border bg-card lg:border-t-0 lg:border-l">
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-5 py-8">
          <Penguin
            className="w-[min(170px,24dvh)]"
            analyser={voice.analyser}
            speaking={voice.speaking}
            caption={caption ?? "제가 결과를 설명해 드릴까요?"}
          />
          <button
            type="button"
            onClick={brief}
            className={cn(
              "mt-4 flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-[13px] font-medium transition-colors",
              briefing
                ? "border border-border bg-card text-foreground hover:bg-secondary"
                : "bg-accent text-accent-foreground hover:bg-accent/70",
            )}
          >
            {briefing ? <Square className="size-3.5" /> : <Play className="size-3.5" />}
            {briefing ? "그만 듣기" : `${CHARACTER_NAME} 설명 듣기`}
          </button>
          <Disclaimer className="mt-auto pt-8 text-center" />
        </div>

        {/* 하단 고정 CTA */}
        <div className="border-t border-border p-4">
          <Link
            href="/complaint"
            className="group flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary/90"
          >
            진정서 초안 만들기 <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </aside>

      <OriginalDialog ev={opened} source={opened ? sourceOf(opened) : undefined} onClose={() => setOpened(null)} />
    </div>
  );
}
