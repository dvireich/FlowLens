import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import {
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpLeft,
  Bot,
  Check,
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
  placeContextMenu,
  type ContextMenuPlacement,
  type MapMenuIcon,
  type MapMenuItem,
  type MapMenuModel
} from "../mapContextMenu";
import "./MapContextMenu.css";

const MENU_WIDTH = 248;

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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const enabledItems = useCallback(
    () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>("[data-menu-item]:not([disabled])") ?? []
      ),
    []
  );

  // Placed and focused in one pass, written straight to the element: opening the menu costs one
  // render, and the first action takes focus at once so arrows work.
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const placement: ContextMenuPlacement = placeContextMenu({
      pointer: at,
      menu: { width: el.offsetWidth || MENU_WIDTH, height: el.scrollHeight },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      insets,
      dir
    });
    el.style.left = `${placement.left}px`;
    el.style.top = `${placement.top}px`;
    el.style.maxHeight = `${placement.maxHeight}px`;
    el.style.visibility = "visible";
    el.dataset.side = placement.side;
    if (!el.contains(document.activeElement)) enabledItems()[0]?.focus({ preventScroll: true });
  }, [at, insets, dir, model, viewportWidth, viewportHeight, enabledItems]);

  // Esc closes the menu before anything else on the page reacts to it (the selection, a dive).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onCloseRef.current(true);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      onCloseRef.current(false);
    };
    const onDismiss = () => onCloseRef.current(false);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("wheel", onDismiss, { capture: true, passive: true });
    window.addEventListener("resize", onDismiss);
    window.addEventListener("blur", onDismiss);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("wheel", onDismiss, { capture: true });
      window.removeEventListener("resize", onDismiss);
      window.removeEventListener("blur", onDismiss);
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = enabledItems();
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (i: number) => items[(i + items.length) % items.length]?.focus({ preventScroll: true });
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        focusAt(current + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        focusAt(current < 0 ? items.length - 1 : current - 1);
        break;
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
            hit.focus({ preventScroll: true });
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
      <div className="fl-map-menu-head" aria-hidden="true">
        <span className="fl-map-menu-kind">{model.kindLabel}</span>
        <span className="fl-map-menu-title" dir="auto">
          {model.title}
        </span>
      </div>
      {model.groups.map((group) => (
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
      ))}
    </div>
  );
}
