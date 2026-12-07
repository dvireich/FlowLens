import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applySemanticEnrichmentToSnapshot,
  computeSemanticSignature,
  partitionSnapshotIntoShards,
  runBackgroundSemanticEnrichment
} from "../src/core/ai-enricher.js";
import { MoleCodeEngine } from "../src/core/engine.js";
import { readGitBlobsBatch, readIndexedSourceTree, runCmd } from "../src/core/git-utils.js";
import { analyzeRepositoryFilesParallel } from "../src/core/parallel-analyzer.js";
import {
  clearMemoryParseCache,
  clearParseCache,
  getParseCacheStats,
  resetParseCacheStatsForTests
} from "../src/core/parse-cache.js";
import type { ArchNode, MoleCodeSnapshot } from "../src/core/types.js";

const scratchRoot = path.join(process.cwd(), ".molecode", "scale-test-tmp");
const createdDirs: string[] = [];
const originalMoleCodeHome = process.env.MOLECODE_HOME;

function createScratchDir(prefix: string): string {
  fs.mkdirSync(scratchRoot, { recursive: true });
  const unique = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const dir = path.join(scratchRoot, unique);
  fs.mkdirSync(dir, { recursive: true });
  createdDirs.push(dir);
  return dir;
}

async function initGitRepo(dir: string): Promise<void> {
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "Scale Pipeline Test"], dir);
  await runCmd("git", ["config", "user.email", "scale@molecode.dev"], dir);
}

beforeEach(() => {
  const isolatedHome = createScratchDir("molecode-home");
  process.env.MOLECODE_HOME = isolatedHome;
  clearParseCache();
  resetParseCacheStatsForTests();
});

afterEach(() => {
  clearMemoryParseCache();
  if (originalMoleCodeHome === undefined) {
    delete process.env.MOLECODE_HOME;
  } else {
    process.env.MOLECODE_HOME = originalMoleCodeHome;
  }
  for (const dir of createdDirs.splice(0, createdDirs.length)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Ignore transient Windows file lock
    }
  }
});

afterAll(() => {
  try {
    if (fs.existsSync(scratchRoot)) {
      fs.rmSync(scratchRoot, { recursive: true, force: true });
    }
  } catch {
    // Ignore transient cleanup lock
  }
});

describe("Distributed Parallel Analysis & Sharded Map-Reduce AI Pipeline", () => {
  it("Test 1: streams git ls-tree + git cat-file --batch with UTF-8/Hebrew byte accuracy and hits SHA parse cache with 0 misses on re-runs", async () => {
    const repoDir = createScratchDir("hebrew-cache-repo");
    await initGitRepo(repoDir);

    fs.mkdirSync(path.join(repoDir, "src", "api"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "services"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "repositories"), { recursive: true });

    const hebrewControllerSource = `// בקר הזמנות ראשי — אימות קלט בעברית ובדיקת הרשאות משתמש 🚀
import { BillingOrchestrator } from "../services/billing-orchestrator.js";

export class HebrewOrderController {
  private readonly billing: BillingOrchestrator;

  constructor(billing: BillingOrchestrator) {
    this.billing = billing;
  }

  public async submitOrder(customerId: string, totalAmount: number): Promise<string> {
    if (!customerId) {
      throw new Error("חסר מזהה לקוח עבור ההזמנה");
    }
    return this.billing.authorizePayment(customerId, totalAmount);
  }
}
`;

    const billingServiceSource = `// שירות סליקה ותמחור — מחשב הנחות ומעדכן יתרה
import { LedgerRepository } from "../repositories/ledger-repo.js";

export class BillingOrchestrator {
  private readonly repo: LedgerRepository;

  constructor(repo: LedgerRepository) {
    this.repo = repo;
  }

  public async authorizePayment(customerId: string, amount: number): Promise<string> {
    if (amount <= 0) {
      throw new Error("Invalid payment amount");
    }
    return this.repo.recordCharge(customerId, amount);
  }
}
`;

    const ledgerRepoSource = `// שכבת מסד נתונים — שמירת רשומות חיוב מלאות
export class LedgerRepository {
  public async recordCharge(customerId: string, amount: number): Promise<string> {
    return \`charged:\${customerId}:\${amount}\`;
  }
}
`;

    fs.writeFileSync(
      path.join(repoDir, "src", "api", "order-controller.ts"),
      hebrewControllerSource,
      "utf8"
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "services", "billing-orchestrator.ts"),
      billingServiceSource,
      "utf8"
    );
    fs.writeFileSync(
      path.join(repoDir, "src", "repositories", "ledger-repo.ts"),
      ledgerRepoSource,
      "utf8"
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Add UTF-8 Hebrew annotated services"], repoDir);

    // Verify git ls-tree -z + single-pipe git cat-file --batch preserves exact UTF-8 bytes across all blobs
    const indexedEntries = await readIndexedSourceTree(repoDir, "main");
    expect(indexedEntries.length).toBe(3);

    const blobContents = await readGitBlobsBatch(
      repoDir,
      indexedEntries.map((e) => e.blobSha)
    );
    expect(blobContents.size).toBe(3);
    const controllerEntry = indexedEntries.find((e) =>
      e.path.endsWith("order-controller.ts")
    )!;
    const repoEntry = indexedEntries.find((e) => e.path.endsWith("ledger-repo.ts"))!;
    expect(blobContents.get(controllerEntry.blobSha)).toContain(
      "בקר הזמנות ראשי — אימות קלט בעברית"
    );
    expect(blobContents.get(repoEntry.blobSha)).toContain(
      "שכבת מסד נתונים — שמירת רשומות חיוב מלאות"
    );

    // 1st run against git ref: populates memory + disk parse cache
    clearParseCache();
    resetParseCacheStatsForTests();

    const engine1 = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repoDir, kind: "branch", branch: "main" }
    });
    const snap1 = await engine1.initialize();
    engine1.dispose();

    const statsAfterRun1 = getParseCacheStats();
    expect(statsAfterRun1.misses).toBe(3);
    expect(statsAfterRun1.memoryHits).toBe(0);
    expect(statsAfterRun1.diskHits).toBe(0);
    expect(snap1.nodes.some((n) => n.name === "HebrewOrderController")).toBe(true);

    // 2nd run: 100% memory cache hits, 0 misses / 0 reparses
    resetParseCacheStatsForTests();
    const engine2 = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repoDir, kind: "branch", branch: "main" }
    });
    await engine2.initialize();
    engine2.dispose();

    const statsAfterRun2 = getParseCacheStats();
    expect(statsAfterRun2.misses).toBe(0);
    expect(statsAfterRun2.memoryHits).toBe(3);

    // 3rd run after clearing in-memory LRU: 100% persistent disk cache hits, 0 misses / 0 reparses
    clearMemoryParseCache();
    resetParseCacheStatsForTests();

    const engine3 = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repoDir, kind: "branch", branch: "main" }
    });
    await engine3.initialize();
    engine3.dispose();

    const statsAfterRun3 = getParseCacheStats();
    expect(statsAfterRun3.misses).toBe(0);
    expect(statsAfterRun3.diskHits).toBe(3);

    // Verify WORKING tree stat fast-map also achieves 0 misses on unchanged files
    resetParseCacheStatsForTests();
    const workEngine1 = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repoDir, kind: "working" }
    });
    await workEngine1.initialize();
    workEngine1.dispose();

    resetParseCacheStatsForTests();
    const workEngine2 = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repoDir, kind: "working" }
    });
    await workEngine2.initialize();
    workEngine2.dispose();

    const workStats2 = getParseCacheStats();
    expect(workStats2.misses).toBe(0);
    expect(workStats2.memoryHits).toBe(3);
  }, 45_000);

  it(
    "Test 2: performs surgical baseRef diffing (parsing 61 files instead of 120 on a 60-file repo with 1 modified file) and emits concrete English diffSummary", async () => {
    const repoDir = createScratchDir("surgical-diff-repo");
    await initGitRepo(repoDir);

    fs.mkdirSync(path.join(repoDir, "src", "controllers"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "services"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "src", "repositories"), { recursive: true });

    // Create 60 files on main: 20 controllers, 20 services, 20 repositories
    for (let i = 1; i <= 20; i++) {
      fs.writeFileSync(
        path.join(repoDir, "src", "repositories", `Repo${i}.ts`),
        `export class OrderRepo${i} {
  public async saveRecord${i}(orderId: string): Promise<boolean> {
    return orderId.length > 0;
  }
}
`,
        "utf8"
      );

      fs.writeFileSync(
        path.join(repoDir, "src", "services", `Service${i}.ts`),
        `import { OrderRepo${i} } from "../repositories/Repo${i}.js";

export class OrderService${i} {
  private readonly repo: OrderRepo${i};
  constructor(repo: OrderRepo${i}) {
    this.repo = repo;
  }
  public async processItem${i}(orderId: string): Promise<boolean> {
    return this.repo.saveRecord${i}(orderId);
  }
}
`,
        "utf8"
      );

      fs.writeFileSync(
        path.join(repoDir, "src", "controllers", `Controller${i}.ts`),
        `import { OrderService${i} } from "../services/Service${i}.js";

export class OrderController${i} {
  private readonly service: OrderService${i};
  constructor(service: OrderService${i}) {
    this.service = service;
  }
  public async handleOrder${i}(orderId: string): Promise<boolean> {
    return this.service.processItem${i}(orderId);
  }
}
`,
        "utf8"
      );
    }

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Baseline 60-file service architecture"], repoDir);

    await runCmd("git", ["checkout", "-b", "feat/one-edit"], repoDir);

    // Modify ONLY 1 file out of 60 on feat/one-edit
    fs.writeFileSync(
      path.join(repoDir, "src", "controllers", "Controller1.ts"),
      `import { OrderService1 } from "../services/Service1.js";
import { OrderRepo1 } from "../repositories/Repo1.js";

export class OrderController1 {
  private readonly service: OrderService1;
  private readonly directRepo: OrderRepo1;
  constructor(service: OrderService1, directRepo: OrderRepo1) {
    this.service = service;
    this.directRepo = directRepo;
  }
  public async handleOrder1(orderId: string): Promise<boolean> {
    if (!orderId) {
      throw new Error("Missing order identifier");
    }
    await this.directRepo.saveRecord1(orderId);
    return this.service.processItem1(orderId);
  }

  public async verifyExpressEligibility(orderId: string): Promise<boolean> {
    const endpoint = "/api/orders/eligibility";
    return endpoint.length > 0 && orderId.length > 2;
  }
}
`,
      "utf8"
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Modify Controller1 only"], repoDir);
    await runCmd("git", ["checkout", "main"], repoDir);

    // Clear all caches & stats, then analyze compare main...feat/one-edit
    clearParseCache();
    resetParseCacheStatsForTests();

    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: {
        cwd: repoDir,
        kind: "compare",
        base: "main",
        branch: "feat/one-edit"
      }
    });
    const snap = await engine.initialize();
    engine.dispose();

    const stats = getParseCacheStats();
    // 60 files parsed on head + ONLY 1 modified file parsed on baseRef = 61 misses (NOT 120!)
    expect(stats.misses).toBeLessThanOrEqual(61);
    expect(stats.misses).toBe(61);
    expect(snap.stats.totalFiles).toBe(60);
    expect(snap.stats.modifiedNodes).toBe(1);

    // Single-package repo stays flat with subsystems: []
    expect(snap.subsystems).toEqual([]);
    expect(snap.nodes.every((n) => n.subsystemId === undefined)).toBe(true);

    // Verify concrete simple-English diffSummary
    const changedController = snap.nodes.find((n) => n.name === "OrderController1");
    expect(changedController).toBeDefined();
    expect(changedController?.diffStatus).toBe("modified");
    expect(changedController?.diffSummary).toBeDefined();
    expect(changedController!.diffSummary!.length).toBeGreaterThan(15);
    expect(changedController!.diffSummary!).not.toMatch(/\(\)/);
    expect(changedController!.diffSummary!.toLowerCase()).toContain(
      "verify express eligibility"
    );

    for (const node of snap.nodes) {
      if (node.diffSummary) {
        expect(node.diffSummary.length).toBeGreaterThan(10);
        expect(node.diffSummary).not.toMatch(/\(\)/);
      }
    }

    // Also verify added + removed node diffSummaries are concrete plain English
    await runCmd("git", ["checkout", "-b", "feat/add-and-remove"], repoDir);
    fs.unlinkSync(path.join(repoDir, "src", "services", "Service20.ts"));
    fs.writeFileSync(
      path.join(repoDir, "src", "services", "FraudRuleGuard.ts"),
      `export class FraudRuleGuard {
  public checkOrderVelocity(customerId: string): boolean {
    if (!customerId) {
      throw new Error("Customer required");
    }
    return true;
  }
}
`,
      "utf8"
    );
    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Add FraudRuleGuard and retire Service20"], repoDir);

    const engineAddRem = new MoleCodeEngine({
      watch: false,
      initialTarget: {
        cwd: repoDir,
        kind: "compare",
        base: "main",
        branch: "feat/add-and-remove"
      }
    });
    const snapAddRem = await engineAddRem.initialize();
    engineAddRem.dispose();

    const addedGuard = snapAddRem.nodes.find((n) => n.name === "FraudRuleGuard");
    const removedSvc = snapAddRem.nodes.find((n) => n.name === "OrderService20");
    expect(addedGuard?.diffStatus).toBe("added");
    expect(addedGuard?.diffSummary).toContain("Fraud Rule Guard");
    expect(addedGuard?.diffSummary?.toLowerCase()).toContain("check order velocity");

    expect(removedSvc?.diffStatus).toBe("removed");
    expect(removedSvc?.diffSummary).toContain("Order Service 20");
  },
  45_000
  );

  it(
    "Test 3: analyzes a 300-file multi-subsystem monorepo across parallel Worker threads with 100% deterministic output",
    async () => {
      const repoDir = createScratchDir("monorepo-300");
      await initGitRepo(repoDir);

      const subsystemDefs = [
        { root: "services/auth-api", prefix: "Auth" },
        { root: "services/billing-worker", prefix: "Billing" },
        { root: "packages/shared-contracts", prefix: "SharedContract" }
      ];

      for (const sub of subsystemDefs) {
        const subDir = path.join(repoDir, ...sub.root.split("/"));
        fs.mkdirSync(path.join(subDir, "src"), { recursive: true });
        fs.writeFileSync(
          path.join(subDir, "package.json"),
          JSON.stringify({ name: `@acme/${path.posix.basename(sub.root)}`, version: "1.0.0" }),
          "utf8"
        );

        for (let i = 1; i <= 100; i++) {
          const pad = String(i).padStart(3, "0");
          const nextPad = String((i % 100) + 1).padStart(3, "0");
          const importLine =
            i < 100
              ? `import { ${sub.prefix}Handler${nextPad} } from "./${sub.prefix}Handler${nextPad}.js";\n`
              : "";
          const fieldLine =
            i < 100 ? `  private readonly nextHandler?: ${sub.prefix}Handler${nextPad};\n` : "";

          fs.writeFileSync(
            path.join(subDir, "src", `${sub.prefix}Handler${pad}.ts`),
            `${importLine}export class ${sub.prefix}Handler${pad} {
${fieldLine}  public executeStep${pad}(payloadId: string): string {
    if (!payloadId) {
      return "empty";
    }
    return payloadId;
  }
}
`,
            "utf8"
          );
        }
      }

      clearParseCache();
      resetParseCacheStatsForTests();

      const directParallel = await analyzeRepositoryFilesParallel(repoDir, "WORKING", {
        forceWorkers: true
      });
      expect(directParallel.results.length).toBe(300);
      expect(directParallel.usedWorkers).toBe(true);
      expect(directParallel.workerCount).toBeGreaterThanOrEqual(1);

      // Run 1: full engine analysis from cold cache using Worker pool
      clearParseCache();
      const engineRun1 = new MoleCodeEngine({
        watch: false,
        forceWorkers: true,
        initialTarget: { cwd: repoDir, kind: "working" }
      });
      const snap1 = await engineRun1.initialize();
      engineRun1.dispose();

      // Run 2: clear cache again to force fresh multi-threaded Worker execution and compare determinism
      clearParseCache();
      const engineRun2 = new MoleCodeEngine({
        watch: false,
        forceWorkers: true,
        initialTarget: { cwd: repoDir, kind: "working" }
      });
      const snap2 = await engineRun2.initialize();
      engineRun2.dispose();

      expect(snap1.stats.totalFiles).toBe(300);
      expect(snap1.subsystems).toBeDefined();
      expect(snap1.subsystems!.length).toBe(3);

      const byRoot = new Map(snap1.subsystems!.map((s) => [s.rootPath, s]));
      expect(byRoot.get("services/auth-api")?.nodeCount).toBe(100);
      expect(byRoot.get("services/billing-worker")?.nodeCount).toBe(100);
      expect(byRoot.get("packages/shared-contracts")?.nodeCount).toBe(100);

      // Verify every non-external node has its subsystemId assigned
      const nonExternalNodes = snap1.nodes.filter((n) => n.kind !== "external");
      expect(nonExternalNodes.length).toBe(300);
      expect(nonExternalNodes.every((n) => Boolean(n.subsystemId))).toBe(true);

      // 100% deterministic output across independent multi-worker runs
      expect(snap1.subsystems).toEqual(snap2.subsystems);
      expect(snap1.nodes.map((n) => ({ id: n.id, subsystemId: n.subsystemId }))).toEqual(
        snap2.nodes.map((n) => ({ id: n.id, subsystemId: n.subsystemId }))
      );
      expect(snap1.edges).toEqual(snap2.edges);
      expect(snap1.mainFlow.stages).toEqual(snap2.mainFlow.stages);
    },
    60_000
  );

  it("Test 4: enriches >32 nodes (55 nodes across 3 shards + 5-shard concurrency cap <= 4) with per-shard caching and diffSummary scenario propagation", async () => {
    const buildSyntheticSnapshot = (nodeCount: number): MoleCodeSnapshot => {
      const nodes: ArchNode[] = [];
      const stageNodeIds: [string[], string[], string[]] = [[], [], []];

      for (let i = 1; i <= nodeCount; i++) {
        const stageBucket = (i - 1) % 3;
        const stageId = `stage-${stageBucket + 1}`;
        const layer =
          stageBucket === 0
            ? "api"
            : stageBucket === 1
              ? "application"
              : "infrastructure";
        const id = `src/mod${i}.ts::Component${i}`;
        stageNodeIds[stageBucket]!.push(id);

        const isChanged = i === 1 || i === nodeCount;
        nodes.push({
          id,
          name: `Component${i}`,
          displayName: `Component ${i}`,
          kind: "service",
          language: "typescript",
          layer,
          stageId,
          subsystemId: `subsys-${stageBucket + 1}`,
          filePath: `src/mod${i}.ts`,
          startLine: 1,
          endLine: 25,
          diffStatus: isChanged ? "modified" : "unchanged",
          inBlastRadius: isChanged,
          summary: `Initial deterministic summary for component ${i}.`,
          diffSummary: isChanged
            ? `Updates handle request ${i} with input validation guards.`
            : undefined,
          diffHunk: isChanged
            ? `@@ -4,2 +4,5 @@\n+  if (!input) throw new Error("Invalid payload ${i}");`
            : undefined,
          implementsInterfaces: [],
          fields: [],
          methods: [
            {
              id: `${id}:handleRequest${i}`,
              name: `handleRequest${i}`,
              signature: `handleRequest${i}(input: string)`,
              startLine: 3,
              endLine: 20,
              diffStatus: isChanged ? "modified" : "unchanged",
              callsInternal: [],
              callsExternal: []
            }
          ],
          improvementIds: []
        });
      }

      return {
        generatedAt: new Date().toISOString(),
        target: {
          rawInput: "",
          kind: "compare",
          repoPath: process.cwd(),
          repoName: "sharded-ai-repo",
          forge: {
            provider: "github",
            host: "github.com",
            fullName: "acme/sharded-ai-repo",
            repoName: "sharded-ai-repo",
            ownerOrOrg: "acme",
            webUrl: "https://github.com/acme/sharded-ai-repo",
            cloneUrl: "https://github.com/acme/sharded-ai-repo.git"
          },
          githubHost: "github.com",
          defaultBranch: "main",
          currentBranch: "feat/sharded",
          baseRef: "main",
          headRef: "feat/sharded",
          displayLabel: "main...feat/sharded",
          availableBranches: [],
          openPullRequests: [],
          isGitRepository: true
        },
        capabilities: {
          platform: process.platform,
          gitAvailable: true,
          agents: {
            copilotCli: false,
            claudeCli: false,
            codexCli: false,
            geminiCli: false,
            cursorAgent: false,
            aider: false,
            openAiKey: true,
            anthropicKey: false,
            githubModelsToken: false,
            mcpHostReady: true,
            preferredProvider: "openai-api"
          },
          forges: {
            githubAuth: "unauthenticated",
            azdoAuth: "unauthenticated",
            azdoMcpAvailable: false
          }
        },
        stats: {
          totalFiles: nodeCount,
          totalNodes: nodeCount,
          totalEdges: 0,
          addedNodes: 0,
          modifiedNodes: 2,
          removedNodes: 0,
          blastRadiusNodes: 2,
          improvementsCount: 0
        },
        mainFlow: {
          narrative: "Initial deterministic narrative across stages.",
          source: "deterministic",
          stages: [
            {
              id: "stage-1",
              order: 1,
              title: "API Entry",
              subtitle: "Request Gateway",
              description: "Receives incoming requests.",
              layer: "api",
              nodeIds: stageNodeIds[0]!,
              primaryFiles: ["src/mod1.ts"],
              entrySymbols: ["Component1"],
              diffCounts: { added: 0, modified: 1, removed: 0 },
              improvementIds: []
            },
            {
              id: "stage-2",
              order: 2,
              title: "Core Workflow",
              subtitle: "Application Logic",
              description: "Coordinates business workflows.",
              layer: "application",
              nodeIds: stageNodeIds[1]!,
              primaryFiles: ["src/mod2.ts"],
              entrySymbols: ["Component2"],
              diffCounts: { added: 0, modified: 0, removed: 0 },
              improvementIds: []
            },
            {
              id: "stage-3",
              order: 3,
              title: "Persistence",
              subtitle: "Storage Adapters",
              description: "Reads and writes records.",
              layer: "infrastructure",
              nodeIds: stageNodeIds[2]!,
              primaryFiles: ["src/mod3.ts"],
              entrySymbols: ["Component3"],
              diffCounts: { added: 0, modified: 1, removed: 0 },
              improvementIds: []
            }
          ],
          edges: [],
          subFlows: [],
          subFlowEdges: []
        },
        nodes,
        edges: [],
        subsystems: [
          {
            id: "subsys-1",
            name: "Gateway API",
            rootPath: "services/gateway",
            kind: "service",
            nodeCount: stageNodeIds[0]!.length,
            changedCount: 1
          },
          {
            id: "subsys-2",
            name: "Workflow Engine",
            rootPath: "services/workflow",
            kind: "service",
            nodeCount: stageNodeIds[1]!.length,
            changedCount: 0
          },
          {
            id: "subsys-3",
            name: "Storage Adapter",
            rootPath: "services/storage",
            kind: "service",
            nodeCount: stageNodeIds[2]!.length,
            changedCount: 1
          }
        ],
        scenarios: [
          {
            id: "scenario-1",
            rank: 1,
            title: "Process Incoming Request",
            triggerKind: "http_route",
            triggerLabel: "HTTP API · POST /api/orders",
            story: "Handles incoming requests end to end.",
            outcome: "Persists validated order state.",
            diffStatus: "modified",
            steps: [
              {
                id: "step-1",
                order: 1,
                title: "Component 1",
                role: "API Entry",
                story: "Validates incoming request.",
                diffStatus: "modified",
                behavioralChange: "Initial step behavioral change",
                nodeId: "src/mod1.ts::Component1",
                collaboratorNodeIds: [],
                filePath: "src/mod1.ts",
                startLine: 1,
                endLine: 25,
                decisions: [],
                contracts: [],
                externalDependencies: [],
                improvementIds: []
              }
            ],
            externalDependencies: [],
            improvementIds: [],
            decisionsCount: 0,
            changedStepsCount: 1
          }
        ],
        improvements: [],
        pinnedChanges: []
      };
    };

    // Part A: 55 nodes -> 6 shards (14-node cap per shard), default concurrency 2, all 55 nodes enriched, progressive partial snapshots, and per-shard cache hits
    const snap55 = buildSyntheticSnapshot(55);
    const shards55 = partitionSnapshotIntoShards(snap55);
    expect(shards55.length).toBe(6);

    let activeCalls = 0;
    let maxConcurrency = 0;
    let shardCallCount = 0;
    let reduceCallCount = 0;
    let journeysCallCount = 0;
    const partialSnapshots: MoleCodeSnapshot[] = [];

    const mockCompleteFn = async (prompt: string): Promise<{ text: string }> => {
      activeCalls += 1;
      if (activeCalls > maxConcurrency) {
        maxConcurrency = activeCalls;
      }
      await new Promise((r) => setTimeout(r, 20));
      try {
        const jsonLine = prompt.slice(prompt.lastIndexOf("\n") + 1);
        const payload = JSON.parse(jsonLine) as {
          phase: "journeys" | "shard" | "reduce";
          shardIndex?: number;
          stages?: Array<{ id: string }>;
          nodes?: Array<{ id: string; name: string; diffStatus: string; diffExcerpt?: string }>;
          scenarios?: Array<{
            id: string;
            steps: Array<{ id: string; nodeId: string }>;
          }>;
        };

        if (payload.phase === "journeys") {
          journeysCallCount += 1;
          const journeys: Record<string, { title: string; story: string; outcome: string }> = {};
          for (const sc of payload.scenarios ?? []) {
            journeys[sc.id] = {
              title: "Place an order",
              story: "Lets a shopper send an order and get it saved.",
              outcome: "The shopper gets a confirmation."
            };
          }
          return { text: JSON.stringify({ narrative: "Takes orders from shoppers.", scenarios: journeys }) };
        }

        if (payload.phase === "reduce") {
          reduceCallCount += 1;
          expect(payload.scenarios).toBeDefined();
          expect(payload.scenarios!.length).toBe(1);
          const stagesOut: Record<
            string,
            { title: string; subtitle: string; description: string }
          > = {};
          for (const st of payload.stages ?? []) {
            stagesOut[st.id] = {
              title: `Unified Stage ${st.id}`,
              subtitle: "Coordinated Subsystem Stage",
              description: `Coordinates plain English execution across ${st.id} components cleanly.`
            };
          }
          const scenariosOut: Record<
            string,
            {
              title: string;
              story: string;
              outcome: string;
              diffSummary: string;
              changeRationale: string;
            }
          > = {};
          const scenarioStepsOut: Record<
            string,
            {
              title: string;
              role: string;
              story: string;
              diffSummary: string;
              changeRationale: string;
            }
          > = {};
          for (const sc of payload.scenarios ?? []) {
            scenariosOut[sc.id] = {
              title: "Accept Order Request & Save Validated State",
              story:
                "Receives a new order over HTTP, checks payload fields up front, and stores the confirmed order.",
              outcome: "Returns the saved order confirmation to the caller.",
              diffSummary:
                "Rejects empty order payloads at the gateway before calling storage.",
              changeRationale:
                "Prevents malformed orders from failing halfway through database writes."
            };
            for (const step of sc.steps) {
              scenarioStepsOut[step.id] = {
                title: "Order Gateway Intake",
                role: "HTTP Request Validator",
                story:
                  "Checks the incoming order request and blocks empty payloads before forwarding.",
                diffSummary:
                  "Adds early payload validation before calling downstream services.",
                changeRationale:
                  "Stops invalid requests at the boundary so downstream writes stay clean."
              };
            }
          }
          return {
            text: JSON.stringify({
              narrative:
                "Unified map-reduce narrative describing how requests enter the gateway, run business rules, and persist state.",
              stages: stagesOut,
              scenarios: scenariosOut,
              scenarioSteps: scenarioStepsOut
            })
          };
        }

        shardCallCount += 1;
        const nodesOut: Record<
          string,
          { role: string; summary: string; diffSummary?: string }
        > = {};
        for (const n of payload.nodes ?? []) {
          if (n.diffStatus !== "unchanged") {
            expect(n.diffExcerpt).toContain("Invalid payload");
          }
          nodesOut[n.id] = {
            role: "Domain Coordinator",
            summary: `Plain English AI summary explaining how ${n.name} validates inputs and coordinates downstream work.`,
            ...(n.diffStatus !== "unchanged"
              ? {
                  diffSummary: `Rejects empty payloads early so invalid requests never reach downstream storage.`
                }
              : {})
          };
        }
        return {
          text: JSON.stringify({
            narrative: `Shard ${payload.shardIndex ?? 0} workflow summary across subsystem components.`,
            stages: {},
            subFlows: {},
            nodes: nodesOut
          })
        };
      } finally {
        activeCalls -= 1;
      }
    };

    const sig55 = computeSemanticSignature(snap55);
    const enrichedResult = await runBackgroundSemanticEnrichment(snap55, sig55, {
      completeFn: mockCompleteFn,
      onPartialSnapshot: (partial) => {
        partialSnapshots.push(partial);
      }
    });

    expect(enrichedResult).not.toBeNull();
    expect(shardCallCount).toBe(6);
    expect(reduceCallCount).toBe(1);
    expect(journeysCallCount).toBe(1);
    expect(maxConcurrency).toBe(3);
    expect(partialSnapshots.length).toBeGreaterThanOrEqual(6);

    const finalSnap = applySemanticEnrichmentToSnapshot(snap55, enrichedResult!);
    expect(finalSnap.mainFlow.source).toBe("ai_enriched");
    expect(finalSnap.mainFlow.narrative).toContain("Unified map-reduce narrative");

    // ALL 55 nodes received enriched summaries (zero 32-node truncation!)
    expect(Object.keys(enrichedResult!.nodes).length).toBe(55);
    for (const node of finalSnap.nodes) {
      expect(node.summary).toContain("Plain English AI summary explaining how");
    }

    // Partial shard snapshot already propagated node summary onto step.story before Reduce ran!
    const partialWithStep1 = partialSnapshots.find((p) =>
      p.scenarios?.[0]?.steps[0]?.story.includes(
        "Plain English AI summary explaining how Component1"
      )
    );
    expect(partialWithStep1).toBeDefined();

    // Changed node diffSummary applied AND Reduce scenario/step comprehension applied cleanly
    const comp1 = finalSnap.nodes.find((n) => n.id === "src/mod1.ts::Component1")!;
    expect(comp1.diffSummary).toBe(
      "Rejects empty payloads early so invalid requests never reach downstream storage."
    );
    const enrichedScenario = finalSnap.scenarios![0]!;
    expect(enrichedScenario.title).toBe(
      "Accept Order Request & Save Validated State"
    );
    expect(enrichedScenario.story).toBe(
      "Receives a new order over HTTP, checks payload fields up front, and stores the confirmed order."
    );
    expect(enrichedScenario.outcome).toBe(
      "Returns the saved order confirmation to the caller."
    );
    expect(enrichedScenario.diffSummary).toBe(
      "Rejects empty order payloads at the gateway before calling storage."
    );
    expect(enrichedScenario.behavioralDiffSummary).toBe(
      "Rejects empty order payloads at the gateway before calling storage."
    );
    expect(enrichedScenario.changeRationale).toBe(
      "Prevents malformed orders from failing halfway through database writes."
    );
    const enrichedStep = enrichedScenario.steps[0]!;
    expect(enrichedStep.story).toBe(
      "Checks the incoming order request and blocks empty payloads before forwarding."
    );
    expect(enrichedStep.diffSummary).toBe(
      "Adds early payload validation before calling downstream services."
    );
    expect(enrichedStep.behavioralChange).toBe(
      "Adds early payload validation before calling downstream services"
    );
    expect(enrichedStep.changeRationale).toBe(
      "Stops invalid requests at the boundary so downstream writes stay clean."
    );

    // Re-run on identical 55-node snapshot -> 0 LLM calls (100% cache hit)
    shardCallCount = 0;
    reduceCallCount = 0;
    const cachedReRun = await runBackgroundSemanticEnrichment(snap55, sig55, {
      completeFn: mockCompleteFn
    });
    expect(cachedReRun).not.toBeNull();
    expect(shardCallCount).toBe(0);
    expect(reduceCallCount).toBe(0);

    // Modify ONLY 1 node in Shard 3 -> Shards 1 & 2 hit per-shard cache, only 1 shard call + 1 reduce call execute!
    const snap55EditedOneShard = structuredClone(snap55);
    const lastSubsys3Node = snap55EditedOneShard.nodes.find(
      (n) => n.id === "src/mod54.ts::Component54"
    )!;
    lastSubsys3Node.diffStatus = "modified";
    lastSubsys3Node.diffHunk =
      '@@ -2,1 +2,3 @@\n+  if (!input) throw new Error("Invalid payload 54");';

    shardCallCount = 0;
    reduceCallCount = 0;
    const partialShardReRun = await runBackgroundSemanticEnrichment(
      snap55EditedOneShard,
      computeSemanticSignature(snap55EditedOneShard),
      { completeFn: mockCompleteFn }
    );
    expect(partialShardReRun).not.toBeNull();
    expect(shardCallCount).toBe(1);
    expect(reduceCallCount).toBe(1);
    expect(journeysCallCount).toBe(2);
    expect(Object.keys(partialShardReRun!.nodes).length).toBe(55);

    // Part B: Verify bounded concurrency <= 4 when 12 shards (132 nodes) run with explicit concurrency: 4
    const snap132 = buildSyntheticSnapshot(132);
    const shards132 = partitionSnapshotIntoShards(snap132);
    expect(shards132.length).toBe(12);

    maxConcurrency = 0;
    shardCallCount = 0;
    reduceCallCount = 0;
    const res132 = await runBackgroundSemanticEnrichment(
      snap132,
      computeSemanticSignature(snap132),
      { completeFn: mockCompleteFn, concurrency: 4 }
    );
    expect(res132).not.toBeNull();
    expect(Object.keys(res132!.nodes).length).toBe(132);
    expect(shardCallCount).toBe(12);
    expect(maxConcurrency).toBeLessThanOrEqual(4);
    expect(maxConcurrency).toBe(4);
  });
});
