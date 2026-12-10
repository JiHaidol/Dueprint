"""임금체불 관련 법 조문을 국가법령정보센터(law.go.kr)에서 받아 src/data/laws.json 으로 저장한다.

    python scripts/fetch_laws.py

조문 본문은 원문 그대로 저장하고, `keywords`만 검색을 돕기 위해 직접 붙인다.
법이 개정되면 이 스크립트를 다시 실행하면 된다.
"""

import datetime
import html
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "laws.json"
UA = {"User-Agent": "Mozilla/5.0"}

# 법령명 → {조문번호: 검색 보조 키워드}
ARTICLES = {
    "근로기준법": {
        "2": "근로자 사용자 임금 정의 통상임금 소정근로시간 단시간근로자",
        "11": "5인 이상 사업장 적용 범위 4인 이하 5인 미만",
        "17": "근로조건 명시 근로계약서 서면 교부 임금 근로시간 휴일",
        "18": "단시간근로자 아르바이트 주 15시간 미만 주휴 연차 적용 제외",
        "36": "금품 청산 퇴사 퇴직 14일 이내 지급 남은 월급 정산",
        "37": "미지급 임금 지연이자 연 20% 이자",
        "43": "임금 지급 전액 직접 통화 매월 1회 정기 지급일 월급 안 줌",
        "43의2": "체불사업주 명단 공개",
        "48": "임금대장 임금명세서 교부 급여명세서",
        "49": "임금 시효 3년 소멸시효 청구 기한",
        "50": "근로시간 1주 40시간 1일 8시간",
        "55": "휴일 주휴일 유급휴일 주휴수당",
        "56": "연장근로 야간근로 휴일근로 가산수당 50% 통상임금",
        "104": "감독기관 신고 노동청 진정 불리한 처우 해고 금지",
        "107": "벌칙 임금체불 처벌 형사처벌 끝까지 안 주면 고소 5년 이하 징역 5천만원 벌금 반의사불벌",
    },
    "근로기준법 시행령": {
        "7": "4인 이하 사업장 적용 별표1 5인 미만",
        "30": "주휴일 1주 소정근로일 개근 유급휴일",
    },
    "최저임금법": {
        "6": "최저임금 효력 최저임금 미만 지급 무효 차액",
        "28": "최저임금 위반 벌칙 처벌",
    },
    "근로자퇴직급여 보장법": {
        "4": "퇴직급여 1년 이상 주 15시간 이상 퇴직금 대상",
        "8": "퇴직금 30일분 평균임금 계속근로기간 1년",
        "9": "퇴직금 지급 14일 이내",
    },
    "임금채권보장법": {
        "7": "대지급금 체당금 국가가 대신 지급 퇴직 근로자 사업주 지급 못할 때",
    },
}

# 법률 조문이 아닌 공식 자료 (최저임금위원회 "연도별 최저임금 결정현황")
EXTRA = [
    {
        "id": "최저임금 결정현황",
        "law": "최저임금 고시",
        "article": "연도별",
        "title": "연도별 최저임금 (시간급)",
        "text": "2025년: 시간급 10,030원 (2025. 1. 1. ~ 2025. 12. 31.)\n"
        "2026년: 시간급 10,320원 (2026. 1. 1. ~ 2026. 12. 31.), 월 환산 2,156,880원(209시간 기준), 2025. 8. 5. 결정고시\n"
        "2027년: 시간급 10,700원 (2027. 1. 1. ~ 2027. 12. 31.), 월 환산 2,236,300원(209시간 기준), 2026. 8. 5. 결정고시",
        "keywords": "최저임금 얼마 시급 2025 2026 2027 최저시급",
        "effectiveDate": "2026-01-01",
        "url": "https://www.minimumwage.go.kr/minWage/policy/decisionMain.do",
    }
]

ART = re.compile(r"^제(\d+)조(?:의(\d+))?\(([^)]*)\)\s*(.*)$")
STOP = re.compile(r"^(부칙|제\d+(장|절)\s|제\d+조(의\d+)?\s*(삭제.*)?$)")


def get(url: str) -> str:
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "ignore")


def to_lines(body: str) -> list[str]:
    t = re.sub(r"<script.*?</script>", "", body, flags=re.S)
    t = re.sub(r"<br\s*/?>|</(p|div|span|li)>", "\n", t)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    lines = [re.sub(r"[ \t ]+", " ", l).strip() for l in t.split("\n")]
    # 링크 속성 등 HTML 찌꺼기 제거
    return [l for l in lines if l and "href=" not in l and "return false" not in l]


def parse_articles(lines: list[str]) -> dict:
    arts, cur = {}, None
    for l in lines:
        m = ART.match(l)
        if m:
            key = m.group(1) + (f"의{m.group(2)}" if m.group(2) else "")
            if key in arts:  # 부칙의 같은 번호는 건너뜀
                cur = None
                continue
            cur = {"title": m.group(3), "lines": [m.group(4)] if m.group(4) else []}
            arts[key] = cur
        elif STOP.match(l):
            cur = None
        elif cur is not None:
            cur["lines"].append(l)
    return {k: {"title": v["title"], "text": "\n".join(v["lines"]).strip()} for k, v in arts.items()}


def main() -> None:
    out = []
    for law, wanted in ARTICLES.items():
        page = get("https://www.law.go.kr/" + urllib.parse.quote("법령/" + law))
        seq = re.search(r'id="lsiSeq"[^>]*value="(\d+)"', page).group(1)
        ef = re.search(r"efYd\s*:\s*'(\d{8})", page).group(1)
        body = get(f"https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq={seq}&efYd={ef}&chrClsCd=010202&ancYnChk=0")
        arts = parse_articles(to_lines(body))
        for no, keywords in wanted.items():
            a = arts.get(no)
            if not a or not a["text"]:
                sys.exit(f"{law} 제{no}조를 찾지 못함")
            main_no, _, sub_no = no.partition("의")
            article = f"제{main_no}조" + (f"의{sub_no}" if sub_no else "")
            out.append({
                "id": f"{law} {article}",
                "law": law,
                "article": article,
                "title": a["title"],
                "text": a["text"],
                "keywords": keywords,
                "effectiveDate": f"{ef[:4]}-{ef[4:6]}-{ef[6:]}",
                "url": "https://www.law.go.kr/" + urllib.parse.quote(f"법령/{law}/{article}"),
            })
        print(f"{law}: {len(wanted)}개 (lsiSeq={seq}, 시행 {ef})", file=sys.stderr)

    out.extend(EXTRA)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "source": "국가법령정보센터 https://www.law.go.kr",
        "fetchedAt": datetime.date.today().isoformat(),
        "articles": out,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"→ {OUT} ({len(out)}개 조문)", file=sys.stderr)


if __name__ == "__main__":
    main()
