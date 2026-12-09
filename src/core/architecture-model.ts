import crypto from "node:crypto";
import path from "node:path";
import { createTranslator, DEFAULT_LANGUAGE, isLanguageCode, type LanguageCode, type Translator } from "../i18n/index.js";
import type { DesignDocSection } from "./design-docs.js";
import { type RuntimeFacts, waysIn } from "./runtime-facts.js";
import { finalizeSystemPicture, type SystemDraft } from "./system-picture.js";
import type {
  ArchEdgeKind,
  ArchNode,
  ArchitectureLayerCall,
  ArchitectureLayerNode,
  ArchitectureModel,
  DiffStatus,
  ExternalServiceKind,
  MoleCodeSnapshot,
  MapLayer,
  TriggerKind
} from "./types.js";

/** Id of the quiet node, beside the layers, that holds tooling (scripts, assets) the product does not depend on. */
export const TOOLING_LAYER_ID = "tooling";

/** Plain names for the outside systems the analyzer recognises. */
export const EXTERNAL_SYSTEM_LABELS: Record<ExternalServiceKind, string> = {
  "azure-eventhub": "Event Hubs",
  "service-bus": "Service Bus",
  "blob-storage": "blob storage",
  "sql-database": "SQL database",
  kusto: "Kusto",
  "cosmos-nosql": "Cosmos DB",
  "redis-cache": "Redis",
  "key-vault": "Key Vault",
  "ai-provider": "AI models",
  github: "GitHub",
  "azure-devops": "Azure DevOps",
  "git-vcs": "Git",
  filesystem: "local files",
  "http-api": "web services"
};

/** Plain names for the ways the outside world reaches an entry point. */
export const ENTRY_KIND_LABELS: Record<TriggerKind, string> = {
  http_route: "HTTP",
  cli_command: "CLI",
  mcp_tool: "MCP",
  event_consumer: "background worker",
  scheduled_job: "scheduled jobs",
  ui_action: "UI",
  orchestrator: "orchestrator"
};

/** Id that addresses the whole system: its children are the top-level layers. */
export const ARCHITECTURE_ROOT_ID = "root";

/** Edge kinds that mean "this module needs that one". */
const DEPENDENCY_EDGE_KINDS: ReadonlySet<ArchEdgeKind> = new Set([
  "calls",
  "imports",
  "injects",
  "implements",
  "layer_bypass"
]);

const ACRONYMS = new Set([
  "api", "ui", "cli", "sdk", "mcp", "db", "sql", "http", "https", "jwt", "sso",
  "ai", "ml", "io", "url", "json", "xml", "html", "css", "dto", "id", "pr", "ci", "ssh"
]);

export interface ArchitectureModuleEvidence {
  /** Repository-relative file path; the module's identity. */
  path: string;
  nodeIds: string[];
  /** Plain name derived from the file name. */
  title: string;
  /** Classes, services and components the file declares. */
  symbols: string[];
  /** The author's own doc comment, when the code has one. */
  doc?: string;
  triggerKind?: TriggerKind;
  diffStatus: DiffStatus;
  /** Names of the functions it offers to other modules: what it does, in the code's own words. */
  operations: string[];
  /**
   * The offered functions that do something (verb-first camelCase names that are neither checks
   * returning a boolean nor React hooks), with how many calls other modules make to each: the ones
   * others call are what the module does for the rest of the system.
   */
  actions: Array<{ name: string; callerFiles: string[] }>;
  /** It declares components that draw part of the screen. */
  drawsScreen: boolean;
  /** Outside systems it reads from or writes to. */
  externalSystems: ExternalServiceKind[];
  /** Most of its parts draw the screen. */
  presentation: boolean;
  /**
   * Declares only shared types and contracts (no behaviour) and depends on nothing but other such
   * modules. It belongs to the layer that owns it, and using it is never a call between layers.
   */
  sharedKernel: boolean;
  /** Tooling outside the product (scripts, assets) that no product module depends on. */
  tooling: boolean;
  /** Only re-exports other modules (a package index); like shared types, it is never a layer of its own. */
  reExportsOnly?: boolean;
}

export interface ArchitectureFlowEvidence {
  id: string;
  title: string;
  story: string;
  modules: string[];
  /** The files its steps run in, in step order (collaborators left out). */
  stepFiles?: string[];
}

/** Deterministic evidence the architecture is built from: modules, their dependencies, journeys. */
export interface ArchitectureEvidence {
  repoName: string;
  projectPurpose?: string;
  modules: ArchitectureModuleEvidence[];
  /** Directed module dependencies: path -> paths it imports or calls. */
  dependencies: Map<string, Set<string>>;
  /** Only the calls among them (path -> paths whose code it runs): how control moves, not what it uses. */
  calls?: Map<string, Set<string>>;
  flows: ArchitectureFlowEvidence[];
  subsystems: Array<{ id: string; name: string; rootPath: string }>;
  /** Language the layer names, purposes and call reasons are written in (English when absent). */
  language?: LanguageCode;
  /** Identity of the module set; the AI tree is cached against it (and the language). */
  signature: string;
  /** What the code says about the running system: processes, routes, calls, stores (see `runtime-facts.ts`). */
  runtime?: RuntimeFacts;
  /** The repository's own design docs, an optional hint for names. */
  designDocs?: DesignDocSection[];
}

/** A layer as drafted by the deterministic builder or the AI, before graph facts are attached. */
export interface ArchitectureDraftLayer {
  id: string;
  name: string;
  purpose: string;
  children?: ArchitectureDraftLayer[];
  /** Set only on the quiet tooling layer the host adds. */
  kind?: "tooling";
  /** Units owned by a leaf (a unit is one file, or a group of files for very large repos). */
  units?: string[];
  calls?: Array<{ toLayerId: string; why: string }>;
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, "/");
}

/** "http-server" -> "HTTP server", "WorldMapCanvas" -> "World map canvas". */
export function humanizeName(raw: string): string {
  const words = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (words.length === 0) return raw;
  return words
    .map((w, i) => {
      const low = w.toLowerCase();
      if (ACRONYMS.has(low)) return low.toUpperCase();
      return i === 0 ? low.charAt(0).toUpperCase() + low.slice(1) : low;
    })
    .join(" ");
}

/** Lower-cases the first letter for use mid-sentence, unless the first word is an acronym. */
export function inSentence(name: string): string {
  const first = name.split(" ")[0] ?? "";
  return first.length > 1 && first === first.toUpperCase() ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

const SOURCE_ROOT_DIRS = new Set(["", ".", "src", "lib", "source", "app", "pkg"]);

/**
 * A module's plain name from its file name. An entry file at the source root ("src/index.ts") is
 * named for the package it opens, in the translator's language.
 */
export function moduleTitle(filePath: string, t: Translator): string {
  const stem = path.posix.basename(filePath).replace(/\.[^.]+$/, "");
  if (/^(index|main|mod|__init__|program)$/i.test(stem)) {
    const dir = path.posix.basename(path.posix.dirname(filePath));
    return SOURCE_ROOT_DIRS.has(dir.toLowerCase())
      ? t("fallback.architecture.packageEntry", { stem: stem.toLowerCase() })
      : `${humanizeName(dir)} ${stem.toLowerCase()}`;
  }
  return humanizeName(stem);
}

function firstSentence(text: string, maxChars = 200): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentence = clean.match(/^(.{12,}?[.!?])(?:\s|$)/)?.[1] ?? clean;
  return sentence.length > maxChars ? `${sentence.slice(0, maxChars - 1).trimEnd()}…` : sentence;
}

/**
 * Identity of the module set a tree is built for: each module's path plus whether it is tooling or a
 * shared type module, since both change which units a tree places.
 */
export function computeArchitectureSignature(
  repoName: string,
  modules: ReadonlyArray<Pick<ArchitectureModuleEvidence, "path" | "tooling" | "sharedKernel">>
): string {
  const hash = crypto.createHash("sha256");
  hash.update("architecture-v3:");
  hash.update(repoName);
  hash.update("|");
  for (const m of [...modules].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    hash.update(`|${m.path}:${m.tooling ? "t" : ""}${m.sharedKernel ? "k" : ""}`);
  }
  return hash.digest("hex").slice(0, 24);
}

const DECLARATION_ONLY_FIELD_TYPES = new Set(["interface", "type", "enum"]);

/** A part that only declares types (interfaces, type aliases, enums) and has no functions. */
function declaresOnlyTypes(node: ArchNode): boolean {
  return (
    !node.isBarrel &&
    node.methods.length === 0 &&
    node.fields.length > 0 &&
    node.fields.every((f) => DECLARATION_ONLY_FIELD_TYPES.has(f.typeName))
  );
}

/** Shared kernel: type-only modules that depend on nothing but other type-only modules. */
function findSharedKernel(
  candidates: ReadonlySet<string>,
  dependencies: Map<string, Set<string>>
): Set<string> {
  const kernel = new Set(candidates);
  for (let changed = true; changed; ) {
    changed = false;
    for (const f of Array.from(kernel)) {
      if (Array.from(dependencies.get(f) ?? []).some((g) => !kernel.has(g))) {
        kernel.delete(f);
        changed = true;
      }
    }
  }
  return kernel;
}

function topFolderOf(filePath: string): string {
  const slash = filePath.indexOf("/");
  return slash < 0 ? "" : filePath.slice(0, slash);
}

/** A folder holding more than this share of the modules is part of the product, whatever else is true. */
const MAX_TOOLING_SHARE = 0.2;

/**
 * Tooling: whole top-level folders outside the main source folder (scripts, assets, build helpers)
 * that no journey from outside the folder reaches, that no other module depends on, that are not a
 * separately built package, and that are a small part of the repository.
 */
function findTooling(
  paths: readonly string[],
  dependencies: Map<string, Set<string>>,
  flows: readonly ArchitectureFlowEvidence[],
  subsystemRoots: readonly string[]
): Set<string> {
  const byFolder = new Map<string, string[]>();
  for (const p of paths) byFolder.set(topFolderOf(p), [...(byFolder.get(topFolderOf(p)) ?? []), p]);
  const mainFolder = Array.from(byFolder.entries()).sort((a, b) => b[1].length - a[1].length)[0]?.[0];
  const tooling = new Set<string>();
  for (const [folder, files] of byFolder) {
    if (folder === "" || folder === mainFolder || files.length > paths.length * MAX_TOOLING_SHARE) continue;
    const inFolder = new Set(files);
    const usedFromOutside = Array.from(dependencies.entries()).some(
      ([from, targets]) => !inFolder.has(from) && Array.from(targets).some((t) => inFolder.has(t))
    );
    const reachedFromOutside = flows.some(
      (f) => f.modules.some((m) => inFolder.has(m)) && f.modules.some((m) => !inFolder.has(m))
    );
    const inSubsystem = files.some((f) => subsystemRoots.some((root) => f.startsWith(`${root}/`)));
    if (usedFromOutside || reachedFromOutside || inSubsystem) continue;
    files.forEach((f) => tooling.add(f));
  }
  return tooling;
}

/** Collects modules (one per source file), their dependency graph and journeys from a snapshot. */
export function collectArchitectureEvidence(snapshot: MoleCodeSnapshot): ArchitectureEvidence {
  const fileOfNode = new Map<string, string>();
  const byPath = new Map<string, ArchitectureModuleEvidence>();
  const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  // Titles are the code's own words in every language, so a layer named after one keeps its id.
  const codeWords = createTranslator(DEFAULT_LANGUAGE);
  const typeOnlyByPath = new Map<string, boolean>();
  const presentationVotes = new Map<string, number>();
  for (const node of snapshot.nodes) {
    if (node.kind === "external" || !node.filePath) continue;
    const filePath = normalizePath(node.filePath);
    fileOfNode.set(node.id, filePath);
    let mod = byPath.get(filePath);
    if (!mod) {
      mod = {
        path: filePath,
        nodeIds: [],
        title: moduleTitle(filePath, codeWords),
        symbols: [],
        diffStatus: node.diffStatus,
        operations: [],
        actions: [],
        drawsScreen: false,
        externalSystems: [],
        presentation: false,
        sharedKernel: false,
        tooling: false
      };
      byPath.set(filePath, mod);
    }
    mod.nodeIds.push(node.id);
    if (node.kind !== "module" && !mod.symbols.includes(node.name)) mod.symbols.push(node.name);
    // The module's own doc says what the file is for; a class doc only speaks for that class.
    const authorDoc = node.authorDoc ?? (node.summarySource === "doc" ? node.summary : undefined);
    if (authorDoc && (!mod.doc || node.kind === "module")) {
      mod.doc = firstSentence(authorDoc, 240);
    }
    if (node.kind === "component") mod.drawsScreen = true;
    if (node.isBarrel) mod.reExportsOnly = true;
    if (!mod.triggerKind && node.triggerKind) mod.triggerKind = node.triggerKind;
    if (mod.diffStatus === "unchanged" && node.diffStatus !== "unchanged") mod.diffStatus = node.diffStatus;
    for (const m of node.methods) {
      const offered = m.visibility === "export" || m.visibility === "public";
      if (offered && m.name.length >= 3 && !mod.operations.includes(m.name)) mod.operations.push(m.name);
      const isCheck = m.returnType === "boolean" || /\bis\b/.test(m.returnType ?? "");
      const doesSomething = /^[a-z][a-z0-9]*[A-Z]/.test(m.name) && !isCheck && !/^use[A-Z]/.test(m.name);
      if (offered && doesSomething && !mod.actions.some((a) => a.name === m.name)) {
        mod.actions.push({ name: m.name, callerFiles: [] });
      }
    }
    typeOnlyByPath.set(filePath, (typeOnlyByPath.get(filePath) ?? true) && declaresOnlyTypes(node));
    presentationVotes.set(filePath, (presentationVotes.get(filePath) ?? 0) + (node.layer === "presentation" ? 1 : -1));
  }

  const dependencies = new Map<string, Set<string>>();
  const calls = new Map<string, Set<string>>();
  // `part|name` of every part a part calls, by name: an injection is a call when its interface is one.
  const calledByName = new Set(
    snapshot.edges
      .filter((c) => (c.kind === "calls" || c.kind === "layer_bypass") && c.diffStatus !== "removed")
      .map((c) => `${c.source}|${nodeById.get(c.target)?.name ?? ""}`)
  );
  for (const edge of snapshot.edges) {
    if (edge.diffStatus === "removed") continue;
    if (edge.kind === "external_io") {
      const mod = byPath.get(fileOfNode.get(edge.source) ?? "");
      const kind = nodeById.get(edge.target)?.externalServiceKind;
      if (mod && kind && !mod.externalSystems.includes(kind)) mod.externalSystems.push(kind);
      continue;
    }
    if (!DEPENDENCY_EDGE_KINDS.has(edge.kind)) continue;
    const from = fileOfNode.get(edge.source);
    const to = fileOfNode.get(edge.target);
    if (!from || !to || from === to) continue;
    if (edge.kind === "calls" && edge.targetMethod) {
      const action = byPath.get(to)?.actions.find((a) => a.name === edge.targetMethod);
      if (action && !action.callerFiles.includes(from)) action.callerFiles.push(from);
    }
    const set = dependencies.get(from) ?? new Set<string>();
    set.add(to);
    dependencies.set(from, set);
    // A call that skips a layer is still a call: control moves along it.
    // An injection (`di::`) says the code holds the other part through an interface; it is a call
    // only when the code also calls that interface.
    const injectedOnly =
      edge.id.startsWith("di::") &&
      !edge.alsoCalledDirectly &&
      !calledByName.has(`${edge.source}|${edge.viaInterface ?? ""}`);
    if ((edge.kind === "calls" || edge.kind === "layer_bypass") && !injectedOnly) {
      const called = calls.get(from) ?? new Set<string>();
      called.add(to);
      calls.set(from, called);
    }
  }

  const flows: ArchitectureFlowEvidence[] = (snapshot.scenarios ?? []).map((sc) => {
    const files = new Set<string>();
    const stepFiles: string[] = [];
    for (const st of [...sc.steps].sort((a, b) => a.order - b.order)) {
      const main = fileOfNode.get(st.nodeId) ?? (st.filePath ? normalizePath(st.filePath) : undefined);
      // One entry per step, so step indexes match the journey's own steps.
      stepFiles.push(main ?? "");
      if (main) files.add(main);
      for (const nodeId of [st.nodeId, ...st.collaboratorNodeIds]) {
        const f = fileOfNode.get(nodeId);
        if (f) files.add(f);
      }
    }
    return { id: sc.id, title: sc.title, story: sc.story, modules: Array.from(files), stepFiles };
  });

  const kernel = findSharedKernel(
    new Set(Array.from(typeOnlyByPath.entries()).filter(([, only]) => only).map(([p]) => p)),
    dependencies
  );
  const subsystems = (snapshot.subsystems ?? []).map((s) => ({ id: s.id, name: s.name, rootPath: s.rootPath }));
  const tooling = findTooling(Array.from(byPath.keys()), dependencies, flows, subsystems.map((s) => s.rootPath));
  for (const mod of byPath.values()) {
    mod.presentation = (presentationVotes.get(mod.path) ?? 0) > 0;
    mod.sharedKernel = kernel.has(mod.path);
    mod.tooling = tooling.has(mod.path);
    mod.operations = mod.operations.slice(0, 8);
  }

  const modules = Array.from(byPath.values()).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return {
    repoName: snapshot.target.repoName,
    projectPurpose: snapshot.mainFlow.narrative || undefined,
    modules,
    dependencies,
    calls,
    flows,
    subsystems,
    ...(isLanguageCode(snapshot.language) ? { language: snapshot.language } : {}),
    signature: computeArchitectureSignature(snapshot.target.repoName, modules)
  };
}

/** Counts module-to-module dependencies from one set of files into another. */
export function countDependencies(
  dependencies: Map<string, Set<string>>,
  fromFiles: Iterable<string>,
  toFiles: ReadonlySet<string>
): Map<string, number> {
  const usedTargets = new Map<string, number>();
  for (const f of fromFiles) {
    for (const g of dependencies.get(f) ?? []) {
      if (toFiles.has(g)) usedTargets.set(g, (usedTargets.get(g) ?? 0) + 1);
    }
  }
  return usedTargets;
}

/** Lower-case words of a text, splitting identifiers (`parseSourceFile`, `git-utils`) as well as prose. */
export function splitWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 2);
}

/** Everything the code itself says about a module: path, names, functions, doc, entry kind, outside systems. */
export function moduleVocabulary(m: ArchitectureModuleEvidence): string[] {
  return splitWords(
    [
      m.path,
      m.title,
      ...m.symbols,
      ...m.operations,
      ...m.actions.map((a) => a.name),
      m.doc ?? "",
      m.triggerKind ? ENTRY_KIND_LABELS[m.triggerKind] : "",
      ...m.externalSystems.map((k) => EXTERNAL_SYSTEM_LABELS[k])
    ].join(" ")
  );
}

function commonPrefixLength(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  return i;
}

/** Same word up to inflection: `parse`/`parsing`/`parser`, `analysis`/`analyzer`, `forge`/`forges`. */
export function sameWordFamily(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  const common = commonPrefixLength(a, b);
  if (shorter >= 3 && common === shorter) return true;
  return shorter >= 5 && common >= Math.max(4, shorter - 2);
}

/** The words a layer's own modules use, for checking that a name or purpose is grounded in them. */
export class GroundingVocabulary {
  private readonly words: Set<string>;

  constructor(words: Iterable<string>) {
    this.words = new Set(words);
  }

  has(word: string): boolean {
    if (this.words.has(word)) return true;
    for (const w of this.words) if (sameWordFamily(w, word)) return true;
    return false;
  }
}

/**
 * The repository's own module, type and function names (two words or more), to tell a plain sentence
 * from one that names code: "the layout worker bundle" spells `layoutWorker`, in any inflection.
 */
export class CodeNames {
  private readonly names: string[][] = [];

  constructor(rawNames: Iterable<string>) {
    const seen = new Set<string>();
    for (const raw of rawNames) {
      const words = splitWords(raw);
      const key = words.join(" ");
      if (words.length >= 2 && !seen.has(key)) {
        seen.add(key);
        this.names.push(words);
      }
    }
  }

  /** Whether the text, leaving out `skipped` words (articles by default), says one of the names word by word. */
  spelledIn(text: string, skipped: ReadonlySet<string> = ARTICLES): boolean {
    const words = splitWords(text).filter((w) => !skipped.has(w));
    return this.names.some((name) =>
      words.some((_, at) => name.every((part, k) => words[at + k] !== undefined && sameWordFamily(words[at + k]!, part)))
    );
  }
}

const ARTICLES: ReadonlySet<string> = new Set(["the", "an"]);

/** Whether a sentence names no code: no file name, no camelCase or snake_case identifier, none of `names`. */
export function readsWithoutCodeNames(text: string, names: CodeNames): boolean {
  if (/[`_]|\w\.\w|\b[a-z]+[A-Z]/.test(text)) return false;
  return !names.spelledIn(text);
}

/**
 * Writes the reason for a call between layers when the tree gives none: what the caller gets from
 * the callee, in plain words, or "" when that can't be said. `calleeFiles` are the callee's files
 * the caller really uses.
 */
export type CallReasonWriter = (callerFiles: ReadonlySet<string>, calleeFiles: readonly string[]) => string;

/**
 * The quiet tooling node: hidden by default, kept beside the product's layers rather than among them,
 * and only present when the repository has tooling at all.
 */
function toolingDraft(evidence: ArchitectureEvidence, t: Translator): ArchitectureDraftLayer | null {
  const tooling = evidence.modules.filter((m) => m.tooling);
  if (tooling.length === 0) return null;
  return {
    id: TOOLING_LAYER_ID,
    name: t("fallback.architecture.toolingName"),
    purpose: t("fallback.architecture.toolingPurpose"),
    kind: "tooling",
    units: tooling.map((m) => m.path)
  };
}

/**
 * Turns a drafted tree into the model: resolves units to files, derives every "calls" edge between
 * siblings from the real dependency graph (keeping a drafted reason when one is backed, else asking
 * `describeCall`), and attaches the journeys that run through each layer. Using a shared-kernel
 * module is not a call, and tooling is returned beside the layers as `tooling`.
 */
export function finalizeArchitecture(
  productDraft: ArchitectureDraftLayer[],
  evidence: ArchitectureEvidence,
  productUnitFiles: ReadonlyMap<string, readonly string[]>,
  source: ArchitectureModel["source"],
  describeCall: CallReasonWriter,
  /** The AI's system picture for this tree; without it the picture is read from the runtime facts alone. */
  systemDraft?: SystemDraft
): ArchitectureModel {
  const t = createTranslator(evidence.language ?? DEFAULT_LANGUAGE);
  const tooling = toolingDraft(evidence, t);
  const draft = productDraft;
  const unitFiles = new Map(productUnitFiles);
  for (const u of tooling?.units ?? []) unitFiles.set(u, [u]);
  const kernel = new Set(evidence.modules.filter((m) => m.sharedKernel).map((m) => m.path));
  const callTargets = (files: ReadonlySet<string>): Set<string> =>
    new Set(Array.from(files).filter((f) => !kernel.has(f)));

  const filesOf = new Map<ArchitectureDraftLayer, string[]>();
  const collect = (layer: ArchitectureDraftLayer): string[] => {
    const files =
      layer.children && layer.children.length > 0
        ? layer.children.flatMap(collect)
        : (layer.units ?? []).flatMap((u) => unitFiles.get(u) ?? []);
    filesOf.set(layer, files);
    return files;
  };
  draft.forEach(collect);

  /** A layer's files, for working out who calls into it from outside its parent. */
  interface OuterLayer {
    id: string;
    files: ReadonlySet<string>;
  }
  // Control enters a layer through a call; importing its types or implementing its interface does not.
  const callsInto = (fromFiles: Iterable<string>, toFiles: ReadonlySet<string>): number => {
    let weight = 0;
    for (const n of countDependencies(evidence.calls ?? evidence.dependencies, fromFiles, callTargets(toFiles)).values()) {
      weight += n;
    }
    return weight;
  };

  const build = (
    siblings: ArchitectureDraftLayer[],
    depth: number,
    parentId: string | undefined,
    outer: readonly OuterLayer[]
  ): ArchitectureLayerNode[] => {
    const siblingFiles = siblings.map((s) => new Set(filesOf.get(s) ?? []));
    return siblings.map((layer, i) => {
      const files = filesOf.get(layer) ?? [];
      const fileSet = siblingFiles[i]!;
      const draftedWhy = new Map((layer.calls ?? []).map((c) => [c.toLayerId, c.why]));
      const calls: ArchitectureLayerCall[] = [];
      siblings.forEach((other, j) => {
        if (j === i) return;
        const used = countDependencies(evidence.dependencies, fileSet, callTargets(siblingFiles[j]!));
        if (used.size === 0) return;
        let weight = 0;
        for (const n of used.values()) weight += n;
        calls.push({
          toLayerId: other.id,
          why: draftedWhy.get(other.id) || describeCall(fileSet, Array.from(used.keys())),
          weight
        });
      });
      const enteredFrom = outer
        .map((o) => ({ fromLayerId: o.id, weight: callsInto(o.files, fileSet) }))
        .filter((e) => e.weight > 0);
      const flowSteps: Record<string, number[]> = {};
      for (const f of evidence.flows) {
        const at = (f.stepFiles ?? []).flatMap((file, k) => (fileSet.has(file) ? [k] : []));
        if (at.length > 0) flowSteps[f.id] = at;
      }
      // Who can call into the sub-layers from outside: the layers beside this one, and everything
      // that could already call into this one from further out.
      const childOuter = [
        ...outer,
        ...siblings.map((s, j) => ({ id: s.id, files: siblingFiles[j]! })).filter((s) => s.id !== layer.id)
      ];
      const children =
        layer.children && layer.children.length > 0 ? build(layer.children, depth + 1, layer.id, childOuter) : [];
      const leafModules = children.length > 0 ? [] : [...files].sort();
      const sharedKernel = leafModules.filter((f) => kernel.has(f));
      return {
        id: layer.id,
        name: layer.name,
        purpose: layer.purpose,
        depth,
        ...(parentId ? { parentId } : {}),
        ...(layer.kind === "tooling" ? { kind: "tooling" as const, hiddenByDefault: true } : {}),
        children,
        childCount: children.length,
        modules: leafModules,
        ...(sharedKernel.length > 0 ? { sharedKernel } : {}),
        moduleCount: files.length,
        flows: evidence.flows.filter((f) => f.modules.some((m) => fileSet.has(m))).map((f) => f.id),
        ...(Object.keys(flowSteps).length > 0 ? { flowSteps } : {}),
        ...(enteredFrom.length > 0 ? { enteredFrom } : {}),
        calls
      };
    });
  };

  if (tooling) collect(tooling);
  // Tooling sits beside the product's layers, never among them: it is not part of the big picture.
  const toolingNode = tooling ? build([tooling], 0, undefined, [])[0] : undefined;
  const layers = build(draft, 0, undefined, []);
  const system = systemPictureFor(layers, evidence, unitFiles, systemDraft);
  if (system) {
    for (const layer of layers) {
      const zone = system.layerZones[layer.id];
      if (zone) layer.zoneId = zone;
    }
  }
  // Each way in the code has (a route group, a message, a timer, a worker), at the layer that handles it:
  // one rule for every reader (runtime-facts' waysIn).
  if (evidence.runtime) {
    const ways = waysIn(evidence.runtime);
    for (const layer of layers) {
      const files = new Set(filesInLayer(layer));
      const here = ways.filter((w) => w.handlers.some((h) => files.has(h))).map(({ kind, group, evidence: said }) => ({ kind, group, evidence: said }));
      if (here.length > 0) layer.waysIn = here;
    }
  }
  return {
    source,
    signature: evidence.signature,
    language: t.language,
    layers,
    ...(toolingNode ? { tooling: toolingNode } : {}),
    ...(system ? { system: system.picture } : {})
  };
}

/** The AI's picture, when it drew one; without AI the top level stays the map's own (no guess shown as fact). */
function systemPictureFor(
  layers: readonly ArchitectureLayerNode[],
  evidence: ArchitectureEvidence,
  unitFiles: ReadonlyMap<string, readonly string[]>,
  draft: SystemDraft | undefined
): { picture: NonNullable<ArchitectureModel["system"]>; layerZones: Record<string, string> } | undefined {
  if (!draft) return undefined;
  const ids = new Set(layers.map((l) => l.id));
  const layerZones = Object.fromEntries(Object.entries(draft.placement).filter(([id]) => ids.has(id)));
  return { picture: finalizeSystemPicture(draft, unitFiles, "ai", [...new Set((evidence.designDocs ?? []).map((d) => d.source))]), layerZones };
}

export function* walkArchitecture(layers: readonly ArchitectureLayerNode[]): Generator<ArchitectureLayerNode> {
  for (const layer of layers) {
    yield layer;
    yield* walkArchitecture(layer.children);
  }
}

export function findArchitectureLayer(
  model: ArchitectureModel | undefined,
  layerId: string
): ArchitectureLayerNode | undefined {
  if (!model) return undefined;
  for (const layer of walkArchitecture(model.tooling ? [...model.layers, model.tooling] : model.layers)) {
    if (layer.id === layerId) return layer;
  }
  return undefined;
}

/** Every file in a layer and its descendants. */
export function filesInLayer(layer: ArchitectureLayerNode): string[] {
  if (layer.children.length === 0) return layer.modules;
  return layer.children.flatMap(filesInLayer);
}

/** A copy of the tree down to `levels` levels; deeper children are left out (see `childCount`). */
export function trimArchitectureLayers(
  layers: readonly ArchitectureLayerNode[],
  levels: number
): ArchitectureLayerNode[] {
  return layers.map((layer) => ({
    ...layer,
    children: levels > 1 ? trimArchitectureLayers(layer.children, levels - 1) : []
  }));
}

export function trimArchitecture(model: ArchitectureModel | undefined, levels: number): ArchitectureModel | undefined {
  return model
    ? {
        ...model,
        layers: trimArchitectureLayers(model.layers, levels),
        ...(model.tooling ? { tooling: trimArchitectureLayers([model.tooling], levels)[0] } : {})
      }
    : undefined;
}

export interface ArchitectureLayerDetail {
  /** The layer itself without its children payload; `null` for the root (whole system). */
  layer: Omit<ArchitectureLayerNode, "children"> | null;
  /** Its direct sub-layers, each with their own calls but without grandchildren. */
  children: ArchitectureLayerNode[];
  /** The layer's calls to its siblings. */
  calls: ArchitectureLayerCall[];
  flows: Array<{ id: string; title: string; triggerKind: TriggerKind }>;
  /** Every module in the layer and its descendants, with the leaf that owns it. */
  modules: Array<{ path: string; title: string; nodeIds: string[]; diffStatus: DiffStatus; leafId: string }>;
  overlays: MapLayer[];
}

/** Assembles what `/api/layer/:id` returns for one layer (or the root), or null if it is unknown. */
export function buildArchitectureLayerDetail(
  snapshot: MoleCodeSnapshot,
  layerId: string,
  overlays: MapLayer[]
): ArchitectureLayerDetail | null {
  const model = snapshot.architecture;
  if (!model) return null;
  const isRoot = layerId === ARCHITECTURE_ROOT_ID;
  const t = createTranslator(isLanguageCode(snapshot.language) ? snapshot.language : DEFAULT_LANGUAGE);
  const layer = isRoot ? undefined : findArchitectureLayer(model, layerId);
  if (!isRoot && !layer) return null;

  const scopeLayers = isRoot ? model.layers : layer!.children;
  const scopeRoots = isRoot ? model.layers : [layer!];
  const nodesByFile = new Map<string, Array<{ id: string; diffStatus: DiffStatus }>>();
  for (const n of snapshot.nodes) {
    if (n.kind === "external" || !n.filePath) continue;
    const p = normalizePath(n.filePath);
    const list = nodesByFile.get(p) ?? [];
    list.push({ id: n.id, diffStatus: n.diffStatus });
    nodesByFile.set(p, list);
  }
  const modules: ArchitectureLayerDetail["modules"] = [];
  const flowIds = new Set<string>();
  for (const top of scopeRoots) {
    for (const l of walkArchitecture([top])) {
      l.flows.forEach((f) => flowIds.add(f));
      if (l.children.length > 0) continue;
      for (const p of l.modules) {
        const fileNodes = nodesByFile.get(p) ?? [];
        modules.push({
          path: p,
          title: moduleTitle(p, t),
          nodeIds: fileNodes.map((n) => n.id),
          diffStatus: fileNodes.find((n) => n.diffStatus !== "unchanged")?.diffStatus ?? "unchanged",
          leafId: l.id
        });
      }
    }
  }
  const flows = (snapshot.scenarios ?? [])
    .filter((sc) => flowIds.has(sc.id))
    .map((sc) => ({ id: sc.id, title: sc.title, triggerKind: sc.triggerKind }));

  let layerSummary: ArchitectureLayerDetail["layer"] = null;
  if (layer) {
    const { children: _children, ...rest } = layer;
    layerSummary = rest;
  }
  return {
    layer: layerSummary,
    children: trimArchitectureLayers(scopeLayers, 1),
    calls: layer?.calls ?? [],
    flows,
    modules,
    overlays
  };
}
