import path from "node:path";
import {
  type ArchitectureDraftLayer,
  type ArchitectureEvidence,
  type ArchitectureModuleEvidence,
  ARCHITECTURE_ROOT_ID,
  type CallReasonWriter,
  CodeNames,
  EXTERNAL_SYSTEM_LABELS,
  finalizeArchitecture,
  GroundingVocabulary,
  humanizeName,
  inSentence,
  moduleVocabulary,
  sameWordFamily,
  splitWords,
  TOOLING_LAYER_ID
} from "./architecture-model.js";
import type { ArchitectureModel, ExternalServiceKind, TriggerKind } from "./types.js";
import {
  type Catalog,
  createTranslator,
  DEFAULT_LANGUAGE,
  isWrittenIn,
  LANGUAGES,
  type LanguageCode,
  stripBidiIsolates,
  type Translator
} from "../i18n/index.js";

/** Objective shape of a good layer tree, shared by the deterministic builder and the AI validator. */
export const ARCHITECTURE_LIMITS = {
  /** The top level is the big picture: 3 to 7 layers. */
  topMinChildren: 3,
  /** The AI's top level is the system's running parts, the boxes of the authors' first diagram: up to 9. */
  topMaxChildren: 9,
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

function joinPlain(items: readonly string[]): string {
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
  /** How many function names across the repository start with each word. */
  private readonly leadingWordCount = new Map<string, number>();
  /** Every module, type and function name of the repository as plain words ("world map canvas"). */
  private readonly codeNames = new Set<string>();
  /** The same names, to find them said word by word in a sentence. */
  private readonly spelledCodeNames: CodeNames;
  /** Words some function or type name is about (its last word): things, not descriptions of them. */
  private readonly thingWords = new Set<string>();
  /** Names of the project and of the outside systems: proper nouns, not code. */
  private readonly properNames: ReadonlySet<string>;

  /** Speaks the language the evidence asks for; names and purposes come from the "fallback" catalog. */
  private readonly t: Translator;

  constructor(private readonly evidence: ArchitectureEvidence) {
    this.t = createTranslator(evidence.language ?? DEFAULT_LANGUAGE);
    this.moduleByPath = new Map(evidence.modules.map((m) => [m.path, m]));
    this.properNames = new Set(
      [evidence.repoName, ...Object.values(EXTERNAL_SYSTEM_LABELS)].flatMap((n) => n.toLowerCase().split(/\s+/))
    );
    for (const m of evidence.modules) {
      const functionNames = new Set([...m.operations, ...m.actions.map((a) => a.name)]);
      for (const name of [m.title, path.posix.basename(m.path).replace(/\.[^.]+$/, ""), ...m.symbols, ...functionNames]) {
        const words = splitWords(name);
        if (words.length >= 2) this.codeNames.add(words.join(" "));
      }
      for (const name of [...functionNames, ...m.symbols]) {
        const last = splitWords(name).pop();
        if (last && splitWords(name).length >= 2) this.thingWords.add(this.familyKey(last));
      }
      for (const name of functionNames) {
        const words = splitWords(name);
        if (/^[a-z]/.test(name) && words.length >= 2) {
          this.leadingWordCount.set(words[0]!, (this.leadingWordCount.get(words[0]!) ?? 0) + 1);
        }
      }
    }
    this.spelledCodeNames = new CodeNames(this.codeNames);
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
          const label = this.t(`fallback.entryKinds.${m.triggerKind}`);
          entryLabels.set(label, (entryLabels.get(label) ?? 0) + 1);
        }
      }
      const entryCount = Array.from(entryLabels.values()).reduce((a, b) => a + b, 0);
      if (entryLabels.size >= 2 && entryCount / ms.length >= 0.4) {
        const labels = Array.from(entryLabels.entries()).sort((a, b) => b[1] - a[1]).map(([l]) => l);
        const full = this.t("fallback.architecture.integrationsNameWithKinds", { kinds: labels.join(", ") });
        return full.length <= 40 ? full : this.t("fallback.architecture.integrationsName");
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
        const screenName = mainScreen
          ? capitalize(mainScreen.slice(0, 2).join(" ").toLowerCase())
          : phrase
            ? capitalize(phrase.span)
            : first
              ? capitalize(first)
              : undefined;
        if (!this.speaksCodeWords) {
          // Named by the concept the main screen shows ("ממשק המפה"), never by the code's English words.
          const shown = screenName ? nounOf(splitWords(screenName)) : undefined;
          return shown
            ? this.t("fallback.architecture.uiName", { name: this.t(`fallback.nouns.${shown}.the`, { repo: this.evidence.repoName }) })
            : this.t("fallback.architecture.userInterfaceName");
        }
        return screenName
          ? this.t("fallback.architecture.uiName", { name: screenName })
          : this.t("fallback.architecture.userInterfaceName");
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
        const top = ranked
          .filter(([, n]) => n * 2 >= ranked[0]![1])
          .slice(0, 2)
          .map(([k]) => k);
        return this.t("fallback.architecture.accessName", {
          systems: capitalize(top.map((k) => this.t(`fallback.externalSystemNouns.${k}`)).join(" & ")),
          systemsTo: this.t.formatList(top.map((k) => this.t(`fallback.externalSystemsTo.${k}`)))
        });
      }
      if (ms.length === 1) return this.speaksCodeWords ? ms[0]!.title : this.nameInOwnWords(ms[0]!.title);
      const orchestrator = ms.find((m) => m.triggerKind === "orchestrator");
      if (orchestrator && first && ms.length >= 3) {
        // The module that runs the work names the layer, unless an enclosing layer already has its name.
        const own = orchestrator.title.toLowerCase();
        const taken = Array.from(ancestorNames).some((n) => n.toLowerCase() === own);
        if (!taken) return this.speaksCodeWords ? capitalize(own) : this.nameInOwnWords(capitalize(own));
      }
      if (!this.speaksCodeWords) {
        return (
          (phrase ? this.nameByConcepts(phrase.span.split(" ")) : undefined) ??
          this.nameAsConcepts(phrase ? [phrase.span.split(" ").pop()!] : [first, this.namesAThing(second) ? second : undefined]) ??
          this.englishName(phrase, first, second, ms)
        );
      }
      return this.englishName(phrase, first, second, ms);
    });

    for (let i = 0; i < names.length; i += 1) {
      if (names.filter((n) => n === names[i]).length < 2) continue;
      const extra = terms[i]!.map((k) => this.surfaceOf(k)).find((t) => !names[i]!.toLowerCase().includes(t));
      // An English word is appended only to a name made of English words.
      names[i] = extra && isWrittenIn(stripBidiIsolates(names[i]!), CODE_WORDS_LANGUAGE) ? `${names[i]}: ${extra}` : `${names[i]} ${i + 1}`;
    }
    return names.map((n) => (n.length > 40 ? `${n.slice(0, 39).trimEnd()}…` : n));
  }

  /** A name from the code's words: a module's name holding both distinctive words, else the words themselves. */
  private englishName(
    phrase: { title: string; span: string } | undefined,
    first: string | undefined,
    second: string | undefined,
    ms: readonly ArchitectureModuleEvidence[]
  ): string {
    if (phrase) return capitalize(ms.length <= 3 && phrase.title.split(" ").length <= 3 ? phrase.title : phrase.span);
    if (!first) return this.t("fallback.architecture.sharedPartsName");
    // A second word joins the name only when it names a thing ("sheet & canvas", not "react & active").
    return second && this.namesAThing(second) ? `${capitalize(first)} & ${second}` : capitalize(first);
  }

  /** Whether the code uses a word as the thing a name is about (its last word), not only to describe one. */
  private namesAThing(word: string | undefined): word is string {
    return word !== undefined && this.thingWords.has(this.familyKey(word));
  }

  /** A module's name said in the explanation language when its words are common concepts, else kept whole. */
  private nameInOwnWords(name: string): string {
    const words = splitWords(name);
    return (words.length >= 2 ? this.nameByConcepts(words) : this.nameAsConcepts(words)) ?? name;
  }

  /**
   * A name in the explanation language from concepts alone ("גיליונות וקנבס"), when every word is a
   * concept the catalog can say in that language's own words.
   */
  private nameAsConcepts(words: ReadonlyArray<string | undefined>): string | undefined {
    const present = words.filter((w): w is string => Boolean(w));
    if (present.length === 0) return undefined;
    const nouns = present.map((w) => nounOf([w]));
    if (nouns.some((n) => !n)) return undefined;
    const names = Array.from(new Set(nouns.map((n) => this.t(`fallback.nouns.${n!}.name`))));
    if (names.some((n) => LATIN_LETTER.test(stripBidiIsolates(n)))) return undefined;
    return this.t.formatList(names);
  }

  /**
   * A name in the explanation language when both of its words are concepts the catalog can say
   * ("context card" -> "כרטיס ההקשר"); otherwise none, and the code's own name is kept whole.
   */
  private nameByConcepts(words: ReadonlyArray<string | undefined>): string | undefined {
    const [modifierWord, headWord] = words.filter((w): w is string => Boolean(w)).slice(-2);
    if (!modifierWord || !headWord) return undefined;
    const head = nounOf([headWord]);
    const modifier = nounOf([modifierWord]);
    if (!head || !modifier || head === modifier) return undefined;
    const repo = this.evidence.repoName;
    const headWords = this.t(`fallback.nouns.${head}.of`, { repo });
    const modifierWords = this.t(`fallback.nouns.${modifier}.the`, { repo });
    // Only a name wholly in the language's own words; never its template around English terms.
    if (!isWrittenIn(stripBidiIsolates(headWords), this.t.language) || LATIN_LETTER.test(stripBidiIsolates(`${headWords}${modifierWords}`))) {
      return undefined;
    }
    return this.t("fallback.architecture.compoundName", { head: headWords, modifier: modifierWords });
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

  /** A function's leading word is a verb when several of the repository's function names start with it. */
  private isVerb(word: string): boolean {
    return (this.leadingWordCount.get(word) ?? 0) >= 2;
  }

  /**
   * The things a module's API is about, as noun phrases: each offered function without its leading
   * verb and cut before a joining word ("getCachedParsedFile" -> cached parsed file,
   * "resolveLayersFromSnapshot" -> layers), and the types and components it declares.
   */
  private apiNouns(m: ArchitectureModuleEvidence): Array<{ name: string; words: string[] }> {
    const names = new Set<string>([...m.operations, ...m.actions.map((a) => a.name)]);
    for (const s of m.symbols) if (/[A-Z]/.test(s)) names.add(s);
    const phrases: Array<{ name: string; words: string[] }> = [];
    for (const name of names) {
      let words = splitWords(name);
      if (/^use[A-Z]/.test(name)) {
        words = words.slice(1);
      } else if (/^[a-z]/.test(name)) {
        // A bare verb ("describe", "refresh") names no thing.
        if (words.length < 2) continue;
        if (this.isVerb(words[0]!)) words = words.slice(1);
      }
      const joint = words.findIndex((w) => JOINING_WORDS.has(w));
      if (joint >= 0) words = words.slice(0, joint);
      words = words.filter((w) => w.length >= 3);
      if (words.length > 0) phrases.push({ name, words });
    }
    return phrases;
  }

  /**
   * What each sibling group's API is about, best first: the nouns its offered functions and types
   * share, weighted by how often other parts call the functions they come from, and said with the
   * modifier the code keeps using with them ("parsed file") or the one the project's own description
   * uses ("interactive map"). In a group of three or more modules a noun must recur in two of them,
   * so one module's inner workings never speak for the whole layer; only when no noun recurs does
   * the module the group is organised around speak for it. Nouns the siblings share, or that most of
   * the repository uses, say little and rank low.
   */
  private topicsOf(
    groups: ReadonlyArray<readonly ArchitectureModuleEvidence[]>,
    dependencies: Map<string, Set<string>>,
    depth: number
  ): string[][] {
    const total = Math.max(1, this.evidence.modules.length);
    const perGroup = groups.map((ms) => {
      const inGroup = new Set(ms.map((m) => m.path));
      const nouns = new Map<string, TopicEvidence>();
      for (const m of ms) {
        for (const { words, name } of this.apiNouns(m)) {
          const callers = m.actions.find((a) => a.name === name)?.callerFiles.filter((f) => !inGroup.has(f)).length ?? 0;
          words.forEach((word, at) => {
            const isHead = at === words.length - 1;
            const key = this.familyKey(word);
            const entry = nouns.get(key) ?? { modules: new Set<string>(), uses: 0, heads: 0, forms: new Map(), tails: new Map() };
            entry.modules.add(m.path);
            entry.uses += (isHead ? 1 : 0.5) * (1 + callers);
            entry.forms.set(word, (entry.forms.get(word) ?? 0) + 1);
            if (isHead) {
              entry.heads += 1;
              for (let n = 2; n <= Math.min(3, words.length); n += 1) {
                const tail = words.slice(-n).join(" ");
                entry.tails.set(tail, (entry.tails.get(tail) ?? 0) + 1);
              }
            }
            nouns.set(key, entry);
          });
        }
      }
      return nouns;
    });
    return perGroup.map((nouns, i) => {
      const ms = groups[i]!;
      const central = rankByCentrality(ms.map((m) => m.path), dependencies)[0];
      const rank = (keep: "all" | "recurring" | "central"): Array<{ text: string; head: string; score: number; described: boolean; modifier?: string }> => {
        const scored: Array<{ text: string; head: string; score: number; described: boolean; modifier?: string }> = [];
        for (const [key, entry] of nouns) {
          const spread = entry.modules.size;
          // A word that only ever describes another ("chrome" in chrome layout mode) names no thing.
          if (entry.heads === 0) continue;
          if (keep === "recurring" ? spread < 2 : keep === "central" && !entry.modules.has(central ?? "")) continue;
          const repoWide = Math.log(1 + total / (this.moduleFrequency.get(key) ?? 1));
          const siblingsWithIt = perGroup.filter((other) => other.has(key)).length;
          const amongSiblings = Math.log(1 + groups.length / siblingsWithIt);
          // At the big picture, the project's own description says which things matter to its users.
          const described = depth === 0 && Array.from(entry.forms.keys()).some((w) => this.describedAs(w));
          const head = Array.from(entry.forms.entries()).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]![0];
          // The word the code most often puts right before it, when that word is a fuller one.
          const modifier = Array.from(entry.tails.entries())
            .map(([tail, n]) => [tail.split(" ").at(-2) ?? "", n] as const)
            .filter(([w]) => w.length >= MIN_GROUNDING_WORD)
            .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0];
          scored.push({ text: this.sayTopic(entry), head, described, modifier, score: spread * (1 + Math.log(1 + entry.uses)) * repoWide * amongSiblings });
        }
        return scored.sort(
          (a, b) => Number(b.described) - Number(a.described) || b.score - a.score || (a.text < b.text ? -1 : 1)
        );
      };
      const recurring = ms.length >= 3 ? rank("recurring") : [];
      const scored = ms.length < 3 ? rank("all") : recurring.length > 0 ? recurring : rank("central");
      const [best, ...rest] = scored;
      if (!best) return [];
      const bestWords = best.text.split(" ");
      const distinct = (t: { text: string }): boolean =>
        !t.text.split(" ").some((w) => bestWords.some((b) => sameWordFamily(w, b)));
      // A second thing is named only when it matters nearly as much; otherwise one says it better.
      // A short word alone ("map") is too thin to tie the sentence to the code, so then the next
      // thing whose name is a fuller word joins it, from any of the group's modules if none recurs;
      // with no such thing, the fuller word the code puts before it ("draft" bar) names it instead.
      const fuller = (list: typeof scored) =>
        list.find((t) => t.head.length >= MIN_GROUNDING_WORD && distinct(t));
      const runnerUp =
        rest.find((t) => t.described === best.described && t.score >= 0.8 * best.score && distinct(t)) ??
        (best.head.length < MIN_GROUNDING_WORD ? fuller(rest) ?? fuller(rank("all")) : undefined);
      if (!runnerUp && best.head.length < MIN_GROUNDING_WORD && best.modifier) return [best.modifier];
      return runnerUp ? [best.text, runnerUp.text] : [best.text];
    });
  }

  /**
   * A noun with the modifier the project's own description gives it, or else the one the code keeps
   * using with it, unless that phrase is itself a code name.
   */
  private sayTopic(entry: TopicEvidence): string {
    const forms = Array.from(entry.forms.keys());
    const word = Array.from(entry.forms.entries()).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]![0];
    const described = this.describedAs(word);
    if (described) return described;
    // Said of the whole layer, a thing the code also names in the plural ("pull requests") reads better so.
    const plural = forms.find((f) => f === `${word}s` || f === `${word}es`) ?? word;
    const tail = Array.from(entry.tails.entries())
      .filter(([text, n]) => n >= 2 && !this.containsCodeName(text))
      .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0];
    return tail ? tail.replace(new RegExp(`${word}$`), plural) : plural;
  }

  /** "map" -> "interactive map" when the project's description says "an interactive map". */
  private describedAs(word: string): string | undefined {
    const words = (this.evidence.projectPurpose ?? "").toLowerCase().split(/[^a-z-]+/).filter(Boolean);
    const at = words.findIndex((w, i) => i > 0 && sameWordFamily(w, word) && w.length - word.length <= 2);
    if (at < 1) return undefined;
    const modifier = words[at - 1]!;
    return modifier.length >= 4 && !DETERMINERS.has(modifier) && !JOINING_WORDS.has(modifier) ? `${modifier} ${words[at]}` : undefined;
  }

  /** Describes every group of one level; siblings are compared so each says what sets it apart. */
  describeAll(
    groups: readonly string[][],
    dependencies: Map<string, Set<string>>,
    depth: number
  ): string[] {
    const modules = groups.map((files) => this.behaviourModules(files));
    const topics = this.topicsOf(modules, dependencies, depth);
    return modules.map((ms, i) => this.describe(ms, topics[i]!, dependencies, depth));
  }

  /**
   * Why one layer calls another, in plain words: what the callee's functions that the caller really
   * calls do ("Loads and saves your settings."). When that can't be said without naming code, it
   * says nothing: the arrow already shows that one relies on the other, and a list of the callee's
   * files or functions says where code lives, not what the caller gets.
   */
  describeUse(callerFiles: ReadonlySet<string>, calleeFiles: readonly string[]): string {
    const used = calleeFiles
      .map((f) => this.moduleByPath.get(f))
      .filter((m): m is ArchitectureModuleEvidence => Boolean(m))
      .map((m) => ({ ...m, operations: [], actions: m.actions.filter((a) => a.callerFiles.some((f) => callerFiles.has(f))) }))
      .filter((m) => m.actions.length > 0);
    return (used.length > 0 ? this.actionSentence(used, 1) : undefined) ?? "";
  }

  private behaviourModules(files: readonly string[]): ArchitectureModuleEvidence[] {
    const all = files.map((f) => this.moduleByPath.get(f)).filter((m): m is ArchitectureModuleEvidence => Boolean(m));
    return all.some((m) => !m.sharedKernel) ? all.filter((m) => !m.sharedKernel) : all;
  }

  /**
   * One short sentence saying what the layer is responsible for, from evidence that describes
   * behaviour rather than code names: the author's own doc, the ways in it offers, the screens it
   * draws, the system's own description for the layer that runs its main work, the outside systems
   * it talks to, otherwise the things its API is about. When the evidence is thin it says less.
   */
  private describe(
    ms: readonly ArchitectureModuleEvidence[],
    topics: readonly string[],
    dependencies: Map<string, Set<string>>,
    depth: number
  ): string {
    const repo = this.evidence.repoName;
    // A doc speaks for the whole module only when the module is that one documented part.
    const ownDoc = (m: ArchitectureModuleEvidence | undefined): string | undefined =>
      m && m.nodeIds.length === 1 && m.doc && this.readsAsProse(m.doc) ? m.doc : undefined;
    if (ms.length === 1 && ownDoc(ms[0])) return ownDoc(ms[0])!;

    const t = this.t;
    const audiences = integrationAudiences(ms).map((k) => t(`fallback.entryAudiences.${k}`));
    if (audiences.length > 0) return t("fallback.architecture.integrations", { repo, audiences: t.formatList(audiences) });

    // Topics are the code's own words: said as a phrase ("the map and text") or, where the language
    // reads them better so, as a short list of terms ("map, text").
    const topic = t.formatList(topics);
    const terms = topics.join(", ");
    const screens = ms.filter((m) => m.drawsScreen).length;
    const presentation = ms.filter((m) => m.presentation || m.drawsScreen).length;
    // An entry file that offers nothing (`main.tsx` only mounts the app) has no topic of its own:
    // say it is where the app starts, in its own file's word, rather than a sentence about nothing.
    // The same holds for an entry file beside the one screen it mounts (not a barrel beside a module).
    const mountsApp = (m: ArchitectureModuleEvidence) =>
      Boolean(entryFileStem(m.path)) && m.operations.length === 0 && m.actions.length === 0;
    const entry =
      ms.length === 1 && topics.length === 0
        ? ms[0]
        : ms.length === 2 && ms.filter(mountsApp).length === 1 && ms.some((m) => !mountsApp(m) && m.drawsScreen)
          ? ms.find(mountsApp)
          : undefined;
    const entryStem = entry ? entryFileStem(entry.path) : undefined;
    if (entryStem) {
      return ms.some((m) => m.drawsScreen)
        ? t("fallback.architecture.startsScreen", { file: entryStem })
        : t("fallback.architecture.starts", { file: entryStem, repo });
    }
    // A screen is said to show something only when the evidence names what it shows: "draws what
    // you see on screen" is true of any screen and tells the reader nothing, so then the other
    // evidence below speaks instead.
    if (screens / ms.length >= 0.5 || (screens > 0 && presentation / ms.length >= 0.6)) {
      if (!this.speaksCodeWords) {
        const shown = this.conceptsOf(topics).map((k) => t(`fallback.nouns.${k}.the`, { repo }));
        if (shown.length > 0) return t("fallback.architecture.showsObjects", { objects: t.formatList(shown) });
      } else if (topic) {
        return t("fallback.architecture.drawsTopic", { topic, terms });
      }
    }

    // The layer that runs the system's main work does what the system does.
    const systemPurpose = this.systemPurpose();
    const runsMainWork = depth === 0 && ms.some((m) => m.triggerKind === "orchestrator");
    if (runsMainWork && systemPurpose) return systemPurpose;
    if (runsMainWork && !this.speaksCodeWords) return t("fallback.architecture.orchestrates", { repo });

    const systemKinds = accessedSystems(ms);
    if (systemKinds.length > 0) {
      const systems = t.formatList(systemKinds.map((k) => t(`fallback.externalSystems.${k}`)));
      const talks = t("fallback.architecture.talks", { systems, repo });
      // Whether the plain sentence is grounded is judged on its English form, the language the code's
      // own words are in, so every language picks the same sentence.
      const english = createTranslator(DEFAULT_LANGUAGE);
      const talksInEnglish = english("fallback.architecture.talks", {
        systems: english.formatList(systemKinds.map((k) => english(`fallback.externalSystems.${k}`))),
        repo
      });
      return this.grounded(talksInEnglish, ms) || !topic || !this.speaksCodeWords
        ? talks
        : t("fallback.architecture.talksAbout", { systems, topic, terms });
    }

    // The doc of the module the layer is organised around speaks for the layer.
    const centralDoc = ownDoc(this.moduleByPath.get(rankByCentrality(ms.map((m) => m.path), dependencies)[0] ?? ""));
    if (centralDoc) return centralDoc;
    // What its functions do, as a plain sentence ("Loads, saves and merges your settings.").
    const acts = this.actionSentence(ms);
    if (acts) return acts;
    if (!this.speaksCodeWords) {
      const objects = this.conceptsOf(topics).map((k) => t(`fallback.nouns.${k}.the`, { repo }));
      return objects.length > 0
        ? t("fallback.architecture.looksAfter", { objects: t.formatList(objects) })
        : this.plainRole(ms, dependencies);
    }
    if (topic) return t("fallback.architecture.handles", { topic, terms });
    // Nothing else to go on: say which code it holds, by the last word of its main module's name
    // that is long enough to tie the sentence to the code (a catalog named "he" falls back to its folder).
    const central = this.moduleByPath.get(rankByCentrality(ms.map((m) => m.path), dependencies)[0] ?? "");
    const titleWords = central ? splitWords(central.title) : [];
    const longEnough = (words: string[]): string | undefined =>
      [...words].reverse().find((w) => w.length >= MIN_GROUNDING_WORD);
    const word =
      longEnough(titleWords) ??
      (central ? longEnough(splitWords(path.posix.dirname(central.path))) : undefined) ??
      titleWords.pop();
    return word ? t("fallback.architecture.holdsCode", { word }) : t("fallback.architecture.supports", { repo });
  }

  /** Whether this layer's prose may say things by the code's own words. */
  private get speaksCodeWords(): boolean {
    return this.t.language === CODE_WORDS_LANGUAGE;
  }

  /** The common concepts some topics name, each once. */
  private conceptsOf(topics: readonly string[]): NounKey[] {
    return Array.from(new Set(topics.map((topic) => nounOf(splitWords(topic))).filter((k): k is NounKey => Boolean(k))));
  }

  /**
   * What the layer does, as a plain sentence from its functions' names: each name that starts with a
   * known verb ("loadSettings", "saveSettings") says the layer does that to a thing; the thing most
   * acted on (by distinct verbs, by how many modules and by calls from outside the layer) is the
   * object, said with the catalog's words for it or, in the code's language, the code's own words.
   */
  private actionSentence(ms: readonly ArchitectureModuleEvidence[], minVerbs = 2): string | undefined {
    const inGroup = new Set(ms.map((m) => m.path));
    const things = new Map<string, ActedOn>();
    for (const m of ms) {
      const functions = new Set([...m.operations, ...m.actions.map((a) => a.name)]);
      for (const name of functions) {
        if (!/^[a-z]/.test(name)) continue;
        const [verb, ...named] = splitWords(name);
        if (!verb || (!VERB_KEYS.has(verb) && !VERB_TO_KEYS.has(verb))) continue;
        // A bare verb is a method of the thing its module is named after ("OrderStore.save" saves orders).
        const rest = named.length > 0 ? named : splitWords(m.title).slice(0, -1);
        const joint = rest.findIndex((w) => JOINING_WORDS.has(w));
        const object = (joint >= 0 ? rest.slice(0, joint) : rest).filter((w) => w.length >= 3 && !DETERMINERS.has(w));
        if (object.length === 0) continue;
        const noun = nounOf(object);
        const key = noun ?? this.familyKey(object[object.length - 1]!);
        const outside = m.actions.find((a) => a.name === name)?.callerFiles.filter((f) => !inGroup.has(f)).length ?? 0;
        const entry = things.get(key) ?? { noun, phrases: new Map(), verbs: new Map(), modules: new Set(), outsideCalls: 0, ownThing: false };
        entry.verbs.set(verb, (entry.verbs.get(verb) ?? 0) + 1 + outside);
        const phrase = object.join(" ");
        entry.phrases.set(phrase, (entry.phrases.get(phrase) ?? 0) + 1);
        entry.modules.add(m.path);
        entry.outsideCalls += outside;
        if (named.length === 0) entry.ownThing = true;
        things.set(key, entry);
      }
    }
    const candidates = Array.from(things.values())
      // One verb with its object would only spell a function's name back ("groups the journeys");
      // the guard below still rejects that, so a call may say what it uses with one verb.
      .filter((e) => (e.verbs.size >= minVerbs || e.ownThing) && (e.noun || (this.speaksCodeWords && !this.namesCode(e))))
      .map((e) => ({ e, score: e.verbs.size * e.modules.size * (1 + Math.log(1 + e.outsideCalls)) }))
      .sort((a, b) => b.score - a.score)
      .map(({ e }) => e);
    for (const thing of candidates) {
      // The catalog lists the most telling verbs first (load and save say more than create or merge).
      const ranked = Array.from(thing.verbs.keys()).sort((a, b) => VERB_ORDER.indexOf(a) - VERB_ORDER.indexOf(b));
      // Verbs join in one clause only when they take their object the same way ("loads and saves the X").
      const takesTo = VERB_TO_KEYS.has(ranked[0]!);
      const verbs = ranked.filter((v) => VERB_TO_KEYS.has(v) === takesTo).slice(0, 2);
      // The verb next to the object must not spell a function's name ("applies the changes").
      for (const order of [verbs, [...verbs].reverse()]) {
        const sentence = this.sayAction(thing, order, takesTo);
        if (!this.spellsCodeName(this.sayAction(thing, order, takesTo, true))) return sentence;
      }
    }
    return undefined;
  }

  /** "Loads and saves your settings.": the verbs and the thing, in this namer's language (or in English). */
  private sayAction(thing: ActedOn, verbs: readonly string[], takesTo: boolean, inEnglish = false): string {
    const t = inEnglish ? createTranslator(CODE_WORDS_LANGUAGE) : this.t;
    const repo = this.evidence.repoName;
    const verbWords = verbs.map((v) => (takesTo ? t(`fallback.verbsTo.${v as VerbToKey}`) : t(`fallback.verbs.${v as VerbKey}`)));
    const object = thing.noun
      ? t(`fallback.nouns.${thing.noun}.the`, { repo })
      : t("fallback.actions.thing", { thing: inSentence(humanizeName(this.commonPhrase(thing))) });
    const objectTo = thing.noun ? t(`fallback.nouns.${thing.noun}.to`, { repo }) : object;
    const clause = t(takesTo ? "fallback.actions.to" : "fallback.actions.direct", {
      verbs: t.formatList(verbWords),
      object,
      objectTo
    });
    return capitalize(t("fallback.actions.sentence", { actions: clause }));
  }

  /** Whether a sentence, articles aside, spells one of the repository's names word by word ("applies the changes"). */
  private spellsCodeName(sentence: string): boolean {
    return this.spelledCodeNames.spelledIn(sentence, DETERMINERS);
  }

  /** The words the code most often uses for a thing it acts on ("parsed file"). */
  private commonPhrase(thing: ActedOn): string {
    return Array.from(thing.phrases.entries()).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]![0];
  }

  /** Whether the code's words for a thing are themselves a module, type or function name, not plain words. */
  private namesCode(thing: ActedOn): boolean {
    const phrase = this.commonPhrase(thing);
    return phrase.includes(" ") && this.containsCodeName(phrase);
  }

  /** When nothing else can be said in plain words: what the layer is to the rest of the system. */
  private plainRole(ms: readonly ArchitectureModuleEvidence[], dependencies: Map<string, Set<string>>): string {
    const repo = this.evidence.repoName;
    if (ms.some((m) => m.triggerKind === "orchestrator")) return this.t("fallback.architecture.orchestrates", { repo });
    const inGroup = new Set(ms.map((m) => m.path));
    const reliedOn = Array.from(dependencies.entries()).some(
      ([from, to]) => !inGroup.has(from) && Array.from(to).some((f) => inGroup.has(f))
    );
    return this.t(reliedOn ? "fallback.architecture.foundation" : "fallback.architecture.supports", { repo });
  }

  /** The project's own one-line description, without the leading project name, when it is short prose. */
  private systemPurpose(): string | undefined {
    const repo = this.evidence.repoName;
    const raw = (this.evidence.projectPurpose ?? "").trim();
    const withoutName = raw.toLowerCase().startsWith(repo.toLowerCase())
      ? raw.slice(repo.length).replace(/^\s*[—–:-]\s*/, "")
      : raw;
    const sentence = capitalize(withoutName.match(/^(.+?[.!?])(?:\s|$)/)?.[1] ?? withoutName);
    return sentence.length >= 12 && this.readsAsProse(sentence) ? sentence : undefined;
  }

  /**
   * Prose a newcomer can read: written in the explanation language (an author's English doc is not
   * shown as a Hebrew purpose), short, and free of code names (a camelCase or PascalCase word, a
   * snake_case or dotted name, or any of this repository's own module or function names).
   */
  private readsAsProse(text: string): boolean {
    if (!isWrittenIn(text, this.t.language)) return false;
    if (text.length > MAX_PURPOSE_CHARS || /[`_(){}<>]|\w\.\w/.test(text)) return false;
    return !text.split(/[^A-Za-z0-9-]+/).some((token) => this.isCodeToken(token));
  }

  /**
   * Whether a sentence uses a word (of four letters or more, in any inflection) that the modules
   * themselves use: the same floor the architecture operation holds the AI's purposes to.
   */
  private grounded(text: string, ms: readonly ArchitectureModuleEvidence[]): boolean {
    const vocabulary = new GroundingVocabulary(ms.flatMap((m) => moduleVocabulary(m)));
    return splitWords(text).some((w) => w.length >= MIN_GROUNDING_WORD && vocabulary.has(w));
  }

  /** Whether any run of two or more of the words is one of the repository's module, type or function names. */
  private containsCodeName(text: string): boolean {
    const words = splitWords(text);
    for (let from = 0; from < words.length; from += 1) {
      for (let to = from + 2; to <= words.length; to += 1) {
        if (this.codeNames.has(words.slice(from, to).join(" "))) return true;
      }
    }
    return false;
  }

  private isCodeToken(token: string): boolean {
    if (!token || this.properNames.has(token.toLowerCase())) return false;
    if (/[a-z][A-Z]/.test(token)) return true;
    return /-/.test(token) && this.codeNames.has(splitWords(token).join(" "));
  }
}

/** Words that join a function's object to its context ("layers from snapshot"): the object ends before them. */
const JOINING_WORDS: ReadonlySet<string> = new Set(["from", "to", "for", "with", "in", "into", "on", "of", "by", "at", "as", "and", "or", "if"]);

/** Words that only point at a noun ("an", "any"): never a noun's description. */
const DETERMINERS: ReadonlySet<string> = new Set(["the", "a", "an", "any", "every", "each", "all", "some", "this", "that", "its", "your", "our", "their"]);

/** Shorter words ("map", "git") are too common to tie a sentence to the code; the architecture operation uses the same floor. */
const MIN_GROUNDING_WORD = 4;

/** A layer's purpose is one short sentence. */
const MAX_PURPOSE_CHARS = 140;

/**
 * The language code names are written in: only its prose can say a thing by the code's own words
 * ("the parsed file"); other languages say it with the catalog's words for common concepts.
 */
const CODE_WORDS_LANGUAGE: LanguageCode = DEFAULT_LANGUAGE;
const LATIN_LETTER = /\p{Script=Latin}/u;

type FallbackCatalog = Catalog["fallback"];
type NounKey = keyof FallbackCatalog["nouns"];
type VerbKey = keyof FallbackCatalog["verbs"];
type VerbToKey = keyof FallbackCatalog["verbsTo"];
const NOUN_KEYS: ReadonlySet<string> = new Set(Object.keys(LANGUAGES[DEFAULT_LANGUAGE].catalog.fallback.nouns));
const VERB_KEYS: ReadonlySet<string> = new Set(Object.keys(LANGUAGES[DEFAULT_LANGUAGE].catalog.fallback.verbs));
const VERB_TO_KEYS: ReadonlySet<string> = new Set(Object.keys(LANGUAGES[DEFAULT_LANGUAGE].catalog.fallback.verbsTo));
const VERB_ORDER: readonly string[] = [...VERB_TO_KEYS, ...VERB_KEYS];

/** The common concept a code word names ("settings", "pullRequests"), when the catalog has words for it. */
function nounOf(words: readonly string[]): NounKey | undefined {
  const singular = (w: string): string[] => [w, w.replace(/ies$/, "y"), w.replace(/es$/, ""), w.replace(/s$/, "")];
  const last = words[words.length - 1];
  if (!last) return undefined;
  const before = words[words.length - 2];
  const candidates = [...(before ? singular(last).map((s) => `${before} ${s}`) : []), ...singular(last)];
  return candidates.find((c) => NOUN_KEYS.has(c)) as NounKey | undefined;
}

/** One thing a layer's functions act on, and the verbs they do it with, weighted by use. */
interface ActedOn {
  noun?: NounKey;
  phrases: Map<string, number>;
  verbs: Map<string, number>;
  modules: Set<string>;
  outsideCalls: number;
  /** Whether the thing is the one a module is named after, acted on by its bare-verb methods. */
  ownThing: boolean;
}

interface TopicEvidence {
  modules: Set<string>;
  uses: number;
  /** How often it is the thing a name is about (its last word), not a word describing that thing. */
  heads: number;
  forms: Map<string, number>;
  tails: Map<string, number>;
}

/** Who reaches a group through its entry points, when the group is an integration surface. */
function integrationAudiences(modules: readonly ArchitectureModuleEvidence[]): TriggerKind[] {
  const kinds = new Map<TriggerKind, number>();
  for (const m of modules) {
    if (m.triggerKind && INTEGRATION_ENTRY_KINDS.has(m.triggerKind)) kinds.set(m.triggerKind, (kinds.get(m.triggerKind) ?? 0) + 1);
  }
  const entries = Array.from(kinds.values()).reduce((a, b) => a + b, 0);
  if (kinds.size === 0 || entries / Math.max(1, modules.length) < 0.4) return [];
  return Array.from(kinds.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);
}

/** The specific outside systems a group talks to, when most of its modules talk to one. */
function accessedSystems(modules: readonly ArchitectureModuleEvidence[]): ExternalServiceKind[] {
  const systems = new Map<ExternalServiceKind, number>();
  for (const m of modules) {
    for (const k of m.externalSystems) if (k !== "filesystem") systems.set(k, (systems.get(k) ?? 0) + 1);
  }
  const touching = modules.filter((m) => m.externalSystems.some((k) => k !== "filesystem")).length;
  if (systems.size === 0 || touching / Math.max(1, modules.length) < 0.5) return [];
  const specific = Array.from(systems.entries()).filter(([k]) => !GENERIC_TRANSPORTS.has(k));
  const ranked = (specific.length > 0 ? specific : Array.from(systems.entries())).sort((a, b) => b[1] - a[1]);
  return ranked.filter(([, n]) => n * 2 >= ranked[0]![1]).slice(0, 3).map(([k]) => k);
}

class DeterministicArchitectureBuilder {
  private readonly titleByPath: Map<string, string>;
  private readonly kernel: Set<string>;
  private readonly namer: ResponsibilityNamer;
  /** Names layers in the code's language for their ids, so a layer keeps its id in every language. */
  private readonly idNamer: ResponsibilityNamer;

  constructor(private readonly evidence: ArchitectureEvidence) {
    this.titleByPath = new Map(evidence.modules.map((m) => [m.path, m.title]));
    this.kernel = new Set(evidence.modules.filter((m) => m.sharedKernel).map((m) => m.path));
    this.namer = new ResponsibilityNamer(evidence);
    const language = evidence.language ?? DEFAULT_LANGUAGE;
    this.idNamer =
      language === CODE_WORDS_LANGUAGE ? this.namer : new ResponsibilityNamer({ ...evidence, language: CODE_WORDS_LANGUAGE });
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
    const idNames =
      this.idNamer === this.namer ? names : this.idNamer.nameAll(ownGroups, ancestorNames, this.evidence.dependencies);
    const purposes = this.namer.describeAll(groups.map((g) => g.files), this.evidence.dependencies, depth);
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
      const idName = idNames[i]!;
      let id = parentId ? `${parentId}.${slugify(idName)}` : slugify(idName);
      if (id === ARCHITECTURE_ROOT_ID || id === TOOLING_LAYER_ID) id = `${id}-layer`;
      while (usedIds.has(id)) id = `${id}-${i + 1}`;
      usedIds.add(id);

      const purpose = purposes[i]!;

      const canSplit =
        group.files.length > ARCHITECTURE_LIMITS.leafTargetFiles && depth + 1 < ARCHITECTURE_LIMITS.maxDepth;
      const children = canSplit
        ? this.buildLevel(group.files, commonDir(group.files), depth + 1, id, new Set([...ancestorNames, idName]))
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

/** Plain-words reasons for calls between layers, for any tree (the deterministic one or the model's). */
export function plainCallReasons(evidence: ArchitectureEvidence): CallReasonWriter {
  const namer = new ResponsibilityNamer(evidence);
  return (callerFiles, calleeFiles) => namer.describeUse(callerFiles, calleeFiles);
}

/** The fallback model used immediately and whenever no AI is available. */
export function buildDeterministicArchitecture(evidence: ArchitectureEvidence): ArchitectureModel {
  const unitFiles = new Map(evidence.modules.map((m) => [m.path, [m.path]]));
  return finalizeArchitecture(
    buildDeterministicArchitectureDraft(evidence),
    evidence,
    unitFiles,
    "deterministic",
    plainCallReasons(evidence)
  );
}

/** `main` for `src/ui/main.tsx`: the stem of a file that starts a program, or undefined. */
function entryFileStem(filePath: string): string | undefined {
  const stem = path.posix.basename(filePath).replace(/\.[^.]+$/, "").toLowerCase();
  return /^(index|main|program)$/.test(stem) ? stem : undefined;
}
