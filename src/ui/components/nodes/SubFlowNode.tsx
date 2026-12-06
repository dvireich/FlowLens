import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Layers, Sparkles, ZoomIn } from "lucide-react";
import { ExternalServiceBadge } from "../ExternalServiceIcon";
import { LAYER_LABELS } from "../../i18n";
import type { SubFlowNodeData } from "../../layout";

function SubFlowNodeInner({ data }: NodeProps) {
  const typed = data as unknown as SubFlowNodeData;
  const {
    subFlow,
    layer,
    isSelected,
    isDimmed,
    isHighlighted,
    highlightHotspots
  } = typed;
  const layerInfo = LAYER_LABELS[layer] ?? LAYER_LABELS.application;

  const hasAdded = (subFlow.diffCounts?.added ?? 0) > 0;
  const hasModified = (subFlow.diffCounts?.modified ?? 0) > 0;
  const hasRemoved = (subFlow.diffCounts?.removed ?? 0) > 0;
  const impCount = subFlow.improvementIds?.length ?? 0;

  const classes = [
    "fl-subflow-card",
    isSelected ? "is-selected" : "",
    isDimmed ? "is-dimmed" : "",
    isHighlighted ? "is-spotlight" : "",
    impCount > 0 ? "has-improvement" : "",
    impCount > 0 && highlightHotspots ? "is-hotspot-pulsing" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      onClick={() => typed.onSelectSubFlow(subFlow.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          typed.onSelectSubFlow(subFlow.id);
        }
      }}
    >
      <Handle
        id="target-left"
        type="target"
        position={Position.Left}
        className="fl-flow-handle"
      />
      <Handle
        id="target-top"
        type="target"
        position={Position.Top}
        className="fl-flow-handle is-aux"
      />
      <Handle
        id="target-bottom"
        type="target"
        position={Position.Bottom}
        className="fl-flow-handle is-aux"
      />
      <Handle
        id="target-right"
        type="target"
        position={Position.Right}
        className="fl-flow-handle is-aux"
      />

      {impCount > 0 && <div className="fl-violet-accent-bar" />}

      <div className="fl-subflow-top">
        <span
          className="fl-subflow-role"
          style={{ color: layerInfo.accent }}
        >
          <Layers size={13} />
          <span>{subFlow.role}</span>
        </span>

        {impCount > 0 && (
          <button
            type="button"
            className="fl-violet-pill"
            onClick={(e) => {
              e.stopPropagation();
              typed.onOpenImprovement(subFlow.improvementIds[0]);
            }}
          >
            <Sparkles size={11} />
            <span>{impCount}</span>
          </button>
        )}
      </div>

      <h4 className="fl-subflow-title" title={subFlow.title}>
        {subFlow.title}
      </h4>

      <p className="fl-subflow-desc" title={subFlow.description}>
        {subFlow.description}
      </p>

      {(subFlow.externalDependencies?.length ?? 0) > 0 && (
        <div className="fl-subflow-ext-row">
          {subFlow.externalDependencies!.slice(0, 3).map((ext) => (
            <ExternalServiceBadge
              key={ext.kind}
              kind={ext.kind}
              label={ext.label}
            />
          ))}
        </div>
      )}

      <div className="fl-subflow-footer">
        <div className="fl-subflow-signals">
          {hasAdded && (
            <span className="fl-diff-chip is-added">
              +{subFlow.diffCounts.added} Added
            </span>
          )}
          {hasModified && (
            <span className="fl-diff-chip is-modified">
              ~{subFlow.diffCounts.modified} Modified
            </span>
          )}
          {hasRemoved && (
            <span className="fl-diff-chip is-removed">
              −{subFlow.diffCounts.removed} Removed
            </span>
          )}
          {!hasAdded && !hasModified && !hasRemoved && (
            <span className="fl-subflow-count">
              {subFlow.nodeIds.length}{" "}
              {subFlow.nodeIds.length === 1 ? "component" : "components"}
            </span>
          )}
        </div>

        <button
          type="button"
          className="fl-subflow-zoom-btn"
          onClick={(e) => {
            e.stopPropagation();
            typed.onZoomIntoSubFlow(subFlow.id);
          }}
        >
          <ZoomIn size={13} />
          <span>Components ({subFlow.nodeIds.length})</span>
        </button>
      </div>

      <Handle
        id="source-right"
        type="source"
        position={Position.Right}
        className="fl-flow-handle"
      />
      <Handle
        id="source-top"
        type="source"
        position={Position.Top}
        className="fl-flow-handle is-aux"
      />
      <Handle
        id="source-bottom"
        type="source"
        position={Position.Bottom}
        className="fl-flow-handle is-aux"
      />
      <Handle
        id="source-left"
        type="source"
        position={Position.Left}
        className="fl-flow-handle is-aux"
      />
    </div>
  );
}

export const SubFlowNode = memo(SubFlowNodeInner);
