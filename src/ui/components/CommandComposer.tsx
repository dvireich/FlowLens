import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Crosshair,
  MessageSquare,
  Pin,
  Rocket,
  Send,
  Sparkles,
  Wrench,
  X
} from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import type { ComposerScope } from "../contextCard";
import { resolveTextDir } from "../i18n";
import { useFittingPlaceholder } from "../useFittingPlaceholder";
import type {
  ApplyChangesRequest,
  DeepQuestionRequest,
  FlowLensSnapshot,
  PinnedChangeItem,
  UiLanguage
} from "../types";
import { BilingualText } from "./BilingualText";

const ASK_PLACEHOLDERS = [
  "Ask how any journey works, what changed, or where a rule lives…",
  "Ask how any journey works or what changed…",
  "Ask about any journey…",
  "Ask…"
] as const;

const BUILD_PLACEHOLDERS = [
  "Describe a feature or architectural change for the AI agent to build…",
  "Describe a feature or change to build…",
  "Describe a change…",
  "Describe…"
] as const;

const SCOPED_ASK_PLACEHOLDERS = [
  "Ask anything about this — how it works, what breaks if it changes…",
  "Ask anything about this…",
  "Ask about this…",
  "Ask…"
] as const;

const SCOPED_BUILD_PLACEHOLDERS = [
  "Describe how this should change for the agent to build…",
  "Describe how this should change…",
  "Describe the change…",
  "Describe…"
] as const;

type BuildTarget = "pr" | "local" | "queue";

const BUILD_TARGETS: Array<{
  id: BuildTarget;
  label: string;
  submitLabel: string;
  tooltip: string;
  needsScope?: boolean;
}> = [
  { id: "pr", label: "PR", submitLabel: "Build", tooltip: "Build it and open a pull request" },
  { id: "local", label: "Local", submitLabel: "Apply", tooltip: "Apply it to your working tree" },
  {
    id: "queue",
    label: "Queue",
    submitLabel: "Queue",
    tooltip: "Pin it to the plan and build it later",
    needsScope: true
  }
];

export interface ComposerModeTrigger {
  seq: number;
  mode: "ask" | "build";
  initialPrompt?: string;
  /** Pre-scopes Ask and Build to one place on the map; omitted keeps the current scope. */
  scope?: ComposerScope | null;
}

export interface CommandComposerProps {
  snapshot: FlowLensSnapshot;
  codeSheetOpen?: boolean;
  language: UiLanguage;
  applyingAgent: boolean;
  submittingPin?: boolean;
  externalModeTrigger?: ComposerModeTrigger | null;
  onAskSystem: (req: DeepQuestionRequest) => Promise<{
    answer: string;
    provider: string;
    referencedFiles: string[];
  }>;
  onFocusMatchedScenario: (scenarioId: string, stepId?: string) => void;
  onBuildFeature: (req: ApplyChangesRequest) => Promise<void>;
  /** Flow the user is looking at; Ask questions are grounded in it instead of the whole system. */
  askScope?: { flowId: string; title: string } | null;
  onQueueChange?: (
    item: Omit<PinnedChangeItem, "id" | "createdAt">
  ) => Promise<void>;
}

export function CommandComposer({
  snapshot,
  codeSheetOpen,
  language,
  applyingAgent,
  submittingPin,
  externalModeTrigger,
  onAskSystem,
  onFocusMatchedScenario,
  onBuildFeature,
  askScope,
  onQueueChange
}: CommandComposerProps) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<"ask" | "build">("ask");
  const [buildTarget, setBuildTarget] = useState<BuildTarget>("pr");
  const [scope, setScope] = useState<ComposerScope | null>(null);
  const [prompt, setPrompt] = useState("");
  const [asking, setAsking] = useState(false);
  const [latestAnswer, setLatestAnswer] = useState<{
    question: string;
    answer: string;
    provider: string;
    matchedFlowTitle?: string;
    scopeLabel?: string;
  } | null>(null);

  const canQueue = Boolean(scope && onQueueChange);
  const effectiveTarget: BuildTarget =
    buildTarget === "queue" && !canQueue ? "pr" : buildTarget;
  const targetInfo = BUILD_TARGETS.find((t) => t.id === effectiveTarget)!;

  const inputRef = useRef<HTMLInputElement | null>(null);
  const { setZoomSlot } = useChromeSafeZone();
  const placeholder = useFittingPlaceholder(
    inputRef,
    mode === "ask"
      ? scope
        ? SCOPED_ASK_PLACEHOLDERS
        : ASK_PLACEHOLDERS
      : scope
        ? SCOPED_BUILD_PLACEHOLDERS
        : BUILD_PLACEHOLDERS
  );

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
        const matched = scope || askScope
          ? null
          : findMatchingScenarioForAnswer(trimmed, res.referencedFiles);
        if (matched) {
          onFocusMatchedScenario(matched.scenarioId, matched.stepId);
        }
        setLatestAnswer({
          question: trimmed,
          answer: res.answer,
          provider: res.provider,
          matchedFlowTitle: scope ? undefined : (askScope?.title ?? matched?.title),
          scopeLabel: scope?.label
        });
        setPrompt("");
      } catch (err) {
        setLatestAnswer({
          question: trimmed,
          answer: `⚠️ ${
            err instanceof Error ? err.message : "Failed to answer question."
          }`,
          provider: "error"
        });
      } finally {
        setAsking(false);
      }
      return;
    }

    if (effectiveTarget === "queue") {
      await handleQueue();
      return;
    }

    // Build / Change Mode -> run autonomous agent across system & open PR (or apply locally)
    const instruction = trimmed;
    setPrompt("");
    await onBuildFeature({
      mode: effectiveTarget,
      title: `FlowLens: ${(scope ? `${scope.label}: ${instruction}` : instruction).slice(0, 56)}`,
      directInstruction: scope
        ? {
            targetType: scope.targetType,
            targetId: scope.targetId,
            targetLabel: scope.label,
            filePath: scope.filePath,
            line: scope.line,
            instruction
          }
        : {
            targetType: "stage",
            targetId: "system",
            targetLabel: snapshot.target.repoName,
            instruction
          }
    });
  };

  const handleQueue = async () => {
    const instruction = prompt.trim();
    if (!scope || !instruction || !onQueueChange) return;
    await onQueueChange({
      targetType: scope.targetType,
      targetId: scope.targetId,
      targetLabel: scope.label,
      filePath: scope.filePath,
      line: scope.line,
      instruction
    });
    setPrompt("");
  };

  if (codeSheetOpen) {
    return null;
  }

  return (
    <div
      className="fl-composer-dock is-permanent-glass"
      data-testid="chrome-composer-dock"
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
              aria-label="Dismiss answer"
            >
              <X size={13} />
            </button>
          </div>
          <div
            className="fl-composer-answer-body"
            dir={resolveTextDir(latestAnswer.answer)}
          >
            <BilingualText text={latestAnswer.answer} language={language} />
          </div>
          <div className="fl-composer-answer-footer">
            <span className="fl-qa-provider">via {latestAnswer.provider}</span>
            {latestAnswer.scopeLabel && (
              <span className="fl-composer-spotlight-tag">
                <ArrowUpRight size={11} />
                About: {latestAnswer.scopeLabel}
              </span>
            )}
            {latestAnswer.matchedFlowTitle && (
              <span className="fl-composer-spotlight-tag">
                <ArrowUpRight size={11} />
                Focused flow: {latestAnswer.matchedFlowTitle}
              </span>
            )}
          </div>
        </div>
      )}

      <form
        className={`fl-composer-bar fl-glass-surface ${
          expanded ? "is-focused" : ""
        } ${scope ? "is-scoped" : ""}`}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="fl-composer-mode-switch" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ask"}
            className={`fl-composer-mode-btn ${mode === "ask" ? "is-active" : ""}`}
            aria-label="Ask"
            title="Ask a question"
            onClick={() => setMode("ask")}
          >
            <MessageSquare size={12} />
            <span className="fl-composer-collapsible-label">Ask</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "build"}
            className={`fl-composer-mode-btn is-build ${
              mode === "build" ? "is-active" : ""
            }`}
            aria-label="Build"
            title="Have the agent build a change"
            onClick={() => setMode("build")}
          >
            <Wrench size={12} />
            <span className="fl-composer-collapsible-label">Build</span>
          </button>
        </div>

        {scope && (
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
              aria-label="Ask about the whole system instead"
            >
              <X size={11} />
            </button>
          </span>
        )}

        <input
          ref={inputRef}
          type="text"
          dir="auto"
          data-testid="composer-input"
          aria-label={
            scope
              ? `${mode === "ask" ? "Ask about" : "Change"} ${scope.label}`
              : mode === "ask"
                ? "Ask about the system"
                : "Describe a change"
          }
          value={prompt}
          onFocus={() => setExpanded(true)}
          onBlur={() => setExpanded(false)}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={placeholder}

          className="fl-composer-input"
          disabled={asking || applyingAgent}
        />

        {mode === "build" && (
          <div
            className="fl-composer-mode-seg"
            role="group"
            aria-label="What the agent does with it"
          >
            {BUILD_TARGETS.filter((t) => !t.needsScope || canQueue).map((t) => (
              <button
                key={t.id}
                type="button"
                className={`fl-composer-seg-item ${
                  effectiveTarget === t.id ? "is-active" : ""
                }`}
                aria-pressed={effectiveTarget === t.id}
                title={t.tooltip}
                onClick={() => setBuildTarget(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        <button
          type="submit"
          className="fl-btn fl-btn-primary fl-btn-sm fl-composer-submit"
          aria-label={
            asking
              ? "Thinking"
              : applyingAgent
                ? "Building"
                : mode === "ask"
                  ? "Ask"
                  : targetInfo.submitLabel
          }
          disabled={
            !prompt.trim() ||
            asking ||
            applyingAgent ||
            (mode === "build" && effectiveTarget === "queue" && submittingPin)
          }
        >
          {mode === "ask" ? (
            <Send size={12} />
          ) : effectiveTarget === "queue" ? (
            <Pin size={12} />
          ) : (
            <Rocket size={12} />
          )}
          <span className="fl-composer-collapsible-label">
            {asking
              ? "Thinking..."
              : applyingAgent
                ? "Building..."
                : mode === "ask"
                  ? "Ask"
                  : targetInfo.submitLabel}
          </span>
        </button>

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
