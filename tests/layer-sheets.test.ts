import { describe, expect, it } from "vitest";
import {
  buildVisibleSheets,
  type LayerVisibility,
  type ScopedMapLayer
} from "../src/ui/layerSheetModel";
import type { LayerNodeAnnotationItem } from "../src/ui/types";
import type { WorldMapLayoutResult } from "../src/ui/worldLayoutEngine";

function item(id: string, state: LayerNodeAnnotationItem["state"]): LayerNodeAnnotationItem {
  return { id, state, headline: `${id} ${state}`, rationale: "because" };
}

function layer(
  kind: string,
  level: 0 | 1 | 2 | 3,
  scopeId: string,
  annotations: Record<string, LayerNodeAnnotationItem[]>,
  anchorIds: string[] = Object.keys(annotations)
): ScopedMapLayer {
  return {
    id: `layer-${kind}:L${level}:${scopeId}`,
    kind: kind as ScopedMapLayer["kind"],
    depthLevel: level,
    scopeId,
    extent: { anchorIds },
    title: kind,
    subtitle: "",
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: { tint: "amber", borderStyle: "solid" },
    count: Object.keys(annotations).length,
    nodeAnnotations: annotations,
    edgeOverlays: [],
    regionOverlays: []
  };
}

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

function region(id: string, bounds: ReturnType<typeof box>, stepBoxes: Record<string, ReturnType<typeof box>> = {}) {
  return {
    scenario: { id, title: id },
    bounds,
    steps: Object.entries(stepBoxes).map(([stepId, b]) => ({
      step: { id: stepId, title: stepId },
      bounds: b
    }))
  };
}

const layout = {
  regions: [
    region("flow-a", box(0, 0, 300, 200), { "step-a1": box(40, 300, 280, 160) }),
    region("flow-b", box(400, 0, 300, 200)),
    region("flow-c", box(0, 600, 300, 200))
  ],
  edges: [],
  coverageBounds: box(0, 900, 600, 200),
  worldBounds: box(0, 0, 1000, 1200)
} as unknown as WorldMapLayoutResult;

const changesOn: LayerVisibility = { visibleById: { change: true }, peekingBase: false };

describe("glass layer sheets", () => {
  it("sizes an L0 sheet to the flows it annotates and keeps only flow-level anchors", () => {
    const sheets = buildVisibleSheets({
      layers: [
        layer(
          "change",
          0,
          "system",
          { "flow-a": [item("a", "modified")], "flow-b": [item("b", "added")] },
          ["flow-a", "flow-b", "node-not-on-map"]
        )
      ],
      depth: 0,
      scopeId: "system",
      visibility: changesOn,
      layout
    });

    expect(sheets).toHaveLength(1);
    expect(sheets[0]!.tint).toBe("cyan");
    expect(sheets[0]!.bounds).toEqual(box(-22, -22, 744, 244));
    expect(sheets[0]!.anchors.map((a) => a.id)).toEqual(["flow-a", "flow-b"]);
  });

  it("shows only the open flow's sheet at L1, and none for an unchanged flow", () => {
    const layers = [
      layer("change", 0, "system", { "flow-a": [item("a", "modified")] }),
      layer("change", 1, "flow-a", { "step-a1": [item("s", "modified")] }),
      layer("change", 1, "flow-b", { "step-b1": [item("t", "added")] })
    ];

    const inChanged = buildVisibleSheets({ layers, depth: 1, scopeId: "flow-a", visibility: changesOn, layout });
    expect(inChanged.map((s) => s.key)).toEqual(["change:L1:flow-a"]);
    expect(inChanged[0]!.anchors.map((a) => a.id)).toEqual(["step-a1"]);

    const inUnchanged = buildVisibleSheets({ layers, depth: 1, scopeId: "flow-c", visibility: changesOn, layout });
    expect(inUnchanged).toEqual([]);
  });

  it("folds L2 rule anchors onto the open step's card", () => {
    const sheets = buildVisibleSheets({
      layers: [layer("change", 2, "step-a1", { "decision-1": [item("d", "added")] })],
      depth: 2,
      scopeId: "step-a1",
      visibility: changesOn,
      layout
    });

    expect(sheets[0]!.anchors).toHaveLength(1);
    expect(sheets[0]!.anchors[0]!.id).toBe("step-a1");
    expect(sheets[0]!.bounds).toEqual(box(28, 288, 304, 184));
  });

  it("stacks active kinds in a fixed order and drops switched-off or peeked-away sheets", () => {
    const layers = [
      layer("improvements", 0, "system", { "flow-c": [item("i", "hotspot")] }),
      layer("change", 0, "system", { "flow-a": [item("a", "modified")] }),
      layer("planned", 0, "system", { "flow-b": [item("p", "planned")] })
    ];
    const allOn = { change: true, planned: true, improvements: true };

    const stacked = buildVisibleSheets({
      layers,
      depth: 0,
      scopeId: "system",
      visibility: { visibleById: allOn, peekingBase: false },
      layout
    });
    expect(stacked.map((s) => [s.kind, s.tint])).toEqual([
      ["change", "cyan"],
      ["planned", "amber"],
      ["improvements", "violet"]
    ]);

    const peeking = buildVisibleSheets({
      layers,
      depth: 0,
      scopeId: "system",
      visibility: { visibleById: allOn, peekingBase: true },
      layout
    });
    expect(peeking.map((s) => s.kind)).toEqual(["planned", "improvements"]);

    const allOff = buildVisibleSheets({
      layers,
      depth: 0,
      scopeId: "system",
      visibility: { visibleById: {}, peekingBase: false },
      layout
    });
    expect(allOff).toEqual([]);
  });
});
