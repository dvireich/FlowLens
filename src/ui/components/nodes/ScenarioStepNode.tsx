import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Boxes,
  Code2,
  GitFork,
  Microscope,
  Package,
  ShieldCheck,
  Sparkles,
  Zap
} from "lucide-react";
import {
  DECISION_KIND_META,
  SCENARIO_STEP_COMPACT_WIDTH,
  SCENARIO_STEP_EXPANDED_WIDTH,
  sanitizePlainTextLabel,
  type ScenarioStepNodeData
} from "../../layout";
import type { DiffStatus } from "../../types";
import { ExternalServiceBadge } from "../ExternalServiceIcon";

function getStepDiffBadge(status: DiffStatus): string | null {
  if (status === "added") return "+ NEW";
  if (status === "modified") return "~ CHANGED";
  if (status === "removed") return "- REMOVED";
  return null;
}

function getFieldDiffPrefix(status: DiffStatus): string {
  if (status === "added") return "+";
  if (status === "modified") return "~";
  if (status === "removed") return "−";
  return "·";
}

function ScenarioStepNodeInner({ data }: NodeProps) {
  const {
    step,
    expanded,
    collaborators,
    isPlayheadActive,
    isSelected,
    highlightHotspots,
    onSelectStep,
    onInspectRules,
    onOpenCode,
    onSelectCollaborator,
    onOpenImprovement
  } = data as ScenarioStepNodeData;

  const width = expanded
    ? SCENARIO_STEP_EXPANDED_WIDTH
    : SCENARIO_STEP_COMPACT_WIDTH;
  const diffLabel = getStepDiffBadge(step.diffStatus);
  const hasImprovements = step.improvementIds.length > 0;
  const cleanTitle = sanitizePlainTextLabel(step.title);

  return (
    <div
      className={[
        "fl-step-card",
        expanded ? "is-expanded" : "is-compact",
        `diff-${step.diffStatus}`,
        hasImprovements ? "has-improvement" : "",
        hasImprovements && highlightHotspots ? "is-hotspot-pulsing" : "",
        isPlayheadActive ? "is-playhead-active" : "",
        isSelected ? "is-selected" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ width: `${width}px` }}
      onClick={() => onSelectStep(step.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectStep(step.id);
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
        id="source-right"
        type="source"
        position={Position.Right}
        className="fl-flow-handle"
      />
      <Handle
        id="target-right"
        type="target"
        position={Position.Right}
        className="fl-flow-handle is-aux"
      />
      <Handle
        id="source-left"
        type="source"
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
        id="source-bottom"
        type="source"
        position={Position.Bottom}
        className="fl-flow-handle is-aux"
      />

      {hasImprovements && <div className="fl-violet-accent-bar" />}

      <div className="fl-step-header">
        <div className="fl-step-header-left">
          <span className="fl-step-num-badge">
            {String(step.order).padStart(2, "0")}
          </span>
          <span className="fl-step-role-pill">{step.role}</span>
        </div>

        <div className="fl-step-header-badges">
          {isPlayheadActive && (
            <span className="fl-playhead-tag">ACTIVE</span>
          )}
          {diffLabel && (
            <span className={`fl-diff-badge is-${step.diffStatus}`}>
              {diffLabel}
            </span>
          )}
          {hasImprovements && (
            <button
              type="button"
              className="fl-violet-pill"
              onClick={(e) => {
                e.stopPropagation();
                onOpenImprovement(step.improvementIds[0]);
              }}
              title="Inspect proactive architectural improvement"
            >
              <Sparkles size={11} />
              <span>{step.improvementIds.length}</span>
            </button>
          )}
        </div>
      </div>

      <h4 className="fl-step-title" dir="auto">
        {cleanTitle}
      </h4>

      <p className="fl-step-story" dir="auto">
        {step.story}
      </p>

      {step.diffStatus !== "unchanged" && Boolean(step.behavioralChange) && (
        <div
          className={`fl-step-diff-callout is-${step.diffStatus}`}
          dir="auto"
        >
          {step.behavioralChange}
        </div>
      )}

      {step.externalDependencies.length > 0 && (
        <div className="fl-step-ext-row">
          {step.externalDependencies.map((dep) => (
            <ExternalServiceBadge
              key={`${dep.kind}-${dep.label}`}
              kind={dep.kind}
              label={dep.label}
            />
          ))}
        </div>
      )}

      {!expanded ? (
        <div className="fl-step-compact-footer">
          <div className="fl-tufte-markers">
            <span className="fl-tufte-pill is-rules">
              <Zap size={11} />
              <span>
                {step.decisions.length}{" "}
                {step.decisions.length === 1 ? "decision" : "decisions"}
              </span>
            </span>
            <span className="fl-tufte-dot">·</span>
            <span className="fl-tufte-pill">
              <Package size={11} />
              <span>
                {step.contracts.length}{" "}
                {step.contracts.length === 1 ? "contract" : "contracts"}
              </span>
            </span>
          </div>

          <div className="fl-step-action-row">
            <button
              type="button"
              className="fl-step-btn is-rules"
              onClick={(e) => {
                e.stopPropagation();
                onInspectRules(step.id);
              }}
            >
              <ShieldCheck size={12} />
              <span>Inspect Rules &amp; Contracts</span>
            </button>

            <button
              type="button"
              className="fl-step-btn is-code"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCode(step.id);
              }}
            >
              <Code2 size={12} />
              <span>Exact Code</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="fl-step-expanded-sections">
          {/* 1. Collaborating Modules + DI Contract -> Concrete */}
          {collaborators.length > 0 && (
            <div className="fl-step-exp-block">
              <div className="fl-step-exp-heading">
                <Boxes size={11} />
                <span>Collaborating Modules ({collaborators.length})</span>
              </div>
              <div className="fl-step-collab-list">
                {collaborators.map((collab) => (
                  <button
                    key={collab.nodeId}
                    type="button"
                    className={`fl-step-collab-chip diff-${collab.diffStatus}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCollaborator(collab.nodeId);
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

          {/* 2. Control-Flow Decisions & Guards */}
          <div className="fl-step-exp-block">
            <div className="fl-step-exp-heading">
              <Zap size={11} />
              <span>
                Decisions &amp; Guards ({step.decisions.length})
              </span>
            </div>
            {step.decisions.length === 0 ? (
              <p className="fl-step-empty-note">
                Straight-line execution — no conditional guards extracted.
              </p>
            ) : (
              <div className="fl-step-decision-list">
                {step.decisions.map((dec) => {
                  const meta =
                    DECISION_KIND_META[dec.kind] ?? DECISION_KIND_META.guard;
                  const decDiff = getStepDiffBadge(dec.diffStatus);
                  return (
                    <button
                      key={dec.id}
                      type="button"
                      className={`fl-step-decision-row diff-${dec.diffStatus}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenCode(step.id, dec.line);
                      }}
                      title={`Jump to exact source line L${dec.line}`}
                    >
                      <div className="fl-step-decision-top">
                        <span className={`fl-decision-kind-pill is-${dec.kind}`}>
                          <span>{meta.icon}</span>
                          <span>{meta.badge}</span>
                        </span>
                        {decDiff && (
                          <span className={`fl-diff-badge is-${dec.diffStatus}`}>
                            {decDiff}
                          </span>
                        )}
                        <span className="fl-decision-line-pill">
                          L{dec.line}
                        </span>
                      </div>
                      <span className="fl-step-decision-text" dir="auto">
                        {dec.plainLanguage}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Data Contracts / Shapes */}
          {step.contracts.length > 0 && (
            <div className="fl-step-exp-block">
              <div className="fl-step-exp-heading">
                <Package size={11} />
                <span>Data Contracts ({step.contracts.length})</span>
              </div>
              <div className="fl-step-contracts-list">
                {step.contracts.map((contract) => {
                  const ctDiff = getStepDiffBadge(contract.diffStatus);
                  return (
                    <div
                      key={contract.id}
                      className={`fl-step-contract-card diff-${contract.diffStatus}`}
                    >
                      <div className="fl-step-contract-header">
                        <span className="fl-step-contract-name">
                          {contract.displayName || contract.name}
                        </span>
                        {ctDiff && (
                          <span
                            className={`fl-diff-badge is-${contract.diffStatus}`}
                          >
                            {ctDiff}
                          </span>
                        )}
                      </div>
                      <div className="fl-step-contract-fields" dir="ltr">
                        {contract.fields.map((field) => (
                          <div
                            key={field.name}
                            className={`fl-contract-field-row diff-${field.diffStatus}`}
                          >
                            <span
                              className={`fl-contract-field-mark is-${field.diffStatus}`}
                            >
                              {getFieldDiffPrefix(field.diffStatus)}
                            </span>
                            <code className="fl-contract-field-name">
                              {field.name}
                            </code>
                            <span className="fl-contract-field-type">
                              {field.typeName}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Open Exact Code & Diff */}
          <button
            type="button"
            className="fl-step-open-microscope-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCode(step.id);
            }}
          >
            <Microscope size={14} />
            <span>Open Exact Code &amp; Diff</span>
          </button>
        </div>
      )}
    </div>
  );
}

export const ScenarioStepNode = memo(ScenarioStepNodeInner);
