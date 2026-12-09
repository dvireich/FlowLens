import type { ArchitectureRefinement } from "../core/types.js";

/** What speaks on the one working line under the top bar. */
export type WorkingLineOwner = "target" | "run" | "read" | null;

/**
 * One working line at a time, in this order: a target opening; a build that runs; the map being
 * read; a finished build, until it is closed (its line is the only place with its pull request, or
 * Retry); how the map was read, a failed read included.
 */
export function workingLineOwner(state: {
  targetLoading: boolean;
  run?: "running" | "succeeded" | "failed";
  read?: ArchitectureRefinement["state"];
}): WorkingLineOwner {
  const { targetLoading, run, read } = state;
  if (targetLoading) return "target";
  if (run === "running") return "run";
  if (read === "reading") return "read";
  if (run) return "run";
  return read && read !== "unavailable" ? "read" : null;
}
