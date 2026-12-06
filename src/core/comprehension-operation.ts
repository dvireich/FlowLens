import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CompletePromptOptions } from "../providers/types.js";
import type { DiscoveredConcept } from "./types.js";

export type OperationPromptRunner = (
  prompt: string,
  options?: CompletePromptOptions
) => Promise<{ text: string; provider?: string }>;

/**
 * Typed Input for `SemanticComprehensionOperation` (one shard or reduce merge).
 * Every field carries clear semantics for the agentic operation.
 */
export interface ComprehensionOperationInput {
  /** Execution phase: `"shard"` enriches a bounded set of nodes/stages; `"reduce"` merges shard highlights. */
  phase: "shard" | "reduce";
  /** Repository display name. */
  repoName: string;
  /** Optional Pull Request title & description providing author intent ("Why"). */
  prContext?: {
    number: number;
    title: string;
    bodyExcerpt?: string;
  };
  shardIndex?: number;
  totalShards?: number;
  groupKey?: string;
  subsystems?: Array<{
    id: string;
    name: string;
    kind: string;
    nodeCount: number;
    changedCount: number;
  }>;
  stages: Array<{
    id: string;
    layer: string;
    currentTitle: string;
    currentDescription?: string;
    files?: string[];
  }>;
  subFlows?: Array<{
    id: string;
    stageId: string;
    currentTitle: string;
    nodes: string[];
  }>;
  nodes?: Array<{
    id: string;
    name: string;
    layer: string;
    subsystemId?: string;
    file: string;
    diffStatus: string;
    methods: Array<{ name: string; diffStatus: string }>;
    currentDiffSummary?: string;
    commitNotes?: string[];
    diffExcerpt?: string;
  }>;
  scenarios?: Array<{
    id: string;
    currentTitle: string;
    triggerLabel: string;
    diffStatus: string;
    currentStory: string;
    currentOutcome?: string;
    currentDiffSummary?: string;
    currentChangeRationale?: string;
    steps: Array<{
      id: string;
      nodeId: string;
      currentTitle: string;
      diffStatus: string;
      currentStory: string;
      currentDiffSummary?: string;
      currentChangeRationale?: string;
    }>;
  }>;
  shardHighlights?: Array<{ groupKey: string; narrative: string }>;
}

/**
 * Typed Output produced and structurally validated inside `SemanticComprehensionOperation`.
 */
export interface ComprehensionOperationOutput {
  narrative: string;
  stages: Record<
    string,
    {
      title: string;
      subtitle: string;
      description: string;
    }
  >;
  subFlows: Record<
    string,
    {
      title: string;
      role: string;
      description: string;
    }
  >;
  nodes: Record<
    string,
    {
      role?: string;
      summary: string;
      diffSummary?: string;
      changeRationale?: string;
    }
  >;
  scenarios: Record<
    string,
    {
      title?: string;
      story: string;
      outcome?: string;
      diffSummary?: string;
      changeRationale?: string;
    }
  >;
  scenarioSteps: Record<
    string,
    {
      title?: string;
      role?: string;
      story: string;
      diffSummary?: string;
      changeRationale?: string;
    }
  >;
  concepts: DiscoveredConcept[];
}

export interface ComprehensionOperationResult {
  approved: boolean;
  attempts: number;
  output: ComprehensionOperationOutput | null;
  issues: string[];
}

const MAX_ATTEMPTS = 2;

let cachedSkillMarkdown: string | null = null;

/**
 * Loads the principle-driven `skills/flowlens-comprehension/SKILL.md` rubric from disk
 * (resolving across source checkout, `dist/`, and `.github/extensions/flowlens/`).
 */
export function loadComprehensionSkillMarkdown(): string {
  if (cachedSkillMarkdown !== null) {
    return cachedSkillMarkdown;
  }

  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "skills", "flowlens-comprehension", "SKILL.md"),
    path.resolve(here, "..", "skills", "flowlens-comprehension", "SKILL.md"),
    path.resolve(here, "..", "..", "skills", "flowlens-comprehension", "SKILL.md"),
    path.resolve(process.cwd(), "skills", "flowlens-comprehension", "SKILL.md")
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        cachedSkillMarkdown = fs.readFileSync(candidate, "utf8").trim();
        return cachedSkillMarkdown;
      }
    } catch {
      // Try next candidate path
    }
  }

  cachedSkillMarkdown =
    "Explain behavior and real-world effect using concrete everyday verbs, pair every change with both What Changed and Why It Changed, and surface helpful concept definitions.";
  return cachedSkillMarkdown;
}

function isWithinBounds(value: unknown, minLen: number, maxLen: number): value is string {
  if (typeof value !== "string") return false;
  const len = value.trim().length;
  return len >= minLen && len <= maxLen;
}

/**
 * Objective structural validator for `SemanticComprehensionOperation`.
 * Checks ONLY objective facts: JSON object structure, length bounds, and exact ID membership
 * against `input` — zero hardcoded word blacklists in code.
 */
export function validateComprehensionSubmission(
  input: ComprehensionOperationInput,
  raw: Record<string, unknown> | null
): { approved: boolean; issues: string[]; normalized: ComprehensionOperationOutput | null } {
  if (!raw) {
    return {
      approved: false,
      issues: ["Response did not contain a valid JSON object."],
      normalized: null
    };
  }

  const issues: string[] = [];
  const validStageIds = new Set(input.stages.map((s) => s.id));
  const validSubFlowIds = new Set((input.subFlows ?? []).map((sf) => sf.id));
  const validNodeIds = new Set((input.nodes ?? []).map((n) => n.id));
  const validScenarioIds = new Set((input.scenarios ?? []).map((sc) => sc.id));
  const validScenarioStepIds = new Set(
    (input.scenarios ?? []).flatMap((sc) => sc.steps.map((st) => st.id))
  );

  const narrative = typeof raw.narrative === "string" ? raw.narrative.trim() : "";
  if (narrative.length > 0 && !isWithinBounds(narrative, 10, 560)) {
    issues.push("Field 'narrative' must be between 10 and 560 characters.");
  }

  const stagesOut: ComprehensionOperationOutput["stages"] = {};
  if (raw.stages && typeof raw.stages === "object" && !Array.isArray(raw.stages)) {
    for (const [id, val] of Object.entries(raw.stages as Record<string, unknown>)) {
      if (!validStageIds.has(id)) {
        issues.push(`Unknown stageId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const s = val as Record<string, unknown>;
        stagesOut[id] = {
          title: typeof s.title === "string" ? s.title.trim() : "",
          subtitle: typeof s.subtitle === "string" ? s.subtitle.trim() : "",
          description: typeof s.description === "string" ? s.description.trim() : ""
        };
      }
    }
  }

  const subFlowsOut: ComprehensionOperationOutput["subFlows"] = {};
  if (raw.subFlows && typeof raw.subFlows === "object" && !Array.isArray(raw.subFlows)) {
    for (const [id, val] of Object.entries(raw.subFlows as Record<string, unknown>)) {
      if (!validSubFlowIds.has(id)) {
        issues.push(`Unknown subFlowId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const u = val as Record<string, unknown>;
        subFlowsOut[id] = {
          title: typeof u.title === "string" ? u.title.trim() : "",
          role: typeof u.role === "string" ? u.role.trim() : "",
          description: typeof u.description === "string" ? u.description.trim() : ""
        };
      }
    }
  }

  const nodesOut: ComprehensionOperationOutput["nodes"] = {};
  if (raw.nodes && typeof raw.nodes === "object" && !Array.isArray(raw.nodes)) {
    for (const [id, val] of Object.entries(raw.nodes as Record<string, unknown>)) {
      if (!validNodeIds.has(id)) {
        issues.push(`Unknown nodeId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const n = val as Record<string, unknown>;
        const summary = typeof n.summary === "string" ? n.summary.trim() : "";
        if (summary && !isWithinBounds(summary, 8, 520)) {
          issues.push(`Node '${id}' summary length must be 8..520 chars.`);
        }
        nodesOut[id] = {
          role: typeof n.role === "string" ? n.role.trim() : undefined,
          summary,
          diffSummary:
            typeof n.diffSummary === "string" ? n.diffSummary.trim() : undefined,
          changeRationale:
            typeof n.changeRationale === "string"
              ? n.changeRationale.trim()
              : undefined
        };
      }
    }
  }

  const scenariosOut: ComprehensionOperationOutput["scenarios"] = {};
  if (
    raw.scenarios &&
    typeof raw.scenarios === "object" &&
    !Array.isArray(raw.scenarios)
  ) {
    for (const [id, val] of Object.entries(
      raw.scenarios as Record<string, unknown>
    )) {
      if (!validScenarioIds.has(id)) {
        issues.push(`Unknown scenarioId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const sc = val as Record<string, unknown>;
        const story = typeof sc.story === "string" ? sc.story.trim() : "";
        if (story && !isWithinBounds(story, 8, 560)) {
          issues.push(`Scenario '${id}' story length must be 8..560 chars.`);
        }
        scenariosOut[id] = {
          title: typeof sc.title === "string" ? sc.title.trim() : undefined,
          story,
          outcome:
            typeof sc.outcome === "string" ? sc.outcome.trim() : undefined,
          diffSummary:
            typeof sc.diffSummary === "string"
              ? sc.diffSummary.trim()
              : undefined,
          changeRationale:
            typeof sc.changeRationale === "string"
              ? sc.changeRationale.trim()
              : undefined
        };
      }
    }
  }

  const scenarioStepsOut: ComprehensionOperationOutput["scenarioSteps"] = {};
  if (
    raw.scenarioSteps &&
    typeof raw.scenarioSteps === "object" &&
    !Array.isArray(raw.scenarioSteps)
  ) {
    for (const [id, val] of Object.entries(
      raw.scenarioSteps as Record<string, unknown>
    )) {
      if (!validScenarioStepIds.has(id)) {
        issues.push(`Unknown scenarioStepId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const st = val as Record<string, unknown>;
        const story = typeof st.story === "string" ? st.story.trim() : "";
        if (story && !isWithinBounds(story, 8, 560)) {
          issues.push(`ScenarioStep '${id}' story length must be 8..560 chars.`);
        }
        scenarioStepsOut[id] = {
          title: typeof st.title === "string" ? st.title.trim() : undefined,
          role: typeof st.role === "string" ? st.role.trim() : undefined,
          story,
          diffSummary:
            typeof st.diffSummary === "string"
              ? st.diffSummary.trim()
              : undefined,
          changeRationale:
            typeof st.changeRationale === "string"
              ? st.changeRationale.trim()
              : undefined
        };
      }
    }
  }

  const conceptsOut: DiscoveredConcept[] = [];
  if (Array.isArray(raw.concepts)) {
    for (const item of raw.concepts.slice(0, 12)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const c = item as Record<string, unknown>;
      const term = typeof c.term === "string" ? c.term.trim() : "";
      const fullName = typeof c.fullName === "string" ? c.fullName.trim() : term;
      const shortTip = typeof c.shortTip === "string" ? c.shortTip.trim() : "";
      const detailedExplanation =
        typeof c.detailedExplanation === "string"
          ? c.detailedExplanation.trim()
          : shortTip;
      const concreteExample =
        typeof c.concreteExample === "string" ? c.concreteExample.trim() : "";
      if (term.length >= 2 && shortTip.length >= 10) {
        conceptsOut.push({
          term,
          fullName,
          category:
            typeof c.category === "string" ? c.category.trim() : "Architecture",
          shortTip,
          detailedExplanation,
          concreteExample:
            concreteExample || `Used in ${input.repoName} workflows.`
        });
      }
    }
  }

  return {
    approved: issues.length === 0,
    issues,
    normalized: {
      narrative,
      stages: stagesOut,
      subFlows: subFlowsOut,
      nodes: nodesOut,
      scenarios: scenariosOut,
      scenarioSteps: scenarioStepsOut,
      concepts: conceptsOut
    }
  };
}

function parseJsonObjectFromText(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end <= start) {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function renderOperationPrompt(
  input: ComprehensionOperationInput,
  skillMarkdown: string,
  attempt: number,
  priorIssues: string[]
): string {
  const hasScenarios = Boolean(input.scenarios && input.scenarios.length > 0);
  const scenarioSchemaNote = hasScenarios
    ? ', "scenarios": { [scenarioId]: { "title"?: string, "story": string, "outcome"?: string, "diffSummary"?: string, "changeRationale"?: string } }, "scenarioSteps": { [stepId]: { "title"?: string, "role"?: string, "story": string, "diffSummary"?: string, "changeRationale"?: string } }'
    : "";

  const headerLines = [
    "# Mission",
    input.phase === "reduce"
      ? "Synthesize shard summaries into one clear end-to-end system narrative, unified stage descriptions, and crystal-clear end-to-end scenario & step stories."
      : "Produce clear plain-English explanations of what each part does, what changed, why it changed, and helpful concept definitions.",
    "",
    "# Skill: flowlens-comprehension",
    skillMarkdown,
    "",
    "# Instructions",
    `1. Read the structured JSON input on the final line below (Attempt ${attempt} of ${MAX_ATTEMPTS}).`,
    "2. Apply the flowlens-comprehension principles to write concrete, everyday whiteboard English.",
    input.phase === "reduce"
      ? `3. Submit ONLY valid JSON matching exact IDs: { "narrative": string, "stages": { [stageId]: { "title": string, "subtitle": string, "description": string } }${scenarioSchemaNote} }.`
      : '3. For changed items (diffStatus !== "unchanged"), include both "diffSummary" (what changed behaviorally) and "changeRationale" (why it changed, grounded in commitNotes, prContext, and diffExcerpt). Also include up to 4 domain/technical "concepts" worth hover-defining.',
    input.phase === "reduce"
      ? "4. Do not wrap JSON in commentary."
      : `4. Submit ONLY valid JSON matching exact input IDs: { "narrative": string, "stages": { [stageId]: { "title": string, "subtitle": string, "description": string } }, "subFlows": { [subFlowId]: { "title": string, "role": string, "description": string } }, "nodes": { [nodeId]: { "role": string, "summary": string, "diffSummary"?: string, "changeRationale"?: string } }${scenarioSchemaNote}, "concepts"?: [{ "term": string, "fullName": string, "category": string, "shortTip": string, "detailedExplanation": string, "concreteExample": string }] }.`
  ];

  if (priorIssues.length > 0) {
    headerLines.push(
      "",
      `# Prior Submission Rejected (${MAX_ATTEMPTS - attempt + 1} attempt remaining)`,
      ...priorIssues.map((iss) => `- ${iss}`)
    );
  }

  // Keep JSON input on the final line so both live LLMs and deterministic test harnesses parse it cleanly.
  headerLines.push("", JSON.stringify(input));
  return headerLines.join("\n");
}

/**
 * Self-contained Agentic Operation (`ComprehensionOperationInput` -> `ComprehensionOperationResult`).
 * Loads `skills/flowlens-comprehension/SKILL.md`, validates objective structural invariants,
 * retries with rejection reasons up to `MAX_ATTEMPTS`, and never throws.
 */
export async function runSemanticComprehensionOperation(
  input: ComprehensionOperationInput,
  runner: OperationPromptRunner,
  options?: { timeoutMs?: number }
): Promise<ComprehensionOperationResult> {
  const skillMarkdown = loadComprehensionSkillMarkdown();
  let lastSubmission: ComprehensionOperationOutput | null = null;
  let lastIssues: string[] = [];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const prompt = renderOperationPrompt(
        input,
        skillMarkdown,
        attempt,
        lastIssues
      );
      const completion = await runner(prompt, {
        timeoutMs: options?.timeoutMs ?? 110_000
      });
      const parsed = parseJsonObjectFromText(completion.text);
      const verdict = validateComprehensionSubmission(input, parsed);
      if (verdict.normalized) {
        lastSubmission = verdict.normalized;
      }
      if (verdict.approved && verdict.normalized) {
        return {
          approved: true,
          attempts: attempt,
          output: verdict.normalized,
          issues: []
        };
      }
      lastIssues = verdict.issues;
    } catch (err) {
      lastIssues = [
        err instanceof Error ? err.message : "Model completion failed."
      ];
    }
  }

  return {
    approved: false,
    attempts: MAX_ATTEMPTS,
    output: lastSubmission,
    issues: lastIssues
  };
}
