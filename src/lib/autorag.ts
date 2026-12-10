import "server-only";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

// AutoRAG Agent integration. Two local corpora share one AutoRAG index and are
// kept apart with retrieval scopes (each folder name is its virtual prefix):
//   .dueprint/evidence  "내 기록에서 증거 자동 찾기" — the user's uploaded sources
//   .dueprint/laws      "관련 법 찾기" — 법 조문 from src/data/laws.json
// Nothing leaves the machine (AutoRAG embeds locally).
//
// Order of attempts (decided at 13:30 per the plan):
//   1. TypeScript API — createAutoRAGLite() from @autorag/librarian
//      (local node_modules, or the global `npm i -g @autorag/librarian` install)
//   2. CLI — `autorag lite refresh` + `lite retrieve <query> --json --scope`
//   3. keyword — in-process line matching, so the demo never dead-ends.
//      The UI can hide AutoRAG-only buttons when `engine === "keyword"`.

export type SearchEngine = "autorag-ts" | "autorag-cli" | "keyword";

export type Corpus = "evidence" | "laws";

/** A document to index: an uploaded source or one 법 조문. */
export type CorpusDoc = { id: string; name: string; text: string };

export type SearchHit = {
  docId: string;
  content: string;
  score: number;
  /** 1-based line range in the document text, when known. */
  line?: number;
  lineEnd?: number;
};

export type SearchResult = { engine: SearchEngine; hits: SearchHit[]; warnings: string[] };

// Where the mirrored documents and AutoRAG's index live. Serverless hosts such
// as Vercel only allow writes under the temp dir (the project dir is read-only,
// so mkdir there failed with ENOENT and every search/law/complaint call 502'd).
const WORKSPACE =
  process.env.DUEPRINT_WORKSPACE ||
  (process.env.VERCEL ? path.join(tmpdir(), "dueprint") : path.join(process.cwd(), ".dueprint"));
const CORPORA: Corpus[] = ["evidence", "laws"];
const dirOf = (corpus: Corpus) => path.join(WORKSPACE, corpus);
const PACKAGE = "@autorag/librarian";

// ---------------------------------------------------------------------------
// Local corpus folders

const fileNameFor = (doc: CorpusDoc) =>
  `${doc.id}__${doc.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").replace(/\.\w+$/, "")}.txt`;

const docIdFromPath = (p: string) => path.basename(p).split("__")[0];

// Our own config file, passed explicitly. Without it AutoRAG reads the user's
// ~/.autorag/config.json, whose excludePaths can cover this project folder and
// silently drop every document (they are logged as "user-excluded").
const CONFIG_PATH = path.join(WORKSPACE, "autorag.config.json");

/**
 * KakaoTalk datasource: AutoRAG searches the user's own KakaoTalk chats through
 * the external `lazykatok` CLI, which syncs the KakaoTalk app's local database
 * into an encrypted local archive. lazykatok runs on Apple Silicon macOS only,
 * and it reads personal chats, so it is opt-in: AUTORAG_KAKAO=1.
 */
export const KAKAO_ENABLED = process.env.AUTORAG_KAKAO === "1";
const KAKAO_ID = "kakao";

const CONFIG = {
  searchPaths: CORPORA.map(dirOf),
  workspacePath: WORKSPACE,
  languages: ["ko", "en"],
  minSync: { enabled: true, autoInstall: true },
  // dupey is not installed by the npm package; skip its duplicate scan.
  excludeExactDuplicates: false,
  ...(KAKAO_ENABLED && {
    datasources: {
      [KAKAO_ID]: { connector: process.env.LAZYKATOK_BIN ? { binaryPath: process.env.LAZYKATOK_BIN } : {} },
    },
  }),
};

async function ensureDirs() {
  await Promise.all(CORPORA.map((c) => mkdir(dirOf(c), { recursive: true })));
  const text = JSON.stringify(CONFIG, null, 2);
  if ((await readFile(CONFIG_PATH, "utf8").catch(() => null)) !== text) await writeFile(CONFIG_PATH, text, "utf8");
  preferWindowsTar();
}

/**
 * AutoRAG downloads MinSync on first refresh and unpacks it with `tar -xf C:\…`.
 * When Git's GNU tar comes first on PATH it reads `C:` as a remote host and the
 * install fails, so until MinSync is cached put Windows' own bsdtar first.
 */
function preferWindowsTar() {
  if (process.platform !== "win32") return;
  if (existsSync(path.join(WORKSPACE, ".autorag", "bin", "minsync.exe"))) return;
  const system32 = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32");
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  const current = process.env[key] ?? "";
  if (current.toLowerCase().startsWith(system32.toLowerCase() + ";")) return;
  process.env[key] = `${system32};${current}`;
}

/**
 * Mirror `docs` into the corpus folder: adds new files, removes stale ones and
 * leaves unchanged files untouched so AutoRAG's incremental refresh stays fast.
 */
export async function syncCorpus(corpus: Corpus, docs: CorpusDoc[]) {
  await ensureDirs();
  const dir = dirOf(corpus);
  const wanted = new Map(docs.map((d) => [fileNameFor(d), d]));
  for (const existing of await readdir(dir)) {
    if (!wanted.has(existing)) await rm(path.join(dir, existing), { force: true });
  }
  await Promise.all(
    [...wanted].map(async ([name, doc]) => {
      const file = path.join(dir, name);
      const current = await readFile(file, "utf8").catch(() => null);
      if (current !== doc.text) await writeFile(file, doc.text, "utf8");
    }),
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
    options?: { topK?: number; scope?: string },
  ): Promise<{ results: RetrievalResult[] }>;
  searchSelected(
    query: string,
    selection: { datasourceIds?: string[]; local?: boolean },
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

const SEARCH_PATHS = CORPORA.map(dirOf).join(",");

let lite: Promise<AutoRAGLite | null> | null = null;

function getLite() {
  lite ??= ensureDirs().then(loadLibrarian).then((mod) =>
    mod
      ? mod.createAutoRAGLite({
          flags: { config: CONFIG_PATH, "search-paths": SEARCH_PATHS, workspace: WORKSPACE },
          cwd: WORKSPACE,
        })
      : null,
  );
  return lite;
}

// AutoRAG calls can stall (e.g. the first MinSync download or indexing) without
// ever rejecting, which used to hang the request. Every call is time-limited;
// a refresh that runs over keeps going in the background and is reused.
const ms = (name: string, fallback: number) => Number(process.env[name]) || fallback;
const REFRESH_TIMEOUT_MS = ms("AUTORAG_REFRESH_TIMEOUT_MS", 45_000);
const RETRIEVE_TIMEOUT_MS = ms("AUTORAG_RETRIEVE_TIMEOUT_MS", 15_000);

export class AutoRAGTimeoutError extends Error {}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AutoRAGTimeoutError(`${what} timed out after ${timeoutMs / 1000}s`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** The in-flight index refresh, shared by every caller until it settles. */
let refreshing: Promise<unknown> | null = null;

function refreshOnce(engine: AutoRAGLite) {
  if (!refreshing) {
    const started = Date.now();
    refreshing = engine
      .refresh(false)
      .then(
        () => console.info(`[autorag] refresh done in ${Date.now() - started}ms`),
        (err) => {
          console.warn(`[autorag] refresh failed after ${Date.now() - started}ms:`, err);
          throw err;
        },
      )
      .finally(() => {
        refreshing = null;
      });
  }
  return withTimeout(refreshing, REFRESH_TIMEOUT_MS, "AutoRAG refresh");
}

async function searchWithTs(corpus: Corpus, queries: string[], topK: number): Promise<SearchHit[] | null> {
  const engine = await getLite();
  if (!engine) return null;
  await refreshOnce(engine);
  const batches = await withTimeout(
    Promise.all(queries.map((q) => engine.retrieve(q, { topK, scope: `/${corpus}` }))),
    RETRIEVE_TIMEOUT_MS,
    "AutoRAG retrieve",
  );
  return batches.flatMap((b) => b.results.map(toHit));
}

// ---------------------------------------------------------------------------
// 2. CLI

const execFileAsync = promisify(execFile);

/** Run the CLI; a call killed by its timeout reports that instead of "Command failed". */
async function run(args: string[], options: { cwd: string; maxBuffer: number; timeout: number }, what: string) {
  try {
    return await execFileAsync(process.execPath, args, options);
  } catch (err) {
    if ((err as { killed?: boolean }).killed) {
      throw new AutoRAGTimeoutError(`${what} timed out after ${options.timeout / 1000}s`);
    }
    throw err;
  }
}

async function searchWithCli(corpus: Corpus, queries: string[], topK: number): Promise<SearchHit[] | null> {
  // Run the CLI's JS entry with our own node binary: no shell, so Korean
  // queries need no quoting and Windows .cmd shims are not involved.
  const cli = process.env.AUTORAG_CLI ?? path.join(globalPackageDir(), "dist", "cli", "index.js");
  if (!existsSync(/* turbopackIgnore: true */ cli)) return null;

  await ensureDirs();
  const paths = ["--config", CONFIG_PATH, "--search-paths", SEARCH_PATHS, "--workspace", WORKSPACE];
  // execFile kills the child when the timeout passes, so a stalled CLI cannot hang the request.
  const options = { cwd: WORKSPACE, maxBuffer: 20 * 1024 * 1024 };
  // `lite retrieve --refresh` does not build a first index, so refresh explicitly.
  await run([cli, "lite", "refresh", ...paths], { ...options, timeout: REFRESH_TIMEOUT_MS }, "AutoRAG CLI refresh");

  const hits: SearchHit[] = [];
  for (const query of queries) {
    const args = [
      cli, "lite", "retrieve", query,
      "--json", "--top-k", String(topK), "--scope", `/${corpus}`,
      ...paths,
    ];
    const { stdout } = await run(args, { ...options, timeout: RETRIEVE_TIMEOUT_MS }, "AutoRAG CLI retrieve");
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
    docId: docIdFromPath(r.source),
    content: r.content,
    score: r.score,
    line: typeof lineNumber === "number" ? lineNumber : undefined,
    lineEnd: typeof lineEnd === "number" ? lineEnd : undefined,
  };
}

// ---------------------------------------------------------------------------
// 3. Keyword fallback

// Two-character pieces of each word, so Korean particles and endings do not
// block a match ("퇴사했는데" still matches "퇴사", "월급을" matches "월급").
const STOP_PIECES = new Set(["해요", "했는", "는데", "어요", "아요", "나요", "까요", "에요", "예요", "니다", "언제", "까지"]);

function pieces(query: string) {
  const out = new Set<string>();
  for (const word of query.split(/[^\p{L}\p{N}]+/u)) {
    for (let i = 0; i + 2 <= word.length; i++) {
      const piece = word.slice(i, i + 2);
      if (!STOP_PIECES.has(piece)) out.add(piece);
    }
  }
  return [...out];
}

function searchWithKeywords(docs: CorpusDoc[], queries: string[], topK: number): SearchHit[] {
  const terms = [...new Set(queries.flatMap(pieces))];
  const hits: SearchHit[] = [];
  for (const doc of docs) {
    doc.text.split(/\r?\n/).forEach((text, i) => {
      const score = terms.filter((t) => text.includes(t)).length;
      if (score > 0) hits.push({ docId: doc.id, content: text, score, line: i + 1, lineEnd: i + 1 });
    });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, topK * queries.length);
}

// ---------------------------------------------------------------------------
// KakaoTalk datasource (lazykatok)

/** One chat window AutoRAG found in the user's KakaoTalk. */
export type KakaoHit = { chatName?: string; startedAt?: string; content: string; score: number };

/**
 * Search the user's KakaoTalk chats for each query. Returns null when the
 * datasource is off or AutoRAG is not installed; throws when lazykatok fails.
 */
export async function searchKakao(queries: string[], topK = 5): Promise<KakaoHit[] | null> {
  if (!KAKAO_ENABLED) return null;
  const engine = await getLite();
  if (!engine) return null;
  // The first refresh runs `lazykatok sync`; if it is slow, search what is archived.
  await refreshOnce(engine).catch((err) => {
    if (!(err instanceof AutoRAGTimeoutError)) throw err;
  });
  const batches = await withTimeout(
    Promise.all(queries.map((q) => engine.searchSelected(q, { datasourceIds: [KAKAO_ID] }, { topK }))),
    RETRIEVE_TIMEOUT_MS,
    "AutoRAG KakaoTalk search",
  );
  const seen = new Set<string>();
  const hits: KakaoHit[] = [];
  for (const r of batches.flatMap((b) => b.results)) {
    if (seen.has(r.source)) continue; // the same chat window found by several queries
    seen.add(r.source);
    const { chatName, startedAt } = r.metadata ?? {};
    hits.push({
      chatName: typeof chatName === "string" ? chatName : undefined,
      startedAt: typeof startedAt === "string" ? startedAt : undefined,
      content: r.content,
      score: r.score,
    });
  }
  return hits;
}

// ---------------------------------------------------------------------------

/**
 * Sync `docs` into the corpus and search it for each query. Never throws for a
 * missing AutoRAG install; falls through to the next engine and reports which one ran.
 */
export async function searchCorpus(
  corpus: Corpus,
  docs: CorpusDoc[],
  queries: string[],
  topK = 5,
): Promise<SearchResult> {
  const warnings: string[] = [];
  try {
    await syncCorpus(corpus, docs);
  } catch (err) {
    // No writable workspace: AutoRAG cannot index, but search must still answer.
    warnings.push(`workspace: ${err instanceof Error ? err.message : String(err)}`);
    return { engine: "keyword", hits: searchWithKeywords(docs, queries, topK), warnings };
  }

  const attempts: [SearchEngine, () => Promise<SearchHit[] | null>][] = [
    ["autorag-ts", () => searchWithTs(corpus, queries, topK)],
    ["autorag-cli", () => searchWithCli(corpus, queries, topK)],
  ];
  if (process.env.AUTORAG_MODE === "cli") attempts.reverse();

  for (const [engine, attempt] of attempts) {
    // A CLI refresh on the same workspace would wait on (or fight) the
    // in-process one, so while that is still indexing go straight to keyword.
    if (engine === "autorag-cli" && refreshing) {
      warnings.push("autorag-cli: skipped, AutoRAG is still indexing in the background");
      continue;
    }
    try {
      const hits = await attempt();
      if (hits) return { engine, hits: withLines(docs, hits), warnings };
      warnings.push(`${engine}: @autorag/librarian not installed`);
    } catch (err) {
      // Retry the import next time, unless it only ran out of time (keep its refresh).
      if (engine === "autorag-ts" && !(err instanceof AutoRAGTimeoutError)) lite = null;
      warnings.push(`${engine}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { engine: "keyword", hits: searchWithKeywords(docs, queries, topK), warnings };
}

/**
 * Load AutoRAG and build the index once, so the first refresh's MinSync binary
 * download happens before the demo, not during it.
 */
export type WarmUpStatus = {
  engine: SearchEngine;
  /** ready: index built · indexing: still running in the background, call again · unavailable: keyword only */
  status: "ready" | "indexing" | "unavailable";
  ms: number;
  /** The KakaoTalk datasource is on, so search works without uploads. */
  kakao: boolean;
  error?: string;
};

export async function warmUp(): Promise<WarmUpStatus> {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  try {
    await ensureDirs();
    const engine = await getLite();
    if (!engine) {
      return { engine: "keyword", status: "unavailable", ms: elapsed(), kakao: false, error: "@autorag/librarian not installed" };
    }
    await refreshOnce(engine);
    return { engine: "autorag-ts", status: "ready", ms: elapsed(), kakao: KAKAO_ENABLED };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    if (err instanceof AutoRAGTimeoutError) {
      return { engine: "autorag-ts", status: "indexing", ms: elapsed(), kakao: KAKAO_ENABLED, error };
    }
    lite = null;
    return { engine: "keyword", status: "unavailable", ms: elapsed(), kakao: false, error };
  }
}

/** Fill in `line` for hits AutoRAG did not locate, by finding the chunk in the document. */
function withLines(docs: CorpusDoc[], hits: SearchHit[]) {
  const byId = new Map(docs.map((d) => [d.id, d]));
  return hits
    .filter((h) => byId.has(h.docId))
    .map((h) => {
      if (h.line) return h;
      const text = byId.get(h.docId)!.text;
      const firstLine = h.content.split(/\r?\n/).find((l) => l.trim())?.trim();
      const at = firstLine ? text.indexOf(firstLine) : -1;
      return at < 0 ? h : { ...h, line: text.slice(0, at).split(/\r?\n/).length };
    });
}
