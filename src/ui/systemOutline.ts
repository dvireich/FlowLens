import { translate } from "./i18n";
import type { FlowScenario, TriggerKind } from "./types";

const ENTRY_TRIGGERS: ReadonlySet<TriggerKind> = new Set<TriggerKind>([
  "ui_action",
  "cli_command",
  "mcp_tool",
  "http_route"
]);

export interface FlowGroup {
  id: "entry" | "background";
  label: string;
  flows: FlowScenario[];
}

/**
 * Top-level flows for the "Where you are" outline, split into the ones people
 * start (entry points) and the ones the system runs itself (background). A flow
 * another flow calls is background even when its trigger looks public, such as
 * an HTTP server the CLI starts. Group labels are read in the active UI language.
 */
export function groupJourneys(scenarios: FlowScenario[]): FlowGroup[] {
  const topLevel = scenarios
    .filter((s) => !s.parentFlowId)
    .sort((a, b) => a.rank - b.rank);
  const entry: FlowScenario[] = [];
  const background: FlowScenario[] = [];
  for (const flow of topLevel) {
    const calledByAnotherFlow = (flow.calledFrom?.length ?? 0) > 0;
    if (ENTRY_TRIGGERS.has(flow.triggerKind) && !calledByAnotherFlow) {
      entry.push(flow);
    } else {
      background.push(flow);
    }
  }
  return [
    {
      id: "entry" as const,
      get label() {
        return translate("worldMap.outline.entryPoints");
      },
      flows: entry
    },
    {
      id: "background" as const,
      get label() {
        return translate("worldMap.outline.background");
      },
      flows: background
    }
  ].filter((g) => g.flows.length > 0);
}
