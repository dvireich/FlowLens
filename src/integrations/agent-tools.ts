import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveExecutableInPath } from "../providers/settings-store.js";
import {
  editJsonConfigEntry,
  editTomlConfigEntry,
  hasJsonConfigEntry,
  hasTomlTableEntry,
  tomlString,
  type ConfigEdit
} from "./config-files.js";

/** Every coding tool MoleCode plugs into. Copilot gets the Canvas extension, the rest the MCP server. */
export type IntegrationToolId =
  | "copilot"
  | "claude-code"
  | "codex"
  | "cursor"
  | "windsurf"
  | "vscode"
  | "gemini"
  | "claude-desktop";

export const INTEGRATION_TOOL_IDS: readonly IntegrationToolId[] = [
  "copilot",
  "claude-code",
  "codex",
  "cursor",
  "windsurf",
  "vscode",
  "gemini",
  "claude-desktop"
];

export const MCP_SERVER_NAME = "molecode";

/** Where the user's tools live. Tests pass a temp home and an explicit platform and env. */
export interface IntegrationEnvironment {
  homeDir: string;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
}

/** How a host starts the MoleCode MCP server. */
export interface McpServerLaunch {
  command: string;
  args: string[];
}

export interface IntegrationToolStatus {
  id: IntegrationToolId;
  name: string;
  kind: "extension" | "mcp";
  /** The tool is on this machine (its CLI is on PATH or its config folder exists). */
  detected: boolean;
  /** MoleCode is registered in the tool. */
  installed: boolean;
  configPath: string;
}

export interface IntegrationChangeResult {
  id: IntegrationToolId;
  name: string;
  configPath: string;
  changed: boolean;
  message: string;
  backupPath?: string;
}

export interface IntegrationOptions {
  environment?: Partial<IntegrationEnvironment>;
  launch?: McpServerLaunch;
  /** The built Copilot extension folder; defaults to the one shipped in this package. */
  extensionSourceDir?: string;
}

type McpConfigFormat = "mcpServers-json" | "vscode-servers-json" | "codex-toml";

interface ToolSpec {
  id: IntegrationToolId;
  name: string;
  kind: "extension" | "mcp";
  format?: McpConfigFormat;
  configPath: (env: IntegrationEnvironment) => string;
  /** Folders whose presence means the tool is installed even when its CLI isn't on PATH. */
  homeDirs: (env: IntegrationEnvironment) => string[];
  binaries: string[];
}

/** %APPDATA% on Windows, ~/Library/Application Support on macOS, $XDG_CONFIG_HOME elsewhere. */
function appConfigDir(env: IntegrationEnvironment): string {
  if (env.platform === "win32") {
    return env.env.APPDATA?.trim() || path.join(env.homeDir, "AppData", "Roaming");
  }
  if (env.platform === "darwin") {
    return path.join(env.homeDir, "Library", "Application Support");
  }
  return env.env.XDG_CONFIG_HOME?.trim() || path.join(env.homeDir, ".config");
}

function copilotHome(env: IntegrationEnvironment): string {
  return env.env.COPILOT_HOME?.trim() || path.join(env.homeDir, ".copilot");
}

function codexHome(env: IntegrationEnvironment): string {
  return env.env.CODEX_HOME?.trim() || path.join(env.homeDir, ".codex");
}

const TOOL_SPECS: Record<IntegrationToolId, ToolSpec> = {
  copilot: {
    id: "copilot",
    name: "GitHub Copilot",
    kind: "extension",
    configPath: (env) => path.join(copilotHome(env), "extensions", MCP_SERVER_NAME),
    homeDirs: (env) => [copilotHome(env)],
    binaries: ["copilot"]
  },
  "claude-code": {
    id: "claude-code",
    name: "Claude Code",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path.join(env.homeDir, ".claude.json"),
    homeDirs: (env) => [path.join(env.homeDir, ".claude")],
    binaries: ["claude"]
  },
  codex: {
    id: "codex",
    name: "OpenAI Codex",
    kind: "mcp",
    format: "codex-toml",
    configPath: (env) => path.join(codexHome(env), "config.toml"),
    homeDirs: (env) => [codexHome(env)],
    binaries: ["codex"]
  },
  cursor: {
    id: "cursor",
    name: "Cursor",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path.join(env.homeDir, ".cursor", "mcp.json"),
    homeDirs: (env) => [path.join(env.homeDir, ".cursor")],
    binaries: ["cursor", "cursor-agent"]
  },
  windsurf: {
    id: "windsurf",
    name: "Windsurf",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path.join(env.homeDir, ".codeium", "windsurf", "mcp_config.json"),
    homeDirs: (env) => [path.join(env.homeDir, ".codeium", "windsurf")],
    binaries: ["windsurf"]
  },
  vscode: {
    id: "vscode",
    name: "VS Code",
    kind: "mcp",
    format: "vscode-servers-json",
    configPath: (env) => path.join(appConfigDir(env), "Code", "User", "mcp.json"),
    homeDirs: (env) => [path.join(appConfigDir(env), "Code", "User")],
    binaries: ["code"]
  },
  gemini: {
    id: "gemini",
    name: "Gemini CLI",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path.join(env.homeDir, ".gemini", "settings.json"),
    homeDirs: (env) => [path.join(env.homeDir, ".gemini")],
    binaries: ["gemini"]
  },
  "claude-desktop": {
    id: "claude-desktop",
    name: "Claude Desktop",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path.join(appConfigDir(env), "Claude", "claude_desktop_config.json"),
    homeDirs: (env) => [path.join(appConfigDir(env), "Claude")],
    binaries: []
  }
};

const TOOL_ALIASES: Record<string, IntegrationToolId> = {
  claude: "claude-code",
  mcp: "claude-code",
  "claude-cli": "claude-code",
  "openai-codex": "codex",
  "codex-cli": "codex",
  "cursor-agent": "cursor",
  code: "vscode",
  "vs-code": "vscode",
  "gemini-cli": "gemini",
  "github-copilot": "copilot"
};

/** Accepts a tool id or a common alias (`claude`, `gemini-cli`, `vs-code`, …). */
export function resolveIntegrationToolId(raw: string): IntegrationToolId | undefined {
  const key = raw.trim().toLowerCase();
  if ((INTEGRATION_TOOL_IDS as readonly string[]).includes(key)) {
    return key as IntegrationToolId;
  }
  return TOOL_ALIASES[key];
}

function resolveEnvironment(partial?: Partial<IntegrationEnvironment>): IntegrationEnvironment {
  const env = partial?.env ?? process.env;
  return {
    env,
    platform: partial?.platform ?? process.platform,
    homeDir: partial?.homeDir ?? (env.MOLECODE_HOME?.trim() || os.homedir())
  };
}

function findPackageRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i += 1) {
    if (fs.existsSync(path.join(dir, "package.json"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

/**
 * Runs this package's own CLI when it is installed or checked out, otherwise fetches it with npx.
 * A copy inside npx's cache (`_npx`) can be cleaned at any time, so it is never written to a config.
 */
export function resolveMcpServerLaunch(): McpServerLaunch {
  const packageRoot = findPackageRoot();
  const cliPath = path.join(packageRoot, "dist", "cli.mjs");
  const isNpxCache = packageRoot.split(/[\\/]/).includes("_npx");
  if (fs.existsSync(cliPath) && !isNpxCache) {
    return { command: process.execPath, args: [cliPath, "mcp"] };
  }
  const npxArgs = ["-y", "github:dvireich/MoleCode", "mcp"];
  // npx is a .cmd shim on Windows, which hosts that spawn without a shell can't start directly.
  return process.platform === "win32"
    ? { command: "cmd", args: ["/c", "npx", ...npxArgs] }
    : { command: "npx", args: npxArgs };
}

function mcpEntry(format: McpConfigFormat, launch: McpServerLaunch): Record<string, unknown> {
  return format === "vscode-servers-json"
    ? { type: "stdio", command: launch.command, args: launch.args }
    : { command: launch.command, args: launch.args };
}

function codexTomlBlock(launch: McpServerLaunch): string {
  return [
    `[mcp_servers.${MCP_SERVER_NAME}]`,
    `command = ${tomlString(launch.command)}`,
    `args = [${launch.args.map(tomlString).join(", ")}]`
  ].join("\n");
}

function jsonContainerKey(format: McpConfigFormat): string {
  return format === "vscode-servers-json" ? "servers" : "mcpServers";
}

function isInstalled(spec: ToolSpec, env: IntegrationEnvironment): boolean {
  const configPath = spec.configPath(env);
  if (spec.kind === "extension") {
    return fs.existsSync(path.join(configPath, "extension.mjs"));
  }
  if (spec.format === "codex-toml") {
    return (
      fs.existsSync(configPath) &&
      hasTomlTableEntry(fs.readFileSync(configPath, "utf8"), "mcp_servers", MCP_SERVER_NAME)
    );
  }
  return hasJsonConfigEntry(configPath, jsonContainerKey(spec.format!), MCP_SERVER_NAME);
}

function isDetected(spec: ToolSpec, env: IntegrationEnvironment): boolean {
  return (
    [...spec.homeDirs(env), spec.configPath(env)].some((p) => fs.existsSync(p)) ||
    spec.binaries.some((bin) =>
      Boolean(resolveExecutableInPath(bin, { env: env.env, platform: env.platform }))
    )
  );
}

export function getIntegrationToolStatus(
  id: IntegrationToolId,
  options?: IntegrationOptions
): IntegrationToolStatus {
  const spec = TOOL_SPECS[id];
  const env = resolveEnvironment(options?.environment);
  return {
    id,
    name: spec.name,
    kind: spec.kind,
    detected: isDetected(spec, env),
    installed: isInstalled(spec, env),
    configPath: spec.configPath(env)
  };
}

export function listIntegrationTools(options?: IntegrationOptions): IntegrationToolStatus[] {
  return INTEGRATION_TOOL_IDS.map((id) => getIntegrationToolStatus(id, options));
}

function countFiles(dir: string): number {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    count += entry.isDirectory() ? countFiles(path.join(dir, entry.name)) : 1;
  }
  return count;
}

function installCopilotExtensionAt(destDir: string, sourceDir?: string): ConfigEdit {
  const srcDir =
    sourceDir ?? path.join(findPackageRoot(), ".github", "extensions", MCP_SERVER_NAME);
  if (!fs.existsSync(path.join(srcDir, "extension.mjs"))) {
    throw new Error(
      `Built Copilot extension not found at ${path.join(srcDir, "extension.mjs")}. Run 'npm run build' first.`
    );
  }
  if (path.resolve(srcDir) !== path.resolve(destDir)) {
    fs.mkdirSync(path.dirname(destDir), { recursive: true });
    fs.rmSync(destDir, { recursive: true, force: true });
    fs.cpSync(srcDir, destDir, { recursive: true });
  }
  return { changed: true };
}

function editToolConfig(
  spec: ToolSpec,
  configPath: string,
  launch: McpServerLaunch | undefined
): ConfigEdit {
  if (spec.format === "codex-toml") {
    return editTomlConfigEntry(
      configPath,
      "mcp_servers",
      MCP_SERVER_NAME,
      launch ? codexTomlBlock(launch) : undefined
    );
  }
  const format = spec.format!;
  return editJsonConfigEntry(
    configPath,
    jsonContainerKey(format),
    MCP_SERVER_NAME,
    launch ? mcpEntry(format, launch) : undefined
  );
}

/** Registers MoleCode in one tool. Safe to run again: an up-to-date config is left untouched. */
export function installIntegrationTool(
  id: IntegrationToolId,
  options?: IntegrationOptions
): IntegrationChangeResult {
  const spec = TOOL_SPECS[id];
  const env = resolveEnvironment(options?.environment);
  const configPath = spec.configPath(env);

  if (spec.kind === "extension") {
    installCopilotExtensionAt(configPath, options?.extensionSourceDir);
    return {
      id,
      name: spec.name,
      configPath,
      changed: true,
      message: `Installed the MoleCode Canvas extension for ${spec.name} in ${configPath} (${countFiles(configPath)} files).`
    };
  }

  const edit = editToolConfig(spec, configPath, options?.launch ?? resolveMcpServerLaunch());
  return {
    id,
    name: spec.name,
    configPath,
    changed: edit.changed,
    message: edit.changed
      ? `Registered the MoleCode MCP server in ${spec.name} (${configPath}).`
      : `MoleCode is already registered in ${spec.name} (${configPath}).`,
    ...(edit.backupPath ? { backupPath: edit.backupPath } : {})
  };
}

/** Removes MoleCode from one tool and leaves the rest of its config as it was. */
export function uninstallIntegrationTool(
  id: IntegrationToolId,
  options?: IntegrationOptions
): IntegrationChangeResult {
  const spec = TOOL_SPECS[id];
  const env = resolveEnvironment(options?.environment);
  const configPath = spec.configPath(env);

  let changed: boolean;
  let backupPath: string | undefined;
  if (spec.kind === "extension") {
    changed = fs.existsSync(configPath);
    fs.rmSync(configPath, { recursive: true, force: true });
  } else {
    const edit = editToolConfig(spec, configPath, undefined);
    changed = edit.changed;
    backupPath = edit.backupPath;
  }

  return {
    id,
    name: spec.name,
    configPath,
    changed,
    message: changed
      ? `Removed MoleCode from ${spec.name} (${configPath}).`
      : `MoleCode wasn't registered in ${spec.name}.`,
    ...(backupPath ? { backupPath } : {})
  };
}
