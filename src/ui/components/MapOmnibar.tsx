import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  Cpu,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCompare,
  GitMerge,
  GitPullRequest,
  Globe,
  MousePointerClick,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Terminal,
  TerminalSquare,
  Workflow,
  X
} from "lucide-react";
import { parseOmniboxPreview, sanitizePlainTextLabel } from "../layout";
import type {
  AuthStatusPayload,
  FlowLensSnapshot,
  FlowScenario,
  TriggerKind
} from "../types";
import { AccountMenu } from "./AccountMenu";

export interface MapOmnibarProps {
  snapshot: FlowLensSnapshot;
  scenarios: FlowScenario[];
  authStatus: AuthStatusPayload | null;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  activeTriggerFilter: TriggerKind | "all";
  onChangeTriggerFilter: (filter: TriggerKind | "all") => void;
  sseConnected: boolean;
  refreshing: boolean;
  switchingTarget: boolean;
  onSelectFlow: (flowId: string) => void;
  onSelectStep: (flowId: string, stepId: string) => void;
  onSwitchTarget: (payload: {
    input?: string;
    kind?: FlowLensSnapshot["target"]["kind"];
    branch?: string;
    base?: string;
    pr?: number | string;
  }) => Promise<void>;
  onMergePullRequest?: (
    mergeMethod: "squash" | "merge" | "rebase"
  ) => Promise<void>;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onConnectAccount: (params: {
    provider: "github" | "azdo";
    mode?: "ambient" | "token" | "web";
    token?: string;
    hostOrOrg?: string;
  }) => Promise<void>;
  onDisconnectAccount: (provider: "github" | "azdo") => Promise<void>;
}

const TRIGGER_CHIP_META: Record<
  TriggerKind,
  { label: string; icon: React.ReactNode }
> = {
  ui_action: { label: "UI", icon: <MousePointerClick size={11} /> },
  http_route: { label: "HTTP", icon: <Globe size={11} /> },
  cli_command: { label: "CLI", icon: <Terminal size={11} /> },
  mcp_tool: { label: "MCP", icon: <Cpu size={11} /> },
  event_consumer: { label: "Events", icon: <Radio size={11} /> },
  scheduled_job: { label: "Scheduled", icon: <Clock size={11} /> },
  orchestrator: { label: "Workflow", icon: <Workflow size={11} /> }
};

export function MapOmnibar({
  snapshot,
  scenarios,
  authStatus,
  searchQuery,
  onChangeSearchQuery,
  activeTriggerFilter,
  onChangeTriggerFilter,
  sseConnected,
  refreshing,
  switchingTarget,
  onSelectFlow,
  onSelectStep,
  onSwitchTarget,
  onMergePullRequest,
  onRefresh,
  onOpenSettings,
  onConnectAccount,
  onDisconnectAccount
}: MapOmnibarProps) {
  const [targetOpen, setTargetOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [popoverTab, setPopoverTab] = useState<"prs" | "branches">("branches");
  const [rawTargetInput, setRawTargetInput] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [compareBase, setCompareBase] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeMethod, setMergeMethod] = useState<"squash" | "merge" | "rebase">(
    "squash"
  );
  const [mergingPr, setMergingPr] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const targetInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setTargetOpen((v) => !v);
      } else if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setTargetOpen(false);
        setSearchFocused(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (targetOpen) {
      const hasPrs = (snapshot.target.openPullRequests?.length ?? 0) > 0;
      setPopoverTab(hasPrs ? "prs" : "branches");
      window.setTimeout(() => targetInputRef.current?.focus(), 20);
    }
  }, [targetOpen, snapshot.target.openPullRequests?.length]);

  const preview = useMemo(
    () => parseOmniboxPreview(rawTargetInput),
    [rawTargetInput]
  );

  const targetSummary = useMemo(() => {
    const t = snapshot.target;
    if (t.kind === "pr" && t.prMetadata?.number) {
      return `${t.repoName} · PR #${t.prMetadata.number}`;
    }
    if (t.kind === "compare") {
      return `${t.repoName} · ${t.baseRef || t.defaultBranch}..${t.branchName || t.headRef}`;
    }
    return `${t.repoName} · ${t.branchName || t.currentBranch}`;
  }, [snapshot.target]);

  const presentTriggers = useMemo(() => {
    const seen = new Set<TriggerKind>();
    for (const sc of scenarios) {
      if (!sc.parentFlowId) {
        seen.add(sc.triggerKind);
      }
    }
    const order: TriggerKind[] = [
      "ui_action",
      "http_route",
      "cli_command",
      "mcp_tool",
      "event_consumer",
      "scheduled_job",
      "orchestrator"
    ];
    return order.filter((k) => seen.has(k));
  }, [scenarios]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{
      id: string;
      kind: "flow" | "step";
      title: string;
      subtitle: string;
      flowId: string;
      stepId?: string;
    }> = [];
    for (const sc of scenarios) {
      if (
        sc.title.toLowerCase().includes(q) ||
        sc.story.toLowerCase().includes(q) ||
        sc.triggerLabel.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `hit-flow:${sc.id}`,
          kind: "flow",
          title: sanitizePlainTextLabel(sc.title),
          subtitle: sc.triggerLabel,
          flowId: sc.id
        });
      }
      for (const st of sc.steps) {
        if (
          st.title.toLowerCase().includes(q) ||
          st.filePath.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `hit-step:${st.id}`,
            kind: "step",
            title: sanitizePlainTextLabel(st.title),
            subtitle: `${sanitizePlainTextLabel(sc.title)} · ${st.filePath}`,
            flowId: sc.id,
            stepId: st.id
          });
        }
      }
      if (hits.length >= 8) break;
    }
    return hits.slice(0, 8);
  }, [scenarios, searchQuery]);

  const filteredBranches = useMemo(() => {
    const q = branchFilter.trim().toLowerCase();
    const list = snapshot.target.availableBranches ?? [];
    return q ? list.filter((b) => b.name.toLowerCase().includes(q)) : list;
  }, [snapshot.target.availableBranches, branchFilter]);

  const externalUrl =
    snapshot.target.prMetadata?.url || snapshot.target.forge.webUrl || "";

  const handleTargetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rawTargetInput.trim();
    if (!trimmed) return;
    await onSwitchTarget({ input: trimmed });
    setRawTargetInput("");
    setTargetOpen(false);
  };

  return (
    <>
      <div className="fl-map-omnibar-zone" data-testid="map-omnibar">
        <div className="fl-map-search-card">
          <div className="fl-map-brand-badge" aria-label="FlowLens">
            <span className="fl-brand-name">FlowLens</span>
            <span
              className={`fl-live-dot-only ${sseConnected ? "is-online" : ""}`}
              title={sseConnected ? "Live sync active" : "Offline snapshot"}
            />
          </div>

          <button
            type="button"
            className={`fl-map-target-chip ${targetOpen ? "is-open" : ""}`}
            onClick={() => setTargetOpen((v) => !v)}
            disabled={switchingTarget}
            title="Switch repository, branch, or Pull Request"
          >
            {snapshot.target.kind === "pr" ? (
              <GitPullRequest size={12} />
            ) : snapshot.target.kind === "compare" ? (
              <GitCompare size={12} />
            ) : (
              <GitBranch size={12} />
            )}
            <span className="fl-map-target-chip-text">
              {switchingTarget ? "Switching..." : targetSummary}
            </span>
          </button>

          <div className="fl-map-search-input-wrap">
            <Search size={13} className="fl-map-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() =>
                window.setTimeout(() => setSearchFocused(false), 160)
              }
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder="Search flows, files, or concepts..."
              className="fl-map-search-input"
              aria-label="Search map"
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
        </div>

        {/* Quiet Google-Maps Trigger Filter Chips */}
        <div
          className="fl-map-filter-strip"
          data-testid="map-quick-filters"
          role="toolbar"
          aria-label="Filter flows by trigger kind"
        >
          <button
            type="button"
            className={`fl-map-filter-chip ${
              activeTriggerFilter === "all" ? "is-active" : ""
            }`}
            onClick={() => onChangeTriggerFilter("all")}
          >
            <span>All</span>
          </button>
          {presentTriggers.map((tk) => (
            <button
              key={tk}
              type="button"
              className={`fl-map-filter-chip ${
                activeTriggerFilter === tk ? "is-active" : ""
              }`}
              onClick={() =>
                onChangeTriggerFilter(activeTriggerFilter === tk ? "all" : tk)
              }
            >
              {TRIGGER_CHIP_META[tk].icon}
              <span>{TRIGGER_CHIP_META[tk].label}</span>
            </button>
          ))}
        </div>

        {/* Search Fly-To Dropdown */}
        {searchFocused && searchResults.length > 0 && (
          <div className="fl-map-search-dropdown" role="listbox">
            {searchResults.map((hit) => (
              <button
                key={hit.id}
                type="button"
                className="fl-map-search-hit"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (hit.stepId) {
                    onSelectStep(hit.flowId, hit.stepId);
                  } else {
                    onSelectFlow(hit.flowId);
                  }
                  setSearchFocused(false);
                }}
              >
                <span className="fl-map-hit-kind">
                  {hit.kind === "flow" ? "Flow" : "Step"}
                </span>
                <div className="fl-map-hit-copy">
                  <strong>{hit.title}</strong>
                  <span>{hit.subtitle}</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Floating Target Switcher Card */}
        {targetOpen && (
          <div
            className="fl-map-target-popover"
            role="dialog"
            aria-label="Switch Repository, Branch, or PR"
          >
            <form
              onSubmit={(e) => void handleTargetSubmit(e)}
              className="fl-sidebar-omni-form"
            >
              <input
                ref={targetInputRef}
                type="text"
                value={rawTargetInput}
                onChange={(e) => setRawTargetInput(e.target.value)}
                placeholder="Paste GitHub/ADO PR URL, branch, base...head..."
                className="fl-lux-input"
              />
              <button
                type="submit"
                className="fl-btn fl-btn-primary fl-btn-sm"
                disabled={!rawTargetInput.trim() || switchingTarget}
              >
                Load
              </button>
            </form>
            {rawTargetInput.trim().length > 0 && (
              <div className="fl-sidebar-omni-hint">
                <strong>{preview.badge}:</strong> {preview.detail}
              </div>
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
                  {onMergePullRequest &&
                    snapshot.target.prMetadata.state !== "MERGED" &&
                    snapshot.target.prMetadata.state !== "COMPLETED" && (
                      <button
                        type="button"
                        className="fl-pr-action-chip is-merge"
                        onClick={() => setMergeOpen((v) => !v)}
                      >
                        <GitMerge size={11} />
                        <span>Merge PR</span>
                      </button>
                    )}
                </div>
                {mergeOpen && onMergePullRequest && (
                  <div className="fl-pr-merge-confirm">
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
                            setMergeOpen(false);
                            setTargetOpen(false);
                          } finally {
                            setMergingPr(false);
                          }
                        }}
                      >
                        {mergingPr ? "Merging..." : "Confirm Merge"}
                      </button>
                    </div>
                  </div>
                )}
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
                  setTargetOpen(false);
                }}
              >
                <TerminalSquare size={11} />
                <span>Working</span>
              </button>
            </div>

            {popoverTab === "prs" ? (
              <div className="fl-sidebar-omni-list">
                {(snapshot.target.openPullRequests?.length ?? 0) === 0 ? (
                  <p className="fl-sidebar-omni-empty">
                    No open PRs listed — paste any PR URL above.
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
                        setTargetOpen(false);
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
                  filteredBranches.slice(0, 14).map((b) => (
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
                        setTargetOpen(false);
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
      </div>

      {/* Compact Top-Right Utility Bar (Account Avatar + Refresh + Settings) */}
      <div className="fl-map-topright-controls">
        <AccountMenu
          authStatus={authStatus}
          collapsed={true}
          onConnect={onConnectAccount}
          onDisconnect={onDisconnectAccount}
        />
        <button
          type="button"
          className="fl-map-utility-btn"
          onClick={onRefresh}
          disabled={refreshing}
          title="Refresh Snapshot"
          aria-label="Refresh snapshot"
        >
          <RefreshCw size={15} className={refreshing ? "fl-spin" : ""} />
        </button>
        <button
          type="button"
          className="fl-map-utility-btn"
          onClick={onOpenSettings}
          title="Open FlowLens Settings"
          aria-label="Open Settings"
        >
          <Settings size={15} />
        </button>
      </div>
    </>
  );
}
