import { useEffect, useMemo, useRef, useState } from "react";
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCompare,
  GitMerge,
  GitPullRequest,
  RefreshCw,
  Search,
  Settings,
  TerminalSquare,
  X
} from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { resolveTextDir, Trans, useI18n } from "../i18n";
import { parseOmniboxPreview, sanitizePlainTextLabel } from "../layout";
import { useFittingPlaceholder } from "../useFittingPlaceholder";
import type {
  AuthStatusPayload,
  MoleCodeSnapshot,
  FlowScenario
} from "../types";
import { AccountMenu } from "./AccountMenu";

/** Longest target label (repo · branch) the top bar shows in each layout mode. */
const TARGET_LABEL_MAX_CHARS = { wide: 44, narrow: 22 } as const;

const MOLECODE_MARK_URL = new URL("../../../assets/brand/molecode-mark.svg", import.meta.url).href;

export function abbreviateMiddle(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const keep = maxChars - 1;
  const head = Math.ceil(keep / 2);
  const tail = keep - head;
  return `${text.slice(0, head)}…${text.slice(text.length - tail)}`;
}

export interface MapOmnibarProps {
  snapshot: MoleCodeSnapshot;
  scenarios: FlowScenario[];
  authStatus: AuthStatusPayload | null;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  sseConnected: boolean;
  refreshing: boolean;
  switchingTarget: boolean;
  onSelectFlow: (flowId: string) => void;
  onSelectStep: (flowId: string, stepId: string) => void;
  onSwitchTarget: (payload: {
    input?: string;
    kind?: MoleCodeSnapshot["target"]["kind"];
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

export function MapOmnibar({
  snapshot,
  scenarios,
  authStatus,
  searchQuery,
  onChangeSearchQuery,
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
  const { mode } = useChromeSafeZone();
  const { t, language } = useI18n();

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const targetInputRef = useRef<HTMLInputElement | null>(null);
  const searchPlaceholders = useMemo(
    () => [
      t("omnibar.search.placeholderLong"),
      t("omnibar.search.placeholderMedium"),
      t("omnibar.search.placeholderShort")
    ],
    [t]
  );
  const searchPlaceholder = useFittingPlaceholder(
    searchInputRef,
    searchPlaceholders
  );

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
    // `language` re-derives the preview labels after a language switch.
    [rawTargetInput, language]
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
    <div
      className="fl-map-omnibar-zone"
      data-testid="map-omnibar"
    >
      {/* Unified Centered visionOS Glass Command Bar */}
      <div className="fl-map-search-card fl-glass-surface" data-testid="chrome-topbar">
        <div className="fl-map-brand-badge" aria-label="MoleCode">
          <img className="fl-map-brand-mark" src={MOLECODE_MARK_URL} alt="" aria-hidden="true" />
          {mode === "wide" && <span className="fl-brand-name">MoleCode</span>}
        </div>

        <button
          type="button"
          className={`fl-map-target-chip ${targetOpen ? "is-open" : ""}`}
          onClick={() => setTargetOpen((v) => !v)}
          disabled={switchingTarget}
          title={t("omnibar.target.chipTitle", { target: targetSummary })}
        >
          {snapshot.target.kind === "pr" ? (
            <GitPullRequest size={12} />
          ) : snapshot.target.kind === "compare" ? (
            <GitCompare size={12} />
          ) : (
            <GitBranch size={12} />
          )}
          {switchingTarget ? (
            <span className="fl-map-target-chip-text">
              {t("omnibar.target.switching")}
            </span>
          ) : (
            <span className="fl-map-target-chip-text" dir="ltr">
              {abbreviateMiddle(targetSummary, TARGET_LABEL_MAX_CHARS[mode])}
            </span>
          )}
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
            placeholder={searchPlaceholder}
            dir={searchQuery ? "auto" : undefined}

            className="fl-map-search-input"
            aria-label={t("omnibar.search.ariaLabel")}
          />
          {searchQuery && (
            <button
              type="button"
              className="fl-pill-clear-btn"
              onClick={() => onChangeSearchQuery("")}
              aria-label={t("omnibar.search.clear")}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Inline Right Cluster: Clickable Live-Sync Refresh + Settings + Account Avatar */}
        <div className="fl-omnibar-right-cluster">
          <button
            type="button"
            className={`fl-omnibar-sync-pill ${sseConnected ? "is-online" : ""}`}
            onClick={onRefresh}
            disabled={refreshing}
            title={
              sseConnected
                ? t("omnibar.sync.liveTitle")
                : t("omnibar.sync.refresh")
            }
            aria-label={t("omnibar.sync.refresh")}
          >
            <span
              className={`fl-live-dot-only ${sseConnected ? "is-online" : ""}`}
            />
            <RefreshCw size={12} className={refreshing ? "fl-spin" : ""} />
          </button>

          <button
            type="button"
            className="fl-map-utility-btn"
            onClick={onOpenSettings}
            title={t("omnibar.settings.title")}
            aria-label={t("omnibar.settings.ariaLabel")}
          >
            <Settings size={15} />
          </button>

          <AccountMenu
            authStatus={authStatus}
            collapsed={true}
            onConnect={onConnectAccount}
            onDisconnect={onDisconnectAccount}
          />
        </div>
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
                  {hit.kind === "flow"
                    ? t("omnibar.hitKind.flow")
                    : t("omnibar.hitKind.step")}
                </span>
                <div className="fl-map-hit-copy">
                  <strong dir={resolveTextDir(hit.title)}>{hit.title}</strong>
                  <span dir={resolveTextDir(hit.subtitle)}>{hit.subtitle}</span>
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
            aria-label={t("omnibar.target.popoverLabel")}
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
                placeholder={t("omnibar.target.inputPlaceholder")}
                dir={rawTargetInput ? "auto" : undefined}
                className="fl-lux-input"
              />
              <button
                type="submit"
                className="fl-btn fl-btn-primary fl-btn-sm"
                disabled={!rawTargetInput.trim() || switchingTarget}
              >
                {t("omnibar.target.load")}
              </button>
            </form>
            {rawTargetInput.trim().length > 0 && (
              <div className="fl-sidebar-omni-hint">
                <Trans
                  k="omnibar.target.previewHint"
                  values={{
                    badge: <strong>{preview.badge}</strong>,
                    detail: preview.detail
                  }}
                />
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
                      <span>{t("omnibar.pr.open")}</span>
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
                        <span>{t("omnibar.pr.merge")}</span>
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
                          {t(`omnibar.pr.mergeMethods.${m}`)}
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
                        {mergingPr
                          ? t("omnibar.pr.merging")
                          : t("omnibar.pr.confirmMerge")}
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
                {t("omnibar.tabs.prs", {
                  count: snapshot.target.openPullRequests?.length ?? 0
                })}
              </button>
              <button
                type="button"
                className={`fl-omnibox-tab ${
                  popoverTab === "branches" ? "is-active" : ""
                }`}
                onClick={() => setPopoverTab("branches")}
              >
                {t("omnibar.tabs.branches", {
                  count: snapshot.target.availableBranches?.length ?? 0
                })}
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
                <span>{t("omnibar.tabs.working")}</span>
              </button>
            </div>

            {popoverTab === "prs" ? (
              <div className="fl-sidebar-omni-list">
                {(snapshot.target.openPullRequests?.length ?? 0) === 0 ? (
                  <p className="fl-sidebar-omni-empty">
                    {t("omnibar.prList.empty")}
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
                      <span className="fl-pr-num" dir="ltr">#{pr.number}</span>
                      <span
                        className="fl-sidebar-omni-row-text"
                        dir={resolveTextDir(pr.title)}
                      >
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
                    <span>
                      {t("omnibar.branches.comparingAgainst", {
                        base: `\`${compareBase}\``
                      })}
                    </span>
                    <button
                      type="button"
                      className="fl-link-btn"
                      onClick={() => setCompareBase("")}
                    >
                      {t("omnibar.branches.clearBase")}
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
                      {t("omnibar.branches.compareAgainst", {
                        base: `\`${snapshot.target.defaultBranch}\``
                      })}
                    </button>
                  )
                )}
                <input
                  type="text"
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  placeholder={t("omnibar.branches.filterPlaceholder")}
                  dir={branchFilter ? "auto" : undefined}
                  className="fl-lux-input"
                />
                {filteredBranches.length === 0 ? (
                  <p className="fl-sidebar-omni-empty">
                    <FolderGit2 size={14} /> {t("omnibar.branches.empty")}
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
                      <span className="fl-sidebar-omni-row-text" dir="ltr">
                        {b.name}
                      </span>
                      {b.isCurrent && (
                        <span className="fl-mini-tag is-emerald">
                          {t("omnibar.branches.head")}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
    </div>
  );
}
