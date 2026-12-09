import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTranslator, stripBidiIsolates } from "../../src/i18n/index.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../../src/server/http-server.js";
import {
  expectArchInvariants,
  fetchArchSnapshot,
  layerCards,
  settle,
  waitForArchMap,
  type ArchLayerJson
} from "./archMapHelpers.js";

/**
 * Every level reads from where it starts: a way in (a request, a timer, a caller outside) sits at
 * the leading edge with an arrow into the layer it enters, that layer says "Starts here", no arrow
 * crosses a card, and picking a journey numbers the layers it crosses in order.
 */

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const REPO_ROOT = process.cwd();
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
];

// Its own settings file and home: switching the language here must never reach specs running beside
// it, and the map it checks is the one without AI, whatever this machine's AI cache holds.
let settingsDir: string | null = null;
const originalSettingsPath = process.env.MOLECODE_SETTINGS_PATH;
const originalHome = process.env.MOLECODE_HOME;

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-entry-settings-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(settingsDir, "settings.json");
  process.env.MOLECODE_HOME = settingsDir;
});

test.afterAll(() => {
  if (originalSettingsPath === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
  else process.env.MOLECODE_SETTINGS_PATH = originalSettingsPath;
  if (originalHome === undefined) delete process.env.MOLECODE_HOME;
  else process.env.MOLECODE_HOME = originalHome;
  if (settingsDir) fs.rmSync(settingsDir, { recursive: true, force: true });
});

async function saveLanguage(server: RunningMoleCodeServer, language: "en" | "he"): Promise<void> {
  const res = await fetch(`${server.url}api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preferences: { language } })
  });
  expect(res.ok).toBe(true);
}

/**
 * Runs in the page. Each way in of the level (`parent`) comes before the layer it enters in reading
 * order (left of it, right of it in right-to-left, or above it when the level flows down), and the
 * layer it enters carries the "Starts here" tag.
 */
function collectEntryReport(parent: string) {
  const box = (el: Element) => el.getBoundingClientRect();
  const rtl = document.documentElement.dir === "rtl";
  const sources = Array.from(
    document.querySelectorAll<HTMLElement>(`[data-testid='arch-entry-source'][data-parent-id="${parent}"]`)
  );
  const misplaced: string[] = [];
  const unmarked: string[] = [];
  for (const s of sources) {
    const targets = (s.dataset.targets ?? "").split(" ").filter(Boolean);
    if (targets.length === 0) misplaced.push(`${s.dataset.sourceId} enters nothing`);
    for (const target of targets) {
      const card = document.querySelector(`[data-testid='arch-layer'][data-layer-id="${target}"]`);
      if (!card) {
        misplaced.push(`${s.dataset.sourceId} -> missing ${target}`);
        continue;
      }
      const a = box(s);
      const b = box(card);
      const before = rtl ? a.left >= b.right - 1 : a.right <= b.left + 1;
      if (!before && a.bottom > b.top + 1) misplaced.push(`${s.dataset.sourceId} -> ${target}`);
    }
  }
  // "Starts here" points somewhere: every tagged card has a bold arrow into it, a quiet arrow never
  // enters a tagged card, and a level of several cards never tags them all.
  const cards = document.querySelectorAll(`[data-testid='arch-layer'][data-parent-id="${parent}"]`).length;
  const tagged = Array.from(document.querySelectorAll<HTMLElement>("[data-testid='arch-entry-marker']"))
    .map((m) => m.dataset.layerId!)
    .filter((id) => document.querySelector(`[data-testid='arch-layer'][data-parent-id="${parent}"][data-layer-id="${id}"]`));
  const links = Array.from(
    document.querySelectorAll<SVGGElement>(`[data-testid='arch-entry-link'][data-parent-id="${parent}"]`)
  );
  for (const id of tagged) {
    if (!links.some((l) => l.dataset.to === id && l.dataset.quiet !== "true")) unmarked.push(`${id} tagged, no bold arrow`);
  }
  for (const l of links) {
    if (l.dataset.quiet === "true" && tagged.includes(l.dataset.to!)) unmarked.push(`quiet arrow into tagged ${l.dataset.to}`);
  }
  if (cards > 1 && tagged.length >= cards) unmarked.push(`all ${cards} cards tagged`);
  return {
    sources: sources.length,
    links: document.querySelectorAll(`[data-testid='arch-entry-link'][data-parent-id="${parent}"]`).length,
    markerText: document.querySelector("[data-testid='arch-entry-marker']")?.textContent ?? null,
    misplaced,
    unmarked
  };
}

async function expectLevelStarts(page: Page, parent: string, startsHere: string, label: string): Promise<void> {
  const report = await page.evaluate(collectEntryReport, parent);
  expect(report.sources, `${label}: ways in`).toBeGreaterThan(0);
  expect(report.links, `${label}: arrows from the ways in`).toBeGreaterThanOrEqual(report.sources);
  expect(report.misplaced, `${label}: ways in at the leading edge`).toEqual([]);
  expect(report.unmarked, `${label}: "Starts here" points somewhere`).toEqual([]);
  if (report.markerText !== null) expect(stripBidiIsolates(report.markerText)).toBe(startsHere);
  await expectArchInvariants(page, label);
}

/**
 * Selecting a layer a way in enters opens its card, and that way in stays on screen beside it:
 * inside the free area, not under the card.
 */
async function expectWayInStaysWithSelection(page: Page, label: string): Promise<boolean> {
  const marker = page.getByTestId("arch-entry-marker").first();
  if ((await marker.count()) === 0) return false;
  const layerId = (await marker.getAttribute("data-layer-id"))!;
  await page.locator(`[data-testid='arch-layer'][data-layer-id="${layerId}"] .fl-arch-layer-purpose`).click();
  await expect(page.getByTestId("context-card")).toBeVisible();
  await settle(page, 700);
  const report = await page.evaluate((id) => {
    const rs = getComputedStyle(document.documentElement);
    const safe = ["top", "right", "bottom", "left"].map((k) => Number.parseFloat(rs.getPropertyValue(`--fl-safe-${k}`)));
    const card = document.querySelector("[data-testid='context-card']")!.getBoundingClientRect();
    return Array.from(document.querySelectorAll<HTMLElement>("[data-testid='arch-entry-source']"))
      .filter((s) => (s.dataset.targets ?? "").split(" ").includes(id))
      .map((s) => {
        const r = s.getBoundingClientRect();
        const inside =
          r.left >= safe[3]! - 1 &&
          r.top >= safe[0]! - 1 &&
          r.right <= window.innerWidth - safe[1]! + 1 &&
          r.bottom <= window.innerHeight - safe[2]! + 1;
        const underCard = r.left < card.right && r.right > card.left && r.top < card.bottom && r.bottom > card.top;
        return { id: s.dataset.sourceId, inside, underCard };
      });
  }, layerId);
  expect(report.length, `${label}: a way in enters ${layerId}`).toBeGreaterThan(0);
  for (const r of report) {
    expect(r.inside && !r.underCard, `${label}: ${r.id} stays in view with the card open`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await settle(page, 500);
  return true;
}

/**
 * Picks the first journey of the level and checks its path is numbered 1, 2, 3 in exactly the order
 * the server says the journey reaches the sub-layers.
 */
async function expectJourneyNumbered(
  page: Page,
  baseUrl: string,
  layerId: string,
  label: string
): Promise<void> {
  const chips = page.locator(`[data-testid='arch-flow-chip'][data-layer-id="${layerId}"]`);
  await expect(chips.first(), `${label}: a journey chip`).toBeVisible();
  const detail = (await (await page.request.get(`${baseUrl}api/layer/${encodeURIComponent(layerId)}`)).json()) as {
    children: Array<{ id: string; flowSteps?: Record<string, number[]> }>;
  };
  // The first journey shown that crosses the sub-layers of this level.
  const shown = await chips.evaluateAll((els) => els.map((e) => e.getAttribute("data-flow-id")!));
  const flowId = shown.find((id) => detail.children.some((c) => c.flowSteps?.[id] !== undefined)) ?? shown[0]!;
  const chip = page.locator(`[data-testid='arch-flow-chip'][data-layer-id="${layerId}"][data-flow-id="${flowId}"]`);
  // Every visit, in step order, with steps in the same layer one after another folded together.
  const visits: string[] = [];
  for (const s of detail.children
    .flatMap((c) => (c.flowSteps?.[flowId] ?? []).map((step) => ({ id: c.id, step })))
    .sort((a, b) => a.step - b.step)) {
    if (visits[visits.length - 1] !== s.id) visits.push(s.id);
  }
  const expected = visits.map((id, i) => `${i + 1}:${id}`);
  await chip.click();
  await settle(page, 600);
  await expect(page.getByTestId("world-map"), `${label}: the journey picked is the one lit`).toHaveAttribute(
    "data-lit-journey",
    flowId
  );
  const steps = await page
    .getByTestId("arch-journey-step")
    .evaluateAll((els) =>
      els
        .flatMap((e) =>
          (e.getAttribute("data-steps") ?? "").split(" ").map((n) => ({ n: Number(n), id: e.getAttribute("data-layer-id") }))
        )
        .sort((a, b) => a.n - b.n)
        .map((s) => `${s.n}:${s.id}`)
    );
  expect(expected.length, `${label}: the journey crosses this level`).toBeGreaterThan(0);
  expect(steps, `${label}: numbered in the order the journey reaches them`).toEqual(expected);
  // The map moving under a still pointer (the camera pans after the pick) puts another journey's
  // chip under it: the browser reports that at the pointer's last place. It must not take over.
  const box = (await chip.boundingBox())!;
  const other = page.locator(`[data-testid='arch-flow-chip'][data-layer-id="${layerId}"]:not([data-flow-id="${flowId}"])`).first();
  if ((await other.count()) > 0) {
    await page.evaluate(() => {
      const w = window as unknown as { lastPointer?: { x: number; y: number } };
      window.addEventListener("pointermove", (e) => (w.lastPointer = { x: e.clientX, y: e.clientY }), { once: true });
    });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await other.evaluate((el) => {
      // Where the browser last saw the pointer: a still pointer is reported there again.
      const at = (window as unknown as { lastPointer: { x: number; y: number } }).lastPointer;
      const init = { bubbles: true, clientX: at.x, clientY: at.y };
      el.dispatchEvent(new PointerEvent("pointerover", init));
      el.dispatchEvent(new MouseEvent("mouseover", init));
      el.dispatchEvent(new PointerEvent("pointermove", init));
      el.dispatchEvent(new MouseEvent("mousemove", init));
    });
    await settle(page, 300);
    const still = await page
      .getByTestId("arch-journey-step")
      .evaluateAll((els) =>
        els
          .flatMap((e) =>
            (e.getAttribute("data-steps") ?? "").split(" ").map((n) => ({ n: Number(n), id: e.getAttribute("data-layer-id") }))
          )
          .sort((a, b) => a.n - b.n)
          .map((s) => `${s.n}:${s.id}`)
      );
    expect(still, `${label}: a chip the map slides under the pointer does not take over`).toEqual(expected);
    await expect(page.getByTestId("world-map"), `${label}: the journey picked is the one lit`).toHaveAttribute(
      "data-lit-journey",
      flowId
    );
  }
  // The layers the journey doesn't reach step back; at least one layer is lit as on it.
  await expect(page.locator(`[data-testid='arch-layer'][data-parent-id="${layerId}"].is-on-flow`).first()).toBeVisible();
}

async function checkMap(server: RunningMoleCodeServer, name: string, browser: import("@playwright/test").Browser) {
  try {
    await checkMapInEachLanguage(server, name, browser);
  } finally {
    // Settings are shared by every spec in this run: leave the language as the others expect it.
    await saveLanguage(server, "en");
  }
}

async function checkMapInEachLanguage(
  server: RunningMoleCodeServer,
  name: string,
  browser: import("@playwright/test").Browser
) {
  let selectionChecked = 0;
  for (const language of ["en", "he"] as const) {
    await saveLanguage(server, language);
    const t = createTranslator(language);
    for (const viewport of VIEWPORTS) {
      const size = `${name} ${language} ${viewport.width}x${viewport.height}`;
      const context = await browser.newContext({ viewport });
      await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
      const page = await context.newPage();
      const snap = await fetchArchSnapshot(page, server.url);
      await page.goto(server.url, { waitUntil: "networkidle" });
      await waitForArchMap(page);
      await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");

      await expectLevelStarts(page, "root", t("architecture.entry.startsHere"), `${size} top level`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `60-entry-top-${name}-${language}-${viewport.width}.png`) });
      if (await expectWayInStaysWithSelection(page, `${size} top level`)) selectionChecked += 1;

      // Dive into the busiest layer with sub-layers: it starts somewhere too, and its journeys number their path.
      const parent = [...snap.architecture!.layers]
        .filter((l: ArchLayerJson) => l.childCount > 1)
        .sort((a, b) => b.flows.length - a.flows.length)[0]!;
      await page
        .locator(`[data-testid='arch-layer'][data-layer-id="${parent.id}"]`)
        .getByTestId("arch-dive-btn")
        .click();
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", parent.id);
      await expect(layerCards(page, parent.id).first()).toBeVisible();
      await settle(page, 700);
      await expectLevelStarts(page, parent.id, t("architecture.entry.startsHere"), `${size} inside ${parent.id}`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `61-entry-dived-${name}-${language}-${viewport.width}.png`) });
      if (await expectWayInStaysWithSelection(page, `${size} inside ${parent.id}`)) selectionChecked += 1;
      await expectJourneyNumbered(page, server.url, parent.id, `${size} journey in ${parent.id}`);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `62-entry-journey-${name}-${language}-${viewport.width}.png`) });
      await context.close();
    }
  }
  expect(selectionChecked, `${name}: a way in stays with a selected layer on some level`).toBeGreaterThan(0);
}

test("MoleCode itself: each level starts from a way in at its leading edge, and a journey numbers its path (EN, HE, 1520 and 820)", async ({
  browser
}) => {
  test.setTimeout(300_000);
  const server = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: REPO_ROOT } });
  try {
    await checkMap(server, "self", browser);
  } finally {
    await server.close();
  }
});

test("A large repository: the busy top level still reads from where it starts, with no arrow through a card (EN, HE, 1520 and 820)", async ({
  browser
}) => {
  test.setTimeout(600_000);
  const repo = execFileSync(process.execPath, [path.join(REPO_ROOT, "scripts", "gen-large-repo.mjs")], {
    encoding: "utf8"
  }).trim();
  const server = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repo } });
  try {
    await checkMap(server, "large", browser);
  } finally {
    await server.close();
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 3 });
  }
});
