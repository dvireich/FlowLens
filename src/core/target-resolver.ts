import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildLocalForgeRef,
  detectRepoForge,
  fetchForgePullRequestMetadata,
  findMatchingLocalCheckout,
  listForgeOpenPullRequests,
  parseForgeUrlOrRemote
} from "./forge.js";
import {
  detectDefaultBranch,
  getCurrentBranch,
  hasHeadCommit,
  listBranches,
  resolveGitRoot,
  runCmd
} from "./git-utils.js";
import { notADirectory, notGitRepository, pathNotFound } from "./target-errors.js";
import type {
  ForgeRepoRef,
  PullRequestSummary,
  ResolvedTarget,
  TargetKind
} from "./types.js";

export interface ResolveTargetOptions {
  input?: string;
  cwd?: string;
  kind?: TargetKind;
  branch?: string;
  base?: string;
  pr?: number | string;
  cacheDir?: string;
}

export interface ParsedTargetSpec {
  kind: "local" | "pr" | "branch" | "compare";
  localPath?: string;
  forge?: ForgeRepoRef;
  prNumber?: number;
  branchName?: string;
  baseRef?: string;
  headRef?: string;
}

export function parseTargetInput(rawInput: string): ParsedTargetSpec {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed === ".") {
    return { kind: "local" };
  }

  // 1. Any GitHub or Azure DevOps URL (PR, Compare, Branch Tree, or Repo)
  const forgeParsed = parseForgeUrlOrRemote(trimmed);
  if (forgeParsed) {
    if (forgeParsed.targetKind === "pr") {
      return {
        kind: "pr",
        forge: forgeParsed.forge,
        prNumber: forgeParsed.prNumber
      };
    }
    if (forgeParsed.targetKind === "compare") {
      return {
        kind: "compare",
        forge: forgeParsed.forge,
        baseRef: forgeParsed.baseRef,
        headRef: forgeParsed.headRef
      };
    }
    return {
      kind: "branch",
      forge: forgeParsed.forge,
      branchName: forgeParsed.branchName
    };
  }

  // 2. Qualified GitHub shorthand: owner/repo#123
  const qualifiedPrMatch = trimmed.match(
    /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/
  );
  if (qualifiedPrMatch) {
    const [, owner, repo, numStr] = qualifiedPrMatch;
    const webUrl = `https://github.com/${owner}/${repo}`;
    return {
      kind: "pr",
      forge: {
        provider: "github",
        host: "github.com",
        ownerOrOrg: owner,
        repoName: repo,
        fullName: `${owner}/${repo}`,
        webUrl,
        cloneUrl: `${webUrl}.git`
      },
      prNumber: Number.parseInt(numStr, 10)
    };
  }

  // 3. Local repo PR shorthand: #123 or pr:123 or PR #123
  const localPrMatch =
    trimmed.match(/^(?:pr[:/\s#]*)?#(\d+)$/i) ??
    trimmed.match(/^pr[:/\s]+(\d+)$/i);
  if (localPrMatch) {
    return {
      kind: "pr",
      prNumber: Number.parseInt(localPrMatch[1], 10)
    };
  }

  // 4. Compare shorthand: base...head (when not a filesystem path)
  if (!fs.existsSync(trimmed) && /^[^\s\\]+?\.\.\.[^\s\\]+$/.test(trimmed)) {
    const [baseRef, headRef] = trimmed.split("...");
    return {
      kind: "compare",
      baseRef,
      headRef
    };
  }

  // 5. Explicit branch:<name> prefix
  if (trimmed.startsWith("branch:")) {
    return {
      kind: "branch",
      branchName: trimmed.slice("branch:".length).trim()
    };
  }

  return {
    kind: "local",
    localPath: normalizeLocalPathInput(trimmed)
  };
}

/**
 * A path as people paste it: surrounding quotes (Windows "Copy as path") are dropped, `~` is the
 * home folder and `file://` URLs become paths.
 */
export function normalizeLocalPathInput(rawPath: string, homeDir = os.homedir()): string {
  let value = rawPath.trim();
  const quoted =
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
     (value.startsWith("'") && value.endsWith("'")));
  if (quoted) {
    value = value.slice(1, -1).trim();
  }
  if (/^file:\/\//i.test(value)) {
    try {
      value = fileURLToPath(value);
    } catch {
      // Not a local file URL; read it as typed.
    }
  }
  if (value === "~") {
    return homeDir;
  }
  if (value.startsWith("~/") || value.startsWith("~\\")) {
    return path.join(homeDir, value.slice(2));
  }
  return value;
}

/** A branch, comparison or pull request was asked for, which only a git repository has. */
function needsGitHistory(parsed: ParsedTargetSpec, options: ResolveTargetOptions): boolean {
  return (
    parsed.kind !== "local" ||
    options.kind === "branch" ||
    options.kind === "compare" ||
    options.kind === "pr" ||
    options.branch !== undefined ||
    options.pr !== undefined
  );
}

async function ensureCachedRemoteRepo(
  forge: ForgeRepoRef,
  cacheRoot: string
): Promise<string> {
  const safeSlug = `${forge.provider}__${forge.host}__${forge.fullName}`.replace(
    /[^A-Za-z0-9_.-]/g,
    "__"
  );
  const targetDir = path.join(cacheRoot, safeSlug);
  fs.mkdirSync(cacheRoot, { recursive: true });

  if (!fs.existsSync(path.join(targetDir, ".git"))) {
    const gitClone = await runCmd(
      "git",
      ["clone", "--filter=blob:none", forge.cloneUrl, targetDir],
      cacheRoot,
      90000
    );
    if (gitClone.code !== 0) {
      if (forge.provider === "github") {
        const ghClone = await runCmd(
          "gh",
          ["repo", "clone", forge.fullName, targetDir, "--", "--filter=blob:none"],
          cacheRoot,
          90000
        );
        if (ghClone.code === 0) {
          return targetDir;
        }
      }
      throw new Error(
        `Failed to clone ${forge.fullName}: ${gitClone.stderr || "Authentication or network error"}`
      );
    }
  } else {
    await runCmd("git", ["fetch", "origin", "--prune"], targetDir, 30000);
  }

  return targetDir;
}

async function fetchPrDetailsAndRefs(
  repoPath: string,
  forge: ForgeRepoRef,
  prNumber: number
): Promise<{
  headRef: string;
  baseRef: string;
  metadata: PullRequestSummary;
}> {
  let metadata = await fetchForgePullRequestMetadata(repoPath, forge, prNumber);

  const localPrRef = `refs/molecode/pr-${prNumber}`;
  let resolvedHeadRef: string | undefined;

  if (forge.provider === "azdo" && metadata?.headRefName) {
    const fetchAzBranch = await runCmd(
      "git",
      ["fetch", "origin", `+refs/heads/${metadata.headRefName}:${localPrRef}`],
      repoPath,
      30000
    );
    if (fetchAzBranch.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }

  if (!resolvedHeadRef) {
    const fetchGhPr = await runCmd(
      "git",
      ["fetch", "origin", `+pull/${prNumber}/head:${localPrRef}`],
      repoPath,
      30000
    );
    if (fetchGhPr.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }

  if (!resolvedHeadRef) {
    const fetchAzMerge = await runCmd(
      "git",
      ["fetch", "origin", `+refs/pull/${prNumber}/merge:${localPrRef}`],
      repoPath,
      30000
    );
    if (fetchAzMerge.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }

  if (!resolvedHeadRef && metadata?.headRefName) {
    await runCmd("git", ["fetch", "origin", metadata.headRefName], repoPath, 20000);
    for (const candidate of [`origin/${metadata.headRefName}`, metadata.headRefName]) {
      const check = await runCmd("git", ["rev-parse", "--verify", candidate], repoPath);
      if (check.code === 0) {
        resolvedHeadRef = candidate;
        break;
      }
    }
  }

  if (!resolvedHeadRef) {
    const existing = await runCmd("git", ["rev-parse", "--verify", localPrRef], repoPath);
    if (existing.code === 0) {
      resolvedHeadRef = localPrRef;
    } else {
      throw new Error(`Unable to fetch or resolve Pull Request #${prNumber} Git ref.`);
    }
  }

  const baseBranch = metadata?.baseRefName ?? (await detectDefaultBranch(repoPath));
  await runCmd("git", ["fetch", "origin", baseBranch], repoPath, 20000);

  let resolvedBaseRef = baseBranch;
  const checkOriginBase = await runCmd(
    "git",
    ["rev-parse", "--verify", `origin/${baseBranch}`],
    repoPath
  );
  if (checkOriginBase.code === 0) {
    resolvedBaseRef = `origin/${baseBranch}`;
  }

  if (!metadata) {
    const fallbackUrl =
      forge.provider === "azdo"
        ? `${forge.webUrl}/pullrequest/${prNumber}`
        : forge.provider === "github"
          ? `${forge.webUrl}/pull/${prNumber}`
          : `#${prNumber}`;
    metadata = {
      number: prNumber,
      title: `Pull Request #${prNumber}`,
      author: "unknown",
      state: "OPEN",
      headRefName: resolvedHeadRef,
      baseRefName: baseBranch,
      url: fallbackUrl
    };
  }

  return {
    headRef: resolvedHeadRef,
    baseRef: resolvedBaseRef,
    metadata
  };
}

async function resolveGitRef(repoPath: string, refName: string): Promise<string> {
  const direct = await runCmd("git", ["rev-parse", "--verify", refName], repoPath);
  if (direct.code === 0) {
    return refName;
  }
  const remoteRef = `origin/${refName}`;
  const remoteCheck = await runCmd("git", ["rev-parse", "--verify", remoteRef], repoPath);
  if (remoteCheck.code === 0) {
    return remoteRef;
  }
  await runCmd("git", ["fetch", "origin", refName], repoPath, 20000);
  const afterFetch = await runCmd("git", ["rev-parse", "--verify", remoteRef], repoPath);
  if (afterFetch.code === 0) {
    return remoteRef;
  }
  throw new Error(`Git ref '${refName}' not found in ${repoPath}`);
}

export interface ResolveTargetBehaviour {
  /**
   * List the forge's open pull requests (a network call that can take seconds). Callers that read
   * the code next pass false and list them alongside the read (`listForgeOpenPullRequests`).
   */
  listOpenPullRequests?: boolean;
}

export async function resolveTarget(
  options: ResolveTargetOptions,
  behaviour: ResolveTargetBehaviour = {}
): Promise<ResolvedTarget> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const cacheDir =
    options.cacheDir ?? path.join(os.homedir(), ".molecode", "repos");

  let rawInput = options.input?.trim() ?? "";
  if (!rawInput && options.pr !== undefined) {
    rawInput = `#${String(options.pr).replace(/^#/, "")}`;
  }

  const parsed = parseTargetInput(rawInput);

  let repoPath: string | null = null;
  const cwdGitRoot = await resolveGitRoot(cwd);

  if (parsed.localPath) {
    const candidate = path.resolve(cwd, parsed.localPath);
    if (fs.existsSync(candidate)) {
      repoPath = await resolveGitRoot(candidate);
      if (!repoPath) {
        if (!fs.statSync(candidate).isDirectory()) {
          throw notADirectory(candidate);
        }
        repoPath = candidate;
      }
    } else if (cwdGitRoot) {
      const checkBranch = await runCmd(
        "git",
        ["rev-parse", "--verify", parsed.localPath],
        cwdGitRoot
      );
      const checkOriginBranch = await runCmd(
        "git",
        ["rev-parse", "--verify", `origin/${parsed.localPath}`],
        cwdGitRoot
      );
      if (checkBranch.code === 0 || checkOriginBranch.code === 0) {
        repoPath = cwdGitRoot;
        parsed.kind = "branch";
        parsed.branchName = parsed.localPath;
        parsed.localPath = undefined;
      }
    }
    if (!repoPath) {
      if (!cwdGitRoot && needsGitHistory(parsed, options)) {
        throw notGitRepository(cwd);
      }
      throw pathNotFound(parsed.localPath ?? candidate);
    }
  } else if (parsed.forge) {
    repoPath = await findMatchingLocalCheckout(parsed.forge, cwd);
    if (!repoPath) {
      repoPath = await ensureCachedRemoteRepo(parsed.forge, cacheDir);
    }
  } else {
    if (!cwdGitRoot && !fs.existsSync(cwd)) {
      throw pathNotFound(cwd);
    }
    repoPath = cwdGitRoot ?? cwd;
  }

  const isGitRepository = Boolean(parsed.forge) || (await resolveGitRoot(repoPath)) !== null;
  if (!isGitRepository) {
    if (needsGitHistory(parsed, options)) {
      throw notGitRepository(repoPath);
    }
    return resolveFolderTarget(repoPath, rawInput);
  }

  const detectedForge = await detectRepoForge(repoPath);
  const forge: ForgeRepoRef =
    parsed.forge ?? (detectedForge.provider !== "local" ? detectedForge : buildLocalForgeRef(repoPath));
  const githubHost = forge.provider === "github" ? forge.host : "github.com";
  const repoFullName = forge.provider !== "local" ? forge.fullName : undefined;
  const repoName = forge.repoName || path.basename(repoPath);

  const defaultBranch = await detectDefaultBranch(repoPath);
  const currentBranch = await getCurrentBranch(repoPath);
  const availableBranches = await listBranches(repoPath, defaultBranch, currentBranch);
  const openPullRequests =
    behaviour.listOpenPullRequests === false ? [] : await listForgeOpenPullRequests(repoPath, forge);

  if (parsed.kind === "pr" && parsed.prNumber !== undefined) {
    const prData = await fetchPrDetailsAndRefs(repoPath, forge, parsed.prNumber);
    return {
      rawInput: rawInput || `#${parsed.prNumber}`,
      kind: "pr",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: prData.baseRef,
      headRef: prData.headRef,
      displayLabel: `PR #${prData.metadata.number}: ${prData.metadata.title}`,
      prMetadata: prData.metadata,
      availableBranches,
      openPullRequests,
      isGitRepository: true
    };
  }

  if (
    (parsed.kind === "compare" && parsed.baseRef && parsed.headRef) ||
    (options.kind === "compare" && options.base && options.branch)
  ) {
    const baseInput = parsed.baseRef ?? options.base ?? defaultBranch;
    const headInput = parsed.headRef ?? options.branch ?? currentBranch;
    const resolvedBase = await resolveGitRef(repoPath, baseInput);
    const resolvedHead = await resolveGitRef(repoPath, headInput);
    return {
      rawInput: rawInput || `${baseInput}...${headInput}`,
      kind: "compare",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: resolvedBase,
      headRef: resolvedHead,
      branchName: headInput,
      displayLabel: `${baseInput} ← ${headInput}`,
      availableBranches,
      openPullRequests,
      isGitRepository: true
    };
  }

  const requestedBranch = parsed.branchName ?? options.branch;
  if (parsed.kind === "branch" || options.kind === "branch" || requestedBranch) {
    const branchToLoad = requestedBranch ?? defaultBranch;
    const resolvedHead = await resolveGitRef(repoPath, branchToLoad);
    const baseCandidate = options.base ?? defaultBranch;
    let resolvedBase: string | undefined;
    if (options.base !== "none") {
      try {
        const candidateRef = await resolveGitRef(repoPath, baseCandidate);
        if (candidateRef !== resolvedHead && branchToLoad !== baseCandidate) {
          resolvedBase = candidateRef;
        }
      } catch {
        resolvedBase = undefined;
      }
    }
    return {
      rawInput: rawInput || branchToLoad,
      kind: "branch",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: resolvedBase,
      headRef: resolvedHead,
      branchName: branchToLoad,
      displayLabel: resolvedBase
        ? `Branch ${branchToLoad} (vs ${baseCandidate})`
        : `Branch ${branchToLoad}`,
      availableBranches,
      openPullRequests,
      isGitRepository: true
    };
  }

  const hasCommit = await hasHeadCommit(repoPath);
  return {
    rawInput: rawInput || repoPath,
    kind: "working",
    repoPath,
    repoName,
    forge,
    repoFullName,
    githubHost,
    defaultBranch,
    currentBranch,
    baseRef: hasCommit ? (options.base ?? "HEAD") : undefined,
    headRef: "WORKING",
    branchName: currentBranch,
    displayLabel: `${repoName} (Working Tree on ${currentBranch})`,
    availableBranches,
    openPullRequests,
    isGitRepository: true
  };
}

/** A plain folder: its files as they are now, with no history to compare them with. */
function resolveFolderTarget(folderPath: string, rawInput: string): ResolvedTarget {
  const forge = buildLocalForgeRef(folderPath);
  const repoName = path.basename(folderPath) || folderPath;
  return {
    rawInput: rawInput || folderPath,
    kind: "working",
    repoPath: folderPath,
    repoName,
    forge,
    githubHost: "github.com",
    defaultBranch: "",
    currentBranch: "",
    headRef: "WORKING",
    displayLabel: repoName,
    availableBranches: [],
    openPullRequests: [],
    isGitRepository: false
  };
}
