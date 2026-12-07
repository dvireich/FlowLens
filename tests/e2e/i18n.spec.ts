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
  expectInsideSafeArea,
  expectLegibleCards,
  findBareMapPoint,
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

test("Closing the context card flies the camera back to where it was before it opened, in both directions (1520 and 820)", async ({
  browser
}) => {
  test.setTimeout(240_000);
  const rootLayers = "[data-testid='arch-layer'][data-parent-id='root']";
  const planeTransform = (page: Page) =>
    page.evaluate(() => document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform ?? "");
  const parseTransform = (t: string) => {
    const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px, 0(?:px)?\) scale\(([-\d.]+)\)/.exec(t);
    expect(m, `plane transform "${t}"`).not.toBeNull();
    return { x: Number(m![1]), y: Number(m![2]), zoom: Number(m![3]) };
  };

  for (const language of ["en", "he"] as const) {
    await saveLanguage(language);
    for (const viewport of [
      { width: 1520, height: 920 },
      { width: 820, height: 900 }
    ]) {
      const label = `${language} ${viewport.width}x${viewport.height}`;
      const context = await browser.newContext({ viewport });
      await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
      const page = await context.newPage();
      await page.goto(server!.url, { waitUntil: "networkidle" });
      await waitForArchMap(page);
      await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");
      await settle(page, 700);
      const before = parseTransform(await planeTransform(page));

      // The layer nearest the side the card docks on (left in RTL), so the card's reveal must move the map.
      const cardSide = language === "he" ? "left" : "right";
      const layerId = await page.evaluate(
        ({ sel, side }) => {
          const cards = Array.from(document.querySelectorAll<HTMLElement>(sel));
          const edge = (el: HTMLElement) => {
            const r = el.getBoundingClientRect();
            return side === "left" ? -r.left : r.right;
          };
          return cards.sort((a, b) => edge(b) - edge(a))[0]!.dataset.layerId!;
        },
        { sel: rootLayers, side: cardSide }
      );
      const layer = page.locator(`${rootLayers}[data-layer-id="${layerId}"]`);

      const card = page.getByTestId("context-card");
      for (const close of ["x", "escape", "map click"] as const) {
        await layer.locator(".fl-arch-layer-purpose").click();
        await expect(card).toHaveCount(1);
        await settle(page, 700);
        const cardBox = (await card.boundingBox())!;
        expect(
          cardSide === "left" ? cardBox.x < viewport.width / 2 : cardBox.x > viewport.width / 2,
          `${label}: the card docks on the ${cardSide}`
        ).toBe(true);
        const safeSide = await page.evaluate(
          (side) =>
            Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--fl-safe-${side}`)),
          cardSide
        );
        expect(safeSide, `${label}: the card reserves the ${cardSide} band`).toBe(16 + cardBox.width + 12);
        await expectInsideSafeArea(page, `${rootLayers}[data-layer-id="${layerId}"]`, `${label} selected layer`);

        if (close === "x") {
          await card.getByRole("button", { name: language === "he" ? he("contextCard.card.close") : en("contextCard.card.close") }).click();
        } else if (close === "escape") {
          await page.keyboard.press("Escape");
        } else {
          const bare = await page.evaluate(findBareMapPoint);
          expect(bare, `${label}: a bare map point to click`).not.toBeNull();
          await page.mouse.click(bare!.x, bare!.y);
        }
        await expect(card).toHaveCount(0);
        await settle(page, 700);
        const after = parseTransform(await planeTransform(page));
        expect(Math.abs(after.x - before.x), `${label} ${close}: camera x restored`).toBeLessThanOrEqual(1);
        expect(Math.abs(after.y - before.y), `${label} ${close}: camera y restored`).toBeLessThanOrEqual(1);
        expect(Math.abs(after.zoom - before.zoom), `${label} ${close}: camera zoom restored`).toBeLessThanOrEqual(0.001);
        await expectCentered(page, rootLayers, `${label} ${close}`);
      }

      // Panning while the card is open: closing it re-fits the level to the full free area.
      await layer.locator(".fl-arch-layer-purpose").click();
      await expect(card).toHaveCount(1);
      await settle(page, 700);
      await page.mouse.move(viewport.width / 2, viewport.height / 2);
      await page.mouse.wheel(240, 120);
      await settle(page, 500);
      await page.keyboard.press("Escape");
      await expect(card).toHaveCount(0);
      await settle(page, 900);
      await expectCentered(page, rootLayers, `${label} after a pan`);
      await context.close();
    }
  }
  await saveLanguage("en");
});

test("Toggling the context card five times quickly, then slowly, never ratchets the camera (LTR and RTL, 1520 and 820)", async ({
  browser
}) => {
  test.setTimeout(300_000);
  const rootLayers = "[data-testid='arch-layer'][data-parent-id='root']";
  const camera = (page: Page) =>
    page.evaluate(() => {
      const tf = document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform ?? "";
      const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px, 0(?:px)?\) scale\(([-\d.]+)\)/.exec(tf);
      return m ? { x: Number(m[1]), y: Number(m[2]), zoom: Number(m[3]) } : null;
    });
  const safe = (page: Page) =>
    page.evaluate(() => {
      const rs = getComputedStyle(document.documentElement);
      return {
        left: Number.parseFloat(rs.getPropertyValue("--fl-safe-left")),
        right: Number.parseFloat(rs.getPropertyValue("--fl-safe-right"))
      };
    });

  for (const language of ["en", "he"] as const) {
    await saveLanguage(language);
    for (const viewport of [
      { width: 1520, height: 920 },
      { width: 820, height: 900 }
    ]) {
      const label = `${language} ${viewport.width}x${viewport.height}`;
      const context = await browser.newContext({ viewport });
      await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
      const page = await context.newPage();
      await page.goto(server!.url, { waitUntil: "networkidle" });
      await waitForArchMap(page);
      await settle(page, 700);
      const home = (await camera(page))!;
      const homeSafe = await safe(page);
      // The layer nearest the card's side, so every open moves the camera.
      const side = language === "he" ? "left" : "right";
      const layerId = await page.evaluate(
        ({ sel, side: s }) =>
          Array.from(document.querySelectorAll<HTMLElement>(sel)).sort((a, b) => {
            const edge = (el: HTMLElement) => {
              const r = el.getBoundingClientRect();
              return s === "left" ? -r.left : r.right;
            };
            return edge(b) - edge(a);
          })[0]!.dataset.layerId!,
        { sel: rootLayers, side }
      );
      const purpose = page.locator(`${rootLayers}[data-layer-id="${layerId}"] .fl-arch-layer-purpose`);
      const card = page.getByTestId("context-card");

      for (const pace of ["quick", "slow"] as const) {
        for (let i = 0; i < 5; i += 1) {
          await purpose.click();
          await expect(card).toHaveCount(1);
          if (pace === "slow") await settle(page, 500);
          await page.keyboard.press("Escape");
          await expect(card).toHaveCount(0);
          if (pace === "slow") await settle(page, 500);
        }
        await settle(page, 900);
        const now = (await camera(page))!;
        expect(Math.abs(now.x - home.x), `${label} ${pace}: camera x`).toBeLessThanOrEqual(1);
        expect(Math.abs(now.y - home.y), `${label} ${pace}: camera y`).toBeLessThanOrEqual(1);
        expect(Math.abs(now.zoom - home.zoom), `${label} ${pace}: camera zoom`).toBeLessThanOrEqual(0.001);
        expect(await safe(page), `${label} ${pace}: the card's band is released`).toEqual(homeSafe);
        await expectCentered(page, rootLayers, `${label} ${pace}`);
      }
      await context.close();
    }
  }
  await saveLanguage("en");
});

test("Zooming out of a level is one continuous morph: the card takes over its shell's rect, then the camera only zooms out (LTR and RTL)", async ({
  browser
}) => {
  test.setTimeout(180_000);
  for (const language of ["en", "he"] as const) {
    await saveLanguage(language);
    const viewport = { width: 1520, height: 920 };
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
    const page = await context.newPage();
    await page.goto(server!.url, { waitUntil: "networkidle" });
    await waitForArchMap(page);
    const map = page.locator("[data-testid='world-map']");
    const card = page
      .locator("[data-testid='arch-layer'][data-parent-id='root']")
      .filter({ has: page.getByTestId("arch-dive-btn") })
      .first();
    const id = (await card.getAttribute("data-layer-id"))!;
    await card.getByTestId("arch-dive-btn").click();
    await expect(map).toHaveAttribute("data-focus-layer", id);
    await settle(page, 800);

    // Every painted frame: where the layer is on screen, whether it is open, and the camera zoom.
    await page.evaluate((anchorId) => {
      const w = window as unknown as { __frames: unknown[]; __stop: boolean };
      w.__frames = [];
      w.__stop = false;
      const tick = () => {
        const el = document.querySelector<HTMLElement>(`[data-testid='arch-layer'][data-layer-id="${anchorId}"]`);
        const r = el?.getBoundingClientRect();
        const tf = document.querySelector<HTMLElement>(".fl-world-plane")?.style.transform ?? "";
        w.__frames.push({
          open: el?.dataset.open === "true",
          rect: r ? { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height } : null,
          zoom: Number(/scale\(([-\d.]+)\)/.exec(tf)?.[1] ?? Number.NaN)
        });
        if (!w.__stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, id);
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await page.keyboard.down("Control");
    for (let i = 0; i < 60 && (await map.getAttribute("data-focus-layer")); i += 1) {
      await page.mouse.wheel(0, 60);
      await page.waitForTimeout(30);
    }
    await page.keyboard.up("Control");
    await expect(map).not.toHaveAttribute("data-focus-layer", id);
    await settle(page, 600);
    const frames = await page.evaluate(() => {
      const w = window as unknown as {
        __frames: Array<{ open: boolean; rect: { cx: number; cy: number; w: number; h: number } | null; zoom: number }>;
        __stop: boolean;
      };
      w.__stop = true;
      return w.__frames;
    });

    const swap = frames.findIndex((f, i) => i > 0 && frames[i - 1]!.open && !f.open);
    expect(swap, `${language}: the frame the layer closes`).toBeGreaterThan(0);
    const shell = frames[swap - 1]!.rect!;
    const closed = frames[swap]!.rect!;
    expect(Math.abs(closed.cx - shell.cx), `${language}: no horizontal jump`).toBeLessThanOrEqual(24);
    expect(Math.abs(closed.cy - shell.cy), `${language}: no vertical jump`).toBeLessThanOrEqual(24);
    expect(Math.max(closed.w / shell.w, closed.h / shell.h), `${language}: the card fills the shell`).toBeGreaterThan(0.9);
    const after = frames.slice(swap).map((f) => f.zoom);
    for (let i = 1; i < after.length; i += 1) {
      expect(after[i]!, `${language}: frame ${i} after the swap only zooms out`).toBeLessThanOrEqual(after[i - 1]! + 0.002);
    }
    await context.close();
  }
  await saveLanguage("en");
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
