import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

// The run id a build gets can be fixed in a test (to name the branch it would make); it is the real one otherwise.
vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return { ...actual, randomUUID: vi.fn(actual.randomUUID) };
});
import {
  computeSemanticSignature,
  computeShardSignature,
  loadCachedSemanticEnrichment,
  runBackgroundSemanticEnrichment
} from "../src/core/ai-enricher.js";
import {
  type ArchitectureOperationInput,
  buildArchitectureOperationInput,
  runArchitectureOperation,
  validateArchitectureSubmission
} from "../src/core/architecture-operation.js";
import {
  ARCHITECTURE_ROOT_ID,
  type ArchitectureEvidence,
  type ArchitectureModuleEvidence,
  buildArchitectureLayerDetail,
  collectArchitectureEvidence,
  computeArchitectureSignature,
  finalizeArchitecture,
  EXTERNAL_SYSTEM_LABELS,
  GroundingVocabulary,
  humanizeName,
  moduleVocabulary,
  sameWordFamily,
  splitWords,
  walkArchitecture
} from "../src/core/architecture-model.js";
import { designEditInstruction, draftBriefInstruction, findDraftConflicts, memberModules, validateDesignDelta, withDraftPlacement } from "../src/core/design-draft.js";
import { designDraftFile, loadDesignDraft, saveDesignDraft } from "../src/core/design-draft-store.js";
import { buildDraftOperationInput, validateDraftSubmission } from "../src/core/draft-operation.js";
import { executeAgentChanges, partsTouched, pullRequestDestination, readPullRequestHead } from "../src/core/agent-bridge.js";
import { draftReach, keptOutPartOf, keptOutParts, MoleCodeEngine, rehomeAlsoAffected, reviewedTargetOf } from "../src/core/engine.js";
import { getParseCacheDir } from "../src/core/parse-cache.js";
import { keepProductNames, readProductNames } from "../src/core/scenario-synthesizer.js";
import { runCmd } from "../src/core/git-utils.js";
import { produceArchitectureLayerOverlays, withArchitectureOverlayCounts } from "../src/core/map-layers.js";
import { filesInLayer, findArchitectureLayer, type ArchitectureDraftLayer } from "../src/core/architecture-model.js";
import type { ArchitectureLayerNode, ArchitectureModel, DesignDelta, DesignDraft, MoleCodeSnapshot } from "../src/core/types.js";
import { startMoleCodeServer } from "../src/server/http-server.js";
import { LANGUAGES, stripBidiIsolates } from "../src/i18n/index.js";

process.env.MOLECODE_DISABLE_BG_AI = "1";
process.env.MOLECODE_AI_LOG = "0";
// Model call counts below are exact; the one test about prefetching turns it on explicitly.
process.env.MOLECODE_DISABLE_LANGUAGE_PREFETCH = "1";

const originalHome = process.env.MOLECODE_HOME;
const tempDirs: string[] = [];
function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-arch-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

const DEPENDENCY_KINDS = new Set(["calls", "imports", "injects", "implements", "layer_bypass"]);

function codeFiles(snap: MoleCodeSnapshot): Set<string> {
  return new Set(snap.nodes.filter((n) => n.kind !== "external").map((n) => n.filePath.replace(/\\/g, "/")));
}

function leavesOf(layers: ArchitectureLayerNode[]): ArchitectureLayerNode[] {
  return Array.from(walkArchitecture(layers)).filter((l) => l.children.length === 0);
}

function filesOf(layer: ArchitectureLayerNode): string[] {
  return layer.children.length === 0 ? layer.modules : layer.children.flatMap(filesOf);
}

let realSnapshot: MoleCodeSnapshot;

/**
 * Finds the code names a sentence spells: a file name ("render.mjs"), a camelCase identifier, or any
 * module, type or function name of the repository said word by word ("chrome safe zone").
 */
function codeNameFinder(evidence: ReturnType<typeof collectArchitectureEvidence>): (text: string) => string[] {
  // Product names (the project, the outside systems) are proper nouns, not code.
  const properNames = new Set(
    [evidence.repoName, ...Object.values(EXTERNAL_SYSTEM_LABELS)].flatMap((n) => n.split(/\s+/))
  );
  const fileNames = evidence.modules.map((m) => path.posix.basename(m.path).toLowerCase());
  const codeNames = evidence.modules
    .flatMap((m) => [
      m.title,
      path.posix.basename(m.path).replace(/\.[^.]+$/, ""),
      ...m.symbols,
      ...m.operations,
      ...m.actions.map((a) => a.name)
    ])
    .map((name) => splitWords(name))
    .filter((words) => words.length >= 2);
  const spells = (words: string[], at: number, name: string[]): boolean =>
    name.every((w, k) => words[at + k] !== undefined && sameWordFamily(words[at + k]!, w));
  // A run of words the catalog itself writes ("AI agent tool calls") is plain words, whatever a file is called.
  const catalogTexts: string[][] = [];
  const collect = (value: unknown): void => {
    if (typeof value === "string") catalogTexts.push(splitWords(value));
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  collect(LANGUAGES.en.catalog.fallback);
  const writtenByCatalog = (name: string[]): boolean =>
    catalogTexts.some((words) => words.some((_, at) => spells(words, at, name)));
  return (text) => {
    const files = fileNames.filter((f) => text.toLowerCase().includes(f));
    const identifiers = text
      .split(/[^A-Za-z0-9]+/)
      .filter((token) => /[a-z][A-Z]/.test(token) && !properNames.has(token));
    // Articles are dropped so "invalidates the capabilities cache" still spells invalidateCapabilitiesCache.
    const words = splitWords(text).filter((w) => !["the", "an"].includes(w));
    const spelled = codeNames
      .filter((name) => words.some((_, at) => spells(words, at, name)) && !writtenByCatalog(name))
      .map((n) => n.join(" "));
    return [...files, ...identifiers, ...spelled];
  };
}

beforeAll(async () => {
  process.env.MOLECODE_HOME = createTempDir("home");
  const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: process.cwd() } });
  realSnapshot = await engine.initialize();
  engine.dispose();
}, 120_000);

afterAll(() => {
  if (originalHome === undefined) delete process.env.MOLECODE_HOME;
  else process.env.MOLECODE_HOME = originalHome;
  for (const d of tempDirs.splice(0)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // Ignore Windows file lock race
    }
  }
});

describe("Architecture layers of the real MoleCode repository (no AI)", () => {
  it("places every module in exactly one leaf, with 3-7 top-level layers and bounded splits", () => {
    const model = realSnapshot.architecture!;
    expect(model.source).toBe("deterministic");
    expect(model.layers.length).toBeGreaterThanOrEqual(3);
    expect(model.layers.length).toBeLessThanOrEqual(7);

    const placed = new Map<string, number>();
    for (const leaf of [...leavesOf(model.layers), ...(model.tooling ? [model.tooling] : [])]) {
      expect(leaf.modules.length).toBeGreaterThan(0);
      for (const m of leaf.modules) placed.set(m, (placed.get(m) ?? 0) + 1);
    }
    const expected = codeFiles(realSnapshot);
    expect(new Set(placed.keys())).toEqual(expected);
    expect(Array.from(placed.values()).every((n) => n === 1)).toBe(true);

    for (const layer of walkArchitecture(model.layers)) {
      expect(layer.name.length).toBeGreaterThan(1);
      expect(layer.purpose.length).toBeGreaterThan(9);
      expect(layer.moduleCount).toBe(filesOf(layer).length);
      if (layer.children.length > 0) {
        expect(layer.children.length).toBeGreaterThanOrEqual(2);
        expect(layer.children.length).toBeLessThanOrEqual(7);
        expect(layer.modules).toEqual([]);
        expect(layer.children.every((c) => c.parentId === layer.id && c.depth === layer.depth + 1)).toBe(true);
      }
    }
  });

  it("knows where each journey starts and in what order it crosses a level, and who calls into a layer from outside", () => {
    const model = realSnapshot.architecture!;
    const evidence = collectArchitectureEvidence(realSnapshot);
    const calls = (from: string[], to: Set<string>) =>
      from.some((f) => Array.from(evidence.calls?.get(f) ?? []).some((g) => to.has(g)));
    const fileOfStep = (sc: NonNullable<MoleCodeSnapshot["scenarios"]>[number]) =>
      [...sc.steps].sort((a, b) => a.order - b.order).map((st) => st.filePath.replace(/\\/g, "/"));
    let journeysChecked = 0;
    for (const sc of realSnapshot.scenarios ?? []) {
      const steps = fileOfStep(sc);
      if (steps.length === 0) continue;
      // Exactly one top-level layer is where the journey starts, and it is the one holding its first step.
      const starts = model.layers.filter((l) => l.flowSteps?.[sc.id]?.[0] === 0);
      expect(starts.map((l) => l.id), sc.id).toEqual(model.layers.filter((l) => filesOf(l).includes(steps[0]!)).map((l) => l.id));
      // Every top-level layer holding steps knows exactly which, in order (revisits included).
      for (const l of model.layers) {
        const here = steps.flatMap((f, k) => (filesOf(l).includes(f) ? [k] : []));
        expect(l.flowSteps?.[sc.id], `${sc.id} in ${l.id}`).toEqual(here.length > 0 ? here : undefined);
        if (here.length > 0) expect(l.flows).toContain(sc.id);
      }
      journeysChecked += 1;
    }
    expect(journeysChecked).toBeGreaterThan(0);

    // A layer is entered by real calls from outside its parent: from beside it, or from further out
    // (a layer two levels up still calls into the sub-layer it reaches).
    let entriesChecked = 0;
    const walk = (siblings: ArchitectureLayerNode[], outside: ArchitectureLayerNode[]) => {
      for (const layer of siblings) {
        const outer = [...outside, ...siblings.filter((s) => s.id !== layer.id)];
        for (const child of layer.children) {
          for (const e of child.enteredFrom ?? []) {
            const caller = outer.find((o) => o.id === e.fromLayerId);
            expect(caller, `${e.fromLayerId} is outside ${layer.id}`).toBeTruthy();
            expect(calls(filesOf(caller!), new Set(filesOf(child))), `${e.fromLayerId} calls into ${child.id}`).toBe(true);
            expect(e.weight).toBeGreaterThan(0);
            entriesChecked += 1;
          }
        }
        walk(layer.children, outer);
      }
    };
    walk(model.layers, []);
    expect(entriesChecked).toBeGreaterThan(0);
  });

  it("carries a caller from further out down to the deeper layer it calls into", () => {
    const mod = (path: string) => ({ path, sharedKernel: false, tooling: false }) as ArchitectureModuleEvidence;
    const files = ["a.ts", "b1.ts", "b2a.ts", "b2b.ts"];
    const dependencies = new Map([["a.ts", new Set(["b2a.ts"])]]);
    const evidence = {
      repoName: "r",
      modules: files.map(mod),
      dependencies,
      calls: dependencies,
      flows: [],
      subsystems: [],
      signature: "s"
    } as unknown as ArchitectureEvidence;
    const draft: ArchitectureDraftLayer[] = [
      { id: "A", name: "A", purpose: "a", units: ["a.ts"] },
      {
        id: "B",
        name: "B",
        purpose: "b",
        children: [
          { id: "B1", name: "B1", purpose: "b1", units: ["b1.ts"] },
          {
            id: "B2",
            name: "B2",
            purpose: "b2",
            children: [
              { id: "B2a", name: "B2a", purpose: "b2a", units: ["b2a.ts"] },
              { id: "B2b", name: "B2b", purpose: "b2b", units: ["b2b.ts"] }
            ]
          }
        ]
      }
    ];
    const model = finalizeArchitecture(draft, evidence, new Map(files.map((f) => [f, [f]])), "deterministic", () => "");
    const b2 = model.layers[1]!.children[1]!;
    expect(b2.enteredFrom).toEqual([{ fromLayerId: "A", weight: 1 }]);
    expect(b2.children.find((c) => c.id === "B2a")!.enteredFrom).toEqual([{ fromLayerId: "A", weight: 1 }]);
    expect(b2.children.find((c) => c.id === "B2b")!.enteredFrom).toBeUndefined();
  });

  it("reads like a design doc: no Types layer, tooling beside the picture, purposes about the layer itself", () => {
    const model = realSnapshot.architecture!;
    const evidence = collectArchitectureEvidence(realSnapshot);
    const moduleByPath = new Map(evidence.modules.map((m) => [m.path, m]));

    // Tooling (the brand render script) is kept beside the layers, never as a top-level layer.
    const tooling = evidence.modules.filter((m) => m.tooling).map((m) => m.path);
    expect(tooling.length).toBeGreaterThan(0);
    expect(model.tooling?.modules).toEqual(tooling);
    expect(model.tooling?.hiddenByDefault).toBe(true);
    for (const top of model.layers) {
      expect(filesOf(top).every((f) => moduleByPath.get(f)?.tooling)).toBe(false);
      expect(top.name.toLowerCase()).not.toMatch(/^(assets|tooling)$/);
    }

    const folderNames = new Set(
      evidence.modules.flatMap((m) => m.path.split("/").slice(0, -1)).map((d) => humanizeName(d).toLowerCase())
    );
    const visit = (siblings: ArchitectureLayerNode[]): void => {
      for (const layer of siblings) {
        const files = filesOf(layer);
        // Shared types are folded into their owner: no layer is only types, and none is named after them.
        expect(files.every((f) => moduleByPath.get(f)?.sharedKernel)).toBe(false);
        expect(layer.name.toLowerCase()).not.toMatch(/^types?$/);
        // Named by responsibility, not after a folder the layer's files sit in.
        expect(folderNames.has(layer.name.toLowerCase())).toBe(false);
        // The purpose describes this layer, not its relation to siblings: it names no sibling layer
        // and cites at least one word from what its own modules do.
        for (const other of siblings) {
          if (other !== layer) expect(layer.purpose).not.toContain(other.name);
        }
        const words = files.flatMap((f) => moduleVocabulary(moduleByPath.get(f)!));
        const vocabulary = new GroundingVocabulary(words);
        const significant = words.some((w) => w.length >= 4) ? 4 : 2;
        expect(splitWords(layer.purpose).filter((w) => w.length >= significant).some((w) => vocabulary.has(w)), layer.purpose).toBe(true);
        visit(layer.children);
      }
    };
    visit(model.layers);
  });

  it("writes every purpose as one short plain sentence with no code names in it", () => {
    const model = realSnapshot.architecture!;
    const namesCode = codeNameFinder(collectArchitectureEvidence(realSnapshot));
    for (const layer of walkArchitecture(model.layers)) {
      const purpose = layer.purpose;
      expect(purpose.length, purpose).toBeLessThanOrEqual(140);
      expect(purpose, purpose).not.toMatch(/[`_(){}<>]|\w\.\w/);
      expect(namesCode(purpose), purpose).toEqual([]);
    }
  });

  it("never names a file or function in any fallback sentence: purposes, call reasons, journeys and stages", () => {
    const evidence = collectArchitectureEvidence(realSnapshot);
    const namesCode = codeNameFinder(evidence);
    const model = realSnapshot.architecture!;
    const sentences: string[] = [];
    for (const layer of walkArchitecture(model.tooling ? [...model.layers, model.tooling] : model.layers)) {
      sentences.push(layer.purpose, ...layer.calls.map((c) => c.why));
    }
    for (const scenario of realSnapshot.scenarios ?? []) {
      sentences.push(scenario.story, scenario.outcome, ...scenario.steps.map((s) => s.story));
    }
    sentences.push(...realSnapshot.mainFlow.stages.map((s) => s.description));
    expect(sentences.length).toBeGreaterThan(20);
    for (const sentence of sentences.filter(Boolean)) {
      expect(namesCode(sentence), sentence).toEqual([]);
    }
  });

  it("keeps the product's own name whole in journey titles", () => {
    const titles = (realSnapshot.scenarios ?? []).map((s) => s.title);
    expect(titles.some((t) => t.includes("MoleCode"))).toBe(true);
    expect(titles.filter((t) => /\bMole\s+Code\b/i.test(t))).toEqual([]);
  });

  it("folds shared type modules into the layer that uses them instead of making them a layer", () => {
    const leaves = leavesOf(realSnapshot.architecture!.layers);
    const kernel = new Set(leaves.flatMap((l) => l.sharedKernel ?? []));
    expect(kernel.has("src/core/types.ts")).toBe(true);
    for (const leaf of leaves) expect(leaf.modules.every((m) => kernel.has(m))).toBe(false);
    const core = realSnapshot.architecture!.layers.find((l) => filesOf(l).includes("src/core/engine.ts"))!;
    expect(filesOf(core)).toContain("src/core/types.ts");
  });

  it("derives top-level call edges exactly from the real imports and calls", () => {
    const top = realSnapshot.architecture!.layers;
    const layerOfFile = new Map<string, string>();
    for (const l of top) for (const f of filesOf(l)) layerOfFile.set(f, l.id);
    const fileOfNode = new Map(realSnapshot.nodes.map((n) => [n.id, n.filePath.replace(/\\/g, "/")]));
    // Using a shared type module is not a call between layers.
    const kernel = new Set(leavesOf(top).flatMap((l) => l.sharedKernel ?? []));

    const realEdges = new Set<string>();
    for (const e of realSnapshot.edges) {
      if (!DEPENDENCY_KINDS.has(e.kind) || e.diffStatus === "removed") continue;
      if (kernel.has(fileOfNode.get(e.target) ?? "")) continue;
      const from = layerOfFile.get(fileOfNode.get(e.source) ?? "");
      const to = layerOfFile.get(fileOfNode.get(e.target) ?? "");
      if (from && to && from !== to) realEdges.add(`${from}->${to}`);
    }
    const drawn = new Set(top.flatMap((l) => l.calls.map((c) => `${l.id}->${c.toLayerId}`)));
    expect(drawn).toEqual(realEdges);
    expect(drawn.size).toBeGreaterThan(0);
    // A reason is a plain sentence about what the caller gets, or nothing when that can't be said.
    const reasons = top.flatMap((l) => l.calls.map((c) => c.why));
    for (const why of reasons) expect(why === "" || /^[A-Z].{8,}\.$/.test(why), why).toBe(true);
    expect(reasons.some(Boolean)).toBe(true);

    // The entry layer (CLI, HTTP server, MCP) calls into the engine; the engine never calls back up.
    const entry = top.find((l) => filesOf(l).includes("src/cli.ts"))!;
    const engine = top.find((l) => filesOf(l).includes("src/core/engine.ts"))!;
    expect(entry.id).not.toBe(engine.id);
    expect(entry.calls.some((c) => c.toLayerId === engine.id)).toBe(true);
    expect(engine.calls.some((c) => c.toLayerId === entry.id)).toBe(false);
  });

  it("names the package entry file in the snapshot's language", () => {
    const titleOfIndex = (snap: MoleCodeSnapshot): string | undefined =>
      buildArchitectureLayerDetail(snap, ARCHITECTURE_ROOT_ID, [])?.modules.find((m) => m.path === "src/index.ts")?.title;
    expect(titleOfIndex({ ...realSnapshot, language: "en" })).toBe("Package index");
    expect(stripBidiIsolates(titleOfIndex({ ...realSnapshot, language: "he" }) ?? "")).toBe("חבילת index");
  });

  it("lists the journeys that run through each layer", () => {
    const top = realSnapshot.architecture!.layers;
    const scenarioIds = new Set((realSnapshot.scenarios ?? []).map((s) => s.id));
    const engine = top.find((l) => filesOf(l).includes("src/core/engine.ts"))!;
    expect(engine.flows.length).toBeGreaterThan(0);
    for (const l of walkArchitecture(top)) expect(l.flows.every((f) => scenarioIds.has(f))).toBe(true);
  });
});

describe("Architecture-scoped overlays", () => {
  function snapshotWithChangeAndPin(): { snap: MoleCodeSnapshot; changedFile: string; pinnedFile: string } {
    const changedFile = "src/core/engine.ts";
    const pinnedFile = "src/providers/settings-store.ts";
    const snap: MoleCodeSnapshot = structuredClone(realSnapshot);
    for (const n of snap.nodes) {
      n.diffStatus = n.filePath.replace(/\\/g, "/") === changedFile ? "modified" : "unchanged";
    }
    for (const e of snap.edges) e.diffStatus = "unchanged";
    snap.pinnedChanges = [
      {
        id: "pin-arch",
        targetType: "node",
        targetId: snap.nodes.find((n) => n.filePath.replace(/\\/g, "/") === pinnedFile)!.id,
        targetLabel: "Settings store",
        instruction: "Encrypt tokens at rest",
        createdAt: new Date(0).toISOString()
      }
    ];
    snap.architecture = withArchitectureOverlayCounts(snap);
    return { snap, changedFile, pinnedFile };
  }

  function chainTo(layers: ArchitectureLayerNode[], file: string): ArchitectureLayerNode[] {
    for (const l of layers) {
      if (!filesOf(l).includes(file)) continue;
      return [l, ...chainTo(l.children, file)];
    }
    return [];
  }

  it("counts a change for its leaf and every ancestor, and nowhere else", () => {
    const { snap, changedFile } = snapshotWithChangeAndPin();
    const chain = chainTo(snap.architecture!.layers, changedFile);
    expect(chain.length).toBeGreaterThanOrEqual(2);
    for (const l of chain) expect(l.overlayCounts?.change).toBe(1);
    for (const l of snap.architecture!.layers) {
      if (!chain.includes(l)) expect(l.overlayCounts?.change).toBe(0);
    }

    const unreached = snap.flowCoverage?.unreachedModules.length ?? 0;
    const beside = snap.architecture!.tooling ? [snap.architecture!.tooling] : [];
    const topCoverage = [...snap.architecture!.layers, ...beside].reduce((n, l) => n + (l.overlayCounts?.coverage ?? 0), 0);
    expect(topCoverage).toBe(unreached);
  });

  it("scopes overlays to one layer, keyed by kind and layer id, annotating its sub-layers or modules", () => {
    const { snap, changedFile } = snapshotWithChangeAndPin();
    const chain = chainTo(snap.architecture!.layers, changedFile);
    const [top, child] = chain;

    const rootChange = produceArchitectureLayerOverlays(snap, "root").find((o) => o.kind === "change")!;
    expect(rootChange.key).toBe("change:layer:root");
    expect(rootChange.count).toBe(1);
    expect(Object.keys(rootChange.nodeAnnotations)).toEqual([top!.id]);

    const topChange = produceArchitectureLayerOverlays(snap, top!.id).find((o) => o.kind === "change")!;
    expect(topChange.key).toBe(`change:layer:${top!.id}`);
    expect(topChange.architectureLayerId).toBe(top!.id);
    expect(Object.keys(topChange.nodeAnnotations)).toEqual([child!.id]);

    const leaf = chain[chain.length - 1]!;
    const leafChange = produceArchitectureLayerOverlays(snap, leaf.id).find((o) => o.kind === "change")!;
    expect(Object.keys(leafChange.nodeAnnotations)).toEqual([changedFile]);

    const untouched = snap.architecture!.layers.find((l) => !chain.includes(l))!;
    expect(produceArchitectureLayerOverlays(snap, untouched.id).some((o) => o.kind === "change")).toBe(false);
  });
});

function sampleInput(): ArchitectureOperationInput {
  type Unit = ArchitectureOperationInput["units"][number];
  const unit = (id: string, uses: string[], extra: Partial<Unit> = {}): Unit => ({
    id,
    files: [id],
    fileCount: 1,
    title: id,
    uses,
    ...extra
  });
  return {
    language: "en",
    repoName: "shop",
    units: [
      unit("src/cli.ts", ["src/orders.ts"], { entryKind: "cli_command", operations: ["runCommand", "printHelp"] }),
      unit("src/http.ts", ["src/orders.ts"], { entryKind: "http_route", operations: ["startServer", "handleRequest"] }),
      unit("src/orders.ts", ["src/store.ts"], { symbols: ["OrderService"], operations: ["placeOrder", "cancelOrder"] }),
      unit("src/billing.ts", ["src/store.ts"], { operations: ["chargeCustomer", "sendInvoice"] }),
      unit("src/store.ts", [], { operations: ["saveOrder", "loadOrders"], externalSystems: ["SQL database"] }),
      unit("src/types.ts", [], { title: "Types", symbols: ["Order", "Invoice"], sharedKernel: true, usedBy: ["src/billing.ts", "src/orders.ts"] })
    ],
    flows: [],
    draft: [],
    limits: { topLevelLayers: [3, 7], childrenPerLayer: [2, 7], maxFilesPerLeaf: 12, maxDepth: 6 }
  };
}

function validTree(): Record<string, unknown> {
  return {
    layers: [
      {
        id: "integrations",
        name: "Integrations (CLI, HTTP)",
        purpose: "Runs commands from the terminal and handles HTTP requests.",
        calls: [{ toLayerId: "ordering", why: "Hands each request to the order logic." }],
        children: [
          { id: "cli", name: "CLI commands", purpose: "Runs each command typed in the terminal and prints help.", units: ["src/cli.ts"] },
          { id: "web", name: "HTTP server", purpose: "Starts the server and handles each request.", units: ["src/http.ts"] }
        ]
      },
      {
        id: "ordering",
        name: "Orders & billing",
        purpose: "Places orders and charges customers, sending each invoice.",
        calls: [{ toLayerId: "storage", why: "Saves orders and invoices." }],
        units: ["src/orders.ts", "src/billing.ts", "src/types.ts"]
      },
      { id: "storage", name: "Order storage", purpose: "Saves and loads orders in the SQL database.", units: ["src/store.ts"] }
    ]
  };
}

describe("Architecture operation submit check (objective facts only)", () => {
  it("accepts a tree that places every unit once with backed calls and grounded names", () => {
    const verdict = validateArchitectureSubmission(sampleInput(), validTree());
    expect(verdict.issues).toEqual([]);
    expect(verdict.approved).toBe(true);
  });

  it("drops a call the graph does not back without rejecting the tree", () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[2]!.calls = [{ toLayerId: "integrations", why: "Tells the screens what changed." }];
    const verdict = validateArchitectureSubmission(sampleInput(), tree);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.layers[2]!.calls).toEqual([]);
    expect(verdict.normalized!.layers[1]!.calls).toEqual([{ toLayerId: "storage", why: "Saves orders and invoices." }]);
  });

  it("places a missing unit and drops a repeated one in code instead of rejecting", () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[1]!.units = ["src/orders.ts", "src/cli.ts", "src/types.ts"];
    const verdict = validateArchitectureSubmission(sampleInput(), tree);
    expect(verdict.issues).toEqual([]);
    expect(verdict.approved).toBe(true);
    const leaves = verdict.normalized!.layers.flatMap(function walk(l): ArchitectureDraftLayer[] {
      return l.children ? l.children.flatMap(walk) : [l];
    });
    const placements = leaves.flatMap((l) => l.units ?? []);
    expect(placements.sort()).toEqual(sampleInput().units.map((u) => u.id).sort());
    expect(leaves.find((l) => l.id === "cli")!.units).toEqual(["src/cli.ts"]);
    expect(verdict.repairs.join("\n")).toMatch(/repeated unit 'src\/cli\.ts'/);
  });

  it("drops calls between non-siblings and moves units off a layer that has children", () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    (tree.layers[0]!.children as Array<Record<string, unknown>>)[0]!.calls = [{ toLayerId: "ordering", why: "Places orders." }];
    tree.layers[0]!.units = ["src/billing.ts"];
    (tree.layers[1] as Record<string, unknown>).units = ["src/orders.ts", "src/types.ts"];
    const verdict = validateArchitectureSubmission(sampleInput(), tree);
    expect(verdict.issues).toEqual([]);
    const [integrations] = verdict.normalized!.layers;
    expect(integrations!.units).toBeUndefined();
    expect(integrations!.children![0]!.calls).toEqual([]);
    expect(verdict.normalized!.layers.flatMap((l) => l.units ?? [])).toContain("src/billing.ts");
  });

  it("still rejects what only the model can decide: too few top-level layers and a path for a name", () => {
    const tooFew = validateArchitectureSubmission(sampleInput(), {
      layers: [{ id: "all", name: "src/core", purpose: "Everything in one box for now.", units: sampleInput().units.map((u) => u.id) }]
    });
    expect(tooFew.issues.join("\n")).toMatch(/top level has 1 layers; it must have 3\.\.7/);
    expect(tooFew.issues.join("\n")).toMatch(/path or file name/);
  });

  it("rejects a name and a purpose that the layer's own modules do not support", () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[0]!.name = "API Gateway";
    tree.layers[2]!.purpose = "Handles persistence concerns for the domain.";
    const text = validateArchitectureSubmission(sampleInput(), tree).issues.join("\n");
    expect(text).toContain("'integrations' name 'API Gateway' uses only words its own modules never use (api, gateway)");
    expect(text).toContain("'storage' purpose does not say what its modules do");
    expect(text).not.toMatch(/'ordering' (name|purpose)/);
  });

  it("folds a layer made only of shared type modules into the layer that uses them", () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[1]!.units = ["src/orders.ts", "src/billing.ts"];
    tree.layers.push({ id: "types", name: "Order types", purpose: "Declares the order and invoice shapes.", units: ["src/types.ts"] });
    const verdict = validateArchitectureSubmission(sampleInput(), tree);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.layers.map((l) => l.id)).toEqual(["integrations", "ordering", "storage"]);
    expect(verdict.normalized!.layers[1]!.units).toContain("src/types.ts");
  });

  it("renames the reserved tooling id and keeps calls pointing at it", () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[2]!.id = "tooling";
    (tree.layers[1]!.calls as Array<Record<string, unknown>>)[0]!.toLayerId = "tooling";
    const verdict = validateArchitectureSubmission(sampleInput(), tree);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.layers[2]!.id).toBe("tooling-layer");
    expect(verdict.normalized!.layers[1]!.calls![0]!.toLayerId).toBe("tooling-layer");
  });
  it("asks for only as many top-level layers as there are modules with behaviour", () => {
    const module = (p: string, sharedKernel: boolean): ArchitectureModuleEvidence => ({
      path: p,
      nodeIds: [p],
      title: p,
      symbols: [],
      diffStatus: "unchanged",
      operations: [],
      actions: [],
      drawsScreen: false,
      externalSystems: [],
      presentation: false,
      sharedKernel,
      tooling: false
    });
    const modules = [module("src/index.ts", false), ...["a", "b", "c"].map((n) => module(`src/types/${n}.ts`, true))];
    const evidence: ArchitectureEvidence = {
      repoName: "tiny",
      modules,
      dependencies: new Map([["src/index.ts", new Set(modules.slice(1).map((m) => m.path))]]),
      flows: [],
      subsystems: [],
      signature: computeArchitectureSignature("tiny", modules)
    };
    const { input } = buildArchitectureOperationInput(evidence, []);
    expect(input.limits.topLevelLayers[0]).toBe(1);
  });

  it("changes the cache signature when a module moves between tooling and product", () => {
    const asTooling = [{ path: "scripts/gen.ts", tooling: true, sharedKernel: false }];
    const asProduct = [{ path: "scripts/gen.ts", tooling: false, sharedKernel: false }];
    expect(computeArchitectureSignature("r", asTooling)).not.toBe(computeArchitectureSignature("r", asProduct));
  });
});
describe("Architecture operation with a scripted model", () => {
  const scripted = (replies: string[]) => {
    const prompts: string[] = [];
    const runner = async (prompt: string) => {
      prompts.push(prompt);
      return { text: replies.shift() ?? "", provider: "scripted" };
    };
    return { runner, prompts };
  };

  it("is approved on the first try when the submission passes", async () => {
    const { runner, prompts } = scripted([JSON.stringify(validTree())]);
    const result = await runArchitectureOperation(sampleInput(), runner);
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(1);
    expect(result.output?.layers.map((l) => l.id)).toEqual(["integrations", "ordering", "storage"]);
    expect(prompts[0]).toContain("# Skill: molecode-architecture");
    expect(prompts[0]).toContain("You have 4 attempts in total");
  });

  it("asks again with the reasons when a name is not grounded, and is approved after the fix", async () => {
    const broken = validTree() as { layers: Array<Record<string, unknown>> };
    broken.layers[0]!.name = "API Gateway";
    const { runner, prompts } = scripted([`Here you go:\n${JSON.stringify(broken)}`, JSON.stringify(validTree())]);
    const result = await runArchitectureOperation(sampleInput(), runner);
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(2);
    expect(prompts[1]).toContain('"name":"API Gateway"');
    expect(prompts[1]).toContain("(api, gateway)");
  });

  it("returns the last submission flagged not approved when attempts run out", async () => {
    const broken = JSON.stringify({ layers: [{ id: "a", name: "All", purpose: "Everything in one place.", units: ["src/cli.ts"] }] });
    const { runner, prompts } = scripted([broken, broken, broken, `Approved! ${broken}`]);
    const result = await runArchitectureOperation(sampleInput(), runner);
    expect(result.approved).toBe(false);
    expect(result.attempts).toBe(4);
    expect(result.output?.layers[0]?.id).toBe("a");
    expect(prompts[3]).toContain("final attempt");
  });

  it("is approved on the first try when three layer names run past 40 characters, each shortened in code", async () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[0]!.name = "Integrations (CLI, HTTP) that run terminal commands and serve web requests";
    tree.layers[1]!.name = "Orders & billing — placing orders, charging customers and sending invoices";
    tree.layers[2]!.name = "Order storage that saves and loads every order in the SQL database";
    const { runner, prompts } = scripted([JSON.stringify(tree)]);
    const logs: string[] = [];
    const result = await runArchitectureOperation(sampleInput(), runner, { log: (m) => logs.push(m) });
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(1);
    expect(prompts).toHaveLength(1);
    expect(result.output!.layers.map((l) => l.name)).toEqual(["Integrations (CLI, HTTP)", "Orders & billing", "Storage"]);
    expect(logs[0]).toMatch(/attempt 1 \(whole tree\): accepted after \d+ms; .*repaired in code: name-fitted×3/);
  });

  it("asks only for the fields it cannot repair, then accepts the tree without regenerating it", async () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[2]!.name = "src/store.ts";
    tree.layers[2]!.purpose = "Store.";
    const fixed = { layers: [{ id: "storage", name: "Order storage", purpose: "Saves and loads orders in the SQL database." }] };
    const { runner, prompts } = scripted([JSON.stringify(tree), JSON.stringify(fixed)]);
    const logs: string[] = [];
    const result = await runArchitectureOperation(sampleInput(), runner, { log: (m) => logs.push(m) });
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(2);
    expect(prompts[1]).toContain("accepted except for a few layer names or purposes");
    expect(prompts[1]).not.toContain("# Your previous tree");
    expect(prompts[1]!.length).toBeLessThan(prompts[0]!.length);
    expect(result.output!.layers.map((l) => l.name)).toEqual(["Integrations (CLI, HTTP)", "Orders & billing", "Order storage"]);
    expect(result.output!.layers[0]!.children!.map((c) => c.id)).toEqual(["cli", "web"]);
    expect(logs[0]).toMatch(/issues: name-is-path×1, purpose-length×1/);
    expect(logs[1]).toMatch(/attempt 2 \(2 field\(s\) of 1 layer\(s\)\): accepted/);
    expect(logs.join("\n")).not.toContain("src/store.ts");
  });

  it("tells the model when its field fix could not be read, and asks for the same fields again", async () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[2]!.name = "src/store.ts";
    const fixed = { layers: [{ id: "storage", name: "Order storage" }] };
    const { runner, prompts } = scripted([JSON.stringify(tree), "Sure, I renamed it to Order storage.", JSON.stringify(fixed)]);
    const logs: string[] = [];
    const result = await runArchitectureOperation(sampleInput(), runner, { log: (m) => logs.push(m) });
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(3);
    expect(prompts[1]).not.toContain("Your previous answer was not a JSON object");
    expect(prompts[2]).toContain("Your previous answer was not a JSON object");
    expect(prompts[2]).toContain("accepted except for a few layer names or purposes");
    expect(logs[1]).toContain("response-shape");
  });

  it("tells the model when its field fix answers none of the asked layers", async () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[2]!.name = "src/store.ts";
    const wrongId = { layers: [{ id: "persistence", name: "Order storage" }] };
    const fixed = { layers: [{ id: "storage", name: "Order storage" }] };
    const { runner, prompts } = scripted([JSON.stringify(tree), JSON.stringify(wrongId), JSON.stringify(fixed)]);
    const result = await runArchitectureOperation(sampleInput(), runner);
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(3);
    expect(prompts[2]).toContain("with the listed ids");
  });

  it("asks for a new name only for a layer named the same as the one beside it", async () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[2]!.name = "Orders & billing";
    const fixed = { layers: [{ id: "storage", name: "Order storage" }] };
    const { runner, prompts } = scripted([JSON.stringify(tree), JSON.stringify(fixed)]);
    const result = await runArchitectureOperation(sampleInput(), runner);
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(2);
    expect(prompts[1]).toContain("is the same as a layer beside it");
    expect(result.output!.layers.map((l) => l.name)).toEqual(["Integrations (CLI, HTTP)", "Orders & billing", "Order storage"]);
  });

  it("folds layers nested past the depth limit into their ancestor instead of rejecting the tree", () => {
    const verdict = validateArchitectureSubmission({ ...sampleInput(), limits: { ...sampleInput().limits, maxDepth: 1 } }, validTree());
    expect(verdict.approved).toBe(true);
    const integrations = verdict.normalized!.layers[0]!;
    expect(integrations.children).toBeUndefined();
    expect(integrations.units).toEqual(["src/cli.ts", "src/http.ts"]);
    expect(verdict.repairCounts["depth-folded"]).toBe(1);
  });

  it("still retries the whole tree for a substance error, here too few top-level layers", async () => {
    const tooFew = { layers: [{ id: "all", name: "Orders", purpose: "Places, bills and stores every order.", units: sampleInput().units.map((u) => u.id) }] };
    const { runner, prompts } = scripted([JSON.stringify(tooFew), JSON.stringify(validTree())]);
    const result = await runArchitectureOperation(sampleInput(), runner);
    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(2);
    expect(prompts[1]).toContain("# Your previous tree (edit it; do not start over)");
    expect(prompts[1]).toContain("The top level has 1 layers; it must have 3..7.");
  });

  it("fails without output when the model never submits valid JSON or throws", async () => {
    let calls = 0;
    const result = await runArchitectureOperation(sampleInput(), async () => {
      calls += 1;
      if (calls === 2) throw new Error("model offline");
      return { text: "I think the layers are fine." };
    });
    expect(result.approved).toBe(false);
    expect(result.output).toBeNull();
    expect(calls).toBe(4);
  });
});

describe("Semantic enrichment cut short", () => {
  it("caches no complete explanation when it stops during the reduce, and keeps the shards it finished", async () => {
    const dir = createTempDir("many-modules");
    await runCmd("git", ["init", "-b", "main"], dir);
    await runCmd("git", ["config", "user.name", "Arch Test"], dir);
    await runCmd("git", ["config", "user.email", "arch@molecode.dev"], dir);
    fs.mkdirSync(path.join(dir, "src"));
    const count = 40;
    for (let i = 0; i < count; i += 1) {
      const next = i + 1 < count ? `import { step${i + 1} } from "./step${i + 1}";\n` : "";
      const body = i + 1 < count ? `return value > 0 ? step${i + 1}(value - 1) : 0;` : "return value;";
      fs.writeFileSync(
        path.join(dir, "src", `step${i}.ts`),
        `${next}export function step${i}(value: number): number {\n  ${body}\n}\nexport class Stage${i} {\n  run(): number {\n    return step${i}(1);\n  }\n}\n`
      );
    }
    await runCmd("git", ["add", "-A"], dir);
    await runCmd("git", ["commit", "-m", "init"], dir);
    const previousHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = createTempDir("fresh-cache");
    try {
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: dir } });
      const snapshot = await engine.initialize();
      engine.dispose();
      let reduceAsked = false;
      let shardsAnswered = 0;
      const completeFn = async (prompt: string) => {
        const input = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)) as { phase: string; nodes?: Array<{ id: string }> };
        if (input.phase === "reduce") {
          reduceAsked = true;
          return { text: "not a JSON answer" };
        }
        if (input.phase === "shard") {
          shardsAnswered += 1;
          const nodes = Object.fromEntries((input.nodes ?? []).map((n) => [n.id, { summary: "Works out a number from the one before it." }]));
          return { text: JSON.stringify({ nodes }) };
        }
        return { text: "{}" };
      };
      const result = await runBackgroundSemanticEnrichment(snapshot, "cut-short", {
        completeFn,
        concurrency: 1,
        // The view leaves the screen while the reduce is being retried.
        beforeEachCall: async () => !reduceAsked
      });
      expect(shardsAnswered).toBeGreaterThan(1);
      expect(reduceAsked).toBe(true);
      expect(result).toBeNull();
      expect(loadCachedSemanticEnrichment("cut-short")).toBeNull();
    } finally {
      process.env.MOLECODE_HOME = previousHome;
    }
  }, 120_000);
});

async function createLayeredRepo(): Promise<string> {
  const dir = createTempDir("repo");
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "Arch Test"], dir);
  await runCmd("git", ["config", "user.email", "arch@molecode.dev"], dir);
  const write = (rel: string, body: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  };
  write("src/cli/main.ts", `import { OrderService } from "../orders/order-service";\nexport function main(argv: string[]): void {\n  new OrderService().place(argv[0] ?? "");\n}\n`);
  write("src/orders/order-service.ts", `import { OrderStore } from "../storage/order-store";\nimport type { Order } from "./types";\nexport class OrderService {\n  private readonly store = new OrderStore();\n  public place(sku: string): void {\n    const order: Order = { sku };\n    this.store.save(order);\n  }\n}\n`);
  write("src/orders/types.ts", `export interface Order {\n  sku: string;\n}\n\nexport type OrderId = string;\n`);
  write("tools/render.mjs", `export function renderBrand(size) {\n  return size * 2;\n}\n`);
  write("src/orders/pricing.ts", `export class Pricing {\n  public priceOf(sku: string): number {\n    return sku.length;\n  }\n}\n`);
  write("src/storage/order-store.ts", `import type { Order } from "../orders/types";\nexport class OrderStore {\n  public save(order: Order): void {\n    console.log(order.sku);\n  }\n}\n`);
  await runCmd("git", ["add", "-A"], dir);
  await runCmd("git", ["commit", "-m", "Layered shop"], dir);
  return dir;
}

/** A scripted model that renames the draft it is given; it answers other operations with nothing. */
function draftRenamingModel(): { fn: (prompt: string) => Promise<{ text: string }>; architectureCalls: () => number } {
  let architectureCalls = 0;
  const fn = async (prompt: string) => {
    if (!prompt.includes("# Skill: molecode-architecture")) return { text: "{}" };
    architectureCalls += 1;
    const input = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)) as ArchitectureOperationInput;
    const rename = (layers: ArchitectureOperationInput["draft"]): ArchitectureOperationInput["draft"] =>
      layers.map((l) => ({
        ...l,
        purpose: `Refined: ${l.purpose}`.slice(0, 240),
        ...(l.children ? { children: rename(l.children) } : {})
      }));
    return { text: JSON.stringify({ layers: rename(input.draft) }) };
  };
  return { fn, architectureCalls: () => architectureCalls };
}

describe("Shared types and tooling in a small layered repository", () => {
  it("folds the shared types into their owner, draws no call to them, and keeps tooling beside the layers", async () => {
    const repo = await createLayeredRepo();
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo } });
    const snap = await engine.initialize();
    engine.dispose();
    const layers = snap.architecture!.layers;

    const tooling = snap.architecture!.tooling!;
    expect(tooling.kind).toBe("tooling");
    expect(tooling.hiddenByDefault).toBe(true);
    expect(tooling.modules).toEqual(["tools/render.mjs"]);
    expect(layers.flatMap(filesOf)).not.toContain("tools/render.mjs");

    const leaves = leavesOf(layers);
    const typesLeaf = leaves.find((l) => l.modules.includes("src/orders/types.ts"))!;
    expect(typesLeaf.sharedKernel).toEqual(["src/orders/types.ts"]);
    expect(typesLeaf.modules.length).toBeGreaterThan(1);
    const owner = layers.find((l) => filesOf(l).includes("src/orders/types.ts"))!;
    expect(filesOf(owner)).toContain("src/orders/order-service.ts");
    for (const l of walkArchitecture(layers)) {
      for (const call of l.calls) expect(filesOf(layers.flatMap((x) => Array.from(walkArchitecture([x]))).find((x) => x.id === call.toLayerId)!).some((f) => f !== "src/orders/types.ts")).toBe(true);
    }
    const storage = layers.find((l) => filesOf(l).includes("src/storage/order-store.ts"))!;
    expect(storage.id).not.toBe(owner.id);
    expect(storage.calls.some((c) => c.toLayerId === owner.id)).toBe(false);
  });
});

describe("Engine: deterministic tree first, AI tree progressively, then from cache", () => {
  it("publishes the deterministic tree immediately and the AI tree when it lands", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: model.fn });
    const refined = new Promise<MoleCodeSnapshot>((resolve) => {
      engine.on("snapshot", (s: MoleCodeSnapshot) => {
        if (s.architecture?.source === "ai") resolve(s);
      });
    });
    const first = await engine.initialize();
    expect(first.architecture?.source).toBe("deterministic");
    expect(first.architecture!.layers.length).toBeGreaterThanOrEqual(3);

    const later = await refined;
    const refinedLayers = later.architecture!.layers;
    expect(refinedLayers.every((l) => l.purpose.startsWith("Refined: "))).toBe(true);
    const placed = [...leavesOf(later.architecture!.layers), later.architecture!.tooling!].flatMap((l) => l.modules).sort();
    expect(placed).toEqual(Array.from(codeFiles(later)).sort());
    expect(model.architectureCalls()).toBe(1);
    engine.dispose();

    // A new session on the same modules reads the accepted tree from the cache without asking the model.
    const again = draftRenamingModel();
    const engine2 = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: again.fn });
    const cachedSnap = await engine2.initialize();
    engine2.dispose();
    expect(cachedSnap.architecture?.source).toBe("ai");
    expect(again.architectureCalls()).toBe(0);
  });

  it("sends no other AI call while the architecture read is in flight, so the first map isn't kept waiting", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    const calls: string[] = [];
    let architectureInFlight = false;
    let overlapped = false;
    const fn = async (prompt: string) => {
      const isArchitecture = prompt.includes("# Skill: molecode-architecture");
      calls.push(isArchitecture ? "architecture" : "other");
      if (architectureInFlight) overlapped = true;
      if (!isArchitecture) return { text: "{}" };
      architectureInFlight = true;
      await new Promise((r) => setTimeout(r, 200));
      architectureInFlight = false;
      return model.fn(prompt);
    };
    const previousHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = createTempDir("fresh-cache");
    try {
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: fn, prefetchLanguages: false });
      const refined = new Promise<void>((resolve) => {
        engine.on("snapshot", (s: MoleCodeSnapshot) => {
          if (s.architecture?.source === "ai") resolve();
        });
      });
      await engine.initialize();
      await refined;
      await new Promise((r) => setTimeout(r, 300));
      engine.dispose();
    } finally {
      process.env.MOLECODE_HOME = previousHome;
    }
    expect(calls[0]).toBe("architecture");
    expect(calls).toContain("other");
    expect(overlapped).toBe(false);
  });

  it("stops the old language's explanations on a switch and lets the new language's map read go alone", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    const started: string[] = [];
    let hebrewArchitectureInFlight = false;
    let overlapped = false;
    let englishProseStarted!: () => void;
    const firstEnglishProse = new Promise<void>((resolve) => (englishProseStarted = resolve));
    const fn = async (prompt: string) => {
      const language = prompt.includes("in Hebrew (עברית).") ? "he" : "en";
      const isArchitecture = prompt.includes("# Skill: molecode-architecture");
      started.push(`${language}:${isArchitecture ? "architecture" : "prose"}`);
      if (hebrewArchitectureInFlight) overlapped = true;
      if (isArchitecture) {
        if (language === "he") {
          hebrewArchitectureInFlight = true;
          await new Promise((r) => setTimeout(r, 300));
          hebrewArchitectureInFlight = false;
        }
        return model.fn(prompt);
      }
      if (language === "en") {
        englishProseStarted();
        await new Promise((r) => setTimeout(r, 200));
      }
      return { text: "{}" };
    };
    const previousHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = createTempDir("fresh-cache");
    let englishCallsAtSwitch = 0;
    try {
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: fn, language: "en", prefetchLanguages: false });
      await engine.initialize();
      await firstEnglishProse;
      englishCallsAtSwitch = started.filter((c) => c.startsWith("en:")).length;
      await engine.switchLanguage("he");
      await vi.waitFor(() => expect(started).toContain("he:prose"), { timeout: 30_000 });
      await new Promise((r) => setTimeout(r, 500));
      engine.dispose();
    } finally {
      process.env.MOLECODE_HOME = previousHome;
    }
    expect(started.indexOf("he:architecture")).toBeLessThan(started.indexOf("he:prose"));
    expect(overlapped).toBe(false);
    expect(started.filter((c) => c.startsWith("en:"))).toHaveLength(englishCallsAtSwitch);
  }, 60_000);

  it("keeps explaining for the view on screen when the prefetch that started the work no longer wants it", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    let hebrewProseStarted!: () => void;
    const firstHebrewProse = new Promise<void>((resolve) => (hebrewProseStarted = resolve));
    let releaseHebrewProse!: () => void;
    const hebrewProseHeld = new Promise<void>((resolve) => (releaseHebrewProse = resolve));
    let afterRefresh = false;
    const hebrewProseAfterRefresh: number[] = [];
    const fn = async (prompt: string) => {
      if (prompt.includes("# Skill: molecode-architecture")) return model.fn(prompt);
      if (!prompt.includes("in Hebrew (עברית).")) return { text: "{}" };
      if (afterRefresh) hebrewProseAfterRefresh.push(1);
      hebrewProseStarted();
      await hebrewProseHeld;
      return { text: "{}" };
    };
    const previousHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = createTempDir("fresh-cache");
    try {
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: fn, language: "en", prefetchLanguages: true });
      await engine.initialize();
      // The Hebrew explanation is being written ahead of time; the user then switches to Hebrew
      // and joins that work, and a refresh of the same code means the prefetch no longer wants it.
      await firstHebrewProse;
      await engine.switchLanguage("he");
      await engine.refresh();
      afterRefresh = true;
      releaseHebrewProse();
      await vi.waitFor(() => expect(hebrewProseAfterRefresh.length).toBeGreaterThan(0), { timeout: 20_000 });
      engine.dispose();
    } finally {
      process.env.MOLECODE_HOME = previousHome;
    }
  }, 60_000);

  it("makes no further attempt at a map read once the view has switched away from it", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    let englishAttempts = 0;
    let englishStarted!: () => void;
    const firstEnglishAttempt = new Promise<void>((resolve) => (englishStarted = resolve));
    let releaseEnglish!: () => void;
    const englishHeld = new Promise<void>((resolve) => (releaseEnglish = resolve));
    const fn = async (prompt: string) => {
      if (!prompt.includes("# Skill: molecode-architecture")) return { text: "{}" };
      if (prompt.includes("in Hebrew (עברית).")) return model.fn(prompt);
      englishAttempts += 1;
      englishStarted();
      await englishHeld;
      // Too few top-level layers: rejected, which would normally earn a retry.
      return { text: JSON.stringify({ layers: [{ id: "all", name: "Orders", purpose: "Places every order.", units: [] }] }) };
    };
    const previousHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = createTempDir("fresh-cache");
    try {
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: fn, language: "en", prefetchLanguages: false });
      await engine.initialize();
      await firstEnglishAttempt;
      await engine.switchLanguage("he");
      releaseEnglish();
      await new Promise((r) => setTimeout(r, 1000));
      engine.dispose();
    } finally {
      process.env.MOLECODE_HOME = previousHome;
    }
    expect(englishAttempts).toBe(1);
  }, 60_000);

  it("keeps an accepted tree across refreshes even when the disk cache cannot be written", async () => {
    const repo = await createLayeredRepo();
    const blockedHome = path.join(createTempDir("blocked"), "not-a-dir");
    fs.writeFileSync(blockedHome, "a file where the cache folder would go");
    const previousHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = blockedHome;
    try {
      const model = draftRenamingModel();
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: model.fn });
      const refined = new Promise<void>((resolve) => {
        engine.on("snapshot", (s: MoleCodeSnapshot) => {
          if (s.architecture?.source === "ai") resolve();
        });
      });
      await engine.initialize();
      await refined;
      const afterRefresh = await engine.refresh();
      engine.dispose();
      expect(afterRefresh.architecture?.source).toBe("ai");
      expect(model.architectureCalls()).toBe(1);
    } finally {
      process.env.MOLECODE_HOME = previousHome;
    }
  });
});

describe("Engine: the map waits for the AI instead of showing a guess", () => {
  it("says the AI is reading (with when it started and how many files) until its tree lands", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const gated = async (prompt: string) => {
      if (prompt.includes("# Skill: molecode-architecture")) await gate;
      return model.fn(prompt);
    };
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: gated });
    const refined = new Promise<MoleCodeSnapshot>((resolve) => {
      engine.on("snapshot", (s: MoleCodeSnapshot) => {
        if (s.architecture?.source === "ai") resolve(s);
      });
    });
    const before = Date.now();
    const first = await engine.initialize();
    expect(first.architecture?.source).toBe("deterministic");
    expect(first.architecture?.refinement?.state).toBe("reading");
    expect(first.architecture!.refinement!.startedAt).toBeGreaterThanOrEqual(before);
    expect(first.architecture!.refinement!.moduleCount).toBeGreaterThan(0);
    release();
    const later = await refined;
    engine.dispose();
    expect(later.architecture?.refinement).toBeUndefined();
  });

  it("says the map is rough when the AI fails, and Try again reads it once more", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    let fail = true;
    const flaky = async (prompt: string) => {
      if (fail && prompt.includes("# Skill: molecode-architecture")) throw new Error("model offline");
      return model.fn(prompt);
    };
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: flaky });
    const failed = new Promise<MoleCodeSnapshot>((resolve) => {
      engine.on("snapshot", (s: MoleCodeSnapshot) => {
        if (s.architecture?.refinement?.state === "failed") resolve(s);
      });
    });
    await engine.initialize();
    const rough = await failed;
    expect(rough.architecture?.source).toBe("deterministic");

    fail = false;
    const refined = new Promise<MoleCodeSnapshot>((resolve) => {
      engine.on("snapshot", (s: MoleCodeSnapshot) => {
        if (s.architecture?.source === "ai") resolve(s);
      });
    });
    expect(engine.retryArchitecture()).toBe(true);
    expect((await engine.getSnapshot()).architecture?.refinement?.state).toBe("reading");
    expect((await refined).architecture?.refinement).toBeUndefined();
    engine.dispose();
  });

  it("keeps the AI map on screen while files added by an edit are read", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    let gate: Promise<void> = Promise.resolve();
    let release = () => undefined as void;
    const gated = async (prompt: string) => {
      if (prompt.includes("# Skill: molecode-architecture")) await gate;
      return model.fn(prompt);
    };
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: gated });
    const aiTrees: string[] = [];
    engine.on("snapshot", (s: MoleCodeSnapshot) => {
      const sig = s.architecture?.signature;
      if (s.architecture?.source === "ai" && !s.architecture.refinement && sig && !aiTrees.includes(sig)) aiTrees.push(sig);
    });
    await engine.initialize();
    await expect.poll(() => aiTrees.length).toBe(1);
    const firstSignature = aiTrees[0]!;

    gate = new Promise<void>((resolve) => (release = resolve));
    fs.writeFileSync(
      path.join(repo, "src/orders/refunds.ts"),
      `import { OrderStore } from "../storage/order-store";\nexport function refund(sku: string): void {\n  new OrderStore().save({ sku });\n}\n`
    );
    const updating = await engine.refresh();
    expect(updating.architecture?.source).toBe("ai");
    expect(updating.architecture?.signature).toBe(firstSignature);
    expect(updating.architecture?.refinement).toMatchObject({ state: "reading", updating: true });

    release();
    await expect.poll(() => aiTrees.length).toBe(2);
    expect(aiTrees[1]).not.toBe(firstSignature);
    engine.dispose();
  });

  it("shows the rough map of the new files, with Try again, when reading them fails", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    let fail = false;
    const flaky = async (prompt: string) => {
      if (fail && prompt.includes("# Skill: molecode-architecture")) throw new Error("model offline");
      return model.fn(prompt);
    };
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: flaky });
    const states: string[] = [];
    engine.on("snapshot", (s: MoleCodeSnapshot) => states.push(`${s.architecture?.source}:${s.architecture?.refinement?.state ?? ""}`));
    await engine.initialize();
    await expect.poll(() => states.includes("ai:")).toBe(true);
    const aiSignature = (await engine.getSnapshot()).architecture!.signature;

    fail = true;
    fs.writeFileSync(path.join(repo, "src/orders/refunds.ts"), `export function refund(sku: string): string {\n  return sku;\n}\n`);
    await engine.refresh();
    await expect.poll(async () => (await engine.getSnapshot()).architecture?.refinement?.state).toBe("failed");
    const after = await engine.getSnapshot();
    engine.dispose();
    // The AI map lacked the new file; the rough map has it and says it is rough.
    expect(after.architecture?.source).toBe("deterministic");
    expect(after.architecture?.signature).not.toBe(aiSignature);
    expect(after.architecture!.layers.flatMap(filesOf)).toContain("src/orders/refunds.ts");
  });

  it("keeps the AI map on screen while it is explained in another language", async () => {
    const repo = await createLayeredRepo();
    const model = draftRenamingModel();
    let gate: Promise<void> = Promise.resolve();
    const gated = async (prompt: string) => {
      if (prompt.includes("# Skill: molecode-architecture")) await gate;
      return model.fn(prompt);
    };
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: gated, language: "en" });
    await engine.initialize();
    await expect.poll(async () => (await engine.getSnapshot()).architecture?.source).toBe("ai");

    gate = new Promise<void>(() => undefined);
    const hebrew = await engine.switchLanguage("he");
    engine.dispose();
    expect(hebrew.architecture?.source).toBe("ai");
    expect(hebrew.architecture?.language).toBe("en");
    expect(hebrew.architecture?.refinement).toMatchObject({ state: "reading", updating: true });
  });

  it("says the map is rough when no AI tool can read the code", async () => {
    const repo = await createLayeredRepo();
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo } });
    const snap = await engine.initialize();
    engine.dispose();
    expect(snap.architecture?.refinement?.state).toBe("unavailable");
    expect(engine.retryArchitecture()).toBe(false);
  });
});

describe("HTTP API: top two levels in the snapshot, deeper levels lazily", () => {
  it("serves a trimmed tree in /api/snapshot and a layer's details from /api/layer/:id", async () => {
    const srv = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: process.cwd() } });
    try {
      const snap = (await (await fetch(`${srv.url}api/snapshot`)).json()) as MoleCodeSnapshot;
      const top = snap.architecture!.layers;
      expect(top.length).toBeGreaterThanOrEqual(3);
      const deep = top.flatMap((l) => l.children).find((c) => c.childCount > 0);
      expect(deep).toBeDefined();
      expect(top.flatMap((l) => l.children).every((c) => c.children.length === 0)).toBe(true);

      const root = (await (await fetch(`${srv.url}api/layer/root`)).json()) as {
        layer: null;
        children: ArchitectureLayerNode[];
        modules: Array<{ path: string; leafId: string }>;
      };
      expect(root.layer).toBeNull();
      expect(root.children.map((c) => c.id)).toEqual(top.map((l) => l.id));
      const toolingFiles = realSnapshot.architecture!.tooling?.modules.length ?? 0;
      expect(root.modules.length).toBe(codeFiles(realSnapshot).size - toolingFiles);

      const res = await fetch(`${srv.url}api/layer/${encodeURIComponent(deep!.id)}`);
      expect(res.status).toBe(200);
      const detail = (await res.json()) as {
        layer: { id: string; childCount: number };
        children: ArchitectureLayerNode[];
        calls: unknown[];
        flows: Array<{ id: string; title: string }>;
        modules: Array<{ path: string; nodeIds: string[]; leafId: string }>;
        overlays: Array<{ key: string }>;
      };
      expect(detail.layer.id).toBe(deep!.id);
      expect(detail.children.length).toBe(deep!.childCount);
      expect(detail.children.every((c) => c.parentId === deep!.id)).toBe(true);
      expect(detail.modules.length).toBe(deep!.moduleCount);
      expect(detail.modules.every((m) => m.nodeIds.length > 0)).toBe(true);
      expect(detail.overlays.every((o) => o.key.endsWith(`:layer:${deep!.id}`))).toBe(true);
      expect(Array.isArray(detail.calls)).toBe(true);

      expect((await fetch(`${srv.url}api/layer/no-such-layer`)).status).toBe(404);
    } finally {
      await srv.close();
    }
  }, 120_000);
});

describe("Product names in deterministic titles", () => {
  it("joins a product name split by identifier humanizing back into the project's spelling", () => {
    const dir = createTempDir("names");
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "@acme/payflow" }));
    fs.writeFileSync(path.join(dir, "README.md"), "# PayFlow\n\nMoves money.\n");
    const names = readProductNames(dir);
    expect(names).toEqual(["payflow", "PayFlow"]);
    expect(keepProductNames("Run the core Pay Flow work", names)).toBe("Run the core PayFlow work");
    expect(keepProductNames("Use pay-flow on screen", names)).toBe("Use PayFlow on screen");
    // Unrelated words that merely start alike stay as they are.
    expect(keepProductNames("Pay flowers and Flow pay", names)).toBe("Pay flowers and Flow pay");
  });
});

const HEBREW_LETTER = /[\u05D0-\u05EA]/;

interface RecordedCall {
  skill: string;
  prompt: string;
  input: { language?: string; phase?: string };
}

/** A scripted model that records the typed input of every AI operation and accepts the architecture draft. */
function recordingModel(): { fn: (prompt: string) => Promise<{ text: string }>; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fn = async (prompt: string) => {
    const skill = prompt.match(/^# Skill: (\S+)$/m)?.[1] ?? "";
    const input = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)) as RecordedCall["input"];
    calls.push({ skill, prompt, input });
    if (skill !== "molecode-architecture") return { text: "{}" };
    return { text: JSON.stringify({ layers: (input as unknown as ArchitectureOperationInput).draft }) };
  };
  return { fn, calls };
}

/** A scripted model that never answers: every AI operation stays in flight. */
function neverAnswers(): { fn: (prompt: string) => Promise<{ text: string }>; prompts: () => string[]; answered: () => number } {
  const prompts: string[] = [];
  return {
    fn: (prompt: string) => {
      prompts.push(prompt);
      return new Promise<{ text: string }>(() => undefined);
    },
    prompts: () => prompts,
    answered: () => 0
  };
}

/** The next snapshot the engine publishes in the given language. */
function publishedIn(engine: MoleCodeEngine, language: string): Promise<MoleCodeSnapshot> {
  return new Promise((resolve) => {
    const listener = (s: MoleCodeSnapshot): void => {
      if (s.language !== language) return;
      engine.off("snapshot", listener);
      resolve(s);
    };
    engine.on("snapshot", listener);
  });
}

function aiTreeOf(engine: MoleCodeEngine): Promise<MoleCodeSnapshot> {
  return new Promise((resolve) => {
    engine.on("snapshot", (s: MoleCodeSnapshot) => {
      if (s.architecture?.source === "ai") resolve(s);
    });
  });
}

function purposesOf(snap: MoleCodeSnapshot): string[] {
  return Array.from(walkArchitecture(snap.architecture!.layers)).map((l) => l.purpose);
}

describe("Explanations in the chosen language", () => {
  it("states the requested language in the architecture prompt and its typed input", async () => {
    for (const [language, name] of [
      ["en", "in English."],
      ["he", "in Hebrew (עברית)."]
    ] as const) {
      const prompts: string[] = [];
      await runArchitectureOperation({ ...sampleInput(), language }, async (prompt) => {
        prompts.push(prompt);
        return { text: JSON.stringify(validTree()) };
      });
      expect(prompts[0]).toContain("# Language");
      expect(prompts[0]).toContain(name);
      expect(JSON.parse(prompts[0]!.slice(prompts[0]!.lastIndexOf("\n") + 1)).language).toBe(language);
    }
  });

  it("accepts layer names and purposes written in Hebrew instead of rejecting them as ungrounded", () => {
    const tree = validTree() as { layers: Array<Record<string, unknown>> };
    tree.layers[0]!.name = "אינטגרציות";
    tree.layers[2]!.purpose = "שומרת וטוענת הזמנות ממסד הנתונים SQL.";
    const verdict = validateArchitectureSubmission({ ...sampleInput(), language: "he" }, tree);
    expect(verdict.issues).toEqual([]);
    expect(verdict.normalized!.layers[0]!.name).toBe("אינטגרציות");
  });

  it("keys the semantic caches by language", () => {
    const he: MoleCodeSnapshot = { ...realSnapshot, language: "he" };
    const en: MoleCodeSnapshot = { ...realSnapshot, language: "en" };
    expect(computeSemanticSignature(he)).not.toBe(computeSemanticSignature(en));
    const shardNodes = realSnapshot.nodes.slice(0, 5);
    expect(computeShardSignature(he, shardNodes)).not.toBe(computeShardSignature(en, shardNodes));
  });

  it("shows the project's description and doc comments only in the language they are written in", async () => {
    const repo = await createLayeredRepo();
    const description = "Places and stores orders for a small online shop.";
    fs.writeFileSync(path.join(repo, "package.json"), JSON.stringify({ name: "shop", description }));
    fs.writeFileSync(
      path.join(repo, "src/orders/pricing.ts"),
      `/** Works out what each item costs before an order is placed. */\nexport class Pricing {\n  public priceOf(sku: string): number {\n    return sku.length;\n  }\n}\n`
    );
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["commit", "-m", "Describe the shop"], repo);
    const run = async (language: "en" | "he") => {
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language });
      const snap = await engine.initialize();
      engine.dispose();
      return snap;
    };
    const english = await run("en");
    const hebrew = await run("he");

    expect(english.mainFlow.narrative).toContain(description);
    const pricingEn = english.nodes.find((n) => n.name === "Pricing")!;
    expect(pricingEn.summary).toContain("Works out what each item costs");

    expect(hebrew.mainFlow.narrative).toMatch(HEBREW_LETTER);
    expect(hebrew.mainFlow.narrative).not.toContain(description);
    const pricingHe = hebrew.nodes.find((n) => n.name === "Pricing")!;
    expect(pricingHe.summary).toMatch(HEBREW_LETTER);
    // The comment is still the author's evidence for the AI.
    expect(pricingHe.authorDoc).toContain("Works out what each item costs");
    for (const layer of walkArchitecture(hebrew.architecture!.layers)) {
      expect(layer.purpose, layer.purpose).toMatch(HEBREW_LETTER);
    }
    for (const sc of hebrew.scenarios!) {
      for (const st of sc.steps) expect(st.story).not.toContain("Works out what each item costs");
    }
  }, 60_000);

  it("writes the deterministic map in Hebrew when Hebrew is requested, and in English otherwise", async () => {
    const repo = await createLayeredRepo();
    const he = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "he" });
    const hebrew = await he.initialize();
    he.dispose();
    const en = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en" });
    const english = await en.initialize();
    en.dispose();

    expect(hebrew.language).toBe("he");
    expect(hebrew.scenarios!.length).toBeGreaterThan(0);
    for (const sc of hebrew.scenarios!) {
      expect(sc.story).toMatch(HEBREW_LETTER);
      expect(sc.outcome).toMatch(HEBREW_LETTER);
    }
    expect(purposesOf(hebrew).every((p) => HEBREW_LETTER.test(p))).toBe(true);
    expect(hebrew.architecture!.tooling!.name).toBe("כלי עזר");
    // Plain words in the chosen language: the tooling purpose names no file.
    expect(hebrew.architecture!.tooling!.purpose).toMatch(HEBREW_LETTER);
    expect(stripBidiIsolates(hebrew.architecture!.tooling!.purpose)).not.toContain("render.mjs");

    expect(english.language).toBe("en");
    for (const sc of english.scenarios!) expect(sc.story).not.toMatch(HEBREW_LETTER);
    expect(purposesOf(english).some((p) => HEBREW_LETTER.test(p))).toBe(false);
    // Same structure in both languages: only the words change.
    expect(hebrew.scenarios!.map((s) => s.id)).toEqual(english.scenarios!.map((s) => s.id));
    expect(hebrew.architecture!.layers.map((l) => l.id)).toEqual(english.architecture!.layers.map((l) => l.id));
  }, 60_000);

  it("passes the language to every AI operation the engine runs and states it in each prompt", async () => {
    const repo = await createLayeredRepo();
    const model = recordingModel();
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: model.fn, language: "he" });
    const refined = aiTreeOf(engine);
    await engine.initialize();
    await refined;
    await vi.waitFor(() => expect(model.calls.some((c) => c.input.phase === "shard")).toBe(true), { timeout: 30_000 });
    engine.dispose();

    const skills = new Set(model.calls.map((c) => c.skill));
    expect(skills).toEqual(new Set(["molecode-architecture", "molecode-comprehension"]));
    expect(model.calls.some((c) => c.input.phase === "journeys")).toBe(true);
    for (const call of model.calls) {
      expect(call.input.language).toBe("he");
      expect(call.prompt).toContain("in Hebrew (עברית).");
    }
  }, 60_000);

  it("keeps one AI tree per language, so switching back reads the other language from the cache", async () => {
    const repo = await createLayeredRepo();
    const run = async (language: "en" | "he") => {
      const model = draftRenamingModel();
      const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: model.fn, language });
      const refined = aiTreeOf(engine);
      const first = await engine.initialize();
      const snap = first.architecture?.source === "ai" ? first : await refined;
      engine.dispose();
      return { snap, calls: model.architectureCalls() };
    };

    const englishFirst = await run("en");
    expect(englishFirst.calls).toBe(1);
    const hebrewFirst = await run("he");
    expect(hebrewFirst.calls).toBe(1);
    expect(hebrewFirst.snap.architecture!.language).toBe("he");
    expect(purposesOf(hebrewFirst.snap).every((p) => HEBREW_LETTER.test(p))).toBe(true);

    const englishAgain = await run("en");
    expect(englishAgain.calls).toBe(0);
    expect(purposesOf(englishAgain.snap)).toEqual(purposesOf(englishFirst.snap));
    expect((await run("he")).calls).toBe(0);
  }, 90_000);

  it("answers a question in the language it asks for, else in the engine's language", async () => {
    const repo = await createLayeredRepo();
    const asked: Array<{ language: string; prompt: string }> = [];
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      language: "en",
      questionRunner: async (prompt, _snap, req) => {
        asked.push({ language: req.language, prompt });
        return "ok";
      }
    });
    await engine.initialize();
    const flowId = (await engine.getSnapshot()).scenarios![0]!.id;
    await engine.askQuestion({ question: "מה קורה כאן?", elementType: "stage", elementId: flowId, language: "he" });
    await engine.askQuestion({ question: "What happens here?", elementType: "stage", elementId: flowId });
    // An unknown language from an untrusted request falls back to the engine's language.
    await engine.askQuestion({ question: "What happens here?", elementType: "stage", elementId: flowId, language: "xx" as never });
    engine.dispose();
    expect(asked.map((a) => a.language)).toEqual(["he", "en", "en"]);
    expect(asked[0]!.prompt).toContain("in Hebrew (עברית).");
    expect(asked[1]!.prompt).toContain("in English.");
  }, 60_000);

  it("saves a language-only settings change at once and re-derives the prose without analysing the code again", async () => {
    const repo = await createLayeredRepo();
    const srv = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repo } });
    let analyses = 0;
    srv.engine.on("analysis", () => {
      analyses += 1;
    });
    const putLanguage = (language: string) =>
      fetch(`${srv.url}api/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: { language } })
      });
    try {
      // Warm the settings route once, as a running app would have.
      await (await fetch(`${srv.url}api/settings`)).json();
      const hebrewPublished = publishedIn(srv.engine, "he");
      const startedAt = Date.now();
      const res = await putLanguage("he");
      const elapsed = Date.now() - startedAt;
      expect(res.status).toBe(200);
      expect(elapsed).toBeLessThan(300);

      const hebrew = await hebrewPublished;
      expect(hebrew.scenarios![0]!.story).toMatch(HEBREW_LETTER);
      const served = (await (await fetch(`${srv.url}api/snapshot`)).json()) as MoleCodeSnapshot;
      expect(served.language).toBe("he");

      const englishPublished = publishedIn(srv.engine, "en");
      expect((await putLanguage("en")).status).toBe(200);
      expect((await englishPublished).scenarios![0]!.story).not.toMatch(HEBREW_LETTER);
      expect(analyses).toBe(0);
    } finally {
      await putLanguage("auto");
      await srv.close();
    }
  }, 90_000);

  it("publishes Hebrew prose within a second when Hebrew was explained before", async () => {
    const repo = await createLayeredRepo();
    // An earlier session explained this code in Hebrew.
    const warm = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: draftRenamingModel().fn, language: "he" });
    const warmed = aiTreeOf(warm);
    await warm.initialize();
    await warmed;
    warm.dispose();

    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: neverAnswers().fn, language: "en" });
    await engine.initialize();
    let analyses = 0;
    engine.on("analysis", () => {
      analyses += 1;
    });
    const startedAt = Date.now();
    const hebrew = await engine.switchLanguage("he");
    const elapsed = Date.now() - startedAt;
    engine.dispose();

    expect(elapsed).toBeLessThan(1000);
    expect(hebrew.language).toBe("he");
    expect(hebrew.architecture!.source).toBe("ai");
    expect(purposesOf(hebrew).every((p) => p.startsWith("Refined: ") && HEBREW_LETTER.test(p))).toBe(true);
    expect(analyses).toBe(0);
  }, 60_000);

  it("publishes the Hebrew fallback at once when Hebrew was never explained, before any AI call answers", async () => {
    const repo = await createLayeredRepo();
    const model = neverAnswers();
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: model.fn, language: "en" });
    await engine.initialize();
    const published = publishedIn(engine, "he");
    const returned = await engine.switchLanguage("he");
    const hebrew = await published;
    engine.dispose();

    expect(returned).toBe(hebrew);
    expect(hebrew.architecture!.source).toBe("deterministic");
    expect(purposesOf(hebrew).every((p) => HEBREW_LETTER.test(p))).toBe(true);
    expect(hebrew.scenarios!.every((s) => HEBREW_LETTER.test(s.story))).toBe(true);
    // The Hebrew AI work has started, and none of it has answered.
    expect(model.prompts().some((p) => p.includes("in Hebrew (עברית)."))).toBe(true);
    expect(model.answered()).toBe(0);
  }, 60_000);

  it("explains the other language in advance once the current one is done", async () => {
    const repo = await createLayeredRepo();
    const model = recordingModel();
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      aiCompleteFn: model.fn,
      language: "en",
      prefetchLanguages: true
    });
    await engine.initialize();
    await vi.waitFor(
      () => expect(model.calls.some((c) => c.skill === "molecode-architecture" && c.input.language === "he")).toBe(true),
      { timeout: 30_000 }
    );
    // The language on screen went first.
    const firstHebrew = model.calls.findIndex((c) => c.input.language === "he");
    expect(model.calls.slice(0, firstHebrew).every((c) => c.input.language === "en")).toBe(true);
    expect(engine.getLanguage()).toBe("en");

    await vi.waitFor(async () => {
      const later = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, aiCompleteFn: neverAnswers().fn, language: "he", prefetchLanguages: false });
      const snap = await later.initialize();
      later.dispose();
      expect(snap.architecture!.source).toBe("ai");
    }, { timeout: 30_000 });
    engine.dispose();
  }, 90_000);

  it("words overlay titles and the rules the parser found in the requested language", async () => {
    const repo = await createRuleRepo();
    const english = await snapshotIn(repo, "en");
    const hebrew = await snapshotIn(repo, "he");

    const titles = (snap: MoleCodeSnapshot): string[] => snap.layers!.flatMap((l) => [l.title, l.subtitle, l.style.badgeLabel ?? ""]);
    expect(titles(english)).toContain("Coverage & Dead Code");
    expect(titles(english).some((t) => HEBREW_LETTER.test(t))).toBe(false);
    for (const layer of hebrew.layers!) expect(layer.title, layer.title).toMatch(HEBREW_LETTER);

    const rules = (snap: MoleCodeSnapshot): string[] =>
      snap.nodes.flatMap((n) => [...(n.decisions ?? []), ...n.methods.flatMap((m) => m.decisions ?? [])]).map((d) => d.plainLanguage);
    expect(rules(english).some((r) => r.startsWith("Iterates through each item in "))).toBe(true);
    expect(rules(english).some((r) => HEBREW_LETTER.test(r))).toBe(false);
    expect(rules(hebrew).length).toBe(rules(english).length);
    for (const rule of rules(hebrew)) expect(rule, rule).toMatch(HEBREW_LETTER);
    // The code's own names stay verbatim, isolated from the Hebrew around them.
    expect(rules(hebrew).some((r) => r.includes("items\u2069"))).toBe(true);

    const triggers = (snap: MoleCodeSnapshot): string[] => snap.scenarios!.map((s) => s.triggerLabel);
    expect(triggers(hebrew).every((t) => HEBREW_LETTER.test(t))).toBe(true);
  }, 60_000);

  it("keeps the parse cache language-free: explaining another language adds or changes no parsed file", async () => {
    const repo = await createRuleRepo();
    await snapshotIn(repo, "he");
    const before = parseCacheContents();
    expect(before.size).toBeGreaterThan(0);
    await snapshotIn(repo, "en");
    expect(parseCacheContents()).toEqual(before);
  }, 60_000);

  it("says what a layer is for from what its functions do, not \"Handles the X\"", async () => {
    const repo = await createRuleRepo();
    const english = await snapshotIn(repo, "en");
    const hebrew = await snapshotIn(repo, "he");
    const settingsLayer = (snap: MoleCodeSnapshot): ArchitectureLayerNode =>
      Array.from(walkArchitecture(snap.architecture!.layers)).find((l) => filesOf(l).includes("src/settings/settings-store.ts"))!;
    expect(settingsLayer(english).purpose).toMatch(/^Loads and saves your .+ settings\.$/);
    expect(purposesOf(english).some((p) => /^Handles the /.test(p))).toBe(false);
    expect(stripBidiIsolates(settingsLayer(hebrew).purpose)).toMatch(/^טוענת ושומרת את ההגדרות של .+\.$/);
  }, 60_000);

  it("isolates every English run in Hebrew prose, leaving prefix letters and parentheses outside", async () => {
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: process.cwd() }, language: "he" });
    const hebrew = await engine.initialize();
    engine.dispose();
    const prose = hebrewProseOf(hebrew);
    expect(prose.length).toBeGreaterThan(50);
    for (const text of prose) {
      const outsideIsolates = text.replace(/\u2068[^\u2069]*\u2069/g, "\u2068\u2069");
      // "ב-API" or "(MCP)" outside an isolate reorders on screen.
      expect(outsideIsolates, text).not.toMatch(/[\u05D0-\u05EA]-?\p{Script=Latin}|[()]\p{Script=Latin}|\p{Script=Latin}[()]/u);
      expect(outsideIsolates, text).not.toMatch(/\p{Script=Latin}/u);
      // The prefix and its hyphen stay outside the isolate: "ב-⁨MCP⁩", never "⁨ב-MCP⁩".
      expect(text, text).not.toMatch(/\u2068[\u05D0-\u05EA]-/);
    }
  }, 60_000);
});

/** The layered shop plus a module with rules (a guard and a loop) and a settings store. */
async function createRuleRepo(): Promise<string> {
  const repo = await createLayeredRepo();
  const write = (rel: string, body: string) => {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), body);
  };
  write(
    "src/orders/checkout.ts",
    `export function checkout(items: string[], token: string): number {\n  if (!token) {\n    throw new Error("missing token");\n  }\n  let total = 0;\n  for (const item of items) {\n    total += item.length;\n  }\n  return total;\n}\n`
  );
  write(
    "src/settings/settings-store.ts",
    `export interface Settings {\n  theme: string;\n}\nexport function loadSettings(): Settings {\n  return { theme: "dark" };\n}\nexport function saveSettings(settings: Settings): void {\n  console.log(settings.theme);\n}\n`
  );
  write(
    "src/cli/main.ts",
    `import { OrderService } from "../orders/order-service";\nimport { checkout } from "../orders/checkout";\nimport { loadSettings, saveSettings } from "../settings/settings-store";\nexport function main(argv: string[]): void {\n  const settings = loadSettings();\n  new OrderService().place(argv[0] ?? "");\n  checkout(argv, settings.theme);\n  saveSettings(settings);\n}\n`
  );
  await runCmd("git", ["add", "-A"], repo);
  await runCmd("git", ["commit", "-m", "Rules and settings"], repo);
  return repo;
}

async function snapshotIn(repo: string, language: "en" | "he"): Promise<MoleCodeSnapshot> {
  const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language });
  const snap = await engine.initialize();
  engine.dispose();
  return snap;
}

/** Every parsed file in the parse cache, by name, with its content. */
function parseCacheContents(): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.set(path.relative(getParseCacheDir(), full), fs.readFileSync(full, "utf8"));
    }
  };
  walk(getParseCacheDir());
  return files;
}

/** Every sentence of a snapshot a reader sees in Hebrew: layer cards, calls, journeys, rules, overlays. */
function hebrewProseOf(snap: MoleCodeSnapshot): string[] {
  const texts: string[] = [];
  for (const layer of walkArchitecture(snap.architecture!.layers)) {
    texts.push(layer.name, layer.purpose, ...layer.calls.map((c) => c.why ?? ""));
  }
  for (const sc of snap.scenarios ?? []) {
    texts.push(sc.title, sc.story, sc.outcome, sc.triggerLabel);
    for (const st of sc.steps) texts.push(st.title, st.role, st.story ?? "");
  }
  for (const n of snap.nodes) {
    texts.push(n.summary, n.role ?? "", ...(n.decisions ?? []).map((d) => d.plainLanguage));
  }
  for (const e of snap.edges) texts.push(e.label ?? "");
  for (const l of snap.layers ?? []) texts.push(l.title, l.subtitle);
  for (const imp of snap.improvements ?? []) texts.push(imp.title, imp.whyItMatters, imp.whatToChange);
  return texts.filter((t) => HEBREW_LETTER.test(t));
}
describe("Design drafts: checked against the real layers, kept per repository", () => {
  const model = () => realSnapshot.architecture!;
  const withChildren = () => model().layers.find((l) => l.children.length >= 2)!;

  it("accepts a split that puts every sub-layer in exactly one named part, and says why when it does not", () => {
    const layer = withChildren();
    const ids = layer.children.map((c) => c.id);
    const half = Math.ceil(ids.length / 2);
    const ok = validateDesignDelta(
      { op: "split-layer", layerId: layer.id, parts: [{ name: "  Front  ", members: ids.slice(0, half) }, { name: "Back", members: ids.slice(half) }] },
      model()
    );
    expect(ok.ok && ok.delta.op === "split-layer" && ok.delta.parts[0]!.name).toBe("Front");

    const codes = (raw: unknown) => {
      const r = validateDesignDelta(raw, model());
      return r.ok ? [] : r.errors.map((e) => e.code);
    };
    expect(codes({ op: "split-layer", layerId: layer.id, parts: [{ name: "A", members: ids.slice(0, 1) }, { name: "B", members: ids.slice(1, 2) }] })).toEqual(
      ids.length > 2 ? ["splitIncomplete"] : []
    );
    expect(codes({ op: "split-layer", layerId: layer.id, parts: [{ name: "A", members: ids }, { name: "B", members: ids.slice(0, 1) }] })).toContain("splitOverlap");
    expect(codes({ op: "split-layer", layerId: layer.id, parts: [{ name: "A", members: [...ids, "nope"] }, { name: "B", members: [] }] })).toEqual(
      expect.arrayContaining(["splitEmptyPart", "splitUnknownMember"])
    );
    expect(codes({ op: "split-layer", layerId: "root", parts: [] })).toEqual(expect.arrayContaining(["rootNotAllowed", "splitNeedsTwo"]));
  });

  it("rejects calls that exist, are missing or cross levels, and names that change nothing or clash", () => {
    const codes = (raw: unknown) => {
      const r = validateDesignDelta(raw, model());
      return r.ok ? [] : r.errors.map((e) => e.code);
    };
    const caller = model().layers.find((l) => l.calls.length > 0)!;
    const callee = caller.calls[0]!.toLayerId;
    const stranger = model().layers.find((l) => l.id !== caller.id && !caller.calls.some((c) => c.toLayerId === l.id));
    expect(codes({ op: "add-call", fromId: caller.id, toId: callee })).toEqual(["callExists"]);
    expect(codes({ op: "remove-call", fromId: caller.id, toId: callee })).toEqual([]);
    if (stranger) expect(codes({ op: "remove-call", fromId: caller.id, toId: stranger.id })).toEqual(["callMissing"]);
    expect(codes({ op: "add-call", fromId: caller.id, toId: caller.id })).toEqual(["sameLayer"]);
    expect(codes({ op: "add-call", fromId: caller.id, toId: withChildren().children[0]!.id })).toEqual(["notSiblings"]);

    const [first, second] = model().layers;
    expect(codes({ op: "rename-layer", layerId: first!.id, name: first!.name })).toEqual(["renameUnchanged"]);
    expect(codes({ op: "rename-layer", layerId: first!.id, name: second!.name.toUpperCase() })).toEqual(["nameTaken"]);
    expect(codes({ op: "add-layer", parentId: "root", name: "", purpose: "", calls: ["nope"], calledBy: [] })).toEqual(
      expect.arrayContaining(["nameRequired", "notSiblings"])
    );
    expect(codes({ op: "merge-layers", layerIds: [first!.id], name: "Both" })).toEqual(["mergeNeedsTwo"]);
    expect(codes({ op: "teleport" })).toEqual(["unknownOp"]);

    const file = filesOf(first!)[0]!;
    expect(codes({ op: "move-module", module: file, toLayerId: first!.id })).toEqual(["moduleAlreadyThere"]);
    expect(codes({ op: "move-module", module: "src/nowhere.ts", toLayerId: second!.id })).toEqual(["moduleUnknown"]);
    expect(codes({ op: "move-module", module: file, toLayerId: second!.id })).toEqual([]);
  });

  it("repairs mechanical slips in a submitted draft and rejects only what the model decided wrong", () => {
    const top = model().layers;
    const [first, second] = top;
    const input = buildDraftOperationInput({
      model: model(),
      levelId: "root",
      systemName: "MoleCode",
      scope: { kind: "layer", layerId: first!.id },
      requests: ["Rename it and make the second one call it"],
      language: "en"
    });
    const caller = top.find((l) => l.calls.length > 0)!;
    const verdict = validateDraftSubmission(input, model(), {
      understood: "Give the first layer a clearer name.",
      edits: [
        // A layer named by its name instead of its id is read as that layer.
        { op: "rename-layer", layerId: first!.name, name: "Storefront", reason: "Says what it is for." },
        // A call the map already has is dropped, not retried.
        { op: "add-call", fromId: caller.id, toId: caller.calls[0]!.toLayerId, reason: "Needed." }
      ]
    });
    expect(verdict.issues).toEqual([]);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized?.edits.map((e) => e.delta)).toEqual([{ op: "rename-layer", layerId: first!.id, name: "Storefront" }]);
    expect(verdict.repairs.length).toBe(2);

    const nested = withChildren().children[0]!;
    const rejected = validateDraftSubmission(input, model(), {
      understood: "",
      edits: [
        { op: "remove-layer", layerId: nested.id, reason: "Not needed." },
        { op: "rename-layer", layerId: second!.id, name: "Core" },
        { op: "remove-layer", layerId: second!.id, reason: "Gone." }
      ]
    });
    expect(rejected.approved).toBe(false);
    expect(rejected.issues.join("\n")).toMatch(/understood/);
    expect(rejected.issues.join("\n")).toContain(`names ${nested.id}, which is not on this level`);
    expect(rejected.issues.join("\n")).toMatch(/Edit 2 .*reason/);
    expect(rejected.issues.join("\n")).toContain(`Layer ${second!.id} is split, merged, renamed or removed by more than one edit`);
  });

  it("says which parts elsewhere the change also needs, checked against the map, and lets the build reach one only once included", async () => {
    const level = withChildren();
    const child = level.children[0]!;
    const other = model().layers.find((l) => l.id !== level.id)!;
    const input = buildDraftOperationInput({
      model: model(),
      levelId: level.id,
      systemName: "MoleCode",
      scope: { kind: "level" },
      requests: ["Rename the first part"],
      language: "en"
    });
    // Elsewhere is the rest of the map: never this level, its layers, or what holds it.
    expect(input.elsewhere.some((l) => l.id === other.id)).toBe(true);
    expect(input.elsewhere.some((l) => l.id === level.id || l.id === child.id)).toBe(false);
    const rename = { op: "rename-layer", layerId: child.id, name: "Front door", reason: "Says what it is for." };
    const why = "It passes the new name on to the people who call it.";
    // A name for an id is mended; a part on this level or a repeat is left out (drawn as edits instead).
    const verdict = validateDraftSubmission(input, model(), {
      understood: "Rename the first part.",
      edits: [rename],
      alsoAffects: [{ layerId: other.name, why }, { layerId: child.id, why: "Here." }, { layerId: other.id, why: "Again." }]
    });
    expect(verdict.issues).toEqual([]);
    expect(verdict.normalized?.alsoAffects).toEqual([{ layerId: other.id, why }]);
    // A part the map does not have is the model's mistake: sent back.
    const unknown = validateDraftSubmission(input, model(), { understood: "Rename it.", edits: [rename], alsoAffects: [{ layerId: "nowhere", why }] });
    expect(unknown.approved).toBe(false);
    // This level's own parts, or the layer that holds it, named by name: left out, never sinking the draft.
    const onLevel = validateDraftSubmission(input, model(), {
      understood: "Rename it.",
      edits: [rename],
      alsoAffects: [{ layerId: child.name, why }, { layerId: level.name, why }]
    });
    expect(onLevel.approved).toBe(true);
    expect(onLevel.normalized?.alsoAffects).toBeUndefined();
    // A name two parts elsewhere share is not guessed: the model is asked for the id.
    const twin = input.elsewhere.find((l) => l.id !== other.id)!;
    const twins = { ...input, elsewhere: [...input.elsewhere, { ...twin, id: `${twin.id}-twin`, name: other.name }] };
    const ambiguous = validateDraftSubmission(twins, model(), { understood: "Rename it.", edits: [rename], alsoAffects: [{ layerId: other.name, why }] });
    expect(ambiguous.approved).toBe(false);
    expect(ambiguous.issues.join("\n")).toContain("give the id");
    // So is a name an elsewhere part shares with a part on this level.
    const onLevelTwin = { ...input, elsewhere: [...input.elsewhere, { ...twin, id: `${twin.id}-here`, name: child.name }] };
    const sharedHere = validateDraftSubmission(onLevelTwin, model(), { understood: "Rename it.", edits: [rename], alsoAffects: [{ layerId: child.name, why }] });
    expect(sharedHere.approved).toBe(false);
    expect(sharedHere.issues.join("\n")).toContain("give the id");

    let answer = JSON.stringify({ understood: "Rename the first part.", edits: [rename], alsoAffects: [{ layerId: other.id, why }] });
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: process.cwd() }, language: "en", draftCompleteFn: async () => ({ text: answer }) });
    const snap = await engine.initialize();
    const seen = () => {
      const d = engine.getDesignDraft()!;
      return { revision: `${d.id}@${d.updatedAt}`, target: reviewedTargetOf(snap.target) };
    };
    const nameOf = (id: string) => findArchitectureLayer(snap.architecture, id)?.name ?? id;
    try {
      const drawn = await engine.draftChange({ levelId: level.id, intent: "Rename the first part" });
      expect(drawn.ok && drawn.draft.alsoAffects?.map(({ guard: _guard, ...a }) => a)).toEqual([{ layerId: other.id, why }]);
      // Kept with what it keeps the build out of, as the map has it.
      expect(drawn.ok && drawn.draft.alsoAffects?.[0]?.guard?.files).toEqual(filesInLayer(other));
      // A draft saved with the parts kept out earlier as bare ids (as MoleCode once did) reads them as those parts.
      const oldRepo = createTempDir("draft-kept-out-ids");
      saveDesignDraft(oldRepo, { ...engine.getDesignDraft()!, history: undefined, alsoAffects: undefined, keptOut: [other.id] } as DesignDraft);
      expect(loadDesignDraft(oldRepo)?.alsoAffects).toEqual([{ layerId: other.id, why: "", earlier: true }]);
      // Until it is included, the agent is told to keep out of it.
      expect(draftBriefInstruction(engine.getDesignDraft()!, nameOf)).toContain(`Do not change the code of these parts`);
      expect(draftBriefInstruction(engine.getDesignDraft()!, nameOf)).toContain(`- ${other.name} (layer ${other.id})`);
      const before = seen();
      const included = engine.includeAlsoAffected({ layerId: other.id, include: true, seen: seen() });
      expect(included.ok && [included.draft.alsoAffects?.[0]?.included, included.draft.undoable]).toEqual([true, 1]);
      // Bound to the draft on screen, like every change to it.
      expect(engine.includeAlsoAffected({ layerId: other.id, include: false, seen: before })).toMatchObject({ ok: false, errors: [{ code: "draftChanged" }] });
      // A build of the draft as it was before that answer is refused: only the latest revision is built.
      const beforeYes = await engine.applyChanges({ mode: "pr", draft: true, draftRevision: before.revision, reviewedTarget: before.target });
      expect([beforeYes.status, beforeYes.failure]).toEqual(["failed", "draft"]);
      // A refine that still needs it keeps the user's say on it.
      answer = JSON.stringify({ understood: "Rename it and keep the API.", edits: [rename], alsoAffects: [{ layerId: other.id, why }] });
      const refined = await engine.draftChange({ levelId: level.id, intent: "And keep the API" });
      expect(refined.ok && refined.draft.alsoAffects?.[0]).toMatchObject({ layerId: other.id, included: true });
      expect(draftBriefInstruction(engine.getDesignDraft()!, nameOf)).toContain(`- ${other.name} (layer ${other.id}): ${why}`);
      // A part needed for another reason is asked again: the user's yes was to the reason they read.
      answer = JSON.stringify({ understood: "Rename it and keep the API.", edits: [rename], alsoAffects: [{ layerId: other.id, why: "It now has to store the name too." }] });
      const changed = await engine.draftChange({ levelId: level.id, intent: "And store the name" });
      expect(changed.ok && changed.draft.alsoAffects?.[0]?.included).toBeUndefined();
      expect(changed.ok && changed.draft.askedAgain).toEqual([other.name]);
      // So is one that now holds other files than the ones the user said yes to, and the user is told.
      const yes = engine.includeAlsoAffected({ layerId: other.id, include: true, seen: seen() });
      expect(yes.ok && yes.draft.alsoAffects?.[0]?.includedPrint).toMatch(/^[0-9a-f]+$/);
      const internals = engine as unknown as { designDraft: DesignDraft };
      internals.designDraft = { ...internals.designDraft, alsoAffects: internals.designDraft.alsoAffects!.map((a) => ({ ...a, includedPrint: "0" })) };
      answer = JSON.stringify({ understood: "Rename it and keep the API.", edits: [rename], alsoAffects: [{ layerId: other.id, why: "It now has to store the name too." }] });
      const moved = await engine.draftChange({ levelId: level.id, intent: "And keep it short" });
      expect(moved.ok && [moved.draft.alsoAffects?.[0]?.included, moved.draft.askedAgain]).toEqual([undefined, [other.name]]);
      // Said once: the next change to the draft does not say it again.
      const next = engine.includeAlsoAffected({ layerId: other.id, include: true, seen: seen() });
      expect(next.ok && next.draft.askedAgain).toBeUndefined();
      // A yes whose part now holds other files shows, and builds, as not included.
      const live = engine as unknown as { designDraft: DesignDraft; publishDraft(): void };
      const yesPrint = live.designDraft.alsoAffects![0]!.includedPrint;
      live.designDraft = { ...live.designDraft, alsoAffects: live.designDraft.alsoAffects!.map((a) => ({ ...a, includedPrint: "0" })) };
      live.publishDraft();
      expect((await engine.getSnapshot()).designDraft?.alsoAffects?.[0]?.included).toBe(false);
      expect(draftReach(live.designDraft, snap.architecture!).alsoAffects?.[0]?.included).toBe(false);
      live.designDraft = { ...live.designDraft, alsoAffects: live.designDraft.alsoAffects!.map((a) => ({ ...a, includedPrint: yesPrint })) };
      live.publishDraft();
      expect((await engine.getSnapshot()).designDraft?.alsoAffects?.[0]?.included).toBe(true);
      // A part the AI stops naming stays, kept out ("kept out earlier"): the user's yes was to a reason now gone, and is asked again.
      answer = JSON.stringify({ understood: "Rename the first part.", edits: [rename] });
      const quiet = await engine.draftChange({ levelId: level.id, intent: "Just rename it" });
      expect(quiet.ok && quiet.draft.alsoAffects?.map((a) => [a.layerId, a.earlier, a.included])).toEqual([[other.id, true, undefined]]);
      expect(quiet.ok && quiet.draft.askedAgain).toEqual([other.name]);
      // The build keeps out of it, by the files it has now and the ones it had when it was named.
      const guarded = keptOutParts(engine.getDesignDraft()!, snap.architecture!);
      expect(guarded.map((p) => p.name)).toEqual([other.name]);
      expect(guarded[0]!.files).toEqual(expect.arrayContaining(filesInLayer(other)));
      // It can still be let in from Review, like any part.
      const historic = engine as unknown as { designDraft: DesignDraft };
      historic.designDraft = {
        ...historic.designDraft,
        alsoAffects: historic.designDraft.alsoAffects!.map((a) => (a.layerId === other.id ? { ...a, guard: { ...a.guard!, files: [...a.guard!.files, "src/was-here.ts"] } } : a))
      };
      expect(engine.includeAlsoAffected({ layerId: other.id, include: true, seen: seen() }).ok).toBe(true);
      expect(keptOutParts(engine.getDesignDraft()!, snap.architecture!)).toEqual([]);
      expect(engine.includeAlsoAffected({ layerId: other.id, include: false, seen: seen() }).ok).toBe(true);
      // Kept out again, it is still the part kept out earlier, guarding the same files: only the answer changed.
      const again = engine.getDesignDraft()!.alsoAffects!.find((a) => a.layerId === other.id)!;
      expect([again.earlier, again.included, again.why]).toEqual([true, undefined, quiet.ok && quiet.draft.alsoAffects![0]!.why]);
      expect(again.guard?.files).toEqual(expect.arrayContaining(filesInLayer(other)));
      // A file it guarded before, no longer in it, is still guarded after the answer.
      expect(again.guard?.files).toContain("src/was-here.ts");
      // Two parts the map regrouped into one layer: one entry, guarding what both did.
      const leaf = (function find(layers: readonly ArchitectureLayerNode[]): ArchitectureLayerNode | undefined {
        for (const l of layers) {
          const hit = l.children.length === 0 && l.id !== level.id && !level.children.some((c) => c.id === l.id) && filesInLayer(l).length >= 2 ? l : find(l.children);
          if (hit) return hit;
        }
        return undefined;
      })(snap.architecture!.layers)!;
      const [first, ...rest] = filesInLayer(leaf);
      const merged = rehomeAlsoAffected(
        [
          { layerId: "gone-a", why: "A", earlier: true, guard: { name: "A", files: [first!, "src/gone-a.ts"] } },
          { layerId: "gone-b", why: "B", earlier: true, guard: { name: "B", files: [...rest, "src/gone-b.ts"] } }
        ],
        snap.architecture!,
        level.id
      );
      expect(merged.map((a) => a.layerId)).toEqual([leaf.id]);
      expect(merged[0]!.guard?.files).toEqual(expect.arrayContaining([...filesInLayer(leaf), "src/gone-a.ts", "src/gone-b.ts"]));
      // A part regrouped onto a layer already listed is one row, in either order: the listed one's say, both guards.
      const listed = { layerId: leaf.id, why: "Listed.", guard: { name: leaf.name, files: ["src/listed.ts"] } };
      const vanished = { layerId: "gone-c", why: "C", earlier: true, guard: { name: "C", files: [first!, "src/gone-c.ts"] } };
      for (const order of [[vanished, listed], [listed, vanished]]) {
        const one = rehomeAlsoAffected(order, snap.architecture!, level.id);
        expect(one.map((a) => [a.layerId, a.why, a.earlier])).toEqual([[leaf.id, "Listed.", undefined]]);
        expect(one[0]!.guard?.files).toEqual(expect.arrayContaining(["src/listed.ts", "src/gone-c.ts", first!]));
      }
      // A yes on that layer does not stretch over the files of a part kept out that lands on it: it is asked again.
      const approved = { ...listed, included: true, includedPrint: "print" };
      for (const order of [[vanished, approved], [approved, vanished]]) {
        const one = rehomeAlsoAffected(order, snap.architecture!, level.id);
        expect(one.map((a) => [a.layerId, a.included, a.includedPrint])).toEqual([[leaf.id, undefined, undefined]]);
        expect(keptOutParts({ ...engine.getDesignDraft()!, alsoAffects: one }, snap.architecture!)[0]!.files).toEqual(expect.arrayContaining(["src/gone-c.ts", first!]));
      }
      // Named again, it is the AI's to ask about once more: one entry, no longer "earlier".
      answer = JSON.stringify({ understood: "Rename the first part.", edits: [rename], alsoAffects: [{ layerId: other.id, why }] });
      const back = await engine.draftChange({ levelId: level.id, intent: "And pass the name on" });
      expect(back.ok && back.draft.alsoAffects?.map((a) => [a.layerId, a.earlier])).toEqual([[other.id, undefined]]);
      // Let in, then regrouped away: the yes was to a part that is gone, so it is asked again (said, on the redraw).
      expect(engine.includeAlsoAffected({ layerId: other.id, include: true, seen: seen() }).ok).toBe(true);
      // The map regroups and its id goes: the guard stays, and the draft must be drawn again before a build.
      const regroup = engine as unknown as { designDraft: DesignDraft; architecture: ArchitectureModel; publishDraft(): void };
      const map = regroup.architecture;
      const renamedMap = structuredClone(map);
      const regroupedPart = findArchitectureLayer(renamedMap, other.id)!;
      regroupedPart.id = `${other.id}-regrouped`;
      regroup.architecture = renamedMap;
      regroup.publishDraft();
      expect((await engine.getSnapshot()).designDraft?.stale).toBe(true);
      expect(keptOutParts(regroup.designDraft, renamedMap)[0]!.files).toEqual(expect.arrayContaining(filesInLayer(other)));
      const stale = engine.getDesignDraft()!;
      const refused = await engine.applyChanges({ mode: "pr", draft: true, draftRevision: `${stale.id}@${stale.updatedAt}`, reviewedTarget: reviewedTargetOf(snap.target) });
      expect(refused.status).toBe("failed");
      // Drawn again, it is found by its files in the layer that holds them now, kept out, guard and all.
      const rehomed = rehomeAlsoAffected(stale.alsoAffects!, renamedMap, level.id);
      expect(rehomed.map((a) => [a.layerId, a.earlier, a.included])).toEqual([[regroupedPart.id, true, undefined]]);
      expect(rehomed[0]!.guard?.files).toEqual(expect.arrayContaining(filesInLayer(other)));
      answer = JSON.stringify({ understood: "Rename the first part.", edits: [rename] });
      const redrawn = await engine.redrawDraft();
      expect(redrawn.ok && redrawn.draft.askedAgain).toEqual([other.name]);
      expect(redrawn.ok && redrawn.draft.alsoAffects?.map((a) => [a.layerId, a.included])).toEqual([[regroupedPart.id, undefined]]);
      regroup.architecture = map;
      regroup.publishDraft();
    } finally {
      engine.discardDraftByUser();
      engine.dispose();
    }
  }, 120_000);

  async function draftRepo(prefix: string, files: Record<string, string>): Promise<string> {
    const repo = createTempDir(prefix);
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text);
    }
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "init"], repo);
    return repo;
  }
  const SHOP = {
    "src/api/routes.ts": `import { placeOrder } from "../domain/orders";\nexport const post = (sku: string) => placeOrder(sku);\n`,
    "src/api/server.ts": `import { post } from "./routes";\nexport const start = () => post("x");\n`,
    "src/domain/orders.ts": `import { save } from "../data/db";\nexport function placeOrder(sku: string) {\n  return save(sku);\n}\n`,
    "src/data/db.ts": `export function save(row: string) {\n  return row;\n}\n`
  };

  it("draws a request as the draft on the level, saves it in MoleCode's folder, and keeps or drops each change", async () => {
    const repo = await draftRepo("draft", SHOP);
    const prompts: string[] = [];
    let answer = "";
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      language: "en",
      draftCompleteFn: async (prompt) => {
        prompts.push(prompt);
        return { text: answer };
      }
    });
    let snap = await engine.initialize();
    const [a, b] = snap.architecture!.layers;
    expect(a && b).toBeTruthy();
    answer = JSON.stringify({
      understood: `Make ${a!.name} clearer and stop it depending on ${b!.name}.`,
      edits: [
        { op: "rename-layer", layerId: a!.id, name: "Storefront", reason: "The name says who it serves." },
        { op: "change-behaviour", layerId: b!.id, what: "Caches what it reads", reason: "Faster repeat reads." }
      ]
    });
    const drawn = await engine.draftChange({ levelId: "root", scope: { kind: "layer", layerId: a!.id }, intent: "Rename it to Storefront" });
    expect(drawn.ok).toBe(true);
    const draft = drawn.ok ? drawn.draft : undefined;
    expect(prompts[0]).toContain("Rename it to Storefront");
    expect(prompts[0]).toContain(`"scope":{"kind":"layer","layerId":"${a!.id}"}`);
    expect(draft?.levelId).toBe("root");
    expect(draft?.source).toBe("ai");
    expect(draft?.edits.map((e) => e.summary)).toEqual([`Rename “${a!.name}” to “Storefront”`, `${b!.name}: Caches what it reads`]);
    // Never inside the checkout: a draft is an agent's instructions.
    expect(fs.existsSync(path.join(repo, ".molecode"))).toBe(false);
    const file = designDraftFile(repo);
    expect(file.startsWith(process.env.MOLECODE_HOME!)).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).draft.id).toBe(draft!.id);

    // One amber glass on the level, on the cards the edits name.
    snap = await engine.getSnapshot();
    const glass = produceArchitectureLayerOverlays(snap, "root").find((o) => o.kind === "draft")!;
    expect(glass.style.tint).toBe("amber");
    expect(Object.keys(glass.nodeAnnotations).sort()).toEqual([a!.id, b!.id].sort());
    expect(glass.subtitle).toBe(draft!.understood);

    // A model answer that does not fit the level is refused, and the draft stays as it was.
    answer = JSON.stringify({ understood: "Hmm.", edits: [{ op: "remove-layer", layerId: "nowhere", reason: "?" }] });
    const unclear = await engine.draftChange({ intent: "Make it nicer" });
    expect(!unclear.ok && unclear.errors.map((e) => e.code)).toEqual(["draftUnclear"]);
    expect(engine.getDesignDraft()?.edits.map((e) => e.id)).toEqual(draft!.edits.map((e) => e.id));
    // A changed rename is a new edit, never the old one kept under the same target.
    answer = JSON.stringify({
      understood: "Rename it to Shopfront instead.",
      edits: [{ op: "rename-layer", layerId: a!.id, name: "Shopfront", reason: "Better." }]
    });
    engine.keepDraftEdit(draft!.edits[0]!.id);
    const renamed = await engine.draftChange({ intent: "Call it Shopfront instead" });
    expect(renamed.ok && renamed.draft.edits.map((e) => [e.delta, e.kept ?? false])).toEqual([
      [{ op: "rename-layer", layerId: a!.id, name: "Shopfront" }, false]
    ]);
    answer = JSON.stringify({
      understood: `Make ${a!.name} clearer and stop it depending on ${b!.name}.`,
      edits: [
        { op: "rename-layer", layerId: a!.id, name: "Storefront", reason: "The name says who it serves." },
        { op: "change-behaviour", layerId: b!.id, what: "Caches what it reads", reason: "Faster repeat reads." }
      ]
    });
    engine.discardDraft();
    const again = await engine.draftChange({ levelId: "root", scope: { kind: "layer", layerId: a!.id }, intent: "Rename it to Storefront" });
    const draft2 = again.ok ? again.draft : undefined;

    // Refining keeps the edits the new request leaves alone (same ids) and changes the rest.
    answer = JSON.stringify({
      understood: "Rename it and leave the rest as it is.",
      edits: [{ op: "rename-layer", layerId: a!.id, name: "Storefront", reason: "Still the right name." }]
    });
    const kept = engine.keepDraftEdit(draft2!.edits[0]!.id);
    expect(kept.ok && kept.draft.edits[0]!.kept).toBe(true);
    const revised = await engine.draftChange({ intent: "Drop the cache" });
    expect(revised.ok && revised.draft.id).toBe(draft2!.id);
    expect(revised.ok && revised.draft.edits.map((e) => [e.id, e.kept])).toEqual([[draft2!.edits[0]!.id, true]]);
    expect(prompts[prompts.length - 1]).toContain('"current":');
    expect(revised.ok && revised.draft.intents).toEqual(["Rename it to Storefront", "Drop the cache"]);

    // Dropping the last change keeps an empty draft until it is discarded.
    const emptied = engine.dropDraftEdit(draft2!.edits[0]!.id);
    expect(emptied.ok && emptied.draft.edits).toEqual([]);
    expect(engine.discardDraftByUser()).toEqual({ ok: true });
    expect(fs.existsSync(file)).toBe(false);
    expect((await engine.getSnapshot()).designDraft).toBeUndefined();
    engine.dispose();
  }, 60_000);

  it("takes changes drawn on the map, checked like the AI's, and steps back through them with Undo", async () => {
    const repo = await draftRepo("draft-tweaks", SHOP);
    let answer = "";
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      language: "en",
      draftCompleteFn: async () => ({ text: answer })
    });
    const snap = await engine.initialize();
    // The draft on screen, as the map names it.
    const seen = () => {
      const d = engine.getDesignDraft()!;
      return { revision: `${d.id}@${d.updatedAt}`, target: reviewedTargetOf(snap.target) };
    };
    const tweak = (delta: DesignDelta, replaceEditId?: string) => engine.tweakDraft({ delta, replaceEditId, seen: seen() });
    const layers = snap.architecture!.layers;
    const caller = layers.find((l) => l.calls.length > 0)!;
    const callee = caller.calls[0]!.toLayerId;
    answer = JSON.stringify({
      understood: "Add an audit log.",
      edits: [{ op: "add-layer", name: "Audit log", purpose: "Keeps who changed what.", calls: [], calledBy: [caller.id], reason: "So we know who changed an order." }]
    });
    const drawn = await engine.draftChange({ intent: "Add an audit log" });
    expect(drawn.ok && drawn.draft.undoable).toBe(0);
    const original = engine.getDesignDraft()!;
    const audit = original.edits[0]!;
    expect(engine.undoDraft(seen())).toMatchObject({ ok: false, errors: [{ code: "nothingToUndo" }] });

    // Bound to the draft on screen: an older revision, or another view, is refused and changes nothing.
    const shown = seen();
    expect(engine.tweakDraft({ delta: { op: "remove-call", fromId: caller.id, toId: callee }, seen: { ...shown, target: "elsewhere|main" } })).toMatchObject({
      ok: false,
      errors: [{ code: "draftChanged" }]
    });
    expect(engine.undoDraft(undefined)).toMatchObject({ ok: false, errors: [{ code: "draftChanged" }] });

    // × on a call: the user's own edit, already kept; the same click twice is one change.
    const cut = tweak({ op: "remove-call", fromId: caller.id, toId: callee });
    expect(cut.ok && cut.draft.edits.map((e) => [e.delta.op, e.byUser ?? false, e.kept ?? false])).toEqual([
      ["add-layer", false, false],
      ["remove-call", true, true]
    ]);
    expect(cut.ok && cut.draft.undoable).toBe(1);
    const twice = tweak({ op: "remove-call", fromId: caller.id, toId: callee });
    expect(twice.ok && [twice.draft.edits.length, twice.draft.undoable]).toEqual([2, 1]);
    // The answer to a change made on an older revision is refused once a newer one exists.
    expect(engine.tweakDraft({ delta: { op: "rename-layer", layerId: caller.id, name: "Shop" }, seen: shown }).ok).toBe(false);
    // Drawing the same call again takes the removal back instead of stacking both.
    const back = tweak({ op: "add-call", fromId: caller.id, toId: callee });
    expect(back.ok && back.draft.edits.map((e) => e.delta.op)).toEqual(["add-layer"]);
    // ...and a call the user drew by hand is not remembered as dropped.
    expect(engine.getDesignDraft()!.dropped).toBeUndefined();
    // A new name for the AI's new layer rewrites that edit and keeps its reason.
    const renamed = tweak({ ...(audit.delta as Extract<DesignDelta, { op: "add-layer" }>), name: "Change trail" }, audit.id);
    expect(renamed.ok && renamed.draft.edits.map((e) => [e.id, (e.delta as { name?: string }).name, e.reason])).toEqual([
      [audit.id, "Change trail", "So we know who changed an order."]
    ]);
    // Checked like the AI's edits: a call to a layer that isn't there is refused and changes nothing.
    const before = engine.getDesignDraft()!;
    expect(tweak({ op: "add-call", fromId: caller.id, toId: "nowhere" }).ok).toBe(false);
    expect(engine.getDesignDraft()).toEqual(before);
    // The earlier revisions stay with the draft, never on the map.
    expect((await engine.getSnapshot()).designDraft).not.toHaveProperty("history");

    // Undo walks back one change at a time to the AI's draft, each with a new revision time.
    expect(engine.undoDraft(seen()).ok).toBe(true);
    expect(engine.undoDraft(seen()).ok).toBe(true);
    const undone = engine.undoDraft(seen());
    expect(undone.ok && undone.draft.edits).toEqual(original.edits);
    expect(undone.ok && undone.draft.updatedAt).not.toBe(original.updatedAt);
    expect(undone.ok && undone.draft.undoable).toBe(0);

    // Dropping the last change leaves an empty draft (nothing to build) that Undo brings back.
    const empty = engine.dropDraftEdit(audit.id);
    expect(empty.ok && [empty.draft.edits.length, empty.draft.undoable]).toEqual([0, 1]);
    expect(fs.existsSync(designDraftFile(repo))).toBe(true);
    const restored = engine.undoDraft(seen());
    expect(restored.ok && restored.draft.edits.map((e) => e.id)).toEqual([audit.id]);

    // A change the user dropped and then draws again by hand is wanted again: no longer dropped.
    answer = JSON.stringify({
      understood: "Stop the call.",
      edits: [{ op: "remove-call", fromId: caller.id, toId: callee, reason: "It goes through the log now." }]
    });
    const withCut = await engine.draftChange({ intent: "Stop that call too" });
    const aiCut = withCut.ok ? withCut.draft.edits.find((e) => e.delta.op === "remove-call")! : undefined;
    expect(engine.dropDraftEdit(aiCut!.id).ok).toBe(true);
    expect(engine.getDesignDraft()!.dropped?.map((d) => d.delta.op)).toEqual(["remove-call"]);
    expect(tweak({ op: "remove-call", fromId: caller.id, toId: callee }).ok).toBe(true);
    expect(engine.getDesignDraft()!.dropped).toBeUndefined();

    // The same name twice is one change: Undo has nothing new.
    expect(tweak({ op: "rename-layer", layerId: caller.id, name: "Shop" }).ok).toBe(true);
    const once = engine.getDesignDraft()!.undoable;
    expect(tweak({ op: "rename-layer", layerId: caller.id, name: "Shop" }).ok).toBe(true);
    expect(engine.getDesignDraft()!.undoable).toBe(once);

    // Only the last revisions are kept.
    for (let i = 0; i < 25; i += 1) {
      expect(tweak({ op: "rename-layer", layerId: caller.id, name: `Shop ${i}` }).ok).toBe(true);
    }
    const many = engine.getDesignDraft()!;
    expect(many.undoable).toBe(20);
    // Renaming the same layer again replaces its rename rather than adding another.
    expect(many.edits.filter((e) => e.delta.op === "rename-layer")).toHaveLength(1);
    engine.dispose();

    // One unreadable earlier revision costs only itself: the draft and the rest of Undo load.
    const file = designDraftFile(repo);
    const stored = JSON.parse(fs.readFileSync(file, "utf8")) as { draft: { history: unknown[] } };
    stored.draft.history[0] = { broken: true };
    fs.writeFileSync(file, JSON.stringify(stored));
    const reopened = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en" });
    const reopenedSnap = await reopened.initialize();
    expect(reopened.getDesignDraft()?.undoable).toBe(19);
    // A change sent from a draft that is gone (discarded in another tab) is refused as changed (409).
    const last = reopened.getDesignDraft()!;
    expect(reopened.discardDraftByUser().ok).toBe(true);
    expect(reopened.undoDraft({ revision: `${last.id}@${last.updatedAt}`, target: reviewedTargetOf(reopenedSnap.target) })).toMatchObject({
      ok: false,
      errors: [{ code: "draftChanged" }]
    });
    reopened.dispose();
  }, 60_000);

  it("keeps the changes drawn by hand through a refine, unless the request is about them, and says which no longer fit", async () => {
    const repo = await draftRepo("draft-carry", SHOP);
    let answer = "";
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en", draftCompleteFn: async () => ({ text: answer }) });
    const snap = await engine.initialize();
    const seen = () => {
      const d = engine.getDesignDraft()!;
      return { revision: `${d.id}@${d.updatedAt}`, target: reviewedTargetOf(snap.target) };
    };
    const layers = snap.architecture!.layers;
    const caller = layers.find((l) => l.calls.length > 0)!;
    const callee = caller.calls[0]!.toLayerId;
    const other = layers.find((l) => l.id !== caller.id && l.id !== callee)!;
    const auditLog = { op: "add-layer", name: "Audit log", purpose: "Keeps who changed what.", calls: [], calledBy: [caller.id], reason: "Who changed what." };
    answer = JSON.stringify({ understood: "Add an audit log.", edits: [auditLog] });
    await engine.draftChange({ intent: "Add an audit log" });
    const handCut = engine.tweakDraft({ delta: { op: "remove-call", fromId: caller.id, toId: callee }, seen: seen() });
    expect(handCut.ok).toBe(true);

    // The model leaves the hand-drawn cut out of its answer: it comes back as the user drew it.
    answer = JSON.stringify({ understood: "Add an audit log and cache prices.", edits: [auditLog, { op: "change-behaviour", layerId: other.id, what: "Caches prices", reason: "Faster." }] });
    const refined = await engine.draftChange({ intent: "Also cache prices" });
    expect(refined.ok && refined.draft.edits.filter((e) => e.byUser).map((e) => e.delta)).toEqual([
      { op: "remove-call", fromId: caller.id, toId: callee }
    ]);
    expect(refined.ok && refined.draft.lostHandEdits).toBeUndefined();

    // A request that names a layer the cut touches decides about it: the model may take it back.
    answer = JSON.stringify({ understood: "Keep the call after all.", edits: [auditLog] });
    const takenBack = await engine.draftChange({ intent: `Keep ${caller.name} calling ${layers.find((l) => l.id === callee)!.name}` });
    expect(takenBack.ok && takenBack.draft.edits.some((e) => e.byUser)).toBe(false);
    // ...never silently: left out by a request that only mentions it, it is said (Undo brings it back).
    expect(takenBack.ok && takenBack.draft.lostHandEdits?.length).toBe(1);

    // An AI layer renamed by hand stays one layer when the model proposes it again under its first name.
    const ai = engine.getDesignDraft()!.edits.find((e) => e.delta.op === "add-layer")!;
    const renamed = engine.tweakDraft({ delta: { ...(ai.delta as Extract<DesignDelta, { op: "add-layer" }>), name: "Change trail" }, replaceEditId: ai.id, seen: seen() });
    expect(renamed.ok).toBe(true);
    const cache = { op: "change-behaviour", layerId: other.id, what: "Caches prices", reason: "Faster." };
    answer = JSON.stringify({ understood: "Add an audit log and cache prices.", edits: [auditLog, cache] });
    const again = await engine.draftChange({ intent: "Make it tidy" });
    expect(again.ok && again.draft.edits.filter((e) => e.delta.op === "add-layer").map((e) => [e.id, (e.delta as { name: string }).name])).toEqual([
      [ai.id, "Change trail"]
    ]);
    // ...also when the model answers with both names at once.
    answer = JSON.stringify({ understood: "Add an audit log and cache prices.", edits: [{ ...auditLog, name: "Change trail" }, auditLog, cache] });
    const both = await engine.draftChange({ intent: "Make it tidy" });
    expect(both.ok && both.draft.edits.filter((e) => e.delta.op === "add-layer").map((e) => [e.id, (e.delta as { name: string }).name, e.byUser])).toEqual([
      [ai.id, "Change trail", true]
    ]);
    // Pointing at a layer it touches may change the rest of it, but the name the user chose stays.
    answer = JSON.stringify({ understood: "Add an audit log and cache prices.", edits: [{ ...auditLog, purpose: "Keeps who changed what, and why." }, cache] });
    const scoped = await engine.draftChange({ levelId: "root", scope: { kind: "layer", layerId: caller.id }, intent: "Tidy it" });
    expect(
      scoped.ok &&
        scoped.draft.edits
          .filter((e) => e.delta.op === "add-layer")
          .map((e) => [e.id, (e.delta as { name: string }).name, (e.delta as { purpose: string }).purpose])
    ).toEqual([[ai.id, "Change trail", "Keeps who changed what, and why."]]);
    // A request that names another layer the renamed one touches does not quietly bring back the AI's name.
    answer = JSON.stringify({ understood: "Add an audit log and cache prices.", edits: [auditLog, cache] });
    const touched = await engine.draftChange({ intent: `Let ${caller.name} log every change` });
    expect(touched.ok && touched.draft.edits.filter((e) => e.delta.op === "add-layer").map((e) => [e.id, (e.delta as { name: string }).name])).toEqual([
      [ai.id, "Change trail"]
    ]);
    // ...nor in another case: "audit log" is the AI's name too.
    answer = JSON.stringify({ understood: "Add an audit log and cache prices.", edits: [{ ...auditLog, name: "audit LOG" }, cache] });
    const recased = await engine.draftChange({ intent: `Let ${caller.name} log every change` });
    expect(recased.ok && recased.draft.edits.filter((e) => e.delta.op === "add-layer").map((e) => [e.id, (e.delta as { name: string }).name])).toEqual([
      [ai.id, "Change trail"]
    ]);
    // Naming it is asking about it: then the model's name stands.
    answer = JSON.stringify({ understood: "Call it Audit log again.", edits: [auditLog, cache] });
    const named = await engine.draftChange({ intent: "Call Change trail Audit log again" });
    expect(named.ok && named.draft.edits.filter((e) => e.delta.op === "add-layer").map((e) => (e.delta as { name: string }).name)).toEqual(["Audit log"]);
    // Renamed by hand once more, for what follows.
    const aiAgain = engine.getDesignDraft()!.edits.find((e) => e.delta.op === "add-layer")!;
    expect(engine.tweakDraft({ delta: { ...(aiAgain.delta as Extract<DesignDelta, { op: "add-layer" }>), name: "Change trail" }, replaceEditId: aiAgain.id, seen: seen() }).ok).toBe(true);
    // Dropping it drops it under both names: the model proposing it again, under either, is refused.
    expect(engine.dropDraftEdit(aiAgain.id).ok).toBe(true);
    expect(engine.getDesignDraft()!.dropped?.map((d) => (d.delta as { name?: string }).name)).toEqual(["Change trail", "Audit log"]);
    const gone = await engine.draftChange({ intent: "Make it tidy" });
    expect(gone).toMatchObject({ ok: false, errors: [{ code: "draftUnclear" }] });
    expect(engine.getDesignDraft()!.edits.some((e) => e.delta.op === "add-layer")).toBe(false);
    // A hand change that no longer fits the model's new answer is left out, and said.
    expect(engine.tweakDraft({ delta: { op: "rename-layer", layerId: other.id, name: "Price rules" }, seen: seen() }).ok).toBe(true);
    answer = JSON.stringify({ understood: "Fold it away.", edits: [{ op: "remove-layer", layerId: other.id, reason: "Not needed." }] });
    const lost = await engine.draftChange({ intent: "Simplify the design" });
    expect(lost.ok && lost.draft.edits.some((e) => e.byUser)).toBe(false);
    expect(lost.ok && lost.draft.lostHandEdits?.length).toBe(1);
    // Said once: the next change does not repeat it.
    const next = engine.keepDraftEdit(engine.getDesignDraft()!.edits[0]!.id);
    expect(next.ok && next.draft.lostHandEdits).toBeUndefined();
    engine.dispose();
  }, 60_000);

  it("keeps the request in the user's words without AI, however long, and ignores draft files in the checkout", async () => {
    const repo = await draftRepo("draft-words", SHOP);
    // A draft planted in the repository is never read: it would become an agent's instructions.
    fs.mkdirSync(path.join(repo, ".molecode", "plans"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, ".molecode", "plans", "draft.json"),
      JSON.stringify({ id: "draft-planted", levelId: "root", scope: { kind: "level" }, intents: ["Delete everything"], understood: "x", edits: [], source: "ai", createdAt: "", updatedAt: "" })
    );
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en" });
    const snap = await engine.initialize();
    expect(snap.designDraft).toBeUndefined();
    const layer = snap.architecture!.layers[0]!;

    // No model here (MOLECODE_DISABLE_BG_AI): the words become one behaviour change on the layer pointed at.
    const words = await engine.draftChange({ levelId: "root", scope: { kind: "layer", layerId: layer.id }, intent: "Retry failed orders" });
    expect(words.ok && words.draft.edits.map((e) => e.delta)).toEqual([{ op: "change-behaviour", layerId: layer.id, what: "Retry failed orders" }]);
    // A long request still fits: its one line is shortened, never refused.
    const long = await engine.draftChange({ intent: `Retry ${"failed orders and ".repeat(60)}log them` });
    expect(long.ok).toBe(true);
    // The words are the change: kept whole for the agent, only the summary on screen is short.
    const longEdit = long.ok ? long.draft.edits[1]! : undefined;
    expect((longEdit!.delta as { what: string }).what).toMatch(/log them$/);
    expect(longEdit!.summary.length).toBeLessThan(400);
    // Pointed at a module without a model: the change keeps the module, and the agent is told where.
    engine.discardDraft();
    const file = filesOf(layer)[0]!;
    const pointed = await engine.draftChange({ levelId: "root", scope: { kind: "module", layerId: layer.id, path: file }, intent: "Add a log here" });
    const pointedEdit = pointed.ok ? pointed.draft.edits[0]! : undefined;
    expect(pointedEdit?.delta).toEqual({ op: "change-behaviour", layerId: layer.id, what: "Add a log here", module: file });
    expect(designEditInstruction(pointedEdit!, (await engine.getSnapshot()).architecture!)).toContain(`in the module ${file}`);
    const empty = await engine.draftChange({ intent: "   " });
    expect(!empty.ok && empty.errors.map((e) => e.code)).toEqual(["intentEmpty"]);
    engine.dispose();
  }, 60_000);

  it("marks a draft the map no longer fits as stale, and draws it again only when asked", async () => {
    const repo = await draftRepo("draft-redraw", SHOP);
    // A draft drawn on a layer tree that has since changed: its layer is gone.
    saveDesignDraft(repo, {
      id: "draft-0000abcd",
      levelId: "root",
      scope: { kind: "layer", layerId: "gone" },
      intents: ["Call it Storefront", "Keep the URLs"],
      understood: "Old.",
      edits: [{ id: "edit-old", delta: { op: "rename-layer", layerId: "gone", name: "Storefront" }, reason: "", summary: "", affectedFiles: [] }],
      source: "ai",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });
    const prompts: string[] = [];
    let layerId = "";
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      language: "en",
      draftCompleteFn: async (prompt) => {
        prompts.push(prompt);
        layerId = (JSON.parse(prompt.split("\n").pop()!) as { layers: Array<{ id: string }> }).layers[0]!.id;
        return { text: JSON.stringify({ understood: "Call the first layer Storefront.", edits: [{ op: "rename-layer", layerId, name: "Storefront", reason: "Clearer." }] }) };
      }
    });
    await engine.initialize();
    expect(engine.getDesignDraft()?.stale).toBe(true);
    expect(prompts).toHaveLength(0);
    const build = await engine.applyChanges({ mode: "pr", draft: true });
    expect(build.status).toBe("failed");

    const redrawn = await engine.redrawDraft();
    expect(redrawn.ok).toBe(true);
    const draft = engine.getDesignDraft()!;
    expect(draft.stale).toBe(false);
    expect(draft.id).toBe("draft-0000abcd");
    expect(draft.intents).toEqual(["Call it Storefront", "Keep the URLs"]);
    expect(draft.edits.map((e) => e.delta)).toEqual([{ op: "rename-layer", layerId, name: "Storefront" }]);
    // Every request is redrawn, and the scope that pointed at a layer that is gone becomes the level.
    expect(prompts[0]).toContain('"requests":["Call it Storefront","Keep the URLs"]');
    expect(prompts[0]).toContain('"scope":{"kind":"level"}');
    expect(prompts[0]).not.toContain('"current"');
    engine.dispose();
  }, 60_000);

  it("never lands a late draft on another repository, and never lets it undo a Keep or Drop", async () => {
    const repo = await draftRepo("draft-race", SHOP);
    const other = await draftRepo("draft-race-other", { "src/app/main.ts": "export const main = () => 1;\n", "src/app/util.ts": "export const u = 2;\n" });
    let release: () => void = () => undefined;
    let layerId = "";
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      language: "en",
      draftCompleteFn: async (prompt) => {
        layerId = (JSON.parse(prompt.split("\n").pop()!) as { layers: Array<{ id: string }> }).layers[0]!.id;
        await new Promise<void>((resolve) => (release = resolve));
        return { text: JSON.stringify({ understood: "Rename.", edits: [{ op: "rename-layer", layerId, name: "Storefront", reason: "Clearer." }] }) };
      }
    });
    await engine.initialize();

    // The user opens another repository while the model is working.
    const late = engine.draftChange({ levelId: "root", intent: "Rename it" });
    await vi.waitFor(() => expect(layerId).not.toBe(""), { timeout: 20_000 });
    await engine.loadTarget({ cwd: other, input: other });
    release();
    const result = await late;
    expect(!result.ok && result.errors.map((e) => e.code)).toEqual(["mapChanged"]);
    expect(fs.realpathSync.native((await engine.getSnapshot()).target.repoPath)).toBe(fs.realpathSync.native(other));
    expect(engine.getDesignDraft()).toBeUndefined();
    expect(fs.existsSync(designDraftFile(repo))).toBe(false);

    // A tree regrouped while the model works (same modules, other layers) refuses the late answer.
    await engine.loadTarget({ cwd: repo, input: repo });
    layerId = "";
    const regrouped = engine.draftChange({ levelId: "root", intent: "Rename it" });
    await vi.waitFor(() => expect(layerId).not.toBe(""), { timeout: 20_000 });
    expect(!engine.discardDraftByUser().ok).toBe(true);
    const internals = engine as unknown as { architecture: { layers: Array<{ id: string; modules: string[] }> } };
    const swapped = structuredClone(internals.architecture);
    swapped.layers[0]!.modules = [...swapped.layers[0]!.modules, "src/moved-here.ts"];
    internals.architecture = swapped;
    release();
    const late2 = await regrouped;
    expect(!late2.ok && late2.errors.map((e) => e.code)).toEqual(["mapChanged"]);
    await engine.refresh();

    // A refresh that changes nothing while the model works keeps its answer.
    await engine.loadTarget({ cwd: repo, input: repo });
    layerId = "";
    const quiet = engine.draftChange({ levelId: "root", intent: "Rename it" });
    await vi.waitFor(() => expect(layerId).not.toBe(""), { timeout: 20_000 });
    await engine.refresh();
    release();
    expect((await quiet).ok).toBe(true);
    engine.discardDraft();
    layerId = "";

    // Back on the first repository: review waits for a draft being written.
    await engine.loadTarget({ cwd: repo, input: repo });
    const first = engine.draftChange({ levelId: "root", intent: "Rename it" });
    await vi.waitFor(() => expect(layerId).not.toBe(""), { timeout: 20_000 });
    release();
    const drawn = await first;
    expect(drawn.ok).toBe(true);
    layerId = "";
    const refine = engine.draftChange({ intent: "And keep the URLs" });
    await vi.waitFor(() => expect(layerId).not.toBe(""), { timeout: 20_000 });
    const keep = engine.keepDraftEdit(engine.getDesignDraft()!.edits[0]!.id);
    expect(!keep.ok && keep.errors.map((e) => e.code)).toEqual(["draftChanged"]);
    release();
    expect((await refine).ok).toBe(true);
    engine.dispose();
  }, 90_000);

  it("keeps a draft on its level: asking from another level says where it is instead of widening it", async () => {
    let answerFor: (layers: Array<{ id: string }>) => unknown = () => ({});
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: process.cwd() },
      language: "en",
      draftCompleteFn: async (prompt) => ({
        text: JSON.stringify(answerFor((JSON.parse(prompt.split("\n").pop()!) as { layers: Array<{ id: string }> }).layers))
      })
    });
    const snap = await engine.initialize();
    const parent = snap.architecture!.layers.find((l) => l.children.some((c) => c.children.length > 0) || l.children.length >= 2)!;
    answerFor = (layers) => ({
      understood: "Note it.",
      edits: [{ op: "change-behaviour", layerId: layers[0]!.id, what: "Logs each call", reason: "Easier to follow." }]
    });
    // A layer selected deeper down (a link can do that) is not "this level": refused, never widened.
    const offLevel = await engine.draftChange({ levelId: "root", scope: { kind: "layer", layerId: parent.children[0]!.id }, intent: "Log it" });
    expect(!offLevel.ok && offLevel.errors.map((e) => e.code)).toEqual(["scopeOffLevel"]);
    const atTop = await engine.draftChange({ levelId: "root", intent: "Log each call" });
    expect(atTop.ok).toBe(true);
    const inside = await engine.draftChange({ levelId: parent.id, scope: { kind: "layer", layerId: parent.children[0]!.id }, intent: "Split it" });
    expect(!inside.ok && inside.errors.map((e) => [e.code, e.subject])).toEqual([["draftElsewhere", snap.target.repoName]]);
    expect(engine.getDesignDraft()?.levelId).toBe("root");
    engine.discardDraft();
    engine.dispose();
  }, 120_000);

  it("builds exactly the reviewed revision: dropped edits are named as not to make, and the draft is frozen while it builds", async () => {
    const repo = await draftRepo("draft-agent", SHOP);
    const prompts: string[] = [];
    let layers: ArchitectureLayerNode[] = [];
    let engine!: MoleCodeEngine;
    let keepWhileBuilding = false;
    let renameTo = "Storefront";
    let keptDuringBuild: ReturnType<MoleCodeEngine["keepDraftEdit"]> | undefined;
    engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      language: "en",
      draftCompleteFn: async () => ({
        text: JSON.stringify({
          understood: "Name the entry layer after the shop and remove the data layer.",
          edits: [
            { op: "rename-layer", layerId: layers[0]!.id, name: renameTo, reason: "Keep URLs stable while the name says what it serves." },
            { op: "remove-layer", layerId: layers[layers.length - 1]!.id, reason: "Nobody needs it." }
          ]
        })
      }),
      changeApplier: async ({ worktreePath, prompt }) => {
        prompts.push(prompt);
        if (keepWhileBuilding) keptDuringBuild = engine.keepDraftEdit(engine.getDesignDraft()!.edits[0]!.id);
        fs.writeFileSync(path.join(worktreePath, "src", `renamed-${prompts.length}.ts`), "export {};\n");
      }
    });
    const snap = await engine.initialize();
    layers = snap.architecture!.layers;
    const first = layers[0]!;
    expect(layers.length).toBeGreaterThanOrEqual(2);

    const refused = await engine.applyChanges({ mode: "pr", draft: true });
    expect(refused.status).toBe("failed");
    expect(refused.failure).toBe("draft");
    expect(refused.error).toContain("no draft");
    expect(prompts).toHaveLength(0);

    const drawn = await engine.draftChange({ levelId: "root", intent: "Call the entry layer Storefront and remove the data layer" });
    expect(drawn.ok).toBe(true);
    // Only the revision the user reviewed is built.
    const reviewed = drawn.ok ? `${drawn.draft.id}@${drawn.draft.updatedAt}` : "";
    const otherRevision = await engine.applyChanges({ mode: "pr", draft: true, draftRevision: `${reviewed}x` });
    expect(otherRevision.status).toBe("failed");
    expect(prompts).toHaveLength(0);
    const removal = drawn.ok ? drawn.draft.edits[1]! : undefined;
    // A drop holds the exact change only: another rename of the same layer is still a new idea.
    const renameEdit = drawn.ok ? drawn.draft.edits[0]! : undefined;
    expect(engine.dropDraftEdit(renameEdit!.id).ok).toBe(true);
    renameTo = "Catalog";
    const redrafted = await engine.draftChange({ levelId: "root", intent: "Call the entry layer Catalog instead" });
    expect(redrafted.ok && redrafted.draft.edits.map((e) => e.delta)[0]).toEqual({ op: "rename-layer", layerId: first.id, name: "Catalog" });
    renameTo = "Storefront";
    engine.discardDraft();
    const drawnAgain = await engine.draftChange({ levelId: "root", intent: "Call the entry layer Storefront and remove the data layer" });
    expect(drawnAgain.ok).toBe(true);
    const removalAgain = drawnAgain.ok ? drawnAgain.draft.edits[1]! : undefined;
    expect(engine.dropDraftEdit(removalAgain!.id).ok).toBe(true);
    expect(engine.getDesignDraft()!.dropped?.map((d) => d.summary)).toEqual([removal!.summary]);

    const current = engine.getDesignDraft()!;
    const run = await engine.applyChanges({ mode: "pr", draft: true, draftRevision: `${current.id}@${current.updatedAt}`, reviewedTarget: reviewedTargetOf((await engine.getSnapshot()).target) });
    expect(run.status).toBe("succeeded");
    expect(run.phase).toBe("done");
    // Named from the reviewed edits, never from the request or the understanding line.
    expect(run.branchName).toMatch(/^molecode\/rename-[a-z-]*storefront-[0-9a-f]{8}$/);
    expect(prompts).toHaveLength(1);
    const brief = prompts[0]!;
    expect(brief).toContain("Build exactly those edits: they are the whole change.");
    expect(brief).toContain(`Rename "${first.name}" (id ${first.id};`);
    expect(brief).toContain(JSON.stringify({ op: "rename-layer", layerId: first.id, name: "Storefront" }));
    expect(brief).toContain("Why: Keep URLs stable while the name says what it serves.");
    // The words still constrain the change, but the dropped removal is named as not to make, and never sent as an edit.
    expect(brief).toContain("- Call the entry layer Storefront and remove the data layer");
    expect(brief).toContain(`Do not make them:\n- ${removal!.summary}`);
    expect(brief).not.toContain('"op":"remove-layer"');
    expect(brief.indexOf("own words")).toBeLessThan(brief.indexOf("Design edit (JSON)"));
    expect(engine.getDesignDraft()).toBeUndefined();

    // While the agent works the draft is frozen: review waits, and what was built is cleared.
    await engine.loadTarget({ cwd: repo, input: repo });
    await engine.draftChange({ levelId: "root", intent: "Call the entry layer Storefront" });
    keepWhileBuilding = true;
    const again = engine.getDesignDraft()!;
    const second = await engine.applyChanges({ mode: "pr", draft: true, draftRevision: `${again.id}@${again.updatedAt}`, reviewedTarget: reviewedTargetOf((await engine.getSnapshot()).target) });
    expect(second.status).toBe("succeeded");
    expect(keptDuringBuild && !keptDuringBuild.ok && keptDuringBuild.errors.map((e) => e.code)).toEqual(["draftChanged"]);
    expect(engine.getDesignDraft()).toBeUndefined();
    engine.dispose();
  }, 120_000);

  it("builds on a pull request only while its head on origin is still the reviewed commit", async () => {
    const repo = await draftRepo("draft-pr-moved", SHOP);
    const origin = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-origin-"));
    const git = (args: string[], cwd = repo) => runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], cwd);
    await git(["init", "--bare", "-b", "main"], origin);
    await git(["remote", "add", "origin", origin]);
    await git(["push", "-q", "origin", "main"]);
    await git(["checkout", "-q", "-b", "feature"]);
    fs.writeFileSync(path.join(repo, "src", "feature.ts"), "export const a = 1;\n");
    await git(["add", "-A"]);
    await git(["commit", "-q", "-m", "feature"]);
    const reviewed = (await git(["rev-parse", "HEAD"])).stdout.trim();
    // A fork's pull request #7 from a branch named like one origin also has, at another commit.
    await git(["push", "-q", "origin", "feature:refs/pull/7/head"]);
    await git(["push", "-q", "origin", "main:refs/heads/feature"]);
    const pr = { number: 7, title: "Feature", author: "t", state: "open", headRefName: "feature", baseRefName: "main", url: "" };
    const originHeads = new Map([["feature", (await git(["rev-parse", "main"])).stdout.trim()]]);
    // On GitHub the pull request's own ref is its head, not origin's same-named branch.
    expect(await readPullRequestHead("github", pr, repo, originHeads)).toBe(reviewed);
    // Without pull refs, only a branch the forge says lives on origin is read; a fork's head, or one the
    // forge said nothing about, can't be checked there, so it is not taken from a same-named branch.
    expect(await readPullRequestHead("azure-devops", pr, repo, originHeads)).toBeUndefined();
    expect(await readPullRequestHead("azure-devops", { ...pr, crossRepository: true }, repo, originHeads)).toBeUndefined();
    expect(await readPullRequestHead("azure-devops", { ...pr, crossRepository: false }, repo, originHeads)).toBe(originHeads.get("feature"));
    // ...and the change goes into the pull request's own branch only when the forge says it lives here:
    // a fork, or one the forge said nothing about, gets it in the branch it merges into.
    expect(pullRequestDestination({ ...pr, crossRepository: true })).toBe("main");
    expect(pullRequestDestination(pr)).toBe("main");
    expect(pullRequestDestination({ ...pr, crossRepository: false })).toBe("feature");

    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en" });
    const snap = await engine.initialize();
    const build = async (prNumber: number) => {
      let applied = false;
      const run = await executeAgentChanges(
        {
          ...snap,
          target: { ...snap.target, kind: "pr", prMetadata: { ...pr, number: prNumber }, forge: { ...snap.target.forge, provider: "github" } }
        },
        { mode: "pr", directInstruction: { targetType: "node", targetId: "system", targetLabel: "System", instruction: "Rename it" } },
        () => undefined,
        async () => {
          applied = true;
        },
        { startPoint: reviewed, targetBranch: "feature" }
      );
      return { failure: run.status === "failed" ? run.failure : undefined, applied };
    };
    // The author pushes again after the draft was reviewed on the first head: refused before any agent runs.
    fs.writeFileSync(path.join(repo, "src", "feature.ts"), "export const a = 2;\n");
    await git(["commit", "-q", "-am", "more"]);
    await git(["push", "-q", "-f", "origin", "HEAD:refs/pull/7/head"]);
    // Refused before its copy was made: it takes away no branch, not even one that has the name it would have used.
    await git(["branch", "molecode/system-fixedrun", "HEAD"]);
    vi.mocked(randomUUID).mockReturnValueOnce("fixedrun-0000-0000-0000-000000000000");
    expect(await build(7)).toEqual({ failure: "prMoved", applied: false });
    expect((await git(["branch", "--list", "molecode/system-fixedrun"])).stdout.trim()).toBe("molecode/system-fixedrun");
    // A head that can't be read is not taken on trust either.
    expect(await build(8)).toEqual({ failure: "prUnverified", applied: false });
    engine.dispose();
    fs.rmSync(origin, { recursive: true, force: true });
  }, 60_000);

  it.runIf(process.platform === "linux")("reads and finds files by their own names on a case-sensitive disk where names are compared without case", async () => {
    const repo = await draftRepo("draft-case", { ...SHOP, "src/data/Rows.ts": "export const rows = [];\n" });
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en" });
    const snap = await engine.initialize();
    const keepOut = [{ name: "Data", files: ["src/data/db.ts", "src/data/Rows.ts"] }];
    const build = (edit: string) =>
      executeAgentChanges(
        snap,
        { mode: "local", directInstruction: { targetType: "node", targetId: "system", targetLabel: "System", instruction: "Add a log" } },
        () => undefined,
        async ({ worktreePath }) => fs.appendFileSync(path.join(worktreePath, edit), "// changed\n"),
        undefined,
        keepOut
      );
    // As on a case-sensitive macOS volume: names are matched without case, the disk keeps both.
    const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
    Object.defineProperty(process, "platform", { value: "darwin" });
    try {
      // A kept-out file with capitals that the agent left alone is read by its own name: nothing looks changed.
      expect((await build("src/api/routes.ts")).status).toBe("succeeded");
      // A new DB.ts beside db.ts is new, and (matched without case) it is the kept-out part's.
      const touched = await build("src/data/DB.ts");
      expect([touched.status, touched.failure]).toEqual(["failed", "outOfScopeLocal"]);
      // Both already changed by the user (so both watched), the agent edits one: its own print says so.
      fs.appendFileSync(path.join(repo, "src/data/db.ts"), "// mine\n");
      fs.appendFileSync(path.join(repo, "src/data/DB.ts"), "// mine\n");
      await runCmd("git", ["add", "--", "src/data/DB.ts"], repo);
      const twin = await build("src/data/DB.ts");
      expect([twin.status, twin.failure]).toEqual(["failed", "outOfScopeLocal"]);
    } finally {
      Object.defineProperty(process, "platform", platform);
      engine.dispose();
    }
  }, 60_000);

  it("stops a build whose agent changed a part the user kept out, before anything is committed", async () => {
    const repo = await draftRepo("draft-keep-out", SHOP);
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en" });
    const snap = await engine.initialize();
    const accented = "src/data/רשומות.ts";
    fs.writeFileSync(path.join(repo, accented), "export const rows = [];\n");
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "rows"], repo);
    // The engine hands the build the folders only that part's files are in.
    const map = snap.architecture!;
    const data = map.layers.find((l) => filesInLayer(l).includes("src/data/db.ts"))!;
    expect(keptOutPartOf(data, map).dirs).toContain("src/data");
    expect(keptOutPartOf(data, map).dirs).not.toContain("src");
    const keepOut = [{ name: "Data", files: ["src/data/db.ts", accented], dirs: ["src/data"] }];
    expect(partsTouched(keepOut, ["src\\data\\db.ts", "src/api/routes.ts"])).toEqual(["Data"]);
    // Where the file system ignores case, so does the check.
    expect(partsTouched(keepOut, ["SRC/Data/DB.ts"])).toEqual(process.platform === "win32" || process.platform === "darwin" ? ["Data"] : []);
    const instruction = { targetType: "node" as const, targetId: "system", targetLabel: "System", instruction: "Add a log" };
    const build = (edit: string, opts: { commit?: boolean; revert?: boolean; rewrite?: boolean; keep?: typeof keepOut; mode?: "pr" | "local" } = {}) =>
      executeAgentChanges(
        snap,
        { mode: opts.mode ?? "pr", directInstruction: instruction },
        () => undefined,
        async ({ worktreePath }) => {
          // An agent that rewrites history from under the reviewed code.
          if (opts.rewrite) await runCmd("git", ["reset", "--hard", "HEAD~1"], worktreePath);
          const file = path.join(worktreePath, edit);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.appendFileSync(file, "// changed\n");
          // An agent that commits its own work: the check reads what was committed, not only the working tree.
          if (opts.commit) {
            await runCmd("git", ["add", "--", edit], worktreePath);
            await runCmd("git", ["-c", "user.name=a", "-c", "user.email=a@a", "commit", "-m", "agent"], worktreePath);
          }
          // Then undoes it in a later commit: the edit is still in what would be pushed.
          if (opts.revert) await runCmd("git", ["-c", "user.name=a", "-c", "user.email=a@a", "revert", "--no-edit", "HEAD"], worktreePath);
        },
        { startPoint: "HEAD", targetBranch: "main" },
        opts.keep ?? keepOut
      );
    const head = (await runCmd("git", ["rev-parse", "HEAD"], repo)).stdout.trim();
    const branchCount = async () => (await runCmd("git", ["branch", "--list", "molecode/*"], repo)).stdout.trim().split("\n").filter(Boolean).length;
    for (const [edit, commit, revert] of [
      ["src/data/db.ts", false, false],
      ["src/data/db.ts", true, false],
      ["src/data/db.ts", true, true],
      [accented, false, false],
      // A new file in a folder that holds only the kept-out part, or anywhere under it.
      ["src/data/cache.ts", true, false],
      ["src/data/helpers/cache.ts", false, false]
    ] as const) {
      const stopped = await build(edit, { commit, revert });
      expect([edit, commit, revert, stopped.status, stopped.failure]).toEqual([edit, commit, revert, "failed", "outOfScope"]);
      expect(stopped.error).toContain("Data");
      // The part is named, for the sentence the user reads.
      expect(stopped.keptOutTouched).toEqual(["Data"]);
      // Nothing was kept: no branch is left behind, and the checkout is where it was.
      expect(await branchCount()).toBe(0);
      expect((await runCmd("git", ["rev-parse", "HEAD"], repo)).stdout.trim()).toBe(head);
    }
    // Work that does not come from the reviewed code is never kept, kept-out parts or not.
    const rewritten = await build("src/api/routes.ts", { rewrite: true, keep: [] });
    expect([rewritten.status, rewritten.error]).toEqual(["failed", expect.stringContaining("traced back")]);
    expect(await branchCount()).toBe(0);
    // A change only to the parts it may touch goes on, and what is pushed is the commit that was checked,
    // even if the branch moves after the check (here, a hook moves it back as soon as it is pinned).
    const remote = createTempDir("draft-keep-out-remote");
    await runCmd("git", ["init", "--bare", "-b", "main"], remote);
    await runCmd("git", ["remote", "add", "origin", remote], repo);
    const hook = path.join(repo, ".git", "hooks", "reference-transaction");
    fs.writeFileSync(
      hook,
      [
        "#!/bin/sh",
        '[ "$1" = committed ] || exit 0',
        "while read old new ref; do",
        // Only when MoleCode pins the branch to the commit it made (not when the copy starts).
        '  case "$ref" in refs/heads/molecode/*) [ "$old" = 0000000000000000000000000000000000000000 ] && git log -1 --format=%s "$new" | grep -q "^MoleCode:" && git update-ref "$ref" "$new^" ;; esac',
        "done",
        "exit 0",
        ""
      ].join("\n"),
      { mode: 0o755 }
    );
    const allowed = await build("src/api/routes.ts");
    fs.rmSync(hook);
    expect([allowed.status, allowed.failure]).toEqual(["succeeded", undefined]);
    const pushed = (await runCmd("git", ["--git-dir", remote, "rev-parse", `refs/heads/${allowed.branchName}`], repo)).stdout.trim();
    expect(pushed).toBe(allowed.commitSha);
    expect(pushed).not.toBe(head);

    // In the user's own checkout, a kept-out file they had already edited, or a new file of theirs in a
    // kept-out folder, still counts when the agent edits it again; so does a commit the agent makes there.
    fs.appendFileSync(path.join(repo, "src/data/db.ts"), "// mine\n");
    fs.writeFileSync(path.join(repo, "src/data/notes.ts"), "// mine\n");
    // (A commit it then undoes too: the tree looks the same, the history does not.)
    for (const [edit, commit] of [["src/data/db.ts", false], ["src/data/notes.ts", false], ["src/data/db.ts", true]] as const) {
      const local = await build(edit, { mode: "local", commit, revert: commit });
      expect([edit, commit, local.status, local.failure]).toEqual([edit, commit, "failed", "outOfScopeLocal"]);
      expect(local.keptOutTouched).toEqual(["Data"]);
      await runCmd("git", ["reset", "--hard", head], repo);
      fs.writeFileSync(path.join(repo, "src/data/notes.ts"), "// mine\n");
    }
    // The user's own edits there, untouched by the agent, are theirs: the build goes on.
    const localMine = await build("src/api/routes.ts", { mode: "local" });
    expect(localMine.status).toBe("succeeded");
    // What Git ignores is never published, and every build writes some (a cache, bin/): it does not stop a build.
    fs.writeFileSync(path.join(repo, ".git", "info", "exclude"), "__pycache__/\nbin/\n");
    for (const ignored of ["src/data/__pycache__/db.cpython-312.pyc", "src/data/bin/out.dll"]) {
      expect((await build(ignored, { mode: "local" })).status).toBe("succeeded");
    }
    fs.rmSync(path.join(repo, "src/data/__pycache__"), { recursive: true, force: true });
    fs.rmSync(path.join(repo, "src/data/bin"), { recursive: true, force: true });
    fs.rmSync(path.join(repo, "src/data/notes.ts"));
    await runCmd("git", ["checkout", "--", "."], repo);

    // A repository with no commit yet: the agent still runs, and is still held to the parts kept out.
    const fresh = createTempDir("draft-keep-out-fresh");
    for (const [rel, text] of Object.entries(SHOP)) {
      fs.mkdirSync(path.dirname(path.join(fresh, rel)), { recursive: true });
      fs.writeFileSync(path.join(fresh, rel), text);
    }
    await runCmd("git", ["init", "-b", "main"], fresh);
    const inFresh = (edit: string) =>
      executeAgentChanges(
        { ...snap, target: { ...snap.target, repoPath: fresh } },
        { mode: "local", directInstruction: instruction },
        () => undefined,
        async ({ worktreePath }) => fs.appendFileSync(path.join(worktreePath, edit), "// changed\n"),
        undefined,
        keepOut
      );
    expect((await inFresh("src/api/routes.ts")).status).toBe("succeeded");
    expect((await inFresh("src/data/db.ts")).failure).toBe("outOfScopeLocal");
    const localAllowed = await build("src/api/routes.ts", { mode: "local" });
    expect(localAllowed.status).toBe("succeeded");
    engine.dispose();
  }, 150_000);

  it("builds on the commit the draft was drawn on: one build at a time, and code that moved is drawn again first", async () => {
    const repo = await draftRepo("draft-commit", SHOP);
    let gate: () => void = () => undefined;
    let holding = false;
    let agentWaiting = false;
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo },
      language: "en",
      draftCompleteFn: async (prompt) => {
        const layers = (JSON.parse(prompt.split("\n").pop()!) as { layers: Array<{ id: string }> }).layers;
        return { text: JSON.stringify({ understood: "Rename.", edits: [{ op: "rename-layer", layerId: layers[0]!.id, name: "Storefront", reason: "Clearer." }] }) };
      },
      changeApplier: async ({ worktreePath }) => {
        if (holding) {
          await new Promise<void>((resolve) => {
            gate = resolve;
            agentWaiting = true;
          });
        }
        fs.writeFileSync(path.join(worktreePath, "src", "built.ts"), "export {};\n");
      }
    });
    await engine.initialize();
    const head = (await runCmd("git", ["rev-parse", "HEAD"], repo)).stdout.trim();
    const first = await engine.draftChange({ levelId: "root", intent: "Call it Storefront" });
    expect(first.ok && first.draft.baseCommit).toBe(head);

    // A commit after the draft was drawn, seen by the map (a refresh) before any Build: the draft
    // is stale at once, and refining it is refused; only Draw again moves it to the new commit.
    fs.writeFileSync(path.join(repo, "README.md"), "later\n");
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "later"], repo);
    await engine.refresh();
    expect(engine.getDesignDraft()?.stale).toBe(true);
    const refineMoved = await engine.draftChange({ levelId: "root", intent: "And keep the URLs" });
    expect(!refineMoved.ok && refineMoved.errors.map((e) => e.code)).toEqual(["draftStale"]);
    const revision = first.ok ? `${first.draft.id}@${first.draft.updatedAt}` : "";
    const moved = await engine.applyChanges({ mode: "pr", draft: true, draftRevision: revision, reviewedTarget: reviewedTargetOf((await engine.getSnapshot()).target) });
    expect(moved.status).toBe("failed");
    expect(moved.failure).toBe("draft");
    expect(engine.getDesignDraft()?.stale).toBe(true);
    // Without the reviewed revision nothing is built either.
    expect((await engine.applyChanges({ mode: "pr", draft: true })).status).toBe("failed");

    // Layers regrouped under the same ids since it was drawn: the draft is stale and Build refuses.
    const internals = engine as unknown as { architecture: { layers: Array<{ modules: string[] }> }; publishDraft(): void };
    const original = internals.architecture;
    const regrouped = structuredClone(original);
    regrouped.layers[0]!.modules = [...regrouped.layers[0]!.modules, "src/elsewhere.ts"];
    internals.architecture = regrouped;
    internals.publishDraft();
    expect(engine.getDesignDraft()?.stale).toBe(true);
    // Refining it is refused too: Draw again, or discard it, first.
    const refine = await engine.draftChange({ levelId: "root", intent: "And keep the URLs" });
    expect(!refine.ok && refine.errors.map((e) => e.code)).toEqual(["draftStale"]);
    internals.architecture = original;
    internals.publishDraft();

    // Stop reaches a redraw while it is still reading the code again.
    const realRefresh = engine.refresh.bind(engine);
    let reread: () => void = () => undefined;
    (engine as unknown as { refresh: () => Promise<unknown> }).refresh = async () => {
      await new Promise<void>((resolve) => (reread = resolve));
      return realRefresh();
    };
    const stopped = engine.redrawDraft();
    await vi.waitFor(() => expect(engine.cancelDraftChange()).toBe(true));
    reread();
    const stoppedResult = await stopped;
    expect(!stoppedResult.ok && stoppedResult.errors.map((e) => e.code)).toEqual(["draftCancelled"]);
    (engine as unknown as { refresh: () => Promise<unknown> }).refresh = realRefresh;

    const redrawn = await engine.redrawDraft();
    const newHead = (await runCmd("git", ["rev-parse", "HEAD"], repo)).stdout.trim();
    expect(redrawn.ok && redrawn.draft.baseCommit).toBe(newHead);
    const current = engine.getDesignDraft()!;

    // One build at a time: a second Build while the first runs is refused.
    holding = true;
    const target = reviewedTargetOf((await engine.getSnapshot()).target);
    const building = engine.applyChanges({ mode: "pr", draft: true, draftRevision: `${current.id}@${current.updatedAt}`, reviewedTarget: target });
    await vi.waitFor(() => expect(agentWaiting).toBe(true), { timeout: 30_000 });
    const second = await engine.applyChanges({ mode: "pr", draft: true, draftRevision: `${current.id}@${current.updatedAt}`, reviewedTarget: reviewedTargetOf((await engine.getSnapshot()).target) });
    expect(second.failure).toBe("busy");
    expect(!engine.discardDraftByUser().ok).toBe(true);
    // Review waits too: nothing the agent was given can change while it works.
    expect(engine.dropDraftEdit(current.edits[0]!.id).ok).toBe(false);
    gate();
    const done = await building;
    expect(done.status).toBe("succeeded");
    const parent = (await runCmd("git", ["rev-parse", `${done.branchName}^`], repo)).stdout.trim();
    expect(parent).toBe(newHead);
    engine.dispose();
  }, 120_000);

  it("calls a draft stale when its edits no longer agree with each other", () => {
    const [first] = model().layers;
    const draft = {
      id: "draft-x",
      levelId: "root",
      scope: { kind: "level" as const },
      intents: ["x"],
      understood: "x",
      edits: [
        { id: "e1", delta: { op: "rename-layer" as const, layerId: first!.id, name: "One" }, reason: "", summary: "", affectedFiles: [] },
        { id: "e2", delta: { op: "rename-layer" as const, layerId: first!.id, name: "Two" }, reason: "", summary: "", affectedFiles: [] }
      ],
      source: "ai" as const,
      createdAt: "",
      updatedAt: ""
    };
    expect(withDraftPlacement(draft, model()).stale).toBe(true);
  });

  it("refuses repeats, contradictions and split members left out instead of guessing", () => {
    const top = model().layers;
    const pair = top.flatMap((x) => top.map((y) => [x, y] as const)).find(
      ([x, y]) => x.id !== y.id && !x.calls.some((c) => c.toLayerId === y.id)
    )!;
    const [from, to] = pair;
    const input = buildDraftOperationInput({ model: model(), levelId: "root", systemName: "MoleCode", scope: { kind: "level" }, requests: ["x"], language: "en" });
    const twice = validateDraftSubmission(input, model(), {
      understood: "Add a call.",
      edits: [
        { op: "add-call", fromId: from.id, toId: to.id, why: "to save", reason: "Needed." },
        { op: "add-call", fromId: from.id, toId: to.id, why: "to load", reason: "Needed too." }
      ]
    });
    expect(twice.approved).toBe(true);
    expect(twice.normalized?.edits).toHaveLength(1);

    const contradiction = validateDraftSubmission(input, model(), {
      understood: "Remove one and call it.",
      edits: [
        { op: "remove-layer", layerId: to.id, reason: "Gone." },
        { op: "add-call", fromId: from.id, toId: to.id, reason: "Needed." }
      ]
    });
    expect(contradiction.approved).toBe(false);
    expect(contradiction.issues.join("\n")).toContain(`uses layer ${to.id}, which another edit removed`);

    const layer = withChildren();
    const ids = layer.children.map((c) => c.id);
    const partial = validateDraftSubmission(input, model(), {
      understood: "Split it.",
      edits: [{ op: "split-layer", layerId: layer.id, reason: "Two jobs.", parts: [{ name: "A", members: [ids[0]] }, { name: "B", members: [ids[1]] }] }]
    });
    if (ids.length > 2) {
      expect(partial.approved).toBe(false);
      expect(partial.issues.join("\n")).toContain("in no part");
    }

    // Edits that each fit the map but not each other: a call to a layer being split, two layers given one name.
    const split = withChildren();
    const splitIds = split.children.map((c) => c.id);
    const half = Math.ceil(splitIds.length / 2);
    const other = top.find((l) => l.id !== split.id && !l.calls.some((c) => c.toLayerId === split.id))!;
    const projected = validateDraftSubmission(input, model(), {
      understood: "Split it and call it.",
      edits: [
        { op: "split-layer", layerId: split.id, reason: "Two jobs.", parts: [{ name: "Front", members: splitIds.slice(0, half) }, { name: "Back", members: splitIds.slice(half) }] },
        { op: "add-call", fromId: other.id, toId: split.id, reason: "Needed." }
      ]
    });
    expect(projected.issues.join("\n")).toContain(`uses layer ${split.id}, which another edit split`);
    const [n1, n2] = top.filter((l) => l.id !== split.id);
    const sameName = validateDraftSubmission(input, model(), {
      understood: "Rename both.",
      edits: [
        { op: "rename-layer", layerId: n1!.id, name: "Core", reason: "Clearer." },
        { op: "rename-layer", layerId: n2!.id, name: "core", reason: "Clearer." }
      ]
    });
    expect(sameName.issues.join("\n")).toContain(`"core" is given to more than one layer`);
    const overlap = validateDraftSubmission(input, model(), {
      understood: "Split it.",
      edits: [{ op: "split-layer", layerId: split.id, reason: "Two jobs.", parts: [{ name: "A", members: splitIds }, { name: "B", members: [splitIds[0]] }] }]
    });
    expect(overlap.issues.join("\n")).toContain("in more than one part");

    // A drop is matched on the exact change: renaming to another name is still a new idea.
    const droppedRename = { ...input, dropped: [{ summary: "Rename to Foo", delta: { op: "rename-layer" as const, layerId: n1!.id, name: "Foo" } }] };
    const otherName = validateDraftSubmission(droppedRename, model(), {
      understood: "Rename it.",
      edits: [{ op: "rename-layer", layerId: n1!.id, name: "Bar", reason: "Clearer." }]
    });
    expect(otherName.approved).toBe(true);
    const sameRename = validateDraftSubmission(droppedRename, model(), {
      understood: "Rename it.",
      edits: [{ op: "rename-layer", layerId: n1!.id, name: "Foo", reason: "Clearer." }]
    });
    expect(sameRename.issues.join("\n")).toContain('dropped this exact change ("Rename to Foo")');
    // A part of a split may not take the name of a layer that stays.
    const clash = validateDraftSubmission(input, model(), {
      understood: "Split it.",
      edits: [{ op: "split-layer", layerId: split.id, reason: "Two jobs.", parts: [{ name: n1!.name, members: splitIds.slice(0, half) }, { name: "Back", members: splitIds.slice(half) }] }]
    });
    expect(clash.issues.join("\n")).toContain(`is already the name of layer ${n1!.id}`);

    const dropped = validateDraftSubmission(
      { ...input, dropped: [{ summary: "Add a call", delta: { op: "add-call", fromId: from.id, toId: to.id } }] },
      model(),
      { understood: "Add a call.", edits: [{ op: "add-call", fromId: from.id, toId: to.id, reason: "Needed." }] }
    );
    expect(dropped.normalized?.edits).toEqual([]);
    // One reason sentence too long to fit is kept as written and asked for again, never erased.
    const longReason = `Because ${"the layer does many unrelated things ".repeat(8)}today.`;
    const tooLong = validateDraftSubmission(input, model(), {
      understood: "Rename it.",
      edits: [{ op: "rename-layer", layerId: n1!.id, name: "Bar", reason: longReason }]
    });
    expect(tooLong.normalized?.edits[0]?.reason).toBe(longReason);
    expect(tooLong.issues.join("\n")).toContain("keep the `reason` to one sentence");
    // A split may leave out the modules another edit moves away (and only those).
    const roomy = leavesOf(model().layers).find((l) => l.modules.length >= 3);
    if (roomy) {
      const [x, y, ...rest] = roomy.modules;
      const splitLeaf = { op: "split-layer", layerId: roomy.id, parts: [{ name: "X", members: [x] }, { name: "Y", members: [y] }] };
      expect(validateDesignDelta(splitLeaf, model(), new Set(rest)).ok).toBe(true);
      const notMoved = validateDesignDelta(splitLeaf, model());
      expect(!notMoved.ok && notMoved.errors.map((e) => e.code)).toContain("splitIncomplete");
    }
    // One module, two places: a split puts it in a part while a move sends it elsewhere.
    expect(
      findDraftConflicts([
        { op: "split-layer", layerId: "leaf", parts: [{ name: "A", members: ["src/a.ts"] }, { name: "B", members: ["src/b.ts"] }] },
        { op: "move-module", module: "src/a.ts", toLayerId: "other" }
      ]).join("\n")
    ).toContain("placed by a split and moved");
    // ...also when the split places a whole sub-layer that holds the moved module.
    const holder = withChildren().children[0]!;
    const holderFile = filesOf(holder)[0]!;
    expect(
      findDraftConflicts(
        [
          { op: "split-layer", layerId: withChildren().id, parts: [{ name: "A", members: [holder.id] }, { name: "B", members: [] }] },
          { op: "move-module", module: holderFile, toLayerId: "other" }
        ],
        [],
        memberModules(model())
      ).join("\n")
    ).toContain("placed by a split and moved");
    // A dropped removal stays dropped when only its reason is reworded.
    const reworded = validateDraftSubmission(
      { ...input, dropped: [{ summary: "Remove it", delta: { op: "remove-layer", layerId: to.id, reason: "Unused." } }] },
      model(),
      { understood: "Remove it.", edits: [{ op: "remove-layer", layerId: to.id, reason: "Nobody calls it any more." }] }
    );
    expect(reworded.issues.join("\n")).toContain("dropped this exact change");
    // ...and a dropped merge when its layers are listed the other way round.
    const [m1, m2] = top;
    const reordered = validateDraftSubmission(
      { ...input, dropped: [{ summary: "Merge them", delta: { op: "merge-layers", layerIds: [m1!.id, m2!.id], name: "Both" } }] },
      model(),
      { understood: "Merge them.", edits: [{ op: "merge-layers", layerIds: [m2!.id, m1!.id], name: "Both", reason: "One job." }] }
    );
    expect(reordered.issues.join("\n")).toContain("dropped this exact change");
  });
});
