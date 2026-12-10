"use client";

import { Loader2, Printer, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Disclaimer } from "@/components/app-header";
import { useCase } from "@/components/case-provider";
import { formatDate } from "@/components/evidence-card";
import * as api from "@/lib/api";
import { byDate, draftLocally, won } from "@/lib/fallback";
import type { ComplaintDraft } from "@/lib/types";
import { calculateWage } from "@/lib/wage";
import { CHARACTER_NAME } from "@/lib/character";

export default function ComplaintPage() {
  const { ready, caseInfo: ci, evidence, complaint, setComplaint, complainant, setComplainant } = useCase();
  const [loading, setLoading] = useState(false);
  const [engine, setEngine] = useState<"qwen" | "local" | null>(null);
  const [today, setToday] = useState("");
  const sorted = [...evidence].sort(byDate);
  const canDraft = !!(ci.hourlyWage && ci.startDate && ci.endDate);

  /** /api/complaint (qwen4-max 가 문장, 금액은 lib/wage.ts) → 실패하면 기본 양식 */
  async function generate() {
    setLoading(true);
    try {
      setComplaint(await api.complaint(ci, sorted, complainant));
      setEngine("qwen");
    } catch (e) {
      console.warn("[complaint] API 실패, 기본 양식:", e);
      setComplaint(draftLocally(ci, sorted, complainant));
      setEngine("local");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // 작성일은 방문할 때마다 새로 (프리렌더 시점 고정 방지)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date().toISOString().slice(0, 10));
    if (ready && !complaint && canDraft) generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!ready) return null;
  if (!canDraft) {
    return (
      <p className="m-auto text-sm text-muted-foreground">
        먼저 <Link href="/consult" className="underline">상담</Link>을 진행해 주세요.
      </p>
    );
  }

  const pay = complaint?.calculation ?? calculateWage(ci, sorted);
  const edit = (p: Partial<ComplaintDraft>) => complaint && setComplaint({ ...complaint, ...p });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 print:p-0 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4 print:hidden">
        <div>
          <h1 className="text-base font-semibold text-foreground">진정서 초안</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            점선 칸의 내용을 직접 고친 뒤 PDF로 저장하세요. 인쇄 창에서 “PDF로 저장”을 고르면 돼요.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
          >
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            다시 쓰기
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!complaint}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            <Printer className="size-3.5" /> PDF로 저장
          </button>
        </div>
      </div>

      {/* A4 용지 */}
      <article className="mx-auto w-full max-w-[794px] rounded-sm bg-white px-[56px] py-[64px] text-[15px] leading-7 text-neutral-900 shadow-[0_12px_40px_-16px_rgb(0_0_0/0.15)] ring-1 ring-border print:max-w-none print:p-0 print:shadow-none print:ring-0">
        <h2 className="mb-1 text-center text-2xl font-bold tracking-[0.5em]">진정서</h2>
        <p className="mb-8 text-center text-xs text-neutral-500">(임금체불)</p>

        <Section title="진정인">
          <KV k="성명">
            <Editable value={complainant.name} onChange={(v) => setComplainant({ name: v })} placeholder="이름" />
          </KV>
          <KV k="연락처">
            <Editable value={complainant.phone} onChange={(v) => setComplainant({ phone: v })} placeholder="010-0000-0000" />
          </KV>
          <KV k="주소">
            <Editable value={complainant.address} onChange={(v) => setComplainant({ address: v })} placeholder="주소" />
          </KV>
        </Section>

        <Section title="피진정인">
          <KV k="사업장명">{ci.workplace}</KV>
          <KV k="대표자">{ci.employer}</KV>
          <KV k="사업장 주소">
            <Editable
              value={complaint?.respondent.address ?? ""}
              onChange={(v) => complaint && edit({ respondent: { ...complaint.respondent, address: v } })}
              placeholder="사업장 주소"
            />
          </KV>
        </Section>

        <Section title="근로 조건 및 체불 금액">
          <KV k="근무 기간">{`${formatDate(ci.startDate)} ~ ${formatDate(ci.endDate)}`}</KV>
          <KV k="시급">{won(ci.hourlyWage ?? 0)}</KV>
          <KV k="주당 근무시간">{ci.weeklyHours ? `${ci.weeklyHours}시간` : "(확인 필요)"}</KV>
          {pay.items.map((i) => (
            <KV key={i.label} k={i.label}>
              <span className="flex justify-between gap-3">
                <span className="text-neutral-500">{i.formula}</span>
                <span className="tabular-nums">{won(i.amount)}</span>
              </span>
            </KV>
          ))}
          <KV k="받은 금액">− {won(pay.paid)}</KV>
          <KV k="체불 금액">
            <b>{won(pay.unpaid)}</b>
          </KV>
        </Section>

        {loading && !complaint ? (
          <p className="py-10 text-center text-neutral-500">
            <Loader2 className="mr-2 inline size-4 animate-spin" />
            {CHARACTER_NAME}가 진정서 초안을 쓰는 중이에요…
          </p>
        ) : complaint ? (
          <>
            <Section title="진정 취지">
              <Paper value={complaint.purpose} onChange={(v) => edit({ purpose: v })} />
            </Section>
            <Section title="진정 내용">
              <Paper value={complaint.body} onChange={(v) => edit({ body: v })} />
            </Section>
            <Section title="첨부 증거">
              <Paper value={complaint.evidenceList.join("\n")} onChange={(v) => edit({ evidenceList: v.split("\n") })} />
            </Section>
            {complaint.legalBasis?.length > 0 && (
              <Section title="관련 법령">
                <ul className="space-y-2 text-[13px] leading-6">
                  {complaint.legalBasis.map((l) => (
                    <li key={l.id}>
                      <a href={l.url} target="_blank" rel="noreferrer" className="font-bold text-neutral-900 hover:underline">
                        {l.id}
                        {l.title ? ` (${l.title})` : ""}
                      </a>
                      <p className="whitespace-pre-wrap text-neutral-600">{l.text}</p>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        ) : null}

        <p className="mt-12 text-center">{today ? formatDate(today) : " "}</p>
        <p className="mt-6 text-right">진정인 {complainant.name || "________________"} (서명)</p>
        <p className="mt-10 text-center font-bold">○○지방고용노동청(지청)장 귀하</p>

        <p className="mt-10 border-t border-neutral-200 pt-3 text-[11px] leading-5 text-neutral-500">
          {complaint?.disclaimer ??
            "이 문서는 Dueprint가 상담 내용을 바탕으로 만든 초안이며 법률 자문이 아닙니다. 제출 전 내용과 금액을 꼭 확인하세요."}
        </p>
      </article>

      <div className="mx-auto w-full max-w-[794px] print:hidden">
        {complaint?.nextSteps?.length ? (
          <div className="mb-3 rounded-xl border border-border bg-card px-5 py-4">
            <h2 className="mb-2 text-sm font-semibold text-foreground">진정 이후 할 일</h2>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              {complaint.nextSteps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
        ) : null}
        {engine && (
          <p className="mb-2 text-center text-[11px] text-muted-foreground">
            {engine === "qwen" ? "Qwen이 쓴 초안이에요" : "기본 양식으로 쓴 초안이에요 (서버 미연결)"}
          </p>
        )}
        <Disclaimer />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 break-inside-avoid">
      <h3 className="mb-2 border-b border-neutral-900 pb-1 font-bold text-neutral-900">{title}</h3>
      {children}
    </section>
  );
}

function KV({ k, children }: { k: string; children?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_1fr] items-center border-b border-neutral-200 py-1.5">
      <span className="text-neutral-500">{k}</span>
      <span>{children || " "}</span>
    </div>
  );
}

/** 한 줄 입력: 화면에서는 점선 칸, 인쇄하면 글자만 */
function Editable({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded border border-dashed border-neutral-300 bg-neutral-50 px-2 py-0.5 outline-none focus:border-primary focus:bg-white print:hidden"
      />
      <span className="hidden print:inline">{value}</span>
    </>
  );
}

/** 여러 줄 입력: 화면에서는 점선 칸, 인쇄하면 문단 */
function Paper({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={Math.max(3, value.split("\n").length + 1)}
        className="w-full resize-y rounded border border-dashed border-neutral-300 bg-neutral-50 p-3 leading-7 outline-none focus:border-primary focus:bg-white print:hidden"
      />
      <div className="hidden whitespace-pre-wrap print:block">{value}</div>
    </>
  );
}
