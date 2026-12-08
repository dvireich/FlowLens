import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { CHROME_SURFACES, collectChromeSafeZoneReport, settle, waitForArchMap } from "./archMapHelpers.js";

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
];

let server: RunningMoleCodeServer | null = null;
let settingsDir: string | null = null;
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-caption-settings-"));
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

async function openMap(browser: Browser, viewport: { width: number; height: number }, reducedMotion: "reduce" | "no-preference" = "no-preference") {
  const context = await browser.newContext({ viewport, reducedMotion });
  await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  // Every caption the page shows, in order: a short caption can come and go between two polls.
  await context.addInitScript(() => {
    const seen: Array<{ kind: string; text: string; placedAtStart: boolean }> = [];
    const shown: string[] = [];
    (window as unknown as { __captions: typeof seen; __captionsShown: string[] }).__captions = seen;
    (window as unknown as { __captionsShown: string[] }).__captionsShown = shown;
    new MutationObserver((records) => {
      for (const r of records) {
        const target = r.target as HTMLElement;
        if (r.type === "attributes" && target.dataset.testid === "level-caption" && target.dataset.placed === "1") {
          shown.push(target.dataset.kind ?? "");
        }
        for (const n of Array.from(r.addedNodes)) {
          if (n instanceof HTMLElement && n.dataset.testid === "level-caption") {
            seen.push({ kind: n.dataset.kind ?? "", text: n.textContent ?? "", placedAtStart: n.dataset.placed === "1" });
          }
        }
      }
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-placed"] });
  });
  const page = await context.newPage();
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
  return { context, page };
}

const captionsSeen = (page: Page) =>
  page.evaluate(() => (window as unknown as { __captions: Array<{ kind: string; text: string }> }).__captions.map((c) => c.kind));

/** A caption must never arrive already placed: it waits for the camera, then measures. */
const captionsPlacedAtStart = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __captions: Array<{ placedAtStart: boolean }> }).__captions.filter((c) => c.placedAtStart).length
  );

const captionsShown = (page: Page) =>
  page.evaluate(() => (window as unknown as { __captionsShown: string[] }).__captionsShown.slice());

const focusOf = (page: Page) => page.getByTestId("world-map").getAttribute("data-focus-layer");

/** Ctrl+wheel at `point` in `deltaY` steps until the map's focus is `want`. */
async function zoomUntil(page: Page, point: { x: number; y: number }, deltaY: number, want: string): Promise<void> {
  await page.mouse.move(point.x, point.y);
  await page.keyboard.down("Control");
  try {
    for (let i = 0; i < 80 && (await focusOf(page)) !== want; i += 1) {
      await page.mouse.wheel(0, deltaY);
      await page.waitForTimeout(30);
    }
  } finally {
    await page.keyboard.up("Control");
  }
  await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", want);
}

async function pinchInto(page: Page, layerId: string): Promise<string> {
  const card = page.locator(`[data-testid='arch-layer'][data-layer-id="${layerId}"]`);
  const name = ((await card.locator(".fl-arch-layer-name").textContent()) ?? "").trim();
  const box = (await card.boundingBox())!;
  await zoomUntil(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, -40, layerId);
  return name;
}

async function pinchOutToTop(page: Page): Promise<void> {
  const box = (await page.getByTestId("world-map").boundingBox())!;
  await zoomUntil(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, 40, "root");
}

/** Runs in the page: the caption sits inside the safe area, clear of the chrome. */
function captionIssues(): string[] {
  const el = document.querySelector<HTMLElement>("[data-testid='level-caption']");
  if (!el) return ["no caption"];
  const r = el.getBoundingClientRect();
  const rs = getComputedStyle(document.documentElement);
  const inset = (side: string) => Number.parseFloat(rs.getPropertyValue(`--fl-safe-${side}`));
  const out: string[] = [];
  if (r.left < inset("left") - 1 || r.top < inset("top") - 1 || r.right > innerWidth - inset("right") + 1) {
    out.push(`outside the safe area: ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)}`);
  }
  if (el.scrollWidth > el.clientWidth + 1) out.push("text clipped");
  const readable = document.querySelectorAll(
    ".fl-arch-open-head .fl-arch-layer-name, .fl-arch-open-head .fl-arch-layer-purpose, .fl-arch-open-head [data-testid='arch-layer-counts'], [data-testid='arch-layer'][data-open='false'], [data-testid='arch-module'], [data-testid='arch-flow-chip'], .fl-arch-section-caption"
  );
  for (const c of Array.from(readable)) {
    const b = c.getBoundingClientRect();
    if (b.width > 0 && r.left < b.right - 1 && r.right - 1 > b.left && r.top < b.bottom - 1 && r.bottom - 1 > b.top) {
      out.push(`covers ${c.getAttribute("data-layer-id") ?? c.className}`);
    }
  }
  return out;
}

const firstRootCard = (page: Page) =>
  page.locator("[data-testid='arch-layer'][data-parent-id='root'][data-open='false']").first();

for (const language of ["en", "he"] as const) {
  test(`Level captions (${language}): a pinch that crosses a level says where it went; buttons and Esc don't (1520 and 820)`, async ({
    browser
  }) => {
    test.setTimeout(180_000);
    const t = createTranslator(language);
    const plain = (s: string) => stripBidiIsolates(s);
    await saveLanguage(language);
    for (const viewport of VIEWPORTS) {
      const label = `${language} ${viewport.width}x${viewport.height}`;
      // Reduced motion: the camera arrives at once, so the caption is measured where it rests.
      const { context, page } = await openMap(browser, viewport, "reduce");
      await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");
      const caption = page.getByTestId("level-caption");
      const layerId = (await firstRootCard(page).getAttribute("data-layer-id"))!;

      // A pinch in names the layer you are now inside.
      const name = await pinchInto(page, layerId);
      await expect.poll(() => captionsSeen(page)).toEqual(["in"]);
      const inside = await page.evaluate(() => (window as unknown as { __captions: Array<{ text: string }> }).__captions[0]!.text);
      expect(plain(inside)).toBe(plain(t("architecture.levelCaption.in", { name: plain(name) })));
      await expect(caption).toHaveAttribute("data-placed", "1");
      expect(await caption.evaluate((el) => getComputedStyle(el).animationName), `${label}: reduced motion only fades`).toBe("fl-level-caption-static");
      expect(await page.evaluate(captionIssues), `${label}: caption placement`).toEqual([]);
      const chrome = await page.evaluate(collectChromeSafeZoneReport, [...CHROME_SURFACES, "[data-testid='level-caption']"]);
      expect(
        chrome.overlaps.filter((o) => CHROME_SURFACES.some((s) => o.includes(s)) && o.includes("level-caption")),
        `${label}: caption against the chrome`
      ).toEqual([]);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `level-caption-in-${label.replace(" ", "-")}.png`) });
      await expect(caption).toHaveCount(0, { timeout: 4000 });

      // Esc goes back up without a caption: the key says where it goes.
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", "root");
      await settle(page, 300);
      expect(await captionsSeen(page), `${label}: Esc is quiet`).toEqual(["in"]);

      // The dive button names its destination itself: no caption either.
      await firstRootCard(page).getByTestId("arch-dive-btn").click();
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", layerId);
      await settle(page, 300);
      expect(await captionsSeen(page), `${label}: the dive button is quiet`).toEqual(["in"]);

      // A pinch out to the top says so.
      await pinchOutToTop(page);
      expect(await captionsSeen(page)).toEqual(["in", "top"]);
      const top = await page.evaluate(() => (window as unknown as { __captions: Array<{ text: string }> }).__captions[1]!.text);
      expect(plain(top)).toBe(plain(t("architecture.levelCaption.top")));
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `level-caption-top-${label.replace(" ", "-")}.png`) });
      await expect(caption).toHaveCount(0, { timeout: 4000 });
      expect(await captionsPlacedAtStart(page), `${label}: each caption placed fresh`).toBe(0);
      await context.close();
    }
  });
}

test("Level captions: four shown in a session, one that never got to show doesn't count, each placed fresh", async ({ browser }) => {
  test.setTimeout(180_000);
  await saveLanguage("en");
  const { context, page } = await openMap(browser, VIEWPORTS[0]!);
  const caption = page.getByTestId("level-caption");
  const cards = page.locator("[data-testid='arch-layer'][data-parent-id='root'][data-open='false']");
  const first = (await cards.nth(0).getAttribute("data-layer-id"))!;

  // No free space anywhere: the caption stays quiet, and one that never showed is not spent.
  await page.evaluate(() => {
    const wall = document.createElement("div");
    wall.id = "test-wall";
    wall.className = "fl-arch-section-caption";
    wall.style.cssText = "position:fixed;inset:0;pointer-events:none;opacity:0";
    document.querySelector("[data-testid='world-map']")!.appendChild(wall);
  });
  await pinchInto(page, first);
  await settle(page, 300);
  await expect(caption).toHaveCount(0, { timeout: 4000 });
  expect(await captionsShown(page), "never shown").toEqual([]);
  await page.evaluate(() => document.getElementById("test-wall")?.remove());
  for (let i = 0; i < 2; i += 1) {
    await pinchOutToTop(page);
    await expect(caption).toHaveAttribute("data-placed", "1");
    await expect(caption).toHaveCount(0, { timeout: 4000 });
    await pinchInto(page, first);
    await expect(caption).toHaveAttribute("data-placed", "1");
    await expect(caption).toHaveCount(0, { timeout: 4000 });
  }
  // The fifth crossing that would show is quiet.
  await pinchOutToTop(page);
  await settle(page, 2800);
  expect(await captionsShown(page)).toEqual(["top", "in", "top", "in"]);
  expect(await captionsPlacedAtStart(page), "every caption waited for its own placement").toBe(0);
  await context.close();
});
test("The coach says how to zoom in: pinch, or the platform's key with the wheel", async ({ browser }) => {
  await saveLanguage("en");
  const context = await browser.newContext({ viewport: VIEWPORTS[1]! });
  const page = await context.newPage();
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
  const coach = page.getByTestId("coach-overlay");
  await expect(coach).toBeVisible();
  await expect(coach.locator(".fl-coach-key")).toHaveText(process.platform === "darwin" ? "⌘" : "Ctrl");
  const report = await page.evaluate(collectChromeSafeZoneReport, CHROME_SURFACES);
  expect(report.clipped, "coach text fits").toEqual([]);
  await context.close();
});
