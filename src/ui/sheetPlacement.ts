/**
 * Free-space placement for the floating parts of the glass layer sheets (callouts, labels and
 * their collapsed badges), in world coordinates. The same idea as NeighbourPills: every candidate
 * box is tested against every obstacle (cards, the system banner, earlier placements) grown by a
 * clearance, and the first free one wins. Working in world space means a placement holds for any
 * pan or zoom, so nothing is recomputed per frame.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Spot {
  left: number;
  top: number;
}

export const PLACEMENT_CLEARANCE = 10;
const SCAN_STEP = 8;
/** How far a callout may drift away from its card before it collapses to a badge. */
const MAX_DRIFT = 96;
const DRIFT_STEP = 16;
const LABEL_EDGE_GAP = 4;
const LABEL_INSET = 18;

export function boxOf(rect: { x: number; y: number; width: number; height: number }): Box {
  return { left: rect.x, top: rect.y, right: rect.x + rect.width, bottom: rect.y + rect.height };
}

export function grow(b: Box, by: number): Box {
  return { left: b.left - by, top: b.top - by, right: b.right + by, bottom: b.bottom + by };
}

export function intersects(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function isFree(left: number, top: number, width: number, height: number, obstacles: Box[]): boolean {
  const box: Box = { left, top, right: left + width, bottom: top + height };
  return !obstacles.some((o) => intersects(box, o));
}

/** Positions from the middle of [min, max] outwards, so the most central free spot wins. */
function middleOut(min: number, max: number): number[] {
  if (max < min) return [];
  const mid = (min + max) / 2;
  const values = [mid];
  for (let d = SCAN_STEP; mid - d >= min || mid + d <= max; d += SCAN_STEP) {
    if (mid + d <= max) values.push(mid + d);
    if (mid - d >= min) values.push(mid - d);
  }
  return values.map(Math.round);
}

/** Obstacles that can touch anything placed within `reach` of `around`. */
export function nearbyObstacles(around: Box, reach: number, obstacles: Box[]): Box[] {
  const zone = grow(around, reach);
  return obstacles.filter((o) => intersects(zone, o));
}

/**
 * A free spot for a `width`×`height` box next to `anchor`: above it, then below, right and left,
 * drifting outwards a little at a time. Null when every nearby spot is taken.
 */
export function findSpotAroundAnchor(
  anchor: Box,
  width: number,
  height: number,
  obstacles: Box[]
): Spot | null {
  const near = nearbyObstacles(anchor, MAX_DRIFT + Math.max(width, height) + PLACEMENT_CLEARANCE, obstacles);
  const gap = PLACEMENT_CLEARANCE;
  const alongX = middleOut(anchor.left - width / 2, anchor.right - width / 2);
  const alongY = middleOut(anchor.top - height / 2, anchor.bottom - height / 2);
  for (let drift = 0; drift <= MAX_DRIFT; drift += DRIFT_STEP) {
    const above = anchor.top - gap - height - drift;
    for (const left of alongX) if (isFree(left, above, width, height, near)) return { left, top: above };
    const below = anchor.bottom + gap + drift;
    for (const left of alongX) if (isFree(left, below, width, height, near)) return { left, top: below };
    const right = anchor.right + gap + drift;
    for (const top of alongY) if (isFree(right, top, width, height, near)) return { left: right, top };
    const left = anchor.left - gap - width - drift;
    for (const top of alongY) if (isFree(left, top, width, height, near)) return { left, top };
  }
  return null;
}

/**
 * A free spot for a sheet's label hugging the sheet's edge: just under it, just over it, then
 * tucked inside its bottom or top edge. Scans from the left so labels read like tabs.
 */
export function findSpotOnSheetEdge(
  sheet: Box,
  width: number,
  height: number,
  obstacles: Box[]
): Spot | null {
  const near = nearbyObstacles(sheet, Math.max(width, height) + PLACEMENT_CLEARANCE, obstacles);
  const lefts: number[] = [];
  for (let left = sheet.left + LABEL_INSET; left + width <= sheet.right - LABEL_INSET; left += SCAN_STEP) {
    lefts.push(Math.round(left));
  }
  if (lefts.length === 0) lefts.push(Math.round(sheet.left));
  const rows = [
    sheet.bottom + LABEL_EDGE_GAP,
    sheet.top - LABEL_EDGE_GAP - height,
    sheet.bottom - LABEL_EDGE_GAP - height,
    sheet.top + LABEL_EDGE_GAP
  ];
  for (const top of rows) {
    for (const left of lefts) if (isFree(left, top, width, height, near)) return { left, top };
  }
  const tops = middleOut(sheet.top, sheet.bottom - height);
  for (const left of [sheet.right + LABEL_EDGE_GAP, sheet.left - LABEL_EDGE_GAP - width]) {
    for (const top of tops) if (isFree(left, top, width, height, near)) return { left, top };
  }
  return null;
}

/**
 * Padding for each side of a sheet around its anchors' union, shrunk so the sheet (raised by
 * `lift`) never reaches a card it does not annotate or the system banner.
 */
export function paddingClearOf(
  union: Box,
  pad: number,
  lift: number,
  obstacles: Box[]
): { left: number; top: number; right: number; bottom: number } {
  const room = (gap: number) => Math.max(0, Math.min(pad, gap));
  let top = pad;
  let bottom = pad;
  let left = pad;
  let right = pad;
  for (const o of obstacles) {
    if (intersects(o, union)) continue;
    const overlapsX = o.left < union.right + pad && o.right > union.left - pad;
    const overlapsY = o.top < union.bottom + pad && o.bottom > union.top - pad;
    if (overlapsX && o.bottom <= union.top) top = Math.min(top, room(union.top - o.bottom - LABEL_EDGE_GAP - lift));
    if (overlapsX && o.top >= union.bottom) bottom = Math.min(bottom, room(o.top - union.bottom - LABEL_EDGE_GAP + lift));
    if (overlapsY && o.right <= union.left) left = Math.min(left, room(union.left - o.right - LABEL_EDGE_GAP));
    if (overlapsY && o.left >= union.right) right = Math.min(right, room(o.left - union.right - LABEL_EDGE_GAP));
  }
  return { left, top, right, bottom };
}
