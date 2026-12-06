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
    public decimal Amount { get; }
    public decimal CalculateTotal()
    {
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
    `/// Evaluates real-time transaction velocity and risk score before capture.
public class FraudRiskEngine
{
    public async Task EvaluateRisk(string sku)
    {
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
    public async Task SubmitCheckout(string sku)
    {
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

test("FlowLens full visual experience, zero console errors, and screenshot audit", async ({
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

  await page.goto(server!.url, { waitUntil: "networkidle" });

  await expect(page.locator(".fl-brand-name")).toHaveText("FlowLens");
  await expect(page.locator(".fl-seg-btn").first()).toHaveClass(/is-active/);
  await page.waitForTimeout(700);

  // 1. Main System Flow (Default Landing View — Dark)
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "01-main-flow-dark.png"),
    fullPage: true
  });

  // 2. Switch to Architecture & Diff Graph View
  await page.locator(".fl-seg-btn").nth(1).click();
  await page.waitForTimeout(650);
  await expect(page.locator(".fl-seg-btn").nth(1)).toHaveClass(/is-active/);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "02-architecture-diff-dark.png"),
    fullPage: true
  });

  // 3. Open Violet Improvement Recommendations Drawer & Card
  await page.locator(".fl-action-pill.is-violet").click();
  await page.waitForTimeout(450);
  await expect(page.locator("body")).toContainText(/CheckoutController/i);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "03-improvement-card-dark.png"),
    fullPage: true
  });

  // 4. Click an Architecture Node -> Open Deep Inspector -> Ask AI tab & submit Hebrew question
  const nodeCard = page.locator(".react-flow__node").first();
  await nodeCard.click({ force: true });
  await page.waitForTimeout(450);

  const askTab = page.getByRole("button", { name: /Ask AI/i });
  await askTab.click();
  await page.waitForTimeout(300);

  const suggestedHebrewChip = page.getByRole("button", {
    name: /מה הזרימה המדויקת/
  });
  if ((await suggestedHebrewChip.count()) > 0) {
    await suggestedHebrewChip.click();
  } else {
    const qaBox = page.locator("textarea").first();
    await qaBox.fill("מה הזרימה המדויקת שעוברת דרך הרכיב הזה?");
    await qaBox.press("Enter");
  }
  await expect(page.locator("body")).toContainText(/ניתוח מעמיק עבור/);
  await page.waitForTimeout(350);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "04-inspector-deep-qa-dark.png"),
    fullPage: true
  });

  // 5. Open Target / PR / Branch Omnibox Popover
  await page.locator(".fl-target-trigger").click();
  await page.waitForTimeout(350);
  await expect(page.locator(".fl-omnibox-popover")).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "05-pr-branch-omnibox-dark.png"),
    fullPage: true
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // 6. Open Settings Modal & Switch to Light Theme
  await page.locator("button[aria-label='Open Settings']").click();
  await page.waitForTimeout(400);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "06-settings-modal-dark.png"),
    fullPage: true
  });

  // Close settings, switch to Main Flow in Light Theme and capture
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-theme", "light");
    localStorage.setItem("flowlens.theme", "light");
  });
  await page.locator(".fl-seg-btn").first().click();
  await page.waitForTimeout(600);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "07-main-flow-light.png"),
    fullPage: true
  });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("FlowLens visualizes its own multi-module TypeScript/React codebase cleanly", async ({
  page
}) => {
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
    await page.waitForTimeout(600);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "08-self-main-flow.png"),
      fullPage: true
    });

    await page.locator(".fl-seg-btn").nth(1).click();
    await page.waitForTimeout(650);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "09-self-architecture.png"),
      fullPage: true
    });

    expect(errors).toEqual([]);
  } finally {
    await selfServer.close();
  }
});
