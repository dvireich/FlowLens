import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCmd } from "../../src/core/git-utils.js";
import {
  startMoleCodeServer,
  type RunningMoleCodeServer
} from "../../src/server/http-server.js";
import { diveToModules, settle, waitForArchMap } from "./archMapHelpers.js";

/**
 * Core product promises, end to end through the real UI and server:
 * ask a deep question about a flow, open code, build a change through the agent and see it on the map.
 */

let server: RunningMoleCodeServer | null = null;
const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-core-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

function write(repo: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
  fs.writeFileSync(path.join(repo, rel), text);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const origin = tempDir("origin");
  const repo = tempDir("repo");
  await runCmd("git", ["init", "--bare", "-b", "main"], origin);
  await runCmd("git", ["init", "-b", "main"], repo);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], repo);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], repo);
  await runCmd("git", ["remote", "add", "origin", origin], repo);

  write(
    repo,
    "src/controllers/CheckoutController.cs",
    `[ApiController]
public class CheckoutController
{
    private readonly IOrderOrchestrator _orchestrator;
    public CheckoutController(IOrderOrchestrator orchestrator)
    {
        _orchestrator = orchestrator;
    }
    [HttpPost("/api/checkout")]
    public async Task SubmitCheckout(string sku)
    {
        await _orchestrator.ProcessOrder(sku);
    }
}
`
  );
  write(
    repo,
    "src/services/OrderOrchestrator.cs",
    `public interface IOrderOrchestrator
{
    Task ProcessOrder(string sku);
}

public class OrderOrchestrator : IOrderOrchestrator
{
    public async Task ProcessOrder(string sku)
    {
        await Task.CompletedTask;
    }
}
`
  );
  await runCmd("git", ["add", "-A"], repo);
  await runCmd("git", ["commit", "-m", "Initial checkout"], repo);
  await runCmd("git", ["push", "-u", "origin", "main"], repo);

  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: repo },
    // Echo the grounding the agent received so the UI shows what the answer was built from.
    questionRunner: async (prompt) =>
      prompt
        .split("\n")
        .filter((line) => line.startsWith("Selected Flow:") || line.startsWith("Step "))
        .join("\n") || "NO FLOW CONTEXT",
    // No model in tests: a draft keeps the user's words.
    draftCompleteFn: async () => {
      throw new Error("no model in tests");
    },
    changeApplier: async ({ worktreePath }) => {
      write(
        worktreePath,
        "src/services/OrderOrchestrator.cs",
        `public interface IOrderOrchestrator
{
    Task ProcessOrder(string sku);
}

public class OrderOrchestrator : IOrderOrchestrator
{
    public async Task ProcessOrder(string sku)
    {
        if (string.IsNullOrWhiteSpace(sku))
        {
            throw new ArgumentException("SKU is required");
        }
        await Task.CompletedTask;
    }
}
`
      );
    }
  });
});

test.afterAll(async () => {
  await server?.close();
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function openMap(page: Page): Promise<void> {
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await expect(page.getByTestId("chrome-topbar")).toBeVisible();
  const coach = page.getByTestId("coach-dismiss-btn");
  if (await coach.count()) {
    await coach.click();
  }
}

async function selectFirstFlow(page: Page): Promise<void> {
  await waitForArchMap(page);
  if ((await page.getByTestId("arch-flow-chip").count()) === 0) {
    const card = page
      .locator("[data-testid='arch-layer'][data-parent-id='root']")
      .filter({ hasNotText: /\b0 flows\b/ })
      .first();
    await card.getByTestId("arch-dive-btn").click();
    await settle(page, 600);
  }
  await page.getByTestId("arch-flow-chip").first().click();
  await expect(page.getByTestId("context-card")).toBeVisible();
}

test("Ask answers about the flow you are in, grounded in its code locations", async ({
  page
}) => {
  await openMap(page);
  await selectFirstFlow(page);

  await page.locator(".fl-composer-input").fill("Where is the order processed?");
  await page.locator(".fl-composer-bar button[type=submit]").click();

  const answer = page.getByTestId("composer-answer");
  await expect(answer).toContainText("Selected Flow:");
  await expect(answer).toContainText("OrderOrchestrator.cs:");
  await expect(answer).not.toContainText("NO FLOW CONTEXT");
});

test("View code opens the highlighted CodeSheet and Esc returns to the map", async ({
  page
}) => {
  await openMap(page);
  await waitForArchMap(page);
  await diveToModules(page);

  await page.getByTestId("arch-module-code").first().click();
  const sheet = page.locator(".fl-code-sheet-panel");
  await expect(sheet).toBeVisible();
  await expect(sheet.locator("[class*='tok']").first()).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId("chrome-composer-dock")).toBeVisible();
});

test("Build PR runs the agent on the draft in an isolated worktree and the new change shows on the map", async ({
  page
}) => {
  await openMap(page);

  // Say the change, see it as a draft (kept in the user's words here: no model), then build it.
  await page.getByRole("tab", { name: "Change" }).click();
  await page.locator(".fl-composer-input").fill("Reject empty SKUs before processing");
  await page.locator(".fl-composer-bar button[type=submit]").click();
  await expect(page.getByTestId("draft-bar")).toBeVisible();
  await page.getByTestId("draft-build").click();

  // One plain line says it is done; the branch name lives on the target chip, not in the strip,
  // and is named by the reviewed change, never by the words typed.
  const strip = page.getByTestId("run-strip");
  await expect(strip).toHaveAttribute("data-state", "done", { timeout: 60_000 });
  await expect(strip).not.toContainText("molecode/");
  await expect(page.locator(".fl-map-target-chip")).toHaveAttribute(
    "title",
    /molecode\/change-what-/
  );

  // The change shows on the map: a layer now counts a changed module.
  await waitForArchMap(page);
  await expect(page.getByTestId("arch-overlay-count-change").first()).toContainText(/[1-9]/);
  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("layer-toggle-change")).toContainText(/[1-9]/);
});
