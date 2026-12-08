import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDownRight, Code2, Footprints, MessageSquare, PenLine, Sparkles, X } from "lucide-react";
import { archCallSelectionId } from "../architecture";
import { CHROME_GAP, useChromeSafeZone } from "../chromeSafeZone";
import {
  placeContextCard,
  resolveContextCard,
  type ComposerScope,
  type ContextCardPlacement,
  type Rect
} from "../contextCard";
import { resolveTextDir, useI18n } from "../i18n";
import type {
  MoleCodeSnapshot,
  FlowScenario,
  SelectedElement
} from "../types";

export interface ContextCardProps {
  snapshot: MoleCodeSnapshot;
  scenarios: FlowScenario[];
  selected: SelectedElement;
  /** Element the user clicked to select, used to keep it visible when it has no map id. */
  fallbackAnchor?: Element | null;
  onClose: () => void;
  onDiveIn: (el: SelectedElement) => void;
  onViewCode: (el: SelectedElement) => void;
  onAsk: (scope: ComposerScope) => void;
  onChange: (scope: ComposerScope) => void;
  onOpenImprovement: (improvementId: string) => void;
  /** Walks a journey with the mole; offered in place of Dive in where a journey has no deeper level. */
  onWalk?: (flowId: string, fromLayerId?: string) => void;
  /** A Uses / Used by row is pointed at: the map lights that arrow (null when it is left). */
  onHoverCall?: (call: LayerCallRef | null) => void;
  /** A Uses / Used by row is clicked: go to that layer, keeping the arrow between them lit. */
  onOpenCall?: (call: LayerCallRef, layerId: string) => void;
  /** Selects something else from the card: the other call of a two-way arrow. */
  onSelect?: (el: SelectedElement) => void;
}

/** One arrow between two sibling layers, by the ids of its ends. */
export interface LayerCallRef {
  fromId: string;
  toId: string;
}

const CARD_WIDTH = 360;
const CARD_VIEWPORT_SHARE = 0.46;

/** Layers, flows, steps and rules are kept clear by the map, which pans them out of the card's band. */
function isRevealedByMap(selected: SelectedElement): boolean {
  return (
    selected.kind === "layer" ||
    selected.kind === "scenario" ||
    selected.kind === "step" ||
    selected.kind === "rule"
  );
}

/** Where a selected item the map does not move is on screen, so the card never sits on it. */
function findSelectedRect(
  selected: SelectedElement,
  fallbackAnchor: Element | null | undefined
): Rect | null {
  if (isRevealedByMap(selected) || !fallbackAnchor?.isConnected) return null;
  const r = fallbackAnchor.getBoundingClientRect();
  return r.width > 0 && r.height > 0
    ? { x: r.left, y: r.top, width: r.width, height: r.height }
    : null;
}

/**
 * The single contextual card for whatever is selected on the map: what it is, what it does
 * for someone, what changed and why, improvement suggestions, and the four next actions.
 */
/** How many times a card has been opened, so each opening can be told from the last. */
let cardOpenings = 0;

export function ContextCard({
  snapshot,
  scenarios,
  selected,
  fallbackAnchor,
  onClose,
  onDiveIn,
  onViewCode,
  onAsk,
  onChange,
  onOpenImprovement,
  onWalk,
  onHoverCall,
  onOpenCall,
  onSelect
}: ContextCardProps) {
  const { t, language } = useI18n();
  const model = useMemo(
    () => resolveContextCard(snapshot, selected, scenarios),
    // `language` re-derives the card's labels after a language switch.
    [snapshot, selected, scenarios, language]
  );
  const { insetsWithoutPanel, dir, viewportWidth, viewportHeight, setRightPanelWidth } =
    useChromeSafeZone();
  // The card docks at the inline end: the right edge, or the left one in a right-to-left interface.
  const dockSide = dir === "rtl" ? "left" : "right";
  const cardRef = useRef<HTMLElement | null>(null);
  // Each opening of the card is a new one, even about the same thing.
  const [openedAs] = useState(() => ++cardOpenings);
  const [placement, setPlacement] = useState<ContextCardPlacement | null>(null);
  const cardWidth = Math.min(
    CARD_WIDTH,
    Math.round(viewportWidth * CARD_VIEWPORT_SHARE)
  );

  // Reserve the docked band while the card is open, so the map keeps its content out of it. A
  // selection the map no longer has (its layer went away when the AI's map landed) shows no card.
  const hasModel = Boolean(model);
  useLayoutEffect(() => {
    if (!hasModel) return;
    setRightPanelWidth(cardWidth);
    return () => setRightPanelWidth(0);
  }, [cardWidth, setRightPanelWidth, hasModel]);

  const reposition = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    const dock = document.querySelector("[data-testid='chrome-composer-dock']");
    const dockTop = dock?.getBoundingClientRect().top;
    const next = placeContextCard({
      viewport: { width: window.innerWidth, height: window.innerHeight },
      // The card sits in the band it reserved, against the chrome edge.
      insets: insetsWithoutPanel,
      card: { width: cardWidth, height: card.scrollHeight },
      bottomLimit: dockTop && dockTop > 0 ? dockTop - CHROME_GAP : undefined,
      avoid: findSelectedRect(selected, fallbackAnchor),
      preferredSide: dockSide
    });
    setPlacement((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.maxHeight === next.maxHeight &&
      prev.side === next.side
        ? prev
        : next
    );
  }, [insetsWithoutPanel, cardWidth, selected, fallbackAnchor, dockSide]);

  useLayoutEffect(() => {
    reposition();
  }, [reposition, model, viewportWidth, viewportHeight]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    const dock = document.querySelector("[data-testid='chrome-composer-dock']");
    const mapRoot = document.querySelector(".fl-world-viewport")?.parentElement;
    const resizeObserver = new ResizeObserver(() => reposition());
    if (card) resizeObserver.observe(card);
    if (dock) resizeObserver.observe(dock);
    // Re-check once the camera settles (the map drops `is-interacting`), never per frame.
    const mutationObserver = new MutationObserver(() => {
      if (!mapRoot?.classList.contains("is-interacting")) reposition();
    });
    if (mapRoot) {
      mutationObserver.observe(mapRoot, { attributes: true, attributeFilter: ["class"] });
    }
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [reposition]);

  // A row pointed at when the card closes, or shows something else, must not leave its arrow lit.
  useLayoutEffect(() => () => onHoverCall?.(null), [onHoverCall, selected]);

  if (!model) return null;

  const titleDir = resolveTextDir(model.title);

  return (
    <aside
      ref={cardRef}
      className="fl-context-card fl-glass-surface"
      data-testid="context-card"
      // What the card is about, so other surfaces can tell this card from the one before it.
      data-selected={`${openedAs}:${JSON.stringify(selected)}`}
      data-side={placement?.side ?? dockSide}
      aria-label={t("contextCard.card.ariaLabel", {
        kind: model.kindLabel,
        title: model.title
      })}
      style={{
        width: `${cardWidth}px`,
        left: placement ? `${placement.left}px` : undefined,
        right: placement ? "auto" : undefined,
        top: placement ? `${placement.top}px` : undefined,
        maxHeight: placement ? `${placement.maxHeight}px` : undefined,
        visibility: placement ? "visible" : "hidden"
      }}
    >
      <header className="fl-context-card-head">
        <span className="fl-context-card-kind">{model.kindLabel}</span>
        <button
          type="button"
          className="fl-icon-ghost-btn"
          onClick={onClose}
          aria-label={t("contextCard.card.close")}
        >
          <X size={14} />
        </button>
      </header>

      <div className="fl-context-card-body">
        <h2 className="fl-context-card-title" dir={titleDir} data-testid="context-card-title">
          {model.title}
        </h2>
        {model.sentence && (
          <p
            className="fl-context-card-sentence"
            dir={resolveTextDir(model.sentence)}
          >
            {model.sentence}
          </p>
        )}

        {model.directions && (
          <div
            className="fl-context-card-directions"
            role="group"
            aria-label={t("contextCard.call.which")}
            data-testid="context-card-directions"
          >
            {model.directions.map((d) => (
              <button
                key={`${d.fromId}->${d.toId}`}
                type="button"
                className="fl-context-card-direction"
                data-testid="context-card-direction"
                data-from={d.fromId}
                data-to={d.toId}
                aria-pressed={d.active}
                onClick={() =>
                  !d.active &&
                  onSelect?.({ kind: "edge", id: archCallSelectionId(d.fromId, d.toId), label: d.label, summary: d.why })
                }
              >
                <bdi>{d.label}</bdi>
              </button>
            ))}
          </div>
        )}

        {model.calls && (model.calls.out.length > 0 || model.calls.in.length > 0) && (
          <div className="fl-context-card-relations" data-testid="context-card-calls">
            {(
              [
                ["out", model.calls.out, "contextCard.sections.uses"],
                ["in", model.calls.in, "contextCard.sections.usedBy"]
              ] as const
            ).map(([direction, items, heading]) =>
              items.length === 0 ? null : (
                <section
                  key={direction}
                  className="fl-context-card-section"
                  data-testid={`context-card-${direction === "out" ? "uses" : "used-by"}`}
                >
                  <h3>{t(heading)}</h3>
                  <ul className="fl-context-card-calls">
                    {items.map((c) => {
                      const call =
                        direction === "out"
                          ? { fromId: model.scope.targetId, toId: c.layerId }
                          : { fromId: c.layerId, toId: model.scope.targetId };
                      return (
                        <li key={c.layerId}>
                          <button
                            type="button"
                            className="fl-context-card-call"
                            data-testid={`context-card-call-${direction}`}
                            data-layer-id={c.layerId}
                            title={t("architecture.flyTo", { name: c.name })}
                            onMouseEnter={() => onHoverCall?.(call)}
                            onMouseLeave={() => onHoverCall?.(null)}
                            onFocus={() => onHoverCall?.(call)}
                            onBlur={() => onHoverCall?.(null)}
                            onClick={() => onOpenCall?.(call, c.layerId)}
                          >
                            <b>
                              <bdi>{c.name}</bdi>
                            </b>
                            {c.why && <span dir={resolveTextDir(c.why)}>{c.why}</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )
            )}
          </div>
        )}

        {model.whatChanged && (
          <section className="fl-context-card-section" data-testid="context-card-changed">
            <h3>{t("contextCard.sections.whatChanged")}</h3>
            <p dir={resolveTextDir(model.whatChanged)}>{model.whatChanged}</p>
          </section>
        )}
        {model.why && (
          <section className="fl-context-card-section" data-testid="context-card-why">
            <h3>{t("contextCard.sections.why")}</h3>
            <p dir={resolveTextDir(model.why)}>{model.why}</p>
          </section>
        )}

        {model.improvements.length > 0 && (
          <section className="fl-context-card-improvements" data-testid="context-card-improvements">
            <h3>
              <Sparkles size={12} />
              <span>{t("contextCard.sections.couldBeBetter")}</span>
            </h3>
            {model.improvements.map((imp) => (
              <button
                key={imp.id}
                type="button"
                className="fl-context-card-improvement"
                dir={resolveTextDir(imp.title)}
                onClick={() => onOpenImprovement(imp.id)}
              >
                {imp.title}
              </button>
            ))}
          </section>
        )}
      </div>

      <footer className="fl-context-card-actions" data-testid="context-card-actions">
        {selected.kind === "scenario" && onWalk && !model.canDive ? (
          <button
            type="button"
            className="fl-context-card-action is-walk"
            data-testid="context-card-walk"
            title={t("walkthrough.entryTitle")}
            onClick={() => onWalk(selected.id, selected.fromLayerId)}
          >
            <Footprints size={14} />
            <span>{t("contextCard.actions.walk")}</span>
          </button>
        ) : (
          <button
            type="button"
            className="fl-context-card-action"
            disabled={!model.canDive}
            title={model.canDive ? undefined : t("contextCard.actions.nothingDeeper")}
            onClick={() => onDiveIn(selected)}
          >
            <ArrowDownRight size={14} className="fl-flip-rtl" />
            <span>{t("contextCard.actions.diveIn")}</span>
          </button>
        )}
        <button
          type="button"
          className="fl-context-card-action"
          disabled={!model.canViewCode}
          title={model.canViewCode ? undefined : t("contextCard.actions.noSourceFile")}
          onClick={() => onViewCode(selected)}
        >
          <Code2 size={14} />
          <span>{t("contextCard.actions.viewCode")}</span>
        </button>
        <button
          type="button"
          className="fl-context-card-action"
          onClick={() => onAsk(model.scope)}
        >
          <MessageSquare size={14} />
          <span>{t("contextCard.actions.ask")}</span>
        </button>
        <button
          type="button"
          className="fl-context-card-action is-change"
          onClick={() => onChange(model.scope)}
        >
          <PenLine size={14} />
          <span>{t("contextCard.actions.change")}</span>
        </button>
      </footer>
    </aside>
  );
}
