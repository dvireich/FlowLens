import { useEffect, useLayoutEffect, useState } from "react";
import { AlertCircle, RotateCcw, Square, X } from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { useT } from "../i18n";
import "./WorkingLine.css";

export interface WorkingLineCount {
  done: number;
  total: number;
}

export interface WorkingLineProps {
  /** What is being done, already translated ("Opening miq"). */
  title: string;
  /** The step it is on now, already translated ("Reading its files"). */
  phase?: string;
  /** How far the step is, shown as "120 of 574" with a filling bar. */
  count?: WorkingLineCount;
  /** When the work started (epoch ms); without it no elapsed time is shown. */
  startedAt?: number;
  /** How long the whole work is expected to take, from `startedAt`. */
  estimateMs?: number;
  /** One plain sentence saying what went wrong; it replaces the phase. */
  error?: string | null;
  onRetry?: () => void;
  onStop?: () => void;
  onDismiss?: () => void;
  testId?: string;
}

const TICK_MS = 1000;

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
  title,
  phase,
  count,
  startedAt,
  estimateMs,
  error,
  onRetry,
  onStop,
  onDismiss,
  testId = "working-line"
}: WorkingLineProps) {
  const t = useT();
  const { reserveWorkingLine } = useChromeSafeZone();
  useLayoutEffect(() => reserveWorkingLine(), [reserveWorkingLine]);

  const failed = Boolean(error);
  const now = useNow(startedAt !== undefined && !failed);
  const elapsedSeconds =
    startedAt !== undefined ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  const remainingSeconds =
    startedAt !== undefined && estimateMs !== undefined
      ? Math.ceil((startedAt + estimateMs - now) / 1000)
      : 0;
  const fraction =
    count && count.total > 0 ? Math.min(1, Math.max(0, count.done / count.total)) : null;
  const detail = failed ? error! : phase;
  const sentence = detail ? `${title} · ${detail}` : title;

  return (
    <div
      className={`fl-working-line fl-glass-surface${failed ? " is-error" : ""}`}
      data-testid={testId}
      data-state={failed ? "error" : "working"}
      role={failed ? "alert" : "status"}
      aria-live={failed ? "assertive" : "polite"}
    >
      {failed ? (
        <AlertCircle size={14} className="fl-working-line-icon" aria-hidden="true" />
      ) : (
        <span className="fl-working-line-pulse" aria-hidden="true" />
      )}
      <span className="fl-working-line-text" title={sentence} dir="auto">
        <span className="fl-working-line-title">{title}</span>
        {detail && <span className="fl-working-line-phase">{detail}</span>}
      </span>
      {!failed && count && count.total > 0 && (
        <span className="fl-working-line-meta" data-testid={`${testId}-count`}>
          {t("workingLine.count", { done: count.done, total: count.total })}
        </span>
      )}
      {!failed && remainingSeconds > 0 ? (
        <span className="fl-working-line-meta">
          {t("workingLine.remaining", { seconds: remainingSeconds })}
        </span>
      ) : (
        !failed &&
        elapsedSeconds > 0 && (
          <span className="fl-working-line-meta" data-testid={`${testId}-elapsed`}>
            {t("workingLine.elapsed", { seconds: elapsedSeconds })}
          </span>
        )
      )}
      {(onRetry || onStop || onDismiss) && (
        <span className="fl-working-line-actions">
          {onRetry && (
            <button type="button" className="fl-working-line-btn" onClick={onRetry}>
              <RotateCcw size={12} aria-hidden="true" />
              <span>{t("workingLine.retry")}</span>
            </button>
          )}
          {onStop && !failed && (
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
      {!failed && (
        <span className="fl-working-line-track" aria-hidden="true">
          <span
            className={`fl-working-line-bar${fraction === null ? " is-indeterminate" : ""}`}
            style={fraction === null ? undefined : { transform: `scaleX(${fraction})` }}
          />
        </span>
      )}
    </div>
  );
}
