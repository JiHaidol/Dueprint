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

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-8 place-items-center rounded-[10px] bg-brand shadow-brand">
        <svg viewBox="0 0 24 24" className="size-[18px] text-white" fill="none" aria-hidden>
          <path d="M6 4h6.5a7.5 7.5 0 0 1 0 15H6z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M10 9.5h3.2a2 2 0 0 1 0 4H10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".75" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className={cn("text-[17px] font-black tracking-tight", light ? "text-white" : "text-[var(--ink)]")}>
          Dueprint
        </span>
        <span className={cn("mt-0.5 text-[10px] font-medium tracking-wide", light ? "text-white/60" : "text-muted-foreground")}>
          임금체불 상담 도우미
        </span>
      </span>
    </Link>
  );
}

export function AppHeader() {
  const path = usePathname();
  const current = STEPS.findIndex((s) => path.startsWith(s.href));
  return (
    <header className="sticky top-0 z-30 print:hidden">
      <div className="mx-auto mt-3 flex h-16 max-w-6xl items-center justify-between gap-4 rounded-2xl border border-white/80 bg-white/70 px-4 shadow-[0_8px_30px_-12px_rgb(60_55_200/0.18)] backdrop-blur-xl sm:px-5">
        <Logo />
        <nav aria-label="진행 단계">
          <ol className="flex items-center gap-1.5 text-sm">
            {STEPS.map((s, i) => {
              const done = i < current;
              const on = i === current;
              return (
                <li key={s.href} className="flex items-center gap-1.5">
                  {i > 0 && (
                    <span
                      aria-hidden
                      className={cn("h-0.5 w-4 rounded-full sm:w-8", i <= current ? "bg-primary/60" : "bg-border")}
                    />
                  )}
                  <Link
                    href={s.href}
                    aria-current={on ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 font-medium transition-all",
                      on ? "bg-brand text-white shadow-brand" : "text-muted-foreground hover:bg-secondary hover:text-primary",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-6 place-items-center rounded-full text-xs",
                        on ? "bg-white/25" : done ? "bg-primary text-white" : "bg-secondary text-primary",
                      )}
                    >
                      {done ? <Check className="size-3.5" /> : i + 1}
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
    <section className={cn("glass rounded-3xl p-5", className)}>
      {(title || aside) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && <h2 className="text-[15px] font-bold text-[var(--ink)]">{title}</h2>}
          {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
