import { useEffect, useRef, type RefObject } from "react";
import { useChromeSafeInsets, type ChromeSafeInsets } from "../chromeSafeZone";
import { sanitizePlainTextLabel } from "../layout";
import type { FlowScenario } from "../types";

const MAX_NEIGHBOURS = 3;
const CLEARANCE = 10;
const SCAN_STEP = 8;
const REPLACE_THROTTLE_MS = 90;

/** Everything on the map a neighbour pill must stay clear of. */
const MAP_NODE_SELECTOR = [
  "[data-flow-region-id]",
  "[data-expanded-container-id]",
  ".fl-step-card",
  ".fl-world-system-banner",
  "[data-unreached-group]",
  "[data-testid='map-improvement-marker']",
  "[data-testid='inside-container-banner']",
  "[data-testid='change-layer-callout']"
].join(", ");

/** Floating chrome, which lives outside the map element. */
const CHROME_SELECTOR = [
  "[data-testid^='chrome-']",
  "[data-testid='strata-navigator']",
  "[data-testid='layers-button']",
  "[data-testid='map-layers-popover']",
  "[data-testid='coach-overlay']",
  ".fl-code-sheet-panel"
].join(", ");

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface NeighbourPillsProps {
  scenarios: FlowScenario[];
  expandedFlowIds: ReadonlySet<string>;
  viewportRef: RefObject<HTMLElement | null>;
  onDiveIntoFlow: (flowId: string) => void;
}

/**
 * "Neighbouring" journeys shown at the edge of the screen while dived into a flow.
 * Each pill is placed only in free space: inside the chrome safe zone and clear of every
 * card, the current level's bounds and the chrome. A pill with no free spot is hidden.
 * Placement is re-run (throttled) whenever the map or chrome moves.
 */
export function NeighbourPills({
  scenarios,
  expandedFlowIds,
  viewportRef,
  onDiveIntoFlow
}: NeighbourPillsProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const insets = useChromeSafeInsets();
  const neighbours = scenarios
    .filter((s) => !s.parentFlowId && !expandedFlowIds.has(s.id))
    .slice(0, MAX_NEIGHBOURS);
  const neighbourKey = neighbours.map((n) => n.id).join("|");

  useEffect(() => {
    const layer = layerRef.current;
    const viewport = viewportRef.current;
    if (!layer || !viewport) return;

    let timer: number | undefined;
    let frame: number | undefined;
    let lastRun = 0;
    const run = () => {
      timer = undefined;
      frame = undefined;
      lastRun = performance.now();
      placeNeighbourPills(layer, viewport, insets);
    };
    const schedule = () => {
      if (timer !== undefined || frame !== undefined) return;
      const wait = Math.max(0, lastRun + REPLACE_THROTTLE_MS - performance.now());
      timer = window.setTimeout(() => {
        timer = undefined;
        frame = window.requestAnimationFrame(run);
      }, wait);
    };

    const observer = new MutationObserver((records) => {
      if (records.some((r) => !layer.contains(r.target))) schedule();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["style", "class", "data-active"]
    });
    window.addEventListener("resize", schedule);
    run();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      if (timer !== undefined) window.clearTimeout(timer);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [insets, neighbourKey, viewportRef]);

  return (
    <div
      ref={layerRef}
      className="fl-peripheral-neighbors"
      aria-label="Neighbouring journeys"
    >
      {neighbours.map((nb) => (
        <button
          key={nb.id}
          type="button"
          data-testid="peripheral-neighbor"
          data-placed="0"
          className="fl-peripheral-neighbor-pill"
          onClick={() => onDiveIntoFlow(nb.id)}
          title={`Fly to neighbouring journey: ${sanitizePlainTextLabel(nb.title)}`}
        >
          <span className="fl-neighbor-eyebrow">Neighbouring</span>
          <span className="fl-neighbor-title">{sanitizePlainTextLabel(nb.title)}</span>
        </button>
      ))}
    </div>
  );
}

function placeNeighbourPills(
  layer: HTMLElement,
  viewport: HTMLElement,
  insets: ChromeSafeInsets
): void {
  const pills = Array.from(layer.querySelectorAll<HTMLElement>(".fl-peripheral-neighbor-pill"));
  if (pills.length === 0) return;

  const origin = layer.getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  const safe: Box = {
    left: view.left + insets.left,
    top: view.top + insets.top,
    right: view.right - insets.right,
    bottom: view.bottom - insets.bottom
  };

  const obstacles: Box[] = [];
  const collect = (el: Element) => {
    if (layer.contains(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    if (r.right <= safe.left || r.left >= safe.right || r.bottom <= safe.top || r.top >= safe.bottom) {
      return;
    }
    obstacles.push(grow(r, CLEARANCE));
  };
  viewport.querySelectorAll(MAP_NODE_SELECTOR).forEach(collect);
  document.querySelectorAll(CHROME_SELECTOR).forEach(collect);

  for (const pill of pills) {
    const width = pill.offsetWidth;
    const height = pill.offsetHeight;
    const spot = findFreeSpot(safe, width, height, obstacles);
    if (!spot) {
      setPlacement(pill, null);
      continue;
    }
    setPlacement(pill, { left: spot.left - origin.left, top: spot.top - origin.top });
    obstacles.push(grow({ ...spot, right: spot.left + width, bottom: spot.top + height }, CLEARANCE));
  }
}

/** Scans the four edges of the safe area (right, left, bottom, top), middle first. */
function findFreeSpot(
  safe: Box,
  width: number,
  height: number,
  obstacles: Box[]
): { left: number; top: number } | null {
  const minX = safe.left + CLEARANCE;
  const maxX = safe.right - CLEARANCE - width;
  const minY = safe.top + CLEARANCE;
  const maxY = safe.bottom - CLEARANCE - height;
  if (maxX < minX || maxY < minY) return null;

  const isFree = (left: number, top: number) => {
    const box: Box = { left, top, right: left + width, bottom: top + height };
    return !obstacles.some((o) => intersects(box, o));
  };

  for (const left of [maxX, minX]) {
    for (const top of middleOut(minY, maxY)) {
      if (isFree(left, top)) return { left, top };
    }
  }
  for (const top of [maxY, minY]) {
    for (const left of middleOut(minX, maxX)) {
      if (isFree(left, top)) return { left, top };
    }
  }
  return null;
}

function middleOut(min: number, max: number): number[] {
  const mid = (min + max) / 2;
  const values = [mid];
  for (let d = SCAN_STEP; mid - d >= min || mid + d <= max; d += SCAN_STEP) {
    if (mid + d <= max) values.push(mid + d);
    if (mid - d >= min) values.push(mid - d);
  }
  return values.map(Math.round);
}

function setPlacement(pill: HTMLElement, spot: { left: number; top: number } | null): void {
  if (!spot) {
    if (pill.dataset.placed !== "0") pill.dataset.placed = "0";
    return;
  }
  const left = `${spot.left}px`;
  const top = `${spot.top}px`;
  if (pill.style.left !== left) pill.style.left = left;
  if (pill.style.top !== top) pill.style.top = top;
  if (pill.dataset.placed !== "1") pill.dataset.placed = "1";
}

function grow(r: Box, by: number): Box {
  return { left: r.left - by, top: r.top - by, right: r.right + by, bottom: r.bottom + by };
}

function intersects(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
