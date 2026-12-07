import { useMemo } from "react";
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
import type { ArchitectureModel, FlowScenario, MapLayer, MoleCodeSnapshot, SelectedElement } from "../types";
import { MapContextMenu } from "./MapContextMenu";
import type { LayerVisibilityState } from "./StrataNavigator";

export interface MapMenuHostProps {
  request: MapContextMenuRequest;
  snapshot: MoleCodeSnapshot;
  model: ArchitectureModel;
  scenarios: FlowScenario[];
  focusPath: string[];
  /** Overlays of the level you are in (the glass sheets the Layers items show or hide). */
  overlays: MapLayer[];
  layerState: LayerVisibilityState;
  onClose: (restoreFocus: boolean) => void;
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
 * Owns the map's context menu: builds it for what was right-clicked and runs the chosen action
 * through the same handlers the contextual card and the navigator use.
 */
export function MapMenuHost(props: MapMenuHostProps) {
  const { request, snapshot, model, scenarios, focusPath, overlays, layerState } = props;
  const t = useT();
  const index = useMemo(() => indexArchitecture(model.layers), [model.layers]);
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
        if (tg.kind === "module") return Boolean(findNodeForFile(snapshot, tg.path));
        if (tg.kind !== "layer") return false;
        const layer = index.byId.get(tg.layerId);
        return Boolean(layer && loadedFilesInLayer(layer).some((f) => findNodeForFile(snapshot, f)));
      }
    };
  }, [t, index, snapshot, focusPath, overlays, layerState]);

  const menu = useMemo(() => buildMapMenu(target, ctx), [target, ctx]);

  const copy = (text: string) =>
    void writeClipboard(text).then(
      () => props.onNotify(t("mapMenu.copied")),
      () => props.onNotify(t("mapMenu.copyFailed"), true)
    );

  const askScope = (): ComposerScope | null => {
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
      return { targetType: "stage", targetId: target.fromId, label: menuTitle(target, ctx) };
    }
    return null;
  };

  const run = (item: MapMenuItem) => {
    const id = item.id;
    if (id.startsWith("overlay:")) {
      // Show/hide items keep the menu open, like a checkbox.
      props.onToggleOverlay(id.slice("overlay:".length) as MenuOverlayKind);
      return;
    }
    props.onClose(false);
    if (id === "dive" && target.kind === "layer") props.onDive(target.layerId);
    else if (id === "goUp") props.onGoUp();
    else if (id === "viewCode" && target.kind === "layer") props.onViewCode({ kind: "layer", id: target.layerId });
    else if (id === "viewCode" && target.kind === "module") {
      const node = findNodeForFile(snapshot, target.path);
      if (node) props.onViewCode({ kind: "node", id: node.id });
    } else if (id === "ask") {
      const scope = askScope();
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
    <MapContextMenu
      model={menu}
      at={{ x: request.x, y: request.y }}
      onSelect={run}
      onClose={props.onClose}
    />
  );
}
