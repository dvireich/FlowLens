import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  HelpCircle,
  Rocket,
  X
} from "lucide-react";
import { isCompactCoachStrip, useChromeSafeZone } from "../chromeSafeZone";
import { sanitizePlainTextLabel } from "../layout";
import {
  groupJourneys,
  plainOneLiner,
  shortenAtWord,
  systemPurposeSentence
} from "../systemOutline";
import type { FlowScenario, MapLayer, ScenarioStep } from "../types";

export type StrataDepthLevel = 0 | 1 | 2 | 3;

export interface LayerVisibilityState {
  visibleById: Record<string, boolean>;
  opacityById: Record<string, number>;
  peekingBase: boolean;
}

export interface StrataNavigatorProps {
  repoName: string;
  systemNarrative?: string;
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

const SHORT_OVERLAY_LABELS: Record<string, string> = {
  change: "Changes",
  planned: "Planned",
  improvements: "Improvements",
  coverage: "Dead code",
  journeys: "Journeys",
  "external-services": "External"
};

const LEVEL_CAPTIONS: Record<StrataDepthLevel, string> = {
  0: "The whole system",
  1: "One journey",
  2: "Inside one step",
  3: "The code"
};

const PILL_ROLE_LABELS: Record<StrataDepthLevel, string> = {
  0: "Whole system",
  1: "One journey",
  2: "Inside a step",
  3: "The code"
};

/** Longest place name the two-line collapsed pill can show without overflowing. */
const PILL_PLACE_MAX_CHARS = 48;
const JOURNEYS_SHOWN_PER_GROUP = 3;
const STEPS_SHOWN = 6;
const RULES_SHOWN = 3;
const ROW_LINE_MAX_CHARS = 72;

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
  return (
    <div
      className="fl-coach-glass-card"
      data-testid="coach-overlay"
      role="dialog"
      aria-label="How this map works"
    >
      <div className="fl-coach-header">
        <strong className="fl-coach-title">How to explore your code</strong>
        <button
          type="button"
          className="fl-coach-close-btn"
          onClick={onDismiss}
          aria-label="Dismiss guide"
        >
          <X size={13} />
        </button>
      </div>
      <ol className="fl-coach-steps">
        <li>
          <span className="fl-coach-num">1</span>
          <span className="fl-coach-text">
            <strong>Each card is one journey</strong> through your code.
          </span>
        </li>
        <li>
          <span className="fl-coach-num">2</span>
          <span className="fl-coach-text">
            <strong>See how it is built:</strong> open <em>Where you are</em>,
            or zoom in.
          </span>
        </li>
        <li>
          <span className="fl-coach-num">3</span>
          <span className="fl-coach-text">
            <strong>Toggle glass sheets</strong> like <em>Changes</em> on any
            level.
          </span>
        </li>
      </ol>
      <button
        type="button"
        className="fl-coach-gotit-btn"
        data-testid="coach-dismiss-btn"
        onClick={onDismiss}
      >
        Got it
      </button>
    </div>
  );
}

type StratumState = "here" | "above" | "ahead";

/** One glass level of the outline: a 3D slab whose header jumps the map to that level. */
function Stratum({
  depth,
  state,
  name,
  line,
  reachable,
  hasChanges,
  sheets,
  onJump,
  children
}: {
  depth: StrataDepthLevel;
  state: StratumState;
  name: string;
  line?: string;
  reachable: boolean;
  hasChanges: boolean;
  sheets: MapLayer[];
  onJump: () => void;
  children?: ReactNode;
}) {
  const isHere = state === "here";
  return (
    <li
      className={[
        "fl-iso-stair-group",
        `is-depth-${depth}`,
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
          `is-stratum-${depth}`,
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
            title="You are here"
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
            <span className="fl-strata-role">{LEVEL_CAPTIONS[depth]}</span>
            {!isHere && hasChanges && (
              <span
                className="fl-stair-change-dot"
                data-testid={`strata-change-dot-${depth}`}
                title="Changes exist at this level"
              />
            )}
          </span>
          <span
            className={`fl-strata-place ${state === "ahead" ? "is-hint" : ""}`}
          >
            {name}
          </span>
          {line && <span className="fl-strata-line">{line}</span>}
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
  title,
  line,
  badge,
  onPath,
  quiet,
  changed,
  onClick
}: {
  testId: string;
  title: string;
  line?: string;
  badge?: string;
  onPath: boolean;
  quiet: boolean;
  changed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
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
      <span className="fl-outline-row-copy">
        <span className="fl-outline-row-title">{title}</span>
        {line && (!quiet || onPath) && (
          <span className="fl-outline-row-line">{line}</span>
        )}
      </span>
      {changed && <span className="fl-stair-change-dot" aria-label="Changed" />}
      <ArrowRight size={12} className="fl-outline-row-arrow" />
    </button>
  );
}

function ShowAllToggle({
  total,
  shown,
  expanded,
  noun,
  onToggle
}: {
  total: number;
  shown: number;
  expanded: boolean;
  noun: string;
  onToggle: () => void;
}) {
  if (total <= shown) return null;
  return (
    <button type="button" className="fl-outline-more-btn" onClick={onToggle}>
      {expanded ? "Show fewer" : `Show all ${total} ${noun}`}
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

export function StrataNavigator({
  repoName,
  systemNarrative,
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
  const journey = effectiveDepth >= 1 ? activeFlow : null;
  const step = effectiveDepth >= 2 && journey ? activeStep : null;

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
  }, [isExpanded, effectiveDepth, journey?.id, step?.id]);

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

  const journeyGroups = useMemo(() => groupJourneys(scenarios), [scenarios]);
  const systemName = repoName.trim() || "Repository";
  const systemPurpose = systemPurposeSentence(systemNarrative);

  const placeName =
    effectiveDepth === 0 || !activeFlow
      ? systemName
      : effectiveDepth === 1 || !activeStep
        ? sanitizePlainTextLabel(activeFlow.title)
        : effectiveDepth === 2
          ? sanitizePlainTextLabel(activeStep.title)
          : activeStep.filePath.split("/").pop() || activeStep.filePath;

  const stateFor = (depth: StrataDepthLevel): StratumState =>
    depth === effectiveDepth ? "here" : depth < effectiveDepth ? "above" : "ahead";

  const toggleShowAll = (key: string) =>
    setShowAll((prev) => ({ ...prev, [key]: !prev[key] }));

  const layerToggles =
    availableOverlays.length > 0 ? (
      <div className="fl-step-inline-overlays">
        <span className="fl-step-dig-caption">Glass sheets on this level</span>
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
                <span>{SHORT_OVERLAY_LABELS[ov.kind] || ov.title}</span>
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
                <span>{SHORT_OVERLAY_LABELS[ov.kind]} glass</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round(opacity * 100)}
                  onChange={(e) =>
                    onChangeLayerOpacity(ov.kind, Number(e.target.value) / 100)
                  }
                  aria-label={`${ov.title} opacity`}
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
                    {layerState.peekingBase ? "Peeking base" : "Compare vs Base"}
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
                      ? "Agent running..."
                      : `Run ${ov.count} Planned → PR`}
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

  const journeySteps = journey
    ? [...journey.steps].sort((a, b) => a.order - b.order)
    : [];
  const stepsShown = visibleSlice(
    journeySteps,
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
        title={`${LEVEL_CAPTIONS[effectiveDepth]}: ${placeName} — click to see how the whole system is built`}
      >
        <MiniIsometricGlassStairs
          activeDepth={effectiveDepth}
          hasActiveOverlay={activeOverlays.length > 0}
        />

        <span className="fl-strata-mini-copy">
          <span className="fl-strata-mini-eyebrow">
            <span>Where you are</span>
            <span
              className="fl-strata-mole-inline"
              data-testid={!isExpanded ? "strata-here-marker" : undefined}
              data-current-depth={!isExpanded ? effectiveDepth : undefined}
            >
              {" "}
              · {PILL_ROLE_LABELS[effectiveDepth]}
            </span>
          </span>
          <strong className="fl-strata-mini-place">
            {shortenAtWord(placeName, PILL_PLACE_MAX_CHARS)}
          </strong>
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
          aria-label="Where you are: how the system is built"
        >
          <div className="fl-strata-header">
            <div className="fl-strata-header-copy">
              <span className="fl-strata-heading">Where you are</span>
              <span className="fl-strata-subheading">
                Your system, level by level. Click any row to go there.
              </span>
            </div>
            <div className="fl-strata-header-actions">
              <button
                type="button"
                className="fl-strata-help-btn"
                onClick={() => setCoachOpen(!coachOpen)}
                title="How to explore"
                aria-label="How this map works"
              >
                <HelpCircle size={13} />
              </button>
              <button
                type="button"
                className="fl-strata-help-btn"
                onClick={() => setIsExpanded(false)}
                aria-label="Close navigation panel"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          <ol
            className="fl-strata-staircase is-iso-3d"
            aria-label="System levels"
          >
            <Stratum
              depth={0}
              state={stateFor(0)}
              name={systemName}
              line={systemPurpose}
              reachable
              hasChanges={systemHasChanges}
              sheets={activeOverlays}
              onJump={() => onJumpToDepth(0)}
            >
              {togglesFor(0)}
              <div className="fl-outline-list" data-testid="outline-journeys">
                {journeyGroups.map((group) => {
                  const expanded = Boolean(showAll[group.id]);
                  const shown = visibleSlice(
                    group.flows,
                    JOURNEYS_SHOWN_PER_GROUP,
                    expanded,
                    journey?.id
                  );
                  return (
                    <div key={group.id} className="fl-outline-group">
                      <span className="fl-step-dig-caption">{group.label}</span>
                      {shown.map((flow) => (
                        <OutlineRow
                          key={flow.id}
                          testId="outline-journey-row"
                          title={sanitizePlainTextLabel(flow.title)}
                          line={plainOneLiner(flow.story, ROW_LINE_MAX_CHARS)}
                          onPath={journey?.id === flow.id}
                          quiet={effectiveDepth >= 1}
                          changed={
                            flow.diffStatus !== "unchanged" ||
                            flow.changedStepsCount > 0
                          }
                          onClick={() => onSelectFlow(flow.id)}
                        />
                      ))}
                      <ShowAllToggle
                        total={group.flows.length}
                        shown={JOURNEYS_SHOWN_PER_GROUP}
                        expanded={expanded}
                        noun="journeys"
                        onToggle={() => toggleShowAll(group.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </Stratum>

            {journey ? (
              <Stratum
                depth={1}
                state={stateFor(1)}
                name={sanitizePlainTextLabel(journey.title)}
                line={plainOneLiner(journey.story)}
                reachable
                hasChanges={flowHasChanges}
                sheets={activeOverlays}
                onJump={() => onJumpToDepth(1)}
              >
                {togglesFor(1)}
                <div className="fl-outline-list" data-testid="outline-steps">
                  <span className="fl-step-dig-caption">Its steps, in order</span>
                  {stepsShown.map((st) => (
                    <OutlineRow
                      key={st.id}
                      testId="flow-step-row"
                      badge={String(st.order).padStart(2, "0")}
                      title={sanitizePlainTextLabel(st.title)}
                      line={plainOneLiner(st.story, ROW_LINE_MAX_CHARS)}
                      onPath={step?.id === st.id}
                      quiet={effectiveDepth >= 2}
                      changed={st.diffStatus !== "unchanged"}
                      onClick={() => onToggleStepDesign(journey.id, st.id)}
                    />
                  ))}
                  <ShowAllToggle
                    total={journeySteps.length}
                    shown={STEPS_SHOWN}
                    expanded={Boolean(showAll.steps)}
                    noun="steps"
                    onToggle={() => toggleShowAll("steps")}
                  />
                </div>
              </Stratum>
            ) : (
              <Stratum
                depth={1}
                state="ahead"
                name="Pick a journey above to see its steps"
                reachable={Boolean(activeFlow)}
                hasChanges={false}
                sheets={[]}
                onJump={() => onJumpToDepth(1)}
              />
            )}

            {journey && step ? (
              <Stratum
                depth={2}
                state={stateFor(2)}
                name={sanitizePlainTextLabel(step.title)}
                line={plainOneLiner(step.story)}
                reachable
                hasChanges={stepHasChanges}
                sheets={activeOverlays}
                onJump={() => onJumpToDepth(2)}
              >
                {togglesFor(2)}
                <div className="fl-outline-list" data-testid="outline-parts">
                  {step.decisions.length > 0 && (
                    <div className="fl-outline-part">
                      <span className="fl-step-dig-caption">
                        Rules it checks
                      </span>
                      <ul className="fl-outline-facts">
                        {step.decisions.slice(0, RULES_SHOWN).map((d) => (
                          <li key={d.id}>{plainOneLiner(d.plainLanguage, 90)}</li>
                        ))}
                        {step.decisions.length > RULES_SHOWN && (
                          <li className="is-more">
                            and {step.decisions.length - RULES_SHOWN} more
                          </li>
                        )}
                      </ul>
                    </div>
                  )}
                  {step.contracts.length > 0 && (
                    <div className="fl-outline-part">
                      <span className="fl-step-dig-caption">
                        Data it handles
                      </span>
                      <p className="fl-outline-fact-line">
                        {step.contracts
                          .slice(0, 4)
                          .map((c) => c.displayName || c.name)
                          .join(", ")}
                      </p>
                    </div>
                  )}
                  {step.collaboratorNodeIds.length > 0 && (
                    <p className="fl-outline-fact-line is-quiet">
                      Works with {step.collaboratorNodeIds.length} other parts
                      of the code.
                    </p>
                  )}
                  <OutlineRow
                    testId="dig-code-row"
                    title={`Read the code: ${
                      step.filePath.split("/").pop() || "source"
                    }`}
                    onPath={effectiveDepth === 3}
                    quiet={false}
                    onClick={() => onOpenStepCode(journey.id, step.id)}
                  />
                </div>
              </Stratum>
            ) : (
              <Stratum
                depth={2}
                state="ahead"
                name="Pick a step to see its rules and data"
                reachable={Boolean(activeFlow && activeStep)}
                hasChanges={false}
                sheets={[]}
                onJump={() => onJumpToDepth(2)}
              />
            )}

            {journey && step && effectiveDepth === 3 ? (
              <Stratum
                depth={3}
                state="here"
                name={step.filePath.split("/").pop() || step.filePath}
                line={`Lines ${step.startLine}–${step.endLine} of ${step.filePath}`}
                reachable
                hasChanges={stepHasChanges}
                sheets={activeOverlays}
                onJump={() => onJumpToDepth(3)}
              >
                {togglesFor(3)}
              </Stratum>
            ) : (
              <Stratum
                depth={3}
                state="ahead"
                name="Open a step to read its code"
                reachable={Boolean(activeFlow && activeStep)}
                hasChanges={false}
                sheets={[]}
                onJump={() => onJumpToDepth(3)}
              />
            )}
          </ol>
        </div>
      )}
    </div>
  );
}
