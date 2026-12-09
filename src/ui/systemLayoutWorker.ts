import * as dagre from "@dagrejs/dagre";
import { layoutSystemPicture, provideSystemLayoutLibrary, type SystemLayoutInput } from "./systemLayout";

// Lays the system picture out off the main thread (see systemLayoutClient.ts).
provideSystemLayoutLibrary(((dagre as unknown as { default?: typeof dagre }).default ?? dagre) as typeof dagre);

self.onmessage = (event: MessageEvent<{ id: number; input: SystemLayoutInput }>) => {
  const { id, input } = event.data;
  try {
    self.postMessage({ id, result: layoutSystemPicture(input) });
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};