import type { RecentTarget, ResolvedTarget, TargetSwitchPayload } from "./types";

/** The short name of a target the top bar shows: repo · branch, PR or range; a folder alone. */
export function targetSummaryLabel(target: ResolvedTarget): string {
  if (target.kind === "pr" && target.prMetadata?.number) {
    return `${target.repoName} · PR #${target.prMetadata.number}`;
  }
  if (target.kind === "compare") {
    return `${target.repoName} · ${target.baseRef || target.defaultBranch}..${target.branchName || target.headRef}`;
  }
  const branch = target.branchName || target.currentBranch;
  return target.isGitRepository && branch ? `${target.repoName} · ${branch}` : target.repoName;
}

/** What reopens a loaded target exactly as it is, read in its own repository. */
export function targetSwitchPayloadFor(target: ResolvedTarget): TargetSwitchPayload {
  const repoPath = target.repoPath;
  if (target.kind === "pr" && target.prMetadata?.number) {
    const pr = target.prMetadata.number;
    return { kind: "pr", pr, input: target.prMetadata.url || `#${pr}`, repoPath };
  }
  if (target.kind === "compare") {
    const base = target.baseRef || target.defaultBranch;
    const branch = target.branchName || target.headRef;
    return { kind: "compare", base, branch, input: `${base}...${branch}`, repoPath };
  }
  if (target.kind === "branch" && target.branchName) {
    return { kind: "branch", branch: target.branchName, input: target.branchName, repoPath };
  }
  return { kind: "working", input: repoPath, repoPath };
}

function samePath(a: string, b: string): boolean {
  const norm = (p: string) => p.replace(/[\\/]+$/, "").replace(/\\/g, "/").toLowerCase();
  return norm(a) === norm(b);
}

/** True when a recent entry is the target on screen now. */
export function isCurrentTarget(recent: RecentTarget, target: ResolvedTarget): boolean {
  if (recent.kind !== target.kind || !samePath(recent.repoPath, target.repoPath)) return false;
  switch (recent.kind) {
    case "pr":
      return recent.pr === target.prMetadata?.number;
    case "branch":
      return recent.branch === target.branchName;
    case "compare":
      return recent.branch === (target.branchName || target.headRef);
    default:
      return true;
  }
}

/** One string per target the map can show: a repository, folder, branch, comparison or PR. */
export function targetKey(target: ResolvedTarget): string {
  return [target.repoPath, target.kind, target.baseRef ?? "", target.headRef, target.prMetadata?.number ?? ""].join("|");
}
