import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  MessageSquare,
  Rocket,
  Send,
  Sparkles,
  Wrench,
  X
} from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { resolveTextDir } from "../i18n";
import { useFittingPlaceholder } from "../useFittingPlaceholder";
import type {
  ApplyChangesRequest,
  DeepQuestionRequest,
  FlowLensSnapshot,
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

export interface CommandComposerProps {
  snapshot: FlowLensSnapshot;
  codeSheetOpen?: boolean;
  language: UiLanguage;
  applyingAgent: boolean;
  externalModeTrigger?: {
    seq: number;
    mode: "ask" | "build";
    initialPrompt?: string;
  } | null;
  onAskSystem: (req: DeepQuestionRequest) => Promise<{
    answer: string;
    provider: string;
    referencedFiles: string[];
  }>;
  onFocusMatchedScenario: (scenarioId: string, stepId?: string) => void;
  onBuildFeature: (req: ApplyChangesRequest) => Promise<void>;
  /** Flow the user is looking at; Ask questions are grounded in it instead of the whole system. */
  askScope?: { flowId: string; title: string } | null;
}

export function CommandComposer({
  snapshot,
  codeSheetOpen,
  language,
  applyingAgent,
  externalModeTrigger,
  onAskSystem,
  onFocusMatchedScenario,
  onBuildFeature,
  askScope
}: CommandComposerProps) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<"ask" | "build">("ask");
  const [buildTarget, setBuildTarget] = useState<"pr" | "local">("pr");
  const [prompt, setPrompt] = useState("");
  const [asking, setAsking] = useState(false);
  const [latestAnswer, setLatestAnswer] = useState<{
    question: string;
    answer: string;
    provider: string;
    matchedFlowTitle?: string;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const { setZoomSlot } = useChromeSafeZone();
  const placeholder = useFittingPlaceholder(
    inputRef,
    mode === "ask" ? ASK_PLACEHOLDERS : BUILD_PLACEHOLDERS
  );

  useEffect(() => {
    if (!externalModeTrigger) return;
    setMode(externalModeTrigger.mode);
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
          elementType: "stage",
          elementId: askScope?.flowId ?? "system"
        });
        const matched = askScope
          ? null
          : findMatchingScenarioForAnswer(trimmed, res.referencedFiles);
        if (matched) {
          onFocusMatchedScenario(matched.scenarioId, matched.stepId);
        }
        setLatestAnswer({
          question: trimmed,
          answer: res.answer,
          provider: res.provider,
          matchedFlowTitle: askScope?.title ?? matched?.title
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

    // Build / Change Mode -> run autonomous agent across system & open PR (or apply locally)
    const instruction = trimmed;
    setPrompt("");
    await onBuildFeature({
      mode: buildTarget,
      title: `FlowLens: ${instruction.slice(0, 56)}`,
      directInstruction: {
        targetType: "stage",
        targetId: "system",
        targetLabel: snapshot.target.repoName,
        instruction
      }
    });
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
        }`}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="fl-composer-mode-switch" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ask"}
            className={`fl-composer-mode-btn ${mode === "ask" ? "is-active" : ""}`}
            onClick={() => setMode("ask")}
          >
            <MessageSquare size={12} />
            <span>Ask</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "build"}
            className={`fl-composer-mode-btn is-build ${
              mode === "build" ? "is-active" : ""
            }`}
            onClick={() => setMode("build")}
          >
            <Wrench size={12} />
            <span>Build</span>
          </button>
        </div>

        <input
          ref={inputRef}
          type="text"
          dir="auto"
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
            aria-label="Build output mode"
          >
            <button
              type="button"
              className={`fl-composer-seg-item ${
                buildTarget === "pr" ? "is-active" : ""
              }`}
              onClick={() => setBuildTarget("pr")}
            >
              PR
            </button>
            <button
              type="button"
              className={`fl-composer-seg-item ${
                buildTarget === "local" ? "is-active" : ""
              }`}
              onClick={() => setBuildTarget("local")}
            >
              Local
            </button>
          </div>
        )}

        <button
          type="submit"
          className="fl-btn fl-btn-primary fl-btn-sm"
          disabled={!prompt.trim() || asking || applyingAgent}
        >
          {mode === "ask" ? <Send size={12} /> : <Rocket size={12} />}
          <span>
            {asking
              ? "Thinking..."
              : applyingAgent
                ? "Building..."
                : mode === "ask"
                  ? "Ask"
                  : buildTarget === "pr"
                    ? "Build"
                    : "Apply"}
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
