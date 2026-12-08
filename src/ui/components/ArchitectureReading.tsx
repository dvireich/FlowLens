import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import type { ArchitectureRefinement } from "../types";
import { WorkingLine } from "./WorkingLine";
import "./ArchitectureReading.css";

const MIN_SKELETON_BOXES = 3;
const MAX_SKELETON_BOXES = 7;

/** Whether a deadline (epoch ms) has passed; one timer at the deadline, no ticking. */
function useOverdue(deadline: number | undefined): boolean {
  const [overdue, setOverdue] = useState(() => deadline !== undefined && Date.now() >= deadline);
  useEffect(() => {
    if (deadline === undefined) {
      setOverdue(false);
      return;
    }
    const wait = deadline - Date.now();
    setOverdue(wait <= 0);
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setOverdue(true), wait);
    return () => window.clearTimeout(timer);
  }, [deadline]);
  return overdue;
}

/**
 * What stands in for the map while the AI reads the code: faint boxes with no names or purposes
 * (a guess would read as a fact), one sentence saying the map appears when it is understood, and
 * a quiet way to look at a rough map meanwhile for whoever would rather not wait.
 */
export function ArchitectureSkeleton({
  count,
  repoName,
  onShowRough
}: {
  count: number;
  repoName: string;
  onShowRough: () => void;
}) {
  const { t } = useI18n();
  const boxes = Math.min(MAX_SKELETON_BOXES, Math.max(MIN_SKELETON_BOXES, count));
  return (
    <div className="fl-arch-skeleton" data-testid="arch-skeleton">
      <div className="fl-arch-skeleton-grid" aria-hidden="true">
        {Array.from({ length: boxes }, (_, i) => (
          <span key={i} className="fl-arch-skeleton-box" />
        ))}
      </div>
      <p className="fl-arch-skeleton-note">{t("architecture.reading.waitNote", { repo: repoName })}</p>
      <button type="button" className="fl-arch-skeleton-rough" data-testid="arch-show-rough" onClick={onShowRough}>
        {t("architecture.reading.showRough")}
      </button>
    </div>
  );
}

/**
 * The one line that says how far the map is from the AI's understanding: reading (the round it is
 * on, the time so far and about how long is left), updating an AI map after files changed, a rough
 * map shown meanwhile, or a rough map because no AI could read it (Try again when it failed).
 */
export function ArchitectureReadStatus({
  refinement,
  repoName,
  roughMeanwhile,
  onRetry,
  onDismiss
}: {
  refinement: ArchitectureRefinement;
  repoName: string;
  /** The user chose to look at the rough map while the AI reads. */
  roughMeanwhile: boolean;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  const overdue = useOverdue(
    refinement.state === "reading" && refinement.startedAt !== undefined && refinement.estimateMs !== undefined
      ? refinement.startedAt + refinement.estimateMs
      : undefined
  );
  if (refinement.state === "reading") {
    const phase = refinement.updating
      ? t("architecture.reading.updatingPhase")
      : roughMeanwhile
        ? t("architecture.reading.roughMeanwhile")
        : overdue
          ? t("architecture.reading.longer")
          : refinement.attempt && refinement.maxAttempts
            ? t("architecture.reading.revising", { attempt: refinement.attempt, max: refinement.maxAttempts })
            : t("architecture.reading.phase", { count: refinement.moduleCount ?? 0 });
    return (
      <WorkingLine
        testId="arch-read-status"
        title={
          refinement.updating
            ? t("architecture.reading.updatingTitle")
            : t("architecture.reading.title", { repo: repoName })
        }
        phase={phase}
        startedAt={refinement.startedAt}
        estimateMs={refinement.estimateMs}
      />
    );
  }
  return (
    <WorkingLine
      testId="arch-rough-notice"
      tone="notice"
      title={t("architecture.reading.roughTitle")}
      phase={
        refinement.state === "failed"
          ? t("architecture.reading.roughFailed", { repo: repoName })
          : t("architecture.reading.roughUnavailable")
      }
      onRetry={refinement.state === "failed" ? onRetry : undefined}
      onDismiss={onDismiss}
    />
  );
}
