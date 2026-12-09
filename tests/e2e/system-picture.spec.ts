import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { MoleCodeSnapshot } from "../../src/core/types.js";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { scriptedShopModel, writeShopRepo } from "../fixtures/shop-system.js";
import { CHROME_SURFACES, collectChromeSafeZoneReport, settle, waitForArchMap } from "./archMapHelpers.js";

/**
 * The top level is the system the way its authors draw it: who starts work, the running parts,
 * where data is kept, what is outside, the boundaries they run in, and labelled arrows for what
 * flows, all read from the code. A small shop of several processes, with a scripted model that
 * draws what the evidence it is given says. In English and Hebrew, at both sizes.
 */

process.env.MOLECODE_AI_LOG = "0";

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
] as const;
const LANGUAGES = ["en", "he"] as const;
type Lang = (typeof LANGUAGES)[number];

const tempDirs: string[] = [];
const savedEnv = {
  home: process.env.MOLECODE_HOME,
  settings: process.env.MOLECODE_SETTINGS_PATH,
  docs: process.env.MOLECODE_READ_DESIGN_DOCS
};

function tempDir(prefix: string): string {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `molecode-system-${prefix}-`)));
  tempDirs.push(dir);
  return dir;
}


async function startRig(language: Lang, options: { withDesignDoc?: boolean } = {}) {
  process.env.MOLECODE_HOME = tempDir("home");
  process.env.MOLECODE_SETTINGS_PATH = path.join(tempDir("settings"), "settings.json");
  const model = scriptedShopModel();
  const repo = await writeShopRepo(tempDir("shop"), options);
  const server = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repo }, aiCompleteFn: model.fn });
  const saved = await fetch(`${server.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(saved.ok).toBe(true);
  return { server, model };
}

async function waitForAiMap(server: RunningMoleCodeServer): Promise<MoleCodeSnapshot> {
  await expect
    .poll(async () => ((await server.engine.getSnapshot()) as MoleCodeSnapshot).architecture?.system?.source, { timeout: 60_000 })
    .toBe("ai");
  return (await server.engine.getSnapshot()) as MoleCodeSnapshot;
}

async function newPage(browser: Browser, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: "en-US" });
  await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  return context.newPage();
}

/** Boxes of everything drawn on the system picture, in screen pixels. */
async function pictureBoxes(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const all = (selector: string) => Array.from(document.querySelectorAll(selector)).map((el) => ({ id: (el as HTMLElement).dataset.layerId ?? (el as HTMLElement).dataset.nodeId ?? `${(el as HTMLElement).dataset.from}->${(el as HTMLElement).dataset.to}`, ...box(el) }));
    const captions = Array.from(document.querySelectorAll(".fl-arch-zone-caption")).map((el) => ({ id: el.textContent ?? "", ...box(el), clipped: (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1 }));
    const labels = Array.from(document.querySelectorAll("[data-testid='arch-system-link-label']")).map((el) => ({
      id: `${(el as HTMLElement).dataset.from}->${(el as HTMLElement).dataset.to}`,
      ...box(el),
      clipped: (el as HTMLElement).scrollHeight > (el as HTMLElement).clientHeight + 1
    }));
    return { cards: all("[data-testid='arch-layer']"), nodes: all("[data-testid='arch-system-node']"), labels, captions };
  });
}

type Rect = { id: string; x: number; y: number; width: number; height: number };
const overlaps = (a: Rect, b: Rect, inset = 1) =>
  a.x + inset < b.x + b.width - inset && b.x + inset < a.x + a.width - inset && a.y + inset < b.y + b.height - inset && b.y + inset < a.y + a.height - inset;
function collisions(groups: Rect[][]): string[] {
  const items = groups.flat();
  const out: string[] = [];
  for (let i = 0; i < items.length; i += 1) for (let j = i + 1; j < items.length; j += 1) if (overlaps(items[i]!, items[j]!)) out.push(`${items[i]!.id} × ${items[j]!.id}`);
  return out;
}

const plain = (text: string | null) => stripBidiIsolates(text ?? "").replace(/\s+/g, " ").trim();

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
});

test.afterAll(() => {
  for (const [key, value] of [
    ["MOLECODE_HOME", savedEnv.home],
    ["MOLECODE_SETTINGS_PATH", savedEnv.settings],
    ["MOLECODE_READ_DESIGN_DOCS", savedEnv.docs]
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

for (const language of LANGUAGES) {
  test(`${language}: the top level is the running system with labelled arrows, nothing overlapping (1520 and 820)`, async ({ browser }) => {
    test.setTimeout(240_000);
    const t = createTranslator(language);
    const { server } = await startRig(language);
    try {
      const snap = await waitForAiMap(server);
      const system = snap.architecture!.system!;
      // Every arrow the scripted model drew is backed by the code, so all of them are kept.
      expect(system.links.map((l) => `${l.from}>${l.to}:${l.evidence}`).sort()).toEqual(
        ["customer>orders:entry", "fulfilment>payments:runtime", "orders>fulfilment:runtime", "orders>orders-db:client", "payments>card-network:client", "storefront>orders:runtime"].sort()
      );
      expect(snap.architecture!.layers.find((l) => l.id === "orders")?.zoneId).toBe("shop-backend");
      expect(system.centralFlow?.steps.every((s) => s.modules.length > 0)).toBe(true);

      for (const viewport of VIEWPORTS) {
        const size = `${language} ${viewport.width}x${viewport.height}`;
        const page = await newPage(browser, viewport);
        await page.goto(server.url, { waitUntil: "domcontentloaded" });
        await waitForArchMap(page);
        await settle(page);
        await expect(page.getByTestId("arch-system-node")).toHaveCount(3);
        await expect(page.getByTestId("arch-system-link")).toHaveCount(6);
        await expect(page.getByTestId("arch-zone")).toHaveCount(1);
        // Labels say what flows, in the chosen language, on the map itself.
        const labels = await page.getByTestId("arch-system-link-label").allTextContents();
        expect(labels.map(plain)).toContain(language === "he" ? "מבצע הזמנה" : "place order");
        // The ways in are the actors now: no separate "API request" chips at the top level.
        await expect(page.locator("[data-testid='arch-entry-source'][data-parent-id='root']")).toHaveCount(0);
        // A store says what it is.
        await expect(page.locator("[data-testid='arch-system-node'][data-node-id='orders-db']")).toHaveAttribute(
          "title",
          new RegExp(t("architecture.system.kinds.store"))
        );

        const boxes = await pictureBoxes(page);
        expect(collisions([boxes.cards, boxes.nodes, boxes.labels]), `${size}: cards, nodes and labels`).toEqual([]);
        expect(collisions([boxes.captions, boxes.cards, boxes.nodes, boxes.labels]).filter((c) => c.includes("×")), `${size}: zone caption`).toEqual([]);
        expect(boxes.labels.filter((l) => l.clipped).map((l) => l.id), `${size}: labels fit`).toEqual([]);
        expect(boxes.captions.filter((c) => c.clipped).map((c) => c.id), `${size}: zone names fit`).toEqual([]);
        expect(
          await page.evaluate(collectChromeSafeZoneReport, [...CHROME_SURFACES, "[data-testid='arch-system-node']", "[data-testid='arch-system-link-label']"]),
          `${size}: the picture stays clear of the chrome`
        ).toEqual({ overlaps: [], clipped: [] });
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `system-picture-${language}-${viewport.width}x${viewport.height}.png`) });

        // Pointing at a part lights its arrows and quiets the rest.
        await page.locator("[data-testid='arch-system-node'][data-node-id='orders-db']").hover();
        await expect(page.locator("[data-testid='arch-system-link'][data-to='orders-db']")).toHaveClass(/is-lit/);
        await expect(page.locator("[data-testid='arch-system-link'][data-to='card-network']")).toHaveClass(/is-dimmed/);

        // A store opens its card: what it is and the code that uses it.
        await page.locator("[data-testid='arch-system-node'][data-node-id='orders-db']").click();
        await expect(page.getByTestId("context-card-title")).toHaveText("orders-db");
        await expect(page.getByTestId("context-card-used-by-files")).toContainText("OrderBook.cs");
        await page.keyboard.press("Escape");

        // The central flow is told on the picture: each part numbered, the shown step lit, its code on the card.
        await page.getByTestId("arch-central-flow").click();
        const card = page.getByTestId("context-card");
        await expect(card.getByTestId("context-card-sequence-step")).toHaveCount(14);
        const inView = async (el: ReturnType<typeof card.locator>, what: string) => {
          const body = (await card.locator(".fl-context-card-body").boundingBox())!;
          const b = (await el.boundingBox())!;
          expect(b.y >= body.y - 1 && b.y + b.height <= body.y + body.height + 1, `${size}: ${what} in view on the card (${Math.round(b.y)}+${Math.round(b.height)} in ${Math.round(body.y)}+${Math.round(body.height)})`).toBe(true);
        };
        await inView(card.getByTestId("context-card-sequence-next"), "Next, as the card opens");
        await expect(page.getByTestId("context-card-title")).toHaveText(language === "he" ? "הזמנה מהחנות" : "Placing an order");
        await card.getByTestId("context-card-sequence-next").click();
        await expect(card.locator("[data-testid='context-card-sequence-step'][data-step='1']")).toHaveAttribute("aria-current", "step");
        await expect(page.locator("[data-testid='arch-system-link'][data-from='orders'][data-to='orders-db']")).toHaveClass(/is-lit/);
        await expect(page.locator("[data-testid='arch-system-link'][data-from='storefront']")).toHaveClass(/is-dimmed/);
        await expect(card.getByTestId("context-card-sequence-files")).toContainText("OrderBook.cs");
        await expect(page.locator("[data-testid='arch-flow-step']")).toHaveCount(1);
        await settle(page, 700);
        // The step shown stays clear of the card.
        const cardBox = (await card.boundingBox())!;
        for (const selector of ["[data-testid='arch-layer'][data-layer-id='orders']", "[data-testid='arch-system-node'][data-node-id='orders-db']"]) {
          const b = (await page.locator(selector).boundingBox())!;
          expect(overlaps({ id: "card", ...cardBox }, { id: selector, ...b }), `${size}: ${selector} clear of the card`).toBe(false);
        }
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `system-picture-flow-${language}-${viewport.width}x${viewport.height}.png`) });
        // Deep into a long flow, the step told and the way on are both in view on the card.
        for (let i = 0; i < 11; i += 1) await card.getByTestId("context-card-sequence-next").click();
        await inView(card.locator("[data-testid='context-card-sequence-step'][data-step='12']"), "the step told");
        await inView(card.getByTestId("context-card-sequence-next"), "Next");
        await page.keyboard.press("Escape");

        // Diving still opens a part down to its files; the picture recedes with the rest of the level.
        await page.locator("[data-testid='arch-layer'][data-layer-id='orders'] [data-testid='arch-dive-btn']").click();
        await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", "orders");
        await expect(page.getByTestId("arch-system-link")).toHaveCount(0);
        await page.context().close();
      }
    } finally {
      await server.close();
    }
  });
}

test("the authors' design doc only sharpens names, and is not read when turned off", async ({ browser }) => {
  test.setTimeout(180_000);
  for (const docsOn of [true, false]) {
    if (docsOn) delete process.env.MOLECODE_READ_DESIGN_DOCS;
    else process.env.MOLECODE_READ_DESIGN_DOCS = "0";
    const { server, model } = await startRig("en", { withDesignDoc: true });
    try {
      const snap = await waitForAiMap(server);
      const store = snap.architecture!.system!.nodes.find((n) => n.id === "orders-db");
      expect(store?.name).toBe(docsOn ? "Orders database" : "orders-db");
      expect(snap.architecture!.system!.docs ?? []).toEqual(docsOn ? ["docs/system-design.md"] : []);
      expect(model.seen.systemPrompts.some((p) => p.includes("designDocs"))).toBe(docsOn);
      const page = await newPage(browser, VIEWPORTS[0]);
      await page.goto(server.url, { waitUntil: "domcontentloaded" });
      await waitForArchMap(page);
      await expect(page.locator("[data-testid='arch-system-node'][data-node-id='orders-db'] .fl-arch-sysnode-name")).toHaveText(
        docsOn ? "Orders database" : "orders-db"
      );
      await page.context().close();
    } finally {
      await server.close();
    }
  }
});
