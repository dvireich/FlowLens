import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoleCodeEngine } from "../src/core/engine.js";
import { runCmd } from "../src/core/git-utils.js";
import { loadRecentTargets } from "../src/core/recent-targets.js";
import { TargetResolutionError } from "../src/core/target-errors.js";
import { normalizeLocalPathInput } from "../src/core/target-resolver.js";
import { saveRecentTargets } from "../src/providers/settings-store.js";
import { listDirectory } from "../src/server/directory-browser.js";
import { isStaleServer } from "../src/build-id.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../src/server/http-server.js";
import type { MoleCodeSnapshot, TargetLoadProgress } from "../src/core/types.js";
import { targetLoadLabel } from "../src/ui/useTargetLoad.js";
import { fetchLayerDetail, isNewerSnapshotId, normalizeSnapshot, setDetailScope } from "../src/ui/api.js";
import { targetKey } from "../src/core/target-key.js";
import { keepLoadedStepCode, mergeFlowCode } from "../src/ui/keepLoadedStepCode.js";

process.env.MOLECODE_DISABLE_BG_AI = "1";

const tempDirs: string[] = [];
const servers: RunningMoleCodeServer[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), `molecode-target-${prefix}-`))
  );
  tempDirs.push(dir);
  return dir;
}

function write(dir: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
}

async function createRepo(prefix: string): Promise<string> {
  const dir = createTempDir(prefix);
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "Test Dev"], dir);
  await runCmd("git", ["config", "user.email", "test@example.com"], dir);
  write(dir, "src/orders.ts", "export function placeOrder(id: string) {\n  return id;\n}\n");
  await runCmd("git", ["add", "-A"], dir);
  await runCmd("git", ["commit", "-m", "init"], dir);
  return dir;
}

async function expectTargetError(promise: Promise<unknown>, code: string): Promise<void> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e
  );
  expect(err).toBeInstanceOf(TargetResolutionError);
  expect((err as TargetResolutionError).code).toBe(code);
}

beforeEach(() => {
  saveRecentTargets([]);
});

afterEach(async () => {
  for (const srv of servers.splice(0)) await srv.close();
  for (const d of tempDirs.splice(0)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // Ignore Windows file lock race
    }
  }
});

describe("Switching what the map shows", () => {
  it("keeps the branch on screen when a watcher refresh of the old target finishes after the switch", async () => {
    const repo = await createRepo("race");
    await runCmd("git", ["checkout", "-q", "-b", "feature"], repo);
    write(repo, "src/refunds.ts", "export function refund(id: string) {\n  return id;\n}\n");
    await runCmd("git", ["add", "-A"], repo);
    await runCmd("git", ["commit", "-q", "-m", "refunds"], repo);
    await runCmd("git", ["checkout", "-q", "main"], repo);
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo } });
    await engine.initialize();
    // The working tree reads slowly, so the refresh that started during the switch ends after it.
    const internals = engine as unknown as { readCode: (opts: { kind?: string }) => Promise<unknown> };
    const readCode = internals.readCode.bind(engine);
    internals.readCode = async (opts) => {
      const result = await readCode(opts);
      if (opts.kind !== "branch") await new Promise((r) => setTimeout(r, 400));
      return result;
    };
    const switching = engine.loadTarget({ kind: "branch", branch: "feature", base: "main", input: "" });
    const refreshing = engine.refresh();
    await Promise.all([switching, refreshing]);
    expect((await engine.getSnapshot()).target.kind).toBe("branch");
    engine.dispose();
  }, 30_000);

  it("reads Local in the loaded repository, not the folder the process runs in", async () => {
    const repo = await createRepo("repo");
    // Copilot runs the extension in the chat's scratch folder: not a repository, no code.
    const scratch = createTempDir("scratch");
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: scratch, input: repo }
    });
    const first = await engine.initialize();
    expect(first.target.repoPath).toBe(repo);

    // What the "Local" tab sent before the fix.
    const local = await engine.loadTarget({ kind: "working", input: "." });
    expect(local.target.repoPath).toBe(repo);
    expect(local.target.kind).toBe("working");
    expect(local.nodes.length).toBeGreaterThan(0);
    engine.dispose();
  });

  it("keeps the map on screen when a target fails to open", async () => {
    const repo = await createRepo("keep");
    const emptyFolder = createTempDir("empty");
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo } });
    const before = await engine.initialize();

    await expectTargetError(
      engine.loadTarget({ input: path.join(repo, "does-not-exist") }),
      "path_not_found"
    );
    // A folder with no code would replace a good map with an empty one.
    await expectTargetError(engine.loadTarget({ input: emptyFolder }), "empty_target");
    write(emptyFolder, "notes.md", "not code");
    await expectTargetError(
      engine.loadTarget({ input: path.join(emptyFolder, "notes.md") }),
      "not_a_directory"
    );

    expect(await engine.getSnapshot()).toBe(before);
    // The next refresh still reads the repository, not the failed target.
    const refreshed = await engine.refresh();
    expect(refreshed.target.repoPath).toBe(repo);
    engine.dispose();
  });

  it("opens a plain folder without git and refuses branches in it", async () => {
    const repo = await createRepo("from");
    const folder = createTempDir("plain");
    write(folder, "lib/billing.ts", "export function charge(amount: number) {\n  return amount;\n}\n");
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo } });
    await engine.initialize();

    const snap = await engine.loadTarget({ kind: "working", input: `"${folder}"` });
    expect(snap.target.repoPath).toBe(folder);
    expect(snap.target.isGitRepository).toBe(false);
    expect(snap.target.availableBranches).toEqual([]);
    expect(snap.target.openPullRequests).toEqual([]);
    expect(snap.nodes.length).toBeGreaterThan(0);
    expect(snap.nodes.every((n) => n.diffStatus === "unchanged")).toBe(true);

    await expectTargetError(
      engine.loadTarget({ kind: "branch", branch: "main", input: "main" }),
      "not_git_repository"
    );
    expect((await engine.getSnapshot()).target.repoPath).toBe(folder);
    engine.dispose();
  });

  it("never lets a refresh that started before a switch put the old target back", async () => {
    const repoA = await createRepo("race-a");
    const repoB = await createRepo("race-b");
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repoA } });
    await engine.initialize();
    write(repoA, "src/extra.ts", "export function extra() {\n  return 1;\n}\n");

    const staleRefresh = engine.refresh();
    const switched = await engine.loadTarget({ input: repoB });
    await staleRefresh;
    expect(switched.target.repoPath).toBe(repoB);
    expect((await engine.getSnapshot()).target.repoPath).toBe(repoB);
    engine.dispose();
  });

  it("lists recently opened targets newest first, once each", async () => {
    const repoA = await createRepo("a");
    const repoB = await createRepo("b");
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repoA } });
    await engine.initialize();
    await engine.loadTarget({ input: repoB });
    await engine.loadTarget({ input: repoA });

    const recent = loadRecentTargets();
    expect(recent.map((r) => r.repoPath)).toEqual([repoA, repoB]);
    expect(recent[0]).toMatchObject({ kind: "working", input: repoA, isGitRepository: true });
    engine.dispose();
  });

  it("says how far a switch is, step by step, and that it is over even when it fails", async () => {
    const repoA = await createRepo("steps-a");
    const repoB = await createRepo("steps-b");
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repoA } });
    await engine.initialize();
    const events: TargetLoadProgress[] = [];
    engine.on("load-progress", (p: TargetLoadProgress) => events.push(p));

    await engine.loadTarget({ kind: "working", input: repoB });
    // "comparing" shows only while git is still working out the changes after the files are read.
    const steps = events.map((e) => e.phase).filter((p) => p !== "comparing");
    expect(steps.filter((p, i, all) => p !== all[i - 1])).toEqual([
      "resolving",
      "reading",
      "analysing",
      "finished"
    ]);
    expect(new Set(events.map((e) => e.startedAt)).size).toBe(1);
    const lastRead = events.filter((e) => e.phase === "reading").at(-1)!;
    expect(lastRead).toMatchObject({ repoName: path.basename(repoB), input: repoB });
    expect(lastRead.total).toBeGreaterThan(0);
    expect(lastRead.done).toBe(lastRead.total);

    events.length = 0;
    await expectTargetError(engine.loadTarget({ input: path.join(repoB, "missing") }), "path_not_found");
    expect(events.map((e) => e.phase)).toEqual(["resolving", "finished"]);
    engine.dispose();
  });

  it("lets a switch a later one replaced say nothing more but that it is over", async () => {
    const repoA = await createRepo("super-a");
    const repoB = await createRepo("super-b");
    const repoC = await createRepo("super-c");
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repoA } });
    await engine.initialize();
    const events: TargetLoadProgress[] = [];
    engine.on("load-progress", (p: TargetLoadProgress) => events.push(p));

    const first = engine.loadTarget({ kind: "working", input: repoB }, { requestId: "b" });
    const second = engine.loadTarget({ kind: "working", input: repoC }, { requestId: "c" });
    await Promise.all([first, second]);
    expect((await engine.getSnapshot()).target.repoPath).toBe(repoC);

    const firstC = events.findIndex((e) => e.requestId === "c");
    const lateB = events.slice(firstC + 1).filter((e) => e.requestId === "b" && e.phase !== "finished");
    expect(lateB).toEqual([]);
    const ids = events.filter((e) => e.phase === "resolving").map((e) => e.startedAt);
    expect(ids[1]).toBeGreaterThan(ids[0]!);
    engine.dispose();
  });

  it("knows a target by its place, not by the commit it is at", () => {
    const at = (headRef: string) => ({ repoPath: "/r", kind: "branch", branchName: "feat", baseRef: "main", headRef });
    expect(targetKey(at("abc123"))).toBe(targetKey(at("def456")));
    expect(targetKey({ ...at("x"), branchName: "other" })).not.toBe(targetKey(at("x")));
    expect(targetKey({ repoPath: "/r", kind: "pr", prMetadata: { number: 7 } })).not.toBe(
      targetKey({ repoPath: "/r", kind: "pr", prMetadata: { number: 8 } })
    );
  });

  it("keeps a journey's loaded code where it lives across an update, marked for a fresh load", () => {
    type Step = { id: string; nodeId: string; codeSnippet?: string };
    const snap = (steps: Step[]) => ({ scenarios: [{ id: "flow", steps }] }) as never;
    const before = snap([
      { id: "s1", nodeId: "Orders", codeSnippet: "orders code" },
      { id: "s2", nodeId: "Billing", codeSnippet: "billing code" }
    ]);
    // Read again, a step was added in front: positions (and step ids) moved, the code did not.
    const after = snap([
      { id: "s1", nodeId: "Audit" },
      { id: "s2", nodeId: "Orders" },
      { id: "s3", nodeId: "Billing" }
    ]);
    const { snapshot, carried } = keepLoadedStepCode(before, after);
    const steps = (snapshot as { scenarios: Array<{ steps: Step[] }> }).scenarios[0]!.steps;
    expect(steps.map((s) => s.codeSnippet)).toEqual([undefined, "orders code", "billing code"]);
    expect([...carried]).toEqual(["flow"]);
    // A map that brings its own code keeps it, and nothing is marked.
    const fresh = snap([{ id: "s1", nodeId: "Orders", codeSnippet: "new" }]);
    expect([...keepLoadedStepCode(before, fresh).carried]).toEqual([]);
  });

  it("puts only a journey's code into the map, keeping titles a newer publication wrote", () => {
    type Step = { id: string; nodeId: string; title: string; codeSnippet?: string };
    const map = (title: string, code?: string) =>
      ({
        scenarios: [{ id: "flow", title, steps: [{ id: "s1", nodeId: "Orders", title, codeSnippet: code }] as Step[] }],
        nodes: [{ id: "Orders", summary: title, methods: [], codeSnippet: code }]
      }) as never;
    // The detail was cached before the AI rewrote the titles; the map on screen has the new ones.
    const cachedDetail = (map("old title", "the code") as { scenarios: Array<{ id: string; steps: Step[] }>; nodes: never[] });
    const onScreen = map("AI title");
    const merged = mergeFlowCode(onScreen, { flow: cachedDetail.scenarios[0] as never, nodes: cachedDetail.nodes });
    const scenario = (merged as { scenarios: Array<{ title: string; steps: Step[] }> }).scenarios[0]!;
    expect(scenario.title).toBe("AI title");
    expect(scenario.steps[0]!.title).toBe("AI title");
    expect(scenario.steps[0]!.codeSnippet).toBe("the code");
    expect((merged as { nodes: Array<{ summary: string; codeSnippet?: string }> }).nodes[0]).toMatchObject({
      summary: "AI title",
      codeSnippet: "the code"
    });
    // A detail that brings no new code changes nothing: the same map, so no update and no reload loop.
    const noCode = map("AI title") as { scenarios: Array<{ steps: Step[] }>; nodes: never[] };
    expect(mergeFlowCode(onScreen, { flow: noCode.scenarios[0] as never, nodes: noCode.nodes })).toBe(onScreen);
  });
  it("names a target in a few words before the server knows it", () => {
    expect(targetLoadLabel({ kind: "working", input: "C:\\Repositories\\miq" })).toBe("miq");
    expect(targetLoadLabel({ input: "/home/me/code/shop/" })).toBe("shop");
    expect(targetLoadLabel({ input: "https://github.com/o/r/pull/42" })).toBe("#42");
    expect(targetLoadLabel({ kind: "pr", pr: 7, input: "https://dev.azure.com/o/p/_git/r/pullrequest/7" })).toBe("#7");
    expect(targetLoadLabel({ input: "https://github.com/o/r/tree/feature/x" })).toBe("feature/x");
    expect(targetLoadLabel({ kind: "compare", base: "main", branch: "feat" })).toBe("main...feat");
    expect(targetLoadLabel({ kind: "branch", branch: "release" })).toBe("release");
  });

  it("orders snapshot ids within one server and takes any id from a restarted one", () => {
    expect(isNewerSnapshotId("k1.a", "k1.9")).toBe(true);
    expect(isNewerSnapshotId("k1.9", "k1.a")).toBe(false);
    expect(isNewerSnapshotId("k1.a", "k1.a")).toBe(false);
    expect(isNewerSnapshotId("k2.1", "k1.z")).toBe(true);
    expect(isNewerSnapshotId("k1.1", "")).toBe(true);
    expect(isNewerSnapshotId("", "k1.1")).toBe(false);
  });

  it("reads pasted paths as people copy them", () => {
    const home = path.join(os.tmpdir(), "someone");
    expect(normalizeLocalPathInput('"C:\\code\\my app"', home)).toBe("C:\\code\\my app");
    expect(normalizeLocalPathInput("~", home)).toBe(home);
    expect(normalizeLocalPathInput("~/code/app", home)).toBe(path.join(home, "code/app"));
  });
});

describe("A page served by a server from another build", () => {
  it("is told apart only when both builds are known, or the server predates build ids", () => {
    expect(isStaleServer("aaaaaaaaaaaa", "aaaaaaaaaaaa")).toBe(false);
    expect(isStaleServer("aaaaaaaaaaaa", "bbbbbbbbbbbb")).toBe(true);
    expect(isStaleServer("aaaaaaaaaaaa", undefined)).toBe(true);
    expect(isStaleServer("aaaaaaaaaaaa", "dev")).toBe(false);
    expect(isStaleServer("dev", "bbbbbbbbbbbb")).toBe(false);
  });
});

describe("Target and folder endpoints", () => {
  it("answers a failed switch with why, and keeps the map", async () => {
    const repo = await createRepo("http");
    const srv = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repo } });
    servers.push(srv);
    const missing = path.join(repo, "nope");
    const res = await fetch(`${srv.url}api/target`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "working", input: missing })
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: "path_not_found", path: missing });
    expect((await srv.engine.getSnapshot()).target.repoPath).toBe(repo);

    const recent = await fetch(`${srv.url}api/targets/recent`).then((r) => r.json());
    expect(recent.recentTargets[0].repoPath).toBe(repo);
  });

  it("answers a switch with the lean map and its id, and announces snapshots by id only", async () => {
    const repoA = await createRepo("lean-a");
    const repoB = await createRepo("lean-b");
    // Past the size where the map is sent lean: every class carries a method.
    for (let i = 0; i < 130; i++) {
      write(repoB, `src/parts/Part${i}.ts`, `export class Part${i} {\n  run(): number {\n    return ${i};\n  }\n}\n`);
    }
    await runCmd("git", ["add", "-A"], repoB);
    await runCmd("git", ["commit", "-m", "parts"], repoB);
    const srv = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repoA } });
    servers.push(srv);

    const sse = new AbortController();
    const frames: string[] = [];
    const stream = fetch(`${srv.url}api/events?initial=0`, { signal: sse.signal }).then(async (resp) => {
      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        frames.push(decoder.decode(value));
      }
    }).catch(() => undefined);
    const until = async (seen: (text: string) => boolean): Promise<void> => {
      for (let i = 0; i < 200 && !seen(frames.join("")); i++) await new Promise((r) => setTimeout(r, 25));
    };
    await until((text) => text.includes("event: status"));
    const before = await fetch(`${srv.url}api/snapshot?lod=0`);
    const idA = before.headers.get("x-molecode-snapshot-id")!;
    const nodeA = ((await before.json()) as { nodes: Array<{ id: string }> }).nodes[0]!.id;

    const res = await fetch(`${srv.url}api/target`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "working", input: repoB, requestId: "switch-1" })
    });
    expect(res.status).toBe(200);
    const id = res.headers.get("x-molecode-snapshot-id");
    expect(id).toBeTruthy();
    const snap = (await res.json()) as {
      nodes: Array<{ id: string; name: string; codeSnippet?: string; methods: Array<{ name: string; codeSnippet?: string }> }>;
    };
    expect(snap.nodes.length).toBeGreaterThan(120);
    // Names stay (search, previews and cards need them); code loads when a node is opened.
    const part1 = snap.nodes.find((n) => n.name === "Part1");
    expect(part1?.methods.map((m) => m.name)).toContain("run");
    expect(snap.nodes.every((n) => !n.codeSnippet && n.methods.every((m) => !m.codeSnippet))).toBe(true);
    const full = (await srv.engine.getSnapshot()).nodes.find((n) => n.name === "Part1");
    expect(full?.methods[0]?.codeSnippet).toBeTruthy();

    await until((text) => text.includes(`id: ${id}\n`) && text.includes('"phase":"finished"'));
    sse.abort();
    await stream;
    const text = frames.join("");
    expect(text).toContain(`event: snapshot\nid: ${id}\ndata: {"type":"snapshot","id":"${id}"}`);
    expect(text).toContain("event: progress");
    expect(text).toContain('"requestId":"switch-1"');
    expect(text.length).toBeLessThan(20_000);

    const lean = await fetch(`${srv.url}api/snapshot?lod=0`);
    expect(lean.headers.get("x-molecode-snapshot-id")).toBe(id);

    // A detail asked for from the map of the repository before: refused, never B's data on A's map.
    const stale = await fetch(`${srv.url}api/node/${encodeURIComponent(nodeA)}/detail?snapshot=${idA}`);
    expect(stale.status).toBe(409);
    // A question asked from that map is refused too, never answered about the other repository.
    const staleAsk = await fetch(`${srv.url}api/ask?snapshot=${idA}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ question: "Where is the order saved?", elementType: "stage", elementId: "system" })
    });
    expect(staleAsk.status).toBe(409);
    // So is one about a part the map on screen doesn't have (another layer tree of the same reading).
    const goneAsk = await fetch(`${srv.url}api/ask?snapshot=${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ question: "What does it do?", elementType: "node", elementId: "layer-from-an-older-tree" })
    });
    expect(goneAsk.status).toBe(409);
    const partId = snap.nodes.find((n) => n.name === "Part1") as unknown as { id: string };
    const current = await fetch(`${srv.url}api/node/${encodeURIComponent(partId.id)}/detail?snapshot=${id}`);
    expect(current.status).toBe(200);
    expect(current.headers.get("x-molecode-analysis")).toBe(lean.headers.get("x-molecode-analysis"));

    // Reading it again unchanged keeps the snapshot (and its details valid)...
    const same = await fetch(`${srv.url}api/refresh`, { method: "POST", body: "{}" });
    expect(same.headers.get("x-molecode-snapshot-id")).toBe(id);
    // ...and a draft drawn over it afterwards belongs to that same reading: what the map asks still loads.
    const previousHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = createTempDir("home");
    try {
      const layerId = (await srv.engine.getSnapshot()).architecture!.layers[0]!.id;
      const drawn = await srv.engine.draftChange({ levelId: "root", scope: { kind: "layer", layerId }, intent: "Retry failed orders" });
      expect(drawn.ok).toBe(true);
      const withDraft = await fetch(`${srv.url}api/snapshot?lod=0`);
      expect(withDraft.headers.get("x-molecode-snapshot-id")).not.toBe(id);
      expect(withDraft.headers.get("x-molecode-analysis")).toBe(lean.headers.get("x-molecode-analysis"));
      const fromMapBefore = await fetch(`${srv.url}api/node/${encodeURIComponent(partId.id)}/detail?snapshot=${id}`);
      expect(fromMapBefore.status).toBe(200);
      // The map on screen asks for its level's layers with the id it shows, and gets the draft.
      const level = await fetch(`${srv.url}api/layer/root?snapshot=${id}`);
      expect(level.status).toBe(200);
      const { overlays } = (await level.json()) as { overlays: Array<{ kind: string }> };
      expect(overlays.map((o) => o.kind)).toContain("draft");
      srv.engine.discardDraft();
    } finally {
      if (previousHome === undefined) delete process.env.MOLECODE_HOME;
      else process.env.MOLECODE_HOME = previousHome;
    }
    // ...an edit makes a new analysis: lines and code from before no longer match.
    write(repoB, "src/parts/Part1.ts", "export class Part1 {\n  run(): number {\n    return 1001;\n  }\n}\n");
    const refreshed = await fetch(`${srv.url}api/refresh`, { method: "POST", body: "{}" });
    expect(refreshed.headers.get("x-molecode-analysis")).not.toBe(lean.headers.get("x-molecode-analysis"));
    const afterRefresh = await fetch(`${srv.url}api/node/${encodeURIComponent(part1!.id)}/detail?snapshot=${id}`);
    expect(afterRefresh.status).toBe(409);
    // A layer explained for the map before the edit is refused too: never old code explained as new.
    const topLayer = (await srv.engine.getSnapshot()).architecture!.layers[0]!.id;
    const staleExplanation = await fetch(`${srv.url}api/layer/${encodeURIComponent(topLayer)}/explanation?snapshot=${id}`);
    expect(staleExplanation.status).toBe(409);
  }, 120_000);

  it("keeps the same reading when the code read again is the same, even after the map was published anew", async () => {
    const repo = await createRepo("same-reading");
    const srv = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repo } });
    servers.push(srv);
    const first = await fetch(`${srv.url}api/snapshot?lod=0`);
    const reading = first.headers.get("x-molecode-analysis");
    // The AI's explanations or its layer tree landing republish the map...
    const engine = srv.engine as unknown as { publish(base: MoleCodeSnapshot): void };
    engine.publish({ ...(await srv.engine.getSnapshot()) });
    // ...and the watcher then reads the unchanged code again: still the same reading of it.
    await fetch(`${srv.url}api/refresh`, { method: "POST", body: "{}" });
    const after = await fetch(`${srv.url}api/snapshot?lod=0`);
    expect(after.headers.get("x-molecode-analysis")).toBe(reading);
    // A real edit is a new reading.
    write(repo, "src/orders.ts", "export function placeOrder(id: string) {\n  return id + '!';\n}\n");
    await fetch(`${srv.url}api/refresh`, { method: "POST", body: "{}" });
    const edited = await fetch(`${srv.url}api/snapshot?lod=0`);
    expect(edited.headers.get("x-molecode-analysis")).not.toBe(reading);
  }, 60_000);
  it("stops a question being answered when the server closes, instead of waiting for the model", async () => {
    const repo = await createRepo("ask-close");
    let stopped = false;
    let asked!: () => void;
    const askedYet = new Promise<void>((resolve) => (asked = resolve));
    const srv = await startMoleCodeServer({
      port: 0,
      watch: false,
      initialTarget: { cwd: repo },
      questionRunner: (_prompt, _snap, _req, { signal }) =>
        new Promise<string>((_resolve, reject) => {
          asked();
          signal?.addEventListener("abort", () => {
            stopped = true;
            reject(new Error("stopped"));
          });
        })
    });
    const answer = fetch(`${srv.url}api/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ question: "Where is the order saved?", elementType: "stage", elementId: "system" })
    }).then((r) => r.text(), () => "");
    await askedYet;
    const started = Date.now();
    await srv.close();
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(stopped).toBe(true);
    await answer;
  }, 60_000);
  it("lists folders only, git repositories marked, to the same origin only", async () => {
    const root = createTempDir("browse");
    await runCmd("git", ["init", "-b", "main"], path.join(root));
    fs.mkdirSync(path.join(root, "app"));
    await runCmd("git", ["init", "-b", "main"], path.join(root, "app"));
    fs.mkdirSync(path.join(root, "docs"));
    fs.mkdirSync(path.join(root, ".hidden"));
    fs.writeFileSync(path.join(root, "secret.txt"), "never listed");

    const listing = listDirectory(root);
    expect(listing.entries.map((e) => [e.name, e.isGitRepository])).toEqual([
      ["app", true],
      ["docs", false]
    ]);
    expect(listing.isGitRepository).toBe(true);
    expect(listing.parent).toBe(path.dirname(root));

    const repo = await createRepo("fs-http");
    const srv = await startMoleCodeServer({ port: 0, watch: false, initialTarget: { cwd: repo } });
    servers.push(srv);
    const res = await fetch(`${srv.url}api/fs/list?path=${encodeURIComponent(root)}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const notFolder = await fetch(
      `${srv.url}api/fs/list?path=${encodeURIComponent(path.join(root, "secret.txt"))}`
    );
    expect(notFolder.status).toBe(422);
    expect((await notFolder.json()).code).toBe("not_a_directory");
  });
});

describe("Layer details follow the layer tree on screen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const tree = (source: "deterministic" | "ai", name: string) =>
    normalizeSnapshot({
      target: { repoPath: "/r", repoName: "r", kind: "working" },
      architecture: {
        source,
        signature: "sig",
        layers: [{ id: "a", name, purpose: "", depth: 0, children: [], childCount: 0, modules: [], moduleCount: 0, flows: [], calls: [] }]
      }
    });

  it("drops a layer answer for the rough tree that lands after the AI's tree took its place", async () => {
    let answer!: (value: Response) => void;
    const calls: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(url);
      return calls.length === 1
        ? new Promise<Response>((resolve) => (answer = resolve))
        : Promise.resolve(new Response(JSON.stringify({ layer: null, children: [], modules: [], overlays: [] })));
    });
    setDetailScope("scope", tree("deterministic", "Packages"));
    const stale = fetchLayerDetail("root");
    // The AI's tree lands on the same analysis: same target, same files, another tree.
    setDetailScope("scope", tree("ai", "Conversation gateway"));
    answer(new Response(JSON.stringify({ layer: null, children: [{ id: "old", name: "Packages" }], modules: [], overlays: [] })));
    expect(await stale).toBeNull();
    // Nothing from the rough tree was kept: the next read asks the server again.
    await fetchLayerDetail("root");
    expect(calls).toHaveLength(2);
  });
});