import { spawn } from "node:child_process";
import { loadSettings, resolveExecutableInPath } from "./settings-store.js";
import type {
  AzureDevOpsRepoInfo,
  CreatePullRequestParams,
  FlowLensSettings,
  ForgeConnectionTestResult,
  ForgeKind,
  ForgePullRequest,
  ForgeRepoInfo,
  GitHubRepoInfo,
  ParsedForgeTarget,
  ResolvedForgeCredential,
} from "./types.js";

const AZURE_DEVOPS_ENTRA_RESOURCE = "499b84ac-1321-427f-aa17-267ca6975798";
const CREDENTIAL_TIMEOUT_MS = 5_000;
const FORGE_HTTP_TIMEOUT_MS = 30_000;

export interface ForgeRequestOptions {
  settings?: FlowLensSettings;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  skipGitCredentialFill?: boolean;
  skipCliFallback?: boolean;
  gitCredentialRunner?: (input: string) => Promise<{ username?: string; password?: string } | null>;
  fetchImpl?: typeof fetch;
}

function stripDotGit(repoName: string): string {
  return repoName.replace(/\.git$/i, "");
}

export function stripRefsHeads(branchOrRef: string): string {
  return branchOrRef.replace(/^refs\/heads\//i, "");
}

export function ensureRefsHeads(branchOrRef: string): string {
  if (branchOrRef.startsWith("refs/")) {
    return branchOrRef;
  }
  return `refs/heads/${branchOrRef}`;
}

function buildGitHubRepoInfo(params: {
  protocol: "http" | "https";
  host: string;
  owner: string;
  repo: string;
  apiBaseUrl?: string;
}): GitHubRepoInfo {
  const cleanRepo = stripDotGit(params.repo);
  const origin = `${params.protocol}://${params.host}`;
  const isPublicGitHub = params.host.toLowerCase() === "github.com";
  const apiBaseUrl =
    params.apiBaseUrl ??
    (isPublicGitHub ? `${params.protocol}://api.github.com` : `${origin}/api/v3`);

  return {
    kind: "github",
    host: params.host,
    protocol: params.protocol,
    owner: params.owner,
    repo: cleanRepo,
    webUrl: `${origin}/${encodeURIComponent(params.owner)}/${encodeURIComponent(cleanRepo)}`,
    apiBaseUrl,
  };
}

function buildAzureDevOpsRepoInfo(params: {
  protocol: "http" | "https";
  host: string;
  org: string;
  orgUrl: string;
  project: string;
  repo: string;
}): AzureDevOpsRepoInfo {
  const cleanRepo = stripDotGit(params.repo);
  const cleanOrgUrl = params.orgUrl.replace(/\/+$/, "");
  return {
    kind: "azdo",
    host: params.host,
    protocol: params.protocol,
    org: params.org,
    orgUrl: cleanOrgUrl,
    project: params.project,
    repo: cleanRepo,
    webUrl: `${cleanOrgUrl}/${encodeURIComponent(params.project)}/_git/${encodeURIComponent(cleanRepo)}`,
  };
}

function extractAzDoVersionBranch(versionParam: string | null): string | undefined {
  if (!versionParam) {
    return undefined;
  }
  if (versionParam.startsWith("GB") && versionParam.length > 2) {
    return versionParam.slice(2);
  }
  return undefined;
}

function isForgeRepoInfo(value: unknown): value is ForgeRepoInfo {
  if (!value || typeof value !== "object") {
    return false;
  }
  const kind = (value as { kind?: unknown }).kind;
  return kind === "github" || kind === "azdo";
}

export function parseForgeTarget(
  rawInput: string,
  contextOrOptions?:
    | ForgeRepoInfo
    | { contextRepo?: ForgeRepoInfo; settings?: FlowLensSettings }
): ParsedForgeTarget {
  const options = isForgeRepoInfo(contextOrOptions)
    ? { contextRepo: contextOrOptions }
    : contextOrOptions;
  const input = rawInput.trim();
  if (!input) {
    return {};
  }

  const prOnlyMatch = /^#(\d+)$/.exec(input);
  if (prOnlyMatch?.[1]) {
    return {
      ...(options?.contextRepo ? { repo: options.contextRepo } : {}),
      prNumber: Number.parseInt(prOnlyMatch[1], 10),
    };
  }

  const ghShorthandMatch = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:#(\d+))?$/.exec(
    input
  );
  if (ghShorthandMatch?.[1] && ghShorthandMatch[2] && !input.includes(":")) {
    const configuredGhe = options?.settings?.forges.githubEnterpriseHost?.trim();
    const gheHost = configuredGhe
      ? configuredGhe.replace(/^https?:\/\//i, "").replace(/\/+$/, "")
      : undefined;
    const host =
      options?.contextRepo?.kind === "github"
        ? options.contextRepo.host
        : (gheHost || "github.com");
    const protocol =
      options?.contextRepo?.kind === "github"
        ? options.contextRepo.protocol
        : "https";

    const repo = buildGitHubRepoInfo({
      protocol,
      host,
      owner: ghShorthandMatch[1],
      repo: ghShorthandMatch[2],
    });

    return {
      repo,
      ...(ghShorthandMatch[3]
        ? { prNumber: Number.parseInt(ghShorthandMatch[3], 10) }
        : {}),
    };
  }

  const adoSshMatch = /^(?:ssh:\/\/)?(?:[^@]+@)?ssh\.dev\.azure\.com(?::\d+)?[:/]v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (adoSshMatch?.[1] && adoSshMatch[2] && adoSshMatch[3]) {
    const org = decodeURIComponent(adoSshMatch[1]);
    const project = decodeURIComponent(adoSshMatch[2]);
    const repoName = decodeURIComponent(adoSshMatch[3]);
    return {
      repo: buildAzureDevOpsRepoInfo({
        protocol: "https",
        host: "dev.azure.com",
        org,
        orgUrl: `https://dev.azure.com/${encodeURIComponent(org)}`,
        project,
        repo: repoName,
      }),
    };
  }

  const vsSshMatch = /^ssh:\/\/([^@]+)@vs-ssh\.visualstudio\.com(?::\d+)?\/(?:DefaultCollection\/)?([^/]+)\/_ssh\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (vsSshMatch?.[1] && vsSshMatch[2] && vsSshMatch[3]) {
    const org = decodeURIComponent(vsSshMatch[1]);
    const project = decodeURIComponent(vsSshMatch[2]);
    const repoName = decodeURIComponent(vsSshMatch[3]);
    const hasDefaultCollection = /\/DefaultCollection\//i.test(input);
    const host = `${org}.visualstudio.com`;
    const orgUrl = hasDefaultCollection
      ? `https://${host}/DefaultCollection`
      : `https://${host}`;
    return {
      repo: buildAzureDevOpsRepoInfo({
        protocol: "https",
        host,
        org,
        orgUrl,
        project,
        repo: repoName,
      }),
    };
  }

  const scpGitMatch = /^(?:ssh:\/\/)?git@([^/:]+)[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (scpGitMatch?.[1] && scpGitMatch[2] && scpGitMatch[3]) {
    const host = scpGitMatch[1];
    return {
      repo: buildGitHubRepoInfo({
        protocol: "https",
        host,
        owner: decodeURIComponent(scpGitMatch[2]),
        repo: decodeURIComponent(scpGitMatch[3]),
      }),
    };
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return {};
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {};
  }

  const protocol: "http" | "https" = url.protocol === "http:" ? "http" : "https";
  const host = url.host;
  const origin = `${protocol}://${host}`;
  const rawSegments = url.pathname
    .split("/")
    .filter((seg) => seg.length > 0);
  const segments = rawSegments.map((seg) => decodeURIComponent(seg));

  const vsDomainMatch = /^([^.]+)\.visualstudio\.com$/i.exec(url.hostname);
  const gitMarkerIdx = segments.findIndex(
    (seg) => seg.toLowerCase() === "_git"
  );

  if (vsDomainMatch?.[1] || gitMarkerIdx !== -1) {
    let org = "";
    let orgUrl = "";
    let project = "";
    let repoName = "";
    let rest: string[] = [];

    if (vsDomainMatch?.[1]) {
      org = vsDomainMatch[1];
      if (
        segments[0]?.toLowerCase() === "defaultcollection" &&
        segments[2]?.toLowerCase() === "_git" &&
        segments[1] &&
        segments[3]
      ) {
        orgUrl = `${origin}/DefaultCollection`;
        project = segments[1];
        repoName = segments[3];
        rest = segments.slice(4);
      } else if (
        segments[0]?.toLowerCase() === "defaultcollection" &&
        segments[1]?.toLowerCase() === "_git" &&
        segments[2]
      ) {
        orgUrl = `${origin}/DefaultCollection`;
        project = segments[2];
        repoName = segments[2];
        rest = segments.slice(3);
      } else if (
        segments[1]?.toLowerCase() === "_git" &&
        segments[0] &&
        segments[2]
      ) {
        orgUrl = origin;
        project = segments[0];
        repoName = segments[2];
        rest = segments.slice(3);
      } else if (segments[0]?.toLowerCase() === "_git" && segments[1]) {
        orgUrl = origin;
        project = segments[1];
        repoName = segments[1];
        rest = segments.slice(2);
      } else {
        return {};
      }
    } else if (gitMarkerIdx === 2 && segments[0] && segments[1] && segments[3]) {
      org = segments[0];
      orgUrl = `${origin}/${encodeURIComponent(org)}`;
      project = segments[1];
      repoName = segments[3];
      rest = segments.slice(4);
    } else if (gitMarkerIdx === 1 && segments[0] && segments[2]) {
      org = segments[0];
      orgUrl = `${origin}/${encodeURIComponent(org)}`;
      project = segments[2];
      repoName = segments[2];
      rest = segments.slice(3);
    } else {
      return {};
    }

    const repo = buildAzureDevOpsRepoInfo({
      protocol,
      host,
      org,
      orgUrl,
      project,
      repo: repoName,
    });

    const result: ParsedForgeTarget = { repo };

    if (
      rest[0]?.toLowerCase() === "pullrequest" &&
      rest[1] &&
      /^\d+$/.test(rest[1])
    ) {
      result.prNumber = Number.parseInt(rest[1], 10);
    }

    const branchFromVersion = extractAzDoVersionBranch(
      url.searchParams.get("version")
    );
    if (branchFromVersion) {
      result.branch = branchFromVersion;
    }

    const baseVersion = extractAzDoVersionBranch(
      url.searchParams.get("baseVersion")
    );
    const targetVersion = extractAzDoVersionBranch(
      url.searchParams.get("targetVersion")
    );
    if (baseVersion) {
      result.baseBranch = baseVersion;
    }
    if (targetVersion) {
      result.headBranch = targetVersion;
      result.branch ??= targetVersion;
    }

    return result;
  }

  if (segments.length >= 2 && segments[0] && segments[1]) {
    let owner = segments[0];
    let repoName = segments[1];
    let rest = segments.slice(2);
    let customApiBaseUrl: string | undefined;

    if (
      segments[0].toLowerCase() === "api" &&
      segments[1].toLowerCase() === "v3" &&
      segments[2] &&
      segments[3]
    ) {
      owner = segments[2];
      repoName = segments[3];
      rest = segments.slice(4);
      customApiBaseUrl = `${origin}/api/v3`;
    }

    const repo = buildGitHubRepoInfo({
      protocol,
      host,
      owner,
      repo: repoName,
      apiBaseUrl: customApiBaseUrl,
    });

    const result: ParsedForgeTarget = { repo };

    if (
      (rest[0] === "pull" || rest[0] === "pulls") &&
      rest[1] &&
      /^\d+$/.test(rest[1])
    ) {
      result.prNumber = Number.parseInt(rest[1], 10);
    } else if (rest[0] === "tree" && rest.length >= 2) {
      result.branch = rest.slice(1).join("/");
    } else if (rest[0] === "compare" && rest.length >= 2) {
      const compareExpr = rest.slice(1).join("/");
      const threeDotIdx = compareExpr.indexOf("...");
      const twoDotIdx = compareExpr.indexOf("..");
      if (threeDotIdx !== -1) {
        result.baseBranch = compareExpr.slice(0, threeDotIdx);
        result.headBranch = compareExpr.slice(threeDotIdx + 3);
        result.branch = result.headBranch;
      } else if (twoDotIdx !== -1) {
        result.baseBranch = compareExpr.slice(0, twoDotIdx);
        result.headBranch = compareExpr.slice(twoDotIdx + 2);
        result.branch = result.headBranch;
      }
    }

    return result;
  }

  return {};
}

export const parseForgeUrl = parseForgeTarget;

export function detectForgeFromRemoteUrl(
  remoteUrl: string,
  options?: { settings?: FlowLensSettings }
): ForgeRepoInfo | null {
  const trimmed = remoteUrl.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = parseForgeTarget(trimmed, { settings: options?.settings });
  if (!parsed.repo) {
    return null;
  }

  if (parsed.repo.kind === "azdo") {
    return parsed.repo;
  }

  const lowerHost = parsed.repo.host.toLowerCase();
  const configuredGhe = options?.settings?.forges.githubEnterpriseHost
    ?.trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "")
    .toLowerCase();

  const isKnownGitLabOrBitbucket =
    lowerHost === "gitlab.com" ||
    lowerHost.endsWith(".gitlab.com") ||
    lowerHost === "bitbucket.org" ||
    lowerHost.endsWith(".bitbucket.org");

  if (isKnownGitLabOrBitbucket && lowerHost !== configuredGhe) {
    return null;
  }

  return parsed.repo;
}

async function runQuickCommand(
  executable: string,
  args: string[],
  options?: {
    stdinText?: string;
    env?: NodeJS.ProcessEnv;
    timeoutMs?: number;
  }
): Promise<{ stdout: string; exitCode: number } | null> {
  const env = { ...process.env, ...options?.env };
  const resolved = resolveExecutableInPath(executable, { env });
  if (!resolved) {
    return null;
  }

  let spawnFile = resolved;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;

  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolved)) {
    const comSpec = env.ComSpec ?? env.COMSPEC ?? "cmd.exe";
    const escaped = [resolved, ...args].map((arg) =>
      `"${arg.replace(/"/g, '\\"')}"`.replace(/[()%!^"<>&|]/g, "^$&")
    );
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${escaped.join(" ")}"`];
    windowsVerbatimArguments = true;
  }

  const timeoutMs = options?.timeoutMs ?? CREDENTIAL_TIMEOUT_MS;

  return new Promise((resolve) => {
    const child = spawn(spawnFile, spawnArgs, {
      env,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        resolve(null);
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    child.on("error", () => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(null);
      }
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve({ stdout, exitCode: code ?? 1 });
      }
    });

    child.stdin.on("error", () => {
      // Ignore EPIPE.
    });

    if (options?.stdinText !== undefined) {
      child.stdin.write(options.stdinText, "utf8");
    }
    child.stdin.end();
  });
}

export async function queryGitCredentialFill(
  params: {
    protocol: "http" | "https";
    host: string;
    path?: string;
  },
  options?: ForgeRequestOptions
): Promise<{ username?: string; password?: string } | null> {
  const lines = [`protocol=${params.protocol}`, `host=${params.host}`];
  if (params.path) {
    lines.push(`path=${params.path}`);
  }
  const stdinPayload = `${lines.join("\n")}\n\n`;

  if (options?.gitCredentialRunner) {
    return options.gitCredentialRunner(stdinPayload);
  }

  const result = await runQuickCommand(
    "git",
    ["-c", "credential.interactive=never", "credential", "fill"],
    {
      stdinText: stdinPayload,
      timeoutMs: CREDENTIAL_TIMEOUT_MS,
      env: {
        ...options?.env,
        GIT_TERMINAL_PROMPT: "0",
        GCM_INTERACTIVE: "never",
        GIT_ASKPASS: "",
        SSH_ASKPASS: "",
      },
    }
  );

  if (!result || result.exitCode !== 0) {
    return null;
  }

  let username: string | undefined;
  let password: string | undefined;

  for (const rawLine of result.stdout.split(/\r?\n/)) {
    const eqIndex = rawLine.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const key = rawLine.slice(0, eqIndex).trim();
    const val = rawLine.slice(eqIndex + 1);
    if (key === "username" && val.length > 0) {
      username = val;
    } else if (key === "password" && val.length > 0) {
      password = val;
    }
  }

  if (!password) {
    return null;
  }

  return { username, password };
}

function encodeBasicPatHeader(pat: string, username = ""): string {
  const encoded = Buffer.from(`${username}:${pat}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}

function looksLikeJwtToken(token: string): boolean {
  const parts = token.split(".");
  return parts.length === 3 && token.startsWith("eyJ");
}

export async function resolveForgeCredential(
  target: {
    kind: ForgeKind;
    protocol: "http" | "https";
    host: string;
    orgOrOwner?: string;
  },
  options?: ForgeRequestOptions
): Promise<ResolvedForgeCredential | null> {
  const settings = options?.settings ?? loadSettings();
  const env = options?.env ?? process.env;

  if (target.kind === "github") {
    if (settings.forges.disconnectedProviders?.github === true) {
      return null;
    }
    if (settings.forges.githubToken?.trim()) {
      return {
        authorizationHeader: `Bearer ${settings.forges.githubToken.trim()}`,
        authSource: "settings:githubToken",
      };
    }
    if (env.GITHUB_TOKEN?.trim()) {
      return {
        authorizationHeader: `Bearer ${env.GITHUB_TOKEN.trim()}`,
        authSource: "env:GITHUB_TOKEN",
      };
    }
    if (env.GH_TOKEN?.trim()) {
      return {
        authorizationHeader: `Bearer ${env.GH_TOKEN.trim()}`,
        authSource: "env:GH_TOKEN",
      };
    }

    if (!options?.skipGitCredentialFill) {
      const cred = await queryGitCredentialFill(
        {
          protocol: target.protocol,
          host: target.host,
          path: target.orgOrOwner,
        },
        options
      );
      if (cred?.password) {
        return {
          authorizationHeader: `Bearer ${cred.password}`,
          authSource: "git-credential-fill",
        };
      }
    }

    if (!options?.skipCliFallback) {
      const ghArgs = ["auth", "token"];
      if (target.host && target.host.toLowerCase() !== "github.com") {
        ghArgs.push("--hostname", target.host);
      }
      const ghRes = await runQuickCommand("gh", ghArgs, {
        env: { ...env, GH_PROMPT_DISABLED: "1" },
      });
      const ghToken = ghRes?.exitCode === 0 ? ghRes.stdout.trim() : "";
      if (ghToken) {
        return {
          authorizationHeader: `Bearer ${ghToken}`,
          authSource: "gh-cli",
        };
      }
    }

    return null;
  }

  if (settings.forges.disconnectedProviders?.azdo === true) {
    return null;
  }

  if (settings.forges.azureDevOpsPat?.trim()) {
    return {
      authorizationHeader: encodeBasicPatHeader(
        settings.forges.azureDevOpsPat.trim()
      ),
      authSource: "settings:azureDevOpsPat",
    };
  }
  if (env.AZURE_DEVOPS_EXT_PAT?.trim()) {
    return {
      authorizationHeader: encodeBasicPatHeader(
        env.AZURE_DEVOPS_EXT_PAT.trim()
      ),
      authSource: "env:AZURE_DEVOPS_EXT_PAT",
    };
  }
  if (env.SYSTEM_ACCESSTOKEN?.trim()) {
    const sysToken = env.SYSTEM_ACCESSTOKEN.trim();
    return {
      authorizationHeader: looksLikeJwtToken(sysToken)
        ? `Bearer ${sysToken}`
        : encodeBasicPatHeader(sysToken),
      authSource: "env:SYSTEM_ACCESSTOKEN",
    };
  }

  if (!options?.skipGitCredentialFill) {
    const cred = await queryGitCredentialFill(
      {
        protocol: target.protocol,
        host: target.host,
        path: target.orgOrOwner,
      },
      options
    );
    if (cred?.password) {
      const isBearer =
        cred.username?.toLowerCase() === "oauth" ||
        looksLikeJwtToken(cred.password);
      return {
        authorizationHeader: isBearer
          ? `Bearer ${cred.password}`
          : encodeBasicPatHeader(cred.password),
        authSource: "git-credential-fill",
      };
    }
  }

  if (!options?.skipCliFallback) {
    const azRes = await runQuickCommand(
      "az",
      [
        "account",
        "get-access-token",
        "--resource",
        AZURE_DEVOPS_ENTRA_RESOURCE,
        "--query",
        "accessToken",
        "-o",
        "tsv",
      ],
      {
        env: {
          ...env,
          AZURE_CORE_NO_COLOR: "1",
          AZURE_CORE_ONLY_SHOW_ERRORS: "1",
        },
      }
    );
    const entraToken = azRes?.exitCode === 0 ? azRes.stdout.trim() : "";
    if (entraToken) {
      return {
        authorizationHeader: `Bearer ${entraToken}`,
        authSource: "az-cli",
      };
    }
  }

  return null;
}

interface GitHubPrApiPayload {
  id?: number;
  number: number;
  title?: string;
  body?: string | null;
  state?: string;
  merged?: boolean;
  merged_at?: string | null;
  draft?: boolean;
  html_url?: string;
  created_at?: string;
  updated_at?: string;
  user?: { login?: string };
  head?: { ref?: string };
  base?: { ref?: string };
}

interface AzDoPrApiPayload {
  pullRequestId: number;
  title?: string;
  description?: string | null;
  status?: string;
  isDraft?: boolean;
  sourceRefName?: string;
  targetRefName?: string;
  creationDate?: string;
  closedDate?: string;
  createdBy?: { displayName?: string; uniqueName?: string };
}

function mapGitHubPr(
  repoInfo: GitHubRepoInfo,
  payload: GitHubPrApiPayload
): ForgePullRequest {
  const isMerged = Boolean(payload.merged || payload.merged_at);
  const state: "open" | "closed" | "merged" = isMerged
    ? "merged"
    : payload.state === "open"
      ? "open"
      : "closed";

  return {
    id: payload.number,
    number: payload.number,
    title: payload.title ?? "",
    body: payload.body ?? "",
    state,
    draft: Boolean(payload.draft),
    headBranch: stripRefsHeads(payload.head?.ref ?? ""),
    baseBranch: stripRefsHeads(payload.base?.ref ?? ""),
    ...(payload.user?.login ? { author: payload.user.login } : {}),
    webUrl: payload.html_url || `${repoInfo.webUrl}/pull/${payload.number}`,
    forge: "github",
    ...(payload.created_at ? { createdAt: payload.created_at } : {}),
    ...(payload.updated_at ? { updatedAt: payload.updated_at } : {}),
  };
}

function mapAzDoPr(
  repoInfo: AzureDevOpsRepoInfo,
  payload: AzDoPrApiPayload
): ForgePullRequest {
  const rawStatus = (payload.status ?? "active").toLowerCase();
  const state: "open" | "closed" | "merged" =
    rawStatus === "completed"
      ? "merged"
      : rawStatus === "abandoned"
        ? "closed"
        : "open";
  const author =
    payload.createdBy?.displayName || payload.createdBy?.uniqueName;

  return {
    id: payload.pullRequestId,
    number: payload.pullRequestId,
    title: payload.title ?? "",
    body: payload.description ?? "",
    state,
    draft: Boolean(payload.isDraft),
    headBranch: stripRefsHeads(payload.sourceRefName ?? ""),
    baseBranch: stripRefsHeads(payload.targetRefName ?? ""),
    ...(author ? { author } : {}),
    webUrl: `${repoInfo.webUrl}/pullrequest/${payload.pullRequestId}`,
    forge: "azdo",
    ...(payload.creationDate ? { createdAt: payload.creationDate } : {}),
    ...(payload.closedDate ? { updatedAt: payload.closedDate } : {}),
  };
}

async function buildForgeHeaders(
  repoInfo: ForgeRepoInfo,
  options?: ForgeRequestOptions
): Promise<Record<string, string>> {
  const cred = await resolveForgeCredential(
    {
      kind: repoInfo.kind,
      protocol: repoInfo.protocol,
      host: repoInfo.host,
      orgOrOwner: repoInfo.kind === "github" ? repoInfo.owner : repoInfo.org,
    },
    options
  );

  const headers: Record<string, string> = {
    "user-agent": "FlowLens/1.0",
    accept:
      repoInfo.kind === "github"
        ? "application/vnd.github+json"
        : "application/json",
  };

  if (repoInfo.kind === "github") {
    headers["x-github-api-version"] = "2022-11-28";
  }

  if (cred) {
    headers.authorization = cred.authorizationHeader;
  }

  return headers;
}

export async function listOpenPullRequests(
  repoInfo: ForgeRepoInfo,
  options?: ForgeRequestOptions
): Promise<ForgePullRequest[]> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? FORGE_HTTP_TIMEOUT_MS;
  const headers = await buildForgeHeaders(repoInfo, options);

  if (repoInfo.kind === "github") {
    const endpoint = `${repoInfo.apiBaseUrl}/repos/${encodeURIComponent(repoInfo.owner)}/${encodeURIComponent(repoInfo.repo)}/pulls?state=open`;
    const response = await fetchFn(endpoint, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(
        `GitHub listOpenPullRequests failed (HTTP ${response.status}): ${raw.slice(0, 300)}`
      );
    }
    const items = JSON.parse(raw) as GitHubPrApiPayload[];
    return items.map((item) => mapGitHubPr(repoInfo, item));
  }

  const endpoint = `${repoInfo.orgUrl}/${encodeURIComponent(repoInfo.project)}/_apis/git/repositories/${encodeURIComponent(repoInfo.repo)}/pullrequests?searchCriteria.status=active&api-version=7.1`;
  const response = await fetchFn(endpoint, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(
      `Azure DevOps listOpenPullRequests failed (HTTP ${response.status}): ${raw.slice(0, 300)}`
    );
  }
  const parsed = JSON.parse(raw) as { value?: AzDoPrApiPayload[] };
  return (parsed.value ?? []).map((item) => mapAzDoPr(repoInfo, item));
}

export async function getPullRequest(
  repoInfo: ForgeRepoInfo,
  prNumber: number,
  options?: ForgeRequestOptions
): Promise<ForgePullRequest> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? FORGE_HTTP_TIMEOUT_MS;
  const headers = await buildForgeHeaders(repoInfo, options);

  if (repoInfo.kind === "github") {
    const endpoint = `${repoInfo.apiBaseUrl}/repos/${encodeURIComponent(repoInfo.owner)}/${encodeURIComponent(repoInfo.repo)}/pulls/${prNumber}`;
    const response = await fetchFn(endpoint, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(
        `GitHub getPullRequest #${prNumber} failed (HTTP ${response.status}): ${raw.slice(0, 300)}`
      );
    }
    return mapGitHubPr(repoInfo, JSON.parse(raw) as GitHubPrApiPayload);
  }

  const endpoint = `${repoInfo.orgUrl}/${encodeURIComponent(repoInfo.project)}/_apis/git/repositories/${encodeURIComponent(repoInfo.repo)}/pullrequests/${prNumber}?api-version=7.1`;
  const response = await fetchFn(endpoint, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(
      `Azure DevOps getPullRequest #${prNumber} failed (HTTP ${response.status}): ${raw.slice(0, 300)}`
    );
  }
  return mapAzDoPr(repoInfo, JSON.parse(raw) as AzDoPrApiPayload);
}

export async function createPullRequest(
  repoInfo: ForgeRepoInfo,
  params: CreatePullRequestParams,
  options?: ForgeRequestOptions
): Promise<ForgePullRequest> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const settings = options?.settings ?? loadSettings();
  const timeoutMs = options?.timeoutMs ?? FORGE_HTTP_TIMEOUT_MS;
  const draft = params.draft ?? settings.forges.createPrAsDraft;
  const headers = {
    ...(await buildForgeHeaders(repoInfo, options)),
    "content-type": "application/json",
  };

  if (repoInfo.kind === "github") {
    const endpoint = `${repoInfo.apiBaseUrl}/repos/${encodeURIComponent(repoInfo.owner)}/${encodeURIComponent(repoInfo.repo)}/pulls`;
    const body = {
      title: params.title,
      body: params.body ?? "",
      head: stripRefsHeads(params.headBranch),
      base: stripRefsHeads(params.baseBranch),
      draft: Boolean(draft),
    };
    const response = await fetchFn(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(
        `GitHub createPullRequest failed (HTTP ${response.status}): ${raw.slice(0, 300)}`
      );
    }
    return mapGitHubPr(repoInfo, JSON.parse(raw) as GitHubPrApiPayload);
  }

  const endpoint = `${repoInfo.orgUrl}/${encodeURIComponent(repoInfo.project)}/_apis/git/repositories/${encodeURIComponent(repoInfo.repo)}/pullrequests?api-version=7.1`;
  const body = {
    title: params.title,
    description: params.body ?? "",
    sourceRefName: ensureRefsHeads(params.headBranch),
    targetRefName: ensureRefsHeads(params.baseBranch),
    isDraft: Boolean(draft),
  };
  const response = await fetchFn(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(
      `Azure DevOps createPullRequest failed (HTTP ${response.status}): ${raw.slice(0, 300)}`
    );
  }
  return mapAzDoPr(repoInfo, JSON.parse(raw) as AzDoPrApiPayload);
}

function resolveAzDoOrgTarget(
  targetUrlOrOrg: string | undefined,
  settings: FlowLensSettings
): { protocol: "http" | "https"; host: string; org: string; orgUrl: string } | null {
  const raw =
    targetUrlOrOrg?.trim() ||
    settings.forges.azureDevOpsDefaultOrgUrl?.trim() ||
    "";
  if (!raw) {
    return null;
  }

  const parsedTarget = parseForgeTarget(raw, { settings });
  if (parsedTarget.repo?.kind === "azdo") {
    return {
      protocol: parsedTarget.repo.protocol,
      host: parsedTarget.repo.host,
      org: parsedTarget.repo.org,
      orgUrl: parsedTarget.repo.orgUrl,
    };
  }

  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const protocol: "http" | "https" =
        url.protocol === "http:" ? "http" : "https";
      const origin = `${protocol}://${url.host}`;
      const segs = url.pathname
        .split("/")
        .filter((s) => s.length > 0)
        .map((s) => decodeURIComponent(s));
      const vsMatch = /^([^.]+)\.visualstudio\.com$/i.exec(url.hostname);

      if (vsMatch?.[1]) {
        const hasDefaultCollection =
          segs[0]?.toLowerCase() === "defaultcollection";
        return {
          protocol,
          host: url.host,
          org: vsMatch[1],
          orgUrl: hasDefaultCollection
            ? `${origin}/DefaultCollection`
            : origin,
        };
      }

      const org = segs[0] ?? "";
      return {
        protocol,
        host: url.host,
        org,
        orgUrl: org ? `${origin}/${encodeURIComponent(org)}` : origin,
      };
    } catch {
      return null;
    }
  }

  const slug = raw.replace(/^\/+|\/+$/g, "");
  return {
    protocol: "https",
    host: "dev.azure.com",
    org: slug,
    orgUrl: `https://dev.azure.com/${encodeURIComponent(slug)}`,
  };
}

export async function testForgeConnection(
  kind: ForgeKind,
  targetUrlOrOrg?: string,
  options?: ForgeRequestOptions
): Promise<ForgeConnectionTestResult> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const settings = options?.settings ?? loadSettings();
  const timeoutMs = options?.timeoutMs ?? 15_000;

  if (kind === "github") {
    let protocol: "http" | "https" = "https";
    let host = "github.com";
    const rawTarget =
      targetUrlOrOrg?.trim() ||
      settings.forges.githubEnterpriseHost?.trim() ||
      "github.com";

    if (/^https?:\/\//i.test(rawTarget)) {
      try {
        const url = new URL(rawTarget);
        protocol = url.protocol === "http:" ? "http" : "https";
        host = url.host;
      } catch {
        return {
          ok: false,
          authSource: "none",
          message: `Invalid GitHub host URL: ${rawTarget}`,
        };
      }
    } else {
      host = rawTarget.replace(/\/+$/, "");
    }

    const cred = await resolveForgeCredential(
      { kind: "github", protocol, host },
      options
    );
    if (!cred) {
      return {
        ok: false,
        authSource: "none",
        message: `No GitHub credentials found for ${host}. Configure a token or sign in with git.`,
      };
    }

    const apiBaseUrl =
      host.toLowerCase() === "github.com"
        ? `${protocol}://api.github.com`
        : `${protocol}://${host}/api/v3`;

    try {
      const response = await fetchFn(`${apiBaseUrl}/user`, {
        method: "GET",
        headers: {
          "user-agent": "FlowLens/1.0",
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
          authorization: cred.authorizationHeader,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const raw = await response.text();
      if (!response.ok) {
        return {
          ok: false,
          authSource: cred.authSource,
          message: `GitHub authentication failed (HTTP ${response.status}): ${raw.slice(0, 200)}`,
        };
      }
      const parsed = JSON.parse(raw) as { login?: string; name?: string };
      const user = parsed.login || parsed.name;
      return {
        ok: true,
        authSource: cred.authSource,
        ...(user ? { user } : {}),
        message: user
          ? `Authenticated to ${host} as ${user}`
          : `Authenticated to ${host}`,
      };
    } catch (error) {
      return {
        ok: false,
        authSource: cred.authSource,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  const azTarget = resolveAzDoOrgTarget(targetUrlOrOrg, settings);
  if (!azTarget) {
    return {
      ok: false,
      authSource: "none",
      message:
        "No Azure DevOps organization URL provided or configured in settings.",
    };
  }

  const cred = await resolveForgeCredential(
    {
      kind: "azdo",
      protocol: azTarget.protocol,
      host: azTarget.host,
      orgOrOwner: azTarget.org,
    },
    options
  );
  if (!cred) {
    return {
      ok: false,
      authSource: "none",
      message: `No Azure DevOps credentials found for ${azTarget.orgUrl}.`,
    };
  }

  try {
    const connResponse = await fetchFn(
      `${azTarget.orgUrl}/_apis/connectionData?api-version=7.1-preview`,
      {
        method: "GET",
        headers: {
          "user-agent": "FlowLens/1.0",
          accept: "application/json",
          authorization: cred.authorizationHeader,
        },
        signal: AbortSignal.timeout(timeoutMs),
      }
    );

    if (connResponse.status === 404) {
      const projResponse = await fetchFn(
        `${azTarget.orgUrl}/_apis/projects?$top=1&api-version=7.1`,
        {
          method: "GET",
          headers: {
            "user-agent": "FlowLens/1.0",
            accept: "application/json",
            authorization: cred.authorizationHeader,
          },
          signal: AbortSignal.timeout(timeoutMs),
        }
      );
      const projRaw = await projResponse.text();
      if (!projResponse.ok) {
        return {
          ok: false,
          authSource: cred.authSource,
          message: `Azure DevOps authentication failed (HTTP ${projResponse.status}): ${projRaw.slice(0, 200)}`,
        };
      }
      return {
        ok: true,
        authSource: cred.authSource,
        message: `Authenticated to ${azTarget.orgUrl}`,
      };
    }

    const raw = await connResponse.text();
    if (!connResponse.ok) {
      return {
        ok: false,
        authSource: cred.authSource,
        message: `Azure DevOps authentication failed (HTTP ${connResponse.status}): ${raw.slice(0, 200)}`,
      };
    }

    const parsed = JSON.parse(raw) as {
      authenticatedUser?: {
        providerDisplayName?: string;
        customDisplayName?: string;
      };
    };
    const user =
      parsed.authenticatedUser?.customDisplayName ||
      parsed.authenticatedUser?.providerDisplayName;

    return {
      ok: true,
      authSource: cred.authSource,
      ...(user ? { user } : {}),
      message: user
        ? `Authenticated to ${azTarget.orgUrl} as ${user}`
        : `Authenticated to ${azTarget.orgUrl}`,
    };
  } catch (error) {
    return {
      ok: false,
      authSource: cred.authSource,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
