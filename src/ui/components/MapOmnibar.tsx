import { useEffect, useMemo, useRef, useState } from "react";
import {
  ExternalLink,
  Folder,
  FolderGit2,
  FolderOpen,
  GitBranch,
  GitCompare,
  GitMerge,
  GitPullRequest,
  History,
  RefreshCw,
  Search,
  Settings,
  TerminalSquare,
  Undo2,
  X
} from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { recentTargetPayload } from "../api";
import { resolveTextDir, Trans, useI18n } from "../i18n";
import { parseOmniboxPreview, sanitizePlainTextLabel } from "../layout";
import { isCurrentTarget, targetSummaryLabel } from "../targets";
import { useFittingPlaceholder } from "../useFittingPlaceholder";
import type {
  AuthStatusPayload,
  MoleCodeSnapshot,
  FlowScenario,
  RecentTarget,
  TargetSwitchPayload
} from "../types";
import { AccountMenu } from "./AccountMenu";
import { DirectoryBrowser } from "./DirectoryBrowser";
import { TargetKindIcon } from "./TargetKindIcon";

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

/** A target to return to after a switch. */
export interface BackTarget {
  label: string;
  payload: TargetSwitchPayload;
}

type PopoverTab = "prs" | "branches" | "local" | "recent";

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
  /** Switches the map; resolves to why it failed (the map stays as it was), or null. */
  onSwitchTarget: (payload: TargetSwitchPayload) => Promise<string | null>;
  recentTargets: RecentTarget[];
  backTarget: BackTarget | null;
  onDismissBack: () => void;
  /** The server runs an older build than this page: the window must be reopened. */
  staleServer: boolean;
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
  recentTargets,
  backTarget,
  onDismissBack,
  staleServer,
  onMergePullRequest,
  onRefresh,
  onOpenSettings,
  onConnectAccount,
  onDisconnectAccount
}: MapOmnibarProps) {
  const [targetOpen, setTargetOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [popoverTab, setPopoverTab] = useState<PopoverTab>("branches");
  const [rawTargetInput, setRawTargetInput] = useState("");
  const [localPathInput, setLocalPathInput] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [branchFilter, setBranchFilter] = useState("");
  const [compareBase, setCompareBase] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeMethod, setMergeMethod] = useState<"squash" | "merge" | "rebase">(
    "squash"
  );
  const [mergingPr, setMergingPr] = useState(false);
  const { mode, setCoachOpen } = useChromeSafeZone();
  // The update notice takes the coach's place under the top bar: both never show at once.
  useEffect(() => {
    if (staleServer) setCoachOpen(false);
  }, [staleServer, setCoachOpen]);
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

  const isGitRepository = snapshot.target.isGitRepository;

  // Reopened to say why a switch failed: it keeps the tab and the input the user was on.
  const reopenWithErrorRef = useRef(false);
  useEffect(() => {
    if (targetOpen && reopenWithErrorRef.current) {
      reopenWithErrorRef.current = false;
      return;
    }
    if (targetOpen) {
      const hasPrs = (snapshot.target.openPullRequests?.length ?? 0) > 0;
      setPopoverTab(!isGitRepository ? "local" : hasPrs ? "prs" : "branches");
      setBrowsing(false);
      window.setTimeout(() => targetInputRef.current?.focus(), 20);
    }
  }, [targetOpen, snapshot.target.openPullRequests?.length, isGitRepository]);

  const preview = useMemo(
    () => parseOmniboxPreview(rawTargetInput),
    // `language` re-derives the preview labels after a language switch.
    [rawTargetInput, language]
  );

  const targetSummary = useMemo(() => targetSummaryLabel(snapshot.target), [snapshot.target]);

  const otherRecentTargets = useMemo(
    () => recentTargets.filter((r) => !isCurrentTarget(r, snapshot.target)),
    [recentTargets, snapshot.target]
  );
  const recentFolders = useMemo(
    () => otherRecentTargets.filter((r) => r.kind === "working"),
    [otherRecentTargets]
  );

  /**
   * Switches. The switcher closes at once (the working line under the bar shows the progress);
   * on failure it opens again where the user was and says why.
   */
  const runSwitch = async (payload: TargetSwitchPayload): Promise<boolean> => {
    setSwitchError(null);
    const wasOpen = targetOpen;
    setTargetOpen(false);
    const error = await onSwitchTarget(payload);
    if (error) {
      setSwitchError(error);
      // A failure from outside the switcher (going back) opens it too, so the reason is seen.
      reopenWithErrorRef.current = wasOpen;
      setTargetOpen(true);
      return false;
    }
    setBrowsing(false);
    return true;
  };

  const selectTab = (tab: PopoverTab) => {
    setPopoverTab(tab);
    setSwitchError(null);
  };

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
    if (await runSwitch({ input: trimmed })) {
      setRawTargetInput("");
    }
  };

  const handleLocalPathSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = localPathInput.trim();
    if (!trimmed) return;
    if (await runSwitch({ kind: "working", input: trimmed })) {
      setLocalPathInput("");
    }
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
          onClick={() => {
            setSwitchError(null);
            setTargetOpen((v) => !v);
          }}
          disabled={switchingTarget}
          title={t("omnibar.target.chipTitle", { target: targetSummary })}
        >
          {snapshot.target.kind === "pr" ? (
            <GitPullRequest size={12} />
          ) : snapshot.target.kind === "compare" ? (
            <GitCompare size={12} />
          ) : snapshot.target.isGitRepository ? (
            <GitBranch size={12} />
          ) : (
            <Folder size={12} />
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
          {!switchingTarget && !snapshot.target.isGitRepository && (
            <span className="fl-mini-tag" data-testid="target-folder-tag">
              {t("omnibar.target.folderBadge")}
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

      {staleServer && (
        <p className="fl-target-inline-error fl-stale-build-notice" role="alert" data-testid="stale-build-notice">
          {t("omnibar.staleBuild")}
        </p>
      )}

      {backTarget && !targetOpen && !switchingTarget && (
        <div className="fl-target-back-row" data-testid="target-back-row">
          <button
            type="button"
            className="fl-target-back-btn fl-glass-surface"
            data-testid="target-back"
            onClick={() => void runSwitch(backTarget.payload).then((ok) => ok && onDismissBack())}
          >
            <Undo2 size={12} className="fl-flip-in-rtl" />
            <span>
              <Trans
                k="omnibar.back.label"
                values={{
                  target: (
                    <bdi dir="ltr">
                      {abbreviateMiddle(backTarget.label, TARGET_LABEL_MAX_CHARS[mode])}
                    </bdi>
                  )
                }}
              />
            </span>
          </button>
          <button
            type="button"
            className="fl-target-back-dismiss"
            onClick={onDismissBack}
            aria-label={t("omnibar.back.dismiss")}
            title={t("omnibar.back.dismiss")}
          >
            <X size={11} />
          </button>
        </div>
      )}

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
            data-testid="target-popover"
          >
            <form
              onSubmit={(e) => void handleTargetSubmit(e)}
              className="fl-sidebar-omni-form"
            >
              <input
                ref={targetInputRef}
                type="text"
                value={rawTargetInput}
                onChange={(e) => {
                  setRawTargetInput(e.target.value);
                  setSwitchError(null);
                }}
                placeholder={t("omnibar.target.inputPlaceholder")}
                dir={rawTargetInput ? "auto" : undefined}
                className="fl-lux-input"
                data-testid="target-input"
              />
              <button
                type="submit"
                className="fl-btn fl-btn-primary fl-btn-sm"
                disabled={!rawTargetInput.trim() || switchingTarget}
                data-testid="target-load"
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

            {switchError && (
              <p
                className="fl-target-inline-error"
                role="alert"
                dir="auto"
                data-testid="target-switch-error"
              >
                {switchError}
              </p>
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

            <div className="fl-sidebar-omni-tabs" role="tablist">
              {isGitRepository && (
                <>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={popoverTab === "prs"}
                    className={`fl-omnibox-tab ${popoverTab === "prs" ? "is-active" : ""}`}
                    onClick={() => selectTab("prs")}
                    data-testid="target-tab-prs"
                  >
                    {t("omnibar.tabs.prs", {
                      count: snapshot.target.openPullRequests?.length ?? 0
                    })}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={popoverTab === "branches"}
                    className={`fl-omnibox-tab ${popoverTab === "branches" ? "is-active" : ""}`}
                    onClick={() => selectTab("branches")}
                    data-testid="target-tab-branches"
                  >
                    {t("omnibar.tabs.branches", {
                      count: snapshot.target.availableBranches?.length ?? 0
                    })}
                  </button>
                </>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={popoverTab === "local"}
                className={`fl-omnibox-tab ${popoverTab === "local" ? "is-active" : ""}`}
                onClick={() => selectTab("local")}
                data-testid="target-tab-local"
              >
                <TerminalSquare size={11} />
                <span>{t("omnibar.tabs.working")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={popoverTab === "recent"}
                className={`fl-omnibox-tab ${popoverTab === "recent" ? "is-active" : ""}`}
                onClick={() => selectTab("recent")}
                data-testid="target-tab-recent"
              >
                <History size={11} />
                <span>{t("omnibar.tabs.recent", { count: otherRecentTargets.length })}</span>
              </button>
            </div>

            {popoverTab === "local" ? (
              <div className="fl-sidebar-omni-list is-local" data-testid="target-local-panel">
                <button
                  type="button"
                  className="fl-sidebar-omni-row is-primary"
                  data-testid="local-working-tree"
                  disabled={switchingTarget}
                  onClick={() =>
                    void runSwitch({
                      kind: "working",
                      input: snapshot.target.repoPath,
                      repoPath: snapshot.target.repoPath
                    })
                  }
                >
                  {isGitRepository ? <FolderGit2 size={12} /> : <Folder size={12} />}
                  <span className="fl-sidebar-omni-row-text" dir="auto">
                    {isGitRepository
                      ? t("omnibar.local.workingTree", { repo: snapshot.target.repoName })
                      : t("omnibar.local.reloadFolder", { repo: snapshot.target.repoName })}
                  </span>
                </button>

                <form
                  onSubmit={(e) => void handleLocalPathSubmit(e)}
                  className="fl-sidebar-omni-form"
                  data-testid="local-path-form"
                >
                  <input
                    type="text"
                    value={localPathInput}
                    onChange={(e) => {
                      setLocalPathInput(e.target.value);
                      setSwitchError(null);
                    }}
                    placeholder={t("omnibar.local.pathPlaceholder")}
                    aria-label={t("omnibar.local.pathLabel")}
                    dir="ltr"
                    className="fl-lux-input"
                    data-testid="local-path-input"
                    spellCheck={false}
                  />
                  <button
                    type="submit"
                    className="fl-btn fl-btn-primary fl-btn-sm"
                    disabled={!localPathInput.trim() || switchingTarget}
                    data-testid="local-path-open"
                  >
                    {t("omnibar.local.open")}
                  </button>
                  <button
                    type="button"
                    className="fl-btn fl-btn-secondary fl-btn-sm"
                    onClick={() => setBrowsing((v) => !v)}
                    aria-expanded={browsing}
                    data-testid="local-browse"
                  >
                    <FolderOpen size={12} />
                    <span>{t("omnibar.local.browse")}</span>
                  </button>
                </form>

                {browsing ? (
                  <DirectoryBrowser
                    recentFolders={recentFolders}
                    disabled={switchingTarget}
                    onOpen={(folderPath) =>
                      void runSwitch({ kind: "working", input: folderPath })
                    }
                    onClose={() => setBrowsing(false)}
                  />
                ) : (
                  <p className="fl-sidebar-omni-hint">{t("omnibar.local.hint")}</p>
                )}

                {!browsing && recentFolders.length > 0 && (
                  <>
                    <span className="fl-step-dig-caption">{t("omnibar.local.recentTitle")}</span>
                    {recentFolders.map((r) => (
                      <RecentTargetRow
                        key={r.id}
                        target={r}
                        disabled={switchingTarget}
                        onOpen={() => void runSwitch(recentTargetPayload(r))}
                      />
                    ))}
                  </>
                )}
              </div>
            ) : popoverTab === "recent" ? (
              <div className="fl-sidebar-omni-list" data-testid="target-recent-panel">
                {otherRecentTargets.length === 0 ? (
                  <p className="fl-sidebar-omni-empty">{t("omnibar.recent.empty")}</p>
                ) : (
                  otherRecentTargets.map((r) => (
                    <RecentTargetRow
                      key={r.id}
                      target={r}
                      disabled={switchingTarget}
                      onOpen={() => void runSwitch(recentTargetPayload(r))}
                    />
                  ))
                )}
              </div>
            ) : popoverTab === "prs" ? (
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
                      disabled={switchingTarget}
                      onClick={() =>
                        void runSwitch({
                          kind: "pr",
                          pr: pr.number,
                          input: pr.url || String(pr.number),
                          repoPath: snapshot.target.repoPath
                        })
                      }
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
                      disabled={switchingTarget}
                      onClick={() => {
                        if (compareBase && compareBase !== b.name) {
                          void runSwitch({
                            kind: "compare",
                            base: compareBase,
                            branch: b.name,
                            input: `${compareBase}...${b.name}`,
                            repoPath: snapshot.target.repoPath
                          });
                        } else {
                          void runSwitch({
                            kind: "branch",
                            branch: b.name,
                            input: b.name,
                            repoPath: snapshot.target.repoPath
                          });
                        }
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

/** One recently opened target: its kind, its name and, for a plain folder, a folder tag. */
function RecentTargetRow({
  target,
  disabled,
  onOpen
}: {
  target: RecentTarget;
  disabled: boolean;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="fl-sidebar-omni-row"
      data-testid="recent-target-row"
      data-target-id={target.id}
      title={target.repoPath}
      disabled={disabled}
      onClick={onOpen}
    >
      <TargetKindIcon kind={target.kind} isGitRepository={target.isGitRepository} />
      <span className="fl-sidebar-omni-row-text" dir="auto">
        {target.label}
      </span>
      {!target.isGitRepository && (
        <span className="fl-mini-tag">{t("omnibar.recent.folderTag")}</span>
      )}
    </button>
  );
}