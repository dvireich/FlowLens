# MoleCode with your coding tools

MoleCode works with the AI coding tools you already use, in both directions:

1. **MoleCode inside your tool.** GitHub Copilot gets the MoleCode Canvas extension, which opens the map as a canvas beside the chat (tools `molecode_open`, `molecode_summary`, `molecode_pending_feedback`); every other tool gets the MoleCode **MCP server**, so its agent can open the map and read the summary, the flows and your pending review notes (`molecode_*` tools).
2. **Your tool as MoleCode's agent.** When you ask a question or press *Build → agent → PR*, MoleCode can hand the work to Copilot CLI, Claude Code, **Codex CLI**, **Gemini CLI**, **Cursor's agent CLI** or **Aider**. Changes always run in an isolated `git worktree` and come back as a pull request.

## One command

```bash
# Add MoleCode to every tool found on this machine
npx github:dvireich/MoleCode install

# Or to one tool (or a comma-separated list)
npx github:dvireich/MoleCode install --tool codex
npx github:dvireich/MoleCode install --tool cursor,vscode

# See what is found, what has MoleCode, and each config file
npx github:dvireich/MoleCode integrations

# Remove MoleCode from a tool
npx github:dvireich/MoleCode uninstall --tool codex
```

With MoleCode installed globally (`npm i -g github:dvireich/MoleCode`), the same commands are `molecode install --tool codex` and so on. **Settings → Editor & MCP Plugins** in the MoleCode app does the same with one click per tool: it shows each tool's icon, whether it was found and whether MoleCode is in it, with **Install**, **Update** and **Remove**.

Restart the tool after installing so it loads the server. Gemini CLI starts MCP servers only in folders you trust, so trust the project folder when Gemini asks (or run `/permissions`).

### What install does

- **Merges, never replaces.** Only the `molecode` entry is added or removed; every other server and setting in the file stays as it was.
- **Idempotent.** Running it again leaves an up-to-date file untouched.
- **Safe with broken or commented files.** A file that isn't valid JSON is reported and left alone. VS Code and Gemini allow comments in JSON, which a rewrite can't keep, so the original is saved next to it as `<file>.molecode.bak` first.
- **Works on Windows, macOS and Linux**, using each tool's own config location on each system.
- The server starts with this package's own CLI (`node …/dist/cli.mjs mcp`) when MoleCode is installed or checked out, and with `npx -y github:dvireich/MoleCode mcp` (through `cmd /c` on Windows) when it ran from npx.

## Supported tools

| Tool | `--tool` | Config file | Entry MoleCode writes |
|---|---|---|---|
| GitHub Copilot (app & CLI) | `copilot` | `~/.copilot/extensions/molecode/` (or `$COPILOT_HOME`) | The Canvas extension |
| Claude Code | `claude-code` | `~/.claude.json` | `mcpServers.molecode` |
| OpenAI Codex (CLI, IDE extension, app) | `codex` | `~/.codex/config.toml` (or `$CODEX_HOME`) | `[mcp_servers.molecode]` |
| Cursor | `cursor` | `~/.cursor/mcp.json` | `mcpServers.molecode` |
| Windsurf | `windsurf` | `~/.codeium/windsurf/mcp_config.json` | `mcpServers.molecode` |
| VS Code | `vscode` | user `mcp.json` (below) | `servers.molecode` with `"type": "stdio"` |
| Gemini CLI | `gemini` | `~/.gemini/settings.json` | `mcpServers.molecode` |
| Claude Desktop | `claude-desktop` | `claude_desktop_config.json` (below) | `mcpServers.molecode` |

On Windows `~` is `%USERPROFILE%`. The two app-data locations are:

| | Windows | macOS | Linux |
|---|---|---|---|
| VS Code | `%APPDATA%\Code\User\mcp.json` | `~/Library/Application Support/Code/User/mcp.json` | `~/.config/Code/User/mcp.json` |
| Claude Desktop | `%APPDATA%\Claude\claude_desktop_config.json` | `~/Library/Application Support/Claude/claude_desktop_config.json` | `~/.config/Claude/claude_desktop_config.json` |

A tool counts as **found** when its CLI is on `PATH` (`copilot`, `claude`, `codex`, `cursor`/`cursor-agent`, `windsurf`, `code`, `gemini`) or its config folder exists.

**Updating the Copilot extension:** an open MoleCode canvas keeps running the version it started with. Close every MoleCode canvas (or restart Copilot) after installing, so the new version starts. A window that still runs an older version than the installed files says so under the top bar (the page and the server compare their build ids through `/api/health`).

### What the entries look like

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.molecode]
command = "npx"
args = ["-y", "github:dvireich/MoleCode", "mcp"]
```

VS Code (user `mcp.json`):

```json
{
  "servers": {
    "molecode": { "type": "stdio", "command": "npx", "args": ["-y", "github:dvireich/MoleCode", "mcp"] }
  }
}
```

Claude Code, Claude Desktop, Cursor, Windsurf and Gemini CLI:

```json
{
  "mcpServers": {
    "molecode": { "command": "npx", "args": ["-y", "github:dvireich/MoleCode", "mcp"] }
  }
}
```

Any other MCP host takes the same `mcpServers` entry.

## Your tool as MoleCode's agent

Pick the agent in **Settings → AI Engine**. The primary choice answers questions (Ask) and, unless you turn on *Use a separate agent for Pull Request code edits*, also makes the changes. **Verify** and **Test agent** run a real round trip with the chosen tool. *Auto* uses the first tool it finds, in this order: Copilot CLI, Claude Code, Codex, Gemini CLI, Cursor agent, Aider (changes only), then API keys.

| Agent | Settings choice | Ask (read-only) | Build (in the worktree) | Sign in first |
|---|---|---|---|---|
| GitHub Copilot CLI | GitHub Copilot | `copilot -p … --silent` | `copilot -p … --allow-all-tools` | `copilot` → `/login` |
| Claude Code | Claude Code | `claude -p …` | `claude -p … --dangerously-skip-permissions` | `claude` |
| OpenAI Codex CLI | OpenAI Codex | `codex exec --sandbox read-only -c approval_policy=never -` | `codex exec --sandbox workspace-write -c approval_policy=never -` | `codex login` |
| Gemini CLI | Gemini CLI | `gemini -p … --skip-trust` | `gemini -p … --skip-trust --approval-mode yolo` | `gemini` (sign in once) |
| Cursor agent CLI | Cursor Agent | `cursor-agent -p --mode ask …` | `cursor-agent -p --force …` | `cursor-agent login` |
| Aider | Aider (PR agent only) | — | `aider --message-file … --yes-always --no-auto-commits` | an API key for your model, e.g. `OPENAI_API_KEY` |

Notes:

- Codex and Gemini read the prompt from stdin, so long prompts are never cut by command-line limits; Aider reads it from a temporary file; Cursor gets it as an argument (long prompts go through a temporary file it reads).
- Codex runs with `--skip-git-repo-check` and `approval_policy=never` (a headless run can't show approval requests, so the agent works inside its sandbox without asking). Gemini runs with `--skip-trust`, because a fresh worktree is an untrusted folder where Gemini ignores `--approval-mode`. Cursor runs with `--trust` and `--output-format text`. None of them stops at a prompt.
- Aider has no read-only answer mode MoleCode can use, so it is offered only as the pull-request agent; questions stay on your primary provider.
- Cursor became Grok Build on 30 November 2026. Its app keeps reading `~/.cursor/mcp.json` and its agent CLI keeps working as `cursor-agent` (or `agent`), which is what MoleCode runs.
- MoleCode commits the agent's changes itself, which is why Aider runs with `--no-auto-commits`.
