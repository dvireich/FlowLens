import type { ChromeSafeInsets } from "./chromeSafeZone";
import type { Rect } from "./contextCard";
import type { RunSimulation, RunSimulationStep } from "./types";

/** What the map shows for a walkthrough: the journey, its numbered steps and the step on now. */
export interface MapWalkMarks {
  flowId: string;
  /** The card the active step sits in at the level on screen; null when it is not on the map. */
  activeLayerId: string | null;
  /** Step numbers (1-based) on each card of the level on screen. */
  numbersByLayer: Record<string, number[]>;
}

/** Where the camera goes for a step: the level to show and the card that holds the step. */
export interface WalkStepPlace {
  focusPath: string[];
  layerId: string;
}

/**
 * The place of a step on the map. A step inside a top-level layer with sub-layers is shown from
 * inside that layer, on the sub-layer it runs in; otherwise on its top-level card. Null when the
 * step's code sits in no layer on the map.
 */
export function placeOfStep(step: RunSimulationStep, knownLayer: (id: string) => boolean): WalkStepPlace | null {
  const [top, inner] = step.layerPath;
  if (!top || !knownLayer(top)) return null;
  if (inner && knownLayer(inner)) return { focusPath: [top], layerId: inner };
  return { focusPath: [], layerId: top };
}

/** The steps of a run numbered on the cards of one level (`focusPath`). */
export function numberStepsOnLevel(
  simulation: RunSimulation,
  focusPath: readonly string[],
  knownLayer: (id: string) => boolean
): Record<string, number[]> {
  const depth = focusPath.length;
  // No prototype: a layer may be called anything, "constructor" included.
  const numbers: Record<string, number[]> = Object.create(null);
  simulation.steps.forEach((step, i) => {
    if (focusPath.some((id, k) => step.layerPath[k] !== id)) return;
    const card = step.layerPath[depth];
    if (!card || !knownLayer(card)) return;
    (numbers[card] ??= []).push(i + 1);
  });
  return numbers;
}

/** "3", "2–4" or "1, 5" for the step numbers on one card. */
export function formatStepNumbers(numbers: readonly number[]): string {
  if (numbers.length === 0) return "";
  const sorted = [...numbers].sort((a, b) => a - b);
  const contiguous = sorted.every((n, i) => i === 0 || n === sorted[i - 1]! + 1);
  if (sorted.length === 1) return String(sorted[0]);
  if (contiguous) return `${sorted[0]}–${sorted[sorted.length - 1]}`;
  return sorted.length <= 3 ? sorted.join(", ") : `${sorted[0]}, ${sorted[1]}…`;
}

/** Most data fragments the "data now" line shows; older ones fold into a leading ellipsis. */
const DATA_TRAIL_LENGTH = 4;

/** What the run carries after `index` steps: the fragments gathered so far, the newest last. */
export function dataTrail(simulation: RunSimulation, index: number): { items: string[]; earlier: boolean; fresh: number } {
  const all = simulation.steps.slice(0, index + 1).flatMap((s) => s.dataAdded);
  const fresh = simulation.steps[index]?.dataAdded.length ?? 0;
  const items = all.slice(-DATA_TRAIL_LENGTH);
  return { items, earlier: all.length > items.length, fresh: Math.min(fresh, items.length) };
}

/** How long auto-play stays on a step: long enough to read it, never rushed. */
export function autoPlayDelayMs(step: RunSimulationStep | undefined): number {
  const chars = (step?.narration.length ?? 0) + (step?.branch?.length ?? 0);
  return Math.min(10_000, Math.max(4200, 1800 + chars * 45));
}

export interface WalkBubblePlacement {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  dock: WalkDock;
  /** Side dock: where the tail points at the active card, from the bubble's top; null without an anchor. */
  tailY: number | null;
  /** Bottom dock: where the tail points up at the active card, from the bubble's left; null without one. */
  tailX: number | null;
}

/** Beside the map on a wide screen; above the bottom bar on a narrow one, so the map keeps its width. */
export type WalkDock = "side" | "bottom";

/** Narrower than this, the bubble docks above the bottom bar. */
export const WALK_BOTTOM_DOCK_MAX_WIDTH = 960;

export function walkDockFor(viewportWidth: number): WalkDock {
  return viewportWidth < WALK_BOTTOM_DOCK_MAX_WIDTH ? "bottom" : "side";
}

/** The band the bottom-docked bubble reserves: enough for a step, never most of the screen. */
export function walkBottomBand(viewportHeight: number): number {
  return Math.round(Math.max(250, Math.min(330, viewportHeight * 0.36)));
}

const TAIL_INSET = 22;
/** The tail sits this far below the bubble's top when the bubble is free to line up with the card. */
const TAIL_PREFERRED_Y = 40;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/**
 * The walkthrough bubble docks in the band it reserved: at the inline end of the map on a wide
 * screen, sliding along that band to sit level with the active card, or above the bottom bar on a
 * narrow one. Its tail points at the active card. It never leaves the band between the top row and
 * the bottom bar.
 */
export function placeWalkBubble(params: {
  viewportWidth: number;
  viewportHeight: number;
  /** The insets without the bubble's own band. */
  insets: ChromeSafeInsets;
  /** The width for the side dock; the bottom dock spans the free width. */
  width: number;
  height: number;
  bottomLimit?: number;
  anchor: Rect | null;
  side: "left" | "right";
  dock: WalkDock;
}): WalkBubblePlacement {
  const { insets, anchor, side, dock } = params;
  const top = insets.top;
  const bottom = Math.min(params.viewportHeight - insets.bottom, params.bottomLimit ?? Number.POSITIVE_INFINITY);
  if (dock === "bottom") {
    const width = Math.max(0, params.viewportWidth - insets.left - insets.right);
    const maxHeight = Math.max(0, Math.min(walkBottomBand(params.viewportHeight), bottom - top));
    const height = Math.min(params.height, maxHeight);
    const left = insets.left;
    const tailX = anchor ? Math.round(clamp(anchor.x + anchor.width / 2 - left, TAIL_INSET, width - TAIL_INSET)) : null;
    return { left, top: Math.round(bottom - height), width, maxHeight, dock, tailY: null, tailX };
  }
  const maxHeight = Math.max(0, bottom - top);
  const height = Math.min(params.height, maxHeight);
  const left = side === "right" ? params.viewportWidth - insets.right - params.width : insets.left;
  const base = { left, width: params.width, dock, tailX: null };
  if (!anchor) return { ...base, top, maxHeight, tailY: null };
  const anchorY = anchor.y + anchor.height / 2;
  const placedTop = Math.round(clamp(anchorY - TAIL_PREFERRED_Y, top, bottom - height));
  const tailY = Math.round(clamp(anchorY - placedTop, TAIL_INSET, height - TAIL_INSET));
  return { ...base, top: placedTop, maxHeight: bottom - placedTop, tailY };
}
