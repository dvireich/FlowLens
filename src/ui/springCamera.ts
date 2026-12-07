export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface SpringCameraController {
  getState: () => CameraState;
  setImmediate: (next: CameraState) => void;
  setContentBounds: (
    bounds: { x: number; y: number; width: number; height: number },
    containerWidth: number,
    containerHeight: number
  ) => void;
  panBy: (dxScreen: number, dyScreen: number) => void;
  zoomAtScreenPoint: (
    zoomFactor: number,
    screenX: number,
    screenY: number
  ) => void;
  flyToWorldCenter: (
    worldX: number,
    worldY: number,
    targetZoom: number,
    containerWidth: number,
    containerHeight: number
  ) => void;
  fitWorldBounds: (
    bounds: { x: number; y: number; width: number; height: number },
    containerWidth: number,
    containerHeight: number,
    options?: {
      padding?: number;
      maxZoom?: number;
      minZoom?: number;
      topInset?: number;
      bottomInset?: number;
      immediate?: boolean;
    }
  ) => number;
  dispose: () => void;
}

export function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.4;

/**
 * Critically damped 2nd-order spring step (`ζ = 1.0`, `ω₀ = 15.5 rad/s`).
 * Preserves gesture velocity seamlessly across pan, zoom, and `flyTo` transitions
 * with zero overshoot and zero main-thread React re-renders.
 */
function stepCriticallyDamped(
  current: number,
  target: number,
  velocity: number,
  omega: number,
  dt: number
): { value: number; velocity: number } {
  const delta = current - target;
  const exp = Math.exp(-omega * dt);
  const nextVal = target + (delta + (velocity + omega * delta) * dt) * exp;
  const nextVel = (velocity - omega * (velocity + omega * delta) * dt) * exp;
  return { value: nextVal, velocity: nextVel };
}

export function createSpringCameraController(params: {
  initial?: CameraState;
  onApplyFrame: (state: CameraState) => void;
  onSettle?: (state: CameraState) => void;
}): SpringCameraController {
  const { onApplyFrame, onSettle } = params;

  let cur: CameraState = params.initial
    ? { ...params.initial }
    : { x: 80, y: 80, zoom: 0.85 };
  let target: CameraState = { ...cur };
  let vel = { x: 0, y: 0, zoom: 0 };
  let contentBounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null = null;
  let viewportSize = { width: 1440, height: 900 };

  let rafId = 0;
  let running = false;
  let lastTs = 0;
  let disposed = false;

  const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

  const clampTargetPan = (
    tx: number,
    ty: number,
    zoom: number
  ): { x: number; y: number } => {
    if (!contentBounds) {
      return { x: tx, y: ty };
    }
    const cw = Math.max(320, viewportSize.width);
    const ch = Math.max(280, viewportSize.height);
    const keepX = Math.min(280, cw * 0.36);
    const keepY = Math.min(240, ch * 0.34);

    const minX = keepX - (contentBounds.x + contentBounds.width) * zoom;
    const maxX = cw - keepX - contentBounds.x * zoom;
    const minY = keepY - (contentBounds.y + contentBounds.height) * zoom;
    const maxY = ch - keepY - contentBounds.y * zoom;

    const clampedX =
      minX <= maxX ? Math.max(minX, Math.min(maxX, tx)) : (minX + maxX) / 2;
    const clampedY =
      minY <= maxY ? Math.max(minY, Math.min(maxY, ty)) : (minY + maxY) / 2;

    return { x: clampedX, y: clampedY };
  };

  const scheduleFrame = (cb: (ts: number) => void): number =>
    typeof requestAnimationFrame === "function"
      ? requestAnimationFrame(cb)
      : (setTimeout(() => cb(performance.now()), 16) as unknown as number);

  const cancelFrame = (id: number): void => {
    if (typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(id);
    } else {
      clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
    }
  };

  const settleImmediately = (next: CameraState) => {
    cur = { x: next.x, y: next.y, zoom: clampZoom(next.zoom) };
    target = { ...cur };
    vel = { x: 0, y: 0, zoom: 0 };
    if (rafId) {
      cancelFrame(rafId);
      rafId = 0;
    }
    running = false;
    onApplyFrame(cur);
    onSettle?.(cur);
  };

  const tick = (now: number) => {
    if (disposed) return;
    const rawDt = lastTs > 0 ? (now - lastTs) / 1000 : 1 / 60;
    lastTs = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    const omega = 15.5;
    const sx = stepCriticallyDamped(cur.x, target.x, vel.x, omega, dt);
    const sy = stepCriticallyDamped(cur.y, target.y, vel.y, omega, dt);
    const sz = stepCriticallyDamped(cur.zoom, target.zoom, vel.zoom, omega, dt);

    cur = { x: sx.value, y: sy.value, zoom: clampZoom(sz.value) };
    vel = { x: sx.velocity, y: sy.velocity, zoom: sz.velocity };

    onApplyFrame(cur);

    const posDone =
      Math.hypot(cur.x - target.x, cur.y - target.y) < 0.35 &&
      Math.hypot(vel.x, vel.y) < 2;
    const zoomDone =
      Math.abs(cur.zoom - target.zoom) < 0.0008 && Math.abs(vel.zoom) < 0.004;

    if (posDone && zoomDone) {
      cur = { ...target };
      vel = { x: 0, y: 0, zoom: 0 };
      running = false;
      rafId = 0;
      onApplyFrame(cur);
      onSettle?.(cur);
    } else {
      rafId = scheduleFrame(tick);
    }
  };

  const ensureRunning = () => {
    if (disposed) return;
    if (prefersReducedMotion()) {
      settleImmediately(target);
      return;
    }
    if (!running) {
      running = true;
      lastTs = performance.now();
      rafId = scheduleFrame(tick);
    }
  };

  return {
    getState: () => ({ ...cur }),

    setImmediate: (next) => {
      settleImmediately(next);
    },

    setContentBounds: (bounds, containerWidth, containerHeight) => {
      contentBounds = { ...bounds };
      viewportSize = {
        width: containerWidth || 1440,
        height: containerHeight || 900
      };
    },

    panBy: (dxScreen, dyScreen) => {
      // Direct responsive pan inside bounds + soft Apple rubber-band resistance at the edge!
      const rawTx = target.x + dxScreen;
      const rawTy = target.y + dyScreen;
      const clamped = clampTargetPan(rawTx, rawTy, target.zoom);

      const overX = rawTx - clamped.x;
      const overY = rawTy - clamped.y;
      const rubberX = Math.max(-72, Math.min(72, overX * 0.22));
      const rubberY = Math.max(-72, Math.min(72, overY * 0.22));

      const appliedDx = clamped.x - target.x;
      const appliedDy = clamped.y - target.y;

      target.x = clamped.x;
      target.y = clamped.y;
      cur.x = clamped.x + (cur.x - (target.x - appliedDx)) * 0.28 + rubberX;
      cur.y = clamped.y + (cur.y - (target.y - appliedDy)) * 0.28 + rubberY;

      onApplyFrame(cur);
      ensureRunning();
    },

    zoomAtScreenPoint: (zoomFactor, screenX, screenY) => {
      const nextZoom = clampZoom(target.zoom * zoomFactor);
      // Keep the world coordinate directly under `(screenX, screenY)` anchored!
      const worldX = (screenX - target.x) / target.zoom;
      const worldY = (screenY - target.y) / target.zoom;
      const rawX = screenX - worldX * nextZoom;
      const rawY = screenY - worldY * nextZoom;
      const clamped = clampTargetPan(rawX, rawY, nextZoom);
      target.zoom = nextZoom;
      target.x = clamped.x;
      target.y = clamped.y;
      ensureRunning();
    },

    flyToWorldCenter: (
      worldX,
      worldY,
      targetZoom,
      containerWidth,
      containerHeight
    ) => {
      viewportSize = {
        width: containerWidth || 1440,
        height: containerHeight || 900
      };
      const z = clampZoom(targetZoom);
      const rawX = containerWidth / 2 - worldX * z;
      const rawY = containerHeight / 2 - worldY * z;
      const clamped = clampTargetPan(rawX, rawY, z);
      target = {
        x: clamped.x,
        y: clamped.y,
        zoom: z
      };
      ensureRunning();
    },

    fitWorldBounds: (bounds, containerWidth, containerHeight, options) => {
      viewportSize = {
        width: containerWidth || 1440,
        height: containerHeight || 900
      };
      const pad = options?.padding ?? 0.06;
      const topInset =
        options?.topInset ?? (containerWidth >= 1120 ? 70 : 138);
      const bottomInset = options?.bottomInset ?? 72;
      const leftInset = containerWidth >= 1120 ? 304 : 18;
      const rightInset = 20;
      const maxZoom = options?.maxZoom ?? 1.0;
      const minZoom = options?.minZoom ?? 0.8;
      const availW = Math.max(
        260,
        (containerWidth - leftInset - rightInset) * (1 - pad)
      );
      const availH = Math.max(
        220,
        (containerHeight - topInset - bottomInset) * (1 - pad)
      );
      const scale = Math.min(
        availW / Math.max(1, bounds.width),
        availH / Math.max(1, bounds.height)
      );
      const z = clampZoom(Math.max(minZoom, Math.min(maxZoom, scale)));
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      const centerScreenX =
        leftInset + (containerWidth - leftInset - rightInset) / 2;
      const centerScreenY =
        topInset + (containerHeight - topInset - bottomInset) / 2;

      // On very large repos where z is clamped to minZoom, anchor cleanly to the top-left landmark region
      const fitsWidth = bounds.width * z <= availW * 1.08;
      const fitsHeight = bounds.height * z <= availH * 1.08;
      const dest: CameraState = {
        x: fitsWidth
          ? centerScreenX - cx * z
          : leftInset + 12 - bounds.x * z,
        y: fitsHeight
          ? centerScreenY - cy * z
          : topInset + 14 - bounds.y * z,
        zoom: z
      };
      if (options?.immediate || prefersReducedMotion()) {
        settleImmediately(dest);
      } else {
        target = dest;
        ensureRunning();
      }
      return z;
    },

    dispose: () => {
      disposed = true;
      if (rafId) {
        cancelFrame(rafId);
        rafId = 0;
      }
      running = false;
    }
  };
}
