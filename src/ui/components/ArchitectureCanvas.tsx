import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge
} from "@xyflow/react";
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowLeftRight,
  RotateCcw,
  Search,
  Sparkles,
  X
} from "lucide-react";
import { LAYER_LABELS } from "../i18n";
import { buildArchitectureGraph } from "../layout";
import type {
  ArchitectureLayer,
  FlowLensSnapshot,
  GraphDirection,
  SelectedElement,
  ViewMode
} from "../types";
import { ArchComponentNode } from "./nodes/ArchComponentNode";

const NODE_TYPES = {
  archComponent: ArchComponentNode
};

const ALL_LAYERS: ArchitectureLayer[] = [
  "presentation",
  "api",
  "application",
  "domain",
  "infrastructure",
  "shared",
  "external"
];

interface ArchitectureCanvasProps {
  snapshot: FlowLensSnapshot;
  viewMode: Exclude<ViewMode, "main-flow">;
  focusedStageId: string | null;
  selected: SelectedElement | null;
  highlightHotspots: boolean;
  onClearStageFocus: () => void;
  onBackToMainFlow: () => void;
  onSelectElement: (el: SelectedElement | null) => void;
  onOpenImprovement: (improvementId: string) => void;
}

function ArchitectureCanvasInner({
  snapshot,
  viewMode,
  focusedStageId,
  selected,
  highlightHotspots,
  onClearStageFocus,
  onBackToMainFlow,
  onSelectElement,
  onOpenImprovement
}: ArchitectureCanvasProps) {
  const [activeLayers, setActiveLayers] = useState<ArchitectureLayer[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyHotspots, setOnlyHotspots] = useState(false);
  const [showUtilityLinks, setShowUtilityLinks] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [direction, setDirection] = useState<GraphDirection>("LR");
  const searchRef = useRef<HTMLInputElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const { fitView } = useReactFlow();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (!isInput && e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const presentLayers = useMemo(() => {
    const set = new Set(snapshot.nodes.map((n) => n.layer));
    return ALL_LAYERS.filter((layer) => set.has(layer));
  }, [snapshot.nodes]);

  const selectedNodeId =
    selected?.kind === "node"
      ? selected.id
      : selected?.kind === "method"
        ? selected.nodeId
        : null;
  const selectedEdgeId =
    selected?.kind === "edge" && !selected.isMainFlow ? selected.id : null;

  const { nodes, edges, filtered } = useMemo(
    () =>
      buildArchitectureGraph(
        snapshot,
        {
          viewMode,
          focusedStageId,
          activeLayers,
          searchQuery,
          onlyImprovements: onlyHotspots,
          hideUtilityNoise: snapshot.nodes.length > 12 && !showUtilityLinks
        },
        {
          direction,
          selectedNodeId,
          selectedEdgeId,
          focusNodeId: hoveredNodeId ?? selectedNodeId,
          highlightHotspots: highlightHotspots || onlyHotspots,
          onSelectNode: (nodeId) =>
            onSelectElement({ kind: "node", id: nodeId }),
          onSelectMethod: (nodeId, methodId) =>
            onSelectElement({ kind: "method", nodeId, methodId }),
          onOpenImprovement
        }
      ),
    [
      snapshot,
      viewMode,
      focusedStageId,
      activeLayers,
      searchQuery,
      onlyHotspots,
      showUtilityLinks,
      hoveredNodeId,
      direction,
      selectedNodeId,
      selectedEdgeId,
      highlightHotspots,
      onSelectElement,
      onOpenImprovement
    ]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.22, duration: 260 });
    }, 45);
    return () => window.clearTimeout(timer);
  }, [
    viewMode,
    focusedStageId,
    direction,
    activeLayers.length,
    onlyHotspots,
    snapshot.target.rawInput,
    fitView
  ]);

  const focusedStage = useMemo(
    () =>
      focusedStageId
        ? snapshot.mainFlow.stages.find((s) => s.id === focusedStageId) ?? null
        : null,
    [focusedStageId, snapshot.mainFlow.stages]
  );

  const toggleLayer = (layer: ArchitectureLayer) => {
    setActiveLayers((prev) =>
      prev.includes(layer) ? prev.filter((l) => l !== layer) : [...prev, layer]
    );
  };

  const hasActiveFilters =
    Boolean(focusedStageId) ||
    activeLayers.length > 0 ||
    searchQuery.trim().length > 0 ||
    onlyHotspots;

  const resetAllFilters = () => {
    setActiveLayers([]);
    setSearchQuery("");
    setOnlyHotspots(false);
    onClearStageFocus();
  };

  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      return;
    }
    let timer: number | null = null;
    const observer = new ResizeObserver(() => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        void fitView({ padding: 0.22, duration: 220 });
      }, 65);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [fitView]);

  return (
    <div className="fl-canvas-shell" ref={shellRef}>
      <div className="fl-arch-toolbar">
        {focusedStage && (
          <div className="fl-stage-focus-pill">
            <button
              type="button"
              className="fl-stage-back-link"
              onClick={onBackToMainFlow}
              title="Back to Main Flow"
            >
              <ArrowLeft size={12} />
              <span>Main Flow</span>
            </button>
            <span className="fl-divider-dot">·</span>
            <span className="fl-stage-focus-name">
              Stage {String(focusedStage.order).padStart(2, "0")}:{" "}
              {focusedStage.title}
            </span>
            <button
              type="button"
              className="fl-pill-clear-btn"
              onClick={onClearStageFocus}
              title="Show all stages"
            >
              <X size={12} />
            </button>
          </div>
        )}

        <div className="fl-search-box">
          <Search size={13} className="fl-search-icon" />
          <input
            ref={searchRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter components, methods, files... (/)"
            className="fl-search-input"
          />
          {searchQuery && (
            <button
              type="button"
              className="fl-pill-clear-btn"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="fl-layer-filter-group">
          <button
            type="button"
            className={`fl-filter-chip ${
              activeLayers.length === 0 ? "is-active" : ""
            }`}
            onClick={() => setActiveLayers([])}
          >
            All ({filtered.nodes.length})
          </button>
          {presentLayers.map((layer) => {
            const info = LAYER_LABELS[layer];
            const isActive = activeLayers.includes(layer);
            return (
              <button
                key={layer}
                type="button"
                className={`fl-filter-chip ${isActive ? "is-active" : ""}`}
                onClick={() => toggleLayer(layer)}
              >
                <span
                  className="fl-layer-dot"
                  style={{ backgroundColor: info.accent }}
                />
                {info.short}
              </button>
            );
          })}
        </div>

        <div className="fl-toolbar-right-tools">
          {snapshot.nodes.length > 12 && (
            <button
              type="button"
              className={`fl-filter-chip ${showUtilityLinks ? "is-active" : ""}`}
              onClick={() => setShowUtilityLinks((v) => !v)}
              title="Show or hide shared utility modules"
            >
              <span>Utility links</span>
            </button>
          )}
          <button
            type="button"
            className={`fl-filter-chip is-violet-toggle ${
              onlyHotspots ? "is-active" : ""
            }`}
            onClick={() => setOnlyHotspots((v) => !v)}
            title="Show only components with improvement recommendations"
          >
            <Sparkles size={12} />
            <span>Hotspots</span>
          </button>

          <button
            type="button"
            className="fl-filter-chip"
            onClick={() =>
              setDirection((prev) => (prev === "LR" ? "TB" : "LR"))
            }
            title="Toggle Left-to-Right / Top-to-Bottom graph layout"
          >
            {direction === "LR" ? (
              <ArrowLeftRight size={12} />
            ) : (
              <ArrowDownUp size={12} />
            )}
            <span>{direction === "LR" ? "Horizontal" : "Vertical"}</span>
          </button>
        </div>
      </div>

      {nodes.length === 0 ? (
        <div className="fl-empty-canvas-card">
          <Sparkles size={24} />
          <h3>
            {viewMode === "blast-radius" && !hasActiveFilters
              ? "Clean Working Tree — Zero Diff Blast Radius"
              : "No Components Match Active Filters"}
          </h3>
          <p>
            {viewMode === "blast-radius" && !hasActiveFilters
              ? "Switch to a Pull Request, branch comparison, or Architecture view to inspect components."
              : "Clear one or more layer, stage, or search filters to view the architecture graph."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              className="fl-btn fl-btn-secondary"
              onClick={resetAllFilters}
            >
              <RotateCcw size={13} />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      ) : (
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          fitView
          fitViewOptions={{ padding: 0.22, maxZoom: 1.05 }}
          minZoom={0.18}
          maxZoom={1.85}
          proOptions={{ hideAttribution: true }}
          onPaneClick={() => onSelectElement(null)}
          onNodeMouseEnter={(_evt, node) => setHoveredNodeId(node.id)}
          onNodeMouseLeave={() => setHoveredNodeId(null)}
          onEdgeClick={(_evt, edge: Edge) =>
            onSelectElement({ kind: "edge", id: edge.id, isMainFlow: false })
          }
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={22}
            size={1.25}
            color="var(--fl-canvas-dot)"
          />
          <Controls showInteractive={false} className="fl-rf-controls" />
        </ReactFlow>
      )}

      <div className="fl-floating-legend">
        {viewMode === "blast-radius" && (
          <span className="fl-legend-mode-pill">
            Diff Focus · Changed + 1-Hop Impact
          </span>
        )}
        <span className="fl-legend-item">
          <span className="fl-legend-swatch is-added" /> +Added
        </span>
        <span className="fl-legend-item">
          <span className="fl-legend-swatch is-modified" /> ~Modified
        </span>
        <span className="fl-legend-item">
          <span className="fl-legend-swatch is-removed" /> −Removed
        </span>
        <span className="fl-legend-item">
          <span className="fl-legend-swatch is-violet" /> Improvement
        </span>
      </div>
    </div>
  );
}

export function ArchitectureCanvas(props: ArchitectureCanvasProps) {
  return (
    <ReactFlowProvider>
      <ArchitectureCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
