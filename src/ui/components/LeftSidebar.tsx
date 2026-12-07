import { useEffect, useMemo, useRef, useState } from "react";
import {
  Boxes,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Compass,
  CornerDownRight,
  Cpu,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCompare,
  GitMerge,
  GitPullRequest,
  Globe,
  Layers,
  MousePointerClick,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Radio,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Terminal,
  TerminalSquare,
  Workflow,
  Wrench,
  X,
  Zap
} from "lucide-react";
import {
  computeEffectiveFlowCoverage,
  parseOmniboxPreview,
  resolveSnapshotScenarios,
  sanitizePlainTextLabel
} from "../layout";
import type {
  AuthStatusPayload,
  ExplorerView,
  FlowLensSnapshot,
  FlowScenario,
  TriggerKind,
  UiLanguage
} from "../types";
import { AccountMenu } from "./AccountMenu";
import { ConceptText } from "./ConceptText";

export interface LeftSidebarProps {
  snapshot: FlowLensSnapshot;
  authStatus: AuthStatusPayload | null;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  view: ExplorerView;
  expandedFlowIds?: ReadonlySet<string>;
  onChangeView: (view: ExplorerView) => void;
  activeScenarioId: string | null;
  activeStepId: string | null;
  onSelectScenario: (scenarioId: string) => void;
  onSelectStep: (scenarioId: string, stepId: string) => void;
  onOpenStepCode: (scenarioId: string, stepId: string) => void;
  onFocusUnreached?: () => void;
  onSelectNode?: (nodeId: string) => void;
  onOpenNodeCode?: (nodeId: string) => void;
  selectedSubsystemId: string | null;
  onSelectSubsystem: (subsystemId: string | null) => void;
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
  onStartChangeWalkthrough?: () => void;
  onRefresh: () => void;
  onToggleImprovements: () => void;
  onToggleQueue: () => void;
  onOpenSettings: () => void;
  onOpenBuildComposer?: () => void;
  onMergePullRequest?: (
    mergeMethod: "squash" | "merge" | "rebase"
  ) => Promise<void>;
  onConnectAccount: (params: {
    provider: "github" | "azdo";
    mode?: "ambient" | "token" | "web";
    token?: string;
    hostOrOrg?: string;
  }) => Promise<void>;
  onDisconnectAccount: (provider: "github" | "azdo") => Promise<void>;
}

function TriggerTinyIcon({ kind }: { kind: TriggerKind }) {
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

export function LeftSidebar({
  snapshot,
  authStatus,
  collapsed,
  onToggleCollapsed,
  view,
  expandedFlowIds,
  onChangeView,
  activeScenarioId,
  activeStepId,
  onSelectScenario,
  onSelectStep,
  onOpenStepCode,
  onFocusUnreached,
  onSelectNode,
  onOpenNodeCode,
  selectedSubsystemId,
  onSelectSubsystem,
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
  onStartChangeWalkthrough,
  onRefresh,
  onToggleImprovements,
  onToggleQueue,
  onOpenSettings,
  onOpenBuildComposer,
  onMergePullRequest,
  onConnectAccount,
  onDisconnectAccount
}: LeftSidebarProps) {
  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [popoverTab, setPopoverTab] = useState<"prs" | "branches">("branches");
  const [rawInput, setRawInput] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [compareBase, setCompareBase] = useState<string>("");
  const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);
  const [mergeMethod, setMergeMethod] = useState<
    "squash" | "merge" | "rebase"
  >("squash");
  const [mergingPr, setMergingPr] = useState(false);
  const [unreachedExpanded, setUnreachedExpanded] = useState(false);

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

  const scenarios = useMemo(
    () => resolveSnapshotScenarios(snapshot),
    [snapshot]
  );

  const scenarioById = useMemo(
    () => new Map(scenarios.map((s) => [s.id, s])),
    [scenarios]
  );

  const coverage = useMemo(
    () => computeEffectiveFlowCoverage(snapshot),
    [snapshot]
  );

  const changedScenarios = useMemo(
    () =>
      scenarios.filter(
        (sc) => sc.diffStatus !== "unchanged" || sc.changedStepsCount > 0
      ),
    [scenarios]
  );

  // Organize journeys: top-level roots (`!parentFlowId && calledFrom.length === 0`),
  // with nested `continuesInto` children + `variantIds` grouped cleanly, ensuring 100% of flows appear!
  const journeyTree = useMemo(() => {
    const primaryFlows = scenarios.filter((sc) => !sc.parentFlowId);
    const roots = primaryFlows.filter(
      (sc) => (sc.calledFrom?.length ?? 0) === 0
    );
    const placedPrimaryIds = new Set<string>();

    interface JourneyEntry {
      root: FlowScenario;
      variants: FlowScenario[];
      downstream: Array<{
        flow: FlowScenario;
        variants: FlowScenario[];
      }>;
    }

    const entries: JourneyEntry[] = [];
    for (const root of roots) {
      placedPrimaryIds.add(root.id);
      const variants = (root.variantIds ?? [])
        .map((vid) => scenarioById.get(vid))
        .filter((v): v is FlowScenario => v !== undefined);

      const downstream: JourneyEntry["downstream"] = [];
      const queue = [...(root.continuesInto ?? [])];
      const visitedLocal = new Set<string>([root.id]);
      while (queue.length > 0) {
        const nextId = queue.shift()!;
        if (visitedLocal.has(nextId)) continue;
        visitedLocal.add(nextId);
        const target = scenarioById.get(nextId);
        if (!target || target.parentFlowId) continue;
        placedPrimaryIds.add(target.id);
        const targetVariants = (target.variantIds ?? [])
          .map((vid) => scenarioById.get(vid))
          .filter((v): v is FlowScenario => v !== undefined);
        downstream.push({ flow: target, variants: targetVariants });
        for (const grandChildId of target.continuesInto ?? []) {
          if (!visitedLocal.has(grandChildId)) {
            queue.push(grandChildId);
          }
        }
      }

      entries.push({ root, variants, downstream });
    }

    // Any remaining primary flow (e.g. cyclic mutual reference) still appears so zero flows can ever be hidden
    for (const extra of primaryFlows) {
      if (placedPrimaryIds.has(extra.id)) continue;
      placedPrimaryIds.add(extra.id);
      const variants = (extra.variantIds ?? [])
        .map((vid) => scenarioById.get(vid))
        .filter((v): v is FlowScenario => v !== undefined);
      entries.push({ root: extra, variants, downstream: [] });
    }

    return entries;
  }, [scenarios, scenarioById]);

  const changedStepsTotal = useMemo(
    () =>
      scenarios.reduce(
        (sum, sc) =>
          sum + sc.steps.filter((st) => st.diffStatus !== "unchanged").length,
        0
      ),
    [scenarios]
  );

  const subsystems = snapshot.subsystems ?? [];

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
      <aside
        className="fl-left-sidebar is-collapsed"
        aria-label="FlowLens Controls"
      >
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

          <div className="fl-rail-divider" />

          <button
            type="button"
            className={`fl-rail-btn ${view === "overview" ? "is-active" : ""}`}
            onClick={() => onChangeView("overview")}
            title="All Flows Overview"
            aria-label="All Flows Overview"
          >
            <Compass size={16} />
          </button>

          {scenarios[0] && (
            <button
              type="button"
              className={`fl-rail-btn ${view === "flow" ? "is-active" : ""}`}
              onClick={() =>
                onSelectScenario(activeScenarioId ?? scenarios[0].id)
              }
              title="Active Step-by-Step Flow"
              aria-label="Active Step-by-Step Flow"
            >
              <Workflow size={16} />
            </button>
          )}

          <button
            type="button"
            className={`fl-rail-btn ${
              view === "components" ? "is-active" : ""
            }`}
            onClick={() => onChangeView("components")}
            title="All System Components"
            aria-label="All System Components"
          >
            <Boxes size={16} />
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
              <span className="fl-rail-badge is-violet">
                {improvementsCount}
              </span>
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
          <AccountMenu
            authStatus={authStatus}
            collapsed={true}
            onConnect={onConnectAccount}
            onDisconnect={onDisconnectAccount}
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
    <aside className="fl-left-sidebar" aria-label="FlowLens Explorer">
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
        {/* 2. Elevated Hero Repository / PR Card */}
        <section className="fl-sidebar-section is-hero">
          <button
            type="button"
            className={`fl-hero-target-card ${
              targetPickerOpen ? "is-open" : ""
            }`}
            onClick={() => setTargetPickerOpen((v) => !v)}
            disabled={switchingTarget}
          >
            <div className="fl-hero-target-top">
              <span className={`fl-forge-pill is-${forgeProvider}`}>
                {forgeLabel}
              </span>
              <span className="fl-hero-repo-name">
                {snapshot.target.repoName}
              </span>
              <span className="fl-hero-switch-pill">
                <span>Switch</span>
                <kbd>⌘K</kbd>
              </span>
            </div>

            <div className="fl-hero-target-ref">
              {snapshot.target.kind === "pr" ? (
                <GitPullRequest size={12} />
              ) : snapshot.target.kind === "compare" ? (
                <GitCompare size={12} />
              ) : (
                <GitBranch size={12} />
              )}
              <span>
                {switchingTarget ? "Switching target..." : targetModeText}
              </span>
              <ChevronDown size={13} className="fl-sidebar-target-chevron" />
            </div>
          </button>

          {changedStepsTotal > 0 && onStartChangeWalkthrough && (
            <button
              type="button"
              className="fl-hero-walkthrough-btn"
              onClick={onStartChangeWalkthrough}
            >
              <Zap size={12} />
              <span>Review {changedStepsTotal} Changed Steps →</span>
            </button>
          )}

          {snapshot.target.kind === "pr" && snapshot.target.prMetadata && (
            <div className="fl-pr-ship-bar">
              <div className="fl-pr-ship-actions">
                {externalUrl && (
                  <a
                    href={externalUrl}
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
                <div
                  className="fl-pr-merge-confirm"
                  role="region"
                  aria-label="Confirm Pull Request Merge"
                >
                  <p className="fl-pr-merge-title">
                    Merge PR #{snapshot.target.prMetadata.number} into{" "}
                    <code>{snapshot.target.prMetadata.baseRefName}</code>?
                  </p>
                  <div className="fl-composer-mode-seg">
                    {(["squash", "merge", "rebase"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`fl-composer-seg-item ${
                          mergeMethod === m ? "is-active" : ""
                        }`}
                        onClick={() => setMergeMethod(m)}
                      >
                        {m === "squash"
                          ? "Squash"
                          : m === "merge"
                            ? "Merge"
                            : "Rebase"}
                      </button>
                    ))}
                  </div>
                  <div className="fl-pr-merge-controls">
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
                      {mergingPr ? "Merging..." : "Confirm Merge"}
                    </button>
                    <button
                      type="button"
                      className="fl-btn fl-btn-ghost fl-btn-sm"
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
            <div
              className="fl-sidebar-target-drawer"
              role="dialog"
              aria-label="Target Switcher"
            >
              <form
                onSubmit={(e) => void handleOmniboxSubmit(e)}
                className="fl-sidebar-omni-form"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder="Paste GitHub/ADO PR URL, branch, base...head..."
                  className="fl-lux-input"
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
                      No open PRs listed — paste any GitHub or Azure DevOps PR
                      URL above.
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
                        <span className="fl-sidebar-omni-row-text">
                          {pr.title}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div className="fl-sidebar-omni-list">
                  {compareBase ? (
                    <div className="fl-sidebar-compare-chip-row">
                      <span>Comparing against `{compareBase}`</span>
                      <button
                        type="button"
                        className="fl-link-btn"
                        onClick={() => setCompareBase("")}
                      >
                        Clear base
                      </button>
                    </div>
                  ) : (
                    snapshot.target.defaultBranch && (
                      <button
                        type="button"
                        className="fl-sidebar-compare-preset"
                        onClick={() =>
                          setCompareBase(snapshot.target.defaultBranch)
                        }
                      >
                        Compare against `{snapshot.target.defaultBranch}`...
                      </button>
                    )
                  )}
                  <input
                    type="text"
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    placeholder="Filter branches..."
                    className="fl-lux-input"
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
                        <span className="fl-sidebar-omni-row-text">
                          {b.name}
                        </span>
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

        {/* 3. Welcoming System Summary & Orientation Cue */}
        {snapshot.mainFlow?.narrative && (
          <section className="fl-sidebar-welcome-card">
            <span className="fl-sidebar-eyebrow">About This System</span>
            <p className="fl-sidebar-welcome-text">
              <ConceptText text={snapshot.mainFlow.narrative} />
            </p>
            <span className="fl-sidebar-welcome-cue">
              Pick a flow below or scroll to zoom into any area.
            </span>
          </section>
        )}

        {/* Optional Monorepo / Multi-Service Filter */}
        {subsystems.length > 1 && (
          <section className="fl-sidebar-section">
            <div className="fl-sidebar-label-row">
              <span className="fl-sidebar-eyebrow">Services &amp; Packages</span>
            </div>
            <div className="fl-subsystem-pills">
              <button
                type="button"
                className={`fl-subsystem-pill ${
                  selectedSubsystemId === null ? "is-active" : ""
                }`}
                onClick={() => onSelectSubsystem(null)}
              >
                All ({snapshot.stats.totalNodes})
              </button>
              {subsystems.slice(0, 6).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  className={`fl-subsystem-pill ${
                    selectedSubsystemId === sub.id ? "is-active" : ""
                  }`}
                  onClick={() =>
                    onSelectSubsystem(
                      selectedSubsystemId === sub.id ? null : sub.id
                    )
                  }
                >
                  <span>{sub.name}</span>
                  {sub.changedCount > 0 && (
                    <span className="fl-dot is-modified" />
                  )}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 4. Interactive "SYSTEM JOURNEYS & COVERAGE" Table-of-Contents */}
        <section className="fl-sidebar-section">
          <div className="fl-sidebar-label-row">
            <span className="fl-sidebar-eyebrow">System Journeys</span>
          </div>

          {/* Explicit Provable Module Coverage Line */}
          <div
            className={`fl-coverage-banner ${
              coverage.unreachedModules.length > 0 ? "has-unreached" : "is-full"
            }`}
            data-testid="flow-coverage-summary"
          >
            {coverage.unreachedModules.length === 0 ? (
              <div className="fl-coverage-line">
                <CheckCircle2 size={13} className="is-emerald-icon" />
                <span>
                  All {coverage.totalNonTrivialModules} modules covered by{" "}
                  {coverage.synthesizedFlowCount}{" "}
                  {coverage.synthesizedFlowCount === 1 ? "flow" : "flows"}
                </span>
              </div>
            ) : (
              <button
                type="button"
                className="fl-coverage-link-btn"
                onClick={() => {
                  setUnreachedExpanded(true);
                  onFocusUnreached?.();
                }}
              >
                <Layers size={13} className="is-amber-icon" />
                <span>
                  {coverage.unreachedModules.length}{" "}
                  {coverage.unreachedModules.length === 1
                    ? "module"
                    : "modules"}{" "}
                  not reached by any flow → view
                </span>
              </button>
            )}
          </div>

          {/* Separate "Affected by this change" section at top (keeps main journey order intact!) */}
          {changedScenarios.length > 0 && (
            <div
              className="fl-affected-section"
              data-testid="affected-flows-section"
            >
              <div className="fl-affected-heading">
                <Zap size={11} />
                <span>Affected by this change ({changedScenarios.length})</span>
              </div>
              <div className="fl-affected-list">
                {changedScenarios.map((sc) => (
                  <button
                    key={`affected-${sc.id}`}
                    type="button"
                    className={`fl-affected-row ${
                      activeScenarioId === sc.id && expandedFlowIds?.has(sc.id)
                        ? "is-active"
                        : ""
                    }`}
                    onClick={() => onSelectScenario(sc.id)}
                  >
                    <span className={`fl-dot is-${sc.diffStatus}`} />
                    <span className="fl-affected-title">
                      {sanitizePlainTextLabel(sc.title)}
                    </span>
                    <span className="fl-affected-count">
                      {sc.changedStepsCount > 0
                        ? `${sc.changedStepsCount} steps`
                        : sc.diffStatus}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div
            className="fl-toc-list"
            role="navigation"
            aria-label="System Flows Navigation"
          >
            <button
              type="button"
              className={`fl-toc-overview-row ${
                view === "overview" && (expandedFlowIds?.size ?? 0) === 0
                  ? "is-active"
                  : ""
              }`}
              onClick={() => onChangeView("overview")}
            >
              <span className="fl-toc-icon is-overview">
                <Compass size={14} />
              </span>
              <span className="fl-toc-overview-label">All Flows Overview</span>
              <span className="fl-seg-count">{scenarios.length}</span>
            </button>

            {(() => {
              const renderFlowEntry = (
                sc: FlowScenario,
                options: { isNestedJourney?: boolean; isVariant?: boolean } = {}
              ) => {
                const isExpanded = Boolean(expandedFlowIds?.has(sc.id));
                const isFlowActive =
                  (view === "flow" && activeScenarioId === sc.id) ||
                  (view === "overview" &&
                    isExpanded &&
                    activeScenarioId === sc.id);
                const cleanFlowTitle = options.isVariant && sc.variantLabel
                  ? sc.variantLabel
                  : sanitizePlainTextLabel(sc.title);

                return (
                  <div
                    key={`${options.isNestedJourney ? "nested" : "root"}-${sc.id}`}
                    className={[
                      "fl-toc-flow-group",
                      options.isNestedJourney ? "is-journey-nested" : "",
                      options.isVariant ? "is-variant-nested" : ""
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <button
                      type="button"
                      className={`fl-toc-flow-row ${
                        isFlowActive ? "is-active" : ""
                      }`}
                      onClick={() => onSelectScenario(sc.id)}
                    >
                      {options.isNestedJourney ? (
                        <span
                          className="fl-toc-journey-arrow"
                          title="Continues into downstream flow"
                        >
                          <CornerDownRight size={12} />
                        </span>
                      ) : (
                        <span className={`fl-toc-icon is-${sc.triggerKind}`}>
                          <TriggerTinyIcon kind={sc.triggerKind} />
                        </span>
                      )}

                      <div className="fl-toc-flow-copy">
                        <span className="fl-toc-flow-title">
                          {options.isVariant ? `↳ ${cleanFlowTitle}` : cleanFlowTitle}
                        </span>
                        <span className="fl-toc-flow-meta">
                          <span>{sc.steps.length} steps</span>
                          {sc.inferred && (
                            <>
                              <span>·</span>
                              <span className="fl-toc-inferred-tag">
                                inferred
                              </span>
                            </>
                          )}
                          {sc.diffStatus !== "unchanged" && (
                            <>
                              <span>·</span>
                              <span
                                className={`fl-toc-diff-text is-${sc.diffStatus}`}
                              >
                                {sc.changedStepsCount > 0
                                  ? `${sc.changedStepsCount} changed`
                                  : "Changed"}
                              </span>
                            </>
                          )}
                          {sc.improvementIds.length > 0 && (
                            <>
                              <span>·</span>
                              <span className="fl-toc-violet-text">
                                ✦ {sc.improvementIds.length}
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                    </button>

                    {(isFlowActive || isExpanded) && sc.steps.length > 0 && (
                      <div
                        className="fl-toc-step-trail"
                        role="list"
                        aria-label="Steps in active flow"
                      >
                        {sc.steps.map((st) => {
                          const isStepCurrent = activeStepId === st.id;
                          return (
                            <div
                              key={st.id}
                              role="listitem"
                              className={`fl-toc-step-row ${
                                isStepCurrent ? "is-current" : ""
                              }`}
                            >
                              <button
                                type="button"
                                className="fl-toc-step-main"
                                onClick={() => onSelectStep(sc.id, st.id)}
                              >
                                <span className="fl-toc-step-num">
                                  {String(st.order).padStart(2, "0")}
                                </span>
                                <span className="fl-toc-step-title">
                                  {sanitizePlainTextLabel(st.title)}
                                </span>
                                {(st.continuesInto?.length ?? 0) > 0 && (
                                  <span
                                    className="fl-toc-step-cont"
                                    title="Continues into downstream flow"
                                  >
                                    →
                                  </span>
                                )}
                                {st.diffStatus !== "unchanged" && (
                                  <span
                                    className={`fl-dot is-${st.diffStatus}`}
                                  />
                                )}
                              </button>
                              <button
                                type="button"
                                className="fl-toc-step-code-btn"
                                onClick={() => onOpenStepCode(sc.id, st.id)}
                                title="View code & diff for this step"
                                aria-label={`View code for ${st.title}`}
                              >
                                <Code2 size={11} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              };

              return journeyTree.map((journey) => (
                <div key={`journey-${journey.root.id}`} className="fl-journey-cluster">
                  {renderFlowEntry(journey.root)}
                  {journey.variants.map((v) =>
                    renderFlowEntry(v, { isVariant: true })
                  )}
                  {journey.downstream.map((ds) => (
                    <div key={`ds-${journey.root.id}-${ds.flow.id}`}>
                      {renderFlowEntry(ds.flow, { isNestedJourney: true })}
                      {ds.variants.map((dv) =>
                        renderFlowEntry(dv, {
                          isNestedJourney: true,
                          isVariant: true
                        })
                      )}
                    </div>
                  ))}
                </div>
              ));
            })()}

            {/* Explicit "Not part of any flow" Sidebar Group */}
            <div
              className="fl-sidebar-unreached-group"
              data-testid="sidebar-unreached-group"
            >
              <button
                type="button"
                className={`fl-toc-overview-row is-unreached ${
                  unreachedExpanded ? "is-active" : ""
                }`}
                onClick={() => {
                  setUnreachedExpanded((v) => !v);
                  onFocusUnreached?.();
                }}
              >
                <span className="fl-toc-icon is-unreached">
                  <Layers size={13} />
                </span>
                <span className="fl-toc-overview-label">
                  Not part of any flow
                </span>
                <span className="fl-seg-count">
                  {coverage.unreachedModules.length}
                </span>
              </button>

              {unreachedExpanded && coverage.unreachedModules.length > 0 && (
                <div className="fl-toc-step-trail">
                  {coverage.unreachedModules.map((mod) => (
                    <div key={mod.nodeId} className="fl-toc-step-row">
                      <button
                        type="button"
                        className="fl-toc-step-main"
                        onClick={() => onSelectNode?.(mod.nodeId)}
                      >
                        <span className="fl-toc-step-title">
                          {mod.displayName}
                        </span>
                      </button>
                      {onOpenNodeCode && (
                        <button
                          type="button"
                          className="fl-toc-step-code-btn"
                          onClick={() => onOpenNodeCode(mod.nodeId)}
                          title={`Open ${mod.filePath}`}
                        >
                          <Code2 size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="fl-toc-divider" />

            <button
              type="button"
              className={`fl-toc-overview-row is-components ${
                view === "components" ? "is-active" : ""
              }`}
              onClick={() => onChangeView("components")}
            >
              <span className="fl-toc-icon is-components">
                <Boxes size={14} />
              </span>
              <span className="fl-toc-overview-label">
                All System Components
              </span>
              <span className="fl-seg-count">{snapshot.stats.totalNodes}</span>
            </button>
          </div>
        </section>

        {/* 5. Non-Destructive Overlay Highlight & Search */}
        <section className="fl-sidebar-section">
          <div className="fl-sidebar-scope-pills">
            <button
              type="button"
              className={`fl-scope-pill ${!onlyChanged ? "is-active" : ""}`}
              onClick={() => onToggleOnlyChanged(false)}
            >
              <span>Full Map</span>
            </button>
            <button
              type="button"
              className={`fl-scope-pill is-diff ${
                onlyChanged ? "is-active" : ""
              }`}
              onClick={() => onToggleOnlyChanged(true)}
            >
              <span>Highlight Changes</span>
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
              placeholder="Search flows & modules... (/)"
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
      </div>

      {/* Pinned Luxury Footer: Actions + Connected User Profile + Utilities */}
      <div className="fl-sidebar-footer-stack">
        <div className="fl-sidebar-dual-actions">
          <button
            type="button"
            className={`fl-sidebar-action-btn is-violet ${
              improvementsOpen ? "is-active" : ""
            }`}
            onClick={onToggleImprovements}
          >
            <Sparkles size={13} />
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
            {pinnedCount > 0 ? <Rocket size={13} /> : <Pin size={13} />}
            <span>Queue</span>
            <span className="fl-pill-counter">{pinnedCount}</span>
          </button>
        </div>

        <div className="fl-sidebar-bottom-bar">
          <AccountMenu
            authStatus={authStatus}
            collapsed={false}
            onConnect={onConnectAccount}
            onDisconnect={onDisconnectAccount}
          />

          <div className="fl-sidebar-util-icons">
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh Snapshot"
              aria-label="Refresh snapshot"
            >
              <RefreshCw size={14} className={refreshing ? "fl-spin" : ""} />
            </button>

            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={onOpenSettings}
              title="Settings"
              aria-label="Open Settings"
            >
              <Settings size={14} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
