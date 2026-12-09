import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DesignDelta, DesignDraft, DraftScope } from "./types.js";

/**
 * The design draft lives in MoleCode's own folder (`~/.molecode/drafts`), one file per repository,
 * never inside the checkout: a draft becomes an agent's instructions, so only drafts MoleCode wrote
 * itself are ever read back, and nothing in a cloned repository can plant one.
 */
export function designDraftDir(): string {
  const home = process.env.MOLECODE_HOME?.trim() || os.homedir();
  return path.join(home, ".molecode", "drafts");
}

/** A repository's identity: its real path as the file system spells it (8.3 names and links resolved). */
function repoKey(repoPath: string): string {
  try {
    return fs.realpathSync.native(path.resolve(repoPath));
  } catch {
    // A repository that is gone still has a name to look its draft up by.
    return path.resolve(repoPath);
  }
}

/** One file per repository, named by a hash of its identity. */
export function designDraftFile(repoPath: string): string {
  const hash = crypto.createHash("sha256").update(repoKey(repoPath)).digest("hex").slice(0, 32);
  return path.join(designDraftDir(), `${hash}.json`);
}

const KNOWN_OPS = new Set<string>([
  "add-layer",
  "split-layer",
  "merge-layers",
  "rename-layer",
  "move-module",
  "remove-layer",
  "add-call",
  "remove-call",
  "change-behaviour"
]);
const SCOPE_KINDS = new Set<DraftScope["kind"]>(["level", "layer", "module", "call"]);

function isDelta(value: unknown): value is DesignDelta {
  const op = (value as { op?: unknown } | null)?.op;
  return typeof op === "string" && KNOWN_OPS.has(op);
}

/** Earlier revisions Undo can trust: drafts themselves, one level deep (no history of their own). */
function withUsableHistory(draft: DesignDraft): DesignDraft {
  if (!draft.history) return withEarlierParts(draft);
  const history = draft.history.filter((h) => isDraft(h) && h.history === undefined).map(withEarlierParts);
  return { ...withEarlierParts(draft), history };
}

/** A draft saved with the parts kept out earlier as a bare list of ids reads them as the parts they are. */
function withEarlierParts(draft: DesignDraft): DesignDraft {
  const { keptOut, ...rest } = draft as DesignDraft & { keptOut?: string[] };
  if (!keptOut?.length) return rest;
  const named = new Set((rest.alsoAffects ?? []).map((a) => a.layerId));
  const earlier = keptOut.filter((id) => !named.has(id)).map((layerId) => ({ layerId, why: "", earlier: true }));
  return { ...rest, alsoAffects: [...(rest.alsoAffects ?? []), ...earlier] };
}

const isStrings = (list: unknown): boolean => list === undefined || (Array.isArray(list) && list.every((x) => typeof x === "string"));


/** A file this MoleCode can read in full; anything else (half-written, from a newer version) is left alone. */
function isDraft(value: unknown): value is DesignDraft {
  const d = value as Partial<DesignDraft> | null;
  return Boolean(
    d &&
      typeof d.id === "string" &&
      typeof d.levelId === "string" &&
      typeof d.understood === "string" &&
      typeof d.updatedAt === "string" &&
      (d.source === "ai" || d.source === "words") &&
      d.scope &&
      SCOPE_KINDS.has(d.scope.kind) &&
      Array.isArray(d.intents) &&
      d.intents.every((i) => typeof i === "string") &&
      Array.isArray(d.edits) &&
      d.edits.every(
        (e) => e && typeof e.id === "string" && typeof e.summary === "string" && Array.isArray(e.affectedFiles) && isDelta(e.delta)
      ) &&
      (d.baseCommit === undefined || typeof d.baseCommit === "string") &&
      (d.mapPrint === undefined || typeof d.mapPrint === "string") &&
      (d.dropped === undefined ||
        (Array.isArray(d.dropped) && d.dropped.every((x) => x && typeof x.summary === "string" && isDelta(x.delta)))) &&
      // Earlier revisions are checked one by one when read (withUsableHistory): a bad one costs only itself.
      (d.history === undefined || Array.isArray(d.history)) &&
      (d.alsoAffects === undefined ||
        (Array.isArray(d.alsoAffects) &&
          d.alsoAffects.every((a) => a && typeof a.layerId === "string" && typeof a.why === "string" && (a.included === undefined || typeof a.included === "boolean") && (a.includedPrint === undefined || typeof a.includedPrint === "string") && (a.earlier === undefined || typeof a.earlier === "boolean") && (a.guard === undefined || (typeof a.guard.name === "string" && Array.isArray(a.guard.files) && isStrings(a.guard.files) && isStrings(a.guard.dirs)))))) &&
      [(d as { keptOut?: unknown }).keptOut, d.askedAgain, d.lostHandEdits].every(isStrings)
  );
}

/** Which repository a stored draft belongs to, so a hash collision can never cross repositories. */
interface StoredDraft {
  repoPath: string;
  draft: DesignDraft;
}

export function loadDesignDraft(repoPath: string): DesignDraft | undefined {
  try {
    const stored = JSON.parse(fs.readFileSync(designDraftFile(repoPath), "utf8")) as Partial<StoredDraft>;
    return stored && stored.repoPath === repoKey(repoPath) && isDraft(stored.draft) ? withUsableHistory(stored.draft) : undefined;
  } catch {
    return undefined;
  }
}

export function saveDesignDraft(repoPath: string, draft: DesignDraft): void {
  const file = designDraftFile(repoPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const { stale: _stale, ...rest } = draft;
  const stored: StoredDraft = { repoPath: repoKey(repoPath), draft: rest };
  // A fresh, unguessable temp file opened exclusively, then renamed over the draft: a reader never
  // sees half a file, and nothing already at the temp path is followed or overwritten.
  const tmp = `${file}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const fd = fs.openSync(tmp, "wx", 0o600);
  try {
    try {
      fs.writeFileSync(fd, `${JSON.stringify(stored, null, 2)}\n`);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

/** Throws when the draft cannot be removed, so a discarded draft never quietly comes back. */
export function deleteDesignDraft(repoPath: string): void {
  fs.rmSync(designDraftFile(repoPath), { force: true });
}