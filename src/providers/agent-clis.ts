import { resolveExecutableInPath } from "./settings-store.js";
import type { AiProviderKind } from "./types.js";

/** Coding-agent CLIs MoleCode can drive headlessly, next to the Copilot and Claude Code CLIs. */
export type AgentCliKind = "codex" | "gemini-cli" | "cursor" | "aider";

/** `ask` answers a question without touching files; `agent` edits files in a worktree. */
export type AgentCliMode = "ask" | "agent";

export interface AgentCliSpec {
  label: string;
  binary: string;
  /** Whether the CLI has a read-only mode MoleCode can use to answer questions. */
  canAnswer: boolean;
}

export const AGENT_CLI_SPECS: Record<AgentCliKind, AgentCliSpec> = {
  codex: { label: "OpenAI Codex CLI", binary: "codex", canAnswer: true },
  "gemini-cli": { label: "Gemini CLI", binary: "gemini", canAnswer: true },
  // The installer also adds a generic `agent` alias; only the unambiguous name is trusted.
  cursor: { label: "Cursor Agent CLI", binary: "cursor-agent", canAnswer: true },
  aider: { label: "Aider", binary: "aider", canAnswer: false }
};

export const AGENT_CLI_KINDS = Object.keys(AGENT_CLI_SPECS) as AgentCliKind[];

export function isAgentCliKind(kind: AiProviderKind | string): kind is AgentCliKind {
  return Object.prototype.hasOwnProperty.call(AGENT_CLI_SPECS, kind);
}

export function isAgentCliInstalled(
  kind: AgentCliKind,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return Boolean(resolveExecutableInPath(AGENT_CLI_SPECS[kind].binary, { env }));
}

export interface AgentCliInvocation {
  args: string[];
  /** Sent on stdin; Codex and Gemini read the prompt there, which has no length limit. */
  stdinText?: string;
}

const GEMINI_STDIN_DIRECTIVE = "Do exactly what the input above asks.";

/**
 * The command line for one headless run. `prompt` travels on stdin for Codex and Gemini, as an
 * argument for Cursor, and through `promptFilePath` (`--message-file`) for Aider.
 */
export function buildAgentCliInvocation(
  kind: AgentCliKind,
  mode: AgentCliMode,
  prompt: string,
  promptFilePath?: string
): AgentCliInvocation {
  switch (kind) {
    case "codex":
      // exec rejects any approval request it can't show, so the agent is told up front it gets none.
      return {
        args: [
          "exec",
          "--sandbox",
          mode === "agent" ? "workspace-write" : "read-only",
          "-c",
          "approval_policy=never",
          "--skip-git-repo-check",
          "-"
        ],
        stdinText: prompt
      };
    case "gemini-cli":
      // A fresh worktree is an untrusted folder, where Gemini ignores --approval-mode.
      return {
        args: [
          "-p",
          GEMINI_STDIN_DIRECTIVE,
          "--skip-trust",
          ...(mode === "agent" ? ["--approval-mode", "yolo"] : [])
        ],
        stdinText: prompt
      };
    case "cursor":
      return {
        args: [
          "-p",
          "--trust",
          "--output-format",
          "text",
          ...(mode === "agent" ? ["--force"] : ["--mode", "ask"]),
          prompt
        ]
      };
    case "aider":
      if (mode === "ask") {
        throw new Error("Aider only makes changes; choose another provider to answer questions.");
      }
      if (!promptFilePath) {
        throw new Error("Aider reads its task from a file; promptFilePath is required.");
      }
      return {
        args: [
          "--message-file",
          promptFilePath,
          "--yes-always",
          "--no-auto-commits",
          "--no-gitignore",
          "--no-check-update",
          "--no-pretty"
        ]
      };
  }
}
