import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Scissors } from "lucide-react";
import { useT } from "../i18n";
import { openEscapeSurface } from "../escapeOrder";
import type { Point, PositionedCall, PositionedLayer } from "../architectureLayout";
import type { DesignDelta } from "../types";

/** How far the pointer moves before a press on a handle becomes a drag. */
const DRAG_START_PX = 6;
/** Where along a call its cut button sits: near the caller, clear of the label in the middle. */
const CUT_AT = 0.28;
/** How far above the bottom of a card's outgoing side its handle sits, clear of arrows at the middle. */
const HANDLE_FROM_BOTTOM = 24;

interface DraftTweaksProps {
  /** Real calls on the draft's level that the draft leaves alone: each gets a button that takes it away. */
  removableCalls: PositionedCall[];
  /** Real cards on the draft's level: each that can call another gets a handle to draw that call. */
  cards: PositionedLayer[];
  /** "from->to" for every call the level has (and keeps) or the draft adds, so it is not drawn twice. */
  calls: ReadonlySet<string>;
  /** Right-to-left: the map flows from the right, so a card's outgoing side is its left. */
  rtl: boolean;
  onTweak: (delta: DesignDelta) => void;
  /** The card a call is being drawn from (its name), or null: the draft bar says what to do meanwhile. */
  onConnectingChange?: (fromName: string | null) => void;
}

interface Drag {
  pointerId: number;
  from: Point;
  moved: boolean;
}

/** The point a fraction of the way along a polyline. */
function pointAlong(points: Point[], fraction: number): Point {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y));
  let left = lengths.reduce((a, b) => a + b, 0) * fraction;
  for (let i = 0; i < lengths.length; i += 1) {
    const length = lengths[i]!;
    if (left <= length && length > 0) {
      const a = points[i]!;
      const b = points[i + 1]!;
      return { x: a.x + ((b.x - a.x) * left) / length, y: a.y + ((b.y - a.y) * left) / length };
    }
    left -= length;
  }
  return points[points.length - 1] ?? { x: 0, y: 0 };
}

/**
 * The three small changes made on the map itself while the draft is shown: scissors on a call take
 * it away, and a handle on a card's outgoing side draws a new call, by dragging it to the other card
 * or by pressing it and then choosing the card (which works from the keyboard too). They stay quiet
 * until pointed at or focused, so the draft's own marks remain the loudest thing on the level.
 */
export function DraftTweaks({ removableCalls, cards, calls, rtl, onTweak, onConnectingChange }: DraftTweaksProps) {
  const t = useT();
  const [fromId, setFromId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const lineRef = useRef<SVGLineElement | null>(null);
  const frameRef = useRef(0);
  const pointerRef = useRef<Point>({ x: 0, y: 0 });
  // Pressing the handle that is already choosing stops choosing (a press on another starts anew).
  const pressedActiveRef = useRef(false);
  const handleRefs = useRef(new Map<string, HTMLButtonElement>());
  const firstTargetRef = useRef<HTMLButtonElement | null>(null);
  const nameOf = (id: string) => cards.find((c) => c.id === id)?.layer.name ?? id;
  const targetsOf = (id: string) => cards.filter((c) => c.id !== id && !calls.has(`${id}->${c.id}`));

  const stop = useCallback((refocus: boolean) => {
    setFromId((prev) => {
      if (refocus && prev) handleRefs.current.get(prev)?.focus({ preventScroll: true });
      return null;
    });
    dragRef.current = null;
    setDragging(false);
    setOverId(null);
  }, []);

  // After a call drawn from the keyboard, focus goes back to where it started: the handle while it
  // is still there (the card may have nothing left to call), else the card itself.
  const refocusRef = useRef<string | null>(null);
  const focusSource = useCallback((id: string) => {
    const handle = handleRefs.current.get(id);
    const card = document.querySelector<HTMLElement>(`[data-testid='arch-layer'][data-layer-id="${CSS.escape(id)}"]`);
    (handle ?? card)?.focus({ preventScroll: true });
  }, []);

  const connect = useCallback(
    (from: string, to: string, fromKeyboard = false) => {
      stop(false);
      onTweak({ op: "add-call", fromId: from, toId: to });
      if (fromKeyboard) {
        refocusRef.current = from;
        focusSource(from);
        // A refused change never moves focus later, out of the blue.
        window.setTimeout(() => {
          if (refocusRef.current === from) refocusRef.current = null;
        }, 3000);
      }
    },
    [onTweak, stop, focusSource]
  );
  // The draft has changed (its handles with it): settle focus once more.
  useEffect(() => {
    const id = refocusRef.current;
    if (!id) return;
    refocusRef.current = null;
    focusSource(id);
  }, [cards, calls, focusSource]);

  // The card it is drawn from, or a card that can no longer call anything, ends choosing.
  useEffect(() => {
    if (fromId && (!cards.some((c) => c.id === fromId) || targetsOf(fromId).length === 0)) stop(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, calls, fromId, stop]);

  const fromName = fromId ? nameOf(fromId) : null;
  useEffect(() => {
    onConnectingChange?.(fromName);
  }, [fromName, onConnectingChange]);
  useEffect(() => () => onConnectingChange?.(null), [onConnectingChange]);

  // While choosing, Esc stops choosing (and nothing else: it is the newest surface), and a press
  // away from the cards does too.
  useEffect(() => {
    if (!fromId) return;
    const surface = openEscapeSurface();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !surface.isTop()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stop(true);
    };
    const onPress = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest("[data-connect-to], [data-connect-from]")) return;
      stop(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    return () => {
      surface.close();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
    };
  }, [fromId, stop]);

  // Pressing the handle (with the keyboard too) moves straight to the first card to choose,
  // without scrolling: the camera alone decides what the map shows.
  useEffect(() => {
    if (fromId && !dragging) firstTargetRef.current?.focus({ preventScroll: true });
  }, [fromId, dragging]);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const targetUnder = (x: number, y: number): string | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      const id = (el as HTMLElement).dataset?.connectTo;
      if (id) return id;
    }
    return null;
  };

  // The line follows the pointer once a frame, straight on the element; React hears only of a new card under it.
  const followPointer = () => {
    frameRef.current = 0;
    const drag = dragRef.current;
    const line = lineRef.current;
    if (!drag || !line) return;
    const { x, y } = pointerRef.current;
    line.setAttribute("x2", String(x));
    line.setAttribute("y2", String(y));
    const over = targetUnder(x, y);
    setOverId((prev) => (prev === over ? prev : over));
  };

  const targets = fromId ? targetsOf(fromId) : [];

  return (
    <>
      {removableCalls.map((call) => {
        const at = pointAlong(call.points, CUT_AT);
        const label = t("design.tweaks.removeCall", { from: nameOf(call.fromId), to: nameOf(call.toId) });
        return (
          <button
            key={`cut:${call.id}`}
            type="button"
            className="fl-draft-tweak-cut fl-draft-only"
            data-testid="draft-tweak-cut"
            data-call={`${call.fromId}->${call.toId}`}
            aria-label={label}
            title={label}
            style={{ left: `${at.x}px`, top: `${at.y}px` }}
            onClick={(e) => {
              e.stopPropagation();
              onTweak({ op: "remove-call", fromId: call.fromId, toId: call.toId });
            }}
          >
            <Scissors size={10} strokeWidth={2.5} aria-hidden="true" />
          </button>
        );
      })}

      {cards
        .filter((card) => targetsOf(card.id).length > 0)
        .map((card) => (
          <button
            key={`connect:${card.id}`}
            ref={(el) => {
              if (el) handleRefs.current.set(card.id, el);
              else handleRefs.current.delete(card.id);
            }}
            type="button"
            className={`fl-draft-tweak-handle fl-draft-only${fromId === card.id ? " is-connecting" : ""}`}
            data-testid="draft-tweak-connect"
            data-connect-from={card.id}
            aria-label={t("design.tweaks.connect", { name: card.layer.name })}
            aria-pressed={fromId === card.id}
            title={t("design.tweaks.connectHint", { name: card.layer.name })}
            style={{
              left: `${rtl ? card.bounds.x : card.bounds.x + card.bounds.width}px`,
              top: `${card.bounds.y + card.bounds.height - HANDLE_FROM_BOTTOM}px`
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              pressedActiveRef.current = fromId === card.id;
              const box = e.currentTarget.getBoundingClientRect();
              dragRef.current = {
                pointerId: e.pointerId,
                from: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
                moved: false
              };
              pointerRef.current = { x: e.clientX, y: e.clientY };
              setFromId(card.id);
            }}
            onPointerMove={(e) => {
              const drag = dragRef.current;
              if (!drag || drag.pointerId !== e.pointerId) return;
              pointerRef.current = { x: e.clientX, y: e.clientY };
              if (!drag.moved && Math.hypot(e.clientX - drag.from.x, e.clientY - drag.from.y) > DRAG_START_PX) {
                drag.moved = true;
                setDragging(true);
              }
              if (drag.moved && !frameRef.current) frameRef.current = requestAnimationFrame(followPointer);
            }}
            onPointerUp={(e) => {
              const drag = dragRef.current;
              if (!drag || drag.pointerId !== e.pointerId) return;
              if (!drag.moved) {
                dragRef.current = null;
                // A press without a drag: now choose the card, or stop when it was already choosing.
                if (pressedActiveRef.current) stop(false);
                return;
              }
              const to = targetUnder(e.clientX, e.clientY);
              if (to) connect(card.id, to);
              else stop(false);
            }}
            onPointerCancel={() => stop(false)}
            onClick={(e) => {
              e.stopPropagation();
              // Pointer presses are handled above; this is Enter or Space.
              if (e.detail === 0) {
                if (fromId === card.id) stop(true);
                else setFromId(card.id);
              }
            }}
          >
            <ArrowRight size={11} strokeWidth={2.75} className="fl-flip-rtl" aria-hidden="true" />
          </button>
        ))}

      {fromId &&
        targets.map((card, i) => (
          <button
            key={`connect-to:${card.id}`}
            ref={i === 0 ? firstTargetRef : undefined}
            type="button"
            className={`fl-draft-tweak-target fl-draft-only${overId === card.id ? " is-over" : ""}`}
            data-testid="draft-tweak-target"
            data-connect-to={card.id}
            aria-label={t("design.tweaks.connectTo", { from: nameOf(fromId), to: card.layer.name })}
            style={{
              left: `${card.bounds.x}px`,
              top: `${card.bounds.y}px`,
              width: `${card.bounds.width}px`,
              height: `${card.bounds.height}px`
            }}
            onClick={(e) => {
              e.stopPropagation();
              connect(fromId, card.id, e.detail === 0);
            }}
          />
        ))}

      {fromName && (
        <p className="fl-visually-hidden" role="status" data-testid="draft-tweak-status">
          {t("design.tweaks.connecting", { name: fromName })}
        </p>
      )}

      {dragging &&
        dragRef.current &&
        createPortal(
          <svg className="fl-draft-tweak-drag" aria-hidden="true">
            <line
              ref={lineRef}
              x1={dragRef.current.from.x}
              y1={dragRef.current.from.y}
              x2={pointerRef.current.x}
              y2={pointerRef.current.y}
            />
          </svg>,
          document.body
        )}
    </>
  );
}
