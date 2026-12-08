import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpLeft,
  Bot,
  Check,
  ChevronRight,
  Code2,
  Combine,
  Copy,
  Crosshair,
  Link2,
  Maximize2,
  MessageSquare,
  Pencil,
  PencilLine,
  Plus,
  Settings,
  Spline,
  SplitSquareHorizontal,
  Trash2,
  X,
  type LucideIcon
} from "lucide-react";
import { useChromeSafeZone } from "../chromeSafeZone";
import { useI18n } from "../i18n";
import {
  FOLDABLE_MENU_GROUPS,
  placeContextMenu,
  type ContextMenuPlacement,
  type MapMenuIcon,
  type MapMenuItem,
  type MapMenuModel
} from "../mapContextMenu";
import "./MapContextMenu.css";

const MENU_WIDTH = 248;
/** Height of the fade at a scrolling edge (matches `.fl-map-menu-fade` in the CSS). */
const EDGE_FADE = 18;

const ICONS: Record<MapMenuIcon, LucideIcon> = {
  dive: ArrowDownRight,
  up: ArrowUpLeft,
  code: Code2,
  ask: MessageSquare,
  goto: Crosshair,
  overlay: Check,
  copy: Copy,
  link: Link2,
  fit: Maximize2,
  settings: Settings,
  add: Plus,
  split: SplitSquareHorizontal,
  merge: Combine,
  rename: PencilLine,
  move: ArrowRightLeft,
  remove: Trash2,
  call: Spline,
  edit: Pencil,
  discard: X,
  agent: Bot
};

/** Icons that point along the reading direction and mirror in right-to-left. */
const DIRECTIONAL_ICONS = new Set<MapMenuIcon>(["dive", "up", "move"]);

export interface MapContextMenuProps {
  model: MapMenuModel;
  /** Screen point the menu opens from (the pointer, or the focused card for the keyboard). */
  at: { x: number; y: number };
  onSelect: (item: MapMenuItem) => void;
  /** `restoreFocus` is true when the menu closed from the keyboard (Esc, Tab). */
  onClose: (restoreFocus: boolean) => void;
}

/**
 * A compact glass context menu for a place on the map. Fully keyboard driven (arrows, Home/End,
 * Enter/Space, Esc, Tab), placed inside the chrome's safe zone and mirrored in right-to-left.
 */
export function MapContextMenu({ model, at, onSelect, onClose }: MapContextMenuProps) {
  const { t, dir } = useI18n();
  const { insets, viewportWidth, viewportHeight } = useChromeSafeZone();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  /** Less-used groups folded to one row because the whole menu didn't fit (decided once). */
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const fitDecidedRef = useRef(false);
  const placedRef = useRef<ContextMenuPlacement | null>(null);
  /** A group just unfolded from the keyboard or a click: its first item takes focus. */
  const focusGroupRef = useRef<string | null>(null);

  const enabledItems = useCallback(
    () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>("[data-menu-item]:not([disabled])") ?? []
      ),
    []
  );

  /** Marks which edges have more to scroll to, for the fades (written to the element, no render). */
  const updateEdges = useCallback(() => {
    const menuEl = menuRef.current;
    const scroller = scrollRef.current;
    if (!menuEl || !scroller) return;
    const above = scroller.scrollTop > 1;
    const below = scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1;
    if ((menuEl.dataset.moreAbove === "true") !== above) menuEl.dataset.moreAbove = String(above);
    if ((menuEl.dataset.moreBelow === "true") !== below) menuEl.dataset.moreBelow = String(below);
  }, []);

  const focusItem = useCallback((item: HTMLButtonElement | undefined) => {
    if (!item) return;
    item.focus({ preventScroll: true });
    const scroller = scrollRef.current;
    if (scroller) revealInScroller(scroller, item);
  }, []);

  // Placed and focused in one pass, written straight to the element: opening the menu costs one
  // render, and the first action takes focus at once so arrows work.
  useLayoutEffect(() => {
    const el = menuRef.current;
    const scroller = scrollRef.current;
    if (!el || !scroller) return;
    const measure = (current?: ContextMenuPlacement) =>
      placeContextMenu({
        pointer: at,
        menu: { width: el.offsetWidth || MENU_WIDTH, height: scroller.scrollHeight },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        insets,
        dir,
        current
      });
    if (!fitDecidedRef.current) {
      fitDecidedRef.current = true;
      // Fit without a scroll where we can: fold the less-used groups before anything scrolls.
      const fold = model.groups.filter((g) => FOLDABLE_MENU_GROUPS.has(g.id)).map((g) => g.id);
      if (scroller.scrollHeight > measure().maxHeight && fold.length > 0 && fold.length < model.groups.length) {
        setFolded(new Set(fold));
        return;
      }
    }
    const placement = measure(placedRef.current ?? undefined);
    placedRef.current = placement;
    el.style.left = `${placement.left}px`;
    el.style.top = `${placement.top}px`;
    el.style.maxHeight = `${placement.maxHeight}px`;
    el.style.visibility = "visible";
    el.dataset.side = placement.side;
    updateEdges();
    const unfolded = focusGroupRef.current;
    focusGroupRef.current = null;
    if (unfolded) {
      focusItem(
        el.querySelector<HTMLButtonElement>(
          `[data-group="${CSS.escape(unfolded)}"] [data-menu-item]:not([disabled])`
        ) ?? undefined
      );
    } else if (!el.contains(document.activeElement)) {
      enabledItems()[0]?.focus({ preventScroll: true });
    }
  }, [at, insets, dir, model, folded, viewportWidth, viewportHeight, enabledItems, updateEdges, focusItem]);

  // Wheel and trackpad gestures over the menu scroll the menu and nothing else: the map under it
  // neither pans nor zooms, and a pinch doesn't zoom the page.
  useEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Esc closes the menu before anything else on the page reacts to it (the selection, a dive).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onCloseRef.current(true);
    };
    const isInside = (e: Event) => Boolean(menuRef.current?.contains(e.target as Node));
    const onPointerDown = (e: PointerEvent) => {
      if (isInside(e)) return;
      onCloseRef.current(false);
    };
    // A wheel or pinch that starts on the map moves the camera, so the menu closes with it; one
    // over the menu only scrolls the menu.
    const onWheel = (e: WheelEvent) => {
      if (isInside(e)) return;
      onCloseRef.current(false);
    };
    const onDismiss = () => onCloseRef.current(false);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("wheel", onWheel, { capture: true, passive: true });
    window.addEventListener("resize", onDismiss);
    window.addEventListener("blur", onDismiss);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("resize", onDismiss);
      window.removeEventListener("blur", onDismiss);
    };
  }, []);

  const unfold = (groupId: string) => {
    focusGroupRef.current = groupId;
    setFolded((prev) => {
      const next = new Set(prev);
      next.delete(groupId);
      return next;
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = enabledItems();
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (i: number) => focusItem(items[(i + items.length) % items.length]);
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        focusAt(current + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        focusAt(current < 0 ? items.length - 1 : current - 1);
        break;
      case "ArrowRight":
      case "ArrowLeft": {
        // Opens a folded group, like a submenu: toward the reading direction.
        const fold = items[current]?.dataset.unfold;
        if (fold && e.key === (dir === "rtl" ? "ArrowLeft" : "ArrowRight")) {
          e.preventDefault();
          unfold(fold);
        }
        break;
      }
      case "Home":
        e.preventDefault();
        focusAt(0);
        break;
      case "End":
        e.preventDefault();
        focusAt(items.length - 1);
        break;
      case "Tab":
        e.preventDefault();
        onClose(true);
        break;
      default:
        // Typing a letter jumps to the next item that starts with it.
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const letter = e.key.toLocaleLowerCase();
          const order = [...items.slice(current + 1), ...items.slice(0, current + 1)];
          const hit = order.find((el) =>
            (el.dataset.label ?? "").toLocaleLowerCase().startsWith(letter)
          );
          if (hit) {
            e.preventDefault();
            focusItem(hit);
          }
        }
    }
  };

  return (
    <div
      ref={menuRef}
      className="fl-map-menu fl-glass-surface"
      data-testid="map-context-menu"
      role="menu"
      aria-label={t("mapMenu.ariaLabel", { name: model.title })}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={{ width: `${MENU_WIDTH}px`, left: `${at.x}px`, top: `${at.y}px`, visibility: "hidden" }}
    >
      <div
        ref={scrollRef}
        className="fl-map-menu-scroll"
        data-testid="map-context-menu-scroll"
        onScroll={updateEdges}
      >
      <div className="fl-map-menu-head" aria-hidden="true">
        <span className="fl-map-menu-kind">{model.kindLabel}</span>
        <span className="fl-map-menu-title" dir="auto">
          {model.title}
        </span>
      </div>
      {model.groups.map((group) =>
        folded.has(group.id) ? (
          <div key={group.id} className="fl-map-menu-group" role="none" data-group={group.id} data-folded="true">
            <button
              type="button"
              className="fl-map-menu-item fl-map-menu-unfold"
              role="menuitem"
              aria-expanded={false}
              data-menu-item={`unfold:${group.id}`}
              data-unfold={group.id}
              data-label={group.label}
              tabIndex={-1}
              onClick={() => unfold(group.id)}
              onPointerMove={(e) => {
                if (document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true });
              }}
            >
              <span className="fl-map-menu-icon" aria-hidden="true">
                <ChevronRight size={14} className="fl-flip-rtl" />
              </span>
              <span className="fl-map-menu-label" dir="auto">
                {group.label}
              </span>
              <span className="fl-map-menu-badge">{group.items.length}</span>
            </button>
          </div>
        ) : (
        <div
          key={group.id}
          className="fl-map-menu-group"
          role="group"
          aria-label={group.label}
          data-group={group.id}
        >
          <div className="fl-map-menu-group-label" aria-hidden="true">
            {group.label}
          </div>
          {group.items.map((item) => {
            const Icon = ICONS[item.icon];
            const isCheck = item.checked !== undefined;
            return (
              <button
                key={item.id}
                type="button"
                className={[
                  "fl-map-menu-item",
                  isCheck ? "is-check" : "",
                  item.checked ? "is-checked" : "",
                  item.tint ? `is-${item.tint}` : ""
                ]
                  .filter(Boolean)
                  .join(" ")}
                role={isCheck ? "menuitemcheckbox" : "menuitem"}
                aria-checked={isCheck ? item.checked : undefined}
                data-menu-item={item.id}
                data-label={item.label}
                disabled={item.disabled}
                tabIndex={-1}
                onClick={() => onSelect(item)}
                onPointerMove={(e) => {
                  if (!item.disabled && document.activeElement !== e.currentTarget) {
                    e.currentTarget.focus({ preventScroll: true });
                  }
                }}
              >
                <span className="fl-map-menu-icon" aria-hidden="true">
                  {isCheck ? (
                    <span className={`fl-map-menu-check${item.checked ? " is-on" : ""}`}>
                      {item.checked && <Check size={11} strokeWidth={3} />}
                    </span>
                  ) : (
                    <Icon size={14} className={DIRECTIONAL_ICONS.has(item.icon) ? "fl-flip-rtl" : undefined} />
                  )}
                </span>
                <span className="fl-map-menu-label" dir="auto">
                  {item.label}
                </span>
                {item.badge && <span className="fl-map-menu-badge">{item.badge}</span>}
              </button>
            );
          })}
        </div>
        )
      )}
      </div>
      <div className="fl-map-menu-fade is-top" aria-hidden="true" />
      <div className="fl-map-menu-fade is-bottom" aria-hidden="true" />
    </div>
  );
}

/**
 * Scrolls the menu just enough that an item sits clear of the edge fades. The first item of a
 * group brings its label along, and the first group the menu's title, so Home shows the top.
 */
function revealInScroller(scroller: HTMLElement, item: HTMLElement): void {
  const box = scroller.getBoundingClientRect();
  const r = item.getBoundingClientRect();
  const group = item.closest<HTMLElement>(".fl-map-menu-group");
  const leadsGroup = group?.querySelector("[data-menu-item]") === item;
  if (leadsGroup && group === scroller.querySelector(".fl-map-menu-group")) {
    scroller.scrollTop = 0;
    return;
  }
  const items = scroller.querySelectorAll("[data-menu-item]");
  if (items[items.length - 1] === item) {
    scroller.scrollTop = scroller.scrollHeight;
    return;
  }
  const top = leadsGroup && group ? group.getBoundingClientRect().top : r.top;
  if (top < box.top + EDGE_FADE) scroller.scrollTop -= box.top + EDGE_FADE - top;
  else if (r.bottom > box.bottom - EDGE_FADE) scroller.scrollTop += r.bottom - (box.bottom - EDGE_FADE);
}
