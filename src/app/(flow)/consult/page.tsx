"use client";

import { ArrowRight, AudioLines, FileText, Loader2, Mic, Search, Send, Square, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCase } from "@/components/case-provider";
import { Penguin } from "@/components/character/penguin";
import { useVoice } from "@/components/character/use-voice";
import { EvidenceCard, OriginalDialog } from "@/components/evidence-card";
import { DatePicker } from "@/components/ui/date-picker";
import { MoneyInput, Stepper, TextInput } from "@/components/ui/inputs";
import { Select } from "@/components/ui/select";
import * as api from "@/lib/api";
import {
  byDate,
  extractLocally,
  fillFromAnswer,
  GREETING,
  mergeFound,
  nextQuestion,
  searchLocally,
} from "@/lib/fallback";
import { MOCK_EVIDENCE, MOCK_SOURCES } from "@/lib/mock";
import type { CaseInfo, ChatMessage, Evidence } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CHARACTER_NAME } from "@/lib/character";
import { VOICE_PRESETS } from "@/lib/voices";

type Engine = api.SearchResult["engine"] | "local";

export default function ConsultPage() {
  const c = useCase();
  const voice = useVoice();
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [engine, setEngine] = useState<Engine | null>(null);
  /** 서버가 AutoRAG 로 내 카카오톡을 직접 검색할 수 있다 (macOS + AUTORAG_KAKAO=1) */
  const [kakao, setKakao] = useState(false);
  const [searchedKakao, setSearchedKakao] = useState(false);
  const [opened, setOpened] = useState<Evidence | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const messages: ChatMessage[] = c.messages.length ? c.messages : [{ role: "assistant", content: GREETING }];

  // AutoRAG 를 미리 띄워 첫 "증거 자동 찾기"가 느리지 않게
  useEffect(() => {
    api.warmUpSearch().then((s) => setKakao(!!s?.kakao));
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, thinking]);

  async function reply(text: string, history: ChatMessage[]) {
    c.setMessages([...history, { role: "assistant", content: text }]);
    await voice.say(text);
  }

  /** 상담 한 턴: /api/chat 이 답변과 갱신된 caseInfo 를 함께 준다. */
  async function handleUser(text: string) {
    const t = text.trim();
    if (!t) return;
    setNotice(null);
    const history: ChatMessage[] = [...messages, { role: "user", content: t }];
    c.setMessages(history);
    setThinking(true);
    let answer: string;
    try {
      const r = await api.chat(history, c.caseInfo);
      c.replaceCaseInfo(r.caseInfo);
      answer = r.message;
    } catch (e) {
      console.warn("[chat] API 실패, 정해진 질문으로 대체:", e);
      const next = fillFromAnswer(c.caseInfo, t);
      c.replaceCaseInfo(next);
      answer = nextQuestion(next);
    }
    setThinking(false);
    await reply(answer, history);
  }

  async function toggleMic() {
    if (voice.listening) return voice.stopListening();
    try {
      const text = await voice.startListening();
      if (text) await handleUser(text);
      else setNotice("말씀을 알아듣지 못했어요. 다시 말하거나 아래에 입력해 주세요.");
    } catch {
      setNotice("마이크를 쓸 수 없어요. 브라우저 마이크 권한을 확인해 주세요.");
    }
  }

  /** 업로드: /api/extract 가 원문과 증거를 돌려준다. 이미지는 미리보기 URL 을 붙인다. */
  async function onFiles(list: FileList | null) {
    const files = list ? [...list] : [];
    if (!files.length) return;
    setUploading(true);
    setNotice(null);
    try {
      const r = await api.extract(files, c.caseInfo);
      const sources = r.sources.map((s, i) =>
        s.type === "image" && files[i]?.type.startsWith("image/")
          ? { ...s, previewUrl: URL.createObjectURL(files[i]) }
          : s,
      );
      c.addSources(sources, r.evidence);
    } catch (e) {
      console.warn("[extract] API 실패, 브라우저에서 읽기:", e);
      const local = await Promise.all(files.map(extractLocally));
      c.addSources(
        local.map((l) => l.source),
        local.flatMap((l) => l.evidence),
      );
      setNotice("증거 분석 서버에 연결하지 못해 기본 방식으로 읽었어요.");
    } finally {
      setUploading(false);
    }
  }

  /** 증거 자동 찾기: AutoRAG Agent(/api/search) → 기존 카드와 맞춰 "찾음" 표시 */
  async function findEvidence() {
    setSearching(true);
    let speech: string;
    try {
      const r = await api.search(c.sources, c.caseInfo);
      const { ids, added } = mergeFound(c.evidence, r.evidence);
      const newSources = (r.sources ?? []).filter((s) => !c.sources.some((o) => o.id === s.id));
      if (newSources.length) c.addSources(newSources, added);
      else if (added.length) c.addEvidence(added);
      c.setFoundIds(ids);
      setEngine(r.engine);
      setSearchedKakao(!!r.kakao);
      speech = r.speech;
    } catch (e) {
      console.warn("[search] API 실패, 기본 검색:", e);
      const r = searchLocally(c.evidence);
      c.setFoundIds(r.ids);
      setEngine("local");
      setSearchedKakao(false);
      speech = r.speech;
    }
    setSearching(false);
    await reply(speech, messages);
  }

  const busy = thinking || voice.speaking;
  const evidence = [...c.evidence].sort(byDate);
  const sourceOf = (e: Evidence) => c.sources.find((s) => s.id === e.sourceId);
  const ci = c.caseInfo;
  const factsReady = !!(ci.hourlyWage && ci.weeklyHours && ci.startDate && ci.endDate);

  return (
    <div className="grid lg:h-[calc(100dvh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
      {/* 왼쪽: 듀와 대화 (화면 전체) */}
      <section className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col lg:h-auto">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
            <span className="text-[13px] font-medium text-foreground">{CHARACTER_NAME}와 상담 중</span>
          </div>
          <div className="flex items-center gap-1.5">
            <AudioLines className="size-3.5 text-muted-foreground" />
            <Select
              aria-label={`${CHARACTER_NAME} 목소리`}
              className="h-8 w-40 text-[13px]"
              value={voice.preset}
              onChange={voice.setPreset}
              options={VOICE_PRESETS.map((p) => ({ value: p.id, label: p.label, hint: p.hint }))}
            />
          </div>
        </div>

        <div ref={logRef} className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
          <div className="mx-auto flex w-full max-w-2xl flex-col">
            {/* 듀 */}
            <div className="flex flex-col items-center pt-2 pb-6">
              <Penguin
                className="w-[min(180px,22dvh)]"
                analyser={voice.analyser}
                speaking={voice.speaking}
                caption={
                  uploading
                    ? "올려 주신 파일을 꼼꼼히 읽는 중이에요!"
                    : searching
                      ? "기록을 뒤져 보는 중… 조금만 기다려 주세요!"
                      : undefined
                }
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {voice.listening
                  ? "듣고 있어요. 다 말하면 마이크를 다시 눌러 주세요"
                  : voice.speaking
                    ? `${CHARACTER_NAME}가 말하는 중…`
                    : "마이크를 누르고 말하거나, 아래에 입력해 주세요"}
              </p>
            </div>

            {/* 대화 */}
            <div className="flex flex-col gap-3 pb-6">
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <div
                    key={i}
                    className="max-w-[80%] self-end rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-white"
                  >
                    {m.content}
                  </div>
                ) : (
                  <div key={i} className="flex max-w-[85%] items-start gap-2.5 self-start">
                    <PenguinAvatar />
                    <div className="rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-2.5 text-[15px] leading-relaxed text-foreground">
                      {m.content}
                    </div>
                  </div>
                ),
              )}
              {thinking && (
                <div className="flex items-start gap-2.5 self-start">
                  <PenguinAvatar />
                  <div className="flex h-[42px] items-center gap-1 rounded-2xl rounded-tl-sm border border-border bg-card px-4">
                    {[0, 150, 300].map((d) => (
                      <span
                        key={d}
                        className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50"
                        style={{ animationDelay: `${d}ms` }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 입력 */}
        <div className="px-4 pb-4 sm:px-6">
          <div className="mx-auto w-full max-w-2xl">
            {notice && <p className="mb-2 text-center text-xs text-destructive">{notice}</p>}
            <form
              className="flex items-center gap-1.5 rounded-xl border border-input bg-card p-1.5 pl-4 shadow-[0_4px_16px_-8px_rgb(0_0_0/0.1)] transition focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/15"
              onSubmit={(e) => {
                e.preventDefault();
                const t = input;
                setInput("");
                handleUser(t);
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={voice.listening ? "듣고 있어요…" : `${CHARACTER_NAME}에게 메시지 보내기`}
                className="h-10 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/70"
              />
              <button
                type="button"
                onClick={toggleMic}
                disabled={thinking}
                aria-label={voice.listening ? "말하기 끝" : "말하기 시작"}
                className={cn(
                  "relative grid size-10 place-items-center rounded-lg transition-colors disabled:opacity-50",
                  voice.listening
                    ? "bg-destructive text-white"
                    : "bg-accent text-accent-foreground hover:bg-accent/70",
                )}
              >
                {voice.listening && (
                  <span className="absolute inset-0 animate-ping rounded-lg bg-destructive/25" aria-hidden />
                )}
                {voice.listening ? <Square className="relative size-3.5 fill-current" /> : <Mic className="size-[18px]" />}
              </button>
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="보내기"
                className="grid size-10 place-items-center rounded-lg bg-primary text-white transition disabled:bg-secondary disabled:text-muted-foreground"
              >
                {thinking ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </button>
            </form>
            <p className="mt-2 text-center text-[11px] text-muted-foreground/70">
              음성 {voice.ttsEngine === "qwen" ? "Qwen TTS" : "브라우저 대체"} · 인식{" "}
              {voice.asrEngine === "qwen" ? "Qwen ASR" : "브라우저 대체"}
            </p>
          </div>
        </div>
      </section>

      {/* 오른쪽: 상담 내용 + 증거 */}
      <aside className="flex min-h-0 flex-col border-t border-border bg-card lg:border-t-0 lg:border-l">
        <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          <FactsPanel />

          <section className="px-5 py-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">증거</h2>
              <span className="text-xs text-muted-foreground">
                파일 {c.sources.length} · 증거 {evidence.length}
              </span>
            </div>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                onFiles(e.dataTransfer.files);
              }}
              className={cn(
                "flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-4 text-sm transition-colors disabled:opacity-60",
                dragging ? "border-primary bg-accent" : "border-input bg-secondary/50 hover:border-foreground/25 hover:bg-secondary",
              )}
            >
              {uploading ? (
                <Loader2 className="mb-1 size-4 animate-spin text-muted-foreground" />
              ) : (
                <Upload className="mb-1 size-4 text-muted-foreground" />
              )}
              <span className="text-[13px] font-medium text-foreground">
                {uploading ? `${CHARACTER_NAME}가 증거를 읽는 중…` : "카톡 내보내기 .txt, 급여 문자, 근무표 사진"}
              </span>
              <span className="text-[11px] text-muted-foreground">끌어다 놓거나 눌러서 올리기 · 사진은 Qwen이 글자를 읽어요</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".txt,text/plain,image/*"
              hidden
              onChange={(e) => {
                onFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {c.sources.length === 0 && (
              <button
                type="button"
                className="mt-2 w-full text-center text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                onClick={() => c.addSources(MOCK_SOURCES, MOCK_EVIDENCE)}
              >
                예시 카톡 불러오기
              </button>
            )}
            {c.sources.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {c.sources.map((s) => (
                  <li key={s.id} className="flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-[11px] text-secondary-foreground">
                    <FileText className="size-3" /> {s.name}
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={findEvidence}
              disabled={(c.sources.length === 0 && !kakao) || searching || uploading || busy}
              className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-card text-[13px] font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
            >
              {searching ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
              {kakao ? "내 카톡에서 증거 자동 찾기" : "내 기록에서 증거 자동 찾기"}
            </button>
            {engine && (
              <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                {searchedKakao
                  ? "AutoRAG Agent가 내 카카오톡에서 찾았어요"
                  : engine === "autorag-ts" || engine === "autorag-cli"
                  ? "AutoRAG Agent로 찾았어요"
                  : engine === "keyword"
                    ? "키워드 검색으로 찾았어요 (AutoRAG 미설치)"
                    : "기본 검색으로 찾았어요 (서버 미연결)"}
              </p>
            )}

            {evidence.length > 0 && (
              <div className="mt-3 flex flex-col gap-2">
                {evidence.map((ev) => (
                  <EvidenceCard
                    key={ev.id}
                    ev={ev}
                    source={sourceOf(ev)}
                    found={c.foundIds.includes(ev.id)}
                    onOpen={() => setOpened(ev)}
                    onRemove={() => c.removeEvidence(ev.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* 하단 고정 CTA */}
        <div className="border-t border-border p-4">
          <Link
            href={factsReady ? "/result" : "#"}
            aria-disabled={!factsReady}
            className={cn(
              "group flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary/90",
              !factsReady && "pointer-events-none bg-secondary text-muted-foreground",
            )}
          >
            받을 돈 계산하기 <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          {!factsReady && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              근무 기간, 시급, 주당 시간을 알려 주시면 계산할 수 있어요.
            </p>
          )}
        </div>
      </aside>

      <OriginalDialog ev={opened} source={opened ? sourceOf(opened) : undefined} onClose={() => setOpened(null)} />
    </div>
  );
}

function PenguinAvatar() {
  return (
    <span className="relative mt-0.5 size-8 shrink-0 overflow-hidden rounded-full border border-border bg-secondary">
      <Image src="/character/base.webp" alt="" fill unoptimized className="scale-[1.5] object-cover object-[50%_30%]" />
    </span>
  );
}

/** /api/chat 이 필수로 묻는 항목 (route 의 REQUIRED 와 같은 순서) */
const REQUIRED: (keyof CaseInfo)[] = ["workplace", "startDate", "endDate", "hourlyWage", "weeklyHours", "paidAmount"];

const YES_NO_UNKNOWN = (yes: string, no: string) => [
  { value: "yes", label: yes },
  { value: "no", label: no },
  { value: "unknown", label: "잘 모르겠어요" },
];
const toChoice = (v?: boolean) => (v === true ? "yes" : v === false ? "no" : null);
const fromChoice = (v: string) => (v === "yes" ? true : v === "no" ? false : undefined);

function FactsPanel() {
  const { caseInfo: ci, setCaseInfo: set } = useCase();
  const filled = REQUIRED.filter((k) => ci[k] !== undefined && ci[k] !== "").length;

  return (
    <section className="px-5 py-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">상담 내용</h2>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-1 w-14 overflow-hidden rounded-full bg-secondary">
            <span
              className="block h-full rounded-full bg-primary transition-all"
              style={{ width: `${(filled / REQUIRED.length) * 100}%` }}
            />
          </span>
          {filled}/{REQUIRED.length}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3">
        <Field label="근무지" wide>
          <TextInput value={ci.workplace ?? ""} onChange={(v) => set({ workplace: v || undefined })} placeholder="예: 행복분식" />
        </Field>
        <Field label="하던 일">
          <TextInput value={ci.jobType ?? ""} onChange={(v) => set({ jobType: v || undefined })} placeholder="예: 홀 서빙" />
        </Field>
        <Field label="사장님">
          <TextInput value={ci.employer ?? ""} onChange={(v) => set({ employer: v || undefined })} placeholder="이름" />
        </Field>
        <Field label="시작일">
          <DatePicker aria-label="시작일" value={ci.startDate ?? ""} onChange={(v) => set({ startDate: v || undefined })} max={ci.endDate} />
        </Field>
        <Field label="마지막 날">
          <DatePicker aria-label="마지막 날" value={ci.endDate ?? ""} onChange={(v) => set({ endDate: v || undefined })} min={ci.startDate} />
        </Field>
        <Field label="시급">
          <MoneyInput value={ci.hourlyWage ?? null} onChange={(v) => set({ hourlyWage: v ?? undefined })} placeholder="10,320" />
        </Field>
        <Field label="이미 받은 돈">
          <MoneyInput value={ci.paidAmount ?? null} onChange={(v) => set({ paidAmount: v ?? undefined })} placeholder="모름" />
        </Field>
        <Field label="주당 근무시간">
          <Stepper value={ci.weeklyHours ?? 0} onChange={(v) => set({ weeklyHours: v || undefined })} suffix="시간" />
        </Field>
        <Field label="주 근무일수">
          <Stepper value={ci.weeklyDays ?? 0} onChange={(v) => set({ weeklyDays: v || undefined })} max={7} suffix="일" />
        </Field>
        <Field label="직원 수">
          <Select
            aria-label="직원 수"
            value={toChoice(ci.fivePlusEmployees)}
            onChange={(v) => set({ fivePlusEmployees: fromChoice(v) })}
            options={YES_NO_UNKNOWN("5명 이상", "5명 미만")}
            placeholder="선택"
          />
        </Field>
        <Field label="지금도 근무 중">
          <Select
            aria-label="지금도 근무 중"
            value={toChoice(ci.stillEmployed)}
            onChange={(v) => set({ stillEmployed: fromChoice(v) })}
            options={YES_NO_UNKNOWN("네, 일하는 중", "아니요, 그만뒀어요")}
            placeholder="선택"
          />
        </Field>
      </div>
    </section>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-col gap-1", wide && "col-span-2")}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}
