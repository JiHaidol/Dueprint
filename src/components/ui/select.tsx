"use client";

import { Select as S } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string; hint?: string };

/** 커스텀 드롭다운. 네이티브 <select> 대신 Base UI Select 를 스타일링. */
export function Select({
  value,
  onChange,
  options,
  placeholder = "선택하세요",
  className,
  "aria-label": ariaLabel,
}: {
  value: string | null;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <S.Root
      items={options}
      value={value}
      onValueChange={(v) => v != null && onChange(String(v))}
    >
      <S.Trigger
        aria-label={ariaLabel}
        className={cn(
          "group flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-white/80 px-3.5 text-sm text-foreground shadow-[0_1px_2px_rgb(22_23_61/0.04)] transition outline-none select-none",
          "hover:border-primary/40 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 data-popup-open:border-primary data-popup-open:ring-4 data-popup-open:ring-primary/15",
          className,
        )}
      >
        <S.Value className="truncate data-placeholder:text-muted-foreground" placeholder={placeholder} />
        <S.Icon className="text-muted-foreground transition-transform group-data-popup-open:rotate-180">
          <ChevronDown className="size-4" />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Positioner className="z-50 outline-none select-none" sideOffset={6} alignItemWithTrigger={false}>
          <S.Popup className="min-w-[var(--anchor-width)] origin-[var(--transform-origin)] rounded-2xl border border-white bg-white/95 p-1.5 shadow-[0_18px_50px_-12px_rgb(60_55_200/0.28)] backdrop-blur-xl transition-[scale,opacity] duration-150 ease-out outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <S.List className="max-h-[min(var(--available-height),320px)] overflow-y-auto">
              {options.map((o) => (
                <S.Item
                  key={o.value}
                  value={o.value}
                  className="flex cursor-default items-center gap-3 rounded-xl px-3 py-2.5 text-sm outline-none select-none data-highlighted:bg-secondary data-selected:font-medium data-selected:text-primary"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <S.ItemText>{o.label}</S.ItemText>
                    {o.hint && <span className="text-xs font-normal text-muted-foreground">{o.hint}</span>}
                  </span>
                  <S.ItemIndicator>
                    <Check className="size-4 text-primary" />
                  </S.ItemIndicator>
                </S.Item>
              ))}
            </S.List>
          </S.Popup>
        </S.Positioner>
      </S.Portal>
    </S.Root>
  );
}
