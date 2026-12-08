/**
 * Ids of the cards a design draft adds to the map (a new layer, the parts of a split, the result of
 * a merge). Shared by the server, which anchors the draft's glass layer on them, and the map, which
 * draws them, so the two always agree.
 */
export const GHOST_LAYER_PREFIX = "draft:";

export function ghostLayerId(editId: string, part?: number): string {
  return part === undefined ? `${GHOST_LAYER_PREFIX}${editId}` : `${GHOST_LAYER_PREFIX}${editId}:${part}`;
}

export function isGhostLayerId(id: string): boolean {
  return id.startsWith(GHOST_LAYER_PREFIX);
}