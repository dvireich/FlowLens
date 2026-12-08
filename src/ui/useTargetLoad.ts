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
  if (ref) return decodeURIComponent(ref[1]!);
  if (/^https?:\/\//i.test(input)) return lastPathPart(input.replace(/[?#].*$/, ""));
  if (payload.kind === "working" || looksLikeLocalPath(input)) return lastPathPart(input);
  return input;
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

/**
 * Opening a target, from the click to the new map on screen. It starts at once (the click is
 * answered in the next frame), follows the server's steps and file count from its live events,
 * shows "drawing" once the server has answered, and ends after the new map (`snapshotOnScreen`)
 * has been painted. A switch that another open map started shows the same way.
 */
export function useTargetLoad(snapshotOnScreen: unknown) {
  const [load, setLoad] = useState<TargetLoad | null>(null);
  const awaitedSnapshotRef = useRef<unknown>(null);

  const begin = useCallback((payload: TargetSwitchPayload) => {
    awaitedSnapshotRef.current = null;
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

  /** The server answered with `snapshot`: "Drawing the map" is painted before it is rendered. */
  const drawing = useCallback(async (snapshot: unknown) => {
    awaitedSnapshotRef.current = snapshot;
    setLoad((prev) => (prev ? { ...prev, step: "drawing", done: undefined, total: undefined } : prev));
    await nextPaint();
  }, []);

  const clear = useCallback(() => {
    awaitedSnapshotRef.current = null;
    setLoad(null);
  }, []);

  useEffect(() => {
    if (!snapshotOnScreen || awaitedSnapshotRef.current !== snapshotOnScreen) return;
    awaitedSnapshotRef.current = null;
    // Not cancelled when another snapshot follows at once (a held live one): the load still ends.
    requestAnimationFrame(() => setLoad((prev) => (prev?.step === "drawing" ? null : prev)));
  }, [snapshotOnScreen]);

  return { load, begin, onServerProgress, drawing, clear };
}
