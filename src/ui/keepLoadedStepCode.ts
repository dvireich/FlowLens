import { keepSnapshotIdentity } from "./api";
import type { ArchNode, FlowScenario, MoleCodeSnapshot } from "./types";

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

/**
 * Puts a journey's freshly loaded code into the map on screen: only the code (snippets, diffs,
 * decisions, contracts) of its steps and their nodes, never their titles or explanations, which a
 * newer publication of the same map may have rewritten since. Returns the snapshot itself when it
 * adds nothing, so a journey with a step that has no code never triggers another update.
 */
export function mergeFlowCode(
  snapshot: MoleCodeSnapshot,
  detail: { flow: FlowScenario; nodes: ArchNode[] }
): MoleCodeSnapshot {
  const codeByStep = new Map<string, FlowScenario["steps"][number]>();
  for (const st of detail.flow.steps) codeByStep.set(codeKey(st), st);
  let changed = false;
  const scenarios = (snapshot.scenarios ?? []).map((sc) => {
    if (sc.id !== detail.flow.id) return sc;
    const steps = sc.steps.map((st) => {
      const fresh = codeByStep.get(codeKey(st));
      if (!fresh || (fresh.codeSnippet ?? "") === (st.codeSnippet ?? "") && fresh.diffHunk === st.diffHunk) {
        return st;
      }
      changed = true;
      return {
        ...st,
        codeSnippet: fresh.codeSnippet,
        diffHunk: fresh.diffHunk,
        decisions: fresh.decisions,
        contracts: fresh.contracts
      };
    });
    return steps.some((st, i) => st !== sc.steps[i]) ? { ...sc, steps } : sc;
  });
  const freshNodes = new Map(detail.nodes.map((n) => [n.id, n]));
  const nodes = snapshot.nodes.map((n) => {
    const fresh = freshNodes.get(n.id);
    if (!fresh || ((fresh.codeSnippet ?? "") === (n.codeSnippet ?? "") && fresh.diffHunk === n.diffHunk)) {
      return n;
    }
    changed = true;
    const freshMethods = new Map(fresh.methods.map((m) => [m.id, m]));
    return {
      ...n,
      codeSnippet: fresh.codeSnippet,
      diffHunk: fresh.diffHunk,
      decisions: fresh.decisions,
      methods: n.methods.map((m) => {
        const fm = freshMethods.get(m.id);
        return fm ? { ...m, codeSnippet: fm.codeSnippet, diffHunk: fm.diffHunk, decisions: fm.decisions } : m;
      })
    };
  });
  return changed ? keepSnapshotIdentity(snapshot, { ...snapshot, scenarios, nodes }) : snapshot;
}