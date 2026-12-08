import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { useChromeSafeZone, type ChromeSafeInsets } from "../chromeSafeZone";
import { grow, intersects, type Box } from "../sheetPlacement";
import { Trans, useT } from "../i18n";
import "./LevelCaption.css";

/** A zoom gesture that just crossed a level: the map sets it right before it dives or goes up. */
export type ZoomGesture = { direction: "in" | "out"; at: number } | null;
/** A gesture that has not changed the level by then (a failed or ignored dive) no longer counts. */
const GESTURE_TTL_MS = 1000;

/** Captions teach what a zoom gesture did; after a few the user knows, so they stop. */
export const LEVEL_CAPTION_LIMIT = 4;
/** On screen this long once placed (its CSS animation runs as long). */
const CAPTION_MS = 1600;
/** A caption whose camera has not arrived by then is no longer news. */
const ARRIVAL_TIMEOUT_MS = 2500;
const CAPTION_EDGE = 10;
const CAPTION_CLEARANCE = 8;
const CAPTION_SCAN_STEP = 16;

type CaptionKind = "in" | "up" | "top";

/** What a zoom gesture did between two layer paths; null when it was not a plain dive or return. */
export function captionKindOf(from: readonly string[], to: readonly string[]): CaptionKind | null {
  const startsWith = (path: readonly string[], prefix: readonly string[]) => prefix.every((id, i) => path[i] === id);
  if (to.length > from.length && startsWith(to, from)) return "in";
  if (to.length < from.length && startsWith(from, to)) return to.length === 0 ? "top" : "up";
  return null;
}

/** Captions shown in this session; one counts only once it has actually been placed on screen. */
let captionsShown = 0;
/** Every caption gets its own id, so a new one can never reuse an older one's placement. */
let nextCaptionId = 0;

interface LevelCaptionProps {
  viewportRef: RefObject<HTMLElement | null>;
  /** The layer path you are looking at (empty at the big picture). */
  focusPath: readonly string[];
  /** Name of the layer you are in; null at the big picture or while it loads. */
  focusName: string | null;
  /** Set by the map's wheel handler; consumed (and cleared) here on the next change of level. */
  gestureRef: MutableRefObject<ZoomGesture>;
}

/**
 * Says where a zoom gesture took you ("Inside Engine", "Back to the whole system"), because a
 * pinch that crosses a level is easy to miss. It appears once the camera has arrived, in free space.
 * Buttons, Esc, the navigator and links say where they go themselves, so only gestures get a
 * caption, and only the first few in a session.
 */
export function LevelCaption({ viewportRef, focusPath, focusName, gestureRef }: LevelCaptionProps) {
  const t = useT();
  const { rightPanelWidth, insets } = useChromeSafeZone();
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
  const [caption, setCaption] = useState<{ seq: number; kind: CaptionKind } | null>(null);
  const levelKey = focusPath.join("/");
  const lastPathRef = useRef(focusPath);

  useEffect(() => {
    const from = lastPathRef.current;
    if (from.join("/") === levelKey) return;
    lastPathRef.current = focusPath;
    const gesture = gestureRef.current;
    gestureRef.current = null;
    const fresh = gesture !== null && performance.now() - gesture.at < GESTURE_TTL_MS;
    const kind = fresh ? captionKindOf(from, focusPath) : null;
    const matches =
      (gesture?.direction === "in" && kind === "in") ||
      (gesture?.direction === "out" && (kind === "up" || kind === "top"));
    if (!kind || !matches || captionsShown >= LEVEL_CAPTION_LIMIT) {
      setCaption(null);
      return;
    }
    nextCaptionId += 1;
    setCaption({ seq: nextCaptionId, kind });
    // focusPath changes together with its key, which is what the effect follows.
  }, [levelKey]);

  const seq = caption?.seq;
  const elRef = useRef<HTMLDivElement | null>(null);
  const [spot, setSpot] = useState<{ seq: number; left: number; top: number } | null>(null);

  // Wait for the camera to arrive, then take the first free spot; a caption with none stays quiet.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (seq === undefined || !viewport) return;
    let frame: number | undefined;
    const giveUp = window.setTimeout(() => setCaption(null), ARRIVAL_TIMEOUT_MS);
    const place = () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = undefined;
        const el = elRef.current;
        if (!el || viewport.classList.contains("is-interacting")) return;
        observer.disconnect();
        window.clearTimeout(giveUp);
        const found = findCaptionSpot(viewport, el, insetsRef.current);
        if (!found || captionsShown >= LEVEL_CAPTION_LIMIT) {
          setCaption(null);
          return;
        }
        captionsShown += 1;
        setSpot({ seq, ...found });
      });
    };
    const observer = new MutationObserver(() => {
      if (!viewport.classList.contains("is-interacting")) place();
    });
    observer.observe(viewport, { attributes: true, attributeFilter: ["class"] });
    place();
    return () => {
      observer.disconnect();
      window.clearTimeout(giveUp);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [seq, viewportRef]);

  const placed = spot !== null && spot.seq === seq;
  useEffect(() => {
    if (seq === undefined) setSpot(null);
  }, [seq]);
  useEffect(() => {
    if (!placed) return;
    const timer = window.setTimeout(() => setCaption(null), CAPTION_MS);
    return () => window.clearTimeout(timer);
  }, [placed, seq]);

  // An open card takes the user's attention; the caption gives way.
  if (!caption || rightPanelWidth > 0) return null;
  if (caption.kind !== "top" && !focusName) return null;
  return (
    <div
      ref={elRef}
      key={caption.seq}
      className="fl-level-caption fl-glass-surface"
      data-testid="level-caption"
      data-kind={caption.kind}
      data-placed={placed ? "1" : "0"}
      style={placed ? { left: `${spot.left}px`, top: `${spot.top}px` } : undefined}
      aria-hidden="true"
    >
      {caption.kind === "top" ? (
        t("architecture.levelCaption.top")
      ) : (
        <Trans k={`architecture.levelCaption.${caption.kind}`} values={{ name: <strong>{focusName}</strong> }} />
      )}
    </div>
  );
}

/** What a caption must never cover: the layer's own titles, cards, modules, journeys and pills. */
const READABLE_SELECTOR = [
  ".fl-arch-open-head .fl-arch-layer-name",
  ".fl-arch-open-head .fl-arch-layer-purpose",
  ".fl-arch-open-head [data-testid='arch-layer-counts']",
  "[data-testid='arch-layer'][data-open='false']",
  "[data-testid='arch-planned-layer']",
  "[data-testid='arch-module']",
  "[data-testid='arch-flow-chip']",
  ".fl-arch-section-caption",
  "[data-testid='peripheral-neighbor']",
  "[data-testid='zoom-resistance-hint'][data-active='1']"
].join(", ");

/**
 * A free spot inside the safe area: along the top edge from the middle out, then along the bottom
 * edge. Viewport coordinates (the map is full-bleed).
 */
function findCaptionSpot(
  viewport: HTMLElement,
  el: HTMLElement,
  insets: ChromeSafeInsets
): { left: number; top: number } | null {
  const view = viewport.getBoundingClientRect();
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  const obstacles: Box[] = Array.from(viewport.querySelectorAll(READABLE_SELECTOR))
    .map((n) => n.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => grow({ left: r.left - view.left, top: r.top - view.top, right: r.right - view.left, bottom: r.bottom - view.top }, CAPTION_CLEARANCE));
  const minX = insets.left + CAPTION_EDGE;
  const maxX = view.width - insets.right - CAPTION_EDGE - width;
  if (maxX < minX) return null;
  const rows = [insets.top + CAPTION_EDGE, view.height - insets.bottom - CAPTION_EDGE - height];
  const mid = (minX + maxX) / 2;
  const xs = [mid];
  for (let d = CAPTION_SCAN_STEP; mid - d >= minX || mid + d <= maxX; d += CAPTION_SCAN_STEP) {
    if (mid - d >= minX) xs.push(mid - d);
    if (mid + d <= maxX) xs.push(mid + d);
  }
  for (const top of rows) {
    for (const left of xs) {
      const box: Box = { left, top, right: left + width, bottom: top + height };
      if (!obstacles.some((o) => intersects(box, o))) return { left: Math.round(left), top: Math.round(top) };
    }
  }
  return null;
}