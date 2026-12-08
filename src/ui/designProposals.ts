import type { Translator } from "../i18n";
import { ARCHITECTURE_ROOT_ID, type ArchitectureIndex } from "./architecture";
import type {
  ArchitectureLayerCall,
  ArchitectureLayerNode,
  DesignDelta,
  DesignPlan,
  MoleCodeSnapshot
} from "./types";

/** Id of the ghost card an add-layer proposal draws. */
export const GHOST_PREFIX = "plan:";

export function ghostLayerId(planId: string): string {
  return `${GHOST_PREFIX}${planId}`;
}

export function isGhostLayerId(id: string): boolean {
  return id.startsWith(GHOST_PREFIX);
}

export type PlannedCallKind = "add" | "remove";

/** How a proposal marks a card on the map. */
export type CardMark =
  | { kind: "split"; plan: DesignPlan; parts: Array<{ name: string; count: number }> }
  | { kind: "merge"; plan: DesignPlan; name: string }
  | { kind: "rename"; plan: DesignPlan; name: string }
  | { kind: "remove"; plan: DesignPlan }
  | { kind: "moveOut"; plan: DesignPlan; module: string; to: string }
  | { kind: "moveIn"; plan: DesignPlan; module: string };

export interface DesignProjection {
  /** The tree as the map draws it: proposed layers and calls added, the rest untouched. */
  layers: ArchitectureLayerNode[];
  /** `from->to` of proposed calls (added) and calls proposed for removal. */
  plannedCalls: Map<string, { kind: PlannedCallKind; planId: string }>;
  /** Ghost card id -> its plan. */
  ghosts: Map<string, DesignPlan>;
  /** Layer id -> what proposals say about it. */
  marks: Map<string, CardMark[]>;
  /** Merges, by plan: the layers whose cards are outlined together. */
  merges: Array<{ plan: DesignPlan; layerIds: string[]; name: string }>;
}

const baseName = (path: string) => path.split("/").pop() || path;

/** Replaces the children (or top level) of `parentId`, copying only the path down to it. */
function mapChildren(
  layers: ArchitectureLayerNode[],
  parentId: string,
  update: (children: ArchitectureLayerNode[]) => ArchitectureLayerNode[]
): ArchitectureLayerNode[] {
  if (parentId === ARCHITECTURE_ROOT_ID) return update(layers);
  let changed = false;
  const next = layers.map((layer) => {
    if (layer.id === parentId) {
      changed = true;
      return { ...layer, children: update(layer.children) };
    }
    if (layer.children.length === 0) return layer;
    const children = mapChildren(layer.children, parentId, update);
    if (children === layer.children) return layer;
    changed = true;
    return { ...layer, children };
  });
  return changed ? next : layers;
}

function withCall(layer: ArchitectureLayerNode, call: ArchitectureLayerCall): ArchitectureLayerNode {
  return layer.calls.some((c) => c.toLayerId === call.toLayerId) ? layer : { ...layer, calls: [...layer.calls, call] };
}

/**
 * The map's tree with every proposal drawn in: ghost layers and proposed calls join the layout
 * (so they get a real place and route), and the other changes become marks on existing cards.
 */
export function projectDesignPlans(
  layers: ArchitectureLayerNode[],
  plans: readonly DesignPlan[],
  index: ArchitectureIndex
): DesignProjection {
  const projection: DesignProjection = {
    layers,
    plannedCalls: new Map(),
    ghosts: new Map(),
    marks: new Map(),
    merges: []
  };
  const mark = (layerId: string, m: CardMark) => {
    const list = projection.marks.get(layerId) ?? [];
    list.push(m);
    projection.marks.set(layerId, list);
  };
  const nameOf = (id: string) => index.byId.get(id)?.name ?? id;
  const parentOf = (id: string) => index.parentOf.get(id) ?? ARCHITECTURE_ROOT_ID;

  for (const plan of plans) {
    if (plan.stale) continue;
    const delta = plan.delta;
    switch (delta.op) {
      case "add-layer": {
        const parent = delta.parentId === ARCHITECTURE_ROOT_ID ? undefined : index.byId.get(delta.parentId);
        if (delta.parentId !== ARCHITECTURE_ROOT_ID && !parent) break;
        const id = ghostLayerId(plan.id);
        const ghost: ArchitectureLayerNode = {
          id,
          name: delta.name,
          purpose: delta.purpose,
          depth: parent ? parent.depth + 1 : 0,
          ...(parent ? { parentId: parent.id } : {}),
          children: [],
          childCount: 0,
          modules: [],
          moduleCount: 0,
          flows: [],
          calls: delta.calls.map((to) => ({ toLayerId: to, why: "", weight: 1 }))
        };
        const callers = new Set(delta.calledBy);
        projection.layers = mapChildren(projection.layers, delta.parentId, (children) => [
          ...children.map((c) =>
            callers.has(c.id) ? withCall(c, { toLayerId: id, why: "", weight: 1 }) : c
          ),
          ghost
        ]);
        projection.ghosts.set(id, plan);
        for (const to of delta.calls) projection.plannedCalls.set(`${id}->${to}`, { kind: "add", planId: plan.id });
        for (const from of delta.calledBy) projection.plannedCalls.set(`${from}->${id}`, { kind: "add", planId: plan.id });
        break;
      }
      case "add-call": {
        const why = delta.why ?? "";
        projection.layers = mapChildren(projection.layers, parentOf(delta.fromId), (children) =>
          children.map((c) => (c.id === delta.fromId ? withCall(c, { toLayerId: delta.toId, why, weight: 1 }) : c))
        );
        projection.plannedCalls.set(`${delta.fromId}->${delta.toId}`, { kind: "add", planId: plan.id });
        break;
      }
      case "remove-call":
        projection.plannedCalls.set(`${delta.fromId}->${delta.toId}`, { kind: "remove", planId: plan.id });
        break;
      case "split-layer":
        mark(delta.layerId, {
          kind: "split",
          plan,
          parts: delta.parts.map((p) => ({ name: p.name, count: p.members.length }))
        });
        break;
      case "merge-layers":
        projection.merges.push({ plan, layerIds: delta.layerIds, name: delta.name });
        for (const id of delta.layerIds) mark(id, { kind: "merge", plan, name: delta.name });
        break;
      case "rename-layer":
        mark(delta.layerId, { kind: "rename", plan, name: delta.name });
        break;
      case "remove-layer":
        mark(delta.layerId, { kind: "remove", plan });
        break;
      case "move-module": {
        const module = baseName(delta.module);
        mark(delta.toLayerId, { kind: "moveIn", plan, module });
        const owner = ownerAtLevel(index, delta.module, parentOf(delta.toLayerId));
        if (owner && owner !== delta.toLayerId) {
          mark(owner, { kind: "moveOut", plan, module, to: nameOf(delta.toLayerId) });
        }
        break;
      }
    }
  }
  return projection;
}

/** The layer among `parentId`'s children whose (loaded) files include `module`. */
function ownerAtLevel(index: ArchitectureIndex, module: string, parentId: string): string | undefined {
  for (const [id, layer] of index.byId) {
    if ((index.parentOf.get(id) ?? ARCHITECTURE_ROOT_ID) !== parentId) continue;
    if (loadedFiles(layer).includes(module)) return id;
  }
  return undefined;
}

function loadedFiles(layer: ArchitectureLayerNode): string[] {
  return layer.children.length === 0 ? layer.modules : layer.children.flatMap(loadedFiles);
}

/** Every proposal that names a layer, newest last. */
export function plansTouchingLayer(plans: readonly DesignPlan[], layerId: string): DesignPlan[] {
  return plans.filter((plan) => {
    const d = plan.delta;
    switch (d.op) {
      case "add-layer":
        return d.parentId === layerId || d.calls.includes(layerId) || d.calledBy.includes(layerId);
      case "split-layer":
      case "rename-layer":
      case "remove-layer":
        return d.layerId === layerId;
      case "merge-layers":
        return d.layerIds.includes(layerId);
      case "move-module":
        return d.toLayerId === layerId;
      case "add-call":
      case "remove-call":
        return d.fromId === layerId || d.toId === layerId;
    }
  });
}

/** What a split divides: a layer's sub-layers, or a leaf's modules. */
export interface SplitMember {
  id: string;
  label: string;
}

export function splitMembers(layer: ArchitectureLayerNode): SplitMember[] {
  return layer.children.length > 0
    ? layer.children.map((c) => ({ id: c.id, label: c.name }))
    : layer.modules.map((m) => ({ id: m, label: baseName(m) }));
}

/** How strongly each pair of members depends on each other: calls between sub-layers, or imports. */
function memberWeights(layer: ArchitectureLayerNode, snapshot: MoleCodeSnapshot): Map<string, Map<string, number>> {
  const weights = new Map<string, Map<string, number>>();
  const add = (a: string, b: string, w: number) => {
    if (a === b) return;
    for (const [x, y] of [
      [a, b],
      [b, a]
    ] as const) {
      const row = weights.get(x) ?? new Map<string, number>();
      row.set(y, (row.get(y) ?? 0) + w);
      weights.set(x, row);
    }
  };
  if (layer.children.length > 0) {
    const ids = new Set(layer.children.map((c) => c.id));
    for (const c of layer.children) {
      for (const call of c.calls) if (ids.has(call.toLayerId)) add(c.id, call.toLayerId, Math.max(1, call.weight));
    }
    return weights;
  }
  const modules = new Set(layer.modules);
  const fileOf = new Map<string, string>();
  for (const n of snapshot.nodes) {
    const file = n.filePath?.replace(/\\/g, "/");
    if (file && modules.has(file)) fileOf.set(n.id, file);
  }
  for (const e of snapshot.edges) {
    const a = fileOf.get(e.source);
    const b = fileOf.get(e.target);
    if (a && b) add(a, b, 1);
  }
  return weights;
}

const WORD = /[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+/g;
const STOP_WORDS = new Set(["index", "src", "lib", "ts", "tsx", "js", "cs", "py", "the", "and", "of", "service", "impl"]);

/** The word that best names a group (most common in its members, and not in the other group). */
function nameWord(labels: string[], other: string[]): string | undefined {
  const words = (list: string[]) =>
    list.flatMap((l) => (l.replace(/\.[^.]+$/, "").match(WORD) ?? []).map((w) => w.toLowerCase()));
  const otherWords = new Set(words(other));
  const counts = new Map<string, number>();
  for (const w of words(labels)) {
    if (w.length < 3 || STOP_WORDS.has(w) || otherWords.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  return best ? best.charAt(0).toUpperCase() + best.slice(1) : undefined;
}

/**
 * A two-way split suggested from the evidence: members that call or import each other stay
 * together, the two loosest-coupled members seed the halves, and neither half is left empty.
 */
export function suggestSplit(
  layer: ArchitectureLayerNode,
  snapshot: MoleCodeSnapshot,
  t: Translator
): Array<{ name: string; members: string[] }> | null {
  const members = splitMembers(layer);
  if (members.length < 2) return null;
  const weights = memberWeights(layer, snapshot);
  const w = (a: string, b: string) => weights.get(a)?.get(b) ?? 0;
  const degree = (a: string) => [...(weights.get(a)?.values() ?? [])].reduce((s, x) => s + x, 0);
  const ids = members.map((m) => m.id);
  const byDegree = [...ids].sort((a, b) => degree(b) - degree(a) || ids.indexOf(a) - ids.indexOf(b));
  const seedA = byDegree[0]!;
  const seedB = [...ids]
    .filter((id) => id !== seedA)
    .sort((a, b) => w(seedA, a) - w(seedA, b) || degree(b) - degree(a) || ids.indexOf(b) - ids.indexOf(a))[0]!;
  const halves: [string[], string[]] = [[seedA], [seedB]];
  // Neither half takes more than about three fifths, so a split reads as two real layers.
  const cap = Math.max(1, Math.ceil(ids.length * 0.6));
  for (const id of byDegree) {
    if (id === seedA || id === seedB) continue;
    const pull = (half: string[]) => half.reduce((s, m) => s + w(id, m), 0);
    let side = pull(halves[0]) > pull(halves[1]) ? 0 : pull(halves[1]) > pull(halves[0]) ? 1 : halves[0].length <= halves[1].length ? 0 : 1;
    if (halves[side].length >= cap) side = 1 - side;
    halves[side].push(id);
  }
  const order = (list: string[]) => list.sort((a, b) => ids.indexOf(a) - ids.indexOf(b));
  const labelOf = new Map(members.map((m) => [m.id, m.label]));
  const labels = halves.map((h) => order(h).map((id) => labelOf.get(id) ?? id));
  return halves.map((half, i) => {
    const word = nameWord(labels[i]!, labels[1 - i]!);
    const fallback = t("design.dialog.partName", { name: layer.name, n: i + 1 });
    return { name: (word ?? fallback).slice(0, 60), members: half };
  });
}

/** A plain one-liner for a delta, written on the client (the demo has no server to write it). */
export function summarizeDeltaLocally(delta: DesignDelta, index: ArchitectureIndex, t: Translator): string {
  const name = (id: string) =>
    id === ARCHITECTURE_ROOT_ID ? t("design.summary.topLevel") : (index.byId.get(id)?.name ?? id);
  switch (delta.op) {
    case "add-layer":
      return t("design.summary.addLayer", { name: delta.name, parent: name(delta.parentId) });
    case "split-layer":
      return t("design.summary.splitLayer", { name: name(delta.layerId), parts: t.formatList(delta.parts.map((p) => p.name)) });
    case "merge-layers":
      return t("design.summary.mergeLayers", { layers: t.formatList(delta.layerIds.map(name)), name: delta.name });
    case "rename-layer":
      return t("design.summary.renameLayer", { from: name(delta.layerId), to: delta.name });
    case "move-module":
      return t("design.summary.moveModule", { module: baseName(delta.module), to: name(delta.toLayerId) });
    case "remove-layer":
      return t("design.summary.removeLayer", { name: name(delta.layerId) });
    case "add-call":
      return t("design.summary.addCall", { from: name(delta.fromId), to: name(delta.toId) });
    case "remove-call":
      return t("design.summary.removeCall", { from: name(delta.fromId), to: name(delta.toId) });
  }
}

/** The layers a proposal acts on directly (not the ones a new layer merely calls). */
function namedLayers(delta: DesignDelta): string[] {
  switch (delta.op) {
    case "add-layer":
      return [];
    case "split-layer":
    case "rename-layer":
    case "remove-layer":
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

/**
 * How many proposals a card stands for: the ones that act on it, touch its modules, or are drawn
 * somewhere inside it. The map counts these itself, so a proposal never re-sends the snapshot.
 */
export function countPlansOnLayer(
  plans: readonly DesignPlan[],
  layer: ArchitectureLayerNode,
  index: ArchitectureIndex
): number {
  if (plans.length === 0) return 0;
  const files = new Set(loadedFiles(layer));
  const containsScope = (scopeId: string | undefined) => {
    for (let cur = scopeId; cur && cur !== ARCHITECTURE_ROOT_ID; cur = index.parentOf.get(cur) ?? undefined) {
      if (cur === layer.id) return true;
    }
    return false;
  };
  return plans.filter(
    (plan) =>
      !plan.stale &&
      (namedLayers(plan.delta).includes(layer.id) ||
        containsScope(plan.scopeId) ||
        plan.affectedFiles.some((f) => files.has(f)))
  ).length;
}