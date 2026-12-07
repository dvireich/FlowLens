import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MoleCodeEngine } from "../src/core/engine.js";
import { runCmd } from "../src/core/git-utils.js";
import { loadRecentTargets } from "../src/core/recent-targets.js";
import { TargetResolutionError } from "../src/core/target-errors.js";
import { normalizeLocalPathInput } from "../src/core/target-resolver.js";
import { saveRecentTargets } from "../src/providers/settings-store.js";
import { listDirectory } from "../src/server/directory-browser.js";
import { isStaleServer } from "../src/build-id.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../src/server/http-server.js";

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
