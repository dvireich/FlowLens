import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, RotateCcw, Square, X } from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { useT } from "../i18n";
import "./WorkingLine.css";

export interface WorkingLineCount {
  done: number;
  /** Without a total the count reads "120 so far" and the bar keeps moving. */
  total?: number;
}

export interface WorkingLineProps {
  /**
   * `working` (default) shows that something is under way: a pulse, a moving bar, the time.
   * `notice` is a still statement about the map (nothing is under way): an info icon, no bar.
   * `done` says the work finished well: a check, no bar.
   */
  tone?: "working" | "notice" | "done";
  /** What is being done, already translated ("Opening miq"). */
  title: string;
  /** The step it is on now, already translated ("Reading its files"). */
  phase?: string;
  /** How far the step is: "120 of 574" with a filling bar, or "120 so far" without a total. */
  count?: WorkingLineCount;
  /** When the work started (epoch ms); without it no elapsed time is shown. */
  startedAt?: number;
  /** How long the whole work is expected to take, from `startedAt`. */
  estimateMs?: number;
  /** The elapsed time shows once the work has run this long (seconds); quick work shows none. */
  elapsedAfter?: number;
  /** One plain sentence saying what went wrong; it replaces the phase. */
  error?: string | null;
  onRetry?: () => void;
  onStop?: () => void;
  onDismiss?: () => void;
  /** Buttons of its own (open the result, show details), before Retry, Stop and close. */
  actions?: ReactNode;
  /**
   * `band` (default) is the strip under the top row, reserved in the chrome safe zone. `inline`
   * sits inside the surface the work belongs to (the answer panel), so it reserves nothing.
   */
  placement?: "band" | "inline";
  testId?: string;
}

const TICK_MS = 1000;
const MINUTE = 60;

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/**
 * The one way MoleCode says it is working on something: a calm glass line under the top bar with
 * what it is doing, the step it is on, how far along it is and for how long. It reserves its band
 * in the chrome safe zone while it shows, so the map and the other chrome move clear of it.
 */
export function WorkingLine({
  tone = "working",
  title,
  phase,
  count,
  startedAt,
  estimateMs,
  elapsedAfter = 1,
  error,
  onRetry,
  onStop,
  onDismiss,
  actions,
  placement = "band",
  testId = "working-line"
}: WorkingLineProps) {
  const t = useT();
  const { reserveWorkingLine } = useChromeSafeZone();
  useLayoutEffect(() => (placement === "band" ? reserveWorkingLine() : undefined), [placement, reserveWorkingLine]);

  const failed = Boolean(error);
  const working = tone === "working" && !failed;
  const now = useNow(startedAt !== undefined && working);
  const elapsedSeconds =
    startedAt !== undefined ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  const remainingSeconds =
    startedAt !== undefined && estimateMs !== undefined
      ? Math.ceil((startedAt + estimateMs - now) / 1000)
      : 0;
  const fraction =
    count?.total ? Math.min(1, Math.max(0, count.done / count.total)) : null;
  const detail = failed ? error! : phase;
  // The elapsed time reads like a clock ("0:07", "4:43"), left to right in every language.
  const clock = (seconds: number): string =>
    `${Math.floor(seconds / MINUTE)}:${String(seconds % MINUTE).padStart(2, "0")}`;
  const remaining = (seconds: number): string =>
    seconds < MINUTE
      ? t("workingLine.remaining", { seconds })
      : t("workingLine.remainingMinutes", { minutes: Math.ceil(seconds / MINUTE) });
  const sentence = detail ? `${title} · ${detail}` : title;

  return (
    <div
      className={`fl-working-line${placement === "inline" ? " is-inline" : " fl-glass-surface"}${failed ? " is-error" : ""}${working ? "" : " is-still"}`}
      data-testid={testId}
      data-state={failed ? "error" : tone}
    >
      {failed ? (
        <AlertCircle size={14} className="fl-working-line-icon" aria-hidden="true" />
      ) : tone === "notice" ? (
        <Info size={14} className="fl-working-line-icon is-info" aria-hidden="true" />
      ) : tone === "done" ? (
        <CheckCircle2 size={14} className="fl-working-line-icon is-done" aria-hidden="true" />
      ) : (
        <span className="fl-working-line-pulse" aria-hidden="true" />
      )}
      {/* Only what changes in meaning is announced: the step or the error, never the ticking counts. */}
      <span
        className="fl-working-line-text"
        title={sentence}
        dir="auto"
        role={failed ? "alert" : "status"}
        aria-live={failed ? "assertive" : "polite"}
      >
        <span className="fl-working-line-title">{title}</span>
        {detail && (
          <span className="fl-working-line-phase" data-testid={`${testId}-phase`}>
            {detail}
          </span>
        )}
      </span>
      {working && count && (count.total || count.done > 0) ? (
        <span className="fl-working-line-meta" data-testid={`${testId}-count`}>
          {count.total
            ? t("workingLine.count", { done: count.done, total: count.total })
            : t("workingLine.countOpen", { done: count.done })}
        </span>
      ) : null}
      {working && remainingSeconds > 0 ? (
        <span className="fl-working-line-meta">{remaining(remainingSeconds)}</span>
      ) : (
        working &&
        elapsedSeconds >= elapsedAfter && (
          <span className="fl-working-line-meta" data-testid={`${testId}-elapsed`} dir="ltr">
            {clock(elapsedSeconds)}
          </span>
        )
      )}
      {(actions || onRetry || onStop || onDismiss) && (
        <span className="fl-working-line-actions">
          {actions}
          {onRetry && (
            <button type="button" className="fl-working-line-btn" data-testid={`${testId}-retry`} onClick={onRetry}>
              <RotateCcw size={12} aria-hidden="true" />
              <span>{t("workingLine.retry")}</span>
            </button>
          )}
          {onStop && working && (
            <button type="button" className="fl-working-line-btn" onClick={onStop}>
              <Square size={10} aria-hidden="true" />
              <span>{t("workingLine.stop")}</span>
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              className="fl-working-line-btn is-icon"
              onClick={onDismiss}
              aria-label={t("workingLine.dismiss")}
              title={t("workingLine.dismiss")}
            >
              <X size={12} aria-hidden="true" />
            </button>
          )}
        </span>
      )}
      {working && (
        <span
          className="fl-working-line-track"
          role="progressbar"
          aria-label={sentence}
          aria-valuemin={fraction === null ? undefined : 0}
          aria-valuemax={fraction === null ? undefined : 100}
          aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
        >
          <span
            className={`fl-working-line-bar${fraction === null ? " is-indeterminate" : ""}`}
            style={fraction === null ? undefined : { transform: `scaleX(${fraction})` }}
          />
        </span>
      )}
    </div>
  );
}
