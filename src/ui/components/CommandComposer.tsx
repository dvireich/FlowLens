import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Crosshair,
  Footprints,
  Layers,
  MessageSquare,
  PenLine,
  Send,
  Square,
  X
} from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import type { ComposerScope } from "../contextCard";
import { useI18n, type Translator } from "../i18n";
import { useFittingPlaceholder } from "../useFittingPlaceholder";
import { targetKey } from "../targets";
import { AskFailed, snapshotAnalysisOf, snapshotIdOf, type AskFollow } from "../api";
import type { AnswerLink, AnswerLinkLookup } from "../answerLinks";
import type { DeepQuestionRequest, DeepQuestionResponse, MoleCodeSnapshot } from "../types";
import { AskAnswerPanel, type AskAnswer } from "./AskAnswerPanel";

/** How long a question waits for the new map before it is asked again on whatever is on screen. */
const NEW_MAP_WAIT_MS = 4_000;

/** Resolves once the map on screen is another reading than `asked` (or after a short wait). */
function untilMapMovesOn(shown: () => string, asked: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const started = Date.now();
    const check = () => {
      if (signal.aborted || shown() !== asked || Date.now() - started > NEW_MAP_WAIT_MS) {
        window.clearInterval(id);
        resolve();
      }
    };
    const id = window.setInterval(check, 100);
    check();
  });
}
/** A question as it was asked: what Try again asks again. */
interface AskRequest {
  question: string;
  req: DeepQuestionRequest;
  scopeLabel?: string;
  matchedFlowTitle?: string;
}

type PlaceholderSet = "ask" | "change" | "scopedAsk" | "scopedChange";

/** Placeholders from the longest to the shortest; the input shows the longest that fits. */
function placeholderCandidates(t: Translator, set: PlaceholderSet): string[] {
  return [
    t(`composer.placeholders.${set}.long`),
    t(`composer.placeholders.${set}.medium`),
    t(`composer.placeholders.${set}.short`),
    t(`composer.placeholders.${set}.minimal`)
  ];
}

export interface ComposerModeTrigger {
  seq: number;
  mode: "ask" | "build";
  initialPrompt?: string;
  /** Pre-scopes Ask and Build to one place on the map; omitted keeps the current scope. */
  scope?: ComposerScope | null;
}

export interface CommandComposerProps {
  snapshot: MoleCodeSnapshot;
  codeSheetOpen?: boolean;
  applyingAgent: boolean;
  externalModeTrigger?: ComposerModeTrigger | null;
  onAskSystem: (req: DeepQuestionRequest, follow: AskFollow) => Promise<DeepQuestionResponse>;
  /** Finds the map element a name in an answer stands for; such names become links to it. */
  answerLinks?: AnswerLinkLookup;
  onAnswerLink?: (link: AnswerLink) => void;
  onFocusMatchedScenario: (scenarioId: string, stepId?: string) => void;
  /** Flow the user is looking at; Ask questions are grounded in it instead of the whole system. */
  askScope?: { flowId: string; title: string } | null;
  /** False on a map without layers, where there is nothing to draw a change on. */
  canChange: boolean;
  /** What a change is pointed at: the selected layer or call, or null for the whole level. */
  /** `fixed` when it follows from where you are (a leaf level), not from a selection to clear. */
  changePoint?: { label: string; fixed?: boolean } | null;
  onClearChangePoint?: () => void;
  /** Stops waiting for a draft being written. */
  onCancelDraft?: () => void;
  /** Draws (or revises) the draft from what the user typed; resolves true once it is on the map. */
  onDraftChange: (intent: string) => Promise<boolean>;
  drafting: boolean;
  hasDraft: boolean;
  /** The draft's bar, shown right above the composer while a draft is open. */
  draftBar?: ReactNode;
  /** Starts the walkthrough (a simulated run with the mole); absent where there is no layer map. */
  onWalkthrough?: () => void;
}

export function CommandComposer({
  snapshot,
  codeSheetOpen,
  applyingAgent,
  externalModeTrigger,
  onAskSystem,
  answerLinks,
  onAnswerLink,
  onFocusMatchedScenario,
  askScope,
  canChange,
  changePoint = null,
  onClearChangePoint,
  onCancelDraft,
  onDraftChange,
  drafting,
  hasDraft,
  draftBar,
  onWalkthrough
}: CommandComposerProps) {
  const [expanded, setExpanded] = useState(false);
  const [modeState, setMode] = useState<"ask" | "build">("ask");
  const mode = canChange ? modeState : "ask";
  const [scope, setScope] = useState<ComposerScope | null>(null);
  const [prompt, setPrompt] = useState("");
  const [ask, setAsk] = useState<AskAnswer | null>(null);
  /** The request being answered: Stop aborts it, and a newer question replaces it. */
  const controllerRef = useRef<AbortController | null>(null);
  /** The last question asked, as Try again asks it again. */
  const lastAskRef = useRef<AskRequest | null>(null);

  const { t } = useI18n();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const { setZoomSlot } = useChromeSafeZone();
  const placeholderSet: PlaceholderSet =
    mode === "ask" ? (scope ? "scopedAsk" : "ask") : changePoint ? "scopedChange" : "change";
  const placeholders = useMemo(
    () => placeholderCandidates(t, placeholderSet),
    [t, placeholderSet]
  );
  const placeholder = useFittingPlaceholder(inputRef, placeholders);

  useEffect(() => {
    if (!externalModeTrigger) return;
    setMode(externalModeTrigger.mode);
    if (externalModeTrigger.scope !== undefined) {
      setScope(externalModeTrigger.scope);
    }
    if (externalModeTrigger.initialPrompt) {
      setPrompt(externalModeTrigger.initialPrompt);
    }
    setExpanded(true);
    window.setTimeout(() => inputRef.current?.focus(), 30);
  }, [externalModeTrigger]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setExpanded((prev) => {
          const next = !prev;
          if (next) {
            window.setTimeout(() => inputRef.current?.focus(), 30);
          }
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const findMatchingScenarioForAnswer = (
    q: string,
    referencedFiles: string[]
  ): { scenarioId: string; stepId?: string; title: string } | null => {
    const scenarios = snapshot.scenarios ?? [];
    if (scenarios.length === 0) return null;

    const qLower = q.toLowerCase();
    const refSet = new Set(referencedFiles.map((f) => f.replace(/\\/g, "/")));

    let best: {
      scenarioId: string;
      stepId?: string;
      title: string;
      score: number;
    } | null = null;

    for (const sc of scenarios) {
      let score = 0;
      let matchedStepId: string | undefined;

      for (const word of qLower.split(/\s+/).filter((w) => w.length >= 4)) {
        if (sc.title.toLowerCase().includes(word) || sc.story.toLowerCase().includes(word)) {
          score += 3;
        }
      }

      for (const st of sc.steps) {
        const normFile = st.filePath.replace(/\\/g, "/");
        if (refSet.has(normFile)) {
          score += 5;
          matchedStepId = matchedStepId ?? st.id;
        }
        for (const word of qLower.split(/\s+/).filter((w) => w.length >= 4)) {
          if (st.title.toLowerCase().includes(word) || st.story.toLowerCase().includes(word)) {
            score += 2;
            matchedStepId = matchedStepId ?? st.id;
          }
        }
      }

      if (score > 0 && (!best || score > best.score)) {
        best = {
          scenarioId: sc.id,
          stepId: matchedStepId,
          title: sc.title,
          score
        };
      }
    }

    return best;
  };

  // The map this composer has on screen (committed, never a render still in progress): a question
  // is asked from it, its answer must still be about it, and the matcher reads its journeys.
  const findMatchRef = useRef(findMatchingScenarioForAnswer);
  const shownSnapshotRef = useRef(snapshot);
  useLayoutEffect(() => {
    findMatchRef.current = findMatchingScenarioForAnswer;
    shownSnapshotRef.current = snapshot;
  });

  /**
   * Asks a question and shows it at once, with its answer's stages as the server reports them.
   * A newer question, Stop, closing the panel or another target abort it; only the latest
   * question's events land.
   */
  const askQuestion = useCallback(
    async (request: AskRequest) => {
      const { question, req, scopeLabel, matchedFlowTitle } = request;
      lastAskRef.current = request;
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const current = () => controllerRef.current === controller;
      setAsk({ question, status: "thinking", startedAt: Date.now(), scopeLabel, matchedFlowTitle });
      const askFromShownMap = () => {
        const shown = shownSnapshotRef.current;
        return onAskSystem(req, {
          from: {
            snapshotId: snapshotIdOf(shown),
            analysis: snapshotAnalysisOf(shown),
            // A refresh while it was written (same target, new reading) makes the answer out of date.
            shownAnalysis: () => snapshotAnalysisOf(shownSnapshotRef.current)
          },
          signal: controller.signal,
          onStage: (stage) => {
            if (current()) setAsk((prev) => (prev ? { ...prev, stage } : prev));
          }
        });
      };
      try {
        let res: DeepQuestionResponse;
        try {
          res = await askFromShownMap();
        } catch (err) {
          // The code was read anew while it was asked: asked again, once, about the map now on screen.
          if (!(err instanceof AskFailed) || err.kind !== "moved" || !current()) throw err;
          await untilMapMovesOn(() => snapshotAnalysisOf(shownSnapshotRef.current), err.askedAnalysis, controller.signal);
          if (!current()) return;
          res = await askFromShownMap();
        }
        if (!current()) return;
        // A grounded question is already about what the user sees. The answer never opens a card by
        // itself (a card the user closed must stay closed): its journey chip opens it when clicked.
        const matched = req.elementId !== "system" ? null : findMatchRef.current(question, res.referencedFiles);
        setAsk((prev) =>
          prev
            ? {
                ...prev,
                status: "answered",
                answer: res.answer,
                provider: res.provider,
                matchedFlowTitle: prev.matchedFlowTitle ?? matched?.title,
                matchedFlow: matched ? { scenarioId: matched.scenarioId, stepId: matched.stepId } : undefined
              }
            : prev
        );
      } catch (err) {
        if (!current() || controller.signal.aborted) return;
        setAsk((prev) =>
          prev ? { ...prev, status: "failed", failure: err instanceof AskFailed ? err.kind : "server" } : prev
        );
      } finally {
        if (current()) controllerRef.current = null;
      }
    },
    [onAskSystem]
  );

  const stopAsking = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setAsk((prev) => (prev && prev.status === "thinking" ? { ...prev, status: "stopped" } : prev));
  }, []);

  const closeAnswer = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    // Closing from inside the answer hands focus back to where the question was typed.
    const focusInside = document.activeElement?.closest("[data-testid='composer-answer']");
    setAsk(null);
    if (focusInside || document.activeElement === document.body) inputRef.current?.focus();
  }, []);

  // Another target on screen (a repository, branch, comparison or pull request): its map is not the
  // one the answer was about, so a pending answer is dropped and the shown one closes.
  const shownTarget = targetKey(snapshot.target);
  useEffect(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    lastAskRef.current = null;
    setAsk(null);
    // What a question was pointed at belongs to the map it was on.
    setScope(null);
  }, [shownTarget]);

  const retryAsk = useCallback(() => {
    if (lastAskRef.current) void askQuestion(lastAskRef.current);
  }, [askQuestion]);

  // Stop listening when the composer goes away.
  useEffect(() => () => controllerRef.current?.abort(), []);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;

    if (mode === "ask") {
      const req: DeepQuestionRequest = {
        question: trimmed,
        // An item picked from its card wins over the flow merely in view.
        elementType: scope?.targetType ?? "stage",
        elementId: scope?.targetId ?? askScope?.flowId ?? "system"
      };
      setPrompt("");
      void askQuestion({
        question: trimmed,
        req,
        scopeLabel: scope?.label,
        matchedFlowTitle: scope ? undefined : askScope?.title
      });
      return;
    }

    // Change: draw the draft (or revise it); nothing is built until the user asks for it.
    if (await onDraftChange(trimmed)) setPrompt("");
  };
  if (codeSheetOpen) {
    return null;
  }

  const pointText = changePoint
    ? t("composer.scope.pointed", { label: changePoint.label })
    : t("composer.scope.thisLevel");
  const submitText =
    mode === "ask"
      ? t("composer.modes.ask")
      : drafting
        ? t("composer.submit.drafting")
        : hasDraft
          ? t("composer.submit.updateDraft")
          : t("composer.submit.draft");

  return (
    <div
      className="fl-composer-dock is-permanent-glass"
      data-testid="chrome-composer-dock"
      data-mode={mode}
      // The map a question would be asked from (its snapshot), as committed on screen.
      data-snapshot-id={snapshotIdOf(snapshot) || undefined}
    >
      {draftBar}

      {ask && (
        <AskAnswerPanel
          ask={ask}
          linkFor={answerLinks}
          onLink={onAnswerLink}
          onStop={stopAsking}
          onRetry={retryAsk}
          onClose={closeAnswer}
          onOpenFlow={(flow) => onFocusMatchedScenario(flow.scenarioId, flow.stepId)}
        />
      )}

      <form
        className={`fl-composer-bar fl-glass-surface ${
          expanded ? "is-focused" : ""
        } ${scope || mode === "build" ? "is-scoped" : ""}`}
        onSubmit={(e) => void handleSubmit(e)}
      >
        {canChange && (
        <div className="fl-composer-mode-switch" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ask"}
            className={`fl-composer-mode-btn ${mode === "ask" ? "is-active" : ""}`}
            aria-label={t("composer.modes.ask")}
            title={t("composer.modes.askTitle")}
            onClick={() => setMode("ask")}
          >
            <MessageSquare size={12} />
            <span className="fl-composer-collapsible-label">
              {t("composer.modes.ask")}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "build"}
            className={`fl-composer-mode-btn is-build ${
              mode === "build" ? "is-active" : ""
            }`}
            aria-label={t("composer.modes.build")}
            title={t("composer.modes.buildTitle")}
            onClick={() => setMode("build")}
          >
            <PenLine size={12} />
            <span className="fl-composer-collapsible-label">
              {t("composer.modes.build")}
            </span>
          </button>
        </div>
        )}

        {onWalkthrough && (
          <button
            type="button"
            className="fl-composer-mode-btn fl-composer-walk-btn"
            data-testid="composer-walkthrough"
            aria-label={t("walkthrough.entry")}
            title={t("walkthrough.entryTitle")}
            onClick={onWalkthrough}
          >
            <Footprints size={12} aria-hidden="true" />
            <span className="fl-composer-collapsible-label">{t("walkthrough.entry")}</span>
          </button>
        )}

        {mode === "ask" && scope && (
          <span
            className="fl-composer-scope-chip"
            data-testid="composer-scope-chip"
            title={scope.label}
          >
            <Crosshair size={12} aria-hidden="true" />
            <span
              className="fl-composer-scope-label"
              dir="auto"
              data-truncate="tooltip"
              title={scope.label}
            >
              {scope.label}
            </span>
            <button
              type="button"
              className="fl-composer-scope-clear"
              onClick={() => setScope(null)}
              aria-label={t("composer.scope.clear")}
            >
              <X size={11} />
            </button>
          </span>
        )}
        {mode === "build" && (
          // Point: a change is about what is selected on the map, or the whole level you are on.
          <span
            className={`fl-composer-scope-chip is-change${changePoint ? "" : " is-level"}`}
            data-testid="composer-scope-chip"
            data-scope={changePoint ? "pointed" : "level"}
            title={changePoint ? changePoint.label : t("composer.scope.thisLevelHint")}
          >
            {changePoint ? <Crosshair size={12} aria-hidden="true" /> : <Layers size={12} aria-hidden="true" />}
            <span className="fl-composer-scope-label" data-truncate="tooltip" title={pointText}>
              {pointText}
            </span>
            {changePoint && !changePoint.fixed && onClearChangePoint && (
              <button
                type="button"
                className="fl-composer-scope-clear"
                onClick={onClearChangePoint}
                aria-label={t("composer.scope.clearPoint")}
              >
                <X size={11} />
              </button>
            )}
          </span>
        )}

        <input
          ref={inputRef}
          type="text"
          // Empty, it follows the interface so the placeholder reads the right way.
          dir={prompt ? "auto" : undefined}
          data-testid="composer-input"
          aria-label={
            mode === "ask"
              ? scope
                ? t("composer.input.askAboutScope", { label: scope.label })
                : t("composer.input.askAboutSystem")
              : changePoint
                ? t("composer.input.changeScope", { label: changePoint.label })
                : t("composer.input.describeChange")
          }
          value={prompt}
          onFocus={() => setExpanded(true)}
          onBlur={() => setExpanded(false)}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            // Ctrl+Enter builds the open draft (the app handles it); it never sends the text.
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && hasDraft) e.preventDefault();
          }}
          placeholder={placeholder}
          className="fl-composer-input"
          disabled={applyingAgent || drafting}
        />

        {drafting && onCancelDraft ? (
          <button
            type="button"
            className="fl-btn fl-btn-secondary fl-btn-sm fl-composer-submit"
            data-testid="composer-stop"
            aria-label={t("composer.submit.stopHint")}
            title={t("composer.submit.stopHint")}
            onClick={onCancelDraft}
          >
            <Square size={11} aria-hidden="true" />
            <span className="fl-composer-collapsible-label">{t("composer.submit.stop")}</span>
          </button>
        ) : (
        <button
          type="submit"
          className="fl-btn fl-btn-primary fl-btn-sm fl-composer-submit"
          data-testid="composer-submit"
          aria-label={submitText}
          title={submitText}
          disabled={!prompt.trim() || applyingAgent || drafting}
        >
          {mode === "ask" ? <Send size={12} /> : <PenLine size={12} />}
          <span className="fl-composer-collapsible-label">{submitText}</span>
        </button>
        )}

        <span className="fl-composer-divider" aria-hidden="true" />
        <div
          className="fl-composer-zoom-slot"
          data-testid="chrome-zoom-slot"
          ref={setZoomSlot}
        />
      </form>
    </div>
  );
}
