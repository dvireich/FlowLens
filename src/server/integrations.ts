import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

function findPackageRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(dir, "package.json"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export function installCopilotExtension(customDestRoot?: string): {
  installedPath: string;
  filesCopied: number;
} {
  const pkgRoot = findPackageRoot();
  const srcExtDir = path.join(pkgRoot, ".github", "extensions", "molecode");
  const srcExtFile = path.join(srcExtDir, "extension.mjs");

  if (!fs.existsSync(srcExtFile)) {
    throw new Error(
      `Built Copilot extension not found at ${srcExtFile}. Run 'npm run build' first.`
    );
  }

  const copilotHome =
    customDestRoot || process.env.COPILOT_HOME || path.join(os.homedir(), ".copilot");
  const destExtDir = path.join(copilotHome, "extensions", "molecode");

  // Do not overwrite self if src and dest happen to be identical
  if (path.resolve(srcExtDir) !== path.resolve(destExtDir)) {
    fs.mkdirSync(path.dirname(destExtDir), { recursive: true });
    fs.rmSync(destExtDir, { recursive: true, force: true });
    fs.cpSync(srcExtDir, destExtDir, { recursive: true });
  }

  const countFiles = (d: string): number => {
    let count = 0;
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        count += countFiles(path.join(d, ent.name));
      } else {
        count += 1;
      }
    }
    return count;
  };

  return {
    installedPath: destExtDir,
    filesCopied: countFiles(destExtDir)
  };
}

export function installClaudeMcpConfig(customClaudeJsonPath?: string): {
  configPath: string;
} {
  const pkgRoot = findPackageRoot();
  const cliPath = path.join(pkgRoot, "dist", "cli.mjs");
  const configPath =
    customClaudeJsonPath || path.join(os.homedir(), ".claude.json");

  let existing: Record<string, unknown> = {};
  if (fs.existsSync(configPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(configPath, "utf8")) as Record<
        string,
        unknown
      >;
    } catch {
      existing = {};
    }
  }

  const mcpServers =
    (existing.mcpServers as Record<string, unknown> | undefined) ?? {};

  mcpServers.molecode = fs.existsSync(cliPath)
    ? {
        command: process.execPath,
        args: [cliPath, "mcp"]
      }
    : {
        command: "npx",
        args: ["-y", "github:dvireich/MoleCode", "mcp"]
      };

  existing.mcpServers = mcpServers;
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(existing, null, 2), "utf8");

  return { configPath };
}

export function installIntegrations(
  target: "copilot" | "claude" | "both"
): { ok: boolean; details: string; paths: string[] } {
  const messages: string[] = [];
  const paths: string[] = [];

  if (target === "copilot" || target === "both") {
    const res = installCopilotExtension();
    messages.push(
      `Installed MoleCode Copilot Canvas Extension to ${res.installedPath} (${res.filesCopied} files).`
    );
    paths.push(res.installedPath);
  }

  if (target === "claude" || target === "both") {
    const res = installClaudeMcpConfig();
    messages.push(`Registered MoleCode MCP server in ${res.configPath}.`);
    paths.push(res.configPath);
  }

  return {
    ok: true,
    details: messages.join(" "),
    paths
  };
}
