import fs from "node:fs";
import path from "node:path";
import type {
  FlowLensSnapshot,
  LayerAnnotationState,
  LayerEdgeOverlay,
  LayerNodeAnnotationItem,
  MapLayer,
  MapLayerTint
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

function produceChangeLayer(snapshot: FlowLensSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const edgeOverlays: LayerEdgeOverlay[] = [];
  let changedFlowCount = 0;

  for (const sc of snapshot.scenarios ?? []) {
    if (sc.diffStatus !== "unchanged" || sc.changedStepsCount > 0) {
      changedFlowCount += 1;
      const state: LayerAnnotationState =
        sc.diffStatus === "added"
          ? "added"
          : sc.diffStatus === "removed"
            ? "removed"
            : "modified";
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
        rationale: sc.changeRationale
      });
    }
  }

  for (const sc of snapshot.scenarios ?? []) {
    if (sc.parentFlowId) continue;
    for (const dstId of sc.continuesInto ?? []) {
      const dst = (snapshot.scenarios ?? []).find((s) => s.id === dstId);
      if (
        dst &&
        (sc.diffStatus !== "unchanged" || sc.changedStepsCount > 0) &&
        (dst.diffStatus !== "unchanged" || dst.changedStepsCount > 0)
      ) {
        edgeOverlays.push({
          id: `chg-journey:${sc.id}->${dstId}`,
          sourceId: sc.id,
          targetId: dstId,
          state: "modified"
        });
      }
    }
  }

  const totalDiffItems =
    changedFlowCount ||
    snapshot.stats.addedNodes +
      snapshot.stats.modifiedNodes +
      snapshot.stats.removedNodes;

  return {
    id: "layer-change",
    kind: "change",
    depthLevel: 0,
    scopeId: "system",
    title:
      snapshot.target.kind === "pr" && snapshot.target.prMetadata?.number
        ? `PR #${snapshot.target.prMetadata.number} Changes`
        : "Branch / Working Changes",
    subtitle:
      totalDiffItems > 0
        ? "Tracing-paper diff overlay: added, modified, and removed behavior over the base map"
        : "Clean baseline — zero uncommitted or branch changes",
    source: "builtin",
    defaultVisible: snapshot.target.kind === "pr" && totalDiffItems > 0,
    defaultOpacity: 1,
    style: {
      tint: "amber",
      borderStyle: "solid",
      badgeLabel: "DIFF"
    },
    count: totalDiffItems,
    nodeAnnotations,
    edgeOverlays,
    regionOverlays: []
  };
}

function producePlannedChangesLayer(snapshot: FlowLensSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const pins = snapshot.pinnedChanges ?? [];
  const run = snapshot.activeAgentRun;

  // Determine current lifecycle status for planned proposals
  const isMerged =
    snapshot.target.prMetadata?.state === "MERGED" ||
    snapshot.target.prMetadata?.state === "COMPLETED";
  const currentState: LayerAnnotationState =
    run?.status === "running"
      ? "in_progress"
      : run?.status === "succeeded" && run.prUrl
        ? isMerged
          ? "merged"
          : "pr_open"
        : "planned";

  const statusBadge =
    currentState === "in_progress"
      ? "● IN PROGRESS"
      : currentState === "pr_open"
        ? `PR #${run?.prNumber ?? ""} OPEN`.trim()
        : currentState === "merged"
          ? "✓ MERGED"
          : "PLANNED";

  const scenarios = snapshot.scenarios ?? [];

  for (const pin of pins) {
    let matchedAny = false;
    for (const sc of scenarios) {
      if (pin.targetId === sc.id) {
        pushAnnotation(nodeAnnotations, sc.id, {
          id: `plan:${pin.id}:${sc.id}`,
          state: currentState,
          badge: statusBadge,
          headline: pin.instruction,
          rationale: run?.step,
          prUrl: run?.prUrl,
          prNumber: run?.prNumber,
          linkedId: pin.id
        });
        matchedAny = true;
      }
      for (const st of sc.steps) {
        const matchesStep =
          pin.targetId === st.id ||
          pin.targetId === st.nodeId ||
          st.collaboratorNodeIds.includes(pin.targetId) ||
          (pin.filePath !== undefined && pin.filePath === st.filePath);
        if (matchesStep) {
          // L0 layer contains flow-level rollup only; step-level overlays load lazily at L1!
          pushAnnotation(nodeAnnotations, sc.id, {
            id: `plan-rollup:${pin.id}:${sc.id}`,
            state: currentState,
            badge: statusBadge,
            headline: `${st.title}: ${pin.instruction}`,
            rationale: run?.step,
            prUrl: run?.prUrl,
            prNumber: run?.prNumber,
            linkedId: pin.id
          });
          matchedAny = true;
          break;
        }
      }
    }

    if (!matchedAny && scenarios[0]) {
      pushAnnotation(nodeAnnotations, scenarios[0].id, {
        id: `plan-fallback:${pin.id}`,
        state: currentState,
        badge: statusBadge,
        headline: `${pin.targetLabel}: ${pin.instruction}`,
        rationale: run?.step,
        prUrl: run?.prUrl,
        prNumber: run?.prNumber,
        linkedId: pin.id
      });
    }
  }

  // If an agent run is active or just opened a PR without queued pins (direct run), surface it on the lead flow
  if (pins.length === 0 && run && scenarios[0]) {
    const targetFlow =
      scenarios.find((s) => s.diffStatus !== "unchanged") ?? scenarios[0];
    pushAnnotation(nodeAnnotations, targetFlow.id, {
      id: `plan-run:${run.runId}`,
      state: currentState,
      badge: statusBadge,
      headline: run.step || "Agent change proposal",
      prUrl: run.prUrl,
      prNumber: run.prNumber,
      linkedId: run.runId
    });
  }

  const totalPlanned = pins.length + (pins.length === 0 && run ? 1 : 0);

  return {
    id: "layer-planned",
    kind: "planned",
    depthLevel: 0,
    scopeId: "system",
    title: "Planned Changes",
    subtitle:
      "Pending proposals & autonomous agent runs anchored directly to the flows they touch",
    source: "builtin",
    defaultVisible: totalPlanned > 0,
    defaultOpacity: 1,
    style: {
      tint: "indigo",
      borderStyle: "dashed",
      badgeLabel: statusBadge
    },
    count: totalPlanned,
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays: []
  };
}

function produceImprovementsLayer(snapshot: FlowLensSnapshot): MapLayer {
  const nodeAnnotations: Record<string, LayerNodeAnnotationItem[]> = {};
  const improvements = snapshot.improvements ?? [];
  const impById = new Map(improvements.map((i) => [i.id, i]));

  for (const sc of snapshot.scenarios ?? []) {
    for (const impId of sc.improvementIds) {
      const imp = impById.get(impId);
      if (!imp) continue;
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

  return {
    id: "layer-improvements",
    kind: "improvements",
    depthLevel: 0,
    scopeId: "system",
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
    count: improvements.length,
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays: []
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
  return layers;
}

/**
 * Lazily produces regional `MapLayer` overlays (`L1` Flow + `L2` Step Design)
 * strictly for a single Flow when diving into it (`/api/flow/:id/detail`).
 * Emits ONLY layers with real content inside `flowId` — an unchanged flow has ZERO `change` overlay!
 */
export function produceScopedFlowLayers(
  snapshot: FlowLensSnapshot,
  flowId: string
): MapLayer[] {
  const flow = (snapshot.scenarios ?? []).find((s) => s.id === flowId);
  if (!flow) return [];

  const scoped: MapLayer[] = [];

  // 1. L1 Flow-Scoped Change Overlay (ONLY if this flow has changed steps or diffStatus !== 'unchanged')
  const l1ChangeNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  const l1ChangeEdges: LayerEdgeOverlay[] = [];
  let changedStepCount = 0;

  for (const st of flow.steps) {
    if (st.diffStatus === "unchanged") continue;
    changedStepCount += 1;
    pushAnnotation(l1ChangeNodes, st.id, {
      id: `chg-l1:${st.id}`,
      state: st.diffStatus,
      badge:
        st.diffStatus === "added"
          ? "+ ADDED"
          : st.diffStatus === "removed"
            ? "− REMOVED"
            : "~ MODIFIED",
      headline:
        st.behavioralChange || st.diffSummary || `Updated ${st.title}`,
      rationale: st.changeRationale
    });
  }

  for (let i = 0; i < flow.steps.length - 1; i += 1) {
    const a = flow.steps[i]!;
    const b = flow.steps[i + 1]!;
    if (a.diffStatus !== "unchanged" || b.diffStatus !== "unchanged") {
      l1ChangeEdges.push({
        id: `chg-step-edge:${a.id}->${b.id}`,
        sourceId: a.id,
        targetId: b.id,
        state:
          b.diffStatus === "added" || a.diffStatus === "added"
            ? "added"
            : "modified"
      });
    }
  }

  if (changedStepCount > 0 || flow.diffStatus !== "unchanged") {
    scoped.push({
      id: `layer-change:L1:${flow.id}`,
      kind: "change",
      depthLevel: 1,
      scopeId: flow.id,
      title: `Changes in ${flow.title}`,
      subtitle: `${changedStepCount || 1} changed step${
        changedStepCount === 1 ? "" : "s"
      } inside this journey`,
      source: "builtin",
      defaultVisible: snapshot.target.kind === "pr",
      defaultOpacity: 1,
      style: { tint: "amber", borderStyle: "solid", badgeLabel: "DIFF" },
      count: Math.max(1, changedStepCount),
      nodeAnnotations: l1ChangeNodes,
      edgeOverlays: l1ChangeEdges,
      regionOverlays: []
    });
  }

  // 2. L1 Flow-Scoped Planned Changes Overlay (ONLY if pins target this flow or its steps)
  const l1PlannedNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  const run = snapshot.activeAgentRun;
  const isMerged =
    snapshot.target.prMetadata?.state === "MERGED" ||
    snapshot.target.prMetadata?.state === "COMPLETED";
  const planState: LayerAnnotationState =
    run?.status === "running"
      ? "in_progress"
      : run?.status === "succeeded" && run.prUrl
        ? isMerged
          ? "merged"
          : "pr_open"
        : "planned";
  const planBadge =
    planState === "in_progress"
      ? "● IN PROGRESS"
      : planState === "pr_open"
        ? `PR #${run?.prNumber ?? ""} OPEN`.trim()
        : planState === "merged"
          ? "✓ MERGED"
          : "PLANNED";

  let plannedHitCount = 0;
  for (const pin of snapshot.pinnedChanges ?? []) {
    const flowDirect = pin.targetId === flow.id;
    for (let idx = 0; idx < flow.steps.length; idx += 1) {
      const st = flow.steps[idx]!;
      const stepMatch =
        pin.targetId === st.id ||
        pin.targetId === st.nodeId ||
        st.collaboratorNodeIds.includes(pin.targetId) ||
        (pin.filePath !== undefined && pin.filePath === st.filePath) ||
        (flowDirect && idx === 0);
      if (stepMatch) {
        plannedHitCount += 1;
        pushAnnotation(l1PlannedNodes, st.id, {
          id: `plan-l1:${pin.id}:${st.id}`,
          state: planState,
          badge: planBadge,
          headline: pin.instruction,
          rationale: run?.step,
          prUrl: run?.prUrl,
          prNumber: run?.prNumber,
          linkedId: pin.id
        });
      }
    }
  }

  if (plannedHitCount > 0) {
    scoped.push({
      id: `layer-planned:L1:${flow.id}`,
      kind: "planned",
      depthLevel: 1,
      scopeId: flow.id,
      title: `Planned in ${flow.title}`,
      subtitle: "Pending proposals inside this journey",
      source: "builtin",
      defaultVisible: true,
      defaultOpacity: 1,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: planBadge },
      count: plannedHitCount,
      nodeAnnotations: l1PlannedNodes,
      edgeOverlays: [],
      regionOverlays: []
    });
  }

  // 3. L1 Flow-Scoped Improvements Overlay (ONLY if steps in this flow have hotspots)
  const l1ImpNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  const impById = new Map(
    (snapshot.improvements ?? []).map((imp) => [imp.id, imp])
  );
  let impCount = 0;
  for (const st of flow.steps) {
    for (const iid of st.improvementIds) {
      const imp = impById.get(iid);
      if (!imp) continue;
      impCount += 1;
      pushAnnotation(l1ImpNodes, st.id, {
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
  if (impCount > 0) {
    scoped.push({
      id: `layer-improvements:L1:${flow.id}`,
      kind: "improvements",
      depthLevel: 1,
      scopeId: flow.id,
      title: `Improvements in ${flow.title}`,
      subtitle: "Hotspot suggestions inside this journey",
      source: "builtin",
      defaultVisible: false,
      defaultOpacity: 1,
      style: { tint: "violet", borderStyle: "solid", badgeLabel: "INSIGHT" },
      count: impCount,
      nodeAnnotations: l1ImpNodes,
      edgeOverlays: [],
      regionOverlays: []
    });
  }

  // 4. L1 Flow-Scoped External Services Overlay
  const l1ExtNodes: Record<string, LayerNodeAnnotationItem[]> = {};
  let extStepCount = 0;
  for (const st of flow.steps) {
    if (st.externalDependencies.length === 0) continue;
    extStepCount += 1;
    pushAnnotation(l1ExtNodes, st.id, {
      id: `ext-l1:${st.id}`,
      state: "external",
      headline: st.externalDependencies.map((d) => d.label).join(" · "),
      tags: st.externalDependencies.map((d) => ({
        id: `${d.kind}-${d.label}`,
        label: d.label,
        kind: d.kind
      }))
    });
  }
  if (extStepCount > 0) {
    scoped.push({
      id: `layer-external-services:L1:${flow.id}`,
      kind: "external-services",
      depthLevel: 1,
      scopeId: flow.id,
      title: `External I/O in ${flow.title}`,
      subtitle: "External dependencies touched by steps in this journey",
      source: "builtin",
      defaultVisible: false,
      defaultOpacity: 1,
      style: { tint: "teal", borderStyle: "solid", badgeLabel: "I/O" },
      count: extStepCount,
      nodeAnnotations: l1ExtNodes,
      edgeOverlays: [],
      regionOverlays: []
    });
  }

  // 5. L2 Step-Design Scoped Change Overlays (ONLY for steps whose rules/contracts/collaborators changed!)
  for (const st of flow.steps) {
    if (st.diffStatus === "unchanged") continue;
    const changedRules = st.decisions.filter((d) => d.diffStatus !== "unchanged");
    const changedContracts = st.contracts.filter(
      (c) => c.diffStatus !== "unchanged"
    );
    const l2SummaryParts: string[] = [];
    if (changedRules.length > 0) {
      l2SummaryParts.push(
        `${changedRules.length} rule${changedRules.length === 1 ? "" : "s"} changed`
      );
    }
    if (changedContracts.length > 0) {
      l2SummaryParts.push(
        `${changedContracts.length} contract${
          changedContracts.length === 1 ? "" : "s"
        } changed`
      );
    }
    if (l2SummaryParts.length === 0) {
      l2SummaryParts.push(st.behavioralChange || st.diffSummary || "Internal implementation updated");
    }

    scoped.push({
      id: `layer-change:L2:${st.id}`,
      kind: "change",
      depthLevel: 2,
      scopeId: st.id,
      title: `Step Design Changes · ${st.title}`,
      subtitle: l2SummaryParts.join(" · "),
      source: "builtin",
      defaultVisible: snapshot.target.kind === "pr",
      defaultOpacity: 1,
      style: { tint: "amber", borderStyle: "solid", badgeLabel: "DESIGN DIFF" },
      count: Math.max(1, changedRules.length + changedContracts.length),
      nodeAnnotations: {
        [st.id]: [
          {
            id: `chg-l2:${st.id}`,
            state: st.diffStatus,
            badge: "DESIGN DIFF",
            headline: l2SummaryParts.join(" · "),
            rationale: st.changeRationale
          }
        ]
      },
      edgeOverlays: [],
      regionOverlays: []
    });
  }

  return scoped;
}
