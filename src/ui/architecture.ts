import type {
  ArchitectureLayerDetail,
  ArchitectureLayerNode,
  ArchitectureModel
} from "./types";

/** Id the server uses for the whole system (the parent of the top-level layers). */
export const ARCHITECTURE_ROOT_ID = "root";

/** A call between two layers, selected on the map, is an `edge` selection with this id prefix. */
export const ARCH_CALL_PREFIX = "arch-call:";

export function archCallSelectionId(fromId: string, toId: string): string {
  return `${ARCH_CALL_PREFIX}${fromId}->${toId}`;
}

/** The two layers of a selected call, or null when the id is not one. */
export function parseArchCallSelection(id: string): { fromId: string; toId: string } | null {
  if (!id.startsWith(ARCH_CALL_PREFIX)) return null;
  const [fromId, toId] = id.slice(ARCH_CALL_PREFIX.length).split("->");
  return fromId && toId ? { fromId, toId } : null;
}

export interface ArchitectureIndex {
  byId: Map<string, ArchitectureLayerNode>;
  parentOf: Map<string, string | null>;
}

export function hasArchitecture(model: ArchitectureModel | undefined): model is ArchitectureModel {
  return Boolean(model && model.layers.length > 0);
}

export function isLeafLayer(layer: ArchitectureLayerNode): boolean {
  return layer.childCount === 0;
}

/** True when the layer's sub-layers still have to be fetched from `/api/layer/:id`. */
export function needsChildren(layer: ArchitectureLayerNode): boolean {
  return layer.childCount > 0 && layer.children.length === 0;
}

/**
 * The snapshot's (trimmed) tree with every lazily loaded level filled in. Untouched branches keep
 * their identity so memoized consumers only recompute what changed.
 */
export function mergeLayerDetails(
  model: ArchitectureModel,
  details: Readonly<Record<string, ArchitectureLayerDetail>>
): ArchitectureModel {
  const fill = (layer: ArchitectureLayerNode): ArchitectureLayerNode => {
    const loaded = needsChildren(layer) ? details[layer.id]?.children : undefined;
    const source = loaded ?? layer.children;
    const children = source.map(fill);
    const changed = loaded !== undefined || children.some((c, i) => c !== source[i]);
    return changed ? { ...layer, children } : layer;
  };
  const layers = model.layers.map(fill);
  return layers.some((l, i) => l !== model.layers[i]) ? { ...model, layers } : model;
}

export function indexArchitecture(layers: readonly ArchitectureLayerNode[]): ArchitectureIndex {
  const byId = new Map<string, ArchitectureLayerNode>();
  const parentOf = new Map<string, string | null>();
  const walk = (list: readonly ArchitectureLayerNode[], parent: string | null) => {
    for (const layer of list) {
      byId.set(layer.id, layer);
      parentOf.set(layer.id, parent);
      walk(layer.children, layer.id);
    }
  };
  walk(layers, null);
  return { byId, parentOf };
}

/** Ids from the top level down to `layerId` (inclusive); empty when the layer is unknown. */
export function layerPathIds(index: ArchitectureIndex, layerId: string | null): string[] {
  if (!layerId || !index.byId.has(layerId)) return [];
  const path: string[] = [];
  let cur: string | null | undefined = layerId;
  while (cur) {
    path.unshift(cur);
    cur = index.parentOf.get(cur);
  }
  return path;
}

/** The layers that sit next to `layerId` (including itself), or the top level for the root. */
export function siblingLayers(
  model: ArchitectureModel,
  index: ArchitectureIndex,
  layerId: string | null
): ArchitectureLayerNode[] {
  if (!layerId) return model.layers;
  const parent = index.parentOf.get(layerId);
  if (!parent) return model.layers;
  return index.byId.get(parent)?.children ?? [];
}

/** The direct sub-layers shown when `layerId` is the place you are (the top level for the root). */
export function childLayers(
  model: ArchitectureModel,
  index: ArchitectureIndex,
  layerId: string | null
): ArchitectureLayerNode[] {
  if (!layerId) return model.layers;
  return index.byId.get(layerId)?.children ?? [];
}

/** Calls into `layerId` from its siblings. */
export function incomingCalls(
  siblings: readonly ArchitectureLayerNode[],
  layerId: string
): Array<{ from: ArchitectureLayerNode; why: string; weight: number }> {
  const out: Array<{ from: ArchitectureLayerNode; why: string; weight: number }> = [];
  for (const s of siblings) {
    for (const call of s.calls) {
      if (call.toLayerId === layerId && s.id !== layerId) {
        out.push({ from: s, why: call.why, weight: call.weight });
      }
    }
  }
  return out;
}

export function fileBaseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}
