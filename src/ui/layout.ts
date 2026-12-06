import { MarkerType, Position, type Edge, type Node } from "@xyflow/react";
import type {
  ArchitectureLayer,
  ArchEdge,
  ArchNode,
  DiffStatus,
  FlowLensSnapshot,
  GraphDirection,
  ImprovementRecommendation,
  MainFlowEdge,
  MainFlowStage,
  MemberField,
  MemberMethod,
  PinnedChangeItem,
  ViewMode
} from "./types";

export const STAGE_CARD_WIDTH = 368;
export const STAGE_CARD_HEIGHT = 278;
export const ARCH_CARD_WIDTH = 344;
export const MAX_PREVIEW_MEMBERS = 4;

export interface PreviewMemberItem {
  id: string;
  kind: "method" | "field";
  name: string;
  detail: string;
  diffStatus: DiffStatus;
  methodId?: string;
}

export interface PreviewMembersResult {
  items: PreviewMemberItem[];
  hiddenCount: number;
  totalCount: number;
}

const DIFF_PRIORITY: Record<DiffStatus, number> = {
  added: 0,
  modified: 1,
  removed: 2,
  unchanged: 3
};

export function selectPreviewMembers(
  node: Pick<ArchNode, "id" | "fields" | "methods">,
  maxItems = MAX_PREVIEW_MEMBERS
): PreviewMembersResult {
  const methodItems: PreviewMemberItem[] = (node.methods ?? []).map((m: MemberMethod) => ({
    id: m.id || `${node.id}:m:${m.name}`,
    kind: "method",
    name: `${m.name}()`,
    detail: m.returnType || "",
    diffStatus: m.diffStatus ?? "unchanged",
    methodId: m.id
  }));

  const fieldItems: PreviewMemberItem[] = (node.fields ?? []).map((f: MemberField) => ({
    id: `${node.id}:f:${f.name}`,
    kind: "field",
    name: f.name,
    detail: f.typeName || "",
    diffStatus: f.diffStatus ?? "unchanged"
  }));

  const combined = [...methodItems, ...fieldItems].sort((a, b) => {
    const diffDelta = DIFF_PRIORITY[a.diffStatus] - DIFF_PRIORITY[b.diffStatus];
    if (diffDelta !== 0) {
      return diffDelta;
    }
    if (a.kind !== b.kind) {
      return a.kind === "method" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  const cappedMax = Math.max(0, maxItems);
  const items = combined.slice(0, cappedMax);
  const hiddenCount = Math.max(0, combined.length - items.length);

  return {
    items,
    hiddenCount,
    totalCount: combined.length
  };
}

export function estimateArchCardHeight(node: ArchNode): number {
  const preview = selectPreviewMembers(node, MAX_PREVIEW_MEMBERS);
  const baseHeader = 80;
  const summaryBlock = node.summary ? 58 : 0;
  const diffCallout =
    node.diffStatus !== "unchanged" && node.diffSummary ? 36 : 0;
  const interfacesRow = (node.implementsInterfaces?.length ?? 0) > 0 ? 28 : 0;
  const memberRows =
    preview.items.length > 0 ? 14 + preview.items.length * 25 : 0;
  const moreRow = preview.hiddenCount > 0 ? 22 : 0;
  const hotspotBar = (node.improvementIds?.length ?? 0) > 0 ? 34 : 0;
  return (
    baseHeader +
    summaryBlock +
    diffCallout +
    interfacesRow +
    memberRows +
    moreRow +
    hotspotBar
  );
}

export interface NodeVisualMeta {
  diffStatus: DiffStatus;
  diffBadgeLabel: string | null;
  diffColor: string;
  isRemoved: boolean;
  hasImprovements: boolean;
  improvements: ImprovementRecommendation[];
  highestSeverity: ImprovementRecommendation["severity"] | null;
  pinnedCount: number;
  previewMembers: PreviewMembersResult;
}

export function getDiffColor(status: DiffStatus): string {
  if (status === "added") {
    return "#10b981";
  }
  if (status === "modified") {
    return "#f59e0b";
  }
  if (status === "removed") {
    return "#f43f5e";
  }
  return "#64748b";
}

export function getDiffBadgeLabel(status: DiffStatus): string | null {
  if (status === "added") {
    return "+ ADDED";
  }
  if (status === "modified") {
    return "~ MODIFIED";
  }
  if (status === "removed") {
    return "- REMOVED";
  }
  return null;
}

function resolveHighestSeverity(
  list: ImprovementRecommendation[]
): ImprovementRecommendation["severity"] | null {
  if (list.length === 0) {
    return null;
  }
  if (list.some((item) => item.severity === "high")) {
    return "high";
  }
  if (list.some((item) => item.severity === "medium")) {
    return "medium";
  }
  return "opportunity";
}

export function getNodeVisualMeta(
  node: ArchNode,
  improvements: ImprovementRecommendation[],
  pinnedChanges: PinnedChangeItem[]
): NodeVisualMeta {
  const idSet = new Set(node.improvementIds ?? []);
  const matchedImprovements = improvements.filter((imp) => {
    const inNodeList = idSet.has(imp.id);
    const inAffectedList = (imp.affectedNodeIds ?? []).includes(node.id);
    return inNodeList || inAffectedList;
  });

  const methodIds = new Set((node.methods ?? []).map((m) => m.id));
  const pinnedCount = pinnedChanges.filter((pin) => {
    const directNodeMatch = pin.targetType === "node" && pin.targetId === node.id;
    const childMethodMatch = pin.targetType === "method" && methodIds.has(pin.targetId);
    return directNodeMatch || childMethodMatch;
  }).length;

  return {
    diffStatus: node.diffStatus,
    diffBadgeLabel: getDiffBadgeLabel(node.diffStatus),
    diffColor: getDiffColor(node.diffStatus),
    isRemoved: node.diffStatus === "removed",
    hasImprovements: matchedImprovements.length > 0,
    improvements: matchedImprovements,
    highestSeverity: resolveHighestSeverity(matchedImprovements),
    pinnedCount,
    previewMembers: selectPreviewMembers(node, MAX_PREVIEW_MEMBERS)
  };
}

export interface StageVisualMeta {
  hasImprovements: boolean;
  improvements: ImprovementRecommendation[];
  highestSeverity: ImprovementRecommendation["severity"] | null;
  pinnedCount: number;
  totalDiffChanges: number;
}

export function getStageVisualMeta(
  stage: MainFlowStage,
  improvements: ImprovementRecommendation[],
  pinnedChanges: PinnedChangeItem[]
): StageVisualMeta {
  const stageImpIds = new Set(stage.improvementIds ?? []);
  const stageNodeIds = new Set(stage.nodeIds ?? []);

  const matchedImprovements = improvements.filter((imp) => {
    const directStageMatch = stageImpIds.has(imp.id);
    const affectedStageMatch = (imp.affectedStageIds ?? []).includes(stage.id);
    const affectedNodeMatch = (imp.affectedNodeIds ?? []).some((nid) =>
      stageNodeIds.has(nid)
    );
    return directStageMatch || affectedStageMatch || affectedNodeMatch;
  });

  const pinnedCount = pinnedChanges.filter((pin) => {
    const directStage = pin.targetType === "stage" && pin.targetId === stage.id;
    const memberNode = pin.targetType === "node" && stageNodeIds.has(pin.targetId);
    return directStage || memberNode;
  }).length;

  const totalDiffChanges =
    (stage.diffCounts?.added ?? 0) +
    (stage.diffCounts?.modified ?? 0) +
    (stage.diffCounts?.removed ?? 0);

  return {
    hasImprovements: matchedImprovements.length > 0,
    improvements: matchedImprovements,
    highestSeverity: resolveHighestSeverity(matchedImprovements),
    pinnedCount,
    totalDiffChanges
  };
}

export interface ArchitectureFilterState {
  viewMode: Exclude<ViewMode, "main-flow">;
  focusedStageId?: string | null;
  activeLayers?: ArchitectureLayer[];
  searchQuery?: string;
  onlyImprovements?: boolean;
  hideUtilityNoise?: boolean;
}

export interface FilteredArchitectureResult {
  nodes: ArchNode[];
  edges: ArchEdge[];
  blastNodeIds: Set<string>;
}

export function computeBlastRadiusNodeIds(
  nodes: ArchNode[],
  edges: ArchEdge[]
): Set<string> {
  const changedIds = new Set<string>();
  for (const node of nodes) {
    if (node.diffStatus !== "unchanged") {
      changedIds.add(node.id);
    }
  }
  for (const edge of edges) {
    if (edge.diffStatus !== "unchanged") {
      changedIds.add(edge.source);
      changedIds.add(edge.target);
    }
  }

  const blastIds = new Set<string>(changedIds);
  for (const node of nodes) {
    if (node.inBlastRadius) {
      blastIds.add(node.id);
    }
  }

  // Include immediate 1-hop callers and 1-hop callees of changed components
  for (const edge of edges) {
    const sourceChanged = changedIds.has(edge.source);
    const targetChanged = changedIds.has(edge.target);
    if (sourceChanged || targetChanged) {
      blastIds.add(edge.source);
      blastIds.add(edge.target);
    }
  }

  return blastIds;
}

export function filterArchitectureElements(
  snapshot: Pick<
    FlowLensSnapshot,
    "nodes" | "edges" | "improvements" | "mainFlow"
  >,
  filter: ArchitectureFilterState
): FilteredArchitectureResult {
  const allNodes = snapshot.nodes ?? [];
  const allEdges = snapshot.edges ?? [];
  const blastNodeIds = computeBlastRadiusNodeIds(allNodes, allEdges);

  let stageNodeAllowList: Set<string> | null = null;
  if (filter.focusedStageId) {
    const stage = (snapshot.mainFlow?.stages ?? []).find(
      (s) => s.id === filter.focusedStageId
    );
    stageNodeAllowList = new Set<string>(stage?.nodeIds ?? []);
    for (const node of allNodes) {
      if (node.stageId === filter.focusedStageId) {
        stageNodeAllowList.add(node.id);
      }
    }
  }

  const activeLayerSet =
    filter.activeLayers && filter.activeLayers.length > 0
      ? new Set<ArchitectureLayer>(filter.activeLayers)
      : null;

  const improvementAffectedNodeIds = new Set<string>();
  for (const imp of snapshot.improvements ?? []) {
    for (const nid of imp.affectedNodeIds ?? []) {
      improvementAffectedNodeIds.add(nid);
    }
  }

  const normalizedQuery = (filter.searchQuery ?? "").trim().toLowerCase();

  // Compute inbound/outbound degrees for optional utility-noise reduction on large graphs (>12 nodes)
  const inDegreeMap = new Map<string, number>();
  const outDegreeMap = new Map<string, number>();
  if (filter.hideUtilityNoise && allNodes.length > 12) {
    for (const e of allEdges) {
      inDegreeMap.set(e.target, (inDegreeMap.get(e.target) ?? 0) + 1);
      outDegreeMap.set(e.source, (outDegreeMap.get(e.source) ?? 0) + 1);
    }
  }

  const filteredNodes = allNodes.filter((node) => {
    if (filter.viewMode === "blast-radius") {
      const hasAnyChanges = blastNodeIds.size > 0;
      if (hasAnyChanges && !blastNodeIds.has(node.id)) {
        return false;
      }
    }

    if (stageNodeAllowList && !stageNodeAllowList.has(node.id)) {
      return false;
    }

    if (activeLayerSet && !activeLayerSet.has(node.layer)) {
      return false;
    }

    if (filter.onlyImprovements) {
      const hasDirect = (node.improvementIds?.length ?? 0) > 0;
      const hasMapped = improvementAffectedNodeIds.has(node.id);
      if (!hasDirect && !hasMapped) {
        return false;
      }
    }

    if (
      filter.hideUtilityNoise &&
      allNodes.length > 12 &&
      !activeLayerSet &&
      !normalizedQuery &&
      node.diffStatus === "unchanged" &&
      (node.improvementIds?.length ?? 0) === 0 &&
      !improvementAffectedNodeIds.has(node.id)
    ) {
      const inDeg = inDegreeMap.get(node.id) ?? 0;
      const outDeg = outDegreeMap.get(node.id) ?? 0;
      if (node.layer === "shared" || (inDeg >= 5 && outDeg === 0 && node.kind !== "external")) {
        return false;
      }
    }

    if (normalizedQuery.length > 0) {
      const nameHit = node.name.toLowerCase().includes(normalizedQuery);
      const pathHit = node.filePath.toLowerCase().includes(normalizedQuery);
      const summaryHit = node.summary.toLowerCase().includes(normalizedQuery);
      const ifaceHit = (node.implementsInterfaces ?? []).some((i) =>
        i.toLowerCase().includes(normalizedQuery)
      );
      const methodHit = (node.methods ?? []).some((m) =>
        m.name.toLowerCase().includes(normalizedQuery)
      );
      const fieldHit = (node.fields ?? []).some((f) =>
        f.name.toLowerCase().includes(normalizedQuery)
      );
      const matchesQuery =
        nameHit || pathHit || summaryHit || ifaceHit || methodHit || fieldHit;
      if (!matchesQuery) {
        return false;
      }
    }

    return true;
  });

  const visibleNodeIds = new Set(filteredNodes.map((n) => n.id));
  const filteredEdges = allEdges.filter(
    (edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)
  );

  return {
    nodes: filteredNodes,
    edges: filteredEdges,
    blastNodeIds
  };
}

export interface EdgeVisualPresentation {
  stroke: string;
  strokeWidth: number;
  strokeDasharray?: string;
  animated: boolean;
  label: string;
  canvasLabel: string;
  isDiResolved: boolean;
  isLayerBypass: boolean;
}

export function getEdgeVisualPresentation(
  edge: Pick<
    ArchEdge,
    "kind" | "label" | "diffStatus" | "isResolvedFromInterface" | "viaInterface"
  >
): EdgeVisualPresentation {
  const isLayerBypass = edge.kind === "layer_bypass";
  const isDiResolved = Boolean(edge.isResolvedFromInterface || edge.viaInterface);

  let stroke = "#64748b";
  let strokeWidth = 1.75;
  let strokeDasharray: string | undefined;
  let animated = false;

  if (edge.diffStatus === "added") {
    stroke = "#10b981";
    strokeWidth = 2.4;
    animated = true;
  } else if (edge.diffStatus === "modified") {
    stroke = "#f59e0b";
    strokeWidth = 2.2;
  } else if (edge.diffStatus === "removed") {
    stroke = "#f43f5e";
    strokeWidth = 2.1;
    strokeDasharray = "6 5";
    animated = true;
  } else if (isLayerBypass) {
    stroke = "#a855f7";
    strokeWidth = 2.3;
    strokeDasharray = "5 4";
    animated = true;
  } else if (edge.kind === "implements") {
    stroke = "#475569";
    strokeDasharray = "4 4";
  }

  let label = edge.label || "";
  if (edge.viaInterface) {
    label = label ? `${label} · via ${edge.viaInterface}` : `via ${edge.viaInterface}`;
  } else if (isLayerBypass && !label) {
    label = "Layer Bypass";
  }

  let canvasLabel = edge.viaInterface
    ? `via ${edge.viaInterface}`
    : edge.label || (isLayerBypass ? "Layer Bypass" : "");
  if (canvasLabel.length > 28) {
    canvasLabel = `${canvasLabel.slice(0, 26)}…`;
  }

  return {
    stroke,
    strokeWidth,
    strokeDasharray,
    animated,
    label,
    canvasLabel,
    isDiResolved,
    isLayerBypass
  };
}

export interface AggregatedArchEdge extends ArchEdge {
  aggregatedCount: number;
  underlyingEdgeIds: string[];
}

const EDGE_DIFF_SIGNAL_RANK: Record<DiffStatus, number> = {
  added: 0,
  removed: 1,
  modified: 2,
  unchanged: 3
};

const EDGE_KIND_SIGNAL_RANK: Record<ArchEdge["kind"], number> = {
  layer_bypass: 0,
  calls: 1,
  external_io: 2,
  injects: 3,
  implements: 4,
  imports: 5
};

/**
 * Collapses duplicate `(source, target)` edges into a single clean visual edge,
 * prioritizing highest-signal diffStatus (`added` > `removed` > `modified` > `unchanged`)
 * and showing a compact count pill (e.g. `2 calls`) when `count > 1`.
 */
export function aggregateParallelEdges(
  edges: ArchEdge[]
): AggregatedArchEdge[] {
  const groups = new Map<string, ArchEdge[]>();
  for (const edge of edges) {
    if (!edge.source || !edge.target || edge.source === edge.target) {
      continue;
    }
    const key = `${edge.source}=>${edge.target}`;
    const list = groups.get(key) ?? [];
    list.push(edge);
    groups.set(key, list);
  }

  const result: AggregatedArchEdge[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => {
      const diffDelta =
        EDGE_DIFF_SIGNAL_RANK[a.diffStatus] -
        EDGE_DIFF_SIGNAL_RANK[b.diffStatus];
      if (diffDelta !== 0) return diffDelta;
      return EDGE_KIND_SIGNAL_RANK[a.kind] - EDGE_KIND_SIGNAL_RANK[b.kind];
    });

    const primary = sorted[0];
    const viaIface =
      sorted.find((e) => Boolean(e.viaInterface))?.viaInterface ??
      primary.viaInterface;
    const isDi = sorted.some((e) =>
      Boolean(e.isResolvedFromInterface || e.viaInterface)
    );

    let mergedLabel = primary.label || "";
    if (group.length > 1) {
      const base = mergedLabel.replace(/\s*\(\+\d+\)$/, "");
      mergedLabel = base ? `${base} · ${group.length} calls` : `${group.length} calls`;
    }

    result.push({
      ...primary,
      label: mergedLabel || primary.label,
      viaInterface: viaIface,
      isResolvedFromInterface: isDi,
      aggregatedCount: group.length,
      underlyingEdgeIds: group.map((e) => e.id)
    });
  }

  return result;
}

/**
 * Counts geometric segment crossings across ordered rank columns (handling both
 * adjacent-column edges and multi-column skip edges).
 */
export function countLayeredEdgeCrossings(
  columns: string[][],
  edges: Array<{ source: string; target: string }>
): number {
  const colOf = new Map<string, number>();
  const normYOf = new Map<string, number>();

  for (let c = 0; c < columns.length; c += 1) {
    const col = columns[c];
    for (let idx = 0; idx < col.length; idx += 1) {
      colOf.set(col[idx], c);
      const normY = col.length === 1 ? 0 : idx - (col.length - 1) / 2;
      normYOf.set(col[idx], normY);
    }
  }

  const normEdges: Array<{ cL: number; cR: number; yL: number; yR: number }> =
    [];
  for (const e of edges) {
    const cS = colOf.get(e.source);
    const cT = colOf.get(e.target);
    if (cS === undefined || cT === undefined || cS === cT) {
      continue;
    }
    const yS = normYOf.get(e.source) ?? 0;
    const yT = normYOf.get(e.target) ?? 0;
    if (cS < cT) {
      normEdges.push({ cL: cS, cR: cT, yL: yS, yR: yT });
    } else {
      normEdges.push({ cL: cT, cR: cS, yL: yT, yR: yS });
    }
  }

  let crossings = 0;
  const interp = (
    seg: { cL: number; cR: number; yL: number; yR: number },
    x: number
  ): number => {
    const t = (x - seg.cL) / (seg.cR - seg.cL);
    return seg.yL + t * (seg.yR - seg.yL);
  };

  for (let i = 0; i < normEdges.length; i += 1) {
    for (let j = i + 1; j < normEdges.length; j += 1) {
      const a = normEdges[i];
      const b = normEdges[j];
      const left = Math.max(a.cL, b.cL);
      const right = Math.min(a.cR, b.cR);
      if (left >= right) {
        continue;
      }
      const dLeft = interp(a, left) - interp(b, left);
      const dRight = interp(a, right) - interp(b, right);
      if (dLeft * dRight < -1e-6) {
        crossings += 1;
      }
    }
  }

  return crossings;
}

function computeTotalVerticalSpan(
  columns: string[][],
  edges: Array<{ source: string; target: string }>
): number {
  const normYOf = new Map<string, number>();
  for (const col of columns) {
    for (let idx = 0; idx < col.length; idx += 1) {
      normYOf.set(col[idx], col.length === 1 ? 0 : idx - (col.length - 1) / 2);
    }
  }
  let sum = 0;
  for (const e of edges) {
    const yS = normYOf.get(e.source);
    const yT = normYOf.get(e.target);
    if (yS !== undefined && yT !== undefined) {
      sum += Math.abs(yS - yT);
    }
  }
  return sum;
}

/**
 * Multi-pass Barycenter heuristic followed by exact adjacent-swap local search
 * to minimize edge crossings and vertical wire span across columns.
 */
export function minimizeColumnCrossings(
  initialColumns: string[][],
  edges: Array<{ source: string; target: string }>
): string[][] {
  const columns = initialColumns.map((c) => [...c]);
  if (columns.length <= 1) {
    return columns;
  }

  const neighborsOf = new Map<string, string[]>();
  for (const col of columns) {
    for (const id of col) {
      neighborsOf.set(id, []);
    }
  }
  for (const e of edges) {
    if (e.source === e.target) continue;
    neighborsOf.get(e.source)?.push(e.target);
    neighborsOf.get(e.target)?.push(e.source);
  }

  const getNormYMap = (cols: string[][]): Map<string, number> => {
    const m = new Map<string, number>();
    for (const col of cols) {
      for (let i = 0; i < col.length; i += 1) {
        m.set(col[i], col.length === 1 ? 0 : i - (col.length - 1) / 2);
      }
    }
    return m;
  };

  let bestCols = columns.map((c) => [...c]);
  let bestCrossings = countLayeredEdgeCrossings(bestCols, edges);
  let bestSpan = computeTotalVerticalSpan(bestCols, edges);

  const commitIfBetter = (candidate: string[][]): void => {
    const cr = countLayeredEdgeCrossings(candidate, edges);
    const sp = computeTotalVerticalSpan(candidate, edges);
    if (cr < bestCrossings || (cr === bestCrossings && sp < bestSpan - 1e-6)) {
      bestCols = candidate.map((c) => [...c]);
      bestCrossings = cr;
      bestSpan = sp;
    }
  };

  // 1. Alternating forward & backward Barycenter sweeps
  for (let sweep = 0; sweep < 10; sweep += 1) {
    const forward = sweep % 2 === 0;
    const colIndices = forward
      ? Array.from({ length: columns.length }, (_, i) => i)
      : Array.from({ length: columns.length }, (_, i) => columns.length - 1 - i);

    const colIndexMap = new Map<string, number>();
    columns.forEach((col, ci) => col.forEach((id) => colIndexMap.set(id, ci)));

    for (const ci of colIndices) {
      const col = columns[ci];
      if (col.length <= 1) continue;
      const normY = getNormYMap(columns);

      const scored = col.map((id, currentIdx) => {
        const peers = (neighborsOf.get(id) ?? []).filter((pid) => {
          const pCol = colIndexMap.get(pid);
          if (pCol === undefined || pCol === ci) return false;
          return forward ? pCol < ci : pCol > ci;
        });
        const allPeers =
          peers.length > 0
            ? peers
            : (neighborsOf.get(id) ?? []).filter(
                (pid) => colIndexMap.get(pid) !== ci
              );
        if (allPeers.length === 0) {
          return {
            id,
            bary: col.length === 1 ? 0 : currentIdx - (col.length - 1) / 2,
            currentIdx
          };
        }
        const avg =
          allPeers.reduce((acc, pid) => acc + (normY.get(pid) ?? 0), 0) /
          allPeers.length;
        return { id, bary: avg, currentIdx };
      });

      scored.sort((a, b) =>
        Math.abs(a.bary - b.bary) > 1e-5
          ? a.bary - b.bary
          : a.currentIdx - b.currentIdx
      );
      columns[ci] = scored.map((s) => s.id);
    }
    commitIfBetter(columns);
  }

  // 2. Exact adjacent-swap local search starting from best Barycenter solution
  const working = bestCols.map((c) => [...c]);
  for (let pass = 0; pass < 8; pass += 1) {
    let improved = false;
    for (let ci = 0; ci < working.length; ci += 1) {
      const col = working[ci];
      if (col.length <= 1) continue;
      for (let i = 0; i < col.length - 1; i += 1) {
        const curCross = countLayeredEdgeCrossings(working, edges);
        const curSpan = computeTotalVerticalSpan(working, edges);

        [col[i], col[i + 1]] = [col[i + 1], col[i]];
        const nextCross = countLayeredEdgeCrossings(working, edges);
        const nextSpan = computeTotalVerticalSpan(working, edges);

        if (
          nextCross < curCross ||
          (nextCross === curCross && nextSpan < curSpan - 1e-6)
        ) {
          improved = true;
        } else {
          [col[i], col[i + 1]] = [col[i + 1], col[i]];
        }
      }
    }
    if (!improved) break;
  }

  commitIfBetter(working);
  return bestCols;
}

export interface PositionedBox {
  id: string;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export function selectOptimalHandles(params: {
  sourceBox: PositionedBox;
  targetBox: PositionedBox;
  allBoxes: PositionedBox[];
  direction: GraphDirection;
  edgeIndex: number;
}): {
  sourceHandle: string;
  targetHandle: string;
  offset: number;
} {
  const { sourceBox, targetBox, allBoxes, direction, edgeIndex } = params;
  const baseOffset = 26 + (edgeIndex % 4) * 12;

  if (direction === "TB") {
    if (targetBox.col > sourceBox.col) {
      return {
        sourceHandle: "source-bottom",
        targetHandle: "target-top",
        offset: baseOffset
      };
    }
    if (targetBox.col === sourceBox.col) {
      return sourceBox.centerX <= targetBox.centerX
        ? {
            sourceHandle: "source-right",
            targetHandle: "target-left",
            offset: baseOffset
          }
        : {
            sourceHandle: "source-left",
            targetHandle: "target-right",
            offset: baseOffset
          };
    }
    return {
      sourceHandle: "source-right",
      targetHandle: "target-right",
      offset: baseOffset + 18
    };
  }

  // Horizontal (LR) routing
  if (targetBox.col === sourceBox.col) {
    return targetBox.centerY >= sourceBox.centerY
      ? {
          sourceHandle: "source-bottom",
          targetHandle: "target-top",
          offset: 22
        }
      : {
          sourceHandle: "source-top",
          targetHandle: "target-bottom",
          offset: 22
        };
  }

  if (targetBox.col < sourceBox.col) {
    // Backward / feedback edge: route cleanly underneath or above cards
    const avgY = (sourceBox.centerY + targetBox.centerY) / 2;
    return avgY >= 0
      ? {
          sourceHandle: "source-bottom",
          targetHandle: "target-bottom",
          offset: 36 + (edgeIndex % 3) * 14
        }
      : {
          sourceHandle: "source-top",
          targetHandle: "target-top",
          offset: 36 + (edgeIndex % 3) * 14
        };
  }

  // Forward multi-column skip edge: check if any intermediate column box sits in the corridor
  if (targetBox.col - sourceBox.col >= 2) {
    const minY = Math.min(sourceBox.y, targetBox.y) - 24;
    const maxY =
      Math.max(sourceBox.y + sourceBox.height, targetBox.y + targetBox.height) +
      24;
    const obstructed = allBoxes.some(
      (b) =>
        b.col > sourceBox.col &&
        b.col < targetBox.col &&
        b.y + b.height > minY &&
        b.y < maxY
    );
    if (obstructed) {
      const avgY = (sourceBox.centerY + targetBox.centerY) / 2;
      const trackOffset = 34 + (edgeIndex % 5) * 18;
      return avgY >= 0
        ? {
            sourceHandle: "source-bottom",
            targetHandle: "target-bottom",
            offset: trackOffset
          }
        : {
            sourceHandle: "source-top",
            targetHandle: "target-top",
            offset: trackOffset
          };
    }
  }

  return {
    sourceHandle: "source-right",
    targetHandle: "target-left",
    offset: baseOffset
  };
}

const LAYER_COLUMN_BASE: Record<ArchitectureLayer, number> = {
  presentation: 0,
  api: 2,
  application: 4,
  domain: 6,
  infrastructure: 8,
  shared: 10,
  external: 12
};

function layoutColumnsCentered(params: {
  orderedColumns: string[][];
  widthOf: (id: string) => number;
  heightOf: (id: string) => number;
  direction: GraphDirection;
  rankGap: number;
  nodeGap: number;
}): Map<string, PositionedBox> {
  const { orderedColumns, widthOf, heightOf, direction, rankGap, nodeGap } =
    params;
  const boxes = new Map<string, PositionedBox>();

  let cursorPrimary = 60;
  for (let colIdx = 0; colIdx < orderedColumns.length; colIdx += 1) {
    const col = orderedColumns[colIdx];
    if (col.length === 0) continue;

    if (direction === "LR") {
      const colWidth = Math.max(...col.map((id) => widthOf(id)));
      const totalSecondary =
        col.reduce((sum, id) => sum + heightOf(id), 0) +
        Math.max(0, col.length - 1) * nodeGap;
      let cursorY = -totalSecondary / 2;

      for (const id of col) {
        const w = widthOf(id);
        const h = heightOf(id);
        const x = Math.round(cursorPrimary);
        const y = Math.round(cursorY);
        boxes.set(id, {
          id,
          col: colIdx,
          x,
          y,
          width: w,
          height: h,
          centerX: x + w / 2,
          centerY: y + h / 2
        });
        cursorY += h + nodeGap;
      }
      cursorPrimary += colWidth + rankGap;
    } else {
      const colHeight = Math.max(...col.map((id) => heightOf(id)));
      const totalSecondary =
        col.reduce((sum, id) => sum + widthOf(id), 0) +
        Math.max(0, col.length - 1) * nodeGap;
      let cursorX = -totalSecondary / 2;

      for (const id of col) {
        const w = widthOf(id);
        const h = heightOf(id);
        const x = Math.round(cursorX);
        const y = Math.round(cursorPrimary);
        boxes.set(id, {
          id,
          col: colIdx,
          x,
          y,
          width: w,
          height: h,
          centerX: x + w / 2,
          centerY: y + h / 2
        });
        cursorX += w + nodeGap;
      }
      cursorPrimary += colHeight + rankGap;
    }
  }

  return boxes;
}

export interface StageFlowNodeData extends Record<string, unknown> {
  stage: MainFlowStage;
  meta: StageVisualMeta;
  isSelected: boolean;
  isDimmed?: boolean;
  isHighlighted?: boolean;
  highlightHotspots: boolean;
  onSelectStage: (stageId: string) => void;
  onDrillDownStage: (stageId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

export interface ArchComponentNodeData extends Record<string, unknown> {
  node: ArchNode;
  meta: NodeVisualMeta;
  isSelected: boolean;
  isDimmed?: boolean;
  isHighlighted?: boolean;
  highlightHotspots: boolean;
  direction: GraphDirection;
  onSelectNode: (nodeId: string) => void;
  onSelectMethod: (nodeId: string, methodId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

export function buildMainFlowGraph(
  snapshot: FlowLensSnapshot,
  options: {
    selectedStageId?: string | null;
    focusStageId?: string | null;
    highlightHotspots?: boolean;
    showAllLinks?: boolean;
    onSelectStage?: (stageId: string) => void;
    onDrillDownStage?: (stageId: string) => void;
    onOpenImprovement?: (improvementId: string) => void;
  } = {}
): {
  nodes: Node<StageFlowNodeData>[];
  edges: Edge[];
  hiddenLinksCount: number;
} {
  const stages = [...(snapshot.mainFlow?.stages ?? [])].sort(
    (a, b) => a.order - b.order
  );
  const flowEdges = snapshot.mainFlow?.edges ?? [];

  const stageIds = new Set(stages.map((s) => s.id));
  const stageIndexById = new Map(stages.map((s, idx) => [s.id, idx]));
  const stageById = new Map(stages.map((s) => [s.id, s]));

  const validEdges: MainFlowEdge[] = flowEdges.filter(
    (e) =>
      stageIds.has(e.sourceStageId) &&
      stageIds.has(e.targetStageId) &&
      e.sourceStageId !== e.targetStageId
  );

  const dedupedStageEdgesMap = new Map<string, MainFlowEdge>();
  for (const e of validEdges) {
    const k = `${e.sourceStageId}=>${e.targetStageId}`;
    if (!dedupedStageEdgesMap.has(k)) {
      dedupedStageEdgesMap.set(k, e);
    }
  }
  const allDedupedEdges = Array.from(dedupedStageEdgesMap.values());

  const candidateEdges: MainFlowEdge[] =
    allDedupedEdges.length > 0
      ? allDedupedEdges
      : stages.slice(0, -1).map((stage, idx) => ({
          id: `auto-stage-edge-${idx}`,
          sourceStageId: stage.id,
          targetStageId: stages[idx + 1].id,
          label: "",
          diffStatus: "unchanged",
          underlyingEdgeIds: []
        }));

  // Layout placement:
  // - For <= 4 stages: clean 1-row horizontal strip (L -> R)
  // - For > 4 stages: balanced 2-row boustrophedon (snake) grid (Row 0 L -> R, Row 1 R -> L)
  //   so sequential stages stay physically adjacent, crossings drop to 0, and fitView renders at ~0.9x zoom!
  const useTwoRows = stages.length > 4;
  const row1Count = useTwoRows ? Math.ceil(stages.length / 2) : stages.length;
  const colGap = 184;
  const rowGap = 184;
  const colStep = STAGE_CARD_WIDTH + colGap;

  interface StageGridCell {
    row: number;
    col: number;
    box: PositionedBox;
  }
  const cellMap = new Map<string, StageGridCell>();

  stages.forEach((stage, idx) => {
    let row = 0;
    let col = idx;
    if (useTwoRows && idx >= row1Count) {
      row = 1;
      const offsetFromRight = idx - row1Count;
      col = Math.max(0, row1Count - 1 - offsetFromRight);
    }
    const x = Math.round(60 + col * colStep);
    const y = Math.round(row * (STAGE_CARD_HEIGHT + rowGap));
    cellMap.set(stage.id, {
      row,
      col,
      box: {
        id: stage.id,
        col,
        x,
        y,
        width: STAGE_CARD_WIDTH,
        height: STAGE_CARD_HEIGHT,
        centerX: x + STAGE_CARD_WIDTH / 2,
        centerY: y + STAGE_CARD_HEIGHT / 2
      }
    });
  });

  // Build clean Primary Causal Spine (`stage[i] -> stage[i+1]`) + optional non-crossing highlight chord
  let hiddenLinksCount = 0;
  let effectiveEdges: MainFlowEdge[] = candidateEdges;

  if (!options.showAllLinks) {
    const usedIds = new Set<string>();
    const spine: MainFlowEdge[] = [];

    for (let i = 0; i < stages.length - 1; i += 1) {
      const sA = stages[i].id;
      const sB = stages[i + 1].id;
      const direct =
        dedupedStageEdgesMap.get(`${sA}=>${sB}`) ??
        dedupedStageEdgesMap.get(`${sB}=>${sA}`);
      if (direct && direct.sourceStageId === sA) {
        spine.push(direct);
        usedIds.add(direct.id);
      } else {
        spine.push({
          id: `spine:${sA}=>${sB}`,
          sourceStageId: sA,
          targetStageId: sB,
          label: "",
          diffStatus: "unchanged",
          underlyingEdgeIds: []
        });
      }
    }

    // Allow at most 1 non-crossing high-signal chord (either same-column vertical bypass or outer same-row arc)
    const nonCrossingChords: MainFlowEdge[] = [];
    for (const edge of candidateEdges) {
      if (usedIds.has(edge.id)) continue;
      const iS = stageIndexById.get(edge.sourceStageId) ?? 0;
      const iT = stageIndexById.get(edge.targetStageId) ?? 0;
      if (Math.abs(iT - iS) <= 1) {
        hiddenLinksCount += 1;
        continue;
      }
      const dstStage = stageById.get(edge.targetStageId);
      const cS = cellMap.get(edge.sourceStageId);
      const cT = cellMap.get(edge.targetStageId);
      const isCleanGeometry =
        cS && cT && (cS.col === cT.col || cS.row === cT.row);

      if (
        edge.diffStatus !== "unchanged" &&
        dstStage?.layer !== "external" &&
        isCleanGeometry
      ) {
        nonCrossingChords.push(edge);
      } else {
        hiddenLinksCount += 1;
      }
    }

    const chosenChord = nonCrossingChords.slice(0, 1);
    hiddenLinksCount += Math.max(0, nonCrossingChords.length - chosenChord.length);
    effectiveEdges = [...spine, ...chosenChord];
  }

  const activeFocusId = options.focusStageId ?? options.selectedStageId ?? null;
  const connectedStageIds = new Set<string>();
  const connectedEdgeIds = new Set<string>();
  if (activeFocusId) {
    connectedStageIds.add(activeFocusId);
    for (const e of effectiveEdges) {
      if (
        e.sourceStageId === activeFocusId ||
        e.targetStageId === activeFocusId
      ) {
        connectedStageIds.add(e.sourceStageId);
        connectedStageIds.add(e.targetStageId);
        connectedEdgeIds.add(e.id);
      }
    }
  }

  const rfNodes: Node<StageFlowNodeData>[] = stages.map((stage, index) => {
    const cell = cellMap.get(stage.id);
    const x = cell ? cell.box.x : index * colStep;
    const y = cell ? cell.box.y : 0;
    const meta = getStageVisualMeta(
      stage,
      snapshot.improvements ?? [],
      snapshot.pinnedChanges ?? []
    );

    const isHighlighted = Boolean(
      activeFocusId && connectedStageIds.has(stage.id)
    );
    const isDimmed = Boolean(activeFocusId && !connectedStageIds.has(stage.id));

    return {
      id: stage.id,
      type: "stageFlow",
      position: { x, y },
      sourcePosition: cell?.row === 1 ? Position.Left : Position.Right,
      targetPosition: cell?.row === 1 ? Position.Right : Position.Left,
      data: {
        stage,
        meta,
        isSelected: options.selectedStageId === stage.id,
        isDimmed,
        isHighlighted,
        highlightHotspots: Boolean(options.highlightHotspots),
        onSelectStage: options.onSelectStage ?? (() => {}),
        onDrillDownStage: options.onDrillDownStage ?? (() => {}),
        onOpenImprovement: options.onOpenImprovement ?? (() => {})
      }
    };
  });

  let midChannelTrack = 0;
  let topArcTrack = 0;
  let bottomArcTrack = 0;

  const rfEdges: Edge[] = effectiveEdges.map((edge) => {
    const stroke =
      edge.diffStatus === "added"
        ? "#10b981"
        : edge.diffStatus === "modified"
          ? "#f59e0b"
          : edge.diffStatus === "removed"
            ? "#f43f5e"
            : "#6366f1";

    const isRemoved = edge.diffStatus === "removed";
    const cleanedRawLabel = (edge.label || "").replace(/\s*\(\+\d+\)$/, "");
    const conciseLabel =
      cleanedRawLabel.length > 18
        ? `${cleanedRawLabel.slice(0, 17)}…`
        : cleanedRawLabel;

    const srcCell = cellMap.get(edge.sourceStageId);
    const dstCell = cellMap.get(edge.targetStageId);

    let sourceHandle = "source-right";
    let targetHandle = "target-left";
    let offset = 28;

    if (srcCell && dstCell) {
      if (srcCell.row === dstCell.row) {
        const colDelta = dstCell.col - srcCell.col;
        if (colDelta === 1) {
          sourceHandle = "source-right";
          targetHandle = "target-left";
          offset = 26;
        } else if (colDelta === -1) {
          sourceHandle = "source-left";
          targetHandle = "target-right";
          offset = 26;
        } else if (srcCell.row === 0) {
          sourceHandle = "source-top";
          targetHandle = "target-top";
          offset = 34 + topArcTrack * 32;
          topArcTrack += 1;
        } else {
          sourceHandle = "source-bottom";
          targetHandle = "target-bottom";
          offset = 34 + bottomArcTrack * 32;
          bottomArcTrack += 1;
        }
      } else if (srcCell.row < dstCell.row) {
        sourceHandle = "source-bottom";
        targetHandle = "target-top";
        offset = 32 + midChannelTrack * 32;
        midChannelTrack += 1;
      } else {
        sourceHandle = "source-top";
        targetHandle = "target-bottom";
        offset = 32 + midChannelTrack * 32;
        midChannelTrack += 1;
      }
    }

    const isDimmed = Boolean(activeFocusId && !connectedEdgeIds.has(edge.id));
    const isSpotlight = Boolean(activeFocusId && connectedEdgeIds.has(edge.id));

    return {
      id: edge.id,
      source: edge.sourceStageId,
      target: edge.targetStageId,
      sourceHandle,
      targetHandle,
      type: "smoothstep",
      pathOptions: {
        borderRadius: 16,
        offset
      },
      animated: !isDimmed,
      label: isDimmed ? undefined : conciseLabel || undefined,
      style: {
        stroke,
        strokeWidth: isSpotlight ? 2.8 : 2.2,
        strokeDasharray: isRemoved ? "6 5" : undefined,
        opacity: isDimmed ? 0.14 : 1,
        transition: "opacity 0.18s ease, stroke-width 0.18s ease"
      },
      labelStyle: {
        fill: "var(--fl-edge-label-text)",
        fontSize: 11,
        fontWeight: 500
      },
      labelBgStyle: {
        fill: "var(--fl-edge-label-bg)",
        stroke: "var(--fl-border-subtle)",
        strokeWidth: 1
      },
      labelBgPadding: [8, 4] as [number, number],
      labelBgBorderRadius: 999,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: stroke,
        width: 18,
        height: 18
      }
    } as Edge;
  });

  return { nodes: rfNodes, edges: rfEdges, hiddenLinksCount };
}

export function buildArchitectureGraph(
  snapshot: FlowLensSnapshot,
  filter: ArchitectureFilterState,
  options: {
    direction?: GraphDirection;
    selectedNodeId?: string | null;
    selectedEdgeId?: string | null;
    focusNodeId?: string | null;
    highlightHotspots?: boolean;
    onSelectNode?: (nodeId: string) => void;
    onSelectMethod?: (nodeId: string, methodId: string) => void;
    onOpenImprovement?: (improvementId: string) => void;
  } = {}
): {
  nodes: Node<ArchComponentNodeData>[];
  edges: Edge[];
  filtered: FilteredArchitectureResult;
} {
  const direction: GraphDirection = options.direction ?? "LR";
  const filtered = filterArchitectureElements(snapshot, filter);
  const aggregatedEdges = aggregateParallelEdges(filtered.edges);

  const heightById = new Map<string, number>();
  for (const node of filtered.nodes) {
    heightById.set(node.id, estimateArchCardHeight(node));
  }

  // Assign deterministic architectural rank columns + sub-column topological refinement
  const rawRank = new Map<string, number>();
  for (const node of filtered.nodes) {
    rawRank.set(node.id, LAYER_COLUMN_BASE[node.layer] ?? 4);
  }

  // Push direct intra-layer callees 1 sub-rank right (except `implements` edges so interfaces stay paired with implementers)
  for (const edge of aggregatedEdges) {
    if (edge.kind === "implements") continue;
    const rS = rawRank.get(edge.source);
    const rT = rawRank.get(edge.target);
    if (
      rS !== undefined &&
      rT !== undefined &&
      Math.floor(rS / 2) === Math.floor(rT / 2) &&
      rS === rT
    ) {
      const hasReverse = aggregatedEdges.some(
        (other) => other.source === edge.target && other.target === edge.source
      );
      if (!hasReverse && rT % 2 === 0) {
        rawRank.set(edge.target, rT + 1);
      }
    }
  }

  const distinctRanks = Array.from(new Set(rawRank.values())).sort(
    (a, b) => a - b
  );
  const initialCols: string[][] = distinctRanks.map((rk) =>
    filtered.nodes
      .filter((n) => rawRank.get(n.id) === rk)
      .sort((a, b) => {
        const diffDelta =
          DIFF_PRIORITY[a.diffStatus] - DIFF_PRIORITY[b.diffStatus];
        if (diffDelta !== 0) return diffDelta;
        return a.name.localeCompare(b.name);
      })
      .map((n) => n.id)
  );

  // Split ultra-tall columns (> 5 nodes) into balanced sub-columns so graph stays compact & readable
  const balancedCols: string[][] = [];
  for (const col of initialCols) {
    if (col.length <= 5) {
      balancedCols.push(col);
    } else {
      for (let i = 0; i < col.length; i += 5) {
        balancedCols.push(col.slice(i, i + 5));
      }
    }
  }

  const optimizedCols = minimizeColumnCrossings(
    balancedCols,
    aggregatedEdges.map((e) => ({ source: e.source, target: e.target }))
  );

  const boxMap = layoutColumnsCentered({
    orderedColumns: optimizedCols,
    widthOf: () => ARCH_CARD_WIDTH,
    heightOf: (id) => heightById.get(id) ?? 210,
    direction,
    rankGap: direction === "LR" ? 216 : 156,
    nodeGap: 58
  });
  const allBoxes = Array.from(boxMap.values());

  const activeFocusNodeId =
    options.focusNodeId ?? options.selectedNodeId ?? null;
  const connectedNodeIds = new Set<string>();
  const connectedEdgeIds = new Set<string>();
  if (activeFocusNodeId) {
    connectedNodeIds.add(activeFocusNodeId);
    for (const e of aggregatedEdges) {
      if (e.source === activeFocusNodeId || e.target === activeFocusNodeId) {
        connectedNodeIds.add(e.source);
        connectedNodeIds.add(e.target);
        connectedEdgeIds.add(e.id);
      }
    }
  }

  const sourcePos = direction === "LR" ? Position.Right : Position.Bottom;
  const targetPos = direction === "LR" ? Position.Left : Position.Top;

  const rfNodes: Node<ArchComponentNodeData>[] = filtered.nodes.map(
    (node, index) => {
      const box = boxMap.get(node.id);
      const cardHeight = heightById.get(node.id) ?? 210;
      const x = box ? box.x : (index % 3) * (ARCH_CARD_WIDTH + 180);
      const y = box ? box.y : Math.floor(index / 3) * (cardHeight + 90);

      const meta = getNodeVisualMeta(
        node,
        snapshot.improvements ?? [],
        snapshot.pinnedChanges ?? []
      );

      const isHighlighted = Boolean(
        activeFocusNodeId && connectedNodeIds.has(node.id)
      );
      const isDimmed = Boolean(
        activeFocusNodeId && !connectedNodeIds.has(node.id)
      );

      return {
        id: node.id,
        type: "archComponent",
        position: { x, y },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        data: {
          node,
          meta,
          isSelected: options.selectedNodeId === node.id,
          isDimmed,
          isHighlighted,
          highlightHotspots: Boolean(options.highlightHotspots),
          direction,
          onSelectNode: options.onSelectNode ?? (() => {}),
          onSelectMethod: options.onSelectMethod ?? (() => {}),
          onOpenImprovement: options.onOpenImprovement ?? (() => {})
        }
      };
    }
  );

  const rfEdges: Edge[] = aggregatedEdges.map((edge, idx) => {
    const pres = getEdgeVisualPresentation(edge);
    const isSelected =
      options.selectedEdgeId === edge.id ||
      (options.selectedEdgeId !== null &&
        options.selectedEdgeId !== undefined &&
        edge.underlyingEdgeIds.includes(options.selectedEdgeId));

    const srcBox = boxMap.get(edge.source);
    const dstBox = boxMap.get(edge.target);
    const routing =
      srcBox && dstBox
        ? selectOptimalHandles({
            sourceBox: srcBox,
            targetBox: dstBox,
            allBoxes,
            direction,
            edgeIndex: idx
          })
        : {
            sourceHandle: direction === "LR" ? "source-right" : "source-bottom",
            targetHandle: direction === "LR" ? "target-left" : "target-top",
            offset: 26
          };

    const isDimmed = Boolean(
      activeFocusNodeId && !connectedEdgeIds.has(edge.id)
    );
    const isSpotlight = Boolean(
      activeFocusNodeId && connectedEdgeIds.has(edge.id)
    );

    const effectiveLabel =
      edge.aggregatedCount > 1
        ? edge.label || `${edge.aggregatedCount} calls`
        : pres.canvasLabel;

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: routing.sourceHandle,
      targetHandle: routing.targetHandle,
      type: "smoothstep",
      pathOptions: {
        borderRadius: 16,
        offset: routing.offset
      },
      animated: !isDimmed && pres.animated,
      label: isDimmed ? undefined : effectiveLabel || undefined,
      style: {
        stroke: isSelected ? "#38bdf8" : pres.stroke,
        strokeWidth: isSelected
          ? pres.strokeWidth + 1.0
          : isSpotlight
            ? pres.strokeWidth + 0.5
            : pres.strokeWidth,
        strokeDasharray: pres.strokeDasharray,
        opacity: isDimmed ? 0.14 : 1,
        transition: "opacity 0.18s ease, stroke-width 0.18s ease"
      },
      labelStyle: {
        fill: "var(--fl-edge-label-text)",
        fontSize: 10.5,
        fontWeight: 500
      },
      labelBgStyle: {
        fill: "var(--fl-edge-label-bg)",
        stroke: pres.isLayerBypass
          ? "rgba(168, 85, 247, 0.45)"
          : "var(--fl-border-subtle)",
        strokeWidth: 1
      },
      labelBgPadding: [7, 3.5] as [number, number],
      labelBgBorderRadius: 999,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: isSelected ? "#38bdf8" : pres.stroke,
        width: 17,
        height: 17
      }
    } as Edge;
  });

  return { nodes: rfNodes, edges: rfEdges, filtered };
}

export interface NodeConnectionEntry {
  edge: ArchEdge;
  peerNode: ArchNode | undefined;
  peerName: string;
}

export function getNodeConnections(
  nodeId: string,
  nodes: ArchNode[],
  edges: ArchEdge[]
): {
  inboundCallers: NodeConnectionEntry[];
  outboundCalls: NodeConnectionEntry[];
} {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const inboundCallers = edges
    .filter((e) => e.target === nodeId)
    .map((edge) => {
      const peerNode = nodeById.get(edge.source);
      return {
        edge,
        peerNode,
        peerName: peerNode?.name ?? edge.source
      };
    });

  const outboundCalls = edges
    .filter((e) => e.source === nodeId)
    .map((edge) => {
      const peerNode = nodeById.get(edge.target);
      return {
        edge,
        peerNode,
        peerName: peerNode?.name ?? edge.target
      };
    });

  return { inboundCallers, outboundCalls };
}

export interface OmniboxPreview {
  kind: "github-pr" | "azdo-pr" | "compare" | "branch" | "local-path" | "empty";
  badge: string;
  detail: string;
}

export function parseOmniboxPreview(rawInput: string): OmniboxPreview {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      kind: "empty",
      badge: "Target",
      detail: "Paste GitHub/Azure DevOps PR URL, branch, base...head, or path"
    };
  }

  const ghPrMatch = trimmed.match(
    /^https?:\/\/([^/]+)\/([^/]+\/[^/]+)\/pull\/(\d+)/i
  );
  if (ghPrMatch) {
    return {
      kind: "github-pr",
      badge: `GitHub PR #${ghPrMatch[3]}`,
      detail: `${ghPrMatch[2]} on ${ghPrMatch[1]}`
    };
  }

  const adoPrMatch = trimmed.match(
    /^https?:\/\/(?:dev\.azure\.com\/[^/]+\/[^/]+|[^/]+\.visualstudio\.com\/[^/]+)\/_git\/([^/]+)\/pullrequest\/(\d+)/i
  );
  if (adoPrMatch) {
    return {
      kind: "azdo-pr",
      badge: `Azure DevOps PR #${adoPrMatch[2]}`,
      detail: `Repository ${decodeURIComponent(adoPrMatch[1])}`
    };
  }

  const urlCompareMatch = trimmed.match(
    /\/compare\/([^?#]+?)\.\.\.?([^?#]+)$/i
  );
  if (urlCompareMatch) {
    return {
      kind: "compare",
      badge: "Compare Range",
      detail: `${decodeURIComponent(urlCompareMatch[1])} → ${decodeURIComponent(
        urlCompareMatch[2]
      )}`
    };
  }

  const inlineCompareMatch = trimmed.match(/^([^\s.]+)\.\.\.?([^\s.]+)$/);
  if (inlineCompareMatch) {
    return {
      kind: "compare",
      badge: "Branch Diff",
      detail: `${inlineCompareMatch[1]} → ${inlineCompareMatch[2]}`
    };
  }

  const isWindowsPath = /^[a-zA-Z]:[\\/]/.test(trimmed);
  const isPosixPath =
    trimmed.startsWith("/") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../") ||
    trimmed === ".";
  if (isWindowsPath || isPosixPath) {
    return {
      kind: "local-path",
      badge: "Local Repo",
      detail: trimmed
    };
  }

  return {
    kind: "branch",
    badge: "Branch / Ref",
    detail: trimmed
  };
}
