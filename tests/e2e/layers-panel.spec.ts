import { expect, test } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { waitForArchMap } from "./archMapHelpers.js";

/**
 * Opening or closing the Layers panel never moves the map, like the contextual card and the
 * answer: the camera stays where you left it, and nothing has to be drawn again.
 */

let server: RunningMoleCodeServer | null = null;
let settingsDir = "";
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

test.beforeAll(async () => {
  settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-layers-panel-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(settingsDir, "settings.json");
  server = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: process.cwd() } });
});

test.afterAll(async () => {
  await server?.close();
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  fs.rmSync(settingsDir, { recursive: true, force: true });
});

for (const viewport of [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
]) {
  for (const language of ["en", "he"] as const) {
    test(`the Layers panel opens and closes without moving the map (${viewport.width}, ${language})`, async ({ page }) => {
      test.setTimeout(150_000);
      const res = await fetch(`${server!.url}api/settings`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ preferences: { language } })
      });
      expect(res.ok).toBe(true);
      await page.setViewportSize(viewport);
      await page.goto(server!.url);
      await waitForArchMap(page);
      const camera = () => page.locator(".fl-arch-plane").evaluate((el) => (el as HTMLElement).style.transform);
      const settled = async () => {
        await page.waitForFunction(() => !document.documentElement.classList.contains("fl-map-interacting"));
        await page.waitForTimeout(400);
        return camera();
      };
      const before = await settled();
      await page.getByTestId("layers-button").click();
      await expect(page.getByTestId("map-layers-popover")).toBeVisible();
      expect(await settled(), "opening the panel").toBe(before);
      await page.getByTestId("layers-button").click();
      await expect(page.getByTestId("map-layers-popover")).toBeHidden();
      expect(await settled(), "closing the panel").toBe(before);
    });
  }
}
