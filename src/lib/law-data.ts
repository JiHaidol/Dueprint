import data from "@/data/laws.json";
import type { LawArticle } from "@/lib/types";

// 법 조문 데이터 (src/data/laws.json) without the AutoRAG search, so client
// components can show which articles a result rests on. Server code that
// searches the articles uses lib/laws.ts, which builds on this file.

export type RawArticle = LawArticle & { keywords: string };

export const RAW_ARTICLES = data.articles as RawArticle[];

export const LAW_ARTICLES: LawArticle[] = RAW_ARTICLES.map((a) => ({
  id: a.id,
  law: a.law,
  article: a.article,
  title: a.title,
  text: a.text,
  effectiveDate: a.effectiveDate,
  url: a.url,
}));
export const LAWS_FETCHED_AT = data.fetchedAt;
export const LAWS_SOURCE = "국가법령정보센터";

const byId = new Map(LAW_ARTICLES.map((a) => [a.id, a]));

export function getLaw(id: string) {
  return byId.get(id);
}

/**
 * Article ids cited in a sentence such as "… (근로기준법 제36조, 제37조)." —
 * a bare "제37조" belongs to the law named before it in the same parenthesis.
 */
export function citedLawIds(text: string): string[] {
  const ids: string[] = [];
  for (const [, inside] of text.matchAll(/\(([^()]+)\)/g)) {
    let law = "";
    for (const part of inside.split(/,\s*/)) {
      const full = part.match(/^(.+?)\s+(제\d+조(?:의\d+)?)$/);
      const bare = part.match(/^제\d+조(?:의\d+)?$/);
      const id = full ? ((law = full[1]), part) : bare && law ? `${law} ${part}` : null;
      if (id && byId.has(id) && !ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}
