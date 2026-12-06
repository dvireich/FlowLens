import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FlowLensEngine } from "../src/core/engine.js";
import { findMatchingLocalCheckout, parseForgeUrlOrRemote } from "../src/core/forge.js";
import { runCmd } from "../src/core/git-utils.js";
import { parseSourceFile } from "../src/core/analyzer/polyglot-parser.js";
import { parseTargetInput } from "../src/core/target-resolver.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `flowlens-test-${prefix}-`));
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

    // Switch back to `main` to prove FlowLens inspects `feature/fraud-and-bypass` WITHOUT checking it out!
    await runCmd("git", ["checkout", "main"], repoDir);

    const engine = new FlowLensEngine({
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

    const fraudNode = snap.nodes.find((n) => n.name === "FraudValidator");
    const controllerNode = snap.nodes.find((n) => n.name === "OrdersController");
    const removedNode = snap.nodes.find((n) => n.name === "LegacyAuditHelper");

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
});
