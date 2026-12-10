"use client";

import { ChevronRight, ExternalLink } from "lucide-react";
import { getLaw, LAW_ARTICLES, LAWS_SOURCE } from "@/lib/law-data";
import { cn } from "@/lib/utils";

// 법 조문 목록: 조문 번호·제목을 누르면 원문(src/data/laws.json, law.go.kr 그대로)이 펼쳐진다.

/** DOM id of an article's row (ids contain spaces and Hangul). */
export function lawAnchor(id: string) {
  return `law-${LAW_ARTICLES.findIndex((a) => a.id === id)}`;
}

/** Open and scroll to an article in a LawList on this page. False when it is not shown. */
export function openLaw(id: string) {
  const el = document.getElementById(lawAnchor(id));
  if (!(el instanceof HTMLDetailsElement)) return false;
  el.open = true;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  return true;
}

export function LawList({
  ids,
  usedBy,
  className,
}: {
  ids: string[];
  /** Where each article is used, e.g. { "근로기준법 제55조": ["주휴수당"] }. */
  usedBy?: Record<string, string[]>;
  className?: string;
}) {
  const articles = ids.map(getLaw).filter((a) => !!a);
  return (
    <ul className={cn("divide-y divide-border overflow-hidden rounded-lg border border-border bg-card", className)}>
      {articles.map((a) => (
        <li key={a.id}>
          <details id={lawAnchor(a.id)} className="group scroll-mt-20">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-[13px] transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              <span className="font-medium text-foreground">{a.id}</span>
              <span className="truncate text-muted-foreground">{a.title}</span>
              <span className="ml-auto hidden shrink-0 gap-1 sm:flex">
                {usedBy?.[a.id]?.map((u) => (
                  <span key={u} className="rounded bg-accent px-1.5 py-px text-[10.5px] font-medium text-accent-foreground">
                    {u}
                  </span>
                ))}
              </span>
            </summary>
            <div className="border-t border-border bg-secondary/50 px-3.5 py-3 pl-9">
              <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-secondary-foreground">{a.text}</p>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                {a.effectiveDate && <span>시행 {a.effectiveDate}</span>}
                <a
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-2 hover:underline"
                >
                  {LAWS_SOURCE}에서 원문 보기 <ExternalLink className="size-3" />
                </a>
              </p>
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
