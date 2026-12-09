import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { waitForArchMap } from "./archMapHelpers.js";

/**
 * Chrome over the map is opaque: no text or card on the map shows through the top bar, the
 * composer, the Layers panel, the coach, the contextual card or an answer, in dark or light.
 * Nothing blurs what is under a surface any more, so only its own fill can hide it.
 */

let server: RunningMoleCodeServer | null = null;
let settingsDir = "";
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

test.beforeAll(async () => {
  settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-chrome-opacity-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(settingsDir, "settings.json");
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: process.cwd() },
    questionRunner: async () => "The map is drawn by **Map UI**.\n\n- first it reads the code\n- then it draws the layers"
  });
});

test.afterAll(async () => {
  await server?.close();
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  fs.rmSync(settingsDir, { recursive: true, force: true });
});

/**
 * Runs in the page. Every painted chrome element of some size (the map's own world left out) whose
 * background lets the map through, unless it sits on an opaque surface that hides the map anyway.
 */
function seeThroughChrome(): string[] {
  const alphas = (value: string) =>
    Array.from(value.matchAll(/rgba?\(([^)]+)\)/g)).map((m) => {
      const parts = m[1]!.split(/[ ,/]+/).filter(Boolean);
      return parts.length > 3 ? parseFloat(parts[3]!) : 1;
    });
  const fill = (el: Element): "none" | "opaque" | "see-through" => {
    const s = getComputedStyle(el);
    const color = alphas(s.backgroundColor)[0] ?? 0;
    const stops = s.backgroundImage === "none" ? [] : alphas(s.backgroundImage);
    if (color >= 0.99 || (stops.length > 0 && Math.min(...stops) >= 0.99)) return "opaque";
    return color > 0.04 || stops.some((a) => a > 0.04) ? "see-through" : "none";
  };
  const out: string[] = [];
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
    if (el.closest(".fl-world-viewport")) continue;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 2500) continue;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || parseFloat(s.opacity) === 0) continue;
    if (fill(el) !== "see-through") continue;
    let onSurface = false;
    // A surface hides the map only if it is chrome itself: the page behind the map is no surface.
    for (let up = el.parentElement; up && !up.querySelector(".fl-world-viewport"); up = up.parentElement) {
      if (fill(up) === "opaque") {
        onSurface = true;
        break;
      }
    }
    if (!onSurface) out.push(`${el.tagName}.${(el.getAttribute("class") ?? "").trim()} [${el.getAttribute("data-testid") ?? ""}]`);
  }
  return out;
}

async function expectOpaque(page: Page, label: string): Promise<void> {
  expect(await page.evaluate(seeThroughChrome), `${label}: chrome the map shows through`).toEqual([]);
}

for (const viewport of [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
]) {
  for (const theme of ["dark", "light"] as const) {
    test(`chrome over the map hides it (${viewport.width}, ${theme})`, async ({ browser }) => {
      test.setTimeout(150_000);
      const res = await fetch(`${server!.url}api/settings`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ preferences: { language: "en", theme } })
      });
      expect(res.ok).toBe(true);
      const context = await browser.newContext({ viewport });
      try {
        const page = await context.newPage();
        await page.goto(server!.url);
        await waitForArchMap(page);
        await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBe(theme);
        await expectOpaque(page, "the map");

        await page.getByTestId("layers-button").click();
        await expect(page.getByTestId("map-layers-popover")).toBeVisible();
        await expectOpaque(page, "the Layers panel");
        await page.getByTestId("layers-button").click();

        await page.locator("[data-testid='arch-layer'] .fl-arch-layer-purpose").first().click();
        await expect(page.getByTestId("context-card")).toBeVisible();
        await expectOpaque(page, "the contextual card");
        await page.keyboard.press("Escape");

        await page.getByTestId("composer-input").fill("How is the map drawn?");
        await page.getByTestId("composer-input").press("Enter");
        await expect(page.getByTestId("composer-answer")).toHaveAttribute("data-status", "answered", { timeout: 20_000 });
        await expectOpaque(page, "an answer");
      } finally {
        await context.close();
      }
    });
  }
}
