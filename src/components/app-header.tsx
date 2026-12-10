"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const STEPS = [
  { href: "/consult", label: "상담 · 증거" },
  { href: "/result", label: "받을 돈" },
  { href: "/complaint", label: "진정서" },
];

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2", className)}>
      <span className="grid size-6 place-items-center rounded-md bg-primary">
        <svg viewBox="0 0 24 24" className="size-3.5 text-white" fill="none" aria-hidden>
          <path d="M6 4h6.5a7.5 7.5 0 0 1 0 15H6z" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-[15px] font-bold tracking-tight text-foreground">Dueprint</span>
    </Link>
  );
}

export function AppHeader() {
  const path = usePathname();
  const current = STEPS.findIndex((s) => path.startsWith(s.href));
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md print:hidden">
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="진행 단계">
          <ol className="flex items-center gap-1 text-[13px]">
            {STEPS.map((s, i) => {
              const done = i < current;
              const on = i === current;
              return (
                <li key={s.href} className="flex items-center gap-1">
                  {i > 0 && <span aria-hidden className="mx-1 h-px w-3 bg-border sm:w-5" />}
                  <Link
                    href={s.href}
                    aria-current={on ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors",
                      on ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-[18px] place-items-center rounded-full text-[10px] font-semibold",
                        on || done ? "bg-primary text-white" : "bg-secondary text-muted-foreground ring-1 ring-border",
                      )}
                    >
                      {done ? <Check className="size-2.5" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </header>
  );
}

export function Disclaimer({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs leading-relaxed text-muted-foreground", className)}>
      Dueprint는 정보 정리를 돕는 도구이며 법률 자문이 아닙니다. 정확한 판단은 고용노동부(국번 없이 1350)나
      노무사와 상담하세요.
    </p>
  );
}

/** 섹션 카드 공통 */
export function Panel({
  title,
  aside,
  children,
  className,
}: {
  title?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-border bg-card p-4", className)}>
      {(title || aside) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-foreground">{title}</h2>}
          {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
