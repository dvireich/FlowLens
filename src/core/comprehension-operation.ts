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
  /**
   * Execution phase: `"journeys"` writes flow titles and stories first (one fast call, so the map's
   * top level reads well within a minute); `"shard"` enriches a bounded set of nodes/stages;
   * `"reduce"` merges shard highlights.
   */
  phase: "journeys" | "shard" | "reduce";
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
    /** Machine draft of the display title (humanized identifier); rewrite it, never copy it. */
    currentTitle?: string;
    /** Machine draft of the role, derived from structure only. */
    currentRole?: string;
    layer: string;
    subsystemId?: string;
    file: string;
    diffStatus: string;
    /** The author's own doc comment for this part, when the code has one. */
    authorDoc?: string;
    /** Display titles of the parts that call this one (graph evidence). */
    calledBy?: string[];
    /** Display titles of the parts this one calls (graph evidence). */
    calls?: string[];
    /** Outside systems this part reads from or writes to. */
    externalSystems?: string[];
    /** Plain-language form of the checks and branches found in its code. */
    decisions?: string[];
    /** Compact excerpt of the real source: signatures, doc lines and the main body. */
    codeExcerpt?: string;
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
    /** The entry point's own doc comment, when the code has one. */
    entryAuthorDoc?: string;
    /** Compact excerpt of the entry point's real code. */
    entryCodeExcerpt?: string;
    /** Outside systems this journey reaches. */
    externalSystems?: string[];
    steps: Array<{
      id: string;
      nodeId: string;
      currentTitle: string;
      currentRole?: string;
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
      title?: string;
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

const MAX_IDENTIFIERS_IN_PROSE = 2;
const MAX_ROLE_LENGTH = 40;
const MAX_ROLE_WORDS = 5;
const MAX_TITLE_LENGTH = 72;

function normalizeForComparison(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function splitIdentifierWords(identifier: string): string {
  return identifier
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim();
}

/**
 * Objective facts about one submission, measured only against the operation's own input:
 * the identifiers that appear in the code it was shown. No word lists: what counts as "an
 * identifier" comes from the input itself. Only names that look like code (camelCase,
 * PascalCase, snake_case) count, so ordinary verbs that happen to be method names
 * (`create`, `update`, `handle`) never do.
 */
class ProseEvidence {
  private readonly identifierForms: Array<{ raw: RegExp; words: string }>;

  constructor(input: ComprehensionOperationInput) {
    const names = new Set<string>();
    for (const node of input.nodes ?? []) {
      for (const m of node.methods) {
        if (m.name.length >= 4 && /[a-z0-9][A-Z]|_/.test(m.name)) names.add(m.name);
      }
    }
    this.identifierForms = Array.from(names).map((raw) => ({
      raw: new RegExp(`(?<![\\w$])${raw.replace(/\$/g, "\\$")}(?![\\w$])`),
      words: splitIdentifierWords(raw)
    }));
  }

  /** How many distinct identifiers from the input code a sentence names, raw or spelled out. */
  countNamedIdentifiers(text: string): number {
    const lowerText = ` ${normalizeForComparison(text)} `;
    let count = 0;
    for (const form of this.identifierForms) {
      if (form.raw.test(text) || lowerText.includes(` ${form.words} `)) count += 1;
    }
    const calledNames = new Set(text.match(/\b\w+\(\)/g) ?? []);
    return Math.max(count, calledNames.size);
  }
}

/**
 * Returns why a prose field fails an objective rule, or null when it passes. Rules:
 * it must not enumerate code identifiers, and it must not be the machine draft copied back.
 */
function findProseProblem(
  evidence: ProseEvidence,
  text: string,
  draft: string | undefined
): string | null {
  if (evidence.countNamedIdentifiers(text) > MAX_IDENTIFIERS_IN_PROSE) {
    return "names more than two functions or code identifiers; explain the behaviour in plain words instead of listing what the code is called";
  }
  if (draft && normalizeForComparison(text) === normalizeForComparison(draft)) {
    return "repeats the machine draft word for word; write your own explanation from the evidence";
  }
  return null;
}

function findRoleProblem(role: string, layer: string | undefined, title: string | undefined): string | null {
  const normalized = normalizeForComparison(role);
  if (role.length > MAX_ROLE_LENGTH || role.split(/\s+/).length > MAX_ROLE_WORDS) {
    return `must be a short label of at most ${MAX_ROLE_WORDS} words`;
  }
  if (layer && normalized === normalizeForComparison(layer)) {
    return "only repeats the architecture layer; name the job this part does in the journey";
  }
  if (title && normalized === normalizeForComparison(title)) {
    return "only repeats the title; name the job this part does in the journey";
  }
  return null;
}

function readTrimmed(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() : undefined;
}

/**
 * Objective structural validator for `SemanticComprehensionOperation`.
 * Checks ONLY objective facts: JSON object structure, length bounds, exact ID membership,
 * and prose rules measured against `input` itself (identifier enumeration, copied drafts,
 * roles that only repeat a layer or title) - zero hardcoded word blacklists in code.
 * A field that breaks a rule is reported and left out of `normalized`, so a weak field never
 * replaces the existing text even when the operation runs out of attempts.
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
  const evidence = new ProseEvidence(input);
  const validStageIds = new Set(input.stages.map((s) => s.id));
  const validSubFlowIds = new Set((input.subFlows ?? []).map((sf) => sf.id));
  const nodeInputById = new Map((input.nodes ?? []).map((n) => [n.id, n]));
  const scenarioInputById = new Map((input.scenarios ?? []).map((sc) => [sc.id, sc]));
  const stepInputById = new Map(
    (input.scenarios ?? []).flatMap((sc) => sc.steps.map((st) => [st.id, st] as const))
  );

  const acceptProse = (
    label: string,
    value: string | undefined,
    draft?: string
  ): string | undefined => {
    if (!value) return undefined;
    const problem = findProseProblem(evidence, value, draft);
    if (problem) {
      issues.push(`${label} ${problem}.`);
      return undefined;
    }
    return value;
  };

  const acceptRole = (
    label: string,
    value: string | undefined,
    layer: string | undefined,
    title: string | undefined
  ): string | undefined => {
    if (!value) return undefined;
    const problem = findRoleProblem(value, layer, title);
    if (problem) {
      issues.push(`${label} role '${value}' ${problem}.`);
      return undefined;
    }
    return acceptProse(`${label} role`, value);
  };

  const acceptTitle = (
    label: string,
    value: string | undefined,
    draft?: string
  ): string | undefined => {
    if (!value) return undefined;
    if (value.length > MAX_TITLE_LENGTH) {
      issues.push(`${label} title must be at most ${MAX_TITLE_LENGTH} characters.`);
      return undefined;
    }
    return acceptProse(`${label} title`, value, draft);
  };

  let narrative = readTrimmed(raw.narrative) ?? "";
  if (narrative.length > 0 && !isWithinBounds(narrative, 10, 560)) {
    issues.push("Field 'narrative' must be between 10 and 560 characters.");
  }
  narrative = acceptProse("Field 'narrative'", narrative) ?? "";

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
          title: readTrimmed(s.title) ?? "",
          subtitle: readTrimmed(s.subtitle) ?? "",
          description:
            acceptProse(`Stage '${id}' description`, readTrimmed(s.description)) ?? ""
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
          title: readTrimmed(u.title) ?? "",
          role: readTrimmed(u.role) ?? "",
          description:
            acceptProse(`SubFlow '${id}' description`, readTrimmed(u.description)) ?? ""
        };
      }
    }
  }

  const nodesOut: ComprehensionOperationOutput["nodes"] = {};
  if (raw.nodes && typeof raw.nodes === "object" && !Array.isArray(raw.nodes)) {
    for (const [id, val] of Object.entries(raw.nodes as Record<string, unknown>)) {
      const nodeInput = nodeInputById.get(id);
      if (!nodeInput) {
        issues.push(`Unknown nodeId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const n = val as Record<string, unknown>;
        let summary = readTrimmed(n.summary) ?? "";
        if (summary && !isWithinBounds(summary, 8, 520)) {
          issues.push(`Node '${id}' summary length must be 8..520 chars.`);
          summary = "";
        }
        const title = acceptTitle(
          `Node '${id}'`,
          readTrimmed(n.title),
          nodeInput.currentTitle
        );
        nodesOut[id] = {
          title,
          role: acceptRole(
            `Node '${id}'`,
            readTrimmed(n.role),
            nodeInput.layer,
            title ?? nodeInput.currentTitle
          ),
          summary: acceptProse(`Node '${id}' summary`, summary) ?? "",
          diffSummary: acceptProse(`Node '${id}' diffSummary`, readTrimmed(n.diffSummary)),
          changeRationale: acceptProse(
            `Node '${id}' changeRationale`,
            readTrimmed(n.changeRationale)
          )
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
      const scenarioInput = scenarioInputById.get(id);
      if (!scenarioInput) {
        issues.push(`Unknown scenarioId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const sc = val as Record<string, unknown>;
        let story = readTrimmed(sc.story) ?? "";
        if (story && !isWithinBounds(story, 8, 560)) {
          issues.push(`Scenario '${id}' story length must be 8..560 chars.`);
          story = "";
        }
        scenariosOut[id] = {
          title: acceptTitle(
            `Scenario '${id}'`,
            readTrimmed(sc.title),
            scenarioInput.currentTitle
          ),
          story:
            acceptProse(`Scenario '${id}' story`, story, scenarioInput.currentStory) ?? "",
          outcome: acceptProse(
            `Scenario '${id}' outcome`,
            readTrimmed(sc.outcome),
            scenarioInput.currentOutcome
          ),
          diffSummary: acceptProse(
            `Scenario '${id}' diffSummary`,
            readTrimmed(sc.diffSummary)
          ),
          changeRationale: acceptProse(
            `Scenario '${id}' changeRationale`,
            readTrimmed(sc.changeRationale)
          )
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
      const stepInput = stepInputById.get(id);
      if (!stepInput) {
        issues.push(`Unknown scenarioStepId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const st = val as Record<string, unknown>;
        let story = readTrimmed(st.story) ?? "";
        if (story && !isWithinBounds(story, 8, 560)) {
          issues.push(`ScenarioStep '${id}' story length must be 8..560 chars.`);
          story = "";
        }
        const title = acceptTitle(`ScenarioStep '${id}'`, readTrimmed(st.title));
        const stepLayer = nodeInputById.get(stepInput.nodeId)?.layer;
        scenarioStepsOut[id] = {
          title,
          role: acceptRole(
            `ScenarioStep '${id}'`,
            readTrimmed(st.role),
            stepLayer,
            title ?? stepInput.currentTitle
          ),
          story:
            acceptProse(`ScenarioStep '${id}' story`, story, stepInput.currentStory) ?? "",
          diffSummary: acceptProse(
            `ScenarioStep '${id}' diffSummary`,
            readTrimmed(st.diffSummary)
          ),
          changeRationale: acceptProse(
            `ScenarioStep '${id}' changeRationale`,
            readTrimmed(st.changeRationale)
          )
        };
      }
    }
  }

  const missingNodeIds = Array.from(nodeInputById.keys()).filter(
    (id) => !nodesOut[id]?.summary
  );
  if (input.phase === "shard" && missingNodeIds.length > 0) {
    issues.push(
      `No usable summary for ${missingNodeIds.length} node(s); explain every input node: ${missingNodeIds.slice(0, 12).join(", ")}.`
    );
  }
  const missingScenarioIds = Array.from(scenarioInputById.keys()).filter(
    (id) => !scenariosOut[id]?.story
  );
  if (missingScenarioIds.length > 0) {
    issues.push(
      `No usable story for ${missingScenarioIds.length} scenario(s); explain every input scenario: ${missingScenarioIds.slice(0, 12).join(", ")}.`
    );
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
function tryParseObject(candidate: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(candidate) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Every balanced top-level `{...}` span in the text, skipping braces inside JSON strings. */
function findTopLevelObjectSpans(text: string): string[] {
  const spans: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"' && depth > 0) {
      inString = true;
    } else if (ch === "{") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        spans.push(text.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return spans;
}

/**
 * Agents often narrate before answering, wrap JSON in fences, or repeat the answer (pretty, then
 * compact). Takes the last complete JSON object in the reply, which is the final answer.
 */
function parseJsonObjectFromText(rawText: string): Record<string, unknown> | null {
  const whole = tryParseObject(rawText.trim());
  if (whole) return whole;
  const spans = findTopLevelObjectSpans(rawText);
  for (let i = spans.length - 1; i >= 0; i -= 1) {
    const parsed = tryParseObject(spans[i]!);
    if (parsed && Object.keys(parsed).length > 0) return parsed;
  }
  return null;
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

  const mission =
    input.phase === "journeys"
      ? "Write the title, story and outcome of every journey (flow) for someone deciding whether it matters to them: what it does for a person and why they would care. Also write the one-line system narrative."
      : input.phase === "reduce"
        ? "Synthesize shard summaries into one clear end-to-end system narrative, unified stage descriptions, and crystal-clear end-to-end scenario & step stories."
        : "Produce clear plain-English explanations of what each part does, what changed, why it changed, and helpful concept definitions.";
  const journeysSchema =
    '3. Submit ONLY valid JSON: { "narrative": string, "scenarios": { [scenarioId]: { "title": string, "story": string, "outcome": string, "diffSummary"?: string, "changeRationale"?: string } } } with an entry for EVERY input scenario id. Use entryAuthorDoc, entryCodeExcerpt, triggerLabel, externalSystems and the steps to learn what each journey does; never name internal components in the story.';
  const headerLines = [
    "# Mission",
    mission,
    "",
    "# Skill: flowlens-comprehension",
    skillMarkdown,
    "",
    "# Instructions",
    `1. Read the structured JSON input at the end of this prompt (Attempt ${attempt} of ${MAX_ATTEMPTS}).`,
    "2. Apply the flowlens-comprehension principles to write concrete, everyday whiteboard English. Ground every claim in the evidence fields (authorDoc, codeExcerpt, calledBy, calls, externalSystems, decisions, diffExcerpt, commitNotes, prContext, shardHighlights). Fields named current* are machine drafts: use them only to know what exists, never copy their wording. You may read files in the repository (paths are given) when the excerpt is not enough to tell what a part does.",
    input.phase === "journeys"
      ? journeysSchema
      : input.phase === "reduce"
      ? `3. Submit ONLY valid JSON matching exact IDs: { "narrative": string, "stages": { [stageId]: { "title": string, "subtitle": string, "description": string } }${scenarioSchemaNote} }.`
      : '3. For changed items (diffStatus !== "unchanged"), include both "diffSummary" (what changed behaviorally) and "changeRationale" (why it changed, grounded in commitNotes, prContext, and diffExcerpt). Also include up to 4 domain/technical "concepts" worth hover-defining.',
    input.phase !== "shard"
      ? "4. Do not wrap JSON in commentary."
      : `4. Submit ONLY valid JSON matching exact input IDs: { "narrative": string, "stages": { [stageId]: { "title": string, "subtitle": string, "description": string } }, "subFlows": { [subFlowId]: { "title": string, "role": string, "description": string } }, "nodes": { [nodeId]: { "title": string, "role": string, "summary": string, "diffSummary"?: string, "changeRationale"?: string } }${scenarioSchemaNote}, "concepts"?: [{ "term": string, "fullName": string, "category": string, "shortTip": string, "detailedExplanation": string, "concreteExample": string }] }.`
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

function emptyOutput(): ComprehensionOperationOutput {
  return {
    narrative: "",
    stages: {},
    subFlows: {},
    nodes: {},
    scenarios: {},
    scenarioSteps: {},
    concepts: []
  };
}

function mergeDefinedFields<T extends object>(
  target: Record<string, T>,
  fragment: Record<string, T>
): void {
  for (const [id, value] of Object.entries(fragment)) {
    const merged: Record<string, unknown> = { ...((target[id] ?? {}) as Record<string, unknown>) };
    for (const [key, fieldValue] of Object.entries(value)) {
      if (fieldValue !== undefined && fieldValue !== "") {
        merged[key] = fieldValue;
      }
    }
    target[id] = merged as T;
  }
}

function mergeAcceptedFields(
  target: ComprehensionOperationOutput,
  fragment: ComprehensionOperationOutput
): void {
  if (fragment.narrative) target.narrative = fragment.narrative;
  mergeDefinedFields(target.stages, fragment.stages);
  mergeDefinedFields(target.subFlows, fragment.subFlows);
  mergeDefinedFields(target.nodes, fragment.nodes);
  mergeDefinedFields(target.scenarios, fragment.scenarios);
  mergeDefinedFields(target.scenarioSteps, fragment.scenarioSteps);
  const seen = new Set(target.concepts.map((c) => c.term.toLowerCase()));
  for (const concept of fragment.concepts) {
    if (!seen.has(concept.term.toLowerCase())) {
      seen.add(concept.term.toLowerCase());
      target.concepts.push(concept);
    }
  }
}

/**
 * Self-contained Agentic Operation (`ComprehensionOperationInput` -> `ComprehensionOperationResult`).
 * Loads `skills/flowlens-comprehension/SKILL.md`, validates objective structural invariants,
 * retries with rejection reasons up to `MAX_ATTEMPTS`, and never throws.
 */
export async function runSemanticComprehensionOperation(
  input: ComprehensionOperationInput,
  runner: OperationPromptRunner,
  options?: { timeoutMs?: number; log?: (message: string) => void; label?: string }
): Promise<ComprehensionOperationResult> {
  const log = options?.log ?? (() => undefined);
  const label = options?.label ?? input.phase;
  const skillMarkdown = loadComprehensionSkillMarkdown();
  let lastSubmission: ComprehensionOperationOutput | null = null;
  let lastIssues: string[] = [];

  // Fields accepted in an earlier attempt are kept even if a later attempt drops or breaks them.
  const accepted = emptyOutput();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const prompt = renderOperationPrompt(
        input,
        skillMarkdown,
        attempt,
        lastIssues
      );
      const startedAt = Date.now();
      log(`${label} attempt ${attempt}: sending ${prompt.length} chars`);
      const completion = await runner(prompt, {
        timeoutMs: options?.timeoutMs ?? 180_000
      });
      const parsed = parseJsonObjectFromText(completion.text);
      const verdict = validateComprehensionSubmission(input, parsed);
      log(
        `${label} attempt ${attempt}: ${verdict.approved ? "approved" : "rejected"} after ${Date.now() - startedAt}ms via ${completion.provider ?? "provider"}` +
          (verdict.issues.length > 0 ? ` (${verdict.issues.slice(0, 3).join(" | ")})` : "")
      );
      if (verdict.normalized) {
        mergeAcceptedFields(accepted, verdict.normalized);
        lastSubmission = accepted;
      }
      if (verdict.approved && verdict.normalized) {
        return {
          approved: true,
          attempts: attempt,
          output: accepted,
          issues: []
        };
      }
      lastIssues = verdict.issues;
    } catch (err) {
      lastIssues = [
        err instanceof Error ? err.message : "Model completion failed."
      ];
      log(`${label} attempt ${attempt}: failed (${lastIssues[0]})`);
    }
  }

  return {
    approved: false,
    attempts: MAX_ATTEMPTS,
    output: lastSubmission,
    issues: lastIssues
  };
}
