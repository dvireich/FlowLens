import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { runCmd } from "../../src/core/git-utils.js";
import type { MoleCodeSnapshot } from "../../src/core/types.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { waitForArchMap } from "./archMapHelpers.js";

/**
 * Ask: the question shows at once with what is happening (and Stop), the answer rises from the
 * bottom bar exactly as wide as it, reads right to left in Hebrew with its lists and bold, names
 * on the map link back to the map, and the panel closes with × (still reachable after scrolling)
 * or Esc. The model is stubbed; everything between it and the screen is the real product.
 */

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const LANGUAGES = ["en", "he"] as const;

let server: RunningMoleCodeServer | null = null;
const tempDirs: string[] = [];
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;
/** Questions the stubbed model was stopped on. */
const stopped: string[] = [];
/** Questions the stubbed model was asked, in order. */
const asked: string[] = [];
let repoDir = "";
let slowAnswers = 0;

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-ask-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

function write(repo: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
  fs.writeFileSync(path.join(repo, rel), text);
}

function writeSampleRepo(repo: string): void {
  write(repo, "src/api/server.ts", `import { createOrderRoute } from "./routes";\nexport function startServer() {\n  return createOrderRoute();\n}\n`);
  write(repo, "src/api/routes.ts", `import { placeOrder } from "../domain/orders";\nexport function createOrderRoute() {\n  return { post: (sku: string) => placeOrder(sku) };\n}\n`);
  write(repo, "src/domain/orders.ts", `import { saveOrder } from "../data/orderRepository";\nexport function placeOrder(sku: string) {\n  if (!sku) throw new Error("sku required");\n  return saveOrder({ sku });\n}\n`);
  write(repo, "src/data/orderRepository.ts", `import { db } from "./db";\nexport function saveOrder(order: { sku: string }) {\n  return db.insert("orders", order);\n}\n`);
  write(repo, "src/data/db.ts", `export const db = {\n  insert: (table: string, row: unknown) => ({ table, row })\n};\n`);
}

/**
 * The model's answers wait at a gate while the test holds it (`hold`) and come the moment it is
 * released, so what the test sees while an answer is being written never depends on a timer.
 */
let held = false;
const gate: Array<() => void> = [];
function hold(): void {
  held = true;
}
function release(): void {
  held = false;
  for (const open of gate.splice(0)) open();
}

/** Writes once the gate is open (never, for `forever`), unless stopped first. */
function writing(question: string, signal: AbortSignal | undefined, forever = false): Promise<void> {
  if (!held && !forever) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (!forever) gate.push(resolve);
    signal?.addEventListener("abort", () => {
      stopped.push(question);
      reject(new Error("stopped"));
    });
  });
}

/** The stubbed model: answers in the asked language, naming a layer in bold and a module in backticks. */
async function stubAnswer(
  snapshot: MoleCodeSnapshot,
  req: { question: string; language: string },
  signal?: AbortSignal
): Promise<string> {
  const he = req.language === "he";
  asked.push(req.question);
  if (req.question.includes("fail")) throw new Error("model fell over");
  // A waiting question is never answered; the first slow one is stopped by the test, then answered.
  if (req.question.includes("waiting")) await writing(req.question, signal, true);
  else if (req.question.includes("slow") && slowAnswers++ === 0) await writing(req.question, signal, true);
  else await writing(req.question, signal);  const layer = snapshot.architecture!.layers[0]!.name;
  const file = snapshot.nodes.find((n) => n.filePath.endsWith("orders.ts"))!.filePath;
  const lines = he
    ? [`ההזמנה נשמרת דרך **${layer}**, ורק אז היא נשלחת הלאה.`, "", `- קודם \`${file}:1-5\` בודק את המוצר`, "- אחר כך היא **נשמרת** במסד"]
    : [`The order is saved through **${layer}**, and only then sent on.`, "", `- first \`${file}:1-5\` checks the product`, "- then it is **saved** to the database"];
  if (req.question.includes("long")) {
    for (let i = 1; i <= 24; i += 1) lines.push("", he ? `פסקה ${i} שמסבירה עוד פרט קטן על הדרך.` : `Paragraph ${i} explains one more small detail along the way.`);
  }
  return lines.join("\n");
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  process.env.MOLECODE_SETTINGS_PATH = path.join(tempDir("settings"), "settings.json");
  const repo = tempDir("repo");
  await runCmd("git", ["init", "-b", "main"], repo);
  await runCmd("git", ["config", "user.name", "MoleCode E2E"], repo);
  await runCmd("git", ["config", "user.email", "e2e@molecode.dev"], repo);
  writeSampleRepo(repo);
  repoDir = repo;
  await runCmd("git", ["add", "-A"], repo);
  await runCmd("git", ["commit", "-m", "Initial shop"], repo);
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    initialTarget: { cwd: repo },
    questionRunner: (_prompt, snapshot, req, { signal }) => stubAnswer(snapshot, req, signal)
  });
});

test.afterAll(async () => {
  await server?.close();
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

async function useLanguage(language: "en" | "he"): Promise<void> {
  const res = await fetch(`${server!.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(res.ok).toBe(true);
}

async function openMap(page: Page, viewport: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(viewport);
  await page.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  await page.goto(server!.url, { waitUntil: "networkidle" });
  await waitForArchMap(page);
}

const panel = (page: Page) => page.getByTestId("composer-answer");

/** Types a question and sends it with Enter; resolves with how long the panel took to show it thinking. */
async function ask(page: Page, question: string): Promise<number> {
  const input = page.getByTestId("composer-input");
  await input.fill(question);
  await page.evaluate(() => {
    const w = window as unknown as { __askShownAfter?: number };
    delete w.__askShownAfter;
    const input = document.querySelector("[data-testid='composer-input']")!;
    input.addEventListener(
      "keydown",
      () => {
        const sent = performance.now();
        const seen = () => {
          if (document.querySelector("[data-testid='composer-answer'][data-status='thinking'] [data-testid='answer-working-phase']")) {
            w.__askShownAfter = performance.now() - sent;
            return true;
          }
          return false;
        };
        if (seen()) return;
        const observer = new MutationObserver(() => {
          if (seen()) observer.disconnect();
        });
        observer.observe(document.body, { subtree: true, childList: true, attributes: true });
      },
      { once: true }
    );
  });
  await input.press("Enter");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __askShownAfter?: number }).__askShownAfter)).toBeDefined();
  return (await page.evaluate(() => (window as unknown as { __askShownAfter?: number }).__askShownAfter))!;
}

/** The answer panel and the bottom bar share their left and right edges, to the pixel. */
async function expectFlushWithBar(page: Page, label: string): Promise<void> {
  const card = (await panel(page).boundingBox())!;
  const bar = (await page.locator("[data-testid='chrome-composer-dock'] .fl-composer-bar").boundingBox())!;
  expect(Math.abs(card.x - bar.x), `${label}: left edge`).toBeLessThanOrEqual(1);
  expect(Math.abs(card.x + card.width - (bar.x + bar.width)), `${label}: right edge`).toBeLessThanOrEqual(1);
  expect(Math.abs(card.y + card.height - bar.y), `${label}: no gap above the bar`).toBeLessThanOrEqual(1);
  // Glass, not a hole: the map never shows through the answer.
  const alpha = await panel(page).evaluate((el) => {
    const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(el).backgroundColor);
    const parts = m ? m[1]!.split(",").map(Number) : [];
    return parts.length === 4 ? parts[3]! : parts.length === 3 ? 1 : 0;
  });
  expect(alpha, `${label}: the panel is solid glass`).toBeGreaterThanOrEqual(0.85);
  // The band it covers is reserved (measured as it grows, a frame later): the map keeps clear of it.
  const viewportHeight = page.viewportSize()!.height;
  await expect
    .poll(
      async () =>
        viewportHeight -
        (await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fl-safe-bottom")))) -
        ((await panel(page).boundingBox())?.y ?? 0),
      { message: `${label}: the safe area ends above the panel` }
    )
    .toBeLessThanOrEqual(1);
}

for (const viewport of [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
]) {
  for (const language of LANGUAGES) {
    test(`asking shows the question at once, says what is happening, and answers flush with the bar (${viewport.width}, ${language})`, async ({ page }) => {
      const t = createTranslator(language);
      await useLanguage(language);
      await openMap(page, viewport);

      // The answer waits until the thinking state has been checked.
      hold();
      const shownAfter = await ask(page, language === "he" ? "איך נשמרת הזמנה?" : "How is an order saved?");
      expect(shownAfter, "the question shows with its working line within 100ms").toBeLessThan(100);
      await expect(page.getByTestId("composer-answer-question")).toHaveText(language === "he" ? "איך נשמרת הזמנה?" : "How is an order saved?");
      // The stages move on: from sending it to asking the model, by its name.
      const phase = page.getByTestId("answer-working-phase");
      await expect(phase).toHaveText(
        t("composer.answer.stages.asking", { provider: t("settings.ai.providers.custom.title") }),
        { timeout: 5_000 }
      );
      await expectFlushWithBar(page, `${viewport.width} ${language} thinking`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `ask-thinking-${viewport.width}-${language}.png`) });
      release();

      await expect(panel(page)).toHaveAttribute("data-status", "answered", { timeout: 10_000 });
      const text = page.getByTestId("answer-text");
      await expect(text.locator("li")).toHaveCount(2);
      await expect(text.locator("strong").first()).toBeVisible();
      const style = await text.evaluate((el) => {
        const s = getComputedStyle(el);
        return { direction: s.direction, textAlign: s.textAlign, li: getComputedStyle(el.querySelector("li")!).direction };
      });
      expect(style.direction).toBe(language === "he" ? "rtl" : "ltr");
      expect(["start", language === "he" ? "right" : "left"]).toContain(style.textAlign);
      expect(style.li).toBe(style.direction);
      // The layer in bold and the module in backticks are links back to the map.
      await expect(text.locator("[data-testid='answer-map-link'][data-link-kind='layer']")).toHaveCount(1);
      // A module is shown by the map's name for it, and opens where the answer cited it.
      const moduleLink = text.locator("[data-testid='answer-map-link'][data-link-kind='node']");
      await expect(moduleLink).toHaveCount(1);
      await expect(moduleLink).toHaveAttribute("title", /orders\.ts:1-5/);
      await expect(moduleLink).not.toHaveText(/orders\.ts/);
      expect(stripBidiIsolates((await page.getByTestId("composer-answer-provider").textContent()) ?? "")).toBe(
        stripBidiIsolates(t("composer.answer.via", { provider: t("settings.ai.providers.custom.title") }))
      );
      await expectFlushWithBar(page, `${viewport.width} ${language} answered`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `ask-answer-${viewport.width}-${language}.png`) });

      // A layer link shows that layer where it sits, and the answer stays open.
      await text.locator("[data-testid='answer-map-link'][data-link-kind='layer']").click();
      await expect(page.getByTestId("context-card")).toBeVisible();
      await expect(panel(page)).toBeVisible();
      // That card is newer than the answer: Esc closes it first, and the answer stays.
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("context-card")).toHaveCount(0);
      await expect(panel(page)).toBeVisible();

      // A long answer scrolls under its header: × stays in reach, and a hairline marks the edge.
      await ask(page, language === "he" ? "תסביר בפירוט long" : "Explain it long");
      await expect(panel(page)).toHaveAttribute("data-status", "answered", { timeout: 10_000 });
      await page.getByTestId("composer-answer-scroll").evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect(panel(page)).toHaveClass(/is-scrolled/);
      const close = page.getByTestId("composer-answer-close");
      await expect(close).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `ask-answer-scrolled-${viewport.width}-${language}.png`) });
      await expectFlushWithBar(page, `${viewport.width} ${language} long`);
      await close.click();
      await expect(panel(page)).toHaveCount(0);
    });
  }
}

test("Stop ends the model's work, Try again asks again, Esc closes, and a failure says so with Try again", async ({ page }) => {
  const t = createTranslator("en");
  await useLanguage("en");
  await openMap(page, { width: 1520, height: 920 });

  await ask(page, "A slow question");
  await expect(page.getByTestId("answer-working-phase")).toBeVisible();
  await panel(page).getByRole("button", { name: t("workingLine.stop") }).click();
  await expect(panel(page)).toHaveAttribute("data-status", "stopped");
  // Stop went away under the pointer: focus moved to Try again, not to the page.
  await expect(page.getByTestId("answer-working-retry")).toBeFocused();
  // Stopping closed the request, and the server stopped the model.
  await expect.poll(() => stopped.includes("A slow question")).toBe(true);
  hold();
  await page.getByTestId("answer-working-retry").click();
  // Try again went away under the pointer: focus is on Stop; when the answer comes, on ×.
  await expect(panel(page).getByRole("button", { name: t("workingLine.stop") })).toBeFocused();
  release();
  await expect(panel(page)).toHaveAttribute("data-status", "answered", { timeout: 10_000 });
  await expect(page.getByTestId("composer-answer-close")).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByTestId("composer-input")).toBeFocused();

  await ask(page, "Please fail");
  await expect(panel(page)).toHaveAttribute("data-status", "failed", { timeout: 10_000 });
  await expect(page.getByTestId("answer-working-phase")).toHaveText(t("composer.answer.failures.server"));
  await expect(page.getByTestId("answer-working-retry")).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "ask-answer-failed-1520-en.png") });
});

test("the answer panel shares the bar's edges at 1380 too, in both directions", async ({ page }) => {
  for (const language of LANGUAGES) {
    await useLanguage(language);
    await openMap(page, { width: 1380, height: 900 });
    await ask(page, language === "he" ? "מה זה?" : "What is this?");
    await expect(panel(page)).toHaveAttribute("data-status", "answered", { timeout: 10_000 });
    await expectFlushWithBar(page, `1380 ${language}`);
  }
});

test("switching to another branch drops a pending answer and stops its model", async ({ page }) => {
  await useLanguage("en");
  await openMap(page, { width: 1520, height: 920 });
  // Asked about one card of this map.
  await page.locator("[data-testid='arch-layer'] .fl-arch-layer-purpose").first().click();
  await page.getByTestId("context-card").getByRole("button", { name: createTranslator("en")("contextCard.actions.ask") }).click();
  await expect(page.getByTestId("composer-scope-chip")).toBeVisible();
  await ask(page, "A waiting question");
  await expect(page.getByTestId("answer-working-phase")).toBeVisible();

  const res = await fetch(`${server!.url}api/target`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "branch", branch: "main" })
  });
  expect(res.ok).toBe(true);
  // The new map is not the one the question was about: the answer goes, and so does its model call.
  await expect(panel(page)).toHaveCount(0, { timeout: 30_000 });
  await expect.poll(() => stopped.includes("A waiting question")).toBe(true);
  // What it was pointed at was on the old map: the next question is about the new one.
  await expect(page.getByTestId("composer-scope-chip")).toHaveCount(0);

  await fetch(`${server!.url}api/target`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "working", input: "" })
  });
});

test("a question asked while the code is read anew is answered about the new map, without a word", async ({ page }) => {
  await useLanguage("en");
  await openMap(page, { width: 1520, height: 920 });
  hold();
  await ask(page, "What changed just now?");
  await expect(page.getByTestId("answer-working-phase")).toBeVisible();
  // The code changes while the model writes: the map is read again and the answer it was writing
  // is about the map before.
  const original = fs.readFileSync(path.join(repoDir, "src/data/db.ts"), "utf8");
  write(repoDir, "src/data/db.ts", `${original}export const ready = true;\n`);
  try {
    // The page shows the new map before the answer lands.
    const dock = page.getByTestId("chrome-composer-dock");
    const before = await dock.getAttribute("data-snapshot-id");
    await fetch(`${server!.url}api/refresh`, { method: "POST", body: "{}" });
    await expect(dock).not.toHaveAttribute("data-snapshot-id", before ?? "", { timeout: 15_000 });
    release();
    // Asked again by itself, once, about the map now on screen: no "the map changed" for the user.
    await expect(panel(page)).toHaveAttribute("data-status", "answered", { timeout: 15_000 });
    expect(asked.filter((q) => q === "What changed just now?")).toHaveLength(2);
  } finally {
    release();
    write(repoDir, "src/data/db.ts", original);
    await fetch(`${server!.url}api/refresh`, { method: "POST", body: "{}" });
  }
});