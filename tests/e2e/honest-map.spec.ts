import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ArchitectureOperationInput } from "../../src/core/architecture-operation.js";
import { runCmd } from "../../src/core/git-utils.js";
import type { MoleCodeSnapshot } from "../../src/core/types.js";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { CHROME_SURFACES, collectChromeSafeZoneReport, settle, waitForArchMap } from "./archMapHelpers.js";

/**
 * The map never shows a guess as fact: while the AI reads the code the user sees an honest wait
 * (no layer names or purposes), the AI's map then arrives with a short note, a failed read shows
 * a rough map that says so, the card speaks of Uses and Used by, and nothing reopens a card the
 * user closed. In English and Hebrew, at the Copilot canvas size and on a wide screen.
 */

process.env.MOLECODE_AI_LOG = "0";

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
] as const;
const LANGUAGES = ["en", "he"] as const;
type Lang = (typeof LANGUAGES)[number];

const tempDirs: string[] = [];
const savedEnv = {
  home: process.env.MOLECODE_HOME,
  settings: process.env.MOLECODE_SETTINGS_PATH,
  ai: process.env.MOLECODE_DISABLE_BG_AI
};

function tempDir(prefix: string): string {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `molecode-honest-${prefix}-`)));
  tempDirs.push(dir);
  return dir;
}

/** A small shop: a command line that places orders, which a store saves. */
async function createShop(): Promise<string> {
  const dir = tempDir("shop");
  const write = (rel: string, body: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  };
  write("src/cli/main.ts", `import { OrderService } from "../orders/order-service";\nexport function main(argv: string[]): void {\n  new OrderService().place(argv[0] ?? "");\n}\n`);
  write("src/orders/order-service.ts", `import { OrderStore } from "../storage/order-store";\nimport { Pricing } from "./pricing";\nexport class OrderService {\n  private readonly store = new OrderStore();\n  public place(sku: string): void {\n    const price = new Pricing().priceOf(sku);\n    this.store.save({ sku, price });\n  }\n}\n`);
  write("src/orders/pricing.ts", `export class Pricing {\n  public priceOf(sku: string): number {\n    return sku.length;\n  }\n}\n`);
  write("src/storage/order-store.ts", `export class OrderStore {\n  public save(order: { sku: string; price: number }): void {\n    console.log(order.sku, order.price);\n  }\n}\n`);
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], dir);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], dir);
  await runCmd("git", ["add", "-A"], dir);
  await runCmd("git", ["commit", "-m", "shop"], dir);
  return dir;
}

/**
 * A model that answers the architecture read only when released (or fails it while `failing`),
 * with the draft it was given, each purpose rewritten so the read is not a copy of the draft.
 */
function gatedModel() {
  let release!: () => void;
  let gate = new Promise<void>((resolve) => (release = resolve));
  const state = { failing: false };
  const fn = async (prompt: string) => {
    if (!prompt.includes("# Skill: molecode-architecture")) return { text: "The order is placed, priced and then saved." };
    await gate;
    if (state.failing) throw new Error("model offline");
    const input = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)) as ArchitectureOperationInput;
    const lead = input.language === "he" ? "בפועל: " : "In short: ";
    const rewrite = (layers: ArchitectureOperationInput["draft"]): ArchitectureOperationInput["draft"] =>
      layers.map((l) => ({ ...l, purpose: `${lead}${l.purpose}`.slice(0, 240), ...(l.children ? { children: rewrite(l.children) } : {}) }));
    return { text: JSON.stringify({ layers: rewrite(input.draft) }) };
  };
  return {
    fn,
    state,
    release: () => release(),
    hold: () => {
      gate = new Promise<void>((resolve) => (release = resolve));
    }
  };
}

interface Rig {
  server: RunningMoleCodeServer;
  model: ReturnType<typeof gatedModel>;
}

async function startRig(language: Lang): Promise<Rig> {
  // A fresh cache and settings each time, so the AI's read is never already there.
  process.env.MOLECODE_HOME = tempDir("home");
  process.env.MOLECODE_SETTINGS_PATH = path.join(tempDir("settings"), "settings.json");
  const model = gatedModel();
  const server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: await createShop() },
    aiCompleteFn: model.fn
  });
  const saved = await fetch(`${server.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(saved.ok).toBe(true);
  return { server, model };
}

async function newPage(browser: Browser, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: "en-US" });
  await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  return context.newPage();
}

const plain = (text: string | null) => stripBidiIsolates(text ?? "").replace(/\s+/g, " ").trim();

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
});

test.afterAll(() => {
  for (const [key, value] of [
    ["MOLECODE_HOME", savedEnv.home],
    ["MOLECODE_SETTINGS_PATH", savedEnv.settings],
    ["MOLECODE_DISABLE_BG_AI", savedEnv.ai]
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

for (const language of LANGUAGES) {
  test(`${language}: an honest wait, then the AI's map with a note, Uses and Used by, no stray pill or red badges (1520 and 820)`, async ({
    browser
  }) => {
    test.setTimeout(180_000);
    const t = createTranslator(language);
    for (const viewport of VIEWPORTS) {
      const size = `${language} ${viewport.width}x${viewport.height}`;
      const { server, model } = await startRig(language);
      try {
        const page = await newPage(browser, viewport);
        await page.goto(server.url, { waitUntil: "domcontentloaded" });
        const repo = (await server.engine.getSnapshot()).target.repoName;

        // While the AI reads: faint boxes and one honest line, no layer names or purposes.
        await expect(page.getByTestId("arch-skeleton")).toBeVisible();
        await expect(page.locator("[data-testid='arch-layer']")).toHaveCount(0);
        const status = page.getByTestId("arch-read-status");
        await expect(status).toBeVisible();
        await expect.poll(async () => plain(await status.textContent())).toContain(plain(t("architecture.reading.title", { repo })));
        await expect.poll(async () => plain(await page.locator(".fl-arch-skeleton-note").textContent())).toBe(
          plain(t("architecture.reading.waitNote", { repo }))
        );
        expect(
          await page.evaluate(collectChromeSafeZoneReport, [
            ...CHROME_SURFACES,
            "[data-testid='arch-read-status']",
            ".fl-arch-skeleton-note"
          ]),
          `${size}: chrome while reading`
        ).toEqual({ overlaps: [], clipped: [] });
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `honest-30-reading-${size}.png`) });

        // Whoever would rather not wait can look at a rough map meanwhile, said to be rough.
        if (viewport.width === 820) {
          await page.getByTestId("arch-show-rough").click();
          await waitForArchMap(page);
          await expect
            .poll(async () => plain(await status.textContent()))
            .toContain(plain(t("architecture.reading.roughMeanwhile")));
          await page.screenshot({ path: path.join(ARTIFACT_DIR, `honest-30b-rough-meanwhile-${size}.png`) });
          // A card opened on the rough map stays open, and updates in place, when the AI's map lands.
          await page.locator("[data-testid='arch-layer'] .fl-arch-layer-purpose").first().click();
          await expect(page.getByTestId("context-card")).toHaveCount(1);
        }

        // The AI's map arrives in place of the wait, and a short note says so.
        model.release();
        await waitForArchMap(page);
        await expect(page.getByTestId("arch-skeleton")).toHaveCount(0);
        await expect(page.getByTestId("arch-read-status")).toHaveCount(0);
        if (viewport.width === 820) await expect(page.getByTestId("context-card")).toHaveCount(1);
        await expect.poll(async () => plain(await page.getByTestId("toast-info").textContent({ timeout: 1000 }).catch(() => ""))).toContain(plain(t("architecture.reading.ready", { repo })));
        const snap = (await server.engine.getSnapshot()) as MoleCodeSnapshot;
        expect(snap.architecture?.source).toBe("ai");
        await expect(page.locator(".fl-arch-layer-purpose").first()).toContainText(language === "he" ? "בפועל" : "In short");

        // No stray back pill, and code no journey reaches is not a red badge on every card.
        await expect(page.getByTestId("target-back")).toHaveCount(0);
        await expect(page.locator("[data-testid='arch-overlay-count-coverage']")).toHaveCount(0);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `honest-31-ai-map-${size}.png`) });

        // The card says what the layer uses and what uses it, in plain words.
        const top = snap.architecture!.layers;
        const usedBy = (id: string) => top.filter((o) => o.calls.some((c) => c.toLayerId === id));
        const layer = [...top].sort((a, b) => b.calls.length + usedBy(b.id).length - (a.calls.length + usedBy(a.id).length))[0]!;
        await page.locator(`[data-testid='arch-layer'][data-layer-id="${layer.id}"] .fl-arch-layer-purpose`).click();
        const card = page.getByTestId("context-card");
        await expect(page.getByTestId("context-card-title")).toHaveText(layer.name);
        expect(layer.calls.length, "the shop's middle layer uses another").toBeGreaterThan(0);
        expect(usedBy(layer.id).length, "and is used by another").toBeGreaterThan(0);
        await expect(card.getByTestId("context-card-uses").locator("h3")).toHaveText(t("contextCard.sections.uses"));
        await expect(card.getByTestId("context-card-used-by").locator("h3")).toHaveText(t("contextCard.sections.usedBy"));
        await settle(page, 300);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `honest-32-card-${size}.png`) });

        // Pointing at a row lights its arrow with the same words; clicking goes to that layer.
        const row = card.locator("[data-testid^='context-card-call-']").first();
        const otherId = (await row.getAttribute("data-layer-id"))!;
        const other = top.find((l) => l.id === otherId)!;
        const outgoing = (await row.getAttribute("data-testid")) === "context-card-call-out";
        const [fromName, toName] = outgoing ? [layer.name, other.name] : [other.name, layer.name];
        await row.hover();
        const label = page.getByTestId("arch-call-why");
        await expect(label.locator(".fl-arch-call-label-uses")).toHaveText(
          t("architecture.callUses", { from: fromName, to: toName })
        );
        await row.click();
        await expect(page.getByTestId("context-card-title")).toHaveText(other.name);
        await expect(label).toHaveAttribute("data-call-from", outgoing ? layer.id : other.id);
        await settle(page, 300);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `honest-33-uses-row-${size}.png`) });
        // Selecting that layer again on the map is a new selection: the arrow goes out.
        await page.mouse.move(4, viewport.height / 2);
        await page.locator(`[data-testid='arch-layer'][data-layer-id="${other.id}"] .fl-arch-layer-purpose`).click();
        await expect(page.getByTestId("context-card-title")).toHaveText(other.name);
        await expect(label).toHaveCount(0);
        await page.context().close();
      } finally {
        await server.close();
      }
    }
  });

  test(`${language}: a closed card stays closed through background updates and an answer`, async ({ browser }) => {
    test.setTimeout(120_000);
    const { server, model } = await startRig(language);
    model.release();
    try {
      const page = await newPage(browser, VIEWPORTS[1]);
      await page.goto(server.url, { waitUntil: "domcontentloaded" });
      await waitForArchMap(page);
      const card = page.getByTestId("context-card");
      await page.locator("[data-testid='arch-layer'] .fl-arch-layer-purpose").first().click();
      await expect(card).toHaveCount(1);
      await card.getByRole("button", { name: createTranslator(language)("contextCard.card.close") }).click();
      await expect(card).toHaveCount(0);

      // Background updates (enrichment, the watcher, a redraw) push snapshots; none opens a card.
      const engine = server.engine as unknown as { publish(base: MoleCodeSnapshot): void };
      for (let i = 0; i < 4; i += 1) {
        const fetched = page.waitForResponse((r) => r.url().includes("/api/snapshot"));
        engine.publish((await server.engine.getSnapshot()) as MoleCodeSnapshot);
        await fetched;
      }
      await expect(card).toHaveCount(0);

      // An answer about a journey names it, but opens its card only when the user asks.
      const flow = (await server.engine.getSnapshot()).scenarios?.[0];
      expect(flow, "the shop has a journey to ask about").toBeTruthy();
      await page.locator(".fl-composer-input").fill(flow!.title);
      await page.locator(".fl-composer-bar button[type=submit]").click();
      await expect(page.getByTestId("composer-answer")).toHaveAttribute("data-status", "answered", { timeout: 60_000 });
      // The answer names its journey; the card the user closed stays closed.
      const chip = page.getByTestId("composer-answer-flow");
      await expect(chip).toHaveCount(1);
      await expect(card).toHaveCount(0);
      await chip.click();
      await expect(card).toHaveCount(1);
      await page.context().close();
    } finally {
      await server.close();
    }
  });
}

test("A failed read shows a rough map that says so, and Try again reads it once more", async ({ browser }) => {
  test.setTimeout(120_000);
  const t = createTranslator("en");
  const { server, model } = await startRig("en");
  model.state.failing = true;
  model.release();
  try {
    const page = await newPage(browser, VIEWPORTS[1]);
    await page.goto(server.url, { waitUntil: "domcontentloaded" });
    await waitForArchMap(page);
    const notice = page.getByTestId("arch-rough-notice");
    await expect(notice).toContainText(t("architecture.reading.roughTitle"));
    expect(
      await page.evaluate(collectChromeSafeZoneReport, [...CHROME_SURFACES, "[data-testid='arch-rough-notice']"])
    ).toEqual({ overlaps: [], clipped: [] });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "honest-34-rough-820x900.png") });

    model.state.failing = false;
    model.hold();
    await notice.getByRole("button", { name: t("workingLine.retry") }).click();
    // The rough map the user was looking at stays while the AI reads again, said to be rough.
    const status = page.getByTestId("arch-read-status");
    await expect
      .poll(async () => plain(await status.textContent()))
      .toContain(plain(t("architecture.reading.roughMeanwhile")));
    await expect(page.getByTestId("arch-skeleton")).toHaveCount(0);
    await expect(page.getByTestId("navigator-rough-tag")).toBeVisible();
    model.release();
    await expect(status).toHaveCount(0);
    await expect(page.getByTestId("navigator-rough-tag")).toHaveCount(0);
    await expect(page.getByTestId("arch-rough-notice")).toHaveCount(0);
    await expect(page.locator(".fl-arch-layer-purpose").first()).toContainText("In short");
    await page.context().close();
  } finally {
    await server.close();
  }
});
