import { parentPort, workerData } from "node:worker_threads";
import { type ParsedFileResult, parseSourceFile } from "./analyzer/polyglot-parser.js";

export interface ParseWorkerBatchItem {
  filePath: string;
  content: string;
}

export interface ParseWorkerPayload {
  batch: ParseWorkerBatchItem[];
  /** Post `{ parsed }` (files done so far) every this many files, so the caller can show progress. */
  progressEvery?: number;
}

/** A progress message from the worker; the results arrive as a plain array. */
export interface ParseWorkerProgress {
  parsed: number;
}

function executeBatch(batch: ParseWorkerBatchItem[], progressEvery = 0): ParsedFileResult[] {
  const results: ParsedFileResult[] = [];
  for (const item of batch) {
    results.push(parseSourceFile(item.filePath, item.content));
    if (progressEvery > 0 && results.length % progressEvery === 0 && results.length < batch.length) {
      parentPort?.postMessage({ parsed: results.length } satisfies ParseWorkerProgress);
    }
  }
  return results;
}

const initialPayload = workerData as ParseWorkerPayload | undefined;
if (initialPayload && Array.isArray(initialPayload.batch)) {
  const results = executeBatch(initialPayload.batch, initialPayload.progressEvery);
  parentPort?.postMessage(results);
} else if (parentPort) {
  parentPort.on("message", (payload: ParseWorkerPayload) => {
    const batch = Array.isArray(payload?.batch) ? payload.batch : [];
    const results = executeBatch(batch);
    parentPort?.postMessage(results);
  });
}
