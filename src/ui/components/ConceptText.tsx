import { Fragment, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Lightbulb, Sparkles, X } from "lucide-react";
import {
  conceptCategoryKey,
  segmentTextWithConcepts,
  type ConceptDefinition
} from "../concepts";
import { useT } from "../i18n";
import { HighlightedCodeBlock } from "./HighlightedCode";

interface ActiveConceptPopup {
  concept: ConceptDefinition;
  rect: { top: number; bottom: number; left: number; width: number };
}

type ConceptPopupListener = (popup: ActiveConceptPopup | null) => void;

let currentConceptPopup: ActiveConceptPopup | null = null;
const popupListeners = new Set<ConceptPopupListener>();

export function isConceptPopupOpen(): boolean {
  return currentConceptPopup !== null;
}

export function closeConceptPopup(): void {
  if (!currentConceptPopup) return;
  currentConceptPopup = null;
  for (const fn of popupListeners) {
    fn(null);
  }
}

function openConceptPopup(
  concept: ConceptDefinition,
  el: HTMLElement
): void {
  const r = el.getBoundingClientRect();
  currentConceptPopup = {
    concept,
    rect: {
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      width: r.width
    }
  };
  for (const fn of popupListeners) {
    fn(currentConceptPopup);
  }
}

export interface ConceptTextProps {
  text?: string | null;
  className?: string;
}

const INLINE_CODE_PATTERN = /(`[^`]+`)/;

/** Concept prose with each `code` span isolated left-to-right, so it never reorders Hebrew around it. */
function ConceptProse({ text }: { text: string }) {
  return (
    <>
      {text.split(INLINE_CODE_PATTERN).map((part, idx) =>
        idx % 2 === 1 ? (
          <bdi key={idx} dir="ltr">
            {part}
          </bdi>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        )
      )}
    </>
  );
}

export function ConceptText({ text, className }: ConceptTextProps) {
  const t = useT();
  const [hovered, setHovered] = useState<{
    concept: ConceptDefinition;
    x: number;
    y: number;
    placeBelow: boolean;
  } | null>(null);

  const segments = useMemo(
    () => (text ? segmentTextWithConcepts(text) : []),
    [text]
  );

  if (!text) {
    return null;
  }

  const hasConcepts = segments.some((s) => s.kind === "concept");
  if (!hasConcepts) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  return (
    <>
      <span className={className}>
        {segments.map((seg, idx) =>
          seg.kind === "text" ? (
            <Fragment key={idx}>{seg.text}</Fragment>
          ) : (
            <span
              key={idx}
              className="fl-concept-term"
              role="button"
              tabIndex={0}
              aria-label={t("concepts.tooltip.termAria", {
                term: seg.concept.term,
                fullName: seg.concept.fullName
              })}
              onMouseEnter={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const centerX = Math.min(
                  Math.max(160, r.left + r.width / 2),
                  (typeof window !== "undefined" ? window.innerWidth : 1200) - 160
                );
                const placeBelow = r.top < 118;
                setHovered({
                  concept: seg.concept,
                  x: centerX,
                  y: placeBelow ? r.bottom + 8 : r.top - 8,
                  placeBelow
                });
              }}
              onMouseLeave={() => setHovered(null)}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setHovered(null);
                openConceptPopup(seg.concept, e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  e.preventDefault();
                  setHovered(null);
                  openConceptPopup(seg.concept, e.currentTarget);
                }
              }}
            >
              {seg.text}
            </span>
          )
        )}
      </span>

      {hovered &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className={`fl-concept-tooltip ${
              hovered.placeBelow ? "is-below" : "is-above"
            }`}
            role="tooltip"
            style={{
              left: `${hovered.x}px`,
              top: `${hovered.y}px`
            }}
          >
            <div className="fl-concept-tooltip-top">
              <span className="fl-concept-badge" dir="ltr">
                {hovered.concept.term}
              </span>
              <span className="fl-concept-fullname" dir="ltr">
                {hovered.concept.fullName}
              </span>
            </div>
            <p className="fl-concept-tooltip-body">
              <ConceptProse text={hovered.concept.shortTip} />
            </p>
            <span className="fl-concept-tooltip-cta">
              {t("concepts.tooltip.cta")}
            </span>
          </div>,
          document.body
        )}
    </>
  );
}

export interface ConceptOverlayHostProps {
  onAskAboutConcept?: (term: string, fullName: string) => void;
}

export function ConceptOverlayHost({
  onAskAboutConcept
}: ConceptOverlayHostProps) {
  const t = useT();
  const [popup, setPopup] = useState<ActiveConceptPopup | null>(
    currentConceptPopup
  );

  useEffect(() => {
    const listener: ConceptPopupListener = (next) => setPopup(next);
    popupListeners.add(listener);
    return () => {
      popupListeners.delete(listener);
    };
  }, []);

  if (!popup || typeof document === "undefined") {
    return null;
  }

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 860;
  const cardWidth = Math.min(392, vw - 24);
  const left = Math.max(
    12,
    Math.min(popup.rect.left - 24, vw - cardWidth - 12)
  );
  const fitsBelow = popup.rect.bottom + 330 < vh;
  const top = fitsBelow
    ? Math.max(12, popup.rect.bottom + 10)
    : Math.max(12, Math.min(popup.rect.top - 290, vh - 340));

  const { concept } = popup;

  return createPortal(
    <div
      className="fl-concept-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeConceptPopup();
        }
      }}
    >
      <div
        className="fl-concept-modal-card"
        role="dialog"
        aria-modal="false"
        aria-label={`${concept.term} — ${concept.fullName}`}
        style={{
          width: `${cardWidth}px`,
          left: `${left}px`,
          top: `${top}px`
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fl-concept-modal-header">
          <div className="fl-concept-modal-title-wrap">
            <div className="fl-concept-modal-badges">
              <span className="fl-concept-badge is-lg" dir="ltr">
                {concept.term}
              </span>
              <span className="fl-concept-category">
                {t(conceptCategoryKey(concept.category))}
              </span>
            </div>
            <h3 className="fl-concept-modal-title">
              <bdi>{concept.fullName}</bdi>
            </h3>
          </div>

          <button
            type="button"
            className="fl-icon-ghost-btn"
            onClick={() => closeConceptPopup()}
            aria-label={t("concepts.popup.closeAria")}
          >
            <X size={15} />
          </button>
        </div>

        <div className="fl-concept-modal-body">
          <div className="fl-concept-section">
            <div className="fl-concept-section-label">
              <BookOpen size={12} />
              <span>{t("concepts.popup.meaningHeading")}</span>
            </div>
            <p className="fl-concept-section-text">
              <ConceptProse text={concept.detailedExplanation} />
            </p>
          </div>

          <div className="fl-concept-example-box">
            <div className="fl-concept-section-label is-example">
              <Lightbulb size={12} />
              <span>{t("concepts.popup.exampleHeading")}</span>
            </div>
            <p className="fl-concept-section-text">
              <ConceptProse text={concept.concreteExample} />
            </p>
            {concept.exampleSnippet && (
              <HighlightedCodeBlock
                code={concept.exampleSnippet}
                filePathOrHint={concept.exampleLang ?? "ts"}
                showLineNumbers={false}
                className="fl-concept-code-snippet"
              />
            )}
          </div>
        </div>

        {onAskAboutConcept && (
          <div className="fl-concept-modal-footer">
            <button
              type="button"
              className="fl-concept-ask-btn"
              onClick={() => {
                closeConceptPopup();
                onAskAboutConcept(concept.term, concept.fullName);
              }}
            >
              <Sparkles size={12} />
              <span>{t("concepts.popup.askAi", { term: concept.term })}</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
