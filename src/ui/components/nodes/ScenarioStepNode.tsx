import { memo, useMemo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Boxes,
  ChevronDown,
  ChevronUp,
  Code2,
  FileCode2,
  GitFork,
  Package,
  ShieldCheck,
  Sparkles,
  Zap
} from "lucide-react";
import {
  DECISION_KIND_META,
  parseTrueDiffLines,
  SCENARIO_STEP_COMPACT_WIDTH,
  SCENARIO_STEP_EXPANDED_WIDTH,
  sanitizePlainTextLabel,
  type ScenarioStepNodeData
} from "../../layout";
import {
  tokenizeCodeLines,
  tokenizeUnifiedDiffRows
} from "../../syntaxHighlight";
import type { DiffStatus } from "../../types";
import { useLodTier } from "../../zoomContext";
import { ConceptText } from "../ConceptText";
import { ExternalServiceBadge } from "../ExternalServiceIcon";
import {
  HighlightedInlineCode,
  SyntaxTokenSpanList
} from "../HighlightedCode";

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
    continuesIntoLinks,
    isDimmedOverlay,
    isPlayheadActive,
    isSelected,
    highlightHotspots,
    onSelectStep,
    onInspectRules,
    onOpenCode,
    onSelectCollaborator,
    onFollowContinuation,
    onOpenImprovement
  } = data as ScenarioStepNodeData;

  const lodTier = useLodTier();
  const isBirdsEye = lodTier === "birdseye" && !expanded;
  const isDeepZoom = lodTier === "deep";
  const showDetails = expanded || isDeepZoom;

  const width = showDetails
    ? SCENARIO_STEP_EXPANDED_WIDTH
    : SCENARIO_STEP_COMPACT_WIDTH;
  const diffLabel = getStepDiffBadge(step.diffStatus);
  const hasImprovements = step.improvementIds.length > 0;
  const cleanTitle = sanitizePlainTextLabel(step.title);

  // Build compact 10-line syntax-highlighted code/diff preview when zoomed in close (`deep`)
  const inlineCodePreview = useMemo(() => {
    if (!isDeepZoom) return null;
    if (step.diffHunk?.trim()) {
      const allDiffRows = parseTrueDiffLines(step.diffHunk, step.startLine);
      const meaningful = allDiffRows
        .filter((r) => r.kind === "add" || r.kind === "del" || r.kind === "context")
        .slice(0, 10);
      if (meaningful.length > 0) {
        const tokenized = tokenizeUnifiedDiffRows(meaningful, step.filePath);
        return {
          mode: "diff" as const,
          rows: meaningful.map((r, i) => ({
            kind: r.kind,
            lineNo: r.newLine ?? r.oldLine ?? "",
            sign: r.kind === "add" ? "+" : r.kind === "del" ? "-" : " ",
            tokens: tokenized[i] ?? []
          }))
        };
      }
    }
    if (step.codeSnippet?.trim()) {
      const rawLines = step.codeSnippet.split(/\r?\n/).slice(0, 10);
      const tokenized = tokenizeCodeLines(rawLines, step.filePath);
      const baseLn = Math.max(1, step.startLine || 1);
      return {
        mode: "source" as const,
        rows: rawLines.map((_l, i) => ({
          kind: "context" as const,
          lineNo: baseLn + i,
          sign: " ",
          tokens: tokenized[i] ?? []
        }))
      };
    }
    return null;
  }, [isDeepZoom, step.diffHunk, step.codeSnippet, step.startLine, step.filePath]);

  return (
    <div
      className={[
        "fl-step-card",
        showDetails ? "is-expanded" : "is-compact",
        `is-lod-${lodTier}`,
        `diff-${step.diffStatus}`,
        isDimmedOverlay ? "is-dimmed-overlay" : "",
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

      <p
        className={`fl-step-story ${isBirdsEye ? "is-clamp-2" : ""}`}
        dir="auto"
      >
        <ConceptText text={step.story} />
      </p>

      {!isBirdsEye &&
        step.diffStatus !== "unchanged" &&
        Boolean(step.behavioralChange) && (
          <div
            className={`fl-step-diff-callout is-${step.diffStatus}`}
            dir="auto"
          >
            <div className="fl-diff-what-line">
              <span className="fl-scenario-diff-label">What changed:</span>{" "}
              <ConceptText text={step.behavioralChange} />
            </div>
            {step.changeRationale && (
              <div className="fl-diff-why-line">
                <span className="fl-scenario-why-label">Why:</span>{" "}
                <ConceptText text={step.changeRationale} />
              </div>
            )}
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

      {(continuesIntoLinks?.length ?? 0) > 0 && (
        <div className="fl-step-continues-row">
          {continuesIntoLinks!.map((link) => (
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

      {!isBirdsEye && (
        <div className="fl-step-compact-footer">
          <div className="fl-tufte-markers">
            <span className="fl-tufte-pill is-rules">
              <Zap size={11} />
              <span>
                {step.decisions.length}{" "}
                {step.decisions.length === 1 ? "rule" : "rules"}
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
              className={`fl-step-btn is-rules ${showDetails ? "is-open" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                onInspectRules(step.id);
              }}
            >
              <ShieldCheck size={12} />
              <span>{showDetails ? "Hide Rules" : "Rules & Design"}</span>
              {showDetails ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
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
              <span>View Code &amp; Diff</span>
            </button>
          </div>
        </div>
      )}

      {showDetails && (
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

          {/* 4. Inline Syntax-Highlighted Code / Diff Preview at Deep Zoom */}
          {inlineCodePreview && (
            <div
              className="fl-step-inline-code-preview"
              dir="ltr"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCode(step.id);
              }}
            >
              <div className="fl-step-inline-code-bar">
                <span className="fl-step-inline-file">
                  <FileCode2 size={11} />
                  <span>{step.filePath}</span>
                </span>
                <span className="fl-step-inline-tag">
                  {inlineCodePreview.mode === "diff"
                    ? "Inline Diff Preview"
                    : "Inline Source Preview"}
                </span>
              </div>
              <div className="fl-step-inline-code-rows">
                {inlineCodePreview.rows.map((r, rIdx) => (
                  <div
                    key={rIdx}
                    className={`fl-diff-line ${
                      r.kind === "add"
                        ? "is-add"
                        : r.kind === "del"
                          ? "is-del"
                          : "is-ctx"
                    }`}
                  >
                    <span className="fl-diff-gutter">{r.lineNo}</span>
                    <span className="fl-diff-sign">{r.sign}</span>
                    <code className="fl-diff-code">
                      <SyntaxTokenSpanList tokens={r.tokens} />
                    </code>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. Expand Full Code & Diff */}
          <button
            type="button"
            className="fl-step-open-microscope-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCode(step.id);
            }}
          >
            <Code2 size={14} />
            <span>
              {inlineCodePreview
                ? "Expand Full Code & Diff"
                : "View Code & Diff"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

export const ScenarioStepNode = memo(ScenarioStepNodeInner);
