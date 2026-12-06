import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Blocks,
  Box,
  Cpu,
  Database,
  GitFork,
  Globe,
  Layers,
  Pin,
  Server,
  Sparkles
} from "lucide-react";
import { KIND_LABELS, LAYER_LABELS, resolveTextDir } from "../../i18n";
import type { ArchComponentNodeData } from "../../layout";
import type { ArchNodeKind } from "../../types";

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

  const classes = [
    "fl-arch-card",
    `diff-${node.diffStatus}`,
    isSelected ? "is-selected" : "",
    isDimmed ? "is-dimmed" : "",
    isHighlighted ? "is-spotlight" : "",
    meta.hasImprovements ? "has-improvement" : "",
    meta.hasImprovements && highlightHotspots ? "is-hotspot-pulsing" : ""
  ]
    .filter(Boolean)
    .join(" ");

  const shortFile =
    node.filePath && node.filePath !== "external"
      ? node.filePath.split(/[\\/]/).slice(-2).join("/")
      : "";

  const roleText =
    node.role || `${KIND_LABELS[node.kind] ?? node.kind} · ${layerInfo.en}`;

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
          <span
            className="fl-arch-kind-icon"
            style={{ color: layerInfo.accent }}
            title={`${KIND_LABELS[node.kind] ?? node.kind} · ${layerInfo.en}`}
          >
            {renderKindIcon(node.kind)}
          </span>
          <div className="fl-arch-title-stack">
            <div className="fl-arch-name-row">
              <span
                className={`fl-arch-name ${meta.isRemoved ? "is-removed" : ""}`}
                title={node.name}
              >
                {node.name}
              </span>
            </div>
            <span className="fl-arch-role-pill" title={node.filePath}>
              {roleText}
              {shortFile ? ` · ${shortFile}` : ""}
            </span>
          </div>
        </div>

        <div className="fl-arch-badges">
          {meta.pinnedCount > 0 && (
            <span className="fl-pin-badge" title="Pinned change notes">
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
          className="fl-arch-summary-text"
          dir={resolveTextDir(node.summary)}
          title={node.summary}
        >
          {node.summary}
        </p>
      )}

      {node.diffStatus !== "unchanged" && node.diffSummary && (
        <div
          className={`fl-arch-diff-callout is-${node.diffStatus}`}
          dir={resolveTextDir(node.diffSummary)}
          title={node.diffSummary}
        >
          {node.diffSummary}
        </div>
      )}

      {node.implementsInterfaces.length > 0 && (
        <div className="fl-arch-di-row">
          <GitFork size={10} />
          <span className="fl-arch-di-label">
            Implements{" "}
            <code>{node.implementsInterfaces.slice(0, 2).join(", ")}</code>
            {node.implementsInterfaces.length > 2 &&
              ` +${node.implementsInterfaces.length - 2}`}
          </span>
        </div>
      )}

      {meta.previewMembers.items.length > 0 && (
        <div className="fl-arch-members">
          {meta.previewMembers.items.map((member) => (
            <div
              key={member.id}
              className={`fl-arch-member-row diff-${member.diffStatus}`}
              onClick={(e) => {
                if (member.methodId) {
                  e.stopPropagation();
                  typed.onSelectMethod(node.id, member.methodId);
                }
              }}
              title={
                member.detail
                  ? `${member.name}: ${member.detail}`
                  : member.name
              }
            >
              <span className={`fl-member-dot is-${member.diffStatus}`}>
                {member.diffStatus === "added"
                  ? "+"
                  : member.diffStatus === "modified"
                    ? "~"
                    : member.diffStatus === "removed"
                      ? "−"
                      : "·"}
              </span>
              <code className="fl-member-name">{member.name}</code>
              {member.detail && (
                <span className="fl-member-type">{member.detail}</span>
              )}
            </div>
          ))}
          {meta.previewMembers.hiddenCount > 0 && (
            <div className="fl-arch-more-members">
              +{meta.previewMembers.hiddenCount} more in inspector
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
                ? "Improvement Opportunity"
                : `${meta.improvements.length} Improvement Opportunities`}
            </span>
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
