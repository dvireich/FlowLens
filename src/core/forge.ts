import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  getSettingsFilePath,
  getSettingsRevision,
  loadSettings as loadProviderSettings,
  resolveExecutableInPath,
  resolveHomeDirectory
} from "../providers/settings-store.js";
import type { MoleCodeSettings as ProviderMoleCodeSettings } from "../providers/types.js";
import { runCmd } from "./git-utils.js";
import type { ForgeProviderKind, ForgeRepoRef, PullRequestSummary } from "./types.js";

export interface ConnectedAccountProfile {
  provider: "github" | "azdo";
  connected: boolean;
  disconnectedByUser: boolean;
  login?: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
  profileUrl?: string;
  hostOrOrg?: string;
  authSource: string;
}

export interface AuthStatusPayload {
  github: ConnectedAccountProfile;
  azdo: ConnectedAccountProfile;
  checkedAt: string;
}

export interface ResolveConnectedAccountsOptions {
  cwd?: string;
  forge?: ForgeRepoRef;
  settings?: ProviderMoleCodeSettings;
  fetchImpl?: typeof fetch;
  forceRefresh?: boolean;
}

export interface ParsedForgeUrl {
  forge: ForgeRepoRef;
  targetKind: "repo" | "pr" | "branch" | "compare";
  prNumber?: number;
  branchName?: string;
  baseRef?: string;
  headRef?: string;
}

export interface CreatePullRequestInput {
  repoPath: string;
  forge: ForgeRepoRef;
  sourceBranch: string;
  targetBranch: string;
  title: string;
  body: string;
}

interface StoredConfig {
  githubToken?: string;
  azdoToken?: string;
}

function getConfigFilePath(): string {
  const customSettingsPath = process.env.MOLECODE_SETTINGS_PATH?.trim();
  if (customSettingsPath) {
    return path.join(path.dirname(customSettingsPath), ".molecode-config.json");
  }
  return path.join(resolveHomeDirectory(), ".molecode", "config.json");
}

function isProviderDisconnected(
  provider: "github" | "azdo",
  settings?: ProviderMoleCodeSettings
): boolean {
  const cfg = settings ?? loadProviderSettings();
  return cfg.forges.disconnectedProviders?.[provider] === true;
}

export function readStoredTokens(): StoredConfig {
  try {
    const providerCfg = loadProviderSettings();
    const filePath = getConfigFilePath();
    let legacy: StoredConfig = {};
    if (fs.existsSync(filePath)) {
      legacy = JSON.parse(fs.readFileSync(filePath, "utf8")) as StoredConfig;
    }
    return {
      githubToken: providerCfg.forges.githubToken ?? legacy.githubToken,
      azdoToken: providerCfg.forges.azureDevOpsPat ?? legacy.azdoToken
    };
  } catch {
    return {};
  }
}

export function saveStoredTokens(partial: Partial<StoredConfig>): void {
  const filePath = getConfigFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const current = readStoredTokens();
  const merged: StoredConfig = { ...current, ...partial };
  fs.writeFileSync(filePath, JSON.stringify(merged, null, 2), {
    encoding: "utf8",
    mode: 0o600
  });
}

/**
 * Queries `git credential fill` with a 3-second non-interactive timeout
 * (`GIT_TERMINAL_PROMPT=0`) so it reuses any existing Git Credential Manager,
 * macOS Keychain, or OAuth session without ever hanging on an interactive prompt.
 */
export async function queryGitCredentialFill(
  host: string,
  urlPath = ""
): Promise<{ username?: string; password?: string } | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: { username?: string; password?: string } | null): void => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    let child;
    try {
      child = spawn("git", ["credential", "fill"], {
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          GCM_INTERACTIVE: "never"
        },
        windowsHide: true
      });
    } catch {
      finish(null);
      return;
    }

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Ignore kill error
      }
      finish(null);
    }, 3000);

    let out = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.on("error", () => {
      clearTimeout(timer);
      finish(null);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !out.trim()) {
        finish(null);
        return;
      }
      const kv = new Map<string, string>();
      for (const line of out.split(/\r?\n/)) {
        const eq = line.indexOf("=");
        if (eq > 0) {
          kv.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
        }
      }
      const password = kv.get("password");
      if (!password) {
        finish(null);
        return;
      }
      finish({ username: kv.get("username"), password });
    });

    const payload = [
      "protocol=https",
      `host=${host}`,
      ...(urlPath ? [`path=${urlPath.replace(/^\//, "")}`] : []),
      "",
      ""
    ].join("\n");
    child.stdin.write(payload);
    child.stdin.end();
  });
}

export async function resolveGitHubAuth(
  host = "github.com",
  cwd = process.cwd()
): Promise<{
  token?: string;
  source: "env" | "git-credential" | "gh-cli" | "unauthenticated";
}> {
  if (isProviderDisconnected("github")) {
    return { source: "unauthenticated" };
  }

  const stored = readStoredTokens();
  const envToken =
    stored.githubToken ||
    process.env.MOLECODE_GITHUB_TOKEN ||
    process.env.GITHUB_TOKEN ||
    process.env.GH_TOKEN;
  if (envToken?.trim()) {
    return { token: envToken.trim(), source: "env" };
  }

  const ghRes = await runCmd("gh", ["auth", "token", "--hostname", host], cwd, 4000);
  if (ghRes.code === 0 && ghRes.stdout.trim()) {
    return { token: ghRes.stdout.trim(), source: "gh-cli" };
  }

  const cred = await queryGitCredentialFill(host);
  if (cred?.password) {
    return { token: cred.password, source: "git-credential" };
  }

  return { source: "unauthenticated" };
}

export async function resolveAzdoAuth(
  host = "dev.azure.com",
  orgPath = "",
  cwd = process.cwd()
): Promise<{
  header?: string;
  source: "env" | "git-credential" | "az-cli" | "unauthenticated";
}> {
  if (isProviderDisconnected("azdo")) {
    return { source: "unauthenticated" };
  }

  const stored = readStoredTokens();
  const pat =
    stored.azdoToken ||
    process.env.MOLECODE_AZDO_TOKEN ||
    process.env.AZURE_DEVOPS_EXT_PAT ||
    process.env.AZDO_PAT;
  if (pat?.trim()) {
    const basic = Buffer.from(`:${pat.trim()}`).toString("base64");
    return { header: `Basic ${basic}`, source: "env" };
  }

  if (process.env.SYSTEM_ACCESSTOKEN?.trim()) {
    return {
      header: `Bearer ${process.env.SYSTEM_ACCESSTOKEN.trim()}`,
      source: "env"
    };
  }

  const cred = await queryGitCredentialFill(host, orgPath);
  if (cred?.password) {
    // OAuth tokens returned by GCM for Azure DevOps can be used with Basic :token or Bearer
    const basic = Buffer.from(`${cred.username ?? ""}:${cred.password}`).toString(
      "base64"
    );
    return { header: `Basic ${basic}`, source: "git-credential" };
  }

  const azRes = await runCmd(
    "az",
    [
      "account",
      "get-access-token",
      "--resource",
      "499b84ac-1321-427f-aa17-267ca6975798",
      "--query",
      "accessToken",
      "-o",
      "tsv"
    ],
    cwd,
    6000
  );
  if (azRes.code === 0 && azRes.stdout.trim()) {
    return { header: `Bearer ${azRes.stdout.trim()}`, source: "az-cli" };
  }

  return { source: "unauthenticated" };
}

/**
 * Parses any Git remote URL or browser URL for GitHub (github.com + GHE)
 * and Azure DevOps (`dev.azure.com/{org}/{project}/_git/{repo}` and
 * `{org}.visualstudio.com/{collection?}/{project}/_git/{repo}`, plus SSH forms).
 */
export function parseForgeUrlOrRemote(rawUrl: string): ParsedForgeUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  // 1. Azure DevOps SSH: git@ssh.dev.azure.com:v3/{org}/{project}/{repo}
  const azdoSsh = trimmed.match(
    /^git@ssh\.dev\.azure\.com:v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i
  );
  if (azdoSsh) {
    const [, org, project, repo] = azdoSsh;
    const webUrl = `https://dev.azure.com/${org}/${project}/_git/${repo}`;
    return {
      forge: {
        provider: "azdo",
        host: "dev.azure.com",
        ownerOrOrg: org,
        project: decodeURIComponent(project),
        repoName: decodeURIComponent(repo),
        fullName: `${org}/${decodeURIComponent(project)}/${decodeURIComponent(repo)}`,
        orgUrl: `https://dev.azure.com/${org}`,
        webUrl,
        cloneUrl: webUrl
      },
      targetKind: "repo"
    };
  }

  // 2. Classic VS SSH: {org}@vs-ssh.visualstudio.com:v3/{org}/{project}/{repo}
  const vsSsh = trimmed.match(
    /^[^@]+@vs-ssh\.visualstudio\.com:v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i
  );
  if (vsSsh) {
    const [, org, project, repo] = vsSsh;
    const webUrl = `https://${org}.visualstudio.com/${project}/_git/${repo}`;
    return {
      forge: {
        provider: "azdo",
        host: `${org}.visualstudio.com`,
        ownerOrOrg: org,
        project: decodeURIComponent(project),
        repoName: decodeURIComponent(repo),
        fullName: `${org}/${decodeURIComponent(project)}/${decodeURIComponent(repo)}`,
        orgUrl: `https://${org}.visualstudio.com`,
        webUrl,
        cloneUrl: webUrl
      },
      targetKind: "repo"
    };
  }

  // 3. HTTP/HTTPS URLs (Azure DevOps & GitHub)
  if (/^https?:\/\//i.test(trimmed)) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return null;
    }

    const host = parsedUrl.hostname;
    const cleanHost = host.toLowerCase();
    const pathname = parsedUrl.pathname.replace(/\/+$/, "");

    // 3a. Modern Azure DevOps: https://dev.azure.com/{org}/{project}/_git/{repo}[/pullrequest/{id}]
    // Also handles https://{user}@dev.azure.com/{org}/{project}/_git/{repo}
    if (cleanHost === "dev.azure.com") {
      const m = pathname.match(
        /^\/([^/]+)\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      );
      // Shorthand when project === repo: https://dev.azure.com/{org}/_git/{repo}
      const shortM = !m
        ? pathname.match(/^\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i)
        : null;

      if (m || shortM) {
        const org = decodeURIComponent(m ? m[1] : shortM![1]);
        const project = decodeURIComponent(m ? m[2] : shortM![2]);
        const repo = decodeURIComponent(m ? m[3] : shortM![2]);
        const prStr = m ? m[4] : shortM![3];
        const webUrl = `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(
          project
        )}/_git/${encodeURIComponent(repo)}`;

        const versionParam = parsedUrl.searchParams.get("version");
        const branchFromVersion =
          versionParam && versionParam.startsWith("GB")
            ? versionParam.slice(2)
            : undefined;

        return {
          forge: {
            provider: "azdo",
            host: "dev.azure.com",
            ownerOrOrg: org,
            project,
            repoName: repo,
            fullName: `${org}/${project}/${repo}`,
            orgUrl: `https://dev.azure.com/${encodeURIComponent(org)}`,
            webUrl,
            cloneUrl: webUrl
          },
          targetKind: prStr ? "pr" : branchFromVersion ? "branch" : "repo",
          prNumber: prStr ? Number.parseInt(prStr, 10) : undefined,
          branchName: branchFromVersion
        };
      }
    }

    // 3b. Classic Azure DevOps: https://{org}.visualstudio.com/[DefaultCollection/]{project}/_git/{repo}[/pullrequest/{id}]
    if (cleanHost.endsWith(".visualstudio.com")) {
      const org = host.split(".")[0];
      const withCol = pathname.match(
        /^\/(DefaultCollection|[^/]+Collection)\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      );
      const direct = !withCol
        ? pathname.match(
            /^\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
          )
        : null;
      const rootGit = !withCol && !direct
        ? pathname.match(/^\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i)
        : null;

      if (withCol || direct || rootGit) {
        const collection = withCol ? decodeURIComponent(withCol[1]) : undefined;
        const project = decodeURIComponent(
          withCol ? withCol[2] : direct ? direct[1] : rootGit![1]
        );
        const repo = decodeURIComponent(
          withCol ? withCol[3] : direct ? direct[2] : rootGit![1]
        );
        const prStr = withCol ? withCol[4] : direct ? direct[3] : rootGit![2];
        const colPrefix = collection ? `/${collection}` : "";
        const webUrl = `https://${host}${colPrefix}/${encodeURIComponent(
          project
        )}/_git/${encodeURIComponent(repo)}`;
        const versionParam = parsedUrl.searchParams.get("version");
        const branchFromVersion =
          versionParam && versionParam.startsWith("GB")
            ? versionParam.slice(2)
            : undefined;

        return {
          forge: {
            provider: "azdo",
            host,
            ownerOrOrg: org,
            collection,
            project,
            repoName: repo,
            fullName: `${org}/${project}/${repo}`,
            orgUrl: `https://${host}${colPrefix}`,
            webUrl,
            cloneUrl: webUrl
          },
          targetKind: prStr ? "pr" : branchFromVersion ? "branch" : "repo",
          prNumber: prStr ? Number.parseInt(prStr, 10) : undefined,
          branchName: branchFromVersion
        };
      }
    }

    // 3c. GitHub / GitHub Enterprise HTTPS URLs
    const ghPr = pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:\/.*)?$/i);
    if (ghPr) {
      const [, owner, repo, prNum] = ghPr;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "pr",
        prNumber: Number.parseInt(prNum, 10)
      };
    }

    const ghCompare = pathname.match(/^\/([^/]+)\/([^/]+)\/compare\/(.+?)\.\.\.?(.+)$/i);
    if (ghCompare) {
      const [, owner, repo, baseRef, headRef] = ghCompare;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "compare",
        baseRef: decodeURIComponent(baseRef),
        headRef: decodeURIComponent(headRef)
      };
    }

    const ghTree = pathname.match(/^\/([^/]+)\/([^/]+)\/tree\/(.+)$/i);
    if (ghTree) {
      const [, owner, repo, branchName] = ghTree;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "branch",
        branchName: decodeURIComponent(branchName)
      };
    }

    const ghRepo = pathname.match(/^\/([^/]+)\/([^/#?]+?)(?:\.git)?$/i);
    if (ghRepo && !pathname.includes("/_git/")) {
      const [, owner, repo] = ghRepo;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "repo"
      };
    }
  }

  // 4. GitHub SSH: git@{host}:{owner}/{repo}.git
  const ghSsh = trimmed.match(/^git@([^:]+):([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (ghSsh) {
    const [, host, owner, repo] = ghSsh;
    const webUrl = `https://${host}/${owner}/${repo}`;
    return {
      forge: {
        provider: "github",
        host,
        ownerOrOrg: owner,
        repoName: repo,
        fullName: `${owner}/${repo}`,
        webUrl,
        cloneUrl: `${webUrl}.git`
      },
      targetKind: "repo"
    };
  }

  return null;
}

export function buildLocalForgeRef(repoPath: string): ForgeRepoRef {
  const repoName = path.basename(repoPath);
  return {
    provider: "local",
    host: "localhost",
    fullName: repoName,
    repoName,
    ownerOrOrg: "local",
    webUrl: "",
    cloneUrl: repoPath
  };
}

export async function detectRepoForge(repoPath: string): Promise<ForgeRepoRef> {
  const res = await runCmd("git", ["remote", "get-url", "origin"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    const parsed = parseForgeUrlOrRemote(res.stdout.trim());
    if (parsed) {
      return parsed.forge;
    }
  }
  return buildLocalForgeRef(repoPath);
}

/**
 * Cross-platform local workspace matcher: checks `cwd` first, then sibling
 * directories in `path.dirname(cwd)` and any user-configured `MOLECODE_SEARCH_DIRS`
 * (`path.delimiter`-separated) so already-cloned large repos (GitHub or Azure DevOps)
 * open instantaneously without re-cloning, with zero OS/machine hardcoding.
 */
export async function findMatchingLocalCheckout(
  targetForge: ForgeRepoRef,
  cwd: string
): Promise<string | null> {
  const candidateRoots = new Set<string>();
  candidateRoots.add(path.resolve(cwd));

  const parentDir = path.dirname(path.resolve(cwd));
  if (parentDir && parentDir !== path.resolve(cwd)) {
    try {
      const entries = fs.readdirSync(parentDir, { withFileTypes: true });
      for (const entry of entries.slice(0, 80)) {
        if (entry.isDirectory()) {
          candidateRoots.add(path.join(parentDir, entry.name));
        }
      }
    } catch {
      // Ignore unreadable parent directory
    }
  }

  if (process.env.MOLECODE_SEARCH_DIRS) {
    for (const root of process.env.MOLECODE_SEARCH_DIRS.split(path.delimiter)) {
      if (!root.trim()) continue;
      try {
        const resolved = path.resolve(root.trim());
        candidateRoots.add(resolved);
        for (const entry of fs.readdirSync(resolved, { withFileTypes: true }).slice(0, 80)) {
          if (entry.isDirectory()) {
            candidateRoots.add(path.join(resolved, entry.name));
          }
        }
      } catch {
        // Ignore invalid search dir
      }
    }
  }

  const targetKey = `${targetForge.provider}:${targetForge.fullName}`.toLowerCase();

  for (const dir of candidateRoots) {
    if (!fs.existsSync(path.join(dir, ".git"))) {
      continue;
    }
    const forge = await detectRepoForge(dir);
    const key = `${forge.provider}:${forge.fullName}`.toLowerCase();
    if (key === targetKey) {
      return dir;
    }
  }

  return null;
}

function getGitHubApiBase(host: string): string {
  return host.toLowerCase() === "github.com"
    ? "https://api.github.com"
    : `https://${host}/api/v3`;
}

function getAzdoApiBase(forge: ForgeRepoRef): string {
  const base = forge.orgUrl ?? `https://${forge.host}/${forge.ownerOrOrg}`;
  const projectPart = forge.project ? `/${encodeURIComponent(forge.project)}` : "";
  return `${base}${projectPart}/_apis/git/repositories/${encodeURIComponent(
    forge.repoName
  )}`;
}

export async function listForgeOpenPullRequests(
  repoPath: string,
  forge: ForgeRepoRef
): Promise<PullRequestSummary[]> {
  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      return [];
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    try {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${
        forge.ownerOrOrg
      }/${forge.repoName}/pulls?state=open&per_page=20`;
      const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "MoleCode/1.0"
      };
      if (auth.token) {
        headers.Authorization = `Bearer ${auth.token}`;
      }
      const resp = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (resp.ok) {
        const items = (await resp.json()) as Array<{
          number: number;
          title: string;
          user?: { login?: string };
          state: string;
          head: { ref: string; repo?: { full_name?: string } | null };
          base: { ref: string; repo?: { full_name?: string } | null };
          html_url: string;
        }>;
        return items.map((pr) => ({
          number: pr.number,
          title: pr.title,
          author: pr.user?.login ?? "unknown",
          state: pr.state.toUpperCase(),
          headRefName: pr.head.ref,
          // A deleted fork has no head repository: still not this one.
          crossRepository: !pr.head.repo?.full_name || pr.head.repo.full_name !== pr.base.repo?.full_name,
          baseRefName: pr.base.ref,
          url: pr.html_url
        }));
      }
    } catch {
      // Fall back to `gh` CLI below
    }

    const ghRes = await runCmd(
      "gh",
      [
        "pr",
        "list",
        "--repo",
        forge.host === "github.com"
          ? forge.fullName
          : `${forge.host}/${forge.fullName}`,
        "--state",
        "open",
        "--limit",
        "20",
        "--json",
        "number,title,author,state,headRefName,baseRefName,url,isCrossRepository"
      ],
      repoPath,
      8000
    );
    if (ghRes.code === 0 && ghRes.stdout.trim()) {
      try {
        const parsed = JSON.parse(ghRes.stdout) as Array<{
          number: number;
          title: string;
          author?: { login?: string };
          state: string;
          headRefName: string;
          baseRefName: string;
          isCrossRepository?: boolean;
          url: string;
        }>;
        return parsed.map((p) => ({
          number: p.number,
          title: p.title,
          author: p.author?.login ?? "unknown",
          state: p.state,
          headRefName: p.headRefName,
          crossRepository: p.isCrossRepository,
          baseRefName: p.baseRefName,
          url: p.url
        }));
      } catch {
        return [];
      }
    }
    return [];
  }

  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      return [];
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      try {
        const apiUrl = `${getAzdoApiBase(
          forge
        )}/pullrequests?searchCriteria.status=active&$top=20&api-version=7.1`;
        const resp = await fetch(apiUrl, {
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "MoleCode/1.0"
          },
          signal: AbortSignal.timeout(8000)
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            value?: Array<{
              pullRequestId: number;
              title: string;
              status: string;
              createdBy?: { displayName?: string; uniqueName?: string };
              sourceRefName: string;
              forkSource?: unknown;
              targetRefName: string;
            }>;
          };
          return (data.value ?? []).map((pr) => ({
            number: pr.pullRequestId,
            title: pr.title,
            author:
              pr.createdBy?.displayName ?? pr.createdBy?.uniqueName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            crossRepository: Boolean(pr.forkSource),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`
          }));
        }
      } catch {
        // Fall back to `az repos pr list` if installed
      }
    }

    if (forge.orgUrl && forge.project) {
      const azRes = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "list",
          "--org",
          forge.orgUrl,
          "--project",
          forge.project,
          "--repository",
          forge.repoName,
          "--status",
          "active",
          "-o",
          "json"
        ],
        repoPath,
        10000
      );
      if (azRes.code === 0 && azRes.stdout.trim()) {
        try {
          const list = JSON.parse(azRes.stdout) as Array<{
            pullRequestId: number;
            title: string;
            status: string;
            createdBy?: { displayName?: string };
            sourceRefName: string;
            forkSource?: unknown;
            targetRefName: string;
          }>;
          return list.map((pr) => ({
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            crossRepository: Boolean(pr.forkSource),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`
          }));
        } catch {
          return [];
        }
      }
    }
  }

  return [];
}

export async function fetchForgePullRequestMetadata(
  repoPath: string,
  forge: ForgeRepoRef,
  prNumber: number
): Promise<PullRequestSummary | undefined> {
  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      return undefined;
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    try {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${
        forge.ownerOrOrg
      }/${forge.repoName}/pulls/${prNumber}`;
      const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "MoleCode/1.0"
      };
      if (auth.token) {
        headers.Authorization = `Bearer ${auth.token}`;
      }
      const resp = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (resp.ok) {
        const pr = (await resp.json()) as {
          number: number;
          title: string;
          user?: { login?: string };
          state: string;
          head: { ref: string; repo?: { full_name?: string } | null };
          base: { ref: string; repo?: { full_name?: string } | null };
          html_url: string;
          additions?: number;
          deletions?: number;
          body?: string;
        };
        return {
          number: pr.number,
          title: pr.title,
          author: pr.user?.login ?? "unknown",
          state: pr.state.toUpperCase(),
          headRefName: pr.head.ref,
          // A deleted fork has no head repository: still not this one.
          crossRepository: !pr.head.repo?.full_name || pr.head.repo.full_name !== pr.base.repo?.full_name,
          baseRefName: pr.base.ref,
          url: pr.html_url,
          additions: pr.additions,
          deletions: pr.deletions,
          body: pr.body ?? undefined
        };
      }
    } catch {
      // Fall back to gh CLI
    }

    const ghArgs = [
      "pr",
      "view",
      String(prNumber),
      "--repo",
      forge.host === "github.com"
        ? forge.fullName
        : `${forge.host}/${forge.fullName}`,
      "--json",
      "number,title,author,state,headRefName,baseRefName,url,additions,deletions,body,isCrossRepository"
    ];
    const ghRes = await runCmd("gh", ghArgs, repoPath, 10000);
    if (ghRes.code === 0 && ghRes.stdout.trim()) {
      try {
        const p = JSON.parse(ghRes.stdout) as {
          number: number;
          title: string;
          author?: { login?: string };
          state: string;
          headRefName: string;
          baseRefName: string;
          isCrossRepository?: boolean;
          url: string;
          additions?: number;
          deletions?: number;
          body?: string;
        };
        return {
          number: p.number,
          title: p.title,
          author: p.author?.login ?? "unknown",
          state: p.state,
          headRefName: p.headRefName,
          crossRepository: p.isCrossRepository,
          baseRefName: p.baseRefName,
          url: p.url,
          additions: p.additions,
          deletions: p.deletions,
          body: p.body
        };
      } catch {
        return undefined;
      }
    }
  }

  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      return undefined;
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      try {
        const apiUrl = `${getAzdoApiBase(
          forge
        )}/pullrequests/${prNumber}?api-version=7.1`;
        const resp = await fetch(apiUrl, {
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "MoleCode/1.0"
          },
          signal: AbortSignal.timeout(8000)
        });
        if (resp.ok) {
          const pr = (await resp.json()) as {
            pullRequestId: number;
            title: string;
            status: string;
            description?: string;
            createdBy?: { displayName?: string; uniqueName?: string };
            sourceRefName: string;
            forkSource?: unknown;
            targetRefName: string;
          };
          return {
            number: pr.pullRequestId,
            title: pr.title,
            author:
              pr.createdBy?.displayName ?? pr.createdBy?.uniqueName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            crossRepository: Boolean(pr.forkSource),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`,
            body: pr.description
          };
        }
      } catch {
        // Fall back to az repos pr show
      }
    }

    if (forge.orgUrl) {
      const azRes = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "show",
          "--id",
          String(prNumber),
          "--org",
          forge.orgUrl,
          "-o",
          "json"
        ],
        repoPath,
        10000
      );
      if (azRes.code === 0 && azRes.stdout.trim()) {
        try {
          const pr = JSON.parse(azRes.stdout) as {
            pullRequestId: number;
            title: string;
            status: string;
            description?: string;
            createdBy?: { displayName?: string };
            sourceRefName: string;
            forkSource?: unknown;
            targetRefName: string;
          };
          return {
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            crossRepository: Boolean(pr.forkSource),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`,
            body: pr.description
          };
        } catch {
          return undefined;
        }
      }
    }
  }

  return undefined;
}

export async function createForgePullRequest(
  input: CreatePullRequestInput
): Promise<{ number: number; url: string }> {
  const { repoPath, forge, sourceBranch, targetBranch, title, body } = input;

  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      throw new Error("GitHub is disconnected. Reconnect in MoleCode before creating a PR.");
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    if (auth.token) {
      try {
        const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${
          forge.ownerOrOrg
        }/${forge.repoName}/pulls`;
        const resp = await fetch(apiUrl, {
          method: "POST",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${auth.token}`,
            "Content-Type": "application/json",
            "User-Agent": "MoleCode/1.0"
          },
          body: JSON.stringify({
            title,
            head: sourceBranch,
            base: targetBranch,
            body
          }),
          signal: AbortSignal.timeout(15000)
        });
        if (resp.ok) {
          const created = (await resp.json()) as {
            number: number;
            html_url: string;
          };
          return { number: created.number, url: created.html_url };
        }
      } catch {
        // Fallback to gh CLI below
      }
    }

    const ghCreate = await runCmd(
      "gh",
      [
        "pr",
        "create",
        "--head",
        sourceBranch,
        "--base",
        targetBranch,
        "--title",
        title,
        "--body",
        body
      ],
      repoPath,
      20000
    );
    if (ghCreate.code === 0 && ghCreate.stdout.trim()) {
      const url = ghCreate.stdout.trim().split(/\r?\n/).pop()!.trim();
      const numMatch = url.match(/\/pull\/(\d+)/);
      return {
        number: numMatch ? Number.parseInt(numMatch[1], 10) : 1,
        url
      };
    }
    throw new Error(
      `Failed to create GitHub PR: ${
        ghCreate.stderr || "Configure GITHUB_TOKEN or authenticate git/gh."
      }`
    );
  }

  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      throw new Error(
        "Azure DevOps is disconnected. Reconnect in MoleCode before creating a PR."
      );
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      const apiUrl = `${getAzdoApiBase(forge)}/pullrequests?api-version=7.1`;
      const resp = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: auth.header,
          "Content-Type": "application/json",
          "User-Agent": "MoleCode/1.0"
        },
        body: JSON.stringify({
          sourceRefName: sourceBranch.startsWith("refs/heads/")
            ? sourceBranch
            : `refs/heads/${sourceBranch}`,
          targetRefName: targetBranch.startsWith("refs/heads/")
            ? targetBranch
            : `refs/heads/${targetBranch}`,
          title,
          description: body
        }),
        signal: AbortSignal.timeout(15000)
      });
      if (resp.ok) {
        const created = (await resp.json()) as { pullRequestId: number };
        return {
          number: created.pullRequestId,
          url: `${forge.webUrl}/pullrequest/${created.pullRequestId}`
        };
      }
    }

    if (forge.orgUrl && forge.project) {
      const azCreate = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "create",
          "--org",
          forge.orgUrl,
          "--project",
          forge.project,
          "--repository",
          forge.repoName,
          "--source-branch",
          sourceBranch,
          "--target-branch",
          targetBranch,
          "--title",
          title,
          "--description",
          body,
          "-o",
          "json"
        ],
        repoPath,
        20000
      );
      if (azCreate.code === 0 && azCreate.stdout.trim()) {
        const parsed = JSON.parse(azCreate.stdout) as { pullRequestId: number };
        return {
          number: parsed.pullRequestId,
          url: `${forge.webUrl}/pullrequest/${parsed.pullRequestId}`
        };
      }
    }

    throw new Error(
      "Failed to create Azure DevOps PR. Authenticate Git Credential Manager or set AZURE_DEVOPS_EXT_PAT."
    );
  }

  throw new Error("Cannot create a remote Pull Request on a local-only repository without an origin remote.");
}

export async function mergeForgePullRequest(params: {
  repoPath: string;
  forge: ForgeRepoRef;
  prNumber: number;
  mergeMethod?: "squash" | "merge" | "rebase";
}): Promise<{ merged: boolean; message: string }> {
  const { repoPath, forge, prNumber, mergeMethod = "squash" } = params;

  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      throw new Error("GitHub is disconnected. Reconnect in MoleCode before merging a PR.");
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    if (auth.token) {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${
        forge.ownerOrOrg
      }/${forge.repoName}/pulls/${prNumber}/merge`;
      const resp = await fetch(apiUrl, {
        method: "PUT",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json",
          "User-Agent": "MoleCode/1.0"
        },
        body: JSON.stringify({ merge_method: mergeMethod }),
        signal: AbortSignal.timeout(15000)
      });
      if (resp.ok) {
        return {
          merged: true,
          message: `Merged GitHub PR #${prNumber} (${mergeMethod}).`
        };
      }
      const errText = await resp.text();
      throw new Error(`GitHub merge refused (HTTP ${resp.status}): ${errText.slice(0, 180)}`);
    }

    const flag =
      mergeMethod === "rebase"
        ? "--rebase"
        : mergeMethod === "merge"
          ? "--merge"
          : "--squash";
    const ghMerge = await runCmd(
      "gh",
      ["pr", "merge", String(prNumber), flag],
      repoPath,
      20000
    );
    if (ghMerge.code === 0) {
      return {
        merged: true,
        message: `Merged GitHub PR #${prNumber} via gh CLI.`
      };
    }
    throw new Error(
      `Failed to merge GitHub PR #${prNumber}: ${ghMerge.stderr || "Authentication required."}`
    );
  }

  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      throw new Error(
        "Azure DevOps is disconnected. Reconnect in MoleCode before merging a PR."
      );
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      const prApiUrl = `${getAzdoApiBase(forge)}/pullrequests/${prNumber}?api-version=7.1`;
      const getResp = await fetch(prApiUrl, {
        headers: {
          Accept: "application/json",
          Authorization: auth.header,
          "User-Agent": "MoleCode/1.0"
        },
        signal: AbortSignal.timeout(10000)
      });
      if (!getResp.ok) {
        throw new Error(`Unable to read Azure DevOps PR #${prNumber} (HTTP ${getResp.status}).`);
      }
      const prInfo = (await getResp.json()) as {
        lastMergeSourceCommit?: { commitId?: string };
      };
      const mergeStrategy =
        mergeMethod === "rebase"
          ? "rebase"
          : mergeMethod === "merge"
            ? "noFastForward"
            : "squash";
      const patchResp = await fetch(prApiUrl, {
        method: "PATCH",
        headers: {
          Accept: "application/json",
          Authorization: auth.header,
          "Content-Type": "application/json",
          "User-Agent": "MoleCode/1.0"
        },
        body: JSON.stringify({
          status: "completed",
          lastMergeSourceCommit: prInfo.lastMergeSourceCommit,
          completionOptions: {
            mergeStrategy
          }
        }),
        signal: AbortSignal.timeout(15000)
      });
      if (patchResp.ok) {
        return {
          merged: true,
          message: `Completed Azure DevOps PR #${prNumber} (${mergeMethod}).`
        };
      }
      const errText = await patchResp.text();
      throw new Error(`Azure DevOps merge refused (HTTP ${patchResp.status}): ${errText.slice(0, 180)}`);
    }

    if (forge.orgUrl) {
      const azMerge = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "update",
          "--id",
          String(prNumber),
          "--org",
          forge.orgUrl,
          "--status",
          "completed",
          "-o",
          "json"
        ],
        repoPath,
        20000
      );
      if (azMerge.code === 0) {
        return {
          merged: true,
          message: `Completed Azure DevOps PR #${prNumber}.`
        };
      }
    }
    throw new Error("Azure DevOps authentication required to complete PR.");
  }

  throw new Error("Repository has no connected GitHub or Azure DevOps remote.");
}

const CONNECTED_ACCOUNTS_CACHE_TTL_MS = 30_000;

let connectedAccountsCache: {
  key: string;
  expiresAt: number;
  payload: AuthStatusPayload;
} | null = null;

export function invalidateConnectedAccountsCache(): void {
  connectedAccountsCache = null;
}

export function normalizeGitHubHost(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).host;
    } catch {
      // Fall through to string cleanup
    }
  }
  return trimmed.replace(/^https?:\/\//i, "").replace(/\/+.*$/, "").trim();
}

export function normalizeAzdoOrgUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return undefined;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    const parsed = parseForgeUrlOrRemote(trimmed);
    if (parsed?.forge.provider === "azdo" && parsed.forge.orgUrl) {
      return parsed.forge.orgUrl.replace(/\/+$/, "");
    }
    return trimmed;
  }
  const slug = trimmed.replace(/^\/+|\/+$/g, "");
  if (!slug) {
    return undefined;
  }
  return `https://dev.azure.com/${encodeURIComponent(slug)}`;
}

function parseAzdoHostAndOrgPath(
  orgUrl: string | undefined,
  repoForge: ForgeRepoRef | undefined
): { host: string; orgPath: string } {
  if (orgUrl) {
    try {
      const parsed = new URL(orgUrl);
      const firstSeg = parsed.pathname
        .replace(/^\/+|\/+$/g, "")
        .split("/")[0];
      return {
        host: parsed.hostname,
        orgPath: firstSeg ? decodeURIComponent(firstSeg) : ""
      };
    } catch {
      // Ignore malformed URL and fall back below
    }
  }
  if (repoForge?.provider === "azdo") {
    return {
      host: repoForge.host || "dev.azure.com",
      orgPath: repoForge.ownerOrOrg || ""
    };
  }
  return { host: "dev.azure.com", orgPath: "" };
}

function escapeSvgText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildFallbackAvatarUrl(name?: string, email?: string): string | undefined {
  const cleanEmail = email?.trim().toLowerCase();
  if (cleanEmail && cleanEmail.includes("@")) {
    const md5 = crypto.createHash("md5").update(cleanEmail).digest("hex");
    return `https://www.gravatar.com/avatar/${md5}?s=80&d=identicon`;
  }
  const cleanName = name?.trim();
  if (!cleanName) {
    return undefined;
  }
  const parts = cleanName.split(/[\s._@-]+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : cleanName.slice(0, 2).toUpperCase();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">` +
    `<rect width="80" height="80" rx="40" fill="#2563eb"/>` +
    `<text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" ` +
    `font-family="system-ui,sans-serif" font-size="30" font-weight="600">${escapeSvgText(initials)}</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function readGitUserIdentity(
  cwd: string
): Promise<{ name?: string; email?: string }> {
  const [nameRes, emailRes] = await Promise.all([
    runCmd("git", ["config", "user.name"], cwd, 2000),
    runCmd("git", ["config", "user.email"], cwd, 2000)
  ]);
  const name = nameRes.code === 0 ? nameRes.stdout.trim() : "";
  const email = emailRes.code === 0 ? emailRes.stdout.trim() : "";
  return {
    ...(name ? { name } : {}),
    ...(email ? { email } : {})
  };
}

async function resolveGitHubConnectedProfile(params: {
  cwd: string;
  repoForge: ForgeRepoRef;
  settings: ProviderMoleCodeSettings;
  hasExplicitSettings: boolean;
  fetchFn: typeof fetch;
  hasCustomFetch: boolean;
}): Promise<ConnectedAccountProfile> {
  const {
    cwd,
    repoForge,
    settings,
    hasExplicitSettings,
    fetchFn,
    hasCustomFetch
  } = params;

  const forgesRec = settings.forges as Record<string, unknown>;
  const configuredHost = normalizeGitHubHost(
    (typeof forgesRec.githubHost === "string"
      ? forgesRec.githubHost
      : undefined) ?? settings.forges.githubEnterpriseHost
  );
  const repoHost =
    repoForge.provider === "github" ? normalizeGitHubHost(repoForge.host) : "";
  const githubHost = configuredHost || repoHost || "github.com";

  if (settings.forges.disconnectedProviders?.github === true) {
    return {
      provider: "github",
      connected: false,
      disconnectedByUser: true,
      authSource: "signed-out",
      hostOrOrg: githubHost
    };
  }

  const storedToken = hasExplicitSettings
    ? settings.forges.githubToken?.trim()
    : readStoredTokens().githubToken?.trim();

  const auth =
    hasExplicitSettings && storedToken
      ? { token: storedToken, source: "env" as const }
      : await resolveGitHubAuth(githubHost, cwd);

  if (auth.source === "unauthenticated") {
    return {
      provider: "github",
      connected: false,
      disconnectedByUser: false,
      hostOrOrg: githubHost,
      authSource: "unauthenticated"
    };
  }

  const authSource =
    auth.source === "env"
      ? storedToken
        ? "token"
        : "env"
      : auth.source;

  let apiUnreachable = false;
  if (auth.token) {
    try {
      const resp = await fetchFn(`${getGitHubApiBase(githubHost)}/user`, {
        method: "GET",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${auth.token}`,
          "User-Agent": "MoleCode/1.0",
          "X-GitHub-Api-Version": "2022-11-28"
        },
        signal: AbortSignal.timeout(4500)
      });
      if (resp.ok) {
        const user = (await resp.json()) as {
          login?: string;
          name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          html_url?: string | null;
        };
        if (user.login) {
          const avatarUrl =
            user.avatar_url || `https://github.com/${user.login}.png?size=80`;
          const profileUrl =
            user.html_url || `https://${githubHost}/${user.login}`;
          return {
            provider: "github",
            connected: true,
            disconnectedByUser: false,
            login: user.login,
            ...(user.name ? { name: user.name } : {}),
            ...(user.email ? { email: user.email } : {}),
            avatarUrl,
            profileUrl,
            hostOrOrg: githubHost,
            authSource
          };
        }
      }
    } catch {
      apiUnreachable = true;
    }
  }

  const shouldTryGhCli =
    !hasCustomFetch &&
    (apiUnreachable || auth.source === "gh-cli" || !auth.token);

  if (shouldTryGhCli) {
    const ghArgs =
      githubHost.toLowerCase() === "github.com"
        ? [
            "api",
            "user",
            "--jq",
            "{login:.login,name:.name,email:.email,avatarUrl:.avatar_url,profileUrl:.html_url}"
          ]
        : [
            "api",
            "--hostname",
            githubHost,
            "user",
            "--jq",
            "{login:.login,name:.name,email:.email,avatarUrl:.avatar_url,profileUrl:.html_url}"
          ];
    const ghUserRes = await runCmd("gh", ghArgs, cwd, 3500);
    if (ghUserRes.code === 0 && ghUserRes.stdout.trim()) {
      try {
        const parsed = JSON.parse(ghUserRes.stdout) as {
          login?: string;
          name?: string | null;
          email?: string | null;
          avatarUrl?: string | null;
          profileUrl?: string | null;
        };
        if (parsed.login) {
          const avatarUrl =
            parsed.avatarUrl || `https://github.com/${parsed.login}.png?size=80`;
          const profileUrl =
            parsed.profileUrl || `https://${githubHost}/${parsed.login}`;
          return {
            provider: "github",
            connected: true,
            disconnectedByUser: false,
            login: parsed.login,
            ...(parsed.name ? { name: parsed.name } : {}),
            ...(parsed.email ? { email: parsed.email } : {}),
            avatarUrl,
            profileUrl,
            hostOrOrg: githubHost,
            authSource
          };
        }
      } catch {
        // Fall through to git config identity
      }
    }
  }

  const gitUser = await readGitUserIdentity(cwd);
  const fallbackLogin =
    gitUser.name || (gitUser.email ? gitUser.email.split("@")[0] : undefined);
  const fallbackAvatar = buildFallbackAvatarUrl(gitUser.name, gitUser.email);

  return {
    provider: "github",
    connected: true,
    disconnectedByUser: false,
    ...(fallbackLogin ? { login: fallbackLogin } : {}),
    ...(gitUser.name ? { name: gitUser.name } : {}),
    ...(gitUser.email ? { email: gitUser.email } : {}),
    ...(fallbackAvatar ? { avatarUrl: fallbackAvatar } : {}),
    hostOrOrg: githubHost,
    authSource
  };
}

async function resolveAzdoConnectedProfile(params: {
  cwd: string;
  repoForge: ForgeRepoRef;
  settings: ProviderMoleCodeSettings;
  hasExplicitSettings: boolean;
  fetchFn: typeof fetch;
}): Promise<ConnectedAccountProfile> {
  const { cwd, repoForge, settings, hasExplicitSettings, fetchFn } = params;

  const forgesRec = settings.forges as Record<string, unknown>;
  const configuredOrgRaw =
    (typeof forgesRec.azureDevOpsOrgUrl === "string"
      ? forgesRec.azureDevOpsOrgUrl
      : undefined) ?? settings.forges.azureDevOpsDefaultOrgUrl;
  const repoOrgUrl =
    repoForge.provider === "azdo" ? repoForge.orgUrl : undefined;
  const azdoOrgUrl =
    normalizeAzdoOrgUrl(configuredOrgRaw) ?? normalizeAzdoOrgUrl(repoOrgUrl);

  if (settings.forges.disconnectedProviders?.azdo === true) {
    return {
      provider: "azdo",
      connected: false,
      disconnectedByUser: true,
      authSource: "signed-out",
      ...(azdoOrgUrl ? { hostOrOrg: azdoOrgUrl } : {})
    };
  }

  const { host: azHost, orgPath: azOrgPath } = parseAzdoHostAndOrgPath(
    azdoOrgUrl,
    repoForge
  );
  const storedPat = hasExplicitSettings
    ? settings.forges.azureDevOpsPat?.trim()
    : readStoredTokens().azdoToken?.trim();

  const auth =
    hasExplicitSettings && storedPat
      ? {
          header: `Basic ${Buffer.from(`:${storedPat}`).toString("base64")}`,
          source: "env" as const
        }
      : await resolveAzdoAuth(azHost, azOrgPath, cwd);

  if (auth.source === "unauthenticated") {
    return {
      provider: "azdo",
      connected: false,
      disconnectedByUser: false,
      ...(azdoOrgUrl ? { hostOrOrg: azdoOrgUrl } : {}),
      authSource: "unauthenticated"
    };
  }

  const authSource =
    auth.source === "env"
      ? storedPat
        ? "token"
        : "env"
      : auth.source;

  if (auth.header && azdoOrgUrl) {
    const cleanOrgUrl = azdoOrgUrl.replace(/\/+$/, "");
    try {
      const resp = await fetchFn(
        `${cleanOrgUrl}/_apis/connectionData?api-version=7.1-preview`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "MoleCode/1.0"
          },
          signal: AbortSignal.timeout(4500)
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          authenticatedUser?: {
            providerDisplayName?: string;
            customDisplayName?: string;
            avatarUrl?: string;
            _links?: { avatar?: { href?: string } };
            properties?: {
              Account?: { $value?: string } | string;
            };
          };
        };
        const au = data.authenticatedUser;
        const name =
          au?.providerDisplayName || au?.customDisplayName || undefined;
        const accountValue =
          typeof au?.properties?.Account === "string"
            ? au.properties.Account
            : au?.properties?.Account?.$value;
        const email =
          accountValue && accountValue.includes("@")
            ? accountValue
            : undefined;
        const login = accountValue || name || undefined;
        const directAvatar = au?.avatarUrl || au?._links?.avatar?.href;
        const avatarUrl =
          directAvatar || buildFallbackAvatarUrl(name ?? login, email);

        if (login || name) {
          return {
            provider: "azdo",
            connected: true,
            disconnectedByUser: false,
            ...(login ? { login } : {}),
            ...(name ? { name } : {}),
            ...(email ? { email } : {}),
            ...(avatarUrl ? { avatarUrl } : {}),
            profileUrl: cleanOrgUrl,
            hostOrOrg: cleanOrgUrl,
            authSource
          };
        }
      }
    } catch {
      // Fall through to git config fallback when offline or unreachable
    }
  }

  const gitUser = await readGitUserIdentity(cwd);
  const fallbackLogin = gitUser.email || gitUser.name;
  const fallbackAvatar = buildFallbackAvatarUrl(gitUser.name, gitUser.email);

  return {
    provider: "azdo",
    connected: true,
    disconnectedByUser: false,
    ...(fallbackLogin ? { login: fallbackLogin } : {}),
    ...(gitUser.name ? { name: gitUser.name } : {}),
    ...(gitUser.email ? { email: gitUser.email } : {}),
    ...(fallbackAvatar ? { avatarUrl: fallbackAvatar } : {}),
    ...(azdoOrgUrl
      ? {
          profileUrl: azdoOrgUrl.replace(/\/+$/, ""),
          hostOrOrg: azdoOrgUrl.replace(/\/+$/, "")
        }
      : {}),
    authSource
  };
}

export async function resolveConnectedAccounts(
  cwdOrOptions?: string | ResolveConnectedAccountsOptions,
  maybeOptions?: ResolveConnectedAccountsOptions
): Promise<AuthStatusPayload> {
  const opts: ResolveConnectedAccountsOptions =
    typeof cwdOrOptions === "string"
      ? { ...maybeOptions, cwd: cwdOrOptions }
      : (cwdOrOptions ?? {});

  const cwd = opts.cwd ?? process.cwd();
  const hasExplicitSettings = opts.settings !== undefined;
  const hasCustomFetch = opts.fetchImpl !== undefined;
  const settings = opts.settings ?? loadProviderSettings();
  const fetchFn = opts.fetchImpl ?? fetch;
  const repoForge = opts.forge ?? (await detectRepoForge(cwd));

  const cacheKey = [
    getSettingsFilePath(),
    String(getSettingsRevision()),
    cwd,
    repoForge.provider,
    repoForge.host,
    repoForge.orgUrl ?? "",
    String(Boolean(settings.forges.disconnectedProviders?.github)),
    String(Boolean(settings.forges.disconnectedProviders?.azdo))
  ].join("|");

  const canUseCache =
    !opts.forceRefresh &&
    !hasExplicitSettings &&
    !hasCustomFetch &&
    connectedAccountsCache !== null &&
    connectedAccountsCache.key === cacheKey &&
    Date.now() < connectedAccountsCache.expiresAt;

  if (canUseCache && connectedAccountsCache) {
    return connectedAccountsCache.payload;
  }

  const [github, azdo] = await Promise.all([
    resolveGitHubConnectedProfile({
      cwd,
      repoForge,
      settings,
      hasExplicitSettings,
      fetchFn,
      hasCustomFetch
    }),
    resolveAzdoConnectedProfile({
      cwd,
      repoForge,
      settings,
      hasExplicitSettings,
      fetchFn
    })
  ]);

  const payload: AuthStatusPayload = {
    github,
    azdo,
    checkedAt: new Date().toISOString()
  };

  if (!hasExplicitSettings && !hasCustomFetch) {
    connectedAccountsCache = {
      key: cacheKey,
      expiresAt: Date.now() + CONNECTED_ACCOUNTS_CACHE_TTL_MS,
      payload
    };
  }

  return payload;
}

export function startForgeWebLogin(params: {
  provider: "github" | "azdo";
  hostOrOrg?: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}): { webFlowStarted: boolean; message: string } {
  const binary = params.provider === "github" ? "gh" : "az";
  const resolved = resolveExecutableInPath(binary, {
    ...(params.env ? { env: params.env } : {})
  });
  if (!resolved) {
    const cliLabel =
      params.provider === "github" ? "GitHub CLI (gh)" : "Azure CLI (az)";
    return {
      webFlowStarted: false,
      message: `${cliLabel} is not installed. Install ${binary} or sign in with a Personal Access Token.`
    };
  }

  const githubHost = normalizeGitHubHost(params.hostOrOrg) || "github.com";
  const args =
    params.provider === "github"
      ? ["auth", "login", "--web", "-h", githubHost]
      : ["login"];

  let spawnFile = resolved;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;

  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolved)) {
    const comSpec = process.env.ComSpec ?? process.env.COMSPEC ?? "cmd.exe";
    const escaped = [resolved, ...args].map((arg) =>
      `"${arg.replace(/"/g, '\\"')}"`.replace(/[()%!^"<>&|]/g, "^$&")
    );
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${escaped.join(" ")}"`];
    windowsVerbatimArguments = true;
  }

  try {
    const child = spawn(spawnFile, spawnArgs, {
      cwd: params.cwd ?? process.cwd(),
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      windowsVerbatimArguments
    });
    child.on("error", () => {
      // Ignore background spawn error after launch
    });
    child.unref();
    const targetDesc =
      params.provider === "github" ? githubHost : "Azure DevOps";
    return {
      webFlowStarted: true,
      message: `Opened browser sign-in flow for ${targetDesc}. Complete sign-in in your browser.`
    };
  } catch (err) {
    return {
      webFlowStarted: false,
      message:
        err instanceof Error
          ? err.message
          : `Failed to start ${binary} browser login.`
    };
  }
}
