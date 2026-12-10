"use client";

import { ChevronDown } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { KIND_META } from "@/components/evidence-card";
import { won } from "@/lib/fallback";
import { getLaw } from "@/lib/law-data";
import { lawAnchor, openLaw } from "@/components/law-list";
import type { Evidence, EvidenceKind, WageCalculation } from "@/lib/types";
import { cn } from "@/lib/utils";

// 계산 흐름도: 찾은 증거 → 계산 항목(+근거 조문) → 받을 돈.
// Edges are drawn in an SVG over the columns from the nodes' measured positions,
// so they follow the layout; on narrow screens the columns stack instead.

const KIND_ORDER: EvidenceKind[] = ["wage_promise", "work_record", "payment", "unpaid", "other"];

type Edge = { from: string; to: string };
type Path = Edge & { d: string };

export function CalcFlow({
  pay,
  evidence,
  activeId,
  className,
}: {
  pay: WageCalculation;
  evidence: Evidence[];
  /** Evidence the briefing is talking about: its node and edges light up. */
  activeId?: string | null;
  className?: string;
}) {
  const kinds = KIND_ORDER.map((kind) => ({ kind, items: evidence.filter((e) => e.kind === kind) })).filter(
    (k) => k.items.length > 0,
  );
  const kindOf = new Map(evidence.map((e) => [e.id, e.kind]));
  const activeKind = activeId ? kindOf.get(activeId) : undefined;

  const edges: Edge[] = [];
  pay.items.forEach((item, i) => {
    for (const k of new Set(item.evidenceIds.map((id) => kindOf.get(id)))) {
      if (k) edges.push({ from: `k-${k}`, to: `i-${i}` });
    }
    edges.push({ from: `i-${i}`, to: "total" });
  });
  if (pay.paid > 0) {
    if (kinds.some((k) => k.kind === "payment")) edges.push({ from: "k-payment", to: "paid" });
    edges.push({ from: "paid", to: "total" });
  }
  if (kinds.some((k) => k.kind === "unpaid")) edges.push({ from: "k-unpaid", to: "total" });

  // An edge lights up when it leaves the active kind, or leaves a node that kind feeds.
  const fed = new Set(edges.filter((e) => e.from === `k-${activeKind}`).map((e) => e.to));
  const lit = (e: Edge) => !!activeKind && (e.from === `k-${activeKind}` || fed.has(e.from));

  const boxRef = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<Path[]>([]);
  const edgeKey = JSON.stringify(edges);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const draw = () => {
      const origin = box.getBoundingClientRect();
      const rect = (id: string) => box.querySelector(`[data-node="${id}"]`)?.getBoundingClientRect();
      const next: Path[] = [];
      for (const e of JSON.parse(edgeKey) as Edge[]) {
        const a = rect(e.from);
        const b = rect(e.to);
        // Only side by side: when the columns stack, the chevrons stand in for edges.
        if (!a || !b || b.left <= a.right) continue;
        const x1 = a.right - origin.left;
        const y1 = a.top + a.height / 2 - origin.top;
        const x2 = b.left - origin.left;
        const y2 = b.top + b.height / 2 - origin.top;
        const dx = (x2 - x1) / 2;
        next.push({ ...e, d: `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}` });
      }
      setPaths(next);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(box);
    return () => ro.disconnect();
  }, [edgeKey]);

  const share = pay.totalDue > 0 ? Math.min(1, pay.paid / pay.totalDue) : 0;

  return (
    <div ref={boxRef} className={cn("relative grid gap-3 sm:grid-cols-[1fr_1.25fr_1fr] sm:gap-8 sm:pt-6", className)}>
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {paths.map((p) => (
          <path
            key={`${p.from}>${p.to}`}
            d={p.d}
            fill="none"
            strokeWidth={lit(p) ? 2 : 1.25}
            style={{
              stroke: lit(p) ? "var(--primary)" : "color-mix(in oklch, var(--muted-foreground) 35%, transparent)",
              transition: "stroke 0.2s",
            }}
          />
        ))}
      </svg>

      {/* 1. 찾은 증거 */}
      <Column title="찾은 증거">
        {kinds.length === 0 ? (
          <p className="rounded-lg border border-dashed border-input px-3 py-2.5 text-xs text-muted-foreground">
            올린 증거가 없어요. 상담 내용만으로 계산했어요.
          </p>
        ) : (
          kinds.map(({ kind, items }) => (
            <div
              key={kind}
              data-node={`k-${kind}`}
              className={cn(
                "relative rounded-lg border bg-card px-3 py-2 transition-colors",
                activeKind === kind ? "border-primary" : "border-border",
              )}
            >
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                <span className={cn("size-1.5 rounded-full", KIND_META[kind].dot)} />
                {KIND_META[kind].label}
                <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{items.length}건</span>
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{items[0].summary}</p>
            </div>
          ))
        )}
      </Column>

      <Down />

      {/* 2. 계산 항목 + 근거 조문 */}
      <Column title="계산 항목 · 근거 법">
        {pay.items.map((item, i) => (
          <div
            key={item.label}
            data-node={`i-${i}`}
            className={cn(
              "relative rounded-lg border bg-card px-3 py-2 transition-colors",
              activeId && item.evidenceIds.includes(activeId) ? "border-primary" : "border-border",
            )}
          >
            <p className="flex items-baseline justify-between gap-2 text-[13px] font-medium text-foreground">
              {item.label}
              <span className="tabular-nums">{won(item.amount)}</span>
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {item.legalBasis.map((id) => (
                <LawChip key={id} id={id} />
              ))}
            </div>
          </div>
        ))}
        {pay.paid > 0 && (
          <div data-node="paid" className="relative rounded-lg border border-dashed border-input bg-card px-3 py-2">
            <p className="flex items-baseline justify-between gap-2 text-[13px] font-medium text-foreground">
              받은 금액
              <span className="text-muted-foreground tabular-nums">− {won(pay.paid)}</span>
            </p>
          </div>
        )}
      </Column>

      <Down />

      {/* 3. 받을 돈 */}
      <Column title="받을 돈" className="sm:justify-center">
        <div data-node="total" className="relative rounded-lg border border-primary/40 bg-accent/60 px-3.5 py-3">
          <p className="text-xs text-accent-foreground">아직 못 받은 돈</p>
          <p className="mt-0.5 text-lg font-bold tracking-tight text-foreground tabular-nums">{won(pay.unpaid)}</p>
          <div
            className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-primary"
            role="img"
            aria-label={`받아야 할 돈 ${won(pay.totalDue)} 중 ${won(pay.paid)} 입금, ${won(pay.unpaid)} 미지급`}
          >
            <span className="h-full bg-muted-foreground/30" style={{ width: `${share * 100}%` }} />
          </div>
          <dl className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
            <div className="flex justify-between">
              <dt className="flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-muted-foreground/30" /> 받음
              </dt>
              <dd className="tabular-nums">{won(pay.paid)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-primary" /> 못 받음
              </dt>
              <dd className="tabular-nums">{won(pay.unpaid)}</dd>
            </div>
          </dl>
        </div>
      </Column>
    </div>
  );
}

function Column({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("relative flex flex-col gap-2", className)}>
      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground sm:absolute sm:-top-6">{title}</p>
      {children}
    </div>
  );
}

function Down() {
  return <ChevronDown aria-hidden className="mx-auto size-4 text-muted-foreground sm:hidden" />;
}

function LawChip({ id }: { id: string }) {
  return (
    <a
      // Opens the article in a LawList on this page, or its source when there is none.
      href={getLaw(id)?.url ?? `#${lawAnchor(id)}`}
      target="_blank"
      rel="noreferrer"
      title={getLaw(id)?.title}
      onClick={(e) => {
        if (openLaw(id)) e.preventDefault();
      }}
      className="rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium text-secondary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      {id}
    </a>
  );
}
