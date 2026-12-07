import fs from "node:fs";
import path from "node:path";
import {
  ARCHITECTURE_ROOT_ID,
  filesInLayer,
  findArchitectureLayer
} from "./architecture-model.js";
import type {
  ArchitectureLayerNode,
  ArchitectureModel,
  ArchitectureOverlayKind,
  DiffStatus,
  FlowLensSnapshot,
  FlowScenario,
  LayerAnnotationState,
  LayerDepthLevel,
  LayerEdgeOverlay,
  LayerExtent,
  LayerNodeAnnotationItem,
  LayerRegionOverlay,
  MapLayer,
  MapLayerTint,
  PinnedChangeItem,
  ScenarioStep
} from "./types.js";

export type MapLayerProducer = (snapshot: FlowLensSnapshot) => MapLayer | null;

const customProducers: MapLayerProducer[] = [];

/**
 * Registers an extensible `MapLayerProducer` so new thematic, AI-generated, or
 * pattern-simulation layers can be added with one registration and zero UI edits.
 */
export function registerMapLayerProducer(producer: MapLayerProducer): void {
  customProducers.push(producer);
}

function pushAnnotation(
  map: Record<string, LayerNodeAnnotationItem[]>,
  targetId: string,
  item: LayerNodeAnnotationItem
): void {
  if (!targetId) return;
  const list = map[targetId] ?? [];
  list.push(item);
  map[targetId] = list;
}

export const SYSTEM_SCOPE_ID = "system";

export function layerKey(kind: string, level: LayerDepthLevel, scopeId: string): string {
  return `${kind}:L${level}:${scopeId}`;
}

function anchorIdsOf(
  nodeAnnotations: Record<string, LayerNodeAnnotationItem[]>,
  edgeOverlays: LayerEdgeOverlay[] = []
): string[] {
  const ids = new Set(Object.keys(nodeAnnotations));
  for (const e of edgeOverlays) {
    ids.add(e.sourceId);
    ids.add(e.targetId);
  }
  return Array.from(ids);
}

/** Distinct things an overlay carries: each linked item counts once, however many cards show it. */
function countDistinctItems(
  nodeAnnotations: Record<string, LayerNodeAnnotationItem[]>,
  regionOverlays: LayerRegionOverlay[] = []
): number {
  const ids = new Set<string>();
  for (const list of Object.values(nodeAnnotations)) {
    for (const item of list) ids.add(item.linkedId ?? item.id);
  }
  for (const region of regionOverlays) {
    for (const item of region.items) ids.add(item.id);
  }
  return ids.size;
}

function isFlowChanged(sc: FlowScenario): boolean {
  return sc.diffStatus !== "unchanged" || sc.changedStepsCount > 0;
}

function changeStateOf(status: DiffStatus): LayerAnnotationState {
  return status === "added" ? "added" : status === "removed" ? "removed" : "modified";
}

function changeBadgeOf(status: DiffStatus): string {
  return status === "added" ? "+ ADDED" : status === "removed" ? "− REMOVED" : "~ MODIFIED";
}

interface PlanStatus {
  state: LayerAnnotationState;
  badge: string;
}

function resolvePlanStatus(snapshot: FlowLensSnapshot): PlanStatus {
  const run = snapshot.activeAgentRun;
  const isMerged =
    snapshot.target.prMetadata?.state === "MERGED" ||
    snapshot.target.prMetadata?.state === "COMPLETED";
  const state: LayerAnnotationState =
    run?.status === "running"
      ? "in_progress"
      : run?.status === "succeeded" && run.prUrl
        ? isMerged
          ? "merged"
          : "pr_open"
        : "planned";
  const badge =
    state === "in_progress"
      ? "● IN PROGRESS"
      : state === "pr_open"
        ? `PR #${run?.prNumber ?? ""} OPEN`.trim()
        : state === "merged"
          ? "✓ MERGED"
          : "PLANNED";
  return { state, badge };
}

function pinTouchesStep(pin: PinnedChangeItem, st: ScenarioStep): boolean {
  return (
    pin.targetId === st.id ||
    pin.targetId === st.nodeId ||
    st.collaboratorNodeIds.includes(pin.targetId) ||
    (pin.filePath !== undefined && pin.filePath === st.filePath)
  );
}

function planAnnotation(
  snapshot: FlowLensSnapshot,
  status: PlanStatus,
  id: string,
  headline: string,
  linkedId: string
): LayerNodeAnnotationItem {
  const run = snapshot.activeAgentRun;
  return {
    id,
    state: status.state,
    badge: status.badge,
    headline,
    rationale: run?.step,
    prUrl: run?.prUrl,
    prNumber: run?.prNumber,
    linkedId
  };
}

/** L0 change overlay: one annotation per changed flow, nothing below flow level. */
function produceChangeLayer(snapshot: FlowLensSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const edgeOverlays: LayerEdgeOverlay[] = [];
  const scenarios = snapshot.scenarios ?? [];

  for (const sc of scenarios) {
    if (!isFlowChanged(sc)) continue;
    const state = changeStateOf(sc.diffStatus === "unchanged" ? "modified" : sc.diffStatus);
    pushAnnotation(nodeAnnotations, sc.id, {
      id: `chg-flow:${sc.id}`,
      state,
      badge:
        state === "added"
          ? "+ NEW"
          : state === "removed"
            ? "− REMOVED"
            : `~ ${sc.changedStepsCount || 1} CHANGED`,
      headline:
        sc.behavioralDiffSummary ||
        sc.diffSummary ||
        `Updated ${sc.changedStepsCount || 1} step${sc.changedStepsCount === 1 ? "" : "s"} in this flow`,
      rationale: sc.changeRationale,
      linkedId: sc.id
    });
  }

  const byId = new Map(scenarios.map((s) => [s.id, s]));
  for (const sc of scenarios) {
    if (sc.parentFlowId || !isFlowChanged(sc)) continue;
    for (const dstId of sc.continuesInto ?? []) {
      const dst = byId.get(dstId);
      if (dst && isFlowChanged(dst)) {
        edgeOverlays.push({
          id: `chg-journey:${sc.id}->${dstId}`,
          sourceId: sc.id,
          targetId: dstId,
          state: "modified"
        });
      }
    }
  }

  const changedFlowCount = Object.keys(nodeAnnotations).length;

  return {
    id: "layer-change",
    kind: "change",
    depthLevel: 0,
    scopeId: SYSTEM_SCOPE_ID,
    key: layerKey("change", 0, SYSTEM_SCOPE_ID),
    extent: { anchorIds: anchorIdsOf(nodeAnnotations, edgeOverlays) },
    title:
      snapshot.target.kind === "pr" && snapshot.target.prMetadata?.number
        ? `PR #${snapshot.target.prMetadata.number} Changes`
        : "Branch / Working Changes",
    subtitle:
      changedFlowCount > 0
        ? `${changedFlowCount} flow${changedFlowCount === 1 ? "" : "s"} behave differently in this change`
        : "No flow behaves differently in this change",
    source: "builtin",
    defaultVisible: snapshot.target.kind === "pr" && changedFlowCount > 0,
    defaultOpacity: 1,
    style: {
      tint: "amber",
      borderStyle: "solid",
      badgeLabel: "DIFF"
    },
    count: changedFlowCount,
    nodeAnnotations,
    edgeOverlays,
    regionOverlays: []
  };
}

/** L0 planned overlay: each proposal is shown on the flows it touches, never on unrelated ones. */
function producePlannedChangesLayer(snapshot: FlowLensSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const pins = snapshot.pinnedChanges ?? [];
  const run = snapshot.activeAgentRun;
  const status = resolvePlanStatus(snapshot);
  const scenarios = snapshot.scenarios ?? [];
  const unanchored: LayerRegionOverlay["items"] = [];

  for (const pin of pins) {
    let matchedAny = false;
    for (const sc of scenarios) {
      if (pin.targetId === sc.id) {
        pushAnnotation(
          nodeAnnotations,
          sc.id,
          planAnnotation(snapshot, status, `plan:${pin.id}:${sc.id}`, pin.instruction, pin.id)
        );
        matchedAny = true;
        continue;
      }
      const step = sc.steps.find((st) => pinTouchesStep(pin, st));
      if (step) {
        pushAnnotation(
          nodeAnnotations,
          sc.id,
          planAnnotation(
            snapshot,
            status,
            `plan-rollup:${pin.id}:${sc.id}`,
            `${step.title}: ${pin.instruction}`,
            pin.id
          )
        );
        matchedAny = true;
      }
    }
    if (!matchedAny) {
      unanchored.push({
        id: pin.id,
        title: pin.targetLabel,
        subtitle: pin.instruction,
        filePath: pin.filePath
      });
    }
  }

  if (pins.length === 0 && run && scenarios.length > 0) {
    const targetFlow = scenarios.find((s) => s.diffStatus !== "unchanged");
    if (targetFlow) {
      pushAnnotation(
        nodeAnnotations,
        targetFlow.id,
        planAnnotation(
          snapshot,
          status,
          `plan-run:${run.runId}`,
          run.step || "Agent change proposal",
          run.runId
        )
      );
    } else {
      unanchored.push({ id: run.runId, title: "Agent run", subtitle: run.step });
    }
  }

  const regionOverlays: LayerRegionOverlay[] =
    unanchored.length > 0
      ? [
          {
            id: "region-planned-unanchored",
            title: `Planned outside any flow (${unanchored.length})`,
            subtitle: "Proposals whose target is not part of a detected flow",
            state: status.state,
            items: unanchored
          }
        ]
      : [];
  const count = countDistinctItems(nodeAnnotations, regionOverlays);

  return {
    id: "layer-planned",
    kind: "planned",
    depthLevel: 0,
    scopeId: SYSTEM_SCOPE_ID,
    key: layerKey("planned", 0, SYSTEM_SCOPE_ID),
    extent: { anchorIds: anchorIdsOf(nodeAnnotations) },
    title: "Planned Changes",
    subtitle:
      "Pending proposals & autonomous agent runs anchored directly to the flows they touch",
    source: "builtin",
    defaultVisible: count > 0,
    defaultOpacity: 1,
    style: {
      tint: "indigo",
      borderStyle: "dashed",
      badgeLabel: status.badge
    },
    count,
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays
  };
}

/** L0 improvements overlay: each hotspot on the flows it affects; hotspots outside flows in a region. */
function produceImprovementsLayer(snapshot: FlowLensSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const improvements = snapshot.improvements ?? [];
  const impById = new Map(improvements.map((i) => [i.id, i]));
  const anchoredIds = new Set<string>();

  for (const sc of snapshot.scenarios ?? []) {
    for (const impId of sc.improvementIds) {
      const imp = impById.get(impId);
      if (!imp) continue;
      anchoredIds.add(imp.id);
      pushAnnotation(nodeAnnotations, sc.id, {
        id: `imp:${imp.id}:${sc.id}`,
        state: "hotspot",
        badge: `✦ ${imp.severity.toUpperCase()}`,
        headline: imp.title,
        rationale: imp.whyItMatters,
        severity: imp.severity,
        linkedId: imp.id
      });
    }
  }

  const outsideFlows = improvements.filter((i) => !anchoredIds.has(i.id));
  const regionOverlays: LayerRegionOverlay[] =
    outsideFlows.length > 0
      ? [
          {
            id: "region-improvements-outside-flows",
            title: `Hotspots outside any flow (${outsideFlows.length})`,
            subtitle: "Suggestions for code no detected flow reaches",
            state: "hotspot",
            items: outsideFlows.map((imp) => ({
              id: imp.id,
              title: imp.title,
              subtitle: imp.whyItMatters,
              filePath: imp.affectedFiles[0]
            }))
          }
        ]
      : [];

  return {
    id: "layer-improvements",
    kind: "improvements",
    depthLevel: 0,
    scopeId: SYSTEM_SCOPE_ID,
    key: layerKey("improvements", 0, SYSTEM_SCOPE_ID),
    extent: { anchorIds: anchorIdsOf(nodeAnnotations) },
    title: "Improvements",
    subtitle: "Architectural hotspot suggestions placed at their exact flow & step",
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: "violet",
      borderStyle: "solid",
      badgeLabel: "INSIGHT"
    },
    count: countDistinctItems(nodeAnnotations, regionOverlays),
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays
  };
}
function produceJourneysLayer(snapshot: FlowLensSnapshot): MapLayer {
  const edgeOverlays: LayerEdgeOverlay[] = [];
  const byTarget = new Map<string, string[]>();

  for (const sc of snapshot.scenarios ?? []) {
    if (sc.parentFlowId) continue;
    for (const dstId of sc.continuesInto ?? []) {
      if (dstId === sc.id) continue;
      const list = byTarget.get(dstId) ?? [];
      if (!list.includes(sc.id)) {
        list.push(sc.id);
      }
      byTarget.set(dstId, list);
    }
  }

  for (const [dstId, sources] of byTarget.entries()) {
    for (const srcId of sources) {
      edgeOverlays.push({
        id: `jrn:${srcId}->${dstId}`,
        sourceId: srcId,
        targetId: dstId,
        state: "journey",
        label: sources.length > 1 ? `${sources.length} flows →` : "continues in →",
        count: sources.length
      });
    }
  }

  return {
    id: "layer-journeys",
    kind: "journeys",
    depthLevel: 0,
    scopeId: "system",
    title: "Journey Links",
    subtitle: "Cross-flow continuation routes bundling how entry flows hand off downstream",
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 0.9,
    style: {
      tint: "sky",
      borderStyle: "dashed",
      badgeLabel: "JOURNEY"
    },
    count: edgeOverlays.length,
    nodeAnnotations: {},
    edgeOverlays,
    regionOverlays: []
  };
}

function produceExternalServicesLayer(snapshot: FlowLensSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const uniqueServices = new Set<string>();

  for (const sc of snapshot.scenarios ?? []) {
    if (sc.externalDependencies.length > 0) {
      for (const d of sc.externalDependencies) {
        uniqueServices.add(`${d.kind}:${d.label}`);
      }
      pushAnnotation(nodeAnnotations, sc.id, {
        id: `ext:${sc.id}`,
        state: "external",
        headline: sc.externalDependencies.map((d) => d.label).join(" · "),
        tags: sc.externalDependencies.map((d) => ({
          id: `${d.kind}-${d.label}`,
          label: d.label,
          kind: d.kind
        }))
      });
    }
  }

  return {
    id: "layer-external-services",
    kind: "external-services",
    depthLevel: 0,
    scopeId: "system",
    title: "External Services",
    subtitle: "Databases, queues, cloud APIs, and Git forges touched by each flow",
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: "teal",
      borderStyle: "solid",
      badgeLabel: "I/O"
    },
    count: uniqueServices.size,
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays: []
  };
}

function produceCoverageLayer(snapshot: FlowLensSnapshot): MapLayer {
  const cov = snapshot.flowCoverage;
  const unreached = cov?.unreachedModules ?? [];

  return {
    id: "layer-coverage",
    kind: "coverage",
    depthLevel: 0,
    scopeId: "system",
    title: "Coverage & Dead Code",
    subtitle:
      unreached.length > 0
        ? `${cov?.coveredCount ?? 0}/${cov?.totalNonTrivialModules ?? 0} modules covered · ${unreached.length} possibly dead`
        : `100% coverage · All ${cov?.totalNonTrivialModules ?? 0} modules reached by flows`,
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: unreached.length > 0 ? "rose" : "emerald",
      borderStyle: "dashed",
      badgeLabel: unreached.length > 0 ? "DEAD CODE?" : "100%"
    },
    count: unreached.length,
    nodeAnnotations: {},
    edgeOverlays: [],
    regionOverlays: [
      {
        id: "region-possibly-dead-code",
        title:
          unreached.length > 0
            ? `Possibly dead code (${unreached.length})`
            : "Possibly dead code (0)",
        subtitle:
          unreached.length > 0
            ? `${cov?.coveredCount ?? 0} of ${cov?.totalNonTrivialModules ?? 0} modules reached across ${cov?.synthesizedFlowCount ?? 0} flows`
            : `All ${cov?.totalNonTrivialModules ?? 0} non-trivial modules are reached across ${cov?.synthesizedFlowCount ?? 0} flows`,
        state: "unreached",
        items: unreached.map((u) => ({
          id: u.nodeId,
          title: u.displayName,
          subtitle: `${u.filePath} · ${u.layer}`,
          evidence: u.evidence,
          filePath: u.filePath,
          diffStatus: u.diffStatus
        }))
      }
    ]
  };
}

function loadUserFileLayers(repoPath: string): MapLayer[] {
  const layersDir = path.join(repoPath, ".flowlens", "layers");
  if (!fs.existsSync(layersDir)) {
    return [];
  }
  const loaded: MapLayer[] = [];
  try {
    const entries = fs
      .readdirSync(layersDir)
      .filter((f) => f.toLowerCase().endsWith(".json"))
      .sort();
    for (const file of entries) {
      try {
        const raw = JSON.parse(
          fs.readFileSync(path.join(layersDir, file), "utf8")
        ) as Partial<MapLayer>;
        if (!raw || typeof raw !== "object" || typeof raw.title !== "string") {
          continue;
        }
        const id =
          typeof raw.id === "string" && raw.id.trim()
            ? raw.id.trim()
            : `file-layer-${file.replace(/\.json$/i, "")}`;
        const tint: MapLayerTint =
          raw.style?.tint &&
          [
            "amber",
            "emerald",
            "violet",
            "sky",
            "indigo",
            "rose",
            "teal",
            "slate"
          ].includes(raw.style.tint)
            ? raw.style.tint
            : "indigo";
        const nodeAnnotations =
          raw.nodeAnnotations && typeof raw.nodeAnnotations === "object"
            ? raw.nodeAnnotations
            : {};
        const edgeOverlays = Array.isArray(raw.edgeOverlays)
          ? raw.edgeOverlays
          : [];
        const regionOverlays = Array.isArray(raw.regionOverlays)
          ? raw.regionOverlays
          : [];
        const proposedNodes = Array.isArray(raw.proposedNodes)
          ? raw.proposedNodes
          : undefined;
        const count =
          typeof raw.count === "number"
            ? raw.count
            : Object.keys(nodeAnnotations).length +
              edgeOverlays.length +
              (proposedNodes?.length ?? 0);

        loaded.push({
          id,
          kind: typeof raw.kind === "string" ? raw.kind : "proposed-design",
          depthLevel:
            typeof raw.depthLevel === "number" &&
            [0, 1, 2, 3].includes(raw.depthLevel)
              ? (raw.depthLevel as 0 | 1 | 2 | 3)
              : 0,
          scopeId: typeof raw.scopeId === "string" ? raw.scopeId : "system",
          title: raw.title,
          subtitle:
            typeof raw.subtitle === "string"
              ? raw.subtitle
              : `Custom layer from .flowlens/layers/${file}`,
          source: "file",
          defaultVisible: Boolean(raw.defaultVisible ?? true),
          defaultOpacity:
            typeof raw.defaultOpacity === "number" ? raw.defaultOpacity : 1,
          style: {
            tint,
            borderStyle:
              raw.style?.borderStyle === "solid" ? "solid" : "dashed",
            badgeLabel: raw.style?.badgeLabel ?? "CUSTOM"
          },
          count,
          nodeAnnotations,
          edgeOverlays,
          regionOverlays,
          proposedNodes
        });
      } catch {
        // Ignore malformed custom layer JSON file
      }
    }
  } catch {
    // Ignore unreadable .flowlens/layers directory
  }
  return loaded;
}

const BUILTIN_PRODUCERS: readonly MapLayerProducer[] = [
  produceChangeLayer,
  producePlannedChangesLayer,
  produceImprovementsLayer,
  produceJourneysLayer,
  produceExternalServicesLayer,
  produceCoverageLayer
];

export function produceAllMapLayers(snapshot: FlowLensSnapshot): MapLayer[] {
  const layers: MapLayer[] = [];
  for (const prod of BUILTIN_PRODUCERS) {
    const built = prod(snapshot);
    if (built) layers.push(built);
  }
  for (const custom of customProducers) {
    const built = custom(snapshot);
    if (built) layers.push(built);
  }
  if (snapshot.target?.repoPath) {
    layers.push(...loadUserFileLayers(snapshot.target.repoPath));
  }
  for (const layer of layers) {
    const level = layer.depthLevel ?? 0;
    const scopeId = layer.scopeId ?? SYSTEM_SCOPE_ID;
    layer.key ??= layerKey(layer.kind, level, scopeId);
    layer.extent ??= { anchorIds: anchorIdsOf(layer.nodeAnnotations, layer.edgeOverlays) };
  }
  return layers;
}

interface ScopedLayerSpec {
  kind: "change" | "planned" | "improvements" | "external-services";
  level: LayerDepthLevel;
  scopeId: string;
  title: string;
  subtitle: string;
  defaultVisible: boolean;
  style: MapLayer["style"];
  nodeAnnotations: Record<string, LayerNodeAnnotationItem[]>;
  edgeOverlays?: LayerEdgeOverlay[];
  regionOverlays?: LayerRegionOverlay[];
  file?: LayerExtent["file"];
  /** Overrides the distinct-item count when the layer's unit is not its annotations. */
  count?: number;
}

const CHANGE_STYLE: MapLayer["style"] = { tint: "amber", borderStyle: "solid", badgeLabel: "DIFF" };
const IMPROVEMENT_STYLE: MapLayer["style"] = {
  tint: "violet",
  borderStyle: "solid",
  badgeLabel: "INSIGHT"
};

/** Builds a scoped overlay, or null when it would be empty: an unchanged region has no overlay. */
function buildScopedLayer(spec: ScopedLayerSpec): MapLayer | null {
  const edgeOverlays = spec.edgeOverlays ?? [];
  const regionOverlays = spec.regionOverlays ?? [];
  const count = spec.count ?? countDistinctItems(spec.nodeAnnotations, regionOverlays);
  if (count === 0) return null;
  return {
    id: `layer-${spec.kind}:L${spec.level}:${spec.scopeId}`,
    kind: spec.kind,
    depthLevel: spec.level,
    scopeId: spec.scopeId,
    key: layerKey(spec.kind, spec.level, spec.scopeId),
    extent: {
      anchorIds: anchorIdsOf(spec.nodeAnnotations, edgeOverlays),
      ...(spec.file ? { file: spec.file } : {})
    },
    title: spec.title,
    subtitle: spec.subtitle,
    source: "builtin",
    defaultVisible: spec.defaultVisible,
    defaultOpacity: 1,
    style: spec.style,
    count,
    nodeAnnotations: spec.nodeAnnotations,
    edgeOverlays,
    regionOverlays
  };
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** L1: overlays inside one flow, annotated on its steps (and the calls between them). */
function produceFlowLevelLayers(snapshot: FlowLensSnapshot, flow: FlowScenario): MapLayer[] {
  const layers: Array<MapLayer | null> = [];
  const isPr = snapshot.target.kind === "pr";

  const changeNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const st of flow.steps) {
    if (st.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, st.id, {
      id: `chg-l1:${st.id}`,
      state: changeStateOf(st.diffStatus),
      badge: changeBadgeOf(st.diffStatus),
      headline: st.behavioralChange || st.diffSummary || `Updated ${st.title}`,
      rationale: st.changeRationale,
      linkedId: st.id
    });
  }
  const stepIdByNodeId = new Map(flow.steps.map((st) => [st.nodeId, st.id]));
  // The graph holds several raw edges per pair (import, inject, one per called method); the map
  // shows one connection per pair of steps, so overlays and counts are per connection.
  const changeEdgeByPair = new Map<string, LayerEdgeOverlay>();
  for (const e of snapshot.edges) {
    if (e.diffStatus === "unchanged") continue;
    if (e.kind !== "calls" && e.kind !== "layer_bypass") continue;
    const sourceStepId = stepIdByNodeId.get(e.source);
    const targetStepId = stepIdByNodeId.get(e.target);
    if (!sourceStepId || !targetStepId || sourceStepId === targetStepId) continue;
    const pairKey = `${sourceStepId}->${targetStepId}`;
    const existing = changeEdgeByPair.get(pairKey);
    if (existing) {
      if (e.kind === "layer_bypass") existing.label = "bypass";
      continue;
    }
    changeEdgeByPair.set(pairKey, {
      id: `chg-l1-edge:${pairKey}`,
      sourceId: sourceStepId,
      targetId: targetStepId,
      state: changeStateOf(e.diffStatus),
      label: e.kind === "layer_bypass" ? "bypass" : undefined
    });
  }
  const changeEdges = Array.from(changeEdgeByPair.values());
  const changedSteps = Object.keys(changeNodes).length;
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 1,
      scopeId: flow.id,
      title: `Changes in ${flow.title}`,
      subtitle:
        changeEdges.length > 0
          ? `${plural(changedSteps, "changed step")} · ${plural(changeEdges.length, "changed call")}`
          : plural(changedSteps, "changed step"),
      defaultVisible: isPr,
      style: CHANGE_STYLE,
      nodeAnnotations: changeNodes,
      edgeOverlays: changeEdges,
      count: changedSteps + changeEdges.length
    })
  );

  const status = resolvePlanStatus(snapshot);
  const plannedNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  const wholeFlowPins: LayerRegionOverlay["items"] = [];
  for (const pin of snapshot.pinnedChanges ?? []) {
    if (pin.targetId === flow.id) {
      wholeFlowPins.push({ id: pin.id, title: pin.targetLabel, subtitle: pin.instruction });
      continue;
    }
    for (const st of flow.steps) {
      if (!pinTouchesStep(pin, st)) continue;
      pushAnnotation(
        plannedNodes,
        st.id,
        planAnnotation(snapshot, status, `plan-l1:${pin.id}:${st.id}`, pin.instruction, pin.id)
      );
    }
  }
  layers.push(
    buildScopedLayer({
      kind: "planned",
      level: 1,
      scopeId: flow.id,
      title: `Planned in ${flow.title}`,
      subtitle: "Pending proposals inside this journey",
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes,
      regionOverlays:
        wholeFlowPins.length > 0
          ? [
              {
                id: `region-planned-flow:${flow.id}`,
                title: "Planned for this whole journey",
                subtitle: flow.title,
                state: status.state,
                items: wholeFlowPins
              }
            ]
          : []
    })
  );

  const impById = new Map((snapshot.improvements ?? []).map((imp) => [imp.id, imp]));
  const impNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const st of flow.steps) {
    for (const iid of st.improvementIds) {
      const imp = impById.get(iid);
      if (!imp) continue;
      pushAnnotation(impNodes, st.id, {
        id: `imp-l1:${imp.id}:${st.id}`,
        state: "hotspot",
        badge: `✦ ${imp.severity.toUpperCase()}`,
        headline: imp.title,
        rationale: imp.whyItMatters,
        severity: imp.severity,
        linkedId: imp.id
      });
    }
  }
  layers.push(
    buildScopedLayer({
      kind: "improvements",
      level: 1,
      scopeId: flow.id,
      title: `Improvements in ${flow.title}`,
      subtitle: "Hotspot suggestions inside this journey",
      defaultVisible: false,
      style: IMPROVEMENT_STYLE,
      nodeAnnotations: impNodes
    })
  );

  const extNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const st of flow.steps) {
    if (st.externalDependencies.length === 0) continue;
    pushAnnotation(extNodes, st.id, {
      id: `ext-l1:${st.id}`,
      state: "external",
      headline: st.externalDependencies.map((d) => d.label).join(" · "),
      linkedId: st.id,
      tags: st.externalDependencies.map((d) => ({
        id: `${d.kind}-${d.label}`,
        label: d.label,
        kind: d.kind
      }))
    });
  }
  layers.push(
    buildScopedLayer({
      kind: "external-services",
      level: 1,
      scopeId: flow.id,
      title: `External I/O in ${flow.title}`,
      subtitle: "External dependencies touched by steps in this journey",
      defaultVisible: false,
      style: { tint: "teal", borderStyle: "solid", badgeLabel: "I/O" },
      nodeAnnotations: extNodes
    })
  );

  return layers.filter((l): l is MapLayer => l !== null);
}

/** L2: overlays inside one step's design, annotated on its rules (decisions) and contracts. */
function produceDesignLevelLayers(snapshot: FlowLensSnapshot, step: ScenarioStep): MapLayer[] {
  const layers: Array<MapLayer | null> = [];

  const changeNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const d of step.decisions) {
    if (d.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, d.id, {
      id: `chg-l2:${d.id}`,
      state: changeStateOf(d.diffStatus),
      badge: changeBadgeOf(d.diffStatus),
      headline: d.plainLanguage,
      rationale: step.changeRationale,
      linkedId: d.id
    });
  }
  for (const c of step.contracts) {
    const changedFields = c.fields.filter((f) => f.diffStatus !== "unchanged");
    if (c.diffStatus === "unchanged" && changedFields.length === 0) continue;
    pushAnnotation(changeNodes, c.id, {
      id: `chg-l2:${c.id}`,
      state: changeStateOf(c.diffStatus === "unchanged" ? "modified" : c.diffStatus),
      badge: changeBadgeOf(c.diffStatus === "unchanged" ? "modified" : c.diffStatus),
      headline:
        changedFields.length > 0
          ? `${c.displayName}: ${changedFields
              .slice(0, 4)
              .map((f) => `${f.diffStatus === "removed" ? "−" : f.diffStatus === "added" ? "+" : "~"} ${f.name}`)
              .join(", ")}`
          : `${c.displayName} ${c.diffStatus}`,
      rationale: step.changeRationale,
      linkedId: c.id
    });
  }
  const rules = step.decisions.filter((d) => d.diffStatus !== "unchanged").length;
  const contracts = Object.keys(changeNodes).length - rules;
  const parts = [
    ...(rules > 0 ? [plural(rules, "rule") + " changed"] : []),
    ...(contracts > 0 ? [plural(contracts, "contract") + " changed"] : [])
  ];
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 2,
      scopeId: step.id,
      title: `Design changes · ${step.title}`,
      subtitle: parts.join(" · "),
      defaultVisible: snapshot.target.kind === "pr",
      style: { tint: "amber", borderStyle: "solid", badgeLabel: "DESIGN DIFF" },
      nodeAnnotations: changeNodes
    })
  );

  const status = resolvePlanStatus(snapshot);
  const designIds = new Set([...step.decisions.map((d) => d.id), ...step.contracts.map((c) => c.id)]);
  const plannedNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const pin of snapshot.pinnedChanges ?? []) {
    if (!designIds.has(pin.targetId)) continue;
    pushAnnotation(
      plannedNodes,
      pin.targetId,
      planAnnotation(snapshot, status, `plan-l2:${pin.id}`, pin.instruction, pin.id)
    );
  }
  layers.push(
    buildScopedLayer({
      kind: "planned",
      level: 2,
      scopeId: step.id,
      title: `Planned design changes · ${step.title}`,
      subtitle: "Proposals targeting this step's rules or contracts",
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes
    })
  );

  const impById = new Map((snapshot.improvements ?? []).map((imp) => [imp.id, imp]));
  const designHotspots = step.improvementIds
    .map((id) => impById.get(id))
    .filter((imp): imp is NonNullable<typeof imp> => imp !== undefined);
  layers.push(
    buildScopedLayer({
      kind: "improvements",
      level: 2,
      scopeId: step.id,
      title: `Design improvements · ${step.title}`,
      subtitle: "Hotspot suggestions about how this step is built",
      defaultVisible: false,
      style: IMPROVEMENT_STYLE,
      nodeAnnotations: {},
      regionOverlays:
        designHotspots.length > 0
          ? [
              {
                id: `region-improvements-design:${step.id}`,
                title: `Design hotspots (${designHotspots.length})`,
                subtitle: step.title,
                state: "hotspot",
                items: designHotspots.map((imp) => ({
                  id: imp.id,
                  title: imp.title,
                  subtitle: imp.whyItMatters,
                  evidence: imp.whatToChange,
                  filePath: step.filePath
                }))
              }
            ]
          : []
    })
  );

  return layers.filter((l): l is MapLayer => l !== null);
}

/** L3: overlays on the code of one step, annotated on its methods with exact line spans. */
function produceCodeLevelLayers(snapshot: FlowLensSnapshot, step: ScenarioStep): MapLayer[] {
  const layers: Array<MapLayer | null> = [];
  const node = snapshot.nodes.find((n) => n.id === step.nodeId);
  const file = { path: step.filePath, startLine: step.startLine, endLine: step.endLine };
  const methodsInSpan = (node?.methods ?? []).filter(
    (m) => m.endLine >= step.startLine && m.startLine <= step.endLine
  );

  const changeNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const m of methodsInSpan) {
    if (m.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, m.id, {
      id: `chg-l3:${m.id}`,
      state: changeStateOf(m.diffStatus),
      badge: changeBadgeOf(m.diffStatus),
      headline: `${m.name} · lines ${m.startLine}-${m.endLine}`,
      rationale: step.changeRationale,
      linkedId: m.id
    });
  }
  if (Object.keys(changeNodes).length === 0 && step.diffStatus !== "unchanged" && step.diffHunk) {
    const codeAnchorId = `${step.id}:code`;
    pushAnnotation(changeNodes, codeAnchorId, {
      id: `chg-l3:${codeAnchorId}`,
      state: changeStateOf(step.diffStatus),
      badge: changeBadgeOf(step.diffStatus),
      headline: `${step.title} · lines ${step.startLine}-${step.endLine}`,
      rationale: step.changeRationale,
      linkedId: codeAnchorId
    });
  }
  const changedMethods = Object.keys(changeNodes).length;
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 3,
      scopeId: step.id,
      title: `Code changes · ${step.title}`,
      subtitle: `${plural(changedMethods, "changed block")} in ${step.filePath}`,
      defaultVisible: snapshot.target.kind === "pr",
      style: { tint: "amber", borderStyle: "solid", badgeLabel: "CODE DIFF" },
      nodeAnnotations: changeNodes,
      file
    })
  );

  const status = resolvePlanStatus(snapshot);
  const plannedNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const pin of snapshot.pinnedChanges ?? []) {
    const byMethodId = methodsInSpan.find((m) => m.id === pin.targetId);
    const byLine =
      pin.filePath === step.filePath && pin.line !== undefined
        ? methodsInSpan.find((m) => pin.line! >= m.startLine && pin.line! <= m.endLine)
        : undefined;
    const method = byMethodId ?? byLine;
    if (!method) continue;
    pushAnnotation(
      plannedNodes,
      method.id,
      planAnnotation(snapshot, status, `plan-l3:${pin.id}`, pin.instruction, pin.id)
    );
  }
  layers.push(
    buildScopedLayer({
      kind: "planned",
      level: 3,
      scopeId: step.id,
      title: `Planned code changes · ${step.title}`,
      subtitle: `Proposals targeting lines in ${step.filePath}`,
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes,
      file
    })
  );

  return layers.filter((l): l is MapLayer => l !== null);
}

function findStep(
  snapshot: FlowLensSnapshot,
  stepId: string
): ScenarioStep | undefined {
  for (const sc of snapshot.scenarios ?? []) {
    const st = sc.steps.find((s) => s.id === stepId);
    if (st) return st;
  }
  return undefined;
}

/**
 * Produces the overlays for exactly one (level, scope): L0 `system`, L1 a flow id, L2/L3 a step id.
 * Each overlay is keyed `${kind}:L${level}:${scopeId}` and sized to that scope. Scopes with
 * nothing to show return no overlay of that kind.
 */
export function produceScopedLayers(
  snapshot: FlowLensSnapshot,
  level: LayerDepthLevel,
  scopeId: string
): MapLayer[] {
  if (level === 0) {
    return scopeId === SYSTEM_SCOPE_ID
      ? produceAllMapLayers(snapshot).filter((l) => (l.depthLevel ?? 0) === 0)
      : [];
  }
  if (level === 1) {
    const flow = (snapshot.scenarios ?? []).find((s) => s.id === scopeId);
    return flow ? produceFlowLevelLayers(snapshot, flow) : [];
  }
  const step = findStep(snapshot, scopeId);
  if (!step) return [];
  return level === 2
    ? produceDesignLevelLayers(snapshot, step)
    : produceCodeLevelLayers(snapshot, step);
}

/**
 * Lazily produces every overlay below the system level for one flow (`/api/flow/:id/detail`):
 * its L1 flow overlays plus the L2 design and L3 code overlays of each of its steps.
 * An unchanged flow gets no `change` overlay at any level.
 */
export function produceScopedFlowLayers(
  snapshot: FlowLensSnapshot,
  flowId: string
): MapLayer[] {
  const flow = (snapshot.scenarios ?? []).find((s) => s.id === flowId);
  if (!flow) return [];
  const layers = produceFlowLevelLayers(snapshot, flow);
  for (const st of flow.steps) {
    layers.push(...produceDesignLevelLayers(snapshot, st));
    layers.push(...produceCodeLevelLayers(snapshot, st));
  }
  return layers;
}
export function architectureLayerKey(kind: ArchitectureOverlayKind, layerId: string): string {
  return `${kind}:layer:${layerId}`;
}

/** One thing an architecture overlay can show (a changed module, a pin, a hotspot, a dead module) and the files it touches. */
interface ArchitectureOverlayItem {
  id: string;
  files: string[];
  annotation: Omit<LayerNodeAnnotationItem, "id">;
}

const ARCHITECTURE_OVERLAY_KINDS: readonly ArchitectureOverlayKind[] = [
  "change",
  "planned",
  "improvements",
  "coverage"
];

function normalizeFilePath(p: string): string {
  return p.replace(/\\/g, "/");
}

/** What each overlay kind would show on the architecture, resolved down to the files it touches. */
function collectArchitectureOverlayItems(
  snapshot: FlowLensSnapshot
): Record<ArchitectureOverlayKind, ArchitectureOverlayItem[]> {
  const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const fileOfNode = (nodeId: string): string | undefined => {
    const node = nodeById.get(nodeId) ?? nodeById.get(nodeId.split("#")[0]!);
    return node && node.kind !== "external" && node.filePath ? normalizeFilePath(node.filePath) : undefined;
  };
  const filesOfNodes = (ids: Iterable<string>): string[] => {
    const files = new Set<string>();
    for (const id of ids) {
      const f = fileOfNode(id);
      if (f) files.add(f);
    }
    return Array.from(files);
  };

  const change: ArchitectureOverlayItem[] = [];
  const changedByFile = new Map<string, (typeof snapshot.nodes)[number]>();
  for (const node of snapshot.nodes) {
    if (node.kind === "external" || node.diffStatus === "unchanged" || !node.filePath) continue;
    const file = normalizeFilePath(node.filePath);
    if (!changedByFile.has(file)) changedByFile.set(file, node);
  }
  for (const [file, node] of changedByFile) {
    const name = node.displayName || node.name;
    change.push({
      id: file,
      files: [file],
      annotation: {
        state: changeStateOf(node.diffStatus),
        badge: changeBadgeOf(node.diffStatus),
        headline:
          node.diffSummary ||
          `${name} was ${node.diffStatus === "added" ? "added" : node.diffStatus === "removed" ? "removed" : "changed"}`,
        rationale: node.changeRationale,
        linkedId: file
      }
    });
  }

  const status = resolvePlanStatus(snapshot);
  const improvements = snapshot.improvements ?? [];
  const impById = new Map(improvements.map((i) => [i.id, i]));
  const filesOfImprovement = (impId: string): string[] => {
    const imp = impById.get(impId);
    if (!imp) return [];
    return Array.from(new Set([...filesOfNodes(imp.affectedNodeIds), ...imp.affectedFiles.map(normalizeFilePath)]));
  };
  const pinFiles = (pin: PinnedChangeItem): string[] => {
    const files = new Set<string>();
    if (pin.filePath) files.add(normalizeFilePath(pin.filePath));
    filesOfNodes([pin.targetId]).forEach((f) => files.add(f));
    const edge = snapshot.edges.find((e) => e.id === pin.targetId);
    if (edge) filesOfNodes([edge.source, edge.target]).forEach((f) => files.add(f));
    const stage = snapshot.mainFlow.stages.find((s) => s.id === pin.targetId);
    if (stage) filesOfNodes(stage.nodeIds).forEach((f) => files.add(f));
    for (const sc of snapshot.scenarios ?? []) {
      if (sc.id === pin.targetId) filesOfNodes(sc.steps.map((st) => st.nodeId)).forEach((f) => files.add(f));
      const step = sc.steps.find((st) => st.id === pin.targetId);
      if (step) filesOfNodes([step.nodeId]).forEach((f) => files.add(f));
    }
    filesOfImprovement(pin.targetId).forEach((f) => files.add(f));
    const layer = findArchitectureLayer(snapshot.architecture, pin.targetId);
    if (layer) filesInLayer(layer).forEach((f) => files.add(f));
    return Array.from(files);
  };
  const planned: ArchitectureOverlayItem[] = (snapshot.pinnedChanges ?? []).map((pin) => {
    const { id: _id, ...annotation } = planAnnotation(snapshot, status, pin.id, pin.instruction, pin.id);
    return { id: pin.id, files: pinFiles(pin), annotation };
  });

  const improvementItems: ArchitectureOverlayItem[] = improvements.map((imp) => ({
    id: imp.id,
    files: filesOfImprovement(imp.id),
    annotation: {
      state: "hotspot",
      badge: `✦ ${imp.severity.toUpperCase()}`,
      headline: imp.title,
      rationale: imp.whyItMatters,
      severity: imp.severity,
      linkedId: imp.id
    }
  }));

  const coverage: ArchitectureOverlayItem[] = (snapshot.flowCoverage?.unreachedModules ?? []).map((u) => ({
    id: u.nodeId,
    files: [normalizeFilePath(u.filePath)],
    annotation: {
      state: "unreached",
      badge: "DEAD CODE?",
      headline: `${u.displayName} is not reached by any flow`,
      rationale: u.evidence,
      linkedId: u.nodeId
    }
  }));

  return { change, planned, improvements: improvementItems, coverage };
}

/** Item ids of each overlay kind that touch any of `files`. */
function itemIdsTouching(
  items: Record<ArchitectureOverlayKind, ArchitectureOverlayItem[]>,
  files: ReadonlySet<string>
): Record<ArchitectureOverlayKind, Set<string>> {
  const out = {} as Record<ArchitectureOverlayKind, Set<string>>;
  for (const kind of ARCHITECTURE_OVERLAY_KINDS) {
    out[kind] = new Set(items[kind].filter((it) => it.files.some((f) => files.has(f))).map((it) => it.id));
  }
  return out;
}

/**
 * A copy of the architecture where every layer carries `overlayCounts`: how many changed modules,
 * planned changes, hotspots and possibly dead modules sit in it or any of its descendants. An item
 * that spans two sub-layers counts once for their parent.
 */
export function withArchitectureOverlayCounts(snapshot: FlowLensSnapshot): ArchitectureModel | undefined {
  const model = snapshot.architecture;
  if (!model) return undefined;
  const items = collectArchitectureOverlayItems(snapshot);
  const annotate = (layer: ArchitectureLayerNode): ArchitectureLayerNode => {
    const ids = itemIdsTouching(items, new Set(filesInLayer(layer)));
    const overlayCounts: ArchitectureLayerNode["overlayCounts"] = {};
    for (const kind of ARCHITECTURE_OVERLAY_KINDS) overlayCounts[kind] = ids[kind].size;
    return { ...layer, children: layer.children.map(annotate), overlayCounts };
  };
  return {
    ...model,
    layers: model.layers.map(annotate),
    ...(model.tooling ? { tooling: annotate(model.tooling) } : {})
  };
}

const ARCHITECTURE_OVERLAY_STYLES: Record<ArchitectureOverlayKind, MapLayer["style"]> = {
  change: CHANGE_STYLE,
  planned: { tint: "indigo", borderStyle: "dashed", badgeLabel: "PLANNED" },
  improvements: IMPROVEMENT_STYLE,
  coverage: { tint: "rose", borderStyle: "dashed", badgeLabel: "DEAD CODE?" }
};

function architectureOverlayTitle(kind: ArchitectureOverlayKind, scopeName: string): string {
  switch (kind) {
    case "change":
      return `Changes in ${scopeName}`;
    case "planned":
      return `Planned in ${scopeName}`;
    case "improvements":
      return `Improvements in ${scopeName}`;
    default:
      return `Possibly dead code in ${scopeName}`;
  }
}

function architectureOverlaySubtitle(kind: ArchitectureOverlayKind, count: number): string {
  switch (kind) {
    case "change":
      return `${plural(count, "changed module")} in this layer`;
    case "planned":
      return `${plural(count, "pending proposal")} touching this layer`;
    case "improvements":
      return `${plural(count, "hotspot")} in this layer`;
    default:
      return `${plural(count, "module")} no flow reaches`;
  }
}

/**
 * Overlays scoped to one architecture layer (or `root` for the whole system), keyed
 * `${kind}:layer:${layerId}`. Annotations sit on the layer's sub-layers, or on its modules (file
 * paths) for a leaf, and the count covers the layer and all its descendants. Empty kinds are left out.
 */
export function produceArchitectureLayerOverlays(snapshot: FlowLensSnapshot, layerId: string): MapLayer[] {
  const model = snapshot.architecture;
  if (!model) return [];
  const isRoot = layerId === ARCHITECTURE_ROOT_ID;
  const layer = isRoot ? undefined : findArchitectureLayer(model, layerId);
  if (!isRoot && !layer) return [];

  const anchors: Array<{ id: string; files: Set<string> }> = isRoot
    ? model.layers.map((l) => ({ id: l.id, files: new Set(filesInLayer(l)) }))
    : layer!.children.length > 0
      ? layer!.children.map((l) => ({ id: l.id, files: new Set(filesInLayer(l)) }))
      : layer!.modules.map((f) => ({ id: f, files: new Set([f]) }));
  const scopeName = layer?.name ?? snapshot.target.repoName;
  const items = collectArchitectureOverlayItems(snapshot);
  const status = resolvePlanStatus(snapshot);
  const anchorOfFile = new Map<string, string>();
  for (const a of anchors) for (const f of a.files) anchorOfFile.set(f, a.id);

  const overlays: MapLayer[] = [];
  for (const kind of ARCHITECTURE_OVERLAY_KINDS) {
    const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
    const itemIds = new Set<string>();
    for (const item of items[kind]) {
      for (const anchor of anchors) {
        if (!item.files.some((f) => anchor.files.has(f))) continue;
        itemIds.add(item.id);
        pushAnnotation(nodeAnnotations, anchor.id, { id: `${kind}-arch:${item.id}:${anchor.id}`, ...item.annotation });
      }
    }

    const edgeOverlays: LayerEdgeOverlay[] = [];
    if (kind === "change") {
      const fileOfNode = new Map(
        snapshot.nodes.filter((n) => n.filePath).map((n) => [n.id, normalizeFilePath(n.filePath)])
      );
      const pairs = new Map<string, LayerEdgeOverlay>();
      for (const e of snapshot.edges) {
        if (e.diffStatus === "unchanged" || e.kind === "external_io") continue;
        const from = anchorOfFile.get(fileOfNode.get(e.source) ?? "");
        const to = anchorOfFile.get(fileOfNode.get(e.target) ?? "");
        if (!from || !to || from === to) continue;
        const key = `${from}->${to}`;
        const existing = pairs.get(key);
        if (existing) {
          existing.count = (existing.count ?? 1) + 1;
        } else {
          pairs.set(key, {
            id: `chg-arch-edge:${layerId}:${key}`,
            sourceId: from,
            targetId: to,
            state: changeStateOf(e.diffStatus),
            count: 1
          });
        }
      }
      edgeOverlays.push(...pairs.values());
    }

    const count = itemIds.size;
    if (count === 0 && edgeOverlays.length === 0) continue;
    const style =
      kind === "planned" ? { ...ARCHITECTURE_OVERLAY_STYLES.planned, badgeLabel: status.badge } : ARCHITECTURE_OVERLAY_STYLES[kind];
    overlays.push({
      id: `layer-${kind}:layer:${layerId}`,
      kind,
      scopeId: layerId,
      architectureLayerId: layerId,
      key: architectureLayerKey(kind, layerId),
      extent: { anchorIds: anchorIdsOf(nodeAnnotations, edgeOverlays) },
      title: architectureOverlayTitle(kind, scopeName),
      subtitle: architectureOverlaySubtitle(kind, count),
      source: "builtin",
      defaultVisible: kind === "planned" || (kind === "change" && snapshot.target.kind === "pr"),
      defaultOpacity: 1,
      style,
      count,
      nodeAnnotations,
      edgeOverlays,
      regionOverlays: []
    });
  }
  return overlays;
}
