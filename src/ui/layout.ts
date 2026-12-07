import { MarkerType, Position, type Edge, type Node } from "@xyflow/react";
import { synthesizeFallbackScenarios } from "./api";
import { translate, type TranslationKey } from "./i18n";
import type {
  ArchitectureLayer,
  ArchEdge,
  ArchNode,
  DecisionKind,
  DiffStatus,
  FlowCoverageSummary,
  MoleCodeSnapshot,
  FlowScenario,
  GraphDirection,
  ImprovementRecommendation,
  MainFlowEdge,
  MainFlowStage,
  MemberField,
  MemberMethod,
  PinnedChangeItem,
  ScenarioStep,
  SemanticZoomLevel,
  SubFlowCluster,
  SubFlowEdge,
  TriggerKind,
  UnreachedModuleItem,
  ViewMode,
  ZoomRung
} from "./types";

export const STAGE_CARD_WIDTH = 368;
export const STAGE_CARD_HEIGHT = 278;
export const SUBFLOW_CARD_WIDTH = 420;
export const SUBFLOW_CARD_HEIGHT = 264;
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

export function humanizeArchTitle(
  node: Pick<ArchNode, "name" | "displayName" | "kind" | "layer">
): string {
  if (node.displayName && node.displayName.trim().length > 0) {
    return node.displayName.trim();
  }
  let base = node.name.includes("/") ? node.name.split("/")[0] : node.name;
  if (node.kind === "interface" && /^I[A-Z]/.test(base)) {
    base = `${base.slice(1)} Contract`;
  } else if (/Controller$/i.test(base)) {
    base = `${base.replace(/Controller$/i, "")} Request Handler`;
  } else if (/Repository$/i.test(base)) {
    base = `${base.replace(/Repository$/i, "")} Persistence`;
  }
  return base
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\bSql\b/gi, "SQL")
    .replace(/\bHttp\b/gi, "HTTP")
    .replace(/\bApi\b/gi, "API")
    .replace(/\bUi\b/gi, "UI")
    .replace(/\bMcp\b/gi, "MCP")
    .replace(/\bCli\b/gi, "CLI")
    .replace(/\bAi\b/gi, "AI");
}

export function estimateArchCardHeight(node: ArchNode): number {
  const baseHeader = 86;
  const summaryBlock = node.summary ? 66 : 0;
  const diffCallout =
    node.diffStatus !== "unchanged" && node.diffSummary ? 44 : 0;
  const hotspotBar = (node.improvementIds?.length ?? 0) > 0 ? 38 : 0;
  return baseHeader + summaryBlock + diffCallout + hotspotBar;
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
  if (status === "unchanged") {
    return null;
  }
  return translate(`worldMap.diffBadges.${status}`);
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
    MoleCodeSnapshot,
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
    label = label
      ? translate("worldMap.edges.labelVia", { label, iface: edge.viaInterface })
      : translate("worldMap.edges.via", { iface: edge.viaInterface });
  } else if (isLayerBypass && !label) {
    label = translate("worldMap.edges.layerBypass");
  }

  const rawCanvasText = isLayerBypass
    ? translate("worldMap.edges.directLayerBypass")
    : (edge.label || "")
        .replace(/\(\)/g, "")
        .replace(
          /\bvia\s+I[A-Z][A-Za-z0-9_]*/g,
          translate("worldMap.edges.serviceContract")
        )
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .trim();

  let canvasLabel = rawCanvasText;
  if (canvasLabel.length > 26) {
    canvasLabel = `${canvasLabel.slice(0, 24)}…`;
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
      mergedLabel = base
        ? translate("worldMap.edges.labelWithCalls", { label: base, count: group.length })
        : translate("worldMap.edges.calls", { count: group.length });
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
  macroWidth?: number;
  macroHeight?: number;
  highlightHotspots: boolean;
  onSelectStage: (stageId: string) => void;
  onDrillDownStage: (stageId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

export interface StageContainerNodeData extends Record<string, unknown> {
  stage: MainFlowStage;
  width: number;
  height: number;
  subFlowCount: number;
  zoomLevel: SemanticZoomLevel;
  onSelectStage: (stageId: string) => void;
}

export interface SubFlowNodeData extends Record<string, unknown> {
  subFlow: SubFlowCluster;
  layer: ArchitectureLayer;
  isSelected: boolean;
  isDimmed?: boolean;
  isHighlighted?: boolean;
  highlightHotspots: boolean;
  onSelectSubFlow: (subFlowId: string) => void;
  onZoomIntoSubFlow: (subFlowId: string) => void;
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
  onOpenCode?: (nodeId: string) => void;
}

export function buildMainFlowGraph(
  snapshot: MoleCodeSnapshot,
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
  snapshot: MoleCodeSnapshot,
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
        ? edge.label ||
          translate("worldMap.edges.calls", { count: edge.aggregatedCount })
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
      badge: translate("worldMap.omniboxPreview.emptyBadge"),
      detail: translate("worldMap.omniboxPreview.emptyDetail")
    };
  }

  const ghPrMatch = trimmed.match(
    /^https?:\/\/([^/]+)\/([^/]+\/[^/]+)\/pull\/(\d+)/i
  );
  if (ghPrMatch) {
    return {
      kind: "github-pr",
      badge: translate("worldMap.omniboxPreview.githubPr", { number: ghPrMatch[3] }),
      detail: translate("worldMap.omniboxPreview.githubPrDetail", {
        repo: ghPrMatch[2],
        host: ghPrMatch[1]
      })
    };
  }

  const adoPrMatch = trimmed.match(
    /^https?:\/\/(?:dev\.azure\.com\/[^/]+\/[^/]+|[^/]+\.visualstudio\.com\/[^/]+)\/_git\/([^/]+)\/pullrequest\/(\d+)/i
  );
  if (adoPrMatch) {
    return {
      kind: "azdo-pr",
      badge: translate("worldMap.omniboxPreview.azdoPr", { number: adoPrMatch[2] }),
      detail: translate("worldMap.omniboxPreview.azdoPrDetail", {
        repo: decodeURIComponent(adoPrMatch[1])
      })
    };
  }

  const urlCompareMatch = trimmed.match(
    /\/compare\/([^?#]+?)\.\.\.?([^?#]+)$/i
  );
  if (urlCompareMatch) {
    return {
      kind: "compare",
      badge: translate("worldMap.omniboxPreview.compareRange"),
      detail: translate("worldMap.omniboxPreview.rangeDetail", {
        base: decodeURIComponent(urlCompareMatch[1]),
        head: decodeURIComponent(urlCompareMatch[2])
      })
    };
  }

  const inlineCompareMatch = trimmed.match(/^([^\s.]+)\.\.\.?([^\s.]+)$/);
  if (inlineCompareMatch) {
    return {
      kind: "compare",
      badge: translate("worldMap.omniboxPreview.branchDiff"),
      detail: translate("worldMap.omniboxPreview.rangeDetail", {
        base: inlineCompareMatch[1],
        head: inlineCompareMatch[2]
      })
    };
  }

  const unquoted = trimmed.replace(/^(["'])(.*)\1$/, "$2");
  const isWindowsPath = /^[a-zA-Z]:[\\/]/.test(unquoted) || unquoted.startsWith("\\\\");
  const isPosixPath =
    unquoted.startsWith("/") ||
    unquoted.startsWith("./") ||
    unquoted.startsWith("../") ||
    unquoted.startsWith("~") ||
    unquoted.startsWith("file://") ||
    unquoted === ".";
  if (isWindowsPath || isPosixPath) {
    return {
      kind: "local-path",
      badge: translate("worldMap.omniboxPreview.localRepo"),
      detail: unquoted
    };
  }

  return {
    kind: "branch",
    badge: translate("worldMap.omniboxPreview.branchRef"),
    detail: trimmed
  };
}

export interface WorldBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function resolveSemanticZoomLevel(
  zoom: number,
  current: SemanticZoomLevel = "macro"
): SemanticZoomLevel {
  if (current === "macro") {
    if (zoom >= 0.85) return "component";
    if (zoom >= 0.47) return "subflow";
    return "macro";
  }
  if (current === "subflow") {
    if (zoom <= 0.41) return "macro";
    if (zoom >= 0.85) return "component";
    return "subflow";
  }
  // current === "component"
  if (zoom <= 0.41) return "macro";
  if (zoom <= 0.79) return "subflow";
  return "component";
}

function ensureStageSubFlows(
  snapshot: MoleCodeSnapshot,
  stage: MainFlowStage,
  visibleNodeMap: Map<string, ArchNode>
): SubFlowCluster[] {
  const existing = (snapshot.mainFlow?.subFlows ?? []).filter(
    (sf) => sf.stageId === stage.id
  );
  if (existing.length > 0) {
    return existing
      .map((sf) => ({
        ...sf,
        nodeIds: sf.nodeIds.filter((id) => visibleNodeMap.has(id))
      }))
      .filter((sf) => sf.nodeIds.length > 0);
  }

  const stageNodes = stage.nodeIds
    .map((id) => visibleNodeMap.get(id))
    .filter((n): n is ArchNode => Boolean(n));
  if (stageNodes.length === 0) {
    return [];
  }

  // Fallback deterministic split into at most 2 sub-flows when mock snapshots omit subFlows
  const chunkSize = Math.ceil(stageNodes.length / Math.min(2, stageNodes.length));
  const result: SubFlowCluster[] = [];
  for (let i = 0; i < stageNodes.length; i += chunkSize) {
    const chunk = stageNodes.slice(i, i + chunkSize);
    result.push({
      id: `${stage.id}::auto-sf-${i}`,
      stageId: stage.id,
      order: result.length + 1,
      title:
        result.length === 0
          ? translate("worldMap.fallbackSubFlows.core", { stage: stage.title })
          : translate("worldMap.fallbackSubFlows.collaborators", { stage: stage.title }),
      role: stage.subtitle || translate("worldMap.fallbackSubFlows.role"),
      description: stage.description,
      nodeIds: chunk.map((c) => c.id),
      diffCounts: {
        added: chunk.filter((c) => c.diffStatus === "added").length,
        modified: chunk.filter((c) => c.diffStatus === "modified").length,
        removed: chunk.filter((c) => c.diffStatus === "removed").length
      },
      improvementIds: Array.from(
        new Set(chunk.flatMap((c) => c.improvementIds ?? []))
      ),
      externalDependencies: stage.externalDependencies
    });
  }
  return result;
}

export interface SemanticZoomFilterOptions {
  onlyChanged?: boolean;
  onlyImprovements?: boolean;
  searchQuery?: string;
  showAllLinks?: boolean;
}

export interface SemanticZoomBuildResult {
  nodes: Node[];
  edges: Edge[];
  stageBounds: Map<string, WorldBounds>;
  subFlowBounds: Map<string, WorldBounds>;
  visibleComponentCount: number;
  changedComponentCount: number;
  hiddenLinksCount: number;
}

/**
 * Builds the spatially anchored 3-level Semantic Zoom graph:
 * - `macro` (L1): Bold Macro Stage Cards occupying the exact Stage Territory `(x, y, width, height)`
 * - `subflow` (L2): Stage Container Frames at the exact same `(x, y, width, height)` holding Sub-Flow Cards
 * - `component` (L3): Stage Container Frames revealing constituent `ArchComponentNode`s in-place!
 */
export function buildSemanticZoomGraph(
  snapshot: MoleCodeSnapshot,
  zoomLevel: SemanticZoomLevel,
  filter: SemanticZoomFilterOptions = {},
  callbacks: {
    selectedElement?: { kind: string; id?: string; nodeId?: string } | null;
    focusId?: string | null;
    highlightHotspots?: boolean;
    onSelectStage?: (stageId: string) => void;
    onZoomIntoStage?: (stageId: string) => void;
    onSelectSubFlow?: (subFlowId: string) => void;
    onZoomIntoSubFlow?: (subFlowId: string) => void;
    onSelectNode?: (nodeId: string) => void;
    onSelectMethod?: (nodeId: string, methodId: string) => void;
    onOpenImprovement?: (improvementId: string) => void;
    onOpenCode?: (nodeId: string) => void;
  } = {}
): SemanticZoomBuildResult {
  const allNodes = snapshot.nodes ?? [];
  const allEdges = snapshot.edges ?? [];
  const blastIds = computeBlastRadiusNodeIds(allNodes, allEdges);

  const impNodeIds = new Set<string>();
  for (const imp of snapshot.improvements ?? []) {
    for (const nid of imp.affectedNodeIds ?? []) {
      impNodeIds.add(nid);
    }
  }

  const query = (filter.searchQuery ?? "").trim().toLowerCase();
  const stageById = new Map(
    (snapshot.mainFlow?.stages ?? []).map((s) => [s.id, s])
  );

  const visibleNodes = allNodes.filter((node) => {
    if (filter.onlyChanged && blastIds.size > 0 && !blastIds.has(node.id)) {
      return false;
    }
    if (filter.onlyImprovements) {
      const hasDirect = (node.improvementIds?.length ?? 0) > 0;
      if (!hasDirect && !impNodeIds.has(node.id)) {
        return false;
      }
    }
    if (query) {
      const st = node.stageId ? stageById.get(node.stageId) : undefined;
      const hay = [
        node.name,
        node.role ?? "",
        node.summary,
        node.filePath,
        st?.title ?? "",
        ...node.methods.map((m) => m.name)
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const visibleNodeMap = new Map(visibleNodes.map((n) => [n.id, n]));
  const rawStages = [...(snapshot.mainFlow?.stages ?? [])].sort(
    (a, b) => a.order - b.order
  );

  // Measure exact anchored Sub-Flow and Stage footprints from L3 component bounding boxes
  interface MeasuredSubFlow {
    subFlow: SubFlowCluster;
    relX: number;
    relY: number;
    width: number;
    height: number;
    compRelPositions: Array<{
      node: ArchNode;
      relX: number;
      relY: number;
      height: number;
    }>;
  }

  interface MeasuredStage {
    stage: MainFlowStage;
    width: number;
    height: number;
    subFlows: MeasuredSubFlow[];
  }

  const measuredStages: MeasuredStage[] = [];
  const compGapX = 48;
  const compGapY = 44;
  const sfGapX = 72;
  const sfGapY = 72;
  const stagePadX = 56;
  const stageHeaderH = 88;
  const stagePadBottom = 52;

  for (const stage of rawStages) {
    const sfs = ensureStageSubFlows(snapshot, stage, visibleNodeMap);
    if (sfs.length === 0) continue;

    const measuredSfs: MeasuredSubFlow[] = sfs.map((sf) => {
      const members = sf.nodeIds
        .map((id) => visibleNodeMap.get(id))
        .filter((n): n is ArchNode => Boolean(n));
      const compCols =
        members.length <= 1 ? 1 : members.length <= 4 ? 2 : 3;
      const compRows = Math.ceil(members.length / compCols);

      const rowHeights: number[] = Array.from({ length: compRows }, () => 0);
      members.forEach((m, idx) => {
        const r = Math.floor(idx / compCols);
        rowHeights[r] = Math.max(rowHeights[r], estimateArchCardHeight(m));
      });

      const rawCompW =
        compCols * ARCH_CARD_WIDTH + Math.max(0, compCols - 1) * compGapX + 28;
      const rawCompH =
        rowHeights.reduce((a, b) => a + b, 0) +
        Math.max(0, compRows - 1) * compGapY +
        28;

      const sfW = Math.max(SUBFLOW_CARD_WIDTH + 32, rawCompW);
      const sfH = Math.max(SUBFLOW_CARD_HEIGHT + 28, rawCompH);

      const startX = Math.round((sfW - (rawCompW - 28)) / 2);
      const startY = Math.round((sfH - (rawCompH - 28)) / 2);

      const compRelPositions: MeasuredSubFlow["compRelPositions"] = [];
      let curY = startY;
      for (let r = 0; r < compRows; r += 1) {
        for (let c = 0; c < compCols; c += 1) {
          const idx = r * compCols + c;
          if (idx >= members.length) break;
          const m = members[idx];
          compRelPositions.push({
            node: m,
            relX: startX + c * (ARCH_CARD_WIDTH + compGapX),
            relY: curY,
            height: estimateArchCardHeight(m)
          });
        }
        curY += rowHeights[r] + compGapY;
      }

      return {
        subFlow: sf,
        relX: 0,
        relY: 0,
        width: sfW,
        height: sfH,
        compRelPositions
      };
    });

    const sfCols = measuredSfs.length <= 1 ? 1 : 2;
    const sfRows = Math.ceil(measuredSfs.length / sfCols);
    const colWidths = Array.from({ length: sfCols }, () => 0);
    const rowHeights = Array.from({ length: sfRows }, () => 0);

    measuredSfs.forEach((msf, idx) => {
      const c = idx % sfCols;
      const r = Math.floor(idx / sfCols);
      colWidths[c] = Math.max(colWidths[c], msf.width);
      rowHeights[r] = Math.max(rowHeights[r], msf.height);
    });

    const innerW =
      colWidths.reduce((a, b) => a + b, 0) +
      Math.max(0, sfCols - 1) * sfGapX;
    const innerH =
      rowHeights.reduce((a, b) => a + b, 0) +
      Math.max(0, sfRows - 1) * sfGapY;

    const stageW = Math.max(860, innerW + stagePadX * 2);
    const stageH = Math.max(540, innerH + stageHeaderH + stagePadBottom);

    const offsetLeft = Math.round((stageW - innerW) / 2);
    const offsetTop = Math.round(
      stageHeaderH + (stageH - stageHeaderH - stagePadBottom - innerH) / 2
    );

    let yCursor = offsetTop;
    for (let r = 0; r < sfRows; r += 1) {
      let xCursor = offsetLeft;
      for (let c = 0; c < sfCols; c += 1) {
        const idx = r * sfCols + c;
        if (idx >= measuredSfs.length) break;
        const msf = measuredSfs[idx];
        msf.relX = xCursor + Math.round((colWidths[c] - msf.width) / 2);
        msf.relY = yCursor + Math.round((rowHeights[r] - msf.height) / 2);
        xCursor += colWidths[c] + sfGapX;
      }
      yCursor += rowHeights[r] + sfGapY;
    }

    measuredStages.push({
      stage,
      width: stageW,
      height: stageH,
      subFlows: measuredSfs
    });
  }

  // Place Macro Stage Territories on a balanced 2-column snake grid (for >=4 stages)
  // so aspect ratio fits BOTH narrow 820px Copilot Canvas AND 1520px Desktop cleanly!
  const gridCols =
    measuredStages.length <= 3 ? Math.max(1, measuredStages.length) : 2;
  const gridRows = Math.ceil(measuredStages.length / gridCols);
  const stageGapX = 220;
  const stageGapY = 210;

  const gridColWidths = Array.from({ length: gridCols }, () => 0);
  const gridRowHeights = Array.from({ length: gridRows }, () => 0);

  const stageGridCoords: Array<{ row: number; col: number }> =
    measuredStages.map((_, idx) => {
      const row = Math.floor(idx / gridCols);
      const posInRow = idx % gridCols;
      const col = row % 2 === 0 ? posInRow : gridCols - 1 - posInRow;
      gridColWidths[col] = Math.max(gridColWidths[col], measuredStages[idx].width);
      gridRowHeights[row] = Math.max(
        gridRowHeights[row],
        measuredStages[idx].height
      );
      return { row, col };
    });

  const colStartX: number[] = [];
  let accX = 60;
  for (let c = 0; c < gridCols; c += 1) {
    colStartX.push(accX);
    accX += gridColWidths[c] + stageGapX;
  }

  const rowStartY: number[] = [];
  let accY = 60;
  for (let r = 0; r < gridRows; r += 1) {
    rowStartY.push(accY);
    accY += gridRowHeights[r] + stageGapY;
  }

  const stageBounds = new Map<string, WorldBounds>();
  const subFlowBounds = new Map<string, WorldBounds>();
  const stageCellInfo = new Map<
    string,
    { row: number; col: number; box: PositionedBox }
  >();

  measuredStages.forEach((ms, idx) => {
    const { row, col } = stageGridCoords[idx];
    const sx =
      colStartX[col] + Math.round((gridColWidths[col] - ms.width) / 2);
    const sy =
      rowStartY[row] + Math.round((gridRowHeights[row] - ms.height) / 2);

    stageBounds.set(ms.stage.id, {
      x: sx,
      y: sy,
      width: ms.width,
      height: ms.height
    });
    stageCellInfo.set(ms.stage.id, {
      row,
      col,
      box: {
        id: ms.stage.id,
        col,
        x: sx,
        y: sy,
        width: ms.width,
        height: ms.height,
        centerX: sx + ms.width / 2,
        centerY: sy + ms.height / 2
      }
    });

    for (const msf of ms.subFlows) {
      subFlowBounds.set(msf.subFlow.id, {
        x: sx + msf.relX,
        y: sy + msf.relY,
        width: msf.width,
        height: msf.height
      });
    }
  });

  // LEVEL 1: MACRO SYSTEM FLOW
  if (zoomLevel === "macro") {
    const flowEdges = snapshot.mainFlow?.edges ?? [];
    const validStageIds = new Set(measuredStages.map((m) => m.stage.id));
    const dedupMap = new Map<string, MainFlowEdge>();
    for (const e of flowEdges) {
      if (
        validStageIds.has(e.sourceStageId) &&
        validStageIds.has(e.targetStageId) &&
        e.sourceStageId !== e.targetStageId
      ) {
        const k = `${e.sourceStageId}=>${e.targetStageId}`;
        if (!dedupMap.has(k)) dedupMap.set(k, e);
      }
    }

    const usedIds = new Set<string>();
    const spine: MainFlowEdge[] = [];
    for (let i = 0; i < measuredStages.length - 1; i += 1) {
      const sA = measuredStages[i].stage.id;
      const sB = measuredStages[i + 1].stage.id;
      const direct = dedupMap.get(`${sA}=>${sB}`);
      if (direct) {
        spine.push(direct);
        usedIds.add(direct.id);
      } else {
        spine.push({
          id: `macro-spine:${sA}=>${sB}`,
          sourceStageId: sA,
          targetStageId: sB,
          label: "",
          diffStatus: "unchanged",
          underlyingEdgeIds: []
        });
      }
    }

    let hiddenLinksCount = 0;
    const extraEdges: MainFlowEdge[] = [];
    for (const e of dedupMap.values()) {
      if (usedIds.has(e.id)) continue;
      if (filter.showAllLinks) {
        extraEdges.push(e);
      } else {
        const cS = stageCellInfo.get(e.sourceStageId);
        const cT = stageCellInfo.get(e.targetStageId);
        const dstStage = stageById.get(e.targetStageId);
        if (
          cS &&
          cT &&
          cS.col === cT.col &&
          Math.abs(cT.row - cS.row) === 1 &&
          e.diffStatus !== "unchanged" &&
          dstStage?.layer !== "external" &&
          extraEdges.length === 0
        ) {
          extraEdges.push(e);
        } else {
          hiddenLinksCount += 1;
        }
      }
    }

    const activeEdges = [...spine, ...extraEdges];
    const focusId = callbacks.focusId ?? null;
    const connectedIds = new Set<string>();
    const connectedEdgeIds = new Set<string>();
    if (focusId && validStageIds.has(focusId)) {
      connectedIds.add(focusId);
      for (const e of activeEdges) {
        if (e.sourceStageId === focusId || e.targetStageId === focusId) {
          connectedIds.add(e.sourceStageId);
          connectedIds.add(e.targetStageId);
          connectedEdgeIds.add(e.id);
        }
      }
    }

    const rfNodes: Node<StageFlowNodeData>[] = measuredStages.map((ms) => {
      const b = stageBounds.get(ms.stage.id)!;
      const cardW = Math.min(820, ms.width - 36);
      const cardH = Math.min(500, ms.height - 36);
      const cardX = b.x + Math.round((b.width - cardW) / 2);
      const cardY = b.y + Math.round((b.height - cardH) / 2);
      const meta = getStageVisualMeta(
        ms.stage,
        snapshot.improvements ?? [],
        snapshot.pinnedChanges ?? []
      );
      const isSelected =
        callbacks.selectedElement?.kind === "stage" &&
        callbacks.selectedElement.id === ms.stage.id;

      return {
        id: ms.stage.id,
        type: "stageFlow",
        position: { x: cardX, y: cardY },
        data: {
          stage: ms.stage,
          meta,
          macroWidth: cardW,
          macroHeight: cardH,
          isSelected,
          isDimmed: Boolean(
            connectedIds.size > 0 && !connectedIds.has(ms.stage.id)
          ),
          isHighlighted: Boolean(
            connectedIds.size > 0 && connectedIds.has(ms.stage.id)
          ),
          highlightHotspots: Boolean(callbacks.highlightHotspots),
          onSelectStage: callbacks.onSelectStage ?? (() => {}),
          onDrillDownStage: callbacks.onZoomIntoStage ?? (() => {}),
          onOpenImprovement: callbacks.onOpenImprovement ?? (() => {})
        }
      };
    });

    const rfEdges: Edge[] = activeEdges.map((edge, idx) => {
      const cS = stageCellInfo.get(edge.sourceStageId);
      const cT = stageCellInfo.get(edge.targetStageId);
      let sourceHandle = "source-right";
      let targetHandle = "target-left";
      let offset = 36;

      if (cS && cT) {
        if (cS.row === cT.row) {
          if (cT.col > cS.col) {
            sourceHandle = "source-right";
            targetHandle = "target-left";
          } else {
            sourceHandle = "source-left";
            targetHandle = "target-right";
          }
        } else if (cT.row > cS.row) {
          sourceHandle = "source-bottom";
          targetHandle = "target-top";
          offset = 42 + (idx % 3) * 28;
        } else {
          sourceHandle = "source-top";
          targetHandle = "target-bottom";
          offset = 42 + (idx % 3) * 28;
        }
      }

      const stroke =
        edge.diffStatus === "added"
          ? "#10b981"
          : edge.diffStatus === "modified"
            ? "#f59e0b"
            : edge.diffStatus === "removed"
              ? "#f43f5e"
              : "#6366f1";
      const isDimmed = Boolean(
        connectedIds.size > 0 && !connectedEdgeIds.has(edge.id)
      );

      return {
        id: edge.id,
        source: edge.sourceStageId,
        target: edge.targetStageId,
        sourceHandle,
        targetHandle,
        type: "smoothstep",
        pathOptions: { borderRadius: 24, offset },
        animated: !isDimmed,
        label: isDimmed ? undefined : edge.label || undefined,
        style: {
          stroke,
          strokeWidth: 4.2,
          strokeDasharray: edge.diffStatus === "removed" ? "10 8" : undefined,
          opacity: isDimmed ? 0.14 : 1
        },
        labelStyle: {
          fill: "var(--fl-edge-label-text)",
          fontSize: 20,
          fontWeight: 600
        },
        labelBgStyle: {
          fill: "var(--fl-edge-label-bg)",
          stroke: "var(--fl-border-subtle)",
          strokeWidth: 1.5
        },
        labelBgPadding: [14, 7] as [number, number],
        labelBgBorderRadius: 999,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 22,
          height: 22
        }
      } as Edge;
    });

    return {
      nodes: rfNodes,
      edges: rfEdges,
      stageBounds,
      subFlowBounds,
      visibleComponentCount: visibleNodes.length,
      changedComponentCount: blastIds.size,
      hiddenLinksCount
    };
  }

  // LEVEL 2: SUB-FLOWS INSIDE ANCHORED STAGE CONTAINERS
  if (zoomLevel === "subflow") {
    const rfNodes: Node[] = [];
    const sfBoxMap = new Map<string, PositionedBox>();
    let colCounter = 0;

    for (const ms of measuredStages) {
      const sb = stageBounds.get(ms.stage.id)!;
      rfNodes.push({
        id: `container:${ms.stage.id}`,
        type: "stageContainer",
        position: { x: sb.x, y: sb.y },
        selectable: false,
        draggable: false,
        zIndex: -1,
        data: {
          stage: ms.stage,
          width: sb.width,
          height: sb.height,
          subFlowCount: ms.subFlows.length,
          zoomLevel: "subflow",
          onSelectStage: callbacks.onSelectStage ?? (() => {})
        } satisfies StageContainerNodeData
      });

      for (const msf of ms.subFlows) {
        const sfb = subFlowBounds.get(msf.subFlow.id)!;
        const cardX =
          sfb.x + Math.round((sfb.width - SUBFLOW_CARD_WIDTH) / 2);
        const cardY =
          sfb.y + Math.round((sfb.height - SUBFLOW_CARD_HEIGHT) / 2);

        sfBoxMap.set(msf.subFlow.id, {
          id: msf.subFlow.id,
          col: colCounter++,
          x: cardX,
          y: cardY,
          width: SUBFLOW_CARD_WIDTH,
          height: SUBFLOW_CARD_HEIGHT,
          centerX: cardX + SUBFLOW_CARD_WIDTH / 2,
          centerY: cardY + SUBFLOW_CARD_HEIGHT / 2
        });
      }
    }

    const rawSfEdges = snapshot.mainFlow?.subFlowEdges ?? [];
    const validSfEdges = rawSfEdges.filter(
      (e) =>
        sfBoxMap.has(e.sourceSubFlowId) &&
        sfBoxMap.has(e.targetSubFlowId) &&
        e.sourceSubFlowId !== e.targetSubFlowId
    );

    // Ensure sequential connectivity if mock lacks explicit subFlowEdges
    const orderedSfIds = Array.from(sfBoxMap.keys());
    const effectiveSfEdges: SubFlowEdge[] =
      validSfEdges.length > 0
        ? validSfEdges.slice(0, filter.showAllLinks ? 40 : 16)
        : orderedSfIds.slice(0, -1).map((id, i) => ({
            id: `auto-sf:${id}=>${orderedSfIds[i + 1]}`,
            sourceSubFlowId: id,
            targetSubFlowId: orderedSfIds[i + 1],
            label: translate("worldMap.edges.flowsTo"),
            diffStatus: "unchanged"
          }));

    const focusId = callbacks.focusId ?? null;
    const connectedSfIds = new Set<string>();
    const connectedEdgeIds = new Set<string>();
    if (focusId && sfBoxMap.has(focusId)) {
      connectedSfIds.add(focusId);
      for (const e of effectiveSfEdges) {
        if (e.sourceSubFlowId === focusId || e.targetSubFlowId === focusId) {
          connectedSfIds.add(e.sourceSubFlowId);
          connectedSfIds.add(e.targetSubFlowId);
          connectedEdgeIds.add(e.id);
        }
      }
    }

    for (const ms of measuredStages) {
      for (const msf of ms.subFlows) {
        const box = sfBoxMap.get(msf.subFlow.id)!;
        const isSelected =
          callbacks.selectedElement?.kind === "subflow" &&
          callbacks.selectedElement.id === msf.subFlow.id;
        rfNodes.push({
          id: msf.subFlow.id,
          type: "subFlow",
          position: { x: box.x, y: box.y },
          zIndex: 2,
          data: {
            subFlow: msf.subFlow,
            layer: ms.stage.layer,
            isSelected,
            isDimmed: Boolean(
              connectedSfIds.size > 0 && !connectedSfIds.has(msf.subFlow.id)
            ),
            isHighlighted: Boolean(
              connectedSfIds.size > 0 && connectedSfIds.has(msf.subFlow.id)
            ),
            highlightHotspots: Boolean(callbacks.highlightHotspots),
            onSelectSubFlow: callbacks.onSelectSubFlow ?? (() => {}),
            onZoomIntoSubFlow: callbacks.onZoomIntoSubFlow ?? (() => {}),
            onOpenImprovement: callbacks.onOpenImprovement ?? (() => {})
          } satisfies SubFlowNodeData
        });
      }
    }

    const rfEdges: Edge[] = effectiveSfEdges.map((edge, idx) => {
      const bS = sfBoxMap.get(edge.sourceSubFlowId)!;
      const bT = sfBoxMap.get(edge.targetSubFlowId)!;
      const dx = bT.centerX - bS.centerX;
      const dy = bT.centerY - bS.centerY;

      let sourceHandle = "source-right";
      let targetHandle = "target-left";
      if (Math.abs(dy) > Math.abs(dx) * 0.9) {
        if (dy > 0) {
          sourceHandle = "source-bottom";
          targetHandle = "target-top";
        } else {
          sourceHandle = "source-top";
          targetHandle = "target-bottom";
        }
      } else if (dx < 0) {
        sourceHandle = "source-left";
        targetHandle = "target-right";
      }

      const stroke =
        edge.diffStatus === "added"
          ? "#10b981"
          : edge.diffStatus === "modified"
            ? "#f59e0b"
            : edge.diffStatus === "removed"
              ? "#f43f5e"
              : "#6366f1";
      const isDimmed = Boolean(
        connectedSfIds.size > 0 && !connectedEdgeIds.has(edge.id)
      );

      return {
        id: edge.id,
        source: edge.sourceSubFlowId,
        target: edge.targetSubFlowId,
        sourceHandle,
        targetHandle,
        type: "smoothstep",
        pathOptions: { borderRadius: 16, offset: 26 + (idx % 4) * 14 },
        animated: !isDimmed,
        label: isDimmed ? undefined : edge.label || undefined,
        style: {
          stroke,
          strokeWidth: 2.4,
          strokeDasharray: edge.diffStatus === "removed" ? "6 5" : undefined,
          opacity: isDimmed ? 0.14 : 0.92
        },
        labelStyle: {
          fill: "var(--fl-edge-label-text)",
          fontSize: 12.5,
          fontWeight: 550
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

    return {
      nodes: rfNodes,
      edges: rfEdges,
      stageBounds,
      subFlowBounds,
      visibleComponentCount: visibleNodes.length,
      changedComponentCount: blastIds.size,
      hiddenLinksCount: Math.max(0, validSfEdges.length - effectiveSfEdges.length)
    };
  }

  // LEVEL 3: DETAILED COMPONENTS IN-PLACE INSIDE ANCHORED STAGE CONTAINERS
  const rfNodes: Node[] = [];
  const compBoxMap = new Map<string, PositionedBox>();
  let seqCol = 0;

  for (const ms of measuredStages) {
    const sb = stageBounds.get(ms.stage.id)!;
    rfNodes.push({
      id: `container:${ms.stage.id}`,
      type: "stageContainer",
      position: { x: sb.x, y: sb.y },
      selectable: false,
      draggable: false,
      zIndex: -1,
      data: {
        stage: ms.stage,
        width: sb.width,
        height: sb.height,
        subFlowCount: ms.subFlows.length,
        zoomLevel: "component",
        onSelectStage: callbacks.onSelectStage ?? (() => {})
      } satisfies StageContainerNodeData
    });

    for (const msf of ms.subFlows) {
      const sfb = subFlowBounds.get(msf.subFlow.id)!;
      for (const cp of msf.compRelPositions) {
        const cx = sfb.x + cp.relX;
        const cy = sfb.y + cp.relY;
        compBoxMap.set(cp.node.id, {
          id: cp.node.id,
          col: seqCol++,
          x: cx,
          y: cy,
          width: ARCH_CARD_WIDTH,
          height: cp.height,
          centerX: cx + ARCH_CARD_WIDTH / 2,
          centerY: cy + cp.height / 2
        });
      }
    }
  }

  const visibleCompEdges = aggregateParallelEdges(
    allEdges.filter((e) => compBoxMap.has(e.source) && compBoxMap.has(e.target))
  );

  const focusNodeId = callbacks.focusId ?? null;
  const connectedCompIds = new Set<string>();
  const connectedCompEdgeIds = new Set<string>();
  if (focusNodeId && compBoxMap.has(focusNodeId)) {
    connectedCompIds.add(focusNodeId);
    for (const e of visibleCompEdges) {
      if (e.source === focusNodeId || e.target === focusNodeId) {
        connectedCompIds.add(e.source);
        connectedCompIds.add(e.target);
        connectedCompEdgeIds.add(e.id);
      }
    }
  }

  for (const ms of measuredStages) {
    for (const msf of ms.subFlows) {
      for (const cp of msf.compRelPositions) {
        const box = compBoxMap.get(cp.node.id)!;
        const meta = getNodeVisualMeta(
          cp.node,
          snapshot.improvements ?? [],
          snapshot.pinnedChanges ?? []
        );
        const isSelected =
          (callbacks.selectedElement?.kind === "node" &&
            callbacks.selectedElement.id === cp.node.id) ||
          (callbacks.selectedElement?.kind === "method" &&
            callbacks.selectedElement.nodeId === cp.node.id);

        rfNodes.push({
          id: cp.node.id,
          type: "archComponent",
          position: { x: box.x, y: box.y },
          zIndex: 2,
          data: {
            node: cp.node,
            meta,
            isSelected,
            isDimmed: Boolean(
              connectedCompIds.size > 0 && !connectedCompIds.has(cp.node.id)
            ),
            isHighlighted: Boolean(
              connectedCompIds.size > 0 && connectedCompIds.has(cp.node.id)
            ),
            highlightHotspots: Boolean(callbacks.highlightHotspots),
            direction: "LR",
            onSelectNode: callbacks.onSelectNode ?? (() => {}),
            onSelectMethod: callbacks.onSelectMethod ?? (() => {}),
            onOpenImprovement: callbacks.onOpenImprovement ?? (() => {}),
            onOpenCode: callbacks.onOpenCode
          } satisfies ArchComponentNodeData
        });
      }
    }
  }

  const rfEdges: Edge[] = visibleCompEdges.map((edge, idx) => {
    const bS = compBoxMap.get(edge.source)!;
    const bT = compBoxMap.get(edge.target)!;
    const dx = bT.centerX - bS.centerX;
    const dy = bT.centerY - bS.centerY;

    let sourceHandle = "source-right";
    let targetHandle = "target-left";
    if (Math.abs(dy) > Math.abs(dx) * 0.9) {
      if (dy > 0) {
        sourceHandle = "source-bottom";
        targetHandle = "target-top";
      } else {
        sourceHandle = "source-top";
        targetHandle = "target-bottom";
      }
    } else if (dx < 0) {
      sourceHandle = "source-left";
      targetHandle = "target-right";
    }

    const pres = getEdgeVisualPresentation(edge);
    const isDimmed = Boolean(
      connectedCompIds.size > 0 && !connectedCompEdgeIds.has(edge.id)
    );

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle,
      targetHandle,
      type: "smoothstep",
      pathOptions: { borderRadius: 16, offset: 24 + (idx % 4) * 12 },
      animated: !isDimmed && pres.animated,
      label: isDimmed ? undefined : pres.canvasLabel || undefined,
      style: {
        stroke: pres.stroke,
        strokeWidth: pres.strokeWidth,
        strokeDasharray: pres.strokeDasharray,
        opacity: isDimmed ? 0.14 : 0.92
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
        color: pres.stroke,
        width: 17,
        height: 17
      }
    } as Edge;
  });

  return {
    nodes: rfNodes,
    edges: rfEdges,
    stageBounds,
    subFlowBounds,
    visibleComponentCount: visibleNodes.length,
    changedComponentCount: blastIds.size,
    hiddenLinksCount: 0
  };
}

/* ============================================================================
   4-Rung Continuous "Bird's-Eye -> Microscope" Scenario Builders & True Diff
   ============================================================================ */

export const SCENARIO_CARD_WIDTH = 448;
export const SCENARIO_STEP_COMPACT_WIDTH = 412;
export const SCENARIO_STEP_EXPANDED_WIDTH = 486;

const TRIGGER_KINDS: readonly TriggerKind[] = [
  "http_route",
  "cli_command",
  "mcp_tool",
  "event_consumer",
  "scheduled_job",
  "ui_action",
  "orchestrator"
];

/** Display name of a flow trigger kind, in the active UI language. */
export function triggerKindLabel(kind: TriggerKind): string {
  return translate(`worldMap.triggerKinds.${kind}` as TranslationKey);
}

/**
 * Display names of trigger kinds. Each entry is a getter, so a read returns the
 * active UI language even though the record is built once.
 */
export const TRIGGER_KIND_LABELS: Readonly<Record<TriggerKind, string>> =
  Object.defineProperties(
    {} as Record<TriggerKind, string>,
    Object.fromEntries(
      TRIGGER_KINDS.map((kind) => [
        kind,
        { get: () => triggerKindLabel(kind), enumerable: true }
      ])
    )
  );

const DECISION_KIND_ICONS: Record<DecisionKind, string> = {
  guard: "⚡",
  branch: "🔀",
  retry: "🔁",
  loop: "🔄",
  try_catch: "🛡️",
  throw: "⚠️"
};

/** Badge (active UI language, read on access) and icon of each decision kind. */
export const DECISION_KIND_META: Readonly<
  Record<DecisionKind, { readonly badge: string; readonly icon: string }>
> = Object.fromEntries(
  (Object.keys(DECISION_KIND_ICONS) as DecisionKind[]).map((kind) => [
    kind,
    {
      get badge() {
        return translate(`worldMap.decisionKinds.${kind}` as TranslationKey);
      },
      icon: DECISION_KIND_ICONS[kind]
    }
  ])
) as Record<DecisionKind, { badge: string; icon: string }>;

export interface ParsedDiffLine {
  kind: "hunk" | "add" | "del" | "context" | "meta";
  content: string;
  rawLine: string;
  oldLine: number | null;
  newLine: number | null;
}

/**
 * Parses unified git diff hunks (`@@ -oldStart,oldCount +newStart,newCount @@`)
 * into true source/target file line numbers rather than 1..N patch indices.
 */
export function parseTrueDiffLines(
  diffHunk: string,
  fallbackStartLine = 1
): ParsedDiffLine[] {
  if (!diffHunk) {
    return [];
  }
  const rawLines = diffHunk.split(/\r?\n/);
  const parsed: ParsedDiffLine[] = [];
  let currentOld = Math.max(1, fallbackStartLine);
  let currentNew = Math.max(1, fallbackStartLine);
  let seenHunk = false;

  for (const rawLine of rawLines) {
    const hunkMatch = rawLine.match(
      /^@@\s*-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s*@@/
    );
    if (hunkMatch) {
      currentOld = Number.parseInt(hunkMatch[1], 10);
      currentNew = Number.parseInt(hunkMatch[2], 10);
      seenHunk = true;
      parsed.push({
        kind: "hunk",
        content: rawLine,
        rawLine,
        oldLine: null,
        newLine: null
      });
      continue;
    }

    const isFileMetaHeader =
      !seenHunk &&
      (rawLine.startsWith("diff --git") ||
        rawLine.startsWith("index ") ||
        rawLine.startsWith("--- ") ||
        rawLine.startsWith("+++ "));
    if (isFileMetaHeader || rawLine.startsWith("\\ No newline")) {
      parsed.push({
        kind: "meta",
        content: rawLine,
        rawLine,
        oldLine: null,
        newLine: null
      });
      continue;
    }

    if (rawLine.startsWith("+") && !rawLine.startsWith("+++ ")) {
      const nLine = currentNew;
      currentNew += 1;
      parsed.push({
        kind: "add",
        content: rawLine.slice(1),
        rawLine,
        oldLine: null,
        newLine: nLine
      });
      continue;
    }

    if (rawLine.startsWith("-") && !rawLine.startsWith("--- ")) {
      const oLine = currentOld;
      currentOld += 1;
      parsed.push({
        kind: "del",
        content: rawLine.slice(1),
        rawLine,
        oldLine: oLine,
        newLine: null
      });
      continue;
    }

    const oLine = currentOld;
    const nLine = currentNew;
    currentOld += 1;
    currentNew += 1;
    parsed.push({
      kind: "context",
      content: rawLine.startsWith(" ") ? rawLine.slice(1) : rawLine,
      rawLine,
      oldLine: oLine,
      newLine: nLine
    });
  }

  return parsed;
}

export function sanitizePlainTextLabel(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, "")
    .replace(/\b[A-Za-z0-9_]+Async\b/g, (m) =>
      m
        .replace(/Async$/, "")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    )
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveSnapshotScenarios(
  snapshot: MoleCodeSnapshot
): FlowScenario[] {
  const existing = snapshot.scenarios ?? [];
  const base =
    existing.length > 0
      ? existing
      : synthesizeFallbackScenarios({
          stages: snapshot.mainFlow?.stages ?? [],
          nodes: snapshot.nodes ?? [],
          edges: snapshot.edges ?? [],
          improvements: snapshot.improvements ?? [],
          narrative: snapshot.mainFlow?.narrative
        });

  // Preserve canonical "how the system works" rank order (Journey Roots -> Variants -> Downstream Flows)
  return [...base].sort((a, b) => a.rank - b.rank);
}

export function computeEffectiveFlowCoverage(
  snapshot: MoleCodeSnapshot
): FlowCoverageSummary {
  if (snapshot.flowCoverage) {
    return snapshot.flowCoverage;
  }
  const scenarios = resolveSnapshotScenarios(snapshot);
  const coveredSet = new Set<string>();
  for (const sc of scenarios) {
    for (const st of sc.steps) {
      if (st.nodeId) coveredSet.add(st.nodeId);
      for (const cid of st.collaboratorNodeIds ?? []) {
        coveredSet.add(cid);
      }
    }
  }

  const nonTrivialNodes = (snapshot.nodes ?? []).filter((n) => {
    if (
      n.kind === "external" ||
      n.kind === "interface" ||
      n.diffStatus === "removed"
    ) {
      return false;
    }
    const lower = n.name.toLowerCase();
    if (lower === "types" || lower === "demodata") {
      return false;
    }
    return true;
  });

  const coveredModuleIds: string[] = [];
  const unreachedModules: UnreachedModuleItem[] = [];
  for (const mod of nonTrivialNodes) {
    if (coveredSet.has(mod.id)) {
      coveredModuleIds.push(mod.id);
    } else {
      unreachedModules.push({
        nodeId: mod.id,
        name: mod.name,
        displayName: humanizeArchTitle(mod),
        filePath: mod.filePath,
        layer: mod.layer,
        kind: mod.kind,
        diffStatus: mod.diffStatus,
        reason:
          mod.layer === "shared" ? "utility_or_config" : "isolated_module"
      });
    }
  }

  return {
    totalNonTrivialModules: nonTrivialNodes.length,
    coveredModuleIds,
    coveredCount: coveredModuleIds.length,
    unreachedModules,
    detectedEntrypointCount: scenarios.filter((s) => !s.inferred).length,
    synthesizedFlowCount: scenarios.length
  };
}

export function resolveZoomRungFromViewport(
  zoom: number,
  current: ZoomRung
): ZoomRung {
  if (current === 4) {
    return 4;
  }
  if (current === 1) {
    if (zoom >= 0.92) return 3;
    if (zoom >= 0.54) return 2;
    return 1;
  }
  if (current === 2) {
    if (zoom <= 0.44) return 1;
    if (zoom >= 0.92) return 3;
    return 2;
  }
  // current === 3
  if (zoom <= 0.44) return 1;
  if (zoom <= 0.82) return 2;
  return 3;
}

export function zoomRungToSemanticLevel(rung: ZoomRung): SemanticZoomLevel {
  if (rung === 1) return "macro";
  if (rung === 2) return "subflow";
  return "component";
}

export function estimateScenarioCardHeight(scenario: FlowScenario): number {
  if (scenario.parentFlowId) {
    // Compact 2.5D Variant Tile tucked cleanly beneath its parent container!
    return 74;
  }
  const hasContained =
    (scenario.subFlowIds?.length ?? 0) > 0 ||
    (scenario.variantIds?.length ?? 0) > 0 ||
    (scenario.continuesInto?.length ?? 0) > 0;
  const stackBottomPad = hasContained ? 26 : 0;
  const contExtra = hasContained ? 44 : 0;
  const base = 262;
  const diffExtra =
    scenario.diffStatus !== "unchanged" && scenario.behavioralDiffSummary
      ? scenario.changeRationale
        ? 124
        : 86
      : 0;
  const extCount = Math.min(4, scenario.externalDependencies.length);
  const extExtra = extCount > 2 ? 58 : extCount > 0 ? 36 : 0;
  return base + diffExtra + extExtra + contExtra + stackBottomPad;
}

export interface ContinuationLinkInfo {
  flowId: string;
  title: string;
}

export interface ContainedSubFlowItem {
  flowId: string;
  title: string;
  triggerKind: TriggerKind;
  stepCount: number;
  diffStatus: DiffStatus;
  isVariant: boolean;
}

export interface ScenarioCardNodeData extends Record<string, unknown> {
  scenario: FlowScenario;
  isSelected: boolean;
  isActiveScenario: boolean;
  isExpandedInPlace?: boolean;
  expandedRegionWidth?: number;
  expandedRegionHeight?: number;
  isSiblingSoftened?: boolean;
  isDimmedOverlay?: boolean;
  continuesIntoLinks?: ContinuationLinkInfo[];
  containedSubFlows?: ContainedSubFlowItem[];
  highlightHotspots: boolean;
  onSelectScenario: (scenarioId: string) => void;
  onTraceSpine: (scenarioId: string) => void;
  onCollapseRegion?: (scenarioId: string) => void;
  onFollowContinuation?: (targetFlowId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

export interface UnreachedGroupNodeData extends Record<string, unknown> {
  coverage: FlowCoverageSummary;
  isDimmedOverlay?: boolean;
  onSelectNode: (nodeId: string) => void;
  onOpenCode: (nodeId: string) => void;
}

export function buildScenarioOverviewGraph(
  snapshot: MoleCodeSnapshot,
  filter: {
    onlyChanged?: boolean;
    searchQuery?: string;
  } = {},
  callbacks: {
    selectedScenarioId?: string | null;
    activeScenarioId?: string | null;
    expandedFlowIds?: ReadonlySet<string>;
    expandedStepIds?: ReadonlySet<string>;
    deepInlineCode?: boolean;
    playheadStepId?: string | null;
    selectedStepId?: string | null;
    highlightHotspots?: boolean;
    onSelectScenario?: (scenarioId: string) => void;
    onTraceSpine?: (scenarioId: string) => void;
    onCollapseRegion?: (scenarioId: string) => void;
    onSelectStep?: (scenarioId: string, stepId: string) => void;
    onInspectRules?: (stepId: string) => void;
    onOpenStepCode?: (scenarioId: string, stepId: string, line?: number) => void;
    onSelectCollaborator?: (nodeId: string) => void;
    onOpenNodeCode?: (nodeId: string) => void;
    onOpenImprovement?: (improvementId: string) => void;
  } = {}
): {
  nodes: Node[];
  edges: Edge[];
  scenarios: FlowScenario[];
  regionBounds: Map<string, WorldBounds>;
  stepBounds: Map<string, WorldBounds>;
  unreachedBounds: WorldBounds;
} {
  const allScenarios = resolveSnapshotScenarios(snapshot);
  const scenarioById = new Map(allScenarios.map((s) => [s.id, s]));
  const coverage = computeEffectiveFlowCoverage(snapshot);
  const query = (filter.searchQuery ?? "").trim().toLowerCase();
  const expandedFlows = callbacks.expandedFlowIds ?? new Set<string>();

  const matchesScenarioOverlay = (scen: FlowScenario): boolean => {
    if (filter.onlyChanged) {
      const hasChange =
        scen.diffStatus !== "unchanged" || scen.changedStepsCount > 0;
      if (!hasChange) return false;
    }
    if (query) {
      const hay = [
        scen.title,
        scen.triggerLabel,
        scen.story,
        scen.outcome,
        scen.behavioralDiffSummary ?? "",
        scen.variantLabel ?? "",
        ...scen.steps.flatMap((st) => [st.title, st.role, st.story, st.filePath])
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  };

  // Compute topological Journey Tier (`0` = Journey Roots, `1` = Downstream Layer, `2` = Shared Core)
  const isNarrowCanvas =
    typeof window !== "undefined" && window.innerWidth < 1040;
  const maxJourneyCols = isNarrowCanvas ? 2 : 3;

  const colByFlowId = new Map<string, number>();
  const resolveCol = (flowId: string, stack = new Set<string>()): number => {
    if (colByFlowId.has(flowId)) return colByFlowId.get(flowId)!;
    if (stack.has(flowId)) return 0;
    stack.add(flowId);
    const sc = scenarioById.get(flowId);
    if (!sc) return 0;
    if (sc.parentFlowId && scenarioById.has(sc.parentFlowId)) {
      const parentCol = resolveCol(sc.parentFlowId, stack);
      colByFlowId.set(flowId, parentCol);
      return parentCol;
    }
    const callers = (sc.calledFrom ?? []).filter((cid) => scenarioById.has(cid));
    if (callers.length === 0) {
      colByFlowId.set(flowId, 0);
      return 0;
    }
    let maxParentCol = 0;
    for (const cid of callers) {
      maxParentCol = Math.max(maxParentCol, resolveCol(cid, stack) + 1);
    }
    const clamped = Math.min(maxJourneyCols - 1, maxParentCol);
    colByFlowId.set(flowId, clamped);
    return clamped;
  };

  for (const sc of allScenarios) {
    resolveCol(sc.id);
  }

  // Group into primary+variants units per tier, then split tall tiers (>2 primaries) into landscape sub-columns
  // so the World Map fits widescreen & side-panel viewports at ~60-80% zoom instead of a tall 30% skyscraper!
  const unitsByTier = new Map<number, FlowScenario[][]>();
  const unitByPrimaryId = new Map<string, FlowScenario[]>();
  for (const sc of allScenarios) {
    const primaryKey = sc.parentFlowId ?? sc.id;
    const tier = colByFlowId.get(primaryKey) ?? 0;
    let unit = unitByPrimaryId.get(primaryKey);
    if (!unit) {
      unit = [];
      unitByPrimaryId.set(primaryKey, unit);
      const tierList = unitsByTier.get(tier) ?? [];
      tierList.push(unit);
      unitsByTier.set(tier, tierList);
    }
    unit.push(sc);
  }

  const maxUnitsPerVisualCol = isNarrowCanvas ? 2 : 2;
  const flowsByCol = new Map<number, FlowScenario[]>();
  let visualColCursor = 0;
  const sortedTiers = Array.from(unitsByTier.keys()).sort((a, b) => a - b);
  for (const tier of sortedTiers) {
    const tierUnits = unitsByTier.get(tier) ?? [];
    for (let i = 0; i < tierUnits.length; i += maxUnitsPerVisualCol) {
      const slice = tierUnits.slice(i, i + maxUnitsPerVisualCol);
      flowsByCol.set(visualColCursor, slice.flat());
      visualColCursor += 1;
    }
  }

  const activeColIndices = Array.from(flowsByCol.keys())
    .filter((c) => (flowsByCol.get(c)?.length ?? 0) > 0)
    .sort((a, b) => a - b);

  // Measure each flow region (compact tile vs expanded-in-place step graph!)
  interface FlowRegionPlan {
    scenario: FlowScenario;
    expanded: boolean;
    width: number;
    height: number;
    stepLayout?: {
      steps: ScenarioStep[];
      cardWidth: number;
      colGap: number;
      rowStartOffsets: number[];
      safeCols: number;
      collabsByStepId: Map<string, StepCollaboratorItem[]>;
      heightByStepId: Map<string, number>;
    };
  }

  const resolveContainedSubFlows = (
    sc: FlowScenario
  ): ContainedSubFlowItem[] => {
    const rawIds = Array.from(
      new Set([
        ...(sc.subFlowIds ?? []),
        ...(sc.variantIds ?? []),
        ...(sc.continuesInto ?? [])
      ])
    ).filter((id) => id !== sc.id && id !== sc.parentFlowId);

    return rawIds
      .map((id): ContainedSubFlowItem | null => {
        const sub = scenarioById.get(id);
        if (!sub) return null;
        return {
          flowId: sub.id,
          title: sub.variantLabel
            ? `${sub.variantLabel}`
            : sanitizePlainTextLabel(sub.title),
          triggerKind: sub.triggerKind,
          stepCount: sub.steps.length,
          diffStatus: sub.diffStatus,
          isVariant: Boolean(sub.parentFlowId === sc.id)
        };
      })
      .filter((x): x is ContainedSubFlowItem => x !== null);
  };

  const HEADER_HEIGHT_IN_EXPANDED_REGION = 152;
  const REGION_PAD_X = 28;
  const REGION_PAD_BOTTOM = 32;

  const planByFlowId = new Map<string, FlowRegionPlan>();
  for (const sc of allScenarios) {
    const isExp = expandedFlows.has(sc.id) && sc.steps.length > 0;
    if (!isExp) {
      const w = sc.parentFlowId ? SCENARIO_CARD_WIDTH - 24 : SCENARIO_CARD_WIDTH;
      planByFlowId.set(sc.id, {
        scenario: sc,
        expanded: false,
        width: w,
        height: estimateScenarioCardHeight(sc)
      });
      continue;
    }

    const orderedSteps = [...sc.steps].sort((a, b) => a.order - b.order);
    const anyStepRuleExpanded =
      Boolean(callbacks.deepInlineCode) ||
      orderedSteps.some((st) => Boolean(callbacks.expandedStepIds?.has(st.id)));
    const stepCardWidth = anyStepRuleExpanded
      ? SCENARIO_STEP_EXPANDED_WIDTH
      : SCENARIO_STEP_COMPACT_WIDTH;
    const stepColGap = 76;
    const stepRowGap = 78;
    const safeCols =
      isNarrowCanvas || orderedSteps.length <= 1
        ? 1
        : Math.min(2, orderedSteps.length);
    const totalStepRows = Math.ceil(orderedSteps.length / safeCols);

    const collabsByStepId = new Map<string, StepCollaboratorItem[]>();
    const heightByStepId = new Map<string, number>();
    for (const st of orderedSteps) {
      const collabs = resolveStepCollaborators(st, snapshot);
      collabsByStepId.set(st.id, collabs);
      const stepOpen =
        Boolean(callbacks.deepInlineCode) ||
        Boolean(callbacks.expandedStepIds?.has(st.id));
      heightByStepId.set(
        st.id,
        estimateScenarioStepHeight(
          st,
          stepOpen,
          collabs.length,
          Boolean(callbacks.deepInlineCode)
        )
      );
    }

    const rowHeights = Array.from({ length: totalStepRows }, () => 0);
    orderedSteps.forEach((st, idx) => {
      const r = Math.floor(idx / safeCols);
      rowHeights[r] = Math.max(
        rowHeights[r] ?? 0,
        heightByStepId.get(st.id) ?? 280
      );
    });

    const rowStartOffsets: number[] = [];
    let relY = HEADER_HEIGHT_IN_EXPANDED_REGION;
    for (let r = 0; r < totalStepRows; r += 1) {
      rowStartOffsets.push(relY);
      relY += (rowHeights[r] ?? 280) + stepRowGap;
    }

    const containedCount = resolveContainedSubFlows(sc).length;
    const containedSubFlowsDeckHeight = containedCount > 0 ? 108 : 0;

    const innerStepsWidth =
      safeCols * stepCardWidth + Math.max(0, safeCols - 1) * stepColGap;
    const regionWidth = Math.max(
      SCENARIO_CARD_WIDTH,
      innerStepsWidth + REGION_PAD_X * 2
    );
    const regionHeight = Math.max(
      380,
      relY - stepRowGap + containedSubFlowsDeckHeight + REGION_PAD_BOTTOM
    );

    planByFlowId.set(sc.id, {
      scenario: sc,
      expanded: true,
      width: regionWidth,
      height: regionHeight,
      stepLayout: {
        steps: orderedSteps,
        cardWidth: stepCardWidth,
        colGap: stepColGap,
        rowStartOffsets,
        safeCols,
        collabsByStepId,
        heightByStepId
      }
    });
  }

  const COL_GAP = 84;
  const ROW_GAP = 46;
  const VARIANT_GAP = 12;

  const rfNodes: Node[] = [];
  const rfEdges: Edge[] = [];
  const regionBounds = new Map<string, WorldBounds>();
  const stepBounds = new Map<string, WorldBounds>();
  const colSlots: Array<{ x: number; width: number; bottomY: number }> = [];

  let curColX = 60;
  let maxBottomY = 60;

  for (const colIdx of activeColIndices) {
    const colFlows = flowsByCol.get(colIdx) ?? [];
    let colMaxWidth = SCENARIO_CARD_WIDTH;
    for (const sc of colFlows) {
      colMaxWidth = Math.max(
        colMaxWidth,
        planByFlowId.get(sc.id)?.width ?? SCENARIO_CARD_WIDTH
      );
    }

    let curY = 60;
    for (let idx = 0; idx < colFlows.length; idx += 1) {
      const sc = colFlows[idx];
      const plan = planByFlowId.get(sc.id)!;
      const indentX = sc.parentFlowId && !plan.expanded ? 24 : 0;
      const regionX = curColX + indentX;
      const regionY = curY;

      regionBounds.set(sc.id, {
        x: regionX,
        y: regionY,
        width: plan.width,
        height: plan.height
      });

      const isDimmed = !matchesScenarioOverlay(sc);
      const containedSubFlows = resolveContainedSubFlows(sc);
      const continuesIntoLinks: ContinuationLinkInfo[] = (
        sc.continuesInto ?? []
      )
        .map((targetId) => {
          const targetSc = scenarioById.get(targetId);
          return targetSc
            ? {
                flowId: targetSc.id,
                title: sanitizePlainTextLabel(targetSc.title)
              }
            : null;
        })
        .filter((item): item is ContinuationLinkInfo => item !== null);

      rfNodes.push({
        id: `scenario:${sc.id}`,
        type: "scenarioCard",
        position: { x: regionX, y: regionY },
        zIndex: plan.expanded ? 0 : 2,
        data: {
          scenario: sc,
          isSelected: callbacks.selectedScenarioId === sc.id,
          isActiveScenario: callbacks.activeScenarioId === sc.id,
          isExpandedInPlace: plan.expanded,
          expandedRegionWidth: plan.expanded ? plan.width : undefined,
          expandedRegionHeight: plan.expanded ? plan.height : undefined,
          isSiblingSoftened: expandedFlows.size > 0 && !plan.expanded,
          isDimmedOverlay: isDimmed,
          continuesIntoLinks,
          containedSubFlows,
          highlightHotspots: Boolean(callbacks.highlightHotspots),
          onSelectScenario: callbacks.onSelectScenario ?? (() => {}),
          onTraceSpine: callbacks.onTraceSpine ?? (() => {}),
          onCollapseRegion: callbacks.onCollapseRegion,
          onFollowContinuation: callbacks.onTraceSpine,
          onOpenImprovement: callbacks.onOpenImprovement ?? (() => {})
        }
      });

      if (plan.expanded && plan.stepLayout) {
        const sl = plan.stepLayout;
        const cellCoords = new Map<string, { row: number; col: number }>();

        sl.steps.forEach((step, sIdx) => {
          const r = Math.floor(sIdx / sl.safeCols);
          const colInRow = sIdx % sl.safeCols;
          const c =
            r % 2 === 0 ? colInRow : Math.max(0, sl.safeCols - 1 - colInRow);
          const sx = regionX + REGION_PAD_X + c * (sl.cardWidth + sl.colGap);
          const sy = regionY + (sl.rowStartOffsets[r] ?? HEADER_HEIGHT_IN_EXPANDED_REGION);
          const sh = sl.heightByStepId.get(step.id) ?? 280;

          stepBounds.set(step.id, {
            x: sx,
            y: sy,
            width: sl.cardWidth,
            height: sh
          });
          cellCoords.set(step.id, { row: r, col: c });

          const stepContLinks: ContinuationLinkInfo[] = (
            step.continuesInto ?? []
          )
            .map((tid) => {
              const tsc = scenarioById.get(tid);
              return tsc
                ? { flowId: tsc.id, title: sanitizePlainTextLabel(tsc.title) }
                : null;
            })
            .filter((item): item is ContinuationLinkInfo => item !== null);

          const stepMatchesOverlay =
            (!filter.onlyChanged || step.diffStatus !== "unchanged") &&
            (!query ||
              [step.title, step.role, step.story, step.filePath]
                .join(" ")
                .toLowerCase()
                .includes(query));

          rfNodes.push({
            id: `step:${step.id}`,
            type: "scenarioStep",
            position: { x: sx, y: sy },
            zIndex: 5,
            sourcePosition: r % 2 === 1 ? Position.Left : Position.Right,
            targetPosition: r % 2 === 1 ? Position.Right : Position.Left,
            data: {
              scenarioId: sc.id,
              step,
              expanded: Boolean(callbacks.expandedStepIds?.has(step.id)),
              collaborators: sl.collabsByStepId.get(step.id) ?? [],
              continuesIntoLinks: stepContLinks,
              isDimmedOverlay: !stepMatchesOverlay,
              isPlayheadActive: callbacks.playheadStepId === step.id,
              isSelected: callbacks.selectedStepId === step.id,
              highlightHotspots: Boolean(callbacks.highlightHotspots),
              onSelectStep: (sid: string) =>
                callbacks.onSelectStep?.(sc.id, sid),
              onInspectRules: callbacks.onInspectRules ?? (() => {}),
              onOpenCode: (sid: string, ln?: number) =>
                callbacks.onOpenStepCode?.(sc.id, sid, ln),
              onSelectCollaborator: callbacks.onSelectCollaborator ?? (() => {}),
              onFollowContinuation: callbacks.onTraceSpine,
              onOpenImprovement: callbacks.onOpenImprovement ?? (() => {})
            }
          });
        });

        for (let i = 0; i < sl.steps.length - 1; i += 1) {
          const srcStep = sl.steps[i];
          const dstStep = sl.steps[i + 1];
          const cS = cellCoords.get(srcStep.id)!;
          const cT = cellCoords.get(dstStep.id)!;

          let sourceHandle = "source-right";
          let targetHandle = "target-left";
          if (cS.row < cT.row) {
            sourceHandle = "source-bottom";
            targetHandle = "target-top";
          } else if (cS.row % 2 === 1 && cT.row === cS.row) {
            sourceHandle = "source-left";
            targetHandle = "target-right";
          }

          const edgeDiff: DiffStatus =
            dstStep.diffStatus === "added" || srcStep.diffStatus === "added"
              ? "added"
              : dstStep.diffStatus === "modified" ||
                  srcStep.diffStatus === "modified"
                ? "modified"
                : "unchanged";

          const strokeColor =
            edgeDiff === "added"
              ? "#10b981"
              : edgeDiff === "modified"
                ? "#f59e0b"
                : "#6366f1";

          rfEdges.push({
            id: `inline-step-edge:${srcStep.id}->${dstStep.id}`,
            source: `step:${srcStep.id}`,
            target: `step:${dstStep.id}`,
            sourceHandle,
            targetHandle,
            type: "smoothstep",
            animated: edgeDiff !== "unchanged",
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 16,
              height: 16,
              color: strokeColor
            },
            style: {
              stroke: strokeColor,
              strokeWidth: edgeDiff !== "unchanged" ? 2.4 : 1.9
            }
          });
        }
      }

      const nextFlow = colFlows[idx + 1];
      const nextIsSiblingOrChildVariant = Boolean(nextFlow?.parentFlowId);
      curY += plan.height + (nextIsSiblingOrChildVariant ? VARIANT_GAP : ROW_GAP);
    }

    const colBottom = curY - ROW_GAP;
    colSlots.push({ x: curColX, width: colMaxWidth, bottomY: colBottom });
    maxBottomY = Math.max(maxBottomY, colBottom);
    curColX += colMaxWidth + COL_GAP;
  }

  // Add Connected Journey Continuation Edges (`continuesInto`) across the World Map!
  const seenJourneyEdgeIds = new Set<string>();
  for (const srcFlow of allScenarios) {
    if (srcFlow.parentFlowId) {
      continue;
    }
    const srcExpanded = expandedFlows.has(srcFlow.id);
    for (const dstId of srcFlow.continuesInto ?? []) {
      if (!scenarioById.has(dstId) || dstId === srcFlow.id) {
        continue;
      }
      let sourceNodeId = `scenario:${srcFlow.id}`;
      if (srcExpanded) {
        const handoffStep = srcFlow.steps.find((st) =>
          st.continuesInto?.includes(dstId)
        );
        if (handoffStep) {
          sourceNodeId = `step:${handoffStep.id}`;
        }
      }

      const edgeId = `journey:${sourceNodeId}->scenario:${dstId}`;
      if (seenJourneyEdgeIds.has(edgeId)) continue;
      seenJourneyEdgeIds.add(edgeId);

      const dstSc = scenarioById.get(dstId)!;
      const isChangedLink =
        srcFlow.diffStatus !== "unchanged" && dstSc.diffStatus !== "unchanged";
      const linkColor = isChangedLink ? "#f59e0b" : "#38bdf8";

      rfEdges.push({
        id: edgeId,
        source: sourceNodeId,
        target: `scenario:${dstId}`,
        sourceHandle: "source-right",
        targetHandle: "target-left",
        type: "smoothstep",
        animated: true,
        label: translate("worldMap.edges.continuesIn"),
        labelStyle: {
          fill: "#e2e8f0",
          fontSize: 10.5,
          fontWeight: 650
        },
        labelBgStyle: {
          fill: "rgba(15, 23, 42, 0.88)",
          stroke: "rgba(56, 189, 248, 0.35)",
          strokeWidth: 1
        },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color: linkColor
        },
        style: {
          stroke: linkColor,
          strokeWidth: 2.1,
          strokeDasharray: "6 4",
          opacity:
            !matchesScenarioOverlay(srcFlow) && !matchesScenarioOverlay(dstSc)
              ? 0.32
              : 0.92
        }
      });
    }
  }

  // Place the Coverage / "Not part of any flow" group into the shortest column slot so total vertical height stays compact!
  const shortestSlot =
    colSlots.length > 0
      ? [...colSlots].sort((a, b) => a.bottomY - b.bottomY)[0]!
      : { x: 60, width: SCENARIO_CARD_WIDTH, bottomY: 12 };
  const unreachedX = shortestSlot.x;
  const unreachedY = allScenarios.length > 0 ? shortestSlot.bottomY + 46 : 60;
  const unreachedWidth = shortestSlot.width;
  const unreachedRows = Math.min(6, coverage.unreachedModules.length);
  const unreachedHeight =
    coverage.unreachedModules.length > 0 ? 96 + unreachedRows * 48 : 82;

  const unreachedBounds: WorldBounds = {
    x: unreachedX,
    y: unreachedY,
    width: unreachedWidth,
    height: unreachedHeight
  };

  const unreachedDimmed =
    Boolean(filter.onlyChanged) &&
    !coverage.unreachedModules.some((m) => m.diffStatus !== "unchanged");

  rfNodes.push({
    id: "unreached-modules-group",
    type: "unreachedGroup",
    position: { x: unreachedX, y: unreachedY },
    style: { width: `${unreachedWidth}px` },
    data: {
      coverage,
      isDimmedOverlay: unreachedDimmed,
      onSelectNode: callbacks.onSelectCollaborator ?? (() => {}),
      onOpenCode: callbacks.onOpenNodeCode ?? (() => {})
    }
  });

  return {
    nodes: rfNodes,
    edges: rfEdges,
    scenarios: allScenarios,
    regionBounds,
    stepBounds,
    unreachedBounds
  };
}

export interface StepCollaboratorItem {
  nodeId: string;
  title: string;
  role: string;
  diffStatus: DiffStatus;
  diBadge?: string;
}

export function resolveStepCollaborators(
  step: ScenarioStep,
  snapshot: MoleCodeSnapshot
): StepCollaboratorItem[] {
  const nodeById = new Map((snapshot.nodes ?? []).map((n) => [n.id, n]));
  const ids = Array.from(
    new Set([step.nodeId, ...(step.collaboratorNodeIds ?? [])].filter(Boolean))
  );

  return ids
    .map((id): StepCollaboratorItem | null => {
      const node = nodeById.get(id);
      if (!node) {
        return null;
      }
      const viaEdge = (snapshot.edges ?? []).find(
        (e) => e.target === node.id && Boolean(e.viaInterface)
      );
      const iface = viaEdge?.viaInterface ?? node.implementsInterfaces?.[0];
      const diBadge =
        iface && node.kind !== "interface"
          ? `${iface} → ${node.name}`
          : undefined;

      return {
        nodeId: node.id,
        title: humanizeArchTitle(node),
        role: node.role || `${node.layer.toUpperCase()} ${node.kind}`,
        diffStatus: node.diffStatus,
        diBadge
      };
    })
    .filter((item): item is StepCollaboratorItem => item !== null);
}

export function estimateScenarioStepHeight(
  step: ScenarioStep,
  expanded: boolean,
  collaboratorsCount = 1,
  includeInlineCode = false
): number {
  const baseCompact =
    264 +
    (step.diffStatus !== "unchanged" && step.behavioralChange ? 54 : 0) +
    (step.externalDependencies.length > 0 ? 34 : 0) +
    ((step.continuesInto?.length ?? 0) > 0 ? 36 : 0);

  if (!expanded) {
    return baseCompact;
  }

  const collabBlock = collaboratorsCount > 0 ? 44 + collaboratorsCount * 36 : 0;
  const decisionsBlock =
    step.decisions.length > 0 ? 44 + step.decisions.length * 68 : 42;
  const contractsBlock =
    step.contracts.length > 0
      ? 42 +
        step.contracts.reduce(
          (acc, ct) => acc + 42 + ct.fields.length * 26,
          0
        )
      : 0;
  const inlineCodeBlock =
    includeInlineCode && (step.diffHunk || step.codeSnippet) ? 248 : 0;

  return (
    baseCompact +
    collabBlock +
    decisionsBlock +
    contractsBlock +
    inlineCodeBlock +
    48
  );
}

export interface ScenarioStepNodeData extends Record<string, unknown> {
  scenarioId: string;
  step: ScenarioStep;
  expanded: boolean;
  collaborators: StepCollaboratorItem[];
  continuesIntoLinks?: ContinuationLinkInfo[];
  isDimmedOverlay?: boolean;
  isPlayheadActive: boolean;
  isSelected: boolean;
  highlightHotspots: boolean;
  onSelectStep: (stepId: string) => void;
  onInspectRules: (stepId: string) => void;
  onOpenCode: (stepId: string, line?: number) => void;
  onSelectCollaborator: (nodeId: string) => void;
  onFollowContinuation?: (targetFlowId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

export function buildScenarioSpineGraph(
  snapshot: MoleCodeSnapshot,
  scenarioId: string | null | undefined,
  options: {
    expanded: boolean;
    expandedStepIds?: ReadonlySet<string>;
    deepInlineCode?: boolean;
    onlyChanged?: boolean;
    searchQuery?: string;
    playheadStepId?: string | null;
    selectedStepId?: string | null;
    highlightHotspots?: boolean;
    onSelectStep?: (stepId: string) => void;
    onInspectRules?: (stepId: string) => void;
    onOpenCode?: (stepId: string, line?: number) => void;
    onSelectCollaborator?: (nodeId: string) => void;
    onFollowContinuation?: (targetFlowId: string) => void;
    onOpenImprovement?: (improvementId: string) => void;
  }
): {
  nodes: Node<ScenarioStepNodeData>[];
  edges: Edge[];
  stepBounds: Map<string, WorldBounds>;
  activeScenario: FlowScenario | null;
  visibleSteps: ScenarioStep[];
} {
  const scenarios = resolveSnapshotScenarios(snapshot);
  const scenarioById = new Map(scenarios.map((s) => [s.id, s]));
  const activeScenario =
    scenarios.find((s) => s.id === scenarioId) ?? scenarios[0] ?? null;

  if (!activeScenario) {
    return {
      nodes: [],
      edges: [],
      stepBounds: new Map(),
      activeScenario: null,
      visibleSteps: []
    };
  }

  const query = (options.searchQuery ?? "").trim().toLowerCase();
  const visibleSteps = [...activeScenario.steps].sort(
    (a, b) => a.order - b.order
  );

  const anyStepExpanded =
    options.expanded ||
    Boolean(options.deepInlineCode) ||
    Boolean(options.expandedStepIds && options.expandedStepIds.size > 0);
  const cardWidth = anyStepExpanded
    ? SCENARIO_STEP_EXPANDED_WIDTH
    : SCENARIO_STEP_COMPACT_WIDTH;
  const colGap = anyStepExpanded ? 116 : 96;
  const rowGap = anyStepExpanded ? 124 : 104;

  const isNarrowCanvas =
    typeof window !== "undefined" && window.innerWidth < 1080;
  const maxCols = isNarrowCanvas || anyStepExpanded ? 2 : 3;
  const cols =
    visibleSteps.length <= 3
      ? Math.min(visibleSteps.length, maxCols)
      : Math.min(maxCols, Math.ceil(visibleSteps.length / 2));
  const safeCols = Math.max(1, cols);
  const totalRows = Math.ceil(visibleSteps.length / safeCols);

  const collabsByStepId = new Map<string, StepCollaboratorItem[]>();
  const heightByStepId = new Map<string, number>();

  for (const step of visibleSteps) {
    const collabs = resolveStepCollaborators(step, snapshot);
    collabsByStepId.set(step.id, collabs);
    const stepIsExpanded =
      options.expanded ||
      Boolean(options.deepInlineCode) ||
      Boolean(options.expandedStepIds?.has(step.id));
    heightByStepId.set(
      step.id,
      estimateScenarioStepHeight(
        step,
        stepIsExpanded,
        collabs.length,
        Boolean(options.deepInlineCode)
      )
    );
  }

  const rowMaxHeights = Array.from({ length: totalRows }, () => 0);
  visibleSteps.forEach((st, idx) => {
    const r = Math.floor(idx / safeCols);
    rowMaxHeights[r] = Math.max(
      rowMaxHeights[r] ?? 0,
      heightByStepId.get(st.id) ?? 280
    );
  });

  const rowStartY: number[] = [];
  let accumY = 60;
  for (let r = 0; r < totalRows; r += 1) {
    rowStartY.push(accumY);
    accumY += (rowMaxHeights[r] ?? 280) + rowGap;
  }

  const stepBounds = new Map<string, WorldBounds>();
  const cellCoords = new Map<string, { row: number; col: number }>();

  const rfNodes: Node<ScenarioStepNodeData>[] = visibleSteps.map((step, idx) => {
    const row = Math.floor(idx / safeCols);
    const colInRow = idx % safeCols;
    const col = row % 2 === 0 ? colInRow : Math.max(0, safeCols - 1 - colInRow);

    const x = 60 + col * (cardWidth + colGap);
    const y = rowStartY[row] ?? 60;
    const h = heightByStepId.get(step.id) ?? 280;

    stepBounds.set(step.id, { x, y, width: cardWidth, height: h });
    cellCoords.set(step.id, { row, col });

    const stepContLinks: ContinuationLinkInfo[] = (step.continuesInto ?? [])
      .map((tid) => {
        const tsc = scenarioById.get(tid);
        return tsc
          ? { flowId: tsc.id, title: sanitizePlainTextLabel(tsc.title) }
          : null;
      })
      .filter((item): item is ContinuationLinkInfo => item !== null);

    const matchesOverlay =
      (!options.onlyChanged || step.diffStatus !== "unchanged") &&
      (!query ||
        [
          step.title,
          step.role,
          step.story,
          step.behavioralChange ?? "",
          step.filePath,
          ...step.decisions.map((d) => d.plainLanguage),
          ...step.contracts.map((c) => c.displayName)
        ]
          .join(" ")
          .toLowerCase()
          .includes(query));

    return {
      id: `step:${step.id}`,
      type: "scenarioStep",
      position: { x, y },
      sourcePosition: row % 2 === 1 ? Position.Left : Position.Right,
      targetPosition: row % 2 === 1 ? Position.Right : Position.Left,
      data: {
        scenarioId: activeScenario.id,
        step,
        expanded:
          options.expanded ||
          Boolean(options.expandedStepIds?.has(step.id)),
        collaborators: collabsByStepId.get(step.id) ?? [],
        continuesIntoLinks: stepContLinks,
        isDimmedOverlay: !matchesOverlay,
        isPlayheadActive: options.playheadStepId === step.id,
        isSelected: options.selectedStepId === step.id,
        highlightHotspots: Boolean(options.highlightHotspots),
        onSelectStep: options.onSelectStep ?? (() => {}),
        onInspectRules: options.onInspectRules ?? (() => {}),
        onOpenCode: options.onOpenCode ?? (() => {}),
        onSelectCollaborator: options.onSelectCollaborator ?? (() => {}),
        onFollowContinuation: options.onFollowContinuation,
        onOpenImprovement: options.onOpenImprovement ?? (() => {})
      }
    };
  });

  const rfEdges: Edge[] = [];
  for (let i = 0; i < visibleSteps.length - 1; i += 1) {
    const srcStep = visibleSteps[i];
    const dstStep = visibleSteps[i + 1];
    const cS = cellCoords.get(srcStep.id)!;
    const cT = cellCoords.get(dstStep.id)!;

    let sourceHandle = "source-right";
    let targetHandle = "target-left";
    if (cS.row < cT.row) {
      sourceHandle = "source-bottom";
      targetHandle = "target-top";
    } else if (cS.row % 2 === 1 && cT.row === cS.row) {
      sourceHandle = "source-left";
      targetHandle = "target-right";
    }

    const edgeDiff: DiffStatus =
      dstStep.diffStatus === "added" || srcStep.diffStatus === "added"
        ? "added"
        : dstStep.diffStatus === "modified" || srcStep.diffStatus === "modified"
          ? "modified"
          : "unchanged";
    const stroke =
      edgeDiff === "added"
        ? "#10b981"
        : edgeDiff === "modified"
          ? "#f59e0b"
          : "#6366f1";

    const cleanRoleLabel = sanitizePlainTextLabel(dstStep.role);
    const conciseLabel =
      cleanRoleLabel.length > 24
        ? `${cleanRoleLabel.slice(0, 22)}…`
        : cleanRoleLabel;

    const isPlayheadEdge =
      options.playheadStepId === srcStep.id ||
      options.playheadStepId === dstStep.id;

    rfEdges.push({
      id: `step-edge:${srcStep.id}=>${dstStep.id}`,
      source: `step:${srcStep.id}`,
      target: `step:${dstStep.id}`,
      sourceHandle,
      targetHandle,
      type: "smoothstep",
      pathOptions: { borderRadius: 18, offset: 28 },
      animated: true,
      label: undefined,
      data: {
        label: translate("worldMap.edges.stepHandoff", {
          from: sanitizePlainTextLabel(srcStep.title),
          to: sanitizePlainTextLabel(dstStep.title)
        }),
        summary: translate("worldMap.edges.stepHandoffSummary", {
          fromOrder: String(srcStep.order).padStart(2, "0"),
          fromTitle: srcStep.title,
          toOrder: String(dstStep.order).padStart(2, "0"),
          toTitle: dstStep.title
        }),
        diffStatus: edgeDiff
      },
      style: {
        stroke,
        strokeWidth: isPlayheadEdge ? 3.2 : 2.3
      },
      labelStyle: {
        fill: "var(--fl-edge-label-text)",
        fontSize: 11.5,
        fontWeight: 550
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
    } as Edge);
  }

  return {
    nodes: rfNodes,
    edges: rfEdges,
    stepBounds,
    activeScenario,
    visibleSteps
  };
}

