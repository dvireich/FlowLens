import { describe, expect, it } from "vitest";
import {
  mergeLayerDetails,
  indexArchitecture,
  layerPathIds
} from "../src/ui/architecture.js";
import {
  computeArchitectureLayout,
  MAX_FIT_ZOOM,
  segmentHitsBox,
  type ArchitectureLayoutResult
} from "../src/ui/architectureLayout.js";
import { resolveContextCard } from "../src/ui/contextCard.js";
import type { ArchitectureLayerNode, ArchitectureModel, MoleCodeSnapshot } from "../src/ui/types.js";

function layer(
  id: string,
  calls: string[] = [],
  extra: Partial<ArchitectureLayerNode> = {}
): ArchitectureLayerNode {
  return {
    id,
    name: id,
    purpose: `${id} purpose`,
    depth: 0,
    children: [],
    childCount: 0,
    modules: [`src/${id}/a.ts`, `src/${id}/b.ts`],
    moduleCount: 2,
    flows: [],
    calls: calls.map((to) => ({ toLayerId: to, why: `${id} needs ${to}`, weight: 2 })),
    ...extra
  };
}

function expectNoOverlaps(boxes: Array<{ id: string; bounds: { x: number; y: number; width: number; height: number } }>) {
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]!.bounds;
      const b = boxes[j]!.bounds;
      const overlap =
        a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
      expect(overlap, `${boxes[i]!.id} overlaps ${boxes[j]!.id}`).toBe(false);
    }
  }
}

function expectCallsClearOfCards(result: ArchitectureLayoutResult) {
  for (const call of result.calls) {
    const siblings = result.layers.filter((l) => l.parentId === call.parentId);
    for (const card of siblings) {
      if (card.id === call.fromId || card.id === call.toId) continue;
      for (let i = 0; i < call.points.length - 1; i += 1) {
        expect(
          segmentHitsBox(call.points[i]!, call.points[i + 1]!, card.bounds),
          `${call.id} crosses ${card.id}`
        ).toBe(false);
      }
    }
  }
}

describe("architecture layout", () => {
  const top = [
    layer("ui", ["api"]),
    layer("api", ["engine", "store"]),
    layer("engine", ["store"]),
    layer("store"),
    layer("tools", ["store"])
  ];

  it("draws one card per top-level layer and one edge per call, callers above callees", () => {
    const result = computeArchitectureLayout({ layers: top, focusPath: [] });
    expect(result.layers).toHaveLength(top.length);
    expect(result.calls.map((c) => `${c.fromId}->${c.toId}`).sort()).toEqual(
      ["api->engine", "api->store", "engine->store", "tools->store", "ui->api"].sort()
    );
    const y = (id: string) => result.layers.find((l) => l.id === id)!.bounds.y;
    expect(y("ui")).toBeLessThan(y("api"));
    expect(y("api")).toBeLessThan(y("engine"));
    expect(y("engine")).toBeLessThan(y("store"));
    expectNoOverlaps(result.layers);
    expectCallsClearOfCards(result);
  });

  it("routes an edge that skips rows around the cards in between", () => {
    const result = computeArchitectureLayout({ layers: top, focusPath: [] });
    const skip = result.calls.find((c) => c.fromId === "api" && c.toId === "store")!;
    expect(skip.points.length).toBeGreaterThan(2);
    expectCallsClearOfCards(result);
  });

  it("lays out cycles without crossing cards and keeps the arrow pointing at the callee", () => {
    const cyclic = [layer("a", ["b"]), layer("b", ["c"]), layer("c", ["a"]), layer("d", ["a"])];
    const result = computeArchitectureLayout({ layers: cyclic, focusPath: [] });
    expect(result.calls).toHaveLength(4);
    const ca = result.calls.find((c) => c.fromId === "c" && c.toId === "a")!;
    const a = result.layers.find((l) => l.id === "a")!.bounds;
    const end = ca.points[ca.points.length - 1]!;
    expect(end.x).toBeGreaterThanOrEqual(a.x);
    expect(end.x).toBeLessThanOrEqual(a.x + a.width);
    expectNoOverlaps(result.layers);
    expectCallsClearOfCards(result);
  });

  it("caps cards per row", () => {
    const flat = Array.from({ length: 7 }, (_, i) => layer(`l${i}`));
    const result = computeArchitectureLayout({ layers: flat, focusPath: [], maxPerRow: 3 });
    const rows = new Set(result.layers.map((l) => l.bounds.y));
    expect(rows.size).toBe(3);
    expectNoOverlaps(result.layers);
  });

  it("opens the layers on the dive path in place with their sub-layers, calls and flows inside", () => {
    const withKids = top.map((l) =>
      l.id === "api"
        ? {
            ...l,
            childCount: 3,
            modules: [],
            flows: ["f1", "f2"],
            children: [
              layer("routes", ["handlers"], { depth: 1, parentId: "api" }),
              layer("handlers", ["mappers"], { depth: 1, parentId: "api" }),
              layer("mappers", [], { depth: 1, parentId: "api" })
            ]
          }
        : l
    );
    const result = computeArchitectureLayout({ layers: withKids, focusPath: ["api"] });
    const api = result.layers.find((l) => l.id === "api")!;
    expect(api.open).toBe(true);
    expect(api.isFocus).toBe(true);
    expect(result.focusBounds).toEqual(api.bounds);
    const kids = result.layers.filter((l) => l.parentId === "api");
    expect(kids.map((k) => k.id).sort()).toEqual(["handlers", "mappers", "routes"]);
    for (const k of kids) {
      expect(k.bounds.x).toBeGreaterThanOrEqual(api.bounds.x);
      expect(k.bounds.x + k.bounds.width).toBeLessThanOrEqual(api.bounds.x + api.bounds.width);
      expect(k.bounds.y + k.bounds.height).toBeLessThanOrEqual(api.bounds.y + api.bounds.height);
    }
    expect(result.calls.filter((c) => c.parentId === "api")).toHaveLength(2);
    expect(result.flowChips.filter((c) => c.layerId === "api").map((c) => c.flowId)).toEqual([
      "f1",
      "f2"
    ]);
    expectNoOverlaps(result.layers.filter((l) => l.parentId === null));
    expectNoOverlaps(kids);
    expectCallsClearOfCards(result);
  });

  it("uses the screen's width for a long chain so the big picture stays legible, with calls clear of cards", () => {
    const chain = ["a", "b", "c", "d", "e"].map((id, i, all) =>
      layer(id, i < all.length - 1 ? [all[i + 1]!] : [])
    );
    for (const screen of [
      { width: 1488, height: 772 },
      { width: 788, height: 748 }
    ]) {
      const result = computeArchitectureLayout({ layers: chain, focusPath: [], screen });
      const rows = new Set(result.layers.map((l) => l.bounds.y));
      expect(rows.size, `${screen.width}: not a single column`).toBeLessThan(chain.length);
      const fit = Math.min(
        MAX_FIT_ZOOM,
        screen.width / result.focusBounds.width,
        screen.height / result.focusBounds.height
      );
      // Card titles are 16px and purposes 12.5px in world units.
      expect(16 * fit, `${screen.width}: title px`).toBeGreaterThanOrEqual(14);
      expect(12.5 * fit, `${screen.width}: purpose px`).toBeGreaterThanOrEqual(12);
      expectNoOverlaps(result.layers);
      expectCallsClearOfCards(result);
    }
  });

  it("routes calls that skip rows or run backwards along gaps and corridors, never through a card", () => {
    const tangled = [
      layer("a", ["b", "e", "c"]),
      layer("b", ["c", "a"]),
      layer("c", ["d", "f"]),
      layer("d", ["e", "a"]),
      layer("e", ["f", "b"]),
      layer("f", ["a"])
    ];
    for (const screen of [
      { width: 1488, height: 772 },
      { width: 788, height: 748 },
      { width: 2400, height: 500 }
    ]) {
      const result = computeArchitectureLayout({ layers: tangled, focusPath: [], screen });
      expect(result.calls).toHaveLength(12);
      expectNoOverlaps(result.layers);
      expectCallsClearOfCards(result);
    }
  });

  it("keeps a group's shape when one of its layers opens, and lays sub-layers out for the screen", () => {
    const chain = ["a", "b", "c", "d"].map((id, i, all) =>
      layer(id, i < all.length - 1 ? [all[i + 1]!] : [], { depth: 1, parentId: "p" })
    );
    const parent = { ...layer("p"), childCount: 4, modules: [], children: chain };
    const screen = { width: 1488, height: 772 };
    const wide = computeArchitectureLayout({ layers: [parent], focusPath: ["p"], screen });
    const kids = wide.layers.filter((l) => l.parentId === "p");
    expect(new Set(kids.map((k) => k.bounds.y)).size).toBeLessThan(4);
    expectNoOverlaps(kids);
    expectCallsClearOfCards(wide);

    const top = ["x", "y", "z", "w", "v"].map((id, i, all) =>
      layer(id, i < all.length - 1 ? [all[i + 1]!] : [])
    );
    const before = computeArchitectureLayout({ layers: top, focusPath: [], screen });
    const opened = computeArchitectureLayout({ layers: top, focusPath: ["z"], screen });
    const order = (r: typeof before) =>
      [...r.layers.filter((l) => l.parentId === null)]
        .sort((a, b) => a.bounds.y - b.bounds.y || a.bounds.x - b.bounds.x)
        .map((l) => l.id);
    expect(order(opened)).toEqual(order(before));
    expectNoOverlaps(opened.layers.filter((l) => l.parentId === null));
    expectCallsClearOfCards(opened);
  });

  it("shows a leaf's modules when you dive into it, and a placeholder while sub-layers load", () => {
    const leaf = computeArchitectureLayout({ layers: top, focusPath: ["store"] });
    expect(leaf.modules.map((m) => m.path)).toEqual(["src/store/a.ts", "src/store/b.ts"]);
    const pending = computeArchitectureLayout({
      layers: top.map((l) => (l.id === "engine" ? { ...l, childCount: 2, modules: [] } : l)),
      focusPath: ["engine"]
    });
    expect(pending.placeholders.map((p) => p.layerId)).toEqual(["engine"]);
  });

  it("folds long flow lists behind a show-all chip", () => {
    const flows = Array.from({ length: 20 }, (_, i) => `f${i}`);
    const busy = top.map((l) => (l.id === "ui" ? { ...l, flows } : l));
    const folded = computeArchitectureLayout({ layers: busy, focusPath: ["ui"] });
    const chips = folded.flowChips.filter((c) => c.layerId === "ui");
    expect(chips.at(-1)).toMatchObject({ flowId: null, hiddenCount: 9 });
    const all = computeArchitectureLayout({
      layers: busy,
      focusPath: ["ui"],
      allFlowsLayerIds: new Set(["ui"])
    });
    expect(all.flowChips.filter((c) => c.flowId !== null)).toHaveLength(20);
  });
});

describe("architecture tree", () => {
  it("fills lazily loaded levels and resolves the path to a layer", () => {
    const model: ArchitectureModel = {
      source: "deterministic",
      signature: "s",
      layers: [
        layer("api", [], {
          childCount: 1,
          modules: [],
          children: [layer("routes", [], { depth: 1, parentId: "api", childCount: 1, modules: [] })]
        }),
        layer("store")
      ]
    };
    const merged = mergeLayerDetails(model, {
      routes: {
        layer: null,
        children: [layer("get", [], { depth: 2, parentId: "routes" })],
        calls: [],
        flows: [],
        modules: [],
        overlays: []
      }
    });
    const index = indexArchitecture(merged.layers);
    expect(layerPathIds(index, "get")).toEqual(["api", "routes", "get"]);
    expect(merged.layers[1]).toBe(model.layers[1]);
    expect(mergeLayerDetails(model, {})).toBe(model);
  });
});

describe("context card for a layer", () => {
  it("names the layer, its purpose and the calls in and out, and dives instead of flows", () => {
    const api = layer("api", ["store"], { purpose: "Serves requests. Validates input." });
    const ui = layer("ui", ["api"]);
    const store = layer("store");
    const snapshot = {
      nodes: [{ id: "n1", kind: "class", filePath: "src/api/a.ts" }],
      improvements: [],
      scenarios: [],
      architecture: { source: "deterministic", signature: "s", layers: [ui, api, store] }
    } as unknown as MoleCodeSnapshot;
    const model = resolveContextCard(snapshot, { kind: "layer", id: "api" }, [])!;
    expect(model.title).toBe("api");
    expect(model.sentence).toBe("Serves requests.");
    expect(model.calls!.out).toEqual([{ layerId: "store", name: "store", why: "api needs store" }]);
    expect(model.calls!.in).toEqual([{ layerId: "ui", name: "ui", why: "ui needs api" }]);
    expect(model.canDive).toBe(true);
    expect(model.canViewCode).toBe(true);
    expect(model.scope).toMatchObject({ targetId: "api", label: "api" });
  });
});
