import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCompare,
  GitPullRequest,
  Pin,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  Sparkles,
  TerminalSquare
} from "lucide-react";
import { getUiCopy } from "../i18n";
import { parseOmniboxPreview } from "../layout";
import type { FlowLensSnapshot, UiLanguage, ViewMode } from "../types";

interface TopControlBarProps {
  snapshot: FlowLensSnapshot;
  viewMode: ViewMode;
  language: UiLanguage;
  sseConnected: boolean;
  refreshing: boolean;
  switchingTarget: boolean;
  improvementsOpen: boolean;
  queueOpen: boolean;
  onChangeViewMode: (mode: ViewMode) => void;
  onSwitchTarget: (payload: {
    input?: string;
    kind?: FlowLensSnapshot["target"]["kind"];
    branch?: string;
    base?: string;
    pr?: number | string;
  }) => Promise<void>;
  onRefresh: () => void;
  onToggleImprovements: () => void;
  onToggleQueue: () => void;
  onOpenSettings: () => void;
}

export function TopControlBar({
  snapshot,
  viewMode,
  language,
  sseConnected,
  refreshing,
  switchingTarget,
  improvementsOpen,
  queueOpen,
  onChangeViewMode,
  onSwitchTarget,
  onRefresh,
  onToggleImprovements,
  onToggleQueue,
  onOpenSettings
}: TopControlBarProps) {
  const copy = getUiCopy(language);
  const [omniboxOpen, setOmniboxOpen] = useState(false);
  const [popoverTab, setPopoverTab] = useState<"prs" | "branches">("prs");
  const [rawInput, setRawInput] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [compareBase, setCompareBase] = useState<string>("");

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOmniboxOpen((prev) => !prev);
      } else if (e.key === "Escape" && omniboxOpen) {
        setOmniboxOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [omniboxOpen]);

  useEffect(() => {
    if (omniboxOpen) {
      const hasOpenPrs = (snapshot.target.openPullRequests?.length ?? 0) > 0;
      setPopoverTab(hasOpenPrs ? "prs" : "branches");
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [omniboxOpen, snapshot.target.openPullRequests?.length]);

  useEffect(() => {
    if (!omniboxOpen) {
      return;
    }
    const onPointerDown = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setOmniboxOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [omniboxOpen]);

  const preview = useMemo(() => parseOmniboxPreview(rawInput), [rawInput]);

  const filteredBranches = useMemo(() => {
    const q = branchFilter.trim().toLowerCase();
    const list = snapshot.target.availableBranches ?? [];
    if (!q) {
      return list;
    }
    return list.filter((b) => b.name.toLowerCase().includes(q));
  }, [snapshot.target.availableBranches, branchFilter]);

  const forgeProvider = snapshot.target.forge.provider;
  const forgeLabel =
    forgeProvider === "azdo"
      ? "Azure DevOps"
      : forgeProvider === "github"
        ? "GitHub"
        : "Local Git";

  const targetModeBadge = useMemo(() => {
    const t = snapshot.target;
    if (t.kind === "pr" && t.prMetadata?.number) {
      return `PR #${t.prMetadata.number}`;
    }
    if (t.kind === "compare") {
      return `${t.baseRef || t.defaultBranch}...${t.headRef}`;
    }
    if (t.kind === "branch") {
      return t.branchName || t.currentBranch;
    }
    return "Working Tree";
  }, [snapshot.target]);

  const externalTargetUrl =
    snapshot.target.prMetadata?.url || snapshot.target.forge.webUrl || "";

  const handleOmniboxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return;
    }
    await onSwitchTarget({ input: trimmed });
    setRawInput("");
    setOmniboxOpen(false);
  };

  const handleSelectBranch = async (branchName: string) => {
    if (compareBase && compareBase !== branchName) {
      await onSwitchTarget({
        kind: "compare",
        base: compareBase,
        branch: branchName,
        input: `${compareBase}...${branchName}`
      });
    } else {
      await onSwitchTarget({
        kind: "branch",
        branch: branchName,
        input: branchName
      });
    }
    setOmniboxOpen(false);
  };

  const handleSelectPr = async (prUrl: string, prNumber: number) => {
    await onSwitchTarget({
      kind: "pr",
      pr: prNumber,
      input: prUrl || String(prNumber)
    });
    setOmniboxOpen(false);
  };

  const handleSelectWorkingTree = async () => {
    await onSwitchTarget({ kind: "working", input: "." });
    setOmniboxOpen(false);
  };

  const improvementsCount = snapshot.improvements?.length ?? 0;
  const pinnedCount = snapshot.pinnedChanges?.length ?? 0;
  const diffFocusCount =
    snapshot.stats.blastRadiusNodes ||
    snapshot.stats.addedNodes +
      snapshot.stats.modifiedNodes +
      snapshot.stats.removedNodes;

  return (
    <header className="fl-topbar">
      {/* Zone 1: Brand + Calm Unified Target Omnibox */}
      <div className="fl-topbar-left" ref={popoverRef}>
        <div className="fl-brand">
          <div className="fl-brand-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <defs>
                <linearGradient id="flLogoGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a855f7" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
              <path
                d="M5 7h6a3 3 0 0 1 3 3v4a3 3 0 0 0 3 3h2"
                stroke="url(#flLogoGrad)"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="5" cy="7" r="2.3" fill="#10b981" />
              <circle cx="19" cy="17" r="2.3" fill="#a855f7" />
            </svg>
          </div>
          <span className="fl-brand-name">FlowLens</span>
        </div>

        <div className="fl-target-bar-group">
          <button
            type="button"
            className={`fl-target-trigger ${omniboxOpen ? "is-open" : ""}`}
            onClick={() => setOmniboxOpen((v) => !v)}
            disabled={switchingTarget}
            title="Switch PR, Branch, Compare Range, or Repository (Ctrl+K)"
          >
            <span className={`fl-forge-pill is-${forgeProvider}`}>
              {forgeLabel}
            </span>
            <span className="fl-target-repo">{snapshot.target.repoName}</span>
            <span className="fl-target-sep">/</span>
            <span className="fl-target-mode-badge">
              {snapshot.target.kind === "pr" ? (
                <GitPullRequest size={12} />
              ) : snapshot.target.kind === "compare" ? (
                <GitCompare size={12} />
              ) : (
                <GitBranch size={12} />
              )}
              <span>{switchingTarget ? "Loading..." : targetModeBadge}</span>
            </span>
            <kbd className="fl-kbd-hint">⌘K</kbd>
            <ChevronDown size={13} className="fl-target-chevron" />
          </button>

          {externalTargetUrl && (
            <a
              href={externalTargetUrl}
              target="_blank"
              rel="noreferrer"
              className="fl-external-target-link"
              title={
                snapshot.target.kind === "pr"
                  ? `Open ${targetModeBadge} in ${forgeLabel}`
                  : `Open repository on ${forgeLabel}`
              }
            >
              <ExternalLink size={13} />
            </a>
          )}
        </div>

        {omniboxOpen && (
          <div className="fl-omnibox-popover" role="dialog" aria-label="Target Switcher">
            <form onSubmit={handleOmniboxSubmit} className="fl-omnibox-form">
              <Search size={15} className="fl-omnibox-search-icon" />
              <input
                ref={inputRef}
                type="text"
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder="Paste GitHub or Azure DevOps PR URL, branch, base...head, or repo path..."
                className="fl-omnibox-input"
              />
              {rawInput.trim().length > 0 && (
                <span className="fl-omnibox-preview-pill">{preview.badge}</span>
              )}
              <button
                type="submit"
                className="fl-btn fl-btn-primary fl-btn-sm"
                disabled={!rawInput.trim() || switchingTarget}
              >
                Load
              </button>
            </form>

            {rawInput.trim().length > 0 && (
              <div className="fl-omnibox-hint-bar">
                <span>Detected:</span>
                <strong>{preview.badge}</strong>
                <span>— {preview.detail}</span>
              </div>
            )}

            <div className="fl-omnibox-subbar">
              <div className="fl-omnibox-tabs">
                <button
                  type="button"
                  className={`fl-omnibox-tab ${
                    popoverTab === "prs" ? "is-active" : ""
                  }`}
                  onClick={() => setPopoverTab("prs")}
                >
                  <GitPullRequest size={13} />
                  <span>
                    Open PRs ({snapshot.target.openPullRequests?.length ?? 0})
                  </span>
                </button>
                <button
                  type="button"
                  className={`fl-omnibox-tab ${
                    popoverTab === "branches" ? "is-active" : ""
                  }`}
                  onClick={() => setPopoverTab("branches")}
                >
                  <GitBranch size={13} />
                  <span>
                    Branches &amp; Compare (
                    {snapshot.target.availableBranches?.length ?? 0})
                  </span>
                </button>
              </div>

              <button
                type="button"
                className={`fl-working-tree-btn ${
                  snapshot.target.kind === "working" ? "is-current" : ""
                }`}
                onClick={handleSelectWorkingTree}
              >
                <TerminalSquare size={12} />
                <span>Working Tree</span>
              </button>
            </div>

            {popoverTab === "prs" ? (
              <div className="fl-omnibox-list">
                {(snapshot.target.openPullRequests?.length ?? 0) === 0 ? (
                  <div className="fl-omnibox-empty">
                    <GitPullRequest size={18} />
                    <p>
                      No open pull requests detected automatically — paste any
                      GitHub or Azure DevOps PR URL above to inspect it live.
                    </p>
                  </div>
                ) : (
                  snapshot.target.openPullRequests.map((pr) => {
                    const isActivePr =
                      snapshot.target.kind === "pr" &&
                      snapshot.target.prMetadata?.number === pr.number;
                    return (
                      <div
                        key={pr.number}
                        className={`fl-omnibox-item ${
                          isActivePr ? "is-active" : ""
                        }`}
                        onClick={() => void handleSelectPr(pr.url, pr.number)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            void handleSelectPr(pr.url, pr.number);
                          }
                        }}
                      >
                        <div className="fl-omnibox-item-main">
                          <span className="fl-pr-num">#{pr.number}</span>
                          <span className="fl-pr-title">{pr.title}</span>
                        </div>
                        <div className="fl-omnibox-item-meta">
                          <code>
                            {pr.headRefName} → {pr.baseRefName}
                          </code>
                          {typeof pr.additions === "number" && (
                            <span className="fl-stat-added">
                              +{pr.additions}
                            </span>
                          )}
                          {typeof pr.deletions === "number" && (
                            <span className="fl-stat-removed">
                              −{pr.deletions}
                            </span>
                          )}
                          {pr.url && (
                            <a
                              href={pr.url}
                              target="_blank"
                              rel="noreferrer"
                              className="fl-pr-ext"
                              onClick={(e) => e.stopPropagation()}
                              title="Open PR in browser"
                            >
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="fl-omnibox-branches-pane">
                <div className="fl-branch-compare-controls">
                  <div className="fl-branch-filter-wrap">
                    <Search size={12} />
                    <input
                      type="text"
                      value={branchFilter}
                      onChange={(e) => setBranchFilter(e.target.value)}
                      placeholder="Filter branches..."
                      className="fl-branch-filter-input"
                    />
                  </div>

                  <label className="fl-compare-base-select-wrap">
                    <span>Base:</span>
                    <select
                      value={compareBase}
                      onChange={(e) => setCompareBase(e.target.value)}
                      className="fl-select-compact"
                    >
                      <option value="">None (single branch)</option>
                      {(snapshot.target.availableBranches ?? []).map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                          {b.isDefault ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="fl-omnibox-list">
                  {filteredBranches.length === 0 ? (
                    <div className="fl-omnibox-empty">
                      <FolderGit2 size={18} />
                      <p>No branches matching filter.</p>
                    </div>
                  ) : (
                    filteredBranches.map((b) => (
                      <button
                        key={`${b.isRemote ? "remote" : "local"}-${b.name}`}
                        type="button"
                        className={`fl-omnibox-branch-row ${
                          b.isCurrent ? "is-current" : ""
                        }`}
                        onClick={() => void handleSelectBranch(b.name)}
                      >
                        <div className="fl-branch-row-left">
                          <GitBranch size={13} />
                          <span className="fl-branch-name">
                            {compareBase && compareBase !== b.name
                              ? `${compareBase} ... ${b.name}`
                              : b.name}
                          </span>
                        </div>
                        <div className="fl-branch-row-badges">
                          {b.isDefault && (
                            <span className="fl-mini-tag">default</span>
                          )}
                          {b.isCurrent && (
                            <span className="fl-mini-tag is-emerald">
                              current
                            </span>
                          )}
                          {b.isRemote && (
                            <span className="fl-mini-tag">remote</span>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Zone 2: Primary View Mode Segmented Switcher */}
      <nav className="fl-view-segmented" aria-label="Primary View Modes">
        <button
          type="button"
          className={`fl-seg-btn ${viewMode === "main-flow" ? "is-active" : ""}`}
          onClick={() => onChangeViewMode("main-flow")}
        >
          <span>{copy.mainFlow}</span>
          <span className="fl-seg-count">
            {snapshot.mainFlow?.stages?.length ?? 0}
          </span>
        </button>

        <button
          type="button"
          className={`fl-seg-btn ${
            viewMode === "architecture" ? "is-active" : ""
          }`}
          onClick={() => onChangeViewMode("architecture")}
        >
          <span>{copy.architecture}</span>
          <span className="fl-seg-count">{snapshot.stats.totalNodes}</span>
        </button>

        <button
          type="button"
          className={`fl-seg-btn ${
            viewMode === "blast-radius" ? "is-active" : ""
          }`}
          onClick={() => onChangeViewMode("blast-radius")}
        >
          <span>{copy.diffFocus}</span>
          {diffFocusCount > 0 && (
            <span className="fl-seg-count is-amber">{diffFocusCount}</span>
          )}
        </button>
      </nav>

      {/* Zone 3: Calm Action Pills & Status */}
      <div className="fl-topbar-right">
        <button
          type="button"
          className={`fl-action-pill is-violet ${
            improvementsOpen ? "is-active" : ""
          }`}
          onClick={onToggleImprovements}
          title="Toggle Proactive Improvement Recommendations"
        >
          <Sparkles size={13} />
          <span>{copy.improvements}</span>
          <span className="fl-pill-counter is-violet">{improvementsCount}</span>
        </button>

        <button
          type="button"
          className={`fl-action-pill is-queue ${queueOpen ? "is-active" : ""} ${
            pinnedCount > 0 ? "has-items" : ""
          }`}
          onClick={onToggleQueue}
          title="Open Pinned Change Queue & Run Agent / Create PR"
        >
          {pinnedCount > 0 ? <Rocket size={13} /> : <Pin size={13} />}
          <span>{pinnedCount > 0 ? copy.createPr : copy.changesQueue}</span>
          <span className="fl-pill-counter">{pinnedCount}</span>
        </button>

        <div className="fl-status-cluster">
          <span
            className={`fl-live-indicator ${
              sseConnected ? "is-online" : "is-offline"
            }`}
            title={
              sseConnected
                ? "Live SSE event stream connected"
                : "Reconnecting to live stream..."
            }
          >
            <span className="fl-live-dot" />
            <span>{copy.live}</span>
          </span>

          <button
            type="button"
            className="fl-icon-btn"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh snapshot (/api/refresh)"
            aria-label="Refresh snapshot"
          >
            <RefreshCw size={14} className={refreshing ? "fl-spin" : ""} />
          </button>

          <button
            type="button"
            className="fl-icon-btn"
            onClick={onOpenSettings}
            title="Open FlowLens Settings"
            aria-label="Open Settings"
          >
            <Settings size={15} />
          </button>
        </div>
      </div>
    </header>
  );
}
