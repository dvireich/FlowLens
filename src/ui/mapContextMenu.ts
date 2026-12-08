import type { Translator } from "../i18n";
import type { ArchitectureIndex } from "./architecture";
import type { ChromeSafeInsets } from "./chromeSafeZone";
import { plansTouchingLayer } from "./designProposals";
import type { DesignPlan } from "./types";

/** What a right-click (or Shift+F10) on the architecture map was about. */
export type MapMenuTarget =
  | { kind: "layer"; layerId: string }
  | { kind: "module"; layerId: string; path: string }
  | { kind: "call"; fromId: string; toId: string }
  | { kind: "empty"; parentId: string | null }
  | { kind: "proposal"; planId: string };

/** A request from the map to open its menu at a screen point. */
export interface MapContextMenuRequest {
  target: MapMenuTarget;
  x: number;
  y: number;
  /** The element focus returns to when the menu closes from the keyboard. */
  invoker: HTMLElement | null;
}

/** Overlay kinds the menu can show or hide on the map. */
export const MENU_OVERLAY_KINDS = ["change", "improvements", "coverage"] as const;
export type MenuOverlayKind = (typeof MENU_OVERLAY_KINDS)[number];

export type MapMenuIcon =
  | "dive"
  | "up"
  | "code"
  | "ask"
  | "goto"
  | "overlay"
  | "copy"
  | "link"
  | "fit"
  | "settings"
  | "add"
  | "split"
  | "merge"
  | "rename"
  | "move"
  | "remove"
  | "call"
  | "edit"
  | "discard"
  | "agent";

export interface MapMenuItem {
  /** Action id handed back to the owner when the item is chosen. */
  id: string;
  label: string;
  icon: MapMenuIcon;
  disabled?: boolean;
  /** Set for show/hide items (rendered as a checkbox item). */
  checked?: boolean;
  /** Short trailing note, e.g. how many items an overlay has here. */
  badge?: string;
  /** Overlay tint of a show/hide item. */
  tint?: MenuOverlayKind;
}

export interface MapMenuGroup {
  id: "navigate" | "design" | "proposal" | "layers" | "copy" | "map";
  label: string;
  items: MapMenuItem[];
}

/**
 * Groups used less often than the rest. When the whole menu can't fit the window they start
 * folded to one row each, so the menu fits without scrolling wherever it can.
 */
export const FOLDABLE_MENU_GROUPS: ReadonlySet<MapMenuGroup["id"]> = new Set(["layers", "copy"]);

export interface MapMenuModel {
  /** Small label over the title, e.g. "Layer". */
  kindLabel: string;
  title: string;
  groups: MapMenuGroup[];
}

export interface MapMenuContext {
  t: Translator;
  index: ArchitectureIndex;
  /** Name of the whole system (the repository), for the top level. */
  systemName: string;
  /** The layer you are in (null at the top level). */
  focusId: string | null;
  /** Each overlay kind: whether the level you are in has it, and whether it is shown. */
  overlays: Record<MenuOverlayKind, { available: boolean; on: boolean }>;
  canViewCode: (target: MapMenuTarget) => boolean;
  /** Design proposals of the repository; design items appear only when this is set. */
  design?: MapMenuDesignContext;
}

export interface MapMenuDesignContext {
  plans: readonly DesignPlan[];
  /** True when the layer has at least two sub-layers or modules to divide. */
  canSplit: (layerId: string) => boolean;
  /** Siblings of a layer (not itself), and which of them it already calls. */
  siblings: (layerId: string) => Array<{ id: string; called: boolean }>;
  /** True when the layer has modules loaded on the map. */
  hasModules: (layerId: string) => boolean;
  /** True while an agent can be asked to implement proposals. */
  canImplement?: boolean;
}

const OVERLAY_LABEL_KEYS = {
  change: "mapMenu.items.changes",
  improvements: "mapMenu.items.improvements",
  coverage: "mapMenu.items.deadCode"
} as const;

function nameOf(ctx: MapMenuContext, layerId: string | null): string {
  if (!layerId) return ctx.systemName;
  return ctx.index.byId.get(layerId)?.name ?? layerId;
}

/** Names from the system down to `layerId`, the way the navigator writes the path. */
export function layerTrail(ctx: Pick<MapMenuContext, "index" | "systemName">, layerId: string | null): string[] {
  const names = [ctx.systemName];
  const ids: string[] = [];
  for (let cur = layerId; cur; cur = ctx.index.parentOf.get(cur) ?? null) ids.unshift(cur);
  for (const id of ids) names.push(ctx.index.byId.get(id)?.name ?? id);
  return names;
}

function fileBase(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

/** The title of the menu: what was right-clicked. */
export function menuTitle(target: MapMenuTarget, ctx: MapMenuContext): string {
  switch (target.kind) {
    case "layer":
      return nameOf(ctx, target.layerId);
    case "module":
      return fileBase(target.path);
    case "call":
      return ctx.t("mapMenu.callTitle", { from: nameOf(ctx, target.fromId), to: nameOf(ctx, target.toId) });
    case "empty":
      return nameOf(ctx, target.parentId);
    case "proposal":
      return ctx.design?.plans.find((p) => p.id === target.planId)?.summary ?? "";
  }
}

/** The Design items for a place, or none when design editing is off. */
function designGroup(target: MapMenuTarget, ctx: MapMenuContext): MapMenuGroup[] {
  const design = ctx.design;
  if (!design) return [];
  const { t } = ctx;
  const group = (items: MapMenuItem[]): MapMenuGroup[] =>
    items.length > 0 ? [{ id: "design", label: t("design.menu.group"), items }] : [];
  switch (target.kind) {
    case "layer": {
      const id = target.layerId;
      if (id === ctx.focusId) {
        return group([{ id: "design:add-sub", label: t("design.menu.addSubLayer"), icon: "add" }]);
      }
      const siblings = design.siblings(id);
      const items: MapMenuItem[] = [
        { id: "design:add-sub", label: t("design.menu.addSubLayer"), icon: "add" },
        { id: "design:split", label: t("design.menu.split"), icon: "split", disabled: !design.canSplit(id) },
        { id: "design:merge", label: t("design.menu.merge"), icon: "merge", disabled: siblings.length === 0 },
        { id: "design:rename", label: t("design.menu.rename"), icon: "rename" },
        { id: "design:move", label: t("design.menu.moveModule"), icon: "move", disabled: !design.hasModules(id) },
        { id: "design:remove", label: t("design.menu.remove"), icon: "remove" },
        {
          id: "design:add-call",
          label: t("design.menu.addCall"),
          icon: "call",
          disabled: !siblings.some((s) => !s.called)
        }
      ];
      const touching = plansTouchingLayer(design.plans, id).slice(-3);
      return [
        ...group(items),
        ...(touching.length > 0
          ? [
              {
                id: "proposal" as const,
                label: t("design.menu.proposalGroup"),
                items: touching.map((p) => ({ id: `plan:edit:${p.id}`, label: p.summary, icon: "edit" as const }))
              }
            ]
          : [])
      ];
    }
    case "module":
      return group([{ id: "design:move", label: t("design.menu.moveModule"), icon: "move" }]);
    case "call":
      return group([{ id: "design:remove-call", label: t("design.menu.removeCall"), icon: "remove" }]);
    case "empty":
      return group([{ id: "design:add-here", label: t("design.menu.addLayerHere"), icon: "add" }]);
    case "proposal":
      return [];
  }
}

function overlayItems(target: MapMenuTarget, ctx: MapMenuContext): MapMenuItem[] {
  const layer = target.kind === "layer" ? ctx.index.byId.get(target.layerId) : undefined;
  return MENU_OVERLAY_KINDS.map((kind) => {
    const count = layer?.overlayCounts?.[kind] ?? 0;
    const state = ctx.overlays[kind];
    return {
      id: `overlay:${kind}`,
      label: ctx.t(OVERLAY_LABEL_KEYS[kind]),
      icon: "overlay" as const,
      checked: state.on,
      disabled: !state.available,
      badge: count > 0 ? ctx.t.formatNumber(count) : undefined,
      tint: kind
    };
  });
}

/**
 * The menu for a place on the map, grouped Navigate · Layers · Copy (or Map for empty space).
 * Items that cannot act here are disabled rather than hidden, so the menu keeps its shape.
 */
export function buildMapMenu(target: MapMenuTarget, ctx: MapMenuContext): MapMenuModel {
  const { t } = ctx;
  const title = menuTitle(target, ctx);
  const copy = (items: MapMenuItem[]): MapMenuGroup => ({ id: "copy", label: t("mapMenu.groups.copy"), items });
  const copyLink: MapMenuItem = { id: "copy:link", label: t("mapMenu.items.copyLink"), icon: "link" };

  switch (target.kind) {
    case "layer": {
      const layer = ctx.index.byId.get(target.layerId);
      const isHere = target.layerId === ctx.focusId;
      const navigate: MapMenuItem[] = [
        isHere
          ? { id: "goUp", label: t("mapMenu.items.goUp"), icon: "up" }
          : { id: "dive", label: t("mapMenu.items.diveIn"), icon: "dive", disabled: !layer },
        {
          id: "viewCode",
          label: t("mapMenu.items.viewCode"),
          icon: "code",
          disabled: !ctx.canViewCode(target)
        },
        { id: "ask", label: t("mapMenu.items.ask"), icon: "ask" }
      ];
      return {
        kindLabel: t("mapMenu.kinds.layer"),
        title,
        groups: [
          { id: "navigate", label: t("mapMenu.groups.navigate"), items: navigate },
          ...designGroup(target, ctx),
          { id: "layers", label: t("mapMenu.groups.layers"), items: overlayItems(target, ctx) },
          copy([
            { id: "copy:name", label: t("mapMenu.items.copyName"), icon: "copy" },
            { id: "copy:path", label: t("mapMenu.items.copyPath"), icon: "copy" },
            copyLink
          ])
        ]
      };
    }
    case "module":
      return {
        kindLabel: t("mapMenu.kinds.module"),
        title,
        groups: [
          {
            id: "navigate",
            label: t("mapMenu.groups.navigate"),
            items: [
              {
                id: "viewCode",
                label: t("mapMenu.items.viewCode"),
                icon: "code",
                disabled: !ctx.canViewCode(target)
              },
              { id: "ask", label: t("mapMenu.items.ask"), icon: "ask" }
            ]
          },
          ...designGroup(target, ctx),
          copy([
            { id: "copy:name", label: t("mapMenu.items.copyName"), icon: "copy" },
            { id: "copy:path", label: t("mapMenu.items.copyFilePath"), icon: "copy" },
            copyLink
          ])
        ]
      };
    case "call":
      return {
        kindLabel: t("mapMenu.kinds.call"),
        title,
        groups: [
          {
            id: "navigate",
            label: t("mapMenu.groups.navigate"),
            items: [
              { id: "ask", label: t("mapMenu.items.askCall"), icon: "ask" },
              {
                id: `goto:${target.fromId}`,
                label: t("mapMenu.items.goTo", { name: nameOf(ctx, target.fromId) }),
                icon: "goto"
              },
              {
                id: `goto:${target.toId}`,
                label: t("mapMenu.items.goTo", { name: nameOf(ctx, target.toId) }),
                icon: "goto"
              }
            ]
          },
          ...designGroup(target, ctx),
          copy([{ id: "copy:name", label: t("mapMenu.items.copyCall"), icon: "copy" }, copyLink])
        ]
      };
    case "empty":
      return {
        kindLabel: t("mapMenu.kinds.map"),
        title,
        groups: [
          {
            id: "map",
            label: t("mapMenu.groups.map"),
            items: [
              { id: "fit", label: t("mapMenu.items.fitToView"), icon: "fit" },
              { id: "settings", label: t("mapMenu.items.settings"), icon: "settings" }
            ]
          },
          ...designGroup(target, ctx),
          copy([copyLink])
        ]
      };
    case "proposal": {
      const items: MapMenuItem[] = [
        { id: "plan:edit:" + target.planId, label: t("design.menu.editProposal"), icon: "edit" },
        { id: "plan:discard:" + target.planId, label: t("design.menu.discardProposal"), icon: "discard" }
      ];
      if (ctx.design?.canImplement) {
        items.push({ id: "plan:implement:" + target.planId, label: t("design.menu.implement"), icon: "agent" });
      }
      return {
        kindLabel: t("design.menu.plannedKind"),
        title,
        groups: [{ id: "proposal", label: t("design.menu.proposalGroup"), items }]
      };
    }
  }
}

/** Stable key of a target, e.g. to mark the card a menu is open for. */
export function menuTargetKey(target: MapMenuTarget): string {
  switch (target.kind) {
    case "layer":
      return `layer:${target.layerId}`;
    case "module":
      return `module:${target.path}`;
    case "call":
      return `call:${target.fromId}->${target.toId}`;
    case "empty":
      return `empty:${target.parentId ?? ""}`;
    case "proposal":
      return `plan:${target.planId}`;
  }
}

/** The text a Copy item puts on the clipboard. */
export function menuCopyText(
  target: MapMenuTarget,
  what: "name" | "path",
  ctx: Pick<MapMenuContext, "index" | "systemName" | "t">
): string {
  const name = (id: string) => ctx.index.byId.get(id)?.name ?? id;
  switch (target.kind) {
    case "layer":
      return what === "name" ? name(target.layerId) : layerTrail(ctx, target.layerId).join(" / ");
    case "module":
      return what === "name" ? fileBase(target.path) : target.path;
    case "call":
      return `${name(target.fromId)} → ${name(target.toId)}`;
    case "empty":
      return layerTrail(ctx, target.parentId).join(" / ");
    case "proposal":
      return "";
  }
}

/** A link to a place on the map: the layers to dive through and what to select there. */
export interface MapPlaceLink {
  focus: string[];
  select?: string;
}

const HASH_FOCUS = "focus";
const HASH_SELECT = "select";

export function formatPlaceHash(place: MapPlaceLink): string {
  const params = new URLSearchParams();
  params.set(HASH_FOCUS, place.focus.join(","));
  if (place.select) params.set(HASH_SELECT, place.select);
  return `#${params.toString()}`;
}

/** Reads a `#focus=a,b&select=c` place; null when the hash is not a place link. */
export function parsePlaceHash(hash: string): MapPlaceLink | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  if (!params.has(HASH_FOCUS)) return null;
  const focus = (params.get(HASH_FOCUS) ?? "").split(",").filter(Boolean);
  const select = params.get(HASH_SELECT) ?? undefined;
  return select ? { focus, select } : { focus };
}

/** The place a target lives at: the layers above it, and the layer it selects (if any). */
export function placeOfTarget(target: MapMenuTarget, index: ArchitectureIndex): MapPlaceLink {
  const pathTo = (id: string | null): string[] => {
    const ids: string[] = [];
    for (let cur = id; cur; cur = index.parentOf.get(cur) ?? null) ids.unshift(cur);
    return ids;
  };
  switch (target.kind) {
    case "layer":
      return { focus: pathTo(index.parentOf.get(target.layerId) ?? null), select: target.layerId };
    case "module":
      return { focus: pathTo(target.layerId) };
    case "call":
      return { focus: pathTo(index.parentOf.get(target.fromId) ?? null) };
    case "empty":
    case "proposal":
      return { focus: pathTo(target.kind === "empty" ? target.parentId : null) };
  }
}

export interface ContextMenuPlacement {
  left: number;
  top: number;
  maxHeight: number;
  /** Which way the menu opens from the pointer. */
  side: "start" | "end";
}

/**
 * Puts the menu at the pointer, opening toward the reading direction (rightwards, or leftwards
 * in a right-to-left interface), flipping to the other side or upwards when it would leave the
 * safe zone, and clamping inside it. Screen coordinates are never mirrored, only the preference.
 */
export function placeContextMenu(params: {
  pointer: { x: number; y: number };
  menu: { width: number; height: number };
  viewport: { width: number; height: number };
  insets: ChromeSafeInsets;
  dir: "ltr" | "rtl";
  /** Breathing room kept from the safe zone's edges. */
  margin?: number;
  /**
   * Where the open menu already is, when it only changed size (a group unfolded): it stays put
   * and moves only as far as it must to stay inside, instead of jumping to a new spot.
   */
  current?: ContextMenuPlacement;
}): ContextMenuPlacement {
  const { pointer, menu, viewport, insets, dir, current } = params;
  const margin = params.margin ?? 4;
  const minX = insets.left + margin;
  const maxX = viewport.width - insets.right - margin;
  const minY = insets.top + margin;
  const maxY = viewport.height - insets.bottom - margin;
  const maxHeight = Math.max(0, maxY - minY);
  const height = Math.min(menu.height, maxHeight);
  const width = menu.width;

  if (current) {
    const top = Math.max(minY, Math.min(current.top, maxY - height));
    return { left: current.left, top: Math.round(top), maxHeight, side: current.side };
  }

  const opensEnd = (x: number) => (dir === "rtl" ? x - width : x);
  const opensStart = (x: number) => (dir === "rtl" ? x : x - width);
  let left = opensEnd(pointer.x);
  let side: ContextMenuPlacement["side"] = "end";
  if (left < minX || left + width > maxX) {
    const flipped = opensStart(pointer.x);
    if (flipped >= minX && flipped + width <= maxX) {
      left = flipped;
      side = "start";
    }
  }
  left = Math.max(minX, Math.min(left, maxX - width));
  if (maxX - minX < width) left = Math.max(0, Math.min(minX, viewport.width - width));

  let top = pointer.y;
  if (top + height > maxY && pointer.y - height >= minY) top = pointer.y - height;
  top = Math.max(minY, Math.min(top, maxY - height));

  return { left: Math.round(left), top: Math.round(top), maxHeight, side };
}
