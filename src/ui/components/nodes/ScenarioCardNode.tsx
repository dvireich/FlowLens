import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import {
  ArrowRight,
  Cpu,
  Globe,
  MousePointerClick,
  Radio,
  Sparkles,
  Terminal,
  Workflow,
  Zap
} from "lucide-react";
import {
  SCENARIO_CARD_WIDTH,
  sanitizePlainTextLabel,
  TRIGGER_KIND_LABELS,
  type ScenarioCardNodeData
} from "../../layout";
import type { DiffStatus, TriggerKind } from "../../types";
import { ExternalServiceBadge } from "../ExternalServiceIcon";

function renderTriggerIcon(kind: TriggerKind) {
  switch (kind) {
    case "http_route":
      return <Globe size={12} />;
    case "cli_command":
      return <Terminal size={12} />;
    case "mcp_tool":
      return <Cpu size={12} />;
    case "event_consumer":
      return <Radio size={12} />;
    case "ui_action":
      return <MousePointerClick size={12} />;
    default:
      return <Workflow size={12} />;
  }
}

function getScenarioDiffLabel(status: DiffStatus): string | null {
  if (status === "added") return "+ NEW";
  if (status === "modified") return "~ CHANGED";
  if (status === "removed") return "- REMOVED";
  return null;
}

function ScenarioCardNodeInner({ data }: NodeProps) {
  const {
    scenario,
    isSelected,
    isActiveScenario,
    highlightHotspots,
    onSelectScenario,
    onTraceSpine,
    onOpenImprovement
  } = data as ScenarioCardNodeData;

  const diffLabel = getScenarioDiffLabel(scenario.diffStatus);
  const hasImprovements = scenario.improvementIds.length > 0;
  const cleanTitle = sanitizePlainTextLabel(scenario.title);
  const storyText = scenario.story;

  return (
    <div
      className={[
        "fl-scenario-card",
        `diff-${scenario.diffStatus}`,
        hasImprovements ? "has-improvement" : "",
        hasImprovements && highlightHotspots ? "is-hotspot-pulsing" : "",
        isSelected ? "is-selected" : "",
        isActiveScenario ? "is-active-scenario" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ width: `${SCENARIO_CARD_WIDTH}px` }}
      onClick={() => onSelectScenario(scenario.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectScenario(scenario.id);
        }
      }}
    >
      {hasImprovements && <div className="fl-violet-accent-bar" />}

      <div className="fl-scenario-top-row">
        <div className="fl-scenario-trigger-cluster">
          <span className={`fl-trigger-pill is-${scenario.triggerKind}`}>
            {renderTriggerIcon(scenario.triggerKind)}
            <span>{TRIGGER_KIND_LABELS[scenario.triggerKind]}</span>
          </span>
          {scenario.triggerLabel && (
            <span className="fl-trigger-route-tag" title={scenario.triggerLabel}>
              {scenario.triggerLabel}
            </span>
          )}
        </div>

        <div className="fl-scenario-badges">
          {diffLabel && (
            <span className={`fl-diff-badge is-${scenario.diffStatus}`}>
              {diffLabel}
            </span>
          )}
          {hasImprovements && (
            <button
              type="button"
              className="fl-violet-pill"
              onClick={(e) => {
                e.stopPropagation();
                onOpenImprovement(scenario.improvementIds[0]);
              }}
              title="Inspect proactive architectural improvement"
            >
              <Sparkles size={11} />
              <span>{scenario.improvementIds.length}</span>
            </button>
          )}
        </div>
      </div>

      <h3 className="fl-scenario-title" dir="auto">
        {cleanTitle}
      </h3>

      <p className="fl-scenario-story" dir="auto">
        {storyText}
      </p>

      {scenario.diffStatus !== "unchanged" &&
        Boolean(scenario.behavioralDiffSummary) && (
          <div
            className={`fl-scenario-diff-callout is-${scenario.diffStatus}`}
            dir="auto"
          >
            <span className="fl-scenario-diff-label">Behavioral Change:</span>{" "}
            {scenario.behavioralDiffSummary}
          </div>
        )}

      {scenario.externalDependencies.length > 0 && (
        <div className="fl-scenario-ext-row">
          {scenario.externalDependencies.slice(0, 4).map((dep) => (
            <ExternalServiceBadge
              key={`${dep.kind}-${dep.label}`}
              kind={dep.kind}
              label={dep.label}
            />
          ))}
        </div>
      )}

      <div className="fl-scenario-footer">
        <div className="fl-tufte-markers">
          <span className="fl-tufte-pill">
            {scenario.steps.length}{" "}
            {scenario.steps.length === 1 ? "step" : "steps"}
          </span>
          <span className="fl-tufte-dot">·</span>
          <span className="fl-tufte-pill is-rules">
            <Zap size={11} />
            <span>
              {scenario.decisionsCount}{" "}
              {scenario.decisionsCount === 1 ? "rule" : "rules"}
            </span>
          </span>
          {scenario.changedStepsCount > 0 && (
            <>
              <span className="fl-tufte-dot">·</span>
              <span className="fl-tufte-pill is-changed">
                {scenario.changedStepsCount} changed
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          className="fl-scenario-trace-btn"
          onClick={(e) => {
            e.stopPropagation();
            onTraceSpine(scenario.id);
          }}
        >
          <span>Explore Flow</span>
          <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

export const ScenarioCardNode = memo(ScenarioCardNodeInner);
