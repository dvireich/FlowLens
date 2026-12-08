import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCmd } from "../../src/core/git-utils.js";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { CHROME_EDGE, CHROME_GAP } from "../../src/ui/chromeSafeZone.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { waitForArchMap } from "./archMapHelpers.js";

/**
 * Switching what the map shows, end to end: the Local tab, opening a repository or a plain folder
 * by path, browsing for a folder, failed switches that keep the map, recent targets and going back.
 */

process.env.MOLECODE_DISABLE_BG_AI = "1";

let server: RunningMoleCodeServer | null = null;
const tempDirs: string[] = [];
const savedEnv = {
  HOME: process.env.HOME,
  USERPROFILE: process.env.USERPROFILE,
  MOLECODE_SETTINGS_PATH: process.env.MOLECODE_SETTINGS_PATH
};

let home = "";
let scratch = "";
let repoA = "";
let repoB = "";
let shopRepo = "";
let plainFolder = "";

function tempDir(prefix: string): string {
  const dir = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), `molecode-switch-${prefix}-`))
  );
  tempDirs.push(dir);
  return dir;
}

function write(dir: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
}

function writeService(dir: string, name: string): void {
  write(
    dir,
    "src/api/OrdersController.ts",
    `import { ${name}Service } from "../services/${name}Service";
export class OrdersController {
  constructor(private readonly service: ${name}Service) {}
  submit(sku: string) {
    return this.service.process(sku);
  }
}
`
  );
  write(
    dir,
    `src/services/${name}Service.ts`,
    `export class ${name}Service {
  process(sku: string) {
    return sku.trim();
  }
}
`
  );
}

async function createRepo(dir: string, name: string): Promise<void> {
  fs.mkdirSync(dir, { recursive: true });
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], dir);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], dir);
  writeService(dir, name);
  await runCmd("git", ["add", "-A"], dir);
  await runCmd("git", ["commit", "-m", "init"], dir);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  // The folder browser starts at the home folder: give it one with a known layout.
  home = tempDir("home");
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  // Recent targets are what this spec opened, nothing else this worker opened before it.
  process.env.MOLECODE_SETTINGS_PATH = path.join(home, ".molecode", "settings.json");

  scratch = tempDir("scratch");
  repoA = path.join(tempDir("a"), "alpha-shop");
  repoB = path.join(tempDir("b"), "beta-shop");
  shopRepo = path.join(home, "projects", "gamma-shop");
  plainFolder = path.join(tempDir("plain"), "delta-folder");
  await createRepo(repoA, "Alpha");
  await createRepo(repoB, "Beta");
  await createRepo(shopRepo, "Gamma");
  writeService(plainFolder, "Delta");
  // An uncommitted edit, so the repository has changes a plain folder cannot have.
  write(
    repoA,
    "src/services/AlphaService.ts",
    "export class AlphaService {\n  process(sku: string) {\n    return sku.trim().toUpperCase();\n  }\n}\n"
  );

  // Like the Copilot canvas: the process runs in a scratch folder, the canvas names the repository.
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: scratch, input: repoA }
  });
});

test.afterAll(async () => {
  await server?.close();
  process.env.HOME = savedEnv.HOME;
  process.env.USERPROFILE = savedEnv.USERPROFILE;
  process.env.MOLECODE_SETTINGS_PATH = savedEnv.MOLECODE_SETTINGS_PATH;
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function openMap(page: Page): Promise<void> {
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await expect(page.getByTestId("chrome-topbar")).toBeVisible();
  const coach = page.getByTestId("coach-dismiss-btn");
  if (await coach.count()) {
    await coach.click();
  }
}

const chip = (page: Page) => page.locator(".fl-map-target-chip");
/** A switch reads a repository; on a busy machine that takes longer than the default wait. */
const SWITCH_TIMEOUT_MS = 30_000;

async function openSwitcher(page: Page): Promise<void> {
  await chip(page).click();
  await expect(page.getByTestId("target-popover")).toBeVisible();
}

async function openByPath(page: Page, folder: string): Promise<void> {
  await openSwitcher(page);
  await page.getByTestId("target-tab-local").click();
  await page.getByTestId("local-path-input").fill(folder);
  await page.getByTestId("local-path-open").click();
}

test("Local opens the working tree of the loaded repository, not the process's folder", async ({
  page
}) => {
  await openMap(page);
  await waitForArchMap(page);
  await expect(chip(page)).toContainText("alpha-shop", { timeout: SWITCH_TIMEOUT_MS });

  await openSwitcher(page);
  await page.getByTestId("target-tab-local").click();
  await page.getByTestId("local-working-tree").click();

  await expect(page.getByTestId("target-popover")).toHaveCount(0);
  await expect(chip(page)).toContainText("alpha-shop", { timeout: SWITCH_TIMEOUT_MS });
  await waitForArchMap(page);
  expect((await server!.engine.getSnapshot()).target.repoPath).toBe(repoA);
});

test("A path with nothing to map keeps the map and says why", async ({ page }) => {
  await openMap(page);
  await waitForArchMap(page);

  await openByPath(page, scratch);
  const error = page.getByTestId("target-switch-error");
  await expect(error).toBeVisible();
  await expect(error).toContainText("No code MoleCode can read");
  await expect(page.getByTestId("target-popover")).toBeVisible();
  await expect(chip(page)).toContainText("alpha-shop", { timeout: SWITCH_TIMEOUT_MS });
  await expect(page.locator("[data-testid='arch-layer']").first()).toBeVisible();

  await page.getByTestId("local-path-input").fill(path.join(scratch, "missing"));
  await page.getByTestId("local-path-open").click();
  await expect(error).toContainText("Can't find");
  await expect(chip(page)).toContainText("alpha-shop", { timeout: SWITCH_TIMEOUT_MS });
});

test("Open a git repository by path; the previous one waits in Recent, with no pill on the map", async ({ page }) => {
  await openMap(page);
  await waitForArchMap(page);

  await openByPath(page, repoB);
  await expect(chip(page)).toContainText("beta-shop", { timeout: SWITCH_TIMEOUT_MS });
  await waitForArchMap(page);

  await expect(page.getByTestId("target-back")).toHaveCount(0);
  await openSwitcher(page);
  await page.getByTestId("target-tab-recent").click();
  await page.getByTestId("recent-target-row").filter({ hasText: "alpha-shop" }).click();
  await expect(chip(page)).toContainText("alpha-shop", { timeout: SWITCH_TIMEOUT_MS });
  await waitForArchMap(page);
});

test("Recent targets list what was opened and reopen it", async ({ page }) => {
  await openMap(page);
  await openSwitcher(page);
  await page.getByTestId("target-tab-recent").click();
  const rows = page.getByTestId("recent-target-row");
  await expect(rows.filter({ hasText: "beta-shop" })).toHaveCount(1);
  // The target on screen is not offered again.
  await expect(rows.filter({ hasText: "alpha-shop" })).toHaveCount(0);

  await rows.filter({ hasText: "beta-shop" }).click();
  await expect(chip(page)).toContainText("beta-shop", { timeout: SWITCH_TIMEOUT_MS });
  await waitForArchMap(page);
});

test("A plain folder opens without git: no Changes, branches or PRs", async ({ page }) => {
  await openMap(page);
  await waitForArchMap(page);
  // A repository with an uncommitted edit shows its changes...
  await openByPath(page, repoA);
  await waitForArchMap(page);
  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("layer-toggle-change")).toBeVisible();
  await page.getByTestId("layers-button").click();

  // ...a pasted folder path loads the folder, which has none.
  await openSwitcher(page);
  await page.getByTestId("target-input").fill(plainFolder);
  await page.getByTestId("target-load").click();
  await expect(chip(page)).toContainText("delta-folder", { timeout: SWITCH_TIMEOUT_MS });
  await waitForArchMap(page);
  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("map-layers-popover")).toBeVisible();
  await expect(page.getByTestId("layer-toggle-change")).toHaveCount(0);

  await openSwitcher(page);
  await expect(page.getByTestId("target-tab-prs")).toHaveCount(0);
  await expect(page.getByTestId("target-tab-branches")).toHaveCount(0);
  await expect(page.getByTestId("target-local-panel")).toBeVisible();
});

test("Browse to pick a folder from the home folder", async ({ page }) => {
  await openMap(page);
  await openSwitcher(page);
  await page.getByTestId("target-tab-local").click();
  await page.getByTestId("local-browse").click();

  const browser = page.getByTestId("directory-browser");
  await expect(browser.getByTestId("directory-path")).toHaveText(home);
  await browser.locator("[data-testid='directory-entry'][data-name='projects']").click();
  const gamma = browser.locator("[data-testid='directory-entry'][data-name='gamma-shop']");
  await expect(gamma).toContainText("git");
  await gamma.click();
  await expect(browser.getByTestId("directory-path")).toHaveText(shopRepo);
  await browser.getByTestId("directory-open").click();

  await expect(chip(page)).toContainText("gamma-shop", { timeout: SWITCH_TIMEOUT_MS });
  await waitForArchMap(page);
});

test("An empty map explains why and offers the recent targets", async ({ page }) => {
  // A canvas opened in the scratch folder: nothing to map there.
  const emptyServer = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: scratch }
  });
  try {
    await page.goto(emptyServer.url, { waitUntil: "networkidle" });
    const empty = page.getByTestId("navigator-empty");
    await expect(empty).toBeVisible();
    await expect(page.getByTestId("layer-path-rows")).toHaveCount(0);
    await expect(page.locator(".fl-iso-stair-group")).toHaveCount(0);

    await empty
      .getByTestId("navigator-recent-target")
      .filter({ hasText: "alpha-shop" })
      .click();
    await expect(chip(page)).toContainText("alpha-shop", { timeout: SWITCH_TIMEOUT_MS });
    await waitForArchMap(page);
  } finally {
    await emptyServer.close();
  }
});

async function saveLanguage(language: "en" | "he"): Promise<void> {
  const res = await fetch(`${server!.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(res.ok).toBe(true);
}

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(page: Page, selector: string): Promise<Box> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, selector).not.toBeNull();
  return box!;
}

/**
 * The top row, the working line under it and the bottom row share their outer edges, and the pill
 * and the top bar are one gap apart (mirrored in right-to-left).
 */
async function expectChromeBandsAligned(page: Page, width: number, rtl: boolean): Promise<void> {
  const pill = await boxOf(page, ".fl-strata-mini-pill");
  const bar = await boxOf(page, "[data-testid='chrome-topbar']");
  const line = await boxOf(page, "[data-testid='target-load-line']");
  const bottom = await boxOf(page, ".fl-composer-dock.is-permanent-glass");
  const start = (b: Box) => (rtl ? width - (b.x + b.width) : b.x);
  const end = (b: Box) => (rtl ? b.x : width - (b.x + b.width));
  for (const [name, b] of [["working line", line], ["bottom bar", bottom]] as const) {
    expect(Math.abs(start(b) - CHROME_EDGE), `${name} starts at the outer margin`).toBeLessThanOrEqual(1);
    expect(Math.abs(end(b) - CHROME_EDGE), `${name} ends at the outer margin`).toBeLessThanOrEqual(1);
  }
  expect(Math.abs(start(pill) - CHROME_EDGE), "pill starts at the outer margin").toBeLessThanOrEqual(1);
  expect(Math.abs(end(bar) - CHROME_EDGE), "top bar ends at the outer margin").toBeLessThanOrEqual(1);
  const gap = rtl ? pill.x - (bar.x + bar.width) : bar.x - (pill.x + pill.width);
  expect(Math.abs(gap - CHROME_GAP), "one gap between the pill and the top bar").toBeLessThanOrEqual(1);
  expect(line.y, "the working line sits under the top row").toBeGreaterThanOrEqual(bar.y + bar.height);
}

for (const viewport of [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
]) {
  for (const language of ["en", "he"] as const) {
    test(`Open answers at once, keeps the old map dimmed until the new one is drawn, and says why a path fails (${viewport.width}, ${language})`, async ({
      page
    }) => {
      const t = createTranslator(language);
      const plain = (text: string | null) => stripBidiIsolates(text ?? "");
      await saveLanguage(language);
      try {
        await page.setViewportSize(viewport);
        await openMap(page);
        await waitForArchMap(page);
        const shown = (await server!.engine.getSnapshot()).target.repoPath;
        const next = shown === repoB ? repoA : repoB;
        const nextName = path.basename(next);

        // The server's answer waits until the state in between has been looked at.
        let release = (): void => {};
        const answered = new Promise<void>((resolve) => (release = resolve));
        await page.route("**/api/target", async (route) => {
          const response = await route.fetch();
          await answered;
          await route.fulfill({ response });
        });

        await openSwitcher(page);
        await page.getByTestId("target-tab-local").click();
        await page.getByTestId("local-path-input").fill(next);
        await page.evaluate(() => {
          const marks: Record<string, number> = {};
          (window as unknown as { __open: Record<string, number> }).__open = marks;
          document
            .querySelector("[data-testid='local-path-open']")
            ?.addEventListener("pointerdown", () => (marks.clickAt = performance.now()), { capture: true, once: true });
          const watch = (): void => {
            if (marks.clickAt !== undefined && document.querySelector("[data-testid='target-load-line']")) {
              marks.lineAt = performance.now();
              return;
            }
            requestAnimationFrame(watch);
          };
          requestAnimationFrame(watch);
        });
        await page.getByTestId("local-path-open").click();

        const line = page.getByTestId("target-load-line");
        await expect(line).toBeVisible();
        await page.waitForFunction(
          () => (window as unknown as { __open: Record<string, number> }).__open.lineAt !== undefined
        );
        const marks = await page.evaluate(() => (window as unknown as { __open: Record<string, number> }).__open);
        expect(marks.lineAt - marks.clickAt, "the click is answered on screen (ms)").toBeLessThanOrEqual(100);
        await expect
          .poll(async () => plain(await line.textContent()))
          .toContain(plain(t("targets.loading.title", { target: nextName })));
        await expect(page.getByTestId("target-popover")).toHaveCount(0);
        // The old map stays, dimmed and still, and a second click cannot start another switch.
        await expect(page.getByTestId("map-switch-scrim")).toBeVisible();
        await expect(page.locator("[data-testid='arch-layer']").first()).toBeVisible();
        await expect(chip(page)).toBeDisabled();
        await expectChromeBandsAligned(page, viewport.width, language === "he");
        await page.screenshot({
          path: path.join(os.tmpdir(), "molecode-visual-audit", `target-switch-${viewport.width}-${language}.png`)
        });

        release();
        await expect(chip(page)).toContainText(nextName, { timeout: SWITCH_TIMEOUT_MS });
        await expect(line).toHaveCount(0);
        await expect(page.getByTestId("map-switch-scrim")).toHaveCount(0);
        await waitForArchMap(page);
        await page.unroute("**/api/target");

        // A path that does not exist: one plain sentence where the path was typed, the map stays.
        const missing = path.join(scratch, "missing");
        await openByPath(page, missing);
        const error = page.getByTestId("target-switch-error");
        await expect(error).toBeVisible();
        await expect
          .poll(async () => plain(await error.textContent()))
          .toBe(plain(t("targets.errors.pathNotFound", { path: missing })));
        await expect(page.getByTestId("local-path-input")).toHaveValue(missing);
        await expect(line).toHaveCount(0);
        await expect(chip(page)).toContainText(nextName, { timeout: SWITCH_TIMEOUT_MS });
      } finally {
        await saveLanguage("en");
      }
    });
  }
}