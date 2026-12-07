import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  HelpCircle,
  Rocket,
  X
} from "lucide-react";
import { sanitizePlainTextLabel } from "../layout";
import type { FlowScenario, MapLayer, ScenarioStep } from "../types";

export type StrataDepthLevel = 0 | 1 | 2 | 3;

export interface LayerVisibilityState {
  visibleById: Record<string, boolean>;
  opacityById: Record<string, number>;
  peekingBase: boolean;
}

export interface StrataNavigatorProps {
  repoName: string;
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

const COACH_STORAGE_KEY = "flowlens.coach.dismissed.v1";

const SHORT_OVERLAY_LABELS: Record<string, string> = {
  change: "Changes",
  planned: "Planned",
  improvements: "Improvements",
  coverage: "Dead code",
  journeys: "Journeys",
  "external-services": "External"
};

function MoleHereIcon() {
  return (
    <svg
      width="18"
      height="18"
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
        fill="rgba(16, 185, 129, 0.24)"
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
 * Miniature True Isometric 3D Stacked Glass Staircase Icon (`52x42`)
 * Renders 4 descending 3D isometric glass steps + active overlay sheet + Mole on current step.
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
      width="48"
      height="40"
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
            {/* Isometric Top Glass Tread */}
            <polygon
              points="14,0 28,5.5 14,11 0,5.5"
              fill={s.top}
              fillOpacity={isCurrent ? 0.55 : 0.28}
              stroke="#ffffff"
              strokeOpacity={isCurrent ? 0.75 : 0.32}
              strokeWidth="0.9"
            />
            {/* Isometric Left Front Riser */}
            <polygon
              points="0,5.5 14,11 14,15 0,9.5"
              fill={s.side}
              fillOpacity={isCurrent ? 0.72 : 0.38}
            />
            {/* Isometric Right Side Bevel */}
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

      {/* Glowing Mole Marker Perched on Active Isometric Glass Step */}
      <g transform={`translate(${moleStep.dx + 14}, ${moleStep.dy + 4.5})`}>
        <circle r="5" fill="#10b981" stroke="#ecfdf5" strokeWidth="1.2" />
        <circle cx="1.4" cy="-0.8" r="1.1" fill="#042f2e" />
      </g>
    </svg>
  );
}

export function StrataNavigator({
  repoName,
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
  const [hoveredOpen, setHoveredOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [hoveredDepth, setHoveredDepth] = useState<StrataDepthLevel | null>(
    null
  );
  const [coachOpen, setCoachOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(COACH_STORAGE_KEY) !== "1";
    } catch {
      return false;
    }
  });

  const isExpanded = hoveredOpen || pinnedOpen;

  const dismissCoach = () => {
    setCoachOpen(false);
    try {
      window.localStorage.setItem(COACH_STORAGE_KEY, "1");
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (coachOpen) {
          dismissCoach();
        } else if (pinnedOpen || hoveredOpen) {
          setPinnedOpen(false);
          setHoveredOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [coachOpen, pinnedOpen, hoveredOpen]);

  const effectiveDepth: StrataDepthLevel = codeOpen ? 3 : currentDepth;

  const flowHasChanges = Boolean(
    activeFlow &&
      (activeFlow.diffStatus !== "unchanged" || activeFlow.changedStepsCount > 0)
  );
  const stepHasChanges = Boolean(
    activeStep && activeStep.diffStatus !== "unchanged"
  );

  // Overlays available at THIS exact depth & region (only layers with content > 0)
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

  // Main journeys ("Start here" rows inside Step 1 when at L0)
  const journeyRoots = useMemo(() => {
    const roots = scenarios.filter(
      (sc) => !sc.parentFlowId && (sc.calledFrom?.length ?? 0) === 0
    );
    const list =
      roots.length > 0 ? roots : scenarios.filter((s) => !s.parentFlowId);
    return list.slice(0, 4);
  }, [scenarios]);

  const stairs: Array<{
    depth: StrataDepthLevel;
    roleLabel: string;
    placeName: string;
    isHint: boolean;
    reachable: boolean;
    hasChanges: boolean;
    explanation: string;
  }> = [
    {
      depth: 0,
      roleLabel: "The whole system",
      placeName: sanitizePlainTextLabel(repoName) || "Repository",
      isHint: false,
      reachable: true,
      hasChanges: systemHasChanges,
      explanation:
        "Your entire project from above — each card on the map is one real end-to-end journey."
    },
    {
      depth: 1,
      roleLabel: "One journey through it",
      placeName:
        effectiveDepth >= 1 && activeFlow
          ? sanitizePlainTextLabel(activeFlow.title)
          : "Choose a journey below or zoom in to dig",
      isHint: effectiveDepth < 1 || !activeFlow,
      reachable: Boolean(activeFlow),
      hasChanges: flowHasChanges,
      explanation:
        "A journey is everything that happens from a trigger (a click, a request, a command) to its outcome."
    },
    {
      depth: 2,
      roleLabel: "How one step is built",
      placeName:
        effectiveDepth >= 2 && activeStep
          ? sanitizePlainTextLabel(activeStep.title)
          : "Dig into a step to see its parts & rules",
      isHint: effectiveDepth < 2 || !activeStep,
      reachable: Boolean(activeFlow && activeStep),
      hasChanges: stepHasChanges,
      explanation:
        "Shows the internal building blocks, guard rules, and data contracts inside one step."
    },
    {
      depth: 3,
      roleLabel: "The actual code",
      placeName:
        effectiveDepth >= 3 && activeStep
          ? activeStep.filePath.split("/").pop() || activeStep.filePath
          : "Open a step to inspect its code",
      isHint: effectiveDepth < 3 || !activeStep,
      reachable: Boolean(activeFlow && activeStep),
      hasChanges: stepHasChanges,
      explanation:
        "The exact source lines and unified Git diff implementing this step."
    }
  ];

  const currentStair = stairs[effectiveDepth] ?? stairs[0]!;
  const hoveredStep =
    hoveredDepth !== null
      ? stairs.find((s) => s.depth === hoveredDepth) ?? null
      : null;

  return (
    <div
      className={`fl-strata-dock is-topleft ${
        isExpanded ? "is-expanded" : "is-collapsed"
      }`}
      data-testid="strata-navigator"
      onMouseEnter={() => setHoveredOpen(true)}
      onMouseLeave={() => {
        setHoveredOpen(false);
        setHoveredDepth(null);
      }}
    >
      {/* Collapsed Mini Isometric Glass Stack + Current Place Name (Always Mounted!) */}
      <button
        type="button"
        className="fl-strata-mini-pill fl-glass-surface"
        data-testid="layers-button"
        onClick={() => setPinnedOpen((v) => !v)}
        aria-expanded={isExpanded}
        title={`${currentStair.roleLabel}: ${currentStair.placeName} — hover or click to navigate depths & overlays`}
      >
        <MiniIsometricGlassStairs
          activeDepth={effectiveDepth}
          hasActiveOverlay={activeOverlays.length > 0}
        />

        <div className="fl-strata-mini-copy">
          <div className="fl-strata-mini-eyebrow">
            <span>Where you are</span>
            <span
              className="fl-strata-mole-inline"
              data-testid={!isExpanded ? "strata-here-marker" : undefined}
              data-current-depth={!isExpanded ? effectiveDepth : undefined}
            >
              · {currentStair.roleLabel}
            </span>
          </div>
          <strong className="fl-strata-mini-place">
            {currentStair.placeName}
          </strong>
        </div>

        <span className="fl-strata-mini-chevron" aria-hidden="true">
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </span>
      </button>

      {/* Expanded True 3D Isometric Glass Staircase + Inline Step Overlays + "Start here" Rows */}
      {isExpanded && (
        <div
          className="fl-strata-expanded-panel fl-glass-surface"
          data-testid="map-layers-popover"
          role="region"
          aria-label="Where you are navigator"
        >
          <div className="fl-strata-header">
            <span className="fl-strata-heading">Where you are</span>
            <div className="fl-strata-header-actions">
              <button
                type="button"
                className="fl-strata-help-btn"
                onClick={() => setCoachOpen((v) => !v)}
                title="How this staircase works"
                aria-label="How this map works"
              >
                <HelpCircle size={12} />
              </button>
              {pinnedOpen && (
                <button
                  type="button"
                  className="fl-strata-help-btn"
                  onClick={() => {
                    setPinnedOpen(false);
                    setHoveredOpen(false);
                  }}
                  aria-label="Close navigation panel"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div
            className="fl-strata-staircase is-iso-3d"
            role="navigation"
            aria-label="Depth staircase"
          >
            {stairs.map((stair) => {
              const isHere = effectiveDepth === stair.depth;
              const isDeeper = stair.depth > effectiveDepth;
              const isNextDigStep = stair.depth === effectiveDepth + 1;

              return (
                <div
                  key={stair.depth}
                  className={`fl-iso-stair-group is-depth-${stair.depth}`}
                  style={{ paddingInlineStart: `${stair.depth * 14}px` }}
                >
                  {stair.depth > 0 && (
                    <span className="fl-stair-connector" aria-hidden="true" />
                  )}

                  {/* 3D Isometric Glass Step Box (Top Tread + Front Riser + Side Bevel) */}
                  <div
                    className={[
                      "fl-iso-glass-step",
                      `is-stratum-${stair.depth}`,
                      isHere ? "is-here" : "",
                      isDeeper ? "is-deeper" : "is-above"
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onMouseEnter={() => setHoveredDepth(stair.depth)}
                    onMouseLeave={() =>
                      setHoveredDepth((curr) =>
                        curr === stair.depth ? null : curr
                      )
                    }
                  >
                    {/* Thin Matching Glass Overlay Sheets Resting on the Current Step */}
                    {isHere && activeOverlays.length > 0 && (
                      <div
                        className="fl-iso-step-overlay-sheets"
                        aria-hidden="true"
                      >
                        {activeOverlays.slice(0, 3).map((ov, idx) => (
                          <span
                            key={ov.id}
                            className={`fl-iso-thin-sheet is-${ov.style.tint}`}
                            style={{
                              transform: `translate3d(${idx * 3}px, ${
                                -3 - idx * 2
                              }px, 0)`
                            }}
                          />
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!stair.reachable}
                      data-testid={`strata-slab-${stair.depth}`}
                      className="fl-iso-step-main-btn"
                      onClick={() => onJumpToDepth(stair.depth)}
                      title={`${stair.roleLabel}: ${stair.placeName}`}
                    >
                      <div className="fl-strata-slab-top">
                        <span className="fl-strata-role">
                          {stair.roleLabel}
                        </span>

                        <div className="fl-strata-step-indicators">
                          {!isHere && stair.hasChanges && (
                            <span
                              className="fl-stair-change-dot"
                              data-testid={`strata-change-dot-${stair.depth}`}
                              title="Changes exist at this depth"
                            />
                          )}
                          {isHere && (
                            <span
                              className="fl-strata-mole-here"
                              data-testid="strata-here-marker"
                              data-current-depth={stair.depth}
                            >
                              <MoleHereIcon />
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`fl-strata-place ${
                          stair.isHint ? "is-hint" : ""
                        }`}
                        title={stair.placeName}
                      >
                        {stair.placeName}
                      </span>
                    </button>

                    {/* Attached to the CURRENT Step: Glass-Sheet Toggles for This Exact Depth & Region! */}
                    {isHere && availableOverlays.length > 0 && (
                      <div className="fl-step-inline-overlays">
                        <div className="fl-step-overlay-pills">
                          {availableOverlays.map((ov) => {
                            const isOn =
                              layerState.visibleById[ov.kind] ??
                              layerState.visibleById[ov.id] ??
                              ov.defaultVisible;
                            const label =
                              SHORT_OVERLAY_LABELS[ov.kind] || ov.title;
                            return (
                              <button
                                key={ov.id}
                                type="button"
                                role="switch"
                                aria-checked={isOn}
                                data-testid={`layer-toggle-${ov.kind}`}
                                className={`fl-step-overlay-chip is-${
                                  ov.style.tint
                                } ${isOn ? "is-on" : ""}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleLayerKind(ov.kind);
                                }}
                                title={ov.subtitle}
                              >
                                <span
                                  className={`fl-chip-dot is-${ov.style.tint}`}
                                />
                                <span>{label}</span>
                                <span className="fl-chip-count">
                                  {ov.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Inline Opacity / Compare-vs-Base / Run Planned Controls when Change or Planned is ON */}
                        {activeOverlays.map((ov) => {
                          if (ov.kind !== "change" && ov.kind !== "planned") {
                            return null;
                          }
                          const opacity =
                            layerState.opacityById[ov.kind] ??
                            layerState.opacityById[ov.id] ??
                            ov.defaultOpacity;
                          return (
                            <div
                              key={`ctrl-${ov.id}`}
                              className="fl-step-overlay-subctrl"
                            >
                              <label className="fl-layer-opacity-row">
                                <span>{SHORT_OVERLAY_LABELS[ov.kind]} glass</span>
                                <input
                                  type="range"
                                  min={20}
                                  max={100}
                                  value={Math.round(opacity * 100)}
                                  onChange={(e) =>
                                    onChangeLayerOpacity(
                                      ov.kind,
                                      Number(e.target.value) / 100
                                    )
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
                                  onClick={() =>
                                    onSetPeekingBase(!layerState.peekingBase)
                                  }
                                >
                                  <Eye size={11} />
                                  <span>
                                    {layerState.peekingBase
                                      ? "Peeking base"
                                      : "Compare vs Base"}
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
                    )}

                    {/* Attached to the NEXT Step (`effectiveDepth + 1`): "Start here" / Key Step Rows! */}
                    {isNextDigStep && stair.depth === 1 && journeyRoots.length > 0 && (
                      <div
                        className="fl-step-dig-list"
                        data-testid="start-here-list"
                      >
                        <span className="fl-step-dig-caption">Start here:</span>
                        {journeyRoots.map((jr) => (
                          <button
                            key={jr.id}
                            type="button"
                            data-testid="start-here-chip"
                            className="fl-step-dig-row"
                            onClick={() => onSelectFlow(jr.id)}
                            title={sanitizePlainTextLabel(jr.title)}
                          >
                            <span className="fl-step-dig-row-title">
                              {sanitizePlainTextLabel(jr.title)}
                            </span>
                            <ArrowRight size={11} />
                          </button>
                        ))}
                      </div>
                    )}

                    {isNextDigStep &&
                      stair.depth === 2 &&
                      activeFlow &&
                      activeFlow.steps.length > 0 && (
                        <div className="fl-step-dig-list">
                          <span className="fl-step-dig-caption">
                            Steps in this journey:
                          </span>
                          {activeFlow.steps.slice(0, 4).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              data-testid="flow-step-row"
                              className="fl-step-dig-row"
                              onClick={() =>
                                onToggleStepDesign(activeFlow.id, st.id)
                              }
                              title={sanitizePlainTextLabel(st.title)}
                            >
                              <span className="fl-step-dig-row-title">
                                {String(st.order).padStart(2, "0")} ·{" "}
                                {sanitizePlainTextLabel(st.title)}
                              </span>
                              <ArrowRight size={11} />
                            </button>
                          ))}
                        </div>
                      )}

                    {isNextDigStep &&
                      stair.depth === 3 &&
                      activeFlow &&
                      activeStep && (
                        <div className="fl-step-dig-list">
                          <button
                            type="button"
                            data-testid="dig-code-row"
                            className="fl-step-dig-row"
                            onClick={() =>
                              onOpenStepCode(activeFlow.id, activeStep.id)
                            }
                          >
                            <span className="fl-step-dig-row-title">
                              Open{" "}
                              {activeStep.filePath.split("/").pop() || "source"}
                            </span>
                            <ArrowRight size={11} />
                          </button>
                        </div>
                      )}

                    {/* True 3D Isometric Front Riser & Right Side Bevel Faces */}
                    <span className="fl-iso-riser" aria-hidden="true" />
                    <span className="fl-iso-bevel-right" aria-hidden="true" />
                  </div>
                </div>
              );
            })}
          </div>

          {hoveredStep && (
            <div
              className="fl-strata-hover-inline"
              data-testid="strata-hover-explanation"
              role="status"
            >
              <strong>{hoveredStep.roleLabel}:</strong>{" "}
              {hoveredStep.explanation}
            </div>
          )}
        </div>
      )}

      {/* Dismissible First-Visit 3-Step Glass Coach Card Pointing to Top-Left */}
      {coachOpen && (
        <div
          className="fl-coach-glass-card fl-glass-surface"
          data-testid="coach-overlay"
          role="dialog"
          aria-label="How this map works"
        >
          <div className="fl-coach-header">
            <strong>How to explore your code</strong>
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={dismissCoach}
              aria-label="Dismiss guide"
            >
              <X size={13} />
            </button>
          </div>
          <ol className="fl-coach-steps">
            <li>
              <span className="fl-coach-num">1</span>
              <div>
                <strong>Your whole system from above</strong> — each card is a
                real end-to-end journey.
              </div>
            </li>
            <li>
              <span className="fl-coach-num">2</span>
              <div>
                <strong>Dig down the glass stairs</strong> — hover{" "}
                <em>Where you are</em> above or zoom into any card to explore a
                journey, its steps, and its code.
              </div>
            </li>
            <li>
              <span className="fl-coach-num">3</span>
              <div>
                <strong>Float glass sheets on any step</strong> — toggle{" "}
                <em>Changes</em> or <em>Improvements</em> right on your current
                step.
              </div>
            </li>
          </ol>
          <button
            type="button"
            className="fl-coach-gotit-btn"
            data-testid="coach-dismiss-btn"
            onClick={dismissCoach}
          >
            Got it
          </button>
        </div>
      )}
    </div>
  );
}
