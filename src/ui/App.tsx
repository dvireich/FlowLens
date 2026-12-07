import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import {
  addPinnedChange,
  applyChanges,
  askDeepQuestion,
  clearClientFlowDetailCache,
  connectAccount,
  disconnectAccount,
  fetchAuthStatus,
  fetchFlowDetail,
  fetchSettings,
  fetchSnapshot,
  mergePullRequest,
  refreshSnapshot,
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
import { MapOmnibar } from "./components/MapOmnibar";
import {
  StrataNavigator,
  type LayerVisibilityState,
  type StrataDepthLevel
} from "./components/StrataNavigator";
import { WorldMapCanvas } from "./components/WorldMapCanvas";
import { registerDynamicConcepts } from "./concepts";
import { createDemoSnapshot, DEFAULT_SETTINGS } from "./demoData";
import {
  computeEffectiveFlowCoverage,
  resolveSnapshotScenarios
} from "./layout";
import type {
  AgentRunState,
  ApplyChangesRequest,
  AuthStatusPayload,
  CodeSheetState,
  DeepQuestionRequest,
  FlowLensSettings,
  FlowLensSnapshot,
  MapLayer,
  PinnedChangeItem,
  QuestionThreadItem,
  SelectedElement,
  TriggerKind,
  UiTheme
} from "./types";
import { resolveFallbackLayersFromSnapshot } from "./worldLayoutEngine";

const InspectorDrawer = lazy(() =>
  import("./components/InspectorDrawer").then((m) => ({
    default: m.InspectorDrawer
  }))
);
const SettingsModal = lazy(() =>
  import("./components/SettingsModal").then((m) => ({
    default: m.SettingsModal
  }))
);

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

  // Two Orthogonal Axes:
  // 1. Progressive Zoom / Depth (`L0` System -> `L1` Flow -> `L2` Design -> `L3` Code)
  const [currentDepth, setCurrentDepth] = useState<StrataDepthLevel>(0);
  const [expandedFlowIds, setExpandedFlowIds] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedDesignStepIds, setExpandedDesignStepIds] = useState<
    Set<string>
  >(() => new Set());
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [navigationSeq, setNavigationSeq] = useState<number>(0);
  const [codeSheet, setCodeSheet] = useState<CodeSheetState | null>(null);

  // 2. Thematic MapLayer Stack (`change`, `planned`, `improvements`, `journeys`, `external-services`, `coverage`, custom)
  const [layerState, setLayerState] = useState<LayerVisibilityState>({
    visibleById: {},
    opacityById: {},
    peekingBase: false
  });
  const [scopedLayersByFlowId, setScopedLayersByFlowId] = useState<
    Record<string, MapLayer[]>
  >({});
  const scopedLayersRef = useRef<Record<string, MapLayer[]>>({});
  scopedLayersRef.current = scopedLayersByFlowId;

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeTriggerFilter, setActiveTriggerFilter] = useState<
    TriggerKind | "all"
  >("all");
  const [selected, setSelected] = useState<SelectedElement | null>(null);
  const [inspectorAction, setInspectorAction] = useState<{
    seq: number;
    tab?: "overview" | "connections" | "ask";
    focusChangeBox?: boolean;
  } | null>(null);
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
      const { snapshot: snap } = await fetchSnapshot({ lod: 0 });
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
        clearClientFlowDetailCache();
        setScopedLayersByFlowId({});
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

  const scenarios = useMemo(
    () => (snapshot ? resolveSnapshotScenarios(snapshot) : []),
    [snapshot]
  );

  const coverage = useMemo(
    () =>
      snapshot
        ? computeEffectiveFlowCoverage(snapshot)
        : {
            totalNonTrivialModules: 0,
            coveredModuleIds: [],
            coveredCount: 0,
            unreachedModules: [],
            detectedEntrypointCount: 0,
            synthesizedFlowCount: 0
          },
    [snapshot]
  );

  const layers = useMemo(
    () =>
      snapshot ? resolveFallbackLayersFromSnapshot(snapshot, coverage) : [],
    [snapshot, coverage]
  );

  const scenariosRef = useRef(scenarios);
  scenariosRef.current = scenarios;

  useEffect(() => {
    if (!snapshot?.concepts) return;
    registerDynamicConcepts(snapshot.concepts);
  }, [snapshot?.concepts]);

  useEffect(() => {
    if (scenarios.length === 0) return;
    setActiveFlowId((curr) => {
      if (curr && scenarios.some((s) => s.id === curr)) {
        return curr;
      }
      return scenarios[0]!.id;
    });
  }, [scenarios]);

  const hydrateFlowDetail = useCallback(
    async (flowId: string, forceReload = false) => {
      if (!forceReload && scopedLayersRef.current[flowId] !== undefined) {
        return;
      }
      const detail = await fetchFlowDetail(flowId);
      if (!detail) return;
      const existing = scenariosRef.current.find((s) => s.id === flowId);
      const alreadyHasCode = Boolean(
        existing &&
          existing.steps.length > 0 &&
          existing.steps.every((st) => Boolean(st.codeSnippet))
      );
      startTransition(() => {
        setScopedLayersByFlowId((prev) => ({
          ...prev,
          [flowId]: detail.layers
        }));
        if (!alreadyHasCode) {
          setSnapshot((prev) => {
            if (!prev) return prev;
            const nextScenarios = (prev.scenarios ?? []).map((sc) =>
              sc.id === detail.flow.id ? detail.flow : sc
            );
            const detailNodeById = new Map(detail.nodes.map((n) => [n.id, n]));
            const nextNodes = prev.nodes.map(
              (n) => detailNodeById.get(n.id) ?? n
            );
            return {
              ...prev,
              scenarios: nextScenarios,
              nodes: nextNodes
            };
          });
        }
      });
    },
    []
  );

  const handleDiveIntoFlow = useCallback(
    (flowId: string) => {
      setActiveFlowId(flowId);
      setExpandedFlowIds((prev) => {
        if (prev.has(flowId)) return prev;
        const next = new Set(prev);
        next.add(flowId);
        return next;
      });
      const scen = scenarios.find((s) => s.id === flowId);
      const firstStep =
        scen?.steps.find((st) => st.diffStatus !== "unchanged") ??
        scen?.steps[0];
      if (firstStep) {
        setActiveStepId(firstStep.id);
      }
      void hydrateFlowDetail(flowId);
      setCurrentDepth(1);
      setCodeSheet(null);
      setNavigationSeq((s) => s + 1);
    },
    [scenarios, hydrateFlowDetail]
  );

  const handleCollapseFlow = useCallback((flowId: string) => {
    setExpandedFlowIds((prev) => {
      const next = new Set(prev);
      next.delete(flowId);
      if (next.size === 0) {
        setCurrentDepth(0);
      }
      return next;
    });
    setNavigationSeq((s) => s + 1);
  }, []);

  const handleAutoFoldDepth = useCallback((targetDepth: 0 | 1) => {
    if (targetDepth === 1) {
      setExpandedDesignStepIds((prev) => (prev.size === 0 ? prev : new Set()));
      setCurrentDepth(1);
      setNavigationSeq((s) => s + 1);
      return;
    }
    setExpandedDesignStepIds((prev) => (prev.size === 0 ? prev : new Set()));
    setExpandedFlowIds((prev) => (prev.size === 0 ? prev : new Set()));
    setCurrentDepth(0);
    setNavigationSeq((s) => s + 1);
  }, []);

  const handleToggleStepDesign = useCallback(
    (
      flowId: string,
      stepId: string,
      options?: { forceOpen?: boolean }
    ) => {
      setActiveFlowId(flowId);
      setActiveStepId(stepId);
      setExpandedDesignStepIds((prev) => {
        const next = new Set(prev);
        if (next.has(stepId) && !options?.forceOpen) {
          next.delete(stepId);
          setCurrentDepth(1);
        } else {
          next.add(stepId);
          setCurrentDepth(2);
        }
        return next;
      });
      void hydrateFlowDetail(flowId);
      setNavigationSeq((s) => s + 1);
    },
    [hydrateFlowDetail]
  );

  const handleOpenStepCode = useCallback(
    (flowId: string, stepId: string, line?: number | null) => {
      setActiveFlowId(flowId);
      setActiveStepId(stepId);
      void hydrateFlowDetail(flowId);
      setCodeSheet({
        lens: "scenarios",
        scenarioId: flowId,
        stepId,
        line: line ?? null,
        returnLabel: expandedFlowIds.size > 0 ? "Back to Flow" : "Back to Map"
      });
    },
    [expandedFlowIds.size, hydrateFlowDetail]
  );

  const handleOpenNodeCode = useCallback(
    (nodeId: string, methodId?: string | null) => {
      setCodeSheet({
        lens: "system-map",
        nodeId,
        methodId: methodId ?? null,
        line: null,
        returnLabel: expandedFlowIds.size > 0 ? "Back to Flow" : "Back to Map"
      });
    },
    [expandedFlowIds.size]
  );

  const handleOpenCodeFromElement = useCallback(
    (el: SelectedElement) => {
      if (el.kind === "step") {
        handleOpenStepCode(el.scenarioId, el.stepId);
      } else if (el.kind === "scenario") {
        const scen = scenarios.find((s) => s.id === el.id);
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
    [handleOpenNodeCode, handleOpenStepCode, scenarios, snapshot]
  );

  const handleJumpToDepth = useCallback(
    (depth: StrataDepthLevel) => {
      if (depth === 0) {
        setCodeSheet(null);
        setExpandedDesignStepIds(new Set());
        setExpandedFlowIds(new Set());
        setCurrentDepth(0);
        setNavigationSeq((s) => s + 1);
        return;
      }
      if (depth === 1) {
        setCodeSheet(null);
        setExpandedDesignStepIds(new Set());
        const targetFlowId = activeFlowId ?? scenarios[0]?.id;
        if (targetFlowId) {
          handleDiveIntoFlow(targetFlowId);
        }
        return;
      }
      if (depth === 2) {
        setCodeSheet(null);
        const targetFlow =
          scenarios.find((s) => s.id === activeFlowId) ?? scenarios[0];
        if (!targetFlow) return;
        const targetStep =
          targetFlow.steps.find((st) => st.id === activeStepId) ??
          targetFlow.steps[0];
        setExpandedFlowIds((prev) => new Set(prev).add(targetFlow.id));
        if (targetStep) {
          setActiveStepId(targetStep.id);
          setExpandedDesignStepIds((prev) => new Set(prev).add(targetStep.id));
        }
        setCurrentDepth(2);
        setNavigationSeq((s) => s + 1);
        return;
      }
      // depth === 3 (Code)
      const targetFlow =
        scenarios.find((s) => s.id === activeFlowId) ?? scenarios[0];
      const targetStep =
        targetFlow?.steps.find((st) => st.id === activeStepId) ??
        targetFlow?.steps[0];
      if (targetFlow && targetStep) {
        handleOpenStepCode(targetFlow.id, targetStep.id);
      }
    },
    [activeFlowId, activeStepId, handleDiveIntoFlow, handleOpenStepCode, scenarios]
  );

  // Escape priority: Concept popup -> CodeSheet -> Settings -> Place Card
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
      if (selected) {
        setSelected(null);
        return;
      }
      if (expandedDesignStepIds.size > 0) {
        handleAutoFoldDepth(1);
        return;
      }
      if (expandedFlowIds.size > 0) {
        handleAutoFoldDepth(0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    codeSheet,
    settingsOpen,
    selected,
    expandedDesignStepIds.size,
    expandedFlowIds.size,
    handleAutoFoldDepth
  ]);

  const handleSelectElement = useCallback(
    (
      el: SelectedElement | null,
      options?: {
        tab?: "overview" | "connections" | "ask";
        focusChangeBox?: boolean;
      }
    ) => {
      setSelected(el);
      if (el?.kind === "scenario") {
        setActiveFlowId(el.id);
      } else if (el?.kind === "step") {
        setActiveFlowId(el.scenarioId);
        setActiveStepId(el.stepId);
      }
      if (el && (options?.tab || options?.focusChangeBox)) {
        setInspectorAction((prev) => ({
          seq: (prev?.seq ?? 0) + 1,
          tab: options.tab,
          focusChangeBox: options.focusChangeBox
        }));
      }
    },
    []
  );

  const handleToggleLayerKind = useCallback(
    (kindOrId: string) => {
      setLayerState((prev) => {
        const layerObj = layers.find(
          (l) => l.kind === kindOrId || l.id === kindOrId
        );
        const cur =
          prev.visibleById[kindOrId] ??
          (layerObj ? prev.visibleById[layerObj.id] : undefined) ??
          layerObj?.defaultVisible ??
          false;
        return {
          ...prev,
          visibleById: {
            ...prev.visibleById,
            [kindOrId]: !cur,
            ...(layerObj ? { [layerObj.id]: !cur } : {})
          }
        };
      });
    },
    [layers]
  );

  const handleChangeLayerOpacity = useCallback(
    (kindOrId: string, opacity: number) => {
      const clamped = Math.max(0.1, Math.min(1, opacity));
      setLayerState((prev) => {
        const layerObj = layers.find(
          (l) => l.kind === kindOrId || l.id === kindOrId
        );
        return {
          ...prev,
          opacityById: {
            ...prev.opacityById,
            [kindOrId]: clamped,
            ...(layerObj ? { [layerObj.id]: clamped } : {})
          }
        };
      });
    },
    [layers]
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
        clearClientFlowDetailCache();
        const nextSnap = await switchTarget(payload);
        setSnapshot(nextSnap);
        setSelected(null);
        setCodeSheet(null);
        setExpandedFlowIds(new Set());
        setExpandedDesignStepIds(new Set());
        setCurrentDepth(0);
        setActiveTriggerFilter("all");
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
      clearClientFlowDetailCache();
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
    async (draft: Omit<PinnedChangeItem, "id" | "createdAt">) => {
      setSubmittingPin(true);
      try {
        const { item, snapshot: nextSnap } = await addPinnedChange(draft);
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
        clearClientFlowDetailCache();
        setScopedLayersByFlowId({});
        // Automatically make the Planned Changes layer visible so the user sees their proposal sheet on the map!
        setLayerState((prev) => ({
          ...prev,
          visibleById: {
            ...prev.visibleById,
            planned: true,
            "layer-planned": true
          }
        }));
        if (activeFlowId && expandedFlowIds.has(activeFlowId)) {
          void hydrateFlowDetail(activeFlowId, true);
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

  const handleApplyAgent = useCallback(async (req: ApplyChangesRequest) => {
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
                err instanceof Error ? err.message : "Agent execution failed."
            }
          : null
      );
    } finally {
      setApplyingAgent(false);
    }
  }, []);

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

  const activeFlowObj = useMemo(
    () => scenarios.find((s) => s.id === activeFlowId) ?? scenarios[0] ?? null,
    [scenarios, activeFlowId]
  );
  const activeStepObj = useMemo(
    () =>
      activeFlowObj?.steps.find((st) => st.id === activeStepId) ??
      activeFlowObj?.steps[0] ??
      null,
    [activeFlowObj, activeStepId]
  );

  const askScope = useMemo(() => {
    const selectedFlowId =
      selected?.kind === "scenario"
        ? selected.id
        : selected?.kind === "step"
          ? selected.scenarioId
          : null;
    const scopedFlow = selectedFlowId
      ? scenarios.find((s) => s.id === selectedFlowId)
      : currentDepth >= 1
        ? activeFlowObj
        : null;
    return scopedFlow ? { flowId: scopedFlow.id, title: scopedFlow.title } : null;
  }, [selected, scenarios, currentDepth, activeFlowObj]);

  const allLoadedLayers = useMemo(() => {
    const out: MapLayer[] = [...layers];
    for (const fl of Object.values(scopedLayersByFlowId)) {
      out.push(...fl);
    }
    return out;
  }, [layers, scopedLayersByFlowId]);

  const activeDepthLayers = useMemo(() => {
    if (currentDepth >= 1 && activeFlowObj) {
      const flowScoped = scopedLayersByFlowId[activeFlowObj.id];
      if (flowScoped) {
        const l1Layers = flowScoped.filter((l) => l.depthLevel === 1);
        const byKind = new Set(l1Layers.map((l) => l.kind));
        const globalExtras = layers.filter(
          (l) =>
            (l.kind === "journeys" || l.kind === "coverage") &&
            !byKind.has(l.kind)
        );
        return [...l1Layers, ...globalExtras];
      }
    }
    return layers;
  }, [currentDepth, activeFlowObj, scopedLayersByFlowId, layers]);

  const systemHasChanges = useMemo(
    () =>
      layers.some((l) => l.kind === "change" && l.count > 0) ||
      (snapshot?.stats.addedNodes ?? 0) +
        (snapshot?.stats.modifiedNodes ?? 0) +
        (snapshot?.stats.removedNodes ?? 0) >
        0,
    [layers, snapshot?.stats]
  );

  if (loading && !snapshot) {
    return (
      <div className="fl-fullscreen-state">
        <div className="fl-loader-card">
          <Loader2 size={24} className="fl-spin is-violet-icon" />
          <h2>Synthesizing System Map &amp; Layers</h2>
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

      <main className="fl-workspace is-fullbleed-map">
        {/* 100%-Width GPU World Map */}
        <WorldMapCanvas
          snapshot={snapshot}
          scenarios={scenarios}
          coverage={coverage}
          layers={allLoadedLayers}
          layerState={layerState}
          expandedFlowIds={expandedFlowIds}
          expandedDesignStepIds={expandedDesignStepIds}
          activeFlowId={activeFlowId}
          activeStepId={activeStepId}
          selected={selected}
          searchQuery={searchQuery}
          activeTriggerFilter={activeTriggerFilter}
          navigationSeq={navigationSeq}
          currentDepth={currentDepth}
          onDepthChange={setCurrentDepth}
          onDiveIntoFlow={handleDiveIntoFlow}
          onCollapseFlow={handleCollapseFlow}
          onAutoFoldDepth={handleAutoFoldDepth}
          onToggleStepDesign={handleToggleStepDesign}
          onSelectElement={handleSelectElement}
          onOpenStepCode={handleOpenStepCode}
          onOpenNodeCode={handleOpenNodeCode}
          onPrefetchFlowDetail={(flowId) => void hydrateFlowDetail(flowId)}
        />

        {/* Floating Surface 1: Top Centered Glass Command Bar */}
        <MapOmnibar
          snapshot={snapshot}
          scenarios={scenarios}
          authStatus={authStatus}
          searchQuery={searchQuery}
          onChangeSearchQuery={setSearchQuery}
          sseConnected={sseConnected}
          refreshing={refreshing}
          switchingTarget={switchingTarget}
          onSelectFlow={(fid) => handleDiveIntoFlow(fid)}
          onSelectStep={(fid, sid) => {
            handleDiveIntoFlow(fid);
            setActiveStepId(sid);
          }}
          onSwitchTarget={handleSwitchTarget}
          onMergePullRequest={handleMergePullRequest}
          onRefresh={() => void handleRefresh()}
          onOpenSettings={() => setSettingsOpen(true)}
          onConnectAccount={handleConnectAccount}
          onDisconnectAccount={handleDisconnectAccount}
        />

        {/* Floating Surface 2: Top-Left 3D Isometric Glass Staircase ("Where you are" + Inline Overlays + Start Here) */}
        <StrataNavigator
          repoName={snapshot.target.repoName}
          scenarios={scenarios}
          currentDepth={currentDepth}
          activeFlow={activeFlowObj}
          activeStep={activeStepObj}
          codeOpen={Boolean(codeSheet)}
          systemHasChanges={systemHasChanges}
          activeDepthLayers={activeDepthLayers}
          layerState={layerState}
          applyingAgent={applyingAgent}
          onJumpToDepth={handleJumpToDepth}
          onSelectFlow={(fid) => handleDiveIntoFlow(fid)}
          onToggleStepDesign={(fid, sid) => handleToggleStepDesign(fid, sid)}
          onOpenStepCode={(fid, sid) => handleOpenStepCode(fid, sid)}
          onToggleLayerKind={handleToggleLayerKind}
          onChangeLayerOpacity={handleChangeLayerOpacity}
          onSetPeekingBase={(peeking) =>
            setLayerState((prev) => ({ ...prev, peekingBase: peeking }))
          }
          onExecutePlannedChanges={(mode) =>
            void handleApplyAgent({
              mode,
              items: snapshot.pinnedChanges
            })
          }
        />

        {/* Permanent Reserved Bottom Glass AI Composer Dock */}
        <CommandComposer
          snapshot={snapshot}
          codeSheetOpen={Boolean(codeSheet)}
          language={language}
          applyingAgent={applyingAgent}
          externalModeTrigger={composerTrigger}
          onAskSystem={askDeepQuestion}
          onFocusMatchedScenario={(fid, sid) => {
            handleDiveIntoFlow(fid);
            if (sid) setActiveStepId(sid);
          }}
          onBuildFeature={handleApplyAgent}
          askScope={askScope}
        />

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
            onOpenImprovement={(impId) =>
              handleSelectElement({ kind: "improvement", id: impId })
            }
          />
        )}

        <Suspense fallback={null}>
          {selected && (
            <InspectorDrawer
              snapshot={snapshot}
              selected={selected}
              language={language}
              questions={questions}
              submittingPin={submittingPin}
              applyingAgent={applyingAgent}
              requestedAction={inspectorAction}
              onClose={() => setSelected(null)}
              onSelectElement={(el) => setSelected(el)}
              onDrillDownStage={(id) => handleDiveIntoFlow(id)}
              onOpenImprovement={(impId) =>
                setSelected({ kind: "improvement", id: impId })
              }
              onAskQuestion={handleAskQuestion}
              onPinChange={handlePinChange}
              onApplyNow={handleApplyAgent}
              onOpenCodeSheet={handleOpenCodeFromElement}
              onDiveIntoScenario={handleDiveIntoFlow}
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

      <Suspense fallback={null}>
        {settingsOpen && (
          <SettingsModal
            snapshot={snapshot}
            initialSettings={settings}
            onClose={() => setSettingsOpen(false)}
            onSaveSettings={handleSaveSettings}
          />
        )}
      </Suspense>
    </div>
  );
}
