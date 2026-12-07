import type { ArchitectureLayerNode } from "./types";

/**
 * Pure layout of the architecture map: each group of sibling layers is drawn the way engineers
 * draw a design (callers above the layers they call), and the layers on the path you dived into
 * open in place with their sub-layers, flows and modules inside them. Everything else stays a
 * closed card around them, so the big picture is always on the map.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const LAYER_CARD_WIDTH = 300;
export const LAYER_CARD_HEIGHT = 168;
const GAP_X = 64;
const GAP_DUMMY = 28;
const ROW_GAP = 92;
const WORLD_MARGIN = 80;

const OPEN_PAD = 28;
const OPEN_HEADER_HEIGHT = 112;
const OPEN_MIN_CONTENT_WIDTH = 720;
const SECTION_GAP = 28;
const SECTION_CAPTION_HEIGHT = 26;

export const FLOW_CHIP_WIDTH = 236;
export const FLOW_CHIP_HEIGHT = 38;
const FLOW_CHIP_GAP = 10;
export const FLOWS_SHOWN = 12;

export const MODULE_ROW_WIDTH = 272;
export const MODULE_ROW_HEIGHT = 44;
const MODULE_ROW_GAP = 10;
const MODULE_COLUMNS = 3;

const PLACEHOLDER_HEIGHT = 180;

export interface ArchitectureLayoutInput {
  layers: readonly ArchitectureLayerNode[];
  /** Ids of the layers you dived through, top level first; empty at the whole-system view. */
  focusPath: readonly string[];
  /** Journeys that exist on the map; flow ids outside this set are skipped. */
  knownFlowIds?: ReadonlySet<string>;
  /** Layers whose flow list shows every flow instead of the first few. */
  allFlowsLayerIds?: ReadonlySet<string>;
  /** Most cards side by side in one row (fewer on narrow screens). */
  maxPerRow?: number;
  /** Width / height of the visible map; sub-layer groups may run left to right when that fits better. */
  viewportAspect?: number;
}

export interface PositionedLayer {
  id: string;
  layer: ArchitectureLayerNode;
  /** null for top-level layers. */
  parentId: string | null;
  bounds: Box;
  open: boolean;
  onPath: boolean;
  isFocus: boolean;
}

export interface PositionedCall {
  id: string;
  fromId: string;
  toId: string;
  why: string;
  weight: number;
  /** The layer the two siblings sit in, or null at the top level. */
  parentId: string | null;
  /** Polyline from the caller's edge to the callee's edge, crossing row (or column) gaps. */
  points: Point[];
  axis: CallAxis;
  labelAt: Point;
}

export interface PositionedFlowChip {
  layerId: string;
  /** null for the "show all" chip. */
  flowId: string | null;
  hiddenCount: number;
  bounds: Box;
}

export interface PositionedModule {
  layerId: string;
  path: string;
  bounds: Box;
}

export interface PositionedSection {
  layerId: string;
  kind: "flows" | "modules";
  bounds: Box;
}

export interface ArchitectureLayoutResult {
  layers: PositionedLayer[];
  calls: PositionedCall[];
  flowChips: PositionedFlowChip[];
  modules: PositionedModule[];
  sections: PositionedSection[];
  /** Open layers whose sub-layers are still loading. */
  placeholders: Array<{ layerId: string; bounds: Box }>;
  worldBounds: Box;
  /** What the camera fits: the layer you are in, or every top-level layer. */
  focusBounds: Box;
  focusId: string | null;
}

interface GroupNode {
  id: string;
  width: number;
  height: number;
}

interface GroupEdge {
  id: string;
  from: string;
  to: string;
}

interface GroupEdgeRoute {
  id: string;
  points: Point[];
  labelAt: Point;
}

interface GroupLayout {
  width: number;
  height: number;
  positions: Map<string, Point>;
  routes: Map<string, GroupEdgeRoute>;
  /** Which way calls flow: down the rows ("vertical") or across columns ("horizontal"). */
  axis: CallAxis;
}

export type CallAxis = "vertical" | "horizontal";

/** Most layers stacked in one column when a group is drawn left to right. */
const MAX_PER_COLUMN = 3;
/** Left-to-right must fit the screen this much better before it replaces top-down. */
const LR_PREFERENCE = 1.15;

/**
 * Lays out a sibling group top-down (callers above callees) or, when that reads better on the
 * screen's shape, left to right (callers left of callees).
 */
export function layoutGroup(
  nodes: readonly GroupNode[],
  edges: readonly GroupEdge[],
  maxPerRow: number,
  viewportAspect?: number
): GroupLayout {
  const tb = layoutGroupTopDown(nodes, edges, maxPerRow);
  if (!viewportAspect || nodes.length < 2 || tb.height === 0) return tb;
  const transposed = layoutGroupTopDown(
    nodes.map((n) => ({ id: n.id, width: n.height, height: n.width })),
    edges,
    Math.min(MAX_PER_COLUMN, maxPerRow)
  );
  const lr: GroupLayout = {
    width: transposed.height,
    height: transposed.width,
    positions: new Map(
      [...transposed.positions].map(([id, p]) => [id, { x: p.y, y: p.x }])
    ),
    routes: new Map(
      [...transposed.routes].map(([id, r]) => [
        id,
        {
          id,
          points: r.points.map((p) => ({ x: p.y, y: p.x })),
          labelAt: { x: r.labelAt.y, y: r.labelAt.x }
        }
      ])
    ),
    axis: "horizontal"
  };
  const fit = (g: GroupLayout) => Math.min(viewportAspect / g.width, 1 / g.height);
  return fit(lr) > fit(tb) * LR_PREFERENCE ? lr : tb;
}

interface RowItem {
  id: string;
  dummy: boolean;
  width: number;
  height: number;
  x: number;
}

/**
 * Layered (Sugiyama-style) layout of one sibling group. Callers sit in rows above their callees,
 * every row holds at most `maxPerRow` cards, and an edge that skips rows passes through reserved
 * slots in the rows between, so no call ever crosses a card.
 */
function layoutGroupTopDown(
  nodes: readonly GroupNode[],
  edges: readonly GroupEdge[],
  maxPerRow: number
): GroupLayout {
  const positions = new Map<string, Point>();
  const routes = new Map<string, GroupEdgeRoute>();
  if (nodes.length === 0) {
    return { width: 0, height: 0, positions, routes, axis: "vertical" };
  }
  const ids = nodes.map((n) => n.id);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const order = new Map(ids.map((id, i) => [id, i]));
  const valid = edges.filter(
    (e) => e.from !== e.to && nodeById.has(e.from) && nodeById.has(e.to)
  );

  // 1. Break cycles: an edge that closes a cycle (DFS back edge) is laid out reversed.
  const outAll = new Map<string, GroupEdge[]>();
  for (const e of valid) {
    const list = outAll.get(e.from) ?? [];
    list.push(e);
    outAll.set(e.from, list);
  }
  const reversed = new Set<string>();
  const state = new Map<string, 0 | 1 | 2>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const e of outAll.get(id) ?? []) {
      const s = state.get(e.to) ?? 0;
      if (s === 1) reversed.add(e.id);
      else if (s === 0) visit(e.to);
    }
    state.set(id, 2);
  };
  for (const id of ids) if ((state.get(id) ?? 0) === 0) visit(id);
  const dag = valid.map((e) =>
    reversed.has(e.id) ? { id: e.id, from: e.to, to: e.from } : e
  );

  // 2. Rows: topological order, each node in the first row below all its callers that has room.
  const preds = new Map<string, string[]>();
  const succs = new Map<string, string[]>();
  for (const e of dag) {
    preds.set(e.to, [...(preds.get(e.to) ?? []), e.from]);
    succs.set(e.from, [...(succs.get(e.from) ?? []), e.to]);
  }
  const indeg = new Map(ids.map((id) => [id, (preds.get(id) ?? []).length]));
  const ready = ids.filter((id) => indeg.get(id) === 0);
  const topo: string[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => order.get(a)! - order.get(b)!);
    const id = ready.shift()!;
    topo.push(id);
    for (const s of succs.get(id) ?? []) {
      const d = indeg.get(s)! - 1;
      indeg.set(s, d);
      if (d === 0) ready.push(s);
    }
  }
  const rowOf = new Map<string, number>();
  const rowCounts: number[] = [];
  const cap = Math.max(1, maxPerRow);
  for (const id of topo) {
    let r = 0;
    for (const p of preds.get(id) ?? []) r = Math.max(r, rowOf.get(p)! + 1);
    while ((rowCounts[r] ?? 0) >= cap) r += 1;
    rowOf.set(id, r);
    rowCounts[r] = (rowCounts[r] ?? 0) + 1;
  }
  const rowCount = rowCounts.length;

  // 3. Rows as item lists, with a slot for every edge passing through.
  const rows: RowItem[][] = Array.from({ length: rowCount }, () => []);
  for (const id of topo) {
    const n = nodeById.get(id)!;
    rows[rowOf.get(id)!]!.push({ id, dummy: false, width: n.width, height: n.height, x: 0 });
  }
  const chains = new Map<string, string[]>();
  for (const e of dag) {
    const chain = [e.from];
    for (let r = rowOf.get(e.from)! + 1; r < rowOf.get(e.to)!; r += 1) {
      const dummyId = `__dummy:${e.id}:${r}`;
      rows[r]!.push({ id: dummyId, dummy: true, width: 0, height: 0, x: 0 });
      rowOf.set(dummyId, r);
      chain.push(dummyId);
    }
    chain.push(e.to);
    chains.set(e.id, chain);
  }

  // 4. Order inside rows by the barycenter of neighbours in the adjacent row (a few sweeps).
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  for (const chain of chains.values()) {
    for (let i = 0; i < chain.length - 1; i += 1) {
      down.set(chain[i]!, [...(down.get(chain[i]!) ?? []), chain[i + 1]!]);
      up.set(chain[i + 1]!, [...(up.get(chain[i + 1]!) ?? []), chain[i]!]);
    }
  }
  const indexInRow = new Map<string, number>();
  const reindex = () =>
    rows.forEach((row) => row.forEach((item, i) => indexInRow.set(item.id, i)));
  reindex();
  const sweep = (r: number, neighbours: Map<string, string[]>) => {
    const row = rows[r]!;
    const keyed = row.map((item, i) => {
      const ns = neighbours.get(item.id) ?? [];
      const bary =
        ns.length > 0
          ? ns.reduce((sum, n) => sum + (indexInRow.get(n) ?? 0), 0) / ns.length
          : i;
      return { item, bary, i };
    });
    keyed.sort((a, b) => a.bary - b.bary || a.i - b.i);
    rows[r] = keyed.map((k) => k.item);
    rows[r]!.forEach((item, i) => indexInRow.set(item.id, i));
  };
  for (let pass = 0; pass < 4; pass += 1) {
    for (let r = 1; r < rowCount; r += 1) sweep(r, up);
    for (let r = rowCount - 2; r >= 0; r -= 1) sweep(r, down);
  }

  // 5. Coordinates: rows centered on the widest, cards top-aligned in their row.
  const rowWidths = rows.map((row) => {
    let w = 0;
    row.forEach((item, i) => {
      if (i > 0) {
        const prev = row[i - 1]!;
        w += prev.dummy || item.dummy ? GAP_DUMMY : GAP_X;
      }
      w += item.width;
    });
    return w;
  });
  const width = Math.max(...rowWidths, 0);
  const rowTop: number[] = [];
  const rowHeight: number[] = [];
  let y = 0;
  rows.forEach((row, r) => {
    const h = Math.max(0, ...row.map((item) => item.height));
    rowTop[r] = y;
    rowHeight[r] = h;
    y += h + ROW_GAP;
    let x = (width - rowWidths[r]!) / 2;
    row.forEach((item, i) => {
      if (i > 0) x += row[i - 1]!.dummy || item.dummy ? GAP_DUMMY : GAP_X;
      item.x = x;
      x += item.width;
      if (!item.dummy) positions.set(item.id, { x: item.x, y: rowTop[r]! });
    });
  });
  const height = Math.max(0, y - ROW_GAP);
  const itemById = new Map<string, RowItem>();
  rows.forEach((row) => row.forEach((item) => itemById.set(item.id, item)));

  // 6. Ports spread along the bottom (out) and top (in) edges, ordered by where the edge goes.
  const outPorts = new Map<string, Map<string, number>>();
  const inPorts = new Map<string, Map<string, number>>();
  const centerX = (id: string) => {
    const item = itemById.get(id)!;
    return item.x + item.width / 2;
  };
  const spread = (nodeId: string, edgeIds: string[], toward: (edgeId: string) => number) => {
    const item = itemById.get(nodeId)!;
    const sorted = [...edgeIds].sort((a, b) => toward(a) - toward(b));
    const usable = item.width * 0.6;
    const left = item.x + (item.width - usable) / 2;
    const ports = new Map<string, number>();
    sorted.forEach((eid, i) => ports.set(eid, left + (usable * (i + 1)) / (sorted.length + 1)));
    return ports;
  };
  const outByNode = new Map<string, string[]>();
  const inByNode = new Map<string, string[]>();
  for (const [eid, chain] of chains) {
    outByNode.set(chain[0]!, [...(outByNode.get(chain[0]!) ?? []), eid]);
    const last = chain[chain.length - 1]!;
    inByNode.set(last, [...(inByNode.get(last) ?? []), eid]);
  }
  for (const [nodeId, eids] of outByNode) {
    outPorts.set(nodeId, spread(nodeId, eids, (eid) => centerX(chains.get(eid)![1]!)));
  }
  for (const [nodeId, eids] of inByNode) {
    inPorts.set(
      nodeId,
      spread(nodeId, eids, (eid) => {
        const chain = chains.get(eid)!;
        return centerX(chain[chain.length - 2]!);
      })
    );
  }

  for (const e of dag) {
    const chain = chains.get(e.id)!;
    const src = nodeById.get(e.from)!;
    const srcPos = positions.get(e.from)!;
    const srcRow = rowOf.get(e.from)!;
    const dstRow = rowOf.get(e.to)!;
    const sx = outPorts.get(e.from)!.get(e.id)!;
    const tx = inPorts.get(e.to)!.get(e.id)!;
    const points: Point[] = [{ x: sx, y: srcPos.y + src.height }];
    const srcRowBottom = rowTop[srcRow]! + rowHeight[srcRow]!;
    if (srcPos.y + src.height < srcRowBottom) points.push({ x: sx, y: srcRowBottom });
    let labelAt: Point = { x: (sx + tx) / 2, y: srcRowBottom + ROW_GAP / 2 };
    for (let k = 1; k < chain.length - 1; k += 1) {
      const d = itemById.get(chain[k]!)!;
      const r = rowOf.get(chain[k]!)!;
      points.push({ x: d.x, y: rowTop[r]! }, { x: d.x, y: rowTop[r]! + rowHeight[r]! });
    }
    points.push({ x: tx, y: rowTop[dstRow]! });
    // Label in the middle of the row gap nearest the middle of the edge.
    const gaps: Array<[Point, Point]> = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i]!;
      const b = points[i + 1]!;
      if (b.y - a.y >= ROW_GAP - 1) gaps.push([a, b]);
    }
    const mid = gaps[Math.floor((gaps.length - 1) / 2)];
    if (mid) labelAt = { x: (mid[0].x + mid[1].x) / 2, y: (mid[0].y + mid[1].y) / 2 };
    routes.set(e.id, {
      id: e.id,
      points: reversed.has(e.id) ? points.reverse() : points,
      labelAt
    });
  }

  return { width, height, positions, routes, axis: "vertical" };
}

interface Measured {
  layer: ArchitectureLayerNode;
  width: number;
  height: number;
  open: boolean;
  group?: GroupLayout;
  children: Measured[];
  groupOffset: Point;
  placeholder?: Box;
  flowChips: Array<Omit<PositionedFlowChip, "layerId">>;
  modules: Array<{ path: string; bounds: Box }>;
  sections: Array<{ kind: "flows" | "modules"; bounds: Box }>;
}

function callEdgesOf(siblings: readonly ArchitectureLayerNode[]): GroupEdge[] {
  const ids = new Set(siblings.map((s) => s.id));
  const seen = new Set<string>();
  const edges: GroupEdge[] = [];
  for (const s of siblings) {
    for (const call of s.calls) {
      if (!ids.has(call.toLayerId) || call.toLayerId === s.id) continue;
      const id = `${s.id}->${call.toLayerId}`;
      if (seen.has(id)) continue;
      seen.add(id);
      edges.push({ id, from: s.id, to: call.toLayerId });
    }
  }
  return edges;
}

function gridRows(count: number, perRow: number): number {
  return Math.ceil(count / Math.max(1, perRow));
}

function measure(
  layer: ArchitectureLayerNode,
  input: Required<Omit<ArchitectureLayoutInput, "layers" | "knownFlowIds" | "viewportAspect">> & {
    knownFlowIds?: ReadonlySet<string>;
    viewportAspect?: number;
    pathSet: ReadonlySet<string>;
  }
): Measured {
  const base: Measured = {
    layer,
    width: LAYER_CARD_WIDTH,
    height: LAYER_CARD_HEIGHT,
    open: false,
    children: [],
    groupOffset: { x: 0, y: 0 },
    flowChips: [],
    modules: [],
    sections: []
  };
  if (!input.pathSet.has(layer.id)) return base;

  const children = layer.children.map((c) => measure(c, input));
  const group =
    children.length > 0
      ? layoutGroup(
          children.map((c) => ({ id: c.layer.id, width: c.width, height: c.height })),
          callEdgesOf(layer.children),
          input.maxPerRow,
          input.viewportAspect
        )
      : undefined;
  const isLeaf = layer.childCount === 0;
  const loading = !isLeaf && children.length === 0;
  const moduleCols = Math.max(1, Math.min(MODULE_COLUMNS, layer.modules.length));
  const modulesWidth = isLeaf
    ? moduleCols * MODULE_ROW_WIDTH + (moduleCols - 1) * MODULE_ROW_GAP
    : 0;
  const contentWidth = Math.max(
    OPEN_MIN_CONTENT_WIDTH,
    group?.width ?? 0,
    modulesWidth
  );

  let cursorY = OPEN_HEADER_HEIGHT;
  const out: Measured = { ...base, open: true, children, group };
  if (group) {
    out.groupOffset = { x: OPEN_PAD + (contentWidth - group.width) / 2, y: cursorY };
    cursorY += group.height;
  } else if (loading) {
    out.placeholder = { x: OPEN_PAD, y: cursorY, width: contentWidth, height: PLACEHOLDER_HEIGHT };
    cursorY += PLACEHOLDER_HEIGHT;
  }

  if (isLeaf && layer.modules.length > 0) {
    if (cursorY > OPEN_HEADER_HEIGHT) cursorY += SECTION_GAP;
    const top = cursorY;
    cursorY += SECTION_CAPTION_HEIGHT;
    const left = OPEN_PAD + (contentWidth - modulesWidth) / 2;
    layer.modules.forEach((path, i) => {
      const col = i % moduleCols;
      const row = Math.floor(i / moduleCols);
      out.modules.push({
        path,
        bounds: {
          x: left + col * (MODULE_ROW_WIDTH + MODULE_ROW_GAP),
          y: cursorY + row * (MODULE_ROW_HEIGHT + MODULE_ROW_GAP),
          width: MODULE_ROW_WIDTH,
          height: MODULE_ROW_HEIGHT
        }
      });
    });
    const rows = gridRows(layer.modules.length, moduleCols);
    cursorY += rows * MODULE_ROW_HEIGHT + (rows - 1) * MODULE_ROW_GAP;
    out.sections.push({
      kind: "modules",
      bounds: { x: OPEN_PAD, y: top, width: contentWidth, height: cursorY - top }
    });
  }

  const flowIds = input.knownFlowIds
    ? layer.flows.filter((f) => input.knownFlowIds!.has(f))
    : layer.flows;
  if (flowIds.length > 0) {
    if (cursorY > OPEN_HEADER_HEIGHT) cursorY += SECTION_GAP;
    const top = cursorY;
    cursorY += SECTION_CAPTION_HEIGHT;
    const showAll = input.allFlowsLayerIds.has(layer.id) || flowIds.length <= FLOWS_SHOWN;
    const shown = showAll ? flowIds : flowIds.slice(0, FLOWS_SHOWN - 1);
    const hidden = flowIds.length - shown.length;
    const chips: Array<{ flowId: string | null; hiddenCount: number }> = shown.map((id) => ({
      flowId: id,
      hiddenCount: 0
    }));
    if (hidden > 0) chips.push({ flowId: null, hiddenCount: hidden });
    const perRow = Math.max(
      1,
      Math.floor((contentWidth + FLOW_CHIP_GAP) / (FLOW_CHIP_WIDTH + FLOW_CHIP_GAP))
    );
    const usedCols = Math.min(perRow, chips.length);
    const chipsWidth = usedCols * FLOW_CHIP_WIDTH + (usedCols - 1) * FLOW_CHIP_GAP;
    const left = OPEN_PAD + (contentWidth - chipsWidth) / 2;
    chips.forEach((chip, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      out.flowChips.push({
        ...chip,
        bounds: {
          x: left + col * (FLOW_CHIP_WIDTH + FLOW_CHIP_GAP),
          y: cursorY + row * (FLOW_CHIP_HEIGHT + FLOW_CHIP_GAP),
          width: FLOW_CHIP_WIDTH,
          height: FLOW_CHIP_HEIGHT
        }
      });
    });
    const rows = gridRows(chips.length, perRow);
    cursorY += rows * FLOW_CHIP_HEIGHT + (rows - 1) * FLOW_CHIP_GAP;
    out.sections.push({
      kind: "flows",
      bounds: { x: OPEN_PAD, y: top, width: contentWidth, height: cursorY - top }
    });
  }

  out.width = contentWidth + OPEN_PAD * 2;
  out.height = Math.max(cursorY + OPEN_PAD, OPEN_HEADER_HEIGHT + OPEN_PAD);
  return out;
}

function offsetBox(b: Box, x: number, y: number): Box {
  return { x: b.x + x, y: b.y + y, width: b.width, height: b.height };
}

export function unionBoxes(boxes: readonly Box[]): Box | null {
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

export function computeArchitectureLayout(input: ArchitectureLayoutInput): ArchitectureLayoutResult {
  const pathSet = new Set(input.focusPath);
  const focusId = input.focusPath.length > 0 ? input.focusPath[input.focusPath.length - 1]! : null;
  const opts = {
    focusPath: input.focusPath,
    allFlowsLayerIds: input.allFlowsLayerIds ?? new Set<string>(),
    maxPerRow: input.maxPerRow ?? 4,
    knownFlowIds: input.knownFlowIds,
    viewportAspect: input.viewportAspect,
    pathSet
  };
  const top = input.layers.map((l) => measure(l, opts));
  const rootGroup = layoutGroup(
    top.map((m) => ({ id: m.layer.id, width: m.width, height: m.height })),
    callEdgesOf(input.layers),
    opts.maxPerRow
  );

  const result: ArchitectureLayoutResult = {
    layers: [],
    calls: [],
    flowChips: [],
    modules: [],
    sections: [],
    placeholders: [],
    worldBounds: { x: 0, y: 0, width: 0, height: 0 },
    focusBounds: { x: 0, y: 0, width: 0, height: 0 },
    focusId
  };

  const emitGroup = (
    measured: Measured[],
    group: GroupLayout,
    siblings: readonly ArchitectureLayerNode[],
    parentId: string | null,
    ox: number,
    oy: number
  ) => {
    for (const edge of callEdgesOf(siblings)) {
      const route = group.routes.get(edge.id);
      if (!route) continue;
      const call = siblings
        .find((s) => s.id === edge.from)!
        .calls.find((c) => c.toLayerId === edge.to)!;
      result.calls.push({
        id: `${parentId ?? "root"}:${edge.id}`,
        fromId: edge.from,
        toId: edge.to,
        why: call.why,
        weight: call.weight,
        parentId,
        axis: group.axis,
        points: route.points.map((p) => ({ x: p.x + ox, y: p.y + oy })),
        labelAt: { x: route.labelAt.x + ox, y: route.labelAt.y + oy }
      });
    }
    for (const m of measured) {
      const pos = group.positions.get(m.layer.id);
      if (!pos) continue;
      const x = pos.x + ox;
      const y = pos.y + oy;
      result.layers.push({
        id: m.layer.id,
        layer: m.layer,
        parentId,
        bounds: { x, y, width: m.width, height: m.height },
        open: m.open,
        onPath: pathSet.has(m.layer.id),
        isFocus: m.layer.id === focusId
      });
      if (!m.open) continue;
      if (m.placeholder) {
        result.placeholders.push({ layerId: m.layer.id, bounds: offsetBox(m.placeholder, x, y) });
      }
      for (const chip of m.flowChips) {
        result.flowChips.push({ ...chip, layerId: m.layer.id, bounds: offsetBox(chip.bounds, x, y) });
      }
      for (const mod of m.modules) {
        result.modules.push({ layerId: m.layer.id, path: mod.path, bounds: offsetBox(mod.bounds, x, y) });
      }
      for (const s of m.sections) {
        result.sections.push({ layerId: m.layer.id, kind: s.kind, bounds: offsetBox(s.bounds, x, y) });
      }
      if (m.group) {
        emitGroup(m.children, m.group, m.layer.children, m.layer.id, x + m.groupOffset.x, y + m.groupOffset.y);
      }
    }
  };
  emitGroup(top, rootGroup, input.layers, null, WORLD_MARGIN, WORLD_MARGIN);

  result.worldBounds = {
    x: 0,
    y: 0,
    width: rootGroup.width + WORLD_MARGIN * 2,
    height: rootGroup.height + WORLD_MARGIN * 2
  };
  const focus = focusId ? result.layers.find((l) => l.id === focusId) : undefined;
  result.focusBounds =
    focus?.bounds ??
    unionBoxes(result.layers.filter((l) => l.parentId === null).map((l) => l.bounds)) ??
    result.worldBounds;
  return result;
}

/** True when the segment a-b passes through the inside of `box` (shrunk by `inset`). */
export function segmentHitsBox(a: Point, b: Point, box: Box, inset = 2): boolean {
  const minX = box.x + inset;
  const maxX = box.x + box.width - inset;
  const minY = box.y + inset;
  const maxY = box.y + box.height - inset;
  if (maxX <= minX || maxY <= minY) return false;
  // Liang-Barsky clip of the segment against the box.
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const clip = (p: number, q: number) => {
    if (p === 0) return q > 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-dx, a.x - minX) &&
    clip(dx, maxX - a.x) &&
    clip(-dy, a.y - minY) &&
    clip(dy, maxY - a.y) &&
    t0 < t1
  );
}

/**
 * The SVG path for a call: straight along card columns, a smooth S-curve across each row gap. Each
 * curve's control points stay inside the gap, so the drawn line never leaves the routed corridor.
 */
export function callPathD(points: readonly Point[], axis: CallAxis = "vertical"): string {
  if (points.length === 0) return "";
  const f = (n: number) => Math.round(n * 10) / 10;
  let d = `M ${f(points[0]!.x)} ${f(points[0]!.y)}`;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) {
      d += ` L ${f(b.x)} ${f(b.y)}`;
    } else if (axis === "vertical") {
      const midY = (a.y + b.y) / 2;
      d += ` C ${f(a.x)} ${f(midY)} ${f(b.x)} ${f(midY)} ${f(b.x)} ${f(b.y)}`;
    } else {
      const midX = (a.x + b.x) / 2;
      d += ` C ${f(midX)} ${f(a.y)} ${f(midX)} ${f(b.y)} ${f(b.x)} ${f(b.y)}`;
    }
  }
  return d;
}
