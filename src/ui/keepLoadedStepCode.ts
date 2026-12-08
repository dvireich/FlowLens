import { keepSnapshotIdentity } from "./api";
import type { FlowScenario, MoleCodeSnapshot } from "./types";

/**
 * A snapshot of the same target read again (a live update, a refresh) arrives lean: steps whose
 * code was already loaded keep it, so an open journey sheet never goes blank while it reloads.
 */
export function keepLoadedStepCode(
  prev: MoleCodeSnapshot,
  next: MoleCodeSnapshot
): { snapshot: MoleCodeSnapshot; carried: Set<string> } {
  const carried = new Set<string>();
  const loaded = new Map<string, FlowScenario["steps"][number]>();
  for (const sc of prev.scenarios ?? []) {
    for (const st of sc.steps) if (st.codeSnippet) loaded.set(st.id, st);
  }
  if (loaded.size === 0) return { snapshot: next, carried };
  const scenarios = (next.scenarios ?? []).map((sc) => {
    if (!sc.steps.some((st) => !st.codeSnippet && loaded.has(st.id))) return sc;
    carried.add(sc.id);
    return {
      ...sc,
      steps: sc.steps.map((st) => {
        const had = !st.codeSnippet ? loaded.get(st.id) : undefined;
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
