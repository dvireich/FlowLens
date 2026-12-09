import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { waitForArchMap } from "./archMapHelpers.js";

/**
 * A theme you chose is the theme you get back: after a reload, and in a browser that has never
 * opened MoleCode on this address (the server takes a new port each time it starts).
 */

let server: RunningMoleCodeServer | null = null;
let settingsDir = "";
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;

test.beforeAll(async () => {
  settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-theme-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(settingsDir, "settings.json");
  server = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: process.cwd() } });
});

test.afterAll(async () => {
  await server?.close();
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  fs.rmSync(settingsDir, { recursive: true, force: true });
});

const theme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute("data-theme"));

test("a saved light theme survives a reload and a fresh browser", async ({ browser }) => {
  test.setTimeout(150_000);
  const res = await fetch(`${server!.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { theme: "light" } })
  });
  expect(res.ok).toBe(true);

  const context = await browser.newContext({ viewport: { width: 1520, height: 920 } });
  try {
    const page = await context.newPage();
    await page.goto(server!.url);
    await waitForArchMap(page);
    await expect.poll(() => theme(page), { message: "a fresh browser" }).toBe("light");
    await page.reload();
    await waitForArchMap(page);
    await page.waitForTimeout(1000);
    expect(await theme(page), "after a reload").toBe("light");
  } finally {
    await context.close();
  }
});
