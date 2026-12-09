import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isInAnalysisIgnoredDir, runCmd } from "./git-utils.js";
import { computeGitBlobSha } from "./parse-cache.js";

/**
 * Runtime facts: what the code says about the running system, read deterministically from source
 * and deployment files. Imports only tell which file uses which; these say who serves which HTTP
 * route and who calls it, which processes exist and what they are wired to, where data is kept,
 * what runs in the background and where trust is checked. They are the evidence an engineer reads
 * to draw the system the way its authors do: actors, components, stores and labelled arrows.
 */

/** How a deployable part runs. */
export type DeployKind = "web" | "service" | "worker" | "ui" | "cli" | "function" | "host" | "library" | "test";

/** A separately built or deployed part: a .NET project, a package, a container. */
export interface DeployUnit {
  /** Repository-relative folder it lives in ("" for the repository root). */
  id: string;
  name: string;
  kind: DeployKind;
  /** The manifest it was read from (csproj, package.json, pyproject.toml, go.mod, Dockerfile). */
  manifest: string;
  /** Ids of the deploy units it builds on (project references, workspace dependencies). */
  references: string[];
  /** The name an app host or compose file runs it under ("web", "order-api"). */
  hostName?: string;
  /** It has a Dockerfile of its own. */
  container?: boolean;
}

export interface RuntimeEndpoint {
  file: string;
  /** GET, POST, ... or ANY. */
  method: string;
  /** Route template as declared, with constants resolved ("/orders/{orderId}/items"). */
  path: string;
  auth?: "required" | "anonymous";
}

/** An outgoing call found in code, matched to what it reaches when that is in this repository. */
export interface RuntimeCall {
  file: string;
  /** How it calls: an HTTP route, a gRPC service, or a generated client of a service in this repository. */
  via: "http" | "grpc" | "client";
  method?: string;
  /** The route or gRPC service it calls. */
  path?: string;
  /** File that serves it, when one file does. */
  servedBy?: string;
  /** Deploy unit that serves it. */
  service?: string;
  /** An outside host it calls ("management.azure.com"). */
  host?: string;
}

/** A message published to or consumed from a named topic, queue or event type. */
export interface RuntimeMessage {
  file: string;
  topic: string;
  role: "publishes" | "consumes";
}

export interface RuntimeStore {
  file: string;
  /** What kind of store: database, container, blob, queue, table, cache. */
  kind: string;
  /** Name of the container, table, queue or bucket, when the code names it. */
  name?: string;
}

export interface RuntimeWorker {
  file: string;
  kind: "background" | "orchestration" | "activity" | "timer" | "queue" | "function";
  name: string;
}

export interface RuntimeAuth {
  file: string;
  kind: "checks-callers" | "gets-tokens" | "adds-headers" | "forwards-requests";
}

/** A resource an app host, compose file or infrastructure template declares. */
export interface InfraResource {
  id: string;
  name: string;
  kind: string;
  /** Resource it belongs to (a database's account, a container's database). */
  parent?: string;
  file: string;
  /** Deploy unit ids (or resource ids) the host wires to it. */
  usedBy: string[];
}

export interface RuntimeFacts {
  units: DeployUnit[];
  /** Repository-relative file path -> id of the deploy unit that holds it. */
  unitOfFile: Map<string, string>;
  endpoints: RuntimeEndpoint[];
  calls: RuntimeCall[];
  messages: RuntimeMessage[];
  stores: RuntimeStore[];
  workers: RuntimeWorker[];
  auth: RuntimeAuth[];
  resources: InfraResource[];
  /** Host-declared wiring between deploy units ("storefront" references "web"). */
  hostLinks: Array<{ from: string; to: string }>;
}

export function emptyRuntimeFacts(): RuntimeFacts {
  return {
    units: [],
    unitOfFile: new Map(),
    endpoints: [],
    calls: [],
    messages: [],
    stores: [],
    workers: [],
    auth: [],
    resources: [],
    hostLinks: []
  };
}

/**
 * True when the code says anything about a running system: routes, calls, stores, messages,
 * background work, or processes and resources a host wires together. A plain library has none.
 */
export function hasRuntimeFacts(facts: RuntimeFacts | undefined): boolean {
  if (!facts) return false;
  return (
    facts.endpoints.length > 0 ||
    facts.calls.length > 0 ||
    facts.stores.length > 0 ||
    facts.messages.length > 0 ||
    facts.workers.length > 0 ||
    facts.resources.length > 0 ||
    facts.hostLinks.length > 0 ||
    facts.units.some((u) => u.kind === "host" || u.hostName !== undefined)
  );
}

export interface CollectRuntimeFactsOptions {
  /** The commit (or any name of one) to read; absent or `WORKING` reads the working tree. */
  revision?: string;
  /** Told, in plain words, what was left out and why. */
  log?: (message: string) => void;
  /** Most files read (defaults to `MAX_RUNTIME_FILES`). */
  maxFiles?: number;
  /** Most bytes of file content read in all (defaults to `MAX_RUNTIME_BYTES`). */
  maxBytes?: number;
}

const SOURCE_EXTENSIONS = new Set([".cs", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".jsx", ".svelte", ".vue", ".py", ".go", ".java", ".kt"]);
const MAX_FILE_BYTES = 400_000;
/** Most files one read looks at; manifests and host files come first, tests last. */
export const MAX_RUNTIME_FILES = 8000;
/** Most bytes of file content one read looks at in all, so a repository of large files never fills the memory. */
export const MAX_RUNTIME_BYTES = 128 * 1024 * 1024;
const SLICE_MS = 8;
const READ_BATCH = 64;
/** A `git cat-file --batch` run reads at most this many objects or bytes before the next one starts. */
const BLOB_BATCH_OBJECTS = 1000;
const BLOB_BATCH_BYTES = 16 * 1024 * 1024;

const posix = (p: string) => p.replace(/\\/g, "/");

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
}

/** Gives the event loop back once a slice of work has run, so a large repository never freezes the server. */
function makeBreather(): () => Promise<void> {
  let slice = Date.now();
  return async () => {
    if (Date.now() - slice < SLICE_MS) return;
    await new Promise<void>((resolve) => setImmediate(resolve));
    slice = Date.now();
  };
}

/** Test code declares fake routes and calls; it is not the running system. */
export function isTestPath(file: string): boolean {
  return (
    /(?:^|\/)(?:tests?|__tests__|specs?|e2e|testing|fixtures?|mocks?)\//i.test(file) ||
    /(?:^|\/)[^/]*\.Tests?(?:\.[^/]*)?\//.test(file) ||
    /\.(?:test|spec)\.[a-z0-9]+$/i.test(file) ||
    /Tests?\.cs$/.test(file)
  );
}

function isManifest(file: string): boolean {
  const base = path.posix.basename(file).toLowerCase();
  return (
    base.endsWith(".csproj") ||
    base.endsWith(".fsproj") ||
    base === "package.json" ||
    base === "pyproject.toml" ||
    base === "go.mod" ||
    base === "dockerfile" ||
    base.startsWith("dockerfile.") ||
    base.endsWith(".dockerfile") ||
    base.endsWith(".bicep") ||
    /^(?:docker-)?compose(?:\.[\w-]+)?\.ya?ml$/.test(base)
  );
}

function isConfigFile(file: string): boolean {
  return /^appsettings(?:\.[\w-]+)?\.json$/i.test(path.posix.basename(file));
}

function isRelevant(file: string): boolean {
  return (
    !isInAnalysisIgnoredDir(file) &&
    (SOURCE_EXTENSIONS.has(path.posix.extname(file).toLowerCase()) || isManifest(file) || isConfigFile(file) || file.endsWith(".proto"))
  );
}

/** Which files are read first when there are more than the limit: manifests and host files, then source, then tests. */
function readPriority(file: string): number {
  const hostFile = isManifest(file) || isConfigFile(file) || (/apphost/i.test(file) && file.endsWith(".cs"));
  const test = isTestPath(file);
  if (hostFile) return test ? 2 : 0;
  return test ? 3 : 1;
}

/** The files to read, best first, cut at the limit (and the log told how many were left out). */
function chooseFiles<T extends { path: string }>(all: T[], max: number, log?: (message: string) => void): T[] {
  const relevant = all.filter((f) => isRelevant(f.path));
  if (relevant.length <= max) return relevant;
  const ranked = relevant.map((f, i) => ({ f, i, p: readPriority(f.path) })).sort((a, b) => a.p - b.p || a.i - b.i);
  const kept = ranked.slice(0, max).sort((a, b) => a.i - b.i).map((r) => r.f);
  log?.(`Runtime facts: the repository has ${relevant.length} files worth reading; read ${max} (manifests and app hosts first, tests last) and left out ${relevant.length - max}.`);
  return kept;
}

/**
 * The files whose contents fit in the byte budget together, taken best first (manifests and app
 * hosts, then source, then tests); reading stops at the first file that would go past it.
 */
function withinByteBudget<T extends { path: string; size?: number }>(files: T[], maxBytes: number, log?: (message: string) => void): T[] {
  const ranked = files.map((f, i) => ({ f, i, p: readPriority(f.path) })).sort((a, b) => a.p - b.p || a.i - b.i);
  let total = 0;
  let kept = 0;
  while (kept < ranked.length && total + (ranked[kept]!.f.size ?? 0) <= maxBytes) {
    total += ranked[kept]!.f.size ?? 0;
    kept += 1;
  }
  if (kept === ranked.length) return files;
  log?.(
    `Runtime facts: the files worth reading hold more than ${Math.round(maxBytes / (1024 * 1024))} MB; read the first ${kept} (manifests and app hosts first, tests last) and left out ${ranked.length - kept}.`
  );
  return ranked.slice(0, kept).sort((a, b) => a.i - b.i).map((r) => r.f);
}

/** Runs git and gives back everything it wrote, however long (null when it fails). */
function gitBytes(repoPath: string, args: string[], input = "", timeoutMs = 120_000): Promise<Buffer | null> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn("git", args, { cwd: repoPath, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    } catch {
      resolve(null);
      return;
    }
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout!.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(code === 0 ? Buffer.concat(chunks) : null);
    });
    child.stdin!.on("error", () => undefined);
    child.stdin!.end(input);
  });
}

/** One file to read: where it is, and the version that tells whether it changed since the last read. */
interface FileToRead {
  path: string;
  /** The git blob id of its content, when known before reading (a commit's files). */
  blob?: string;
  /** Its size in bytes, when known before reading. */
  size?: number;
  /** The working tree's stamp: size and modification time. */
  stamp?: string;
  /** Absolute path, for a working-tree file. */
  full?: string;
}

/** The files of a commit: never a symbolic link or a submodule, never past the size limit. */
async function committedFiles(repoPath: string, commit: string): Promise<FileToRead[]> {
  const [tree, prefixOut] = await Promise.all([
    gitBytes(repoPath, ["ls-tree", "-r", "-l", "-z", "--full-tree", commit]),
    runCmd("git", ["rev-parse", "--show-prefix"], repoPath, 10_000)
  ]);
  if (!tree) return [];
  const prefix = prefixOut.code === 0 ? posix(prefixOut.stdout.trim()) : "";
  const out: FileToRead[] = [];
  for (const line of tree.toString("utf8").split("\0")) {
    const m = /^(\d+) (\w+) ([0-9a-f]+)\s+(\d+|-)\t([\s\S]+)$/.exec(line);
    if (!m || m[2] !== "blob" || m[1] === "120000" || m[4] === "-" || Number(m[4]) > MAX_FILE_BYTES) continue;
    const rel = m[5]!;
    if (prefix && !rel.startsWith(prefix)) continue;
      out.push({ path: rel.slice(prefix.length), blob: m[3]!, size: Number(m[4]) });
  }
  return out;
}

/** Reads blobs in `git cat-file --batch` runs, one run at a time: each run's contents go to `visit` and are let go before the next run starts. */
async function forEachBlobBatch(
  repoPath: string,
  blobs: Array<{ blob: string; size: number }>,
  breathe: () => Promise<void>,
  visit: (contents: ReadonlyMap<string, Buffer>) => Promise<void>
): Promise<void> {
  const unique = Array.from(new Map(blobs.map((b) => [b.blob, b])).values());
  let i = 0;
  while (i < unique.length) {
    const batch: string[] = [];
    let bytes = 0;
    while (i < unique.length && batch.length < BLOB_BATCH_OBJECTS && (batch.length === 0 || bytes + unique[i]!.size <= BLOB_BATCH_BYTES)) {
      batch.push(unique[i]!.blob);
      bytes += unique[i]!.size;
      i += 1;
    }
    const buf = await gitBytes(repoPath, ["cat-file", "--batch"], `${batch.join("\n")}\n`);
    if (!buf) continue;
    const contents = new Map<string, Buffer>();
    let pos = 0;
    while (pos < buf.length) {
      const nl = buf.indexOf(10, pos);
      if (nl < 0) break;
      const [sha, type, size] = buf.toString("utf8", pos, nl).split(" ");
      if (type === "missing" || size === undefined) {
        pos = nl + 1;
        continue;
      }
      const end = nl + 1 + Number(size);
      if (type === "blob" && Number(size) <= MAX_FILE_BYTES) contents.set(sha!, buf.subarray(nl + 1, end));
      pos = end + 1;
    }
    await visit(contents);
    await breathe();
  }
}

/** The working tree's files, as git lists them (tracked and new, ignored ones left out), or a walk outside git. */
async function workingFileNames(repoPath: string): Promise<string[]> {
  const listed = await gitBytes(repoPath, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], "", 60_000);
  if (listed && listed.length > 0) return Array.from(new Set(listed.toString("utf8").split("\0").filter(Boolean).map(posix)));
  const out: string[] = [];
  const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
    if (depth > 8 || out.length > MAX_RUNTIME_FILES * 4) return;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink() || (entry.name.startsWith(".") && entry.name !== ".github")) continue;
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!isInAnalysisIgnoredDir(`${r}/x`)) await walk(path.join(dir, entry.name), r, depth + 1);
      } else if (entry.isFile()) out.push(r);
    }
  };
  await walk(repoPath, "", 0);
  return out;
}

/**
 * Stats the working tree's files, inside the repository only: symbolic links and junctions are
 * skipped (they can point anywhere on the machine) and so is anything past the size limit, before
 * a byte is read.
 */
async function statWorkingFiles(repoPath: string, names: string[], breathe: () => Promise<void>): Promise<FileToRead[]> {
  let root: string;
  try {
    root = await fs.promises.realpath(repoPath);
  } catch {
    return [];
  }
  const realDirs = new Map<string, Promise<string | null>>();
  const realDir = (dir: string) => {
    let hit = realDirs.get(dir);
    if (!hit) {
      hit = fs.promises.realpath(dir).catch(() => null);
      realDirs.set(dir, hit);
    }
    return hit;
  };
  const inside = (real: string) => real === root || real.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
  const out: FileToRead[] = [];
  for (let i = 0; i < names.length; i += READ_BATCH) {
    const batch = names.slice(i, i + READ_BATCH);
    const stats = await Promise.all(
      batch.map(async (rel) => {
        const full = path.join(repoPath, rel);
        try {
          const stat = await fs.promises.lstat(full);
          if (stat.isSymbolicLink() || !stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
          const dir = await realDir(path.dirname(full));
          if (!dir || !inside(path.join(dir, path.basename(full)))) return null;
          return { path: rel, full, size: stat.size, stamp: `${stat.size}:${stat.mtimeMs}` } satisfies FileToRead;
        } catch {
          return null;
        }
      })
    );
    for (const s of stats) if (s) out.push(s);
    await breathe();
  }
  return out;
}

/** Reads one working-tree file, checking its size on the open handle before reading it. */
async function readWorkingFile(full: string): Promise<Buffer | null> {
  let handle: fs.promises.FileHandle | undefined;
  try {
    handle = await fs.promises.open(full, "r");
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
    const buf = await handle.readFile();
    return buf.length > MAX_FILE_BYTES ? null : buf;
  } catch {
    return null;
  } finally {
    await handle?.close().catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------------------------
// Small scanners
// ---------------------------------------------------------------------------------------------

/** Text with comments blanked (keeping line breaks and string literals). */
function stripComments(text: string, lang: "c" | "py"): string {
  if (lang === "py") return text.replace(/(^|[^"'\w])#[^\n]*/g, "$1");
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    const n = text[i + 1];
    if (c === "/" && n === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const start = i;
      i += 1;
      while (i < text.length && text[i] !== c && !(c !== "`" && text[i] === "\n")) {
        if (text[i] === "\\") i += 1;
        i += 1;
      }
      out += text.slice(start, i + 1);
      i += 1;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

/** The argument starting at `start`, up to the first top-level `,` or the closing `)`. */
function readArgument(text: string, start: number): string {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const c = text[i]!;
    if (c === '"' || c === "'" || c === "`") {
      i += 1;
      while (i < text.length && text[i] !== c) {
        if (text[i] === "\\") i += 1;
        i += 1;
      }
    } else if (c === "(" || c === "[" || c === "{") depth += 1;
    else if (c === ")" || c === "]" || c === "}") {
      if (depth === 0) break;
      depth -= 1;
    } else if ((c === "," || c === ";") && depth === 0) break;
    i += 1;
  }
  return text.slice(start, i).trim();
}

/** The arguments of a call whose first argument starts at `start` (just after its `(`). */
function readArguments(text: string, start: number, max = 6): string[] {
  const args: string[] = [];
  let i = start;
  while (args.length < max && i < text.length) {
    const arg = readArgument(text, i);
    args.push(arg);
    let j = text.indexOf(arg, i) + arg.length;
    if (arg === "") j = i;
    while (j < text.length && /\s/.test(text[j]!)) j += 1;
    if (text[j] !== ",") break;
    i = j + 1;
  }
  return args.filter(Boolean);
}

/** The statement starting at `start`, up to its `;` at the same depth (or a blank line). */
function readStatement(text: string, start: number, max = 1600): string {
  let depth = 0;
  for (let i = start; i < Math.min(text.length, start + max); i += 1) {
    const c = text[i]!;
    if (c === "(" || c === "{" || c === "[") depth += 1;
    else if (c === ")" || c === "}" || c === "]") depth -= 1;
    else if (c === ";" && depth <= 0) return text.slice(start, i);
    if (depth < 0) return text.slice(start, i);
  }
  return text.slice(start, Math.min(text.length, start + max));
}

const PLACEHOLDER = "{}";

/**
 * String constants of the repository (C# `const string`, `static readonly string`, expression-bodied
 * path helpers, TS/JS `const NAME = "..."`), so a route declared as `Routes.Orders` reads as
 * the path it is.
 */
class ConstantTable {
  private readonly byName = new Map<string, string[]>();
  private readonly cache = new Map<string, string | null>();

  add(name: string, expr: string, owner?: string): void {
    for (const key of owner ? [name, `${owner}.${name}`] : [name]) {
      const list = this.byName.get(key) ?? [];
      if (!list.includes(expr)) list.push(expr);
      this.byName.set(key, list);
    }
  }

  /** The value of an identifier (`Name`, `Owner.Name`), when it is one unambiguous string. */
  lookup(name: string, depth = 0): string | null {
    if (this.cache.has(name)) return this.cache.get(name)!;
    const list = this.byName.get(name) ?? this.byName.get(name.split(".").pop()!);
    if (!list || depth > 6) return null;
    this.cache.set(name, null);
    const values = Array.from(new Set(list.map((e) => this.evaluate(e, depth + 1)).filter((v): v is string => v !== null)));
    const value = values.length === 1 ? values[0]! : null;
    this.cache.set(name, value);
    return value;
  }

  /** Evaluates a string expression: literals, interpolations, `+` and known constants; null when it can't. */
  evaluate(expr: string, depth = 0): string | null {
    const e = expr.trim();
    if (!e) return null;
    const parts = splitTopLevel(e, "+");
    if (parts.length > 1) {
      const values = parts.map((p) => this.evaluate(p, depth));
      return values.every((v) => v !== null) ? values.join("") : null;
    }
    let m = /^\$@?"((?:[^"\\]|\\.)*)"$|^@?\$"((?:[^"\\]|\\.)*)"$/.exec(e);
    if (m) return this.interpolate(m[1] ?? m[2] ?? "", /\{\{|\}\}/, depth);
    m = /^@?"((?:[^"\\]|\\.|"")*)"$/.exec(e) ?? /^'((?:[^'\\]|\\.)*)'$/.exec(e);
    if (m) return m[1]!;
    m = /^`((?:[^`\\]|\\.)*)`$/.exec(e);
    if (m) return m[1]!.replace(/\$\{([^}]*)\}/g, (_, inner: string) => this.lookup(inner.trim(), depth) ?? PLACEHOLDER);
    m = /^([A-Za-z_][\w.]*)\s*(?:\(.*\))?$/.exec(e);
    if (m) return this.lookup(m[1]!, depth);
    return null;
  }

  /** C# interpolation: `{{` and `}}` are literal braces, `{expr[:format]}` a hole. */
  private interpolate(body: string, _escapes: RegExp, depth: number): string {
    let out = "";
    for (let i = 0; i < body.length; i += 1) {
      const c = body[i]!;
      if ((c === "{" || c === "}") && body[i + 1] === c) {
        out += c;
        i += 1;
      } else if (c === "{") {
        const end = body.indexOf("}", i);
        if (end < 0) break;
        const name = body.slice(i + 1, end).split(":")[0]!.trim();
        out += /^[A-Za-z_][\w.]*$/.test(name) ? this.lookup(name, depth) ?? `{${name}}` : PLACEHOLDER;
        i = end;
      } else out += c;
    }
    return out;
  }
}

function splitTopLevel(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]!;
    if (c === '"' || c === "'" || c === "`") {
      const q = c;
      i += 1;
      while (i < text.length && text[i] !== q) {
        if (text[i] === "\\") i += 1;
        i += 1;
      }
    } else if (c === "(" || c === "[" || c === "{") depth += 1;
    else if (c === ")" || c === "]" || c === "}") depth -= 1;
    else if (c === sep && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim());
}

/** A route reduced to its shape, for matching a call to the endpoint it reaches. */
export function routeShape(route: string): string {
  let p = route.trim().replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0]!;
  p = p.replace(/\{[^}]*\}/g, PLACEHOLDER).replace(/:\w+/g, PLACEHOLDER).replace(/\/+/g, "/");
  if (!p.startsWith("/")) p = `/${p}`;
  return p.length > 1 ? p.replace(/\/$/, "").toLowerCase() : p;
}

/**
 * True when the called route is the declared one. A literal segment must equal a literal segment; a
 * placeholder in the call (a value filled in at run time) matches anything. A client may call relative
 * to a base address that holds the route's leading segments, so the call may match the route's tail,
 * but then it needs at least two literal segments to be told apart from any other route.
 */
export function routeMatches(called: string, declared: string): boolean {
  const a = routeShape(called).split("/").filter(Boolean);
  const b = routeShape(declared).split("/").filter(Boolean);
  if (a.length === 0 || b.length === 0 || a.length > b.length) return false;
  const literals = a.filter((s) => s !== PLACEHOLDER).length;
  if (literals === 0 || (a.length < b.length && literals < 2)) return false;
  const tail = b.slice(b.length - a.length);
  return a.every((s, i) => s === PLACEHOLDER || s === tail[i]);
}

function looksLikeRoute(value: string): boolean {
  return /^\/[\w{}.:~-]/.test(value) && !/\s/.test(value) && !/\.(?:png|svg|jpe?g|css|js|json|html|ico|md)$/i.test(value);
}

const NOT_SERVICE_HOSTS =
  /(?:^|\.)(?:schemas\.|w3\.org|example\.(?:com|org)|localhost|127\.0\.0\.1|0\.0\.0\.0|json-schema\.org|aka\.ms|github\.com\/[^/]+\/[^/]+\/(?:issues|blob)|learn\.microsoft\.com|docs\.|xmlsoap\.org|opensource\.org|apache\.org|mozilla\.org)/i;

// ---------------------------------------------------------------------------------------------
// Per-language readers
// ---------------------------------------------------------------------------------------------

function langOf(file: string): "cs" | "js" | "py" | "go" | "java" | null {
  const ext = path.posix.extname(file).toLowerCase();
  if (ext === ".cs") return "cs";
  if ([".ts", ".tsx", ".js", ".mjs", ".cjs", ".jsx", ".svelte", ".vue"].includes(ext)) return "js";
  if (ext === ".py") return "py";
  if (ext === ".go") return "go";
  if (ext === ".java" || ext === ".kt") return "java";
  return null;
}

type ConstantEntry = [name: string, expr: string, owner?: string];

function collectConstants(file: string, text: string): ConstantEntry[] {
  const out: ConstantEntry[] = [];
  const lang = langOf(file);
  if (lang === "cs") {
    const classAt: Array<{ at: number; name: string }> = [];
    for (const m of text.matchAll(/\b(?:class|record|struct)\s+(\w+)/g)) classAt.push({ at: m.index!, name: m[1]! });
    const ownerAt = (i: number) => {
      let owner: string | undefined;
      for (const c of classAt) if (c.at < i) owner = c.name;
      return owner;
    };
    const add = (name: string, expr: string, owner: string | undefined) => out.push(owner ? [name, expr, owner] : [name, expr]);
    for (const m of text.matchAll(/\b(?:const|static\s+readonly)\s+string\s+(\w+)\s*=\s*/g)) {
      add(m[1]!, readArgument(text, m.index! + m[0].length), ownerAt(m.index!));
    }
    for (const m of text.matchAll(/\bstatic\s+string\s+(\w+)\s*\([^)]*\)\s*=>\s*/g)) {
      add(m[1]!, readArgument(text, m.index! + m[0].length), ownerAt(m.index!));
    }
  } else if (lang === "js") {
    for (const m of text.matchAll(/\b(?:export\s+)?const\s+([A-Za-z_]\w*)\s*=\s*(?=["'`])/g)) {
      out.push([m[1]!, readArgument(text, m.index! + m[0].length)]);
    }
  } else if (lang === "py") {
    for (const m of text.matchAll(/^([A-Z_][A-Z0-9_]*)\s*=\s*(?=["'])/gm)) {
      out.push([m[1]!, readArgument(text, m.index! + m[0].length)]);
    }
  }
  return out;
}

const METHOD_NAMES = ["Get", "Post", "Put", "Delete", "Patch"];

function authOfStatement(statement: string): RuntimeEndpoint["auth"] {
  if (/\.AllowAnonymous\s*\(|\[AllowAnonymous\]/.test(statement)) return "anonymous";
  if (/\.RequireAuthorization\s*\(|\[Authorize\b/.test(statement)) return "required";
  return undefined;
}

function readEndpoints(file: string, text: string, table: ConstantTable): RuntimeEndpoint[] {
  const lang = langOf(file);
  const out: RuntimeEndpoint[] = [];
  const add = (method: string, route: string | null, auth?: RuntimeEndpoint["auth"]) => {
    if (route === null) return;
    const p = route.startsWith("/") || route === "" ? route || "/" : `/${route}`;
    out.push({ file, method: method.toUpperCase(), path: p.replace(/\/+/g, "/"), ...(auth ? { auth } : {}) });
  };
  if (lang === "cs") {
    // Route groups: `var g = app.MapGroup(prefix)...` (nested groups add up).
    const groups = new Map<string, { prefix: string; auth?: RuntimeEndpoint["auth"] }>();
    for (const m of text.matchAll(/\bvar\s+(\w+)\s*=\s*(\w+)\.MapGroup\s*\(/g)) {
      const parent = groups.get(m[2]!);
      const prefix = table.evaluate(readArgument(text, m.index! + m[0].length)) ?? PLACEHOLDER;
      const statement = readStatement(text, m.index!);
      groups.set(m[1]!, {
        prefix: `${parent?.prefix ?? ""}${prefix}`,
        auth: authOfStatement(statement) ?? parent?.auth
      });
    }
    for (const m of text.includes(".Map") ? text.matchAll(/\b(\w+)\.Map(Get|Post|Put|Delete|Patch|Methods)\s*\(/g) : []) {
      const group = groups.get(m[1]!);
      const argStart = m.index! + m[0].length;
      const routeExpr = readArgument(text, argStart);
      const route = table.evaluate(routeExpr);
      const statement = readStatement(text, m.index!);
      let method = m[2]!;
      if (method === "Methods") {
        const verbs = /new\s*\[\]\s*\{([^}]*)\}|\[([^\]]*)\]/.exec(statement.slice(routeExpr.length));
        method = (verbs?.[1] ?? verbs?.[2] ?? "ANY").replace(/["\s]/g, "").split(",")[0] || "ANY";
      }
      add(method, route === null ? null : `${group?.prefix ?? ""}${route}`, authOfStatement(statement) ?? group?.auth);
    }
    // Controllers: [Route("prefix")] on the class, [HttpGet("tail")] on actions.
    const classRoute = /\[Route\(\s*("(?:[^"\\]|\\.)*")\s*\)\][\s\S]{0,400}?\bclass\s+(\w+)/.exec(text);
    const controller = /\bclass\s+(\w+?)Controller\b/.exec(text)?.[1];
    if (classRoute || /\[ApiController\]/.test(text)) {
      const prefix = (classRoute ? table.evaluate(classRoute[1]!) ?? "" : "").replace(/\[controller\]/gi, controller ?? "");
      const classAuth = /\[Authorize\b/.test(text.slice(0, classRoute?.index ?? 0) + (classRoute?.[0] ?? "")) ? "required" : undefined;
      for (const m of text.matchAll(/\[Http(Get|Post|Put|Delete|Patch)(?:\(\s*("(?:[^"\\]|\\.)*")\s*\))?\]/g)) {
        const tail = m[2] ? table.evaluate(m[2]) ?? "" : "";
        const joined = tail.startsWith("/") || tail.startsWith("~") ? tail.replace(/^~/, "") : `${prefix}/${tail}`;
        add(m[1]!, joined.replace(/\/$/, "") || "/", classAuth);
      }
    }
  } else if (lang === "js") {
    for (const m of text.matchAll(/\b(?:app|router|server|api|fastify|route|r|hono)\.(get|post|put|delete|patch|all)\s*\(\s*(["'`])/gi)) {
      add(m[1] === "all" ? "ANY" : m[1]!, table.evaluate(readArgument(text, m.index! + m[0].length - 1)));
    }
    // NestJS: `@Controller("albums")` on the class, `@Get(":id")` on its methods.
    if (/@Controller\s*\(/.test(text)) {
      const controllers = Array.from(text.matchAll(/@Controller\s*\(/g), (m) => {
        const arg = readArgument(text, m.index! + m[0].length);
        const prefix = arg.startsWith("{") ? propertyOf(arg, "path") : arg;
        return { at: m.index!, prefix: prefix ? table.evaluate(prefix) ?? PLACEHOLDER : "" };
      });
      for (const m of text.matchAll(/@(Get|Post|Put|Delete|Patch|All|Head|Options)\s*\(/g)) {
        const controller = controllers.filter((c) => c.at < m.index!).pop();
        if (!controller) continue;
        const arg = readArgument(text, m.index! + m[0].length);
        const tail = arg ? table.evaluate(arg) : "";
        if (tail === null) continue;
        add(m[1] === "All" ? "ANY" : m[1]!, `/${controller.prefix.replace(/^\/|\/$/g, "")}/${tail.replace(/^\//, "")}`.replace(/\/+$/, "") || "/");
      }
    }
    // Hand-written routing: `pathname === "/api/x"`, `url.startsWith("/api/x")`, `case "/api/x":`.
    for (const m of text.matchAll(/(?:pathname|url|path|route)(?:\.pathname)?\s*(?:===?|\.startsWith\(|\.match\(\s*\/\^?)\s*["'`]?(\/[\w/{}:.-]+)/g)) {
      const statement = text.slice(Math.max(0, m.index! - 120), m.index! + 160);
      const method = /method\s*===?\s*["'](GET|POST|PUT|DELETE|PATCH)["']/.exec(statement)?.[1] ?? "ANY";
      if (looksLikeRoute(m[1]!)) add(method, m[1]!.replace(/\\\//g, "/"));
    }
  } else if (lang === "py") {
    for (const m of text.matchAll(/@\w+\.(get|post|put|delete|patch|route|api_route)\(\s*(["'])([^"']+)\2/g)) {
      add(m[1] === "route" || m[1] === "api_route" ? "ANY" : m[1]!, m[3]!);
    }
  } else if (lang === "go") {
    for (const m of text.matchAll(/\.(?:HandleFunc|Handle|GET|POST|PUT|DELETE|PATCH)\(\s*"([^"]+)"/g)) {
      const verb = /\.(GET|POST|PUT|DELETE|PATCH)\(/.exec(m[0])?.[1] ?? "ANY";
      const parts = m[1]!.split(" ");
      add(parts.length > 1 ? parts[0]! : verb, parts[parts.length - 1]!);
    }
  } else if (lang === "java") {
    const prefix = /@RequestMapping\(\s*(?:value\s*=\s*)?"([^"]*)"/.exec(text)?.[1] ?? "";
    for (const m of text.matchAll(/@(Get|Post|Put|Delete|Patch)Mapping(?:\(\s*(?:value\s*=\s*)?"([^"]*)")?/g)) {
      add(m[1]!, `${prefix}/${m[2] ?? ""}`.replace(/\/+$/, "") || "/");
    }
  }
  return out;
}

const HTTP_CLIENT_SIGNAL: Record<string, RegExp> = {
  cs: /\b(?:HttpClient|HttpRequestMessage|CreateClient|Refit)\b|\bhttp\w*\s*\??\.\s*\w+Async\b/i,
  js: /\b(?:fetch|axios|got|ky|superagent|ofetch|EventSource)\b/,
  py: /\b(?:requests|httpx|aiohttp)\b/,
  go: /\bhttp\.(?:Get|Post|Head|NewRequest)/,
  java: /\b(?:RestTemplate|restTemplate|WebClient|webClient)\b/
};

const VERBS = new Set(["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"]);

/** One place the code calls out over HTTP: the URL argument as written, and what it says about the verb and base address. */
interface ClientCallSite {
  url: string;
  method?: string;
  /** The base address expression, when the call goes through a client that has one. */
  base?: string;
  /** A C# receiver or named client whose base address is set elsewhere. */
  receiver?: string;
  namedClient?: string;
  /** The type the call sits in (a typed client, a Refit interface). */
  owner?: string;
  /** A leading `/` replaces the base address's path (.NET `Uri` rules), instead of being appended. */
  rootRelative?: boolean;
}

/** A base address registered for a typed or named client (`AddHttpClient<T>(c => c.BaseAddress = ...)`). */
interface ClientRegistration {
  file: string;
  /** Type names (typed clients) or name expressions (named clients) it registers. */
  types: string[];
  name?: string;
  base: string;
}

function verbOf(value: string | null | undefined): string | undefined {
  const v = value?.replace(/^HttpMethod\.|^http\.Method/i, "").toUpperCase();
  return v && VERBS.has(v) ? v : undefined;
}

/** The value of `key` in an object literal (`{ method: "POST" }`), as written. */
function propertyOf(objectText: string, key: string): string | undefined {
  const m = new RegExp(`(?:^|[,{\\s])["']?${escapeRegExp(key)}["']?\\s*:\\s*`).exec(objectText);
  return m ? readArgument(objectText, m.index + m[0].length) : undefined;
}

/** `new Uri(x)`, `new(x)` -> `x`. */
function unwrapUri(expr: string | undefined): string {
  const e = (expr ?? "").trim();
  const m = /^new\s*(?:(?:System\.)?Uri)?\s*\(/.exec(e);
  return m ? readArgument(e, m[0].length) : e;
}

function isCsHttpClient(text: string, receiver: string): boolean {
  if (/^_?(?:http|\w*HttpClient)$/i.test(receiver)) return true;
  const r = escapeRegExp(receiver);
  return (
    new RegExp(`\\bHttpClient\\??\\s+${r}\\b`).test(text) ||
    new RegExp(`\\b${r}\\s*=\\s*(?:new\\s+HttpClient\\b|[\\w.]*CreateClient\\s*\\()`).test(text)
  );
}

/** Where a file calls out over HTTP: only the URL arguments of real client calls, never any string that looks like a route. */
function clientCallSites(lang: "cs" | "js" | "py" | "go" | "java", text: string): ClientCallSite[] {
  const out: ClientCallSite[] = [];
  const firstArg = (at: number) => readArgument(text, at);
  if (lang === "cs") {
    const types = Array.from(text.matchAll(/\b(?:class|interface|record)\s+(\w+)/g), (m) => ({ at: m.index!, name: m[1]! }));
    const ownerAt = (at: number) => {
      let owner: string | undefined;
      for (const t of types) {
        if (t.at >= at) break;
        owner = t.name;
      }
      return owner;
    };
    for (const m of text.matchAll(/\.\s*(Get|Post|Put|Delete|Patch)(?:AsJson|FromJson|String|Stream|ByteArray)?Async\s*(?:<(?:[^<>()]|<[^<>()]*>)*>)?\s*\(/g)) {
      const before = text.slice(Math.max(0, m.index! - 240), m.index!);
      const named = /CreateClient\s*\(\s*([^()]*)\)\s*$/.exec(before)?.[1];
      const receiver = /([A-Za-z_]\w*)\s*\??\s*$/.exec(before)?.[1];
      if (named === undefined && !(receiver && isCsHttpClient(text, receiver))) continue;
      out.push({
        url: unwrapUri(firstArg(m.index! + m[0].length)),
        method: verbOf(m[1]),
        ...(named !== undefined ? { namedClient: named } : receiver ? { receiver } : {}),
        ...(ownerAt(m.index!) ? { owner: ownerAt(m.index!)! } : {}),
        rootRelative: true
      });
    }
    // `new HttpRequestMessage(HttpMethod.Post, url)`, sent through the file's client.
    const sender = Array.from(text.matchAll(/\b([A-Za-z_]\w*)\s*\??\.\s*SendAsync\s*\(/g)).map((m) => m[1]!).find((r) => isCsHttpClient(text, r));
    for (const m of text.matchAll(/new\s+HttpRequestMessage\s*\(\s*HttpMethod\.(Get|Post|Put|Delete|Patch)\s*,\s*/g)) {
      out.push({
        url: unwrapUri(firstArg(m.index! + m[0].length)),
        method: verbOf(m[1]),
        ...(sender ? { receiver: sender } : {}),
        ...(ownerAt(m.index!) ? { owner: ownerAt(m.index!)! } : {}),
        rootRelative: true
      });
    }
    // Refit: the interface states the verb and route; its registration states the base address.
    if (/\bRefit\b/.test(text)) {
      for (const m of text.matchAll(/\[(Get|Post|Put|Delete|Patch)\s*\(\s*("(?:[^"\\]|\\.)*"|[\w.]+)\s*\)\]/g)) {
        const owner = ownerAt(m.index!);
        out.push({ url: m[2]!, method: verbOf(m[1]), ...(owner ? { owner } : {}), rootRelative: true });
      }
    }
  } else if (lang === "js") {
    const instances = new Map<string, string | undefined>();
    for (const m of text.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*(?:axios|ky|got)\.(?:create|extend)\s*\(/g)) {
      const config = firstArg(m.index! + m[0].length);
      instances.set(m[1]!, propertyOf(config, "baseURL") ?? propertyOf(config, "prefixUrl"));
    }
    for (const m of text.matchAll(/(?<![\w$.])(?:(?:window|globalThis|self)\.)?(fetch|axios|got|ky|ofetch|\$fetch)\s*\(/g)) {
      const args = readArguments(text, m.index! + m[0].length, 2);
      if (m[1] === "axios" && args[0]?.startsWith("{")) {
        const url = propertyOf(args[0], "url");
        if (url) out.push({ url, method: verbOf(propertyOf(args[0], "method")?.replace(/["'`]/g, "")) ?? "GET" });
        continue;
      }
      if (!args[0]) continue;
      const options = args[1];
      // Without options, or with options that name no method, these clients send GET.
      const stated = options?.startsWith("{") ? propertyOf(options, "method") : undefined;
      const method = options === undefined || (options.startsWith("{") && stated === undefined) ? "GET" : verbOf(stated?.replace(/["'`]/g, ""));
      out.push({ url: args[0], ...(method ? { method } : {}) });
    }
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\.(get|post|put|delete|patch|head)\s*(?:<[^<>()]*>)?\s*\(/g)) {
      const receiver = m[1]!;
      if (!["axios", "got", "ky", "superagent", "ofetch"].includes(receiver) && !instances.has(receiver)) continue;
      const url = firstArg(m.index! + m[0].length);
      const base = instances.get(receiver);
      if (url) out.push({ url, method: verbOf(m[2]), ...(base ? { base } : {}) });
    }
    for (const m of text.matchAll(/\bnew\s+EventSource\s*\(/g)) {
      const url = firstArg(m.index! + m[0].length);
      if (url) out.push({ url, method: "GET" });
    }
  } else if (lang === "py") {
    const sessions = new Map<string, string | undefined>();
    const baseOf = (args: string) => {
      const at = /\bbase_url\s*=\s*/.exec(args);
      return at ? readArgument(args, at.index + at[0].length) : undefined;
    };
    for (const m of text.matchAll(/\b(\w+)\s*=\s*(?:requests\.Session|httpx\.(?:Async)?Client|aiohttp\.ClientSession)\s*\(/g)) {
      sessions.set(m[1]!, baseOf(readStatement(text, m.index! + m[0].length, 400)));
    }
    for (const m of text.matchAll(/(?:requests\.Session|httpx\.(?:Async)?Client|aiohttp\.ClientSession)\s*\(([^)]*)\)\s*as\s+(\w+)/g)) {
      sessions.set(m[2]!, baseOf(m[1]!));
    }
    for (const m of text.matchAll(/\b(\w+)\.(get|post|put|delete|patch|head|request)\s*\(/g)) {
      const receiver = m[1]!;
      if (receiver !== "requests" && receiver !== "httpx" && !sessions.has(receiver)) continue;
      const args = readArguments(text, m.index! + m[0].length, 2);
      const base = sessions.get(receiver);
      const site = m[2] === "request" ? { url: args[1] ?? "", method: verbOf(args[0]?.replace(/["']/g, "")) } : { url: args[0] ?? "", method: verbOf(m[2]) };
      if (site.url) out.push({ ...site, ...(base ? { base } : {}) });
    }
  } else if (lang === "go") {
    for (const m of text.matchAll(/\bhttp\.(Get|Post|Head)\s*\(/g)) {
      out.push({ url: firstArg(m.index! + m[0].length), method: verbOf(m[1]) });
    }
    for (const m of text.matchAll(/\bhttp\.NewRequest(WithContext)?\s*\(/g)) {
      const args = readArguments(text, m.index! + m[0].length, 3);
      const offset = m[1] ? 1 : 0;
      if (args[offset + 1]) out.push({ url: args[offset + 1]!, method: verbOf(args[offset]!.replace(/["`]/g, "")) });
    }
  } else if (lang === "java") {
    for (const m of text.matchAll(/\b(\w+)\.(get|post|put|delete|patch)(?:For(?:Object|Entity))?\s*\(/g)) {
      const receiver = m[1]!;
      if (!/resttemplate/i.test(receiver) && !new RegExp(`\\bRestTemplate\\s+${escapeRegExp(receiver)}\\b`).test(text)) continue;
      const url = firstArg(m.index! + m[0].length);
      if (url) out.push({ url, method: verbOf(m[2]) });
    }
    for (const m of text.matchAll(/\.(get|post|put|delete|patch)\s*\(\s*\)\s*\.uri\s*\(/g)) {
      const url = firstArg(m.index! + m[0].length);
      if (url) out.push({ url, method: verbOf(m[1]) });
    }
  }
  return out.filter((s) => s.url);
}

/** Base addresses a C# file registers for typed, named and Refit clients. */
function clientRegistrations(file: string, text: string): ClientRegistration[] {
  if (langOf(file) !== "cs") return [];
  const out: ClientRegistration[] = [];
  for (const m of text.matchAll(/\bAdd(?:HttpClient|RefitClient)\s*(?:<\s*([\w.]+)\s*(?:,\s*([\w.]+)\s*)?>)?\s*\(/g)) {
    const statement = readStatement(text, m.index!);
    const at = /BaseAddress\s*=\s*/.exec(statement);
    if (!at) continue;
    const base = readArgument(statement, at.index + at[0].length);
    const types = [m[1], m[2]].filter((t): t is string => Boolean(t)).map((t) => t.split(".").pop()!);
    const name = types.length === 0 ? readArgument(text, m.index! + m[0].length) : undefined;
    out.push({ file, types, ...(name && !name.includes("=>") ? { name } : {}), base });
  }
  return out;
}

/** The base address a C# call goes through: set on its receiver, registered for its named or typed client, or the file's only one. */
function csBaseOf(text: string, site: ClientCallSite, registrations: readonly ClientRegistration[], table: ConstantTable): { base: string; file?: string } | undefined {
  if (site.receiver) {
    const r = escapeRegExp(site.receiver);
    const set = new RegExp(`\\b${r}\\s*\\.\\s*BaseAddress\\s*=\\s*`).exec(text);
    if (set) return { base: readArgument(text, set.index + set[0].length) };
    for (const m of text.matchAll(new RegExp(`\\b${r}\\s*=\\s*new\\b`, "g"))) {
      const statement = readStatement(text, m.index!);
      const at = /BaseAddress\s*=\s*/.exec(statement);
      if (at) return { base: readArgument(statement, at.index + at[0].length) };
    }
  }
  if (site.namedClient !== undefined) {
    const name = table.evaluate(site.namedClient);
    const reg = registrations.find((g) => g.name !== undefined && table.evaluate(g.name) === name && name !== null);
    if (reg) return { base: reg.base, file: reg.file };
  }
  if (site.owner) {
    const reg = registrations.find((g) => g.types.includes(site.owner!));
    if (reg) return { base: reg.base, file: reg.file };
  }
  const all = Array.from(text.matchAll(/\bBaseAddress\s*=\s*/g));
  if (all.length === 1) return { base: readArgument(text, all[0]!.index! + all[0]![0].length) };
  return undefined;
}

/** Configuration values a unit's appsettings files hold ("Services:Catalog" -> "http://catalog-api"). */
type ConfigValues = Map<string, string[]>;

function flattenConfig(raw: string): Array<[string, string]> {
  let json: unknown;
  try {
    json = JSON.parse(stripComments(raw, "c"));
  } catch {
    return [];
  }
  const out: Array<[string, string]> = [];
  const visit = (value: unknown, key: string) => {
    if (typeof value === "string") out.push([key, value]);
    else if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) visit(v, key ? `${key}:${k}` : k);
    }
  };
  visit(json, "");
  return out;
}

/** Evaluates a base address: a string or constant, a configuration value, or the fallback after `??` / `||`. */
function evaluateBase(expr: string, table: ConstantTable, config: ConfigValues | undefined): string | null {
  const inner = unwrapUri(expr);
  const direct = table.evaluate(inner);
  if (direct) return direct;
  const key =
    /\[\s*("[^"]*"|[\w.]+)\s*\]\s*!?\s*$/.exec(inner)?.[1] ??
    /\bGetValue\s*<\s*string\??\s*>\s*\(\s*("[^"]*"|[\w.]+)/.exec(inner)?.[1];
  const connection = /\bGetConnectionString\s*\(\s*("[^"]*"|[\w.]+)/.exec(inner)?.[1];
  const name = key ? table.evaluate(key) : connection ? `ConnectionStrings:${table.evaluate(connection) ?? ""}` : null;
  if (name && config) {
    const values = config.get(name) ?? [];
    if (new Set(values).size === 1) return values[0]!;
  }
  const fallback = /(?:\?\?|\|\|)\s*(["'`][^"'`]*["'`])\s*\)?\s*$/.exec(inner)?.[1];
  return fallback ? table.evaluate(fallback) : null;
}

/** Where a call goes: an outside host, a service the app host names, and the route on it. */
function targetOf(url: string, base: string | null, rootRelative: boolean): { host?: string; serviceName?: string; route?: string } | null {
  const absolute = /^(?:https?|https\+http|http\+https):\/\/([^/:?#]+)(?::\d+)?([^?#]*)/i;
  // A leading hole filled at run time (`${apiBase}/orders`) is a base address the code reads elsewhere.
  const value = url.trim().replace(/^\{[^}]*\}(?=\/)/, "");
  let host: string | undefined;
  let route: string;
  const own = absolute.exec(value);
  const fromBase = base ? absolute.exec(base.trim()) : null;
  if (own) {
    host = own[1];
    route = own[2] || "/";
  } else {
    if (/^[a-z][\w+.-]*:/i.test(value)) return null;
    host = fromBase?.[1];
    const basePath = (fromBase?.[2] ?? (base && base.startsWith("/") ? base : "")).replace(/\/+$/, "");
    route = value.startsWith("/") && rootRelative ? value : `${basePath}/${value.replace(/^\/+/, "")}`;
  }
  const out: { host?: string; serviceName?: string; route?: string } = {};
  if (host && !/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|\{.*\})$/i.test(host)) {
    const h = host.toLowerCase();
    if (h.includes(".")) {
      if (NOT_SERVICE_HOSTS.test(h + route)) return null;
      out.host = h;
      return out;
    }
    out.serviceName = h;
  }
  if (looksLikeRoute(route) && route.split("/").filter(Boolean).length > 0) out.route = route;
  return out.route || out.serviceName ? out : null;
}

/** Endpoints indexed by route (a literal segment and its place from the end) and by the deploy unit that serves them. */
class EndpointIndex {
  private readonly byRoute = new Map<string, RuntimeEndpoint[]>();
  private readonly byServiceRoute = new Map<string, RuntimeEndpoint[]>();

  constructor(endpoints: readonly RuntimeEndpoint[], unitOfFile: ReadonlyMap<string, string>) {
    for (const e of endpoints) {
      const segments = routeShape(e.path).split("/").filter(Boolean);
      const unit = unitOfFile.get(e.file);
      segments.forEach((s, i) => {
        if (s === PLACEHOLDER) return;
        const key = `${segments.length - 1 - i}:${s}`;
        EndpointIndex.add(this.byRoute, key, e);
        if (unit !== undefined) EndpointIndex.add(this.byServiceRoute, `${unit}\0${key}`, e);
      });
    }
  }

  private static add(map: Map<string, RuntimeEndpoint[]>, key: string, e: RuntimeEndpoint): void {
    const list = map.get(key);
    if (list) list.push(e);
    else map.set(key, [e]);
  }

  /** Endpoints the called route can reach, on one service when it is known. */
  candidates(route: string, service?: string): RuntimeEndpoint[] {
    const segments = routeShape(route).split("/").filter(Boolean);
    let key: string | undefined;
    for (let i = segments.length - 1; i >= 0 && key === undefined; i -= 1) {
      if (segments[i] !== PLACEHOLDER) key = `${segments.length - 1 - i}:${segments[i]}`;
    }
    if (key === undefined) return [];
    const list = (service !== undefined ? this.byServiceRoute.get(`${service}\0${key}`) : this.byRoute.get(key)) ?? [];
    return list.filter((e) => routeMatches(route, e.path));
  }
}

/** What the HTTP call pass needs from the whole repository. */
interface CallContext {
  table: ConstantTable;
  index: EndpointIndex;
  registrations: readonly ClientRegistration[];
  configOf: (file: string) => ConfigValues | undefined;
  /** Deploy unit id by the name an app host runs it under. */
  unitByHostName: ReadonlyMap<string, string>;
}

/**
 * Outgoing HTTP calls of a file, taken only from client-call arguments. A call is matched to the
 * endpoint it reaches when exactly one endpoint fits its route, its service and its verb; a call
 * several endpoints could serve, or whose verb no endpoint takes, is kept without a guess.
 */
function readCalls(file: string, text: string, ctx: CallContext): RuntimeCall[] {
  const lang = langOf(file);
  if (!lang || !HTTP_CLIENT_SIGNAL[lang]!.test(text)) return [];
  const out: RuntimeCall[] = [];
  const seen = new Set<string>();
  const push = (key: string, call: RuntimeCall) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(call);
  };
  for (const site of clientCallSites(lang, text)) {
    const url = ctx.table.evaluate(site.url);
    if (url === null) continue;
    let base: string | null = null;
    if (site.base) base = evaluateBase(site.base, ctx.table, ctx.configOf(file));
    else if (lang === "cs") {
      const found = csBaseOf(text, site, ctx.registrations, ctx.table);
      if (found) base = evaluateBase(found.base, ctx.table, ctx.configOf(found.file ?? file));
    }
    const target = targetOf(url, base, site.rootRelative === true);
    if (!target) continue;
    if (target.host) {
      push(`host:${target.host}`, { file, via: "http", host: target.host });
      continue;
    }
    const service = target.serviceName !== undefined ? ctx.unitByHostName.get(target.serviceName) : undefined;
    // A host no process of this repository runs under is somewhere else: its route is not looked up here.
    if (target.serviceName !== undefined && service === undefined) {
      push(`host:${target.serviceName}`, { file, via: "http", host: target.serviceName });
      continue;
    }
    const method = site.method;
    let candidates = target.route ? ctx.index.candidates(target.route, service).filter((e) => e.file !== file) : [];
    const exact = candidates.filter((e) => routeShape(e.path) === routeShape(target.route!));
    if (exact.length > 0) candidates = exact;
    let matching = method ? candidates.filter((e) => e.method === method || e.method === "ANY") : candidates;
    if (method && matching.some((e) => e.method === method)) matching = matching.filter((e) => e.method === method);
    const distinct = Array.from(new Map(matching.map((e) => [`${e.file}|${e.path}`, e])).values());
    if (distinct.length === 1) {
      const best = distinct[0]!;
      const verb = method ?? (best.method !== "ANY" ? best.method : undefined);
      push(`${verb ?? ""} ${best.path} ${best.file}`, { file, via: "http", ...(verb ? { method: verb } : {}), path: best.path, servedBy: best.file });
      continue;
    }
    // Several endpoints fit, or none takes this verb: the call is kept, unresolved.
    if (candidates.length === 0 && service === undefined) continue;
    const pathOut = target.route;
    push(`? ${method ?? ""} ${pathOut ?? ""} ${service ?? ""}`, {
      file,
      via: "http",
      ...(method ? { method } : {}),
      ...(pathOut ? { path: pathOut } : {}),
      ...(service !== undefined ? { service } : {})
    });
  }
  return out;
}

const STORE_PATTERNS: Array<{ re: RegExp; kind: string }> = [
  { re: /\bGetContainer\s*\(/g, kind: "cosmos container" },
  { re: /\.container\s*\(\s*(?=["'`])/g, kind: "cosmos container" },
  { re: /\bGetBlobContainerClient\s*\(/g, kind: "blob container" },
  { re: /\bGetQueueClient\s*\(/g, kind: "queue" },
  { re: /\bGetTableClient\s*\(/g, kind: "table" },
  { re: /\bCreate(?:Sender|Processor|Receiver)\s*\(/g, kind: "message queue" },
  { re: /\bGetDatabase\s*\(/g, kind: "database" },
  { re: /\bBucket\s*\(\s*(?=["'])/g, kind: "bucket" },
  { re: /\bmongoose\.model\s*\(/g, kind: "collection" },
  { re: /\bcollection\s*\(\s*(?=["'])/g, kind: "collection" }
];

const STORE_SIGNALS: Array<{ re: RegExp; kind: string }> = [
  { re: /\b(?:CosmosClient|@azure\/cosmos|Microsoft\.Azure\.Cosmos)\b/, kind: "cosmos database" },
  { re: /\b(?:BlobServiceClient|BlobContainerClient|@azure\/storage-blob|blobfuse)\b/, kind: "blob storage" },
  { re: /\b(?:DbContext|SqlConnection|NpgsqlConnection|PrismaClient|knex|sequelize|typeorm|sqlalchemy|psycopg|gorm|JdbcTemplate)\b/, kind: "sql database" },
  { re: /\b(?:IConnectionMultiplexer|ioredis|createClient\s*\(\s*\{\s*url:\s*["']redis|redis\.Redis|go-redis)\b/, kind: "cache" },
  { re: /\b(?:ServiceBusClient|KafkaProducer|KafkaConsumer|kafkajs|amqplib|RabbitMQ|confluent_kafka|sarama)\b/, kind: "message queue" },
  { re: /\b(?:MongoClient|mongoose)\b/, kind: "document database" },
  { re: /\b(?:S3Client|boto3\.client\(\s*["']s3)\b/, kind: "bucket" }
];

const GENERIC_SQL = "sql database";
const BULLMQ_QUEUE = "Redis job queue (BullMQ)";
const BULL_QUEUE = "Redis job queue (Bull)";

/**
 * Packages that name the store or messaging system a unit talks to, matched on an import (a
 * subpath such as `drizzle-orm/node-postgres` names the dialect) or on a manifest dependency.
 * A query builder that works with any SQL database says only "sql database".
 */
const PACKAGE_STORES: Array<{ re: RegExp; kind: string }> = [
  {
    re: /^(?:pg|pg-pool|pg-promise|postgres|@neondatabase\/serverless|@vercel\/postgres|@mikro-orm\/postgresql|drizzle-orm\/(?:node-postgres|postgres-js|pg-core|neon-http|neon-serverless|vercel-postgres))$/,
    kind: "PostgreSQL database"
  },
  { re: /^(?:mysql|mysql2(?:\/promise)?|@mikro-orm\/(?:mysql|mariadb)|drizzle-orm\/(?:mysql2|mysql-core|planetscale-serverless))$/, kind: "MySQL database" },
  { re: /^(?:sqlite3|better-sqlite3|@libsql\/client|@mikro-orm\/(?:sqlite|better-sqlite|libsql)|drizzle-orm\/(?:better-sqlite3|sqlite-core|libsql|bun-sqlite))$/, kind: "SQLite database" },
  { re: /^@mikro-orm\/mongodb$/, kind: "MongoDB document database" },
  { re: /^(?:kysely|drizzle-orm|@mikro-orm\/(?:core|knex|sql))$/, kind: GENERIC_SQL },
  { re: /^(?:bullmq|@nestjs\/bullmq)$/, kind: BULLMQ_QUEUE },
  { re: /^(?:bull|@nestjs\/bull)$/, kind: BULL_QUEUE },
  { re: /^(?:nats|nats\.ws|@nats-io\/[\w.-]+)$/, kind: "NATS message bus" }
];

/** Query builders name their dialect in code: `new PostgresDialect(...)`. */
const SQL_DIALECTS: Array<{ re: RegExp; kind: string }> = [
  { re: /\bPostgres(?:JS)?Dialect\b/, kind: "PostgreSQL database" },
  { re: /\bMysqlDialect\b/, kind: "MySQL database" },
  { re: /\b(?:Sqlite|Libsql)Dialect\b/, kind: "SQLite database" }
];

const isSqlKind = (kind: string) => /\b(?:sql|postgresql|mysql|sqlite)\b/i.test(kind);

/** The modules a JavaScript or TypeScript file imports or requires. */
function importedModules(text: string): string[] {
  return Array.from(text.matchAll(/(?:\bfrom\s*|\brequire\s*\(\s*|\bimport\s*\(\s*|^\s*import\s+)["']([^"']+)["']/gm), (m) => m[1]!);
}

/** The stores and messaging systems a list of packages names; a SQL product, when named, stands for the generic SQL database. */
function storesOfPackages(file: string, packages: Iterable<string>): RuntimeStore[] {
  const kinds = new Set<string>();
  for (const name of packages) for (const { re, kind } of PACKAGE_STORES) if (re.test(name)) kinds.add(kind);
  if (Array.from(kinds).some((k) => k !== GENERIC_SQL && isSqlKind(k))) kinds.delete(GENERIC_SQL);
  return Array.from(kinds, (kind) => ({ file, kind }));
}

/** The runtime dependencies a package.json lists. */
function packageDependencies(text: string): string[] {
  try {
    const pkg = JSON.parse(text) as { dependencies?: unknown };
    return pkg.dependencies && typeof pkg.dependencies === "object" ? Object.keys(pkg.dependencies) : [];
  } catch {
    return [];
  }
}

/** The job-queue package a file uses, when it uses one. */
function bullKindOf(file: string, text: string): string | undefined {
  if (langOf(file) !== "js") return undefined;
  const modules = importedModules(text);
  if (modules.some((m) => m === "bullmq" || m === "@nestjs/bullmq")) return BULLMQ_QUEUE;
  if (modules.some((m) => m === "bull" || m === "@nestjs/bull")) return BULL_QUEUE;
  return undefined;
}

const usesNats = (file: string, text: string) => langOf(file) === "js" && importedModules(text).some((m) => /^(?:nats|nats\.ws|@nats-io\/[\w.-]+)$/.test(m));

const NAME_ARG = `(["'\`][^"'\`]+["'\`]|[A-Z_][\\w.]*)`;

function readStores(file: string, text: string, table: ConstantTable): RuntimeStore[] {
  // Generated migrations repeat the model in every file; the model itself is read once.
  if (/(?:^|\/)Migrations\/|\.Designer\.cs$|ModelSnapshot\.cs$/.test(file)) return [];
  const out: RuntimeStore[] = [];
  const seen = new Set<string>();
  const push = (s: RuntimeStore) => {
    const key = `${s.kind}:${s.name ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(s);
  };
  // Attributes that name where a type is kept: [Table("orders")], [StoredIn(Databases.Shop, Containers.Orders)].
  for (const m of text.matchAll(/\[(\w*(?:Container|Table|Collection))\s*\(/g)) {
    const args = splitTopLevel(readStatement(text, m.index! + m[0].length - 1, 400).replace(/^\(|\)\s*\]?$/g, ""), ",");
    const name = args.map((a) => table.evaluate(a)).find((v): v is string => Boolean(v && /^[\w.:-]{2,64}$/.test(v)));
    if (name) push({ file, kind: m[1]!.toLowerCase().includes("table") ? "table" : "container", name });
  }
  for (const { re, kind } of STORE_PATTERNS) {
    for (const m of text.matchAll(re)) {
      // `GetContainer(database, container)`: the last argument names the place itself.
      const args = readArguments(text, m.index! + m[0].length);
      const name = table.evaluate(args[args.length - 1] ?? "");
      if (name && /^[\w.:-]{2,64}$/.test(name)) push({ file, kind, name });
    }
  }
  // Job queues name themselves where they are made or registered: `new Queue("emails")`, `registerQueue({ name: "emails" })`.
  const bullKind = bullKindOf(file, text);
  if (bullKind) {
    for (const m of text.matchAll(new RegExp(`\\bnew\\s+(?:Queue|Bull)\\s*\\(\\s*${NAME_ARG}|\\bregisterQueue\\s*\\(\\s*\\{\\s*name\\s*:\\s*${NAME_ARG}`, "g"))) {
      const name = table.evaluate(m[1] ?? m[2]!);
      if (name && /^[\w.:-]{2,64}$/.test(name)) push({ file, kind: bullKind, name });
    }
  }
  if (langOf(file) === "js") {
    const dialects = SQL_DIALECTS.filter((d) => d.re.test(text)).map((d) => ({ file, kind: d.kind }));
    const packaged = storesOfPackages(file, importedModules(text));
    const products = [...dialects, ...packaged.filter((s) => s.kind !== GENERIC_SQL)];
    for (const s of products) if (!out.some((o) => o.kind === s.kind)) push(s);
    if (packaged.some((s) => s.kind === GENERIC_SQL) && !out.some((o) => isSqlKind(o.kind))) push({ file, kind: GENERIC_SQL });
  }
  for (const { re, kind } of STORE_SIGNALS) {
    if (!re.test(text) || out.some((s) => s.kind.startsWith(kind.split(" ")[0]!))) continue;
    if (kind === GENERIC_SQL && out.some((s) => isSqlKind(s.kind))) continue;
    push({ file, kind });
  }
  return out;
}

function readWorkers(file: string, text: string): RuntimeWorker[] {
  const out: RuntimeWorker[] = [];
  const named = (re: RegExp, kind: RuntimeWorker["kind"]) => {
    for (const m of text.matchAll(re)) out.push({ file, kind, name: m[1]! });
  };
  named(/\bclass\s+(\w+)\s*(?:\([^)]*\))?\s*:\s*(?:[\w.]+\s*,\s*)*(?:BackgroundService|IHostedService)\b/g, "background");
  named(/\bclass\s+(\w+)\s*(?:\([^)]*\))?\s*:\s*(?:TaskOrchestrator|TaskOrchestration)\b/g, "orchestration");
  named(/\bclass\s+(\w+)\s*(?:\([^)]*\))?\s*:\s*(?:TaskActivity|AsyncTaskActivity)\b/g, "activity");
  named(/\[Function(?:Name)?\(\s*(?:nameof\((\w+)\)|"([^"]+)")[\s\S]{0,300}?\[(?:TimerTrigger)/g, "timer");
  named(/\[Function(?:Name)?\(\s*"([^"]+)"\)\][\s\S]{0,300}?\[(?:QueueTrigger|ServiceBusTrigger|EventHubTrigger|BlobTrigger)/g, "queue");
  named(/\[Function(?:Name)?\(\s*"([^"]+)"\)\][\s\S]{0,300}?\[OrchestrationTrigger/g, "orchestration");
  named(/\[Function(?:Name)?\(\s*"([^"]+)"\)\][\s\S]{0,300}?\[ActivityTrigger/g, "activity");
  named(/\bnew\s+(PeriodicTimer)\b/g, "timer");
  named(/\b(setInterval)\s*\(/g, "timer");
  if (bullKindOf(file, text)) {
    // A job-queue worker is named after the queue it takes jobs from.
    named(/\bnew\s+Worker\s*\(\s*["'`]([\w.:-]+)["'`]/g, "queue");
    named(/@Processor\s*\(\s*["'`]([\w.:-]+)["'`]/g, "queue");
  } else named(/\bnew\s+(Worker)\s*\(/g, "background");
  named(/\bcron\.(schedule)\s*\(/g, "timer");
  named(/@(?:\w+\.)?(task|shared_task)\b/g, "queue");
  const seen = new Set<string>();
  return out.filter((w) => {
    const key = `${w.kind}:${w.name}`;
    if (seen.has(key) || !w.name) return false;
    seen.add(key);
    return true;
  });
}

function readAuth(file: string, text: string): RuntimeAuth[] {
  const out: RuntimeAuth[] = [];
  if (/\b(?:AddAuthentication|AddJwtBearer|AddMicrosoftIdentityWebApi|UseAuthentication|RequireAuthorization|AuthenticationHandler<|\[Authorize\b|passport\.authenticate|jwt\.verify|verifyIdToken|@login_required|Depends\(\s*get_current_user)/.test(text)) {
    out.push({ file, kind: "checks-callers" });
  }
  if (/\b(?:GetTokenAsync|AcquireToken\w*|TokenCredential|DefaultAzureCredential|ManagedIdentityCredential|ClientSecretCredential|getToken\s*\()/.test(text)) {
    out.push({ file, kind: "gets-tokens" });
  }
  if (/\b(?:DelegatingHandler|Headers\.Authorization\s*=|\.Headers\.Add\(\s*"Authorization"|headers\s*:\s*\{[^}]*Authorization)/.test(text)) {
    out.push({ file, kind: "adds-headers" });
  }
  if (/\b(?:AddReverseProxy|MapReverseProxy|IHttpForwarder|http-proxy|createProxyMiddleware|httputil\.NewSingleHostReverseProxy)\b/.test(text)) {
    out.push({ file, kind: "forwards-requests" });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Calls that do not spell out a route: gRPC services, generated clients, messages
// ---------------------------------------------------------------------------------------------

/**
 * gRPC: services declared in .proto files, the files that implement them (a generated base class or
 * a server registration) and the files that call them (a generated client or stub), in any language.
 */
async function readGrpc(texts: ReadonlyMap<string, string>, unitOfFile: ReadonlyMap<string, string>, breathe: () => Promise<void>): Promise<RuntimeCall[]> {
  const services = new Set<string>();
  for (const [f, text] of texts) {
    if (!f.endsWith(".proto")) continue;
    for (const m of text.matchAll(/^\s*service\s+(\w+)\s*\{/gm)) services.add(m[1]!);
  }
  if (services.size === 0) return [];
  const sources = Array.from(texts).filter(
    ([f]) => langOf(f) && !isTestPath(f) && !/(?:_pb2(?:_grpc)?\.py|\.pb\.go|_grpc\.pb\.go|Grpc\.cs|_pb\.js|_grpc_pb\.js|\.pb\.ts)$/.test(f)
  );
  const out: RuntimeCall[] = [];
  for (const service of services) {
    const name = escapeRegExp(service);
    const serves = new RegExp(`\\b(?:${name}Base|${name}ImplBase|Register${name}Server|${name}Servicer|add_${name}Servicer_to_server|Unimplemented${name}Server)\\b`);
    const calls = new RegExp(`\\b(?:${name}Client|New${name}Client|${name}Stub|${name}BlockingStub|${name}FutureStub)\\b|\\b(?:proto|grpc)\\w*\\.${name}\\s*\\(|\\.${name}\\(\\s*\\w+`);
    const servers: string[] = [];
    const callers: string[] = [];
    for (const [f, text] of sources) {
      if (serves.test(text)) servers.push(f);
      else if (calls.test(text)) callers.push(f);
      await breathe();
    }
    if (servers.length === 0) continue;
    for (const f of callers) {
      const server = servers.find((s) => unitOfFile.get(s) !== unitOfFile.get(f)) ?? servers[0]!;
      out.push({ file: f, via: "grpc", path: service, servedBy: server, ...(unitOfFile.get(server) !== undefined ? { service: unitOfFile.get(server)! } : {}) });
    }
  }
  return out;
}

/**
 * Generated clients: a project named after a service with a "Client" or "Sdk" part (`X.Client`,
 * `X.Orders.Client`) is that service's client. A file that names one of its types calls the service.
 */
async function readGeneratedClients(texts: ReadonlyMap<string, string>, facts: RuntimeFacts, breathe: () => Promise<void>): Promise<RuntimeCall[]> {
  const runs = new Set<DeployKind>(["web", "service", "worker", "function"]);
  const servers = facts.units.filter((u) => runs.has(u.kind));
  const filesOf = new Map<string, string[]>();
  for (const f of texts.keys()) {
    const unit = facts.unitOfFile.get(f);
    if (unit === undefined || !langOf(f)) continue;
    const list = filesOf.get(unit);
    if (list) list.push(f);
    else filesOf.set(unit, [f]);
  }
  const consumers = Array.from(texts).filter(([f]) => langOf(f) && !isTestPath(f));
  const out: RuntimeCall[] = [];
  for (const client of facts.units) {
    if (client.kind !== "library" || !/(?:^|[.-])(?:Client|Clients|Sdk)(?:$|[.-])/i.test(client.name)) continue;
    const stem = client.name.replace(/[.-](?:Client|Clients|Sdk)$/i, "");
    const server = servers
      .filter((s) => stem === s.name || stem.startsWith(`${s.name}.`) || stem.startsWith(`${s.name}-`))
      .sort((a, b) => b.name.length - a.name.length)[0];
    if (!server) continue;
    const types = new Set<string>();
    for (const f of filesOf.get(client.id) ?? []) {
      for (const m of texts.get(f)!.matchAll(/\b(?:class|interface|record)\s+(\w{6,})/g)) types.add(m[1]!);
    }
    const typePattern = types.size > 0 ? new RegExp(`\\b(?:${Array.from(types, escapeRegExp).join("|")})\\b`) : null;
    const namespace = new RegExp(`\\busing\\s+(?:\\w+\\s*=\\s*)?${escapeRegExp(client.name)}\\s*;`);
    for (const [f, text] of consumers) {
      const unit = facts.unitOfFile.get(f);
      if (unit === client.id || unit === server.id) continue;
      if (namespace.test(text) || (typePattern && typePattern.test(text))) {
        out.push({ file: f, via: "client", path: client.name, service: server.id });
      }
      await breathe();
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Generated SDKs: a package generated from the service's API description (OpenAPI, TypeSpec)
// ---------------------------------------------------------------------------------------------

/** One operation a generated client sends: the function or method that sends it, its verb and route. */
export interface SdkOperation {
  name: string;
  method?: string;
  path: string;
}

const GENERATED_HEAD_CHARS = 1500;
/** How generators sign the files they write. */
const GENERATED_HEADER = /auto-?generated|do not (?:modify|edit)|code generated by|generated (?:by|from|with|using)|<auto-generated|this file (?:is|was) generated|@generated/i;
/** A manifest that says its package is a generated client: the generator's runtime, or its own description. */
const GENERATED_MANIFEST =
  /(?:oazapfts|openapi-fetch|openapi-typescript|@hey-api\/|ts-http-runtime|@typespec\/|@azure-rest\/|@azure\/core-client|autorest|nswag|kiota|Microsoft\.Rest\.ClientRuntime|"Azure\.Core"|Include="Refit|"description"\s*:\s*"[^"]*\b(?:sdk|generated|api client)\b)/i;

const JS_DECLARATION =
  /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*[<(]|^(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=>|^[ \t]+(?:(?:public|private|protected|static|async|override)\s+)*([A-Za-z_$][\w$]*)\s*(?:<[^>()\n]*>)?\s*\(/gm;
const CS_DECLARATION = /^[ \t]*(?:(?:public|internal|protected|private|static|virtual|override|async|partial)\s+)+[\w<>[\],.?\s]+?\s+(\w+)\s*(?:<[^>()]*>)?\s*\(/gm;
const NOT_DECLARATIONS = new Set(["if", "for", "while", "switch", "catch", "function", "return", "constructor", "super", "await", "new", "typeof", "using", "lock", "foreach"]);

/** `${...}` holes, however deeply nested, as one marker. */
function markHoles(template: string): string {
  let out = "";
  for (let i = 0; i < template.length; i += 1) {
    if (template[i] === "$" && template[i + 1] === "{") {
      let depth = 1;
      i += 2;
      while (i < template.length && depth > 0) {
        if (template[i] === "{") depth += 1;
        else if (template[i] === "}") depth -= 1;
        if (depth > 0) i += 1;
      }
      out += "\u0000";
    } else out += template[i];
  }
  return out;
}

/**
 * The route a generated operation sends to, from a string or template literal: a hole that is a
 * whole segment is a value, a hole glued to a segment is a query string, a leading hole the base address.
 */
function operationRoute(literal: string): string | null {
  let body = literal.slice(1, -1);
  if (literal[0] === "`") body = markHoles(body);
  body = body.replace(/\{[?&#][^}]*\}/g, "").replace(/^\u0000+/, "").split(/[?#]/)[0]!;
  if (!body.startsWith("/")) return null;
  const route = body
    .split("/")
    .map((s) => (s === "\u0000" ? PLACEHOLDER : s.replace(/\u0000/g, "")))
    .join("/")
    .replace(/\/+$/, "");
  if (!route || !looksLikeRoute(route)) return null;
  return route.split("/").some((s) => s && s !== PLACEHOLDER && !/^\{[^}]*\}$/.test(s)) ? route : null;
}

function operationVerb(body: string): string | undefined {
  const stated =
    /\bmethod\s*:\s*["'`](\w+)["'`]/i.exec(body) ??
    /\bRequestMethod\.(\w+)/.exec(body) ??
    /\bHttpMethod\.(\w+)/.exec(body) ??
    /\)\s*\.(get|post|put|delete|patch|head)\s*\(/.exec(body);
  if (stated) return verbOf(stated[1]);
  // oazapfts-style helpers send GET unless told otherwise.
  return /\bfetch(?:Json|Text|Blob)\s*[<(]/.test(body) ? "GET" : undefined;
}

/** The operations a generated client file declares: every function or method whose body sends to a route. */
function sdkOperations(file: string, text: string): SdkOperation[] {
  const lang = langOf(file);
  if (lang !== "js" && lang !== "cs") return [];
  const declarations = Array.from(text.matchAll(lang === "cs" ? CS_DECLARATION : JS_DECLARATION), (m) => ({ at: m.index!, name: m[1] ?? m[2] ?? m[3] ?? "" })).filter(
    (d) => d.name && !NOT_DECLARATIONS.has(d.name)
  );
  const out: SdkOperation[] = [];
  declarations.forEach((d, i) => {
    const body = text.slice(d.at, declarations[i + 1]?.at ?? text.length);
    for (const m of body.matchAll(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g)) {
      const route = operationRoute(m[0]);
      if (!route) continue;
      const method = operationVerb(body);
      out.push({ name: d.name, path: route, ...(method ? { method } : {}) });
      break;
    }
  });
  return out;
}

/**
 * Generated SDKs: a package generated from a service's API description sends each of its operations
 * to a route. An operation belongs to the deploy unit whose endpoints alone fit its route and verb; a
 * file that imports the SDK (or whose package depends on it) and calls its operations calls that unit.
 */
async function readSdkClients(
  parsed: ReadonlyMap<string, ParsedFile>,
  facts: RuntimeFacts,
  index: EndpointIndex,
  breathe: () => Promise<void>
): Promise<RuntimeCall[]> {
  const filesOf = new Map<string, string[]>();
  for (const f of parsed.keys()) {
    const unit = facts.unitOfFile.get(f);
    if (unit === undefined || !langOf(f) || isTestPath(f)) continue;
    const list = filesOf.get(unit);
    if (list) list.push(f);
    else filesOf.set(unit, [f]);
  }
  const sdks: Array<{ unit: DeployUnit; service: (name: string) => string | undefined; names: string[]; imports: RegExp | null; namespaces: string[] }> = [];
  for (const unit of facts.units) {
    if (unit.kind === "host" || unit.kind === "test") continue;
    const files = filesOf.get(unit.id) ?? [];
    const signedManifest = GENERATED_MANIFEST.test(parsed.get(unit.manifest)?.text ?? "");
    const generated = files.filter((f) => signedManifest || GENERATED_HEADER.test(parsed.get(f)!.head));
    if (generated.length === 0) continue;
    const operations: SdkOperation[] = [];
    for (const f of generated) {
      const p = parsed.get(f)!;
      p.operations ??= sdkOperations(f, p.text);
      operations.push(...p.operations);
      await breathe();
    }
    if (operations.length === 0) continue;
    const bases = new Set<string>();
    for (const f of generated) {
      for (const m of parsed.get(f)!.text.matchAll(/\bbase_?url\s*[:=]\s*["'`](\/[\w/.-]*)["'`]/gi)) bases.add(m[1]!.replace(/\/+$/, ""));
    }
    // Each operation's serving unit: the one unit whose endpoints fit its route (with or without the SDK's base path) and verb.
    const unitsOf = new Map<string, Set<string>>();
    for (const op of operations) {
      const fits = new Set<string>();
      for (const route of [op.path, ...Array.from(bases, (b) => `${b}${op.path}`)]) {
        let candidates = index.candidates(route).filter((e) => facts.unitOfFile.get(e.file) !== unit.id);
        const exact = candidates.filter((e) => routeShape(e.path) === routeShape(route));
        if (exact.length > 0) candidates = exact;
        let matching = op.method ? candidates.filter((e) => e.method === op.method || e.method === "ANY") : candidates;
        if (op.method && matching.some((e) => e.method === op.method)) matching = matching.filter((e) => e.method === op.method);
        for (const e of matching) {
          const serving = facts.unitOfFile.get(e.file);
          if (serving !== undefined) fits.add(serving);
        }
      }
      const known = unitsOf.get(op.name) ?? new Set<string>();
      for (const u of fits) known.add(u);
      unitsOf.set(op.name, known);
      await breathe();
    }
    const resolved = new Set(Array.from(unitsOf.values()).filter((s) => s.size === 1).flatMap((s) => Array.from(s)));
    if (resolved.size === 0) continue;
    // An operation no endpoint fits still belongs to the SDK's service when all its other operations agree on one.
    const only = resolved.size === 1 ? Array.from(resolved)[0] : undefined;
    const service = (name: string) => {
      const fits = unitsOf.get(name);
      if (fits && fits.size === 1) return Array.from(fits)[0];
      return fits && fits.size > 1 ? undefined : only;
    };
    const isPackage = unit.manifest.endsWith("package.json");
    const namespaces = isPackage
      ? []
      : Array.from(new Set(generated.flatMap((f) => Array.from(parsed.get(f)!.text.matchAll(/\bnamespace\s+([\w.]+)/g), (m) => m[1]!))));
    sdks.push({
      unit,
      service,
      names: Array.from(unitsOf.keys()),
      imports: isPackage ? new RegExp(`(?:\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\brequire\\s*\\(\\s*|^\\s*import\\s+)["'\`]${escapeRegExp(unit.name)}(?:/[^"'\`]*)?["'\`]`, "m") : null,
      namespaces
    });
  }
  if (sdks.length === 0) return [];

  const out: RuntimeCall[] = [];
  const unitById = new Map(facts.units.map((u) => [u.id, u]));
  for (const sdk of sdks) {
    const calls = new RegExp(`(\\.\\s*)?(?<![\\w$])(${sdk.names.map(escapeRegExp).join("|")})\\s*(?:<[^<>()]*>)?\\s*\\(`, "g");
    const usings = sdk.namespaces.length > 0 ? new RegExp(`\\busing\\s+(?:\\w+\\s*=\\s*)?(?:${sdk.namespaces.map(escapeRegExp).join("|")})\\s*;`) : null;
    for (const [f, p] of parsed) {
      const unit = facts.unitOfFile.get(f);
      if (unit === sdk.unit.id || !langOf(f) || isTestPath(f)) continue;
      const imports =
        (sdk.imports?.test(p.text) ?? false) ||
        (usings?.test(p.text) ?? false) ||
        Array.from(p.text.matchAll(/\bfrom\s*["'](\.\.?\/[^"']+)["']/g)).some((m) => {
          const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]!));
          return sdk.unit.id === "" ? false : target === sdk.unit.id || target.startsWith(`${sdk.unit.id}/`);
        });
      const depends = unit !== undefined && (unitById.get(unit)?.references.includes(sdk.unit.id) ?? false);
      if (!imports && !depends) continue;
      const services = new Set<string>();
      for (const m of p.text.matchAll(calls)) {
        const name = m[2]!;
        // Without an import, only a method call with a distinctive name counts (`client.listOpenOrders(`).
        if (!imports && !(m[1] && name.length >= 8 && /[a-z][A-Z]/.test(name))) continue;
        const service = sdk.service(name);
        if (service !== undefined && service !== unit) services.add(service);
      }
      for (const service of services) out.push({ file: f, via: "client", path: sdk.unit.name, service });
      await breathe();
    }
  }
  return out;
}

/** Topics, queues and event types a file publishes to or consumes from. */
function readMessages(file: string, text: string, table: ConstantTable): RuntimeMessage[] {
  const out: RuntimeMessage[] = [];
  const push = (topic: string | null | undefined, role: RuntimeMessage["role"]) => {
    if (!topic || !/^[\w.:-]{2,80}$/.test(topic)) return;
    if (!out.some((m) => m.topic === topic && m.role === role)) out.push({ file, topic, role });
  };
  // Event types: PublishAsync(new OrderStarted...), AddSubscription<OrderStarted..., Handler>, IIntegrationEventHandler<T>.
  for (const m of text.matchAll(/\bPublish\w*\s*\(\s*(?:new\s+)?(\w+Event)\b/g)) push(m[1], "publishes");
  for (const m of text.matchAll(/\bvar\s+\w+\s*=\s*new\s+(\w+IntegrationEvent)\b/g)) push(m[1], "publishes");
  for (const m of text.matchAll(/\b(?:AddSubscription|Subscribe)\s*<\s*(\w+Event)\b/g)) push(m[1], "consumes");
  for (const m of text.matchAll(/\bI\w*EventHandler\s*<\s*(\w+Event)\s*>/g)) push(m[1], "consumes");
  // Named topics and queues.
  for (const m of text.matchAll(/\b(?:subscribe|Subscribe|consume|Consume|SubscribeAsync)\s*\(\s*(?:\[\s*)?(?:\{\s*topics?\s*:\s*\[?\s*)?(["'`][^"'`]+["'`]|[A-Z_][\w.]*)/g)) {
    push(table.evaluate(m[1]!), "consumes");
  }
  for (const m of text.matchAll(/\b(?:Topic|topic|QueueName|queueName|topicName|TopicName)\s*[:=]\s*(["'`][^"'`]+["'`]|[A-Z_][\w.]*)/g)) {
    const role = /\b(?:Produce|produce|Send|send|Publish|publish|Writer|Producer|producer)\b/.test(text) ? "publishes" : "consumes";
    push(table.evaluate(m[1]!), role);
  }
  for (const m of text.matchAll(/\b(?:CreateSender|createSender|CreateProcessor|createReceiver|CreateReceiver)\s*\(\s*(["'`][^"'`]+["'`]|[A-Z_][\w.]*)/g)) {
    push(table.evaluate(m[1]!), /Sender/i.test(m[0]) ? "publishes" : "consumes");
  }
  // Job queues: jobs are added to a queue and taken by a worker or processor of the same name.
  if (bullKindOf(file, text)) {
    const adds = /\.add(?:Bulk)?\s*\(/.test(text);
    for (const m of text.matchAll(new RegExp(`\\bnew\\s+(?:Queue|Bull)\\s*\\(\\s*${NAME_ARG}`, "g"))) {
      const name = table.evaluate(m[1]!);
      if (adds) push(name, "publishes");
      if (/\.process\s*\(/.test(text)) push(name, "consumes");
    }
    for (const m of text.matchAll(new RegExp(`@InjectQueue\\s*\\(\\s*${NAME_ARG}`, "g"))) if (adds) push(table.evaluate(m[1]!), "publishes");
    for (const m of text.matchAll(new RegExp(`(?:\\bnew\\s+Worker|@Processor)\\s*\\(\\s*${NAME_ARG}`, "g"))) push(table.evaluate(m[1]!), "consumes");
  }
  // NATS subjects: `nc.publish("orders.created", ...)`, `nc.request("prices.get", ...)`.
  if (usesNats(file, text)) {
    for (const m of text.matchAll(new RegExp(`\\.(?:publish|request)\\s*\\(\\s*${NAME_ARG}`, "g"))) push(table.evaluate(m[1]!), "publishes");
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Deploy units and their hosts
// ---------------------------------------------------------------------------------------------

function readDeployUnit(file: string, text: string): DeployUnit | null {
  const dir = path.posix.dirname(file) === "." ? "" : path.posix.dirname(file);
  const base = path.posix.basename(file);
  const lower = base.toLowerCase();
  if (lower.endsWith(".csproj") || lower.endsWith(".fsproj")) {
    const name = base.replace(/\.[cf]sproj$/i, "");
    let kind: DeployKind = "library";
    if (/Aspire\.AppHost\.Sdk|<IsAspireHost>\s*true|"Aspire\.Hosting\.AppHost"/i.test(text)) kind = "host";
    else if (/<IsTestProject>\s*true|Microsoft\.NET\.Test\.Sdk|\bxunit\b|\bNUnit\b|MSTest/i.test(text) || /\.Tests?$/.test(name)) kind = "test";
    // An app with its own screens: a phone or desktop app.
    else if (/<(?:UseMaui|UseWPF|UseWindowsForms)>\s*true/i.test(text)) kind = "ui";
    else if (/Microsoft\.NET\.Sdk\.Web|Microsoft\.NET\.Sdk\.Razor|Microsoft\.NET\.Sdk\.BlazorWebAssembly/i.test(text)) kind = "web";
    else if (/Microsoft\.NET\.Sdk\.Worker/i.test(text)) kind = "worker";
    else if (/Microsoft\.Azure\.Functions|AzureFunctionsVersion/i.test(text)) kind = "function";
    else if (/<OutputType>\s*(?:Win)?Exe\s*</i.test(text)) kind = "service";
    const references = Array.from(text.matchAll(/<ProjectReference\s+Include\s*=\s*"([^"]+)"/gi)).map((m) =>
      path.posix.dirname(path.posix.normalize(path.posix.join(dir, posix(m[1]!))))
    );
    return { id: dir, name, kind, manifest: file, references };
  }
  if (lower === "package.json") {
    let pkg: Record<string, unknown>;
    try {
      pkg = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return null;
    }
    const deps = { ...(pkg.dependencies as object), ...(pkg.devDependencies as object) } as Record<string, string>;
    const scripts = (pkg.scripts ?? {}) as Record<string, string>;
    let kind: DeployKind = "library";
    if (/\b(?:vite|next|react-scripts|@angular\/cli|nuxt|svelte-kit|astro|remix|expo)\b/.test(`${Object.keys(deps).join(" ")} ${scripts.dev ?? ""} ${scripts.build ?? ""}`)) kind = "ui";
    if (pkg.bin) kind = "cli";
    if (/\b(?:express|fastify|koa|@nestjs\/core|hono|@hapi\/hapi)\b/.test(Object.keys(deps).join(" ")) || scripts.start) {
      kind = kind === "ui" ? "ui" : "service";
    }
    return {
      id: dir,
      name: typeof pkg.name === "string" ? pkg.name : path.posix.basename(dir) || "app",
      kind,
      manifest: file,
      references: Object.keys(deps)
    };
  }
  if (lower === "pyproject.toml") {
    const name = /^\s*name\s*=\s*["']([^"']+)/m.exec(text)?.[1] ?? (path.posix.basename(dir) || "app");
    const kind: DeployKind = /\b(?:fastapi|flask|django|aiohttp|starlette|uvicorn)\b/i.test(text) ? "service" : "library";
    return { id: dir, name, kind, manifest: file, references: [] };
  }
  if (lower === "go.mod") {
    const name = /^module\s+(\S+)/m.exec(text)?.[1]?.split("/").pop() ?? (path.posix.basename(dir) || "app");
    return { id: dir, name, kind: "service", manifest: file, references: [] };
  }
  return null;
}

/** Aspire app hosts and compose files: which processes run, and what each is wired to. */
function readHost(file: string, text: string, units: DeployUnit[], facts: RuntimeFacts): void {
  const lower = path.posix.basename(file).toLowerCase();
  if (/^(?:docker-)?compose(?:\.[\w-]+)?\.ya?ml$/.test(lower)) {
    readCompose(file, text, units, facts);
    return;
  }
  if (langOf(file) !== "cs" || !/DistributedApplication\.CreateBuilder/.test(text)) return;
  const byVar = new Map<string, string>();
  const pending: Array<{ from: string; toVar: string }> = [];
  const unitByProjectName = new Map(units.map((u) => [u.name.replace(/[.-]/g, "_").toLowerCase(), u]));
  const resourceKind = (method: string): string | null => {
    const m = method.toLowerCase();
    if (m === "addproject" || m === "addparameter" || m === "addconnectionstring") return null;
    if (/cosmos|postgres|sqlserver|mysql|mongodb|database/.test(m)) return m === "addcontainer" ? "container" : "database";
    if (/blob/.test(m)) return "blob";
    if (/queue|servicebus|rabbitmq|kafka|eventhub/.test(m)) return "queue";
    if (/storage/.test(m)) return "storage";
    if (/redis|garnet|valkey|cache/.test(m)) return "cache";
    if (/openai|foundry|deployment|ollama|model/.test(m)) return "model";
    if (/durabletask|taskhub|scheduler/.test(m)) return "scheduler";
    if (/bicep/.test(m)) return "infrastructure template";
    if (/registry/.test(m)) return "registry";
    if (/insights|loganalytics|telemetry/.test(m)) return "telemetry";
    if (/keyvault/.test(m)) return "secrets";
    if (/javascriptapp|npmapp|viteapp|nodeapp|pythonapp|uvicornapp|executable|dockerfile|container/.test(m)) return "app";
    return "resource";
  };
  const ensureResource = (name: string, kind: string, parent?: string): string => {
    const id = parent ? `${parent}/${name}` : name;
    if (!facts.resources.some((r) => r.id === id)) facts.resources.push({ id, name, kind, ...(parent ? { parent } : {}), file, usedBy: [] });
    return id;
  };
  // `var x = builder.AddX<...>("name", ...).AddY("child")...;` and `x.AddY("child")`.
  for (const m of text.matchAll(/(?:\bvar\s+(\w+)\s*=\s*)?\b(builder|\w+)\s*\.\s*(Add\w+)\s*(?:<\s*Projects\.(\w+)\s*>)?\s*\(\s*"([^"]+)"/g)) {
    const [, variable, receiver, method, project, name] = m as unknown as [string, string | undefined, string, string, string | undefined, string];
    if (receiver !== "builder" && !byVar.has(receiver)) continue;
    let id: string | null = null;
    // A project named by its folder or project file: `AddDotnetProject("basket-api", "../Basket.API")`.
    const projectPath = /^Add(?:Project|DotnetProject|CSharpApp)$/.test(method) && !project
      ? /\(\s*"[^"]+"\s*,\s*"([^"]+)"/.exec(text.slice(m.index!, m.index! + 300))?.[1]
      : undefined;
    if (projectPath) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), posix(projectPath)));
      const dir = /\.[cf]sproj$/i.test(target) ? path.posix.dirname(target) : target;
      const unit = units.find((u) => u.id === (dir === "." ? "" : dir));
      if (unit) {
        unit.hostName = name;
        id = `unit:${unit.id}`;
      } else id = ensureResource(name, "resource");
    } else if (method === "AddProject" && project) {
      const unit = unitByProjectName.get(project.toLowerCase());
      if (unit) {
        unit.hostName = name;
        id = `unit:${unit.id}`;
      }
    } else {
      const kind = resourceKind(method);
      if (!kind) continue;
      const parentId = receiver === "builder" ? undefined : byVar.get(receiver);
      const parentResource = parentId ? facts.resources.find((r) => r.id === parentId) : undefined;
      // A container added to a database is where its documents live, not an app container.
      const childKind = method === "AddContainer" && parentResource?.kind === "database" ? "container" : kind;
      if (childKind === "app") {
        const dirArg = /\(\s*"[^"]+"\s*,\s*"([^"]+)"/.exec(text.slice(m.index!, m.index! + 200))?.[1];
        const dir = dirArg ? path.posix.normalize(path.posix.join(path.posix.dirname(file), posix(dirArg))) : "";
        const unit = units.find((u) => u.id === dir);
        if (unit) {
          unit.hostName = name;
          if (unit.kind === "library") unit.kind = "ui";
          id = `unit:${unit.id}`;
        } else id = ensureResource(name, kind);
      } else {
        id = ensureResource(name, childKind, parentId && !parentId.startsWith("unit:") ? parentId : undefined);
      }
    }
    // Chained children in the same statement: `.AddCosmosDatabase("db").AddContainer("c")`.
    const statement = readStatement(text, m.index!);
    let parent = id;
    for (const child of statement.slice(m[0].length).matchAll(/\.\s*(Add\w+)\s*\(\s*"([^"]+)"/g)) {
      const parentKind = facts.resources.find((r) => r.id === parent)?.kind;
      const kind = child[1] === "AddContainer" && parentKind === "database" ? "container" : resourceKind(child[1]!);
      if (!kind || !parent || parent.startsWith("unit:")) break;
      parent = ensureResource(child[2]!, kind, parent);
    }
    if (variable && id) byVar.set(variable, id);
    if (id) for (const ref of statement.matchAll(/\.\s*(?:WithReference|WaitFor)\s*\(\s*(\w+)/g)) pending.push({ from: id, toVar: ref[1]! });
  }
  // Wiring added later on a variable: `x.WithReference(y)`.
  for (const m of text.matchAll(/^\s*(\w+)\s*\.\s*(?:WithReference|WaitFor)\s*\(\s*(\w+)/gm)) {
    const from = byVar.get(m[1]!);
    if (from) pending.push({ from, toVar: m[2]! });
  }
  for (const { from, toVar } of pending) {
    const to = byVar.get(toVar);
    if (to && to !== from) linkHost(facts, from, to);
  }
}

function linkHost(facts: RuntimeFacts, from: string, to: string): void {
  const strip = (id: string) => (id.startsWith("unit:") ? id.slice(5) : id);
  if (to.startsWith("unit:") || !facts.resources.some((r) => r.id === to)) {
    if (!facts.hostLinks.some((l) => l.from === strip(from) && l.to === strip(to))) facts.hostLinks.push({ from: strip(from), to: strip(to) });
    return;
  }
  const resource = facts.resources.find((r) => r.id === to)!;
  if (!resource.usedBy.includes(strip(from))) resource.usedBy.push(strip(from));
}

function readCompose(file: string, text: string, units: DeployUnit[], facts: RuntimeFacts): void {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^services:\s*$/.test(l));
  if (start < 0) return;
  let current: string | null = null;
  let inDepends = false;
  const services = new Map<string, { build?: string; image?: string; depends: string[] }>();
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    const svc = /^ {2}([\w.-]+):\s*$/.exec(line);
    if (svc) {
      current = svc[1]!;
      services.set(current, { depends: [] });
      inDepends = false;
      continue;
    }
    if (!current) continue;
    const entry = services.get(current)!;
    const build = /^ {4}build:\s*(\S+)?/.exec(line);
    if (build) entry.build = build[1] ?? "";
    const ctx = /^ {6}context:\s*(\S+)/.exec(line);
    if (ctx) entry.build = ctx[1]!;
    const image = /^ {4}image:\s*(\S+)/.exec(line);
    if (image) entry.image = image[1]!;
    if (/^ {4}depends_on:/.test(line)) {
      inDepends = true;
      continue;
    }
    if (inDepends) {
      const dep = /^ {6}-?\s*([\w.-]+):?\s*$/.exec(line);
      if (dep) entry.depends.push(dep[1]!);
      else if (/^ {4}\S/.test(line)) inDepends = false;
    }
  }
  const idOf = new Map<string, string>();
  for (const [name, s] of services) {
    if (s.build !== undefined) {
      const dir = path.posix.normalize(path.posix.join(path.posix.dirname(file), posix(s.build.replace(/^["']|["']$/g, "")))).replace(/^\.$/, "");
      const unit = units.find((u) => u.id === dir) ?? units.find((u) => dir.startsWith(`${u.id}/`) && u.id !== "");
      if (unit) {
        unit.hostName ??= name;
        idOf.set(name, `unit:${unit.id}`);
        continue;
      }
    }
    const kind = /postgres|mysql|mariadb|mongo|sql|cockroach|cassandra|scylla/i.test(s.image ?? name)
      ? "database"
      : /redis|valkey|memcached|garnet/i.test(s.image ?? name)
        ? "cache"
        : /kafka|rabbit|nats|pulsar|activemq|zookeeper/i.test(s.image ?? name)
          ? "queue"
          : /minio|azurite|localstack/i.test(s.image ?? name)
            ? "storage"
            : "app";
    if (!facts.resources.some((r) => r.id === name)) facts.resources.push({ id: name, name, kind, file, usedBy: [] });
    idOf.set(name, name);
  }
  for (const [name, s] of services) {
    for (const dep of s.depends) {
      const from = idOf.get(name);
      const to = idOf.get(dep);
      if (from && to) linkHost(facts, from, to);
    }
  }
}

function readBicep(file: string, text: string, facts: RuntimeFacts): void {
  const types = new Map<string, number>();
  for (const m of text.matchAll(/^\s*resource\s+\w+\s+'([\w.]+\/[\w./]+)@/gm)) {
    const type = m[1]!.split("/").slice(0, 2).join("/");
    types.set(type, (types.get(type) ?? 0) + 1);
  }
  if (types.size === 0) return;
  const name = path.posix.basename(file, ".bicep");
  facts.resources.push({
    id: `template:${file}`,
    name,
    kind: `infrastructure template (${Array.from(types.keys()).slice(0, 12).map((t) => t.replace(/^Microsoft\./, "")).join(", ")})`,
    file,
    usedBy: []
  });
}

// ---------------------------------------------------------------------------------------------

function unitFor(file: string, units: readonly DeployUnit[]): DeployUnit | undefined {
  let best: DeployUnit | undefined;
  for (const u of units) {
    if (u.id === "" || file.startsWith(`${u.id}/`)) {
      if (!best || u.id.length > best.id.length) best = u;
    }
  }
  return best;
}

/** What one file says, read once per version of its content and reused while it does not change. */
interface ParsedFile {
  /** The text with comments blanked. */
  text: string;
  /** The start of the file as written, comments included (where generators sign their files). */
  head: string;
  /** HTTP operations it declares, when it is part of a generated client (read on first need). */
  operations?: SdkOperation[];
  constants: ConstantEntry[];
  registrations: ClientRegistration[];
  config: Array<[string, string]>;
  workers: RuntimeWorker[];
  auth: RuntimeAuth[];
  unit: DeployUnit | null;
  /** Stores and messaging systems a package.json's dependencies name, for the whole unit it describes. */
  packageStores: RuntimeStore[];
  /** Facts that depend on the repository's constants, kept while the constants stay the same. */
  derived?: { key: string; endpoints: RuntimeEndpoint[]; stores: RuntimeStore[]; messages: RuntimeMessage[] };
  /** Calls, kept while the constants, endpoints, units and client registrations stay the same. */
  calls?: { key: string; calls: RuntimeCall[] };
  /** The read that used it last. */
  used: number;
}

interface RepositoryCache {
  /** `path \0 blob id` -> what the file says. */
  parsed: Map<string, ParsedFile>;
  /** `path \0 size:mtime` -> blob id of a working-tree file. */
  blobOfStamp: Map<string, string>;
  run: number;
}

const repositoryCaches = new Map<string, RepositoryCache>();
const MAX_CACHED_REPOSITORIES = 4;

function cacheOf(repoPath: string): RepositoryCache {
  const key = path.resolve(repoPath);
  const hit = repositoryCaches.get(key) ?? { parsed: new Map(), blobOfStamp: new Map(), run: 0 };
  repositoryCaches.delete(key);
  repositoryCaches.set(key, hit);
  while (repositoryCaches.size > MAX_CACHED_REPOSITORIES) repositoryCaches.delete(repositoryCaches.keys().next().value!);
  return hit;
}

/** Keeps what the last reads used, so switching between a pull request and the working tree stays quick. */
function prune(cache: RepositoryCache, maxFiles: number): void {
  const limit = Math.max(maxFiles, MAX_RUNTIME_FILES) * 2;
  if (cache.parsed.size > limit) {
    const oldest = Array.from(cache.parsed).sort((a, b) => a[1].used - b[1].used);
    for (const [key, entry] of oldest) {
      if (cache.parsed.size <= limit || entry.used === cache.run) break;
      cache.parsed.delete(key);
    }
  }
  if (cache.blobOfStamp.size > limit * 2) cache.blobOfStamp.clear();
}

function parseFile(file: string, raw: string): ParsedFile {
  const lang = langOf(file);
  const text = lang ? stripComments(raw, lang === "py" ? "py" : "c") : raw;
  const source = lang !== null && !isTestPath(file);
  return {
    text,
    head: raw.slice(0, GENERATED_HEAD_CHARS),
    constants: source ? collectConstants(file, text) : [],
    registrations: source ? clientRegistrations(file, text) : [],
    config: isConfigFile(file) ? flattenConfig(raw) : [],
    workers: source ? readWorkers(file, text) : [],
    auth: source ? readAuth(file, text) : [],
    unit: isManifest(file) ? readDeployUnit(file, text) : null,
    packageStores: path.posix.basename(file).toLowerCase() === "package.json" && !isTestPath(file) ? storesOfPackages(file, packageDependencies(raw)) : [],
    used: 0
  };
}

/** How much one read may take in: files, and bytes of their contents in all. */
interface ReadLimits {
  maxFiles: number;
  maxBytes: number;
}

/** The files of a commit, each parsed once per blob; each batch of contents is parsed and let go before the next is read. */
async function readCommitted(
  repoPath: string,
  commit: string,
  cache: RepositoryCache,
  limits: ReadLimits,
  breathe: () => Promise<void>,
  log?: (message: string) => void
): Promise<Map<string, ParsedFile>> {
  const files = withinByteBudget(chooseFiles(await committedFiles(repoPath, commit), limits.maxFiles, log), limits.maxBytes, log);
  const keyOf = (f: FileToRead) => `${f.path}\0${f.blob}`;
  const missing = files.filter((f) => !cache.parsed.has(keyOf(f)));
  const pathsOfBlob = new Map<string, string[]>();
  for (const f of missing) pathsOfBlob.set(f.blob!, [...(pathsOfBlob.get(f.blob!) ?? []), f.path]);
  await forEachBlobBatch(repoPath, missing.map((f) => ({ blob: f.blob!, size: f.size ?? 0 })), breathe, async (contents) => {
    for (const [blob, buf] of contents) {
      const raw = buf.toString("utf8");
      for (const file of pathsOfBlob.get(blob) ?? []) {
        cache.parsed.set(`${file}\0${blob}`, parseFile(file, raw));
        await breathe();
      }
    }
  });
  const out = new Map<string, ParsedFile>();
  for (const f of files) {
    const entry = cache.parsed.get(keyOf(f));
    if (!entry) continue;
    entry.used = cache.run;
    out.set(f.path, entry);
  }
  return out;
}

/** The working tree's files, each read and parsed again only when its size or modification time changes. */
async function readWorking(
  repoPath: string,
  cache: RepositoryCache,
  limits: ReadLimits,
  breathe: () => Promise<void>,
  log?: (message: string) => void
): Promise<Map<string, ParsedFile>> {
  const chosen = chooseFiles((await workingFileNames(repoPath)).map((name) => ({ path: name })), limits.maxFiles, log);
  const files = withinByteBudget(await statWorkingFiles(repoPath, chosen.map((c) => c.path), breathe), limits.maxBytes, log);
  const out = new Map<string, ParsedFile>();
  // Reads run in parallel batches: on a cold disk the reading, not the scanning, takes the time.
  for (let i = 0; i < files.length; i += READ_BATCH) {
    const batch = files.slice(i, i + READ_BATCH);
    const reads = await Promise.all(
      batch.map(async (f) => {
        const stampKey = `${f.path}\0${f.stamp}`;
        const known = cache.blobOfStamp.get(stampKey);
        const hit = known ? cache.parsed.get(`${f.path}\0${known}`) : undefined;
        return hit ? { hit } : { buf: await readWorkingFile(f.full!), stampKey };
      })
    );
    // Parsing runs one file at a time, giving the event loop back between files.
    for (let k = 0; k < batch.length; k += 1) {
      const f = batch[k]!;
      const read = reads[k]!;
      let entry = read.hit;
      if (!entry && read.buf) {
        const blob = computeGitBlobSha(read.buf);
        cache.blobOfStamp.set(read.stampKey!, blob);
        const key = `${f.path}\0${blob}`;
        entry = cache.parsed.get(key) ?? parseFile(f.path, read.buf.toString("utf8"));
        cache.parsed.set(key, entry);
        await breathe();
      }
      if (!entry) continue;
      entry.used = cache.run;
      out.set(f.path, entry);
    }
    await breathe();
  }
  return out;
}

const fingerprint = (...parts: unknown[]) => crypto.createHash("sha1").update(JSON.stringify(parts)).digest("hex");

/** Puts the facts together from what each file says; only the passes that read across files run every time. */
async function assembleFacts(parsed: ReadonlyMap<string, ParsedFile>, breathe: () => Promise<void>): Promise<RuntimeFacts> {
  const facts = emptyRuntimeFacts();
  const texts = new Map(Array.from(parsed, ([f, p]) => [f, p.text] as const));

  // Deploy units first: every other fact is reported against the unit that holds it.
  for (const p of parsed.values()) {
    if (p.unit && !facts.units.some((u) => u.id === p.unit!.id)) facts.units.push({ ...p.unit, references: [...p.unit.references] });
  }
  for (const f of parsed.keys()) {
    const base = path.posix.basename(f).toLowerCase();
    if (base !== "dockerfile" && !base.startsWith("dockerfile.") && !base.endsWith(".dockerfile")) continue;
    const dir = path.posix.dirname(f) === "." ? "" : path.posix.dirname(f);
    const unit = facts.units.find((u) => u.id === dir) ?? unitFor(f, facts.units);
    if (unit && unit.id !== "") unit.container = true;
    else if (!unit || unit.id === "") facts.units.push({ id: dir, name: path.posix.basename(dir) || "app", kind: "service", manifest: f, references: [], container: true });
  }
  // Workspace package dependencies become references between units; outside packages are dropped.
  const byPackageName = new Map(facts.units.filter((u) => u.manifest.endsWith("package.json")).map((u) => [u.name, u.id]));
  for (const u of facts.units) {
    u.references = Array.from(
      new Set(
        u.references
          .map((r) => (u.manifest.endsWith("package.json") ? byPackageName.get(r) : r))
          .filter((r): r is string => r !== undefined && r !== u.id && facts.units.some((x) => x.id === r))
      )
    );
  }
  for (const f of parsed.keys()) {
    const unit = unitFor(f, facts.units);
    if (unit) facts.unitOfFile.set(f, unit.id);
  }
  // Hosts name the processes before calls are read, so a call to "http://order-api" finds its service.
  for (const [f, text] of texts) {
    if (isTestPath(f)) continue;
    readHost(f, text, facts.units, facts);
    if (f.toLowerCase().endsWith(".bicep")) readBicep(f, text, facts);
    await breathe();
  }

  const table = new ConstantTable();
  const constants: unknown[] = [];
  for (const [f, p] of parsed) {
    for (const [name, expr, owner] of p.constants) table.add(name, expr, owner);
    if (p.constants.length > 0) constants.push(f, p.constants);
  }
  const tableKey = fingerprint(constants);
  const isSource = (f: string) => langOf(f) !== null && !isTestPath(f);
  for (const [f, p] of parsed) {
    if (!isSource(f)) continue;
    if (p.derived?.key !== tableKey) {
      p.derived = { key: tableKey, endpoints: readEndpoints(f, p.text, table), stores: readStores(f, p.text, table), messages: readMessages(f, p.text, table) };
    }
    await breathe();
    facts.endpoints.push(...p.derived.endpoints.map((e) => ({ ...e })));
  }

  const registrations = Array.from(parsed.values()).flatMap((p) => p.registrations);
  const configs = new Map<string, ConfigValues>();
  for (const [f, p] of parsed) {
    if (p.config.length === 0) continue;
    const unit = facts.unitOfFile.get(f) ?? "";
    const values = configs.get(unit) ?? new Map<string, string[]>();
    for (const [key, value] of p.config) values.set(key, [...(values.get(key) ?? []), value]);
    configs.set(unit, values);
  }
  const unitByHostName = new Map<string, string>();
  for (const u of facts.units) {
    unitByHostName.set(u.name.toLowerCase(), u.id);
  }
  for (const u of facts.units) if (u.hostName) unitByHostName.set(u.hostName.toLowerCase(), u.id);
  const ctx: CallContext = {
    table,
    index: new EndpointIndex(facts.endpoints, facts.unitOfFile),
    registrations,
    configOf: (file) => configs.get(facts.unitOfFile.get(file) ?? ""),
    unitByHostName
  };
  const callsKey = fingerprint(
    tableKey,
    facts.endpoints,
    facts.units.map((u) => [u.id, u.name, u.hostName]),
    registrations,
    Array.from(configs, ([unit, values]) => [unit, Array.from(values)]),
    Array.from(facts.unitOfFile)
  );
  for (const [f, p] of parsed) {
    if (!isSource(f)) {
      facts.stores.push(...p.packageStores.map((s) => ({ ...s })));
      continue;
    }
    if (p.calls?.key !== callsKey) {
      p.calls = { key: callsKey, calls: readCalls(f, p.text, ctx) };
    }
    await breathe();
    const derived = p.derived!;
    facts.calls.push(...p.calls.calls.map((c) => ({ ...c })));
    facts.messages.push(...derived.messages.map((m) => ({ ...m })));
    facts.stores.push(...derived.stores.map((s) => ({ ...s })));
    facts.workers.push(...p.workers.map((w) => ({ ...w })));
    facts.auth.push(...p.auth.map((a) => ({ ...a })));
  }
  facts.calls.push(
    ...(await readGrpc(texts, facts.unitOfFile, breathe)),
    ...(await readGeneratedClients(texts, facts, breathe)),
    ...(await readSdkClients(parsed, facts, ctx.index, breathe))
  );
  const seenClients = new Set<string>();
  facts.calls = facts.calls.filter((c) => {
    if (c.via !== "client") return true;
    const key = `${c.file}|${c.path ?? ""}|${c.service ?? ""}`;
    if (seenClients.has(key)) return false;
    seenClients.add(key);
    return true;
  });
  for (const call of facts.calls) {
    if (call.servedBy && call.service === undefined) {
      const unit = facts.unitOfFile.get(call.servedBy);
      if (unit !== undefined) call.service = unit;
    }
  }
  facts.units.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return facts;
}

/**
 * Reads the runtime facts of a repository from the same code the map is read from: the working
 * tree (`revision` absent or `WORKING`), or the commit a pull request or branch is read at. Every
 * read yields to the event loop every few milliseconds, so a large repository never freezes the
 * server, and a file is parsed again only when its content changes.
 */
export async function collectRuntimeFacts(repoPath: string, options: CollectRuntimeFactsOptions = {}): Promise<RuntimeFacts> {
  const breathe = makeBreather();
  const maxFiles = options.maxFiles ?? MAX_RUNTIME_FILES;
  const limits: ReadLimits = { maxFiles, maxBytes: options.maxBytes ?? MAX_RUNTIME_BYTES };
  const cache = cacheOf(repoPath);
  cache.run += 1;
  let parsed: Map<string, ParsedFile>;
  if (options.revision && options.revision !== "WORKING") {
    // Keyed by the commit, never a name that can move (a branch, HEAD).
    const resolved = await runCmd("git", ["rev-parse", "--verify", "--quiet", `${options.revision}^{commit}`], repoPath, 10_000);
    const commit = resolved.code === 0 ? resolved.stdout.trim() : "";
    if (!commit) {
      options.log?.(`Runtime facts: "${options.revision}" is not a commit in this repository, so nothing was read.`);
      return emptyRuntimeFacts();
    }
    parsed = await readCommitted(repoPath, commit, cache, limits, breathe, options.log);
  } else {
    parsed = await readWorking(repoPath, cache, limits, breathe, options.log);
  }
  const facts = await assembleFacts(parsed, breathe);
  prune(cache, maxFiles);
  return facts;
}

/**
 * One way the outside world starts work in the code: a group of routes, a message or queue it
 * consumes, a timer or a background worker, with the files that handle it.
 */
export interface WayIn {
  kind: "http" | "message" | "timer" | "background";
  /** What the group is called in the code: a route prefix, a topic or event type, a worker's name. */
  group: string;
  /** Files that handle it. */
  handlers: string[];
  /** What in the code says so, in a few words ("POST /orders, GET /orders/{orderId}"). */
  evidence: string;
}

const MAX_WAY_IN_EVIDENCE = 4;

/** The route's group: its leading literal segments, up to two ("/stores/{id}/orders" -> "/stores/orders"). */
function routeGroup(route: string): string {
  const literal = routeShape(route)
    .split("/")
    .filter((s) => s && s !== PLACEHOLDER && !/^(?:api|v\d+)$/i.test(s));
  return `/${literal.slice(0, 2).join("/")}`;
}

/**
 * The ways in the code declares, one per route group, consumed message, timer and background
 * worker. Routes some code in this repository calls are left out: something inside starts those.
 */
export function waysIn(facts: RuntimeFacts): WayIn[] {
  const called = new Set(facts.calls.filter((c) => c.servedBy && c.path).map((c) => `${c.servedBy}|${c.path}`));
  const calledServices = new Set(facts.calls.filter((c) => c.via === "client" && c.service !== undefined).map((c) => c.service!));
  const groups = new Map<string, WayIn>();
  const add = (key: string, way: Omit<WayIn, "handlers" | "evidence">, file: string, evidence: string) => {
    const entry = groups.get(key) ?? { ...way, handlers: [], evidence: "" };
    if (!entry.handlers.includes(file)) entry.handlers.push(file);
    const parts = entry.evidence ? entry.evidence.split(", ") : [];
    if (!parts.includes(evidence) && parts.length < MAX_WAY_IN_EVIDENCE) entry.evidence = [...parts, evidence].join(", ");
    groups.set(key, entry);
  };
  for (const e of facts.endpoints) {
    const deploy = facts.unitOfFile.get(e.file);
    if (called.has(`${e.file}|${e.path}`) || (deploy !== undefined && calledServices.has(deploy))) continue;
    const group = routeGroup(e.path);
    add(`http:${deploy ?? ""}:${group}`, { kind: "http", group }, e.file, `${e.method} ${e.path}`);
  }
  for (const m of facts.messages) if (m.role === "consumes") add(`message:${m.topic}`, { kind: "message", group: m.topic }, m.file, `consumes ${m.topic}`);
  for (const w of facts.workers) {
    const kind: WayIn["kind"] = w.kind === "timer" ? "timer" : w.kind === "queue" ? "message" : "background";
    add(`${kind}:${w.file}:${w.name}`, { kind, group: w.name }, w.file, `${w.kind} ${w.name}`);
  }
  return Array.from(groups.values()).map((g) => ({ ...g, handlers: g.handlers.sort() }));
}

/** The runtime processes (deploy units that run on their own), and for every unit the processes that include it. */
export function processesOf(facts: RuntimeFacts): Map<string, string[]> {
  const runs = new Set<DeployKind>(["web", "service", "worker", "ui", "cli", "function"]);
  const byId = new Map(facts.units.map((u) => [u.id, u]));
  const included = new Map<string, string[]>();
  for (const p of facts.units.filter((u) => runs.has(u.kind))) {
    const stack = [p.id];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      included.set(id, [...(included.get(id) ?? []), p.id]);
      for (const r of byId.get(id)?.references ?? []) stack.push(r);
    }
  }
  return included;
}
