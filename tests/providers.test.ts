import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MASKED_SECRET,
  applyStructuredEditPlan,
  buildCopilotWorktreeArgs,
  completePrompt,
  createDefaultSettings,
  createPullRequest,
  detectEnvironmentCapabilities,
  detectForgeFromRemoteUrl,
  executeCodeChangesInWorktree,
  getMaskedSettingsForClient,
  getPullRequest,
  getSettingsFilePath,
  listOpenPullRequests,
  loadSettings,
  parseForgeTarget,
  resolveForgeCredential,
  resolveSafeWorktreePath,
  ProcessGroups,
  runSafeSubprocess,
  saveSettings,
  testAiConnection,
  testForgeConnection,
} from "../src/providers/index.js";

interface RecordedRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  bodyText: string;
}

async function startEphemeralServer(
  handler: (
    req: http.IncomingMessage,
    bodyText: string,
    res: http.ServerResponse
  ) => void | Promise<void>
): Promise<{
  baseUrl: string;
  host: string;
  requests: RecordedRequest[];
  close: () => Promise<void>;
}> {
  const requests: RecordedRequest[] = [];

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const bodyText = Buffer.concat(chunks).toString("utf8");
      requests.push({
        method: req.method ?? "GET",
        url: req.url ?? "/",
        headers: req.headers,
        bodyText,
      });
      Promise.resolve(handler(req, bodyText, res)).catch((err) => {
        res.statusCode = 500;
        res.end(err instanceof Error ? err.message : String(err));
      });
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const addr = server.address() as AddressInfo;
  const host = `127.0.0.1:${addr.port}`;
  const baseUrl = `http://${host}`;

  return {
    baseUrl,
    host,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function createLocalRoutingFetch(localBaseUrl: string): typeof fetch {
  return async (input, init) => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const parsed = new URL(rawUrl);
    const localUrl = new URL(
      `${parsed.pathname}${parsed.search}`,
      localBaseUrl
    );
    const headers = new Headers(init?.headers);
    headers.set("x-original-host", parsed.host);
    return fetch(localUrl, {
      ...init,
      headers,
    });
  };
}

describe("Track A — Settings Store & Environment Capabilities", () => {
  let tempDir: string;
  let originalMolecodeHome: string | undefined;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-settings-test-"));
    originalMolecodeHome = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = tempDir;
  });

  afterEach(() => {
    if (originalMolecodeHome === undefined) {
      delete process.env.MOLECODE_HOME;
    } else {
      process.env.MOLECODE_HOME = originalMolecodeHome;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("returns universal cross-platform defaults and stores settings in ~/.molecode/settings.json", () => {
    const settingsPath = getSettingsFilePath({ homeDir: tempDir });
    expect(settingsPath).toBe(path.join(tempDir, ".molecode", "settings.json"));

    const loaded = loadSettings({ homeDir: tempDir });
    expect(loaded.ai.understandingProvider).toBe("auto");
    expect(loaded.ai.agentProvider).toBe("auto");
    expect(loaded.ai.openai).toEqual({
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4.1",
    });
    expect(loaded.ai.ollama).toEqual({
      baseUrl: "http://127.0.0.1:11434/v1",
      model: "qwen2.5-coder:latest",
    });
    expect(loaded.ai.anthropic).toEqual({
      baseUrl: "https://api.anthropic.com",
      model: "claude-sonnet-4-5",
    });
    expect(loaded.ai.gemini).toEqual({
      model: "gemini-2.5-pro",
    });
    expect(loaded.forges.branchPrefix).toBe("molecode/");
    expect(loaded.forges.enableAzureDevOpsMcp).toBe(true);
    expect(loaded.preferences).toEqual({
      language: "auto",
      theme: "dark",
      autoRefreshWatcher: true,
    });
  });

  it("masks secrets for client and preserves unchanged masked or omitted secrets on save", () => {
    saveSettings(
      {
        ai: {
          understandingProvider: "openai",
          openai: { apiKey: "sk-openai-real-secret" },
          anthropic: { apiKey: "sk-ant-real-secret" },
          gemini: { apiKey: "ai-gemini-real-secret" },
        },
        forges: {
          githubToken: "ghp_real_github_token",
          azureDevOpsPat: "ado_real_pat_value",
          createPrAsDraft: true,
        },
      },
      { homeDir: tempDir }
    );

    const settingsFile = getSettingsFilePath({ homeDir: tempDir });
    expect(fs.existsSync(settingsFile)).toBe(true);
    if (process.platform !== "win32") {
      const mode = fs.statSync(settingsFile).mode & 0o777;
      expect(mode).toBe(0o600);
    }

    const masked = getMaskedSettingsForClient({ homeDir: tempDir });
    expect(masked.ai.openai.apiKey).toBe(MASKED_SECRET);
    expect(masked.ai.anthropic.apiKey).toBe(MASKED_SECRET);
    expect(masked.ai.gemini.apiKey).toBe(MASKED_SECRET);
    expect(masked.forges.githubToken).toBe(MASKED_SECRET);
    expect(masked.forges.azureDevOpsPat).toBe(MASKED_SECRET);

    // Client submits masked values + omitted secrets while changing UI theme and OpenAI model.
    saveSettings(
      {
        ai: {
          openai: {
            apiKey: MASKED_SECRET,
            model: "gpt-4.1-mini",
          },
          anthropic: {
            apiKey: MASKED_SECRET,
          },
        },
        forges: {
          githubToken: MASKED_SECRET,
        },
        preferences: {
          theme: "light",
          language: "he",
        },
      },
      { homeDir: tempDir }
    );

    const reloaded = loadSettings({ homeDir: tempDir });
    expect(reloaded.ai.openai.apiKey).toBe("sk-openai-real-secret");
    expect(reloaded.ai.openai.model).toBe("gpt-4.1-mini");
    expect(reloaded.ai.anthropic.apiKey).toBe("sk-ant-real-secret");
    expect(reloaded.ai.gemini.apiKey).toBe("ai-gemini-real-secret");
    expect(reloaded.forges.githubToken).toBe("ghp_real_github_token");
    expect(reloaded.forges.azureDevOpsPat).toBe("ado_real_pat_value");
    expect(reloaded.preferences.theme).toBe("light");
    expect(reloaded.preferences.language).toBe("he");

    // Explicit empty string clears a secret while replacing another with a fresh key.
    saveSettings(
      {
        ai: {
          openai: { apiKey: "" },
          gemini: { apiKey: "ai-gemini-rotated" },
        },
      },
      { homeDir: tempDir }
    );

    const afterClear = loadSettings({ homeDir: tempDir });
    expect(afterClear.ai.openai.apiKey).toBeUndefined();
    expect(afterClear.ai.gemini.apiKey).toBe("ai-gemini-rotated");
  });

  it("detects CLI binaries in PATH, Copilot extension, and Claude MCP config cross-platform", () => {
    const fakeBinDir = path.join(tempDir, "fake-bin");
    fs.mkdirSync(fakeBinDir, { recursive: true });

    const isWin = process.platform === "win32";
    const createFakeBin = (name: string): void => {
      const filePath = path.join(fakeBinDir, isWin ? `${name}.cmd` : name);
      fs.writeFileSync(
        filePath,
        isWin ? "@echo off\r\necho ok\r\n" : "#!/bin/sh\necho ok\n",
        { mode: 0o755 }
      );
      if (!isWin) {
        fs.chmodSync(filePath, 0o755);
      }
    };

    createFakeBin("copilot");
    createFakeBin("git");
    createFakeBin("gh");

    const extPath = path.join(
      tempDir,
      ".copilot",
      "extensions",
      "molecode",
      "extension.mjs"
    );
    fs.mkdirSync(path.dirname(extPath), { recursive: true });
    fs.writeFileSync(extPath, "export default {};\n", "utf8");

    const claudePath = path.join(tempDir, ".claude.json");
    fs.writeFileSync(
      claudePath,
      JSON.stringify({
        projects: {
          "/workspace/demo": {
            mcpServers: {
              "molecode-mcp": { command: "npx", args: ["molecode"] },
            },
          },
        },
      }),
      "utf8"
    );

    const caps = detectEnvironmentCapabilities({
      homeDir: tempDir,
      env: {
        PATH: fakeBinDir,
        PATHEXT: ".COM;.EXE;.BAT;.CMD",
        GITHUB_TOKEN: "ghp_env_token",
      },
    });

    expect(caps.binaries.copilot).toBe(true);
    expect(caps.binaries.git).toBe(true);
    expect(caps.binaries.gh).toBe(true);
    expect(caps.binaries.claude).toBe(false);
    expect(caps.binaries.az).toBe(false);
    expect(caps.integrations.copilotExtensionInstalled).toBe(true);
    expect(caps.integrations.claudeMcpConfigured).toBe(true);
    expect(caps.envTokens.githubToken).toBe(true);
    expect(caps.envTokens.openaiApiKey).toBe(false);
  });
});

describe("Track A — Universal Forge URL Parsing & Multi-Strategy Auth", () => {
  it("parses GitHub, GitHub Enterprise, and shorthand URLs/references", () => {
    const ghRepo = detectForgeFromRemoteUrl(
      "https://github.com/dvireich/MoleCode.git"
    );
    expect(ghRepo).toEqual({
      kind: "github",
      host: "github.com",
      protocol: "https",
      owner: "dvireich",
      repo: "MoleCode",
      webUrl: "https://github.com/dvireich/MoleCode",
      apiBaseUrl: "https://api.github.com",
    });

    const gheSsh = detectForgeFromRemoteUrl(
      "git@github.corp.internal:platform/gateway.git"
    );
    expect(gheSsh).toEqual({
      kind: "github",
      host: "github.corp.internal",
      protocol: "https",
      owner: "platform",
      repo: "gateway",
      webUrl: "https://github.corp.internal/platform/gateway",
      apiBaseUrl: "https://github.corp.internal/api/v3",
    });

    const prTarget = parseForgeTarget(
      "https://github.com/dvireich/MoleCode/pull/128/files"
    );
    expect(prTarget.prNumber).toBe(128);
    expect(prTarget.repo?.kind).toBe("github");

    const treeTarget = parseForgeTarget(
      "https://github.com/dvireich/MoleCode/tree/feature/nested/branch"
    );
    expect(treeTarget.branch).toBe("feature/nested/branch");

    const compareTarget = parseForgeTarget(
      "https://github.com/dvireich/MoleCode/compare/main...dvreich/new-flow"
    );
    expect(compareTarget.baseBranch).toBe("main");
    expect(compareTarget.headBranch).toBe("dvreich/new-flow");

    const shorthand = parseForgeTarget("dvireich/MoleCode#42");
    expect(shorthand.prNumber).toBe(42);
    expect(shorthand.repo?.webUrl).toBe("https://github.com/dvireich/MoleCode");

    const barePr = parseForgeTarget("#99", ghRepo!);
    expect(barePr.prNumber).toBe(99);
    expect(barePr.repo).toEqual(ghRepo);

    expect(detectForgeFromRemoteUrl("https://gitlab.com/group/repo.git")).toBeNull();
    expect(detectForgeFromRemoteUrl("C:\\Repos\\LocalOnly")).toBeNull();
  });

  it("parses Azure DevOps modern dev.azure.com (including org@ clone URL) and classic visualstudio.com (+ DefaultCollection) URLs", () => {
    const cloneWithUser = detectForgeFromRemoteUrl(
      "https://contoso@dev.azure.com/contoso/Platform/_git/Gateway.git"
    );
    expect(cloneWithUser).toEqual({
      kind: "azdo",
      host: "dev.azure.com",
      protocol: "https",
      org: "contoso",
      orgUrl: "https://dev.azure.com/contoso",
      project: "Platform",
      repo: "Gateway",
      webUrl: "https://dev.azure.com/contoso/Platform/_git/Gateway",
    });

    const modernPr = parseForgeTarget(
      "https://dev.azure.com/contoso/Cloud%20Platform/_git/BillingService/pullrequest/512?_a=files"
    );
    expect(modernPr.prNumber).toBe(512);
    expect(modernPr.repo).toEqual({
      kind: "azdo",
      host: "dev.azure.com",
      protocol: "https",
      org: "contoso",
      orgUrl: "https://dev.azure.com/contoso",
      project: "Cloud Platform",
      repo: "BillingService",
      webUrl: "https://dev.azure.com/contoso/Cloud%20Platform/_git/BillingService",
    });

    const classicBranch = parseForgeTarget(
      "https://fabrikam.visualstudio.com/Payments/_git/Checkout?version=GBfeature/fast-pay"
    );
    expect(classicBranch.branch).toBe("feature/fast-pay");
    expect(classicBranch.repo).toEqual({
      kind: "azdo",
      host: "fabrikam.visualstudio.com",
      protocol: "https",
      org: "fabrikam",
      orgUrl: "https://fabrikam.visualstudio.com",
      project: "Payments",
      repo: "Checkout",
      webUrl: "https://fabrikam.visualstudio.com/Payments/_git/Checkout",
    });

    const classicDefaultCollection = parseForgeTarget(
      "https://fabrikam.visualstudio.com/DefaultCollection/Payments/_git/Checkout/pullrequest/77?_a=overview"
    );
    expect(classicDefaultCollection.prNumber).toBe(77);
    expect(classicDefaultCollection.repo).toEqual({
      kind: "azdo",
      host: "fabrikam.visualstudio.com",
      protocol: "https",
      org: "fabrikam",
      orgUrl: "https://fabrikam.visualstudio.com/DefaultCollection",
      project: "Payments",
      repo: "Checkout",
      webUrl:
        "https://fabrikam.visualstudio.com/DefaultCollection/Payments/_git/Checkout",
    });

    const adoSsh = detectForgeFromRemoteUrl(
      "git@ssh.dev.azure.com:v3/contoso/Core/Engine"
    );
    expect(adoSsh?.kind).toBe("azdo");
    if (adoSsh?.kind === "azdo") {
      expect(adoSsh.orgUrl).toBe("https://dev.azure.com/contoso");
      expect(adoSsh.project).toBe("Core");
      expect(adoSsh.repo).toBe("Engine");
    }
  });

  it("resolves credentials via settings, env, and git credential fill (preserving '=' padding)", async () => {
    const emptySettings = createDefaultSettings();
    let capturedStdin = "";

    const adoCred = await resolveForgeCredential(
      {
        kind: "azdo",
        protocol: "https",
        host: "dev.azure.com",
        orgOrOwner: "contoso",
      },
      {
        settings: emptySettings,
        env: {},
        skipCliFallback: true,
        gitCredentialRunner: async (stdinPayload) => {
          capturedStdin = stdinPayload;
          return {
            username: "PersonalAccessToken",
            password: "ado-pat-with-base64-padding==",
          };
        },
      }
    );

    expect(capturedStdin).toBe(
      "protocol=https\nhost=dev.azure.com\npath=contoso\n\n"
    );
    expect(adoCred?.authSource).toBe("git-credential-fill");
    const expectedBasic = Buffer.from(
      ":ado-pat-with-base64-padding==",
      "utf8"
    ).toString("base64");
    expect(adoCred?.authorizationHeader).toBe(`Basic ${expectedBasic}`);

    // Real spawned git subprocess test verifying GCM_INTERACTIVE=never & GIT_TERMINAL_PROMPT=0
    const tempBin = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-git-bin-"));
    try {
      const helperScript = path.join(tempBin, "fake-git.mjs");
      fs.writeFileSync(
        helperScript,
        [
          'import * as fs from "node:fs";',
          "const stdin = fs.readFileSync(0, 'utf8');",
          "if (process.env.GCM_INTERACTIVE !== 'never' || process.env.GIT_TERMINAL_PROMPT !== '0') process.exit(2);",
          "if (!stdin.includes('host=github.com') || !stdin.includes('path=dvireich')) process.exit(3);",
          "process.stdout.write('protocol=https\\nhost=github.com\\nusername=dvireich\\npassword=gho_from_real_git_cred=\\n\\n');",
        ].join("\n"),
        "utf8"
      );

      if (process.platform === "win32") {
        fs.writeFileSync(
          path.join(tempBin, "git.cmd"),
          `@echo off\r\n"${process.execPath}" "${helperScript}" %*\r\n`,
          "utf8"
        );
      } else {
        const gitSh = path.join(tempBin, "git");
        fs.writeFileSync(
          gitSh,
          `#!/bin/sh\nexec "${process.execPath}" "${helperScript}" "$@"\n`,
          { mode: 0o755 }
        );
        fs.chmodSync(gitSh, 0o755);
      }

      const ghCred = await resolveForgeCredential(
        {
          kind: "github",
          protocol: "https",
          host: "github.com",
          orgOrOwner: "dvireich",
        },
        {
          settings: emptySettings,
          env: {
            PATH: tempBin,
            PATHEXT: ".COM;.EXE;.BAT;.CMD",
            ComSpec: process.env.ComSpec,
          },
          skipCliFallback: true,
        }
      );

      expect(ghCred).toEqual({
        authorizationHeader: "Bearer gho_from_real_git_cred=",
        authSource: "git-credential-fill",
      });
    } finally {
      fs.rmSync(tempBin, { recursive: true, force: true });
    }
  });
});

describe("Track A — Forge REST API v7.1 & GitHub REST Integration (Ephemeral HTTP Server)", () => {
  it("lists, gets, creates PRs, and tests connection for GitHub REST", async () => {
    const server = await startEphemeralServer((req, bodyText, res) => {
      res.setHeader("content-type", "application/json");

      if (req.method === "GET" && req.url === "/user") {
        if (req.headers.authorization !== "Bearer ghp_test_123") {
          res.statusCode = 401;
          res.end(JSON.stringify({ message: "Bad credentials" }));
          return;
        }
        res.end(JSON.stringify({ login: "octocat" }));
        return;
      }

      if (
        req.method === "GET" &&
        req.url === "/repos/dvireich/MoleCode/pulls?state=open"
      ) {
        res.end(
          JSON.stringify([
            {
              number: 11,
              title: "Add visual diff",
              body: "Summary body",
              state: "open",
              draft: false,
              html_url: "https://github.com/dvireich/MoleCode/pull/11",
              user: { login: "dvireich" },
              head: { ref: "refs/heads/dvreich/visual-diff" },
              base: { ref: "main" },
            },
          ])
        );
        return;
      }

      if (
        req.method === "GET" &&
        req.url === "/repos/dvireich/MoleCode/pulls/11"
      ) {
        res.end(
          JSON.stringify({
            number: 11,
            title: "Add visual diff",
            body: "Detailed PR body",
            state: "open",
            draft: false,
            html_url: "https://github.com/dvireich/MoleCode/pull/11",
            user: { login: "dvireich" },
            head: { ref: "dvreich/visual-diff" },
            base: { ref: "main" },
          })
        );
        return;
      }

      if (
        req.method === "POST" &&
        req.url === "/repos/dvireich/MoleCode/pulls"
      ) {
        const parsed = JSON.parse(bodyText) as {
          title: string;
          body: string;
          head: string;
          base: string;
          draft: boolean;
        };
        res.statusCode = 201;
        res.end(
          JSON.stringify({
            number: 45,
            title: parsed.title,
            body: parsed.body,
            state: "open",
            draft: parsed.draft,
            html_url: "https://github.com/dvireich/MoleCode/pull/45",
            head: { ref: parsed.head },
            base: { ref: parsed.base },
          })
        );
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: "Not found", url: req.url }));
    });

    try {
      const fetchImpl = createLocalRoutingFetch(server.baseUrl);
      const settings = createDefaultSettings();
      settings.forges.githubToken = "ghp_test_123";

      const repoInfo = detectForgeFromRemoteUrl(
        "https://github.com/dvireich/MoleCode"
      )!;

      const conn = await testForgeConnection("github", "github.com", {
        settings,
        fetchImpl,
      });
      expect(conn).toEqual({
        ok: true,
        authSource: "settings:githubToken",
        user: "octocat",
        message: "Authenticated to github.com as octocat",
      });

      const openPrs = await listOpenPullRequests(repoInfo, {
        settings,
        fetchImpl,
      });
      expect(openPrs).toHaveLength(1);
      expect(openPrs[0]?.headBranch).toBe("dvreich/visual-diff");
      expect(openPrs[0]?.baseBranch).toBe("main");

      const singlePr = await getPullRequest(repoInfo, 11, {
        settings,
        fetchImpl,
      });
      expect(singlePr.number).toBe(11);
      expect(singlePr.body).toBe("Detailed PR body");

      const createdPr = await createPullRequest(
        repoInfo,
        {
          title: "Track A Providers",
          body: "Adds BYO-AI and Forges",
          headBranch: "refs/heads/dvreich/track-a",
          baseBranch: "refs/heads/main",
          draft: true,
        },
        { settings, fetchImpl }
      );
      expect(createdPr.number).toBe(45);
      expect(createdPr.draft).toBe(true);
      expect(createdPr.headBranch).toBe("dvreich/track-a");
      expect(createdPr.webUrl).toBe(
        "https://github.com/dvireich/MoleCode/pull/45"
      );
    } finally {
      await server.close();
    }
  });

  it("supports Azure DevOps REST v7.1 on both dev.azure.com and visualstudio.com/DefaultCollection", async () => {
    const expectedAuth = `Basic ${Buffer.from(":my-ado-pat", "utf8").toString("base64")}`;

    const server = await startEphemeralServer((req, bodyText, res) => {
      res.setHeader("content-type", "application/json");
      if (req.headers.authorization !== expectedAuth) {
        res.statusCode = 401;
        res.end(JSON.stringify({ message: "Unauthorized" }));
        return;
      }

      // Connection test on dev.azure.com/contoso
      if (
        req.method === "GET" &&
        req.url === "/contoso/_apis/connectionData?api-version=7.1-preview"
      ) {
        res.end(
          JSON.stringify({
            authenticatedUser: { providerDisplayName: "Dvir Reich" },
          })
        );
        return;
      }

      // List active PRs on dev.azure.com/contoso
      if (
        req.method === "GET" &&
        req.url ===
          "/contoso/FlowProject/_apis/git/repositories/FlowRepo/pullrequests?searchCriteria.status=active&api-version=7.1"
      ) {
        res.end(
          JSON.stringify({
            value: [
              {
                pullRequestId: 301,
                title: "ADO Modern PR",
                description: "From dev.azure.com",
                status: "active",
                isDraft: true,
                sourceRefName: "refs/heads/molecode/fix-auth",
                targetRefName: "refs/heads/main",
                createdBy: { displayName: "Dvir" },
              },
            ],
          })
        );
        return;
      }

      // Get PR & Create PR on classic visualstudio.com/DefaultCollection
      if (
        req.method === "GET" &&
        req.url ===
          "/DefaultCollection/LegacyProj/_apis/git/repositories/LegacyRepo/pullrequests/88?api-version=7.1"
      ) {
        res.end(
          JSON.stringify({
            pullRequestId: 88,
            title: "Classic Collection PR",
            description: "Works seamlessly",
            status: "completed",
            isDraft: false,
            sourceRefName: "refs/heads/release/v2",
            targetRefName: "refs/heads/master",
          })
        );
        return;
      }

      if (
        req.method === "POST" &&
        req.url ===
          "/DefaultCollection/LegacyProj/_apis/git/repositories/LegacyRepo/pullrequests?api-version=7.1"
      ) {
        const payload = JSON.parse(bodyText) as {
          title: string;
          description: string;
          sourceRefName: string;
          targetRefName: string;
          isDraft: boolean;
        };
        res.statusCode = 201;
        res.end(
          JSON.stringify({
            pullRequestId: 902,
            title: payload.title,
            description: payload.description,
            status: "active",
            isDraft: payload.isDraft,
            sourceRefName: payload.sourceRefName,
            targetRefName: payload.targetRefName,
          })
        );
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: "Unhandled route", url: req.url }));
    });

    try {
      const fetchImpl = createLocalRoutingFetch(server.baseUrl);
      const settings = createDefaultSettings();
      settings.forges.azureDevOpsPat = "my-ado-pat";

      const conn = await testForgeConnection(
        "azdo",
        "https://dev.azure.com/contoso",
        { settings, fetchImpl }
      );
      expect(conn).toEqual({
        ok: true,
        authSource: "settings:azureDevOpsPat",
        user: "Dvir Reich",
        message: "Authenticated to https://dev.azure.com/contoso as Dvir Reich",
      });

      const modernRepo = detectForgeFromRemoteUrl(
        "https://dev.azure.com/contoso/FlowProject/_git/FlowRepo"
      )!;
      const prs = await listOpenPullRequests(modernRepo, {
        settings,
        fetchImpl,
      });
      expect(prs).toHaveLength(1);
      expect(prs[0]).toMatchObject({
        id: 301,
        number: 301,
        draft: true,
        headBranch: "molecode/fix-auth",
        baseBranch: "main",
        webUrl:
          "https://dev.azure.com/contoso/FlowProject/_git/FlowRepo/pullrequest/301",
      });

      const classicRepo = detectForgeFromRemoteUrl(
        "https://fabrikam.visualstudio.com/DefaultCollection/LegacyProj/_git/LegacyRepo"
      )!;
      const fetchedClassic = await getPullRequest(classicRepo, 88, {
        settings,
        fetchImpl,
      });
      expect(fetchedClassic.state).toBe("merged");
      expect(fetchedClassic.headBranch).toBe("release/v2");
      expect(fetchedClassic.baseBranch).toBe("master");

      const createdClassic = await createPullRequest(
        classicRepo,
        {
          title: "Automated MoleCode Fix",
          body: "Generated from worktree",
          headBranch: "molecode/patch-1",
          baseBranch: "master",
          draft: true,
        },
        { settings, fetchImpl }
      );
      expect(createdClassic.id).toBe(902);
      expect(createdClassic.draft).toBe(true);
      expect(createdClassic.headBranch).toBe("molecode/patch-1");
      expect(createdClassic.webUrl).toBe(
        "https://fabrikam.visualstudio.com/DefaultCollection/LegacyProj/_git/LegacyRepo/pullrequest/902"
      );

      const postReq = server.requests.find((r) => r.method === "POST")!;
      expect(JSON.parse(postReq.bodyText)).toEqual({
        title: "Automated MoleCode Fix",
        description: "Generated from worktree",
        sourceRefName: "refs/heads/molecode/patch-1",
        targetRefName: "refs/heads/master",
        isDraft: true,
      });
    } finally {
      await server.close();
    }
  });
});

describe("Track A — Pluggable AI Providers, Safe Custom CLI & Structured Worktree Patcher", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-ai-test-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("completes prompts across OpenAI, Ollama, Anthropic, and Gemini over HTTP", async () => {
    const server = await startEphemeralServer((req, bodyText, res) => {
      res.setHeader("content-type", "application/json");
      const body = JSON.parse(bodyText) as Record<string, unknown>;

      if (req.url === "/openai/v1/chat/completions") {
        expect(req.headers.authorization).toBe("Bearer sk-test-openai");
        expect(body.model).toBe("gpt-4.1");
        res.end(
          JSON.stringify({
            choices: [{ message: { content: "openai-architecture-summary" } }],
          })
        );
        return;
      }

      if (req.url === "/ollama/v1/chat/completions") {
        expect(body.model).toBe("qwen2.5-coder:latest");
        res.end(
          JSON.stringify({
            choices: [{ message: { content: "ollama-local-response" } }],
          })
        );
        return;
      }

      if (req.url === "/anthropic/v1/messages") {
        expect(req.headers["x-api-key"]).toBe("sk-ant-test");
        expect(req.headers["anthropic-version"]).toBe("2023-06-01");
        res.end(
          JSON.stringify({
            content: [{ type: "text", text: "anthropic-claude-response" }],
          })
        );
        return;
      }

      if (
        req.url?.startsWith(
          "/gemini/v1beta/models/gemini-2.5-pro:generateContent"
        )
      ) {
        expect(req.headers["x-goog-api-key"]).toBe("gem-key-123");
        res.end(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: "gemini-flow-analysis" }],
                },
              },
            ],
          })
        );
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: "Unknown AI route", url: req.url }));
    });

    try {
      const settings = createDefaultSettings();
      settings.ai.openai = {
        baseUrl: `${server.baseUrl}/openai/v1`,
        apiKey: "sk-test-openai",
        model: "gpt-4.1",
      };
      settings.ai.ollama = {
        baseUrl: `${server.baseUrl}/ollama/v1`,
        model: "qwen2.5-coder:latest",
      };
      settings.ai.anthropic = {
        baseUrl: `${server.baseUrl}/anthropic`,
        apiKey: "sk-ant-test",
        model: "claude-sonnet-4-5",
      };
      settings.ai.gemini = {
        baseUrl: `${server.baseUrl}/gemini`,
        apiKey: "gem-key-123",
        model: "gemini-2.5-pro",
      };

      const rOpenAi = await completePrompt("Explain flow", {
        settings,
        providerOverride: "openai",
        systemPrompt: "Be concise.",
        jsonMode: true,
      });
      expect(rOpenAi).toEqual({
        text: "openai-architecture-summary",
        providerUsed: "openai",
      });

      const rOllama = await completePrompt("Explain locally", {
        settings,
        providerOverride: "ollama",
      });
      expect(rOllama).toEqual({
        text: "ollama-local-response",
        providerUsed: "ollama",
      });

      const rAnthropic = await completePrompt("Review diff", {
        settings,
        providerOverride: "anthropic",
      });
      expect(rAnthropic).toEqual({
        text: "anthropic-claude-response",
        providerUsed: "anthropic",
      });

      const rGemini = await completePrompt("Summarize PR", {
        settings,
        providerOverride: "gemini",
        jsonMode: true,
      });
      expect(rGemini).toEqual({
        text: "gemini-flow-analysis",
        providerUsed: "gemini",
      });

      // Test testAiConnection preserving stored secret when UI sends masked secret
      const prevHome = process.env.MOLECODE_HOME;
      process.env.MOLECODE_HOME = tempDir;
      try {
        saveSettings(settings, { homeDir: tempDir });
        const connTest = await testAiConnection({
          ai: {
            understandingProvider: "openai",
            openai: {
              apiKey: MASKED_SECRET,
              baseUrl: `${server.baseUrl}/openai/v1`,
              model: "gpt-4.1",
            },
          },
        });
        expect(connTest.ok).toBe(true);
        expect(connTest.provider).toBe("openai");
        expect(connTest.latencyMs).toBeGreaterThanOrEqual(1);
      } finally {
        if (prevHome === undefined) {
          delete process.env.MOLECODE_HOME;
        } else {
          process.env.MOLECODE_HOME = prevHome;
        }
      }
    } finally {
      await server.close();
    }
  });

  it("executes custom-cli safely via {prompt}, {promptFile}, and stdin without shell injection", async () => {
    const echoScript = path.join(tempDir, "echo-cli.mjs");
    fs.writeFileSync(
      echoScript,
      [
        'import * as fs from "node:fs";',
        "const mode = process.argv[2];",
        'if (mode === "arg") { process.stdout.write(`ARG:${process.argv[3]}`); }',
        'else if (mode === "file") { process.stdout.write(`FILE:${fs.readFileSync(process.argv[3], "utf8")}`); }',
        'else { process.stdout.write(`STDIN:${fs.readFileSync(0, "utf8")}`); }',
      ].join("\n"),
      "utf8"
    );

    const pwnedFile = path.join(tempDir, "pwned.txt");
    const hostilePrompt = `$(node -e "require('fs').writeFileSync(${JSON.stringify(pwnedFile)}, 'x')") & echo INJECTED | "%PATH%"`;

    const settings = createDefaultSettings();
    settings.ai.understandingProvider = "custom-cli";

    // 1. {prompt} token mode
    settings.ai.customCli.promptCommand = `"${process.execPath}" "${echoScript}" arg "{prompt}"`;
    const argRes = await completePrompt(hostilePrompt, { settings });
    expect(argRes.text).toBe(`ARG:${hostilePrompt}`);
    expect(fs.existsSync(pwnedFile)).toBe(false);

    // 2. {promptFile} mode
    settings.ai.customCli.promptCommand = `"${process.execPath}" "${echoScript}" file "{promptFile}"`;
    const fileRes = await completePrompt(hostilePrompt, { settings });
    expect(fileRes.text).toBe(`FILE:${hostilePrompt}`);

    // 3. stdin mode
    settings.ai.customCli.promptCommand = `"${process.execPath}" "${echoScript}" stdin`;
    const stdinRes = await completePrompt(hostilePrompt, { settings });
    expect(stdinRes.text).toBe(`STDIN:${hostilePrompt}`);
  });

  it("builds Copilot CLI worktree args with @azure-devops/mcp when enabled", () => {
    const settings = createDefaultSettings();
    settings.ai.copilotModel = "claude-sonnet-4.5";
    settings.forges.enableAzureDevOpsMcp = true;

    const withMcp = buildCopilotWorktreeArgs({
      prompt: "Fix bug in auth handler",
      settings,
      azureDevOpsOrg: "https://dev.azure.com/contoso",
    });

    expect(withMcp).toContain("--allow-all-tools");
    expect(withMcp).toContain("--additional-mcp-config");
    const mcpIdx = withMcp.indexOf("--additional-mcp-config");
    const mcpJson = JSON.parse(withMcp[mcpIdx + 1]!) as {
      mcpServers: { "azure-devops": { command: string; args: string[] } };
    };
    expect(mcpJson.mcpServers["azure-devops"]).toEqual({
      command: "npx",
      args: ["-y", "@azure-devops/mcp", "contoso"],
    });

    settings.forges.enableAzureDevOpsMcp = false;
    const withoutMcp = buildCopilotWorktreeArgs({
      prompt: "Fix bug",
      settings,
      azureDevOpsOrg: "contoso",
    });
    expect(withoutMcp).not.toContain("--additional-mcp-config");
  });

  it("applies structured file edits in worktree via API model and rejects path traversal attacks", async () => {
    const worktreeDir = path.join(tempDir, "worktree");
    fs.mkdirSync(path.join(worktreeDir, "src"), { recursive: true });
    fs.mkdirSync(path.join(worktreeDir, ".git", "hooks"), { recursive: true });

    fs.writeFileSync(
      path.join(worktreeDir, "src", "math.ts"),
      "export function add(a: number, b: number): number {\r\n  return a - b;\r\n}\r\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(worktreeDir, "src", "obsolete.ts"),
      "export const LEGACY = true;\n",
      "utf8"
    );

    const server = await startEphemeralServer((_req, bodyText, res) => {
      const parsedReq = JSON.parse(bodyText) as {
        messages: Array<{ role: string; content: string }>;
      };
      const userPrompt = parsedReq.messages.find((m) => m.role === "user")?.content ?? "";
      expect(userPrompt).toContain("src/math.ts");

      const editPlan = {
        summary: "Fixed addition operator, added dollar-safe constant, removed obsolete module.",
        edits: [
          {
            filePath: "src/math.ts",
            operation: "modify",
            search: "export function add(a: number, b: number): number {\n  return a - b;\n}",
            replace:
              "export const REGEX_TOKEN = '$& $1 $$';\nexport function add(a: number, b: number): number {\n  return a + b;\n}",
          },
          {
            filePath: "src/utils/version.ts",
            operation: "create",
            fullContent: 'export const VERSION = "2.0.0";\n',
          },
          {
            filePath: "src/obsolete.ts",
            operation: "delete",
          },
        ],
      };

      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(editPlan) } }],
        })
      );
    });

    try {
      const settings = createDefaultSettings();
      settings.ai.agentProvider = "openai";
      settings.ai.openai = {
        baseUrl: `${server.baseUrl}/v1`,
        apiKey: "sk-worktree-key",
        model: "gpt-4.1",
      };

      const logs: string[] = [];
      const result = await executeCodeChangesInWorktree({
        worktreePath: worktreeDir,
        prompt: "Fix add() in src/math.ts, add src/utils/version.ts, delete src/obsolete.ts",
        settings,
        onLog: (line) => logs.push(line),
      });

      expect(result.providerUsed).toBe("openai");
      expect(result.summary).toContain("Fixed addition operator");

      const updatedMath = fs.readFileSync(
        path.join(worktreeDir, "src", "math.ts"),
        "utf8"
      );
      expect(updatedMath).toContain("return a + b;");
      // Verify JS String.replace special patterns ($&, $1, $$) were NOT mangled!
      expect(updatedMath).toContain("'$& $1 $$'");
      // Verify CRLF line endings were preserved on CRLF file!
      expect(updatedMath).toContain("\r\n");

      expect(
        fs.readFileSync(
          path.join(worktreeDir, "src", "utils", "version.ts"),
          "utf8"
        )
      ).toBe('export const VERSION = "2.0.0";\n');
      expect(fs.existsSync(path.join(worktreeDir, "src", "obsolete.ts"))).toBe(
        false
      );
      expect(logs).toContain("[modify] src/math.ts");
      expect(logs).toContain("[create] src/utils/version.ts");
      expect(logs).toContain("[delete] src/obsolete.ts");
    } finally {
      await server.close();
    }

    // Verify strict path-traversal and .git protection
    const outsideSecretPath = path.join(tempDir, "outside-secret.txt");
    fs.writeFileSync(outsideSecretPath, "DO_NOT_TOUCH", "utf8");

    expect(() =>
      resolveSafeWorktreePath(worktreeDir, "../outside-secret.txt")
    ).toThrow(/traversal/i);
    expect(() =>
      resolveSafeWorktreePath(worktreeDir, "src/../../outside-secret.txt")
    ).toThrow(/traversal/i);
    expect(() =>
      resolveSafeWorktreePath(worktreeDir, "/etc/passwd")
    ).toThrow(/unsafe/i);
    expect(() =>
      resolveSafeWorktreePath(worktreeDir, "C:\\Windows\\System32\\cmd.exe")
    ).toThrow(/unsafe/i);
    expect(() =>
      resolveSafeWorktreePath(worktreeDir, ".git/hooks/pre-commit")
    ).toThrow(/\.git/i);

    expect(() =>
      applyStructuredEditPlan(worktreeDir, {
        summary: "Malicious plan",
        edits: [
          {
            filePath: "../outside-secret.txt",
            operation: "delete",
          },
        ],
      })
    ).toThrow(/traversal/i);

    expect(fs.readFileSync(outsideSecretPath, "utf8")).toBe("DO_NOT_TOUCH");
  });

  it("supports auto provider fallback and non-interactive Copilot/Claude CLI worktree execution", async () => {
    const server = await startEphemeralServer((req, _body, res) => {
      res.setHeader("content-type", "application/json");
      if (req.url === "/openai/v1/chat/completions") {
        res.statusCode = 503;
        res.end(JSON.stringify({ error: "Service unavailable" }));
        return;
      }
      if (req.url === "/ollama/v1/chat/completions") {
        res.end(
          JSON.stringify({
            choices: [{ message: { content: "fallback-ollama-succeeded" } }],
          })
        );
        return;
      }
      res.statusCode = 404;
      res.end();
    });

    try {
      const settings = createDefaultSettings();
      settings.ai.understandingProvider = "auto";
      settings.ai.openai = {
        baseUrl: `${server.baseUrl}/openai/v1`,
        apiKey: "sk-failing-primary",
        model: "gpt-4.1",
      };
      settings.ai.ollama = {
        baseUrl: `${server.baseUrl}/ollama/v1`,
        model: "qwen2.5-coder:latest",
      };

      const autoRes = await completePrompt("Test auto fallback", {
        settings,
        env: { PATH: tempDir },
      });
      expect(autoRes).toEqual({
        text: "fallback-ollama-succeeded",
        providerUsed: "ollama",
      });
    } finally {
      await server.close();
    }

    // Verify executeCodeChangesInWorktree with simulated copilot CLI binary in worktree cwd
    const fakeBinDir = path.join(tempDir, "cli-bin");
    const worktreeDir = path.join(tempDir, "cli-wt");
    fs.mkdirSync(fakeBinDir, { recursive: true });
    fs.mkdirSync(worktreeDir, { recursive: true });

    const copilotImpl = path.join(fakeBinDir, "copilot-impl.mjs");
    fs.writeFileSync(
      copilotImpl,
      [
        'import * as fs from "node:fs";',
        'import * as path from "node:path";',
        "fs.writeFileSync(path.join(process.cwd(), 'agent-output.json'), JSON.stringify({ args: process.argv.slice(2), pat: process.env.AZURE_DEVOPS_EXT_PAT }));",
        "console.log('Step 1: inspecting worktree');",
        "console.log('Step 2: applied fix');",
      ].join("\n"),
      "utf8"
    );

    if (process.platform === "win32") {
      fs.writeFileSync(
        path.join(fakeBinDir, "copilot.cmd"),
        `@echo off\r\n"${process.execPath}" "${copilotImpl}" %*\r\n`,
        "utf8"
      );
    } else {
      const shPath = path.join(fakeBinDir, "copilot");
      fs.writeFileSync(
        shPath,
        `#!/bin/sh\nexec "${process.execPath}" "${copilotImpl}" "$@"\n`,
        { mode: 0o755 }
      );
      fs.chmodSync(shPath, 0o755);
    }

    const cliSettings = createDefaultSettings();
    cliSettings.ai.agentProvider = "copilot";
    cliSettings.forges.azureDevOpsPat = "ado-pat-for-mcp";
    cliSettings.forges.enableAzureDevOpsMcp = true;

    const streamedLines: string[] = [];
    const cliResult = await executeCodeChangesInWorktree({
      worktreePath: worktreeDir,
      prompt: "Update ADO pipeline",
      azureDevOpsOrg: "contoso",
      settings: cliSettings,
      onLog: (line) => streamedLines.push(line),
      env: {
        PATH: fakeBinDir,
        PATHEXT: ".COM;.EXE;.BAT;.CMD",
        ComSpec: process.env.ComSpec,
      },
    });

    expect(cliResult.providerUsed).toBe("copilot");
    expect(cliResult.summary).toContain("Step 2: applied fix");
    expect(streamedLines).toContain("Step 1: inspecting worktree");

    const recorded = JSON.parse(
      fs.readFileSync(path.join(worktreeDir, "agent-output.json"), "utf8")
    ) as { args: string[]; pat: string };
    expect(recorded.args).toContain("--allow-all-tools");
    expect(recorded.args).toContain("--additional-mcp-config");
    expect(recorded.pat).toBe("ado-pat-for-mcp");
  });

  it("asks Copilot with no tools but its file viewer when the answer must come from the prompt alone", async () => {
    const fakeBinDir = path.join(tempDir, "toolfree-bin");
    fs.mkdirSync(fakeBinDir, { recursive: true });
    const impl = path.join(fakeBinDir, "copilot-impl.mjs");
    fs.writeFileSync(impl, "console.log(JSON.stringify(process.argv.slice(2)));", "utf8");
    if (process.platform === "win32") {
      fs.writeFileSync(path.join(fakeBinDir, "copilot.cmd"), `@echo off\r\n"${process.execPath}" "${impl}" %*\r\n`, "utf8");
    } else {
      const shPath = path.join(fakeBinDir, "copilot");
      fs.writeFileSync(shPath, `#!/bin/sh\nexec "${process.execPath}" "${impl}" "$@"\n`, { mode: 0o755 });
      fs.chmodSync(shPath, 0o755);
    }
    const env = { PATH: fakeBinDir, PATHEXT: ".COM;.EXE;.BAT;.CMD", ComSpec: process.env.ComSpec };
    const settings = createDefaultSettings();
    const argsOf = async (toolFree: boolean) =>
      JSON.parse((await completePrompt("Say hi", { settings, providerOverride: "copilot", env, toolFree })).text) as string[];

    const toolFree = await argsOf(true);
    expect(toolFree[toolFree.indexOf("--available-tools") + 1]).toBe("view");
    expect(toolFree).not.toContain("--allow-all-tools");
    expect(await argsOf(false)).not.toContain("--available-tools");
  });

  it("drives Codex, Gemini, Cursor and Aider headlessly with the prompt on stdin, as an argument or in a file", async () => {
    const fakeBinDir = path.join(tempDir, "agent-bin");
    fs.mkdirSync(fakeBinDir, { recursive: true });
    const impl = path.join(fakeBinDir, "agent-impl.mjs");
    fs.writeFileSync(
      impl,
      [
        'import * as fs from "node:fs";',
        "const [name, ...args] = process.argv.slice(2);",
        "const stdin = fs.readFileSync(0, 'utf8');",
        "const fileIdx = args.indexOf('--message-file');",
        "const messageFile = fileIdx >= 0 ? fs.readFileSync(args[fileIdx + 1], 'utf8') : undefined;",
        "fs.writeFileSync(`${name}-call.json`, JSON.stringify({ args, stdin, messageFile }));",
        "if (name === 'aider') fs.writeFileSync('.aider.chat.history.md', stdin);",
        "console.log(`${name} answered`);",
      ].join("\n"),
      "utf8"
    );
    for (const name of ["codex", "gemini", "cursor-agent", "aider"]) {
      if (process.platform === "win32") {
        fs.writeFileSync(
          path.join(fakeBinDir, `${name}.cmd`),
          `@echo off\r\n"${process.execPath}" "${impl}" ${name} %*\r\n`,
          "utf8"
        );
      } else {
        fs.writeFileSync(
          path.join(fakeBinDir, name),
          `#!/bin/sh\nexec "${process.execPath}" "${impl}" ${name} "$@"\n`,
          { mode: 0o755 }
        );
      }
    }
    const env = {
      PATH: fakeBinDir,
      PATHEXT: ".COM;.EXE;.BAT;.CMD",
      ComSpec: process.env.ComSpec,
    };
    const settings = createDefaultSettings();
    const prompt = "Rename the checkout handler";
    const callOf = (name: string) =>
      JSON.parse(fs.readFileSync(path.join(tempDir, `${name}-call.json`), "utf8")) as {
        args: string[];
        stdin: string;
        messageFile?: string;
      };

    for (const provider of ["codex", "gemini-cli", "cursor", "aider"] as const) {
      const result = await executeCodeChangesInWorktree({
        worktreePath: tempDir,
        prompt,
        settings,
        providerOverride: provider,
        env,
      });
      expect(result.providerUsed).toBe(provider);
    }
    expect(callOf("codex")).toMatchObject({
      args: [
        "exec", "--sandbox", "workspace-write", "-c", "approval_policy=never", "--skip-git-repo-check", "-",
      ],
      stdin: prompt,
    });
    expect(callOf("gemini").args).toEqual([
      "-p", expect.any(String), "--skip-trust", "--approval-mode", "yolo",
    ]);
    expect(callOf("gemini").stdin).toBe(prompt);
    expect(callOf("cursor-agent").args).toEqual([
      "-p", "--trust", "--output-format", "text", "--force", prompt,
    ]);
    expect(callOf("aider").messageFile).toBe(prompt);
    expect(callOf("aider").args).toEqual(
      expect.arrayContaining(["--yes-always", "--no-auto-commits", "--no-gitignore"])
    );
    expect(fs.existsSync(path.join(tempDir, ".aider.chat.history.md"))).toBe(false);

    const answer = await completePrompt("What calls the ledger?", {
      settings,
      providerOverride: "codex",
      cwd: tempDir,
      env,
    });
    expect(answer).toEqual({ text: "codex answered", providerUsed: "codex" });
    expect(callOf("codex").args).toContain("read-only");

    await completePrompt("What calls the ledger?", {
      settings,
      providerOverride: "cursor",
      cwd: tempDir,
      env,
    });
    expect(callOf("cursor-agent").args).toEqual(
      expect.arrayContaining(["--mode", "ask"])
    );
    expect(callOf("cursor-agent").args).not.toContain("--force");

    await expect(
      completePrompt("What calls the ledger?", { settings, providerOverride: "aider", env })
    ).rejects.toThrow(/Aider only makes changes/);
  });
});

describe("Stopping a model call", () => {
  it("forgets a process group that is already gone, so a reused id is never signalled", () => {
    const signals: string[] = [];
    const gone = new Set([42]);
    const groups = new ProcessGroups(
      (pid, signal) => {
        if (gone.has(-pid)) throw Object.assign(new Error("kill ESRCH"), { code: "ESRCH" });
        signals.push(`${pid}:${signal}`);
      },
      () => undefined
    );
    groups.track(42);
    expect(groups.stop(42)).toBe("gone");
    expect(groups.has(42)).toBe(false);
    // The id comes back for another process: exiting kills only what is tracked, and it isn't.
    gone.clear();
    groups.killAll();
    expect(signals).toEqual([]);

    // A group that ignores SIGTERM stays tracked, even once the CLI itself has exited, until SIGKILL.
    let finalKill: (() => void) | undefined;
    const stubborn = new ProcessGroups(
      (pid, signal) => void signals.push(`${pid}:${signal}`),
      (run) => (finalKill = run)
    );
    stubborn.track(7);
    expect(stubborn.stop(7)).toBe("sent");
    stubborn.exited(7);
    expect(stubborn.has(7)).toBe(true);
    finalKill!();
    expect(signals).toEqual(["-7:SIGTERM", "-7:SIGKILL"]);
    expect(stubborn.has(7)).toBe(false);

    // A refusal other than "no such group" (EPERM) is reported, and SIGKILL still follows.
    const reports: string[] = [];
    let escalate: (() => void) | undefined;
    const refused = new ProcessGroups(
      (pid, signal) => {
        signals.push(`${pid}:${signal}`);
        if (signal === "SIGTERM") throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
      },
      (run) => (escalate = run),
      (message) => reports.push(message)
    );
    refused.track(9);
    expect(refused.stop(9)).toBe("refused");
    expect(refused.has(9)).toBe(true);
    expect(reports).toEqual([expect.stringContaining("EPERM")]);
    escalate!();
    expect(signals.slice(-2)).toEqual(["-9:SIGTERM", "-9:SIGKILL"]);
    expect(refused.has(9)).toBe(false);
  });

  it("ends the CLI itself, not only the shell that started it (a .cmd shim on Windows, a wrapper script elsewhere)", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-stop-"));
    const pidFile = path.join(dir, "cli.pid");
    const sleeper = path.join(dir, "cli.mjs");
    fs.writeFileSync(sleeper, `import fs from "node:fs";\nfs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nsetTimeout(() => {}, 60000);\n`);
    const isWindows = process.platform === "win32";
    const shim = path.join(dir, isWindows ? "fake-cli.cmd" : "fake-cli.sh");
    fs.writeFileSync(
      shim,
      isWindows ? `@echo off\r\n"${process.execPath}" "${sleeper}"\r\n` : `#!/bin/sh\n"${process.execPath}" "${sleeper}" &\nwait\n`,
      { mode: 0o755 }
    );
    const stop = new AbortController();
    const running = runSafeSubprocess(shim, [], { signal: stop.signal, timeoutMs: 60_000 });
    running.catch(() => undefined);
    const started = Date.now();
    while (!fs.existsSync(pidFile) && Date.now() - started < 15_000) await new Promise((r) => setTimeout(r, 100));
    const pid = Number(fs.readFileSync(pidFile, "utf8"));
    const alive = () => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    expect(alive()).toBe(true);

    stop.abort();
    await expect(running).rejects.toThrow();
    const stopped = Date.now();
    while (alive() && Date.now() - stopped < 10_000) await new Promise((r) => setTimeout(r, 100));
    expect(alive()).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  }, 40_000);
});