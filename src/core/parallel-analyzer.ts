import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { type ParsedFileResult, parseSourceFile } from "./analyzer/polyglot-parser.js";
import {
  type IndexedSourceFileEntry,
  readGitBlobsBatch,
  readIndexedSourceTree
} from "./git-utils.js";
import { getCachedParsedFile, setCachedParsedFile } from "./parse-cache.js";

export interface UncachedFileInput {
  filePath: string;
  blobSha: string;
  content: string;
}

export interface ParallelAnalyzeOptions {
  forceWorkers?: boolean;
  maxWorkers?: number;
  /**
   * Files read so far: first while they are found (no total yet), then out of all of them as they
   * are parsed.
   */
  onProgress?: (done: number, total?: number) => void;
  /** The files are read and git is still working out what changed since the base. */
  onComparing?: () => void;
  /** Everything is read; the map is about to be worked out in one go. */
  onBuilding?: () => void | Promise<void>;
}

export interface ParallelParseOutcome {
  results: ParsedFileResult[];
  usedWorkers: boolean;
  workerCount: number;
}

const WORKER_FILE_THRESHOLD = 24;
/** Reading cached parses gives the event loop back this often. */
const LOOKUP_SLICE_MS = 8;
/** How often a parse worker says how far it is, in files. */
const WORKER_PROGRESS_EVERY = 8;

function resolveWorkerScriptPath(): string | null {
  try {
    const adjacentUrl = new URL("./parse-worker.mjs", import.meta.url);
    const adjacentPath = fileURLToPath(adjacentUrl);
    if (fs.existsSync(adjacentPath)) {
      return adjacentPath;
    }
  } catch {
    // Ignore non-file URL environments
  }

  try {
    const hereDir = path.dirname(fileURLToPath(import.meta.url));
    const distFromSrc = path.resolve(hereDir, "../../dist/parse-worker.mjs");
    if (fs.existsSync(distFromSrc)) {
      return distFromSrc;
    }
    const extFromSrc = path.resolve(
      hereDir,
      "../../.github/extensions/molecode/parse-worker.mjs"
    );
    if (fs.existsSync(extFromSrc)) {
      return extFromSrc;
    }
  } catch {
    // Ignore path resolution fallback errors
  }

  const cwdDist = path.resolve(process.cwd(), "dist/parse-worker.mjs");
  if (fs.existsSync(cwdDist)) {
    return cwdDist;
  }

  return null;
}

function runWorkerBatch(
  workerScriptPath: string,
  batch: Array<{ filePath: string; content: string }>,
  onParsed?: (newlyParsed: number) => void
): Promise<ParsedFileResult[]> {
  return new Promise<ParsedFileResult[]>((resolve, reject) => {
    let settled = false;
    let reported = 0;
    const report = (parsed: number): void => {
      if (onParsed && parsed > reported) onParsed(parsed - reported);
      reported = Math.max(reported, parsed);
    };
    const worker = new Worker(pathToFileURL(workerScriptPath), {
      workerData: { batch, progressEvery: onParsed ? WORKER_PROGRESS_EVERY : 0 }
    });

    worker.on("message", (msg: ParsedFileResult[] | { parsed?: number }) => {
      if (!Array.isArray(msg)) {
        if (typeof msg?.parsed === "number") report(msg.parsed);
        return;
      }
      if (!settled) {
        settled = true;
        report(msg.length);
        resolve(msg);
      }
    });

    worker.once("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    worker.once("exit", (code) => {
      if (!settled) {
        settled = true;
        if (code === 0) {
          resolve([]);
        } else {
          reject(new Error(`Parse worker exited with code ${code}`));
        }
      }
    });
  });
}

async function parseInlineChunked(
  items: UncachedFileInput[],
  onParsed?: (newlyParsed: number) => void
): Promise<ParsedFileResult[]> {
  const results: ParsedFileResult[] = [];
  const chunkSize = 16;
  for (let i = 0; i < items.length; i += chunkSize) {
    const slice = items.slice(i, i + chunkSize);
    for (const item of slice) {
      const parsed = parseSourceFile(item.filePath, item.content);
      setCachedParsedFile(item.filePath, item.blobSha, parsed);
      results.push(parsed);
    }
    onParsed?.(slice.length);
    if (i + chunkSize < items.length) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
  }
  return results;
}

export async function parseUncachedFiles(
  uncached: UncachedFileInput[],
  options?: ParallelAnalyzeOptions,
  onParsed?: (newlyParsed: number) => void
): Promise<ParallelParseOutcome> {
  if (uncached.length === 0) {
    return { results: [], usedWorkers: false, workerCount: 0 };
  }

  const shouldTryWorkers =
    options?.forceWorkers === true || uncached.length >= WORKER_FILE_THRESHOLD;
  const workerScriptPath = shouldTryWorkers ? resolveWorkerScriptPath() : null;

  if (!shouldTryWorkers || !workerScriptPath) {
    const results = await parseInlineChunked(uncached, onParsed);
    results.sort((a, b) =>
      a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return { results, usedWorkers: false, workerCount: 0 };
  }

  const cpuCount = Math.max(1, os.cpus().length || 1);
  const maxAllowed = options?.maxWorkers
    ? Math.max(1, Math.min(options.maxWorkers, 8))
    : 8;
  const workerCount = Math.max(
    1,
    Math.min(cpuCount, maxAllowed, Math.ceil(uncached.length / 8))
  );

  const partitions: UncachedFileInput[][] = Array.from(
    { length: workerCount },
    () => []
  );
  for (let i = 0; i < uncached.length; i++) {
    partitions[i % workerCount]!.push(uncached[i]!);
  }
  const nonEmptyPartitions = partitions.filter((p) => p.length > 0);

  try {
    const shaByPath = new Map<string, string>();
    for (const item of uncached) {
      shaByPath.set(item.filePath, item.blobSha);
    }

    const batchOutputs = await Promise.all(
      nonEmptyPartitions.map((part) =>
        runWorkerBatch(
          workerScriptPath,
          part.map((item) => ({
            filePath: item.filePath,
            content: item.content
          })),
          onParsed
        )
      )
    );

    const combined: ParsedFileResult[] = [];
    for (const batchResult of batchOutputs) {
      for (const parsed of batchResult) {
        const blobSha = shaByPath.get(parsed.filePath);
        if (blobSha) {
          setCachedParsedFile(parsed.filePath, blobSha, parsed);
        }
        combined.push(parsed);
      }
    }

    combined.sort((a, b) =>
      a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return {
      results: combined,
      usedWorkers: true,
      workerCount: nonEmptyPartitions.length
    };
  } catch {
    // Graceful fallback in restricted environments where worker threads cannot spawn
    const results = await parseInlineChunked(uncached, onParsed);
    results.sort((a, b) =>
      a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return { results, usedWorkers: false, workerCount: 0 };
  }
}

export async function analyzeIndexedFiles(
  repoPath: string,
  ref: string,
  entries: IndexedSourceFileEntry[],
  options?: ParallelAnalyzeOptions
): Promise<ParallelParseOutcome> {
  if (entries.length === 0) {
    return { results: [], usedWorkers: false, workerCount: 0 };
  }

  const total = entries.length;
  const cachedResults: ParsedFileResult[] = [];
  const missingEntries: IndexedSourceFileEntry[] = [];

  // Each cached file is read from disk: on a large tree that takes seconds, so the loop gives the
  // event loop back every LOOKUP_SLICE_MS and says how far it is.
  let sliceStart = Date.now();
  for (const entry of entries) {
    const cached = getCachedParsedFile(entry.path, entry.blobSha);
    if (cached) {
      cachedResults.push(cached);
    } else {
      missingEntries.push(entry);
    }
    if (Date.now() - sliceStart >= LOOKUP_SLICE_MS) {
      options?.onProgress?.(cachedResults.length, total);
      await new Promise<void>((resolve) => setImmediate(resolve));
      sliceStart = Date.now();
    }
  }

  let done = cachedResults.length;
  options?.onProgress?.(done, total);
  if (missingEntries.length === 0) {
    cachedResults.sort((a, b) =>
      a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return { results: cachedResults, usedWorkers: false, workerCount: 0 };
  }

  const uncachedInputs: UncachedFileInput[] = [];

  if (ref === "WORKING") {
    for (const entry of missingEntries) {
      let content = entry.content;
      if (content === undefined) {
        try {
          const absPath = path.join(repoPath, ...entry.path.split("/"));
          content = fs.readFileSync(absPath, "utf8");
        } catch {
          continue;
        }
      }
      uncachedInputs.push({
        filePath: entry.path,
        blobSha: entry.blobSha,
        content
      });
    }
  } else {
    const shasToFetch = missingEntries
      .filter((e) => e.content === undefined)
      .map((e) => e.blobSha);
    const blobMap = await readGitBlobsBatch(repoPath, shasToFetch);

    for (const entry of missingEntries) {
      const content = entry.content ?? blobMap.get(entry.blobSha);
      if (content !== undefined) {
        uncachedInputs.push({
          filePath: entry.path,
          blobSha: entry.blobSha,
          content
        });
      }
    }
  }

  // Files that could not be read count as done: the count still reaches the total.
  done += missingEntries.length - uncachedInputs.length;
  const onParsed = options?.onProgress
    ? (newlyParsed: number) => {
        done = Math.min(total, done + newlyParsed);
        options.onProgress?.(done, total);
      }
    : undefined;
  const parsedOutcome = await parseUncachedFiles(uncachedInputs, options, onParsed);
  const allResults = [...cachedResults, ...parsedOutcome.results];
  allResults.sort((a, b) =>
    a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
  );

  return {
    results: allResults,
    usedWorkers: parsedOutcome.usedWorkers,
    workerCount: parsedOutcome.workerCount
  };
}

export async function analyzeRepositoryFilesParallel(
  repoPath: string,
  ref = "WORKING",
  options?: ParallelAnalyzeOptions & { onlyPaths?: Set<string> }
): Promise<ParallelParseOutcome & { manifestPaths: string[]; allFilePaths: string[] }> {
  const manifestPaths: string[] = [];
  const entries = await readIndexedSourceTree(repoPath, ref, {
    onlyPaths: options?.onlyPaths,
    manifestPathsOut: manifestPaths
  });
  const outcome = await analyzeIndexedFiles(repoPath, ref, entries, options);
  return {
    ...outcome,
    manifestPaths,
    allFilePaths: entries.map((e) => e.path)
  };
}
