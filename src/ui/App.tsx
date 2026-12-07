import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import {
  addPinnedChange,
  applyChanges,
  askDeepQuestion,
  clearAllPinnedChanges,
  connectAccount,
  disconnectAccount,
  fetchAuthStatus,
  fetchSettings,
  fetchSnapshot,
  mergePullRequest,
  refreshSnapshot,
  removePinnedChange,
  saveSettings,
  subscribeToLiveEvents,
  switchTarget
} from "./api";
import { AgentRunBanner } from "./components/AgentRunBanner";
import { CodeSheet } from "./components/CodeSheet";
import { CommandComposer } from "./components/CommandComposer";
import {
  closeConceptPopup,
  ConceptOverlayHost,
  isConceptPopupOpen
} from "./components/ConceptText";
import { registerDynamicConcepts } from "./concepts";
import { LeftSidebar } from "./components/LeftSidebar";
import { createDemoSnapshot, DEFAULT_SETTINGS } from "./demoData";

const UnifiedFlowCanvas = lazy(() =>
  import("./components/UnifiedFlowCanvas").then((m) => ({
    default: m.UnifiedFlowCanvas
  }))
);
const InspectorDrawer = lazy(() =>
  import("./components/InspectorDrawer").then((m) => ({
    default: m.InspectorDrawer
  }))
);
const ImprovementsDrawer = lazy(() =>
  import("./components/ImprovementsDrawer").then((m) => ({
    default: m.ImprovementsDrawer
  }))
);
const ChangeQueueDrawer = lazy(() =>
  import("./components/ChangeQueueDrawer").then((m) => ({
    default: m.ChangeQueueDrawer
  }))
);
const SettingsModal = lazy(() =>
  import("./components/SettingsModal").then((m) => ({
    default: m.SettingsModal
  }))
);
import type {
  AgentRunState,
  ApplyChangesRequest,
  AuthStatusPayload,
  CodeSheetState,
  DeepQuestionRequest,
  ExplorerView,
  FlowLensSettings,
  FlowLensSnapshot,
  PinnedChangeItem,
  QuestionThreadItem,
  SelectedElement,
  UiTheme
} from "./types";
import { resolveSnapshotScenarios } from "./layout";

type RightPanelKind = "inspector" | "improvements" | "queue" | null;

function applyDocumentTheme(theme: UiTheme): void {
  if (typeof document === "undefined") {
    return;
  }
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : theme;
  document.documentElement.setAttribute("data-theme", resolved);
  try {
    localStorage.setItem("flowlens.theme", theme);
  } catch {
    // Ignore storage quota errors
  }
}

export function App() {
  const [snapshot, setSnapshot] = useState<FlowLensSnapshot | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null);
  const [settings, setSettings] = useState<FlowLensSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  // Clean Self-Evident Explorer State (`overview` = Complete World Map with in-place flow expansion | `components`)
  const [view, setView] = useState<ExplorerView>("overview");
  const [expandedFlowIds, setExpandedFlowIds] = useState<Set<string>>(
    () => new Set()
  );
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [selectedSubsystemId, setSelectedSubsystemId] = useState<string | null>(
    null
  );
  const [navigationSeq, setNavigationSeq] = useState<number>(0);
  const [unreachedFocusSeq, setUnreachedFocusSeq] = useState<number>(0);
  const [walkthroughTriggerSeq, setWalkthroughTriggerSeq] = useState<number>(0);
  const [codeSheet, setCodeSheet] = useState<CodeSheetState | null>(null);

  const [inspectorAction, setInspectorAction] = useState<{
    seq: number;
    tab?: "overview" | "connections" | "ask";
    focusChangeBox?: boolean;
  } | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth < 740 : false
  );
  const [onlyChanged, setOnlyChanged] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selected, setSelected] = useState<SelectedElement | null>(null);
  const [focusedImprovementId, setFocusedImprovementId] = useState<
    string | null
  >(null);
  const [rightPanel, setRightPanel] = useState<RightPanelKind>(null);
  const [highlightHotspots, setHighlightHotspots] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [sseConnected, setSseConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [switchingTarget, setSwitchingTarget] = useState(false);
  const [submittingPin, setSubmittingPin] = useState(false);
  const [applyingAgent, setApplyingAgent] = useState(false);
  const [agentRun, setAgentRun] = useState<AgentRunState | null>(null);
  const [questions, setQuestions] = useState<QuestionThreadItem[]>([]);
  const [composerTrigger, setComposerTrigger] = useState<{
    seq: number;
    mode: "ask" | "build";
    initialPrompt?: string;
  } | null>(null);

  const showTransientError = useCallback((msg: string) => {
    setToastError(msg);
    window.setTimeout(() => {
      setToastError((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { snapshot: snap } = await fetchSnapshot();
      setSnapshot(snap);
      if (snap.activeAgentRun) {
        setAgentRun(snap.activeAgentRun);
      }
      const [loadedSettings, loadedAuth] = await Promise.all([
        fetchSettings(snap),
        fetchAuthStatus(snap)
      ]);
      setAuthStatus(loadedAuth);
      const savedTheme =
        (typeof localStorage !== "undefined" &&
          (localStorage.getItem("flowlens.theme") as UiTheme | null)) ||
        loadedSettings.preferences.theme;
      const mergedSettings: FlowLensSettings = {
        ...loadedSettings,
        preferences: {
          ...loadedSettings.preferences,
          theme: savedTheme
        }
      };
      setSettings(mergedSettings);
      applyDocumentTheme(mergedSettings.preferences.theme);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Unable to reach FlowLens local server (/api/snapshot)."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    const unsubscribe = subscribeToLiveEvents({
      onSnapshot: (nextSnap) => {
        setSnapshot(nextSnap);
        if (nextSnap.activeAgentRun) {
          setAgentRun(nextSnap.activeAgentRun);
        }
      },
      onAgentRun: (run) => {
        setAgentRun(run);
      },
      onConnectionChange: (connected) => {
        setSseConnected(connected);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    applyDocumentTheme(settings.preferences.theme);
  }, [settings.preferences.theme]);

  // Synchronize activeScenarioId & dynamic concepts when snapshot loads or changes
  useEffect(() => {
    if (!snapshot) return;
    registerDynamicConcepts(snapshot.concepts);
    const ranked = resolveSnapshotScenarios(snapshot);
    if (ranked.length === 0) return;
    setActiveScenarioId((curr) => {
      if (curr && ranked.some((s) => s.id === curr)) {
        return curr;
      }
      return ranked[0].id;
    });
  }, [snapshot]);

  const getReturnLabel = useCallback(
    (v: ExplorerView): string => {
      if (v === "components") return "Back to Components";
      if (expandedFlowIds.size > 0) return "Back to Flow";
      return "Back to All Flows";
    },
    [expandedFlowIds.size]
  );

  const handleChangeView = useCallback((nextView: ExplorerView) => {
    if (nextView === "overview") {
      setExpandedFlowIds(new Set());
    }
    setView(nextView);
    setCodeSheet(null);
    setNavigationSeq((s) => s + 1);
  }, []);

  const handleSelectScenario = useCallback(
    (scenarioId: string) => {
      setActiveScenarioId(scenarioId);
      setExpandedFlowIds((prev) => {
        const next = new Set(prev);
        next.add(scenarioId);
        return next;
      });
      if (snapshot) {
        const scen = resolveSnapshotScenarios(snapshot).find(
          (s) => s.id === scenarioId
        );
        const firstStep =
          scen?.steps.find((st) => st.diffStatus !== "unchanged") ??
          scen?.steps[0];
        if (firstStep) {
          setActiveStepId(firstStep.id);
        }
      }
      if (typeof window !== "undefined" && window.innerWidth < 920) {
        setSidebarCollapsed(true);
      }
      setView("overview");
      setCodeSheet(null);
      setNavigationSeq((s) => s + 1);
    },
    [snapshot]
  );

  const handleCollapseFlowRegion = useCallback((scenarioId: string) => {
    setExpandedFlowIds((prev) => {
      const next = new Set(prev);
      next.delete(scenarioId);
      return next;
    });
    setNavigationSeq((s) => s + 1);
  }, []);

  const handleSelectStepFromSidebar = useCallback(
    (scenarioId: string, stepId: string) => {
      setActiveScenarioId(scenarioId);
      setActiveStepId(stepId);
      setExpandedFlowIds((prev) => {
        const next = new Set(prev);
        next.add(scenarioId);
        return next;
      });
      if (view !== "overview") {
        setView("overview");
      }
      setNavigationSeq((s) => s + 1);
    },
    [view]
  );

  const handleFocusUnreached = useCallback(() => {
    if (view !== "overview") {
      setView("overview");
    }
    setCodeSheet(null);
    setUnreachedFocusSeq((s) => s + 1);
  }, [view]);

  const handleOpenStepCode = useCallback(
    (scenarioId: string, stepId: string, line?: number | null) => {
      setActiveScenarioId(scenarioId);
      setActiveStepId(stepId);
      setCodeSheet({
        lens: "scenarios",
        scenarioId,
        stepId,
        line: line ?? null,
        returnLabel: getReturnLabel(view === "overview" ? "overview" : "flow")
      });
    },
    [getReturnLabel, view]
  );

  const handleOpenNodeCode = useCallback(
    (nodeId: string, methodId?: string | null) => {
      setCodeSheet({
        lens: "system-map",
        nodeId,
        methodId: methodId ?? null,
        line: null,
        returnLabel: getReturnLabel(view)
      });
    },
    [getReturnLabel, view]
  );

  const handleOpenCodeFromElement = useCallback(
    (el: SelectedElement) => {
      if (el.kind === "step") {
        handleOpenStepCode(el.scenarioId, el.stepId);
      } else if (el.kind === "scenario") {
        const scen = snapshot
          ? resolveSnapshotScenarios(snapshot).find((s) => s.id === el.id)
          : null;
        if (scen && scen.steps[0]) {
          handleOpenStepCode(scen.id, scen.steps[0].id);
        }
      } else if (el.kind === "node") {
        handleOpenNodeCode(el.id);
      } else if (el.kind === "method") {
        handleOpenNodeCode(el.nodeId, el.methodId);
      } else if (el.kind === "stage" && snapshot) {
        const stg = snapshot.mainFlow.stages.find((s) => s.id === el.id);
        if (stg?.nodeIds[0]) {
          handleOpenNodeCode(stg.nodeIds[0]);
        }
      }
    },
    [handleOpenNodeCode, handleOpenStepCode, snapshot]
  );

  // Auto-collapse LeftSidebar into sleek 54px Icon Rail on narrow screens (<960px) when a right drawer opens
  const openRightPanel = useCallback((panel: RightPanelKind) => {
    setRightPanel(panel);
    if (
      panel !== null &&
      typeof window !== "undefined" &&
      window.innerWidth < 960
    ) {
      setSidebarCollapsed(true);
    }
  }, []);

  // Priority Escape Handler: Concept Popup -> CodeSheet (0ms instant back!) -> Settings -> Right Drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isConceptPopupOpen()) {
        e.preventDefault();
        closeConceptPopup();
        return;
      }
      if (codeSheet) {
        e.preventDefault();
        setCodeSheet(null);
        return;
      }
      if (settingsOpen) {
        return;
      }
      setRightPanel(null);
      setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [codeSheet, settingsOpen]);

  const handleSelectElement = useCallback(
    (
      el: SelectedElement | null,
      options?: {
        tab?: "overview" | "connections" | "ask";
        focusChangeBox?: boolean;
      }
    ) => {
      setSelected(el);
      if (el) {
        if (options?.tab || options?.focusChangeBox) {
          setInspectorAction((prev) => ({
            seq: (prev?.seq ?? 0) + 1,
            tab: options.tab,
            focusChangeBox: options.focusChangeBox
          }));
        }
        openRightPanel("inspector");
      } else {
        setRightPanel((prev) => (prev === "inspector" ? null : prev));
      }
    },
    [openRightPanel]
  );

  const handleDrillDownStage = useCallback((_stageId: string) => {
    setView("components");
    setNavigationSeq((s) => s + 1);
  }, []);

  const handleOpenImprovement = useCallback(
    (improvementId: string) => {
      setFocusedImprovementId(improvementId);
      setHighlightHotspots(true);
      openRightPanel("improvements");
    },
    [openRightPanel]
  );

  const handleFocusNodeOnGraph = useCallback(
    (nodeId: string) => {
      setView("components");
      setNavigationSeq((s) => s + 1);
      setSelected({ kind: "node", id: nodeId });
      openRightPanel("inspector");
    },
    [openRightPanel]
  );

  const handleSwitchTarget = useCallback(
    async (payload: {
      input?: string;
      kind?: FlowLensSnapshot["target"]["kind"];
      branch?: string;
      base?: string;
      pr?: number | string;
    }) => {
      setSwitchingTarget(true);
      try {
        const nextSnap = await switchTarget(payload);
        setSnapshot(nextSnap);
        setSelected(null);
        setCodeSheet(null);
        setActiveScenarioId(null);
        setActiveStepId(null);
        setSelectedSubsystemId(null);
        setView("overview");
        setNavigationSeq((s) => s + 1);
      } catch (err) {
        showTransientError(
          err instanceof Error ? err.message : "Failed to switch target."
        );
      } finally {
        setSwitchingTarget(false);
      }
    },
    [showTransientError]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [nextSnap, nextAuth] = await Promise.all([
        refreshSnapshot(),
        fetchAuthStatus()
      ]);
      setSnapshot(nextSnap);
      setAuthStatus(nextAuth);
    } catch (err) {
      showTransientError(
        err instanceof Error ? err.message : "Failed to refresh snapshot."
      );
    } finally {
      setRefreshing(false);
    }
  }, [showTransientError]);

  const handleAskQuestion = useCallback(async (req: DeepQuestionRequest) => {
    const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const pendingItem: QuestionThreadItem = {
      id,
      elementType: req.elementType,
      elementId: req.elementId,
      question: req.question,
      referencedFiles: [],
      loading: true,
      askedAt: new Date().toISOString()
    };
    setQuestions((prev) => [pendingItem, ...prev]);

    try {
      const res = await askDeepQuestion(req);
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === id
            ? {
                ...q,
                loading: false,
                answer: res.answer,
                provider: res.provider,
                referencedFiles: res.referencedFiles
              }
            : q
        )
      );
    } catch (err) {
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === id
            ? {
                ...q,
                loading: false,
                error:
                  err instanceof Error
                    ? err.message
                    : "Failed to answer question."
              }
            : q
        )
      );
    }
  }, []);

  const handlePinChange = useCallback(
    async (input: Omit<PinnedChangeItem, "id" | "createdAt">) => {
      setSubmittingPin(true);
      try {
        const { item, snapshot: nextSnap } = await addPinnedChange(input);
        if (nextSnap) {
          setSnapshot(nextSnap);
        } else if (item) {
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  pinnedChanges: [...prev.pinnedChanges, item]
                }
              : prev
          );
        }
      } catch (err) {
        showTransientError(
          err instanceof Error ? err.message : "Failed to pin change."
        );
      } finally {
        setSubmittingPin(false);
      }
    },
    [showTransientError]
  );

  const handleRemovePinned = useCallback(
    async (id: string) => {
      try {
        const { snapshot: nextSnap } = await removePinnedChange(id);
        if (nextSnap) {
          setSnapshot(nextSnap);
        } else {
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  pinnedChanges: prev.pinnedChanges.filter((p) => p.id !== id)
                }
              : prev
          );
        }
      } catch (err) {
        showTransientError(
          err instanceof Error ? err.message : "Failed to remove item."
        );
      }
    },
    [showTransientError]
  );

  const handleClearQueue = useCallback(async () => {
    try {
      await clearAllPinnedChanges();
      setSnapshot((prev) =>
        prev ? { ...prev, pinnedChanges: [] } : prev
      );
    } catch (err) {
      showTransientError(
        err instanceof Error ? err.message : "Failed to clear queue."
      );
    }
  }, [showTransientError]);

  const handleApplyAgent = useCallback(
    async (req: ApplyChangesRequest) => {
      setApplyingAgent(true);
      setAgentRun({
        runId: `pending-${Date.now()}`,
        status: "running",
        mode: req.mode,
        startedAt: new Date().toISOString(),
        step:
          req.mode === "pr"
            ? "Preparing worktree branch and invoking coding agent..."
            : "Applying requested changes to working tree...",
        logs: []
      });

      try {
        const { run, snapshot: nextSnap } = await applyChanges(req);
        if (run) {
          setAgentRun(run);
        }
        if (nextSnap) {
          setSnapshot(nextSnap);
        } else {
          const refreshed = await refreshSnapshot().catch(() => null);
          if (refreshed) {
            setSnapshot(refreshed);
          }
        }
      } catch (err) {
        setAgentRun((prev) =>
          prev
            ? {
                ...prev,
                status: "failed",
                error:
                  err instanceof Error
                    ? err.message
                    : "Agent execution failed."
              }
            : null
        );
      } finally {
        setApplyingAgent(false);
      }
    },
    []
  );

  const handleSaveSettings = useCallback(
    async (next: FlowLensSettings) => {
      const saved = await saveSettings(next, snapshot);
      setSettings(saved);
      applyDocumentTheme(saved.preferences.theme);
      const updatedAuth = await fetchAuthStatus(snapshot);
      setAuthStatus(updatedAuth);
    },
    [snapshot]
  );

  const handleConnectAccount = useCallback(
    async (params: {
      provider: "github" | "azdo";
      mode?: "ambient" | "token" | "web";
      token?: string;
      hostOrOrg?: string;
    }) => {
      try {
        const nextAuth = await connectAccount(params);
        setAuthStatus(nextAuth);
        const refreshed = await refreshSnapshot().catch(() => null);
        if (refreshed) {
          setSnapshot(refreshed);
        }
      } catch (err) {
        showTransientError(
          err instanceof Error ? err.message : "Failed to connect account."
        );
      }
    },
    [showTransientError]
  );

  const handleDisconnectAccount = useCallback(
    async (provider: "github" | "azdo") => {
      try {
        const nextAuth = await disconnectAccount(provider);
        setAuthStatus(nextAuth);
        const refreshed = await refreshSnapshot().catch(() => null);
        if (refreshed) {
          setSnapshot(refreshed);
        }
      } catch (err) {
        showTransientError(
          err instanceof Error ? err.message : "Failed to sign out."
        );
      }
    },
    [showTransientError]
  );

  const handleMergePullRequest = useCallback(
    async (mergeMethod: "squash" | "merge" | "rebase") => {
      try {
        const res = await mergePullRequest({
          prNumber: snapshot?.target.prMetadata?.number,
          mergeMethod
        });
        if (res.snapshot) {
          setSnapshot(res.snapshot);
        } else {
          const nextSnap = await refreshSnapshot().catch(() => null);
          if (nextSnap) {
            setSnapshot(nextSnap);
          }
        }
      } catch (err) {
        showTransientError(
          err instanceof Error ? err.message : "Failed to merge Pull Request."
        );
      }
    },
    [snapshot?.target.prMetadata?.number, showTransientError]
  );

  const handleFocusMatchedScenario = useCallback(
    (scenarioId: string, stepId?: string) => {
      setActiveScenarioId(scenarioId);
      setExpandedFlowIds((prev) => {
        const next = new Set(prev);
        next.add(scenarioId);
        return next;
      });
      if (stepId) {
        setActiveStepId(stepId);
      }
      setView("overview");
      setCodeSheet(null);
      setNavigationSeq((s) => s + 1);
    },
    []
  );

  if (loading && !snapshot) {
    return (
      <div className="fl-fullscreen-state">
        <div className="fl-loader-card">
          <Loader2 size={24} className="fl-spin is-violet-icon" />
          <h2>Synthesizing System Flow &amp; Architecture Graph</h2>
          <p>Analyzing symbols, call chains, and diff blast radius...</p>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="fl-fullscreen-state">
        <div className="fl-loader-card is-error">
          <AlertCircle size={26} className="is-rose-icon" />
          <h2>FlowLens Backend Unreachable</h2>
          <p>{loadError || "Start the FlowLens server and retry."}</p>
          <div className="fl-error-actions">
            <button
              type="button"
              className="fl-btn fl-btn-primary"
              onClick={() => void loadInitial()}
            >
              <RefreshCw size={14} />
              <span>Retry Connection</span>
            </button>
            <button
              type="button"
              className="fl-btn fl-btn-secondary"
              onClick={() => {
                setSnapshot(createDemoSnapshot());
                setLoadError(null);
              }}
            >
              <span>Explore Interactive Demo Snapshot</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const language = settings.preferences.language;

  return (
    <div
      className="fl-app-root"
      dir={language === "he" ? "rtl" : "ltr"}
    >
      {toastError && (
        <div className="fl-toast-error" role="alert">
          <AlertCircle size={14} />
          <span>{toastError}</span>
        </div>
      )}

      {agentRun && (
        <AgentRunBanner
          run={agentRun}
          currentTargetUrl={snapshot.target.prMetadata?.url}
          onInspectCreatedPr={(prUrl, prNumber) =>
            void handleSwitchTarget({
              kind: "pr",
              pr: prNumber,
              input: prUrl
            })
          }
          onDismiss={() => setAgentRun(null)}
        />
      )}

      <main className="fl-workspace">
        <LeftSidebar
          snapshot={snapshot}
          authStatus={authStatus}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
          view={view}
          expandedFlowIds={expandedFlowIds}
          onChangeView={handleChangeView}
          activeScenarioId={activeScenarioId}
          activeStepId={activeStepId}
          onSelectScenario={handleSelectScenario}
          onSelectStep={handleSelectStepFromSidebar}
          onOpenStepCode={handleOpenStepCode}
          onFocusUnreached={handleFocusUnreached}
          onSelectNode={(nodeId) =>
            handleSelectElement({ kind: "node", id: nodeId })
          }
          onOpenNodeCode={handleOpenNodeCode}
          selectedSubsystemId={selectedSubsystemId}
          onSelectSubsystem={setSelectedSubsystemId}
          onlyChanged={onlyChanged}
          onToggleOnlyChanged={(v) => setOnlyChanged(v)}
          searchQuery={searchQuery}
          onChangeSearchQuery={setSearchQuery}
          sseConnected={sseConnected}
          refreshing={refreshing}
          switchingTarget={switchingTarget}
          improvementsOpen={rightPanel === "improvements"}
          queueOpen={rightPanel === "queue"}
          language={language}
          onSwitchTarget={handleSwitchTarget}
          onStartChangeWalkthrough={() =>
            setWalkthroughTriggerSeq((s) => s + 1)
          }
          onRefresh={() => void handleRefresh()}
          onToggleImprovements={() =>
            openRightPanel(
              rightPanel === "improvements" ? null : "improvements"
            )
          }
          onToggleQueue={() =>
            openRightPanel(rightPanel === "queue" ? null : "queue")
          }
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenBuildComposer={() =>
            setComposerTrigger((prev) => ({
              seq: (prev?.seq ?? 0) + 1,
              mode: "build"
            }))
          }
          onMergePullRequest={handleMergePullRequest}
          onConnectAccount={handleConnectAccount}
          onDisconnectAccount={handleDisconnectAccount}
        />

        <div className="fl-canvas-area">
          <Suspense fallback={null}>
            <UnifiedFlowCanvas
              snapshot={snapshot}
              view={view}
              expandedFlowIds={expandedFlowIds}
              activeScenarioId={activeScenarioId}
              activeStepId={activeStepId}
              selectedSubsystemId={selectedSubsystemId}
              selected={selected}
              navigationSeq={navigationSeq}
              unreachedFocusSeq={unreachedFocusSeq}
              walkthroughTriggerSeq={walkthroughTriggerSeq}
              onlyChanged={onlyChanged}
              searchQuery={searchQuery}
              highlightHotspots={highlightHotspots}
              onChangeView={handleChangeView}
              onSelectScenario={handleSelectScenario}
              onCollapseFlowRegion={handleCollapseFlowRegion}
              onPlayheadStepChange={(stepId) => setActiveStepId(stepId)}
              onOpenStepCode={handleOpenStepCode}
              onOpenNodeCode={handleOpenNodeCode}
              onResetFilters={() => {
                setOnlyChanged(false);
                setSearchQuery("");
                setSelectedSubsystemId(null);
              }}
              onSelectElement={handleSelectElement}
              onOpenImprovement={handleOpenImprovement}
            />
          </Suspense>

          <CommandComposer
            snapshot={snapshot}
            codeSheetOpen={Boolean(codeSheet)}
            language={language}
            applyingAgent={applyingAgent}
            externalModeTrigger={composerTrigger}
            onAskSystem={askDeepQuestion}
            onFocusMatchedScenario={handleFocusMatchedScenario}
            onBuildFeature={handleApplyAgent}
          />
        </div>

        {codeSheet && (
          <CodeSheet
            snapshot={snapshot}
            state={codeSheet}
            onUpdateState={(patch) =>
              setCodeSheet((prev) => (prev ? { ...prev, ...patch } : null))
            }
            onClose={() => setCodeSheet(null)}
            onOpenInspectorAsk={(el) =>
              handleSelectElement(el, { tab: "ask" })
            }
            onOpenInspectorSteer={(el) =>
              handleSelectElement(el, {
                tab: "overview",
                focusChangeBox: true
              })
            }
            onSelectCollaborator={(nodeId) =>
              handleSelectElement({ kind: "node", id: nodeId })
            }
            onOpenImprovement={handleOpenImprovement}
          />
        )}

        <Suspense fallback={null}>
          {rightPanel === "inspector" && selected && (
            <InspectorDrawer
              snapshot={snapshot}
              selected={selected}
              language={language}
              questions={questions}
              submittingPin={submittingPin}
              applyingAgent={applyingAgent}
              requestedAction={inspectorAction}
              onClose={() => {
                setRightPanel(null);
                setSelected(null);
              }}
              onSelectElement={(el) => {
                setSelected(el);
                openRightPanel("inspector");
              }}
              onDrillDownStage={handleDrillDownStage}
              onOpenImprovement={handleOpenImprovement}
              onAskQuestion={handleAskQuestion}
              onPinChange={handlePinChange}
              onApplyNow={handleApplyAgent}
              onOpenCodeSheet={handleOpenCodeFromElement}
            />
          )}

          {rightPanel === "improvements" && (
            <ImprovementsDrawer
              snapshot={snapshot}
              focusedImprovementId={focusedImprovementId}
              highlightHotspots={highlightHotspots}
              language={language}
              applyingAgent={applyingAgent}
              onToggleHighlightHotspots={() => setHighlightHotspots((v) => !v)}
              onClose={() => setRightPanel(null)}
              onFocusNodeOnGraph={handleFocusNodeOnGraph}
              onAskAboutImprovement={(el) => {
                setSelected(el);
                openRightPanel("inspector");
              }}
              onPinImprovement={handlePinChange}
              onApplyImprovementPr={handleApplyAgent}
            />
          )}

          {rightPanel === "queue" && (
            <ChangeQueueDrawer
              pinnedChanges={snapshot.pinnedChanges}
              language={language}
              applyingAgent={applyingAgent}
              onClose={() => setRightPanel(null)}
              onRemoveItem={handleRemovePinned}
              onClearAll={handleClearQueue}
              onFocusPinnedItem={(item) => {
                if (item.targetType === "stage") {
                  setView("components");
                  setNavigationSeq((s) => s + 1);
                  setSelected({ kind: "stage", id: item.targetId });
                  openRightPanel("inspector");
                } else if (item.targetType === "node") {
                  handleFocusNodeOnGraph(item.targetId);
                } else if (item.targetType === "improvement") {
                  handleOpenImprovement(item.targetId);
                }
              }}
              onExecuteBatch={handleApplyAgent}
            />
          )}
        </Suspense>
      </main>

      <ConceptOverlayHost
        onAskAboutConcept={(term, fullName) =>
          setComposerTrigger((prev) => ({
            seq: (prev?.seq ?? 0) + 1,
            mode: "ask",
            initialPrompt: `How does this project use ${term} (${fullName})?`
          }))
        }
      />

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            snapshot={snapshot}
            initialSettings={settings}
            onSaveSettings={handleSaveSettings}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
