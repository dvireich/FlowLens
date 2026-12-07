import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import {
  ArrowRight,
  Boxes,
  Clock,
  Code2,
  Compass,
  Cpu,
  ExternalLink,
  GitFork,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  MousePointerClick,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow
} from "lucide-react";
import { parseTrueDiffLines } from "./PrecisionMicroscopeView";
import { ConceptText } from "./ConceptText";
import { ExternalServiceBadge } from "./ExternalServiceIcon";
import { SyntaxTokenSpanList } from "./HighlightedCode";
import type {
  LayerVisibilityState,
  StrataDepthLevel
} from "./StrataNavigator";
import {
  sanitizePlainTextLabel,
  TRIGGER_KIND_LABELS
} from "../layout";
import {
  createSpringCameraController,
  type CameraState,
  type SpringCameraController
} from "../springCamera";
import {
  tokenizeCodeLines,
  tokenizeUnifiedDiffRows
} from "../syntaxHighlight";
import type {
  ExternalServiceKind,
  FlowCoverageSummary,
  FlowLensSnapshot,
  FlowScenario,
  LayerNodeAnnotationItem,
  MapLayer,
  SelectedElement,
  TriggerKind
} from "../types";
import {
  computeWorldMapLayout,
  type PositionedFlowRegion,
  type PositionedStepItem,
  type RectBox,
  type WorldLayoutInput,
  type WorldMapLayoutResult
} from "../worldLayoutEngine";

function TriggerIcon({ kind }: { kind: TriggerKind }) {
  switch (kind) {
    case "http_route":
      return <Globe size={12} />;
    case "cli_command":
      return <Terminal size={12} />;
    case "mcp_tool":
      return <Cpu size={12} />;
    case "event_consumer":
      return <Radio size={12} />;
    case "scheduled_job":
      return <Clock size={12} />;
    case "ui_action":
      return <MousePointerClick size={12} />;
    default:
      return <Workflow size={12} />;
  }
}

export interface WorldMapCanvasProps {
  snapshot: FlowLensSnapshot;
  scenarios: FlowScenario[];
  coverage: FlowCoverageSummary;
  layers: MapLayer[];
  layerState: LayerVisibilityState;
  expandedFlowIds: ReadonlySet<string>;
  expandedDesignStepIds: ReadonlySet<string>;
  activeFlowId: string | null;
  activeStepId: string | null;
  selected: SelectedElement | null;
  searchQuery: string;
  activeTriggerFilter: TriggerKind | "all";
  navigationSeq: number;
  currentDepth: StrataDepthLevel;
  onDepthChange: (depth: StrataDepthLevel) => void;
  onDiveIntoFlow: (flowId: string) => void;
  onCollapseFlow: (flowId: string) => void;
  onToggleStepDesign: (flowId: string, stepId: string) => void;
  onSelectElement: (el: SelectedElement | null) => void;
  onOpenStepCode: (flowId: string, stepId: string, line?: number | null) => void;
  onOpenNodeCode: (nodeId: string) => void;
  onPrefetchFlowDetail?: (flowId: string) => void;
}

export function WorldMapCanvas({
  snapshot,
  scenarios,
  coverage,
  layers,
  layerState,
  expandedFlowIds,
  expandedDesignStepIds,
  activeFlowId,
  activeStepId,
  selected,
  searchQuery,
  activeTriggerFilter,
  navigationSeq,
  onDepthChange,
  onDiveIntoFlow,
  onCollapseFlow,
  onToggleStepDesign,
  onSelectElement,
  onOpenStepCode,
  onOpenNodeCode,
  onPrefetchFlowDetail
}: WorldMapCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);
  const cameraRef = useRef<SpringCameraController | null>(null);

  const [hoveredFlowId, setHoveredFlowId] = useState<string | null>(null);
  const [narrativeExpanded, setNarrativeExpanded] = useState(false);
  const [settledViewport, setSettledViewport] = useState<{
    cam: CameraState;
    width: number;
    height: number;
  }>({
    cam: { x: 80, y: 80, zoom: 0.85 },
    width: typeof window !== "undefined" ? window.innerWidth : 1440,
    height: typeof window !== "undefined" ? window.innerHeight : 900
  });

  const expandedList = useMemo(
    () => Array.from(expandedFlowIds).sort(),
    [expandedFlowIds]
  );
  const expandedDesignList = useMemo(
    () => Array.from(expandedDesignStepIds).sort(),
    [expandedDesignStepIds]
  );

  const [measuredStepHeights, setMeasuredStepHeights] = useState<
    Record<string, number>
  >({});

  const isNarrow =
    typeof window !== "undefined" && window.innerWidth < 960;

  const layoutInput = useMemo<WorldLayoutInput>(
    () => ({
      scenarios,
      nodes: snapshot.nodes,
      edges: snapshot.edges,
      coverageItemCount: coverage.unreachedModules.length,
      expandedFlowIds: expandedList,
      expandedDesignStepIds: expandedDesignList,
      measuredStepHeights,
      isNarrowViewport: isNarrow
    }),
    [
      scenarios,
      snapshot.nodes,
      snapshot.edges,
      coverage.unreachedModules.length,
      expandedList,
      expandedDesignList,
      measuredStepHeights,
      isNarrow
    ]
  );

  // Measure real rendered step heights inside expanded containers so step cards NEVER overflow or overlap!
  useEffect(() => {
    if (expandedFlowIds.size === 0) return;
    const plane = planeRef.current;
    if (!plane || typeof ResizeObserver === "undefined") return;

    const syncHeights = () => {
      const stepEls = plane.querySelectorAll<HTMLElement>("[data-step-card-id]");
      if (stepEls.length === 0) return;
      setMeasuredStepHeights((prev) => {
        let changed = false;
        const next = { ...prev };
        stepEls.forEach((el) => {
          const sid = el.getAttribute("data-step-card-id");
          const h = Math.ceil(el.offsetHeight);
          if (sid && h > 40 && Math.abs((prev[sid] ?? 0) - h) > 2) {
            next[sid] = h;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    };

    syncHeights();
    const ro = new ResizeObserver(() => syncHeights());
    plane
      .querySelectorAll<HTMLElement>("[data-step-card-id]")
      .forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [expandedFlowIds, expandedDesignStepIds, layerState]);

  // Compute initial layout synchronously for <= 36 flows (< 0.8ms); offload > 36 flows to Web Worker!
  const [workerLayout, setWorkerLayout] = useState<WorldMapLayoutResult | null>(
    null
  );
  const workerRef = useRef<Worker | null>(null);
  const reqSeqRef = useRef(0);

  const syncLayout = useMemo(() => {
    if (scenarios.length > 36) {
      return null;
    }
    return computeWorldMapLayout(layoutInput);
  }, [scenarios.length, layoutInput]);

  useEffect(() => {
    if (scenarios.length <= 36) {
      setWorkerLayout(null);
      return;
    }
    if (!workerRef.current && typeof Worker !== "undefined") {
      try {
        workerRef.current = new Worker(
          new URL("../layoutWorker.ts", import.meta.url),
          { type: "module" }
        );
        workerRef.current.onmessage = (evt: MessageEvent<{ seq: number; result: WorldMapLayoutResult }>) => {
          if (evt.data.seq === reqSeqRef.current) {
            setWorkerLayout(evt.data.result);
          }
        };
      } catch {
        setWorkerLayout(computeWorldMapLayout(layoutInput));
        return;
      }
    }
    if (workerRef.current) {
      reqSeqRef.current += 1;
      workerRef.current.postMessage({
        seq: reqSeqRef.current,
        input: layoutInput
      });
    } else {
      setWorkerLayout(computeWorldMapLayout(layoutInput));
    }
  }, [scenarios.length, layoutInput]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  // Fast coarse grid placeholder while Worker computes 200+ flows on first frame (< 0.2ms)
  const layout = useMemo<WorldMapLayoutResult>(() => {
    if (syncLayout) return syncLayout;
    if (workerLayout) return workerLayout;
    const cols = Math.max(2, Math.ceil(Math.sqrt(scenarios.length)));
    const regions: PositionedFlowRegion[] = scenarios.map((sc, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const bounds: RectBox = {
        x: 80 + c * 420,
        y: 96 + r * 204,
        width: 352,
        height: 154
      };
      return {
        scenario: sc,
        tier: "standard",
        expanded: false,
        bounds,
        collisionBounds: bounds,
        stackDepthCount: Math.min(3, sc.subFlowIds?.length ?? 0),
        containedSubFlows: [],
        steps: []
      };
    });
    return {
      regions,
      edges: [],
      coverageBounds: { x: 80, y: 96 + Math.ceil(scenarios.length / cols) * 204 + 60, width: 520, height: 120 },
      worldBounds: {
        x: 40,
        y: 40,
        width: cols * 420 + 80,
        height: Math.ceil(scenarios.length / cols) * 204 + 120
      }
    };
  }, [syncLayout, workerLayout, scenarios]);

  const scenariosCountRef = useRef(scenarios.length);
  scenariosCountRef.current = scenarios.length;
  const lastCulledCamRef = useRef<CameraState>({ x: 80, y: 80, zoom: 0.85 });

  // Direct zero-React-render GPU frame applier!
  const applyGpuFrame = useCallback((state: CameraState) => {
    const plane = planeRef.current;
    if (plane) {
      plane.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) scale(${state.zoom.toFixed(4)})`;
    }
    const grid = gridRef.current;
    if (grid) {
      const gx = (state.x * 0.35) % 28;
      const gy = (state.y * 0.35) % 28;
      grid.style.backgroundPosition = `${gx.toFixed(1)}px ${gy.toFixed(1)}px`;
    }
    const vp = viewportRef.current;
    if (vp) {
      const l2Alpha = Math.max(0, Math.min(1, (state.zoom - 1.12) / 0.18));
      const l3Alpha = Math.max(0, Math.min(1, (state.zoom - 1.42) / 0.18));
      vp.style.setProperty("--fl-l2-alpha", l2Alpha.toFixed(3));
      vp.style.setProperty("--fl-l3-alpha", l3Alpha.toFixed(3));

      if (scenariosCountRef.current > 36) {
        const w = vp.clientWidth || 1440;
        const h = vp.clientHeight || 900;
        const prev = lastCulledCamRef.current;
        if (
          Math.abs(state.x - prev.x) > w * 0.28 ||
          Math.abs(state.y - prev.y) > h * 0.28 ||
          Math.abs(state.zoom - prev.zoom) / Math.max(0.2, prev.zoom) > 0.28
        ) {
          lastCulledCamRef.current = { ...state };
          setSettledViewport({ cam: { ...state }, width: w, height: h });
        }
      }
    }
    if (zoomReadoutRef.current) {
      zoomReadoutRef.current.textContent = `${Math.round(state.zoom * 100)}%`;
    }
  }, []);

  // Initialize critically damped spring camera once
  useEffect(() => {
    const cam = createSpringCameraController({
      initial: { x: 80, y: 80, zoom: 0.85 },
      onApplyFrame: applyGpuFrame,
      onSettle: (settled) => {
        if (scenariosCountRef.current <= 36) return;
        const vp = viewportRef.current;
        const w = vp?.clientWidth || 1440;
        const h = vp?.clientHeight || 900;
        const prev = lastCulledCamRef.current;
        if (
          Math.abs(settled.x - prev.x) > 48 ||
          Math.abs(settled.y - prev.y) > 48 ||
          Math.abs(settled.zoom - prev.zoom) > 0.04
        ) {
          lastCulledCamRef.current = { ...settled };
          setSettledViewport({ cam: { ...settled }, width: w, height: h });
        }
      }
    });
    cameraRef.current = cam;
    return () => {
      cam.dispose();
      cameraRef.current = null;
    };
  }, [applyGpuFrame]);

  // Initial fit & explicit navigation spring flights
  const didInitialFitRef = useRef(false);
  const lastNavSeqRef = useRef(navigationSeq);
  const hasRealLayout = Boolean(syncLayout || workerLayout);

  useEffect(() => {
    const cam = cameraRef.current;
    const el = viewportRef.current;
    if (!cam || !el || layout.regions.length === 0 || !hasRealLayout) return;

    const rect = el.getBoundingClientRect();
    const cw = rect.width || 1440;
    const ch = rect.height || 900;

    if (!didInitialFitRef.current) {
      didInitialFitRef.current = true;
      lastNavSeqRef.current = navigationSeq;
      cam.fitWorldBounds(layout.worldBounds, cw, ch, {
        padding: 0.14,
        maxZoom: 0.94,
        minZoom: 0.28,
        immediate: true
      });
      return;
    }

    if (navigationSeq === lastNavSeqRef.current) {
      return;
    }
    lastNavSeqRef.current = navigationSeq;

    if (activeFlowId && expandedFlowIds.has(activeFlowId)) {
      const reg = layout.regions.find((r) => r.scenario.id === activeFlowId);
      if (reg) {
        if (activeStepId) {
          const st = reg.steps.find((s) => s.step.id === activeStepId);
          if (st && st.designExpanded) {
            cam.flyToWorldCenter(
              st.bounds.x + st.bounds.width / 2,
              st.bounds.y + Math.min(st.bounds.height / 2, 240),
              1.18,
              cw,
              ch
            );
            return;
          }
        }
        cam.fitWorldBounds(reg.bounds, cw, ch, {
          padding: 0.13,
          maxZoom: 0.88,
          minZoom: 0.48
        });
        return;
      }
    }

    cam.fitWorldBounds(layout.worldBounds, cw, ch, {
      padding: 0.14,
      maxZoom: 0.94,
      minZoom: 0.28
    });
  }, [
    layout,
    hasRealLayout,
    navigationSeq,
    activeFlowId,
    activeStepId,
    expandedFlowIds
  ]);

  // Re-fit when target repo/PR switches
  const prevTargetRef = useRef(snapshot.target.rawInput);
  useEffect(() => {
    if (prevTargetRef.current === snapshot.target.rawInput) return;
    prevTargetRef.current = snapshot.target.rawInput;
    const cam = cameraRef.current;
    const el = viewportRef.current;
    if (!cam || !el) return;
    const rect = el.getBoundingClientRect();
    cam.fitWorldBounds(
      layout.worldBounds,
      rect.width || 1440,
      rect.height || 900,
      { padding: 0.14, maxZoom: 0.94, minZoom: 0.28 }
    );
  }, [snapshot.target.rawInput, layout.worldBounds]);

  // Figma / Google-Maps Wheel & Trackpad Controller:
  // - Plain wheel / 2-finger trackpad scroll -> smooth 2D PAN (never gets stuck when zoomed in!)
  // - Ctrl/Cmd + wheel (and trackpad pinch!) -> smooth focal-point ZOOM around cursor!
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const scrollable = targetEl?.closest?.("[data-scrollable='true']") as
        | HTMLElement
        | null;
      if (
        scrollable &&
        !e.ctrlKey &&
        !e.metaKey &&
        scrollable.scrollHeight > scrollable.clientHeight
      ) {
        return;
      }

      e.preventDefault();
      const cam = cameraRef.current;
      if (!cam) return;

      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const delta =
          e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
        const factor = Math.exp(-delta * 0.0026);
        cam.zoomAtScreenPoint(factor, sx, sy);
        return;
      }

      const mult = e.deltaMode === 1 ? 22 : 1;
      const dx = (e.shiftKey ? e.deltaY : e.deltaX) * mult;
      const dy = (e.shiftKey ? 0 : e.deltaY) * mult;
      cam.panBy(-dx, -dy);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Click-and-drag background panning
  const dragStateRef = useRef<{
    active: boolean;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({ active: false, lastX: 0, lastY: 0, moved: false });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        "button, a, input, textarea, [data-flow-region-id], [data-step-card-id], [data-unreached-group]"
      )
    ) {
      return;
    }
    dragStateRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    if (Math.hypot(dx, dy) > 3) {
      st.moved = true;
    }
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    cameraRef.current?.panBy(dx, dy);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const wasClick = !st.moved;
    st.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (wasClick) {
      onSelectElement(null);
    }
  };

  // Resolve active Thematic Layers generically!
  const effectiveLayers = useMemo(
    () =>
      layers.filter((l) => {
        if (layerState.peekingBase && l.kind === "change") {
          return false;
        }
        return layerState.visibleById[l.id] ?? l.defaultVisible;
      }),
    [layers, layerState]
  );

  const changeLayer = useMemo(
    () => effectiveLayers.find((l) => l.kind === "change") ?? null,
    [effectiveLayers]
  );
  const changeOpacity = changeLayer
    ? layerState.opacityById[changeLayer.id] ?? changeLayer.defaultOpacity
    : 0;

  const journeysLayerOn = useMemo(
    () => effectiveLayers.some((l) => l.kind === "journeys"),
    [effectiveLayers]
  );
  const coverageLayer = useMemo(
    () => effectiveLayers.find((l) => l.kind === "coverage") ?? null,
    [effectiveLayers]
  );

  // Collect active layer annotations per targetId generically across ALL enabled MapLayers!
  const annotationsByTarget = useMemo(() => {
    const out = new Map<
      string,
      Array<{
        layer: MapLayer;
        opacity: number;
        item: LayerNodeAnnotationItem;
      }>
    >();
    for (const layer of effectiveLayers) {
      const op = layerState.opacityById[layer.id] ?? layer.defaultOpacity;
      for (const [targetId, items] of Object.entries(
        layer.nodeAnnotations ?? {}
      )) {
        const list = out.get(targetId) ?? [];
        for (const item of items) {
          list.push({ layer, opacity: op, item });
        }
        out.set(targetId, list);
      }
    }
    return out;
  }, [effectiveLayers, layerState.opacityById]);

  // Viewport culling for large repositories (> 36 flows) with 1.6x prefetch margin
  const visibleRegions = useMemo(() => {
    if (layout.regions.length <= 36) {
      return layout.regions;
    }
    if (activeFlowId && expandedFlowIds.has(activeFlowId)) {
      const targetReg = layout.regions.find(
        (r) => r.scenario.id === activeFlowId
      );
      if (targetReg) {
        const tb = targetReg.collisionBounds;
        const minWX = tb.x - 1400;
        const maxWX = tb.x + tb.width + 1400;
        const minWY = tb.y - 1100;
        const maxWY = tb.y + tb.height + 1100;
        return layout.regions.filter((reg) => {
          if (expandedFlowIds.has(reg.scenario.id)) return true;
          const b = reg.collisionBounds;
          return (
            b.x + b.width >= minWX &&
            b.x <= maxWX &&
            b.y + b.height >= minWY &&
            b.y <= maxWY
          );
        });
      }
    }
    const { cam, width, height } = settledViewport;
    const z = Math.max(0.2, cam.zoom);
    const marginW = (width / z) * 0.65;
    const marginH = (height / z) * 0.65;
    const minWX = -cam.x / z - marginW;
    const maxWX = (width - cam.x) / z + marginW;
    const minWY = -cam.y / z - marginH;
    const maxWY = (height - cam.y) / z + marginH;

    return layout.regions.filter((reg) => {
      if (expandedFlowIds.has(reg.scenario.id)) return true;
      const b = reg.collisionBounds;
      return (
        b.x + b.width >= minWX &&
        b.x <= maxWX &&
        b.y + b.height >= minWY &&
        b.y <= maxWY
      );
    });
  }, [layout.regions, settledViewport, expandedFlowIds, activeFlowId]);

  const queryLower = searchQuery.trim().toLowerCase();
  const matchesFilter = useCallback(
    (sc: FlowScenario): boolean => {
      if (
        activeTriggerFilter !== "all" &&
        sc.triggerKind !== activeTriggerFilter
      ) {
        return false;
      }
      if (queryLower) {
        const hay = `${sc.title} ${sc.story} ${sc.triggerLabel} ${sc.steps
          .map((s) => `${s.title} ${s.filePath}`)
          .join(" ")}`.toLowerCase();
        if (!hay.includes(queryLower)) return false;
      }
      return true;
    },
    [activeTriggerFilter, queryLower]
  );

  // Determine which SVG edges are visible:
  // - Step edges inside expanded containers are always visible.
  // - Journey edges show when the `journeys` layer is ON OR when connected to the hovered / selected / expanded flow!
  const focusFlowId =
    hoveredFlowId ??
    (selected?.kind === "scenario" ? selected.id : null) ??
    (expandedFlowIds.size > 0 ? activeFlowId : null);

  const visibleEdges = useMemo(
    () =>
      layout.edges.filter((e) => {
        if (e.kind === "step") return true;
        if (journeysLayerOn) return true;
        if (
          focusFlowId &&
          (e.sourceId === focusFlowId || e.targetId === focusFlowId)
        ) {
          return true;
        }
        return false;
      }),
    [layout.edges, journeysLayerOn, focusFlowId]
  );

  const zoomStepNudge = (factor: number) => {
    const cam = cameraRef.current;
    const el = viewportRef.current;
    if (!cam || !el) return;
    const r = el.getBoundingClientRect();
    cam.zoomAtScreenPoint(factor, r.width / 2, r.height / 2);
    const nextZ = cam.getState().zoom * factor;
    if (nextZ >= 1.2 && expandedFlowIds.size > 0) {
      onDepthChange(2);
    } else if (expandedFlowIds.size > 0) {
      onDepthChange(1);
    } else {
      onDepthChange(0);
    }
  };

  const renderStepCard = (
    item: PositionedStepItem,
    stepIdx: number,
    flow: FlowScenario
  ) => {
    const { step, bounds, designExpanded, collaborators, continuesInto } = item;
    const stepAnns = annotationsByTarget.get(step.id) ?? [];
    const chgAnn = stepAnns.find((a) => a.layer.kind === "change");
    const planAnn = stepAnns.find((a) => a.layer.kind === "planned");
    const impAnns = stepAnns.filter((a) => a.layer.kind === "improvements");
    const extAnn = stepAnns.find((a) => a.layer.kind === "external-services");

    // If step was newly added in PR and Change layer is OFF / Peeking Base, ghost it out!
    const hiddenOnBaseOnly =
      step.diffStatus === "added" && !changeLayer;
    const isSelectedStep =
      selected?.kind === "step" && selected.stepId === step.id;

    // Build compact L3 inline syntax preview when Design is expanded & code exists
    let inlinePreview: Array<{
      kind: string;
      lineNo: string | number;
      sign: string;
      tokens: ReturnType<typeof tokenizeCodeLines>[number];
    }> | null = null;
    if (designExpanded) {
      if (step.diffHunk?.trim() && changeLayer) {
        const rows = parseTrueDiffLines(step.diffHunk, step.startLine)
          .filter((r) => r.kind === "add" || r.kind === "del" || r.kind === "context")
          .slice(0, 8);
        if (rows.length > 0) {
          const tok = tokenizeUnifiedDiffRows(rows, step.filePath);
          inlinePreview = rows.map((r, i) => ({
            kind: r.kind,
            lineNo: r.newLine ?? r.oldLine ?? "",
            sign: r.kind === "add" ? "+" : r.kind === "del" ? "-" : " ",
            tokens: tok[i] ?? []
          }));
        }
      } else if (step.codeSnippet?.trim()) {
        const lines = step.codeSnippet.split(/\r?\n/).slice(0, 8);
        const tok = tokenizeCodeLines(lines, step.filePath);
        const baseLn = Math.max(1, step.startLine || 1);
        inlinePreview = lines.map((_l, i) => ({
          kind: "context",
          lineNo: baseLn + i,
          sign: " ",
          tokens: tok[i] ?? []
        }));
      }
    }

    return (
      <div
        key={step.id}
        data-testid="map-node"
        data-step-card-id={step.id}
        className={[
          "fl-step-card",
          designExpanded ? "is-expanded is-lod-deep" : "is-compact",
          chgAnn ? `has-change-sheet diff-${chgAnn.item.state}` : "",
          planAnn ? `has-planned-sheet is-${planAnn.item.state}` : "",
          hiddenOnBaseOnly ? "is-hidden-on-base" : "",
          isSelectedStep ? "is-selected" : ""
        ]
          .filter(Boolean)
          .join(" ")}
        style={{
          position: "absolute",
          left: `${bounds.x}px`,
          top: `${bounds.y}px`,
          width: `${bounds.width}px`,
          minHeight: `${bounds.height}px`,
          animationDelay: `${Math.min(stepIdx * 24, 140)}ms`
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectElement({
            kind: "step",
            scenarioId: flow.id,
            stepId: step.id
          });
        }}
      >
        <div className="fl-step-header">
          <div className="fl-step-header-left">
            <span className="fl-step-num-badge">
              {String(step.order).padStart(2, "0")}
            </span>
            <span className="fl-step-role-pill">{step.role}</span>
          </div>

          <div className="fl-step-header-badges">
            {chgAnn && (
              <span
                className={`fl-diff-badge is-${chgAnn.item.state}`}
                style={{ opacity: chgAnn.opacity }}
              >
                {chgAnn.item.badge}
              </span>
            )}
            {planAnn && (
              <span className={`fl-planned-badge is-${planAnn.item.state}`}>
                {planAnn.item.badge}
              </span>
            )}
            {impAnns.length > 0 && (
              <button
                type="button"
                className="fl-violet-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  if (impAnns[0]!.item.linkedId) {
                    onSelectElement({
                      kind: "improvement",
                      id: impAnns[0]!.item.linkedId
                    });
                  }
                }}
              >
                <Sparkles size={11} />
                <span>{impAnns.length}</span>
              </button>
            )}
          </div>
        </div>

        <h4
          className={`fl-step-title ${
            chgAnn?.item.state === "removed" ? "is-struck" : ""
          }`}
          dir="auto"
        >
          {sanitizePlainTextLabel(step.title)}
        </h4>

        <p className="fl-step-story is-clamp-2" dir="auto">
          <ConceptText text={step.story} />
        </p>

        {/* Change Layer Callout Sheet */}
        {chgAnn && (
          <div
            className={`fl-layer-sheet-callout is-change is-${chgAnn.item.state}`}
            style={{ opacity: chgAnn.opacity }}
          >
            <div className="fl-diff-what-line">
              <span className="fl-scenario-diff-label">What changed:</span>{" "}
              <ConceptText text={chgAnn.item.headline} />
            </div>
            {chgAnn.item.rationale && (
              <div className="fl-diff-why-line">
                <span className="fl-scenario-why-label">Why:</span>{" "}
                <ConceptText text={chgAnn.item.rationale} />
              </div>
            )}
          </div>
        )}

        {/* Planned Layer Proposal Sheet */}
        {planAnn && (
          <div className={`fl-layer-sheet-callout is-planned is-${planAnn.item.state}`}>
            <span className="fl-planned-sheet-tag">{planAnn.item.badge}</span>
            <span className="fl-planned-sheet-text">{planAnn.item.headline}</span>
          </div>
        )}

        {/* External Services Layer */}
        {extAnn?.item.tags && (
          <div className="fl-step-ext-row">
            {extAnn.item.tags.map((t) => (
              <ExternalServiceBadge
                key={t.id}
                kind={(t.kind ?? "http-api") as ExternalServiceKind}
                label={t.label}
              />
            ))}
          </div>
        )}

        {/* Journey Continuation Links */}
        {continuesInto.length > 0 && (
          <div className="fl-step-continues-row">
            {continuesInto.map((link) => (
              <button
                key={link.flowId}
                type="button"
                className="fl-continues-chip"
                onClick={(e) => {
                  e.stopPropagation();
                  onDiveIntoFlow(link.flowId);
                }}
              >
                <span>Continues in → {link.title}</span>
              </button>
            ))}
          </div>
        )}

        <div className="fl-step-compact-footer">
          <button
            type="button"
            className={`fl-step-btn is-rules ${designExpanded ? "is-open" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleStepDesign(flow.id, step.id);
            }}
          >
            <ShieldCheck size={12} />
            <span>{designExpanded ? "Hide Design" : "Rules & Design"}</span>
          </button>

          <button
            type="button"
            className="fl-step-btn is-code"
            onClick={(e) => {
              e.stopPropagation();
              onOpenStepCode(flow.id, step.id);
            }}
          >
            <Code2 size={12} />
            <span>Code</span>
          </button>
        </div>

        {/* L2 Design Details + L3 Inline Syntax Preview */}
        {designExpanded && (
          <div className="fl-step-expanded-sections" data-scrollable="true">
            {collaborators.length > 0 && (
              <div className="fl-step-exp-block">
                <div className="fl-step-exp-heading">
                  <Boxes size={11} />
                  <span>Collaborators ({collaborators.length})</span>
                </div>
                <div className="fl-step-collab-list">
                  {collaborators.slice(0, 5).map((collab) => (
                    <button
                      key={collab.nodeId}
                      type="button"
                      className="fl-step-collab-chip"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectElement({ kind: "node", id: collab.nodeId });
                      }}
                    >
                      <span className="fl-step-collab-title">{collab.title}</span>
                      {collab.diBadge && (
                        <span className="fl-step-di-badge">
                          <GitFork size={10} />
                          <span>{collab.diBadge}</span>
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step.decisions.length > 0 && (
              <div className="fl-step-exp-block">
                <div className="fl-step-exp-heading">
                  <ShieldCheck size={11} />
                  <span>Rules &amp; Guards ({step.decisions.length})</span>
                </div>
                <div className="fl-step-decisions-list">
                  {step.decisions.slice(0, 4).map((dec) => (
                    <div key={dec.id} className="fl-step-decision-item">
                      <span>{dec.plainLanguage}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {inlinePreview && inlinePreview.length > 0 && (
              <div className="fl-step-exp-block">
                <div className="fl-step-inline-code-preview">
                  <div className="fl-inline-code-rows">
                    {inlinePreview.map((row, idx) => (
                      <div
                        key={idx}
                        className={`fl-inline-code-line is-${row.kind}`}
                      >
                        <span className="fl-inline-code-ln">{row.lineNo}</span>
                        <span className="fl-inline-code-sign">{row.sign}</span>
                        <span className="fl-inline-code-text">
                          <SyntaxTokenSpanList tokens={row.tokens} />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={viewportRef}
      className={[
        "fl-world-viewport",
        changeLayer ? "has-change-tracing-sheet" : "",
        expandedFlowIds.size > 0 ? "is-dived-focus" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="world-map"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {/* Parallax Dot-Grid Base Layer */}
      <div ref={gridRef} className="fl-world-dot-grid" aria-hidden="true" />

      {/* Tracing-Paper Sheet Tint when PR / Branch Change Layer is Active */}
      {changeLayer && (
        <div
          className="fl-tracing-paper-tint"
          data-testid="change-tracing-sheet"
          style={{ opacity: changeOpacity }}
          aria-hidden="true"
        />
      )}

      {/* Subtle Radial Vignette Focusing Active Dived Region */}
      {expandedFlowIds.size > 0 && (
        <div className="fl-dive-vignette" aria-hidden="true" />
      )}

      {/* Single GPU-Transformed World Coordinate Plane */}
      <div ref={planeRef} className="fl-world-plane">
        {/* Calm 1-Line System Title Card Anchored Above the Map */}
        {snapshot.mainFlow?.narrative && (
          <div
            className="fl-world-system-banner"
            style={{
              left: "80px",
              top: "26px"
            }}
            onClick={(e) => {
              e.stopPropagation();
              setNarrativeExpanded((v) => !v);
            }}
          >
            <Compass size={13} className="is-violet-icon" />
            <p
              className={`fl-world-system-narrative ${
                narrativeExpanded ? "is-open" : ""
              }`}
            >
              <ConceptText text={snapshot.mainFlow.narrative} />
            </p>
            <span className="fl-world-coverage-chip" data-testid="flow-coverage-summary">
              {coverage.coveredCount}/{coverage.totalNonTrivialModules} modules covered
            </span>
          </div>
        )}

        {/* Obstacle-Avoiding Orthogonal SVG Edges Layer */}
        <svg className="fl-world-edges-svg" aria-hidden="true">
          <defs>
            <marker
              id="flArrowSky"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#38bdf8" />
            </marker>
            <marker
              id="flArrowIndigo"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#818cf8" />
            </marker>
            <marker
              id="flArrowAmber"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#f59e0b" />
            </marker>
          </defs>

          {visibleEdges.map((edge) => {
            const isChangedEdge =
              Boolean(changeLayer) && edge.diffStatus !== "unchanged";
            const stroke = isChangedEdge
              ? "#f59e0b"
              : edge.kind === "journey"
                ? "#38bdf8"
                : "#818cf8";
            const marker = isChangedEdge
              ? "url(#flArrowAmber)"
              : edge.kind === "journey"
                ? "url(#flArrowSky)"
                : "url(#flArrowIndigo)";

            return (
              <g key={edge.id} data-edge-id={edge.id} data-edge-kind={edge.kind}>
                <path
                  d={edge.svgPath}
                  data-testid="map-edge"
                  data-edge-source={edge.sourceId}
                  data-edge-target={edge.targetId}
                  className={`fl-routed-edge-path is-${edge.kind}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={edge.kind === "journey" ? 2 : 1.9}
                  strokeDasharray={edge.kind === "journey" ? "6 4" : undefined}
                  markerEnd={marker}
                />
                {edge.label && edge.labelPos && (
                  <g
                    transform={`translate(${edge.labelPos.x}, ${edge.labelPos.y})`}
                  >
                    <rect
                      x={-34}
                      y={-10}
                      width={68}
                      height={19}
                      rx={6}
                      fill="rgba(15, 23, 42, 0.92)"
                      stroke="rgba(56, 189, 248, 0.4)"
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill="#bae6fd"
                      fontSize="10"
                      fontWeight="650"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* L0 Flow Container Regions + Dived L1/L2 Shells */}
        {visibleRegions.map((reg) => {
          const {
            scenario,
            tier,
            expanded,
            bounds,
            stackDepthCount,
            containedSubFlows,
            steps
          } = reg;
          const cleanTitle = sanitizePlainTextLabel(scenario.title);
          const isMatched = matchesFilter(scenario);
          const isSiblingReceded = expandedFlowIds.size > 0 && !expanded;
          const isSelectedFlow =
            selected?.kind === "scenario" && selected.id === scenario.id;

          const anns = annotationsByTarget.get(scenario.id) ?? [];
          const chgAnn = anns.find((a) => a.layer.kind === "change");
          const planAnns = anns.filter((a) => a.layer.kind === "planned");
          const impAnns = anns.filter((a) => a.layer.kind === "improvements");
          const extAnn = anns.find((a) => a.layer.kind === "external-services");
          const customAnns = anns.filter(
            (a) =>
              ![
                "change",
                "planned",
                "improvements",
                "external-services"
              ].includes(a.layer.kind)
          );

          const hiddenAddedFlow =
            scenario.diffStatus === "added" && !changeLayer;

          if (expanded) {
            return (
              <div key={scenario.id}>
                <div
                  className={[
                    "fl-flow-region-expanded",
                    chgAnn ? `has-change-sheet diff-${chgAnn.item.state}` : "",
                    planAnns.length > 0 ? "has-planned-sheet" : "",
                    !isMatched ? "is-dimmed-overlay" : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-testid="map-node"
                  data-flow-region-id={scenario.id}
                  data-expanded-container-id={scenario.id}
                  style={{
                    position: "absolute",
                    left: `${bounds.x}px`,
                    top: `${bounds.y}px`,
                    width: `${bounds.width}px`,
                    height: `${bounds.height}px`
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectElement({ kind: "scenario", id: scenario.id });
                  }}
                >
                  <div
                    className="fl-flow-region-banner"
                    data-testid="inside-container-banner"
                  >
                    <div className="fl-flow-region-banner-copy">
                      <div className="fl-flow-region-banner-left">
                        <span className="fl-inside-eyebrow">You are inside</span>
                        <span
                          className={`fl-trigger-pill is-${scenario.triggerKind}`}
                        >
                          <TriggerIcon kind={scenario.triggerKind} />
                          <span>{TRIGGER_KIND_LABELS[scenario.triggerKind]}</span>
                        </span>
                        <h3 className="fl-flow-region-title" dir="auto">
                          {cleanTitle}
                        </h3>
                        {chgAnn && (
                          <span
                            className={`fl-diff-badge is-${chgAnn.item.state}`}
                            style={{ opacity: chgAnn.opacity }}
                          >
                            {chgAnn.item.badge}
                          </span>
                        )}
                      </div>
                      {scenario.story && (
                        <p className="fl-flow-region-purpose" dir="auto">
                          <ConceptText text={scenario.story} />
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      className="fl-region-collapse-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCollapseFlow(scenario.id);
                      }}
                    >
                      <Minimize2 size={12} />
                      <span>Collapse</span>
                    </button>
                  </div>

                  {containedSubFlows.length > 0 && (
                    <div
                      className="fl-expanded-subflows-strip is-bottom-deck"
                      data-testid="expanded-subflows-strip"
                    >
                      <div className="fl-expanded-subflows-label">
                        <Layers size={12} />
                        <span>
                          Contained Sub-Flows ({containedSubFlows.length})
                        </span>
                      </div>
                      <div className="fl-expanded-subflows-row">
                        {containedSubFlows.map((sf) => (
                          <button
                            key={sf.flowId}
                            type="button"
                            className="fl-expanded-subflow-card"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDiveIntoFlow(sf.flowId);
                            }}
                          >
                            <span
                              className={`fl-trigger-pill is-${sf.triggerKind}`}
                            >
                              <TriggerIcon kind={sf.triggerKind} />
                            </span>
                            <span className="fl-expanded-subflow-title">
                              {sf.title}
                            </span>
                            <span className="fl-expanded-subflow-meta">
                              {sf.stepCount} steps →
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Inner Staggered Step Cards */}
                {steps.map((stItem, idx) =>
                  renderStepCard(stItem, idx, scenario)
                )}
              </div>
            );
          }

          if (tier === "variant") {
            return (
              <div
                key={scenario.id}
                data-testid="map-node"
                data-flow-region-id={scenario.id}
                data-subflow-count={containedSubFlows.length}
                className={[
                  "fl-scenario-card",
                  "is-variant-compact-pill",
                  chgAnn ? `has-change-sheet diff-${chgAnn.item.state}` : "",
                  planAnns.length > 0 ? "has-planned-sheet" : "",
                  isSiblingReceded ? "is-sibling-softened" : "",
                  !isMatched ? "is-dimmed-overlay" : "",
                  hiddenAddedFlow ? "is-hidden-on-base" : "",
                  isSelectedFlow ? "is-selected" : ""
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  position: "absolute",
                  left: `${bounds.x}px`,
                  top: `${bounds.y}px`,
                  width: `${bounds.width}px`,
                  height: `${bounds.height}px`
                }}
                onMouseEnter={() => {
                  setHoveredFlowId(scenario.id);
                  onPrefetchFlowDetail?.(scenario.id);
                }}
                onMouseLeave={() => setHoveredFlowId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectElement({ kind: "scenario", id: scenario.id });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onDiveIntoFlow(scenario.id);
                }}
              >
                <div className="fl-variant-compact-row">
                  <div className="fl-variant-compact-left">
                    <span className="fl-variant-pill">
                      ↳ {scenario.variantLabel || cleanTitle}
                    </span>
                    <h3 className="fl-scenario-title is-compact-var" dir="auto">
                      {cleanTitle}
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="fl-dive-mini-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDiveIntoFlow(scenario.id);
                    }}
                    title="Dive into sub-flow"
                  >
                    <span>{scenario.steps.length} steps</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={scenario.id}
              data-testid="map-node"
              data-flow-region-id={scenario.id}
              data-subflow-count={containedSubFlows.length}
              className={[
                "fl-scenario-region-slot",
                stackDepthCount > 0 ? "has-subflow-stack" : "",
                isSiblingReceded ? "is-sibling-softened" : "",
                !isMatched ? "is-dimmed-overlay" : "",
                hiddenAddedFlow ? "is-hidden-on-base" : ""
              ]
                .filter(Boolean)
                .join(" ")}
              style={{
                position: "absolute",
                left: `${bounds.x}px`,
                top: `${bounds.y}px`,
                width: `${bounds.width}px`
              }}
              onMouseEnter={() => {
                if (
                  scenarios.length <= 48 ||
                  (scenario.continuesInto?.length ?? 0) > 0 ||
                  (scenario.calledFrom?.length ?? 0) > 0
                ) {
                  setHoveredFlowId(scenario.id);
                }
                onPrefetchFlowDetail?.(scenario.id);
              }}
              onMouseLeave={() => {
                if (hoveredFlowId === scenario.id) {
                  setHoveredFlowId(null);
                }
              }}
            >
              {/* 2.5D Stacked Sub-Flow Backing Sheets (Strictly Behind Opaque Front Card!) */}
              {stackDepthCount > 0 && (
                <div className="fl-stack-sheets-backdrop" aria-hidden="true">
                  {Array.from({ length: stackDepthCount }, (_, idx) => (
                    <span
                      key={idx}
                      className={`fl-stack-sheet is-depth-${idx + 1}`}
                    />
                  ))}
                </div>
              )}

              <div
                className={[
                  "fl-scenario-card",
                  `is-tier-${tier}`,
                  chgAnn ? `has-change-sheet diff-${chgAnn.item.state}` : "",
                  planAnns.length > 0 ? "has-planned-sheet" : "",
                  impAnns.length > 0 ? "has-improvement-sheet" : "",
                  isSelectedFlow ? "is-selected" : ""
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  minHeight: `${bounds.height}px`
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectElement({ kind: "scenario", id: scenario.id });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onDiveIntoFlow(scenario.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onDiveIntoFlow(scenario.id);
                  }
                }}
              >

              {/* Calm L0 Top Row: Trigger + Active Layer Chips + Dive Action */}
              <div className="fl-scenario-top-row">
                <div className="fl-scenario-trigger-cluster">
                  <span className={`fl-trigger-pill is-${scenario.triggerKind}`}>
                    <TriggerIcon kind={scenario.triggerKind} />
                    <span>{TRIGGER_KIND_LABELS[scenario.triggerKind]}</span>
                  </span>
                  {scenario.inferred && (
                    <span className="fl-inferred-pill">INFERRED</span>
                  )}
                  {containedSubFlows.length > 0 && (
                    <span
                      className="fl-subflow-depth-pill"
                      data-testid="subflow-stack-badge"
                      data-subflow-count={containedSubFlows.length}
                    >
                      <Layers size={10} />
                      <span>{containedSubFlows.length}</span>
                    </span>
                  )}
                </div>

                <div className="fl-scenario-badges">
                  {chgAnn && (
                    <span
                      className={`fl-diff-badge is-${chgAnn.item.state}`}
                      style={{ opacity: chgAnn.opacity }}
                    >
                      {chgAnn.item.badge}
                    </span>
                  )}
                  {impAnns.length > 0 && (
                    <button
                      type="button"
                      className="fl-violet-pill"
                      data-testid="map-improvement-marker"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (impAnns[0]!.item.linkedId) {
                          onSelectElement({
                            kind: "improvement",
                            id: impAnns[0]!.item.linkedId
                          });
                        }
                      }}
                    >
                      <Sparkles size={11} />
                      <span>{impAnns.length}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="fl-dive-mini-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDiveIntoFlow(scenario.id);
                    }}
                    title="Dive into flow steps"
                  >
                    <span>Dive</span>
                    <ArrowRight size={11} />
                  </button>
                </div>
              </div>

              {/* Calm Readable Title + 1-Line Purpose */}
              <h3
                className={`fl-scenario-title ${
                  chgAnn?.item.state === "removed" ? "is-struck" : ""
                }`}
                dir="auto"
              >
                {cleanTitle}
              </h3>

              <p className="fl-scenario-story is-l0-purpose" dir="auto">
                {scenarios.length > 48 ? (
                  scenario.story
                ) : (
                  <ConceptText text={scenario.story} />
                )}
              </p>

              {/* Generic Thematic Overlay Sheets (Rendered ONLY when their MapLayer is ON!) */}
              {chgAnn && (
                <div
                  className={`fl-layer-sheet-callout is-change is-${chgAnn.item.state}`}
                  data-testid="change-layer-callout"
                  style={{ opacity: chgAnn.opacity }}
                >
                  <div className="fl-diff-what-line">
                    <span className="fl-scenario-diff-label">What changed:</span>{" "}
                    <ConceptText text={chgAnn.item.headline} />
                  </div>
                  {chgAnn.item.rationale && (
                    <div className="fl-diff-why-line">
                      <span className="fl-scenario-why-label">Why:</span>{" "}
                      <ConceptText text={chgAnn.item.rationale} />
                    </div>
                  )}
                </div>
              )}

              {planAnns.map((pa) => (
                <div
                  key={pa.item.id}
                  className={`fl-layer-sheet-callout is-planned is-${pa.item.state}`}
                  data-testid="planned-layer-sheet"
                >
                  <div className="fl-planned-sheet-top">
                    <span className="fl-planned-sheet-tag">{pa.item.badge}</span>
                    {pa.item.prUrl && (
                      <a
                        href={pa.item.prUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="fl-planned-pr-link"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span>PR #{pa.item.prNumber ?? "Open"}</span>
                        <ExternalLink size={10} />
                      </a>
                    )}
                  </div>
                  <span className="fl-planned-sheet-text">
                    {pa.item.headline}
                  </span>
                </div>
              ))}

              {extAnn?.item.tags && (
                <div className="fl-scenario-ext-row">
                  {extAnn.item.tags.slice(0, 4).map((t) => (
                    <ExternalServiceBadge
                      key={t.id}
                      kind={(t.kind ?? "http-api") as ExternalServiceKind}
                      label={t.label}
                    />
                  ))}
                </div>
              )}

              {customAnns.map((ca) => (
                <div
                  key={ca.item.id}
                  className={`fl-layer-sheet-callout is-custom is-tint-${ca.layer.style.tint}`}
                >
                  {ca.item.badge && (
                    <span className="fl-planned-sheet-tag">
                      {ca.item.badge}
                    </span>
                  )}
                  <span className="fl-planned-sheet-text">
                    {ca.item.headline}
                  </span>
                </div>
              ))}
              </div>
            </div>
          );
        })}

        {/* Coverage / "Possibly dead code" Thematic Region Overlay (0px Base Shift!) */}
        {coverageLayer &&
          coverageLayer.regionOverlays.map((regOverlay) => (
            <div
              key={regOverlay.id}
              data-unreached-group="true"
              className="fl-unreached-region-card is-layer-sheet"
              style={{
                position: "absolute",
                left: `${layout.coverageBounds.x}px`,
                top: `${layout.coverageBounds.y}px`,
                width: `${layout.coverageBounds.width}px`
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="fl-unreached-header">
                <div>
                  <h4 className="fl-unreached-title">{regOverlay.title}</h4>
                  <p className="fl-unreached-sub">{regOverlay.subtitle}</p>
                </div>
              </div>

              {regOverlay.items.length > 0 && (
                <div className="fl-unreached-grid">
                  {regOverlay.items.map((mod) => (
                    <div key={mod.id} className="fl-unreached-item">
                      <button
                        type="button"
                        className="fl-unreached-item-main"
                        onClick={() =>
                          onSelectElement({ kind: "node", id: mod.id })
                        }
                      >
                        <span className="fl-unreached-item-name">
                          {mod.title}
                        </span>
                        <span className="fl-unreached-item-meta">
                          {mod.subtitle}
                          {mod.evidence ? ` · ${mod.evidence}` : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="fl-unreached-code-btn"
                        onClick={() => onOpenNodeCode(mod.id)}
                        aria-label={`Open code for ${mod.title}`}
                      >
                        <Code2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
      </div>

      {/* Minimal Bottom-Right Zoom & Fit Pill */}
      <div
        className="fl-map-zoom-controls"
        role="group"
        aria-label="Map Zoom Controls"
      >
        <button
          type="button"
          className="fl-map-zoom-btn"
          onClick={() => zoomStepNudge(1 / 1.32)}
          aria-label="Zoom out detail"
          title="Zoom out"
        >
          <Minus size={13} />
        </button>
        <span ref={zoomReadoutRef} className="fl-zoom-pct-readout">
          85%
        </span>
        <button
          type="button"
          className="fl-map-zoom-btn"
          onClick={() => zoomStepNudge(1.32)}
          aria-label="Zoom in detail"
          title="Zoom in"
        >
          <Plus size={13} />
        </button>
        <button
          type="button"
          className="fl-map-zoom-btn"
          onClick={() => {
            const cam = cameraRef.current;
            const el = viewportRef.current;
            if (!cam || !el) return;
            const r = el.getBoundingClientRect();
            cam.fitWorldBounds(layout.worldBounds, r.width, r.height, {
              padding: 0.14,
              maxZoom: 0.94,
              minZoom: 0.28
            });
          }}
          aria-label="Fit entire map"
          title="Fit entire map"
        >
          <Maximize2 size={12} />
        </button>
      </div>
    </div>
  );
}
