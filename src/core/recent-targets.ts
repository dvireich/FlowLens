import path from "node:path";
import {
  loadSettings,
  saveRecentTargets,
  type SettingsStoreOptions
} from "../providers/settings-store.js";
import type { RecentTarget, ResolvedTarget } from "./types.js";

/** How many recently opened targets are kept. */
export const MAX_RECENT_TARGETS = 12;

/** Same folder on every platform: Windows paths compare without case. */
function samePathKey(p: string): string {
  const normalized = path.resolve(p);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

/** The entry that reopens a loaded target exactly as it was. */
export function toRecentTarget(target: ResolvedTarget, openedAt = new Date()): RecentTarget {
  const base = {
    repoPath: target.repoPath,
    repoName: target.repoName,
    isGitRepository: target.isGitRepository,
    openedAt: openedAt.toISOString()
  };
  const key = samePathKey(target.repoPath);
  if (target.kind === "pr" && target.prMetadata) {
    const pr = target.prMetadata.number;
    return {
      ...base,
      id: `pr:${key}#${pr}`,
      kind: "pr",
      label: `${target.repoName} · PR #${pr}: ${target.prMetadata.title}`,
      input: target.prMetadata.url || `#${pr}`,
      pr
    };
  }
  if (target.kind === "compare") {
    const baseName = target.baseRef ?? target.defaultBranch;
    const head = target.branchName ?? target.headRef;
    return {
      ...base,
      id: `compare:${key}:${baseName}...${head}`,
      kind: "compare",
      label: `${target.repoName} · ${baseName}..${head}`,
      input: `${baseName}...${head}`,
      base: baseName,
      branch: head
    };
  }
  if (target.kind === "branch" && target.branchName) {
    return {
      ...base,
      id: `branch:${key}:${target.branchName}`,
      kind: "branch",
      label: `${target.repoName} · ${target.branchName}`,
      input: target.branchName,
      branch: target.branchName
    };
  }
  return {
    ...base,
    id: `working:${key}`,
    kind: "working",
    label: target.repoName,
    input: target.repoPath
  };
}

export function loadRecentTargets(options?: SettingsStoreOptions): RecentTarget[] {
  return loadSettings(options).recentTargets ?? [];
}

/** Puts a loaded target first in the list; opening it again only moves it up. */
export function recordRecentTarget(
  target: ResolvedTarget,
  options?: SettingsStoreOptions
): RecentTarget[] {
  const entry = toRecentTarget(target);
  const rest = loadRecentTargets(options).filter((r) => r.id !== entry.id);
  return saveRecentTargets([entry, ...rest].slice(0, MAX_RECENT_TARGETS), options);
}
