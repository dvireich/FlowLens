import { expect, test } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCmd } from "../../src/core/git-utils.js";
import {
  startMoleCodeServer,
  type RunningMoleCodeServer
} from "../../src/server/http-server.js";
import { sanitizePlainTextLabel } from "../../src/ui/layout.js";
import { createTranslator } from "../../src/i18n/index.js";
import {
  callMidpoint,
  callPairsWithReason,
  diveToModules,
  drawnCallPairs,
  expectArchInvariants,
  expectCentered,
  expectedCallPairs,
  expectInsideSafeArea,
  expectNoOldDepthLabels,
  fetchArchSnapshot,
  findBareMapPoint,
  layerCards,
  settle,
  waitForArchMap,
  expectCallLabelClear,
  expectDivedFocus,
  expectLegibleCards,
  expectSheetTextClearOfCards,
  type ArchLayerJson,
  CHROME_SURFACES,
  collectChromeSafeZoneReport,
  collectMultiLineNavigatorRows,
  collectNavigatorLayoutIssues
} from "./archMapHelpers.js";

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");

let server: RunningMoleCodeServer | null = null;
let sampleRepoDir: string | null = null;

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  sampleRepoDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-e2e-repo-"));

  await runCmd("git", ["init", "-b", "main"], sampleRepoDir);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], sampleRepoDir);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], sampleRepoDir);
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

  server = await startMoleCodeServer({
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


async function assertZeroChromeIntersections(
  page: import("@playwright/test").Page
) {
  const selectors = [...CHROME_SURFACES, "[data-testid='context-card']"];
  const boxes: Array<{ sel: string; x: number; y: number; width: number; height: number }> = [];
  for (const sel of selectors) {
    const loc = page.locator(sel);
    if ((await loc.count()) > 0 && (await loc.first().isVisible())) {
      const b = await loc.first().boundingBox();
      if (b && b.width > 0 && b.height > 0) {
        boxes.push({ sel, ...b });
      }
    }
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const ox = a.x < b.x + b.width - 1 && a.x + a.width - 1 > b.x;
      const oy = a.y < b.y + b.height - 1 && a.y + a.height - 1 > b.y;
      expect(
        ox && oy,
        `Floating chrome overlap between ${a.sel} and ${b.sel}`
      ).toBe(false);
    }
  }
}


/**
 * Runs in the page: composer and card controls whose words wrap onto a second line or
 * spill out of the control, and a bottom bar whose controls no longer fit in it.
 */
function collectWrappedControls() {
  const problems: string[] = [];
  const roots = Array.from(
    document.querySelectorAll<HTMLElement>(
      "[data-testid='chrome-composer-dock'] .fl-composer-bar, [data-testid='context-card-actions']"
    )
  );
  for (const root of roots) {
    if (root.scrollWidth > root.clientWidth + 1) {
      const widths = Array.from(root.children)
        .map((c) => `${(c as HTMLElement).className.split(" ")[0]}=${Math.round(c.getBoundingClientRect().width)}`)
        .join(", ");
      problems.push(`${root.className}: controls overflow (${root.scrollWidth} > ${root.clientWidth}): ${widths}`);
    }
    const controls = Array.from(
      root.querySelectorAll<HTMLElement>("button, [role='tab'], .fl-composer-scope-chip")
    );
    for (const control of controls) {
      const box = control.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const lineTops = new Set<number>();
      const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (!(text.textContent ?? "").trim()) continue;
        // Labels deliberately cut with an ellipsis carry their full text as a tooltip.
        if (text.parentElement?.closest("[data-truncate='tooltip']")) continue;
        const range = document.createRange();
        range.selectNodeContents(text);
        for (const r of Array.from(range.getClientRects())) {
          if (r.width === 0 || r.height === 0) continue;
          const mid = Math.round(r.top + r.height / 2);
          if (![...lineTops].some((t) => Math.abs(t - mid) <= r.height / 2)) lineTops.add(mid);
          if (r.right > box.right + 1 || r.left < box.left - 1) {
            problems.push(`"${(control.textContent ?? "").trim()}": text spills out of its control`);
          }
        }
      }
      if (lineTops.size > 1) {
        problems.push(`"${(control.textContent ?? "").trim()}": wraps onto ${lineTops.size} lines`);
      }
    }
  }
  return problems;
}

type Box = { x: number; y: number; width: number; height: number };

function boxesIntersect(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width - 1 &&
    a.x + a.width - 1 > b.x &&
    a.y < b.y + b.height - 1 &&
    a.y + a.height - 1 > b.y
  );
}

/** The card must sit inside the safe zone: clear of every chrome surface and of the item it describes. */
async function assertContextCardClear(
  page: import("@playwright/test").Page,
  selectedBox: Box,
  label: string
) {
  const card = (await page.getByTestId("context-card").boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(card.x, `${label}: card left edge`).toBeGreaterThanOrEqual(0);
  expect(card.y, `${label}: card top edge`).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width, `${label}: card right edge`).toBeLessThanOrEqual(viewport.width);
  expect(card.y + card.height, `${label}: card bottom edge`).toBeLessThanOrEqual(viewport.height);
  expect(boxesIntersect(card, selectedBox), `${label}: card covers the selected item`).toBe(false);
  for (const sel of [...CHROME_SURFACES, "[data-testid='strata-navigator']"]) {
    const loc = page.locator(sel);
    if ((await loc.count()) === 0 || !(await loc.first().isVisible())) continue;
    const box = await loc.first().boundingBox();
    if (!box || box.width === 0 || box.height === 0) continue;
    expect(boxesIntersect(card, box), `${label}: card intersects ${sel}`).toBe(false);
  }
}


test("Architecture map, big picture first: one card per top-level layer, one arrow per call with its why on hover, no overlaps, no arrow through a card, centered, no old depth labels (1520 and 820)", async ({
  browser
}) => {
  for (const viewport of [
    { width: 1520, height: 920 },
    { width: 820, height: 900 }
  ]) {
    const size = `${viewport.width}x${viewport.height}`;
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() =>
      window.localStorage.setItem("molecode.coach.dismissed.v1", "1")
    );
    const page = await context.newPage();
    const snap = await fetchArchSnapshot(page, server!.url);
    const top = snap.architecture!.layers;
    expect(top.length, "the sample repo has an architecture").toBeGreaterThan(0);

    await page.goto(server!.url, { waitUntil: "networkidle" });
    await waitForArchMap(page);

    // L0 is the top-level layers, as closed cards, with their calls between them.
    await expect(layerCards(page)).toHaveCount(top.length);
    expect(
      (await layerCards(page).evaluateAll((els) => els.map((e) => e.getAttribute("data-layer-id")))).sort()
    ).toEqual(top.map((l) => l.id).sort());
    expect(await drawnCallPairs(page)).toEqual(expectedCallPairs(top));
    await expect(page.locator("[data-testid='arch-layer'][data-open='true']")).toHaveCount(0);

    // Each card carries its name, its purpose and counts.
    for (const layer of top) {
      const card = page.locator(`[data-testid='arch-layer'][data-layer-id="${layer.id}"]`);
      await expect(card.locator(".fl-arch-layer-name")).toHaveText(layer.name);
      await expect(card.locator(".fl-arch-layer-purpose")).toHaveText(layer.purpose);
      await expect(card.getByTestId("arch-layer-counts")).toContainText("module");
    }

    await expectArchInvariants(page, `${size} L0`);
    await expectLegibleCards(page, "root", `${size} L0`);
    await expectCentered(page, "[data-testid='arch-layer'][data-parent-id='root']", `${size} L0`);
    await expectInsideSafeArea(page, "[data-testid='arch-layer'][data-parent-id='root']", `${size} L0`);

    // The map is full-bleed.
    const map = (await page.getByTestId("world-map").boundingBox())!;
    expect(map.width * map.height).toBeGreaterThanOrEqual(viewport.width * viewport.height * 0.85);

    // Hovering an arrow says in words which way it goes, then why the caller needs the callee.
    const pairs = callPairsWithReason(top);
    if (pairs.length > 0) {
      const [from, to] = pairs[0]!.split("->") as [string, string];
      const why = top.find((l) => l.id === from)!.calls.find((c) => c.toLayerId === to)!.why;
      const nameOf = (id: string) => top.find((l) => l.id === id)!.name;
      const mid = await callMidpoint(page, from, to);
      await page.mouse.move(mid.x, mid.y);
      const label = page.getByTestId("arch-call-why");
      await expect(label.locator(".fl-arch-call-label-uses")).toHaveText(
        createTranslator("en")("architecture.callUses", { from: nameOf(from), to: nameOf(to) })
      );
      await expect(label.locator(".fl-arch-call-label-why")).toHaveText(why);
      await page.mouse.move(4, viewport.height / 2);
      await expect(label).toHaveCount(0);
    }

    await expectNoOldDepthLabels(page, `${size} L0`);
    await page.getByTestId("layers-button").click();
    await expectNoOldDepthLabels(page, `${size} L0 navigator open`);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `20-architecture-l0-${size}.png`) });
    await context.close();
  }
});

test("Diving into a layer opens it in place with its sub-layers, their calls and its flows; leaves list modules and open code; the navigator path follows; zoom and Esc go back up", async ({
  browser
}) => {
  // Two viewports of dives and fits: allow for a busy machine.
  test.setTimeout(180_000);
  const selfServer = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: process.cwd() }
  });
  try {
    for (const viewport of [
      { width: 1520, height: 920 },
      { width: 820, height: 900 }
    ]) {
      const size = `${viewport.width}x${viewport.height}`;
      const context = await browser.newContext({ viewport });
      await context.addInitScript(() =>
        window.localStorage.setItem("molecode.coach.dismissed.v1", "1")
      );
      const page = await context.newPage();
      const snap = await fetchArchSnapshot(page, selfServer.url);
      const top = snap.architecture!.layers;
      const parent = top.find((l) => l.childCount > 0)!;
      expect(parent, "MoleCode has a top-level layer with sub-layers").toBeTruthy();

      await page.goto(selfServer.url, { waitUntil: "networkidle" });
      await waitForArchMap(page);
      await expectArchInvariants(page, `${size} L0`);

      // Dive with the card's dive button: the layer opens in place with its sub-layers and calls.
      await page
        .locator(`[data-testid='arch-layer'][data-layer-id="${parent.id}"]`)
        .getByTestId("arch-dive-btn")
        .click();
      const map = page.getByTestId("world-map");
      await expect(map).toHaveAttribute("data-focus-layer", parent.id);
      await settle(page, 600);
      const open = page.locator(`[data-testid='arch-layer'][data-layer-id="${parent.id}"]`);
      await expect(open).toHaveAttribute("data-open", "true");
      await expect(layerCards(page, parent.id)).toHaveCount(parent.childCount);
      expect(await drawnCallPairs(page, parent.id)).toEqual(expectedCallPairs(parent.children));
      // Only this level is sharp; the rest of the big picture is the blurred backdrop, and the
      // layers next to it are pills in free space that fly there.
      await page.waitForTimeout(300);
      await expectDivedFocus(
        page,
        parent.id,
        top.filter((l) => l.id !== parent.id).map((l) => l.id),
        `${size} dived into ${parent.name}`
      );
      // A wide screen fits a whole sub-layer level legibly; a narrow one pans for the rest.
      if (viewport.width >= 1200) {
        await expectLegibleCards(page, parent.id, `${size} dived into ${parent.name}`);
      }
      const innerPairs = expectedCallPairs(parent.children);
      if (innerPairs.length > 0) {
        const [from, to] = innerPairs[0]!.split("->") as [string, string];
        await expectCallLabelClear(page, from, to, `${size} dived call label`);
        await page.mouse.move(4, viewport.height / 2);
      }
      const flowIds = new Set((snap.scenarios ?? []).map((s) => s.id));
      const expectedFlows = parent.flows.filter((f) => flowIds.has(f));
      if (expectedFlows.length > 0 && expectedFlows.length <= 12) {
        expect(
          (
            await page
              .locator(`[data-testid='arch-flow-chip'][data-layer-id="${parent.id}"]`)
              .evaluateAll((els) => els.map((e) => e.getAttribute("data-flow-id")))
          ).sort()
        ).toEqual([...expectedFlows].sort());
      }
      await expectArchInvariants(page, `${size} dived into ${parent.name}`);
      await expectCentered(page, `[data-testid='arch-layer'][data-layer-id="${parent.id}"]`, `${size} dived`);
      await expectInsideSafeArea(page, `[data-testid='arch-layer'][data-layer-id="${parent.id}"]`, `${size} dived`);

      // The navigator shows the real path as glass stairs: the system, then the level you are on
      // folded to your layer, then the sub-layers ahead of you, by name.
      await page.getByTestId("layers-button").click();
      await settle(page, 500);
      const levels = page.locator("[data-testid='layer-path'] > li");
      await expect(levels).toHaveCount(3);
      await expect(levels.nth(1)).toHaveAttribute("data-state", "here");
      const here = page.locator("[data-testid='layer-path-row'][aria-current='location']");
      await expect(here).toHaveAttribute("data-layer-id", parent.id);
      await expect(here.locator(".fl-stair-row-name")).toHaveText(parent.name);
      // Where you are is the lit row, the same highlight as your path on every level above; no marker.
      await expect(here).toHaveClass(/is-on-path/);
      await expect(levels.nth(0).getByTestId("strata-slab-0")).toHaveClass(/is-on-path/);
      await expect(page.getByTestId("map-layers-popover").locator("svg, [data-testid='strata-here-marker']")).toHaveCount(
        await page.getByTestId("map-layers-popover").locator(".fl-strata-help-btn svg, .fl-stair-fold-btn svg").count()
      );
      await expect(levels.nth(1).getByTestId("layer-path-row")).toHaveCount(1);
      await expect(levels.nth(2)).toHaveAttribute("data-state", "ahead");
      const childRows = levels.nth(2).getByTestId("layer-path-row");
      await expect(childRows).toHaveCount(parent.childCount <= 6 ? parent.childCount : 5);
      expect(await page.evaluate(collectMultiLineNavigatorRows), `${size} navigator rows`).toEqual([]);
      await expectNoOldDepthLabels(page, `${size} dived, navigator open`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `21-architecture-dived-${size}.png`) });

      // A folded level opens in one click to its other layers, and folds back.
      await levels.nth(1).getByTestId("layer-path-expand").click();
      await expect(levels.nth(1).getByTestId("layer-path-row")).toHaveCount(top.length <= 6 ? top.length : 5);
      await levels.nth(1).getByTestId("layer-path-expand").click();
      await expect(levels.nth(1).getByTestId("layer-path-row")).toHaveCount(1);

      // Clicking a sub-layer row flies there and centers it.
      const child = parent.children[0]!;
      await levels.nth(2).locator(`[data-testid='layer-path-row'][data-layer-id="${child.id}"]`).click();
      await expect(map).toHaveAttribute("data-focus-layer", child.id);
      await settle(page, 700);
      await expect(page.locator("[data-testid='layer-path'] > li")).toHaveCount(child.childCount > 0 ? 4 : 3);
      await expectCentered(page, `[data-testid='arch-layer'][data-layer-id="${child.id}"]`, `${size} navigator row`);
      await expectArchInvariants(page, `${size} dived into ${child.name}`);

      // Three levels deep the stairs stay compact: one line per row, nothing clipped or
      // overlapping, only structure and sheet toggles (no sliders or compare buttons).
      // A level lists up to six layers before folding into "All N" (LAYER_ROWS_LISTED), so the
      // budget fits three levels with a six-row level on MoleCode itself.
      const panel = page.getByTestId("map-layers-popover");
      expect((await panel.boundingBox())!.height, `${size} 3-level navigator height`).toBeLessThanOrEqual(352);
      expect(await page.evaluate(collectMultiLineNavigatorRows), `${size} 3-level rows`).toEqual([]);
      expect(await page.evaluate(collectNavigatorLayoutIssues), `${size} 3-level layout`).toEqual([]);
      await expect(panel.locator("input, [role='slider']")).toHaveCount(0);
      await expect(panel.getByRole("button", { name: /Compare vs Base|Peeking base|Run \d/ })).toHaveCount(0);
      const toggle = panel.locator("[data-testid^='layer-toggle-']").first();
      if ((await toggle.count()) > 0) {
        const before = await toggle.getAttribute("aria-checked");
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-checked", before === "true" ? "false" : "true");
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-checked", before ?? "false");
      }
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `21b-architecture-3-levels-${size}.png`) });

      // On a short screen with every level unfolded, the outline scrolls inside the safe zone
      // while its close and help buttons stay in the corner, visible and clickable.
      await page.setViewportSize({ width: viewport.width, height: 480 });
      await settle(page, 400);
      const folds = panel.locator("[data-testid='layer-path-expand'][aria-expanded='false']");
      while ((await folds.count()) > 0) await folds.first().click();
      const short = await page.evaluate(() => {
        const panelEl = document.querySelector<HTMLElement>("[data-testid='map-layers-popover']")!;
        const p = panelEl.getBoundingClientRect();
        const safeBottom =
          window.innerHeight -
          (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fl-safe-bottom")) || 0);
        panelEl.scrollTop = panelEl.scrollHeight;
        const close = panelEl.querySelector<HTMLElement>(".fl-strata-corner-actions .fl-strata-help-btn:last-child")!;
        const c = close.getBoundingClientRect();
        const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
        return {
          scrolls: panelEl.scrollHeight > panelEl.clientHeight,
          bottom: p.bottom,
          safeBottom,
          closeInside: c.top >= p.top && c.bottom <= p.bottom,
          closeHit: Boolean(hit && close.contains(hit))
        };
      });
      expect(short.scrolls, `${size} short screen: the outline scrolls`).toBe(true);
      expect(short.bottom, `${size} short screen: panel inside the safe zone`).toBeLessThanOrEqual(short.safeBottom + 1);
      expect(short.closeInside && short.closeHit, `${size} short screen, scrolled: close stays visible`).toBe(true);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `21c-navigator-short-screen-${size}.png`) });
      await page.getByRole("button", { name: "Close navigation panel" }).click();
      await expect(panel).toHaveCount(0);
      await page.setViewportSize(viewport);
      await settle(page, 500);
      await page.getByTestId("layers-button").click();
      await settle(page, 400);

      // Clicking the system stratum flies back to the big picture.
      await page.getByTestId("strata-slab-0").click();
      await expect(map).toHaveAttribute("data-focus-layer", "root");
      await settle(page, 700);
      await expectCentered(page, "[data-testid='arch-layer'][data-parent-id='root']", `${size} back to system`);
      await page.getByRole("button", { name: "Close navigation panel" }).click();
      await settle(page, 600);

      // Zooming into a card past the level dives into it; zooming out past the floor goes back up.
      const target = page.locator(`[data-testid='arch-layer'][data-layer-id="${parent.id}"]`);
      const box = (await target.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.keyboard.down("Control");
      for (let i = 0; i < 40; i += 1) {
        await page.mouse.wheel(0, -120);
        await page.waitForTimeout(30);
        if ((await map.getAttribute("data-focus-layer")) === parent.id) break;
      }
      await expect(map).toHaveAttribute("data-focus-layer", parent.id);
      await page.waitForTimeout(500);
      for (let i = 0; i < 40; i += 1) {
        await page.mouse.wheel(0, 120);
        await page.waitForTimeout(30);
        if ((await map.getAttribute("data-focus-layer")) === "root") break;
      }
      await page.keyboard.up("Control");
      await expect(map).toHaveAttribute("data-focus-layer", "root");

      // Double-click dives too; Esc goes back up one layer.
      await settle(page, 600);
      await target.locator(".fl-arch-layer-name").dblclick();
      await expect(map).toHaveAttribute("data-focus-layer", parent.id);
      await page.keyboard.press("Escape");
      await expect(map).toHaveAttribute("data-focus-layer", "root");

      // Down to a leaf: it lists its modules, and a module opens its code.
      await settle(page, 600);
      const pathIds = await diveToModules(page);
      expect(pathIds.length).toBeGreaterThan(0);
      await expectArchInvariants(page, `${size} leaf`);
      await expectInsideSafeArea(
        page,
        `[data-testid='arch-layer'][data-layer-id="${pathIds[pathIds.length - 1]}"]`,
        `${size} leaf`
      );
      await page.getByTestId("arch-module-code").first().click();
      const sheet = page.locator(".fl-code-sheet-panel");
      await expect(sheet).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
      await expect(map).toHaveAttribute("data-focus-layer", pathIds[pathIds.length - 1]!);
      await context.close();
    }
  } finally {
    await selfServer.close();
  }
});

test("Glass layer sheets per architecture layer: toggles with the layer's counts, one sheet per kind over the annotated cards with what/why callouts, scoped again when you dive, peek hides changes", async ({
  browser
}) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ viewport: { width: 1520, height: 920 } });
  await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  const page = await context.newPage();
  type Overlay = { kind: string; key: string; count: number; nodeAnnotations: Record<string, unknown[]> };
  const overlaysOf = async (id: string) =>
    ((await (await page.request.get(`${server!.url}api/layer/${id}`)).json()) as { overlays: Overlay[] })
      .overlays;

  /** Every sheet sits over the cards it annotates and never over a card it does not. */
  const sheetReport = () =>
    page.evaluate(() => {
      const px = (v: string) => Number.parseFloat(v || "0");
      const cards = Array.from(
        document.querySelectorAll<HTMLElement>("[data-testid='arch-layer'][data-open='false']")
      ).map((el) => ({ id: el.dataset.layerId!, x: px(el.style.left), y: px(el.style.top), w: px(el.style.width), h: px(el.style.height) }));
      return Array.from(document.querySelectorAll<HTMLElement>("[data-testid='layer-sheet']")).map((sheet) => {
        const sx = px(sheet.style.left);
        const sy = px(sheet.style.top);
        const sw = px(sheet.style.width);
        const sh = px(sheet.style.height);
        const anchors = Array.from(sheet.querySelectorAll<HTMLElement>("[data-testid='layer-sheet-anchor']")).map(
          (a) => a.dataset.anchorId!
        );
        const covers = cards
          .filter((c) => !anchors.includes(c.id))
          .filter((c) => c.x < sx + sw - 2 && c.x + c.w > sx + 2 && c.y < sy + sh - 2 && c.y + c.h > sy + 2)
          .map((c) => c.id);
        return { key: sheet.dataset.layerKey!, kind: sheet.dataset.layerKind!, anchors, covers };
      });
    });

  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
  const rootOverlays = (await overlaysOf("root")).filter((o) => o.count > 0);
  expect(rootOverlays.some((o) => o.kind === "change"), "the sample branch changes code").toBe(true);

  await page.getByTestId("layers-button").click();
  for (const o of rootOverlays) {
    await expect(page.getByTestId(`layer-toggle-${o.kind}`).locator(".fl-chip-count")).toHaveText(String(o.count));
  }
  const change = page.getByTestId("layer-toggle-change");
  if ((await change.getAttribute("aria-checked")) !== "true") await change.click();
  const sheet = page.locator("[data-testid='layer-sheet'][data-layer-kind='change']");
  await expect(sheet).toHaveCount(1);
  await expect(sheet).toHaveAttribute("data-layer-key", "change:layer:root");
  await page.waitForTimeout(500);
  const rootChange = rootOverlays.find((o) => o.kind === "change")!;
  let report = await sheetReport();
  const rootSheet = report.find((r) => r.kind === "change")!;
  expect(rootSheet.anchors.sort()).toEqual(Object.keys(rootChange.nodeAnnotations).sort());
  expect(rootSheet.covers, "change sheet over unannotated cards").toEqual([]);
  await expect(
    page.locator("[data-testid='layer-sheet-callout'][data-placed='1'], .fl-sheet-callout-badge[data-placed='1']").first()
  ).toBeVisible();
  await expectSheetTextClearOfCards(page, "root change sheet");
  await page.screenshot({ path: path.join(ARTIFACT_DIR, `24-architecture-sheets-root.png`) });

  // The panel holds only structure and toggles; the glass controls sit on the map by the sheet.
  const panel = page.getByTestId("map-layers-popover");
  await expect(panel.locator("input, [role='slider']")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /Compare vs Base|Peeking base|Run \d/ })).toHaveCount(0);
  const chip = page.getByTestId("sheet-controls-change");
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute("data-anchor", "sheet");
  const chipBox = (await chip.boundingBox())!;
  const label = (await page
    .locator("[data-testid='layer-sheet-floaters'][data-layer-key='change:layer:root'] [data-testid='layer-sheet-label']")
    .boundingBox())!;
  const gap = Math.max(label.x - (chipBox.x + chipBox.width), chipBox.x - (label.x + label.width), label.y - (chipBox.y + chipBox.height), chipBox.y - (label.y + label.height));
  expect(gap, "the chip sits next to its sheet's label").toBeLessThanOrEqual(12);
  for (const sel of CHROME_SURFACES) {
    const surface = page.locator(sel).first();
    if ((await surface.count()) === 0 || !(await surface.isVisible())) continue;
    expect(boxesIntersect(chipBox, (await surface.boundingBox())!), `sheet chip over ${sel}`).toBe(false);
  }
  const strength = chip.getByRole("slider", { name: /opacity/i });
  await strength.fill("40");
  await expect(strength).toHaveValue("40");

  // Holding "Compare vs Base" peeks at the base: the change glass lifts away until you let go.
  const peek = page.getByRole("button", { name: /Compare vs Base|Peeking base/ });
  await peek.hover();
  await page.mouse.down();
  await expect(sheet).toHaveCount(0, { timeout: 2000 });
  await page.mouse.move(760, 880);
  await page.mouse.up();
  await expect(sheet).toHaveCount(1);

  // Dive into a changed layer: its own overlays, keyed to it, annotate its sub-layers or modules.
  const target = Object.keys(rootChange.nodeAnnotations)[0]!;
  await page.getByRole("button", { name: "Close navigation panel" }).click();
  await page.locator(`[data-testid='arch-layer'][data-layer-id="${target}"]`).getByTestId("arch-dive-btn").click();
  await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", target);
  await settle(page, 600);
  const innerChange = (await overlaysOf(target)).find((o) => o.kind === "change" && o.count > 0);
  expect(innerChange, "the changed layer has its own change overlay").toBeTruthy();
  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("layer-toggle-change").locator(".fl-chip-count")).toHaveText(String(innerChange!.count));
  await expect(sheet).toHaveAttribute("data-layer-key", `change:layer:${target}`);
  await page.waitForTimeout(500);
  report = await sheetReport();
  const inner = report.find((r) => r.kind === "change")!;
  expect(inner.anchors.sort()).toEqual(Object.keys(innerChange!.nodeAnnotations).sort());
  expect(inner.covers, "dived change sheet over unannotated cards").toEqual([]);
  await expectSheetTextClearOfCards(page, "dived change sheet");
  await page.screenshot({ path: path.join(ARTIFACT_DIR, `25-architecture-sheets-dived.png`) });
  await context.close();
});
test("Context card for a layer: name, purpose, calls in and out, Dive / View code / Ask / Change; Ask and Change pre-scope the composer; clear of chrome and the layer; Esc and a map click close it (1520 and 820)", async ({
  browser
}) => {
  // Two viewports of dives and fits: allow for a busy machine.
  test.setTimeout(180_000);
  for (const viewport of [
    { width: 1520, height: 920 },
    { width: 820, height: 900 }
  ]) {
    const size = `${viewport.width}x${viewport.height}`;
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() =>
      window.localStorage.setItem("molecode.coach.dismissed.v1", "1")
    );
    const page = await context.newPage();
    const snap = await fetchArchSnapshot(page, server!.url);
    const top = snap.architecture!.layers;
    await page.goto(server!.url, { waitUntil: "networkidle" });
    await waitForArchMap(page);

    const expectControlsOnOneLine = async (state: string) =>
      expect(await page.evaluate(collectWrappedControls), `${size} ${state}: wrapped controls`).toEqual([]);
    await expectControlsOnOneLine("ask");

    // Pick the layer with the most calls in and out, so the card has something to say.
    const degree = (l: ArchLayerJson) =>
      l.calls.length + top.filter((o) => o.calls.some((c) => c.toLayerId === l.id)).length;
    const layer = [...top].sort((a, b) => degree(b) - degree(a))[0]!;
    const cardEl = page.locator(`[data-testid='arch-layer'][data-layer-id="${layer.id}"]`);
    await settle(page, 300);
    const planeBeforeCard = await page.evaluate(
      () => document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform
    );
    await cardEl.locator(".fl-arch-layer-purpose").click();

    const card = page.getByTestId("context-card");
    await expect(card).toHaveCount(1);
    await expect(page.getByTestId("context-card-title")).toHaveText(layer.name);
    await expect(card).toContainText(layer.purpose.replace(/\s+/g, " ").split(/(?<=[.!?])\s/)[0]!);
    const out = layer.calls.filter((c) => top.some((t) => t.id === c.toLayerId));
    const inc = top.filter((o) => o.calls.some((c) => c.toLayerId === layer.id));
    await expect(card.getByTestId("context-card-call-out")).toHaveCount(out.length);
    await expect(card.getByTestId("context-card-call-in")).toHaveCount(inc.length);
    if (out.length > 0) await expect(card.getByTestId("context-card-uses").locator("h3")).toHaveText("Uses");
    if (inc.length > 0) await expect(card.getByTestId("context-card-used-by").locator("h3")).toHaveText("Used by");
    for (const action of ["Dive in", "View code", "Ask about this", "Change this"]) {
      await expect(card.getByRole("button", { name: action })).toBeVisible();
    }
    await expect(card.getByRole("button", { name: "Dive in" })).toBeEnabled();
    await expect(card.getByRole("button", { name: "View code" })).toBeEnabled();
    await settle(page, 300);
    // The card reserves a right band; the layer and the layers it calls or is called by
    // are slid into the free area beside it.
    const cardWidth = (await card.boundingBox())!.width;
    const safeRight = () =>
      page.evaluate(() =>
        Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fl-safe-right"))
      );
    expect(await safeRight(), `${size}: the card reserves the right band`).toBe(16 + cardWidth + 12);
    const neighbourIds = [
      ...layer.calls.map((c) => c.toLayerId),
      ...top.filter((o) => o.calls.some((c) => c.toLayerId === layer.id)).map((o) => o.id)
    ].filter((id) => id !== layer.id);
    const focusSelector = [layer.id, ...neighbourIds]
      .map((id) => `[data-testid='arch-layer'][data-parent-id='root'][data-layer-id="${id}"]`)
      .join(", ");
    const focusFits = await page.evaluate((sel) => {
      const rs = getComputedStyle(document.documentElement);
      const v = (n: string) => Number.parseFloat(rs.getPropertyValue(n)) || 0;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const el of Array.from(document.querySelectorAll(sel))) {
        const r = el.getBoundingClientRect();
        minY = Math.min(minY, r.top);
        maxY = Math.max(maxY, r.bottom);
      }
      return { freeHeight: window.innerHeight - v("--fl-safe-top") - v("--fl-safe-bottom"), height: maxY - minY };
    }, focusSelector);
    if (focusFits.height <= focusFits.freeHeight - 2 * 16) {
      await expectInsideSafeArea(page, focusSelector, `${size} layer and its call neighbours`);
    }
    await expectInsideSafeArea(
      page,
      `[data-testid='arch-layer'][data-layer-id="${layer.id}"]`,
      `${size} selected layer`
    );
    await assertContextCardClear(page, (await cardEl.boundingBox())!, `${size} layer card`);
    await expectControlsOnOneLine("card open");
    await assertZeroChromeIntersections(page);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `22-layer-card-${size}.png`) });

    // Ask pre-scopes the composer to the layer, and the answer is about it.
    await card.getByRole("button", { name: "Ask about this" }).click();
    await expect(page.getByRole("tab", { name: "Ask" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("composer-scope-chip")).toHaveAttribute("title", layer.name);
    await expect(page.getByTestId("composer-input")).toBeFocused();
    await page.getByTestId("composer-input").fill("What does this layer depend on?");
    await page.keyboard.press("Enter");
    // The stub answer names the layer by its id in backticks; the panel shows it as written or, when
    // it is also the layer's name on the map, as a link with that name.
    const answerCard = page.locator(".fl-composer-answer-card");
    await expect(answerCard).toHaveAttribute("data-status", "answered");
    const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await expect(answerCard).toContainText(new RegExp(`${escaped(layer.id)}|${escaped(layer.name)}`, "i"));
    await settle(page, 300);
    await assertContextCardClear(page, (await cardEl.boundingBox())!, `${size} with answer`);

    // Change switches to Change mode, pointed at the same layer.
    await card.getByRole("button", { name: "Change this" }).click();
    await expect(page.getByRole("tab", { name: "Change" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("composer-scope-chip")).toHaveAttribute("title", layer.name);
    await page.getByRole("tab", { name: "Ask" }).click();

    // Esc closes the newest surface first: the answer, then the card, which releases its band; the
    // camera flies back to where it was before the card opened.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("composer-answer")).toHaveCount(0);
    await expect(card).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    expect(await safeRight(), `${size}: band released`).toBe(16);
    await settle(page, 600);
    expect(
      await page.evaluate(() => document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform),
      `${size}: closing the card restores the camera`
    ).toBe(planeBeforeCard);
    // Dive in from the card dives into the layer.
    await cardEl.locator(".fl-arch-layer-purpose").click();
    await expect(card).toHaveCount(1);
    await card.getByRole("button", { name: "Dive in" }).click();
    await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", layer.id);
    await expect(card).toHaveCount(0);
    await settle(page, 600);

    // A flow inside the layer opens its own card; a click on the bare map closes it.
    const chip = page.locator(`[data-testid='arch-flow-chip'][data-layer-id="${layer.id}"]`).first();
    if ((await chip.count()) > 0) {
      const flowId = (await chip.getAttribute("data-flow-id"))!;
      const flow = snap.scenarios!.find((s) => s.id === flowId)!;
      await chip.click();
      await expect(page.getByTestId("context-card-title")).toHaveText(sanitizePlainTextLabel(flow.title));
      await settle(page, 300);
      await assertContextCardClear(page, (await chip.boundingBox())!, `${size} flow card`);
    } else {
      await cardEl.locator(".fl-arch-open-head").click();
      await expect(card).toHaveCount(1);
    }
    const bare = await page.evaluate(findBareMapPoint);
    expect(bare, `${size}: a bare map point to click`).not.toBeNull();
    await page.mouse.click(bare!.x, bare!.y);
    await expect(card).toHaveCount(0);
    await context.close();
  }
});

test("Chrome safe zones: one top row, one bottom bar with zoom, zero clipped chrome text, zero overlaps with each other or the default-fit map (1520 and 820)", async ({
  browser
}) => {
  // Two viewports of dives and fits: allow for a busy machine.
  test.setTimeout(180_000);
  const selfServer = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: process.cwd() }
  });
  try {
    for (const viewport of [
      { width: 1520, height: 920 },
      { width: 820, height: 900 }
    ]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const size = `${viewport.width}x${viewport.height}`;
      await page.goto(selfServer.url, { waitUntil: "networkidle" });
      await waitForArchMap(page);
      await expect(page.getByTestId("coach-overlay")).toBeVisible();

      const pill = (await page.getByTestId("layers-button").boundingBox())!;
      const topbar = (await page.getByTestId("chrome-topbar").boundingBox())!;
      const dock = (await page.getByTestId("chrome-composer-dock").boundingBox())!;
      expect(Math.abs(pill.y - topbar.y), `${size} pill/top bar top`).toBeLessThanOrEqual(1);
      expect(Math.abs(pill.height - topbar.height), `${size} pill/top bar height`).toBeLessThanOrEqual(1);
      expect(Math.abs(dock.x - 16), `${size} bottom bar left`).toBeLessThanOrEqual(1);
      expect(
        Math.abs(dock.x + dock.width - (viewport.width - 16)),
        `${size} bottom bar right`
      ).toBeLessThanOrEqual(1);
      const zoom = (await page.getByTestId("chrome-zoom").boundingBox())!;
      expect(zoom.x, `${size} zoom inside bar`).toBeGreaterThanOrEqual(dock.x);
      expect(zoom.x + zoom.width, `${size} zoom inside bar`).toBeLessThanOrEqual(dock.x + dock.width);
      expect(zoom.y, `${size} zoom inside bar`).toBeGreaterThanOrEqual(dock.y);
      expect(zoom.y + zoom.height, `${size} zoom inside bar`).toBeLessThanOrEqual(dock.y + dock.height);

      const states: Array<{ name: string; act: () => Promise<void> }> = [
        { name: "first visit with coach", act: async () => {} },
        { name: "coach dismissed", act: () => page.getByTestId("coach-dismiss-btn").click() },
        { name: "outline open", act: () => page.getByTestId("layers-button").click() },
        {
          name: "outline open with coach",
          act: () => page.getByRole("button", { name: "How this map works" }).click()
        }
      ];
      for (const state of states) {
        await state.act();
        await settle(page, 700);
        const report = await page.evaluate(collectChromeSafeZoneReport, CHROME_SURFACES);
        expect(report.clipped, `${size} ${state.name}: clipped chrome text`).toEqual([]);
        expect(report.overlaps, `${size} ${state.name}: overlaps`).toEqual([]);
        await expectCentered(page, "[data-testid='arch-layer'][data-parent-id='root']", `${size} ${state.name}`);
        if (state.name === "coach dismissed") {
          await expectLegibleCards(page, "root", `${size} default fit`);
        }
        if (state.name.startsWith("outline open")) {
          expect(
            await page.evaluate(collectMultiLineNavigatorRows),
            `${size} ${state.name}: navigator rows wider than one line`
          ).toEqual([]);
          expect(
            await page.evaluate(collectNavigatorLayoutIssues),
            `${size} ${state.name}: navigator layout`
          ).toEqual([]);
        }
      }

      await page.getByRole("tab", { name: "Change" }).click();
      expect(
        (await page.evaluate(collectChromeSafeZoneReport, CHROME_SURFACES)).clipped,
        `${size} change mode: clipped chrome text`
      ).toEqual([]);
      await page.getByRole("tab", { name: "Ask" }).click();

      // Every layer row in the outline flies to that layer and centers it in the visible area.
      const rows = page.locator("[data-testid='layer-path'] > li").nth(1).getByTestId("layer-path-row");
      const ids = await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-layer-id")!));
      for (const id of ids.slice(0, 3)) {
        const row = page.locator(`[data-testid='layer-path-row'][data-layer-id="${id}"]`);
        if (!(await row.isVisible())) {
          // The level you are on folds to your layer once there are layers ahead: open it.
          await page.locator("[data-testid='layer-path'] > li[data-state='here'] [data-testid='layer-path-expand']").click();
        }
        await row.click();
        await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", id);
        await settle(page, 700);
        await expectCentered(page, `[data-testid='arch-layer'][data-layer-id="${id}"]`, `${size} row ${id}`);
        const report = await page.evaluate(collectChromeSafeZoneReport, CHROME_SURFACES);
        expect(report.overlaps, `${size} dived into ${id}: overlaps`).toEqual([]);
        expect(
          await page.evaluate(collectMultiLineNavigatorRows),
          `${size} dived into ${id}: navigator rows`
        ).toEqual([]);
        expect(
          await page.evaluate(collectNavigatorLayoutIssues),
          `${size} dived into ${id}: navigator layout`
        ).toEqual([]);
      }
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `15-safe-zones-${size}.png`) });
      await context.close();
    }
  } finally {
    await selfServer.close();
  }
});

test("MoleCode maps its own codebase cleanly: every top-level layer opens with zero overlaps and zero arrows through cards", async ({
  browser
}) => {
  // Dives into every top-level layer: allow for a busy machine.
  test.setTimeout(180_000);
  const selfServer = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: process.cwd() }
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1520, height: 920 } });
    await context.addInitScript(() =>
      window.localStorage.setItem("molecode.coach.dismissed.v1", "1")
    );
    const page = await context.newPage();
    const snap = await fetchArchSnapshot(page, selfServer.url);
    const top = snap.architecture!.layers;
    expect(top.length).toBeGreaterThanOrEqual(3);
    await page.goto(selfServer.url, { waitUntil: "networkidle" });
    await waitForArchMap(page);
    await expect(layerCards(page)).toHaveCount(top.length);
    expect(await drawnCallPairs(page)).toEqual(expectedCallPairs(top));
    await expectArchInvariants(page, "self L0");
    await expectLegibleCards(page, "root", "self L0");

    // Switch every glass sheet on, so each dive below also checks that no sheet text covers a card.
    await page.getByTestId("layers-button").click();
    for (const toggle of await page.locator("[data-testid^='layer-toggle-']").all()) {
      if ((await toggle.getAttribute("aria-checked")) !== "true") await toggle.click();
    }
    await page.getByRole("button", { name: "Close navigation panel" }).click();
    await settle(page, 600);
    let divedSheetChecks = 0;
    for (const layer of top) {
      await page
        .locator(`[data-testid='arch-layer'][data-layer-id="${layer.id}"]`)
        .getByTestId("arch-dive-btn")
        .click();
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", layer.id);
      await settle(page, 600);
      if (layer.childCount > 0) {
        await expect(layerCards(page, layer.id)).toHaveCount(layer.childCount);
        expect(await drawnCallPairs(page, layer.id)).toEqual(expectedCallPairs(layer.children));
      } else {
        await expect(
          page.locator(`[data-testid='arch-module'][data-layer-id="${layer.id}"]`)
        ).toHaveCount(layer.modules.length);
      }
      await expectArchInvariants(page, `self ${layer.name}`);
      await expectInsideSafeArea(page, `[data-testid='arch-layer'][data-layer-id="${layer.id}"]`, `self ${layer.name}`);
      await page.waitForTimeout(300);
      await expectDivedFocus(
        page,
        layer.id,
        top.filter((l) => l.id !== layer.id).map((l) => l.id),
        `self ${layer.name}`
      );
      if ((await page.getByTestId("layer-sheet").count()) > 0) {
        await page.waitForTimeout(400);
        await expectSheetTextClearOfCards(page, `self ${layer.name} sheets`);
        divedSheetChecks += 1;
      }
      if (layer.childCount > 0) {
        await expectLegibleCards(page, layer.id, `self ${layer.name}`);
        for (const pair of expectedCallPairs(layer.children)) {
          const [from, to] = pair.split("->") as [string, string];
          await expectCallLabelClear(page, from, to, `self ${layer.name} ${pair}`);
        }
        await page.mouse.move(4, 460);
      }
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `23-self-${layer.id}.png`) });
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", "root");
      await settle(page, 500);
    }
    // MoleCode's own code always has improvement hotspots, so at least one dived level was checked.
    expect(divedSheetChecks, "dived levels with glass sheets checked").toBeGreaterThan(0);
    await context.close();
  } finally {
    await selfServer.close();
  }
});

test("Performance CI Gate: 200-endpoint repository pans, zooms and dives through layers with ZERO Long Tasks > 50ms", async ({
  page
}) => {
  const largeDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-200flows-"));
  await runCmd("git", ["init", "-b", "main"], largeDir);
  await runCmd("git", ["config", "user.name", "Perf Bot"], largeDir);
  await runCmd("git", ["config", "user.email", "perf@molecode.dev"], largeDir);
  fs.mkdirSync(path.join(largeDir, "src", "controllers"), { recursive: true });
  fs.mkdirSync(path.join(largeDir, "src", "services"), { recursive: true });
  fs.writeFileSync(
    path.join(largeDir, "src", "services", "SharedLedger.ts"),
    `export class SharedLedger { public record(id: string) { return id; } }\n`
  );
  for (let i = 1; i <= 200; i += 1) {
    fs.writeFileSync(
      path.join(largeDir, "src", "controllers", `Endpoint${i}Controller.ts`),
      `import { SharedLedger } from "../services/SharedLedger.js";
export class Endpoint${i}Controller {
  constructor(private readonly ledger: SharedLedger) {}
  public handleRoute${i}(id: string) {
    const pathname = "/api/v1/item${i}";
    if (pathname.startsWith("/api/")) return this.ledger.record(id);
    return null;
  }
}
`
    );
  }
  await runCmd("git", ["add", "-A"], largeDir);
  await runCmd("git", ["commit", "-m", "200-flow synthetic repo"], largeDir);

  const perfServer = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: largeDir }
  });

  try {
    await page.setViewportSize({ width: 1520, height: 920 });
    await page.goto(perfServer.url, { waitUntil: "networkidle" });
    await waitForArchMap(page);

    // Every long task is tagged with the interaction it happened in, so a failure names its cause.
    await page.evaluate(() => {
      const w = window as unknown as { __longTasks: string[]; __phase: string };
      w.__longTasks = [];
      w.__phase = "armed";
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) w.__longTasks.push(`${w.__phase}: ${Math.round(entry.duration)}ms`);
        }
      }).observe({ entryTypes: ["longtask"] });
    });
    const phase = (name: string) =>
      page.evaluate((n) => {
        (window as unknown as { __phase: string }).__phase = n;
      }, name);

    await phase("pan");
    await page.mouse.move(760, 460);
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.wheel(90, 80);
      await page.waitForTimeout(25);
    }
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.wheel(-85, -75);
      await page.waitForTimeout(25);
    }
    await phase("zoom");
    await page.keyboard.down("Control");
    for (let i = 0; i < 3; i += 1) {
      await page.mouse.wheel(0, -95);
      await page.waitForTimeout(25);
    }
    for (let i = 0; i < 3; i += 1) {
      await page.mouse.wheel(0, 95);
      await page.waitForTimeout(25);
    }
    await page.keyboard.up("Control");
    await settle(page, 400);

    // Dive down to the modules and back up.
    await phase("dive");
    const pathIds = await diveToModules(page);
    expect(pathIds.length).toBeGreaterThan(0);
    await phase("back up");
    for (let i = 0; i < pathIds.length; i += 1) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
    }
    await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", "root");
    await page.waitForTimeout(400);

    const longTasksOver50ms = await page.evaluate(
      () => (window as unknown as { __longTasks: string[] }).__longTasks
    );
    expect(longTasksOver50ms).toEqual([]);
  } finally {
    await perfServer.close();
    try {
      fs.rmSync(largeDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup race
    }
  }
});
