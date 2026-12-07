import {
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent
} from "react";
import { Eye, Rocket } from "lucide-react";
import { useT } from "../i18n";
import type { MapLayer } from "../types";
import type { LayerVisibilityState } from "./StrataNavigator";
import "./SheetControlChips.css";

/** Sheets whose glass has controls of its own: how strong it is, and peek / run. */
const CONTROLLED_KINDS = ["change", "planned"] as const;

/** A press shorter than this toggles the peek; a longer one peeks only while held. */
const HOLD_MS = 260;
/** How long the camera must stay still before the chips come back next to their sheets. */
const SETTLE_MS = 140;
const GAP = 6;

/** Floating screen chrome a chip must never cover. */
const CHROME_SELECTOR = [
  "[data-testid^='chrome-']",
  "[data-testid='layers-button']",
  "[data-testid='map-layers-popover']",
  "[data-testid='coach-overlay']",
  "[data-testid='context-card']",
  ".fl-code-sheet-panel",
  "[data-testid='peripheral-neighbor'][data-placed='1']"
].join(", ");

/** Map content a chip should not hide: closed cards, modules, and the sheets' own callouts. */
const MAP_CONTENT_SELECTOR = [
  "[data-testid='arch-layer'][data-open='false']",
  "[data-testid='arch-module']",
  "[data-step-card-id]",
  "[data-testid='arch-flow-chip']",
  "[data-testid='layer-sheet-callout'][data-placed='1']:not([data-under-chrome='1'])",
  ".fl-sheet-callout-badge[data-placed='1']:not([data-under-chrome='1'])",
  "[data-testid='layer-sheet-label'][data-placed='1']:not([data-under-chrome='1'])"
].join(", ");

export interface SheetControlChipsProps {
  /** Overlays of the level you are on. */
  layers: MapLayer[];
  layerState: LayerVisibilityState;
  applyingAgent: boolean;
  onChangeLayerOpacity: (kind: string, opacity: number) => void;
  onSetPeekingBase: (peeking: boolean) => void;
  onExecutePlannedChanges: (mode: "pr" | "local") => void;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function isOn(layer: MapLayer, state: LayerVisibilityState): boolean {
  return state.visibleById[layer.kind] ?? state.visibleById[layer.id] ?? layer.defaultVisible;
}

function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

function hits(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function cssPx(name: string): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}

/** The label of the sheet of this kind, when it is placed on screen and clear of the chrome. */
function sheetLabelOf(kind: string): HTMLElement | null {
  const sheet = document.querySelector<HTMLElement>(
    `[data-testid='layer-sheet'][data-layer-kind='${kind}']`
  );
  const key = sheet?.dataset.layerKey;
  if (!key) return null;
  const label = document.querySelector<HTMLElement>(
    `[data-testid='layer-sheet-floaters'][data-layer-key="${CSS.escape(key)}"] [data-testid='layer-sheet-label']`
  );
  return label && label.dataset.placed === "1" && label.dataset.underChrome !== "1" ? label : null;
}

/**
 * Puts every chip next to its sheet's label, clear of the chrome, the cards and the callouts;
 * with no room there (or no label on screen), it rests in the free corner above the dock.
 * All boxes are read before any position is written.
 */
function placeChips(chips: HTMLElement[], peeking: boolean): void {
  const safe: Rect = {
    left: cssPx("--fl-safe-left"),
    top: cssPx("--fl-safe-top"),
    right: window.innerWidth - cssPx("--fl-safe-right"),
    bottom: window.innerHeight - cssPx("--fl-safe-bottom")
  };
  const blocked = [
    ...Array.from(document.querySelectorAll(CHROME_SELECTOR)),
    ...Array.from(document.querySelectorAll(MAP_CONTENT_SELECTOR))
  ]
    .map(rectOf)
    .filter((r) => r.right > r.left && r.bottom > r.top);
  // Next to its sheet the chip needs no name; resting by the dock it says which glass it is.
  const plans = chips.map((el) => {
    const kind = el.dataset.kind ?? "";
    const label = sheetLabelOf(kind);
    const was = el.dataset.anchor;
    el.dataset.anchor = "sheet";
    const sheetSize = { w: el.offsetWidth, h: el.offsetHeight };
    el.dataset.anchor = "dock";
    const dockSize = { w: el.offsetWidth, h: el.offsetHeight };
    if (was) el.dataset.anchor = was;
    return { el, kind, label: label ? rectOf(label) : null, sheetSize, dockSize };
  });

  const fits = (r: Rect) =>
    r.left >= safe.left &&
    r.top >= safe.top &&
    r.right <= safe.right &&
    r.bottom <= safe.bottom &&
    !blocked.some((b) => hits(r, b));
  const box = (left: number, top: number, w: number, h: number): Rect => ({
    left,
    top,
    right: left + w,
    bottom: top + h
  });

  for (const { el, kind, label, sheetSize, dockSize } of plans) {
    // While peeking, the change glass is lifted away: its chip stays where it was.
    if (!label && peeking && kind === "change" && el.dataset.placed === "1") continue;
    let spot: Rect | null = null;
    let anchor = "dock";
    if (label) {
      const { w, h } = sheetSize;
      const midY = label.top + (label.bottom - label.top - h) / 2;
      const candidates = [
        box(label.right + GAP, midY, w, h),
        box(label.left - GAP - w, midY, w, h),
        box(label.left, label.bottom + GAP, w, h),
        box(label.left, label.top - GAP - h, w, h)
      ];
      spot = candidates.find(fits) ?? null;
      if (spot) anchor = "sheet";
    }
    if (!spot) {
      const { w, h } = dockSize;
      const bottom = safe.bottom - GAP;
      spot =
        [box(safe.left + GAP, bottom - h, w, h), box(safe.right - GAP - w, bottom - h, w, h)].find(
          (r) => !blocked.some((b) => hits(r, b))
        ) ?? box(safe.left + GAP, bottom - h, w, h);
    }
    blocked.push(spot);
    el.style.transform = `translate3d(${Math.round(spot.left)}px, ${Math.round(spot.top)}px, 0)`;
    el.dataset.anchor = anchor;
    el.dataset.placed = "1";
  }
}

/**
 * Small glass chips on the map, one per active change or planned sheet, sitting next to the
 * sheet's label: how strong the glass is, hold (or click) to compare with the base, and run the
 * planned changes. They hide while the camera moves and come back once it settles.
 */
export function SheetControlChips({
  layers,
  layerState,
  applyingAgent,
  onChangeLayerOpacity,
  onSetPeekingBase,
  onExecutePlannedChanges
}: SheetControlChipsProps) {
  const t = useT();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const peekingRef = useRef(layerState.peekingBase);
  peekingRef.current = layerState.peekingBase;
  const press = useRef<{ at: number; wasPeeking: boolean } | null>(null);

  const chips = CONTROLLED_KINDS.flatMap((kind) => {
    const layer = layers.find((l) => l.kind === kind && l.count > 0);
    if (!layer) return [];
    const shown = isOn(layer, layerState) || (kind === "change" && layerState.peekingBase);
    return shown ? [layer] : [];
  });
  const signature = chips.map((l) => l.id).join("|");

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !signature) return;
    let timer: number | undefined;
    let frame: number | undefined;
    const chipEls = () => Array.from(root.querySelectorAll<HTMLElement>("[data-testid^='sheet-controls-']"));
    const place = () => {
      timer = undefined;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        placeChips(chipEls(), peekingRef.current);
        for (const el of chipEls()) delete el.dataset.moving;
      });
    };
    const schedule = (cameraMoved: boolean) => {
      if (cameraMoved && !peekingRef.current) {
        for (const el of chipEls()) if (el.dataset.moving !== "1") el.dataset.moving = "1";
      }
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(place, SETTLE_MS);
    };
    const map = document.querySelector("[data-testid='world-map']");
    const observer = new MutationObserver((records) =>
      schedule(
        records.some(
          (r) => r.attributeName === "style" && (r.target as Element).classList?.contains("fl-world-plane")
        )
      )
    );
    if (map) {
      observer.observe(map, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["style", "data-placed", "data-under-chrome", "data-collapsed"]
      });
    }
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    const onResize = () => schedule(true);
    window.addEventListener("resize", onResize);
    schedule(false);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      if (timer !== undefined) window.clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [signature]);

  const startPeek = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    press.current = { at: performance.now(), wasPeeking: layerState.peekingBase };
    onSetPeekingBase(true);
  };
  const endPeek = (cancelled: boolean) => {
    const started = press.current;
    if (!started) return;
    press.current = null;
    const tapped = !cancelled && performance.now() - started.at < HOLD_MS;
    // A tap toggles; a hold, or letting go off the button, only peeks while held.
    onSetPeekingBase(tapped ? !started.wasPeeking : false);
  };

  if (chips.length === 0) return null;
  return (
    <div ref={rootRef} className="fl-sheet-chips" data-testid="sheet-controls">
      {chips.map((layer) => {
        const opacity =
          layerState.opacityById[layer.kind] ?? layerState.opacityById[layer.id] ?? layer.defaultOpacity;
        const name = t(layer.kind === "change" ? "navigator.overlayShort.change" : "navigator.overlayShort.planned");
        const percent = Math.round(opacity * 100);
        const peeking = layer.kind === "change" && layerState.peekingBase;
        return (
          <div
            key={layer.id}
            className={`fl-sheet-chip is-${layer.style.tint}${peeking ? " is-peeking" : ""}`}
            data-testid={`sheet-controls-${layer.kind}`}
            data-kind={layer.kind}
            data-placed="0"
            role="group"
            aria-label={t("navigator.glassLabel", { name })}
          >
            <span className="fl-sheet-chip-name">{name}</span>
            <input
              type="range"
              className="fl-sheet-chip-range"
              min={20}
              max={100}
              value={Math.round(opacity * 100)}
              onChange={(e) => onChangeLayerOpacity(layer.kind, Number(e.target.value) / 100)}
              aria-label={t("navigator.opacityLabel", { name: layer.title })}
              title={t("navigator.glassStrength", { name, percent })}
              style={{ "--fill": `${((opacity * 100 - 20) / 80) * 100}%` } as CSSProperties}
            />
            <span className="fl-sheet-chip-divider" aria-hidden="true" />
            {layer.kind === "change" ? (
              <button
                type="button"
                className="fl-sheet-chip-btn"
                aria-pressed={peeking}
                aria-label={peeking ? t("navigator.peekingBase") : t("navigator.compareWithBase")}
                title={t("navigator.peekHint")}
                onPointerDown={startPeek}
                onPointerUp={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const inside =
                    e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
                  endPeek(!inside);
                }}
                onPointerCancel={() => endPeek(true)}
                onLostPointerCapture={() => endPeek(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSetPeekingBase(!layerState.peekingBase);
                  }
                }}
              >
                <Eye size={12} />
                <span>{peeking ? t("navigator.peekShort") : t("navigator.compare")}</span>
              </button>
            ) : (
              <button
                type="button"
                className="fl-sheet-chip-btn"
                disabled={applyingAgent}
                onClick={() => onExecutePlannedChanges("pr")}
                title={t("navigator.runPlannedHint", { count: layer.count })}
              >
                <Rocket size={12} />
                <span>
                  {applyingAgent
                    ? t("navigator.agentRunning")
                    : t("navigator.runPlannedShort", { count: layer.count })}
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
