import { useState } from "react";
import { ExternalLink, GitPullRequest } from "lucide-react";
import { useT } from "../i18n";
import type { AgentRunState } from "../types";
import { WorkingLine } from "./WorkingLine";

interface AgentRunBannerProps {
  run: AgentRunState;
  currentTargetUrl?: string;
  /** The branch the map shows, when it shows one. */
  currentBranch?: string;
  onInspectCreatedPr: (prUrl: string, prNumber?: number) => void;
  /** Opens the branch a build saved its change on (when it opened no pull request). */
  onShowBranch: (branch: string) => void;
  onRetry?: () => void;
  onDismiss: () => void;
}

/**
 * A build in the one working line under the top bar: where it is in plain words, then the pull
 * request (or one plain sentence on why it stopped, with a retry). The agent's own log stays behind
 * Details, closed until asked for.
 */
export function AgentRunBanner({
  run,
  currentTargetUrl,
  currentBranch,
  onInspectCreatedPr,
  onShowBranch,
  onRetry,
  onDismiss
}: AgentRunBannerProps) {
  const t = useT();
  const [detailsOpen, setDetailsOpen] = useState(false);

  const isRunning = run.status === "running";
  const isSucceeded = run.status === "succeeded";
  const isFailed = run.status === "failed";
  const phase = run.phase === "done" || run.phase === "failed" || !run.phase ? "preparing" : run.phase;
  const isViewingCreatedPr = Boolean(
    run.prUrl && currentTargetUrl && currentTargetUrl.toLowerCase() === run.prUrl.toLowerCase()
  );
  const isViewingBranch = Boolean(!run.prUrl && run.branchName && currentBranch === run.branchName);

  const title = isRunning
    ? t("banners.agentRun.building")
    : isFailed
      ? t("banners.agentRun.stopped")
      : run.prUrl
        ? run.prNumber
          ? t("banners.agentRun.prReadyNumbered", { number: String(run.prNumber) })
          : t("banners.agentRun.prReady")
        : run.mode === "local"
          ? t("banners.agentRun.appliedLocally")
          : t("banners.agentRun.savedOnBranch");

  const line = isRunning
    ? t(`banners.agentRun.phases.${phase}`)
    : isSucceeded
      ? run.intoDefault
        ? t("banners.agentRun.intoDefault", { branch: run.intoDefault })
        : isViewingCreatedPr || isViewingBranch
          ? t("banners.agentRun.showingChanges")
          : undefined
      : undefined;
  const failure = isFailed
    ? run.failure === "draft" && run.error
      ? run.error
      : t(`banners.agentRun.failures.${run.failure ?? "unknown"}`, { parts: run.keptOutTouched?.join(t("design.popover.listSeparator")) ?? "", count: run.keptOutTouched?.length ?? 1 })
    : null;
  const details = [...run.logs, ...(run.error && !run.logs.includes(run.error) ? [run.error] : [])];
  const startedAt = Date.parse(run.startedAt);

  return (
    <>
      <WorkingLine
        testId="run-strip"
        tone={isSucceeded ? "done" : "working"}
        title={title}
        phase={line}
        error={failure}
        startedAt={isRunning && Number.isFinite(startedAt) ? startedAt : undefined}
        onRetry={isFailed ? onRetry : undefined}
        onDismiss={isRunning ? undefined : onDismiss}
        actions={
          <>
            {isSucceeded && run.prUrl && !isViewingCreatedPr && (
              <button type="button" className="fl-working-line-btn" onClick={() => onInspectCreatedPr(run.prUrl!, run.prNumber)}>
                <GitPullRequest size={12} aria-hidden="true" />
                <span>{t("banners.agentRun.showChanges")}</span>
              </button>
            )}
            {(isSucceeded || run.failure === "prNotOpened") && !run.prUrl && run.branchName && !isViewingBranch && (
              <button
                type="button"
                className="fl-working-line-btn"
                data-testid="run-strip-show-branch"
                onClick={() => onShowBranch(run.branchName!)}
              >
                <GitPullRequest size={12} aria-hidden="true" />
                <span>{t("banners.agentRun.showChanges")}</span>
              </button>
            )}
            {isSucceeded && run.prUrl && (
              <a href={run.prUrl} target="_blank" rel="noreferrer" className="fl-working-line-btn" data-testid="run-strip-open-pr">
                <span>{t("banners.agentRun.openPr")}</span>
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
            {details.length > 0 && (
              <button
                type="button"
                className="fl-run-strip-details-link"
                aria-expanded={detailsOpen}
                data-testid="run-strip-details"
                onClick={() => setDetailsOpen((open) => !open)}
              >
                {detailsOpen ? t("banners.agentRun.hideDetails") : t("banners.agentRun.details")}
              </button>
            )}
          </>
        }
      />
      {detailsOpen && (
        <div className="fl-run-details fl-glass-surface" dir="ltr" data-testid="run-strip-log">
          {details.map((entry, idx) => (
            <code key={idx}>{entry}</code>
          ))}
        </div>
      )}
    </>
  );
}