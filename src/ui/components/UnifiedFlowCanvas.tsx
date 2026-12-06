import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useOnViewportChange,
  useReactFlow,
  type Edge,
  type Viewport
} from "@xyflow/react";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  RotateCcw,
  Sparkles,
  Zap
} from "lucide-react";
import {
  buildScenarioOverviewGraph,
  buildScenarioSpineGraph,
  buildSemanticZoomGraph,
  humanizeArchTitle,
  resolveSnapshotScenarios,
  resolveZoomRungFromViewport,
  sanitizePlainTextLabel,
  zoomRungToSemanticLevel,
  type WorldBounds
} from "../layout";
import type {
  DiffStatus,
  FlowLensSnapshot,
  SelectedElement,
  WorkspaceLens,
  ZoomRung
} from "../types";
import { ArchComponentNode } from "./nodes/ArchComponentNode";
import { ScenarioCardNode } from "./nodes/ScenarioCardNode";
import { ScenarioStepNode } from "./nodes/ScenarioStepNode";
import { StageContainerNode } from "./nodes/StageContainerNode";
import { StageFlowNode } from "./nodes/StageFlowNode";
import { SubFlowNode } from "./nodes/SubFlowNode";
import { PrecisionMicroscopeView } from "./PrecisionMicroscopeView";

const NODE_TYPES = {
  stageFlow: StageFlowNode,
  stageContainer: StageContainerNode,
  subFlow: SubFlowNode,
  archComponent: ArchComponentNode,
  scenarioCard: ScenarioCardNode,
  scenarioStep: ScenarioStepNode
};

export interface UnifiedFlowCanvasProps {
  snapshot: FlowLensSnapshot;
  lens: WorkspaceLens;
  activeRung: ZoomRung;
  activeScenarioId: string | null;
  activeStepId: string | null;
  activeLine: number | null;
  selected: SelectedElement | null;
  requestedRungCommand: {
    seq: number;
    rung: ZoomRung;
  } | null;
  onlyChanged: boolean;
  searchQuery: string;
  highlightHotspots: boolean;
  onSelectRung: (rung: ZoomRung) => void;
  onViewportAutoRungChange: (rung: ZoomRung, zoomPercent: number) => void;
  onViewportZoomPercent: (zoomPercent: number) => void;
  onDrillScenario: (scenarioId: string, rung: ZoomRung) => void;
  onDrillStep: (stepId: string, rung: ZoomRung, line?: number | null) => void;
  onPlayheadStepChange: (stepId: string) => void;
  onChangeActiveLine: (line: number | null) => void;
  onResetFilters: () => void;
  onSelectElement: (
    el: SelectedElement | null,
    options?: {
      tab?: "overview" | "connections" | "ask";
      focusChangeBox?: boolean;
    }
  ) => void;
  onOpenImprovement: (improvementId: string) => void;
}

function UnifiedFlowCanvasInner({
  snapshot,
  lens,
  activeRung,
  activeScenarioId,
  activeStepId,
  activeLine,
  selected,
  requestedRungCommand,
  onlyChanged,
  searchQuery,
  highlightHotspots,
  onSelectRung,
  onViewportAutoRungChange,
  onViewportZoomPercent,
  onDrillScenario,
  onDrillStep,
  onPlayheadStepChange,
  onChangeActiveLine,
  onResetFilters,
  onSelectElement,
  onOpenImprovement
}: UnifiedFlowCanvasProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [showAllLinks, setShowAllLinks] = useState(false);

  const rungRef = useRef<ZoomRung>(activeRung);
  rungRef.current = activeRung;

  // Lock timestamp prevents programmatic fitView/fitBounds/zoomTo from clobbering explicit Rung clicks
  const programmaticZoomUntilRef = useRef<number>(Date.now() + 700);
  const manualZoomUntilRef = useRef<number>(0);

  const lockProgrammaticZoom = useCallback((ms = 620) => {
    programmaticZoomUntilRef.current = Date.now() + ms;
  }, []);

  const { fitView, fitBounds, zoomTo, setCenter, getZoom } = useReactFlow();

  useOnViewportChange({
    onChange: useCallback(
      (vp: Viewport) => {
        const pct = Math.round(vp.zoom * 100);
        const now = Date.now();
        if (
          rungRef.current === 4 ||
          now < programmaticZoomUntilRef.current ||
          now > manualZoomUntilRef.current
        ) {
          onViewportZoomPercent(pct);
          return;
        }
        const nextRung = resolveZoomRungFromViewport(vp.zoom, rungRef.current);
        onViewportAutoRungChange(nextRung, pct);
      },
      [onViewportAutoRungChange, onViewportZoomPercent]
    )
  });

  const stageBoundsRef = useRef<Map<string, WorldBounds>>(new Map());
  const subFlowBoundsRef = useRef<Map<string, WorldBounds>>(new Map());
  const stepBoundsRef = useRef<Map<string, WorldBounds>>(new Map());

  const scenarios = useMemo(
    () => resolveSnapshotScenarios(snapshot),
    [snapshot]
  );
  const activeScenario = useMemo(
    () =>
      scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0] ?? null,
    [scenarios, activeScenarioId]
  );

  const handleZoomIntoStage = useCallback(
    (stageId: string) => {
      lockProgrammaticZoom(650);
      onSelectRung(2);
      const b = stageBoundsRef.current.get(stageId);
      if (b) {
        window.setTimeout(() => {
          lockProgrammaticZoom(600);
          void fitBounds(b, { padding: 0.14, duration: 340 });
        }, 30);
      }
    },
    [fitBounds, lockProgrammaticZoom, onSelectRung]
  );

  const handleZoomIntoSubFlow = useCallback(
    (subFlowId: string) => {
      lockProgrammaticZoom(650);
      onSelectRung(3);
      const b = subFlowBoundsRef.current.get(subFlowId);
      if (b) {
        window.setTimeout(() => {
          lockProgrammaticZoom(600);
          void fitBounds(b, { padding: 0.18, duration: 340 });
        }, 30);
      }
    },
    [fitBounds, lockProgrammaticZoom, onSelectRung]
  );

  const selectedFocusId =
    selected?.kind === "stage"
      ? selected.id
      : selected?.kind === "subflow"
        ? selected.id
        : selected?.kind === "node"
          ? selected.id
          : selected?.kind === "method"
            ? selected.nodeId
            : null;

  // Build Scenario Overview (Rung 1 in scenarios lens)
  const scenarioOverview = useMemo(() => {
    if (lens !== "scenarios" || activeRung !== 1) {
      return null;
    }
    return buildScenarioOverviewGraph(
      snapshot,
      { onlyChanged, searchQuery },
      {
        selectedScenarioId:
          selected?.kind === "scenario" ? selected.id : null,
        activeScenarioId: activeScenario?.id ?? null,
        highlightHotspots,
        onSelectScenario: (scenarioId) =>
          onSelectElement({ kind: "scenario", id: scenarioId }),
        onTraceSpine: (scenarioId) => {
          lockProgrammaticZoom(650);
          onDrillScenario(scenarioId, 2);
        },
        onOpenImprovement
      }
    );
  }, [
    lens,
    activeRung,
    snapshot,
    onlyChanged,
    searchQuery,
    selected,
    activeScenario?.id,
    highlightHotspots,
    onSelectElement,
    lockProgrammaticZoom,
    onDrillScenario,
    onOpenImprovement
  ]);

  // Build Scenario Spine (Rung 2 compact & Rung 3 expanded in scenarios lens)
  const effectiveStepId = useMemo(() => {
    if (!activeScenario || activeScenario.steps.length === 0) {
      return null;
    }
    const found = activeScenario.steps.find((s) => s.id === activeStepId);
    if (found) {
      return found.id;
    }
    const firstChanged = activeScenario.steps.find(
      (s) => s.diffStatus !== "unchanged"
    );
    return (firstChanged ?? activeScenario.steps[0]).id;
  }, [activeScenario, activeStepId]);

  const scenarioSpine = useMemo(() => {
    if (lens !== "scenarios" || (activeRung !== 2 && activeRung !== 3)) {
      return null;
    }
    return buildScenarioSpineGraph(snapshot, activeScenario?.id, {
      expanded: activeRung === 3,
      onlyChanged,
      searchQuery,
      playheadStepId: effectiveStepId,
      selectedStepId: selected?.kind === "step" ? selected.stepId : null,
      highlightHotspots,
      onSelectStep: (stepId) => {
        onPlayheadStepChange(stepId);
        if (activeScenario) {
          onSelectElement({
            kind: "step",
            scenarioId: activeScenario.id,
            stepId
          });
        }
      },
      onInspectRules: (stepId) => {
        lockProgrammaticZoom(650);
        onDrillStep(stepId, 3);
      },
      onOpenCode: (stepId, line) => {
        lockProgrammaticZoom(650);
        onDrillStep(stepId, 4, line ?? null);
      },
      onSelectCollaborator: (nodeId) =>
        onSelectElement({ kind: "node", id: nodeId }),
      onOpenImprovement
    });
  }, [
    lens,
    activeRung,
    snapshot,
    activeScenario,
    onlyChanged,
    searchQuery,
    effectiveStepId,
    selected,
    highlightHotspots,
    onPlayheadStepChange,
    onSelectElement,
    lockProgrammaticZoom,
    onDrillStep,
    onOpenImprovement
  ]);

  if (scenarioSpine) {
    stepBoundsRef.current = scenarioSpine.stepBounds;
  }

  // Build System Map Graph (Rung 1/2/3 in system-map lens)
  const systemMapBuilt = useMemo(() => {
    if (lens !== "system-map" || activeRung === 4) {
      return null;
    }
    const semanticLevel = zoomRungToSemanticLevel(activeRung);
    return buildSemanticZoomGraph(
      snapshot,
      semanticLevel,
      {
        onlyChanged,
        searchQuery,
        showAllLinks
      },
      {
        selectedElement: selected,
        focusId: hoveredId ?? selectedFocusId,
        highlightHotspots,
        onSelectStage: (stageId) =>
          onSelectElement({ kind: "stage", id: stageId }),
        onZoomIntoStage: handleZoomIntoStage,
        onSelectSubFlow: (subFlowId) =>
          onSelectElement({ kind: "subflow", id: subFlowId }),
        onZoomIntoSubFlow: handleZoomIntoSubFlow,
        onSelectNode: (nodeId) =>
          onSelectElement({ kind: "node", id: nodeId }),
        onSelectMethod: (nodeId, methodId) =>
          onSelectElement({ kind: "method", nodeId, methodId }),
        onOpenImprovement
      }
    );
  }, [
    lens,
    activeRung,
    snapshot,
    onlyChanged,
    searchQuery,
    showAllLinks,
    selected,
    hoveredId,
    selectedFocusId,
    highlightHotspots,
    onSelectElement,
    handleZoomIntoStage,
    handleZoomIntoSubFlow,
    onOpenImprovement
  ]);

  if (systemMapBuilt) {
    stageBoundsRef.current = systemMapBuilt.stageBounds;
    subFlowBoundsRef.current = systemMapBuilt.subFlowBounds;
  }

  const activeNodes =
    lens === "scenarios"
      ? activeRung === 1
        ? (scenarioOverview?.nodes ?? [])
        : (scenarioSpine?.nodes ?? [])
      : (systemMapBuilt?.nodes ?? []);

  const activeEdges =
    lens === "scenarios"
      ? activeRung === 1
        ? (scenarioOverview?.edges ?? [])
        : (scenarioSpine?.edges ?? [])
      : (systemMapBuilt?.edges ?? []);

  const hiddenLinksCount = systemMapBuilt?.hiddenLinksCount ?? 0;

  // Pan smoothly to a step when Playhead advances at Rung 2 or Rung 3
  const panToStep = useCallback(
    (stepId: string) => {
      if (activeRung === 4) {
        return;
      }
      const b = stepBoundsRef.current.get(stepId);
      if (!b) {
        return;
      }
      lockProgrammaticZoom(600);
      const curZoom = Math.max(0.62, Math.min(getZoom() || 0.85, 1.05));
      void setCenter(b.x + b.width / 2, b.y + b.height / 2, {
        zoom: curZoom,
        duration: 280
      });
    },
    [activeRung, getZoom, lockProgrammaticZoom, setCenter]
  );

  // Playhead ordered step list
  const playheadSteps = useMemo(() => {
    if (scenarioSpine && scenarioSpine.visibleSteps.length > 0) {
      return scenarioSpine.visibleSteps;
    }
    return activeScenario?.steps ?? [];
  }, [scenarioSpine, activeScenario]);

  const currentStepIndex = useMemo(() => {
    if (playheadSteps.length === 0) return 0;
    const idx = playheadSteps.findIndex((s) => s.id === effectiveStepId);
    return idx >= 0 ? idx : 0;
  }, [playheadSteps, effectiveStepId]);

  const activeStepObj = playheadSteps[currentStepIndex] ?? null;
  const changedPlayheadSteps = useMemo(
    () => playheadSteps.filter((s) => s.diffStatus !== "unchanged"),
    [playheadSteps]
  );

  // Global Guided Change Walkthrough across all scenarios & steps
  const allChangedWalkthroughSteps = useMemo(() => {
    const items: Array<{
      scenarioId: string;
      stepId: string;
      title: string;
    }> = [];
    for (const sc of scenarios) {
      for (const st of sc.steps) {
        if (st.diffStatus !== "unchanged") {
          items.push({
            scenarioId: sc.id,
            stepId: st.id,
            title: st.title
          });
        }
      }
    }
    return items;
  }, [scenarios]);

  const currentWalkthroughIndex = useMemo(() => {
    if (allChangedWalkthroughSteps.length === 0) return -1;
    const idx = allChangedWalkthroughSteps.findIndex(
      (item) =>
        item.scenarioId === activeScenario?.id &&
        item.stepId === effectiveStepId
    );
    return idx;
  }, [allChangedWalkthroughSteps, activeScenario?.id, effectiveStepId]);

  const stepWalkthroughBy = useCallback(
    (delta: number) => {
      if (allChangedWalkthroughSteps.length === 0) return;
      const nextIdx =
        activeRung === 1
          ? 0
          : ((currentWalkthroughIndex >= 0
              ? currentWalkthroughIndex
              : delta > 0
                ? -1
                : 0) +
              delta +
              allChangedWalkthroughSteps.length) %
            allChangedWalkthroughSteps.length;
      const target = allChangedWalkthroughSteps[nextIdx];
      lockProgrammaticZoom(680);
      if (activeScenario?.id !== target.scenarioId || activeRung === 1) {
        onDrillScenario(target.scenarioId, activeRung >= 2 ? activeRung : 2);
      }
      onPlayheadStepChange(target.stepId);
      window.setTimeout(() => panToStep(target.stepId), 60);
    },
    [
      allChangedWalkthroughSteps,
      currentWalkthroughIndex,
      activeScenario?.id,
      activeRung,
      lockProgrammaticZoom,
      onDrillScenario,
      onPlayheadStepChange,
      panToStep
    ]
  );

  const stepPlayheadBy = useCallback(
    (delta: number) => {
      if (playheadSteps.length === 0) return;
      const nextIdx =
        (currentStepIndex + delta + playheadSteps.length) %
        playheadSteps.length;
      const nextStep = playheadSteps[nextIdx];
      onPlayheadStepChange(nextStep.id);
      panToStep(nextStep.id);
    },
    [playheadSteps, currentStepIndex, onPlayheadStepChange, panToStep]
  );

  const stepToNextChanged = useCallback(() => {
    if (changedPlayheadSteps.length === 0 || playheadSteps.length === 0) {
      return;
    }
    for (let offset = 1; offset <= playheadSteps.length; offset += 1) {
      const candidate =
        playheadSteps[(currentStepIndex + offset) % playheadSteps.length];
      if (candidate.diffStatus !== "unchanged") {
        onPlayheadStepChange(candidate.id);
        panToStep(candidate.id);
        return;
      }
    }
  }, [
    changedPlayheadSteps.length,
    playheadSteps,
    currentStepIndex,
    onPlayheadStepChange,
    panToStep
  ]);

  // Wire ArrowLeft / ArrowRight playhead stepping when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lens !== "scenarios" || activeRung < 2) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        Boolean(target?.isContentEditable);
      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepPlayheadBy(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepPlayheadBy(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lens, activeRung, stepPlayheadBy]);

  // Fit viewport deterministically on lens/target/filter/rung transitions
  useEffect(() => {
    if (activeRung === 4) {
      return;
    }
    lockProgrammaticZoom(680);
    const timer = window.setTimeout(() => {
      lockProgrammaticZoom(580);
      if (lens === "scenarios") {
        if (activeRung === 1) {
          void fitView({ padding: 0.14, maxZoom: 0.96, duration: 280 });
        } else if (activeRung === 2) {
          void fitView({ padding: 0.14, maxZoom: 0.94, duration: 300 });
        } else {
          void fitView({ padding: 0.14, maxZoom: 0.88, duration: 320 });
        }
        return;
      }

      // lens === "system-map"
      if (activeRung === 1) {
        void fitView({ padding: 0.14, maxZoom: 0.4, duration: 280 });
        return;
      }
      if (activeRung === 2) {
        const preferredStageId =
          selected?.kind === "stage"
            ? selected.id
            : snapshot.mainFlow.stages.find(
                (s) =>
                  s.diffCounts.added +
                    s.diffCounts.modified +
                    s.diffCounts.removed >
                  0
              )?.id ?? snapshot.mainFlow.stages[0]?.id;
        const sb = preferredStageId
          ? stageBoundsRef.current.get(preferredStageId)
          : undefined;
        if (sb) {
          void fitBounds(
            {
              x: sb.x - 40,
              y: sb.y - 20,
              width: sb.width + 80,
              height: sb.height + 40
            },
            { padding: 0.08, duration: 320 }
          );
        } else {
          void zoomTo(0.62, { duration: 300 });
        }
        return;
      }

      // system-map Rung 3: component level
      const allSubFlows = snapshot.mainFlow.subFlows ?? [];
      const preferredSfId =
        selected?.kind === "subflow"
          ? selected.id
          : allSubFlows.find(
              (sf) =>
                sf.diffCounts.added +
                  sf.diffCounts.modified +
                  sf.diffCounts.removed >
                0
            )?.id ?? Array.from(subFlowBoundsRef.current.keys())[0];
      const sfb = preferredSfId
        ? subFlowBoundsRef.current.get(preferredSfId)
        : undefined;
      if (sfb) {
        const winW = Math.min(sfb.width, 860);
        const winH = Math.min(sfb.height, 560);
        void fitBounds(
          {
            x: sfb.x + (sfb.width - winW) / 2,
            y: sfb.y + (sfb.height - winH) / 2,
            width: winW,
            height: winH
          },
          { padding: 0.12, duration: 320 }
        );
      } else {
        void zoomTo(1.02, { duration: 300 });
      }
    }, 45);

    return () => window.clearTimeout(timer);
  }, [
    lens,
    activeRung,
    activeScenario?.id,
    requestedRungCommand?.seq,
    snapshot.target.rawInput,
    onlyChanged,
    fitView,
    fitBounds,
    zoomTo,
    lockProgrammaticZoom
  ]);

  // Resolve selected node/method for system-map Rung 4
  const selectedArchNode = useMemo(() => {
    if (selected?.kind === "node") {
      return snapshot.nodes.find((n) => n.id === selected.id) ?? null;
    }
    if (selected?.kind === "method") {
      return snapshot.nodes.find((n) => n.id === selected.nodeId) ?? null;
    }
    return null;
  }, [selected, snapshot.nodes]);

  const selectedArchMethod = useMemo(() => {
    if (selected?.kind === "method" && selectedArchNode) {
      return (
        selectedArchNode.methods.find((m) => m.id === selected.methodId) ?? null
      );
    }
    return null;
  }, [selected, selectedArchNode]);

  const rungBadgeLabel =
    activeRung === 1
      ? "Overview"
      : activeRung === 2
        ? "Flow"
        : activeRung === 3
          ? "Design"
          : "Code";

  return (
    <div
      className="fl-unified-canvas-shell"
      onWheel={() => {
        manualZoomUntilRef.current = Date.now() + 360;
      }}
      onTouchMove={() => {
        manualZoomUntilRef.current = Date.now() + 360;
      }}
    >
      {/* Persistent Top-Left Breadcrumb & Playhead Bar */}
      <header
        className="fl-canvas-breadcrumb-bar"
        aria-label="Flow Navigation and Walkthrough"
      >
        <nav className="fl-breadcrumb-trail" aria-label="Breadcrumb">
          <button
            type="button"
            className={`fl-crumb-btn ${activeRung === 1 ? "is-current" : ""}`}
            onClick={() => {
              lockProgrammaticZoom(650);
              onSelectRung(1);
            }}
          >
            <Compass size={13} />
            <span>Overview</span>
          </button>

          {lens === "scenarios" && activeRung >= 2 && activeScenario && (
            <>
              <span className="fl-crumb-sep" aria-hidden="true">
                ›
              </span>
              <button
                type="button"
                className={`fl-crumb-btn ${
                  activeRung === 2 ? "is-current" : ""
                }`}
                onClick={() => {
                  lockProgrammaticZoom(650);
                  onSelectRung(2);
                }}
              >
                <span>{sanitizePlainTextLabel(activeScenario.title)}</span>
              </button>
            </>
          )}

          {lens === "scenarios" && activeRung >= 3 && activeStepObj && (
            <>
              <span className="fl-crumb-sep" aria-hidden="true">
                ›
              </span>
              <button
                type="button"
                className={`fl-crumb-btn ${
                  activeRung === 3 ? "is-current" : ""
                }`}
                onClick={() => {
                  lockProgrammaticZoom(650);
                  onSelectRung(3);
                }}
              >
                <span>
                  Step {String(activeStepObj.order).padStart(2, "0")}:{" "}
                  {sanitizePlainTextLabel(activeStepObj.title)}
                </span>
              </button>
            </>
          )}

          {lens === "system-map" && activeRung >= 2 && (
            <>
              <span className="fl-crumb-sep" aria-hidden="true">
                ›
              </span>
              <button
                type="button"
                className={`fl-crumb-btn ${
                  activeRung === 2 ? "is-current" : ""
                }`}
                onClick={() => {
                  lockProgrammaticZoom(650);
                  onSelectRung(2);
                }}
              >
                <span>Stage Sub-Flows</span>
              </button>
            </>
          )}

          {lens === "system-map" && activeRung >= 3 && (
            <>
              <span className="fl-crumb-sep" aria-hidden="true">
                ›
              </span>
              <button
                type="button"
                className={`fl-crumb-btn ${
                  activeRung === 3 ? "is-current" : ""
                }`}
                onClick={() => {
                  lockProgrammaticZoom(650);
                  onSelectRung(3);
                }}
              >
                <span>
                  {selectedArchNode
                    ? humanizeArchTitle(selectedArchNode)
                    : "Detailed Components"}
                </span>
              </button>
            </>
          )}

          {activeRung === 4 && (
            <>
              <span className="fl-crumb-sep" aria-hidden="true">
                ›
              </span>
              <span className="fl-crumb-btn is-current">Code</span>
            </>
          )}
        </nav>

        <div className="fl-breadcrumb-right">
          {/* Guided 1-Click Change Walkthrough Stepper when diffs exist */}
          {lens === "scenarios" && allChangedWalkthroughSteps.length > 0 && (
            activeRung === 1 ? (
              <button
                type="button"
                className="fl-walkthrough-pill"
                onClick={() => stepWalkthroughBy(1)}
                title="Walk through every behavioral change step-by-step"
              >
                <Zap size={12} />
                <span>
                  Review Changes ({allChangedWalkthroughSteps.length}) →
                </span>
              </button>
            ) : (
              <div
                className="fl-walkthrough-group"
                role="group"
                aria-label="Guided Change Walkthrough"
              >
                <button
                  type="button"
                  className="fl-walkthrough-step-btn"
                  onClick={() => stepWalkthroughBy(-1)}
                  title="Previous changed step"
                  aria-label="Previous changed step"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  className="fl-walkthrough-label-btn"
                  onClick={() => stepWalkthroughBy(1)}
                  title="Jump to next changed step"
                >
                  <Zap size={11} />
                  <span>
                    Change{" "}
                    {currentWalkthroughIndex >= 0
                      ? currentWalkthroughIndex + 1
                      : 1}{" "}
                    / {allChangedWalkthroughSteps.length}
                  </span>
                </button>
                <button
                  type="button"
                  className="fl-walkthrough-step-btn"
                  onClick={() => stepWalkthroughBy(1)}
                  title="Next changed step"
                  aria-label="Next changed step"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            )
          )}

          {/* Sleek Playhead Controls at Flow & Design */}
          {lens === "scenarios" &&
            (activeRung === 2 || activeRung === 3) &&
            playheadSteps.length > 0 && (
              <div
                className="fl-playhead-controls"
                role="group"
                aria-label="Step Playhead Controls"
              >
                <button
                  type="button"
                  className="fl-playhead-btn"
                  onClick={() => stepPlayheadBy(-1)}
                  title="Previous Step (Left Arrow)"
                >
                  <ChevronLeft size={13} />
                  <span>Prev</span>
                </button>

                <span className="fl-playhead-counter">
                  Step {currentStepIndex + 1} of {playheadSteps.length}
                </span>

                <button
                  type="button"
                  className="fl-playhead-btn"
                  onClick={() => stepPlayheadBy(1)}
                  title="Next Step (Right Arrow)"
                >
                  <span>Next</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            )}

          {lens === "system-map" &&
            activeRung !== 4 &&
            (hiddenLinksCount > 0 || showAllLinks) && (
              <button
                type="button"
                className={`fl-filter-chip ${showAllLinks ? "is-active" : ""}`}
                onClick={() => setShowAllLinks((v) => !v)}
              >
                <span>
                  {showAllLinks
                    ? "Primary spine"
                    : `All links (+${hiddenLinksCount})`}
                </span>
              </button>
            )}

          <span className="fl-hud-level-pill">{rungBadgeLabel}</span>
        </div>
      </header>

      <div className="fl-canvas-stage-viewport">
        {activeRung === 4 ? (
          <PrecisionMicroscopeView
            snapshot={snapshot}
            lens={lens}
            activeScenario={activeScenario}
            activeStep={activeStepObj}
            selectedNode={selectedArchNode}
            selectedMethod={selectedArchMethod}
            activeLine={activeLine}
            onSelectStep={(stepId) => {
              onPlayheadStepChange(stepId);
              onChangeActiveLine(null);
            }}
            onSelectNodeMethod={(nodeId, methodId) => {
              onChangeActiveLine(null);
              if (methodId) {
                onSelectElement({ kind: "method", nodeId, methodId });
              } else {
                onSelectElement({ kind: "node", id: nodeId });
              }
            }}
            onChangeActiveLine={onChangeActiveLine}
            onOpenInspectorAsk={(el) => onSelectElement(el, { tab: "ask" })}
            onOpenInspectorSteer={(el) =>
              onSelectElement(el, { tab: "overview", focusChangeBox: true })
            }
            onSelectCollaborator={(nodeId) =>
              onSelectElement({ kind: "node", id: nodeId })
            }
            onOpenImprovement={onOpenImprovement}
          />
        ) : activeNodes.length === 0 ? (
          <div className="fl-empty-canvas-card">
            <Sparkles size={24} />
            <h3>
              {onlyChanged && !searchQuery
                ? "Clean Baseline — Zero Active Changes"
                : "No Elements Match Filter"}
            </h3>
            <p>
              {onlyChanged && !searchQuery
                ? "Switch to All Elements in the left panel or load a Pull Request / Branch comparison."
                : "Clear the active search or scope filter in the left panel."}
            </p>
            <button
              type="button"
              className="fl-btn fl-btn-secondary"
              onClick={onResetFilters}
            >
              <RotateCcw size={13} />
              <span>Show All Elements</span>
            </button>
          </div>
        ) : (
          <ReactFlow
            nodes={activeNodes}
            edges={activeEdges}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{
              padding: 0.14,
              maxZoom: lens === "system-map" && activeRung === 1 ? 0.42 : 0.96
            }}
            minZoom={0.12}
            maxZoom={2.2}
            proOptions={{ hideAttribution: true }}
            onPaneClick={() => onSelectElement(null)}
            onNodeMouseEnter={(_evt, node) => {
              if (!node.id.startsWith("container:")) {
                setHoveredId(node.id);
              }
            }}
            onNodeMouseLeave={() => setHoveredId(null)}
            onEdgeClick={(_evt, edge: Edge) => {
              const edgeData = (edge.data ?? {}) as {
                label?: string;
                summary?: string;
                diffStatus?: DiffStatus;
              };
              const fallbackLabel =
                typeof edge.label === "string" ? edge.label : "";
              onSelectElement({
                kind: "edge",
                id: edge.id,
                isMainFlow: lens === "system-map" && activeRung === 1,
                label: edgeData.label || fallbackLabel || "Flow Transition",
                summary:
                  edgeData.summary ||
                  fallbackLabel ||
                  `Flow connection between ${edge.source} and ${edge.target}.`,
                diffStatus: edgeData.diffStatus
              });
            }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.3}
              color="var(--fl-canvas-dot)"
            />
            <Controls showInteractive={false} className="fl-rf-controls" />
          </ReactFlow>
        )}

        {activeRung !== 4 && (
          <div className="fl-floating-legend">
            <span className="fl-legend-item">
              <span className="fl-legend-swatch is-added" /> Added
            </span>
            <span className="fl-legend-item">
              <span className="fl-legend-swatch is-modified" /> Modified
            </span>
            <span className="fl-legend-item">
              <span className="fl-legend-swatch is-removed" /> Removed
            </span>
            <span className="fl-legend-item">
              <span className="fl-legend-swatch is-violet" /> Risk Hotspot
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function UnifiedFlowCanvas(props: UnifiedFlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <UnifiedFlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

