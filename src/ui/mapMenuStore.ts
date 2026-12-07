import { useSyncExternalStore } from "react";
import type { MapContextMenuRequest } from "./mapContextMenu";

/**
 * Which context menu is open, outside React state: opening or closing the menu re-renders only
 * the menu, never the app or the map (a whole-app render on a large map is a long task).
 */
export interface MapMenuStore {
  get: () => MapContextMenuRequest | null;
  open: (request: MapContextMenuRequest) => void;
  close: () => void;
  subscribe: (listener: () => void) => () => void;
}

export function createMapMenuStore(): MapMenuStore {
  let current: MapContextMenuRequest | null = null;
  const listeners = new Set<() => void>();
  const set = (next: MapContextMenuRequest | null) => {
    current = next;
    listeners.forEach((l) => l());
  };
  return {
    get: () => current,
    open: (request) => set(request),
    close: () => set(null),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

export function useMapMenu(store: MapMenuStore): MapContextMenuRequest | null {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}