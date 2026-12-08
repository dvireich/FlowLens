import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ArrowDownRight, X } from "lucide-react";
import { useChromeSafeZone, type ChromeSafeInsets } from "../chromeSafeZone";
import { Trans, useT } from "../i18n";
import { findSpotAroundAnchor, grow, PLACEMENT_CLEARANCE, type Box } from "../sheetPlacement";
import "./DiveHint.css";

/** Set once the dive tip has been shown long enough, closed, or made moot by a dive. */
export const DIVE_HINT_STORAGE_KEY = "molecode.diveHint.seen.v1";
/** Set once the "zoom out to come back" tip has been shown after a first dive. */
export const BACK_TIP_STORAGE_KEY = "molecode.diveHint.backTip.v1";

/** Let the first map (or the coach closing) settle before teaching anything. */
const SHOW_DELAY_MS = 900;
/** The tip leaves on its own after this long on screen; it has done its job by then. */
const HINT_VISIBLE_MS = 8000;
const BACK_TIP_VISIBLE_MS = 5000;
/** A level caption lasts at most as long as its CSS animation (DiveHint.css, `fl-level-caption`). */
const CAPTION_MS = 1700;
/** Once the camera has arrived, the caption stays at least this long, then fades in this long. */
const CAPTION_MIN_MS = 900;
const CAPTION_LEAVE_MS = 240;

/** Map content a tip must never cover. */
const MAP_CONTENT_SELECTOR = [
  "[data-testid='arch-layer'][data-open='false']",
  "[data-testid='arch-planned-layer']",
  ".fl-arch-open-head",
  ".fl-arch-section-caption",
  "[data-testid='arch-module']",
  "[data-testid='arch-flow-chip']",
  "[data-testid='arch-call-why']",
  "[data-testid='layer-sheet-callout']",
  "[data-testid='layer-sheet-label']",
  "[data-testid='peripheral-neighbor']"
].join(", ");

/** Floating chrome, which lives outside the map element. */
const CHROME_SELECTOR = [
  "[data-testid^='chrome-']",
  "[data-testid='strata-navigator']",
  "[data-testid='layers-button']",
  "[data-testid='map-layers-popover']",
  "[data-testid='coach-overlay']",
  "[data-testid='context-card']",
  ".fl-code-sheet-panel"
].join(", ");

type Modality = "pointer" | "keyboard";

interface Placement {
  left: number;
  top: number;
}

interface RingPlacement extends Placement {
  layerId: string;
  width: number;
  height: number;
  radius: number;
}

function readFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return true;
  }
}

function writeFlag(key: string): void {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Storage can be unavailable (private mode); the tip just shows again next visit.
  }
}

function isApplePlatform(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac|iphone|ipad/i.test(nav.userAgentData?.platform ?? nav.userAgent);
}

function boxOfRect(r: DOMRect): Box {
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

/** The safe area on screen and everything inside it a tip has to stay clear of. */
function measureFreeSpace(
  viewport: HTMLElement,
  insets: ChromeSafeInsets,
  ignore: Element[]
): { view: DOMRect; safe: Box; obstacles: Box[] } {
  const view = viewport.getBoundingClientRect();
  const safe: Box = {
    left: view.left + insets.left,
    top: view.top + insets.top,
    right: view.right - insets.right,
    bottom: view.bottom - insets.bottom
  };
  const far = 1e5;
  const obstacles: Box[] = [
    { left: -far, top: -far, right: far, bottom: safe.top },
    { left: -far, top: safe.bottom, right: far, bottom: far },
    { left: -far, top: -far, right: safe.left, bottom: far },
    { left: safe.right, top: -far, right: far, bottom: far }
  ];
  const collect = (el: Element) => {
    if (ignore.some((i) => i === el || i.contains(el))) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    obstacles.push(grow(boxOfRect(r), PLACEMENT_CLEARANCE));
  };
  viewport.querySelectorAll(MAP_CONTENT_SELECTOR).forEach(collect);
  document.querySelectorAll(CHROME_SELECTOR).forEach(collect);
  return { view, safe, obstacles };
}

function insideBox(r: DOMRect, b: Box): boolean {
  return r.left >= b.left && r.top >= b.top && r.right <= b.right && r.bottom <= b.bottom;
}

/**
 * Picks the closed layer card nearest the middle of the safe area that has free room beside it
 * for the bubble, and where both go on screen. Null when no card has room (the tip waits).
 */
function placeDiveHint(
  viewport: HTMLElement,
  bubble: HTMLElement,
  insets: ChromeSafeInsets
): { ring: RingPlacement; bubble: Placement } | null {
  const focus = viewport.dataset.focusLayer ?? "root";
  const cards = Array.from(
    viewport.querySelectorAll<HTMLElement>(
      `[data-testid='arch-layer'][data-open='false'][data-parent-id="${CSS.escape(focus)}"]`
    )
  );
  if (cards.length === 0) return null;
  const { view, safe, obstacles } = measureFreeSpace(viewport, insets, [bubble]);
  const cx = (safe.left + safe.right) / 2;
  const cy = (safe.top + safe.bottom) / 2;
  const candidates = cards
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && insideBox(r, safe))
    .sort(
      (a, b) =>
        Math.hypot(a.r.left + a.r.width / 2 - cx, a.r.top + a.r.height / 2 - cy) -
        Math.hypot(b.r.left + b.r.width / 2 - cx, b.r.top + b.r.height / 2 - cy)
    );
  const width = bubble.offsetWidth;
  const height = bubble.offsetHeight;
  for (const { el, r } of candidates) {
    const spot = findSpotAroundAnchor(boxOfRect(r), width, height, obstacles);
    if (!spot) continue;
    const scale = el.offsetWidth > 0 ? r.width / el.offsetWidth : 1;
    const radius = Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    return {
      ring: {
        layerId: el.dataset.layerId ?? "",
        left: r.left - view.left,
        top: r.top - view.top,
        width: r.width,
        height: r.height,
        radius: radius * scale
      },
      bubble: { left: spot.left - view.left, top: spot.top - view.top }
    };
  }
  return null;
}

/** The back tip sits beside the header of the layer you just entered, in free space. */
function placeBackTip(viewport: HTMLElement, tip: HTMLElement, insets: ChromeSafeInsets): Placement | null {
  const { view, safe, obstacles } = measureFreeSpace(viewport, insets, [tip]);
  const head = viewport.querySelector<HTMLElement>(
    "[data-testid='arch-layer'][data-open='true'].is-focus .fl-arch-open-head"
  );
  const headRect = head?.getBoundingClientRect();
  const anchor: Box =
    headRect && headRect.width > 0
      ? boxOfRect(headRect)
      : { left: (safe.left + safe.right) / 2 - 1, top: safe.top, right: (safe.left + safe.right) / 2 + 1, bottom: safe.top + 1 };
  const spot = findSpotAroundAnchor(anchor, tip.offsetWidth, tip.offsetHeight, obstacles);
  return spot ? { left: spot.left - view.left, top: spot.top - view.top } : null;
}

/** Keyboard or pointer, whichever the user touched last, so the tip names the right keys. */
function useLastInputModality(enabled: boolean): Modality {
  const [modality, setModality] = useState<Modality>("pointer");
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab" || e.key.startsWith("Arrow") || e.key === "Enter") setModality("keyboard");
    };
    const onPointer = () => setModality("pointer");
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("wheel", onPointer, { capture: true, passive: true });
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("wheel", onPointer, true);
    };
  }, [enabled]);
  return modality;
}

/**
 * Calls `onRest` whenever the camera comes to rest (the map drops `is-interacting`), and once
 * now if it is already at rest; calls `onMove` when it starts moving. Placement reads layout only
 * at rest, never per frame.
 */
function useCameraRest(
  viewportRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  onRest: () => void,
  onMove?: () => void
): void {
  const handlersRef = useRef({ onRest, onMove });
  handlersRef.current = { onRest, onMove };
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!enabled || !viewport) return;
    let frame: number | undefined;
    let wasMoving = viewport.classList.contains("is-interacting");
    const schedule = () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = undefined;
        if (!viewport.classList.contains("is-interacting")) handlersRef.current.onRest();
      });
    };
    const observer = new MutationObserver(() => {
      const moving = viewport.classList.contains("is-interacting");
      if (wasMoving && !moving) schedule();
      if (!wasMoving && moving) handlersRef.current.onMove?.();
      wasMoving = moving;
    });
    observer.observe(viewport, { attributes: true, attributeFilter: ["class"] });
    if (!wasMoving) schedule();
    return () => {
      observer.disconnect();
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [enabled, viewportRef]);
}

type CaptionKind = "in" | "up" | "top" | "over";

/** How the map moved between two layer paths: into a layer, back up, to the top, or across. */
export function captionKindOf(from: readonly string[], to: readonly string[]): CaptionKind {
  if (to.length === 0) return "top";
  const startsWith = (path: readonly string[], prefix: readonly string[]) => prefix.every((id, i) => path[i] === id);
  if (to.length > from.length && startsWith(to, from)) return "in";
  if (to.length < from.length && startsWith(from, to)) return "up";
  return "over";
}

interface DiveHintProps {
  viewportRef: RefObject<HTMLElement | null>;
  /** The layer path you are looking at (empty at the big picture). */
  focusPath: readonly string[];
  /** Name of the layer you are in; null at the big picture or while it loads. */
  focusName: string | null;
}

/**
 * The map's own voice, in one glass style. A caption says what a change of level does while it
 * happens ("Diving into …", "Back up to …") and leaves once the camera has arrived. Diving is
 * taught once: a small bubble beside one layer card says how to zoom into it, while a soft ring
 * around that card breathes twice; it leaves after a few seconds on screen, on ×, or as soon as you
 * change level, and never comes back. After your first dive, a one-time tip says how to come back.
 */
export function DiveHint({ viewportRef, focusPath, focusName }: DiveHintProps) {
  const t = useT();
  const { coachOpen, insets } = useChromeSafeZone();
  const [hintDone, setHintDone] = useState(() => readFlag(DIVE_HINT_STORAGE_KEY));
  const [backTipDone, setBackTipDone] = useState(() => readFlag(BACK_TIP_STORAGE_KEY));
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState<{ ring: RingPlacement; bubble: Placement } | null>(null);
  const [backTipPending, setBackTipPending] = useState(false);
  const [backTip, setBackTip] = useState<Placement | null>(null);
  const [caption, setCaption] = useState<{ seq: number; kind: CaptionKind; leaving: boolean } | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const backTipRef = useRef<HTMLDivElement | null>(null);
  const hintActive = !hintDone && !coachOpen;
  const modality = useLastInputModality(hintActive);

  const finishHint = useCallback(() => {
    writeFlag(DIVE_HINT_STORAGE_KEY);
    setHintDone(true);
    setHint(null);
  }, []);
  const finishBackTip = useCallback(() => {
    writeFlag(BACK_TIP_STORAGE_KEY);
    setBackTipDone(true);
    setBackTipPending(false);
    setBackTip(null);
  }, []);

  // Wait for the map to settle (and the coach to be read and closed) before the tip appears.
  useEffect(() => {
    if (!hintActive) {
      setReady(false);
      return;
    }
    const timer = window.setTimeout(() => setReady(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [hintActive]);

  // A change of level gets its caption. Once the tip has been due, any change of level means the
  // user found their way: the tip is done. A link that opens deep (before the tip is due) keeps it.
  const levelKey = focusPath.join("/");
  const lastPathRef = useRef(focusPath);
  const tipStateRef = useRef({ ready, backTipShown: false });
  tipStateRef.current.ready = ready;
  useEffect(() => {
    const from = lastPathRef.current;
    if (from.join("/") === levelKey) return;
    lastPathRef.current = focusPath;
    const kind = captionKindOf(from, focusPath);
    setCaption((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, leaving: false }));
    if (!hintDone && tipStateRef.current.ready) finishHint();
    if (tipStateRef.current.backTipShown) finishBackTip();
    else setBackTipPending(kind === "in" && !backTipDone);
    setBackTip(null);
  }, [levelKey, hintDone, backTipDone, finishHint, finishBackTip]);

  // The caption leaves once the camera has arrived (after a short minimum), or after its full time.
  const captionSeq = caption?.seq;
  const captionLeaving = caption?.leaving ?? false;
  const captionShownAtRef = useRef(0);
  useEffect(() => {
    if (captionSeq === undefined) return;
    captionShownAtRef.current = performance.now();
    const timer = window.setTimeout(() => setCaption(null), CAPTION_MS);
    return () => window.clearTimeout(timer);
  }, [captionSeq]);
  const leaveTimerRef = useRef<number | undefined>(undefined);
  const startLeaving = useCallback(() => {
    window.clearTimeout(leaveTimerRef.current);
    const wait = Math.max(0, CAPTION_MIN_MS - (performance.now() - captionShownAtRef.current));
    leaveTimerRef.current = window.setTimeout(
      () => setCaption((c) => (c && !c.leaving ? { ...c, leaving: true } : c)),
      wait
    );
  }, []);
  const stopLeaving = useCallback(() => window.clearTimeout(leaveTimerRef.current), []);
  useEffect(() => () => window.clearTimeout(leaveTimerRef.current), [captionSeq]);
  useCameraRest(viewportRef, captionSeq !== undefined && !captionLeaving, startLeaving, stopLeaving);
  useEffect(() => {
    if (!captionLeaving) return;
    const timer = window.setTimeout(() => setCaption(null), CAPTION_LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [captionLeaving]);

  // The dive tip is placed only at rest and hidden while the camera moves; its time on screen
  // counts only while it is visible.
  const showHint = hintActive && ready;
  const placeHint = useCallback(() => {
    const viewport = viewportRef.current;
    const bubble = bubbleRef.current;
    if (!viewport || !bubble || viewport.classList.contains("is-interacting")) return;
    setHint(placeDiveHint(viewport, bubble, insets));
  }, [viewportRef, insets]);
  const hideHint = useCallback(() => setHint(null), []);
  useCameraRest(viewportRef, showHint, placeHint, hideHint);
  useEffect(() => {
    if (showHint) placeHint();
  }, [showHint, modality, placeHint]);

  const hintShown = showHint && hint !== null;
  useEffect(() => {
    if (!hintShown) return;
    const timer = window.setTimeout(finishHint, HINT_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [hintShown, finishHint]);

  const placeTip = useCallback(() => {
    const viewport = viewportRef.current;
    const tip = backTipRef.current;
    if (!viewport || !tip || viewport.classList.contains("is-interacting")) return;
    setBackTip(placeBackTip(viewport, tip, insets));
  }, [viewportRef, insets]);
  const hideTip = useCallback(() => setBackTip(null), []);
  const backTipWaiting = backTipPending && caption === null;
  useCameraRest(viewportRef, backTipWaiting, placeTip, hideTip);

  const backTipShown = backTipWaiting && backTip !== null;
  tipStateRef.current.backTipShown = backTipShown;
  useEffect(() => {
    if (!backTipShown) return;
    const timer = window.setTimeout(finishBackTip, BACK_TIP_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [backTipShown, finishBackTip]);

  const captionName = caption?.kind === "top" ? "" : focusName;
  const keyName = isApplePlatform() ? "⌘" : "Ctrl";
  return (
    <>
      {caption && captionName !== null && (
        <div
          key={caption.seq}
          className={["fl-level-caption fl-glass-surface", caption.leaving ? "is-leaving" : ""].filter(Boolean).join(" ")}
          data-testid="level-caption"
          data-kind={caption.kind}
          role="status"
        >
          {caption.kind === "top" ? (
            t("architecture.levelCaption.top")
          ) : (
            <Trans k={`architecture.levelCaption.${caption.kind}`} values={{ name: <strong>{captionName}</strong> }} />
          )}
        </div>
      )}
      {showHint && (
        <>
          {hint && (
            <div
              className="fl-dive-hint-ring"
              data-testid="dive-hint-ring"
              data-layer-id={hint.ring.layerId}
              aria-hidden="true"
              style={{
                left: `${hint.ring.left}px`,
                top: `${hint.ring.top}px`,
                width: `${hint.ring.width}px`,
                height: `${hint.ring.height}px`,
                borderRadius: `${hint.ring.radius}px`
              }}
            />
          )}
          <div
            ref={bubbleRef}
            className="fl-dive-hint fl-glass-surface"
            data-testid="dive-hint"
            data-placed={hint ? "1" : "0"}
            data-modality={modality}
            role="status"
            style={hint ? { left: `${hint.bubble.left}px`, top: `${hint.bubble.top}px` } : undefined}
          >
            <span className="fl-dive-hint-mouse" aria-hidden="true">
              <span className="fl-dive-hint-wheel" />
            </span>
            <span className="fl-dive-hint-text">
              <strong className="fl-dive-hint-title">{t("architecture.diveHint.title")}</strong>
              <span className="fl-dive-hint-how">
                {modality === "keyboard" ? (
                  <Trans
                    k="architecture.diveHint.keyboard"
                    values={{
                      enter: <kbd>Enter</kbd>,
                      esc: <kbd>Esc</kbd>,
                      button: <ArrowDownRight size={12} className="fl-dive-hint-icon fl-flip-rtl" aria-hidden="true" />
                    }}
                  />
                ) : (
                  <Trans k="architecture.diveHint.pointer" values={{ key: <kbd>{keyName}</kbd> }} />
                )}
              </span>
            </span>
            <button
              type="button"
              className="fl-dive-hint-close"
              data-testid="dive-hint-dismiss"
              aria-label={t("architecture.diveHint.dismiss")}
              title={t("architecture.diveHint.dismiss")}
              onClick={finishHint}
            >
              <X size={12} />
            </button>
          </div>
        </>
      )}
      {backTipWaiting && (
        <div
          ref={backTipRef}
          className="fl-dive-back-tip fl-glass-surface"
          data-testid="dive-back-tip"
          data-placed={backTip ? "1" : "0"}
          role="status"
          style={backTip ? { left: `${backTip.left}px`, top: `${backTip.top}px` } : undefined}
        >
          <Trans k="architecture.diveHint.backTip" values={{ esc: <kbd>Esc</kbd> }} />
        </div>
      )}
    </>
  );
}
