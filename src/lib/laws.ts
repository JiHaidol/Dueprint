import "server-only";
import data from "@/data/laws.json";
import { searchCorpus, syncCorpus, type CorpusDoc, type SearchEngine } from "@/lib/autorag";
import type { LawArticle } from "@/lib/types";

// 관련 법 조문 데이터 (src/data/laws.json, `python scripts/fetch_laws.py`로 갱신)
// and AutoRAG search over it. Every legal statement the service makes should
// cite one of these articles instead of the model's memory.

type RawArticle = LawArticle & { keywords: string };

const RAW = data.articles as RawArticle[];

export const LAW_ARTICLES: LawArticle[] = RAW.map((a) => ({
  id: a.id,
  law: a.law,
  article: a.article,
  title: a.title,
  text: a.text,
  effectiveDate: a.effectiveDate,
  url: a.url,
}));
export const LAWS_FETCHED_AT = data.fetchedAt;

const byId = new Map(LAW_ARTICLES.map((a) => [a.id, a]));

export function getLaw(id: string) {
  return byId.get(id);
}

// AutoRAG documents: heading + search keywords + verbatim text.
// The doc id is the index so file names stay ASCII-safe.
const DOCS: CorpusDoc[] = RAW.map((a, i) => ({
  id: `law${i}`,
  name: a.id,
  text: `# ${a.id}(${a.title})\n키워드: ${a.keywords}\n시행: ${a.effectiveDate} · 출처: ${a.url}\n\n${a.text}\n`,
}));
const articleOfDoc = new Map(DOCS.map((d, i) => [d.id, LAW_ARTICLES[i]]));

export function syncLawCorpus() {
  return syncCorpus("laws", DOCS);
}

export type ScoredLaw = LawArticle & { score: number };

/** Search the 법 조문 with AutoRAG; one entry per article, best first. */
export async function findLaws(
  queries: string[],
  limit = 5,
): Promise<{ engine: SearchEngine; articles: ScoredLaw[]; warnings: string[] }> {
  const { engine, hits, warnings } = await searchCorpus("laws", DOCS, queries, limit);
  // Long articles are split into several chunks: keep each article's best score.
  const best = new Map<string, number>();
  for (const h of hits) best.set(h.docId, Math.max(best.get(h.docId) ?? -Infinity, h.score));
  const articles = [...best]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([docId, score]) => ({ ...articleOfDoc.get(docId)!, score }));
  return { engine, articles, warnings };
}

/** Articles as prompt context: `[근로기준법 제36조(금품 청산)]` + verbatim text. */
export function lawContext(articles: LawArticle[]) {
  return articles.map((a) => `[${a.id}(${a.title})]\n${a.text}`).join("\n\n");
}

export const LEGAL_DISCLAIMER =
  "법 조문을 바탕으로 한 일반 안내이며 법률 자문이 아닙니다. 정확한 판단은 고용노동부 고객상담센터(국번 없이 1350)나 대한법률구조공단(132)에 문의하세요.";
