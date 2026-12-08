/** What makes a target the same target: its place, not the commit it is at. */
export interface TargetIdentity {
  repoPath: string;
  kind: string;
  branchName?: string;
  baseRef?: string;
  prMetadata?: { number: number };
}

/**
 * One string per target the map can show: a repository, folder, branch, comparison or pull
 * request. A new commit on the same target keeps the same key, so a refresh keeps the user's place.
 * The one identity both the server and the browser use.
 */
export function targetKey(target: TargetIdentity): string {
  return [
    target.repoPath,
    target.kind,
    target.branchName ?? "",
    target.baseRef ?? "",
    target.prMetadata?.number ?? ""
  ].join("|");
}
