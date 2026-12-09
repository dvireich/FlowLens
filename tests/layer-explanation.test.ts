import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AiRunQueue } from "../src/core/ai-run-queue.js";
import { designDocSectionsAbout, readDesignDocs } from "../src/core/design-docs.js";
import { MoleCodeEngine } from "../src/core/engine.js";
import { runCmd } from "../src/core/git-utils.js";
import { buildCallIndex, stepCalls } from "../src/core/step-calls.js";
import { stepMethodFromCalls } from "../src/core/scenario-synthesizer.js";
import type { ArchEdge, ArchNode, MoleCodeSnapshot } from "../src/core/types.js";
import {
  buildLayerExplanationInput,
  claimsOrder,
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

  it("still says how the layer works where no order is proven, as points that stand alone", () => {
    const unordered = { ...input, orderKnown: false, paths: [], internalCalls: [] };
    const verdict = validateLayerExplanation(unordered, good, codeNames);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.steps).toEqual(good.steps);
    // A point that breaks a rule is dropped on its own; an ordered sequence would fall as a whole.
    const onePointBad = validateLayerExplanation(
      unordered,
      { ...good, steps: [...good.steps.slice(0, 2), { lead: "Saves it", text: "The OrderController saves it." }] },
      codeNames
    );
    expect(onePointBad.normalized!.steps).toEqual(good.steps.slice(0, 2));
    expect(onePointBad.approved).toBe(true);
    // With nothing said about how it works, the explanation is not complete, ordered or not.
    expect(validateLayerExplanation(unordered, { ...good, steps: [] }, codeNames).approved).toBe(false);
    expect(validateLayerExplanation(input, { ...good, steps: [] }, codeNames).approved).toBe(false);
    // The fallback says whether the steps it would carry are a sequence.
    expect(fallbackLayerExplanation({ ...evidence, input: unordered }).ordered).toBe(false);
    expect(fallbackLayerExplanation(evidence).ordered).toBe(true);
  });

  it("drops a point or lead-in that claims an order where none is proven, in English and Hebrew", () => {
    const unordered = { ...input, orderKnown: false, paths: [], internalCalls: [] };
    const plain = good.steps.slice(0, 2);
    const en = validateLayerExplanation(
      unordered,
      {
        ...good,
        steps: [
          ...plain,
          { lead: "Prices it", text: "Then it works out what the order costs." },
          { lead: "First", text: "It reads the basket." },
          { lead: "Saves it", text: "Finally, it hands the order to storage." }
        ]
      },
      codeNames
    );
    expect(en.normalized!.steps).toEqual(plain);
    expect(en.issues.filter((i) => i.includes("following another"))).toHaveLength(3);
    // Words that only look alike stay: "the first screen", "the next layer" mid-sentence.
    const kept = validateLayerExplanation(
      unordered,
      { ...good, steps: [...plain, { lead: "Opens the map", text: "It draws the first screen a reader sees." }] },
      codeNames
    );
    expect(kept.normalized!.steps).toHaveLength(3);

    const heInput = { ...unordered, language: "he" as const };
    const hePlain = [
      { lead: "מקבלת הזמנה", text: "היא מקבלת את ההזמנה משורת הפקודה." },
      { lead: "מתמחרת", text: "היא מחשבת כמה עולה מה שהוזמן." }
    ];
    const he = validateLayerExplanation(
      heInput,
      {
        ...good,
        summary: "היא הופכת כל הזמנה לרכישה שלמה, כך ששאר החנות רואה רק הזמנות גמורות.",
        steps: [
          ...hePlain,
          { lead: "שומרת", text: "ואז היא מעבירה את ההזמנה לשמירה." },
          { lead: "קודם", text: "היא בודקת שהסל אינו ריק." },
          { lead: "מסיימת", text: "לאחר מכן היא מחזירה תשובה." },
          { lead: "מדווחת", text: "לבסוף היא רושמת את התוצאה." }
        ]
      },
      codeNames
    );
    expect(he.normalized!.steps).toEqual(hePlain);
    // A proven order may say "then": the sequence is real.
    const ordered = validateLayerExplanation(
      input,
      { ...good, steps: [good.steps[0], { lead: "Prices it", text: "Then it works out what the order costs." }] },
      codeNames
    );
    expect(ordered.normalized!.steps).toHaveLength(2);
  });

  it("counts only transitions between points as claiming an order, never words inside a clause", () => {
    const en = (text: string) => claimsOrder(text, "en");
    const he = (text: string) => claimsOrder(text, "he");
    // Words inside a clause, or that only look alike: kept.
    for (const text of [
      "First-class support for every forge.",
      "First-time setup reads the folder once.",
      "First screen",
      "If the cache misses, then it reads the file.",
      "It waits until then.",
      "Nothing changed since then.",
      "To start a map, it reads the folder.",
      "At the end of each request it saves the cache.",
      "It reads the next layer only when asked.",
      "Next-generation parsers are used here.",
      "Next to the cache sits the index.",
      "If the cache is empty, it reads the file and then rebuilds the map.",
      "When the cache misses and then retries, it waits.",
      "At the end: the reply.",
      "At the end",
      "First time the map opens, it reads every file.",
      "First screen shows the whole map.",
      "Later versions are kept.",
      "First steps are logged on the card.",
      "First results appear quickly.",
      "Next layers load on demand.",
      "Third parties are reached over the network.",
      "If the cache misses, e.g. on a new map, it reads the file and then rebuilds it.",
      "When a file changes, i.e. it is saved, it reads it and then rebuilds the map.",
      "If it needs logs, traces, etc. it reads them and then replies."
    ]) {
      expect(en(text), text).toBe(false);
    }
    for (const text of [
      "שומרת את התוצאה לשימוש בהמשך.",
      "בסוף הקובץ נשמרת הרשימה.",
      "אם אין מטמון, אז היא קוראת את הקובץ.",
      "אם המטמון ריק, היא קוראת את הקובץ ואז בונה את המפה.",
      "כשהמטמון מחמיץ ולאחר מכן מנסה שוב, היא ממתינה.",
      "בהמשך: התשובה.",
      "בסוף כל בקשה נשמר המטמון.",
      "כשלון בקריאה מסומן בכרטיס.",
      "כשהמטמון ריק היא קוראת את הקובץ ואז בונה את המפה.",
      "ברגע שהמטמון ריק היא קוראת ואז בונה את המפה.",
      "כשבקשה מגיעה היא נבדקת ואז נשמרת.",
      "כשקובץ משתנה היא קוראת אותו ואז בונה את המפה.",
      "כשלקוח מזמין היא בודקת ואז שומרת.",
      "כשקוראים קובץ גדול היא ממתינה ואז ממשיכה.",
      "כשרשימה ריקה היא מדלגת ואז משיבה.",
      "בזמן שהמטמון נבנה היא ממתינה ואז משיבה.",
      "בעוד המטמון נבנה היא ממתינה ואז משיבה.",
      "בסוף יום העבודה נשמר הכול.",
      "בסוף קריאת הקובץ נבנית המפה.",
      "בסוף תהליך הטעינה מוצג הכרטיס.",
      "בסוף שבוע עבודה נשמר הכול.",
      "בסוף שלב הבדיקה נשמרת התוצאה."
    ]) {
      expect(he(text), text).toBe(false);
    }
    // Transitions between points: dropped.
    for (const text of [
      "First, it reads the basket.",
      "First",
      "First it reads the basket.",
      "Next it prices the order.",
      "Second, it prices it.",
      "Secondly: it prices it.",
      "Then it saves the order.",
      "Afterward it saves the order.",
      "Afterwards it saves the order.",
      "Later, it saves the order.",
      "Eventually it saves the order.",
      "Finally it hands the order on.",
      "At the end, it replies.",
      "It checks the basket and then saves it.",
      "First the map is drawn.",
      "First a request comes in.",
      // The condition opens only the first sentence; the second one claims an order.
      "If the cache is empty, it reads the file. It checks it and then saves it.",
      "If the cache is empty, it reads the file. Then it rebuilds the map."
    ]) {
      expect(en(text), text).toBe(true);
    }
    for (const text of [
      "שנית, היא מתמחרת.",
      "קודם",
      "ואז היא שומרת.",
      "היא בודקת, ולאחר מכן שומרת.",
      "ולבסוף היא רושמת את התוצאה.",
      "היא בודקת ואחר כך שומרת.",
      "היא בודקת ואחרי זה שומרת.",
      "היא בודקת ובסוף שומרת.",
      "בסוף, היא משיבה.",
      "בסוף היא רושמת את התוצאה.",
      "בהמשך, היא שומרת.",
      "בסוף שומרת את התוצאה.",
      "בסוף נשמרת רשימה מעודכנת.",
      "בסוף נשמרת התוצאה.",
      "כשלונה בקריאה נרשם ואז היא מנסה שוב.",
      "כשלונו של הקובץ נרשם ואז היא מנסה שוב.",
      "כשלון בקריאה נרשם. ואז היא מנסה שוב.",
      "אם המטמון ריק, היא קוראת את הקובץ. שנית, היא בונה את המפה.",
      "כשלון בקריאה נרשם ואז היא מנסה שוב.",
      "אם המטמון ריק, היא קוראת את הקובץ. היא בודקת ואז שומרת."
    ]) {
      expect(he(text), text).toBe(true);
    }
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
    // They are still told, as points of how it works, but never numbered.
    const verdict = validateLayerExplanation(alternatives.input, good, codeNames);
    expect(verdict.approved).toBe(true);
    expect(verdict.normalized!.steps).toHaveLength(3);
    expect(mergeLayerExplanation(fallbackLayerExplanation({ ...evidence, input: alternatives.input }), verdict.normalized).ordered).toBe(false);
  });
});

describe("journey steps run the method the step before calls", () => {
  it("names the method the previous step calls, not one another step happens to call first", async () => {
    const repo = tempDir("anchor");
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text);
    };
    write("src/cli/main.ts", `import { Audit } from "../orders/x-audit";\nimport { OrderService } from "../orders/order-service";\nexport function main(argv: string[]): void {\n  new Audit().record(argv[0] ?? "");\n  new OrderService().place(argv[0] ?? "");\n}\n`);
    write("src/orders/x-audit.ts", `import { OrderStore } from "../storage/order-store";\nexport class Audit {\n  private readonly store = new OrderStore();\n  public record(sku: string): void {\n    this.store.history(sku);\n  }\n}\n`);
    write("src/orders/order-service.ts", `import { OrderStore } from "../storage/order-store";\nexport class OrderService {\n  private readonly store = new OrderStore();\n  public place(sku: string): void {\n    if (!sku) throw new Error("Nothing was ordered");\n    this.store.save(sku);\n  }\n}\n`);
    write("src/storage/order-store.ts", `export class OrderStore {\n  public history(sku: string): string[] {\n    return [sku];\n  }\n  public save(sku: string): void {\n    console.log(sku);\n  }\n}\n`);
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "shop"], repo);
    const engine = new MoleCodeEngine({ initialTarget: { cwd: repo }, watch: false, language: "en" });
    try {
      const snap = await engine.initialize();
      const steps = [...snap.scenarios!.find((s) => s.steps.length >= 4)!.steps].sort((a, b) => a.order - b.order);
      const at = steps.findIndex((s) => s.methodId?.endsWith("OrderStore#history") || s.methodId?.endsWith("OrderStore#save"));
      expect(at).toBeGreaterThan(0);
      const before = steps[at - 1]!;
      expect(before.methodId).toMatch(/Audit#record$/);
      // The audit step calls `history`; `place` calling `save` is another step's call.
      expect(steps[at]!.methodId).toMatch(/OrderStore#history$/);
      expect(stepCalls(before, steps[at]!, buildCallIndex(snap.edges, snap.nodes), { strict: true })).toBe(true);
    } finally {
      engine.dispose();
    }
  });
});

describe("journey steps run the method the step before calls, by that step's own method", () => {
  it("follows place → save when the step before runs place, though its archive calls history first", async () => {
    const repo = tempDir("anchor-method");
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text);
    };
    write("src/cli/main.ts", `import { OrderService } from "../orders/order-service";\nexport function main(argv: string[]): void {\n  new OrderService().place(argv[0] ?? "");\n}\n`);
    write("src/orders/order-service.ts", `import { OrderStore } from "../storage/order-store";\nexport class OrderService {\n  private readonly store = new OrderStore();\n  public archive(sku: string): string[] {\n    return this.store.history(sku);\n  }\n  public place(sku: string): void {\n    if (!sku) throw new Error("Nothing was ordered");\n    this.store.save(sku);\n  }\n}\n`);
    write("src/storage/order-store.ts", `export class OrderStore {\n  public history(sku: string): string[] {\n    return [sku];\n  }\n  public save(sku: string): void {\n    console.log(sku);\n  }\n}\n`);
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "shop"], repo);
    const engine = new MoleCodeEngine({ initialTarget: { cwd: repo }, watch: false, language: "en" });
    try {
      const snap = await engine.initialize();
      const steps = [...snap.scenarios!.find((s) => s.steps.length >= 3)!.steps].sort((a, b) => a.order - b.order);
      const at = steps.findIndex((s) => /OrderStore#(history|save)$/.test(s.methodId ?? ""));
      expect(at).toBeGreaterThan(0);
      expect(steps[at - 1]!.methodId).toMatch(/OrderService#place$/);
      expect(steps[at]!.methodId).toMatch(/OrderStore#save$/);
    } finally {
      engine.dispose();
    }
  });
});

describe("the method a journey step runs", () => {
  const method = (name: string) => ({ id: name, name, signature: `${name}()`, startLine: 1, endLine: 2, diffStatus: "unchanged", callsInternal: [] });
  const node = (id: string, methods: string[]) => ({ id, name: id, methods: methods.map(method) }) as unknown as ArchNode;
  const edge = (source: string, target: string, from: string, to: string, diffStatus = "unchanged") =>
    ({ id: `${source}-${to}`, source, target, kind: "calls", diffStatus, sourceMethod: from, targetMethod: to }) as unknown as ArchEdge;
  const service = node("service", ["archive", "place"]);
  const main = node("main", ["main"]);
  const audit = node("audit", ["record"]);

  it("runs the method a step of the journey really calls, nearest first, when the step before calls none", () => {
    // Breadth-first: main calls both the service and the audit; the step before the service is the audit.
    const edges = [edge("main", "service", "main", "place"), edge("audit", "service", "flush", "archive")];
    const journey = [{ node: main, method: "main" }, { node: audit, method: "record" }];
    expect(stepMethodFromCalls(service, journey, edges)?.name).toBe("place");
    // The step just before comes first when its own method calls this step.
    const fromAudit = [...edges, edge("audit", "service", "record", "archive")];
    expect(stepMethodFromCalls(service, journey, fromAudit)?.name).toBe("archive");
    // A call from a journey step's other method, then any call at all, before a guess by name.
    expect(stepMethodFromCalls(service, [{ node: audit, method: "record" }], [edge("audit", "service", "flush", "place")])?.name).toBe("place");
    expect(stepMethodFromCalls(service, [], [edge("billing", "service", "run", "place")])?.name).toBe("place");
  });

  it("never takes a call the change removes, and guesses by name only when nothing calls the step", () => {
    const journey = [{ node: audit, method: "record" }];
    const edges = [edge("audit", "service", "record", "place", "removed"), edge("audit", "service", "record", "archive")];
    expect(stepMethodFromCalls(service, journey, edges)?.name).toBe("archive");
    expect(stepMethodFromCalls(service, journey, [edges[0]!])?.name).toBe("archive");
    expect(stepMethodFromCalls(node("ghost", ["serve", "close"]), journey, [])?.name).toBe("serve");
  });
});

describe("a journey step reached without a call to one of its methods", () => {
  it("runs the method a caller outside the journey calls, before a guess by name", async () => {
    const repo = tempDir("outside-caller");
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text);
    };
    // main only builds the service; an admin tool elsewhere places orders with it.
    write("src/cli/main.ts", `import { OrderService } from "../orders/order-service";\nexport function main(): OrderService {\n  return new OrderService();\n}\n`);
    write("src/orders/order-service.ts", `export class OrderService {\n  public archive(sku: string): string[] {\n    return [sku];\n  }\n  public place(sku: string): void {\n    console.log(sku);\n  }\n}\n`);
    write("src/admin/admin-tools.ts", `import { OrderService } from "../orders/order-service";\nexport function adminPlace(sku: string): void {\n  new OrderService().place(sku);\n}\n`);
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "shop"], repo);
    const engine = new MoleCodeEngine({ initialTarget: { cwd: repo }, watch: false, language: "en" });
    try {
      const snap = await engine.initialize();
      const journey = snap.scenarios!.find((s) => s.steps.some((st) => st.methodId?.endsWith("main#main")))!;
      const service = journey.steps.find((st) => st.methodId?.includes("OrderService#"))!;
      expect(service.methodId).toMatch(/OrderService#place$/);
    } finally {
      engine.dispose();
    }
  });
});

describe("calls between two parts are kept method by method", () => {
  it("keeps place → save beside archive → history, and reads new X().m() as a call to X.m", async () => {
    const repo = tempDir("called-methods");
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text);
    };
    write("src/cli/main.ts", `import { OrderService } from "../orders/order-service";\nexport function main(argv: string[]): void {\n  new OrderService().place(argv[0] ?? "");\n}\n`);
    write("src/orders/order-service.ts", `import { OrderStore } from "../storage/order-store";\nexport class OrderService {\n  private readonly store = new OrderStore();\n  public archive(sku: string): string[] {\n    return this.store.history(sku);\n  }\n  public place(sku: string): void {\n    this.store.save(sku);\n  }\n  public reprice(sku: string): void {\n    this.store.save(sku);\n  }\n}\n`);
    write("src/storage/order-store.ts", `export class OrderStore {\n  public history(sku: string): string[] {\n    return [sku];\n  }\n  public save(sku: string): void {\n    console.log(sku);\n  }\n}\n`);
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "shop"], repo);
    const engine = new MoleCodeEngine({ initialTarget: { cwd: repo }, watch: false, language: "en" });
    try {
      const snap = await engine.initialize();
      const index = buildCallIndex(snap.edges, snap.nodes);
      const id = (name: string) => snap.nodes.find((n) => n.name === name)!.id;
      const step = (name: string, method: string, order: number) => ({ nodeId: id(name), methodId: `${id(name)}#${method}`, order });
      expect(stepCalls(step("OrderService", "place", 1), step("OrderStore", "save", 2), index, { strict: true })).toBe(true);
      expect(stepCalls(step("OrderService", "archive", 1), step("OrderStore", "history", 2), index, { strict: true })).toBe(true);
      expect(stepCalls(step("OrderService", "place", 1), step("OrderStore", "history", 2), index, { strict: true })).toBe(false);
      // Two methods calling the same one are two calls, not one.
      expect(stepCalls(step("OrderService", "reprice", 1), step("OrderStore", "save", 2), index, { strict: true })).toBe(true);
      expect(stepCalls(step("main", "main", 1), step("OrderService", "place", 2), index, { strict: true })).toBe(true);
    } finally {
      engine.dispose();
    }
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
