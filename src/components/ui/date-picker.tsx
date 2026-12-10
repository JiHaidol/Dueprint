"use client";

import { Popover } from "@base-ui/react/popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const toISO = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

function parse(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return y ? { y, m: m - 1, d } : null;
}

/** 커스텀 날짜 선택. 값은 "YYYY-MM-DD" 문자열. */
export function DatePicker({
  value,
  onChange,
  placeholder = "날짜 선택",
  min,
  max,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  "aria-label"?: string;
}) {
  const sel = parse(value);
  const [open, setOpen] = useState(false);
  // 오늘 날짜는 렌더 중이 아니라 열 때 읽는다 (프리렌더 시점 고정 방지)
  const [todayISO, setTodayISO] = useState("");
  const [view, setView] = useState(() => (sel ? { y: sel.y, m: sel.m } : { y: 2026, m: 0 }));

  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const move = (delta: number) =>
    setView((v) => {
      const m = v.m + delta;
      return { y: v.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 };
    });

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) return;
        const now = new Date();
        setTodayISO(toISO(now.getFullYear(), now.getMonth(), now.getDate()));
        setView(sel ? { y: sel.y, m: sel.m } : { y: now.getFullYear(), m: now.getMonth() });
      }}
    >
      <Popover.Trigger
        aria-label={ariaLabel}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-white/80 px-3.5 text-sm shadow-[0_1px_2px_rgb(22_23_61/0.04)] transition outline-none",
          "hover:border-primary/40 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 data-popup-open:border-primary data-popup-open:ring-4 data-popup-open:ring-primary/15",
        )}
      >
        <span className={cn("tabular-nums", !sel && "text-muted-foreground")}>
          {sel ? `${sel.y}년 ${sel.m + 1}월 ${sel.d}일` : placeholder}
        </span>
        <CalendarDays className="size-4 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="start" className="z-50">
          <Popover.Popup className="w-[296px] origin-[var(--transform-origin)] rounded-2xl border border-white bg-white/95 p-3 shadow-[0_18px_50px_-12px_rgb(60_55_200/0.28)] backdrop-blur-xl transition-[scale,opacity] duration-150 ease-out outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <div className="mb-2 flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label="이전 달"
                className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-primary"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="text-sm font-bold tabular-nums">
                {view.y}년 {view.m + 1}월
              </span>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label="다음 달"
                className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-primary"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {WEEK.map((w, i) => (
                <span
                  key={w}
                  className={cn(
                    "py-1 text-[11px] font-medium text-muted-foreground",
                    i === 0 && "text-rose-400",
                    i === 6 && "text-indigo-400",
                  )}
                >
                  {w}
                </span>
              ))}
              {cells.map((d, i) => {
                if (!d) return <span key={`e${i}`} />;
                const iso = toISO(view.y, view.m, d);
                const selected = iso === value;
                const disabled = (min && iso < min) || (max && iso > max);
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={!!disabled}
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                    className={cn(
                      "relative grid aspect-square place-items-center rounded-xl text-sm tabular-nums transition",
                      selected
                        ? "bg-brand font-bold text-white shadow-brand"
                        : "hover:bg-secondary hover:text-primary",
                      !selected && i % 7 === 0 && "text-rose-500",
                      disabled && "pointer-events-none opacity-30",
                    )}
                  >
                    {d}
                    {iso === todayISO && !selected && (
                      <span className="absolute bottom-1 size-1 rounded-full bg-primary" aria-hidden />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between border-t border-border pt-2 text-xs">
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-muted-foreground hover:bg-secondary"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                지우기
              </button>
              <button
                type="button"
                className="rounded-lg px-2 py-1 font-medium text-primary hover:bg-secondary"
                onClick={() => {
                  onChange(todayISO);
                  setOpen(false);
                }}
              >
                오늘
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
