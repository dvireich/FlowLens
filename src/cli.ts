import { execFile } from "node:child_process";
import { listIntegrationTools } from "./integrations/agent-tools.js";
import { runMcpStdioServer } from "./mcp/mcp-server.js";
import { startMoleCodeServer } from "./server/http-server.js";
import { installIntegrations, uninstallIntegrations } from "./server/integrations.js";
import type { TargetKind } from "./core/types.js";

function openBrowserCrossPlatform(url: string): void {
  if (process.env.MOLECODE_NO_OPEN === "1" || process.env.CI) {
    return;
  }
  try {
    if (process.platform === "win32") {
      execFile("cmd", ["/c", "start", "", url], { windowsHide: true });
    } else if (process.platform === "darwin") {
      execFile("open", [url]);
    } else {
      execFile("xdg-open", [url]);
    }
  } catch {
    // Ignore headless environments without browser launcher
  }
}

/** `--tool codex`, `--tool cursor,vscode`, `--all`, or the older `--copilot`/`--claude`/`--both`. */
function readToolFlags(args: string[]): string[] {
  const tools: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if ((arg === "--tool" || arg === "-t") && args[i + 1]) {
      tools.push(args[++i]!);
    } else if (arg.startsWith("--tool=")) {
      tools.push(arg.slice("--tool=".length));
    } else if (arg === "--all") {
      tools.push("all");
    } else if (arg === "--copilot" || arg === "--claude" || arg === "--both") {
      tools.push(arg.slice(2));
    }
  }
  return tools;
}

function printHelp(): void {
  process.stdout.write(`
MoleCode — Interactive System Flow, Visual Architecture Diff & Agent Control Plane

Usage:
  molecode [target] [options]
  molecode mcp [repo-path]
  molecode install [--tool <tool>[,<tool>...] | --all]
  molecode uninstall --tool <tool>[,<tool>...]
  molecode integrations
  molecode summary [target]

Tools (for install / uninstall):
  copilot, claude-code, codex, cursor, windsurf, vscode, gemini, claude-desktop
  'molecode install' with no --tool adds MoleCode to every tool found on this machine.
  'molecode integrations' lists each tool, whether it was found, and its config file.

Targets:
  .                                                    Current repository (Working Tree vs HEAD)
  /path/to/repo                                        Any local Git repository
  #123  or  owner/repo#123                             Pull Request by number
  https://github.com/owner/repo/pull/123               GitHub Pull Request URL
  https://github.com/owner/repo/tree/feature-branch    GitHub Branch URL
  https://github.com/owner/repo/compare/main...feat    GitHub Branch Comparison URL
  https://dev.azure.com/org/proj/_git/repo/pullrequest/42          Azure DevOps PR URL
  https://org.visualstudio.com/DefaultCollection/proj/_git/repo    Classic Azure DevOps URL

Options:
  --branch <name>       Inspect a branch without checking it out
  --base <ref>          Compare against a specific base ref (default: main/master)
  --pr <number>         Inspect a Pull Request by number
  --port <port>         Port to bind on 127.0.0.1 (default: 4477, or 0 for ephemeral)
  --no-open             Do not open browser automatically
  -h, --help            Show help
`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.includes("-h") || args.includes("--help")) {
    printHelp();
    return;
  }

  const subcmd = args[0];

  if (subcmd === "mcp") {
    const cwd = args[1] ?? process.cwd();
    await runMcpStdioServer(cwd);
    return;
  }

  if (subcmd === "install" || subcmd === "uninstall") {
    const tools = readToolFlags(args.slice(1));
    if (subcmd === "uninstall" && tools.length === 0) {
      throw new Error(
        `Say which tool to remove MoleCode from, e.g. 'molecode uninstall --tool codex' (or --tool all).`
      );
    }
    const res =
      subcmd === "install" ? installIntegrations(tools) : uninstallIntegrations(tools);
    for (const result of res.results) {
      process.stdout.write(`✓ ${result.message}\n`);
      if (result.backupPath) {
        process.stdout.write(`  (the original, with its comments, is saved at ${result.backupPath})\n`);
      }
    }
    for (const error of res.errors) {
      process.stderr.write(`✗ ${error}\n`);
    }
    if (!res.ok) {
      process.exitCode = 1;
    }
    return;
  }

  if (subcmd === "integrations") {
    for (const tool of listIntegrationTools()) {
      const state = tool.installed ? "installed" : tool.detected ? "detected" : "not found";
      process.stdout.write(`${tool.id.padEnd(15)} ${state.padEnd(10)} ${tool.configPath}\n`);
    }
    return;
  }

  const isSummaryOnly = subcmd === "summary";
  const effectiveArgs = isSummaryOnly ? args.slice(1) : args;

  let targetInput: string | undefined;
  let branch: string | undefined;
  let base: string | undefined;
  let pr: string | undefined;
  let port = Number.parseInt(process.env.MOLECODE_PORT ?? "4477", 10);
  let noOpen = false;

  for (let i = 0; i < effectiveArgs.length; i++) {
    const arg = effectiveArgs[i];
    if (arg === "--branch" && effectiveArgs[i + 1]) {
      branch = effectiveArgs[++i];
    } else if (arg === "--base" && effectiveArgs[i + 1]) {
      base = effectiveArgs[++i];
    } else if (arg === "--pr" && effectiveArgs[i + 1]) {
      pr = effectiveArgs[++i];
    } else if (arg === "--port" && effectiveArgs[i + 1]) {
      port = Number.parseInt(effectiveArgs[++i], 10);
    } else if (arg === "--no-open") {
      noOpen = true;
    } else if (!arg.startsWith("-") && !targetInput) {
      targetInput = arg;
    }
  }

  const kind: TargetKind | undefined = pr
    ? "pr"
    : branch && base
      ? "compare"
      : branch
        ? "branch"
        : undefined;

  if (isSummaryOnly) {
    const { MoleCodeEngine } = await import("./core/engine.js");
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
    const snap = await engine.initialize();
    process.stdout.write(
      JSON.stringify(
        {
          target: snap.target.displayLabel,
          forge: snap.target.forge,
          stats: snap.stats,
          mainFlow: snap.mainFlow,
          improvements: snap.improvements
        },
        null,
        2
      ) + "\n"
    );
    engine.dispose();
    return;
  }

  let running;
  try {
    running = await startMoleCodeServer({
      port,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
  } catch {
    // Fallback to ephemeral OS port if 4477 is already in use
    running = await startMoleCodeServer({
      port: 0,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
  }

  const snap = await running.engine.getSnapshot();
  process.stdout.write(
    `\n✨ MoleCode running at ${running.url}\n` +
      `   Target: ${snap.target.displayLabel}\n` +
      `   Graph:  ${snap.mainFlow.stages.length} flow stages · ${snap.stats.totalNodes} components · ✨ ${snap.stats.improvementsCount} improvements\n` +
      `   Press Ctrl+C to stop.\n\n`
  );

  if (!noOpen) {
    openBrowserCrossPlatform(running.url);
  }

  const shutdown = async (): Promise<void> => {
    await running.close();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

main().catch((err: unknown) => {
  process.stderr.write(
    `MoleCode error: ${err instanceof Error ? err.message : String(err)}\n`
  );
  process.exit(1);
});
