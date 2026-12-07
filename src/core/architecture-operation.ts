import fs from "node:fs";
import path from "node:path";
import { getCacheDir, type PromptCompletionFn, writeJsonCacheAtomic } from "./ai-enricher.js";
import {
  ARCHITECTURE_LIMITS,
  buildDeterministicArchitectureDraft,
  buildDeterministicSubLayers,
  plainCallReasons
} from "./architecture-clustering.js";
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
import { renderLanguageInstruction } from "./language.js";
import { loadSkillMarkdown } from "./skill-loader.js";
import type { ArchitectureModel, TriggerKind } from "./types.js";
import { DEFAULT_LANGUAGE, type LanguageCode } from "../i18n/index.js";

/** Above this many modules the operation works on small groups of files instead of single files. */
const MAX_UNITS = 160;
const MAX_ATTEMPTS = 4;
const MAX_NAME_LENGTH = 40;
const MAX_PURPOSE_LENGTH = 240;
const MAX_WHY_LENGTH = 160;
const MAX_IDENTIFIERS_IN_PROSE = 2;
// The whole tree is one large answer; slow providers have needed just over four minutes for it.
const AI_CALL_TIMEOUT_MS = 480_000;

/** Typed input of the architecture operation: the deterministic evidence about the codebase. */
export interface ArchitectureOperationInput {
  /** Language every layer name, purpose and call reason is written in. */
  language: LanguageCode;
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
    /** Only re-exports other modules (a package index): no behaviour, so never a layer of its own. */
    reExportsOnly?: true;
    /** For shared-kernel units: the units that use these types, so their owner is clear. */
    usedBy?: string[];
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
    "molecode-architecture",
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
    const usedBy = kernelUnits.has(id)
      ? Array.from(unitFiles.entries())
          .filter(([other, otherFiles]) => other !== id && otherFiles.some((f) => files.some((k) => evidence.dependencies.get(f)?.has(k))))
          .map(([other]) => other)
          .sort()
      : [];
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
      ...(kernelUnits.has(id) ? { sharedKernel: true as const, usedBy } : {}),
      ...(single?.reExportsOnly ? { reExportsOnly: true as const } : {}),
      uses: Array.from(uses).sort()
    };
  });

  const input: ArchitectureOperationInput = {
    language: evidence.language ?? DEFAULT_LANGUAGE,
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
 * Code is written with English words, so names and purposes can be checked word by word against it
 * only when they are written in English too; prose in another language is checked by the model's
 * own instructions instead.
 */
const CODE_VOCABULARY_LANGUAGE: LanguageCode = "en";

/**
 * Names and purposes must be grounded in the layer's own modules: each needs at least one word
 * (in any inflection) that those modules use in their paths, type and function names, docs, entry
 * kinds or the outside systems they touch. A textbook name or a sentence that would fit any codebase
 * shares no word with them. The vocabulary comes from the input, so no word list decides what is
 * allowed; it is a floor, and the skill asks for plain words rather than echoed identifiers.
 */
function findUngroundedProse(input: ArchitectureOperationInput, layers: readonly ArchitectureDraftLayer[]): string[] {
  if (input.language !== CODE_VOCABULARY_LANGUAGE) return [];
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

/** Shared types and re-export indexes do nothing themselves, so they never make a layer alone. */
function withoutBehaviour(unit: ArchitectureOperationInput["units"][number] | undefined): boolean {
  return Boolean(unit?.sharedKernel || unit?.reExportsOnly);
}

function slugifyId(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9.]+/g, "-")
      .replace(/^[-.]+|[-.]+$/g, "") || "layer"
  );
}

/** Reads the submitted tree as given; nothing is judged here. */
function parseSubmittedTree(rawLayers: unknown[]): ArchitectureDraftLayer[] {
  const parse = (raw: unknown): ArchitectureDraftLayer | null => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const l = raw as Record<string, unknown>;
    const calls = Array.isArray(l.calls)
      ? l.calls
          .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === "object")
          .map((c) => ({ toLayerId: readTrimmed(c.toLayerId), why: readTrimmed(c.why) }))
          .filter((c) => c.toLayerId)
      : [];
    const children = Array.isArray(l.children)
      ? l.children.map(parse).filter((x): x is ArchitectureDraftLayer => x !== null)
      : [];
    const units = Array.isArray(l.units) ? l.units.map(readTrimmed).filter(Boolean) : [];
    return {
      id: readTrimmed(l.id),
      name: readTrimmed(l.name),
      purpose: readTrimmed(l.purpose),
      calls,
      ...(children.length > 0 ? { children } : {}),
      ...(units.length > 0 ? { units } : {})
    };
  };
  return rawLayers.map(parse).filter((x): x is ArchitectureDraftLayer => x !== null);
}

/**
 * Fixes everything mechanical in code instead of spending a model attempt on it: ids are made valid
 * and unique; unknown and repeated units are dropped; units outside any leaf (missing, sitting next
 * to children, or in a leaf of only shared types) go to the leaf whose units they work with most;
 * empty layers are removed and single-child layers collapsed; calls that are not between siblings or
 * that the graph does not back are dropped, and a why that is not a short plain sentence is left for
 * the host to write. Returns what it changed, for the log.
 */
function repairSubmittedTree(input: ArchitectureOperationInput, layers: ArchitectureDraftLayer[]): string[] {
  const repairs: string[] = [];
  const unitById = new Map(input.units.map((u) => [u.id, u]));
  const codeNames = new CodeNameEvidence(input);

  // Ids: valid, unreserved and unique, with calls following any renamed id.
  const seen = new Set<string>();
  const renamed = new Map<string, string>();
  const fixIds = (ls: ArchitectureDraftLayer[]): void => {
    for (const l of ls) {
      let id = /^[a-z0-9][a-z0-9.-]*$/.test(l.id) ? l.id : slugifyId(l.id || l.name);
      if (id === ARCHITECTURE_ROOT_ID || id === TOOLING_LAYER_ID) id = `${id}-layer`;
      let unique = id;
      for (let n = 2; seen.has(unique); n += 1) unique = `${id}-${n}`;
      if (unique !== l.id) {
        if (!renamed.has(l.id)) renamed.set(l.id, unique);
        repairs.push(`renamed id '${l.id}' to '${unique}'`);
        l.id = unique;
      }
      seen.add(unique);
      fixIds(l.children ?? []);
    }
  };
  fixIds(layers);

  // Units: each known unit in exactly one leaf, leaves first; units on a layer that also has
  // children, or in a leaf of only shared types, wait to be placed with the rest.
  const placed = new Set<string>();
  const waiting: string[] = [];
  const known = (u: string): boolean => {
    if (unitById.has(u)) return true;
    repairs.push(`dropped unknown unit '${u}'`);
    return false;
  };
  const placeLeaves = (ls: ArchitectureDraftLayer[]): void => {
    for (const l of ls) {
      const own = (l.units ?? []).filter(known);
      if (l.children && l.children.length > 0) {
        waiting.push(...own);
        delete l.units;
        placeLeaves(l.children);
        continue;
      }
      if (own.length > 0 && own.every((u) => withoutBehaviour(unitById.get(u)))) {
        waiting.push(...own);
        repairs.push(`folded layer '${l.id}' of shared types or re-exports into its owners`);
        delete l.units;
        continue;
      }
      l.units = own.filter((u) => {
        if (placed.has(u)) {
          repairs.push(`dropped repeated unit '${u}' from '${l.id}'`);
          return false;
        }
        placed.add(u);
        return true;
      });
    }
  };
  placeLeaves(layers);
  const homeless = Array.from(new Set(waiting.filter((u) => !placed.has(u))));
  const missing = input.units.filter((u) => !placed.has(u.id) && !homeless.includes(u.id)).map((u) => u.id);
  if (missing.length > 0) repairs.push(`placed ${missing.length} missing unit(s)`);
  homeless.push(...missing);

  // Empty layers go; a layer with one child becomes that child's content.
  const tidy = (ls: ArchitectureDraftLayer[]): ArchitectureDraftLayer[] =>
    ls
      .map((l) => {
        if (!l.children) return l;
        const children = tidy(l.children);
        if (children.length === 0) return { ...l, children: undefined };
        if (children.length === 1) {
          const only = children[0]!;
          return { ...l, children: only.children, units: only.children ? undefined : only.units };
        }
        return { ...l, children };
      })
      .filter((l) => (l.children && l.children.length > 0) || (l.units && l.units.length > 0));
  let tidied = tidy(layers);

  // Homeless units join the leaf whose units they use or are used by most (same folder breaks ties).
  if (homeless.length > 0) {
    const leaves: ArchitectureDraftLayer[] = [];
    const collect = (ls: ArchitectureDraftLayer[]): void =>
      ls.forEach((l) => (l.children && l.children.length > 0 ? collect(l.children) : leaves.push(l)));
    collect(tidied);
    const behaviourLeaves = leaves.filter((l) => (l.units ?? []).some((u) => !withoutBehaviour(unitById.get(u))));
    const candidates = behaviourLeaves.length > 0 ? behaviourLeaves : leaves;
    const folderOf = (unitId: string): string => path.posix.dirname(unitById.get(unitId)?.files[0] ?? unitId);
    for (const u of homeless) {
      const unit = unitById.get(u)!;
      const related = new Set([...unit.uses, ...(unit.usedBy ?? [])]);
      for (const other of input.units) if (other.uses.includes(u)) related.add(other.id);
      const score = (leaf: ArchitectureDraftLayer): number[] => [
        (leaf.units ?? []).filter((x) => related.has(x)).length,
        (leaf.units ?? []).filter((x) => folderOf(x) === folderOf(u)).length,
        (leaf.units ?? []).length
      ];
      const best = [...candidates].sort((a, b) => {
        const [sa, sb] = [score(a), score(b)];
        return sb[0]! - sa[0]! || sb[1]! - sa[1]! || sb[2]! - sa[2]!;
      })[0];
      if (best) best.units = [...(best.units ?? []), u];
    }
    tidied = tidy(tidied);
  }
  layers.splice(0, layers.length, ...tidied);

  // Calls: only between siblings, only when the graph backs them, with a plain why or none.
  const unitsUnder = (layer: ArchitectureDraftLayer): string[] =>
    layer.children && layer.children.length > 0 ? layer.children.flatMap(unitsUnder) : layer.units ?? [];
  const fixCalls = (siblings: ArchitectureDraftLayer[]): void => {
    const unitsOf = new Map(siblings.map((l) => [l.id, new Set(unitsUnder(l))]));
    for (const layer of siblings) {
      const mine = unitsOf.get(layer.id)!;
      layer.calls = (layer.calls ?? [])
        .map((c) => ({ ...c, toLayerId: renamed.get(c.toLayerId) ?? c.toLayerId }))
        .filter((c) => {
          const target = unitsOf.get(c.toLayerId);
          const keep =
            target !== undefined &&
            c.toLayerId !== layer.id &&
            Array.from(mine).some((u) => unitById.get(u)?.uses.some((t) => target.has(t)));
          if (!keep) repairs.push(`dropped call '${layer.id}' -> '${c.toLayerId}'`);
          return keep;
        })
        .map((c) =>
          c.why.length >= 3 && c.why.length <= MAX_WHY_LENGTH && codeNames.count(c.why) <= MAX_IDENTIFIERS_IN_PROSE
            ? c
            : { ...c, why: "" }
        );
      if (layer.children) fixCalls(layer.children);
    }
  };
  fixCalls(layers);
  return repairs;
}

/**
 * The submit check. Mechanical problems are repaired in code first (see `repairSubmittedTree`);
 * what remains are the decisions only the model can make, all objective: the top level has 3..7
 * layers, no layer splits into more than 7, nesting stays within bounds, and every name and purpose
 * is the right length, grounded in the layer's own modules and free of lists of code names.
 */
export function validateArchitectureSubmission(
  input: ArchitectureOperationInput,
  raw: Record<string, unknown> | null
): { approved: boolean; issues: string[]; normalized: ArchitectureOperationOutput | null; repairs: string[] } {
  if (!raw || !Array.isArray(raw.layers) || raw.layers.length === 0) {
    return {
      approved: false,
      issues: ['Response must be a JSON object with a non-empty "layers" array.'],
      normalized: null,
      repairs: []
    };
  }
  const layers = parseSubmittedTree(raw.layers as unknown[]);
  const repairs = repairSubmittedTree(input, layers);
  const issues: string[] = [];
  const codeNames = new CodeNameEvidence(input);

  const judge = (siblings: ArchitectureDraftLayer[], depth: number, parent: string): void => {
    const [min, max] = depth === 0 ? input.limits.topLevelLayers : input.limits.childrenPerLayer;
    if (depth === 0 && (siblings.length < min || siblings.length > max)) {
      issues.push(`The top level has ${siblings.length} layers; it must have ${min}..${max}.`);
    } else if (depth > 0 && siblings.length > max) {
      issues.push(`${parent} has ${siblings.length} children; a layer splits into at most ${max} sub-layers, so group them.`);
    }
    for (const l of siblings) {
      const label = `Layer '${l.id}'`;
      if (l.name.length < 2 || l.name.length > MAX_NAME_LENGTH) {
        issues.push(`${label} name must be 2..${MAX_NAME_LENGTH} characters.`);
      } else if (/[\\/]|\.(?:[cm]?[jt]sx?|py|cs|go|rs|java)\b/i.test(l.name)) {
        issues.push(`${label} name '${l.name}' is a path or file name; name the layer by its responsibility.`);
      }
      if (l.purpose.length < 10 || l.purpose.length > MAX_PURPOSE_LENGTH) {
        issues.push(`${label} purpose must be one sentence of 10..${MAX_PURPOSE_LENGTH} characters.`);
      } else if (codeNames.count(l.purpose) > MAX_IDENTIFIERS_IN_PROSE) {
        issues.push(`${label} purpose lists code names; say what the layer is responsible for in plain words.`);
      }
      if (depth >= ARCHITECTURE_LIMITS.maxDepth) {
        issues.push(`${label} is nested deeper than ${ARCHITECTURE_LIMITS.maxDepth} levels.`);
      }
      if (l.children) judge(l.children, depth + 1, label);
    }
  };
  judge(layers, 0, "The top level");
  const placed = new Set<string>();
  const collectPlaced = (ls: ArchitectureDraftLayer[]): void =>
    ls.forEach((l) => (l.children && l.children.length > 0 ? collectPlaced(l.children) : l.units?.forEach((u) => placed.add(u))));
  collectPlaced(layers);
  const unplaced = input.units.filter((u) => !placed.has(u.id)).map((u) => u.id);
  if (unplaced.length > 0) {
    issues.push(`No leaf with behaviour is left to hold ${unplaced.length} unit(s); give every unit a leaf: ${unplaced.slice(0, 8).join(", ")}.`);
  }
  issues.push(...findUngroundedProse(input, layers));
  return { approved: issues.length === 0, issues, normalized: { layers }, repairs };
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
  const grounding =
    input.language === CODE_VOCABULARY_LANGUAGE
      ? "A name or purpose that shares no word with what the layer's own units do (their files, types, functions, docs, entry kinds or outside systems) is rejected as not grounded in this code."
      : "Each name and purpose must still say what the layer's own units do (their files, types, functions, docs, entry kinds or outside systems), never something that would fit any codebase.";
  const lines = [
    "# Mission",
    "Cut this codebase into its real architecture layers the way an engineer explains a design: the big picture first, then each layer split into the sub-layers it is made of, down to small cohesive groups of modules. Success: a newcomer reading only the layer names, purposes and calls understands how the code is structured and which part calls which.",
    "",
    "# Skill: molecode-architecture",
    skillMarkdown,
    "",
    "# Language",
    renderLanguageInstruction(input.language),
    "",
    "# Instructions",
    `1. Read the JSON input on the last line (attempt ${attempt} of ${MAX_ATTEMPTS}). \`units\` are the product's modules with what the code says about them (files, types, functions, docs, entry kinds, outside systems), \`uses\` is the real import and call graph, \`flows\` are the user journeys and \`draft\` is a machine grouping from folders and the graph: use it to see what exists, then regroup and rename freely. Tooling outside the product is already set aside. You may open the files in the repository when a unit's evidence is not enough.`,
    `2. Decide the top level first: ${topMin} to ${topMax} layers that together are the whole product.`,
    `3. Split every layer that holds more than ${input.limits.maxFilesPerLeaf} files into ${childMin} to ${childMax} sub-layers, and keep going until each leaf is a small cohesive group. Let the code decide the depth of each branch. Units marked \`sharedKernel\` are shared types: put each in a leaf of the layer whose modules use it most, never in a layer of their own.`,
    `4. Give each layer a short name for its responsibility and a one-sentence purpose, following the skill and the language rule, in plain words rather than identifiers. ${grounding}`,
    "5. For each layer list `calls` to the sibling layers it really depends on (one of its units uses one of theirs), each with a short plain `why`. Siblings are the layers with the same parent (for top-level layers, the other top-level layers): a sub-layer never lists a call to a layer outside its parent, because that dependency is already drawn one level up between their ancestors. Calls the graph does not back are dropped, and real ones you leave out are added for you, so spend your care on the why.",
    `6. Submit ONLY valid JSON: { "layers": [Layer] } where Layer = { "id": unique kebab-case string, "name": string, "purpose": string, "calls": [{ "toLayerId": sibling id, "why": string }], and either "children": [Layer] or "units": [unit id] }. Every unit id goes in exactly one leaf. The host repairs mechanical slips itself (a missing or repeated unit, an invalid id, a call that is not between siblings, a leaf that is too large), so spend your attempts on the structure and the words. It then either accepts the tree or rejects it with reasons. On a rejection you get your previous tree back: fix every reason in it, keep everything the reasons do not mention exactly as it was, and submit the whole tree again. You have ${MAX_ATTEMPTS} attempts in total.`,
    "7. Reply with the JSON itself as your answer, written once. Do not save it to a file, run scripts or tools to check it, or print it again after checking: the host does all the checking, faster, and sends back any reasons."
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
          (verdict.repairs.length > 0 ? `, ${verdict.repairs.length} repair(s) made in code` : "") +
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

/**
 * A leaf above the size limit is split in code from folders and the dependency graph, keeping the
 * model's name and purpose for the parent. Only file-level units can be split this way.
 */
function splitOversizedLeaves(
  layers: ArchitectureDraftLayer[],
  evidence: ArchitectureEvidence,
  unitFiles: ReadonlyMap<string, readonly string[]>
): ArchitectureDraftLayer[] {
  return layers.map((l) => {
    if (l.children && l.children.length > 0) return { ...l, children: splitOversizedLeaves(l.children, evidence, unitFiles) };
    const units = l.units ?? [];
    const singleFileUnits = units.every((u) => (unitFiles.get(u)?.length ?? 0) === 1);
    if (units.length <= ARCHITECTURE_LIMITS.leafMaxFiles || !singleFileUnits) return l;
    const children = buildDeterministicSubLayers(evidence, units.flatMap((u) => [...(unitFiles.get(u) ?? [])]), l.id, l.name);
    return children.length >= 2 ? { id: l.id, name: l.name, purpose: l.purpose, calls: l.calls, children } : l;
  });
}

interface CachedArchitecture {
  signature: string;
  language?: LanguageCode;
  unitFiles: Array<[string, string[]]>;
  layers: ArchitectureDraftLayer[];
}

/** Trees are kept per module set and language, so switching language never discards the other one. */
function architectureCacheKey(signature: string, language: LanguageCode): string {
  return `${signature}-${language}`;
}

function cacheFileFor(cacheKey: string): string {
  return path.join(getCacheDir(), `architecture-${cacheKey}.json`);
}

/** Accepted trees of this process, so a failed or read-only disk cache never loses one. */
const acceptedInMemory = new Map<string, CachedArchitecture>();

function readCachedArchitecture(signature: string, language: LanguageCode): CachedArchitecture | null {
  const cacheKey = architectureCacheKey(signature, language);
  const inMemory = acceptedInMemory.get(cacheKey);
  if (inMemory) return inMemory;
  try {
    const file = cacheFileFor(cacheKey);
    if (!fs.existsSync(file)) return null;
    const cached = JSON.parse(fs.readFileSync(file, "utf8")) as CachedArchitecture;
    return cached.signature === signature && (cached.language ?? DEFAULT_LANGUAGE) === language && Array.isArray(cached.layers)
      ? cached
      : null;
  } catch {
    return null;
  }
}

/** The AI tree for this exact module set in the evidence's language, if one was accepted before. */
export function loadCachedArchitecture(evidence: ArchitectureEvidence): ArchitectureModel | null {
  const cached = readCachedArchitecture(evidence.signature, evidence.language ?? DEFAULT_LANGUAGE);
  return cached
    ? finalizeArchitecture(cached.layers, evidence, new Map(cached.unitFiles), "ai", plainCallReasons(evidence))
    : null;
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
  const layers = splitOversizedLeaves(result.output.layers, evidence, unitFiles);
  const payload: CachedArchitecture = {
    signature: evidence.signature,
    language: input.language,
    unitFiles: Array.from(unitFiles.entries()),
    layers
  };
  const cacheKey = architectureCacheKey(evidence.signature, input.language);
  acceptedInMemory.set(cacheKey, payload);
  writeJsonCacheAtomic(cacheFileFor(cacheKey), payload);
  return finalizeArchitecture(layers, evidence, unitFiles, "ai", plainCallReasons(evidence));
}
