import { createHash, randomUUID } from "node:crypto";
import { runCmd } from "./git-utils.js";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import {
  answerDeepQuestion,
  type CustomChangeApplier,
  type CustomQuestionRunner,
  type DeepQuestionOptions,
  detectEnvironmentCapabilities,
  executeAgentChanges,
  type KeptOutPart
} from "./agent-bridge.js";
import {
  applySemanticEnrichmentToSnapshot,
  computeSemanticSignature,
  loadCachedSemanticEnrichment,
  type PromptCompletionFn,
  runBackgroundSemanticEnrichment
} from "./ai-enricher.js";
import {
  type AnalyzedGraphResult,
  analyzeRepositoryGraph,
  type GraphProseContext,
  localizeGraphProse
} from "./analyzer/diff-engine.js";
import type { ParsedFileResult } from "./analyzer/polyglot-parser.js";
import { buildDeterministicArchitecture } from "./architecture-clustering.js";
import { type ArchitectureEvidence, collectArchitectureEvidence } from "./architecture-model.js";
import { readDesignDocs, type DesignDocSection } from "./design-docs.js";
import { collectRuntimeFacts, hasRuntimeFacts, type RuntimeFacts } from "./runtime-facts.js";

import {
  architectureNeedsAi,
  estimateArchitectureDuration,
  estimateSystemPictureDuration,
  forgetSystemPictureFailure,
  loadCachedArchitecture,
  refineArchitectureWithAi,
  systemFingerprintOf,
  systemPictureState
} from "./architecture-operation.js";
import { SharedAiRun } from "./shared-ai-run.js";
import { targetKey } from "./target-key.js";
import {
  deleteDesignDraft as deleteDesignDraftFile,
  loadDesignDraft,
  saveDesignDraft as saveDesignDraftFile
} from "./design-draft-store.js";
import {
  describeDesignErrors,
  designAffectedFiles,
  designEditInstruction,
  designLevelOf,
  MAX_INTENT_LENGTH,
  resolveDraftForAgent,
  summarizeDesignDelta,
  validateDesignDelta,
  withDraftPlacement,
  designEditKey,
  designEffectKey,
  draftBriefInstruction,
  MAX_PURPOSE_LENGTH,
  findDraftConflicts,
  layersOnLevel,
  memberModules,
  movedAwayBy
} from "./design-draft.js";
import { buildDraftOperationInput, fitSentence, runDraftOperation, type DraftOperationEdit } from "./draft-operation.js";

import { ARCHITECTURE_ROOT_ID, filesInLayer, findArchitectureLayer } from "./architecture-model.js";
import { synthesizeMainSystemFlow } from "./flow-synthesizer.js";
import { isInAnalysisIgnoredDir } from "./git-utils.js";
import { detectImprovements } from "./improvements.js";
import { produceAllMapLayers, withArchitectureOverlayCounts } from "./map-layers.js";
import { readProductNames, synthesizeScenariosWithCoverage } from "./scenario-synthesizer.js";
import { recordRecentTarget } from "./recent-targets.js";
import {
  buildStartsInput,
  buildWalkInput,
  createLayerNameIndex,
  createLayerPathIndex,
  fallbackSimulation,
  fallbackStarts,
  journeyCodeNames,
  mergeStarts,
  mergeWalk,
  readSimulationCache,
  runStartsOperation,
  runWalkOperation,
  simulationSignature,
  journeyContentFingerprint,
  writeSimulationCache,
  type StartsOperationOutput,
  type WalkOperationOutput
} from "./run-simulation.js";
import type { OperationPromptRunner } from "./comprehension-operation.js";
import {
  buildLayerExplanationInput,
  fallbackLayerExplanation,
  layerExplanationSignature,
  mergeLayerExplanation,
  readLayerExplanationCache,
  runLayerExplanationOperation,
  writeLayerExplanationCache,
  type LayerExplanationEvidence,
  type LayerExplanationOutput
} from "./layer-explanation.js";
import { AiRunQueue } from "./ai-run-queue.js";

/** Layer explanations the model writes at once; the rest wait, the newest selection first. */
const MAX_LAYER_EXPLANATION_RUNS = 2;
import { emptyTarget } from "./target-errors.js";
import { listForgeOpenPullRequests } from "./forge.js";
import { type ResolveTargetOptions, resolveTarget } from "./target-resolver.js";
import type {
  AgentRunState,
  ApplyChangesRequest,
  ArchitectureLayerNode,
  ArchitectureModel,
  ArchitectureRefinement,
  DeepQuestionRequest,
  DeepQuestionResponse,
  DesignDraft,
  DraftSeen,
  DesignDelta,
  DesignDraftEdit,
  DesignError,
  DraftScope,
  EnvironmentCapabilities,
  MoleCodeSnapshot,
  FlowScenario,
  LayerExplanationResponse,
  PinnedChangeItem,
  PullRequestSummary,
  ResolvedTarget,
  RunSimulationRequest,
  RunSimulationResponse,
  TargetLoadProgress,
  WalkthroughAnswer,
  WalkthroughStart,
  WalkthroughStartsResponse
} from "./types.js";
import { resolvePreferredLanguage } from "./language.js";
import { completePrompt } from "../providers/ai-provider.js";
import { loadSettings as loadStoreSettings } from "../providers/settings-store.js";
import {
  createTranslator,
  isLanguageCode,
  isWrittenIn,
  LANGUAGE_CODES,
  type LanguageCode,
  type Translator
} from "../i18n/index.js";

/**
 * A part the user kept out of a build, as the build checks it: its files, and the folders only its
 * files are in, all the way down (an agent's new file anywhere under one belongs to it too).
 */
export function keptOutPartOf(layer: ArchitectureLayerNode, model: ArchitectureModel): KeptOutPart {
  const files = filesInLayer(layer);
  const own = new Set(files);
  const foldersOf = (file: string): string[] => {
    const folders: string[] = [];
    for (let dir = path.posix.dirname(file.replace(/\\/g, "/")); dir !== "." && dir !== "/" && dir !== ""; dir = path.posix.dirname(dir)) folders.push(dir);
    return folders;
  };
  const shared = new Set(model.layers.flatMap(filesInLayer).filter((f) => !own.has(f)).flatMap(foldersOf));
  const owned = new Set(files.flatMap(foldersOf).filter((d) => !shared.has(d)));
  // The top owned folder is enough: the build checks a new path against every folder above it.
  return { name: layer.name, files, dirs: [...owned].filter((d) => !owned.has(path.posix.dirname(d))) };
}

/** One name, as edits are matched (a different case is the same name). */
const sameName = (a: string, b: string): boolean => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** Whether words say a name, as a whole word: "Api" is not in "rapid", nor "Core" in "score". */
function mentionsName(words: string, name: string): boolean {
  const word = name.toLocaleLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return name.length >= 3 && new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, "u").test(words.toLocaleLowerCase());
}

/** Which code a part elsewhere is, so a yes to changing it holds only for the code the user saw. */
function partPrint(layer: ArchitectureLayerNode | undefined): string {
  return layer ? createHash("sha1").update(filesInLayer(layer).slice().sort().join("\n")).digest("hex").slice(0, 16) : "";
}
/** The repository's design docs are read as a hint unless `MOLECODE_READ_DESIGN_DOCS=0` (code alone, as the evaluation reads it). */
function designDocsEnabled(): boolean {
  return process.env.MOLECODE_READ_DESIGN_DOCS !== "0";
}

/**
 * The previous AI map kept on screen while the AI reads again: its system picture stays only when
 * it was drawn from exactly this evidence, never over code it does not describe.
 */
function withoutStalePicture(model: ArchitectureModel, evidence: ArchitectureEvidence): ArchitectureModel {
  if (!model.system || model.systemFingerprint === systemFingerprintOf(evidence)) return model;
  const { system: _stale, systemFingerprint: _drawnFrom, ...tree } = model;
  return tree;
}

/** The AI reads' progress, on stderr unless `MOLECODE_AI_LOG=0`. */
function aiLog(message: string): void {
  if (process.env.MOLECODE_AI_LOG !== "0") process.stderr.write(`[molecode:ai] ${message}\n`);
}

/** How many revisions of a draft Undo can step back through. */
const MAX_DRAFT_REVISIONS = 20;

/** The draft as the map gets it: how far Undo can go, never the earlier revisions themselves. */
function draftForScreen(draft: DesignDraft | undefined): DesignDraft | undefined {
  if (!draft) return undefined;
  const { history, ...rest } = draft;
  return { ...rest, undoable: history?.length ?? 0 };
}

/**
 * A yes to a part elsewhere holds only for the files it had when the user said it: once the part
 * holds other files, the map shows it as not included, as the build treats it.
 */
function withLiveInclusions(draft: DesignDraft | undefined, model: ArchitectureModel | undefined): DesignDraft | undefined {
  if (!draft?.alsoAffects || !model) return draft;
  const live = (a: NonNullable<DesignDraft["alsoAffects"]>[number]) =>
    !a.included || a.includedPrint === partPrint(findArchitectureLayer(model, a.layerId));
  return draft.alsoAffects.every(live) ? draft : { ...draft, alsoAffects: draft.alsoAffects.map((a) => (live(a) ? a : { ...a, included: false })) };
}

type AlsoAffected = NonNullable<DesignDraft["alsoAffects"]>[number];

/** Both guards at once: every file and folder either keeps the build out of. */
function joinGuards(a: AlsoAffected["guard"], b: AlsoAffected["guard"]): AlsoAffected["guard"] {
  if (!a || !b) return a ?? b;
  return { name: a.name, files: [...new Set([...a.files, ...b.files])], dirs: [...new Set([...(a.dirs ?? []), ...(b.dirs ?? [])])] };
}

/**
 * Each part elsewhere with what the build is kept out of for it, as the map had it when the part was
 * named (or last let in or kept out): set once then, never grown since. The build adds what it holds now.
 */
function withGuards(entries: AlsoAffected[], model: ArchitectureModel | undefined): AlsoAffected[] {
  if (!model) return entries;
  return entries.map((a) => {
    if (a.guard) return a;
    const layer = findArchitectureLayer(model, a.layerId);
    return layer ? { ...a, guard: keptOutPartOf(layer, model) } : a;
  });
}

/**
 * The layers that now hold a part the map regrouped away (its id is gone, its files are not), deepest
 * first, never the draft's own level or its layers. Empty when nothing holds its files any more.
 */
function layersNowHolding(part: AlsoAffected, model: ArchitectureModel, levelId: string): ArchitectureLayerNode[] {
  if (findArchitectureLayer(model, part.layerId) || !part.guard) return [];
  const files = new Set(part.guard.files);
  const own = new Set([levelId, ...layersOnLevel(model, levelId).map((l) => l.id)]);
  const all: ArchitectureLayerNode[] = [];
  const walk = (layers: readonly ArchitectureLayerNode[]) => layers.forEach((l) => (all.push(l), walk(l.children)));
  walk(model.layers);
  const holders = all.filter((l) => filesInLayer(l).some((f) => files.has(f)));
  return holders.filter((l) => !own.has(l.id) && !l.children.some((c) => holders.includes(c)));
}

/**
 * Parts elsewhere as the map has them now: one regrouped away becomes the layers holding its files
 * (kept out, under its old guard too: the user never saw them named). One whose files are all gone
 * stays as its guard.
 */
export function rehomeAlsoAffected(entries: AlsoAffected[], model: ArchitectureModel, levelId: string): AlsoAffected[] {
  // One entry per layer, whichever comes first: a part listed for it keeps its own say, and the
  // guard of every part that lands on it joins in.
  const out = new Map<string, { entry: AlsoAffected; moved: boolean }>();
  const add = (entry: AlsoAffected, moved: boolean) => {
    const had = out.get(entry.layerId);
    if (!had) {
      out.set(entry.layerId, { entry, moved });
      return;
    }
    const base = had.moved && !moved ? entry : had.entry;
    const guard = joinGuards(had.entry.guard, entry.guard);
    out.set(entry.layerId, { entry: guard ? { ...base, guard } : base, moved: had.moved && moved });
  };
  for (const a of entries) {
    const holders = layersNowHolding(a, model, levelId);
    if (holders.length === 0) add(a, false);
    else for (const layer of holders) add({ layerId: layer.id, why: a.why, earlier: true, ...(a.guard ? { guard: a.guard } : {}) }, true);
  }
  return [...out.values()].map((o) => o.entry);
}

/**
 * Where a build of the draft may reach, as its brief takes it: a part the user let in only while it
 * holds the files they said yes to; every other part named, now or earlier, kept out.
 */
export function draftReach(draft: DesignDraft, model: ArchitectureModel): DesignDraft {
  return withLiveInclusions(draft, model) ?? draft;
}

/** What the build's check keeps it out of: each part not let in, by its files now and the ones it had. */
export function keptOutParts(draft: DesignDraft, model: ArchitectureModel): KeptOutPart[] {
  return (draftReach(draft, model).alsoAffects ?? [])
    .filter((a) => !a.included)
    .flatMap((a) => {
      const layer = findArchitectureLayer(model, a.layerId);
      const guard = joinGuards(layer ? keptOutPartOf(layer, model) : undefined, a.guard);
      return guard ? [{ name: layer?.name ?? guard.name, files: guard.files, ...(guard.dirs ? { dirs: guard.dirs } : {}) }] : [];
    });
}

export interface MoleCodeEngineOptions {
  initialTarget?: ResolveTargetOptions;
  watch?: boolean;
  forceWorkers?: boolean;
  questionRunner?: CustomQuestionRunner;
  changeApplier?: CustomChangeApplier;
  aiCompleteFn?: PromptCompletionFn;
  /** Writes design drafts; defaults to `aiCompleteFn`, else the provider the user chose. */
  draftCompleteFn?: PromptCompletionFn;
  /**
   * Language of every explanation. When absent it is read from the settings on each refresh
   * (`preferences.language`, where "auto" follows the system locale).
   */
  language?: LanguageCode;
  /**
   * Explain the other languages in the background once the current one is done, so switching
   * language is a cache swap. Defaults to on unless MOLECODE_DISABLE_LANGUAGE_PREFETCH=1; it never
   * runs without an AI.
   */
  prefetchLanguages?: boolean;
}

/** Least time between two file-count updates of a switch. */
const PROGRESS_INTERVAL_MS = 100;

/** Reports one switch's progress; `finish` says it is over, whether it worked or not. */
interface LoadProgressReporter {
  report: (update: Partial<Omit<TargetLoadProgress, "startedAt" | "input">>) => void;
  finish: () => void;
}

/** What reading the code produced: everything the prose is derived from, in no language. */
interface EngineAnalysis {
  target: ResolvedTarget;
  /** The commit the map was read from (HEAD for the working tree): a draft drawn on it is built on it. */
  commit: string;
  capabilities: EnvironmentCapabilities;
  /** Never handed out: every view works on its own copy. */
  graph: AnalyzedGraphResult;
  parsedHeadFiles: ParsedFileResult[];
  proseContext: GraphProseContext;
  productNames: string[];
  /** The project's own description (package.json, README), as written: evidence in any language. */
  projectDescription: string;
  /** What the code says about the running system (processes, routes, calls, stores), read deterministically. */
  runtime?: RuntimeFacts;
  /** The repository's own design docs, an optional hint (off with `MOLECODE_READ_DESIGN_DOCS=0`). */
  designDocs?: DesignDocSection[];
  prefetchScheduled: boolean;
  /**
   * Exactly which code this analysis read: the commits behind its refs (the working tree stays
   * `WORKING`) and each source file's content id. Taken when the code is read, never later.
   */
  revision: { head?: string; base?: string; files: Map<string, string> };
}

/** Whether two readings read exactly the same code of the same target: the same commits and file contents. */
function sameCodeRead(a: EngineAnalysis, b: EngineAnalysis): boolean {
  if (targetKey(a.target) !== targetKey(b.target)) return false;
  if (a.revision.head !== b.revision.head || a.revision.base !== b.revision.base) return false;
  if (a.revision.files.size !== b.revision.files.size) return false;
  for (const [file, content] of a.revision.files) if (b.revision.files.get(file) !== content) return false;
  return true;
}

/** The commits a target's refs point at now; a ref that can't be resolved (or `WORKING`) stays as named. */
async function resolveCommits(target: ResolvedTarget): Promise<{ head?: string; base?: string }> {
  const commitOf = async (ref: string | undefined): Promise<string | undefined> => {
    if (!ref || ref === "WORKING") return ref;
    const res = await runCmd("git", ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], target.repoPath, 5000);
    return res.code === 0 && res.stdout.trim() ? res.stdout.trim() : ref;
  };
  const [head, base] = await Promise.all([commitOf(target.headRef), commitOf(target.baseRef)]);
  return { head, base };
}

/** The map written in one language from one analysis, before it is shown. */
interface LanguageView {
  analysis: EngineAnalysis;
  language: LanguageCode;
  /** The snapshot without AI explanations, which the enrichment is run on. */
  plain: MoleCodeSnapshot;
  /** The snapshot with the cached AI explanations for this language, when there are any. */
  snapshot: MoleCodeSnapshot;
  evidence: ArchitectureEvidence;
  architecture: ArchitectureModel;
  semanticSignature: string;
  enriched: boolean;
}

function cleanHumanSentence(raw: string): string {
  const stripped = raw
    .replace(/!\[[^\]]*]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/`+/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!stripped) return "";
  const firstSentence =
    stripped.match(/^(.{18,165}?[.!?])(?:\s|$)/)?.[1] ?? stripped.slice(0, 160);
  return firstSentence.endsWith(".") ||
    firstSentence.endsWith("!") ||
    firstSentence.endsWith("?")
    ? firstSentence
    : `${firstSentence}.`;
}

/**
 * The project's own one-line description from package.json or the README, in whatever language the
 * project wrote it; empty when it has none.
 */
function readProjectDescription(repoPath: string, repoName: string): string {
  try {
    const pkgPath = path.join(repoPath, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
        description?: unknown;
      };
      if (typeof pkg.description === "string" && pkg.description.trim().length >= 16) {
        return `${repoName} — ${cleanHumanSentence(pkg.description)}`;
      }
    }
  } catch {
    // Ignore malformed package.json
  }

  try {
    const readmeCandidates = ["README.md", "readme.md", "Readme.md"];
    for (const name of readmeCandidates) {
      const p = path.join(repoPath, name);
      if (!fs.existsSync(p)) continue;
      const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (
          !trimmed ||
          trimmed.startsWith("#") ||
          trimmed.startsWith("![") ||
          trimmed.startsWith("[![") ||
          trimmed.startsWith(">") ||
          trimmed.startsWith("```") ||
          trimmed.startsWith("|") ||
          trimmed.startsWith("-")
        ) {
          continue;
        }
        const cleaned = cleanHumanSentence(trimmed);
        if (cleaned.length >= 24) {
          return cleaned.toLowerCase().startsWith(repoName.toLowerCase())
            ? cleaned
            : `${repoName} — ${cleaned}`;
        }
      }
    }
  } catch {
    // Ignore unreadable README
  }
  return "";
}

/**
 * The system's one-line purpose before the AI writes one: the project's own description when it
 * is written in the explanation language, otherwise what its main journeys do.
 */
function extractHumanProjectPurpose(
  description: string,
  repoName: string,
  scenarios: NonNullable<MoleCodeSnapshot["scenarios"]>,
  t: Translator
): string {
  if (description && isWrittenIn(description, t.language)) return description;
  // A title goes mid-sentence in lower case only in a script that has case; elsewhere (Hebrew) its
  // first word has no case and lowering it would only mangle code and product names in it.
  const inSentence = (title: string): string =>
    title.charAt(0).toLowerCase() !== title.charAt(0).toUpperCase() ? title.toLowerCase() : title;
  const primaryTitles = scenarios
    .filter((s) => !s.parentFlowId)
    .slice(0, 3)
    .map((s) => inSentence(s.title.replace(/\s+/g, " ").trim()));
  if (primaryTitles.length >= 2) {
    return t("fallback.system.handlesTwo", { repo: repoName, first: primaryTitles[0]!, second: primaryTitles[1]! });
  }
  if (primaryTitles.length === 1) {
    return t("fallback.system.runsOne", { repo: repoName, first: primaryTitles[0]! });
  }
  return "";
}

/**
 * One tree read per module set and language. The system picture is drawn after the tree, for the
 * newest runtime facts: a route saved during a tree read joins that read instead of starting another.
 */
function architectureRunKey(evidence: ArchitectureEvidence): string {
  return `${evidence.signature}:${evidence.language ?? ""}`;
}

export class MoleCodeEngine extends EventEmitter {
  private currentTargetOpts: ResolveTargetOptions;
  private snapshot: MoleCodeSnapshot | null = null;
  /** Last snapshot `refresh` emitted and its content, to skip emitting identical ones. */
  private lastRefreshSnapshot: MoleCodeSnapshot | null = null;
  private lastRefreshContentKey = "";
  private pinnedChanges: PinnedChangeItem[] = [];
  /** The design draft of the repository at `designDraftRepo`, read from disk once. */
  private designDraft: DesignDraft | undefined;
  private designDraftRepo = "";
  /** Target switches under way; a build admitted during one never moves the map afterwards. */
  private pendingSwitches = 0;
  /** The reading of the code each published snapshot came from. */
  private readonly readings = new WeakMap<MoleCodeSnapshot, object>();
  /** A re-read that found nothing changed, and the earlier reading it is the same as. */
  private readonly sameReading = new WeakMap<EngineAnalysis, object>();
  /** A build is running: one at a time, and the draft is frozen until it is done. */
  private building = false;
  /** The draft revision whose code moved since it was drawn (found at Build): shown as stale. */
  private movedDraft = "";
  /** Bumped by Cancel: a draft being written when it changes is thrown away when it lands. */
  private draftEpoch = 0;
  /** The request being drafted right now, so a second one waits for it instead of racing it. */
  private drafting: Promise<unknown> | null = null;
  private activeAgentRun?: AgentRunState;
  private watcher: fs.FSWatcher | null = null;
  private debounceTimer: NodeJS.Timeout | null = null;
  private readonly watchEnabled: boolean;
  private readonly forceWorkers?: boolean;
  private readonly questionRunner?: CustomQuestionRunner;
  private readonly changeApplier?: CustomChangeApplier;
  private readonly aiCompleteFn?: PromptCompletionFn;
  private readonly draftCompleteFn?: PromptCompletionFn;
  private fixedLanguage?: LanguageCode;
  private readonly prefetchOption?: boolean;
  private analysis?: EngineAnalysis;
  private architecture?: ArchitectureModel;
  private latestArchitectureEvidence?: ArchitectureEvidence;
  /** Signature (with language) of the semantic explanations the snapshot on screen should carry. */
  private currentSemanticSignature = "";
  private readonly architectureRuns = new Map<string, SharedAiRun>();
  /** When each running architecture read started and how long it is likely to take. */
  private readonly architectureRunClock = new Map<
    string,
    { startedAt: number; estimateMs?: number; attempt?: number; maxAttempts?: number }
  >();
  private readonly architectureFailures = new Set<string>();
  /** Whether the AI can refine the architecture of what is on screen. */
  private architectureAiAvailable = false;
  /** The deterministic tree of what is on screen, shown as the rough map if the AI read fails. */
  private deterministicArchitecture?: ArchitectureModel;
  private readonly semanticRuns = new Map<string, SharedAiRun>();
  /** The architecture read of the view on screen; other AI calls wait for it (`yieldToForegroundArchitecture`). */
  private foregroundArchitectureRead: Promise<unknown> = Promise.resolve();
  private readonly walkthroughRuns = new Map<string, Promise<unknown>>();
  /** Layer explanations being written: two at a time, the newest selection first (`AiRunQueue`). */
  private readonly layerExplanationRuns = new AiRunQueue<LayerExplanationOutput>(MAX_LAYER_EXPLANATION_RUNS);
  /** Explanations no answer passed for this session: asking again shows the short version until a retry. */
  private readonly layerExplanationFailures = new Set<string>();
  /** Explanations whose run waits for the architecture read of the map on screen. */
  private readonly layerExplanationsWaiting = new Set<string>();
  /** The evidence of each layer, worked out once per snapshot and language. */
  private readonly layerEvidenceMemo = new WeakMap<MoleCodeSnapshot, Map<string, Promise<LayerExplanationEvidence | null>>>();
  private disposed = false;
  /** Bumped by every switch: a read that started before it is stale and is not shown. */
  private readGeneration = 0;
  private lastLoadStartedAt = 0;
  constructor(options: MoleCodeEngineOptions = {}) {
    super();
    this.currentTargetOpts = options.initialTarget ?? { cwd: process.cwd() };
    this.watchEnabled = options.watch ?? true;
    this.forceWorkers = options.forceWorkers;
    this.questionRunner = options.questionRunner;
    this.changeApplier = options.changeApplier;
    this.aiCompleteFn = options.aiCompleteFn;
    this.draftCompleteFn = options.draftCompleteFn;
    this.fixedLanguage = options.language;
    this.prefetchOption = options.prefetchLanguages;
  }

  /** The language explanations are written in now: the fixed option, else the settings. */
  getLanguage(): LanguageCode {
    return this.fixedLanguage ?? resolvePreferredLanguage(loadStoreSettings().preferences.language);
  }

  async initialize(): Promise<MoleCodeSnapshot> {
    const snap = await this.refresh();
    if (this.watchEnabled) {
      this.setupWatcher(snap.target.repoPath);
    }
    this.rememberTarget(snap);
    return snap;
  }

  /**
   * Switches the map to another target. A path, branch or pull request is read in the loaded
   * repository (never the process's folder), and a target that fails to open, or has no code
   * where the map on screen has some, leaves the map on screen as it is.
   */
  async loadTarget(
    opts: ResolveTargetOptions,
    request: { requestId?: string } = {}
  ): Promise<MoleCodeSnapshot> {
    this.pendingSwitches += 1;
    try {
      return await this.switchTo(opts, request);
    } finally {
      this.pendingSwitches -= 1;
    }
  }

  private async switchTo(opts: ResolveTargetOptions, request: { requestId?: string } = {}): Promise<MoleCodeSnapshot> {
    const previous = this.currentTargetOpts;
    const next: ResolveTargetOptions = {
      cacheDir: previous.cacheDir,
      ...opts,
      cwd: opts.cwd ?? this.snapshot?.target.repoPath ?? previous.cwd
    };
    // Any read already under way (a watcher refresh, an earlier switch) is now stale.
    const generation = ++this.readGeneration;
    const progress = this.createLoadProgress(
      opts,
      request.requestId,
      () => generation === this.readGeneration
    );
    try {
      const analysis = await this.readCode(next, progress);
      if (generation !== this.readGeneration && this.snapshot) {
        // A later switch was asked for meanwhile; it decides what the map shows.
        return this.snapshot;
      }
      if (analysis.graph.nodes.length === 0 && (this.snapshot?.nodes.length ?? 0) > 0) {
        throw emptyTarget(analysis.target.repoPath);
      }
      progress.report({ phase: "analysing", done: undefined, total: undefined });
      this.currentTargetOpts = next;
      // A finished build belongs to the repository it ran in; another repository starts clean.
      if (
        this.activeAgentRun &&
        this.activeAgentRun.status !== "running" &&
        this.snapshot &&
        this.snapshot.target.repoPath !== analysis.target.repoPath
      ) {
        this.activeAgentRun = undefined;
      }
      this.commitAnalysis(analysis);
      const snap = this.present(this.buildView(analysis, this.getLanguage()), {
        skipIfUnchanged: true
      });
      if (this.watchEnabled) {
        this.setupWatcher(snap.target.repoPath);
      }
      this.rememberTarget(snap);
      return snap;
    } finally {
      progress.finish();
    }
  }

  /**
   * Says how far a switch is (`load-progress`): every step as it starts, and the file count at
   * most every PROGRESS_INTERVAL_MS, so a large repository does not flood the open maps.
   */
  private createLoadProgress(
    opts: ResolveTargetOptions,
    requestId: string | undefined,
    isCurrent: () => boolean
  ): LoadProgressReporter {
    // Strictly increasing, so two switches in the same millisecond still have their own id.
    this.lastLoadStartedAt = Math.max(Date.now(), this.lastLoadStartedAt + 1);
    const base = {
      startedAt: this.lastLoadStartedAt,
      requestId,
      input: opts.input?.trim() || opts.branch || (opts.pr !== undefined ? `#${opts.pr}` : "")
    };
    let current: TargetLoadProgress = { ...base, phase: "resolving" };
    let lastCountAt = 0;
    // A switch a later one replaced says nothing more, except that it is over.
    const emit = (): void => {
      if (isCurrent() || current.phase === "finished") this.emit("load-progress", current);
    };
    emit();
    return {
      report: (update) => {
        const phaseChanged = update.phase !== undefined && update.phase !== current.phase;
        current = { ...current, ...update };
        const now = Date.now();
        const complete = current.total !== undefined && current.done === current.total;
        if (phaseChanged || complete || now - lastCountAt >= PROGRESS_INTERVAL_MS) {
          lastCountAt = now;
          emit();
        }
      },
      finish: () => {
        current = { ...current, phase: "finished" };
        emit();
      }
    };
  }

  /** Adds a target with code to the recently opened list; a failed write never fails a load. */
  private rememberTarget(snap: MoleCodeSnapshot): void {
    if (snap.nodes.length === 0) return;
    try {
      recordRecentTarget(snap.target);
    } catch {
      // The list is a convenience; a read-only settings folder must not break the map.
    }
  }

  /**
   * Which reading of the code a snapshot shows (the same object for every snapshot of it), so a
   * detail asked for from one map is answered from that reading or refused.
   */
  analysisOf(snapshot: MoleCodeSnapshot): object | undefined {
    return this.readings.get(snapshot);
  }

  /** The snapshot on screen now, if one was made; never starts a read. */
  get currentSnapshot(): MoleCodeSnapshot | null {
    return this.snapshot;
  }

  async getSnapshot(): Promise<MoleCodeSnapshot> {
    if (!this.snapshot) {
      return this.initialize();
    }
    return this.snapshot;
  }

  async refresh(): Promise<MoleCodeSnapshot> {
    const generation = this.readGeneration;
    const targetOpts = this.currentTargetOpts;
    const analysis = await this.readCode(targetOpts);
    // A switch started while this read ran (or committed while it ran, if it started first): its
    // target, not this one, goes on screen.
    if ((generation !== this.readGeneration || targetOpts !== this.currentTargetOpts) && this.snapshot) {
      // A switch started while this read ran: its target, not this one, goes on screen.
      return this.snapshot;
    }
    this.commitAnalysis(analysis);
    const view = this.buildView(analysis, this.getLanguage());
    return this.present(view, { skipIfUnchanged: true });
  }

  /**
   * Shows the explanations in another language without analysing the code again: the prose is
   * re-derived from the current analysis, taken from that language's caches when it was explained
   * before, else written by the localized fallback and published at once while the AI text in
   * that language streams in over later snapshots. Without a language it follows the settings.
   */
  async switchLanguage(language?: LanguageCode): Promise<MoleCodeSnapshot> {
    if (language && this.fixedLanguage) this.fixedLanguage = language;
    const target = language ?? this.getLanguage();
    if (!this.analysis) return this.refresh();
    if (this.snapshot && this.snapshot.language === target) return this.snapshot;
    return this.present(this.buildView(this.analysis, target), { skipIfUnchanged: false });
  }

  /**
   * Makes an analysis the current one. A reading of exactly the same code of the same target (the
   * watcher reading again after a save that changed nothing, with the map republished meanwhile)
   * is the same reading: what was asked or opened from the map before still belongs to it.
   */
  private commitAnalysis(analysis: EngineAnalysis): void {
    const before = this.analysis;
    if (before && before !== analysis && sameCodeRead(before, analysis)) {
      this.sameReading.set(analysis, this.sameReading.get(before) ?? before);
    }
    this.analysis = analysis;
    this.emit("analysis", { target: analysis.target });
  }

  /** Resolves a target and reads its code without changing what the engine shows. */
  private async readCode(
    targetOpts: ResolveTargetOptions,
    progress?: LoadProgressReporter
  ): Promise<EngineAnalysis> {
    // The open pull requests are a network call; they are listed while the code is read.
    const resolvedTarget = await resolveTarget(targetOpts, { listOpenPullRequests: false });
    progress?.report({ phase: "reading", repoName: resolvedTarget.repoName });
    // Pinned before the code is read, so the map and the commit a draft records always agree; a
    // committed target is read at exactly that commit, so a ref moving mid-read cannot split them.
    const commit = await this.reviewedCommit(resolvedTarget);
    // The base is pinned the same way, once: the analysis compares against it and the walkthrough's
    // cache is keyed on these same commits.
    const base = (await resolveCommits({ ...resolvedTarget, headRef: "WORKING" })).base;
    const readAt = {
      ...resolvedTarget,
      ...(commit && resolvedTarget.kind !== "working" ? { headRef: commit } : {}),
      ...(base ? { baseRef: base } : {})
    };
    const openPullRequests = listForgeOpenPullRequests(resolvedTarget.repoPath, resolvedTarget.forge).catch(
      () => []
    );
    const [analysis, capabilities, runtime, designDocs] = await Promise.all([
      analyzeRepositoryGraph(readAt, {
        forceWorkers: this.forceWorkers,
        onProgress: progress ? (done, total) => progress.report({ phase: "reading", done, total }) : undefined,
        onComparing: progress
          ? () => progress.report({ phase: "comparing", done: undefined, total: undefined })
          : undefined,
        onBuilding: progress
          ? async () => {
              progress.report({ phase: "analysing", done: undefined, total: undefined });
              // Working out the map holds the event loop for a while: let the step go out first.
              await new Promise<void>((resolve) => setImmediate(resolve));
            }
          : undefined
      }),
      detectEnvironmentCapabilities(resolvedTarget.repoPath, resolvedTarget.forge),
      // Read beside the graph: routes, clients, hosts and stores say how the system runs.
      // Both read the same code as the graph: the commit a pull request or branch is read at, or the working tree.
      collectRuntimeFacts(resolvedTarget.repoPath, { revision: readAt.headRef, log: aiLog }).catch(() => undefined),
      designDocsEnabled() ? readDesignDocs(resolvedTarget.repoPath, readAt.headRef).catch(() => []) : Promise.resolve([])
    ]);
    // The map never waits for the forge: pull requests that arrive later join the target on screen.
    const listed = await Promise.race([openPullRequests, Promise.resolve(null)]);
    if (listed) {
      resolvedTarget.openPullRequests = listed;
    } else {
      void openPullRequests.then((prs) => this.addOpenPullRequests(resolvedTarget, prs));
    }
    return {
      target: resolvedTarget,
      commit,
      capabilities,
      graph: analysis.graph,
      parsedHeadFiles: analysis.parsedHeadFiles,
      proseContext: analysis.proseContext,
      productNames: readProductNames(resolvedTarget.repoPath),
      projectDescription: readProjectDescription(resolvedTarget.repoPath, resolvedTarget.repoName),
      // A library with no running system to speak of has no runtime facts, and no system picture to draw.
      ...(hasRuntimeFacts(runtime) ? { runtime } : {}),
      designDocs,
      prefetchScheduled: false,
      revision: { head: readAt.headRef, base: readAt.baseRef, files: analysis.headFileVersions }
    };
  }

  /**
   * Everything the map says, in one language, derived from an analysis without touching it: the
   * graph is copied, its prose written in that language, and the flows, improvements, architecture
   * and cached AI explanations for that language are laid over it. Nothing is published here.
   */
  private buildView(analysis: EngineAnalysis, language: LanguageCode): LanguageView {
    const t = createTranslator(language);
    const resolvedTarget = analysis.target;
    const graph = structuredClone(analysis.graph);
    localizeGraphProse(graph, analysis.proseContext, language);
    const mainFlow = synthesizeMainSystemFlow(
      resolvedTarget.repoName,
      graph.nodes,
      graph.edges,
      language
    );
    const improvements = detectImprovements(
      graph.nodes,
      graph.edges,
      mainFlow.stages,
      analysis.parsedHeadFiles,
      graph.allFilePaths,
      language
    );

    // Propagate improvementIds onto matching Level-2 SubFlows
    const nodeImpMap = new Map(graph.nodes.map((n) => [n.id, n.improvementIds]));
    for (const sf of mainFlow.subFlows) {
      const sfImps = new Set<string>();
      for (const nid of sf.nodeIds) {
        for (const impId of nodeImpMap.get(nid) ?? []) {
          sfImps.add(impId);
        }
      }
      sf.improvementIds = Array.from(sfImps);
    }

    const { scenarios, flowCoverage } = synthesizeScenariosWithCoverage(
      resolvedTarget.repoName,
      graph.nodes,
      graph.edges,
      { productNames: analysis.productNames, language }
    );

    // Ground initial system one-line purpose in real project metadata / natural journey summary before AI finishes!
    const groundedPurpose = extractHumanProjectPurpose(
      analysis.projectDescription,
      resolvedTarget.repoName,
      scenarios,
      t
    );
    if (groundedPurpose) {
      mainFlow.narrative = groundedPurpose;
    }

    const addedNodes = graph.nodes.filter((n) => n.diffStatus === "added").length;
    const modifiedNodes = graph.nodes.filter((n) => n.diffStatus === "modified").length;
    const removedNodes = graph.nodes.filter((n) => n.diffStatus === "removed").length;
    const blastRadiusNodes = graph.nodes.filter((n) => n.inBlastRadius).length;

    let snapshot: MoleCodeSnapshot = {
      generatedAt: new Date().toISOString(),
      language,
      target: resolvedTarget,
      capabilities: analysis.capabilities,
      stats: {
        totalFiles: graph.totalFiles,
        totalNodes: graph.nodes.length,
        totalEdges: graph.edges.length,
        addedNodes,
        modifiedNodes,
        removedNodes,
        blastRadiusNodes,
        improvementsCount: improvements.length
      },
      mainFlow,
      nodes: graph.nodes,
      edges: graph.edges,
      subsystems: graph.subsystems,
      scenarios,
      flowCoverage,
      improvements,
      pinnedChanges: [...this.pinnedChanges],
      activeAgentRun: this.activeAgentRun
    };

    // The architecture reads the project's own description whatever language it is in; whether it
    // can be shown as a purpose is decided where it is shown.
    const evidence = collectArchitectureEvidence(snapshot);
    if (analysis.projectDescription) evidence.projectPurpose = analysis.projectDescription;
    if (analysis.runtime) evidence.runtime = analysis.runtime;
    if (analysis.designDocs && analysis.designDocs.length > 0) evidence.designDocs = analysis.designDocs;
    const architecture = loadCachedArchitecture(evidence) ?? buildDeterministicArchitecture(evidence);
    const semanticSignature = computeSemanticSignature(snapshot);
    const enrichment = loadCachedSemanticEnrichment(semanticSignature);
    // The AI explanations are laid over the snapshot they were written for; the enrichment run
    // needs the snapshot without them.
    const plain = snapshot;
    if (enrichment) snapshot = applySemanticEnrichmentToSnapshot(snapshot, enrichment);
    return { analysis, language, plain, snapshot, evidence, architecture, semanticSignature, enriched: Boolean(enrichment) };
  }

  /**
   * Makes a view the one on screen: its architecture and snapshot are published at once, and the
   * AI explanations it does not have yet start in the background and stream in when they land.
   */
  private present(view: LanguageView, options: { skipIfUnchanged: boolean }): MoleCodeSnapshot {
    const previous = this.architecture;
    const sameTarget =
      this.snapshot !== null && targetKey(this.snapshot.target) === targetKey(view.analysis.target);
    const sameLanguage = this.snapshot?.language === view.language;
    this.latestArchitectureEvidence = view.evidence;
    this.currentSemanticSignature = view.semanticSignature;
    this.architectureAiAvailable =
      this.aiAvailable(view.analysis) && !(process.env.MOLECODE_DISABLE_BG_AI === "1" && !this.aiCompleteFn);
    // A read that failed in the background (another language, prepared ahead) gets a real try once
    // it is the one on screen.
    if (!sameTarget || !sameLanguage) this.architectureFailures.delete(architectureRunKey(view.evidence));
    // When an edit adds or removes files, or the language changes, the AI map on screen stays
    // while the AI reads again, instead of the map turning into a wait or a rough guess.
    const keepPrevious =
      sameTarget &&
      previous?.source === "ai" &&
      view.architecture.source === "deterministic" &&
      this.architectureAiAvailable &&
      architectureNeedsAi(view.evidence) &&
      !this.architectureFailures.has(architectureRunKey(view.evidence));
    this.architecture = keepPrevious ? withoutStalePicture(previous, view.evidence) : view.architecture;
    this.deterministicArchitecture = view.architecture;

    const primary: Array<Promise<unknown>> = [];
    if (this.aiAvailable(view.analysis)) {
      // The first map waits for the architecture tree, so its call goes first and alone: the
      // semantic enrichment starts only once it lands, instead of competing with it for the provider.
      const evidence = view.evidence;
      const architectureRead =
        view.architecture.source === "deterministic" || systemPictureState(evidence) === "missing"
          ? this.refineArchitectureInBackground(evidence, view.analysis.target.repoPath, this.architectureOnScreen(evidence))
          : Promise.resolve();
      this.foregroundArchitectureRead = architectureRead;
      primary.push(architectureRead);
      if (!view.enriched) {
        // A view no longer on screen gets its enrichment when it is shown again.
        const onScreen = (): boolean => this.currentSemanticSignature === view.semanticSignature;
        primary.push(
          architectureRead.then(() => {
            if (this.disposed || !onScreen()) return;
            return this.enrichInBackground(view.plain, view.semanticSignature, onScreen);
          })
        );
      }
    }
    this.schedulePrefetch(view.analysis, primary);

    // A refresh that changes nothing (a save without edits, a file the analysis ignores)
    // must not push a snapshot: every push re-renders the whole map in the browser.
    const composed = this.compose(view.snapshot);
    const contentKey = JSON.stringify({ ...composed, generatedAt: undefined });
    if (
      options.skipIfUnchanged &&
      this.snapshot !== null &&
      this.snapshot === this.lastRefreshSnapshot &&
      contentKey === this.lastRefreshContentKey
    ) {
      // Nothing changed: this read is the same reading as the map kept on screen.
      const kept = this.readings.get(this.snapshot);
      if (kept) this.sameReading.set(view.analysis, kept);
      return this.snapshot;
    }
    this.snapshot = composed;
    this.lastRefreshSnapshot = composed;
    this.lastRefreshContentKey = contentKey;
    // Explanations of another reading are nobody's now: dropped before they start, or stopped.
    this.layerExplanationRuns.prune();
    this.emit("snapshot", composed);
    return composed;
  }

  private aiAvailable(analysis: EngineAnalysis): boolean {
    return (
      Boolean(this.aiCompleteFn) ||
      (this.watchEnabled && analysis.capabilities.agents.preferredProvider !== "deterministic-structural")
    );
  }

  /**
   * One semantic enrichment per snapshot signature (which includes the language), shared by
   * whoever asks for it: it goes on while any of them still wants it, and what it writes is
   * published only while that signature is on screen. A run that stops because nobody wants it
   * leaves at once, so asking again starts a fresh one.
   */
  private enrichInBackground(
    snapshot: MoleCodeSnapshot,
    signature: string,
    stillWanted: () => boolean,
    concurrency?: number
  ): Promise<unknown> {
    const running = this.semanticRuns.get(signature);
    if (running) return running.join(stillWanted);
    const shared = new SharedAiRun(stillWanted);
    const leave = (): void => {
      if (this.semanticRuns.get(signature) === shared) this.semanticRuns.delete(signature);
    };
    const run: Promise<unknown> = runBackgroundSemanticEnrichment(snapshot, signature, {
      completeFn: this.aiCompleteFn,
      concurrency,
      beforeEachCall: async () => {
        await this.yieldToForegroundArchitecture();
        const wanted = !this.disposed && shared.wanted();
        if (!wanted) leave();
        return wanted;
      },
      onPartialSnapshot: (partialSnap) => {
        if (this.currentSemanticSignature === signature) this.publish(partialSnap);
      }
    })
      .catch(() => null)
      .then((enriched) => {
        leave();
        if (enriched && this.snapshot && this.currentSemanticSignature === signature) {
          this.publish(applySemanticEnrichmentToSnapshot(this.snapshot, enriched));
        }
      });
    this.semanticRuns.set(signature, shared.start(run));
    return run;
  }

  /**
   * Waits until no architecture read for the view on screen is in flight. The first map is drawn
   * from that tree, so every other AI call (enrichment shards, other languages) gives it the
   * provider to itself, including after a switch starts a new one.
   */
  private async yieldToForegroundArchitecture(): Promise<void> {
    for (let read = this.foregroundArchitectureRead; ; read = this.foregroundArchitectureRead) {
      await read;
      if (read === this.foregroundArchitectureRead) return;
    }
  }

  /**
   * Explains the other languages in advance, once the language on screen is done: one language at
   * a time with a single AI call in flight, each result cached for its language, so switching later
   * is a cache swap. Skipped when no AI is available or prefetching is turned off.
   */
  private schedulePrefetch(analysis: EngineAnalysis, primary: Array<Promise<unknown>>): void {
    if (analysis.prefetchScheduled || !this.prefetchEnabled(analysis)) return;
    analysis.prefetchScheduled = true;
    void Promise.allSettled(primary).then(() => this.prefetchOtherLanguages(analysis));
  }

  private prefetchEnabled(analysis: EngineAnalysis): boolean {
    if (!this.aiAvailable(analysis)) return false;
    if (process.env.MOLECODE_DISABLE_BG_AI === "1" && !this.aiCompleteFn) return false;
    return this.prefetchOption ?? process.env.MOLECODE_DISABLE_LANGUAGE_PREFETCH !== "1";
  }

  private async prefetchOtherLanguages(analysis: EngineAnalysis): Promise<void> {
    for (const language of LANGUAGE_CODES) {
      if (this.disposed || this.analysis !== analysis) return;
      if (language === this.snapshot?.language) continue;
      const view = this.buildView(analysis, language);
      const stillWanted = (): boolean => !this.disposed && this.analysis === analysis;
      if (view.architecture.source === "deterministic" || systemPictureState(view.evidence) === "missing") {
        await this.yieldToForegroundArchitecture();
        if (!stillWanted()) return;
        await this.refineArchitectureInBackground(view.evidence, analysis.target.repoPath, stillWanted);
      }
      if (!view.enriched && stillWanted()) await this.enrichInBackground(view.plain, view.semanticSignature, stillWanted, 1);
    }
  }

  /** Adds pull requests listed after the map went on screen, while that target is still shown. */
  private addOpenPullRequests(target: ResolvedTarget, prs: PullRequestSummary[]): void {
    target.openPullRequests = prs;
    if (prs.length === 0 || this.disposed || !this.snapshot || this.analysis?.target !== target) return;
    this.publish({ ...this.snapshot, target: { ...this.snapshot.target, openPullRequests: prs } });
  }

  /** Stores and broadcasts a snapshot carrying the engine's live state (pins, agent run, architecture). */
  private publish(base: MoleCodeSnapshot): void {
    this.snapshot = this.compose(base);
    this.emit("snapshot", this.snapshot);
  }

  private compose(base: MoleCodeSnapshot): MoleCodeSnapshot {
    const refinement = this.architectureRefinement();
    const composed: MoleCodeSnapshot = {
      ...base,
      pinnedChanges: [...this.pinnedChanges],
      activeAgentRun: this.activeAgentRun,
      architecture: this.architecture && refinement ? { ...this.architecture, refinement } : this.architecture,
      designDraft: withLiveInclusions(draftForScreen(this.draftOf(base.target.repoPath)), this.architecture)
    };
    // A snapshot re-composed from one on screen (a draft, a build's progress) belongs to the same
    // reading of the code as it; a new view belongs to the reading it was built from.
    const reading = this.readings.get(base) ?? (this.analysis && (this.sameReading.get(this.analysis) ?? this.analysis));
    if (reading) this.readings.set(composed, reading);
    if (composed.designDraft) {
      const placed = withDraftPlacement(composed.designDraft, this.architecture);
      // Code that moved under the draft, or layers regrouped since it was drawn (the same ids holding
      // other modules), make it stale too, so the bar offers Draw again.
      const moved = this.codeMovedUnder(placed) || this.regrouped(placed);
      composed.designDraft = moved ? { ...placed, stale: true } : placed;
    }
    composed.architecture = withArchitectureOverlayCounts(composed);
    composed.layers = produceAllMapLayers(composed);
    return composed;
  }

  /**
   * Whether the AI is still reading the code for the tree on screen, or can't. Only a deterministic
   * tree that has behaviour to organise gets one; an AI tree, or one with nothing to organise, is final.
   */
  private architectureRefinement(): ArchitectureRefinement | undefined {
    const model = this.architecture;
    const evidence = this.latestArchitectureEvidence;
    if (!model || !evidence || !architectureNeedsAi(evidence)) return undefined;
    const key = architectureRunKey(evidence);
    // An AI tree is final unless it is the previous one, kept on screen while the AI reads again
    // (files were added or removed, or the language changed).
    const updating =
      model.source === "ai" &&
      (model.signature !== evidence.signature ||
        (model.language !== undefined && evidence.language !== undefined && model.language !== evidence.language));
    const clock = this.architectureRunClock.get(key);
    if (model.source === "ai" && !updating) {
      // The AI's tree is on screen; only the system picture around it may still be coming, or have failed.
      if (!evidence.runtime || model.system) return undefined;
      if (clock) return { state: "reading", ...clock, moduleCount: evidence.modules.length, updating: true, drawingPicture: true };
      return systemPictureState(evidence) === "failed" ? { state: "failed", updating: true, drawingPicture: true } : undefined;
    }
    if (clock) {
      return { state: "reading", ...clock, moduleCount: evidence.modules.length, ...(updating ? { updating } : {}) };
    }
    if (updating) return undefined;
    if (this.architectureFailures.has(key)) return { state: "failed" };
    return this.architectureAiAvailable ? undefined : { state: "unavailable" };
  }

  /** Whether the architecture of this evidence is the one on screen (a read for it is still wanted). */
  private architectureOnScreen(evidence: ArchitectureEvidence): () => boolean {
    return () =>
      this.latestArchitectureEvidence?.signature === evidence.signature &&
      this.latestArchitectureEvidence.language === evidence.language;
  }

  /**
   * Reads the architecture with AI again after it failed: the failure is forgotten and the read
   * starts over, ahead of the other AI calls. Returns false when no AI can read it.
   */
  retryArchitecture(): boolean {
    const evidence = this.latestArchitectureEvidence;
    if (!evidence || !this.architectureAiAvailable || !this.snapshot) return false;
    this.architectureFailures.delete(architectureRunKey(evidence));
    forgetSystemPictureFailure(evidence);
    const read = this.refineArchitectureInBackground(
      evidence,
      this.snapshot.target.repoPath,
      this.architectureOnScreen(evidence)
    );
    this.foregroundArchitectureRead = read;
    this.publish(this.snapshot);
    return true;
  }

  /**
   * Runs the AI architecture operation once per module set and language, shared by whoever asks
   * for it, and swaps the refined tree in when it lands, as long as the repository still has the
   * same modules and that language is the one on screen. It makes no further attempt once nobody
   * wants the tree (the view left the screen and no prefetch waits for it); a read stopped that
   * way is not a failure, so asking again starts a fresh one. While it runs, the map's progress
   * line reads its clock: when it started, about how long it takes, the round it is on.
   */
  private refineArchitectureInBackground(
    evidence: ArchitectureEvidence,
    repoPath: string,
    stillWanted: () => boolean
  ): Promise<void> {
    const runKey = architectureRunKey(evidence);
    const running = this.architectureRuns.get(runKey);
    if (running) return running.join(stillWanted) as Promise<void>;
    if (
      (process.env.MOLECODE_DISABLE_BG_AI === "1" && !this.aiCompleteFn) ||
      this.architectureFailures.has(runKey) ||
      !architectureNeedsAi(evidence)
    ) {
      return Promise.resolve();
    }
    const shared = new SharedAiRun(stillWanted);
    let stopped = false;
    const leave = (): void => {
      if (this.architectureRuns.get(runKey) !== shared) return;
      this.architectureRuns.delete(runKey);
      this.architectureRunClock.delete(runKey);
    };
    // With the AI's tree already kept, only the picture is drawn: it says about how long that takes.
    const pictureOnly = loadCachedArchitecture(evidence) !== null;
    this.architectureRunClock.set(runKey, {
      startedAt: Date.now(),
      estimateMs: pictureOnly ? estimateSystemPictureDuration() : estimateArchitectureDuration(evidence.modules.length)
    });
    const run = refineArchitectureWithAi(evidence, this.aiCompleteFn ?? completePrompt, {
      cwd: repoPath,
      log: aiLog,
      beforeEachCall: async () => {
        stopped = this.disposed || !shared.wanted();
        if (stopped) leave();
        return !stopped;
      },
      // A second round means the AI is fixing its own draft: the progress line says so.
      onAttempt: (attempt, maxAttempts) => {
        const clock = this.architectureRunClock.get(runKey);
        if (!clock || attempt === 1) return;
        this.architectureRunClock.set(runKey, { ...clock, attempt, maxAttempts });
        const latest = this.latestArchitectureEvidence;
        if (latest && this.snapshot && architectureRunKey(latest) === runKey) this.publish(this.snapshot);
      }
    })
      .catch(() => null)
      .then((model) => {
        leave();
        const latest = this.latestArchitectureEvidence;
        const onScreen = Boolean(latest && this.snapshot && architectureRunKey(latest) === runKey);
        if (!model) {
          if (stopped) return;
          this.architectureFailures.add(runKey);
          // The map was waiting for this read, or showed the previous AI map meanwhile (which lacks
          // the files added since): show the rough map of the code as it is, said to be rough,
          // with Try again.
          if (onScreen) {
            if (this.deterministicArchitecture?.signature === latest!.signature) {
              this.architecture = this.deterministicArchitecture;
            }
            this.publish(this.snapshot!);
          }
          return;
        }
        if (!onScreen || latest!.signature !== model.signature) return;
        this.architecture = withoutStalePicture(loadCachedArchitecture(latest!) ?? model, latest!);
        this.publish(this.snapshot!);
        // The runtime facts changed while this read ran (a route saved midway): draw the picture
        // once more, for the code as it is now. The tree is kept, so only the picture is asked for.
        const newer =
          latest!.runtime !== undefined &&
          systemFingerprintOf(latest!) !== systemFingerprintOf(evidence) &&
          systemPictureState(latest!) === "missing";
        if (newer) {
          void this.refineArchitectureInBackground(latest!, this.snapshot!.target.repoPath, this.architectureOnScreen(latest!));
        }
      });
    this.architectureRuns.set(runKey, shared.start(run));
    return run;
  }

  /** The design draft of a repository, read from MoleCode's folder once and kept in step after. */
  private draftOf(repoPath: string): DesignDraft | undefined {
    if (this.designDraftRepo !== repoPath) {
      this.designDraftRepo = repoPath;
      this.designDraft = loadDesignDraft(repoPath);
    }
    return this.designDraft;
  }

  private makeEdit(delta: DesignDraftEdit["delta"], reason: string, model: ArchitectureModel, t: Translator): DesignDraftEdit {
    return {
      id: `edit-${randomUUID().replace(/-/g, "").slice(0, 8)}`,
      delta,
      reason,
      summary: summarizeDesignDelta(delta, model, t),
      affectedFiles: designAffectedFiles(delta, model)
    };
  }

  getDesignDraft(): DesignDraft | undefined {
    return this.snapshot?.designDraft;
  }

  private draftError(errors: DesignError[]): { ok: false; errors: DesignError[]; message: string } {
    return { ok: false, errors, message: describeDesignErrors(errors, createTranslator(this.getLanguage())) };
  }

  /**
   * Turns what the user asked for into the repository's draft: a new draft on the level they are
   * looking at, or the open draft revised in place. The AI operation draws the edits; without a
   * working model the draft keeps the user's words as one behaviour change on what they pointed at.
   */
  async draftChange(req: {
    levelId?: string;
    scope?: DraftScope;
    intent: unknown;
  }): Promise<{ ok: true; draft: DesignDraft } | { ok: false; errors: DesignError[]; message: string }> {
    // Asked of what the map showed then: a Stop or a switch while it waits its turn ends it too.
    if (this.building) return this.draftError([{ code: "draftChanged" }]);
    const admitted = { epoch: this.draftEpoch, map: this.mapKey() };
    while (this.drafting) await this.drafting.catch(() => undefined);
    if (this.building) return this.draftError([{ code: "draftChanged" }]);
    if (admitted.epoch !== this.draftEpoch) return this.draftError([{ code: "draftCancelled" }]);
    if (admitted.map !== this.mapKey()) return this.draftError([{ code: "mapChanged" }]);
    const run = this.writeDraft(req);
    this.drafting = run;
    try {
      return await run;
    } finally {
      if (this.drafting === run) this.drafting = null;
    }
  }

  private async writeDraft(
    req: { levelId?: string; scope?: DraftScope; intent: unknown },
    /** A draft the map no longer fits, drawn again from what the user asked for. */
    redraw?: DesignDraft
  ): Promise<{ ok: true; draft: DesignDraft } | { ok: false; errors: DesignError[]; message: string }> {
    const snapshot = this.snapshot;
    const model = this.architecture;
    if (!snapshot || !model || model.layers.length === 0) return this.draftError([{ code: "unknownLayer" }]);
    const intent = typeof req.intent === "string" ? req.intent.replace(/\s+/g, " ").trim().slice(0, MAX_INTENT_LENGTH) : "";
    if (!intent) return this.draftError([{ code: "intentEmpty" }]);
    const repoPath = snapshot.target.repoPath;
    const language = this.getLanguage();
    const t = createTranslator(language);
    const current = this.draftOf(repoPath);
    // A draft that no longer fits (its layers gone or regrouped, its code moved) is drawn again or
    // discarded first: refining it would carry edits the user reviewed on another map.
    const currentStale =
      current && (withDraftPlacement(current, model).stale || this.regrouped(current) || this.codeMovedUnder(current));
    if (!redraw && currentStale) return this.draftError([{ code: "draftStale" }]);
    const usable = !redraw && current ? current : undefined;
    const earlier = redraw ? redraw.intents.slice(0, -1) : (usable?.intents ?? []);
    const placed = this.placeDraft(model, req.levelId, req.scope);
    // A draft lives on one level: asking from another level never quietly widens it.
    if (usable && placed.levelId !== usable.levelId) {
      const where = usable.levelId === ARCHITECTURE_ROOT_ID ? snapshot.target.repoName : (findArchitectureLayer(model, usable.levelId)?.name ?? usable.levelId);
      return this.draftError([{ code: "draftElsewhere", subject: where }]);
    }
    // Pointing at something off the level is refused, never quietly widened to the whole level; a
    // redraw keeps what it can of the scope it had (a layer that is gone leaves the whole level).
    const scopeLevel = usable ? usable.levelId : placed.levelId;
    if (!redraw && !this.pointsOnLevel(model, scopeLevel, usable ? req.scope : placedScopeOf(req.scope, placed.scope))) {
      return this.draftError([{ code: "scopeOffLevel" }]);
    }
    const { levelId, scope } = usable
      ? { levelId: usable.levelId, scope: this.scopeOnLevel(model, usable.levelId, req.scope) ?? { kind: "level" as const } }
      : placed;
    const dropped = (redraw ?? usable)?.dropped ?? [];
    const startedFrom = current?.updatedAt;
    const epoch = this.draftEpoch;
    const mapKey = this.mapKey();
    // The code the map was read from as they ask: what the agent will build on.
    const baseCommit = this.analysis?.target.repoPath === repoPath ? this.analysis.commit : "";
    const input = buildDraftOperationInput({
      model,
      levelId,
      systemName: snapshot.target.repoName,
      scope,
      requests: [...earlier, intent],
      language,
      ...(usable
        ? {
            current: {
              understood: usable.understood,
              edits: usable.edits.map((e) => ({ delta: e.delta, reason: e.reason })),
              ...(usable.alsoAffects?.length ? { alsoAffects: usable.alsoAffects.map(({ layerId, why }) => ({ layerId, why })) } : {})
            }
          }
        : {}),
      dropped
    });
    const runner =
      this.draftCompleteFn ??
      this.aiCompleteFn ??
      (process.env.MOLECODE_DISABLE_BG_AI === "1" ? undefined : completePrompt);
    const result = runner
      ? await runDraftOperation(input, model, runner, {
          cwd: repoPath,
          log: (message) => {
            if (process.env.MOLECODE_AI_LOG !== "0") process.stderr.write(`[molecode:ai] ${message}\n`);
          }
        })
      : null;

    // While the model worked the user may have switched repository or branch, the layer tree may
    // have been redrawn, or the draft dropped, built or changed: a late answer never lands on those.
    if (epoch !== this.draftEpoch) return this.draftError([{ code: "draftCancelled" }]);
    // A build started while the model worked has frozen the draft: this answer does not land.
    if (this.building) return this.draftError([{ code: "draftChanged" }]);
    // Compared by what it shows, not by object: a refresh that changes nothing keeps the answer.
    if (this.mapKey() !== mapKey) {
      return this.draftError([{ code: "mapChanged" }]);
    }
    if (this.draftOf(repoPath)?.updatedAt !== startedFrom) return this.draftError([{ code: "draftChanged" }]);

    const now = new Date().toISOString();
    const previous = new Map((usable?.edits ?? []).map((e) => [designEditKey(e.delta), e]));
    const droppedExact = new Set(dropped.map((d) => designEffectKey(d.delta)));
    const toEdit = (e: DraftOperationEdit): DesignDraftEdit => {
      const same = previous.get(designEditKey(e.delta));
      // The same change, untouched: it keeps its id and the user's Keep. Changed content is a new edit.
      return same && JSON.stringify(same.delta) === JSON.stringify(e.delta)
        ? { ...same, reason: e.reason || same.reason }
        : this.makeEdit(e.delta, e.reason, model, t);
    };
    let understood: string;
    let edits: DesignDraftEdit[];
    let source: DesignDraft["source"];
    // Parts elsewhere the change needs: what the AI says now, keeping the user's say on each it keeps.
    // A part named before and not named now stays ("kept out earlier"): the user's say on it holds.
    // One the map regrouped away is found again by its files.
    const before = rehomeAlsoAffected((redraw ?? usable)?.alsoAffects ?? [], model, levelId);
    let alsoAffects = before;
    const askedAgain: string[] = [];
    // The model answered, but not with changes that fit this level: the draft stays as it was.
    if (result && !result.approved && !result.noModel) return this.draftError([{ code: "draftUnclear" }]);
    if (result?.approved && result.output) {
      understood = result.output.understood;
      edits = result.output.edits.filter((e) => !droppedExact.has(designEffectKey(e.delta))).map(toEdit);
      source = "ai";
      // The user's yes holds only for what they said yes to: a part the AI now needs for another reason is asked again.
      const included = new Map(before.filter((a) => a.included).map((a) => [a.layerId, a]));
      const guards = new Map(before.map((a) => [a.layerId, a.guard]));
      const named = (result.output.alsoAffects ?? []).map((a) => {
        const yes = included.get(a.layerId);
        const print = partPrint(findArchitectureLayer(model, a.layerId));
        const guard = guards.get(a.layerId);
        const kept = { ...a, ...(guard ? { guard } : {}) };
        if (yes && yes.why === a.why && yes.includedPrint === print) return { ...kept, included: true, includedPrint: print };
        if (yes) askedAgain.push(findArchitectureLayer(model, a.layerId)?.name ?? a.layerId);
        return kept;
      });
      const now = new Set(named.map((a) => a.layerId));
      // One no longer named is kept out again (the reason the user said yes to is gone), and said.
      const unnamed = before.filter((a) => !now.has(a.layerId));
      for (const a of unnamed) if (a.included) askedAgain.push(findArchitectureLayer(model, a.layerId)?.name ?? a.guard?.name ?? a.layerId);
      alsoAffects = [...named, ...unnamed.map(({ included: _yes, includedPrint: _print, ...a }) => ({ ...a, earlier: true }))];
    } else {
      // A draft the AI drew is not turned back into the words it came from: it waits for a model.
      if (redraw && redraw.source === "ai") return this.draftError([{ code: "draftFailed" }]);
      // Without a model the request is kept in the user's own words, on what they pointed at.
      const layerId =
        scope.kind === "layer" || scope.kind === "module" ? scope.layerId : scope.kind === "call" ? scope.fromId : levelId;
      // A request whose change the user dropped is not drawn again from its words.
      const droppedWords = new Set(
        dropped.flatMap((d) => (d.delta.op === "change-behaviour" ? [d.delta.what.toLocaleLowerCase()] : []))
      );
      const words = (redraw ? [...earlier, intent] : [intent]).filter((w) => !droppedWords.has(w.toLocaleLowerCase()));
      // The words are the change here, so they are kept whole; only the summary on screen is short.
      // Pointed at a module: the change keeps it, so the agent knows exactly where.
      const module = scope.kind === "module" ? scope.path : undefined;
      const checks = words.map((what) => validateDesignDelta({ op: "change-behaviour", layerId, what, module }, model));
      const failed = checks.find((check) => !check.ok);
      if (failed && !failed.ok) return { ...failed, message: describeDesignErrors(failed.errors, t) };
      understood = usable ? usable.understood : (redraw?.understood ?? intent);
      edits = [
        ...(usable?.edits ?? []),
        ...checks.flatMap((check) => (check.ok ? [this.makeEdit(check.delta, "", model, t)] : []))
      ];
      source = usable?.source ?? "words";
    }
    // Changes the user drew by hand stay unless this request took them back.
    const carried = this.carryHandEdits((usable ?? redraw)?.edits ?? [], edits, {
      model,
      levelId,
      request: redraw ? undefined : { intent, scope }
    });
    edits = carried.edits;
    const draft: DesignDraft = {
      id: usable?.id ?? redraw?.id ?? `draft-${randomUUID().replace(/-/g, "").slice(0, 8)}`,
      levelId,
      scope,
      intents: [...earlier, intent],
      understood,
      edits,
      source,
      language,
      createdAt: usable?.createdAt ?? redraw?.createdAt ?? now,
      updatedAt: now,
      ...(dropped.length > 0 ? { dropped } : {}),
      ...(baseCommit ? { baseCommit } : {}),
      ...(carried.lost.length > 0 ? { lostHandEdits: carried.lost } : {}),
      ...(alsoAffects.length > 0 ? { alsoAffects } : {}),
      ...(askedAgain.length > 0 ? { askedAgain } : {}),
      mapPrint: architectureFingerprint(model)
    };
    if (edits.length === 0) return this.draftError([{ code: "draftEmpty" }]);
    // A new draft starts a new change: the result of the last build is done with.
    if (!usable && !redraw && this.activeAgentRun && this.activeAgentRun.status !== "running") {
      this.activeAgentRun = undefined;
    }
    this.storeDraft(repoPath, draft, usable ?? redraw);
    return { ok: true, draft: withDraftPlacement(draftForScreen(this.draftOf(repoPath))!, model) };
  }

  /**
   * Draws a draft the map no longer fits (its layers were renamed or regrouped, for example when the
   * AI layer tree replaced the first quick one) again from every request the user made, on the same
   * level when it still exists, else on the top level.
   */
  async redrawDraft(): Promise<{ ok: true; draft: DesignDraft } | { ok: false; errors: DesignError[]; message: string }> {
    if (this.building) return this.draftError([{ code: "draftChanged" }]);
    const admitted = { epoch: this.draftEpoch, map: this.mapKey() };
    while (this.drafting) await this.drafting.catch(() => undefined);
    if (this.building) return this.draftError([{ code: "draftChanged" }]);
    if (admitted.epoch !== this.draftEpoch) return this.draftError([{ code: "draftCancelled" }]);
    if (admitted.map !== this.mapKey()) return this.draftError([{ code: "mapChanged" }]);
    const snapshot = this.snapshot;
    const model = this.architecture;
    const draft = snapshot ? this.draftOf(snapshot.target.repoPath) : undefined;
    if (!snapshot || !model || !draft) return this.draftError([{ code: "noDraft" }]);
    const moved = this.codeMovedUnder(draft);
    if (!withDraftPlacement(draft, model).stale && !moved && !this.regrouped(draft)) {
      return { ok: true, draft: withDraftPlacement(draftForScreen(draft)!, model) };
    }
    // Owned from here, through reading the code again, so Stop and every other request see it.
    const run = (async () => {
      // The code moved under it: the map is read again first, so the redraw sees the code it records.
      // Only if nothing else changed meanwhile (a switch, a Stop, another revision) does it go on.
      if (moved) {
        const before = { epoch: this.draftEpoch, repo: snapshot.target.repoPath, view: reviewedTargetOf(snapshot.target), revision: `${draft.id}@${draft.updatedAt}` };
        await this.refresh();
        const now = this.snapshot ? this.draftOf(this.snapshot.target.repoPath) : undefined;
        if (before.epoch !== this.draftEpoch) return this.draftError([{ code: "draftCancelled" }]);
        if (
          this.building ||
          this.snapshot?.target.repoPath !== before.repo ||
          reviewedTargetOf(this.snapshot?.target) !== before.view ||
          !now ||
          `${now.id}@${now.updatedAt}` !== before.revision
        ) {
          return this.draftError([{ code: "mapChanged" }]);
        }
      }
      const current = this.architecture ?? model;
      const intent = draft.intents[draft.intents.length - 1];
      if (!intent) return this.draftError([{ code: "intentEmpty" }]);
      const levelId = draft.levelId === ARCHITECTURE_ROOT_ID || findArchitectureLayer(current, draft.levelId) ? draft.levelId : ARCHITECTURE_ROOT_ID;
      return this.writeDraft({ levelId, scope: draft.scope, intent }, draft);
    })();
    this.drafting = run;
    try {
      return await run;
    } finally {
      if (this.drafting === run) this.drafting = null;
    }
  }
  /**
   * Where a new draft is drawn: on the level the user is looking at, or one level up when that is a
   * leaf (its modules are not layers to reshape), pointed at the leaf itself.
   */
  private placeDraft(model: ArchitectureModel, levelId: string | undefined, scope: DraftScope | undefined): { levelId: string; scope: DraftScope } {
    const level = levelId && levelId !== ARCHITECTURE_ROOT_ID ? findArchitectureLayer(model, levelId) : undefined;
    if (level && level.children.length === 0) {
      const parentId = level.parentId ?? ARCHITECTURE_ROOT_ID;
      const pointed: DraftScope =
        scope?.kind === "module" ? { kind: "module", layerId: level.id, path: scope.path } : { kind: "layer", layerId: level.id };
      return { levelId: parentId, scope: pointed };
    }
    const id = level ? level.id : ARCHITECTURE_ROOT_ID;
    return { levelId: id, scope: this.scopeOnLevel(model, id, scope) ?? { kind: "level" } };
  }

  /** Whether what the user pointed at is on the level (nothing pointed at is the whole level). */
  private pointsOnLevel(model: ArchitectureModel, levelId: string, scope: DraftScope | undefined): boolean {
    return !scope || scope.kind === "level" || this.scopeOnLevel(model, levelId, scope) !== null;
  }

  /** The scope if it points at something on this level, the level when nothing was pointed at, else null. */
  private scopeOnLevel(model: ArchitectureModel, levelId: string, scope: DraftScope | undefined): DraftScope | null {
    const children = levelId === ARCHITECTURE_ROOT_ID ? model.layers : (findArchitectureLayer(model, levelId)?.children ?? []);
    const onLevel = (id: string) => children.some((c) => c.id === id);
    switch (scope?.kind) {
      case "layer":
        return onLevel(scope.layerId) ? scope : null;
      case "call":
        return onLevel(scope.fromId) && onLevel(scope.toId) ? scope : null;
      case "module": {
        // A module is pointed at through the layer on this level that holds it.
        const holds = (layer: ArchitectureLayerNode): boolean =>
          layer.id === scope.layerId || layer.children.some(holds);
        const holder = children.find(holds);
        return holder ? { kind: "module", layerId: holder.id, path: scope.path } : null;
      }
      default:
        return { kind: "level" };
    }
  }

  /**
   * Stops waiting for the draft being written: the engineer gets the composer back at once, and the
   * model's answer, when it comes, is thrown away.
   */
  cancelDraftChange(): boolean {
    if (!this.drafting) return false;
    this.draftEpoch += 1;
    this.drafting = null;
    return true;
  }

  /**
   * Drops one edit from the draft. Dropping the last one leaves an empty draft (nothing to build)
   * that Undo can still step back from; only Discard ends the draft.
   */
  dropDraftEdit(editId: string): { ok: true; draft: DesignDraft } | { ok: false; errors: DesignError[]; message: string } {
    const snapshot = this.snapshot;
    const draft = snapshot ? this.draftOf(snapshot.target.repoPath) : undefined;
    if (!snapshot || !draft) return this.draftError([{ code: "noDraft" }]);
    // A draft being written now would overwrite this, and one being built is already on its way:
    // the map disables review until either lands.
    if (this.drafting || this.building) return this.draftError([{ code: "draftChanged" }]);
    if (!draft.edits.some((e) => e.id === editId)) return this.draftError([{ code: "unknownEdit", subject: editId }]);
    this.storeDraft(snapshot.target.repoPath, this.withoutEdit(draft, editId), draft);
    return { ok: true, draft: this.snapshot!.designDraft! };
  }

  /**
   * The draft without one edit. One the AI proposed (renamed by hand or not) is remembered as
   * dropped, under both names, so a refine or a redraw never brings it back and the agent is told to
   * leave it out; one the user drew is just gone.
   */
  private withoutEdit(draft: DesignDraft, editId: string): DesignDraft {
    const gone = draft.edits.find((e) => e.id === editId)!;
    const fromAi = !gone.byUser || gone.aiDelta !== undefined;
    const remembered = fromAi
      ? [{ summary: gone.summary, delta: gone.delta }, ...(gone.aiDelta ? [{ summary: gone.summary, delta: gone.aiDelta }] : [])]
      : [];
    const dropped = [...(draft.dropped ?? []), ...remembered];
    return {
      ...draft,
      edits: draft.edits.filter((e) => e.id !== editId),
      ...(dropped.length > 0 ? { dropped } : {}),
      updatedAt: new Date().toISOString()
    };
  }

  /** Whether the user changed the draft they see: the same revision, on the same view. */
  private seesDraft(draft: DesignDraft, snapshot: MoleCodeSnapshot, seen: DraftSeen | undefined): boolean {
    return (
      seen !== undefined &&
      seen.revision === `${draft.id}@${draft.updatedAt}` &&
      seen.target === reviewedTargetOf(snapshot.target)
    );
  }

  /**
   * Steps the draft back to the revision before the last change (a request, a drop or a tweak).
   * Only the revision the user sees is stepped back: another tab's newer change, or another
   * repository's draft after a switch, is refused (`draftChanged`).
   */
  undoDraft(seen: DraftSeen | undefined): { ok: true; draft: DesignDraft } | { ok: false; errors: DesignError[]; message: string } {
    const snapshot = this.snapshot;
    const draft = snapshot ? this.draftOf(snapshot.target.repoPath) : undefined;
    // A draft was on screen; no draft here now means the view changed under it.
    if (!snapshot || !draft) return this.draftError([{ code: seen ? "draftChanged" : "noDraft" }]);
    if (this.drafting || this.building || !this.seesDraft(draft, snapshot, seen)) return this.draftError([{ code: "draftChanged" }]);
    const history = draft.history ?? [];
    const before = history[history.length - 1];
    if (!before) return this.draftError([{ code: "nothingToUndo" }]);
    // A new revision time, so a Build bound to the undone revision is refused.
    const next: DesignDraft = { ...before, history: history.slice(0, -1), updatedAt: new Date().toISOString() };
    this.storeDraft(snapshot.target.repoPath, next);
    return { ok: true, draft: this.snapshot!.designDraft! };
  }

  /**
   * A change the user draws on the map itself: a rename, a call drawn from one card to another or
   * taken away. It is checked like a change the AI drew (it must fit this level and the rest of the
   * draft) and becomes a revision Undo can step back from. Taking away a call the draft adds drops
   * that edit, and drawing a call the draft takes away drops that one, rather than stacking both;
   * drawing one the draft already has changes nothing. Bound to the revision the user sees.
   */
  tweakDraft(change: {
    delta: DesignDelta;
    /** The edit this one rewrites (a new name for a new layer). */
    replaceEditId?: string;
    seen: DraftSeen | undefined;
  }): { ok: true; draft: DesignDraft } | { ok: false; errors: DesignError[]; message: string } {
    const snapshot = this.snapshot;
    const model = this.architecture;
    const draft = snapshot ? this.draftOf(snapshot.target.repoPath) : undefined;
    if (!snapshot || !model || !draft) return this.draftError([{ code: change.seen ? "draftChanged" : "noDraft" }]);
    if (this.drafting || this.building || !this.seesDraft(draft, snapshot, change.seen)) {
      return this.draftError([{ code: "draftChanged" }]);
    }
    if (withDraftPlacement(draft, model).stale || this.regrouped(draft) || this.codeMovedUnder(draft)) {
      return this.draftError([{ code: "draftStale" }]);
    }
    const { delta, replaceEditId } = change;
    if (replaceEditId !== undefined && !draft.edits.some((e) => e.id === replaceEditId)) {
      return this.draftError([{ code: "unknownEdit", subject: replaceEditId }]);
    }
    const repoPath = snapshot.target.repoPath;
    if (delta.op === "add-call" || delta.op === "remove-call") {
      const undoes = draft.edits.find(
        (e) =>
          e.delta.op === (delta.op === "add-call" ? "remove-call" : "add-call") &&
          "fromId" in e.delta &&
          e.delta.fromId === delta.fromId &&
          e.delta.toId === delta.toId
      );
      if (undoes) {
        this.storeDraft(repoPath, this.withoutEdit(draft, undoes.id), draft);
        return { ok: true, draft: this.snapshot!.designDraft! };
      }
    }
    // A rename of a layer the draft already renames takes that edit's place.
    const replaces =
      replaceEditId ??
      (delta.op === "rename-layer"
        ? draft.edits.find((e) => e.delta.op === "rename-layer" && e.delta.layerId === delta.layerId)?.id
        : undefined);
    const others = draft.edits.filter((e) => e.id !== replaces);
    const checked = validateDesignDelta(delta, model, movedAwayBy(others.map((e) => e.delta)));
    if (!checked.ok) return this.draftError(checked.errors);
    if (designLevelOf(checked.delta, model) !== draft.levelId) return this.draftError([{ code: "scopeOffLevel" }]);
    // The same change twice (a double click) is one change; a call is the same call whatever its why.
    const key = designEditKey(checked.delta);
    const exact = JSON.stringify(checked.delta);
    const isCall = checked.delta.op === "add-call" || checked.delta.op === "remove-call";
    const effect = designEffectKey(checked.delta);
    const replaced = replaces ? draft.edits.find((e) => e.id === replaces) : undefined;
    // The same name again, or the same change twice: nothing changes, and Undo has nothing new.
    if (
      (replaced && JSON.stringify(replaced.delta) === exact) ||
      others.some((e) =>
        isCall ? designEffectKey(e.delta) === effect : designEditKey(e.delta) === key && JSON.stringify(e.delta) === exact
      )
    ) {
      return { ok: true, draft: this.snapshot!.designDraft! };
    }
    const conflicts = findDraftConflicts(
      [...others.map((e) => e.delta), checked.delta],
      layersOnLevel(model, draft.levelId),
      memberModules(model)
    );
    if (conflicts.length > 0) return this.draftError([{ code: "editsConflict", subject: conflicts[0] }]);
    const t = createTranslator(this.getLanguage());
    // A new name for a layer the AI proposed keeps the AI's reason for proposing it.
    // ...and stays the AI's edit: what it proposed is remembered, so proposing it again is this edit.
    const aiDelta = replaced ? (replaced.aiDelta ?? (replaced.byUser ? undefined : replaced.delta)) : undefined;
    const made: DesignDraftEdit = {
      ...this.makeEdit(checked.delta, replaced?.reason ?? "", model, t),
      ...(replaces ? { id: replaces } : {}),
      kept: true,
      byUser: true,
      ...(aiDelta ? { aiDelta } : {})
    };
    const edits = replaces ? draft.edits.map((e) => (e.id === replaces ? made : e)) : [...draft.edits, made];
    // Drawn back by hand, a change the user dropped earlier is wanted again: the agent must make it.
    const dropped = (draft.dropped ?? []).filter((d) => designEffectKey(d.delta) !== effect);
    const { dropped: _was, ...rest } = draft;
    this.storeDraft(
      repoPath,
      { ...rest, edits, ...(dropped.length > 0 ? { dropped } : {}), updatedAt: new Date().toISOString() },
      draft
    );
    return { ok: true, draft: this.snapshot!.designDraft! };
  }
  /**
   * Keeps the changes the user drew by hand through a refine or a redraw: the model is shown them,
   * but code makes sure of it. One the model left out or changed comes back as the user drew it,
   * unless the new request names a layer it touches or points at one (then the request decides);
   * a redraw asks nothing new, so it keeps them all. One that no longer fits the level or the rest
   * of the draft is left out and reported by summary.
   */
  private carryHandEdits(
    before: DesignDraftEdit[],
    after: DesignDraftEdit[],
    ctx: { model: ArchitectureModel; levelId: string; request?: { intent: string; scope: DraftScope } }
  ): { edits: DesignDraftEdit[]; lost: string[] } {
    const { model, levelId, request } = ctx;
    let edits = after;
    const lost: string[] = [];
    for (const hand of before.filter((e) => e.byUser)) {
      const key = designEditKey(hand.delta);
      // An AI edit renamed by hand is the same edit under the name the AI first gave it.
      const aiKey = hand.aiDelta ? designEditKey(hand.aiDelta) : undefined;
      const sameEdit = (e: DesignDraftEdit) => designEditKey(e.delta) === key || designEditKey(e.delta) === aiKey;
      const now = edits.find((e) => designEditKey(e.delta) === key);
      // Echoed unchanged: still the user's, kept (and still the AI's edit it was, when it was one).
      if (now && JSON.stringify(now.delta) === JSON.stringify(hand.delta)) {
        const own: DesignDraftEdit = { ...now, id: hand.id, byUser: true, kept: true, ...(hand.aiDelta ? { aiDelta: hand.aiDelta } : {}) };
        // The model may also propose it again under its first name: that is this edit too, not another.
        edits = edits.filter((e) => e === now || designEditKey(e.delta) !== aiKey).map((e) => (e === now ? own : e));
        continue;
      }
      // The opposite of a call drawn by hand is the model undoing it.
      const opposite = (e: DesignDraftEdit) =>
        (hand.delta.op === "add-call" || hand.delta.op === "remove-call") &&
        e.delta.op === (hand.delta.op === "add-call" ? "remove-call" : "add-call") &&
        e.delta.fromId === hand.delta.fromId &&
        e.delta.toId === hand.delta.toId;
      // Only a request about it may change it: then the model's new version of it stands. A request
      // about it that simply leaves it out takes it out, but says so (Undo brings it back). A name the
      // user chose changes only when the request names the layer; pointing at it changes the rest.
      const touch = request ? this.requestTouch(request, hand.delta, model) : null;
      if (touch) {
        const theirs = edits.find(sameEdit);
        if (!theirs && !edits.some(opposite)) {
          lost.push(hand.summary);
          continue;
        }
        const handName = "name" in hand.delta ? hand.delta.name : undefined;
        // Back to the name the AI first gave it is never a quiet undo of the user's name: only a
        // request that says that name itself asks for it, whichever layer it names.
        const aiName = hand.aiDelta && "name" in hand.aiDelta ? hand.aiDelta.name : undefined;
        const revertsToAi = Boolean(theirs && aiName !== undefined && "name" in theirs.delta && sameName(theirs.delta.name, aiName) && !mentionsName(request!.intent, aiName));
        if ((touch === "points" || revertsToAi) && theirs && handName !== undefined && "name" in theirs.delta && theirs.delta.name !== handName) {
          const named = { ...theirs.delta, name: handName } as DesignDelta;
          const others = edits.filter((e) => e !== theirs && !sameEdit(e));
          const check = validateDesignDelta(named, model, movedAwayBy(others.map((e) => e.delta)));
          // The name must still fit with the rest of the new draft (no other layer given it meanwhile).
          if (
            !check.ok ||
            findDraftConflicts([...others.map((e) => e.delta), check.delta], layersOnLevel(model, levelId), memberModules(model)).length > 0
          ) {
            lost.push(hand.summary);
            continue;
          }
          const kept: DesignDraftEdit = {
            ...this.makeEdit(check.delta, theirs.reason, model, createTranslator(this.getLanguage())),
            id: hand.id,
            byUser: true,
            kept: true,
            aiDelta: hand.aiDelta ?? theirs.delta
          };
          edits = [...others, kept];
        }
        continue;
      }
      // Anything else the model did to it is undone: the hand drawing wins.
      const others = edits.filter((e) => !sameEdit(e) && !opposite(e));
      const check = validateDesignDelta(hand.delta, model, movedAwayBy(others.map((e) => e.delta)));
      const fits =
        check.ok &&
        designLevelOf(check.delta, model) === levelId &&
        findDraftConflicts([...others.map((e) => e.delta), check.delta], layersOnLevel(model, levelId), memberModules(model)).length === 0;
      if (!fits) {
        lost.push(hand.summary);
        continue;
      }
      edits = [...others, { ...hand, delta: check.delta }];
    }
    return { edits, lost };
  }

  /**
   * Whether a request is about the layers a change touches: it names one (as a whole word), or only
   * points at one. Null when it is about neither.
   */
  private requestTouch(request: { intent: string; scope: DraftScope }, delta: DesignDelta, model: ArchitectureModel): "names" | "points" | null {
    const ids = new Set<string>();
    const d = delta as unknown as Record<string, unknown>;
    for (const field of ["layerId", "fromId", "toId", "parentId", "toLayerId"]) if (typeof d[field] === "string") ids.add(d[field] as string);
    for (const field of ["layerIds", "calls", "calledBy"]) if (Array.isArray(d[field])) for (const id of d[field] as unknown[]) if (typeof id === "string") ids.add(id);
    const scope = request.scope;
    const pointed = scope.kind === "layer" || scope.kind === "module" ? [scope.layerId] : scope.kind === "call" ? [scope.fromId, scope.toId] : [];
    const points = pointed.some((id) => ids.has(id));
    const names = [...ids].map((id) => findArchitectureLayer(model, id)?.name).filter((n): n is string => Boolean(n));
    if (typeof d.name === "string") names.push(d.name);
    const named = names.some((name) => mentionsName(request.intent, name));
    return named ? "names" : points ? "points" : null;
  }

  /**
   * Lets the build reach into a part elsewhere on the map the draft says it needs (or keeps it out
   * again). A revision of its own, bound like every change to the draft the user sees.
   */
  includeAlsoAffected(change: { layerId: string; include: boolean; seen: DraftSeen | undefined }):
    | { ok: true; draft: DesignDraft }
    | { ok: false; errors: DesignError[]; message: string } {
    const snapshot = this.snapshot;
    const draft = snapshot ? this.draftOf(snapshot.target.repoPath) : undefined;
    if (!snapshot || !draft) return this.draftError([{ code: change.seen ? "draftChanged" : "noDraft" }]);
    if (this.drafting || this.building || !this.seesDraft(draft, snapshot, change.seen)) return this.draftError([{ code: "draftChanged" }]);
    const also = draft.alsoAffects ?? [];
    const entry = also.find((a) => a.layerId === change.layerId);
    if (!entry) return this.draftError([{ code: "unknownLayer", subject: change.layerId }]);
    if (Boolean(entry.included) === change.include) return { ok: true, draft: this.snapshot!.designDraft! };
    // Only the answer changes: an earlier part stays earlier.
    const layer = this.architecture ? findArchitectureLayer(this.architecture, change.layerId) : undefined;
    const guard = layer && this.architecture ? keptOutPartOf(layer, this.architecture) : undefined;
    const alsoAffects = also.map((a) => {
      if (a.layerId !== change.layerId) return a;
      const { included: _yes, includedPrint: _print, ...rest } = a;
      // What it holds now joins what it guarded before: an answer never lets go of a file.
      const kept = joinGuards(guard, rest.guard);
      const answered = kept ? { ...rest, guard: kept } : rest;
      return change.include ? { ...answered, included: true, includedPrint: partPrint(layer) } : answered;
    });
    this.storeDraft(snapshot.target.repoPath, { ...draft, alsoAffects, updatedAt: new Date().toISOString() }, draft);
    return { ok: true, draft: this.snapshot!.designDraft! };
  }

  /** Marks an edit as looked at and kept. */
  keepDraftEdit(editId: string): { ok: true; draft: DesignDraft } | { ok: false; errors: DesignError[]; message: string } {
    const snapshot = this.snapshot;
    const draft = snapshot ? this.draftOf(snapshot.target.repoPath) : undefined;
    if (!snapshot || !draft) return this.draftError([{ code: "noDraft" }]);
    if (this.drafting || this.building) return this.draftError([{ code: "draftChanged" }]);
    if (!draft.edits.some((e) => e.id === editId)) return this.draftError([{ code: "unknownEdit", subject: editId }]);
    const next = {
      ...draft,
      edits: draft.edits.map((e) => (e.id === editId ? { ...e, kept: true } : e)),
      updatedAt: new Date().toISOString()
    };
    this.storeDraft(snapshot.target.repoPath, next);
    return { ok: true, draft: this.snapshot!.designDraft! };
  }

  /** Discarding asked for by the user: refused while the draft is being written or built. */
  discardDraftByUser(): { ok: true } | { ok: false; errors: DesignError[]; message: string } {
    if (this.drafting || this.building) return this.draftError([{ code: "draftChanged" }]);
    this.discardDraft();
    return { ok: true };
  }

  discardDraft(): boolean {
    const snapshot = this.snapshot;
    if (!snapshot || !this.draftOf(snapshot.target.repoPath)) return false;
    deleteDesignDraftFile(snapshot.target.repoPath);
    this.designDraft = undefined;
    this.publishDraft();
    return true;
  }

  /**
   * Stores the repository's draft. Given the revision it replaces, that one is remembered (the last
   * few), so Undo can step back to it; marking an edit as kept is no revision of its own.
   */
  private storeDraft(repoPath: string, draft: DesignDraft, replaces?: DesignDraft): void {
    // Hand changes a revision lost are said by that revision only, never carried to the next.
    const stored = this.draftOf(repoPath);
    if (stored && draft.lostHandEdits === stored.lostHandEdits) draft = { ...draft, lostHandEdits: undefined };
    if (stored && draft.askedAgain === stored.askedAgain) draft = { ...draft, askedAgain: undefined };
    if (replaces) {
      const before: DesignDraft = { ...replaces, history: undefined, undoable: undefined, stale: undefined, lostHandEdits: undefined, askedAgain: undefined };
      draft = { ...draft, history: [...(replaces.history ?? []), before].slice(-MAX_DRAFT_REVISIONS) };
    }
    // What each part elsewhere keeps the build out of is kept with it, so a regroup never loses it.
    if (draft.alsoAffects) draft = { ...draft, alsoAffects: withGuards(draft.alsoAffects, this.architecture) };
    saveDesignDraftFile(repoPath, draft);
    this.designDraft = draft;
    this.designDraftRepo = repoPath;
    this.publishDraft();
  }

  /**
   * A draft changes only itself and the draft overlay, so clients get just the draft (`draft`
   * event) instead of the whole snapshot, and fetch the overlays of the level they show.
   */
  private publishDraft(): void {
    if (!this.snapshot) return;
    this.snapshot = this.compose(this.snapshot);
    this.emit("draft", this.snapshot.designDraft ?? null);
  }

  clearPinnedChanges(): void {
    this.pinnedChanges = [];
    if (this.snapshot) this.publish(this.snapshot);
  }

  getPendingFeedback(): {
    target: string;
    repoPath: string;
    pinnedChanges: PinnedChangeItem[];
    improvements: MoleCodeSnapshot["improvements"];
  } {
    return {
      target: this.snapshot?.target.displayLabel ?? "",
      repoPath: this.snapshot?.target.repoPath ?? process.cwd(),
      pinnedChanges: [...this.pinnedChanges],
      improvements: this.snapshot?.improvements ?? []
    };
  }

  /** Answers from `options.snapshot` (the map that asked) when given, else the map on screen. */
  async askQuestion(
    req: DeepQuestionRequest,
    options: DeepQuestionOptions & { snapshot?: MoleCodeSnapshot } = {}
  ): Promise<DeepQuestionResponse> {
    const snap = options.snapshot ?? (await this.getSnapshot());
    const language = isLanguageCode(req.language) ? req.language : this.getLanguage();
    return answerDeepQuestion(snap, { ...req, language }, this.questionRunner, options);
  }

  /**
   * What one walkthrough request works on, taken together in one go so a target switch can't mix
   * them: the snapshot, the analysis behind it, the model bound to that analysis's repository (null
   * without AI), and the cache scope of the code that analysis read.
   */
  private async walkthroughContext(given?: MoleCodeSnapshot): Promise<{
    snap: MoleCodeSnapshot;
    architecture: ArchitectureModel | undefined;
    runner: OperationPromptRunner | null;
    scopeOf: (flows: FlowScenario[]) => Record<string, string | undefined>;
    isCurrent: () => boolean;
    fileVersions?: ReadonlyMap<string, string>;
  }> {
    const snap = given ?? (await this.getSnapshot());
    // The analysis this snapshot was read from (a later read may already be in `this.analysis`).
    const own = this.readings.get(snap) as EngineAnalysis | undefined;
    const analysis =
      own ?? (this.analysis && this.analysis.target.repoPath === snap.target.repoPath ? this.analysis : undefined);
    const revision = analysis?.revision;
    return {
      snap,
      architecture: this.architecture,
      runner: this.walkthroughRunner(analysis),
      fileVersions: revision?.files,
      scopeOf: (flows) => ({
        repo: snap.target.repoPath,
        head: revision?.head ?? snap.target.headRef,
        base: revision?.base ?? snap.target.baseRef,
        content: journeyContentFingerprint(flows, revision?.files)
      }),
      // Same reading of the same code (an unchanged re-read keeps it): the walk is still about the map on screen.
      isCurrent: () => {
        if (this.disposed) return false;
        const now = this.snapshot;
        if (!now || now.target.repoPath !== snap.target.repoPath) return false;
        const reading = this.readings.get(snap);
        return reading !== undefined ? this.readings.get(now) === reading : this.analysis === analysis;
      }
    };
  }

  /** The model a walkthrough asks about one analysis, or null when no AI is set up (the walk then uses its fallback). */
  private walkthroughRunner(analysis: EngineAnalysis | undefined): OperationPromptRunner | null {
    if (this.aiCompleteFn) return this.aiCompleteFn;
    if (!analysis || !this.aiAvailable(analysis) || process.env.MOLECODE_DISABLE_CLI_AGENT === "1") return null;
    const cwd = analysis.target.repoPath;
    return async (prompt, options) => {
      // The example answers are the user's text: the model answers from the prompt with no tools.
      const result = await completePrompt(prompt, { ...options, cwd, toolFree: true });
      return { text: result.text, provider: result.providerUsed };
    };
  }

  /**
   * One AI run per content signature, shared by whoever asks; null when there is no AI to ask or the
   * request's target is no longer the one on screen.
   */
  private startWalkthroughRun<T>(
    signature: string,
    context: { runner: OperationPromptRunner | null; isCurrent: () => boolean },
    work: (runner: OperationPromptRunner, log: (message: string) => void) => Promise<T | null>
  ): Promise<T | null> | null {
    const running = this.walkthroughRuns.get(signature);
    if (running) return running as Promise<T | null>;
    const { runner } = context;
    if (!runner || !context.isCurrent()) return null;
    const log = (message: string) => {
      if (process.env.MOLECODE_AI_LOG !== "0") process.stderr.write(`[molecode:ai] ${message}\n`);
    };
    const run = work(runner, log)
      .catch(() => null)
      .finally(() => this.walkthroughRuns.delete(signature));
    this.walkthroughRuns.set(signature, run);
    return run;
  }

  /**
   * The real places where the app starts, as walkthrough starting points (`flowId` is always among
   * them when it is a journey with steps). Answers at once with the cached AI starts or the fallback;
   * while the AI is still writing better ones `pending` is true, and asking again with `wait` returns
   * them when they land. `ai` says whether an AI will tell the walk (without one, no example is asked).
   */
  async walkthroughStarts(
    opts: { language?: LanguageCode; wait?: boolean; flowId?: string } = {}
  ): Promise<WalkthroughStartsResponse> {
    const context = await this.walkthroughContext();
    const { snap } = context;
    const language = opts.language ?? this.getLanguage();
    const scenarios = snap.scenarios ?? [];
    const ai = context.runner !== null;
    const fallback = fallbackStarts(scenarios, snap.target.repoName, language);
    const asked = opts.flowId ? scenarios.find((s) => s.id === opts.flowId && s.steps.length > 0) : undefined;
    const withAsked = (starts: WalkthroughStart[]): WalkthroughStart[] =>
      !asked || starts.some((s) => s.flowId === asked.id)
        ? starts
        : [...starts, fallbackStarts([{ ...asked, parentFlowId: undefined }], snap.target.repoName, language)[0]!];
    const input = buildStartsInput(scenarios, snap.target.repoName, language);
    if (input.candidates.length === 0) return { starts: withAsked([]), source: "fallback", pending: false, ai };
    const signature = simulationSignature({ phase: "starts", scope: context.scopeOf(scenarios), input });
    const cached = readSimulationCache<StartsOperationOutput>(signature);
    if (cached) return { starts: withAsked(mergeStarts(fallback, cached)), source: "ai", pending: false, ai };
    const run = this.startWalkthroughRun(signature, context, async (runner, log) => {
      const result = await runStartsOperation(input, runner, { log, isCurrent: context.isCurrent });
      if (!result.output) return null;
      if (result.approved) writeSimulationCache(signature, result.output);
      return mergeStarts(fallback, result.output);
    });
    if (!run) return { starts: withAsked(fallback), source: "fallback", pending: false, ai };
    if (!opts.wait) return { starts: withAsked(fallback), source: "fallback", pending: true, ai };
    const starts = await run;
    return starts
      ? { starts: withAsked(starts), source: "ai", pending: false, ai }
      : { starts: withAsked(fallback), source: "fallback", pending: false, ai };
  }

  /**
   * A simulated run along one journey with the user's example input: per real step, what it does with
   * that example, what the data gains and where it could turn off. It answers at once from the cache,
   * or with the fallback and `pending` while the AI writes; `wait` returns the AI's narration when it
   * lands (the fallback when it fails). Layer places always come from the map as it is now. Null for
   * an unknown journey.
   */
  async simulateRun(req: RunSimulationRequest, opts: { wait?: boolean } = {}): Promise<RunSimulationResponse | null> {
    const context = await this.walkthroughContext();
    const { snap, architecture } = context;
    const flow = (snap.scenarios ?? []).find((s) => s.id === req.flowId);
    if (!flow || flow.steps.length === 0) return null;
    const language = isLanguageCode(req.language) ? req.language : this.getLanguage();
    const answers: WalkthroughAnswer[] = (Array.isArray(req.answers) ? req.answers : [])
      .slice(0, 2)
      .map((a) => ({
        questionId: String(a?.questionId ?? "").slice(0, 40),
        question: String(a?.question ?? "").trim().slice(0, 200),
        answer: String(a?.answer ?? "").trim().slice(0, 200)
      }))
      .filter((a) => a.answer.length > 0);
    const layerPathOf = createLayerPathIndex(architecture);
    const layerNameOf = createLayerNameIndex(architecture);
    const fallback = fallbackSimulation({ flow, answers, language, layerPathOf, layerNameOf });
    const input = buildWalkInput({ flow, answers, repoName: snap.target.repoName, language, layerPathOf, layerNameOf });
    const signature = simulationSignature({ phase: "walk", scope: context.scopeOf([flow]), input });
    const cached = readSimulationCache<WalkOperationOutput>(signature);
    if (cached) return { simulation: mergeWalk(fallback, cached), pending: false };
    const codeNames = journeyCodeNames(flow, snap.nodes);
    const run = this.startWalkthroughRun(signature, context, async (runner, log) => {
      const result = await runWalkOperation(input, runner, codeNames, { log, isCurrent: context.isCurrent });
      if (!result.output) return null;
      if (result.approved) writeSimulationCache(signature, result.output);
      return result.output;
    });
    if (!run) return { simulation: fallback, pending: false };
    if (!opts.wait) return { simulation: fallback, pending: true };
    return { simulation: mergeWalk(fallback, await run), pending: false };
  }

  /**
   * One layer of the snapshot's map explained in depth from its real code. It answers at once from
   * the cache, or with what the map knows and `pending` when an AI can write more; `wait` writes it
   * (or joins the run already writing it) and returns it when it lands, or what the map knows when no
   * answer passes the checks. A run belongs to whoever waits for it: when every waiter goes away
   * (`signal`), it is dropped before it starts or stopped. `retry` asks again after a failed run.
   * Null for an unknown layer.
   */
  async explainLayer(
    snap: MoleCodeSnapshot,
    req: { layerId: string; language?: LanguageCode; wait?: boolean; retry?: boolean; signal?: AbortSignal }
  ): Promise<LayerExplanationResponse | null> {
    const context = await this.walkthroughContext(snap);
    const language = req.language ?? (isLanguageCode(snap.language) ? snap.language : this.getLanguage());
    const evidence = await this.layerEvidence(snap, req.layerId, language);
    if (!evidence) return null;
    const ai = context.runner !== null;
    const fallback = fallbackLayerExplanation(evidence);
    const signature = layerExplanationSignature(evidence, { repo: snap.target.repoPath, fileVersions: context.fileVersions });
    const cached = readLayerExplanationCache(signature, evidence);
    if (cached) return { explanation: mergeLayerExplanation(fallback, cached), pending: false, ai };
    if (!ai) return { explanation: fallback, pending: false, ai };
    if (req.retry) this.layerExplanationFailures.delete(signature);
    if (this.layerExplanationFailures.has(signature)) return { explanation: fallback, pending: false, ai };
    if (!req.wait) {
      const state = this.layerExplanationRuns.stateOf(signature);
      const phase = state === "running" && !this.layerExplanationsWaiting.has(signature) ? "writing" : state ? "waiting" : undefined;
      return { explanation: fallback, pending: true, ai, ...(phase ? { phase } : {}) };
    }
    const runner = context.runner!;
    const log = (message: string) => {
      if (process.env.MOLECODE_AI_LOG !== "0") process.stderr.write(`[molecode:ai] ${message}\n`);
    };
    const output = await this.layerExplanationRuns.join(
      signature,
      async (signal) => {
        // The architecture read of the map on screen has the provider to itself.
        this.layerExplanationsWaiting.add(signature);
        try {
          await this.yieldToForegroundArchitecture();
        } finally {
          this.layerExplanationsWaiting.delete(signature);
        }
        if (signal.aborted || !context.isCurrent()) return null;
        const result = await runLayerExplanationOperation(evidence, runner, { log, isCurrent: context.isCurrent, signal });
        // An approved explanation is kept even when the map moved on meanwhile: it is true of that code.
        if (result.approved && result.output) writeLayerExplanationCache(signature, result.output);
        // Remembered as failed only when it really ran out of answers for the map on screen.
        else if (!signal.aborted && context.isCurrent()) {
          this.layerExplanationFailures.add(signature);
          if (this.layerExplanationFailures.size > 200) this.layerExplanationFailures.delete(this.layerExplanationFailures.values().next().value!);
        }
        return result.output;
      },
      { wanted: req.signal, stillWanted: context.isCurrent }
    );
    return { explanation: mergeLayerExplanation(fallback, output), pending: false, ai };
  }

  /**
   * The evidence for one layer of one snapshot in one language, worked out once: its code, and what
   * the design docs at the revision it was read from say of it.
   */
  private async layerEvidence(
    snap: MoleCodeSnapshot,
    layerId: string,
    language: LanguageCode
  ): Promise<LayerExplanationEvidence | null> {
    let bySnapshot = this.layerEvidenceMemo.get(snap);
    if (!bySnapshot) {
      bySnapshot = new Map();
      this.layerEvidenceMemo.set(snap, bySnapshot);
    }
    const key = `${layerId}\u0000${language}`;
    const known = bySnapshot.get(key);
    if (known) return known;
    const evidence = (async () => {
      const own = this.readings.get(snap) as EngineAnalysis | undefined;
      const revision = own?.revision.head ?? snap.target.headRef;
      const docs = await readDesignDocs(snap.target.repoPath, revision);
      return buildLayerExplanationInput(snap, layerId, language, own?.projectDescription, docs);
    })();
    bySnapshot.set(key, evidence);
    return evidence;
  }

  /**
   * Runs one build at a time: a second Build (another tab, a double click) is refused, and the
   * draft cannot be changed, redrawn or discarded until the build is done.
   */
  async applyChanges(req: ApplyChangesRequest): Promise<AgentRunState> {
    const t = createTranslator(this.getLanguage());
    if (this.building || this.drafting) return refusedRun(req.mode, t("banners.agentRun.failures.busy"), "busy");
    if (req.draft && ((req.items?.length ?? 0) > 0 || req.directInstruction || req.improvementId)) {
      return refusedRun(req.mode, describeDesignErrors([{ code: "badRequest" }], t), "draft");
    }
    this.building = true;
    try {
      return await this.build(req);
    } finally {
      this.building = false;
    }
  }

  private async build(req: ApplyChangesRequest): Promise<AgentRunState> {
    const snap = await this.getSnapshot();
    // A switch the user starts while the agent works (or had already started) wins over showing the result.
    const switches = this.pendingSwitches > 0 ? -1 : this.readGeneration;
    // The draft reaches the agent as precise briefs, checked again against the map as it is now.
    let request = req;
    let builtDraft: string | undefined;
    let builtOn = "";
    let keepOut: KeptOutPart[] = [];
    if (req.draft) {
      const draft = this.draftOf(snap.target.repoPath);
      // Only the revision the user looked at is built; one changed since is refused, not swapped in.
      // Bound to the draft revision and to the view it was reviewed on (another branch at the same commit is not it).
      const reviewedOther = Boolean(
        draft && (req.draftRevision !== `${draft.id}@${draft.updatedAt}` || req.reviewedTarget !== reviewedTargetOf(snap.target))
      );
      // Built on exactly the code the draft was drawn on; if that code has moved, the draft is redrawn first.
      const commit = draft && !reviewedOther ? await this.reviewedCommit(snap.target) : "";
      const noCommit = Boolean(draft && !reviewedOther && !commit);
      const moved = Boolean(draft && !reviewedOther && commit && draft.baseCommit !== commit);
      if (moved && draft) {
        this.movedDraft = `${draft.id}@${draft.updatedAt}`;
        this.publishDraft();
      }
      // The view may have changed while the commit was looked up: then it is not what was reviewed.
      const switchedMeanwhile = reviewedTargetOf(this.snapshot?.target) !== reviewedTargetOf(snap.target);
      const resolved: ReturnType<typeof resolveDraftForAgent> = reviewedOther || switchedMeanwhile
        ? { ok: false, errors: [{ code: "draftChanged" }] }
        : noCommit
          ? { ok: false, errors: [{ code: "noCommit" }] }
          : draft && this.regrouped(draft)
            ? { ok: false, errors: [{ code: "mapRegrouped" }] }
          : moved
          ? { ok: false, errors: [{ code: "codeMoved" }] }
          : resolveDraftForAgent(draft, this.architecture);
      if (!resolved.ok) {
        return refusedRun(req.mode, describeDesignErrors(resolved.errors, createTranslator(this.getLanguage())), "draft");
      }
      // What is published (PR title, body, commit, branch) never quotes the user's own words: a
      // behaviour change is named by the layer it changes; the agent's brief keeps the words.
      const publicT = createTranslator(this.getLanguage());
      const publicLabel = (edit: DesignDraftEdit): string =>
        edit.delta.op === "change-behaviour"
          ? publicT("design.summary.behaviourPublic", {
              name:
                edit.delta.layerId === ARCHITECTURE_ROOT_ID
                  ? snap.target.repoName
                  : (findArchitectureLayer(this.architecture!, edit.delta.layerId)?.name ?? edit.delta.layerId)
            })
          : edit.summary;
      const designItems: PinnedChangeItem[] = resolved.edits.map((edit) => ({
        id: `design-${edit.id}`,
        targetType: "stage",
        targetId: edit.id,
        targetLabel: publicLabel(edit),
        filePath: edit.affectedFiles[0],
        instruction: designEditInstruction(edit, this.architecture!),
        createdAt: draft!.updatedAt
      }));
      const reach = draftReach(draft!, this.architecture!);
      // A part whose files are all gone from the map is still named, and kept out, by what it was.
      const guardOf = (id: string) => reach.alsoAffects?.find((a) => a.layerId === id)?.guard;
      // The reviewed edits are the change; the engineer's words only constrain it ("keep the API"),
      // and what they dropped is named so the agent leaves it out even where the words asked for it.
      const requestItem: PinnedChangeItem = {
        id: `design-request-${draft!.id}`,
        targetType: "stage",
        targetId: draft!.id,
        targetLabel: resolved.edits[0] ? publicLabel(resolved.edits[0]) : draft!.id,
        instruction: draftBriefInstruction(
          reach,
          (id) => findArchitectureLayer(this.architecture!, id)?.name ?? guardOf(id)?.name ?? id,
          (id) => {
            const layer = findArchitectureLayer(this.architecture!, id);
            return layer ? filesInLayer(layer) : (guardOf(id)?.files ?? []);
          }
        ),
        createdAt: draft!.updatedAt
      };
      request = {
        ...req,
        // Public: the PR title, commit and branch say only what was reviewed, never the request itself.
        title: req.title ?? fitSentence(Array.from(new Set(resolved.edits.map(publicLabel))).join("; "), 100),
        items: [...(req.items ?? []), requestItem, ...designItems]
      };
      builtDraft = `${draft!.id}@${draft!.updatedAt}`;
      builtOn = draft!.baseCommit ?? commit;
      // Parts the user kept out: the build stops if the agent changes any of their files.
      keepOut = keptOutParts(draft!, this.architecture!);
    }
    const place = builtDraft ? { startPoint: builtOn, targetBranch: reviewedPlace(snap.target).targetBranch } : undefined;
    const targetKey = this.shownTargetKey();
    const publishRun = (progress: AgentRunState) => {
      this.activeAgentRun = progress;
      if (this.snapshot) this.snapshot = this.compose(this.snapshot);
      this.emit("agent-progress", progress);
    };
    // The run is said to be done only once the map shows its result, never a moment before.
    const result = await executeAgentChanges(
      snap,
      request,
      (progress) => {
        if (progress.status === "running") publishRun(progress);
      },
      this.changeApplier,
      place,
      keepOut
    );
    const finish = (): AgentRunState => {
      publishRun(result);
      return result;
    };

    if (result.status === "succeeded") {
      try {
        await this.afterBuild(result, snap, req, builtDraft, place, targetKey, switches);
      } catch (err) {
        // The pull request exists; tidying up or moving the map failing never makes it a failed build.
        if (process.env.MOLECODE_AI_LOG !== "0") process.stderr.write(`[molecode] after the build: ${String(err)}\n`);
      }
    }
    return finish();
  }

  private async afterBuild(
    result: AgentRunState,
    snap: MoleCodeSnapshot,
    req: ApplyChangesRequest,
    builtDraft: string | undefined,
    place: { startPoint: string; targetBranch: string } | undefined,
    targetKey: string,
    switches: number
  ): Promise<void> {
    {
      // The pins it was given are done (all of them when it was given none and no other source).
      const usedPins =
        (req.items?.length ?? 0) > 0 ||
        (!req.directInstruction && !req.improvementId && !builtDraft);
      if (usedPins) {
        this.pinnedChanges = [];
      }
      // A built draft is now a pull request: it comes back as the change layer. A draft revised
      // while the agent worked is not what was built, so it stays.
      // Checked in the repository it was built in, even when the map has moved on to another one.
      const saved = builtDraft ? loadDesignDraft(snap.target.repoPath) : undefined;
      if (saved && `${saved.id}@${saved.updatedAt}` === builtDraft) {
        deleteDesignDraftFile(snap.target.repoPath);
        if (this.designDraftRepo === snap.target.repoPath) this.designDraft = undefined;
      }
      // The map moves to the result only if the user is still looking where they built from.
      if (this.shownTargetKey() !== targetKey || this.readGeneration !== switches) {
        if (this.designDraftRepo === snap.target.repoPath) this.publishDraft();
        return;
      }
      // Automatically switch the live graph onto the newly created PR or branch so the developer sees the new diff immediately!
      if (result.prUrl) {
        await this.loadTarget({
          cwd: snap.target.repoPath,
          input: result.prUrl
        });
      } else if (result.branchName) {
        await this.loadTarget({
          cwd: snap.target.repoPath,
          kind: "branch",
          branch: result.branchName,
          base: place?.targetBranch ?? snap.target.defaultBranch,
          input: ""
        });
      } else {
        await this.refresh();
      }
    }
  }

  /**
   * The code under the draft is not the code it was drawn on: the map was read from another commit
   * (a commit, a pull, a moved branch), or Build found the ref moved. Only Draw again rebinds it.
   */
  private codeMovedUnder(draft: DesignDraft): boolean {
    if (this.movedDraft === `${draft.id}@${draft.updatedAt}`) return true;
    const analysis = this.analysis;
    if (!analysis || analysis.target.repoPath !== this.designDraftRepo) return false;
    return Boolean(draft.baseCommit && analysis.commit && draft.baseCommit !== analysis.commit) || (!draft.baseCommit && Boolean(analysis.commit));
  }

  /** The layers were regrouped since the draft was drawn: what its edits move or remove is not what the user saw. */
  private regrouped(draft: DesignDraft): boolean {
    return Boolean(draft.mapPrint && this.architecture && draft.mapPrint !== architectureFingerprint(this.architecture));
  }

  /** The commit the map shows (HEAD for the working tree), or "" outside a Git repository. */
  private async reviewedCommit(target: ResolvedTarget): Promise<string> {
    if (!target.isGitRepository) return "";
    const res = await runCmd("git", ["rev-parse", "--verify", `${reviewedPlace(target).startPoint}^{commit}`], target.repoPath);
    return res.code === 0 ? res.stdout.trim() : "";
  }

  /** The map a draft is drawn on: what it shows, the layers it draws and its language. */
  private mapKey(): string {
    return `${this.shownTargetKey()}|${this.architecture ? architectureFingerprint(this.architecture) : ""}|${this.getLanguage()}`;
  }

  /** What the map shows: the repository and the branch, comparison or pull request in it. */
  private shownTargetKey(): string {
    const target = this.snapshot?.target;
    return target ? `${target.repoPath}|${target.kind}|${target.headRef}|${target.baseRef ?? ""}` : "";
  }

  private setupWatcher(repoPath: string): void {
    this.stopWatcher();
    if (!fs.existsSync(repoPath)) {
      return;
    }
    try {
      this.watcher = fs.watch(
        repoPath,
        { recursive: true },
        (_eventType, filename) => {
          if (!filename) return;
          const norm = filename.replace(/\\/g, "/");
          const isGitRef = norm === ".git/HEAD" || norm.startsWith(".git/refs/");
          // Build outputs, test results and other directories the analysis never reads
          // (e.g. Playwright writing test-results/) must not trigger a re-analysis.
          if (!isGitRef && isInAnalysisIgnoredDir(norm)) {
            return;
          }
          if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
          }
          this.debounceTimer = setTimeout(() => {
            if (this.snapshot?.target.kind === "working") {
              void this.refresh().catch(() => {
                // Ignore transient file write race
              });
            }
          }, 350);
        }
      );
    } catch {
      // Recursive fs.watch may be unsupported on older Linux kernels; graceful fallback
    }
  }

  stopWatcher(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch {
        // Ignore close error
      }
      this.watcher = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.layerExplanationRuns.clear();
    this.stopWatcher();
    this.removeAllListeners();
  }
}

/**
 * Where an agent builds a draft: from the code the map showed when the user reviewed it, and
 * into that branch, so the pull request is exactly the reviewed change on top of what they saw.
 */
function reviewedPlace(target: ResolvedTarget): { startPoint: string; targetBranch: string } {
  switch (target.kind) {
    case "pr":
      return { startPoint: target.headRef, targetBranch: target.prMetadata?.headRefName ?? target.defaultBranch };
    case "branch":
    case "compare":
      return { startPoint: target.headRef, targetBranch: target.branchName ?? target.headRef };
    default:
      // The working tree is built from the commit it sits on (uncommitted edits are not in it).
      return { startPoint: "HEAD", targetBranch: target.currentBranch || target.defaultBranch };
  }
}

/**
 * The layer tree as the user sees it: every layer's id, its sub-layers and its modules (calls are
 * checked edit by edit, so a new import never makes a draft stale on its own).
 * Two trees over the same modules but grouped differently (the quick one and the AI one) differ.
 */
const fingerprints = new WeakMap<ArchitectureModel, string>();
function architectureFingerprint(model: ArchitectureModel): string {
  const known = fingerprints.get(model);
  if (known) return known;
  const hash = createHash("sha256");
  const walk = (layers: readonly ArchitectureLayerNode[]): void => {
    for (const l of layers) {
      hash.update(`${l.id}[${l.modules.join(",")}](`);
      walk(l.children);
      hash.update(")");
    }
  };
  walk(model.layers);
  const print = hash.digest("hex").slice(0, 16);
  fingerprints.set(model, print);
  return print;
}

/** A build refused before it started: one plain reason, nothing run. */
function refusedRun(mode: ApplyChangesRequest["mode"], error: string, failure: NonNullable<AgentRunState["failure"]>): AgentRunState {
  const now = new Date().toISOString();
  return {
    runId: randomUUID().slice(0, 8),
    status: "failed",
    mode,
    startedAt: now,
    finishedAt: now,
    step: error,
    phase: "failed",
    failure,
    error,
    logs: [error]
  };
}

/** The scope to check against the level: a leaf turns into a pointer at itself one level up. */
function placedScopeOf(asked: DraftScope | undefined, placed: DraftScope): DraftScope | undefined {
  return asked && asked.kind !== "level" ? asked : placed;
}

/** The view a draft is reviewed on: the repository and the branch, comparison or pull request in it. */
export function reviewedTargetOf(target: Pick<ResolvedTarget, "repoPath" | "displayLabel"> | undefined): string {
  return target ? `${target.repoPath}|${target.displayLabel}` : "";
}
