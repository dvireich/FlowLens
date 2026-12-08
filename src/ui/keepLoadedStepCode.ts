import { keepSnapshotIdentity } from "./api";
import type { FlowScenario, MoleCodeSnapshot } from "./types";

/**
 * Where a step's code lives (its node and method), not its place in the journey: a re-read journey
 * can gain or lose steps, and code must never land on another step.
 */
function codeKey(step: { nodeId?: string; methodId?: string; filePath?: string }): string {
  return `${step.nodeId ?? step.filePath ?? ""}#${step.methodId ?? ""}`;
}

/**
 * A snapshot of the same target read again (a live update, a refresh) arrives lean: steps whose
 * code was already loaded keep it as a placeholder (the flow is reported in `carried`, to be loaded
 * afresh), so an open journey sheet never goes blank while it reloads.
 */
export function keepLoadedStepCode(
  prev: MoleCodeSnapshot,
  next: MoleCodeSnapshot
): { snapshot: MoleCodeSnapshot; carried: Set<string> } {
  const carried = new Set<string>();
  const loaded = new Map<string, FlowScenario["steps"][number]>();
  for (const sc of prev.scenarios ?? []) {
    for (const st of sc.steps) if (st.codeSnippet) loaded.set(codeKey(st), st);
  }
  if (loaded.size === 0) return { snapshot: next, carried };
  const scenarios = (next.scenarios ?? []).map((sc) => {
    if (!sc.steps.some((st) => !st.codeSnippet && loaded.has(codeKey(st)))) return sc;
    carried.add(sc.id);
    return {
      ...sc,
      steps: sc.steps.map((st) => {
        const had = !st.codeSnippet ? loaded.get(codeKey(st)) : undefined;
        return had
          ? { ...st, codeSnippet: had.codeSnippet, diffHunk: had.diffHunk, decisions: had.decisions, contracts: had.contracts }
          : st;
      })
    };
  });
  return {
    snapshot: carried.size > 0 ? keepSnapshotIdentity(next, { ...next, scenarios }) : next,
    carried
  };
}
