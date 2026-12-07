import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import type {
  CompactRegionGeometry,
  CompactWorkerLayoutResponse,
  LayoutDelta,
  LayoutWorkerMessage,
  ListPatch
} from "./layoutWorker";
import type { FlowLensSnapshot, FlowScenario } from "./types";
import type {
  PositionedFlowRegion,
  PositionedStepItem,
  RectBox,
  RoutedMapEdge,
  WorldMapLayoutResult
} from "./worldLayoutEngine";

type SnapshotNode = FlowLensSnapshot["nodes"][number];

export interface WorkerLayoutParams {
  /** When false the worker is idle and the hook returns null (small maps lay out synchronously). */
  enabled: boolean;
  scenarios: FlowScenario[];
  /** Flows that rendered regions point at; may be memoized more coarsely than `scenarios`. */
  scenarioById: Map<string, FlowScenario>;
  nodes: SnapshotNode[];
  edges: FlowLensSnapshot["edges"];
  coverageItemCount: number;
  delta: LayoutDelta;
}

/** What the worker last received, to send it only what changed. */
interface SentBase {
  scenarios: FlowScenario[];
  scenarioById: Map<string, FlowScenario>;
  nodes: SnapshotNode[];
  nodeById: Map<string, SnapshotNode>;
  edges: FlowLensSnapshot["edges"];
  coverageItemCount: number;
}

/** Geometry merged from the worker's region-level diffs, plus the region object built from it. */
interface RegionEntry {
  geometry: CompactRegionGeometry;
  region: PositionedFlowRegion | null;
}

interface GeometryStore {
  regions: Map<string, RegionEntry>;
  order: string[];
  edges: RoutedMapEdge[];
  coverageBounds: RectBox;
  worldBounds: RectBox;
}

// The worker only needs geometry inputs; code text is the bulk of a flow's payload.
function lightScenario(sc: FlowScenario): FlowScenario {
  return {
    ...sc,
    steps: sc.steps.map((st) => ({ ...st, codeSnippet: undefined, diffHunk: undefined }))
  };
}

function lightNode(n: SnapshotNode): SnapshotNode {
  return { ...n, codeSnippet: undefined, diffHunk: undefined, methods: [], fields: [] };
}

function diffList<T extends { id: string }>(
  prev: T[],
  prevById: Map<string, T>,
  next: T[],
  toWire: (item: T) => T
): ListPatch<T> | undefined {
  if (prev === next) return undefined;
  const upserts: T[] = [];
  let sameOrder = prev.length === next.length;
  for (let i = 0; i < next.length; i += 1) {
    const item = next[i]!;
    if (prevById.get(item.id) !== item) upserts.push(toWire(item));
    if (sameOrder && prev[i]!.id !== item.id) sameOrder = false;
  }
  if (sameOrder && upserts.length === 0) return undefined;
  return { order: sameOrder ? undefined : next.map((item) => item.id), upserts };
}

function sameOrder(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

function sameBox(a: RectBox, b: RectBox): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function buildRegion(sc: FlowScenario, rg: CompactRegionGeometry): PositionedFlowRegion {
  const stepById = new Map(sc.steps.map((s) => [s.id, s]));
  const steps: PositionedStepItem[] = [];
  for (const sg of rg.steps) {
    const step = stepById.get(sg.stepId);
    if (!step) continue;
    steps.push({
      step,
      scenarioId: sc.id,
      bounds: sg.bounds,
      designExpanded: sg.designExpanded,
      collaborators: sg.collaborators,
      continuesInto: sg.continuesInto
    });
  }
  return {
    scenario: sc,
    tier: rg.tier,
    expanded: rg.expanded,
    bounds: rg.bounds,
    collisionBounds: rg.collisionBounds,
    stackDepthCount: rg.stackDepthCount,
    containedSubFlows: rg.containedSubFlows,
    steps
  };
}

/**
 * Runs the world layout in a resident Web Worker and keeps the result structurally shared:
 * regions whose geometry and flow are unchanged keep their object identity, and the result
 * object itself is reused when nothing changed. Memoized tiles and every effect keyed on the
 * layout therefore only run for what actually moved, e.g. a hover prefetch that hydrates one
 * flow re-renders one tile instead of the whole map.
 */
export function useWorkerLayout({
  enabled,
  scenarios,
  scenarioById,
  nodes,
  edges,
  coverageItemCount,
  delta
}: WorkerLayoutParams): WorldMapLayoutResult | null {
  const workerRef = useRef<Worker | null>(null);
  const seqRef = useRef(0);
  const sentRef = useRef<SentBase | null>(null);
  const storeRef = useRef<GeometryStore | null>(null);
  const pendingRenderRef = useRef(false);
  const [geometryVersion, setGeometryVersion] = useState(0);

  useEffect(() => {
    if (!enabled) {
      sentRef.current = null;
      storeRef.current = null;
      return;
    }
    if (!workerRef.current && typeof Worker !== "undefined") {
      try {
        const worker = new Worker(new URL("./layoutWorker.ts", import.meta.url), {
          type: "module"
        });
        worker.onmessage = (evt: MessageEvent<CompactWorkerLayoutResponse>) => {
          // Every response is a diff against the previous one, so all are merged; only the
          // latest one renders, and only if something actually changed.
          const data = evt.data;
          const prev = storeRef.current;
          const unchanged =
            prev !== null &&
            data.changedRegions.length === 0 &&
            data.edges === undefined &&
            sameBox(prev.coverageBounds, data.coverageBounds) &&
            sameBox(prev.worldBounds, data.worldBounds) &&
            sameOrder(prev.order, data.order);
          if (!unchanged) {
            const regions = prev?.regions ?? new Map<string, RegionEntry>();
            for (const rg of data.changedRegions) {
              regions.set(rg.scenarioId, { geometry: rg, region: null });
            }
            storeRef.current = {
              regions,
              order: data.order,
              edges: data.edges ?? prev?.edges ?? [],
              coverageBounds:
                prev && sameBox(prev.coverageBounds, data.coverageBounds)
                  ? prev.coverageBounds
                  : data.coverageBounds,
              worldBounds:
                prev && sameBox(prev.worldBounds, data.worldBounds)
                  ? prev.worldBounds
                  : data.worldBounds
            };
            pendingRenderRef.current = true;
          }
          if (data.seq === seqRef.current && pendingRenderRef.current) {
            pendingRenderRef.current = false;
            startTransition(() => setGeometryVersion((v) => v + 1));
          }
        };
        workerRef.current = worker;
      } catch {
        return;
      }
    }
    const worker = workerRef.current;
    if (!worker) return;

    seqRef.current += 1;
    const sent = sentRef.current;
    const nextSent: SentBase = {
      scenarios,
      scenarioById: new Map(scenarios.map((sc) => [sc.id, sc])),
      nodes,
      nodeById: sent?.nodes === nodes ? sent.nodeById : new Map(nodes.map((n) => [n.id, n])),
      edges,
      coverageItemCount
    };
    let msg: LayoutWorkerMessage;
    if (!sent) {
      msg = {
        kind: "init",
        seq: seqRef.current,
        base: {
          scenarios: scenarios.map(lightScenario),
          nodes: nodes.map(lightNode),
          edges,
          coverageItemCount
        },
        delta
      };
    } else {
      msg = {
        kind: "patch",
        seq: seqRef.current,
        scenarios: diffList(sent.scenarios, sent.scenarioById, scenarios, lightScenario),
        nodes: diffList(sent.nodes, sent.nodeById, nodes, lightNode),
        edges: sent.edges === edges ? undefined : edges,
        coverageItemCount:
          sent.coverageItemCount === coverageItemCount ? undefined : coverageItemCount,
        delta
      };
    }
    sentRef.current = nextSent;
    worker.postMessage(msg);
  }, [enabled, scenarios, nodes, edges, coverageItemCount, delta]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    []
  );

  const resultRef = useRef<WorldMapLayoutResult | null>(null);
  return useMemo(() => {
    const store = storeRef.current;
    if (!enabled || !store) {
      resultRef.current = null;
      return null;
    }
    const prev = resultRef.current;
    const regions: PositionedFlowRegion[] = [];
    let changed =
      !prev ||
      prev.edges !== store.edges ||
      prev.coverageBounds !== store.coverageBounds ||
      prev.worldBounds !== store.worldBounds;
    for (const id of store.order) {
      const entry = store.regions.get(id);
      const sc = scenarioById.get(id);
      if (!entry || !sc) continue;
      if (!entry.region || entry.region.scenario !== sc) {
        entry.region = buildRegion(sc, entry.geometry);
      }
      if (!changed && prev!.regions[regions.length] !== entry.region) changed = true;
      regions.push(entry.region);
    }
    if (!changed && prev && prev.regions.length === regions.length) return prev;
    const next: WorldMapLayoutResult = {
      regions,
      edges: store.edges,
      coverageBounds: store.coverageBounds,
      worldBounds: store.worldBounds
    };
    resultRef.current = next;
    return next;
    // geometryVersion is the trigger: the store is mutated by the worker callback.
  }, [enabled, geometryVersion, scenarioById]);
}
