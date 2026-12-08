import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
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
import { resolveTextDir, useI18n, type Translator } from "../i18n";
import { useFittingPlaceholder } from "../useFittingPlaceholder";
import type { DeepQuestionRequest, MoleCodeSnapshot } from "../types";
import { BilingualText } from "./BilingualText";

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
  onAskSystem: (req: DeepQuestionRequest) => Promise<{
    answer: string;
    provider: string;
    referencedFiles: string[];
  }>;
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
  const [asking, setAsking] = useState(false);
  const [latestAnswer, setLatestAnswer] = useState<{
    question: string;
    answer: string;
    provider: string;
    matchedFlowTitle?: string;
    /** The journey the answer is about, opened only when the user clicks its chip. */
    matchedFlow?: { scenarioId: string; stepId?: string };
    scopeLabel?: string;
  } | null>(null);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;

    if (mode === "ask") {
      setAsking(true);
      try {
        const res = await onAskSystem({
          question: trimmed,
          // An item picked from its card wins over the flow merely in view.
          elementType: scope?.targetType ?? "stage",
          elementId: scope?.targetId ?? askScope?.flowId ?? "system"
        });
        // A grounded question is already about what the user sees; don't move the map away from it.
        // The answer never opens a card by itself (a card the user closed must stay closed): its
        // journey chip opens it when clicked.
        const matched = scope || askScope
          ? null
          : findMatchingScenarioForAnswer(trimmed, res.referencedFiles);
        setLatestAnswer({
          question: trimmed,
          answer: res.answer,
          provider: res.provider,
          matchedFlowTitle: scope ? undefined : (askScope?.title ?? matched?.title),
          matchedFlow: matched ? { scenarioId: matched.scenarioId, stepId: matched.stepId } : undefined,
          scopeLabel: scope?.label
        });
        setPrompt("");
      } catch (err) {
        setLatestAnswer({
          question: trimmed,
          answer: `⚠️ ${
            err instanceof Error ? err.message : t("composer.answer.failed")
          }`,
          provider: "error"
        });
      } finally {
        setAsking(false);
      }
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
      ? asking
        ? t("composer.submit.thinkingProgress")
        : t("composer.modes.ask")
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
    >
      {latestAnswer && (
        <div
          className="fl-composer-answer-card fl-glass-surface"
          data-testid="composer-answer"
        >
          <div className="fl-composer-answer-header">
            <span
              className="fl-composer-answer-q"
              dir={resolveTextDir(latestAnswer.question)}
            >
              {latestAnswer.question}
            </span>
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={() => setLatestAnswer(null)}
              aria-label={t("composer.answer.dismiss")}
            >
              <X size={13} />
            </button>
          </div>
          <div
            className="fl-composer-answer-body"
            dir={resolveTextDir(latestAnswer.answer)}
          >
            <BilingualText text={latestAnswer.answer} />
          </div>
          <div className="fl-composer-answer-footer">
            <span className="fl-qa-provider">
              {t("composer.answer.via", { provider: latestAnswer.provider })}
            </span>
            {latestAnswer.scopeLabel && (
              <span className="fl-composer-spotlight-tag">
                <ArrowUpRight size={11} className="fl-flip-rtl" />
                {t("composer.answer.about", { label: latestAnswer.scopeLabel })}
              </span>
            )}
            {latestAnswer.matchedFlowTitle && latestAnswer.matchedFlow ? (
              <button
                type="button"
                className="fl-composer-spotlight-tag is-action"
                data-testid="composer-answer-flow"
                onClick={() =>
                  onFocusMatchedScenario(latestAnswer.matchedFlow!.scenarioId, latestAnswer.matchedFlow!.stepId)
                }
              >
                <ArrowUpRight size={11} className="fl-flip-rtl" />
                {t("composer.answer.focusedFlow", {
                  title: latestAnswer.matchedFlowTitle
                })}
              </button>
            ) : latestAnswer.matchedFlowTitle ? (
              <span className="fl-composer-spotlight-tag">
                <ArrowUpRight size={11} className="fl-flip-rtl" />
                {t("composer.answer.focusedFlow", {
                  title: latestAnswer.matchedFlowTitle
                })}
              </span>
            ) : null}
          </div>
        </div>
      )}

      {draftBar}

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
          disabled={asking || applyingAgent || drafting}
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
          disabled={!prompt.trim() || asking || applyingAgent || drafting}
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
