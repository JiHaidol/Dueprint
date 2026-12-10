"use client";

import { ArrowRight, Calculator, FileCheck2, MessageCircleHeart, ScanSearch, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Disclaimer, Logo } from "@/components/app-header";
import { useCase } from "@/components/case-provider";
import { Penguin } from "@/components/character/penguin";
import { cn } from "@/lib/utils";
import { CHARACTER_NAME } from "@/lib/character";

const FEATURES = [
  {
    icon: MessageCircleHeart,
    title: "말로 하는 상담",
    en: "Voice Counseling",
    body: `${CHARACTER_NAME}가 근무지, 기간, 시급, 받은 돈을 하나씩 물어봐요. 폼을 채울 필요가 없어요.`,
  },
  {
    icon: ScanSearch,
    title: "증거 자동 찾기",
    en: "Evidence Search",
    body: "카톡 대화와 급여 문자에서 임금 약속과 미지급 기록을 AutoRAG Agent가 찾아요.",
  },
  {
    icon: Calculator,
    title: "받을 돈 계산",
    en: "Wage Calculation",
    body: "기본급과 주휴수당을 항목별로 계산하고, 근거를 날짜순 타임라인으로 보여 줘요.",
  },
];

const STEPS = [
  { n: "01", title: "상담", body: `${CHARACTER_NAME}와 대화하며 근무 조건을 정리해요.` },
  { n: "02", title: "증거 올리기", body: "카톡 내보내기 파일과 급여 문자 캡처를 올려요." },
  { n: "03", title: "받을 돈 확인", body: "얼마를, 어떤 근거로 받을 수 있는지 한눈에 봐요." },
  { n: "04", title: "진정서 초안", body: "노동청에 낼 진정서 초안을 PDF로 저장해요." },
];

export default function Home() {
  const router = useRouter();
  const { loadDemo, reset } = useCase();
  const [step, setStep] = useState(2);

  const start = (demo: boolean) => {
    if (demo) loadDemo();
    else reset();
    router.push("/consult");
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* 상단 내비 */}
      <header className="sticky top-0 z-30 px-4">
        <div className="mx-auto mt-3 flex h-16 max-w-6xl items-center justify-between rounded-2xl border border-white/80 bg-white/60 px-5 backdrop-blur-xl">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
            <a href="#features" className="hover:text-primary">서비스</a>
            <a href="#how" className="hover:text-primary">진행 방법</a>
            <button type="button" onClick={() => start(true)} className="hover:text-primary">
              데모 사례
            </button>
          </nav>
          <button
            type="button"
            onClick={() => start(false)}
            className="rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white transition hover:bg-primary"
          >
            상담 시작
          </button>
        </div>
      </header>

      {/* 히어로 */}
      <section className="relative mx-auto grid w-full max-w-6xl items-center gap-8 px-6 pt-14 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <div className="relative z-10 flex flex-col gap-6">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white bg-white/70 px-3 py-1 text-xs font-medium text-primary shadow-sm backdrop-blur">
            <Sparkles className="size-3.5" /> Qwen · AutoRAG 기반 임금체불 상담
          </span>
          <h1 className="text-[44px] leading-[1.15] font-black tracking-[-0.03em] text-[var(--ink)] sm:text-[56px]">
            못 받은 돈,
            <br />
            <span className="text-brand">받을 길의 설계도</span>를
            <br />
            그려 드려요
          </h1>
          <p className="max-w-md text-[17px] leading-relaxed text-muted-foreground">
            얼마를, 어떤 근거로, 어디에 청구할지. 흩어진 카톡과 문자 속 증거를 모아 노동청 진정서 초안까지 한 번에
            정리해요.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => start(false)}
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-bold text-white shadow-brand transition hover:-translate-y-0.5"
            >
              {CHARACTER_NAME}와 상담 시작
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => start(true)}
              className="inline-flex h-12 items-center rounded-full border border-white bg-white/70 px-6 text-[15px] font-medium text-[var(--ink)] backdrop-blur transition hover:border-primary/30 hover:text-primary"
            >
              예시 사례로 둘러보기
            </button>
          </div>
          <Disclaimer className="max-w-md" />
        </div>

        <div className="relative mx-auto w-full max-w-[460px]">
          {/* 듀 뒤 빛 */}
          <div aria-hidden className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle_at_40%_35%,#ffffff,#e4e2ff_45%,#c9c4ff_75%,transparent_76%)] blur-[2px]" />
          <div aria-hidden className="absolute top-[6%] right-[4%] size-24 rounded-full bg-gradient-to-br from-indigo-300/60 to-violet-400/50 blur-2xl" />
          <Penguin className="relative mx-auto w-[78%]" bubble="none" />

          <FloatChip className="top-[10%] -left-2 sm:-left-8" delay="0s">
            <span className="grid size-8 place-items-center rounded-xl bg-sky-100 text-sky-600">
              <ScanSearch className="size-4" />
            </span>
            <span>
              <b className="block text-[13px] text-[var(--ink)]">시급 약속 메시지 발견</b>
              <span className="text-[11px] text-muted-foreground">카톡 · 2026. 8. 28.</span>
            </span>
          </FloatChip>
          <FloatChip className="top-[46%] -right-2 sm:-right-10" delay="1.2s">
            <span className="grid size-8 place-items-center rounded-xl bg-violet-100 text-violet-600">
              <Calculator className="size-4" />
            </span>
            <span>
              <span className="block text-[11px] text-muted-foreground">받아야 할 돈</span>
              <b className="text-[15px] text-[var(--ink)] tabular-nums">2,719,840원</b>
            </span>
          </FloatChip>
          <FloatChip className="bottom-[8%] left-[4%]" delay="2.1s">
            <span className="grid size-8 place-items-center rounded-xl bg-emerald-100 text-emerald-600">
              <FileCheck2 className="size-4" />
            </span>
            <b className="text-[13px] text-[var(--ink)]">진정서 초안 PDF 완성</b>
          </FloatChip>
        </div>
      </section>

      {/* 기능 카드 */}
      <section id="features" className="mx-auto w-full max-w-6xl px-6 pb-24">
        <div className="mb-10 flex flex-col gap-2">
          <h2 className="text-[28px] font-black tracking-tight text-[var(--ink)]">Dueprint</h2>
          <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            due(받아야 할 돈) + blueprint(설계도). 아르바이트생, 계약직, 영세 사업장 직원이 혼자서도 임금체불에
            대응할 수 있도록 상담부터 서류까지 이어 줍니다.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {FEATURES.map((f) => (
            <article
              key={f.title}
              className="glass group relative overflow-hidden rounded-3xl p-6 transition hover:-translate-y-1"
            >
              <div aria-hidden className="absolute -top-10 -right-10 size-32 rounded-full bg-gradient-to-br from-indigo-200/60 to-violet-200/40 blur-2xl transition group-hover:scale-125" />
              <span className="relative grid size-12 place-items-center rounded-2xl bg-brand text-white shadow-brand">
                <f.icon className="size-5" />
              </span>
              <h3 className="relative mt-5 text-lg font-bold text-[var(--ink)]">{f.title}</h3>
              <p className="relative text-xs font-medium tracking-wide text-primary/70">{f.en}</p>
              <p className="relative mt-3 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 진행 방법: 인디고 밴드 */}
      <section id="how" className="relative overflow-hidden bg-[linear-gradient(160deg,#1d1a6b,#2b2797_55%,#3b2fb0)] py-20 text-white">
        <div aria-hidden className="absolute -top-24 left-1/3 size-96 rounded-full bg-violet-500/30 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -left-20 size-96 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-6">
          <h2 className="text-center text-[28px] font-black tracking-tight">상담부터 진정서까지, 네 단계</h2>
          <div className="mx-auto mt-6 flex w-fit gap-1 rounded-full bg-white/10 p-1 text-sm backdrop-blur">
            {STEPS.map((s, i) => (
              <button
                key={s.n}
                type="button"
                onClick={() => setStep(i)}
                className={cn(
                  "rounded-full px-4 py-1.5 transition",
                  i === step ? "bg-white font-bold text-[#2b2797]" : "text-white/70 hover:text-white",
                )}
              >
                {s.title}
              </button>
            ))}
          </div>
          <div className="mt-10 grid items-center gap-5 md:grid-cols-[1fr_1.4fr_1fr]">
            {[step - 1, step, step + 1].map((i, k) => {
              const s = STEPS[(i + STEPS.length) % STEPS.length];
              const center = k === 1;
              return (
                <article
                  key={`${s.n}-${k}`}
                  className={cn(
                    "rounded-3xl border p-7 transition-all duration-300",
                    center
                      ? "border-white/30 bg-[linear-gradient(135deg,rgb(122_120_255/0.9),rgb(160_120_255/0.85))] shadow-[0_30px_60px_-20px_rgb(10_8_60/0.6)] md:py-10"
                      : "hidden border-white/10 bg-white/5 opacity-70 md:block",
                  )}
                >
                  <span className="font-mono text-sm text-white/60">{s.n}</span>
                  <h3 className={cn("mt-2 font-bold", center ? "text-2xl" : "text-lg")}>{s.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-white/80">{s.body}</p>
                  {center && (
                    <button
                      type="button"
                      onClick={() => start(true)}
                      className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#2b2797]"
                    >
                      예시로 보기 <ArrowRight className="size-4" />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 푸터 */}
      <footer className="relative mt-auto overflow-hidden bg-[linear-gradient(160deg,#4f46e5,#6d5cf6_50%,#8b6cff)] text-white">
        <svg aria-hidden viewBox="0 0 1440 80" preserveAspectRatio="none" className="block h-12 w-full fill-[var(--background)]">
          <path d="M0 0h1440v28c-240 40-480 52-720 30S240 20 0 46z" />
        </svg>
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 pt-6 pb-10 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-3">
            <Logo light />
            <p className="max-w-sm text-xs leading-relaxed text-white/70">
              상담 기록은 서버에 저장하지 않고 이 브라우저에만 남아요. 임금체불 신고 상담: 고용노동부 1350
            </p>
          </div>
          <p className="text-xs text-white/60">© 2026 Team 지하아이돌 · AutoRAG Hackathon</p>
        </div>
      </footer>
    </div>
  );
}

function FloatChip({
  className,
  delay,
  children,
}: {
  className?: string;
  delay: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("glass absolute z-10 flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5", className)}
      style={{ animation: `float-y 5s ease-in-out ${delay} infinite` }}
    >
      {children}
    </div>
  );
}
