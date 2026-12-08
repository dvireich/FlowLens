import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import {
  CHROME_SURFACES,
  collectChromeSafeZoneReport,
  settle,
  waitForArchMap
} from "./archMapHelpers.js";

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const COACH_KEY = "molecode.coach.dismissed.v1";
const HINT_KEY = "molecode.diveHint.seen.v1";
const BACK_TIP_KEY = "molecode.diveHint.backTip.v1";
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
];

let server: RunningMoleCodeServer | null = null;
let settingsDir: string | null = null;
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-dive-hint-settings-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(settingsDir, "settings.json");
  server = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: process.cwd() } });
});

test.afterAll(async () => {
  await server?.close();
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  if (settingsDir) fs.rmSync(settingsDir, { recursive: true, force: true });
});

async function saveLanguage(language: "en" | "he"): Promise<void> {
  const res = await fetch(`${server!.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(res.ok).toBe(true);
}

/** A first visit after the coach: only the coach is remembered as read. */
async function freshContext(
  browser: import("@playwright/test").Browser,
  viewport: { width: number; height: number },
  reducedMotion: "reduce" | "no-preference" = "no-preference"
): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport, reducedMotion });
  await context.addInitScript((key) => window.localStorage.setItem(key, "1"), COACH_KEY);
  return context;
}

/** Runs in the page: where a tip sits against the safe area and the map content it must not cover. */
function collectTipIssues(selector: string): string[] {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return [`${selector} missing`];
  const r = el.getBoundingClientRect();
  const rs = getComputedStyle(document.documentElement);
  const inset = (side: string) => Number.parseFloat(rs.getPropertyValue(`--fl-safe-${side}`));
  const out: string[] = [];
  if (
    r.left < inset("left") - 1 ||
    r.top < inset("top") - 1 ||
    r.right > window.innerWidth - inset("right") + 1 ||
    r.bottom > window.innerHeight - inset("bottom") + 1
  ) {
    out.push(`${selector} outside the safe area: ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  const content = document.querySelectorAll(
    "[data-testid='arch-layer'][data-open='false'], .fl-arch-open-head, [data-testid='arch-module'], [data-testid='arch-flow-chip']"
  );
  for (const c of Array.from(content)) {
    const b = c.getBoundingClientRect();
    if (b.width > 0 && r.left < b.right - 1 && r.right - 1 > b.left && r.top < b.bottom - 1 && r.bottom - 1 > b.top) {
      out.push(`${selector} covers ${c.getAttribute("data-layer-id") ?? c.className}`);
    }
  }
  const text = el.querySelectorAll<HTMLElement>("*");
  for (const t of [el, ...Array.from(text)]) {
    if (t.clientWidth > 0 && t.scrollWidth > t.clientWidth + 1) out.push(`${selector} text clipped in ${t.className}`);
  }
  return out;
}

async function expectTipClear(page: Page, selector: string, label: string): Promise<void> {
  expect(await page.evaluate(collectTipIssues, selector), `${label}: ${selector}`).toEqual([]);
}

const MOD_KEY = process.platform === "darwin" ? "⌘" : "Ctrl";

/** Ctrl+wheel at the middle of the map until it comes back up to the top level. */
async function zoomOutToTop(page: Page): Promise<void> {
  const box = (await page.getByTestId("world-map").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  try {
    for (let i = 0; i < 80; i += 1) {
      if ((await page.getByTestId("world-map").getAttribute("data-focus-layer")) === "root") return;
      await page.mouse.wheel(0, 40);
      await page.waitForTimeout(30);
    }
  } finally {
    await page.keyboard.up("Control");
  }
}

/** Ctrl+wheel over a card until the map dives into it. */
async function zoomInto(page: Page, layerId: string): Promise<void> {
  const box = (await page.locator(`[data-testid='arch-layer'][data-layer-id="${layerId}"]`).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  try {
    for (let i = 0; i < 80; i += 1) {
      const focus = await page.getByTestId("world-map").getAttribute("data-focus-layer");
      if (focus === layerId) return;
      await page.mouse.wheel(0, -40);
      await page.waitForTimeout(30);
    }
  } finally {
    await page.keyboard.up("Control");
  }
  await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", layerId);
}

for (const language of ["en", "he"] as const) {
  test(`Dive hint and level captions (${language}): teaches zooming in once beside a card, says what each dive and zoom out does, then never returns (1520 and 820)`, async ({
    browser
  }) => {
    test.setTimeout(180_000);
    const t = createTranslator(language);
    const plain = (key: Parameters<typeof t>[0], params?: Parameters<typeof t>[1]) => stripBidiIsolates(t(key, params));
    await saveLanguage(language);
    for (const viewport of VIEWPORTS) {
      const label = `${language} ${viewport.width}x${viewport.height}`;
      const context = await freshContext(browser, viewport);
      const page = await context.newPage();
      await page.goto(server!.url, { waitUntil: "networkidle" });
      await waitForArchMap(page);
      await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");

      // The tip appears once the map has settled, beside one card, with the card ringed.
      const hint = page.getByTestId("dive-hint");
      await expect(hint).toHaveAttribute("data-placed", "1", { timeout: 6000 });
      await expect(hint).toContainText(plain("architecture.diveHint.title"));
      await expect(hint.locator(".fl-dive-hint-how kbd")).toHaveText([MOD_KEY]);
      const ring = page.getByTestId("dive-hint-ring");
      await expect(ring).toBeVisible();
      const anchorId = (await ring.getAttribute("data-layer-id"))!;
      expect(anchorId, `${label}: the ring marks a card`).toBeTruthy();
      await settle(page, 400);
      await expectTipClear(page, "[data-testid='dive-hint']", label);
      const chrome = await page.evaluate(collectChromeSafeZoneReport, [...CHROME_SURFACES, "[data-testid='dive-hint']"]);
      expect(chrome.overlaps, `${label}: the tip against the chrome and the layers`).toEqual([]);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `dive-hint-${label.replace(" ", "-")}.png`) });

      // Zooming into the ringed card dives: the caption says so, and the tip is done for good.
      const anchorName = (await page
        .locator(`[data-testid='arch-layer'][data-layer-id="${anchorId}"] .fl-arch-layer-name`)
        .textContent())!.trim();
      await zoomInto(page, anchorId);
      const caption = page.getByTestId("level-caption");
      await expect(caption).toHaveAttribute("data-kind", "in");
      await expect
        .poll(async () => stripBidiIsolates((await caption.textContent()) ?? ""))
        .toBe(plain("architecture.levelCaption.in", { name: stripBidiIsolates(anchorName) }));
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `dive-caption-${label.replace(" ", "-")}.png`) });
      await expect(hint).toHaveCount(0);
      expect(await page.evaluate((k) => window.localStorage.getItem(k), HINT_KEY)).toBe("1");

      // After the caption, a one-time tip says how to come back, beside the layer you are in.
      await expect(caption).toHaveCount(0, { timeout: 4000 });
      const backTip = page.getByTestId("dive-back-tip");
      await expect(backTip).toHaveAttribute("data-placed", "1", { timeout: 6000 });
      await expect(backTip).toContainText(stripBidiIsolates(t("architecture.diveHint.backTip", { esc: "Esc" })));
      await settle(page, 400);
      await expectTipClear(page, "[data-testid='dive-back-tip']", `${label} dived`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `dive-back-tip-${label.replace(" ", "-")}.png`) });

      // Zooming back out names where you land, and the back tip is done.
      await zoomOutToTop(page);
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", "root");
      await expect(caption).toHaveAttribute("data-kind", "top");
      await expect(caption).toHaveText(plain("architecture.levelCaption.top"));
      await expect(backTip).toHaveCount(0);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `dive-caption-up-${label.replace(" ", "-")}.png`) });

      // A later visit, or a second dive, teaches nothing again.
      await page.reload({ waitUntil: "networkidle" });
      await waitForArchMap(page);
      await page.waitForTimeout(2500);
      await expect(hint).toHaveCount(0);
      await zoomInto(page, anchorId);
      await settle(page, 1800);
      await expect(page.getByTestId("dive-back-tip")).toHaveCount(0);
      expect(await page.evaluate((k) => window.localStorage.getItem(k), BACK_TIP_KEY)).toBe("1");
      await context.close();
    }
  });
}

test("Dive hint: × closes it for good, the keyboard gets its own words, and reduced motion keeps it still (1520 and 820)", async ({
  browser
}) => {
  test.setTimeout(120_000);
  await saveLanguage("en");
  const t = createTranslator("en");
  for (const viewport of VIEWPORTS) {
    const label = `${viewport.width}x${viewport.height}`;
    const context = await freshContext(browser, viewport, "reduce");
    const page = await context.newPage();
    await page.goto(server!.url, { waitUntil: "networkidle" });
    await waitForArchMap(page);
    const hint = page.getByTestId("dive-hint");
    await expect(hint).toHaveAttribute("data-placed", "1", { timeout: 6000 });

    // Reduced motion: nothing breathes or rolls.
    const animations = await page.evaluate(() =>
      [".fl-dive-hint-ring", ".fl-dive-hint-wheel", ".fl-dive-hint"].map(
        (s) => getComputedStyle(document.querySelector(s)!).animationName
      )
    );
    expect(animations, `${label}: no motion`).toEqual(["none", "none", "none"]);

    // A keyboard user is told the keys instead of the gesture.
    await page.keyboard.press("Tab");
    await expect(hint).toHaveAttribute("data-modality", "keyboard");
    await expect(hint.locator(".fl-dive-hint-how kbd")).toHaveText(["Enter", "Esc"]);
    await expect(hint.locator(".fl-dive-hint-how")).toContainText(t("architecture.diveHint.keyboard").split("{")[0]!.trim());
    await expectTipClear(page, "[data-testid='dive-hint']", `${label} keyboard`);

    await page.getByTestId("dive-hint-dismiss").click();
    await expect(hint).toHaveCount(0);
    await page.reload({ waitUntil: "networkidle" });
    await waitForArchMap(page);
    await page.waitForTimeout(2500);
    await expect(hint).toHaveCount(0);

    // Captions still say what a dive does, without motion.
    const first = page.locator("[data-testid='arch-layer'][data-parent-id='root'][data-open='false']").first();
    await first.getByTestId("arch-dive-btn").click();
    const caption = page.getByTestId("level-caption");
    await expect(caption).toHaveAttribute("data-kind", "in");
    expect(await caption.evaluate((el) => getComputedStyle(el).animationName)).toBe("fl-level-caption-static");
    // Esc comes back up, captioned the same way; the caption leaves once the camera has arrived.
    await page.keyboard.press("Escape");
    await expect(caption).toHaveAttribute("data-kind", "top");
    await expect(caption).toHaveCount(0, { timeout: 3000 });
    await context.close();
  }
});
