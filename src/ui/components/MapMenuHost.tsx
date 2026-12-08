import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { indexArchitecture } from "../architecture";
import { findNodeForFile, loadedFilesInLayer, resolveContextCard, type ComposerScope } from "../contextCard";
import { useT } from "../i18n";
import {
  buildMapMenu,
  formatPlaceHash,
  menuCopyText,
  menuTitle,
  MENU_OVERLAY_KINDS,
  placeOfTarget,
  type MapContextMenuRequest,
  type MapMenuContext,
  type MapMenuItem,
  type MapMenuTarget,
  type MenuOverlayKind
} from "../mapContextMenu";
import type {
  ArchitectureModel,
  FlowScenario,
  MapLayer,
  MoleCodeSnapshot,
  SelectedElement
} from "../types";
import { useMapMenu, type MapMenuStore } from "../mapMenuStore";
import { MapContextMenu } from "./MapContextMenu";
import type { LayerVisibilityState } from "./StrataNavigator";

export interface MapMenuHostProps {
  /** Where the map opens its menu; only this component re-renders when it opens or closes. */
  store: MapMenuStore;
  snapshot: MoleCodeSnapshot;
  model: ArchitectureModel;
  scenarios: FlowScenario[];
  focusPath: string[];
  /** Overlays of the level you are in (the glass sheets the Layers items show or hide). */
  overlays: MapLayer[];
  layerState: LayerVisibilityState;
  onDive: (layerId: string) => void;
  onGoUp: () => void;
  onViewCode: (el: SelectedElement) => void;
  onSelect: (el: SelectedElement) => void;
  onAsk: (scope: ComposerScope) => void;
  onToggleOverlay: (kind: MenuOverlayKind) => void;
  onFit: () => void;
  onOpenSettings: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

async function writeClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Fall back to a hidden selection (clipboard permission denied, or an insecure origin).
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("copy failed");
}

/**
 * Lookups a menu needs, built once per map (not per right-click): the layer index, and the files
 * that have a node to open as code. A large map has thousands of nodes.
 */
const indexCache = new WeakMap<object, ReturnType<typeof indexArchitecture>>();
const codeFilesCache = new WeakMap<object, Set<string>>();
function cachedIndex(layers: ArchitectureModel["layers"]) {
  let index = indexCache.get(layers);
  if (!index) indexCache.set(layers, (index = indexArchitecture(layers)));
  return index;
}
function cachedCodeFiles(nodes: MoleCodeSnapshot["nodes"]): Set<string> {
  let files = codeFilesCache.get(nodes);
  if (!files) {
    files = new Set(
      nodes.filter((n) => n.kind !== "external" && n.filePath).map((n) => n.filePath.replace(/\\/g, "/"))
    );
    codeFilesCache.set(nodes, files);
  }
  return files;
}

/** The element on the map a menu is about, marked while the menu is open (outside React state). */
function findTargetElement(target: MapMenuTarget): Element | null {
  const q = (v: string) => CSS.escape(v);
  const map = document.querySelector("[data-testid='world-map']");
  if (!map) return null;
  switch (target.kind) {
    case "layer":
      return map.querySelector(`[data-testid='arch-layer'][data-layer-id="${q(target.layerId)}"]`);
    case "module":
      return map.querySelector(`[data-testid='arch-module'][data-module-path="${q(target.path)}"]`);
    case "call":
      return null;
    case "empty":
      return null;
  }
}

/**
 * Owns the map's context menu: builds it for what was right-clicked and runs the chosen action
 * through the same handlers the contextual card and the navigator use.
 */
export function MapMenuHost(props: MapMenuHostProps) {
  const request = useMapMenu(props.store);
  return request ? <OpenMapMenu {...props} request={request} /> : null;
}

/**
 * A ring around what the menu is about, drawn over the map rather than on the card: restyling a
 * card re-rasters the map's tiles, a ring in its own small layer does not. The menu closes as soon
 * as the camera moves, so the ring never drifts from its card.
 */
function TargetRing({ target }: { target: MapMenuTarget }) {
  const ringRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const ring = ringRef.current;
    const el = findTargetElement(target);
    if (!ring || !el) return;
    const r = el.getBoundingClientRect();
    ring.style.left = `${r.left - 3}px`;
    ring.style.top = `${r.top - 3}px`;
    ring.style.width = `${r.width + 6}px`;
    ring.style.height = `${r.height + 6}px`;
    ring.style.visibility = "visible";
  }, [target]);
  return <div ref={ringRef} className="fl-map-menu-target-ring" data-testid="map-menu-target" aria-hidden="true" />;
}

function OpenMapMenu(props: MapMenuHostProps & { request: MapContextMenuRequest }) {
  const { request, store, snapshot, model, scenarios, focusPath, overlays, layerState } = props;
  const t = useT();
  const index = cachedIndex(model.layers);
  const target = request.target;

  const ctx: MapMenuContext = useMemo(() => {
    const overlayState = {} as MapMenuContext["overlays"];
    for (const kind of MENU_OVERLAY_KINDS) {
      const overlay = overlays.find((o) => o.kind === kind);
      overlayState[kind] = {
        available: Boolean(overlay && overlay.count > 0),
        on: Boolean(
          layerState.visibleById[kind] ??
            (overlay ? layerState.visibleById[overlay.id] : undefined) ??
            overlay?.defaultVisible
        )
      };
    }
    return {
      t,
      index,
      systemName: snapshot.target.repoName,
      focusId: focusPath[focusPath.length - 1] ?? null,
      overlays: overlayState,
      canViewCode: (tg: MapMenuTarget) => {
        const codeFiles = cachedCodeFiles(snapshot.nodes);
        if (tg.kind === "module") return codeFiles.has(tg.path);
        if (tg.kind !== "layer") return false;
        const layer = index.byId.get(tg.layerId);
        return Boolean(layer && loadedFilesInLayer(layer).some((f) => codeFiles.has(f)));
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, index, model.layers, snapshot, focusPath, overlays, layerState]);

  const menu = useMemo(() => buildMapMenu(target, ctx), [target, ctx]);

  const copy = (text: string) =>
    void writeClipboard(text).then(
      () => props.onNotify(t("mapMenu.copied")),
      () => props.onNotify(t("mapMenu.copyFailed"), true)
    );

  const askScope = (back = false): ComposerScope | null => {
    if (target.kind === "layer") {
      const el: SelectedElement = { kind: "layer", id: target.layerId };
      props.onSelect(el);
      return resolveContextCard({ ...snapshot, architecture: model }, el, scenarios)?.scope ?? null;
    }
    if (target.kind === "module") {
      const node = findNodeForFile(snapshot, target.path);
      if (!node) return { targetType: "stage", targetId: target.layerId, label: menu.title, filePath: target.path };
      const el: SelectedElement = { kind: "node", id: node.id };
      props.onSelect(el);
      return resolveContextCard(snapshot, el, scenarios)?.scope ?? null;
    }
    if (target.kind === "call") {
      // A call is asked about from its caller, whose context lists what it calls and why.
      if (back) {
        const reverse = { kind: "call" as const, fromId: target.toId, toId: target.fromId };
        return { targetType: "stage", targetId: reverse.fromId, label: menuTitle(reverse, ctx) };
      }
      const one = { kind: "call" as const, fromId: target.fromId, toId: target.toId };
      return { targetType: "stage", targetId: target.fromId, label: menuTitle(one, ctx) };
    }
    return null;
  };

  const close = useCallback(
    (restoreFocus: boolean) => {
      store.close();
      if (restoreFocus && request.invoker?.isConnected) request.invoker.focus({ preventScroll: true });
    },
    [store, request]
  );

  const run = (item: MapMenuItem) => {
    const id = item.id;
    if (id.startsWith("overlay:")) {
      // Show/hide items keep the menu open, like a checkbox.
      props.onToggleOverlay(id.slice("overlay:".length) as MenuOverlayKind);
      return;
    }
    close(false);
    if (id === "dive" && target.kind === "layer") props.onDive(target.layerId);
    else if (id === "goUp") props.onGoUp();
    else if (id === "viewCode" && target.kind === "layer") props.onViewCode({ kind: "layer", id: target.layerId });
    else if (id === "viewCode" && target.kind === "module") {
      const node = findNodeForFile(snapshot, target.path);
      if (node) props.onViewCode({ kind: "node", id: node.id });
    } else if (id === "ask" || id === "ask:back") {
      const scope = askScope(id === "ask:back");
      if (scope) props.onAsk(scope);
    } else if (id.startsWith("goto:")) props.onSelect({ kind: "layer", id: id.slice("goto:".length) });
    else if (id === "copy:name") copy(menuCopyText(target, "name", ctx));
    else if (id === "copy:path") copy(menuCopyText(target, "path", ctx));
    else if (id === "copy:link") {
      const url = new URL(window.location.href);
      url.hash = formatPlaceHash(placeOfTarget(target, index));
      copy(url.toString());
    } else if (id === "fit") props.onFit();
    else if (id === "settings") props.onOpenSettings();
  };

  return (
    <>
      <TargetRing target={target} />
      <MapContextMenu
        key={`${request.x},${request.y},${JSON.stringify(target)}`}
        model={menu}
        at={{ x: request.x, y: request.y }}
        onSelect={run}
        onClose={close}
      />
    </>
  );
}
