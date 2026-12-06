import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
    localPath: trimmed
  };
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

  const localPrRef = `refs/flowlens/pr-${prNumber}`;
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

export async function resolveTarget(options: ResolveTargetOptions): Promise<ResolvedTarget> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const cacheDir =
    options.cacheDir ?? path.join(os.homedir(), ".flowlens", "repos");

  let rawInput = options.input?.trim() ?? "";
  if (!rawInput && options.pr !== undefined) {
    rawInput = `#${String(options.pr).replace(/^#/, "")}`;
  }

  const parsed = parseTargetInput(rawInput);

  let repoPath: string | null = null;
  const cwdGitRoot = await resolveGitRoot(cwd);

  if (parsed.localPath) {
    repoPath = await resolveGitRoot(parsed.localPath);
    if (!repoPath) {
      const candidate = path.resolve(cwd, parsed.localPath);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        repoPath = (await resolveGitRoot(candidate)) ?? candidate;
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
        throw new Error(`Target path or reference not found: ${parsed.localPath}`);
      }
    }
  } else if (parsed.forge) {
    repoPath = await findMatchingLocalCheckout(parsed.forge, cwd);
    if (!repoPath) {
      repoPath = await ensureCachedRemoteRepo(parsed.forge, cacheDir);
    }
  } else {
    repoPath = cwdGitRoot ?? cwd;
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
  const openPullRequests = await listForgeOpenPullRequests(repoPath, forge);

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
      openPullRequests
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
      openPullRequests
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
      openPullRequests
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
    openPullRequests
  };
}
