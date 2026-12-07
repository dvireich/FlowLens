import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  type AuthStatusPayload,
  resolveAzdoAuth,
  resolveConnectedAccounts,
  resolveGitHubAuth,
  startForgeWebLogin
} from "../src/core/forge.js";
import { runCmd } from "../src/core/git-utils.js";
import { loadSettings, resolveForgeCredential } from "../src/providers/index.js";
import { startMoleCodeServer, type RunningMoleCodeServer } from "../src/server/http-server.js";

process.env.MOLECODE_DISABLE_BG_AI = "1";

const tempDirs: string[] = [];
const activeServers: RunningMoleCodeServer[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `molecode-srv-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  for (const s of activeServers.splice(0, activeServers.length)) {
    await s.close();
  }
  for (const d of tempDirs.splice(0, tempDirs.length)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // Ignore cleanup race
    }
  }
});

describe("MoleCode Loopback HTTP/SSE Server, Deep Q&A & Worktree Agent Loop", () => {
  it("serves snapshot, answers deep questions, executes isolated worktree branch changes, and broadcasts SSE refresh", async () => {
    const repoDir = createTempDir("ts-service");
    const settingsFile = path.join(repoDir, ".test-settings.json");
    process.env.MOLECODE_SETTINGS_PATH = settingsFile;

    await runCmd("git", ["init", "-b", "main"], repoDir);
    await runCmd("git", ["config", "user.name", "MoleCode Test"], repoDir);
    await runCmd("git", ["config", "user.email", "test@molecode.dev"], repoDir);

    fs.mkdirSync(path.join(repoDir, "src", "services"), { recursive: true });
    fs.writeFileSync(
      path.join(repoDir, "src", "services", "billing.ts"),
      `export class BillingService {
  public calculateTotal(amount: number): number {
    return amount;
  }
}
`
    );

    await runCmd("git", ["add", "-A"], repoDir);
    await runCmd("git", ["commit", "-m", "Initial billing service"], repoDir);

    const srv = await startMoleCodeServer({
      port: 0,
      watch: false,
      initialTarget: { cwd: repoDir },
      questionRunner: async (_prompt, _snap, req) =>
        `Grounded answer for ${req.elementId}: ${req.question}`,
      changeApplier: async ({ worktreePath }) => {
        // Simulate coding agent adding a new discount method inside the isolated worktree!
        fs.writeFileSync(
          path.join(worktreePath, "src", "services", "billing.ts"),
          `export class BillingService {
  public calculateTotal(amount: number): number {
    return this.applyLoyaltyDiscount(amount);
  }

  public applyLoyaltyDiscount(amount: number): number {
    return Math.round(amount * 0.9);
  }
}
`
        );
      }
    });
    activeServers.push(srv);

    // 1. Fetch initial snapshot
    const snapRes = await fetch(`${srv.url}api/snapshot`);
    expect(snapRes.status).toBe(200);
    const snap = (await snapRes.json()) as {
      nodes: Array<{ id: string; name: string }>;
      target: { currentBranch: string };
    };
    const billingNode = snap.nodes.find((n) => n.name === "BillingService");
    expect(billingNode).toBeDefined();

    // Overlays load one (level, scope) at a time; the system scope only carries flow-level overlays.
    const l0Res = await fetch(`${srv.url}api/layers?level=0&scope=system`);
    expect(l0Res.status).toBe(200);
    const l0 = (await l0Res.json()) as { layers: Array<{ depthLevel: number; key: string }> };
    expect(l0.layers.length).toBeGreaterThan(0);
    expect(l0.layers.every((l) => l.depthLevel === 0 && l.key.endsWith(":L0:system"))).toBe(true);
    expect((await fetch(`${srv.url}api/layers?level=7&scope=system`)).status).toBe(400);

    // 2. Subscribe to SSE stream to verify live broadcast
    const sseEvents: string[] = [];
    const sseAbort = new AbortController();
    const ssePromise = (async () => {
      const resp = await fetch(`${srv.url}api/events`, {
        signal: sseAbort.signal
      });
      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseEvents.push(decoder.decode(value));
      }
    })().catch(() => {
      // Expected abort on close
    });

    // 3. Ask Deep Contextual Question
    const askRes = await fetch(`${srv.url}api/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        elementType: "node",
        elementId: billingNode!.id,
        question: "איך עובד חישוב הסכום?"
      })
    });
    expect(askRes.status).toBe(200);
    const askData = (await askRes.json()) as { answer: string; provider: string };
    expect(askData.answer).toContain("איך עובד חישוב הסכום?");

    // 4. Pin a change request on BillingService
    const pinRes = await fetch(`${srv.url}api/changes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "node",
        targetId: billingNode!.id,
        targetLabel: "BillingService",
        filePath: "src/services/billing.ts",
        instruction: "Add 10% loyalty discount helper method"
      })
    });
    expect(pinRes.status).toBe(200);

    // 5. Run Autonomous Agent in Isolated Worktree (`mode: "pr"`)
    const applyRes = await fetch(`${srv.url}api/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "pr",
        title: "Add loyalty discount"
      })
    });
    expect(applyRes.status).toBe(200);
    const applyBody = (await applyRes.json()) as {
      run: { status: string; branchName?: string; commitSha?: string };
      snapshot: {
        target: { kind: string; branchName?: string; currentBranch: string };
        nodes: Array<{
          name: string;
          diffStatus: string;
          methods: Array<{ name: string; diffStatus: string }>;
        }>;
      };
    };

    expect(applyBody.run.status).toBe("succeeded");
    expect(applyBody.run.branchName).toMatch(/^molecode\/add-loyalty-discount-/);
    expect(applyBody.run.commitSha).toMatch(/^[0-9a-f]{40}$/);

    // Verify user's main checkout was NEVER dirtied or switched!
    const mainStatus = await runCmd("git", ["status", "--porcelain"], repoDir);
    expect(mainStatus.stdout.trim()).toBe("");
    expect(applyBody.snapshot.target.currentBranch).toBe("main");

    // Verify the live snapshot automatically switched to the newly created agent branch diff!
    expect(applyBody.snapshot.target.branchName).toBe(applyBody.run.branchName);
    const updatedBilling = applyBody.snapshot.nodes.find(
      (n) => n.name === "BillingService"
    );
    expect(updatedBilling?.diffStatus).toBe("modified");
    expect(
      updatedBilling?.methods.some(
        (m) => m.name === "applyLoyaltyDiscount" && m.diffStatus === "added"
      )
    ).toBe(true);

    // Verify commit has required Co-authored-by trailer
    const commitLog = await runCmd(
      "git",
      ["log", "-1", "--format=%B", applyBody.run.branchName!],
      repoDir
    );
    expect(commitLog.stdout).toContain(
      "Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
    );

    // 6a. Changing only the language answers at once and never re-runs the analysis.
    const snapshotStamp = async () =>
      ((await (await fetch(`${srv.url}api/snapshot`)).json()) as { snapshot?: { generatedAt?: string }; generatedAt?: string });
    const beforeLanguage = JSON.stringify(await snapshotStamp());
    // The app reads its settings when it opens, before any save.
    expect((await fetch(`${srv.url}api/settings`)).status).toBe(200);
    const languageStart = performance.now();
    const putLanguage = await fetch(`${srv.url}api/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: { language: "he" } })
    });
    const languageSaveMs = performance.now() - languageStart;
    expect(putLanguage.status).toBe(200);
    expect(
      ((await putLanguage.json()) as { settings: { preferences: { language: string } } }).settings
        .preferences.language
    ).toBe("he");
    expect(languageSaveMs).toBeLessThan(300);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(JSON.stringify(await snapshotStamp())).toBe(beforeLanguage);

    // 6. Verify Settings API masks secrets properly
    const putSettings = await fetch(`${srv.url}api/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ai: { provider: "openai", apiKey: "sk-supersecret123456789" }
      })
    });
    expect(putSettings.status).toBe(200);
    const settingsPayload = (await putSettings.json()) as {
      settings: { ai: { apiKey?: string } };
      maskedSecrets: { hasAiApiKey: boolean };
    };
    expect(settingsPayload.maskedSecrets.hasAiApiKey).toBe(true);
    expect(settingsPayload.settings.ai.apiKey).not.toContain("supersecret");
    expect(settingsPayload.settings.ai.apiKey).toContain("••••");


    // 7. Verify system-wide Ask (Omni-Bar CommandComposer contract) & PR Merge guard
    const sysAskRes = await fetch(`${srv.url}api/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        elementType: "stage",
        elementId: "system",
        question: "How does BillingService calculate loyalty discounts?"
      })
    });
    expect(sysAskRes.status).toBe(200);
    const sysAskBody = (await sysAskRes.json()) as {
      answer: string;
      referencedFiles: string[];
    };
    expect(sysAskBody.answer).toContain("system");
    expect(sysAskBody.referencedFiles).toContain("src/services/billing.ts");

    const mergeWithoutPrRes = await fetch(`${srv.url}api/pr/merge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mergeMethod: "squash" })
    });
    expect(mergeWithoutPrRes.status).toBe(400);

    sseAbort.abort();
    await ssePromise;
    expect(sseEvents.join("")).toContain("event: snapshot");
  });

  it("manages connected user profiles, sign-out suppression of ambient credentials, and sign-in recovery", async () => {
    const repoDir = createTempDir("auth-status");
    const settingsFile = path.join(repoDir, ".auth-settings.json");
    const prevSettingsPath = process.env.MOLECODE_SETTINGS_PATH;
    const prevGithubToken = process.env.GITHUB_TOKEN;
    const prevAzdoPat = process.env.AZURE_DEVOPS_EXT_PAT;

    process.env.MOLECODE_SETTINGS_PATH = settingsFile;
    process.env.GITHUB_TOKEN = "ghp_ambient_machine_token_test";
    process.env.AZURE_DEVOPS_EXT_PAT = "azdo_ambient_machine_pat_test";

    try {
      await runCmd("git", ["init", "-b", "main"], repoDir);
      await runCmd("git", ["config", "user.name", "Ada Lovelace"], repoDir);
      await runCmd("git", ["config", "user.email", "ada@molecode.dev"], repoDir);

      fs.mkdirSync(path.join(repoDir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(repoDir, "src", "index.ts"),
        "export const ready = true;\n"
      );
      await runCmd("git", ["add", "-A"], repoDir);
      await runCmd("git", ["commit", "-m", "Initial commit"], repoDir);

      const srv = await startMoleCodeServer({
        port: 0,
        watch: false,
        initialTarget: { cwd: repoDir }
      });
      activeServers.push(srv);

      // 1. GET /api/auth/status returns valid AuthStatusPayload structure
      const statusRes = await fetch(`${srv.url}api/auth/status`);
      expect(statusRes.status).toBe(200);
      const initialStatus = (await statusRes.json()) as AuthStatusPayload;
      expect(initialStatus.github.provider).toBe("github");
      expect(initialStatus.azdo.provider).toBe("azdo");
      expect(typeof initialStatus.checkedAt).toBe("string");
      expect(Number.isNaN(Date.parse(initialStatus.checkedAt))).toBe(false);
      expect(initialStatus.github.connected).toBe(true);
      expect(initialStatus.github.disconnectedByUser).toBe(false);

      // Save an explicit token via POST /api/auth/connect (mode: "token") first so disconnect also verifies token wipe
      const tokenConnectRes = await fetch(`${srv.url}api/auth/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "github",
          mode: "token",
          token: "ghp_stored_explicit_token",
          hostOrOrg: "github.com"
        })
      });
      expect(tokenConnectRes.status).toBe(200);
      expect(loadSettings().forges.githubToken).toBe("ghp_stored_explicit_token");

      // 2. POST /api/auth/disconnect suppresses ambient gh / GITHUB_TOKEN / git-credential & clears stored token
      const disconnectRes = await fetch(`${srv.url}api/auth/disconnect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "github" })
      });
      expect(disconnectRes.status).toBe(200);
      const disconnectedStatus = (await disconnectRes.json()) as AuthStatusPayload;
      expect(disconnectedStatus.github.connected).toBe(false);
      expect(disconnectedStatus.github.disconnectedByUser).toBe(true);
      expect(disconnectedStatus.github.authSource).toBe("signed-out");

      const savedAfterDisconnect = loadSettings();
      expect(savedAfterDisconnect.forges.disconnectedProviders?.github).toBe(true);
      expect(savedAfterDisconnect.forges.githubToken).toBeUndefined();

      const ghAuthWhileDisconnected = await resolveGitHubAuth("github.com", repoDir);
      expect(ghAuthWhileDisconnected).toEqual({ source: "unauthenticated" });

      const ghCredWhileDisconnected = await resolveForgeCredential({
        kind: "github",
        protocol: "https",
        host: "github.com"
      });
      expect(ghCredWhileDisconnected).toBeNull();

      // Disconnect Azure DevOps as well and verify suppression
      const azDisconnectRes = await fetch(`${srv.url}api/auth/disconnect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "azdo" })
      });
      expect(azDisconnectRes.status).toBe(200);
      const azDisconnected = (await azDisconnectRes.json()) as AuthStatusPayload;
      expect(azDisconnected.azdo.connected).toBe(false);
      expect(azDisconnected.azdo.disconnectedByUser).toBe(true);
      expect(azDisconnected.azdo.authSource).toBe("signed-out");
      expect(await resolveAzdoAuth("dev.azure.com", "contoso", repoDir)).toEqual({
        source: "unauthenticated"
      });
      expect(
        await resolveForgeCredential({
          kind: "azdo",
          protocol: "https",
          host: "dev.azure.com",
          orgOrOwner: "contoso"
        })
      ).toBeNull();

      // 3. POST /api/auth/connect (mode: "ambient") clears disconnectedByUser and restores ambient detection
      const reconnectRes = await fetch(`${srv.url}api/auth/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "github", mode: "ambient" })
      });
      expect(reconnectRes.status).toBe(200);
      const reconnectedStatus = (await reconnectRes.json()) as AuthStatusPayload;
      expect(reconnectedStatus.github.disconnectedByUser).toBe(false);
      expect(reconnectedStatus.github.connected).toBe(true);
      expect(reconnectedStatus.github.authSource).toBe("env");

      // Reconnect Azure DevOps with orgUrl + mock fetchImpl profile verification
      await fetch(`${srv.url}api/auth/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "azdo",
          mode: "token",
          token: "azdo_pat_token_123",
          hostOrOrg: "https://dev.azure.com/contoso"
        })
      });

      const mockedProfiles = await resolveConnectedAccounts({
        cwd: repoDir,
        forceRefresh: true,
        fetchImpl: async (input) => {
          const url = String(input);
          if (url.endsWith("/user")) {
            return new Response(
              JSON.stringify({
                login: "adalovelace",
                name: "Ada Lovelace",
                email: "ada@ analytical.engine",
                avatar_url: "",
                html_url: "https://github.com/adalovelace"
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          if (url.includes("/_apis/connectionData")) {
            return new Response(
              JSON.stringify({
                authenticatedUser: {
                  providerDisplayName: "Ada Azure",
                  properties: {
                    Account: { $value: "ada.azure@contoso.com" }
                  }
                }
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response("Not found", { status: 404 });
        }
      });

      expect(mockedProfiles.github.connected).toBe(true);
      expect(mockedProfiles.github.login).toBe("adalovelace");
      expect(mockedProfiles.github.avatarUrl).toBe(
        "https://github.com/adalovelace.png?size=80"
      );
      expect(mockedProfiles.azdo.connected).toBe(true);
      expect(mockedProfiles.azdo.name).toBe("Ada Azure");
      expect(mockedProfiles.azdo.email).toBe("ada.azure@contoso.com");
      expect(mockedProfiles.azdo.login).toBe("ada.azure@contoso.com");
      expect(mockedProfiles.azdo.avatarUrl).toContain("gravatar.com/avatar/");

      // Verify safe fallback when CLI binary is absent during web sign-in
      const missingCliWeb = startForgeWebLogin({
        provider: "github",
        hostOrOrg: "github.com",
        cwd: repoDir,
        env: { PATH: "" }
      });
      expect(missingCliWeb.webFlowStarted).toBe(false);
      expect(missingCliWeb.message).toContain("gh");
    } finally {
      if (prevSettingsPath === undefined) {
        delete process.env.MOLECODE_SETTINGS_PATH;
      } else {
        process.env.MOLECODE_SETTINGS_PATH = prevSettingsPath;
      }
      if (prevGithubToken === undefined) {
        delete process.env.GITHUB_TOKEN;
      } else {
        process.env.GITHUB_TOKEN = prevGithubToken;
      }
      if (prevAzdoPat === undefined) {
        delete process.env.AZURE_DEVOPS_EXT_PAT;
      } else {
        process.env.AZURE_DEVOPS_EXT_PAT = prevAzdoPat;
      }
    }
  });
});

describe("MCP Stdio JSON-RPC 2.0 Server", () => {
  it("responds to initialize, tools/list, and tools/call over newline-delimited JSON-RPC", async () => {
    const cliEntry = path.resolve("dist/cli.mjs");
    if (!fs.existsSync(cliEntry)) {
      // Built in build step before full suite; skip only if running raw source without build
      return;
    }

    const child = spawn(process.execPath, [cliEntry, "mcp", process.cwd()], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true
    });

    const responses: Array<Record<string, unknown>> = [];
    let outBuf = "";

    child.stdout.on("data", (chunk: Buffer) => {
      outBuf += chunk.toString("utf8");
      let nl: number;
      while ((nl = outBuf.indexOf("\n")) !== -1) {
        const line = outBuf.slice(0, nl).trim();
        outBuf = outBuf.slice(nl + 1);
        if (line) {
          responses.push(JSON.parse(line) as Record<string, unknown>);
        }
      }
    });

    const waitForId = async (id: number): Promise<Record<string, unknown>> => {
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        const found = responses.find((r) => r.id === id);
        if (found) return found;
        await new Promise((r) => setTimeout(r, 40));
      }
      throw new Error(`Timed out waiting for MCP response id=${id}`);
    };

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2024-11-05" }
      }) + "\n"
    );
    const initResp = await waitForId(1);
    expect((initResp.result as { serverInfo: { name: string } }).serverInfo.name).toBe(
      "molecode"
    );

    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n"
    );
    const listResp = await waitForId(2);
    const tools = (listResp.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.some((t) => t.name === "molecode_open")).toBe(true);
    expect(tools.some((t) => t.name === "molecode_summary")).toBe(true);
    expect(tools.some((t) => t.name === "molecode_pending_feedback")).toBe(true);

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "molecode_summary", arguments: {} }
      }) + "\n"
    );
    const summaryResp = await waitForId(3);
    const contentText = (
      summaryResp.result as { content: Array<{ text: string }> }
    ).content[0].text;
    expect(contentText).toContain("Main System Flow");

    child.stdin.end();
    await new Promise((resolve) => child.once("close", resolve));
  });
});
