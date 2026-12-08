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
 * answered in the next frame), follows the server's steps and file count from its live events,
 * shows "drawing" once the server has answered, and ends after the first new map on screen
 * (`snapshotOnScreen`) has been painted: the switch's own, or a newer one that overtook it.
 * A switch another open map started shows the same way and ends when its map arrives here.
 */
export function useTargetLoad(snapshotOnScreen: unknown) {
  const [load, setLoad] = useState<TargetLoad | null>(null);
  const snapshotOnScreenRef = useRef(snapshotOnScreen);
  snapshotOnScreenRef.current = snapshotOnScreen;
  /** While drawing: the map that was on screen before, and who waits for the new one. */
  const drawingRef = useRef<{ before: unknown; done: () => void } | null>(null);

  const finishDrawing = useCallback(() => {
    const drawing = drawingRef.current;
    drawingRef.current = null;
    setLoad((prev) => (prev?.step === "drawing" ? null : prev));
    drawing?.done();
  }, []);

  const begin = useCallback((payload: TargetSwitchPayload) => {
    drawingRef.current?.done();
    drawingRef.current = null;
    setLoad({ startedAt: Date.now(), label: targetLoadLabel(payload), step: "resolving", own: true });
  }, []);

  const onServerProgress = useCallback((progress: TargetLoadProgress) => {
    setLoad((prev) => {
      if (progress.phase === "finished") {
        // This browser's own switch ends when its new map is drawn, not when the server is done.
        return prev && !prev.own && prev.serverId === progress.startedAt ? null : prev;
      }
      if (prev?.step === "drawing") return prev;
      // An event from a switch older than the one on screen says nothing about it.
      if (prev?.serverId !== undefined && progress.startedAt < prev.serverId) return prev;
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
  }, []);

  /**
   * The server answered: "Drawing the map" is painted, then `render` puts the new map in. Resolves
   * once a new map is on screen and painted (at the latest after DRAWN_FALLBACK_MS).
   */
  const drawing = useCallback(async (render: () => void): Promise<void> => {
    setLoad((prev) => (prev ? { ...prev, step: "drawing", done: undefined, total: undefined } : prev));
    await nextPaint();
    const drawn = new Promise<void>((resolve) => {
      const fallback = window.setTimeout(finishDrawing, DRAWN_FALLBACK_MS);
      drawingRef.current = {
        before: snapshotOnScreenRef.current,
        done: () => {
          window.clearTimeout(fallback);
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
    setLoad(null);
  }, []);

  /** A map arrived from the server's live events: a switch another map started is over here. */
  const endForeign = useCallback(() => {
    setLoad((prev) => (prev && !prev.own ? null : prev));
  }, []);

  useEffect(() => {
    const drawing = drawingRef.current;
    if (!drawing || snapshotOnScreen === drawing.before) return;
    // Any new map ends it: the switch's own, or a newer live one that overtook it.
    requestAnimationFrame(finishDrawing);
  }, [snapshotOnScreen, finishDrawing]);

  return { load, begin, onServerProgress, drawing, clear, endForeign };
}
