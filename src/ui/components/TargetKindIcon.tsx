import { Folder, FolderGit2, GitBranch, GitCompare, GitPullRequest } from "lucide-react";
import type { TargetKind } from "../types";

/** The icon of a kind of target; a plain folder has its own. */
export function TargetKindIcon({
  kind,
  isGitRepository,
  size = 12
}: {
  kind: TargetKind;
  isGitRepository: boolean;
  size?: number;
}) {
  if (kind === "pr") return <GitPullRequest size={size} />;
  if (kind === "compare") return <GitCompare size={size} />;
  if (kind === "branch") return <GitBranch size={size} />;
  return isGitRepository ? <FolderGit2 size={size} /> : <Folder size={size} />;
}
