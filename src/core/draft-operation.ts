import type { PromptCompletionFn } from "./ai-enricher.js";
import { ARCHITECTURE_ROOT_ID, findArchitectureLayer } from "./architecture-model.js";
import { parseJsonObjectFromText } from "./comprehension-operation.js";
import {
  designEditKey,
  designEffectKey,
  designModelView,
  findDraftConflicts,
  fitSentence,
  memberModules,
  MAX_NAME_LENGTH,
  MAX_PURPOSE_LENGTH,
  splitMemberIds,
  validateDesignDelta
} from "./design-draft.js";
import { renderLanguageInstruction } from "./language.js";
import { fitLabel, fitSentences } from "./text-fit.js";
import { loadSkillMarkdown } from "./skill-loader.js";
import type { ArchitectureLayerNode, ArchitectureModel, DesignDelta, DraftScope } from "./types.js";
import type { LanguageCode } from "../i18n/index.js";

/**
 * The draft operation: what the user said they want changed, and the level of the map they are
 * looking at, in; a small set of design edits on that level, each with its reason, out. Fast and
 * read-only: it never touches git or the code.
 */

const MAX_ATTEMPTS = 3;
const MAX_EDITS = 8;
const MAX_MODULES_SHOWN = 12;
const MAX_UNDERSTOOD_LENGTH = 240;
/** Layers elsewhere on the map the model is shown, nearest the top first. */
const MAX_ELSEWHERE = 60;
/** Parts elsewhere a draft may say it also needs. */
export const MAX_ALSO_AFFECTS = 3;
const AI_CALL_TIMEOUT_MS = 180_000;
/** The whole operation, every attempt included. */
const DRAFT_DEADLINE_MS = 240_000;
const MIN_ATTEMPT_MS = 15_000;

/** One layer of the level, as the model sees it. */
export interface DraftLayerEvidence {
  id: string;
  name: string;
  purpose: string;
  /** What a split of this layer divides: its sub-layers, or its modules for a leaf. */
  members: Array<{ id: string; name: string }>;
  /** A few of its modules, and how many it has in all. */
  modules: string[];
  moduleCount: number;
  calls: Array<{ toLayerId: string; why: string }>;
}

/** Typed input of the draft operation. */
export interface DraftOperationInput {
  /** Language `understood` and every reason, name and purpose are written in. */
  language: LanguageCode;
  /** The level the draft is drawn on: `root` for the top level, else the layer you dived into. */
  level: { id: string; name: string; purpose: string };
  /** The layers on that level: the only ones an edit may name. */
  layers: DraftLayerEvidence[];
  /** What the user pointed at on the level. */
  scope: DraftScope;
  /** What the user asked for, newest last; the last one is the request to answer now. */
  requests: string[];
  /** The draft so far, when the user is refining it: revise it rather than start over. */
  current?: DraftOperationOutput;
  /** Edits the user looked at and dropped: never propose them again. */
  dropped?: Array<{ summary: string; delta: DesignDelta }>;
  /**
   * Layers elsewhere on the map (not this level, nor the ones that contain it), by id, name and
   * where they sit: the only ones `alsoAffects` may name.
   */
  elsewhere: Array<{ id: string; name: string; path: string }>;
}

export interface DraftOperationEdit {
  delta: DesignDelta;
  reason: string;
}

/** A layer outside the draft's level whose code the change would also need, and why. */
export interface DraftAlsoAffects {
  layerId: string;
  why: string;
}

/** Typed output: what MoleCode understood, and the edits that make it so. */
export interface DraftOperationOutput {
  understood: string;
  edits: DraftOperationEdit[];
  /** Parts elsewhere on the map the change would also need code in (never drawn here). */
  alsoAffects?: DraftAlsoAffects[];
}

export interface DraftOperationResult {
  approved: boolean;
  /** No model answered at all (none set up, or it failed every call), as opposed to answering badly. */
  noModel: boolean;
  attempts: number;
  output: DraftOperationOutput | null;
  issues: string[];
}

export type DraftPromptRunner = PromptCompletionFn;

export function loadDraftSkillMarkdown(): string {
  return loadSkillMarkdown(
    "molecode-design-draft",
    "Turn the request into the fewest design edits on this level that do what was asked. Say what you understood in one plain sentence. Give each edit one plain reason that says what it does for the people who use or work on the code."
  );
}

function evidenceOf(layer: ArchitectureLayerNode): DraftLayerEvidence {
  const memberIds = splitMemberIds(layer);
  const childName = new Map(layer.children.map((c) => [c.id, c.name]));
  return {
    id: layer.id,
    name: layer.name,
    purpose: layer.purpose,
    members: memberIds.map((id) => ({ id, name: childName.get(id) ?? id.split("/").pop() ?? id })),
    modules: layer.modules.length > 0 ? layer.modules.slice(0, MAX_MODULES_SHOWN) : [],
    moduleCount: layer.moduleCount,
    calls: layer.calls.map((c) => ({ toLayerId: c.toLayerId, why: c.why }))
  };
}

/** The input for a level of the full architecture (never a trimmed payload). */
export function buildDraftOperationInput(params: {
  model: ArchitectureModel;
  levelId: string;
  systemName: string;
  scope: DraftScope;
  requests: string[];
  language: LanguageCode;
  current?: DraftOperationOutput;
  dropped?: Array<{ summary: string; delta: DesignDelta }>;
}): DraftOperationInput {
  const { model, levelId } = params;
  const level = levelId === ARCHITECTURE_ROOT_ID ? undefined : findArchitectureLayer(model, levelId);
  const layers = level ? level.children : model.layers;
  return {
    language: params.language,
    level: level
      ? { id: level.id, name: level.name, purpose: level.purpose }
      : { id: ARCHITECTURE_ROOT_ID, name: params.systemName, purpose: "" },
    layers: layers.map(evidenceOf),
    scope: params.scope,
    requests: params.requests,
    ...(params.current ? { current: params.current } : {}),
    ...(params.dropped && params.dropped.length > 0 ? { dropped: params.dropped } : {}),
    elsewhere: layersElsewhere(model, levelId)
  };
}

/**
 * Every layer off the draft's level, nearest the top first, with where it sits ("Engine › Drafts"):
 * not the level's own layers (edits name those), nor the level and the layers that contain it.
 */
export function layersElsewhere(model: ArchitectureModel, levelId: string): Array<{ id: string; name: string; path: string }> {
  const out: Array<{ id: string; name: string; path: string; depth: number }> = [];
  const visit = (nodes: ArchitectureLayerNode[], trail: string[], depth: number, insideLevel: boolean) => {
    for (const node of nodes) {
      const onLevel = (node.parentId ?? ARCHITECTURE_ROOT_ID) === levelId;
      const holdsLevel = node.id === levelId || isAncestorOf(node, levelId);
      if (!onLevel && !holdsLevel && !insideLevel) out.push({ id: node.id, name: node.name, path: [...trail, node.name].join(" › "), depth });
      visit(node.children, [...trail, node.name], depth + 1, insideLevel || onLevel);
    }
  };
  visit(model.layers, [], 0, levelId === ARCHITECTURE_ROOT_ID);
  return out
    .sort((a, b) => a.depth - b.depth)
    .slice(0, MAX_ELSEWHERE)
    .map(({ id, name, path }) => ({ id, name, path }));
}

function isAncestorOf(node: ArchitectureLayerNode, id: string): boolean {
  return node.children.some((c) => c.id === id || isAncestorOf(c, id));
}

function readText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * The model's own words fitted mechanically (a label's head, whole leading sentences), never cut
 * mid-phrase; what still does not fit is left as it is, so the check asks for just that field.
 */
function fitName(name: string): string {
  return fitLabel(name, { min: 1, max: MAX_NAME_LENGTH }) ?? name;
}
function fitProse(text: string, max: number): string {
  // A minimum of one character: a first sentence longer than `max` gives null (kept as written, so
  // the check asks for it again), never an empty string that would quietly erase it.
  return fitSentences(text, 1, max) ?? text;
}

export { fitSentence };

/** The layer ids an edit names, and the members/modules it names inside them. */
function namedLayerIds(delta: DesignDelta): string[] {
  switch (delta.op) {
    case "add-layer":
      return [...delta.calls, ...delta.calledBy];
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
    case "change-behaviour":
      return [delta.layerId];
    case "merge-layers":
      return delta.layerIds;
    case "move-module":
      return [delta.toLayerId];
    case "add-call":
    case "remove-call":
      return [delta.fromId, delta.toId];
  }
}

export interface DraftVerdict {
  approved: boolean;
  issues: string[];
  repairs: string[];
  normalized: DraftOperationOutput | null;
}

/**
 * Checks a submission against the level itself: every edit names real layers of this level and
 * applies to the map as it is, reshapes a layer at most once, and carries a reason. Mechanical
 * slips (a name instead of an id, a missing parent, a call that is already there, a split member
 * left out, an over-long name) are repaired in code; only the model's own decisions are rejected.
 */
export function validateDraftSubmission(
  input: DraftOperationInput,
  model: ArchitectureModel,
  raw: Record<string, unknown> | null
): DraftVerdict {
  const issues: string[] = [];
  const repairs: string[] = [];
  if (!raw) return { approved: false, issues: ["The answer was not a JSON object."], repairs, normalized: null };
  const view = designModelView(model);
  const levelId = input.level.id;
  const onLevel = new Map(input.layers.map((l) => [l.id, l]));
  const byName = new Map(input.layers.map((l) => [l.name.toLocaleLowerCase(), l.id]));
  /** A layer the model named by its name (or with stray spaces or case) becomes its id. */
  const toId = (value: unknown): string => {
    const text = readText(value);
    if (!text || onLevel.has(text) || text === levelId) return text;
    const id = byName.get(text.toLocaleLowerCase()) ?? input.layers.find((l) => l.id.toLocaleLowerCase() === text.toLocaleLowerCase())?.id;
    if (id) repairs.push(`"${text}" read as layer ${id}`);
    return id ?? text;
  };
  const toIds = (value: unknown): string[] => (Array.isArray(value) ? value.map(toId).filter(Boolean) : []);

  let understood = fitProse(readText(raw.understood), MAX_UNDERSTOOD_LENGTH);

  const rawEdits = Array.isArray(raw.edits) ? (raw.edits as unknown[]) : [];
  if (rawEdits.length === 0) issues.push("Give at least one edit: what to change on this level.");
  // Which edits to leave out is the model's call, never a silent cut here.
  if (rawEdits.length > MAX_EDITS) {
    issues.push(`Give at most ${MAX_EDITS} edits; keep only the ones the request needs.`);
  }

  // Modules other edits move away: a split of their layer may leave them out of its parts.
  const movedAway = new Set(
    rawEdits.flatMap((entry) => {
      const e = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
      const fields = (e.delta && typeof e.delta === "object" ? e.delta : e) as Record<string, unknown>;
      return readText(fields.op) === "move-module" && readText(fields.module) ? [readText(fields.module)] : [];
    })
  );
  const edits: DraftOperationEdit[] = [];
  const seen = new Set<string>();
  // A drop is matched on the exact change: dropping "rename to Foo" still allows "rename to Bar".
  const droppedBy = new Map((input.dropped ?? []).map((d) => [designEffectKey(d.delta), d.summary]));
  rawEdits.slice(0, MAX_EDITS).forEach((entry, i) => {
    const e = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const fields = (e.delta && typeof e.delta === "object" ? e.delta : e) as Record<string, unknown>;
    const op = readText(fields.op) as DesignDelta["op"];
    const label = `Edit ${i + 1} (${op || "no op"})`;
    const reason = fitProse(readText(e.reason ?? fields.reason), MAX_PURPOSE_LENGTH);
    let candidate: Record<string, unknown> = { ...fields, op };
    switch (op) {
      case "add-layer": {
        const calls = toIds(fields.calls);
        const calledBy = toIds(fields.calledBy);
        const unknown = [...calls, ...calledBy].filter((id) => !onLevel.has(id));
        if (unknown.length > 0) {
          issues.push(`${label}: calls ${unknown.join(", ")}, which is not a layer on this level; use only the ids in \`layers\`.`);
          return;
        }
        candidate = { ...candidate, parentId: levelId, name: fitName(readText(fields.name)), calls, calledBy };
        break;
      }
      case "split-layer": {
        const layerId = toId(fields.layerId);
        const layer = onLevel.get(layerId);
        const members = layer?.members ?? [];
        const memberId = (value: unknown) => {
          const text = readText(value);
          return members.find((m) => m.id === text || m.name.toLocaleLowerCase() === text.toLocaleLowerCase())?.id ?? text;
        };
        const taken = new Set<string>();
        const twice = new Set<string>();
        const claim = (m: string) => {
          if (!members.some((x) => x.id === m)) return false;
          if (taken.has(m)) {
            twice.add(m);
            return false;
          }
          taken.add(m);
          return true;
        };
        const parts = (Array.isArray(fields.parts) ? (fields.parts as Array<Record<string, unknown>>) : []).map((p) => ({
          name: fitName(readText(p?.name)),
          purpose: fitProse(readText(p?.purpose), MAX_PURPOSE_LENGTH),
          members: (Array.isArray(p?.members) ? p.members : []).map(memberId).filter(claim)
        }));
        if (twice.size > 0) {
          issues.push(`${label}: ${[...twice].join(", ")} ${twice.size === 1 ? "is" : "are"} in more than one part; put every member in exactly one part.`);
          return;
        }
        const left = members.filter((m) => !taken.has(m.id) && !movedAway.has(m.id)).map((m) => m.id);
        if (left.length > 0 && parts.length >= 2) {
          // Where a member belongs is a design decision: ask for it rather than guess.
          issues.push(`${label}: ${left.join(", ")} ${left.length === 1 ? "is" : "are"} in no part; put every member in exactly one part.`);
          return;
        }
        candidate = { ...candidate, layerId, parts };
        break;
      }
      case "merge-layers":
        candidate = { ...candidate, layerIds: toIds(fields.layerIds), name: fitName(readText(fields.name)) };
        break;
      case "rename-layer":
        candidate = { ...candidate, layerId: toId(fields.layerId), name: fitName(readText(fields.name)) };
        break;
      case "remove-layer":
      case "change-behaviour":
        candidate = { ...candidate, layerId: toId(fields.layerId) || (op === "change-behaviour" ? levelId : "") };
        break;
      case "move-module":
        candidate = { ...candidate, toLayerId: toId(fields.toLayerId) };
        break;
      case "add-call":
      case "remove-call":
        candidate = { ...candidate, fromId: toId(fields.fromId), toId: toId(fields.toId) };
        break;
    }

    const check = validateDesignDelta(candidate, model, movedAway);
    if (!check.ok) {
      const codes = new Set(check.errors.map((er) => er.code));
      // Asking for what the map already shows is a slip, not a decision: drop it.
      if (codes.size === 1 && (codes.has("callExists") || codes.has("callMissing") || codes.has("renameUnchanged"))) {
        repairs.push(`${label}: dropped, the map already shows that`);
        return;
      }
      issues.push(
        `${label}: ${check.errors.map((er) => (er.subject ? `${er.code} (${er.subject})` : er.code)).join(", ")}.`
      );
      return;
    }
    const delta = check.delta;
    const outside = namedLayerIds(delta).filter(
      (id) => !onLevel.has(id) && !(delta.op === "change-behaviour" && id === levelId)
    );
    if (outside.length > 0) {
      issues.push(`${label}: names ${outside.join(", ")}, which is not on this level; use only the layers in \`layers\`.`);
      return;
    }
    if (delta.op === "move-module" && !input.layers.some((l) => view.layer(l.id) && isModuleUnder(view.layer(l.id)!, delta.module))) {
      issues.push(`${label}: ${delta.module} is not in a layer on this level.`);
      return;
    }
    const key = designEditKey(delta);
    const droppedAs = droppedBy.get(designEffectKey(delta));
    if (droppedAs !== undefined) {
      issues.push(`${label}: the engineer dropped this exact change ("${droppedAs}"); leave it out.`);
      return;
    }
    if (seen.has(key)) {
      repairs.push(`${label}: dropped, it repeats an earlier edit`);
      return;
    }
    seen.add(key);
    if (!reason) issues.push(`${label}: give a plain \`reason\` saying what it does for the request.`);
    else if (reason.length > MAX_PURPOSE_LENGTH) issues.push(`${label}: keep the \`reason\` to one sentence under ${MAX_PURPOSE_LENGTH} characters.`);
    edits.push({ delta, reason });
  });
  issues.push(...findDraftConflicts(edits.map((e) => e.delta), input.layers, memberModules(model)));
  // A missing one-line understanding is written from the first edit's reason rather than asked again.
  if (!understood && edits[0]?.reason) {
    understood = edits[0].reason;
    repairs.push("understood written from the first edit's reason");
  }
  if (!understood) issues.push("Say in `understood` what you understood the request to be, in one plain sentence.");
  else if (understood.length > MAX_UNDERSTOOD_LENGTH) issues.push(`Keep \`understood\` to one sentence under ${MAX_UNDERSTOOD_LENGTH} characters.`);
  if (rawEdits.length > 0 && edits.length === 0 && issues.length === 0) {
    issues.push("Every edit asked for something the map already shows; change what the request asks for.");
  }
  const alsoAffects = readAlsoAffects(input, model, raw.alsoAffects, issues, repairs);
  const normalized = { understood, edits, ...(alsoAffects.length > 0 ? { alsoAffects } : {}) };
  return { approved: issues.length === 0, issues, repairs, normalized };
}

function isModuleUnder(layer: ArchitectureLayerNode, module: string): boolean {
  return layer.modules.includes(module) || layer.children.some((c) => isModuleUnder(c, module));
}

/**
 * The parts elsewhere the draft says it also needs. Mechanical slips are mended in code (a name for
 * an id, a repeat, a part on this level, which is drawn as an edit instead); a part the map does not
 * have, or more than the few allowed, is the model's call and is sent back.
 */
function readAlsoAffects(input: DraftOperationInput, model: ArchitectureModel, raw: unknown, issues: string[], repairs: string[]): DraftAlsoAffects[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    issues.push("`alsoAffects` must be a list of {layerId, why}.");
    return [];
  }
  const elsewhere = new Map(input.elsewhere.map((l) => [l.id, l]));
  // A name is read as an id only when one part elsewhere has it.
  const byName = new Map<string, string[]>();
  for (const l of input.elsewhere) {
    const key = l.name.toLocaleLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), l.id]);
  }
  // Everything else on the map (this level, what is inside it, what holds it) is drawn here or not a
  // part elsewhere: named by id or name, it is left out rather than sinking the draft.
  const notElsewhere = new Set<string>();
  const walk = (nodes: ArchitectureLayerNode[]) => {
    for (const n of nodes) {
      if (!elsewhere.has(n.id)) notElsewhere.add(n.id).add(n.name.toLocaleLowerCase());
      walk(n.children);
    }
  };
  walk(model.layers);
  notElsewhere.add(input.level.id);
  const out: DraftAlsoAffects[] = [];
  raw.forEach((entry, i) => {
    const e = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const text = readText(e.layerId ?? e.id ?? e.name);
    const named = byName.get(text.toLocaleLowerCase()) ?? [];
    // A name is guessed only when it is one layer's on the whole map.
    const shared = named.length > 1 || (named.length === 1 && notElsewhere.has(text.toLocaleLowerCase()));
    if (!elsewhere.has(text) && shared) {
      issues.push(`alsoAffects ${i + 1}: more than one layer is called "${text}"; give the id of the one you mean from \`elsewhere\`.`);
      return;
    }
    const id = elsewhere.has(text) ? text : named[0];
    if (!id) {
      if (notElsewhere.has(text) || notElsewhere.has(text.toLocaleLowerCase())) {
        repairs.push(`alsoAffects ${i + 1}: ${text} is on this level or holds it (drawn here, not elsewhere); left out`);
      } else issues.push(`alsoAffects ${i + 1}: "${text}" is not one of the layers in \`elsewhere\`; use their ids.`);
      return;
    }
    if (id !== text) repairs.push(`alsoAffects ${i + 1}: "${text}" read as layer ${id}`);
    if (out.some((a) => a.layerId === id)) {
      repairs.push(`alsoAffects ${i + 1}: repeats ${id}; left out`);
      return;
    }
    const why = fitProse(readText(e.why ?? e.reason), MAX_PURPOSE_LENGTH);
    if (!why) issues.push(`alsoAffects ${i + 1}: say in \`why\`, in one plain line, what the change needs there.`);
    else if (why.length > MAX_PURPOSE_LENGTH) issues.push(`alsoAffects ${i + 1}: keep \`why\` to one sentence under ${MAX_PURPOSE_LENGTH} characters.`);
    out.push({ layerId: id, why });
  });
  if (out.length > MAX_ALSO_AFFECTS) issues.push(`Name at most ${MAX_ALSO_AFFECTS} parts in \`alsoAffects\`: only the ones the change truly needs.`);
  return out.slice(0, MAX_ALSO_AFFECTS);
}

function renderScope(input: DraftOperationInput): string {
  const name = (id: string) => input.layers.find((l) => l.id === id)?.name ?? id;
  switch (input.scope.kind) {
    case "level":
      return "the whole level";
    case "layer":
      return `the layer ${name(input.scope.layerId)} (${input.scope.layerId})`;
    case "module":
      return `the module ${input.scope.path} in ${name(input.scope.layerId)}`;
    case "call":
      return `the call from ${name(input.scope.fromId)} to ${name(input.scope.toId)}`;
  }
}

function renderPrompt(
  input: DraftOperationInput,
  skillMarkdown: string,
  attempt: number,
  priorIssues: string[],
  /** The model's previous answer exactly as it gave it, so the issues' edit numbers match it. */
  priorSubmission: Record<string, unknown> | null
): string {
  const lines = [
    "# Mission",
    `An engineer is looking at one level of their code's architecture map and pointed at ${renderScope(input)}. Turn what they asked for (the last entry of \`requests\`) into a draft: the design edits on this level that would make it so. Success: the engineer reads your one-line understanding and the edits drawn on the map, and recognises exactly what they meant, with nothing they did not ask for.`,
    "",
    "# Skill: molecode-design-draft",
    skillMarkdown,
    "",
    "# Language",
    renderLanguageInstruction(input.language),
    "",
    "# Instructions",
    `1. Read the JSON input on the last line (attempt ${attempt} of ${MAX_ATTEMPTS}). \`layers\` are the layers on this level with their purpose, members (what a split divides), some modules and the calls between them.${input.current ? " `current` is the draft so far: revise it to also do the new request, keep the edits the request does not touch exactly as they are, and drop only what the request takes back." : ""}${input.dropped ? " `dropped` are edits the engineer looked at and dropped: never propose them again." : ""}`,
    "2. Use the fewest edits that do what was asked. Name layers only by the ids in `layers` (the level itself is `" + input.level.id + "`).",
    "3. Edits (one JSON object each, with a `reason`):",
    '   {"op":"add-layer","name":…,"purpose":…,"calls":[ids],"calledBy":[ids]} · {"op":"split-layer","layerId":…,"parts":[{"name":…,"purpose":…,"members":[member ids]}]} (every member in exactly one part) · {"op":"merge-layers","layerIds":[ids],"name":…,"purpose":…} · {"op":"rename-layer","layerId":…,"name":…} · {"op":"remove-layer","layerId":…} · {"op":"move-module","module":path,"toLayerId":…} · {"op":"add-call","fromId":…,"toId":…,"why":…} · {"op":"remove-call","fromId":…,"toId":…,"why":…} · {"op":"change-behaviour","layerId":…,"what":one plain line} (when the shape stays and what it does changes; the level id for the whole level).',
    `4. Names are short (under ${MAX_NAME_LENGTH} characters) and plain; purposes, reasons and \`understood\` are one plain sentence each.`,
    input.elsewhere.length > 0
      ? `5. If the change would also need code changed in a part elsewhere on the map (\`elsewhere\`: the layers off this level, with where each sits), name it in \`alsoAffects\` as {"layerId", "why"} with one plain line; at most ${MAX_ALSO_AFFECTS}, only what the change truly needs, and no edits there. Most changes need none: then leave it out.`
      : "5. Draw only on this level.",
    '6. Submit ONLY valid JSON: {"understood": string, "edits": [Edit], "alsoAffects"?: [{"layerId", "why"}]}. The host repairs mechanical slips itself (a name instead of an id, a call already on the map), then accepts the draft or rejects it with reasons. Reply with the JSON once; do not run tools or check it yourself.'
  ];
  if (priorIssues.length > 0) {
    lines.push("", "# Previous submission rejected", ...priorIssues.slice(0, 20).map((i) => `- ${i}`));
    if (priorSubmission) lines.push("", "# Your previous draft (edit it; do not start over)", JSON.stringify(priorSubmission));
  }
  lines.push("", JSON.stringify(input));
  return lines.join("\n");
}

/**
 * Runs the draft operation. The submit check is the only judge; on a rejection the model gets the
 * reasons and its previous draft back. Never throws: failures come back as a result that is not
 * approved, and the caller falls back to keeping the user's words.
 */
export async function runDraftOperation(
  input: DraftOperationInput,
  model: ArchitectureModel,
  runner: DraftPromptRunner,
  options?: { cwd?: string; timeoutMs?: number; deadlineMs?: number; log?: (message: string) => void }
): Promise<DraftOperationResult> {
  const log = options?.log ?? (() => undefined);
  const skill = loadDraftSkillMarkdown();
  // One budget for the whole operation, so retries never keep the engineer waiting longer.
  const deadline = Date.now() + (options?.deadlineMs ?? DRAFT_DEADLINE_MS);
  let last: DraftOperationOutput | null = null;
  let lastRaw: Record<string, unknown> | null = null;
  let issues: string[] = [];
  let attempts = 0;
  let answered = false;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const startedAt = Date.now();
    const remaining = deadline - startedAt;
    if (remaining < MIN_ATTEMPT_MS) {
      log(`draft attempt ${attempt}: skipped, the time for this draft is used up`);
      break;
    }
    attempts = attempt;
    try {
      const completion = await runner(renderPrompt(input, skill, attempt, issues, lastRaw), {
        cwd: options?.cwd,
        jsonMode: true,
        timeoutMs: Math.min(options?.timeoutMs ?? AI_CALL_TIMEOUT_MS, remaining)
      });
      const raw = parseJsonObjectFromText(completion.text);
      const verdict = validateDraftSubmission(input, model, raw);
      if (raw) lastRaw = raw;
      log(
        `draft attempt ${attempt}: ${verdict.approved ? "accepted" : "rejected"} after ${Date.now() - startedAt}ms, ${input.layers.length} layers` +
          (verdict.repairs.length > 0 ? `, ${verdict.repairs.length} repair(s) made in code` : "") +
          (verdict.issues.length > 0 ? ` (${verdict.issues.slice(0, 3).join(" | ")})` : "")
      );
      if (verdict.normalized) last = verdict.normalized;
      answered = true;
      if (verdict.approved) return { approved: true, noModel: false, attempts: attempt, output: verdict.normalized, issues: [] };
      issues = verdict.issues;
    } catch (err) {
      issues = [err instanceof Error ? err.message : "Model completion failed."];
      log(`draft attempt ${attempt}: failed after ${Date.now() - startedAt}ms (${issues[0]})`);
      // Without a working model, more attempts only make the user wait.
      if (attempt === 1) break;
    }
  }
  return { approved: false, noModel: !answered, attempts, output: last, issues };
}
