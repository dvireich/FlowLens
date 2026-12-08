import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CornerDownRight, MessageSquare, Pause, Play, X } from "lucide-react";
import { fetchRunSimulation, fetchWalkthroughStarts } from "../api";
import { CHROME_GAP, useChromeSafeZone } from "../chromeSafeZone";
import type { ComposerScope } from "../contextCard";
import { resolveTextDir, useI18n } from "../i18n";
import { sanitizePlainTextLabel } from "../layout";
import {
  autoPlayDelayMs,
  dataTrail,
  numberStepsOnLevel,
  placeOfStep,
  placeWalkBubble,
  walkBottomBand,
  walkDockFor,
  type MapWalkMarks,
  type WalkBubblePlacement,
  type WalkStepPlace
} from "../walkthrough";
import type {
  FlowScenario,
  RunSimulation,
  WalkthroughAnswer,
  WalkthroughStart
} from "../types";
import { openEscapeSurface, type EscapeSurface } from "../escapeOrder";
import { WorkingLine } from "./WorkingLine";
import "./Walkthrough.css";

export interface WalkthroughRequest {
  seq: number;
  /** Start straight from this journey (its chip or card); omitted offers the starting points. */
  flowId?: string;
}

export interface WalkthroughProps {
  request: WalkthroughRequest;
  repoName: string;
  scenarios: FlowScenario[];
  /** Whether a layer id is on the map as loaded (top two levels at least). */
  knownLayer: (layerId: string) => boolean;
  layerName: (layerId: string) => string | undefined;
  /** Moves the map to a step (null keeps the level on screen) and marks the walk on it. */
  onShowStep: (place: WalkStepPlace | null, marks: MapWalkMarks | null) => void;
  onAsk: (scope: ComposerScope) => void;
  onExit: () => void;
}

type Phase =
  | { kind: "starts" }
  | { kind: "inputs"; start: WalkthroughStart }
  | { kind: "walk"; start: WalkthroughStart; answers: WalkthroughAnswer[]; index: number }
  | {
      kind: "end";
      start: WalkthroughStart;
      answers: WalkthroughAnswer[];
      /** The turn taken, as it read when it was taken. */
      turn?: { index: number; branch: string; opening: string };
    };

const BUBBLE_WIDTH = 340;
const BUBBLE_VIEWPORT_SHARE = 0.44;

/** The MoleCode mole peeking out of its burrow in the top layer: the brand mark, as a guide. */
export function MoleGuide() {
  return (
    <svg className="fl-mole-guide" width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="fl-mole-tile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#171C2E" />
          <stop offset="1" stopColor="#0A0D16" />
        </linearGradient>
        <linearGradient id="fl-mole-fur" x1="0" y1="0" x2=".4" y2="1">
          <stop offset="0" stopColor="#A3ABD6" />
          <stop offset="1" stopColor="#5D6692" />
        </linearGradient>
        <linearGradient id="fl-mole-hole" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0C4656" />
          <stop offset=".55" stopColor="#05070C" />
        </linearGradient>
        <linearGradient id="fl-mole-layer" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#67E8F9" />
          <stop offset="1" stopColor="#06B6D4" />
        </linearGradient>
        <clipPath id="fl-mole-burrow">
          <rect width="32" height="23" />
          <ellipse cx="16" cy="23" rx="6.4" ry="2.9" />
        </clipPath>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#fl-mole-tile)" />
      <polygon points="16,30 29,23.5 29,24.6 16,31.1 3,24.6 3,23.5" fill="#0E7490" />
      <polygon points="3,23.5 16,17 29,23.5 16,30" fill="url(#fl-mole-layer)" />
      <ellipse cx="16" cy="23" rx="6.4" ry="2.9" fill="url(#fl-mole-hole)" />
      <g clipPath="url(#fl-mole-burrow)">
        <g transform="translate(15.6 19.4) rotate(-64) scale(.6)">
          <path
            d="M-16.5 .5C-16.5-7.5-9.5-10.5-1-10.5 6-10.5 10.5-7.5 13.2-3.8L18.6-.6C19.6 0 19.6 1.4 18.6 1.8L13 3.8C10 8 5 10-2 10-10.5 10-16.5 7.5-16.5.5Z"
            fill="url(#fl-mole-fur)"
          />
          <path
            d="M-14.6-3.2C-12.6-8-7.5-9.4-1-9.4 4.5-9.4 8.6-7.4 11.4-4.6"
            fill="none"
            stroke="#C3CAEB"
            strokeOpacity=".9"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <path d="M16.2-1.8L18.6-.6C19.6 0 19.6 1.4 18.6 1.8L16.2 2.6C15.6 1.4 15.6-.6 16.2-1.8Z" fill="#F0ABFC" />
          <circle cx="9.4" cy="-4.6" r="1.25" fill="#0A0D16" />
          <g transform="translate(8 4) scale(.82) translate(-8 -4)">
            <ellipse cx="8" cy="4" rx="4.6" ry="4.4" fill="#F0ABFC" />
            <path
              d="M7.62 2.08L15.21 0.19A0.72 0.72 0 0 1 14.97 -1.23L7.18 -0.48ZM8.46 4.4L16.03 3.49A0.72 0.72 0 0 1 15.97 2.05L8.34 1.8ZM8.26 6.59L15.72 6.79A0.72 0.72 0 0 1 15.87 5.36L8.54 4.01ZM7.28 8.66L14.3 9.87A0.72 0.72 0 0 1 14.66 8.48L7.92 6.14Z"
              fill="#F0ABFC"
            />
          </g>
        </g>
      </g>
    </svg>
  );
}

function examplesOf(start: WalkthroughStart): Record<string, string> {
  return Object.fromEntries(start.questions.map((q) => [q.id, q.example]));
}

/** The bubble's full height, even while its own max-height squeezes it: header, body and footer. */
function intrinsicHeight(bubble: HTMLElement): number {
  let height = bubble.offsetHeight - bubble.clientHeight;
  for (const child of Array.from(bubble.children) as HTMLElement[]) {
    if (child.classList.contains("fl-walk-tail") || child.classList.contains("fl-walk-live")) continue;
    height += child.classList.contains("fl-walk-body") ? child.scrollHeight : child.offsetHeight;
  }
  return height;
}

/**
 * The walkthrough: the mole offers the real places where the app starts, asks for an example input,
 * then walks the journey with it, one step at a time, while the camera follows the steps over the
 * map. It docks at the inline end of the map like the contextual card, reserving that band, and
 * slides along it to stay level with the layer the step runs in.
 */
export function Walkthrough({
  request,
  repoName,
  scenarios,
  knownLayer,
  layerName,
  onShowStep,
  onAsk,
  onExit
}: WalkthroughProps) {
  const { t, dir } = useI18n();
  const { insetsWithoutPanel, viewportWidth, viewportHeight, setRightPanelWidth, setBottomPanelHeight, answerPanelHeight } =
    useChromeSafeZone();
  const side = dir === "rtl" ? "left" : "right";
  const dock = walkDockFor(viewportWidth);
  const width = Math.min(BUBBLE_WIDTH, Math.round(viewportWidth * BUBBLE_VIEWPORT_SHARE));
  const band = walkBottomBand(viewportHeight);

  const [phase, setPhase] = useState<Phase>({ kind: "starts" });
  const [starts, setStarts] = useState<WalkthroughStart[] | null>(null);
  const [startsPending, setStartsPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [simulation, setSimulation] = useState<RunSimulation | null>(null);
  /** The built-in walk, shown on the map (never in the bubble) while the AI writes the narration. */
  const [draft, setDraft] = useState<RunSimulation | null>(null);
  const [simulationPending, setSimulationPending] = useState(false);
  const aiRef = useRef(true);
  const beginWalkRef = useRef<(start: WalkthroughStart, answers: WalkthroughAnswer[]) => void>(() => {});
  const [autoPlay, setAutoPlay] = useState(false);
  const runTokenRef = useRef(0);
  const runAbortRef = useRef<AbortController | null>(null);
  const bubbleRef = useRef<HTMLElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusRef = useRef<string[]>([]);
  const [placement, setPlacement] = useState<WalkBubblePlacement | null>(null);
  // The bubble appears where it belongs; only later moves glide (never in from the corner).
  const [glides, setGlides] = useState(false);
  const placed = placement !== null;
  useEffect(() => {
    if (!placed) return;
    const frame = window.requestAnimationFrame(() => setGlides(true));
    return () => window.cancelAnimationFrame(frame);
  }, [placed]);

  const flowById = useMemo(() => new Map(scenarios.map((s) => [s.id, s])), [scenarios]);

  // Reserve the docked band while the walkthrough is open, so the map keeps its content out of it.
  useLayoutEffect(() => {
    if (dock === "bottom") {
      setBottomPanelHeight(band);
      return () => setBottomPanelHeight(0);
    }
    setRightPanelWidth(width);
    return () => setRightPanelWidth(0);
  }, [dock, width, band, setRightPanelWidth, setBottomPanelHeight]);

  const chooseStart = useCallback((start: WalkthroughStart) => {
    // Without an AI an example would change nothing: walk at once instead of asking for one.
    if (!aiRef.current) {
      beginWalkRef.current(start, []);
      return;
    }
    setValues(examplesOf(start));
    setPhase({ kind: "inputs", start });
  }, []);

  // A new request (or Retry) starts over: fetch the starts (the fallback at once, the AI's when written).
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    runTokenRef.current += 1;
    runAbortRef.current?.abort();
    setPhase({ kind: "starts" });
    setStarts(null);
    setSimulation(null);
    setDraft(null);
    setFailed(false);
    setAutoPlay(false);
    const pick = (list: WalkthroughStart[]) => {
      const start = request.flowId ? list.find((s) => s.flowId === request.flowId) : undefined;
      if (start) chooseStart(start);
    };
    void fetchWalkthroughStarts({ signal, flowId: request.flowId })
      .then(async (first) => {
        if (signal.aborted) return;
        aiRef.current = first.ai;
        setStarts(first.starts);
        pick(first.starts);
        if (!first.pending) return;
        setStartsPending(true);
        const better = await fetchWalkthroughStarts({ wait: true, signal }).catch(() => null);
        if (signal.aborted) return;
        setStartsPending(false);
        if (!better) return;
        setStarts(better.starts);
        // A start already chosen keeps its form as it was: questions never change under the user.
      })
      .catch(() => {
        if (signal.aborted) return;
        setFailed(true);
      });
    return () => {
      controller.abort();
      runTokenRef.current += 1;
      runAbortRef.current?.abort();
      setStartsPending(false);
    };
    // Only a new request restarts; the journeys and language stay what they were when it opened.
  }, [request.seq, attempt]);

  // The walk is told once: with the AI's narration when an AI writes it (the map already follows
  // the built-in draft meanwhile), or with the built-in text when there is no AI, it fails, or the
  // reader chose not to wait. Text never changes under a step being read.
  const beginWalk = useCallback((start: WalkthroughStart, answers: WalkthroughAnswer[]) => {
    const token = (runTokenRef.current += 1);
    runAbortRef.current?.abort();
    const controller = new AbortController();
    runAbortRef.current = controller;
    const { signal } = controller;
    const current = () => runTokenRef.current === token && !signal.aborted;
    setSimulation(null);
    setDraft(null);
    setFailed(false);
    setSimulationPending(true);
    setAutoPlay(false);
    setPhase({ kind: "walk", start, answers, index: 0 });
    const run = { flowId: start.flowId, answers };
    void fetchRunSimulation(run, { signal })
      .then(async (first) => {
        if (!current()) return;
        if (!first.pending) {
          setSimulation(first.simulation);
          setSimulationPending(false);
          return;
        }
        setDraft(first.simulation);
        const better = await fetchRunSimulation(run, { wait: true, signal }).catch(() => null);
        if (!current()) return;
        setSimulation((shown) => shown ?? (better ?? first).simulation);
        setSimulationPending(false);
      })
      .catch(() => {
        if (!current()) return;
        setSimulationPending(false);
        setFailed(true);
        setPhase({ kind: "starts" });
      });
  }, []);
  beginWalkRef.current = beginWalk;

  const startFromInputs = () => {
    if (phase.kind !== "inputs") return;
    const answers = phase.start.questions.map((q) => ({
      questionId: q.id,
      question: q.question,
      answer: (values[q.id] ?? "").trim() || q.example
    }));
    beginWalk(phase.start, answers);
  };

  const total = simulation?.steps.length ?? 0;
  const index = phase.kind === "walk" ? Math.min(phase.index, Math.max(0, total - 1)) : -1;
  const step = index >= 0 ? simulation?.steps[index] : undefined;
  // The map follows the walk as soon as its places are known: the draft's until the narration lands.
  const mapSimulation = simulation ?? draft;
  const mapStep =
    phase.kind === "walk" && mapSimulation
      ? mapSimulation.steps[Math.min(phase.index, mapSimulation.steps.length - 1)]
      : undefined;
  const scenarioStep = useMemo(() => {
    if (!step || phase.kind !== "walk") return undefined;
    return flowById.get(phase.start.flowId)?.steps.find((s) => s.id === step.stepId);
  }, [flowById, phase, step]);

  const goTo = useCallback(
    (next: number) => {
      // Nothing to move along until the run has arrived.
      if (total === 0) return;
      setPhase((prev) => {
        if (prev.kind !== "walk") return prev;
        if (next >= total) return { kind: "end", start: prev.start, answers: prev.answers };
        return { ...prev, index: Math.max(0, next) };
      });
    },
    [total]
  );

  // The map follows the walk: the level a step runs in, its card marked, every step numbered.
  const activeLayerId = useMemo(() => {
    if (!mapStep) return null;
    return placeOfStep(mapStep, knownLayer)?.layerId ?? null;
  }, [mapStep, knownLayer]);
  // The same place and marks are not sent twice (a layer loading deeper levels would otherwise
  // re-fit the camera for nothing).
  const lastShownRef = useRef("");
  useEffect(() => {
    const show = (place: WalkStepPlace | null, marks: MapWalkMarks | null) => {
      const key = JSON.stringify([mapStep?.stepId ?? phase.kind, place, marks]);
      if (key === lastShownRef.current) return;
      lastShownRef.current = key;
      onShowStep(place, marks);
    };
    if (!mapSimulation || (phase.kind !== "walk" && phase.kind !== "end")) {
      show(null, null);
      return;
    }
    const place = mapStep ? placeOfStep(mapStep, knownLayer) : null;
    if (place) lastFocusRef.current = place.focusPath;
    show(place, {
      flowId: mapSimulation.flowId,
      activeLayerId: phase.kind === "walk" ? (place?.layerId ?? null) : null,
      numbersByLayer: numberStepsOnLevel(mapSimulation, lastFocusRef.current, knownLayer)
    });
  }, [mapSimulation, mapStep, phase.kind, knownLayer, onShowStep]);

  // Auto-play moves on once the step has had time to be read, and stops at the end.
  useEffect(() => {
    if (!autoPlay || phase.kind !== "walk" || !step) return;
    const timer = window.setTimeout(() => goTo(index + 1), autoPlayDelayMs(step));
    return () => window.clearTimeout(timer);
  }, [autoPlay, phase.kind, step, index, goTo]);
  useEffect(() => {
    if (phase.kind !== "walk") setAutoPlay(false);
  }, [phase.kind]);

  // Keyboard: arrows move along the walk (mirrored right to left); Esc leaves it, unless something
  // opened after it (an answer asked about a step) is on top: that one closes first.
  const escapeRef = useRef<EscapeSurface | null>(null);
  useEffect(() => {
    const surface = openEscapeSurface();
    escapeRef.current = surface;
    return () => surface.close();
  }, []);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // A menu or dialog open over the map keeps its own keys, Esc included (the first-visit coach
      // is a tip beside the map, not a dialog to answer).
      const target = e.target as HTMLElement | null;
      if (
        document.querySelector("[role='dialog']:not([data-testid='coach-overlay']), [role='menu']") ||
        target?.closest("[role='dialog'], [role='menu']")
      ) {
        return;
      }
      if (e.key === "Escape") {
        if (escapeRef.current && !escapeRef.current.isTop()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        onExit();
        return;
      }
      if (phase.kind !== "walk" || e.altKey || e.ctrlKey || e.metaKey) return;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
      const backward = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
      if (e.key === forward) {
        e.preventDefault();
        goTo(index + 1);
      } else if (e.key === backward) {
        e.preventDefault();
        goTo(index - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [phase.kind, dir, index, goTo, onExit]);

  // Focus follows the conversation, once there is something to focus: the example when asked for
  // it, the main action otherwise. The app puts it back where the walk was opened when it closes.
  const ready = phase.kind === "starts" ? (starts?.length ?? 0) > 0 : phase.kind === "walk" ? Boolean(step) : true;
  const phaseKey = `${phase.kind}:${phase.kind === "inputs" ? phase.start.flowId : ""}:${ready}`;
  useEffect(() => {
    if (!ready) return;
    if (phase.kind === "inputs") {
      firstInputRef.current?.focus();
      firstInputRef.current?.select();
    } else {
      primaryRef.current?.focus({ preventScroll: true });
    }
  }, [phaseKey]);

  // Placement: level with the active card once the camera has settled, never per frame.
  const reposition = useCallback(() => {
    const bubble = bubbleRef.current;
    if (!bubble) return;
    if (document.documentElement.classList.contains("fl-map-interacting")) return;
    const card = activeLayerId
      ? document.querySelector(`[data-testid='arch-layer'][data-layer-id="${CSS.escape(activeLayerId)}"]`)
      : null;
    const r = card?.getBoundingClientRect();
    const composer = document.querySelector("[data-testid='chrome-composer-dock']");
    const composerTop = composer?.getBoundingClientRect().top;
    const next = placeWalkBubble({
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      insets: insetsWithoutPanel,
      width,
      height: intrinsicHeight(bubble),
      bottomLimit: composerTop && composerTop > 0 ? composerTop - CHROME_GAP : undefined,
      anchor: r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null,
      side,
      dock
    });
    setPlacement((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.width === next.width &&
      prev.maxHeight === next.maxHeight &&
      prev.dock === next.dock &&
      prev.tailY === next.tailY &&
      prev.tailX === next.tailX
        ? prev
        : next
    );
    // An answer rising from the bar moves the bar's top edge, which the bubble stays above.
  }, [activeLayerId, insetsWithoutPanel, width, side, dock, answerPanelHeight]);

  useLayoutEffect(() => {
    reposition();
    // Two frames on: a dive or fit started by this step has begun moving the camera by then.
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(reposition);
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [reposition, phase, simulation, viewportWidth, viewportHeight]);

  useEffect(() => {
    const bubble = bubbleRef.current;
    const composer = document.querySelector("[data-testid='chrome-composer-dock']");
    const resize = new ResizeObserver(() => reposition());
    if (bubble) resize.observe(bubble);
    if (composer) resize.observe(composer);
    const settle = new MutationObserver(() => {
      if (!document.documentElement.classList.contains("fl-map-interacting")) reposition();
    });
    settle.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      resize.disconnect();
      settle.disconnect();
    };
  }, [reposition]);

  const askAboutStep = () => {
    if (!scenarioStep) return;
    onAsk({
      targetType: scenarioStep.methodId ? "method" : "node",
      targetId: scenarioStep.methodId || scenarioStep.nodeId || scenarioStep.id,
      label: sanitizePlainTextLabel(scenarioStep.title),
      filePath: scenarioStep.filePath,
      line: scenarioStep.startLine
    });
  };

  const header = (eyebrow: string) => (
    <header className="fl-walk-head">
      <MoleGuide />
      <span className="fl-walk-eyebrow" data-testid="walkthrough-eyebrow">
        {eyebrow}
      </span>
      <button
        type="button"
        className="fl-icon-ghost-btn fl-walk-close"
        data-testid="walkthrough-exit"
        onClick={onExit}
        aria-label={t("walkthrough.exit")}
        title={t("walkthrough.exit")}
      >
        <X size={14} />
      </button>
    </header>
  );

  // The bubble says it is preparing in place; the progress itself is the app's one WorkingLine.
  const preparingLine = (text: string) => (
    <p className="fl-walk-note" data-testid="walkthrough-working">
      {text}
    </p>
  );

  let body: React.ReactNode;
  if (phase.kind === "starts") {
    const list = starts ?? [];
    body = (
      <>
        {header(t("walkthrough.label"))}
        <div className="fl-walk-body" data-scrollable="true">
          <h2 className="fl-walk-title">{t("walkthrough.starts.title")}</h2>
          <p className="fl-walk-lead">{t("walkthrough.starts.lead")}</p>
          {failed && (
            <p className="fl-walk-note">
              {t("walkthrough.starts.failed")}{" "}
              <button type="button" className="fl-walk-link is-retry" data-testid="walkthrough-retry" onClick={() => setAttempt((n) => n + 1)}>
                {t("common.retry")}
              </button>
            </p>
          )}
          {starts && list.length === 0 && !failed && <p className="fl-walk-note">{t("walkthrough.starts.none")}</p>}
          <ul className="fl-walk-starts" data-testid="walkthrough-starts">
            {list.map((s, i) => (
              <li key={s.flowId}>
                <button
                  type="button"
                  ref={i === 0 ? primaryRef : undefined}
                  className="fl-walk-start"
                  data-testid="walkthrough-start"
                  data-flow-id={s.flowId}
                  onClick={() => chooseStart(s)}
                >
                  <span className="fl-walk-start-kind">{t(`walkthrough.kinds.${s.triggerKind}`)}</span>
                  <span className="fl-walk-start-label" dir={resolveTextDir(s.label)}>
                    {s.label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!failed && (starts === null || startsPending) && preparingLine(t("walkthrough.starts.finding"))}
        </div>
      </>
    );
  } else if (phase.kind === "inputs") {
    const { start } = phase;
    body = (
      <>
        {header(t("walkthrough.label"))}
        <form
          className="fl-walk-body"
          data-scrollable="true"
          onSubmit={(e) => {
            e.preventDefault();
            startFromInputs();
          }}
        >
          <h2 className="fl-walk-title" dir={resolveTextDir(start.label)}>
            {start.label}
          </h2>
          <p className="fl-walk-lead">{t("walkthrough.inputs.lead")}</p>
          {start.questions.map((q, i) => (
            <label key={q.id} className="fl-walk-field">
              <span className="fl-walk-question" dir={resolveTextDir(q.question)}>
                {q.question}
              </span>
              <input
                ref={i === 0 ? firstInputRef : undefined}
                type="text"
                className="fl-walk-input"
                data-testid="walkthrough-input"
                dir="auto"
                value={values[q.id] ?? ""}
                placeholder={q.example}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, [q.id]: e.target.value }));
                }}
              />
            </label>
          ))}
          <div className="fl-walk-actions">
            <button type="button" className="fl-walk-btn" onClick={() => setPhase({ kind: "starts" })}>
              <ArrowLeft size={13} className="fl-flip-rtl" aria-hidden="true" />
              <span>{t("walkthrough.inputs.back")}</span>
            </button>
            <button type="submit" className="fl-walk-btn is-primary" data-testid="walkthrough-go">
              <span>{t("walkthrough.inputs.start")}</span>
              <ArrowRight size={13} className="fl-flip-rtl" aria-hidden="true" />
            </button>
          </div>
        </form>
      </>
    );
  } else if (phase.kind === "walk") {
    const trail = simulation ? dataTrail(simulation, index) : null;
    const where = step?.layerPath.length ? layerName(step.layerPath[step.layerPath.length > 1 ? 1 : 0]) : undefined;
    const last = index >= total - 1;
    body = (
      <>
        {header(total > 0 ? t("walkthrough.walk.stepOf", { number: index + 1, total }) : t("walkthrough.label"))}
        <div className="fl-walk-body" data-scrollable="true">
          {step ? (
            <div className="fl-walk-step" key={`${step.stepId}:${simulation?.source}`} data-testid="walkthrough-step" data-step-id={step.stepId}>
              {where && <p className="fl-walk-where">{t("walkthrough.walk.inLayer", { name: where })}</p>}
              <p className="fl-walk-narration" data-testid="walkthrough-narration" dir={resolveTextDir(step.narration)}>
                {step.narration}
              </p>
              {trail && trail.items.length > 0 && (
                <div className="fl-walk-data" data-testid="walkthrough-data">
                  <span className="fl-walk-data-label">{t("walkthrough.walk.dataNow")}</span>
                  <span className="fl-walk-data-trail">
                    {trail.earlier && <span className="fl-walk-data-item is-earlier">…</span>}
                    {trail.items.map((item, i) => (
                      <span
                        key={`${i}:${item}`}
                        className={`fl-walk-data-item${i >= trail.items.length - trail.fresh ? " is-fresh" : ""}`}
                      >
                        {i > 0 || trail.earlier ? "+ " : ""}
                        <bdi>{item}</bdi>
                      </span>
                    ))}
                  </span>
                </div>
              )}
              {step.branch && (
                <div className="fl-walk-branch" data-testid="walkthrough-branch">
                  <CornerDownRight size={13} className="fl-flip-rtl" aria-hidden="true" />
                  <span dir={resolveTextDir(step.branch)}>{step.branch}</span>
                  <button
                    type="button"
                    className="fl-walk-link"
                    data-testid="walkthrough-turn"
                    title={t("walkthrough.walk.turnTitle")}
                    onClick={() =>
                      setPhase({
                        kind: "end",
                        start: phase.start,
                        answers: phase.answers,
                        turn: { index, branch: step.branch!, opening: simulation?.summary[0] ?? "" }
                      })
                    }
                  >
                    {t("walkthrough.walk.turn")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {preparingLine(t("walkthrough.walk.preparing"))}
              {draft && (
                <button
                  type="button"
                  className="fl-walk-link is-retry"
                  data-testid="walkthrough-quick"
                  onClick={() => setSimulation((shown) => shown ?? draft)}
                >
                  {t("walkthrough.walk.dontWait")}
                </button>
              )}
            </>
          )}
        </div>
        <footer className="fl-walk-controls">
          <button
            type="button"
            className="fl-walk-btn is-icon"
            data-testid="walkthrough-back"
            disabled={index <= 0}
            onClick={() => goTo(index - 1)}
            aria-label={t("walkthrough.walk.back")}
            title={t("walkthrough.walk.backKey")}
          >
            <ArrowLeft size={14} className="fl-flip-rtl" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="fl-walk-btn is-icon"
            data-testid="walkthrough-autoplay"
            aria-pressed={autoPlay}
            disabled={!step}
            onClick={() => setAutoPlay((on) => !on)}
            aria-label={autoPlay ? t("walkthrough.walk.pause") : t("walkthrough.walk.play")}
            title={autoPlay ? t("walkthrough.walk.pause") : t("walkthrough.walk.play")}
          >
            {autoPlay ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="fl-walk-btn is-icon"
            data-testid="walkthrough-ask"
            disabled={!scenarioStep}
            onClick={askAboutStep}
            aria-label={t("walkthrough.walk.ask")}
            title={t("walkthrough.walk.ask")}
          >
            <MessageSquare size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            ref={primaryRef}
            className="fl-walk-btn is-primary fl-walk-next"
            data-testid="walkthrough-next"
            disabled={!step}
            onClick={() => goTo(index + 1)}
            title={t("walkthrough.walk.nextKey")}
          >
            <span>{last ? t("walkthrough.walk.finish") : t("walkthrough.walk.next")}</span>
            <ArrowRight size={13} className="fl-flip-rtl" aria-hidden="true" />
          </button>
        </footer>
      </>
    );
  } else {
    const { turn } = phase;
    const lines = turn
      ? [turn.opening, t("walkthrough.end.turnedAt", { number: turn.index + 1 }), turn.branch]
      : (simulation?.summary ?? []);
    // Back to the step the run turned at, or to the last step.
    const backTo = turn?.index ?? Math.max(0, total - 1);
    body = (
      <>
        {header(t("walkthrough.label"))}
        <div className="fl-walk-body" data-scrollable="true">
          <h2 className="fl-walk-title">{turn ? t("walkthrough.end.turnTitle") : t("walkthrough.end.title")}</h2>
          <ol className="fl-walk-summary" data-testid="walkthrough-summary">
            {lines.filter(Boolean).map((line, i) => (
              <li key={i} dir={resolveTextDir(line)}>
                {line}
              </li>
            ))}
          </ol>
        </div>
        <footer className="fl-walk-controls">
          <button
            type="button"
            className="fl-walk-btn is-icon"
            data-testid="walkthrough-end-back"
            disabled={total === 0}
            onClick={() => setPhase({ kind: "walk", start: phase.start, answers: phase.answers, index: backTo })}
            aria-label={t("walkthrough.end.backTo", { number: backTo + 1 })}
            title={t("walkthrough.end.backTo", { number: backTo + 1 })}
          >
            <ArrowLeft size={14} className="fl-flip-rtl" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="fl-walk-btn"
            data-testid="walkthrough-again"
            onClick={() => {
              runTokenRef.current += 1;
              runAbortRef.current?.abort();
              setSimulation(null);
              setSimulationPending(false);
              setPhase({ kind: "starts" });
            }}
          >
            <span>{t("walkthrough.end.again")}</span>
          </button>
          <button type="button" ref={primaryRef} className="fl-walk-btn is-primary" data-testid="walkthrough-done" onClick={onExit}>
            <span>{t("walkthrough.end.done")}</span>
          </button>
        </footer>
      </>
    );
  }

  // One polite announcement per step (or the end), however the walk moved: Next, Back, keys or Auto.
  const announcedLayer = step?.layerPath.length ? layerName(step.layerPath[step.layerPath.length > 1 ? 1 : 0]) : undefined;
  const announcement =
    phase.kind === "walk" && step
      ? [
          t("walkthrough.walk.stepOf", { number: index + 1, total }),
          announcedLayer ? t("walkthrough.walk.inLayer", { name: announcedLayer }) : "",
          step.narration,
          step.branch ?? ""
        ]
          .filter(Boolean)
          .join(". ")
      : phase.kind === "end"
        ? [
            phase.turn ? t("walkthrough.end.turnTitle") : t("walkthrough.end.title"),
            ...(phase.turn ? [phase.turn.opening, phase.turn.branch] : (simulation?.summary ?? []))
          ]
            .filter(Boolean)
            .join(". ")
        : "";

  // What the mole is preparing, said on the app's one working line under the top bar (with no
  // ticking time: the line is announced to screen readers).
  const working = failed
    ? null
    : phase.kind === "walk" && !simulation
      ? { key: "walk", title: t("walkthrough.walk.preparing") }
      : starts === null || startsPending
        ? { key: "starts", title: t("walkthrough.starts.finding") }
        : null;

  return (
    <>
    {working && <WorkingLine key={working.key} testId="walkthrough-working-line" title={working.title} />}
    <aside
      ref={bubbleRef}
      className={glides ? "fl-walk-bubble is-gliding" : "fl-walk-bubble"}
      data-testid="walkthrough"
      data-phase={phase.kind}
      data-side={side}
      data-dock={dock}
      data-active-layer={activeLayerId ?? ""}
      data-step={index >= 0 ? index + 1 : undefined}
      data-steps={total || undefined}
      data-source={simulation?.source}
      aria-label={t("walkthrough.label")}
      style={{
        width: `${placement?.width ?? width}px`,
        maxHeight: placement ? `${placement.maxHeight}px` : undefined,
        transform: placement ? `translate3d(${placement.left}px, ${placement.top}px, 0)` : undefined,
        visibility: placement ? "visible" : "hidden"
      }}
    >
      {placement && (placement.tailY !== null || placement.tailX !== null) && (
        <span
          className="fl-walk-tail"
          data-testid="walkthrough-tail"
          aria-hidden="true"
          style={placement.tailX !== null ? { left: `${placement.tailX}px` } : { top: `${placement.tailY}px` }}
        />
      )}
      {body}
      <p className="fl-walk-live" aria-live="polite" aria-atomic="true" data-testid="walkthrough-live">
        {announcement}
      </p>
    </aside>
    </>
  );
}
