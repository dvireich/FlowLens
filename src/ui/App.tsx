import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import {
  addPinnedChange,
  applyChanges,
  askDeepQuestion,
  clearAllPinnedChanges,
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
import { CommandComposer } from "./components/CommandComposer";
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
  DeepQuestionRequest,
  FlowLensSettings,
  FlowLensSnapshot,
  PinnedChangeItem,
  QuestionThreadItem,
  SelectedElement,
  UiTheme,
  WorkspaceLens,
  ZoomRung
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
  const [settings, setSettings] = useState<FlowLensSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  // Continuous 4-Rung Comprehension State (`scenarios` default lens, Rung 1..4)
  const [lens, setLens] = useState<WorkspaceLens>("scenarios");
  const [activeRung, setActiveRung] = useState<ZoomRung>(1);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [zoomPercent, setZoomPercent] = useState<number>(85);
  const [requestedRungCmd, setRequestedRungCmd] = useState<{
    seq: number;
    rung: ZoomRung;
  } | null>(null);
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
      const loadedSettings = await fetchSettings(snap);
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

  // Keep activeScenarioId / activeStepId synchronized when snapshot loads or changes
  useEffect(() => {
    if (!snapshot) return;
    const ranked = resolveSnapshotScenarios(snapshot);
    if (ranked.length === 0) return;
    setActiveScenarioId((curr) => {
      if (curr && ranked.some((s) => s.id === curr)) {
        return curr;
      }
      return ranked[0].id;
    });
  }, [snapshot]);

  const handleSelectRung = useCallback((rung: ZoomRung) => {
    setActiveRung(rung);
    if (rung !== 4) {
      setActiveLine(null);
    } else if (typeof window !== "undefined" && window.innerWidth < 980) {
      setSidebarCollapsed(true);
    }
    setRequestedRungCmd((prev) => ({
      seq: (prev?.seq ?? 0) + 1,
      rung
    }));
  }, []);

  const handleChangeLens = useCallback((nextLens: WorkspaceLens) => {
    setLens(nextLens);
    setActiveLine(null);
    setRequestedRungCmd((prev) => ({
      seq: (prev?.seq ?? 0) + 1,
      rung: 1
    }));
    setActiveRung(1);
  }, []);

  const handleViewportAutoRungChange = useCallback(
    (rung: ZoomRung, pct: number) => {
      setActiveRung(rung);
      setZoomPercent(pct);
    },
    []
  );

  const handleViewportZoomPercent = useCallback((pct: number) => {
    setZoomPercent(pct);
  }, []);

  const handleDrillScenario = useCallback(
    (scenarioId: string, rung: ZoomRung) => {
      setActiveScenarioId(scenarioId);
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
      setActiveLine(null);
      setActiveRung(rung);
      setRequestedRungCmd((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        rung
      }));
    },
    [snapshot]
  );

  const handleDrillStep = useCallback(
    (stepId: string, rung: ZoomRung, line?: number | null) => {
      setActiveStepId(stepId);
      setActiveLine(line ?? null);
      setActiveRung(rung);
      setRequestedRungCmd((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        rung
      }));
    },
    []
  );

  // Auto-collapse LeftSidebar into sleek 52px Icon Rail on narrow screens (<960px) when a right drawer opens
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        Boolean(target?.isContentEditable);

      if (e.key === "Escape" && !settingsOpen) {
        setRightPanel(null);
        setSelected(null);
        return;
      }

      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (e.key === "1") {
        handleSelectRung(1);
      } else if (e.key === "2") {
        handleSelectRung(2);
      } else if (e.key === "3") {
        handleSelectRung(3);
      } else if (e.key === "4") {
        handleSelectRung(4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen, handleSelectRung]);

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

  const handleDrillDownStage = useCallback(
    (_stageId: string) => {
      setLens("system-map");
      handleSelectRung(2);
    },
    [handleSelectRung]
  );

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
      setLens("system-map");
      handleSelectRung(3);
      setSelected({ kind: "node", id: nodeId });
      openRightPanel("inspector");
    },
    [handleSelectRung, openRightPanel]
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
        setActiveScenarioId(null);
        setActiveStepId(null);
        setActiveLine(null);
        handleSelectRung(1);
      } catch (err) {
        showTransientError(
          err instanceof Error ? err.message : "Failed to switch target."
        );
      } finally {
        setSwitchingTarget(false);
      }
    },
    [showTransientError, handleSelectRung]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const nextSnap = await refreshSnapshot();
      setSnapshot(nextSnap);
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
    },
    [snapshot]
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
      setLens("scenarios");
      setActiveScenarioId(scenarioId);
      if (stepId) {
        setActiveStepId(stepId);
      }
      setActiveRung(2);
      setRequestedRungCmd((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        rung: 2
      }));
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
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
          lens={lens}
          onChangeLens={handleChangeLens}
          activeRung={activeRung}
          zoomPercent={zoomPercent}
          onSelectRung={handleSelectRung}
          activeScenarioId={activeScenarioId}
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
        />

        <div className="fl-canvas-area">
          <Suspense fallback={null}>
            <UnifiedFlowCanvas
              snapshot={snapshot}
              lens={lens}
              activeRung={activeRung}
              activeScenarioId={activeScenarioId}
              activeStepId={activeStepId}
              activeLine={activeLine}
              selected={selected}
              requestedRungCommand={requestedRungCmd}
              onlyChanged={onlyChanged}
              searchQuery={searchQuery}
              highlightHotspots={highlightHotspots}
              onSelectRung={handleSelectRung}
              onViewportAutoRungChange={handleViewportAutoRungChange}
              onViewportZoomPercent={handleViewportZoomPercent}
              onDrillScenario={handleDrillScenario}
              onDrillStep={handleDrillStep}
              onPlayheadStepChange={(stepId) => setActiveStepId(stepId)}
              onChangeActiveLine={setActiveLine}
              onResetFilters={() => {
                setOnlyChanged(false);
                setSearchQuery("");
              }}
              onSelectElement={handleSelectElement}
              onOpenImprovement={handleOpenImprovement}
            />
          </Suspense>

          <CommandComposer
            snapshot={snapshot}
            activeRung={activeRung}
            language={language}
            applyingAgent={applyingAgent}
            externalModeTrigger={composerTrigger}
            onAskSystem={askDeepQuestion}
            onFocusMatchedScenario={handleFocusMatchedScenario}
            onBuildFeature={handleApplyAgent}
          />
        </div>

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
                  setLens("system-map");
                  handleSelectRung(1);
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
