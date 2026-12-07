import { useState } from "react";
import { Eye, Layers, Rocket, X } from "lucide-react";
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
  currentDepth: StrataDepthLevel;
  activeFlow: FlowScenario | null;
  activeStep: ScenarioStep | null;
  codeOpen: boolean;
  layers: MapLayer[];
  layerState: LayerVisibilityState;
  applyingAgent: boolean;
  onJumpToDepth: (depth: StrataDepthLevel) => void;
  onToggleLayer: (layerId: string) => void;
  onChangeLayerOpacity: (layerId: string, opacity: number) => void;
  onSetPeekingBase: (peeking: boolean) => void;
  onExecutePlannedChanges: (mode: "pr" | "local") => void;
}

export function StrataNavigator({
  repoName,
  currentDepth,
  activeFlow,
  activeStep,
  codeOpen,
  layers,
  layerState,
  applyingAgent,
  onJumpToDepth,
  onToggleLayer,
  onChangeLayerOpacity,
  onSetPeekingBase,
  onExecutePlannedChanges
}: StrataNavigatorProps) {
  const [layersPopoverOpen, setLayersPopoverOpen] = useState(false);

  const activeLayers = layers.filter(
    (l) => layerState.visibleById[l.id] ?? l.defaultVisible
  );
  const hasAvailableDiff = layers.some(
    (l) => l.kind === "change" && l.count > 0
  );

  const slabs: Array<{
    depth: StrataDepthLevel;
    tierLabel: string;
    placeName: string;
    reachable: boolean;
  }> = [
    {
      depth: 0,
      tierLabel: "System",
      placeName: repoName,
      reachable: true
    },
    {
      depth: 1,
      tierLabel: "Flow",
      placeName: activeFlow
        ? sanitizePlainTextLabel(activeFlow.title)
        : "Dive into flow",
      reachable: Boolean(activeFlow)
    },
    {
      depth: 2,
      tierLabel: "Design",
      placeName: activeStep
        ? sanitizePlainTextLabel(activeStep.title)
        : "Rules & contracts",
      reachable: Boolean(activeFlow && activeStep)
    },
    {
      depth: 3,
      tierLabel: "Code",
      placeName: activeStep
        ? activeStep.filePath.split("/").pop() || activeStep.filePath
        : "Source & diff",
      reachable: Boolean(activeFlow && activeStep)
    }
  ];

  const effectiveDepth: StrataDepthLevel = codeOpen ? 3 : currentDepth;

  return (
    <div className="fl-strata-dock" data-testid="strata-navigator">
      {/* Compact Layers Stack Popover */}
      {layersPopoverOpen && (
        <div
          className="fl-layers-stack-popover"
          data-testid="map-layers-popover"
          role="dialog"
          aria-label="Map Layers Stack"
        >
          <div className="fl-layers-popover-header">
            <div className="fl-layers-popover-title">
              <Layers size={14} className="is-violet-icon" />
              <span>Map Layers</span>
            </div>
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={() => setLayersPopoverOpen(false)}
              aria-label="Close layers panel"
            >
              <X size={14} />
            </button>
          </div>

          <div className="fl-layers-list">
            {/* Anchored Base Map Layer */}
            <div className="fl-layer-row is-base">
              <span className="fl-layer-swatch is-slate" />
              <div className="fl-layer-copy">
                <strong>Base System Map</strong>
                <span>Core flows, steps &amp; architecture</span>
              </div>
              <span className="fl-layer-locked-tag">Base</span>
            </div>

            {layers.map((layer) => {
              const isOn =
                layerState.visibleById[layer.id] ?? layer.defaultVisible;
              const opacity =
                layerState.opacityById[layer.id] ?? layer.defaultOpacity;

              return (
                <div
                  key={layer.id}
                  className={`fl-layer-card ${isOn ? "is-active" : ""}`}
                  data-layer-id={layer.id}
                  data-layer-kind={layer.kind}
                >
                  <div
                    className="fl-layer-row"
                    onClick={() => onToggleLayer(layer.id)}
                  >
                    <span className={`fl-layer-swatch is-${layer.style.tint}`} />
                    <div className="fl-layer-copy">
                      <div className="fl-layer-title-line">
                        <strong>{layer.title}</strong>
                        <span
                          className={`fl-layer-count-pill is-${layer.style.tint}`}
                        >
                          {layer.count}
                        </span>
                      </div>
                      <span>{layer.subtitle}</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      data-testid={`layer-toggle-${layer.kind}`}
                      aria-checked={isOn}
                      aria-label={`Toggle ${layer.title}`}
                      className={`fl-lux-switch ${isOn ? "is-on" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLayer(layer.id);
                      }}
                    >
                      <span className="fl-lux-switch-thumb" />
                    </button>
                  </div>

                  {isOn && (layer.kind === "change" || layer.kind === "planned") && (
                    <div className="fl-layer-controls-sub">
                      <label className="fl-layer-opacity-row">
                        <span>Sheet opacity</span>
                        <input
                          type="range"
                          min={15}
                          max={100}
                          value={Math.round(opacity * 100)}
                          onChange={(e) =>
                            onChangeLayerOpacity(
                              layer.id,
                              Number(e.target.value) / 100
                            )
                          }
                          aria-label={`${layer.title} opacity`}
                        />
                        <span>{Math.round(opacity * 100)}%</span>
                      </label>

                      {layer.kind === "change" && layer.count > 0 && (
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
                              ? "Peeking Base Map"
                              : "Compare vs Base"}
                          </span>
                        </button>
                      )}

                      {layer.kind === "planned" && layer.count > 0 && (
                        <button
                          type="button"
                          className="fl-run-planned-btn"
                          disabled={applyingAgent}
                          onClick={() => onExecutePlannedChanges("pr")}
                        >
                          <Rocket size={11} />
                          <span>
                            {applyingAgent
                              ? "Agent Running..."
                              : `Run ${layer.count} Planned → PR`}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Compact Isometric 3D Geological Cross-Section Widget (154px wide) */}
      <div className="fl-strata-widget">
        {/* Thin translucent thematic overlay sheets resting on top of the strata */}
        <button
          type="button"
          className={`fl-strata-layers-cap ${
            layersPopoverOpen ? "is-open" : ""
          }`}
          data-testid="layers-button"
          onClick={() => setLayersPopoverOpen((v) => !v)}
          title="Toggle thematic map layers (Changes, Planned, Improvements, Coverage)"
        >
          <div className="fl-strata-thin-sheets" aria-hidden="true">
            {activeLayers.slice(0, 3).map((l, idx) => (
              <span
                key={l.id}
                className={`fl-thin-overlay-sheet is-${l.style.tint}`}
                style={{
                  transform: `translate3d(${idx * 2}px, ${-idx * 2.5}px, 0)`
                }}
              />
            ))}
          </div>
          <Layers size={12} />
          <span>Layers</span>
          {activeLayers.length === 0 && hasAvailableDiff && (
            <span
              className="fl-layers-available-dot"
              title="Active branch/working changes available to overlay"
            />
          )}
          <span className="fl-strata-layers-badge">{activeLayers.length}</span>
        </button>

        <div
          className="fl-strata-slabs"
          role="navigation"
          aria-label="Depth Strata Navigator"
        >
          {slabs.map((slab) => {
            const isHere = effectiveDepth === slab.depth;
            const isDeeper = slab.depth > effectiveDepth;
            return (
              <button
                key={slab.depth}
                type="button"
                disabled={!slab.reachable}
                data-testid={`strata-slab-${slab.depth}`}
                className={[
                  "fl-strata-slab",
                  `is-stratum-${slab.depth}`,
                  isHere ? "is-here" : "",
                  isDeeper ? "is-deeper" : "is-above"
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => onJumpToDepth(slab.depth)}
                title={`Jump to ${slab.tierLabel}: ${slab.placeName}`}
              >
                <div className="fl-strata-slab-top">
                  <span className="fl-strata-tier">{slab.tierLabel}</span>
                  {isHere && (
                    <span
                      className="fl-strata-here-dot"
                      data-testid="strata-here-marker"
                      data-current-depth={slab.depth}
                    >
                      HERE
                    </span>
                  )}
                </div>
                <span className="fl-strata-place">{slab.placeName}</span>
                <span className="fl-strata-slab-side" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
