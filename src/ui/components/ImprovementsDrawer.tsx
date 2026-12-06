import { useMemo, useState } from "react";
import {
  FileCode2,
  MessageSquare,
  Pin,
  Rocket,
  Sparkles,
  X
} from "lucide-react";
import { CATEGORY_LABELS, getUiCopy, resolveTextDir } from "../i18n";
import { humanizeArchTitle } from "../layout";
import { BilingualText } from "./BilingualText";
import type {
  ApplyChangesRequest,
  FlowLensSnapshot,
  ImprovementRecommendation,
  PinnedChangeItem,
  SelectedElement,
  UiLanguage
} from "../types";

interface ImprovementsDrawerProps {
  snapshot: FlowLensSnapshot;
  focusedImprovementId: string | null;
  highlightHotspots: boolean;
  language: UiLanguage;
  applyingAgent: boolean;
  onToggleHighlightHotspots: () => void;
  onClose: () => void;
  onFocusNodeOnGraph: (nodeId: string) => void;
  onAskAboutImprovement: (el: SelectedElement) => void;
  onPinImprovement: (
    item: Omit<PinnedChangeItem, "id" | "createdAt">
  ) => Promise<void>;
  onApplyImprovementPr: (req: ApplyChangesRequest) => Promise<void>;
}

export function ImprovementsDrawer({
  snapshot,
  focusedImprovementId,
  highlightHotspots,
  language,
  applyingAgent,
  onToggleHighlightHotspots,
  onClose,
  onFocusNodeOnGraph,
  onAskAboutImprovement,
  onPinImprovement,
  onApplyImprovementPr
}: ImprovementsDrawerProps) {
  const copy = getUiCopy(language);
  const [severityFilter, setSeverityFilter] = useState<
    "all" | ImprovementRecommendation["severity"]
  >("all");
  const [queuedIds, setQueuedIds] = useState<Set<string>>(new Set());

  const sortedImprovements = useMemo(() => {
    const order: Record<ImprovementRecommendation["severity"], number> = {
      high: 0,
      medium: 1,
      opportunity: 2
    };
    const list = [...(snapshot.improvements ?? [])];
    list.sort((a, b) => {
      if (a.id === focusedImprovementId) {
        return -1;
      }
      if (b.id === focusedImprovementId) {
        return 1;
      }
      return order[a.severity] - order[b.severity];
    });
    if (severityFilter === "all") {
      return list;
    }
    return list.filter((item) => item.severity === severityFilter);
  }, [snapshot.improvements, focusedImprovementId, severityFilter]);

  const nodeNameById = useMemo(
    () => new Map(snapshot.nodes.map((n) => [n.id, humanizeArchTitle(n)])),
    [snapshot.nodes]
  );

  const handleQueue = async (imp: ImprovementRecommendation) => {
    await onPinImprovement({
      targetType: "improvement",
      targetId: imp.id,
      targetLabel: imp.title,
      filePath: imp.affectedFiles[0],
      instruction: imp.suggestedPrompt || imp.whatToChange
    });
    setQueuedIds((prev) => new Set(prev).add(imp.id));
  };

  return (
    <aside
      className="fl-improvements-drawer"
      aria-label="Proactive Improvement Recommendations"
    >
      <div className="fl-drawer-header is-violet-header">
        <div className="fl-drawer-title-wrap">
          <div className="fl-drawer-eyebrow-row">
            <span className="fl-violet-pill">
              <Sparkles size={11} />
              <span>Proactive Architecture Review</span>
            </span>
          </div>
          <h2 className="fl-drawer-title">
            Improvement Hotspots ({snapshot.improvements.length})
          </h2>
          <p className="fl-drawer-subtitle">
            Structural &amp; AI-detected opportunities with 1-click PR execution
          </p>
        </div>

        <button
          type="button"
          className="fl-icon-btn"
          onClick={onClose}
          aria-label="Close improvements drawer"
        >
          <X size={15} />
        </button>
      </div>

      <div className="fl-imp-toolbar">
        <div className="fl-imp-filter-pills">
          {(["all", "high", "medium", "opportunity"] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              className={`fl-filter-chip ${
                severityFilter === sev ? "is-active" : ""
              }`}
              onClick={() => setSeverityFilter(sev)}
            >
              {sev === "all"
                ? "All"
                : sev.charAt(0).toUpperCase() + sev.slice(1)}
            </button>
          ))}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={highlightHotspots}
          className={`fl-hotspot-pill-switch ${
            highlightHotspots ? "is-on" : ""
          }`}
          onClick={onToggleHighlightHotspots}
        >
          <span className="fl-hotspot-switch-dot" />
          <span>Glow on Map</span>
        </button>
      </div>

      <div className="fl-drawer-content">
        {sortedImprovements.length === 0 ? (
          <div className="fl-empty-inline">
            <Sparkles size={20} />
            <p>No improvement recommendations in this filter.</p>
          </div>
        ) : (
          <div className="fl-imp-card-list">
            {sortedImprovements.map((imp) => {
              const isFocused = imp.id === focusedImprovementId;
              const catInfo = CATEGORY_LABELS[imp.category];
              const alreadyQueued = queuedIds.has(imp.id);

              return (
                <article
                  key={imp.id}
                  className={`fl-imp-card ${isFocused ? "is-focused" : ""}`}
                >
                  <div className="fl-imp-card-top">
                    <span className={`fl-severity-pill is-${imp.severity}`}>
                      {imp.severity.toUpperCase()}
                    </span>
                    <span className="fl-category-pill">
                      {language === "he"
                        ? catInfo?.he ?? imp.category
                        : catInfo?.en ?? imp.category}
                    </span>
                    <span className="fl-imp-source-tag">
                      {imp.source === "ai" ? "AI Insight" : "Static Rule"}
                    </span>
                  </div>

                  <h3
                    className="fl-imp-title"
                    dir={resolveTextDir(imp.title, language)}
                  >
                    {imp.title}
                  </h3>

                  <div className="fl-imp-explain-box is-what">
                    <span className="fl-imp-explain-label">
                      {copy.whatToChange}
                    </span>
                    <p dir={resolveTextDir(imp.whatToChange, language)}>
                      <BilingualText
                        text={imp.whatToChange}
                        language={language}
                      />
                    </p>
                  </div>

                  <div className="fl-imp-explain-box is-why">
                    <span className="fl-imp-explain-label">
                      {copy.whyItMatters}
                    </span>
                    <p dir={resolveTextDir(imp.whyItMatters, language)}>
                      <BilingualText
                        text={imp.whyItMatters}
                        language={language}
                      />
                    </p>
                  </div>

                  {(imp.affectedNodeIds.length > 0 ||
                    imp.affectedFiles.length > 0) && (
                    <div className="fl-imp-affected">
                      {imp.affectedNodeIds.map((nid) => (
                        <button
                          key={nid}
                          type="button"
                          className="fl-jump-chip"
                          onClick={() => onFocusNodeOnGraph(nid)}
                        >
                          <span>{nodeNameById.get(nid) ?? nid}</span>
                        </button>
                      ))}
                      {imp.affectedFiles.slice(0, 2).map((file) => (
                        <span key={file} className="fl-imp-file" dir="ltr">
                          <FileCode2 size={11} />
                          <code>{file}</code>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="fl-imp-actions">
                    <button
                      type="button"
                      className="fl-btn fl-btn-violet"
                      disabled={applyingAgent}
                      onClick={() =>
                        void onApplyImprovementPr({
                          mode: "pr",
                          improvementId: imp.id,
                          title: `Improve: ${imp.title}`
                        })
                      }
                    >
                      <Rocket size={13} />
                      <span>{copy.applyImprovementPr}</span>
                    </button>

                    <div className="fl-imp-secondary-actions">
                      <button
                        type="button"
                        className="fl-btn fl-btn-secondary fl-btn-sm"
                        disabled={alreadyQueued}
                        onClick={() => void handleQueue(imp)}
                      >
                        <Pin size={12} />
                        <span>
                          {alreadyQueued ? "Queued ✓" : copy.addToQueue}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="fl-btn fl-btn-ghost fl-btn-sm"
                        onClick={() =>
                          onAskAboutImprovement({
                            kind: "improvement",
                            id: imp.id
                          })
                        }
                      >
                        <MessageSquare size={12} />
                        <span>{copy.askAi}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
