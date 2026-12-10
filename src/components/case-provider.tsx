"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { CHARACTER_NAME } from "@/lib/character";
import { MOCK_CASE, MOCK_EVIDENCE, MOCK_SOURCES } from "@/lib/mock";
import type { CaseInfo, ChatMessage, ComplaintDraft, Evidence, EvidenceSource } from "@/lib/types";

type Party = ComplaintDraft["complainant"];

type CaseState = {
  caseInfo: CaseInfo;
  sources: EvidenceSource[];
  evidence: Evidence[];
  messages: ChatMessage[];
  /** 증거 자동 찾기가 고른 카드 */
  foundIds: string[];
  complaint: ComplaintDraft | null;
  complainant: Party;
};

type CaseApi = CaseState & {
  /** localStorage 를 읽고 난 뒤 true */
  ready: boolean;
  setCaseInfo: (c: Partial<CaseInfo>) => void;
  replaceCaseInfo: (c: CaseInfo) => void;
  addSources: (s: EvidenceSource[], e: Evidence[]) => void;
  addEvidence: (e: Evidence[]) => void;
  removeEvidence: (id: string) => void;
  setMessages: (m: ChatMessage[]) => void;
  setFoundIds: (ids: string[]) => void;
  setComplaint: (c: ComplaintDraft | null) => void;
  setComplainant: (p: Partial<Party>) => void;
  loadDemo: () => void;
  reset: () => void;
};

const KEY = "dueprint:case:v2";

const EMPTY: CaseState = {
  caseInfo: {},
  sources: [],
  evidence: [],
  messages: [],
  foundIds: [],
  complaint: null,
  complainant: { name: "", phone: "", address: "" },
};

const Ctx = createContext<CaseApi | null>(null);

export function CaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CaseState>(EMPTY);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) {
        const parsed = { ...EMPTY, ...JSON.parse(saved) } as CaseState;
        // 이름이 펭이였을 때 저장된 대화도 지금 이름으로 보여 준다 (대화 기록이 /api/chat 에도 가므로)
        parsed.messages = parsed.messages.map((m) => ({ ...m, content: m.content.replaceAll("펭이", CHARACTER_NAME) }));
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate once from localStorage
        setState(parsed);
      }
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    // 이미지 미리보기 blob: URL 은 새로고침하면 사라지므로 저장하지 않는다.
    const sources = state.sources.map(({ previewUrl, ...s }) =>
      previewUrl?.startsWith("blob:") ? s : { ...s, previewUrl },
    );
    localStorage.setItem(KEY, JSON.stringify({ ...state, sources }));
  }, [state, ready]);

  const api: CaseApi = {
    ...state,
    ready,
    setCaseInfo: (c) => setState((s) => ({ ...s, caseInfo: { ...s.caseInfo, ...c } })),
    replaceCaseInfo: (caseInfo) => setState((s) => ({ ...s, caseInfo })),
    addSources: (src, ev) =>
      setState((s) => ({ ...s, sources: [...s.sources, ...src], evidence: [...s.evidence, ...ev] })),
    addEvidence: (e) => setState((s) => ({ ...s, evidence: [...s.evidence, ...e] })),
    removeEvidence: (id) =>
      setState((s) => ({
        ...s,
        evidence: s.evidence.filter((e) => e.id !== id),
        foundIds: s.foundIds.filter((f) => f !== id),
      })),
    setMessages: (messages) => setState((s) => ({ ...s, messages })),
    setFoundIds: (foundIds) => setState((s) => ({ ...s, foundIds })),
    setComplaint: (complaint) => setState((s) => ({ ...s, complaint })),
    setComplainant: (p) => setState((s) => ({ ...s, complainant: { ...s.complainant, ...p } })),
    loadDemo: () =>
      setState((s) => ({
        ...s,
        caseInfo: MOCK_CASE,
        sources: MOCK_SOURCES,
        evidence: MOCK_EVIDENCE,
        foundIds: [],
        complaint: null,
      })),
    reset: () => setState(EMPTY),
  };

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useCase() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCase must be used inside <CaseProvider>");
  return v;
}
