import { useState } from "react";
import {
  FileCode2,
  GitPullRequest,
  Pin,
  Rocket,
  Trash2,
  Wrench,
  X
} from "lucide-react";
import { resolveTextDir } from "../i18n";
import { BilingualText } from "./BilingualText";
import type {
  ApplyChangesRequest,
  PinnedChangeItem,
  UiLanguage
} from "../types";

interface ChangeQueueDrawerProps {
  pinnedChanges: PinnedChangeItem[];
  language: UiLanguage;
  applyingAgent: boolean;
  onClose: () => void;
  onRemoveItem: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onFocusPinnedItem: (item: PinnedChangeItem) => void;
  onExecuteBatch: (req: ApplyChangesRequest) => Promise<void>;
}

export function ChangeQueueDrawer({
  pinnedChanges,
  language,
  applyingAgent,
  onClose,
  onRemoveItem,
  onClearAll,
  onFocusPinnedItem,
  onExecuteBatch
}: ChangeQueueDrawerProps) {
  const [prTitle, setPrTitle] = useState("");
  const [execMode, setExecMode] = useState<"pr" | "local">("pr");

  const handleRun = async () => {
    if (pinnedChanges.length === 0) {
      return;
    }
    await onExecuteBatch({
      mode: execMode,
      title:
        prTitle.trim() ||
        `FlowLens: Apply ${pinnedChanges.length} architectural review ${
          pinnedChanges.length === 1 ? "change" : "changes"
        }`,
      items: pinnedChanges
    });
  };

  return (
    <aside
      className="fl-queue-drawer"
      aria-label="Pinned Change Queue & Agent Runner"
    >
      <div className="fl-drawer-header">
        <div className="fl-drawer-title-wrap">
          <div className="fl-drawer-eyebrow-row">
            <span className="fl-element-kind-pill is-cyan">
              AGENT EXECUTION QUEUE
            </span>
          </div>
          <h2 className="fl-drawer-title">
            Pinned Changes ({pinnedChanges.length})
          </h2>
          <p className="fl-drawer-subtitle">
            Batch visual review notes into a single clean PR or local commit
          </p>
        </div>

        <button
          type="button"
          className="fl-icon-btn"
          onClick={onClose}
          aria-label="Close change queue"
        >
          <X size={15} />
        </button>
      </div>

      <div className="fl-drawer-content">
        {pinnedChanges.length === 0 ? (
          <div className="fl-empty-inline">
            <Pin size={20} />
            <p>
              No pinned instructions yet. Click any stage, component, method, or
              improvement card to pin review instructions here.
            </p>
          </div>
        ) : (
          <div className="fl-queue-list">
            <div className="fl-section-row-between">
              <span className="fl-mini-label">
                Queued Instructions ({pinnedChanges.length})
              </span>
              <button
                type="button"
                className="fl-link-btn is-danger"
                onClick={() => void onClearAll()}
              >
                Clear All
              </button>
            </div>

            {pinnedChanges.map((item, idx) => (
              <div key={item.id} className="fl-queue-card">
                <div className="fl-queue-card-top">
                  <button
                    type="button"
                    className="fl-queue-target-btn"
                    onClick={() => onFocusPinnedItem(item)}
                  >
                    <span className="fl-queue-index">{idx + 1}</span>
                    <span className="fl-queue-target-name">
                      {item.targetLabel}
                    </span>
                    <span className="fl-mini-tag">
                      {item.targetType}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="fl-icon-ghost-btn"
                    onClick={() => void onRemoveItem(item.id)}
                    title="Remove from queue"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {item.filePath && (
                  <div className="fl-queue-filepath" dir="ltr">
                    <FileCode2 size={11} />
                    <code>
                      {item.filePath}
                      {item.line ? `:${item.line}` : ""}
                    </code>
                  </div>
                )}

                <p
                  className="fl-queue-instruction"
                  dir={resolveTextDir(item.instruction, language)}
                >
                  <BilingualText
                    text={item.instruction}
                    language={language}
                  />
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="fl-drawer-action-box">
        <label className="fl-field-label">
          <span>Pull Request / Commit Title (optional)</span>
          <input
            type="text"
            dir="auto"
            value={prTitle}
            onChange={(e) => setPrTitle(e.target.value)}
            placeholder="e.g. Decouple CheckoutController idempotency & add risk tests"
            className="fl-text-input"
          />
        </label>

        <div className="fl-mode-radio-group">
          <button
            type="button"
            className={`fl-mode-option ${execMode === "pr" ? "is-active" : ""}`}
            onClick={() => setExecMode("pr")}
          >
            <GitPullRequest size={13} />
            <span>Isolated Branch &amp; Open PR</span>
          </button>

          <button
            type="button"
            className={`fl-mode-option ${
              execMode === "local" ? "is-active" : ""
            }`}
            onClick={() => setExecMode("local")}
          >
            <Wrench size={13} />
            <span>Apply to Working Tree</span>
          </button>
        </div>

        <button
          type="button"
          className="fl-btn fl-btn-primary is-full"
          disabled={pinnedChanges.length === 0 || applyingAgent}
          onClick={() => void handleRun()}
        >
          <Rocket size={14} />
          <span>
            {applyingAgent
              ? "Agent Executing Changes..."
              : execMode === "pr"
                ? `Apply ${pinnedChanges.length || ""} & Create Pull Request`
                : `Apply ${pinnedChanges.length || ""} Locally`}
          </span>
        </button>
      </div>
    </aside>
  );
}
