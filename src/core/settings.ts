import {
  listIntegrationTools,
  type IntegrationToolId,
  type IntegrationToolStatus
} from "../integrations/agent-tools.js";
import { testAiConnection } from "../providers/ai-provider.js";
import { testForgeConnection } from "../providers/forge-provider.js";
import {
  loadSettings as loadStoreSettings,
  MASKED_SECRET,
  mergeSettings,
  saveSettings as saveStoreSettings
} from "../providers/settings-store.js";
import type {
  AiProviderKind,
  DeepPartial,
  MoleCodeSettings as ProviderSettings
} from "../providers/types.js";
import {
  detectEnvironmentCapabilities,
  invalidateCapabilitiesCache
} from "./agent-bridge.js";
import { detectRepoForge, saveStoredTokens } from "./forge.js";
import type { LanguageCode, LanguagePreference } from "../i18n/types.js";
import { detectSystemLanguage } from "./language.js";

export type AiProviderMode =
  | "auto"
  | "copilot"
  | "copilot-cli"
  | "claude"
  | "claude-cli"
  | "codex"
  | "gemini-cli"
  | "cursor"
  | "aider"
  | "openai"
  | "ollama"
  | "anthropic"
  | "gemini"
  | "custom"
  | "custom-cli";

export interface UiCompatibleSettings {
  ai: {
    provider?: AiProviderMode;
    understandingProvider: string;
    agentProvider: string;
    apiKey?: string;
    openAiApiKey?: string;
    openAiBaseUrl: string;
    openAiModel: string;
    ollamaBaseUrl: string;
    ollamaModel: string;
    anthropicApiKey?: string;
    anthropicModel: string;
    geminiApiKey?: string;
    geminiModel: string;
    customCliTemplate: string;
  };
  forges: {
    githubToken?: string;
    githubHost: string;
    azdoPat?: string;
    azdoOrgUrl: string;
    createPrAsDraft: boolean;
    branchPrefix: string;
    enableAzdoMcp: boolean;
  };
  integrations: {
    copilotExtensionInstalled: boolean;
    claudeMcpInstalled: boolean;
    mcpConfigSnippet: string;
    tools: IntegrationToolStatus[];
  };
  preferences: {
    language: LanguagePreference;
    /** The system locale's language, used when `language` is "auto". */
    systemLanguage?: LanguageCode;
    theme: "system" | "dark" | "light";
    autoRefreshWatcher: boolean;
    defaultView?: "flow" | "architecture" | "diff";
    autoRefreshOnSave?: boolean;
    showImprovements?: boolean;
  };
}

export type MoleCodeSettings = UiCompatibleSettings;

export interface MoleCodeSettingsResponse {
  settings: UiCompatibleSettings;
  maskedSecrets: {
    hasAiApiKey: boolean;
    aiApiKeyPreview?: string;
    hasGithubToken: boolean;
    githubTokenPreview?: string;
    hasAzdoPat: boolean;
    azdoPatPreview?: string;
  };
  capabilities: {
    platform: string;
    gitAvailable: boolean;
    copilotCli: boolean;
    claudeCli: boolean;
    codexCli: boolean;
    geminiCli: boolean;
    cursorAgent: boolean;
    aider: boolean;
    gitCredential: boolean;
    githubAuthSource: string;
    azdoAuthSource: string;
    azdoMcpAvailable: boolean;
    copilotExtensionInstalled: boolean;
    claudeMcpInstalled: boolean;
    preferredProvider: string;
  };
}

const DEFAULT_MCP_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      molecode: {
        command: "npx",
        args: ["-y", "github:dvireich/MoleCode", "mcp"]
      }
    }
  },
  null,
  2
);

function maskPreview(val?: string): string | undefined {
  if (!val || val.trim().length === 0) return undefined;
  if (val === MASKED_SECRET || val.includes("••••")) return "••••••••";
  const trimmed = val.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function mapToProviderKind(raw?: string): AiProviderKind {
  if (!raw) return "auto";
  if (raw === "copilot" || raw === "copilot-cli") return "copilot";
  if (raw === "claude" || raw === "claude-cli") return "claude";
  if (raw === "codex" || raw === "codex-cli") return "codex";
  if (raw === "gemini-cli") return "gemini-cli";
  if (raw === "cursor" || raw === "cursor-agent") return "cursor";
  if (raw === "aider") return "aider";
  if (raw === "openai") return "openai";
  if (raw === "ollama") return "ollama";
  if (raw === "anthropic") return "anthropic";
  if (raw === "gemini") return "gemini";
  if (raw === "custom" || raw === "custom-cli") return "custom-cli";
  return "auto";
}

function isMaskedValue(val: unknown): boolean {
  return (
    typeof val === "string" &&
    (val === MASKED_SECRET || val.includes("••••") || val === "••••••••")
  );
}

function toProviderPartial(input: Record<string, unknown>): DeepPartial<ProviderSettings> {
  const aiIn =
    typeof input.ai === "object" && input.ai !== null
      ? (input.ai as Record<string, unknown>)
      : input;
  const forgesIn =
    typeof input.forges === "object" && input.forges !== null
      ? (input.forges as Record<string, unknown>)
      : {};
  const prefsIn =
    typeof input.preferences === "object" && input.preferences !== null
      ? (input.preferences as Record<string, unknown>)
      : {};

  const understandingRaw =
    (aiIn.understandingProvider as string | undefined) ??
    (aiIn.provider as string | undefined);
  const agentRaw =
    (aiIn.agentProvider as string | undefined) ??
    (aiIn.provider as string | undefined);

  const genericApiKey = !isMaskedValue(aiIn.apiKey)
    ? (aiIn.apiKey as string | undefined)
    : undefined;
  const openAiKey = !isMaskedValue(aiIn.openAiApiKey)
    ? ((aiIn.openAiApiKey as string | undefined) ??
      (understandingRaw === "openai" ? genericApiKey : undefined))
    : MASKED_SECRET;
  const anthropicKey = !isMaskedValue(aiIn.anthropicApiKey)
    ? ((aiIn.anthropicApiKey as string | undefined) ??
      (understandingRaw === "anthropic" ? genericApiKey : undefined))
    : MASKED_SECRET;
  const geminiKey = !isMaskedValue(aiIn.geminiApiKey)
    ? ((aiIn.geminiApiKey as string | undefined) ??
      (understandingRaw === "gemini" ? genericApiKey : undefined))
    : MASKED_SECRET;

  const ghToken = !isMaskedValue(forgesIn.githubToken)
    ? (forgesIn.githubToken as string | undefined)
    : MASKED_SECRET;
  const azPat = !isMaskedValue(forgesIn.azdoPat ?? forgesIn.azureDevOpsPat)
    ? ((forgesIn.azdoPat ?? forgesIn.azureDevOpsPat) as string | undefined)
    : MASKED_SECRET;

  const customCmd =
    (aiIn.customCliTemplate as string | undefined) ??
    (aiIn.customCommand as string | undefined);

  const partial: DeepPartial<ProviderSettings> = {
    ai: {
      ...(understandingRaw
        ? { understandingProvider: mapToProviderKind(understandingRaw) }
        : {}),
      ...(agentRaw ? { agentProvider: mapToProviderKind(agentRaw) } : {}),
      openai: {
        ...(typeof aiIn.openAiBaseUrl === "string"
          ? { baseUrl: aiIn.openAiBaseUrl }
          : typeof aiIn.baseUrl === "string"
            ? { baseUrl: aiIn.baseUrl }
            : {}),
        ...(typeof aiIn.openAiModel === "string"
          ? { model: aiIn.openAiModel }
          : typeof aiIn.model === "string"
            ? { model: aiIn.model }
            : {}),
        ...(openAiKey !== undefined ? { apiKey: openAiKey } : {})
      },
      ollama: {
        ...(typeof aiIn.ollamaBaseUrl === "string"
          ? { baseUrl: aiIn.ollamaBaseUrl }
          : {}),
        ...(typeof aiIn.ollamaModel === "string" ? { model: aiIn.ollamaModel } : {})
      },
      anthropic: {
        ...(typeof aiIn.anthropicModel === "string"
          ? { model: aiIn.anthropicModel }
          : {}),
        ...(anthropicKey !== undefined ? { apiKey: anthropicKey } : {})
      },
      gemini: {
        ...(typeof aiIn.geminiModel === "string" ? { model: aiIn.geminiModel } : {}),
        ...(geminiKey !== undefined ? { apiKey: geminiKey } : {})
      },
      ...(customCmd !== undefined
        ? {
            customCli: {
              name: "custom",
              promptCommand: customCmd,
              agentCommand: customCmd
            }
          }
        : {})
    },
    forges: {
      ...(ghToken !== undefined ? { githubToken: ghToken } : {}),
      ...(typeof forgesIn.githubHost === "string"
        ? { githubEnterpriseHost: forgesIn.githubHost }
        : {}),
      ...(azPat !== undefined ? { azureDevOpsPat: azPat } : {}),
      ...(typeof forgesIn.azdoOrgUrl === "string"
        ? { azureDevOpsDefaultOrgUrl: forgesIn.azdoOrgUrl }
        : {}),
      ...(typeof forgesIn.createPrAsDraft === "boolean"
        ? { createPrAsDraft: forgesIn.createPrAsDraft }
        : {}),
      ...(typeof forgesIn.branchPrefix === "string"
        ? { branchPrefix: forgesIn.branchPrefix }
        : {}),
      ...(typeof forgesIn.enableAzdoMcp === "boolean"
        ? { enableAzureDevOpsMcp: forgesIn.enableAzdoMcp }
        : {})
    },
    preferences: {
      ...(typeof prefsIn.language === "string"
        ? { language: prefsIn.language as LanguagePreference }
        : {}),
      ...(typeof prefsIn.theme === "string"
        ? { theme: prefsIn.theme as "system" | "dark" | "light" }
        : {}),
      ...(typeof prefsIn.autoRefreshWatcher === "boolean"
        ? { autoRefreshWatcher: prefsIn.autoRefreshWatcher }
        : typeof prefsIn.autoRefreshOnSave === "boolean"
          ? { autoRefreshWatcher: prefsIn.autoRefreshOnSave }
          : {})
    }
  };

  return partial;
}

function findTool(tools: IntegrationToolStatus[], id: IntegrationToolId): boolean {
  return tools.some((tool) => tool.id === id && tool.installed);
}

/**
 * How long a probe of the machine (installed agent tools, the repository's forge) is reused: each
 * probe runs several commands (over a second on Windows), and saving a setting such as the
 * language must answer at once.
 */
const SETTINGS_PROBE_TTL_MS = 30_000;
let integrationProbe: { at: number; tools: IntegrationToolStatus[] } | null = null;
const forgeProbes = new Map<string, { at: number; forge: Awaited<ReturnType<typeof detectRepoForge>> }>();

function probeIntegrationTools(): IntegrationToolStatus[] {
  if (!integrationProbe || Date.now() - integrationProbe.at > SETTINGS_PROBE_TTL_MS) {
    integrationProbe = { at: Date.now(), tools: listIntegrationTools() };
  }
  return integrationProbe.tools;
}

async function probeRepoForge(cwd: string): Promise<Awaited<ReturnType<typeof detectRepoForge>>> {
  const cached = forgeProbes.get(cwd);
  if (cached && Date.now() - cached.at <= SETTINGS_PROBE_TTL_MS) return cached.forge;
  const forge = await detectRepoForge(cwd);
  forgeProbes.set(cwd, { at: Date.now(), forge });
  return forge;
}

/** Forgets the probes after tools are installed or removed, or the forge settings change. */
export function invalidateSettingsProbes(): void {
  integrationProbe = null;
  forgeProbes.clear();
}

function toUiSettings(raw: ProviderSettings, maskSecrets: boolean): UiCompatibleSettings {
  const activeKey =
    raw.ai.openai.apiKey || raw.ai.anthropic.apiKey || raw.ai.gemini.apiKey;
  const tools = probeIntegrationTools();
  return {
    ai: {
      provider: raw.ai.understandingProvider as AiProviderMode,
      understandingProvider:
        raw.ai.understandingProvider === "custom-cli"
          ? "custom"
          : raw.ai.understandingProvider,
      agentProvider:
        raw.ai.agentProvider === "custom-cli" ? "custom" : raw.ai.agentProvider,
      apiKey: maskSecrets ? maskPreview(activeKey) : activeKey,
      openAiApiKey: maskSecrets
        ? maskPreview(raw.ai.openai.apiKey)
        : raw.ai.openai.apiKey,
      openAiBaseUrl: raw.ai.openai.baseUrl,
      openAiModel: raw.ai.openai.model,
      ollamaBaseUrl: raw.ai.ollama.baseUrl,
      ollamaModel: raw.ai.ollama.model,
      anthropicApiKey: maskSecrets
        ? maskPreview(raw.ai.anthropic.apiKey)
        : raw.ai.anthropic.apiKey,
      anthropicModel: raw.ai.anthropic.model,
      geminiApiKey: maskSecrets
        ? maskPreview(raw.ai.gemini.apiKey)
        : raw.ai.gemini.apiKey,
      geminiModel: raw.ai.gemini.model,
      customCliTemplate: raw.ai.customCli.promptCommand
    },
    forges: {
      githubToken: maskSecrets
        ? maskPreview(raw.forges.githubToken)
        : raw.forges.githubToken,
      githubHost: raw.forges.githubEnterpriseHost || "github.com",
      azdoPat: maskSecrets
        ? maskPreview(raw.forges.azureDevOpsPat)
        : raw.forges.azureDevOpsPat,
      azdoOrgUrl: raw.forges.azureDevOpsDefaultOrgUrl || "",
      createPrAsDraft: raw.forges.createPrAsDraft,
      branchPrefix: raw.forges.branchPrefix,
      enableAzdoMcp: raw.forges.enableAzureDevOpsMcp
    },
    integrations: {
      copilotExtensionInstalled: findTool(tools, "copilot"),
      claudeMcpInstalled: findTool(tools, "claude-code"),
      mcpConfigSnippet: DEFAULT_MCP_SNIPPET,
      tools
    },
    preferences: toUiPreferences(raw)
  };
}

function toUiPreferences(raw: ProviderSettings): UiCompatibleSettings["preferences"] {
  return {
    language: raw.preferences.language,
    systemLanguage: detectSystemLanguage(),
    theme: raw.preferences.theme,
    autoRefreshWatcher: raw.preferences.autoRefreshWatcher,
    defaultView: "flow",
    autoRefreshOnSave: raw.preferences.autoRefreshWatcher,
    showImprovements: true
  };
}

export function loadSettings(): UiCompatibleSettings {
  return toUiSettings(loadStoreSettings(), false);
}

export function updateSettings(patch: Record<string, unknown>): void {
  const providerPartial = toProviderPartial(patch);
  const previous = loadStoreSettings();
  const next = saveStoreSettings(providerPartial);

  // Probing providers and forge logins again is slow; only AI or forge changes can alter them
  // (a language or theme change must save instantly).
  if (
    JSON.stringify(previous.ai) !== JSON.stringify(next.ai) ||
    JSON.stringify(previous.forges) !== JSON.stringify(next.forges)
  ) {
    saveStoredTokens({
      githubToken: next.forges.githubToken,
      azdoToken: next.forges.azureDevOpsPat
    });
    invalidateCapabilitiesCache();
    invalidateSettingsProbes();
  }

  if (next.forges.enableAzureDevOpsMcp) {
    process.env.MOLECODE_ENABLE_AZDO_MCP = "1";
  }
}

export async function buildSettingsResponse(
  cwd: string
): Promise<MoleCodeSettingsResponse> {
  const raw = loadStoreSettings();
  const forge = await probeRepoForge(cwd);
  const envCaps = await detectEnvironmentCapabilities(cwd, forge);
  const response = composeSettingsResponse(raw, envCaps);
  lastSettingsResponse = { cwd, response };
  return response;
}

let lastSettingsResponse: { cwd: string; response: MoleCodeSettingsResponse } | null = null;

/**
 * The settings response after a preferences-only change (language, theme, watcher): those never
 * change the detected tools or accounts, so the last probe is reused and the answer is instant.
 */
export async function buildPreferencesSettingsResponse(
  cwd: string
): Promise<MoleCodeSettingsResponse> {
  if (!lastSettingsResponse || lastSettingsResponse.cwd !== cwd) {
    return buildSettingsResponse(cwd);
  }
  const { response } = lastSettingsResponse;
  return {
    ...response,
    settings: { ...response.settings, preferences: toUiPreferences(loadStoreSettings()) }
  };
}

function composeSettingsResponse(
  raw: ReturnType<typeof loadStoreSettings>,
  envCaps: Awaited<ReturnType<typeof detectEnvironmentCapabilities>>
): MoleCodeSettingsResponse {
  const activeKey =
    raw.ai.openai.apiKey || raw.ai.anthropic.apiKey || raw.ai.gemini.apiKey;
  const settings = toUiSettings(raw, true);

  return {
    settings,
    maskedSecrets: {
      hasAiApiKey: Boolean(activeKey),
      aiApiKeyPreview: maskPreview(activeKey),
      hasGithubToken: Boolean(raw.forges.githubToken),
      githubTokenPreview: maskPreview(raw.forges.githubToken),
      hasAzdoPat: Boolean(raw.forges.azureDevOpsPat),
      azdoPatPreview: maskPreview(raw.forges.azureDevOpsPat)
    },
    capabilities: {
      platform: envCaps.platform,
      gitAvailable: envCaps.gitAvailable,
      copilotCli: envCaps.agents.copilotCli,
      claudeCli: envCaps.agents.claudeCli,
      codexCli: envCaps.agents.codexCli,
      geminiCli: envCaps.agents.geminiCli,
      cursorAgent: envCaps.agents.cursorAgent,
      aider: envCaps.agents.aider,
      gitCredential:
        envCaps.forges.githubAuth === "git-credential" ||
        envCaps.forges.azdoAuth === "git-credential",
      githubAuthSource: envCaps.forges.githubAuth,
      azdoAuthSource: envCaps.forges.azdoAuth,
      azdoMcpAvailable: envCaps.forges.azdoMcpAvailable,
      copilotExtensionInstalled: settings.integrations.copilotExtensionInstalled,
      claudeMcpInstalled: settings.integrations.claudeMcpInstalled,
      preferredProvider:
        raw.ai.understandingProvider !== "auto"
          ? raw.ai.understandingProvider
          : envCaps.agents.preferredProvider
    }
  };
}

export async function testAiProviderConnection(
  _cwd: string,
  override?: Record<string, unknown>
): Promise<{ ok: boolean; message: string; provider: string; latencyMs?: number }> {
  const partial = override ? toProviderPartial(override) : undefined;
  const target = override?.testTarget === "agent" ? "agent" : "understanding";
  const result = await testAiConnection(partial, { target });
  return {
    ok: result.ok,
    provider: result.provider,
    latencyMs: result.latencyMs,
    message: result.message
  };
}

export async function testForgeProviderConnection(
  _cwd: string,
  targetProvider: "github" | "azdo" = "github",
  override?: Record<string, unknown>
): Promise<{ ok: boolean; message: string; provider: string }> {
  const base = loadStoreSettings();
  const effective = override
    ? mergeSettings(base, toProviderPartial({ forges: override }))
    : base;
  const targetHostOrOrg =
    targetProvider === "github"
      ? effective.forges.githubEnterpriseHost || "github.com"
      : effective.forges.azureDevOpsDefaultOrgUrl || "https://dev.azure.com";
  const res = await testForgeConnection(targetProvider, targetHostOrOrg, {
    settings: effective
  });
  return {
    ok: res.ok,
    provider: targetProvider,
    message: res.message
  };
}
