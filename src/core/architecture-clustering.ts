import path from "node:path";
import {
  type ArchitectureDraftLayer,
  type ArchitectureEvidence,
  type ArchitectureModuleEvidence,
  ARCHITECTURE_ROOT_ID,
  ENTRY_KIND_LABELS,
  EXTERNAL_SYSTEM_LABELS,
  finalizeArchitecture,
  humanizeName,
  inSentence,
  sameWordFamily,
  splitWords,
  TOOLING_LAYER_ID
} from "./architecture-model.js";
import type { ArchitectureModel, ExternalServiceKind, TriggerKind } from "./types.js";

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

function joinLayerNames(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

function joinPlain(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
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

/** Ways in that make a layer an integration surface (a screen is the UI's, an orchestrator is internal). */
const INTEGRATION_ENTRY_KINDS: ReadonlySet<TriggerKind> = new Set([
  "cli_command",
  "http_route",
  "mcp_tool",
  "event_consumer",
  "scheduled_job"
]);

const GENERIC_TRANSPORTS: ReadonlySet<ExternalServiceKind> = new Set(["http-api", "filesystem"]);

/** Singular form of an outside system's label, for "<system> access" names. */
function systemNoun(kind: ExternalServiceKind): string {
  return EXTERNAL_SYSTEM_LABELS[kind].replace(/s$/, "");
}

/**
 * Names layers by what they do, from evidence the code gives: the ways in it offers, whether it
 * draws the screen, the outside systems it talks to, and otherwise the words that set its modules
 * apart from their siblings (taken from file, type and function names).
 */
class ResponsibilityNamer {
  private readonly moduleByPath: Map<string, ArchitectureModuleEvidence>;
  private readonly wordsByPath = new Map<string, Map<string, number>>();
  /** How many modules use each word: words most modules use (get, build) say nothing. */
  private readonly moduleFrequency = new Map<string, number>();
  private readonly surfaceForms = new Map<string, Map<string, number>>();
  /** How many action names across the repository start with each word. */
  private readonly leadingWordCount = new Map<string, number>();

  constructor(private readonly evidence: ArchitectureEvidence) {
    this.moduleByPath = new Map(evidence.modules.map((m) => [m.path, m]));
    for (const m of evidence.modules) {
      const weights = new Map<string, number>();
      const add = (text: string, weight: number): void => {
        for (const w of splitWords(text)) {
          if (w.length < 3) continue;
          const key = this.familyKey(w);
          weights.set(key, (weights.get(key) ?? 0) + weight);
          const forms = this.surfaceForms.get(key) ?? new Map<string, number>();
          forms.set(w, (forms.get(w) ?? 0) + weight);
          this.surfaceForms.set(key, forms);
        }
      };
      for (const action of m.actions) {
        const lead = splitWords(action.name)[0];
        if (lead) this.leadingWordCount.set(lead, (this.leadingWordCount.get(lead) ?? 0) + 1);
      }
      add(m.title, 3);
      m.symbols.forEach((s) => add(s, 2));
      m.operations.forEach((o) => add(o, 0.5));
      if (m.doc) add(m.doc, 0.5);
      this.wordsByPath.set(m.path, weights);
      for (const key of weights.keys()) this.moduleFrequency.set(key, (this.moduleFrequency.get(key) ?? 0) + 1);
    }
  }

  private familyKey(word: string): string {
    return word.length > 5 ? word.slice(0, 5) : word;
  }

  private surfaceOf(key: string): string {
    const forms = Array.from(this.surfaceForms.get(key)?.entries() ?? []);
    return forms.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0] ?? key;
  }

  /** Words that set each group apart from its siblings, best first. */
  private distinctiveTerms(
    groups: readonly string[][],
    excluded: ReadonlySet<string>,
    dependencies: Map<string, Set<string>>
  ): Array<Array<[string, number]>> {
    const total = Math.max(1, this.evidence.modules.length);
    const perGroup = groups.map((files) => {
      // The modules a group is organised around say most about what it is for.
      const [mostCentral, nextCentral] = rankByCentrality(files, dependencies);
      const tf = new Map<string, number>();
      for (const f of files) {
        const boost = files.length <= 2 ? 1 : f === mostCentral ? 3 : f === nextCentral ? 2 : 1;
        for (const [k, w] of this.wordsByPath.get(f) ?? []) tf.set(k, (tf.get(k) ?? 0) + w * boost);
      }
      return tf;
    });
    return perGroup.map((tf, i) => {
      const scored: Array<[string, number]> = [];
      for (const [key, weight] of tf) {
        if (excluded.has(key)) continue;
        const siblingsWithIt = perGroup.filter((other) => other.has(key)).length;
        const repoWide = Math.log(total / (this.moduleFrequency.get(key) ?? 1));
        const amongSiblings = Math.log(1 + groups.length / siblingsWithIt);
        const spread = groups[i]!.filter((f) => this.wordsByPath.get(f)?.has(key)).length;
        scored.push([key, weight * repoWide * amongSiblings * Math.sqrt(spread)]);
      }
      return scored.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    });
  }

  nameAll(
    groups: readonly string[][],
    ancestorNames: ReadonlySet<string>,
    dependencies: Map<string, Set<string>>
  ): string[] {
    const excluded = new Set(Array.from(ancestorNames).flatMap((n) => splitWords(n)).map((w) => this.familyKey(w)));
    const scoredTerms = this.distinctiveTerms(groups, excluded, dependencies);
    const terms = scoredTerms.map((list) => list.map(([k]) => k));
    const mods = groups.map((files) => files.map((f) => this.moduleByPath.get(f)).filter((m): m is ArchitectureModuleEvidence => Boolean(m)));
    const presentationShare = mods.map((ms) => ms.filter((m) => m.presentation).length / Math.max(1, ms.length));
    const allPresentation = presentationShare.every((s) => s >= 0.6);

    const names = mods.map((ms, i) => {
      const entryLabels = new Map<string, number>();
      for (const m of ms) {
        if (m.triggerKind && INTEGRATION_ENTRY_KINDS.has(m.triggerKind)) {
          const label = ENTRY_KIND_LABELS[m.triggerKind];
          entryLabels.set(label, (entryLabels.get(label) ?? 0) + 1);
        }
      }
      const entryCount = Array.from(entryLabels.values()).reduce((a, b) => a + b, 0);
      if (entryLabels.size >= 2 && entryCount / ms.length >= 0.4) {
        const labels = Array.from(entryLabels.entries()).sort((a, b) => b[1] - a[1]).map(([l]) => l);
        const full = `Integrations (${labels.join(", ")})`;
        return full.length <= 40 ? full : "Integrations";
      }
      const [best, runnerUp] = scoredTerms[i]!;
      const first = best ? this.surfaceOf(best[0]) : undefined;
      const second = best && runnerUp && runnerUp[1] >= 0.6 * best[1] ? this.surfaceOf(runnerUp[0]) : undefined;
      const phrase = first && second ? this.phraseFromTitle(ms, first, second) : undefined;
      if (presentationShare[i]! >= 0.6 && !allPresentation) {
        // A UI is named after the main screen it is organised around.
        const mainScreen = rankByCentrality(ms.filter((m) => m.drawsScreen).map((m) => m.path), dependencies)
          .map((p) => this.moduleByPath.get(p)!.title.split(" "))
          .find((words) => words.length >= 2);
        if (mainScreen) return `${capitalize(mainScreen.slice(0, 2).join(" ").toLowerCase())} UI`;
        return phrase ? `${capitalize(phrase.span)} UI` : first ? `${capitalize(first)} UI` : "User interface";
      }
      const systems = new Map<ExternalServiceKind, number>();
      for (const m of ms) {
        for (const k of m.externalSystems) if (k !== "filesystem") systems.set(k, (systems.get(k) ?? 0) + 1);
      }
      const touching = ms.filter((m) => m.externalSystems.some((k) => k !== "filesystem")).length;
      if (systems.size > 0 && touching / ms.length >= 0.5) {
        // A generic transport only names a layer when nothing more specific is touched.
        const specific = Array.from(systems.entries()).filter(([k]) => !GENERIC_TRANSPORTS.has(k));
        const ranked = (specific.length > 0 ? specific : Array.from(systems.entries())).sort((a, b) => b[1] - a[1]);
        const top = ranked.filter(([, n]) => n * 2 >= ranked[0]![1]).slice(0, 2).map(([k]) => systemNoun(k));
        return `${capitalize(top.join(" & "))} access`;
      }
      if (ms.length === 1) return ms[0]!.title;
      const orchestrator = ms.find((m) => m.triggerKind === "orchestrator");
      if (orchestrator && first && ms.length >= 3) {
        const own = orchestrator.title.toLowerCase();
        return own.split(" ").some((w) => sameWordFamily(w, first)) ? capitalize(own) : `${capitalize(first)} ${own}`;
      }
      if (phrase) return capitalize(ms.length <= 3 && phrase.title.split(" ").length <= 3 ? phrase.title : phrase.span);
      if (!first) return "Shared parts";
      return second ? `${capitalize(first)} & ${second}` : capitalize(first);
    });

    for (let i = 0; i < names.length; i += 1) {
      if (names.filter((n) => n === names[i]).length < 2) continue;
      const extra = terms[i]!.map((k) => this.surfaceOf(k)).find((t) => !names[i]!.toLowerCase().includes(t));
      names[i] = extra ? `${names[i]}: ${extra}` : `${names[i]} ${i + 1}`;
    }
    return names.map((n) => (n.length > 40 ? `${n.slice(0, 39).trimEnd()}…` : n));
  }

  /** When both words come from one module's name ("world map canvas"), that name says it better. */
  private phraseFromTitle(
    modules: readonly ArchitectureModuleEvidence[],
    first: string,
    second: string
  ): { title: string; span: string } | undefined {
    for (const m of modules) {
      const words = m.title.toLowerCase().split(" ");
      const a = words.findIndex((w) => sameWordFamily(w, first));
      const b = words.findIndex((w) => sameWordFamily(w, second));
      if (a < 0 || b < 0) continue;
      return { title: m.title.toLowerCase(), span: words.slice(Math.min(a, b), Math.max(a, b) + 1).join(" ") };
    }
    return undefined;
  }

  /**
   * What a group does, as `[verb, ...object words]` phrases best first: at most one per module, led
   * by the functions other parts call (from outside the group first), with rarer words breaking ties.
   * A leading word counts as a verb when it starts several action names across the repository.
   */
  private distinctiveActions(modules: readonly ArchitectureModuleEvidence[], dependencies: Map<string, Set<string>>): string[][] {
    const total = Math.max(1, this.evidence.modules.length);
    const group = new Set(modules.map((m) => m.path));
    const central = rankByCentrality(modules.map((m) => m.path), dependencies);
    const rankOf = new Map(central.map((p, i) => [p, i]));
    const best: Array<{ words: string[]; score: number }> = [];
    for (const m of modules) {
      let top: { words: string[]; score: number } | undefined;
      for (const action of m.actions) {
        const words = splitWords(action.name);
        if (words.length < 2 || !this.isVerb(words[0]!)) continue;
        const outside = action.callerFiles.filter((f) => !group.has(f)).length;
        const inside = action.callerFiles.length - outside;
        const rarity = words.reduce((sum, w) => sum + Math.log(total / (this.moduleFrequency.get(this.familyKey(w)) ?? 1)), 0);
        const score = outside * 10 + inside * 3 + rarity / words.length + 1 / (1 + (rankOf.get(m.path) ?? 0));
        if (!top || score > top.score) top = { words, score };
      }
      if (top) best.push(top);
    }
    const seenVerbs = new Set<string>();
    return best
      .sort((a, b) => b.score - a.score || a.words.join(" ").localeCompare(b.words.join(" ")))
      .filter((s) => (seenVerbs.has(s.words[0]!) ? false : (seenVerbs.add(s.words[0]!), true)))
      .map((s) => s.words);
  }

  private isVerb(word: string): boolean {
    return word.length >= 3 && (this.leadingWordCount.get(word) ?? 0) >= 2;
  }
  /**
   * One sentence saying what the layer does for someone, from what its modules show: the ways in it
   * offers, the screens it draws, the outside systems it talks to, or what its functions do.
   */
  describe(files: readonly string[], dependencies: Map<string, Set<string>>): string {
    const all = files.map((f) => this.moduleByPath.get(f)).filter((m): m is ArchitectureModuleEvidence => Boolean(m));
    const ms = all.some((m) => !m.sharedKernel) ? all.filter((m) => !m.sharedKernel) : all;
    const repo = this.evidence.repoName;
    // A doc speaks for the whole module only when the module is that one documented part.
    const docs = ms.filter((m) => m.nodeIds.length === 1).map((m) => m.doc).filter((d): d is string => Boolean(d));
    if (ms.length === 1 && docs[0]) return docs[0];

    const audiences = integrationAudiences(ms);
    if (audiences.length > 0) return `Lets you use ${repo} from ${joinPlain(audiences)}.`;

    const actions = this.distinctiveActions(ms, dependencies);
    const doing = actions.slice(0, 3).map(([verb, ...rest]) => `${thirdPerson(verb!)} the ${rest.join(" ")}`);
    const screens = ms.filter((m) => m.drawsScreen);
    if (ms.length === 1 && screens.length === 1) {
      // A single screen that assembles others is best described by what it puts together.
      const parts = Array.from(dependencies.get(ms[0]!.path) ?? [])
        .map((p) => this.moduleByPath.get(p))
        .filter((m): m is ArchitectureModuleEvidence => Boolean(m?.drawsScreen))
        .map((m) => `the ${inSentence(m.title)}`);
      if (parts.length >= 2) {
        const named = parts.slice(0, 3);
        const more = parts.length - named.length;
        return `Puts the ${inSentence(ms[0]!.title)} together from ${named.join(", ")}${more > 0 ? ` and ${more} more ${more === 1 ? "part" : "parts"}` : ""}.`;
      }
    }
    if (screens.length / Math.max(1, ms.length) >= 0.5) {
      const parts = rankByCentrality(screens.map((m) => m.path), dependencies)
        .slice(0, 3)
        .map((p) => `the ${inSentence(this.moduleByPath.get(p)?.title ?? p)}`);
      return `Shows you ${joinPlain(parts)}.`;
    }
    const systems = accessedSystems(ms);
    if (systems.length > 0) {
      const can = actions.slice(0, 2).map(([verb, ...rest]) => `${verb} the ${rest.join(" ")}`);
      return can.length > 0
        ? `Talks to ${joinPlain(systems)} for the rest of ${repo}, so it can ${joinPlain(can)}.`
        : `Talks to ${joinPlain(systems)} for the rest of ${repo}.`;
    }
    if (doing.length > 0) return `${capitalize(joinPlain(doing))}.`;
    if (docs[0]) return docs[0];
    const titles = ms.map((m) => `the ${inSentence(m.title)}`);
    return `Holds ${joinPlain(titles.slice(0, 3))}${titles.length > 3 ? ` and ${titles.length - 3} more` : ""}.`;
  }
}

/** "parse" -> "parses", "apply" -> "applies", "push" -> "pushes": the verb as said of one thing. */
function thirdPerson(verb: string): string {
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ies`;
  if (/(?:s|x|z|ch|sh)$/.test(verb)) return `${verb}es`;
  return `${verb}s`;
}

/** Who reaches a group through its entry points, when the group is an integration surface. */
function integrationAudiences(modules: readonly ArchitectureModuleEvidence[]): string[] {
  const kinds = new Map<TriggerKind, number>();
  for (const m of modules) {
    if (m.triggerKind && INTEGRATION_ENTRY_KINDS.has(m.triggerKind)) kinds.set(m.triggerKind, (kinds.get(m.triggerKind) ?? 0) + 1);
  }
  const entries = Array.from(kinds.values()).reduce((a, b) => a + b, 0);
  if (kinds.size < 2 || entries / Math.max(1, modules.length) < 0.4) return [];
  return Array.from(kinds.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => ENTRY_KIND_AUDIENCE[k]);
}

/** The specific outside systems a group talks to, when most of its modules talk to one. */
function accessedSystems(modules: readonly ArchitectureModuleEvidence[]): string[] {
  const systems = new Map<ExternalServiceKind, number>();
  for (const m of modules) {
    for (const k of m.externalSystems) if (k !== "filesystem") systems.set(k, (systems.get(k) ?? 0) + 1);
  }
  const touching = modules.filter((m) => m.externalSystems.some((k) => k !== "filesystem")).length;
  if (systems.size === 0 || touching / Math.max(1, modules.length) < 0.5) return [];
  const specific = Array.from(systems.entries()).filter(([k]) => !GENERIC_TRANSPORTS.has(k));
  const ranked = (specific.length > 0 ? specific : Array.from(systems.entries())).sort((a, b) => b[1] - a[1]);
  return ranked.filter(([, n]) => n * 2 >= ranked[0]![1]).slice(0, 3).map(([k]) => EXTERNAL_SYSTEM_LABELS[k]);
}

/** How each way in reaches the product, said from the user's side. */
const ENTRY_KIND_AUDIENCE: Record<TriggerKind, string> = {
  cli_command: "the terminal",
  http_route: "a browser or any HTTP client",
  mcp_tool: "AI agents over MCP",
  event_consumer: "background workers",
  scheduled_job: "a schedule",
  ui_action: "the screen",
  orchestrator: "other code"
};
class DeterministicArchitectureBuilder {
  private readonly titleByPath: Map<string, string>;
  private readonly kernel: Set<string>;
  private readonly namer: ResponsibilityNamer;

  constructor(private readonly evidence: ArchitectureEvidence) {
    this.titleByPath = new Map(evidence.modules.map((m) => [m.path, m.title]));
    this.kernel = new Set(evidence.modules.filter((m) => m.sharedKernel).map((m) => m.path));
    this.namer = new ResponsibilityNamer(evidence);
  }

  private readonly titleOf = (file: string): string => this.titleByPath.get(file) ?? file;

  build(): ArchitectureDraftLayer[] {
    const files = this.evidence.modules.filter((m) => !m.tooling).map((m) => m.path);
    if (files.length === 0) return [];
    return this.buildLevel(files, compressScope(files, ""), 0, undefined, new Set());
  }

  /** Sub-layers for one group of files, as if it were a layer of this builder's own tree. */
  buildSubLayers(files: string[], parentId: string, parentName: string): ArchitectureDraftLayer[] {
    return this.buildLevel(files, commonDir(files), 1, parentId, new Set([parentName]));
  }

  /** The group that owns a shared-kernel module: the one whose modules use it most. */
  private ownerOf(kernelFile: string, groups: readonly Group[]): number {
    const users = groups.map((g) => g.files.filter((f) => this.evidence.dependencies.get(f)?.has(kernelFile)).length);
    const folder = path.posix.dirname(kernelFile);
    const sameFolder = groups.map((g) => g.files.filter((f) => path.posix.dirname(f) === folder).length);
    return groups
      .map((_, i) => i)
      .sort((a, b) => users[b]! - users[a]! || sameFolder[b]! - sameFolder[a]! || groups[b]!.files.length - groups[a]!.files.length)[0]!;
  }

  private buildLevel(
    files: string[],
    scopeDir: string,
    depth: number,
    parentId: string | undefined,
    ancestorNames: ReadonlySet<string>
  ): ArchitectureDraftLayer[] {
    const minChildren = depth === 0 ? ARCHITECTURE_LIMITS.topMinChildren : ARCHITECTURE_LIMITS.innerMinChildren;
    // Shared types are folded into the layer that owns them instead of becoming a layer of their own.
    const behaviourFiles = files.filter((f) => !this.kernel.has(f));
    const clusterFiles = behaviourFiles.length > 0 ? behaviourFiles : files;
    // Below the top, a folder that is most of the group is what the group is: open it up.
    const dominantShare = depth === 0 ? 0.7 : 0.6;
    const seeds = expandSeeds(
      seedsAt(clusterFiles, scopeDir, this.evidence.subsystems, this.titleOf),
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
    const ownGroups = groups.map((g) => [...g.files]);
    if (clusterFiles !== files) {
      for (const k of files.filter((f) => this.kernel.has(f))) groups[this.ownerOf(k, groups)]!.files.push(k);
      groups.forEach((g) => g.files.sort());
    }

    const names = this.namer.nameAll(ownGroups, ancestorNames, this.evidence.dependencies);
    const callable = groups.map((g) => new Set(g.files.filter((f) => !this.kernel.has(f))));
    const dependsOn = groups.map((g, i) =>
      callable.map(
        (target, j) =>
          i !== j && g.files.some((f) => Array.from(this.evidence.dependencies.get(f) ?? []).some((t) => target.has(t)))
      )
    );
    const order = orderTopDown(dependsOn, groups.map((g) => g.files.length));

    const usedIds = new Set<string>();
    return order.map((i) => {
      const group = groups[i]!;
      const name = names[i]!;
      let id = parentId ? `${parentId}.${slugify(name)}` : slugify(name);
      if (id === ARCHITECTURE_ROOT_ID || id === TOOLING_LAYER_ID) id = `${id}-layer`;
      while (usedIds.has(id)) id = `${id}-${i + 1}`;
      usedIds.add(id);

      const purpose = this.namer.describe(group.files, this.evidence.dependencies);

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

/** Splits a too-large leaf into sub-layers from folders and the dependency graph; empty when it cannot. */
export function buildDeterministicSubLayers(
  evidence: ArchitectureEvidence,
  files: string[],
  parentId: string,
  parentName: string
): ArchitectureDraftLayer[] {
  const children = new DeterministicArchitectureBuilder(evidence).buildSubLayers(files, parentId, parentName);
  return children.length >= 2 ? children : [];
}

/** The fallback model used immediately and whenever no AI is available. */
export function buildDeterministicArchitecture(evidence: ArchitectureEvidence): ArchitectureModel {
  const unitFiles = new Map(evidence.modules.map((m) => [m.path, [m.path]]));
  return finalizeArchitecture(buildDeterministicArchitectureDraft(evidence), evidence, unitFiles, "deterministic");
}
