import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MoleCodeEngine } from "../src/core/engine.js";
import { answerDeepQuestion, knowsQuestionElement } from "../src/core/agent-bridge.js";
import {
  produceAllMapLayers,
  produceScopedFlowLayers,
  produceScopedLayers
} from "../src/core/map-layers.js";
import type {
  ArchNode,
  AskStage,
  DiffStatus,
  MoleCodeSnapshot,
  FlowScenario,
  MemberMethod,
  ScenarioStep
} from "../src/core/types.js";
import {
  type ComprehensionOperationInput,
  loadComprehensionSkillMarkdown,
  runSemanticComprehensionOperation,
  validateComprehensionSubmission
} from "../src/core/comprehension-operation.js";
import { findMatchingLocalCheckout, parseForgeUrlOrRemote } from "../src/core/forge.js";
import { buildCallIndex, stepCallsNext } from "../src/ui/flowEntry.js";
import type { FlowScenario as UiFlowScenario } from "../src/ui/types.js";
import { isInAnalysisIgnoredDir, parseUnifiedDiff, runCmd } from "../src/core/git-utils.js";
import { parseSourceFile } from "../src/core/analyzer/polyglot-parser.js";
import { parseTargetInput } from "../src/core/target-resolver.js";
import { reflowLongLines } from "../src/providers/ai-provider.js";
import { detectImprovements } from "../src/core/improvements.js";
import { isWrittenIn, stripBidiIsolates } from "../src/i18n/index.js";

process.env.MOLECODE_DISABLE_BG_AI = "1";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-test-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

async function initGitRepo(dir: string, remoteUrl?: string): Promise<void> {
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "Test Dev"], dir);
  await runCmd("git", ["config", "user.email", "test@example.com"], dir);
  if (remoteUrl) {
    await runCmd("git", ["remote", "add", "origin", remoteUrl], dir);
  }
}

afterEach(() => {
  for (const d of tempDirs.splice(0, tempDirs.length)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // Ignore Windows file lock race
    }
  }
});

describe("Forge & Target URL Parsing (GitHub + Azure DevOps)", () => {
  it("parses GitHub PR, branch tree, compare, and shorthand inputs", () => {
    const prSpec = parseTargetInput("https://github.com/octo/payments/pull/128/files");
    expect(prSpec.kind).toBe("pr");
    expect(prSpec.prNumber).toBe(128);
    expect(prSpec.forge?.provider).toBe("github");
    expect(prSpec.forge?.fullName).toBe("octo/payments");

    const compareSpec = parseTargetInput(
      "https://github.com/octo/payments/compare/main...feature/retry"
    );
    expect(compareSpec.kind).toBe("compare");
    expect(compareSpec.baseRef).toBe("main");
    expect(compareSpec.headRef).toBe("feature/retry");

    const treeSpec = parseTargetInput(
      "https://github.com/octo/payments/tree/feature/checkout"
    );
    expect(treeSpec.kind).toBe("branch");
    expect(treeSpec.branchName).toBe("feature/checkout");

    const shortSpec = parseTargetInput("octo/payments#42");
    expect(shortSpec.kind).toBe("pr");
    expect(shortSpec.prNumber).toBe(42);
    expect(shortSpec.forge?.fullName).toBe("octo/payments");
  });

  it("parses modern dev.azure.com and classic *.visualstudio.com URLs and PRs", () => {
    const modernPr = parseTargetInput(
      "https://dev.azure.com/contoso/CorePlatform/_git/BillingApi/pullrequest/314?_a=files"
    );
    expect(modernPr.kind).toBe("pr");
    expect(modernPr.prNumber).toBe(314);
    expect(modernPr.forge?.provider).toBe("azdo");
    expect(modernPr.forge?.ownerOrOrg).toBe("contoso");
    expect(modernPr.forge?.project).toBe("CorePlatform");
    expect(modernPr.forge?.repoName).toBe("BillingApi");

    const classicVsPr = parseTargetInput(
      "https://msazure.visualstudio.com/DefaultCollection/One/_git/FA-Talon/pullrequest/9021"
    );
    expect(classicVsPr.kind).toBe("pr");
    expect(classicVsPr.prNumber).toBe(9021);
    expect(classicVsPr.forge?.provider).toBe("azdo");
    expect(classicVsPr.forge?.ownerOrOrg).toBe("msazure");
    expect(classicVsPr.forge?.collection).toBe("DefaultCollection");
    expect(classicVsPr.forge?.project).toBe("One");
    expect(classicVsPr.forge?.repoName).toBe("FA-Talon");

    const azBranch = parseTargetInput(
      "https://dev.azure.com/contoso/CorePlatform/_git/BillingApi?version=GBfeature/ledger"
    );
    expect(azBranch.kind).toBe("branch");
    expect(azBranch.branchName).toBe("feature/ledger");

    const azSsh = parseForgeUrlOrRemote(
      "git@ssh.dev.azure.com:v3/contoso/CorePlatform/BillingApi"
    );
    expect(azSsh?.forge.provider).toBe("azdo");
    expect(azSsh?.forge.fullName).toBe("contoso/CorePlatform/BillingApi");
  });

  it("discovers matching sibling local checkouts cross-platform without re-cloning", async () => {
    const workspaceParent = createTempDir("sibling-parent");
    const repoA = path.join(workspaceParent, "CurrentRepo");
    const repoB = path.join(workspaceParent, "FA-Talon");
    fs.mkdirSync(repoA, { recursive: true });
    fs.mkdirSync(repoB, { recursive: true });

    await initGitRepo(repoA, "https://github.com/octo/current.git");
    await initGitRepo(
      repoB,
      "https://msazure.visualstudio.com/DefaultCollection/One/_git/FA-Talon"
    );

    const parsed = parseForgeUrlOrRemote(
      "https://msazure.visualstudio.com/DefaultCollection/One/_git/FA-Talon/pullrequest/77"
    );
    expect(parsed).not.toBeNull();

    const matched = await findMatchingLocalCheckout(parsed!.forge, repoA);
    expect(matched).not.toBeNull();
    expect(path.resolve(matched!)).toBe(path.resolve(repoB));
  });
});

describe("Polyglot Structural Extraction, DI Resolution, Diffs & Improvements", () => {
  it("analyzes C# DI call chains, reconstructs removed classes, detects layer bypasses, and compares branches without checkout", async () => {
    const repoDir = createTempDir("csharp-arch");
    await initGitRepo(repoDir, "https://github.com/acme/orders-service.git");

    fs.mkdirSync(path.join(repoDir, "Controllers"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "Services"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "Repositories"), { recursive: true });

    fs.writeFileSync(
      path.join(repoDir, "Controllers", "OrdersController.cs"),
      `using System.Threading.Tasks;
[ApiController]
public class OrdersController
{
    private readonly IOrderService _orderService;
    public OrdersController(IOrderService orderService)
    {
        _orderService = orderService;
    }
    public async Task CreateOrder(string sku)
    {
        await _orderService.PlaceOrder(sku);
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Services", "OrderService.cs"),
      `public interface IOrderService
{
    Task PlaceOrder(string sku);
}

public class OrderService : IOrderService
{
    private readonly IOrderRepository _repo;
    public OrderService(IOrderRepository repo)
    {
        _repo = repo;
    }
    public async Task PlaceOrder(string sku)
    {
        await _repo.SaveOrder(sku);
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Repositories", "SqlOrderRepository.cs"),
      `public interface IOrderRepository
{
    Task SaveOrder(string sku);
}

public class SqlOrderRepository : IOrderRepository
{
    public async Task SaveOrder(string sku)
    {
        var conn = new SqlConnection("Server=db");
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Services", "LegacyAuditHelper.cs"),
      `public class LegacyAuditHelper
{
    public void WriteAudit() {}
}
`
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Initial clean architecture"], repoDir);

    // Create feature branch with:
    // 1. Deleted LegacyAuditHelper.cs (should show as removed!)
    // 2. Added FraudValidator.cs (should show as added!)
    // 3. Modified OrdersController.cs with a direct SqlOrderRepository call (layer bypass!)
    await runCmd("git", ["checkout", "-b", "feature/fraud-and-bypass"], repoDir);

    fs.unlinkSync(path.join(repoDir, "Services", "LegacyAuditHelper.cs"));

    fs.writeFileSync(
      path.join(repoDir, "Services", "FraudValidator.cs"),
      `public class FraudValidator
{
    public bool ValidateRisk(string sku)
    {
        return true;
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Controllers", "OrdersController.cs"),
      `using System.Threading.Tasks;
[ApiController]
public class OrdersController
{
    private readonly IOrderService _orderService;
    private readonly SqlOrderRepository _rawRepo;
    public OrdersController(IOrderService orderService, SqlOrderRepository rawRepo)
    {
        _orderService = orderService;
        _rawRepo = rawRepo;
    }
    public async Task CreateOrder(string sku)
    {
        await _orderService.PlaceOrder(sku);
        await _rawRepo.SaveOrder(sku);
    }
}
`
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Add fraud validator and direct repo call"], repoDir);

    // Switch back to `main` to prove MoleCode inspects `feature/fraud-and-bypass` WITHOUT checking it out!
    await runCmd("git", ["checkout", "main"], repoDir);

    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: {
        cwd: repoDir,
        kind: "compare",
        base: "main",
        branch: "feature/fraud-and-bypass"
      }
    });

    const snap = await engine.initialize();

    expect(snap.target.currentBranch).toBe("main");
    expect(snap.target.kind).toBe("compare");
    expect(snap.mainFlow.stages.length).toBeGreaterThanOrEqual(3);
    expect((snap.mainFlow.subFlows ?? []).length).toBeGreaterThanOrEqual(3);

    // Verify 100% plain-English human descriptions (zero "Key methods:" or foo() edge labels)
    for (const stage of snap.mainFlow.stages) {
      expect(stage.description).not.toContain("Key methods:");
      expect(stage.description).not.toMatch(/\(\)/);
    }
    for (const sf of snap.mainFlow.subFlows ?? []) {
      expect(sf.description).not.toContain("Key methods:");
      expect(sf.description).not.toMatch(/\(\)/);
    }
    for (const edge of snap.edges) {
      expect(edge.label ?? "").not.toMatch(/\(\)/);
    }

    const fraudNode = snap.nodes.find((n) => n.name === "FraudValidator");
    const controllerNode = snap.nodes.find((n) => n.name === "OrdersController");
    const removedNode = snap.nodes.find((n) => n.name === "LegacyAuditHelper");
    const sqlExtNode = snap.nodes.find((n) => n.externalServiceKind === "sql-database");

    expect(controllerNode?.displayName).toBe("Orders Request Handler");
    expect(sqlExtNode).toBeDefined();
    expect(fraudNode?.diffStatus).toBe("added");
    expect(controllerNode?.diffStatus).toBe("modified");
    expect(removedNode?.diffStatus).toBe("removed");

    // Verify DI resolution: OrderService -> SqlOrderRepository resolved via IOrderRepository
    const diResolvedEdge = snap.edges.find(
      (e) =>
        e.source.endsWith("::OrderService") &&
        e.target.endsWith("::SqlOrderRepository") &&
        e.isResolvedFromInterface
    );
    expect(diResolvedEdge).toBeDefined();

    // Verify Violet Improvement Recommendation for Layer Bypass (Controller -> Repository)
    const bypassImprovement = snap.improvements.find(
      (imp) => imp.category === "layer_bypass"
    );
    expect(bypassImprovement).toBeDefined();
    expect(bypassImprovement?.whatToChange).toContain("OrdersController");
    expect(bypassImprovement?.whyItMatters.length).toBeGreaterThan(20);

    engine.dispose();
  });

  it("extracts Python classes, methods, and external I/O boundaries accurately", () => {
    const py = parseSourceFile(
      "services/payment_worker.py",
      `import requests

class PaymentWorker:
    gateway_url: str

    def charge_customer(self, customer_id: str):
        resp = fetch(self.gateway_url)
        return resp
`
    );
    const cls = py.nodes.find((n) => n.name === "PaymentWorker");
    expect(cls).toBeDefined();
    expect(cls?.language).toBe("python");
    expect(cls?.methods.some((m) => m.name === "charge_customer")).toBe(true);
    expect(py.externalCalls.length).toBeGreaterThan(0);
  });

  it("extracts DecisionFact guards, retries, branches, loops, try_catch, and throws with plain-English explanations and exact line numbers", () => {
    const csCode = [
      "public class CheckoutProcessor", // line 1
      "{", // line 2
      "    public async Task ProcessCheckout(string sku, decimal amount, string[] items)", // line 3
      "    {", // line 4
      "        if (string.IsNullOrWhiteSpace(sku)) return;", // line 5 -> guard
      "        for (int attempt = 1; attempt <= maxRetries; attempt++)", // line 6 -> retry
      "        {", // line 7
      "            try", // line 8 -> try_catch
      "            {", // line 9
      "                if (amount > 5000m)", // line 10 -> branch
      "                {", // line 11
      "                    FlagHighRiskOrder(sku);", // line 12 -> non-exit branch work
      "                }", // line 13
      "                foreach (var item in items)", // line 14 -> loop
      "                {", // line 15
      "                    Console.WriteLine(item);", // line 16
      "                }", // line 17
      "            }", // line 18
      "            catch (SqlException ex)", // line 19
      "            {", // line 20
      '                throw new InvalidOperationException("Database failure", ex);', // line 21 -> throw
      "            }", // line 22
      "        }", // line 23
      "    }", // line 24
      "}" // line 25
    ].join("\n");

    const parsed = parseSourceFile("Services/CheckoutProcessor.cs", csCode);
    const procNode = parsed.nodes.find((n) => n.name === "CheckoutProcessor");
    expect(procNode).toBeDefined();

    const decisions = procNode?.decisions ?? [];
    const byKind = (kind: string) => decisions.find((d) => d.kind === kind);

    const guardDec = byKind("guard");
    expect(guardDec).toBeDefined();
    expect(guardDec?.line).toBe(5);
    expect(guardDec?.id).toBe("Services/CheckoutProcessor.cs::CheckoutProcessor:dec:5");
    expect(guardDec?.plainLanguage).toContain("Guards against");

    const retryDec = byKind("retry");
    expect(retryDec).toBeDefined();
    expect(retryDec?.line).toBe(6);
    expect(retryDec?.plainLanguage).toContain("Retries");

    const tryCatchDec = byKind("try_catch");
    expect(tryCatchDec).toBeDefined();
    expect(tryCatchDec?.line).toBe(8);
    expect(tryCatchDec?.plainLanguage).toContain("Wraps execution in error recovery block");

    const branchDec = byKind("branch");
    expect(branchDec).toBeDefined();
    expect(branchDec?.line).toBe(10);
    expect(branchDec?.plainLanguage).toContain("Branches");

    const throwDec = decisions.find((d) => d.kind === "throw" && d.line === 21);
    expect(throwDec).toBeDefined();
    expect(throwDec?.plainLanguage).toContain("Raises");

    const loopDec = byKind("loop");
    expect(loopDec).toBeDefined();
    expect(loopDec?.line).toBe(14);
    expect(loopDec?.plainLanguage).toContain("Iterates");

    for (const dec of decisions) {
      expect(dec.plainLanguage).not.toMatch(/===|!==|&&|\|\||\{|\}/);
    }

    // Verify untruncated diff hunks (> 200 lines) preserve exact @@ headers
    const largeAddedLines = Array.from(
      { length: 260 },
      (_, idx) => `+    const line${idx + 1} = ${idx + 1};`
    );
    const rawDiff = [
      "diff --git a/src/big.ts b/src/big.ts",
      "index 1111111..2222222 100644",
      "--- a/src/big.ts",
      "+++ b/src/big.ts",
      "@@ -10,2 +10,262 @@",
      " export function big() {",
      ...largeAddedLines,
      " }"
    ].join("\n");
    const diffMap = parseUnifiedDiff(rawDiff);
    const bigRecord = diffMap.get("src/big.ts");
    expect(bigRecord).toBeDefined();
    expect(bigRecord!.hunks.startsWith("@@ -10,2 +10,262 @@")).toBe(true);
    expect(bigRecord!.hunks.split("\n").length).toBe(263);
  });

  it("synthesizes chronological end-to-end FlowScenarios with FraudValidator, retired LegacyAuditHelper, and layer bypass summary", async () => {
    const repoDir = createTempDir("scenario-trace");
    await initGitRepo(repoDir, "https://github.com/acme/checkout-ledger.git");

    fs.mkdirSync(path.join(repoDir, "Controllers"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "Services"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "Repositories"), { recursive: true });

    fs.writeFileSync(
      path.join(repoDir, "Controllers", "OrdersController.cs"),
      `using System.Threading.Tasks;
[ApiController]
public class OrdersController
{
    private readonly IOrderService _orderService;
    public OrdersController(IOrderService orderService)
    {
        _orderService = orderService;
    }
    [HttpPost]
    public async Task CreateOrder(string sku)
    {
        if (string.IsNullOrEmpty(sku)) return;
        await _orderService.PlaceOrder(sku);
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Services", "LegacyAuditHelper.cs"),
      `public class LegacyAuditHelper
{
    public void WriteAudit(string sku) {}
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Services", "OrderService.cs"),
      `public interface IOrderService
{
    Task PlaceOrder(string sku);
}

public class OrderService : IOrderService
{
    private readonly IOrderRepository _repo;
    private readonly LegacyAuditHelper _audit;
    public OrderService(IOrderRepository repo, LegacyAuditHelper audit)
    {
        _repo = repo;
        _audit = audit;
    }
    public async Task PlaceOrder(string sku)
    {
        _audit.WriteAudit(sku);
        await _repo.SaveOrder(sku);
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Repositories", "SqlOrderRepository.cs"),
      `public interface IOrderRepository
{
    Task SaveOrder(string sku);
}

public class SqlOrderRepository : IOrderRepository
{
    public async Task SaveOrder(string sku)
    {
        var conn = new SqlConnection("Server=db");
    }
}
`
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Baseline order flow"], repoDir);
    await runCmd("git", ["checkout", "-b", "feature/fraud-engine"], repoDir);

    fs.unlinkSync(path.join(repoDir, "Services", "LegacyAuditHelper.cs"));

    fs.writeFileSync(
      path.join(repoDir, "Services", "FraudValidator.cs"),
      `public class FraudValidator
{
    public bool ValidateRisk(string sku)
    {
        if (string.IsNullOrEmpty(sku)) throw new ArgumentException("Missing SKU");
        return true;
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Services", "OrderService.cs"),
      `public interface IOrderService
{
    Task PlaceOrder(string sku);
}

public class OrderService : IOrderService
{
    private readonly IOrderRepository _repo;
    private readonly FraudValidator _fraudValidator;
    public OrderService(IOrderRepository repo, FraudValidator fraudValidator)
    {
        _repo = repo;
        _fraudValidator = fraudValidator;
    }
    public async Task PlaceOrder(string sku)
    {
        if (!_fraudValidator.ValidateRisk(sku))
        {
            throw new InvalidOperationException("Fraud detected");
        }
        await _repo.SaveOrder(sku);
    }
}
`
    );

    fs.writeFileSync(
      path.join(repoDir, "Controllers", "OrdersController.cs"),
      `using System.Threading.Tasks;
[ApiController]
public class OrdersController
{
    private readonly IOrderService _orderService;
    private readonly SqlOrderRepository _rawRepo;
    public OrdersController(IOrderService orderService, SqlOrderRepository rawRepo)
    {
        _orderService = orderService;
        _rawRepo = rawRepo;
    }
    [HttpPost]
    public async Task CreateOrder(string sku)
    {
        if (string.IsNullOrEmpty(sku)) return;
        await _orderService.PlaceOrder(sku);
        await _rawRepo.SaveOrder(sku);
    }
}
`
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Introduce fraud validator and direct SQL bypass"], repoDir);

    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: {
        cwd: repoDir,
        kind: "compare",
        base: "main",
        branch: "feature/fraud-engine"
      }
    });

    const snap = await engine.initialize();
    const scenarios = snap.scenarios ?? [];
    expect(scenarios.length).toBeGreaterThanOrEqual(1);

    const primary = scenarios[0];
    expect(primary.rank).toBe(1);
    expect(primary.triggerKind).toBe("http_route");
    expect(primary.triggerLabel).toContain("HTTP API");
    expect(primary.diffStatus).toBe("modified");
    expect(primary.title).not.toMatch(/\.cs|\(\)|OrdersController/);
    expect(primary.story).not.toMatch(/\.cs|\(\)/);
    expect(primary.changedStepsCount).toBeGreaterThanOrEqual(3);
    expect(primary.improvementIds.length).toBeGreaterThan(0);

    const stepNodeNames = primary.steps.map((s) => s.nodeId.split("::").pop());
    const idxController = stepNodeNames.indexOf("OrdersController");
    const idxService = stepNodeNames.indexOf("OrderService");
    const idxFraud = stepNodeNames.indexOf("FraudValidator");
    const idxLegacy = stepNodeNames.indexOf("LegacyAuditHelper");
    const idxRepo = stepNodeNames.indexOf("SqlOrderRepository");

    expect(idxController).toBe(0);
    expect(idxService).toBeGreaterThan(idxController);
    expect(idxFraud).toBeGreaterThan(idxService);
    expect(idxLegacy).toBeGreaterThan(idxService);
    expect(idxRepo).toBeGreaterThan(idxFraud);

    const retiredStep = primary.steps[idxLegacy];
    expect(retiredStep.diffStatus).toBe("removed");
    expect(retiredStep.behavioralChange).toBe("Retired legacy step removed in this change");

    const fraudStep = primary.steps[idxFraud];
    expect(fraudStep.diffStatus).toBe("added");
    expect(fraudStep.decisions.some((d) => d.diffStatus === "added")).toBe(true);

    const serviceStep = primary.steps[idxService];
    expect(
      serviceStep.collaboratorNodeIds.some((id) => id.endsWith("::IOrderService"))
    ).toBe(true);
    expect(serviceStep.contracts.length).toBeGreaterThan(0);

    expect(primary.externalDependencies.some((e) => e.kind === "sql-database")).toBe(true);
    expect(primary.behavioralDiffSummary).toBeDefined();
    expect(primary.behavioralDiffSummary).toContain("Fraud Validator");
    expect(primary.behavioralDiffSummary).toContain("bypass");
    expect(primary.behavioralDiffSummary).toContain("retires Legacy Audit");

    // Verify "Why" (changeRationale) is extracted cleanly from the branch commit message
    expect(primary.changeRationale).toBeDefined();
    expect(primary.changeRationale).toContain("fraud validator");
    expect(primary.changeRationaleSource).toBe("commit");
    expect(fraudStep.changeRationale).toContain("fraud validator");

    // Verify L0 `change` layer contains ONLY flow-level annotations (no step IDs bloated into L0!)
    const l0ChangeLayer = (snap.layers ?? []).find((l) => l.kind === "change");
    expect(l0ChangeLayer).toBeDefined();
    expect(l0ChangeLayer!.depthLevel).toBe(0);
    expect(l0ChangeLayer!.scopeId).toBe("system");
    const scenarioIdSet = new Set(scenarios.map((s) => s.id));
    for (const targetKey of Object.keys(l0ChangeLayer!.nodeAnnotations)) {
      expect(scenarioIdSet.has(targetKey)).toBe(true);
    }

    // Verify lazy per-flow L1/L2 overlays: changed flow emits L1 + L2 change overlays!
    const scopedChanged = produceScopedFlowLayers(snap, primary.id);
    const l1Change = scopedChanged.find(
      (l) => l.kind === "change" && l.depthLevel === 1
    );
    const l2Change = scopedChanged.find(
      (l) => l.kind === "change" && l.depthLevel === 2
    );
    expect(l1Change).toBeDefined();
    expect(l1Change!.scopeId).toBe(primary.id);
    expect(l2Change).toBeDefined();

    engine.dispose();
  });

  it("loads molecode-comprehension SKILL.md, drops an unknown id in code and retries only for the node left unexplained", async () => {
    const skillMd = loadComprehensionSkillMarkdown();
    expect(skillMd).toContain("molecode-comprehension");
    expect(skillMd).toContain("Pair every change with both What Changed and Why It Changed");

    let callIdx = 0;
    const result = await runSemanticComprehensionOperation(
      {
        phase: "shard",
        language: "en",
        repoName: "checkout-service",
        stages: [{ id: "stage-api", layer: "api", currentTitle: "API" }],
        nodes: [
          {
            id: "node-checkout",
            name: "CheckoutController",
            layer: "api",
            file: "CheckoutController.cs",
            diffStatus: "modified",
            methods: [{ name: "SubmitCheckout", diffStatus: "modified" }],
            diffExcerpt: '+ if (!sku) throw new Error("Missing SKU");'
          }
        ]
      },
      async (prompt) => {
        callIdx += 1;
        if (callIdx === 1) {
          // 1st attempt explains a hallucinated nodeId instead of the real one: the id is dropped, the real node is unexplained
          return {
            text: JSON.stringify({
              narrative: "Checks checkout requests before saving.",
              stages: {},
              subFlows: {},
              nodes: {
                "hallucinated-id": {
                  summary: "Invalid node id should be rejected."
                }
              }
            })
          };
        }
        // 2nd attempt is asked for the node it left out, not told about the dropped id
        expect(prompt).toContain("No usable summary for 1 node(s)");
        return {
          text: JSON.stringify({
            narrative: "Checks checkout requests and saves valid orders.",
            stages: {
              "stage-api": {
                title: "Checkout Entry",
                subtitle: "HTTP Intake",
                description: "Accepts checkout requests and checks inputs early."
              }
            },
            subFlows: {},
            nodes: {
              "node-checkout": {
                role: "HTTP Request Intake",
                summary: "Accepts checkout requests and rejects missing SKUs early.",
                diffSummary: "Blocks empty SKU requests before calling downstream services.",
                changeRationale: "Prevents invalid orders from reaching payment processing."
              }
            },
            concepts: [
              {
                term: "Idempotency Key",
                fullName: "Request Idempotency Key",
                category: "Reliability",
                shortTip: "Prevents duplicate charges if the client retries.",
                detailedExplanation: "Stores a unique request key so retries return the original result.",
                concreteExample: "Sending Idempotency-Key: ord_123 twice charges once."
              }
            ]
          })
        };
      }
    );

    expect(result.approved).toBe(true);
    expect(result.attempts).toBe(2);
    expect(result.output?.nodes["node-checkout"]?.changeRationale).toBe(
      "Prevents invalid orders from reaching payment processing."
    );
    expect(result.output?.concepts).toHaveLength(1);
  });

  it("does not push a snapshot when a refresh changes nothing, and ignores test-results/ writes", async () => {
    const repoDir = createTempDir("emit-guard");
    await initGitRepo(repoDir);
    fs.mkdirSync(path.join(repoDir, "src"));
    const sourcePath = path.join(repoDir, "src", "orders.ts");
    fs.writeFileSync(sourcePath, "export function placeOrder(id: string) {\n  return id;\n}\n");
    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "init"], repoDir);

    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repoDir } });
    let pushes = 0;
    engine.on("snapshot", () => pushes++);
    const first = await engine.initialize();
    expect(pushes).toBe(1);

    fs.mkdirSync(path.join(repoDir, "test-results"));
    fs.writeFileSync(path.join(repoDir, "test-results", "trace.json"), "{}");
    expect(await engine.refresh()).toBe(first);
    expect(pushes).toBe(1);
    expect(isInAnalysisIgnoredDir("test-results/trace.json")).toBe(true);
    expect(isInAnalysisIgnoredDir("src/orders.ts")).toBe(false);

    fs.writeFileSync(
      sourcePath,
      "export function placeOrder(id: string) {\n  return id;\n}\nexport function cancelOrder(id: string) {\n  return id;\n}\n"
    );
    expect(await engine.refresh()).not.toBe(first);
    expect(pushes).toBe(2);
  });

  it("analyzes MoleCode itself with zero SQL/EventHub/Kusto false positives and true App -> api -> http-server -> engine edges", async () => {
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: {
        cwd: process.cwd()
      }
    });

    const snap = await engine.initialize();

    // 1. Zero false-positive external service detections from string/regex literals or demoData
    const extKinds = snap.nodes
      .filter((n) => n.kind === "external")
      .map((n) => n.externalServiceKind);
    expect(extKinds).not.toContain("sql-database");
    expect(extKinds).not.toContain("azure-eventhub");
    expect(extKinds).not.toContain("kusto");
    expect(extKinds).not.toContain("blob-storage");
    expect(extKinds).toContain("git-vcs");
    expect(extKinds).toContain("github");

    // 2. App.tsx must NOT have any bogus cross-module edge to cli.ts
    const appNode = snap.nodes.find((n) => n.filePath === "src/ui/App.tsx");
    const apiNode = snap.nodes.find((n) => n.filePath === "src/ui/api.ts");
    const httpServerNode = snap.nodes.find(
      (n) => n.filePath === "src/server/http-server.ts"
    );
    const engineNode = snap.nodes.find(
      (n) => n.filePath === "src/core/engine.ts" && n.name === "MoleCodeEngine"
    );
    const cliNode = snap.nodes.find((n) => n.filePath === "src/cli.ts");

    expect(appNode).toBeDefined();
    expect(apiNode).toBeDefined();
    expect(httpServerNode).toBeDefined();
    expect(engineNode).toBeDefined();
    expect(cliNode).toBeDefined();

    const bogusAppToCli = snap.edges.find(
      (e) => e.source === appNode!.id && e.target === cliNode!.id
    );
    expect(bogusAppToCli).toBeUndefined();

    // 3. Verify true full-stack execution path: App.tsx -> api.ts -> http-server.ts -> engine.ts
    const appToApi = snap.edges.find(
      (e) => e.source === appNode!.id && e.target === apiNode!.id
    );
    const apiToHttpServer = snap.edges.find(
      (e) =>
        e.source === apiNode!.id &&
        e.target === httpServerNode!.id &&
        e.label === "HTTP API request"
    );
    const httpServerToEngine = snap.edges.find(
      (e) => e.source === httpServerNode!.id && e.target === engineNode!.id
    );

    expect(appToApi).toBeDefined();
    expect(apiToHttpServer).toBeDefined();
    expect(httpServerToEngine).toBeDefined();

    // 4. Verify node & scenario prose is clean and never contains constructor/super or union/type noise
    expect(engineNode!.methods.map((m) => m.name)).not.toContain("super");
    for (const node of snap.nodes) {
      expect(node.summary).not.toMatch(/\|\s*(?:null|undefined)\b|Promise<|\[\]/i);
      expect(node.summary.toLowerCase()).not.toContain("document element");
    }
    for (const sc of snap.scenarios ?? []) {
      expect(sc.story.length).toBeGreaterThan(15);
      expect(sc.story.toLowerCase()).not.toContain("to super");
      expect(sc.story).not.toMatch(/\|\s*(?:null|undefined)\b|Promise<|\[\]/i);
      expect(sc.story).not.toMatch(/Evaluates \d+ control-flow guard/i);
      expect(
        sc.externalDependencies.some((d) => d.kind === "sql-database")
      ).toBe(false);
      for (const st of sc.steps) {
        expect(st.story.length).toBeGreaterThan(12);
        expect(st.story.toLowerCase()).not.toContain("to super");
        expect(st.story).not.toMatch(/\|\s*(?:null|undefined)\b|Promise<|\[\]/i);
      }
    }

    // 5. Provable Flow Completeness, Journey Linking & Coverage Proof on MoleCode itself
    const scenarios = snap.scenarios ?? [];
    const coverage = snap.flowCoverage!;
    expect(coverage).toBeDefined();
    expect(scenarios.length).toBeGreaterThanOrEqual(
      coverage.detectedEntrypointCount
    );
    expect(scenarios.length).toBeGreaterThanOrEqual(7);

    // Every detected node-level entrypoint is represented by a flow (zero missing entrypoints!)
    const triggerNodes = snap.nodes.filter(
      (n) =>
        n.kind !== "external" &&
        n.kind !== "interface" &&
        n.diffStatus !== "removed" &&
        Boolean(n.triggerKind)
    );
    expect(triggerNodes.length).toBeGreaterThanOrEqual(5);
    const scenarioEntryIds = new Set(scenarios.map((s) => s.entrypointId));
    for (const tn of triggerNodes) {
      expect(scenarioEntryIds.has(tn.id)).toBe(true);
    }

    // Verify Defect 3 fix: `src/ui/concepts.ts` is NEVER misclassified as an MCP tool or flow entrypoint!
    const conceptsNode = snap.nodes.find(
      (n) => n.filePath === "src/ui/concepts.ts"
    );
    expect(conceptsNode).toBeDefined();
    expect(conceptsNode!.triggerKind).toBeUndefined();
    expect(
      scenarios.some((s) => s.entrypointId?.startsWith("src/ui/concepts.ts"))
    ).toBe(false);

    // Verify Defect 2 fix: internal module helper functions & UI layout helpers are NEVER promoted to flows!
    const flowEntryIds = scenarios.map((s) => s.entrypointId ?? "");
    expect(
      flowEntryIds.some((id) =>
        /getSharedServer|resolveDefaultStaticDir|resolveExtensionDefaultCwd|formatSnapshotSummaryMarkdown|initialize$|worldLayoutEngine|humanizeNodeName|pointsToRoundedOrthogonal|simplifyCollinearPoints|resolveFallbackLayers/i.test(
          id
        )
      )
    ).toBe(false);

    // Verify Defect 1 fix: `src/ui/main.tsx` bootstrap root IS covered, and `index.ts` re-export barrels are NOT unreached!
    const unreachedPaths = coverage.unreachedModules.map((u) => u.filePath);
    expect(unreachedPaths).not.toContain("src/ui/main.tsx");
    expect(unreachedPaths).not.toContain("src/index.ts");
    expect(unreachedPaths).not.toContain("src/providers/index.ts");

    // Every flow starts at a real trigger: never at a barrel, a helper, or an inferred root.
    const nodeByIdForFlows = new Map(snap.nodes.map((n) => [n.id, n]));
    for (const sc of scenarios) {
      const entryNode = nodeByIdForFlows.get(sc.entrypointId?.split("::").slice(0, 2).join("::") ?? "");
      expect(sc.inferred ?? false).toBe(false);
      expect(entryNode?.triggerKind ?? entryNode?.isBootstrapRoot).toBeTruthy();
      expect(entryNode?.isBarrel ?? false).toBe(false);
      expect(sc.entrypointId).not.toMatch(/(^|\/)index\.ts::/);
    }

    // Pre-AI prose never lists function names and never labels a step with a symbol name.
    for (const sc of scenarios) {
      for (const st of sc.steps) {
        const stepNode = nodeByIdForFlows.get(st.nodeId);
        const methodPhrases = (stepNode?.methods ?? [])
          .map((m) => m.name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase())
          .filter((phrase) => phrase.includes(" "));
        const namedMethods = methodPhrases.filter((phrase) =>
          st.story.toLowerCase().includes(phrase)
        );
        expect(namedMethods.length).toBeLessThanOrEqual(1);
        expect(st.story).not.toMatch(/\bincluding\b/);
        expect(st.role.toLowerCase()).not.toContain(stepNode!.name.toLowerCase());
      }
      expect(sc.story).not.toMatch(/\bincluding\b/);
    }
    expect(
      coverage.coveredModuleIds.some((id) => id.startsWith("src/ui/main.tsx::"))
    ).toBe(true);
    for (const dead of coverage.unreachedModules) {
      expect(dead.evidence).toBeDefined();
    }

    // Verify `snapshot.layers` exposes L0 thematic MapLayers with real counts, and unchanged flows emit NO L1 change overlay!
    expect(snap.layers).toBeDefined();
    const layerKinds = (snap.layers ?? []).map((l) => l.kind);
    expect(layerKinds).toEqual([
      "change",
      "planned",
      "improvements",
      "journeys",
      "external-services",
      "coverage"
    ]);
    const impLayer = (snap.layers ?? []).find((l) => l.kind === "improvements");
    expect(impLayer!.count).toBe(snap.improvements.length);
    expect(impLayer!.count).toBeGreaterThan(0);

    const unchangedFlow = scenarios.find(
      (s) => s.diffStatus === "unchanged" && s.changedStepsCount === 0
    );
    if (unchangedFlow) {
      const scopedForUnchanged = produceScopedFlowLayers(snap, unchangedFlow.id);
      expect(
        scopedForUnchanged.some((l) => l.kind === "change")
      ).toBe(false);
    }

    // UI App flow step links directly into the HTTP server flow via `continuesInto`, and HTTP server records `calledFrom`
    const uiAppFlow = scenarios.find((s) => s.entrypointId === appNode!.id);
    const httpFlow = scenarios.find(
      (s) => s.entrypointId === httpServerNode!.id && !s.parentFlowId
    );
    expect(uiAppFlow).toBeDefined();
    expect(httpFlow).toBeDefined();
    expect(
      uiAppFlow!.steps.some((st) => st.continuesInto?.includes(httpFlow!.id))
    ).toBe(true);
    expect(uiAppFlow!.continuesInto).toContain(httpFlow!.id);
    expect(httpFlow!.calledFrom).toContain(uiAppFlow!.id);

    // Coverage invariant: every non-trivial module is either in >= 1 flow OR listed in unreachedModules
    const allFlowCoveredIds = new Set<string>();
    for (const sc of scenarios) {
      for (const st of sc.steps) {
        allFlowCoveredIds.add(st.nodeId);
        for (const cid of st.collaboratorNodeIds) {
          allFlowCoveredIds.add(cid);
        }
      }
    }
    const unreachedIdSet = new Set(
      coverage.unreachedModules.map((u) => u.nodeId)
    );
    expect(coverage.coveredCount + coverage.unreachedModules.length).toBe(
      coverage.totalNonTrivialModules
    );
    for (const cid of coverage.coveredModuleIds) {
      expect(allFlowCoveredIds.has(cid)).toBe(true);
      expect(unreachedIdSet.has(cid)).toBe(false);
    }

    engine.dispose();
  });

  it("proves >8 entrypoints render without truncation, links cross-service journeys, and surfaces unreached modules on a multi-service fixture", async () => {
    const repoDir = createTempDir("complete-coverage");
    await initGitRepo(repoDir, "https://github.com/acme/omniflow-platform.git");

    fs.mkdirSync(path.join(repoDir, "src", "ui"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "api"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "workers"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "cli"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "services"), { recursive: true });

    // UI App calling /api/orders
    fs.writeFileSync(
      path.join(repoDir, "src", "ui", "OrdersWorkspaceApp.tsx"),
      `export function OrdersWorkspaceApp() {
  return fetch("/api/orders/submit");
}
`
    );

    // 6 distinct HTTP controllers
    for (let i = 1; i <= 6; i += 1) {
      fs.writeFileSync(
        path.join(repoDir, "src", "api", `Domain${i}Controller.ts`),
        `import { CoreFulfillmentService } from "../services/CoreFulfillmentService.js";
export class Domain${i}Controller {
  private readonly svc: CoreFulfillmentService;
  constructor(svc: CoreFulfillmentService) { this.svc = svc; }
  public async handleEndpoint${i}(id: string) {
    const pathname = "/api/orders/submit";
    if (pathname.startsWith("/api/")) {
      return this.svc.fulfillOrder(id);
    }
    return null;
  }
}
`
      );
    }

    // Event consumer + Scheduled job + CLI entrypoint (total >= 10 entrypoints!)
    fs.writeFileSync(
      path.join(repoDir, "src", "workers", "BillingStreamConsumer.ts"),
      `export class BillingStreamConsumer {
  public async consumeBatch(batchId: string) {
    return batchId.trim();
  }
}
`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "workers", "NightlyReconciliationScheduler.ts"),
      `import cron from "node-cron";
export class NightlyReconciliationScheduler {
  public startSchedule() {
    cron.schedule("0 2 * * *", () => {});
  }
}
`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "cli", "cli.ts"),
      `export function runCli() {
  const args = process.argv.slice(2);
  return args.length;
}
`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "services", "CoreFulfillmentService.ts"),
      `export class CoreFulfillmentService {
  public async fulfillOrder(id: string) {
    return id;
  }
}
`
    );

    // Deliberately unwired / dead module that no entrypoint calls or imports!
    fs.writeFileSync(
      path.join(repoDir, "src", "services", "OrphanLegacyExporter.ts"),
      `export class OrphanLegacyExporter {
  public exportCsv(): string {
    return "id,amount";
  }
}
`
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Multi-entrypoint + orphan fixture"], repoDir);

    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repoDir }
    });
    const snap = await engine.initialize();
    engine.dispose();

    const scenarios = snap.scenarios ?? [];
    const cov = snap.flowCoverage!;
    expect(cov.detectedEntrypointCount).toBeGreaterThanOrEqual(10);
    expect(scenarios.length).toBeGreaterThanOrEqual(cov.detectedEntrypointCount);
    expect(scenarios.length).toBeGreaterThan(8);

    // OrphanLegacyExporter is explicitly surfaced in `unreachedModules` ("Not part of any flow")!
    expect(
      cov.unreachedModules.some((m) => m.name === "OrphanLegacyExporter")
    ).toBe(true);
    expect(cov.coveredCount + cov.unreachedModules.length).toBe(
      cov.totalNonTrivialModules
    );
  });
});

function buildLayerFixture(): MoleCodeSnapshot {
  const step = (
    id: string,
    nodeId: string,
    diffStatus: DiffStatus,
    extra: Partial<ScenarioStep> = {}
  ): ScenarioStep => ({
    id,
    order: 1,
    title: id,
    role: "Request handler",
    story: "Takes the order.",
    diffStatus,
    nodeId,
    collaboratorNodeIds: [],
    filePath: `${nodeId}.ts`,
    startLine: 1,
    endLine: 40,
    decisions: [],
    contracts: [],
    externalDependencies: [],
    improvementIds: [],
    ...extra
  });
  const node = (id: string, diffStatus: DiffStatus, methods: MemberMethod[] = []): ArchNode => ({
    id,
    name: id,
    kind: "module",
    language: "typescript",
    layer: "application",
    filePath: `${id}.ts`,
    startLine: 1,
    endLine: 40,
    diffStatus,
    inBlastRadius: false,
    summary: "",
    implementsInterfaces: [],
    fields: [],
    methods,
    improvementIds: []
  });
  const method = (id: string, diffStatus: DiffStatus, startLine: number): MemberMethod => ({
    id,
    name: id.split("#")[1]!,
    signature: `${id}()`,
    startLine,
    endLine: startLine + 5,
    diffStatus,
    callsInternal: [],
    callsExternal: []
  });
  const flow = (id: string, steps: ScenarioStep[], extra: Partial<FlowScenario> = {}): FlowScenario => ({
    id,
    rank: 1,
    title: id,
    triggerKind: "http_route",
    triggerLabel: "HTTP",
    story: "",
    outcome: "",
    diffStatus: "unchanged",
    steps,
    externalDependencies: [],
    improvementIds: [],
    decisionsCount: 0,
    changedStepsCount: steps.filter((s) => s.diffStatus !== "unchanged").length,
    ...extra
  });

  const changedStep = step("flow-a:step:1", "checkout", "modified", {
    decisions: [
      { id: "rule-sku", kind: "guard", predicateSource: "!sku", plainLanguage: "Stops when the SKU is missing", line: 3, diffStatus: "added" },
      { id: "rule-old", kind: "guard", predicateSource: "x", plainLanguage: "Unchanged rule", line: 9, diffStatus: "unchanged" }
    ],
    contracts: [
      {
        id: "checkout:contract",
        name: "Order",
        displayName: "Order Payload",
        diffStatus: "modified",
        fields: [{ name: "coupon", typeName: "string", diffStatus: "added" }]
      }
    ],
    improvementIds: ["imp-coupling"],
    diffHunk: "@@ -1 +1 @@"
  });
  const steadyStep = step("flow-a:step:2", "ledger", "unchanged");
  const otherStep = step("flow-b:step:1", "reports", "unchanged");

  return {
    generatedAt: "",
    target: { kind: "pr", repoPath: path.join(os.tmpdir(), "molecode-no-such-repo") } as MoleCodeSnapshot["target"],
    capabilities: {} as MoleCodeSnapshot["capabilities"],
    stats: { totalFiles: 3, totalNodes: 3, totalEdges: 1, addedNodes: 0, modifiedNodes: 7, removedNodes: 0, blastRadiusNodes: 0, improvementsCount: 1 },
    mainFlow: { narrative: "", source: "deterministic", stages: [], edges: [] },
    nodes: [
      node("checkout", "modified", [method("checkout#placeOrder", "modified", 2), method("checkout#helper", "unchanged", 20)]),
      node("ledger", "unchanged"),
      node("reports", "unchanged")
    ],
    edges: [
      { id: "e1", source: "checkout", target: "ledger", kind: "calls", diffStatus: "added" },
      { id: "e1b", source: "checkout", target: "ledger", kind: "calls", targetMethod: "post", diffStatus: "added" },
      { id: "e1c", source: "checkout", target: "ledger", kind: "imports", diffStatus: "added" }
    ],
    scenarios: [
      flow("flow-a", [changedStep, steadyStep], { diffStatus: "modified", improvementIds: ["imp-coupling"] }),
      flow("flow-b", [otherStep])
    ],
    improvements: [
      {
        id: "imp-coupling",
        title: "Split checkout",
        severity: "medium",
        category: "high_coupling",
        whatToChange: "Extract pricing",
        whyItMatters: "Checkout changes too often",
        affectedNodeIds: ["checkout"],
        affectedStageIds: [],
        affectedFiles: ["checkout.ts"],
        suggestedPrompt: "",
        source: "static"
      },
      {
        id: "imp-orphan",
        title: "Remove dead exporter",
        severity: "opportunity",
        category: "god_component",
        whatToChange: "Delete it",
        whyItMatters: "Nobody calls it",
        affectedNodeIds: ["exporter"],
        affectedStageIds: [],
        affectedFiles: ["exporter.ts"],
        suggestedPrompt: "",
        source: "static"
      }
    ],
    pinnedChanges: [
      { id: "pin-ledger", targetType: "node", targetId: "ledger", targetLabel: "Ledger", instruction: "Batch ledger writes", createdAt: "" },
      { id: "pin-line", targetType: "method", targetId: "checkout#placeOrder", targetLabel: "placeOrder", filePath: "checkout.ts", line: 3, instruction: "Log the SKU", createdAt: "" }
    ]
  };
}

describe("Per-level, region-scoped map overlays", () => {
  it("keeps the L0 overlays at flow level with counts of what they show", () => {
    const snap = buildLayerFixture();
    const layers = produceAllMapLayers(snap);
    const change = layers.find((l) => l.kind === "change")!;
    expect(change.key).toBe("change:L0:system");
    expect(Object.keys(change.nodeAnnotations)).toEqual(["flow-a"]);
    expect(change.count).toBe(1);
    expect(change.extent?.anchorIds).toEqual(["flow-a"]);

    const flowIds = new Set(["flow-a", "flow-b"]);
    for (const layer of layers.filter((l) => ["change", "planned", "improvements"].includes(l.kind))) {
      expect(layer.depthLevel).toBe(0);
      for (const anchor of Object.keys(layer.nodeAnnotations)) {
        expect(flowIds.has(anchor)).toBe(true);
      }
    }

    const planned = layers.find((l) => l.kind === "planned")!;
    expect(Object.keys(planned.nodeAnnotations)).toEqual(["flow-a"]);
    expect(planned.count).toBe(2);

    // One hotspot sits on a flow, the other is outside every flow; both are counted, neither is misplaced.
    const improvements = layers.find((l) => l.kind === "improvements")!;
    expect(Object.keys(improvements.nodeAnnotations)).toEqual(["flow-a"]);
    expect(improvements.regionOverlays[0]?.items.map((i) => i.id)).toEqual(["imp-orphan"]);
    expect(improvements.count).toBe(2);
  });

  it("diving into a changed flow loads only that flow's overlays, sized to each level", () => {
    const snap = buildLayerFixture();
    const scoped = produceScopedFlowLayers(snap, "flow-a");
    const inScope = new Set(["flow-a", "flow-a:step:1", "flow-a:step:2"]);
    for (const layer of scoped) {
      expect(inScope.has(layer.scopeId!)).toBe(true);
      expect(layer.key).toBe(`${layer.kind}:L${layer.depthLevel}:${layer.scopeId}`);
      expect(layer.count).toBeGreaterThan(0);
    }
    expect(new Set(scoped.map((l) => l.key)).size).toBe(scoped.length);

    const l1Change = scoped.find((l) => l.key === "change:L1:flow-a")!;
    expect(Object.keys(l1Change.nodeAnnotations)).toEqual(["flow-a:step:1"]);
    expect(l1Change.edgeOverlays.map((e) => `${e.sourceId}->${e.targetId}`)).toEqual([
      "flow-a:step:1->flow-a:step:2"
    ]);
    expect(l1Change.count).toBe(2);

    const l2Change = scoped.find((l) => l.key === "change:L2:flow-a:step:1")!;
    expect(Object.keys(l2Change.nodeAnnotations).sort()).toEqual(["checkout:contract", "rule-sku"]);
    expect(l2Change.count).toBe(2);

    const l3Change = scoped.find((l) => l.key === "change:L3:flow-a:step:1")!;
    expect(Object.keys(l3Change.nodeAnnotations)).toEqual(["checkout#placeOrder"]);
    expect(l3Change.extent?.file).toEqual({ path: "checkout.ts", startLine: 1, endLine: 40 });

    // The unchanged step in a changed flow gets no change overlay at any level.
    expect(scoped.some((l) => l.kind === "change" && l.scopeId === "flow-a:step:2")).toBe(false);

    expect(Object.keys(scoped.find((l) => l.key === "planned:L1:flow-a")!.nodeAnnotations).sort()).toEqual([
      "flow-a:step:1",
      "flow-a:step:2"
    ]);
    expect(Object.keys(scoped.find((l) => l.key === "planned:L3:flow-a:step:1")!.nodeAnnotations)).toEqual([
      "checkout#placeOrder"
    ]);
    expect(scoped.find((l) => l.key === "improvements:L1:flow-a")!.count).toBe(1);
  });

  it("an unchanged flow has no change overlay at any level, and lookups by (level, scope) agree", () => {
    const snap = buildLayerFixture();
    const scoped = produceScopedFlowLayers(snap, "flow-b");
    expect(scoped.some((l) => l.kind === "change")).toBe(false);
    expect(produceScopedLayers(snap, 1, "flow-b")).toEqual([]);
    expect(produceScopedLayers(snap, 2, "flow-a:step:1").map((l) => l.key).sort()).toEqual([
      "change:L2:flow-a:step:1",
      "improvements:L2:flow-a:step:1"
    ]);
    expect(produceScopedLayers(snap, 0, "flow-a")).toEqual([]);
    expect(produceScopedLayers(snap, 0, "system").every((l) => l.depthLevel === 0)).toBe(true);
  });
});

describe("Deep questions about a selected flow", () => {
  function fixtureWithCode(): MoleCodeSnapshot {
    const snap = buildLayerFixture();
    snap.target = { ...snap.target, repoName: "shop", displayLabel: "shop" };
    snap.nodes = snap.nodes.map((n) =>
      n.id === "ledger"
        ? { ...n, codeSnippet: "export function recordEntry(sku: string) {\n  db.insert(sku);\n}" }
        : n
    );
    return snap;
  }

  it("grounds the prompt in the flow's steps, code locations, snippets and diffs", async () => {
    let prompt = "";
    const res = await answerDeepQuestion(
      fixtureWithCode(),
      { question: "Where is the entry written?", elementType: "stage", elementId: "flow-a", language: "en" },
      async (p) => {
        prompt = p;
        return "ok";
      }
    );
    expect(prompt).toContain("Selected Flow: flow-a");
    expect(prompt).toContain("checkout.ts:1-40");
    expect(prompt).toContain("ledger.ts:1-40");
    expect(prompt).toContain("db.insert(sku);");
    expect(prompt).toContain("@@ -1 +1 @@");
    expect(prompt).not.toContain("reports.ts");
    expect(res.referencedFiles).toEqual(["checkout.ts", "ledger.ts"]);
  });

  it("tells the model where control comes into a layer: journeys that start in it and callers further out", async () => {
    const snap = fixtureWithCode();
    const node = (id: string, extra: object = {}) => ({
      id,
      name: id === "web" ? "Web client" : id === "api" ? "Checkout API" : "Reports",
      purpose: "",
      calls: [],
      flows: ["flow-a"],
      children: [],
      modules: [],
      childCount: 0,
      ...extra
    });
    snap.architecture = {
      layers: [
        node("web"),
        node("api", { flowSteps: { "flow-a": [0, 2] }, enteredFrom: [{ fromLayerId: "web", weight: 3 }] }),
        node("reports")
      ]
    } as never;
    let prompt = "";
    await answerDeepQuestion(
      snap,
      { question: "Where does it start?", elementType: "stage", elementId: "api", language: "en" },
      async (p) => {
        prompt = p;
        return "ok";
      }
    );
    const flow = snap.scenarios!.find((sc) => sc.id === "flow-a")!;
    expect(prompt).toContain(`- starts here: ${flow.title} (${flow.triggerLabel})`);
    expect(prompt).toContain("- called from Web client");
  });

  it("answers a question about a step with no part of its own from its journey, and knows it is there", async () => {
    let prompt = "";
    const req = { question: "What happens here?", elementType: "node" as const, elementId: "flow-a:step:2", language: "en" as const };
    expect(knowsQuestionElement(fixtureWithCode(), req)).toBe(true);
    await answerDeepQuestion(fixtureWithCode(), req, async (p) => {
      prompt = p;
      return "ok";
    });
    expect(prompt).toContain("Selected Flow: flow-a");
    // The step asked about is named, so two steps of one journey never get the same question.
    expect(prompt).toContain("Selected step: flow-a:step:2");
    let other = "";
    await answerDeepQuestion(fixtureWithCode(), { ...req, elementId: "flow-a:step:1" }, async (p) => {
      other = p;
      return "ok";
    });
    expect(other).toContain("Selected step: flow-a:step:1");
    expect(other).not.toContain("Selected step: flow-a:step:2");
    expect(knowsQuestionElement(fixtureWithCode(), { ...req, elementId: "flow-z:step:9" })).toBe(false);
  });
  it("answers offline with the flow's steps and code evidence instead of an empty stub", async () => {
    const prev = process.env.MOLECODE_DISABLE_CLI_AGENT;
    process.env.MOLECODE_DISABLE_CLI_AGENT = "1";
    try {
      const res = await answerDeepQuestion(fixtureWithCode(), {
        question: "Where is the entry written?",
        elementType: "stage",
        elementId: "flow-a",
        language: "en"
      });
      expect(res.provider).toBe("deterministic-structural");
      // Plain words: the steps by name, no file locations, and no question repeated back.
      expect(res.answer).toMatch(/\d\. \*\*flow-a:step:2\*\* — /);
      expect(res.answer).not.toContain("ledger.ts:1-40");
      expect(res.answer).not.toContain("Where is the entry written?");
      expect(res.answer).toContain("```ts\nexport function recordEntry(sku: string) {");
    } finally {
      if (prev === undefined) delete process.env.MOLECODE_DISABLE_CLI_AGENT;
      else process.env.MOLECODE_DISABLE_CLI_AGENT = prev;
    }
  });

  it("asks the model to answer in the requested language instead of the question's", async () => {
    let prompt = "";
    await answerDeepQuestion(
      fixtureWithCode(),
      { question: "Where is the entry written?", elementType: "stage", elementId: "flow-a", language: "he" },
      async (p) => {
        prompt = p;
        return "ok";
      }
    );
    expect(prompt).toContain("in Hebrew (עברית).");
    expect(prompt).not.toContain("same language as the developer's question");
  });

  it("says how far the answer is, asks with the answer skill, and stops without falling back to the map", async () => {
    const stages: AskStage[] = [];
    let prompt = "";
    await answerDeepQuestion(
      fixtureWithCode(),
      { question: "Where is the entry written?", elementType: "stage", elementId: "flow-a", language: "en" },
      async (p) => {
        prompt = p;
        return "ok";
      },
      { onStage: (s) => stages.push(s) }
    );
    expect(stages).toEqual([{ stage: "map" }, { stage: "asking", provider: "custom-agent" }]);
    expect(prompt).toContain("Answer the question in the first sentence");

    // Stopped while the model writes: the call is told, and nothing is answered instead.
    const stop = new AbortController();
    let toldToStop = false;
    const stopped = answerDeepQuestion(
      fixtureWithCode(),
      { question: "Where is the entry written?", elementType: "stage", elementId: "flow-a", language: "en" },
      (_p, _s, _r, { signal }) =>
        new Promise<string>((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            toldToStop = true;
            reject(new Error("stopped"));
          });
        }),
      { signal: stop.signal }
    );
    stop.abort();
    await expect(stopped).rejects.toThrow();
    expect(toldToStop).toBe(true);
  });

  it("answers offline in Hebrew when Hebrew is requested, keeping code and paths as written", async () => {
    const prev = process.env.MOLECODE_DISABLE_CLI_AGENT;
    process.env.MOLECODE_DISABLE_CLI_AGENT = "1";
    try {
      const res = await answerDeepQuestion(fixtureWithCode(), {
        question: "איפה נכתבת הרשומה?",
        elementType: "stage",
        elementId: "flow-a",
        language: "he"
      });
      const answer = stripBidiIsolates(res.answer);
      expect(answer).toContain("**שלבים (2):**");
      expect(answer).toContain("**ראיות מהקוד:**");
      expect(answer).toContain("```ts\nexport function recordEntry(sku: string) {");
      expect(answer).not.toMatch(/Steps \(|Code evidence|Question:/);
    } finally {
      if (prev === undefined) delete process.env.MOLECODE_DISABLE_CLI_AGENT;
      else process.env.MOLECODE_DISABLE_CLI_AGENT = prev;
    }
  });
});

describe("Comprehension and fallback text in the chosen language", () => {
  it("tells which language a sentence is written in by its words' script, keeping English terms in Hebrew prose", () => {
    expect(isWrittenIn("Turns any repository into an interactive map.", "en")).toBe(true);
    expect(isWrittenIn("Turns any repository into an interactive map.", "he")).toBe(false);
    expect(isWrittenIn("שומר את ה-cache של ה-API בין ריצות", "he")).toBe(true);
    expect(isWrittenIn("שומר את ה-cache של ה-API בין ריצות", "en")).toBe(false);
    expect(isWrittenIn("// 404", "en")).toBe(false);
  });
  const journeysInput = (language: "en" | "he", currentStory: string): ComprehensionOperationInput => ({
    phase: "journeys",
    language,
    repoName: "shop",
    stages: [],
    scenarios: [
      {
        id: "flow-a",
        currentTitle: "Checkout",
        triggerLabel: "HTTP · POST /checkout",
        diffStatus: "unchanged",
        currentStory,
        steps: []
      }
    ]
  });

  it("states the requested language in the prompt and carries it in the typed input", async () => {
    const prompts: string[] = [];
    await runSemanticComprehensionOperation(journeysInput("he", "Starts when a request arrives."), async (prompt) => {
      prompts.push(prompt);
      return { text: "{}" };
    });
    expect(prompts[0]).toContain("# Language");
    expect(prompts[0]).toContain("in Hebrew (עברית).");
    expect(JSON.parse(prompts[0]!.slice(prompts[0]!.lastIndexOf("\n") + 1)).language).toBe("he");
  });

  it("does not mistake a new Hebrew story for a copy of a Hebrew draft", () => {
    const verdict = validateComprehensionSubmission(journeysInput("he", "מתחילה כשמגיעה בקשה ב-HTTP."), {
      narrative: "חנות שמקבלת הזמנות ומחייבת לקוחות.",
      scenarios: { "flow-a": { title: "תשלום על סל הקניות", story: "לקוחות משלמים על הסל וההזמנה נשמרת מיד." } }
    });
    expect(verdict.issues).toEqual([]);
    expect(verdict.normalized!.scenarios["flow-a"]!.story).toBe("לקוחות משלמים על הסל וההזמנה נשמרת מיד.");
    const copied = validateComprehensionSubmission(journeysInput("he", "מתחילה כשמגיעה בקשה ב-HTTP."), {
      scenarios: { "flow-a": { story: "מתחילה כשמגיעה בקשה ב-HTTP." } }
    });
    expect(copied.issues.join("\n")).toMatch(/repeats the machine draft/);
  });

  it("accepts a journey whose story and title run long, kept to whole sentences and the title's head instead of a retry", () => {
    const story = `Customers pay for the basket and the order is saved at once. ${"Every payment is checked twice before money moves. ".repeat(12)}`;
    const verdict = validateComprehensionSubmission(journeysInput("en", "Starts when a request arrives."), {
      narrative: "A shop that takes orders and charges customers.",
      scenarios: { "flow-a": { title: `Paying for the basket — ${"and saving the order ".repeat(4)}`, story } }
    });
    expect(verdict.issues).toEqual([]);
    const written = verdict.normalized!.scenarios["flow-a"]!;
    expect(written.story.length).toBeLessThanOrEqual(560);
    expect(written.story).toMatch(/^Customers pay for the basket and the order is saved at once\..*\.$/);
    expect(written.title!.length).toBeLessThanOrEqual(72);
    expect(written.title).toBe("Paying for the basket");
  });

  it("catches a copied draft title even when it is too long, instead of shortening it into a pass", () => {
    const input = journeysInput("en", "Starts when a request arrives.");
    const draftTitle = `Checkout — ${"the basket is paid and the order saved ".repeat(3)}`;
    input.scenarios![0]!.currentTitle = draftTitle;
    const verdict = validateComprehensionSubmission(input, {
      scenarios: { "flow-a": { title: draftTitle, story: "Customers pay for the basket and the order is saved at once." } }
    });
    expect(verdict.issues.join("\n")).toMatch(/title repeats the machine draft/);
  });

  it("catches a copied draft story even when it is too long, instead of shortening it into a pass", () => {
    const draft = `Starts when a request arrives. ${"Then it checks the basket and the card before paying. ".repeat(12)}`;
    const verdict = validateComprehensionSubmission(journeysInput("en", draft), {
      scenarios: { "flow-a": { title: "Paying for the basket", story: draft } }
    });
    expect(verdict.issues.join("\n")).toMatch(/repeats the machine draft/);
  });

  it("writes improvement cards in Hebrew when Hebrew is requested", () => {
    const node = (id: string): ArchNode =>
      ({
        id,
        name: id,
        kind: "service",
        layer: "application",
        filePath: `src/${id}.ts`,
        startLine: 1,
        endLine: 20,
        diffStatus: "unchanged",
        methods: [],
        fields: [],
        improvementIds: []
      }) as unknown as ArchNode;
    const edge = (source: string, target: string) => ({
      id: `${source}->${target}`,
      source,
      target,
      kind: "calls" as const,
      diffStatus: "unchanged" as const
    });
    const build = (language: "en" | "he") =>
      detectImprovements(
        [node("Orders"), node("Billing")],
        [edge("Orders", "Billing"), edge("Billing", "Orders")] as never,
        [],
        [],
        [],
        language
      )[0]!;
    const hebrew = build("he");
    const english = build("en");
    expect(hebrew.id).toBe(english.id);
    expect(stripBidiIsolates(hebrew.title)).toBe("שבירת התלות המעגלית בין Orders ל-Billing");
    expect(hebrew.whyItMatters).toMatch(/[\u05D0-\u05EA]/);
    expect(english.title).toBe("Break circular dependency between Orders and Billing");
  });
});

describe("Explanations read like a person, not like a symbol table", () => {
  it("never lists function names in pre-AI module summaries, and quotes the author's header when present", () => {
    const undocumented = parseSourceFile(
      "src/core/order-engine.ts",
      `export function loadOrderRecords() { return []; }
export function computeOrderTotals(x: number) { if (!x) return 0; return x; }
export function persistOrderSnapshot() { return true; }
`
    ).nodes[0]!;
    expect(undocumented.summarySource).toBe("structural");
    expect(undocumented.summary).not.toMatch(/load order records|compute order totals|persist order snapshot|including/i);
    expect(undocumented.summary.toLowerCase()).not.toContain("order engine");
    expect(undocumented.role!.toLowerCase()).not.toContain("order");

    const documented = parseSourceFile(
      "src/core/order-engine.ts",
      `// Turns a customer's basket into a priced order that can be paid for.
export function loadOrderRecords() { return []; }
`
    ).nodes[0]!;
    expect(documented.summarySource).toBe("doc");
    expect(documented.summary).toBe("Turns a customer's basket into a priced order that can be paid for.");
  });

  it("rejects AI prose that enumerates code identifiers, copies drafts or uses a layer as a role, and keeps the good fields", () => {
    const input: ComprehensionOperationInput = {
      phase: "shard",
      language: "en",
      repoName: "shop",
      stages: [],
      nodes: [
        {
          id: "n1",
          name: "orderEngine",
          currentTitle: "Order Engine",
          layer: "application",
          file: "order-engine.ts",
          diffStatus: "unchanged",
          methods: [
            { name: "loadOrderRecords", diffStatus: "unchanged" },
            { name: "computeOrderTotals", diffStatus: "unchanged" },
            { name: "persistOrderSnapshot", diffStatus: "unchanged" }
          ]
        },
        {
          id: "n2",
          name: "basket",
          layer: "presentation",
          file: "basket.tsx",
          diffStatus: "unchanged",
          methods: []
        }
      ],
      scenarios: [
        {
          id: "sc1",
          currentTitle: "Checkout",
          triggerLabel: "HTTP",
          diffStatus: "unchanged",
          currentStory: "Starts when an HTTP request arrives.",
          steps: []
        }
      ]
    };
    const verdict = validateComprehensionSubmission(input, {
      narrative: "Lets shoppers pay for what is in their basket.",
      nodes: {
        n1: {
          title: "Order pricing",
          role: "application",
          summary: "Handles load order records, computeOrderTotals and persist order snapshot."
        },
        n2: {
          title: "Basket",
          role: "Shows your basket",
          summary: "Shows what you are about to buy and lets you change quantities before paying."
        }
      },
      scenarios: {
        sc1: { title: "Pay for your basket", story: "Starts when an HTTP request arrives." }
      }
    });

    expect(verdict.approved).toBe(false);
    expect(verdict.issues.join(" ")).toMatch(/n1' summary names more than two functions/);
    expect(verdict.issues.join(" ")).toMatch(/n1' role 'application' only repeats the architecture layer/);
    expect(verdict.issues.join(" ")).toMatch(/sc1' story repeats the machine draft/);
    expect(verdict.normalized!.nodes.n1).toEqual(
      expect.objectContaining({ title: "Order pricing", role: undefined, summary: "" })
    );
    expect(verdict.normalized!.nodes.n2!.summary).toContain("lets you change quantities");
    expect(verdict.normalized!.scenarios.sc1!.title).toBe("Pay for your basket");
    expect(verdict.normalized!.scenarios.sc1!.story).toBe("");
  });

  it("does not mistake everyday verbs or product names for code identifiers", () => {
    const verdict = validateComprehensionSubmission(
      {
        phase: "shard",
        language: "en",
        repoName: "shop",
        stages: [],
        nodes: [
          {
            id: "n1",
            name: "catalog",
            layer: "application",
            file: "catalog.ts",
            diffStatus: "unchanged",
            methods: ["create", "update", "delete", "handle"].map((name) => ({ name, diffStatus: "unchanged" }))
          }
        ]
      },
      {
        nodes: {
          n1: {
            role: "Manages your catalogue",
            summary: "Lets a shop owner create, update or delete products, and talks to gRPC services from iOS and macOS clients."
          }
        }
      }
    );
    expect(verdict.issues).toEqual([]);
  });

  it("reads a multi-line Python docstring as the module's doc and stops at its closing quotes", () => {
    const node = parseSourceFile(
      "app/settings.py",
      `"""\nShared limits for every outgoing request.\n"""\nfrom . import utils\nTIMEOUT = 30\n\ndef load_limits():\n    return TIMEOUT\n`
    ).nodes[0]!;
    expect(node.summarySource).toBe("doc");
    expect(node.summary).toBe("Shared limits for every outgoing request.");
  });

  it("breaks long prompt lines only between JSON tokens, so the payload still parses", () => {
    const payload = { codeExcerpt: "merge(a,{b:1}); f(y,[1,2]);", note: 'say "hi", then {go}', pad: "x".repeat(2000) };
    const reflowed = reflowLongLines(JSON.stringify(payload));
    expect(reflowed.split("\n").length).toBeGreaterThan(1);
    expect(JSON.parse(reflowed)).toEqual(payload);
  });
  it("takes the agent's final JSON answer when it narrates and repeats itself", async () => {
    const answer = {
      narrative: "Lets shoppers pay for what is in their basket.",
      nodes: { n1: { summary: "Works out what the basket costs, including tax and discounts." } }
    };
    const result = await runSemanticComprehensionOperation(
      {
        phase: "shard",
        language: "en",
        repoName: "shop",
        stages: [],
        nodes: [{ id: "n1", name: "pricing", layer: "domain", file: "pricing.ts", diffStatus: "unchanged", methods: [] }]
      },
      async () => ({
        text: `Let me read the {file} first.\n\n\`\`\`json\n${JSON.stringify(answer, null, 2)}\n\`\`\`\n\n\`\`\`json\n${JSON.stringify(answer)}\n\`\`\`\nDone.`
      })
    );
    expect(result.approved).toBe(true);
    expect(result.output?.nodes.n1?.summary).toBe(answer.nodes.n1.summary);
  });
});

describe("Which method calls which", () => {
  it("keeps each calling method's own call, so a journey through either one hands off for real", async () => {
    const repoDir = createTempDir("method-calls");
    await initGitRepo(repoDir);
    fs.mkdirSync(path.join(repoDir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(repoDir, "src", "Store.ts"),
      `export class Store {\n  public save(id: string) {\n    return id;\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "Ledger.ts"),
      `export interface ILedger {\n  record(id: string): string;\n}\nexport class Ledger implements ILedger {\n  public record(id: string) {\n    return id;\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "Checkout.ts"),
      `import { ILedger } from "./Ledger";\nexport class Checkout {\n  constructor(private readonly ledger: ILedger) {}\n  public pay(id: string) {\n    return this.ledger.record(id);\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "Holder.ts"),
      `import { ILedger } from "./Ledger";\nexport class Holder {\n  constructor(private readonly ledger: ILedger) {}\n  public size() {\n    return 1;\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "Keeper.ts"),
      `export interface IKeeper {\n  peek(): string;\n}\nexport class Keeper implements IKeeper {\n  public peek() {\n    return "";\n  }\n  public save(id: string) {\n    return id;\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "Direct.ts"),
      `import { IKeeper, Keeper } from "./Keeper";\nexport class Direct {\n  constructor(private readonly unused: IKeeper, private readonly keeper: Keeper) {}\n  public post(id: string) {\n    return this.keeper.save(id);\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "OtherStore.ts"),
      `export class OtherStore {\n  public save(id: string) {\n    return id;\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "Audit.ts"),
      `import { Store } from "./Store";\nimport { OtherStore } from "./OtherStore";\nexport class Audit {\n  constructor(private readonly store: Store, private readonly other: OtherStore) {}\n  public note(id: string) {\n    return this.other.save(id);\n  }\n  public keep(id: string) {\n    return this.store.save(id);\n  }\n}\n`
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "Api.ts"),
      `import { Store } from "./Store";\nexport class Api {\n  constructor(private readonly store: Store) {}\n  public preview(id: string) {\n    return this.store.save(id);\n  }\n  public submit(id: string) {\n    return this.store.save(id);\n  }\n  public idle() {\n    return 0;\n  }\n}\n`
    );
    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "init"], repoDir);
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repoDir } });
    const snap = await engine.initialize();
    engine.dispose();
    const api = snap.nodes.find((n) => n.name === "Api")!;
    const store = snap.nodes.find((n) => n.name === "Store")!;
    const journey = (method: string) =>
      ({
        id: method,
        steps: [
          { order: 0, nodeId: api.id, methodId: `${api.id}#${method}` },
          { order: 1, nodeId: store.id, methodId: `${store.id}#save` }
        ]
      }) as unknown as UiFlowScenario;
    for (const method of ["preview", "submit"]) {
      expect(stepCallsNext(journey(method), buildCallIndex(snap.edges as never, snap.nodes as never))(0), method).toBe(true);
    }
    // A method that calls nothing hands nothing off, even though its class calls the store elsewhere.
    expect(stepCallsNext(journey("idle"), buildCallIndex(snap.edges as never, snap.nodes as never))(0)).toBe(false);
    // A method that saves to another store does not hand off to this one, though the names match.
    const audit = snap.nodes.find((n) => n.name === "Audit")!;
    const auditJourney = (method: string) =>
      ({
        id: method,
        steps: [
          { order: 0, nodeId: audit.id, methodId: `${audit.id}#${method}` },
          { order: 1, nodeId: store.id, methodId: `${store.id}#save` }
        ]
      }) as unknown as UiFlowScenario;
    expect(stepCallsNext(auditJourney("note"), buildCallIndex(snap.edges as never, snap.nodes as never))(0)).toBe(false);
    expect(stepCallsNext(auditJourney("keep"), buildCallIndex(snap.edges as never, snap.nodes as never))(0)).toBe(true);
    // A call through an injected interface hands off to the class that implements it.
    const checkout = snap.nodes.find((n) => n.name === "Checkout")!;
    const ledger = snap.nodes.find((n) => n.name === "Ledger")!;
    const pay = {
      id: "pay",
      steps: [
        { order: 0, nodeId: checkout.id, methodId: `${checkout.id}#pay` },
        { order: 1, nodeId: ledger.id, methodId: `${ledger.id}#record` }
      ]
    } as unknown as UiFlowScenario;
    expect(stepCallsNext(pay, buildCallIndex(snap.edges as never, snap.nodes as never))(0)).toBe(true);
    // Holding the interface without calling it runs nothing: no hand-off.
    const holder = snap.nodes.find((n) => n.name === "Holder")!;
    const hold = {
      id: "hold",
      steps: [
        { order: 0, nodeId: holder.id },
        { order: 1, nodeId: ledger.id }
      ]
    } as unknown as UiFlowScenario;
    expect(stepCallsNext(hold, buildCallIndex(snap.edges as never, snap.nodes as never))(0)).toBe(false);
    // Holding the interface and calling the class directly: the injection may win the pair's one
    // edge, but the direct call still hands off.
    const direct = snap.nodes.find((n) => n.name === "Direct")!;
    const keeper = snap.nodes.find((n) => n.name === "Keeper")!;
    const post = {
      id: "post",
      steps: [
        { order: 0, nodeId: direct.id, methodId: `${direct.id}#post` },
        { order: 1, nodeId: keeper.id, methodId: `${keeper.id}#save` }
      ]
    } as unknown as UiFlowScenario;
    expect(stepCallsNext(post, buildCallIndex(snap.edges as never, snap.nodes as never))(0)).toBe(true);
  }, 120_000);
});
