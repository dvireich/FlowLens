import { boxOf, paddingClearOf } from "./sheetPlacement";
import type { LayerNodeAnnotationItem, MapLayer } from "./types";
import type { RectBox, WorldMapLayoutResult } from "./worldLayoutEngine";

export type SheetDepth = 0 | 1 | 2 | 3;

/** Kinds drawn as floating glass sheets, in stacking order (first sits lowest). */
export const SHEET_KINDS = ["change", "planned", "improvements", "coverage", "draft"] as const;
export type SheetKind = (typeof SHEET_KINDS)[number];

export type SheetTint = "cyan" | "amber" | "violet" | "rose";

export const SHEET_TINT: Record<SheetKind, SheetTint> = {
  change: "cyan",
  planned: "amber",
  improvements: "violet",
  coverage: "rose",
  draft: "amber"
};

export const SYSTEM_SCOPE = "system";

/** A layer as served by `/api/layers`: the UI type plus its key and extent. */
export type ScopedMapLayer = MapLayer & {
  key?: string;
  extent?: {
    anchorIds: string[];
    file?: { path: string; startLine: number; endLine: number };
  };
};

export interface LayerVisibility {
  visibleById: Record<string, boolean>;
  peekingBase: boolean;
}

export interface AnchorBox {
  bounds: RectBox;
  title: string;
}

export interface SheetAnchor {
  id: string;
  title: string;
  bounds: RectBox;
  items: LayerNodeAnnotationItem[];
}

export interface LayerSheetModel {
  key: string;
  kind: SheetKind;
  tint: SheetTint;
  level: SheetDepth;
  scopeId: string;
  title: string;
  /** Union of the anchors' boxes (or the coverage region), before padding. */
  extent: RectBox;
  /** How far the sheet floats above the map (px, rendered as an upward offset). */
  lift: number;
  bounds: RectBox;
  anchors: SheetAnchor[];
  /**
   * Every annotated card stays drawn on the base map (the architecture map), so the sheet only
   * outlines it and every note goes in a callout beside it; nothing is written over the card.
   */
  cardsOnBase?: boolean;
}

const SHEET_PADDING: Record<SheetDepth, number> = { 0: 22, 1: 16, 2: 12, 3: 12 };
/** Height of the lowest sheet above the map, and the extra height of each sheet stacked on it. */
const BASE_LIFT_PX = 4;
const STACK_STEP_PX = 8;

export function liftOf(stackIndex: number): number {
  return BASE_LIFT_PX + stackIndex * STACK_STEP_PX;
}

export function isSheetKind(kind: string): kind is SheetKind {
  return (SHEET_KINDS as readonly string[]).includes(kind);
}

/** The scope a level's overlays are keyed by: the system at L0, the open flow at L1, the open step below. */
export function scopeForDepth(
  depth: SheetDepth,
  activeFlowId: string | null,
  activeStepId: string | null
): string | null {
  if (depth === 0) return SYSTEM_SCOPE;
  if (depth === 1) return activeFlowId;
  return activeStepId;
}

export function isLayerVisible(layer: MapLayer, state: LayerVisibility): boolean {
  if (state.peekingBase && layer.kind === "change") return false;
  return state.visibleById[layer.kind] ?? state.visibleById[layer.id] ?? layer.defaultVisible;
}

export function layerKeyOf(layer: ScopedMapLayer): string {
  return layer.key ?? `${layer.kind}:L${layer.depthLevel ?? 0}:${layer.scopeId ?? SYSTEM_SCOPE}`;
}

/** The sheet-kind layers that belong to exactly this (level, scope), one per kind. */
export function layersForScope(
  layers: ScopedMapLayer[],
  depth: SheetDepth,
  scopeId: string
): ScopedMapLayer[] {
  const byKind = new Map<SheetKind, ScopedMapLayer>();
  for (const layer of layers) {
    if (!isSheetKind(layer.kind)) continue;
    if ((layer.depthLevel ?? 0) !== depth) continue;
    if ((layer.scopeId ?? SYSTEM_SCOPE) !== scopeId) continue;
    if (!byKind.has(layer.kind)) byKind.set(layer.kind, layer);
  }
  return SHEET_KINDS.flatMap((kind) => {
    const layer = byKind.get(kind);
    return layer ? [layer] : [];
  });
}

/**
 * World-space boxes of every card on the map that a layer can anchor to: flows and steps.
 * Rendered heights, when known, replace the layout's estimates so sheets hug the real cards.
 */
export function indexAnchorBoxes(
  layout: WorldMapLayoutResult,
  measuredHeights: Record<string, number> = {}
): Map<string, AnchorBox> {
  const index = new Map<string, AnchorBox>();
  const place = (id: string, bounds: RectBox, title: string) => {
    const measured = measuredHeights[id];
    index.set(id, {
      bounds: measured && measured > 0 ? { ...bounds, height: measured } : bounds,
      title
    });
  };
  for (const region of layout.regions) {
    place(region.scenario.id, region.bounds, region.scenario.title);
    for (const item of region.steps) {
      place(item.step.id, item.bounds, item.step.title);
    }
  }
  return index;
}

function unionOf(boxes: RectBox[]): RectBox | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function hasArea(box: RectBox | undefined | null): box is RectBox {
  return Boolean(box && box.width > 0 && box.height > 0);
}

/**
 * Places one layer as a sheet over its extent. Anchors that are cards on the map (flows, steps)
 * are placed on those cards. Anchors below card granularity (L2 rules, L3 methods) fold onto
 * the scope's own card. Returns null when nothing of the layer is on the map.
 */
export function buildLayerSheet(
  layer: ScopedMapLayer,
  depth: SheetDepth,
  scopeId: string,
  anchorBoxes: Map<string, AnchorBox>,
  coverageBounds?: RectBox
): LayerSheetModel | null {
  if (!isSheetKind(layer.kind)) return null;
  const annotations = layer.nodeAnnotations ?? {};
  const anchorIds = new Set<string>([
    ...(layer.extent?.anchorIds ?? []),
    ...Object.keys(annotations)
  ]);

  const anchors: SheetAnchor[] = [];
  const folded: LayerNodeAnnotationItem[] = [];
  for (const id of anchorIds) {
    const box = anchorBoxes.get(id);
    const items = annotations[id] ?? [];
    if (box && hasArea(box.bounds)) {
      if (items.length > 0) anchors.push({ id, title: box.title, bounds: box.bounds, items });
    } else if (depth >= 2) {
      folded.push(...items);
    }
  }

  const scopeBox = depth >= 1 ? anchorBoxes.get(scopeId) : undefined;
  if (folded.length > 0 && scopeBox && hasArea(scopeBox.bounds)) {
    anchors.push({ id: scopeId, title: scopeBox.title, bounds: scopeBox.bounds, items: folded });
  }

  let extent = unionOf(anchors.map((a) => a.bounds));
  if (!extent && layer.kind === "coverage" && depth === 0 && hasArea(coverageBounds)) {
    extent = coverageBounds;
  }
  if (!extent) return null;

  const pad = SHEET_PADDING[depth];
  return {
    key: layerKeyOf(layer),
    kind: layer.kind,
    tint: SHEET_TINT[layer.kind],
    level: depth,
    scopeId,
    title: layer.title,
    extent,
    lift: liftOf(0),
    bounds: {
      x: extent.x - pad,
      y: extent.y - pad,
      width: extent.width + pad * 2,
      height: extent.height + pad * 2
    },
    anchors
  };
}

/** A card or banner on the map that sheets must not spill onto. */
export interface MapObstacle {
  id: string;
  bounds: RectBox;
}

/**
 * Raises the sheet to its stack height and pads it around its anchors, but never so far that
 * it covers the system banner or a card it does not annotate.
 */
export function settleSheet(
  sheet: LayerSheetModel,
  stackIndex: number,
  obstacles: MapObstacle[]
): LayerSheetModel {
  const lift = liftOf(stackIndex);
  const anchorIds = new Set(sheet.anchors.map((a) => a.id));
  const { extent } = sheet;
  const pads = paddingClearOf(
    boxOf(extent),
    SHEET_PADDING[sheet.level],
    lift,
    obstacles.filter((o) => !anchorIds.has(o.id)).map((o) => boxOf(o.bounds))
  );
  return {
    ...sheet,
    lift,
    bounds: {
      x: extent.x - pads.left,
      y: extent.y - pads.top,
      width: extent.width + pads.left + pads.right,
      height: extent.height + pads.top + pads.bottom
    }
  };
}

/** Every visible sheet for the current level and scope, lowest first. */
export function buildVisibleSheets(params: {
  layers: ScopedMapLayer[];
  depth: SheetDepth;
  scopeId: string;
  visibility: LayerVisibility;
  layout: WorldMapLayoutResult;
  measuredHeights?: Record<string, number>;
  obstacles?: MapObstacle[];
}): LayerSheetModel[] {
  const anchorBoxes = indexAnchorBoxes(params.layout, params.measuredHeights);
  return layersForScope(params.layers, params.depth, params.scopeId)
    .filter((layer) => isLayerVisible(layer, params.visibility))
    .map((layer) =>
      buildLayerSheet(
        layer,
        params.depth,
        params.scopeId,
        anchorBoxes,
        params.layout.coverageBounds
      )
    )
    .filter((sheet): sheet is LayerSheetModel => sheet !== null)
    .map((sheet, idx) => settleSheet(sheet, idx, params.obstacles ?? []));
}

/**
 * Every visible glass sheet of one architecture layer (or `root`): its overlays keyed
 * `kind:layer:<id>` annotate the layer's sub-layer cards, or a leaf's module rows. One sheet per
 * kind, lowest first, each settled clear of cards it does not annotate.
 */
export function buildArchitectureSheets(params: {
  overlays: ScopedMapLayer[];
  scopeId: string;
  depth: SheetDepth;
  visibility: LayerVisibility;
  anchorBoxes: Map<string, AnchorBox>;
  obstacles: MapObstacle[];
}): LayerSheetModel[] {
  const byKind = new Map<SheetKind, ScopedMapLayer>();
  for (const layer of params.overlays) {
    if (!isSheetKind(layer.kind) || byKind.has(layer.kind)) continue;
    if (layer.architectureLayerId && layer.architectureLayerId !== params.scopeId) continue;
    byKind.set(layer.kind, layer);
  }
  const level: SheetDepth = params.depth === 0 ? 0 : 1;
  return SHEET_KINDS.flatMap((kind) => {
    const layer = byKind.get(kind);
    return layer && isLayerVisible(layer, params.visibility) ? [layer] : [];
  })
    .map((layer) => buildLayerSheet(layer, level, params.scopeId, params.anchorBoxes))
    .filter((sheet): sheet is LayerSheetModel => sheet !== null)
    .map((sheet, idx) => ({ ...settleSheet(sheet, idx, params.obstacles), cardsOnBase: true }));
}
