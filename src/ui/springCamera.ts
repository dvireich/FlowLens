export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface SpringCameraController {
  getState: () => CameraState;
  setImmediate: (next: CameraState) => void;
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
    options?: { padding?: number; maxZoom?: number; minZoom?: number; immediate?: boolean }
  ) => void;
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

  let rafId = 0;
  let running = false;
  let lastTs = 0;
  let disposed = false;

  const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

  const settleImmediately = (next: CameraState) => {
    cur = { x: next.x, y: next.y, zoom: clampZoom(next.zoom) };
    target = { ...cur };
    vel = { x: 0, y: 0, zoom: 0 };
    if (rafId) {
      cancelAnimationFrame(rafId);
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
      rafId = requestAnimationFrame(tick);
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
      rafId = requestAnimationFrame(tick);
    }
  };

  return {
    getState: () => ({ ...cur }),

    setImmediate: (next) => {
      settleImmediately(next);
    },

    panBy: (dxScreen, dyScreen) => {
      // Direct 1:1 responsive pan tracking with gentle spring tail
      target.x += dxScreen;
      target.y += dyScreen;
      cur.x += dxScreen * 0.72;
      cur.y += dyScreen * 0.72;
      onApplyFrame(cur);
      ensureRunning();
    },

    zoomAtScreenPoint: (zoomFactor, screenX, screenY) => {
      const nextZoom = clampZoom(target.zoom * zoomFactor);
      // Keep the world coordinate directly under `(screenX, screenY)` anchored!
      const worldX = (screenX - target.x) / target.zoom;
      const worldY = (screenY - target.y) / target.zoom;
      target.zoom = nextZoom;
      target.x = screenX - worldX * nextZoom;
      target.y = screenY - worldY * nextZoom;
      ensureRunning();
    },

    flyToWorldCenter: (
      worldX,
      worldY,
      targetZoom,
      containerWidth,
      containerHeight
    ) => {
      const z = clampZoom(targetZoom);
      target = {
        x: containerWidth / 2 - worldX * z,
        y: containerHeight / 2 - worldY * z,
        zoom: z
      };
      ensureRunning();
    },

    fitWorldBounds: (bounds, containerWidth, containerHeight, options) => {
      const pad = options?.padding ?? 0.14;
      const maxZoom = options?.maxZoom ?? 0.96;
      const minZoom = options?.minZoom ?? 0.34;
      const usableW = Math.max(240, containerWidth * (1 - pad * 2));
      const usableH = Math.max(200, containerHeight * (1 - pad * 2));
      const scale = Math.min(
        usableW / Math.max(1, bounds.width),
        usableH / Math.max(1, bounds.height)
      );
      const z = clampZoom(Math.max(minZoom, Math.min(maxZoom, scale)));
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      const dest: CameraState = {
        x: containerWidth / 2 - cx * z,
        y: containerHeight / 2 - cy * z,
        zoom: z
      };
      if (options?.immediate || prefersReducedMotion()) {
        settleImmediately(dest);
      } else {
        target = dest;
        ensureRunning();
      }
    },

    dispose: () => {
      disposed = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      running = false;
    }
  };
}
