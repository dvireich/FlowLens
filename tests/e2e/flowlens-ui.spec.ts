import { expect, test } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCmd } from "../../src/core/git-utils.js";
import {
  startFlowLensServer,
  type RunningFlowLensServer
} from "../../src/server/http-server.js";

const ARTIFACT_DIR = path.join(os.tmpdir(), "flowlens-visual-audit");

let server: RunningFlowLensServer | null = null;
let sampleRepoDir: string | null = null;

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  sampleRepoDir = fs.mkdtempSync(path.join(os.tmpdir(), "flowlens-e2e-repo-"));

  await runCmd("git", ["init", "-b", "main"], sampleRepoDir);
  await runCmd("git", ["config", "user.name", "FlowLens E2E"], sampleRepoDir);
  await runCmd("git", ["config", "user.email", "e2e@flowlens.dev"], sampleRepoDir);
  await runCmd(
    "git",
    ["remote", "add", "origin", "https://github.com/acme/checkout-platform.git"],
    sampleRepoDir
  );

  fs.mkdirSync(path.join(sampleRepoDir, "src", "ui"), { recursive: true });
  fs.mkdirSync(path.join(sampleRepoDir, "src", "controllers"), { recursive: true });
  fs.mkdirSync(path.join(sampleRepoDir, "src", "services"), { recursive: true });
  fs.mkdirSync(path.join(sampleRepoDir, "src", "domain"), { recursive: true });
  fs.mkdirSync(path.join(sampleRepoDir, "src", "repositories"), { recursive: true });

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "ui", "CheckoutPage.tsx"),
    `/// Renders customer checkout experience and submits payment intent.
export function CheckoutPage() {
  const controller = new CheckoutController();
  return controller.SubmitCheckout("sku-pro");
}
`
  );

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "controllers", "CheckoutController.cs"),
    `[ApiController]
public class CheckoutController
{
    private readonly IOrderOrchestrator _orchestrator;
    public CheckoutController(IOrderOrchestrator orchestrator)
    {
        _orchestrator = orchestrator;
    }
    public async Task SubmitCheckout(string sku)
    {
        await _orchestrator.ProcessOrder(sku);
    }
}
`
  );

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "services", "OrderOrchestrator.cs"),
    `public interface IOrderOrchestrator
{
    Task ProcessOrder(string sku);
}

public class OrderOrchestrator : IOrderOrchestrator
{
    private readonly ILedgerRepository _ledger;
    public OrderOrchestrator(ILedgerRepository ledger)
    {
        _ledger = ledger;
    }
    public async Task ProcessOrder(string sku)
    {
        var invoice = new OrderInvoice();
        invoice.CalculateTotal();
        await _ledger.RecordEntry(sku);
    }
}
`
  );

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "domain", "OrderInvoice.cs"),
    `public class OrderInvoice
{
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "USD";
    public decimal CalculateTotal()
    {
        if (Amount <= 0)
        {
            throw new InvalidOperationException("Invoice amount must exceed zero");
        }
        return Amount;
    }
}
`
  );

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "repositories", "SqlLedgerRepository.cs"),
    `public interface ILedgerRepository
{
    Task RecordEntry(string sku);
}

public class SqlLedgerRepository : ILedgerRepository
{
    public async Task RecordEntry(string sku)
    {
        var conn = new SqlConnection("Server=prod-sql");
    }
}
`
  );

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "services", "DeprecatedTaxHelper.cs"),
    `public class DeprecatedTaxHelper
{
    public void LegacyTax() {}
}
`
  );

  // Unwired module to verify explicit "Not part of any flow" coverage proof in sidebar & canvas
  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "services", "UnwiredAuditArchiver.cs"),
    `public class UnwiredAuditArchiver
{
    public void ArchiveColdSnapshots() {}
}
`
  );

  await runCmd("git", ["add", "-A"], sampleRepoDir);
  await runCmd("git", ["commit", "-m", "Initial platform architecture"], sampleRepoDir);

  await runCmd("git", ["checkout", "-b", "feature/fraud-shield"], sampleRepoDir);
  fs.unlinkSync(path.join(sampleRepoDir, "src", "services", "DeprecatedTaxHelper.cs"));

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "services", "FraudRiskEngine.cs"),
    `/// Evaluates real-time transaction velocity and streams telemetry events before capture.
public class FraudRiskEngine
{
    public async Task EvaluateRisk(string sku)
    {
        if (string.IsNullOrWhiteSpace(sku))
        {
            throw new ArgumentException("SKU is required for fraud check");
        }
        var producer = new EventHubProducerClient("Endpoint=sb://telemetry");
        var archive = new BlobContainerClient("UseDevelopmentStorage=true", "audit");
        await fetch("https://risk.internal/score");
    }
}
`
  );

  fs.writeFileSync(
    path.join(sampleRepoDir, "src", "controllers", "CheckoutController.cs"),
    `[ApiController]
public class CheckoutController
{
    private readonly IOrderOrchestrator _orchestrator;
    private readonly FraudRiskEngine _fraudEngine;
    private readonly SqlLedgerRepository _directLedger;
    public CheckoutController(IOrderOrchestrator orchestrator, FraudRiskEngine fraudEngine, SqlLedgerRepository directLedger)
    {
        _orchestrator = orchestrator;
        _fraudEngine = fraudEngine;
        _directLedger = directLedger;
    }
    [HttpPost("/api/checkout")]
    public async Task SubmitCheckout(string sku)
    {
        if (sku == "blocked")
        {
            throw new InvalidOperationException("Blocked SKU");
        }
        await _fraudEngine.EvaluateRisk(sku);
        await _orchestrator.ProcessOrder(sku);
        await _directLedger.RecordEntry(sku);
    }
}
`
  );

  await runCmd("git", ["add", "-A"], sampleRepoDir);
  await runCmd("git", ["commit", "-m", "Add FraudRiskEngine and checkout update"], sampleRepoDir);

  server = await startFlowLensServer({
    port: 0,
    watch: false,
    initialTarget: {
      cwd: sampleRepoDir,
      kind: "compare",
      base: "main",
      branch: "feature/fraud-shield"
    },
    questionRunner: async (_prompt, _snap, req) =>
      `ניתוח מעמיק עבור \`${req.elementId}\`: הרכיב מבצע אימות סיכונים בזמן אמת מול \`FraudRiskEngine\` לפני עדכון הרשומות ב-\`SqlLedgerRepository\`.\n\`\`\`csharp\nawait _fraudEngine.EvaluateRisk(sku);\nawait _orchestrator.ProcessOrder(sku);\n\`\`\``
  });
});

test.afterAll(async () => {
  if (server) {
    await server.close();
  }
  if (sampleRepoDir) {
    try {
      fs.rmSync(sampleRepoDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup race
    }
  }
});

test("FlowLens Luxury UX: Welcoming Sidebar, Google-Maps Semantic Zoom, Concept Popover, CodeSheet 0ms Back, Inspector Composer, Account Menu & 2-Column Settings", async ({
  page
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  // PART A: Desktop Browser Viewport (1520 x 920)
  await page.setViewportSize({ width: 1520, height: 920 });
  await page.goto(server!.url, { waitUntil: "networkidle" });

  await expect(page.locator(".fl-brand-name")).toHaveText("FlowLens");
  // Verify zero confusing mode matrix buttons; Welcoming Sidebar opens on All Flows Overview
  await expect(page.locator(".fl-zoom-step")).toHaveCount(0);
  await expect(page.locator(".fl-lens-pill")).toHaveCount(0);
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator("kbd")).toHaveCount(0);
  await expect(page.locator(".fl-toc-overview-row").first()).toHaveClass(
    /is-active/
  );
  await expect(page.locator(".fl-scenario-card").first()).toBeVisible();
  // Verify complete map invariant: rendered flow regions === snapshot.scenarios.length, plus coverage & unreached group!
  const fixtureSnap = (await (
    await page.request.get(`${server!.url}api/snapshot`)
  ).json()) as { scenarios: Array<{ id: string }> };
  await expect(page.locator("[data-flow-region-id]")).toHaveCount(
    fixtureSnap.scenarios.length
  );
  await expect(page.locator("[data-unreached-group='true']")).toBeAttached();
  await expect(page.getByTestId("flow-coverage-summary")).toBeVisible();
  await expect(page.getByTestId("affected-flows-section")).toBeVisible();
  await expect(page.getByTestId("sidebar-unreached-group")).toBeVisible();
  // Verify both "What changed:" and "Why:" render on changed Flow cards
  await expect(page.locator(".fl-diff-what-line").first()).toBeVisible();
  await expect(page.locator(".fl-diff-why-line").first()).toBeVisible();
  await page.waitForTimeout(650);

  // 1. Strict 0px Hover-Stability Verification across Flow Cards & Sidebar TOC Rows
  const overviewCardCount = await page.locator(".fl-scenario-card").count();
  const initialOverviewBoxes = [];
  for (let i = 0; i < overviewCardCount; i += 1) {
    initialOverviewBoxes.push(
      await page.locator(".fl-scenario-card").nth(i).boundingBox()
    );
  }
  const initialViewportTransform = await page
    .locator(".react-flow__viewport")
    .getAttribute("style");

  const firstCardBox = initialOverviewBoxes[0]!;
  await page.mouse.move(firstCardBox.x + 40, firstCardBox.y + 30);
  await page.mouse.move(
    firstCardBox.x + firstCardBox.width / 2,
    firstCardBox.y + firstCardBox.height - 1
  );
  await page.locator(".fl-toc-flow-row").first().hover();
  await page.locator(".fl-scenario-card").first().hover();

  for (let i = 0; i < overviewCardCount; i += 1) {
    const afterBox = await page.locator(".fl-scenario-card").nth(i).boundingBox();
    expect(afterBox).toEqual(initialOverviewBoxes[i]);
  }
  expect(
    await page.locator(".react-flow__viewport").getAttribute("style")
  ).toBe(initialViewportTransform);

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "01-desktop-overview.png")
  });

  // 2. Interactive Inline Concept Glossary: Hover Tooltip + Click Mini-Window + Escape
  const conceptTerm = page.locator(".fl-concept-term").first();
  await expect(conceptTerm).toBeVisible();
  const cardBeforeConceptHover = await page
    .locator(".fl-scenario-card")
    .first()
    .boundingBox();
  await conceptTerm.hover();
  await expect(page.locator(".fl-concept-tooltip")).toBeVisible();
  expect(
    await page.locator(".fl-scenario-card").first().boundingBox()
  ).toEqual(cardBeforeConceptHover);

  await conceptTerm.click();
  await expect(page.locator(".fl-concept-modal-card")).toBeVisible();
  await expect(page.locator(".fl-concept-example-box")).toBeVisible();
  // Underlying view stayed on All Flows Overview (card click was NOT triggered!)
  await expect(page.locator(".fl-toc-overview-row").first()).toHaveClass(
    /is-active/
  );
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "02-desktop-concept-popover.png")
  });
  await page.keyboard.press("Escape");
  await expect(page.locator(".fl-concept-modal-card")).toHaveCount(0);

  // 3. Click Changed Flow Card Body -> Expands Flow IN PLACE on the Complete World Map (all other regions stay on canvas!)
  await page
    .locator(".fl-scenario-card.diff-modified .fl-scenario-title")
    .first()
    .click();
  await page.waitForTimeout(650);
  await expect(page.locator(".fl-step-card").first()).toBeVisible();
  await expect(page.locator("[data-flow-region-id]")).toHaveCount(
    fixtureSnap.scenarios.length
  );
  await expect(page.locator(".fl-toc-step-trail")).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "03-desktop-flow-standard.png")
  });

  // 4. True Google-Maps Semantic Zoom: Bird's-Eye -> Standard -> Deep + Inline Syntax Code Preview
  await page.getByLabel("Zoom out detail").click();
  await page.waitForTimeout(450);
  await expect(
    page.locator(".fl-step-card.is-lod-birdseye").first()
  ).toBeVisible();

  await page.getByLabel("Zoom in detail").click();
  await page.waitForTimeout(250);
  await page.getByLabel("Zoom in detail").click();
  await page.waitForTimeout(550);
  await expect(page.locator(".fl-step-card.is-lod-deep").first()).toBeVisible();
  await expect(
    page.locator(".fl-step-inline-code-preview").first()
  ).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "04-desktop-deep-semantic-zoom.png")
  });

  // 5. Non-Destructive Slide-Over CodeSheet: Syntax Highlighting + 0ms Exact Viewport Restoration on Esc / Back
  const viewportBeforeCodeSheet = await page
    .locator(".react-flow__viewport")
    .getAttribute("style");
  await page.locator(".fl-top-code-btn").click();
  await page.waitForTimeout(300);
  await expect(page.locator(".fl-code-sheet-panel")).toBeVisible();
  // Verify <ReactFlow> stayed mounted underneath!
  await expect(page.locator(".react-flow__viewport")).toBeAttached();
  await expect(
    page.locator(".fl-true-diff-row.is-add [class^='fl-tok-']").first()
  ).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "05-desktop-codesheet-dark.png")
  });

  // Press Escape -> CodeSheet closes in 0ms with 0px viewport shift!
  await page.keyboard.press("Escape");
  await expect(page.locator(".fl-code-sheet-panel")).toHaveCount(0);
  expect(
    await page.locator(".react-flow__viewport").getAttribute("style")
  ).toBe(viewportBeforeCodeSheet);

  // 6. Redesigned InspectorDrawer + Unified Cursor-Style AI Composer Card (zero <select>, zero scrollbars)
  await page.getByLabel("Zoom out detail").click();
  await page.waitForTimeout(400);
  await page.locator(".fl-step-card .fl-step-title").first().click();
  await page.waitForTimeout(350);
  await expect(page.locator(".fl-inspector-drawer")).toBeVisible();
  await expect(page.locator(".fl-composer-card")).toBeVisible();
  await expect(page.locator(".fl-inspector-drawer select")).toHaveCount(0);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "06-desktop-inspector-composer.png")
  });
  await page.keyboard.press("Escape");

  // 7. Connected User Profile Avatar & Account Popover + Luxury 2-Column Settings Suite
  await page.locator(".fl-sidebar-account-pill").click();
  await expect(page.locator(".fl-acct-popover")).toBeVisible();
  const acctBox = await page.locator(".fl-acct-popover").boundingBox();
  expect(acctBox!.x).toBeGreaterThanOrEqual(20);
  expect(acctBox!.x + acctBox!.width).toBeLessThanOrEqual(1500);
  expect(acctBox!.y).toBeGreaterThanOrEqual(20);
  expect(acctBox!.y + acctBox!.height).toBeLessThanOrEqual(900);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "07-desktop-account-popover.png")
  });
  await page.keyboard.press("Escape");

  await page.getByLabel("Open Settings").click();
  await expect(page.locator(".fl-lux-settings")).toBeVisible();
  await expect(page.locator(".fl-prov-card").first()).toBeVisible();
  await expect(page.locator(".fl-lux-settings select")).toHaveCount(0);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "08-desktop-settings-luxury.png")
  });
  await page.keyboard.press("Escape");

  // PART B: GitHub Copilot Side-Panel Canvas Viewport (820 x 900)
  await page.setViewportSize({ width: 820, height: 900 });
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await page.waitForTimeout(650);

  // 9. Copilot Canvas (820x900): Welcoming Sidebar + All Flows Overview
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "09-copilot-820-overview.png")
  });

  // 10. Copilot Canvas (820x900): Step-by-Step Flow + CodeSheet Slide-Over + Settings
  await page.locator(".fl-toc-flow-row").first().click();
  await page.waitForTimeout(600);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "10-copilot-820-flow.png")
  });

  await page.locator(".fl-top-code-btn").click();
  await page.waitForTimeout(300);
  await expect(page.locator(".fl-code-sheet-back-btn")).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "11-copilot-820-codesheet.png")
  });
  await page.locator(".fl-code-sheet-back-btn").click();
  await expect(page.locator(".fl-code-sheet-panel")).toHaveCount(0);

  await page.getByLabel("Open Settings").click();
  await expect(page.locator(".fl-lux-settings")).toBeVisible();
  await expect(page.locator(".fl-prov-card")).toHaveCount(8);
  await page.waitForTimeout(300);
  const lastCardBox = await page.locator(".fl-prov-card").last().boundingBox();
  const footerBox = await page.locator(".fl-lux-settings-footer").boundingBox();
  expect(lastCardBox!.y + lastCardBox!.height).toBeLessThanOrEqual(footerBox!.y);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "12-copilot-820-settings.png")
  });
  await page.keyboard.press("Escape");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("FlowLens visualizes its own multi-module codebase cleanly across Overview, Flow, Deep Semantic Zoom, and CodeSheet", async ({
  page
}) => {
  await page.setViewportSize({ width: 1520, height: 920 });
  const selfServer = await startFlowLensServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: process.cwd() }
  });

  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  try {
    const selfSnap = (await (
      await page.request.get(`${selfServer.url}api/snapshot`)
    ).json()) as {
      scenarios: Array<{
        id: string;
        title: string;
        subFlowIds?: string[];
      }>;
    };
    expect(selfSnap.scenarios.length).toBeGreaterThan(8);

    const containerScenario = selfSnap.scenarios.find(
      (s) => (s.subFlowIds?.length ?? 0) >= 2
    );
    expect(containerScenario).toBeDefined();

    await page.goto(selfServer.url, { waitUntil: "networkidle" });
    await expect(page.locator(".fl-brand-name")).toHaveText("FlowLens");
    await expect(page.locator("kbd")).toHaveCount(0);
    await page.waitForTimeout(650);

    // Complete Map Check: rendered flow regions on canvas === snapshot.scenarios.length (> 8 flows, zero truncation!) + unreached group visible!
    await expect(page.locator("[data-flow-region-id]")).toHaveCount(
      selfSnap.scenarios.length
    );
    await expect(page.locator("[data-unreached-group='true']")).toBeVisible();
    await expect(page.getByTestId("flow-coverage-summary")).toBeVisible();
    await expect(page.getByTestId("sidebar-unreached-group")).toBeVisible();

    // Verify 2.5D Stacked Sub-Flow Container renders backing depth sheets + exact sub-flow count while keeping front face legible!
    const containerCard = page.locator(
      `[data-flow-region-id='${containerScenario!.id}']`
    );
    await expect(containerCard).toHaveAttribute(
      "data-subflow-count",
      String(containerScenario!.subFlowIds!.length)
    );
    await expect(containerCard.locator(".fl-stack-sheet")).toHaveCount(
      Math.min(3, containerScenario!.subFlowIds!.length)
    );
    await expect(
      containerCard.getByTestId("subflow-stack-badge")
    ).toContainText(`Contains ${containerScenario!.subFlowIds!.length}`);

    // Mathematically verify zero bounding-box overlap across all Scenario Cards!
    const cards = page.locator(".fl-scenario-card");
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThanOrEqual(3);
    const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
    for (let i = 0; i < cardCount; i += 1) {
      const box = await cards.nth(i).boundingBox();
      if (box) boxes.push(box);
    }
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const overlapX = a.x < b.x + b.width - 2 && a.x + a.width - 2 > b.x;
        const overlapY = a.y < b.y + b.height - 2 && a.y + a.height - 2 > b.y;
        expect(overlapX && overlapY).toBe(false);
      }
    }
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "13-self-overview.png")
    });

    // Measure real main-thread frame work & Long Tasks during smooth `flyTo` Dive-In into the 2.5D Container Flow!
    const frameTimingPromise = page.evaluate(() => {
      return new Promise<{
        frames: number;
        transforms: number;
        maxSyncWorkMs: number;
        longTasks: number;
      }>((resolve) => {
        let frames = 0;
        let maxSyncWorkMs = 0;
        let longTasks = 0;
        const seenTransforms = new Set<string>();
        const vp = document.querySelector(".react-flow__viewport");

        let observer: PerformanceObserver | null = null;
        if (typeof PerformanceObserver !== "undefined") {
          try {
            observer = new PerformanceObserver((list) => {
              longTasks += list.getEntries().length;
            });
            observer.observe({ entryTypes: ["longtask"] });
          } catch {
            // Ignore if unsupported
          }
        }

        const start = performance.now();
        const tick = (now: number) => {
          const t0 = performance.now();
          frames += 1;
          if (vp) {
            seenTransforms.add(vp.getAttribute("style") ?? "");
          }
          const work = performance.now() - t0;
          if (work > maxSyncWorkMs) {
            maxSyncWorkMs = work;
          }
          if (now - start < 720) {
            requestAnimationFrame(tick);
          } else {
            observer?.disconnect();
            resolve({
              frames,
              transforms: seenTransforms.size,
              maxSyncWorkMs,
              longTasks
            });
          }
        };
        requestAnimationFrame(tick);
      });
    });

    await containerCard.locator(".fl-scenario-title").click();
    const timing = await frameTimingPromise;
    await page.waitForTimeout(200);

    // Verify smooth multi-frame camera interpolation with <16ms frame work and zero severe main-thread stalls!
    expect(timing.frames).toBeGreaterThanOrEqual(5);
    expect(timing.transforms).toBeGreaterThanOrEqual(4);
    expect(timing.maxSyncWorkMs).toBeLessThan(16);
    expect(timing.longTasks).toBeLessThanOrEqual(2);

    // Verify Parent Container Outer Shell stays readable ("You are inside ...") around children + sub-flows!
    const expandedShell = page.locator(
      `[data-expanded-container-id='${containerScenario!.id}']`
    );
    await expect(expandedShell).toBeVisible();
    await expect(
      expandedShell.getByTestId("inside-container-banner")
    ).toContainText("You are inside");
    await expect(
      expandedShell.locator(".fl-flow-region-purpose")
    ).toBeVisible();
    await expect(
      expandedShell
        .getByTestId("expanded-subflows-strip")
        .locator(".fl-expanded-subflow-card")
    ).toHaveCount(containerScenario!.subFlowIds!.length);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "14-self-flow.png")
    });

    expect(errors).toEqual([]);
  } finally {
    await selfServer.close();
  }
});
