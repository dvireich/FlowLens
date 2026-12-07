import path from "node:path";
import {
  type ArchitectureDraftLayer,
  type ArchitectureEvidence,
  ARCHITECTURE_ROOT_ID,
  finalizeArchitecture,
  humanizeName,
  inSentence
} from "./architecture-model.js";
import type { ArchitectureModel } from "./types.js";

/** Objective shape of a good layer tree, shared by the deterministic builder and the AI validator. */
export const ARCHITECTURE_LIMITS = {
  /** The top level is the big picture: 3 to 7 layers. */
  topMinChildren: 3,
  innerMinChildren: 2,
  maxChildren: 7,
  /** The deterministic builder stops splitting at this many files. */
  leafTargetFiles: 8,
  /** A leaf larger than this is not a "small cohesive group" any more. */
  leafMaxFiles: 12,
  maxDepth: 6
} as const;

/** A starting unit for clustering: a folder, a subsystem, or a single loose file. */
interface Seed {
  files: string[];
  /** Set when the seed is a folder or subsystem root. */
  dir?: string;
  label: string;
}

/**
 * How a seed may merge. Authors already drew a boundary around a folder of several files, so two
 * such `anchor`s only merge when the level would otherwise have too many layers. A `foundation` is
 * a shared module many others use and that uses none of them (shared types, constants): it is the
 * bottom of the picture, so it never absorbs the parts that happen to use it.
 */
type SeedRole = "loose" | "anchor" | "foundation";

function classifySeeds(seeds: readonly Seed[], dependencies: Map<string, Set<string>>): SeedRole[] {
  const seedOfFile = new Map<string, number>();
  seeds.forEach((s, i) => s.files.forEach((f) => seedOfFile.set(f, i)));
  const usedBy = seeds.map(() => new Set<number>());
  const uses = seeds.map(() => new Set<number>());
  for (const [from, targets] of dependencies) {
    const a = seedOfFile.get(from);
    if (a === undefined) continue;
    for (const to of targets) {
      const b = seedOfFile.get(to);
      if (b === undefined || a === b) continue;
      uses[a]!.add(b);
      usedBy[b]!.add(a);
    }
  }
  const others = Math.max(1, seeds.length - 1);
  return seeds.map((s, i) => {
    if (uses[i]!.size === 0 && usedBy[i]!.size >= 3 && usedBy[i]!.size / others >= 0.3) return "foundation";
    return s.dir !== undefined && s.files.length >= 2 ? "anchor" : "loose";
  });
}

type Subsystem = ArchitectureEvidence["subsystems"][number];

function isUnder(file: string, dir: string): boolean {
  return dir === "" || file.startsWith(`${dir}/`);
}

function relativeParts(file: string, scopeDir: string): string[] {
  return (scopeDir ? file.slice(scopeDir.length + 1) : file).split("/");
}

/** Skips folders that only wrap one folder, so the scope starts where the code branches out. */
function compressScope(files: readonly string[], scopeDir: string): string {
  let scope = scopeDir;
  for (;;) {
    let shared: string | undefined;
    for (const f of files) {
      const parts = relativeParts(f, scope);
      if (parts.length < 2 || (shared !== undefined && parts[0] !== shared)) return scope;
      shared = parts[0];
    }
    if (shared === undefined) return scope;
    scope = scope ? `${scope}/${shared}` : shared;
  }
}

function commonDir(files: readonly string[]): string {
  return compressScope(files, "");
}

function seedsAt(
  files: readonly string[],
  scopeDir: string,
  subsystems: readonly Subsystem[],
  titleOf: (file: string) => string
): Seed[] {
  const byKey = new Map<string, Seed>();
  for (const f of files) {
    const sub = subsystems.find(
      (s) => s.rootPath !== scopeDir && isUnder(s.rootPath, scopeDir) && isUnder(f, s.rootPath)
    );
    let key: string;
    let seed: Seed;
    if (sub) {
      key = `sub:${sub.rootPath}`;
      seed = { files: [], dir: sub.rootPath, label: sub.name };
    } else {
      const parts = relativeParts(f, scopeDir);
      if (parts.length > 1) {
        const dir = scopeDir ? `${scopeDir}/${parts[0]}` : parts[0]!;
        key = `dir:${dir}`;
        seed = { files: [], dir, label: humanizeName(parts[0]!) };
      } else {
        key = `file:${f}`;
        seed = { files: [], label: titleOf(f) };
      }
    }
    const existing = byKey.get(key) ?? seed;
    existing.files.push(f);
    byKey.set(key, existing);
  }
  return Array.from(byKey.values());
}

/**
 * Opens up a folder that holds almost everything (e.g. `src/` next to a lone script), and opens the
 * largest folder when there are too few seeds to make a picture.
 */
function expandSeeds(
  seeds: Seed[],
  minChildren: number,
  dominantShare: number,
  subsystems: readonly Subsystem[],
  titleOf: (file: string) => string
): Seed[] {
  let current = seeds;
  const total = current.reduce((n, s) => n + s.files.length, 0);
  for (let guard = 0; guard < 8; guard += 1) {
    const sorted = [...current].sort((a, b) => b.files.length - a.files.length);
    const biggest = sorted[0];
    const tooFew = current.length < minChildren;
    const dominant =
      current.length > 1 &&
      biggest?.dir !== undefined &&
      biggest.files.length / total >= dominantShare &&
      biggest.files.length > ARCHITECTURE_LIMITS.leafTargetFiles;
    if (!tooFew && !dominant) break;
    const candidate = sorted.find((s) => s.dir !== undefined && s.files.length > 1);
    if (!candidate) break;
    const inner = seedsAt(candidate.files, compressScope(candidate.files, candidate.dir!), subsystems, titleOf);
    if (inner.length < 2) break;
    current = current.filter((s) => s !== candidate).concat(inner);
  }
  return current;
}

/**
 * Greedy modularity clustering (Clauset-Newman-Moore) over seeds: merges the pair whose merge most
 * increases modularity while that helps, the pair is allowed by the seed roles, and more than
 * `minCount` groups remain; past that it keeps merging only while more than `maxCount` remain.
 */
function clusterSeeds(
  seeds: readonly Seed[],
  roles: readonly SeedRole[],
  dependencies: Map<string, Set<string>>,
  minCount: number,
  maxCount: number
): Seed[][] {
  const n = seeds.length;
  const seedOfFile = new Map<string, number>();
  seeds.forEach((s, i) => s.files.forEach((f) => seedOfFile.set(f, i)));
  const adjacency = Array.from({ length: n }, () => new Map<number, number>());
  const internal = new Array<number>(n).fill(0);
  for (const [from, targets] of dependencies) {
    const a = seedOfFile.get(from);
    if (a === undefined) continue;
    for (const to of targets) {
      const b = seedOfFile.get(to);
      if (b === undefined) continue;
      if (a === b) {
        internal[a] += 1;
      } else {
        adjacency[a]!.set(b, (adjacency[a]!.get(b) ?? 0) + 1);
        adjacency[b]!.set(a, (adjacency[b]!.get(a) ?? 0) + 1);
      }
    }
  }
  const degree = internal.map((w, i) => 2 * w + Array.from(adjacency[i]!.values()).reduce((x, y) => x + y, 0));
  const twoM = degree.reduce((x, y) => x + y, 0);
  const members: number[][] = seeds.map((_, i) => [i]);
  const size = seeds.map((s) => s.files.length);
  const dirOf = seeds.map((s) => s.dir ?? path.posix.dirname(s.files[0] ?? ""));
  const active = new Set<number>(seeds.map((_, i) => i));
  const hasAnchor = roles.map((r) => r === "anchor");
  const closed = roles.map((r) => r === "foundation");
  const mayMergeFreely = (i: number, j: number): boolean =>
    !closed[i] && !closed[j] && !(hasAnchor[i] && hasAnchor[j]);

  // Directed view, so merges keep dependencies pointing one way between layers.
  const uses = seeds.map(() => new Set<number>());
  const usedBy = seeds.map(() => new Set<number>());
  for (const [from, targets] of dependencies) {
    const a = seedOfFile.get(from);
    if (a === undefined) continue;
    for (const to of targets) {
      const b = seedOfFile.get(to);
      if (b === undefined || a === b) continue;
      uses[a]!.add(b);
      usedBy[b]!.add(a);
    }
  }
  /** True when merging i and j would make the merged layer and some other layer call each other. */
  const createsTwoWayDependency = (i: number, j: number): boolean => {
    for (const k of new Set([...uses[i]!, ...uses[j]!])) {
      if (k === i || k === j) continue;
      const kUsesMerged = usedBy[i]!.has(k) || usedBy[j]!.has(k);
      const alreadyTwoWay =
        (uses[i]!.has(k) && usedBy[i]!.has(k)) || (uses[j]!.has(k) && usedBy[j]!.has(k));
      if (kUsesMerged && !alreadyTwoWay) return true;
    }
    return false;
  };

  const better = (
    cand: { i: number; j: number; gain: number },
    best: { i: number; j: number; gain: number } | null
  ): boolean => {
    if (!best) return true;
    if (Math.abs(cand.gain - best.gain) > 1e-12) return cand.gain > best.gain;
    return size[cand.i]! + size[cand.j]! < size[best.i]! + size[best.j]!;
  };

  while (active.size > minCount) {
    const forced = active.size > maxCount;
    const findBest = (respectRules: boolean): { i: number; j: number; gain: number } | null => {
      let found: { i: number; j: number; gain: number } | null = null;
      for (const i of active) {
        for (const [j, w] of adjacency[i]!) {
          if (j <= i || (respectRules && !mayMergeFreely(i, j))) continue;
          const gain = 2 * (w / twoM - (degree[i]! / twoM) * (degree[j]! / twoM));
          const cand = { i, j, gain };
          if (better(cand, found) && (!respectRules || !createsTwoWayDependency(i, j))) found = cand;
        }
      }
      return found;
    };
    let best = findBest(true);
    if (forced && !best) best = findBest(false);
    if (forced && (!best || best.gain <= 0)) {
      // Unconnected groups gain nothing either way; fold the smallest into its folder neighbour.
      const isolated = Array.from(active)
        .filter((i) => degree[i] === 0)
        .sort((a, b) => size[a]! - size[b]!)[0];
      if (isolated !== undefined) {
        const partner = Array.from(active)
          .filter((j) => j !== isolated)
          .sort(
            (a, b) =>
              Number(dirOf[b] === dirOf[isolated]) - Number(dirOf[a] === dirOf[isolated]) ||
              size[a]! - size[b]!
          )[0]!;
        best = { i: Math.min(isolated, partner), j: Math.max(isolated, partner), gain: 0 };
      }
    }
    if (!best) {
      if (active.size <= maxCount) break;
      const [a, b] = Array.from(active).sort((x, y) => size[x]! - size[y]!);
      best = { i: Math.min(a!, b!), j: Math.max(a!, b!), gain: 0 };
    }
    if (best.gain <= 1e-12 && active.size <= maxCount) break;

    const { i, j } = best;
    members[i] = members[i]!.concat(members[j]!);
    size[i] = size[i]! + size[j]!;
    degree[i] = degree[i]! + degree[j]!;
    hasAnchor[i] = hasAnchor[i]! || hasAnchor[j]! || closed[i]! || closed[j]!;
    closed[i] = false;
    for (const [l, w] of adjacency[j]!) {
      adjacency[l]!.delete(j);
      if (l === i) continue;
      adjacency[i]!.set(l, (adjacency[i]!.get(l) ?? 0) + w);
      adjacency[l]!.set(i, (adjacency[l]!.get(i) ?? 0) + w);
    }
    adjacency[i]!.delete(j);
    adjacency[j]!.clear();
    for (const k of uses[j]!) {
      usedBy[k]!.delete(j);
      if (k !== i) {
        uses[i]!.add(k);
        usedBy[k]!.add(i);
      }
    }
    for (const k of usedBy[j]!) {
      uses[k]!.delete(j);
      if (k !== i) {
        usedBy[i]!.add(k);
        uses[k]!.add(i);
      }
    }
    uses[i]!.delete(j);
    usedBy[i]!.delete(j);
    uses[j]!.clear();
    usedBy[j]!.clear();
    active.delete(j);
  }

  return Array.from(active)
    .sort((a, b) => a - b)
    .map((i) => members[i]!.map((s) => seeds[s]!));
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "layer"
  );
}

interface Group {
  files: string[];
  seeds: Seed[];
}

/**
 * Files ordered by how much they organise the group: a file that uses many of its neighbours
 * (an engine, an app shell) represents the group better than a shared file they all use.
 */
function rankByCentrality(files: readonly string[], dependencies: Map<string, Set<string>>): string[] {
  const inGroup = new Set(files);
  const score = new Map<string, number>(files.map((f) => [f, 0]));
  for (const f of files) {
    for (const g of dependencies.get(f) ?? []) {
      if (!inGroup.has(g)) continue;
      score.set(f, score.get(f)! + 2);
      score.set(g, score.get(g)! + 1);
    }
  }
  return [...files].sort((a, b) => score.get(b)! - score.get(a)! || (a < b ? -1 : 1));
}

function nameGroups(
  groups: readonly Group[],
  dependencies: Map<string, Set<string>>,
  titleOf: (file: string) => string,
  triggerOf: (file: string) => string | undefined,
  ancestorNames: ReadonlySet<string>
): string[] {
  const candidates = groups.map((g) => {
    const largest = [...g.seeds].sort((a, b) => b.files.length - a.files.length)[0]!;
    const central = rankByCentrality(g.files, dependencies).map(titleOf);
    const folderName =
      largest.dir !== undefined && largest.files.length * 2 >= g.files.length ? largest.label : undefined;
    const triggers = g.files.map(triggerOf).filter((t): t is string => Boolean(t));
    // Several different ways in (a CLI, an HTTP server, an MCP tool) side by side are the entry layer.
    const entryName =
      new Set(triggers).size >= 2 && triggers.length / g.files.length >= 0.4 ? "Entry points" : undefined;
    const ordered = [entryName, folderName, ...central].filter(
      (n): n is string => Boolean(n) && !ancestorNames.has(n!)
    );
    return { primary: ordered[0] ?? central[0]!, alternates: ordered.slice(1) };
  });
  const names = candidates.map((c) => c.primary);
  for (let i = 0; i < names.length; i += 1) {
    if (names.filter((n) => n === names[i]).length < 2) continue;
    const extra = candidates[i]!.alternates.find((a) => a !== names[i] && !names.includes(`${names[i]} & ${inSentence(a)}`));
    names[i] = extra ? `${names[i]} & ${inSentence(extra)}` : `${names[i]} ${i + 1}`;
  }
  return names;
}

function joinLayerNames(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

/** Siblings ordered top-down: layers that start the work first, foundations last. */
function orderTopDown(dependsOn: boolean[][], sizes: number[]): number[] {
  const n = sizes.length;
  const reach = dependsOn.map((row) => [...row]);
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        if (reach[i]![k] && reach[k]![j]) reach[i]![j] = true;
      }
    }
  }
  const rank = new Array<number>(n).fill(0);
  for (let pass = 0; pass < n; pass += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        if (i !== j && dependsOn[i]![j] && !reach[j]![i]) rank[j] = Math.max(rank[j]!, rank[i]! + 1);
      }
    }
  }
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => rank[a]! - rank[b]! || sizes[b]! - sizes[a]!);
}

function describePurpose(
  name: string,
  callers: string[],
  callees: string[],
  singleFileDoc: string | undefined
): string {
  if (singleFileDoc) return singleFileDoc;
  const mutual = callers.filter((c) => callees.includes(c));
  const onlyCallers = callers.filter((c) => !mutual.includes(c));
  const onlyCallees = callees.filter((c) => !mutual.includes(c));
  if (mutual.length === 0 && onlyCallers.length === 0 && onlyCallees.length > 0) {
    return `Starts the work here and hands it to ${joinLayerNames(onlyCallees)}.`;
  }
  if (mutual.length === 0 && onlyCallees.length === 0 && onlyCallers.length > 0) {
    return `The groundwork ${joinLayerNames(onlyCallers)} ${onlyCallers.length === 1 ? "relies" : "rely"} on.`;
  }
  const clauses: string[] = [];
  if (mutual.length > 0) clauses.push(`works hand in hand with ${joinLayerNames(mutual)}`);
  if (onlyCallers.length > 0) clauses.push(`serves ${joinLayerNames(onlyCallers)}`);
  if (onlyCallees.length > 0) clauses.push(`builds on ${joinLayerNames(onlyCallees)}`);
  if (clauses.length === 0) return `${name} stands on its own; nothing else at this level depends on it.`;
  const sentence = clauses.length === 1 ? clauses[0]! : `${clauses.slice(0, -1).join(", ")} and ${clauses[clauses.length - 1]}`;
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

class DeterministicArchitectureBuilder {
  private readonly titleByPath: Map<string, string>;
  private readonly docByPath: Map<string, string>;
  private readonly triggerByPath: Map<string, string>;

  constructor(private readonly evidence: ArchitectureEvidence) {
    this.titleByPath = new Map(evidence.modules.map((m) => [m.path, m.title]));
    this.docByPath = new Map(
      evidence.modules.filter((m) => m.doc).map((m) => [m.path, m.doc!])
    );
    this.triggerByPath = new Map(
      evidence.modules.filter((m) => m.triggerKind).map((m) => [m.path, m.triggerKind!])
    );
  }

  private readonly titleOf = (file: string): string => this.titleByPath.get(file) ?? file;
  private readonly triggerOf = (file: string): string | undefined => this.triggerByPath.get(file);

  build(): ArchitectureDraftLayer[] {
    const files = this.evidence.modules.map((m) => m.path);
    if (files.length === 0) return [];
    return this.buildLevel(files, compressScope(files, ""), 0, undefined, new Set());
  }

  private buildLevel(
    files: string[],
    scopeDir: string,
    depth: number,
    parentId: string | undefined,
    ancestorNames: ReadonlySet<string>
  ): ArchitectureDraftLayer[] {
    const minChildren = depth === 0 ? ARCHITECTURE_LIMITS.topMinChildren : ARCHITECTURE_LIMITS.innerMinChildren;
    // Below the top, a folder that is most of the group is what the group is: open it up.
    const dominantShare = depth === 0 ? 0.7 : 0.6;
    const seeds = expandSeeds(
      seedsAt(files, scopeDir, this.evidence.subsystems, this.titleOf),
      minChildren,
      dominantShare,
      this.evidence.subsystems,
      this.titleOf
    );
    const clusters = clusterSeeds(
      seeds,
      classifySeeds(seeds, this.evidence.dependencies),
      this.evidence.dependencies,
      Math.min(ARCHITECTURE_LIMITS.topMinChildren, seeds.length),
      ARCHITECTURE_LIMITS.maxChildren
    );
    const groups: Group[] = clusters.map((c) => ({ seeds: c, files: c.flatMap((s) => s.files).sort() }));
    if (groups.length < 2 && depth > 0) return [];

    const names = nameGroups(groups, this.evidence.dependencies, this.titleOf, this.triggerOf, ancestorNames);
    const fileSets = groups.map((g) => new Set(g.files));
    const dependsOn = groups.map((g, i) =>
      fileSets.map((target, j) => i !== j && g.files.some((f) => Array.from(this.evidence.dependencies.get(f) ?? []).some((t) => target.has(t))))
    );
    const order = orderTopDown(dependsOn, groups.map((g) => g.files.length));

    const usedIds = new Set<string>();
    return order.map((i) => {
      const group = groups[i]!;
      const name = names[i]!;
      let id = parentId ? `${parentId}.${slugify(name)}` : slugify(name);
      if (id === ARCHITECTURE_ROOT_ID) id = `${id}-layer`;
      while (usedIds.has(id)) id = `${id}-${i + 1}`;
      usedIds.add(id);

      const callers = order.filter((j) => dependsOn[j]![i]).map((j) => names[j]!);
      const callees = order.filter((j) => dependsOn[i]![j]).map((j) => names[j]!);
      const singleDoc = group.files.length === 1 ? this.docByPath.get(group.files[0]!) : undefined;
      const purpose = describePurpose(name, callers, callees, singleDoc);

      const canSplit =
        group.files.length > ARCHITECTURE_LIMITS.leafTargetFiles && depth + 1 < ARCHITECTURE_LIMITS.maxDepth;
      const children = canSplit
        ? this.buildLevel(group.files, commonDir(group.files), depth + 1, id, new Set([...ancestorNames, name]))
        : [];
      return children.length >= 2
        ? { id, name, purpose, children }
        : { id, name, purpose, units: group.files };
    });
  }
}

/** The layer tree drafted from folders, subsystems and the dependency graph alone (units are files). */
export function buildDeterministicArchitectureDraft(evidence: ArchitectureEvidence): ArchitectureDraftLayer[] {
  return new DeterministicArchitectureBuilder(evidence).build();
}

/** The fallback model used immediately and whenever no AI is available. */
export function buildDeterministicArchitecture(evidence: ArchitectureEvidence): ArchitectureModel {
  const unitFiles = new Map(evidence.modules.map((m) => [m.path, [m.path]]));
  return finalizeArchitecture(buildDeterministicArchitectureDraft(evidence), evidence, unitFiles, "deterministic");
}
