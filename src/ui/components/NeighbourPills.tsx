import { useEffect, useRef, type RefObject } from "react";
import { useChromeSafeInsets, type ChromeSafeInsets } from "../chromeSafeZone";
import { useT } from "../i18n";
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
  "[data-testid='change-layer-callout']",
  "[data-testid='arch-layer'][data-open='false']",
  ".fl-arch-open-head",
  "[data-testid='arch-flow-chip']",
  "[data-testid='arch-flow-more']",
  "[data-testid='arch-module']",
  "[data-testid='arch-entry-source']",
  "[data-testid='arch-entry-marker']",
  "[data-testid='arch-call-why']"
].join(", ");

/** Floating chrome, which lives outside the map element. */
const CHROME_SELECTOR = [
  "[data-testid^='chrome-']",
  "[data-testid='strata-navigator']",
  "[data-testid='layers-button']",
  "[data-testid='map-layers-popover']",
  "[data-testid='coach-overlay']",
  "[data-testid='run-strip']",
  "[data-testid='draft-popover']",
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

/** One place next to the one you are in, shown as a pill at the edge of the screen. */
export interface NeighbourPillItem {
  id: string;
  title: string;
  /** Short word above the title, e.g. how the neighbour relates to where you are. */
  eyebrow: string;
  tooltip: string;
}

/** Neighbouring journeys while dived into a flow on the flow map. */
export function NeighbourPills({
  scenarios,
  expandedFlowIds,
  viewportRef,
  onDiveIntoFlow
}: NeighbourPillsProps) {
  const t = useT();
  const items = scenarios
    .filter((s) => !s.parentFlowId && !expandedFlowIds.has(s.id))
    .slice(0, MAX_NEIGHBOURS)
    .map((s) => {
      const title = sanitizePlainTextLabel(s.title);
      return {
        id: s.id,
        title,
        eyebrow: t("worldMap.neighbours.eyebrow"),
        tooltip: t("worldMap.neighbours.tooltip", { title })
      };
    });
  return (
    <NeighbourPillList
      items={items}
      viewportRef={viewportRef}
      onPick={onDiveIntoFlow}
      ariaLabel={t("worldMap.neighbours.ariaLabel")}
    />
  );
}

/**
 * Pills for the places next to where you are, at the edge of the screen while dived.
 * Each pill is placed only in free space: inside the chrome safe zone and clear of every
 * card, the current level's bounds and the chrome. A pill with no free spot is hidden.
 * Placement is re-run (throttled) whenever the map or chrome moves.
 */
export function NeighbourPillList({
  items,
  viewportRef,
  onPick,
  ariaLabel
}: {
  items: NeighbourPillItem[];
  viewportRef: RefObject<HTMLElement | null>;
  onPick: (id: string) => void;
  ariaLabel: string;
}) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const insets = useChromeSafeInsets();
  const neighbourKey = items.map((n) => n.id).join("|");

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
      aria-label={ariaLabel}
    >
      {items.map((nb) => (
        <button
          key={nb.id}
          type="button"
          data-testid="peripheral-neighbor"
          data-neighbour-id={nb.id}
          data-placed="0"
          className="fl-peripheral-neighbor-pill"
          onClick={() => onPick(nb.id)}
          title={nb.tooltip}
        >
          <span className="fl-neighbor-eyebrow">{nb.eyebrow}</span>
          <span className="fl-neighbor-title" dir="auto">{nb.title}</span>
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
