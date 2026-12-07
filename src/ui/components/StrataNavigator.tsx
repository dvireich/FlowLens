import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Eye,
  HelpCircle,
  Rocket,
  X
} from "lucide-react";
import { isCompactCoachStrip, useChromeSafeZone } from "../chromeSafeZone";
import { indexArchitecture } from "../architecture";
import { sanitizePlainTextLabel } from "../layout";
import { groupJourneys } from "../systemOutline";
import { Trans, useT, type TranslationKey } from "../i18n";
import type {
  ArchitectureLayerNode,
  ArchitectureModel,
  FlowScenario,
  MapLayer,
  ScenarioStep
} from "../types";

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
}

export interface StrataNavigatorProps {
  repoName: string;
  /** When set, the outline is the real layer path instead of journeys and steps. */
  architecture?: StrataArchitecture;
  scenarios: FlowScenario[];
  currentDepth: StrataDepthLevel;
  activeFlow: FlowScenario | null;
  activeStep: ScenarioStep | null;
  codeOpen: boolean;
  systemHasChanges: boolean;
  activeDepthLayers: MapLayer[];
  layerState: LayerVisibilityState;
  applyingAgent: boolean;
  onJumpToDepth: (depth: StrataDepthLevel) => void;
  onSelectFlow: (flowId: string) => void;
  onToggleStepDesign: (flowId: string, stepId: string) => void;
  onOpenStepCode: (flowId: string, stepId: string) => void;
  onToggleLayerKind: (kind: string) => void;
  onChangeLayerOpacity: (kind: string, opacity: number) => void;
  onSetPeekingBase: (peeking: boolean) => void;
  onExecutePlannedChanges: (mode: "pr" | "local") => void;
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

function MoleHereIcon() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="fl-mole-step-icon"
    >
      <defs>
        <linearGradient id="fl-mole-fur" x1="0" y1="0" x2=".4" y2="1">
          <stop offset="0" stopColor="#C3CAEB" />
          <stop offset="1" stopColor="#6E78A8" />
        </linearGradient>
      </defs>
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="rgba(6, 78, 59, 0.92)"
        stroke="#34d399"
        strokeWidth="3.2"
      />
      <g transform="translate(27 25) rotate(36) scale(1.12)">
        <path
          d="M-14 .5C-14-6.5-8-9.2-1-9.2 5.2-9.2 9.2-6.5 11.6-3.2L16.4-.5C17.3 0 17.3 1.2 16.4 1.6L11.4 3.4C8.8 7 4.2 8.8-1.8 8.8-9.2 8.8-14 6.5-14 .5Z"
          fill="url(#fl-mole-fur)"
        />
        <path
          d="M14.2-1.5L16.4-.5C17.3 0 17.3 1.2 16.4 1.6L14.2 2.3Z"
          fill="#F0ABFC"
        />
        <circle cx="8.2" cy="-3.8" r="1.3" fill="#0A0D16" />
        <ellipse cx="7" cy="4" rx="3.8" ry="3.4" fill="#F0ABFC" />
      </g>
    </svg>
  );
}

/**
 * Miniature isometric glass staircase (collapsed pill icon): four descending
 * levels, the current one lit, the mole on it, and a sheet when an overlay is on.
 */
function MiniIsometricGlassStairs({
  activeDepth,
  hasActiveOverlay
}: {
  activeDepth: StrataDepthLevel;
  hasActiveOverlay: boolean;
}) {
  const stepDefs = [
    { d: 0, dx: 2, dy: 4, top: "#38bdf8", side: "#0284c7" },
    { d: 1, dx: 9, dy: 11, top: "#60a5fa", side: "#2563eb" },
    { d: 2, dx: 16, dy: 18, top: "#818cf8", side: "#4f46e5" },
    { d: 3, dx: 23, dy: 25, top: "#c084fc", side: "#7e22ce" }
  ];

  const moleStep = stepDefs[activeDepth] ?? stepDefs[0]!;

  return (
    <svg
      width="44"
      height="38"
      viewBox="0 0 56 46"
      aria-hidden="true"
      className="fl-mini-iso-stairs-svg"
    >
      {stepDefs.map((s) => {
        const isCurrent = s.d === activeDepth;
        const opacity = isCurrent ? 0.96 : s.d > activeDepth ? 0.36 : 0.72;
        return (
          <g
            key={s.d}
            transform={`translate(${s.dx}, ${s.dy})`}
            opacity={opacity}
          >
            <polygon
              points="14,0 28,5.5 14,11 0,5.5"
              fill={s.top}
              fillOpacity={isCurrent ? 0.55 : 0.28}
              stroke="#ffffff"
              strokeOpacity={isCurrent ? 0.75 : 0.32}
              strokeWidth="0.9"
            />
            <polygon
              points="0,5.5 14,11 14,15 0,9.5"
              fill={s.side}
              fillOpacity={isCurrent ? 0.72 : 0.38}
            />
            <polygon
              points="14,11 28,5.5 28,9.5 14,15"
              fill="#0f172a"
              fillOpacity={0.75}
            />
            {isCurrent && hasActiveOverlay && (
              <polygon
                points="14,-2.5 26,2.2 14,6.9 2,2.2"
                fill="#fbbf24"
                fillOpacity="0.6"
                stroke="#fde68a"
                strokeWidth="0.7"
              />
            )}
          </g>
        );
      })}

      <g transform={`translate(${moleStep.dx + 14}, ${moleStep.dy + 4.5})`}>
        <circle r="5" fill="#10b981" stroke="#ecfdf5" strokeWidth="1.2" />
        <circle cx="1.4" cy="-0.8" r="1.1" fill="#042f2e" />
      </g>
    </svg>
  );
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
              values={{ lead: <strong>{t("navigator.coach.step2Lead")}</strong> }}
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
  sheets,
  onJump,
  children
}: {
  depth: number;
  state: StratumState;
  name?: string;
  reachable: boolean;
  hasChanges: boolean;
  sheets: MapLayer[];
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
        {isHere && sheets.length > 0 && (
          <span className="fl-iso-step-overlay-sheets" aria-hidden="true">
            {sheets.slice(0, 3).map((ov, idx) => (
              <span
                key={ov.id}
                className={`fl-iso-thin-sheet is-${ov.style.tint}`}
                style={{
                  transform: `translate3d(${idx * 3}px, ${-3 - idx * 3}px, 0)`
                }}
              />
            ))}
          </span>
        )}

        {isHere && (
          <span
            className="fl-strata-mole-here"
            data-testid="strata-here-marker"
            data-current-depth={depth}
            title={t("navigator.youAreHere")}
          >
            <MoleHereIcon />
          </span>
        )}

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
      <span className="fl-iso-riser" aria-hidden="true" />
      <span className="fl-iso-bevel-right" aria-hidden="true" />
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

const LAYER_ROWS_SHOWN = 8;

/**
 * The real layer path as nested glass strata: the whole system, then each layer you dived
 * through, each listing its sub-layers by name. The row you are in is lit; any row flies there.
 */
function LayerStaircase({
  systemName,
  architecture,
  sheets,
  toggles
}: {
  systemName: string;
  architecture: StrataArchitecture;
  sheets: MapLayer[];
  toggles: ReactNode;
}) {
  const { model, focusPath, onGoTo } = architecture;
  const t = useT();
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const index = useMemo(() => indexArchitecture(model.layers), [model]);
  const levels: Array<{
    id: string | null;
    name: string;
    rows: ArchitectureLayerNode[];
    changed: boolean;
  }> = [
    {
      id: null,
      name: systemName,
      rows: model.layers,
      changed: model.layers.some(layerChanged)
    },
    ...focusPath.flatMap((id) => {
      const layer = index.byId.get(id);
      return layer
        ? [{ id: layer.id, name: layer.name, rows: layer.children, changed: layerChanged(layer) }]
        : [];
    })
  ];
  const hereIndex = levels.length - 1;

  return (
    <ol
      className="fl-strata-staircase is-iso-3d is-layer-path"
      aria-label={t("navigator.architectureLayers")}
      data-testid="layer-path"
    >
      {levels.map((level, depth) => {
        const onPathId = focusPath[depth] ?? null;
        const key = level.id ?? "root";
        const expanded = Boolean(showAll[key]);
        const shown = visibleSlice(level.rows, LAYER_ROWS_SHOWN, expanded, onPathId ?? undefined);
        return (
          <Stratum
            key={key}
            depth={depth}
            state={depth === hereIndex ? "here" : "above"}
            name={level.name}
            reachable
            hasChanges={level.changed}
            sheets={sheets}
            onJump={() => onGoTo(level.id)}
          >
            {depth === hereIndex && toggles}
            {level.rows.length > 0 && (
              <div
                className="fl-outline-list"
                data-testid="layer-path-rows"
                data-level-id={key}
              >
                {shown.map((row) => (
                  <OutlineRow
                    key={row.id}
                    testId="layer-path-row"
                    layerId={row.id}
                    title={row.name}
                    onPath={row.id === onPathId}
                    quiet={depth < hereIndex}
                    changed={layerChanged(row)}
                    onClick={() => onGoTo(row.id)}
                  />
                ))}
                <ShowAllToggle
                  total={level.rows.length}
                  shown={LAYER_ROWS_SHOWN}
                  expanded={expanded}
                  onToggle={() => setShowAll((prev) => ({ ...prev, [key]: !prev[key] }))}
                />
              </div>
            )}
          </Stratum>
        );
      })}
    </ol>
  );
}

export function StrataNavigator({
  repoName,
  architecture,
  scenarios,
  currentDepth,
  activeFlow,
  activeStep,
  codeOpen,
  systemHasChanges,
  activeDepthLayers,
  layerState,
  applyingAgent,
  onJumpToDepth,
  onSelectFlow,
  onToggleStepDesign,
  onOpenStepCode,
  onToggleLayerKind,
  onChangeLayerOpacity,
  onSetPeekingBase,
  onExecutePlannedChanges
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
    const here = panel?.querySelector<HTMLElement>('li[aria-current="location"]');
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
    return [...activeDepthLayers]
      .filter((l) => l.count > 0)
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
      <div className="fl-step-inline-overlays">
        <div className="fl-step-overlay-pills">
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
                className={`fl-step-overlay-chip is-${ov.style.tint} ${
                  isOn ? "is-on" : ""
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLayerKind(ov.kind);
                }}
                title={ov.subtitle}
              >
                <span className={`fl-chip-dot is-${ov.style.tint}`} />
                <span>
                  {SHORT_OVERLAY_LABEL_KEYS[ov.kind]
                    ? t(SHORT_OVERLAY_LABEL_KEYS[ov.kind])
                    : ov.title}
                </span>
                <span className="fl-chip-count">{ov.count}</span>
              </button>
            );
          })}
        </div>

        {activeOverlays.map((ov) => {
          if (ov.kind !== "change" && ov.kind !== "planned") return null;
          const opacity =
            layerState.opacityById[ov.kind] ??
            layerState.opacityById[ov.id] ??
            ov.defaultOpacity;
          return (
            <div key={`ctrl-${ov.id}`} className="fl-step-overlay-subctrl">
              <label className="fl-layer-opacity-row">
                <span>
                  {t("navigator.glassLabel", {
                    name: SHORT_OVERLAY_LABEL_KEYS[ov.kind]
                      ? t(SHORT_OVERLAY_LABEL_KEYS[ov.kind])
                      : ov.title
                  })}
                </span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round(opacity * 100)}
                  onChange={(e) =>
                    onChangeLayerOpacity(ov.kind, Number(e.target.value) / 100)
                  }
                  aria-label={t("navigator.opacityLabel", { name: ov.title })}
                />
              </label>
              {ov.kind === "change" && (
                <button
                  type="button"
                  className={`fl-peek-base-btn ${
                    layerState.peekingBase ? "is-peeking" : ""
                  }`}
                  onMouseDown={() => onSetPeekingBase(true)}
                  onMouseUp={() => onSetPeekingBase(false)}
                  onMouseLeave={() => onSetPeekingBase(false)}
                  onClick={() => onSetPeekingBase(!layerState.peekingBase)}
                >
                  <Eye size={11} />
                  <span>
                    {layerState.peekingBase
                      ? t("navigator.peekingBase")
                      : t("navigator.compareWithBase")}
                  </span>
                </button>
              )}
              {ov.kind === "planned" && ov.count > 0 && (
                <button
                  type="button"
                  className="fl-run-planned-btn"
                  disabled={applyingAgent}
                  onClick={() => onExecutePlannedChanges("pr")}
                >
                  <Rocket size={11} />
                  <span>
                    {applyingAgent
                      ? t("navigator.agentRunning")
                      : t("navigator.runPlanned", { count: ov.count })}
                  </span>
                </button>
              )}
            </div>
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
        aria-label={t("navigator.whereYouAreLabel", { path: pillPath })}
      >
        <MiniIsometricGlassStairs
          activeDepth={Math.min(pillDepth, 3) as StrataDepthLevel}
          hasActiveOverlay={activeOverlays.length > 0}
        />

        <span className="fl-strata-mini-copy">
          <span className="fl-strata-mini-eyebrow">
            <span
              className="fl-strata-mole-inline"
              data-testid={!isExpanded ? "strata-here-marker" : undefined}
              data-current-depth={!isExpanded ? pillDepth : undefined}
            >
              {t("navigator.whereYouAre")}
            </span>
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
          <div className="fl-strata-header">
            <span className="fl-strata-heading">{t("navigator.whereYouAre")}</span>
            <div className="fl-strata-header-actions">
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
                aria-label={t("navigator.closePanel")}
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {architecture ? (
            <LayerStaircase
              systemName={systemName}
              architecture={architecture}
              sheets={activeOverlays}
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
              sheets={activeOverlays}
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

            <Stratum
              depth={1}
              state={flow ? stateFor(1) : "ahead"}
              name={flow ? sanitizePlainTextLabel(flow.title) : undefined}
              reachable={Boolean(activeFlow)}
              hasChanges={flow ? flowHasChanges : false}
              sheets={activeOverlays}
              onJump={() => onJumpToDepth(1)}
            >
              {flow && togglesFor(1)}
              {flow && (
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
              )}
            </Stratum>

            <Stratum
              depth={2}
              state={flow && step ? stateFor(2) : "ahead"}
              name={flow && step ? sanitizePlainTextLabel(step.title) : undefined}
              reachable={Boolean(activeFlow && activeStep)}
              hasChanges={flow && step ? stepHasChanges : false}
              sheets={activeOverlays}
              onJump={() => onJumpToDepth(2)}
            >
              {flow && step && togglesFor(2)}
              {flow && step && (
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
              )}
            </Stratum>

            <Stratum
              depth={3}
              state={flow && step && effectiveDepth === 3 ? "here" : "ahead"}
              name={
                flow && step && effectiveDepth === 3 ? fileName(step) : undefined
              }
              reachable={Boolean(activeFlow && activeStep)}
              hasChanges={false}
              sheets={activeOverlays}
              onJump={() => onJumpToDepth(3)}
            >
              {flow && step && togglesFor(3)}
            </Stratum>
          </ol>
          )}
        </div>
      )}
    </div>
  );
}
