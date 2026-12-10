import type { CaseInfo, Evidence, EvidenceSource } from "./types";

// 데모용 가짜 사례 (samples/kakao-sample.txt 와 같은 대화). 실제 인물·사업장과 무관합니다.
export const MOCK_KAKAO = `행복분식 사장님 님과 카카오톡 대화
저장한 날짜 : 2026-12-09 21:10:22

--------------- 2026년 9월 1일 월요일 ---------------
[사장님] [오전 10:02] 하경씨 내일부터 나오면 돼요
[사장님] [오전 10:03] 시급은 11000원으로 할게요
[나] [오전 10:05] 네 감사합니다! 몇 시까지 가면 될까요?
[사장님] [오전 10:06] 평일 오후 5시부터 10시까지 주 5일이요
--------------- 2026년 10월 10일 금요일 ---------------
[나] [오후 11:20] 사장님 9월 월급이 아직 안 들어와서요ㅠ
[사장님] [오후 11:45] 이번 달 가게가 어려워서 다음 달에 같이 줄게요
--------------- 2026년 11월 10일 화요일 ---------------
[나] [오후 9:01] 사장님 9월, 10월 급여 언제 주시나요?
[사장님] [오후 9:30] 일단 50만원 보냈어요 나머지는 조금만 기다려요
--------------- 2026년 12월 5일 토요일 ---------------
[나] [오후 2:14] 저 이번 주까지만 일할게요. 남은 급여 정산 부탁드려요
[사장님] [오후 2:40] 알겠어요 정리되면 줄게
그때 연락할게요`;

export const MOCK_CASE: CaseInfo = {
  workplace: "행복분식",
  employer: "최행복",
  jobType: "주방 보조",
  startDate: "2026-09-02",
  endDate: "2026-12-05",
  hourlyWage: 11000,
  weeklyHours: 25,
  weeklyDays: 5,
  paidAmount: 500000,
  fivePlusEmployees: false,
  stillEmployed: false,
};

const SRC = { id: "demo-kakao", name: "KakaoTalk_행복분식.txt" };

export const MOCK_SOURCES: EvidenceSource[] = [{ ...SRC, type: "kakao", text: MOCK_KAKAO }];

export const MOCK_EVIDENCE: Evidence[] = [
  {
    id: "demo-promise",
    sourceId: SRC.id,
    sourceName: SRC.name,
    kind: "wage_promise",
    date: "2026-09-01",
    amount: 11000,
    summary: "시급 11,000원 약속",
    quote: "시급은 11000원으로 할게요",
    line: 6,
  },
  {
    id: "demo-hours",
    sourceId: SRC.id,
    sourceName: SRC.name,
    kind: "work_record",
    date: "2026-09-01",
    summary: "평일 17–22시, 주 5일 근무",
    quote: "평일 오후 5시부터 10시까지 주 5일이요",
    line: 8,
  },
  {
    id: "demo-delay",
    sourceId: SRC.id,
    sourceName: SRC.name,
    kind: "unpaid",
    date: "2026-10-10",
    summary: "9월 급여 미지급, 지급 미룸",
    quote: "이번 달 가게가 어려워서 다음 달에 같이 줄게요",
    line: 11,
  },
  {
    id: "demo-partial",
    sourceId: SRC.id,
    sourceName: SRC.name,
    kind: "payment",
    date: "2026-11-10",
    amount: 500000,
    summary: "일부 입금 50만원",
    quote: "일단 50만원 보냈어요 나머지는 조금만 기다려요",
    line: 14,
  },
  {
    id: "demo-settle",
    sourceId: SRC.id,
    sourceName: SRC.name,
    kind: "unpaid",
    date: "2026-12-05",
    summary: "퇴사 후 정산 미룸",
    quote: "알겠어요 정리되면 줄게",
    line: 17,
  },
];
