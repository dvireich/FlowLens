import type { ArchitectureLayoutResult } from "./architectureLayout";
import { CAMERA_MAX_ZOOM, type CameraState, type SpringCameraController } from "./springCamera";

/**
 * The camera from before the contextual card opened, and where the card's own moves (keeping
 * the selection clear of it) left the camera. Closing the card flies back to `saved` unless
 * something else (a pan, a zoom, a dive, a re-fit) moved the camera away from `expected`.
 */
export interface CardCameraMemory {
  saved: CameraState | null;
  expected: CameraState | null;
}

const POSITION_TOLERANCE = 0.5;
const ZOOM_TOLERANCE = 0.0005;

export function createCardCameraMemory(): CardCameraMemory {
  return { saved: null, expected: null };
}

/** Remember the camera before the card's first move; later calls keep the first one. */
export function rememberCameraBeforeCard(
  memory: CardCameraMemory,
  cam: SpringCameraController
): void {
  if (memory.saved) return;
  memory.saved = cam.getTarget();
  memory.expected = memory.saved;
}

/** Record where a move made for the card (revealing the selection) left the camera. */
export function noteCardCameraMove(
  memory: CardCameraMemory,
  cam: SpringCameraController
): void {
  if (memory.saved) memory.expected = cam.getTarget();
}

export function forgetCardCamera(memory: CardCameraMemory): void {
  memory.saved = null;
  memory.expected = null;
}

/**
 * The card closed: fly back to the camera from before it opened, or `refit` the current level
 * to the full free area when the camera was moved by anything other than the card.
 */
export function restoreCameraAfterCard(
  memory: CardCameraMemory,
  cam: SpringCameraController,
  refit: () => void
): void {
  const { saved, expected } = memory;
  forgetCardCamera(memory);
  if (saved && expected && isSameCamera(cam.getTarget(), expected)) {
    cam.animateTo(saved);
  } else {
    refit();
  }
}

export function isSameCamera(a: CameraState, b: CameraState): boolean {
  return (
    Math.abs(a.x - b.x) <= POSITION_TOLERANCE &&
    Math.abs(a.y - b.y) <= POSITION_TOLERANCE &&
    Math.abs(a.zoom - b.zoom) <= ZOOM_TOLERANCE
  );
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Going up a level: the layer you were in (or its ancestor drawn at the new level) as an open
 * shell before (`before`) and as a closed card after (`after`), in world units. Null for any
 * other layout change (a dive, the same level re-laid out).
 */
export function findLevelExitAnchor(
  prev: ArchitectureLayoutResult,
  next: ArchitectureLayoutResult
): { before: Box; after: Box } | null {
  if (!prev.focusId || prev.focusId === next.focusId) return null;
  const prevById = new Map(prev.layers.map((l) => [l.id, l]));
  const nextById = new Map(next.layers.map((l) => [l.id, l]));
  for (let id: string | null = prev.focusId; id; id = prevById.get(id)?.parentId ?? null) {
    const card = nextById.get(id);
    if (card && !card.open && card.parentId === next.focusId) {
      const shell = prevById.get(id);
      return shell ? { before: shell.bounds, after: card.bounds } : null;
    }
  }
  return null;
}

/**
 * The camera that draws world box `after` over the screen rect `before` covers under `cam`:
 * centered on it and as large as fits inside it.
 */
export function coverScreenRect(cam: CameraState, before: Box, after: Box): CameraState {
  const screen = {
    x: cam.x + before.x * cam.zoom,
    y: cam.y + before.y * cam.zoom,
    width: before.width * cam.zoom,
    height: before.height * cam.zoom
  };
  const zoom = Math.min(
    CAMERA_MAX_ZOOM,
    screen.width / Math.max(1, after.width),
    screen.height / Math.max(1, after.height)
  );
  const cx = screen.x + screen.width / 2;
  const cy = screen.y + screen.height / 2;
  return {
    x: cx - (after.x + after.width / 2) * zoom,
    y: cy - (after.y + after.height / 2) * zoom,
    zoom
  };
}
