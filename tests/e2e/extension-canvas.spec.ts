import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { runCmd } from "../../src/core/git-utils.js";

/**
 * The extension as users get it: the built `.github/extensions/molecode` installed into
 * `~/.copilot/extensions/molecode`, run in its own process started in a scratch folder (as Copilot
 * does), with its canvas opened on a repository. Everything here talks to that built server, not
 * to the TypeScript sources.
 */

const BUILT_EXTENSION = path.join(process.cwd(), ".github", "extensions", "molecode");
const HOST = path.join(process.cwd(), "tests", "e2e", "fixtures", "extension-host.mjs");

let host: ChildProcess | null = null;
let url = "";
const tempDirs: string[] = [];
let home = "";
let repo = "";
let plainFolder = "";

function tempDir(prefix: string): string {
  const dir = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), `molecode-ext-${prefix}-`))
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

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  test.setTimeout(120_000);
  expect(
    fs.existsSync(path.join(BUILT_EXTENSION, "extension.mjs")),
    "run `npm run build` first"
  ).toBe(true);

  home = tempDir("home");
  const installed = path.join(home, ".copilot", "extensions", "molecode");
  fs.cpSync(BUILT_EXTENSION, installed, { recursive: true });

  repo = path.join(home, "code", "omega-shop");
  fs.mkdirSync(repo, { recursive: true });
  await runCmd("git", ["init", "-b", "main"], repo);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], repo);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], repo);
  writeService(repo, "Omega");
  await runCmd("git", ["add", "-A"], repo);
  await runCmd("git", ["commit", "-m", "init"], repo);

  plainFolder = path.join(home, "code", "sigma-folder");
  writeService(plainFolder, "Sigma");

  const scratch = tempDir("scratch");
  host = spawn(process.execPath, [HOST, path.join(installed, "extension.mjs"), repo], {
    cwd: scratch,
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      MOLECODE_SETTINGS_PATH: path.join(home, ".molecode", "settings.json"),
      MOLECODE_DISABLE_BG_AI: "1"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let stderr = "";
  host.stderr?.on("data", (chunk) => (stderr += String(chunk)));
  const firstLine = await new Promise<string>((resolve, reject) => {
    const lines = readline.createInterface({ input: host!.stdout! });
    lines.once("line", resolve);
    host!.once("exit", (code) => reject(new Error(`extension host exited (${code}): ${stderr}`)));
  });
  url = (JSON.parse(firstLine) as { url: string }).url;
});

test.afterAll(async () => {
  host?.kill();
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const chip = (page: Page) => page.locator(".fl-map-target-chip");

async function openCanvas(page: Page): Promise<void> {
  await page.goto(url, { waitUntil: "networkidle" });
  await expect(page.getByTestId("chrome-topbar")).toBeVisible();
  const coach = page.getByTestId("coach-dismiss-btn");
  if (await coach.count()) await coach.click();
  await expect(chip(page)).toContainText("omega-shop");
}

async function openLocalTab(page: Page): Promise<void> {
  await chip(page).click();
  await page.getByTestId("target-tab-local").click();
}

test("The installed extension's canvas answers every endpoint the switcher uses", async ({
  page
}) => {
  await openCanvas(page);
  const statuses = await page.evaluate(async () => {
    const get = async (p: string) => (await fetch(p)).status;
    return {
      folders: await get("/api/fs/list"),
      recent: await get("/api/targets/recent"),
      health: await (await fetch("/api/health")).json()
    };
  });
  expect(statuses.folders).toBe(200);
  expect(statuses.recent).toBe(200);
  // The page and the server come from the same build, so no update notice.
  expect(statuses.health.buildId).toMatch(/^[0-9a-f]{12}$/);
  await expect(page.getByTestId("stale-build-notice")).toHaveCount(0);
});

test("Local keeps the repository, Browse starts at the home folder", async ({ page }) => {
  await openCanvas(page);
  await openLocalTab(page);
  await page.getByTestId("local-working-tree").click();
  await expect(page.getByTestId("target-popover")).toHaveCount(0);
  await expect(chip(page)).toContainText("omega-shop");

  await openLocalTab(page);
  await page.getByTestId("local-browse").click();
  const browser = page.getByTestId("directory-browser");
  await expect(browser.getByTestId("directory-path")).toHaveText(home);
  await browser.locator("[data-testid='directory-entry'][data-name='code']").click();
  await expect(
    browser.locator("[data-testid='directory-entry'][data-name='omega-shop']")
  ).toContainText("git");
});

test("A plain folder opens as a folder; a missing path keeps the map", async ({ page }) => {
  await openCanvas(page);
  await openLocalTab(page);
  await page.getByTestId("local-path-input").fill(path.join(home, "code", "missing"));
  await page.getByTestId("local-path-open").click();
  await expect(page.getByTestId("target-switch-error")).toContainText("Can't find");
  await expect(chip(page)).toContainText("omega-shop");

  await page.getByTestId("local-path-input").fill(plainFolder);
  await page.getByTestId("local-path-open").click();
  await expect(chip(page)).toContainText("sigma-folder");
  await expect(page.getByTestId("target-folder-tag")).toBeVisible();
  await chip(page).click();
  await expect(page.getByTestId("target-tab-prs")).toHaveCount(0);
  await expect(page.getByTestId("target-tab-branches")).toHaveCount(0);
});

test("A window whose server is older than the installed files says to reopen it", async ({
  page
}) => {
  // What a server started before an update answers: no build id at all.
  await page.route("**/api/health", (route) =>
    route.fulfill({ json: { ok: true, repoName: "omega-shop", target: "omega-shop" } })
  );
  await page.goto(url, { waitUntil: "networkidle" });
  await expect(page.getByTestId("stale-build-notice")).toContainText("Close it and open it again");
  await expect(page.getByTestId("coach-overlay")).toHaveCount(0);
});
