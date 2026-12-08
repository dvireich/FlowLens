import { useCallback, useEffect, useRef, useState } from "react";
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
/** Another window's switch that the server finished but whose map never came (it failed). */
const FOREIGN_FINISH_FALLBACK_MS = 5_000;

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
 * A switch another window started shows the same way and ends when its map arrives here. A switch
 * that ended never comes back, whatever late event arrives for it.
 */
export function useTargetLoad(snapshotOnScreen: unknown) {
  const [load, setLoad] = useState<TargetLoad | null>(null);
  const snapshotOnScreenRef = useRef(snapshotOnScreen);
  snapshotOnScreenRef.current = snapshotOnScreen;
  /** While drawing: the map that was on screen before, and who waits for the new one. */
  const drawingRef = useRef<{ before: unknown; done: () => void } | null>(null);
  /** Switches (server ids and own request ids) that are over. */
  const endedRef = useRef(new Set<string | number>());
  const timersRef = useRef(new Set<number>());

  const later = useCallback((fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  }, []);

  /** Ends whatever load is showing and remembers it, so no late event revives it. */
  const end = useCallback((prev: TargetLoad | null): null => {
    if (prev?.serverId !== undefined) endedRef.current.add(prev.serverId);
    if (prev?.requestId) endedRef.current.add(prev.requestId);
    return null;
  }, []);

  const finishDrawing = useCallback(() => {
    const drawing = drawingRef.current;
    drawingRef.current = null;
    setLoad((prev) => (prev?.step === "drawing" ? end(prev) : prev));
    drawing?.done();
  }, [end]);

  /** Starts this browser's own switch; returns the id to send with it. */
  const begin = useCallback((payload: TargetSwitchPayload): string => {
    drawingRef.current?.done();
    drawingRef.current = null;
    const requestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    setLoad((prev) => {
      end(prev);
      return { startedAt: Date.now(), label: targetLoadLabel(payload), step: "resolving", own: true, requestId };
    });
    return requestId;
  }, [end]);

  const onServerProgress = useCallback((progress: TargetLoadProgress) => {
    setLoad((prev) => {
      const ended = endedRef.current;
      if (ended.has(progress.startedAt) || (progress.requestId && ended.has(progress.requestId))) {
        return prev;
      }
      if (prev?.own) {
        // Only this browser's own switch moves its line; it ends when its map is painted.
        if (progress.requestId !== prev.requestId || progress.phase === "finished") return prev;
        if (prev.step === "drawing") return prev;
      } else if (prev && prev.serverId !== undefined && progress.startedAt !== prev.serverId) {
        // Another window's newer switch replaces the one shown; an older one says nothing.
        if (progress.startedAt < prev.serverId) return prev;
        end(prev);
        prev = null;
      }
      if (!prev?.own && progress.phase === "finished") {
        if (!prev) return prev;
        // Its map is on its way: stay dimmed until it arrives (or give up if it never does).
        const serverId = prev.serverId;
        later(() => setLoad((p) => (p && !p.own && p.serverId === serverId ? end(p) : p)), FOREIGN_FINISH_FALLBACK_MS);
        return { ...prev, step: "drawing", done: undefined, total: undefined };
      }
      if (progress.phase === "finished" || prev?.step === "drawing") return prev;
      const base: TargetLoad = prev ?? {
        startedAt: Date.now(),
        label: targetLoadLabel({ input: progress.input }),
        step: "resolving",
        own: false
      };
      const namesRepository = !progress.input || looksLikeLocalPath(progress.input);
      return {
        ...base,
        label: progress.repoName && namesRepository ? progress.repoName : base.label,
        serverId: progress.startedAt,
        step: progress.phase,
        done: progress.done,
        total: progress.total
      };
    });
  }, [end, later]);

  /**
   * The server answered: "Drawing the map" is painted, then `render` puts the new map in. Resolves
   * once a new map is on screen and painted (at the latest after DRAWN_FALLBACK_MS).
   */
  const drawing = useCallback(async (render: () => void): Promise<void> => {
    setLoad((prev) => (prev ? { ...prev, step: "drawing", done: undefined, total: undefined } : prev));
    await nextPaint();
    const drawn = new Promise<void>((resolve) => {
      const fallback = window.setTimeout(finishDrawing, DRAWN_FALLBACK_MS);
      timersRef.current.add(fallback);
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
  }, [finishDrawing]);

  const clear = useCallback(() => {
    drawingRef.current?.done();
    drawingRef.current = null;
    setLoad((prev) => end(prev));
  }, [end]);

  /** A live map arrived: another window's finished switch is drawn here now. */
  const endForeign = useCallback(() => {
    setLoad((prev) => (prev && !prev.own && prev.step === "drawing" ? end(prev) : prev));
  }, [end]);

  /** The live events stopped: another window's switch can no longer be followed. */
  const abandonForeign = useCallback(() => {
    setLoad((prev) => (prev && !prev.own ? end(prev) : prev));
  }, [end]);

  useEffect(() => {
    const drawing = drawingRef.current;
    if (!drawing || snapshotOnScreen === drawing.before) return;
    // Any new map ends it: the switch's own, or a newer live one that overtook it.
    const frame = requestAnimationFrame(finishDrawing);
    return () => {
      // Unmounting (or a map following at once): the switch still ends, now.
      cancelAnimationFrame(frame);
      if (drawingRef.current === drawing) finishDrawing();
    };
  }, [snapshotOnScreen, finishDrawing]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
    };
  }, []);

  return { load, begin, onServerProgress, drawing, clear, endForeign, abandonForeign };
}