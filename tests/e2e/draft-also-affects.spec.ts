import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import type { DraftOperationInput } from "../../src/core/draft-operation.js";
import type { DesignDraft } from "../../src/core/types.js";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { collectChromeSafeZoneReport, fetchArchSnapshot, settle, waitForArchMap } from "./archMapHelpers.js";

/**
 * "Also affects": a draft drawn on one level can need code in a part elsewhere on the map. The
 * draft bar says so, Review says why and lets the user include it in the build, and the map marks
 * where it sits (its card, and the levels on the way in "Where you are"). Run on MoleCode itself,
 * which has levels inside levels, with the draft operation stubbed, in both reading directions.
 */

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
] as const;
const LANGUAGES = ["en", "he"] as const;

let server: RunningMoleCodeServer | null = null;
const saved = { home: process.env.MOLECODE_HOME, settings: process.env.MOLECODE_SETTINGS_PATH, log: process.env.MOLECODE_AI_LOG };
const tempDirs: string[] = [];
/** The part elsewhere the stub says the change also needs, as the last request saw it. */
let affected: { id: string; name: string } | null = null;
/** Whether the stub names the part elsewhere (a later answer may stop naming it). */
let namesAffected = true;

/** The stubbed draft operation: one behaviour change here, and the first part elsewhere it also needs. */
function stubDraft(prompt: string): string {
  const input = JSON.parse(prompt.split("\n").pop()!) as DraftOperationInput;
  const he = input.language === "he";
  const there = namesAffected ? input.elsewhere[0] : undefined;
  if (there) affected = { id: there.id, name: there.name };
  return JSON.stringify({
    understood: he ? "לשמור רישום של כל שינוי." : "Keep a record of each change.",
    edits: [
      {
        op: "change-behaviour",
        layerId: input.layers[0]!.id,
        what: he ? "שומר רישום של כל שינוי" : "Keeps a record of each change",
        reason: he ? "כדי לדעת מי שינה מה." : "So we know who changed what."
      }
    ],
    ...(there ? { alsoAffects: [{ layerId: there.id, why: he ? "הוא צריך להעביר הלאה מי ביצע את השינוי." : "It has to pass on who made the change." }] } : {})
  });
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-also-home-"));
  tempDirs.push(home);
  process.env.MOLECODE_HOME = home;
  process.env.MOLECODE_SETTINGS_PATH = path.join(home, "settings.json");
  process.env.MOLECODE_AI_LOG = "0";
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    prefetchLanguages: false,
    initialTarget: { cwd: process.cwd() },
    aiCompleteFn: async () => {
      throw new Error("Only the draft is stubbed.");
    },
    draftCompleteFn: async (prompt) => ({ text: stubDraft(prompt) }),
    // A build that stops as soon as the agent starts: nothing is committed, and Retry is offered.
    changeApplier: async () => {
      throw new Error("The agent stopped.");
    }
  });
});

test.afterAll(async () => {
  await server?.close();
  for (const [key, value] of [
    ["MOLECODE_HOME", saved.home],
    ["MOLECODE_SETTINGS_PATH", saved.settings],
    ["MOLECODE_AI_LOG", saved.log]
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

async function useLanguage(language: (typeof LANGUAGES)[number]): Promise<void> {
  const res = await fetch(`${server!.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(res.ok).toBe(true);
}

async function openMap(page: Page, viewport: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(viewport);
  await page.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
}

async function expectChromeClear(page: Page, label: string): Promise<void> {
  const report = await page.evaluate(collectChromeSafeZoneReport, [
    "[data-testid='chrome-composer-dock'] .fl-composer-bar",
    "[data-testid='draft-bar']"
  ]);
  expect(report.overlaps, `${label}: chrome overlaps`).toEqual([]);
  expect(report.clipped, `${label}: clipped chrome text`).toEqual([]);
}

for (const language of LANGUAGES) {
  const t = createTranslator(language);
  for (const viewport of VIEWPORTS) {
    test(`a draft says where else it needs code, and the build goes there only once included (${language} @${viewport.width})`, async ({ page }) => {
      await fetch(`${server!.url}api/draft`, { method: "DELETE" });
      await useLanguage(language);
      await openMap(page, viewport);
      const tag = `${language}-${viewport.width}`;

      // Dive into a top-level layer that has layers inside, and describe a change there.
      const snapshot = await fetchArchSnapshot(page, server!.url);
      const level = snapshot.architecture!.layers.find((l) => l.childCount >= 2)!;
      await page.locator(`[data-testid='arch-layer'][data-layer-id="${level.id}"] [data-testid='arch-dive-btn']`).click();
      await expect(page.locator("[data-testid='world-map']")).toHaveAttribute("data-focus-layer", level.id);
      await settle(page);
      await page.locator(".fl-composer-mode-btn.is-build").click();
      await page.getByTestId("composer-input").fill(language === "he" ? "לשמור רישום של כל שינוי" : "Keep a record of each change");
      await page.getByTestId("composer-submit").click();
      await expect(page.getByTestId("draft-bar")).toBeVisible();
      expect(affected).not.toBeNull();

      // The draft bar says it also needs code elsewhere, by name.
      const chip = page.getByTestId("draft-also");
      await expect(chip).toBeVisible();
      expect(stripBidiIsolates((await chip.getAttribute("aria-label")) ?? "")).toBe(stripBidiIsolates(t("design.also.chipOne", { name: affected!.name })));
      await expect(chip).toContainText(affected!.name);
      await settle(page);
      await expectChromeClear(page, `chip ${tag}`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-also-chip-${tag}.png`) });

      // Review says why, and the build reaches into it only once the user includes it.
      await chip.click();
      const popover = page.getByTestId("draft-also-popover");
      await expect(popover).toBeVisible();
      await expect(popover).toContainText(language === "he" ? "מי ביצע את השינוי" : "who made the change");
      const box = (await popover.boundingBox())!;
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height).toBe(true);
      // Review floats over the map, like a mark's reason: never over the bars it opens from.
      const bars = await page.evaluate(() =>
        ["[data-testid='draft-bar']", "[data-testid='chrome-composer-dock'] .fl-composer-bar"].map((sel) => {
          const r = document.querySelector(sel)!.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
        })
      );
      for (const bar of bars) {
        const covers = box.x < bar.right && box.x + box.width > bar.left && box.y < bar.bottom && box.y + box.height > bar.top;
        expect(covers, `review ${tag} covers a bar`).toBe(false);
      }
      await expectChromeClear(page, `review ${tag}`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-also-review-${tag}.png`) });
      const include = popover.getByTestId("draft-also-include");
      await expect(include).not.toBeChecked();
      // The box answers the click at once, even while the server takes its time.
      let releaseInclude: () => void = () => undefined;
      const includeHeld = new Promise<void>((resolve) => (releaseInclude = resolve));
      await page.route("**/api/draft/also/**", async (route) => {
        await includeHeld;
        await route.continue();
      });
      await include.check();
      await expect(include).toHaveAttribute("aria-busy", "true");
      // Nothing is built on an answer still on its way: Build waits, and Ctrl+Enter starts nothing.
      await expect(page.getByTestId("draft-build")).toBeDisabled();
      let builds = 0;
      const countBuild = (request: { url(): string }) => {
        if (request.url().endsWith("/api/apply")) builds += 1;
      };
      page.on("request", countBuild);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("Control+Enter");
      // ...and says why, rather than doing nothing without a word.
      await expect(page.getByTestId("toast-info")).toBeVisible();
      page.off("request", countBuild);
      expect(builds, `no build while the include is on its way ${tag}`).toBe(0);
      await expect(page.getByTestId("toast-info")).toHaveCount(0, { timeout: 8000 });
      releaseInclude();
      await expect(include).not.toHaveAttribute("aria-busy", "true");
      await page.unroute("**/api/draft/also/**");
      await expect(include).toBeChecked();
      await expect(page.getByTestId("draft-build")).toBeEnabled();
      await expect
        .poll(async () => ((await (await fetch(`${server!.url}api/draft`)).json()) as { draft: { alsoAffects: Array<{ included?: boolean }> } }).draft.alsoAffects[0]?.included)
        .toBe(true);
      // A refused answer puts the box back by itself.
      await page.route("**/api/draft/also/**", (route) =>
        route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ errors: [{ code: "draftChanged" }], message: "Changed." }) })
      );
      await include.click();
      await expect(include).toBeChecked();
      await expect(include).not.toHaveAttribute("aria-busy", "true");
      await page.unroute("**/api/draft/also/**");
      await expect(page.locator(".fl-toast-error")).toHaveCount(0, { timeout: 8000 });
      // The ticked box is the answer: nothing pops up over the open Review to say it again.
      await page.waitForTimeout(400);
      expect(await page.getByTestId("toast-info").count(), `no toast over review ${tag}`).toBe(0);
      await expectChromeClear(page, `review included ${tag}`);
      // Esc closes Review and gives focus back to the chip.
      await page.keyboard.press("Escape");
      await expect(popover).toHaveCount(0);
      await expect(chip).toBeFocused();
      await expect(page.getByTestId("draft-bar")).toBeVisible();

      // "Where you are" counts it on the way.
      await page.getByTestId("layers-button").click();
      await expect(page.getByTestId("stair-also-dot").first()).toHaveText("1");
      await expect(page.getByTestId("where-also-dot")).toHaveText("1");
      await page.getByTestId("layers-button").click();

      // Show takes the map to it, and its card carries the count.
      await chip.click();
      await popover.getByTestId("draft-also-show").click();
      await expect(popover).toHaveCount(0);
      const dot = page.locator(`[data-testid='arch-also-dot'][data-layer-id="${affected!.id}"]`);
      await expect(dot).toBeVisible();
      await expect(dot).toHaveText("1");
      await settle(page);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-also-shown-${tag}.png`) });

      // A later answer that no longer names it: it stays in Also affects, kept out earlier, with its box.
      namesAffected = false;
      const { draft: shown } = (await (await fetch(`${server!.url}api/draft`)).json()) as { draft: { levelId: string } };
      const refined = await fetch(`${server!.url}api/draft`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ levelId: shown.levelId, scope: { kind: "level" }, intent: language === "he" ? "בקצרה" : "Keep it short" })
      });
      namesAffected = true;
      expect(refined.ok).toBe(true);
      await expect(chip).toBeVisible();
      await chip.click();
      await expect(popover.getByTestId("draft-also-earlier")).toBeVisible();
      await expect(popover.getByTestId("draft-also-include")).not.toBeChecked();
      await expectChromeClear(page, `review earlier ${tag}`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-also-earlier-${tag}.png`) });
      await page.keyboard.press("Escape");

      // Retry starts a build like Build does: never while a part is being let in or kept out.
      await page.getByTestId("draft-build").click();
      const retry = page.getByTestId("run-strip-retry");
      await expect(retry).toBeVisible({ timeout: 60_000 });
      let releaseAgain: () => void = () => undefined;
      const heldAgain = new Promise<void>((resolve) => (releaseAgain = resolve));
      await page.route("**/api/draft/also/**", async (route) => {
        await heldAgain;
        await route.continue();
      });
      await chip.click();
      await popover.getByTestId("draft-also-include").check();
      await page.keyboard.press("Escape");
      let retried = 0;
      const countRetry = (request: { url(): string }) => {
        if (request.url().endsWith("/api/apply")) retried += 1;
      };
      page.on("request", countRetry);
      await retry.click();
      await expect(page.getByTestId("toast-info")).toBeVisible();
      page.off("request", countRetry);
      expect(retried, `no retry while the include is on its way ${tag}`).toBe(0);
      await expect(page.getByTestId("toast-info")).toHaveCount(0, { timeout: 8000 });
      releaseAgain();
      await expect
        .poll(async () => ((await (await fetch(`${server!.url}api/draft`)).json()) as { draft: { alsoAffects: Array<{ included?: boolean }> } }).draft.alsoAffects[0]?.included)
        .toBe(true);
      await page.unroute("**/api/draft/also/**");

      // A part the map no longer has stays in Review by the name it had, kept out, with nowhere to show.
      const live = server!.engine as unknown as { designDraft: DesignDraft; publishDraft(): void };
      const goneName = language === "he" ? "חיובים ישנים" : "Old billing";
      live.designDraft = {
        ...live.designDraft,
        updatedAt: new Date().toISOString(),
        alsoAffects: [...(live.designDraft.alsoAffects ?? []), { layerId: "gone-part", why: "", earlier: true, guard: { name: goneName, files: ["src/old-billing.ts"] } }]
      };
      live.publishDraft();
      await chip.click();
      const gone = popover.locator("[data-testid='draft-also-part'][data-layer-id='gone-part']");
      await expect(gone).toContainText(goneName);
      await expect(gone.getByTestId("draft-also-show")).toBeDisabled();
      await expect(gone.getByTestId("draft-also-include")).not.toBeChecked();
      await expectChromeClear(page, `review gone ${tag}`);
      // Two parts: the chip says so, cut at its own end in the reading direction when the bar is narrow, full on hover.
      const chipLabel = chip.locator(".fl-draft-also-label");
      expect(await chipLabel.evaluate((el) => getComputedStyle(el).direction)).toBe(language === "he" ? "rtl" : "ltr");
      expect(await chipLabel.evaluate((el) => getComputedStyle(el).textOverflow)).toBe("ellipsis");
      await expect(chipLabel).toHaveAttribute("title", (await chip.getAttribute("aria-label"))!);
      // Squeezed (as on the narrowest bar), it really is cut, and never runs into the chip's dot.
      await chip.evaluate((el) => ((el as HTMLElement).style.maxWidth = "96px"));
      const squeezed = await chip.evaluate((el) => {
        const label = el.querySelector(".fl-draft-also-label") as HTMLElement;
        const dot = (el.querySelector(".fl-draft-also-dot") as HTMLElement).getBoundingClientRect();
        const text = label.getBoundingClientRect();
        return { cut: label.scrollWidth > label.clientWidth, clear: text.right <= dot.left + 0.5 || text.left >= dot.right - 0.5 };
      });
      expect(squeezed, `chip label cut and clear of its dot ${tag}`).toEqual({ cut: true, clear: true });
      await chip.evaluate((el) => ((el as HTMLElement).style.maxWidth = ""));
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `draft-also-gone-${tag}.png`) });
      await page.keyboard.press("Escape");
      await fetch(`${server!.url}api/draft`, { method: "DELETE" });
    });
  }
}
