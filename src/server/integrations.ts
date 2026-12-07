import {
  INTEGRATION_TOOL_IDS,
  installIntegrationTool,
  listIntegrationTools,
  resolveIntegrationToolId,
  uninstallIntegrationTool,
  type IntegrationChangeResult,
  type IntegrationOptions,
  type IntegrationToolId
} from "../integrations/agent-tools.js";

export interface IntegrationsChangeSummary {
  ok: boolean;
  details: string;
  paths: string[];
  results: IntegrationChangeResult[];
  errors: string[];
}

/**
 * Turns a request (`codex`, `"cursor,vscode"`, an array, or the legacy `both`/`claude`/`mcp`)
 * into tool ids. `all` means every tool and `detected` the tools on this machine; an empty
 * request means `detected` for install, but is refused for uninstall so nothing is removed by accident.
 */
export function resolveRequestedTools(
  requested: unknown,
  options?: IntegrationOptions,
  emptyRequest: "detected" | "refuse" = "detected"
): IntegrationToolId[] {
  const parts = (Array.isArray(requested) ? requested : [requested])
    .flatMap((value) => (typeof value === "string" ? value.split(",") : []))
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0);

  if (parts.length === 0 && emptyRequest === "refuse") {
    throw new Error("Say which tool to change, e.g. 'codex', or 'all'.");
  }
  if (parts.length === 0 || parts.includes("detected")) {
    const detected = listIntegrationTools(options)
      .filter((tool) => tool.detected)
      .map((tool) => tool.id);
    return detected.length > 0 ? detected : ["copilot", "claude-code"];
  }
  if (parts.includes("all")) {
    return [...INTEGRATION_TOOL_IDS];
  }

  const ids = new Set<IntegrationToolId>();
  for (const part of parts) {
    const expanded: (IntegrationToolId | undefined)[] =
      part === "both" ? ["copilot", "claude-code"] : [resolveIntegrationToolId(part)];
    for (const id of expanded) {
      if (!id) {
        throw new Error(
          `Unknown tool "${part}". Use one of: ${INTEGRATION_TOOL_IDS.join(", ")}, all, detected.`
        );
      }
      ids.add(id);
    }
  }
  return [...ids];
}

function applyToTools(
  tools: IntegrationToolId[],
  change: (id: IntegrationToolId) => IntegrationChangeResult
): IntegrationsChangeSummary {
  const results: IntegrationChangeResult[] = [];
  const errors: string[] = [];
  for (const id of tools) {
    try {
      results.push(change(id));
    } catch (error) {
      errors.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return {
    ok: errors.length === 0,
    details: [...results.map((r) => r.message), ...errors].join(" "),
    paths: results.map((r) => r.configPath),
    results,
    errors
  };
}

export function installIntegrations(
  requested: unknown,
  options?: IntegrationOptions
): IntegrationsChangeSummary {
  return applyToTools(resolveRequestedTools(requested, options), (id) =>
    installIntegrationTool(id, options)
  );
}

export function uninstallIntegrations(
  requested: unknown,
  options?: IntegrationOptions
): IntegrationsChangeSummary {
  return applyToTools(resolveRequestedTools(requested, options, "refuse"), (id) =>
    uninstallIntegrationTool(id, options)
  );
}
