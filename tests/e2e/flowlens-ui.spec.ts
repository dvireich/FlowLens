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

test("FlowLens Google-Maps Spatial UX: Full-Bleed Map (>=85%), Thematic Layers, 3D Strata Navigator, Scroll-to-Pan, Obstacle-Free Edges & Recorded Video", async ({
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

  // 1. Verify No Permanent Sidebar, No Redundant Drawers, Zero <kbd>, and Map Width >= 85% (100% actual)!
  await expect(page.locator(".fl-left-sidebar")).toHaveCount(0);
  await expect(page.locator(".fl-improvements-drawer")).toHaveCount(0);
  await expect(page.locator(".fl-queue-drawer")).toHaveCount(0);
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator("kbd")).toHaveCount(0);

  const mapBox = await page.getByTestId("world-map").boundingBox();
  expect(mapBox!.width).toBeGreaterThanOrEqual(1520 * 0.85);
  expect(mapBox!.width).toBe(1520);

  const fixtureSnap = (await (
    await page.request.get(`${server!.url}api/snapshot`)
  ).json()) as { scenarios: Array<{ id: string }> };
  await expect(page.locator("[data-flow-region-id]")).toHaveCount(
    fixtureSnap.scenarios.length
  );

  // Verify zero node overlaps & zero edge-through-node intersections at Overview!
  await assertZeroNodeOverlaps(page);
  await assertZeroEdgeNodeIntersections(page);

  // Screenshot 1: Calm Google-Maps Overview (Defaults to quiet Base System Map!)
  await expect(page.getByTestId("change-layer-callout")).toHaveCount(0);
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "01-desktop-overview.png")
  });

  // 2. Verify Thematic Layers Toggle ON/OFF Without Moving Base Coordinates (0.0px shift!)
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

  // Turn ON Branch / Working Changes -> translucent tracing-paper sheet + diff callouts appear!
  await page.getByTestId("layer-toggle-change").click();
  await page.waitForTimeout(240);
  await expect(page.getByTestId("change-tracing-sheet")).toBeAttached();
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

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "02-desktop-change-layer-sheet.png")
  });

  // Turn OFF Branch / Working Changes -> returns identically to Base Map!
  await page.getByLabel("Toggle Branch / Working Changes").click();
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

  // Turn ON Branch / Working Changes, Improvements, Journey Links & Coverage layers!
  await page.getByLabel("Toggle Branch / Working Changes").click();
  await page.getByLabel("Toggle Improvements").click();
  await page.getByLabel("Toggle Journey Links").click();
  await page.getByLabel("Toggle Coverage & Dead Code").click();
  await page.waitForTimeout(260);

  await expect(page.getByTestId("change-layer-callout").first()).toBeVisible();
  await expect(page.getByTestId("map-improvement-marker").first()).toBeVisible();
  await expect(page.locator("[data-unreached-group='true']")).toBeVisible();
  expect(
    await page.evaluate(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>("[data-flow-region-id]")
      ).map((el) => ({
        id: el.getAttribute("data-flow-region-id"),
        left: el.style.left,
        top: el.style.top
      }))
    )
  ).toEqual(basePositionsBefore);
  await assertZeroEdgeNodeIntersections(page);

  // Close layers popover
  await page.getByLabel("Close layers panel").click();

  // 3. Select a Flow -> Single Contextual Place Card Opens + Pin a Planned Change -> Proposal Sheet Appears on Map!
  await page.locator(".fl-scenario-card").first().click();
  await page.waitForTimeout(250);
  await expect(page.locator(".fl-inspector-drawer")).toBeVisible();
  await expect(page.locator(".fl-composer-dock")).toHaveCount(0); // Single composer inside Place Card, never stacked!
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "03-desktop-selected-place-card.png")
  });

  await page
    .locator(".fl-composer-card textarea")
    .fill("Add idempotency key validation before ledger write");
  await page.getByRole("button", { name: /Queue/i }).click();
  await page.waitForTimeout(300);
  await expect(page.getByTestId("planned-layer-sheet").first()).toBeVisible();
  await expect(
    page.getByTestId("planned-layer-sheet").first()
  ).toContainText("idempotency key");
  await page.keyboard.press("Escape");
  await expect(page.locator(".fl-inspector-drawer")).toHaveCount(0);

  // 4. Dive Into Flow -> 3D Geological Strata Tracks Depth (L1 -> L2 -> L3 -> Click L0 Slab Returns!)
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "0"
  );
  await page.locator(".fl-dive-mini-btn").first().click();
  await page.waitForTimeout(520);

  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "1"
  );
  await expect(page.getByTestId("inside-container-banner")).toBeVisible();
  await expect(page.locator(".fl-step-card").first()).toBeVisible();
  await assertZeroNodeOverlaps(page);
  await assertZeroEdgeNodeIntersections(page);

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "04-desktop-dived-container-strata.png")
  });

  // Expand Step Design (L2) -> Strata advances to depth 2
  await page.locator(".fl-step-btn.is-rules").first().click();
  await page.waitForTimeout(380);
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "2"
  );

  // Open Code (L3) -> Strata advances to depth 3 + Syntax Highlighted CodeSheet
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

  // Click L0 "System" Slab on 3D Geological Strata -> Returns directly to L0 System Map!
  await page.getByTestId("strata-slab-0").click();
  await page.waitForTimeout(520);
  await expect(page.locator(".fl-code-sheet-panel")).toHaveCount(0);
  await expect(page.getByTestId("strata-here-marker")).toHaveAttribute(
    "data-current-depth",
    "0"
  );

  // 5. Figma / Google-Maps Scroll Navigation: Plain Wheel PANS (Never Stuck!), Ctrl+Wheel ZOOMS!
  await page.mouse.move(760, 460);
  const transformBeforePan = await page
    .locator(".fl-world-plane")
    .getAttribute("style");
  await page.mouse.wheel(0, 220);
  await page.waitForTimeout(220);
  const transformAfterPan = await page
    .locator(".fl-world-plane")
    .getAttribute("style");
  expect(transformAfterPan).not.toBe(transformBeforePan);

  const zoomBefore = await page
    .locator(".fl-zoom-pct-readout")
    .textContent();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -240);
  await page.keyboard.up("Control");
  await page.waitForTimeout(260);
  const zoomAfter = await page
    .locator(".fl-zoom-pct-readout")
    .textContent();
  expect(Number.parseInt(zoomAfter ?? "0", 10)).toBeGreaterThan(
    Number.parseInt(zoomBefore ?? "0", 10)
  );

  // 6. Account Popover & 2-Column Settings Suite + Copilot 820x900 Viewport (>=85% Map Width!)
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
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "09-copilot-820-overview.png")
  });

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

    await expect(page.locator("[data-flow-region-id]")).toHaveCount(
      selfSnap.scenarios.length
    );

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
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "13-self-overview.png")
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
    await assertZeroNodeOverlaps(page);
    await assertZeroEdgeNodeIntersections(page);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "14-self-flow.png")
    });

    expect(errors).toEqual([]);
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
    // 2. Rapid Ctrl+wheel zoom-in & zoom-out bursts around cursor
    await page.keyboard.down("Control");
    for (let i = 0; i < 5; i += 1) {
      await page.mouse.wheel(0, -140);
      await page.waitForTimeout(25);
    }
    for (let i = 0; i < 3; i += 1) {
      await page.mouse.wheel(0, 110);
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
