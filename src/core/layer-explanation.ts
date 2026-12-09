import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createTranslator, LANGUAGES, type LanguageCode, type LanguageDefinition, type Translator } from "../i18n/index.js";
import { getCacheDir, writeJsonCacheAtomic } from "./ai-enricher.js";
import { findArchitectureLayer, moduleTitle, walkArchitecture } from "./architecture-model.js";
import { parseJsonObjectFromText, type OperationPromptRunner } from "./comprehension-operation.js";
import { designDocSectionsAbout, type DesignDocSection } from "./design-docs.js";
import { renderLanguageInstruction } from "./language.js";
import { buildCallIndex, stepCalls } from "./step-calls.js";
import { loadSkillMarkdown } from "./skill-loader.js";
import { collapseWhitespace, fitLabel, fitSentences } from "./text-fit.js";
import type {
  ArchNode,
  ArchitectureLayerNode,
  ExternalServiceKind,
  LayerExplanation,
  LayerExplanationCall,
  LayerExplanationStep,
  MoleCodeSnapshot
} from "./types.js";

/**
 * "Explain this layer": the card's one AI operation. When someone selects a layer, it explains that
 * layer in depth from its real code, for a developer who has never seen it: what it is for, how it
 * works, what it takes care of and what it leaves to others, who calls it and whom it calls, its
 * parts, and anything worth knowing. The same shape as every MoleCode operation: typed evidence in,
 * a validated typed result out, an injected runner, a deterministic fallback and a content cache.
 */

/** Bump when the prompt, skill, validator or fallback changes what a cached result would contain. */
export const LAYER_EXPLANATION_VERSION = "layer-explanation-v11";
const MAX_ATTEMPTS = 2;
/** Modules the model reads, sampled across the layer's parts. */
const MAX_MODULES = 16;
/** Modules whose code excerpt is included (the rest carry their summaries only). */
const MAX_EXCERPTS = 8;
const MAX_EXCERPT_CHARS = 700;
const MAX_OPERATIONS = 5;
const MAX_CHECKS = 4;
const MAX_JOURNEYS = 6;
/** Journeys whose path through the layer the model reads, and the steps of each. */
const MAX_PATHS = 4;
const MAX_PATH_STEPS = 8;
/** Parts the model writes a sentence for; the rest keep the map's own line. */
const MAX_PROMPT_PARTS = 12;
const MIN_SUMMARY_CHARS = 20;
const MAX_SUMMARY_CHARS = 220;
const MAX_STEPS = 5;
const MAX_STEP_CHARS = 160;
const MAX_LEAD_CHARS = 40;
const MAX_LEAD_WORDS = 6;
const MAX_OWNS = 4;
const MAX_AVOIDS = 3;
const MAX_POINT_CHARS = 180;
const MAX_WHY_CHARS = 200;
const MAX_PART_CHARS = 180;
const MAX_NOTES = 3;
const MAX_NOTE_CHARS = 220;
const MIN_ITEM_CHARS = 8;
const AI_TIMEOUT_MS = 180_000;
/** Steps a layer with a known path must have; with none, the model leaves them out. */
const MIN_ORDERED_STEPS = 2;

// ---------------------------------------------------------------------------------------------
// Typed input and output
// ---------------------------------------------------------------------------------------------

/** One module of the layer, with what its code says it does. */
export interface LayerModuleEvidence {
  /** The module's file (evidence only; never named in the prose). */
  file: string;
  /** Plain name from the file name. */
  title: string;
  /** The part (sub-layer) it belongs to, by name; absent in a leaf. */
  part?: string;
  /** The author's doc comment or the reading's summary of it. */
  about?: string;
  /** How the outside world reaches it, when it is an entry point. */
  entry?: string;
  /** What its functions do, as "name: what it does" (the name is evidence, not prose). */
  operations: string[];
  /** The checks and decisions its code makes, in plain words. */
  checks: string[];
  /** Outside systems it reads from or writes to. */
  outsideSystems: string[];
  /** How many places outside this layer use it: the layer's surface. */
  usedFromOutside: number;
  /** Compact excerpt of its real code. */
  codeExcerpt?: string;
}

/** The real order work takes through the layer: one journey's steps that run in it, in order. */
export interface LayerPathEvidence {
  journeyId: string;
  journey: string;
  steps: Array<{ stepId: string; title: string; part?: string; does: string }>;
  /**
   * Each step really calls the next one: the steps are one path of execution, told in order. When
   * not, the journey's order only breaks ties between steps that may be alternatives (one on
   * success, another on failure), so they are no sequence.
   */
  chained: boolean;
}

export interface LayerExplanationInput {
  task: "explain-layer";
  language: LanguageCode;
  repoName: string;
  projectPurpose?: string;
  layer: {
    id: string;
    name: string;
    /** The map's one-sentence purpose; a draft to deepen, never to copy. */
    purpose: string;
    /** The layers it sits in, top level first. */
    within: string[];
    moduleCount: number;
  };
  /** Sub-layers, or in a leaf its modules (by file path); the first few only (`partCount` says how many). */
  parts: Array<{ id: string; kind: "layer" | "module"; name: string; purpose?: string }>;
  partCount: number;
  modules: LayerModuleEvidence[];
  /** Sibling layers that call it, with the map's reason. */
  callsIn: LayerExplanationCall[];
  /** Sibling layers it calls, with the map's reason. */
  callsOut: LayerExplanationCall[];
  /** Calls between its own parts, with the map's reason: how the work moves inside it. */
  internalCalls: Array<{ from: string; to: string; why: string }>;
  /** The real order of work through it, from the journeys that run through it. */
  paths: LayerPathEvidence[];
  /** Whether the evidence shows an order of work at all; without one, no steps are written. */
  orderKnown: boolean;
  /** User journeys that run through it (their titles and stories are the AI's own, rewritten as it reads on). */
  journeys: Array<{ id: string; title: string; story: string }>;
  /** How many journeys run through it in all. */
  journeyCount: number;
  outsideSystems: string[];
  /** Modules changed in the change on screen (a pull request or a branch). */
  changedModules: number;
  /**
   * What the repository's own design docs say about this layer, when they speak of it: the authors'
   * intent. The code is what is true; where the two disagree, say so.
   */
  designDocs?: DesignDocSection[];
}

export interface LayerExplanationOutput {
  summary?: string;
  steps: LayerExplanationStep[];
  owns: string[];
  avoids: string[];
  callsIn: Record<string, string>;
  callsOut: Record<string, string>;
  parts: Record<string, string>;
  notes: string[];
}

export interface LayerExplanationVerdict {
  /** The submission, merged over what earlier attempts got right, is a complete explanation. */
  approved: boolean;
  issues: string[];
  /** The valid part of this submission alone. */
  normalized: LayerExplanationOutput | null;
}

export interface LayerExplanationEvidence {
  input: LayerExplanationInput;
  /** Code names (types, functions, files) the prose must not quote. */
  codeNames: string[];
  /** Every file of the layer (the prompt reads a sample): the cache key covers them all. */
  files: string[];
  /** Every part of the layer, for the card (the prompt carries the first few). */
  allParts: LayerExplanationInput["parts"];
}

// ---------------------------------------------------------------------------------------------
// Evidence
// ---------------------------------------------------------------------------------------------

function normalizePath(p: string): string {
  return p.replace(/\\/g, "/");
}

function excerpt(code: string | undefined): string | undefined {
  const clean = (code ?? "").trim();
  if (!clean) return undefined;
  return clean.length > MAX_EXCERPT_CHARS ? `${clean.slice(0, MAX_EXCERPT_CHARS)}\n…` : clean;
}

function firstSentence(text: string | undefined): string {
  const clean = collapseWhitespace(text ?? "");
  const match = clean.match(/^.+?[.!?](?=\s|$)/);
  return (match ? match[0] : clean).trim();
}

/** The layers a layer sits in, top level first. */
function ancestorsOf(layers: readonly ArchitectureLayerNode[], layerId: string): ArchitectureLayerNode[] {
  const byId = new Map(Array.from(walkArchitecture(layers)).map((l) => [l.id, l]));
  const chain: ArchitectureLayerNode[] = [];
  let parentId = byId.get(layerId)?.parentId;
  while (parentId && byId.has(parentId)) {
    chain.unshift(byId.get(parentId)!);
    parentId = byId.get(parentId)!.parentId;
  }
  return chain;
}

function filesOf(layer: ArchitectureLayerNode): string[] {
  return layer.children.length === 0 ? layer.modules.map(normalizePath) : layer.children.flatMap(filesOf);
}

/**
 * What one module says about itself: the author's doc comment, or the reading's own summary of its
 * main part. A summary the AI wrote is left out: it lands later and would change the cache key.
 */
function aboutOf(nodes: readonly ArchNode[]): string | undefined {
  for (const n of nodes) {
    const about = firstSentence(n.authorDoc ?? (n.summarySource === "ai" ? undefined : n.summary));
    if (about.length >= MIN_ITEM_CHARS) return about;
  }
  return undefined;
}

/** Takes modules from each part in turn, the most used from outside first, so every part is seen. */
function sampleAcrossParts<T extends { part?: string; usedFromOutside: number }>(modules: T[], limit: number): T[] {
  const groups = new Map<string, T[]>();
  for (const m of modules) {
    const key = m.part ?? "";
    const list = groups.get(key) ?? [];
    list.push(m);
    groups.set(key, list);
  }
  for (const list of groups.values()) list.sort((a, b) => b.usedFromOutside - a.usedFromOutside);
  const queues = Array.from(groups.values());
  const picked: T[] = [];
  for (let round = 0; picked.length < limit && queues.some((q) => q.length > round); round += 1) {
    for (const q of queues) {
      if (picked.length >= limit) break;
      if (q[round]) picked.push(q[round]!);
    }
  }
  return picked;
}

/**
 * Builds the evidence for one layer of the snapshot's map: its parts, a sample of its modules with
 * what their code does, its calls in and out and between its parts, the real order work takes
 * through it, the journeys through it and what the design docs say of it. Null when the layer is unknown.
 */
export function buildLayerExplanationInput(
  snapshot: MoleCodeSnapshot,
  layerId: string,
  language: LanguageCode,
  projectPurpose?: string,
  designDocs: readonly DesignDocSection[] = []
): LayerExplanationEvidence | null {
  const model = snapshot.architecture;
  const layer = findArchitectureLayer(model, layerId);
  if (!model || !layer) return null;
  const t = createTranslator(language);
  const all = model.tooling ? [...model.layers, model.tooling] : model.layers;
  const ancestors = ancestorsOf(all, layer.id);
  const parent = ancestors[ancestors.length - 1];
  const siblings = parent ? parent.children : layer.kind === "tooling" ? [] : model.layers;

  const files = filesOf(layer);
  const fileSet = new Set(files);
  const partOfFile = new Map<string, string>();
  for (const child of layer.children) for (const f of filesOf(child)) partOfFile.set(f, child.name);

  const nodesByFile = new Map<string, ArchNode[]>();
  const fileOfNode = new Map<string, string>();
  const nodeById = new Map<string, ArchNode>();
  for (const n of snapshot.nodes) {
    nodeById.set(n.id, n);
    if (n.kind === "external" || !n.filePath) continue;
    const file = normalizePath(n.filePath);
    fileOfNode.set(n.id, file);
    if (!fileSet.has(file)) continue;
    const list = nodesByFile.get(file) ?? [];
    list.push(n);
    nodesByFile.set(file, list);
  }
  const usedFromOutside = new Map<string, Set<string>>();
  const systemsOfFile = new Map<string, Set<ExternalServiceKind>>();
  for (const e of snapshot.edges) {
    const from = fileOfNode.get(e.source);
    const to = fileOfNode.get(e.target);
    if (to && fileSet.has(to) && from && !fileSet.has(from)) {
      const set = usedFromOutside.get(to) ?? new Set<string>();
      set.add(from);
      usedFromOutside.set(to, set);
    }
    if (from && fileSet.has(from)) {
      const kind = nodeById.get(e.target)?.externalServiceKind;
      if (kind) {
        const set = systemsOfFile.get(from) ?? new Set<ExternalServiceKind>();
        set.add(kind);
        systemsOfFile.set(from, set);
      }
    }
  }
  const systemName = (kind: ExternalServiceKind) => t(`fallback.externalSystems.${kind}` as never);

  const allModules: LayerModuleEvidence[] = files.map((file) => {
    const nodes = (nodesByFile.get(file) ?? []).filter((n) => !n.isBarrel);
    const methods = nodes.flatMap((n) => n.methods);
    const operations = methods
      .filter((m) => m.visibility === undefined || m.visibility === "public" || m.visibility === "export")
      .map((m) => (m.summary ? `${m.name}: ${firstSentence(m.summary)}` : m.name))
      .slice(0, MAX_OPERATIONS);
    const checks = Array.from(
      new Set(
        [...nodes.flatMap((n) => n.decisions ?? []), ...methods.flatMap((m) => m.decisions ?? [])]
          .map((d) => d.plainLanguage.trim())
          .filter(Boolean)
      )
    ).slice(0, MAX_CHECKS);
    const entry = nodes.find((n) => n.triggerKind)?.triggerKind;
    const about = aboutOf(nodes);
    return {
      file,
      title: moduleTitle(file, t),
      ...(partOfFile.has(file) ? { part: partOfFile.get(file)! } : {}),
      ...(about ? { about } : {}),
      ...(entry ? { entry: t(`fallback.entryKinds.${entry}` as never) } : {}),
      operations,
      checks,
      outsideSystems: Array.from(systemsOfFile.get(file) ?? []).map(systemName),
      usedFromOutside: usedFromOutside.get(file)?.size ?? 0,
      codeExcerpt: excerpt(nodes.find((n) => n.codeSnippet)?.codeSnippet)
    };
  });
  const modules = sampleAcrossParts(allModules, MAX_MODULES).map((m, i) => {
    const { codeExcerpt, ...rest } = m;
    return i < MAX_EXCERPTS && codeExcerpt ? { ...rest, codeExcerpt } : rest;
  });

  const nameOf = new Map(siblings.map((s) => [s.id, s.name]));
  const callsOut: LayerExplanationCall[] = layer.calls
    .filter((c) => c.toLayerId !== layer.id && nameOf.has(c.toLayerId))
    .map((c) => ({ layerId: c.toLayerId, name: nameOf.get(c.toLayerId)!, why: c.why }));
  const callsIn: LayerExplanationCall[] = siblings
    .filter((s) => s.id !== layer.id)
    .flatMap((s) => s.calls.filter((c) => c.toLayerId === layer.id).map((c) => ({ layerId: s.id, name: s.name, why: c.why })));
  const childName = new Map(layer.children.map((c) => [c.id, c.name]));
  const internalCalls = layer.children.flatMap((c) =>
    c.calls
      .filter((call) => call.toLayerId !== c.id && childName.has(call.toLayerId))
      .map((call) => ({ from: c.name, to: childName.get(call.toLayerId)!, why: call.why }))
  );

  const allParts: LayerExplanationInput["parts"] =
    layer.children.length > 0
      ? layer.children.map((c) => ({ id: c.id, kind: "layer" as const, name: c.name, purpose: c.purpose }))
      : allModules.map((m) => ({ id: m.file, kind: "module" as const, name: m.title, ...(m.about ? { purpose: m.about } : {}) }));

  const journeyIds = new Set(layer.flows);
  const through = (snapshot.scenarios ?? []).filter((s) => journeyIds.has(s.id));
  const journeys = through.slice(0, MAX_JOURNEYS).map((s) => ({ id: s.id, title: s.title, story: firstSentence(s.story) }));
  // The real order: each journey's steps whose code is in this layer, in the order the journey takes them.
  const callIndex = through.length > 0 ? buildCallIndex(snapshot.edges, snapshot.nodes) : null;
  const paths: LayerPathEvidence[] = through
    .map((s) => {
      const inLayer = [...s.steps]
        .sort((a, b) => a.order - b.order)
        // A step a pull request removes is not how the layer works now; the others keep the journey's order.
        .filter((st) => st.diffStatus !== "removed" && fileSet.has(normalizePath(st.filePath)))
        .slice(0, MAX_PATH_STEPS);
      return {
        journeyId: s.id,
        journey: s.title,
        steps: inLayer.map((st) => ({
          stepId: st.id,
          title: st.title,
          ...(partOfFile.has(normalizePath(st.filePath)) ? { part: partOfFile.get(normalizePath(st.filePath))! } : {}),
          does: firstSentence(st.story)
        })),
        chained: inLayer.length > 1 && inLayer.slice(1).every((to, k) => stepCalls(inLayer[k]!, to, callIndex!, { strict: true }))
      };
    })
    .filter((p) => p.steps.length > 0)
    .sort((a, b) => b.steps.length - a.steps.length)
    .slice(0, MAX_PATHS);
  // Only steps that call one another show an order of work; steps the journey merely lists in a row,
  // and a part using another, are relationships, not a sequence.
  const orderKnown = paths.some((p) => p.chained && p.steps.length >= MIN_ORDERED_STEPS);
  const outsideSystems = Array.from(new Set(allModules.flatMap((m) => m.outsideSystems)));
  const changedModules = files.filter((f) => (nodesByFile.get(f) ?? []).some((n) => n.diffStatus !== "unchanged")).length;
  // Docs are matched by the names the code and the map give this layer; the doc's words are often English.
  const docs = designDocSectionsAbout(designDocs, [
    layer.name,
    ...allParts.map((p) => p.name),
    ...allModules.map((m) => m.title),
    ...files.flatMap((f) => (nodesByFile.get(f) ?? []).map((n) => n.name))
  ]);

  const input: LayerExplanationInput = {
    task: "explain-layer",
    language,
    repoName: snapshot.target.repoName,
    ...(projectPurpose ? { projectPurpose: projectPurpose.slice(0, 300) } : {}),
    layer: {
      id: layer.id,
      name: layer.name,
      purpose: layer.purpose,
      within: ancestors.map((a) => a.name),
      moduleCount: layer.moduleCount
    },
    parts: allParts.slice(0, MAX_PROMPT_PARTS),
    partCount: allParts.length,
    modules,
    callsIn,
    callsOut,
    internalCalls,
    paths,
    orderKnown,
    journeys,
    journeyCount: through.length,
    outsideSystems,
    changedModules,
    ...(docs.length > 0 ? { designDocs: docs } : {})
  };
  const codeNames = Array.from(
    new Set(
      files.flatMap((f) => {
        const nodes = nodesByFile.get(f) ?? [];
        const stem = path.posix.basename(f).replace(/\.[^.]+$/, "");
        return [stem, ...nodes.map((n) => n.name), ...nodes.flatMap((n) => n.methods.map((m) => m.name))];
      })
    )
  ).filter((n) => n.length >= 3);
  return { input, codeNames, files, allParts };
}

// ---------------------------------------------------------------------------------------------
// Objective checks, measured against the input itself
// ---------------------------------------------------------------------------------------------

// A word in code shape: a lower-case run then a capitalised word ("placeOrder", but not "iOS" or
// "gRPC"); three capitalised words run together ("OrderServiceFactory"); snake_case; a call.
const CAMEL_CASE = /\b[a-z][a-z0-9]*[A-Z][a-z]+/;
const LONG_PASCAL_CASE = /\b[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+){2,}\b/;
const SNAKE_CASE = /\b[A-Za-z0-9]+_[A-Za-z0-9_]+\b/;
const CALL = /\b\w+(?:\.\w+)*\(\)|\b\w+\.\w+\(/;
const SOURCE_FILE = /\b[\w-]+\.(?:[cm]?[jt]sx?|py|cs|go|rs|java|kt|rb|php|swift|json|ya?ml|md|toml|sql|sh|ps1)\b/i;
const PATH = /[\w.-]+\/[\w.-]+\.[A-Za-z]{1,5}\b|(?:[\w.-]+\/){2,}[\w.-]+/;

/**
 * The code a sentence must not quote: files and paths, and identifiers as written. An identifier
 * spelled out in everyday words ("loads the map", "connects an account") is ordinary prose, often the
 * plainest way to say what the code does, so only the written form is refused.
 */
class LayerProseRules {
  private readonly identifiers: RegExp | null;

  constructor(input: LayerExplanationInput, codeNames: readonly string[]) {
    // Map names are plain words the reader sees on the map: saying them is fine.
    const plain = new Set(
      [input.layer.name, ...input.layer.within, ...input.parts.map((p) => p.name),
        ...input.callsIn.map((c) => c.name), ...input.callsOut.map((c) => c.name)]
    );
    // The layer's own names that read as code: two capitalised words run together, camelCase, snake_case.
    const written = codeNames.filter((n) => !plain.has(n) && /[a-z0-9][A-Z]|_/.test(n));
    const escaped = written.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    this.identifiers = escaped.length > 0 ? new RegExp(`(?<![\\w])(?:${escaped.join("|")})(?![\\w])`) : null;
  }

  /** Why a sentence breaks a rule, or null. */
  problem(text: string): string | null {
    // Prices, amounts and versions ("12.50", "v2.1") are ordinary words here, not code.
    const prose = text.replace(/\d+\.\d+/g, " ");
    if (SOURCE_FILE.test(prose) || PATH.test(prose)) {
      return "names a file or a path; say what the code does instead of where it lives";
    }
    if (prose.includes("`") || CAMEL_CASE.test(prose) || LONG_PASCAL_CASE.test(prose) || SNAKE_CASE.test(prose) ||
      CALL.test(prose) || this.identifiers?.test(prose)) {
      return "names a class, function or other code identifier; describe the behaviour in everyday words";
    }
    return null;
  }
}

function readText(value: unknown): string {
  return typeof value === "string" ? collapseWhitespace(value) : "";
}

/** A list item as the model meant it: no bullet, number or quotes around it. */
function cleanItem(value: unknown): string {
  return readText(value)
    .replace(/^(?:[-*•+→>]|\d+[.)])\s*/u, "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/gu, "")
    .trim();
}

function normalizeWords(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Ids answered as an object keyed by id, or as a list of `{ <idKey>, <textKey> }`. */
function keyedTexts(value: unknown, idKey: string, textKey: string): Array<[string, unknown]> {
  if (Array.isArray(value)) {
    return value
      .filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === "object")
      .map((v) => [readText(v[idKey]), v[textKey]]);
  }
  return value && typeof value === "object" ? Object.entries(value as Record<string, unknown>) : [];
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
/** Not inside a word, nor joined to one by a hyphen ("first-class"). Any script: `\b` knows only Latin. */
const BEFORE = "(?<![\\p{L}\\p{N}-])";
const AFTER = "(?![\\p{L}\\p{N}-])";
const AT_START = "^[\\s\\p{Pi}\\p{Ps}\"'«]*";
/** What follows an opener for it to open the sentence: a comma, colon or dash, or nothing more. */
const OPENER_END = "\\s*(?:[,:\\u2013\\u2014]|-\\s|$)";

interface OrderPatterns {
  transitions: RegExp[];
  links: RegExp | null;
  condition: RegExp | null;
  sentenceBreak: RegExp;
}

const orderPatterns = new Map<LanguageCode, OrderPatterns>();

function orderPatternsOf(language: LanguageCode): OrderPatterns {
  const known = orderPatterns.get(language);
  if (known) return known;
  const seq: LanguageDefinition["sequence"] = LANGUAGES[language].sequence;
  const prefix = seq.conjunction ? `(?:${escapeRegExp(seq.conjunction)})?` : "";
  const any = (words: readonly string[]) => words.map(escapeRegExp).join("|");
  const notAny = (words: readonly string[] | undefined, end: string) =>
    words?.length ? `(?!(?:${any(words)})${end})` : "";
  const abbreviation = seq.abbreviations?.length ? `(?<!${BEFORE}(?:${any(seq.abbreviations)}))` : "";
  const opened = (words: readonly string[], end: string) =>
    words.length > 0 ? new RegExp(`${AT_START}${prefix}(?:${any(words)})${end}`, "iu") : null;
  // A pronoun, an article or a verb after the opener: it opens a sentence, not a noun phrase.
  const followers = [...seq.pronouns, ...seq.articles];
  const pronoun =
    (followers.length > 0 ? `|\\s+(?:${any(followers)})${AFTER}` : "") +
    (seq.verbForm ? `|\\s+${notAny(seq.scopeHeads, AFTER)}${seq.verbForm}${AFTER}` : "");
  const lookalikes = notAny(seq.conditionLookalikes, AFTER) + notAny(seq.conditionLookalikeStems, "");
  const conditions = [
    ...seq.conditions.map((c) => `(?:${escapeRegExp(c)})${AFTER}`),
    ...(seq.conditionPrefixes ?? []).map((c) => `${lookalikes}${escapeRegExp(c)}\\p{L}`)
  ];
  const patterns: OrderPatterns = {
    transitions: [
      opened(seq.starts, AFTER),
      opened(seq.openers, `(?:${OPENER_END}${pronoun})`),
      opened(seq.commaOpeners, "\\s*,")
    ].filter((p): p is RegExp => p !== null),
    links: seq.links.length > 0 ? new RegExp(`${BEFORE}${prefix}(?:${any(seq.links)})${AFTER}`, "iu") : null,
    condition: conditions.length > 0 ? new RegExp(`${AT_START}${prefix}(?:${conditions.join("|")})`, "iu") : null,
    sentenceBreak: new RegExp(`(?<=[.!?])${abbreviation}\\s+`, "iu")
  };
  orderPatterns.set(language, patterns);
  return patterns;
}

/**
 * Whether a point is told as following another: it opens as a step in a sequence, or links itself
 * to the one before. Words inside a clause ("the first screen", "if it misses, it reads the file and
 * then rebuilds") are not transitions between points and never count.
 */
export function claimsOrder(text: string, language: LanguageCode): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const { transitions, links, condition, sentenceBreak } = orderPatternsOf(language);
  // Sentence by sentence: a point can turn to the next in its second sentence, and a condition
  // opening one sentence tells only what that case does.
  return trimmed
    .split(sentenceBreak)
    .some(
      (sentence) =>
        transitions.some((p) => p.test(sentence)) ||
        (Boolean(links?.test(sentence)) && !condition?.test(sentence))
    );
}

function minStepsOf(input: LayerExplanationInput): number {
  return Math.min(MIN_ORDERED_STEPS, input.layer.moduleCount);
}

/** What a complete explanation still lacks, measured on the candidate as a whole. */
function missingParts(input: LayerExplanationInput, candidate: LayerExplanationOutput): string[] {
  const missing: string[] = [];
  if (!candidate.summary) missing.push("Write a summary: what the layer is for, in one or two sentences.");
  const minSteps = minStepsOf(input);
  if (candidate.steps.length < minSteps) {
    missing.push(
      input.orderKnown
        ? `Write ${minSteps} to ${MAX_STEPS} steps of how the layer works, following the chained paths in the evidence.`
        : `Write ${minSteps} to ${MAX_STEPS} points of how the layer works, by part or concern, with no order between them.`
    );
  }
  if (candidate.owns.length === 0) missing.push(`Write 1 to ${MAX_OWNS} things the layer takes care of.`);
  return missing;
}

/**
 * Checks one submission against the input. Its valid parts are kept (`normalized`); a list item or a
 * neighbour's or part's sentence that breaks a rule is dropped, and the map's own text stands in for
 * it. The steps are kept or dropped as a whole, since one wrong step breaks the order. The verdict
 * is approved when this submission, merged over what earlier attempts got right (`accepted`), is a
 * complete explanation, checked again through this same function.
 */
export function validateLayerExplanation(
  input: LayerExplanationInput,
  raw: Record<string, unknown> | null,
  codeNames: readonly string[] = [],
  accepted: LayerExplanationOutput | null = null
): LayerExplanationVerdict {
  if (!raw) return { approved: false, issues: ["Response did not contain a valid JSON object."], normalized: null };
  const issues: string[] = [];
  const rules = new LayerProseRules(input, codeNames);
  const out: LayerExplanationOutput = { steps: [], owns: [], avoids: [], callsIn: {}, callsOut: {}, parts: {}, notes: [] };

  // An over-long text keeps its whole leading sentences (a shape repair); anything else is the model's.
  const prose = (field: string, value: unknown, min: number, max: number, report = true): string | null => {
    const text = cleanItem(value);
    if (!text) return null;
    const fitted = fitSentences(text, min, max);
    const problem = !fitted ? `must be ${min}..${max} characters of whole sentences` : rules.problem(fitted);
    if (problem) {
      if (report) issues.push(`${field} ${problem}.`);
      return null;
    }
    return fitted;
  };

  const summary = prose("summary", raw.summary, MIN_SUMMARY_CHARS, MAX_SUMMARY_CHARS);
  if (summary && normalizeWords(summary) === normalizeWords(input.layer.purpose)) {
    issues.push("summary copies the map's one-line purpose; explain the layer more deeply in your own words.");
  } else if (summary) {
    out.summary = summary;
  }

  const list = (field: string, value: unknown, max: number, maxChars: number): string[] => {
    const items: string[] = [];
    // Items past the limit are dropped in code: a slip that costs no attempt.
    for (const [i, item] of (Array.isArray(value) ? value : []).slice(0, max).entries()) {
      const text = prose(`${field}[${i + 1}]`, item, MIN_ITEM_CHARS, maxChars);
      if (text) items.push(text);
    }
    return items;
  };
  out.owns = list("owns", raw.owns, MAX_OWNS, MAX_POINT_CHARS);
  out.avoids = list("avoids", raw.avoids, MAX_AVOIDS, MAX_POINT_CHARS);
  out.notes = list("notes", raw.notes, MAX_NOTES, MAX_NOTE_CHARS);

  // How it works: steps in order where a chained path shows one, otherwise points with no order.
  const rawSteps = Array.isArray(raw.steps) ? raw.steps.slice(0, MAX_STEPS) : [];
  const steps: LayerExplanationStep[] = [];
  for (const [i, item] of rawSteps.entries()) {
    const record = item && typeof item === "object" && !Array.isArray(item) ? (item as Record<string, unknown>) : null;
    const text = prose(`steps[${i + 1}].text`, record ? record.text : item, MIN_ITEM_CHARS, MAX_STEP_CHARS);
    const rawLead = record ? readText(record.lead) : "";
    // A lead-in that is too long is cut to its head before a separator, or left out: it only names the step.
    const lead = rawLead ? (fitLabel(rawLead, { min: 2, max: MAX_LEAD_CHARS, maxWords: MAX_LEAD_WORDS }) ?? "") : "";
    const leadProblem = lead ? rules.problem(lead) : null;
    if (leadProblem) issues.push(`steps[${i + 1}].lead ${leadProblem}.`);
    // Points with no proven order must not claim one: a point or lead-in told as following another is dropped.
    if (!input.orderKnown && (claimsOrder(text ?? "", input.language) || claimsOrder(leadProblem ? "" : lead, input.language))) {
      issues.push(`steps[${i + 1}] tells the point as following another; no order is proven, so say what it does without "then" or "first".`);
      continue;
    }
    if (text) steps.push({ lead: leadProblem ? "" : lead, text });
  }
  const minSteps = minStepsOf(input);
  // An ordered sequence stands or falls as a whole (one wrong step breaks the order); points stand alone.
  if (!input.orderKnown) out.steps = steps;
  else if (steps.length === rawSteps.length && steps.length >= minSteps) out.steps = steps;
  else if (rawSteps.length > 0 && steps.length === rawSteps.length) issues.push(`Write ${minSteps} to ${MAX_STEPS} steps.`);

  // A neighbour's or a part's sentence that breaks a rule is dropped; the map's own text stands in for it.
  const keyed = (field: "callsIn" | "callsOut" | "parts", known: ReadonlySet<string>, idKey: string, textKey: string, maxChars: number) => {
    for (const [id, value] of keyedTexts(raw[field], idKey, textKey)) {
      if (!known.has(id) || out[field][id]) continue;
      const text = prose(`${field}['${id}']`, value, MIN_ITEM_CHARS, maxChars, false);
      if (text) out[field][id] = text;
    }
  };
  keyed("callsIn", new Set(input.callsIn.map((c) => c.layerId)), "layerId", "why", MAX_WHY_CHARS);
  keyed("callsOut", new Set(input.callsOut.map((c) => c.layerId)), "layerId", "why", MAX_WHY_CHARS);
  keyed("parts", new Set(input.parts.map((p) => p.id)), "id", "what", MAX_PART_CHARS);

  const candidate = mergeExplanationAttempts(accepted, out);
  const missing = missingParts(input, candidate);
  issues.push(...missing);
  return { approved: missing.length === 0, issues, normalized: out };
}

/** Fields accepted in an earlier attempt are kept when a later attempt drops or breaks them. */
export function mergeExplanationAttempts(
  prev: LayerExplanationOutput | null,
  next: LayerExplanationOutput
): LayerExplanationOutput {
  const pick = <T>(a: T[], b: T[] | undefined): T[] => (a.length > 0 ? a : (b ?? []));
  return {
    summary: next.summary ?? prev?.summary,
    steps: pick(next.steps, prev?.steps),
    owns: pick(next.owns, prev?.owns),
    avoids: pick(next.avoids, prev?.avoids),
    callsIn: { ...(prev?.callsIn ?? {}), ...next.callsIn },
    callsOut: { ...(prev?.callsOut ?? {}), ...next.callsOut },
    parts: { ...(prev?.parts ?? {}), ...next.parts },
    notes: pick(next.notes, prev?.notes)
  };
}

/**
 * A finished explanation (cached, or merged across attempts) checked again as one submission: its
 * normalized form (every field present, anything that breaks a rule dropped), or null when it is not
 * a complete explanation.
 */
export function approvedExplanation(
  input: LayerExplanationInput,
  output: unknown,
  codeNames: readonly string[] = []
): LayerExplanationOutput | null {
  if (!output || typeof output !== "object" || Array.isArray(output)) return null;
  const verdict = validateLayerExplanation(input, output as Record<string, unknown>, codeNames);
  return verdict.approved ? verdict.normalized : null;
}

// ---------------------------------------------------------------------------------------------
// Deterministic fallback: only what the map knows, never a guess
// ---------------------------------------------------------------------------------------------

function fallbackNotes(input: LayerExplanationInput, t: Translator): string[] {
  const notes: string[] = [];
  if (input.outsideSystems.length > 0) {
    notes.push(t("fallback.layerExplanation.reaches", { systems: t.formatList(input.outsideSystems.slice(0, 4)) }));
  }
  if (input.journeyCount > 0) {
    notes.push(t("fallback.layerExplanation.journeys", { count: input.journeyCount }));
  }
  if (input.changedModules > 0) {
    notes.push(t("fallback.layerExplanation.changed", { count: input.changedModules }));
  }
  return notes;
}

export function fallbackLayerExplanation(evidence: LayerExplanationEvidence): LayerExplanation {
  const { input } = evidence;
  const t = createTranslator(input.language);
  return {
    layerId: input.layer.id,
    language: input.language,
    summary: input.layer.purpose,
    steps: [],
    ordered: input.orderKnown,
    owns: [],
    avoids: [],
    callsIn: input.callsIn,
    callsOut: input.callsOut,
    parts: evidence.allParts.map((p) => ({ kind: p.kind, id: p.id, name: p.name, what: firstSentence(p.purpose) })),
    notes: fallbackNotes(input, t),
    source: "fallback"
  };
}

/** An approved explanation laid over the fallback; neighbours and parts keep the map's names and order. */
export function mergeLayerExplanation(fallback: LayerExplanation, output: LayerExplanationOutput | null): LayerExplanation {
  if (!output?.summary) return fallback;
  return {
    ...fallback,
    summary: output.summary,
    steps: output.steps,
    owns: output.owns,
    avoids: output.avoids,
    callsIn: fallback.callsIn.map((c) => ({ ...c, why: output.callsIn[c.layerId] ?? c.why })),
    callsOut: fallback.callsOut.map((c) => ({ ...c, why: output.callsOut[c.layerId] ?? c.why })),
    parts: fallback.parts.map((p) => ({ ...p, what: output.parts[p.id] ?? p.what })),
    notes: output.notes.length > 0 ? output.notes : fallback.notes,
    source: "ai"
  };
}

// ---------------------------------------------------------------------------------------------
// The operation
// ---------------------------------------------------------------------------------------------

export function loadLayerExplanationSkillMarkdown(): string {
  return loadSkillMarkdown(
    "molecode-layer-explanation",
    "Explain one layer of the codebase to a developer who has never seen it, like a senior engineer at a whiteboard: what it is for, how it works step by step, what it owns and what it leaves to others, grounded only in the evidence, never naming files, classes or functions."
  );
}

const SCHEMA =
  '{ "summary": string, "steps": [ { "lead": string, "text": string } ], "owns": string[], "avoids": string[], "callsIn": { [layerId]: string }, "callsOut": { [layerId]: string }, "parts": { [partId]: string }, "notes": string[] }';

function renderPrompt(
  input: LayerExplanationInput,
  skill: string,
  attempt: number,
  priorIssues: string[],
  previous: unknown
): string {
  const steps = input.orderKnown
    ? `"steps" are ${minStepsOf(input)} to ${MAX_STEPS} entries in the order the work really happens, following only the "paths" marked "chained" (the journeys' own steps through this layer, each calling the next); the steps of a path that is not chained may be alternatives (one on success, another on failure), so describe them in "owns" or "notes" as alternatives or relationships, never as numbered steps; "internalCalls" say which part uses which, a relationship and not an order; never invent an order the evidence does not show. Each has a "lead" of a few words naming what happens (at most ${MAX_LEAD_CHARS} characters) and a "text" of one sentence (at most ${MAX_STEP_CHARS} characters).`
    : `The evidence shows no proven order of work through this layer: still write "steps" as ${minStepsOf(input)} to ${MAX_STEPS} points of how it works, by part or concern (what each does with the work), in no particular order. Never number them or link them with "then", "next" or "after that". Each has a "lead" of a few words naming the part or concern (at most ${MAX_LEAD_CHARS} characters) and a "text" of one sentence (at most ${MAX_STEP_CHARS} characters).`;
  const lines = [
    "# Mission",
    "Explain this one layer of the codebase in depth, so a developer who has never seen its code really understands what it does and how: what it is for, how it works, what it takes care of and what it leaves to others, why its neighbours call it and why it calls them, what each of its parts does, and anything worth knowing.",
    "",
    "# Skill: molecode-layer-explanation",
    skill,
    "",
    "# Language",
    renderLanguageInstruction(input.language),
    "",
    "# Instructions",
    `1. Read the structured JSON input at the end of this prompt (attempt ${attempt} of ${MAX_ATTEMPTS}). Everything you need is in it: answer from it alone, without reading files or running tools.`,
    `2. "summary" is one or two sentences (${MIN_SUMMARY_CHARS}..${MAX_SUMMARY_CHARS} characters) and must say more than the layer's draft purpose. ${steps}`,
    `3. "owns" has 1 to ${MAX_OWNS} and "avoids" 0 to ${MAX_AVOIDS} short sentences (at most ${MAX_POINT_CHARS} characters); put in "avoids" only what the evidence shows is left to another layer.`,
    `4. "callsIn" and "callsOut" give, per neighbour by its exact layerId, one sentence of why the call happens (at most ${MAX_WHY_CHARS} characters). "parts" gives, per part by its exact id, one sentence of what it does for this layer (at most ${MAX_PART_CHARS} characters). "notes" has 0 to ${MAX_NOTES} sentences on anything notable or surprising: a risk, a hot spot, an outside system it depends on (at most ${MAX_NOTE_CHARS} characters).`,
    "5. Never name a file, path, class, function or other code identifier in any text; the names of layers and parts may be used as written.",
    '6. "designDocs", when present, is what the repository\'s own design docs say: the authors\' intent. Use it to explain why the layer is shaped the way it is, but trust the code for what it does; where the two disagree, say so plainly in "notes". Never name the doc itself.',
    `7. Submit ONLY valid JSON: ${SCHEMA}`
  ];
  if (priorIssues.length > 0) {
    lines.push(
      "",
      `# Previous answer rejected (${MAX_ATTEMPTS - attempt + 1} attempt left); fix only these and keep the rest`,
      ...priorIssues.map((issue) => `- ${issue}`),
      "",
      "Previous answer:",
      JSON.stringify(previous)
    );
  }
  lines.push("", JSON.stringify(input));
  return lines.join("\n");
}

export interface LayerExplanationRunOptions {
  log?: (message: string) => void;
  timeoutMs?: number;
  /** False once the map this was asked for is no longer the one on screen: no further model call. */
  isCurrent?: () => boolean;
  /** Stops the model call in flight (the reader went away, or the map moved on). */
  signal?: AbortSignal;
}

/**
 * Asks the model, and asks again with the reasons when the explanation is not yet complete. Only an
 * approved explanation is returned; anything less leaves the card with what the map knows. An answer
 * approved after the map moved on is still returned, so it can be kept for when that map comes back.
 */
export async function runLayerExplanationOperation(
  evidence: Pick<LayerExplanationEvidence, "input" | "codeNames">,
  runner: OperationPromptRunner,
  options: LayerExplanationRunOptions = {}
): Promise<{ approved: boolean; output: LayerExplanationOutput | null; issues: string[] }> {
  const { input, codeNames } = evidence;
  const log = options.log ?? (() => undefined);
  const skill = loadLayerExplanationSkillMarkdown();
  let accepted: LayerExplanationOutput | null = null;
  let issues: string[] = [];
  let previous: unknown = null;
  const stopped = () => options.signal?.aborted === true || (options.isCurrent !== undefined && !options.isCurrent());
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (stopped()) break;
    try {
      const prompt = renderPrompt(input, skill, attempt, issues, previous);
      const startedAt = Date.now();
      const completion = await runner(prompt, { timeoutMs: options.timeoutMs ?? AI_TIMEOUT_MS, signal: options.signal });
      const raw = parseJsonObjectFromText(completion.text);
      const verdict = validateLayerExplanation(input, raw, codeNames, accepted);
      // The kinds of issues only (which field), never the content.
      const kinds = Array.from(new Set(verdict.issues.map((i) => i.split(/[\s[.']/)[0])));
      log(
        `layer explanation (${input.modules.length} modules) attempt ${attempt}: ${verdict.approved ? "approved" : "rejected"} after ${Date.now() - startedAt}ms via ${completion.provider ?? "provider"}` +
          (kinds.length > 0 ? ` (${kinds.join(", ")})` : "")
      );
      if (verdict.normalized) accepted = mergeExplanationAttempts(accepted, verdict.normalized);
      const final = verdict.approved ? approvedExplanation(input, accepted, codeNames) : null;
      if (final) return { approved: true, output: final, issues: [] };
      issues = verdict.issues;
      previous = raw;
    } catch (err) {
      issues = [err instanceof Error ? err.message : "Model completion failed."];
      log(`layer explanation attempt ${attempt}: failed`);
    }
  }
  return { approved: false, output: null, issues };
}

// ---------------------------------------------------------------------------------------------
// Cache, by content and language
// ---------------------------------------------------------------------------------------------

/**
 * The cache key: the repository, the evidence the model reads (which carries the language and the
 * layer's names) and the content id of every file in the layer, since the prompt carries only a
 * sample of them and excerpts of their code. Journey titles and step wording are the AI's own and
 * are rewritten as it reads on, so the key holds which journeys and steps run through the layer.
 */
export function layerExplanationSignature(
  evidence: Pick<LayerExplanationEvidence, "input" | "files">,
  scope: { repo: string; fileVersions?: ReadonlyMap<string, string> }
): string {
  const { input, files } = evidence;
  const stable = {
    ...input,
    journeys: input.journeys.map((j) => j.id),
    paths: input.paths.map((p) => ({ journeyId: p.journeyId, chained: p.chained, steps: p.steps.map((s) => s.stepId) }))
  };
  const hash = crypto.createHash("sha256");
  hash.update(`${LAYER_EXPLANATION_VERSION}\u0000${path.resolve(scope.repo)}\u0000${JSON.stringify(stable)}`);
  for (const file of [...files].sort()) hash.update(`\u0000${file}:${scope.fileVersions?.get(file) ?? ""}`);
  return hash.digest("hex").slice(0, 32);
}

function cacheFile(signature: string): string {
  return path.join(getCacheDir(), "layer-explanation", `${signature}.json`);
}

/** A cached explanation, only when it still passes the checks as a whole (an old or broken file is ignored). */
export function readLayerExplanationCache(
  signature: string,
  evidence: Pick<LayerExplanationEvidence, "input" | "codeNames">
): LayerExplanationOutput | null {
  try {
    const file = cacheFile(signature);
    if (!fs.existsSync(file)) return null;
    const cached: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    return approvedExplanation(evidence.input, cached, evidence.codeNames);
  } catch {
    return null;
  }
}

export function writeLayerExplanationCache(signature: string, value: LayerExplanationOutput): void {
  writeJsonCacheAtomic(cacheFile(signature), value);
}
