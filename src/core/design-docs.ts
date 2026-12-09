import fs from "node:fs";
import path from "node:path";
import { sameWordFamily, splitWords } from "./architecture-model.js";
import { runCmd } from "./git-utils.js";

/**
 * The repository's own design docs, as evidence for the AI reads: `docs/**` markdown, an
 * architecture or design file at the root, and decision records (ADRs). Docs state what the authors
 * intended; the code says what is true. One small place, so other reads can share it.
 */

const MAX_DOC_FILES = 40;
const MAX_DOC_BYTES = 200_000;
const MAX_DOC_DEPTH = 4;
const ROOT_DOC = /^(architecture|design|system[-_ ]?design|overview)\.md$/i;
const DOC_DIRS = ["docs", "doc", "documentation", "adr", "adrs", "architecture", "design"];
const SKIPPED_DIRS = new Set(["node_modules", ".git", "dist", "build", "out", "media", "images", "img", "assets"]);

/** One section of a design doc: the text under one heading (mermaid blocks included). */
export interface DesignDocSection {
  /** The doc's repository-relative path (evidence only; never named in prose). */
  source: string;
  heading: string;
  text: string;
}

function sectionsOf(source: string, markdown: string): DesignDocSection[] {
  const sections: DesignDocSection[] = [];
  let heading = path.posix.basename(source).replace(/\.mdx?$/i, "");
  let lines: string[] = [];
  let fenced = false;
  const flush = () => {
    const text = lines.join("\n").trim();
    if (text) sections.push({ source, heading, text });
    lines = [];
  };
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const match = !fenced && line.match(/^#{1,4}\s+(.+?)\s*#*\s*$/);
    if (match) {
      flush();
      heading = match[1]!;
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

/** A repository-relative path that is one of the design docs: a doc file at the root, or markdown under a docs folder. */
function isDocPath(rel: string): boolean {
  const parts = rel.split("/");
  if (parts.length === 1) return ROOT_DOC.test(rel);
  if (!DOC_DIRS.includes(parts[0]!.toLowerCase()) || parts.length > MAX_DOC_DEPTH + 2) return false;
  if (parts.slice(0, -1).some((p) => p.startsWith(".") || SKIPPED_DIRS.has(p.toLowerCase()))) return false;
  return /\.mdx?$/i.test(parts[parts.length - 1]!);
}

/**
 * The docs of the working tree, inside the repository only: links and junctions are skipped (they
 * can point anywhere on the machine), and each entry is checked on its own so one unreadable file
 * never hides the rest.
 */
function workingTreeDocs(repoPath: string): Array<{ rel: string; full: string; stamp: string }> {
  let root: string;
  try {
    root = fs.realpathSync(repoPath);
  } catch {
    return [];
  }
  const inside = (full: string): boolean => {
    try {
      const real = fs.realpathSync(full);
      return real === root || real.startsWith(root + path.sep);
    } catch {
      return false;
    }
  };
  const found: Array<{ rel: string; full: string; stamp: string }> = [];
  const visit = (dir: string, depth: number): void => {
    if (depth > MAX_DOC_DEPTH + 1 || found.length >= MAX_DOC_FILES) return;
    let names: string[];
    try {
      names = fs.readdirSync(dir).sort((a, b) => a.localeCompare(b));
    } catch {
      return;
    }
    for (const name of names) {
      if (found.length >= MAX_DOC_FILES) return;
      const full = path.join(dir, name);
      let stat: fs.Stats;
      try {
        stat = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink() || !inside(full)) continue;
      const rel = path.relative(root, full).replace(/\\/g, "/");
      if (stat.isDirectory()) {
        if (depth === 0 ? DOC_DIRS.includes(name.toLowerCase()) : isDocPath(`${rel}/x.md`)) visit(full, depth + 1);
      } else if (stat.isFile() && stat.size <= MAX_DOC_BYTES && isDocPath(rel)) {
        found.push({ rel, full, stamp: `${rel}:${stat.size}:${stat.mtimeMs}` });
      }
    }
  };
  visit(root, 0);
  return found;
}

/** The docs as committed at `revision`: never a symbolic link, never past the size limit. */
async function committedDocs(repoPath: string, revision: string): Promise<DesignDocSection[]> {
  const tree = await runCmd("git", ["ls-tree", "-r", "-l", "--full-tree", revision], repoPath, 10_000);
  if (tree.code !== 0) return [];
  const blobs = tree.stdout
    .split("\n")
    .map((line) => line.match(/^(\d+) blob ([0-9a-f]+)\s+(\d+)\t(.+)$/))
    .filter((m): m is RegExpMatchArray => Boolean(m) && m![1] !== "120000" && Number(m![3]) <= MAX_DOC_BYTES && isDocPath(m![4]!))
    .slice(0, MAX_DOC_FILES);
  const sections: DesignDocSection[] = [];
  for (const [, , object, , rel] of blobs) {
    const blob = await runCmd("git", ["cat-file", "blob", object!], repoPath, 10_000);
    if (blob.code === 0) sections.push(...sectionsOf(rel!, blob.stdout));
  }
  return sections;
}

const cache = new Map<string, { stamp: string; sections: DesignDocSection[] }>();

/**
 * Every section of the repository's design docs, from the same code the map was read from: the
 * working tree (`revision` absent or `WORKING`), or the commit a pull request or branch is read at.
 * Read again only when a doc changes.
 */
export async function readDesignDocs(repoPath: string, revision?: string): Promise<DesignDocSection[]> {
  if (revision && revision !== "WORKING") {
    // Keyed by the commit, never a name that can move (a branch, HEAD).
    const resolved = await runCmd("git", ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`], repoPath, 5_000);
    const commit = resolved.code === 0 ? resolved.stdout.trim() : "";
    if (!commit) return [];
    const key = `${path.resolve(repoPath)}@${commit}`;
    const hit = cache.get(key);
    if (hit) return hit.sections;
    const sections = await committedDocs(repoPath, commit);
    remember(key, { stamp: commit, sections });
    return sections;
  }
  const files = workingTreeDocs(repoPath);
  const stamp = files.map((f) => f.stamp).join("|");
  const key = path.resolve(repoPath);
  const hit = cache.get(key);
  if (hit && hit.stamp === stamp) return hit.sections;
  const sections = files.flatMap(({ rel, full }) => {
    try {
      return sectionsOf(rel, fs.readFileSync(full, "utf8"));
    } catch {
      return [];
    }
  });
  remember(key, { stamp, sections });
  return sections;
}

/** Docs of a few repositories and commits are kept; the oldest goes first. */
const MAX_CACHED_DOC_SETS = 16;

function remember(key: string, value: { stamp: string; sections: DesignDocSection[] }): void {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > MAX_CACHED_DOC_SETS) cache.delete(cache.keys().next().value!);
}

/**
 * The sections that speak about a part of the system: those whose heading and text share the most
 * words with its names (`names`, such as a layer, its parts and its main types), best first.
 */
export function designDocSectionsAbout(
  sections: readonly DesignDocSection[],
  names: readonly string[],
  options: { maxSections?: number; maxChars?: number } = {}
): DesignDocSection[] {
  const { maxSections = 3, maxChars = 900 } = options;
  const terms = new Set(names.flatMap((n) => splitWords(n)).filter((w) => w.length >= 4));
  if (terms.size === 0) return [];
  const scored = sections
    .map((section) => {
      const headingWords = splitWords(section.heading);
      const textWords = splitWords(section.text);
      let score = 0;
      for (const term of terms) {
        if (headingWords.some((w) => sameWordFamily(w, term))) score += 3;
        score += Math.min(3, textWords.filter((w) => sameWordFamily(w, term)).length);
      }
      return { section, score };
    })
    .filter((s) => s.score >= 3)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, maxSections).map(({ section }) => ({
    ...section,
    text: section.text.length > maxChars ? `${section.text.slice(0, maxChars)}\n…` : section.text
  }));
}
