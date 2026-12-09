import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, PenLine, Trash2, X } from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { useI18n } from "../i18n";
import type { DesignDraftEdit } from "../types";
import "./DesignDraft.css";

const POPOVER_WIDTH = 300;
const GAP = 8;

export interface DraftEditPopoverProps {
  edit: DesignDraftEdit;
  /** Each resulting layer of a split or merge, with what goes into it. */
  details?: Array<{ name: string; members: string[] }>;
  /** The mark it was opened from; it sits beside it and focus returns to it. */
  anchor: HTMLElement;
  onKeep: () => void;
  onDrop: () => void;
  /** Gives the layer this edit names (a new one, a renamed one, a merge) another name. */
  onRename?: (name: string) => void;
  onClose: () => void;
}

/**
 * Why one draft mark is there, and Keep or Drop. It opens beside the mark inside the safe zone,
 * closes on Escape, a click elsewhere or when the camera moves, and hands focus back to the mark.
 */
export function DraftEditPopover({ edit, details = [], anchor, onKeep, onDrop, onRename, onClose }: DraftEditPopoverProps) {
  const namedAs = "name" in edit.delta && typeof edit.delta.name === "string" ? edit.delta.name : "";
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(namedAs);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const renameRef = useRef<HTMLButtonElement | null>(null);
  const wasRenamingRef = useRef(false);
  // Into the field when renaming starts; back to Rename when it ends without a new name.
  useEffect(() => {
    if (renaming) nameRef.current?.select();
    else if (wasRenamingRef.current) renameRef.current?.focus({ preventScroll: true });
    wasRenamingRef.current = renaming;
  }, [renaming]);
  const stopRenaming = () => {
    setName(namedAs);
    setRenaming(false);
  };
  const { t, dir } = useI18n();
  const { insets, viewportWidth, viewportHeight } = useChromeSafeZone();
  const ref = useRef<HTMLDivElement | null>(null);
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = anchor.getBoundingClientRect();
    const minX = insets.left + GAP;
    const maxX = viewportWidth - insets.right - GAP;
    const minY = insets.top + GAP;
    const maxY = viewportHeight - insets.bottom - GAP;
    const width = Math.min(POPOVER_WIDTH, maxX - minX);
    // Its height depends on its width (the reason wraps), so the width is set before measuring.
    el.style.width = `${width}px`;
    const height = el.offsetHeight;
    const start = dir === "rtl" ? a.right - width : a.left;
    const left = Math.max(minX, Math.min(start, maxX - width));
    const below = a.bottom + GAP;
    const top = below + height <= maxY ? below : Math.max(minY, a.top - GAP - height);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(Math.min(top, maxY - height))}px`;
    el.style.visibility = "visible";
    // Renaming adds a row: measured again, so it never grows past the safe zone.
  }, [anchor, edit, insets, viewportWidth, viewportHeight, dir, renaming]);

  useEffect(() => {
    keepRef.current?.focus({ preventScroll: true });
    const close = (restoreFocus: boolean) => {
      closeRef.current();
      if (restoreFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
    };
    const onKey = (e: KeyboardEvent) => {
      // Esc while renaming only leaves renaming (the form handles it).
      if (e.key === "Escape" && (e.target as HTMLElement | null)?.closest?.(".fl-draft-popover-rename")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (ref.current?.contains(target) || anchor.contains(target))) return;
      close(false);
    };
    // The camera moving (wheel, pinch, drag) takes the mark away from the popover: close it.
    const onWheel = (e: WheelEvent) => {
      if (!ref.current?.contains(e.target as Node)) close(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("wheel", onWheel, { capture: true, passive: true });
    const onResize = () => close(false);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("resize", onResize);
    };
  }, [anchor]);

  return (
    <div
      ref={ref}
      className="fl-draft-popover fl-glass-surface"
      data-testid="draft-popover"
      data-edit-id={edit.id}
      role="dialog"
      aria-label={edit.summary}
      style={{ visibility: "hidden" }}
      onKeyDown={(e) => {
        // Delete inside the name field deletes letters, not the change.
        if (e.key === "Delete" && !(e.target as HTMLElement).closest("input")) {
          e.preventDefault();
          onDrop();
        }
      }}
    >
      <div className="fl-draft-popover-head">
        <span className="fl-draft-bar-dot" aria-hidden="true" />
        <h3 dir="auto">{edit.summary}</h3>
        <button type="button" className="fl-icon-ghost-btn" aria-label={t("design.popover.close")} onClick={onClose}>
          <X size={13} />
        </button>
      </div>
      <p className="fl-draft-popover-why" dir="auto" data-testid="draft-popover-reason">
        {edit.reason ? (
          <>
            <b>{t("design.popover.why")}</b> {edit.reason}
          </>
        ) : edit.byUser ? (
          t("design.popover.byUser")
        ) : (
          t("design.popover.noReason")
        )}
      </p>
      {edit.delta.op === "change-behaviour" && edit.delta.what.length > 0 && (
        // The whole change as the agent gets it: the summary above may be shortened.
        <p className="fl-draft-popover-words" dir="auto" data-testid="draft-popover-words">
          {edit.delta.what}
        </p>
      )}
      {details.length > 0 && (
        <ul className="fl-draft-popover-parts" data-testid="draft-popover-parts">
          {details.map((part) => (
            <li key={part.name}>
              <b>{part.name}</b>
              {t("design.popover.takes")}
              {part.members.join(t("design.popover.listSeparator"))}
            </li>
          ))}
        </ul>
      )}
      {renaming && onRename && (
        <form
          className="fl-draft-popover-rename"
          onSubmit={(e) => {
            e.preventDefault();
            const next = name.trim();
            if (next && next !== namedAs) onRename(next);
            else stopRenaming();
          }}
          onKeyDown={(e) => {
            // Esc (from the field or Save) leaves the name as it was, and the popover open.
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              stopRenaming();
            }
          }}
        >
          <input
            ref={nameRef}
            dir="auto"
            data-testid="draft-rename-input"
            aria-label={t("design.popover.renameLabel")}
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="fl-btn fl-btn-primary fl-btn-sm" data-testid="draft-rename-save">
            {t("design.popover.renameSave")}
          </button>
        </form>
      )}
      <div className="fl-draft-popover-actions">
        <button
          ref={keepRef}
          type="button"
          className="fl-btn fl-btn-secondary fl-btn-sm fl-draft-popover-keep"
          data-testid="draft-keep"
          aria-pressed={Boolean(edit.kept)}
          onClick={onKeep}
        >
          <Check size={12} aria-hidden="true" />
          <span>{edit.kept ? t("design.popover.kept") : t("design.popover.keep")}</span>
        </button>
        <button
          type="button"
          className="fl-btn fl-btn-secondary fl-btn-sm fl-draft-popover-drop"
          data-testid="draft-drop"
          title={t("design.popover.dropHint")}
          onClick={onDrop}
        >
          <Trash2 size={12} aria-hidden="true" />
          <span>{t("design.popover.drop")}</span>
        </button>
        {onRename && namedAs && !renaming && (
          <button
            ref={renameRef}
            type="button"
            className="fl-btn fl-btn-secondary fl-btn-sm"
            data-testid="draft-rename"
            onClick={() => setRenaming(true)}
          >
            <PenLine size={12} aria-hidden="true" />
            <span>{t("design.popover.rename")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
