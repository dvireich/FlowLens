import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { runCmd } from "../../src/core/git-utils.js";
import type { DraftOperationInput } from "../../src/core/draft-operation.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import {
  collectChromeSafeZoneReport,
  expectArchInvariants,
  expectInsideSafeArea,
  layerCards,
  settle,
  waitForArchMap
} from "./archMapHelpers.js";

/**
 * Point -> Say -> See -> Build, in both reading directions, at the wide window and at the
 * Copilot canvas: point at a layer, describe the change, see it drawn as one amber draft layer,
 * keep or drop each mark, compare Now and Draft, and build exactly that draft. The AI operation
 * and the agent are stubbed; everything between them is the real product.
 */

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
] as const;
const LANGUAGES = ["en", "he"] as const;

let server: RunningMoleCodeServer | null = null;
const tempDirs: string[] = [];
/** What the stubbed model and agent were asked, newest last. */
const draftPrompts: string[] = [];
const agentPrompts: string[] = [];
let failNextBuild = false;
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-draft-${prefix}-`));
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

/**
 * The stubbed draft operation: reads the level it was given (its last line) and answers with a
 * rename of the layer pointed at, a new layer that layer calls, and one existing call taken away.
 */
function stubDraft(prompt: string): string {
  draftPrompts.push(prompt);
  const input = JSON.parse(prompt.split("\n").pop()!) as DraftOperationInput;
  const he = input.language === "he";
  const pointed = input.scope.kind === "layer" ? input.scope.layerId : input.layers[0]!.id;
  const callOwner = input.layers.find((l) => l.calls.length > 0 && l.id !== pointed) ?? input.layers.find((l) => l.calls.length > 0);
  return JSON.stringify({
    understood: he ? "לתת לשכבה שם שאומר את מי היא משרתת, ולהוסיף יומן ביקורת." : "Name the layer after who it serves, and add an audit log.",
    edits: [
      { op: "rename-layer", layerId: pointed, name: he ? "חזית החנות" : "Storefront", reason: he ? "השם אומר את מי השכבה משרתת." : "The name says who it serves." },
      {
        op: "add-layer",
        name: he ? "יומן ביקורת" : "Audit log",
        purpose: he ? "שומר מי שינה מה ומתי." : "Keeps who changed what, and when.",
        calls: [],
        calledBy: [pointed],
        reason: he ? "כדי לדעת מי שינה הזמנה." : "So we know who changed an order."
      },
      ...(callOwner
        ? [{ op: "remove-call", fromId: callOwner.id, toId: callOwner.calls[0]!.toLayerId, reason: he ? "הקריאה עוברת דרך היומן." : "The call goes through the log now." }]
        : [])
    ]
  });
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  process.env.MOLECODE_SETTINGS_PATH = path.join(tempDir("settings"), "settings.json");
  const repo = tempDir("repo");
  await runCmd("git", ["init", "-b", "main"], repo);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], repo);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], repo);
  writeSampleRepo(repo);
  await runCmd("git", ["add", "-A"], repo);
  await runCmd("git", ["commit", "-m", "Initial shop"], repo);
  // Another view of the same repository (the draft is kept per repository, so it shows there too).
  await runCmd("git", ["branch", "other"], repo);
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: repo },
    draftCompleteFn: async (prompt) => ({ text: stubDraft(prompt) }),
    // The agent is stubbed: it records its brief and makes one small change so a branch is committed.
    changeApplier: async ({ worktreePath, prompt }) => {
      agentPrompts.push(prompt);
      if (failNextBuild) {
        failNextBuild = false;
        throw new Error(`aider exited with code 1 in ${worktreePath}`);
      }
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

async function resetToWorkingTree(): Promise<void> {
  await fetch(`${server!.url}api/draft`, { method: "DELETE" });
  await fetch(`${server!.url}api/target`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "working", input: "" })
  });
}

async function openMap(page: Page, viewport: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(viewport);
  await page.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
}

/** Boxes of every top-level card once the camera has come to rest, to prove comparing Now and Draft never moves one. */
async function cardBoxes(page: Page): Promise<string> {
  let last = "";
  for (let i = 0; i < 40; i += 1) {
    const now = await readCardBoxes(page);
    if (now === last) return now;
    last = now;
    await page.waitForTimeout(150);
  }
  return last;
}

async function readCardBoxes(page: Page): Promise<string> {
  return JSON.stringify(
    await page.locator("[data-testid='arch-layer'][data-parent-id='root']").evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return [el.getAttribute("data-layer-id"), Math.round(r.x), Math.round(r.y), Math.round(r.width)];
      })
    )
  );
}

/**
 * The build's line sits in its own band under the top row: never under "Where you are", the search
 * bar or the repository chip, and its default view has no paths, tool names or raw log lines.
 */
async function expectRunStripCalm(page: Page, label: string): Promise<void> {
  const strip = page.getByTestId("run-strip");
  await expect(strip).toBeVisible();
  const rects = await page.evaluate(() => {
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    return {
      strip: box(document.querySelector("[data-testid='run-strip']")),
      top: [
        ...Array.from(document.querySelectorAll(".fl-strata-mini-pill, [data-testid='chrome-topbar']"))
      ].map(box)
    };
  });
  const s = rects.strip!;
  expect(s.x >= 0 && s.x + s.w <= page.viewportSize()!.width, `${label}: run strip inside the viewport`).toBe(true);
  for (const t of rects.top) {
    if (!t || t.w === 0) continue;
    const overlaps = s.x < t.x + t.w && s.x + s.w > t.x && s.y < t.y + t.h && s.y + s.h > t.y;
    expect(overlaps, `${label}: run strip under the top chrome ${JSON.stringify(t)} vs ${JSON.stringify(s)}`).toBe(false);
  }
  const text = (await strip.innerText()).trim();
  expect(text, `${label}: no paths or tool names in the run strip`).not.toMatch(/[A-Za-z]:\\|\/tmp\/|worktree|aider|copilot|claude|codex|Queued|graph change/i);
  await expect(page.getByTestId("run-strip-log")).toHaveCount(0);
  await page.getByTestId("run-strip-details").click();
  await expect(page.getByTestId("run-strip-log")).toBeVisible();
  await page.getByTestId("run-strip-details").click();
  await expect(page.getByTestId("run-strip-log")).toHaveCount(0);
}

async function expectChromeClear(page: Page, label: string): Promise<void> {
  const report = await page.evaluate(collectChromeSafeZoneReport, [
    "[data-testid='chrome-composer-dock'] .fl-composer-bar",
    "[data-testid='draft-bar']",
    "[data-testid='chrome-omnibar']"
  ]);
  expect(report.overlaps, `${label}: chrome overlaps`).toEqual([]);
  expect(report.clipped, `${label}: clipped chrome text`).toEqual([]);
}

for (const language of LANGUAGES) {
  const t = createTranslator(language);
  test.describe(`design draft (${language})`, () => {
    test.beforeAll(async () => {
      await useLanguage(language);
      await resetToWorkingTree();
    });

    for (const viewport of VIEWPORTS) {
      test(`point, say, see, keep or drop, compare, build @${viewport.width}`, async ({ page }) => {
        await resetToWorkingTree();
        await openMap(page, viewport);
        const tag = `${language}-${viewport.width}`;

        // The old design forms are gone: right-click has Navigate, Layers and Copy only.
        const first = layerCards(page).first();
        const pointedId = (await first.getAttribute("data-layer-id"))!;
        const pointedName = (await first.getAttribute("aria-label"))!;
        const box = (await first.boundingBox())!;
        await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.7, { button: "right" });
        const groups = await page.getByTestId("map-context-menu").locator("[data-group]").evaluateAll((els) => els.map((el) => el.getAttribute("data-group")));
        expect(groups).toEqual(["navigate", "layers", "copy"]);
        await page.keyboard.press("Escape");

        // Point: select the card, then "Change this" opens the composer in Change mode on it.
        await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.7);
        const card = page.getByTestId("context-card");
        await expect(card).toBeVisible();
        await card.locator(".fl-context-card-action.is-change").click();
        const chip = page.getByTestId("composer-scope-chip");
        await expect(chip).toHaveAttribute("data-scope", "pointed");
        expect(stripBidiIsolates((await chip.textContent())!.trim())).toBe(stripBidiIsolates(t("composer.scope.pointed", { label: pointedName })));

        // Say: describe the change and draft it. Nothing is built yet.
        await page.getByTestId("composer-input").fill(language === "he" ? "לקרוא לזה חזית החנות ולהוסיף יומן ביקורת" : "Call it Storefront and add an audit log");
        await page.getByTestId("composer-submit").click();

        // See: one amber draft layer on this level, with the understanding line above the composer.
        const bar = page.getByTestId("draft-bar");
        await expect(bar).toBeVisible();
        await expect(page.getByTestId("draft-understood")).toContainText(language === "he" ? "יומן ביקורת" : "audit log");
        const ghost = page.getByTestId("arch-draft-layer");
        await expect(ghost).toHaveCount(1);
        await expect(ghost).toContainText(language === "he" ? "יומן ביקורת" : "Audit log");
        const rename = page.locator(`[data-testid='arch-draft-tags'][data-layer-id="${pointedId}"] [data-testid='arch-draft-rename']`);
        await expect(rename).toBeVisible();
        await expect(page.locator("[data-testid='arch-draft-call']")).toHaveCount(1);
        await expect(page.locator("[data-testid='layer-sheet'][data-layer-kind='draft']")).toBeVisible();
        expect(draftPrompts[draftPrompts.length - 1]).toContain(`"scope":{"kind":"layer","layerId":"${pointedId}"}`);
        await settle(page);
        await expectArchInvariants(page, `draft ${tag}`);
        await expectInsideSafeArea(page, "[data-testid='arch-layer'][data-parent-id='root'], [data-testid='arch-draft-layer']", `draft ${tag}`);
        await expectChromeClear(page, `draft ${tag}`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-see-${tag}.png`) });

        // A mark opens its reason with Keep / Drop.
        await rename.click();
        const popover = page.getByTestId("draft-popover");
        await expect(popover).toBeVisible();
        await expect(page.getByTestId("draft-popover-reason")).toContainText(language === "he" ? "את מי השכבה משרתת" : "who it serves");
        const pop = (await popover.boundingBox())!;
        const vp = page.viewportSize()!;
        expect(pop.x >= 0 && pop.y >= 0 && pop.x + pop.width <= vp.width && pop.y + pop.height <= vp.height).toBe(true);
        // It sits beside the mark it explains, never over it.
        const mark = (await rename.boundingBox())!;
        const covers = pop.x < mark.x + mark.width && pop.x + pop.width > mark.x && pop.y < mark.y + mark.height && pop.y + pop.height > mark.y;
        expect(covers, "the popover covers its mark").toBe(false);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-reason-${tag}.png`) });
        await page.getByTestId("draft-keep").click();
        await expect(popover).toHaveCount(0);
        await expect(rename).toHaveClass(/is-kept/);

        // The keyboard reaches every mark; Delete drops the one in focus.
        await ghost.focus();
        await page.keyboard.press("Delete");
        await expect(ghost).toHaveCount(0);
        await expect(page.locator("[data-testid='arch-draft-call']")).toHaveCount(0);
        await expect(bar).toContainText(stripBidiIsolates(t("design.bar.changes", { count: 2 })).replace(/[\u2068\u2069]/g, ""));

        // Now | Draft compares with the map as it is; no card and no camera moves.
        await settle(page);
        const before = await cardBoxes(page);
        await page.keyboard.press("\\");
        await expect(page.getByTestId("draft-view-now")).toHaveAttribute("aria-pressed", "true");
        await expect(rename).toBeHidden();
        await expect(page.locator("[data-testid='layer-sheet'][data-layer-kind='draft']")).toHaveCount(0);
        // The draft goes at once: it never lifts away over the map you compare it with.
        await expect(page.getByTestId("layer-sheet-leaving")).toHaveCount(0);
        expect(await cardBoxes(page)).toBe(before);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-now-${tag}.png`) });
        await page.getByTestId("draft-view-draft").click();
        await expect(rename).toBeVisible();
        expect(await cardBoxes(page)).toBe(before);

        // Build: Ctrl+Enter sends exactly the reviewed draft to the agent; its PR comes back as Changes.
        const runs = agentPrompts.length;
        const [apply] = await Promise.all([
          page.waitForRequest((r) => r.url().endsWith("/api/apply")),
          page.keyboard.press("Control+Enter")
        ]);
        expect(JSON.parse(apply.postData() ?? "{}")).toMatchObject({ mode: "pr", draft: true });
        const strip = page.getByTestId("run-strip");
        await expect(strip).toHaveAttribute("data-state", "done", { timeout: 60_000 });
        expect(agentPrompts).toHaveLength(runs + 1);
        const brief = agentPrompts[agentPrompts.length - 1]!;
        expect(brief).toContain(`"op":"rename-layer","layerId":"${pointedId}"`);
        // The dropped new layer is named as not to make, and never sent as an edit.
        expect(brief).toContain("Do not make them:");
        expect(brief).not.toContain('"op":"add-layer"');
        await expect(bar).toHaveCount(0);
        // No origin here: the change is saved on a new branch, said in plain words.
        await expect.poll(async () => stripBidiIsolates(await strip.innerText())).toContain(stripBidiIsolates(t("banners.agentRun.savedOnBranch")));
        // "Done" only once the map shows the new branch.
        await expect.poll(async () => stripBidiIsolates(await page.getByTestId("run-strip-phase").innerText())).toBe(stripBidiIsolates(t("banners.agentRun.showingChanges")));
        await expectRunStripCalm(page, `built ${tag}`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-built-${tag}.png`) });
        await resetToWorkingTree();
      });

      test(`refine by hand: rename, take a call away, draw one, and undo @${viewport.width}`, async ({ page }) => {
        await resetToWorkingTree();
        await openMap(page, viewport);
        const tag = `${language}-${viewport.width}`;
        await page.locator(".fl-composer-mode-btn.is-build").click();
        await page.getByTestId("composer-input").fill(language === "he" ? "להוסיף יומן ביקורת" : "Add an audit log");
        await page.getByTestId("composer-submit").click();
        await expect(page.getByTestId("draft-bar")).toBeVisible();
        const undo = page.getByTestId("draft-undo");
        await expect(undo).toHaveCount(0);
        const popover = page.getByTestId("draft-popover");
        const reason = page.getByTestId("draft-popover-reason");

        // Rename a new layer in place; the AI's reason for it stays.
        const ghost = page.getByTestId("arch-draft-layer");
        await ghost.click();
        await page.getByTestId("draft-rename").click();
        const newName = language === "he" ? "מעקב שינויים" : "Change trail";
        await page.getByTestId("draft-rename-input").fill(newName);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-rename-${tag}.png`) });
        await page.getByTestId("draft-rename-save").click();
        await expect(popover).toHaveCount(0);
        await expect(ghost).toContainText(newName);
        await expect(undo).toBeVisible();
        await ghost.click();
        await expect(reason).toContainText(language === "he" ? "מי שינה הזמנה" : "who changed an order");
        await page.keyboard.press("Escape");
        await expect(popover).toHaveCount(0);

        // × takes a call away; it is marked as the user's own.
        const removed = page.getByTestId("arch-draft-call-remove");
        const removedBefore = await removed.count();
        const cut = page.getByTestId("draft-tweak-cut").first();
        const cutCall = (await cut.getAttribute("data-call"))!;
        await cut.click();
        await expect(removed).toHaveCount(removedBefore + 1);
        await expect(page.locator(`[data-testid='draft-tweak-cut'][data-call="${cutCall}"]`)).toHaveCount(0);
        await page.locator(`[data-testid='arch-draft-call-remove'][data-call="${cutCall}"]`).click();
        await expect(reason).toHaveText(t("design.popover.byUser"));
        await page.keyboard.press("Escape");

        // Ctrl+Z steps back one change.
        await page.keyboard.press("Control+z");
        await expect(removed).toHaveCount(removedBefore);
        await expect(ghost).toContainText(newName);

        // Drag from a card's edge handle to another card draws a call.
        const added = page.getByTestId("arch-draft-call-add");
        const addedBefore = await added.count();
        const handle = (await page.getByTestId("draft-tweak-connect").first().boundingBox())!;
        await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
        await page.mouse.down();
        const target = page.getByTestId("draft-tweak-target").first();
        await expect(target).toBeVisible();
        const to = (await target.boundingBox())!;
        await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
        await expect(target).toHaveClass(/is-over/);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-connect-drag-${tag}.png`) });
        await page.mouse.up();
        await expect(added).toHaveCount(addedBefore + 1);
        await expect(page.getByTestId("draft-tweak-target")).toHaveCount(0);

        // The same from the keyboard: Enter on the handle, Esc stops, Enter on the card draws it.
        const keyFrom = (await page.getByTestId("draft-tweak-connect").last().getAttribute("data-connect-from"))!;
        const keyHandle = page.locator(`[data-testid='draft-tweak-connect'][data-connect-from="${keyFrom}"]`);
        await keyHandle.focus();
        await page.keyboard.press("Enter");
        // The draft bar says how to finish, in place of what MoleCode understood.
        await expect(page.getByTestId("draft-connecting")).toBeVisible();
        await expect(page.getByTestId("draft-tweak-target").first()).toBeFocused();
        await settle(page);
        await expectChromeClear(page, `connecting ${tag}`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-connect-keys-${tag}.png`) });
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("draft-connecting")).toHaveCount(0);
        await expect(keyHandle).toBeFocused();
        await expect(page.getByTestId("draft-bar")).toBeVisible();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await expect(added).toHaveCount(addedBefore + 2);
        // Focus goes back to where the call was drawn from: its handle, or its card once it can call nothing more.
        await expect
          .poll(() => page.evaluate((id) => (document.activeElement?.closest(`[data-connect-from="${id}"], [data-layer-id="${id}"]`) ?? null) !== null, keyFrom))
          .toBe(true);

        // The Undo button steps back too, one change at a time; never while comparing with Now.
        await page.getByTestId("draft-view-now").click();
        await expect(undo).toBeDisabled();
        await page.getByTestId("draft-view-draft").click();
        await undo.click();
        await expect(added).toHaveCount(addedBefore + 1);
        await settle(page);
        await expectArchInvariants(page, `tweaked ${tag}`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-tweaked-${tag}.png`) });
        await resetToWorkingTree();
      });
    }

    if (language === "en") {
      test("an Undo answered after the map switched to another branch changes nothing on it", async ({ page }) => {
        await resetToWorkingTree();
        await openMap(page, VIEWPORTS[0]);
        await page.locator(".fl-composer-mode-btn.is-build").click();
        await page.getByTestId("composer-input").fill("Add an audit log");
        await page.getByTestId("composer-submit").click();
        await expect(page.getByTestId("draft-bar")).toBeVisible();
        await page.getByTestId("draft-tweak-cut").first().click();
        const undo = page.getByTestId("draft-undo");
        await expect(undo).toBeEnabled();
        // The server answers at once; the answer reaches the page only after the switch.
        let release!: () => void;
        const gate = new Promise<void>((resolve) => (release = resolve));
        await page.route("**/api/draft/undo", async (route) => {
          const response = await route.fetch();
          await gate;
          await route.fulfill({ response });
        });
        const answered = page.waitForResponse((r) => r.url().endsWith("/api/draft/undo"));
        await undo.click();
        const switched = await fetch(`${server!.url}api/target`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "branch", branch: "other" })
        });
        expect(switched.ok).toBe(true);
        await expect(page.getByTestId("chrome-topbar")).toContainText("other");
        release();
        await answered;
        // Something that should not happen: give it a moment, then look once (a retrying assertion
        // would wait for the message to time out and pass anyway).
        await page.waitForTimeout(600);
        expect(await page.getByText(t("design.bar.undone")).count()).toBe(0);
        await page.unroute("**/api/draft/undo");

        // A refusal that arrives after the switch is about a draft no longer shown: not said either.
        await fetch(`${server!.url}api/target`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "working", input: "" })
        });
        await expect(page.getByTestId("chrome-topbar")).not.toContainText("other");
        await page.getByTestId("draft-tweak-cut").first().click();
        await expect(undo).toBeEnabled();
        let refuse!: () => void;
        const refusal = new Promise<void>((resolve) => (refuse = resolve));
        await page.route("**/api/draft/undo", async (route) => {
          await refusal;
          await route.fulfill({
            status: 409,
            contentType: "application/json",
            body: JSON.stringify({ error: t("design.errors.draftChanged"), errors: [{ code: "draftChanged" }] })
          });
        });
        const refused = page.waitForResponse((r) => r.url().endsWith("/api/draft/undo"));
        await undo.click();
        await fetch(`${server!.url}api/target`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "branch", branch: "other" })
        });
        await expect(page.getByTestId("chrome-topbar")).toContainText("other");
        refuse();
        await refused;
        await page.waitForTimeout(600);
        expect(await page.getByText(t("design.errors.draftChanged")).count()).toBe(0);
        await page.unroute("**/api/draft/undo");
        await resetToWorkingTree();
      });
    }

    test("a build that stops says why in one plain sentence, keeps the log behind Details, and tries again", async ({ page }) => {
      await resetToWorkingTree();
      await openMap(page, VIEWPORTS[1]);
      await page.locator(".fl-composer-mode-btn.is-build").click();
      await page.getByTestId("composer-input").fill("Add an audit log");
      await page.getByTestId("composer-submit").click();
      await expect(page.getByTestId("draft-bar")).toBeVisible();
      failNextBuild = true;
      await page.getByTestId("draft-build").click();
      const strip = page.getByTestId("run-strip");
      await expect(strip).toHaveAttribute("data-state", "error", { timeout: 60_000 });
      await expect.poll(async () => stripBidiIsolates(await page.getByTestId("run-strip-phase").innerText())).toBe(stripBidiIsolates(t("banners.agentRun.failures.agent")));
      await expectRunStripCalm(page, `stopped ${language}`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-stopped-${language}-820.png`) });
      // The draft is still there to try again.
      await expect(page.getByTestId("draft-bar")).toBeVisible();
      await page.getByTestId("run-strip-retry").click();
      await expect(strip).toHaveAttribute("data-state", "done", { timeout: 60_000 });
    });

    test("pointing at nothing drafts for the whole level, and discarding clears the draft", async ({ page }) => {
      await resetToWorkingTree();
      await openMap(page, VIEWPORTS[1]);
      await page.locator(".fl-composer-mode-btn.is-build").click();
      const chip = page.getByTestId("composer-scope-chip");
      await expect(chip).toHaveAttribute("data-scope", "level");
      expect(stripBidiIsolates((await chip.textContent())!.trim())).toBe(t("composer.scope.thisLevel"));
      await page.getByTestId("composer-input").fill("Add an audit log");
      await page.getByTestId("composer-submit").click();
      await expect(page.getByTestId("draft-bar")).toBeVisible();
      expect(draftPrompts[draftPrompts.length - 1]).toContain('"scope":{"kind":"level"}');
      // Ctrl+Enter while asking a question never builds the draft.
      let applied = false;
      page.on("request", (r) => {
        if (r.url().endsWith("/api/apply")) applied = true;
      });
      await page.locator(".fl-composer-mode-btn").first().click();
      await page.getByTestId("composer-input").fill("What does pricing do?");
      await page.getByTestId("composer-input").press("Control+Enter");
      // Nor with focus on one of its buttons.
      await page.locator(".fl-composer-mode-btn").first().focus();
      await page.keyboard.press("Control+Enter");
      await page.waitForTimeout(400);
      expect(applied).toBe(false);
      await page.getByTestId("draft-discard").click();
      await expect(page.getByTestId("draft-bar")).toHaveCount(0);
      await expect(page.getByTestId("arch-draft-layer")).toHaveCount(0);
      expect((await (await fetch(`${server!.url}api/draft`)).json()).draft).toBeNull();
    });
  });
}
