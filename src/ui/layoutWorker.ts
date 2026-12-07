import {
  computeWorldMapLayout,
  type ContainedSubFlowSummary,
  type PositionedFlowRegion,
  type PositionedStepItem,
  type RectBox,
  type RoutedMapEdge,
  type WorldLayoutInput
} from "./worldLayoutEngine";

type LayoutBase = Pick<
  WorldLayoutInput,
  "scenarios" | "nodes" | "edges" | "coverageItemCount"
>;
export type LayoutDelta = Omit<WorldLayoutInput, keyof LayoutBase>;
type ScenarioItem = LayoutBase["scenarios"][number];
type NodeItem = LayoutBase["nodes"][number];

/** Identity-diffed update of a keyed list: the full id order only when it changed, plus changed items. */
export interface ListPatch<T> {
  order?: string[];
  upserts: T[];
}

/**
 * Main thread -> worker. The base (flows, nodes, edges) stays resident in the worker; after
 * `init` the main thread sends only what changed, so a hover prefetch that hydrates one flow
 * costs one flow's structured clone instead of the whole map's.
 */
export type LayoutWorkerMessage =
  | { kind: "init"; seq: number; base: LayoutBase; delta: LayoutDelta }
  | {
      kind: "patch";
      seq: number;
      scenarios?: ListPatch<ScenarioItem>;
      nodes?: ListPatch<NodeItem>;
      edges?: LayoutBase["edges"];
      coverageItemCount?: number;
      delta: LayoutDelta;
    };

export interface CompactRegionGeometry {
  scenarioId: string;
  tier: PositionedFlowRegion["tier"];
  expanded: boolean;
  bounds: RectBox;
  collisionBounds: RectBox;
  stackDepthCount: number;
  containedSubFlows: ContainedSubFlowSummary[];
  steps: Array<{
    stepId: string;
    bounds: RectBox;
    designExpanded: boolean;
    collaborators: PositionedStepItem["collaborators"];
    continuesInto: PositionedStepItem["continuesInto"];
  }>;
}

/**
 * Worker -> main thread. Only regions whose geometry changed since the previous response are
 * sent, and edges only when any route changed, so the main thread can keep every untouched
 * region object (and the memoized tile that renders it) as is.
 */
export interface CompactWorkerLayoutResponse {
  seq: number;
  /** All region ids in layout order. */
  order: string[];
  changedRegions: CompactRegionGeometry[];
  /** Absent when no routed edge changed since the previous response. */
  edges?: RoutedMapEdge[];
  coverageBounds: RectBox;
  worldBounds: RectBox;
}

interface ResidentList<T> {
  byId: Map<string, T>;
  order: string[];
  items: T[];
}

function residentList<T extends { id: string }>(items: T[]): ResidentList<T> {
  return {
    byId: new Map(items.map((item) => [item.id, item])),
    order: items.map((item) => item.id),
    items
  };
}

function applyListPatch<T extends { id: string }>(
  list: ResidentList<T>,
  patch: ListPatch<T>
): ResidentList<T> {
  for (const item of patch.upserts) list.byId.set(item.id, item);
  const order = patch.order ?? list.order;
  if (patch.order) {
    const keep = new Set(order);
    for (const id of list.byId.keys()) if (!keep.has(id)) list.byId.delete(id);
  }
  const items: T[] = [];
  for (const id of order) {
    const item = list.byId.get(id);
    if (item) items.push(item);
  }
  return { byId: list.byId, order, items };
}

function toCompactRegion(region: PositionedFlowRegion): CompactRegionGeometry {
  return {
    scenarioId: region.scenario.id,
    tier: region.tier,
    expanded: region.expanded,
    bounds: region.bounds,
    collisionBounds: region.collisionBounds,
    stackDepthCount: region.stackDepthCount,
    containedSubFlows: region.containedSubFlows,
    steps: region.steps.map((s) => ({
      stepId: s.step.id,
      bounds: s.bounds,
      designExpanded: s.designExpanded,
      collaborators: s.collaborators,
      continuesInto: s.continuesInto
    }))
  };
}

/**
 * The worker's state machine, separate from the worker global so it can be tested directly:
 * keeps the base resident, applies patches, and diffs each layout against the previous reply.
 */
export function createLayoutWorkerSession(): (
  msg: LayoutWorkerMessage
) => CompactWorkerLayoutResponse | null {
  let scenarios: ResidentList<ScenarioItem> | null = null;
  let nodes: ResidentList<NodeItem> | null = null;
  let edges: LayoutBase["edges"] = [];
  let coverageItemCount = 0;
  /** Serialized geometry last sent per region, to send only regions that changed. */
  let sentRegionJson = new Map<string, string>();
  let sentEdgesJson = "";

  return (msg) => {
    if (msg.kind === "init") {
      scenarios = residentList(msg.base.scenarios);
      nodes = residentList(msg.base.nodes);
      edges = msg.base.edges;
      coverageItemCount = msg.base.coverageItemCount;
      sentRegionJson = new Map();
      sentEdgesJson = "";
    } else {
      if (!scenarios || !nodes) return null;
      if (msg.scenarios) scenarios = applyListPatch(scenarios, msg.scenarios);
      if (msg.nodes) nodes = applyListPatch(nodes, msg.nodes);
      if (msg.edges) edges = msg.edges;
      if (msg.coverageItemCount !== undefined) coverageItemCount = msg.coverageItemCount;
    }

    const result = computeWorldMapLayout({
      scenarios: scenarios.items,
      nodes: nodes.items,
      edges,
      coverageItemCount,
      ...msg.delta
    });

    const order: string[] = [];
    const changedRegions: CompactRegionGeometry[] = [];
    const nextSent = new Map<string, string>();
    for (const region of result.regions) {
      const compact = toCompactRegion(region);
      const json = JSON.stringify(compact);
      order.push(compact.scenarioId);
      nextSent.set(compact.scenarioId, json);
      if (sentRegionJson.get(compact.scenarioId) !== json) changedRegions.push(compact);
    }
    sentRegionJson = nextSent;

    const edgesJson = JSON.stringify(result.edges);
    const edgesChanged = edgesJson !== sentEdgesJson;
    sentEdgesJson = edgesJson;

    return {
      seq: msg.seq,
      order,
      changedRegions,
      edges: edgesChanged ? result.edges : undefined,
      coverageBounds: result.coverageBounds,
      worldBounds: result.worldBounds
    };
  };
}

// Only wire up the message loop inside a real worker (the module is also imported by tests).
if (typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== "undefined") {
  const handle = createLayoutWorkerSession();
  self.onmessage = (event: MessageEvent<LayoutWorkerMessage>) => {
    const response = handle(event.data);
    if (response) self.postMessage(response);
  };
}
