import { ARCHITECTURE_ROOT_ID, type ArchitectureIndex } from "./architecture";
import type {
  ArchitectureLayerCall,
  ArchitectureLayerNode,
  DesignDraft,
  DesignDraftEdit
} from "./types";

import { ghostLayerId as ghostId, isGhostLayerId } from "../core/draft-ids";

export { isGhostLayerId };

export type DraftCallKind = "add" | "remove";

/** What an edit says about an existing card, drawn as one small tag on it. */
export type CardMark =
  | { kind: "rename"; edit: DesignDraftEdit; from: string; to: string }
  | { kind: "remove"; edit: DesignDraftEdit }
  | { kind: "split"; edit: DesignDraftEdit; parts: number }
  | { kind: "merge"; edit: DesignDraftEdit; name: string }
  | { kind: "behaviour"; edit: DesignDraftEdit; what: string }
  | { kind: "moveIn"; edit: DesignDraftEdit; module: string }
  | { kind: "moveOut"; edit: DesignDraftEdit; module: string; to: string };

/** A card the draft adds: a new layer, one result of a split, or the result of a merge. */
export interface GhostCard {
  edit: DesignDraftEdit;
  role: "new" | "part" | "merged";
  /** How many members a split part or a merge takes over. */
  members?: number;
}

export interface DraftProjection {
  /** The tree as the map draws it: the draft's new cards and calls added, the rest untouched. */
  layers: ArchitectureLayerNode[];
  /** `from->to` of calls the draft adds or takes away. */
  calls: Map<string, { kind: DraftCallKind; edit: DesignDraftEdit }>;
  ghosts: Map<string, GhostCard>;
  /** Layer id -> what the draft says about it. */
  marks: Map<string, CardMark[]>;
  /** Cards the draft replaces or removes: drawn faded. */
  faded: Set<string>;
  /** Changes to what the whole level does (no card of their own). */
  levelNotes: Array<{ edit: DesignDraftEdit; what: string }>;
  /** Every edit drawn, by id, in the order the draft lists them. */
  edits: DesignDraftEdit[];
}

const EMPTY: DraftProjection = {
  layers: [],
  calls: new Map(),
  ghosts: new Map(),
  marks: new Map(),
  faded: new Set(),
  levelNotes: [],
  edits: []
};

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

function ghostNode(
  id: string,
  name: string,
  purpose: string,
  parent: ArchitectureLayerNode | undefined,
  calls: ArchitectureLayerCall[] = []
): ArchitectureLayerNode {
  return {
    id,
    name,
    purpose,
    depth: parent ? parent.depth + 1 : 0,
    ...(parent ? { parentId: parent.id } : {}),
    children: [],
    childCount: 0,
    modules: [],
    moduleCount: 0,
    flows: [],
    calls
  };
}

/** Inserts `added` right after the card `afterId` (or at the end), so results sit beside the original. */
function insertAfter(children: ArchitectureLayerNode[], afterId: string | undefined, added: ArchitectureLayerNode[]): ArchitectureLayerNode[] {
  const at = afterId ? children.findIndex((c) => c.id === afterId) : -1;
  return at < 0 ? [...children, ...added] : [...children.slice(0, at + 1), ...added, ...children.slice(at + 1)];
}

/**
 * The map's tree with the draft drawn in, on the level it belongs to: new layers, the results of
 * splits and merges and new calls join the layout (so they get a real place and route), the cards
 * they replace fade, and the other edits become one tag each on the card they change.
 */
export function projectDraft(
  layers: ArchitectureLayerNode[],
  draft: DesignDraft | null | undefined,
  index: ArchitectureIndex
): DraftProjection {
  if (!draft || draft.stale || draft.edits.length === 0) return { ...EMPTY, layers };
  const levelId = draft.levelId;
  const level = levelId === ARCHITECTURE_ROOT_ID ? undefined : index.byId.get(levelId);
  if (levelId !== ARCHITECTURE_ROOT_ID && !level) return { ...EMPTY, layers };
  const projection: DraftProjection = {
    layers,
    calls: new Map(),
    ghosts: new Map(),
    marks: new Map(),
    faded: new Set(),
    levelNotes: [],
    edits: draft.edits
  };
  const mark = (layerId: string, m: CardMark) => {
    const list = projection.marks.get(layerId) ?? [];
    list.push(m);
    projection.marks.set(layerId, list);
  };
  const nameOf = (id: string) => index.byId.get(id)?.name ?? id;
  const addToLevel = (afterId: string | undefined, nodes: ArchitectureLayerNode[]) => {
    projection.layers = mapChildren(projection.layers, levelId, (children) => insertAfter(children, afterId, nodes));
  };

  for (const edit of draft.edits) {
    const delta = edit.delta;
    switch (delta.op) {
      case "add-layer": {
        const id = ghostId(edit.id);
        addToLevel(undefined, [
          ghostNode(id, delta.name, delta.purpose, level, delta.calls.map((to) => ({ toLayerId: to, why: "", weight: 1 })))
        ]);
        const callers = new Set(delta.calledBy);
        projection.layers = mapChildren(projection.layers, levelId, (children) =>
          children.map((c) => (callers.has(c.id) ? withCall(c, { toLayerId: id, why: "", weight: 1 }) : c))
        );
        projection.ghosts.set(id, { edit, role: "new" });
        for (const to of delta.calls) projection.calls.set(`${id}->${to}`, { kind: "add", edit });
        for (const from of delta.calledBy) projection.calls.set(`${from}->${id}`, { kind: "add", edit });
        break;
      }
      case "split-layer": {
        const parts = delta.parts.map((p, i) => {
          projection.ghosts.set(ghostId(edit.id, i), { edit, role: "part", members: p.members.length });
          return ghostNode(ghostId(edit.id, i), p.name, p.purpose ?? "", level);
        });
        addToLevel(delta.layerId, parts);
        projection.faded.add(delta.layerId);
        mark(delta.layerId, { kind: "split", edit, parts: parts.length });
        break;
      }
      case "merge-layers": {
        const id = ghostId(edit.id);
        const members = delta.layerIds.reduce((n, l) => n + Math.max(1, index.byId.get(l)?.childCount || index.byId.get(l)?.moduleCount || 1), 0);
        addToLevel(delta.layerIds[delta.layerIds.length - 1], [ghostNode(id, delta.name, delta.purpose ?? "", level)]);
        projection.ghosts.set(id, { edit, role: "merged", members });
        for (const l of delta.layerIds) {
          projection.faded.add(l);
          mark(l, { kind: "merge", edit, name: delta.name });
        }
        break;
      }
      case "add-call": {
        const why = delta.why ?? "";
        projection.layers = mapChildren(projection.layers, levelId, (children) =>
          children.map((c) => (c.id === delta.fromId ? withCall(c, { toLayerId: delta.toId, why, weight: 1 }) : c))
        );
        projection.calls.set(`${delta.fromId}->${delta.toId}`, { kind: "add", edit });
        break;
      }
      case "remove-call":
        projection.calls.set(`${delta.fromId}->${delta.toId}`, { kind: "remove", edit });
        break;
      case "rename-layer":
        mark(delta.layerId, { kind: "rename", edit, from: nameOf(delta.layerId), to: delta.name });
        break;
      case "remove-layer":
        projection.faded.add(delta.layerId);
        mark(delta.layerId, { kind: "remove", edit });
        break;
      case "change-behaviour":
        if (delta.layerId === levelId) projection.levelNotes.push({ edit, what: delta.what });
        else mark(delta.layerId, { kind: "behaviour", edit, what: delta.what });
        break;
      case "move-module": {
        const module = baseName(delta.module);
        mark(delta.toLayerId, { kind: "moveIn", edit, module });
        const owner = ownerAtLevel(index, delta.module, levelId);
        if (owner && owner !== delta.toLayerId) {
          mark(owner, { kind: "moveOut", edit, module, to: nameOf(delta.toLayerId) });
        }
        break;
      }
    }
  }
  return projection;
}

/** The layer among `levelId`'s children whose (loaded) files include `module`. */
function ownerAtLevel(index: ArchitectureIndex, module: string, levelId: string): string | undefined {
  for (const [id, layer] of index.byId) {
    if ((index.parentOf.get(id) ?? ARCHITECTURE_ROOT_ID) !== levelId) continue;
    if (loadedFiles(layer).includes(module)) return id;
  }
  return undefined;
}

function loadedFiles(layer: ArchitectureLayerNode): string[] {
  return layer.children.length === 0 ? layer.modules : layer.children.flatMap(loadedFiles);
}

/**
 * How many of the parts elsewhere the draft also needs sit in each layer: the part itself and every
 * layer that contains it, so a card or a level on the way shows how many are inside. Unknown ids
 * (a part the map no longer has) count nowhere.
 */
export function alsoAffectedCounts(index: ArchitectureIndex, layerIds: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of layerIds) {
    if (!index.byId.has(id)) continue;
    for (let at: string | null | undefined = id; at; at = index.parentOf.get(at)) counts.set(at, (counts.get(at) ?? 0) + 1);
  }
  return counts;
}
