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
  beginOwnSnapshotLoad,
  clearClientFlowDetailCache,
  clearClientLayerDetailCache,
  connectAccount,
  deleteDesignPlan,
  disconnectAccount,
  fetchAuthStatus,
  fetchFlowDetail,
  fetchNodeDetail,
  setDetailScope,
  fetchLayerDetail,
  fetchSettings,
  fetchSnapshot,
  isDemoModeRequested,
  mergePullRequest,
  refreshSnapshot,
  saveDesignPlan,
  saveSettings,
  subscribeToLiveEvents,
  switchTarget,
  fetchRecentTargets,
  fetchServerIsStale,
  recentTargetPayload,
  targetErrorMessage
} from "./api";
import {
  ARCHITECTURE_ROOT_ID,
  hasArchitecture,
  indexArchitecture,
  layerPathIds,
  mergeLayerDetails,
  needsChildren
} from "./architecture";
import { AgentRunBanner } from "./components/AgentRunBanner";
import { ArchitectureMap } from "./components/ArchitectureMap";
import { CodeSheet } from "./components/CodeSheet";
import {
  CommandComposer,
  type ComposerModeTrigger
} from "./components/CommandComposer";
import { ContextCard } from "./components/ContextCard";
import { MapMenuHost } from "./components/MapMenuHost";
import { DesignDialog, requestForPlan, type DesignDialogRequest } from "./components/DesignDialog";
import { summarizeDeltaLocally } from "./designProposals";
import { parsePlaceHash } from "./mapContextMenu";
import { createMapMenuStore } from "./mapMenuStore";
import {
  closeConceptPopup,
  ConceptOverlayHost,
  isConceptPopupOpen
} from "./components/ConceptText";
import { MapOmnibar, type BackTarget } from "./components/MapOmnibar";
import {
  StrataNavigator,
  type LayerVisibilityState,
  type StrataDepthLevel
} from "./components/StrataNavigator";
import { SheetControlChips } from "./components/SheetControlChips";
import { WorldMapCanvas } from "./components/WorldMapCanvas";
import { WorkingLine } from "./components/WorkingLine";
import { useTargetLoad } from "./useTargetLoad";
import { registerDynamicConcepts } from "./concepts";
import {
  findNodeForFile,
  loadedFilesInLayer,
  resolveContextCard,
  type ComposerScope
} from "./contextCard";
import { createDemoSnapshot, DEFAULT_SETTINGS } from "./demoData";
import { resolveUiLanguage, translate, useI18n } from "./i18n";
import {
  computeEffectiveFlowCoverage,
  resolveSnapshotScenarios
} from "./layout";
import type {
  AgentRunState,
  ApplyChangesRequest,
  ArchNode,
  FlowScenario,
  ArchitectureLayerDetail,
  AuthStatusPayload,
  CodeSheetState,
  DesignDelta,
  DesignPlan,
  MoleCodeSettings,
  MoleCodeSnapshot,
  MapLayer,
  PinnedChangeItem,
  RecentTarget,
  SelectedElement,
  TargetSwitchPayload,
  TriggerKind,
  UiTheme
} from "./types";
import { isCurrentTarget, targetKey, targetSummaryLabel, targetSwitchPayloadFor } from "./targets";
import { resolveFallbackLayersFromSnapshot } from "./worldLayoutEngine";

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
    localStorage.setItem("molecode.theme", theme);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * A snapshot of the same target read again (a live update, a refresh) arrives lean: steps whose
 * code was already loaded keep it, so an open journey sheet never goes blank while it reloads.
 */
function keepLoadedStepCode(prev: MoleCodeSnapshot, next: MoleCodeSnapshot): MoleCodeSnapshot {
  const loaded = new Map<string, FlowScenario["steps"][number]>();
  for (const sc of prev.scenarios ?? []) {
    for (const st of sc.steps) if (st.codeSnippet) loaded.set(st.id, st);
  }
  if (loaded.size === 0) return next;
  let changed = false;
  const scenarios = (next.scenarios ?? []).map((sc) => {
    if (!sc.steps.some((st) => !st.codeSnippet && loaded.has(st.id))) return sc;
    changed = true;
    return {
      ...sc,
      steps: sc.steps.map((st) => {
        const had = !st.codeSnippet ? loaded.get(st.id) : undefined;
        return had
          ? { ...st, codeSnippet: had.codeSnippet, diffHunk: had.diffHunk, decisions: had.decisions, contracts: had.contracts }
          : st;
      })
    };
  });
  return changed ? { ...next, scenarios } : next;
}
export function App() {
  const { t, dir, language, setLanguage } = useI18n();
  const applyLanguagePreference = useCallback(
    (preferences: MoleCodeSettings["preferences"]) =>
      setLanguage(
        resolveUiLanguage(preferences.language, preferences.systemLanguage)
      ),
    [setLanguage]
  );
  const [snapshot, setSnapshot] = useState<MoleCodeSnapshot | null>(null);
  // Read by the target switch, which must know what it is leaving even mid-update.
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const {
    load: targetLoad,
    begin: beginTargetLoad,
    onServerProgress: onTargetLoadProgress,
    drawing: drawTargetLoad,
    clear: clearTargetLoad,
    abandonForeign: abandonForeignTargetLoad
  } = useTargetLoad(snapshot);
  /** Code, methods and fields of nodes opened on a lean map, beside the snapshot (never in it). */
  const [nodeDetails, setNodeDetails] = useState<Record<string, ArchNode>>({});
  const switchInFlightRef = useRef(false);
  const [recentTargets, setRecentTargets] = useState<RecentTarget[]>([]);
  const [backTarget, setBackTarget] = useState<BackTarget | null>(null);
  const [staleServer, setStaleServer] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null);
  const [settings, setSettings] = useState<MoleCodeSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  /** A short confirmation; after a proposal it offers to have an agent implement it. */
  const [toastInfo, setToastInfo] = useState<{ message: string; implementPlanId?: string } | null>(null);
  const mapMenuStore = useMemo(createMapMenuStore, []);
  const [designDialog, setDesignDialog] = useState<{ request: DesignDialogRequest; planId?: string } | null>(null);

  // Two Orthogonal Axes:
  // 1. Depth: the architecture layers you dived through (or, without an architecture, the flow map's levels)
  const [focusPath, setFocusPath] = useState<string[]>([]);
  // Read by key handlers, which must see the latest path even before their effect re-subscribes.
  const focusPathRef = useRef(focusPath);
  focusPathRef.current = focusPath;
  const [layerDetails, setLayerDetails] = useState<
    Record<string, ArchitectureLayerDetail>
  >({});
  const layerDetailsRef = useRef(layerDetails);
  layerDetailsRef.current = layerDetails;
  // Design proposals live beside the snapshot: changing one never re-sends or re-reads the whole
  // map; only the planned overlays of the level on screen are fetched again (`plansVersion`).
  const [designPlans, setDesignPlans] = useState<DesignPlan[]>([]);
  const [plansVersion, setPlansVersion] = useState(0);
  const [scopeOverlays, setScopeOverlays] = useState<Record<string, { version: number; overlays: MapLayer[] }>>({});
  const plansSignatureRef = useRef("");
  /** `withOverlays` is false when the plans came with a whole snapshot, whose overlays are current. */
  const applyDesignPlans = useCallback((plans: DesignPlan[], withOverlays = true) => {
    const signature = plans.map((p) => `${p.id}@${p.updatedAt}`).join("|");
    if (signature === plansSignatureRef.current) return;
    plansSignatureRef.current = signature;
    setDesignPlans(plans);
    if (withOverlays) setPlansVersion((v) => v + 1);
  }, []);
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
  const [selectionAnchor, setSelectionAnchor] = useState<Element | null>(null);
  const lastPointerTargetRef = useRef<Element | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [sseConnected, setSseConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [switchingTarget, setSwitchingTarget] = useState(false);
  const [submittingPin, setSubmittingPin] = useState(false);
  const [applyingAgent, setApplyingAgent] = useState(false);
  const [agentRun, setAgentRun] = useState<AgentRunState | null>(null);
  const [composerTrigger, setComposerTrigger] =
    useState<ComposerModeTrigger | null>(null);

  /**
   * Puts a snapshot on screen and drops everything derived from the one before (details, overlays,
   * scoped layers): the one path for the first load, a switch, a refresh and live updates. Another
   * target (a switch here or in another window) also resets the place on the map and the details.
   */
  const showSnapshot = useCallback((incoming: MoleCodeSnapshot) => {
    const prev = snapshotRef.current;
    const targetChanged = !prev || targetKey(prev.target) !== targetKey(incoming.target);
    // The same place, read again: code already loaded for journeys stays until it loads afresh.
    const next = targetChanged || !prev ? incoming : keepLoadedStepCode(prev, incoming);
    setDetailScope(targetKey(next.target), incoming);
    clearClientFlowDetailCache();
    clearClientLayerDetailCache();
    setScopedLayersByFlowId({});
    setLayerDetails({});
    setScopeOverlays({});
    setPlansVersion(0);
    setSnapshot(next);
    if (!targetChanged) return;
    setNodeDetails({});
    setFocusPath([]);
    setSelected(null);
    setCodeSheet(null);
    setExpandedFlowIds(new Set());
    setExpandedDesignStepIds(new Set());
    setCurrentDepth(0);
    setActiveTriggerFilter("all");
    setNavigationSeq((s) => s + 1);
  }, []);

  const showTransientError = useCallback((msg: string) => {
    setToastError(msg);
    window.setTimeout(() => {
      setToastError((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const showTransientInfo = useCallback((message: string, implementPlanId?: string) => {
    const toast = { message, implementPlanId };
    setToastInfo(toast);
    window.setTimeout(() => {
      setToastInfo((curr) => (curr === toast ? null : curr));
    }, implementPlanId ? 8000 : 2200);
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { snapshot: snap } = await fetchSnapshot({ lod: 0 });
      showSnapshot(snap);
      void fetchRecentTargets().then(setRecentTargets).catch(() => undefined);
      void fetchServerIsStale().then(setStaleServer).catch(() => undefined);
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
          (localStorage.getItem("molecode.theme") as UiTheme | null)) ||
        loadedSettings.preferences.theme;
      const mergedSettings: MoleCodeSettings = {
        ...loadedSettings,
        preferences: {
          ...loadedSettings.preferences,
          theme: savedTheme
        }
      };
      setSettings(mergedSettings);
      applyDocumentTheme(mergedSettings.preferences.theme);
      applyLanguagePreference(mergedSettings.preferences);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : translate("app.unreachable.serverDown", { endpoint: "/api/snapshot" })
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
        // A live map (another window's switch, the AI's explanations) renders without freezing.
        startTransition(() => {
          showSnapshot(nextSnap);
          if (nextSnap.activeAgentRun) {
            setAgentRun(nextSnap.activeAgentRun);
          }
        });
      },
      onAgentRun: (run) => {
        setAgentRun(run);
      },
      onPlans: (plans) => applyDesignPlans(plans),
      onTargetProgress: onTargetLoadProgress,
      onConnectionChange: (connected) => {
        // A switch another map started cannot be followed without the live events.
        if (!connected) abandonForeignTargetLoad();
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
    // `language` re-derives the translated fallback layer titles after a switch.
    [snapshot, coverage, language]
  );

  const scenariosRef = useRef(scenarios);
  scenariosRef.current = scenarios;

  const archModel = useMemo(
    () =>
      snapshot && hasArchitecture(snapshot.architecture)
        ? mergeLayerDetails(snapshot.architecture, layerDetails)
        : undefined,
    [snapshot, layerDetails]
  );
  const archIndex = useMemo(
    () => (archModel ? indexArchitecture(archModel.layers) : null),
    [archModel]
  );
  /** The snapshot as the card and composer see it: with every loaded architecture level. */
  const viewSnapshot = useMemo(
    () => (snapshot && archModel ? { ...snapshot, architecture: archModel } : snapshot),
    [snapshot, archModel]
  );

  const loadLayer = useCallback(async (layerId: string) => {
    const detail = await fetchLayerDetail(layerId);
    if (!detail) return;
    startTransition(() => {
      setLayerDetails((prev) =>
        prev[layerId] === detail ? prev : { ...prev, [layerId]: detail }
      );
    });
  }, []);

  // Keep the dive path valid as the tree loads or changes, and load the levels it needs.
  useEffect(() => {
    if (!archModel || !archIndex) return;
    for (let i = 0; i < focusPath.length; i += 1) {
      if (archIndex.byId.has(focusPath[i]!)) continue;
      const parent = i > 0 ? archIndex.byId.get(focusPath[i - 1]!) : undefined;
      if (parent && needsChildren(parent)) {
        void loadLayer(parent.id);
      } else {
        setFocusPath(focusPath.slice(0, i));
      }
      return;
    }
    const focus = focusPath.length > 0 ? archIndex.byId.get(focusPath[focusPath.length - 1]!) : undefined;
    const shown = focus ? focus.children : archModel.layers;
    if (focus && needsChildren(focus)) void loadLayer(focus.id);
    // The layer you are in also brings its overlays (the glass sheets and their toggles).
    const scopeKey = focus?.id ?? ARCHITECTURE_ROOT_ID;
    if (!layerDetailsRef.current[scopeKey]) void loadLayer(scopeKey);
    // Prefetch one level ahead so the next dive opens instantly.
    for (const child of shown) {
      if (needsChildren(child)) void loadLayer(child.id);
    }
  }, [archModel, archIndex, focusPath, loadLayer]);

  // Diving re-renders the whole map; as a transition it never blocks the click that asked for it.
  /** Overlays of the layer you are in (or the whole system): the architecture map's glass sheets. */
  const archOverlays = useMemo(() => {
    if (!archModel) return [];
    const key = focusPath[focusPath.length - 1] ?? ARCHITECTURE_ROOT_ID;
    const fresh = scopeOverlays[key];
    return fresh && fresh.version === plansVersion ? fresh.overlays : (layerDetails[key]?.overlays ?? []);
  }, [archModel, focusPath, layerDetails, scopeOverlays, plansVersion]);

  // After a proposal changes, the level on screen fetches its overlays again (only them).
  const hasArchModel = Boolean(archModel);
  const scopeOverlaysRef = useRef(scopeOverlays);
  scopeOverlaysRef.current = scopeOverlays;
  const focusScopeKey = focusPath[focusPath.length - 1] ?? ARCHITECTURE_ROOT_ID;
  useEffect(() => {
    if (!hasArchModel || plansVersion === 0) return;
    if (scopeOverlaysRef.current[focusScopeKey]?.version === plansVersion) return;
    let cancelled = false;
    void fetchLayerDetail(focusScopeKey, { fresh: true }).then((detail) => {
      if (cancelled || !detail) return;
      setScopeOverlays((prev) => ({ ...prev, [focusScopeKey]: { version: plansVersion, overlays: detail.overlays } }));
    });
    return () => {
      cancelled = true;
    };
  }, [hasArchModel, focusScopeKey, plansVersion]);

  useEffect(() => {
    if (snapshot?.designPlans) applyDesignPlans(snapshot.designPlans, false);
  }, [snapshot?.designPlans, applyDesignPlans]);

  /** Proposals show with the planned layer, and are on unless the reader hid it. */
  const showPlans = useMemo(() => {
    const planned = archOverlays.find((o) => o.kind === "planned");
    return layerState.visibleById.planned ?? (planned ? layerState.visibleById[planned.id] : undefined) ?? true;
  }, [archOverlays, layerState.visibleById]);

  const goToLayer = useCallback(
    (layerId: string | null) => {
      const path = layerId && archIndex ? layerPathIds(archIndex, layerId) : [];
      startTransition(() => {
        setFocusPath(path);
        setSelected(null);
        setCodeSheet(null);
        setNavigationSeq((s) => s + 1);
      });
    },
    [archIndex]
  );

  const goUpLayer = useCallback(() => {
    startTransition(() => {
      setFocusPath((prev) => prev.slice(0, -1));
      setSelected(null);
      setNavigationSeq((s) => s + 1);
    });
  }, []);

  // A shared link to a place (`#focus=a,b&select=c`) opens the map there once the tree is known;
  // the dive path check above loads the deeper levels it names.
  const appliedPlaceHashRef = useRef<string | null>(null);
  const hasArchIndex = Boolean(archIndex);
  useEffect(() => {
    if (!hasArchIndex) return;
    const applyPlace = () => {
      const hash = window.location.hash;
      if (hash === appliedPlaceHashRef.current) return;
      appliedPlaceHashRef.current = hash;
      const place = parsePlaceHash(hash);
      if (!place) return;
      startTransition(() => {
        setFocusPath(place.focus);
        setSelected(place.select ? { kind: "layer", id: place.select } : null);
        setCodeSheet(null);
        setNavigationSeq((s) => s + 1);
      });
    };
    applyPlace();
    window.addEventListener("hashchange", applyPlace);
    return () => window.removeEventListener("hashchange", applyPlace);
  }, [hasArchIndex]);


  const showDesignPlans = useCallback((plans: DesignPlan[]) => {
    applyDesignPlans(plans);
    setLayerState((prev) =>
      prev.visibleById.planned === true ? prev : { ...prev, visibleById: { ...prev.visibleById, planned: true } }
    );
  }, [applyDesignPlans]);
  const handleSubmitDesign = useCallback(
    async (delta: DesignDelta, note: string) => {
      const planId = designDialog?.planId;
      const summary = isDemoModeRequested() && archIndex ? summarizeDeltaLocally(delta, archIndex, t) : undefined;
      const { plan, plans } = await saveDesignPlan({ delta, note: note || undefined, summary }, planId);
      showDesignPlans(plans);
      setDesignDialog(null);
      showTransientInfo(t("design.dialog.added"), plan.id);
    },
    [designDialog?.planId, archIndex, t, showDesignPlans, showTransientInfo]
  );
  const handleDiscardPlan = useCallback(
    async (planId: string) => {
      try {
        showDesignPlans(await deleteDesignPlan(planId));
        setDesignDialog((prev) => (prev?.planId === planId ? null : prev));
        showTransientInfo(t("design.dialog.discarded"));
      } catch (err) {
        showTransientError(err instanceof Error ? err.message : t("design.errors.saveFailed"));
      }
    },
    [t, showDesignPlans, showTransientInfo, showTransientError]
  );
  const handleEditPlan = useCallback(
    (planId: string) => {
      const plan = designPlans.find((p) => p.id === planId);
      if (plan) setDesignDialog({ request: requestForPlan(plan), planId });
    },
    [designPlans]
  );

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
        returnLabel:
          expandedFlowIds.size > 0
            ? translate("app.codeSheet.backToFlow")
            : translate("app.codeSheet.backToMap")
      });
    },
    [expandedFlowIds.size, hydrateFlowDetail]
  );

  // Large maps arrive lean: the open code sheet's node loads its code beside the snapshot, and
  // again after a live update (it keeps showing what it had meanwhile).
  const codeSheetNodeId = codeSheet?.nodeId ?? null;
  useEffect(() => {
    if (!codeSheetNodeId || !snapshot) return;
    const onMap = snapshot.nodes.find((n) => n.id === codeSheetNodeId);
    if (!onMap || onMap.codeSnippet) return;
    let current = true;
    void fetchNodeDetail(codeSheetNodeId).then((detail) => {
      if (current && detail) setNodeDetails((prev) => ({ ...prev, [detail.id]: detail }));
    });
    return () => {
      current = false;
    };
  }, [codeSheetNodeId, snapshot]);

  // An open journey code sheet on a lean map: its flow's code loads again after a live update.
  const codeSheetFlowId = codeSheet?.lens === "scenarios" ? codeSheet.scenarioId ?? null : null;
  useEffect(() => {
    if (!codeSheetFlowId || !snapshot) return;
    const flow = (snapshot.scenarios ?? []).find((s) => s.id === codeSheetFlowId);
    if (!flow || flow.steps.every((st) => Boolean(st.codeSnippet))) return;
    void hydrateFlowDetail(codeSheetFlowId, true);
  }, [codeSheetFlowId, snapshot, hydrateFlowDetail]);

  const handleOpenNodeCode = useCallback(
    (nodeId: string, methodId?: string | null) => {
      setCodeSheet({
        lens: "system-map",
        nodeId,
        methodId: methodId ?? null,
        line: null,
        returnLabel:
          expandedFlowIds.size > 0
            ? translate("app.codeSheet.backToFlow")
            : translate("app.codeSheet.backToMap")
      });
    },
    [expandedFlowIds.size]
  );

  const handleOpenCodeFromElement = useCallback(
    (el: SelectedElement) => {
      if (el.kind === "layer") {
        const layer = archIndex?.byId.get(el.id);
        const node =
          layer && snapshot
            ? loadedFilesInLayer(layer)
                .map((f) => findNodeForFile(snapshot, f))
                .find((n) => n !== undefined)
            : undefined;
        if (node) handleOpenNodeCode(node.id);
      } else if (el.kind === "step") {
        handleOpenStepCode(el.scenarioId, el.stepId);
      } else if (el.kind === "rule") {
        const rule = scenarios
          .find((s) => s.id === el.scenarioId)
          ?.steps.find((st) => st.id === el.stepId)
          ?.decisions.find((d) => d.id === el.ruleId);
        handleOpenStepCode(el.scenarioId, el.stepId, rule?.line);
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
    [archIndex, handleOpenNodeCode, handleOpenStepCode, scenarios, snapshot]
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
      if (archModel) {
       if (focusPathRef.current.length > 0) goUpLayer();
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
    handleAutoFoldDepth,
    archModel,
    goUpLayer
  ]);

  // The card keeps clear of what was clicked, even for items without a map id.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      lastPointerTargetRef.current = e.target instanceof Element ? e.target : null;
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, []);

  const handleSelectElement = useCallback((el: SelectedElement | null) => {
    setSelected(el);
    setSelectionAnchor(
      el
        ? (lastPointerTargetRef.current?.closest(
            "button, [data-testid='map-node']"
          ) ?? null)
        : null
    );
    if (el?.kind === "scenario") {
      setActiveFlowId(el.id);
    } else if (el?.kind === "step" || el?.kind === "rule") {
      setActiveFlowId(el.scenarioId);
      setActiveStepId(el.stepId);
    }
  }, []);

  const openScopedComposer = useCallback(
    (mode: "ask" | "build", scope: ComposerScope) => {
      setComposerTrigger((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        mode,
        scope
      }));
    },
    []
  );

  /** Ask or Change from the code view: back to the map with the item selected and the composer scoped. */
  const handleScopedComposerFromCode = useCallback(
    (el: SelectedElement, mode: "ask" | "build") => {
      if (!viewSnapshot) return;
      const model = resolveContextCard(viewSnapshot, el, scenarios);
      setCodeSheet(null);
      handleSelectElement(el);
      if (model) {
        openScopedComposer(mode, model.scope);
      }
    },
    [handleSelectElement, openScopedComposer, scenarios, viewSnapshot]
  );

  const handleCardDiveIn = useCallback(
    (el: SelectedElement) => {
      setSelected(null);
      if (el.kind === "layer") {
        goToLayer(el.id);
      } else if (el.kind === "scenario") {
        handleDiveIntoFlow(el.id);
      } else if (el.kind === "step" || el.kind === "rule") {
        setExpandedFlowIds((prev) => new Set(prev).add(el.scenarioId));
        handleToggleStepDesign(el.scenarioId, el.stepId, { forceOpen: true });
      }
    },
    [goToLayer, handleDiveIntoFlow, handleToggleStepDesign]
  );

  const handleToggleLayerKind = useCallback(
    (kindOrId: string) => {
      setLayerState((prev) => {
        const layerObj = [...archOverlays, ...layers].find(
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
    [archOverlays, layers]
  );

  const handleChangeLayerOpacity = useCallback(
    (kindOrId: string, opacity: number) => {
      const clamped = Math.max(0.1, Math.min(1, opacity));
      setLayerState((prev) => {
        const layerObj = [...archOverlays, ...layers].find(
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
    [archOverlays, layers]
  );

  const handleSwitchTarget = useCallback(
    async (
      payload: TargetSwitchPayload,
      options: { toastOnError?: boolean } = {}
    ): Promise<string | null> => {
      // One switch at a time: a second click while one runs is ignored.
      if (switchInFlightRef.current) return null;
      switchInFlightRef.current = true;
      // Live snapshots wait until this switch's map is on screen; a newer one follows it.
      const endOwnLoad = beginOwnSnapshotLoad();
      const leaving = snapshotRef.current;
      try {
        const requestId = beginTargetLoad(payload);
        setSwitchingTarget(true);
        const nextSnap = await switchTarget(payload, requestId);
        // Rendered as a transition: React draws the new map in slices and the page stays responsive.
        await drawTargetLoad(() => startTransition(() => {
          showSnapshot(nextSnap);
          // One click takes you back to where you were, unless that was an empty map.
          const leftSomewhere =
            leaving &&
            leaving.nodes.length > 0 &&
            targetSummaryLabel(leaving.target) !== targetSummaryLabel(nextSnap.target);
          setBackTarget(
            leftSomewhere
              ? {
                  label: targetSummaryLabel(leaving.target),
                  payload: targetSwitchPayloadFor(leaving.target)
                }
              : null
          );
        }));
        void fetchRecentTargets().then(setRecentTargets).catch(() => undefined);
        return null;
      } catch (err) {
        clearTargetLoad();
        const message = targetErrorMessage(err);
        if (options.toastOnError ?? true) showTransientError(message);
        return message;
      } finally {
        endOwnLoad();
        switchInFlightRef.current = false;
        setSwitchingTarget(false);
      }
    },
    [showTransientError, beginTargetLoad, drawTargetLoad, clearTargetLoad, showSnapshot]
  );

  const handleSwitchTargetInline = useCallback(
    (payload: TargetSwitchPayload) => handleSwitchTarget(payload, { toastOnError: false }),
    [handleSwitchTarget]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      clearClientFlowDetailCache();
      clearClientLayerDetailCache();
      // The map goes on screen as soon as it is read (unless a newer one overtook it); the
      // accounts come on their own.
      void fetchAuthStatus().then(setAuthStatus).catch(() => undefined);
      const nextSnap = await refreshSnapshot();
      if (nextSnap) showSnapshot(nextSnap);
    } catch (err) {
      showTransientError(
        err instanceof Error ? err.message : translate("app.errors.refresh")
      );
    } finally {
      setRefreshing(false);
    }
  }, [showTransientError]);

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
        clearClientLayerDetailCache();
        setScopedLayersByFlowId({});
        setLayerDetails({});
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
          err instanceof Error ? err.message : translate("app.errors.pinChange")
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
          ? translate("app.agentRun.preparingPr")
          : translate("app.agentRun.applyingLocal"),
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
                err instanceof Error ? err.message : translate("app.errors.agentRun")
            }
          : null
      );
    } finally {
      setApplyingAgent(false);
    }
  }, []);

  const handleSaveSettings = useCallback(
    async (next: MoleCodeSettings) => {
      // The interface switches language from the catalog at once, before the server answers.
      applyLanguagePreference(next.preferences);
      applyDocumentTheme(next.preferences.theme);
      const saved = await saveSettings(next, snapshot);
      setSettings(saved);
      applyDocumentTheme(saved.preferences.theme);
      applyLanguagePreference(saved.preferences);
      const updatedAuth = await fetchAuthStatus(snapshot);
      setAuthStatus(updatedAuth);
    },
    [snapshot, applyLanguagePreference]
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
          err instanceof Error ? err.message : translate("app.errors.connectAccount")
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
          err instanceof Error ? err.message : translate("app.errors.signOut")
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
          err instanceof Error ? err.message : translate("app.errors.mergePullRequest")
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
    if (archIndex) {
      const flow = selectedFlowId ? scenarios.find((s) => s.id === selectedFlowId) : undefined;
      if (flow) return { flowId: flow.id, title: flow.title };
      const focus = archIndex.byId.get(focusPath[focusPath.length - 1] ?? "");
      return focus ? { flowId: focus.id, title: focus.name } : null;
    }
    const scopedFlow = selectedFlowId
      ? scenarios.find((s) => s.id === selectedFlowId)
      : currentDepth >= 1
        ? activeFlowObj
        : null;
    return scopedFlow ? { flowId: scopedFlow.id, title: scopedFlow.title } : null;
  }, [selected, scenarios, currentDepth, activeFlowObj, archIndex, focusPath]);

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
          <h2>{t("app.loading.title")}</h2>
          <p>{t("app.loading.detail")}</p>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="fl-fullscreen-state">
        <div className="fl-loader-card is-error">
          <AlertCircle size={26} className="is-rose-icon" />
          <h2>{t("app.unreachable.title")}</h2>
          <p dir="auto">{loadError || t("app.unreachable.startServer")}</p>
          <div className="fl-error-actions">
            <button
              type="button"
              className="fl-btn fl-btn-primary"
              onClick={() => void loadInitial()}
            >
              <RefreshCw size={14} />
              <span>{t("app.unreachable.retryConnection")}</span>
            </button>
            <button
              type="button"
              className="fl-btn fl-btn-secondary"
              onClick={() => {
                setSnapshot(createDemoSnapshot());
                setLoadError(null);
              }}
            >
              <span>{t("app.unreachable.exploreDemo")}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fl-app-root"
      dir={dir}
    >
      {toastError && (
        <div className="fl-toast-error" role="alert">
          <AlertCircle size={14} />
          <span dir="auto">{toastError}</span>
        </div>
      )}
      {toastInfo && !toastError && (
        <div className="fl-toast-info" role="status" data-testid="toast-info">
          <span dir="auto">{toastInfo.message}</span>
          {toastInfo.implementPlanId && (
            <button
              type="button"
              className="fl-toast-action"
              data-testid="toast-action"
              disabled={applyingAgent}
              onClick={() => {
                const planId = toastInfo.implementPlanId!;
                setToastInfo(null);
                void handleApplyAgent({ mode: "pr", designPlanIds: [planId] });
              }}
            >
              {t("design.menu.implement")}
            </button>
          )}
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
        {/* 100%-Width GPU World Map: the architecture layers, or the flow map when there is no architecture */}
        {archModel ? (
          <ArchitectureMap
            snapshot={snapshot}
            model={archModel}
            scenarios={scenarios}
            focusPath={focusPath}
            selected={selected}
            navigationSeq={navigationSeq}
            onDive={goToLayer}
            onGoUp={goUpLayer}
            onSelectElement={handleSelectElement}
            onOpenNodeCode={handleOpenNodeCode}
            overlays={archOverlays}
            layerState={layerState}
            onContextMenu={mapMenuStore.open}
            designPlans={designPlans}
            showPlans={showPlans}
          />
        ) : (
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
        )}

        {/* While a target opens, the map on screen stays, dimmed and still, until the new one is drawn. */}
        {targetLoad && <div className="fl-map-switch-scrim" data-testid="map-switch-scrim" />}
        {targetLoad && (
          <WorkingLine
            testId="target-load-line"
            title={t("targets.loading.title", { target: targetLoad.label })}
            phase={t(`targets.loading.phases.${targetLoad.step}`)}
            count={
              targetLoad.done !== undefined ? { done: targetLoad.done, total: targetLoad.total } : undefined
            }
            startedAt={targetLoad.startedAt}
          />
        )}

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
          onSelectFlow={(fid) =>
            archModel
              ? handleSelectElement({ kind: "scenario", id: fid })
              : handleDiveIntoFlow(fid)
          }
          onSelectStep={(fid, sid) => {
            if (archModel) {
              handleOpenStepCode(fid, sid);
              return;
            }
            handleDiveIntoFlow(fid);
            setActiveStepId(sid);
          }}
          onSwitchTarget={handleSwitchTargetInline}
          recentTargets={recentTargets}
          backTarget={backTarget}
          onDismissBack={() => setBackTarget(null)}
          staleServer={staleServer}
          onMergePullRequest={handleMergePullRequest}
          onRefresh={() => void handleRefresh()}
          onOpenSettings={() => setSettingsOpen(true)}
          onConnectAccount={handleConnectAccount}
          onDisconnectAccount={handleDisconnectAccount}
        />

        {/* Floating Surface 2: Top-Left 3D Isometric Glass Staircase ("Where you are" + Inline Overlays + Start Here) */}
        <StrataNavigator
          repoName={snapshot.target.repoName}
          recentTargets={recentTargets.filter((r) => !isCurrentTarget(r, snapshot.target))}
          onOpenRecent={(r) => void handleSwitchTarget(recentTargetPayload(r))}
          architecture={
            archModel
              ? { model: archModel, focusPath, onGoTo: goToLayer }
              : undefined
          }
          scenarios={scenarios}
          currentDepth={currentDepth}
          activeFlow={activeFlowObj}
          activeStep={activeStepObj}
          codeOpen={Boolean(codeSheet)}
          systemHasChanges={systemHasChanges}
          activeDepthLayers={archModel ? archOverlays : activeDepthLayers}
          layerState={layerState}
          onJumpToDepth={handleJumpToDepth}
          onSelectFlow={(fid) => handleDiveIntoFlow(fid)}
          onToggleStepDesign={(fid, sid) => handleToggleStepDesign(fid, sid)}
          onOpenStepCode={(fid, sid) => handleOpenStepCode(fid, sid)}
          onToggleLayerKind={handleToggleLayerKind}
        />

        {/* Glass strength, compare with base and run planned: on the map, next to their sheets */}
        <SheetControlChips
          layers={archModel ? archOverlays : activeDepthLayers}
          layerState={layerState}
          applyingAgent={applyingAgent}
          onChangeLayerOpacity={handleChangeLayerOpacity}
          onSetPeekingBase={(peeking) =>
            setLayerState((prev) => ({ ...prev, peekingBase: peeking }))
          }
          onExecutePlannedChanges={(mode) =>
            void handleApplyAgent({
              mode,
              items: snapshot.pinnedChanges,
              designPlanIds: designPlans.filter((p) => !p.stale).map((p) => p.id)
            })
          }
        />

        {/* Permanent Reserved Bottom Glass AI Composer Dock */}
        <CommandComposer
          snapshot={snapshot}
          codeSheetOpen={Boolean(codeSheet)}
          applyingAgent={applyingAgent}
          submittingPin={submittingPin}
          externalModeTrigger={composerTrigger}
          onAskSystem={askDeepQuestion}
          onFocusMatchedScenario={(fid, sid) => {
            if (archModel) {
              handleSelectElement({ kind: "scenario", id: fid });
              return;
            }
            handleDiveIntoFlow(fid);
            if (sid) setActiveStepId(sid);
          }}
          onBuildFeature={handleApplyAgent}
          askScope={askScope}
          onQueueChange={handlePinChange}
        />

        {codeSheet && (
          <CodeSheet
            snapshot={snapshot}
            nodeDetails={nodeDetails}
            state={codeSheet}
            onUpdateState={(patch) =>
              setCodeSheet((prev) => (prev ? { ...prev, ...patch } : null))
            }
            onClose={() => setCodeSheet(null)}
            onOpenInspectorAsk={(el) =>
              handleScopedComposerFromCode(el, "ask")
            }
            onOpenInspectorSteer={(el) =>
              handleScopedComposerFromCode(el, "build")
            }
            onSelectCollaborator={(nodeId) =>
              handleSelectElement({ kind: "node", id: nodeId })
            }
            onOpenImprovement={(impId) =>
              handleSelectElement({ kind: "improvement", id: impId })
            }
          />
        )}

        {selected && !codeSheet && (
          <ContextCard
            key={JSON.stringify(selected)}
            snapshot={viewSnapshot ?? snapshot}
            scenarios={scenarios}
            selected={selected}
            fallbackAnchor={selectionAnchor}
            onClose={() => setSelected(null)}
            onDiveIn={handleCardDiveIn}
            onViewCode={handleOpenCodeFromElement}
            onAsk={(scope) => openScopedComposer("ask", scope)}
            onChange={(scope) => openScopedComposer("build", scope)}
            onOpenImprovement={(impId) =>
              handleSelectElement({ kind: "improvement", id: impId })
            }
          />
        )}

        {archModel && (
          <MapMenuHost
            store={mapMenuStore}
            snapshot={viewSnapshot ?? snapshot}
            model={archModel}
            scenarios={scenarios}
            focusPath={focusPath}
            overlays={archOverlays}
            layerState={layerState}
            onDive={goToLayer}
            onGoUp={goUpLayer}
            onViewCode={handleOpenCodeFromElement}
            onSelect={handleSelectElement}
            onAsk={(scope) => openScopedComposer("ask", scope)}
            onToggleOverlay={handleToggleLayerKind}
            onFit={() => setNavigationSeq((s) => s + 1)}
            onOpenSettings={() => setSettingsOpen(true)}
            onNotify={(message, isError) =>
              isError ? showTransientError(message) : showTransientInfo(message)
            }
            designPlans={designPlans}
            onDesign={(request) => setDesignDialog({ request })}
            onEditPlan={handleEditPlan}
            onDiscardPlan={(planId) => void handleDiscardPlan(planId)}
            onImplementPlan={(planId) => void handleApplyAgent({ mode: "pr", designPlanIds: [planId] })}
          />
        )}

        {designDialog && archModel && (
          <DesignDialog
            key={designDialog.planId ?? JSON.stringify(designDialog.request)}
            request={designDialog.request}
            plan={designPlans.find((p) => p.id === designDialog.planId)}
            model={archModel}
            snapshot={viewSnapshot ?? snapshot}
            onSubmit={handleSubmitDesign}
            onDiscard={designDialog.planId ? () => void handleDiscardPlan(designDialog.planId!) : undefined}
            onClose={() => setDesignDialog(null)}
          />
        )}
      </main>

      <ConceptOverlayHost
        onAskAboutConcept={(term, fullName) =>
          setComposerTrigger((prev) => ({
            seq: (prev?.seq ?? 0) + 1,
            mode: "ask",
            initialPrompt: t("app.conceptQuestion", { term, fullName })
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
