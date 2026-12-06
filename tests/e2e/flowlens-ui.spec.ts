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
      `ניתוח מעמיק עבור \`${req.elementId}\`: הרכיב מבצע אימות סיכונים בזמן אמת מול \`FraudRiskEngine\` לפני עדכון הרשומות ב-\`SqlLedgerRepository\`.`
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

test("FlowLens Desktop (1520x920) & Copilot Canvas (820x900) Overview -> Flow -> Design -> Code visual audit", async ({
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
  // Verify zero-jargon everyday Zoom Depth labels: Overview -> Flow -> Design -> Code
  await expect(page.locator(".fl-zoom-step-title").nth(0)).toHaveText("Overview");
  await expect(page.locator(".fl-zoom-step-title").nth(1)).toHaveText("Flow");
  await expect(page.locator(".fl-zoom-step-title").nth(2)).toHaveText("Design");
  await expect(page.locator(".fl-zoom-step-title").nth(3)).toHaveText("Code");
  await expect(page.locator(".fl-zoom-step").nth(0)).toHaveClass(/is-active/);
  await expect(page.locator(".fl-scenario-card").first()).toBeVisible();
  await expect(page.locator(".fl-walkthrough-pill")).toBeVisible();
  await page.waitForTimeout(650);

  // 1. Desktop Level 1: Overview (Bird's-Eye End-to-End Scenarios + Service Emblems + Walkthrough Pill)
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "01-desktop-overview.png")
  });

  // 2. Desktop Level 2: Flow (Step-by-Step Causal Spine + Playhead + Change Walkthrough)
  await page.locator(".fl-walkthrough-pill").click();
  await page.waitForTimeout(650);
  await expect(page.locator(".fl-zoom-step").nth(1)).toHaveClass(/is-active/);
  await expect(page.locator(".fl-step-card").first()).toBeVisible();
  await expect(page.locator(".fl-playhead-controls")).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "02-desktop-flow.png")
  });

  // 3. Desktop Level 3: Design (Expanded Collaborators, DI Badges, Decisions & Data Contracts)
  await page.locator(".fl-zoom-step").nth(2).click();
  await page.waitForTimeout(650);
  await expect(page.locator(".fl-zoom-step").nth(2)).toHaveClass(/is-active/);
  await expect(page.locator(".fl-step-card.is-expanded").first()).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "03-desktop-design.png")
  });

  // 4. Desktop Level 4: Code (Synchronized Execution Decisions + True Source/Diff Line Numbers)
  await page.locator(".fl-zoom-step").nth(3).click();
  await page.waitForTimeout(550);
  await expect(page.locator(".fl-zoom-step").nth(3)).toHaveClass(/is-active/);
  await expect(page.locator(".fl-microscope-shell")).toBeVisible();
  await expect(page.locator(".fl-true-diff-table")).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "04-desktop-code.png")
  });

  // 5. Return to Overview & Use Floating "Ask or Build Anything" Omni-Bar (CommandComposer) in Hebrew
  await page.locator(".fl-zoom-step").nth(0).click();
  await page.waitForTimeout(550);
  await page.locator(".fl-composer-pill-trigger").click();
  await expect(page.locator(".fl-composer-input")).toBeVisible();
  await page
    .locator(".fl-composer-input")
    .fill("איך עובד אימות הסיכונים בתהליך התשלום?");
  await page.locator(".fl-composer-bar button[type='submit']").click();
  await expect(page.locator(".fl-composer-answer-card")).toContainText(
    /ניתוח מעמיק עבור/
  );
  await page.waitForTimeout(500);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "05-desktop-composer-ask.png")
  });
  await page.locator(".fl-composer-answer-card .fl-icon-ghost-btn").click();
  await page.locator(".fl-composer-bar .fl-icon-ghost-btn").click();

  // 6. Violet Architectural Improvements Drawer
  await page.locator(".fl-sidebar-action-btn.is-violet").click();
  await page.waitForTimeout(450);
  await expect(page.locator("body")).toContainText(/Checkout/i);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "06-desktop-improvements.png")
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);

  // PART B: GitHub Copilot Side-Panel Canvas Viewport (820 x 900)
  await page.setViewportSize({ width: 820, height: 900 });
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await page.waitForTimeout(650);

  // 7. Copilot Canvas (820x900) Level 1: Overview
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "07-copilot-820-overview.png")
  });

  // 8. Copilot Canvas (820x900) Level 2: Flow
  await page.locator(".fl-zoom-step").nth(1).click();
  await page.waitForTimeout(650);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "08-copilot-820-flow.png")
  });

  // 9. Copilot Canvas (820x900) Level 3: Design
  await page.locator(".fl-zoom-step").nth(2).click();
  await page.waitForTimeout(650);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "09-copilot-820-design.png")
  });

  // 10. Copilot Canvas (820x900) Level 4: Code Auto-Collapses Sidebar to 52px Rail + Opens Improvements
  await page.locator(".fl-zoom-step").nth(3).click();
  await page.waitForTimeout(550);
  await expect(page.locator(".fl-left-sidebar.is-collapsed")).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "10-copilot-820-code.png")
  });

  await page.locator(".fl-rail-btn.is-violet").click();
  await page.waitForTimeout(450);
  await expect(page.locator(".fl-left-sidebar.is-collapsed")).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("FlowLens visualizes its own multi-module codebase across Overview, Flow, Design, and Code", async ({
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
    await page.goto(selfServer.url, { waitUntil: "networkidle" });
    await expect(page.locator(".fl-brand-name")).toHaveText("FlowLens");
    await page.waitForTimeout(650);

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
      path: path.join(ARTIFACT_DIR, "11-self-overview.png")
    });

    await page.locator(".fl-zoom-step").nth(1).click();
    await page.waitForTimeout(650);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "12-self-flow.png")
    });

    await page.locator(".fl-zoom-step").nth(2).click();
    await page.waitForTimeout(650);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "13-self-design.png")
    });

    await page.locator(".fl-zoom-step").nth(3).click();
    await page.waitForTimeout(550);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "14-self-code.png")
    });

    expect(errors).toEqual([]);
  } finally {
    await selfServer.close();
  }
});
