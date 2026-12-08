import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import type { AskFailure } from "../api";
import type { AnswerLink, AnswerLinkLookup } from "../answerLinks";
import { useChromeSafeZone } from "../chromeSafeZone";
import { useI18n, type Translator } from "../i18n";
import type { AskStage } from "../types";
import { AnswerText } from "./AnswerText";
import { WorkingLine } from "./WorkingLine";

/** One question and where its answer is: being written, written, failed or stopped. */
export interface AskAnswer {
  question: string;
  status: "thinking" | "answered" | "failed" | "stopped";
  startedAt: number;
  /** The stage the server said it started last; none until it says one. */
  stage?: AskStage;
  answer?: string;
  provider?: string;
  failure?: AskFailure;
  /** What the question was about, when it was pointed at something. */
  scopeLabel?: string;
  /** The journey the answer is about. */
  matchedFlowTitle?: string;
  /** That journey on the map, opened only when the reader clicks its chip. */
  matchedFlow?: { scenarioId: string; stepId?: string };
}

export interface AskAnswerPanelProps {
  ask: AskAnswer;
  linkFor?: AnswerLinkLookup;
  onLink?: (link: AnswerLink) => void;
  onStop: () => void;
  onRetry: () => void;
  onClose: () => void;
  onOpenFlow: (flow: { scenarioId: string; stepId?: string }) => void;
}

/** Models said by their product name; anything unknown keeps its id. */
type ProviderKey = "copilot" | "claude" | "codex" | "gemini" | "cursor" | "aider" | "openai" | "ollama" | "custom";
const PROVIDER_KEYS: Record<string, ProviderKey> = {
  copilot: "copilot",
  claude: "claude",
  codex: "codex",
  "gemini-cli": "gemini",
  gemini: "gemini",
  cursor: "cursor",
  aider: "aider",
  openai: "openai",
  anthropic: "claude",
  ollama: "ollama",
  "custom-cli": "custom",
  "custom-agent": "custom"
};
const FROM_THE_MAP = "deterministic-structural";
/** Quick answers show no clock; a slow one says how long it has been. */
const ELAPSED_AFTER_SECONDS = 5;

function providerName(t: Translator, provider: string): string {
  const key = PROVIDER_KEYS[provider];
  return key ? t(`composer.answer.providers.${key}`) : provider;
}

function stageText(t: Translator, ask: AskAnswer): string {
  const stage = ask.stage;
  if (!stage) return t("composer.answer.stages.sending");
  if (stage.stage === "map")
    return ask.scopeLabel
      ? t("composer.answer.stages.mapAbout", { label: ask.scopeLabel })
      : t("composer.answer.stages.map");
  if (stage.stage === "asking") return t("composer.answer.stages.asking", { provider: providerName(t, stage.provider) });
  return t("composer.answer.stages.fallback");
}

/**
 * The answer to a question, rising from the bottom bar it was asked in and as wide as it: the
 * question stays in a header that never scrolls away (with × to close, as Esc does), the answer
 * is written in the interface's reading direction, and while it is being written the panel says
 * which stage it is at, for how long, and offers Stop.
 */
export function AskAnswerPanel({ ask, linkFor, onLink, onStop, onRetry, onClose, onOpenFlow }: AskAnswerPanelProps) {
  const { t, dir } = useI18n();
  const { setAnswerPanelHeight } = useChromeSafeZone();
  const panelRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrolled, setScrolled] = useState(false);

  // A new question starts at the top of its answer.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setScrolled(false);
  }, [ask.startedAt]);

  // Stop and Try again swap places: pressing one moves focus to what replaces it (the other button,
  // or × once the answer is in), never to the page.
  const focusNextRef = useRef(false);
  const stop = () => {
    focusNextRef.current = true;
    onStop();
  };
  const retry = () => {
    focusNextRef.current = true;
    onRetry();
  };
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !focusNextRef.current) return;
    focusNextRef.current = false;
    const next =
      panel.querySelector<HTMLElement>("[data-testid='answer-working'] button") ??
      panel.querySelector<HTMLElement>("[data-testid='composer-answer-close']");
    next?.focus();
  }, [ask.status, ask.startedAt]);

  // The panel takes the band above the bar it rises from: the map's reveals, the outline and the
  // other panels keep clear of it, for as long as it shows and at the height it has now.
  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const report = () => setAnswerPanelHeight(Math.round(el.getBoundingClientRect().height));
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => {
      observer.disconnect();
      setAnswerPanelHeight(0);
    };
  }, [setAnswerPanelHeight]);

  // Esc closes the answer (and stops it), unless a menu or dialog is open: that one closes first.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // The first-run coach is a dialog that never takes Esc; it doesn't hold the answer open.
      const popup = Array.from(
        document.querySelectorAll("[role='menu'], [role='dialog']:not([data-testid='coach-overlay']), [role='listbox']")
      ).some((el) => !panelRef.current?.contains(el));
      if (popup) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const fromTheMap = ask.provider === FROM_THE_MAP;
  return (
    <section
      ref={panelRef}
      className={`fl-composer-answer-card fl-glass-surface${scrolled ? " is-scrolled" : ""}`}
      data-testid="composer-answer"
      data-status={ask.status}
      aria-label={t("composer.answer.region")}
      dir={dir}
    >
      <header className="fl-composer-answer-header">
        <span className="fl-composer-answer-q" data-testid="composer-answer-question" title={ask.question}>
          <bdi>{ask.question}</bdi>
        </span>
        <button
          type="button"
          className="fl-icon-ghost-btn fl-composer-answer-close"
          data-testid="composer-answer-close"
          onClick={onClose}
          aria-label={t("composer.answer.dismiss")}
          title={t("composer.answer.dismissHint")}
        >
          <X size={14} />
        </button>
      </header>
      <div
        ref={scrollRef}
        className="fl-composer-answer-scroll"
        data-testid="composer-answer-scroll"
        // A long answer scrolls with the keyboard too.
        tabIndex={0}
        aria-label={ask.question}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}
      >
        {ask.status === "thinking" && (
          <WorkingLine
            placement="inline"
            testId="answer-working"
            title={t("composer.answer.thinking")}
            phase={stageText(t, ask)}
            startedAt={ask.startedAt}
            elapsedAfter={ELAPSED_AFTER_SECONDS}
            onStop={stop}
          />
        )}
        {ask.status === "failed" && (
          <WorkingLine
            placement="inline"
            testId="answer-working"
            title={t("composer.answer.noAnswer")}
            error={t(`composer.answer.failures.${ask.failure ?? "server"}`)}
            onRetry={retry}
          />
        )}
        {ask.status === "stopped" && (
          <WorkingLine
            placement="inline"
            testId="answer-working"
            tone="notice"
            title={t("composer.answer.stopped")}
            phase={t("composer.answer.stoppedHint")}
            onRetry={retry}
          />
        )}
        {/* The working line said each stage; this says the answer is here, for those who listen. */}
        <span className="fl-visually-hidden" role="status" aria-live="polite">
          {ask.status === "answered" ? t("composer.answer.ready") : ""}
        </span>
        {ask.status === "answered" && ask.answer !== undefined && (
          <div className="fl-composer-answer-body">
            <AnswerText text={ask.answer} dir={dir} linkFor={linkFor} onLink={onLink} />
          </div>
        )}
      </div>
      {ask.status === "answered" && (
        <footer className="fl-composer-answer-footer">
          <span className="fl-qa-provider" data-testid="composer-answer-provider">
            {fromTheMap
              ? t("composer.answer.fromTheMap")
              : t("composer.answer.via", { provider: providerName(t, ask.provider ?? "") })}
          </span>
          {ask.scopeLabel && (
            <span className="fl-composer-spotlight-tag">
              <ArrowUpRight size={11} className="fl-flip-rtl" />
              {t("composer.answer.about", { label: ask.scopeLabel })}
            </span>
          )}
          {ask.matchedFlowTitle && ask.matchedFlow ? (
            <button
              type="button"
              className="fl-composer-spotlight-tag is-action"
              data-testid="composer-answer-flow"
              onClick={() => onOpenFlow(ask.matchedFlow!)}
            >
              <ArrowUpRight size={11} className="fl-flip-rtl" />
              {t("composer.answer.focusedFlow", { title: ask.matchedFlowTitle })}
            </button>
          ) : ask.matchedFlowTitle ? (
            <span className="fl-composer-spotlight-tag">
              <ArrowUpRight size={11} className="fl-flip-rtl" />
              {t("composer.answer.focusedFlow", { title: ask.matchedFlowTitle })}
            </span>
          ) : null}
        </footer>
      )}
    </section>
  );
}
