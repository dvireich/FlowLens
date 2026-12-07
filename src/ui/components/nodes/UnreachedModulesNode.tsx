import { memo, useState } from "react";
import type { NodeProps } from "@xyflow/react";
import { CheckCircle2, Code2, Compass, Layers } from "lucide-react";
import type { UnreachedGroupNodeData } from "../../layout";

function UnreachedModulesNodeInner({ data }: NodeProps) {
  const { coverage, isDimmedOverlay, onSelectNode, onOpenCode } =
    data as UnreachedGroupNodeData;
  const [showAll, setShowAll] = useState(false);

  const unreached = coverage.unreachedModules;
  const hasUnreached = unreached.length > 0;
  const visibleItems = showAll ? unreached : unreached.slice(0, 8);

  return (
    <div
      className={[
        "fl-unreached-region-card",
        hasUnreached ? "has-unreached" : "is-complete",
        isDimmedOverlay ? "is-dimmed-overlay" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-unreached-group="true"
    >
      <div className="fl-unreached-header">
        <div className="fl-unreached-title-cluster">
          <span
            className={`fl-unreached-icon ${
              hasUnreached ? "is-amber" : "is-emerald"
            }`}
          >
            {hasUnreached ? <Layers size={14} /> : <CheckCircle2 size={14} />}
          </span>
          <div>
            <h4 className="fl-unreached-title">
              {hasUnreached
                ? `Not part of any flow (${unreached.length})`
                : "Not part of any flow (0)"}
            </h4>
            <p className="fl-unreached-sub">
              {hasUnreached
                ? `${coverage.coveredCount} of ${coverage.totalNonTrivialModules} code modules reached across ${coverage.synthesizedFlowCount} flows · inspect isolated or unwired modules below`
                : `All ${coverage.totalNonTrivialModules} non-trivial code modules are covered across ${coverage.synthesizedFlowCount} flows`}
            </p>
          </div>
        </div>

        <span
          className={`fl-unreached-badge ${
            hasUnreached ? "is-amber" : "is-emerald"
          }`}
        >
          <Compass size={11} />
          <span>
            {coverage.coveredCount}/{coverage.totalNonTrivialModules} covered
          </span>
        </span>
      </div>

      {hasUnreached && (
        <div className="fl-unreached-grid">
          {visibleItems.map((mod) => (
            <div
              key={mod.nodeId}
              className={`fl-unreached-item diff-${mod.diffStatus}`}
            >
              <button
                type="button"
                className="fl-unreached-item-main"
                onClick={() => onSelectNode(mod.nodeId)}
              >
                <span className="fl-unreached-item-name">
                  {mod.displayName}
                </span>
                <span className="fl-unreached-item-meta">
                  {mod.filePath} · {mod.layer}
                </span>
              </button>
              <button
                type="button"
                className="fl-unreached-code-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenCode(mod.nodeId);
                }}
                title={`Open ${mod.filePath}`}
                aria-label={`Open code for ${mod.displayName}`}
              >
                <Code2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {unreached.length > 8 && (
        <button
          type="button"
          className="fl-unreached-more-btn"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll
            ? "Show fewer"
            : `Show all ${unreached.length} unreached modules`}
        </button>
      )}
    </div>
  );
}

export const UnreachedModulesNode = memo(UnreachedModulesNodeInner);
