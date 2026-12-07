import crypto from "node:crypto";
import path from "node:path";
import type {
  ArchEdgeKind,
  ArchitectureLayerCall,
  ArchitectureLayerNode,
  ArchitectureModel,
  DiffStatus,
  FlowLensSnapshot,
  MapLayer,
  TriggerKind
} from "./types.js";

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
}

export interface ArchitectureFlowEvidence {
  id: string;
  title: string;
  story: string;
  modules: string[];
}

/** Deterministic evidence the architecture is built from: modules, their dependencies, journeys. */
export interface ArchitectureEvidence {
  repoName: string;
  projectPurpose?: string;
  modules: ArchitectureModuleEvidence[];
  /** Directed module dependencies: path -> paths it imports or calls. */
  dependencies: Map<string, Set<string>>;
  flows: ArchitectureFlowEvidence[];
  subsystems: Array<{ id: string; name: string; rootPath: string }>;
  /** Identity of the module set; the AI tree is cached against it. */
  signature: string;
}

/** A layer as drafted by the deterministic builder or the AI, before graph facts are attached. */
export interface ArchitectureDraftLayer {
  id: string;
  name: string;
  purpose: string;
  children?: ArchitectureDraftLayer[];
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

function moduleTitle(filePath: string): string {
  const stem = path.posix.basename(filePath).replace(/\.[^.]+$/, "");
  if (/^(index|main|mod|__init__|program)$/i.test(stem)) {
    const dir = path.posix.basename(path.posix.dirname(filePath));
    return SOURCE_ROOT_DIRS.has(dir.toLowerCase())
      ? `Package ${stem.toLowerCase()}`
      : `${humanizeName(dir)} ${stem.toLowerCase()}`;
  }
  return humanizeName(stem);
}

function firstSentence(text: string, maxChars = 200): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentence = clean.match(/^(.{12,}?[.!?])(?:\s|$)/)?.[1] ?? clean;
  return sentence.length > maxChars ? `${sentence.slice(0, maxChars - 1).trimEnd()}…` : sentence;
}

export function computeArchitectureSignature(repoName: string, modulePaths: readonly string[]): string {
  const hash = crypto.createHash("sha256");
  hash.update("architecture-v1:");
  hash.update(repoName);
  for (const p of [...modulePaths].sort()) hash.update(`|${p}`);
  return hash.digest("hex").slice(0, 24);
}

/** Collects modules (one per source file), their dependency graph and journeys from a snapshot. */
export function collectArchitectureEvidence(snapshot: FlowLensSnapshot): ArchitectureEvidence {
  const fileOfNode = new Map<string, string>();
  const byPath = new Map<string, ArchitectureModuleEvidence>();
  for (const node of snapshot.nodes) {
    if (node.kind === "external" || !node.filePath) continue;
    const filePath = normalizePath(node.filePath);
    fileOfNode.set(node.id, filePath);
    let mod = byPath.get(filePath);
    if (!mod) {
      mod = { path: filePath, nodeIds: [], title: moduleTitle(filePath), symbols: [], diffStatus: node.diffStatus };
      byPath.set(filePath, mod);
    }
    mod.nodeIds.push(node.id);
    if (node.kind !== "module" && !mod.symbols.includes(node.name)) mod.symbols.push(node.name);
    if (!mod.doc && node.summarySource === "doc" && node.summary) mod.doc = firstSentence(node.summary, 240);
    if (!mod.triggerKind && node.triggerKind) mod.triggerKind = node.triggerKind;
    if (mod.diffStatus === "unchanged" && node.diffStatus !== "unchanged") mod.diffStatus = node.diffStatus;
  }

  const dependencies = new Map<string, Set<string>>();
  for (const edge of snapshot.edges) {
    if (!DEPENDENCY_EDGE_KINDS.has(edge.kind) || edge.diffStatus === "removed") continue;
    const from = fileOfNode.get(edge.source);
    const to = fileOfNode.get(edge.target);
    if (!from || !to || from === to) continue;
    const set = dependencies.get(from) ?? new Set<string>();
    set.add(to);
    dependencies.set(from, set);
  }

  const flows: ArchitectureFlowEvidence[] = (snapshot.scenarios ?? []).map((sc) => {
    const files = new Set<string>();
    for (const st of sc.steps) {
      for (const nodeId of [st.nodeId, ...st.collaboratorNodeIds]) {
        const f = fileOfNode.get(nodeId);
        if (f) files.add(f);
      }
    }
    return { id: sc.id, title: sc.title, story: sc.story, modules: Array.from(files) };
  });

  const modules = Array.from(byPath.values()).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return {
    repoName: snapshot.target.repoName,
    projectPurpose: snapshot.mainFlow.narrative || undefined,
    modules,
    dependencies,
    flows,
    subsystems: (snapshot.subsystems ?? []).map((s) => ({ id: s.id, name: s.name, rootPath: s.rootPath })),
    signature: computeArchitectureSignature(
      snapshot.target.repoName,
      modules.map((m) => m.path)
    )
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

function joinNames(names: string[], maxNamed = 2): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length <= maxNamed) return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const rest = names.length - maxNamed;
  return `${names.slice(0, maxNamed).join(", ")} and ${rest} more`;
}

/** A plain fallback reason for a call: which parts of the callee it relies on. */
function describeCall(evidence: ArchitectureEvidence, usedTargets: Map<string, number>): string {
  const titleByPath = new Map(evidence.modules.map((m) => [m.path, m.title]));
  const names = Array.from(usedTargets.entries())
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([p]) => inSentence(titleByPath.get(p) ?? p));
  return `Uses its ${joinNames(names)}.`;
}

/**
 * Turns a drafted tree into the model: resolves units to files, derives every "calls" edge between
 * siblings from the real dependency graph (keeping a drafted reason when one is backed), and
 * attaches the journeys that run through each layer.
 */
export function finalizeArchitecture(
  draft: ArchitectureDraftLayer[],
  evidence: ArchitectureEvidence,
  unitFiles: ReadonlyMap<string, readonly string[]>,
  source: ArchitectureModel["source"]
): ArchitectureModel {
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

  const build = (
    siblings: ArchitectureDraftLayer[],
    depth: number,
    parentId: string | undefined
  ): ArchitectureLayerNode[] => {
    const siblingFiles = siblings.map((s) => new Set(filesOf.get(s) ?? []));
    return siblings.map((layer, i) => {
      const files = filesOf.get(layer) ?? [];
      const fileSet = siblingFiles[i]!;
      const draftedWhy = new Map((layer.calls ?? []).map((c) => [c.toLayerId, c.why]));
      const calls: ArchitectureLayerCall[] = [];
      siblings.forEach((other, j) => {
        if (j === i) return;
        const used = countDependencies(evidence.dependencies, fileSet, siblingFiles[j]!);
        if (used.size === 0) return;
        let weight = 0;
        for (const n of used.values()) weight += n;
        calls.push({
          toLayerId: other.id,
          why: draftedWhy.get(other.id) || describeCall(evidence, used),
          weight
        });
      });
      const children = layer.children && layer.children.length > 0 ? build(layer.children, depth + 1, layer.id) : [];
      return {
        id: layer.id,
        name: layer.name,
        purpose: layer.purpose,
        depth,
        ...(parentId ? { parentId } : {}),
        children,
        childCount: children.length,
        modules: children.length > 0 ? [] : [...files].sort(),
        moduleCount: files.length,
        flows: evidence.flows.filter((f) => f.modules.some((m) => fileSet.has(m))).map((f) => f.id),
        calls
      };
    });
  };

  return { source, signature: evidence.signature, layers: build(draft, 0, undefined) };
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
  for (const layer of walkArchitecture(model.layers)) {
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
  return model ? { ...model, layers: trimArchitectureLayers(model.layers, levels) } : undefined;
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
  snapshot: FlowLensSnapshot,
  layerId: string,
  overlays: MapLayer[]
): ArchitectureLayerDetail | null {
  const model = snapshot.architecture;
  if (!model) return null;
  const isRoot = layerId === ARCHITECTURE_ROOT_ID;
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
          title: moduleTitle(p),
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
