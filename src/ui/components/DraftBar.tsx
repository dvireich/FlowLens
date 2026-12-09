import { useLayoutEffect } from "react";
import { Loader2, RefreshCw, Rocket, Undo2, X } from "lucide-react";
import { DRAFT_BAR_HEIGHT, useChromeSafeZone } from "../chromeSafeZone";
import { useT } from "../i18n";
import type { DesignDraft } from "../types";
import { DraftAlsoAffects, type DraftAlsoAffectsProps } from "./DraftAlsoAffects";
import "./DesignDraft.css";

export type DraftView = "draft" | "now";

export interface DraftBarProps {
  draft: DesignDraft;
  /** A request is being drawn (a first draft or a revision). */
  drafting: boolean;
  building: boolean;
  /** A change to the draft is on its way to MoleCode: Build waits for its answer. */
  saving?: boolean;
  view: DraftView;
  onViewChange: (view: DraftView) => void;
  onBuild: () => void;
  onDiscard: () => void;
  /** Steps back to the draft before the last change; shown while there is one to go back to. */
  onUndo: () => void;
  /** Draws a draft the map no longer fits again from what the user asked for. */
  onRedraw: () => void;
  /** The repository has nowhere to open a pull request: Build saves the change on a new branch. */
  branchOnly?: boolean;
  /** A call is being drawn by hand from this card: the line says how to finish it instead. */
  connectingFrom?: string | null;
  /** Parts elsewhere on the map the change also needs, to review and include. */
  also?: Omit<DraftAlsoAffectsProps, "disabled">;
  /** Set when the draft is drawn on another level than the one on screen. */
  elsewhere?: { name: string; onShow: () => void };
}

/**
 * The draft's one line, right above the composer it was asked from: what MoleCode understood,
 * Now | Draft to compare, and the one button that builds it. It reserves its band in the safe
 * zone, so the map never fits a card under it.
 */
export function DraftBar({ draft, drafting, building, saving = false, view, onViewChange, onBuild, onDiscard, onUndo, onRedraw, branchOnly, elsewhere, connectingFrom, also }: DraftBarProps) {
  const t = useT();
  const { setDraftBarOpen } = useChromeSafeZone();
  useLayoutEffect(() => {
    setDraftBarOpen(true);
    return () => setDraftBarOpen(false);
  }, [setDraftBarOpen]);

  const stale = Boolean(draft.stale);
  // Every change dropped: the draft stays, so Undo can bring the last one back, but there is nothing to build.
  const empty = draft.edits.length === 0;
  const understood = stale
    ? t("design.bar.stale")
    : empty
      ? t("design.bar.empty")
    : draft.source === "words" && draft.intents.length > 0
      ? t("design.bar.inYourWords")
      : draft.understood;
  const busy = drafting || building;
  return (
    <div
      className="fl-draft-bar fl-glass-surface"
      data-testid="draft-bar"
      role="region"
      aria-label={t("design.bar.label")}
      style={{ height: DRAFT_BAR_HEIGHT }}
    >
      <span className="fl-draft-bar-dot" aria-hidden="true" />
      <p
        className="fl-draft-bar-understood"
        data-testid="draft-understood"
        data-truncate="tooltip"
        title={connectingFrom ? t("design.tweaks.connecting", { name: connectingFrom }) : drafting ? t("design.bar.revising") : stale || empty ? understood : `${t("design.bar.understood")} ${understood}`}
      >
        {connectingFrom ? (
          <span className="fl-draft-bar-hint" data-testid="draft-connecting" dir="auto">
            {t("design.tweaks.connecting", { name: connectingFrom })}
          </span>
        ) : drafting ? (
          <span className="fl-draft-bar-busy">
            <Loader2 size={12} className="fl-spin" aria-hidden="true" />
            {t("design.bar.revising")}
          </span>
        ) : (
          <>
            {!stale && !empty && <b>{t("design.bar.understood")}</b>}{" "}
            <span dir="auto">{understood}</span>
          </>
        )}
      </p>
      {!stale && !empty && (
        <span className="fl-draft-bar-count" title={t("design.bar.reviewCue")}>
          {t("design.bar.changes", { count: draft.edits.length })}
        </span>
      )}
      {also && !stale && <DraftAlsoAffects {...also} disabled={drafting || building || view !== "draft"} />}
      {elsewhere && !stale && (
        <button type="button" className="fl-draft-bar-link" data-testid="draft-show" onClick={elsewhere.onShow}>
          <span dir="auto">{t("design.bar.showOn", { name: elsewhere.name })}</span>
        </button>
      )}
      {stale ? (
        draft.intents.length > 0 && (
          <button
            type="button"
            className="fl-btn fl-btn-primary fl-btn-sm fl-draft-bar-build"
            data-testid="draft-redraw"
            disabled={busy}
            onClick={onRedraw}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>{t("design.bar.redraw")}</span>
          </button>
        )
      ) : (
        <>
          <div className="fl-draft-bar-toggle" role="group" aria-label={t("design.bar.compare")} title={t("design.bar.compareHint")}>
            {(["now", "draft"] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={view === v ? "is-active" : ""}
                aria-pressed={view === v}
                data-testid={`draft-view-${v}`}
                onClick={() => onViewChange(v)}
              >
                {t(`design.bar.${v}`)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="fl-btn fl-btn-primary fl-btn-sm fl-draft-bar-build"
            data-testid="draft-build"
            disabled={busy || empty || saving}
            aria-busy={saving || undefined}
            title={empty ? t("design.bar.nothingToBuild") : saving ? t("design.bar.stillSaving") : branchOnly ? t("design.bar.buildBranchHint") : t("design.bar.buildHint")}
            onClick={onBuild}
          >
            {building ? <Loader2 size={12} className="fl-spin" aria-hidden="true" /> : <Rocket size={12} aria-hidden="true" />}
            <span>{building ? t("design.bar.building") : branchOnly ? t("design.bar.buildBranch") : t("design.bar.build")}</span>
          </button>
        </>
      )}
      {(draft.undoable ?? 0) > 0 && (
        <button
          type="button"
          className="fl-icon-ghost-btn fl-draft-bar-undo"
          data-testid="draft-undo"
          // Like Ctrl+Z: it changes the draft, so not while comparing with Now.
          disabled={busy || view !== "draft"}
          aria-label={t("design.bar.undo")}
          title={t("design.bar.undoHint")}
          onClick={onUndo}
        >
          <Undo2 size={14} className="fl-flip-rtl" />
        </button>
      )}
      <button
        type="button"
        className="fl-icon-ghost-btn fl-draft-bar-discard"
        data-testid="draft-discard"
        disabled={busy}
        aria-label={t("design.bar.discard")}
        title={t("design.bar.discard")}
        onClick={onDiscard}
      >
        <X size={14} />
      </button>
    </div>
  );
}
