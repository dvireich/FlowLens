import {
  memo,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Boxes,
  Clock,
  Code2,
  Compass,
  Cpu,
  ExternalLink,
  GitFork,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  MousePointerClick,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow
} from "lucide-react";
import { parseTrueDiffLines } from "./PrecisionMicroscopeView";
import { ConceptText } from "./ConceptText";
import { ExternalServiceBadge } from "./ExternalServiceIcon";
import { LayerSheets } from "./LayerSheets";
import { SyntaxTokenSpanList } from "./HighlightedCode";
import { NeighbourPills } from "./NeighbourPills";
import { SystemBanner } from "./SystemBanner";
import type {
  LayerVisibilityState,
  StrataDepthLevel
} from "./StrataNavigator";
import {
  sanitizePlainTextLabel,
  TRIGGER_KIND_LABELS
} from "../layout";
import { useChromeSafeZone } from "../chromeSafeZone";
import {
  createSpringCameraController,
  type CameraState,
  type SpringCameraController
} from "../springCamera";
import {
  tokenizeCodeLines,
  tokenizeUnifiedDiffRows
} from "../syntaxHighlight";
import type {
  ExternalServiceKind,
  FlowCoverageSummary,
  FlowLensSnapshot,
  FlowScenario,
  LayerNodeAnnotationItem,
  MapLayer,
  SelectedElement,
  TriggerKind
} from "../types";
import {
  computeWorldMapLayout,
  type ContainedSubFlowSummary,
  type PositionedFlowRegion,
  type PositionedStepItem,
  type RectBox,
  type WorldLayoutInput,
  type WorldMapLayoutResult
} from "../worldLayoutEngine";
import type {
  CompactWorkerLayoutResponse,
  LayoutWorkerMessage
} from "../layoutWorker";

const EMPTY_PLAN_ITEMS: LayerNodeAnnotationItem[] = [];
const EMPTY_CUSTOM_ITEMS: Array<{
  tint: string;
  item: LayerNodeAnnotationItem;
}> = [];

function TriggerIcon({ kind }: { kind: TriggerKind }) {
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

interface L0ScenarioTileProps {
  scenario: FlowScenario;
  tier: PositionedFlowRegion["tier"];
  x: number;
  y: number;
  width: number;
  stackDepthCount: number;
  subFlowCount: number;
  isMatched: boolean;
  hiddenAddedFlow: boolean;
  isSelectedFlow: boolean;
  usePlainTextStory: boolean;
  chgItem: LayerNodeAnnotationItem | null;
  chgOpacity: number;
  planItems: LayerNodeAnnotationItem[];
  impCount: number;
  firstImpLinkedId?: string;
  extTags?: LayerNodeAnnotationItem["tags"];
  customItems: Array<{ tint: string; item: LayerNodeAnnotationItem }>;
  onHoverChange: (flowId: string | null, scenario: FlowScenario) => void;
  onSelectFlowCard: (flowId: string) => void;
  onDiveIntoFlow: (flowId: string) => void;
  onSelectImprovement: (impId: string) => void;
}

const L0ScenarioTile = memo(
  function L0ScenarioTile({
    scenario,
    tier,
    x,
    y,
    width,
    stackDepthCount,
    subFlowCount,
    isMatched,
    hiddenAddedFlow,
    isSelectedFlow,
    usePlainTextStory,
    chgItem,
    chgOpacity,
    planItems,
    impCount,
    firstImpLinkedId,
    extTags,
    customItems,
    onHoverChange,
    onSelectFlowCard,
    onDiveIntoFlow,
    onSelectImprovement
  }: L0ScenarioTileProps) {
    const cleanTitle = sanitizePlainTextLabel(scenario.title);

    if (tier === "variant") {
      return (
        <div
          data-testid="map-node"
          data-flow-region-id={scenario.id}
          data-subflow-count={subFlowCount}
          className={[
            "fl-scenario-card",
            "is-variant-compact-pill",
            chgItem ? `has-change-sheet diff-${chgItem.state}` : "",
            planItems.length > 0 ? "has-planned-sheet" : "",
            !isMatched ? "is-dimmed-overlay" : "",
            hiddenAddedFlow ? "is-hidden-on-base" : "",
            isSelectedFlow ? "is-selected" : ""
          ]
            .filter(Boolean)
            .join(" ")}
          style={{
            position: "absolute",
            left: `${x}px`,
            top: `${y}px`,
            width: `${width}px`
          }}
          onMouseEnter={() => onHoverChange(scenario.id, scenario)}
          onMouseLeave={() => onHoverChange(null, scenario)}
          onClick={(e) => {
            e.stopPropagation();
            if (e.detail >= 2) return;
            onSelectFlowCard(scenario.id);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onDiveIntoFlow(scenario.id);
          }}
        >
          <div className="fl-variant-compact-row">
            <div className="fl-variant-compact-left">
              <span className="fl-variant-pill">
                ↳ {scenario.variantLabel || cleanTitle}
              </span>
              <h3 className="fl-scenario-title is-compact-var" dir="auto">
                {cleanTitle}
              </h3>
            </div>
            <button
              type="button"
              className="fl-dive-mini-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDiveIntoFlow(scenario.id);
              }}
              title="Dive into sub-flow"
            >
              <span>{scenario.steps.length} steps</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        data-testid="map-node"
        data-flow-region-id={scenario.id}
        data-subflow-count={subFlowCount}
        className={[
          "fl-scenario-region-slot",
          stackDepthCount > 0 ? "has-subflow-stack" : "",
          !isMatched ? "is-dimmed-overlay" : "",
          hiddenAddedFlow ? "is-hidden-on-base" : ""
        ]
          .filter(Boolean)
          .join(" ")}
        style={{
          position: "absolute",
          left: `${x}px`,
          top: `${y}px`,
          width: `${width}px`
        }}
        onMouseEnter={() => onHoverChange(scenario.id, scenario)}
        onMouseLeave={() => onHoverChange(null, scenario)}
      >
        {stackDepthCount > 0 && (
          <div className="fl-stack-sheets-backdrop" aria-hidden="true">
            {Array.from({ length: stackDepthCount }, (_, idx) => (
              <span
                key={idx}
                className={`fl-stack-sheet is-depth-${idx + 1}`}
              />
            ))}
          </div>
        )}

        <div
          className={[
            "fl-scenario-card",
            `is-tier-${tier}`,
            chgItem ? `has-change-sheet diff-${chgItem.state}` : "",
            planItems.length > 0 ? "has-planned-sheet" : "",
            impCount > 0 ? "has-improvement-sheet" : "",
            isSelectedFlow ? "is-selected" : ""
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={(e) => {
            e.stopPropagation();
            if (e.detail >= 2) return;
            onSelectFlowCard(scenario.id);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onDiveIntoFlow(scenario.id);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onDiveIntoFlow(scenario.id);
            }
          }}
        >
          <div className="fl-scenario-top-row">
            <div className="fl-scenario-trigger-cluster">
              <span className={`fl-trigger-pill is-${scenario.triggerKind}`}>
                <TriggerIcon kind={scenario.triggerKind} />
                <span>{TRIGGER_KIND_LABELS[scenario.triggerKind]}</span>
              </span>
              {scenario.inferred && (
                <span className="fl-inferred-pill">INFERRED</span>
              )}
              {subFlowCount > 0 && (
                <span
                  className="fl-subflow-depth-pill"
                  data-testid="subflow-stack-badge"
                  data-subflow-count={subFlowCount}
                >
                  <Layers size={10} />
                  <span>{subFlowCount}</span>
                </span>
              )}
            </div>

            <div className="fl-scenario-badges">
              {usePlainTextStory ? (
                scenario.diffStatus !== "unchanged" && (
                  <span
                    className={`fl-diff-badge is-${
                      chgItem?.state ?? scenario.diffStatus
                    }`}
                    style={{
                      opacity: chgOpacity,
                      display: chgItem ? undefined : "none"
                    }}
                  >
                    {chgItem?.badge ?? scenario.diffStatus}
                  </span>
                )
              ) : (
                chgItem && (
                  <span
                    className={`fl-diff-badge is-${chgItem.state}`}
                    style={{ opacity: chgOpacity }}
                  >
                    {chgItem.badge}
                  </span>
                )
              )}
              {impCount > 0 && (
                <button
                  type="button"
                  className="fl-violet-pill"
                  data-testid="map-improvement-marker"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (firstImpLinkedId) {
                      onSelectImprovement(firstImpLinkedId);
                    }
                  }}
                >
                  <Sparkles size={11} />
                  <span>{impCount}</span>
                </button>
              )}
              <button
                type="button"
                className="fl-dive-mini-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onDiveIntoFlow(scenario.id);
                }}
                title="Dive into flow steps"
              >
                <span>Dive</span>
                <ArrowRight size={11} />
              </button>
            </div>
          </div>

          <h3
            className={`fl-scenario-title ${
              chgItem?.state === "removed" ? "is-struck" : ""
            }`}
            dir="auto"
          >
            {cleanTitle}
          </h3>

          <p className="fl-scenario-story is-l0-purpose" dir="auto">
            {usePlainTextStory ? (
              scenario.story
            ) : (
              <ConceptText text={scenario.story} />
            )}
          </p>

          {usePlainTextStory ? (
            scenario.diffStatus !== "unchanged" && (
              <div
                className={`fl-layer-sheet-callout is-glass-float is-change is-${
                  chgItem?.state ?? scenario.diffStatus
                }`}
                data-testid="change-layer-callout"
                style={{
                  opacity: chgOpacity,
                  display: chgItem ? undefined : "none"
                }}
              >
                <div className="fl-diff-what-line">
                  <span className="fl-scenario-diff-label">What changed:</span>{" "}
                  {chgItem?.headline ?? scenario.diffSummary ?? ""}
                </div>
              </div>
            )
          ) : (
            <>
              {chgItem && (
                <div
                  className="fl-scoped-glass-sheet is-change is-l0-card"
                  data-testid="scoped-layer-sheet"
                  data-layer-kind="change"
                  data-layer-depth="0"
                  data-layer-scope={scenario.id}
                  style={{ opacity: chgOpacity }}
                  aria-hidden="true"
                />
              )}

              {chgItem && (
                <div
                  className={`fl-layer-sheet-callout is-glass-float is-change is-${chgItem.state}`}
                  data-testid="change-layer-callout"
                  style={{ opacity: chgOpacity }}
                >
                  <div className="fl-diff-what-line">
                    <span className="fl-scenario-diff-label">
                      What changed:
                    </span>{" "}
                    <ConceptText text={chgItem.headline} />
                  </div>
                  {chgItem.rationale && (
                    <div className="fl-diff-why-line">
                      <span className="fl-scenario-why-label">Why:</span>{" "}
                      <ConceptText text={chgItem.rationale} />
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {planItems.map((pa) => (
            <div
              key={pa.id}
              className={`fl-layer-sheet-callout is-planned is-${pa.state}`}
              data-testid="planned-layer-sheet"
            >
              <div className="fl-planned-sheet-top">
                <span className="fl-planned-sheet-tag">{pa.badge}</span>
                {pa.prUrl && (
                  <a
                    href={pa.prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="fl-planned-pr-link"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span>PR #{pa.prNumber ?? "Open"}</span>
                    <ExternalLink size={10} />
                  </a>
                )}
              </div>
              <span className="fl-planned-sheet-text">{pa.headline}</span>
            </div>
          ))}

          {extTags && (
            <div className="fl-scenario-ext-row">
              {extTags.slice(0, 4).map((t) => (
                <ExternalServiceBadge
                  key={t.id}
                  kind={(t.kind ?? "http-api") as ExternalServiceKind}
                  label={t.label}
                />
              ))}
            </div>
          )}

          {customItems.map((ca) => (
            <div
              key={ca.item.id}
              className={`fl-layer-sheet-callout is-custom is-tint-${ca.tint}`}
            >
              {ca.item.badge && (
                <span className="fl-planned-sheet-tag">{ca.item.badge}</span>
              )}
              <span className="fl-planned-sheet-text">{ca.item.headline}</span>
            </div>
          ))}
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.scenario === next.scenario &&
    prev.tier === next.tier &&
    prev.x === next.x &&
    prev.y === next.y &&
    prev.width === next.width &&
    prev.stackDepthCount === next.stackDepthCount &&
    prev.subFlowCount === next.subFlowCount &&
    prev.isMatched === next.isMatched &&
    prev.hiddenAddedFlow === next.hiddenAddedFlow &&
    prev.isSelectedFlow === next.isSelectedFlow &&
    prev.chgItem === next.chgItem &&
    prev.chgOpacity === next.chgOpacity &&
    prev.planItems.length === next.planItems.length &&
    prev.impCount === next.impCount &&
    prev.extTags === next.extTags &&
    prev.customItems.length === next.customItems.length
);

export interface WorldMapCanvasProps {
  snapshot: FlowLensSnapshot;
  scenarios: FlowScenario[];
  coverage: FlowCoverageSummary;
  layers: MapLayer[];
  layerState: LayerVisibilityState;
  expandedFlowIds: ReadonlySet<string>;
  expandedDesignStepIds: ReadonlySet<string>;
  activeFlowId: string | null;
  activeStepId: string | null;
  selected: SelectedElement | null;
  searchQuery: string;
  activeTriggerFilter: TriggerKind | "all";
  navigationSeq: number;
  currentDepth: StrataDepthLevel;
  onDepthChange: (depth: StrataDepthLevel) => void;
  onDiveIntoFlow: (flowId: string, options?: { preserveCamera?: boolean }) => void;
  onCollapseFlow: (flowId: string, options?: { preserveCamera?: boolean }) => void;
  onAutoFoldDepth: (targetDepth: 0 | 1) => void;
  onToggleStepDesign: (
    flowId: string,
    stepId: string,
    options?: { preserveCamera?: boolean; forceOpen?: boolean }
  ) => void;
  onSelectElement: (el: SelectedElement | null) => void;
  onOpenStepCode: (flowId: string, stepId: string, line?: number | null) => void;
  onOpenNodeCode: (nodeId: string) => void;
  onPrefetchFlowDetail?: (flowId: string) => void;
}

/** Below this zoom map cards stop being readable, so a reveal never zooms out further. */
const MIN_REVEAL_ZOOM = 0.3;

function unionRects(rects: RectBox[]): RectBox {
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** World boxes of a selected flow or step (or rule, via its step) and of the items next to it. */
function resolveSelectionFocus(
  selected: SelectedElement,
  layout: {
    regions: PositionedFlowRegion[];
    edges: Array<{ kind: string; sourceId: string; targetId: string }>;
  }
): { selected: RectBox; neighbours: RectBox[] } | null {
  if (selected.kind === "scenario") {
    const region = layout.regions.find((r) => r.scenario.id === selected.id);
    if (!region) return null;
    const neighbourIds = new Set(
      layout.edges
        .filter((e) => e.kind === "journey" && (e.sourceId === selected.id || e.targetId === selected.id))
        .map((e) => (e.sourceId === selected.id ? e.targetId : e.sourceId))
    );
    return {
      selected: region.bounds,
      neighbours: layout.regions
        .filter((r) => neighbourIds.has(r.scenario.id))
        .map((r) => r.bounds)
    };
  }
  if (selected.kind === "step" || selected.kind === "rule") {
    const region = layout.regions.find((r) => r.scenario.id === selected.scenarioId);
    const steps = region?.steps ?? [];
    const index = steps.findIndex((s) => s.step.id === selected.stepId);
    if (index < 0) return null;
    return {
      selected: steps[index]!.bounds,
      neighbours: [steps[index - 1], steps[index + 1]]
        .filter((s): s is PositionedStepItem => Boolean(s))
        .map((s) => s.bounds)
    };
  }
  return null;
}

export function WorldMapCanvas({
  snapshot,
  scenarios,
  coverage,
  layers,
  layerState,
  expandedFlowIds,
  expandedDesignStepIds,
  activeFlowId,
  activeStepId,
  selected,
  searchQuery,
  activeTriggerFilter,
  navigationSeq,
  currentDepth,
  onDepthChange,
  onDiveIntoFlow,
  onCollapseFlow,
  onAutoFoldDepth,
  onToggleStepDesign,
  onSelectElement,
  onOpenStepCode,
  onOpenNodeCode,
  onPrefetchFlowDetail
}: WorldMapCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const {
    insets: chromeInsets,
    viewportWidth: safeVw,
    viewportHeight: safeVh,
    zoomSlot,
    rightPanelInset
  } = useChromeSafeZone();
  const chromeInsetsRef = useRef(chromeInsets);
  chromeInsetsRef.current = chromeInsets;
  const rightPanelInsetRef = useRef(rightPanelInset);
  rightPanelInsetRef.current = rightPanelInset;
  /** A fit happened while the contextual card reserved the right band. */
  const fitWhilePanelRef = useRef(false);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const outerBackdropRef = useRef<HTMLCanvasElement | null>(null);
  const hintPillRef = useRef<HTMLDivElement | null>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);
  const cameraRef = useRef<SpringCameraController | null>(null);

  const [hoveredFlowId, setHoveredFlowId] = useState<string | null>(null);
  const [settledViewport, setSettledViewport] = useState<{
    cam: CameraState;
    width: number;
    height: number;
  }>({
    cam: { x: 80, y: 80, zoom: 0.85 },
    width: typeof window !== "undefined" ? window.innerWidth : 1440,
    height: typeof window !== "undefined" ? window.innerHeight : 900
  });

  const expandedList = useMemo(
    () => Array.from(expandedFlowIds).sort(),
    [expandedFlowIds]
  );
  const expandedDesignList = useMemo(
    () => Array.from(expandedDesignStepIds).sort(),
    [expandedDesignStepIds]
  );

  const [measuredStepHeights, setMeasuredStepHeights] = useState<
    Record<string, number>
  >({});
  const [measuredBannerHeights, setMeasuredBannerHeights] = useState<
    Record<string, number>
  >({});
  const [measuredDeckHeights, setMeasuredDeckHeights] = useState<
    Record<string, number>
  >({});

  const isNarrow =
    typeof window !== "undefined" && window.innerWidth < 960;

  const scenarioMapSig = `${snapshot.target.rawInput}:${scenarios.length}:${
    scenarios[0]?.id ?? ""
  }`;
  const scenarioById = useMemo(
    () => new Map(scenarios.map((s) => [s.id, s])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scenarioMapSig]
  );

  const nodeByIdSig = `${snapshot.target.rawInput}:${snapshot.nodes.length}`;
  const nodeById = useMemo(
    () => new Map(snapshot.nodes.map((n) => [n.id, n])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodeByIdSig]
  );

  const journeysLayerOnImmediate = useMemo(
    () =>
      layers.some(
        (l) =>
          l.kind === "journeys" &&
          (layerState.visibleById[l.kind] ??
            layerState.visibleById[l.id] ??
            l.defaultVisible)
      ),
    [layers, layerState.visibleById]
  );

  // Only dispatch L0 relayouts to Worker on >36 flows; single-flow Dive splices synchronously in 0.04ms!
  const l0LayoutDelta = useMemo(
    () => ({
      expandedFlowIds: [] as string[],
      expandedDesignStepIds: [] as string[],
      measuredStepHeights: {} as Record<string, number>,
      skipJourneyRouting: scenarios.length > 48 && !journeysLayerOnImmediate,
      isNarrowViewport: isNarrow
    }),
    [scenarios.length, journeysLayerOnImmediate, isNarrow]
  );

  const layoutInput = useMemo<WorldLayoutInput>(
    () => ({
      scenarios,
      nodes: snapshot.nodes,
      edges: snapshot.edges,
      coverageItemCount: coverage.unreachedModules.length,
      expandedFlowIds: expandedList,
      expandedDesignStepIds: expandedDesignList,
      measuredStepHeights,
      skipJourneyRouting:
        scenarios.length > 48 &&
        !journeysLayerOnImmediate &&
        expandedList.length === 0,
      isNarrowViewport: isNarrow
    }),
    [
      scenarios,
      snapshot.nodes,
      snapshot.edges,
      coverage.unreachedModules.length,
      expandedList,
      expandedDesignList,
      measuredStepHeights,
      journeysLayerOnImmediate,
      isNarrow
    ]
  );

  const l0BoxSizesRef = useRef<Map<string, { w: number; h: number }>>(
    new Map()
  );
  const [l0MeasureVersion, setL0MeasureVersion] = useState(0);

  // Passive ResizeObserver for L0 cards + SystemBanner (0ms forced reflow during commit!)
  useEffect(() => {
    if (expandedFlowIds.size > 0 || scenarios.length > 36) return;
    const plane = planeRef.current;
    if (!plane || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      if (entries.length === 0) return;
      let changed = false;
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const w = Math.ceil(
          entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width
        );
        const h = Math.ceil(
          entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height
        );
        if (w <= 0 || h <= 0) continue;
        const id =
          el.getAttribute("data-flow-region-id") ?? "__system_banner__";
        const prev = l0BoxSizesRef.current.get(id);
        if (
          !prev ||
          Math.abs(prev.w - w) > 2 ||
          Math.abs(prev.h - h) > 2
        ) {
          l0BoxSizesRef.current.set(id, { w, h });
          changed = true;
        }
      }
      if (changed) {
        setL0MeasureVersion((v) => v + 1);
      }
    });

    plane
      .querySelectorAll<HTMLElement>(
        ".fl-world-system-banner, [data-flow-region-id]"
      )
      .forEach((el) => ro.observe(el));

    return () => {
      ro.disconnect();
    };
  }, [expandedFlowIds.size, scenarios.length]);
  useEffect(() => {
    if (expandedFlowIds.size === 0) return;
    const plane = planeRef.current;
    if (!plane || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      if (entries.length === 0) return;
      const stepPatch: Record<string, number> = {};
      const bannerPatch: Record<string, number> = {};
      const deckPatch: Record<string, number> = {};
      let hasStep = false;
      let hasBanner = false;
      let hasDeck = false;

      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const rawH =
          entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        const h = Math.ceil(rawH);
        if (h <= 24) continue;

        const sid = el.getAttribute("data-step-card-id");
        if (sid) {
          stepPatch[sid] = h;
          hasStep = true;
          continue;
        }
        const bid = el.getAttribute("data-banner-flow-id");
        if (bid) {
          bannerPatch[bid] = h;
          hasBanner = true;
          continue;
        }
        const did = el.getAttribute("data-deck-flow-id");
        if (did) {
          deckPatch[did] = h;
          hasDeck = true;
        }
      }

      if (hasStep) {
        setMeasuredStepHeights((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [k, v] of Object.entries(stepPatch)) {
            if (Math.abs((prev[k] ?? 0) - v) > 2) {
              next[k] = v;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
      if (hasBanner) {
        setMeasuredBannerHeights((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [k, v] of Object.entries(bannerPatch)) {
            if (Math.abs((prev[k] ?? 0) - v) > 2) {
              next[k] = v;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
      if (hasDeck) {
        setMeasuredDeckHeights((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [k, v] of Object.entries(deckPatch)) {
            if (Math.abs((prev[k] ?? 0) - v) > 2) {
              next[k] = v;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    });
    plane
      .querySelectorAll<HTMLElement>(
        "[data-step-card-id], [data-banner-flow-id], [data-deck-flow-id]"
      )
      .forEach((el) => ro.observe(el));
    return () => {
      ro.disconnect();
    };
  }, [expandedFlowIds, expandedDesignStepIds]);

  // Compute layout synchronously for <= 36 flows (< 0.8ms); use Resident Web Worker (delta-only postMessage!) for > 36 flows!
  const [workerGeometry, setWorkerGeometry] =
    useState<CompactWorkerLayoutResponse | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const workerInitSigRef = useRef<string>("");
  const reqSeqRef = useRef(0);
  const viewportDimsRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
  }>({
    left: 0,
    top: 0,
    width: typeof window !== "undefined" ? window.innerWidth : 1440,
    height: typeof window !== "undefined" ? window.innerHeight : 900
  });
  const hoverPrefetchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (cr && cr.width > 0 && cr.height > 0) {
        viewportDimsRef.current = {
          left: 0,
          top: 0,
          width: cr.width,
          height: cr.height
        };
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const syncLayout = useMemo(() => {
    if (scenarios.length > 36) {
      return null;
    }
    return computeWorldMapLayout(layoutInput);
  }, [scenarios.length, layoutInput]);

  const targetLayoutSig = `${snapshot.target.rawInput}:${scenarios.length}:${
    scenarios[0]?.id ?? ""
  }:${snapshot.stats.totalNodes}`;

  useEffect(() => {
    if (scenarios.length <= 36) {
      setWorkerGeometry(null);
      workerInitSigRef.current = "";
      return;
    }
    if (!workerRef.current && typeof Worker !== "undefined") {
      try {
        workerRef.current = new Worker(
          new URL("../layoutWorker.ts", import.meta.url),
          { type: "module" }
        );
        workerRef.current.onmessage = (
          evt: MessageEvent<CompactWorkerLayoutResponse>
        ) => {
          if (evt.data.seq === reqSeqRef.current) {
            startTransition(() => {
              setWorkerGeometry(evt.data);
            });
          }
        };
      } catch {
        // Fallback if Worker unavailable
      }
    }

    if (workerRef.current) {
      reqSeqRef.current += 1;
      const needsInit = workerInitSigRef.current !== targetLayoutSig;
      if (needsInit) {
        workerInitSigRef.current = targetLayoutSig;
        const lightBase = {
          scenarios: scenarios.map((sc) => ({
            ...sc,
            steps: sc.steps.map((st) => ({
              ...st,
              codeSnippet: undefined,
              diffHunk: undefined
            }))
          })),
          nodes: snapshot.nodes.map((n) => ({
            ...n,
            codeSnippet: undefined,
            diffHunk: undefined,
            methods: [],
            fields: []
          })),
          edges: snapshot.edges,
          coverageItemCount: coverage.unreachedModules.length
        };
        const initMsg: LayoutWorkerMessage = {
          kind: "init",
          seq: reqSeqRef.current,
          base: lightBase,
          delta: l0LayoutDelta
        };
        workerRef.current.postMessage(initMsg);
      } else {
        const deltaMsg: LayoutWorkerMessage = {
          kind: "relayout",
          seq: reqSeqRef.current,
          delta: l0LayoutDelta
        };
        workerRef.current.postMessage(deltaMsg);
      }
    }
  }, [targetLayoutSig, l0LayoutDelta]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const workerLayout = useMemo<WorldMapLayoutResult | null>(() => {
    if (!workerGeometry) return null;
    const regions: PositionedFlowRegion[] = [];
    for (const rg of workerGeometry.regions) {
      const sc = scenarioById.get(rg.scenarioId);
      if (!sc) continue;
      const stepById = new Map(sc.steps.map((s) => [s.id, s]));
      const steps: PositionedStepItem[] = [];
      for (const sg of rg.steps) {
        const st = stepById.get(sg.stepId);
        if (!st) continue;
        steps.push({
          step: st,
          scenarioId: sc.id,
          bounds: sg.bounds,
          designExpanded: sg.designExpanded,
          collaborators: sg.collaborators,
          continuesInto: sg.continuesInto
        });
      }
      regions.push({
        scenario: sc,
        tier: rg.tier,
        expanded: rg.expanded,
        bounds: rg.bounds,
        collisionBounds: rg.collisionBounds,
        stackDepthCount: rg.stackDepthCount,
        containedSubFlows: rg.containedSubFlows,
        steps
      });
    }
    return {
      regions,
      edges: workerGeometry.edges,
      coverageBounds: workerGeometry.coverageBounds,
      worldBounds: workerGeometry.worldBounds
    };
  }, [workerGeometry, scenarioById]);

  // Fast coarse grid placeholder while Worker computes 200+ flows on first frame (< 0.2ms),
  // plus instant 0.04ms synchronous 1-flow Dive splice & 0.00ms Exit restore on >36 flows!
  const layout = useMemo<WorldMapLayoutResult>(() => {
    if (syncLayout) return syncLayout;
    if (workerLayout) {
      if (expandedList.length === 0) {
        return workerLayout;
      }
      const expId = activeFlowId ?? expandedList[0]!;
      const expSc =
        scenarios.find((s) => s.id === expId) ?? scenarioById.get(expId);
      const baseReg = workerLayout.regions.find((r) => r.scenario.id === expId);
      if (expSc && baseReg) {
        const neededNodeIds = new Set<string>();
        for (const st of expSc.steps) {
          if (st.nodeId) neededNodeIds.add(st.nodeId);
          for (const cid of st.collaboratorNodeIds ?? []) {
            if (cid) neededNodeIds.add(cid);
          }
        }
        const localNodes = Array.from(neededNodeIds)
          .map((id) => nodeById.get(id))
          .filter((n): n is NonNullable<typeof n> => Boolean(n));
        const localEdges = snapshot.edges.filter(
          (e) => Boolean(e.viaInterface) && neededNodeIds.has(e.target)
        );
        const single = computeWorldMapLayout({
          scenarios: [expSc],
          nodes: localNodes,
          edges: localEdges,
          coverageItemCount: 0,
          expandedFlowIds: [expId],
          expandedDesignStepIds: expandedDesignList,
          measuredStepHeights,
          skipJourneyRouting: true,
          isNarrowViewport: isNarrow
        });
        const expReg = single.regions[0];
        if (expReg) {
          const dx = baseReg.bounds.x - expReg.bounds.x;
          const dy = baseReg.bounds.y - expReg.bounds.y;
          const shiftedBounds: RectBox = {
            x: expReg.bounds.x + dx,
            y: expReg.bounds.y + dy,
            width: expReg.bounds.width,
            height: expReg.bounds.height
          };
          const shiftedSteps = expReg.steps.map((st) => ({
            ...st,
            bounds: {
              x: st.bounds.x + dx,
              y: st.bounds.y + dy,
              width: st.bounds.width,
              height: st.bounds.height
            }
          }));
          const shiftedEdges = single.edges.map((ed) => ({
            ...ed,
            points: ed.points.map((p) => ({ x: p.x + dx, y: p.y + dy }))
          }));
          return {
            regions: workerLayout.regions.map((r) =>
              r.scenario.id === expId
                ? {
                    ...expReg,
                    bounds: shiftedBounds,
                    collisionBounds: shiftedBounds,
                    steps: shiftedSteps
                  }
                : r
            ),
            edges: shiftedEdges,
            coverageBounds: workerLayout.coverageBounds,
            worldBounds: workerLayout.worldBounds
          };
        }
      }
      return workerLayout;
    }
    const cols = Math.max(2, Math.ceil(Math.sqrt(scenarios.length)));
    const regions: PositionedFlowRegion[] = scenarios.map((sc, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const bounds: RectBox = {
        x: 80 + c * 420,
        y: 96 + r * 204,
        width: 352,
        height: 154
      };
      return {
        scenario: sc,
        tier: "standard",
        expanded: false,
        bounds,
        collisionBounds: bounds,
        stackDepthCount: Math.min(3, sc.subFlowIds?.length ?? 0),
        containedSubFlows: [],
        steps: []
      };
    });
    return {
      regions,
      edges: [],
      coverageBounds: { x: 80, y: 96 + Math.ceil(scenarios.length / cols) * 204 + 60, width: 520, height: 120 },
      worldBounds: {
        x: 40,
        y: 40,
        width: cols * 420 + 80,
        height: Math.ceil(scenarios.length / cols) * 204 + 120
      }
    };
  }, [
    syncLayout,
    workerLayout,
    scenarios,
    expandedList,
    activeFlowId,
    scenarioById,
    nodeById,
    snapshot.edges,
    expandedDesignList,
    measuredStepHeights,
    isNarrow
  ]);

  const scenariosCountRef = useRef(scenarios.length);
  scenariosCountRef.current = scenarios.length;
  const lastCulledCamRef = useRef<CameraState>({ x: 80, y: 80, zoom: 0.85 });

  // Live refs for zero-re-render scrubbable zoom gestures & hysteresis depth crossings
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const expandedFlowsRef = useRef(expandedFlowIds);
  expandedFlowsRef.current = expandedFlowIds;
  const expandedDesignRef = useRef(expandedDesignStepIds);
  expandedDesignRef.current = expandedDesignStepIds;
  const activeFlowIdRef = useRef(activeFlowId);
  activeFlowIdRef.current = activeFlowId;
  const zoomCallbacksRef = useRef({
    onDiveIntoFlow,
    onAutoFoldDepth,
    onToggleStepDesign
  });
  zoomCallbacksRef.current = {
    onDiveIntoFlow,
    onAutoFoldDepth,
    onToggleStepDesign
  };
  const zoomGestureTsRef = useRef(0);
  const zoomDirRef = useRef<1 | -1 | 0>(0);
  const zoomScreenPtRef = useRef<{ sx: number; sy: number }>({
    sx: 720,
    sy: 450
  });
  const lastFocalAttrIdRef = useRef<string | null>(null);
  const lastHysteresisFireTsRef = useRef(0);
  const levelFitZoomRef = useRef<number>(0.9);
  const enterResistRef = useRef<number>(0);
  const exitResistRef = useRef<number>(0);
  const gestureRearmedRef = useRef<boolean>(true);
  const lastWheelEventTsRef = useRef<number>(0);

  const updateHintPill = useCallback((text: string | null) => {
    const el = hintPillRef.current;
    if (!el) return;
    if (!text) {
      el.style.opacity = "0";
      el.dataset.active = "0";
      return;
    }
    if (el.textContent !== text) {
      el.textContent = text;
    }
    el.style.opacity = "1";
    el.dataset.active = "1";
  }, []);

  const lastZoomPctIntRef = useRef<number>(-1);
  const lastL2AlphaRef = useRef<number>(-1);
  const lastL3AlphaRef = useRef<number>(-1);
  const isInteractingRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (scenarios.length > 36) {
      document.documentElement.dataset.flLargeMap = "1";
    } else {
      delete document.documentElement.dataset.flLargeMap;
    }
    return () => {
      delete document.documentElement.dataset.flLargeMap;
      document.documentElement.classList.remove("fl-map-interacting");
    };
  }, [scenarios.length]);

  // Direct zero-React-render GPU frame applier (1 single transform write per frame — 0.01ms!)
  const applyGpuFrame = useCallback((state: CameraState) => {
    const plane = planeRef.current;
    if (plane) {
      plane.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) scale(${state.zoom.toFixed(4)})`;
    }
  }, []);

  const interactingClearTimerRef = useRef<number | null>(null);

  // Initialize critically damped spring camera once
  useEffect(() => {
    const cam = createSpringCameraController({
      initial: { x: 80, y: 80, zoom: 0.85 },
      onMotionStart: () => {
        if (scenariosCountRef.current > 36) return;
        if (interactingClearTimerRef.current !== null) {
          window.clearTimeout(interactingClearTimerRef.current);
          interactingClearTimerRef.current = null;
        }
        if (!isInteractingRef.current) {
          isInteractingRef.current = true;
          document.documentElement.classList.add("fl-map-interacting");
        }
      },
      onApplyFrame: applyGpuFrame,
      onSettle: (settled) => {
        const vp = viewportRef.current;
        if (scenariosCountRef.current <= 36) {
          if (interactingClearTimerRef.current !== null) {
            window.clearTimeout(interactingClearTimerRef.current);
          }
          interactingClearTimerRef.current = window.setTimeout(() => {
            interactingClearTimerRef.current = null;
            isInteractingRef.current = false;
            document.documentElement.classList.remove("fl-map-interacting");
          }, 220);
        }

        const baseZ = Math.max(0.25, levelFitZoomRef.current);
        const relZoom = settled.zoom / baseZ;
        if (vp) {
          vp.dataset.camZoom = settled.zoom.toFixed(4);
          if (expandedFlowsRef.current.size > 0) {
            const l2Alpha =
              Math.round(Math.max(0, Math.min(1, (relZoom - 1.15) / 0.2)) * 20) /
              20;
            const l3Alpha =
              Math.round(Math.max(0, Math.min(1, (relZoom - 1.45) / 0.2)) * 20) /
              20;
            if (l2Alpha !== lastL2AlphaRef.current) {
              lastL2AlphaRef.current = l2Alpha;
              vp.style.setProperty("--fl-l2-alpha", String(l2Alpha));
            }
            if (l3Alpha !== lastL3AlphaRef.current) {
              lastL3AlphaRef.current = l3Alpha;
              vp.style.setProperty("--fl-l3-alpha", String(l3Alpha));
            }
          }
        }
        if (zoomReadoutRef.current) {
          const pct = Math.round(relZoom * 100);
          if (pct !== lastZoomPctIntRef.current) {
            lastZoomPctIntRef.current = pct;
            zoomReadoutRef.current.textContent = `${pct}%`;
          }
        }

        if (scenariosCountRef.current <= 36) return;
        const { width: w, height: h } = viewportDimsRef.current;
        const prev = lastCulledCamRef.current;
        if (
          Math.abs(settled.x - prev.x) > 380 ||
          Math.abs(settled.y - prev.y) > 300 ||
          Math.abs(settled.zoom - prev.zoom) > 0.38
        ) {
          lastCulledCamRef.current = { ...settled };
          startTransition(() => {
            setSettledViewport({ cam: { ...settled }, width: w, height: h });
          });
        }
      }
    });
    cameraRef.current = cam;
    return () => {
      cam.dispose();
      cameraRef.current = null;
    };
  }, [applyGpuFrame]);

  // Unified safe-zone target fitter: pure arithmetic from layout + ResizeObserver sizes (ZERO DOM reads / forced reflows!)
  const fitCurrentTarget = useCallback(
    (immediate = false) => {
      const cam = cameraRef.current;
      if (!cam || layout.regions.length === 0) return;

      const cw = safeVw || viewportDimsRef.current.width || 1440;
      const ch = safeVh || viewportDimsRef.current.height || 900;
      const insets = chromeInsetsRef.current;
      fitWhilePanelRef.current = rightPanelInsetRef.current > 0;

      const computeL0WorldUnion = (): RectBox => {
        if (scenarios.length > 36 || layout.regions.length === 0) {
          return layout.worldBounds;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        if (snapshot.mainFlow?.narrative) {
          const bSize = l0BoxSizesRef.current.get("__system_banner__");
          const bw = bSize?.w ?? Math.min(960, layout.worldBounds.width - 120);
          const bh = bSize?.h ?? 48;
          minX = Math.min(minX, 80);
          minY = Math.min(minY, 26);
          maxX = Math.max(maxX, 80 + bw);
          maxY = Math.max(maxY, 26 + bh);
        }

        for (const reg of layout.regions) {
          const measured = l0BoxSizesRef.current.get(reg.scenario.id);
          const w = measured?.w ?? reg.bounds.width;
          const h = measured?.h ?? reg.bounds.height;
          const overhang = reg.stackDepthCount * 7;
          minX = Math.min(minX, reg.bounds.x);
          minY = Math.min(minY, reg.bounds.y);
          maxX = Math.max(maxX, reg.bounds.x + w + overhang);
          maxY = Math.max(maxY, reg.bounds.y + h + overhang);
        }

        if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) {
          return layout.worldBounds;
        }
        return {
          x: minX,
          y: minY,
          width: maxX - minX,
          height: maxY - minY
        };
      };

      cam.setContentBounds(layout.worldBounds, cw, ch);

      if (activeFlowId && expandedFlowIds.has(activeFlowId)) {
        const reg = layout.regions.find((r) => r.scenario.id === activeFlowId);
        if (reg) {
          const bannerH = measuredBannerHeights[activeFlowId] ?? 138;
          const minStepRelY = bannerH + 22;
          const headerShiftY = Math.max(0, minStepRelY - 128);
          const maxStepBottomRelY =
            reg.steps.length > 0
              ? Math.max(
                  ...reg.steps.map((s) => {
                    const sh =
                      measuredStepHeights[s.step.id] ?? s.bounds.height;
                    return s.bounds.y - reg.bounds.y + headerShiftY + sh;
                  })
                )
              : minStepRelY;
          const deckTopRelY = maxStepBottomRelY + 24;
          const deckH = measuredDeckHeights[activeFlowId] ?? 92;
          const effectiveShellHeight = Math.max(
            reg.bounds.height,
            reg.containedSubFlows.length > 0
              ? deckTopRelY + deckH + 22
              : maxStepBottomRelY + 24
          );

          const q = searchQuery.trim().toLowerCase();
          const st = activeStepId
            ? reg.steps.find((s) => s.step.id === activeStepId)
            : undefined;
          const flowMatchesSearch =
            Boolean(q) &&
            (reg.scenario.title.toLowerCase().includes(q) ||
              reg.scenario.story.toLowerCase().includes(q) ||
              reg.scenario.triggerLabel.toLowerCase().includes(q));
          const stepHitFromSearch =
            Boolean(q && st) &&
            !flowMatchesSearch &&
            (st!.step.title.toLowerCase().includes(q) ||
              st!.step.filePath.toLowerCase().includes(q));
          const focusStep =
            st &&
            (currentDepth >= 2 || st.designExpanded || stepHitFromSearch);

          if (focusStep && st) {
            const stepBox: RectBox = {
              x: st.bounds.x,
              y: st.bounds.y + headerShiftY,
              width: st.bounds.width,
              height: measuredStepHeights[st.step.id] ?? st.bounds.height
            };
            levelFitZoomRef.current = cam.fitWorldBounds(stepBox, cw, ch, {
              padding: 0.06,
              maxZoom: 0.98,
              minZoom: 0.16,
              insets,
              immediate
            });
            return;
          }

          const shellBox: RectBox = {
            x: reg.bounds.x,
            y: reg.bounds.y,
            width: reg.bounds.width,
            height: effectiveShellHeight
          };
          levelFitZoomRef.current = cam.fitWorldBounds(shellBox, cw, ch, {
            padding: 0.04,
            maxZoom: 0.96,
            minZoom: 0.16,
            insets,
            immediate
          });
          return;
        }
      }

      const l0Bounds = computeL0WorldUnion();
      const isHugeWorld = scenarios.length > 24;
      levelFitZoomRef.current = cam.fitWorldBounds(l0Bounds, cw, ch, {
        padding: 0.025,
        maxZoom: 1.0,
        minZoom: isHugeWorld ? 0.72 : 0.16,
        anchorTopLeft: isHugeWorld,
        insets,
        immediate
      });
    },
    [
      layout.regions,
      layout.worldBounds,
      snapshot.mainFlow?.narrative,
      safeVw,
      safeVh,
      scenarios.length,
      activeFlowId,
      activeStepId,
      expandedFlowIds,
      currentDepth,
      searchQuery,
      measuredStepHeights,
      measuredBannerHeights,
      measuredDeckHeights
    ]
  );

  // Initial fit & explicit navigation spring flights
  const didInitialFitRef = useRef(false);
  const lastNavSeqRef = useRef(navigationSeq);
  const hasRealLayout = Boolean(syncLayout || workerLayout);

  useEffect(() => {
    const cam = cameraRef.current;
    const el = viewportRef.current;
    if (!cam || !el || layout.regions.length === 0 || !hasRealLayout) return;

    const cw = safeVw || viewportDimsRef.current.width || 1440;
    const ch = safeVh || viewportDimsRef.current.height || 900;

    if (!didInitialFitRef.current) {
      didInitialFitRef.current = true;
      lastNavSeqRef.current = navigationSeq;
      fitCurrentTarget(true);
      lastCulledCamRef.current = cam.getState();
      setSettledViewport({ cam: cam.getState(), width: cw, height: ch });
      enterResistRef.current = 0;
      exitResistRef.current = 0;
      updateHintPill(null);
      return;
    }

    if (navigationSeq === lastNavSeqRef.current) {
      return;
    }
    lastNavSeqRef.current = navigationSeq;
    enterResistRef.current = 0;
    exitResistRef.current = 0;
    updateHintPill(null);
    fitCurrentTarget(false);
  }, [hasRealLayout, layout.regions.length, navigationSeq, safeVw, safeVh, fitCurrentTarget, updateHintPill]);

  // Re-fit L0 overview once passive ResizeObserver delivers exact rendered L0 card/banner sizes
  useEffect(() => {
    if (!didInitialFitRef.current || l0MeasureVersion === 0) return;
    if (expandedFlowIds.size > 0 || scenarios.length > 24) return;
    fitCurrentTarget(l0MeasureVersion === 1);
  }, [l0MeasureVersion, expandedFlowIds.size, scenarios.length, fitCurrentTarget]);
  const lastFittedExpandedKeyRef = useRef<string>("");
  useEffect(() => {
    if (expandedFlowIds.size === 0 || !activeFlowId) {
      lastFittedExpandedKeyRef.current = "";
      return;
    }
    const reg = layout.regions.find((r) => r.scenario.id === activeFlowId);
    if (!reg) return;
    const activeSt = activeStepId
      ? reg.steps.find((s) => s.step.id === activeStepId)
      : undefined;
    const sizeKey = `${activeFlowId}:${currentDepth}:${activeStepId ?? ""}:${
      expandedDesignStepIds.size
    }:${measuredBannerHeights[activeFlowId] ?? 0}:${
      measuredDeckHeights[activeFlowId] ?? 0
    }:${Math.round(reg.bounds.width)}x${Math.round(reg.bounds.height)}:${
      activeSt
        ? `${Math.round(activeSt.bounds.width)}x${Math.round(
            activeSt.bounds.height
          )}`
        : ""
    }`;
    if (lastFittedExpandedKeyRef.current === sizeKey) return;
    lastFittedExpandedKeyRef.current = sizeKey;
    fitCurrentTarget(false);
  }, [
    layout.regions,
    activeFlowId,
    activeStepId,
    currentDepth,
    expandedFlowIds,
    expandedDesignStepIds,
    measuredBannerHeights,
    measuredDeckHeights,
    fitCurrentTarget
  ]);

  // Re-fit current level cleanly when chrome safe-zone insets or viewport dimensions change.
  // The contextual card's right band is left out: opening it only reveals the selection
  // (below), and closing it re-fits only if a fit happened while it narrowed the map.
  const chromeRightWithoutPanel = chromeInsets.right - rightPanelInset;
  const prevInsetsKeyRef = useRef(
    `${safeVw}x${safeVh}:${chromeInsets.top}:${chromeRightWithoutPanel}:${chromeInsets.bottom}:${chromeInsets.left}`
  );
  const prevPanelInsetRef = useRef(rightPanelInset);
  useEffect(() => {
    const key = `${safeVw}x${safeVh}:${chromeInsets.top}:${chromeRightWithoutPanel}:${chromeInsets.bottom}:${chromeInsets.left}`;
    const panelClosed = prevPanelInsetRef.current > 0 && rightPanelInset === 0;
    prevPanelInsetRef.current = rightPanelInset;
    const baseChanged = prevInsetsKeyRef.current !== key;
    prevInsetsKeyRef.current = key;
    if (!didInitialFitRef.current) return;
    if (panelClosed && !baseChanged) {
      if (fitWhilePanelRef.current) fitCurrentTarget(false);
      fitWhilePanelRef.current = false;
      return;
    }
    if (!baseChanged) return;
    if (scenarios.length > 24 && expandedFlowIds.size === 0) return;
    fitCurrentTarget(false);
  }, [
    safeVw,
    safeVh,
    chromeInsets,
    chromeRightWithoutPanel,
    rightPanelInset,
    scenarios.length,
    expandedFlowIds.size,
    fitCurrentTarget
  ]);

  // Keep the selected item and its immediate neighbours clear of the contextual card: the
  // smallest pan that brings them inside the safe area, once per selection / card change.
  const selectedRevealKey = selected
    ? `${JSON.stringify(selected)}|${rightPanelInset}`
    : "";
  const lastRevealKeyRef = useRef("");
  useEffect(() => {
    if (!selectedRevealKey || selectedRevealKey === lastRevealKeyRef.current) {
      lastRevealKeyRef.current = selectedRevealKey;
      return;
    }
    lastRevealKeyRef.current = selectedRevealKey;
    const cam = cameraRef.current;
    if (!cam || !selected || !didInitialFitRef.current) return;
    const focus = resolveSelectionFocus(selected, layoutRef.current);
    if (!focus) return;
    const cw = safeVw || viewportDimsRef.current.width || 1440;
    const ch = safeVh || viewportDimsRef.current.height || 900;
    const insets = chromeInsetsRef.current;
    const union = unionRects([focus.selected, ...focus.neighbours]);
    const margin = 16;
    const fitZoom = Math.min(
      (cw - insets.left - insets.right - margin * 2) / Math.max(1, union.width),
      (ch - insets.top - insets.bottom - margin * 2) / Math.max(1, union.height)
    );
    const zoom = cam.getState().zoom;
    if (fitZoom >= zoom) {
      cam.revealWorldRect(union, cw, ch, insets, margin);
    } else if (fitZoom >= MIN_REVEAL_ZOOM) {
      // Zoom out only as far as needed for the item and its neighbours to fit beside the card.
      cam.fitWorldBounds(union, cw, ch, { padding: 0, maxZoom: fitZoom, minZoom: fitZoom, insets });
    } else {
      cam.revealWorldRect(focus.selected, cw, ch, insets, margin);
    }
  }, [selectedRevealKey, selected, safeVw, safeVh]);

  // Defer static low-res `<canvas>` outer-world draw by 32ms so dive mount stays <20ms!
  useEffect(() => {
    if (expandedFlowIds.size === 0) return;
    const timer = window.setTimeout(() => {
      const cvs = outerBackdropRef.current;
      if (!cvs) return;
      const ctx = cvs.getContext("2d");
      if (!ctx) return;

      const w = cvs.width;
      const h = cvs.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(5, 8, 17, 0.76)";
      ctx.fillRect(0, 0, w, h);

      const wb = layout.worldBounds;
      const scaleX = (w - 24) / Math.max(1, wb.width);
      const scaleY = (h - 24) / Math.max(1, wb.height);
      const sc = Math.min(scaleX, scaleY);

      for (let i = 0; i < Math.min(48, layout.regions.length); i += 1) {
        const reg = layout.regions[i]!;
        if (expandedFlowIds.has(reg.scenario.id)) continue;
        const rx = 12 + (reg.bounds.x - wb.x) * sc;
        const ry = 12 + (reg.bounds.y - wb.y) * sc;
        const rw = Math.max(8, reg.bounds.width * sc);
        const rh = Math.max(5, reg.bounds.height * sc);
        ctx.fillStyle =
          reg.scenario.diffStatus !== "unchanged"
            ? "rgba(245, 158, 11, 0.22)"
            : "rgba(99, 102, 241, 0.2)";
        ctx.fillRect(rx, ry, rw, rh);
      }
    }, 32);
    return () => window.clearTimeout(timer);
  }, [expandedFlowIds, expandedDesignStepIds.size, layout.regions, layout.worldBounds]);

  // Re-fit when target repo/PR switches
  const prevTargetRef = useRef(snapshot.target.rawInput);
  useEffect(() => {
    if (prevTargetRef.current === snapshot.target.rawInput) return;
    prevTargetRef.current = snapshot.target.rawInput;
    fitCurrentTarget(false);
  }, [snapshot.target.rawInput, fitCurrentTarget]);

  // Figma / Google-Maps Wheel & Trackpad Controller:
  // - Plain wheel / 2-finger trackpad scroll -> smooth 2D PAN (never gets stuck when zoomed in!)
  // - Ctrl/Cmd + wheel (and trackpad pinch!) -> smooth focal-point ZOOM around cursor!
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const scrollable = targetEl?.closest?.("[data-scrollable='true']") as
        | HTMLElement
        | null;
      if (
        scrollable &&
        !e.ctrlKey &&
        !e.metaKey &&
        scrollable.scrollHeight > scrollable.clientHeight
      ) {
        return;
      }

      e.preventDefault();
      const cam = cameraRef.current;
      if (!cam) return;

      if (e.ctrlKey || e.metaKey) {
        const sx = e.clientX;
        const sy = e.clientY;
        const delta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
        const now = performance.now();
        const newDir: 1 | -1 | 0 = delta < 0 ? 1 : delta > 0 ? -1 : 0;
        if (
          now - lastWheelEventTsRef.current > 380 ||
          (newDir !== 0 && newDir !== zoomDirRef.current)
        ) {
          gestureRearmedRef.current = true;
        }
        lastWheelEventTsRef.current = now;
        zoomGestureTsRef.current = now;
        zoomDirRef.current = newDir;
        zoomScreenPtRef.current = { sx, sy };

        if (!gestureRearmedRef.current) {
          return;
        }

        const curState = cam.getState();
        const baseZ = Math.max(0.25, levelFitZoomRef.current);
        const rawFactor = Math.exp(-delta * 0.0014);
        const proposedRel = (curState.zoom * rawFactor) / baseZ;
        const isExpandedEmpty = expandedFlowsRef.current.size === 0;
        const isDesignEmpty = expandedDesignRef.current.size === 0;

        // Locate child target directly under cursor (`hitChild`)
        const wx = (sx - curState.x) / Math.max(0.2, curState.zoom);
        const wy = (sy - curState.y) / Math.max(0.2, curState.zoom);
        const regs = layoutRef.current.regions;

        if (delta < 0 && proposedRel > 2.35 && (isExpandedEmpty || isDesignEmpty)) {
          if (isExpandedEmpty) {
            const hitReg = regs.find(
              (r) =>
                wx >= r.bounds.x - 24 &&
                wx <= r.bounds.x + r.bounds.width + 24 &&
                wy >= r.bounds.y - 24 &&
                wy <= r.bounds.y + r.bounds.height + 24
            );
            if (hitReg) {
              exitResistRef.current = 0;
              enterResistRef.current += Math.min(0.55, Math.abs(delta) * 0.0046);
              const dampedFactor = 1 + (rawFactor - 1) * 0.26;
              cam.zoomAtScreenPoint(dampedFactor, sx, sy);
              if (
                enterResistRef.current >= 1.0 &&
                now - lastHysteresisFireTsRef.current > 450
              ) {
                enterResistRef.current = 0;
                gestureRearmedRef.current = false;
                lastHysteresisFireTsRef.current = now;
                updateHintPill(null);
                zoomCallbacksRef.current.onDiveIntoFlow(hitReg.scenario.id);
              } else {
                updateHintPill(
                  `Keep zooming in to enter ${sanitizePlainTextLabel(
                    hitReg.scenario.title
                  )}`
                );
              }
              return;
            }
          } else {
            const expId =
              activeFlowIdRef.current ??
              Array.from(expandedFlowsRef.current)[0] ??
              null;
            const expReg = expId
              ? regs.find((r) => r.scenario.id === expId)
              : undefined;
            const hitStep = expReg?.steps.find(
              (st) =>
                wx >= st.bounds.x - 24 &&
                wx <= st.bounds.x + st.bounds.width + 24 &&
                wy >= st.bounds.y - 24 &&
                wy <= st.bounds.y + st.bounds.height + 24
            );
            if (expReg && hitStep) {
              exitResistRef.current = 0;
              enterResistRef.current += Math.min(0.55, Math.abs(delta) * 0.0046);
              const dampedFactor = 1 + (rawFactor - 1) * 0.26;
              cam.zoomAtScreenPoint(dampedFactor, sx, sy);
              if (
                enterResistRef.current >= 1.0 &&
                now - lastHysteresisFireTsRef.current > 450
              ) {
                enterResistRef.current = 0;
                gestureRearmedRef.current = false;
                lastHysteresisFireTsRef.current = now;
                updateHintPill(null);
                zoomCallbacksRef.current.onToggleStepDesign(
                  expReg.scenario.id,
                  hitStep.step.id,
                  { forceOpen: true }
                );
              } else {
                updateHintPill(
                  `Keep zooming in to inspect ${sanitizePlainTextLabel(
                    hitStep.step.title
                  )}`
                );
              }
              return;
            }
          }
        }

        // 2. Deliberate Zoom-OUT Exit Past Level Floor (`relZoom < 0.58`) with Rubber-Band Resistance!
        if (delta > 0 && !isExpandedEmpty && proposedRel < 0.58) {
          enterResistRef.current = 0;
          exitResistRef.current += Math.min(0.55, Math.abs(delta) * 0.0046);
          const dampedFactor = 1 - (1 - rawFactor) * 0.26;
          cam.zoomAtScreenPoint(dampedFactor, sx, sy);

          if (
            exitResistRef.current >= 1.0 &&
            now - lastHysteresisFireTsRef.current > 450
          ) {
            exitResistRef.current = 0;
            gestureRearmedRef.current = false;
            lastHysteresisFireTsRef.current = now;
            updateHintPill(null);
            zoomCallbacksRef.current.onAutoFoldDepth(isDesignEmpty ? 0 : 1);
          } else {
            updateHintPill(
              isDesignEmpty
                ? "Keep zooming out to return to The whole system"
                : "Keep zooming out to return to this journey"
            );
          }
          return;
        }

        // Comfortable intra-level zoom (`0.58x .. 1.55x`): smooth 1:1 zoom, zero accidental exits!
        enterResistRef.current = Math.max(0, enterResistRef.current - 0.35);
        exitResistRef.current = Math.max(0, exitResistRef.current - 0.35);
        if (enterResistRef.current < 0.1 && exitResistRef.current < 0.1) {
          updateHintPill(null);
        }
        cam.zoomAtScreenPoint(rawFactor, sx, sy);
        return;
      }

      const mult = e.deltaMode === 1 ? 22 : 1;
      const dx = (e.shiftKey ? e.deltaY : e.deltaX) * mult;
      const dy = (e.shiftKey ? 0 : e.deltaY) * mult;
      cam.panBy(-dx, -dy);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Click-and-drag background panning
  const dragStateRef = useRef<{
    active: boolean;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({ active: false, lastX: 0, lastY: 0, moved: false });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        "button, a, input, textarea, [data-flow-region-id], [data-step-card-id], [data-unreached-group]"
      )
    ) {
      return;
    }
    dragStateRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    if (Math.hypot(dx, dy) > 3) {
      st.moved = true;
    }
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    cameraRef.current?.panBy(dx, dy);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const wasClick = !st.moved;
    st.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (wasClick) {
      onSelectElement(null);
    }
  };

  const deferredLayerState = useDeferredValue(layerState);
  const activeMapLayerState =
    scenarios.length > 36 ? deferredLayerState : layerState;

  // Resolve active Thematic Layers generically (keyed by kind or id, per depth & scope)!
  const effectiveLayers = useMemo(
    () =>
      layers.filter((l) => {
        if (activeMapLayerState.peekingBase && l.kind === "change") {
          return false;
        }
        return (
          activeMapLayerState.visibleById[l.kind] ??
          activeMapLayerState.visibleById[l.id] ??
          l.defaultVisible
        );
      }),
    [layers, activeMapLayerState]
  );

  const changeLayer = useMemo(
    () =>
      effectiveLayers.find(
        (l) => l.kind === "change" && (l.depthLevel ?? 0) === 0
      ) ?? null,
    [effectiveLayers]
  );
  const changeOpacity = changeLayer
    ? activeMapLayerState.opacityById[changeLayer.kind] ??
      activeMapLayerState.opacityById[changeLayer.id] ??
      changeLayer.defaultOpacity
    : 0;

  const journeysLayerOn = useMemo(
    () => effectiveLayers.some((l) => l.kind === "journeys"),
    [effectiveLayers]
  );
  const coverageLayer = useMemo(
    () => effectiveLayers.find((l) => l.kind === "coverage") ?? null,
    [effectiveLayers]
  );

  // Viewport-cull offscreen Coverage region at y=3500px on >36 flows so `.fl-world-plane` layer stays tight!
  const isCoverageInViewport = useMemo(() => {
    if (layout.regions.length <= 36) return true;
    const { cam, width, height } = settledViewport;
    const z = Math.max(0.2, cam.zoom);
    const padX = (width / z) * 0.4;
    const padY = (height / z) * 0.4;
    const minWX = -cam.x / z - padX;
    const maxWX = (width - cam.x) / z + padX;
    const minWY = -cam.y / z - padY;
    const maxWY = (height - cam.y) / z + padY;
    const cb = layout.coverageBounds;
    return (
      cb.x + cb.width >= minWX &&
      cb.x <= maxWX &&
      cb.y + cb.height >= minWY &&
      cb.y <= maxWY
    );
  }, [layout.regions.length, layout.coverageBounds, settledViewport]);

  const visibleRegions = useMemo(() => {
    if (layout.regions.length <= 36) {
      return layout.regions;
    }
    const { cam, width, height } = settledViewport;
    const z = Math.max(0.2, cam.zoom);
    const marginRatio = 0.36;
    const marginW = (width / z) * marginRatio;
    const marginH = (height / z) * marginRatio;
    const minWX = -cam.x / z - marginW;
    const maxWX = (width - cam.x) / z + marginW;
    const minWY = -cam.y / z - marginH;
    const maxWY = (height - cam.y) / z + marginH;

    return layout.regions.filter((reg) => {
      if (expandedFlowIds.has(reg.scenario.id)) return true;
      const b = reg.collisionBounds;
      return (
        b.x + b.width >= minWX &&
        b.x <= maxWX &&
        b.y + b.height >= minWY &&
        b.y <= maxWY
      );
    });
  }, [layout.regions, settledViewport, expandedFlowIds]);

  // Collect active layer annotations ONLY for currently visible regions & expanded steps (0.01ms!)
  const annotationsByTarget = useMemo(() => {
    const out = new Map<
      string,
      Array<{
        layer: MapLayer;
        opacity: number;
        item: LayerNodeAnnotationItem;
      }>
    >();
    const targetIds: string[] = [];
    for (const reg of visibleRegions) {
      targetIds.push(reg.scenario.id);
      if (reg.expanded) {
        for (const st of reg.steps) {
          targetIds.push(st.step.id);
        }
      }
    }
    for (const layer of effectiveLayers) {
      const mapObj = layer.nodeAnnotations;
      if (!mapObj) continue;
      const op =
        activeMapLayerState.opacityById[layer.kind] ??
        activeMapLayerState.opacityById[layer.id] ??
        layer.defaultOpacity;
      for (const tid of targetIds) {
        const items = mapObj[tid];
        if (!items || items.length === 0) continue;
        let list = out.get(tid);
        if (!list) {
          list = [];
          out.set(tid, list);
        }
        for (const item of items) {
          list.push({ layer, opacity: op, item });
        }
      }
    }
    return out;
  }, [effectiveLayers, activeMapLayerState.opacityById, visibleRegions]);

  const queryLower = searchQuery.trim().toLowerCase();
  const matchesFilter = useCallback(
    (sc: FlowScenario): boolean => {
      if (
        activeTriggerFilter !== "all" &&
        sc.triggerKind !== activeTriggerFilter
      ) {
        return false;
      }
      if (queryLower) {
        const hay = `${sc.title} ${sc.story} ${sc.triggerLabel} ${
          sc.triggerKind
        } ${TRIGGER_KIND_LABELS[sc.triggerKind]} ${sc.steps
          .map((s) => `${s.title} ${s.filePath}`)
          .join(" ")}`.toLowerCase();
        if (!hay.includes(queryLower)) return false;
      }
      return true;
    },
    [activeTriggerFilter, queryLower]
  );

  // Determine which SVG edges are visible:
  // - Step edges inside expanded containers are always visible.
  // - Journey edges show when the `journeys` layer is ON OR when connected to the hovered / selected / expanded flow!
  const focusFlowId =
    hoveredFlowId ??
    (selected?.kind === "scenario" ? selected.id : null) ??
    (expandedFlowIds.size > 0 ? activeFlowId : null);

  const visibleEdges = useMemo(() => {
    // While dived into a flow, NEVER draw outer-level journey edges sharp across the shell/backdrop!
    if (expandedFlowIds.size > 0) {
      return layout.edges.filter(
        (e) =>
          e.kind === "step" &&
          (!activeFlowId || e.ownerFlowId === activeFlowId)
      );
    }
    if (layout.regions.length <= 36) {
      return layout.edges.filter((e) => {
        if (e.kind === "step") return true;
        if (journeysLayerOn) return true;
        if (
          focusFlowId &&
          (e.sourceId === focusFlowId || e.targetId === focusFlowId)
        ) {
          return true;
        }
        return false;
      });
    }
    const { cam, width, height } = settledViewport;
    const z = Math.max(0.2, cam.zoom);
    const padX = (width / z) * 0.4;
    const padY = (height / z) * 0.4;
    const minWX = -cam.x / z - padX;
    const maxWX = (width - cam.x) / z + padX;
    const minWY = -cam.y / z - padY;
    const maxWY = (height - cam.y) / z + padY;
    return layout.edges.filter((e) =>
      e.points.some(
        (p) => p.x >= minWX && p.x <= maxWX && p.y >= minWY && p.y <= maxWY
      )
    );
  }, [
    layout.edges,
    layout.regions.length,
    journeysLayerOn,
    focusFlowId,
    activeFlowId,
    expandedFlowIds.size,
    settledViewport
  ]);

  const zoomStepNudge = (factor: number) => {
    const cam = cameraRef.current;
    if (!cam) return;
    const { width, height } = viewportDimsRef.current;
    cam.zoomAtScreenPoint(factor, width / 2, height / 2);
  };

  const renderStepCard = (
    item: PositionedStepItem,
    stepIdx: number,
    flow: FlowScenario
  ) => {
    const { step, bounds, designExpanded, collaborators, continuesInto } = item;
    const stepAnns = annotationsByTarget.get(step.id) ?? [];
    const chgAnn = stepAnns.find((a) => a.layer.kind === "change");
    const planAnn = stepAnns.find((a) => a.layer.kind === "planned");
    const impAnns = stepAnns.filter((a) => a.layer.kind === "improvements");
    const extAnn = stepAnns.find((a) => a.layer.kind === "external-services");

    // If step was newly added in PR and Change layer is OFF / Peeking Base, ghost it out!
    const hiddenOnBaseOnly =
      step.diffStatus === "added" && !changeLayer;
    const isSelectedStep =
      selected?.kind === "step" && selected.stepId === step.id;

    // Build compact L3 inline syntax preview when Design is expanded & code exists
    let inlinePreview: Array<{
      kind: string;
      lineNo: string | number;
      sign: string;
      tokens: ReturnType<typeof tokenizeCodeLines>[number];
    }> | null = null;
    if (designExpanded) {
      if (step.diffHunk?.trim() && changeLayer) {
        const rows = parseTrueDiffLines(step.diffHunk, step.startLine)
          .filter((r) => r.kind === "add" || r.kind === "del" || r.kind === "context")
          .slice(0, 8);
        if (rows.length > 0) {
          const tok = tokenizeUnifiedDiffRows(rows, step.filePath);
          inlinePreview = rows.map((r, i) => ({
            kind: r.kind,
            lineNo: r.newLine ?? r.oldLine ?? "",
            sign: r.kind === "add" ? "+" : r.kind === "del" ? "-" : " ",
            tokens: tok[i] ?? []
          }));
        }
      } else if (step.codeSnippet?.trim()) {
        const lines = step.codeSnippet.split(/\r?\n/).slice(0, 8);
        const tok = tokenizeCodeLines(lines, step.filePath);
        const baseLn = Math.max(1, step.startLine || 1);
        inlinePreview = lines.map((_l, i) => ({
          kind: "context",
          lineNo: baseLn + i,
          sign: " ",
          tokens: tok[i] ?? []
        }));
      }
    }

    return (
      <div
        key={step.id}
        data-testid="map-node"
        data-step-card-id={step.id}
        className={[
          "fl-step-card",
          designExpanded ? "is-expanded is-lod-deep" : "is-compact",
          chgAnn ? `has-change-sheet diff-${chgAnn.item.state}` : "",
          planAnn ? `has-planned-sheet is-${planAnn.item.state}` : "",
          hiddenOnBaseOnly ? "is-hidden-on-base" : "",
          isSelectedStep ? "is-selected" : ""
        ]
          .filter(Boolean)
          .join(" ")}
        style={{
          position: "absolute",
          left: `${bounds.x}px`,
          top: `${bounds.y}px`,
          width: `${bounds.width}px`,
          animationDelay: `${Math.min(stepIdx * 24, 140)}ms`
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectElement({
            kind: "step",
            scenarioId: flow.id,
            stepId: step.id
          });
        }}
      >
        <div className="fl-step-header">
          <div className="fl-step-header-left">
            <span className="fl-step-num-badge">
              {String(step.order).padStart(2, "0")}
            </span>
            <span className="fl-step-role-pill">{step.role}</span>
          </div>

          <div className="fl-step-header-badges">
            {chgAnn && (
              <span
                className={`fl-diff-badge is-${chgAnn.item.state}`}
                style={{ opacity: chgAnn.opacity }}
              >
                {chgAnn.item.badge}
              </span>
            )}
            {planAnn && (
              <span className={`fl-planned-badge is-${planAnn.item.state}`}>
                {planAnn.item.badge}
              </span>
            )}
            {impAnns.length > 0 && (
              <button
                type="button"
                className="fl-violet-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  if (impAnns[0]!.item.linkedId) {
                    onSelectElement({
                      kind: "improvement",
                      id: impAnns[0]!.item.linkedId
                    });
                  }
                }}
              >
                <Sparkles size={11} />
                <span>{impAnns.length}</span>
              </button>
            )}
          </div>
        </div>

        <h4
          className={`fl-step-title ${
            chgAnn?.item.state === "removed" ? "is-struck" : ""
          }`}
          dir="auto"
        >
          {sanitizePlainTextLabel(step.title)}
        </h4>

        <p className="fl-step-story is-clamp-2" dir="auto">
          {scenarios.length > 36 ? (
            sanitizePlainTextLabel(step.story)
          ) : (
            <ConceptText text={step.story} />
          )}
        </p>

        {/* Change Layer Callout Sheet */}
        {chgAnn && (
          <div
            className={`fl-layer-sheet-callout is-change is-${chgAnn.item.state}`}
            style={{ opacity: chgAnn.opacity }}
          >
            <div className="fl-diff-what-line">
              <span className="fl-scenario-diff-label">What changed:</span>{" "}
              {scenarios.length > 36 ? (
                sanitizePlainTextLabel(chgAnn.item.headline)
              ) : (
                <ConceptText text={chgAnn.item.headline} />
              )}
            </div>
            {chgAnn.item.rationale && (
              <div className="fl-diff-why-line">
                <span className="fl-scenario-why-label">Why:</span>{" "}
                {scenarios.length > 36 ? (
                  sanitizePlainTextLabel(chgAnn.item.rationale)
                ) : (
                  <ConceptText text={chgAnn.item.rationale} />
                )}
              </div>
            )}
          </div>
        )}

        {/* Planned Layer Proposal Sheet */}
        {planAnn && (
          <div className={`fl-layer-sheet-callout is-planned is-${planAnn.item.state}`}>
            <span className="fl-planned-sheet-tag">{planAnn.item.badge}</span>
            <span className="fl-planned-sheet-text">{planAnn.item.headline}</span>
          </div>
        )}

        {/* External Services Layer */}
        {extAnn?.item.tags && (
          <div className="fl-step-ext-row">
            {extAnn.item.tags.map((t) => (
              <ExternalServiceBadge
                key={t.id}
                kind={(t.kind ?? "http-api") as ExternalServiceKind}
                label={t.label}
              />
            ))}
          </div>
        )}

        {/* Journey Continuation Links */}
        {continuesInto.length > 0 && (
          <div className="fl-step-continues-row">
            {continuesInto.map((link) => (
              <button
                key={link.flowId}
                type="button"
                className="fl-continues-chip"
                onClick={(e) => {
                  e.stopPropagation();
                  onDiveIntoFlow(link.flowId);
                }}
              >
                <span>Continues in → {link.title}</span>
              </button>
            ))}
          </div>
        )}

        <div className="fl-step-compact-footer">
          <button
            type="button"
            className={`fl-step-btn is-rules ${designExpanded ? "is-open" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleStepDesign(flow.id, step.id);
            }}
          >
            <ShieldCheck size={12} />
            <span>{designExpanded ? "Hide Design" : "Rules & Design"}</span>
          </button>

          <button
            type="button"
            className="fl-step-btn is-code"
            onClick={(e) => {
              e.stopPropagation();
              onOpenStepCode(flow.id, step.id);
            }}
          >
            <Code2 size={12} />
            <span>Code</span>
          </button>
        </div>

        {/* L2 Design Details + L3 Inline Syntax Preview */}
        {designExpanded && (
          <div className="fl-step-expanded-sections" data-scrollable="true">
            {collaborators.length > 0 && (
              <div className="fl-step-exp-block">
                <div className="fl-step-exp-heading">
                  <Boxes size={11} />
                  <span>Collaborators ({collaborators.length})</span>
                </div>
                <div className="fl-step-collab-list">
                  {collaborators.slice(0, 5).map((collab) => (
                    <button
                      key={collab.nodeId}
                      type="button"
                      className="fl-step-collab-chip"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectElement({ kind: "node", id: collab.nodeId });
                      }}
                    >
                      <span className="fl-step-collab-title">{collab.title}</span>
                      {collab.diBadge && (
                        <span className="fl-step-di-badge">
                          <GitFork size={10} />
                          <span>{collab.diBadge}</span>
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step.decisions.length > 0 && (
              <div className="fl-step-exp-block">
                <div className="fl-step-exp-heading">
                  <ShieldCheck size={11} />
                  <span>Rules &amp; Guards ({step.decisions.length})</span>
                </div>
                <div className="fl-step-decisions-list">
                  {step.decisions.slice(0, 4).map((dec) => (
                    <button
                      key={dec.id}
                      type="button"
                      className="fl-step-decision-item"
                      data-rule-id={dec.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectElement({
                          kind: "rule",
                          scenarioId: flow.id,
                          stepId: step.id,
                          ruleId: dec.id
                        });
                      }}
                    >
                      <span>{dec.plainLanguage}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {inlinePreview && inlinePreview.length > 0 && (
              <div className="fl-step-exp-block">
                <div className="fl-step-inline-code-preview">
                  <div className="fl-inline-code-rows">
                    {inlinePreview.map((row, idx) => (
                      <div
                        key={idx}
                        className={`fl-inline-code-line is-${row.kind}`}
                      >
                        <span className="fl-inline-code-ln">{row.lineNo}</span>
                        <span className="fl-inline-code-sign">{row.sign}</span>
                        <span className="fl-inline-code-text">
                          <SyntaxTokenSpanList tokens={row.tokens} />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const handleTileHover = useCallback(
    (flowId: string | null, _sc: FlowScenario) => {
      if (hoverPrefetchTimerRef.current !== null) {
        window.clearTimeout(hoverPrefetchTimerRef.current);
        hoverPrefetchTimerRef.current = null;
      }
      if (flowId && onPrefetchFlowDetail) {
        hoverPrefetchTimerRef.current = window.setTimeout(() => {
          hoverPrefetchTimerRef.current = null;
          onPrefetchFlowDetail(flowId);
        }, 240);
      }
      if (scenariosCountRef.current > 36) {
        return;
      }
      setHoveredFlowId(flowId);
    },
    [onPrefetchFlowDetail]
  );

  const handleTileSelect = useCallback(
    (flowId: string) => {
      onSelectElement({ kind: "scenario", id: flowId });
    },
    [onSelectElement]
  );

  const handleTileDive = useCallback(
    (flowId: string) => {
      if (scenariosCountRef.current > 36) {
        startTransition(() => {
          onDiveIntoFlow(flowId);
        });
      } else {
        onDiveIntoFlow(flowId);
      }
    },
    [onDiveIntoFlow]
  );

  const handleTileSelectImp = useCallback(
    (impId: string) => {
      onSelectElement({ kind: "improvement", id: impId });
    },
    [onSelectElement]
  );

  return (
    <div
      ref={viewportRef}
      className={[
        "fl-world-viewport",
        changeLayer ? "has-change-tracing-sheet" : "",
        expandedFlowIds.size > 0 ? "is-dived-focus" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="world-map"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <style>{`
        html.fl-map-interacting .fl-glass-surface,
        html.fl-map-interacting .fl-composer-bar,
        html.fl-map-interacting .fl-topbar,
        html.fl-map-interacting .fl-omnibar-dock,
        .fl-world-plane .fl-glass-surface,
        .fl-world-plane .fl-scenario-card,
        .fl-world-plane .fl-step-card,
        .fl-world-plane .fl-flow-region-expanded,
        .fl-world-plane .fl-unreached-region-card,
        html[data-fl-large-map="1"] *,
        html[data-fl-large-map="1"] *::before,
        html[data-fl-large-map="1"] *::after {
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        html.fl-map-interacting .fl-world-plane {
          pointer-events: none !important;
        }
        html[data-fl-large-map="1"] *,
        html[data-fl-large-map="1"] *::before,
        html[data-fl-large-map="1"] *::after {
          animation: none !important;
        }
        html[data-fl-large-map="1"] .fl-world-plane * {
          box-shadow: none !important;
        }
        html[data-fl-large-map="1"] .fl-scenario-card {
          transition: border-color 0.08s ease !important;
          transform: none !important;
        }
        .fl-world-viewport.is-dived-focus .fl-scenario-region-slot {
          display: none !important;
        }
        html[data-fl-large-map="1"] .fl-scenario-region-slot.is-dimmed-overlay {
          opacity: 1 !important;
        }
        html[data-fl-large-map="1"] .fl-scenario-region-slot.is-dimmed-overlay .fl-stack-sheet {
          display: none !important;
        }
        html[data-fl-large-map="1"] .fl-scenario-region-slot.is-dimmed-overlay .fl-scenario-card {
          border-color: rgba(148, 163, 184, 0.1) !important;
          color: rgba(148, 163, 184, 0.45) !important;
        }
      `}</style>
      {/* Parallax Dot-Grid Base Layer */}
      <div ref={gridRef} className="fl-world-dot-grid" aria-hidden="true" />

      {/* Pre-Blurred Static Outer-World Backdrop + Peripheral Neighbor Silhouettes on Dive (0ms per frame!) */}
      {expandedFlowIds.size > 0 && (
        <>
          <canvas
            ref={outerBackdropRef}
            width={112}
            height={72}
            className="fl-outer-world-backdrop"
            data-testid="outer-world-backdrop"
            aria-hidden="true"
          />
          <div className="fl-dive-vignette" aria-hidden="true" />
          <NeighbourPills
            scenarios={scenarios}
            expandedFlowIds={expandedFlowIds}
            viewportRef={viewportRef}
            onDiveIntoFlow={onDiveIntoFlow}
          />
        </>
      )}

      {/* Rubber-Band Threshold Hint Pill */}
      <div
        ref={hintPillRef}
        className="fl-zoom-resistance-pill fl-glass-surface"
        data-testid="zoom-resistance-hint"
        data-active="0"
        style={{ opacity: 0 }}
        aria-live="polite"
      />

      {/* Single GPU-Transformed World Coordinate Plane */}
      <div ref={planeRef} className="fl-world-plane">
        {/* Calm 1-Line System Title Card Anchored Above the Map (L0 only — hidden while dived!) */}
        {expandedFlowIds.size === 0 && snapshot.mainFlow?.narrative && (
          <SystemBanner
            narrative={snapshot.mainFlow.narrative}
            coveredCount={coverage.coveredCount}
            totalModules={coverage.totalNonTrivialModules}
          />
        )}

        {/* Obstacle-Avoiding Orthogonal SVG Edges Layer */}
        <svg
          className="fl-world-edges-svg"
          aria-hidden="true"
          style={
            scenarios.length > 36 &&
            expandedFlowIds.size === 0 &&
            !journeysLayerOn &&
            !focusFlowId
              ? { display: "none" }
              : undefined
          }
        >
          <defs>
            <marker
              id="flArrowSky"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#38bdf8" />
            </marker>
            <marker
              id="flArrowIndigo"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#818cf8" />
            </marker>
            <marker
              id="flArrowAmber"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#f59e0b" />
            </marker>
          </defs>

          {visibleEdges.map((edge) => {
            const isChangedEdge =
              Boolean(changeLayer) && edge.diffStatus !== "unchanged";
            const stroke = isChangedEdge
              ? "#f59e0b"
              : edge.kind === "journey"
                ? "#38bdf8"
                : "#818cf8";
            const marker = isChangedEdge
              ? "url(#flArrowAmber)"
              : edge.kind === "journey"
                ? "url(#flArrowSky)"
                : "url(#flArrowIndigo)";
            const edgeShiftY =
              edge.kind === "step" && edge.ownerFlowId
                ? Math.max(
                    0,
                    (measuredBannerHeights[edge.ownerFlowId] ?? 138) + 22 - 128
                  )
                : 0;

            return (
              <g
                key={edge.id}
                data-edge-id={edge.id}
                data-edge-kind={edge.kind}
                transform={
                  edgeShiftY > 0 ? `translate(0, ${edgeShiftY})` : undefined
                }
              >
                <path
                  d={edge.svgPath}
                  data-testid="map-edge"
                  data-edge-source={edge.sourceId}
                  data-edge-target={edge.targetId}
                  className={`fl-routed-edge-path is-${edge.kind}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={edge.kind === "journey" ? 2 : 1.9}
                  strokeDasharray={
                    edge.kind === "journey" && scenarios.length <= 36
                      ? "6 4"
                      : undefined
                  }
                  markerEnd={scenarios.length <= 36 ? marker : undefined}
                />
                {scenarios.length <= 36 && edge.label && edge.labelPos && (
                  <g
                    transform={`translate(${edge.labelPos.x}, ${edge.labelPos.y})`}
                  >
                    <rect
                      x={-34}
                      y={-10}
                      width={68}
                      height={19}
                      rx={6}
                      fill="rgba(15, 23, 42, 0.92)"
                      stroke="rgba(56, 189, 248, 0.4)"
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill="#bae6fd"
                      fontSize="10"
                      fontWeight="650"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* L0 Flow Container Regions + Dived L1/L2 Shells */}
        {visibleRegions.map((reg) => {
          const {
            scenario,
            tier,
            expanded,
            bounds,
            stackDepthCount,
            containedSubFlows,
            steps
          } = reg;
          const cleanTitle = sanitizePlainTextLabel(scenario.title);
          const isMatched = matchesFilter(scenario);
          const isSiblingReceded = expandedFlowIds.size > 0 && !expanded;
          const isSelectedFlow =
            selected?.kind === "scenario" && selected.id === scenario.id;

          const anns = annotationsByTarget.get(scenario.id) ?? [];
          const chgAnn = anns.find((a) => a.layer.kind === "change");
          const planAnns = anns.filter((a) => a.layer.kind === "planned");
          const impAnns = anns.filter((a) => a.layer.kind === "improvements");
          const extAnn = anns.find((a) => a.layer.kind === "external-services");
          const customAnns = anns.filter(
            (a) =>
              ![
                "change",
                "planned",
                "improvements",
                "external-services"
              ].includes(a.layer.kind)
          );

          const hiddenAddedFlow =
            scenario.diffStatus === "added" && !changeLayer;

          if (expanded) {
            const isActiveExpanded =
              !activeFlowId || scenario.id === activeFlowId;
            if (!isActiveExpanded) {
              return null;
            }
            const scopedFlowChangeLayer = effectiveLayers.find(
              (l) =>
                l.kind === "change" &&
                l.depthLevel === 1 &&
                l.scopeId === scenario.id
            );
            const scopedFlowPlannedLayer = effectiveLayers.find(
              (l) =>
                l.kind === "planned" &&
                l.depthLevel === 1 &&
                l.scopeId === scenario.id
            );

            const bannerH = measuredBannerHeights[scenario.id] ?? 138;
            const minStepRelY = bannerH + 22;
            const headerShiftY = Math.max(0, minStepRelY - 128);
            const maxStepBottomRelY =
              steps.length > 0
                ? Math.max(
                    ...steps.map((s) => {
                      const sh =
                        measuredStepHeights[s.step.id] ?? s.bounds.height;
                      return s.bounds.y - bounds.y + headerShiftY + sh;
                    })
                  )
                : minStepRelY;
            const deckTopRelY = maxStepBottomRelY + 24;
            const deckH = measuredDeckHeights[scenario.id] ?? 92;
            const effectiveShellHeight = Math.max(
              bounds.height,
              containedSubFlows.length > 0
                ? deckTopRelY + deckH + 22
                : maxStepBottomRelY + 24
            );

            return (
              <div key={scenario.id}>
                <div
                  className={[
                    "fl-flow-region-expanded",
                    scopedFlowChangeLayer
                      ? `has-change-sheet diff-${chgAnn?.item.state ?? "modified"}`
                      : "",
                    scopedFlowPlannedLayer ? "has-planned-sheet" : "",
                    !isMatched ? "is-dimmed-overlay" : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-testid="map-node"
                  data-flow-region-id={scenario.id}
                  data-expanded-container-id={scenario.id}
                  style={{
                    position: "absolute",
                    left: `${bounds.x}px`,
                    top: `${bounds.y}px`,
                    width: `${bounds.width}px`,
                    height: `${effectiveShellHeight}px`
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectElement({ kind: "scenario", id: scenario.id });
                  }}
                >
                  {/* Scoped L1 Frosted Glass Overlay Sheet Sized Strictly to THIS Flow's Bounds! */}
                  {scopedFlowChangeLayer && (
                    <div
                      className="fl-scoped-glass-sheet is-change"
                      data-testid="scoped-layer-sheet"
                      data-layer-kind="change"
                      data-layer-depth="1"
                      data-layer-scope={scenario.id}
                      style={{ opacity: changeOpacity || 1 }}
                      aria-hidden="true"
                    />
                  )}
                  {scopedFlowPlannedLayer && (
                    <div
                      className="fl-scoped-glass-sheet is-planned"
                      data-testid="scoped-layer-sheet"
                      data-layer-kind="planned"
                      data-layer-depth="1"
                      data-layer-scope={scenario.id}
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className="fl-flow-region-banner"
                    data-testid="inside-container-banner"
                    data-banner-flow-id={scenario.id}
                  >
                    <div className="fl-flow-region-banner-copy">
                      <div className="fl-flow-region-banner-left">
                        <span className="fl-inside-eyebrow">You are inside</span>
                        <span
                          className={`fl-trigger-pill is-${scenario.triggerKind}`}
                        >
                          <TriggerIcon kind={scenario.triggerKind} />
                          <span>{TRIGGER_KIND_LABELS[scenario.triggerKind]}</span>
                        </span>
                        <h3 className="fl-flow-region-title" dir="auto">
                          {cleanTitle}
                        </h3>
                        {chgAnn && (
                          <span
                            className={`fl-diff-badge is-${chgAnn.item.state}`}
                            style={{ opacity: chgAnn.opacity }}
                          >
                            {chgAnn.item.badge}
                          </span>
                        )}
                      </div>
                      {scenario.story && (
                        <p className="fl-flow-region-purpose" dir="auto">
                          {scenarios.length > 36 ? (
                            sanitizePlainTextLabel(scenario.story)
                          ) : (
                            <ConceptText text={scenario.story} />
                          )}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      className="fl-region-collapse-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCollapseFlow(scenario.id);
                      }}
                    >
                      <Minimize2 size={12} />
                      <span>Collapse</span>
                    </button>
                  </div>

                  {containedSubFlows.length > 0 && (
                    <div
                      className="fl-expanded-subflows-strip is-bottom-deck"
                      data-testid="expanded-subflows-strip"
                      data-deck-flow-id={scenario.id}
                      style={{
                        top: `${deckTopRelY}px`,
                        bottom: "auto",
                        margin: 0
                      }}
                    >
                      <div className="fl-expanded-subflows-label">
                        <Layers size={12} />
                        <span>
                          Contained Sub-Flows ({containedSubFlows.length})
                        </span>
                      </div>
                      <div className="fl-expanded-subflows-row">
                        {containedSubFlows.map((sf) => (
                          <button
                            key={sf.flowId}
                            type="button"
                            className="fl-expanded-subflow-card"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDiveIntoFlow(sf.flowId);
                            }}
                          >
                            <span
                              className={`fl-trigger-pill is-${sf.triggerKind}`}
                            >
                              <TriggerIcon kind={sf.triggerKind} />
                            </span>
                            <span className="fl-expanded-subflow-title">
                              {sf.title}
                            </span>
                            <span className="fl-expanded-subflow-meta">
                              {sf.stepCount} steps →
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Inner Staggered Step Cards (shifted cleanly below measured header height!) */}
                {steps.map((stItem, idx) =>
                  renderStepCard(
                    headerShiftY > 0
                      ? {
                          ...stItem,
                          bounds: {
                            ...stItem.bounds,
                            y: stItem.bounds.y + headerShiftY
                          }
                        }
                      : stItem,
                    idx,
                    scenario
                  )
                )}
              </div>
            );
          }

          const planItems =
            planAnns.length > 0
              ? planAnns.map((p) => p.item)
              : EMPTY_PLAN_ITEMS;
          const customItems =
            customAnns.length > 0
              ? customAnns.map((ca) => ({
                  tint: ca.layer.style.tint,
                  item: ca.item
                }))
              : EMPTY_CUSTOM_ITEMS;

          return (
            <L0ScenarioTile
              key={scenario.id}
              scenario={scenario}
              tier={tier}
              x={bounds.x}
              y={bounds.y}
              width={bounds.width}
              stackDepthCount={stackDepthCount}
              subFlowCount={containedSubFlows.length}
              isMatched={isMatched}
              hiddenAddedFlow={hiddenAddedFlow}
              isSelectedFlow={isSelectedFlow}
              usePlainTextStory={scenarios.length > 48}
              chgItem={chgAnn?.item ?? null}
              chgOpacity={chgAnn?.opacity ?? 1}
              planItems={planItems}
              impCount={impAnns.length}
              firstImpLinkedId={impAnns[0]?.item.linkedId}
              extTags={extAnn?.item.tags}
              customItems={customItems}
              onHoverChange={handleTileHover}
              onSelectFlowCard={handleTileSelect}
              onDiveIntoFlow={handleTileDive}
              onSelectImprovement={handleTileSelectImp}
            />
          );
        })}

        {/* Coverage / "Possibly dead code" Thematic Region Overlay (L0 only — hidden while dived!) */}
        {expandedFlowIds.size === 0 &&
          coverageLayer &&
          isCoverageInViewport &&
          coverageLayer.regionOverlays.map((regOverlay) => (
            <div
              key={regOverlay.id}
              data-unreached-group="true"
              className="fl-unreached-region-card is-layer-sheet"
              style={{
                position: "absolute",
                left: `${layout.coverageBounds.x}px`,
                top: `${layout.coverageBounds.y}px`,
                width: `${layout.coverageBounds.width}px`
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="fl-unreached-header">
                <div>
                  <h4 className="fl-unreached-title">{regOverlay.title}</h4>
                  <p className="fl-unreached-sub">{regOverlay.subtitle}</p>
                </div>
              </div>

              {regOverlay.items.length > 0 && (
                <div className="fl-unreached-grid">
                  {regOverlay.items.slice(0, 24).map((mod) => (
                    <div key={mod.id} className="fl-unreached-item">
                      <button
                        type="button"
                        className="fl-unreached-item-main"
                        onClick={() =>
                          onSelectElement({ kind: "node", id: mod.id })
                        }
                      >
                        <span className="fl-unreached-item-name">
                          {mod.title}
                        </span>
                        <span className="fl-unreached-item-meta">
                          {mod.subtitle}
                          {mod.evidence ? ` · ${mod.evidence}` : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="fl-unreached-code-btn"
                        onClick={() => onOpenNodeCode(mod.id)}
                        aria-label={`Open code for ${mod.title}`}
                      >
                        <Code2 size={12} />
                      </button>
                    </div>
                  ))}
                  {regOverlay.items.length > 24 && (
                    <div className="fl-unreached-item">
                      <span className="fl-unreached-item-meta">
                        +{regOverlay.items.length - 24} more unreached modules
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        <LayerSheets layout={layout} layers={layers} layerState={layerState} depth={currentDepth} activeFlowId={activeFlowId} activeStepId={activeStepId} />
      </div>

      {/* Zoom & Fit Controls (Portaled into Composer Dock slot when present, else inline) */}
      {(() => {
        const zoomControls = (
          <div
            className="fl-map-zoom-controls fl-glass-surface"
            data-testid="chrome-zoom"
            role="group"
            aria-label="Map Zoom Controls"
          >
            <button
              type="button"
              className="fl-map-zoom-btn"
              onClick={() => zoomStepNudge(1 / 1.32)}
              aria-label="Zoom out detail"
              title="Zoom out"
            >
              <Minus size={13} />
            </button>
            <span ref={zoomReadoutRef} className="fl-zoom-pct-readout">
              85%
            </span>
            <button
              type="button"
              className="fl-map-zoom-btn"
              onClick={() => zoomStepNudge(1.32)}
              aria-label="Zoom in detail"
              title="Zoom in"
            >
              <Plus size={13} />
            </button>
            <button
              type="button"
              className="fl-map-zoom-btn"
              onClick={() => fitCurrentTarget(false)}
              aria-label="Fit entire map"
              title="Fit entire map"
            >
              <Maximize2 size={12} />
            </button>
          </div>
        );
        return zoomSlot ? createPortal(zoomControls, zoomSlot) : zoomControls;
      })()}
    </div>
  );
}
