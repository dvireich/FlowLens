import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AiRunQueue } from "../src/core/ai-run-queue.js";
import { designDocSectionsAbout, readDesignDocs } from "../src/core/design-docs.js";
import { MoleCodeEngine } from "../src/core/engine.js";
import { runCmd } from "../src/core/git-utils.js";
import { buildCallIndex, stepCalls } from "../src/core/step-calls.js";
import type { MoleCodeSnapshot } from "../src/core/types.js";
import {
  buildLayerExplanationInput,
  fallbackLayerExplanation,
  layerExplanationSignature,
  mergeLayerExplanation,
  readLayerExplanationCache,
  runLayerExplanationOperation,
  validateLayerExplanation,
  writeLayerExplanationCache,
  type LayerExplanationEvidence,
  type LayerExplanationInput
} from "../src/core/layer-explanation.js";

process.env.MOLECODE_AI_LOG = "0";

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

const input: LayerExplanationInput = {
  task: "explain-layer",
  language: "en",
  repoName: "shop",
  layer: { id: "ordering", name: "Ordering", purpose: "Takes orders from the shop.", within: [], moduleCount: 3 },
  parts: [
    { id: "intake", kind: "layer", name: "Order intake", purpose: "Receives orders." },
    { id: "pricing", kind: "layer", name: "Pricing", purpose: "Prices orders." }
  ],
  partCount: 2,
  modules: [
    {
      file: "src/orders/OrderController.ts",
      title: "Order controller",
      part: "Order intake",
      operations: ["placeOrder: Places an order."],
      checks: ["Stops when nothing is ordered"],
      outsideSystems: [],
      usedFromOutside: 2
    }
  ],
  callsIn: [{ layerId: "web", name: "Web screens", why: "Sends orders." }],
  callsOut: [{ layerId: "storage", name: "Storage", why: "Saves orders." }],
  internalCalls: [{ from: "Order intake", to: "Pricing", why: "Prices the basket." }],
  paths: [
    {
      journeyId: "f1",
      journey: "Place an order",
      steps: [
        { stepId: "s1", title: "Take the order", part: "Order intake", does: "Receives the basket." },
        { stepId: "s2", title: "Price it", part: "Pricing", does: "Works out the cost." }
      ],
      chained: true
    }
  ],
  orderKnown: true,
  journeys: [{ id: "f1", title: "Place an order", story: "Someone buys a mug." }],
  journeyCount: 9,
  outsideSystems: ["SQL database"],
  changedModules: 0
};
const codeNames = ["OrderController", "placeOrder"];
const evidence: LayerExplanationEvidence = {
  input,
  codeNames,
  files: ["src/orders/OrderController.ts", "src/orders/Pricing.ts", "src/orders/Rules.ts"],
  allParts: input.parts
};

const good = {
  summary: "It turns a shopper's basket into a confirmed order, so the rest of the shop sees only complete orders.",
  steps: [
    { lead: "Takes the basket", text: "A request with the basket arrives from the screens." },
    { lead: "Checks it", text: "It checks the basket is not empty." },
    { lead: "Prices it", text: "It prices it and hands the order to storage." }
  ],
  owns: ["Deciding whether an order is complete."],
  avoids: ["Saving anything itself; storage does that."],
  callsIn: { web: "The screens send each basket here when someone checks out.", ghost: "Not a real neighbour." },
  callsOut: [{ layerId: "storage", why: "It asks storage to keep the finished order." }],
  parts: { intake: "Takes the basket in and checks it.", pricing: "Works out what the order costs." },
  notes: ["Every order passes through here, so a slip here stops all sales."]
};

describe("explain a layer: the validator", () => {
  it("accepts plain prose with a lead-in per step, drops neighbours it doesn't have, and takes calls as a list or by id", () => {
    const verdict = validateLayerExplanation(input, good, codeNames);
    expect(verdict.issues).toEqual([]);
    expect(verdict.approved).toBe(true);
    expect(Object.keys(verdict.normalized!.callsIn)).toEqual(["web"]);
    expect(verdict.normalized!.callsOut.storage).toBe("It asks storage to keep the finished order.");
    expect(verdict.normalized!.steps[0]).toEqual({ lead: "Takes the basket", text: "A request with the basket arrives from the screens." });
  });

  it("refuses code as written, files and a copied purpose, but not the same words spelled out or product names", () => {
    const bad = validateLayerExplanation(
      input,
      {
        ...good,
        summary: "Takes orders from the shop.",
        steps: [
          { lead: "Intake", text: "The OrderController receives the basket." },
          { lead: "Order", text: "Then placeOrder() runs." },
          { lead: "Save", text: "It is saved by order_store later." }
        ],
        owns: ["Wiring the OrderServiceFactory.", "Reading checkout.ts first."]
      },
      codeNames
    );
    expect(bad.approved).toBe(false);
    expect(bad.issues.some((i) => i.startsWith("summary copies"))).toBe(true);
    expect(bad.issues.filter((i) => i.startsWith("steps["))).toHaveLength(3);
    expect(bad.issues.filter((i) => i.startsWith("owns["))).toHaveLength(2);
    expect(bad.normalized!.steps).toEqual([]);

    const plain = validateLayerExplanation(
      input,
      {
        ...good,
        steps: [
          { lead: "Places it", text: "It places the order once the basket is checked." },
          { lead: "Hands it on", text: "It hands the order to storage over gRPC, on iOS and macOS alike." }
        ]
      },
      codeNames
    );
    expect(plain.issues).toEqual([]);
  });

  it("drops a neighbour's or a part's broken sentence and keeps the map's own, instead of refusing the whole answer", () => {
    const verdict = validateLayerExplanation(input, { ...good, parts: { intake: "Runs the OrderController.", pricing: good.parts.pricing } }, codeNames);
    expect(verdict.approved).toBe(true);
    const merged = mergeLayerExplanation(fallbackLayerExplanation(evidence), verdict.normalized);
    expect(merged.parts.map((p) => p.what)).toEqual(["Receives orders.", good.parts.pricing]);
  });

  it("writes no steps where the evidence shows no order of work, and asks for them where it does", () => {
    const unordered = { ...input, orderKnown: false, paths: [], internalCalls: [] };
    const verdict = validateLayerExplanation(unordered, good, codeNames);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.steps).toEqual([]);
    const missing = validateLayerExplanation(input, { ...good, steps: [] }, codeNames);
    expect(missing.approved).toBe(false);
  });

  it("approves only a complete explanation: fewer steps than needed are never approved by a merge", () => {
    const first = validateLayerExplanation(input, { ...good, steps: [good.steps[0]] }, codeNames);
    expect(first.approved).toBe(false);
    // A later answer with no steps does not make one step enough.
    const second = validateLayerExplanation(input, { ...good, steps: [] }, codeNames, first.normalized);
    expect(second.approved).toBe(false);
  });

  it("keeps the whole leading sentences of an over-long text instead of spending an attempt on it", () => {
    const long = `${"It turns baskets into confirmed orders for the shop. ".repeat(3)}${"x".repeat(300)}.`;
    const verdict = validateLayerExplanation(input, { ...good, summary: long }, codeNames);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.summary!.length).toBeLessThanOrEqual(220);
  });
});

describe("explain a layer: the operation", () => {
  it("asks again with the reasons, keeps what was accepted, and approves the completed answer", async () => {
    const prompts: string[] = [];
    const answers = [
      { ...good, steps: [{ lead: "Intake", text: "The OrderController receives the basket." }, good.steps[1]], owns: [] },
      { steps: good.steps.slice(0, 2), owns: good.owns }
    ];
    const result = await runLayerExplanationOperation(evidence, async (prompt) => {
      prompts.push(prompt);
      return { text: JSON.stringify(answers[prompts.length - 1]) };
    });
    expect(result.approved).toBe(true);
    expect(prompts[1]).toContain("Previous answer rejected");
    expect(result.output!.summary).toBe(good.summary);
    expect(result.output!.callsIn.web).toBe(good.callsIn.web);
  });

  it("returns nothing when no answer passes, so the card keeps the labelled short version", async () => {
    const result = await runLayerExplanationOperation(evidence, async () => ({ text: JSON.stringify({ ...good, owns: [] }) }));
    expect(result).toMatchObject({ approved: false, output: null });
  });

  it("keeps an approved answer that lands after the map moved on, and stops the model when asked", async () => {
    let current = true;
    const late = await runLayerExplanationOperation(
      evidence,
      async () => {
        current = false;
        return { text: JSON.stringify(good) };
      },
      { isCurrent: () => current }
    );
    expect(late.approved).toBe(true);
    const stop = new AbortController();
    stop.abort();
    let calls = 0;
    const stopped = await runLayerExplanationOperation(evidence, async () => ((calls += 1), { text: "{}" }), { signal: stop.signal });
    expect(calls).toBe(0);
    expect(stopped.output).toBeNull();
  });
});

describe("explain a layer: fallback, merge and cache", () => {
  it("without the AI says only what the map knows, counting every journey through it", () => {
    const fallback = fallbackLayerExplanation(evidence);
    expect(fallback.source).toBe("fallback");
    expect(fallback.summary).toBe(input.layer.purpose);
    expect(fallback.steps).toEqual([]);
    expect(fallback.notes).toEqual(["It reaches outside the app: SQL database.", "9 journeys run through it."]);
  });

  it("keys the cache on every file of the layer, the repository and the language", () => {
    const key = (blob: string, repo = "/a/shop", extra: Partial<LayerExplanationInput> = {}) =>
      layerExplanationSignature({ ...evidence, input: { ...input, ...extra } }, {
        repo,
        fileVersions: new Map([["src/orders/Rules.ts", blob]])
      });
    expect(key("b1")).toBe(key("b1"));
    // A file the prompt never quotes still changes the key.
    expect(key("b1")).not.toBe(key("b2"));
    expect(key("b1", "/b/shop")).not.toBe(key("b1"));
    expect(key("b1", "/a/shop", { language: "he" })).not.toBe(key("b1"));
    // The AI rewording a journey later is the same explanation.
    expect(key("b1", "/a/shop", { journeys: [{ id: "f1", title: "Buy a mug", story: "Reworded." }] })).toBe(key("b1"));
  });

  it("reads back only a cached explanation that still passes the checks, in its checked form", () => {
    const verdict = validateLayerExplanation(input, good, codeNames);
    writeLayerExplanationCache("sig-good", verdict.normalized!);
    expect(readLayerExplanationCache("sig-good", evidence)?.summary).toBe(good.summary);
    writeLayerExplanationCache("sig-broken", { ...verdict.normalized!, steps: "not a list" } as never);
    expect(readLayerExplanationCache("sig-broken", evidence)).toBeNull();
    // An optional field missing from the file comes back empty, never undefined.
    const { notes: _notes, ...withoutNotes } = verdict.normalized!;
    writeLayerExplanationCache("sig-no-notes", withoutNotes as never);
    expect(readLayerExplanationCache("sig-no-notes", evidence)?.notes).toEqual([]);
    // Optional prose that breaks a rule now is dropped on the way back, not shown.
    writeLayerExplanationCache("sig-old-prose", {
      ...verdict.normalized!,
      avoids: ["Calling the OrderController itself."],
      parts: { ...verdict.normalized!.parts, intake: "Runs placeOrder() first." }
    });
    const read = readLayerExplanationCache("sig-old-prose", evidence)!;
    expect(read.avoids).toEqual([]);
    expect(read.parts.intake).toBeUndefined();
    expect(read.parts.pricing).toBe(good.parts.pricing);
  });
});

describe("explain a layer: the order of work", () => {
  const child = (id: string, file: string, calls: Array<{ toLayerId: string; why: string; weight: number }> = []) => ({
    id,
    name: id === "a" ? "Intake" : "Pricing",
    purpose: "Does a part of the work.",
    depth: 1,
    parentId: "orders",
    children: [],
    childCount: 0,
    modules: [file],
    moduleCount: 1,
    flows: ["f"],
    calls
  });
  // Two parts of the order code; `calls` says whether the first really calls the second.
  const snapshotWith = (secondStep: "unchanged" | "removed", calls = true) =>
    ({
      target: { repoName: "shop", repoPath: "/shop" },
      nodes: [
        { id: "n1", name: "Intake", kind: "class", filePath: "src/a.ts", diffStatus: "unchanged", methods: [] },
        { id: "n2", name: "Pricing", kind: "class", filePath: "src/b.ts", diffStatus: "unchanged", methods: [] }
      ],
      edges: calls ? [{ id: "e1", source: "n1", target: "n2", kind: "calls", diffStatus: "unchanged" }] : [],
      architecture: {
        source: "ai",
        signature: "s",
        layers: [
          {
            id: "orders",
            name: "Orders",
            purpose: "Takes orders.",
            depth: 0,
            children: [child("a", "src/a.ts", [{ toLayerId: "b", why: "Prices the basket.", weight: 1 }]), child("b", "src/b.ts")],
            childCount: 2,
            modules: [],
            moduleCount: 2,
            flows: ["f"],
            calls: []
          }
        ]
      },
      scenarios: [
        {
          id: "f",
          title: "Place an order",
          story: "Someone buys a mug.",
          steps: [
            { id: "s1", order: 1, title: "Take it", story: "Takes the order.", filePath: "src/a.ts", nodeId: "n1", diffStatus: "unchanged" },
            { id: "s2", order: 2, title: "Price it", story: "Prices the order.", filePath: "src/b.ts", nodeId: "n2", diffStatus: secondStep }
          ]
        }
      ]
    }) as unknown as MoleCodeSnapshot;

  it("follows the journey's current steps, and takes a part using another as a relationship, not an order", () => {
    const retired = buildLayerExplanationInput(snapshotWith("removed"), "orders", "en")!;
    expect(retired.input.paths.map((p) => p.steps.map((s) => s.stepId))).toEqual([["s1"]]);
    expect(retired.input.internalCalls).toEqual([{ from: "Intake", to: "Pricing", why: "Prices the basket." }]);
    // One step left, and a dependency between the parts: no order of work is known.
    expect(retired.input.orderKnown).toBe(false);
    const current = buildLayerExplanationInput(snapshotWith("unchanged"), "orders", "en")!;
    expect(current.input.paths[0]!.steps.map((s) => s.stepId)).toEqual(["s1", "s2"]);
    expect(current.input.paths[0]!.chained).toBe(true);
    expect(current.input.orderKnown).toBe(true);
  });

  it("counts a call between two named methods only when that very method makes it, not a helper of the same name", () => {
    // `Orders.place` calls an unrelated `save()` helper; the only call to `Store.save` comes from `Orders.archive`.
    const index = buildCallIndex(
      [{ id: "call::orders->store::save", source: "orders", target: "store", kind: "calls", diffStatus: "unchanged", sourceMethod: "archive", targetMethod: "save" }],
      [
        { id: "orders", name: "Orders", methods: [{ name: "place", callsInternal: ["save"] }, { name: "archive", callsInternal: ["save"] }] },
        { id: "store", name: "Store", methods: [{ name: "save", callsInternal: [] }] }
      ]
    );
    const place = { nodeId: "orders", methodId: "orders#place", order: 1 };
    const archive = { nodeId: "orders", methodId: "orders#archive", order: 1 };
    const save = { nodeId: "store", methodId: "store#save", order: 2 };
    expect(stepCalls(place, save, index, { strict: true })).toBe(false);
    expect(stepCalls(archive, save, index, { strict: true })).toBe(true);
    // The map's path numbering keeps its looser reading, so where a level starts does not change.
    expect(stepCalls(place, save, index)).toBe(true);
    // `place` calls `Store.read()` and `DraftStore.save()`, never `Store.save()`: an edge to the right
    // object and a method name from another call make no proof.
    const mixed = buildCallIndex(
      [
        { id: "c1", source: "orders", target: "store", kind: "calls", diffStatus: "unchanged", sourceMethod: "place", targetMethod: "read" },
        { id: "c2", source: "orders", target: "drafts", kind: "calls", diffStatus: "unchanged", sourceMethod: "place", targetMethod: "save" }
      ],
      [
        { id: "orders", name: "Orders", methods: [{ name: "place", callsInternal: ["Store.read", "DraftStore.save", "save"] }] },
        { id: "store", name: "Store", methods: [{ name: "save", callsInternal: [] }, { name: "read", callsInternal: [] }] },
        { id: "drafts", name: "DraftStore", methods: [{ name: "save", callsInternal: [] }] }
      ]
    );
    expect(stepCalls(place, save, mixed, { strict: true })).toBe(false);
    expect(stepCalls(place, { nodeId: "store", methodId: "store#read", order: 2 }, mixed, { strict: true })).toBe(true);
  });

  it("tells no sequence for steps the journey lists in a row without one calling the next", () => {
    // Like an entry point that calls one part on success and another on failure: two steps, no call between them.
    const alternatives = buildLayerExplanationInput(snapshotWith("unchanged", false), "orders", "en")!;
    expect(alternatives.input.paths[0]!.steps.map((s) => s.stepId)).toEqual(["s1", "s2"]);
    expect(alternatives.input.paths[0]!.chained).toBe(false);
    expect(alternatives.input.orderKnown).toBe(false);
    // Numbered steps are then dropped, even when the model writes them.
    const verdict = validateLayerExplanation(alternatives.input, good, codeNames);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.steps).toEqual([]);
  });
});

describe("explain a layer: the repository's design docs", () => {
  it("finds the sections that speak of the layer, mermaid included, and never lets the prose name the doc", async () => {
    const repo = tempDir("docs");
    fs.mkdirSync(path.join(repo, "docs", "adr"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, "docs", "system-design.md"),
      "# Shop\n\n## Order service\n\nThe order service prices every order before storage saves it.\n\n```mermaid\nflowchart LR\n  Orders --> Storage\n```\n\n## Billing\n\nInvoices go out monthly.\n"
    );
    fs.writeFileSync(path.join(repo, "docs", "adr", "0001-orders.md"), "# Orders never write files\n\nOrders hand every write to storage.\n");
    fs.writeFileSync(path.join(repo, "ARCHITECTURE.md"), "# Overview\n\nA tiny shop.\n");

    const sections = await readDesignDocs(repo);
    expect(sections.map((s) => s.source)).toEqual(expect.arrayContaining(["ARCHITECTURE.md", "docs/system-design.md", "docs/adr/0001-orders.md"]));
    const about = designDocSectionsAbout(sections, ["Ordering", "Order service", "OrderService"]);
    expect(about.map((s) => s.heading)).toEqual(["Order service", "Orders never write files"]);
    expect(about[0]!.text).toContain("flowchart LR");

    const named = validateLayerExplanation({ ...input, designDocs: about }, { ...good, notes: ["As system-design.md says, it prices orders."] }, codeNames);
    expect(named.issues.some((i) => i.startsWith("notes[1]"))).toBe(true);
  });

  it("reads the docs of the revision the map was read at, and nothing a link points to outside the repository", async () => {
    const repo = tempDir("docs-rev");
    const outside = tempDir("docs-outside");
    fs.mkdirSync(path.join(repo, "docs"));
    fs.writeFileSync(path.join(repo, "docs", "design.md"), "# Orders\n\nCommitted words about orders.\n");
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "docs"], repo);
    const commit = (await runCmd("git", ["rev-parse", "HEAD"], repo)).stdout.trim();
    fs.writeFileSync(path.join(repo, "docs", "design.md"), "# Orders\n\nUncommitted words about orders.\n");
    fs.writeFileSync(path.join(outside, "secret.md"), "# Secret\n\nNot the repository's.\n");
    let linked = true;
    try {
      fs.symlinkSync(outside, path.join(repo, "docs", "linked"), "junction");
    } catch {
      linked = false;
    }

    const atCommit = await readDesignDocs(repo, commit);
    expect(atCommit.map((s) => s.text)).toEqual(["Committed words about orders."]);
    const working = await readDesignDocs(repo, "WORKING");
    expect(working.map((s) => s.text)).toEqual(["Uncommitted words about orders."]);
    if (linked) expect(working.some((s) => s.text.includes("Not the repository's"))).toBe(false);
  });
});

describe("explain a layer: runs are bounded", () => {
  const deferred = () => {
    let resolve!: (v: string) => void;
    const promise = new Promise<string>((r) => (resolve = r));
    return { promise, resolve };
  };

  it("runs two at a time, the newest first, drops a queued run nobody waits for and stops a running one", async () => {
    const queue = new AiRunQueue<string>(2);
    const started: string[] = [];
    const aborted: string[] = [];
    const work = (key: string) => (signal: AbortSignal) => {
      started.push(key);
      // Like a model call: stopping it ends it.
      return new Promise<string>((_, reject) =>
        signal.addEventListener("abort", () => {
          aborted.push(key);
          reject(new Error("stopped"));
        })
      );
    };
    const waiters = ["a", "b", "c", "d"].map((key) => {
      const wanted = new AbortController();
      return { key, wanted, result: queue.join(key, work(key), { wanted: wanted.signal }) };
    });
    expect(started).toEqual(["a", "b"]);
    expect(queue.size).toEqual({ running: 2, queued: 2 });
    expect([queue.stateOf("a"), queue.stateOf("d"), queue.stateOf("zzz")]).toEqual(["running", "queued", undefined]);
    // The reader moved on from c before it started: it never runs.
    waiters[2]!.wanted.abort();
    expect(await waiters[2]!.result).toBeNull();
    // Nobody waits for a any more: it is stopped, and the newest queued run (d) takes its place.
    waiters[0]!.wanted.abort();
    expect(aborted).toEqual(["a"]);
    await new Promise((r) => setTimeout(r, 0));
    expect(started).toEqual(["a", "b", "d"]);
  });

  it("shares one run between everyone asking for the same key, and drops runs for a map that is gone", async () => {
    const queue = new AiRunQueue<string>(1);
    let calls = 0;
    const hold = deferred();
    const run = () => ((calls += 1), hold.promise);
    const one = queue.join("k", run);
    const two = queue.join("k", run);
    let current = true;
    const stale = queue.join("other", async () => "never", { stillWanted: () => current });
    current = false;
    queue.prune();
    hold.resolve("done");
    expect(await one).toBe("done");
    expect(await two).toBe("done");
    expect(await stale).toBeNull();
    expect(calls).toBe(1);
  });
});

describe("explain a layer: the engine", () => {
  it("answers at once with what the map knows, writes the AI's when waited for, and caches it", async () => {
    const repo = tempDir("explain");
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text);
    };
    write("src/api/OrderController.ts", `import { placeOrder } from "../domain/orders";\nexport class OrderController {\n  post(sku: string) {\n    return placeOrder(sku);\n  }\n}\n`);
    write("src/domain/orders.ts", `export function placeOrder(sku: string) {\n  if (!sku) throw new Error("sku required");\n  return { sku };\n}\n`);
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "shop"], repo);

    let calls = 0;
    let answer: Record<string, unknown> = {
      summary: "It takes an order in and makes sure it is a real one before anything else happens.",
      steps: [
        { lead: "Takes it in", text: "An order arrives." },
        { lead: "Checks it", text: "It is checked and kept." }
      ],
      owns: ["Checking each order."]
    };
    const engine = new MoleCodeEngine({
      initialTarget: { cwd: repo },
      watch: false,
      language: "en",
      prefetchLanguages: false,
      aiCompleteFn: async (prompt) => {
        const asked = JSON.parse(prompt.trim().split("\n").pop()!) as LayerExplanationInput;
        if (asked.task !== "explain-layer") throw new Error("not stubbed");
        calls += 1;
        return { text: JSON.stringify(answer) };
      }
    });
    const snap = await engine.initialize();
    const layerId = snap.architecture!.layers[0]!.id;

    expect(await engine.explainLayer(snap, { layerId })).toMatchObject({ pending: true, ai: true, explanation: { source: "fallback", steps: [] } });
    // Asking without waiting never starts the model: a quick click through layers costs nothing.
    expect(calls).toBe(0);
    const waited = await engine.explainLayer(snap, { layerId, wait: true });
    expect(waited).toMatchObject({ pending: false, explanation: { source: "ai", summary: answer.summary } });
    expect(await engine.explainLayer(snap, { layerId })).toEqual(waited);
    expect(calls).toBe(1);
    expect(await engine.explainLayer(snap, { layerId: "nope" })).toBeNull();

    // A run no answer passes leaves the labelled short version, and is not run again until a retry.
    const other = snap.architecture!.layers[1]?.id ?? layerId;
    if (other !== layerId) {
      answer = { summary: "Too short" };
      expect(await engine.explainLayer(snap, { layerId: other, wait: true })).toMatchObject({ pending: false, explanation: { source: "fallback" } });
      expect(await engine.explainLayer(snap, { layerId: other })).toMatchObject({ pending: false, explanation: { source: "fallback" } });
      expect(await engine.explainLayer(snap, { layerId: other, retry: true })).toMatchObject({ pending: true });
    }
    engine.dispose();

    // Without an AI (and nothing written before in this language) the fallback is all there is, at once.
    const plain = new MoleCodeEngine({ initialTarget: { cwd: repo }, watch: false, language: "he" });
    const plainSnap = await plain.initialize();
    expect(await plain.explainLayer(plainSnap, { layerId: plainSnap.architecture!.layers[0]!.id })).toMatchObject({
      pending: false,
      ai: false,
      explanation: { source: "fallback" }
    });
    plain.dispose();
  });
});
