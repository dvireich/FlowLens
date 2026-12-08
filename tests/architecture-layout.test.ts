import { describe, expect, it } from "vitest";
import {
  archCallSelectionId,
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
import { buildCallIndex, entrySources, journeyPath, startLayers, stepCallsNext, type EntrySource } from "../src/ui/flowEntry.js";
import { buildMapMenu, type MapMenuContext } from "../src/ui/mapContextMenu.js";
import { createTranslator } from "../src/i18n/index.js";
import type { ArchEdge, ArchNode, ArchitectureLayerNode, ArchitectureModel, FlowScenario, MoleCodeSnapshot } from "../src/ui/types.js";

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
      const columns = new Set(result.layers.map((l) => l.bounds.x));
      const rows = new Set(result.layers.map((l) => l.bounds.y));
      expect(Math.min(columns.size, rows.size), `${screen.width}: not a single line`).toBeGreaterThan(1);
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

  it("routes calls that skip ranks or run backwards along the gaps, never through a card", () => {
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
      // Two layers that call each other share one arrow with a head at each end.
      expect(result.calls).toHaveLength(11);
      const ab = result.calls.find((c) => [c.fromId, c.toId].sort().join() === "a,b")!;
      expect(ab.both).toBe(true);
      expect([ab.why, ab.whyBack].sort()).toEqual(["a needs b", "b needs a"]);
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
    expect(chips).toHaveLength(5);
    expect(chips.at(-1)).toMatchObject({ flowId: null, hiddenCount: 16 });
    const all = computeArchitectureLayout({
      layers: busy,
      focusPath: ["ui"],
      allFlowsLayerIds: new Set(["ui"])
    });
    expect(all.flowChips.filter((c) => c.flowId !== null)).toHaveLength(20);
  });
});

describe("where each level starts", () => {
  const journey = (id: string, triggerKind: FlowScenario["triggerKind"], rank = 1) =>
    ({ id, rank, title: id, triggerKind, steps: [] }) as unknown as FlowScenario;
  const scenarioById = new Map(
    [journey("checkout", "http_route", 1), journey("nightly", "scheduled_job", 2)].map((s) => [s.id, s])
  );
  // The store calls back into the engine: a cycle the flow order has to break.
  const level = [
    layer("store", ["engine"], { flows: ["checkout", "nightly"], flowSteps: { checkout: [3], nightly: [1] } }),
    layer("engine", ["store"], { flows: ["checkout"], flowSteps: { checkout: [2] } }),
    layer("api", ["engine"], { flows: ["checkout"], flowSteps: { checkout: [0] } }),
    layer("jobs", ["store"], { flows: ["nightly"], flowSteps: { nightly: [0] } })
  ];
  const screen = { width: 1488, height: 772 };
  const center = (r: ArchitectureLayoutResult, id: string) => {
    const b = r.layers.find((l) => l.id === id)?.bounds ?? r.sources.find((s) => s.id === id)!.bounds;
    return b.x + b.width / 2;
  };

  it("draws each way in as a chip at the leading edge, with an arrow into the layer it enters", () => {
    const result = computeArchitectureLayout({ layers: level, focusPath: [], screen, scenarioById });
    expect(result.sources.map((s) => [s.source.kind, s.source.targets])).toEqual([
      ["http_route", ["api"]],
      ["scheduled_job", ["jobs"]]
    ]);
    expect(result.entryLinks.map((l) => `${l.sourceId}=>${l.toId}`).sort()).toEqual([
      "source:http_route=>api",
      "source:scheduled_job=>jobs"
    ]);
    expect(result.layers.filter((l) => l.entry).map((l) => l.id).sort()).toEqual(["api", "jobs"]);
    // Flow order runs from the leading edge: the ways in, the layers they enter, then what those call.
    expect(center(result, "source:http_route")).toBeLessThan(center(result, "api"));
    expect(center(result, "api")).toBeLessThan(center(result, "engine"));
    expect(center(result, "api")).toBeLessThan(center(result, "store"));
    // A two-way call is one arrow, and nothing loops back across the map.
    expect(result.calls.filter((c) => c.both)).toHaveLength(1);
    expectNoOverlaps([...result.layers, ...result.sources]);
    expectCallsClearOfCards(result);
    for (const link of result.entryLinks) {
      for (const card of result.layers.filter((l) => l.id !== link.toId)) {
        for (let i = 0; i < link.points.length - 1; i += 1) {
          expect(segmentHitsBox(link.points[i]!, link.points[i + 1]!, card.bounds), `${link.id} crosses ${card.id}`).toBe(false);
        }
      }
    }
  });

  it("draws a call back against the flow only when it closes a real cycle, and keeps a proposed direction apart", () => {
    // The timer enters the store, which the api (entered by a request) also calls: no cycle, so no back arrow.
    const acyclic = [
      layer("store", [], { flowSteps: { nightly: [0] } }),
      layer("api", ["store"], { flowSteps: { checkout: [0] } })
    ];
    const result = computeArchitectureLayout({ layers: acyclic, focusPath: [], screen, scenarioById });
    expect(result.calls.map((c) => [c.fromId, c.toId, c.back])).toEqual([["api", "store", false]]);
    const cyclic = computeArchitectureLayout({ layers: level, focusPath: [], screen, scenarioById });
    expect(cyclic.calls.filter((c) => c.back || c.both).length).toBeGreaterThan(0);
    const apart = computeArchitectureLayout({
      layers: level,
      focusPath: [],
      screen,
      scenarioById,
      separateCalls: new Set(["store->engine"])
    });
    expect(apart.calls.filter((c) => [c.fromId, c.toId].sort().join() === "engine,store")).toHaveLength(2);
    expectCallsClearOfCards(apart);
  });

  it("still says where a level starts when nothing in the code does: from outside, into the layers nothing calls", () => {
    const quiet = [layer("ui", ["api"]), layer("api", ["store"]), layer("store"), layer("tools", ["store"])];
    const result = computeArchitectureLayout({ layers: quiet, focusPath: [], screen, scenarioById: new Map() });
    expect(result.sources.map((s) => [s.source.kind, s.source.targets])).toEqual([["outside", ["ui", "tools"]]]);
    // A start guessed from the calls is drawn as such, and tags no layer as where it starts.
    expect(result.entryLinks.every((l) => l.quiet)).toBe(true);
    expect(result.layers.filter((l) => l.entry)).toEqual([]);
    // A call a proposal adds never moves the guessed start.
    const drafted = computeArchitectureLayout({
      layers: quiet.map((l) => (l.id === "store" ? { ...l, calls: [{ toLayerId: "ui", why: "", weight: 1 }] } : l)),
      focusPath: [],
      screen,
      scenarioById: new Map(),
      draftCalls: new Set(["store->ui"]),
      separateCalls: new Set(["store->ui"])
    });
    expect(drafted.sources[0]!.source.targets).toEqual(["ui", "tools"]);
    // Nor does a card the draft adds: it is never where the level is guessed to start.
    const withDraftCard = computeArchitectureLayout({
      layers: [...quiet, layer("new", ["ui"])],
      focusPath: [],
      screen,
      scenarioById: new Map(),
      draftLayers: new Set(["new"])
    });
    expect(withDraftCard.sources[0]!.source.targets).toEqual(["ui", "tools"]);
    expectCallsClearOfCards(result);
  });

  it("keeps the layers a level starts in at its leading edge, even when layers no way in reaches call them", () => {
    // "admin" is reached by nothing; it calls the api, where requests come in.
    const withStray = [...level, layer("admin", ["api"])];
    const result = computeArchitectureLayout({ layers: withStray, focusPath: [], screen, scenarioById });
    const x = (id: string) => center(result, id);
    expect(x("api")).toBeLessThan(x("engine"));
    expect(x("admin")).toBeGreaterThan(x("api"));
    expect(result.calls.find((c) => c.fromId === "admin")!.back).toBe(false);
    // Every arrow starts at its caller and ends at its callee, whichever way it is routed.
    const touches = (p: { x: number; y: number }, id: string) => {
      const b = result.layers.find((l) => l.id === id)!.bounds;
      return p.x >= b.x - 1 && p.x <= b.x + b.width + 1 && p.y >= b.y - 1 && p.y <= b.y + b.height + 1;
    };
    for (const c of result.calls) {
      expect(touches(c.points[0]!, c.fromId), `${c.id} starts at ${c.fromId}`).toBe(true);
      expect(touches(c.points[c.points.length - 1]!, c.toId), `${c.id} ends at ${c.toId}`).toBe(true);
    }
  });

  it("counts every detected way in, even one another journey also reaches, and folds the extra ways into one chip", () => {
    const busy = new Map(
      [
        { id: "a", rank: 1, triggerKind: "http_route", calledFrom: ["ui-flow"] },
        { id: "b", rank: 2, triggerKind: "cli_command" },
        { id: "c", rank: 3, triggerKind: "scheduled_job" },
        { id: "d", rank: 4, triggerKind: "event_consumer" },
        { id: "e", rank: 5, triggerKind: "orchestrator" },
        { id: "g", rank: 6, triggerKind: "mcp_tool", inferred: true }
      ].map((s) => [s.id, s as unknown as FlowScenario])
    );
    const layers = [
      layer("api", [], { flowSteps: { a: [0], b: [0] } }),
      layer("jobs", [], { flowSteps: { c: [0], d: [0], g: [0] } }),
      layer("store", [], { flowSteps: { e: [0] } })
    ];
    const sources = entrySources(layers, busy, true);
    // On a tie, the ways people start things come first.
    expect(sources.map((s) => s.kind)).toEqual(["http_route", "cli_command", "more"]);
    expect(sources[2]!.members!.map((m) => m.kind)).toEqual(["event_consumer", "scheduled_job", "orchestrator"]);
    // Every layer a way in enters keeps its arrow (the app start too, on a layer nothing else starts);
    // a guessed (inferred) journey adds none.
    expect(new Set(sources.flatMap((s) => s.targets))).toEqual(new Set(["api", "jobs", "store"]));
    expect(entrySources([layer("x", [], { flowSteps: { e: [0] } })], busy, false).map((s) => s.kind)).toEqual(["outside"]);
  });

  it("never moves a card for a call the draft adds, and routes that call around the cards", () => {
    const drafted = level.map((l) => (l.id === "jobs" ? { ...l, calls: [...l.calls, { toLayerId: "api", why: "", weight: 1 }] } : l));
    for (const rtl of [false, true]) {
      const before = computeArchitectureLayout({ layers: level, focusPath: [], screen, scenarioById, rtl });
      const after = computeArchitectureLayout({
        layers: drafted,
        focusPath: [],
        screen,
        scenarioById,
        rtl,
        draftCalls: new Set(["jobs->api"]),
        separateCalls: new Set(["jobs->api"])
      });
      const boxes = (r: ArchitectureLayoutResult) => [...r.layers, ...r.sources].map((x) => [x.id, x.bounds]);
      expect(boxes(after)).toEqual(boxes(before));
      expect(after.calls.find((c) => c.fromId === "jobs" && c.toId === "api")).toBeTruthy();
      expectCallsClearOfCards(after);
    }
  });

  it("never moves a card when a proposal removes one direction of a two-way call", () => {
    // Found by a random search: splitting a <-> d for the proposal used to swap b and d in their rank.
    const weighted = (id: string, calls: Array<[string, number]>, extra: Partial<ArchitectureLayerNode> = {}) => ({
      ...layer(id, [], extra),
      calls: calls.map(([toLayerId, weight]) => ({ toLayerId, why: "", weight }))
    });
    const twoWay = [
      weighted("a", [["c", 2], ["d", 5], ["e", 5]], { flowSteps: { checkout: [0] } }),
      weighted("b", [["a", 4]]),
      weighted("c", []),
      weighted("d", [["a", 2]]),
      weighted("e", [["a", 4], ["b", 4], ["d", 2]])
    ];
    for (const rtl of [false, true]) {
      const before = computeArchitectureLayout({ layers: twoWay, focusPath: [], screen, scenarioById, rtl });
      // One direction, or both of them, marked by the proposal.
      for (const marked of [["a->d"], ["d->a"], ["a->d", "d->a"]]) {
        const after = computeArchitectureLayout({
          layers: twoWay,
          focusPath: [],
          screen,
          scenarioById,
          rtl,
          separateCalls: new Set(marked)
        });
        const boxes = (r: ArchitectureLayoutResult) => [...r.layers, ...r.sources].map((x) => [x.id, x.bounds]);
        expect(boxes(after), marked.join()).toEqual(boxes(before));
        expect(after.calls.filter((c) => [c.fromId, c.toId].sort().join() === "a,d")).toHaveLength(2);
        expectCallsClearOfCards(after);
      }
    }
  });

  it("reads a cycle from the layer the way in calls into", () => {
    const loop = [
      layer("b", ["c"]),
      layer("c", ["a"]),
      layer("entry", ["a"], { flowSteps: { checkout: [0] } }),
      layer("a", ["b"])
    ];
    const result = computeArchitectureLayout({ layers: loop, focusPath: [], screen, scenarioById });
    const order = ["entry", "a", "b", "c"].map((id) => center(result, id));
    const ranked = (r: ArchitectureLayoutResult, id: string) => r.layers.find((l) => l.id === id)!.bounds;
    // Each later than the one before it, along the flow (across, or down when the level stacks).
    for (let i = 1; i < order.length; i += 1) {
      const prev = ranked(result, ["entry", "a", "b", "c"][i - 1]!);
      const next = ranked(result, ["entry", "a", "b", "c"][i]!);
      expect(next.x > prev.x || next.y > prev.y, `${i}`).toBe(true);
    }
    expect(result.calls.find((c) => c.fromId === "c" && c.toId === "a")!.back).toBe(true);
    // A layer nothing reaches that calls into the cycle never decides where it is entered.
    const withStray = computeArchitectureLayout({ layers: [...loop, layer("u", ["b"])], focusPath: [], screen, scenarioById });
    expect(withStray.calls.find((c) => c.fromId === "c" && c.toId === "a")!.back).toBe(true);
    expect(withStray.calls.find((c) => c.fromId === "a" && c.toId === "b")!.back).toBe(false);
  });

  it("tags where a journey starts, the busiest outside call when nothing starts there, and never every card", () => {
    const src = (kind: EntrySource["kind"], targets: string[], targetWeights: number[]): EntrySource => ({
      id: `source:${kind}:${targets.join()}`,
      kind,
      targets,
      targetWeights,
      weight: targetWeights.reduce((a, b) => a + b, 0)
    });
    expect([...startLayers([src("http_route", ["api"], [2]), src("caller", ["store"], [9])], 3)]).toEqual(["api"]);
    // Only outside callers: the busiest layer, and a second close behind it.
    expect([...startLayers([src("caller", ["a", "b", "c"], [10, 6, 2]), src("caller", ["d"], [1])], 5)]).toEqual(["a", "b"]);
    expect([...startLayers([src("caller", ["a", "b"], [10, 3])], 4)]).toEqual(["a"]);
    // Every card of the level would be tagged: none is, and the ways in speak for themselves.
    expect(startLayers([src("http_route", ["a"], [1]), src("cli_command", ["b"], [1])], 2).size).toBe(0);
    expect(startLayers([src("caller", ["a", "b"], [5, 5])], 2).size).toBe(0);
    // A single card is where its level starts.
    expect([...startLayers([src("caller", ["a"], [1])], 1)]).toEqual(["a"]);
    // On a laid-out level, links into untagged cards are drawn quiet.
    const callersOnly = [
      layer("a", [], { enteredFrom: [{ fromLayerId: "out", weight: 10 }] }),
      layer("b", [], { enteredFrom: [{ fromLayerId: "out", weight: 1 }] }),
      layer("c", [], { enteredFrom: [{ fromLayerId: "out2", weight: 1 }] })
    ];
    const laid = computeArchitectureLayout({ layers: callersOnly, focusPath: [], screen, scenarioById: new Map() });
    expect(laid.layers.filter((l) => l.entry).map((l) => l.id)).toEqual(["a"]);
    expect(laid.entryLinks.filter((l) => !l.quiet).map((l) => l.toId)).toEqual(["a"]);
    // A card the draft adds never changes which real cards are tagged.
    const bothStart = [layer("api", [], { flowSteps: { checkout: [0] } }), layer("jobs", [], { flowSteps: { nightly: [0] } })];
    const tagged = (layers: ArchitectureLayerNode[], draftLayers?: Set<string>) =>
      computeArchitectureLayout({ layers, focusPath: [], screen, scenarioById, draftLayers })
        .layers.filter((l) => l.entry)
        .map((l) => l.id);
    expect(tagged(bothStart)).toEqual([]);
    expect(tagged([...bothStart, layer("new", ["api"])], new Set(["new"]))).toEqual([]);
  });

  it("drops the app start only when a route, command, timer or screen starts the same code", () => {
    const scenarios = new Map(
      [
        { id: "web", rank: 1, triggerKind: "http_route", entrypointId: "n:server", steps: [] },
        { id: "boot", rank: 2, triggerKind: "orchestrator", entrypointId: "n:server", steps: [] },
        { id: "worker", rank: 3, triggerKind: "orchestrator", entrypointId: "n:worker", steps: [] }
      ].map((s) => [s.id, s as unknown as FlowScenario])
    );
    const host = [layer("host", [], { flowSteps: { web: [0], boot: [0], worker: [0] } }), layer("other")];
    const kinds = entrySources(host, scenarios, true).map((s) => [s.kind, s.weight]);
    // The worker's start is its own evidence, in the same layer as the route: it stays.
    expect(kinds).toEqual([
      ["http_route", 1],
      ["orchestrator", 1]
    ]);
  });

  it("keeps a layer a way in reaches through a cycle ahead of the layers nothing reaches", () => {
    // api -> engine -> store -> engine (a cycle); "stray" is reached by nothing.
    const layers = [
      layer("stray", ["store"]),
      layer("store", ["engine"]),
      layer("engine", ["store"]),
      layer("api", ["engine"], { flowSteps: { checkout: [0] } })
    ];
    const result = computeArchitectureLayout({ layers, focusPath: [], screen, scenarioById });
    const x = (id: string) => center(result, id);
    expect(x("store")).toBeLessThan(x("stray"));
    expect(x("engine")).toBeLessThan(x("stray"));
  });

  it("starts at the right edge for right-to-left readers", () => {
    const rtl = computeArchitectureLayout({ layers: level, focusPath: [], screen, scenarioById, rtl: true });
    expect(center(rtl, "source:http_route")).toBeGreaterThan(center(rtl, "api"));
    expect(center(rtl, "api")).toBeGreaterThan(center(rtl, "engine"));
    expectNoOverlaps([...rtl.layers, ...rtl.sources]);
    expectCallsClearOfCards(rtl);
  });

  it("connects a call from outside a level to the sub-layer it enters, and lists journeys that start there first", () => {
    const parent = {
      ...layer("api"),
      childCount: 2,
      modules: [],
      flows: ["nightly", "checkout"],
      flowSteps: { checkout: [0], nightly: [4] },
      children: [
        layer("routes", ["handlers"], { depth: 1, parentId: "api", flowSteps: { checkout: [0] }, enteredFrom: [] }),
        layer("handlers", [], { depth: 1, parentId: "api", enteredFrom: [{ fromLayerId: "ui", weight: 3 }] })
      ]
    };
    const result = computeArchitectureLayout({
      layers: [layer("ui", ["api"]), parent],
      focusPath: ["api"],
      screen,
      scenarioById
    });
    const inner = result.sources.filter((s) => s.parentId === "api").map((s) => s.source);
    expect(inner).toEqual([
      expect.objectContaining({ kind: "http_route", targets: ["routes"] }),
      expect.objectContaining({ kind: "caller", callerId: "ui", targets: ["handlers"] })
    ]);
    const api = result.layers.find((l) => l.id === "api")!.bounds;
    for (const s of result.sources.filter((x) => x.parentId === "api")) {
      expect(s.bounds.x).toBeGreaterThanOrEqual(api.x);
      expect(s.bounds.x + s.bounds.width).toBeLessThanOrEqual(api.x + api.width);
    }
    expect(result.flowChips.filter((c) => c.layerId === "api").map((c) => c.flowId)).toEqual(["checkout", "nightly"]);
  });
});

describe("a journey's path through a level", () => {
  it("numbers every visit in order, a layer it comes back to included", () => {
    const level = [
      layer("store", [], { flowSteps: { checkout: [4] } }),
      layer("api", [], { flowSteps: { checkout: [0, 1, 3] } }),
      layer("engine", [], { flowSteps: { checkout: [2] } })
    ];
    // Steps 0 and 1 run in the api (one visit), step 2 in the engine, back to the api, then the store.
    const path = journeyPath("checkout", level, () => true);
    expect(path.visits).toEqual(["api", "engine", "api", "store"]);
    expect([...path.handoffs].sort()).toEqual(["api->engine", "api->store", "engine->api"]);
  });

  it("takes a hand-off from a current call between the two steps' own code, method to method", () => {
    // Ids as the parser writes them: `<node id>#<method name>`.
    const step = (order: number, nodeId: string, method: string) => ({ order, nodeId, methodId: `${nodeId}#${method}` });
    const scenario = {
      id: "f",
      steps: [
        step(0, "src/api.ts::Api", "handle"),
        step(1, "src/engine.ts::Engine", "run"),
        step(2, "src/store.ts::Store", "save"),
        step(3, "src/cache.ts::Cache", "put")
      ]
    } as unknown as FlowScenario;
    // One edge per pair of parts, as the analyzer keeps them; what each method calls is on the method.
    const edge = (source: string, target: string, diffStatus = "unchanged") =>
      ({ id: `${source}->${target}`, source, target, kind: "calls", diffStatus }) as ArchEdge;
    const node = (id: string, methods: Record<string, string[]>) =>
      ({
        id,
        name: id.split("::")[1],
        methods: Object.entries(methods).map(([name, callsInternal]) => ({ id: `${id}#${name}`, name, callsInternal }))
      }) as unknown as ArchNode;
    const callsNext = stepCallsNext(
      scenario,
      buildCallIndex([
        edge("src/api.ts::Api", "src/engine.ts::Engine"),
        edge("src/engine.ts::Engine", "src/store.ts::Store"),
        // A call the change removes is no longer there.
        edge("src/store.ts::Store", "src/cache.ts::Cache", "removed")
      ],
      [
        node("src/api.ts::Api", { handle: ["Engine.run"] }),
        // Another method of the engine calls the store: not this step's call.
        node("src/engine.ts::Engine", { run: [], cleanup: ["Store.save"] }),
        node("src/store.ts::Store", { save: ["Cache.put"] }),
        node("src/cache.ts::Cache", { put: [] })
      ])
    );
    expect([callsNext(0), callsNext(1), callsNext(2)]).toEqual([true, false, false]);
  });

  it("claims a hand-off only where one step's code really calls the next", () => {
    // The api calls the engine (step 0 -> 1) and, separately, the store (step 2 follows step 1 only in the story).
    const level = [
      layer("api", [], { flowSteps: { f: [0] } }),
      layer("engine", [], { flowSteps: { f: [1] } }),
      layer("store", [], { flowSteps: { f: [2] } })
    ];
    const path = journeyPath("f", level, (k) => k === 0);
    expect(path.visits).toEqual(["api", "engine", "store"]);
    expect([...path.handoffs]).toEqual(["api->engine"]);
  });

  it("does not count leaving the level and coming back as a hand-off between two of its layers", () => {
    // Step 1 runs outside this level.
    const level = [layer("api", [], { flowSteps: { f: [0] } }), layer("store", [], { flowSteps: { f: [2] } })];
    const path = journeyPath("f", level);
    expect(path.visits).toEqual(["api", "store"]);
    expect(path.handoffs.size).toBe(0);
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

describe("context card for one arrow that stands for two calls", () => {
  it("names the call meant, scopes it to its caller, and offers the other one", () => {
    const snapshot = {
      nodes: [],
      improvements: [],
      scenarios: [],
      architecture: { source: "deterministic", signature: "s", layers: [layer("web", ["api"]), layer("api", ["web"]), layer("db")] }
    } as unknown as MoleCodeSnapshot;
    const card = (fromId: string, toId: string) =>
      resolveContextCard(snapshot, { kind: "edge", id: archCallSelectionId(fromId, toId), label: `${fromId} → ${toId}` }, [])!;
    const back = card("api", "web");
    expect(back.scope).toMatchObject({ targetId: "api" });
    expect(back.directions!.map((d) => [d.fromId, d.toId, d.active, d.why])).toEqual([
      ["api", "web", true, "api needs web"],
      ["web", "api", false, "web needs api"]
    ]);
    const oneWay = {
      ...snapshot,
      architecture: { source: "deterministic", signature: "s", layers: [layer("web", ["api"]), layer("api")] }
    } as unknown as MoleCodeSnapshot;
    expect(resolveContextCard(oneWay, { kind: "edge", id: archCallSelectionId("web", "api") }, [])!.directions).toBeUndefined();
  });
});

describe("The menu of one arrow that stands for two calls", () => {
  it("asks about each call on its own, from its own caller", () => {
    const byId = new Map([
      ["web", { name: "Web" }],
      ["api", { name: "Api" }]
    ]);
    const ctx = {
      t: createTranslator("en"),
      index: { byId, parentOf: new Map() },
      systemName: "Shop",
      focusId: null,
      overlays: {},
      canViewCode: () => false
    } as unknown as MapMenuContext;
    const asks = (both: boolean) =>
      buildMapMenu({ kind: "call", fromId: "web", toId: "api", both }, ctx)
        .groups.flatMap((g) => g.items)
        .filter((i) => i.id.startsWith("ask"))
        .map((i) => `${i.id}: ${i.label}`);
    expect(asks(true)).toEqual(["ask: Ask how Web calls Api", "ask:back: Ask how Api calls Web"]);
    expect(asks(false)).toEqual(["ask: Ask about this call"]);
  });
});
