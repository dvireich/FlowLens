import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import {
  answerDeepQuestion,
  type CustomChangeApplier,
  type CustomQuestionRunner,
  detectEnvironmentCapabilities,
  executeAgentChanges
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
import { loadCachedArchitecture, refineArchitectureWithAi } from "./architecture-operation.js";
import { SharedAiRun } from "./shared-ai-run.js";
import {
  deleteDesignPlan as deleteDesignPlanFile,
  loadDesignPlans,
  saveDesignPlan as saveDesignPlanFile
} from "./design-plan-store.js";
import {
  describeDesignErrors,
  designAffectedFiles,
  designPlanInstruction,
  resolveDesignPlansForAgent,
  MAX_NOTE_LENGTH,
  summarizeDesignDelta,
  validateDesignDelta,
  withDesignPlanPlacement
} from "./design-plans.js";
import { synthesizeMainSystemFlow } from "./flow-synthesizer.js";
import { isInAnalysisIgnoredDir } from "./git-utils.js";
import { detectImprovements } from "./improvements.js";
import { produceAllMapLayers, withArchitectureOverlayCounts } from "./map-layers.js";
import { readProductNames, synthesizeScenariosWithCoverage } from "./scenario-synthesizer.js";
import { recordRecentTarget } from "./recent-targets.js";
import { emptyTarget } from "./target-errors.js";
import { listForgeOpenPullRequests } from "./forge.js";
import { type ResolveTargetOptions, resolveTarget } from "./target-resolver.js";
import type {
  AgentRunState,
  ApplyChangesRequest,
  ArchitectureModel,
  DeepQuestionRequest,
  DeepQuestionResponse,
  DesignError,
  DesignPlan,
  EnvironmentCapabilities,
  MoleCodeSnapshot,
  PinnedChangeItem,
  PullRequestSummary,
  ResolvedTarget,
  TargetLoadProgress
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

export interface MoleCodeEngineOptions {
  initialTarget?: ResolveTargetOptions;
  watch?: boolean;
  forceWorkers?: boolean;
  questionRunner?: CustomQuestionRunner;
  changeApplier?: CustomChangeApplier;
  aiCompleteFn?: PromptCompletionFn;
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
  capabilities: EnvironmentCapabilities;
  /** Never handed out: every view works on its own copy. */
  graph: AnalyzedGraphResult;
  parsedHeadFiles: ParsedFileResult[];
  proseContext: GraphProseContext;
  productNames: string[];
  /** The project's own description (package.json, README), as written: evidence in any language. */
  projectDescription: string;
  prefetchScheduled: boolean;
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

export class MoleCodeEngine extends EventEmitter {
  private currentTargetOpts: ResolveTargetOptions;
  private snapshot: MoleCodeSnapshot | null = null;
  /** Last snapshot `refresh` emitted and its content, to skip emitting identical ones. */
  private lastRefreshSnapshot: MoleCodeSnapshot | null = null;
  private lastRefreshContentKey = "";
  private pinnedChanges: PinnedChangeItem[] = [];
  /** Design proposals of the repository at `designPlansRepo`. */
  private designPlans: DesignPlan[] = [];
  private designPlansRepo = "";
  private activeAgentRun?: AgentRunState;
  private watcher: fs.FSWatcher | null = null;
  private debounceTimer: NodeJS.Timeout | null = null;
  private readonly watchEnabled: boolean;
  private readonly forceWorkers?: boolean;
  private readonly questionRunner?: CustomQuestionRunner;
  private readonly changeApplier?: CustomChangeApplier;
  private readonly aiCompleteFn?: PromptCompletionFn;
  private fixedLanguage?: LanguageCode;
  private readonly prefetchOption?: boolean;
  private analysis?: EngineAnalysis;
  private architecture?: ArchitectureModel;
  private latestArchitectureEvidence?: ArchitectureEvidence;
  /** Signature (with language) of the semantic explanations the snapshot on screen should carry. */
  private currentSemanticSignature = "";
  private readonly architectureRuns = new Map<string, SharedAiRun>();
  private readonly architectureFailures = new Set<string>();
  private readonly semanticRuns = new Map<string, SharedAiRun>();
  /** The architecture read of the view on screen; other AI calls wait for it (`yieldToForegroundArchitecture`). */
  private foregroundArchitectureRead: Promise<unknown> = Promise.resolve();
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

  /** Makes an analysis the current one. */
  private commitAnalysis(analysis: EngineAnalysis): void {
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
    const openPullRequests = listForgeOpenPullRequests(resolvedTarget.repoPath, resolvedTarget.forge).catch(
      () => []
    );
    const [analysis, capabilities] = await Promise.all([
      analyzeRepositoryGraph(resolvedTarget, {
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
      detectEnvironmentCapabilities(resolvedTarget.repoPath, resolvedTarget.forge)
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
      capabilities,
      graph: analysis.graph,
      parsedHeadFiles: analysis.parsedHeadFiles,
      proseContext: analysis.proseContext,
      productNames: readProductNames(resolvedTarget.repoPath),
      projectDescription: readProjectDescription(resolvedTarget.repoPath, resolvedTarget.repoName),
      prefetchScheduled: false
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
    this.latestArchitectureEvidence = view.evidence;
    this.architecture = view.architecture;
    this.currentSemanticSignature = view.semanticSignature;

    const primary: Array<Promise<unknown>> = [];
    if (this.aiAvailable(view.analysis)) {
      // The first map waits for the architecture tree, so its call goes first and alone: the
      // semantic enrichment starts only once it lands, instead of competing with it for the provider.
      const evidence = view.evidence;
      const architectureOnScreen = (): boolean =>
        this.latestArchitectureEvidence?.signature === evidence.signature &&
        this.latestArchitectureEvidence.language === evidence.language;
      const architectureRead =
        view.architecture.source === "deterministic"
          ? this.refineArchitectureInBackground(evidence, view.analysis.target.repoPath, architectureOnScreen)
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
      return this.snapshot;
    }
    this.snapshot = composed;
    this.lastRefreshSnapshot = composed;
    this.lastRefreshContentKey = contentKey;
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
      if (view.architecture.source === "deterministic") {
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
    const composed: MoleCodeSnapshot = {
      ...base,
      pinnedChanges: [...this.pinnedChanges],
      activeAgentRun: this.activeAgentRun,
      architecture: this.architecture,
      designPlans: this.plansOf(base.target.repoPath).map((p) =>
        withDesignPlanPlacement(p, this.architecture)
      )
    };
    composed.architecture = withArchitectureOverlayCounts(composed);
    composed.layers = produceAllMapLayers(composed);
    return composed;
  }

  /**
   * Runs the AI architecture operation once per module set and language, shared by whoever asks
   * for it, and swaps the refined tree in when it lands, as long as the repository still has the
   * same modules and that language is the one on screen. It makes no further attempt once nobody
   * wants the tree (the view left the screen and no prefetch waits for it); a read stopped that
   * way is not a failure, so asking again starts a fresh one.
   */
  private refineArchitectureInBackground(
    evidence: ArchitectureEvidence,
    repoPath: string,
    stillWanted: () => boolean
  ): Promise<void> {
    const runKey = `${evidence.signature}:${evidence.language ?? ""}`;
    const running = this.architectureRuns.get(runKey);
    if (running) return running.join(stillWanted) as Promise<void>;
    if (
      (process.env.MOLECODE_DISABLE_BG_AI === "1" && !this.aiCompleteFn) ||
      this.architectureFailures.has(runKey)
    ) {
      return Promise.resolve();
    }
    const shared = new SharedAiRun(stillWanted);
    let stopped = false;
    const leave = (): void => {
      if (this.architectureRuns.get(runKey) === shared) this.architectureRuns.delete(runKey);
    };
    const run = refineArchitectureWithAi(evidence, this.aiCompleteFn ?? completePrompt, {
      cwd: repoPath,
      log: (message) => {
        if (process.env.MOLECODE_AI_LOG !== "0") process.stderr.write(`[molecode:ai] ${message}\n`);
      },
      beforeEachCall: async () => {
        stopped = this.disposed || !shared.wanted();
        if (stopped) leave();
        return !stopped;
      }
    })
      .catch(() => null)
      .then((model) => {
        leave();
        if (!model) {
          if (!stopped) this.architectureFailures.add(runKey);
          return;
        }
        const latest = this.latestArchitectureEvidence;
        if (
          !latest ||
          latest.signature !== model.signature ||
          latest.language !== evidence.language ||
          !this.snapshot
        ) {
          return;
        }
        this.architecture = loadCachedArchitecture(latest) ?? model;
        this.publish(this.snapshot);
      });
    this.architectureRuns.set(runKey, shared.start(run));
    return run;
  }

  addPinnedChange(
    input: Omit<PinnedChangeItem, "id" | "createdAt">
  ): PinnedChangeItem {
    const item: PinnedChangeItem = {
      ...input,
      id: `pin-${randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString()
    };
    this.pinnedChanges.push(item);
    if (this.snapshot) this.publish(this.snapshot);
    return item;
  }

  removePinnedChange(id: string): void {
    this.pinnedChanges = this.pinnedChanges.filter((p) => p.id !== id);
    if (this.snapshot) this.publish(this.snapshot);
  }

  /** Saved design proposals of a repository, read from disk once and kept in step after. */
  private plansOf(repoPath: string): DesignPlan[] {
    if (this.designPlansRepo !== repoPath) {
      this.designPlansRepo = repoPath;
      this.designPlans = loadDesignPlans(repoPath);
    }
    return this.designPlans;
  }

  getDesignPlans(): DesignPlan[] {
    return this.snapshot?.designPlans ?? [];
  }

  /**
   * Adds a design proposal, or replaces the one with `id`, after checking it against the full
   * architecture. Returns why it cannot apply when it does not.
   */
  saveDesignPlan(
    input: { delta: unknown; note?: unknown },
    id?: string
  ): { ok: true; plan: DesignPlan } | { ok: false; errors: DesignError[]; message: string } {
    const t = createTranslator(this.getLanguage());
    const snapshot = this.snapshot;
    const model = this.architecture;
    if (!snapshot || !model) {
      const errors: DesignError[] = [{ code: "unknownLayer" }];
      return { ok: false, errors, message: describeDesignErrors(errors, t) };
    }
    const repoPath = snapshot.target.repoPath;
    const plans = this.plansOf(repoPath);
    const existing = id ? plans.find((p) => p.id === id) : undefined;
    if (id && !existing) {
      const errors: DesignError[] = [{ code: "unknownPlan", subject: id }];
      return { ok: false, errors, message: describeDesignErrors(errors, t) };
    }
    const result = validateDesignDelta(input.delta, model);
    if (!result.ok) return { ...result, message: describeDesignErrors(result.errors, t) };
    const now = new Date().toISOString();
    const note = typeof input.note === "string" ? input.note.trim().slice(0, MAX_NOTE_LENGTH) : "";
    const plan: DesignPlan = {
      id: existing?.id ?? `plan-${randomUUID().replace(/-/g, "").slice(0, 8)}`,
      delta: result.delta,
      ...(note ? { note } : {}),
      summary: summarizeDesignDelta(result.delta, model, t),
      affectedFiles: designAffectedFiles(result.delta, model),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    saveDesignPlanFile(repoPath, plan);
    this.designPlans = existing ? plans.map((p) => (p.id === plan.id ? plan : p)) : [...plans, plan];
    this.publishPlans(snapshot);
    return { ok: true, plan: withDesignPlanPlacement(plan, model) };
  }

  removeDesignPlan(id: string): boolean {
    const snapshot = this.snapshot;
    if (!snapshot) return false;
    const plans = this.plansOf(snapshot.target.repoPath);
    if (!plans.some((p) => p.id === id)) return false;
    deleteDesignPlanFile(snapshot.target.repoPath, id);
    this.designPlans = plans.filter((p) => p.id !== id);
    this.publishPlans(snapshot);
    return true;
  }

  /**
   * A proposal changes only the plans and the planned overlay, so clients get just the plans
   * (`plans` event) instead of the whole snapshot, and fetch the overlays of the level they show.
   */
  private publishPlans(snapshot: MoleCodeSnapshot): void {
    this.snapshot = this.compose(snapshot);
    this.emit("plans", this.snapshot.designPlans ?? []);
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

  async askQuestion(req: DeepQuestionRequest): Promise<DeepQuestionResponse> {
    const snap = await this.getSnapshot();
    const language = isLanguageCode(req.language) ? req.language : this.getLanguage();
    return answerDeepQuestion(snap, { ...req, language }, this.questionRunner);
  }

  async applyChanges(req: ApplyChangesRequest): Promise<AgentRunState> {
    const snap = await this.getSnapshot();
    // Design proposals reach the agent as precise briefs, checked again against the map as it is now.
    let request = req;
    let implementedPlanIds: string[] = [];
    if (req.designPlanIds && req.designPlanIds.length > 0) {
      const resolved = resolveDesignPlansForAgent(
        this.plansOf(snap.target.repoPath),
        req.designPlanIds,
        this.architecture
      );
      if (!resolved.ok) {
        const now = new Date().toISOString();
        const error = describeDesignErrors(resolved.errors, createTranslator(this.getLanguage()));
        return { runId: randomUUID().slice(0, 8), status: "failed", mode: req.mode, startedAt: now, finishedAt: now, step: error, error, logs: [error] };
      }
      const designItems: PinnedChangeItem[] = resolved.plans.map((plan) => ({
        id: plan.id,
        targetType: "stage",
        targetId: plan.id,
        targetLabel: plan.summary,
        filePath: plan.affectedFiles[0],
        instruction: designPlanInstruction(plan, this.architecture!),
        createdAt: plan.createdAt
      }));
      request = { ...req, items: [...(req.items ?? []), ...designItems] };
      implementedPlanIds = resolved.plans.map((p) => p.id);
    }
    const result = await executeAgentChanges(
      snap,
      request,
      (progress) => {
        this.activeAgentRun = progress;
        if (this.snapshot) this.snapshot = this.compose(this.snapshot);
        this.emit("agent-progress", progress);
      },
      this.changeApplier
    );

    if (result.status === "succeeded") {
      // The pins it was given are done (all of them when it was given none and no other source).
      const usedPins =
        (req.items?.length ?? 0) > 0 ||
        (!req.directInstruction && !req.improvementId && implementedPlanIds.length === 0);
      if (usedPins) {
        this.pinnedChanges = [];
      }
      // Implemented proposals are now a pull request: it comes back as the change layer.
      for (const id of implementedPlanIds) deleteDesignPlanFile(snap.target.repoPath, id);
      if (implementedPlanIds.length > 0) {
        this.designPlans = this.designPlans.filter((p) => !implementedPlanIds.includes(p.id));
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
          base: snap.target.defaultBranch,
          input: ""
        });
      } else {
        await this.refresh();
      }
    }

    return result;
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
    this.stopWatcher();
    this.removeAllListeners();
  }
}
