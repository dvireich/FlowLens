import { expect, test, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  startMoleCodeServer,
  type RunningMoleCodeServer
} from "../../src/server/http-server.js";
import { settle, waitForArchMap } from "./archMapHelpers.js";

/**
 * The walkthrough: the mole offers where the app starts, takes an example input and walks the
 * journey step by step while the camera follows it. Run on MoleCode itself (its journeys cross
 * layers with sub-layers, so the walk dives), with the AI stubbed, in both reading directions and
 * at a wide and a narrow window.
 */

const ARTIFACT_DIR = path.join(os.tmpdir(), "molecode-visual-audit");
const VIEWPORTS = [
  { width: 1520, height: 920 },
  { width: 820, height: 900 }
] as const;
const LANGUAGES = ["en", "he"] as const;
type Language = (typeof LANGUAGES)[number];

/** What the stubbed model says, per language; the walk tells each step with the user's example. */
const STUB = {
  en: {
    labels: { ui_action: "Someone opens the map and picks a layer", http_route: "A request arrives over the local API", cli_command: "A command runs in the terminal" } as Record<string, string>,
    question: "What does the person do first?",
    example: "Open the map and pick the first layer",
    narration: (n: number, answer: string) => `Step ${n} takes "${answer}" one move further along the run.`,
    data: (n: number) => `part ${n} done`,
    branch: "If the input is empty, the run stops here.",
    summary: ["It began with the example.", "It passed every step in order.", "The person sees the result."]
  },
  he: {
    labels: { ui_action: "מישהו פותח את המפה ובוחר שכבה", http_route: "בקשה מגיעה דרך הממשק המקומי", cli_command: "פקודה רצה בטרמינל" } as Record<string, string>,
    question: "מה האדם עושה קודם?",
    example: "פותח את המפה ובוחר בשכבה הראשונה",
    narration: (n: number, answer: string) => `צעד ${n} לוקח את "${answer}" עוד צעד קדימה בריצה.`,
    data: (n: number) => `חלק ${n} הושלם`,
    branch: "אם הקלט ריק, הריצה נעצרת כאן.",
    summary: ["הכול התחיל בדוגמה.", "הריצה עברה בכל הצעדים לפי הסדר.", "האדם רואה את התוצאה."]
  }
} as const;

interface StubInput {
  phase?: string;
  language: Language;
  candidates?: Array<{ flowId: string; triggerKind: string }>;
  answers?: Array<{ answer: string }>;
  steps?: Array<{ stepId: string; checks: string[] }>;
}

async function stubModel(prompt: string): Promise<{ text: string; provider: string }> {
  const input = JSON.parse(prompt.trim().split("\n").pop() ?? "{}") as StubInput;
  const words = STUB[input.language] ?? STUB.en;
  // Let the first answer reach the page before the AI's, as a real model would.
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (input.phase === "starts") {
    return {
      provider: "stub",
      text: JSON.stringify({
        starts: (input.candidates ?? [])
          .filter((c) => words.labels[c.triggerKind])
          .map((c) => ({
            flowId: c.flowId,
            label: words.labels[c.triggerKind],
            questions: [{ question: words.question, example: words.example }]
          }))
      })
    };
  }
  if (input.phase === "walk") {
    const answer = input.answers?.[0]?.answer ?? "";
    return {
      provider: "stub",
      text: JSON.stringify({
        steps: (input.steps ?? []).map((s, i) => ({
          stepId: s.stepId,
          narration: words.narration(i + 1, answer),
          dataAdded: [words.data(i + 1)],
          ...(s.checks.length > 0 ? { branch: words.branch } : {})
        })),
        summary: words.summary
      })
    };
  }
  throw new Error("Only the walkthrough is stubbed.");
}

let server: RunningMoleCodeServer | null = null;
const saved = {
  home: process.env.MOLECODE_HOME,
  settings: process.env.MOLECODE_SETTINGS_PATH,
  log: process.env.MOLECODE_AI_LOG
};
const tempDirs: string[] = [];

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-walk-home-"));
  tempDirs.push(home);
  process.env.MOLECODE_HOME = home;
  process.env.MOLECODE_SETTINGS_PATH = path.join(home, "settings.json");
  process.env.MOLECODE_AI_LOG = "0";
  server = await startMoleCodeServer({
    port: 0,
    watch: false,
    prefetchLanguages: false,
    initialTarget: { cwd: process.cwd() },
    aiCompleteFn: stubModel
  });
});

test.afterAll(async () => {
  await server?.close();
  for (const [key, value] of [
    ["MOLECODE_HOME", saved.home],
    ["MOLECODE_SETTINGS_PATH", saved.settings],
    ["MOLECODE_AI_LOG", saved.log]
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

async function useLanguage(language: Language): Promise<void> {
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

function bubble(page: Page): Locator {
  return page.getByTestId("walkthrough");
}

/** Screen rects that must stay clear of the bubble, and the bubble's own rect. */
async function layoutReport(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    const el = document.querySelector<HTMLElement>("[data-testid='walkthrough']");
    if (!el) return ["no walkthrough"];
    const r = el.getBoundingClientRect();
    if (r.left < 0 || r.top < 0 || r.right > window.innerWidth + 0.5 || r.bottom > window.innerHeight + 0.5) {
      bad.push(`bubble outside the window: ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
    }
    const hits = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    for (const sel of ["[data-testid='chrome-topbar']", "[data-testid='chrome-composer-dock'] form", "[data-testid='strata-navigator']"]) {
      const other = document.querySelector(sel);
      if (other && hits(r, other.getBoundingClientRect())) bad.push(`bubble covers ${sel}`);
    }
    const active = document.querySelector("[data-testid='arch-layer'][data-walk-active='true']");
    if (active) {
      const a = active.getBoundingClientRect();
      if (hits(r, a)) bad.push("bubble covers the active layer");
      const tail = el.querySelector("[data-testid='walkthrough-tail']");
      if (!tail) bad.push("no tail towards the active layer");
      else {
        const t = tail.getBoundingClientRect();
        if (el.dataset.dock === "bottom") {
          const x = t.left + t.width / 2;
          if (x < a.left - 1 || x > a.right + 1) bad.push(`tail at x ${Math.round(x)} is not under the active layer ${Math.round(a.left)}..${Math.round(a.right)}`);
        } else {
          const y = t.top + t.height / 2;
          if (y < a.top - 1 || y > a.bottom + 1) bad.push(`tail at ${Math.round(y)} is not level with the active layer ${Math.round(a.top)}..${Math.round(a.bottom)}`);
        }
      }
    }
    // Text never spills out of its box.
    for (const node of Array.from(el.querySelectorAll<HTMLElement>("button, .fl-walk-eyebrow"))) {
      if (node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).textOverflow !== "ellipsis") {
        bad.push(`clipped text: ${node.textContent}`);
      }
    }
    return bad;
  });
}

async function settleWalk(page: Page): Promise<void> {
  await settle(page);
  await page.waitForFunction(() => !document.documentElement.classList.contains("fl-map-interacting"), undefined, {
    timeout: 5000
  });
  // The bubble has finished gliding when it stays put between two frames.
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<boolean>((resolve) => {
              const el = document.querySelector("[data-testid='walkthrough']");
              const before = el?.getBoundingClientRect().top;
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve(!el || (el.getAnimations().every((a) => a.playState !== "running") && el.getBoundingClientRect().top === before)))
              );
            })
        ),
      { timeout: 5000 }
    )
    .toBe(true);
}

for (const language of LANGUAGES) {
  for (const viewport of VIEWPORTS) {
    const tag = `${language}-${viewport.width}x${viewport.height}`;
    test(`walks a journey step by step with an example (${tag})`, async ({ page }) => {
      await useLanguage(language);
      await openMap(page, viewport);
      const words = STUB[language];
      const forward = language === "he" ? "ArrowLeft" : "ArrowRight";
      const backward = language === "he" ? "ArrowRight" : "ArrowLeft";
      const startFocus = await page.getByTestId("world-map").getAttribute("data-focus-layer");

      // Start: the mole offers the real places where the app starts, in plain words.
      await page.getByTestId("composer-walkthrough").click();
      await expect(bubble(page)).toHaveAttribute("data-phase", "starts");
      await expect(page.getByTestId("walkthrough-start").first()).toHaveText(new RegExp(words.labels.ui_action!), { timeout: 15000 });
      const starts = await page.getByTestId("walkthrough-start").count();
      expect(starts).toBeGreaterThanOrEqual(2);
      expect(starts).toBeLessThanOrEqual(4);
      await settleWalk(page);
      expect(await layoutReport(page)).toEqual([]);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `walkthrough-starts-${tag}.png`) });

      // Simulated input: a realistic example is ready; Enter accepts it.
      await page.getByTestId("walkthrough-start").first().click();
      await expect(bubble(page)).toHaveAttribute("data-phase", "inputs");
      const input = page.getByTestId("walkthrough-input").first();
      await expect(input).toHaveValue(words.example);
      await expect(input).toBeFocused();
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `walkthrough-inputs-${tag}.png`) });
      await input.press("Enter");
      await expect(bubble(page)).toHaveAttribute("data-phase", "walk");

      // The narration is told with the example, once the AI has written it.
      await expect(bubble(page)).toHaveAttribute("data-source", "ai", { timeout: 15000 });
      await expect(page.getByTestId("walkthrough-narration")).toContainText(words.example);
      const total = Number(await bubble(page).getAttribute("data-steps"));
      expect(total).toBeGreaterThanOrEqual(3);

      // The walk: camera and bubble follow each step; the keyboard and the buttons both move it.
      let dived = false;
      let sawBranch = false;
      for (let step = 1; step <= total; step += 1) {
        await expect(bubble(page)).toHaveAttribute("data-step", String(step));
        await settleWalk(page);
        const activeId = await bubble(page).getAttribute("data-active-layer");
        if (activeId) {
          await expect(page.locator(`[data-testid='arch-layer'][data-layer-id="${activeId}"]`)).toHaveAttribute(
            "data-walk-active",
            "true"
          );
        }
        if ((await page.getByTestId("world-map").getAttribute("data-focus-layer")) !== "root") dived = true;
        expect(await page.getByTestId("arch-walk-step").count()).toBeGreaterThan(0);
        expect(await layoutReport(page), `step ${step}`).toEqual([]);
        await expect(page.getByTestId("walkthrough-data")).toContainText(words.data(step));
        // Screen readers hear each step, however the walk moved.
        await expect(page.getByTestId("walkthrough-live")).toContainText(words.narration(step, words.example));
        if (await page.getByTestId("walkthrough-branch").isVisible()) {
          await expect(page.getByTestId("walkthrough-branch")).toContainText(words.branch);
          sawBranch = true;
        }
        if (step === 2) {
          await page.screenshot({ path: path.join(ARTIFACT_DIR, `walkthrough-step-${tag}.png`) });
          // Back, then on again.
          await page.keyboard.press(backward);
          await expect(bubble(page)).toHaveAttribute("data-step", "1");
          await page.getByTestId("walkthrough-next").click();
          await expect(bubble(page)).toHaveAttribute("data-step", "2");
          await settleWalk(page);
        }
        if (step % 2 === 0) await page.getByTestId("walkthrough-next").click();
        else await page.keyboard.press(forward);
      }
      expect(dived, "the walk dives into a layer when the journey goes inside").toBe(true);
      expect(sawBranch, "a step whose code decides offers its turn").toBe(true);

      // The end: what happened, in three lines, and another start one click away.
      await expect(bubble(page)).toHaveAttribute("data-phase", "end");
      await expect(page.getByTestId("walkthrough-summary").locator("li")).toHaveCount(3);
      await expect(page.getByTestId("walkthrough-again")).toBeVisible();
      await settleWalk(page);
      expect(await layoutReport(page)).toEqual([]);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `walkthrough-end-${tag}.png`) });

      // Esc leaves the walk and puts the map back where it was.
      await page.keyboard.press("Escape");
      await expect(bubble(page)).toHaveCount(0);
      await expect(page.getByTestId("arch-walk-step")).toHaveCount(0);
      await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", startFocus ?? "root");
      await expect(page.getByTestId("composer-walkthrough")).toBeFocused();
    });
  }
}

test("a journey's card starts the walk at its example, takes a turn, and asks about a step", async ({ page }) => {
  await useLanguage("en");
  await openMap(page, VIEWPORTS[1]);
  const snapshot = (await (await page.request.get(`${server!.url}api/snapshot`)).json()) as {
    architecture: { layers: Array<{ id: string; flows: string[]; childCount: number }> };
  };
  // A top-level layer a journey runs through: open it and pick the journey's chip.
  const layer = snapshot.architecture.layers.find((l) => l.flows.length > 0 && l.childCount > 0)!;
  await page.locator(`[data-testid='arch-layer'][data-layer-id="${layer.id}"] [data-testid='arch-dive-btn']`).click();
  await settle(page);
  const chip = page.getByTestId("arch-flow-chip").first();
  const flowId = await chip.getAttribute("data-flow-id");
  const chipLayerId = await chip.getAttribute("data-layer-id");
  await chip.click();
  await page.getByTestId("context-card-walk").click();
  await expect(bubble(page)).toHaveAttribute("data-phase", "inputs");
  await page.getByTestId("walkthrough-go").click();
  await expect(bubble(page)).toHaveAttribute("data-source", "ai", { timeout: 15000 });

  // Ask about this step: the composer opens scoped to it.
  await page.getByTestId("walkthrough-ask").click();
  await expect(page.getByTestId("composer-scope-chip")).toBeVisible();

  // At a decision the run can take the other way: the walk ends there, says so, and can go back.
  while (!(await page.getByTestId("walkthrough-turn").isVisible())) {
    await expect(bubble(page)).toHaveAttribute("data-phase", "walk");
    await page.getByTestId("walkthrough-next").click();
  }
  const turnedAt = await bubble(page).getAttribute("data-step");
  await page.getByTestId("walkthrough-turn").click();
  await expect(bubble(page)).toHaveAttribute("data-phase", "end");
  await expect(page.getByTestId("walkthrough-summary")).toContainText(STUB.en.branch);
  await page.getByTestId("walkthrough-end-back").click();
  await expect(bubble(page)).toHaveAttribute("data-step", turnedAt!);
  await page.getByTestId("walkthrough-turn").click();
  await page.getByTestId("walkthrough-done").click();
  await expect(bubble(page)).toHaveCount(0);
  await expect(page.getByTestId("world-map")).toHaveAttribute("data-focus-layer", layer.id);
  // Focus goes back to the journey the walk came from, though its card closed when the walk opened.
  await expect(page.locator(":focus")).toHaveAttribute("data-flow-id", flowId!);
  await expect(page.locator(":focus")).toHaveAttribute("data-layer-id", chipLayerId!);
});
