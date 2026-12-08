import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { Trans, useT } from "../i18n";
import "./LevelCaption.css";

/** A zoom gesture that just crossed a level: the map sets it right before it dives or goes up. */
export type ZoomGesture = { direction: "in" | "out"; at: number } | null;
/** A gesture that has not changed the level by then (a failed or ignored dive) no longer counts. */
const GESTURE_TTL_MS = 3000;

/** Captions teach what a zoom gesture did; after a few the user knows, so they stop. */
export const LEVEL_CAPTION_LIMIT = 4;
/** On screen at most this long; it leaves earlier once the camera has arrived (CSS animation). */
const CAPTION_MS = 1600;

type CaptionKind = "in" | "up" | "top";

/** What a zoom gesture did between two layer paths; null when it was not a plain dive or return. */
export function captionKindOf(from: readonly string[], to: readonly string[]): CaptionKind | null {
  const startsWith = (path: readonly string[], prefix: readonly string[]) => prefix.every((id, i) => path[i] === id);
  if (to.length > from.length && startsWith(to, from)) return "in";
  if (to.length < from.length && startsWith(from, to)) return to.length === 0 ? "top" : "up";
  return null;
}

let captionsShown = 0;

interface LevelCaptionProps {
  /** The layer path you are looking at (empty at the big picture). */
  focusPath: readonly string[];
  /** Name of the layer you are in; null at the big picture or while it loads. */
  focusName: string | null;
  /** Set by the map's wheel handler; consumed (and cleared) here on the next change of level. */
  gestureRef: MutableRefObject<ZoomGesture>;
}

/**
 * Says where a zoom gesture took you ("Inside Engine", "Back to the whole system"), because a
 * pinch that crosses a level is easy to miss. Buttons, Esc, the navigator and links say where they
 * go themselves, so only gestures get a caption, and only the first few in a session.
 */
export function LevelCaption({ focusPath, focusName, gestureRef }: LevelCaptionProps) {
  const t = useT();
  const { rightPanelWidth } = useChromeSafeZone();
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
    captionsShown += 1;
    setCaption((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind }));
    // focusPath changes together with its key, which is what the effect follows.
  }, [levelKey]);

  const seq = caption?.seq;
  useEffect(() => {
    if (seq === undefined) return;
    const timer = window.setTimeout(() => setCaption(null), CAPTION_MS);
    return () => window.clearTimeout(timer);
  }, [seq]);

  // An open card takes the user's attention; the caption gives way.
  if (!caption || rightPanelWidth > 0) return null;
  if (caption.kind !== "top" && !focusName) return null;
  return (
    <div
      key={caption.seq}
      className="fl-level-caption fl-glass-surface"
      data-testid="level-caption"
      data-kind={caption.kind}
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
