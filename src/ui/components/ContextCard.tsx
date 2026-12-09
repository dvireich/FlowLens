import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDownRight, Code2, Footprints, Info, MessageSquare, PenLine, Sparkles, X } from "lucide-react";
import { architectureTreeKey, fetchLayerExplanation, snapshotAnalysisOf } from "../api";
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
  LayerExplanationPart,
  LayerExplanationResponse,
  SelectedElement
} from "../types";
import { WorkingLine } from "./WorkingLine";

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
  /** Selects something else from the card: the other call of a two-way arrow, or another step of the central flow. */
  onSelect?: (el: SelectedElement) => void;
  /** One of a layer's parts is clicked: a sub-layer shows on the map, a module opens its code. */
  onOpenPart?: (part: LayerExplanationPart, layerId: string) => void;
  /** Opens one file's code (a step of the central flow lists the files that do it). */
  onOpenFile?: (filePath: string) => void;
}

/** One arrow between two sibling layers, by the ids of its ends. */
export interface LayerCallRef {
  fromId: string;
  toId: string;
}

/** The selected layer's explanation, which map, language and ask it answers, and when the wait began. */
interface ExplanationState {
  /** Layer, map (reading and tree), language and retry it was asked for; shown only while all still hold. */
  key: string;
  response: LayerExplanationResponse;
  startedAt: number;
  /** The ask ended without an answer for this map (it moved on): no line, and nothing said to have failed. */
  ended?: boolean;
}

/** How long a selection must hold before the AI is asked to write (clicking through layers asks nothing). */
const SETTLE_MS = 400;
/** How often the card looks whether the explanation still waits its turn or is being written. */
const PHASE_POLL_MS = 3000;

function settled(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    const timer = window.setTimeout(() => resolve(!signal.aborted), ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        resolve(false);
      },
      { once: true }
    );
  });
}

/**
 * The selected layer explained in depth: at once what the map knows (or the finished explanation),
 * then, once the selection has held a moment, the AI's when it lands. Shown only for the very map,
 * language and ask it was written for: a refresh, another reading or another language asks again
 * and never shows the old text meanwhile.
 */
function useLayerExplanation(
  layerId: string | null,
  mapKey: string,
  language: string,
  retrySeq: number
): ExplanationState | null {
  const [state, setState] = useState<ExplanationState | null>(null);
  const key = layerId ? `${layerId}\u0000${mapKey}\u0000${language}\u0000${retrySeq}` : "";
  // The wait is timed from the first ask for this exact key, not from each re-ask.
  const startedRef = useRef<{ key: string; at: number } | null>(null);
  useEffect(() => {
    if (!layerId) return;
    if (startedRef.current?.key !== key) startedRef.current = { key, at: Date.now() };
    const startedAt = startedRef.current.at;
    const abort = new AbortController();
    const show = (response: LayerExplanationResponse, ended = false) => {
      if (!abort.signal.aborted) setState({ key, response, startedAt, ...(ended ? { ended } : {}) });
    };
    void (async () => {
      const retry = retrySeq > 0;
      const first = await fetchLayerExplanation(layerId, { retry, signal: abort.signal });
      // Another map than the one on screen: the new map asks again; nothing is shown from this one.
      if (first.status !== "answer") return;
      show(first.response);
      if (!first.response.pending || !(await settled(SETTLE_MS, abort.signal))) return;
      const waiting = fetchLayerExplanation(layerId, { wait: true, retry, signal: abort.signal });
      // Meanwhile, say whether it still waits its turn or is being written.
      let done = false;
      void (async () => {
        while (!done && (await settled(PHASE_POLL_MS, abort.signal)) && !done) {
          const now = await fetchLayerExplanation(layerId, { signal: abort.signal });
          if (!done && now.status === "answer" && now.response.pending) show(now.response);
        }
      })();
      const final = await waiting;
      done = true;
      if (final.status === "answer") show(final.response);
      // The ask failed outright: say the short version is all there is, with Try again.
      else if (final.status === "failed") show({ ...first.response, pending: false });
      // The map moved on while it was written: the line ends; the new map, when it comes, asks again.
      else show({ ...first.response, pending: false }, true);
    })();
    return () => abort.abort();
  }, [layerId, key, retrySeq]);
  return state && state.key === key ? state : null;
}

const CARD_WIDTH = 360;
const CARD_VIEWPORT_SHARE = 0.46;
/** Parts listed before "more": the rest are a click away. */
const VISIBLE_PARTS = 6;

/** Layers, flows, steps and rules are kept clear by the map, which pans them out of the card's band. */
function isRevealedByMap(selected: SelectedElement): boolean {
  return (
    selected.kind === "layer" ||
    selected.kind === "scenario" ||
    selected.kind === "step" ||
    selected.kind === "rule" ||
    selected.kind === "system-flow" ||
    selected.kind === "system-node"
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
  onSelect,
  onOpenPart,
  onOpenFile
}: ContextCardProps) {
  const { t, language } = useI18n();
  const model = useMemo(
    () => resolveContextCard(snapshot, selected, scenarios),
    // `language` re-derives the card's labels after a language switch.
    [snapshot, selected, scenarios, language]
  );
  const [retrySeq, setRetrySeq] = useState(0);
  const [allParts, setAllParts] = useState(false);
  const explainedLayerId = selected.kind === "layer" && model ? selected.id : null;
  const treeKey = useMemo(() => architectureTreeKey(snapshot.architecture), [snapshot.architecture]);
  const explain = useLayerExplanation(
    explainedLayerId,
    `${snapshotAnalysisOf(snapshot)}#${treeKey}`,
    language,
    retrySeq
  );
  const explanation = explain?.response.explanation;
  const writing = explain?.response.pending === true;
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

  // Following a long flow keeps the step being told in view (once the card has its place).
  const activeStep = model?.sequence?.active;
  const placed = placement !== null;
  useLayoutEffect(() => {
    if (activeStep === undefined || !placed) return;
    cardRef.current?.querySelector("[data-testid='context-card-sequence-step'][aria-current='step']")?.scrollIntoView({ block: "nearest" });
  }, [activeStep, placed]);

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
      data-explanation-source={explanation?.source}
      data-explanation-pending={explanation ? (writing ? "true" : "false") : undefined}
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
        {(explanation?.summary || model.sentence) && (
          <p
            className="fl-context-card-sentence"
            dir={resolveTextDir(explanation?.summary || model.sentence)}
            data-testid="context-card-sentence"
          >
            {explanation?.summary || model.sentence}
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

        {explain && writing && (
          <WorkingLine
            placement="inline"
            testId="layer-explanation-line"
            title={t("contextCard.explanation.writing")}
            phase={
              explain.response.phase === "waiting"
                ? t("contextCard.explanation.waitingTurn")
                : t("contextCard.explanation.writingPhase", { count: model.moduleCount ?? 1 })
            }
            startedAt={explain.startedAt}
          />
        )}
        {explanation && !writing && !explain!.ended && explanation.source === "fallback" && (
          <p className="fl-context-card-short" data-testid="layer-explanation-short">
            <Info size={12} aria-hidden="true" />
            <span>
              {explain!.response.ai
                ? t("contextCard.explanation.shortFailed")
                : t("contextCard.explanation.shortNoAi")}
            </span>
            {explain!.response.ai && (
              <button
                type="button"
                className="fl-context-card-short-retry"
                data-testid="layer-explanation-retry"
                onClick={() => setRetrySeq((n) => n + 1)}
              >
                {t("contextCard.explanation.retry")}
              </button>
            )}
          </p>
        )}

        {/* How it works: numbered only when the steps follow calls the code really makes, one after another. */}
        {explanation && explanation.steps.length > 0 && (
          <section
            className="fl-context-card-section"
            data-testid="layer-explanation-steps"
            data-ordered={explanation.ordered ? "true" : "false"}
          >
            <h3>{t("contextCard.explanation.howItWorks")}</h3>
            {(() => {
              const List = explanation.ordered ? "ol" : "ul";
              return (
                <List className={`fl-context-card-points${explanation.ordered ? " is-steps" : ""}`}>
                  {explanation.steps.map((step, i) => (
                    <li key={i}>
                      <span dir={resolveTextDir(`${step.lead} ${step.text}`)}>
                        {step.lead && <b className="fl-context-card-step-lead">{step.lead}</b>}
                        {step.lead ? " " : ""}
                        {step.text}
                      </span>
                    </li>
                  ))}
                </List>
              );
            })()}
          </section>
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
                      // The explanation says why in more depth than the map's own reason, when it has one.
                      const why =
                        (direction === "out" ? explanation?.callsOut : explanation?.callsIn)?.find(
                          (e) => e.layerId === c.layerId
                        )?.why || c.why;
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
                            {why && <span dir={resolveTextDir(why)}>{why}</span>}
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

        {explanation && explanation.parts.length > 0 && (
          <section className="fl-context-card-section" data-testid="layer-explanation-parts">
            <h3>{t("contextCard.explanation.parts")}</h3>
            <ul className="fl-context-card-calls">
              {(allParts ? explanation.parts : explanation.parts.slice(0, VISIBLE_PARTS)).map((part) => (
                <li key={part.id}>
                  <button
                    type="button"
                    className="fl-context-card-call"
                    data-testid="layer-explanation-part"
                    data-part-kind={part.kind}
                    data-part-id={part.id}
                    title={t(
                      part.kind === "layer"
                        ? "contextCard.explanation.openPart"
                        : "contextCard.explanation.openModule",
                      { name: part.name }
                    )}
                    onClick={() => onOpenPart?.(part, model.scope.targetId)}
                  >
                    <b>
                      <bdi>{part.name}</bdi>
                    </b>
                    {part.what && <span dir={resolveTextDir(part.what)}>{part.what}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {!allParts && explanation.parts.length > VISIBLE_PARTS && (
              <button
                type="button"
                className="fl-context-card-more"
                data-testid="layer-explanation-more-parts"
                onClick={() => setAllParts(true)}
              >
                {t("contextCard.explanation.moreParts", { count: explanation.parts.length - VISIBLE_PARTS })}
              </button>
            )}
          </section>
        )}

        {/* The borders and what is worth knowing wait behind their headings: the card stays calm. */}
        {explanation &&
          (
            [
              ["owns", explanation.owns, "contextCard.explanation.owns"],
              ["avoids", explanation.avoids, "contextCard.explanation.avoids"],
              ["notes", explanation.notes, "contextCard.explanation.notes"]
            ] as const
          ).map(([key, items, heading]) =>
            items.length === 0 ? null : (
              <details key={key} className="fl-context-card-section fl-context-card-fold" data-testid={`layer-explanation-${key}`}>
                <summary>
                  <h3>{t(heading)}</h3>
                </summary>
                <ul className="fl-context-card-points">
                  {items.map((item, i) => (
                    <li key={i}>
                      <span dir={resolveTextDir(item)}>{item}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )
          )}

        {model.sequence && selected.kind === "system-flow" && (
          <section className="fl-context-card-section fl-context-card-sequence" data-testid="context-card-sequence">
            <h3>{t("contextCard.systemFlow.steps")}</h3>
            <ol className="fl-context-card-steps">
              {model.sequence.steps.map((s, i) => {
                const active = i === model.sequence!.active;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      className={`fl-context-card-step${active ? " is-active" : ""}`}
                      data-testid="context-card-sequence-step"
                      data-step={i}
                      aria-current={active ? "step" : undefined}
                      title={t("contextCard.systemFlow.stepTitle", { number: i + 1, from: s.from, to: s.to })}
                      onClick={() => onSelect?.({ kind: "system-flow", step: i })}
                    >
                      <span className="fl-context-card-step-number" dir="ltr">
                        {i + 1}
                      </span>
                      <span className="fl-context-card-step-text">
                        <b>
                          <bdi>{s.from}</bdi> {dir === "rtl" ? "←" : "→"} <bdi>{s.to}</bdi>
                        </b>
                        <span dir={resolveTextDir(s.label)}>{s.label}</span>
                      </span>
                    </button>
                    {active && s.files.length > 0 && (
                      <div className="fl-context-card-step-files" data-testid="context-card-sequence-files">
                        <span className="fl-context-card-step-files-title">{t("contextCard.systemFlow.code")}</span>
                        {s.files.slice(0, 6).map((f) => (
                          <button
                            key={f}
                            type="button"
                            className="fl-context-card-step-file"
                            dir="ltr"
                            title={f}
                            onClick={() => onOpenFile?.(f)}
                          >
                            {f.split("/").pop()}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="fl-context-card-step-nav">
              <button
                type="button"
                className="fl-context-card-action"
                data-testid="context-card-sequence-previous"
                disabled={model.sequence.active === 0}
                onClick={() => onSelect?.({ kind: "system-flow", step: model.sequence!.active - 1 })}
              >
                {t("contextCard.systemFlow.previous")}
              </button>
              <button
                type="button"
                className="fl-context-card-action"
                data-testid="context-card-sequence-next"
                disabled={model.sequence.active >= model.sequence.steps.length - 1}
                onClick={() => onSelect?.({ kind: "system-flow", step: model.sequence!.active + 1 })}
              >
                {t("contextCard.systemFlow.next")}
              </button>
            </div>
          </section>
        )}

        {model.usedByFiles && model.usedByFiles.length > 0 && (
          <section className="fl-context-card-section" data-testid="context-card-used-by-files">
            <h3>{t("contextCard.systemNode.usedBy")}</h3>
            <div className="fl-context-card-step-files">
              {model.usedByFiles.slice(0, 8).map((f) => (
                <button key={f} type="button" className="fl-context-card-step-file" dir="ltr" title={f} onClick={() => onOpenFile?.(f)}>
                  {f.split("/").pop()}
                </button>
              ))}
            </div>
          </section>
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
