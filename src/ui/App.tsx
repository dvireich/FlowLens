import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import {
  applyChanges,
  askDeepQuestion,
  beginOwnSnapshotLoad,
  clearClientFlowDetailCache,
  clearClientLayerDetailCache,
  connectAccount,
  cancelDraftChange,
  discardDraft,
  disconnectAccount,
  DraftRejected,
  fetchAuthStatus,
  fetchFlowDetail,
  fetchNodeDetail,
  keepSnapshotIdentity,
  setDetailScope,
  takeSnapshot,
  fetchLayerDetail,
  fetchSettings,
  fetchSnapshot,
  isDemoModeRequested,
  mergePullRequest,
  refreshSnapshot,
  redrawDraft,
  requestDraft,
  reviewDraftEdit,
  tweakDraft,
  includeAlsoAffected,
  undoDraft,
  retryArchitectureRead,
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
  needsChildren,
  parseArchCallSelection
} from "./architecture";
import { AgentRunBanner } from "./components/AgentRunBanner";
import { ArchitectureMap } from "./components/ArchitectureMap";
import { LayerVisibilityContext } from "./components/layerVisibilityContext";
import {
  ArchitectureReadStatus,
  ArchitectureSkeleton
} from "./components/ArchitectureReading";
import { CodeSheet } from "./components/CodeSheet";
import {
  CommandComposer,
  type ComposerModeTrigger
} from "./components/CommandComposer";
import { ContextCard, type LayerCallRef } from "./components/ContextCard";
import { lazyAnswerLinks, type AnswerLink } from "./answerLinks";
import { MapMenuHost } from "./components/MapMenuHost";
import { DraftBar, type DraftView } from "./components/DraftBar";
import { DraftEditPopover } from "./components/DraftEditPopover";
import type { DraftMarkAction } from "./components/ArchitectureMap";
import { parsePlaceHash } from "./mapContextMenu";
import { createMapMenuStore } from "./mapMenuStore";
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
import { SheetControlChips } from "./components/SheetControlChips";
import { Walkthrough, type WalkthroughRequest } from "./components/Walkthrough";
import { WorldMapCanvas } from "./components/WorldMapCanvas";
import { WorkingLine } from "./components/WorkingLine";
import { useTargetLoad } from "./useTargetLoad";
import { keepLoadedStepCode, mergeFlowCode } from "./keepLoadedStepCode";
import { getBottomPanelInset, useChromeSafeZone } from "./chromeSafeZone";
import type { MapWalkMarks, WalkStepPlace } from "./walkthrough";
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
  ArchitectureLayerDetail,
  AuthStatusPayload,
  CodeSheetState,
  DesignDelta,
  DraftSeen,
  DesignDraft,
  DesignDraftEdit,
  DraftScope,
  LayerExplanationPart,
  MoleCodeSettings,
  MoleCodeSnapshot,
  MapLayer,
  RecentTarget,
  SelectedElement,
  TargetSwitchPayload,
  TriggerKind,
  UiTheme
} from "./types";
import { isCurrentTarget, targetKey } from "./targets";
import { resolveFallbackLayersFromSnapshot } from "./worldLayoutEngine";

/** How long the AI's map fades in when it takes the place of the wait. */
const MAP_ARRIVE_MS = 420;
/** How long a passing notice stays. */
const TOAST_MS = 2200;
/** About an unhurried reading pace, for notices that say something the user must take in. */
const READ_MS_PER_CHAR = 60;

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
 * Renaming a card on the draft rewrites the edit that names it (a new layer, a merge, a rename),
 * so the draft keeps one edit for it; edits that name no single layer can't be renamed.
 */
function renameDraftEditTo(
  edit: DesignDraftEdit,
  tweak: (delta: DesignDelta, replaceEditId?: string) => Promise<void>
): ((name: string) => void) | undefined {
  const delta = edit.delta;
  if (delta.op !== "add-layer" && delta.op !== "merge-layers" && delta.op !== "rename-layer") return undefined;
  return (name) => void tweak({ ...delta, name }, edit.id);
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
  /** Journeys whose code was carried over from the map before: loaded afresh when opened. */
  const carriedFlowsRef = useRef<Set<string>>(new Set());
  /** Code, methods and fields of nodes opened on a lean map, beside the snapshot (never in it). */
  const [nodeDetails, setNodeDetails] = useState<Record<string, ArchNode>>({});
  const switchInFlightRef = useRef(false);
  /** A refresh that finished while a switch ran: shown if the switch fails. */
  const deferredRefreshRef = useRef<MoleCodeSnapshot | null>(null);
  const [recentTargets, setRecentTargets] = useState<RecentTarget[]>([]);
  const [staleServer, setStaleServer] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null);
  const [settings, setSettings] = useState<MoleCodeSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  const [toastInfo, setToastInfo] = useState<{ message: string } | null>(null);
  const mapMenuStore = useMemo(createMapMenuStore, []);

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
  // The design draft lives beside the snapshot: changing it never re-sends or re-reads the whole
  // map; only the overlays of the level on screen are fetched again (`draftVersion`).
  const [draft, setDraft] = useState<DesignDraft | null>(null);
  const [draftVersion, setDraftVersion] = useState(0);
  const [scopeOverlays, setScopeOverlays] = useState<Record<string, { version: number; overlays: MapLayer[] }>>({});
  const draftSignatureRef = useRef("");
  /** `withOverlays` is false when the draft came with a whole snapshot, whose overlays are current. */
  const applyDraft = useCallback((next: DesignDraft | null, withOverlays = true) => {
    // Staleness is not in the stored draft: the same revision can stop fitting a new layer tree.
    const signature = next ? `${next.id}@${next.updatedAt}:${next.stale ? "stale" : "fits"}` : "";
    if (signature === draftSignatureRef.current) return;
    draftSignatureRef.current = signature;
    setDraft(next);
    if (withOverlays) setDraftVersion((v) => v + 1);
  }, []);
  /** A request or a redraw that could not keep a change the user drew says which, once. */
  const sayLostHandEdits = (next: DesignDraft | null) => {
    const said: string[] = [];
    if (next?.lostHandEdits?.length) said.push(t("design.bar.handEditsLost", { list: next.lostHandEdits.join(t("design.popover.listSeparator")) }));
    // A yes to a part elsewhere that no longer holds (its reason or its files changed): asked again, out loud.
    if (next?.askedAgain?.length) said.push(t("design.also.askedAgain", { list: next.askedAgain.join(t("design.popover.listSeparator")) }));
    // One toast says both, and stays long enough to read.
    if (said.length > 0) showTransientInfo(said.join(" "), { readable: true });
  };
  /** Draft compares with Now (the map as it is) without moving the camera. */
  const [draftView, setDraftView] = useState<DraftView>("draft");
  const [drafting, setDrafting] = useState(false);
  /** A call being drawn by hand from this card (its name): the draft bar says what to do next. */
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  /** The draft mark whose reason is open, and the element it was opened from. */
  const [openMark, setOpenMark] = useState<{ editId: string; anchor: HTMLElement } | null>(null);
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
  const [applyingAgent, setApplyingAgent] = useState(false);
  const [agentRun, setAgentRun] = useState<AgentRunState | null>(null);
  /** The run the engineer closed, so a later snapshot does not bring it back. */
  const dismissedRunRef = useRef<string | null>(null);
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
    const kept = targetChanged || !prev ? null : keepLoadedStepCode(prev, incoming);
    const next = kept?.snapshot ?? incoming;
    // Carried code is a placeholder: an open journey sheet loads it afresh for this snapshot.
    carriedFlowsRef.current = kept?.carried ?? new Set();
    // The detail caches follow the analysis (setDetailScope): the AI re-publishing keeps them.
    setDetailScope(targetKey(next.target), incoming);
    setScopedLayersByFlowId({});
    setLayerDetails({});
    setScopeOverlays({});
    setDraftVersion(0);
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

  const showTransientInfo = useCallback((message: string, opts?: { readable?: boolean }) => {
    const toast = { message };
    setToastInfo(toast);
    // A sentence the user must take in stays about as long as it takes to read.
    const ms = opts?.readable ? Math.max(TOAST_MS, message.length * READ_MS_PER_CHAR) : TOAST_MS;
    window.setTimeout(() => {
      setToastInfo((curr) => (curr === toast ? null : curr));
    }, ms);
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { snapshot: snap } = await fetchSnapshot({ lod: 0 });
      showSnapshot(snap);
      void fetchRecentTargets().then(setRecentTargets).catch(() => undefined);
      void fetchServerIsStale().then(setStaleServer).catch(() => undefined);
      if (snap.activeAgentRun && dismissedRunRef.current !== snap.activeAgentRun.runId) {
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
          // The server's run is the truth: a closed one stays closed, and one it dropped (another
          // repository) goes; only a build this window just started is kept until the server has it.
          const serverRun = nextSnap.activeAgentRun;
          setAgentRun((prev) =>
            serverRun
              ? dismissedRunRef.current === serverRun.runId
                ? null
                : serverRun
              : prev?.status === "running"
                ? prev
                : null
          );
        });
      },
      onAgentRun: (run) => {
        if (dismissedRunRef.current !== run.runId) setAgentRun(run);
      },
      onDraft: (next) => applyDraft(next),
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

  // Until the AI has read the code, the deterministic tree is not shown as the map: a guess on
  // screen reads as a fact. An AI map kept while the AI reads again (`updating`) stays.
  const refinement = snapshot?.architecture?.refinement;
  const readingFirstMap = refinement?.state === "reading" && !refinement.updating;
  // What one view of the code is: this target in this language. Choices about the rough map
  // belong to it, and carry over neither to another target nor to another language.
  const viewKey = snapshot ? `${targetKey(snapshot.target)}|${language}` : "";
  // The user may look at the rough map while the AI reads (labelled rough meanwhile). Once a rough
  // map is on screen for this view (the AI failed, or none is set up), a new read keeps showing it
  // rather than turning it back into a wait.
  const [roughMeanwhileFor, setRoughMeanwhileFor] = useState<string | null>(null);
  const roughShown = (refinement?.state === "failed" || refinement?.state === "unavailable") && !refinement.updating;
  useEffect(() => {
    if (roughShown) setRoughMeanwhileFor(viewKey);
  }, [roughShown, viewKey]);
  const roughMeanwhile = readingFirstMap && roughMeanwhileFor === viewKey;
  const awaitingAi = readingFirstMap && !roughMeanwhile;
  const archModel = useMemo(
    () =>
      snapshot && !awaitingAi && hasArchitecture(snapshot.architecture)
        ? mergeLayerDetails(snapshot.architecture, layerDetails)
        : undefined,
    [snapshot, layerDetails, awaitingAi]
  );
  const archIndex = useMemo(
    () => (archModel ? indexArchitecture(archModel.layers) : null),
    [archModel]
  );
  /** The snapshot as the card and composer see it: with every loaded architecture level. */
  const viewSnapshot = useMemo(
    // The copy is still that snapshot: details asked from it name the snapshot and reading on screen.
    () => (snapshot && archModel ? keepSnapshotIdentity(snapshot, { ...snapshot, architecture: archModel }) : snapshot),
    [snapshot, archModel]
  );
  const answerLinks = useMemo(() => (viewSnapshot ? lazyAnswerLinks(viewSnapshot) : undefined), [viewSnapshot]);

  // When the AI's map arrives in place of the wait or the rough map (or of an AI map being
  // updated) in the same view, it fades in and a short note says what happened. An open card
  // stays and updates in place; a layer the new map no longer has shows no card.
  const [mapArriving, setMapArriving] = useState(false);
  const readingViewRef = useRef<string | null>(null);
  const architectureSource = snapshot?.architecture?.source;
  const architectureSignature = snapshot?.architecture?.signature;
  useEffect(() => {
    const wasReadingHere = readingViewRef.current === viewKey;
    readingViewRef.current = refinement?.state === "reading" ? viewKey : null;
    if (!wasReadingHere || architectureSource !== "ai" || refinement) return;
    showTransientInfo(t("architecture.reading.ready", { repo: snapshot?.target.repoName ?? "" }));
    setMapArriving(true);
    const timer = window.setTimeout(() => setMapArriving(false), MAP_ARRIVE_MS);
    return () => {
      window.clearTimeout(timer);
      setMapArriving(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [architectureSource, architectureSignature, refinement?.state, viewKey]);

  // A rough map is always labelled by the navigator's tag. The line under the top bar speaks only
  // while there is something to follow or do: the AI reading, or a failed read to try again (it
  // stays, so Try again is always one click away). With no AI tool set up the tag alone says it:
  // a strip that never leaves would cost the map its room and a repaint on every dive.
  const showReadStatus = refinement !== undefined && refinement.state !== "unavailable";
  // One working line at a time: a target opening, then a build that runs, then the map being read,
  // then a finished build (why it stopped, with Retry), then how the map was read.
  const runLine = Boolean(agentRun && !targetLoad && (agentRun.status === "running" || refinement?.state !== "reading"));
  const handleRetryArchitecture = useCallback(() => {
    void retryArchitectureRead().catch(() => showTransientError(t("architecture.reading.retryFailed")));
  }, [showTransientError, t]);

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
    return fresh && fresh.version === draftVersion ? fresh.overlays : (layerDetails[key]?.overlays ?? []);
  }, [archModel, focusPath, layerDetails, scopeOverlays, draftVersion]);

  // After the draft changes, the level on screen fetches its overlays again (only them).
  const hasArchModel = Boolean(archModel);
  const scopeOverlaysRef = useRef(scopeOverlays);
  scopeOverlaysRef.current = scopeOverlays;
  const focusScopeKey = focusPath[focusPath.length - 1] ?? ARCHITECTURE_ROOT_ID;
  useEffect(() => {
    if (!hasArchModel || draftVersion === 0) return;
    if (scopeOverlaysRef.current[focusScopeKey]?.version === draftVersion) return;
    let cancelled = false;
    void fetchLayerDetail(focusScopeKey, { fresh: true }).then((detail) => {
      if (cancelled || !detail) return;
      setScopeOverlays((prev) => ({ ...prev, [focusScopeKey]: { version: draftVersion, overlays: detail.overlays } }));
    });
    return () => {
      cancelled = true;
    };
  }, [hasArchModel, focusScopeKey, draftVersion]);

  useEffect(() => {
    if (snapshot) applyDraft(snapshot.designDraft ?? null, false);
  }, [snapshot, applyDraft]);

  /** The draft shows unless the reader compares with Now, which also lifts its glass off the map. */
  const showDraft = draftView === "draft";
  const mapLayerState = useMemo(
    () => (showDraft ? layerState : { ...layerState, visibleById: { ...layerState.visibleById, draft: false } }),
    [showDraft, layerState]
  );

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
      // Code carried over from the map before is a placeholder: always loaded afresh.
      const force = forceReload || carriedFlowsRef.current.has(flowId);
      if (!force && scopedLayersRef.current[flowId] !== undefined) {
        return;
      }
      const detail = await fetchFlowDetail(flowId, { fresh: force });
      if (!detail) return;
      // Fresh code is in: the placeholder mark goes only now (a failed load is tried again).
      carriedFlowsRef.current.delete(flowId);
      startTransition(() => {
        setScopedLayersByFlowId((prev) => ({
          ...prev,
          [flowId]: detail.layers
        }));
        // Only the code goes in: titles and explanations stay as the newest publication has them,
        // and nothing changes (no new snapshot) when the detail adds no code.
        setSnapshot((prev) => (prev ? mergeFlowCode(prev, detail) : prev));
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

  // An open journey code sheet on a lean map: its flow's code loads again after each update (the
  // code carried over from the map before stays on screen until it arrives).
  const codeSheetFlowId = codeSheet?.lens === "scenarios" ? codeSheet.scenarioId ?? null : null;
  useEffect(() => {
    if (!codeSheetFlowId || !snapshot) return;
    const flow = (snapshot.scenarios ?? []).find((s) => s.id === codeSheetFlowId);
    if (!flow) return;
    if (!carriedFlowsRef.current.has(codeSheetFlowId) && flow.steps.every((st) => Boolean(st.codeSnippet))) {
      return;
    }
    // Not forced: a carried flow forces itself, and a step without code must not reload forever.
    void hydrateFlowDetail(codeSheetFlowId);
  }, [codeSheetFlowId, snapshot, hydrateFlowDetail]);

  const handleOpenNodeCode = useCallback(
    (nodeId: string, methodId?: string | null, line?: number) => {
      setCodeSheet({
        lens: "system-map",
        nodeId,
        methodId: methodId ?? null,
        line: line ?? null,
        returnLabel:
          expandedFlowIds.size > 0
            ? translate("app.codeSheet.backToFlow")
            : translate("app.codeSheet.backToMap")
      });
    },
    [expandedFlowIds.size]
  );

  /** A name in an answer: a layer is shown where it sits (its level, selected); a module opens. */
  const handleAnswerLink = useCallback(
    (link: AnswerLink) => {
      if (link.kind === "node") {
        handleOpenNodeCode(link.id, link.methodId ?? null, link.line);
        return;
      }
      if (!archIndex) return;
      const path = layerPathIds(archIndex, link.id);
      startTransition(() => {
        setFocusPath(path.slice(0, -1));
        setSelected({ kind: "layer", id: link.id });
        setCodeSheet(null);
        setNavigationSeq((s) => s + 1);
      });
    },
    [archIndex, handleOpenNodeCode]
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
      } else if (el.kind === "system-flow" && snapshot) {
        const step = snapshot.architecture?.system?.centralFlow?.steps[el.step];
        const node = step?.modules.map((f) => findNodeForFile(snapshot, f)).find((n) => n !== undefined);
        if (node) handleOpenNodeCode(node.id);
      } else if (el.kind === "system-node" && snapshot) {
        const part = snapshot.architecture?.system?.nodes.find((n) => n.id === el.id);
        const node = part?.modules?.map((f) => findNodeForFile(snapshot, f)).find((n) => n !== undefined);
        if (node) handleOpenNodeCode(node.id);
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

  /** Opens one file's code, from a list of files on the card. */
  const handleOpenFile = useCallback(
    (filePath: string) => {
      const node = snapshot ? findNodeForFile(snapshot, filePath) : undefined;
      if (node) handleOpenNodeCode(node.id);
    },
    [handleOpenNodeCode, snapshot]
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

  // The arrow a Uses / Used by row points at: lit while the row is hovered, and kept lit after a
  // click flies to the other layer, for as long as that selection lasts.
  const [cardHoveredCall, setCardHoveredCall] = useState<LayerCallRef | null>(null);
  const [openedCall, setOpenedCall] = useState<(LayerCallRef & { selection: SelectedElement }) | null>(null);
  const handleOpenCardCall = useCallback(
    (call: LayerCallRef, layerId: string) => {
      setCardHoveredCall(null);
      const selection: SelectedElement = { kind: "layer", id: layerId };
      handleSelectElement(selection);
      setOpenedCall({ ...call, selection });
    },
    [handleSelectElement]
  );
  // Selecting anything again, even the same layer, makes a new selection: the arrow goes out.
  const litCall = cardHoveredCall ?? (openedCall && selected === openedCall.selection ? openedCall : null);

  /** A layer's part from its card: a sub-layer is shown inside the layer, a module opens its code. */
  const handleOpenCardPart = useCallback(
    (part: LayerExplanationPart, layerId: string) => {
      if (part.kind === "module") {
        const node = snapshot ? findNodeForFile(snapshot, part.id) : undefined;
        if (node) handleOpenNodeCode(node.id);
        return;
      }
      const path = archIndex ? layerPathIds(archIndex, layerId) : [];
      startTransition(() => {
        setFocusPath(path);
        setSelected({ kind: "layer", id: part.id });
        setCodeSheet(null);
        setNavigationSeq((s) => s + 1);
      });
    },
    [archIndex, snapshot, handleOpenNodeCode]
  );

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

  // Walkthrough: the mole walks a journey with an example input while the camera follows it. It
  // owns the level on screen while it runs and puts the map back where it was when it ends.
  const { rightPanelInset, bottomPanelHeight } = useChromeSafeZone();
  const [walkRequest, setWalkRequest] = useState<WalkthroughRequest | null>(null);
  const [walkMarks, setWalkMarks] = useState<MapWalkMarks | null>(null);
  const walkReturnRef = useRef<string[] | null>(null);
  /**
   * Where focus goes back to when the walk ends: the journey chip it was started from (by journey
   * and the layer it sits on), else the control that opened it. Restored once the level it was
   * opened on is back on screen.
   */
  type WalkFocusReturn = { flowId?: string; chipLayerId?: string; element: HTMLElement | null; level: string[] };
  const walkFocusReturnRef = useRef<WalkFocusReturn | null>(null);
  const [walkFocusReturn, setWalkFocusReturn] = useState<WalkFocusReturn | null>(null);
  const openWalkthrough = useCallback((flowId?: string, fromLayerId?: string) => {
    if (walkReturnRef.current === null) {
      walkReturnRef.current = focusPathRef.current;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      walkFocusReturnRef.current = {
        flowId,
        chipLayerId: fromLayerId,
        element: active,
        level: focusPathRef.current
      };
    }
    setWalkFocusReturn(null);
    setSelected(null);
    setCodeSheet(null);
    setWalkRequest((prev) => ({ seq: (prev?.seq ?? 0) + 1, flowId }));
  }, []);
  const closeWalkthrough = useCallback(() => {
    const back = walkReturnRef.current;
    walkReturnRef.current = null;
    setWalkRequest(null);
    setWalkMarks(null);
    setWalkFocusReturn(walkFocusReturnRef.current);
    walkFocusReturnRef.current = null;
    startTransition(() => {
      if (back) setFocusPath(back);
      setNavigationSeq((s) => s + 1);
    });
  }, []);
  useEffect(() => {
    const ret = walkFocusReturn;
    if (!ret) return;
    const onLevel = focusPath.length === ret.level.length && focusPath.every((id, i) => id === ret.level[i]);
    if (!onLevel) return;
    // The level has committed; its chips are drawn with it, a frame or two later at most.
    let frame = 0;
    let tries = 0;
    const tryFocus = () => {
      const chip = ret.flowId
        ? document.querySelector<HTMLElement>(
            `[data-testid='arch-flow-chip'][data-flow-id="${CSS.escape(ret.flowId)}"]` +
              (ret.chipLayerId ? `[data-layer-id="${CSS.escape(ret.chipLayerId)}"]` : "")
          )
        : null;
      if (!chip && ret.flowId && tries++ < 20) {
        frame = requestAnimationFrame(tryFocus);
        return;
      }
      const target =
        chip ??
        (ret.element?.isConnected ? ret.element : document.querySelector<HTMLElement>("[data-testid='composer-walkthrough']"));
      target?.focus({ preventScroll: true });
      setWalkFocusReturn(null);
    };
    frame = requestAnimationFrame(tryFocus);
    return () => cancelAnimationFrame(frame);
  }, [walkFocusReturn, focusPath]);
  useEffect(() => {
    if (!walkFocusReturn) return;
    // A level that never comes back (the map moved on) must not pull focus later.
    const timer = window.setTimeout(() => setWalkFocusReturn(null), 3000);
    return () => window.clearTimeout(timer);
  }, [walkFocusReturn]);
  const showWalkStep = useCallback((place: WalkStepPlace | null, marks: MapWalkMarks | null) => {
    // One render per step: the marks, the level and the fit change together. The camera moves only
    // when the step is on another level or its card is out of view: a fit that changes nothing
    // would still toggle every glass surface's blur.
    const card = place
      ? document.querySelector(`[data-testid='arch-layer'][data-layer-id="${CSS.escape(place.layerId)}"]`)
      : null;
    const r = card?.getBoundingClientRect();
    const bubble = document.querySelector("[data-testid='walkthrough']")?.getBoundingClientRect();
    const underBubble = Boolean(
      r && bubble && r.left < bubble.right && r.right > bubble.left && r.top < bubble.bottom && r.bottom > bubble.top
    );
    const inView =
      !underBubble &&
      Boolean(r && r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight);
    startTransition(() => {
      setWalkMarks(marks);
      if (!place) return;
      const sameLevel =
        focusPathRef.current.length === place.focusPath.length &&
        focusPathRef.current.every((id, i) => id === place.focusPath[i]);
      if (sameLevel && inView) return;
      setFocusPath(sameLevel ? focusPathRef.current : place.focusPath);
      setNavigationSeq((s) => s + 1);
    });
  }, []);
  // Once the bubble has reserved its band, the level on screen fits beside it.
  const walkOpen = walkRequest !== null;
  // Only the walk's own band: an answer opening over the bar never moves the camera.
  const walkBand = rightPanelInset + getBottomPanelInset(bottomPanelHeight);
  useEffect(() => {
    if (walkOpen && walkBand > 0) setNavigationSeq((s) => s + 1);
  }, [walkOpen, walkBand]);
  const knownWalkLayer = useCallback((id: string) => Boolean(archIndex?.byId.has(id)), [archIndex]);
  const walkLayerName = useCallback((id: string) => archIndex?.byId.get(id)?.name, [archIndex]);
  const canWalk =
    Boolean(archModel) &&
    !isDemoModeRequested() &&
    scenarios.some((s) => !s.parentFlowId && s.steps.length > 0);
  // Opening another target (or reopening this one) ends the walk: its journeys and requests are gone.
  const endWalkForNewTarget = useCallback(() => {
    walkReturnRef.current = null;
    walkFocusReturnRef.current = null;
    setWalkFocusReturn(null);
    setWalkRequest(null);
    setWalkMarks(null);
  }, []);
  // A target changed from elsewhere (another window's switch reaching this one) ends it too.
  const walkTargetKey = snapshot
    ? [snapshot.target.repoPath, snapshot.target.kind, snapshot.target.headRef, snapshot.target.baseRef ?? ""].join("|")
    : "";
  useEffect(() => {
    if (walkReturnRef.current !== null) endWalkForNewTarget();
  }, [walkTargetKey, endWalkForNewTarget]);

  const handleToggleLayerKind = useCallback(
    (kindOrId: string) => {
      // A transition: the sheets appear a frame later, and the click never holds up a frame.
      startTransition(() => setLayerState((prev) => {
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
      }));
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
      try {
        const requestId = beginTargetLoad(payload);
        setSwitchingTarget(true);
        const nextSnap = await switchTarget(payload, requestId);
        // Rendered as a transition: React draws the new map in slices and the page stays responsive.
        await drawTargetLoad(() => startTransition(() => {
          endWalkForNewTarget();
          showSnapshot(nextSnap);
        }));
        void fetchRecentTargets().then(setRecentTargets).catch(() => undefined);
        return null;
      } catch (err) {
        clearTargetLoad();
        const deferred = deferredRefreshRef.current;
        if (deferred && takeSnapshot(deferred)) showSnapshot(deferred);
        const message = targetErrorMessage(err);
        if (options.toastOnError ?? true) showTransientError(message);
        return message;
      } finally {
        deferredRefreshRef.current = null;
        endOwnLoad();
        switchInFlightRef.current = false;
        setSwitchingTarget(false);
      }
    },
    [showTransientError, beginTargetLoad, drawTargetLoad, clearTargetLoad, showSnapshot, endWalkForNewTarget]
  );

  const handleSwitchTargetInline = useCallback(
    (payload: TargetSwitchPayload) => handleSwitchTarget(payload, { toastOnError: false }),
    [handleSwitchTarget]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      // The map goes on screen as soon as it is read (unless a newer one overtook it, or a switch
      // is under way: its map decides); the accounts come on their own.
      void fetchAuthStatus().then(setAuthStatus).catch(() => undefined);
      if (switchInFlightRef.current) return;
      const nextSnap = await refreshSnapshot();
      if (!nextSnap) return;
      if (switchInFlightRef.current) {
        // The switch decides; if it fails, this read of the code still goes on screen.
        deferredRefreshRef.current = nextSnap;
        return;
      }
      if (takeSnapshot(nextSnap)) showSnapshot(nextSnap);
    } catch (err) {
      showTransientError(
        err instanceof Error ? err.message : translate("app.errors.refresh")
      );
    } finally {
      setRefreshing(false);
    }
  }, [showTransientError]);

  /** The last build asked for, and where, so a stopped one can be tried again there only. */
  const lastApplyRef = useRef<{ req: ApplyChangesRequest; target: string } | null>(null);
  const handleApplyAgent = useCallback(async (req: ApplyChangesRequest) => {
    const shown = snapshotRef.current?.target;
    lastApplyRef.current = { req, target: shown ? `${shown.repoPath}|${shown.displayLabel}` : "" };
    setApplyingAgent(true);
    setAgentRun({
      runId: `pending-${Date.now()}`,
      status: "running",
      phase: "preparing",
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
        setAgentRun(dismissedRunRef.current === run.runId ? null : run);
      }
      if (nextSnap) {
        showSnapshot(nextSnap);
      } else {
        const refreshed = await refreshSnapshot().catch(() => null);
        if (refreshed && takeSnapshot(refreshed)) {
          showSnapshot(refreshed);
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

  // Point -> Say -> See -> Build ---------------------------------------------------------------
  const focusLevelId = focusPath[focusPath.length - 1] ?? ARCHITECTURE_ROOT_ID;
  /** What a change is pointed at: the selected layer, call or module on this level, else the level. */
  const changePoint = useMemo((): { label: string; scope: DraftScope } | null => {
    if (!selected || !archIndex || !snapshot) return null;
    if (selected.kind === "layer") {
      const layer = archIndex.byId.get(selected.id);
      // Only a layer on the level on screen (a link can select one deeper down).
      const onLevel = (archIndex.parentOf.get(selected.id) ?? ARCHITECTURE_ROOT_ID) === focusLevelId;
      return layer && onLevel ? { label: layer.name, scope: { kind: "layer", layerId: layer.id } } : null;
    }
    if (selected.kind === "edge") {
      const call = parseArchCallSelection(selected.id);
      return call && archIndex.byId.has(call.fromId) && archIndex.byId.has(call.toId)
        ? { label: selected.label ?? call.fromId, scope: { kind: "call", ...call } }
        : null;
    }
    if (selected.kind === "node" && focusLevelId !== ARCHITECTURE_ROOT_ID) {
      const file = snapshot.nodes.find((n) => n.id === selected.id)?.filePath?.replace(/\\/g, "/");
      return file ? { label: file.split("/").pop() ?? file, scope: { kind: "module", layerId: focusLevelId, path: file } } : null;
    }
    return null;
  }, [selected, archIndex, snapshot, focusLevelId]);
  /**
   * Inside a layer with no sub-layers there is no level of layers to reshape: a change is drawn one
   * level up, pointed at that layer, and the chip says so instead of "This level".
   */
  const leafPoint = useMemo((): { label: string; scope: DraftScope; fixed: true } | null => {
    const level = focusLevelId === ARCHITECTURE_ROOT_ID ? undefined : archIndex?.byId.get(focusLevelId);
    return level && level.children.length === 0
      ? { label: level.name, scope: { kind: "layer", layerId: level.id }, fixed: true }
      : null;
  }, [focusLevelId, archIndex]);
  const effectiveChangePoint = changePoint ?? leafPoint;

  const draftAbortRef = useRef<AbortController | null>(null);
  const handleDraftChange = useCallback(
    async (intent: string): Promise<boolean> => {
      setDrafting(true);
      setOpenMark(null);
      const abort = new AbortController();
      draftAbortRef.current = abort;
      try {
        const next = await requestDraft({
          signal: abort.signal,
          levelId: focusLevelId,
          scope: effectiveChangePoint?.scope ?? { kind: "level" },
          intent,
          demoSummary: (layerId) =>
            t("design.summary.changeBehaviour", { name: archIndex?.byId.get(layerId)?.name ?? layerId, what: intent })
        });
        applyDraft(next);
        sayLostHandEdits(next);
        setDraftView("draft");
        // A new change: the line about the last finished build has had its say.
        setAgentRun((prev) => {
          if (!prev || prev.status === "running") return prev;
          dismissedRunRef.current = prev.runId;
          return null;
        });
        // The draft is what to look at now: the card about what was pointed at would cover it.
        setSelected(null);
        return true;
      } catch (err) {
        // Stopped by the engineer: Stop already said so.
        if (abort.signal.aborted) return false;
        showTransientError(
          err instanceof DraftRejected || err instanceof Error ? err.message : t("design.errors.draftFailed")
        );
        return false;
      } finally {
        if (draftAbortRef.current === abort) {
          draftAbortRef.current = null;
          setDrafting(false);
        }
      }
    },
    [focusLevelId, effectiveChangePoint, archIndex, t, applyDraft, showTransientError]
  );

  const reviewEdit = useCallback(
    async (editId: string, action: "keep" | "drop", returnFocus?: HTMLElement) => {
      setOpenMark(null);
      try {
        applyDraft(await reviewDraftEdit(editId, action));
        if (action === "keep") {
          // Back to the mark it was opened from, so Tab carries on from there.
          window.requestAnimationFrame(() => {
            // Only when focus was lost with the popover; never away from where the user moved it.
            const active = document.activeElement;
            if (active && active !== document.body) return;
            const again = returnFocus?.isConnected
              ? returnFocus
              : document.querySelector<HTMLElement>(`[data-testid='world-map'] [data-edit-id='${CSS.escape(editId)}']`);
            again?.focus({ preventScroll: true });
          });
        } else {
          // Focus moves on to the next mark, so the keyboard can keep reviewing.
          window.requestAnimationFrame(() => {
            const active = document.activeElement;
            if (active && active !== document.body) return;
            document.querySelector<HTMLElement>("[data-testid='world-map'] [data-edit-id]")?.focus({ preventScroll: true });
          });
        }
      } catch (err) {
        showTransientError(err instanceof Error ? err.message : t("design.errors.draftFailed"));
      }
    },
    [applyDraft, showTransientError, t]
  );

  const handleDraftMark = useCallback(
    (editId: string, action: DraftMarkAction, anchor: HTMLElement) => {
      // While the draft is being written or built its marks are about to change; review waits.
      if (drafting || applyingAgent) return;
      if (action === "drop") void reviewEdit(editId, "drop");
      else setOpenMark((prev) => (prev?.editId === editId ? null : { editId, anchor }));
    },
    [reviewEdit, drafting, applyingAgent]
  );

  /** The draft on screen, as Undo and changes made on the map name it to the server. */
  // The draft the user is looking at: the one rendered, not one received a moment ago and not yet
  // drawn (another tab's change must never be undone unseen).
  const renderedDraftRef = useRef<DesignDraft | null>(null);
  // One change to the draft at a time: a double click or a held Ctrl+Z is one request, and the next
  // waits until the answer to this one is on screen, so it always names what the user sees.
  const draftChangeBusyRef = useRef(false);
  // The same, for what is on screen: Build waits while a change to the draft (an include, say) is on its way.
  const [draftSaving, setDraftSaving] = useState(false);
  const markDraftBusy = useCallback((busy: boolean) => {
    draftChangeBusyRef.current = busy;
    setDraftSaving(busy);
  }, []);
  const awaitingRenderRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    renderedDraftRef.current = draft;
    if (awaitingRenderRef.current && draft && `${draft.id}@${draft.updatedAt}` === awaitingRenderRef.current) {
      awaitingRenderRef.current = null;
      markDraftBusy(false);
    }
  }, [draft]);
  const seenDraft = useCallback((): DraftSeen | null => {
    const shown = renderedDraftRef.current;
    return shown && shownViewRef.current
      ? { revision: `${shown.id}@${shown.updatedAt}`, target: shownViewRef.current }
      : null;
  }, []);
  // The view on screen as committed (not a render in progress), for answers that arrive later.
  const shownViewRef = useRef("");
  useLayoutEffect(() => {
    shownViewRef.current = snapshot ? `${snapshot.target.repoPath}|${snapshot.target.displayLabel}` : "";
  }, [snapshot]);
  /**
   * Sends one change made on the draft on screen. Its answer lands only while that draft is still
   * the one shown: a newer one (another tab, a refine) that arrived meanwhile is never overwritten.
   */
  const changeShownDraft = useCallback(
    async (send: (seen: DraftSeen) => Promise<DesignDraft | null>, done?: string) => {
      const seen = seenDraft();
      if (!seen || drafting || applyingAgent) return;
      // A change made while the last one is still on its way is not lost without a word.
      if (draftChangeBusyRef.current) {
        showTransientInfo(t("design.bar.stillSaving"));
        return;
      }
      markDraftBusy(true);
      setOpenMark(null);
      let waitsForRender = false;
      try {
        const next = await send(seen);
        // Still on the view it was made on (a branch switch meanwhile shows another draft) ...
        if (shownViewRef.current !== seen.target) return;
        const latest = draftSignatureRef.current;
        // ... and the draft received last is the one it changed, or already this answer (its event came first).
        const answered = next ? `${next.id}@${next.updatedAt}` : "";
        if (latest.startsWith(`${seen.revision}:`) || (answered && latest.startsWith(`${answered}:`))) {
          applyDraft(next);
          if (done) showTransientInfo(done);
          const rendered = renderedDraftRef.current;
          waitsForRender = Boolean(answered) && (!rendered || `${rendered.id}@${rendered.updatedAt}` !== answered);
          if (waitsForRender) {
            awaitingRenderRef.current = answered;
            // Never stuck: a render that never comes (the draft replaced meanwhile) frees it soon.
            window.setTimeout(() => {
              if (awaitingRenderRef.current === answered) {
                awaitingRenderRef.current = null;
                markDraftBusy(false);
              }
            }, 2000);
          }
        }
      } catch (err) {
        // Said only on the view it was made on: after a switch it is about a draft no longer shown.
        if (shownViewRef.current === seen.target) {
          showTransientError(err instanceof Error ? err.message : t("design.errors.draftFailed"));
        }
      } finally {
        if (!waitsForRender) markDraftBusy(false);
      }
    },
    [seenDraft, drafting, applyingAgent, applyDraft, markDraftBusy, showTransientError, showTransientInfo, t]
  );
  /** Steps the draft back one change (a request, a drop or a change made on the map). */
  const handleUndoDraft = useCallback(async () => {
    if (!renderedDraftRef.current?.undoable) return;
    await changeShownDraft((seen) => undoDraft(seen), t("design.bar.undone"));
  }, [changeShownDraft, t]);

  /** A change drawn on the map itself: renamed in place, a call drawn or taken away. */
  const handleTweakDraft = useCallback(
    (delta: DesignDelta, replaceEditId?: string) => changeShownDraft((seen) => tweakDraft(delta, seen, replaceEditId)),
    [changeShownDraft]
  );
  const handleDrawnTweak = useCallback((delta: DesignDelta) => void handleTweakDraft(delta), [handleTweakDraft]);

  /** The parts elsewhere on the map the draft says it also needs, as the draft bar names them. */
  const alsoAffected = useMemo(() => {
    if (!draft?.alsoAffects?.length || !archIndex) return [];
    return draft.alsoAffects.flatMap((a) => {
      const layer = archIndex.byId.get(a.layerId);
      // A part the map no longer has is still kept out, by what it guards: it stays in the list, by its name then.
      if (!layer) {
        return a.guard ? [{ layerId: a.layerId, name: a.guard.name, path: "", why: a.why, included: Boolean(a.included), earlier: Boolean(a.earlier), missing: true }] : [];
      }
      const around = layerPathIds(archIndex, a.layerId)
        .slice(0, -1)
        .map((id) => archIndex.byId.get(id)?.name ?? id);
      return [{ layerId: a.layerId, name: layer.name, path: around.join(" › "), why: a.why, included: Boolean(a.included), earlier: Boolean(a.earlier) }];
    });
  }, [draft, archIndex]);
  const handleIncludeAlsoAffected = useCallback(
    (layerId: string, include: boolean) => {
      // The ticked box beside the part is the answer: no toast over the popover saying it again.
      return changeShownDraft((seen) => includeAlsoAffected(layerId, include, seen));
    },
    [changeShownDraft]
  );
  const handleShowAlsoAffected = useCallback(
    (layerId: string) => handleAnswerLink({ kind: "layer", id: layerId, label: archIndex?.byId.get(layerId)?.name ?? layerId }),
    [archIndex, handleAnswerLink]
  );

  const handleDiscardDraft = useCallback(async () => {
    setOpenMark(null);
    try {
      await discardDraft();
      applyDraft(null);
      setDraftView("draft");
      showTransientInfo(t("design.bar.discarded"));
    } catch (err) {
      showTransientError(err instanceof Error ? err.message : t("design.errors.draftFailed"));
    }
  }, [applyDraft, showTransientError, showTransientInfo, t]);

  /**
   * Try again repeats the last build, only where it was asked for, and only when trying again can
   * help: not when the draft itself was refused, the PR is already pushed, or another build runs.
   * A draft build takes the draft as it is now (Keep and Drop may have moved it on).
   */
  const lastFailure = agentRun?.status === "failed" ? agentRun.failure : undefined;
  const shownTarget = snapshot ? `${snapshot.target.repoPath}|${snapshot.target.displayLabel}` : "";
  const retryLastBuild =
    lastApplyRef.current &&
    !applyingAgent &&
    agentRun?.status === "failed" &&
    lastApplyRef.current.target === shownTarget &&
    lastFailure !== "draft" &&
    lastFailure !== "prNotOpened" &&
    // The pull request moved on: the same build would be refused again until it is reviewed anew.
    lastFailure !== "prMoved" &&
    lastFailure !== "busy" &&
    (!lastApplyRef.current.req.draft ||
      Boolean(draft && !draft.stale && lastApplyRef.current.req.draftRevision === `${draft.id}@${draft.updatedAt}`))
      ? () => void buildWhenSaved(lastApplyRef.current!.req)
      : undefined;

  const handleCancelDraft = useCallback(() => {
    draftAbortRef.current?.abort();
    draftAbortRef.current = null;
    void cancelDraftChange().catch(() => undefined);
    setDrafting(false);
    showTransientInfo(t("design.errors.draftCancelled"));
  }, [showTransientInfo, t]);

  const handleRedrawDraft = useCallback(async () => {
    setDrafting(true);
    setOpenMark(null);
    // Owned like a draft request, so Stop (or a newer request) is not undone when this one ends.
    const abort = new AbortController();
    draftAbortRef.current = abort;
    try {
      const next = await redrawDraft();
      if (abort.signal.aborted) return;
      applyDraft(next);
      sayLostHandEdits(next);
      setDraftView("draft");
    } catch (err) {
      if (abort.signal.aborted || (err instanceof DraftRejected && err.errors.some((e) => e.code === "draftCancelled"))) return;
      showTransientError(err instanceof Error ? err.message : t("design.errors.draftFailed"));
    } finally {
      if (draftAbortRef.current === abort) {
        draftAbortRef.current = null;
        setDrafting(false);
      }
    }
  }, [applyDraft, showTransientError, t]);

  /**
   * Every way a build starts (Build, Ctrl+Enter, Retry): never on an answer still on its way (a part
   * just let in or kept out), which it would build without. It waits for that answer, and says so.
   */
  const buildWhenSaved = useCallback(
    (req: ApplyChangesRequest): boolean => {
      if (draftChangeBusyRef.current) {
        showTransientInfo(t("design.bar.stillSaving"));
        return false;
      }
      void handleApplyAgent(req);
      return true;
    },
    [handleApplyAgent, showTransientInfo, t]
  );

  const handleBuildDraft = useCallback(() => {
    if (!draft || draft.stale || draft.edits.length === 0 || applyingAgent || drafting) return;
    const started = buildWhenSaved({
      mode: "pr",
      draft: true,
      draftRevision: `${draft.id}@${draft.updatedAt}`,
      reviewedTarget: snapshot ? `${snapshot.target.repoPath}|${snapshot.target.displayLabel}` : ""
    });
    if (!started) return;
    setOpenMark(null);
    setDraftView("draft");
  }, [draft, applyingAgent, drafting, buildWhenSaved, snapshot]);

  // `\` compares Now and Draft, Ctrl+Z undoes the last change and Ctrl+Enter builds, from anywhere
  // but a text field.
  useEffect(() => {
    if (!draft) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Only on the map: never while settings, code or another dialog is open over it. From the
      // bottom bar, only while it is describing a change (Ask has its own Enter).
      if (settingsOpen || codeSheet || document.querySelector("[role='dialog'][aria-modal='true']")) return;
      const target = e.target as HTMLElement | null;
      const typing = target?.closest?.("input, textarea, select, [contenteditable='true']");
      const composer = target?.closest?.("[data-testid='chrome-composer-dock']") as HTMLElement | null | undefined;
      const askingInComposer = Boolean(composer && composer.dataset.mode !== "build");
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !askingInComposer && (!typing || composer)) {
        e.preventDefault();
        handleBuildDraft();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        (e.key.toLowerCase() === "z" || e.code === "KeyZ") &&
        !typing
      ) {
        // Undo changes the draft, so it works only while the draft is shown, not while comparing with Now.
        if (draftView !== "draft") return;
        e.preventDefault();
        void handleUndoDraft();
      } else if (e.key === "\\" && !typing && !draft.stale && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setOpenMark(null);
        setDraftView((v) => (v === "draft" ? "now" : "draft"));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draft, draftView, handleBuildDraft, handleUndoDraft, settingsOpen, codeSheet]);

  // A mark's reason belongs to the level and the repository it was opened on.
  const shownViewKey = snapshot ? `${snapshot.target.repoPath}|${snapshot.target.displayLabel}` : "";
  useEffect(() => {
    setOpenMark(null);
  }, [focusLevelId, shownViewKey]);

  /** What a split or merge does exactly, in names: the same edit the agent is given. */
  const editDetails = (edit: DesignDraftEdit): Array<{ name: string; members: string[] }> => {
    // A sub-layer by its name; a module by its whole path, so two index.ts files never look alike.
    const nameOf = (id: string) => archIndex?.byId.get(id)?.name ?? id;
    const d = edit.delta;
    if (d.op === "split-layer") return d.parts.map((p) => ({ name: p.name, members: p.members.map(nameOf) }));
    if (d.op === "merge-layers") return [{ name: d.name, members: d.layerIds.map(nameOf) }];
    return [];
  };

  const openEdit =
    openMark && draft && showDraft && !codeSheet && !drafting && openMark.anchor.isConnected
      ? draft.edits.find((e) => e.id === openMark.editId)
      : undefined;
  const draftElsewhere =
    draft && archIndex && draft.levelId !== focusLevelId
      ? {
          name:
            draft.levelId === ARCHITECTURE_ROOT_ID
              ? (snapshot?.target.repoName ?? "")
              : (archIndex.byId.get(draft.levelId)?.name ?? draft.levelId),
          onShow: () => goToLayer(draft.levelId === ARCHITECTURE_ROOT_ID ? null : draft.levelId)
        }
      : undefined;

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
        if (refreshed && takeSnapshot(refreshed)) {
          showSnapshot(refreshed);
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
        if (refreshed && takeSnapshot(refreshed)) {
          showSnapshot(refreshed);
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
          showSnapshot(res.snapshot);
        } else {
          const nextSnap = await refreshSnapshot().catch(() => null);
          if (nextSnap && takeSnapshot(nextSnap)) {
            showSnapshot(nextSnap);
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
        </div>
      )}

      {/* One working line at a time: a target opening (the build's own result, say) goes first. */}
      {runLine && agentRun && (
        <AgentRunBanner
          run={agentRun}
          currentTargetUrl={snapshot.target.prMetadata?.url}
          currentBranch={snapshot.target.kind === "branch" ? snapshot.target.branchName : undefined}
          onShowBranch={(branch) => void handleSwitchTarget({ kind: "branch", branch, input: "" })}
          onInspectCreatedPr={(prUrl, prNumber) =>
            void handleSwitchTarget({
              kind: "pr",
              pr: prNumber,
              input: prUrl
            })
          }
          onRetry={retryLastBuild}
          onDismiss={() => {
            dismissedRunRef.current = agentRun.runId;
            setAgentRun(null);
          }}
        />
      )}

      <main className={`fl-workspace is-fullbleed-map${mapArriving ? " is-map-arriving" : ""}`}>
        {/* 100%-Width GPU World Map: the architecture layers, or the flow map when there is no architecture */}
        {awaitingAi && (
          <ArchitectureSkeleton
            count={snapshot.architecture?.layers.length ?? 0}
            repoName={snapshot.target.repoName}
            onShowRough={() => setRoughMeanwhileFor(viewKey)}
          />
        )}
        {!awaitingAi && (archModel ? (
          <LayerVisibilityContext.Provider value={mapLayerState}>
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
            onContextMenu={mapMenuStore.open}
            draft={draft}
            showDraft={showDraft}
            activeEditId={openEdit?.id ?? null}
            onDraftMark={handleDraftMark}
            onDraftTweak={drafting || applyingAgent ? undefined : handleDrawnTweak}
            onDraftConnecting={setConnectingFrom}
            walk={walkMarks}
            highlightedCall={litCall}
          />
          </LayerVisibilityContext.Provider>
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
        ))}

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
          staleServer={staleServer}
          onMergePullRequest={handleMergePullRequest}
          onRefresh={() => void handleRefresh()}
          onOpenSettings={() => setSettingsOpen(true)}
          onConnectAccount={handleConnectAccount}
          onDisconnectAccount={handleDisconnectAccount}
        />

        {/* One working line at a time (runLine says which). */}
        {!targetLoad && !runLine && refinement && showReadStatus && (
          <ArchitectureReadStatus
            refinement={refinement}
            repoName={snapshot.target.repoName}
            roughMeanwhile={roughMeanwhile}
            onRetry={handleRetryArchitecture}
          />
        )}

        {/* Floating Surface 2: Top-Left 3D Isometric Glass Staircase ("Where you are" + Inline Overlays + Start Here) */}
        <StrataNavigator
          waitingForMap={awaitingAi}
          roughMap={roughShown || roughMeanwhile ? { noAi: refinement?.state === "unavailable" } : undefined}
          repoName={snapshot.target.repoName}
          recentTargets={recentTargets.filter((r) => !isCurrentTarget(r, snapshot.target))}
          onOpenRecent={(r) => void handleSwitchTarget(recentTargetPayload(r))}
          architecture={
            archModel
              ? { model: archModel, focusPath, onGoTo: goToLayer, alsoAffected: draft && !draft.stale ? alsoAffected.filter((a) => !a.earlier).map((a) => a.layerId) : undefined }
              : undefined
          }
          scenarios={scenarios}
          currentDepth={currentDepth}
          activeFlow={activeFlowObj}
          activeStep={activeStepObj}
          codeOpen={Boolean(codeSheet)}
          systemHasChanges={systemHasChanges}
          activeDepthLayers={awaitingAi ? [] : archModel ? archOverlays : activeDepthLayers}
          layerState={layerState}
          onJumpToDepth={handleJumpToDepth}
          onSelectFlow={(fid) => handleDiveIntoFlow(fid)}
          onToggleStepDesign={(fid, sid) => handleToggleStepDesign(fid, sid)}
          onOpenStepCode={(fid, sid) => handleOpenStepCode(fid, sid)}
          onToggleLayerKind={handleToggleLayerKind}
        />

        {/* Glass strength, compare with base and run planned: on the map, next to their sheets */}
        {!awaitingAi && (
        <SheetControlChips
          layers={archModel ? archOverlays : activeDepthLayers}
          layerState={layerState}
          onChangeLayerOpacity={handleChangeLayerOpacity}
          onSetPeekingBase={(peeking) =>
            setLayerState((prev) => ({ ...prev, peekingBase: peeking }))
          }
        />
        )}

        {/* Permanent Reserved Bottom Glass AI Composer Dock */}
        <CommandComposer
          snapshot={snapshot}
          codeSheetOpen={Boolean(codeSheet)}
          applyingAgent={applyingAgent}
          externalModeTrigger={composerTrigger}
          onAskSystem={askDeepQuestion}
          answerLinks={answerLinks}
          onAnswerLink={handleAnswerLink}
          onFocusMatchedScenario={(fid, sid) => {
            if (archModel) {
              handleSelectElement({ kind: "scenario", id: fid });
              return;
            }
            handleDiveIntoFlow(fid);
            if (sid) setActiveStepId(sid);
          }}
          askScope={askScope}
          canChange={Boolean(archModel)}
          changePoint={effectiveChangePoint}
          onClearChangePoint={() => setSelected(null)}
          onDraftChange={handleDraftChange}
          onCancelDraft={handleCancelDraft}
          drafting={drafting}
          hasDraft={Boolean(draft)}
          draftBar={
            draft && archModel ? (
              <DraftBar
                draft={draft}
                drafting={drafting}
                building={applyingAgent}
                saving={draftSaving}
                view={draftView}
                onViewChange={(view) => {
                  setOpenMark(null);
                  setDraftView(view);
                }}
                onBuild={handleBuildDraft}
                onDiscard={() => void handleDiscardDraft()}
                onUndo={() => void handleUndoDraft()}
                connectingFrom={connectingFrom}
                also={
                  alsoAffected.length > 0
                    ? { parts: alsoAffected, onInclude: handleIncludeAlsoAffected, onShow: handleShowAlsoAffected }
                    : undefined
                }
                onRedraw={() => void handleRedrawDraft()}
                branchOnly={snapshot.target.forge.provider === "local"}
                elsewhere={draftElsewhere}
              />
            ) : undefined
          }
          onWalkthrough={canWalk ? () => openWalkthrough() : undefined}
        />

        {openEdit && openMark && (
          <DraftEditPopover
            key={openEdit.id}
            edit={openEdit}
            details={editDetails(openEdit)}
            anchor={openMark.anchor}
            onKeep={() => void reviewEdit(openEdit.id, "keep", openMark.anchor)}
            onDrop={() => void reviewEdit(openEdit.id, "drop")}
            onRename={renameDraftEditTo(openEdit, handleTweakDraft)}
            onClose={() => setOpenMark(null)}
          />
        )}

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

        {selected && !codeSheet && !walkRequest && !awaitingAi && (
          <ContextCard
            key={JSON.stringify(selected)}
            snapshot={viewSnapshot ?? snapshot}
            scenarios={scenarios}
            selected={selected}
            fallbackAnchor={selectionAnchor}
            onClose={() => setSelected(null)}
            onDiveIn={handleCardDiveIn}
            onViewCode={handleOpenCodeFromElement}
            onOpenFile={handleOpenFile}
            onAsk={(scope) => openScopedComposer("ask", scope)}
            onChange={(scope) => openScopedComposer("build", scope)}
            onOpenImprovement={(impId) =>
              handleSelectElement({ kind: "improvement", id: impId })
            }
            onWalk={canWalk ? openWalkthrough : undefined}
            onHoverCall={setCardHoveredCall}
            onOpenCall={handleOpenCardCall}
            onSelect={handleSelectElement}
            onOpenPart={handleOpenCardPart}
          />
        )}

        {walkRequest && archModel && (
          <Walkthrough
            request={walkRequest}
            repoName={snapshot.target.repoName}
            scenarios={scenarios}
            knownLayer={knownWalkLayer}
            layerName={walkLayerName}
            onShowStep={showWalkStep}
            onAsk={(scope) => openScopedComposer("ask", scope)}
            onExit={closeWalkthrough}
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
