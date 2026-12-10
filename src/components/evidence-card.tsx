"use client";

import { FileText, Image as ImageIcon, MessageCircle, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { won } from "@/lib/fallback";
import type { Evidence, EvidenceKind, EvidenceSource, SourceType } from "@/lib/types";
import { cn } from "@/lib/utils";

export const SOURCE_META: Record<SourceType, { label: string; icon: typeof FileText }> = {
  kakao: { label: "카톡", icon: MessageCircle },
  image: { label: "사진", icon: ImageIcon },
  text: { label: "메모", icon: FileText },
};

export const KIND_META: Record<EvidenceKind, { label: string; className: string; dot: string }> = {
  wage_promise: { label: "임금 약속", className: "bg-sky-50 text-sky-700 ring-1 ring-sky-100", dot: "bg-sky-400" },
  work_record: { label: "근무 기록", className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100", dot: "bg-emerald-400" },
  payment: { label: "입금", className: "bg-amber-50 text-amber-700 ring-1 ring-amber-100", dot: "bg-amber-400" },
  unpaid: { label: "미지급", className: "bg-rose-50 text-rose-600 ring-1 ring-rose-100", dot: "bg-rose-400" },
  other: { label: "기타", className: "bg-slate-50 text-slate-600 ring-1 ring-slate-100", dot: "bg-slate-300" },
};

export function formatDate(d?: string) {
  if (!d) return "날짜 미상";
  const [y, m, day] = d.split("-");
  return y ? `${y}. ${Number(m)}. ${Number(day)}.` : d;
}

export function EvidenceCard({
  ev,
  source,
  found,
  active,
  onOpen,
  onRemove,
}: {
  ev: Evidence;
  source?: EvidenceSource;
  found?: boolean;
  active?: boolean;
  onOpen?: () => void;
  onRemove?: () => void;
}) {
  const meta = SOURCE_META[source?.type ?? "text"];
  const Icon = meta.icon;
  return (
    <div
      data-active={active || undefined}
      className={cn(
        "group relative rounded-2xl border bg-white/85 p-3.5 text-left shadow-[0_2px_10px_-4px_rgb(60_55_200/0.12)] transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-10px_rgb(60_55_200/0.3)]",
        found ? "border-primary/40 ring-1 ring-primary/20" : "border-white",
        active && "scale-[1.02] border-primary [animation:card-pulse_1.2s_ease-in-out_infinite]",
      )}
    >
      <button type="button" onClick={onOpen} className="flex w-full flex-col gap-1.5 text-left outline-none">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="grid size-6 place-items-center rounded-lg bg-secondary text-primary">
            <Icon className="size-3.5" />
          </span>
          {meta.label} · {formatDate(ev.date)}
          {found && (
            <span className="ml-auto rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">찾음</span>
          )}
        </span>
        <span className="leading-snug font-bold text-[var(--ink)]">{ev.summary}</span>
        {ev.quote && <span className="line-clamp-2 text-sm text-muted-foreground">“{ev.quote}”</span>}
        <span className="flex flex-wrap items-center gap-1">
          <span className={cn("rounded-full px-2 py-0.5 text-[11px]", KIND_META[ev.kind].className)}>
            {KIND_META[ev.kind].label}
          </span>
          {ev.amount ? (
            <span className="ml-auto text-xs font-medium text-[var(--ink)] tabular-nums">{won(ev.amount)}</span>
          ) : null}
        </span>
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label="증거 삭제"
          onClick={onRemove}
          className="absolute top-2 right-2 hidden rounded p-1 text-muted-foreground hover:bg-muted group-hover:block"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** 원본 보기. 텍스트면 증거가 가리키는 줄(line)을 강조하고 그 줄로 스크롤한다. */
export function OriginalDialog({
  ev,
  source,
  onClose,
}: {
  ev: Evidence | null;
  source?: EvidenceSource;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const markRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ev && !d.open) d.showModal();
    if (!ev && d.open) d.close();
    markRef.current?.scrollIntoView({ block: "center" });
  }, [ev]);

  const lines = source?.text ? source.text.split(/\r?\n/) : [];
  const hitLine = ev?.line ?? (ev?.quote ? lines.findIndex((l) => l.includes(ev.quote.slice(0, 15))) + 1 : 0);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(680px,92vw)] rounded-3xl border border-white bg-white/95 p-0 text-foreground shadow-[0_30px_80px_-20px_rgb(40_35_160/0.45)] backdrop:bg-[rgb(22_23_61/0.35)] backdrop:backdrop-blur-sm"
    >
      {ev && (
        <div className="flex max-h-[80vh] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3">
            <div>
              <p className="text-xs text-muted-foreground">
                원본 · {ev.sourceName}
                {hitLine ? ` · ${hitLine}번째 줄` : ""}
              </p>
              <p className="font-bold text-[var(--ink)]">{ev.summary}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="닫기" className="rounded p-1 hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>
          <div className="overflow-auto p-5">
            {source?.previewUrl && source.type === "image" && (
              // eslint-disable-next-line @next/next/no-img-element -- user-uploaded blob URL
              <img src={source.previewUrl} alt={ev.sourceName} className="mx-auto mb-4 max-h-[50vh] rounded-xl" />
            )}
            {lines.length > 0 ? (
              <pre className="font-sans text-sm leading-7 whitespace-pre-wrap">
                {lines.map((line, i) => {
                  const hit = i + 1 === hitLine;
                  return (
                    <span
                      key={i}
                      ref={hit ? markRef : undefined}
                      className={cn(
                        "grid grid-cols-[2.5rem_1fr] rounded-lg",
                        hit && "bg-secondary font-medium text-primary ring-1 ring-primary/20",
                      )}
                    >
                      <span className="pr-3 text-right text-xs leading-7 text-muted-foreground/60 tabular-nums">{i + 1}</span>
                      <span>{line || " "}</span>
                    </span>
                  );
                })}
              </pre>
            ) : (
              <p className="text-sm text-muted-foreground">원문을 불러오지 못했어요. 인용: “{ev.quote}”</p>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
