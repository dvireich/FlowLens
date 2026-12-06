import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Pin, Sparkles, ZoomIn } from "lucide-react";
import { ExternalServiceBadge } from "../ExternalServiceIcon";
import { LAYER_LABELS, resolveTextDir } from "../../i18n";
import type { StageFlowNodeData } from "../../layout";

function StageFlowNodeComponent({ data }: NodeProps) {
  const typed = data as unknown as StageFlowNodeData;
  const {
    stage,
    meta,
    isSelected,
    highlightHotspots,
    isDimmed,
    isHighlighted,
    macroWidth,
    macroHeight
  } = typed;
  const layerInfo = LAYER_LABELS[stage.layer] ?? LAYER_LABELS.application;

  const hasAdded = (stage.diffCounts?.added ?? 0) > 0;
  const hasModified = (stage.diffCounts?.modified ?? 0) > 0;
  const hasRemoved = (stage.diffCounts?.removed ?? 0) > 0;
  const isMacro = Boolean(macroWidth && macroWidth > 450);

  const cardClasses = [
    "fl-stage-card",
    isMacro ? "is-macro-scaled" : "",
    isSelected ? "is-selected" : "",
    isDimmed ? "is-dimmed" : "",
    isHighlighted ? "is-spotlight" : "",
    meta.hasImprovements ? "has-improvement" : "",
    meta.hasImprovements && highlightHotspots ? "is-hotspot-pulsing" : ""
  ]
    .filter(Boolean)
    .join(" ");

  const stepNumber = String(stage.order).padStart(2, "0");
  const extDeps = (stage.externalDependencies ?? []).slice(0, 3);

  const inlineStyle = isMacro
    ? {
        width: `${macroWidth}px`,
        minHeight: `${macroHeight ?? 480}px`
      }
    : undefined;

  return (
    <div
      className={cardClasses}
      style={inlineStyle}
      onClick={() => typed.onSelectStage(stage.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          typed.onSelectStage(stage.id);
        }
      }}
    >
      <Handle id="target-left" type="target" position={Position.Left} className="fl-flow-handle" />
      <Handle id="target-top" type="target" position={Position.Top} className="fl-flow-handle is-aux" />
      <Handle id="target-bottom" type="target" position={Position.Bottom} className="fl-flow-handle is-aux" />
      <Handle id="target-right" type="target" position={Position.Right} className="fl-flow-handle is-aux" />

      {meta.hasImprovements && <div className="fl-violet-accent-bar" />}

      <div className="fl-stage-top-row">
        <div className="fl-stage-step-group">
          <span className="fl-step-number">{stepNumber}</span>
          <span
            className="fl-layer-pill"
            style={{
              borderColor: `${layerInfo.accent}40`,
              color: layerInfo.accent
            }}
          >
            <span
              className="fl-layer-dot"
              style={{ backgroundColor: layerInfo.accent }}
            />
            {layerInfo.short}
          </span>
        </div>

        <div className="fl-stage-top-badges">
          {meta.pinnedCount > 0 && (
            <span className="fl-pin-badge" title="Pinned change notes">
              <Pin size={isMacro ? 18 : 10} />
              {meta.pinnedCount}
            </span>
          )}

          {meta.hasImprovements && (
            <button
              type="button"
              className="fl-violet-pill"
              onClick={(e) => {
                e.stopPropagation();
                const firstImp = meta.improvements[0];
                if (firstImp) {
                  typed.onOpenImprovement(firstImp.id);
                }
              }}
              title="Open proactive improvement recommendation"
            >
              <Sparkles size={isMacro ? 20 : 11} />
              <span>
                {meta.improvements.length > 1
                  ? `${meta.improvements.length} Improvements`
                  : "Improvement"}
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="fl-stage-body">
        <h3
          className="fl-stage-title"
          dir={resolveTextDir(stage.title)}
          title={stage.title}
        >
          {stage.title}
        </h3>
        {stage.subtitle && (
          <div
            className="fl-stage-role-tag"
            dir={resolveTextDir(stage.subtitle)}
          >
            {stage.subtitle}
          </div>
        )}
        <p
          className="fl-stage-description"
          dir={resolveTextDir(stage.description || stage.subtitle)}
          title={stage.description || stage.subtitle}
        >
          {stage.description || stage.subtitle}
        </p>
      </div>

      <div className="fl-stage-signals-row">
        {hasAdded && (
          <span className="fl-diff-chip is-added">
            +{stage.diffCounts.added} Added
          </span>
        )}
        {hasModified && (
          <span className="fl-diff-chip is-modified">
            ~{stage.diffCounts.modified} Modified
          </span>
        )}
        {hasRemoved && (
          <span className="fl-diff-chip is-removed">
            −{stage.diffCounts.removed} Removed
          </span>
        )}
        {!hasAdded && !hasModified && !hasRemoved && (
          <span className="fl-diff-chip is-unchanged">Unchanged</span>
        )}

        {extDeps.map((ext) => (
          <ExternalServiceBadge
            key={ext.kind}
            kind={ext.kind}
            label={ext.label}
          />
        ))}
      </div>

      <div className="fl-stage-footer">
        <span className="fl-stage-node-count">
          {stage.nodeIds.length}{" "}
          {stage.nodeIds.length === 1 ? "component" : "components"}
        </span>

        <button
          type="button"
          className="fl-stage-drill-btn"
          onClick={(e) => {
            e.stopPropagation();
            typed.onDrillDownStage(stage.id);
          }}
        >
          <ZoomIn size={isMacro ? 22 : 13} />
          <span>Zoom into stage</span>
        </button>
      </div>

      <Handle id="source-right" type="source" position={Position.Right} className="fl-flow-handle" />
      <Handle id="source-top" type="source" position={Position.Top} className="fl-flow-handle is-aux" />
      <Handle id="source-bottom" type="source" position={Position.Bottom} className="fl-flow-handle is-aux" />
      <Handle id="source-left" type="source" position={Position.Left} className="fl-flow-handle is-aux" />
    </div>
  );
}

export const StageFlowNode = memo(StageFlowNodeComponent);
