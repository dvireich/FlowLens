import type { IntegrationToolId } from "../types";

export type AgentToolIconId = IntegrationToolId | "aider";

// One literal `new URL` per file so Vite bundles each icon; README uses the same files.
const TOOL_ICON_URLS: Record<AgentToolIconId, string> = {
  copilot: new URL("../../../assets/brand/tools/copilot.svg", import.meta.url).href,
  "claude-code": new URL("../../../assets/brand/tools/claude-code.svg", import.meta.url).href,
  "claude-desktop": new URL("../../../assets/brand/tools/claude-desktop.svg", import.meta.url).href,
  codex: new URL("../../../assets/brand/tools/codex.svg", import.meta.url).href,
  cursor: new URL("../../../assets/brand/tools/cursor.svg", import.meta.url).href,
  windsurf: new URL("../../../assets/brand/tools/windsurf.svg", import.meta.url).href,
  vscode: new URL("../../../assets/brand/tools/vscode.svg", import.meta.url).href,
  gemini: new URL("../../../assets/brand/tools/gemini.svg", import.meta.url).href,
  aider: new URL("../../../assets/brand/tools/aider.svg", import.meta.url).href
};

export function AgentToolIcon({ id, size = 32 }: { id: AgentToolIconId; size?: number }) {
  return (
    <img
      className="fl-tool-icon"
      src={TOOL_ICON_URLS[id]}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
