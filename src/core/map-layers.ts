import fs from "node:fs";
import path from "node:path";
import type {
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