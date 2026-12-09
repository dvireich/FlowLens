// Reads a repository through MoleCode's real engine and writes what the map would show at the top:
// the top-level layers (with their files), the system picture, and the runtime facts it was read
// from (for an independent grounding check). Used by the system-picture evaluation.
//
//   node eval/system-picture/run.mjs eval/system-picture/run-read.mts <repoPath> <out.json> [--lang en|he] [--hide <key.json>]
//
// What makes a read a fair test of "the picture from code alone":
// - `--hide <key.json>` reads a fresh copy of the repository with every file the key's `hiddenDocs`
//   names deleted, and every README, so no authored doc or diagram reaches the evidence;
// - the model is pinned (provider and model below) and runs tool-free from an empty folder, so it
//   cannot open the docs (or anything else) behind the evidence;
// - the cache is fresh (a temporary MOLECODE_HOME), so no earlier read is reused.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { completePrompt } from "../../src/providers/ai-provider.ts";
import { loadSettings } from "../../src/core/settings.ts";
import { MoleCodeEngine } from "../../src/core/engine.ts";
import { collectArchitectureEvidence, filesInLayer } from "../../src/core/architecture-model.ts";
import { collectRuntimeFacts, processesOf } from "../../src/core/runtime-facts.ts";
import type { MoleCodeSnapshot } from "../../src/core/types.ts";

const PROVIDER = "copilot";
const MODEL = process.env.EVAL_MODEL ?? "claude-sonnet-5.5";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const [repoArg, out] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const language = (flag("--lang") ?? "en") as "en" | "he";
const keyPath = flag("--hide");
if (!repoArg || !out) {
  console.error("usage: run-read <repoPath> <out.json> [--lang en|he] [--hide <key.json>]");
  process.exit(2);
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-eval-"));
const git = (cwd: string, ...gitArgs: string[]) => execFileSync("git", gitArgs, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** A copy of the repository at its current commit with the hidden docs (and every README) deleted and committed away. */
function hiddenDocsCopy(source: string, key: { hiddenDocs?: string[] }): { repo: string; removed: number } {
  const repo = path.join(scratch, path.basename(path.resolve(source)));
  git(scratch, "clone", "--quiet", "--no-hardlinks", path.resolve(source), repo);
  git(repo, "checkout", "--quiet", git(path.resolve(source), "rev-parse", "HEAD"));
  const patterns = [...(key.hiddenDocs ?? []), "**/README*", "README*"];
  const files = git(repo, "ls-files", "-z").split("\0").filter(Boolean);
  const hidden = files.filter((f) => patterns.some((p) => path.matchesGlob(f, p)));
  for (const f of hidden) fs.rmSync(path.join(repo, f), { force: true });
  if (hidden.length > 0) {
    git(repo, "add", "-A");
    git(repo, "-c", "user.name=eval", "-c", "user.email=eval@example.invalid", "commit", "--quiet", "-m", "hide docs");
  }
  return { repo, removed: hidden.length };
}

const key = keyPath ? (JSON.parse(fs.readFileSync(keyPath, "utf8")) as { hiddenDocs?: string[] }) : null;
const copy = key ? hiddenDocsCopy(repoArg, key) : null;
const repo = copy?.repo ?? repoArg;
if (copy) console.error(`[eval] read a copy with ${copy.removed} doc files hidden`);

// A fresh cache, the user's own provider settings, no docs read, no background explanations.
const settingsPath = process.env.MOLECODE_SETTINGS_PATH ?? path.join(os.homedir(), ".molecode", "settings.json");
process.env.MOLECODE_SETTINGS_PATH = settingsPath;
process.env.MOLECODE_HOME = path.join(scratch, "home");
process.env.MOLECODE_READ_DESIGN_DOCS = "0";
process.env.MOLECODE_DISABLE_LANGUAGE_PREFETCH = "1";
process.env.MOLECODE_DISABLE_BG_AI = "1";

// Tool-free, from an empty folder, with the pinned provider and model: the evidence is all it sees.
const empty = fs.mkdtempSync(path.join(scratch, "cwd-"));
const pinned = loadSettings();
const settings = { ...pinned, ai: { ...pinned.ai, understandingProvider: PROVIDER, copilotModel: MODEL } } as typeof pinned;
// The model's own answers to the system-picture prompt are kept beside the read, so a claim the
// validator dropped can be traced to what the model said.
const answersPath = `${out}.answers.jsonl`;
fs.rmSync(answersPath, { force: true });
const toolFree = async (prompt: string, options?: Parameters<typeof completePrompt>[1]) => {
  const answer = await completePrompt(prompt.replace(/ ?You may open (?:the )?files in the repository[^.]*\./g, ""), {
    ...options,
    settings,
    toolFree: true,
    cwd: empty
  });
  if (prompt.includes("# Skill: molecode-system-picture")) fs.appendFileSync(answersPath, JSON.stringify({ text: answer.text }) + "\n");
  return answer;
};

const engine = new MoleCodeEngine({
  initialTarget: { cwd: repo },
  watch: false,
  language,
  prefetchLanguages: false,
  aiCompleteFn: toolFree
});
const startedAt = Date.now();
const done = new Promise<MoleCodeSnapshot>((resolve) => {
  engine.on("snapshot", (snap: MoleCodeSnapshot) => {
    const arch = snap.architecture;
    if (!arch) return;
    const state = arch.refinement?.state;
    console.error(`[eval] snapshot: source=${arch.source} refinement=${state ?? "-"}${arch.refinement?.drawingPicture ? " (picture)" : ""} after ${Math.round((Date.now() - startedAt) / 1000)}s`);
    const pictureSettled = !arch.refinement || arch.refinement.state !== "reading";
    if ((arch.source === "ai" && pictureSettled) || (arch.source !== "ai" && (state === "failed" || state === "unavailable"))) resolve(snap);
  });
});
const first = await engine.initialize();
const snap = first.architecture?.source === "ai" && !first.architecture.refinement ? first : await done;
const arch = snap.architecture!;
const facts = await collectRuntimeFacts(repo);
const result = {
  repo: path.basename(path.resolve(repoArg)),
  commit: git(repo, "rev-parse", "HEAD"),
  language,
  model: { provider: PROVIDER, model: MODEL, toolFree: true },
  docsHidden: copy?.removed ?? 0,
  readAt: new Date().toISOString(),
  seconds: Math.round((Date.now() - startedAt) / 1000),
  source: arch.source,
  refinement: arch.refinement?.state,
  layers: arch.layers.map((l) => ({ id: l.id, name: l.name, purpose: l.purpose, zoneId: l.zoneId, files: filesInLayer(l), calls: l.calls.map((c) => ({ to: c.toLayerId, why: c.why })) })),
  system: arch.system ?? null,
  // What the code says about the running system, for the scorer's own grounding check.
  facts: {
    calls: facts.calls.map((c) => ({ file: c.file, servedBy: c.servedBy, via: c.via, service: c.service, host: c.host })),
    hostLinks: facts.hostLinks,
    units: facts.units.map((u) => ({ id: u.id, kind: u.kind, hostName: u.hostName, references: u.references })),
    // For every deploy unit, the processes it runs in (a library runs inside the services that reference it).
    processes: Object.fromEntries(processesOf(facts)),
    unitOfFile: Object.fromEntries(facts.unitOfFile),
    messages: facts.messages.map((m) => ({ file: m.file, role: m.role, topic: m.topic })),
    stores: facts.stores.map((s) => ({ file: s.file, kind: s.kind, name: s.name })),
    endpoints: facts.endpoints.map((e) => ({ file: e.file, method: e.method, path: e.path })),
    workers: facts.workers.map((w) => ({ file: w.file, kind: w.kind })),
    resources: facts.resources.map((r) => ({ id: r.id, name: r.name, kind: r.kind, usedBy: r.usedBy })),
    // The outside systems each file talks to, found from what it imports.
    outsideSystems: Object.fromEntries(collectArchitectureEvidence(snap).modules.filter((m) => m.externalSystems.length > 0).map((m) => [m.path, m.externalSystems]))
  }
};
fs.writeFileSync(out, JSON.stringify(result, null, 2));
console.error(`[eval] wrote ${out}: ${result.layers.length} layers, ${result.system?.links.length ?? 0} arrows, ${result.system?.centralFlow?.steps.length ?? 0} steps`);
engine.dispose();
try {
  fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
} catch {
  // A file still held open (Windows) leaves the temporary copy behind; the result is written.
}
process.exit(0);
