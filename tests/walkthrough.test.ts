import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MoleCodeEngine } from "../src/core/engine.js";
import { runCmd } from "../src/core/git-utils.js";
import {
  fallbackSimulation,
  journeyContentFingerprint,
  mergeWalk,
  orderStartCandidates,
  runWalkOperation,
  validateWalkSubmission,
  type WalkOperationInput
} from "../src/core/run-simulation.js";
import type { FlowScenario, ScenarioStep } from "../src/core/types.js";
import { getChromeSafeInsets, getInsetsWithoutPanel } from "../src/ui/chromeSafeZone";
import {
  dataTrail,
  formatStepNumbers,
  numberStepsOnLevel,
  placeOfStep,
  placeWalkBubble
} from "../src/ui/walkthrough";

process.env.MOLECODE_AI_LOG = "0";

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function step(id: string, order: number, filePath: string, extra: Partial<ScenarioStep> = {}): ScenarioStep {
  return {
    id,
    order,
    title: `Step ${order}`,
    role: "",
    story: `Does part ${order} of the work.`,
    diffStatus: "unchanged",
    nodeId: `node-${order}`,
    collaboratorNodeIds: [],
    filePath,
    startLine: 1,
    endLine: 5,
    decisions: [],
    contracts: [],
    externalDependencies: [],
    improvementIds: [],
    ...extra
  };
}

function flow(id: string, triggerKind: FlowScenario["triggerKind"], rank: number, extra: Partial<FlowScenario> = {}): FlowScenario {
  return {
    id,
    rank,
    title: `Journey ${id}`,
    triggerKind,
    triggerLabel: triggerKind,
    story: "Starts when someone asks. They get the answer back.",
    outcome: "They get the answer back.",
    diffStatus: "unchanged",
    steps: [step(`${id}:1`, 1, "src/api/OrderController.ts")],
    externalDependencies: [],
    improvementIds: [],
    decisionsCount: 0,
    changedStepsCount: 0,
    ...extra
  };
}

const walkInput: WalkOperationInput = {
  phase: "walk",
  language: "en",
  repoName: "shop",
  journey: { flowId: "f", title: "Place an order", story: "", triggerKind: "http_route", triggerLabel: "HTTP" },
  answers: [{ questionId: "q1", question: "What is ordered?", answer: "two blue mugs" }],
  steps: [
    { stepId: "s1", order: 1, title: "Order intake", role: "", story: "", layers: ["Ordering"], checks: ["Stops when nothing is ordered"], dataShapes: [], outsideSystems: [], file: "src/api/OrderController.ts" },
    { stepId: "s2", order: 2, title: "Pricing", role: "", story: "", layers: ["Ordering"], checks: [], dataShapes: [], outsideSystems: [], file: "src/domain/PricingPolicy.ts" }
  ]
};
const codeNames = ["OrderController", "PricingPolicy", "priceOf"];

describe("simulate a run: the walk's validator", () => {
  it("accepts plain narration that quotes the example, in the journey's order whatever order it came in", () => {
    const verdict = validateWalkSubmission(
      walkInput,
      {
        steps: [
          { stepId: "s2", narration: "It works out what two mugs cost: 12.50 for both, read/write free.", dataAdded: ["+ price"], branch: "If the price is missing, it stops." },
          { stepId: "s1", narration: 'It takes "two blue mugs" as the order.', dataAdded: ["order"], branch: "If nothing is ordered, it stops here." }
        ],
        summary: ["It began with two blue mugs.", "It priced them.", "The order was saved."]
      },
      codeNames
    );
    expect(verdict.issues).toEqual([]);
    expect(verdict.approved).toBe(true);
    const fallback = fallbackSimulation({
      flow: flow("f", "http_route", 1, {
        steps: [step("s1", 1, "src/api/OrderController.ts"), step("s2", 2, "src/domain/PricingPolicy.ts")]
      }),
      answers: walkInput.answers,
      language: "en",
      layerPathOf: () => ["ordering"],
      layerNameOf: () => "Ordering"
    });
    const merged = mergeWalk(fallback, verdict.normalized);
    expect(merged.steps.map((s) => s.stepId)).toEqual(["s1", "s2"]);
    // Mechanical slips are fixed in code: a leading "+" is the line's own, not the model's.
    expect(merged.steps[1]!.dataAdded).toEqual(["price"]);
    // A turn is kept only where the step's code decides.
    expect(merged.steps[0]!.branch).toBe("If nothing is ordered, it stops here.");
    expect(merged.steps[1]!.branch).toBeUndefined();
    expect(merged.source).toBe("ai");
  });

  it("rejects unknown steps silently (a slip), but file and class names, long narration and a missing step", () => {
    const verdict = validateWalkSubmission(
      walkInput,
      {
        steps: [
          { stepId: "s1", narration: "The OrderController receives the request and checks it right away." },
          { stepId: "s9", narration: "A step that does not exist in the journey at all." }
        ],
        summary: ["It went through PricingPolicy.ts and saved the order."]
      },
      codeNames
    );
    expect(verdict.approved).toBe(false);
    const issues = verdict.issues.join("\n");
    expect(issues).not.toMatch(/s9/);
    expect(issues).toMatch(/Step 's1' narration names a class/);
    expect(issues).toMatch(/missing: s1, s2/);
    expect(issues).toMatch(/Summary line names a file/);
    const tooLong = validateWalkSubmission(walkInput, {
      steps: [
        { stepId: "s1", narration: "It takes the order. It checks it. It sends it on." },
        { stepId: "s2", narration: "It prices the mugs." }
      ],
      summary: ["Done."]
    });
    expect(tooLong.issues.join("\n")).toMatch(/Step 's1' narration must be one or two sentences/);
  });

  it("retries with the reasons, keeps what was accepted, and approves the fixed answer", async () => {
    const prompts: string[] = [];
    const answers = [
      { steps: [{ stepId: "s1", narration: "It takes the two blue mugs as the order." }, { stepId: "s2", narration: "The priceOf function prices them." }], summary: ["It priced the mugs."] },
      { steps: [{ stepId: "s2", narration: "It works out what the mugs cost." }], summary: [] }
    ];
    const result = await runWalkOperation(walkInput, async (prompt) => {
      prompts.push(prompt);
      return { text: JSON.stringify(answers[prompts.length - 1]) };
    }, codeNames);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain("Step 's2' narration names a class, function");
    expect(result.approved).toBe(true);
    expect(result.output?.steps.s1?.narration).toBe("It takes the two blue mugs as the order.");
    expect(result.output?.steps.s2?.narration).toBe("It works out what the mugs cost.");
    expect(result.output?.summary).toEqual(["It priced the mugs."]);
  });

  it("asks the model no more once the map has moved to another target, and keeps nothing it said", async () => {
    let calls = 0;
    let current = true;
    const result = await runWalkOperation(
      walkInput,
      async () => {
        calls += 1;
        current = false; // the user switched targets while the model was writing
        return { text: JSON.stringify({ steps: [{ stepId: "s1", narration: "The priceOf function." }], summary: [] }) };
      },
      codeNames,
      { isCurrent: () => current }
    );
    expect(calls).toBe(1);
    expect(result).toMatchObject({ approved: false, output: null });
  });
});

describe("simulate a run: starts and fallback", () => {
  it("offers where people start the app first, one of each kind before a second, and never a variant", () => {
    const ordered = orderStartCandidates([
      flow("job", "scheduled_job", 1),
      flow("api-2", "http_route", 2),
      flow("variant", "http_route", 0, { parentFlowId: "api-1" }),
      flow("cli", "cli_command", 5),
      flow("api-1", "http_route", 1),
      flow("empty", "ui_action", 0, { steps: [] })
    ]);
    expect(ordered.map((f) => f.id)).toEqual(["api-1", "cli", "job", "api-2"]);
  });

  it("tells the run with the example in the user's language when there is no AI", () => {
    const sim = fallbackSimulation({
      flow: flow("f", "http_route", 1, {
        steps: [
          step("s1", 1, "src/api/OrderController.ts", { story: "Takes the order in. Then hands it on." }),
          step("s2", 2, "src/domain/OrderService.ts", {
            decisions: [{ id: "d", kind: "guard", predicateSource: "!id", plainLanguage: "Stops when no customer is given", line: 3, diffStatus: "unchanged" }]
          })
        ]
      }),
      answers: [{ questionId: "q1", question: "?", answer: "שני ספלים כחולים" }],
      language: "he",
      layerPathOf: (file) => (file.includes("api") ? ["web", "web.api"] : ["core"]),
      layerNameOf: (id) => ({ web: "ממשק", core: "ליבה" })[id]
    });
    expect(sim.source).toBe("fallback");
    expect(sim.steps[0]!.narration).toContain("שני ספלים כחולים");
    expect(sim.steps[0]!.layerPath).toEqual(["web", "web.api"]);
    expect(sim.steps[1]!.branch).toContain("Stops when no customer is given");
    expect(sim.summary.length).toBeGreaterThan(0);
    expect(sim.summary.length).toBeLessThanOrEqual(3);
    expect(sim.summary[1]).toContain("ממשק");
  });

  it("without an example (no AI to use one) says only what each step does", () => {
    const sim = fallbackSimulation({
      flow: flow("f", "http_route", 1, { steps: [step("s1", 1, "src/api/OrderController.ts", { story: "Takes the order in." })] }),
      answers: [],
      language: "en",
      layerPathOf: () => [],
      layerNameOf: () => undefined
    });
    expect(sim.steps[0]!.narration).toBe("Takes the order in.");
    expect(sim.steps[0]!.dataAdded).toEqual([]);
    expect(sim.summary[0]).toBe("The run: Journey f.");
  });
});

describe("simulate a run: the engine", () => {
  it("answers at once with the fallback, then with the AI's narration, and caches it by content and language", async () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-walk-"));
    tempDirs.push(repo);
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text);
    };
    write("src/api/OrderController.ts", `import { placeOrder } from "../domain/orders";\nexport class OrderController {\n  post(sku: string) {\n    return placeOrder(sku);\n  }\n}\n`);
    write("src/domain/orders.ts", `export function placeOrder(sku: string) {\n  if (!sku) throw new Error("sku required");\n  return { sku };\n}\n`);
    await runCmd("git", ["init", "-b", "main"], repo);
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "shop"], repo);

    let walkCalls = 0;
    const engine = new MoleCodeEngine({
      initialTarget: { cwd: repo },
      watch: false,
      language: "en",
      prefetchLanguages: false,
      aiCompleteFn: async (prompt) => {
        const input = JSON.parse(prompt.trim().split("\n").pop()!) as { phase?: string; steps?: Array<{ stepId: string }> };
        if (input.phase !== "walk") throw new Error("not stubbed");
        walkCalls += 1;
        return {
          text: JSON.stringify({
            steps: input.steps!.map((s) => ({ stepId: s.stepId, narration: "It moves the order of a mug one step on.", dataAdded: ["order"] })),
            summary: ["It began with a mug.", "It went through every step.", "The order came back."]
          })
        };
      }
    });
    const snap = await engine.initialize();
    const journey = snap.scenarios!.find((s) => s.steps.length > 1)!;
    const request = { flowId: journey.id, answers: [{ questionId: "q1", question: "?", answer: "a mug" }] };

    const first = await engine.simulateRun(request);
    expect(first?.pending).toBe(true);
    expect(first?.simulation.source).toBe("fallback");
    const waited = await engine.simulateRun(request, { wait: true });
    expect(waited?.pending).toBe(false);
    expect(waited?.simulation.source).toBe("ai");
    expect(waited?.simulation.steps.every((s) => s.narration === "It moves the order of a mug one step on.")).toBe(true);
    expect(waited?.simulation.steps[0]!.layerPath.length).toBeGreaterThan(0);

    const again = await engine.simulateRun(request);
    expect(again).toEqual({ simulation: waited!.simulation, pending: false });
    expect(walkCalls).toBe(1);
    // An uncommitted edit anywhere in a file the journey walks is a different walk, not a cache hit.
    const walked = path.join(repo, journey.steps[0]!.filePath);
    fs.appendFileSync(walked, "\n// a later note\n");
    await engine.refresh();
    expect((await engine.simulateRun(request, { wait: true }))?.simulation.source).toBe("ai");
    expect(walkCalls).toBe(2);
    expect(await engine.simulateRun({ ...request, flowId: "nope" })).toBeNull();
    expect((await engine.walkthroughStarts()).ai).toBe(true);

    // Without an AI the starts say so (the walk then asks for no example) and nothing waits.
    const plain = new MoleCodeEngine({ initialTarget: { cwd: repo }, watch: false, language: "en" });
    await plain.initialize();
    const starts = await plain.walkthroughStarts({ flowId: journey.id });
    expect(starts).toMatchObject({ ai: false, pending: false, source: "fallback" });
    expect(starts.starts.some((s) => s.flowId === journey.id)).toBe(true);
    expect((await plain.simulateRun({ flowId: journey.id, answers: [] }))?.pending).toBe(false);
  });

  it("keys the cache on the full content of the files walked, past what the prompt quotes", () => {
    const journey = [flow("f", "http_route", 1, { steps: [step("f:1", 1, "src/a.ts", { codeSnippet: "same excerpt" })] })];
    const at = (blob: string) => journeyContentFingerprint(journey, new Map([["src/a.ts", blob]]));
    expect(at("blob-1")).toBe(at("blob-1"));
    expect(at("blob-1")).not.toBe(at("blob-2"));
  });
});

describe("walkthrough on the map", () => {
  const sim = {
    flowId: "f",
    language: "en" as const,
    source: "ai" as const,
    summary: [],
    steps: [
      { stepId: "a", layerPath: ["ui", "ui.app"], narration: "", dataAdded: ["message"] },
      { stepId: "b", layerPath: ["ui", "ui.menu"], narration: "", dataAdded: [] },
      { stepId: "c", layerPath: ["ui", "ui.menu"], narration: "", dataAdded: ["owner checked"] },
      { stepId: "d", layerPath: ["engine"], narration: "", dataAdded: ["cell id", "route", "reply"] }
    ]
  };
  const known = (id: string) => ["ui", "ui.app", "ui.menu", "engine"].includes(id);

  it("shows a step from inside its top-level layer, on the sub-layer it runs in", () => {
    expect(placeOfStep(sim.steps[0]!, known)).toEqual({ focusPath: ["ui"], layerId: "ui.app" });
    expect(placeOfStep(sim.steps[3]!, known)).toEqual({ focusPath: [], layerId: "engine" });
    expect(placeOfStep({ ...sim.steps[0]!, layerPath: [] }, known)).toBeNull();
  });

  it("numbers the steps on the cards of the level on screen", () => {
    expect(numberStepsOnLevel(sim, [], known)).toEqual({ ui: [1, 2, 3], engine: [4] });
    expect(numberStepsOnLevel(sim, ["ui"], known)).toEqual({ "ui.app": [1], "ui.menu": [2, 3] });
    expect(formatStepNumbers([3, 2])).toBe("2–3");
    expect(formatStepNumbers([1, 4])).toBe("1, 4");
  });

  it("carries the data forward, the newest last", () => {
    expect(dataTrail(sim, 2)).toEqual({ items: ["message", "owner checked"], earlier: false, fresh: 1 });
    expect(dataTrail(sim, 3)).toEqual({ items: ["owner checked", "cell id", "route", "reply"], earlier: true, fresh: 3 });
  });

  it("lines the bubble up with the active layer beside the map, and under it on a narrow screen", () => {
    const insets = { top: 76, right: 16, bottom: 76, left: 16 };
    const side = placeWalkBubble({
      viewportWidth: 1520,
      viewportHeight: 920,
      insets,
      width: 340,
      height: 300,
      anchor: { x: 400, y: 500, width: 220, height: 120 },
      side: "right",
      dock: "side"
    });
    expect(side.left).toBe(1520 - 16 - 340);
    expect(side.top + (side.tailY ?? 0)).toBe(560);
    const bottom = placeWalkBubble({
      viewportWidth: 820,
      viewportHeight: 900,
      insets,
      width: 340,
      height: 280,
      bottomLimit: 800,
      anchor: { x: 300, y: 200, width: 200, height: 100 },
      side: "left",
      dock: "bottom"
    });
    expect(bottom).toMatchObject({ left: 16, width: 788, top: 800 - 280, tailX: 400 - 16, tailY: null });
  });

  it("reserves a band above the bottom bar for a panel docked there", () => {
    const withBand = getChromeSafeInsets(820, 900, { bottomPanelHeight: 300 });
    const without = getChromeSafeInsets(820, 900);
    expect(withBand.bottom).toBe(without.bottom + 312);
    expect(getInsetsWithoutPanel(withBand, 0, "ltr", 312)).toEqual(without);
  });
});
