import { expect, test, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { runCmd } from "../../src/core/git-utils.js";
import {
  startMoleCodeServer,
  type RunningMoleCodeServer
} from "../../src/server/http-server.js";
import { layerCards, settle, waitForArchMap } from "./archMapHelpers.js";

/**
 * The map's right-click menu, in both reading directions and at a wide and a narrow window:
 * it opens at the pointer inside the window, closes on Esc, and works from the keyboard alone.
 */

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
] as const;
const LANGUAGES = ["en", "he"] as const;

let server: RunningMoleCodeServer | null = null;
let repoDir = "";
/** What the stubbed agent was asked to do, newest last. */
const agentPrompts: string[] = [];
const tempDirs: string[] = [];
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-menu-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

function write(repo: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
  fs.writeFileSync(path.join(repo, rel), text);
}

/** A small shop: an HTTP API over an orders domain over a data layer. */
function writeSampleRepo(repo: string): void {
  write(repo, "src/api/server.ts", `import { createOrderRoute } from "./routes";\nexport function startServer() {\n  return createOrderRoute();\n}\n`);
  write(repo, "src/api/routes.ts", `import { placeOrder } from "../domain/orders";\nimport { refundOrder } from "../domain/refunds";\nexport function createOrderRoute() {\n  return { post: (sku: string) => placeOrder(sku), refund: (id: string) => refundOrder(id) };\n}\n`);
  write(repo, "src/domain/orders.ts", `import { priceOf } from "./pricing";\nimport { saveOrder } from "../data/orderRepository";\nexport function placeOrder(sku: string) {\n  if (!sku) throw new Error("sku required");\n  return saveOrder({ sku, total: priceOf(sku) });\n}\n`);
  write(repo, "src/domain/pricing.ts", `export function priceOf(sku: string): number {\n  return sku.length * 10;\n}\n`);
  write(repo, "src/domain/refunds.ts", `import { loadOrder, saveOrder } from "../data/orderRepository";\nexport function refundOrder(id: string) {\n  const order = loadOrder(id);\n  return saveOrder({ ...order, total: 0 });\n}\n`);
  write(repo, "src/data/orderRepository.ts", `import { db } from "./db";\nexport function saveOrder(order: { sku: string; total: number }) {\n  return db.insert("orders", order);\n}\nexport function loadOrder(id: string) {\n  return db.find("orders", id) as { sku: string; total: number };\n}\n`);
  write(repo, "src/data/db.ts", `export const db = {\n  insert: (table: string, row: unknown) => ({ table, row }),\n  find: (table: string, id: string) => ({ table, id, sku: "x", total: 1 })\n};\n`);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  process.env.MOLECODE_SETTINGS_PATH = path.join(tempDir("settings"), "settings.json");
  const repo = tempDir("repo");
  repoDir = repo;
  await runCmd("git", ["init", "-b", "main"], repo);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], repo);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], repo);
  writeSampleRepo(repo);
  await runCmd("git", ["add", "-A"], repo);
  await runCmd("git", ["commit", "-m", "Initial shop"], repo);
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: repo },
    // The agent is stubbed: it records its brief and makes one small change so a branch is committed.
    changeApplier: async ({ worktreePath, prompt }) => {
      agentPrompts.push(prompt);
      write(worktreePath, `src/agent-run-${agentPrompts.length}.ts`, `export const run = ${agentPrompts.length};\n`);
    }
  });
});

test.afterAll(async () => {
  await server?.close();
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  for (const dir of tempDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Windows can still hold a file of the agent worktree for a moment.
    }
  }
});

async function useLanguage(language: "en" | "he"): Promise<void> {
  const res = await fetch(`${server!.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(res.ok).toBe(true);
}

/** Discards every saved proposal, so each test starts from the plain map. */
async function discardAllPlans(): Promise<void> {
  const res = await fetch(`${server!.url}api/plans`);
  const { plans } = (await res.json()) as { plans: Array<{ id: string }> };
  for (const plan of plans) await fetch(`${server!.url}api/plans/${plan.id}`, { method: "DELETE" });
}

function savedPlanFiles(): string[] {
  const dir = path.join(repoDir, ".molecode", "plans");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
}

async function openMap(page: Page, viewport: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(viewport);
  await page.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
}

function menu(page: Page): Locator {
  return page.getByTestId("map-context-menu");
}

/** The menu item with this catalog label (bidi isolates removed). */
function item(page: Page, label: string): Locator {
  return menu(page).locator(`[data-menu-item][data-label="${stripBidiIsolates(label)}"]`);
}

/** A point on a card away from its buttons. */
async function cardPoint(card: Locator): Promise<{ x: number; y: number }> {
  const box = (await card.boundingBox())!;
  return { x: Math.round(box.x + box.width * 0.4), y: Math.round(box.y + box.height * 0.7) };
}

async function expectInsideWindow(page: Page, box: { x: number; y: number; width: number; height: number }) {
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
}

for (const language of LANGUAGES) {
  const t = createTranslator(language);
  const rtl = language === "he";
  test.describe(`map context menu (${language})`, () => {
    test.beforeAll(async () => useLanguage(language));

    for (const viewport of VIEWPORTS) {
      test(`right-click opens at the pointer inside the window and Esc closes it @${viewport.width}`, async ({ page }) => {
        await openMap(page, viewport);
        const card = layerCards(page).first();
        const at = await cardPoint(card);
        await page.mouse.click(at.x, at.y, { button: "right" });
        await expect(menu(page)).toBeVisible();
        await expect(menu(page)).toHaveAttribute("aria-label", t("mapMenu.ariaLabel", { name: (await card.getAttribute("aria-label"))! }));
        const ring = (await page.getByTestId("map-menu-target").boundingBox())!;
        const cardBox = (await card.boundingBox())!;
        expect(Math.abs(ring.x + 3 - cardBox.x) + Math.abs(ring.width - 6 - cardBox.width)).toBeLessThanOrEqual(2);

        const box = (await menu(page).boundingBox())!;
        await expectInsideWindow(page, box);
        // It opens from the pointer toward the reading direction (or flips to stay inside).
        const side = await menu(page).getAttribute("data-side");
        const edgeAtPointer = (rtl ? side === "end" : side === "start") ? box.x + box.width : box.x;
        expect(Math.abs(edgeAtPointer - at.x)).toBeLessThanOrEqual(2);
        expect(box.y <= at.y + 1 && box.y + box.height >= at.y - 1).toBe(true);
        for (const label of ["mapMenu.items.diveIn", "mapMenu.items.viewCode", "mapMenu.items.ask", "mapMenu.items.changes", "mapMenu.items.copyLink"] as const) {
          await expect(item(page, t(label))).toHaveCount(1);
        }
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `menu-layer-${language}-${viewport.width}.png`) });

        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);
        await expect(page.getByTestId("map-menu-target")).toHaveCount(0);
        // Esc closed only the menu: nothing else on the map reacted to it.
        await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", "root");
      });
    }


    for (const viewport of VIEWPORTS) {
      test(`split and remove draw as the planned layer, are kept with the repository and can be discarded @${viewport.width}`, async ({ page }) => {
        await discardAllPlans();
        await openMap(page, viewport);
        const first = layerCards(page).first();
        const second = layerCards(page).nth(1);
        const firstId = (await first.getAttribute("data-layer-id"))!;
        const secondId = (await second.getAttribute("data-layer-id"))!;

        // Split: the dialog suggests two parts from the evidence; submitting draws two ghost layers.
        let at = await cardPoint(first);
        await page.mouse.click(at.x, at.y, { button: "right" });
        await item(page, t("design.menu.split")).click();
        const dialog = page.getByTestId("design-dialog");
        await expect(dialog).toBeVisible();
        await expectInsideWindow(page, (await dialog.boundingBox())!);
        const parts = dialog.getByTestId("design-split-part");
        await expect(parts).toHaveCount(2);
        for (const part of await parts.all()) await expect(part.locator("[data-member-id]").first()).toBeVisible();
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `design-split-dialog-${language}-${viewport.width}.png`) });
        await dialog.getByTestId("design-submit").click();
        await expect(dialog).toHaveCount(0);
        const split = page.locator(`[data-testid='arch-plan-split'][data-layer-id="${firstId}"]`);
        await expect(split).toBeVisible();
        await expect(split.getByTestId("arch-plan-ghost")).toHaveCount(2);
        await expect(page.locator("[data-testid='layer-sheet'][data-layer-kind='planned']")).toBeVisible();
        expect(savedPlanFiles()).toHaveLength(1);

        // Remove: the layer's name is struck through.
        at = await cardPoint(second);
        await page.mouse.click(at.x, at.y, { button: "right" });
        await item(page, t("design.menu.remove")).click();
        await page.getByTestId("design-submit").click();
        const removed = page.locator(`[data-testid='arch-layer'][data-layer-id="${secondId}"]`);
        await expect(removed).toHaveClass(/is-planned-remove/);
        await expect(page.locator(`[data-testid='arch-plan-tags'][data-layer-id="${secondId}"] [data-testid='arch-plan-remove']`)).toBeVisible();
        expect(await removed.locator(".fl-arch-layer-name").evaluate((el) => getComputedStyle(el).textDecorationLine)).toContain("line-through");
        expect(savedPlanFiles()).toHaveLength(2);
        await settle(page);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `design-planned-${language}-${viewport.width}.png`) });

        // The proposals survive a reload, and the menu edits or discards them.
        await page.reload({ waitUntil: "networkidle" });
        await waitForArchMap(page);
        await expect(split.getByTestId("arch-plan-ghost")).toHaveCount(2);
        at = await cardPoint(first);
        await page.mouse.click(at.x, at.y, { button: "right" });
        await menu(page).locator("[data-group='proposal'] [data-menu-item]").first().click();
        await expect(page.getByTestId("design-dialog")).toBeVisible();
        await page.getByTestId("design-discard").click();
        await expect(split).toHaveCount(0);
        expect(savedPlanFiles()).toHaveLength(1);
        await discardAllPlans();
      });
    }

    for (const viewport of VIEWPORTS) {
      test(`"Implement with agent" sends the proposal's structured delta to the agent @${viewport.width}`, async ({ page }) => {
        await discardAllPlans();
        await openMap(page, viewport);
        const card = layerCards(page).first();
        const layerId = (await card.getAttribute("data-layer-id"))!;
        const at = await cardPoint(card);
        await page.mouse.click(at.x, at.y, { button: "right" });
        await item(page, t("design.menu.split")).click();
        await page.getByTestId("design-submit").click();
        const offer = page.getByTestId("toast-action");
        await expect(offer).toHaveText(t("design.menu.implement"));
        const planId = path.basename(savedPlanFiles()[0]!, ".json");

        const [apply] = await Promise.all([page.waitForRequest((r) => r.url().endsWith("/api/apply")), offer.click()]);
        expect(JSON.parse(apply.postData() ?? "{}")).toMatchObject({ mode: "pr", designPlanIds: [planId] });
        await expect(page.locator(".fl-agent-banner")).toHaveClass(/status-succeeded/, { timeout: 60_000 });

        // The agent got the design delta itself and the modules it touches, not just a sentence.
        const brief = agentPrompts[agentPrompts.length - 1]!;
        expect(brief).toContain(`"op":"split-layer","layerId":"${layerId}"`);
        expect(brief).toMatch(/src\/api\/(routes|server)\.ts/);
        expect(brief).toContain("Restructure the code so a map built from it shows the new design");
        // Implemented proposals become the pull request's change layer, so they leave the plan.
        await expect.poll(() => savedPlanFiles().length).toBe(0);

        await fetch(`${server!.url}api/target`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "working", input: "" })
        });
      });
    }
    for (const viewport of VIEWPORTS) {
      test(`a menu taller than the window scrolls under the wheel and stays open @${viewport.width}`, async ({ page }) => {
        await discardAllPlans();
        await openMap(page, viewport);
        const card = layerCards(page).first();
        // Three proposals on the layer add their own group, so the whole menu no longer fits the window.
        const layerId = (await card.getAttribute("data-layer-id"))!;
        for (const name of ["Storefront", "Checkout", "Catalog"]) {
          const res = await fetch(`${server!.url}api/plans`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ delta: { op: "rename-layer", layerId, name } })
          });
          expect(res.ok).toBe(true);
        }
        await page.reload({ waitUntil: "networkidle" });
        await waitForArchMap(page);
        await settle(page);

        const at = await cardPoint(card);
        await page.mouse.click(at.x, at.y, { button: "right" });
        await expect(menu(page)).toBeVisible();
        await expect(menu(page).locator("[data-group='proposal'] [data-menu-item]")).toHaveCount(3);
        const scroller = page.getByTestId("map-context-menu-scroll");
        // It first fits by folding the less-used groups; opening them makes it scroll.
        const folded = menu(page).locator("[data-unfold]");
        expect(await folded.count()).toBeGreaterThan(0);
        expect(await scroller.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `menu-folded-${language}-${viewport.width}.png`) });
        while ((await folded.count()) > 0) await folded.first().click();
        await expect(menu(page).locator("[data-group='copy'] [data-menu-item]")).toHaveCount(3);
        expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight + 1)).toBe(true);
        await expectInsideWindow(page, (await menu(page).boundingBox())!);
        await expect(menu(page)).toHaveAttribute("data-more-below", "true");

        // The wheel over the menu scrolls it; the map under it doesn't move and the menu stays open.
        const cardBefore = (await card.boundingBox())!;
        const box = (await menu(page).boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, 120);
        await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        await page.mouse.wheel(0, 2000);
        await page.waitForTimeout(300);
        await expect(menu(page)).toBeVisible();
        await expect(menu(page)).toHaveAttribute("data-more-above", "true");
        await expect(menu(page)).toHaveAttribute("data-more-below", "false");
        expect(await card.boundingBox()).toEqual(cardBefore);
        await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", "root");
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `menu-scrolled-${language}-${viewport.width}.png`) });

        // The last item is reachable: it is on screen and nothing covers it.
        const last = item(page, t("mapMenu.items.copyLink"));
        const lastBox = (await last.boundingBox())!;
        await expectInsideWindow(page, lastBox);
        const hit = await page.evaluate(
          ({ x, y }) => (document.elementFromPoint(x, y)?.closest("[data-menu-item]") as HTMLElement | null)?.dataset.menuItem,
          { x: lastBox.x + lastBox.width / 2, y: lastBox.y + lastBox.height / 2 }
        );
        expect(hit).toBe("copy:link");

        // From the keyboard, the focused item is scrolled into view.
        await page.keyboard.press("Home");
        await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0);
        await page.keyboard.press("End");
        await expect.poll(() => scroller.evaluate((el) => Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight - 1)).toBe(true);

        // A wheel that starts on the map closes the menu (and moves the map as usual).
        const vp = page.viewportSize()!;
        const outside = rtl ? { x: vp.width - 60, y: vp.height / 2 } : { x: 60, y: vp.height / 2 };
        const menuBox = (await menu(page).boundingBox())!;
        expect(outside.x < menuBox.x || outside.x > menuBox.x + menuBox.width).toBe(true);
        await page.mouse.move(outside.x, outside.y);
        await page.mouse.wheel(0, 120);
        await expect(menu(page)).toHaveCount(0);
        await discardAllPlans();
      });
    }

    test("the menu is keyboard navigable: Shift+F10 on a focused card, arrows, Enter", async ({ page }) => {
      await openMap(page, VIEWPORTS[0]);
      const card = layerCards(page).first();
      const layerId = (await card.getAttribute("data-layer-id"))!;
      await card.focus();
      await page.keyboard.press("Shift+F10");
      await expect(menu(page)).toBeVisible();
      const focusedLabel = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.label ?? "");
      await expect.poll(focusedLabel).toBe(stripBidiIsolates(t("mapMenu.items.diveIn")));
      await page.keyboard.press("ArrowDown");
      await expect.poll(focusedLabel).toBe(stripBidiIsolates(t("mapMenu.items.viewCode")));
      await page.keyboard.press("End");
      await expect.poll(focusedLabel).toBe(stripBidiIsolates(t("mapMenu.items.copyLink")));
      await page.keyboard.press("ArrowDown");
      await expect.poll(focusedLabel).toBe(stripBidiIsolates(t("mapMenu.items.diveIn")));
      // Esc returns focus to the card; the menu key opens it again.
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.layerId)).toBe(layerId);
      await page.keyboard.press("ContextMenu");
      await expect(menu(page)).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(menu(page)).toHaveCount(0);
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", layerId);
    });

    test("empty space offers the map's own actions, and a copied link opens that place", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await openMap(page, VIEWPORTS[0]);
      const vp = page.viewportSize()!;
      // A spot on the map clear of every card and call.
      const free = await page.evaluate(({ w, h }) => {
        for (let y = 120; y < h - 120; y += 24) {
          for (let x = 40; x < w - 40; x += 24) {
            const el = document.elementFromPoint(x, y);
            if (el && el.closest("[data-testid='world-map']") && !el.closest("[data-testid='arch-layer'], [data-testid='arch-call'], button, [data-testid^='chrome-']")) {
              return { x, y };
            }
          }
        }
        return null;
      }, { w: vp.width, h: vp.height });
      expect(free).not.toBeNull();
      await page.mouse.click(free!.x, free!.y, { button: "right" });
      await expect(item(page, t("mapMenu.items.fitToView"))).toBeVisible();
      await item(page, t("mapMenu.items.settings")).click();
      await expect(menu(page)).toHaveCount(0);
      await expect(page.locator("[role='dialog']").first()).toBeVisible();
      await page.keyboard.press("Escape");

      const card = layerCards(page).nth(1);
      const layerId = (await card.getAttribute("data-layer-id"))!;
      const at = await cardPoint(card);
      await page.mouse.click(at.x, at.y, { button: "right" });
      await item(page, t("mapMenu.items.copyLink")).click();
      await expect(page.getByTestId("toast-info")).toBeVisible();
      const link = await page.evaluate(() => navigator.clipboard.readText());
      expect(link).toContain("#focus=");
      await page.goto(link, { waitUntil: "networkidle" });
      await waitForArchMap(page);
      await expect(page.getByTestId("context-card")).toBeVisible();
      await expect(page.locator(`[data-testid='arch-layer'][data-layer-id="${layerId}"]`)).toHaveClass(/is-selected/);
      await settle(page);
    });
  });
}
