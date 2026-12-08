import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, X } from "lucide-react";
import { useT } from "../i18n";
import type { PositionedCall, PositionedLayer } from "../architectureLayout";
import type { DesignDelta } from "../types";

/** How far the pointer moves before a press on a handle becomes a drag. */
const DRAG_START_PX = 6;

interface DraftTweaksProps {
  /** Real calls on the draft's level that the draft leaves alone: each gets a × that takes it away. */
  removableCalls: PositionedCall[];
  /** Real cards on the draft's level: each gets a handle to draw a call from it to another of them. */
  cards: PositionedLayer[];
  /** "from->to" for every call the level has or the draft adds, so it is not drawn twice. */
  calls: ReadonlySet<string>;
  onTweak: (delta: DesignDelta) => void;
}

interface Drag {
  pointerId: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  moved: boolean;
}

/**
 * The three small changes made on the map itself while the draft is shown: a × on a call takes it
 * away, and a handle on a card's edge draws a new call, by dragging it to the other card or by
 * pressing it and then choosing the card (which works from the keyboard too). Everything here is
 * visible on the draft; nothing hides behind a gesture.
 */
export function DraftTweaks({ removableCalls, cards, calls, onTweak }: DraftTweaksProps) {
  const t = useT();
  const [fromId, setFromId] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const handleRefs = useRef(new Map<string, HTMLButtonElement>());
  const firstTargetRef = useRef<HTMLButtonElement | null>(null);
  const nameOf = (id: string) => cards.find((c) => c.id === id)?.layer.name ?? id;

  const stop = useCallback((refocus: boolean) => {
    setFromId((prev) => {
      if (refocus && prev) handleRefs.current.get(prev)?.focus({ preventScroll: true });
      return null;
    });
    setDrag(null);
    setOverId(null);
  }, []);

  const connect = useCallback(
    (from: string, to: string) => {
      stop(false);
      onTweak({ op: "add-call", fromId: from, toId: to });
    },
    [onTweak, stop]
  );

  // While choosing, Esc stops choosing (and nothing else), and a press away from the cards does too.
  useEffect(() => {
    if (!fromId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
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
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
    };
  }, [fromId, stop]);

  // Pressing the handle (with the keyboard too) moves straight to the first card to choose.
  useEffect(() => {
    // Without scrolling: the camera alone decides what the map shows.
    if (fromId && !drag) firstTargetRef.current?.focus({ preventScroll: true });
  }, [fromId, drag]);

  const targetUnder = (x: number, y: number): string | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      const id = (el as HTMLElement).dataset?.connectTo;
      if (id) return id;
    }
    return null;
  };

  const source = fromId ? cards.find((c) => c.id === fromId) : undefined;
  const targets = fromId ? cards.filter((c) => c.id !== fromId && !calls.has(`${fromId}->${c.id}`)) : [];
  let firstTarget = true;

  return (
    <>
      {removableCalls.map((call) => (
        <button
          key={`cut:${call.id}`}
          type="button"
          className="fl-draft-tweak-cut fl-draft-only"
          data-testid="draft-tweak-cut"
          data-call={`${call.fromId}->${call.toId}`}
          aria-label={t("design.tweaks.removeCall", { from: nameOf(call.fromId), to: nameOf(call.toId) })}
          title={t("design.tweaks.removeCall", { from: nameOf(call.fromId), to: nameOf(call.toId) })}
          style={{ left: `${call.labelAt.x}px`, top: `${call.labelAt.y}px` }}
          onClick={(e) => {
            e.stopPropagation();
            onTweak({ op: "remove-call", fromId: call.fromId, toId: call.toId });
          }}
        >
          <X size={11} strokeWidth={3} aria-hidden="true" />
        </button>
      ))}

      {cards.map((card) => (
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
            left: `${card.bounds.x + card.bounds.width}px`,
            top: `${card.bounds.y + card.bounds.height / 2}px`
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            const box = e.currentTarget.getBoundingClientRect();
            setFromId(card.id);
            setDrag({
              pointerId: e.pointerId,
              from: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
              to: { x: e.clientX, y: e.clientY },
              moved: false
            });
          }}
          onPointerMove={(e) => {
            if (!drag || drag.pointerId !== e.pointerId) return;
            const moved =
              drag.moved || Math.hypot(e.clientX - drag.from.x, e.clientY - drag.from.y) > DRAG_START_PX;
            setDrag({ ...drag, to: { x: e.clientX, y: e.clientY }, moved });
            setOverId(moved ? targetUnder(e.clientX, e.clientY) : null);
          }}
          onPointerUp={(e) => {
            if (!drag || drag.pointerId !== e.pointerId) return;
            if (!drag.moved) {
              // A press without a drag: now choose the card.
              setDrag(null);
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
          <ArrowRight size={11} strokeWidth={2.75} aria-hidden="true" />
        </button>
      ))}

      {fromId &&
        targets.map((card) => {
          const first = firstTarget;
          firstTarget = false;
          return (
            <button
              key={`connect-to:${card.id}`}
              ref={first ? firstTargetRef : undefined}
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
                connect(fromId, card.id);
              }}
            />
          );
        })}

      {source && (
        <p
          className="fl-draft-tweak-status fl-draft-only"
          role="status"
          data-testid="draft-tweak-status"
          dir="auto"
          style={{ left: `${source.bounds.x}px`, top: `${source.bounds.y}px`, width: `${source.bounds.width}px` }}
        >
          {t("design.tweaks.connecting", { name: source.layer.name })}
        </p>
      )}

      {drag?.moved &&
        createPortal(
          <svg className="fl-draft-tweak-drag" aria-hidden="true">
            <line x1={drag.from.x} y1={drag.from.y} x2={drag.to.x} y2={drag.to.y} />
          </svg>,
          document.body
        )}
    </>
  );
}
