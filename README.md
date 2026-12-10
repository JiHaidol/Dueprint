<div align="center">

<img src="src/app/icon.svg" alt="Dueprint 로고" width="88" />

# Dueprint

**일한 돈, 못 받았나요? 얼마를, 어떤 근거로, 어디에 청구할지 정리해 드려요.**

말로 하는 상담 → 증거 자동 찾기 → 받을 돈 계산 → 노동청 진정서 초안까지

### 🌐 [dueprint.vercel.app](https://dueprint.vercel.app) 에서 바로 써 보세요

<br />

[![Vercel](https://img.shields.io/badge/Vercel-deployed-000000?logo=vercel&logoColor=white)](https://dueprint.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Qwen](https://img.shields.io/badge/Qwen-API-5E6DE2)
![AutoRAG Agent](https://img.shields.io/badge/AutoRAG-Agent-5E6DE2)

<sub>AutoRAG 해커톤 · 자유 아이디어 트랙 · 팀 지하아이돌</sub>

</div>

> [!IMPORTANT]
> Dueprint는 입력한 내용과 법 조문을 바탕으로 초안을 만들어 주는 도구이며 **법률 자문이 아닙니다.**
> 제출 전에는 고용노동부 고객상담센터(국번 없이 **1350**)나 대한법률구조공단(**132**)에서 확인하세요.

<br />

## 목차

- [해결할 문제](#-해결할-문제)
- [주요 기능](#-주요-기능)
- [서비스 흐름](#-서비스-흐름)
- [사용 모델](#-사용-모델)
- [AutoRAG Agent 사용 위치](#-autorag-agent-사용-위치)
- [법 조문 데이터와 계산 규칙](#%EF%B8%8F-법-조문-데이터와-계산-규칙)
- [아키텍처](#%EF%B8%8F-아키텍처)
- [배포](#-배포)
- [실행 방법](#-실행-방법)
- [API](#-api)
- [폴더 구조](#-폴더-구조)
- [문제 해결](#%EF%B8%8F-문제-해결)
- [한계와 확장 방향](#-한계와-확장-방향)
- [팀](#-팀)

<br />

## 📌 해결할 문제

2025년 한 해 동안 **26만 2,304명**이 임금을 받지 못했고, 신고된 체불액은 **약 2조 679억 원**으로 3년 연속 늘었습니다.
<sub>출처: 고용노동부 자료, [경향신문 2026-02-20 보도](https://www.khan.co.kr/article/202602200600041)</sub>

체불을 겪은 사람이 실제로 돈을 받기까지는 세 가지 벽이 있습니다.

| 벽 | 실제로 겪는 일 |
|---|---|
| 💸 **얼마인지 모름** | 주휴수당, 최저임금, 연장근로 가산까지 따지면 못 받은 금액을 정확히 계산하기 어렵다 |
| 🗂️ **증거가 흩어짐** | 시급 약속은 카톡에, 입금 내역은 문자에, 근무시간은 메모에 흩어져 있다 |
| 📝 **진정서가 어려움** | 노동청 진정서에 무엇을, 어떤 법을 근거로 써야 할지 몰라 포기한다 |

**대상 사용자**: 아르바이트생, 계약직, 영세 사업장 직원 등 일한 돈을 받지 못한 성인 근로자

<br />

## ✨ 주요 기능

| | 기능 | 설명 |
|---|---|---|
| 🎙️ | **말로 하는 상담** | 상담 도우미 캐릭터 **듀**가 근무지, 기간, 시급, 받은 돈을 하나씩 물어봅니다. 음성과 텍스트 모두 가능하고, 폼을 채울 필요가 없습니다. 말하는 동안 소리 크기에 맞춰 입이 움직입니다(립싱크). |
| 📎 | **증거 올리기** | 카카오톡 대화 내보내기 `.txt`(PC·안드로이드·iOS 형식)와 급여 문자 캡처, 근무표 사진을 올리면 날짜와 금액이 들어간 증거 카드로 정리합니다. |
| 🔎 | **증거 자동 찾기** | **AutoRAG Agent**가 내 기록에서 시급 약속, 미지급 대화, 입금 내역을 찾아내고 듀가 결과를 말로 전합니다. |
| 🧮 | **받을 돈 계산** | 기본급, 주휴수당, 연장근로 가산을 항목별 공식과 **근거 조문**으로 보여 줍니다. 해마다 다른 최저임금도 반영합니다. |
| 🗓️ | **증거 타임라인** | 날짜순 증거 카드를 누르면 원본 파일의 해당 줄로 이동합니다. |
| ⚖️ | **관련 법 찾기** | 질문하면 **AutoRAG Agent**가 법 조문을 찾고, 그 조문만 근거로 쉽게 설명합니다. (`/api/law`) |
| 📄 | **진정서 초안** | 진정 취지, 진정 내용, 법적 근거, 첨부 증거 목록, 진정 후 할 일을 담은 초안을 만들고 PDF로 저장합니다. |

<br />

## 🎬 서비스 흐름

```mermaid
flowchart LR
    A["1. 상담<br/>듀와 대화"] --> B["2. 증거 올리기<br/>카톡·문자·사진"]
    B --> C["3. 자동 찾기<br/>AutoRAG"]
    C --> D["4. 받을 돈<br/>계산·타임라인"]
    D --> E["5. 진정서<br/>PDF 저장"]
```

| 단계 | 화면 | 사용하는 API |
|---|---|---|
| 1. 상담 | `/consult` | `/api/chat`, `/api/asr`, `/api/tts` |
| 2. 증거 올리기 | `/consult` | `/api/extract` |
| 3. 증거 자동 찾기 | `/consult` | `/api/search` (AutoRAG) |
| 4. 받을 돈 계산 | `/result` | `lib/wage.ts` (브라우저에서 계산) |
| 5. 진정서 | `/complaint` | `/api/complaint` (AutoRAG로 근거 조문 검색) |

<br />

## 🤖 사용 모델

| 모델 | 용도 | 쓰는 곳 |
|---|---|---|
| **qwen3.8-flash** | 상담 대화, 증거에서 날짜·금액 추출, 법 조문 설명 | `/api/chat`, `/api/extract`(텍스트), `/api/search`, `/api/law` |
| **qwen4-max** | 진정서 작성, 급여 캡처·근무표 사진 읽기 | `/api/complaint`, `/api/extract`(이미지) |
| **qwen-audio-3.1-tts-flash** | 상담 도우미 듀의 한국어 목소리 | `/api/tts` |
| **qwen-audio-3.1-asr-flash** | 사용자 음성 입력 인식 | `/api/asr` |
| Qwen3-Embedding-0.6B | AutoRAG 로컬 임베딩 (로컬 실행 시 MinSync가 내 PC에서 실행) | AutoRAG Agent 내부 |

<details>
<summary><b>모델을 쓰면서 조정한 것</b></summary>

- **Thinking 끄기**: `qwen3.8-flash`는 기본으로 thinking을 먼저 합니다. 카톡 18줄 분석에 사고 토큰을 7,308개 쓰며 91초가 걸려서, JSON 응답은 기본으로 끄고(`enable_thinking: false`) **약 5초**로 줄였습니다. 사진 읽기처럼 정확도가 더 중요한 호출만 켭니다.
- **응답 모양 검사**: JSON 모양이 틀리면(예: 참고 자료를 그대로 되돌려 줌) thinking을 켜고 한 번 다시 시도합니다.
- **음성 인식 보정**: "듀", "듀야", "주휴수당"을 최대 가중치(50) 핫워드로 넣고, 문맥 메시지를 함께 보냅니다. 보정하지 않으면 "주휴수당"이 "주요 수당", "듀야"가 "듀아"로 인식됐습니다.
- **제한 시간**: Qwen 요청은 45초, 재시도는 1번입니다. 실패하면 화면에서 브라우저 대체 기능(음성 합성·인식, 기본 진정서 양식)으로 넘어갑니다.

</details>

API 키와 Base URL은 `.env.local`에만 넣고, 저장소에는 올리지 않습니다.

<br />

## 🔎 AutoRAG Agent 사용 위치

[AutoRAG Agent](https://github.com/Marker-Inc-Korea/AutoRAG)(`@autorag/librarian`)를 **TypeScript API로 앱 안에 붙여** 두 가지 문서 묶음을 검색합니다.
로컬에서 실행하면 문서가 내 PC에서 임베딩되고 검색되므로 **개인 기록이 밖으로 나가지 않습니다.**

> [!NOTE]
> Vercel 배포판에는 AutoRAG 패키지(MinSync 로컬 엔진 포함)가 들어가지 않아, 같은 기능을 **키워드 검색**으로 제공합니다.
> AutoRAG Agent로 동작하는 모습은 [로컬 실행](#-실행-방법)에서 볼 수 있습니다. 자세한 차이는 [배포](#-배포)를 보세요.

| 어디서 | 무엇을 검색 | 검색 범위 | 코드 |
|---|---|---|---|
| 🔎 **증거 자동 찾기** (`POST /api/search`) | 사용자가 올린 카톡·문자·메모에서 시급 약속, 미지급 대화, 근무 기록, 입금 내역 | `/evidence` | [`src/app/api/search/route.ts`](src/app/api/search/route.ts) |
| ⚖️ **관련 법 찾기** (`POST /api/law`) | 질문과 관련된 법 조문 | `/laws` | [`src/app/api/law/route.ts`](src/app/api/law/route.ts) |
| 📄 **진정서 근거 조문** (`POST /api/complaint`) | 사건에 맞는 법 조문을 찾아 "법적 근거" 문단과 진정 후 안내에 인용 | `/laws` | [`src/app/api/complaint/route.ts`](src/app/api/complaint/route.ts) |
| 🔥 **워밍업** (`GET /api/search`) | 상담 화면에 들어오면 미리 인덱싱해서 첫 검색을 빠르게 | 전체 | [`src/lib/autorag.ts`](src/lib/autorag.ts) |

```mermaid
flowchart TB
    U["올린 증거<br/>카톡·문자·사진"] --> E["evidence 폴더"]
    L["법 조문 24건<br/>laws.json"] --> W["laws 폴더"]
    E --> R[("AutoRAG Agent<br/>로컬 인덱스")]
    W --> R
    R -->|"/evidence"| S["/api/search<br/>증거 찾기"]
    R -->|"/laws"| F["/api/law<br/>/api/complaint"]
    S --> Q["qwen3.8-flash<br/>증거 카드 정리"]
    F --> Q2["Qwen<br/>조문 근거로 작성"]
```

**검색 엔진 순서** (`src/lib/autorag.ts`): AutoRAG가 없거나 멈춰도 데모가 끝까지 진행되도록 했습니다.

1. **AutoRAG TypeScript API** `createAutoRAGLite()` (모델 없이 로컬 인덱싱·검색)
2. **AutoRAG CLI** `autorag lite refresh` + `autorag lite retrieve --json --scope …`
3. **키워드 검색** (앱 안에서 실행)

- 인덱싱 45초, 검색 15초 제한이 있고, 시간을 넘긴 인덱싱은 뒤에서 계속 진행합니다.
- 응답의 `engine` 값(`autorag-ts` / `autorag-cli` / `keyword`)으로 어떤 엔진이 쓰였는지 알 수 있습니다. AutoRAG로 찾으면 화면에 "AutoRAG Agent로 찾았어요"가 표시됩니다.

<br />

## ⚖️ 법 조문 데이터와 계산 규칙

모델이 기억으로 법을 말하지 않도록, **국가법령정보센터 원문**을 데이터로 넣고 그 조문만 인용하게 했습니다.

| 법령 | 조문 |
|---|---|
| 근로기준법 | 제2조(정의), 제11조(적용 범위), 제17조(근로조건의 명시), 제18조(단시간근로자), 제36조(금품 청산), 제37조(지연이자), 제43조(임금 지급), 제43조의2(체불사업주 명단 공개), 제48조(임금명세서), 제49조(임금의 시효), 제50조(근로시간), 제55조(휴일), 제56조(연장·야간·휴일 근로), 제104조(감독 기관에 대한 신고), 제107조(벌칙) |
| 근로기준법 시행령 | 제7조(적용범위), 제30조(휴일) |
| 최저임금법 | 제6조(최저임금의 효력), 제28조(벌칙) |
| 근로자퇴직급여 보장법 | 제4조, 제8조, 제9조 |
| 임금채권보장법 | 제7조(대지급금) |
| 최저임금위원회 | 연도별 최저임금: 2025년 10,030원 · 2026년 10,320원 · 2027년 10,700원 |

- 데이터: [`src/data/laws.json`](src/data/laws.json) (2026-12-10 시행 기준, 조문마다 시행일과 law.go.kr 링크 포함)
- 법이 바뀌면 `python scripts/fetch_laws.py`로 다시 받습니다.

**받을 돈 계산** ([`src/lib/wage.ts`](src/lib/wage.ts)): 모델 없이 규칙으로 계산해서, 화면·듀의 설명·진정서의 금액이 항상 같습니다.

| 항목 | 계산 | 근거 |
|---|---|---|
| 기본급 | 근무시간 × 시급. 시급이 그해 최저임금보다 낮으면 최저임금으로 계산 | 근로기준법 제43조, 최저임금법 제6조 |
| 주휴수당 | 주 15시간 이상이면 (주 근무시간 ÷ 40 × 8시간, 최대 8시간) × 시급 × 주 수 | 근로기준법 제55조, 시행령 제30조, 제18조 |
| 연장근로 가산 | 상시 5인 이상 사업장에서 주 40시간 넘는 시간 × 시급 × 0.5 | 근로기준법 제56조, 제50조, 제11조 |
| 못 받은 돈 | 받아야 할 돈 − 실제로 받은 돈 | |

> [!NOTE]
> 야간·휴일 가산수당, 퇴직금, 지연이자 금액은 계산에 넣지 않고 안내 문구로만 보여 줍니다.

<br />

## 🏗️ 아키텍처

```mermaid
flowchart TB
    subgraph Browser["브라우저"]
        UI["화면<br/>상담·결과·진정서"]
        LS[("state<br/>localStorage")]
        FB["대체 동작<br/>브라우저 음성<br/>기본 진정서"]
    end

    subgraph Server["Next.js API"]
        CHAT["/api/chat"]
        EXT["/api/extract"]
        SRCH["/api/search"]
        LAW["/api/law"]
        COMP["/api/complaint"]
        TTS["/api/tts"]
        ASR["/api/asr"]
        WAGE["wage.ts<br/>받을 돈 계산"]
    end

    subgraph Search["검색"]
        AR[("AutoRAG Agent<br/>로컬 실행")]
        KW["키워드 검색<br/>Vercel 배포판"]
        DATA["laws.json<br/>법 조문 24건"]
    end

    QWEN["Qwen API<br/>flash · max<br/>TTS · ASR"]

    UI --> CHAT & EXT & SRCH & COMP & TTS & ASR
    UI --> LS
    UI -.->|실패 시| FB
    SRCH & LAW & COMP --> AR
    SRCH & LAW & COMP -.-> KW
    DATA --> AR & KW
    COMP --> WAGE
    CHAT & EXT & SRCH & LAW & COMP & TTS & ASR --> QWEN
```

- 화면과 API는 **Vercel**에 배포되어 있고, 같은 코드를 노트북에서 로컬로도 실행할 수 있습니다.
- 데이터베이스 없이 브라우저 상태와 localStorage만 씁니다. 서버에 사용자 기록을 저장하지 않습니다.
- 검색은 로컬 실행에서는 AutoRAG Agent가, 배포판에서는 키워드 검색이 맡습니다. 둘 다 같은 API 응답 형식을 씁니다(`engine` 값만 다름).

<br />

## 🌐 배포

**서비스 주소: https://dueprint.vercel.app** (Vercel)

| | Vercel 배포판 | 로컬 실행 |
|---|---|---|
| 접속 | 브라우저로 바로 | `npm run dev` 후 `localhost:3000` |
| Qwen 모델 (상담·추출·진정서·음성) | ✅ | ✅ |
| 증거 자동 찾기 · 관련 법 찾기 | 키워드 검색 (`engine: "keyword"`) | **AutoRAG Agent** (`engine: "autorag-ts"`) |
| 작업 폴더 | 서버 임시 폴더 (`/tmp/dueprint`) | 프로젝트의 `.dueprint/` |
| 개인 기록 | 검색용 사본이 서버 임시 폴더에 잠시 저장됨 (다음 검색 때 교체·삭제) | 내 PC 밖으로 나가지 않음 (Qwen 호출 제외) |

- Vercel 서버는 프로젝트 폴더가 읽기 전용이라, 검색용 작업 폴더를 임시 폴더에 만듭니다 (`VERCEL` 환경 변수로 판단, `DUEPRINT_WORKSPACE`로 직접 지정 가능).
- Vercel 환경 변수에 `QWEN_API_KEY`, `QWEN_BASE_URL`을 넣어야 합니다. 키는 저장소에 올리지 않습니다.

<br />

## 🚀 실행 방법

### 준비물

- **Node.js 24 이상** (AutoRAG Agent 요구 사항, [`.nvmrc`](.nvmrc))
- **Qwen API 키** (DashScope, OpenAI 호환 Base URL)
- (권장) **AutoRAG Agent**: `npm install -g @autorag/librarian`
  - 설치하지 않아도 앱은 동작합니다. 이때 검색은 키워드 검색으로 대체됩니다.

### 1. 설치

```bash
git clone https://github.com/JiHaidol/Dueprint.git
cd Dueprint
nvm use                 # Node 24
npm install
npm install -g @autorag/librarian   # AutoRAG Agent (권장)
```

### 2. 환경 변수

```bash
cp .env.example .env.local
```

`.env.local`에 키와 주소를 넣습니다.

```bash
QWEN_API_KEY=sk-...
QWEN_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
```

<details>
<summary><b>선택 환경 변수</b></summary>

| 변수 | 기본값 | 설명 |
|---|---|---|
| `QWEN_NATIVE_BASE_URL` | `QWEN_BASE_URL`에서 `/compatible-mode/v1` → `/api/v1` | TTS·ASR용 DashScope 네이티브 API 주소 |
| `QWEN_CHAT_MODEL` | `qwen3.8-flash` | 상담·추출·설명 모델 |
| `QWEN_WRITER_MODEL` | `qwen4-max` | 진정서 작성 모델 |
| `QWEN_VISION_MODEL` | `qwen4-max` | 사진 읽기 모델 |
| `QWEN_TTS_MODEL` / `QWEN_TTS_VOICE` | `qwen-audio-3.1-tts-flash` / `longanlingxin_v3.1` | 목소리 |
| `QWEN_ASR_MODEL` | `qwen-audio-3.1-asr-flash` | 음성 인식 |
| `QWEN_TIMEOUT_MS` / `QWEN_MAX_RETRIES` | `45000` / `1` | Qwen 요청 제한 시간과 재시도 |
| `AUTORAG_PACKAGE_DIR` | 전역 npm 설치 위치 | AutoRAG 패키지 경로 |
| `AUTORAG_MODE` | (없음) | `cli`이면 CLI를 먼저 시도 |
| `AUTORAG_REFRESH_TIMEOUT_MS` / `AUTORAG_RETRIEVE_TIMEOUT_MS` | `45000` / `15000` | AutoRAG 인덱싱·검색 제한 시간 |
| `DUEPRINT_WORKSPACE` | 로컬: `.dueprint/` · Vercel: `/tmp/dueprint` | 검색용 작업 폴더 위치 |

</details>

### 3. 실행

```bash
npm run dev
```

http://localhost:3000 을 열고 **"듀와 상담 시작"** 을 누르면 됩니다.

> [!TIP]
> **데모 전에 AutoRAG 워밍업**: 첫 실행 때 MinSync 설치와 인덱싱에 약 1분이 걸릴 수 있습니다.
> `http://localhost:3000/api/search` 를 열어 `"status": "ready"` 가 나올 때까지 새로고침하세요. `"indexing"`이면 아직 진행 중입니다.

### 4. 예시 데이터로 해 보기

- 상담 화면의 **"예시 카톡 불러오기"** 버튼을 누르면 가짜 사례(행복분식, 시급 11,000원, 9월~12월 근무, 50만 원만 받음)로 바로 진행할 수 있습니다.
- 같은 대화가 [`samples/kakao-sample.txt`](samples/kakao-sample.txt)에 있어 직접 올려 볼 수도 있습니다.
- 이 사례의 계산 결과: 기본급 3,732,143원 + 주휴수당 715,000원 − 받은 돈 500,000원 = **못 받은 돈 3,947,143원**

### 기타 명령

```bash
npm run build   # 프로덕션 빌드 (Google Fonts를 받으므로 인터넷 필요)
npm run start   # 빌드한 앱 실행
npm run lint    # ESLint
```

<br />

## 📡 API

| 메서드 · 경로 | 요청 | 응답 |
|---|---|---|
| `POST /api/chat` | `{ messages, caseInfo? }` | `{ message, caseInfo, missing, done }` |
| `POST /api/extract` | `multipart`: `files[]`, `caseInfo?` | `{ sources, evidence, timeline }` |
| `GET /api/search` | | `{ engine, status: "ready" \| "indexing" \| "unavailable", ms }` |
| `POST /api/search` | `{ sources, caseInfo?, queries? }` | `{ engine, evidence, timeline, speech, warnings }` |
| `POST /api/law` | `{ question, caseInfo?, limit? }` | `{ engine, answer, speech, citedIds, articles, disclaimer }` |
| `POST /api/complaint` | `{ caseInfo, evidence?, complainant? }` | `ComplaintDraft` (`purpose`, `body`, `calculation`, `legalBasis`, `nextSteps` …) |
| `POST /api/tts` | `{ text, voice?, preset? }` | `audio/wav` (실패 시 `{ error, fallback: "browser" }`) |
| `POST /api/asr` | `multipart`: `audio` | `{ text, raw }` |

데이터 모양은 [`src/lib/types.ts`](src/lib/types.ts)에 있습니다. 에러는 모두 `{ error }` 형태로 돌려줍니다.

<br />

## 📁 폴더 구조

```text
Dueprint/
├── samples/kakao-sample.txt      # 데모용 가짜 카톡 대화
├── scripts/fetch_laws.py         # 국가법령정보센터에서 법 조문 받기
├── public/character/             # 듀 캐릭터 이미지 (기본 · 눈 감음 · 입 벌림)
└── src/
    ├── app/
    │   ├── page.tsx              # 첫 화면
    │   ├── (flow)/               # consult · result · complaint 화면
    │   └── api/                  # chat · extract · search · law · complaint · tts · asr
    ├── components/
    │   ├── character/            # 듀 캐릭터, 립싱크, 음성 입출력
    │   └── ...                   # 헤더, 증거 카드, 입력 컴포넌트
    ├── data/laws.json            # 법 조문 원문 24건
    └── lib/
        ├── qwen.ts               # Qwen 클라이언트 (OpenAI 호환 + DashScope 네이티브)
        ├── autorag.ts            # AutoRAG Agent 연동 (TS API → CLI → 키워드)
        ├── laws.ts               # 법 조문 로드 · 검색
        ├── evidence.ts           # 증거 추출 · 타임라인
        ├── kakao.ts              # 카톡 내보내기 파서 (PC · 안드로이드 · iOS)
        ├── wage.ts               # 받을 돈 계산
        ├── transcript.ts         # 음성 인식 후처리
        ├── character.ts          # 캐릭터 이름 (듀)
        ├── fallback.ts · mock.ts # API 실패 시 대체 동작 · 예시 데이터
        └── types.ts              # 화면과 API가 같이 쓰는 데이터 모양
```

<br />

## 🛠️ 문제 해결

<details>
<summary><b>"키워드 검색으로 찾았어요 (AutoRAG 미설치)"가 나와요</b></summary>

- `npm install -g @autorag/librarian`으로 설치했는지 확인하세요. Node 24 이상이 필요합니다.
- `GET /api/search`의 `error` 값에서 원인을 볼 수 있습니다.
- 인덱스가 깨졌다면 `.dueprint/.autorag`에서 `bin` 폴더만 남기고 지운 뒤 서버를 다시 켜세요.
- 개인 설정 `~/.autorag/config.json`의 `excludePaths`가 프로젝트 폴더를 포함하면 문서가 인덱싱되지 않습니다.

</details>

<details>
<summary><b>Windows에서 MinSync 설치가 실패해요 (<code>tar: Cannot connect to C:</code>)</b></summary>

Git Bash의 `tar`가 `C:` 경로를 원격 주소로 해석해서 생기는 문제입니다. **PowerShell이나 cmd에서** `npm run dev`를 실행하세요.

</details>

<details>
<summary><b>빌드가 "Error while requesting resource"로 실패해요</b></summary>

빌드 중에 Google Fonts를 내려받다가 네트워크가 끊긴 경우입니다. 인터넷 연결을 확인하고 다시 빌드하세요.

</details>

<details>
<summary><b>음성이 안 나오거나 마이크가 안 돼요</b></summary>

Qwen TTS나 ASR이 실패하면 브라우저 내장 음성(`speechSynthesis`, Web Speech API)으로 자동으로 바뀝니다. 마이크 권한을 허용했는지 확인하고, 텍스트 입력창으로도 상담할 수 있습니다.

</details>

<br />

## 🧭 한계와 확장 방향

**지금의 한계**

- 근로기준법 시행령 별표1(5인 미만 사업장에 적용되는 조항)은 데이터에 없어서, 이런 질문에는 1350 상담을 안내합니다.
- 주휴수당은 개근 여부를 따지지 않고 계산하며, 야간·휴일 가산과 퇴직금, 지연이자는 계산하지 않습니다.
- 오늘은 임금체불 하나만 다룹니다.

**확장 방향**

- 🏠 **전세 보증금 미반환**: 계약서·문자로 증거 정리, 임차권등기명령·지급명령 신청서 초안
- 🧾 **프리랜서 대금 미지급**: 계약·납품 기록 정리, 내용증명과 지급명령 신청서 초안
- 💻 **데스크톱 앱**: 개인 기록을 내 PC 밖으로 보내지 않는 로컬 실행을 그대로 유지

<br />

## 👥 팀

**지하아이돌** · AutoRAG 해커톤 자유 아이디어 트랙

| 이름 | 역할 |
|---|---|
| 김지유 ([@jyuuuuu0](https://github.com/jyuuuuu0)) | 듀 캐릭터, 상담·결과·타임라인·진정서 화면 |
| 이하경 ([@hikeong](https://github.com/hikeong)) | API 6종 + 관련 법 찾기, Qwen 연동, AutoRAG Agent 연동, 법 조문 데이터, 받을 돈 계산 |

<div align="center">
<br />
<sub>Dueprint는 법률 자문을 제공하지 않습니다. 이 저장소의 예시 사례는 실제 인물·사업장과 무관합니다.</sub>
</div>
