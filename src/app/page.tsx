"use client";

import { ArrowRight, Calculator, Check, ExternalLink, MessageCircle, ScanSearch } from "lucide-react";
import { useRouter } from "next/navigation";
import { Disclaimer, Logo } from "@/components/app-header";
import { CalcFlow } from "@/components/calc-flow";
import { useCase } from "@/components/case-provider";
import { Penguin } from "@/components/character/penguin";
import { CHARACTER_NAME } from "@/lib/character";
import { won } from "@/lib/fallback";
import { LAW_ARTICLES, LAWS_FETCHED_AT, LAWS_SOURCE } from "@/lib/law-data";
import { MOCK_CASE, MOCK_EVIDENCE, MOCK_SOURCES } from "@/lib/mock";
import { calculateWage } from "@/lib/wage";

const FEATURES = [
  {
    icon: MessageCircle,
    title: "말로 하는 상담",
    body: `${CHARACTER_NAME}가 근무지, 기간, 시급, 받은 돈을 하나씩 물어봐요. 폼을 채울 필요가 없어요.`,
  },
  {
    icon: ScanSearch,
    title: "증거 자동 찾기",
    body: "카톡 대화와 급여 문자에서 임금 약속과 미지급 기록을 AutoRAG Agent가 찾아요.",
  },
  {
    icon: Calculator,
    title: "받을 돈 계산",
    body: "기본급과 주휴수당을 항목별로 계산하고, 근거를 날짜순 타임라인으로 보여 줘요.",
  },
];

const STEPS = [
  { title: "상담", body: `${CHARACTER_NAME}와 대화하며 근무 조건을 정리해요.` },
  { title: "증거 올리기", body: "카톡 내보내기 파일과 급여 문자 캡처를 올려요." },
  { title: "받을 돈 확인", body: "얼마를, 어떤 근거로 받을 수 있는지 봐요." },
  { title: "진정서 초안", body: "노동청에 낼 진정서 초안을 PDF로 저장해요." },
];

// 예시 사례 (행복분식)를 실제 계산 코드로 돌린 결과: 홈의 흐름도와 숫자가 결과 화면과 같다.
const DEMO_PAY = calculateWage(MOCK_CASE, MOCK_EVIDENCE);
const DEMO_LAWS = new Set(DEMO_PAY.items.flatMap((i) => i.legalBasis));

/** 법 이름별로 묶은 조문 (laws.json 순서 유지) */
const LAW_GROUPS = [...new Set(LAW_ARTICLES.map((a) => a.law))].map((law) => ({
  law,
  articles: LAW_ARTICLES.filter((a) => a.law === law),
}));

export default function Home() {
  const router = useRouter();
  const { loadDemo, reset } = useCase();

  const start = (demo: boolean) => {
    if (demo) loadDemo();
    else reset();
    router.push("/consult");
  };

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Logo />
            <nav className="hidden items-center gap-6 text-[13px] text-muted-foreground md:flex">
              <a href="#features" className="transition-colors hover:text-foreground">서비스</a>
              <a href="#flow" className="transition-colors hover:text-foreground">계산 과정</a>
              <a href="#laws" className="transition-colors hover:text-foreground">법 조문</a>
              <a href="#how" className="transition-colors hover:text-foreground">진행 방법</a>
              <button type="button" onClick={() => start(true)} className="transition-colors hover:text-foreground">
                예시 사례
              </button>
            </nav>
          </div>
          <button
            type="button"
            onClick={() => start(false)}
            className="h-8 rounded-lg bg-foreground px-3.5 text-[13px] font-medium text-background transition-opacity hover:opacity-85"
          >
            상담 시작
          </button>
        </div>
      </header>

      {/* 히어로 */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1fr_440px] lg:pt-24 lg:pb-28">
        <div className="flex flex-col items-start gap-5">
          <span className="rounded-full border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground">
            임금체불 상담 도우미
          </span>
          <h1 className="text-[34px] leading-[1.25] font-bold tracking-[-0.035em] text-foreground sm:text-[44px]">
            못 받은 월급,
            <br />
            <span className="text-primary">얼마를 어떻게</span> 받을지
            <br />
            정리해 드려요
          </h1>
          <p className="max-w-md text-[15px] leading-relaxed text-muted-foreground">
            흩어진 카톡과 문자 속 증거를 모아 받을 돈을 계산하고, 노동청에 낼 진정서 초안까지 만들어요.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => start(false)}
              className="group inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
            >
              무료로 상담 시작
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => start(true)}
              className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
            >
              예시 사례 보기
            </button>
          </div>
          <Disclaimer className="mt-2 max-w-md" />
        </div>

        {/* 결과 미리보기 */}
        <div className="relative mx-auto w-full max-w-[440px]">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[0_24px_48px_-24px_rgb(0_0_0/0.15)]">
            <div className="flex items-center gap-3">
              <Penguin className="w-14 shrink-0" bubble="none" />
              <div>
                <p className="text-xs text-muted-foreground">행복분식 · 2026. 9. 2. – 12. 5.</p>
                <p className="text-sm font-semibold text-foreground">받아야 할 돈</p>
              </div>
            </div>
            <p className="mt-4 text-[32px] font-bold tracking-tight text-foreground tabular-nums">3,947,143원</p>
            <dl className="mt-4 divide-y divide-border border-t border-border text-[13px]">
              {[
                ["기본급", "3,732,143원"],
                ["주휴수당", "715,000원"],
                ["받은 금액", "− 500,000원"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium text-foreground tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <ul className="mt-3 flex flex-col gap-1.5 rounded-lg bg-secondary p-3 text-xs text-secondary-foreground">
              {["카톡에서 시급 약속 메시지 발견", "지급을 미룬 대화 2건 정리", "진정서 초안 PDF 완성"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check className="size-3.5 text-primary" strokeWidth={2.5} /> {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 기능 */}
      <section id="features" className="border-t border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-[13px] font-semibold text-primary">서비스</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">혼자서도 대응할 수 있도록</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            아르바이트생, 계약직, 영세 사업장 직원이 상담부터 서류까지 한 곳에서 끝낼 수 있어요.
          </p>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title}>
                <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <f.icon className="size-[18px]" />
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-foreground">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 계산 과정 */}
      <section id="flow" className="scroll-mt-14 border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-[13px] font-semibold text-primary">계산 과정</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">카톡 대화가 받을 돈이 되기까지</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            예시 사례({MOCK_CASE.workplace})를 실제 계산 그대로 보여 드려요. 모든 금액에는 근거가 된 증거와 법 조문이 이어져 있어요.
          </p>

          <ol className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
            {[
              { value: `${MOCK_SOURCES.length}개`, label: "올린 카톡 대화" },
              { value: `${MOCK_EVIDENCE.length}건`, label: "AutoRAG가 찾은 증거" },
              { value: `${DEMO_LAWS.size}개`, label: `법 조문 ${LAW_ARTICLES.length}개 중 적용` },
              { value: won(DEMO_PAY.unpaid), label: "받아야 할 돈" },
            ].map((s, i) => (
              <li key={s.label} className="relative bg-card p-5">
                <span className="text-xs font-semibold text-muted-foreground tabular-nums">{i + 1}</span>
                <p className="mt-2 text-xl font-bold tracking-tight text-foreground tabular-nums">{s.value}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{s.label}</p>
                {i < 3 && (
                  <ArrowRight
                    aria-hidden
                    className="absolute top-1/2 -right-2.5 z-10 hidden size-5 -translate-y-1/2 rounded-full border border-border bg-background p-0.5 text-muted-foreground lg:block"
                  />
                )}
              </li>
            ))}
          </ol>

          <div className="mt-6 rounded-xl border border-border bg-card p-5 sm:p-6">
            <CalcFlow pay={DEMO_PAY} evidence={MOCK_EVIDENCE} />
          </div>
        </div>
      </section>

      {/* 법 조문 */}
      <section id="laws" className="scroll-mt-14 border-t border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-[13px] font-semibold text-primary">법 조문</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            AI 기억이 아니라, 저장해 둔 법 조문으로 답해요
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {LAWS_SOURCE}에서 가져온 조문 {LAW_ARTICLES.length}개를 원문 그대로 저장해 두고, 상담·계산·진정서의 모든 법적 설명은
            이 중 하나를 근거로 달아요. 관련 조문은 AutoRAG Agent가 찾아요.
          </p>
          <div className="mt-10 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {LAW_GROUPS.map((g) => (
              <article key={g.law} className="rounded-xl border border-border bg-background p-4">
                <h3 className="flex items-baseline justify-between text-[15px] font-semibold text-foreground">
                  {g.law}
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">{g.articles.length}개</span>
                </h3>
                <ul className="mt-3 flex flex-col gap-0.5">
                  {g.articles.map((a) => (
                    <li key={a.id}>
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                        title={a.text}
                        className="group flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors hover:bg-secondary"
                      >
                        <span className="shrink-0 font-medium text-foreground tabular-nums">
                          {a.article || a.id}
                        </span>
                        <span className="truncate text-muted-foreground">{a.title}</span>
                        {DEMO_LAWS.has(a.id) && (
                          <span className="shrink-0 rounded bg-accent px-1.5 py-px text-[10px] font-semibold text-accent-foreground">
                            예시에 적용
                          </span>
                        )}
                        <ExternalLink className="ml-auto size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      </a>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">조문 기준일 {LAWS_FETCHED_AT} · 조문을 누르면 {LAWS_SOURCE} 원문이 열려요</p>
        </div>
      </section>

      {/* 진행 방법 */}
      <section id="how" className="border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-[13px] font-semibold text-primary">진행 방법</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">상담부터 진정서까지, 네 단계</h2>
          <ol className="mt-10 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="bg-card p-5">
                <span className="text-xs font-semibold text-muted-foreground tabular-nums">STEP {i + 1}</span>
                <h3 className="mt-2 text-[15px] font-semibold text-foreground">{s.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl bg-foreground px-6 py-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-[15px] font-semibold text-background">지금 바로 받을 돈을 확인해 보세요</p>
              <p className="mt-1 text-[13px] text-background/60">회원가입 없이, 기록은 이 브라우저에만 남아요.</p>
            </div>
            <button
              type="button"
              onClick={() => start(false)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-background px-4 text-sm font-semibold text-foreground transition-opacity hover:opacity-90"
            >
              상담 시작 <ArrowRight className="size-4" />
            </button>
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-4">
            <Logo />
            <span>임금체불 신고 상담: 고용노동부 1350</span>
          </div>
          <p>© 2026 Team 지하아이돌 · AutoRAG Hackathon</p>
        </div>
      </footer>
    </div>
  );
}
