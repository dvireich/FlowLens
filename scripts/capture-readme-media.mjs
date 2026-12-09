#!/usr/bin/env node
/**
 * Captures the README media: the hero GIF (plus an MP4) and the "See it" screenshots.
 *
 *   npm run build
 *   node scripts/capture-readme-media.mjs [--only gif|stills] [--keep-frames] [--no-ai]
 *
 * The demo target is this repository, cloned to a temp folder, with a small feature branch on top
 * ("answers-cite-sources") so the Changes layer has real changes with commit-backed reasons. By
 * default it waits for the AI-refined layer tree and journeys (your configured AI provider, cached
 * under ~/.molecode, so later runs are quick); `--no-ai` films the deterministic map instead. The
 * server runs from the built `dist/cli.mjs`; Playwright drives it at 1600x1000, device scale 2,
 * dark theme. Frames are recorded with the DevTools screencast in slow motion (`--slowmo`) and
 * encoded with the ffmpeg binary from `ffmpeg-static`.
 *
 * The GIF is narrated: an English subtitle on every beat and a glass bubble on a few important
 * moments, in the product's glass style (see `createNarrator` for the beat API). Subtitles say what is being done;
 * the app's own level captions ("Inside ...", "Back to ...") name where a pinch went.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import ffmpegPath from "ffmpeg-static";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "docs", "media");
const VIEWPORT = { width: 1600, height: 1000 };
const DEVICE_SCALE = 2;
const GIF_MAX_BYTES = 8 * 1024 * 1024;
const DEMO_BRANCH = "answers-cite-sources";
const QUESTION = "What breaks if this change ships?";

const args = new Set(process.argv.slice(2));
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : "all";
const keepFrames = args.has("--keep-frames");
const useAi = !args.has("--no-ai");
const optionValue = (name, fallback) =>
  process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback;
/** Device scale of the recorded pass; the stills always use DEVICE_SCALE. */
const videoScale = Number(optionValue("--video-scale", String(DEVICE_SCALE)));
/**
 * The recorded pass runs the page's clock this many times slower and compresses the frame times
 * back, so motion is captured at several times the frame rate the machine can paint.
 */
const slowmo = Number(optionValue("--slowmo", "4"));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Real milliseconds per story millisecond: `slowmo` while recording, 1 otherwise. */
let pace = 1;
const wait = (ms) => sleep(ms * pace);
const log = (message) => process.stdout.write(`[capture] ${message}\n`);

function git(cwd, ...gitArgs) {
  return execFileSync("git", gitArgs, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: "2026-12-01T10:00:00Z",
      GIT_COMMITTER_DATE: "2026-12-01T10:00:00Z"
    }
  }).trim();
}

// ---------------------------------------------------------------------------------------------
// Demo repository: this repo at HEAD as `main`, plus one small, realistic feature branch.
// ---------------------------------------------------------------------------------------------

function prependImport(file, line) {
  const text = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, `${line}\n${text}`);
}

function appendCode(file, code) {
  const text = fs.readFileSync(file, "utf8").replace(/\s*$/, "\n");
  fs.writeFileSync(file, `${text}\n${code.trim()}\n`);
}

function prepareDemoRepo(tempRoot) {
  const repo = path.join(tempRoot, "MoleCode");
  const head = git(ROOT, "rev-parse", "HEAD");
  git(tempRoot, "clone", "--quiet", "--no-checkout", ROOT, repo);
  git(repo, "checkout", "--quiet", "-B", "main", head);
  git(repo, "remote", "set-url", "origin", "https://github.com/dvireich/MoleCode.git");
  git(repo, "config", "user.name", "MoleCode Demo");
  git(repo, "config", "user.email", "demo@molecode.dev");
  git(repo, "checkout", "--quiet", "-b", DEMO_BRANCH);

  const core = path.join(repo, "src", "core");
  fs.writeFileSync(
    path.join(core, "answer-sources.ts"),
    `/** Ties every answer to the files it was grounded in, so a reader can check each claim. */
export interface CitedAnswer {
  answer: string;
  sources: string[];
}

export function citeSources(answer: string, referencedFiles: string[]): CitedAnswer {
  const sources = [...new Set(referencedFiles.map((f) => f.replace(/\\\\/g, "/")))].sort();
  return { answer: answer.trim(), sources };
}

export function formatSources(cited: CitedAnswer): string {
  if (cited.sources.length === 0) return cited.answer;
  return \`\${cited.answer}\\n\\nSources:\\n\${cited.sources.map((s) => \`- \${s}\`).join("\\n")}\`;
}
`
  );
  prependImport(path.join(core, "engine.ts"), `import { citeSources, formatSources } from "./answer-sources.js";`);
  appendCode(
    path.join(core, "engine.ts"),
    `/** The answer to a deep question, ending with the files it was grounded in. */
export function withCitedSources(answer: string, referencedFiles: string[]): string {
  return formatSources(citeSources(answer, referencedFiles));
}`
  );
  git(repo, "add", "-A");
  git(
    repo,
    "commit",
    "--quiet",
    "-m",
    "Cite the files behind every answer",
    "-m",
    "Answers to deep questions now end with the source files they were grounded in, so a reviewer can verify a claim in one click instead of searching for it."
  );

  const server = path.join(repo, "src", "server", "http-server.ts");
  prependImport(server, `import { citeSources } from "../core/answer-sources.js";`);
  appendCode(
    server,
    `/** Shapes an answer for the API: the text plus the files it cites. */
export function toAnswerPayload(answer: string, referencedFiles: string[]): { answer: string; sources: string[] } {
  return citeSources(answer, referencedFiles);
}`
  );
  const ui = path.join(repo, "src", "ui", "components");
  fs.writeFileSync(
    path.join(ui, "AnswerSources.tsx"),
    `/** The files an answer cites, listed under it so the evidence sits next to the claim. */
export function AnswerSources({ sources }: { sources: string[] }) {
  if (sources.length === 0) return null;
  return (
    <ul className="fl-answer-sources">
      {sources.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}
`
  );
  prependImport(path.join(ui, "CommandComposer.tsx"), `import { AnswerSources } from "./AnswerSources";`);
  git(repo, "add", "-A");
  git(
    repo,
    "commit",
    "--quiet",
    "-m",
    "Show an answer's sources under it",
    "-m",
    "The API returns the cited files with each answer and the composer lists them under it, so the evidence sits next to the claim."
  );
  return repo;
}

// ---------------------------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------------------------

/**
 * A copy of the user's MoleCode settings with English prose: the media is in English whatever
 * language the user picked. Provider settings and AI caches stay where they are.
 */
function englishSettings(temp) {
  const source =
    process.env.MOLECODE_SETTINGS_PATH?.trim() || path.join(os.homedir(), ".molecode", "settings.json");
  let settings = {};
  try {
    settings = JSON.parse(fs.readFileSync(source, "utf8"));
  } catch {
    // No saved settings: the defaults plus English.
  }
  settings.preferences = { ...(settings.preferences ?? {}), language: "en" };
  const file = path.join(temp, "settings.json");
  fs.writeFileSync(file, JSON.stringify(settings, null, 2));
  return file;
}

async function startServer(repo, home) {
  const cli = path.join(ROOT, "dist", "cli.mjs");
  if (!fs.existsSync(cli)) throw new Error("dist/cli.mjs is missing: run `npm run build` first.");
  const env = {
    ...process.env,
    MOLECODE_NO_OPEN: "1",
    MOLECODE_AI_LOG: "0",
    MOLECODE_SETTINGS_PATH: englishSettings(path.dirname(home)),
    ...(useAi ? {} : { MOLECODE_HOME: home, MOLECODE_DISABLE_BG_AI: "1", MOLECODE_DISABLE_CLI_AGENT: "1" })
  };
  const child = spawn(
    process.execPath,
    [cli, "--branch", DEMO_BRANCH, "--base", "main", "--port", "0", "--no-open"],
    { cwd: repo, env, stdio: ["ignore", "pipe", "pipe"] }
  );
  let output = "";
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start:\n${output}`)), 180_000);
    const onData = (chunk) => {
      output += chunk.toString();
      const match = output.match(/running at (http:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1].endsWith("/") ? match[1] : `${match[1]}/`);
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited with ${code}:\n${output}`));
    });
  });
  child.removeAllListeners("exit");
  return { url, stop: () => child.kill() };
}

/** Waits for the AI layer tree and the AI journeys, then for the snapshot to stop changing. */
async function waitForAiSnapshot(request, url) {
  const deadline = Date.now() + 25 * 60_000;
  let ready = "";
  let readySince = 0;
  while (Date.now() < deadline) {
    const snap = await request
      .get(`${url}api/snapshot`, { timeout: 60_000 })
      .then((res) => res.json())
      .catch(() => null); // the server can be too busy with AI work to answer; ask again
    if (snap?.architecture?.source === "ai" && snap.mainFlow?.source === "ai_enriched") {
      if (snap.generatedAt !== ready) {
        ready = snap.generatedAt;
        readySince = Date.now();
      } else if (Date.now() - readySince > 20_000) {
        return;
      }
    }
    await sleep(5000);
  }
  throw new Error("the AI snapshot did not settle within 25 minutes (or run with --no-ai)");
}

// ---------------------------------------------------------------------------------------------
// Page helpers
// ---------------------------------------------------------------------------------------------

/** A visible cursor with a click ripple: headless Chromium draws none. */
function installDemoCursor() {
  const style = document.createElement("style");
  style.textContent = `
    #demo-cursor { position: fixed; left: 0; top: 0; width: 26px; height: 26px; z-index: 2147483647;
      pointer-events: none; transform: translate(-100px, -100px); transition: opacity 160ms ease;
      filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)); }
    #demo-cursor.is-hidden { opacity: 0; }
    .demo-ripple { position: fixed; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
      border: 2px solid rgba(167,139,250,.95); background: rgba(167,139,250,.18); pointer-events: none;
      z-index: 2147483646; animation: demo-ripple 520ms cubic-bezier(.22,1,.36,1) forwards; }
    @keyframes demo-ripple { from { transform: scale(.35); opacity: 1; } to { transform: scale(1.35); opacity: 0; } }`;
  const cursor = document.createElement("div");
  cursor.id = "demo-cursor";
  cursor.className = "is-hidden";
  cursor.innerHTML = `<svg viewBox="0 0 26 26" width="26" height="26"><path d="M4 2.5 L4 21 L9 16.4 L12.4 23.6 L15.8 22 L12.5 15 L19.4 15 Z"
    fill="#fff" stroke="#0b1020" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  const mount = () => {
    document.head.appendChild(style);
    document.body.appendChild(cursor);
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
  window.addEventListener(
    "mousemove",
    (e) => {
      cursor.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`;
    },
    true
  );
  window.addEventListener(
    "mousedown",
    (e) => {
      if (cursor.classList.contains("is-hidden")) return;
      const ripple = document.createElement("div");
      ripple.className = "demo-ripple";
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    },
    true
  );
  window.__demoCursor = (show) => cursor.classList.toggle("is-hidden", !show);
}

/**
 * The film's narration, in the product's glass style: a one-line subtitle strip low on the screen
 * and one small bubble with a pointer, anchored to an element. Runs in the page.
 */
function installNarration() {
  const style = document.createElement("style");
  style.textContent = `
    #demo-caption { position: fixed; left: 50%; bottom: 104px; z-index: 2147483640; pointer-events: none;
      max-width: 1300px; padding: 12px 30px; border-radius: 999px; white-space: nowrap;
      font: 650 30px/1.25 Inter, system-ui, sans-serif; color: #f8fafc; letter-spacing: .005em;
      background: linear-gradient(145deg, rgba(24,32,54,.9), rgba(12,17,30,.94));
      border: 1px solid rgba(255,255,255,.18); box-shadow: 0 18px 42px -12px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.22);
      transform: translateX(-50%); opacity: 0; transition: opacity 260ms ease; }
    #demo-caption.is-shown { opacity: 1; }
    #demo-bubble { position: fixed; left: 0; top: 0; z-index: 2147483641; pointer-events: none; max-width: 420px;
      padding: 10px 16px; border-radius: 14px; font: 650 24px/1.3 Inter, system-ui, sans-serif; color: #f8fafc;
      background: linear-gradient(150deg, rgba(67,56,202,.62), rgba(30,27,75,.95) 45%, rgba(15,23,42,.97));
      border: 1px solid rgba(129,140,248,.6); box-shadow: 0 18px 36px -14px rgba(0,0,0,.65), inset 0 1px 0 rgba(255,255,255,.28);
      opacity: 0; transform: scale(.92); transition: opacity 220ms ease, transform 320ms cubic-bezier(.22,1,.36,1); }
    #demo-bubble.is-shown { opacity: 1; transform: scale(1); }
    #demo-bubble::after { content: ""; position: absolute; left: var(--tip-x, 50%); width: 14px; height: 14px; margin-left: -7px;
      background: rgb(26,24,66); border: 1px solid rgba(129,140,248,.6); transform: rotate(45deg); }
    #demo-bubble[data-side="above"]::after { bottom: -8px; border-top: 0; border-left: 0; }
    #demo-bubble[data-side="below"]::after { top: -8px; border-bottom: 0; border-right: 0; }`;
  const caption = document.createElement("div");
  caption.id = "demo-caption";
  const bubble = document.createElement("div");
  bubble.id = "demo-bubble";
  const mount = () => {
    document.head.appendChild(style);
    document.body.append(caption, bubble);
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
  window.__demoCaption = (text) => {
    if (text) caption.textContent = text;
    caption.classList.toggle("is-shown", Boolean(text));
  };
  window.__demoBubble = (selector, text) => {
    bubble.classList.remove("is-shown");
    if (!selector) return true;
    const target = document.querySelector(selector);
    const r = target?.getBoundingClientRect();
    if (!r || r.width === 0) return false;
    bubble.textContent = text;
    bubble.style.left = "0px";
    bubble.style.top = "0px";
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    const side = r.top - h - 16 > 72 ? "above" : "below";
    const left = Math.min(window.innerWidth - w - 16, Math.max(16, r.left + r.width / 2 - w / 2));
    bubble.style.left = `${left}px`;
    bubble.style.top = `${side === "above" ? r.top - h - 14 : r.bottom + 14}px`;
    bubble.style.setProperty("--tip-x", `${Math.min(w - 18, Math.max(18, r.left + r.width / 2 - left))}px`);
    bubble.style.transformOrigin = `${r.left + r.width / 2 - left}px ${side === "above" ? "100%" : "0"}`;
    bubble.dataset.side = side;
    requestAnimationFrame(() => bubble.classList.add("is-shown"));
    return true;
  };
}

/**
 * The beat API every story beat narrates with (a later beat, such as the design draft, reuses it):
 *
 *   await say.caption("Pinch over a layer to dive into its inner parts");  // one line, ~8 words
 *   await say.bubble("[data-testid='toast-action']", "One click builds the PR");  // important moments only
 *   await say.bubble(null);                                                // hide the bubble
 *
 * A new subtitle waits until the previous one has been on screen long enough to read (2s plus
 * 0.1s per word, story time). At most one bubble shows at a time; a new one replaces the last.
 * Without narration (the stills) every call is a no-op.
 */
function createNarrator(page, enabled) {
  let shownAt = 0;
  let readMs = 0;
  const readable = async () => {
    const left = readMs - (Date.now() - shownAt) / pace;
    if (left > 0) await wait(left);
  };
  return {
    async caption(text) {
      if (!enabled) return;
      await readable();
      await page.evaluate((t) => window.__demoCaption(t), text ?? "");
      shownAt = Date.now();
      readMs = text ? 2000 + 100 * text.split(/\s+/).length : 0;
    },
    async bubble(selector, text = "") {
      if (!enabled) return;
      const shown = await page.evaluate(({ s, t }) => window.__demoBubble(s, t), { s: selector, t: text });
      if (!shown) log(`no bubble: ${selector} is not on screen`);
    },
    /** Lets the last subtitle finish being read. */
    readable: () => (enabled ? readable() : Promise.resolve())
  };
}

async function settle(page, minMs = 350) {
  await page.waitForTimeout(minMs * pace);
  await page.waitForFunction(
    () => !document.querySelector("[data-testid='world-map']")?.classList.contains("is-interacting"),
    undefined,
    { timeout: 8000 * pace }
  );
  await page.waitForTimeout(120 * pace);
}

/**
 * Waits until the camera has been still for 320 ms: longer than the ~220 ms the map waits before it
 * re-fits, and without the map's 600 ms post-motion grace.
 */
async function cameraStill(page) {
  await page.evaluate(() => {
    window.__cameraStill = { transform: "", since: performance.now() };
  });
  await page.waitForFunction(
    () => {
      const plane = document.querySelector(".fl-arch-plane");
      const transform = plane instanceof HTMLElement ? plane.style.transform : "";
      const state = window.__cameraStill;
      const now = performance.now();
      if (state.transform !== transform) {
        state.transform = transform;
        state.since = now;
      }
      return now - state.since > 320;
    },
    undefined,
    { timeout: 8000 * pace, polling: "raf" }
  );
}

/** Runs the page's clock `rate` times as fast: rAF, performance.now, Date.now and timers. */
function installTimeWarp(rate) {
  if (rate === 1) return;
  const realNow = performance.now.bind(performance);
  const start = realNow();
  const warp = (t) => start + (t - start) * rate;
  performance.now = () => warp(realNow());
  const realDateNow = Date.now;
  const dateStart = realDateNow();
  Date.now = () => dateStart + (realDateNow() - dateStart) * rate;
  const raf = window.requestAnimationFrame.bind(window);
  // rAF timestamps follow the document timeline, which the DevTools playback rate already slows;
  // hand callbacks the warped clock instead so motion is not slowed twice.
  window.requestAnimationFrame = (cb) => raf(() => cb(performance.now()));
  const realSetTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms = 0, ...rest) => realSetTimeout(fn, ms / rate, ...rest);
  const realSetInterval = window.setInterval.bind(window);
  window.setInterval = (fn, ms = 0, ...rest) => realSetInterval(fn, ms / rate, ...rest);
}

async function openMap(context, url, { rate = 1 } = {}) {
  const page = await context.newPage();
  if (rate !== 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Animation.enable");
    await cdp.send("Animation.setPlaybackRate", { playbackRate: rate });
  }
  await page.goto(url, { waitUntil: "networkidle" });
  await page.locator("[data-testid='world-map'][data-map-kind='architecture']").waitFor();
  await page.locator("[data-testid='arch-layer']").first().waitFor();
  const coach = page.getByTestId("coach-dismiss-btn");
  if (await coach.isVisible().catch(() => false)) await coach.click();
  await page.evaluate(() => document.fonts.ready);
  await settle(page, 900);
  return page;
}

/** The layers and the call the story uses, read from the server's model. */
async function pickStory(page, url) {
  const snap = await (await page.request.get(`${url}api/snapshot`)).json();
  const top = snap.architecture.layers.filter((l) => !l.hiddenByDefault);
  const changed = (l) => l.overlayCounts?.change ?? 0;
  const childrenOf = async (layer) =>
    layer.children.length > 0
      ? layer.children
      : (await (await page.request.get(`${url}api/layer/${encodeURIComponent(layer.id)}`)).json()).children;
  const byChanges = (a, b) => changed(b) - changed(a) || b.childCount - a.childCount;
  // Two levels down where the change is: the best (layer, sub-layer with its own sub-layers) pair.
  const pairs = [];
  for (const layer of top.filter((l) => l.childCount > 1)) {
    for (const s of (await childrenOf(layer)).filter((c) => c.childCount > 1)) {
      pairs.push({ dive: layer, sub: s, score: changed(s) * 10 + changed(layer) * 3 + s.childCount });
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  let dive = pairs[0]?.dive;
  let sub = pairs[0]?.sub ?? null;
  if (!dive) {
    // A tree only one level deep: dive once, into the changed layer.
    dive = [...top].filter((l) => l.childCount > 1).sort(byChanges)[0];
    if (!dive) throw new Error("no top-level layer with sub-layers to dive into");
  }
  const select = [...(await childrenOf(sub ?? dive))].sort(byChanges)[0];
  const ids = new Set(top.map((l) => l.id));
  const system = snap.architecture.system ?? null;
  const touchesDive = (c) => (c.from === dive.id || c.to === dive.id ? 1 : 0);
  if (system) {
    // On the system picture the arrows are the runtime ones, each saying what flows.
    const links = system.links.filter((l) => l.label && (ids.has(l.from) || ids.has(l.to)));
    const link = [...links].sort((a, b) => touchesDive(b) - touchesDive(a))[0];
    if (!link) throw new Error("no arrow on the system picture");
    log(`story: point at ${link.from} -> ${link.to}; follow the central flow; dive ${dive.name}${sub ? ` > ${sub.name}` : ""}; select ${select.name}`);
    return { dive, sub, select, call: null, link, flow: Boolean(system.centralFlow) };
  }
  const calls = top.flatMap((l) =>
    l.calls
      .filter((c) => c.toLayerId !== l.id && ids.has(c.toLayerId) && c.why && c.why.length >= 24 && c.why.length <= 120)
      .map((c) => ({ from: l.id, to: c.toLayerId, why: c.why, weight: c.weight }))
  );
  const call = calls.sort((a, b) => touchesDive(b) - touchesDive(a) || b.weight - a.weight)[0];
  if (!call) throw new Error("no call between top-level layers with a readable why");
  log(`story: hover ${call.from} -> ${call.to}; dive ${dive.name}${sub ? ` > ${sub.name}` : ""}; select ${select.name}`);
  return { dive, sub, select, call, link: null, flow: false };
}

/** Ctrl+wheel in small, evenly timed steps (like a trackpad pinch) until `done` holds. */
async function pinch(page, deltaY, done, stepMs = 24) {
  await page.keyboard.down("Control");
  try {
    const start = Date.now();
    const deadline = start + 15_000 * pace;
    for (let i = 1; !(await done()); i += 1) {
      if (Date.now() > deadline) throw new Error("the zoom gesture never reached its layer");
      await page.mouse.wheel(0, deltaY);
      const due = start + i * stepMs * pace;
      if (due > Date.now()) await sleep(due - Date.now());
    }
  } finally {
    await page.keyboard.up("Control");
  }
}

const focusIs = (page, id) => () =>
  page.evaluate(
    (want) => document.querySelector("[data-testid='world-map']")?.getAttribute("data-focus-layer") === want,
    id
  );

async function callMidpoint(page, from, to) {
  return page.evaluate(
    ({ f, t }) => {
      const pathEl = document.querySelector(
        `[data-testid='arch-call'][data-from="${f}"][data-to="${t}"] .fl-arch-call-hit`
      );
      const p = pathEl.getPointAtLength(pathEl.getTotalLength() / 2);
      const m = pathEl.getScreenCTM();
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    },
    { f: from, t: to }
  );
}

/** A layer's purpose line when it shows one, else the card (the system picture's boxes hold a name only). */
async function layerSpot(page, id) {
  const card = page.locator(`[data-testid='arch-layer'][data-layer-id="${id}"]`);
  const purpose = card.locator(".fl-arch-layer-purpose");
  return (await purpose.isVisible()) ? centerOf(purpose) : centerOf(card);
}

async function centerOf(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`not on screen: ${locator}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function createPointer(page, start) {
  let at = { ...start };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  return {
    async place(point) {
      at = { ...point };
      await page.mouse.move(at.x, at.y);
    },
    async glide(point, ms = 650) {
      // Time-based, so the motion keeps its pace however long each mouse event takes.
      const from = at;
      const start = Date.now();
      const duration = ms * pace;
      for (;;) {
        const t = Math.min(1, (Date.now() - start) / duration);
        const k = ease(t);
        await page.mouse.move(from.x + (point.x - from.x) * k, from.y + (point.y - from.y) * k);
        if (t >= 1) break;
        await sleep(12);
      }
      at = { ...point };
    },
    async click(point, ms, button = "left") {
      await this.glide(point, ms);
      await wait(140);
      await page.mouse.down({ button });
      await wait(70);
      await page.mouse.up({ button });
    }
  };
}

// ---------------------------------------------------------------------------------------------
// The story (shared by the GIF and the stills)
// ---------------------------------------------------------------------------------------------

async function runStory(page, url, { hold, shot, narrate = false }) {
  const say = createNarrator(page, narrate);
  const { dive, sub, select, call, link, flow } = await pickStory(page, url);
  const layer = (id) => page.locator(`[data-testid='arch-layer'][data-layer-id="${id}"]`);
  const cardSpot = (id) => layerSpot(page, id);
  const pointer = createPointer(page, { x: VIEWPORT.width * 0.62, y: VIEWPORT.height * 0.86 });
  await pointer.place({ x: VIEWPORT.width * 0.62, y: VIEWPORT.height * 0.86 });

  // 1. The big picture.
  await shot("molecode-overview");
  await say.caption(link ? "Your repo drawn the way its authors would" : "Your repo as a map: each box is a real layer");
  await hold(800);

  if (link) {
    // 2. Point at an arrow: it says what flows. Then follow the central flow, step by step.
    const label = page
      .locator(`[data-testid='arch-system-link-label'][data-from="${link.from}"][data-to="${link.to}"]`)
      .first();
    await pointer.glide(await centerOf(label), 650);
    await hold(1000);
    if (flow) {
      await say.caption("Follow the main flow, one step at a time");
      await pointer.click(await centerOf(page.getByTestId("arch-central-flow")), 550);
      const card = page.getByTestId("context-card");
      await card.waitFor();
      await cameraStill(page);
      await hold(900);
      await pointer.click(await centerOf(card.getByTestId("context-card-sequence-next")), 450);
      await cameraStill(page);
      await hold(1100);
      await page.keyboard.press("Escape");
      await cameraStill(page);
    }
  } else {
    // 2. Hover a call: why does this layer call that one?
    await pointer.glide(await callMidpoint(page, call.from, call.to), 650);
    await page.getByTestId("arch-call-why").waitFor();
    await hold(1000);
  }

  // 3. Pinch-zoom into a layer: it opens in place and the world around it blurs. Keep going one
  //    layer deeper when the tree has a changed sub-layer with sub-layers of its own.
  await pointer.glide(await cardSpot(dive.id), 550);
  await say.caption("Pinch over a layer to dive into its inner parts");
  await hold(600);
  await pinch(page, -24, focusIs(page, dive.id));
  await cameraStill(page);
  if (sub) {
    await pointer.glide(await cardSpot(sub.id), 450);
    await hold(600);
    await pinch(page, -24, focusIs(page, sub.id));
    await cameraStill(page);
  }
  const here = sub ?? dive;
  await hold(300);

  // 4. A flow that runs through this layer.
  const flowChip = page.locator(`[data-testid='arch-flow-chip'][data-layer-id="${here.id}"]`).first();
  if (await flowChip.isVisible()) {
    await pointer.glide(await centerOf(flowChip), 450);
    await hold(900);
  } else {
    log(`no flow chip drawn in ${here.name}`);
  }

  // 5. Where you are: the stairs.
  await pointer.click(await centerOf(page.getByTestId("layers-button")), 500);
  await page.getByTestId("map-layers-popover").waitFor();
  await cameraStill(page);
  await shot("molecode-where-you-are");
  await hold(500);

  // 6. The Changes glass layer.
  const changesToggle = page.getByTestId("layer-toggle-change");
  if (await changesToggle.isVisible()) {
    await say.caption("The Changes layer shows what this branch touched");
    await pointer.click(await centerOf(changesToggle), 500);
    await cameraStill(page);
    await hold(1100);
  } else {
    log("no Changes toggle on this map: changes show only as card badges");
  }
  await pointer.click(await centerOf(page.getByRole("button", { name: "Close navigation panel" })), 400);
  await cameraStill(page);
  await shot("molecode-glass-changes");

  // 7. Select a layer: the contextual card.
  await pointer.click(await layerSpot(page, select.id), 600);
  await page.getByTestId("context-card").waitFor();
  await cameraStill(page);
  await shot("molecode-context-card");
  await say.bubble(null);
  await hold(1000);

  // 8. Ask about it.
  const card = page.getByTestId("context-card");
  await say.caption("Select a layer and ask anything about it");
  await pointer.click(await centerOf(card.getByRole("button", { name: "Ask about this" })), 550);
  await page.getByTestId("composer-input").waitFor();
  await wait(200);
  await typeAtPace(page, QUESTION, 34);
  await hold(800);

  // 9. Pinch back out to the big picture.
  await pointer.click(await centerOf(card.getByRole("button", { name: "Close card" })), 350);
  await cameraStill(page);
  await pointer.glide(await centerOf(layer(here.id).locator(".fl-arch-layer-name")), 450);
  await say.caption("Pinch out to climb back up");
  await hold(600);
  if (sub) {
    await pinch(page, 24, focusIs(page, dive.id));
    // The map ignores a gesture that carries on past a level change, as a trackpad lift-off would.
    await wait(400);
  }
  await pinch(page, 24, focusIs(page, "root"));
  await cameraStill(page);
  await hold(500);

  // 10. Walk me through it: the mole offers where the app starts, takes the example it suggests,
  //     and walks the run step by step while the camera follows it over the map.
  await pointer.click(await centerOf(page.getByTestId("composer-walkthrough")), 450);
  const start = page.getByTestId("walkthrough-start").first();
  await start.waitFor();
  await cameraStill(page);
  await hold(800);
  await pointer.click(await centerOf(start), 450);
  const input = page.getByTestId("walkthrough-input").first();
  // With an AI the mole asks for an example (Enter takes the one it offers); without one it walks at once.
  await Promise.race([input.waitFor(), page.getByTestId("walkthrough-step").waitFor()]);
  if (await input.isVisible()) {
    await hold(800);
    await page.keyboard.press("Enter");
  }
  await page.getByTestId("walkthrough-step").waitFor({ timeout: 0 });
  for (let i = 0; i < 3; i += 1) {
    await cameraStill(page);
    if (i === 1) await shot("molecode-walkthrough");
    await hold(1400);
    await pointer.click(await centerOf(page.getByTestId("walkthrough-next")), 350);
  }
  await cameraStill(page);
  await hold(900);
}

/**
 * Has the AI write the walkthrough the story films (the first start, with its own example) before
 * filming, so the walk on screen is the AI's and appears at once.
 */
async function prepareWalkthrough(request, url) {
  const post = (route, data) =>
    request.post(`${url}api/walkthrough/${route}`, { data: { language: "en", wait: true, ...data }, timeout: 0 }).then((res) => res.json());
  const { starts } = await post("starts", {});
  const first = starts?.[0];
  if (!first) return;
  const answers = first.questions.map((q) => ({ questionId: q.id, question: q.question, answer: q.example }));
  await post("run", { flowId: first.flowId, answers });
}

/** Discards every design proposal, so each pass starts from the real map. */
async function discardProposals(request, url) {
  const { plans = [] } = await (await request.get(`${url}api/plans`)).json();
  for (const plan of plans) await request.delete(`${url}api/plans/${plan.id}`);
}

/** Switches the explanation language and waits until the map's prose is in it (AI text when used). */
async function switchLanguage(request, url, language) {
  await request.put(`${url}api/settings`, { data: { preferences: { language } } });
  const deadline = Date.now() + 25 * 60_000;
  while (Date.now() < deadline) {
    const snap = await request
      .get(`${url}api/snapshot`, { timeout: 60_000 })
      .then((res) => res.json())
      .catch(() => null);
    if (snap?.language === language) {
      if (useAi) await waitForAiSnapshot(request, url);
      return;
    }
    await sleep(2000);
  }
  throw new Error(`the map did not switch to ${language} within 25 minutes`);
}

/**
 * The Hebrew still: the same map in Hebrew, right to left, dived into the story's layer with a
 * sub-layer's card open, so the mirrored chrome, the card and the translated explanations all show.
 */
async function hebrewStill(page, url) {
  await page.locator("html[dir='rtl']").waitFor();
  const { dive } = await pickStory(page, url);
  const layer = (id) => page.locator(`[data-testid='arch-layer'][data-layer-id="${id}"]`);
  const children =
    dive.children.length > 0
      ? dive.children
      : (await (await page.request.get(`${url}api/layer/${encodeURIComponent(dive.id)}`)).json()).children;
  const select = [...children].sort(
    (a, b) => (b.overlayCounts?.change ?? 0) - (a.overlayCounts?.change ?? 0) || b.childCount - a.childCount
  )[0];
  const pointer = createPointer(page, { x: VIEWPORT.width * 0.5, y: VIEWPORT.height * 0.5 });
  await pointer.glide(await layerSpot(page, dive.id), 1);
  await pinch(page, -24, focusIs(page, dive.id));
  await cameraStill(page);
  const target = layer(select.id);
  await pointer.click(await centerOf(target.locator(".fl-arch-layer-name")), 1);
  const card = page.getByTestId("context-card");
  if (!(await card.waitFor({ timeout: 3000 }).then(() => true, () => false))) {
    await target.click();
  }
  await card.waitFor();
  await cameraStill(page);
}

/** Types at a steady on-screen pace, whatever each key event costs. */
async function typeAtPace(page, text, msPerChar) {
  const start = Date.now();
  for (let i = 0; i < text.length; i += 1) {
    await page.keyboard.type(text[i]);
    const due = start + (i + 1) * msPerChar * pace;
    if (due > Date.now()) await sleep(due - Date.now());
  }
}

// ---------------------------------------------------------------------------------------------
// Recording and encoding
// ---------------------------------------------------------------------------------------------

async function startScreencast(page, framesDir) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  let writes = Promise.resolve();
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = path.join(framesDir, `f${String(frames.length).padStart(5, "0")}.jpg`);
    frames.push({ file, t: metadata.timestamp });
    writes = writes.then(() => fs.promises.writeFile(file, Buffer.from(data, "base64")));
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 95,
    maxWidth: VIEWPORT.width,
    maxHeight: VIEWPORT.height,
    everyNthFrame: 1
  });
  return async () => {
    // Frames trail the page a little: wait for one painted after the story ended.
    const end = Date.now() / 1000;
    const deadline = Date.now() + 1500;
    while ((frames.at(-1)?.t ?? 0) < end - 0.25 && Date.now() < deadline) await sleep(50);
    await cdp.send("Page.stopScreencast");
    await writes;
    return { frames, end: Math.max(end, frames.at(-1).t + 0.05) };
  };
}

function writeConcatList({ frames, end }, listFile, speedup) {
  const lines = [];
  for (let i = 0; i < frames.length; i += 1) {
    const next = i + 1 < frames.length ? frames[i + 1].t : end;
    lines.push(`file '${frames[i].file.replace(/\\/g, "/")}'`, `duration ${Math.max(0.001, (next - frames[i].t) / speedup).toFixed(4)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file.replace(/\\/g, "/")}'`);
  fs.writeFileSync(listFile, lines.join("\n"));
}

function ffmpeg(ffArgs) {
  execFileSync(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", ...ffArgs], { stdio: "inherit" });
}

function durationOf(file) {
  const probe = spawnSync(ffmpegPath, ["-hide_banner", "-i", file], { encoding: "utf8" });
  const m = probe.stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
  if (!m) throw new Error(`could not read the duration of ${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Frames (with their real timing) -> a 60 fps master -> the MP4 and the GIF, faded in and out. */
function encode(listFile, masterFile) {
  ffmpeg([
    "-f", "concat", "-safe", "0", "-i", listFile,
    "-vf", "fps=60,format=yuv444p",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "8",
    masterFile
  ]);
  const seconds = durationOf(masterFile);
  log(`master: ${seconds.toFixed(2)}s`);
  const fades = `fade=t=in:st=0:d=0.45,fade=t=out:st=${(seconds - 0.6).toFixed(2)}:d=0.6`;

  const mp4 = path.join(OUT_DIR, "molecode-demo.mp4");
  ffmpeg([
    "-i", masterFile,
    "-vf", `${fades},scale=1600:-2:flags=lanczos`,
    "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    "-an", mp4
  ]);
  log(`mp4: ${(fs.statSync(mp4).size / 1e6).toFixed(2)} MB`);

  const gif = path.join(OUT_DIR, "molecode-demo.gif");
  for (const { width, fps, colors } of [
    { width: 840, fps: 15, colors: 128 },
    { width: 800, fps: 15, colors: 128 },
    { width: 760, fps: 15, colors: 128 },
    { width: 720, fps: 15, colors: 128 },
    { width: 760, fps: 12, colors: 128 },
    // The narrated story is longer: mostly still frames with a subtitle, so fewer frames and
    // colours cost little in clarity.
    { width: 800, fps: 10, colors: 96 },
    { width: 760, fps: 10, colors: 80 },
    { width: 720, fps: 8, colors: 72 }
  ]) {
    // Dropping near-duplicate frames (the camera's sub-pixel settle) keeps the size for real motion.
    ffmpeg([
      "-i", masterFile,
      "-vf",
      `fps=${fps},${fades},mpdecimate=hi=64*24:lo=64*12:frac=0.5,scale=${width}:-1:flags=lanczos,split[a][b];` +
        `[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
      "-fps_mode", "vfr",
      "-loop", "0",
      gif
    ]);
    const size = fs.statSync(gif).size;
    log(`gif ${width}px @ ${fps}fps, ${colors} colors: ${(size / 1e6).toFixed(2)} MB`);
    if (size <= GIF_MAX_BYTES) return;
  }
  throw new Error("could not fit the GIF under 8 MB");
}

// ---------------------------------------------------------------------------------------------

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-media-"));
  log(`demo repo in ${temp}`);
  const repo = prepareDemoRepo(temp);
  const server = await startServer(repo, path.join(temp, "home"));
  log(`server at ${server.url}`);
  const browser = await chromium.launch();
  try {
    const newContext = async (deviceScaleFactor = DEVICE_SCALE, locale = "en-US") => {
      const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor,
        colorScheme: "dark",
        locale,
        reducedMotion: "no-preference"
      });
      await context.addInitScript(installDemoCursor);
      // The account button falls back to its monogram, so no personal avatar appears in the media.
      await context.route(/avatars\.githubusercontent\.com|github\.com\/[^/]+\.png/, (route) => route.abort());
      return context;
    };
    if (useAi) {
      const context = await newContext();
      log("waiting for the AI layer tree and journeys...");
      await waitForAiSnapshot(context.request, server.url);
      log("having the AI write the walkthrough...");
      await prepareWalkthrough(context.request, server.url);
      await context.close();
    }

    if (only === "all" || only === "stills") {
      const context = await newContext();
      await discardProposals(context.request, server.url);
      const page = await openMap(context, server.url);
      await runStory(page, server.url, {
        hold: async () => {},
        shot: async (name) => {
          await settle(page, 250);
          const file = path.join(OUT_DIR, `${name}.png`);
          await page.screenshot({ path: file });
          log(`still: ${path.relative(ROOT, file)}`);
        }
      });
      await context.close();
    }

    if (only === "all" || only === "gif") {
      const context = await newContext(videoScale);
      await discardProposals(context.request, server.url);
      await context.addInitScript(installTimeWarp, 1 / slowmo);
      await context.addInitScript(installNarration);
      pace = slowmo;
      const page = await openMap(context, server.url, { rate: 1 / slowmo });
      await page.evaluate(() => window.__demoCursor(true));
      const framesDir = path.join(temp, "frames");
      fs.mkdirSync(framesDir, { recursive: true });
      const stop = await startScreencast(page, framesDir);
      await runStory(page, server.url, { hold: wait, shot: async () => {}, narrate: true });
      const recording = await stop();
      pace = 1;
      await context.close();
      const listFile = path.join(temp, "frames.txt");
      writeConcatList(recording, listFile, slowmo);
      const seconds = (recording.end - recording.frames[0].t) / slowmo;
      log(`recorded ${recording.frames.length} frames over ${seconds.toFixed(1)}s of story`);
      encode(listFile, path.join(temp, "master.mp4"));
      if (keepFrames) log(`frames kept in ${framesDir}`);
    }

    // Last, because the server stays in Hebrew afterwards.
    if (only === "all" || only === "stills") {
      const hebrew = await newContext(DEVICE_SCALE, "he-IL");
      await discardProposals(hebrew.request, server.url);
      log("switching the map to Hebrew...");
      await switchLanguage(hebrew.request, server.url, "he");
      const page = await openMap(hebrew, server.url);
      await hebrewStill(page, server.url);
      await settle(page, 250);
      const file = path.join(OUT_DIR, "molecode-hebrew-rtl.png");
      await page.screenshot({ path: file });
      log(`still: ${path.relative(ROOT, file)}`);
      await hebrew.close();
    }
  } finally {
    await browser.close();
    server.stop();
    if (!keepFrames) fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    process.stderr.write(`[capture] ${err instanceof Error ? err.stack : String(err)}\n`);
    process.exit(1);
  }
);
