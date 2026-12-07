import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getIntegrationToolStatus,
  installIntegrationTool,
  listIntegrationTools,
  uninstallIntegrationTool,
  type IntegrationEnvironment,
  type IntegrationToolId,
  type McpServerLaunch
} from "../src/integrations/agent-tools.js";
import { resolveRequestedTools, uninstallIntegrations } from "../src/server/integrations.js";

const LAUNCH: McpServerLaunch = {
  command: "C:\\Program Files\\nodejs\\node.exe",
  args: ["C:\\tools\\molecode\\dist\\cli.mjs", "mcp"]
};

let home: string;

function linuxEnv(): IntegrationEnvironment {
  return { homeDir: home, platform: "linux", env: {} };
}

function options(environment: IntegrationEnvironment = linuxEnv()) {
  return { environment, launch: LAUNCH };
}

function write(filePath: string, text: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text, "utf8");
}

function readJson(filePath: string): Record<string, any> {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-integrations-"));
});

afterEach(() => {
  fs.rmSync(home, { recursive: true, force: true });
});

describe("MCP config writers", () => {
  const jsonTools: Array<{ id: IntegrationToolId; file: string[]; key: string; entry: object }> = [
    {
      id: "claude-code",
      file: [".claude.json"],
      key: "mcpServers",
      entry: { command: LAUNCH.command, args: LAUNCH.args }
    },
    {
      id: "cursor",
      file: [".cursor", "mcp.json"],
      key: "mcpServers",
      entry: { command: LAUNCH.command, args: LAUNCH.args }
    },
    {
      id: "windsurf",
      file: [".codeium", "windsurf", "mcp_config.json"],
      key: "mcpServers",
      entry: { command: LAUNCH.command, args: LAUNCH.args }
    },
    {
      id: "gemini",
      file: [".gemini", "settings.json"],
      key: "mcpServers",
      entry: { command: LAUNCH.command, args: LAUNCH.args }
    },
    {
      id: "claude-desktop",
      file: [".config", "Claude", "claude_desktop_config.json"],
      key: "mcpServers",
      entry: { command: LAUNCH.command, args: LAUNCH.args }
    },
    {
      id: "vscode",
      file: [".config", "Code", "User", "mcp.json"],
      key: "servers",
      entry: { type: "stdio", command: LAUNCH.command, args: LAUNCH.args }
    }
  ];

  it.each(jsonTools)("$id: merges into the existing config, is idempotent and uninstalls cleanly", ({ id, file, key, entry }) => {
    const configPath = path.join(home, ...file);
    const otherServer = { command: "other-server", args: ["--flag"] };
    const original = { theme: "dark", [key]: { other: otherServer } };
    write(configPath, `${JSON.stringify(original, null, 2)}\n`);

    const first = installIntegrationTool(id, options());
    expect(first.changed).toBe(true);
    expect(first.configPath).toBe(configPath);
    const installed = readJson(configPath);
    expect(installed.theme).toBe("dark");
    expect(installed[key].other).toEqual(otherServer);
    expect(installed[key].molecode).toEqual(entry);
    expect(getIntegrationToolStatus(id, options()).installed).toBe(true);

    const afterFirst = fs.readFileSync(configPath, "utf8");
    const second = installIntegrationTool(id, options());
    expect(second.changed).toBe(false);
    expect(fs.readFileSync(configPath, "utf8")).toBe(afterFirst);

    const removed = uninstallIntegrationTool(id, options());
    expect(removed.changed).toBe(true);
    expect(readJson(configPath)).toEqual(original);
    expect(getIntegrationToolStatus(id, options()).installed).toBe(false);
    expect(uninstallIntegrationTool(id, options()).changed).toBe(false);
  });

  it("creates a missing config file and its folders", () => {
    const result = installIntegrationTool("cursor", options());
    expect(readJson(result.configPath)).toEqual({
      mcpServers: { molecode: { command: LAUNCH.command, args: LAUNCH.args } }
    });
  });

  it("reads VS Code's JSON with comments and keeps the commented original as a backup", () => {
    const configPath = path.join(home, ".config", "Code", "User", "mcp.json");
    const original = [
      "{",
      "  // servers I use every day",
      '  "servers": {',
      '    "memory": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-memory"] }, /* trailing */',
      "  },",
      '  "inputs": [],',
      "}"
    ].join("\n");
    write(configPath, original);

    const result = installIntegrationTool("vscode", options());

    const written = readJson(configPath);
    expect(written.servers.memory.command).toBe("npx");
    expect(written.servers.molecode.type).toBe("stdio");
    expect(written.inputs).toEqual([]);
    expect(result.backupPath).toBeDefined();
    expect(fs.readFileSync(result.backupPath!, "utf8")).toBe(original);
  });

  it("refuses to overwrite a config that isn't valid JSON", () => {
    const configPath = path.join(home, ".gemini", "settings.json");
    write(configPath, "{ this is not json");

    expect(() => installIntegrationTool("gemini", options())).toThrow(/isn't valid JSON/);
    expect(fs.readFileSync(configPath, "utf8")).toBe("{ this is not json");
  });
});

describe("Codex config.toml writer", () => {
  const configPath = () => path.join(home, ".codex", "config.toml");
  const original = [
    'model = "gpt-5-codex"',
    "",
    "[mcp_servers.docs]",
    'command = "npx"',
    'args = ["-y", "docs-mcp"]',
    "",
    "[profiles.fast]",
    'model = "gpt-5-mini"',
    ""
  ].join("\n");

  it("appends a [mcp_servers.molecode] table, keeps the rest, and removes only it", () => {
    write(configPath(), original);

    expect(installIntegrationTool("codex", options()).changed).toBe(true);
    const installed = fs.readFileSync(configPath(), "utf8");
    expect(installed.startsWith(original.trimEnd())).toBe(true);
    expect(installed).toContain(
      [
        "[mcp_servers.molecode]",
        'command = "C:\\\\Program Files\\\\nodejs\\\\node.exe"',
        'args = ["C:\\\\tools\\\\molecode\\\\dist\\\\cli.mjs", "mcp"]'
      ].join("\n")
    );
    expect(getIntegrationToolStatus("codex", options()).installed).toBe(true);

    expect(installIntegrationTool("codex", options()).changed).toBe(false);
    expect(fs.readFileSync(configPath(), "utf8")).toBe(installed);

    expect(uninstallIntegrationTool("codex", options()).changed).toBe(true);
    expect(fs.readFileSync(configPath(), "utf8")).toBe(original);
  });

  it("replaces every older definition of the server so Codex never sees it twice", () => {
    write(
      configPath(),
      [
        'mcp_servers.molecode = { command = "old" }',
        "",
        "[mcp_servers]",
        'molecode = { command = "older" }',
        "",
        "[mcp_servers.molecode]",
        'command = "oldest"',
        "",
        "[mcp_servers.molecode.env]",
        'TOKEN = "x"',
        "",
        "[mcp_servers.docs]",
        'command = "npx"',
        ""
      ].join("\n")
    );

    installIntegrationTool("codex", options());

    const text = fs.readFileSync(configPath(), "utf8");
    expect(text.match(/molecode/g)).toHaveLength(2);
    expect(text).not.toMatch(/old|TOKEN/);
    expect(text).toContain("[mcp_servers.docs]");
  });

  it("honours CODEX_HOME", () => {
    const codexHome = path.join(home, "custom-codex");
    const result = installIntegrationTool("codex", {
      environment: { homeDir: home, platform: "linux", env: { CODEX_HOME: codexHome } },
      launch: LAUNCH
    });
    expect(result.configPath).toBe(path.join(codexHome, "config.toml"));
    expect(fs.existsSync(result.configPath)).toBe(true);
  });
});

describe("Per-platform config locations", () => {
  it.each([
    {
      platform: "win32" as const,
      env: { APPDATA: path.join("X:", "Roaming") },
      desktop: path.join("X:", "Roaming", "Claude", "claude_desktop_config.json"),
      vscode: path.join("X:", "Roaming", "Code", "User", "mcp.json")
    },
    {
      platform: "darwin" as const,
      env: {},
      desktop: path.join("HOME", "Library", "Application Support", "Claude", "claude_desktop_config.json"),
      vscode: path.join("HOME", "Library", "Application Support", "Code", "User", "mcp.json")
    },
    {
      platform: "linux" as const,
      env: { XDG_CONFIG_HOME: path.join("HOME", "xdg") },
      desktop: path.join("HOME", "xdg", "Claude", "claude_desktop_config.json"),
      vscode: path.join("HOME", "xdg", "Code", "User", "mcp.json")
    }
  ])("$platform: Claude Desktop and VS Code user config", ({ platform, env, desktop, vscode }) => {
    const environment = { homeDir: "HOME", platform, env };
    expect(getIntegrationToolStatus("claude-desktop", { environment }).configPath).toBe(desktop);
    expect(getIntegrationToolStatus("vscode", { environment }).configPath).toBe(vscode);
  });
});

describe("Tool detection and the Copilot extension", () => {
  it("detects a tool from its config folder and lists every tool", () => {
    fs.mkdirSync(path.join(home, ".cursor"));
    const tools = listIntegrationTools({ environment: linuxEnv() });
    expect(tools.map((t) => t.id)).toEqual([
      "copilot",
      "claude-code",
      "codex",
      "cursor",
      "windsurf",
      "vscode",
      "gemini",
      "claude-desktop"
    ]);
    expect(tools.filter((t) => t.detected).map((t) => t.id)).toEqual(["cursor"]);
    expect(resolveRequestedTools(undefined, { environment: linuxEnv() })).toEqual(["cursor"]);
  });

  it("installs and removes the Copilot Canvas extension", () => {
    const source = path.join(home, "built-extension");
    write(path.join(source, "extension.mjs"), "export {};");
    write(path.join(source, "public", "index.html"), "<html></html>");
    const env = { homeDir: home, platform: "linux" as const, env: {} };

    const installed = installIntegrationTool("copilot", { environment: env, extensionSourceDir: source });
    expect(installed.configPath).toBe(path.join(home, ".copilot", "extensions", "molecode"));
    expect(fs.existsSync(path.join(installed.configPath, "public", "index.html"))).toBe(true);
    expect(getIntegrationToolStatus("copilot", { environment: env }).installed).toBe(true);

    expect(uninstallIntegrationTool("copilot", { environment: env }).changed).toBe(true);
    expect(fs.existsSync(installed.configPath)).toBe(false);
  });

  it("resolves tool names, aliases and the legacy targets", () => {
    expect(resolveRequestedTools("codex")).toEqual(["codex"]);
    expect(resolveRequestedTools(["cursor,vs-code", "gemini-cli"])).toEqual(["cursor", "vscode", "gemini"]);
    expect(resolveRequestedTools("both")).toEqual(["copilot", "claude-code"]);
    expect(resolveRequestedTools("claude")).toEqual(["claude-code"]);
    expect(resolveRequestedTools("all")).toHaveLength(8);
    expect(() => resolveRequestedTools("notepad")).toThrow(/Unknown tool "notepad"/);
  });

  it("never removes MoleCode from every tool on an empty uninstall request", () => {
    for (const empty of [undefined, "", ",", []]) {
      expect(() => uninstallIntegrations(empty, options())).toThrow(/Say which tool/);
    }
  });
});

describe("Symlinked configs", () => {
  it("updates the file a symlinked config points to and keeps the link", (ctx) => {
    const realConfig = path.join(home, "dotfiles", "cursor-mcp.json");
    const linkPath = path.join(home, ".cursor", "mcp.json");
    write(realConfig, '{ "mcpServers": {} }\n');
    fs.mkdirSync(path.dirname(linkPath), { recursive: true });
    try {
      fs.symlinkSync(realConfig, linkPath, "file");
    } catch {
      ctx.skip(); // Creating symlinks needs Developer Mode or admin rights on Windows.
    }

    installIntegrationTool("cursor", options());

    expect(fs.lstatSync(linkPath).isSymbolicLink()).toBe(true);
    expect(readJson(realConfig).mcpServers.molecode.command).toBe(LAUNCH.command);
  });
});
