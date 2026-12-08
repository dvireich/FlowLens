import type { ArchEdge, ArchNode, ArchitectureLayerNode, FlowScenario, ScenarioStep, TriggerKind } from "./types";

/**
 * Where control enters one level of the map, and the order a journey crosses it. A level starts
 * from journeys that begin inside it (a request, a timer, a person on screen) and from layers
 * outside it that call in; each becomes a small "source" drawn at the leading edge with arrows into
 * the layers it enters. A level with neither still says where it starts: from outside, into the
 * layers nothing else on it calls.
 */

export type EntrySourceKind = TriggerKind | "caller" | "outside" | "more";

export interface EntrySource {
  /** Stable id inside its level: `source:<kind>`, `source:caller:<layer id>`, `source:outside` or `source:more`. */
  id: string;
  kind: EntrySourceKind;
  /** For `caller`: the layer outside the level that calls in. */
  callerId?: string;
  /** Every layer of this level it enters, busiest first. */
  targets: string[];
  /** How much enters each of `targets` (journeys, or dependencies behind the calls), in the same order. */
  targetWeights: number[];
  /** Journeys that start this way, or dependencies behind the outside call. */
  weight: number;
  /** For `more`: the ways in folded into it. */
  members?: EntrySource[];
}

/** On a tie, the ways people start things come first. */
const TRIGGER_ORDER: readonly EntrySourceKind[] = [
  "ui_action",
  "http_route",
  "cli_command",
  "mcp_tool",
  "event_consumer",
  "scheduled_job",
  "orchestrator"
];

/** Ways in drawn one by one; the rest share one chip (their arrows and markers all stay). */
const MAX_SOURCES = 3;

export function isSourceId(id: string): boolean {
  return id.startsWith("source:");
}

/** The first of a journey's steps that runs in the layer, if any. */
export function firstStep(layer: ArchitectureLayerNode, flowId: string): number | undefined {
  return layer.flowSteps?.[flowId]?.[0];
}

/** The journey starts in this layer. */
export function startsIn(layer: ArchitectureLayerNode, flowId: string): boolean {
  return firstStep(layer, flowId) === 0;
}

/**
 * A journey that starts from something detected in the code (a route, a command, a timer, a person
 * on screen), even when another journey also reaches it. Guessed starts are left out, and so is
 * "the app starts" (found from a name pattern) below the top level.
 */
export function startsFromDetectedTrigger(s: FlowScenario | undefined, topLevel: boolean): s is FlowScenario {
  return Boolean(s && !s.parentFlowId && !s.inferred && (topLevel || s.triggerKind !== "orchestrator"));
}

/** The journeys that start in `layer` the way `kind` says, best ranked first. */
export function journeysStartingWith(
  kind: EntrySourceKind,
  layer: ArchitectureLayerNode,
  scenarios: readonly FlowScenario[],
  topLevel: boolean
): FlowScenario[] {
  return scenarios
    .filter((s) => s.triggerKind === kind && startsFromDetectedTrigger(s, topLevel) && startsIn(layer, s.id))
    .sort((a, b) => a.rank - b.rank);
}

/** The code a journey starts in: its entry point, else its first step. */
function entryOf(s: FlowScenario): string {
  return s.entrypointId ?? [...(s.steps ?? [])].sort((a, b) => a.order - b.order)[0]?.nodeId ?? s.id;
}

function sortedTargets(
  weights: Map<string, number>,
  order: Map<string, number>
): Pick<EntrySource, "targets" | "targetWeights"> {
  const sorted = [...weights].sort((a, b) => b[1] - a[1] || order.get(a[0])! - order.get(b[0])!);
  return { targets: sorted.map(([id]) => id), targetWeights: sorted.map(([, w]) => w) };
}

/** Outside callers alone tag the layer most called from outside, and a second one close behind it. */
const CLOSE_BEHIND = 0.5;

/**
 * The cards tagged "Starts here": where a journey found in the code starts. With none, the one or
 * two layers most called from outside. A tag on every card points nowhere, so a level of several
 * cards never tags them all: the ways in then speak for themselves.
 */
export function startLayers(sources: readonly EntrySource[], siblingCount: number): Set<string> {
  const ways = sources.flatMap((s) => (s.kind === "more" ? (s.members ?? []) : [s]));
  let tags = new Set(ways.filter((s) => TRIGGER_ORDER.includes(s.kind)).flatMap((s) => s.targets));
  if (tags.size === 0) {
    const called = new Map<string, number>();
    for (const s of ways) {
      if (s.kind !== "caller") continue;
      s.targets.forEach((t, i) => called.set(t, (called.get(t) ?? 0) + (s.targetWeights[i] ?? 0)));
    }
    const ranked = [...called].sort((a, b) => b[1] - a[1]);
    tags = new Set(
      ranked.filter(([, w], i) => i === 0 || (i === 1 && w >= ranked[0]![1] * CLOSE_BEHIND)).map(([id]) => id)
    );
  }
  return new Set(ways.filter((s) => s.kind !== "outside").flatMap((s) => s.targets));
}

/**
 * Layers no other layer of the level calls (else the one that calls out most): where it starts by
 * default. Calls a proposal adds (`draft`, as `from->to`) are left out: a draft never moves the start.
 */
function levelRoots(
  allSiblings: readonly ArchitectureLayerNode[],
  draft: ReadonlySet<string>,
  draftLayers: ReadonlySet<string>
): string[] {
  // Cards the draft adds are not part of the map the guess is about.
  const siblings = allSiblings.filter((s) => !draftLayers.has(s.id));
  const ids = new Set(siblings.map((s) => s.id));
  const real = (s: ArchitectureLayerNode) =>
    s.calls.filter((c) => c.toLayerId !== s.id && ids.has(c.toLayerId) && !draft.has(`${s.id}->${c.toLayerId}`));
  const called = new Set(siblings.flatMap((s) => real(s).map((c) => c.toLayerId)));
  const roots = siblings.filter((s) => !called.has(s.id)).map((s) => s.id);
  if (roots.length > 0) return roots;
  const net = (s: ArchitectureLayerNode) =>
    real(s).reduce((n, c) => n + c.weight, 0) -
    siblings.reduce((n, o) => n + (real(o).find((c) => c.toLayerId === s.id)?.weight ?? 0), 0);
  return siblings.length > 0 ? [[...siblings].sort((a, b) => net(b) - net(a))[0]!.id] : [];
}

/**
 * The ways into a sibling group: journeys that start in one of its layers, grouped by how they
 * start, and outside layers that call into it, busiest first. Every layer they enter is kept; past
 * a few ways in, the rest share one chip. With none, the level starts from outside.
 */
export function entrySources(
  siblings: readonly ArchitectureLayerNode[],
  scenarioById: ReadonlyMap<string, FlowScenario>,
  topLevel: boolean,
  draft: ReadonlySet<string> = new Set(),
  draftLayers: ReadonlySet<string> = new Set()
): EntrySource[] {
  if (siblings.length === 0) return [];
  const order = new Map(siblings.map((s, i) => [s.id, i]));
  const byKind = new Map<TriggerKind, Map<string, number>>();
  const byCaller = new Map<string, Map<string, number>>();
  // "The app starts" is found from a name pattern: it only counts where no route, command, timer or
  // screen found in the code starts the same code.
  const startedByTrigger = new Set<string>();
  for (const layer of siblings) {
    for (const [flowId, steps] of Object.entries(layer.flowSteps ?? {})) {
      const s = scenarioById.get(flowId);
      if (steps[0] === 0 && startsFromDetectedTrigger(s, topLevel) && s.triggerKind !== "orchestrator") {
        startedByTrigger.add(entryOf(s));
      }
    }
  }
  for (const layer of siblings) {
    for (const [flowId, steps] of Object.entries(layer.flowSteps ?? {})) {
      const s = scenarioById.get(flowId);
      if (steps[0] !== 0 || !startsFromDetectedTrigger(s, topLevel)) continue;
      if (s.triggerKind === "orchestrator" && startedByTrigger.has(entryOf(s))) continue;
      const targets = byKind.get(s.triggerKind) ?? new Map<string, number>();
      targets.set(layer.id, (targets.get(layer.id) ?? 0) + 1);
      byKind.set(s.triggerKind, targets);
    }
    for (const e of layer.enteredFrom ?? []) {
      if (order.has(e.fromLayerId)) continue;
      const targets = byCaller.get(e.fromLayerId) ?? new Map<string, number>();
      targets.set(layer.id, (targets.get(layer.id) ?? 0) + e.weight);
      byCaller.set(e.fromLayerId, targets);
    }
  }
  const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const triggers: EntrySource[] = [...byKind]
    .map(([kind, targets]) => ({ id: `source:${kind}`, kind, ...sortedTargets(targets, order), weight: total(targets) }))
    .sort((a, b) => b.weight - a.weight || TRIGGER_ORDER.indexOf(a.kind) - TRIGGER_ORDER.indexOf(b.kind));
  const callers: EntrySource[] = [...byCaller]
    .map(([callerId, targets]) => ({
      id: `source:caller:${callerId}`,
      kind: "caller" as const,
      callerId,
      ...sortedTargets(targets, order),
      weight: total(targets)
    }))
    .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  const all = [...triggers, ...callers];
  if (all.length === 0) {
    const roots = levelRoots(siblings, draft, draftLayers);
    return [{ id: "source:outside", kind: "outside", targets: roots, targetWeights: roots.map(() => 1), weight: 1 }];
  }
  if (all.length <= MAX_SOURCES) return all;
  const shown = all.slice(0, MAX_SOURCES - 1);
  const rest = all.slice(MAX_SOURCES - 1);
  const restTargets = new Map<string, number>();
  for (const s of rest) s.targets.forEach((t, i) => restTargets.set(t, (restTargets.get(t) ?? 0) + s.targets.length - i));
  return [
    ...shown,
    {
      id: "source:more",
      kind: "more",
      ...sortedTargets(restTargets, order),
      weight: rest.reduce((n, s) => n + s.weight, 0),
      members: rest
    }
  ];
}

export interface JourneyPath {
  /** The layers it visits on this level, in order (A, B, A, C stays A, B, A, C). */
  visits: string[];
  /** `from->to` hand-offs between two layers of this level, from one step straight to the next. */
  handoffs: Set<string>;
}

/**
 * A journey on this level: every visit, with consecutive steps in the same layer folded into one,
 * and the hand-offs it really makes here: one step straight to the next, in another layer of the
 * level, through a real call. A step outside the level breaks a hand-off, and two steps that only
 * follow each other in the story (both called from an earlier one) make none.
 */
export function journeyPath(
  flowId: string,
  siblings: readonly ArchitectureLayerNode[],
  /** Whether step `k`'s code really calls step `k + 1`'s; without it, no hand-off is claimed. */
  callsNext: (k: number) => boolean = () => false
): JourneyPath {
  const layerAt = new Map<number, string>();
  for (const l of siblings) for (const step of l.flowSteps?.[flowId] ?? []) layerAt.set(step, l.id);
  const steps = [...layerAt.keys()].sort((a, b) => a - b);
  const visits: string[] = [];
  const handoffs = new Set<string>();
  let prev: { step: number; id: string } | null = null;
  for (const step of steps) {
    const id = layerAt.get(step)!;
    const straight = prev !== null && prev.step === step - 1;
    if (!(straight && prev!.id === id)) visits.push(id);
    if (straight && prev!.id !== id && callsNext(prev!.step)) handoffs.add(`${prev!.id}->${id}`);
    prev = { step, id };
  }
  return { visits, handoffs };
}

/** The name of the method a step runs, when the journey names one (the parser's `<node id>#<name>`). */
function stepMethod(step: ScenarioStep): string | undefined {
  const id = step.methodId;
  if (!id) return undefined;
  if (id.startsWith(`${step.nodeId}#`)) return id.slice(step.nodeId.length + 1);
  const at = Math.max(id.lastIndexOf("#"), id.lastIndexOf("::") + 1);
  return at > 0 ? id.slice(at + 1) : id;
}

/**
 * Whether a journey's step `k` really calls step `k + 1`: a current call from the one's code to the
 * other's and, where the journey names the method a step runs, that method's own code calling the
 * next step (its method, when that is named too). Steps that only follow each other in the story,
 * a call from another method of the same code, or a removed call, are not.
 */
export interface CallIndex {
  nodeById: Map<string, ArchNode>;
  /** `from->to` of current calls between two parts, with the interfaces a call went through. */
  calls: Map<string, Set<string>>;
}

/**
 * An injection (`di::`) says a part holds another through an interface. It is a call only when the
 * part also calls that interface; holding it alone runs nothing.
 */
function injectedAndCalled(
  e: Pick<ArchEdge, "id" | "source" | "viaInterface" | "alsoCalledDirectly">,
  calledByName: ReadonlySet<string>
): boolean {
  return !e.id.startsWith("di::") || e.alsoCalledDirectly === true || calledByName.has(`${e.source}|${e.viaInterface ?? ""}`);
}

/**
 * Who calls whom, built once per snapshot. A call that skips a layer is still a call; an injection
 * counts only when the interface is called; a removed call is gone.
 */
export function buildCallIndex(edges: readonly ArchEdge[], nodes: readonly ArchNode[]): CallIndex {
  const calls = new Map<string, Set<string>>();
  const nodeName = new Map(nodes.map((n) => [n.id, n.name]));
  const current = edges.filter((e) => (e.kind === "calls" || e.kind === "layer_bypass") && e.diffStatus !== "removed");
  const calledByName = new Set(current.map((c) => `${c.source}|${nodeName.get(c.target) ?? ""}`));
  for (const e of current) {
    if (!injectedAndCalled(e, calledByName)) continue;
    const key = `${e.source}->${e.target}`;
    const via = calls.get(key) ?? new Set<string>();
    if (e.viaInterface) via.add(e.viaInterface);
    calls.set(key, via);
  }
  return { nodeById: new Map(nodes.map((n) => [n.id, n])), calls };
}

export function stepCallsNext(scenario: FlowScenario | undefined, index: CallIndex): (k: number) => boolean {
  if (!scenario) return () => false;
  const steps = [...scenario.steps].sort((a, b) => a.order - b.order);
  const { nodeById, calls } = index;
  return (k) => {
    const from = steps[k];
    const to = steps[k + 1];
    const via = from && to ? calls.get(`${from.nodeId}->${to.nodeId}`) : undefined;
    if (!from || !to || !via) return false;
    const fromMethod = stepMethod(from);
    const method = fromMethod ? nodeById.get(from.nodeId)?.methods.find((m) => m.name === fromMethod) : undefined;
    if (!method) return true;
    // The callee by its own name, or by an interface the call to it was resolved through.
    const names = new Set([nodeById.get(to.nodeId)?.name ?? "", ...via]);
    const toMethod = stepMethod(to);
    // The parser lists what a method calls as `Receiver.method`, and a bare name for a plain call
    // (which it also writes for `Receiver.method(`): a bare name counts only when no receiver is known.
    const parsed = method.callsInternal.map((c) => {
      const dot = c.lastIndexOf(".");
      return dot >= 0 ? { receiver: c.slice(0, dot), name: c.slice(dot + 1) } : { receiver: "", name: c };
    });
    if (!toMethod) return parsed.some((c) => names.has(c.receiver) || (!c.receiver && names.has(c.name)));
    const qualified = parsed.filter((c) => c.receiver && c.name === toMethod);
    return qualified.length > 0
      ? qualified.some((c) => names.has(c.receiver))
      : parsed.some((c) => !c.receiver && c.name === toMethod);
  };
}

/** The ways in a journey came through, given the layer outside the level its step just before ran in. */
export function sourceHolding(sources: readonly EntrySource[], callerId: string): EntrySource | undefined {
  return sources.find((s) => s.callerId === callerId || s.members?.some((m) => m.callerId === callerId));
}
