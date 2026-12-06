import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Sparkles, ZoomIn } from "lucide-react";
import { LAYER_LABELS } from "../../i18n";
import type { StageContainerNodeData } from "../../layout";

function StageContainerNodeInner({ data }: NodeProps) {
  const typed = data as unknown as StageContainerNodeData;
  const { stage, width, height, subFlowCount, zoomLevel } = typed;
  const layerInfo = LAYER_LABELS[stage.layer] ?? LAYER_LABELS.application;
  const stepNumber = String(stage.order).padStart(2, "0");
  const hasImp = (stage.improvementIds?.length ?? 0) > 0;

  return (
    <div
      className={`fl-stage-container-frame is-level-${zoomLevel} ${
        hasImp ? "has-improvement" : ""
      }`}
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      <Handle
        id="target-left"
        type="target"
        position={Position.Left}
        className="fl-flow-handle is-aux"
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

      <div className="fl-stage-container-header">
        <div className="fl-stage-container-title-row">
          <span className="fl-stage-container-step">{stepNumber}</span>
          <span
            className="fl-stage-container-dot"
            style={{ backgroundColor: layerInfo.accent }}
          />
          <span className="fl-stage-container-title">{stage.title}</span>
          <span className="fl-stage-container-role">· {stage.subtitle}</span>
        </div>

        <div className="fl-stage-container-actions">
          {hasImp && (
            <span className="fl-stage-container-imp">
              <Sparkles size={12} />
              <span>{stage.improvementIds.length}</span>
            </span>
          )}
          <button
            type="button"
            className="fl-stage-container-focus-btn"
            onClick={(e) => {
              e.stopPropagation();
              typed.onSelectStage(stage.id);
            }}
          >
            <ZoomIn size={12} />
            <span>
              {zoomLevel === "subflow"
                ? `${subFlowCount} sub-flow${subFlowCount === 1 ? "" : "s"}`
                : `${stage.nodeIds.length} component${
                    stage.nodeIds.length === 1 ? "" : "s"
                  }`}
            </span>
          </button>
        </div>
      </div>

      <Handle
        id="source-right"
        type="source"
        position={Position.Right}
        className="fl-flow-handle is-aux"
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

export const StageContainerNode = memo(StageContainerNodeInner);
