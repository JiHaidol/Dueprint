// Shared data shapes between the UI (app/, components/) and the API routes.
// Dates are ISO "YYYY-MM-DD" strings, amounts are KRW integers.

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** What the 상담 도우미 has learned so far. Every field is optional until asked. */
export type CaseInfo = {
  workplace?: string;
  employer?: string;
  jobType?: string;
  startDate?: string;
  endDate?: string;
  /** 약속한 시급 (원) */
  hourlyWage?: number;
  /** 1주 소정근로시간 */
  weeklyHours?: number;
  /** 1주 근무일수 */
  weeklyDays?: number;
  /** 지금까지 실제로 받은 총액 (원) */
  paidAmount?: number;
  /** 상시 근로자 5인 이상 사업장 여부 (가산수당 적용 판단) */
  fivePlusEmployees?: boolean;
  stillEmployed?: boolean;
  notes?: string;
};

export type SourceType = "kakao" | "image" | "text";

/** An uploaded file, normalised to text so it can be searched and cited. */
export type EvidenceSource = {
  id: string;
  name: string;
  type: SourceType;
  /** Plain text: KakaoTalk export as-is, or the transcript read from an image. */
  text: string;
  /** Object URL / data URL the UI can open to show the original. Set by the client. */
  previewUrl?: string;
};

export type EvidenceKind =
  | "wage_promise" // 시급·월급 약속
  | "work_record" // 출근·근무시간 기록
  | "payment" // 실제 받은 돈
  | "unpaid" // 미지급·지연 관련 대화
  | "other";

export type Evidence = {
  id: string;
  sourceId: string;
  sourceName: string;
  kind: EvidenceKind;
  date?: string;
  amount?: number;
  hours?: number;
  /** One-line description shown on the card. */
  summary: string;
  /** Exact excerpt from the source, used as the citation. */
  quote: string;
  /** 1-based line in EvidenceSource.text, so the card can jump to the original. */
  line?: number;
};

export type TimelineItem = {
  id: string;
  date: string;
  title: string;
  kind: EvidenceKind;
  evidenceIds: string[];
};

export type WageLineItem = {
  label: string;
  /** Human-readable formula, e.g. "120시간 × 11,000원". */
  formula: string;
  amount: number;
  /** Evidence backing this line, highlighted while the character explains it. */
  evidenceIds: string[];
  /** 법 조문 ids (LawArticle.id) this line rests on, e.g. "근로기준법 제55조". */
  legalBasis: string[];
};

export type WageCalculation = {
  items: WageLineItem[];
  totalDue: number;
  paid: number;
  unpaid: number;
  notes: string[];
};

export type ComplaintDraft = {
  title: string;
  complainant: { name: string; phone: string; address: string };
  respondent: { name: string; workplace: string; address: string };
  /** 진정 취지 */
  purpose: string;
  /** 진정 내용 (본문) */
  body: string;
  evidenceList: string[];
  calculation: WageCalculation;
  /** 진정서가 인용한 법 조문 (원문 + 출처 링크), 진정서 끝 "관련 법령"에 표시 */
  legalBasis: LawArticle[];
  /** 진정 이후 할 일 안내 (각 문장 끝에 근거 조문 id) */
  nextSteps: string[];
  disclaimer: string;
};

/** One 법 조문 (or 공식 고시) from src/data/laws.json, text verbatim from law.go.kr. */
export type LawArticle = {
  /** e.g. "근로기준법 제36조" */
  id: string;
  law: string;
  article: string;
  title: string;
  text: string;
  effectiveDate: string;
  url: string;
};

export type ApiError = { error: string };
