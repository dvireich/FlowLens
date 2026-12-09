import { entrySources, startLayers, startsIn, type EntrySource } from "./flowEntry";
import { boxWidthFor } from "./systemLayout";
import { systemLayoutFor } from "./systemLayoutClient";
import type { ArchitectureLayerNode, FlowScenario, SystemLink, SystemNode, SystemPicture } from "./types";

/**
 * Pure layout of the architecture map: each group of sibling layers is drawn in flow order, from
 * where control comes in (a request, a timer, a caller outside) at the leading edge to the layers
 * it reaches last, and the layers on the path you dived into open in place with their sub-layers,
 * flows and modules inside them. Everything else stays a closed card around them, so the big
 * picture is always on the map.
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
/** A top-level card on the system picture: its name only, like a box in the authors' diagram. */
export const SYSTEM_CARD_WIDTH = 160;
export const SYSTEM_CARD_MAX_WIDTH = 340;
/** Room on a system card beside its name: padding and the dive button. */
const SYSTEM_CARD_CHROME = 76;
export const SYSTEM_CARD_HEIGHT = 48;
export const CENTRAL_FLOW_CHIP_HEIGHT = 34;
const CENTRAL_FLOW_CHIP_GAP = 22;
const GAP_X = 64;
const GAP_DUMMY = 16;
const ROW_GAP = 84;
const WORLD_MARGIN = 80;

const OPEN_PAD = 28;
const OPEN_HEADER_HEIGHT = 112;
const OPEN_MIN_CONTENT_WIDTH = 720;
const SECTION_GAP = 28;
const SECTION_CAPTION_HEIGHT = 26;

export const FLOW_CHIP_WIDTH = 236;
export const FLOW_CHIP_HEIGHT = 38;
const FLOW_CHIP_GAP = 10;
/** Journey chips shown before "All N" (the last slot is that chip). */
export const FLOWS_SHOWN = 5;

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
  /** The visible map area in px; each sibling group takes the shape that reads best in it. */
  screen?: ScreenSize;
  /** Journeys by id, to find where each level starts; without them no ways in are drawn. */
  scenarioById?: ReadonlyMap<string, FlowScenario>;
  /** Right-to-left reading: the flow starts at the right edge. */
  rtl?: boolean;
  /** `from->to` calls never folded into a two-way arrow (a proposal adds or removes one direction). */
  separateCalls?: ReadonlySet<string>;
  /** `from->to` calls a proposal adds: drawn, but they never reshuffle the flow order. */
  draftCalls?: ReadonlySet<string>;
  /** Layers the draft adds: drawn, but never where a level is guessed to start. */
  draftLayers?: ReadonlySet<string>;
  /**
   * The running system around the top level. When it has arrows, the top level is drawn as the
   * authors draw it: actors, stores and outside services beside the layers, zones as frames, and
   * labelled runtime arrows instead of every import between the layers.
   */
  system?: SystemPicture;
}

interface LayoutOptions {
  allFlowsLayerIds: ReadonlySet<string>;
  maxPerRow: number;
  knownFlowIds?: ReadonlySet<string>;
  scenarioById?: ReadonlyMap<string, FlowScenario>;
  screen?: ScreenSize;
  rtl: boolean;
  marks: CallMarks;
  pathSet: ReadonlySet<string>;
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
  /** A way into its level arrives here: it is where that level starts. */
  entry: boolean;
}

export interface PositionedCall {
  id: string;
  fromId: string;
  toId: string;
  why: string;
  weight: number;
  /** The two layers call each other: one line, a head at each end; this is why `to` calls `from`. */
  whyBack?: string;
  both: boolean;
  /** Runs against the flow (it closes a cycle). */
  back: boolean;
  /** The layer the two siblings sit in, or null at the top level. */
  parentId: string | null;
  /** Polyline from the caller's edge to the callee's edge, crossing row (or column) gaps. */
  points: Point[];
  axis: CallAxis;
  labelAt: Point;
}

/** A way into a level, drawn as a small chip at its leading edge. */
export interface PositionedSource {
  id: string;
  parentId: string | null;
  source: EntrySource;
  bounds: Box;
}

/** The arrow from a way in to the layer it enters. */
export interface PositionedEntryLink {
  id: string;
  sourceId: string;
  toId: string;
  parentId: string | null;
  axis: CallAxis;
  points: Point[];
  /**
   * Drawn quieter: a start guessed from the calls, or a way into a layer that is not where the level
   * mainly starts.
   */
  quiet: boolean;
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

/** An actor, store or outside service on the system picture. */
export interface PositionedSystemNode {
  node: SystemNode;
  bounds: Box;
}

/** A labelled runtime arrow on the system picture. */
export interface PositionedSystemLink {
  link: SystemLink;
  points: Point[];
  /** Where its label sits: space the layout kept free for it. */
  labelBox: Box;
}

export interface PositionedZone {
  id: string;
  name: string;
  /** 0 for an outermost zone. */
  depth: number;
  bounds: Box;
}

export interface ArchitectureLayoutResult {
  layers: PositionedLayer[];
  calls: PositionedCall[];
  sources: PositionedSource[];
  entryLinks: PositionedEntryLink[];
  flowChips: PositionedFlowChip[];
  modules: PositionedModule[];
  sections: PositionedSection[];
  /** Open layers whose sub-layers are still loading. */
  placeholders: Array<{ layerId: string; bounds: Box }>;
  /** The system picture around the top level (empty when the map has none). */
  systemNodes: PositionedSystemNode[];
  systemLinks: PositionedSystemLink[];
  zones: PositionedZone[];
  /** The control that tells the central flow, above the system picture (when it has one). */
  centralFlowChip?: { title: string; bounds: Box };
  /** The map has a system picture whose first layout is still being computed: it waits for it. */
  pendingSystem?: boolean;
  worldBounds: Box;
  /** What the camera fits: the layer you are in, or every top-level layer. */
  focusBounds: Box;
  focusId: string | null;
}

interface GroupNode {
  id: string;
  width: number;
  height: number;
  /** A way into the group (a request, a timer, a caller outside): drawn before everything else. */
  source?: boolean;
}

interface GroupEdge {
  id: string;
  from: string;
  to: string;
  weight: number;
  /** The two layers call each other: one arrow with a head at each end. */
  both?: boolean;
  /**
   * A call a proposal adds, or the direction of a two-way call a proposal touches: routed over the
   * cards as the real calls place them, and left out of the flow order.
   */
  draft?: boolean;
  /** The real calls as the code makes them, with no proposal: only orders the layers, never drawn. */
  rankOnly?: boolean;
}

interface GroupEdgeRoute {
  id: string;
  points: Point[];
  labelAt: Point;
  /** Runs against the flow (it closes a cycle): drawn quietly. */
  back: boolean;
  /** For a two-way edge: the points run from `to` to `from`. */
  flipped: boolean;
}

interface GroupLayout {
  width: number;
  height: number;
  positions: Map<string, Point>;
  routes: Map<string, GroupEdgeRoute>;
  /** Which way the flow runs: down the rows ("vertical") or across columns ("horizontal"). */
  axis: CallAxis;
  /** Which shape this is, so the same shape can be kept when a card in the group opens. */
  shape: GroupShape;
}

export type CallAxis = "vertical" | "horizontal";

/** Ranks run across (`horizontal`, from the leading edge) or down; long runs fold into `maxRanks`. */
export interface GroupShape {
  axis: CallAxis;
  perRank: number;
  maxRanks: number;
}

export interface ScreenSize {
  width: number;
  height: number;
}

/** Most layers stacked in one column when a group flows across. */
const MAX_PER_COLUMN = 3;
/** The camera never fits a level closer than this, so more room does not read better. */
export const MAX_FIT_ZOOM = 1.15;
/** Zoom at which a card's purpose is still comfortable to read; ranks fold to stay above it. */
const LEGIBLE_ZOOM = 0.96;

export const SOURCE_CHIP_WIDTH = 196;
export const SOURCE_CHIP_HEIGHT = 30;
/** Gap between the ways in and the layers they enter: room for a curve across, a short drop down. */
const SOURCE_GAP_ACROSS = 56;
const SOURCE_GAP_DOWN = 24;
/** Share of the free area the camera leaves empty around a fitted level (see `fitFocus`). */
const FIT_PADDING = 0.04;

/** How many ranks of `cardLength` fit along `length` at a legible zoom, after the ways in (at least two). */
function ranksThatFit(length: number, cardLength: number, gap: number, sourceSpan: number): number {
  const room = length / LEGIBLE_ZOOM - sourceSpan;
  return Math.max(2, Math.floor((room + gap) / (cardLength + gap)));
}

/**
 * Lays out a sibling group in flow order: the ways in first, then the layers they enter, then the
 * layers those call, rank by rank from the leading edge (or from the top when that reads much
 * better on screen). Each shape is scored by the zoom the camera could fit it at, capped.
 */
export function layoutGroup(
  nodes: readonly GroupNode[],
  edges: readonly GroupEdge[],
  maxPerRow: number,
  screen?: ScreenSize,
  extra: ScreenSize = { width: 0, height: 0 },
  force?: GroupShape,
  rtl = false
): GroupLayout {
  const hasSources = nodes.some((n) => n.source);
  const build = (shape: GroupShape): GroupLayout => {
    if (shape.axis === "vertical") return mirrorIf(layoutFlowRanks(nodes, edges, shape), rtl, nodes);
    const transposed = layoutFlowRanks(
      nodes.map((n) => ({ ...n, width: n.height, height: n.width })),
      edges,
      shape
    );
    return mirrorIf(
      {
        width: transposed.height,
        height: transposed.width,
        positions: new Map([...transposed.positions].map(([id, p]) => [id, { x: p.y, y: p.x }])),
        routes: new Map(
          [...transposed.routes].map(([id, r]) => [
            id,
            {
              ...r,
              points: r.points.map((p) => ({ x: p.y, y: p.x })),
              labelAt: { x: r.labelAt.y, y: r.labelAt.x }
            }
          ])
        ),
        axis: "horizontal",
        shape
      },
      rtl,
      nodes
    );
  };
  if (force) return build(force);
  if (!screen || nodes.length < 2) {
    return build({ axis: "vertical", perRank: Math.max(1, maxPerRow), maxRanks: Number.POSITIVE_INFINITY });
  }
  // Ranks run across (their gaps are row gaps turned sideways) or down; each with a few rank sizes.
  // Judged against the area the camera really fits a level into.
  const room = { width: screen.width * (1 - FIT_PADDING), height: screen.height * (1 - FIT_PADDING) };
  const shapes: GroupShape[] = [];
  for (let perRank = 2; perRank <= Math.min(MAX_PER_COLUMN, maxPerRow + 1); perRank += 1) {
    shapes.push({
      axis: "horizontal",
      perRank,
      maxRanks: ranksThatFit(
        room.width - extra.width,
        LAYER_CARD_WIDTH,
        ROW_GAP,
        hasSources ? SOURCE_CHIP_WIDTH + SOURCE_GAP_ACROSS : 0
      )
    });
  }
  for (let perRank = 2; perRank <= Math.max(2, maxPerRow); perRank += 1) {
    shapes.push({
      axis: "vertical",
      perRank,
      maxRanks: ranksThatFit(
        room.height - extra.height,
        LAYER_CARD_HEIGHT,
        ROW_GAP,
        hasSources ? SOURCE_CHIP_HEIGHT + SOURCE_GAP_DOWN : 0
      )
    });
  }
  const score = (g: GroupLayout) =>
    Math.min(
      MAX_FIT_ZOOM,
      room.width / Math.max(1, g.width + extra.width),
      room.height / Math.max(1, g.height + extra.height)
    );
  const scored = shapes.map((shape) => {
    const g = build(shape);
    return { g, score: score(g) };
  });
  const best = (list: typeof scored) => list.reduce((a, b) => (b.score > a.score ? b : a)).g;
  // Flow across from the reading edge whenever that is legible; otherwise whatever reads largest.
  const legible = scored.filter((c) => c.score >= LEGIBLE_ZOOM);
  const legibleAcross = legible.filter((c) => c.g.axis === "horizontal");
  if (legibleAcross.length > 0) return best(legibleAcross);
  return best(legible.length > 0 ? legible : scored);
}

/** Mirrors a laid-out group left to right, so a right-to-left reader's flow starts on the right. */
function mirrorIf(g: GroupLayout, rtl: boolean, nodes?: readonly GroupNode[]): GroupLayout {
  if (!rtl) return g;
  const widthOf = new Map((nodes ?? []).map((n) => [n.id, n.width]));
  return {
    ...g,
    positions: new Map(
      [...g.positions].map(([id, p]) => [id, { x: g.width - p.x - (widthOf.get(id) ?? 0), y: p.y }])
    ),
    routes: new Map(
      [...g.routes].map(([id, r]) => [
        id,
        {
          ...r,
          points: r.points.map((p) => ({ x: g.width - p.x, y: p.y })),
          labelAt: { x: g.width - r.labelAt.x, y: r.labelAt.y }
        }
      ])
    )
  };
}

const LANE_START = 14;
const CORRIDOR_GAP = 24;
const LANE_STEP = 8;

/**
 * The order layers are read in: the ways in, then the layers they enter, then everything else so
 * that as much call weight as possible points forward (a weighted greedy feedback-arc-set order:
 * layers nothing calls go early, layers that call nothing go late).
 */
function flowOrder(
  ids: readonly string[],
  edges: readonly GroupEdge[],
  first: readonly string[],
  preferred: ReadonlySet<string>
): string[] {
  const out = new Map<string, Map<string, number>>();
  const inc = new Map<string, Map<string, number>>();
  const add = (from: string, to: string, w: number) => {
    out.set(from, (out.get(from) ?? new Map()).set(to, (out.get(from)?.get(to) ?? 0) + w));
    inc.set(to, (inc.get(to) ?? new Map()).set(from, (inc.get(to)?.get(from) ?? 0) + w));
  };
  for (const e of edges) {
    add(e.from, e.to, e.weight);
    if (e.both) add(e.to, e.from, e.weight);
  }
  // What the ways in reach: only those layers say where a cycle is entered.
  const reach = new Set<string>(first);
  for (const queue = [...first]; queue.length > 0; ) {
    for (const v of out.get(queue.shift()!)?.keys() ?? []) {
      if (!reach.has(v)) {
        reach.add(v);
        queue.push(v);
      }
    }
  }
  const left = new Set(ids);
  const head: string[] = [];
  const tail: string[] = [];
  const take = (id: string, into: "head" | "tail") => {
    left.delete(id);
    if (into === "head") head.push(id);
    else tail.unshift(id);
  };
  for (const id of first) if (left.has(id)) take(id, "head");
  const weightIn = (id: string, dir: Map<string, Map<string, number>>) => {
    let w = 0;
    for (const [other, n] of dir.get(id) ?? []) if (left.has(other)) w += n;
    return w;
  };
  while (left.size > 0) {
    let moved = true;
    while (moved) {
      moved = false;
      for (const id of ids) {
        if (!left.has(id)) continue;
        if (weightIn(id, out) === 0) {
          take(id, "tail");
          moved = true;
        } else if (weightIn(id, inc) === 0) {
          take(id, "head");
          moved = true;
        }
      }
    }
    if (left.size === 0) break;
    let best = "";
    let bestScore = Number.NEGATIVE_INFINITY;
    let bestReached = Number.NEGATIVE_INFINITY;
    // Breaking a cycle: start it at a layer a way in enters; else where the layers already read, and
    // reached from the ways in, call into it (Entry -> A -> B -> C -> A reads A, B, C, even when an
    // unreached U calls B); else at the one that calls out most.
    const candidates = ids.filter((id) => left.has(id));
    const pool = candidates.some((id) => preferred.has(id)) ? candidates.filter((id) => preferred.has(id)) : candidates;
    const readSoFar = new Set(head);
    const calledFromRead = (id: string) => {
      let w = 0;
      for (const [other, n] of inc.get(id) ?? []) if (readSoFar.has(other) && (first.length === 0 || reach.has(other))) w += n;
      return w;
    };
    for (const id of pool) {
      const reached = calledFromRead(id);
      const s = weightIn(id, out) - weightIn(id, inc);
      if (reached > bestReached || (reached === bestReached && s > bestScore)) {
        best = id;
        bestReached = reached;
        bestScore = s;
      }
    }
    take(best, "head");
  }
  return [...head, ...tail];
}

/** Each layer's strongly connected component (layers that reach each other through calls share one). */
function stronglyConnected(ids: readonly string[], edges: readonly GroupEdge[]): Map<string, number> {
  const out = new Map<string, string[]>();
  const add = (u: string, v: string) => out.set(u, [...(out.get(u) ?? []), v]);
  for (const e of edges) {
    add(e.from, e.to);
    if (e.both) add(e.to, e.from);
  }
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const component = new Map<string, number>();
  let next = 0;
  let count = 0;
  const visit = (id: string) => {
    index.set(id, next);
    low.set(id, next);
    next += 1;
    stack.push(id);
    onStack.add(id);
    for (const w of out.get(id) ?? []) {
      if (!index.has(w)) {
        visit(w);
        low.set(id, Math.min(low.get(id)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(id, Math.min(low.get(id)!, index.get(w)!));
      }
    }
    if (low.get(id) === index.get(id)) {
      for (let w = stack.pop(); w !== undefined; w = stack.pop()) {
        onStack.delete(w);
        component.set(w, count);
        if (w === id) break;
      }
      count += 1;
    }
  };
  for (const id of ids) if (!index.has(id)) visit(id);
  return component;
}

interface RankItem {
  id: string;
  dummy: boolean;
  width: number;
  height: number;
  x: number;
  /** Rank it came from, so folded ranks keep reading in order inside one row. */
  rank: number;
}

/** The order, cycles and ranks of a sibling group: the same for every shape it is tried in. */
interface RankPlan {
  valid: GroupEdge[];
  sources: string[];
  entries: Set<string>;
  base: GroupEdge[];
  order: string[];
  pos: Map<string, number>;
  component: Map<string, number>;
  rank: ReadonlyMap<string, number>;
}

/** Plans per edge list and node set: a group is tried in several shapes, and planned once. */
const rankPlans = new WeakMap<readonly GroupEdge[], Map<string, RankPlan>>();

function rankPlan(nodes: readonly GroupNode[], edges: readonly GroupEdge[]): RankPlan {
  const key = nodes.map((n) => `${n.id}${n.source ? "*" : ""}`).join("\u0000");
  const cached = rankPlans.get(edges)?.get(key);
  if (cached) return cached;
  const ids = nodes.map((n) => n.id);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const valid = edges.filter((e) => e.from !== e.to && nodeById.has(e.from) && nodeById.has(e.to));
  const sources = nodes.filter((n) => n.source).map((n) => n.id);
  const entries = new Set(valid.filter((e) => nodeById.get(e.from)?.source).map((e) => e.to));
  // Calls a proposal adds or touches are drawn, but never reshuffle the layers while the design is
  // edited: the order comes from the calls as the code makes them.
  const pairKey = (e: GroupEdge) => [e.from, e.to].sort().join("\u0000");
  const ranked = valid.filter((e) => e.rankOnly);
  const pairAt = new Map(ranked.map((e, i) => [pairKey(e), i]));
  // In the order the calls have with no proposal, so splitting a two-way call never reorders a row.
  const base = valid
    .filter((e) => !e.draft && !e.rankOnly)
    .map((e, i) => ({ e, at: nodeById.get(e.from)?.source ? -1 : (pairAt.get(pairKey(e)) ?? ranked.length + i) }))
    .sort((a, b) => a.at - b.at)
    .map(({ e }) => e);
  const ranking = ranked.length > 0 ? valid.filter((e) => e.rankOnly || nodeById.get(e.from)?.source) : base;
  const order = flowOrder(ids, ranking, sources, entries);
  const pos = new Map(order.map((id, i) => [id, i]));
  const component = stronglyConnected(ids, ranking);
  const isForward = (e: GroupEdge) => pos.get(e.from)! < pos.get(e.to)!;
  const forwardFrom = new Map<string, string[]>();
  const addForward = (u: string, v: string) => forwardFrom.set(u, [...(forwardFrom.get(u) ?? []), v]);
  for (const e of ranking) {
    if (isForward(e)) addForward(e.from, e.to);
    else if (e.both) addForward(e.to, e.from);
  }

  // 1. Ranks: the ways in first; the layers they enter all on the first rank of layers; then each
  // layer one rank after the latest layer before it that calls it. Layers no way in reaches come
  // after everything that is reached, so they never push where the level starts.
  const minRank = sources.length > 0 ? 1 : 0;
  const rank = new Map(ids.map((id) => [id, nodeById.get(id)!.source ? 0 : minRank]));
  // What a way in reaches, along the calls as the code makes them (before any is turned around
  // to break a cycle), so a layer inside a cycle it reaches never counts as unreached.
  const callsOut = new Map<string, string[]>();
  const addOut = (u: string, v: string) => callsOut.set(u, [...(callsOut.get(u) ?? []), v]);
  for (const e of ranking) {
    addOut(e.from, e.to);
    if (e.both) addOut(e.to, e.from);
  }
  const reached = new Set<string>(sources);
  if (sources.length > 0) {
    const queue = [...sources];
    while (queue.length > 0) {
      for (const v of callsOut.get(queue.shift()!) ?? []) {
        if (!reached.has(v)) {
          reached.add(v);
          queue.push(v);
        }
      }
    }
  }
  const push = (inSet: (id: string) => boolean) => {
    for (const id of order) {
      if (!inSet(id)) continue;
      for (const v of forwardFrom.get(id) ?? []) {
        if (!inSet(v) || nodeById.get(v)!.source || entries.has(v)) continue;
        rank.set(v, Math.max(rank.get(v)!, rank.get(id)! + 1));
      }
    }
  };
  if (sources.length > 0) {
    push((id) => reached.has(id));
    const after = Math.max(minRank, ...[...reached].map((id) => rank.get(id)!)) + 1;
    const unreached = ids.filter((id) => !reached.has(id));
    for (const id of unreached) rank.set(id, after);
    const unreachedSet = new Set(unreached);
    push((id) => unreachedSet.has(id));
  } else {
    push(() => true);
  }

  const plan: RankPlan = { valid, sources, entries, base, order, pos, component, rank };
  const forEdges = rankPlans.get(edges) ?? new Map<string, RankPlan>();
  forEdges.set(key, plan);
  rankPlans.set(edges, forEdges);
  return plan;
}

/**
 * Flow-ordered layered layout of one sibling group, drawn top-down (the caller transposes it to run
 * across): sources in the first row, each layer one rank after the layers before it that call it,
 * ranks wider than `perRank` split and long runs folded into at most `maxRanks` rows. A call to a
 * later row crosses the gaps through reserved slots, a call to the next card in a row is a short
 * arrow between them, and any other call in a row runs along the gap below it, so no call crosses
 * a card or loops around the group.
 */
function layoutFlowRanks(nodes: readonly GroupNode[], edges: readonly GroupEdge[], shape: GroupShape): GroupLayout {
  const positions = new Map<string, Point>();
  const routes = new Map<string, GroupEdgeRoute>();
  if (nodes.length === 0) {
    return { width: 0, height: 0, positions, routes, axis: "vertical", shape };
  }
  const ids = nodes.map((n) => n.id);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const { valid, sources, entries, base, order, pos, component, rank } = rankPlan(nodes, edges);
  const minRank = sources.length > 0 ? 1 : 0;

  // 3. Rows: a rank wider than `perRank` splits; then neighbouring rows fold together (smallest
  // pair first) until the group fits in `maxRanks` rows of layers.
  const byRank = new Map<number, string[]>();
  for (const id of order) byRank.set(rank.get(id)!, [...(byRank.get(rank.get(id)!) ?? []), id]);
  const sourceRows: string[][] = [];
  let layerRows: string[][] = [];
  for (const r of [...byRank.keys()].sort((a, b) => a - b)) {
    const list = byRank.get(r)!;
    // The ways in (a few small chips) always share one row.
    if (r === 0 && minRank === 1) {
      sourceRows.push(list);
      continue;
    }
    for (let i = 0; i < list.length; i += shape.perRank) layerRows.push(list.slice(i, i + shape.perRank));
  }
  while (layerRows.length > shape.maxRanks) {
    let best = -1;
    for (let i = 0; i + 1 < layerRows.length; i += 1) {
      const size = layerRows[i]!.length + layerRows[i + 1]!.length;
      if (size <= shape.perRank && (best < 0 || size < layerRows[best]!.length + layerRows[best + 1]!.length)) {
        best = i;
      }
    }
    if (best < 0) break;
    layerRows = [
      ...layerRows.slice(0, best),
      [...layerRows[best]!, ...layerRows[best + 1]!],
      ...layerRows.slice(best + 2)
    ];
  }
  // Still too many: wrap the layers in reading order like lines of text, `perRank` to a row.
  if (layerRows.length > shape.maxRanks) {
    const sequence = layerRows.flat();
    layerRows = [];
    for (let i = 0; i < sequence.length; i += shape.perRank) layerRows.push(sequence.slice(i, i + shape.perRank));
  }
  const rowIds = [...sourceRows, ...layerRows];
  const rowOf = new Map<string, number>();
  rowIds.forEach((row, r) => row.forEach((id) => rowOf.set(id, r)));
  const rowCount = rowIds.length;

  // 2. Every call is routed from its upper row to its lower one. One that points back up is drawn
  // against the flow, quietly, only when it closes a real cycle.
  interface Oriented {
    edge: GroupEdge;
    u: string;
    v: string;
    back: boolean;
    flipped: boolean;
  }
  // Calls the draft adds are routed last, over the cards as the real calls place them.
  const oriented: Oriented[] = base.map((edge) => {
    const rf = rowOf.get(edge.from)!;
    const rt = rowOf.get(edge.to)!;
    if (rf < rt || (rf === rt && pos.get(edge.from)! < pos.get(edge.to)!)) {
      return { edge, u: edge.from, v: edge.to, back: false, flipped: false };
    }
    const cyclic = component.get(edge.from) === component.get(edge.to);
    return edge.both
      ? { edge, u: edge.to, v: edge.from, back: false, flipped: true }
      : { edge, u: edge.to, v: edge.from, back: cyclic, flipped: false };
  });

  // 4. Rows as item lists, with a slot for every call passing through a row.
  const rows: RankItem[][] = rowIds.map((row) =>
    row.map((id) => {
      const n = nodeById.get(id)!;
      return { id, dummy: false, width: n.width, height: n.height, x: 0, rank: rank.get(id)! };
    })
  );
  const chains = new Map<string, string[]>();
  const inline: Oriented[] = [];
  for (const o of oriented) {
    const ru = rowOf.get(o.u)!;
    const rv = rowOf.get(o.v)!;
    if (ru === rv) {
      inline.push(o);
      continue;
    }
    const chain = [o.u];
    for (let r = ru + 1; r < rv; r += 1) {
      const dummyId = `__dummy:${o.edge.id}:${r}`;
      rows[r]!.push({ id: dummyId, dummy: true, width: 0, height: 0, x: 0, rank: -1 });
      rowOf.set(dummyId, r);
      chain.push(dummyId);
    }
    chain.push(o.v);
    chains.set(o.edge.id, chain);
  }

  // 5. Order inside rows by the barycenter of neighbours in the next row (a few sweeps); layers of a
  // folded row keep their ranks in reading order.
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  for (const chain of chains.values()) {
    for (let i = 0; i < chain.length - 1; i += 1) {
      down.set(chain[i]!, [...(down.get(chain[i]!) ?? []), chain[i + 1]!]);
      up.set(chain[i + 1]!, [...(up.get(chain[i + 1]!) ?? []), chain[i]!]);
    }
  }
  const indexInRow = new Map<string, number>();
  rows.forEach((row) => row.forEach((item, i) => indexInRow.set(item.id, i)));
  const sweep = (r: number, neighbours: Map<string, string[]>) => {
    const keyed = rows[r]!.map((item, i) => {
      const ns = neighbours.get(item.id) ?? [];
      const bary = ns.length > 0 ? ns.reduce((sum, n) => sum + (indexInRow.get(n) ?? 0), 0) / ns.length : i;
      return { item, bary, i };
    });
    const cards = keyed.filter((k) => !k.item.dummy).sort((a, b) => a.item.rank - b.item.rank || a.bary - b.bary || a.i - b.i);
    const dummies = keyed.filter((k) => k.item.dummy).sort((a, b) => a.bary - b.bary || a.i - b.i);
    const merged: RankItem[] = [];
    let d = 0;
    cards.forEach((c) => {
      while (d < dummies.length && dummies[d]!.bary < c.bary) merged.push(dummies[d++]!.item);
      merged.push(c.item);
    });
    while (d < dummies.length) merged.push(dummies[d++]!.item);
    rows[r] = merged;
    merged.forEach((item, i) => indexInRow.set(item.id, i));
  };
  for (let pass = 0; pass < 4; pass += 1) {
    for (let r = 1; r < rowCount; r += 1) sweep(r, up);
    for (let r = rowCount - 2; r >= 0; r -= 1) sweep(r, down);
  }

  // 6. Coordinates: rows centered on the widest, cards top-aligned in their row.
  const rowWidths = rows.map((row) => {
    let w = 0;
    row.forEach((item, i) => {
      if (i > 0) w += row[i - 1]!.dummy || item.dummy ? GAP_DUMMY : GAP_X;
      w += item.width;
    });
    return w;
  });
  const width = Math.max(...rowWidths, 0);
  const rowTop: number[] = [];
  const rowHeight: number[] = [];
  // The ways in sit close to the layers they enter; layers keep a full gap for the calls between them.
  const sourceGap = shape.axis === "horizontal" ? SOURCE_GAP_ACROSS : SOURCE_GAP_DOWN;
  const gapAfter = (r: number) => (r < sourceRows.length ? sourceGap : ROW_GAP);
  let y = 0;
  rows.forEach((row, r) => {
    const h = Math.max(0, ...row.map((item) => item.height));
    rowTop[r] = y;
    rowHeight[r] = h;
    y += h + gapAfter(r);
    let x = (width - rowWidths[r]!) / 2;
    row.forEach((item, i) => {
      if (i > 0) x += row[i - 1]!.dummy || item.dummy ? GAP_DUMMY : GAP_X;
      item.x = x;
      x += item.width;
      if (!item.dummy) positions.set(item.id, { x: item.x, y: rowTop[r]! });
    });
  });
  const rowBottom = (r: number) => rowTop[r]! + rowHeight[r]!;
  const itemById = new Map<string, RankItem>();
  rows.forEach((row) => row.forEach((item) => itemById.set(item.id, item)));
  const centerX = (id: string) => itemById.get(id)!.x + itemById.get(id)!.width / 2;
  const bottomOf = (id: string) => positions.get(id)!.y + nodeById.get(id)!.height;

  // A call within a row goes straight to the next card, or along the gap below the row.
  const realOrder = (r: number) => rows[r]!.filter((i) => !i.dummy).map((i) => i.id);
  const isNext = (o: Oriented) => {
    const row = realOrder(rowOf.get(o.u)!);
    return Math.abs(row.indexOf(o.u) - row.indexOf(o.v)) === 1;
  };

  // A call along a row runs in the gap below it; in the last row, in the gap above it, so it stays
  // inside the group.
  const laneAbove = (o: Oriented) => {
    const r = rowOf.get(o.u)!;
    return r === rowCount - 1 && r - 1 >= sourceRows.length;
  };

  // 7. Ports: calls leave a card through its bottom edge and arrive through its top edge, spread
  // and ordered by where the other end is; calls along a row's gap use that side at both ends.
  const bottomSlots = new Map<string, Array<{ key: string; toward: number }>>();
  const topSlots = new Map<string, Array<{ key: string; toward: number }>>();
  const addSlot = (m: typeof bottomSlots, nodeId: string, key: string, toward: number) =>
    m.set(nodeId, [...(m.get(nodeId) ?? []), { key, toward }]);
  for (const [eid, chain] of chains) {
    addSlot(bottomSlots, chain[0]!, eid, centerX(chain[1]!));
    addSlot(topSlots, chain[chain.length - 1]!, eid, centerX(chain[chain.length - 2]!));
  }
  for (const o of inline) {
    if (isNext(o)) continue;
    const slots = laneAbove(o) ? topSlots : bottomSlots;
    addSlot(slots, o.u, `${o.edge.id}:u`, centerX(o.v));
    addSlot(slots, o.v, `${o.edge.id}:v`, centerX(o.u));
  }
  const portX = new Map<string, number>();
  const spread = (slots: typeof bottomSlots, side: string) => {
    for (const [nodeId, list] of slots) {
      const item = itemById.get(nodeId)!;
      // Arrows into a card stay clear of the tag on its leading top corner.
      const usable = item.width * (side === "top" ? 0.36 : 0.6);
      const left = item.x + (item.width - usable) / 2;
      [...list]
        .sort((a, b) => a.toward - b.toward)
        .forEach((s, i) => portX.set(`${side}:${s.key}`, left + (usable * (i + 1)) / (list.length + 1)));
    }
  };
  spread(bottomSlots, "bottom");
  spread(topSlots, "top");

  const laneCount = new Map<string, number>();
  const laneY = (r: number, above: boolean) => {
    const key = `${r}:${above ? "above" : "below"}`;
    const k = laneCount.get(key) ?? 0;
    laneCount.set(key, k + 1);
    const gap = gapAfter(above ? r - 1 : r);
    const offset = LANE_START + ((k * LANE_STEP) % Math.max(LANE_STEP, gap - LANE_START * 2));
    return above ? rowTop[r]! - offset : rowBottom(r) + offset;
  };

  for (const o of oriented) {
    const points: Point[] = [];
    let labelAt: Point;
    const chain = chains.get(o.edge.id);
    if (chain) {
      const ru = rowOf.get(o.u)!;
      const rv = rowOf.get(o.v)!;
      const sx = portX.get(`bottom:${o.edge.id}`)!;
      const tx = portX.get(`top:${o.edge.id}`)!;
      points.push({ x: sx, y: bottomOf(o.u) });
      if (bottomOf(o.u) < rowBottom(ru)) points.push({ x: sx, y: rowBottom(ru) });
      for (let k = 1; k < chain.length - 1; k += 1) {
        const d = itemById.get(chain[k]!)!;
        const r = rowOf.get(chain[k]!)!;
        points.push({ x: d.x, y: rowTop[r]! }, { x: d.x, y: rowBottom(r) });
      }
      points.push({ x: tx, y: rowTop[rv]! });
      // The label sits in the middle of the row gap nearest the middle of the call.
      const gaps: Array<[Point, Point]> = [];
      for (let i = 0; i < points.length - 1; i += 1) {
        if (points[i + 1]!.y - points[i]!.y >= ROW_GAP - 1) gaps.push([points[i]!, points[i + 1]!]);
      }
      const mid = gaps[Math.floor((gaps.length - 1) / 2)] ?? [points[0]!, points[points.length - 1]!];
      labelAt = { x: (mid[0].x + mid[1].x) / 2, y: (mid[0].y + mid[1].y) / 2 };
    } else if (isNext(o)) {
      const a = itemById.get(o.u)!;
      const b = itemById.get(o.v)!;
      const r = rowOf.get(o.u)!;
      const rightward = b.x > a.x;
      // Opposite calls between the same two cards keep apart, by the way each really runs.
      const runsRight = itemById.get(o.edge.to)!.x > itemById.get(o.edge.from)!.x;
      const yy = rowTop[r]! + Math.min(a.height, b.height) * (runsRight ? 0.42 : 0.58);
      points.push({ x: rightward ? a.x + a.width : a.x, y: yy }, { x: rightward ? b.x : b.x + b.width, y: yy });
      labelAt = { x: (points[0]!.x + points[1]!.x) / 2, y: yy };
    } else {
      const above = laneAbove(o);
      const side = above ? "top" : "bottom";
      const ly = laneY(rowOf.get(o.u)!, above);
      const sx = portX.get(`${side}:${o.edge.id}:u`)!;
      const tx = portX.get(`${side}:${o.edge.id}:v`)!;
      const edgeY = (id: string) => (above ? positions.get(id)!.y : bottomOf(id));
      points.push({ x: sx, y: edgeY(o.u) });
      points.push({ x: sx, y: ly }, { x: tx, y: ly });
      points.push({ x: tx, y: edgeY(o.v) });
      labelAt = { x: (sx + tx) / 2, y: ly };
    }
    routes.set(o.edge.id, {
      id: o.edge.id,
      // Routed from its upper end: a one-way call routed from its callee is turned back to start at its caller.
      points: o.u !== o.edge.from && !o.flipped ? points.reverse() : points,
      labelAt,
      back: o.back,
      flipped: o.flipped
    });
  }

  // Draft calls: out of the card into the gap beside its row, along that gap to a corridor past the
  // leading side of the group, down (or up) the corridor to the gap beside the callee's row, and in.
  function routeDraftCalls() {
    let corridor = Math.min(...[...positions.values()].map((p) => p.x)) - CORRIDOR_GAP;
    for (const edge of valid.filter((e) => e.draft)) {
      const a = itemById.get(edge.from);
      const b = itemById.get(edge.to);
      if (!a || !b) continue;
      const ru = rowOf.get(edge.from)!;
      const rv = rowOf.get(edge.to)!;
      const ax = a.x + a.width * 0.5;
      const bx = b.x + b.width * 0.5;
      const points: Point[] = [];
      if (ru === rv) {
        const ly = laneY(ru, false);
        points.push({ x: ax, y: bottomOf(edge.from) }, { x: ax, y: ly }, { x: bx, y: ly }, { x: bx, y: bottomOf(edge.to) });
      } else {
        const down = rv > ru;
        // Never past the open card's padding: the group's left edge sits OPEN_PAD inside its frame.
        const cx = Math.max(corridor, minX - OPEN_PAD + 4);
        const outY = down ? laneY(ru, false) : laneY(ru, true);
        const inY = down ? laneY(rv, true) : laneY(rv, false);
        points.push(
          { x: ax, y: down ? bottomOf(edge.from) : positions.get(edge.from)!.y },
          { x: ax, y: outY },
          { x: cx, y: outY },
          { x: cx, y: inY },
          { x: bx, y: inY },
          { x: bx, y: down ? positions.get(edge.to)!.y : bottomOf(edge.to) }
        );
        corridor -= LANE_STEP;
      }
      const a1 = points[points.length - 2]!;
      const b1 = points[points.length - 1]!;
      routes.set(edge.id, {
        id: edge.id,
        points,
        labelAt: { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 },
        back: false,
        flipped: false
      });
    }
  }

  // 8. Normalize so the group (cards and every real call) starts at the origin. Draft calls may
  // reach past it: they never move the cards.
  let minX = 0;
  let minY = 0;
  let maxX = width;
  let maxY = rowCount > 0 ? rowBottom(rowCount - 1) : 0;
  for (const r of routes.values()) {
    for (const p of r.points) {
      minX = Math.min(minX, p.x - LANE_STEP);
      minY = Math.min(minY, p.y - LANE_STEP);
      maxX = Math.max(maxX, p.x + LANE_STEP);
      maxY = Math.max(maxY, p.y + LANE_STEP);
    }
  }
  routeDraftCalls();
  const shift = (p: Point): Point => ({ x: p.x - minX, y: p.y - minY });
  for (const [id, p] of positions) positions.set(id, shift(p));
  for (const r of routes.values()) {
    r.points = r.points.map(shift);
    r.labelAt = shift(r.labelAt);
  }
  return { width: maxX - minX, height: maxY - minY, positions, routes, axis: "vertical", shape };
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
  /** The ways into the group of sub-layers drawn inside it. */
  sources: EntrySource[];
}

/** The calls in a sibling group, one per pair of layers: two layers that call each other share one. */
interface SiblingCall {
  id: string;
  from: string;
  to: string;
  why: string;
  weight: number;
  /** The way back, when `to` also calls `from`. */
  back?: { why: string; weight: number };
}

function siblingCalls(
  siblings: readonly ArchitectureLayerNode[],
  keepApart: ReadonlySet<string> = NO_KEYS
): SiblingCall[] {
  const ids = new Set(siblings.map((s) => s.id));
  const byPair = new Map<string, SiblingCall>();
  for (const s of siblings) {
    for (const call of s.calls) {
      if (!ids.has(call.toLayerId) || call.toLayerId === s.id) continue;
      const reverse = byPair.get(`${call.toLayerId}->${s.id}`);
      const apart = keepApart.has(`${s.id}->${call.toLayerId}`) || keepApart.has(`${call.toLayerId}->${s.id}`);
      if (reverse && !apart) {
        reverse.back ??= { why: call.why, weight: call.weight };
        continue;
      }
      const id = `${s.id}->${call.toLayerId}`;
      if (!byPair.has(id)) byPair.set(id, { id, from: s.id, to: call.toLayerId, why: call.why, weight: call.weight });
    }
  }
  return [...byPair.values()];
}

const NO_KEYS: ReadonlySet<string> = new Set();

/** Calls a proposal touches: never folded into a two-way arrow; the ones it adds stay out of the order. */
interface CallMarks {
  keepApart: ReadonlySet<string>;
  draft: ReadonlySet<string>;
  /** Cards the draft adds: drawn, but never where a level is guessed to start. */
  draftLayers: ReadonlySet<string>;
}

/** What the group layout sees of a sibling group: its calls, and an edge from each way in. */
function groupEdgesOf(
  siblings: readonly ArchitectureLayerNode[],
  sources: readonly EntrySource[],
  marks: CallMarks
): GroupEdge[] {
  const drawn = siblingCalls(siblings, marks.keepApart);
  const drawnIds = new Set(drawn.map((c) => c.id));
  const routedOver = (c: SiblingCall) => {
    const reverse = `${c.to}->${c.from}`;
    if (!marks.keepApart.has(c.id) || marks.draft.has(reverse)) return false;
    return !marks.keepApart.has(reverse) || c.id > reverse;
  };
  const calls: GroupEdge[] = drawn.map((c) => ({
    id: c.id,
    from: c.from,
    to: c.to,
    weight: c.weight + (c.back?.weight ?? 0),
    both: Boolean(c.back),
    // A two-way call a proposal splits: one direction stays in the layout where the folded arrow
    // was, and the other is routed over the fixed cards (when the proposal touches both, the later).
    draft: marks.draft.has(c.id) || (drawnIds.has(`${c.to}->${c.from}`) && routedOver(c))
  }));
  const real = siblings.map((s) => ({ ...s, calls: s.calls.filter((c) => !marks.draft.has(`${s.id}->${c.toLayerId}`)) }));
  const ranking: GroupEdge[] = siblingCalls(real).map((c) => ({
    id: `rank:${c.id}`,
    from: c.from,
    to: c.to,
    weight: c.weight + (c.back?.weight ?? 0),
    both: Boolean(c.back),
    rankOnly: true
  }));
  const ids = new Set(siblings.map((s) => s.id));
  const links: GroupEdge[] = sources.flatMap((s) =>
    s.targets.filter((t) => ids.has(t)).map((t) => ({ id: `${s.id}=>${t}`, from: s.id, to: t, weight: s.weight }))
  );
  return [...links, ...calls, ...ranking];
}

function gridRows(count: number, perRow: number): number {
  return Math.ceil(count / Math.max(1, perRow));
}

/** Rough height of an open layer's flow list, used when judging which shape reads best. */
const FLOWS_SECTION_GUESS = 110;

/**
 * Lays out a sibling group. The shape is chosen as if every card were closed, then kept when one
 * of them opens, so diving never reshuffles the layers around the one you opened.
 */
function layoutSiblings(
  measured: readonly Measured[],
  siblings: readonly ArchitectureLayerNode[],
  sources: readonly EntrySource[],
  maxPerRow: number,
  screen: ScreenSize | undefined,
  extra: ScreenSize,
  rtl: boolean,
  marks: CallMarks
): GroupLayout {
  const edges = groupEdgesOf(siblings, sources, marks);
  const sourceNodes: GroupNode[] = sources.map((s) => ({
    id: s.id,
    width: SOURCE_CHIP_WIDTH,
    height: SOURCE_CHIP_HEIGHT,
    source: true
  }));
  const closed = [
    ...sourceNodes,
    ...measured.map((m) => ({ id: m.layer.id, width: LAYER_CARD_WIDTH, height: LAYER_CARD_HEIGHT }))
  ];
  // The shape is chosen from the real calls (draft calls never order, rank or size a level), with
  // the same edge list as the final placement, so the group is planned once.
  const shape = layoutGroup(closed, edges, maxPerRow, screen, extra).shape;
  return layoutGroup(
    [...sourceNodes, ...measured.map((m) => ({ id: m.layer.id, width: m.width, height: m.height }))],
    edges,
    maxPerRow,
    undefined,
    undefined,
    shape,
    rtl
  );
}

/** Journeys that start in the layer come first in its list, then the rest in their own order. */
function flowsStartingFirst(layer: ArchitectureLayerNode, flowIds: readonly string[]): string[] {
  const starts = (id: string) => (startsIn(layer, id) ? 0 : 1);
  return flowIds
    .map((id, i) => ({ id, i }))
    .sort((a, b) => starts(a.id) - starts(b.id) || a.i - b.i)
    .map((f) => f.id);
}

function measure(
  layer: ArchitectureLayerNode,
  input: LayoutOptions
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
    sections: [],
    sources: []
  };
  if (!input.pathSet.has(layer.id)) return base;

  const children = layer.children.map((c) => measure(c, input));
  const sources = input.scenarioById ? entrySources(layer.children, input.scenarioById, false, input.marks.draft, input.marks.draftLayers) : [];
  const group =
    children.length > 0
      ? layoutSiblings(
          children,
          layer.children,
          sources,
          input.maxPerRow,
          input.screen,
          {
            width: OPEN_PAD * 2,
            height:
              OPEN_HEADER_HEIGHT + OPEN_PAD + (layer.flows.length > 0 ? FLOWS_SECTION_GUESS : 0)
          },
          input.rtl,
          input.marks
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
  const out: Measured = { ...base, open: true, children, group, sources };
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

  const flowIds = flowsStartingFirst(
    layer,
    input.knownFlowIds ? layer.flows.filter((f) => input.knownFlowIds!.has(f)) : layer.flows
  );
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

/**
 * The system picture when it can be drawn: only arrows and nodes that reach the layers on the map,
 * and only when at least one arrow is left (else the top level keeps its calls).
 */
function usableSystem(system: SystemPicture | undefined, layers: readonly ArchitectureLayerNode[]): SystemPicture | null {
  if (!system) return null;
  const layerIds = new Set(layers.map((l) => l.id));
  const nodeIds = new Set(system.nodes.map((n) => n.id));
  const known = (id: string) => layerIds.has(id) || nodeIds.has(id);
  const links = system.links.filter((l) => known(l.from) && known(l.to) && l.from !== l.to);
  if (links.length === 0) return null;
  const reached = new Set(links.flatMap((l) => [l.from, l.to]));
  const zoneIds = new Set(system.zones.map((z) => z.id));
  return {
    ...system,
    links,
    nodes: system.nodes.filter((n) => reached.has(n.id)).map((n) => (n.zoneId && !zoneIds.has(n.zoneId) ? { ...n, zoneId: undefined } : n))
  };
}

export function computeArchitectureLayout(input: ArchitectureLayoutInput): ArchitectureLayoutResult {
  const pathSet = new Set(input.focusPath);
  const focusId = input.focusPath.length > 0 ? input.focusPath[input.focusPath.length - 1]! : null;
  const opts: LayoutOptions = {
    allFlowsLayerIds: input.allFlowsLayerIds ?? new Set<string>(),
    maxPerRow: input.maxPerRow ?? 4,
    knownFlowIds: input.knownFlowIds,
    scenarioById: input.scenarioById,
    screen: input.screen,
    rtl: input.rtl ?? false,
    marks: {
      keepApart: input.separateCalls ?? NO_KEYS,
      draft: input.draftCalls ?? NO_KEYS,
      draftLayers: input.draftLayers ?? NO_KEYS
    },
    pathSet
  };
  const system = usableSystem(input.system, input.layers);
  // On the system picture the parts are compact boxes, like the authors': name and purpose only.
  const top = input.layers.map((l) => {
    const m = measure(l, opts);
    return system && !m.open
      ? { ...m, width: boxWidthFor(l.name, SYSTEM_CARD_CHROME, SYSTEM_CARD_WIDTH, SYSTEM_CARD_MAX_WIDTH), height: SYSTEM_CARD_HEIGHT }
      : m;
  });
  // With actors on the picture, they are the ways in; otherwise the ways in found in the code stay.
  const rootSources =
    input.scenarioById && !system?.nodes.some((n) => n.kind === "actor")
      ? entrySources(input.layers, input.scenarioById, true, opts.marks.draft, opts.marks.draftLayers)
      : [];
  // A draft's proposed calls between top-level layers keep their arrows on the picture.
  const draftRootCalls = system
    ? siblingCalls(input.layers, opts.marks.keepApart).filter((c) => opts.marks.draft.has(c.id) || opts.marks.keepApart.has(c.id))
    : [];
  // Laid out off the main thread (systemLayoutClient): until the first layout of this picture lands,
  // the map waits for it (pendingSystem), and a resize keeps the last one meanwhile.
  const requested = system
    ? systemLayoutFor({
        layers: top.map((m) => ({ id: m.layer.id, width: m.width, height: m.height, zoneId: m.layer.zoneId })),
        nodes: system.nodes,
        links: system.links,
        zones: system.zones,
        sources: rootSources.map((s) => ({ id: s.id, width: SOURCE_CHIP_WIDTH, height: SOURCE_CHIP_HEIGHT, targets: s.targets })),
        extraEdges: draftRootCalls.map((c) => ({ id: c.id, from: c.from, to: c.to })),
        screen: input.screen,
        rtl: opts.rtl
      })
    : null;
  const systemLayout = requested?.result ?? null;
  const routeOf = (id: string, points: Point[]): GroupEdgeRoute => ({
    id,
    points,
    labelAt: points[Math.floor(points.length / 2)] ?? { x: 0, y: 0 },
    back: false,
    flipped: false
  });
  const rootGroup: GroupLayout = systemLayout
    ? {
        width: systemLayout.width,
        height: systemLayout.height,
        positions: new Map(systemLayout.positions),
        // The ways in and a draft's calls are routed; the layers' own calls give way to the runtime arrows.
        routes: new Map([
          ...[...systemLayout.entryRoutes].map(([id, points]) => [id, routeOf(id, points)] as const),
          ...[...systemLayout.extraRoutes].map(([id, points]) => [id, routeOf(id, points)] as const)
        ]),
        axis: systemLayout.direction === "TB" ? "vertical" : "horizontal",
        shape: { axis: "vertical", perRank: 4, maxRanks: Number.POSITIVE_INFINITY }
      }
    : layoutSiblings(top, input.layers, rootSources, opts.maxPerRow, input.screen, { width: 0, height: 0 }, opts.rtl, opts.marks);

  const result: ArchitectureLayoutResult = {
    layers: [],
    calls: [],
    sources: [],
    entryLinks: [],
    flowChips: [],
    modules: [],
    sections: [],
    placeholders: [],
    systemNodes: [],
    systemLinks: [],
    zones: [],
    ...(system && !systemLayout ? { pendingSystem: true } : {}),
    worldBounds: { x: 0, y: 0, width: 0, height: 0 },
    focusBounds: { x: 0, y: 0, width: 0, height: 0 },
    focusId
  };

  const emitGroup = (
    measured: Measured[],
    group: GroupLayout,
    siblings: readonly ArchitectureLayerNode[],
    sources: readonly EntrySource[],
    parentId: string | null,
    ox: number,
    oy: number
  ) => {
    const at = (p: Point): Point => ({ x: p.x + ox, y: p.y + oy });
    for (const call of siblingCalls(siblings, opts.marks.keepApart)) {
      const route = group.routes.get(call.id);
      if (!route) continue;
      // A two-way call is named from the end its line starts at.
      const flipped = route.flipped && call.back;
      result.calls.push({
        id: `${parentId ?? "root"}:${call.id}`,
        fromId: flipped ? call.to : call.from,
        toId: flipped ? call.from : call.to,
        why: flipped ? call.back!.why : call.why,
        weight: call.weight + (call.back?.weight ?? 0),
        ...(call.back ? { whyBack: flipped ? call.why : call.back.why } : {}),
        both: Boolean(call.back),
        back: route.back,
        parentId,
        axis: group.axis,
        points: route.points.map(at),
        labelAt: at(route.labelAt)
      });
    }
    // Cards a draft adds are drawn, but never change which real cards say where the level starts.
    const entered = startLayers(sources, measured.filter((m) => !opts.marks.draftLayers.has(m.layer.id)).length);
    for (const source of sources) {
      const pos = group.positions.get(source.id);
      if (!pos) continue;
      result.sources.push({
        id: source.id,
        parentId,
        source,
        bounds: { x: pos.x + ox, y: pos.y + oy, width: SOURCE_CHIP_WIDTH, height: SOURCE_CHIP_HEIGHT }
      });
      for (const target of source.targets) {
        const route = group.routes.get(`${source.id}=>${target}`);
        if (!route) continue;
        result.entryLinks.push({
          id: `${parentId ?? "root"}:${source.id}=>${target}`,
          sourceId: source.id,
          toId: target,
          parentId,
          axis: group.axis,
          points: route.points.map(at),
          quiet: source.kind === "outside" || !entered.has(target)
        });
      }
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
        isFocus: m.layer.id === focusId,
        entry: entered.has(m.layer.id)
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
        emitGroup(
          m.children,
          m.group,
          m.layer.children,
          m.sources,
          m.layer.id,
          x + m.groupOffset.x,
          y + m.groupOffset.y
        );
      }
    }
  };
  // The central flow is offered right above the picture it is told on, in room kept for it.
  const flowTitle = system?.centralFlow?.title;
  const chipSpace = flowTitle ? CENTRAL_FLOW_CHIP_HEIGHT + CENTRAL_FLOW_CHIP_GAP : 0;
  emitGroup(top, rootGroup, input.layers, rootSources, null, WORLD_MARGIN, WORLD_MARGIN + chipSpace);
  if (system && systemLayout) {
    const at = (p: Point): Point => ({ x: p.x + WORLD_MARGIN, y: p.y + WORLD_MARGIN + chipSpace });
    if (flowTitle) {
      const width = Math.min(rootGroup.width, Math.max(220, Math.round(flowTitle.length * 7.4 + 64)));
      result.centralFlowChip = {
        title: flowTitle,
        bounds: {
          x: opts.rtl ? WORLD_MARGIN + rootGroup.width - width : WORLD_MARGIN,
          y: WORLD_MARGIN,
          width,
          height: CENTRAL_FLOW_CHIP_HEIGHT
        }
      };
    }
    for (const node of system.nodes) {
      const p = systemLayout.positions.get(node.id);
      const size = systemLayout.sizes.get(node.id);
      if (p && size) result.systemNodes.push({ node, bounds: { ...at(p), ...size } });
    }
    for (const link of system.links) {
      const route = systemLayout.links.get(link.id);
      if (!route) continue;
      const c = at(route.labelAt);
      result.systemLinks.push({
        link,
        points: route.points.map(at),
        labelBox: { x: c.x - route.labelWidth / 2, y: c.y - route.labelHeight / 2, width: route.labelWidth, height: route.labelHeight }
      });
    }
    for (const z of systemLayout.zones) result.zones.push({ id: z.id, name: z.name, depth: z.depth, bounds: { ...at(z.box), width: z.box.width, height: z.box.height } });
  }

  result.worldBounds = {
    x: 0,
    y: 0,
    width: rootGroup.width + WORLD_MARGIN * 2,
    height: rootGroup.height + chipSpace + WORLD_MARGIN * 2
  };
  const focus = focusId ? result.layers.find((l) => l.id === focusId) : undefined;
  // The whole system: its layers, its ways in and every arrow between them.
  result.focusBounds = focus?.bounds ?? {
    x: WORLD_MARGIN,
    y: WORLD_MARGIN,
    width: rootGroup.width,
    height: rootGroup.height + chipSpace
  };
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
  const straight = (a: Point, b: Point) => Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5;
  // Where two straight runs meet at a right angle the corner is rounded.
  const cornerCut = (i: number): number => {
    const prev = points[i - 1];
    const cur = points[i]!;
    const next = points[i + 1];
    if (!prev || !next || !straight(prev, cur) || !straight(cur, next)) return 0;
    const inLen = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    const outLen = Math.hypot(next.x - cur.x, next.y - cur.y);
    const turns = Math.abs((cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x)) > 0.5;
    return turns ? Math.min(CORNER_RADIUS, inLen / 2, outLen / 2) : 0;
  };
  const toward = (from: Point, to: Point, dist: number): Point => {
    const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    return { x: from.x + ((to.x - from.x) / len) * dist, y: from.y + ((to.y - from.y) / len) * dist };
  };
  let d = `M ${f(points[0]!.x)} ${f(points[0]!.y)}`;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const cut = cornerCut(i);
    if (straight(a, b)) {
      const end = cut > 0 ? toward(b, a, cut) : b;
      d += ` L ${f(end.x)} ${f(end.y)}`;
      if (cut > 0) {
        const after = toward(b, points[i + 1]!, cut);
        d += ` Q ${f(b.x)} ${f(b.y)} ${f(after.x)} ${f(after.y)}`;
      }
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

const CORNER_RADIUS = 10;
