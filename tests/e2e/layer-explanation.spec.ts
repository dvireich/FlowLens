import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ArchitectureOperationInput } from "../../src/core/architecture-operation.js";
import { runCmd } from "../../src/core/git-utils.js";
import type { LayerExplanationInput } from "../../src/core/layer-explanation.js";
import type { MoleCodeSnapshot } from "../../src/core/types.js";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import { CHROME_SURFACES, collectChromeSafeZoneReport, settle, waitForArchMap } from "./archMapHelpers.js";

/**
 * A layer explains itself: selecting a layer shows what the map knows at once and an honest
 * "writing" line in its card, then the AI's explanation from the layer's code (what it is for, how
 * it works, what it owns and leaves to others, why its neighbours call it, its parts, what is worth
 * knowing). Selecting it again is instant; a part opens on the map or as code; without an AI the
 * card says it shows only a short version. English and Hebrew, at 1520x920 and the 820x900 canvas.
 */

process.env.MOLECODE_AI_LOG = "0";

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
] as const;
const LANGUAGES = ["en", "he"] as const;
type Lang = (typeof LANGUAGES)[number];

/** What the stubbed model says about a layer, per language. */
const WORDS = {
  en: {
    summary: "It turns each order into a priced, saved purchase, so the rest of the shop only ever sees complete orders.",
    steps: [
      { lead: "Takes the order", text: "An order arrives from the command line." },
      { lead: "Prices it", text: "It works out what the order costs." },
      { lead: "Hands it on", text: "It hands the priced order on to be saved." }
    ],
    owns: ["Deciding what an order costs.", "Making sure every order is saved once."],
    avoids: ["Writing anything to disk itself; storage does that."],
    why: "It needs this to finish an order end to end.",
    part: "Does one clear job for this layer.",
    notes: ["Every order goes through here, so a slip here stops all sales."]
  },
  he: {
    summary: "היא הופכת כל הזמנה לרכישה מתומחרת ושמורה, כך ששאר החנות רואה רק הזמנות שלמות.",
    steps: [
      { lead: "מקבלת הזמנה", text: "הזמנה מגיעה משורת הפקודה." },
      { lead: "מתמחרת", text: "היא מחשבת כמה עולה מה שהוזמן." },
      { lead: "מעבירה הלאה", text: "היא מעבירה את ההזמנה המתומחרת לשמירה." }
    ],
    owns: ["להחליט כמה עולה הזמנה.", "לוודא שכל הזמנה נשמרת פעם אחת."],
    avoids: ["לכתוב משהו לדיסק בעצמה; שכבת האחסון עושה את זה."],
    why: "היא צריכה את זה כדי להשלים הזמנה מקצה לקצה.",
    part: "עושה עבודה אחת ברורה בשביל השכבה.",
    notes: ["כל הזמנה עוברת כאן, אז טעות כאן עוצרת את כל המכירות."]
  }
} as const;

const tempDirs: string[] = [];
const savedEnv = {
  home: process.env.MOLECODE_HOME,
  settings: process.env.MOLECODE_SETTINGS_PATH,
  cli: process.env.MOLECODE_DISABLE_CLI_AGENT,
  bg: process.env.MOLECODE_DISABLE_BG_AI
};

function tempDir(prefix: string): string {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `molecode-explain-${prefix}-`)));
  tempDirs.push(dir);
  return dir;
}

/** A small shop: a command line that places orders, which are priced and then saved. */
async function createShop(): Promise<string> {
  const dir = tempDir("shop");
  const write = (rel: string, body: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  };
  write("src/cli/main.ts", `import { OrderService } from "../orders/order-service";\nexport function main(argv: string[]): void {\n  new OrderService().place(argv[0] ?? "");\n}\n`);
  write("src/orders/order-service.ts", `import { OrderStore } from "../storage/order-store";\nimport { Pricing } from "./pricing";\nexport class OrderService {\n  private readonly store = new OrderStore();\n  private readonly pricing = new Pricing();\n  public place(sku: string): void {\n    if (!sku) throw new Error("Nothing was ordered");\n    const price = this.pricing.priceOf(sku);\n    this.store.save({ sku, price });\n  }\n}\n`);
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
 * A model that reads the architecture at once (the draft, each purpose rewritten) and explains a
 * layer only when released, so the page can be seen while the explanation is being written.
 */
function gatedModel() {
  let release!: () => void;
  let gate = new Promise<void>((resolve) => (release = resolve));
  let explanations = 0;
  let orderKnown = false;
  const orderOf = new Map<string, boolean>();
  const fn = async (prompt: string) => {
    const last = prompt.slice(prompt.lastIndexOf("\n") + 1);
    if (prompt.includes("# Skill: molecode-architecture")) {
      const input = JSON.parse(last) as ArchitectureOperationInput;
      const lead = input.language === "he" ? "בפועל: " : "In short: ";
      const rewrite = (layers: ArchitectureOperationInput["draft"]): ArchitectureOperationInput["draft"] =>
        layers.map((l) => ({ ...l, purpose: `${lead}${l.purpose}`.slice(0, 240), ...(l.children ? { children: rewrite(l.children) } : {}) }));
      return { text: JSON.stringify({ layers: rewrite(input.draft) }) };
    }
    if (!prompt.includes("# Skill: molecode-layer-explanation")) throw new Error("not stubbed");
    const input = JSON.parse(last) as LayerExplanationInput;
    explanations += 1;
    orderKnown = input.orderKnown;
    orderOf.set(input.layer.id, input.orderKnown);
    await gate;
    const words = WORDS[input.language as Lang] ?? WORDS.en;
    return {
      text: JSON.stringify({
        summary: words.summary,
        steps: words.steps,
        owns: words.owns,
        avoids: words.avoids,
        callsIn: Object.fromEntries(input.callsIn.map((c) => [c.layerId, words.why])),
        callsOut: Object.fromEntries(input.callsOut.map((c) => [c.layerId, words.why])),
        parts: Object.fromEntries(input.parts.map((p) => [p.id, words.part])),
        notes: words.notes
      })
    };
  };
  return {
    fn,
    release: () => release(),
    /** Holds the next explanations until released again. */
    hold: () => {
      gate = new Promise<void>((resolve) => (release = resolve));
    },
    calls: () => explanations,
    orderKnown: () => orderKnown,
    /** Whether each layer explained so far had a proven order of work. */
    orderOf: (layerId: string) => orderOf.get(layerId)
  };
}

async function startServer(language: Lang, ai: ReturnType<typeof gatedModel> | null): Promise<RunningMoleCodeServer> {
  // A fresh cache and settings each time, so nothing is already written.
  process.env.MOLECODE_HOME = tempDir("home");
  process.env.MOLECODE_SETTINGS_PATH = path.join(tempDir("settings"), "settings.json");
  if (ai) {
    delete process.env.MOLECODE_DISABLE_CLI_AGENT;
    delete process.env.MOLECODE_DISABLE_BG_AI;
  } else {
    // No AI on this machine, whatever agent CLI the developer has installed.
    process.env.MOLECODE_DISABLE_CLI_AGENT = "1";
    process.env.MOLECODE_DISABLE_BG_AI = "1";
  }
  const server = await startMoleCodeServer({
    port: 0,
    watch: false,
    prefetchLanguages: false,
    initialTarget: { cwd: await createShop() },
    ...(ai ? { aiCompleteFn: ai.fn } : {})
  });
  const saved = await fetch(`${server.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(saved.ok).toBe(true);
  return server;
}

async function newPage(browser: Browser, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: "en-US" });
  await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
  return context.newPage();
}

const plain = (text: string | null) => stripBidiIsolates(text ?? "").replace(/\s+/g, " ").trim();

/** The top-level layer with the most neighbours: it both uses others and is used by them. */
function busiestLayer(snap: MoleCodeSnapshot) {
  const top = snap.architecture!.layers;
  const usedBy = (id: string) => top.filter((o) => o.calls.some((c) => c.toLayerId === id)).length;
  return [...top].sort((a, b) => b.calls.length + usedBy(b.id) - (a.calls.length + usedBy(a.id)))[0]!;
}

async function selectLayer(page: Page, layerId: string, language: Lang): Promise<void> {
  // The interface speaks the chosen language before anything is asked in it.
  await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");
  await page.locator(`[data-testid='arch-layer'][data-layer-id="${layerId}"] .fl-arch-layer-purpose`).click();
  await expect(page.getByTestId("context-card")).toHaveCount(1);
}

/** Nothing in the card or the chrome overlaps or is cut off. */
async function expectCalmLayout(page: Page, label: string): Promise<void> {
  const report = await page.evaluate(collectChromeSafeZoneReport, [...CHROME_SURFACES, "[data-testid='context-card']"]);
  expect(report.clipped, `${label}: clipped text`).toEqual([]);
  expect(
    report.overlaps.filter((o) => o.includes("context-card") && o.includes("chrome")),
    `${label}: the card over the chrome`
  ).toEqual([]);
  const card = await page.getByTestId("context-card").boundingBox();
  const viewport = page.viewportSize()!;
  expect(card!.x >= 0 && card!.y >= 0 && card!.x + card!.width <= viewport.width && card!.y + card!.height <= viewport.height, `${label}: card inside the window`).toBe(true);
}

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
});

test.afterAll(() => {
  for (const [key, value] of [
    ["MOLECODE_HOME", savedEnv.home],
    ["MOLECODE_SETTINGS_PATH", savedEnv.settings],
    ["MOLECODE_DISABLE_CLI_AGENT", savedEnv.cli],
    ["MOLECODE_DISABLE_BG_AI", savedEnv.bg]
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

test.describe.configure({ mode: "serial" });

for (const language of LANGUAGES) {
  for (const viewport of VIEWPORTS) {
    const size = `${language}-${viewport.width}x${viewport.height}`;

    test(`a selected layer explains itself in depth (${size})`, async ({ browser }) => {
      test.setTimeout(120_000);
      const t = createTranslator(language);
      const words = WORDS[language];
      const model = gatedModel();
      const server = await startServer(language, model);
      try {
        const page = await newPage(browser, viewport);
        await page.goto(server.url, { waitUntil: "domcontentloaded" });
        await waitForArchMap(page);
        const snap = (await server.engine.getSnapshot()) as MoleCodeSnapshot;
        expect(snap.architecture?.source).toBe("ai");
        const layer = busiestLayer(snap);

        // At once: what the map knows, and an honest line that a fuller explanation is being written.
        await selectLayer(page, layer.id, language);
        const card = page.getByTestId("context-card");
        const line = card.getByTestId("layer-explanation-line");
        await expect(line).toBeVisible();
        await expect.poll(async () => plain(await line.textContent())).toContain(plain(t("contextCard.explanation.writing")));
        await expect(card).toHaveAttribute("data-explanation-source", "fallback");
        await expect(card.getByTestId("context-card-sentence")).toHaveText(layer.purpose);
        // Nothing is guessed meanwhile: no steps until the AI has read the code.
        await expect(card.getByTestId("layer-explanation-steps")).toHaveCount(0);
        await settle(page, 300);
        await expectCalmLayout(page, `${size} writing`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `layer-explanation-writing-${size}.png`) });

        // Then the AI's explanation, from the layer's code.
        model.release();
        await expect(card).toHaveAttribute("data-explanation-source", "ai", { timeout: 15_000 });
        await expect(line).toHaveCount(0);
        await expect(card.getByTestId("context-card-sentence")).toHaveText(words.summary);
        // How it works stays open, each step led by a few words; the shop's journey runs through this layer.
        expect(model.orderKnown(), "the journey's steps run through this layer").toBe(true);
        await expect(card.getByTestId("layer-explanation-steps")).toHaveAttribute("data-ordered", "true");
        await expect(card.getByTestId("layer-explanation-steps").locator("h3")).toHaveText(t("contextCard.explanation.howItWorks"));
        await expect(card.getByTestId("layer-explanation-steps").locator("li")).toHaveText(words.steps.map((s) => `${s.lead} ${s.text}`));
        await expect(card.locator(".fl-context-card-step-lead").first()).toHaveText(words.steps[0]!.lead);
        // The borders and what is worth knowing wait behind their headings, and open on a click.
        for (const [key, items] of [["owns", words.owns], ["avoids", words.avoids], ["notes", words.notes]] as const) {
          const fold = card.getByTestId(`layer-explanation-${key}`);
          await expect(fold).not.toHaveAttribute("open", "");
          await expect(fold.locator("li").first()).toBeHidden();
          await fold.locator("summary").click();
          await expect(fold.locator("li")).toHaveText([...items]);
        }
        // Uses and Used by say why in the explanation's words; the parts say what each one does.
        const rows = card.locator("[data-testid^='context-card-call-']");
        expect(await rows.count()).toBeGreaterThan(0);
        for (const text of await rows.allTextContents()) expect(plain(text)).toContain(plain(words.why));
        const parts = card.getByTestId("layer-explanation-part");
        expect(await parts.count()).toBeGreaterThan(0);
        for (const text of await parts.allTextContents()) expect(plain(text)).toContain(plain(words.part));
        // Plain words only: no file names in what the card says.
        expect(await card.textContent()).not.toMatch(/\.(ts|tsx|js)\b/);
        await settle(page, 300);
        await expectCalmLayout(page, `${size} explained`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `layer-explanation-ai-${size}.png`) });
        await card.locator(".fl-context-card-body").evaluate((el) => el.scrollTo(0, el.scrollHeight));
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `layer-explanation-ai-end-${size}.png`) });

        // Selecting it again is instant: no writing line, no second model call.
        await page.getByTestId("context-card").getByRole("button", { name: t("contextCard.card.close") }).click();
        await expect(card).toHaveCount(0);
        await selectLayer(page, layer.id, language);
        await expect(card).toHaveAttribute("data-explanation-source", "ai");
        await expect(card.getByTestId("layer-explanation-line")).toHaveCount(0);
        expect(model.calls()).toBe(1);

        // A new reading of the code (an edit, then a refresh) never shows the explanation of the old
        // code: the card says it is writing again, and the new one replaces it when it lands.
        model.hold();
        const edited = layer.modules[0] ?? layer.children.flatMap((c) => c.modules)[0];
        expect(edited, "the layer has a module to edit").toBeTruthy();
        fs.appendFileSync(path.join(server.engine.currentSnapshot!.target.repoPath, edited!), "\n// a later note\n");
        const refreshed = await fetch(`${server.url}api/refresh`, { method: "POST", body: "{}" });
        expect(refreshed.ok).toBe(true);
        await expect(card.getByTestId("layer-explanation-line")).toBeVisible({ timeout: 15_000 });
        await expect(card).toHaveAttribute("data-explanation-source", "fallback");
        await expect(card.getByTestId("context-card-sentence")).not.toHaveText(words.summary);
        model.release();
        await expect(card).toHaveAttribute("data-explanation-source", "ai", { timeout: 15_000 });
        expect(model.calls()).toBe(2);

        // A layer the journey crosses in one step has no proven order: how it works is still told,
        // as unnumbered points with their lead-ins, never as a sequence.
        // Its neighbour, opened from the card's own Uses / Used by row.
        const row = card.locator("[data-testid^='context-card-call-']").first();
        const otherId = (await row.getAttribute("data-layer-id"))!;
        await row.click();
        await expect(page.getByTestId("context-card-title")).toHaveText(snap.architecture!.layers.find((l) => l.id === otherId)!.name);
        await expect(card).toHaveAttribute("data-explanation-source", "ai", { timeout: 15_000 });
        expect(model.orderOf(otherId), "one step of the journey runs here").toBe(false);
        const points = card.getByTestId("layer-explanation-steps");
        await expect(points).toHaveAttribute("data-ordered", "false");
        await expect(points.locator("ul")).toBeVisible();
        await expect(points.locator("ol")).toHaveCount(0);
        await expect(points.locator(".fl-context-card-step-lead")).toHaveText(words.steps.map((s) => s.lead));
        await settle(page, 300);
        await expectCalmLayout(page, `${size} unordered`);
        await page.screenshot({ path: path.join(ARTIFACT_DIR, `layer-explanation-unordered-${size}.png`) });
        await selectLayer(page, layer.id, language);
        await expect(card).toHaveAttribute("data-explanation-source", "ai", { timeout: 15_000 });

        // A part opens where it lives: a sub-layer on the map, a module as its code.
        const part = parts.first();
        const kind = await part.getAttribute("data-part-kind");
        const partName = plain(await part.locator("b").textContent());
        await part.click();
        if (kind === "layer") {
          await expect(page.getByTestId("context-card-title")).toHaveText(partName);
        } else {
          await expect(page.locator(".fl-code-sheet-panel")).toBeVisible();
        }
        await page.context().close();
      } finally {
        await server.close();
      }
    });
  }

  test(`without an AI the card says it shows a short version (${language})`, async ({ browser }) => {
    test.setTimeout(120_000);
    const t = createTranslator(language);
    const server = await startServer(language, null);
    try {
      const page = await newPage(browser, VIEWPORTS[1]);
      await page.goto(server.url, { waitUntil: "domcontentloaded" });
      await waitForArchMap(page);
      const snap = (await server.engine.getSnapshot()) as MoleCodeSnapshot;
      await selectLayer(page, busiestLayer(snap).id, language);
      const card = page.getByTestId("context-card");
      await expect(card.getByTestId("layer-explanation-short")).toHaveText(t("contextCard.explanation.shortNoAi"));
      await expect(card.getByTestId("layer-explanation-line")).toHaveCount(0);
      await expect(card.getByTestId("layer-explanation-retry")).toHaveCount(0);
      await expect(card.getByTestId("layer-explanation-steps")).toHaveCount(0);
      await settle(page, 300);
      await expectCalmLayout(page, `${language} no AI`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `layer-explanation-no-ai-${language}-820x900.png`) });
      await page.context().close();
    } finally {
      await server.close();
    }
  });
}
