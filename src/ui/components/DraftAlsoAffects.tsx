import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, X } from "lucide-react";
import { Trans, useI18n } from "../i18n";
import { useChromeSafeZone } from "../chromeSafeZone";
import { openEscapeSurface } from "../escapeOrder";
import "./DesignDraft.css";

const POPOVER_WIDTH = 340;
const GAP = 8;

/** One part elsewhere on the map the draft says the change also needs. */
export interface AlsoAffectedPart {
  layerId: string;
  name: string;
  /** The layers it sits in ("Engine › Drafts"), empty at the top: tells parts of one name apart. */
  path: string;
  why: string;
  included: boolean;
  /** Named by an earlier revision of the draft, not the latest: the build still leaves it alone. */
  earlier?: boolean;
  /** No longer on the map (its files are gone or regrouped): still kept out, by its name then, and nowhere to show. */
  missing?: boolean;
}

export interface DraftAlsoAffectsProps {
  parts: AlsoAffectedPart[];
  /** Whether the build may change the part's code. Settles once the draft has the answer (or refused it). */
  onInclude: (layerId: string, include: boolean) => Promise<void>;
  /** Takes the map to the part, where it sits. */
  onShow: (layerId: string) => void;
  disabled?: boolean;
}

/**
 * "Also affects …" on the draft bar: the parts elsewhere on the map the change would also need code
 * in. The draft is drawn on one level only; these are said, never drawn, and the build reaches into
 * one only once the user includes it, from Review.
 */
export function DraftAlsoAffects({ parts, onInclude, onShow, disabled = false }: DraftAlsoAffectsProps) {
  const { t, dir } = useI18n();
  // The bar moves when the answer panel opens or the window changes: Review moves with it.
  const { viewportWidth, viewportHeight, insets } = useChromeSafeZone();
  const [open, setOpen] = useState(false);
  // The box answers the click at once; once the draft has the answer, it shows the draft again (so a
  // refused change goes back by itself).
  const [asked, setAsked] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const include = (layerId: string, want: boolean) => {
    if (asked.has(layerId)) return;
    setAsked((prev) => new Map(prev).set(layerId, want));
    void onInclude(layerId, want).finally(() =>
      setAsked((prev) => {
        const next = new Map(prev);
        next.delete(layerId);
        return next;
      })
    );
  };
  const chipRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const firstRef = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    const pop = popRef.current;
    const chip = chipRef.current;
    if (!open || !pop || !chip) return;
    const a = chip.getBoundingClientRect();
    const width = Math.min(POPOVER_WIDTH, window.innerWidth - GAP * 2);
    pop.style.width = `${width}px`;
    // Never taller than the room above the bar: the list scrolls instead.
    const room = (chip.closest("[data-testid='draft-bar']")?.getBoundingClientRect().top ?? a.top) - GAP * 2;
    pop.style.maxHeight = `${Math.max(160, Math.round(room))}px`;
    const start = dir === "rtl" ? a.right - width : a.left;
    pop.style.left = `${Math.round(Math.max(GAP, Math.min(start, window.innerWidth - GAP - width)))}px`;
    // Above the whole bar it opens from (never over it), inside the window.
    const bar = chip.closest("[data-testid='draft-bar']")?.getBoundingClientRect() ?? a;
    pop.style.top = `${Math.round(Math.max(GAP, bar.top - GAP - pop.offsetHeight))}px`;
    pop.style.visibility = "visible";
  }, [open, parts, dir, viewportWidth, viewportHeight, insets]);

  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus({ preventScroll: true });
    const surface = openEscapeSurface();
    const close = (refocus: boolean) => {
      setOpen(false);
      if (refocus) chipRef.current?.focus({ preventScroll: true });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !surface.isTop()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close(true);
    };
    const onPress = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (popRef.current?.contains(target) || chipRef.current?.contains(target))) return;
      close(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    return () => {
      surface.close();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
    };
  }, [open]);

  if (parts.length === 0) return null;
  const label = parts.length === 1 ? t("design.also.chipOne", { name: parts[0]!.name }) : t("design.also.chipMany", { count: parts.length });
  return (
    <>
      <button
        ref={chipRef}
        type="button"
        className="fl-draft-bar-also"
        data-testid="draft-also"
        title={t("design.also.chipHint")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="fl-draft-also-dot" aria-hidden="true" />
        {parts.length === 1 ? (
          // Only the name is cut, at its own end, so a mixed-direction name never reads as a fragment.
          <span className="fl-draft-also-label">
            <Trans
              k="design.also.chipOne"
              values={{
                name: (
                  <span data-truncate="tooltip" title={parts[0]!.name}>
                    {parts[0]!.name}
                  </span>
                )
              }}
            />
          </span>
        ) : (
          // Short already; at the narrowest bar it is cut at its end and said in full on hover.
          <span className="fl-draft-also-label" data-truncate="tooltip" title={label}>
            {label}
          </span>
        )}
      </button>
      {open &&
        // On the page itself: the bar sits in a transformed dock, which would move a fixed box with it.
        createPortal(
        <div
          ref={popRef}
          className="fl-draft-popover fl-draft-also-popover fl-glass-surface"
          data-testid="draft-also-popover"
          role="dialog"
          aria-label={t("design.also.title")}
          style={{ visibility: "hidden" }}
        >
          <div className="fl-draft-popover-head">
            <span className="fl-draft-bar-dot" aria-hidden="true" />
            <h3>{t("design.also.title")}</h3>
            <button
              type="button"
              className="fl-icon-ghost-btn"
              aria-label={t("design.also.close")}
              onClick={() => {
                setOpen(false);
                chipRef.current?.focus({ preventScroll: true });
              }}
            >
              <X size={13} />
            </button>
          </div>
          <p className="fl-draft-popover-why">{t("design.also.intro")}</p>
          <ul className="fl-draft-also-list">
            {parts.map((part, i) => (
              <li key={part.layerId} data-testid="draft-also-part" data-layer-id={part.layerId}>
                <div className="fl-draft-also-name">
                  <b dir="auto">{part.name}</b>
                  <button
                    ref={i === 0 ? firstRef : undefined}
                    type="button"
                    className="fl-btn fl-btn-secondary fl-btn-sm"
                    data-testid="draft-also-show"
                    disabled={part.missing}
                    title={part.missing ? t("design.also.missing") : t("design.also.showHint", { name: part.name })}
                    onClick={() => {
                      setOpen(false);
                      onShow(part.layerId);
                    }}
                  >
                    <ArrowUpRight size={12} className="fl-flip-rtl" aria-hidden="true" />
                    <span>{t("design.also.show")}</span>
                  </button>
                </div>
                {part.path && (
                  <span className="fl-draft-also-where" dir="auto">
                    {t("design.also.where", { path: part.path })}
                  </span>
                )}
                {part.earlier && (
                  <p className="fl-draft-also-earlier" data-testid="draft-also-earlier">
                    {t("design.also.earlier")}
                  </p>
                )}
                {part.why && (
                  <p className="fl-draft-also-why" dir="auto">
                    {part.why}
                  </p>
                )}
                <label className="fl-draft-also-include">
                  <input
                    type="checkbox"
                    data-testid="draft-also-include"
                    checked={asked.get(part.layerId) ?? part.included}
                    aria-busy={asked.has(part.layerId) || undefined}
                    disabled={disabled}
                    onChange={(e) => include(part.layerId, e.target.checked)}
                  />
                  <span>{t("design.also.include")}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>,
          document.body
        )}
    </>
  );
}
