import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  ArrowRight,
  Clock,
  Cpu,
  Globe,
  Layers,
  Minimize2,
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
import { useLodTier } from "../../zoomContext";
import { ConceptText } from "../ConceptText";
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
    case "scheduled_job":
      return <Clock size={12} />;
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
    isExpandedInPlace,
    expandedRegionWidth,
    expandedRegionHeight,
    isSiblingSoftened,
    isDimmedOverlay,
    continuesIntoLinks,
    containedSubFlows,
    highlightHotspots,
    onTraceSpine,
    onCollapseRegion,
    onFollowContinuation,
    onOpenImprovement
  } = data as ScenarioCardNodeData;

  const lodTier = useLodTier();
  const isBirdsEye = lodTier === "birdseye";
  const isVariant = Boolean(scenario.parentFlowId);
  const diffLabel = getScenarioDiffLabel(scenario.diffStatus);
  const hasImprovements = scenario.improvementIds.length > 0;
  const cleanTitle = sanitizePlainTextLabel(scenario.title);
  const storyText = scenario.story;
  const subFlows = containedSubFlows ?? [];
  const stackSheetCount = Math.min(3, subFlows.length);

  if (isExpandedInPlace) {
    return (
      <div
        className={[
          "fl-flow-region-expanded",
          `diff-${scenario.diffStatus}`,
          isDimmedOverlay ? "is-dimmed-overlay" : "",
          isSelected || isActiveScenario ? "is-active-scenario" : ""
        ]
          .filter(Boolean)
          .join(" ")}
        data-flow-region-id={scenario.id}
        data-expanded-container-id={scenario.id}
        style={{
          width: `${expandedRegionWidth ?? SCENARIO_CARD_WIDTH}px`,
          height: `${expandedRegionHeight ?? 480}px`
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

        <div
          className="fl-flow-region-banner"
          data-testid="inside-container-banner"
        >
          <div className="fl-flow-region-banner-copy">
            <div className="fl-flow-region-banner-left">
              <span className="fl-inside-eyebrow">You are inside</span>
              <span className={`fl-trigger-pill is-${scenario.triggerKind}`}>
                {renderTriggerIcon(scenario.triggerKind)}
                <span>{TRIGGER_KIND_LABELS[scenario.triggerKind]}</span>
              </span>
              {scenario.inferred && (
                <span className="fl-inferred-pill">INFERRED</span>
              )}
              {scenario.variantLabel && (
                <span className="fl-variant-pill">
                  Variant · {scenario.variantLabel}
                </span>
              )}
              <h3 className="fl-flow-region-title" dir="auto">
                {cleanTitle}
              </h3>
              {diffLabel && (
                <span className={`fl-diff-badge is-${scenario.diffStatus}`}>
                  {diffLabel}
                </span>
              )}
            </div>
            {storyText && (
              <p className="fl-flow-region-purpose" dir="auto">
                <ConceptText text={storyText} />
              </p>
            )}
          </div>

          <button
            type="button"
            className="fl-region-collapse-btn"
            onClick={(e) => {
              e.stopPropagation();
              onCollapseRegion?.(scenario.id);
            }}
          >
            <Minimize2 size={12} />
            <span>Collapse</span>
          </button>
        </div>

        {subFlows.length > 0 && (
          <div
            className="fl-expanded-subflows-strip"
            data-testid="expanded-subflows-strip"
          >
            <div className="fl-expanded-subflows-label">
              <Layers size={12} />
              <span>
                Contained Sub-Flows ({subFlows.length}) — click to dive deeper
              </span>
            </div>
            <div className="fl-expanded-subflows-row">
              {subFlows.map((sf) => (
                <button
                  key={sf.flowId}
                  type="button"
                  className={`fl-expanded-subflow-card diff-${sf.diffStatus}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onFollowContinuation?.(sf.flowId);
                  }}
                >
                  <span className={`fl-trigger-pill is-${sf.triggerKind}`}>
                    {renderTriggerIcon(sf.triggerKind)}
                  </span>
                  <span className="fl-expanded-subflow-title">{sf.title}</span>
                  <span className="fl-expanded-subflow-meta">
                    {sf.stepCount} steps →
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const cardWidth = isVariant ? SCENARIO_CARD_WIDTH - 24 : SCENARIO_CARD_WIDTH;

  if (isVariant) {
    return (
      <div
        className={[
          "fl-scenario-card",
          "is-variant-compact-pill",
          `diff-${scenario.diffStatus}`,
          isSiblingSoftened ? "is-sibling-softened" : "",
          isDimmedOverlay ? "is-dimmed-overlay" : "",
          isSelected ? "is-selected" : "",
          isActiveScenario ? "is-active-scenario" : ""
        ]
          .filter(Boolean)
          .join(" ")}
        data-flow-region-id={scenario.id}
        data-subflow-count={subFlows.length}
        style={{ width: `${cardWidth}px` }}
        onClick={() => onTraceSpine(scenario.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onTraceSpine(scenario.id);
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

        <div className="fl-variant-compact-row">
          <div className="fl-variant-compact-left">
            <span className="fl-variant-pill">
              ↳ {scenario.variantLabel || cleanTitle}
            </span>
            <h3 className="fl-scenario-title is-compact-var" dir="auto">
              {cleanTitle}
            </h3>
          </div>
          <div className="fl-variant-compact-right">
            {diffLabel && (
              <span className={`fl-diff-badge is-${scenario.diffStatus}`}>
                {diffLabel}
              </span>
            )}
            <span className="fl-tufte-pill">{scenario.steps.length} steps</span>
            <ArrowRight size={13} className="fl-variant-arrow" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={[
        "fl-scenario-card",
        stackSheetCount > 0 ? "has-subflow-stack" : "",
        isVariant ? "is-variant-tile" : "",
        isBirdsEye ? "is-lod-birdseye" : `is-lod-${lodTier}`,
        `diff-${scenario.diffStatus}`,
        isSiblingSoftened ? "is-sibling-softened" : "",
        isDimmedOverlay ? "is-dimmed-overlay" : "",
        hasImprovements ? "has-improvement" : "",
        hasImprovements && highlightHotspots ? "is-hotspot-pulsing" : "",
        isSelected ? "is-selected" : "",
        isActiveScenario ? "is-active-scenario" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-flow-region-id={scenario.id}
      data-subflow-count={subFlows.length}
      style={{ width: `${cardWidth}px` }}
      onClick={() => onTraceSpine(scenario.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onTraceSpine(scenario.id);
        }
      }}
    >
      {stackSheetCount > 0 && (
        <div className="fl-stack-sheets-backdrop" aria-hidden="true">
          {Array.from({ length: stackSheetCount }, (_, idx) => (
            <span
              key={idx}
              className={`fl-stack-sheet is-depth-${idx + 1}`}
            />
          ))}
        </div>
      )}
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

      {hasImprovements && <div className="fl-violet-accent-bar" />}

      <div className="fl-scenario-top-row">
        <div className="fl-scenario-trigger-cluster">
          <span className={`fl-trigger-pill is-${scenario.triggerKind}`}>
            {renderTriggerIcon(scenario.triggerKind)}
            <span>{TRIGGER_KIND_LABELS[scenario.triggerKind]}</span>
          </span>
          {scenario.inferred && (
            <span className="fl-inferred-pill" title="Inferred root entrypoint">
              INFERRED
            </span>
          )}
          {scenario.variantLabel ? (
            <span className="fl-variant-pill">
              Variant · {scenario.variantLabel}
            </span>
          ) : (
            scenario.triggerLabel && (
              <span
                className="fl-trigger-route-tag"
                title={scenario.triggerLabel}
              >
                <ConceptText text={scenario.triggerLabel} />
              </span>
            )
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

      <p
        className={`fl-scenario-story ${isBirdsEye ? "is-clamp-2" : ""}`}
        dir="auto"
      >
        <ConceptText text={storyText} />
      </p>

      {scenario.diffStatus !== "unchanged" &&
        Boolean(scenario.behavioralDiffSummary) && (
          <div
            className={`fl-scenario-diff-callout is-${scenario.diffStatus}`}
            dir="auto"
          >
            <div className="fl-diff-what-line">
              <span className="fl-scenario-diff-label">What changed:</span>{" "}
              <ConceptText text={scenario.behavioralDiffSummary} />
            </div>
            {scenario.changeRationale && (
              <div className="fl-diff-why-line">
                <span className="fl-scenario-why-label">Why:</span>{" "}
                <ConceptText text={scenario.changeRationale} />
              </div>
            )}
          </div>
        )}

      {!isVariant && scenario.externalDependencies.length > 0 && (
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

      {subFlows.length > 0 && (
        <div
          className="fl-subflow-stack-row"
          data-testid="subflow-stack-badge"
          data-subflow-count={subFlows.length}
        >
          <span className="fl-subflow-depth-pill">
            <Layers size={11} />
            <span>
              Contains {subFlows.length}{" "}
              {subFlows.length === 1 ? "sub-flow" : "sub-flows"}
            </span>
          </span>
          {(continuesIntoLinks ?? []).slice(0, 2).map((link) => (
            <button
              key={link.flowId}
              type="button"
              className="fl-continues-chip"
              onClick={(e) => {
                e.stopPropagation();
                onFollowContinuation?.(link.flowId);
              }}
            >
              <span>Continues in → {link.title}</span>
            </button>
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
          {(scenario.variantIds?.length ?? 0) > 0 && (
            <>
              <span className="fl-tufte-dot">·</span>
              <span className="fl-tufte-pill">
                {scenario.variantIds!.length}{" "}
                {scenario.variantIds!.length === 1 ? "variant" : "variants"}
              </span>
            </>
          )}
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
          <span>Expand Flow</span>
          <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

export const ScenarioCardNode = memo(ScenarioCardNodeInner);
