import {
  computeWorldMapLayout,
  type ContainedSubFlowSummary,
  type PositionedFlowRegion,
  type PositionedStepItem,
  type RectBox,
  type RoutedMapEdge,
  type WorldLayoutInput
} from "./worldLayoutEngine";

export type LayoutWorkerMessage =
  | {
      kind: "init";
      seq: number;
      base: Pick<
        WorldLayoutInput,
        "scenarios" | "nodes" | "edges" | "coverageItemCount"
      >;
      delta: Omit<
        WorldLayoutInput,
        "scenarios" | "nodes" | "edges" | "coverageItemCount"
      >;
    }
  | {
      kind: "relayout";
      seq: number;
      delta: Omit<
        WorldLayoutInput,
        "scenarios" | "nodes" | "edges" | "coverageItemCount"
      >;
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

export interface CompactWorkerLayoutResponse {
  seq: number;
  regions: CompactRegionGeometry[];
  edges: RoutedMapEdge[];
  coverageBounds: RectBox;
  worldBounds: RectBox;
}

let residentBase: Pick<
  WorldLayoutInput,
  "scenarios" | "nodes" | "edges" | "coverageItemCount"
> | null = null;

self.onmessage = (event: MessageEvent<LayoutWorkerMessage>) => {
  const msg = event.data;
  if (msg.kind === "init") {
    residentBase = msg.base;
  }
  if (!residentBase) return;

  const fullResult = computeWorldMapLayout({
    ...residentBase,
    ...msg.delta
  });

  const compact: CompactWorkerLayoutResponse = {
    seq: msg.seq,
    regions: fullResult.regions.map((r) => ({
      scenarioId: r.scenario.id,
      tier: r.tier,
      expanded: r.expanded,
      bounds: r.bounds,
      collisionBounds: r.collisionBounds,
      stackDepthCount: r.stackDepthCount,
      containedSubFlows: r.containedSubFlows,
      steps: r.steps.map((s) => ({
        stepId: s.step.id,
        bounds: s.bounds,
        designExpanded: s.designExpanded,
        collaborators: s.collaborators,
        continuesInto: s.continuesInto
      }))
    })),
    edges: fullResult.edges,
    coverageBounds: fullResult.coverageBounds,
    worldBounds: fullResult.worldBounds
  };

  self.postMessage(compact);
};
