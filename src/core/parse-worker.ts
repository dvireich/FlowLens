import { parentPort, workerData } from "node:worker_threads";
import { type ParsedFileResult, parseSourceFile } from "./analyzer/polyglot-parser.js";

export interface ParseWorkerBatchItem {
  filePath: string;
  content: string;
}

export interface ParseWorkerPayload {
  batch: ParseWorkerBatchItem[];
}

function executeBatch(batch: ParseWorkerBatchItem[]): ParsedFileResult[] {
  const results: ParsedFileResult[] = [];
  for (const item of batch) {
    results.push(parseSourceFile(item.filePath, item.content));
  }
  return results;
}

const initialPayload = workerData as ParseWorkerPayload | undefined;
if (initialPayload && Array.isArray(initialPayload.batch)) {
  const results = executeBatch(initialPayload.batch);
  parentPort?.postMessage(results);
} else if (parentPort) {
  parentPort.on("message", (payload: ParseWorkerPayload) => {
    const batch = Array.isArray(payload?.batch) ? payload.batch : [];
    const results = executeBatch(batch);
    parentPort?.postMessage(results);
  });
}
