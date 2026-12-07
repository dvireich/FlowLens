import fs from "node:fs";
import path from "node:path";
import { getCacheDir, type PromptCompletionFn, writeJsonCacheAtomic } from "./ai-enricher.js";
import { ARCHITECTURE_LIMITS, buildDeterministicArchitectureDraft } from "./architecture-clustering.js";
import {
  ARCHITECTURE_ROOT_ID,
  type ArchitectureDraftLayer,
  type ArchitectureEvidence,
  ENTRY_KIND_LABELS,
  EXTERNAL_SYSTEM_LABELS,
  finalizeArchitecture,
  GroundingVocabulary,
  splitWords,
  TOOLING_LAYER_ID
} from "./architecture-model.js";
import { parseJsonObjectFromText } from "./comprehension-operation.js";
import { loadSkillMarkdown } from "./skill-loader.js";
import type { ArchitectureModel, TriggerKind } from "./types.js";

/** Above this many modules the operation works on small groups of files instead of single files. */
const MAX_UNITS = 160;
const MAX_ATTEMPTS = 4;
const MAX_NAME_LENGTH = 40;
const MAX_PURPOSE_LENGTH = 240;
const MAX_WHY_LENGTH = 160;
const MAX_IDENTIFIERS_IN_PROSE = 2;
const AI_CALL_TIMEOUT_MS = 240_000;

/** Typed input of the architecture operation: the deterministic evidence about the codebase. */
export interface ArchitectureOperationInput {
  /** Repository display name. */
  repoName: string;
  /** One line on what the project is for, when known. */
  projectPurpose?: string;
  /**
   * The modules to organise. A unit is one file, or for very large repositories a small group of
   * files that belong together. Every unit must end up in exactly one leaf layer.
   */
  units: Array<{
    id: string;
    /** Files the unit covers (a sample when the unit is large). */
    files: string[];
    fileCount: number;
    /** Plain name derived from the file name; a machine draft. */
    title: string;
    /** Classes, services and components it declares. */
    symbols?: string[];
    /** The author's own doc comment, when the code has one. */
    doc?: string;
    /** How the outside world reaches it, when it is an entry point (cli_command, http_route, ...). */
    entryKind?: string;
    /** Functions it offers to other modules: what it does, in the code's own words. */
    operations?: string[];
    /** Outside systems it reads from or writes to. */
    externalSystems?: string[];
    /**
     * Only shared types and contracts, no behaviour. Never a layer of its own: it goes in the leaf of
     * the layer that owns it (whose modules use it most), and using it is not a call.
     */
    sharedKernel?: true;
    /** Ids of the units it imports or calls: the real dependency graph (shared-kernel units are left out). */
    uses: string[];
  }>;
  /** Separately built packages or services detected from their manifests. */
  subsystems?: Array<{ id: string; name: string; rootPath: string }>;
  /** User journeys and the units each runs through. */
  flows: Array<{ id: string; title: string; story: string; units: string[] }>;
  /** A machine grouping from folders and the dependency graph. Use it to see what exists; regroup and rename freely. */
  draft: ArchitectureDraftLayer[];
  /** Objective bounds the submission is checked against. */
  limits: {
    topLevelLayers: [number, number];
    childrenPerLayer: [number, number];
    maxFilesPerLeaf: number;
    maxDepth: number;
  };
}

/** Typed output: the layer tree, big picture first. */
export interface ArchitectureOperationOutput {
  layers: ArchitectureDraftLayer[];
}

export interface ArchitectureOperationResult {
  approved: boolean;
  attempts: number;
  output: ArchitectureOperationOutput | null;
  issues: string[];
}

export type ArchitecturePromptRunner = (
  prompt: string,
  options?: { timeoutMs?: number }
) => Promise<{ text: string; provider?: string }>;

export function loadArchitectureSkillMarkdown(): string {
  return loadSkillMarkdown(
    "flowlens-architecture",
    "Explain the codebase like an engineer's design doc: big picture first, each layer has one clear responsibility, dependencies mostly point one way, name layers by responsibility and not by folder, 3 to 7 children per level."
  );
}

function filesUnder(layer: ArchitectureDraftLayer, unitFiles: ReadonlyMap<string, readonly string[]>): string[] {
  if (layer.children && layer.children.length > 0) return layer.children.flatMap((c) => filesUnder(c, unitFiles));
  return (layer.units ?? []).flatMap((u) => unitFiles.get(u) ?? []);
}

function countLeaves(layers: readonly ArchitectureDraftLayer[]): number {
  return layers.reduce((n, l) => n + (l.children && l.children.length > 0 ? countLeaves(l.children) : 1), 0);
}

function maxBranchDepth(layers: readonly ArchitectureDraftLayer[], depth = 0): number {
  return layers.reduce(
    (max, l) => Math.max(max, l.children && l.children.length > 0 ? maxBranchDepth(l.children, depth + 1) : depth),
    -1
  );
}

/** Folds the deepest layers into their parents until at most `maxLeaves` leaves remain. */
function collapseToLeafBudget(
  layers: ArchitectureDraftLayer[],
  unitFiles: ReadonlyMap<string, readonly string[]>,
  maxLeaves: number
): ArchitectureDraftLayer[] {
  let current = layers;
  while (countLeaves(current) > maxLeaves) {
    const deepest = maxBranchDepth(current);
    if (deepest <= 0) break;
    const collapse = (ls: ArchitectureDraftLayer[], depth: number): ArchitectureDraftLayer[] =>
      ls.map((l) => {
        if (!l.children || l.children.length === 0) return l;
        if (depth === deepest - 1) return { id: l.id, name: l.name, purpose: l.purpose, units: filesUnder(l, unitFiles) };
        return { ...l, children: collapse(l.children, depth + 1) };
      });
    current = collapse(current, 0);
  }
  return current;
}

/**
 * Builds the operation input from the evidence and the deterministic draft. Small and medium repos
 * get one unit per file; large ones get the draft's leaves as units so the prompt stays readable.
 */
export function buildArchitectureOperationInput(
  evidence: ArchitectureEvidence,
  deterministicDraft: ArchitectureDraftLayer[]
): { input: ArchitectureOperationInput; unitFiles: Map<string, string[]> } {
  // Tooling is placed by the host in its own quiet layer; the operation only organises the product.
  const productModules = evidence.modules.filter((m) => !m.tooling);
  const kernel = new Set(productModules.filter((m) => m.sharedKernel).map((m) => m.path));
  const unitFiles = new Map<string, string[]>();
  let draft: ArchitectureDraftLayer[];
  if (productModules.length <= MAX_UNITS) {
    for (const m of productModules) unitFiles.set(m.path, [m.path]);
    draft = deterministicDraft;
  } else {
    const fileUnits = new Map(productModules.map((m) => [m.path, [m.path]]));
    const toGroupUnits = (ls: ArchitectureDraftLayer[]): ArchitectureDraftLayer[] =>
      ls.map((l) => {
        if (l.children && l.children.length > 0) return { ...l, children: toGroupUnits(l.children) };
        const unitId = `unit:${l.id}`;
        unitFiles.set(unitId, filesUnder(l, fileUnits));
        return { ...l, units: [unitId] };
      });
    draft = toGroupUnits(collapseToLeafBudget(deterministicDraft, fileUnits, MAX_UNITS));
  }

  const unitOfFile = new Map<string, string>();
  for (const [unitId, files] of unitFiles) for (const f of files) unitOfFile.set(f, unitId);
  const moduleByPath = new Map(evidence.modules.map((m) => [m.path, m]));
  const groupLabel = new Map<string, string>();
  const labelGroups = (ls: ArchitectureDraftLayer[]): void => {
    for (const l of ls) {
      if (l.children && l.children.length > 0) labelGroups(l.children);
      else for (const u of l.units ?? []) groupLabel.set(u, l.name);
    }
  };
  labelGroups(draft);

  const unitIsKernel = (files: readonly string[]): boolean => files.length > 0 && files.every((f) => kernel.has(f));
  const kernelUnits = new Set(Array.from(unitFiles.entries()).filter(([, files]) => unitIsKernel(files)).map(([id]) => id));
  const units: ArchitectureOperationInput["units"] = Array.from(unitFiles.entries()).map(([id, files]) => {
    const uses = new Set<string>();
    for (const f of files) {
      for (const g of evidence.dependencies.get(f) ?? []) {
        const target = unitOfFile.get(g);
        if (target && target !== id && !kernelUnits.has(target)) uses.add(target);
      }
    }
    const members = files.map((f) => moduleByPath.get(f)).filter((m): m is NonNullable<typeof m> => Boolean(m));
    const single = members.length === 1 ? members[0] : undefined;
    const externalSystems = Array.from(new Set(members.flatMap((m) => m.externalSystems))).map(
      (k) => EXTERNAL_SYSTEM_LABELS[k]
    );
    return {
      id,
      files: files.slice(0, 20),
      fileCount: files.length,
      title: single?.title ?? groupLabel.get(id) ?? id,
      ...(single && single.symbols.length > 0 ? { symbols: single.symbols.slice(0, 5) } : {}),
      ...(single?.doc ? { doc: single.doc } : {}),
      ...(single?.triggerKind ? { entryKind: single.triggerKind } : {}),
      ...(single && single.operations.length > 0 ? { operations: single.operations } : {}),
      ...(externalSystems.length > 0 ? { externalSystems } : {}),
      ...(kernelUnits.has(id) ? { sharedKernel: true as const } : {}),
      uses: Array.from(uses).sort()
    };
  });

  const input: ArchitectureOperationInput = {
    repoName: evidence.repoName,
    ...(evidence.projectPurpose ? { projectPurpose: evidence.projectPurpose } : {}),
    units,
    ...(evidence.subsystems.length > 0 ? { subsystems: evidence.subsystems } : {}),
    flows: evidence.flows.map((f) => ({
      id: f.id,
      title: f.title,
      story: f.story.slice(0, 220),
      units: Array.from(new Set(f.modules.map((m) => unitOfFile.get(m)).filter((u): u is string => Boolean(u)))).slice(0, 24)
    })),
    draft,
    limits: {
      // Shared type units cannot be a layer on their own, so only behaviour units can make up top layers.
      topLevelLayers: [
        Math.min(ARCHITECTURE_LIMITS.topMinChildren, units.filter((u) => !u.sharedKernel).length),
        ARCHITECTURE_LIMITS.maxChildren
      ],
      childrenPerLayer: [ARCHITECTURE_LIMITS.innerMinChildren, ARCHITECTURE_LIMITS.maxChildren],
      maxFilesPerLeaf: ARCHITECTURE_LIMITS.leafMaxFiles,
      maxDepth: ARCHITECTURE_LIMITS.maxDepth
    }
  };
  return { input, unitFiles };
}

function unitVocabulary(unit: ArchitectureOperationInput["units"][number]): string[] {
  const entryLabel = unit.entryKind ? ENTRY_KIND_LABELS[unit.entryKind as TriggerKind] ?? "" : "";
  return splitWords(
    [
      ...unit.files,
      unit.title,
      ...(unit.symbols ?? []),
      ...(unit.operations ?? []),
      unit.doc ?? "",
      unit.entryKind ?? "",
      entryLabel,
      ...(unit.externalSystems ?? [])
    ].join(" ")
  );
}

const MIN_SIGNIFICANT_WORD_LENGTH = 4;

/**
 * Names and purposes must be grounded in the layer's own modules: each needs at least one word
 * (in any inflection) that those modules use in their paths, type and function names, docs, entry
 * kinds or the outside systems they touch. A textbook name or a sentence that would fit any codebase
 * shares no word with them. The vocabulary comes from the input, so no word list decides what is
 * allowed; it is a floor, and the skill asks for plain words rather than echoed identifiers.
 */
function findUngroundedProse(input: ArchitectureOperationInput, layers: readonly ArchitectureDraftLayer[]): string[] {
  const issues: string[] = [];
  const vocabularyByUnit = new Map(input.units.map((u) => [u.id, unitVocabulary(u)]));
  const unitsUnder = (layer: ArchitectureDraftLayer): string[] =>
    layer.children && layer.children.length > 0 ? layer.children.flatMap(unitsUnder) : layer.units ?? [];
  const visit = (layer: ArchitectureDraftLayer): void => {
    const vocabulary = new GroundingVocabulary(unitsUnder(layer).flatMap((u) => vocabularyByUnit.get(u) ?? []));
    const nameWords = Array.from(new Set(splitWords(layer.name)));
    if (layer.name && !nameWords.some((w) => vocabulary.has(w))) {
      issues.push(
        `Layer '${layer.id}' name '${layer.name}' uses only words its own modules never use (${nameWords.join(", ")}); name it after what these modules do.`
      );
    }
    const purposeWords = splitWords(layer.purpose).filter(
      (w) => w.length >= MIN_SIGNIFICANT_WORD_LENGTH && vocabulary.has(w)
    );
    if (layer.purpose && purposeWords.length === 0) {
      issues.push(
        `Layer '${layer.id}' purpose does not say what its modules do; describe what they actually do, using what their files, types and functions show.`
      );
    }
    layer.children?.forEach(visit);
  };
  layers.forEach(visit);
  return issues;
}

function readTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Names that look like code, taken from the input itself (declared symbols and file names), so a
 * sentence that enumerates them can be caught without any hardcoded word list.
 */
class CodeNameEvidence {
  private readonly patterns: RegExp[];

  constructor(input: ArchitectureOperationInput) {
    const names = new Set<string>();
    for (const u of input.units) {
      for (const s of u.symbols ?? []) if (s.length >= 4 && /[a-z0-9][A-Z]|_/.test(s)) names.add(s);
      for (const f of u.files) names.add(path.posix.basename(f));
    }
    this.patterns = Array.from(names).map(
      (n) => new RegExp(`(?<![\\w$.-])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w$])`)
    );
  }

  count(text: string): number {
    return this.patterns.filter((p) => p.test(text)).length;
  }
}

/**
 * The submit check: objective facts only. Every unit sits in exactly one leaf, ids are unique,
 * child counts and leaf sizes are within bounds, every call points at a sibling (calls the graph does
 * not back are dropped), names and purposes are grounded in the layer's own modules, and sentences are
 * within length and do not list code names.
 */
export function validateArchitectureSubmission(
  input: ArchitectureOperationInput,
  raw: Record<string, unknown> | null
): { approved: boolean; issues: string[]; normalized: ArchitectureOperationOutput | null } {
  if (!raw || !Array.isArray(raw.layers) || raw.layers.length === 0) {
    return {
      approved: false,
      issues: ['Response must be a JSON object with a non-empty "layers" array.'],
      normalized: null
    };
  }
  const issues: string[] = [];
  const unitById = new Map(input.units.map((u) => [u.id, u]));
  const placements = new Map<string, string[]>();
  const seenIds = new Set<string>();
  const codeNames = new CodeNameEvidence(input);

  const parseLayer = (rawLayer: unknown, depth: number, where: string): ArchitectureDraftLayer | null => {
    if (!rawLayer || typeof rawLayer !== "object" || Array.isArray(rawLayer)) {
      issues.push(`${where} is not an object.`);
      return null;
    }
    const l = rawLayer as Record<string, unknown>;
    const id = readTrimmed(l.id);
    const label = `Layer '${id || where}'`;
    if (!/^[a-z0-9][a-z0-9.-]*$/.test(id) || id === ARCHITECTURE_ROOT_ID || id === TOOLING_LAYER_ID) {
      issues.push(
        `${label} needs a lowercase kebab-case id (dots allowed, not "${ARCHITECTURE_ROOT_ID}" or "${TOOLING_LAYER_ID}", which are reserved).`
      );
    } else if (seenIds.has(id)) {
      issues.push(`${label} id is used twice; ids must be unique across the whole tree.`);
    }
    seenIds.add(id);

    const name = readTrimmed(l.name);
    if (name.length < 2 || name.length > MAX_NAME_LENGTH) {
      issues.push(`${label} name must be 2..${MAX_NAME_LENGTH} characters.`);
    } else if (/[\\/]|\.(?:[cm]?[jt]sx?|py|cs|go|rs|java)\b/i.test(name)) {
      issues.push(`${label} name '${name}' is a path or file name; name the layer by its responsibility.`);
    }
    const purpose = readTrimmed(l.purpose);
    if (purpose.length < 10 || purpose.length > MAX_PURPOSE_LENGTH) {
      issues.push(`${label} purpose must be one sentence of 10..${MAX_PURPOSE_LENGTH} characters.`);
    } else if (codeNames.count(purpose) > MAX_IDENTIFIERS_IN_PROSE) {
      issues.push(`${label} purpose lists code names; say what the layer is responsible for in plain words.`);
    }
    if (depth >= ARCHITECTURE_LIMITS.maxDepth) {
      issues.push(`${label} is nested deeper than ${ARCHITECTURE_LIMITS.maxDepth} levels.`);
    }

    const calls: Array<{ toLayerId: string; why: string }> = [];
    if (Array.isArray(l.calls)) {
      for (const c of l.calls) {
        if (!c || typeof c !== "object") continue;
        const toLayerId = readTrimmed((c as Record<string, unknown>).toLayerId);
        const why = readTrimmed((c as Record<string, unknown>).why);
        if (!toLayerId) continue;
        if (why.length < 3 || why.length > MAX_WHY_LENGTH) {
          issues.push(`${label} call to '${toLayerId}' needs a short why (3..${MAX_WHY_LENGTH} characters).`);
        } else if (codeNames.count(why) > MAX_IDENTIFIERS_IN_PROSE) {
          issues.push(`${label} call to '${toLayerId}' lists code names in its why; give the plain reason.`);
        }
        calls.push({ toLayerId, why });
      }
    }

    const rawChildren = Array.isArray(l.children) ? l.children : [];
    const rawUnits = Array.isArray(l.units) ? l.units.map((u) => readTrimmed(u)).filter(Boolean) : [];
    if (rawChildren.length > 0) {
      if (rawUnits.length > 0) {
        issues.push(`${label} has both children and units; only leaves hold units, move them into a child.`);
      }
      const children = parseLevel(rawChildren, depth + 1, label);
      return { id, name, purpose, children, calls };
    }
    if (rawUnits.length === 0) {
      issues.push(`${label} is a leaf without units; every leaf must own at least one unit.`);
    }
    let fileCount = 0;
    for (const u of rawUnits) {
      const unit = unitById.get(u);
      if (!unit) {
        issues.push(`${label} lists unknown unit '${u}'.`);
        continue;
      }
      fileCount += unit.fileCount;
      placements.set(u, [...(placements.get(u) ?? []), id]);
    }
    if (rawUnits.length > 0 && rawUnits.every((u) => unitById.get(u)?.sharedKernel)) {
      issues.push(
        `${label} holds only shared type modules (${rawUnits.slice(0, 4).join(", ")}); they are not a layer of their own, so put each in a leaf of the layer whose modules use it most.`
      );
    }
    if (rawUnits.length > 1 && fileCount > input.limits.maxFilesPerLeaf) {
      issues.push(
        `${label} holds ${fileCount} files; a leaf is a small cohesive group of at most ${input.limits.maxFilesPerLeaf}, so split it into sub-layers.`
      );
    }
    return { id, name, purpose, units: rawUnits, calls };
  };

  const unitsUnder = (layer: ArchitectureDraftLayer): string[] =>
    layer.children && layer.children.length > 0 ? layer.children.flatMap(unitsUnder) : layer.units ?? [];

  const parseLevel = (rawLayers: unknown[], depth: number, where: string): ArchitectureDraftLayer[] => {
    const [min, max] = depth === 0 ? input.limits.topLevelLayers : input.limits.childrenPerLayer;
    if (rawLayers.length < min || rawLayers.length > max) {
      issues.push(
        depth === 0
          ? `The top level has ${rawLayers.length} layers; it must have ${min}..${max}.`
          : `${where} has ${rawLayers.length} children; a layer splits into ${min}..${max} sub-layers.`
      );
    }
    const layers = rawLayers
      .map((r, i) => parseLayer(r, depth, `${where} child ${i + 1}`))
      .filter((l): l is ArchitectureDraftLayer => l !== null);

    // A call is a fact about the graph: some unit in this layer must use some unit in the sibling.
    // Calls the graph does not back are dropped rather than rejected: the host draws every call from
    // the graph anyway, so they only cost the model an attempt.
    const siblingUnits = new Map(layers.map((l) => [l.id, new Set(unitsUnder(l))]));
    for (const layer of layers) {
      const mine = siblingUnits.get(layer.id)!;
      const kept: Array<{ toLayerId: string; why: string }> = [];
      for (const call of layer.calls ?? []) {
        const target = siblingUnits.get(call.toLayerId);
        if (!target || call.toLayerId === layer.id) {
          strayCalls.push({
            from: layer.id,
            to: call.toLayerId,
            siblings: layers.map((l) => l.id).filter((id) => id !== layer.id)
          });
          continue;
        }
        if (Array.from(mine).some((u) => unitById.get(u)?.uses.some((t) => target.has(t)))) kept.push(call);
      }
      layer.calls = kept;
    }
    return layers;
  };

  const strayCalls: Array<{ from: string; to: string; siblings: string[] }> = [];
  const layers = parseLevel(raw.layers as unknown[], 0, "The top level");
  issues.push(...findUngroundedProse(input, layers));

  // Explain where a call between layers of different parents is drawn, so the fix is obvious.
  const parentOf = new Map<string, string | undefined>();
  const recordParents = (ls: ArchitectureDraftLayer[], parent: string | undefined): void => {
    for (const l of ls) {
      parentOf.set(l.id, parent);
      if (l.children) recordParents(l.children, l.id);
    }
  };
  recordParents(layers, undefined);
  const chainOf = (id: string): string[] => {
    const chain: string[] = [];
    for (let cur: string | undefined = id; cur !== undefined && parentOf.has(cur); cur = parentOf.get(cur)) chain.push(cur);
    return chain;
  };
  for (const stray of strayCalls) {
    const siblings = stray.siblings.length > 0 ? stray.siblings.join(", ") : "none";
    const base = `Layer '${stray.from}' calls '${stray.to}', which is not one of its siblings (its siblings: ${siblings}). Calls only connect layers that share the same parent`;
    let drawnAt: [string, string] | undefined;
    if (parentOf.has(stray.to)) {
      const targetChain = chainOf(stray.to);
      for (const a of chainOf(stray.from)) {
        const t = targetChain.find((x) => parentOf.get(x) === parentOf.get(a));
        if (t) {
          if (t !== a) drawnAt = [a, t];
          break;
        }
      }
    }
    issues.push(
      drawnAt
        ? `${base}; that dependency belongs on '${drawnAt[0]}' -> '${drawnAt[1]}', so remove it from '${stray.from}'.`
        : `${base}; remove it.`
    );
  }

  const missing = input.units.filter((u) => !placements.has(u.id)).map((u) => u.id);
  if (missing.length > 0) {
    issues.push(`${missing.length} unit(s) are in no leaf; place every unit exactly once: ${missing.slice(0, 12).join(", ")}.`);
  }
  const duplicated = Array.from(placements.entries()).filter(([, at]) => at.length > 1);
  if (duplicated.length > 0) {
    issues.push(
      `${duplicated.length} unit(s) are in more than one leaf: ${duplicated
        .slice(0, 8)
        .map(([u, at]) => `${u} (${at.join(", ")})`)
        .join("; ")}.`
    );
  }

  return { approved: issues.length === 0, issues, normalized: { layers } };
}

function renderPrompt(
  input: ArchitectureOperationInput,
  skillMarkdown: string,
  attempt: number,
  priorIssues: string[],
  priorSubmission: ArchitectureOperationOutput | null
): string {
  const [topMin, topMax] = input.limits.topLevelLayers;
  const [childMin, childMax] = input.limits.childrenPerLayer;
  const lines = [
    "# Mission",
    "Cut this codebase into its real architecture layers the way an engineer explains a design: the big picture first, then each layer split into the sub-layers it is made of, down to small cohesive groups of modules. Success: a newcomer reading only the layer names, purposes and calls understands how the code is structured and which part calls which.",
    "",
    "# Skill: flowlens-architecture",
    skillMarkdown,
    "",
    "# Instructions",
    `1. Read the JSON input on the last line (attempt ${attempt} of ${MAX_ATTEMPTS}). \`units\` are the product's modules with what the code says about them (files, types, functions, docs, entry kinds, outside systems), \`uses\` is the real import and call graph, \`flows\` are the user journeys and \`draft\` is a machine grouping from folders and the graph: use it to see what exists, then regroup and rename freely. Tooling outside the product is already set aside. You may open the files in the repository when a unit's evidence is not enough.`,
    `2. Decide the top level first: ${topMin} to ${topMax} layers that together are the whole product.`,
    `3. Split every layer that holds more than ${input.limits.maxFilesPerLeaf} files into ${childMin} to ${childMax} sub-layers, and keep going until each leaf is a small cohesive group. Let the code decide the depth of each branch. Units marked \`sharedKernel\` are shared types: put each in a leaf of the layer whose modules use it most, never in a layer of their own.`,
    "4. Give each layer a short name for its responsibility and a one-sentence purpose, following the skill, in plain words rather than identifiers. A name or purpose that shares no word with what the layer's own units do (their files, types, functions, docs, entry kinds or outside systems) is rejected as not grounded in this code.",
    "5. For each layer list `calls` to the sibling layers it really depends on (one of its units uses one of theirs), each with a short plain `why`. Siblings are the layers with the same parent (for top-level layers, the other top-level layers): a sub-layer never lists a call to a layer outside its parent, because that dependency is already drawn one level up between their ancestors. Calls the graph does not back are dropped, and real ones you leave out are added for you, so spend your care on the why.",
    `6. Submit ONLY valid JSON: { "layers": [Layer] } where Layer = { "id": unique kebab-case string, "name": string, "purpose": string, "calls": [{ "toLayerId": sibling id, "why": string }], and either "children": [Layer] or "units": [unit id] }. Every unit id goes in exactly one leaf. The host checks the submission and either accepts it or rejects it with reasons. On a rejection you get your previous tree back: fix every reason in it, keep everything the reasons do not mention exactly as it was, and submit the whole tree again. You have ${MAX_ATTEMPTS} attempts in total.`
  ];
  if (priorIssues.length > 0) {
    const remaining = MAX_ATTEMPTS - attempt + 1;
    lines.push(
      "",
      `# Previous submission rejected (${remaining === 1 ? "final attempt" : `${remaining} attempts left`})`,
      ...priorIssues.slice(0, 30).map((i) => `- ${i}`)
    );
    if (priorSubmission) {
      lines.push("", "# Your previous tree (edit it; do not start over)", JSON.stringify(priorSubmission));
    }
  }
  lines.push("", JSON.stringify(input));
  return lines.join("\n");
}

/**
 * The architecture operation: typed evidence in, a validated layer tree out. The submit check is the
 * only judge; on a rejection the model gets the reasons and tries again, up to `MAX_ATTEMPTS`.
 * Never throws: model failures come back as a result that is not approved.
 */
export async function runArchitectureOperation(
  input: ArchitectureOperationInput,
  runner: ArchitecturePromptRunner,
  options?: { timeoutMs?: number; log?: (message: string) => void }
): Promise<ArchitectureOperationResult> {
  const log = options?.log ?? (() => undefined);
  const skill = loadArchitectureSkillMarkdown();
  let lastSubmission: ArchitectureOperationOutput | null = null;
  let issues: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const startedAt = Date.now();
      const completion = await runner(renderPrompt(input, skill, attempt, issues, lastSubmission), {
        timeoutMs: options?.timeoutMs ?? AI_CALL_TIMEOUT_MS
      });
      const verdict = validateArchitectureSubmission(input, parseJsonObjectFromText(completion.text));
      log(
        `architecture attempt ${attempt}: ${verdict.approved ? "accepted" : "rejected"} after ${Date.now() - startedAt}ms` +
          (verdict.issues.length > 0 ? ` (${verdict.issues.slice(0, 3).join(" | ")})` : "")
      );
      if (verdict.normalized) lastSubmission = verdict.normalized;
      if (verdict.approved) {
        return { approved: true, attempts: attempt, output: verdict.normalized, issues: [] };
      }
      issues = verdict.issues;
    } catch (err) {
      issues = [err instanceof Error ? err.message : "Model completion failed."];
      log(`architecture attempt ${attempt}: failed (${issues[0]})`);
    }
  }
  return { approved: false, attempts: MAX_ATTEMPTS, output: lastSubmission, issues };
}

interface CachedArchitecture {
  signature: string;
  unitFiles: Array<[string, string[]]>;
  layers: ArchitectureDraftLayer[];
}

function cacheFileFor(signature: string): string {
  return path.join(getCacheDir(), `architecture-${signature}.json`);
}

/** Accepted trees of this process, so a failed or read-only disk cache never loses one. */
const acceptedInMemory = new Map<string, CachedArchitecture>();

function readCachedArchitecture(signature: string): CachedArchitecture | null {
  const inMemory = acceptedInMemory.get(signature);
  if (inMemory) return inMemory;
  try {
    const file = cacheFileFor(signature);
    if (!fs.existsSync(file)) return null;
    const cached = JSON.parse(fs.readFileSync(file, "utf8")) as CachedArchitecture;
    return cached.signature === signature && Array.isArray(cached.layers) ? cached : null;
  } catch {
    return null;
  }
}

/** The AI tree for this exact module set, if one was accepted before. */
export function loadCachedArchitecture(evidence: ArchitectureEvidence): ArchitectureModel | null {
  const cached = readCachedArchitecture(evidence.signature);
  return cached ? finalizeArchitecture(cached.layers, evidence, new Map(cached.unitFiles), "ai") : null;
}

/**
 * Asks the AI operation for the layer tree and caches an accepted one. Returns null when the model
 * is unavailable or never produced an accepted tree; the caller then keeps the deterministic tree.
 */
export async function refineArchitectureWithAi(
  evidence: ArchitectureEvidence,
  runner: PromptCompletionFn,
  options?: { cwd?: string; log?: (message: string) => void }
): Promise<ArchitectureModel | null> {
  const cached = loadCachedArchitecture(evidence);
  if (cached) return cached;
  // With no behaviour to organise (empty, all tooling or all shared types) the deterministic tree stands.
  if (!evidence.modules.some((m) => !m.tooling && !m.sharedKernel)) return null;
  const { input, unitFiles } = buildArchitectureOperationInput(evidence, buildDeterministicArchitectureDraft(evidence));
  const result = await runArchitectureOperation(
    input,
    (prompt, opts) =>
      runner(prompt, {
        cwd: options?.cwd,
        jsonMode: true,
        timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS
      }),
    { log: options?.log }
  );
  if (!result.approved || !result.output) return null;
  const payload: CachedArchitecture = {
    signature: evidence.signature,
    unitFiles: Array.from(unitFiles.entries()),
    layers: result.output.layers
  };
  acceptedInMemory.set(evidence.signature, payload);
  writeJsonCacheAtomic(cacheFileFor(evidence.signature), payload);
  return finalizeArchitecture(result.output.layers, evidence, unitFiles, "ai");
}
