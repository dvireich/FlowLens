import { expect, test } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCmd } from "../../src/core/git-utils.js";
import {
  startFlowLensServer,
  type RunningFlowLensServer
} from "../../src/server/http-server.js";
import { sanitizePlainTextLabel } from "../../src/ui/layout.js";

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

async function assertZeroNodeOverlaps(page: import("@playwright/test").Page) {
  const regions = page.locator("[data-flow-region-id]");
  const count = await regions.count();
  const boxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const el = regions.nth(i);
    const id = (await el.getAttribute("data-flow-region-id")) ?? String(i);
    const b = await el.boundingBox();
    if (b) {
      boxes.push({ id, ...b });
    }
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const ox = a.x < b.x + b.width - 2 && a.x + a.width - 2 > b.x;
      const oy = a.y < b.y + b.height - 2 && a.y + a.height - 2 > b.y;
      expect(ox && oy).toBe(false);
    }
  }
}

async function assertZeroEdgeNodeIntersections(
  page: import("@playwright/test").Page
) {
  const violations = await page.evaluate(() => {
    const plane = document.querySelector(".fl-world-plane");
    if (!plane) return [];
    const regionEls = Array.from(
      plane.querySelectorAll<HTMLElement>("[data-flow-region-id]")
    );
    const regionBoxes = regionEls.map((el) => ({
      id: el.getAttribute("data-flow-region-id") ?? "",
      x: parseFloat(el.style.left || "0"),
      y: parseFloat(el.style.top || "0"),
      w: el.offsetWidth,
      h: el.offsetHeight
    }));

    const paths = Array.from(
      plane.querySelectorAll<SVGPathElement>(
        "path.fl-routed-edge-path.is-journey"
      )
    );
    const bad: string[] = [];

    for (const p of paths) {
      const srcId = p.getAttribute("data-edge-source") ?? "";
      const dstId = p.getAttribute("data-edge-target") ?? "";
      const d = p.getAttribute("d") ?? "";
      const coords = Array.from(
        d.matchAll(/[MLQ]\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)
      ).map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));

      for (let i = 0; i < coords.length - 1; i += 1) {
        const p1 = coords[i]!;
        const p2 = coords[i + 1]!;
        const minX = Math.min(p1.x, p2.x);
        const maxX = Math.max(p1.x, p2.x);
        const minY = Math.min(p1.y, p2.y);
        const maxY = Math.max(p1.y, p2.y);

        for (const box of regionBoxes) {
          if (box.id === srcId || box.id === dstId) continue;
          const hit =
            maxX > box.x + 2 &&
            minX < box.x + box.w - 2 &&
            maxY > box.y + 2 &&
            minY < box.y + box.h - 2;
          if (hit) {
            bad.push(`${srcId}->${dstId} crossed ${box.id}`);
          }
        }
      }
    }
    return bad;
  });

  expect(violations).toEqual([]);
}

/** Every floating chrome surface; zoom lives inside the composer dock, so it is covered by the dock. */
const CHROME_SURFACES = [
  "[data-testid='chrome-topbar']",
  "[data-testid='layers-button']",
  "[data-testid='map-layers-popover']",
  "[data-testid='coach-overlay']",
  "[data-testid='chrome-composer-dock']"
];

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

/** After a dive: every shown neighbour pill sits in free space, clear of map nodes and chrome. */
async function assertNeighbourPillsInFreeSpace(
  page: import("@playwright/test").Page
) {
  const report = await page.evaluate((chromeSelectors) => {
    const pills = Array.from(
      document.querySelectorAll<HTMLElement>("[data-testid='peripheral-neighbor']")
    ).filter((el) => getComputedStyle(el).visibility !== "hidden");
    const nodes = Array.from(
      document.querySelectorAll(
        "[data-flow-region-id], [data-expanded-container-id], .fl-step-card, .fl-world-system-banner"
      )
    ).map((el) => ({
      name: el.getAttribute("data-flow-region-id") ?? el.className.toString().split(" ")[0],
      r: el.getBoundingClientRect()
    }));
    const chrome = chromeSelectors.flatMap((sel) =>
      Array.from(document.querySelectorAll(sel)).map((el) => ({
        name: sel,
        r: el.getBoundingClientRect()
      }))
    );
    const hit = (a: DOMRect, b: DOMRect) =>
      a.width > 0 &&
      a.height > 0 &&
      b.width > 0 &&
      b.height > 0 &&
      a.left < b.right - 1 &&
      a.right - 1 > b.left &&
      a.top < b.bottom - 1 &&
      a.bottom - 1 > b.top;
    const overlaps: string[] = [];
    pills.forEach((pill, i) => {
      const r = pill.getBoundingClientRect();
      for (const o of [...nodes, ...chrome]) {
        if (hit(r, o.r)) overlaps.push(`${pill.textContent} x ${o.name}`);
      }
      pills.slice(i + 1).forEach((other) => {
        if (hit(r, other.getBoundingClientRect())) overlaps.push("pill x pill");
      });
    });
    return { shown: pills.length, overlaps };
  }, [...CHROME_SURFACES, "[data-testid='chrome-place-card']", "[data-testid='strata-navigator']"]);
  expect(report.overlaps).toEqual([]);
  return report.shown;
}

/** The system banner shows at most 2 lines and never cuts its text mid-word. */
async function assertSystemBannerNotClipped(
  page: import("@playwright/test").Page,
  baseUrl: string = server!.url
) {
  const report = await page.evaluate(() => {
    const p = document.querySelector<HTMLElement>("[data-testid='system-banner-narrative']");
    if (!p) return null;
    const lineHeight = Number.parseFloat(getComputedStyle(p).lineHeight);
    const banner = p.closest(".fl-world-system-banner")!.getBoundingClientRect();
    const overlapsCard = Array.from(document.querySelectorAll("[data-flow-region-id]")).some(
      (el) => {
        const r = el.getBoundingClientRect();
        return (
          banner.left < r.right && banner.right > r.left && banner.top < r.bottom && banner.bottom > r.top
        );
      }
    );
    return {
      overlapsCard,
      text: (p.textContent ?? "").trim(),
      scrollWidth: p.scrollWidth,
      clientWidth: p.clientWidth,
      scrollHeight: p.scrollHeight,
      clientHeight: p.clientHeight,
      lines: Math.round(p.clientHeight / lineHeight)
    };
  });
  expect(report).not.toBeNull();
  expect(report!.overlapsCard).toBe(false);
  const snap = (await (
    await page.request.get(`${baseUrl}api/snapshot`)
  ).json()) as { mainFlow?: { narrative?: string } };
  const narrative = (snap.mainFlow?.narrative ?? "").replace(/\s+/g, " ").trim();
  expect(report!.scrollWidth).toBeLessThanOrEqual(report!.clientWidth + 1);
  expect(report!.scrollHeight).toBeLessThanOrEqual(report!.clientHeight + 1);
  expect(report!.lines).toBeLessThanOrEqual(2);
  const shown = report!.text.replace(/\s+/g, " ");
  const prefix = shown.replace(/\u2026$/, "").trimEnd();
  expect(narrative.startsWith(prefix)).toBe(true);
  // Either the whole narrative, or a prefix that ends exactly at a word boundary.
  const nextChar = narrative.charAt(prefix.length);
  expect(nextChar === "" || /\s/.test(nextChar)).toBe(true);
}

test("FlowLens Google-Maps Spatial UX: Full-Bleed Map (>=85%), Glass Safe Zones, Per-Level Overlays, 3D Glass Staircase, Coach Guide, Rubber-Band Pan, Scrubbable Auto-Dive & Video", async ({
  browser
}) => {
  const context = await browser.newContext({
    viewport: { width: 1520, height: 920 },
    recordVideo: {
      dir: ARTIFACT_DIR,
      size: { width: 1520, height: 920 }
    }
  });
  const page = await context.newPage();

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto(server!.url, { waitUntil: "networkidle" });
  await expect(page.locator(".fl-brand-name")).toHaveText("FlowLens");
  await page.waitForTimeout(450);

  // 1. Verify First-Visit 3-Step Glass Coach Card appears once & never reappears after dismissal!
  await expect(page.getByTestId("coach-overlay")).toBeVisible();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "00-desktop-first-visit-coach.png")
  });
  await page.getByTestId("coach-dismiss-btn").click();
  await expect(page.getByTestId("coach-overlay")).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(350);
  await expect(page.getByTestId("coach-overlay")).toHaveCount(0);

  // 2. Verify No Permanent Sidebar, No Redundant Drawers, Zero <kbd>, Map Width >= 85%, and 3D Glass Staircase ("Where you are", zero "Layers" word!)
  await expect(page.locator(".fl-left-sidebar")).toHaveCount(0);
  await expect(page.locator(".fl-improvements-drawer")).toHaveCount(0);
  await expect(page.locator(".fl-queue-drawer")).toHaveCount(0);
  // 2. Verify No Permanent Sidebar, No Chip Row Under Top Bar, No Overflowing Chrome, and Top-Left Collapsed Isometric Stairs!
  await expect(page.locator(".fl-left-sidebar")).toHaveCount(0);
  await expect(page.locator(".fl-improvements-drawer")).toHaveCount(0);
  await expect(page.locator(".fl-queue-drawer")).toHaveCount(0);
  await expect(page.getByTestId("map-quick-filters")).toHaveCount(0);
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator("kbd")).toHaveCount(0);
  await expect(page.getByTestId("chrome-composer-dock")).toBeVisible();
  await expect(page.getByTestId("chrome-zoom")).toBeVisible();

  // Zoom sits inside the bottom bar, within the dock's bounds
  const dockBox = await page.getByTestId("chrome-composer-dock").boundingBox();
  const zoomBox = await page.getByTestId("chrome-zoom").boundingBox();
  expect(zoomBox!.y).toBeGreaterThanOrEqual(dockBox!.y);
  expect(zoomBox!.y + zoomBox!.height).toBeLessThanOrEqual(dockBox!.y + dockBox!.height);
  expect(zoomBox!.x + zoomBox!.width).toBeLessThanOrEqual(dockBox!.x + dockBox!.width);

  // Collapsed by default at top-left, zero intersection with default-fit map nodes!
  await expect(page.getByTestId("map-layers-popover")).toHaveCount(0);
  const collapsedNavBox = await page
    .getByTestId("strata-navigator")
    .boundingBox();
  expect(collapsedNavBox!.x).toBeLessThanOrEqual(40);
  expect(collapsedNavBox!.y).toBeLessThanOrEqual(110);

  // Click to open "Where you are" -> a plain outline of the system's layers: System > Flow > Step > Code
  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("map-layers-popover")).toBeVisible();

  const strataText = await page.getByTestId("strata-navigator").textContent();
  expect(strataText).toContain("Where you are");
  for (const caption of ["System", "Flow", "Step", "Code"]) {
    await expect(
      page.getByTestId("map-layers-popover").locator(".fl-strata-role", { hasText: caption })
    ).toHaveCount(1);
  }
  expect(strataText?.toLowerCase()).not.toContain("layers");
  await expect(page.getByTestId("outline-flow-row").first()).toBeVisible();

  const mapBox = await page.getByTestId("world-map").boundingBox();
  expect(mapBox!.width).toBeGreaterThanOrEqual(1520 * 0.85);
  expect(mapBox!.width).toBe(1520);

  const fixtureSnap = (await (
    await page.request.get(`${server!.url}api/snapshot`)
  ).json()) as {
    scenarios: Array<{
      id: string;
      diffStatus: string;
      changedStepsCount: number;
    }>;
    improvements: Array<{ id: string }>;
  };
  await expect(page.locator("[data-flow-region-id]")).toHaveCount(
    fixtureSnap.scenarios.length
  );

  await assertZeroNodeOverlaps(page);
  await assertZeroEdgeNodeIntersections(page);
  await assertZeroChromeIntersections(page);
  await assertSystemBannerNotClipped(page);

  // Verify inline overlay counts inside Step 0!
  await expect(page.getByTestId("layer-toggle-improvements")).toContainText(
    String(fixtureSnap.improvements.length)
  );
  await page.getByLabel("Close navigation panel").click();
  await page.mouse.move(760, 460);
  await page.waitForTimeout(160);
  await expect(page.getByTestId("map-layers-popover")).toHaveCount(0);

  // Screenshot 1: Calm Luxury Glass Overview (Collapsed Mini Isometric Stairs + Clean Map!)
  await expect(page.getByTestId("change-layer-callout")).toHaveCount(0);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "01-desktop-overview.png")
  });

  // 3. Verify Inline Overlay Toggles Inside "Where you are" Toggle ON/OFF Without Moving Base Coordinates (0.0px shift!)
  const basePositionsBefore = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-flow-region-id]")).map(
      (el) => ({
        id: el.getAttribute("data-flow-region-id"),
        left: el.style.left,
        top: el.style.top
      })
    )
  );

  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("map-layers-popover")).toBeVisible();

  await page.getByTestId("layer-toggle-change").click();
  await page.waitForTimeout(240);
  await expect(
    page.locator("[data-testid='scoped-layer-sheet'][data-layer-depth='0']").first()
  ).toBeAttached();
  await expect(page.getByTestId("change-layer-callout").first()).toBeVisible();

  const basePositionsWithChangeOn = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-flow-region-id]")).map(
      (el) => ({
        id: el.getAttribute("data-flow-region-id"),
        left: el.style.left,
        top: el.style.top
      })
    )
  );
  expect(basePositionsWithChangeOn).toEqual(basePositionsBefore);
  await assertZeroNodeOverlaps(page);
  await assertZeroChromeIntersections(page);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "02-desktop-change-layer-sheet.png")
  });

  // Turn OFF Changes -> returns identically to Base Map!
  await page.getByTestId("layer-toggle-change").click();
  await page.waitForTimeout(200);
  await expect(page.getByTestId("change-layer-callout")).toHaveCount(0);
  const basePositionsAllOff = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-flow-region-id]")).map(
      (el) => ({
        id: el.getAttribute("data-flow-region-id"),
        left: el.style.left,
        top: el.style.top
      })
    )
  );
  expect(basePositionsAllOff).toEqual(basePositionsBefore);

  // Turn ON Changes, Improvements, Journey Links & Dead Code layers!
  await page.getByTestId("layer-toggle-change").click();
  await page.getByTestId("layer-toggle-improvements").click();
  await page.getByTestId("layer-toggle-journeys").click();
  await page.getByTestId("layer-toggle-coverage").click();
  await page.waitForTimeout(260);

  await expect(page.getByTestId("change-layer-callout").first()).toBeVisible();
  await expect(page.getByTestId("map-improvement-marker").first()).toBeVisible();
  await expect(page.locator("[data-unreached-group='true']")).toBeVisible();
  await expect(page.getByTestId("map-edge").first()).toBeVisible();
  await assertZeroEdgeNodeIntersections(page);

  await page.getByLabel("Close navigation panel").click();
  await page.mouse.move(760, 460);

  // 4. Select a Flow -> Contextual Card Opens with ZERO Chrome Overlap + Queue a Planned Change scoped to it
  await page.locator(".fl-scenario-card").first().click();
  await page.waitForTimeout(250);
  await expect(page.getByTestId("context-card")).toBeVisible();
  await expect(page.getByTestId("chrome-composer-dock")).toBeVisible();
  await assertZeroChromeIntersections(page);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "03-desktop-selected-place-card.png")
  });

  await page.getByRole("button", { name: "Change this" }).click();
  await expect(page.getByTestId("composer-scope-chip")).toBeVisible();
  await page
    .getByRole("group", { name: "What the agent does with it" })
    .getByRole("button", { name: "Queue" })
    .click();
  await page
    .getByTestId("composer-input")
    .fill("Add idempotency key validation before ledger write");
  await page.getByTestId("composer-input").press("Enter");
  await page.waitForTimeout(300);
  await expect(page.getByTestId("planned-layer-sheet").first()).toBeVisible();
  await expect(
    page.getByTestId("planned-layer-sheet").first()
  ).toContainText("idempotency key");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("context-card")).toHaveCount(0);

  // 5. "Start here" Row Inside "Where you are" Dives Into Journey Root + Pre-Blurred Outer World + Scoped L1 Overlays!
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "0"
  );
  await page.getByTestId("layers-button").click();
  await page.getByTestId("outline-flow-row").first().click();
  await expect(page.getByTestId("outline-steps")).toBeVisible();
  await expect(page.getByTestId("flow-step-row").first()).toBeVisible();
  await page.getByLabel("Close navigation panel").click();
  await page.mouse.move(760, 460);
  await page.waitForTimeout(520);

  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "1"
  );
  await expect(page.getByTestId("inside-container-banner")).toBeVisible();
  await expect(page.getByTestId("outer-world-backdrop")).toBeAttached();
  await expect(page.getByTestId("peripheral-neighbor").first()).toBeVisible();
  await expect(page.locator(".fl-step-card").first()).toBeVisible();
  await assertZeroNodeOverlaps(page);
  await assertZeroEdgeNodeIntersections(page);
  await assertNeighbourPillsInFreeSpace(page);

  // CheckoutPage is unchanged -> verify ZERO L1 change sheet on CheckoutPage, while diving into changed flow loads ITS L1 change sheet!
  const unchangedFlow = fixtureSnap.scenarios.find(
    (s) => s.diffStatus === "unchanged" && s.changedStepsCount === 0
  );
  const changedFlow = fixtureSnap.scenarios.find(
    (s) => s.diffStatus !== "unchanged" || s.changedStepsCount > 0
  );
  if (unchangedFlow) {
    await expect(
      page.locator(
        `[data-testid='scoped-layer-sheet'][data-layer-kind='change'][data-layer-depth='1'][data-layer-scope='${unchangedFlow.id}']`
      )
    ).toHaveCount(0);
  }

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "04-desktop-dived-container-strata.png")
  });

  // Also dive into the changed flow to verify its L1 scoped change sheet loads on demand!
  if (changedFlow) {
    await page.getByTestId("layers-button").click();
    await page.getByTestId("strata-slab-0").click();
    await page.getByLabel("Close navigation panel").click();
    await page.mouse.move(760, 460);
    await page.waitForTimeout(420);
    await page
      .locator(`[data-flow-region-id='${changedFlow.id}'] .fl-dive-mini-btn`)
      .click();
    await page.waitForTimeout(520);
    await expect(
      page.locator(
        `[data-testid='scoped-layer-sheet'][data-layer-kind='change'][data-layer-depth='1'][data-layer-scope='${changedFlow.id}']`
      )
    ).toBeAttached();
  }

  // Expand Step Design (L2) -> Staircase advances to depth 2
  await page.locator(".fl-step-btn.is-rules").first().click();
  await page.waitForTimeout(380);
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "2"
  );

  // Open Code (L3) -> Staircase advances to depth 3 + Syntax Highlighted CodeSheet
  await page.locator(".fl-step-btn.is-code").first().click();
  await page.waitForTimeout(260);
  await expect(page.locator(".fl-code-sheet-panel")).toBeVisible();
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "3"
  );
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "05-desktop-codesheet-dark.png")
  });

  // Click Step 0 ("The whole system") on Top-Left 3D Glass Staircase -> Returns directly to L0 System Map!
  await page.getByTestId("layers-button").click();
  await page.getByTestId("strata-slab-0").click();
  await page.getByLabel("Close navigation panel").click();
  await page.mouse.move(760, 460);
  await page.waitForTimeout(520);
  await expect(page.locator(".fl-code-sheet-panel")).toHaveCount(0);
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "0"
  );

  // 6. Rubber-Band Pan Clamping + Re-Based Per-Level Auto-Dive & Deliberate Rubber-Band Exit!
  await page.mouse.move(760, 460);
  for (let n = 0; n < 50; n += 1) {
    await page.mouse.wheel(0, 120);
  }
  await page.waitForTimeout(420);
  const visibleAfter50Notches = await page.evaluate(() => {
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>("[data-flow-region-id]")
    );
    return cards.some((el) => {
      const r = el.getBoundingClientRect();
      return r.right > 40 && r.left < 1480 && r.bottom > 40 && r.top < 880;
    });
  });
  expect(visibleAfter50Notches).toBe(true);

  // Reset fit, then Ctrl+wheel zoom IN over first flow card past resistance -> enters L1 AND re-bases camera to readable fit!
  await page.getByLabel("Fit entire map").click();
  await page.waitForTimeout(450);
  const firstCardBox = await page
    .locator("[data-flow-region-id]")
    .first()
    .boundingBox();
  await page.mouse.move(
    firstCardBox!.x + firstCardBox!.width / 2,
    firstCardBox!.y + firstCardBox!.height / 2
  );
  await page.keyboard.down("Control");
  for (let z = 0; z < 8; z += 1) {
    await page.mouse.wheel(0, -150);
    await page.waitForTimeout(25);
  }
  await page.keyboard.up("Control");
  await page.waitForTimeout(580);
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "1"
  );

  // Verify after auto-dive the camera RE-BASED so inner step text is >= 12px and container fits viewport!
  const divedLegibility = await page.evaluate(() => {
    const vp = document.querySelector<HTMLElement>(".fl-world-viewport");
    const stepTitle = document.querySelector<HTMLElement>(
      ".fl-step-card .fl-step-title"
    );
    const z = Number.parseFloat(vp?.dataset.camZoom || "1");
    const stepTitlePx = stepTitle
      ? Number.parseFloat(window.getComputedStyle(stepTitle).fontSize) * z
      : 0;
    const shell = document.querySelector<HTMLElement>(
      "[data-expanded-container-id]"
    );
    const r = shell?.getBoundingClientRect();
    return {
      z,
      stepTitlePx,
      fitsScreen: Boolean(
        r && r.left >= 0 && r.right <= 1520 && r.top >= 40 && r.bottom <= 900
      )
    };
  });
  expect(divedLegibility.stepTitlePx).toBeGreaterThanOrEqual(12);
  expect(divedLegibility.fitsScreen).toBe(true);

  // Moderate zoom-out inside L1 (`1` notch) MUST NOT exit L1!
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 120);
  await page.keyboard.up("Control");
  await page.waitForTimeout(260);
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "1"
  );

  // Deliberate continued zoom-out past floor resistance exits smoothly back to L0!
  await page.keyboard.down("Control");
  for (let z = 0; z < 10; z += 1) {
    await page.mouse.wheel(0, 150);
    await page.waitForTimeout(55);
  }
  await page.keyboard.up("Control");
  await page.waitForTimeout(550);
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "0"
  );

  // 7. Settings Suite + Copilot 820x900 Safe-Zone & Overflow Check (`scrollWidth <= clientWidth`!)
  await page.getByLabel("Open Settings").click();
  await expect(page.locator(".fl-lux-settings")).toBeVisible();
  await expect(page.locator(".fl-prov-card")).toHaveCount(8);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "08-desktop-settings-luxury.png")
  });
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 820, height: 900 });
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await page.waitForTimeout(450);
  const narrowMapBox = await page.getByTestId("world-map").boundingBox();
  expect(narrowMapBox!.width).toBeGreaterThanOrEqual(820 * 0.85);
  await page.locator(".fl-scenario-card").first().click();
  await page.getByTestId("layers-button").click();
  await page.waitForTimeout(220);
  await assertZeroChromeIntersections(page);

  const chromeOverflowViolations = await page.evaluate(() => {
    const sels = [
      "[data-testid='chrome-topbar']",
      "[data-testid='chrome-composer-dock'] .fl-composer-bar",
      "[data-testid='strata-navigator'] .fl-strata-mini-pill"
    ];
    const bad: string[] = [];
    for (const s of sels) {
      const el = document.querySelector<HTMLElement>(s);
      if (el && el.scrollWidth > el.clientWidth + 2) {
        bad.push(`${s}: ${el.scrollWidth} > ${el.clientWidth}`);
      }
    }
    return bad;
  });
  expect(chromeOverflowViolations).toEqual([]);

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "09-copilot-820-overview.png")
  });

  // Narrow dive: neighbour pills only in free space (or hidden when there is none).
  if (await page.getByLabel("Close navigation panel").isVisible()) {
    await page.getByLabel("Close navigation panel").click();
  }
  await page.keyboard.press("Escape");
  await page.locator(".fl-dive-mini-btn").first().click();
  await page.waitForTimeout(620);
  await assertNeighbourPillsInFreeSpace(page);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);

  const video = page.video();
  await context.close();
  if (video) {
    const savedVideoPath = path.join(
      ARTIFACT_DIR,
      "flowlens-transitions-demo.webm"
    );
    await video.saveAs(savedVideoPath);
    expect(fs.existsSync(savedVideoPath)).toBe(true);
  }
});

test("Glass layer sheets: one sheet per level and scope, floating over its extent, base map untouched", async ({
  browser
}) => {
  const context = await browser.newContext({ viewport: { width: 1520, height: 920 } });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto(server!.url, { waitUntil: "networkidle" });
  if ((await page.getByTestId("coach-dismiss-btn").count()) > 0) {
    await page.getByTestId("coach-dismiss-btn").click();
  }
  await page.waitForTimeout(300);

  const snap = (await (await page.request.get(`${server!.url}api/snapshot`)).json()) as {
    scenarios: Array<{ id: string; diffStatus: string; changedStepsCount: number; parentFlowId?: string }>;
  };
  const flowIds = new Set(snap.scenarios.map((s) => s.id));
  const changedFlow = snap.scenarios.find(
    (s) => !s.parentFlowId && (s.diffStatus !== "unchanged" || s.changedStepsCount > 0)
  )!;
  const unchangedFlow = snap.scenarios.find(
    (s) => !s.parentFlowId && s.diffStatus === "unchanged" && s.changedStepsCount === 0
  )!;
  expect(changedFlow).toBeTruthy();
  expect(unchangedFlow).toBeTruthy();

  const sheets = page.getByTestId("layer-sheet");
  const leavingSheets = page.getByTestId("layer-sheet-leaving");
  const basePositions = () =>
    page.evaluate(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>("[data-flow-region-id], [data-step-card-id]")
      ).map((el) => ({
        id: el.getAttribute("data-flow-region-id") ?? el.getAttribute("data-step-card-id"),
        left: el.style.left,
        top: el.style.top,
        x: el.offsetLeft,
        y: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight
      }))
    );
  const openNavigator = async () => {
    await page.getByTestId("layers-button").click();
    await expect(page.getByTestId("map-layers-popover")).toBeVisible();
  };
  const closeNavigator = async () => {
    await page.getByLabel("Close navigation panel").click();
    await page.mouse.move(760, 460);
    await page.waitForTimeout(200);
  };
  const backToSystem = async () => {
    await openNavigator();
    await page.getByTestId("strata-slab-0").click();
    await closeNavigator();
    await page.waitForTimeout(450);
  };

  // All layers off: no sheets at all (earlier tests may have left a default-on planned layer).
  await openNavigator();
  for (const kind of ["change", "planned", "improvements", "coverage"]) {
    const toggle = page.getByTestId(`layer-toggle-${kind}`);
    if ((await toggle.count()) > 0 && (await toggle.getAttribute("aria-checked")) === "true") {
      await toggle.click();
    }
  }
  await closeNavigator();
  await expect(sheets).toHaveCount(0);
  await expect(leavingSheets).toHaveCount(0);
  const positionsAllOff = await basePositions();

  // Changes at L0: one cyan sheet whose anchors are flows only.
  await openNavigator();
  await page.getByTestId("layer-toggle-change").click();
  await expect(sheets).toHaveCount(1);
  await expect(sheets.first()).toHaveAttribute("data-layer-kind", "change");
  await expect(sheets.first()).toHaveAttribute("data-layer-level", "0");
  await expect(sheets.first()).toHaveAttribute("data-layer-scope", "system");
  const l0AnchorIds = await sheets
    .first()
    .getByTestId("layer-sheet-anchor")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-anchor-id")));
  expect(l0AnchorIds.length).toBeGreaterThan(0);
  expect(l0AnchorIds.every((id) => id !== null && flowIds.has(id))).toBe(true);
  expect(l0AnchorIds).toContain(changedFlow.id);
  expect(l0AnchorIds).not.toContain(unchangedFlow.id);
  await expect(page.locator("[data-testid='world-map'] .fl-world-plane")).toHaveAttribute(
    "data-layer-change-sheet",
    "0"
  );
  await closeNavigator();
  await page.waitForTimeout(400);
  const placedWithSheet = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-flow-region-id]")).map(
      (el) => `${el.getAttribute("data-flow-region-id")}@${el.style.left},${el.style.top}`
    )
  );
  expect(placedWithSheet).toEqual(
    positionsAllOff
      .filter((p) => p.id && flowIds.has(p.id))
      .map((p) => `${p.id}@${p.left},${p.top}`)
  );
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "10-glass-layer-sheet-l0.png") });

  // Peek at the base: hold "Compare vs Base" and the change sheet lifts away; release and it lands again.
  await openNavigator();
  await page.locator(".fl-peek-base-btn").dispatchEvent("mousedown");
  await expect(sheets).toHaveCount(0);
  await page.locator(".fl-peek-base-btn").dispatchEvent("mouseup");
  await expect(sheets).toHaveCount(1);

  // Several active layers stack at slightly different heights.
  await page.getByTestId("layer-toggle-improvements").click();
  await expect(sheets).toHaveCount(2);
  await expect(sheets.nth(1)).toHaveAttribute("data-layer-kind", "improvements");
  await closeNavigator();
  await page.waitForTimeout(700);

  // With two layers down, callouts, badges and labels sit only in free space: zero intersections
  // with each other, any card, the system banner or the chrome; and no sheet covers the banner.
  const layout = await page.evaluate(() => {
    type R = { name: string; left: number; top: number; right: number; bottom: number };
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).visibility === "visible" && r.width > 0 && r.height > 0;
    };
    const boxes = (selector: string, name: (el: Element) => string): R[] =>
      Array.from(document.querySelectorAll(selector))
        .filter(shown)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { name: name(el), left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
    const overlap = (a: R, b: R) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const floaters = boxes(
      "[data-testid='layer-sheet-callout'], [data-testid='layer-sheet-callout-badge'], [data-testid='layer-sheet-label']",
      (el) =>
        `${el.getAttribute("data-testid")}:${
          el.getAttribute("data-anchor-id") ?? el.closest("[data-layer-key]")?.getAttribute("data-layer-key")
        }`
    );
    const solids = boxes(
      "[data-flow-region-id]:not([data-expanded-container-id]), [data-step-card-id], [data-testid='system-banner'], [data-testid^='chrome-'], [data-testid='strata-navigator']",
      (el) =>
        el.getAttribute("data-flow-region-id") ??
        el.getAttribute("data-step-card-id") ??
        el.getAttribute("data-testid") ??
        "solid"
    );
    const banner = boxes("[data-testid='system-banner']", () => "system-banner");
    const glass = boxes("[data-testid='layer-sheet']", (el) => `sheet:${el.getAttribute("data-layer-key")}`);
    const hits: string[] = [];
    floaters.forEach((f, i) => {
      floaters.slice(i + 1).forEach((g) => overlap(f, g) && hits.push(`${f.name} x ${g.name}`));
      solids.forEach((s) => overlap(f, s) && hits.push(`${f.name} x ${s.name}`));
    });
    glass.forEach((g) => banner.forEach((b) => overlap(g, b) && hits.push(`${g.name} x ${b.name}`)));
    return {
      hits,
      labels: floaters.filter((f) => f.name.startsWith("layer-sheet-label")).length,
      notes: floaters.filter((f) => !f.name.startsWith("layer-sheet-label")).length,
      banners: banner.length
    };
  });
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "12-glass-layer-sheets-stacked.png") });
  expect(layout.hits).toEqual([]);
  expect(layout.banners).toBe(1);
  expect(layout.labels).toBe(2);
  expect(layout.notes).toBeGreaterThan(0);
  await openNavigator();
  await page.getByTestId("layer-toggle-improvements").click();
  await expect(sheets).toHaveCount(1);

  // Switching it off lifts it away; the base map is back in exactly the same place.
  await page.getByTestId("layer-toggle-change").click();
  await expect(sheets).toHaveCount(0);
  await expect(leavingSheets).toHaveCount(0);
  await closeNavigator();
  await page.waitForTimeout(300);
  expect(await basePositions()).toEqual(positionsAllOff);
  await expect(page.locator("[data-testid='world-map'] .fl-world-plane")).not.toHaveAttribute(
    "data-layer-change-sheet",
    /.*/
  );

  // Diving into the changed flow shows only that flow's own sheet.
  await openNavigator();
  await page.getByTestId("layer-toggle-change").click();
  await closeNavigator();
  await page.locator(`[data-flow-region-id='${changedFlow.id}'] .fl-dive-mini-btn`).first().click();
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute("data-current-depth", "1");
  await expect(sheets).toHaveCount(1);
  await expect(sheets.first()).toHaveAttribute("data-layer-level", "1");
  await expect(sheets.first()).toHaveAttribute("data-layer-scope", changedFlow.id);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "11-glass-layer-sheet-l1.png") });

  // An unchanged flow has no change sheet.
  await backToSystem();
  await page.locator(`[data-flow-region-id='${unchangedFlow.id}'] .fl-dive-mini-btn`).first().click();
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute("data-current-depth", "1");
  await page.waitForTimeout(600);
  await expect(page.locator("[data-testid='layer-sheet'][data-layer-kind='change']")).toHaveCount(0);

  expect(pageErrors).toEqual([]);
  await context.close();
});

test("FlowLens visualizes its own codebase cleanly with 2.5D containers, 100% live coverage, and zero edge crossings", async ({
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
    expect(selfSnap.scenarios.length).toBeGreaterThanOrEqual(7);

    const containerScenario = selfSnap.scenarios.find(
      (s) => (s.subFlowIds?.length ?? 0) >= 2
    );
    expect(containerScenario).toBeDefined();

    await page.goto(selfServer.url, { waitUntil: "networkidle" });
    await expect(page.locator(".fl-brand-name")).toHaveText("FlowLens");
    await expect(page.locator("kbd")).toHaveCount(0);
    await page.waitForTimeout(450);

    if ((await page.getByTestId("coach-dismiss-btn").count()) > 0) {
      await page.getByTestId("coach-dismiss-btn").click();
      await page.waitForTimeout(150);
    }

    await expect(page.locator("[data-flow-region-id]")).toHaveCount(
      selfSnap.scenarios.length
    );

    // Verify L0 Overview Optical Legibility: effective screen font size >= 12px at default fit!
    const effectiveScreenFontPx = await page.evaluate(() => {
      const vp = document.querySelector<HTMLElement>(".fl-world-viewport");
      const title = document.querySelector<HTMLElement>(
        ".fl-scenario-card .fl-scenario-title"
      );
      const story = document.querySelector<HTMLElement>(
        ".fl-scenario-story.is-l0-purpose"
      );
      const z = Number.parseFloat(vp?.dataset.camZoom || "1");
      const titlePx = title
        ? Number.parseFloat(window.getComputedStyle(title).fontSize) * z
        : 0;
      const storyPx = story
        ? Number.parseFloat(window.getComputedStyle(story).fontSize) * z
        : 0;
      return { z, titlePx, storyPx };
    });
    expect(effectiveScreenFontPx.titlePx).toBeGreaterThanOrEqual(13.5);
    expect(effectiveScreenFontPx.storyPx).toBeGreaterThanOrEqual(11.8);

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

    await assertZeroNodeOverlaps(page);
    await assertZeroEdgeNodeIntersections(page);
    await assertZeroChromeIntersections(page);
    await assertSystemBannerNotClipped(page, selfServer.url);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "13-self-overview.png")
    });

    // Turn ON Journeys overlay inside top-left "Where you are" -> verify routed journey edges appear with ZERO node intersections!
    const narrativeBanner = await page
      .locator(".fl-world-system-narrative")
      .textContent();
    expect(narrativeBanner?.toLowerCase()).not.toContain("connects api");

    await page.getByTestId("layers-button").click();
    await page.getByTestId("layer-toggle-journeys").click();
    await page.getByLabel("Close navigation panel").click();
    await page.mouse.move(760, 460);
    await page.waitForTimeout(240);
    await expect(page.getByTestId("map-edge").first()).toBeVisible();
    await assertZeroEdgeNodeIntersections(page);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "13b-self-journeys-overlay.png")
    });

    await containerCard.locator(".fl-dive-mini-btn").click();
    await page.waitForTimeout(520);

    const expandedShell = page.locator(
      `[data-expanded-container-id='${containerScenario!.id}']`
    );
    await expect(expandedShell).toBeVisible();
    await expect(
      expandedShell.getByTestId("inside-container-banner")
    ).toContainText("You are inside");

    // Verify all 4 dived-view invariants:
    // (1) steps start strictly below the measured shell header;
    // (2) Contained Sub-Flows deck stacks strictly below the lowest step card;
    // (3) zero outer-level journey edges drawn while dived;
    // (4) system banner & outer L0 cards hidden so zero sharp text leaks around chrome!
    const divedCheck = await page.evaluate(() => {
      const shell = document.querySelector<HTMLElement>("[data-expanded-container-id]");
      const banner = document.querySelector<HTMLElement>("[data-testid='inside-container-banner']");
      const deck = document.querySelector<HTMLElement>("[data-testid='expanded-subflows-strip']");
      const stepRects = Array.from(
        document.querySelectorAll<HTMLElement>("[data-step-card-id]")
      ).map((el) => el.getBoundingClientRect());
      const journeyEdges = document.querySelectorAll("[data-edge-kind='journey']").length;
      const systemBannerVisible = Boolean(
        document.querySelector(".fl-world-system-banner")
      );
      const visibleOuterCards = Array.from(
        document.querySelectorAll<HTMLElement>(".fl-scenario-region-slot")
      ).filter((el) => el.getBoundingClientRect().width > 0).length;

      const bRect = banner?.getBoundingClientRect();
      const dRect = deck?.getBoundingClientRect();
      const sRect = shell?.getBoundingClientRect();
      const minStepTop = stepRects.length > 0 ? Math.min(...stepRects.map((r) => r.top)) : 0;
      const maxStepBottom = stepRects.length > 0 ? Math.max(...stepRects.map((r) => r.bottom)) : 0;

      return {
        headerGapPx: bRect ? minStepTop - bRect.bottom : 99,
        deckGapPx: dRect ? dRect.top - maxStepBottom : 99,
        shellBottomPadPx: sRect && dRect ? sRect.bottom - dRect.bottom : 99,
        journeyEdges,
        systemBannerVisible,
        visibleOuterCards
      };
    });
    expect(divedCheck.headerGapPx).toBeGreaterThanOrEqual(8);
    expect(divedCheck.deckGapPx).toBeGreaterThanOrEqual(8);
    expect(divedCheck.shellBottomPadPx).toBeGreaterThanOrEqual(8);
    expect(divedCheck.journeyEdges).toBe(0);
    expect(divedCheck.systemBannerVisible).toBe(false);
    expect(divedCheck.visibleOuterCards).toBe(0);

    // Verify step cards hug their rendered content cleanly (no huge empty bottom gaps!)
    const maxStepBottomGapPx = await page.evaluate(() => {
      const stepEls = Array.from(
        document.querySelectorAll<HTMLElement>("[data-step-card-id]")
      );
      let maxGap = 0;
      for (const el of stepEls) {
        const cardRect = el.getBoundingClientRect();
        const children = Array.from(el.children) as HTMLElement[];
        if (children.length === 0) continue;
        const lastBottom = Math.max(
          ...children.map((c) => c.getBoundingClientRect().bottom)
        );
        maxGap = Math.max(maxGap, cardRect.bottom - lastBottom);
      }
      return maxGap;
    });
    expect(maxStepBottomGapPx).toBeLessThanOrEqual(28);

    await assertZeroNodeOverlaps(page);
    await assertZeroEdgeNodeIntersections(page);
    await assertNeighbourPillsInFreeSpace(page);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "14-self-flow.png")
    });

    expect(errors).toEqual([]);
  } finally {
    await selfServer.close();
  }
});

/**
 * Runs in the page: chrome text that overflows its box, and overlaps between chrome
 * surfaces or between chrome and map content (journey cards and the system summary line).
 */
function collectChromeSafeZoneReport(surfaces: string[]) {
  const rectOf = (el: Element) => el.getBoundingClientRect();
  const chrome = surfaces.flatMap((sel) => {
    const el = document.querySelector(sel);
    if (!el) return [];
    const r = rectOf(el);
    return r.width > 0 && r.height > 0 ? [{ name: sel, el, r }] : [];
  });
  const mapContent = Array.from(
    document.querySelectorAll("[data-flow-region-id], .fl-world-system-banner")
  ).map((el) => ({
    name: el.getAttribute("data-flow-region-id") ?? "system summary line",
    r: rectOf(el)
  }));
  const hit = (a: DOMRect, b: DOMRect) =>
    a.left < b.right - 1 &&
    a.right - 1 > b.left &&
    a.top < b.bottom - 1 &&
    a.bottom - 1 > b.top;

  const overlaps: string[] = [];
  chrome.forEach((a, i) => {
    chrome.slice(i + 1).forEach((b) => {
      if (hit(a.r, b.r)) overlaps.push(`${a.name} x ${b.name}`);
    });
    mapContent.forEach((m) => {
      if (hit(a.r, m.r)) overlaps.push(`${a.name} x ${m.name}`);
    });
  });

  const clipped: string[] = [];
  const measure = document.createElement("canvas").getContext("2d")!;
  for (const { name, el } of chrome) {
    const candidates = [el, ...Array.from(el.querySelectorAll("*"))];
    for (const node of candidates) {
      // A visible placeholder must fit the input's content box (never cut by the browser).
      if (node instanceof HTMLInputElement) {
        if (node.placeholder && !node.value && node.clientWidth > 0) {
          const style = getComputedStyle(node);
          measure.font =
            style.font ||
            `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const textWidth = measure.measureText(node.placeholder).width;
          const contentWidth =
            node.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight);
          if (textWidth > contentWidth + 0.5) {
            clipped.push(
              `${name} placeholder "${node.placeholder}": ${Math.ceil(textWidth)} > ${Math.floor(contentWidth)}`
            );
          }
        }
        continue;
      }
      if (!(node instanceof HTMLElement)) continue;
      // Names deliberately cut to one line must carry their full text as a tooltip.
      if (node.dataset.truncate === "tooltip") {
        if (node.title.trim() !== (node.textContent ?? "").trim()) {
          clipped.push(`${name} ${node.className}: truncated without a full-name tooltip`);
        }
        continue;
      }
      const ownText = Array.from(node.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0
      );
      if (node !== el && !ownText) continue;
      if (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1) {
        clipped.push(`${name} ${node.className}: ${node.scrollWidth} > ${node.clientWidth}`);
      }
    }
  }
  return { overlaps, clipped };
}

/** Runs in the page: navigator rows (names, captions, level headers) that wrap past one line. */
function collectMultiLineNavigatorRows() {
  const panel = document.querySelector("[data-testid='map-layers-popover']");
  if (!panel) return ["outline is not open"];
  const lines = Array.from(
    panel.querySelectorAll<HTMLElement>(
      "[data-truncate], .fl-strata-role, .fl-step-dig-caption, .fl-outline-more-btn"
    )
  );
  return lines.flatMap((el) => {
    const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 16;
    const height = el.getBoundingClientRect().height;
    return height > lineHeight * 1.5
      ? [`${el.className} "${(el.textContent ?? "").trim()}": ${Math.round(height)}px tall`]
      : [];
  });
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

/** Waits until the map camera stops moving (two equal plane transforms 150ms apart). */
async function waitForCameraSettle(page: import("@playwright/test").Page) {
  let prev = "";
  for (let i = 0; i < 40; i += 1) {
    const now = await page.evaluate(
      () => document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform ?? ""
    );
    if (now && now === prev) return;
    prev = now;
    await page.waitForTimeout(150);
  }
}

/**
 * Runs in the page: the selected flow and its journey neighbours that are not fully inside
 * the safe area (left of the card's reserved band) or that the card covers.
 */
function collectHiddenFocus(selectedId: string) {
  const rs = getComputedStyle(document.documentElement);
  const v = (name: string) => Number.parseFloat(rs.getPropertyValue(name)) || 0;
  const safe = {
    left: v("--fl-safe-left"),
    top: v("--fl-safe-top"),
    right: window.innerWidth - v("--fl-safe-right"),
    bottom: window.innerHeight - v("--fl-safe-bottom")
  };
  const ids = new Set([selectedId]);
  document
    .querySelectorAll<SVGPathElement>("path.fl-routed-edge-path.is-journey")
    .forEach((p) => {
      const src = p.getAttribute("data-edge-source");
      const dst = p.getAttribute("data-edge-target");
      if (src === selectedId && dst) ids.add(dst);
      if (dst === selectedId && src) ids.add(src);
    });
  const card = document.querySelector("[data-testid='context-card']")?.getBoundingClientRect();
  const problems: string[] = [];
  for (const id of ids) {
    const slot = Array.from(
      document.querySelectorAll<HTMLElement>(".fl-scenario-region-slot[data-flow-region-id]")
    ).find((el) => el.getAttribute("data-flow-region-id") === id);
    if (!slot) continue;
    const r = slot.getBoundingClientRect();
    const role = id === selectedId ? "selected" : "neighbour";
    if (r.left < safe.left - 1 || r.right > safe.right + 1 || r.top < safe.top - 1 || r.bottom > safe.bottom + 1) {
      problems.push(`${role} ${id} outside the safe area`);
    }
    if (card && r.left < card.right && r.right > card.left && r.top < card.bottom && r.bottom > card.top) {
      problems.push(`${role} ${id} under the card`);
    }
  }
  return problems;
}

/** A point on the bare map (no node, no chrome) so a click there means "click the map". */
function findBareMapPoint(): { x: number; y: number } | null {
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let y = 100; y < h - 100; y += 24) {
    for (let x = 40; x < w - 40; x += 24) {
      const el = document.elementFromPoint(x, y);
      if (
        el &&
        el.closest("[data-testid='world-map']") &&
        !el.closest(
          "[data-testid='map-node'], [data-flow-region-id], button, a, input, [data-testid='context-card'], [data-testid^='chrome'], [data-testid='strata-navigator']"
        )
      ) {
        return { x, y };
      }
    }
  }
  return null;
}

test("Single contextual card: selecting a flow opens one card with its name and four actions, clear of chrome and the flow; Ask and Change pre-scope the composer; Esc and a map click close it (1520 and 820)", async ({
  browser
}) => {
  const snapContext = await browser.newContext();
  const snap = (await (
    await snapContext.request.get(`${server!.url}api/snapshot`)
  ).json()) as { scenarios: Array<{ id: string; title: string }> };
  await snapContext.close();

  for (const viewport of [
    { width: 1520, height: 920 },
    { width: 820, height: 900 }
  ]) {
    const size = `${viewport.width}x${viewport.height}`;
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() =>
      window.localStorage.setItem("flowlens.coach.dismissed.v1", "1")
    );
    const page = await context.newPage();
    await page.goto(server!.url, { waitUntil: "networkidle" });
    await expect(page.locator(".fl-scenario-card").first()).toBeVisible();
    await page.waitForTimeout(700);

    const expectControlsOnOneLine = async (state: string) =>
      expect(await page.evaluate(collectWrappedControls), `${size} ${state}: wrapped controls`).toEqual([]);
    await expectControlsOnOneLine("ask");
    await page.getByRole("tab", { name: "Build" }).click();
    await expectControlsOnOneLine("build");
    await page.getByRole("tab", { name: "Ask" }).click();

    const flowSlot = page.locator(".fl-scenario-region-slot").first();
    const flowCard = flowSlot.locator(".fl-scenario-card");
    const flowId = (await flowSlot.getAttribute("data-flow-region-id"))!;
    const flow = snap.scenarios.find((s) => s.id === flowId)!;
    await flowCard.click();

    const card = page.getByTestId("context-card");
    await expect(card).toHaveCount(1);
    await expect(card).toBeVisible();
    await expect(page.getByTestId("context-card-title")).toHaveText(
      sanitizePlainTextLabel(flow.title)
    );
    for (const action of ["Dive in", "View code", "Ask about this", "Change this"]) {
      await expect(card.getByRole("button", { name: action })).toBeVisible();
    }
    await waitForCameraSettle(page);
    const selectedBox = (await flowSlot.boundingBox())!;
    await assertContextCardClear(page, selectedBox, `${size} opened`);
    const cardWidth = (await card.boundingBox())!.width;
    const safeRight = () =>
      page.evaluate(() =>
        Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fl-safe-right"))
      );
    expect(await safeRight(), `${size}: the card reserves the right band`).toBe(16 + cardWidth + 12);
    await expectControlsOnOneLine("card open");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `16-context-card-${size}.png`) });

    // Ask pre-scopes the composer to this flow and focuses it.
    await card.getByRole("button", { name: "Ask about this" }).click();
    await expect(page.getByRole("tab", { name: "Ask" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("composer-scope-chip")).toHaveAttribute(
      "title",
      sanitizePlainTextLabel(flow.title)
    );
    await expect(page.getByTestId("composer-input")).toHaveAttribute(
      "aria-label",
      `Ask about ${sanitizePlainTextLabel(flow.title)}`
    );
    await expect(page.getByTestId("composer-input")).toBeFocused();
    await expectControlsOnOneLine("scoped ask");
    await page.getByTestId("composer-input").fill("What breaks if this changes?");
    await page.keyboard.press("Enter");
    await expect(page.locator(".fl-composer-answer-card")).toContainText("About:");
    // The answer grows the bottom bar upward; the card must still stay clear of it.
    await page.waitForTimeout(200);
    await waitForCameraSettle(page);
    await assertContextCardClear(page, selectedBox, `${size} with answer`);

    // Change switches the composer to Build, scoped to the same flow.
    await card.getByRole("button", { name: "Change this" }).click();
    await expect(page.getByRole("tab", { name: "Build" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("composer-scope-chip")).toBeVisible();
    const targets = page.getByRole("group", { name: "What the agent does with it" });
    for (const target of ["PR", "Local", "Queue"]) {
      await targets.getByRole("button", { name: target }).click();
      await expectControlsOnOneLine(`scoped build (${target})`);
    }
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `17-scoped-build-${size}.png`) });

    // Esc closes the card (even with focus in the composer); the band is released and the
    // camera stays where the user left it.
    const planeBefore = await page.evaluate(
      () => document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform
    );
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    expect(await safeRight(), `${size}: band released`).toBe(16);
    await page.waitForTimeout(400);
    expect(
      await page.evaluate(() => document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform),
      `${size}: closing the card does not move the map`
    ).toBe(planeBefore);

    // Every flow, once selected, ends up with itself and its journey neighbours clear of the card.
    const slotCount = await page.locator(".fl-scenario-region-slot").count();
    for (let i = 0; i < slotCount; i += 1) {
      const slot = page.locator(".fl-scenario-region-slot").nth(i);
      const id = (await slot.getAttribute("data-flow-region-id"))!;
      await slot.locator(".fl-scenario-card").click();
      await expect(card).toHaveCount(1);
      await waitForCameraSettle(page);
      expect(
        await page.evaluate(collectHiddenFocus, id),
        `${size}: flow ${id} or its neighbours hidden`
      ).toEqual([]);
      await assertContextCardClear(page, (await slot.boundingBox())!, `${size} flow ${id}`);
    }
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `18-card-reveal-${size}.png`) });
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);

    // Only one card at a time: selecting another flow replaces it.
    await flowCard.click();
    await expect(card).toHaveCount(1);
    const secondSlot = page.locator(".fl-scenario-region-slot").nth(1);
    if ((await secondSlot.count()) > 0 && (await secondSlot.isVisible())) {
      await secondSlot.locator(".fl-scenario-card").click();
      await expect(card).toHaveCount(1);
      await waitForCameraSettle(page);
      await assertContextCardClear(page, (await secondSlot.boundingBox())!, `${size} second flow`);
    }

    // A click on the bare map closes it.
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
  const selfServer = await startFlowLensServer({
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
      await expect(page.locator("[data-flow-region-id]").first()).toBeVisible();
      await expect(page.getByTestId("coach-overlay")).toBeVisible();

      // The pill and the top bar share one row; the bottom bar spans the full width and holds the zoom.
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
      // Zoom sits inside the bottom bar's right end (portaled into the slot, or floated onto it).
      const zoom = (await page.getByTestId("chrome-zoom").boundingBox())!;
      expect(zoom.x, `${size} zoom inside bar`).toBeGreaterThanOrEqual(dock.x);
      expect(zoom.x + zoom.width, `${size} zoom inside bar`).toBeLessThanOrEqual(dock.x + dock.width);
      expect(zoom.y, `${size} zoom inside bar`).toBeGreaterThanOrEqual(dock.y);
      expect(zoom.y + zoom.height, `${size} zoom inside bar`).toBeLessThanOrEqual(dock.y + dock.height);

      const states: Array<{ name: string; act: () => Promise<void> }> = [
        { name: "first visit with coach", act: async () => {} },
        {
          name: "coach dismissed",
          act: () => page.getByTestId("coach-dismiss-btn").click()
        },
        {
          name: "outline open",
          act: () => page.getByTestId("layers-button").click()
        },
        {
          name: "outline open with coach",
          act: () => page.getByRole("button", { name: "How this map works" }).click()
        }
      ];
      for (const state of states) {
        await state.act();
        // Let the camera spring settle on the new safe zone before measuring.
        await page.waitForTimeout(900);
        const report = await page.evaluate(collectChromeSafeZoneReport, CHROME_SURFACES);
        expect(report.clipped, `${size} ${state.name}: clipped chrome text`).toEqual([]);
        expect(report.overlaps, `${size} ${state.name}: overlaps`).toEqual([]);
        if (state.name.startsWith("outline open")) {
          expect(
            await page.evaluate(collectMultiLineNavigatorRows),
            `${size} ${state.name}: navigator rows wider than one line`
          ).toEqual([]);
        }
      }

      // The Build placeholder must fit the composer too.
      await page.getByRole("tab", { name: "Build" }).click();
      expect(
        (await page.evaluate(collectChromeSafeZoneReport, CHROME_SURFACES)).clipped,
        `${size} build mode: clipped chrome text`
      ).toEqual([]);
      await page.getByRole("tab", { name: "Ask" }).click();

      // Open a flow from the outline: its steps appear as one-line rows under it, and the flow centers inside the visible safe area!
      const assertCenteredInSafeArea = async (
        label: string,
        selector: string,
        unionAll = false
      ) => {
        await page.waitForTimeout(850);
        const delta = await page.evaluate(
          ({ sel, union }) => {
            const rs = getComputedStyle(document.documentElement);
            const top = Number.parseFloat(rs.getPropertyValue("--fl-safe-top")) || 76;
            const right = Number.parseFloat(rs.getPropertyValue("--fl-safe-right")) || 16;
            const bottom = Number.parseFloat(rs.getPropertyValue("--fl-safe-bottom")) || 76;
            const left = Number.parseFloat(rs.getPropertyValue("--fl-safe-left")) || 16;
            const visCx = left + (window.innerWidth - left - right) / 2;
            const visCy = top + (window.innerHeight - top - bottom) / 2;

            const els = Array.from(document.querySelectorAll<HTMLElement>(sel));
            if (els.length === 0) return { dx: 999, dy: 999 };
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            const targets = union ? els : [els[0]!];
            for (const el of targets) {
              const r = el.getBoundingClientRect();
              if (r.width <= 0 || r.height <= 0) continue;
              minX = Math.min(minX, r.left);
              minY = Math.min(minY, r.top);
              maxX = Math.max(maxX, r.right);
              maxY = Math.max(maxY, r.bottom);
            }
            const cx = (minX + maxX) / 2;
            const cy = (minY + maxY) / 2;
            return {
              dx: Math.abs(cx - visCx),
              dy: Math.abs(cy - visCy)
            };
          },
          { sel: selector, union: unionAll }
        );
        expect(delta.dx, `${size} ${label}: horizontal center offset <= 24px`).toBeLessThanOrEqual(24);
        expect(delta.dy, `${size} ${label}: vertical center offset <= 24px`).toBeLessThanOrEqual(24);
      };

      await page.getByTestId("outline-flow-row").first().click();
      await expect(page.getByTestId("flow-step-row").first()).toBeVisible();
      expect(
        await page.evaluate(collectMultiLineNavigatorRows),
        `${size} flow opened: navigator rows wider than one line`
      ).toEqual([]);
      await assertCenteredInSafeArea("outline flow row", "[data-expanded-container-id]");

      // Select a second flow row in the outline -> centers that flow in the visible area too!
      if ((await page.getByTestId("outline-flow-row").count()) > 1) {
        await page.getByTestId("outline-flow-row").nth(1).click();
        await page.waitForTimeout(100);
        const activeId = await page.evaluate(() => {
          const shells = Array.from(
            document.querySelectorAll<HTMLElement>("[data-expanded-container-id]")
          );
          return shells[shells.length - 1]?.getAttribute("data-expanded-container-id") ?? "";
        });
        if (activeId) {
          const escaped = activeId.replace(/["\\]/g, "\\$&");
          await assertCenteredInSafeArea(
            "second outline flow row",
            `[data-expanded-container-id="${escaped}"]`
          );
        }
      }

      // Select a step row in the outline -> centers that step card in the visible area!
      await page.getByTestId("flow-step-row").first().click();
      await assertCenteredInSafeArea("outline step row", ".fl-step-card.is-expanded");

      // Jump back to System (depth 0) -> centers the L0 map union in the visible area!
      await page.getByTestId("strata-slab-0").click();
      await assertCenteredInSafeArea(
        "outline system slab",
        ".fl-world-system-banner, [data-flow-region-id]",
        true
      );

      // Select a search hit from the top bar -> centers the target flow in the visible area!
      const searchInput = page.locator("[data-testid='chrome-topbar'] input").first();
      if ((await searchInput.count()) > 0) {
        await searchInput.click();
        await searchInput.fill("Server");
        const flowHit = page
          .locator(".fl-map-search-hit")
          .filter({ has: page.locator(".fl-map-hit-kind", { hasText: /^Flow$/ }) })
          .first();
        if ((await flowHit.count()) > 0) {
          await flowHit.dispatchEvent("mousedown");
          await page.waitForTimeout(100);
          const searchedId = await page.evaluate(() => {
            const shells = Array.from(
              document.querySelectorAll<HTMLElement>("[data-expanded-container-id]")
            );
            return shells[shells.length - 1]?.getAttribute("data-expanded-container-id") ?? "";
          });
          if (searchedId) {
            await assertCenteredInSafeArea(
              "search flow hit",
              `[data-expanded-container-id="${searchedId.replace(/["\\]/g, "\\$&")}"]`
            );
          }
        }
        await searchInput.fill("");
      }

      await page.screenshot({
        path: path.join(ARTIFACT_DIR, `15-safe-zones-${size}.png`)
      });
      await context.close();
    }
  } finally {
    await selfServer.close();
  }
});
test("Performance CI Gate: 200-flow large repository pans, zooms, hovers, and dives with ZERO Long Tasks > 50ms", async ({
  page
}) => {
  const largeDir = fs.mkdtempSync(path.join(os.tmpdir(), "flowlens-200flows-"));
  await runCmd("git", ["init", "-b", "main"], largeDir);
  await runCmd("git", ["config", "user.name", "Perf Bot"], largeDir);
  await runCmd("git", ["config", "user.email", "perf@flowlens.dev"], largeDir);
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

  const perfServer = await startFlowLensServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: largeDir }
  });

  try {
    await page.setViewportSize({ width: 1520, height: 920 });
    await page.goto(perfServer.url, { waitUntil: "networkidle" });
    await expect(page.locator("[data-flow-region-id]").first()).toBeVisible();
    await page.waitForTimeout(500);

    // Arm PerformanceObserver("longtask") BEFORE interactive pan, zoom, hover, and dive!
    await page.evaluate(() => {
      (window as unknown as { __longTasks: number[] }).__longTasks = [];
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            (window as unknown as { __longTasks: number[] }).__longTasks.push(
              Math.round(entry.duration)
            );
          }
        }
      });
      obs.observe({ entryTypes: ["longtask"] });
    });

    await page.mouse.move(760, 460);
    // 1. Rapid 2D bidirectional wheel pan bursts across the 200-flow map
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.wheel(90, 80);
      await page.waitForTimeout(25);
    }
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.wheel(-85, -75);
      await page.waitForTimeout(25);
    }
    // 2. Rapid Ctrl+wheel zoom-in & zoom-out bursts around cursor (staying below auto-dive threshold first, then diving)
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

    // 3. Hover & dive into an on-screen visible flow inside the 1520x920 viewport
    await page.waitForTimeout(420);
    const onScreenRegionId = await page.evaluate(() => {
      const els = Array.from(
        document.querySelectorAll<HTMLElement>("[data-flow-region-id]")
      );
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (
          r.left >= 80 &&
          r.right <= 1460 &&
          r.top >= 110 &&
          r.bottom <= 840
        ) {
          return el.getAttribute("data-flow-region-id");
        }
      }
      return els[0]?.getAttribute("data-flow-region-id") ?? null;
    });
    expect(onScreenRegionId).toBeTruthy();
    const targetRegion = page.locator(
      `[data-flow-region-id='${onScreenRegionId}']`
    );
    await targetRegion.hover();
    await targetRegion.locator(".fl-dive-mini-btn").click();
    await page.waitForTimeout(480);

    const longTasksOver50ms = await page.evaluate(
      () => (window as unknown as { __longTasks: number[] }).__longTasks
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
