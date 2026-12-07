import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Loader2,
  Terminal,
  X
} from "lucide-react";
import { useT } from "../i18n";
import type { AgentRunState } from "../types";

interface AgentRunBannerProps {
  run: AgentRunState;
  currentTargetUrl?: string;
  onInspectCreatedPr: (prUrl: string, prNumber?: number) => void;
  onDismiss: () => void;
}

export function AgentRunBanner({
  run,
  currentTargetUrl,
  onInspectCreatedPr,
  onDismiss
}: AgentRunBannerProps) {
  const t = useT();
  const [logsOpen, setLogsOpen] = useState(false);

  const isRunning = run.status === "running";
  const isSucceeded = run.status === "succeeded";
  const isFailed = run.status === "failed";

  const isViewingCreatedPr = Boolean(
    run.prUrl &&
    currentTargetUrl &&
    currentTargetUrl.toLowerCase() === run.prUrl.toLowerCase()
  );

  return (
    <div className={`fl-agent-banner status-${run.status}`} role="status">
      <div className="fl-agent-banner-main">
        <div className="fl-agent-status-left">
          {isRunning && <Loader2 size={16} className="fl-spin is-violet-icon" />}
          {isSucceeded && <CheckCircle2 size={16} className="is-emerald-icon" />}
          {isFailed && <AlertCircle size={16} className="is-rose-icon" />}

          <div className="fl-agent-text-group">
            <span className="fl-agent-title">
              {isRunning
                ? t("banners.agentRun.titleRunning")
                : isSucceeded
                  ? run.prUrl
                    ? run.prNumber
                      ? t("banners.agentRun.titlePrReadyNumbered", {
                          number: String(run.prNumber)
                        })
                      : t("banners.agentRun.titlePrReady")
                    : t("banners.agentRun.titleApplied")
                  : t("banners.agentRun.titleStopped")}
            </span>
            <span className="fl-agent-step" dir="auto">
              {run.error ? run.error : run.step}
            </span>
          </div>

          {run.branchName && (
            <span className="fl-agent-branch-chip">
              <GitBranch size={11} />
              <code dir="ltr">{run.branchName}</code>
            </span>
          )}
        </div>

        <div className="fl-agent-actions-right">
          {isSucceeded && run.prUrl && (
            <div className="fl-pr-success-cluster">
              {isViewingCreatedPr ? (
                <span className="fl-viewing-pr-pill">
                  {t("banners.agentRun.viewingPrDiff")}
                </span>
              ) : (
                <button
                  type="button"
                  className="fl-btn fl-btn-secondary fl-btn-sm"
                  onClick={() => onInspectCreatedPr(run.prUrl!, run.prNumber)}
                >
                  <GitPullRequest size={12} />
                  <span>{t("banners.agentRun.viewPrDiff")}</span>
                </button>
              )}

              <a
                href={run.prUrl}
                target="_blank"
                rel="noreferrer"
                className="fl-pr-opened-link"
              >
                <GitPullRequest size={13} />
                <span>
                  {run.prNumber
                    ? t("banners.agentRun.prOpenedNumbered", {
                        number: String(run.prNumber)
                      })
                    : t("banners.agentRun.prOpened")}
                </span>
                <ExternalLink size={12} />
              </a>
            </div>
          )}

          {run.logs.length > 0 && (
            <button
              type="button"
              className="fl-btn fl-btn-ghost fl-btn-sm"
              onClick={() => setLogsOpen((v) => !v)}
            >
              <Terminal size={12} />
              <span>{t("banners.agentRun.logs", { count: run.logs.length })}</span>
              {logsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          )}

          {!isRunning && (
            <button
              type="button"
              className="fl-icon-ghost-btn"
              onClick={onDismiss}
              aria-label={t("banners.agentRun.dismissAria")}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {logsOpen && run.logs.length > 0 && (
        <div className="fl-agent-logs" dir="ltr">
          {run.logs.map((line, idx) => (
            <div key={idx} className="fl-agent-log-line">
              <span className="fl-log-idx">{String(idx + 1).padStart(2, "0")}</span>
              <code>{line}</code>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
