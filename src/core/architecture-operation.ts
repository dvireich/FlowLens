import { createHash } from "node:crypto";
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
import { describeFailure, parseJsonObjectFromText, summarizeKinds } from "./comprehension-operation.js";
import { renderLanguageInstruction } from "./language.js";
import type { DesignDocSection } from "./design-docs.js";
import { loadSkillMarkdown } from "./skill-loader.js";
import {
  runSystemPhase,
  summarizeRuntime,
  type RuntimeOverview,
  type SystemContext,
  type SystemDraft,
  type UnitRuntime
} from "./system-picture.js";
import { collapseWhitespace, fitLabel, fitSentences, readableId, tidyLabel } from "./text-fit.js";
import type { ArchitectureModel, TriggerKind } from "./types.js";
import { DEFAULT_LANGUAGE, type LanguageCode } from "../i18n/index.js";

/** Above this many modules the operation works on small groups of files instead of single files. */
const MAX_UNITS = 160;
const MAX_ATTEMPTS = 4;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 40;
const MIN_PURPOSE_LENGTH = 10;
const MAX_PURPOSE_LENGTH = 240;
const MAX_WHY_LENGTH = 160;
const MAX_IDENTIFIERS_IN_PROSE = 2;
// The whole tree is one large answer; slow providers have needed just over four minutes for it.
const AI_CALL_TIMEOUT_MS = 480_000;
/** Prompts longer than this get more time, in proportion: a large repository's tree is a longer answer. */
const TIMEOUT_BASE_PROMPT_CHARS = 120_000;
const MAX_TREE_TIMEOUT_MS = 900_000;

function treeTimeoutFor(promptChars: number): number {
  return Math.min(MAX_TREE_TIMEOUT_MS, Math.round(AI_CALL_TIMEOUT_MS * Math.max(1, promptChars / TIMEOUT_BASE_PROMPT_CHARS)));
}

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
    /** What it does at run time: processes it runs in, routes it serves, calls it makes, stores, background work, trust. */
    runtime?: UnitRuntime;
  }>;
  /** The running system as the code declares it: processes, resources, wiring, runtime calls between units. */
  runtime?: RuntimeOverview;
  /** The repository's own design docs, when it has any: a hint for names, never a replacement for the code. */
  designDocs?: DesignDocSection[];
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

/** Typed output: the layer tree, big picture first, and the system picture around its top level. */
export interface ArchitectureOperationOutput {
  layers: ArchitectureDraftLayer[];
  system?: SystemDraft;
}

export interface ArchitectureOperationResult {
  approved: boolean;
  attempts: number;
  output: ArchitectureOperationOutput | null;
  issues: string[];
}

/** What a rejection is about, so the log can say why without quoting any of the content. */
export type ArchitectureIssueKind =
  | "response-shape"
  | "top-level-count"
  | "too-many-children"
  | "too-deep"
  | "unplaced-units"
  | "name-length"
  | "name-is-path"
  | "name-duplicate"
  | "name-ungrounded"
  | "purpose-length"
  | "purpose-code-names"
  | "purpose-ungrounded";

export interface ArchitectureIssue {
  kind: ArchitectureIssueKind;
  message: string;
  /** Set when the issue is about one field of one layer, which a short follow-up can fix alone. */
  field?: { layerId: string; name: "name" | "purpose" };
}

/** Repairs made in code, kept by kind for the log and in detail for tests and debugging. */
class RepairLog {
  readonly details: string[] = [];
  readonly counts: Record<string, number> = {};

  add(kind: string, detail: string): void {
    this.details.push(detail);
    this.counts[kind] = (this.counts[kind] ?? 0) + 1;
  }
}

function countKinds(issues: readonly ArchitectureIssue[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const issue of issues) counts[issue.kind] = (counts[issue.kind] ?? 0) + 1;
  return counts;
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
  const runtime = summarizeRuntime(evidence.runtime, unitFiles);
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
    const entryKind = single ? single.triggerKind : mostCommon(members.map((m) => m.triggerKind).filter((k): k is TriggerKind => Boolean(k)));
    return {
      id,
      files: files.slice(0, 20),
      fileCount: files.length,
      title: single?.title ?? groupLabel.get(id) ?? id,
      ...(single && single.symbols.length > 0 ? { symbols: single.symbols.slice(0, 5) } : {}),
      ...(single?.doc ? { doc: single.doc } : {}),
      ...(entryKind ? { entryKind } : {}),
      ...(single && single.operations.length > 0 ? { operations: single.operations } : {}),
      ...(externalSystems.length > 0 ? { externalSystems } : {}),
      ...(kernelUnits.has(id) ? { sharedKernel: true as const, usedBy } : {}),
      ...(single?.reExportsOnly ? { reExportsOnly: true as const } : {}),
      uses: Array.from(uses).sort(),
      ...(runtime.perUnit.has(id) ? { runtime: runtime.perUnit.get(id)! } : {})
    };
  });

  const input: ArchitectureOperationInput = {
    language: evidence.language ?? DEFAULT_LANGUAGE,
    repoName: evidence.repoName,
    ...(evidence.projectPurpose ? { projectPurpose: evidence.projectPurpose } : {}),
    units,
    ...(evidence.subsystems.length > 0 ? { subsystems: evidence.subsystems } : {}),
    ...(runtime.overview ? { runtime: runtime.overview } : {}),
    ...(evidence.designDocs && evidence.designDocs.length > 0 ? { designDocs: evidence.designDocs } : {}),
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
        ARCHITECTURE_LIMITS.topMaxChildren
      ],
      childrenPerLayer: [ARCHITECTURE_LIMITS.innerMinChildren, ARCHITECTURE_LIMITS.maxChildren],
      maxFilesPerLeaf: ARCHITECTURE_LIMITS.leafMaxFiles,
      maxDepth: ARCHITECTURE_LIMITS.maxDepth
    }
  };
  return { input, unitFiles };
}

/** The value that occurs most often (the first of the most common), or undefined for none. */
function mostCommon<T>(values: readonly T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: T | undefined;
  for (const [v, n] of counts) if (best === undefined || n > counts.get(best)!) best = v;
  return best;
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
      ...(unit.externalSystems ?? []),
      ...(unit.runtime ? [JSON.stringify(unit.runtime)] : [])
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
function findUngroundedProse(input: ArchitectureOperationInput, layers: readonly ArchitectureDraftLayer[]): ArchitectureIssue[] {
  if (input.language !== CODE_VOCABULARY_LANGUAGE) return [];
  const issues: ArchitectureIssue[] = [];
  const vocabularyByUnit = new Map(input.units.map((u) => [u.id, unitVocabulary(u)]));
  const unitsUnder = (layer: ArchitectureDraftLayer): string[] =>
    layer.children && layer.children.length > 0 ? layer.children.flatMap(unitsUnder) : layer.units ?? [];
  const visit = (layer: ArchitectureDraftLayer): void => {
    const vocabulary = new GroundingVocabulary(unitsUnder(layer).flatMap((u) => vocabularyByUnit.get(u) ?? []));
    const nameWords = Array.from(new Set(splitWords(layer.name)));
    if (layer.name && !nameWords.some((w) => vocabulary.has(w))) {
      issues.push({
        kind: "name-ungrounded",
        field: { layerId: layer.id, name: "name" },
        message: `Layer '${layer.id}' name '${layer.name}' uses only words its own modules never use (${nameWords.join(", ")}); name it after what these modules do.`
      });
    }
    const purposeWords = splitWords(layer.purpose).filter(
      (w) => w.length >= MIN_SIGNIFICANT_WORD_LENGTH && vocabulary.has(w)
    );
    if (layer.purpose && purposeWords.length === 0) {
      issues.push({
        kind: "purpose-ungrounded",
        field: { layerId: layer.id, name: "purpose" },
        message: `Layer '${layer.id}' purpose does not say what its modules do; describe what they actually do, using what their files, types and functions show.`
      });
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
function repairSubmittedTree(input: ArchitectureOperationInput, layers: ArchitectureDraftLayer[]): RepairLog {
  const repairs = new RepairLog();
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
        repairs.add("id", `renamed id '${l.id}' to '${unique}'`);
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
    repairs.add("unit-unknown", `dropped unknown unit '${u}'`);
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
        repairs.add("shared-types-folded", `folded layer '${l.id}' of shared types or re-exports into its owners`);
        delete l.units;
        continue;
      }
      l.units = own.filter((u) => {
        if (placed.has(u)) {
          repairs.add("unit-repeated", `dropped repeated unit '${u}' from '${l.id}'`);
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
  if (missing.length > 0) repairs.add("unit-missing", `placed ${missing.length} missing unit(s)`);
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
  foldBeyondDepth(layers, input.limits.maxDepth, repairs);
  repairProse(input, layers, repairs);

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
          if (!keep) repairs.add("call-dropped", `dropped call '${layer.id}' -> '${c.toLayerId}'`);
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

/** A layer deeper than the limit is folded into its ancestor at the deepest allowed level. */
function foldBeyondDepth(layers: ArchitectureDraftLayer[], maxDepth: number, repairs: RepairLog): void {
  const unitsUnder = (layer: ArchitectureDraftLayer): string[] =>
    layer.children && layer.children.length > 0 ? layer.children.flatMap(unitsUnder) : layer.units ?? [];
  const fold = (siblings: ArchitectureDraftLayer[], depth: number): void => {
    for (const layer of siblings) {
      if (!layer.children || layer.children.length === 0) continue;
      if (depth < maxDepth - 1) {
        fold(layer.children, depth + 1);
        continue;
      }
      layer.units = unitsUnder(layer);
      delete layer.children;
      repairs.add("depth-folded", `folded the sub-layers of '${layer.id}' into it, to stay within ${maxDepth} levels`);
    }
  };
  fold(layers, 0);
}

/** A name written as a kebab-case id ("order-status-publisher") instead of words. */
const ID_LIKE_NAME = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/;

/** True when every word of the id is a whole word of the name: the id is then the model's own short form of it. */
function idIsShortFormOf(id: string, name: string): boolean {
  if (!name) return true;
  const nameWords = new Set(name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const idWords = id.split(/[-_.]+/).filter(Boolean);
  return idWords.length > 0 && idWords.every((w) => nameWords.has(w));
}

/**
 * Names and purposes are tidied in code, mechanically: whitespace, wrapping quotes and trailing
 * punctuation trimmed; a name written as its own id spelled out in words; an over-long name
 * shortened to its head before a separator or to the model's own id; an over-long purpose kept to
 * its whole leading sentences. Ids are English, so they only stand in for names in English. Nothing
 * here picks which words to keep: what can't be fitted this way is left for the judge, which asks the
 * model for just that field.
 */
function repairProse(input: ArchitectureOperationInput, layers: ArchitectureDraftLayer[], repairs: RepairLog): void {
  const idsReadAsNames = input.language === CODE_VOCABULARY_LANGUAGE;
  const visit = (layer: ArchitectureDraftLayer): void => {
    let name = tidyLabel(layer.name);
    let kind = "name-tidied";
    if (idsReadAsNames && ID_LIKE_NAME.test(name) && name === layer.id) {
      name = readableId(name);
      kind = "name-from-id";
    }
    if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
      const alternatives = idsReadAsNames && idIsShortFormOf(layer.id, name) ? [readableId(layer.id)] : [];
      const fitted = fitLabel(name, { min: MIN_NAME_LENGTH, max: MAX_NAME_LENGTH, alternatives });
      if (fitted !== null) {
        name = fitted;
        kind = "name-fitted";
      }
    }
    if (name !== layer.name) {
      repairs.add(kind, `${kind} on '${layer.id}'`);
      layer.name = name;
    }

    const collapsed = collapseWhitespace(layer.purpose);
    const purpose =
      collapsed.length > MAX_PURPOSE_LENGTH
        ? fitSentences(collapsed, MIN_PURPOSE_LENGTH, MAX_PURPOSE_LENGTH) ?? collapsed
        : collapsed;
    if (purpose !== layer.purpose) {
      const purposeKind = purpose === collapsed ? "purpose-tidied" : "purpose-fitted";
      repairs.add(purposeKind, `${purposeKind} on '${layer.id}'`);
      layer.purpose = purpose;
    }
    layer.children?.forEach(visit);
  };
  layers.forEach(visit);
}

/** The verdict on one submission: what was repaired in code, and what only the model can fix. */
export interface ArchitectureVerdict {
  approved: boolean;
  /** The problems as sentences for the model. */
  issues: string[];
  /** The same problems with their kind and, for a single field, which one. */
  problems: ArchitectureIssue[];
  normalized: ArchitectureOperationOutput | null;
  repairs: string[];
  repairCounts: Record<string, number>;
}

/**
 * The submit check. Mechanical problems are repaired in code first (see `repairSubmittedTree`);
 * what remains are the decisions only the model can make, all objective: the top level has 3..7
 * layers, no layer splits into more than 7, every unit has a leaf, and every name and purpose fits
 * its length, is grounded in the layer's own modules and is free of paths and lists of code names.
 */
export function validateArchitectureSubmission(
  input: ArchitectureOperationInput,
  raw: Record<string, unknown> | null
): ArchitectureVerdict {
  if (!raw || !Array.isArray(raw.layers) || raw.layers.length === 0) {
    const problem: ArchitectureIssue = {
      kind: "response-shape",
      message: 'Response must be a JSON object with a non-empty "layers" array.'
    };
    return { approved: false, issues: [problem.message], problems: [problem], normalized: null, repairs: [], repairCounts: {} };
  }
  const layers = parseSubmittedTree(raw.layers as unknown[]);
  const repairs = repairSubmittedTree(input, layers);
  const problems: ArchitectureIssue[] = [];
  const codeNames = new CodeNameEvidence(input);
  const fieldIssue = (kind: ArchitectureIssueKind, layerId: string, name: "name" | "purpose", message: string): void => {
    problems.push({ kind, message, field: { layerId, name } });
  };

  const judge = (siblings: ArchitectureDraftLayer[], depth: number, parent: string): void => {
    const [min, max] = depth === 0 ? input.limits.topLevelLayers : input.limits.childrenPerLayer;
    if (depth === 0 && (siblings.length < min || siblings.length > max)) {
      problems.push({ kind: "top-level-count", message: `The top level has ${siblings.length} layers; it must have ${min}..${max}.` });
    } else if (depth > 0 && siblings.length > max) {
      problems.push({
        kind: "too-many-children",
        message: `${parent} has ${siblings.length} children; a layer splits into at most ${max} sub-layers, so group them.`
      });
    }
    const siblingNames = new Set<string>();
    for (const l of siblings) {
      const label = `Layer '${l.id}'`;
      const nameKey = l.name.toLocaleLowerCase();
      if (l.name && siblingNames.has(nameKey)) {
        fieldIssue("name-duplicate", l.id, "name", `${label} name '${l.name}' is the same as a layer beside it; give it a name of its own.`);
      }
      siblingNames.add(nameKey);
      if (l.name.length < MIN_NAME_LENGTH || l.name.length > MAX_NAME_LENGTH) {
        fieldIssue("name-length", l.id, "name", `${label} name must be ${MIN_NAME_LENGTH}..${MAX_NAME_LENGTH} characters.`);
      } else if (/[\\/]|\.(?:[cm]?[jt]sx?|py|cs|go|rs|java)\b/i.test(l.name)) {
        fieldIssue("name-is-path", l.id, "name", `${label} name '${l.name}' is a path or file name; name the layer by its responsibility.`);
      }
      if (l.purpose.length < MIN_PURPOSE_LENGTH || l.purpose.length > MAX_PURPOSE_LENGTH) {
        fieldIssue(
          "purpose-length",
          l.id,
          "purpose",
          `${label} purpose must be one sentence of ${MIN_PURPOSE_LENGTH}..${MAX_PURPOSE_LENGTH} characters.`
        );
      } else if (codeNames.count(l.purpose) > MAX_IDENTIFIERS_IN_PROSE) {
        fieldIssue("purpose-code-names", l.id, "purpose", `${label} purpose lists code names; say what the layer is responsible for in plain words.`);
      }
      if (depth >= input.limits.maxDepth) {
        problems.push({ kind: "too-deep", message: `${label} is nested deeper than ${input.limits.maxDepth} levels.` });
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
    problems.push({
      kind: "unplaced-units",
      message: `No leaf with behaviour is left to hold ${unplaced.length} unit(s); give every unit a leaf: ${unplaced.slice(0, 8).join(", ")}.`
    });
  }
  problems.push(...findUngroundedProse(input, layers));
  return {
    approved: problems.length === 0,
    issues: problems.map((p) => p.message),
    problems,
    normalized: { layers },
    repairs: repairs.details,
    repairCounts: repairs.counts
  };
}

/** The rule for names and purposes, said the same way in the whole-tree prompt and the field fix. */
function namingRule(input: ArchitectureOperationInput): string {
  const grounding =
    input.language === CODE_VOCABULARY_LANGUAGE
      ? "A name or purpose that shares no word with what the layer's own units do (their files, types, functions, docs, entry kinds or outside systems) is rejected as not grounded in this code."
      : "Each name and purpose must still say what the layer's own units do (their files, types, functions, docs, entry kinds or outside systems), never something that would fit any codebase.";
  return `A name is a few plain words for the layer's responsibility, ${MIN_NAME_LENGTH}..${MAX_NAME_LENGTH} characters, never a path or a file name. A purpose is one plain sentence of ${MIN_PURPOSE_LENGTH}..${MAX_PURPOSE_LENGTH} characters saying what the layer's units do, in plain words rather than a list of code names. ${grounding}`;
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
    "Cut this codebase into its real architecture layers the way its authors explain their design: the big picture first, then each layer split into the sub-layers it is made of, down to small cohesive groups of modules. The top level is the system's main running parts, the boxes the authors would draw on the first diagram of their design doc: the parts a request passes through at run time and the parts that run on their own, not groups of files that merely import each other. Success: a newcomer reading only the layer names, purposes and calls understands how the system runs and which part calls which.",
    "",
    "# Skill: molecode-architecture",
    skillMarkdown,
    "",
    "# Language",
    renderLanguageInstruction(input.language),
    "",
    "# Instructions",
    `1. Read the JSON input on the last line (attempt ${attempt} of ${MAX_ATTEMPTS}). \`units\` are the product's modules with what the code says about them (files, types, functions, docs, entry kinds, outside systems, and \`runtime\`: the processes a unit runs in, the routes it serves, the calls it makes to other units and outside hosts, the stores it uses, its background work and where it checks trust), \`uses\` is the real import and call graph, \`runtime\` at the top is the running system (processes, the resources an app host or template declares, their wiring, unit-to-unit calls at run time), \`flows\` are the user journeys and \`draft\` is a machine grouping from folders and the graph: use it to see what exists, then regroup and rename freely.${input.designDocs?.length ? " `designDocs` are the authors' own design docs: prefer their names for parts the code confirms." : ""} Tooling outside the product is already set aside. You may open the files in the repository when a unit's evidence is not enough.`,
    `2. Decide the top level first: ${topMin} to ${topMax} layers that together are the whole product, cut along how it runs: a part that serves its own routes, runs in its own process or container, keeps its own store, or sits on the request path between two others is a top-level box of its own; code shared by several running parts goes with the part that owns it or into one foundation layer. Routes that serve different callers (people who manage the product, versus the product's own runtime traffic) are different boxes even when one process hosts both: draw the responsibilities, and the system picture shows which process holds them. Order them along the path a request takes.`,
    `3. Split every layer that holds more than ${input.limits.maxFilesPerLeaf} files into ${childMin} to ${childMax} sub-layers, and keep going until each leaf is a small cohesive group. Let the code decide the depth of each branch. Units marked \`sharedKernel\` are shared types: put each in a leaf of the layer whose modules use it most, never in a layer of their own.`,
    `4. Give each layer a name and a purpose, following the skill and the language rule. ${namingRule(input)}`,
    "5. For each layer list `calls` to the sibling layers it really depends on (one of its units uses one of theirs), each with a short plain `why`. Siblings are the layers with the same parent (for top-level layers, the other top-level layers): a sub-layer never lists a call to a layer outside its parent, because that dependency is already drawn one level up between their ancestors. Calls the graph does not back are dropped, and real ones you leave out are added for you, so spend your care on the why.",
    `6. Submit ONLY valid JSON: { "layers": [Layer] } where Layer = { "id": unique kebab-case string, "name": string, "purpose": string, "calls": [{ "toLayerId": sibling id, "why": string }], and either "children": [Layer] or "units": [unit id] }. Every unit id goes in exactly one leaf. The host repairs mechanical slips itself (a missing or repeated unit, an invalid id, a call that is not between siblings, a leaf that is too large or too deep, a name or purpose a little too long), so spend your attempts on the structure and the words. It then either accepts the tree or rejects it with reasons. On a rejection you get your previous tree back: fix every reason in it, keep everything the reasons do not mention exactly as it was, and submit the whole tree again. You have ${MAX_ATTEMPTS} attempts in total.`,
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

/** Layers whose only problems are in their own name or purpose, and which of the two to rewrite. */
interface FieldRequest {
  layerId: string;
  fields: Array<"name" | "purpose">;
  reasons: string[];
}

/** The field requests when every problem is about one field of one layer; null when the tree itself must change. */
function fieldRequestsOf(problems: readonly ArchitectureIssue[]): FieldRequest[] | null {
  if (problems.length === 0 || problems.some((p) => !p.field)) return null;
  const byLayer = new Map<string, FieldRequest>();
  for (const p of problems) {
    const { layerId, name } = p.field!;
    const request = byLayer.get(layerId) ?? { layerId, fields: [], reasons: [] };
    if (!request.fields.includes(name)) request.fields.push(name);
    request.reasons.push(p.message);
    byLayer.set(layerId, request);
  }
  return Array.from(byLayer.values());
}

function walkLayers(
  layers: readonly ArchitectureDraftLayer[],
  visit: (layer: ArchitectureDraftLayer, siblings: readonly ArchitectureDraftLayer[]) => void
): void {
  for (const layer of layers) {
    visit(layer, layers);
    if (layer.children) walkLayers(layer.children, visit);
  }
}

const MAX_UNITS_PER_FIELD_REQUEST = 12;

/** Units taken in turn from each child, so a parent's sample shows all of what it holds. */
function sampleAcrossChildren(layer: ArchitectureDraftLayer, limit: number): string[] {
  if (!layer.children || layer.children.length === 0) return (layer.units ?? []).slice(0, limit);
  const queues = layer.children.map((c) => sampleAcrossChildren(c, limit));
  const sample: string[] = [];
  for (let i = 0; sample.length < limit && queues.some((q) => i < q.length); i += 1) {
    for (const q of queues) if (i < q.length && sample.length < limit) sample.push(q[i]!);
  }
  return sample;
}

/**
 * A short prompt for just the names and purposes the judge could not accept, with the evidence of
 * the modules each layer holds. The rest of the tree is already accepted, so regenerating it would
 * cost minutes on a large repository for a fix of a few words.
 */
function renderFieldFixPrompt(
  input: ArchitectureOperationInput,
  skillMarkdown: string,
  tree: ArchitectureOperationOutput,
  requests: readonly FieldRequest[],
  attempt: number,
  previousAnswerUnreadable: boolean
): string {
  const unitById = new Map(input.units.map((u) => [u.id, u]));
  const wanted = new Map(requests.map((r) => [r.layerId, r]));
  const entries: Array<Record<string, unknown>> = [];
  walkLayers(tree.layers, (layer, siblings) => {
    const request = wanted.get(layer.id);
    if (!request) return;
    entries.push({
      id: layer.id,
      name: layer.name,
      purpose: layer.purpose,
      fix: request.fields,
      reasons: request.reasons,
      siblingNames: siblings.filter((s) => s !== layer).map((s) => s.name),
      ...(layer.children && layer.children.length > 0 ? { subLayerNames: layer.children.map((c) => c.name) } : {}),
      modules: sampleAcrossChildren(layer, MAX_UNITS_PER_FIELD_REQUEST)
        .map((id) => unitById.get(id))
        .filter((u): u is ArchitectureOperationInput["units"][number] => Boolean(u))
        .map((u) => ({
          title: u.title,
          files: u.files.slice(0, 3),
          ...(u.symbols ? { symbols: u.symbols.slice(0, 4) } : {}),
          ...(u.operations ? { operations: u.operations.slice(0, 4) } : {}),
          ...(u.doc ? { doc: u.doc.slice(0, 200) } : {}),
          ...(u.entryKind ? { entryKind: u.entryKind } : {}),
          ...(u.externalSystems ? { externalSystems: u.externalSystems } : {})
        }))
    });
  });
  return [
    "# Mission",
    "The architecture map of this codebase is accepted except for a few layer names or purposes. Rewrite only those, so a newcomer reading them understands what each layer is responsible for.",
    "",
    "# Skill: molecode-architecture",
    skillMarkdown,
    "",
    "# Language",
    renderLanguageInstruction(input.language),
    "",
    "# Instructions",
    `1. Read the JSON input on the last line (attempt ${attempt} of ${MAX_ATTEMPTS}). Each entry is one layer: its current \`name\` and \`purpose\`, the fields to rewrite (\`fix\`) and why (\`reasons\`), the names of the layers beside it and inside it, and what the code says about the modules it holds.`,
    `2. ${namingRule(input)} Keep each name different from the names beside it.`,
    '3. Reply with ONLY valid JSON, written once: { "layers": [{ "id": string, "name": string, "purpose": string }] } with one entry for every layer listed. Keep a field you were not asked to fix exactly as it is. Do not run tools or check it yourself: the host checks it.',
    ...(previousAnswerUnreadable
      ? ["", "# Previous answer rejected", "- Your previous answer was not a JSON object in this shape with the listed ids; reply with that JSON object only."]
      : []),
    "",
    JSON.stringify({ layers: entries })
  ].join("\n");
}

/**
 * The tree with the requested fields replaced by the model's answer; everything else is kept as it
 * was. `applied` counts the fields the answer gave, so an answer with none of the asked ids is told.
 */
function mergeFieldAnswer(
  tree: ArchitectureOperationOutput,
  requests: readonly FieldRequest[],
  answer: Record<string, unknown> | null
): { tree: ArchitectureOperationOutput; applied: number } {
  const merged = JSON.parse(JSON.stringify(tree)) as ArchitectureOperationOutput;
  const answers = new Map<string, Record<string, unknown>>();
  const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
  if (answer && Array.isArray(answer.layers)) {
    for (const entry of answer.layers) if (isObject(entry) && typeof entry.id === "string") answers.set(entry.id.trim(), entry);
  } else if (answer) {
    for (const [id, entry] of Object.entries(answer)) if (isObject(entry)) answers.set(id, entry);
  }
  const wanted = new Map(requests.map((r) => [r.layerId, r.fields]));
  let applied = 0;
  walkLayers(merged.layers, (layer) => {
    const fields = wanted.get(layer.id);
    const entry = answers.get(layer.id);
    if (!fields || !entry) return;
    for (const field of fields) {
      const value = readTrimmed(entry[field]);
      if (value) {
        layer[field] = value;
        applied += 1;
      }
    }
  });
  return { tree: merged, applied };
}

/** A field fix is a small answer, so it gets less time than the whole tree. */
const FIELD_FIX_TIMEOUT_MS = 180_000;

/**
 * The architecture operation: typed evidence in, a validated layer tree out. The submit check is the
 * only judge. Slips are repaired in code; when only some names or purposes are still wrong the model
 * is asked for just those fields; otherwise it gets the reasons and its tree back to edit. Every
 * model call counts toward `MAX_ATTEMPTS`. Never throws: model failures come back as a result that
 * is not approved. Each attempt logs its duration, verdict and the kinds of issues and repairs, with
 * none of the content.
 */
export async function runArchitectureOperation(
  input: ArchitectureOperationInput,
  runner: ArchitecturePromptRunner,
  options?: {
    timeoutMs?: number;
    log?: (message: string) => void;
    /** Asked before every model call; false stops the read (nobody wants this tree any more). */
    beforeEachCall?: () => Promise<boolean>;
    /** Called as each attempt starts, so a progress line can say which round it is on. */
    onAttempt?: (attempt: number, maxAttempts: number) => void;
  }
): Promise<ArchitectureOperationResult> {
  const log = options?.log ?? (() => undefined);
  const skill = loadArchitectureSkillMarkdown();
  const operationStartedAt = Date.now();
  let lastSubmission: ArchitectureOperationOutput | null = null;
  let issues: string[] = [];
  let fieldRequests: FieldRequest[] | null = null;
  let fieldAnswerUnreadable = false;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (options?.beforeEachCall && !(await options.beforeEachCall())) {
      log(`architecture read: stopped before attempt ${attempt}, no longer wanted`);
      return { approved: false, attempts: attempt - 1, output: lastSubmission, issues };
    }
    options?.onAttempt?.(attempt, MAX_ATTEMPTS);
    const fixFields = lastSubmission !== null && fieldRequests !== null ? { tree: lastSubmission, requests: fieldRequests } : null;
    const scope = fixFields
      ? `${fixFields.requests.reduce((n, r) => n + r.fields.length, 0)} field(s) of ${fixFields.requests.length} layer(s)`
      : "whole tree";
    const startedAt = Date.now();
    try {
      const prompt = fixFields
        ? renderFieldFixPrompt(input, skill, fixFields.tree, fixFields.requests, attempt, fieldAnswerUnreadable)
        : renderPrompt(input, skill, attempt, issues, lastSubmission);
      const completion = await runner(prompt, {
        timeoutMs: options?.timeoutMs ?? (fixFields ? FIELD_FIX_TIMEOUT_MS : treeTimeoutFor(prompt.length))
      });
      const parsed = parseJsonObjectFromText(completion.text);
      const fieldAnswer = fixFields ? mergeFieldAnswer(fixFields.tree, fixFields.requests, parsed) : null;
      const submitted = fieldAnswer ? (fieldAnswer.tree as unknown as Record<string, unknown>) : parsed;
      const verdict = validateArchitectureSubmission(input, submitted);
      fieldAnswerUnreadable = fieldAnswer !== null && fieldAnswer.applied === 0;
      log(
        `architecture attempt ${attempt} (${scope}): ${verdict.approved ? "accepted" : "rejected"} after ${Date.now() - startedAt}ms;` +
          ` prompt ${prompt.length} chars, answer ${completion.text.length} chars via ${completion.provider ?? "provider"}` +
          (fieldAnswerUnreadable ? "; answer was not the JSON asked for (response-shape)" : "") +
          (verdict.problems.length > 0 ? `; issues: ${summarizeKinds(countKinds(verdict.problems))}` : "") +
          (verdict.repairs.length > 0 ? `; repaired in code: ${summarizeKinds(verdict.repairCounts)}` : "")
      );
      if (verdict.normalized) lastSubmission = verdict.normalized;
      if (verdict.approved) {
        log(`architecture read: accepted on attempt ${attempt} after ${Date.now() - operationStartedAt}ms in total`);
        return { approved: true, attempts: attempt, output: verdict.normalized, issues: [] };
      }
      issues = verdict.issues;
      fieldRequests = verdict.normalized ? fieldRequestsOf(verdict.problems) : null;
    } catch (err) {
      issues = [err instanceof Error ? err.message : "Model completion failed."];
      log(`architecture attempt ${attempt} (${scope}): failed after ${Date.now() - startedAt}ms (${describeFailure(err)})`);
    }
  }
  log(`architecture read: not accepted after ${MAX_ATTEMPTS} attempts, ${Date.now() - operationStartedAt}ms in total`);
  return { approved: false, attempts: MAX_ATTEMPTS, output: lastSubmission, issues };
}

/**
 * A leaf above the size limit is split in code from folders and the dependency graph, keeping the
 * model's name and purpose for the parent. Only file-level units can be split this way, and only
 * where the tree still has room for another level.
 */
function splitOversizedLeaves(
  layers: ArchitectureDraftLayer[],
  evidence: ArchitectureEvidence,
  unitFiles: ReadonlyMap<string, readonly string[]>,
  depth = 0
): ArchitectureDraftLayer[] {
  return layers.map((l) => {
    if (l.children && l.children.length > 0) {
      return { ...l, children: splitOversizedLeaves(l.children, evidence, unitFiles, depth + 1) };
    }
    const units = l.units ?? [];
    const singleFileUnits = units.every((u) => (unitFiles.get(u)?.length ?? 0) === 1);
    const roomForAnotherLevel = depth + 1 < ARCHITECTURE_LIMITS.maxDepth;
    if (units.length <= ARCHITECTURE_LIMITS.leafMaxFiles || !singleFileUnits || !roomForAnotherLevel) return l;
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

/**
 * The system picture is kept apart from the tree: the tree belongs to the module set, the picture
 * to exactly what the code says about the running system (and the docs, when read). A new route
 * redraws the picture without reading the whole tree again, and a picture is never shown over
 * evidence it was not drawn from.
 */
interface CachedSystemPicture {
  fingerprint: string;
  language: LanguageCode;
  system?: SystemDraft;
  /** Drawing failed for this exact evidence: asked again only when the evidence changes or the user asks. */
  failedAt?: number;
}

/** Whether the map has a system picture to show, to draw, or none to draw (no runtime facts). */
export type SystemPictureState = "none" | "drawn" | "missing" | "failed";

/**
 * The exact evidence a system picture is drawn from, scoped to its repository: everything the picture
 * phase puts in its prompt or its validator consults (the module set the tree was read for, what the
 * modules say, the runtime facts, the design docs, the skill and the validation rules). The runtime
 * facts and docs are hashed whole, as a canonical serialization, so a fact the picture reads but no
 * one listed here (who may call a route, a worker, the handler a call reaches) still changes the key.
 * Of each module, only what changes with the diff alone and never reaches the picture is left out.
 */
export function systemFingerprintOf(evidence: ArchitectureEvidence): string {
  const inputs = pictureInputsOf(evidence);
  const known = fingerprints.get(evidence);
  if (known && known.inputs.every((v, i) => v === inputs[i])) return known.value;
  const hash = createHash("sha256");
  // The rules a picture must pass: a picture accepted under older rules is drawn again.
  hash.update(`${SYSTEM_PICTURE_RULES}\0`);
  feedCanonical(hash, {
    repo: evidence.repoName,
    purpose: evidence.projectPurpose,
    modules: evidence.signature,
    moduleEvidence: evidence.modules.filter((m) => !m.tooling).map(({ diffStatus: _d, nodeIds: _n, actions: _a, ...m }) => m),
    runtime: evidence.runtime,
    designDocs: evidence.designDocs,
    skill: loadSystemPictureSkill()
  });
  const value = hash.digest("hex").slice(0, 24);
  fingerprints.set(evidence, { inputs, value });
  return value;
}

/** What the picture is drawn from, compared by identity so a fingerprint is hashed once per evidence. */
function pictureInputsOf(evidence: ArchitectureEvidence): unknown[] {
  return [evidence.repoName, evidence.projectPurpose, evidence.signature, evidence.modules, evidence.runtime, evidence.designDocs];
}

/**
 * Feeds a value to a hash in one spelling whatever the order its keys were set in: object keys and
 * map entries sorted, set members sorted, undefined left out. Arrays keep their order, which the
 * prompt keeps too. Written piece by piece, so large runtime facts never become one large string.
 */
function feedCanonical(hash: ReturnType<typeof createHash>, value: unknown): void {
  if (value === undefined || value === null || typeof value !== "object") {
    hash.update(value === undefined ? "null" : JSON.stringify(value));
    return;
  }
  if (Array.isArray(value)) {
    hash.update("[");
    value.forEach((v, i) => {
      if (i > 0) hash.update(",");
      feedCanonical(hash, v);
    });
    hash.update("]");
    return;
  }
  if (value instanceof Set) {
    feedCanonical(hash, Array.from(value, (v) => JSON.stringify(v)).sort());
    return;
  }
  const entries = value instanceof Map ? Array.from(value.entries()).map(([k, v]) => [String(k), v] as const) : Object.entries(value);
  hash.update(value instanceof Map ? "M{" : "{");
  entries
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .forEach(([k, v], i) => {
      hash.update(`${i > 0 ? "," : ""}${JSON.stringify(k)}:`);
      feedCanonical(hash, v);
    });
  hash.update("}");
}

/** Raised when the system picture's validation rules change. */
const SYSTEM_PICTURE_RULES = "picture-v4";

const fingerprints = new WeakMap<ArchitectureEvidence, { inputs: unknown[]; value: string }>();

function loadSystemPictureSkill(): string {
  return loadSkillMarkdown(
    "molecode-system-picture",
    "Draw the running system the way its authors do: actors from the ways in, stores and outside services as the code names them, zones for the boundaries parts run in, arrows only for the runtime path with a few plain words for what flows, and the central flow as a numbered sequence. Every arrow must be backed by the code."
  );
}

function pictureFileFor(fingerprint: string, language: LanguageCode): string {
  return path.join(getCacheDir(), `system-picture-${fingerprint}-${language}.json`);
}

/** How many pictures, and pictures known to be missing, this process keeps in memory. */
const PICTURES_REMEMBERED = 64;
/** How long a picture found missing on disk is not looked for again (another process may draw it). */
const MISSING_PICTURE_TTL_MS = 60_000;

const picturesInMemory = new Map<string, CachedSystemPicture>();
/** Pictures looked for on disk and not found, so each compose does not look again: per key, its repository and when. */
const picturesMissing = new Map<string, { repo: string; at: number }>();
/** The fingerprint each repository was last asked about: when its evidence changes, what was missing for the old one is forgotten. */
const currentFingerprintOfRepo = new Map<string, string>();

/** Sets a key as the newest, dropping the oldest keys beyond the limit. */
function remember<V>(map: Map<string, V>, key: string, value: V): void {
  map.delete(key);
  map.set(key, value);
  for (const oldest of map.keys()) {
    if (map.size <= PICTURES_REMEMBERED) break;
    map.delete(oldest);
  }
}

function pictureKey(evidence: ArchitectureEvidence): { key: string; fingerprint: string; language: LanguageCode } {
  const language = evidence.language ?? DEFAULT_LANGUAGE;
  const fingerprint = systemFingerprintOf(evidence);
  if (currentFingerprintOfRepo.get(evidence.repoName) !== fingerprint) {
    for (const [key, missing] of picturesMissing) if (missing.repo === evidence.repoName) picturesMissing.delete(key);
    remember(currentFingerprintOfRepo, evidence.repoName, fingerprint);
  }
  return { key: `${fingerprint}-${language}`, fingerprint, language };
}

function readCachedPicture(evidence: ArchitectureEvidence): CachedSystemPicture | null {
  const { key, fingerprint, language } = pictureKey(evidence);
  const inMemory = picturesInMemory.get(key);
  if (inMemory) return inMemory;
  const missing = picturesMissing.get(key);
  if (missing && Date.now() - missing.at < MISSING_PICTURE_TTL_MS) return null;
  try {
    const file = pictureFileFor(fingerprint, language);
    const cached = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as CachedSystemPicture) : null;
    if (cached && cached.fingerprint === fingerprint && cached.language === language) {
      picturesMissing.delete(key);
      remember(picturesInMemory, key, cached);
      return cached;
    }
  } catch {
    // An unreadable picture is one still to draw.
  }
  remember(picturesMissing, key, { repo: evidence.repoName, at: Date.now() });
  return null;
}

function savePicture(evidence: ArchitectureEvidence, payload: Omit<CachedSystemPicture, "fingerprint" | "language">): void {
  const { key, fingerprint, language } = pictureKey(evidence);
  const entry: CachedSystemPicture = { fingerprint, language, ...payload };
  remember(picturesInMemory, key, entry);
  picturesMissing.delete(key);
  writeJsonCacheAtomic(pictureFileFor(fingerprint, language), entry);
}

/**
 * Where the system picture of this evidence stands. With no runtime facts there is none to draw (a
 * library, say); otherwise it was drawn, failed for exactly this evidence, or is still to draw.
 */
export function systemPictureState(evidence: ArchitectureEvidence): SystemPictureState {
  if (!evidence.runtime) return "none";
  const cached = readCachedPicture(evidence);
  if (cached?.system) return "drawn";
  return cached?.failedAt !== undefined ? "failed" : "missing";
}

/** Forgets that drawing this evidence's picture failed, so the next read asks again (an explicit retry). */
export function forgetSystemPictureFailure(evidence: ArchitectureEvidence): void {
  const cached = readCachedPicture(evidence);
  if (!cached || cached.system) return;
  const { key, fingerprint, language } = pictureKey(evidence);
  picturesInMemory.delete(key);
  remember(picturesMissing, key, { repo: evidence.repoName, at: Date.now() });
  try {
    fs.rmSync(pictureFileFor(fingerprint, language), { force: true });
  } catch {
    // A picture that can't be forgotten on disk is still forgotten here.
  }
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

/**
 * The AI tree for this exact module set in the evidence's language, if one was accepted before,
 * with the system picture drawn from exactly this evidence when there is one (never an older one).
 */
export function loadCachedArchitecture(evidence: ArchitectureEvidence): ArchitectureModel | null {
  const cached = readCachedArchitecture(evidence.signature, evidence.language ?? DEFAULT_LANGUAGE);
  if (!cached) return null;
  const picture = evidence.runtime ? readCachedPicture(evidence)?.system : undefined;
  return withPicture(
    finalizeArchitecture(cached.layers, evidence, new Map(cached.unitFiles), "ai", plainCallReasons(evidence), picture),
    picture ? systemFingerprintOf(evidence) : undefined
  );
}

function withPicture(model: ArchitectureModel, fingerprint: string | undefined): ArchitectureModel {
  return fingerprint && model.system ? { ...model, systemFingerprint: fingerprint } : model;
}

/**
 * Asks the AI operation for the layer tree and caches an accepted one, then has it draw the system
 * picture around it (cached apart, for exactly this evidence). An accepted tree is read once: when
 * only the runtime facts or docs changed, only the picture is drawn again. Returns null when the
 * model is unavailable or never produced an accepted tree; the caller then keeps the deterministic
 * tree. A picture that could not be drawn leaves the tree as it is, marked as failed for this evidence.
 */
export async function refineArchitectureWithAi(
  evidence: ArchitectureEvidence,
  runner: PromptCompletionFn,
  options?: {
    cwd?: string;
    log?: (message: string) => void;
    beforeEachCall?: () => Promise<boolean>;
    onAttempt?: (attempt: number, maxAttempts: number) => void;
  }
): Promise<ArchitectureModel | null> {
  const language = evidence.language ?? DEFAULT_LANGUAGE;
  const cachedTree = readCachedArchitecture(evidence.signature, language);
  if (cachedTree) {
    if (systemPictureState(evidence) === "missing") {
      const { input } = buildArchitectureOperationInput(evidence, buildDeterministicArchitectureDraft(evidence));
      await drawAndSavePicture(evidence, input, cachedTree.layers, runner, options);
    }
    return loadCachedArchitecture(evidence);
  }
  // With no behaviour to organise (empty, all tooling or all shared types) the deterministic tree stands.
  if (!architectureNeedsAi(evidence)) return null;
  const startedAt = Date.now();
  const { input, unitFiles } = buildArchitectureOperationInput(evidence, buildDeterministicArchitectureDraft(evidence));
  const result = await runArchitectureOperation(
    input,
    (prompt, opts) =>
      runner(prompt, {
        cwd: options?.cwd,
        jsonMode: true,
        timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS
      }),
    { log: options?.log, beforeEachCall: options?.beforeEachCall, onAttempt: options?.onAttempt }
  );
  if (!result.approved || !result.output) return null;
  const layers = splitOversizedLeaves(result.output.layers, evidence, unitFiles);
  // The split builds its own sub-tree, which may be deeper than the room it was given.
  foldBeyondDepth(layers, ARCHITECTURE_LIMITS.maxDepth, new RepairLog());
  saveArchitecture(evidence.signature, input.language, {
    signature: evidence.signature,
    language: input.language,
    unitFiles: Array.from(unitFiles.entries()),
    layers
  });
  recordArchitectureDuration(evidence.modules.length, Date.now() - startedAt);
  if (evidence.runtime && systemPictureState(evidence) === "missing") {
    await drawAndSavePicture(evidence, input, layers, runner, options);
  }
  return loadCachedArchitecture(evidence);
}

/** Draws the picture of this evidence and keeps it, or keeps that it failed (stopped reads are neither). */
async function drawAndSavePicture(
  evidence: ArchitectureEvidence,
  input: ArchitectureOperationInput,
  layers: readonly ArchitectureDraftLayer[],
  runner: PromptCompletionFn,
  options?: { cwd?: string; log?: (message: string) => void; beforeEachCall?: () => Promise<boolean> }
): Promise<void> {
  let stopped = false;
  const startedAt = Date.now();
  const system = await drawSystemPicture(input, layers, runner, {
    ...options,
    beforeEachCall: async () => {
      const go = options?.beforeEachCall ? await options.beforeEachCall() : true;
      if (!go) stopped = true;
      return go;
    }
  });
  if (stopped && !system) return;
  savePicture(evidence, system ? { system } : { failedAt: Date.now() });
  if (system) recordPictureDuration(Date.now() - startedAt);
}

function saveArchitecture(signature: string, language: LanguageCode, payload: CachedArchitecture): void {
  const cacheKey = architectureCacheKey(signature, language);
  acceptedInMemory.set(cacheKey, payload);
  writeJsonCacheAtomic(cacheFileFor(cacheKey), payload);
}

/** The system phase around an accepted top level; undefined when the model gave nothing usable. */
async function drawSystemPicture(
  input: ArchitectureOperationInput,
  layers: readonly ArchitectureDraftLayer[],
  runner: PromptCompletionFn,
  options?: { cwd?: string; log?: (message: string) => void; beforeEachCall?: () => Promise<boolean> }
): Promise<SystemDraft | undefined> {
  return (
    (await runSystemPhase(
      systemContextOf(input, layers),
      (prompt, opts) => runner(prompt, { cwd: options?.cwd, jsonMode: true, timeoutMs: opts?.timeoutMs }),
      {
        skillMarkdown: loadSystemPictureSkill(),
        languageInstruction: renderLanguageInstruction(input.language),
        parse: parseJsonObjectFromText,
        log: options?.log,
        beforeEachCall: options?.beforeEachCall
      }
    )) ?? undefined
  );
}

/** What the system phase reads: the accepted top level, each layer with the units under it, and the evidence. */
export function systemContextOf(input: ArchitectureOperationInput, layers: readonly ArchitectureDraftLayer[]): SystemContext {
  const unitsUnder = (l: ArchitectureDraftLayer): string[] => (l.children && l.children.length > 0 ? l.children.flatMap(unitsUnder) : l.units ?? []);
  return {
    language: input.language,
    repoName: input.repoName,
    ...(input.projectPurpose ? { projectPurpose: input.projectPurpose } : {}),
    layers: layers.map((l) => ({ id: l.id, name: l.name, purpose: l.purpose, units: unitsUnder(l) })),
    units: input.units.map((u) => ({
      id: u.id,
      title: u.title,
      files: u.files,
      uses: u.uses,
      ...(u.entryKind ? { entryKind: u.entryKind } : {}),
      ...(u.externalSystems ? { externalSystems: u.externalSystems } : {}),
      ...(u.runtime ? { runtime: u.runtime } : {}),
      ...(u.doc ? { doc: u.doc } : {}),
      ...(u.symbols ? { symbols: u.symbols } : {}),
      ...(u.operations ? { operations: u.operations } : {})
    })),
    ...(input.runtime ? { runtime: input.runtime } : {}),
    ...(input.designDocs ? { designDocs: input.designDocs } : {})
  };
}

/** Whether the AI has anything to organise: with no behaviour (empty, all tooling or shared types) the deterministic tree stands. */
export function architectureNeedsAi(evidence: ArchitectureEvidence): boolean {
  return evidence.modules.some((m) => !m.tooling && !m.sharedKernel);
}

interface ArchitectureTiming {
  modules: number;
  ms: number;
}

const MAX_TIMINGS = 12;

function timingsFile(): string {
  return path.join(getCacheDir(), "architecture-timings.json");
}

function readTimings(): ArchitectureTiming[] {
  try {
    const raw = JSON.parse(fs.readFileSync(timingsFile(), "utf8")) as unknown;
    return Array.isArray(raw)
      ? raw.filter((t): t is ArchitectureTiming => typeof t?.modules === "number" && typeof t?.ms === "number" && t.modules > 0 && t.ms > 0)
      : [];
  } catch {
    return [];
  }
}

function recordArchitectureDuration(modules: number, ms: number): void {
  if (modules <= 0 || ms <= 0) return;
  writeJsonCacheAtomic(timingsFile(), [...readTimings(), { modules, ms }].slice(-MAX_TIMINGS));
}

/**
 * How long reading a repository of this size is likely to take, from the reads this machine has
 * finished before: the median time per file, scaled to this many files. Before any read has
 * finished here, a typical rate stands in (a 300-file repository took about two and a half
 * minutes, a 570-file one about five), so the wait always has an honest order of magnitude.
 */
export function estimateArchitectureDuration(modules: number): number | undefined {
  if (modules <= 0) return undefined;
  const perModule = readTimings()
    .map((t) => t.ms / t.modules)
    .sort((a, b) => a - b);
  const rate = perModule.length > 0 ? perModule[Math.floor(perModule.length / 2)]! : TYPICAL_MS_PER_MODULE;
  return Math.max(MIN_ESTIMATE_MS, Math.round(rate * modules));
}

const TYPICAL_MS_PER_MODULE = 500;
const MIN_ESTIMATE_MS = 45_000;

function pictureTimingsFile(): string {
  return path.join(getCacheDir(), "system-picture-timings.json");
}

function readPictureTimings(): number[] {
  try {
    const raw = JSON.parse(fs.readFileSync(pictureTimingsFile(), "utf8")) as unknown;
    return Array.isArray(raw) ? raw.filter((ms): ms is number => typeof ms === "number" && ms > 0) : [];
  } catch {
    return [];
  }
}

function recordPictureDuration(ms: number): void {
  if (ms <= 0) return;
  writeJsonCacheAtomic(pictureTimingsFile(), [...readPictureTimings(), ms].slice(-MAX_TIMINGS));
}

/**
 * How long drawing the system picture alone is likely to take: the median of the pictures this
 * machine drew before, or about two and a half minutes until it has drawn one.
 */
export function estimateSystemPictureDuration(): number {
  const sorted = readPictureTimings().sort((a, b) => a - b);
  return sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)]! : TYPICAL_PICTURE_MS;
}

const TYPICAL_PICTURE_MS = 150_000;
