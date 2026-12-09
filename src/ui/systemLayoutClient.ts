import type * as Dagre from "@dagrejs/dagre";
import { layoutSystemPicture, provideSystemLayoutLibrary, systemLayoutReady, type SystemLayoutInput, type SystemLayoutResult } from "./systemLayout";

/**
 * Where the system picture is laid out: in a worker, never on the main thread. A picture with
 * zones is a compound graph, which takes the layout library tens of milliseconds and more on a
 * large repository, so the map asks for it here and redraws when it lands. Results are kept per
 * picture: a dive, a hover or a card reuses them, and a resize keeps showing the last layout of the
 * same picture until the one for the new size arrives. Where there is no worker (tests, a page that
 * refuses one) the picture is laid out in place once the library has loaded.
 */

interface WorkerAnswer {
  id: number;
  result?: SystemLayoutResult;
  error?: string;
}

const MAX_PICTURES = 8;
const byPicture = new Map<string, { screenKey: string; result: SystemLayoutResult }>();
const asked = new Set<string>();
const listeners = new Set<() => void>();
let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, { resolve: (r: SystemLayoutResult) => void; reject: (e: Error) => void }>();

function keysOf(input: SystemLayoutInput): { pictureKey: string; screenKey: string } {
  const { screen, ...picture } = input;
  return { pictureKey: JSON.stringify(picture), screenKey: JSON.stringify(screen ?? null) };
}

function layoutWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined") return (worker = null);
  try {
    worker = new Worker(new URL("./systemLayoutWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (evt: MessageEvent<WorkerAnswer>) => {
      const entry = waiting.get(evt.data.id);
      if (!entry) return;
      waiting.delete(evt.data.id);
      if (evt.data.result) entry.resolve(evt.data.result);
      else entry.reject(new Error(evt.data.error ?? "layout failed"));
    };
    worker.onerror = () => {
      // A worker that can't start: the pictures asked of it are laid out in place instead.
      for (const entry of waiting.values()) entry.reject(new Error("layout worker failed"));
      waiting.clear();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

function inWorker(w: Worker, input: SystemLayoutInput): Promise<SystemLayoutResult> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    w.postMessage({ id, input });
  });
}

let loading: Promise<void> | null = null;

/** Loads the layout library on this thread (where there is no worker, and in tests). */
export function loadSystemLayout(): Promise<void> {
  loading ??= import("@dagrejs/dagre").then((m) => {
    provideSystemLayoutLibrary(((m as { default?: typeof Dagre }).default ?? m) as typeof Dagre);
  });
  return loading;
}

async function inPlace(input: SystemLayoutInput): Promise<SystemLayoutResult> {
  await loadSystemLayout();
  return layoutSystemPicture(input);
}

function keep(pictureKey: string, screenKey: string, result: SystemLayoutResult): void {
  byPicture.delete(pictureKey);
  byPicture.set(pictureKey, { screenKey, result });
  while (byPicture.size > MAX_PICTURES) byPicture.delete(byPicture.keys().next().value!);
}

/**
 * The system picture's layout for this input: exact when it has been laid out for this screen,
 * the last layout of the same picture while the new one is computed, or null while the first one
 * is. Asking starts the work; `onSystemLayout` says when a result lands.
 */
export function systemLayoutFor(input: SystemLayoutInput): { result: SystemLayoutResult | null; exact: boolean } {
  const { pictureKey, screenKey } = keysOf(input);
  const known = byPicture.get(pictureKey);
  if (known && known.screenKey === screenKey) return { result: known.result, exact: true };
  const w = layoutWorker();
  if (!w && systemLayoutReady()) {
    const result = layoutSystemPicture(input);
    keep(pictureKey, screenKey, result);
    return { result, exact: true };
  }
  const askKey = `${pictureKey}\0${screenKey}`;
  if (!asked.has(askKey)) {
    asked.add(askKey);
    (w ? inWorker(w, input).catch(() => inPlace(input)) : inPlace(input))
      .then((result) => {
        keep(pictureKey, screenKey, result);
        for (const listener of listeners) listener();
      })
      .catch(() => undefined)
      .finally(() => asked.delete(askKey));
  }
  return { result: known?.result ?? null, exact: false };
}

/** Calls `listener` whenever a system picture layout lands; returns the unsubscribe. */
export function onSystemLayout(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
