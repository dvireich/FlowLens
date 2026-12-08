import type { LanguagePreference } from "../i18n/types.js";
import type { RecentTarget } from "../core/types.js";

export type AiProviderKind =
  | "auto"
  | "copilot"
  | "claude"
  | "codex"
  | "gemini-cli"
  | "cursor"
  | "aider"
  | "openai"
  | "anthropic"
  | "gemini"
  | "ollama"
  | "custom-cli";

export interface MoleCodeSettings {
  ai: {
    understandingProvider: AiProviderKind; // default "auto"
    agentProvider: AiProviderKind;         // default "auto"
    copilotModel?: string;
    claudeModel?: string;
    openai: { baseUrl: string; apiKey?: string; model: string }; // default baseUrl "https://api.openai.com/v1", model "gpt-4.1"
    ollama: { baseUrl: string; model: string };                  // default "http://127.0.0.1:11434/v1", model "qwen2.5-coder:latest"
    anthropic: { baseUrl: string; apiKey?: string; model: string }; // default "https://api.anthropic.com", model "claude-sonnet-4-5"
    gemini: { apiKey?: string; model: string; baseUrl?: string }; // default model "gemini-2.5-pro"
    customCli: {
      name: string;
      promptCommand: string; // e.g. 'codex -q "{prompt}"' or stdin-based
      agentCommand: string;  // command executed in worktree cwd
    };
  };
  forges: {
    githubToken?: string;
    githubEnterpriseHost?: string;
    azureDevOpsPat?: string;
    azureDevOpsDefaultOrgUrl?: string;
    disconnectedProviders?: { github?: boolean; azdo?: boolean };
    createPrAsDraft: boolean;
    branchPrefix: string; // default "molecode/"
    enableAzureDevOpsMcp: boolean; // default true
  };
  preferences: {
    language: LanguagePreference; // default "auto" (follow the system locale)
    theme: "system" | "dark" | "light"; // default "dark"
    autoRefreshWatcher: boolean; // default true
  };
  /** Repositories, folders, branches and pull requests opened lately, newest first. */
  recentTargets?: RecentTarget[];
}

export type DeepPartial<T> = {
  [K in keyof T]?: NonNullable<T[K]> extends Record<string, unknown>
    ? DeepPartial<NonNullable<T[K]>> | null
    : T[K] | null;
};

export interface EnvironmentCapabilities {
  platform: NodeJS.Platform;
  binaries: {
    copilot: boolean;
    claude: boolean;
    git: boolean;
    gh: boolean;
    az: boolean;
  };
  binaryPaths: {
    copilot?: string;
    claude?: string;
    git?: string;
    gh?: string;
    az?: string;
  };
  integrations: {
    copilotExtensionInstalled: boolean;
    copilotExtensionPath: string;
    claudeMcpConfigured: boolean;
    claudeConfigPath: string;
  };
  envTokens: {
    githubToken: boolean;
    azureDevOpsToken: boolean;
    openaiApiKey: boolean;
    anthropicApiKey: boolean;
    geminiApiKey: boolean;
  };
  copilot: boolean;
  claude: boolean;
  git: boolean;
  gh: boolean;
  az: boolean;
  copilotExtensionInstalled: boolean;
  claudeMcpConfigured: boolean;
}

export interface CompletePromptOptions {
  systemPrompt?: string;
  cwd?: string;
  jsonMode?: boolean;
  timeoutMs?: number;
  settings?: MoleCodeSettings;
  providerOverride?: AiProviderKind;
  env?: NodeJS.ProcessEnv;
  /**
   * The answer must come from the prompt alone: CLI agents get no shell, edits or web (Copilot keeps
   * only its file viewer, to read a long prompt handed over as a file). API providers have no tools,
   * and agent CLIs already answer in their read-only ask mode.
   */
  toolFree?: boolean;
  /** Stops the call: a CLI is killed, a request is aborted, and no further provider is tried. */
  signal?: AbortSignal;
  /** Told each provider just before it is asked (under Auto, each one tried in turn). */
  onAttempt?: (provider: Exclude<AiProviderKind, "auto">) => void;
}

export interface CompletePromptResult {
  text: string;
  providerUsed: string;
}

export interface ExecuteCodeChangesParams {
  worktreePath: string;
  prompt: string;
  azureDevOpsOrg?: string;
  onLog?: (line: string) => void;
  settings?: MoleCodeSettings;
  providerOverride?: AiProviderKind;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
}

export interface ExecuteCodeChangesResult {
  providerUsed: string;
  summary: string;
}

export interface StructuredFileEdit {
  filePath: string;
  operation: "modify" | "create" | "delete";
  search?: string;
  replace?: string;
  fullContent?: string;
}

export interface StructuredEditPlan {
  summary: string;
  edits: StructuredFileEdit[];
}

export interface AiConnectionTestResult {
  ok: boolean;
  provider: string;
  latencyMs: number;
  message: string;
}

export type ForgeKind = "github" | "azdo";

export interface GitHubRepoInfo {
  kind: "github";
  host: string;
  protocol: "http" | "https";
  owner: string;
  repo: string;
  webUrl: string;
  apiBaseUrl: string;
}

export interface AzureDevOpsRepoInfo {
  kind: "azdo";
  host: string;
  protocol: "http" | "https";
  org: string;
  orgUrl: string;
  project: string;
  repo: string;
  webUrl: string;
}

export type ForgeRepoInfo = GitHubRepoInfo | AzureDevOpsRepoInfo;

export interface ParsedForgeTarget {
  repo?: ForgeRepoInfo;
  prNumber?: number;
  branch?: string;
  baseBranch?: string;
  headBranch?: string;
}

export interface ForgePullRequest {
  id: number;
  number: number;
  title: string;
  body: string;
  state: "open" | "closed" | "merged";
  draft: boolean;
  headBranch: string;
  baseBranch: string;
  author?: string;
  webUrl: string;
  forge: ForgeKind;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreatePullRequestParams {
  title: string;
  body?: string;
  headBranch: string;
  baseBranch: string;
  draft?: boolean;
}

export interface ForgeConnectionTestResult {
  ok: boolean;
  authSource: string;
  user?: string;
  message: string;
}

export interface ResolvedForgeCredential {
  authorizationHeader: string;
  authSource: string;
}
