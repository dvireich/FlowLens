import type * as Dagre from "@dagrejs/dagre";
import type { SystemLink, SystemNode, SystemZone } from "./types";

/**
 * Layout of the system picture: the top level drawn the way its authors draw it in a design doc.
 * Components (the top-level layers), the actors that start work, the stores and the outside
 * services are laid out in ranks along the runtime path, each zone is a frame around what runs in
 * it, and every arrow carries its label in the space reserved for it. The same layered layout the
 * authors' diagram tools use (dagre), so the picture reads like theirs.
 */

// The layout library is handed in by whoever lays pictures out (the layout worker, or the main
// thread where there is no worker), so it loads only for a map that has a system picture.
let dagre: typeof Dagre | null = null;

/** Gives the system picture its layout library. */
export function provideSystemLayoutLibrary(lib: typeof Dagre): void {
  dagre = lib;
}

/** Whether the system picture can be laid out now. */
export function systemLayoutReady(): boolean {
  return dagre !== null;
}

function dagreLib(): typeof Dagre {
  if (!dagre) throw new Error("the system picture's layout library is not loaded");
  return dagre;
}

export interface SysPoint {
  x: number;
  y: number;
}

export interface SysBox extends SysPoint {
  width: number;
  height: number;
}

export interface SystemLayoutInput {
  /** The top-level cards, closed or open, with their sizes. */
  layers: ReadonlyArray<{ id: string; width: number; height: number; zoneId?: string }>;
  nodes: readonly SystemNode[];
  links: readonly SystemLink[];
  zones: readonly SystemZone[];
  /** Ways in (when the picture has no actors): chips with arrows to the layers they enter. */
  sources: ReadonlyArray<{ id: string; width: number; height: number; targets: readonly string[] }>;
  /** Other arrows to route without letting them order the picture (a draft's proposed calls). */
  extraEdges?: ReadonlyArray<{ id: string; from: string; to: string }>;
  /** Spacing, for experiments; the defaults are what the map uses. */
  tuning?: Partial<{ nodesep: number; ranksep: number; edgesep: number; labelMax: number; ranker: string }>;
  /** The visible map area; the direction that reads largest in it is chosen. */
  screen?: { width: number; height: number };
  rtl?: boolean;
  /** Leave out the invisible edges that put actors first (a fallback when the layout refuses them). */
  noPins?: boolean;
}

export interface SystemLinkRoute {
  points: SysPoint[];
  /** Center of the label. */
  labelAt: SysPoint;
  labelWidth: number;
  labelHeight: number;
}

export interface SystemLayoutResult {
  width: number;
  height: number;
  /** Top-left corner of every layer, system node and way in. */
  positions: Map<string, SysPoint>;
  sizes: Map<string, { width: number; height: number }>;
  links: Map<string, SystemLinkRoute>;
  /** Arrows from ways in, keyed `${sourceId}=>${targetId}`. */
  entryRoutes: Map<string, SysPoint[]>;
  /** Routes of `extraEdges`, by id. */
  extraRoutes: Map<string, SysPoint[]>;
  /** Zone frames, outermost first. */
  zones: Array<{ id: string; name: string; depth: number; box: SysBox }>;
  direction: "TB" | "LR";
}

export const SYSTEM_NODE_SIZES: Record<SystemNode["kind"], { width: number; height: number }> = {
  actor: { width: 172, height: 40 },
  store: { width: 184, height: 56 },
  external: { width: 184, height: 52 }
};

/** A pointer over a node of the system picture, and the picture it was over. */
export interface SystemHover {
  id: string;
  picture: string;
}

/** The node a hover still points at: only on the picture it was made on, and only while that node is drawn. */
export function liveSystemHover(hover: SystemHover | null, picture: string, nodeIds: readonly string[]): string | null {
  return hover && hover.picture === picture && nodeIds.includes(hover.id) ? hover.id : null;
}

/** Height of a zone's caption band: half the gap between rows, which the layout keeps above a zone's first row. */
export const ZONE_CAPTION = 22;
/** How far a card's "starts here" pill or step badges rise above its top edge (`.fl-arch-entry-mark`). */
export const CARD_MARK_RISE = 11;
/** The headroom a zone keeps above its first box: the caption (top 3px, 12px text) plus a card mark beneath it. */
const ZONE_HEADROOM = 21 + CARD_MARK_RISE;

/** A box wide enough for its name on one line (within bounds), so names are read, not cut. */
export function boxWidthFor(name: string, chrome: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, name.length * 8.2 + chrome)));
}
const LABEL_CHAR = 6.9;
const LABEL_PAD_X = 14;
const LABEL_LINE = 16;
const LABEL_PAD_Y = 4;
const LABEL_MAX_WIDTH = 150;
const MAX_FIT_ZOOM = 1.15;

/** The box a label needs: one line when it fits, else two. */
export function systemLabelSize(label: string, maxWidth = LABEL_MAX_WIDTH): { width: number; height: number } {
  const oneLine = label.length * LABEL_CHAR + LABEL_PAD_X;
  if (oneLine <= maxWidth) return { width: Math.ceil(oneLine), height: LABEL_LINE + LABEL_PAD_Y };
  const lines = Math.min(3, Math.ceil(oneLine / maxWidth));
  return { width: maxWidth, height: LABEL_LINE * lines + LABEL_PAD_Y };
}

/** True when the segment a→b runs through the inside of a box (its edge is not counted). */
function segmentCrosses(a: SysPoint, b: SysPoint, box: SysBox): boolean {
  const x0 = box.x + 2;
  const x1 = box.x + box.width - 2;
  const y0 = box.y + 2;
  const y1 = box.y + box.height - 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      t0 = Math.max(t0, r);
    } else {
      if (r < t0) return false;
      t1 = Math.min(t1, r);
    }
    return true;
  };
  return clip(-dx, a.x - x0) && clip(dx, x1 - a.x) && clip(-dy, a.y - y0) && clip(dy, y1 - a.y) && t0 < t1;
}

const END_GAP = 14;
const LANE_GAP = 8;
/** The stretches of the gap beside each column that a leg already runs along, by lane. */
type Lanes = Map<string, Array<{ lo: number; hi: number; lane: number }>>;

/**
 * A route's last leg runs straight from its last bend to its box, which cuts across the other boxes
 * stacked in that box's column. When it would, the leg turns in the gap beside the column and comes
 * in head-on, the way an author routes it by hand.
 */
function clearEnd(points: SysPoint[], from: string, to: string, boxes: ReadonlyMap<string, SysBox>, direction: "TB" | "LR", lanes: Lanes): SysPoint[] {
  const target = boxes.get(to);
  if (!target || points.length < 2) return points;
  const prev = points[points.length - 2]!;
  const end = points[points.length - 1]!;
  const blocked = [...boxes].some(([id, b]) => id !== from && id !== to && segmentCrosses(prev, end, b));
  if (!blocked) return points;
  const along = direction === "LR" ? "x" : "y";
  const across = direction === "LR" ? "y" : "x";
  const length = direction === "LR" ? "width" : "height";
  const breadth = direction === "LR" ? "height" : "width";
  const start = target[along];
  const stop = target[along] + target[length];
  if (prev[along] >= start && prev[along] <= stop) return points;
  const fromBefore = prev[along] < start;
  let edge = fromBefore ? start : stop;
  for (const b of boxes.values()) {
    if (b[along] >= stop || b[along] + b[length] <= start) continue;
    edge = fromBefore ? Math.min(edge, b[along]) : Math.max(edge, b[along] + b[length]);
  }
  const room = fromBefore ? edge - prev[along] : prev[along] - edge;
  if (room <= 0) return points;
  const middle = target[across] + target[breadth] / 2;
  // Legs that turn beside the same side of a column and overlap get lanes of their own, never one trunk.
  const lo = Math.min(prev[across], middle);
  const hi = Math.max(prev[across], middle);
  const key = `${Math.round(edge)}:${fromBefore ? "before" : "after"}`;
  const taken = lanes.get(key) ?? [];
  let lane = 0;
  while (taken.some((t) => t.lane === lane && t.lo < hi + LANE_GAP && lo < t.hi + LANE_GAP)) lane += 1;
  taken.push({ lo, hi, lane });
  lanes.set(key, taken);
  const offset = Math.min(END_GAP + lane * LANE_GAP, room - 2);
  const turn = fromBefore ? edge - offset : edge + offset;
  const at = (a: number, c: number): SysPoint => (direction === "LR" ? { x: a, y: c } : { x: c, y: a });
  return [...points.slice(0, -1), ...rounded([prev, at(turn, prev[across]), at(turn, middle), at(fromBefore ? start : stop, middle)]).slice(1)];
}

/** Each inner corner of a polyline as two points close to it, so the smooth path turns tightly instead of overshooting. */
function rounded(points: SysPoint[]): SysPoint[] {
  const out = [points[0]!];
  for (let i = 1; i < points.length - 1; i += 1) {
    const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!];
    const r = Math.min(8, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    if (r < 1) continue;
    const toward = (p: SysPoint) => {
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      return { x: b.x + ((p.x - b.x) * r) / d, y: b.y + ((p.y - b.y) * r) / d };
    };
    out.push(toward(a), toward(c));
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** Both ends of a route clear of the boxes stacked beside its own. */
function clearEnds(points: SysPoint[], from: string, to: string, boxes: ReadonlyMap<string, SysBox>, direction: "TB" | "LR", lanes: Lanes): SysPoint[] {
  const leaving = clearEnd([...points].reverse(), to, from, boxes, direction, lanes).reverse();
  return clearEnd(leaving, from, to, boxes, direction, lanes);
}

function zoneDepth(zones: readonly SystemZone[], id: string): number {
  let depth = 0;
  for (let z = zones.find((x) => x.id === id); z?.parentId; z = zones.find((x) => x.id === z!.parentId)) depth += 1;
  return depth;
}

function run(input: SystemLayoutInput, direction: "TB" | "LR"): SystemLayoutResult {
  const { graphlib } = dagreLib();
  const g = new graphlib.Graph({ compound: true, multigraph: true });
  // Ranks are far enough apart for a zone's caption and padding between two of them.
  g.setGraph({
    rankdir: direction,
    nodesep: input.tuning?.nodesep ?? 28,
    ranksep: input.tuning?.ranksep ?? 2 * ZONE_CAPTION + 8,
    edgesep: input.tuning?.edgesep ?? 12,
    ...(input.tuning?.ranker ? { ranker: input.tuning.ranker } : {}),
    marginx: 0,
    marginy: 0
  });
  g.setDefaultEdgeLabel(() => ({}));
  const sizes = new Map<string, { width: number; height: number }>();
  const zoneIds = new Set(input.zones.map((z) => z.id));
  for (const z of input.zones) g.setNode(z.id, {});
  for (const z of input.zones) if (z.parentId && zoneIds.has(z.parentId)) g.setParent(z.id, z.parentId);
  const place = (id: string, width: number, height: number, zoneId?: string) => {
    sizes.set(id, { width, height });
    g.setNode(id, { width, height });
    if (zoneId && zoneIds.has(zoneId)) g.setParent(id, zoneId);
  };
  // Layers no arrow touches and no zone holds (tests, docs, tooling) are not part of the running
  // system: they wait on a shelf beneath it, so the picture starts where work starts.
  const touched = new Set<string>();
  for (const l of input.links) touched.add(l.from).add(l.to);
  for (const s of input.sources) for (const t of s.targets) touched.add(t);
  for (const e of input.extraEdges ?? []) touched.add(e.from).add(e.to);
  const shelved = input.layers.filter((l) => !touched.has(l.id) && !(l.zoneId && zoneIds.has(l.zoneId)));
  const shelvedIds = new Set(shelved.map((l) => l.id));
  for (const l of input.layers) if (!shelvedIds.has(l.id)) place(l.id, l.width, l.height, l.zoneId);
  for (const n of input.nodes) {
    const size = SYSTEM_NODE_SIZES[n.kind];
    place(n.id, boxWidthFor(n.name, 62, size.width - 24, size.width + 80), size.height, n.zoneId);
  }
  for (const s of input.sources) place(s.id, s.width, s.height);
  const known = (id: string) => sizes.has(id);
  for (const link of input.links) {
    if (!known(link.from) || !known(link.to) || link.from === link.to) continue;
    const label = systemLabelSize(link.label, input.tuning?.labelMax);
    g.setEdge(link.from, link.to, { width: label.width, height: label.height, labelpos: "c", minlen: 1, weight: 2 }, link.id);
  }
  for (const s of input.sources) {
    for (const t of s.targets) if (known(t)) g.setEdge(s.id, t, { minlen: 1, weight: 3 }, `${s.id}=>${t}`);
  }
  const extraIds = new Set<string>();
  for (const e of input.extraEdges ?? []) {
    if (!known(e.from) || !known(e.to) || e.from === e.to) continue;
    extraIds.add(e.id);
    g.setEdge(e.from, e.to, { minlen: 0, weight: 0 }, e.id);
  }
  // Who starts work comes first, as in the authors' diagrams: each actor is ranked before every
  // part that nothing but actors leads into (invisible edges, not drawn).
  const pinIds = new Set<string>();
  const actorIds = input.nodes.filter((n) => n.kind === "actor" && known(n.id)).map((n) => n.id);
  if (actorIds.length > 0 && !input.noPins) {
    const led = new Set(input.links.filter((l) => !actorIds.includes(l.from)).map((l) => l.to));
    for (const s of input.sources) for (const t of s.targets) led.add(t);
    const roots = [...sizes.keys()].filter((id) => !led.has(id) && !actorIds.includes(id) && !zoneIds.has(id));
    for (const a of actorIds) {
      for (const r of roots) {
        const id = `pin:${a}:${r}`;
        pinIds.add(id);
        g.setEdge(a, r, { minlen: 1, weight: 1 }, id);
      }
    }
  }
  dagreLib().layout(g);

  const positions = new Map<string, SysPoint>();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (b: SysBox) => {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  };
  for (const [id, size] of sizes) {
    const n = g.node(id) as { x: number; y: number };
    const box = { x: n.x - size.width / 2, y: n.y - size.height / 2, ...size };
    positions.set(id, { x: box.x, y: box.y });
    grow(box);
  }
  const links = new Map<string, SystemLinkRoute>();
  const entryRoutes = new Map<string, SysPoint[]>();
  const extraRoutes = new Map<string, SysPoint[]>();
  for (const e of g.edges()) {
    const data = g.edge(e) as { points?: SysPoint[]; x?: number; y?: number; width?: number; height?: number };
    const points = (data.points ?? []).map((p) => ({ x: p.x, y: p.y }));
    if (e.name && pinIds.has(e.name)) continue;
    if (e.name && extraIds.has(e.name)) {
      extraRoutes.set(e.name, points);
    } else if (e.name && e.name.includes("=>")) {
      entryRoutes.set(e.name, points);
    } else if (e.name) {
      const labelAt = { x: data.x ?? points[Math.floor(points.length / 2)]?.x ?? 0, y: data.y ?? points[Math.floor(points.length / 2)]?.y ?? 0 };
      links.set(e.name, { points, labelAt, labelWidth: data.width ?? 0, labelHeight: data.height ?? 0 });
      grow({ x: labelAt.x - (data.width ?? 0) / 2, y: labelAt.y - (data.height ?? 0) / 2, width: data.width ?? 0, height: data.height ?? 0 });
    }
    for (const p of points) grow({ ...p, width: 0, height: 0 });
  }

  // Zones: the cluster boxes the layout reserved, so no arrow label sits in a zone's caption band
  // (the band is half the rank gap, above the zone's first row).
  const zoneBoxes = new Map<string, SysBox>();
  for (const z of input.zones) {
    const n = g.node(z.id) as { x?: number; y?: number; width?: number; height?: number } | undefined;
    if (!n || n.width === undefined || n.height === undefined || !n.width || n.x === undefined || n.y === undefined) continue;
    const box = { x: n.x - n.width / 2, y: n.y - n.height / 2, width: n.width, height: n.height };
    zoneBoxes.set(z.id, box);
  }
  // A zone nested at its parent's top would share the parent's caption band: open a band of its own
  // by moving everything above the parent up and growing the zones around the line.
  const openBand = (atY: number, amount: number) => {
    for (const [id, p] of positions) if (p.y + sizes.get(id)!.height <= atY) positions.set(id, { x: p.x, y: p.y - amount });
    for (const box of zoneBoxes.values()) {
      if (box.y + box.height <= atY) box.y -= amount;
      else if (box.y < atY) {
        box.y -= amount;
        box.height += amount;
      }
    }
    for (const route of [...links.values()]) {
      for (const p of route.points) if (p.y < atY) p.y -= amount;
      if (route.labelAt.y < atY) route.labelAt.y -= amount;
    }
    for (const pts of [...entryRoutes.values(), ...extraRoutes.values()]) for (const p of pts) if (p.y < atY) p.y -= amount;
  };
  for (const z of [...input.zones].sort((a, b) => zoneDepth(input.zones, a.id) - zoneDepth(input.zones, b.id))) {
    const box = zoneBoxes.get(z.id);
    const parent = z.parentId ? zoneBoxes.get(z.parentId) : undefined;
    if (!box || !parent) continue;
    const gap = box.y - parent.y;
    if (gap < ZONE_CAPTION) openBand(parent.y + Math.min(0.5, gap / 2), ZONE_CAPTION - gap);
  }
  // A card's "starts here" pill or step badges rise above it: a zone's first row sits low enough
  // that they clear the caption.
  for (const z of [...input.zones].sort((a, b) => zoneDepth(input.zones, a.id) - zoneDepth(input.zones, b.id))) {
    const box = zoneBoxes.get(z.id);
    if (!box) continue;
    let top = Infinity;
    for (const [id, p] of positions) {
      const size = sizes.get(id)!;
      const inside = p.x >= box.x && p.x + size.width <= box.x + box.width && p.y >= box.y && p.y + size.height <= box.y + box.height;
      if (inside) top = Math.min(top, p.y);
    }
    if (Number.isFinite(top) && top - box.y < ZONE_HEADROOM) openBand(box.y + 0.5, ZONE_HEADROOM - (top - box.y));
  }
  const boxes = new Map([...positions].map(([id, p]) => [id, { ...p, ...sizes.get(id)! }]));
  const lanes: Lanes = new Map();
  for (const link of input.links) {
    const route = links.get(link.id);
    if (route) route.points = clearEnds(route.points, link.from, link.to, boxes, direction, lanes);
  }
  for (const s of input.sources) {
    for (const t of s.targets) {
      const pts = entryRoutes.get(`${s.id}=>${t}`);
      if (pts) entryRoutes.set(`${s.id}=>${t}`, clearEnds(pts, s.id, t, boxes, direction, lanes));
    }
  }
  minY = Infinity;
  for (const [id, p] of positions) grow({ ...p, ...sizes.get(id)! });
  for (const route of links.values()) {
    for (const p of route.points) grow({ ...p, width: 0, height: 0 });
    grow({ x: route.labelAt.x - route.labelWidth / 2, y: route.labelAt.y - route.labelHeight / 2, width: route.labelWidth, height: route.labelHeight });
  }
  for (const pts of [...entryRoutes.values(), ...extraRoutes.values()]) for (const p of pts) grow({ ...p, width: 0, height: 0 });
  for (const box of zoneBoxes.values()) grow(box);

  if (shelved.length > 0) {
    const gap = input.tuning?.ranksep ?? 2 * ZONE_CAPTION + 8;
    const empty = !Number.isFinite(minX);
    const left = empty ? 0 : minX;
    const rowWidth = Math.max(empty ? 0 : maxX - minX, ...shelved.map((l) => l.width));
    let x = left;
    let y = empty ? 0 : maxY + gap;
    let rowHeight = 0;
    for (const l of shelved) {
      if (x > left && x + l.width > left + rowWidth) {
        x = left;
        y += rowHeight + 28;
        rowHeight = 0;
      }
      sizes.set(l.id, { width: l.width, height: l.height });
      positions.set(l.id, { x, y });
      grow({ x, y, width: l.width, height: l.height });
      x += l.width + 28;
      rowHeight = Math.max(rowHeight, l.height);
    }
  }

  // Everything moved to start at 0,0; mirrored for right-to-left reading when the flow runs across.
  const mirror = input.rtl && direction === "LR";
  const width = maxX - minX;
  const height = maxY - minY;
  const shift = (p: SysPoint): SysPoint => ({ x: mirror ? width - (p.x - minX) : p.x - minX, y: p.y - minY });
  const shiftBox = (b: SysBox): SysBox => {
    const p = shift({ x: b.x, y: b.y });
    return { x: mirror ? p.x - b.width : p.x, y: p.y, width: b.width, height: b.height };
  };
  const out: SystemLayoutResult = {
    width,
    height,
    positions: new Map(
      [...positions].map(([id, p]) => {
        const size = sizes.get(id)!;
        const b = shiftBox({ ...p, ...size });
        return [id, { x: b.x, y: b.y }];
      })
    ),
    sizes,
    links: new Map([...links].map(([id, r]) => [id, { ...r, points: r.points.map(shift), labelAt: shift(r.labelAt) }])),
    entryRoutes: new Map([...entryRoutes].map(([id, pts]) => [id, pts.map(shift)])),
    extraRoutes: new Map([...extraRoutes].map(([id, pts]) => [id, pts.map(shift)])),
    zones: input.zones
      .filter((z) => zoneBoxes.has(z.id))
      .map((z) => ({ id: z.id, name: z.name, depth: zoneDepth(input.zones, z.id), box: shiftBox(zoneBoxes.get(z.id)!) }))
      .sort((a, b) => a.depth - b.depth),
    direction
  };
  return out;
}

/**
 * The layout library can refuse an unusual graph (it throws when an arrow's end falls inside its own
 * box). The picture must still draw: it is laid out again with fewer wishes, the actors-first order,
 * then a draft's extra arrows, then the zones, before the arrows themselves are given up.
 */
function safeRun(input: SystemLayoutInput, direction: "TB" | "LR"): SystemLayoutResult {
  const attempts: SystemLayoutInput[] = [
    input,
    { ...input, noPins: true },
    { ...input, noPins: true, extraEdges: [] },
    { ...input, noPins: true, extraEdges: [], zones: [] },
    { ...input, noPins: true, extraEdges: [], zones: [], links: [], sources: [] }
  ];
  let last: unknown;
  for (const attempt of attempts) {
    try {
      return run(attempt, direction);
    } catch (err) {
      last = err;
    }
  }
  throw last;
}

/**
 * Lays out the system picture, top-down like most design docs or across when that reads larger on
 * the screen the map has.
 */
export function layoutSystemPicture(input: SystemLayoutInput): SystemLayoutResult {
  // The same picture on the same screen is laid out once: a dive, a hover or a card does not redo it.
  const key = JSON.stringify([
    input.layers,
    input.nodes.map((n) => [n.id, n.kind, n.name, n.zoneId]),
    input.links.map((l) => [l.id, l.from, l.to, l.label]),
    input.zones.map((z) => [z.id, z.name, z.parentId]),
    input.sources,
    input.extraEdges,
    input.tuning,
    input.screen,
    input.rtl,
    input.noPins
  ]);
  const known = layoutCache.get(key);
  if (known) return known;
  const result = chooseDirection(input);
  layoutCache.set(key, result);
  if (layoutCache.size > MAX_CACHED_LAYOUTS) layoutCache.delete(layoutCache.keys().next().value!);
  return result;
}

const layoutCache = new Map<string, SystemLayoutResult>();
const MAX_CACHED_LAYOUTS = 8;

function chooseDirection(input: SystemLayoutInput): SystemLayoutResult {
  const down = safeRun(input, "TB");
  if (!input.screen) return down;
  const across = safeRun(input, "LR");
  const fit = (r: SystemLayoutResult) =>
    Math.min(MAX_FIT_ZOOM, input.screen!.width / Math.max(1, r.width), input.screen!.height / Math.max(1, r.height));
  // Down is how the authors usually draw it: it wins unless across reads clearly larger.
  return fit(across) > fit(down) * 1.12 ? across : down;
}

/**
 * A smooth path through every one of a route's points (a Catmull-Rom curve), so a line runs through
 * its label and its bends, the way the authors' diagram tools draw them.
 */
export function systemPathD(points: readonly SysPoint[]): string {
  if (points.length === 0) return "";
  const f = (n: number) => Math.round(n * 10) / 10;
  if (points.length < 3) return `M ${f(points[0]!.x)} ${f(points[0]!.y)} L ${f(points[points.length - 1]!.x)} ${f(points[points.length - 1]!.y)}`;
  const p = points;
  let d = `M ${f(p[0]!.x)} ${f(p[0]!.y)}`;
  for (let i = 0; i < p.length - 1; i += 1) {
    const before = p[Math.max(0, i - 1)]!;
    const from = p[i]!;
    const to = p[i + 1]!;
    const after = p[Math.min(p.length - 1, i + 2)]!;
    d += ` C ${f(from.x + (to.x - before.x) / 6)} ${f(from.y + (to.y - before.y) / 6)} ${f(to.x - (after.x - from.x) / 6)} ${f(to.y - (after.y - from.y) / 6)} ${f(to.x)} ${f(to.y)}`;
  }
  return d;
}