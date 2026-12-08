import { useCallback, useEffect, useRef, useState } from "react";
import { isNewerSnapshotId, snapshotIdOf } from "./api";
import type { TargetLoadProgress, TargetSwitchPayload } from "./types";

/** What the map is doing while a target opens; the browser adds `drawing` after the server is done. */
export type TargetLoadStep = Exclude<TargetLoadProgress["phase"], "finished"> | "drawing";

export interface TargetLoad {
  /** When it started, on this browser's clock (the elapsed time counts from here). */
  startedAt: number;
  /** The target in a few words: the folder or repository name, the branch or the pull request. */
  label: string;
  step: TargetLoadStep;
  done?: number;
  total?: number;
  /** True when this browser asked for the switch; false when another open map did. */
  own: boolean;
  /** The server's id for this switch (its `startedAt`), once a progress event names it. */
  serverId?: number;
  /** The id this browser sent with its own switch: only that switch's events move it. */
  requestId?: string;
  /** Another window's finished switch: the snapshot it left, which this map is waiting for. */
  awaitedSnapshotId?: string;
}

function lastPathPart(input: string): string {
  const parts = input.split(/[\\/]+/).filter(Boolean);
  return parts[parts.length - 1] ?? input;
}

function looksLikeLocalPath(input: string): boolean {
  return /^([a-zA-Z]:|[\\/.~])/.test(input) || input.includes("\\");
}

/** The few words that name a target before the server knows its repository. */
export function targetLoadLabel(payload: TargetSwitchPayload): string {
  if (payload.pr !== undefined && String(payload.pr) !== "") {
    return `#${String(payload.pr).replace(/^#/, "")}`;
  }
  if (payload.base && payload.branch) return `${payload.base}...${payload.branch}`;
  if (payload.branch) return payload.branch;
  const input = payload.input?.trim() ?? "";
  const pr = input.match(/\/pull(?:request)?s?\/(\d+)/i);
  if (pr) return `#${pr[1]}`;
  const ref = input.match(/\/(?:compare|tree)\/([^?#]+)/);
  if (ref) return safeDecode(ref[1]!);
  if (/^https?:\/\//i.test(input)) return lastPathPart(input.replace(/[?#].*$/, ""));
  if (payload.kind === "working" || looksLikeLocalPath(input)) return lastPathPart(input);
  return input;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Longest a switch waits for its new map to be painted before it lets go anyway. */
const DRAWN_FALLBACK_MS = 15_000;

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

/**
 * Opening a target, from the click to the new map on screen. It starts at once (the click is
 * answered in the next frame), follows the server's steps for this switch only (its request id),
 * shows "drawing" once the server has answered, and ends after the first new map on screen
 * (`snapshotOnScreen`) has been painted: the switch's own, or a newer one that overtook it.
 * A switch another window started shows the same way and ends once the snapshot it left (named by
 * its `finished` event) is painted here. A switch that ended never comes back.
 */
export function useTargetLoad(snapshotOnScreen: unknown) {
  const [load, setLoadState] = useState<TargetLoad | null>(null);
  // The state as of now, so every decision (and its side effects) happens outside a state updater.
  const loadRef = useRef<TargetLoad | null>(null);
  const snapshotOnScreenRef = useRef(snapshotOnScreen);
  snapshotOnScreenRef.current = snapshotOnScreen;
  /** The map actually committed to the screen (a render in progress is not it yet). */
  const committedRef = useRef(snapshotOnScreen);
  useEffect(() => {
    committedRef.current = snapshotOnScreen;
  }, [snapshotOnScreen]);
  /** While drawing: the map that was on screen before, and who waits for the new one. */
  const drawingRef = useRef<{ before: unknown; done: () => void } | null>(null);
  /** Switches (server ids and own request ids) that are over. */
  const endedRef = useRef(new Set<string | number>());
  const timersRef = useRef(new Set<number>());

  const setLoad = useCallback((next: TargetLoad | null) => {
    loadRef.current = next;
    setLoadState(next);
  }, []);

  /** Ends the load showing and remembers it, so no late event revives it. */
  const end = useCallback(() => {
    const prev = loadRef.current;
    if (prev?.serverId !== undefined) endedRef.current.add(prev.serverId);
    if (prev?.requestId) endedRef.current.add(prev.requestId);
    setLoad(null);
  }, [setLoad]);

  const later = useCallback((fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const finishDrawing = useCallback(() => {
    const drawing = drawingRef.current;
    drawingRef.current = null;
    if (loadRef.current?.step === "drawing") end();
    drawing?.done();
  }, [end]);

  /** Starts this browser's own switch; returns the id to send with it. */
  const begin = useCallback((payload: TargetSwitchPayload): string => {
    drawingRef.current?.done();
    drawingRef.current = null;
    end();
    const requestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    setLoad({ startedAt: Date.now(), label: targetLoadLabel(payload), step: "resolving", own: true, requestId });
    return requestId;
  }, [end, setLoad]);

  const onServerProgress = useCallback((progress: TargetLoadProgress) => {
    const ended = endedRef.current;
    if (ended.has(progress.startedAt) || (progress.requestId && ended.has(progress.requestId))) return;
    let prev = loadRef.current;
    if (prev?.own) {
      // Only this browser's own switch moves its line; it ends when its map is painted.
      if (progress.requestId !== prev.requestId || progress.phase === "finished") return;
      if (prev.step === "drawing") return;
    } else if (prev && prev.serverId !== undefined && progress.startedAt !== prev.serverId) {
      // Another window's newer switch replaces the one shown; an older one says nothing.
      if (progress.startedAt < prev.serverId) return;
      end();
      prev = null;
    }
    if (!prev?.own && progress.phase === "finished") {
      if (!prev) return;
      const awaited = progress.snapshotId ?? "";
      // Already on screen (or it failed and the old map stays): over now. Otherwise wait for it.
      if (!awaited || !isNewerSnapshotId(awaited, snapshotIdOf(committedRef.current))) {
        end();
        return;
      }
      const serverId = prev.serverId;
      later(() => {
        if (loadRef.current && !loadRef.current.own && loadRef.current.serverId === serverId) end();
      }, DRAWN_FALLBACK_MS);
      setLoad({ ...prev, step: "drawing", done: undefined, total: undefined, awaitedSnapshotId: awaited });
      return;
    }
    if (progress.phase === "finished" || prev?.step === "drawing") return;
    const base: TargetLoad = prev ?? {
      startedAt: Date.now(),
      label: targetLoadLabel({ input: progress.input }),
      step: "resolving",
      own: false
    };
    const namesRepository = !progress.input || looksLikeLocalPath(progress.input);
    setLoad({
      ...base,
      label: progress.repoName && namesRepository ? progress.repoName : base.label,
      serverId: progress.startedAt,
      step: progress.phase,
      done: progress.done,
      total: progress.total
    });
  }, [end, later, setLoad]);

  /**
   * The server answered: "Drawing the map" is painted, then `render` puts the new map in. Resolves
   * once a new map is on screen and painted (at the latest after DRAWN_FALLBACK_MS).
   */
  const drawing = useCallback(async (render: () => void): Promise<void> => {
    const prev = loadRef.current;
    if (prev) setLoad({ ...prev, step: "drawing", done: undefined, total: undefined });
    await nextPaint();
    const drawn = new Promise<void>((resolve) => {
      const fallback = later(finishDrawing, DRAWN_FALLBACK_MS);
      drawingRef.current = {
        before: snapshotOnScreenRef.current,
        done: () => {
          window.clearTimeout(fallback);
          timersRef.current.delete(fallback);
          resolve();
        }
      };
    });
    render();
    await drawn;
  }, [finishDrawing, later, setLoad]);

  const clear = useCallback(() => {
    drawingRef.current?.done();
    drawingRef.current = null;
    end();
  }, [end]);

  /** The live events stopped: another window's switch can no longer be followed. */
  const abandonForeign = useCallback(() => {
    if (loadRef.current && !loadRef.current.own) end();
  }, [end]);

  useEffect(() => {
    const drawing = drawingRef.current;
    const current = loadRef.current;
    const ownDrawn = drawing && snapshotOnScreen !== drawing.before;
    // Another window's switch is drawn once the snapshot it left (or a newer one) is on screen.
    const foreignDrawn =
      current &&
      !current.own &&
      current.awaitedSnapshotId &&
      !isNewerSnapshotId(current.awaitedSnapshotId, snapshotIdOf(snapshotOnScreen));
    if (!ownDrawn && !foreignDrawn) return;
    const frame = requestAnimationFrame(() => {
      if (ownDrawn) finishDrawing();
      else if (loadRef.current === current) end();
    });
    return () => {
      // A map following at once (or unmounting): it still ends, now.
      cancelAnimationFrame(frame);
      if (ownDrawn && drawingRef.current === drawing) finishDrawing();
      else if (!ownDrawn && loadRef.current === current) end();
    };
  }, [snapshotOnScreen, finishDrawing, end]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      // Whoever waits for a map (the own-load gate) is let go.
      drawingRef.current?.done();
      drawingRef.current = null;
    };
  }, []);

  return { load, begin, onServerProgress, drawing, clear, abandonForeign };
}