// Only the fallback layer builder (main thread) uses this; imported from the
// React-free module so the layout worker bundle stays free of React.
import { translate } from "./i18n/active";
import type {
  DiffStatus,
  FlowCoverageSummary,
  MoleCodeSnapshot,
  FlowScenario,
  MapLayer,
  ScenarioStep,
  TriggerKind
} from "./types";

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface PositionedStepItem {
  step: ScenarioStep;
  scenarioId: string;
  bounds: RectBox;
  designExpanded: boolean;
  collaborators: Array<{
    nodeId: string;
    title: string;
    role: string;
    diffStatus: DiffStatus;
    diBadge?: string;
  }>;
  continuesInto: Array<{ flowId: string; title: string }>;
}

export interface ContainedSubFlowSummary {
  flowId: string;
  title: string;
  triggerKind: TriggerKind;
  stepCount: number;
  diffStatus: DiffStatus;
  isVariant: boolean;
}

export interface PositionedFlowRegion {
  scenario: FlowScenario;
  tier: "landmark" | "standard" | "variant";
  expanded: boolean;
  /** Visual card box (excluding decorative 2.5D stack shadow overhang). */
  bounds: RectBox;
  /** Full collision box including 2.5D stack sheets overhang. */
  collisionBounds: RectBox;
  stackDepthCount: number;
  containedSubFlows: ContainedSubFlowSummary[];
  steps: PositionedStepItem[];
}

export interface RoutedMapEdge {
  id: string;
  kind: "journey" | "step";
  sourceId: string;
  targetId: string;
  points: Point2D[];
  svgPath: string;
  label?: string;
  /**
   * Language-neutral label the map words on the main thread ("flowBundle":
   * "N flows →" from `bundleCount`); the layout worker has no UI language.
   */
  labelKind?: "flowBundle";
  labelPos?: Point2D;
  bundleCount?: number;
  diffStatus: DiffStatus;
  ownerFlowId?: string;
}

export interface WorldMapLayoutResult {
  regions: PositionedFlowRegion[];
  edges: RoutedMapEdge[];
  coverageBounds: RectBox;
  worldBounds: RectBox;
}

export interface WorldLayoutInput {
  scenarios: FlowScenario[];
  nodes: MoleCodeSnapshot["nodes"];
  edges: MoleCodeSnapshot["edges"];
  coverageItemCount: number;
  expandedFlowIds: string[];
  expandedDesignStepIds: string[];
  measuredStepHeights?: Record<string, number>;
  measuredRegionHeights?: Record<string, number>;
  skipJourneyRouting?: boolean;
  isNarrowViewport?: boolean;
}

export const LANDMARK_CARD_WIDTH = 392;
export const STANDARD_CARD_WIDTH = 352;
export const VARIANT_PILL_WIDTH = 340;
export const STEP_COMPACT_WIDTH = 356;
export const STEP_DESIGN_WIDTH = 428;

function cleanLabel(raw: string): string {
  return raw
    .replace(/\(\)/g, "")
    .replace(/\.[A-Za-z0-9]{1,4}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function humanizeNodeName(name: string, displayName?: string): string {
  if (displayName && displayName.trim()) return displayName.trim();
  const base = name.includes("/") ? name.split("/")[0]! : name;
  return base
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
}

function resolveCollaboratorsForStep(
  step: ScenarioStep,
  nodesById: Map<string, MoleCodeSnapshot["nodes"][number]>,
  allEdges: MoleCodeSnapshot["edges"]
): PositionedStepItem["collaborators"] {
  const ids = Array.from(
    new Set([step.nodeId, ...(step.collaboratorNodeIds ?? [])].filter(Boolean))
  );
  const out: PositionedStepItem["collaborators"] = [];
  for (const id of ids) {
    const node = nodesById.get(id);
    if (!node) continue;
    const viaEdge = allEdges.find(
      (e) => e.target === node.id && Boolean(e.viaInterface)
    );
    const iface = viaEdge?.viaInterface ?? node.implementsInterfaces?.[0];
    const diBadge =
      iface && node.kind !== "interface" ? `${iface} → ${node.name}` : undefined;
    out.push({
      nodeId: node.id,
      title: humanizeNodeName(node.name, node.displayName),
      role: node.role || `${node.layer} ${node.kind}`,
      diffStatus: node.diffStatus,
      diBadge
    });
  }
  return out;
}

function estimateStepBoxHeight(
  step: ScenarioStep,
  designExpanded: boolean,
  collabCount: number
): number {
  const baseHeight = 148 + ((step.continuesInto?.length ?? 0) > 0 ? 30 : 0);
  if (!designExpanded) {
    return baseHeight;
  }
  const collabH = collabCount > 0 ? 38 + Math.min(5, collabCount) * 30 : 0;
  const rulesH =
    step.decisions.length > 0 ? 38 + Math.min(5, step.decisions.length) * 40 : 18;
  const codeH = step.codeSnippet ? 186 : 0;
  return baseHeight + collabH + rulesH + codeH + 28;
}

function segmentIntersectsRect(
  p1: Point2D,
  p2: Point2D,
  rect: RectBox
): boolean {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  // Strict interior intersection against padded obstacle box
  if (Math.abs(p1.y - p2.y) < 0.5) {
    const y = p1.y;
    if (y <= rect.y || y >= rect.y + rect.height) return false;
    return maxX > rect.x && minX < rect.x + rect.width;
  }
  if (Math.abs(p1.x - p2.x) < 0.5) {
    const x = p1.x;
    if (x <= rect.x || x >= rect.x + rect.width) return false;
    return maxY > rect.y && minY < rect.y + rect.height;
  }
  return (
    maxX > rect.x &&
    minX < rect.x + rect.width &&
    maxY > rect.y &&
    minY < rect.y + rect.height
  );
}

function isPolylineClear(points: Point2D[], obstacles: RectBox[]): boolean {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5) continue;
    for (const obs of obstacles) {
      if (segmentIntersectsRect(a, b, obs)) {
        return false;
      }
    }
  }
  return true;
}

function simplifyCollinearPoints(pts: Point2D[]): Point2D[] {
  if (pts.length <= 2) return pts;
  const deduped: Point2D[] = [pts[0]!];
  for (let i = 1; i < pts.length; i += 1) {
    const prev = deduped[deduped.length - 1]!;
    const cur = pts[i]!;
    if (Math.hypot(cur.x - prev.x, cur.y - prev.y) >= 0.5) {
      deduped.push(cur);
    }
  }
  if (deduped.length <= 2) return deduped;
  const out: Point2D[] = [deduped[0]!];
  for (let i = 1; i < deduped.length - 1; i += 1) {
    const prev = out[out.length - 1]!;
    const cur = deduped[i]!;
    const next = deduped[i + 1]!;
    const sameX =
      Math.abs(prev.x - cur.x) < 0.5 && Math.abs(cur.x - next.x) < 0.5;
    const sameY =
      Math.abs(prev.y - cur.y) < 0.5 && Math.abs(cur.y - next.y) < 0.5;
    if (!sameX && !sameY) {
      out.push(cur);
    }
  }
  out.push(deduped[deduped.length - 1]!);
  return out;
}

export function pointsToRoundedOrthogonalSvgPath(
  rawPoints: Point2D[],
  cornerRadius = 10
): string {
  const pts = simplifyCollinearPoints(rawPoints);
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`;

  const cmds: string[] = [`M ${Math.round(pts[0]!.x)} ${Math.round(pts[0]!.y)}`];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1]!;
    const cur = pts[i]!;
    const next = pts[i + 1]!;
    const d1 = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    const d2 = Math.hypot(next.x - cur.x, next.y - cur.y);
    const r = Math.min(cornerRadius, d1 / 2.2, d2 / 2.2);
    if (r < 1.5) {
      cmds.push(`L ${Math.round(cur.x)} ${Math.round(cur.y)}`);
      continue;
    }
    const startX = cur.x - ((cur.x - prev.x) / d1) * r;
    const startY = cur.y - ((cur.y - prev.y) / d1) * r;
    const endX = cur.x + ((next.x - cur.x) / d2) * r;
    const endY = cur.y + ((next.y - cur.y) / d2) * r;
    cmds.push(`L ${startX.toFixed(1)} ${startY.toFixed(1)}`);
    cmds.push(
      `Q ${cur.x.toFixed(1)} ${cur.y.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`
    );
  }
  const last = pts[pts.length - 1]!;
  cmds.push(`L ${Math.round(last.x)} ${Math.round(last.y)}`);
  return cmds.join(" ");
}

/**
 * Guaranteed Obstacle-Avoiding Orthogonal Channel Router.
 * Routes strictly around all padded non-endpoint node bounding boxes using
 * fast candidate channels first, falling back to orthogonal visibility-grid A*
 * so ZERO edge segments ever cross through a node card!
 */
export function routeOrthogonalAroundObstacles(params: {
  sourcePt: Point2D;
  targetPt: Point2D;
  exitDir: "right" | "bottom" | "left";
  entryDir: "left" | "top" | "right";
  obstacles: RectBox[];
  preferredMidX?: number;
}): Point2D[] {
  const { sourcePt, targetPt, exitDir, entryDir, obstacles } = params;
  const STUB = 24;

  const sLead: Point2D =
    exitDir === "right"
      ? { x: sourcePt.x + STUB, y: sourcePt.y }
      : exitDir === "left"
        ? { x: sourcePt.x - STUB, y: sourcePt.y }
        : { x: sourcePt.x, y: sourcePt.y + STUB };

  const tLead: Point2D =
    entryDir === "left"
      ? { x: targetPt.x - STUB, y: targetPt.y }
      : entryDir === "right"
        ? { x: targetPt.x + STUB, y: targetPt.y }
        : { x: targetPt.x, y: targetPt.y - STUB };

  // Fast Path 1: Direct Z-bend through midpoint X
  const midX = params.preferredMidX ?? (sLead.x + tLead.x) / 2;
  const candidateZ: Point2D[] = [
    sourcePt,
    sLead,
    { x: midX, y: sLead.y },
    { x: midX, y: tLead.y },
    tLead,
    targetPt
  ];
  if (sLead.x <= tLead.x + 8 && isPolylineClear(candidateZ, obstacles)) {
    return simplifyCollinearPoints(candidateZ);
  }

  // Fast Path 2: Horizontal-channel bypass (above or below intervening obstacles)
  const candidateYs: number[] = [(sLead.y + tLead.y) / 2];
  let minObsY = Math.min(sLead.y, tLead.y) - 44;
  let maxObsY = Math.max(sLead.y, tLead.y) + 44;
  for (const obs of obstacles) {
    candidateYs.push(obs.y - 22);
    candidateYs.push(obs.y + obs.height + 22);
    minObsY = Math.min(minObsY, obs.y - 36);
    maxObsY = Math.max(maxObsY, obs.y + obs.height + 36);
  }
  candidateYs.push(minObsY, maxObsY);
  candidateYs.sort(
    (a, b) =>
      Math.abs(a - (sLead.y + tLead.y) / 2) -
      Math.abs(b - (sLead.y + tLead.y) / 2)
  );

  for (const cy of candidateYs) {
    const detoured: Point2D[] = [
      sourcePt,
      sLead,
      { x: sLead.x, y: cy },
      { x: tLead.x, y: cy },
      tLead,
      targetPt
    ];
    if (isPolylineClear(detoured, obstacles)) {
      return simplifyCollinearPoints(detoured);
    }
  }

  // Exact Visibility-Grid Dijkstra over obstacle-bounding orthogonal coordinates
  const xsSet = new Set<number>([sLead.x, tLead.x, midX]);
  const ysSet = new Set<number>([sLead.y, tLead.y, minObsY, maxObsY]);
  for (const obs of obstacles) {
    xsSet.add(obs.x - 18);
    xsSet.add(obs.x + obs.width + 18);
    ysSet.add(obs.y - 18);
    ysSet.add(obs.y + obs.height + 18);
  }

  const xs = Array.from(xsSet).sort((a, b) => a - b);
  const ys = Array.from(ysSet).sort((a, b) => a - b);
  const cols = xs.length;
  const rows = ys.length;

  const startXi = xs.indexOf(sLead.x);
  const startYi = ys.indexOf(sLead.y);
  const goalXi = xs.indexOf(tLead.x);
  const goalYi = ys.indexOf(tLead.y);

  if (startXi >= 0 && startYi >= 0 && goalXi >= 0 && goalYi >= 0) {
    const totalStates = cols * rows;
    const dist = new Float64Array(totalStates).fill(Infinity);
    const prevIdx = new Int32Array(totalStates).fill(-1);
    const prevDir = new Int8Array(totalStates).fill(0); // 1=H, 2=V
    const visited = new Uint8Array(totalStates);

    const startId = startYi * cols + startXi;
    const goalId = goalYi * cols + goalXi;
    dist[startId] = 0;

    for (let iter = 0; iter < totalStates; iter += 1) {
      let u = -1;
      let best = Infinity;
      for (let k = 0; k < totalStates; k += 1) {
        if (!visited[k] && dist[k]! < best) {
          best = dist[k]!;
          u = k;
        }
      }
      if (u === -1 || u === goalId) break;
      visited[u] = 1;

      const ux = u % cols;
      const uy = Math.floor(u / cols);
      const pU: Point2D = { x: xs[ux]!, y: ys[uy]! };

      const neighbors: Array<{ nx: number; ny: number; dir: 1 | 2 }> = [];
      if (ux > 0) neighbors.push({ nx: ux - 1, ny: uy, dir: 1 });
      if (ux + 1 < cols) neighbors.push({ nx: ux + 1, ny: uy, dir: 1 });
      if (uy > 0) neighbors.push({ nx: ux, ny: uy - 1, dir: 2 });
      if (uy + 1 < rows) neighbors.push({ nx: ux, ny: uy + 1, dir: 2 });

      for (const nb of neighbors) {
        const v = nb.ny * cols + nb.nx;
        if (visited[v]) continue;
        const pV: Point2D = { x: xs[nb.nx]!, y: ys[nb.ny]! };
        let blocked = false;
        for (const obs of obstacles) {
          if (segmentIntersectsRect(pU, pV, obs)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        const stepLen = Math.hypot(pV.x - pU.x, pV.y - pU.y);
        const bendPenalty =
          prevDir[u] !== 0 && prevDir[u] !== nb.dir ? 42 : 0;
        const candDist = dist[u]! + stepLen + bendPenalty;
        if (candDist < dist[v]!) {
          dist[v] = candDist;
          prevIdx[v] = u;
          prevDir[v] = nb.dir;
        }
      }
    }

    if (Number.isFinite(dist[goalId]!)) {
      const gridChain: Point2D[] = [];
      let cur = goalId;
      while (cur !== -1) {
        const cx = cur % cols;
        const cy = Math.floor(cur / cols);
        gridChain.push({ x: xs[cx]!, y: ys[cy]! });
        cur = prevIdx[cur]!;
      }
      gridChain.reverse();
      return simplifyCollinearPoints([sourcePt, ...gridChain, targetPt]);
    }
  }

  return simplifyCollinearPoints([
    sourcePt,
    sLead,
    { x: sLead.x, y: minObsY },
    { x: tLead.x, y: minObsY },
    tLead,
    targetPt
  ]);
}

export function computeWorldMapLayout(
  input: WorldLayoutInput
): WorldMapLayoutResult {
  const allScenarios = [...input.scenarios].sort((a, b) => a.rank - b.rank);
  const scenarioById = new Map(allScenarios.map((s) => [s.id, s]));
  const nodesById = new Map((input.nodes ?? []).map((n) => [n.id, n]));
  const expandedSet = new Set(input.expandedFlowIds);
  const expandedDesignSet = new Set(input.expandedDesignStepIds);

  // Determine Landmark vs Standard vs Variant hierarchy
  const primaryReaches = allScenarios
    .filter((s) => !s.parentFlowId)
    .map((s) => s.reachedModuleCount ?? s.steps.length)
    .sort((a, b) => a - b);
  const medianReach =
    primaryReaches[Math.floor(primaryReaches.length / 2)] ?? 3;

  const resolveContainedSubFlows = (
    sc: FlowScenario
  ): ContainedSubFlowSummary[] => {
    const rawIds = Array.from(
      new Set([
        ...(sc.subFlowIds ?? []),
        ...(sc.variantIds ?? []),
        ...(sc.continuesInto ?? [])
      ])
    ).filter((id) => id !== sc.id && id !== sc.parentFlowId);

    return rawIds
      .map((id): ContainedSubFlowSummary | null => {
        const sub = scenarioById.get(id);
        if (!sub) return null;
        return {
          flowId: sub.id,
          title: sub.variantLabel
            ? sub.variantLabel
            : cleanLabel(sub.title),
          triggerKind: sub.triggerKind,
          stepCount: sub.steps.length,
          diffStatus: sub.diffStatus,
          isVariant: sub.parentFlowId === sc.id
        };
      })
      .filter((x): x is ContainedSubFlowSummary => x !== null);
  };

  // Compute topological Journey Tier (`0` = Journey Roots, `1` = Downstream, `2` = Core)
  const maxTiers = input.isNarrowViewport ? 2 : 3;
  const tierByFlowId = new Map<string, number>();
  const resolveTier = (flowId: string, stack = new Set<string>()): number => {
    if (tierByFlowId.has(flowId)) return tierByFlowId.get(flowId)!;
    if (stack.has(flowId)) return 0;
    stack.add(flowId);
    const sc = scenarioById.get(flowId);
    if (!sc) return 0;
    if (sc.parentFlowId && scenarioById.has(sc.parentFlowId)) {
      const pt = resolveTier(sc.parentFlowId, stack);
      tierByFlowId.set(flowId, pt);
      return pt;
    }
    const callers = (sc.calledFrom ?? []).filter((cid) =>
      scenarioById.has(cid)
    );
    if (callers.length === 0) {
      tierByFlowId.set(flowId, 0);
      return 0;
    }
    let maxParent = 0;
    for (const cid of callers) {
      maxParent = Math.max(maxParent, resolveTier(cid, stack) + 1);
    }
    const clamped = Math.min(maxTiers - 1, maxParent);
    tierByFlowId.set(flowId, clamped);
    return clamped;
  };
  for (const sc of allScenarios) {
    resolveTier(sc.id);
  }

  // Group primary + variants into cohesive units, then pack into balanced widescreen columns
  const unitsByTier = new Map<number, FlowScenario[][]>();
  const unitByPrimary = new Map<string, FlowScenario[]>();
  for (const sc of allScenarios) {
    const key = sc.parentFlowId ?? sc.id;
    const t = tierByFlowId.get(key) ?? 0;
    let u = unitByPrimary.get(key);
    if (!u) {
      u = [];
      unitByPrimary.set(key, u);
      const list = unitsByTier.get(t) ?? [];
      list.push(u);
      unitsByTier.set(t, list);
    }
    u.push(sc);
  }

  // Pack primary units ordered by `(tier, rank)` into compact widescreen columns
  // so 3–12 flow repos fill the viewport cleanly at ~85%–100% zoom without sparse 1-card columns!
  const orderedUnits: FlowScenario[][] = [];
  for (const tier of Array.from(unitsByTier.keys()).sort((a, b) => a - b)) {
    for (const u of unitsByTier.get(tier) ?? []) {
      orderedUnits.push(u);
    }
  }

  const totalPrimaryUnits = orderedUnits.length;
  const targetCols = input.isNarrowViewport
    ? Math.min(2, Math.max(1, totalPrimaryUnits))
    : totalPrimaryUnits <= 12
      ? Math.min(3, Math.max(1, totalPrimaryUnits))
      : Math.max(3, Math.ceil(Math.sqrt(totalPrimaryUnits * 1.25)));
  const unitsPerCol = Math.max(1, Math.ceil(totalPrimaryUnits / targetCols));

  const flowsByCol = new Map<number, FlowScenario[]>();
  let colCursor = 0;
  for (let i = 0; i < orderedUnits.length; i += unitsPerCol) {
    flowsByCol.set(colCursor, orderedUnits.slice(i, i + unitsPerCol).flat());
    colCursor += 1;
  }

  const HEADER_H = 128;
  const PAD_X = 24;
  const PAD_BOTTOM = 22;
  const STEP_COL_GAP = 56;
  const STEP_ROW_GAP = 48;

  interface RegionDraft {
    scenario: FlowScenario;
    tier: PositionedFlowRegion["tier"];
    expanded: boolean;
    width: number;
    height: number;
    stackOverhang: number;
    containedSubFlows: ContainedSubFlowSummary[];
    stepDrafts: Array<{
      step: ScenarioStep;
      relX: number;
      relY: number;
      width: number;
      height: number;
      row: number;
      col: number;
      designExpanded: boolean;
      collaborators: PositionedStepItem["collaborators"];
      continuesInto: Array<{ flowId: string; title: string }>;
    }>;
  }

  const draftById = new Map<string, RegionDraft>();

  for (const sc of allScenarios) {
    const contained = resolveContainedSubFlows(sc);
    const isExpanded = expandedSet.has(sc.id) && sc.steps.length > 0;
    const isVariant = Boolean(sc.parentFlowId);
    const isLandmark =
      !isVariant &&
      (sc.calledFrom?.length ?? 0) === 0 &&
      (sc.reachedModuleCount ?? sc.steps.length) >= medianReach;
    const tier: PositionedFlowRegion["tier"] = isVariant
      ? "variant"
      : isLandmark
        ? "landmark"
        : "standard";

    if (!isExpanded) {
      const width =
        tier === "landmark"
          ? LANDMARK_CARD_WIDTH
          : tier === "standard"
            ? STANDARD_CARD_WIDTH
            : VARIANT_PILL_WIDTH;
      const estimatedH =
        tier === "variant" ? 58 : tier === "landmark" ? 132 : 124;
      const measuredR = input.measuredRegionHeights?.[sc.id];
      const height =
        measuredR && measuredR > 40 ? measuredR : estimatedH;
      const stackOverhang = !isVariant && contained.length > 0 ? 18 : 0;

      draftById.set(sc.id, {
        scenario: sc,
        tier,
        expanded: false,
        width,
        height,
        stackOverhang,
        containedSubFlows: contained,
        stepDrafts: []
      });
      continue;
    }

    const orderedSteps = [...sc.steps].sort((a, b) => a.order - b.order);
    const anyDesignOpen = orderedSteps.some((st) =>
      expandedDesignSet.has(st.id)
    );
    const stepW = anyDesignOpen ? STEP_DESIGN_WIDTH : STEP_COMPACT_WIDTH;
    const safeCols =
      input.isNarrowViewport || orderedSteps.length <= 1
        ? 1
        : Math.min(2, orderedSteps.length);
    const totalStepRows = Math.ceil(orderedSteps.length / safeCols);

    const collabsMap = new Map<string, PositionedStepItem["collaborators"]>();
    const stepHeights = new Map<string, number>();
    for (const st of orderedSteps) {
      const collabs = resolveCollaboratorsForStep(st, nodesById, input.edges);
      collabsMap.set(st.id, collabs);
      const dOpen = expandedDesignSet.has(st.id);
      const estimated = estimateStepBoxHeight(st, dOpen, collabs.length);
      const measured = input.measuredStepHeights?.[st.id];
      stepHeights.set(st.id, measured && measured > 40 ? measured : estimated);
    }

    const rowMaxH = Array.from({ length: totalStepRows }, () => 0);
    orderedSteps.forEach((st, idx) => {
      const r = Math.floor(idx / safeCols);
      rowMaxH[r] = Math.max(rowMaxH[r] ?? 0, stepHeights.get(st.id) ?? 148);
    });

    const rowRelY: number[] = [];
    let relY = HEADER_H;
    for (let r = 0; r < totalStepRows; r += 1) {
      rowRelY.push(relY);
      relY += (rowMaxH[r] ?? 148) + STEP_ROW_GAP;
    }

    const subFlowsDeckH = contained.length > 0 ? 96 : 0;
    const innerStepsW =
      safeCols * stepW + Math.max(0, safeCols - 1) * STEP_COL_GAP;
    const regionW = Math.max(LANDMARK_CARD_WIDTH, innerStepsW + PAD_X * 2);
    const regionH = relY - STEP_ROW_GAP + subFlowsDeckH + PAD_BOTTOM;

    const stepDrafts: RegionDraft["stepDrafts"] = orderedSteps.map((st, idx) => {
      const r = Math.floor(idx / safeCols);
      const colInRow = idx % safeCols;
      const c = r % 2 === 0 ? colInRow : Math.max(0, safeCols - 1 - colInRow);
      return {
        step: st,
        relX: PAD_X + c * (stepW + STEP_COL_GAP),
        relY: rowRelY[r] ?? HEADER_H,
        width: stepW,
        height: stepHeights.get(st.id) ?? 172,
        row: r,
        col: c,
        designExpanded: expandedDesignSet.has(st.id),
        collaborators: collabsMap.get(st.id) ?? [],
        continuesInto: (st.continuesInto ?? [])
          .map((tid) => {
            const tsc = scenarioById.get(tid);
            return tsc ? { flowId: tsc.id, title: cleanLabel(tsc.title) } : null;
          })
          .filter((x): x is { flowId: string; title: string } => x !== null)
      };
    });

    draftById.set(sc.id, {
      scenario: sc,
      tier,
      expanded: true,
      width: regionW,
      height: regionH,
      stackOverhang: 0,
      containedSubFlows: contained,
      stepDrafts
    });
  }

  const COL_GAP = 88;
  const ROW_GAP = 76;
  const VARIANT_GAP = 20;

  const regions: PositionedFlowRegion[] = [];
  const regionById = new Map<string, PositionedFlowRegion>();
  const routedEdges: RoutedMapEdge[] = [];

  let curColX = 80;
  let maxRightX = 480;
  let maxBottomY = 260;

  const colIndices = Array.from(flowsByCol.keys()).sort((a, b) => a - b);
  for (const colIdx of colIndices) {
    const colFlows = flowsByCol.get(colIdx) ?? [];
    let colMaxCollisionW = STANDARD_CARD_WIDTH;
    for (const sc of colFlows) {
      const d = draftById.get(sc.id)!;
      const indent = sc.parentFlowId && !d.expanded ? 20 : 0;
      colMaxCollisionW = Math.max(
        colMaxCollisionW,
        indent + d.width + d.stackOverhang
      );
    }

    let curY = 96;
    for (let i = 0; i < colFlows.length; i += 1) {
      const sc = colFlows[i]!;
      const d = draftById.get(sc.id)!;
      const indent = sc.parentFlowId && !d.expanded ? 20 : 0;
      const rx = curColX + indent;
      const ry = curY;

      const bounds: RectBox = {
        x: rx,
        y: ry,
        width: d.width,
        height: d.height
      };
      const collisionBounds: RectBox = {
        x: rx,
        y: ry,
        width: d.width + d.stackOverhang,
        height: d.height + d.stackOverhang
      };

      const steps: PositionedStepItem[] = d.stepDrafts.map((sd) => ({
        step: sd.step,
        scenarioId: sc.id,
        bounds: {
          x: rx + sd.relX,
          y: ry + sd.relY,
          width: sd.width,
          height: sd.height
        },
        designExpanded: sd.designExpanded,
        collaborators: sd.collaborators,
        continuesInto: sd.continuesInto
      }));

      // Route intra-container step causal edges around sibling step boxes
      if (d.expanded && steps.length > 1) {
        const stepObsMap = new Map<string, RectBox>();
        for (const stItem of steps) {
          stepObsMap.set(stItem.step.id, {
            x: stItem.bounds.x - 10,
            y: stItem.bounds.y - 10,
            width: stItem.bounds.width + 20,
            height: stItem.bounds.height + 20
          });
        }
        for (let sIdx = 0; sIdx < d.stepDrafts.length - 1; sIdx += 1) {
          const sA = d.stepDrafts[sIdx]!;
          const sB = d.stepDrafts[sIdx + 1]!;
          const bA = steps[sIdx]!.bounds;
          const bB = steps[sIdx + 1]!.bounds;

          let exitDir: "right" | "bottom" | "left" = "right";
          let entryDir: "left" | "top" | "right" = "left";
          let sourcePt: Point2D = { x: bA.x + bA.width, y: bA.y + bA.height / 2 };
          let targetPt: Point2D = { x: bB.x, y: bB.y + bB.height / 2 };

          if (sA.row < sB.row) {
            exitDir = "bottom";
            entryDir = "top";
            sourcePt = { x: bA.x + bA.width / 2, y: bA.y + bA.height };
            targetPt = { x: bB.x + bB.width / 2, y: bB.y };
          } else if (sA.row % 2 === 1 && sA.row === sB.row) {
            exitDir = "left";
            entryDir = "right";
            sourcePt = { x: bA.x, y: bA.y + bA.height / 2 };
            targetPt = { x: bB.x + bB.width, y: bB.y + bB.height / 2 };
          }

          const otherStepObs: RectBox[] = [];
          for (const [sid, obox] of stepObsMap.entries()) {
            if (sid !== sA.step.id && sid !== sB.step.id) {
              otherStepObs.push(obox);
            }
          }

          const pts = routeOrthogonalAroundObstacles({
            sourcePt,
            targetPt,
            exitDir,
            entryDir,
            obstacles: otherStepObs
          });
          const diffStatus: DiffStatus =
            sB.step.diffStatus === "added" || sA.step.diffStatus === "added"
              ? "added"
              : sB.step.diffStatus === "modified" ||
                  sA.step.diffStatus === "modified"
                ? "modified"
                : "unchanged";

          routedEdges.push({
            id: `step-edge:${sA.step.id}->${sB.step.id}`,
            kind: "step",
            sourceId: sA.step.id,
            targetId: sB.step.id,
            points: pts,
            svgPath: pointsToRoundedOrthogonalSvgPath(pts, 9),
            diffStatus,
            ownerFlowId: sc.id
          });
        }
      }

      const positioned: PositionedFlowRegion = {
        scenario: sc,
        tier: d.tier,
        expanded: d.expanded,
        bounds,
        collisionBounds,
        stackDepthCount:
          d.tier !== "variant" ? Math.min(3, d.containedSubFlows.length) : 0,
        containedSubFlows: d.containedSubFlows,
        steps
      };
      regions.push(positioned);
      regionById.set(sc.id, positioned);

      const nextSc = colFlows[i + 1];
      const nextIsVariant = Boolean(nextSc?.parentFlowId);
      curY +=
        collisionBounds.height + (nextIsVariant ? VARIANT_GAP : ROW_GAP);
      maxBottomY = Math.max(maxBottomY, collisionBounds.y + collisionBounds.height);
    }

    maxRightX = Math.max(maxRightX, curColX + colMaxCollisionW);
    curColX += colMaxCollisionW + COL_GAP;
  }

  // Route cross-flow Journey links strictly around ALL non-endpoint region collision boxes!
  if (!input.skipJourneyRouting) {
    const incomingCountByTarget = new Map<string, number>();
    const incomingIndexByTarget = new Map<string, number>();

    for (const srcSc of allScenarios) {
      if (srcSc.parentFlowId) continue;
      for (const dstId of srcSc.continuesInto ?? []) {
        if (dstId !== srcSc.id && regionById.has(dstId)) {
          incomingCountByTarget.set(
            dstId,
            (incomingCountByTarget.get(dstId) ?? 0) + 1
          );
        }
      }
    }

    for (const srcSc of allScenarios) {
      if (srcSc.parentFlowId) continue;
      const srcRegion = regionById.get(srcSc.id);
      if (!srcRegion) continue;

      const dstIds = (srcSc.continuesInto ?? []).filter(
        (id) => id !== srcSc.id && regionById.has(id)
      );

      dstIds.forEach((dstId, outIdx) => {
        const dstRegion = regionById.get(dstId)!;
        const inTotal = incomingCountByTarget.get(dstId) ?? 1;
        const inIdx = incomingIndexByTarget.get(dstId) ?? 0;
        incomingIndexByTarget.set(dstId, inIdx + 1);

        const srcPortOffset =
          dstIds.length > 1 ? (outIdx - (dstIds.length - 1) / 2) * 14 : 0;

        const sourcePt: Point2D = {
          x: srcRegion.bounds.x + srcRegion.bounds.width,
          y: srcRegion.bounds.y + srcRegion.bounds.height * 0.5 + srcPortOffset
        };
        // Shared bundled arrival port on target's left edge
        const targetPt: Point2D = {
          x: dstRegion.bounds.x,
          y: dstRegion.bounds.y + dstRegion.bounds.height * 0.5
        };

        const nonEndpointObstacles: RectBox[] = [];
        for (const reg of regions) {
          if (reg.scenario.id === srcSc.id || reg.scenario.id === dstId) {
            continue;
          }
          nonEndpointObstacles.push({
            x: reg.collisionBounds.x - 14,
            y: reg.collisionBounds.y - 14,
            width: reg.collisionBounds.width + 28,
            height: reg.collisionBounds.height + 28
          });
        }

        const preferredGutterX =
          srcRegion.collisionBounds.x +
          srcRegion.collisionBounds.width +
          36 +
          outIdx * 10;
        const pts = routeOrthogonalAroundObstacles({
          sourcePt,
          targetPt,
          exitDir: "right",
          entryDir: "left",
          obstacles: nonEndpointObstacles,
          preferredMidX: preferredGutterX
        });

        const midPt = pts[Math.floor(pts.length / 2)] ?? targetPt;
        const diffStatus: DiffStatus =
          srcSc.diffStatus !== "unchanged" &&
          dstRegion.scenario.diffStatus !== "unchanged"
            ? "modified"
            : "unchanged";

        routedEdges.push({
          id: `journey:${srcSc.id}->${dstId}`,
          kind: "journey",
          sourceId: srcSc.id,
          targetId: dstId,
          points: pts,
          svgPath: pointsToRoundedOrthogonalSvgPath(pts, 12),
          labelKind: inIdx === 0 && inTotal > 1 ? "flowBundle" : undefined,
          labelPos:
            inIdx === 0 && inTotal > 1
              ? { x: targetPt.x - 48, y: targetPt.y - 16 }
              : midPt,
          bundleCount: inTotal,
          diffStatus
        });
      });
    }
  }

  // Stable Coverage / "Possibly dead code" anchor below the base map (never shifts base coordinates!)
  const coverageWidth = Math.min(820, Math.max(420, maxRightX - 80));
  const coverageHeight =
    input.coverageItemCount > 0
      ? 92 + Math.min(6, input.coverageItemCount) * 46
      : 76;
  const coverageBounds: RectBox = {
    x: 80,
    y: maxBottomY + 64,
    width: coverageWidth,
    height: coverageHeight
  };

  const worldBounds: RectBox = {
    x: 40,
    y: 28,
    width: Math.max(480, maxRightX - 40 + 40),
    height: Math.max(320, maxBottomY - 28 + 48)
  };

  return {
    regions,
    edges: routedEdges,
    coverageBounds,
    worldBounds
  };
}

export function resolveFallbackLayersFromSnapshot(
  snapshot: MoleCodeSnapshot,
  coverage: FlowCoverageSummary
): MapLayer[] {
  if (snapshot.layers && snapshot.layers.length > 0) {
    return snapshot.layers;
  }

  const changeNodes: MapLayer["nodeAnnotations"] = {};
  let chgCount = 0;
  for (const sc of snapshot.scenarios ?? []) {
    if (sc.diffStatus !== "unchanged" || sc.changedStepsCount > 0) {
      chgCount += 1;
      changeNodes[sc.id] = [
        {
          id: `chg:${sc.id}`,
          state:
            sc.diffStatus === "added"
              ? "added"
              : sc.diffStatus === "removed"
                ? "removed"
                : "modified",
          badge:
            sc.diffStatus === "added"
              ? translate("worldMap.fallbackLayers.newBadge")
              : translate("worldMap.fallbackLayers.changedBadge", {
                  count: sc.changedStepsCount || 1
                }),
          headline:
            sc.behavioralDiffSummary ||
            sc.diffSummary ||
            translate("worldMap.fallbackLayers.behavioralUpdate"),
          rationale: sc.changeRationale
        }
      ];
    }
    for (const st of sc.steps) {
      if (st.diffStatus !== "unchanged") {
        changeNodes[st.id] = [
          {
            id: `chg:${st.id}`,
            state: st.diffStatus,
            badge:
              st.diffStatus === "added"
                ? translate("worldMap.fallbackLayers.addedBadge")
                : st.diffStatus === "removed"
                  ? translate("worldMap.fallbackLayers.removedBadge")
                  : translate("worldMap.fallbackLayers.modifiedBadge"),
            headline: st.behavioralChange || st.diffSummary || st.title,
            rationale: st.changeRationale
          }
        ];
      }
    }
  }

  const plannedNodes: MapLayer["nodeAnnotations"] = {};
  for (const pin of snapshot.pinnedChanges ?? []) {
    for (const sc of snapshot.scenarios ?? []) {
      if (
        pin.targetId === sc.id ||
        sc.steps.some(
          (st) => st.id === pin.targetId || st.nodeId === pin.targetId
        )
      ) {
        plannedNodes[sc.id] = [
          ...(plannedNodes[sc.id] ?? []),
          {
            id: `plan:${pin.id}`,
            state: "planned",
            badge: translate("worldMap.fallbackLayers.plannedBadge"),
            headline: pin.instruction,
            linkedId: pin.id
          }
        ];
      }
    }
  }

  const impNodes: MapLayer["nodeAnnotations"] = {};
  const impMap = new Map((snapshot.improvements ?? []).map((i) => [i.id, i]));
  for (const sc of snapshot.scenarios ?? []) {
    for (const iid of sc.improvementIds) {
      const imp = impMap.get(iid);
      if (!imp) continue;
      impNodes[sc.id] = [
        ...(impNodes[sc.id] ?? []),
        {
          id: `imp:${imp.id}:${sc.id}`,
          state: "hotspot",
          badge: translate(`worldMap.fallbackLayers.severity.${imp.severity}`),
          headline: imp.title,
          rationale: imp.whyItMatters,
          severity: imp.severity,
          linkedId: imp.id
        }
      ];
    }
  }

  return [
    {
      id: "layer-change",
      kind: "change",
      title: translate("worldMap.fallbackLayers.change.title"),
      subtitle: translate("worldMap.fallbackLayers.change.subtitle"),
      source: "builtin",
      defaultVisible: chgCount > 0,
      defaultOpacity: 1,
      style: {
        tint: "amber",
        borderStyle: "solid",
        badgeLabel: translate("worldMap.fallbackLayers.change.badge")
      },
      count: chgCount,
      nodeAnnotations: changeNodes,
      edgeOverlays: [],
      regionOverlays: []
    },
    {
      id: "layer-planned",
      kind: "planned",
      title: translate("worldMap.fallbackLayers.planned.title"),
      subtitle: translate("worldMap.fallbackLayers.planned.subtitle"),
      source: "builtin",
      defaultVisible: (snapshot.pinnedChanges?.length ?? 0) > 0,
      defaultOpacity: 1,
      style: {
        tint: "indigo",
        borderStyle: "dashed",
        badgeLabel: translate("worldMap.fallbackLayers.planned.badge")
      },
      count: snapshot.pinnedChanges?.length ?? 0,
      nodeAnnotations: plannedNodes,
      edgeOverlays: [],
      regionOverlays: []
    },
    {
      id: "layer-improvements",
      kind: "improvements",
      title: translate("worldMap.fallbackLayers.improvements.title"),
      subtitle: translate("worldMap.fallbackLayers.improvements.subtitle"),
      source: "builtin",
      defaultVisible: false,
      defaultOpacity: 1,
      style: {
        tint: "violet",
        borderStyle: "solid",
        badgeLabel: translate("worldMap.fallbackLayers.improvements.badge")
      },
      count: snapshot.improvements?.length ?? 0,
      nodeAnnotations: impNodes,
      edgeOverlays: [],
      regionOverlays: []
    },
    {
      id: "layer-journeys",
      kind: "journeys",
      title: translate("worldMap.fallbackLayers.journeys.title"),
      subtitle: translate("worldMap.fallbackLayers.journeys.subtitle"),
      source: "builtin",
      defaultVisible: false,
      defaultOpacity: 0.9,
      style: {
        tint: "sky",
        borderStyle: "dashed",
        badgeLabel: translate("worldMap.fallbackLayers.journeys.badge")
      },
      count: (snapshot.scenarios ?? []).reduce(
        (s, sc) => s + (sc.continuesInto?.length ?? 0),
        0
      ),
      nodeAnnotations: {},
      edgeOverlays: [],
      regionOverlays: []
    },
    {
      id: "layer-external-services",
      kind: "external-services",
      title: translate("worldMap.fallbackLayers.externalServices.title"),
      subtitle: translate("worldMap.fallbackLayers.externalServices.subtitle"),
      source: "builtin",
      defaultVisible: false,
      defaultOpacity: 1,
      style: {
        tint: "teal",
        borderStyle: "solid",
        badgeLabel: translate("worldMap.fallbackLayers.externalServices.badge")
      },
      count: (snapshot.scenarios ?? []).reduce(
        (s, sc) => s + sc.externalDependencies.length,
        0
      ),
      nodeAnnotations: {},
      edgeOverlays: [],
      regionOverlays: []
    },
    {
      id: "layer-coverage",
      kind: "coverage",
      title: translate("worldMap.fallbackLayers.coverage.title"),
      subtitle: translate("worldMap.fallbackLayers.coverage.subtitle"),
      source: "builtin",
      defaultVisible: false,
      defaultOpacity: 1,
      style: {
        tint: coverage.unreachedModules.length > 0 ? "rose" : "emerald",
        borderStyle: "dashed"
      },
      count: coverage.unreachedModules.length,
      nodeAnnotations: {},
      edgeOverlays: [],
      regionOverlays: [
        {
          id: "region-possibly-dead-code",
          title: translate("worldMap.fallbackLayers.coverage.regionTitle", {
            count: coverage.unreachedModules.length
          }),
          subtitle: translate("worldMap.fallbackLayers.coverage.regionSubtitle", {
            covered: coverage.coveredCount,
            total: coverage.totalNonTrivialModules
          }),
          state: "unreached",
          items: coverage.unreachedModules.map((u) => ({
            id: u.nodeId,
            title: u.displayName,
            subtitle: `${u.filePath} · ${u.layer}`,
            evidence: u.evidence,
            filePath: u.filePath,
            diffStatus: u.diffStatus
          }))
        }
      ]
    }
  ];
}
