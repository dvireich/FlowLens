import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { isLanguagePreference } from "../i18n/languages.js";
import type { RecentTarget } from "../core/types.js";
import type {
  AiProviderKind,
  DeepPartial,
  EnvironmentCapabilities,
  MoleCodeSettings,
} from "./types.js";

export const MASKED_SECRET = "********";

const VALID_AI_PROVIDERS = new Set<AiProviderKind>([
  "auto",
  "copilot",
  "claude",
  "codex",
  "gemini-cli",
  "cursor",
  "aider",
  "openai",
  "anthropic",
  "gemini",
  "ollama",
  "custom-cli",
]);

const VALID_THEMES = new Set(["system", "dark", "light"] as const);

let settingsRevision = 0;

export function getSettingsRevision(): number {
  return settingsRevision;
}

export interface SettingsStoreOptions {
  settingsPath?: string;
  homeDir?: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
}

export function createDefaultSettings(): MoleCodeSettings {
  return {
    ai: {
      understandingProvider: "auto",
      agentProvider: "auto",
      openai: {
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4.1",
      },
      ollama: {
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "qwen2.5-coder:latest",
      },
      anthropic: {
        baseUrl: "https://api.anthropic.com",
        model: "claude-sonnet-4-5",
      },
      gemini: {
        model: "gemini-2.5-pro",
      },
      customCli: {
        name: "",
        promptCommand: "",
        agentCommand: "",
      },
    },
    forges: {
      disconnectedProviders: {
        github: false,
        azdo: false,
      },
      createPrAsDraft: false,
      branchPrefix: "molecode/",
      enableAzureDevOpsMcp: true,
    },
    preferences: {
      language: "auto",
      theme: "dark",
      autoRefreshWatcher: true,
    },
  };
}

export function resolveHomeDirectory(options?: SettingsStoreOptions): string {
  const env = options?.env ?? process.env;
  if (options?.homeDir) {
    return options.homeDir;
  }
  if (env.MOLECODE_HOME && env.MOLECODE_HOME.trim().length > 0) {
    return env.MOLECODE_HOME.trim();
  }
  return os.homedir();
}

export function getSettingsFilePath(options?: SettingsStoreOptions): string {
  const env = options?.env ?? process.env;
  if (options?.settingsPath) {
    return options.settingsPath;
  }
  if (env.MOLECODE_SETTINGS_PATH && env.MOLECODE_SETTINGS_PATH.trim().length > 0) {
    return env.MOLECODE_SETTINGS_PATH.trim();
  }
  const homeDir = resolveHomeDirectory(options);
  return path.join(homeDir, ".molecode", "settings.json");
}

function resolveSecretUpdate(
  incoming: string | null | undefined,
  existing: string | undefined
): string | undefined {
  if (incoming === undefined || incoming === MASKED_SECRET) {
    return existing;
  }
  if (incoming === null) {
    return undefined;
  }
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveOptionalString(
  incoming: string | null | undefined,
  existing: string | undefined
): string | undefined {
  if (incoming === undefined) {
    return existing;
  }
  if (incoming === null) {
    return undefined;
  }
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeProvider(
  value: unknown,
  fallback: AiProviderKind
): AiProviderKind {
  if (typeof value === "string" && VALID_AI_PROVIDERS.has(value as AiProviderKind)) {
    return value as AiProviderKind;
  }
  return fallback;
}

function normalizeDisconnectedProviders(
  incoming: DeepPartial<{ github?: boolean; azdo?: boolean }> | null | undefined,
  existing: { github?: boolean; azdo?: boolean } | undefined
): { github: boolean; azdo: boolean } {
  if (incoming === null) {
    return { github: false, azdo: false };
  }
  const baseGithub = Boolean(existing?.github);
  const baseAzdo = Boolean(existing?.azdo);
  if (!incoming || typeof incoming !== "object") {
    return { github: baseGithub, azdo: baseAzdo };
  }
  const github =
    typeof incoming.github === "boolean"
      ? incoming.github
      : incoming.github === null
        ? false
        : baseGithub;
  const azdo =
    typeof incoming.azdo === "boolean"
      ? incoming.azdo
      : incoming.azdo === null
        ? false
        : baseAzdo;
  return { github, azdo };
}

export function mergeSettings(
  current: MoleCodeSettings,
  partial?: DeepPartial<MoleCodeSettings>
): MoleCodeSettings {
  if (!partial) {
    return structuredClone(current);
  }

  const ai = partial.ai ?? {};
  const forges = partial.forges ?? {};
  const preferences = partial.preferences ?? {};

  const language = isLanguagePreference(preferences.language)
    ? preferences.language
    : current.preferences.language;

  const theme =
    typeof preferences.theme === "string" &&
    VALID_THEMES.has(preferences.theme as "system" | "dark" | "light")
      ? (preferences.theme as "system" | "dark" | "light")
      : current.preferences.theme;

  const openaiApiKey = resolveSecretUpdate(
    ai.openai?.apiKey,
    current.ai.openai.apiKey
  );
  const anthropicApiKey = resolveSecretUpdate(
    ai.anthropic?.apiKey,
    current.ai.anthropic.apiKey
  );
  const geminiApiKey = resolveSecretUpdate(
    ai.gemini?.apiKey,
    current.ai.gemini.apiKey
  );
  const geminiBaseUrl = resolveOptionalString(
    ai.gemini?.baseUrl,
    current.ai.gemini.baseUrl
  );
  const copilotModel = resolveOptionalString(
    ai.copilotModel,
    current.ai.copilotModel
  );
  const claudeModel = resolveOptionalString(
    ai.claudeModel,
    current.ai.claudeModel
  );

  const forgesRecord = forges as Record<string, unknown>;
  const githubToken = resolveSecretUpdate(
    forges.githubToken,
    current.forges.githubToken
  );
  const githubEnterpriseHostInput =
    forges.githubEnterpriseHost !== undefined
      ? forges.githubEnterpriseHost
      : (forgesRecord.githubHost as string | null | undefined);
  const githubEnterpriseHost = resolveOptionalString(
    githubEnterpriseHostInput,
    current.forges.githubEnterpriseHost
  );
  const azureDevOpsPat = resolveSecretUpdate(
    forges.azureDevOpsPat,
    current.forges.azureDevOpsPat
  );
  const azureDevOpsOrgInput =
    forges.azureDevOpsDefaultOrgUrl !== undefined
      ? forges.azureDevOpsDefaultOrgUrl
      : (forgesRecord.azureDevOpsOrgUrl as string | null | undefined);
  const azureDevOpsDefaultOrgUrl = resolveOptionalString(
    azureDevOpsOrgInput,
    current.forges.azureDevOpsDefaultOrgUrl
  );
  const disconnectedProviders = normalizeDisconnectedProviders(
    forges.disconnectedProviders,
    current.forges.disconnectedProviders
  );
  const recentTargets = Array.isArray(partial.recentTargets)
    ? normalizeRecentTargets(partial.recentTargets)
    : partial.recentTargets === null
      ? undefined
      : current.recentTargets;

  return {
    ai: {
      understandingProvider: normalizeProvider(
        ai.understandingProvider,
        current.ai.understandingProvider
      ),
      agentProvider: normalizeProvider(
        ai.agentProvider,
        current.ai.agentProvider
      ),
      ...(copilotModel ? { copilotModel } : {}),
      ...(claudeModel ? { claudeModel } : {}),
      openai: {
        baseUrl:
          typeof ai.openai?.baseUrl === "string" && ai.openai.baseUrl.trim().length > 0
            ? ai.openai.baseUrl.trim()
            : current.ai.openai.baseUrl,
        ...(openaiApiKey ? { apiKey: openaiApiKey } : {}),
        model:
          typeof ai.openai?.model === "string" && ai.openai.model.trim().length > 0
            ? ai.openai.model.trim()
            : current.ai.openai.model,
      },
      ollama: {
        baseUrl:
          typeof ai.ollama?.baseUrl === "string" && ai.ollama.baseUrl.trim().length > 0
            ? ai.ollama.baseUrl.trim()
            : current.ai.ollama.baseUrl,
        model:
          typeof ai.ollama?.model === "string" && ai.ollama.model.trim().length > 0
            ? ai.ollama.model.trim()
            : current.ai.ollama.model,
      },
      anthropic: {
        baseUrl:
          typeof ai.anthropic?.baseUrl === "string" && ai.anthropic.baseUrl.trim().length > 0
            ? ai.anthropic.baseUrl.trim()
            : current.ai.anthropic.baseUrl,
        ...(anthropicApiKey ? { apiKey: anthropicApiKey } : {}),
        model:
          typeof ai.anthropic?.model === "string" && ai.anthropic.model.trim().length > 0
            ? ai.anthropic.model.trim()
            : current.ai.anthropic.model,
      },
      gemini: {
        ...(geminiApiKey ? { apiKey: geminiApiKey } : {}),
        ...(geminiBaseUrl ? { baseUrl: geminiBaseUrl } : {}),
        model:
          typeof ai.gemini?.model === "string" && ai.gemini.model.trim().length > 0
            ? ai.gemini.model.trim()
            : current.ai.gemini.model,
      },
      customCli: {
        name:
          typeof ai.customCli?.name === "string"
            ? ai.customCli.name.trim()
            : current.ai.customCli.name,
        promptCommand:
          typeof ai.customCli?.promptCommand === "string"
            ? ai.customCli.promptCommand.trim()
            : current.ai.customCli.promptCommand,
        agentCommand:
          typeof ai.customCli?.agentCommand === "string"
            ? ai.customCli.agentCommand.trim()
            : current.ai.customCli.agentCommand,
      },
    },
    forges: {
      ...(githubToken ? { githubToken } : {}),
      ...(githubEnterpriseHost ? { githubEnterpriseHost } : {}),
      ...(azureDevOpsPat ? { azureDevOpsPat } : {}),
      ...(azureDevOpsDefaultOrgUrl ? { azureDevOpsDefaultOrgUrl } : {}),
      disconnectedProviders,
      createPrAsDraft:
        typeof forges.createPrAsDraft === "boolean"
          ? forges.createPrAsDraft
          : current.forges.createPrAsDraft,
      branchPrefix:
        typeof forges.branchPrefix === "string" && forges.branchPrefix.trim().length > 0
          ? forges.branchPrefix.trim()
          : current.forges.branchPrefix,
      enableAzureDevOpsMcp:
        typeof forges.enableAzureDevOpsMcp === "boolean"
          ? forges.enableAzureDevOpsMcp
          : current.forges.enableAzureDevOpsMcp,
    },
    preferences: {
      language,
      theme,
      autoRefreshWatcher:
        typeof preferences.autoRefreshWatcher === "boolean"
          ? preferences.autoRefreshWatcher
          : current.preferences.autoRefreshWatcher,
    },
    ...(recentTargets && recentTargets.length > 0 ? { recentTargets } : {}),
  };
}

/** Keeps the well-formed entries of a stored recent-targets list. */
function normalizeRecentTargets(value: unknown[]): RecentTarget[] {
  return value.filter((entry): entry is RecentTarget => {
    if (!entry || typeof entry !== "object") return false;
    const e = entry as Record<string, unknown>;
    return (
      typeof e.id === "string" &&
      typeof e.kind === "string" &&
      typeof e.label === "string" &&
      typeof e.repoPath === "string" &&
      typeof e.input === "string"
    );
  });
}

export function loadSettings(options?: SettingsStoreOptions): MoleCodeSettings {
  const defaults = createDefaultSettings();
  const filePath = getSettingsFilePath(options);

  if (!fs.existsSync(filePath)) {
    return defaults;
  }

  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as DeepPartial<MoleCodeSettings>;
    return mergeSettings(defaults, parsed);
  } catch {
    return defaults;
  }
}

export function saveSettings(
  partial: DeepPartial<MoleCodeSettings>,
  options?: SettingsStoreOptions
): MoleCodeSettings {
  const next = writeSettings(partial, options);
  settingsRevision += 1;
  return next;
}

/**
 * Stores the recent-targets list. It is history, not configuration: accounts and providers read
 * from the settings stay cached.
 */
export function saveRecentTargets(
  recentTargets: RecentTarget[],
  options?: SettingsStoreOptions
): RecentTarget[] {
  return writeSettings({ recentTargets }, options).recentTargets ?? [];
}

function writeSettings(
  partial: DeepPartial<MoleCodeSettings>,
  options?: SettingsStoreOptions
): MoleCodeSettings {
  const platform = options?.platform ?? process.platform;
  const filePath = getSettingsFilePath(options);
  const dirPath = path.dirname(filePath);
  const current = loadSettings(options);
  const next = mergeSettings(current, partial);

  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  if (platform !== "win32") {
    try {
      fs.chmodSync(dirPath, 0o700);
    } catch {
      // Ignore chmod errors on filesystems that do not support POSIX permissions.
    }
  }

  const tempFilePath = path.join(
    dirPath,
    `.settings.${process.pid}.${Date.now()}.${crypto.randomUUID()}.tmp`
  );
  const serialized = `${JSON.stringify(next, null, 2)}\n`;

  try {
    fs.writeFileSync(tempFilePath, serialized, { encoding: "utf8", mode: 0o600 });
    if (platform !== "win32") {
      fs.chmodSync(tempFilePath, 0o600);
    }

    let lastRenameErr: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fs.renameSync(tempFilePath, filePath);
        lastRenameErr = undefined;
        break;
      } catch (renameErr) {
        lastRenameErr = renameErr;
        const code =
          renameErr instanceof Error && "code" in renameErr
            ? (renameErr as NodeJS.ErrnoException).code
            : undefined;
        if (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY") {
          throw renameErr;
        }
      }
    }
    if (lastRenameErr) {
      throw lastRenameErr;
    }

    if (platform !== "win32") {
      fs.chmodSync(filePath, 0o600);
    }
  } catch (error) {
    if (fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
        // Best-effort cleanup of temp file.
      }
    }
    throw error;
  }

  return next;
}

export function maskSettingsSecrets(settings: MoleCodeSettings): MoleCodeSettings {
  const masked = structuredClone(settings);
  if (masked.ai.openai.apiKey) {
    masked.ai.openai.apiKey = MASKED_SECRET;
  }
  if (masked.ai.anthropic.apiKey) {
    masked.ai.anthropic.apiKey = MASKED_SECRET;
  }
  if (masked.ai.gemini.apiKey) {
    masked.ai.gemini.apiKey = MASKED_SECRET;
  }
  if (masked.forges.githubToken) {
    masked.forges.githubToken = MASKED_SECRET;
  }
  if (masked.forges.azureDevOpsPat) {
    masked.forges.azureDevOpsPat = MASKED_SECRET;
  }
  return masked;
}

export function getMaskedSettingsForClient(
  options?: SettingsStoreOptions
): MoleCodeSettings {
  return maskSettingsSecrets(loadSettings(options));
}

export function resolveExecutableInPath(
  binaryName: string,
  options?: { env?: NodeJS.ProcessEnv; platform?: NodeJS.Platform }
): string | undefined {
  const env = options?.env ?? process.env;
  const platform = options?.platform ?? process.platform;
  const rawPath = env.PATH ?? env.Path ?? env.path ?? "";
  if (!rawPath) {
    return undefined;
  }

  const pathDelimiter = platform === "win32" ? ";" : ":";
  const pathDirs = rawPath
    .split(pathDelimiter)
    .map((entry) => entry.trim().replace(/^"(.*)"$/, "$1"))
    .filter((entry) => entry.length > 0);

  const extensions: string[] = [];
  if (platform === "win32") {
    const rawPathExt = env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD;.PS1";
    const parsedExts = rawPathExt
      .split(";")
      .map((ext) => ext.trim())
      .filter((ext) => ext.length > 0);
    const lowerBinary = binaryName.toLowerCase();
    const alreadyHasKnownExt = parsedExts.some((ext) =>
      lowerBinary.endsWith(ext.toLowerCase())
    );
    if (alreadyHasKnownExt) {
      extensions.push("");
    } else {
      for (const ext of parsedExts) {
        extensions.push(ext.toLowerCase(), ext.toUpperCase());
      }
      extensions.push("");
    }
  } else {
    extensions.push("");
  }

  const uniqueExtensions = Array.from(new Set(extensions));

  for (const dir of pathDirs) {
    for (const ext of uniqueExtensions) {
      const candidate = path.join(dir, `${binaryName}${ext}`);
      try {
        const stat = fs.statSync(candidate);
        if (!stat.isFile()) {
          continue;
        }
        if (platform !== "win32") {
          fs.accessSync(candidate, fs.constants.X_OK);
        }
        return candidate;
      } catch {
        continue;
      }
    }
  }

  return undefined;
}

function hasMoleCodeMcpInRecord(mcpServers: unknown): boolean {
  if (!mcpServers || typeof mcpServers !== "object") {
    return false;
  }
  return Object.keys(mcpServers as Record<string, unknown>).some((serverName) =>
    serverName.toLowerCase().includes("molecode")
  );
}

function detectClaudeMcpConfigured(claudeConfigPath: string): boolean {
  if (!fs.existsSync(claudeConfigPath)) {
    return false;
  }
  try {
    const raw = fs.readFileSync(claudeConfigPath, "utf8");
    const parsed = JSON.parse(raw) as {
      mcpServers?: unknown;
      projects?: Record<string, { mcpServers?: unknown }>;
    };
    if (hasMoleCodeMcpInRecord(parsed.mcpServers)) {
      return true;
    }
    if (parsed.projects && typeof parsed.projects === "object") {
      for (const projectConfig of Object.values(parsed.projects)) {
        if (hasMoleCodeMcpInRecord(projectConfig?.mcpServers)) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function detectEnvironmentCapabilities(
  options?: SettingsStoreOptions
): EnvironmentCapabilities {
  const env = options?.env ?? process.env;
  const platform = options?.platform ?? process.platform;
  const homeDir = resolveHomeDirectory(options);

  const copilotPath = resolveExecutableInPath("copilot", { env, platform });
  const claudePath = resolveExecutableInPath("claude", { env, platform });
  const gitPath = resolveExecutableInPath("git", { env, platform });
  const ghPath = resolveExecutableInPath("gh", { env, platform });
  const azPath = resolveExecutableInPath("az", { env, platform });

  const copilotExtensionPath = path.join(
    homeDir,
    ".copilot",
    "extensions",
    "molecode",
    "extension.mjs"
  );
  const copilotExtensionInstalled = fs.existsSync(copilotExtensionPath);

  const claudeConfigPath = path.join(homeDir, ".claude.json");
  const claudeMcpConfigured = detectClaudeMcpConfigured(claudeConfigPath);

  const hasNonEmptyEnv = (key: string): boolean =>
    typeof env[key] === "string" && env[key]!.trim().length > 0;

  return {
    platform,
    binaries: {
      copilot: Boolean(copilotPath),
      claude: Boolean(claudePath),
      git: Boolean(gitPath),
      gh: Boolean(ghPath),
      az: Boolean(azPath),
    },
    binaryPaths: {
      ...(copilotPath ? { copilot: copilotPath } : {}),
      ...(claudePath ? { claude: claudePath } : {}),
      ...(gitPath ? { git: gitPath } : {}),
      ...(ghPath ? { gh: ghPath } : {}),
      ...(azPath ? { az: azPath } : {}),
    },
    integrations: {
      copilotExtensionInstalled,
      copilotExtensionPath,
      claudeMcpConfigured,
      claudeConfigPath,
    },
    envTokens: {
      githubToken: hasNonEmptyEnv("GITHUB_TOKEN") || hasNonEmptyEnv("GH_TOKEN"),
      azureDevOpsToken:
        hasNonEmptyEnv("AZURE_DEVOPS_EXT_PAT") ||
        hasNonEmptyEnv("SYSTEM_ACCESSTOKEN"),
      openaiApiKey: hasNonEmptyEnv("OPENAI_API_KEY"),
      anthropicApiKey: hasNonEmptyEnv("ANTHROPIC_API_KEY"),
      geminiApiKey:
        hasNonEmptyEnv("GEMINI_API_KEY") || hasNonEmptyEnv("GOOGLE_API_KEY"),
    },
    copilot: Boolean(copilotPath),
    claude: Boolean(claudePath),
    git: Boolean(gitPath),
    gh: Boolean(ghPath),
    az: Boolean(azPath),
    copilotExtensionInstalled,
    claudeMcpConfigured,
  };
}
