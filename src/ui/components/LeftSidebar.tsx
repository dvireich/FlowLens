import { useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  ChevronDown,
  ChevronUp,
  Code2,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCompare,
  GitMerge,
  GitPullRequest,
  Layers,
  Microscope,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  RefreshCw,
  Rocket,
  Route,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Wrench,
  Workflow,
  X
} from "lucide-react";
import { parseOmniboxPreview, resolveSnapshotScenarios } from "../layout";
import type {
  FlowLensSnapshot,
  UiLanguage,
  WorkspaceLens,
  ZoomRung
} from "../types";

export interface LeftSidebarProps {
  snapshot: FlowLensSnapshot;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  lens: WorkspaceLens;
  onChangeLens: (lens: WorkspaceLens) => void;
  activeRung: ZoomRung;
  zoomPercent: number;
  onSelectRung: (rung: ZoomRung) => void;
  activeScenarioId: string | null;
  onlyChanged: boolean;
  onToggleOnlyChanged: (onlyChanged: boolean) => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  sseConnected: boolean;
  refreshing: boolean;
  switchingTarget: boolean;
  improvementsOpen: boolean;
  queueOpen: boolean;
  language: UiLanguage;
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
  onOpenBuildComposer?: () => void;
  onMergePullRequest?: (
    mergeMethod: "squash" | "merge" | "rebase"
  ) => Promise<void>;
}

export function LeftSidebar({
  snapshot,
  collapsed,
  onToggleCollapsed,
  lens,
  onChangeLens,
  activeRung,
  zoomPercent,
  onSelectRung,
  activeScenarioId,
  onlyChanged,
  onToggleOnlyChanged,
  searchQuery,
  onChangeSearchQuery,
  sseConnected,
  refreshing,
  switchingTarget,
  improvementsOpen,
  queueOpen,
  onSwitchTarget,
  onRefresh,
  onToggleImprovements,
  onToggleQueue,
  onOpenSettings,
  onOpenBuildComposer,
  onMergePullRequest
}: LeftSidebarProps) {
  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(true);
  const [popoverTab, setPopoverTab] = useState<"prs" | "branches">("branches");
  const [rawInput, setRawInput] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [compareBase, setCompareBase] = useState<string>("");
  const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);
  const [mergeMethod, setMergeMethod] = useState<
    "squash" | "merge" | "rebase"
  >("squash");
  const [mergingPr, setMergingPr] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (collapsed) {
          onToggleCollapsed();
        }
        setTargetPickerOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        onToggleCollapsed();
      } else if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        if (collapsed) {
          onToggleCollapsed();
        }
        window.setTimeout(() => searchRef.current?.focus(), 20);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [collapsed, onToggleCollapsed]);

  useEffect(() => {
    if (targetPickerOpen) {
      const hasPrs = (snapshot.target.openPullRequests?.length ?? 0) > 0;
      setPopoverTab(hasPrs ? "prs" : "branches");
      window.setTimeout(() => inputRef.current?.focus(), 25);
    }
  }, [targetPickerOpen, snapshot.target.openPullRequests?.length]);

  const preview = useMemo(() => parseOmniboxPreview(rawInput), [rawInput]);

  const filteredBranches = useMemo(() => {
    const q = branchFilter.trim().toLowerCase();
    const list = snapshot.target.availableBranches ?? [];
    return q ? list.filter((b) => b.name.toLowerCase().includes(q)) : list;
  }, [snapshot.target.availableBranches, branchFilter]);

  const forgeProvider = snapshot.target.forge.provider;
  const forgeLabel =
    forgeProvider === "azdo"
      ? "Azure DevOps"
      : forgeProvider === "github"
        ? "GitHub"
        : "Local Git";

  const targetModeText = useMemo(() => {
    const t = snapshot.target;
    if (t.kind === "pr" && t.prMetadata?.number) {
      return `PR #${t.prMetadata.number} · ${t.prMetadata.title || t.headRef}`;
    }
    if (t.kind === "compare") {
      return `${t.baseRef || t.defaultBranch} ← ${t.branchName || t.headRef}`;
    }
    if (t.kind === "branch") {
      return `Branch: ${t.branchName || t.currentBranch}`;
    }
    return `Working Tree (${t.currentBranch})`;
  }, [snapshot.target]);

  const externalUrl =
    snapshot.target.prMetadata?.url || snapshot.target.forge.webUrl || "";
  const improvementsCount = snapshot.improvements?.length ?? 0;
  const pinnedCount = snapshot.pinnedChanges?.length ?? 0;
  const changedCount =
    snapshot.stats.blastRadiusNodes ||
    snapshot.stats.addedNodes +
      snapshot.stats.modifiedNodes +
      snapshot.stats.removedNodes;
  const subFlowsCount = snapshot.mainFlow?.subFlows?.length ?? 0;
  const scenarios = useMemo(
    () => resolveSnapshotScenarios(snapshot),
    [snapshot]
  );
  const activeScenario = useMemo(
    () =>
      scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0] ?? null,
    [scenarios, activeScenarioId]
  );

  const rung1Count =
    lens === "scenarios"
      ? scenarios.length
      : snapshot.mainFlow?.stages?.length ?? 0;
  const rung2Count =
    lens === "scenarios"
      ? activeScenario?.steps.length ?? 0
      : subFlowsCount || snapshot.mainFlow?.stages?.length || 0;
  const rung3Count =
    lens === "scenarios"
      ? activeScenario?.decisionsCount ?? 0
      : snapshot.stats.totalNodes;

  const handleOmniboxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    await onSwitchTarget({ input: trimmed });
    setRawInput("");
    setTargetPickerOpen(false);
  };

  if (collapsed) {
    return (
      <aside className="fl-left-sidebar is-collapsed" aria-label="FlowLens Controls">
        <div className="fl-rail-top">
          <button
            type="button"
            className="fl-rail-btn is-brand"
            onClick={onToggleCollapsed}
            title="Expand FlowLens Sidebar (Ctrl+B)"
            aria-label="Expand Sidebar"
          >
            <PanelLeftOpen size={16} />
          </button>

          <button
            type="button"
            className="fl-rail-btn"
            onClick={() =>
              onChangeLens(lens === "scenarios" ? "system-map" : "scenarios")
            }
            title={
              lens === "scenarios"
                ? "Lens: End-to-End Flows (click for System Map)"
                : "Lens: System Map (click for End-to-End Flows)"
            }
            aria-label="Toggle Workspace Lens"
          >
            {lens === "scenarios" ? <Route size={16} /> : <Network size={16} />}
          </button>

          <div className="fl-rail-divider" />

          <button
            type="button"
            className={`fl-rail-btn ${activeRung === 1 ? "is-active" : ""}`}
            onClick={() => onSelectRung(1)}
            title="Overview — End-to-End Flows"
            aria-label="Overview"
          >
            <Compass size={16} />
          </button>

          <button
            type="button"
            className={`fl-rail-btn ${activeRung === 2 ? "is-active" : ""}`}
            onClick={() => onSelectRung(2)}
            title="Flow — Step-by-Step Execution"
            aria-label="Flow"
          >
            <Workflow size={16} />
          </button>

          <button
            type="button"
            className={`fl-rail-btn ${activeRung === 3 ? "is-active" : ""}`}
            onClick={() => onSelectRung(3)}
            title="Design — Rules, Collaborators & Data"
            aria-label="Design"
          >
            <ShieldCheck size={16} />
          </button>

          <button
            type="button"
            className={`fl-rail-btn ${activeRung === 4 ? "is-active" : ""}`}
            onClick={() => onSelectRung(4)}
            title="Code — Exact Source & Diff"
            aria-label="Code"
          >
            <Microscope size={16} />
          </button>

          <div className="fl-rail-divider" />

          <button
            type="button"
            className={`fl-rail-btn is-violet ${
              improvementsOpen ? "is-active" : ""
            }`}
            onClick={onToggleImprovements}
            title={`Improvements (${improvementsCount})`}
            aria-label="Open Improvements"
          >
            <Sparkles size={16} />
            {improvementsCount > 0 && (
              <span className="fl-rail-badge is-violet">{improvementsCount}</span>
            )}
          </button>

          <button
            type="button"
            className={`fl-rail-btn ${queueOpen ? "is-active" : ""}`}
            onClick={onToggleQueue}
            title={`Change Queue (${pinnedCount})`}
            aria-label="Open Change Queue"
          >
            {pinnedCount > 0 ? <Rocket size={16} /> : <Pin size={16} />}
            {pinnedCount > 0 && (
              <span className="fl-rail-badge">{pinnedCount}</span>
            )}
          </button>
        </div>

        <div className="fl-rail-bottom">
          <span
            className={`fl-rail-live-dot ${
              sseConnected ? "is-online" : "is-offline"
            }`}
            title={sseConnected ? "Live SSE Connected" : "Offline"}
          />
          <button
            type="button"
            className="fl-rail-btn"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh Snapshot"
            aria-label="Refresh snapshot"
          >
            <RefreshCw size={15} className={refreshing ? "fl-spin" : ""} />
          </button>
          <button
            type="button"
            className="fl-rail-btn"
            onClick={onOpenSettings}
            title="Open FlowLens Settings"
            aria-label="Open Settings"
          >
            <Settings size={15} />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="fl-left-sidebar" aria-label="FlowLens Control Panel">
      {/* 1. Brand Header + Live Status + Collapse Button */}
      <div className="fl-sidebar-header">
        <div className="fl-brand">
          <div className="fl-brand-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <defs>
                <linearGradient id="flLogoSide" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a855f7" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
              <path
                d="M5 7h6a3 3 0 0 1 3 3v4a3 3 0 0 0 3 3h2"
                stroke="url(#flLogoSide)"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="5" cy="7" r="2.3" fill="#10b981" />
              <circle cx="19" cy="17" r="2.3" fill="#a855f7" />
            </svg>
          </div>
          <span className="fl-brand-name">FlowLens</span>
          <span
            className={`fl-live-indicator ${
              sseConnected ? "is-online" : "is-offline"
            }`}
          >
            <span className="fl-live-dot" />
            <span>Live</span>
          </span>
        </div>

        <button
          type="button"
          className="fl-icon-ghost-btn"
          onClick={onToggleCollapsed}
          title="Collapse Sidebar (Ctrl+B)"
          aria-label="Collapse Sidebar"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      <div className="fl-sidebar-scroll">
        {/* 2. Target Card (Full Untruncated Repo, Branch & PR Switcher) */}
        <section className="fl-sidebar-section">
          <div className="fl-sidebar-label-row">
            <span className="fl-sidebar-eyebrow">Target Repository</span>
            {externalUrl && (
              <a
                href={externalUrl}
                target="_blank"
                rel="noreferrer"
                className="fl-sidebar-ext-link"
                title={`Open in ${forgeLabel}`}
              >
                <span>{forgeLabel}</span>
                <ExternalLink size={11} />
              </a>
            )}
          </div>

          <button
            type="button"
            className={`fl-sidebar-target-card ${
              targetPickerOpen ? "is-open" : ""
            }`}
            onClick={() => setTargetPickerOpen((v) => !v)}
            disabled={switchingTarget}
          >
            <div className="fl-sidebar-target-top">
              <span className={`fl-forge-pill is-${forgeProvider}`}>
                {forgeLabel}
              </span>
              <span className="fl-sidebar-repo-name">
                {snapshot.target.repoName}
              </span>
              <kbd className="fl-kbd-hint">⌘K</kbd>
            </div>
            <div className="fl-sidebar-target-sub">
              {snapshot.target.kind === "pr" ? (
                <GitPullRequest size={12} />
              ) : snapshot.target.kind === "compare" ? (
                <GitCompare size={12} />
              ) : (
                <GitBranch size={12} />
              )}
              <span>{switchingTarget ? "Switching target..." : targetModeText}</span>
              <ChevronDown size={13} className="fl-sidebar-target-chevron" />
            </div>
          </button>

          {snapshot.target.kind === "pr" && snapshot.target.prMetadata && (
            <div className="fl-pr-ship-bar">
              <div className="fl-pr-ship-actions">
                {snapshot.target.prMetadata.url && (
                  <a
                    href={snapshot.target.prMetadata.url}
                    target="_blank"
                    rel="noreferrer"
                    className="fl-pr-action-chip"
                  >
                    <span>Open PR</span>
                    <ExternalLink size={11} />
                  </a>
                )}
                {onOpenBuildComposer && (
                  <button
                    type="button"
                    className="fl-pr-action-chip"
                    onClick={onOpenBuildComposer}
                  >
                    <Wrench size={11} />
                    <span>Update PR</span>
                  </button>
                )}
                {onMergePullRequest &&
                  snapshot.target.prMetadata.state !== "MERGED" &&
                  snapshot.target.prMetadata.state !== "COMPLETED" && (
                    <button
                      type="button"
                      className="fl-pr-action-chip is-merge"
                      onClick={() => setMergeConfirmOpen((v) => !v)}
                    >
                      <GitMerge size={11} />
                      <span>Merge PR</span>
                    </button>
                  )}
              </div>

              {mergeConfirmOpen && onMergePullRequest && (
                <div className="fl-pr-merge-confirm" role="region" aria-label="Confirm Pull Request Merge">
                  <p className="fl-pr-merge-title">
                    Merge PR #{snapshot.target.prMetadata.number} into{" "}
                    <code>{snapshot.target.prMetadata.baseRefName}</code>?
                  </p>
                  <div className="fl-pr-merge-controls">
                    <select
                      value={mergeMethod}
                      onChange={(e) =>
                        setMergeMethod(
                          e.target.value as "squash" | "merge" | "rebase"
                        )
                      }
                      className="fl-select-compact"
                      aria-label="Merge strategy"
                    >
                      <option value="squash">Squash &amp; merge</option>
                      <option value="merge">Merge commit</option>
                      <option value="rebase">Rebase &amp; merge</option>
                    </select>
                    <button
                      type="button"
                      className="fl-btn fl-btn-primary fl-btn-sm"
                      disabled={mergingPr}
                      onClick={async () => {
                        setMergingPr(true);
                        try {
                          await onMergePullRequest(mergeMethod);
                          setMergeConfirmOpen(false);
                        } finally {
                          setMergingPr(false);
                        }
                      }}
                    >
                      {mergingPr ? "Merging..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      className="fl-btn fl-btn-secondary fl-btn-sm"
                      disabled={mergingPr}
                      onClick={() => setMergeConfirmOpen(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {targetPickerOpen && (
            <div className="fl-sidebar-target-drawer" role="dialog" aria-label="Target Switcher">
              <form onSubmit={handleOmniboxSubmit} className="fl-sidebar-omni-form">
                <input
                  ref={inputRef}
                  type="text"
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder="Paste GitHub/ADO PR URL, branch, base...head..."
                  className="fl-sidebar-omni-input"
                />
                <button
                  type="submit"
                  className="fl-btn fl-btn-primary fl-btn-sm"
                  disabled={!rawInput.trim() || switchingTarget}
                >
                  Load
                </button>
              </form>
              {rawInput.trim().length > 0 && (
                <div className="fl-sidebar-omni-hint">
                  <strong>{preview.badge}:</strong> {preview.detail}
                </div>
              )}

              <div className="fl-sidebar-omni-tabs">
                <button
                  type="button"
                  className={`fl-omnibox-tab ${
                    popoverTab === "prs" ? "is-active" : ""
                  }`}
                  onClick={() => setPopoverTab("prs")}
                >
                  PRs ({snapshot.target.openPullRequests?.length ?? 0})
                </button>
                <button
                  type="button"
                  className={`fl-omnibox-tab ${
                    popoverTab === "branches" ? "is-active" : ""
                  }`}
                  onClick={() => setPopoverTab("branches")}
                >
                  Branches ({snapshot.target.availableBranches?.length ?? 0})
                </button>
                <button
                  type="button"
                  className="fl-omnibox-tab"
                  onClick={() => {
                    void onSwitchTarget({ kind: "working", input: "." });
                    setTargetPickerOpen(false);
                  }}
                  title="Switch to Working Tree"
                >
                  <TerminalSquare size={11} />
                  <span>Working</span>
                </button>
              </div>

              {popoverTab === "prs" ? (
                <div className="fl-sidebar-omni-list">
                  {(snapshot.target.openPullRequests?.length ?? 0) === 0 ? (
                    <p className="fl-sidebar-omni-empty">
                      No open PRs listed — paste any GitHub or Azure DevOps PR URL above.
                    </p>
                  ) : (
                    snapshot.target.openPullRequests.map((pr) => (
                      <button
                        key={pr.number}
                        type="button"
                        className="fl-sidebar-omni-row"
                        onClick={() => {
                          void onSwitchTarget({
                            kind: "pr",
                            pr: pr.number,
                            input: pr.url || String(pr.number)
                          });
                          setTargetPickerOpen(false);
                        }}
                      >
                        <span className="fl-pr-num">#{pr.number}</span>
                        <span className="fl-sidebar-omni-row-text">{pr.title}</span>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div className="fl-sidebar-omni-list">
                  <div className="fl-sidebar-compare-row">
                    <span>Base:</span>
                    <select
                      value={compareBase}
                      onChange={(e) => setCompareBase(e.target.value)}
                      className="fl-select-compact"
                    >
                      <option value="">Single branch</option>
                      {(snapshot.target.availableBranches ?? []).map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    placeholder="Filter branches..."
                    className="fl-sidebar-branch-filter"
                  />
                  {filteredBranches.length === 0 ? (
                    <p className="fl-sidebar-omni-empty">
                      <FolderGit2 size={14} /> No matching branches.
                    </p>
                  ) : (
                    filteredBranches.slice(0, 15).map((b) => (
                      <button
                        key={`${b.isRemote ? "r" : "l"}-${b.name}`}
                        type="button"
                        className="fl-sidebar-omni-row"
                        onClick={() => {
                          if (compareBase && compareBase !== b.name) {
                            void onSwitchTarget({
                              kind: "compare",
                              base: compareBase,
                              branch: b.name,
                              input: `${compareBase}...${b.name}`
                            });
                          } else {
                            void onSwitchTarget({
                              kind: "branch",
                              branch: b.name,
                              input: b.name
                            });
                          }
                          setTargetPickerOpen(false);
                        }}
                      >
                        <GitBranch size={12} />
                        <span className="fl-sidebar-omni-row-text">{b.name}</span>
                        {b.isCurrent && (
                          <span className="fl-mini-tag is-emerald">head</span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. Lens Switcher + Zero-Jargon Zoom Ladder */}
        <section className="fl-sidebar-section">
          <div className="fl-sidebar-label-row">
            <span className="fl-sidebar-eyebrow">Zoom Depth</span>
            <span className="fl-zoom-pct-badge">
              {activeRung === 4 ? "CODE" : `${zoomPercent}%`}
            </span>
          </div>

          <div
            className="fl-sidebar-lens-pills"
            role="tablist"
            aria-label="Workspace Lens"
          >
            <button
              type="button"
              role="tab"
              aria-selected={lens === "scenarios"}
              className={`fl-lens-pill ${
                lens === "scenarios" ? "is-active" : ""
              }`}
              onClick={() => onChangeLens("scenarios")}
            >
              <Route size={12} />
              <span>End-to-End Flows</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={lens === "system-map"}
              className={`fl-lens-pill ${
                lens === "system-map" ? "is-active" : ""
              }`}
              onClick={() => onChangeLens("system-map")}
            >
              <Layers size={12} />
              <span>System Map</span>
            </button>
          </div>

          <div
            className="fl-zoom-ladder"
            role="group"
            aria-label="Zoom Depth"
          >
            <button
              type="button"
              className={`fl-zoom-step ${activeRung === 1 ? "is-active" : ""}`}
              onClick={() => onSelectRung(1)}
            >
              <Compass size={14} />
              <div className="fl-zoom-step-copy">
                <span className="fl-zoom-step-title">Overview</span>
                <span className="fl-zoom-step-sub">
                  End-to-end system flows
                </span>
              </div>
              <span className="fl-seg-count">{rung1Count}</span>
            </button>

            <button
              type="button"
              className={`fl-zoom-step ${activeRung === 2 ? "is-active" : ""}`}
              onClick={() => onSelectRung(2)}
            >
              <Workflow size={14} />
              <div className="fl-zoom-step-copy">
                <span className="fl-zoom-step-title">Flow</span>
                <span className="fl-zoom-step-sub">
                  Step-by-step execution
                </span>
              </div>
              {rung2Count > 0 && (
                <span className="fl-seg-count">{rung2Count}</span>
              )}
            </button>

            <button
              type="button"
              className={`fl-zoom-step ${activeRung === 3 ? "is-active" : ""}`}
              onClick={() => onSelectRung(3)}
            >
              <ShieldCheck size={14} />
              <div className="fl-zoom-step-copy">
                <span className="fl-zoom-step-title">Design</span>
                <span className="fl-zoom-step-sub">
                  Rules, collaborators &amp; data shapes
                </span>
              </div>
              <span className="fl-seg-count">{rung3Count}</span>
            </button>

            <button
              type="button"
              className={`fl-zoom-step ${activeRung === 4 ? "is-active" : ""}`}
              onClick={() => onSelectRung(4)}
            >
              <Code2 size={14} />
              <div className="fl-zoom-step-copy">
                <span className="fl-zoom-step-title">Code</span>
                <span className="fl-zoom-step-sub">
                  Exact source &amp; diff
                </span>
              </div>
            </button>
          </div>
        </section>

        {/* 4. Search & Diff Scope Filter */}
        <section className="fl-sidebar-section">
          <div className="fl-sidebar-label-row">
            <span className="fl-sidebar-eyebrow">Scope &amp; Filter</span>
          </div>

          <div className="fl-sidebar-scope-pills">
            <button
              type="button"
              className={`fl-scope-pill ${!onlyChanged ? "is-active" : ""}`}
              onClick={() => onToggleOnlyChanged(false)}
            >
              <span>All Elements</span>
            </button>
            <button
              type="button"
              className={`fl-scope-pill is-diff ${
                onlyChanged ? "is-active" : ""
              }`}
              onClick={() => onToggleOnlyChanged(true)}
            >
              <span>Changed Only</span>
              {changedCount > 0 && (
                <span className="fl-seg-count is-amber">{changedCount}</span>
              )}
            </button>
          </div>

          <div className="fl-sidebar-search">
            <Search size={13} className="fl-search-icon" />
            <input
              ref={searchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder="Filter flows & components... (/)"
              className="fl-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                className="fl-pill-clear-btn"
                onClick={() => onChangeSearchQuery("")}
                aria-label="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </section>

        {/* 5. Improvements & Agent Change Queue */}
        <section className="fl-sidebar-section">
          <div className="fl-sidebar-label-row">
            <span className="fl-sidebar-eyebrow">Review &amp; Agent Actions</span>
          </div>

          <div className="fl-sidebar-actions-stack">
            <button
              type="button"
              className={`fl-sidebar-action-btn is-violet ${
                improvementsOpen ? "is-active" : ""
              }`}
              onClick={onToggleImprovements}
            >
              <Sparkles size={14} />
              <span>Improvements</span>
              <span className="fl-pill-counter is-violet">
                {improvementsCount}
              </span>
            </button>

            <button
              type="button"
              className={`fl-sidebar-action-btn is-queue ${
                queueOpen ? "is-active" : ""
              } ${pinnedCount > 0 ? "has-items" : ""}`}
              onClick={onToggleQueue}
            >
              {pinnedCount > 0 ? <Rocket size={14} /> : <Pin size={14} />}
              <span>
                {pinnedCount > 0 ? "Apply & Create PR" : "Change Queue"}
              </span>
              <span className="fl-pill-counter">{pinnedCount}</span>
            </button>
          </div>
        </section>

        {/* 6. System Overview Summary */}
        {snapshot.mainFlow?.narrative && (
          <section className="fl-sidebar-section">
            <button
              type="button"
              className="fl-sidebar-overview-toggle"
              onClick={() => setOverviewOpen((v) => !v)}
            >
              <span className="fl-sidebar-eyebrow">System Summary</span>
              {overviewOpen ? (
                <ChevronUp size={13} />
              ) : (
                <ChevronDown size={13} />
              )}
            </button>
            {overviewOpen && (
              <p className="fl-sidebar-narrative-text">
                {snapshot.mainFlow.narrative}
              </p>
            )}
          </section>
        )}
      </div>

      {/* Pinned Footer */}
      <div className="fl-sidebar-footer">
        <button
          type="button"
          className="fl-sidebar-footer-btn"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh snapshot"
        >
          <RefreshCw size={14} className={refreshing ? "fl-spin" : ""} />
          <span>Refresh</span>
        </button>

        <button
          type="button"
          className="fl-sidebar-footer-btn"
          onClick={onOpenSettings}
          aria-label="Open Settings"
        >
          <Settings size={14} />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
}
