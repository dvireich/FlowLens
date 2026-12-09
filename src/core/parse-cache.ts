import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ParsedFileResult } from "./analyzer/polyglot-parser.js";

export const PARSE_CACHE_VERSION = "v11-new-instance-calls";

const MAX_MEMORY_CACHE_ENTRIES = 4000;
const MAX_WORKING_STAT_ENTRIES = 8000;

export interface ParseCacheStats {
  memoryHits: number;
  diskHits: number;
  misses: number;
}

interface WorkingStatEntry {
  size: number;
  mtimeMs: number;
  blobSha: string;
}

const memoryCache = new Map<string, ParsedFileResult>();
const workingStatCache = new Map<string, WorkingStatEntry>();

const stats: ParseCacheStats = {
  memoryHits: 0,
  diskHits: 0,
  misses: 0
};

function normalizeRelPath(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

function normalizeAbsPath(absPath: string): string {
  const resolved = path.resolve(absPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function getParseCacheDir(): string {
  const home = process.env.MOLECODE_HOME?.trim() || os.homedir();
  return path.join(home, ".molecode", "cache", "parsed-blobs");
}

export function buildParseCacheKeyHash(filePath: string, blobSha: string): string {
  const normPath = normalizeRelPath(filePath);
  return crypto
    .createHash("sha256")
    .update(`${PARSE_CACHE_VERSION}|${normPath}|${blobSha}`)
    .digest("hex");
}

function getDiskCacheFilePath(keyHash: string): string {
  const prefix = keyHash.slice(0, 2);
  return path.join(getParseCacheDir(), prefix, `${keyHash}.json`);
}

function insertIntoMemoryLru(keyHash: string, value: ParsedFileResult): void {
  if (memoryCache.has(keyHash)) {
    memoryCache.delete(keyHash);
  }
  memoryCache.set(keyHash, structuredClone(value));
  while (memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    memoryCache.delete(oldestKey);
  }
}

export function computeGitBlobSha(buf: Buffer): string {
  return crypto
    .createHash("sha1")
    .update(`blob ${buf.byteLength}\0`)
    .update(buf)
    .digest("hex");
}

export function getCachedWorkingFileBlobSha(
  absPath: string,
  size: number,
  mtimeMs: number
): string | null {
  const key = normalizeAbsPath(absPath);
  const existing = workingStatCache.get(key);
  if (!existing) {
    return null;
  }
  if (existing.size === size && existing.mtimeMs === mtimeMs) {
    return existing.blobSha;
  }
  workingStatCache.delete(key);
  return null;
}

export function setCachedWorkingFileBlobSha(
  absPath: string,
  size: number,
  mtimeMs: number,
  blobSha: string
): void {
  const key = normalizeAbsPath(absPath);
  if (workingStatCache.has(key)) {
    workingStatCache.delete(key);
  }
  workingStatCache.set(key, { size, mtimeMs, blobSha });
  while (workingStatCache.size > MAX_WORKING_STAT_ENTRIES) {
    const oldestKey = workingStatCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    workingStatCache.delete(oldestKey);
  }
}

export function hasCachedParsedFile(filePath: string, blobSha: string): boolean {
  const keyHash = buildParseCacheKeyHash(filePath, blobSha);
  if (memoryCache.has(keyHash)) {
    return true;
  }
  try {
    return fs.existsSync(getDiskCacheFilePath(keyHash));
  } catch {
    return false;
  }
}

export function getCachedParsedFile(
  filePath: string,
  blobSha: string
): ParsedFileResult | null {
  const keyHash = buildParseCacheKeyHash(filePath, blobSha);

  const memEntry = memoryCache.get(keyHash);
  if (memEntry) {
    memoryCache.delete(keyHash);
    memoryCache.set(keyHash, memEntry);
    stats.memoryHits += 1;
    return structuredClone(memEntry);
  }

  const diskFile = getDiskCacheFilePath(keyHash);
  try {
    if (fs.existsSync(diskFile)) {
      const raw = fs.readFileSync(diskFile, "utf8");
      const parsed = JSON.parse(raw) as ParsedFileResult;
      if (parsed && typeof parsed.filePath === "string" && Array.isArray(parsed.nodes)) {
        insertIntoMemoryLru(keyHash, parsed);
        stats.diskHits += 1;
        return structuredClone(parsed);
      }
    }
  } catch {
    // Corrupted or transient disk cache entry; treat as cache miss
  }

  stats.misses += 1;
  return null;
}

export function setCachedParsedFile(
  filePath: string,
  blobSha: string,
  result: ParsedFileResult
): void {
  const keyHash = buildParseCacheKeyHash(filePath, blobSha);
  insertIntoMemoryLru(keyHash, result);

  const diskFile = getDiskCacheFilePath(keyHash);
  const dir = path.dirname(diskFile);
  const tmpSuffix = `${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const tmpFile = `${diskFile}.${tmpSuffix}`;

  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(result), "utf8");
    fs.renameSync(tmpFile, diskFile);
  } catch {
    try {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    } catch {
      // Ignore cleanup race
    }
  }
}

export function getParseCacheStats(): ParseCacheStats {
  return {
    memoryHits: stats.memoryHits,
    diskHits: stats.diskHits,
    misses: stats.misses
  };
}

export function resetParseCacheStatsForTests(): void {
  stats.memoryHits = 0;
  stats.diskHits = 0;
  stats.misses = 0;
}

export function clearMemoryParseCache(): void {
  memoryCache.clear();
  workingStatCache.clear();
}

export function clearParseCache(options?: { memoryOnly?: boolean }): void {
  clearMemoryParseCache();
  if (options?.memoryOnly) {
    return;
  }
  try {
    const cacheDir = getParseCacheDir();
    if (fs.existsSync(cacheDir)) {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    }
  } catch {
    // Ignore filesystem lock races on cleanup
  }
}
