import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDownRight, Code2, MessageSquare, Sparkles, Wrench, X } from "lucide-react";
import { CHROME_GAP, useChromeSafeZone } from "../chromeSafeZone";
import {
  placeContextCard,
  resolveContextCard,
  type ComposerScope,
  type ContextCardPlacement,
  type Rect
} from "../contextCard";
import { resolveTextDir } from "../i18n";
import type {
  FlowLensSnapshot,
  FlowScenario,
  SelectedElement,
  UiLanguage
} from "../types";

export interface ContextCardProps {
  snapshot: FlowLensSnapshot;
  scenarios: FlowScenario[];
  selected: SelectedElement;
  language: UiLanguage;
  /** Element the user clicked to select, used to keep it visible when it has no map id. */
  fallbackAnchor?: Element | null;
  onClose: () => void;
  onDiveIn: (el: SelectedElement) => void;
  onViewCode: (el: SelectedElement) => void;
  onAsk: (scope: ComposerScope) => void;
  onChange: (scope: ComposerScope) => void;
  onOpenImprovement: (improvementId: string) => void;
}

const CARD_WIDTH = 360;
const CARD_VIEWPORT_SHARE = 0.46;

function escapeAttr(value: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value;
}

function firstVisibleRect(selector: string): Rect | null {
  for (const el of Array.from(document.querySelectorAll(selector))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    }
  }
  return null;
}

/** Where the selected item is on screen right now, so the card never sits on it. */
function findSelectedRect(
  selected: SelectedElement,
  fallbackAnchor: Element | null | undefined
): Rect | null {
  let rect: Rect | null = null;
  if (selected.kind === "scenario") {
    rect = firstVisibleRect(`[data-flow-region-id="${escapeAttr(selected.id)}"]`);
  } else if (selected.kind === "step") {
    rect = firstVisibleRect(`[data-step-card-id="${escapeAttr(selected.stepId)}"]`);
  } else if (selected.kind === "rule") {
    rect =
      firstVisibleRect(`[data-rule-id="${escapeAttr(selected.ruleId)}"]`) ??
      firstVisibleRect(`[data-step-card-id="${escapeAttr(selected.stepId)}"]`);
  }
  if (rect || !fallbackAnchor?.isConnected) return rect;
  const r = fallbackAnchor.getBoundingClientRect();
  return r.width > 0 && r.height > 0
    ? { x: r.left, y: r.top, width: r.width, height: r.height }
    : null;
}

/**
 * The single contextual card for whatever is selected on the map: what it is, what it does
 * for someone, what changed and why, improvement suggestions, and the four next actions.
 */
export function ContextCard({
  snapshot,
  scenarios,
  selected,
  language,
  fallbackAnchor,
  onClose,
  onDiveIn,
  onViewCode,
  onAsk,
  onChange,
  onOpenImprovement
}: ContextCardProps) {
  const model = useMemo(
    () => resolveContextCard(snapshot, selected, scenarios),
    [snapshot, selected, scenarios]
  );
  const { insets, viewportWidth, viewportHeight } = useChromeSafeZone();
  const cardRef = useRef<HTMLElement | null>(null);
  const [placement, setPlacement] = useState<ContextCardPlacement | null>(null);
  const cardWidth = Math.min(
    CARD_WIDTH,
    Math.round(viewportWidth * CARD_VIEWPORT_SHARE)
  );

  const reposition = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    const dock = document.querySelector("[data-testid='chrome-composer-dock']");
    const dockTop = dock?.getBoundingClientRect().top;
    const next = placeContextCard({
      viewport: { width: window.innerWidth, height: window.innerHeight },
      insets,
      card: { width: cardWidth, height: card.scrollHeight },
      bottomLimit: dockTop && dockTop > 0 ? dockTop - CHROME_GAP : undefined,
      avoid: findSelectedRect(selected, fallbackAnchor)
    });
    setPlacement((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.maxHeight === next.maxHeight
        ? prev
        : next
    );
  }, [insets, cardWidth, selected, fallbackAnchor]);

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

  if (!model) return null;

  const titleDir = resolveTextDir(model.title, language);

  return (
    <aside
      ref={cardRef}
      className="fl-context-card fl-glass-surface"
      data-testid="context-card"
      data-side={placement?.side ?? "right"}
      aria-label={`${model.kindLabel}: ${model.title}`}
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
          aria-label="Close card"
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
            dir={resolveTextDir(model.sentence, language)}
          >
            {model.sentence}
          </p>
        )}

        {model.whatChanged && (
          <section className="fl-context-card-section" data-testid="context-card-changed">
            <h3>What changed</h3>
            <p dir={resolveTextDir(model.whatChanged, language)}>{model.whatChanged}</p>
          </section>
        )}
        {model.why && (
          <section className="fl-context-card-section" data-testid="context-card-why">
            <h3>Why</h3>
            <p dir={resolveTextDir(model.why, language)}>{model.why}</p>
          </section>
        )}

        {model.improvements.length > 0 && (
          <section className="fl-context-card-improvements" data-testid="context-card-improvements">
            <h3>
              <Sparkles size={12} />
              <span>Could be better</span>
            </h3>
            {model.improvements.map((imp) => (
              <button
                key={imp.id}
                type="button"
                className="fl-context-card-improvement"
                dir={resolveTextDir(imp.title, language)}
                onClick={() => onOpenImprovement(imp.id)}
              >
                {imp.title}
              </button>
            ))}
          </section>
        )}
      </div>

      <footer className="fl-context-card-actions" data-testid="context-card-actions">
        <button
          type="button"
          className="fl-context-card-action"
          disabled={!model.canDive}
          title={model.canDive ? undefined : "Nothing deeper to open here"}
          onClick={() => onDiveIn(selected)}
        >
          <ArrowDownRight size={14} />
          <span>Dive in</span>
        </button>
        <button
          type="button"
          className="fl-context-card-action"
          disabled={!model.canViewCode}
          title={model.canViewCode ? undefined : "No source file for this item"}
          onClick={() => onViewCode(selected)}
        >
          <Code2 size={14} />
          <span>View code</span>
        </button>
        <button
          type="button"
          className="fl-context-card-action"
          onClick={() => onAsk(model.scope)}
        >
          <MessageSquare size={14} />
          <span>Ask about this</span>
        </button>
        <button
          type="button"
          className="fl-context-card-action is-change"
          onClick={() => onChange(model.scope)}
        >
          <Wrench size={14} />
          <span>Change this</span>
        </button>
      </footer>
    </aside>
  );
}
