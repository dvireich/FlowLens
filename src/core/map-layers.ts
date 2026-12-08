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
  MoleCodeSnapshot,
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
import { createTranslator, DEFAULT_LANGUAGE, type Translator } from "../i18n/index.js";
import { designAnchorIds } from "./design-plans.js";

export type MapLayerProducer = (snapshot: MoleCodeSnapshot) => MapLayer | null;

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

/** Overlay text is written in the snapshot's explanation language, so a language switch rewrites it. */
function translatorFor(snapshot: MoleCodeSnapshot): Translator {
  return createTranslator(snapshot.language ?? DEFAULT_LANGUAGE);
}

function changeBadgeOf(status: DiffStatus, t: Translator): string {
  return t(status === "added" ? "mapLayers.badges.added" : status === "removed" ? "mapLayers.badges.removed" : "mapLayers.badges.modified");
}

function severityBadgeOf(severity: "high" | "medium" | "opportunity", t: Translator): string {
  return t("mapLayers.badges.severity", { severity: t(`mapLayers.severity.${severity}`) });
}

interface PlanStatus {
  state: LayerAnnotationState;
  badge: string;
}

function resolvePlanStatus(snapshot: MoleCodeSnapshot): PlanStatus {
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
  const t = translatorFor(snapshot);
  const badge =
    state === "in_progress"
      ? t("mapLayers.badges.inProgress")
      : state === "pr_open"
        ? t("mapLayers.badges.prOpen", { number: String(run?.prNumber ?? "") })
        : state === "merged"
          ? t("mapLayers.badges.merged")
          : t("mapLayers.badges.planned");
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
  snapshot: MoleCodeSnapshot,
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
function produceChangeLayer(snapshot: MoleCodeSnapshot): MapLayer {
  const t = translatorFor(snapshot);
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
          ? t("mapLayers.badges.newFlow")
          : state === "removed"
            ? t("mapLayers.badges.removed")
            : t("mapLayers.badges.changedSteps", { count: sc.changedStepsCount || 1 }),
      headline:
        sc.behavioralDiffSummary ||
        sc.diffSummary ||
        t("mapLayers.updatedSteps", { count: sc.changedStepsCount || 1 }),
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
        ? t("mapLayers.change.prTitle", { number: String(snapshot.target.prMetadata.number) })
        : t("mapLayers.change.title"),
    subtitle: t("mapLayers.change.subtitle", { count: changedFlowCount }),
    source: "builtin",
    defaultVisible: snapshot.target.kind === "pr" && changedFlowCount > 0,
    defaultOpacity: 1,
    style: {
      tint: "amber",
      borderStyle: "solid",
      badgeLabel: t("mapLayers.badges.diff")
    },
    count: changedFlowCount,
    nodeAnnotations,
    edgeOverlays,
    regionOverlays: []
  };
}

/** L0 planned overlay: each proposal is shown on the flows it touches, never on unrelated ones. */
function producePlannedChangesLayer(snapshot: MoleCodeSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const pins = snapshot.pinnedChanges ?? [];
  const run = snapshot.activeAgentRun;
  const status = resolvePlanStatus(snapshot);
  const t = translatorFor(snapshot);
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
          run.step || t("mapLayers.planned.agentProposal"),
          run.runId
        )
      );
    } else {
      unanchored.push({ id: run.runId, title: t("mapLayers.planned.agentRun"), subtitle: run.step });
    }
  }

  const regionOverlays: LayerRegionOverlay[] =
    unanchored.length > 0
      ? [
          {
            id: "region-planned-unanchored",
            title: t("mapLayers.planned.outsideTitle", { count: unanchored.length }),
            subtitle: t("mapLayers.planned.outsideSubtitle"),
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
    title: t("mapLayers.planned.title"),
    subtitle: t("mapLayers.planned.subtitle"),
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
function produceImprovementsLayer(snapshot: MoleCodeSnapshot): MapLayer {
  const t = translatorFor(snapshot);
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
        badge: severityBadgeOf(imp.severity, t),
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
            title: t("mapLayers.improvements.outsideTitle", { count: outsideFlows.length }),
            subtitle: t("mapLayers.improvements.outsideSubtitle"),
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
    title: t("mapLayers.improvements.title"),
    subtitle: t("mapLayers.improvements.subtitle"),
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: improvementStyle(t),
    count: countDistinctItems(nodeAnnotations, regionOverlays),
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays
  };
}
function produceJourneysLayer(snapshot: MoleCodeSnapshot): MapLayer {
  const t = translatorFor(snapshot);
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
        label: sources.length > 1 ? t("mapLayers.journeys.manyFlows", { count: sources.length }) : t("mapLayers.journeys.continuesIn"),
        count: sources.length
      });
    }
  }

  return {
    id: "layer-journeys",
    kind: "journeys",
    depthLevel: 0,
    scopeId: "system",
    title: t("mapLayers.journeys.title"),
    subtitle: t("mapLayers.journeys.subtitle"),
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 0.9,
    style: {
      tint: "sky",
      borderStyle: "dashed",
      badgeLabel: t("mapLayers.badges.journey")
    },
    count: edgeOverlays.length,
    nodeAnnotations: {},
    edgeOverlays,
    regionOverlays: []
  };
}

function produceExternalServicesLayer(snapshot: MoleCodeSnapshot): MapLayer {
  const t = translatorFor(snapshot);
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
    title: t("mapLayers.external.title"),
    subtitle: t("mapLayers.external.subtitle"),
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: "teal",
      borderStyle: "solid",
      badgeLabel: t("mapLayers.badges.io")
    },
    count: uniqueServices.size,
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays: []
  };
}

function produceCoverageLayer(snapshot: MoleCodeSnapshot): MapLayer {
  const t = translatorFor(snapshot);
  const cov = snapshot.flowCoverage;
  const unreached = cov?.unreachedModules ?? [];

  return {
    id: "layer-coverage",
    kind: "coverage",
    depthLevel: 0,
    scopeId: "system",
    title: t("mapLayers.coverage.title"),
    subtitle:
      unreached.length > 0
        ? t("mapLayers.coverage.subtitle", {
            covered: cov?.coveredCount ?? 0,
            total: cov?.totalNonTrivialModules ?? 0,
            unreached: unreached.length
          })
        : t("mapLayers.coverage.subtitleFull", { total: cov?.totalNonTrivialModules ?? 0 }),
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: unreached.length > 0 ? "rose" : "emerald",
      borderStyle: "dashed",
      badgeLabel: unreached.length > 0 ? t("mapLayers.badges.deadCode") : t("mapLayers.badges.fullCoverage")
    },
    count: unreached.length,
    nodeAnnotations: {},
    edgeOverlays: [],
    regionOverlays: [
      {
        id: "region-possibly-dead-code",
        title: t("mapLayers.coverage.regionTitle", { count: unreached.length }),
        subtitle:
          unreached.length > 0
            ? t("mapLayers.coverage.regionSubtitle", {
                covered: cov?.coveredCount ?? 0,
                total: cov?.totalNonTrivialModules ?? 0,
                flows: cov?.synthesizedFlowCount ?? 0
              })
            : t("mapLayers.coverage.regionSubtitleFull", {
                total: cov?.totalNonTrivialModules ?? 0,
                flows: cov?.synthesizedFlowCount ?? 0
              }),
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

function loadUserFileLayers(repoPath: string, t: Translator): MapLayer[] {
  const layersDir = path.join(repoPath, ".molecode", "layers");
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
              : t("mapLayers.custom.subtitle", { file }),
          source: "file",
          defaultVisible: Boolean(raw.defaultVisible ?? true),
          defaultOpacity:
            typeof raw.defaultOpacity === "number" ? raw.defaultOpacity : 1,
          style: {
            tint,
            borderStyle:
              raw.style?.borderStyle === "solid" ? "solid" : "dashed",
            badgeLabel: raw.style?.badgeLabel ?? t("mapLayers.badges.custom")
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
    // Ignore unreadable .molecode/layers directory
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

export function produceAllMapLayers(snapshot: MoleCodeSnapshot): MapLayer[] {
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
    layers.push(...loadUserFileLayers(snapshot.target.repoPath, translatorFor(snapshot)));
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

function changeStyle(t: Translator): MapLayer["style"] {
  return { tint: "amber", borderStyle: "solid", badgeLabel: t("mapLayers.badges.diff") };
}

function improvementStyle(t: Translator): MapLayer["style"] {
  return { tint: "violet", borderStyle: "solid", badgeLabel: t("mapLayers.badges.insight") };
}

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

/** L1: overlays inside one flow, annotated on its steps (and the calls between them). */
function produceFlowLevelLayers(snapshot: MoleCodeSnapshot, flow: FlowScenario): MapLayer[] {
  const t = translatorFor(snapshot);
  const layers: Array<MapLayer | null> = [];
  const isPr = snapshot.target.kind === "pr";

  const changeNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const st of flow.steps) {
    if (st.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, st.id, {
      id: `chg-l1:${st.id}`,
      state: changeStateOf(st.diffStatus),
      badge: changeBadgeOf(st.diffStatus, t),
      headline: st.behavioralChange || st.diffSummary || t("mapLayers.updatedStep", { title: st.title }),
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
      if (e.kind === "layer_bypass") existing.label = t("mapLayers.flow.bypass");
      continue;
    }
    changeEdgeByPair.set(pairKey, {
      id: `chg-l1-edge:${pairKey}`,
      sourceId: sourceStepId,
      targetId: targetStepId,
      state: changeStateOf(e.diffStatus),
      label: e.kind === "layer_bypass" ? t("mapLayers.flow.bypass") : undefined
    });
  }
  const changeEdges = Array.from(changeEdgeByPair.values());
  const changedSteps = Object.keys(changeNodes).length;
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 1,
      scopeId: flow.id,
      title: t("mapLayers.flow.changesTitle", { flow: flow.title }),
      subtitle:
        changeEdges.length > 0
          ? `${t("mapLayers.flow.changedSteps", { count: changedSteps })} · ${t("mapLayers.flow.changedCalls", { count: changeEdges.length })}`
          : t("mapLayers.flow.changedSteps", { count: changedSteps }),
      defaultVisible: isPr,
      style: changeStyle(t),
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
      title: t("mapLayers.flow.plannedTitle", { flow: flow.title }),
      subtitle: t("mapLayers.flow.plannedSubtitle"),
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes,
      regionOverlays:
        wholeFlowPins.length > 0
          ? [
              {
                id: `region-planned-flow:${flow.id}`,
                title: t("mapLayers.flow.plannedWholeTitle"),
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
        badge: severityBadgeOf(imp.severity, t),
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
      title: t("mapLayers.flow.improvementsTitle", { flow: flow.title }),
      subtitle: t("mapLayers.flow.improvementsSubtitle"),
      defaultVisible: false,
      style: improvementStyle(t),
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
      title: t("mapLayers.flow.externalTitle", { flow: flow.title }),
      subtitle: t("mapLayers.flow.externalSubtitle"),
      defaultVisible: false,
      style: { tint: "teal", borderStyle: "solid", badgeLabel: t("mapLayers.badges.io") },
      nodeAnnotations: extNodes
    })
  );

  return layers.filter((l): l is MapLayer => l !== null);
}

/** L2: overlays inside one step's design, annotated on its rules (decisions) and contracts. */
function produceDesignLevelLayers(snapshot: MoleCodeSnapshot, step: ScenarioStep): MapLayer[] {
  const t = translatorFor(snapshot);
  const layers: Array<MapLayer | null> = [];

  const changeNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  for (const d of step.decisions) {
    if (d.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, d.id, {
      id: `chg-l2:${d.id}`,
      state: changeStateOf(d.diffStatus),
      badge: changeBadgeOf(d.diffStatus, t),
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
      badge: changeBadgeOf(c.diffStatus === "unchanged" ? "modified" : c.diffStatus, t),
      headline:
        changedFields.length > 0
          ? `${c.displayName}: ${changedFields
              .slice(0, 4)
              .map((f) => `${f.diffStatus === "removed" ? "−" : f.diffStatus === "added" ? "+" : "~"} ${f.name}`)
              .join(", ")}`
          : t(
              c.diffStatus === "added"
                ? "mapLayers.step.contractAdded"
                : c.diffStatus === "removed"
                  ? "mapLayers.step.contractRemoved"
                  : "mapLayers.step.contractChanged",
              { name: c.displayName }
            ),
      rationale: step.changeRationale,
      linkedId: c.id
    });
  }
  const rules = step.decisions.filter((d) => d.diffStatus !== "unchanged").length;
  const contracts = Object.keys(changeNodes).length - rules;
  const parts = [
    ...(rules > 0 ? [t("mapLayers.step.changedRules", { count: rules })] : []),
    ...(contracts > 0 ? [t("mapLayers.step.changedContracts", { count: contracts })] : [])
  ];
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 2,
      scopeId: step.id,
      title: t("mapLayers.step.designChangesTitle", { step: step.title }),
      subtitle: parts.join(" · "),
      defaultVisible: snapshot.target.kind === "pr",
      style: { tint: "amber", borderStyle: "solid", badgeLabel: t("mapLayers.badges.designDiff") },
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
      title: t("mapLayers.step.plannedDesignTitle", { step: step.title }),
      subtitle: t("mapLayers.step.plannedDesignSubtitle"),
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
      title: t("mapLayers.step.designImprovementsTitle", { step: step.title }),
      subtitle: t("mapLayers.step.designImprovementsSubtitle"),
      defaultVisible: false,
      style: improvementStyle(t),
      nodeAnnotations: {},
      regionOverlays:
        designHotspots.length > 0
          ? [
              {
                id: `region-improvements-design:${step.id}`,
                title: t("mapLayers.step.designHotspotsTitle", { count: designHotspots.length }),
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
function produceCodeLevelLayers(snapshot: MoleCodeSnapshot, step: ScenarioStep): MapLayer[] {
  const t = translatorFor(snapshot);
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
      badge: changeBadgeOf(m.diffStatus, t),
      headline: t("mapLayers.step.lines", { name: m.name, start: String(m.startLine), end: String(m.endLine) }),
      rationale: step.changeRationale,
      linkedId: m.id
    });
  }
  if (Object.keys(changeNodes).length === 0 && step.diffStatus !== "unchanged" && step.diffHunk) {
    const codeAnchorId = `${step.id}:code`;
    pushAnnotation(changeNodes, codeAnchorId, {
      id: `chg-l3:${codeAnchorId}`,
      state: changeStateOf(step.diffStatus),
      badge: changeBadgeOf(step.diffStatus, t),
      headline: t("mapLayers.step.lines", { name: step.title, start: String(step.startLine), end: String(step.endLine) }),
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
      title: t("mapLayers.step.codeChangesTitle", { step: step.title }),
      subtitle: t("mapLayers.step.changedBlocks", { count: changedMethods, file: step.filePath }),
      defaultVisible: snapshot.target.kind === "pr",
      style: { tint: "amber", borderStyle: "solid", badgeLabel: t("mapLayers.badges.codeDiff") },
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
      title: t("mapLayers.step.plannedCodeTitle", { step: step.title }),
      subtitle: t("mapLayers.step.plannedCodeSubtitle", { file: step.filePath }),
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes,
      file
    })
  );

  return layers.filter((l): l is MapLayer => l !== null);
}

function findStep(
  snapshot: MoleCodeSnapshot,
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
  snapshot: MoleCodeSnapshot,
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
  snapshot: MoleCodeSnapshot,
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
  /**
   * A design proposal is drawn on the map at one level (drawnAt); there its note sits on the
   * cards it names (nchorsWhereDrawn), including the ghost card of a new layer, not on every
   * card that shares its files.
   */
  drawnAt?: string;
  anchorsWhereDrawn?: string[];
  /** Design proposals are counted on cards by the map itself, so their changes stay cheap. */
  designPlan?: true;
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
  snapshot: MoleCodeSnapshot
): Record<ArchitectureOverlayKind, ArchitectureOverlayItem[]> {
  const t = translatorFor(snapshot);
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
        badge: changeBadgeOf(node.diffStatus, t),
        headline:
          node.diffSummary ||
          t(
            node.diffStatus === "added"
              ? "mapLayers.architecture.moduleAdded"
              : node.diffStatus === "removed"
                ? "mapLayers.architecture.moduleRemoved"
                : "mapLayers.architecture.moduleChanged",
            { name }
          ),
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
  for (const plan of snapshot.designPlans ?? []) {
    if (plan.stale) continue;
    const { id: _id, ...annotation } = planAnnotation(snapshot, status, plan.id, plan.summary, plan.id);
    planned.push({
      id: plan.id,
      files: plan.affectedFiles,
      annotation: plan.note ? { ...annotation, rationale: plan.note } : annotation,
      drawnAt: plan.scopeId,
      anchorsWhereDrawn: designAnchorIds(plan),
      designPlan: true
    });
  }

  const improvementItems: ArchitectureOverlayItem[] = improvements.map((imp) => ({
    id: imp.id,
    files: filesOfImprovement(imp.id),
    annotation: {
      state: "hotspot",
      badge: severityBadgeOf(imp.severity, t),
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
      badge: t("mapLayers.badges.deadCode"),
      headline: t("mapLayers.coverage.notReached", { name: u.displayName }),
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
export function withArchitectureOverlayCounts(snapshot: MoleCodeSnapshot): ArchitectureModel | undefined {
  const model = snapshot.architecture;
  if (!model) return undefined;
  const collected = collectArchitectureOverlayItems(snapshot);
  const items = { ...collected, planned: collected.planned.filter((item) => !item.designPlan) };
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

function architectureOverlayStyle(kind: ArchitectureOverlayKind, t: Translator): MapLayer["style"] {
  switch (kind) {
    case "change":
      return changeStyle(t);
    case "planned":
      return { tint: "indigo", borderStyle: "dashed", badgeLabel: t("mapLayers.badges.planned") };
    case "improvements":
      return improvementStyle(t);
    default:
      return { tint: "rose", borderStyle: "dashed", badgeLabel: t("mapLayers.badges.deadCode") };
  }
}

function architectureOverlayTitle(kind: ArchitectureOverlayKind, scopeName: string, t: Translator): string {
  switch (kind) {
    case "change":
      return t("mapLayers.architecture.changeTitle", { scope: scopeName });
    case "planned":
      return t("mapLayers.architecture.plannedTitle", { scope: scopeName });
    case "improvements":
      return t("mapLayers.architecture.improvementsTitle", { scope: scopeName });
    default:
      return t("mapLayers.architecture.coverageTitle", { scope: scopeName });
  }
}

function architectureOverlaySubtitle(kind: ArchitectureOverlayKind, count: number, t: Translator): string {
  switch (kind) {
    case "change":
      return t("mapLayers.architecture.changeSubtitle", { count });
    case "planned":
      return t("mapLayers.architecture.plannedSubtitle", { count });
    case "improvements":
      return t("mapLayers.architecture.improvementsSubtitle", { count });
    default:
      return t("mapLayers.architecture.coverageSubtitle", { count });
  }
}

/**
 * Overlays scoped to one architecture layer (or `root` for the whole system), keyed
 * `${kind}:layer:${layerId}`. Annotations sit on the layer's sub-layers, or on its modules (file
 * paths) for a leaf, and the count covers the layer and all its descendants. Empty kinds are left out.
 */
export function produceArchitectureLayerOverlays(snapshot: MoleCodeSnapshot, layerId: string): MapLayer[] {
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
  const t = translatorFor(snapshot);
  const anchorOfFile = new Map<string, string>();
  for (const a of anchors) for (const f of a.files) anchorOfFile.set(f, a.id);

  const overlays: MapLayer[] = [];
  for (const kind of ARCHITECTURE_OVERLAY_KINDS) {
    const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
    const itemIds = new Set<string>();
    for (const item of items[kind]) {
      if (item.drawnAt === layerId && item.anchorsWhereDrawn) {
        itemIds.add(item.id);
        for (const anchorId of item.anchorsWhereDrawn) {
          pushAnnotation(nodeAnnotations, anchorId, { id: `-arch:${item.id}:${anchorId}`, ...item.annotation });
        }
        continue;
      }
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
      kind === "planned"
        ? { ...architectureOverlayStyle("planned", t), badgeLabel: status.badge }
        : architectureOverlayStyle(kind, t);
    overlays.push({
      id: `layer-${kind}:layer:${layerId}`,
      kind,
      scopeId: layerId,
      architectureLayerId: layerId,
      key: architectureLayerKey(kind, layerId),
      extent: { anchorIds: anchorIdsOf(nodeAnnotations, edgeOverlays) },
      title: architectureOverlayTitle(kind, scopeName, t),
      subtitle: architectureOverlaySubtitle(kind, count, t),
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
