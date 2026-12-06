import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { BranchInfo, PullRequestSummary } from "./types.js";

const execFileAsync = promisify(execFile);

export interface FileDiffRecord {
  filePath: string;
  oldPath?: string;
  status: "added" | "modified" | "removed";
  addedLines: Set<number>;
  removedLines: Set<number>;
  hunks: string;
}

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
  const sym = await runCmd("git", ["symbolic-ref", "refs/remotes/origin/HEAD"], repoPath);
  if (sym.code === 0 && sym.stdout.trim()) {
    const ref = sym.stdout.trim().replace(/^refs\/remotes\/origin\//, "");
    if (ref) {
      return ref;
    }
  }

  for (const candidate of ["main", "master", "develop"]) {
    const check = await runCmd("git", ["rev-parse", "--verify", candidate], repoPath);
    if (check.code === 0) {
      return candidate;
    }
    const remoteCheck = await runCmd(
      "git",
      ["rev-parse", "--verify", `origin/${candidate}`],
      repoPath
    );
    if (remoteCheck.code === 0) {
      return candidate;
    }
  }

  const cur = await getCurrentBranch(repoPath);
  return cur || "main";
}

export async function getCurrentBranch(repoPath: string): Promise<string> {
  const res = await runCmd("git", ["branch", "--show-current"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    return res.stdout.trim();
  }
  const rev = await runCmd("git", ["rev-parse", "--short", "HEAD"], repoPath);
  return rev.code === 0 && rev.stdout.trim() ? rev.stdout.trim() : "main";
}

export async function hasHeadCommit(repoPath: string): Promise<boolean> {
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
  ".flowlens",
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
            if (stat.size <= 512 * 1024) {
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

  const ls = await runCmd("git", ["ls-tree", "-r", "--name-only", ref], repoPath);
  if (ls.code !== 0) {
    return files;
  }
  const candidatePaths = ls.stdout
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && isSupportedSourceFile(p));

  // Batch read files cleanly in parallel chunks
  const chunkSize = 24;
  for (let i = 0; i < candidatePaths.length; i += chunkSize) {
    const batch = candidatePaths.slice(i, i + chunkSize);
    await Promise.all(
      batch.map(async (relPath) => {
        const show = await runCmd("git", ["show", `${ref}:${relPath}`], repoPath);
        if (show.code === 0 && show.stdout.length <= 512 * 1024) {
          files.set(relPath, show.stdout);
        }
      })
    );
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
