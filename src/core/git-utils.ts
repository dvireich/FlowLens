import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import {
  computeGitBlobSha,
  getCachedWorkingFileBlobSha,
  hasCachedParsedFile,
  setCachedWorkingFileBlobSha
} from "./parse-cache.js";
import { isSubsystemManifestPath } from "./subsystem-detector.js";
import type { BranchInfo, PullRequestSummary } from "./types.js";

const execFileAsync = promisify(execFile);
const MAX_SOURCE_FILE_BYTES = 512 * 1024;

export interface FileDiffRecord {
  filePath: string;
  oldPath?: string;
  status: "added" | "modified" | "removed" | "renamed";
  addedLines: Set<number>;
  removedLines: Set<number>;
  hunks: string;
}

export interface IndexedSourceFileEntry {
  path: string;
  blobSha: string;
  content?: string;
}

export interface ReadIndexedSourceTreeOptions {
  onlyPaths?: Set<string>;
  manifestPathsOut?: string[];
  /** Source files found so far while a working tree is read (the total is not known yet). */
  onFound?: (found: number) => void;
}

/** A working-tree read gives the event loop back this often, so the server stays responsive. */
const WALK_SLICE_MS = 8;

export async function runCmd(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs = 30000
): Promise<{ stdout: string; stderr: string; code: number }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 25 * 1024 * 1024,
      windowsHide: true
    });
    return { stdout, stderr, code: 0 };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; code?: number; message?: string };
    return {
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? e.message ?? "",
      code: typeof e.code === "number" ? e.code : 1
    };
  }
}

export async function resolveGitRoot(dirPath: string): Promise<string | null> {
  const resolved = path.resolve(dirPath);
  if (!fs.existsSync(resolved)) {
    return null;
  }

  // Fast filesystem walk when .git is a standard directory
  let cur = resolved;
  try {
    const startStat = fs.statSync(cur);
    if (!startStat.isDirectory()) {
      cur = path.dirname(cur);
    }
    while (true) {
      const dotGit = path.join(cur, ".git");
      if (fs.existsSync(dotGit)) {
        const gitStat = fs.statSync(dotGit);
        if (gitStat.isDirectory() && fs.existsSync(path.join(dotGit, "HEAD"))) {
          return path.normalize(fs.realpathSync.native(cur));
        }
        break;
      }
      const parent = path.dirname(cur);
      if (parent === cur) {
        break;
      }
      cur = parent;
    }
  } catch {
    // Fall back to git rev-parse
  }

  const res = await runCmd("git", ["rev-parse", "--show-toplevel"], resolved);
  if (res.code !== 0 || !res.stdout.trim()) {
    return null;
  }
  return path.normalize(res.stdout.trim());
}

export function parseGitHubRemote(remoteUrl: string): { host: string; fullName: string } | null {
  const trimmed = remoteUrl.trim();
  const httpsMatch = trimmed.match(/^https?:\/\/([^/]+)\/([^/]+\/[^/]+?)(?:\.git)?\/?$/i);
  if (httpsMatch) {
    return { host: httpsMatch[1], fullName: httpsMatch[2] };
  }
  const sshMatch = trimmed.match(/^git@([^:]+):([^/]+\/[^/]+?)(?:\.git)?$/i);
  if (sshMatch) {
    return { host: sshMatch[1], fullName: sshMatch[2] };
  }
  return null;
}

export async function getRepoRemoteInfo(
  repoPath: string
): Promise<{ host: string; fullName?: string }> {
  const res = await runCmd("git", ["remote", "get-url", "origin"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    const parsed = parseGitHubRemote(res.stdout.trim());
    if (parsed) {
      return parsed;
    }
  }
  return { host: "github.com" };
}

export async function detectDefaultBranch(repoPath: string): Promise<string> {
  try {
    const dotGit = path.join(repoPath, ".git");
    if (fs.existsSync(dotGit) && fs.statSync(dotGit).isDirectory()) {
      const originHeadFile = path.join(dotGit, "refs", "remotes", "origin", "HEAD");
      if (fs.existsSync(originHeadFile)) {
        const raw = fs.readFileSync(originHeadFile, "utf8").trim();
        const match = raw.match(/^ref:\s*refs\/remotes\/origin\/(.+)$/);
        if (match && match[1]) {
          return match[1].trim();
        }
      }
      const hasPackedRefs = fs.existsSync(path.join(dotGit, "packed-refs"));
      if (!hasPackedRefs) {
        for (const candidate of ["main", "master", "develop"]) {
          if (
            fs.existsSync(path.join(dotGit, "refs", "heads", candidate)) ||
            fs.existsSync(path.join(dotGit, "refs", "remotes", "origin", candidate))
          ) {
            return candidate;
          }
        }
      }
    }
  } catch {
    // Fall back to git commands
  }

  const sym = await runCmd("git", ["symbolic-ref", "refs/remotes/origin/HEAD"], repoPath);
  if (sym.code === 0 && sym.stdout.trim()) {
    const ref = sym.stdout.trim().replace(/^refs\/remotes\/origin\//, "");
    if (ref) {
      return ref;
    }
  }

  const refsRes = await runCmd(
    "git",
    ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin"],
    repoPath
  );
  if (refsRes.code === 0 && refsRes.stdout.trim()) {
    const refSet = new Set(
      refsRes.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
    );
    for (const candidate of ["main", "master", "develop"]) {
      if (
        refSet.has(`refs/heads/${candidate}`) ||
        refSet.has(`refs/remotes/origin/${candidate}`)
      ) {
        return candidate;
      }
    }
  }

  const cur = await getCurrentBranch(repoPath);
  return cur || "main";
}

export async function getCurrentBranch(repoPath: string): Promise<string> {
  try {
    const dotGit = path.join(repoPath, ".git");
    const headFile = path.join(dotGit, "HEAD");
    if (
      fs.existsSync(dotGit) &&
      fs.statSync(dotGit).isDirectory() &&
      fs.existsSync(headFile)
    ) {
      const raw = fs.readFileSync(headFile, "utf8").trim();
      if (raw.startsWith("ref: refs/heads/")) {
        const branch = raw.slice("ref: refs/heads/".length).trim();
        if (branch) {
          return branch;
        }
      }
    }
  } catch {
    // Fall back to git commands
  }

  const res = await runCmd("git", ["branch", "--show-current"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    return res.stdout.trim();
  }
  const rev = await runCmd("git", ["rev-parse", "--short", "HEAD"], repoPath);
  return rev.code === 0 && rev.stdout.trim() ? rev.stdout.trim() : "main";
}

export async function hasHeadCommit(repoPath: string): Promise<boolean> {
  try {
    const dotGit = path.join(repoPath, ".git");
    const headFile = path.join(dotGit, "HEAD");
    if (
      fs.existsSync(dotGit) &&
      fs.statSync(dotGit).isDirectory() &&
      fs.existsSync(headFile)
    ) {
      const raw = fs.readFileSync(headFile, "utf8").trim();
      if (raw.startsWith("ref: ")) {
        const refRel = raw.slice("ref: ".length).trim().split("/");
        if (fs.existsSync(path.join(dotGit, ...refRel))) {
          return true;
        }
      } else if (/^[0-9a-f]{40}$/i.test(raw)) {
        return true;
      }
    }
  } catch {
    // Fall back to git rev-parse
  }

  const res = await runCmd("git", ["rev-parse", "--verify", "HEAD"], repoPath);
  return res.code === 0;
}

export async function listBranches(
  repoPath: string,
  defaultBranch: string,
  currentBranch: string
): Promise<BranchInfo[]> {
  const res = await runCmd(
    "git",
    ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin"],
    repoPath
  );
  if (res.code !== 0) {
    return [];
  }

  const seenLocal = new Set<string>();
  const branches: BranchInfo[] = [];

  for (const rawLine of res.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.endsWith("/HEAD")) {
      continue;
    }
    if (line.startsWith("refs/heads/")) {
      const name = line.slice("refs/heads/".length);
      seenLocal.add(name);
      branches.push({
        name,
        isRemote: false,
        isCurrent: name === currentBranch,
        isDefault: name === defaultBranch
      });
    } else if (line.startsWith("refs/remotes/origin/")) {
      const shortName = line.slice("refs/remotes/origin/".length);
      if (seenLocal.has(shortName)) {
        continue;
      }
      branches.push({
        name: `origin/${shortName}`,
        isRemote: true,
        isCurrent: false,
        isDefault: shortName === defaultBranch
      });
    }
  }

  branches.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (a.isRemote !== b.isRemote) return a.isRemote ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  return branches;
}

export async function listOpenPullRequests(
  repoPath: string,
  repoFullName?: string
): Promise<PullRequestSummary[]> {
  const args = [
    "pr",
    "list",
    "--state",
    "open",
    "--limit",
    "20",
    "--json",
    "number,title,author,state,headRefName,baseRefName,url"
  ];
  if (repoFullName) {
    args.push("--repo", repoFullName);
  }
  const res = await runCmd("gh", args, repoPath, 10000);
  if (res.code !== 0 || !res.stdout.trim()) {
    return [];
  }
  try {
    const items = JSON.parse(res.stdout) as Array<{
      number: number;
      title: string;
      author?: { login?: string };
      state: string;
      headRefName: string;
      baseRefName: string;
      url: string;
    }>;
    return items.map((item) => ({
      number: item.number,
      title: item.title,
      author: item.author?.login ?? "unknown",
      state: item.state,
      headRefName: item.headRefName,
      baseRefName: item.baseRefName,
      url: item.url
    }));
  } catch {
    return [];
  }
}

const IGNORED_DIRS = new Set([
  ".git",
  ".github",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".nuxt",
  "bin",
  "obj",
  ".venv",
  "venv",
  "__pycache__",
  ".molecode",
  "test-results",
  "playwright-report",
  "scripts",
  "test",
  "tests",
  "__tests__",
  "e2e"
]);

const SUPPORTED_SOURCE_EXTENSIONS = new Set([
  ".cs",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".rs",
  ".java"
]);

/** True when a repo-relative path lies inside a directory the analysis never reads. */
export function isInAnalysisIgnoredDir(relPath: string): boolean {
  const segments = relPath.replace(/\\/g, "/").split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return true;
    }
  }
  return false;
}

export function isSupportedSourceFile(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, "/");
  const lower = normalized.toLowerCase();
  const segments = normalized.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return false;
    }
  }
  if (
    lower.endsWith(".min.js") ||
    lower.endsWith(".bundle.js") ||
    lower.endsWith(".d.ts") ||
    /\.(?:test|spec|config)\.[a-z0-9]+$/i.test(lower) ||
    (lower.startsWith(".github/extensions/") && lower.endsWith("/extension.mjs"))
  ) {
    return false;
  }
  const ext = path.posix.extname(normalized).toLowerCase();
  return SUPPORTED_SOURCE_EXTENSIONS.has(ext);
}

async function runGitBuffer(
  args: string[],
  cwd: string,
  timeoutMs = 60000
): Promise<{ stdout: Buffer; code: number }> {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      encoding: "buffer",
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true
    });
    return {
      stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout),
      code: 0
    };
  } catch (err: unknown) {
    const e = err as { stdout?: Buffer | string; code?: number };
    const outBuf = Buffer.isBuffer(e.stdout)
      ? e.stdout
      : typeof e.stdout === "string"
        ? Buffer.from(e.stdout, "utf8")
        : Buffer.alloc(0);
    return {
      stdout: outBuf,
      code: typeof e.code === "number" ? e.code : 1
    };
  }
}

export async function readGitBlobsBatch(
  cwd: string,
  blobShas: string[]
): Promise<Map<string, string>> {
  const uniqueShas = Array.from(new Set(blobShas.filter((s) => s.length > 0)));
  const result = new Map<string, string>();
  if (uniqueShas.length === 0) {
    return result;
  }

  const rawOutput = await new Promise<Buffer>((resolve) => {
    const chunks: Buffer[] = [];
    let settled = false;

    const finish = (buf: Buffer): void => {
      if (!settled) {
        settled = true;
        resolve(buf);
      }
    };

    let child: ReturnType<typeof spawn>;
    try {
      child = spawn("git", ["cat-file", "--batch"], {
        cwd,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true
      });
    } catch {
      finish(Buffer.alloc(0));
      return;
    }

    child.stdout?.on("data", (chunk: Buffer) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    child.stdin?.on("error", () => {
      // Ignore EPIPE if git exits early
    });

    child.on("error", () => {
      finish(Buffer.concat(chunks));
    });

    child.on("close", () => {
      finish(Buffer.concat(chunks));
    });

    child.stdin?.end(`${uniqueShas.join("\n")}\n`, "utf8");
  });

  let offset = 0;
  let recordIdx = 0;

  while (offset < rawOutput.length) {
    const nlIdx = rawOutput.indexOf(0x0a, offset);
    if (nlIdx === -1) {
      break;
    }
    const header = rawOutput
      .subarray(offset, nlIdx)
      .toString("utf8")
      .replace(/\r$/, "");
    offset = nlIdx + 1;

    if (!header) {
      continue;
    }

    const requestedSha = uniqueShas[recordIdx];
    recordIdx += 1;

    const parts = header.split(" ");
    const sha = parts[0] ?? "";
    const objType = parts[1] ?? "";
    if (objType === "missing" || parts.length < 3) {
      continue;
    }

    const byteSize = Number.parseInt(parts[2] ?? "0", 10);
    if (!Number.isFinite(byteSize) || byteSize < 0) {
      break;
    }

    const contentEnd = offset + byteSize;
    if (contentEnd > rawOutput.length) {
      break;
    }

    if (objType === "blob" && byteSize <= MAX_SOURCE_FILE_BYTES) {
      const text = rawOutput.subarray(offset, contentEnd).toString("utf8");
      result.set(sha, text);
      if (requestedSha && requestedSha !== sha) {
        result.set(requestedSha, text);
      }
    }

    offset = contentEnd;
    if (offset < rawOutput.length && rawOutput[offset] === 0x0a) {
      offset += 1;
    }
  }

  return result;
}

export async function readIndexedSourceTree(
  repoPath: string,
  ref: string,
  options?: ReadIndexedSourceTreeOptions
): Promise<IndexedSourceFileEntry[]> {
  let normalizedOnlyPaths: Set<string> | undefined;
  if (options?.onlyPaths !== undefined) {
    normalizedOnlyPaths = new Set<string>();
    for (const p of options.onlyPaths) {
      normalizedOnlyPaths.add(p.replace(/\\/g, "/"));
    }
    if (normalizedOnlyPaths.size === 0) {
      return [];
    }
  }

  const entries: IndexedSourceFileEntry[] = [];

  if (ref === "WORKING") {
    const inspectWorkingFile = (relPath: string, absPath: string): void => {
      if (!isSupportedSourceFile(relPath)) {
        return;
      }
      try {
        const stat = fs.statSync(absPath);
        if (!stat.isFile() || stat.size > MAX_SOURCE_FILE_BYTES) {
          return;
        }
        const cachedSha = getCachedWorkingFileBlobSha(
          absPath,
          stat.size,
          stat.mtimeMs
        );
        if (cachedSha && hasCachedParsedFile(relPath, cachedSha)) {
          entries.push({ path: relPath, blobSha: cachedSha });
          return;
        }
        const buf = fs.readFileSync(absPath);
        const blobSha = computeGitBlobSha(buf);
        setCachedWorkingFileBlobSha(absPath, stat.size, stat.mtimeMs, blobSha);
        entries.push({
          path: relPath,
          blobSha,
          content: buf.toString("utf8")
        });
      } catch {
        // Skip unreadable or concurrently deleted files
      }
    };

    // Reading a large tree takes seconds: it yields every WALK_SLICE_MS so the server keeps
    // answering (and says how far it is) instead of freezing for the whole read.
    let sliceStart = Date.now();
    const yieldNow = async (): Promise<void> => {
      if (Date.now() - sliceStart < WALK_SLICE_MS) return;
      options?.onFound?.(entries.length);
      await new Promise<void>((resolve) => setImmediate(resolve));
      sliceStart = Date.now();
    };
    if (normalizedOnlyPaths) {
      for (const relPath of normalizedOnlyPaths) {
        const absPath = path.join(repoPath, ...relPath.split("/"));
        inspectWorkingFile(relPath, absPath);
        await yieldNow();
      }
    } else {
      const walk = async (dir: string, relPrefix = ""): Promise<void> => {
        let dirEntries: fs.Dirent[];
        try {
          dirEntries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of dirEntries) {
          if (entry.isDirectory()) {
            if (IGNORED_DIRS.has(entry.name.toLowerCase()) || IGNORED_DIRS.has(entry.name)) {
              continue;
            }
            await walk(
              path.join(dir, entry.name),
              relPrefix ? `${relPrefix}/${entry.name}` : entry.name
            );
          } else if (entry.isFile()) {
            const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
            if (options?.manifestPathsOut && isSubsystemManifestPath(relPath)) {
              options.manifestPathsOut.push(relPath);
            }
            inspectWorkingFile(relPath, path.join(dir, entry.name));
            await yieldNow();
          }
        }
      };
      await walk(repoPath);
    }

    entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return entries;
  }

  const ls = await runGitBuffer(["ls-tree", "-r", "-z", ref], repoPath);
  if (ls.code !== 0 || ls.stdout.length === 0) {
    return entries;
  }

  const buf = ls.stdout;
  let recordStart = 0;
  while (recordStart < buf.length) {
    let nulIdx = buf.indexOf(0x00, recordStart);
    if (nulIdx === -1) {
      nulIdx = buf.length;
    }
    if (nulIdx > recordStart) {
      const record = buf.subarray(recordStart, nulIdx).toString("utf8");
      const tabIdx = record.indexOf("\t");
      if (tabIdx !== -1) {
        const meta = record.slice(0, tabIdx).trim().split(/\s+/);
        const objType = meta[1];
        const blobSha = meta[2];
        const relPath = record.slice(tabIdx + 1).replace(/\\/g, "/");
        if (objType === "blob" && blobSha && relPath) {
          if (
            options?.manifestPathsOut &&
            !normalizedOnlyPaths &&
            isSubsystemManifestPath(relPath)
          ) {
            options.manifestPathsOut.push(relPath);
          }
          if (
            (!normalizedOnlyPaths || normalizedOnlyPaths.has(relPath)) &&
            isSupportedSourceFile(relPath)
          ) {
            entries.push({ path: relPath, blobSha });
          }
        }
      }
    }
    recordStart = nulIdx + 1;
  }

  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return entries;
}

export async function readSourceTree(
  repoPath: string,
  ref: string
): Promise<Map<string, string>> {
  const files = new Map<string, string>();

  if (ref === "WORKING") {
    const walk = (dir: string, relPrefix = ""): void => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (IGNORED_DIRS.has(entry.name)) {
            continue;
          }
          walk(
            path.join(dir, entry.name),
            relPrefix ? `${relPrefix}/${entry.name}` : entry.name
          );
        } else if (entry.isFile()) {
          const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
          if (!isSupportedSourceFile(relPath)) {
            continue;
          }
          try {
            const stat = fs.statSync(path.join(dir, entry.name));
            if (stat.size <= MAX_SOURCE_FILE_BYTES) {
              files.set(relPath, fs.readFileSync(path.join(dir, entry.name), "utf8"));
            }
          } catch {
            // Skip unreadable files
          }
        }
      }
    };
    walk(repoPath);
    return files;
  }

  const indexed = await readIndexedSourceTree(repoPath, ref);
  if (indexed.length === 0) {
    return files;
  }
  const blobs = await readGitBlobsBatch(
    repoPath,
    indexed.map((e) => e.blobSha)
  );
  for (const entry of indexed) {
    const content = blobs.get(entry.blobSha);
    if (content !== undefined) {
      files.set(entry.path, content);
    }
  }

  return files;
}

export function parseUnifiedDiff(rawDiff: string): Map<string, FileDiffRecord> {
  const result = new Map<string, FileDiffRecord>();
  if (!rawDiff.trim()) {
    return result;
  }

  const blocks = rawDiff.split(/^diff --git /m).slice(1);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const header = lines[0] ?? "";
    const headerMatch = header.match(/^a\/(.+?) b\/(.+)$/);
    if (!headerMatch) {
      continue;
    }
    const oldPath = headerMatch[1];
    const newPath = headerMatch[2];

    let status: FileDiffRecord["status"] = "modified";
    if (block.includes("\nnew file mode ") || block.includes("\r\nnew file mode ")) {
      status = "added";
    } else if (
      block.includes("\ndeleted file mode ") ||
      block.includes("\r\ndeleted file mode ")
    ) {
      status = "removed";
    } else if (
      block.includes("\nrename from ") ||
      block.includes("\r\nrename from ") ||
      oldPath !== newPath
    ) {
      status = "renamed";
    }

    const addedLines = new Set<number>();
    const removedLines = new Set<number>();
    const hunkLines: string[] = [];

    let oldLine = 0;
    let newLine = 0;
    let inHunk = false;

    for (const line of lines.slice(1)) {
      const hunkMatch = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hunkMatch) {
        oldLine = Number.parseInt(hunkMatch[1], 10);
        newLine = Number.parseInt(hunkMatch[2], 10);
        inHunk = true;
        hunkLines.push(line);
        continue;
      }
      if (!inHunk) {
        continue;
      }
      if (line.startsWith("+") && !line.startsWith("+++")) {
        addedLines.add(newLine);
        newLine += 1;
        hunkLines.push(line);
      } else if (line.startsWith("-") && !line.startsWith("---")) {
        removedLines.add(oldLine);
        oldLine += 1;
        hunkLines.push(line);
      } else if (line.startsWith(" ")) {
        oldLine += 1;
        newLine += 1;
        hunkLines.push(line);
      }
    }

    const key = status === "removed" ? oldPath : newPath;
    result.set(key, {
      filePath: key,
      oldPath: oldPath !== newPath ? oldPath : undefined,
      status,
      addedLines,
      removedLines,
      hunks: hunkLines.slice(0, 1500).join("\n")
    });
  }

  return result;
}

export async function computeGitDiffRecords(
  repoPath: string,
  baseRef: string | undefined,
  headRef: string
): Promise<Map<string, FileDiffRecord>> {
  if (!baseRef) {
    return new Map();
  }

  if (headRef === "WORKING") {
    const hasHead = await hasHeadCommit(repoPath);
    const diffRes = hasHead
      ? await runCmd("git", ["--no-pager", "diff", "--unified=3", baseRef], repoPath)
      : { stdout: "", stderr: "", code: 0 };
    const map = parseUnifiedDiff(diffRes.stdout);

    // Include untracked files in working tree as "added"
    const untracked = await runCmd(
      "git",
      ["ls-files", "--others", "--exclude-standard"],
      repoPath
    );
    if (untracked.code === 0 && untracked.stdout.trim()) {
      for (const rawRel of untracked.stdout.split(/\r?\n/)) {
        const rel = rawRel.trim().replace(/\\/g, "/");
        if (!rel || !isSupportedSourceFile(rel)) {
          continue;
        }
        try {
          const full = path.join(repoPath, rel);
          const content = fs.readFileSync(full, "utf8");
          const lineCount = content.split(/\r?\n/).length;
          const addedLines = new Set<number>();
          for (let i = 1; i <= lineCount; i++) {
            addedLines.add(i);
          }
          const preview = content
            .split(/\r?\n/)
            .slice(0, 400)
            .map((l) => `+${l}`)
            .join("\n");
          map.set(rel, {
            filePath: rel,
            status: "added",
            addedLines,
            removedLines: new Set(),
            hunks: `@@ -0,0 +1,${lineCount} @@\n${preview}`
          });
        } catch {
          // Ignore unreadable untracked files
        }
      }
    }
    return map;
  }

  if (baseRef === headRef) {
    return new Map();
  }

  let diffRes = await runCmd(
    "git",
    ["--no-pager", "diff", "--unified=3", `${baseRef}...${headRef}`],
    repoPath
  );
  if (diffRes.code !== 0) {
    diffRes = await runCmd(
      "git",
      ["--no-pager", "diff", "--unified=3", baseRef, headRef],
      repoPath
    );
  }

  return parseUnifiedDiff(diffRes.stdout);
}

export interface FileCommitNote {
  sha: string;
  subject: string;
  body: string;
}

/**
 * Runs a single fast `git log` call to map changed file paths to the commit
 * message(s) that touched them so MoleCode can explain WHY each file changed.
 */
export async function extractCommitNotesByFile(
  repoPath: string,
  baseRef: string | undefined,
  headRef: string
): Promise<Map<string, FileCommitNote[]>> {
  const result = new Map<string, FileCommitNote[]>();
  const hasHead = await hasHeadCommit(repoPath);
  if (!hasHead) {
    return result;
  }

  const rangeArgs =
    baseRef && headRef !== "WORKING" && baseRef !== headRef
      ? [`${baseRef}..${headRef}`]
      : ["-n", "5", "HEAD"];

  const logRes = await runCmd(
    "git",
    [
      "--no-pager",
      "log",
      "--no-merges",
      "-n",
      "25",
      "--name-only",
      "--pretty=format:__FL_COMMIT__%h%x1f%s%x1f%b%x1e",
      ...rangeArgs
    ],
    repoPath,
    6000
  );

  if (logRes.code !== 0 || !logRes.stdout.trim()) {
    return result;
  }

  for (const chunk of logRes.stdout.split("__FL_COMMIT__")) {
    if (!chunk.trim()) continue;
    const recSepIdx = chunk.indexOf("\x1e");
    if (recSepIdx === -1) continue;
    const header = chunk.slice(0, recSepIdx);
    const filesBlock = chunk.slice(recSepIdx + 1);
    const [sha = "", subject = "", rawBody = ""] = header.split("\x1f");
    const cleanBody = rawBody
      .split(/\r?\n/)
      .filter(
        (l) =>
          !/^(?:Co-authored-by|Signed-off-by|Change-Id):/i.test(l.trim())
      )
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    const note: FileCommitNote = {
      sha: sha.trim(),
      subject: subject.trim(),
      body: cleanBody
    };

    for (const rawFile of filesBlock.split(/\r?\n/)) {
      const norm = rawFile.trim().replace(/\\/g, "/");
      if (!norm) continue;
      const list = result.get(norm) ?? [];
      list.push(note);
      result.set(norm, list);
    }
  }

  return result;
}
