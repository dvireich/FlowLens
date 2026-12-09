import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  HelpCircle,
  X
} from "lucide-react";
import { isCompactCoachStrip, useChromeSafeZone } from "../chromeSafeZone";
import { indexArchitecture } from "../architecture";
import { alsoAffectedCounts } from "../designDraft";
import { sanitizePlainTextLabel } from "../layout";
import { groupJourneys } from "../systemOutline";
import { Trans, useT, type TranslationKey } from "../i18n";
import type {
  ArchitectureLayerNode,
  ArchitectureModel,
  FlowScenario,
  MapLayer,
  RecentTarget,
  ScenarioStep
} from "../types";
import { TargetKindIcon } from "./TargetKindIcon";

export type StrataDepthLevel = 0 | 1 | 2 | 3;

export interface LayerVisibilityState {
  visibleById: Record<string, boolean>;
  opacityById: Record<string, number>;
  peekingBase: boolean;
}

export interface StrataArchitecture {
  model: ArchitectureModel;
  /** Layers you dived through, top level first; empty for the whole system. */
  focusPath: string[];
  /** Flies the map to a layer (or the whole system for null) and centers it. */
  onGoTo: (layerId: string | null) => void;
  /** Parts elsewhere on the map the draft also needs: each level on the way shows how many it holds. */
  alsoAffected?: readonly string[];
}

export interface StrataNavigatorProps {
  repoName: string;
  /** Other targets opened lately: an empty map offers them, so there is always a way out. */
  recentTargets: RecentTarget[];
  onOpenRecent: (target: RecentTarget) => void;
  /** When set, the outline is the real layer path instead of journeys and steps. */
  architecture?: StrataArchitecture;
  /** The AI is still reading the code: there is no map to outline yet, only the system's name. */
  waitingForMap?: boolean;
  /**
   * The map on screen is the rough one drawn without the AI's reading: the pill says so for as long
   * as it shows, and why when no AI tool is set up (
oAi).
   */
  roughMap?: { noAi: boolean };
  scenarios: FlowScenario[];
  currentDepth: StrataDepthLevel;
  activeFlow: FlowScenario | null;
  activeStep: ScenarioStep | null;
  codeOpen: boolean;
  systemHasChanges: boolean;
  activeDepthLayers: MapLayer[];
  layerState: LayerVisibilityState;
  onJumpToDepth: (depth: StrataDepthLevel) => void;
  onSelectFlow: (flowId: string) => void;
  onToggleStepDesign: (flowId: string, stepId: string) => void;
  onOpenStepCode: (flowId: string, stepId: string) => void;
  onToggleLayerKind: (kind: string) => void;
}

const SHORT_OVERLAY_LABEL_KEYS: Record<string, TranslationKey> = {
  change: "navigator.overlayShort.change",
  planned: "navigator.overlayShort.planned",
  improvements: "navigator.overlayShort.improvements",
  coverage: "navigator.overlayShort.coverage",
  journeys: "navigator.overlayShort.journeys",
  "external-services": "navigator.overlayShort.externalServices"
};

const FLOWS_SHOWN_PER_GROUP = 5;
const STEPS_SHOWN = 8;
const DATA_SHOWN = 4;

/**
 * Collapsed pill icon: four thin glass plates stepping down and to the side. The plate you
 * are on is lit with the accent; a sheet on it shows a live overlay.
 */
function MiniGlassStairs({
  activeDepth,
  hasActiveOverlay
}: {
  activeDepth: StrataDepthLevel;
  hasActiveOverlay: boolean;
}) {
  const plates = [0, 1, 2, 3].map((d) => ({ d, x: 3 + d * 5, y: 5 + d * 7 }));
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="fl-mini-iso-stairs-svg"
    >
      {plates.map(({ d, x, y }) => {
        const isHere = d === activeDepth;
        const reached = d <= activeDepth;
        return (
          <g key={d} transform={`translate(${x} ${y})`}>
            <rect
              x="0"
              y="2"
              width="22"
              height="6"
              rx="2"
              fill="#000"
              fillOpacity={reached ? 0.35 : 0.18}
            />
            <rect
              x="0"
              y="0"
              width="22"
              height="6"
              rx="2"
              fill={isHere ? "#a5b4fc" : "#e2e8f0"}
              fillOpacity={isHere ? 0.34 : reached ? 0.16 : 0.07}
              stroke={isHere ? "#c7d2fe" : "#ffffff"}
              strokeOpacity={isHere ? 0.85 : reached ? 0.32 : 0.16}
              strokeWidth="0.75"
            />
            {isHere && hasActiveOverlay && (
              <rect
                x="3"
                y="-2.6"
                width="16"
                height="3"
                rx="1.2"
                fill="#fcd34d"
                fillOpacity="0.55"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The key held with the wheel to zoom: ⌘ on Apple devices, Ctrl elsewhere. */
function zoomKeyName(): string {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac|iphone|ipad/i.test(nav.userAgentData?.platform ?? nav.userAgent) ? "⌘" : "Ctrl";
}

function CoachGuide({ onDismiss }: { onDismiss: () => void }) {
  const t = useT();
  return (
    <div
      className="fl-coach-glass-card"
      data-testid="coach-overlay"
      role="dialog"
      aria-label={t("navigator.coach.label")}
    >
      <div className="fl-coach-header">
        <strong className="fl-coach-title">{t("navigator.coach.title")}</strong>
        <button
          type="button"
          className="fl-coach-close-btn"
          onClick={onDismiss}
          aria-label={t("navigator.coach.dismiss")}
        >
          <X size={13} />
        </button>
      </div>
      <ol className="fl-coach-steps">
        <li>
          <span className="fl-coach-num">1</span>
          <span className="fl-coach-text">
            <Trans
              k="navigator.coach.step1"
              values={{ lead: <strong>{t("navigator.coach.step1Lead")}</strong> }}
            />
          </span>
        </li>
        <li>
          <span className="fl-coach-num">2</span>
          <span className="fl-coach-text">
            <Trans
              k="navigator.coach.step2"
              values={{ lead: <strong>{t("navigator.coach.step2Lead")}</strong>, key: <kbd className="fl-coach-key">{zoomKeyName()}</kbd> }}
            />
          </span>
        </li>
        <li>
          <span className="fl-coach-num">3</span>
          <span className="fl-coach-text">
            <Trans
              k="navigator.coach.step3"
              values={{
                lead: <strong>{t("navigator.coach.step3Lead")}</strong>,
                changes: <em>{t("navigator.overlayShort.change")}</em>
              }}
            />
          </span>
        </li>
      </ol>
      <button
        type="button"
        className="fl-coach-gotit-btn"
        data-testid="coach-dismiss-btn"
        onClick={onDismiss}
      >
        {t("navigator.coach.gotIt")}
      </button>
    </div>
  );
}

type StratumState = "here" | "above" | "ahead";

/** A one-line name; anything longer is cut with an ellipsis and the full name is the tooltip. */
function OneLine({ className, text }: { className: string; text: string }) {
  return (
    <span className={className} data-truncate="tooltip" title={text}>
      {text}
    </span>
  );
}

/** One glass level of the outline: a 3D slab whose header jumps the map to that level. */
function Stratum({
  depth,
  state,
  name,
  reachable,
  hasChanges,
  onJump,
  children
}: {
  depth: number;
  state: StratumState;
  name?: string;
  reachable: boolean;
  hasChanges: boolean;
  onJump: () => void;
  children?: ReactNode;
}) {
  const isHere = state === "here";
  const tone = Math.min(depth, 3);
  const t = useT();
  return (
    <li
      className={[
        "fl-iso-stair-group",
        `is-depth-${tone}`,
        isHere ? "is-here" : "",
        state === "ahead" ? "is-deeper" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      aria-current={isHere ? "location" : undefined}
    >
      <div
        className={[
          "fl-iso-glass-step",
          `is-stratum-${tone}`,
          isHere ? "is-here" : "",
          state === "ahead" ? "is-deeper" : "is-above"
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <button
          type="button"
          disabled={!reachable}
          data-testid={`strata-slab-${depth}`}
          className="fl-iso-step-main-btn"
          onClick={onJump}
        >
          <span className="fl-strata-slab-top">
            {name && <OneLine className="fl-strata-place" text={name} />}
            {!isHere && hasChanges && (
              <span
                className="fl-stair-change-dot"
                data-testid={`strata-change-dot-${depth}`}
                title={t("navigator.changed")}
              />
            )}
          </span>
        </button>

        {children}
      </div>
    </li>
  );
}

function OutlineRow({
  testId,
  layerId,
  title,
  badge,
  icon,
  onPath,
  quiet,
  changed,
  onClick
}: {
  testId: string;
  layerId?: string;
  title: string;
  badge?: string;
  icon?: ReactNode;
  onPath: boolean;
  quiet: boolean;
  changed?: boolean;
  onClick: () => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      data-testid={testId}
      data-layer-id={layerId}
      className={[
        "fl-outline-row",
        onPath ? "is-on-path" : "",
        quiet && !onPath ? "is-quiet" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      aria-current={onPath ? "true" : undefined}
      onClick={onClick}
    >
      {badge && <span className="fl-outline-row-badge">{badge}</span>}
      {icon}
      <OneLine className="fl-outline-row-title" text={title} />
      {changed && <span className="fl-stair-change-dot" aria-label={t("navigator.changed")} />}
    </button>
  );
}

function ShowAllToggle({
  total,
  shown,
  expanded,
  onToggle
}: {
  total: number;
  shown: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  if (total <= shown) return null;
  return (
    <ShowAllToggleButton total={total} expanded={expanded} onToggle={onToggle} />
  );
}

function ShowAllToggleButton({
  total,
  expanded,
  onToggle
}: {
  total: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const t = useT();
  return (
    <button type="button" className="fl-outline-more-btn" onClick={onToggle}>
      {expanded ? t("navigator.fewer") : t("navigator.showAll", { count: total })}
    </button>
  );
}

function visibleSlice<T extends { id: string }>(
  items: T[],
  limit: number,
  expanded: boolean,
  pinnedId?: string
): T[] {
  if (expanded || items.length <= limit) return items;
  const head = items.slice(0, limit);
  const pinned = pinnedId ? items.find((i) => i.id === pinnedId) : undefined;
  return pinned && !head.includes(pinned) ? [...head.slice(0, -1), pinned] : head;
}

function layerChanged(layer: ArchitectureLayerNode): boolean {
  return (layer.overlayCounts?.change ?? 0) > 0;
}

/** A level lists all its layers up to this many; a longer one shows the first few and "All N". */
const LAYER_ROWS_LISTED = 6;
const LAYER_ROWS_SHOWN = 5;

type SlabState = "above" | "here" | "ahead";

interface StairRow {
  /** null for the whole system. */
  id: string | null;
  name: string;
  changed: boolean;
  /** How many parts the draft also needs are this layer or in it. */
  also: number;
}

interface StairLevel {
  key: string;
  state: SlabState;
  rows: StairRow[];
  /** The row on your path at this level (the one you are in, on the current level). */
  pathId?: string | null;
}

function toStairRow(layer: ArchitectureLayerNode, also: ReadonlyMap<string, number>): StairRow {
  return { id: layer.id, name: layer.name, changed: layerChanged(layer), also: also.get(layer.id) ?? 0 };
}

/**
 * The levels of the stairs: the system, then one slab per level of your path listing the layers
 * at that level (siblings), and, when the layer you are in has sub-layers, a slab ahead of you
 * listing them.
 */
function stairLevels(
  systemName: string,
  model: ArchitectureModel,
  focusPath: string[],
  index: ReturnType<typeof indexArchitecture>,
  alsoAffected: readonly string[] = []
): StairLevel[] {
  const path = focusPath.filter((id) => index.byId.has(id));
  const also = alsoAffectedCounts(index, alsoAffected);
  const row = (layer: ArchitectureLayerNode) => toStairRow(layer, also);
  const alsoTotal = alsoAffected.filter((id) => index.byId.has(id)).length;
  const levels: StairLevel[] = [
    {
      key: "system",
      state: path.length === 0 ? "here" : "above",
      rows: [{ id: null, name: systemName, changed: model.layers.some(layerChanged), also: alsoTotal }],
      pathId: null
    }
  ];
  path.forEach((id, i) => {
    const parent = i === 0 ? null : index.byId.get(path[i - 1]!)!;
    levels.push({
      key: parent?.id ?? "root",
      state: i === path.length - 1 ? "here" : "above",
      rows: (parent ? parent.children : model.layers).map(row),
      pathId: id
    });
  });
  const hereId = path[path.length - 1];
  const below = hereId ? index.byId.get(hereId)!.children : model.layers;
  if (below.length > 0) {
    levels.push({ key: hereId ?? "root", state: "ahead", rows: below.map(row) });
  }
  return levels;
}

function StairRowButton({
  row,
  state,
  onPath,
  onGoTo
}: {
  row: StairRow;
  state: SlabState;
  onPath: boolean;
  onGoTo: (id: string | null) => void;
}) {
  const isHere = onPath && state === "here";
  const t = useT();
  return (
    <button
      type="button"
      data-testid={row.id === null ? "strata-slab-0" : "layer-path-row"}
      data-layer-id={row.id ?? undefined}
      className={[
        "fl-stair-row",
        onPath ? "is-on-path" : "",
        isHere ? "is-here" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      aria-current={isHere ? "location" : onPath ? "true" : undefined}
      onClick={() => onGoTo(row.id)}
    >
      <OneLine className="fl-stair-row-name" text={row.name} />
      {row.also > 0 && (
        <span
          className="fl-stair-also-dot"
          data-testid="stair-also-dot"
          role="img"
          aria-label={t("design.also.cardDot", { count: row.also })}
          title={t("design.also.cardDot", { count: row.also })}
        >
          {row.also}
        </span>
      )}
      {row.changed && (
        <span
          className="fl-stair-change-dot"
          data-testid={row.id === null ? "strata-change-dot-0" : undefined}
          title={t("navigator.changed")}
        />
      )}
    </button>
  );
}

/** One thin glass slab of the stairs: the layers at one level, as one-line rows. */
function LayerSlab({
  level,
  depth,
  expanded,
  showAll,
  onToggleExpanded,
  onToggleShowAll,
  onGoTo,
  toggles
}: {
  level: StairLevel;
  depth: number;
  expanded: boolean;
  showAll: boolean;
  onToggleExpanded: () => void;
  onToggleShowAll: () => void;
  onGoTo: (id: string | null) => void;
  toggles: ReactNode;
}) {
  const t = useT();
  const hasPath = level.pathId !== undefined;
  const canFold = hasPath && level.rows.length > 1;
  const limit = level.rows.length <= LAYER_ROWS_LISTED ? level.rows.length : LAYER_ROWS_SHOWN;
  const rows = expanded
    ? visibleSlice(
        level.rows.map((r) => ({ ...r, id: r.id ?? "" })),
        limit,
        showAll,
        level.pathId ?? undefined
      ).map((r) => level.rows.find((x) => (x.id ?? "") === r.id)!)
    : level.rows.filter((r) => r.id === level.pathId);
  return (
    <li
      className={`fl-stair is-${level.state}`}
      style={{ "--stair-depth": Math.min(depth, 4) } as CSSProperties}
      data-state={level.state}
      data-expanded={expanded ? "true" : "false"}
    >
      <div className="fl-stair-rows" data-testid="layer-path-rows" data-level-id={level.key}>
        {rows.map((row) => {
          const onPath = hasPath && row.id === level.pathId;
          return (
            <div key={row.id ?? "system"} className="fl-stair-line">
              <StairRowButton
                row={row}
                state={level.state}
                onPath={onPath}
                onGoTo={onGoTo}
              />
              {onPath && canFold && (
                <button
                  type="button"
                  className="fl-stair-fold-btn"
                  data-testid="layer-path-expand"
                  aria-expanded={expanded}
                  aria-label={
                    expanded
                      ? t("navigator.foldLevel")
                      : t("navigator.unfoldLevel", { count: level.rows.length })
                  }
                  title={
                    expanded
                      ? t("navigator.collapse")
                      : t("navigator.layersHere", { count: level.rows.length })
                  }
                  onClick={onToggleExpanded}
                >
                  <span className="fl-stair-fold-count">{level.rows.length}</span>
                  {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              )}
            </div>
          );
        })}
        {expanded && (
          <ShowAllToggle
            total={level.rows.length}
            shown={limit}
            expanded={showAll}
            onToggle={onToggleShowAll}
          />
        )}
      </div>
      {toggles}
    </li>
  );
}

/**
 * The real layer path as 3D glass stairs: the system on top, then a slab per level you dived
 * through, each offset down and to the side, joined to its parent by a fine line. Levels above
 * you fold to their path row (one click shows their siblings); the lowest slab is open, so the
 * layers you can go to next are always listed. Any row flies the map there.
 */
function LayerStaircase({
  systemName,
  architecture,
  toggles
}: {
  systemName: string;
  architecture: StrataArchitecture;
  toggles: ReactNode;
}) {
  const { model, focusPath, onGoTo } = architecture;
  const t = useT();
  const index = useMemo(() => indexArchitecture(model.layers), [model]);
  const levels = stairLevels(systemName, model, focusPath, index, architecture.alsoAffected);
  const pathKey = focusPath.join("/");
  const [folds, setFolds] = useState<{ path: string; open: Record<string, boolean> }>({
    path: pathKey,
    open: {}
  });
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  // Going somewhere folds the stairs back to the path, so they stay short.
  const open = folds.path === pathKey ? folds.open : {};
  const frontier = levels.length - 1;

  return (
    <ol
      className="fl-stairs"
      aria-label={t("navigator.architectureLayers")}
      data-testid="layer-path"
    >
      {levels.map((level, depth) => {
        const expanded = open[level.key] ?? depth === frontier;
        return (
          <LayerSlab
            key={`${level.state}:${level.key}`}
            level={level}
            depth={depth}
            expanded={expanded}
            showAll={Boolean(showAll[level.key])}
            onToggleExpanded={() =>
              setFolds({ path: pathKey, open: { ...open, [level.key]: !expanded } })
            }
            onToggleShowAll={() =>
              setShowAll((prev) => ({ ...prev, [level.key]: !prev[level.key] }))
            }
            onGoTo={onGoTo}
            toggles={level.state === "here" ? toggles : null}
          />
        );
      })}
    </ol>
  );
}

export function StrataNavigator({
  repoName,
  recentTargets,
  onOpenRecent,
  architecture,
  waitingForMap = false,
  roughMap,
  scenarios,
  currentDepth,
  activeFlow,
  activeStep,
  codeOpen,
  systemHasChanges,
  activeDepthLayers,
  layerState,
  onJumpToDepth,
  onSelectFlow,
  onToggleStepDesign,
  onOpenStepCode,
  onToggleLayerKind
}: StrataNavigatorProps) {
  const t = useT();
  const {
    viewportWidth,
    coachOpen,
    setCoachOpen,
    dismissCoach,
    setNavigatorExpanded
  } = useChromeSafeZone();
  // Opening the outline reserves a band of the map, so it is a deliberate click, never hover.
  const [isExpanded, setIsExpanded] = useState(false);
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const panelRef = useRef<HTMLDivElement | null>(null);
  const isEmpty =
    !waitingForMap && (architecture ? architecture.model.layers.length === 0 : scenarios.length === 0);
  // Parts elsewhere the draft also needs, said on the pill as well as on the levels inside.
  const alsoTotal = architecture?.alsoAffected?.length ?? 0;

  // An empty map has nothing to explore: the outline opens by itself to say why and offer a way out.
  useEffect(() => {
    if (isEmpty) setIsExpanded(true);
  }, [isEmpty]);

  useEffect(() => {
    setNavigatorExpanded(isExpanded);
  }, [isExpanded, setNavigatorExpanded]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (coachOpen) {
        dismissCoach();
      } else if (isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [coachOpen, dismissCoach, isExpanded]);

  const effectiveDepth: StrataDepthLevel = codeOpen ? 3 : currentDepth;
  const flow = effectiveDepth >= 1 ? activeFlow : null;
  const step = effectiveDepth >= 2 && flow ? activeStep : null;

  // Keep the level you are on in view as you go deeper (the outline scrolls when long).
  useEffect(() => {
    const panel = panelRef.current;
    const here = panel
      ?.querySelector<HTMLElement>('[aria-current="location"]')
      ?.closest<HTMLElement>("li");
    if (!panel || !here) return;
    const top = here.offsetTop - 8;
    const bottom = here.offsetTop + here.offsetHeight + 16;
    if (bottom > panel.scrollTop + panel.clientHeight) {
      panel.scrollTop = Math.min(top, bottom - panel.clientHeight);
    } else if (top < panel.scrollTop) {
      panel.scrollTop = top;
    }
  }, [isExpanded, effectiveDepth, flow?.id, step?.id, architecture?.focusPath.join("/")]);

  const flowHasChanges = Boolean(
    activeFlow &&
      (activeFlow.diffStatus !== "unchanged" || activeFlow.changedStepsCount > 0)
  );
  const stepHasChanges = Boolean(
    activeStep && activeStep.diffStatus !== "unchanged"
  );

  const availableOverlays = useMemo(() => {
    const priority = [
      "change",
      "planned",
      "improvements",
      "coverage",
      "journeys",
      "external-services"
    ];
    // The draft's glass is shown and hidden from its own bar (Now | Draft), not here.
    return [...activeDepthLayers]
      .filter((l) => l.count > 0 && l.kind !== "draft")
      .sort((a, b) => {
        const ia = priority.indexOf(a.kind);
        const ib = priority.indexOf(b.kind);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
  }, [activeDepthLayers]);

  const activeOverlays = useMemo(
    () =>
      availableOverlays.filter(
        (l) =>
          layerState.visibleById[l.kind] ??
          layerState.visibleById[l.id] ??
          l.defaultVisible
      ),
    [availableOverlays, layerState.visibleById]
  );

  // `t` is a dependency so group labels re-translate after a language switch.
  const flowGroups = useMemo(() => groupJourneys(scenarios), [scenarios, t]);
  const systemName = repoName.trim() || t("navigator.repositoryFallback");
  const fileName = (s: ScenarioStep) => s.filePath.split("/").pop() || s.filePath;

  const placeName =
    effectiveDepth === 0 || !activeFlow
      ? systemName
      : effectiveDepth === 1 || !activeStep
        ? sanitizePlainTextLabel(activeFlow.title)
        : effectiveDepth === 2
          ? sanitizePlainTextLabel(activeStep.title)
          : fileName(activeStep);

  const stateFor = (depth: StrataDepthLevel): StratumState =>
    depth === effectiveDepth ? "here" : depth < effectiveDepth ? "above" : "ahead";

  const archIndex = useMemo(
    () => (architecture ? indexArchitecture(architecture.model.layers) : null),
    [architecture?.model]
  );
  const archPathNames = architecture && archIndex
    ? architecture.focusPath.map((id) => archIndex.byId.get(id)?.name ?? id)
    : [];
  const pillDepth = architecture ? architecture.focusPath.length : effectiveDepth;
  const pillPlace = architecture
    ? archPathNames[archPathNames.length - 1] ?? systemName
    : placeName;
  const pillPath = architecture
    ? [systemName, ...archPathNames].join(t("navigator.pathSeparator"))
    : placeName;

  const toggleShowAll = (key: string) =>
    setShowAll((prev) => ({ ...prev, [key]: !prev[key] }));

  const layerToggles =
    availableOverlays.length > 0 ? (
      <div className="fl-stair-sheets" data-testid="layer-toggles">
        {availableOverlays.map((ov) => {
          const isOn =
            layerState.visibleById[ov.kind] ??
            layerState.visibleById[ov.id] ??
            ov.defaultVisible;
          return (
            <button
              key={ov.id}
              type="button"
              role="switch"
              aria-checked={isOn}
              data-testid={`layer-toggle-${ov.kind}`}
              className={`fl-sheet-pill is-${ov.style.tint}${isOn ? " is-on" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleLayerKind(ov.kind);
              }}
              title={ov.subtitle}
            >
              <span className={`fl-chip-dot is-${ov.style.tint}`} />
              <span className="fl-sheet-pill-name">
                {SHORT_OVERLAY_LABEL_KEYS[ov.kind]
                  ? t(SHORT_OVERLAY_LABEL_KEYS[ov.kind])
                  : ov.title}
              </span>
              <span className="fl-chip-count">{ov.count}</span>
            </button>
          );
        })}
      </div>
    ) : null;

  const togglesFor = (depth: StrataDepthLevel) =>
    depth === effectiveDepth ? layerToggles : null;

  const flowSteps = flow ? [...flow.steps].sort((a, b) => a.order - b.order) : [];
  const stepsShown = visibleSlice(
    flowSteps,
    STEPS_SHOWN,
    Boolean(showAll.steps),
    step?.id
  );

  return (
    <div
      className={[
        "fl-strata-dock",
        "is-topleft",
        isExpanded ? "is-expanded" : "is-collapsed",
        coachOpen ? "has-coach" : "",
        isCompactCoachStrip(viewportWidth) ? "is-compact" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="strata-navigator"
    >
      <button
        type="button"
        className="fl-strata-mini-pill fl-glass-surface"
        data-testid="layers-button"
        onClick={() => setIsExpanded((open) => !open)}
        aria-expanded={isExpanded}
        aria-label={
          alsoTotal > 0
            ? `${t("navigator.whereYouAreLabel", { path: pillPath })}. ${t("design.also.cardDot", { count: alsoTotal })}`
            : t("navigator.whereYouAreLabel", { path: pillPath })
        }
      >
        <MiniGlassStairs
          activeDepth={Math.min(pillDepth, 3) as StrataDepthLevel}
          hasActiveOverlay={activeOverlays.length > 0}
        />

        <span className="fl-strata-mini-copy">
          <span className="fl-strata-mini-top">
            <span className="fl-strata-mini-eyebrow">
              <span
                className="fl-strata-mole-inline"
                data-testid="strata-here-marker"
                data-current-depth={pillDepth}
              >
                {t("navigator.whereYouAre")}
              </span>
            </span>
            {alsoTotal > 0 && (
              <span className="fl-strata-also-dot" data-testid="where-also-dot" title={t("design.also.cardDot", { count: alsoTotal })}>
                {alsoTotal}
              </span>
            )}
            {roughMap && (
              <span
                className="fl-strata-rough-tag"
                data-testid="navigator-rough-tag"
                title={roughMap.noAi ? t("architecture.reading.roughUnavailable") : undefined}
              >
                {t(roughMap.noAi ? "architecture.reading.roughTitle" : "architecture.reading.roughTag")}
              </span>
            )}
          </span>
          <OneLine className="fl-strata-mini-place" text={pillPlace} />
        </span>

        <span className="fl-strata-mini-chevron" aria-hidden="true">
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {coachOpen && <CoachGuide onDismiss={dismissCoach} />}

      {isExpanded && (
        <div
          ref={panelRef}
          className="fl-strata-expanded-panel fl-glass-surface"
          data-testid="map-layers-popover"
          role="region"
          aria-label={t("navigator.whereYouAre")}
        >
          <div className="fl-strata-corner-actions">
            <button
              type="button"
              className="fl-strata-help-btn"
              onClick={() => setCoachOpen(!coachOpen)}
              title={t("navigator.howToExplore")}
              aria-label={t("navigator.coach.label")}
            >
              <HelpCircle size={13} />
            </button>
            <button
              type="button"
              className="fl-strata-help-btn"
              onClick={() => setIsExpanded(false)}
              title={t("navigator.close")}
              aria-label={t("navigator.closePanel")}
            >
              <X size={13} />
            </button>
          </div>

          {isEmpty && (
            <EmptyNavigator
              systemName={systemName}
              recentTargets={recentTargets}
              onOpenRecent={onOpenRecent}
            />
          )}
          {!isEmpty && !waitingForMap && (architecture ? (
            <LayerStaircase
              systemName={systemName}
              architecture={architecture}
              toggles={layerToggles}
            />
          ) : (
          <ol className="fl-strata-staircase is-iso-3d" aria-label={t("navigator.systemLayers")}>
            <Stratum
              depth={0}
              state={stateFor(0)}
              name={systemName}
              reachable
              hasChanges={systemHasChanges}
              onJump={() => onJumpToDepth(0)}
            >
              {togglesFor(0)}
              <div className="fl-outline-list" data-testid="outline-flows">
                {flowGroups.map((group) => {
                  const expanded = Boolean(showAll[group.id]);
                  const shown = visibleSlice(
                    group.flows,
                    FLOWS_SHOWN_PER_GROUP,
                    expanded,
                    flow?.id
                  );
                  return (
                    <div key={group.id} className="fl-outline-group">
                      <span className="fl-step-dig-caption">{group.label}</span>
                      {shown.map((f) => (
                        <OutlineRow
                          key={f.id}
                          testId="outline-flow-row"
                          title={sanitizePlainTextLabel(f.title)}
                          onPath={flow?.id === f.id}
                          quiet={effectiveDepth >= 1}
                          changed={
                            f.diffStatus !== "unchanged" || f.changedStepsCount > 0
                          }
                          onClick={() => onSelectFlow(f.id)}
                        />
                      ))}
                      <ShowAllToggle
                        total={group.flows.length}
                        shown={FLOWS_SHOWN_PER_GROUP}
                        expanded={expanded}
                        onToggle={() => toggleShowAll(group.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </Stratum>

            {flow && (
            <Stratum
              depth={1}
              state={stateFor(1)}
              name={sanitizePlainTextLabel(flow.title)}
              reachable={Boolean(activeFlow)}
              hasChanges={flowHasChanges}
              onJump={() => onJumpToDepth(1)}
            >
              {togglesFor(1)}
              <div className="fl-outline-list" data-testid="outline-steps">
                  {stepsShown.map((st) => (
                    <OutlineRow
                      key={st.id}
                      testId="flow-step-row"
                      badge={String(st.order).padStart(2, "0")}
                      title={sanitizePlainTextLabel(st.title)}
                      onPath={step?.id === st.id}
                      quiet={effectiveDepth >= 2}
                      changed={st.diffStatus !== "unchanged"}
                      onClick={() => onToggleStepDesign(flow.id, st.id)}
                    />
                  ))}
                  <ShowAllToggle
                    total={flowSteps.length}
                    shown={STEPS_SHOWN}
                    expanded={Boolean(showAll.steps)}
                    onToggle={() => toggleShowAll("steps")}
                  />
                </div>
            </Stratum>
            )}

            {/* Levels you have not reached are not drawn: the outline never shows blank rows. */}
            {flow && step && (
            <Stratum
              depth={2}
              state={stateFor(2)}
              name={sanitizePlainTextLabel(step.title)}
              reachable
              hasChanges={stepHasChanges}
              onJump={() => onJumpToDepth(2)}
            >
              {togglesFor(2)}
                <div className="fl-outline-list" data-testid="outline-parts">
                  {step.contracts.length > 0 && (
                    <div className="fl-outline-group">
                      <span className="fl-step-dig-caption">{t("navigator.data")}</span>
                      {step.contracts.slice(0, DATA_SHOWN).map((c) => (
                        <OneLine
                          key={c.id}
                          className="fl-outline-name"
                          text={c.displayName || c.name}
                        />
                      ))}
                    </div>
                  )}
                  <OutlineRow
                    testId="dig-code-row"
                    icon={<Code2 size={12} className="fl-outline-row-icon" />}
                    title={fileName(step)}
                    onPath={effectiveDepth === 3}
                    quiet={false}
                    onClick={() => onOpenStepCode(flow.id, step.id)}
                  />
                </div>
            </Stratum>
            )}

            {flow && step && effectiveDepth === 3 && (
            <Stratum
              depth={3}
              state="here"
              name={fileName(step)}
              reachable
              hasChanges={false}
              onJump={() => onJumpToDepth(3)}
            >
              {togglesFor(3)}
            </Stratum>
            )}
          </ol>
          ))}
        </div>
      )}
    </div>
  );
}

/** What an empty map's outline says: why there is nothing here, and where to go instead. */
function EmptyNavigator({
  systemName,
  recentTargets,
  onOpenRecent
}: {
  systemName: string;
  recentTargets: RecentTarget[];
  onOpenRecent: (target: RecentTarget) => void;
}) {
  const t = useT();
  return (
    <div className="fl-navigator-empty" data-testid="navigator-empty">
      <strong className="fl-navigator-empty-title">{t("navigator.empty.title")}</strong>
      <p className="fl-navigator-empty-reason" dir="auto">
        {t("navigator.empty.reason", { name: `\u2068${systemName}\u2069` })}
      </p>
      {recentTargets.length > 0 ? (
        <>
          <span className="fl-step-dig-caption">{t("navigator.empty.recentTitle")}</span>
          <div className="fl-outline-list">
            {recentTargets.map((r) => (
              <button
                key={r.id}
                type="button"
                className="fl-outline-row"
                data-testid="navigator-recent-target"
                data-target-id={r.id}
                title={r.repoPath}
                onClick={() => onOpenRecent(r)}
              >
                <TargetKindIcon kind={r.kind} isGitRepository={r.isGitRepository} />
                <OneLine className="fl-outline-row-title" text={r.label} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="fl-navigator-empty-reason">{t("navigator.empty.noRecent")}</p>
      )}
    </div>
  );
}
