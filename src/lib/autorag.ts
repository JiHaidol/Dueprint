import "server-only";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { EvidenceSource } from "@/lib/types";

// AutoRAG Agent integration for "내 기록에서 증거 자동 찾기".
// Uploaded sources are mirrored as .txt files into a local folder that AutoRAG
// indexes; nothing leaves the machine (AutoRAG embeds locally).
//
// Order of attempts (decided at 13:30 per the plan):
//   1. TypeScript API — createAutoRAGLite() from @autorag/librarian
//      (local node_modules, or the global `npm i -g @autorag/librarian` install)
//   2. CLI — `autorag lite retrieve <query> --json`
//   3. keyword — in-process line matching, so the demo never dead-ends.
//      The UI can hide the button when `engine === "keyword"`.

export type SearchEngine = "autorag-ts" | "autorag-cli" | "keyword";

export type SearchHit = {
  sourceId: string;
  content: string;
  score: number;
  /** 1-based line range in EvidenceSource.text, when known. */
  line?: number;
  lineEnd?: number;
};

const WORKSPACE = path.join(process.cwd(), ".dueprint");
const EVIDENCE_DIR = path.join(WORKSPACE, "evidence");
const PACKAGE = "@autorag/librarian";

// ---------------------------------------------------------------------------
// Local evidence folder

const fileNameFor = (s: Pick<EvidenceSource, "id" | "name">) =>
  `${s.id}__${s.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").replace(/\.\w+$/, "")}.txt`;

const sourceIdFromPath = (p: string) => path.basename(p).split("__")[0];

/** Mirror the current sources into EVIDENCE_DIR (adds new files, removes stale ones). */
export async function syncSources(sources: EvidenceSource[]) {
  await mkdir(EVIDENCE_DIR, { recursive: true });
  const wanted = new Map(sources.map((s) => [fileNameFor(s), s]));
  for (const existing of await readdir(EVIDENCE_DIR)) {
    if (!wanted.has(existing)) await rm(path.join(EVIDENCE_DIR, existing), { force: true });
  }
  await Promise.all(
    [...wanted].map(([name, s]) => writeFile(path.join(EVIDENCE_DIR, name), s.text, "utf8")),
  );
}

// ---------------------------------------------------------------------------
// 1. TypeScript API

type RetrievalResult = {
  content: string;
  source: string;
  score: number;
  metadata?: Record<string, unknown>;
};
type AutoRAGLite = {
  refresh(force?: boolean): Promise<unknown>;
  retrieve(
    query: string,
    options?: { topK?: number },
  ): Promise<{ results: RetrievalResult[] }>;
};
type LibrarianModule = {
  createAutoRAGLite(options: { flags: Record<string, string | boolean | undefined>; cwd?: string }): AutoRAGLite;
};

/** Where `npm i -g` puts the package (or AUTORAG_PACKAGE_DIR). */
function globalPackageDir() {
  if (process.env.AUTORAG_PACKAGE_DIR) return process.env.AUTORAG_PACKAGE_DIR;
  const root =
    process.platform === "win32"
      ? path.join(process.env.APPDATA ?? "", "npm", "node_modules")
      : path.join(path.dirname(process.execPath), "..", "lib", "node_modules");
  return path.join(root, PACKAGE);
}

async function loadLibrarian(): Promise<LibrarianModule | null> {
  try {
    // Kept out of the bundle: the package is optional and has native deps.
    return (await import(/* webpackIgnore: true */ PACKAGE)) as LibrarianModule;
  } catch {
    const entry = path.join(globalPackageDir(), "dist", "index.js");
    if (!existsSync(/* turbopackIgnore: true */ entry)) return null;
    return (await import(/* webpackIgnore: true */ pathToFileURL(entry).href)) as LibrarianModule;
  }
}

let lite: Promise<AutoRAGLite | null> | null = null;

function getLite() {
  lite ??= loadLibrarian().then((mod) =>
    mod
      ? mod.createAutoRAGLite({
          flags: { "search-paths": EVIDENCE_DIR, workspace: WORKSPACE },
          cwd: WORKSPACE,
        })
      : null,
  );
  return lite;
}

async function searchWithTs(queries: string[], topK: number): Promise<SearchHit[] | null> {
  const engine = await getLite();
  if (!engine) return null;
  await engine.refresh(false);
  const batches = await Promise.all(queries.map((q) => engine.retrieve(q, { topK })));
  return batches.flatMap((b) => b.results.map(toHit));
}

// ---------------------------------------------------------------------------
// 2. CLI

const run = promisify(execFile);

async function searchWithCli(queries: string[], topK: number): Promise<SearchHit[] | null> {
  // Run the CLI's JS entry with our own node binary: no shell, so Korean
  // queries need no quoting and Windows .cmd shims are not involved.
  const cli = process.env.AUTORAG_CLI ?? path.join(globalPackageDir(), "dist", "cli", "index.js");
  if (!existsSync(/* turbopackIgnore: true */ cli)) return null;

  const scope = ["--search-paths", EVIDENCE_DIR, "--workspace", WORKSPACE];
  const options = { cwd: WORKSPACE, timeout: 180_000, maxBuffer: 20 * 1024 * 1024 };
  // `lite retrieve --refresh` does not build a first index, so refresh explicitly.
  await run(process.execPath, [cli, "lite", "refresh", ...scope], options);

  const hits: SearchHit[] = [];
  for (const query of queries) {
    const args = [cli, "lite", "retrieve", query, "--json", "--top-k", String(topK), ...scope];
    const { stdout } = await run(process.execPath, args, options);
    const envelope = JSON.parse(stdout) as { ok: boolean; results?: RetrievalResult[] };
    if (!envelope.ok) throw new Error("autorag lite retrieve failed");
    hits.push(...(envelope.results ?? []).map(toHit));
  }
  return hits;
}

function toHit(r: RetrievalResult): SearchHit {
  // MinSync chunks carry metadata.lineNumber / lineEnd (1-based, in the mirrored file).
  const { lineNumber, lineEnd } = r.metadata ?? {};
  return {
    sourceId: sourceIdFromPath(r.source),
    content: r.content,
    score: r.score,
    line: typeof lineNumber === "number" ? lineNumber : undefined,
    lineEnd: typeof lineEnd === "number" ? lineEnd : undefined,
  };
}

// ---------------------------------------------------------------------------
// 3. Keyword fallback

function searchWithKeywords(sources: EvidenceSource[], queries: string[], topK: number): SearchHit[] {
  const terms = [...new Set(queries.flatMap((q) => q.split(/\s+/)).filter((t) => t.length >= 2))];
  const hits: SearchHit[] = [];
  for (const s of sources) {
    s.text.split(/\r?\n/).forEach((text, i) => {
      const score = terms.filter((t) => text.includes(t)).length;
      if (score > 0) hits.push({ sourceId: s.id, content: text, score, line: i + 1, lineEnd: i + 1 });
    });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, topK * queries.length);
}

// ---------------------------------------------------------------------------

/**
 * Search the user's sources for each query. Never throws for a missing
 * AutoRAG install; falls through to the next engine and reports which one ran.
 */
export async function searchEvidence(
  sources: EvidenceSource[],
  queries: string[],
  topK = 5,
): Promise<{ engine: SearchEngine; hits: SearchHit[]; warnings: string[] }> {
  const warnings: string[] = [];
  await syncSources(sources);

  const attempts: [SearchEngine, () => Promise<SearchHit[] | null>][] = [
    ["autorag-ts", () => searchWithTs(queries, topK)],
    ["autorag-cli", () => searchWithCli(queries, topK)],
  ];
  if (process.env.AUTORAG_MODE === "cli") attempts.reverse();

  for (const [engine, attempt] of attempts) {
    try {
      const hits = await attempt();
      if (hits) return { engine, hits: withLines(sources, hits), warnings };
      warnings.push(`${engine}: @autorag/librarian not installed`);
    } catch (err) {
      if (engine === "autorag-ts") lite = null; // retry the import next time
      warnings.push(`${engine}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { engine: "keyword", hits: searchWithKeywords(sources, queries, topK), warnings };
}

/**
 * Load AutoRAG and build the (empty) index once, so the first refresh's
 * MinSync binary download happens before the demo, not during it.
 */
export async function warmUp(): Promise<{ engine: SearchEngine; error?: string }> {
  await mkdir(EVIDENCE_DIR, { recursive: true });
  try {
    const engine = await getLite();
    if (engine) {
      await engine.refresh(false);
      return { engine: "autorag-ts" };
    }
  } catch (err) {
    lite = null;
    return { engine: "keyword", error: err instanceof Error ? err.message : String(err) };
  }
  return { engine: "keyword", error: "@autorag/librarian not installed" };
}

/** Fill in `line` for hits AutoRAG did not locate, by finding the chunk in the source. */
function withLines(sources: EvidenceSource[], hits: SearchHit[]) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  return hits
    .filter((h) => byId.has(h.sourceId))
    .map((h) => {
      if (h.line) return h;
      const text = byId.get(h.sourceId)!.text;
      const firstLine = h.content.split(/\r?\n/).find((l) => l.trim())?.trim();
      const at = firstLine ? text.indexOf(firstLine) : -1;
      return at < 0 ? h : { ...h, line: text.slice(0, at).split(/\r?\n/).length };
    });
}
