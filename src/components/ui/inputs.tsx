"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export const fieldClass =
  "h-10 w-full rounded-xl border border-input bg-white/80 px-3.5 text-sm shadow-[0_1px_2px_rgb(22_23_61/0.04)] transition outline-none placeholder:text-muted-foreground hover:border-primary/40 focus:border-primary focus:ring-4 focus:ring-primary/15";

export function TextInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(fieldClass, className)}
    />
  );
}

/** 금액 입력: 천 단위 쉼표, 끝에 "원". null = 비어 있음 */
export function MoneyInput({
  value,
  onChange,
  placeholder = "0",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <input
        inputMode="numeric"
        value={value == null ? "" : value.toLocaleString("ko-KR")}
        placeholder={placeholder}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^\d]/g, "");
          onChange(digits ? Number(digits) : null);
        }}
        className={cn(fieldClass, "pr-9 text-right tabular-nums")}
      />
      <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
        원
      </span>
    </div>
  );
}

/** −/+ 버튼이 있는 숫자 입력 */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 80,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  const btn =
    "grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-primary disabled:opacity-30";
  return (
    <div className="flex h-10 items-center gap-1 rounded-xl border border-input bg-white/80 px-1 shadow-[0_1px_2px_rgb(22_23_61/0.04)] focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
      <button type="button" aria-label="줄이기" className={btn} onClick={() => set(value - step)} disabled={value <= min}>
        <Minus className="size-3.5" />
      </button>
      <input
        inputMode="numeric"
        value={value || ""}
        placeholder="0"
        onChange={(e) => set(Number(e.target.value.replace(/[^\d]/g, "")) || 0)}
        className="w-full min-w-0 bg-transparent text-center text-sm tabular-nums outline-none"
      />
      {suffix && <span className="shrink-0 pr-1 text-sm whitespace-nowrap text-muted-foreground">{suffix}</span>}
      <button type="button" aria-label="늘리기" className={btn} onClick={() => set(value + step)} disabled={value >= max}>
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
