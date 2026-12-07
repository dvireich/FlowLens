import type { FlowScenario, TriggerKind } from "./types";

/**
 * Turns the snapshot's prose into the short, plain lines the "Where you are"
 * outline shows. The analysis pipeline writes long sentences ("Renders the app
 * screen and handles user interactions, including …"); a row needs only the
 * first sentence, without the inventory of internals that follows.
 */

const DETAIL_CLAUSE =
  /,?\s+(?:including|across|while integrating|by calling|via)\b/i;

export function shortenAtWord(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > maxChars * 0.5 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s·,;:&-]+$/, "")}…`;
}

export function plainOneLiner(
  text: string | undefined | null,
  maxChars = 110
): string {
  const trimmed = (text ?? "").replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  const firstSentence = trimmed.split(/(?<=[.!?])\s+/)[0] ?? trimmed;
  const detail = DETAIL_CLAUSE.exec(firstSentence);
  const core =
    detail && detail.index >= 16
      ? firstSentence.slice(0, detail.index)
      : firstSentence;
  const sentence = `${core.replace(/[\s.,;:!?]+$/, "")}.`;
  const capitalized = sentence.charAt(0).toUpperCase() + sentence.slice(1);
  return shortenAtWord(capitalized, maxChars);
}

/** "FlowLens — Turns any repository into a map." -> "Turns any repository into a map." */
export function systemPurposeSentence(
  narrative: string | undefined | null,
  maxChars = 140
): string {
  const text = (narrative ?? "").trim();
  const dash = text.search(/\s[—–-]\s/);
  const withoutName =
    dash > 0 && dash <= 40 ? text.slice(dash + 3).trim() : text;
  return plainOneLiner(withoutName, maxChars);
}

const PEOPLE_FACING_TRIGGERS: ReadonlySet<TriggerKind> = new Set<TriggerKind>([
  "ui_action",
  "cli_command",
  "mcp_tool",
  "http_route"
]);

export interface JourneyGroup {
  id: "people" | "behind";
  label: string;
  flows: FlowScenario[];
}

/**
 * Top-level journeys split into the ways people start the system and the work it
 * does on its own. A journey something else calls is behind the scenes even when
 * its trigger looks public (an HTTP server started by the CLI, for example).
 */
export function groupJourneys(scenarios: FlowScenario[]): JourneyGroup[] {
  const topLevel = scenarios
    .filter((s) => !s.parentFlowId)
    .sort((a, b) => a.rank - b.rank);
  const people: FlowScenario[] = [];
  const behind: FlowScenario[] = [];
  for (const flow of topLevel) {
    const calledByOtherJourney = (flow.calledFrom?.length ?? 0) > 0;
    if (PEOPLE_FACING_TRIGGERS.has(flow.triggerKind) && !calledByOtherJourney) {
      people.push(flow);
    } else {
      behind.push(flow);
    }
  }
  return [
    { id: "people" as const, label: "How people use it", flows: people },
    {
      id: "behind" as const,
      label: "What happens behind the scenes",
      flows: behind
    }
  ].filter((g) => g.flows.length > 0);
}
