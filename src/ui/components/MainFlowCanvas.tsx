import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  useReactFlow,
  ReactFlowProvider,
  type Edge
} from "@xyflow/react";
import { ChevronDown, ChevronUp, Sparkles, Workflow } from "lucide-react";
import { BilingualText } from "./BilingualText";
import { buildMainFlowGraph } from "../layout";
import type { FlowLensSnapshot, SelectedElement } from "../types";
import { StageFlowNode } from "./nodes/StageFlowNode";

const NODE_TYPES = {
  stageFlow: StageFlowNode
};

interface MainFlowCanvasProps {
  snapshot: FlowLensSnapshot;
  selected: SelectedElement | null;
  highlightHotspots: boolean;
  onSelectElement: (el: SelectedElement | null) => void;
  onDrillDownStage: (stageId: string) => void;
  onOpenImprovement: (improvementId: string) => void;
}

function MainFlowInner({
  snapshot,
  selected,
  highlightHotspots,
  onSelectElement,
  onDrillDownStage,
  onOpenImprovement
}: MainFlowCanvasProps) {
  const [narrativeCollapsed, setNarrativeCollapsed] = useState(false);
  const [showAllLinks, setShowAllLinks] = useState(false);
  const [hoveredStageId, setHoveredStageId] = useState<string | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const { fitView } = useReactFlow();

  const selectedStageId = selected?.kind === "stage" ? selected.id : null;

  const { nodes, edges, hiddenLinksCount } = useMemo(
    () =>
      buildMainFlowGraph(snapshot, {
        selectedStageId,
        focusStageId: hoveredStageId ?? selectedStageId,
        highlightHotspots,
        showAllLinks,
        onSelectStage: (stageId) =>
          onSelectElement({ kind: "stage", id: stageId }),
        onDrillDownStage,
        onOpenImprovement
      }),
    [
      snapshot,
      selectedStageId,
      hoveredStageId,
      highlightHotspots,
      showAllLinks,
      onSelectElement,
      onDrillDownStage,
      onOpenImprovement
    ]
  );

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void fitView({ padding: 0.16, duration: 280 });
    }, 40);
    return () => window.clearTimeout(handle);
  }, [nodes.length, showAllLinks, snapshot.target.rawInput, fitView]);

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

  const stagesCount = snapshot.mainFlow?.stages?.length ?? 0;

  return (
    <div className="fl-canvas-shell" ref={shellRef}>
      {snapshot.mainFlow?.narrative && (
        <div
          className={`fl-narrative-banner ${
            narrativeCollapsed ? "is-collapsed" : ""
          }`}
        >
          <div className="fl-narrative-header">
            <div className="fl-narrative-title-group">
              <span className="fl-narrative-icon">
                <Workflow size={14} />
              </span>
              <span className="fl-narrative-eyebrow">End-to-End System Flow</span>
              <span
                className={`fl-source-tag ${
                  snapshot.mainFlow.source === "ai_enriched"
                    ? "is-ai"
                    : "is-static"
                }`}
              >
                {snapshot.mainFlow.source === "ai_enriched" && (
                  <Sparkles size={10} />
                )}
                {snapshot.mainFlow.source === "ai_enriched"
                  ? "AI Synthesized"
                  : "Structural"}
              </span>
              <span className="fl-narrative-stats">
                {stagesCount} stages · {snapshot.stats.totalNodes} components
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {(hiddenLinksCount > 0 || showAllLinks) && (
                <button
                  type="button"
                  className={`fl-filter-chip ${showAllLinks ? "is-active" : ""}`}
                  onClick={() => setShowAllLinks((v) => !v)}
                  title="Toggle secondary cross-stage links"
                >
                  <span>
                    {showAllLinks
                      ? "Primary flow"
                      : `All links (+${hiddenLinksCount})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                className="fl-icon-ghost-btn"
                onClick={() => setNarrativeCollapsed((prev) => !prev)}
                aria-label={
                  narrativeCollapsed ? "Expand narrative" : "Collapse narrative"
                }
              >
                {narrativeCollapsed ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronUp size={14} />
                )}
              </button>
            </div>
          </div>

          {!narrativeCollapsed && (
            <p className="fl-narrative-text">
              <BilingualText text={snapshot.mainFlow.narrative} />
            </p>
          )}
        </div>
      )}

      {stagesCount === 0 ? (
        <div className="fl-empty-canvas-card">
          <Workflow size={26} />
          <h3>No Main Flow Stages Synthesized Yet</h3>
          <p>
            Switch to the Architecture view or refresh the repository snapshot to
            inspect individual components.
          </p>
        </div>
      ) : (
        <div className="fl-mainflow-viewport">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.16, maxZoom: 1.05 }}
            minZoom={0.25}
            maxZoom={1.8}
            proOptions={{ hideAttribution: true }}
            onPaneClick={() => onSelectElement(null)}
            onNodeMouseEnter={(_evt, node) => setHoveredStageId(node.id)}
            onNodeMouseLeave={() => setHoveredStageId(null)}
            onEdgeClick={(_evt, edge: Edge) =>
              onSelectElement({ kind: "edge", id: edge.id, isMainFlow: true })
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
        </div>
      )}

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
          <span className="fl-legend-swatch is-violet" /> Improvement Hotspot
        </span>
      </div>
    </div>
  );
}

export function MainFlowCanvas(props: MainFlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <MainFlowInner {...props} />
    </ReactFlowProvider>
  );
}
