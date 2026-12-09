import { describe, expect, it } from "vitest";
import type { ArchitectureLayoutResult, PositionedLayer } from "../src/ui/architectureLayout";
import {
  coverScreenRect,
  createCardCameraMemory,
  findLevelExitAnchor,
  noteCardCameraMove,
  rememberCameraBeforeCard,
  restoreCameraAfterCard
} from "../src/ui/cameraTransitions";
import { createSpringCameraController, type CameraState } from "../src/ui/springCamera";

function camera(initial: CameraState) {
  return createSpringCameraController({ initial, onApplyFrame: () => {} });
}

function layer(id: string, parentId: string | null, open: boolean, bounds: PositionedLayer["bounds"]): PositionedLayer {
  return { id, parentId, open, bounds, onPath: open, isFocus: false, entry: false, layer: {} as PositionedLayer["layer"] };
}

function layout(focusId: string | null, layers: PositionedLayer[]): ArchitectureLayoutResult {
  const box = { x: 0, y: 0, width: 1000, height: 1000 };
  return {
    layers,
    calls: [],
    sources: [],
    entryLinks: [],
    flowChips: [],
    modules: [],
    sections: [],
    placeholders: [],
    systemNodes: [],
    systemLinks: [],
    zones: [],
    worldBounds: box,
    focusBounds: box,
    focusId
  };
}

describe("closing the context card", () => {
  it("flies back to the camera from before the card when only the card moved it", () => {
    const cam = camera({ x: 10, y: 20, zoom: 1 });
    const memory = createCardCameraMemory();
    rememberCameraBeforeCard(memory, cam);
    cam.setImmediate({ x: 300, y: 20, zoom: 0.6 });
    noteCardCameraMove(memory, cam);
    let refits = 0;
    restoreCameraAfterCard(memory, cam, () => (refits += 1));
    expect(refits).toBe(0);
    expect(cam.getTarget()).toEqual({ x: 10, y: 20, zoom: 1 });
    cam.dispose();
  });

  it("re-fits instead when the camera was panned or zoomed while the card was open", () => {
    const cam = camera({ x: 10, y: 20, zoom: 1 });
    const memory = createCardCameraMemory();
    rememberCameraBeforeCard(memory, cam);
    noteCardCameraMove(memory, cam);
    cam.setImmediate({ x: 120, y: 20, zoom: 1 });
    let refits = 0;
    restoreCameraAfterCard(memory, cam, () => (refits += 1));
    expect(refits).toBe(1);
    expect(cam.getTarget()).toEqual({ x: 120, y: 20, zoom: 1 });
    cam.dispose();
  });
});

describe("leaving a level", () => {
  const shell = { x: 100, y: 100, width: 1400, height: 700 };
  const card = { x: 100, y: 100, width: 300, height: 168 };
  const dived = layout("a", [layer("a", null, true, shell), layer("a1", "a", false, { x: 120, y: 200, width: 300, height: 168 })]);
  const top = layout(null, [layer("a", null, false, card), layer("b", null, false, { x: 460, y: 100, width: 300, height: 168 })]);

  it("anchors on the layer you were in, open before and closed after", () => {
    expect(findLevelExitAnchor(dived, top)).toEqual({ before: shell, after: card });
    expect(findLevelExitAnchor(top, dived)).toBeNull();
    expect(findLevelExitAnchor(dived, dived)).toBeNull();
  });

  it("anchors on the ancestor drawn at the new level when leaving two levels at once", () => {
    const deeper = layout("a1", [layer("a", null, true, shell), layer("a1", "a", true, { x: 120, y: 200, width: 900, height: 400 })]);
    expect(findLevelExitAnchor(deeper, top)).toEqual({ before: shell, after: card });
  });

  it("draws the closed card centered over the shell's screen rect, as large as fits", () => {
    const cam = { x: 40, y: -20, zoom: 0.5 };
    const next = coverScreenRect(cam, shell, card);
    const screenOf = (b: typeof card, c: CameraState) => ({
      cx: c.x + (b.x + b.width / 2) * c.zoom,
      cy: c.y + (b.y + b.height / 2) * c.zoom,
      w: b.width * c.zoom,
      h: b.height * c.zoom
    });
    const before = screenOf(shell, cam);
    const after = screenOf(card, next);
    expect(after.cx).toBeCloseTo(before.cx);
    expect(after.cy).toBeCloseTo(before.cy);
    expect(after.w).toBeLessThanOrEqual(before.w + 1e-6);
    expect(Math.max(after.w / before.w, after.h / before.h)).toBeCloseTo(1);
  });
});
