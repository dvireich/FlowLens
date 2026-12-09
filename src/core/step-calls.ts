/**
 * Whether a journey's steps form one path of execution: step `k` really calls step `k + 1`. The
 * map numbers a journey's path with it, and the layer explanation only tells "how it works" as a
 * sequence where it holds. Steps that only follow each other in the story (the journey's order also
 * breaks ties between independent steps), a call from another method of the same code, or a
 * removed call, are not.
 */

interface StepLike {
  nodeId: string;
  methodId?: string;
  order: number;
}

interface NodeLike {
  id: string;
  name: string;
  methods: ReadonlyArray<{ name: string; callsInternal: readonly string[] }>;
}

interface EdgeLike {
  id: string;
  source: string;
  target: string;
  kind: string;
  diffStatus: string;
  viaInterface?: string;
  alsoCalledDirectly?: boolean;
  sourceMethod?: string;
  targetMethod?: string;
  calledMethods?: ReadonlyArray<{ from: string; to: string }>;
}

/** Who calls whom: `from->to` of current calls between two parts, with the interfaces a call went through. */
export interface CallIndex {
  nodeById: Map<string, NodeLike>;
  calls: Map<string, Set<string>>;
  /**
   * The same calls method by method, as the analysis resolved them: `from#method->to#method`, and
   * `from#method->to` for the callee whatever its method.
   */
  methodCalls: Set<string>;
}

/** The name of the method a step runs, when the journey names one (the parser's `<node id>#<name>`). */
function stepMethod(step: StepLike): string | undefined {
  const id = step.methodId;
  if (!id) return undefined;
  if (id.startsWith(`${step.nodeId}#`)) return id.slice(step.nodeId.length + 1);
  const at = Math.max(id.lastIndexOf("#"), id.lastIndexOf("::") + 1);
  return at > 0 ? id.slice(at + 1) : id;
}

/**
 * An injection (`di::`) says a part holds another through an interface. It is a call only when the
 * part also calls that interface; holding it alone runs nothing.
 */
function injectedAndCalled(e: EdgeLike, calledByName: ReadonlySet<string>): boolean {
  return !e.id.startsWith("di::") || e.alsoCalledDirectly === true || calledByName.has(`${e.source}|${e.viaInterface ?? ""}`);
}

/** Every call an edge stands for, method by method (one edge per pair of parts carries them all). */
export function methodPairsOf(e: Pick<EdgeLike, "sourceMethod" | "targetMethod" | "calledMethods">): Array<{ from: string; to?: string }> {
  const pairs: Array<{ from: string; to?: string }> = [...(e.calledMethods ?? [])];
  if (e.sourceMethod && !pairs.some((p) => p.from === e.sourceMethod && p.to === e.targetMethod)) {
    pairs.push({ from: e.sourceMethod, ...(e.targetMethod ? { to: e.targetMethod } : {}) });
  }
  return pairs;
}

/**
 * Who calls whom, built once per snapshot. A call that skips a layer is still a call; an injection
 * counts only when the interface is called; a removed call is gone.
 */
export function buildCallIndex(edges: readonly EdgeLike[], nodes: readonly NodeLike[]): CallIndex {
  const calls = new Map<string, Set<string>>();
  const methodCalls = new Set<string>();
  const nodeName = new Map(nodes.map((n) => [n.id, n.name]));
  const current = edges.filter((e) => (e.kind === "calls" || e.kind === "layer_bypass") && e.diffStatus !== "removed");
  const calledByName = new Set(current.map((c) => `${c.source}|${nodeName.get(c.target) ?? ""}`));
  for (const e of current) {
    if (!injectedAndCalled(e, calledByName)) continue;
    const key = `${e.source}->${e.target}`;
    const via = calls.get(key) ?? new Set<string>();
    if (e.viaInterface) via.add(e.viaInterface);
    calls.set(key, via);
    for (const { from, to } of methodPairsOf(e)) {
      methodCalls.add(`${e.source}#${from}->${e.target}`);
      if (to) methodCalls.add(`${e.source}#${from}->${e.target}#${to}`);
    }
  }
  return { nodeById: new Map(nodes.map((n) => [n.id, n])), calls, methodCalls };
}

/**
 * Whether `from` really calls `to`: a current call from the one's code to the other's and, where the
 * journey names the method a step runs, that method's own code calling the next step (its method,
 * when that is named too).
 *
 * `strict` asks for proof at the level of methods wherever the journey names them: the analysis
 * resolved a call from this very method to the next step's code. A name alone (`save()`) could be
 * any helper of the same name, and a call from another method of the same code proves nothing about
 * this one; the map's path numbering keeps the looser reading.
 */
export function stepCalls(from: StepLike, to: StepLike, index: CallIndex, options: { strict?: boolean } = {}): boolean {
  const { nodeById, calls } = index;
  const via = calls.get(`${from.nodeId}->${to.nodeId}`);
  if (!via) return false;
  const fromMethod = stepMethod(from);
  const method = fromMethod ? nodeById.get(from.nodeId)?.methods.find((m) => m.name === fromMethod) : undefined;
  if (options.strict && fromMethod) return calledFromMethod(from, to, fromMethod, index);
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
}

/**
 * The strict reading: the analysis resolved a call from this very method to the next step's code,
 * and, when the journey names the next step's method too, to that very method. A name the method
 * also calls is no proof (it may be another object's method of the same name); when the analysis
 * could not resolve the call, the steps are simply not told as a sequence.
 */
function calledFromMethod(from: StepLike, to: StepLike, fromMethod: string, index: CallIndex): boolean {
  const toMethod = stepMethod(to);
  return index.methodCalls.has(
    toMethod ? `${from.nodeId}#${fromMethod}->${to.nodeId}#${toMethod}` : `${from.nodeId}#${fromMethod}->${to.nodeId}`
  );
}

/** Whether a journey's step `k` (in the journey's order) really calls step `k + 1`. */
export function stepCallsNext(scenario: { steps: readonly StepLike[] } | undefined, index: CallIndex): (k: number) => boolean {
  if (!scenario) return () => false;
  const steps = [...scenario.steps].sort((a, b) => a.order - b.order);
  return (k) => {
    const from = steps[k];
    const to = steps[k + 1];
    return Boolean(from && to && stepCalls(from, to, index));
  };
}
