import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Blocks,
  Box,
  Code2,
  Cpu,
  Database,
  GitFork,
  Globe,
  Layers,
  Pin,
  Server,
  Sparkles
} from "lucide-react";
import { ExternalServiceEmblem } from "../ExternalServiceIcon";
import { KIND_LABELS, LAYER_LABELS, resolveTextDir } from "../../i18n";
import { humanizeArchTitle, type ArchComponentNodeData } from "../../layout";
import type { ArchNodeKind } from "../../types";
import { useLodTier } from "../../zoomContext";
import { ConceptText } from "../ConceptText";

function renderKindIcon(kind: ArchNodeKind) {
  switch (kind) {
    case "controller":
      return <Server size={13} />;
    case "service":
      return <Cpu size={13} />;
    case "repository":
      return <Database size={13} />;
    case "interface":
      return <GitFork size={13} />;
    case "external":
      return <Globe size={13} />;
    case "component":
      return <Blocks size={13} />;
    case "module":
      return <Layers size={13} />;
    default:
      return <Box size={13} />;
  }
}

function ArchComponentNodeInner({ data }: NodeProps) {
  const typed = data as unknown as ArchComponentNodeData;
  const {
    node,
    meta,
    isSelected,
    highlightHotspots,
    isDimmed,
    isHighlighted
  } = typed;
  const layerInfo = LAYER_LABELS[node.layer] ?? LAYER_LABELS.application;

  const isExternalNode =
    node.kind === "external" || Boolean(node.externalServiceKind);

  const classes = [
    "fl-arch-card",
    isExternalNode ? "is-external-service" : "",
    `diff-${node.diffStatus}`,
    isSelected ? "is-selected" : "",
    isDimmed ? "is-dimmed" : "",
    isHighlighted ? "is-spotlight" : "",
    meta.hasImprovements ? "has-improvement" : "",
    meta.hasImprovements && highlightHotspots ? "is-hotspot-pulsing" : ""
  ]
    .filter(Boolean)
    .join(" ");

  const lodTier = useLodTier();
  const isBirdsEye = lodTier === "birdseye";
  const roleText =
    node.role || `${KIND_LABELS[node.kind] ?? node.kind} · ${layerInfo.en}`;
  const architecturalTitle = humanizeArchTitle(node);

  return (
    <div
      className={classes}
      onClick={() => typed.onSelectNode(node.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          typed.onSelectNode(node.id);
        }
      }}
    >
      <Handle id="target-left" type="target" position={Position.Left} className="fl-flow-handle" />
      <Handle id="target-top" type="target" position={Position.Top} className="fl-flow-handle is-aux" />
      <Handle id="target-bottom" type="target" position={Position.Bottom} className="fl-flow-handle is-aux" />
      <Handle id="target-right" type="target" position={Position.Right} className="fl-flow-handle is-aux" />

      {meta.hasImprovements && <div className="fl-violet-accent-bar" />}

      <div className="fl-arch-header">
        <div className="fl-arch-title-wrap">
          {isExternalNode ? (
            <ExternalServiceEmblem
              kind={node.externalServiceKind ?? "http-api"}
              size={36}
            />
          ) : (
            <span
              className="fl-arch-kind-icon"
              style={{ color: layerInfo.accent }}
              title={`${KIND_LABELS[node.kind] ?? node.kind} · ${layerInfo.en}`}
            >
              {renderKindIcon(node.kind)}
            </span>
          )}
          <div className="fl-arch-title-stack">
            <div className="fl-arch-name-row">
              <span
                className={`fl-arch-name ${meta.isRemoved ? "is-removed" : ""}`}
                title={architecturalTitle}
              >
                {architecturalTitle}
              </span>
            </div>
            <span className="fl-arch-role-pill">{roleText}</span>
          </div>
        </div>

        <div className="fl-arch-badges">
          {meta.pinnedCount > 0 && (
            <span className="fl-pin-badge" title="Pinned design notes">
              <Pin size={10} />
              {meta.pinnedCount}
            </span>
          )}
          {meta.diffBadgeLabel && (
            <span className={`fl-diff-badge is-${node.diffStatus}`}>
              {meta.diffBadgeLabel}
            </span>
          )}
        </div>
      </div>

      {node.summary && (
        <p
          className={`fl-arch-summary-text ${isBirdsEye ? "is-clamp-2" : ""}`}
          dir={resolveTextDir(node.summary)}
        >
          <ConceptText text={node.summary} />
        </p>
      )}

      {!isBirdsEye && node.diffStatus !== "unchanged" && node.diffSummary && (
        <div
          className={`fl-arch-diff-callout is-${node.diffStatus}`}
          dir={resolveTextDir(node.diffSummary)}
        >
          <div className="fl-diff-what-line">
            <strong>What changed:</strong>{" "}
            <ConceptText text={node.diffSummary} />
          </div>
          {node.changeRationale && (
            <div className="fl-diff-why-line">
              <strong>Why:</strong>{" "}
              <ConceptText text={node.changeRationale} />
            </div>
          )}
        </div>
      )}

      {meta.hasImprovements && (
        <div className="fl-arch-hotspot-row">
          <button
            type="button"
            className="fl-violet-pill is-full"
            onClick={(e) => {
              e.stopPropagation();
              const firstImp = meta.improvements[0];
              if (firstImp) {
                typed.onOpenImprovement(firstImp.id);
              }
            }}
          >
            <Sparkles size={11} />
            <span>
              {meta.improvements.length === 1
                ? "Architectural Opportunity"
                : `${meta.improvements.length} Architectural Opportunities`}
            </span>
          </button>
        </div>
      )}

      {!isExternalNode && typed.onOpenCode && (
        <div className="fl-arch-footer-actions">
          <button
            type="button"
            className="fl-step-btn is-code is-full"
            onClick={(e) => {
              e.stopPropagation();
              typed.onOpenCode?.(node.id);
            }}
          >
            <Code2 size={12} />
            <span>View Code &amp; Diff</span>
          </button>
        </div>
      )}

      <Handle id="source-right" type="source" position={Position.Right} className="fl-flow-handle" />
      <Handle id="source-top" type="source" position={Position.Top} className="fl-flow-handle is-aux" />
      <Handle id="source-bottom" type="source" position={Position.Bottom} className="fl-flow-handle is-aux" />
      <Handle id="source-left" type="source" position={Position.Left} className="fl-flow-handle is-aux" />
    </div>
  );
}

export const ArchComponentNode = memo(ArchComponentNodeInner);
