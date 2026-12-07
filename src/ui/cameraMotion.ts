import type { Viewport } from "@xyflow/react";

export interface FlyToAnimationOptions {
  getViewport: () => Viewport;
  setViewport: (vp: Viewport) => void | Promise<boolean>;
  containerWidth: number;
  containerHeight: number;
  targetWorldX: number;
  targetWorldY: number;
  targetZoom: number;
  durationMs?: number;
  onComplete?: () => void;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function easeInOutQuint(t: number): number {
  return t < 0.5
    ? 16 * t * t * t * t * t
    : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

/**
 * Smooth Google-Maps / Apple-Maps 60fps `requestAnimationFrame` camera flight.
 * Interpolates world-space focal coordinates with a subtle parabolic zoom-out-then-in arc
 * on long lateral jumps so context stays oriented throughout the dive.
 * Returns a cancel callback that immediately halts the animation on manual user input.
 */
export function animateCameraFlyTo(opts: FlyToAnimationOptions): () => void {
  const {
    getViewport,
    setViewport,
    containerWidth,
    containerHeight,
    targetWorldX,
    targetWorldY,
    targetZoom,
    onComplete
  } = opts;

  const clampedZoom = Math.max(0.22, Math.min(1.65, targetZoom));

  if (prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
    const finalX = containerWidth / 2 - targetWorldX * clampedZoom;
    const finalY = containerHeight / 2 - targetWorldY * clampedZoom;
    void setViewport({ x: finalX, y: finalY, zoom: clampedZoom });
    onComplete?.();
    return () => {};
  }

  const startVp = getViewport();
  const startZoom = Math.max(0.22, startVp.zoom || 0.8);
  const startWorldX = (containerWidth / 2 - startVp.x) / startZoom;
  const startWorldY = (containerHeight / 2 - startVp.y) / startZoom;

  const worldDist = Math.hypot(
    targetWorldX - startWorldX,
    targetWorldY - startWorldY
  );
  const zoomDelta = Math.abs(clampedZoom - startZoom);

  if (worldDist < 2 && zoomDelta < 0.005) {
    onComplete?.();
    return () => {};
  }

  const computedDuration =
    opts.durationMs ??
    Math.round(Math.min(580, Math.max(400, 380 + worldDist * 0.12)));

  // Parabolic arc dip on long lateral hops across the map (like Google Maps flyTo)
  const arcDip =
    worldDist > 480
      ? Math.min(0.14, (worldDist / 2800) * 0.14) * Math.min(startZoom, clampedZoom)
      : 0;

  let cancelled = false;
  let rafId = 0;
  const t0 = performance.now();

  const step = (now: number) => {
    if (cancelled) return;
    const elapsed = Math.max(0, now - t0);
    const rawT = Math.min(1, elapsed / computedDuration);
    const eased = easeInOutQuint(rawT);

    const curWorldX = startWorldX + (targetWorldX - startWorldX) * eased;
    const curWorldY = startWorldY + (targetWorldY - startWorldY) * eased;

    const linearZoom = startZoom + (clampedZoom - startZoom) * eased;
    const parabolicOffset = arcDip > 0 ? Math.sin(Math.PI * eased) * arcDip : 0;
    const curZoom = Math.max(0.2, linearZoom - parabolicOffset);

    const vx = containerWidth / 2 - curWorldX * curZoom;
    const vy = containerHeight / 2 - curWorldY * curZoom;

    void setViewport({ x: vx, y: vy, zoom: curZoom });

    if (rawT < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      onComplete?.();
    }
  };

  rafId = requestAnimationFrame(step);

  return () => {
    cancelled = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
    }
  };
}
