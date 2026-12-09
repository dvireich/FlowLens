import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Performance budget harness (CI gate).
 *
 * Runs on two maps (see PERF_TARGETS): a 210-flow synthetic repo that exercises the layout
 * worker and culling, and MoleCode on its own source, a small map that lays out synchronously.
 *
 * Budget:
 *  - frame time p95 <= 16.7ms during pan, zoom, hover, dive-in/out, Ctrl+wheel auto-dive, call
 *    hover, navigator jumps and fit-to-view;
 *  - no main-thread long task (> 50ms) while interacting;
 *  - first meaningful map (first visible map node) < 1000ms on a warm cache.
 *
 * Tolerance: rAF deltas in headless Chromium jitter by a few tenths of a ms even with zero
 * work, and shared CI runners add scheduler noise. The p95 frame budget therefore gets
 * PERF_FRAME_TOLERANCE_MS on top (default 0.5ms locally, 1.5ms when CI is set). A single
 * dropped frame is ~33ms, so the gate still fails when more than 5% of frames are dropped.
 * The whole interaction sequence runs PERF_RUNS times (default 2) and the best run is judged.
 * The targets run one after another (`npm run test:perf` passes --workers=1): two side by side
 * would share one CPU and compositor and measure each other, not the map.
 * An ungated "idle" phase (no input) is reported first to separate always-on work, such as
 * infinite CSS animations, from the cost of the interactions themselves.
 *
 * When the gate fails the sequence is replayed once more with a Chrome performance trace
 * (open in DevTools > Performance) and a Playwright trace, both attached as artifacts. The
 * measured runs never have tracing on, so tracing overhead does not skew the numbers.
 *
 * Env:
 *  PERF_RUNS, PERF_FRAME_TOLERANCE_MS, PERF_TRACE=always (attach traces even on pass),
 *  PERF_ONLY=dive-in-out,layer-toggle (measure only these phases; for local profiling, never in CI),
 *  PERF_TARGETS=molecode-self (measure only these targets), PERF_REPO_DIR (reuse a generated repo
 *  for the synthetic target), PERF_SERVER_URL (measure an already running server).
 */

const FRAME_BUDGET_MS = 16.7;
const LONG_TASK_BUDGET_MS = 50;
const FIRST_MAP_BUDGET_MS = 1000;
const FRAME_TOLERANCE_MS = Number(
  process.env.PERF_FRAME_TOLERANCE_MS ?? (process.env.CI ? 1.5 : 0.5)
);
const RUNS = Math.max(1, Number(process.env.PERF_RUNS ?? 2));
const TRACE_ALWAYS = process.env.PERF_TRACE === "always";
const ONLY_PHASES = process.env.PERF_ONLY
  ? new Set(process.env.PERF_ONLY.split(",").map((p) => p.trim()).filter(Boolean))
  : null;

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLI_PATH = path.join(REPO_ROOT, "dist", "cli.mjs");
const GENERATOR_PATH = path.join(REPO_ROOT, "scripts", "gen-large-repo.mjs");
const BASE_BRANCH = "main";
const FEATURE_BRANCH = "feature/perf-diff";

const SELECTORS = {
  map: ['[data-testid="world-map"]'],
  node: ['[data-testid="arch-layer"][data-open="false"]', '[data-testid="map-node"]'],
  diveTarget: [
    '[data-testid="arch-layer"][data-open="false"]',
    '[data-testid="map-node"][data-flow-region-id]',
    '[data-testid="map-node"]',
    ".fl-scenario-card .fl-scenario-title"
  ]
};
const MAP_NODE_QUERY = SELECTORS.node.join(", ");

interface FrameSample {
  phase: string;
  delta: number;
  /** When the frame ended (performance.now()), to place drops against the input that caused them. */
  at: number;
}

interface LongTaskSample {
  phase: string | null;
  start: number;
  duration: number;
}

interface PerfState {
  phase: string | null;
  frames: FrameSample[];
  /** When each input of a phase that reports them was given (performance.now()). */
  inputs: Array<{ phase: string; at: number }>;
  longTasks: LongTaskSample[];
  firstMapAt: number | null;
}

interface PhaseStats {
  phase: string;
  informational: boolean;
  skipped?: string;
  frames: number;
  p50: number;
  p95: number;
  max: number;
  droppedFrames: number;
  longTasks: number;
  longestTaskMs: number;
  withinBudget: boolean;
}

interface RunResult {
  run: number;
  firstMapMs: number;
  phases: PhaseStats[];
  interactionLongTasks: LongTaskSample[];
  loadLongTasks: LongTaskSample[];
  passed: boolean;
  violationScore: number;
}

interface ServerHandle {
  url: string;
  stop: () => Promise<void>;
  logs: string[];
}

/**
 * Maps the budget is enforced on. The large synthetic repo stresses the layout worker and
 * culling (210 flows); MoleCode on its own source is a real, small map that lays out
 * synchronously on the main thread, which is the path most repositories take.
 */
interface PerfTarget {
  name: string;
  /** Returns the repo to analyse and the CLI target arguments; cleans up in `dispose`. */
  prepare: () => { repo: string; cliArgs: string[]; dispose: () => void };
}

const PERF_TARGETS: PerfTarget[] = [
  {
    name: "large-synthetic-repo",
    prepare: () => {
      const repo =
        process.env.PERF_REPO_DIR ?? execFileSync(process.execPath, [GENERATOR_PATH], { encoding: "utf8" }).trim();
      const owned = !process.env.PERF_REPO_DIR;
      return {
        repo,
        cliArgs: [repo, "--branch", FEATURE_BRANCH, "--base", BASE_BRANCH],
        dispose: () => {
          if (owned) fs.rmSync(repo, { recursive: true, force: true, maxRetries: 3 });
        }
      };
    }
  },
  {
    name: "molecode-self",
    prepare: () => ({ repo: REPO_ROOT, cliArgs: [REPO_ROOT], dispose: () => {} })
  }
];
const ONLY_TARGETS = process.env.PERF_TARGETS
  ? new Set(process.env.PERF_TARGETS.split(",").map((t) => t.trim()))
  : null;

function installPerfRecorder(mapNodeQuery: string): void {
  const state: PerfState = { phase: null, frames: [], inputs: [], longTasks: [], firstMapAt: null };
  (window as unknown as { __perf: PerfState }).__perf = state;

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        state.longTasks.push({ phase: state.phase, start: entry.startTime, duration: entry.duration });
      }
    }).observe({ type: "longtask", buffered: true });
  } catch {
    // longtask entries are Chromium-only; the harness runs on Chromium.
  }

  const isVisibleMapNode = (): boolean => {
    for (const el of Array.from(document.querySelectorAll(mapNodeQuery))) {
      const rect = el.getBoundingClientRect();
      if (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > 0 &&
        rect.right > 0 &&
        rect.top < innerHeight &&
        rect.left < innerWidth &&
        getComputedStyle(el).visibility !== "hidden"
      ) {
        return true;
      }
    }
    return false;
  };

  let last = 0;
  const tick = (now: number): void => {
    if (state.firstMapAt === null && isVisibleMapNode()) {
      state.firstMapAt = now;
    }
    if (state.phase !== null && last > 0) {
      state.frames.push({ phase: state.phase, delta: now - last, at: now });
    }
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

async function firstPresent(page: Page, candidates: string[]): Promise<string> {
  for (const selector of candidates) {
    if ((await page.locator(selector).count()) > 0) return selector;
  }
  return candidates[candidates.length - 1];
}

async function setPhase(page: Page, phase: string | null): Promise<void> {
  await page.evaluate(
    ({ p, prefix }) => {
      (window as unknown as { __perf: PerfState }).__perf.phase = p;
      // Marks delimit the measured windows inside the Chrome trace.
      performance.mark(`${prefix}${p ?? "end"}`);
    },
    { p: phase, prefix: PHASE_MARK_PREFIX }
  );
}

async function startServer(targetRepo: string, cliArgs: string[], home: string): Promise<ServerHandle> {
  if (process.env.PERF_SERVER_URL) {
    return { url: process.env.PERF_SERVER_URL, stop: async () => {}, logs: [] };
  }
  if (!fs.existsSync(CLI_PATH)) {
    throw new Error(`Missing ${CLI_PATH}. Run "npm run build" first.`);
  }
  const logs: string[] = [];
  const child: ChildProcess = spawn(
    process.execPath,
    [CLI_PATH, ...cliArgs, "--port", "0", "--no-open"],
    {
      cwd: targetRepo,
      env: {
        ...process.env,
        MOLECODE_HOME: home,
        MOLECODE_SETTINGS_PATH: path.join(home, "settings.json"),
        MOLECODE_NO_OPEN: "1",
        MOLECODE_DISABLE_BG_AI: "1",
        MOLECODE_DISABLE_CLI_AGENT: "1"
      },
      stdio: ["ignore", "pipe", "pipe"]
    }
  );
  const url = await new Promise<string>((resolve, reject) => {
    const onData = (chunk: Buffer): void => {
      const text = chunk.toString();
      logs.push(text);
      const match = /running at (http:\/\/\S+)/.exec(logs.join(""));
      if (match) resolve(match[1]);
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", (chunk: Buffer) => logs.push(chunk.toString()));
    child.on("exit", (code) => reject(new Error(`MoleCode server exited (${code}):\n${logs.join("")}`)));
  });
  return {
    url: url.endsWith("/") ? url : `${url}/`,
    logs,
    stop: async () => {
      if (child.exitCode !== null) return;
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
    }
  };
}

async function loadMap(page: Page, url: string): Promise<number> {
  await page.goto(url, { waitUntil: "commit" });
  const handle = await page.waitForFunction(
    () => (window as unknown as { __perf: PerfState }).__perf?.firstMapAt ?? null,
    undefined,
    { timeout: 60_000, polling: 50 }
  );
  const firstMapAt = (await handle.jsonValue()) as number;
  await waitForMainThreadQuiet(page);
  return firstMapAt;
}

/** Waits until the initial render and any follow-up snapshot (SSE) stop producing long tasks. */
async function waitForMainThreadQuiet(page: Page, quietMs = 1500, timeoutMs = 30_000): Promise<void> {
  await page
    .waitForFunction(
      ({ quietMs }) => {
        const perf = (window as unknown as { __perf: PerfState }).__perf;
        const lastEnd = Math.max(0, ...perf.longTasks.map((t) => t.start + t.duration));
        return performance.now() - lastEnd > quietMs && performance.now() > 1000;
      },
      { quietMs },
      { timeout: timeoutMs, polling: 100 }
    )
    .catch(() => console.warn(`Main thread never went quiet for ${quietMs}ms within ${timeoutMs}ms; measuring anyway.`));
}

async function mapBox(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  const selector = await firstPresent(page, SELECTORS.map);
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`Map container ${selector} has no bounding box`);
  return box;
}

async function emptyPanePoint(page: Page): Promise<{ x: number; y: number }> {
  const box = await mapBox(page);
  const point = await page.evaluate(
    ({ box, nodeQuery }) => {
      for (let fy = 0.5; fy < 0.95; fy += 0.07) {
        for (let fx = 0.5; fx < 0.95; fx += 0.07) {
          for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            const x = box.x + box.width * (0.5 + sx * (fx - 0.5));
            const y = box.y + box.height * (0.5 + sy * (fy - 0.5));
            const el = document.elementFromPoint(x, y);
            if (el && !el.closest(nodeQuery) && !el.closest("button, a, input, [role='button']")) {
              return { x, y };
            }
          }
        }
      }
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    },
    { box, nodeQuery: MAP_NODE_QUERY }
  );
  return point;
}

/** Centers of matching elements that are on screen, inside the map and not covered by chrome. */
async function visibleCenters(page: Page, selector: string, limit: number): Promise<Array<{ x: number; y: number }>> {
  const box = await mapBox(page);
  return page.evaluate(
    ({ selector, limit, box }) => {
      const out: Array<{ x: number; y: number }> = [];
      for (const el of Array.from(document.querySelectorAll(selector))) {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const insideMap = x > box.x + 8 && y > box.y + 8 && x < box.x + box.width - 8 && y < box.y + box.height - 8;
        if (r.width < 4 || r.height < 4 || !insideMap) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit && (hit === el || el.contains(hit))) out.push({ x, y });
        if (out.length >= limit) break;
      }
      return out;
    },
    { selector, limit, box }
  );
}

async function trackpadWheel(page: Page, steps: number, dx: number, dy: number, intervalMs = 8): Promise<void> {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(dx, dy);
    await page.waitForTimeout(intervalMs);
  }
}

/**
 * Runs `body` inside a measured window. Everything an interaction needs to locate on the page
 * (targets, empty pane points, buttons) is resolved outside these windows so the harness's own
 * DOM queries never show up as app frames or long tasks.
 */
type Measure = (body: () => Promise<void>) => Promise<void>;
type Interaction = {
  phase: string;
  /** Informational phases are reported but never fail the gate. */
  informational?: boolean;
  run: (page: Page, measure: Measure) => Promise<string | void>;
};

type Point = { x: number; y: number };

/** Controls that return to the world (system) level, most specific first; Escape is the fallback. */
const BACK_CONTROLS = [
  '[data-testid="strata-slab-0"]',
  '[data-testid="strata-navigator"] [role="navigation"] button',
  '[aria-label="All Flows Overview"]'
];

/** Center of the first visible element matching any selector, using native DOM queries only. */
async function controlCenter(page: Page, selectors: string[]): Promise<Point | null> {
  return page.evaluate((selectors) => {
    for (const selector of selectors) {
      for (const el of Array.from(document.querySelectorAll(selector))) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth) {
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      }
    }
    return null;
  }, selectors);
}

/** On-screen midpoints of the architecture map's calls, read from the SVG geometry. */
async function callMidpoints(page: Page, limit: number): Promise<Point[]> {
  const box = await mapBox(page);
  return page.evaluate(
    ({ limit, box }) => {
      const out: Array<{ x: number; y: number }> = [];
      for (const path of Array.from(document.querySelectorAll<SVGPathElement>('[data-testid="arch-call"] .fl-arch-call-hit'))) {
        const ctm = path.getScreenCTM();
        const length = path.getTotalLength();
        if (!ctm || length < 8) continue;
        const mid = path.getPointAtLength(length / 2).matrixTransform(ctm);
        const inside = mid.x > box.x + 8 && mid.y > box.y + 8 && mid.x < box.x + box.width - 8 && mid.y < box.y + box.height - 8;
        const hit = document.elementFromPoint(mid.x, mid.y);
        if (inside && hit && path.parentElement?.contains(hit)) out.push({ x: mid.x, y: mid.y });
        if (out.length >= limit) break;
      }
      return out;
    },
    { limit, box }
  );
}

/**
 * Waits until the map has finished its last camera motion: while it moves (and briefly after)
 * the map ignores pointer events, so target lookups would miss every card.
 */
async function waitForCameraIdle(page: Page): Promise<void> {
  await page
    .waitForFunction(() => !document.documentElement.classList.contains("fl-map-interacting"), undefined, {
      timeout: 5000,
      polling: 50
    })
    .catch(() => console.warn("Camera never settled within 5s; locating targets anyway."));
}

/** Strata depth shown by the navigator ("0" is the world level). */
async function currentDepth(page: Page): Promise<string> {
  return page.evaluate(
    () => document.querySelector('[data-testid="strata-here-marker"]')?.getAttribute("data-current-depth") ?? "0"
  );
}

async function mapCenter(page: Page, fx = 0.5, fy = 0.5): Promise<Point> {
  const box = await mapBox(page);
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

const INTERACTIONS: Interaction[] = [
  {
    // Baseline with no input: separates always-on work (infinite CSS animations, timers)
    // from the cost of the interactions themselves.
    phase: "idle",
    informational: true,
    run: async (page, measure) => {
      await measure(() => page.waitForTimeout(2000));
    }
  },
  {
    // Trackpad pinch: browsers deliver it as many small ctrlKey wheel events.
    phase: "trackpad-pinch-zoom",
    run: async (page, measure) => {
      const center = await mapCenter(page);
      await page.mouse.move(center.x, center.y);
      await page.keyboard.down("Control");
      try {
        await measure(async () => {
          await trackpadWheel(page, 45, 0, -5);
          await trackpadWheel(page, 45, 0, 5);
        });
      } finally {
        await page.keyboard.up("Control");
      }
    }
  },
  {
    // Mouse wheel notches with Ctrl held (large, sparse deltas).
    phase: "ctrl-wheel-zoom",
    run: async (page, measure) => {
      const center = await mapCenter(page, 0.45, 0.45);
      await page.mouse.move(center.x, center.y);
      await page.keyboard.down("Control");
      try {
        await measure(async () => {
          await trackpadWheel(page, 6, 0, -100, 60);
          await trackpadWheel(page, 6, 0, 100, 60);
        });
      } finally {
        await page.keyboard.up("Control");
      }
    }
  },
  {
    // Two-finger trackpad scroll on both axes, plus Shift+wheel horizontal scrolling.
    phase: "wheel-pan",
    run: async (page, measure) => {
      const center = await mapCenter(page);
      await page.mouse.move(center.x, center.y);
      await measure(async () => {
        await trackpadWheel(page, 30, 0, 6);
        await trackpadWheel(page, 30, 0, -6);
        await trackpadWheel(page, 30, 6, 0);
        await trackpadWheel(page, 30, -6, 0);
      });
      await page.keyboard.down("Shift");
      try {
        await measure(async () => {
          await trackpadWheel(page, 20, 0, 6);
          await trackpadWheel(page, 20, 0, -6);
        });
      } finally {
        await page.keyboard.up("Shift");
      }
    }
  },
  {
    phase: "drag-pan",
    run: async (page, measure) => {
      const start = await emptyPanePoint(page);
      await page.mouse.move(start.x, start.y);
      await measure(async () => {
        await page.mouse.down();
        await page.mouse.move(start.x - 320, start.y - 160, { steps: 60 });
        await page.mouse.move(start.x + 160, start.y + 80, { steps: 60 });
        await page.mouse.move(start.x, start.y, { steps: 30 });
        await page.mouse.up();
      });
    }
  },
  {
    phase: "hover-nodes",
    run: async (page, measure) => {
      const centers = await visibleCenters(page, await firstPresent(page, SELECTORS.node), 40);
      if (centers.length === 0) return "no visible map nodes";
      await measure(async () => {
        for (const c of centers) {
          await page.mouse.move(c.x, c.y, { steps: 5 });
          await page.waitForTimeout(16);
        }
      });
    }
  },
  {
    phase: "dive-in-out",
    run: async (page, measure) => {
      const targetSelector = await firstPresent(page, SELECTORS.diveTarget);
      let dives = 0;
      for (let i = 0; i < 2; i++) {
        const targets = await visibleCenters(page, targetSelector, 3);
        if (targets.length === 0) break;
        const target = targets[Math.min(i * 2, targets.length - 1)];
        await measure(async () => {
          await page.mouse.move(target.x, target.y, { steps: 4 });
          // Double-click dives into a flow on the world map; a single click only selects it.
          await page.mouse.dblclick(target.x, target.y);
          await page.waitForTimeout(1200);
        });
        dives++;
        const depth = await page.evaluate(
          () => document.querySelector('[data-testid="strata-here-marker"]')?.getAttribute("data-current-depth") ?? "n/a"
        );
        console.log(`    dive ${i + 1}: strata depth after double-click = ${depth}`);
        const back = await controlCenter(page, BACK_CONTROLS);
        await measure(async () => {
          if (back) {
            await page.mouse.click(back.x, back.y);
          } else {
            await page.keyboard.press("Escape");
          }
          await page.waitForTimeout(1200);
        });
      }
      return dives === 0 ? "no visible dive target" : undefined;
    }
  },
  {
    // Ctrl+wheel over a flow card zooms in until the map auto-dives into it, then zooms back
    // out until it exits to the world level: the gesture users reach for first.
    phase: "ctrl-wheel-dive",
    run: async (page, measure) => {
      const [target] = await visibleCenters(page, SELECTORS.diveTarget[0], 1);
      if (!target) return "no visible flow card";
      await page.mouse.move(target.x, target.y);
      let divedTo = "0";
      let exitedTo = "0";
      await page.keyboard.down("Control");
      try {
        await measure(async () => {
          for (let i = 0; i < 40 && (await currentDepth(page)) === "0"; i++) {
            await page.mouse.wheel(0, -100);
            await page.waitForTimeout(60);
          }
          divedTo = await currentDepth(page);
          await page.waitForTimeout(800);
          for (let i = 0; i < 40 && (await currentDepth(page)) !== "0"; i++) {
            await page.mouse.wheel(0, 100);
            await page.waitForTimeout(60);
          }
          exitedTo = await currentDepth(page);
        });
      } finally {
        await page.keyboard.up("Control");
      }
      console.log(`    ctrl-wheel dive: depth ${divedTo} after zooming in, ${exitedTo} after zooming out`);
      if (exitedTo !== "0") await page.keyboard.press("Escape");
      if (divedTo === "0") return "Ctrl+wheel never dived";
    }
  },
  {
    // Architecture map: double-click a layer that has sub-layers, then one of those sub-layers,
    // and climb back out one level at a time with Escape.
    phase: "layer-dive",
    run: async (page, measure) => {
      const [outer] = await visibleCenters(page, ".fl-arch-layer-card.is-top:has(.fl-arch-stack)", 1);
      if (!outer) return "no architecture layer with sub-layers";
      const dive = async (target: Point) =>
        measure(async () => {
          await page.mouse.move(target.x, target.y, { steps: 4 });
          await page.mouse.dblclick(target.x, target.y);
          await page.waitForTimeout(1200);
        });
      await dive(outer);
      let depth = Number(await currentDepth(page));
      const [inner] = await visibleCenters(page, ".fl-arch-layer-card.is-nested", 1);
      if (inner) {
        await dive(inner);
        depth = Number(await currentDepth(page));
      }
      console.log(`    layer dive: reached depth ${depth}`);
      for (let level = depth; level > 0; level--) {
        await measure(async () => {
          await page.keyboard.press("Escape");
          await page.waitForTimeout(1000);
        });
      }
      const back = await currentDepth(page);
      if (back !== "0") throw new Error(`layer-dive: Escape left the map at depth ${back}, not 0`);
    }
  },
  {
    // Hovering calls between layers highlights one and dims the rest (re-renders every call).
    phase: "call-hover",
    run: async (page, measure) => {
      const points = await callMidpoints(page, 8);
      if (points.length === 0) return "no visible calls";
      await measure(async () => {
        for (const p of points) {
          await page.mouse.move(p.x, p.y, { steps: 4 });
          await page.waitForTimeout(120);
        }
        await page.mouse.move(points[0]!.x, points[0]!.y - 120, { steps: 4 });
      });
    }
  },
  {
    // The navigator's outline: jump straight into a layer, then back to the system level.
    phase: "navigator-jump",
    run: async (page, measure) => {
      const opener = await controlCenter(page, ['[data-testid="layers-button"]']);
      if (!opener) return "layers-button not exposed";
      await page.mouse.click(opener.x, opener.y);
      await page.waitForTimeout(400);
      let jumps = 0;
      try {
        for (let i = 0; i < 3; i++) {
          const rows = await visibleCenters(page, '[data-testid="layer-path-rows"][data-level-id="root"] [data-testid="layer-path-row"]', 6);
          const row = rows[i * 2] ?? rows[rows.length - 1];
          if (!row) break;
          await measure(async () => {
            await page.mouse.click(row.x, row.y);
            await page.waitForTimeout(1000);
          });
          jumps++;
          const top = await controlCenter(page, ['[data-testid="strata-slab-0"]']);
          if (!top) break;
          await measure(async () => {
            await page.mouse.click(top.x, top.y);
            await page.waitForTimeout(1000);
          });
        }
      } finally {
        const closer = await controlCenter(page, ['[data-testid="layers-button"]']);
        if (closer) await page.mouse.click(closer.x, closer.y);
        await page.waitForTimeout(300);
      }
      if (jumps === 0) return "no layer-path rows";
    }
  },
  {
    // Zoomed and panned away, "Fit to view" flies the camera back to the whole level.
    phase: "fit-to-view",
    run: async (page, measure) => {
      const fit = await controlCenter(page, ['[aria-label="Fit to view"]']);
      if (!fit) return "no Fit to view control";
      const start = await emptyPanePoint(page);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x - 260, start.y - 140, { steps: 10 });
      await page.mouse.up();
      await page.keyboard.down("Control");
      try {
        await trackpadWheel(page, 3, 0, -100, 60);
      } finally {
        await page.keyboard.up("Control");
      }
      await page.waitForTimeout(600);
      if ((await currentDepth(page)) !== "0") await page.keyboard.press("Escape");
      await measure(async () => {
        await page.mouse.click(fit.x, fit.y);
        await page.waitForTimeout(1000);
      });
    }
  },
  {
    phase: "layer-toggle",
    run: async (page, measure) => {
      const layersButton = await controlCenter(page, ['[data-testid="layers-button"]']);
      if (!layersButton) return "layers-button not exposed yet";
      await measure(async () => {
        await page.mouse.click(layersButton.x, layersButton.y);
        await page.waitForTimeout(300);
      });
      const toggles = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-testid^="layer-toggle-"]')).map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        })
      );
      await measure(async () => {
        const noteInput = () =>
          page.evaluate(() => {
            const perf = (window as unknown as { __perf: PerfState }).__perf;
            perf.inputs.push({ phase: "layer-toggle", at: performance.now() });
            performance.mark(`perf-input:${perf.inputs.length}`);
          });
        for (const toggle of toggles) {
          await noteInput();
          await page.mouse.click(toggle.x, toggle.y);
          await page.waitForTimeout(250);
          await noteInput();
          await page.mouse.click(toggle.x, toggle.y);
          await page.waitForTimeout(250);
        }
        await page.mouse.click(layersButton.x, layersButton.y);
      });
      if (toggles.length === 0) return "no layer-toggle-* controls";
    }
  },
  {
    // Right-click a layer: the glass menu opens at the pointer, arrows walk it, Esc closes it.
    phase: "context-menu",
    run: async (page, measure) => {
      const card = await controlCenter(page, ['[data-testid="arch-layer"][data-open="false"]']);
      if (!card) return "no layer card";
      await measure(async () => {
        for (let i = 0; i < 3; i++) {
          await page.mouse.click(card.x, card.y, { button: "right" });
          await page.waitForTimeout(200);
          for (let k = 0; k < 4; k++) {
            await page.keyboard.press("ArrowDown");
            await page.waitForTimeout(40);
          }
          await page.keyboard.press("Escape");
          await page.waitForTimeout(200);
        }
      });
    }
  },
  {
    // Point -> Say -> See: select a layer, describe a change, see the draft drawn on the map,
    // compare Now and Draft with `\`, and pan with it. The draft is discarded afterwards, outside
    // the measured window. Without an AI (as here) the draft keeps the words on the selected layer.
    phase: "design-draft",
    run: async (page, measure) => {
      const card = await controlCenter(page, ['[data-testid="arch-layer"][data-open="false"]']);
      const changeTab = await controlCenter(page, [".fl-composer-mode-btn.is-build"]);
      if (!card || !changeTab) return "no layer card or no Change mode";
      try {
        await page.mouse.click(card.x, card.y);
        await page.waitForTimeout(500);
        await page.mouse.click(changeTab.x, changeTab.y);
        await page.locator('[data-testid="composer-input"]').fill("Cache what this layer reads");
        await measure(async () => {
          await page.locator('[data-testid="composer-submit"]').click();
          await page.locator('[data-testid="draft-bar"]').waitFor({ timeout: 10_000 });
          await page.waitForTimeout(1500);
        });
        const away = await emptyPanePoint(page);
        await page.mouse.click(away.x, away.y);
        await measure(async () => {
          for (let i = 0; i < 4; i++) {
            await page.keyboard.press("\\");
            await page.waitForTimeout(250);
          }
        });
        const start = await emptyPanePoint(page);
        await page.mouse.move(start.x, start.y);
        await measure(async () => {
          await page.mouse.down();
          await page.mouse.move(start.x - 240, start.y - 120, { steps: 40 });
          await page.mouse.move(start.x, start.y, { steps: 40 });
          await page.mouse.up();
        });
      } finally {
        await page.evaluate(async () => {
          await fetch("/api/draft", { method: "DELETE" });
        });
        await page.waitForTimeout(800);
      }
    }
  },
  {
    // Ask: the answer rises from the bottom bar over the map; the map is panned underneath it.
    // Without an AI (as in CI) the answer is written from the map.
    phase: "ask-panel",
    run: async (page, measure) => {
      const input = page.locator('[data-testid="composer-input"]');
      if (!(await input.isVisible())) return "no composer";
      // An earlier phase may have left the composer in Change mode.
      const askTab = page.locator(".fl-composer-mode-switch .fl-composer-mode-btn:not(.is-build)");
      if ((await askTab.count()) > 0) await askTab.click();
      await input.fill("How does this fit together?");
      try {
        await measure(async () => {
          await input.press("Enter");
          await page.locator('[data-testid="composer-answer"]').waitFor({ timeout: 5_000 });
          await page.locator('[data-testid="composer-answer"][data-status="answered"]').waitFor({ timeout: 60_000 });
          await page.waitForTimeout(500);
        });
        const start = await emptyPanePoint(page);
        await page.mouse.move(start.x, start.y);
        await measure(async () => {
          await page.mouse.down();
          await page.mouse.move(start.x - 240, start.y - 80, { steps: 40 });
          await page.mouse.move(start.x, start.y, { steps: 40 });
          await page.mouse.up();
        });
      } finally {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
      }
    }
  },
  {
    // The walkthrough: the mole's bubble docked beside the map while the camera follows a journey
    // step by step, diving into a layer and back out as the journey moves between layers.
    phase: "walkthrough",
    run: async (page, measure) => {
      const entry = await controlCenter(page, ['[data-testid="composer-walkthrough"]']);
      if (!entry) return "no walkthrough on this map";
      await page.mouse.click(entry.x, entry.y);
      const start = page.locator('[data-testid="walkthrough-start"]').first();
      try {
        await start.waitFor({ timeout: 10_000 });
        await start.click();
        const go = page.locator('[data-testid="walkthrough-go"]');
        const firstStep = page.locator('[data-testid="walkthrough-step"]');
        // Without an AI there is no example to give: the walk starts at once.
        await Promise.race([go.waitFor({ timeout: 10_000 }), firstStep.waitFor({ timeout: 10_000 })]);
        if (await go.isVisible()) await go.click();
        await firstStep.waitFor({ timeout: 10_000 });
      } catch {
        await page.keyboard.press("Escape");
        return "no journey to walk";
      }
      await waitForCameraIdle(page);
      try {
        await measure(async () => {
          for (let i = 0; i < 5; i++) {
            await page.keyboard.press("ArrowRight");
            await page.waitForTimeout(900);
          }
          for (let i = 0; i < 2; i++) {
            await page.keyboard.press("ArrowLeft");
            await page.waitForTimeout(900);
          }
        });
      } finally {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(1000);
      }
    }
  }
];

async function runInteractions(page: Page): Promise<{ skipped: Map<string, string> }> {
  const skipped = new Map<string, string>();
  for (const interaction of INTERACTIONS) {
    if (ONLY_PHASES && !ONLY_PHASES.has(interaction.phase)) {
      skipped.set(interaction.phase, "excluded by PERF_ONLY");
      continue;
    }
    await waitForCameraIdle(page);
    const startedAt = Date.now();
    const measure: Measure = async (body) => {
      // Every window starts on a resting map, so it never counts the tail of the step before it
      // (a camera still flying after a panel opened, say) against this one.
      await waitForCameraIdle(page);
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null))))
      );
      await setPhase(page, interaction.phase);
      try {
        await body();
        // Keep recording briefly so trailing work (debounced layout, camera easing) is attributed.
        await page.waitForTimeout(400);
      } finally {
        await setPhase(page, null);
      }
    };
    const reason = await interaction.run(page, measure);
    if (typeof reason === "string") skipped.set(interaction.phase, reason);
    console.log(`  ${interaction.phase}: ${Date.now() - startedAt}ms wall${reason ? ` (skipped: ${reason})` : ""}`);
    await page.waitForTimeout(300);
  }
  return { skipped };
}

function summarize(run: number, firstMapMs: number, state: PerfState, skipped: Map<string, string>): RunResult {
  const budget = FRAME_BUDGET_MS + FRAME_TOLERANCE_MS;
  const phases: PhaseStats[] = INTERACTIONS.map(({ phase, informational }) => {
    const deltas = state.frames.filter((f) => f.phase === phase).map((f) => f.delta).sort((a, b) => a - b);
    const tasks = state.longTasks.filter((t) => t.phase === phase);
    const p95 = percentile(deltas, 0.95);
    return {
      phase,
      informational: informational === true,
      skipped: skipped.get(phase),
      frames: deltas.length,
      p50: round(percentile(deltas, 0.5)),
      p95: round(p95),
      max: round(deltas[deltas.length - 1] ?? 0),
      droppedFrames: deltas.filter((d) => d > FRAME_BUDGET_MS * 1.5).length,
      longTasks: tasks.length,
      longestTaskMs: round(Math.max(0, ...tasks.map((t) => t.duration))),
      withinBudget: informational === true || skipped.has(phase) || (p95 <= budget && tasks.length === 0)
    };
  });
  const gatedPhases = new Set(INTERACTIONS.filter((i) => !i.informational).map((i) => i.phase));
  const interactionLongTasks = state.longTasks.filter(
    (t) => t.phase !== null && gatedPhases.has(t.phase) && t.duration > LONG_TASK_BUDGET_MS
  );
  const loadLongTasks = state.longTasks.filter((t) => t.phase === null);
  const violationScore =
    phases.filter((p) => !p.informational).reduce((sum, p) => sum + Math.max(0, p.p95 - budget), 0) +
    interactionLongTasks.reduce((sum, t) => sum + (t.duration - LONG_TASK_BUDGET_MS), 0) +
    Math.max(0, firstMapMs - FIRST_MAP_BUDGET_MS);
  return {
    run,
    firstMapMs: round(firstMapMs),
    phases,
    interactionLongTasks,
    loadLongTasks,
    passed: phases.every((p) => p.withinBudget) && interactionLongTasks.length === 0 && firstMapMs < FIRST_MAP_BUDGET_MS,
    violationScore
  };
}

async function measureRun(page: Page, url: string, run: number): Promise<RunResult> {
  const firstMapMs = await loadMap(page, url);
  await page.evaluate(() => {
    const perf = (window as unknown as { __perf: PerfState }).__perf;
    perf.frames = [];
    perf.longTasks = perf.longTasks.filter((t) => t.phase === null);
  });
  const { skipped } = await runInteractions(page);
  const state = await page.evaluate(() => (window as unknown as { __perf: PerfState }).__perf);
  logDropsPerInput(run, state);
  return summarize(run, firstMapMs, state, skipped);
}

/** Dropped frames after each input of a phase that notes its inputs: do they gather on the first ones? */
function logDropsPerInput(run: number, state: PerfState): void {
  const phases = new Set(state.inputs.map((i) => i.phase));
  for (const phase of phases) {
    const inputs = state.inputs.filter((i) => i.phase === phase).map((i) => i.at);
    const frames = state.frames.filter((f) => f.phase === phase);
    const drops = inputs.map((at, i) => {
      const until = inputs[i + 1] ?? Number.POSITIVE_INFINITY;
      return frames.filter((f) => f.at > at && f.at <= until && f.delta > FRAME_BUDGET_MS * 1.5).length;
    });
    const before = frames.filter((f) => f.at <= (inputs[0] ?? 0) && f.delta > FRAME_BUDGET_MS * 1.5).length;
    console.log(`  run ${run} ${phase} dropped frames before the first input (its earlier steps, e.g. opening a panel): ${before}; after each input: [${drops.join(", ")}]`);
  }
}

// ---------- Chrome trace analysis: top stacks inside long tasks ----------

interface TraceEvent {
  name: string;
  ph: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  id?: string;
  args?: {
    name?: string;
    data?: {
      startTime?: number;
      cpuProfile?: {
        nodes?: Array<{ id: number; parent?: number; callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number } }>;
        samples?: number[];
      };
      timeDeltas?: number[];
    };
  };
}

interface TaskSummary {
  thresholdMs: number;
  tasks: number;
  totalMs: number;
  byPhase: Record<string, { tasks: number; totalMs: number; longestMs: number }>;
  breakdownMs: Record<string, number>;
  topSelf: Array<{ frame: string; ms: number }>;
  topInclusive: Array<{ frame: string; ms: number }>;
  topStacks: Array<{ ms: number; stack: string[] }>;
}

interface TraceSummary {
  /** Main-thread tasks over 50ms inside measured interaction windows. */
  longTasks: TaskSummary;
  /** Main-thread tasks longer than one frame (16.7ms): what drops frames without being a long task. */
  overFrameTasks: TaskSummary;
}

const PHASE_MARK_PREFIX = "perf-phase:";

const BREAKDOWN_EVENTS = new Set([
  "FunctionCall", "EvaluateScript", "EventDispatch", "TimerFire", "FireAnimationFrame",
  "RunMicrotasks", "Layout", "UpdateLayoutTree", "PrePaint", "Paint", "Layerize", "Commit",
  "HitTest", "ParseHTML", "MinorGC", "MajorGC", "BlinkGC.AtomicPhase"
]);

type CallFrame = { functionName: string; url: string; lineNumber: number; columnNumber: number };

function summarizeChromeTrace(raw: unknown): TraceSummary {
  const events: TraceEvent[] = ((Array.isArray(raw) ? raw : (raw as { traceEvents: TraceEvent[] }).traceEvents) ?? [])
    .slice()
    .sort((a, b) => a.ts - b.ts);
  const mainThreads = new Set(
    events
      .filter((e) => e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain")
      .map((e) => `${e.pid}:${e.tid}`)
  );
  const onMain = (e: TraceEvent): boolean => mainThreads.has(`${e.pid}:${e.tid}`);

  // Measured windows come from performance.mark() calls made by setPhase().
  const windows: Array<{ phase: string; start: number; end: number }> = [];
  let open: { phase: string; start: number } | null = null;
  for (const e of events) {
    if (!e.name.startsWith(PHASE_MARK_PREFIX) || (e.ph !== "R" && e.ph !== "I" && e.ph !== "n")) continue;
    const phase = e.name.slice(PHASE_MARK_PREFIX.length);
    if (open) windows.push({ ...open, end: e.ts });
    open = phase === "end" ? null : { phase, start: e.ts };
  }
  const phaseAt = (ts: number): string | null =>
    windows.length === 0 ? "all" : windows.find((w) => ts >= w.start && ts <= w.end)?.phase ?? null;

  const runTasks = events.filter((e) => e.ph === "X" && e.name === "RunTask" && onMain(e) && phaseAt(e.ts) !== null);
  const timeline = events.filter((e) => e.ph === "X" && BREAKDOWN_EVENTS.has(e.name) && onMain(e));

  // CPU samples of the renderer main threads only (worker threads share the pid).
  const profiles = new Map<string, { tid?: number; pid: number; lastTs: number; nodes: Map<number, { parent?: number; frame: CallFrame }>; samples: Array<{ ts: number; node: number }> }>();
  for (const e of events) {
    if (e.name !== "Profile" && e.name !== "ProfileChunk") continue;
    const key = `${e.pid}:${e.id}`;
    let profile = profiles.get(key);
    if (!profile) {
      profile = { pid: e.pid, lastTs: e.args?.data?.startTime ?? e.ts, nodes: new Map(), samples: [] };
      profiles.set(key, profile);
    }
    if (e.name === "Profile") {
      profile.tid = e.tid;
      profile.lastTs = e.args?.data?.startTime ?? profile.lastTs;
      continue;
    }
    profile.tid ??= e.tid;
    const cpu = e.args?.data?.cpuProfile;
    for (const node of cpu?.nodes ?? []) profile.nodes.set(node.id, { parent: node.parent, frame: node.callFrame });
    const deltas = e.args?.data?.timeDeltas ?? [];
    (cpu?.samples ?? []).forEach((nodeId, i) => {
      profile!.lastTs += deltas[i] ?? 0;
      profile!.samples.push({ ts: profile!.lastTs, node: nodeId });
    });
  }
  const mainProfiles = [...profiles.values()].filter((p) => mainThreads.has(`${p.pid}:${p.tid}`));

  const describe = (f: CallFrame): string => {
    const file = f.url ? f.url.split("/").pop()?.split("?")[0] : "";
    return `${f.functionName || "(anonymous)"}${file ? ` ${file}:${f.lineNumber + 1}:${f.columnNumber + 1}` : ""}`;
  };
  const top = (m: Map<string, number>): Array<{ frame: string; ms: number }> =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([frame, ms]) => ({ frame, ms: round(ms) }));

  const summarizeOver = (thresholdMs: number): TaskSummary => {
    const tasks = runTasks.filter((t) => (t.dur ?? 0) > thresholdMs * 1000);
    const inTask = (pid: number, ts: number): boolean =>
      tasks.some((t) => t.pid === pid && ts >= t.ts && ts <= t.ts + (t.dur ?? 0));

    const byPhase: TaskSummary["byPhase"] = {};
    for (const t of tasks) {
      const phase = phaseAt(t.ts) ?? "?";
      const entry = (byPhase[phase] ??= { tasks: 0, totalMs: 0, longestMs: 0 });
      entry.tasks++;
      entry.totalMs = round(entry.totalMs + (t.dur ?? 0) / 1000);
      entry.longestMs = Math.max(entry.longestMs, round((t.dur ?? 0) / 1000));
    }

    const breakdown: Record<string, number> = {};
    for (const e of timeline) {
      if (inTask(e.pid, e.ts)) breakdown[e.name] = (breakdown[e.name] ?? 0) + (e.dur ?? 0) / 1000;
    }

    const self = new Map<string, number>();
    const inclusive = new Map<string, number>();
    const stacks = new Map<string, { ms: number; stack: string[] }>();
    for (const profile of mainProfiles) {
      profile.samples.forEach((sample, i) => {
        if (!inTask(profile.pid, sample.ts)) return;
        const next = profile.samples[i + 1];
        const ms = Math.min(next ? next.ts - sample.ts : 1000, 10_000) / 1000;
        const chain: string[] = [];
        let current = profile.nodes.get(sample.node);
        let guard = 0;
        while (current && guard++ < 200) {
          if (current.frame.functionName !== "(root)") chain.push(describe(current.frame));
          current = current.parent !== undefined ? profile.nodes.get(current.parent) : undefined;
        }
        if (chain.length === 0) return;
        self.set(chain[0], (self.get(chain[0]) ?? 0) + ms);
        for (const frame of new Set(chain)) inclusive.set(frame, (inclusive.get(frame) ?? 0) + ms);
        const stackTop = chain.slice(0, 8);
        const sig = stackTop.join(" <- ");
        const entry = stacks.get(sig) ?? { ms: 0, stack: stackTop };
        entry.ms += ms;
        stacks.set(sig, entry);
      });
    }
    return {
      thresholdMs,
      tasks: tasks.length,
      totalMs: round(tasks.reduce((sum, t) => sum + (t.dur ?? 0) / 1000, 0)),
      byPhase,
      breakdownMs: Object.fromEntries(Object.entries(breakdown).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, round(v)])),
      topSelf: top(self),
      topInclusive: top(inclusive),
      topStacks: [...stacks.values()].sort((a, b) => b.ms - a.ms).slice(0, 6).map((s) => ({ ms: round(s.ms), stack: s.stack }))
    };
  };

  return { longTasks: summarizeOver(LONG_TASK_BUDGET_MS), overFrameTasks: summarizeOver(FRAME_BUDGET_MS) };
}
/** Writes the artifact into the test output dir (uploaded by CI) and attaches it to the report. */
async function attachFile(testInfo: TestInfo, name: string, body: string, contentType: string): Promise<void> {
  const filePath = testInfo.outputPath(name);
  fs.writeFileSync(filePath, body);
  await testInfo.attach(name, { path: filePath, contentType });
}

async function captureTraces(browser: Browser, page: Page, url: string, testInfo: TestInfo): Promise<TraceSummary | null> {
  const chromeTracePath = testInfo.outputPath("chrome-perf-trace.json");
  const playwrightTracePath = testInfo.outputPath("playwright-trace.zip");
  await page.context().tracing.start({ screenshots: true, snapshots: false });
  await browser.startTracing(page, {
    path: chromeTracePath,
    screenshots: false,
    categories: [
      "devtools.timeline",
      "disabled-by-default-devtools.timeline",
      "disabled-by-default-devtools.timeline.frame",
      "toplevel",
      "v8.execute",
      "disabled-by-default-v8.cpu_profiler",
      "blink.user_timing",
      "latencyInfo",
      "loading"
    ]
  });
  try {
    await loadMap(page, url);
    await runInteractions(page);
  } finally {
    await browser.stopTracing();
    await page.context().tracing.stop({ path: playwrightTracePath });
  }
  await testInfo.attach("chrome-perf-trace", { path: chromeTracePath, contentType: "application/json" });
  await testInfo.attach("playwright-trace", { path: playwrightTracePath, contentType: "application/zip" });
  try {
    const summary = summarizeChromeTrace(JSON.parse(fs.readFileSync(chromeTracePath, "utf8")));
    await attachFile(testInfo, "long-task-stacks.json", JSON.stringify(summary, null, 2), "application/json");
    return summary;
  } catch (err) {
    console.warn(`Could not summarize Chrome trace: ${String(err)}`);
    return null;
  }
}

function formatReport(runs: RunResult[], best: RunResult, coldFirstMapMs: number, stacks: TraceSummary | null): string {
  const budget = FRAME_BUDGET_MS + FRAME_TOLERANCE_MS;
  const lines = [
    `Perf budget: p95 frame <= ${budget}ms (${FRAME_BUDGET_MS} + ${FRAME_TOLERANCE_MS} tolerance), no long task > ${LONG_TASK_BUDGET_MS}ms, first map < ${FIRST_MAP_BUDGET_MS}ms (warm)`,
    `First meaningful map: cold browser cache ${round(coldFirstMapMs)}ms; warm runs ${runs.map((r) => `${r.firstMapMs}ms`).join(", ")}`,
    `Best run: #${best.run} (${best.passed ? "PASS" : "FAIL"})`,
    "",
    "| interaction | frames | p50 | p95 | max | dropped | long tasks | longest | ok |",
    "|---|---|---|---|---|---|---|---|---|"
  ];
  for (const p of best.phases) {
    lines.push(
      p.skipped
        ? `| ${p.phase} | skipped: ${p.skipped} | | | | | | | - |`
        : `| ${p.phase} | ${p.frames} | ${p.p50} | ${p.p95} | ${p.max} | ${p.droppedFrames} | ${p.longTasks} | ${p.longestTaskMs} | ${p.informational ? "info" : p.withinBudget ? "yes" : "NO"} |`
    );
  }
  lines.push("", `Load-time long tasks (not gated): ${best.loadLongTasks.map((t) => `${round(t.duration)}ms`).join(", ") || "none"}`);
  if (stacks) {
    lines.push("", "Trace of a replayed sequence (tracing on, so absolute times are inflated):");
    for (const summary of [stacks.longTasks, stacks.overFrameTasks]) {
      lines.push(
        "",
        `Main-thread tasks > ${summary.thresholdMs}ms during interactions: ${summary.tasks} (${summary.totalMs}ms)`,
        `  by phase: ${JSON.stringify(summary.byPhase)}`,
        `  breakdown (inclusive ms): ${JSON.stringify(summary.breakdownMs)}`,
        "  top self-time frames:"
      );
      for (const f of summary.topSelf.slice(0, 8)) lines.push(`    ${f.ms}ms  ${f.frame}`);
      lines.push("  top stacks:");
      for (const s of summary.topStacks.slice(0, 4)) lines.push(`    ${s.ms}ms  ${s.stack.join(" <- ")}`);
    }
  }
  return lines.join("\n");
}

// Not serial: a budget failure on one map must not skip measuring the next one.
for (const target of PERF_TARGETS) {
  test(`map interactions stay within the frame, long-task and first-map budgets: ${target.name}`, async ({ browser }, testInfo) => {
    if (ONLY_TARGETS && !ONLY_TARGETS.has(target.name)) test.skip(true, "excluded by PERF_TARGETS");
    if (process.env.PERF_SERVER_URL && target !== PERF_TARGETS[0]) test.skip(true, "PERF_SERVER_URL measures one server");
    // A janky UI makes every input event wait for the renderer, so a failing run is slow.
    test.setTimeout(30 * 60_000);
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-perf-home-"));
    const prepared = process.env.PERF_SERVER_URL ? null : target.prepare();
    const server = await startServer(prepared?.repo ?? REPO_ROOT, prepared?.cliArgs ?? [], home);
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await page.addInitScript(installPerfRecorder, MAP_NODE_QUERY);
      const url = server.url;

      // Warm-up navigation fills the browser cache; the server already holds the analysed snapshot.
      const coldFirstMapMs = await loadMap(page, url);

      const runs: RunResult[] = [];
      for (let run = 1; run <= RUNS; run++) {
        runs.push(await measureRun(page, url, run));
      }
      const best = runs.find((r) => r.passed) ?? [...runs].sort((a, b) => a.violationScore - b.violationScore)[0];

      let stacks: TraceSummary | null = null;
      if (!best.passed || TRACE_ALWAYS) {
        stacks = await captureTraces(browser, page, url, testInfo);
      }

      const report = `Target: ${target.name}\n${formatReport(runs, best, coldFirstMapMs, stacks)}`;
      console.log(report);
      await attachFile(testInfo, "perf-report.md", report, "text/markdown");
      await attachFile(
        testInfo,
        "perf-runs.json",
        JSON.stringify({ coldFirstMapMs, frameToleranceMs: FRAME_TOLERANCE_MS, runs, stacks }, null, 2),
        "application/json"
      );
      await context.close();

      const budget = FRAME_BUDGET_MS + FRAME_TOLERANCE_MS;
      for (const phase of best.phases.filter((p) => !p.skipped && !p.informational)) {
        expect.soft(phase.frames, `${phase.phase}: recorded frames`).toBeGreaterThan(10);
        expect.soft(phase.p95, `${phase.phase}: p95 frame time (ms)`).toBeLessThanOrEqual(budget);
        expect.soft(phase.longestTaskMs, `${phase.phase}: longest main-thread task (ms)`).toBeLessThanOrEqual(LONG_TASK_BUDGET_MS);
      }
      expect.soft(best.firstMapMs, "first meaningful map on a warm cache (ms)").toBeLessThan(FIRST_MAP_BUDGET_MS);
    } finally {
      await server.stop();
      prepared?.dispose();
      fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 });
    }
  });
}

// ---------- Opening another repository from the Local tab ----------

/** The click on Open is answered on screen within this (the working line under the bar). */
const SWITCH_FEEDBACK_BUDGET_MS = 100;
/** From the server's answer to the new map on screen. */
const SWITCH_DRAW_BUDGET_MS = 1500;
/** Domains of the generated repository opened by the switch: 8 make ~600 files, like the user's. */
const SWITCH_FIXTURE_DOMAINS = 8;

interface SwitchRun {
  run: number;
  feedbackMs: number;
  serverMs: number;
  drawMs: number;
  longTasks: number[];
  passed: boolean;
}

/** Opens `repo` through the Local tab and measures the switch until its map is drawn. */
async function measureSwitch(page: Page, repo: string, run: number): Promise<SwitchRun> {
  await page.locator(".fl-map-target-chip").click();
  await page.getByTestId("target-tab-local").click();
  await page.getByTestId("local-path-input").fill(repo);
  await waitForMainThreadQuiet(page, 800);
  await page.evaluate(() => {
    const w = window as unknown as { __switch: Record<string, number> };
    w.__switch = {};
    const open = document.querySelector('[data-testid="local-path-open"]');
    open?.addEventListener("pointerdown", () => (w.__switch.clickAt = performance.now()), { capture: true, once: true });
    const seen = (): void => {
      if (w.__switch.clickAt === undefined) return requestAnimationFrame(seen) as unknown as void;
      if (document.querySelector('[data-testid="target-load-line"]')) {
        w.__switch.lineAt = performance.now();
        return;
      }
      requestAnimationFrame(seen);
    };
    requestAnimationFrame(seen);
  });
  await setPhase(page, "target-switch");
  await page.getByTestId("local-path-open").click();
  // Only a switch that worked counts: the server said yes and the new repository is on screen.
  await page.waitForFunction(
    (repoName) => {
      const w = window as unknown as { __switch: Record<string, number> };
      const answered = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).find((e) =>
        e.name.endsWith("/api/target")
      );
      if (answered && w.__switch.answerAt === undefined) w.__switch.answerAt = answered.responseEnd;
      const drawn =
        answered &&
        answered.responseStatus === 200 &&
        // The chip shortens long names; its title carries the whole one.
        document.querySelector(".fl-map-target-chip")?.getAttribute("title")?.includes(repoName) &&
        !document.querySelector('[data-testid="target-load-line"]') &&
        !document.querySelector('[data-testid="map-switch-scrim"]') &&
        document.querySelector('[data-testid="arch-layer"], [data-testid="map-node"]');
      if (drawn && w.__switch.drawnAt === undefined) w.__switch.drawnAt = performance.now();
      return Boolean(drawn);
    },
    path.basename(repo),
    { timeout: 120_000, polling: "raf" }
  );
  await page.waitForTimeout(600);
  await setPhase(page, null);
  type SwitchMarks = { clickAt: number; lineAt?: number; answerAt: number; drawnAt: number };
  const result: SwitchMarks & { longTasks: number[] } = await page.evaluate(() => {
    const w = window as unknown as { __switch: SwitchMarks; __perf: PerfState };
    performance.clearResourceTimings();
    return {
      ...w.__switch,
      longTasks: w.__perf.longTasks.filter((t) => t.phase === "target-switch").map((t) => t.duration)
    };
  });
  const feedbackMs = (result.lineAt ?? Infinity) - result.clickAt;
  const drawMs = result.drawnAt - result.answerAt;
  const longTasks = result.longTasks.filter((d) => d > LONG_TASK_BUDGET_MS).map(round);
  return {
    run,
    feedbackMs: round(feedbackMs),
    serverMs: round(result.answerAt - result.clickAt),
    drawMs: round(drawMs),
    longTasks,
    passed: feedbackMs <= SWITCH_FEEDBACK_BUDGET_MS && drawMs <= SWITCH_DRAW_BUDGET_MS && longTasks.length === 0
  };
}

test("opening a ~600-file repository answers the click at once and never freezes the page: target-switch", async ({ browser }, testInfo) => {
  if (ONLY_TARGETS && !ONLY_TARGETS.has("target-switch")) test.skip(true, "excluded by PERF_TARGETS");
  if (process.env.PERF_SERVER_URL) test.skip(true, "PERF_SERVER_URL measures one server");
  test.setTimeout(15 * 60_000);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-perf-home-"));
  const fixture = execFileSync(process.execPath, [GENERATOR_PATH, "--domains", String(SWITCH_FIXTURE_DOMAINS)], {
    encoding: "utf8"
  }).trim();
  const server = await startServer(REPO_ROOT, [REPO_ROOT], home);
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => window.localStorage.setItem("molecode.coach.dismissed.v1", "1"));
    const page = await context.newPage();
    await page.addInitScript(installPerfRecorder, MAP_NODE_QUERY);
    const runs: SwitchRun[] = [];
    for (let run = 1; run <= RUNS; run++) {
      await loadMap(page, server.url);
      runs.push(await measureSwitch(page, fixture, run));
      // Back to the starting map for the next run, outside any measurement.
      await page.evaluate(async (repo) => {
        await fetch("/api/target", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "working", input: repo })
        });
      }, REPO_ROOT);
    }
    let stacks: TraceSummary | null = null;
    if (runs.some((r) => !r.passed) || TRACE_ALWAYS) {
      // One more switch with tracing on: the stacks inside its long tasks explain a failure.
      const tracePath = testInfo.outputPath("chrome-target-switch-trace.json");
      await loadMap(page, server.url);
      await browser.startTracing(page, {
        path: tracePath,
        categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "toplevel", "v8.execute", "disabled-by-default-v8.cpu_profiler", "blink.user_timing"]
      });
      try {
        await measureSwitch(page, fixture, RUNS + 1);
      } finally {
        await browser.stopTracing();
      }
      await testInfo.attach("chrome-target-switch-trace", { path: tracePath, contentType: "application/json" });
      stacks = summarizeChromeTrace(JSON.parse(fs.readFileSync(tracePath, "utf8")));
      await attachFile(testInfo, "target-switch-long-task-stacks.json", JSON.stringify(stacks, null, 2), "application/json");
    }
    const report = [
      `Target switch to a ${SWITCH_FIXTURE_DOMAINS}-domain (~600 file) repository from the Local tab`,
      `Budget: feedback <= ${SWITCH_FEEDBACK_BUDGET_MS}ms, server answer to map <= ${SWITCH_DRAW_BUDGET_MS}ms, no long task > ${LONG_TASK_BUDGET_MS}ms`,
      "| run | feedback | server | answer to map | long tasks | ok |",
      "|---|---|---|---|---|---|",
      ...runs.map(
        (r) => `| ${r.run} | ${r.feedbackMs} | ${r.serverMs} | ${r.drawMs} | ${r.longTasks.join(", ") || "none"} | ${r.passed ? "yes" : "NO"} |`
      ),
      ...(stacks
        ? [
            "",
            `Traced switch (tracing on): ${stacks.longTasks.tasks} tasks > ${LONG_TASK_BUDGET_MS}ms, breakdown ${JSON.stringify(stacks.longTasks.breakdownMs)}`,
            ...stacks.longTasks.topStacks.slice(0, 4).map((s) => `    ${s.ms}ms  ${s.stack.join(" <- ")}`)
          ]
        : [])
    ].join("\n");
    console.log(report);
    await attachFile(testInfo, "target-switch-report.md", report, "text/markdown");
    await context.close();

    // Every run counts: the first opens the repository cold (nothing cached), the next warm.
    for (const run of runs) {
      const which = run.run === 1 ? "cold" : "warm";
      expect.soft(run.feedbackMs, `${which} run ${run.run}: click on Open to the working line (ms)`).toBeLessThanOrEqual(SWITCH_FEEDBACK_BUDGET_MS);
      expect.soft(run.drawMs, `${which} run ${run.run}: server answer to the new map (ms)`).toBeLessThanOrEqual(SWITCH_DRAW_BUDGET_MS);
      expect.soft(run.longTasks, `${which} run ${run.run}: main-thread tasks over 50ms while switching`).toEqual([]);
    }
  } finally {
    await server.stop();
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 });
    fs.rmSync(fixture, { recursive: true, force: true, maxRetries: 3 });
  }
});
// ---------- The system picture ----------

/** Phases of the system-picture case, each gated like the map's interactions. */
const PICTURE_PHASES = ["picture-first-draw", "picture-resize", "picture-dive"] as const;

/**
 * A map that has a system picture: the shop of several processes, read by a scripted model, so the
 * picture's first draw (its layout library loads on demand), a resize that lays it out again, and a
 * dive into one of its parts and back stay within the frame and long-task budgets.
 */
test("the system picture draws, resizes and dives within the frame and long-task budgets: system-picture", async ({ browser }) => {
  if (ONLY_TARGETS && !ONLY_TARGETS.has("system-picture")) test.skip(true, "excluded by PERF_TARGETS");
  if (process.env.PERF_SERVER_URL) test.skip(true, "PERF_SERVER_URL measures one server");
  test.setTimeout(10 * 60_000);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-perf-picture-home-"));
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-perf-picture-repo-"));
  const saved = { home: process.env.MOLECODE_HOME, settings: process.env.MOLECODE_SETTINGS_PATH, log: process.env.MOLECODE_AI_LOG };
  process.env.MOLECODE_HOME = home;
  process.env.MOLECODE_SETTINGS_PATH = path.join(home, "settings.json");
  process.env.MOLECODE_AI_LOG = "0";
  const { startMoleCodeServer } = await import("../../src/server/http-server.js");
  const { scriptedShopModel, writeShopRepo } = await import("../fixtures/shop-system.js");
  const repo = await writeShopRepo(repoDir);
  const server = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repo }, aiCompleteFn: scriptedShopModel().fn });
  try {
    // The AI map and its picture are drawn (and cached) before anything is measured.
    await expect
      .poll(async () => {
        const res = await fetch(`${server.url}api/snapshot`);
        const snap = (await res.json()) as { architecture?: { source?: string; system?: { links?: unknown[] } } };
        return snap.architecture?.source === "ai" && (snap.architecture.system?.links?.length ?? 0) > 0;
      }, { timeout: 120_000 })
      .toBe(true);
    const runs: Array<Record<string, { p95: number; longest: number; frames: number }>> = [];
    for (let run = 1; run <= RUNS; run++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await page.addInitScript(installPerfRecorder, MAP_NODE_QUERY);
      // The first draw is measured from the moment the map's frame is on screen (after the app
      // itself has loaded) until the picture is drawn and still.
      await page.addInitScript(() => {
        const perf = (window as unknown as { __perf: PerfState }).__perf;
        const watch = new MutationObserver(() => {
          if (!document.querySelector('[data-testid="world-map"]')) return;
          perf.phase = "picture-first-draw";
          (window as unknown as { __pictureFrom: number }).__pictureFrom = performance.now();
          watch.disconnect();
        });
        watch.observe(document, { childList: true, subtree: true });
      });
      await page.goto(server.url, { waitUntil: "commit" });
      await page.locator('[data-testid="arch-system-node"]').first().waitFor({ timeout: 60_000 });
      await waitForCameraIdle(page);
      await page.waitForTimeout(400);
      await setPhase(page, null);
      await waitForMainThreadQuiet(page, 800);

      await setPhase(page, "picture-resize");
      for (const size of [{ width: 1100, height: 800 }, { width: 820, height: 900 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(450);
      }
      await waitForCameraIdle(page);
      await setPhase(page, null);
      await waitForMainThreadQuiet(page, 800);

      await setPhase(page, "picture-dive");
      await page.locator('[data-testid="arch-layer"][data-layer-id="orders"] [data-testid="arch-dive-btn"]').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="world-map"]')?.getAttribute("data-focus-layer") === "orders");
      await waitForCameraIdle(page);
      await page.waitForTimeout(400);
      const back = await controlCenter(page, BACK_CONTROLS);
      if (back) await page.mouse.click(back.x, back.y);
      else await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector('[data-testid="world-map"]')?.getAttribute("data-focus-layer") === "root");
      await waitForCameraIdle(page);
      await page.waitForTimeout(400);
      await setPhase(page, null);

      const state = await page.evaluate(() => (window as unknown as { __perf: PerfState }).__perf);
      // The app's own first render is the task that put the map's frame on screen: it is not the picture's.
      const pictureFrom = await page.evaluate(() => (window as unknown as { __pictureFrom?: number }).__pictureFrom ?? 0);
      state.longTasks = state.longTasks.filter((t) => t.phase !== "picture-first-draw" || t.start >= pictureFrom);
      const result: Record<string, { p95: number; longest: number; frames: number }> = {};
      for (const phase of PICTURE_PHASES) {
        const deltas = state.frames.filter((f) => f.phase === phase).map((f) => f.delta).sort((a, b) => a - b);
        const tasks = state.longTasks.filter((t) => t.phase === phase).map((t) => t.duration);
        result[phase] = { p95: round(percentile(deltas, 0.95)), longest: round(Math.max(0, ...tasks)), frames: deltas.length };
      }
      console.log(`system-picture run ${run}: ${JSON.stringify(result)}`);
      runs.push(result);
      await context.close();
    }
    const budget = FRAME_BUDGET_MS + FRAME_TOLERANCE_MS;
    const passes = (r: (typeof runs)[number]) =>
      PICTURE_PHASES.every((p) => r[p]!.longest <= LONG_TASK_BUDGET_MS && (p === "picture-first-draw" || r[p]!.p95 <= budget));
    const best = runs.find(passes) ?? runs[0]!;
    for (const phase of PICTURE_PHASES) {
      expect.soft(best[phase]!.longest, `${phase}: longest main-thread task (ms)`).toBeLessThanOrEqual(LONG_TASK_BUDGET_MS);
      // The first draw is judged by its longest task: its frames include the camera's first fit.
      if (phase !== "picture-first-draw") {
        expect.soft(best[phase]!.frames, `${phase}: recorded frames`).toBeGreaterThan(10);
        expect.soft(best[phase]!.p95, `${phase}: p95 frame time (ms)`).toBeLessThanOrEqual(budget);
      }
    }
  } finally {
    await server.close();
    if (saved.home === undefined) delete process.env.MOLECODE_HOME;
    else process.env.MOLECODE_HOME = saved.home;
    if (saved.settings === undefined) delete process.env.MOLECODE_SETTINGS_PATH;
    else process.env.MOLECODE_SETTINGS_PATH = saved.settings;
    if (saved.log === undefined) delete process.env.MOLECODE_AI_LOG;
    else process.env.MOLECODE_AI_LOG = saved.log;
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 });
    fs.rmSync(repoDir, { recursive: true, force: true, maxRetries: 3 });
  }
});
