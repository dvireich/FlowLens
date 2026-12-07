import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import {
  startMoleCodeServer,
  type RunningMoleCodeServer
} from "../../src/server/http-server.js";
import {
  CHROME_SURFACES,
  collectChromeSafeZoneReport,
  collectMultiLineNavigatorRows,
  diveToModules,
  expectArchInvariants,
  expectCentered,
  expectLegibleCards,
  settle,
  waitForArchMap
} from "./archMapHelpers.js";

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const he = createTranslator("he");
const en = createTranslator("en");
const plain = (text: string) => stripBidiIsolates(text);

let server: RunningMoleCodeServer | null = null;
let settingsDir: string | null = null;
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

async function saveLanguage(language: "en" | "he"): Promise<void> {
  const res = await fetch(`${server!.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(res.ok).toBe(true);
}

/** Runs in the page: code, paths and diff text that would read right-to-left. */
function collectRtlCode(): string[] {
  const selectors = [
    "pre",
    "code",
    ".fl-arch-module-path",
    ".fl-arch-module-name",
    "[data-testid='code-sheet'] .fl-highlighted-code",
    ".fl-highlighted-code-block"
  ];
  return Array.from(document.querySelectorAll<HTMLElement>(selectors.join(", ")))
    .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).direction !== "ltr")
    .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
}

/**
 * Runs in the page: visible chrome text that sits partly outside the viewport (mirrored chrome
 * pushed off-screen). Map content is excluded: it pans, so it may legitimately run off-screen.
 */
function collectOffscreenChromeText(): string[] {
  const out: string[] = [];
  const isShown = (el: HTMLElement) => {
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) {
        return false;
      }
    }
    return true;
  };
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
    if (el.closest(".fl-world-plane, [data-testid='world-map'] canvas")) continue;
    const ownText = Array.from(el.childNodes).some(
      (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0
    );
    if (!ownText) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1) {
      continue;
    }
    if (!isShown(el)) continue;
    out.push(`${el.className || el.tagName}: "${(el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.left)}..${Math.round(r.right)}`);
  }
  return out;
}

/** Runs in the page: visible English words left in the Hebrew chrome (brands and code excluded). */
function collectUntranslatedChrome(surfaces: string[]): string[] {
  const allowed = /^(MoleCode|GitHub|Copilot|Azure|DevOps|ADO|AI|PR|PRs|API|MCP|CLI|SSE|diff|branch|head|base|merge|agent|Ollama|Claude|OpenAI|Gemini|Anthropic|Squash|Merge|Rebase|Esc|Enter)$/i;
  const out = new Set<string>();
  for (const sel of surfaces) {
    const root = document.querySelector(sel);
    if (!root) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!el || el.getClientRects().length === 0) continue;
      // Code, paths, identifiers and repository data are deliberately left as written.
      if (el.closest("code, pre, kbd, bdi, [dir='ltr'], [dir='auto'], .fl-ltr, [data-truncate]")) continue;
      for (const word of (node.textContent ?? "").match(/[A-Za-z]{3,}/g) ?? []) {
        if (!allowed.test(word)) out.add(word);
      }
    }
  }
  return Array.from(out);
}

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-i18n-settings-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(settingsDir, "settings.json");
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: process.cwd() }
  });
});

test.afterAll(async () => {
  await server?.close();
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  if (settingsDir) fs.rmSync(settingsDir, { recursive: true, force: true });
});

async function openInHebrew(page: Page): Promise<void> {
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "he-IL");
}

test("Hebrew: the whole chrome is right-to-left and translated, code stays left-to-right, nothing clips or overlaps (1520 and 820)", async ({
  browser
}) => {
  test.setTimeout(240_000);
  await saveLanguage("he");

  for (const viewport of [
    { width: 1520, height: 920 },
    { width: 820, height: 900 }
  ]) {
    const context = await browser.newContext({ viewport, locale: "en-US" });
    const page = await context.newPage();
    const size = `${viewport.width}x${viewport.height}`;
    await openInHebrew(page);

    // The explanations speak Hebrew too: every layer's name or purpose on the map is Hebrew prose.
    await expect
      .poll(
        () =>
          page
            .locator("[data-testid='arch-layer'][data-parent-id='root'] .fl-arch-layer-purpose")
            .evaluateAll((els) => els.filter((el) => !/[\u0590-\u05FF]/.test(el.textContent ?? "")).length),
        { timeout: 10_000 }
      )
      .toBe(0);

    // Mirrored chrome: the navigator pill sits at the right edge, the bar spans the bottom.
    const pill = (await page.getByTestId("layers-button").boundingBox())!;
    expect(pill.x + pill.width, `${size} navigator at the right edge`).toBeGreaterThan(viewport.width - 24);
    await expect(page.locator(".fl-strata-mini-eyebrow")).toHaveText(he("navigator.whereYouAre"));
    await expect(page.getByTestId("coach-overlay")).toContainText(he("navigator.coach.title"));
    await expect(page.locator(".fl-app-root")).toHaveAttribute("dir", "rtl");

    const states: Array<{ name: string; act: () => Promise<void> }> = [
      { name: "first visit with coach", act: async () => {} },
      { name: "coach dismissed", act: () => page.getByTestId("coach-dismiss-btn").click() },
      { name: "outline open", act: () => page.getByTestId("layers-button").click() },
      {
        name: "outline open with coach",
        act: () => page.getByRole("button", { name: he("navigator.coach.label") }).click()
      }
    ];
    for (const state of states) {
      await state.act();
      await settle(page, 700);
      const report = await page.evaluate(collectChromeSafeZoneReport, CHROME_SURFACES);
      expect(report.clipped, `${size} ${state.name}: clipped chrome text`).toEqual([]);
      expect(report.overlaps, `${size} ${state.name}: overlaps`).toEqual([]);
      expect(
        await page.evaluate(collectOffscreenChromeText),
        `${size} ${state.name}: chrome text outside the viewport`
      ).toEqual([]);
      expect(
        await page.evaluate(collectUntranslatedChrome, CHROME_SURFACES),
        `${size} ${state.name}: English words in the Hebrew chrome`
      ).toEqual([]);
      await expectCentered(page, "[data-testid='arch-layer'][data-parent-id='root']", `${size} ${state.name}`);
      await expectArchInvariants(page, `${size} ${state.name}`);
      if (state.name === "coach dismissed") {
        await expectLegibleCards(page, "root", `${size} default fit`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `hebrew-${size}.png`) });
      }
      if (state.name.startsWith("outline open")) {
        expect(
          await page.evaluate(collectMultiLineNavigatorRows),
          `${size} ${state.name}: navigator rows wider than one line`
        ).toEqual([]);
      }
    }
    await page.getByTestId("layers-button").click();

    // A selected layer's card docks at the left (the inline end) and is fully translated.
    const firstCard = page.locator("[data-testid='arch-layer'][data-parent-id='root']").first();
    await firstCard.click();
    const card = page.getByTestId("context-card");
    await expect(card).toBeVisible();
    await settle(page, 700);
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.x, `${size} card docks at the left`).toBeLessThan(viewport.width / 2);
    const withCard = await page.evaluate(collectChromeSafeZoneReport, [
      ...CHROME_SURFACES,
      "[data-testid='context-card']"
    ]);
    expect(withCard.clipped, `${size} card open: clipped text`).toEqual([]);
    expect(
      withCard.overlaps.filter((o) => o.includes("context-card")),
      `${size} card open: overlaps`
    ).toEqual([]);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `hebrew-card-${size}.png`) });
    await page.keyboard.press("Escape");

    // Module paths and names, and the code itself, stay left-to-right.
    await diveToModules(page);
    expect(await page.evaluate(collectRtlCode), `${size} module paths`).toEqual([]);
    await page.getByTestId("arch-module-code").first().click();
    await expect(page.locator(".fl-code-sheet-panel")).toBeVisible();
    await settle(page, 500);
    expect(await page.evaluate(collectRtlCode), `${size} code sheet`).toEqual([]);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `hebrew-code-${size}.png`) });
    await context.close();
  }
});

test("Switching the language in Settings flips the direction and the strings without a reload", async ({
  browser
}) => {
  test.setTimeout(120_000);
  await saveLanguage("he");
  const context = await browser.newContext({ viewport: { width: 1520, height: 920 } });
  const page = await context.newPage();
  await openInHebrew(page);
  await page.getByTestId("coach-dismiss-btn").click();

  await page.getByRole("button", { name: he("omnibar.settings.ariaLabel") }).click();
  await page.getByRole("button", { name: he("settings.nav.preferences") }).click();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "hebrew-settings-1520x920.png") });
  await page.locator("[data-language-option='en']").click();
  await page.getByRole("button", { name: he("settings.footer.saveChanges") }).click();

  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  await expect(page.locator(".fl-strata-mini-eyebrow")).toHaveText(en("navigator.whereYouAre"));
  expect(plain(await page.getByTestId("layers-button").getAttribute("aria-label") ?? "")).toContain(
    en("navigator.whereYouAre")
  );
  await context.close();
  await saveLanguage("en");
});
