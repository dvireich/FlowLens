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
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  RotateCcw,
  Search,
  Sparkles,
  Zap
} from "lucide-react";
import {
  buildScenarioOverviewGraph,
  buildScenarioSpineGraph,
  buildSemanticZoomGraph,
  estimateScenarioCardHeight,
  resolveSnapshotScenarios,
  sanitizePlainTextLabel,
  SCENARIO_CARD_WIDTH,
  type WorldBounds
} from "../layout";
import type {
  DiffStatus,
  ExplorerView,
  FlowLensSnapshot,
  SelectedElement
} from "../types";
import {
  resolveLodTierFromZoom,
  SemanticZoomContext,
  type LodTier
} from "../zoomContext";
import { animateCameraFlyTo } from "../cameraMotion";
import { ArchComponentNode } from "./nodes/ArchComponentNode";
import { ScenarioCardNode } from "./nodes/ScenarioCardNode";
import { ScenarioStepNode } from "./nodes/ScenarioStepNode";
import { StageContainerNode } from "./nodes/StageContainerNode";
import { StageFlowNode } from "./nodes/StageFlowNode";
import { SubFlowNode } from "./nodes/SubFlowNode";
import { UnreachedModulesNode } from "./nodes/UnreachedModulesNode";

const NODE_TYPES = {
  stageFlow: StageFlowNode,
  stageContainer: StageContainerNode,
  subFlow: SubFlowNode,
  archComponent: ArchComponentNode,
  scenarioCard: ScenarioCardNode,
  scenarioStep: ScenarioStepNode,
  unreachedGroup: UnreachedModulesNode
};

const PRO_OPTIONS = { hideAttribution: true };

export interface UnifiedFlowCanvasProps {
  snapshot: FlowLensSnapshot;
  view: ExplorerView;
  expandedFlowIds: ReadonlySet<string>;
  activeScenarioId: string | null;
  activeStepId: string | null;
  selectedSubsystemId: string | null;
  selected: SelectedElement | null;
  navigationSeq: number;
  unreachedFocusSeq: number;
  walkthroughTriggerSeq: number;
  onlyChanged: boolean;
  searchQuery: string;
  highlightHotspots: boolean;
  onChangeView: (view: ExplorerView) => void;
  onSelectScenario: (scenarioId: string) => void;
  onCollapseFlowRegion: (scenarioId: string) => void;
  onPlayheadStepChange: (stepId: string) => void;
  onOpenStepCode: (
    scenarioId: string,
    stepId: string,
    line?: number | null
  ) => void;
  onOpenNodeCode: (nodeId: string) => void;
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
  view,
  expandedFlowIds,
  activeScenarioId,
  activeStepId,
  selectedSubsystemId,
  selected,
  navigationSeq,
  unreachedFocusSeq,
  walkthroughTriggerSeq,
  onlyChanged,
  searchQuery,
  highlightHotspots,
  onChangeView,
  onSelectScenario,
  onCollapseFlowRegion,
  onPlayheadStepChange,
  onOpenStepCode,
  onOpenNodeCode,
  onResetFilters,
  onSelectElement,
  onOpenImprovement
}: UnifiedFlowCanvasProps) {
  const [showAllLinks, setShowAllLinks] = useState(false);
  const [expandedStepIds, setExpandedStepIds] = useState<Set<string>>(
    () => new Set()
  );
  const [lodTier, setLodTier] = useState<LodTier>("standard");
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);

  const lodRef = useRef<LodTier>(lodTier);
  lodRef.current = lodTier;
  const viewRef = useRef<ExplorerView>(view);
  viewRef.current = view;
  const expandedFlowsRef = useRef<ReadonlySet<string>>(expandedFlowIds);
  expandedFlowsRef.current = expandedFlowIds;

  const shellRef = useRef<HTMLDivElement | null>(null);
  const programmaticZoomUntilRef = useRef<number>(Date.now() + 700);
  const manualZoomUntilRef = useRef<number>(0);

  const lockProgrammaticZoom = useCallback((ms = 620) => {
    programmaticZoomUntilRef.current = Date.now() + ms;
  }, []);

  const {
    fitView,
    getViewport,
    setViewport,
    getZoom,
    screenToFlowPosition
  } = useReactFlow();

  const cancelCameraAnimRef = useRef<(() => void) | null>(null);

  const flyCameraTo = useCallback(
    (targetWorldX: number, targetWorldY: number, targetZoom: number, durationMs = 450) => {
      cancelCameraAnimRef.current?.();
      const rect = shellRef.current?.getBoundingClientRect();
      const cw = rect?.width || 1100;
      const ch = rect?.height || 780;
      lockProgrammaticZoom(durationMs + 160);
      cancelCameraAnimRef.current = animateCameraFlyTo({
        getViewport,
        setViewport,
        containerWidth: cw,
        containerHeight: ch,
        targetWorldX,
        targetWorldY,
        targetZoom,
        durationMs
      });
    },
    [getViewport, lockProgrammaticZoom, setViewport]
  );

  useEffect(() => {
    return () => {
      cancelCameraAnimRef.current?.();
    };
  }, []);

  const filteredSnapshot = useMemo(() => {
    if (!selectedSubsystemId) {
      return snapshot;
    }
    const allowedNodeIds = new Set(
      snapshot.nodes
        .filter(
          (n) =>
            n.subsystemId === selectedSubsystemId || n.kind === "external"
        )
        .map((n) => n.id)
    );
    return {
      ...snapshot,
      nodes: snapshot.nodes.filter((n) => allowedNodeIds.has(n.id)),
      edges: snapshot.edges.filter(
        (e) => allowedNodeIds.has(e.source) && allowedNodeIds.has(e.target)
      ),
      scenarios: (snapshot.scenarios ?? []).filter((sc) =>
        sc.steps.some((st) => allowedNodeIds.has(st.nodeId))
      )
    };
  }, [snapshot, selectedSubsystemId]);

  const scenarios = useMemo(
    () => resolveSnapshotScenarios(snapshot),
    [snapshot]
  );

  const activeScenario = useMemo(
    () =>
      scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0] ?? null,
    [scenarios, activeScenarioId]
  );

  const hasExpandedFlow =
    view === "flow" || (view === "overview" && expandedFlowIds.size > 0);

  const overviewNodesRef = useRef<
    Array<{ scenarioId: string; centerX: number; centerY: number }>
  >([]);
  const regionBoundsRef = useRef<Map<string, WorldBounds>>(new Map());
  const stepBoundsRef = useRef<Map<string, WorldBounds>>(new Map());
  const unreachedBoundsRef = useRef<WorldBounds | null>(null);

  useOnViewportChange({
    onChange: useCallback(
      (vp: Viewport) => {
        const pct = Math.round(vp.zoom * 100);
        if (zoomReadoutRef.current) {
          zoomReadoutRef.current.textContent = `${pct}%`;
        }

        const nextTier = resolveLodTierFromZoom(vp.zoom, lodRef.current);
        if (nextTier !== lodRef.current) {
          lodRef.current = nextTier;
          setLodTier(nextTier);
        }

        const now = Date.now();
        if (
          now < programmaticZoomUntilRef.current ||
          now > manualZoomUntilRef.current
        ) {
          return;
        }

        // Spatial Google-Maps Zoom Transitions during active wheel/pinch zoom:
        // 1. On World Map: zooming deep (>= 1.22) over a collapsed region expands it in place!
        if (
          viewRef.current === "overview" &&
          vp.zoom >= 1.22 &&
          overviewNodesRef.current.length > 0 &&
          shellRef.current
        ) {
          const collapsedCandidates = overviewNodesRef.current.filter(
            (item) => !expandedFlowsRef.current.has(item.scenarioId)
          );
          if (collapsedCandidates.length > 0) {
            const rect = shellRef.current.getBoundingClientRect();
            const flowPt = screenToFlowPosition({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2
            });
            let best = collapsedCandidates[0];
            let bestDist = Infinity;
            for (const item of collapsedCandidates) {
              const d = Math.hypot(
                item.centerX - flowPt.x,
                item.centerY - flowPt.y
              );
              if (d < bestDist) {
                bestDist = d;
                best = item;
              }
            }
            if (bestDist < 540) {
              lockProgrammaticZoom(760);
              onSelectScenario(best.scenarioId);
              return;
            }
          }
        }

        // 2. Zooming way out (<= 0.34) collapses back to the full bird's-eye World Map!
        if (
          (viewRef.current === "flow" ||
            (viewRef.current === "overview" &&
              expandedFlowsRef.current.size > 0)) &&
          vp.zoom <= 0.34
        ) {
          lockProgrammaticZoom(760);
          onChangeView("overview");
        }
      },
      [
        lockProgrammaticZoom,
        onChangeView,
        onSelectScenario,
        screenToFlowPosition
      ]
    )
  });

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

  const toggleExpandStep = useCallback((stepId: string) => {
    setExpandedStepIds((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) {
        next.delete(stepId);
      } else {
        next.add(stepId);
      }
      return next;
    });
  }, []);

  // Effective step inside active flow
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

  // Build Complete Google-Maps World Map (`view === "overview"`) with In-Place Flow Expansion
  const scenarioOverview = useMemo(() => {
    if (view !== "overview") {
      return null;
    }
    const built = buildScenarioOverviewGraph(
      snapshot,
      { onlyChanged, searchQuery },
      {
        selectedScenarioId:
          selected?.kind === "scenario" ? selected.id : null,
        activeScenarioId: activeScenario?.id ?? null,
        expandedFlowIds,
        expandedStepIds,
        deepInlineCode: lodTier === "deep",
        playheadStepId: effectiveStepId,
        selectedStepId: selected?.kind === "step" ? selected.stepId : null,
        highlightHotspots,
        onSelectScenario: (scenarioId) => {
          lockProgrammaticZoom(650);
          onSelectScenario(scenarioId);
        },
        onTraceSpine: (scenarioId) => {
          lockProgrammaticZoom(650);
          onSelectScenario(scenarioId);
        },
        onCollapseRegion: (scenarioId) => {
          lockProgrammaticZoom(650);
          onCollapseFlowRegion(scenarioId);
        },
        onSelectStep: (scenarioId, stepId) => {
          onPlayheadStepChange(stepId);
          onSelectElement({
            kind: "step",
            scenarioId,
            stepId
          });
        },
        onInspectRules: (stepId) => {
          toggleExpandStep(stepId);
        },
        onOpenStepCode: (scenarioId, stepId, line) => {
          onOpenStepCode(scenarioId, stepId, line ?? null);
        },
        onSelectCollaborator: (nodeId) =>
          onSelectElement({ kind: "node", id: nodeId }),
        onOpenNodeCode,
        onOpenImprovement
      }
    );
    regionBoundsRef.current = built.regionBounds;
    unreachedBoundsRef.current = built.unreachedBounds;
    overviewNodesRef.current = Array.from(built.regionBounds.entries()).map(
      ([scenarioId, b]) => ({
        scenarioId,
        centerX: b.x + b.width / 2,
        centerY: b.y + b.height / 2
      })
    );
    return built;
  }, [
    view,
    snapshot,
    onlyChanged,
    searchQuery,
    selected,
    activeScenario?.id,
    expandedFlowIds,
    expandedStepIds,
    lodTier,
    effectiveStepId,
    highlightHotspots,
    lockProgrammaticZoom,
    onSelectScenario,
    onCollapseFlowRegion,
    onPlayheadStepChange,
    onSelectElement,
    toggleExpandStep,
    onOpenStepCode,
    onOpenNodeCode,
    onOpenImprovement
  ]);

  if (scenarioOverview) {
    stepBoundsRef.current = scenarioOverview.stepBounds;
  }

  // Build Unified Step-by-Step Flow (`view === "flow"`)
  const scenarioSpine = useMemo(() => {
    if (view !== "flow") {
      return null;
    }
    return buildScenarioSpineGraph(filteredSnapshot, activeScenario?.id, {
      expanded: false,
      expandedStepIds,
      deepInlineCode: lodTier === "deep",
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
        toggleExpandStep(stepId);
      },
      onOpenCode: (stepId, line) => {
        if (activeScenario) {
          onOpenStepCode(activeScenario.id, stepId, line ?? null);
        }
      },
      onSelectCollaborator: (nodeId) =>
        onSelectElement({ kind: "node", id: nodeId }),
      onOpenImprovement
    });
  }, [
    view,
    filteredSnapshot,
    activeScenario,
    expandedStepIds,
    lodTier,
    onlyChanged,
    searchQuery,
    effectiveStepId,
    selected,
    highlightHotspots,
    onPlayheadStepChange,
    onSelectElement,
    toggleExpandStep,
    onOpenStepCode,
    onOpenImprovement
  ]);

  if (scenarioSpine) {
    stepBoundsRef.current = scenarioSpine.stepBounds;
  }

  // Build All System Components (`view === "components"`)
  const componentsBuilt = useMemo(() => {
    if (view !== "components") {
      return null;
    }
    const semanticLevel =
      lodTier === "birdseye"
        ? "macro"
        : "component";
    return buildSemanticZoomGraph(
      filteredSnapshot,
      semanticLevel,
      {
        onlyChanged,
        searchQuery,
        showAllLinks
      },
      {
        selectedElement: selected,
        focusId: selectedFocusId,
        highlightHotspots,
        onSelectStage: (stageId) =>
          onSelectElement({ kind: "stage", id: stageId }),
        onZoomIntoStage: () => {
          const vp = getViewport();
          const rect = shellRef.current?.getBoundingClientRect();
          const cw = rect?.width || 1100;
          const ch = rect?.height || 780;
          flyCameraTo(
            (cw / 2 - vp.x) / (vp.zoom || 0.8),
            (ch / 2 - vp.y) / (vp.zoom || 0.8),
            0.95,
            380
          );
        },
        onSelectSubFlow: (subFlowId) =>
          onSelectElement({ kind: "subflow", id: subFlowId }),
        onZoomIntoSubFlow: () => {
          const vp = getViewport();
          const rect = shellRef.current?.getBoundingClientRect();
          const cw = rect?.width || 1100;
          const ch = rect?.height || 780;
          flyCameraTo(
            (cw / 2 - vp.x) / (vp.zoom || 0.8),
            (ch / 2 - vp.y) / (vp.zoom || 0.8),
            1.05,
            380
          );
        },
        onSelectNode: (nodeId) =>
          onSelectElement({ kind: "node", id: nodeId }),
        onSelectMethod: (nodeId, methodId) =>
          onSelectElement({ kind: "method", nodeId, methodId }),
        onOpenImprovement,
        onOpenCode: onOpenNodeCode
      }
    );
  }, [
    view,
    lodTier,
    filteredSnapshot,
    onlyChanged,
    searchQuery,
    showAllLinks,
    selected,
    selectedFocusId,
    highlightHotspots,
    onSelectElement,
    getViewport,
    flyCameraTo,
    onOpenImprovement,
    onOpenNodeCode
  ]);

  const activeNodes =
    view === "overview"
      ? (scenarioOverview?.nodes ?? [])
      : view === "flow"
        ? (scenarioSpine?.nodes ?? [])
        : (componentsBuilt?.nodes ?? []);

  const activeEdges =
    view === "overview"
      ? (scenarioOverview?.edges ?? [])
      : view === "flow"
        ? (scenarioSpine?.edges ?? [])
        : (componentsBuilt?.edges ?? []);

  const hiddenLinksCount = componentsBuilt?.hiddenLinksCount ?? 0;

  const panToStep = useCallback(
    (stepId: string) => {
      const b = stepBoundsRef.current.get(stepId);
      if (!b) {
        return;
      }
      const curZoom = Math.max(0.76, Math.min(getZoom() || 0.88, 1.32));
      flyCameraTo(b.x + b.width / 2, b.y + b.height / 2, curZoom, 420);
    },
    [flyCameraTo, getZoom]
  );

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
    return allChangedWalkthroughSteps.findIndex(
      (item) =>
        item.scenarioId === activeScenario?.id &&
        item.stepId === effectiveStepId
    );
  }, [allChangedWalkthroughSteps, activeScenario?.id, effectiveStepId]);

  const stepWalkthroughBy = useCallback(
    (delta: number) => {
      if (allChangedWalkthroughSteps.length === 0) return;
      const nextIdx =
        !hasExpandedFlow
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
      if (
        activeScenario?.id !== target.scenarioId ||
        !expandedFlowIds.has(target.scenarioId)
      ) {
        onSelectScenario(target.scenarioId);
      }
      onPlayheadStepChange(target.stepId);
      window.setTimeout(() => panToStep(target.stepId), 80);
    },
    [
      allChangedWalkthroughSteps,
      hasExpandedFlow,
      expandedFlowIds,
      currentWalkthroughIndex,
      activeScenario?.id,
      lockProgrammaticZoom,
      onSelectScenario,
      onPlayheadStepChange,
      panToStep
    ]
  );

  // Respond to external Hero "Review N Changed Steps" click from Sidebar
  const lastWalkthroughSeqRef = useRef<number>(walkthroughTriggerSeq);
  useEffect(() => {
    if (walkthroughTriggerSeq === lastWalkthroughSeqRef.current) return;
    lastWalkthroughSeqRef.current = walkthroughTriggerSeq;
    stepWalkthroughBy(1);
  }, [walkthroughTriggerSeq, stepWalkthroughBy]);

  // Respond to Sidebar "Not part of any flow -> view" focus action
  const lastUnreachedSeqRef = useRef<number>(unreachedFocusSeq);
  useEffect(() => {
    if (unreachedFocusSeq === lastUnreachedSeqRef.current) return;
    lastUnreachedSeqRef.current = unreachedFocusSeq;
    const ub = unreachedBoundsRef.current;
    if (!ub) return;
    flyCameraTo(ub.x + ub.width / 2, ub.y + ub.height / 2, 0.85, 460);
  }, [unreachedFocusSeq, flyCameraTo]);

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

  // Wire ArrowLeft / ArrowRight playhead stepping when a flow is expanded
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!hasExpandedFlow) return;
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        Boolean(target?.isContentEditable);
      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) return;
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
  }, [hasExpandedFlow, stepPlayheadBy]);

  // Fit / Fly viewport smoothly ONLY on explicit navigation (never on hover, overlay toggle, or CodeSheet!)
  useEffect(() => {
    lockProgrammaticZoom(720);
    const timer = window.setTimeout(() => {
      if (
        view === "overview" &&
        activeScenario &&
        expandedFlowIds.has(activeScenario.id)
      ) {
        const reg = regionBoundsRef.current.get(activeScenario.id);
        if (reg && shellRef.current) {
          const rect = shellRef.current.getBoundingClientRect();
          const usableHeight = Math.max(320, rect.height - 136);
          const usableWidth = Math.max(360, rect.width - 72);
          const fitScale = Math.min(
            usableWidth / Math.max(1, reg.width),
            usableHeight / Math.max(1, reg.height)
          );
          const zoom = Math.max(0.5, Math.min(0.86, fitScale));
          const verticalBiasWorld = 24 / zoom;
          flyCameraTo(
            reg.x + reg.width / 2,
            reg.y + reg.height / 2 + verticalBiasWorld,
            zoom,
            460
          );
          return;
        }
      }

      cancelCameraAnimRef.current?.();
      lockProgrammaticZoom(580);
      void fitView({
        padding: 0.12,
        maxZoom: view === "components" ? 0.85 : 0.92,
        duration: 420
      });
    }, 35);
    return () => window.clearTimeout(timer);
  }, [
    view,
    activeScenario,
    expandedFlowIds,
    navigationSeq,
    snapshot.target.rawInput,
    selectedSubsystemId,
    fitView,
    flyCameraTo,
    lockProgrammaticZoom
  ]);

  const jumpToZoomTier = useCallback(
    (tier: LodTier) => {
      setLodTier(tier);
      lodRef.current = tier;
      const targetScale =
        tier === "birdseye" ? 0.54 : tier === "standard" ? 0.92 : 1.32;
      if (tier === "deep" && hasExpandedFlow && effectiveStepId) {
        const b = stepBoundsRef.current.get(effectiveStepId);
        if (b) {
          flyCameraTo(
            b.x + b.width / 2,
            b.y + Math.min(b.height / 2, 260),
            1.24,
            360
          );
          return;
        }
      }
      const vp = getViewport();
      const rect = shellRef.current?.getBoundingClientRect();
      const cw = rect?.width || 1100;
      const ch = rect?.height || 780;
      const curZoom = Math.max(0.22, vp.zoom || 0.8);
      flyCameraTo(
        (cw / 2 - vp.x) / curZoom,
        (ch / 2 - vp.y) / curZoom,
        targetScale,
        350
      );
    },
    [effectiveStepId, flyCameraTo, getViewport, hasExpandedFlow]
  );

  const zoomHintLabel =
    lodTier === "birdseye"
      ? "Compact view · Scroll in for details"
      : lodTier === "deep"
        ? "Deep detail · Inline rules & code"
        : "Scroll in anywhere for rules & code";

  return (
    <SemanticZoomContext.Provider value={lodTier}>
      <div
        ref={shellRef}
        className="fl-unified-canvas-shell"
        onWheel={() => {
          cancelCameraAnimRef.current?.();
          manualZoomUntilRef.current = Date.now() + 420;
        }}
        onMouseDown={() => {
          cancelCameraAnimRef.current?.();
        }}
        onTouchMove={() => {
          cancelCameraAnimRef.current?.();
          manualZoomUntilRef.current = Date.now() + 420;
        }}
      >
        {/* Clean Contextual Top Bar */}
        <header
          className="fl-canvas-breadcrumb-bar"
          aria-label="Flow Navigation and Walkthrough"
        >
          <nav className="fl-breadcrumb-trail" aria-label="Breadcrumb">
            {view === "overview" && !hasExpandedFlow ? (
              <span className="fl-crumb-btn is-current">
                <Compass size={13} />
                <span>All Flows Overview</span>
              </span>
            ) : (
              <button
                type="button"
                className="fl-crumb-back-btn"
                onClick={() => {
                  lockProgrammaticZoom(650);
                  onChangeView("overview");
                }}
              >
                <ArrowLeft size={13} />
                <span>All Flows</span>
              </button>
            )}

            {hasExpandedFlow && activeScenario && (
              <>
                <span className="fl-crumb-sep" aria-hidden="true">
                  ›
                </span>
                <span className="fl-crumb-btn is-current">
                  <span>{sanitizePlainTextLabel(activeScenario.title)}</span>
                </span>
              </>
            )}

            {view === "components" && (
              <>
                <span className="fl-crumb-sep" aria-hidden="true">
                  ›
                </span>
                <span className="fl-crumb-btn is-current">
                  <span>All System Components</span>
                </span>
              </>
            )}
          </nav>

          <div className="fl-breadcrumb-right">
            {allChangedWalkthroughSteps.length > 0 &&
              (!hasExpandedFlow ? (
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
              ))}

            {hasExpandedFlow && playheadSteps.length > 0 && (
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

            {hasExpandedFlow && activeScenario && activeStepObj && (
              <button
                type="button"
                className="fl-top-code-btn"
                onClick={() =>
                  onOpenStepCode(activeScenario.id, activeStepObj.id)
                }
              >
                <Code2 size={13} />
                <span>View Code &amp; Diff</span>
              </button>
            )}

            {view === "components" && (hiddenLinksCount > 0 || showAllLinks) && (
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
          </div>
        </header>

        <div className="fl-canvas-stage-viewport">
          {activeNodes.length === 0 ? (
            <div className="fl-empty-canvas-card">
              <Sparkles size={24} />
              <h3>
                {onlyChanged && !searchQuery
                  ? "Clean Baseline — Zero Active Changes"
                  : "No Elements Match Filter"}
              </h3>
              <p>
                {onlyChanged && !searchQuery
                  ? "Switch to All in the sidebar or load a Pull Request / Branch comparison."
                  : "Clear the active search or service filter in the left panel."}
              </p>
              <button
                type="button"
                className="fl-btn fl-btn-secondary"
                onClick={onResetFilters}
              >
                <RotateCcw size={13} />
                <span>Show All</span>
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
                maxZoom: view === "components" ? 0.85 : 0.96
              }}
              minZoom={0.14}
              maxZoom={2.4}
              proOptions={PRO_OPTIONS}
              onPaneClick={() => onSelectElement(null)}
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
                  isMainFlow: false,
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
                size={1.25}
                color="var(--fl-canvas-dot)"
              />
              <Controls
                showInteractive={false}
                position="bottom-right"
                className="fl-rf-controls"
              />
            </ReactFlow>
          )}

          {/* Subtle Google-Maps Zoom Lens Hint (Zero confusing mode buttons!) */}
          <div
            className="fl-semantic-zoom-lens-pill"
            role="group"
            aria-label="Semantic Zoom Controls"
          >
            <Search size={11} className="fl-zoom-lens-icon" />
            <span ref={zoomReadoutRef} className="fl-zoom-pct-readout">
              85%
            </span>
            <span className="fl-zoom-tier-sep">·</span>
            <span className="fl-zoom-hint-text">{zoomHintLabel}</span>
            <button
              type="button"
              className="fl-zoom-step-nudge"
              onClick={() =>
                jumpToZoomTier(lodTier === "deep" ? "standard" : "birdseye")
              }
              title="Zoom out to compact overview"
              aria-label="Zoom out detail"
            >
              −
            </button>
            <button
              type="button"
              className="fl-zoom-step-nudge"
              onClick={() =>
                jumpToZoomTier(lodTier === "birdseye" ? "standard" : "deep")
              }
              title="Zoom in to inline rules and code preview"
              aria-label="Zoom in detail"
            >
              +
            </button>
          </div>
        </div>
      </div>
    </SemanticZoomContext.Provider>
  );
}

export function UnifiedFlowCanvas(props: UnifiedFlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <UnifiedFlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

