import type { RecentTarget, ResolvedTarget } from "./types";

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

export { targetKey } from "../core/target-key";
