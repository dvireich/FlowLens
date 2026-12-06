import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCmd } from "../src/core/git-utils.js";
import { startFlowLensServer, type RunningFlowLensServer } from "../src/server/http-server.js";

const tempDirs: string[] = [];
const activeServers: RunningFlowLensServer[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `flowlens-srv-${prefix}-`));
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

describe("FlowLens Loopback HTTP/SSE Server, Deep Q&A & Worktree Agent Loop", () => {
  it("serves snapshot, answers deep questions, executes isolated worktree branch changes, and broadcasts SSE refresh", async () => {
    const repoDir = createTempDir("ts-service");
    const settingsFile = path.join(repoDir, ".test-settings.json");
    process.env.FLOWLENS_SETTINGS_PATH = settingsFile;

    await runCmd("git", ["init", "-b", "main"], repoDir);
    await runCmd("git", ["config", "user.name", "FlowLens Test"], repoDir);
    await runCmd("git", ["config", "user.email", "test@flowlens.dev"], repoDir);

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

    const srv = await startFlowLensServer({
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
    expect(applyBody.run.branchName).toMatch(/^flowlens\/add-loyalty-discount-/);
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
      "flowlens"
    );

    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n"
    );
    const listResp = await waitForId(2);
    const tools = (listResp.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.some((t) => t.name === "flowlens_open")).toBe(true);
    expect(tools.some((t) => t.name === "flowlens_summary")).toBe(true);
    expect(tools.some((t) => t.name === "flowlens_pending_feedback")).toBe(true);

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "flowlens_summary", arguments: {} }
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
