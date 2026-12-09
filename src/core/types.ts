import type { LanguageCode } from "../i18n/types.js";

export type DiffStatus = "added" | "modified" | "removed" | "unchanged";

export type DecisionKind =
  | "guard"
  | "branch"
  | "retry"
  | "loop"
  | "try_catch"
  | "throw";

/**
 * A sentence as language-free data: which catalog sentence says it and the code subject it is
 * about, so analysis results serve every language and the words are chosen when prose is composed.
 */
export interface DecisionPhrase {
  key: string;
  subject?: string;
}

export type TriggerPhrase = DecisionPhrase;

export interface DecisionFact {
  id: string;
  kind: DecisionKind;
  predicateSource: string;
  /** The rule in plain words, in the explanation language (English straight out of the parser). */
  plainLanguage: string;
  /** What `plainLanguage` says, as data, for wording it in another language. */
  phrase?: DecisionPhrase;
  line: number;
  diffStatus: DiffStatus;
}

export interface DataContractField {
  name: string;
  typeName: string;
  diffStatus: DiffStatus;
}

export interface DataContractShape {
  id: string;
  name: string;
  displayName: string;
  fields: DataContractField[];
  diffStatus: DiffStatus;
}

export type TriggerKind =
  | "http_route"
  | "cli_command"
  | "mcp_tool"
  | "event_consumer"
  | "scheduled_job"
  | "ui_action"
  | "orchestrator";

export type ChangeRationaleSource = "pr" | "commit" | "agent" | "inferred";

export interface ScenarioStep {
  id: string;
  order: number;
  title: string;
  role: string;
  story: string;
  diffStatus: DiffStatus;
  behavioralChange?: string;
  diffSummary?: string;
  changeRationale?: string;
  changeRationaleSource?: ChangeRationaleSource;
  nodeId: string;
  collaboratorNodeIds: string[];
  /** Downstream FlowScenario IDs whose entrypoint this step calls or routes into. */
  continuesInto?: string[];
  methodId?: string;
  filePath: string;
  startLine: number;
  endLine: number;
  decisions: DecisionFact[];
  contracts: DataContractShape[];
  externalDependencies: ExternalDependencyBadgeInfo[];
  improvementIds: string[];
  codeSnippet?: string;
  diffHunk?: string;
}

export interface FlowScenario {
  id: string;
  rank: number;
  title: string;
  triggerKind: TriggerKind;
  triggerLabel: string;
  /** Exact nodeId (or nodeId::methodName) of the entrypoint that produced this flow. */
  entrypointId?: string;
  /** True only when no explicit trigger existed and an entrypoint root was inferred. */
  inferred?: boolean;
  /** Parent FlowScenario ID when this flow is a method/route variant of a broader entrypoint. */
  parentFlowId?: string;
  /** Short discriminator label when grouped as a variant under parentFlowId. */
  variantLabel?: string;
  /** Child variant FlowScenario IDs grouped under this flow. */
  variantIds?: string[];
  /** Explicit nested/contained sub-flow IDs (variants + downstream called flows) inside this container flow. */
  subFlowIds?: string[];
  /** Upstream FlowScenario IDs that continue into this flow. */
  calledFrom?: string[];
  /** Downstream FlowScenario IDs that steps in this flow continue into. */
  continuesInto?: string[];
  /** Top-level Journey root FlowScenario ID where this end-to-end chain begins. */
  journeyRootId?: string;
  /** Total unique non-external modules reached directly or transitively by this flow. */
  reachedModuleCount?: number;
  story: string;
  outcome: string;
  diffStatus: DiffStatus;
  behavioralDiffSummary?: string;
  diffSummary?: string;
  changeRationale?: string;
  changeRationaleSource?: ChangeRationaleSource;
  steps: ScenarioStep[];
  externalDependencies: ExternalDependencyBadgeInfo[];
  improvementIds: string[];
  decisionsCount: number;
  changedStepsCount: number;
}

export type ArchitectureLayer =
  | "presentation"
  | "api"
  | "application"
  | "domain"
  | "infrastructure"
  | "shared"
  | "external";

export type TargetKind = "working" | "branch" | "compare" | "pr";

export type ForgeProviderKind = "github" | "azdo" | "local";

export interface ForgeRepoRef {
  provider: ForgeProviderKind;
  host: string;
  /** For GitHub: "owner/repo". For Azure DevOps: "org/project/repo". */
  fullName: string;
  repoName: string;
  ownerOrOrg: string;
  project?: string;
  collection?: string;
  orgUrl?: string;
  webUrl: string;
  cloneUrl: string;
}

export interface EnvironmentCapabilities {
  platform: string;
  gitAvailable: boolean;
  agents: {
    copilotCli: boolean;
    claudeCli: boolean;
    codexCli: boolean;
    geminiCli: boolean;
    cursorAgent: boolean;
    aider: boolean;
    openAiKey: boolean;
    anthropicKey: boolean;
    githubModelsToken: boolean;
    mcpHostReady: boolean;
    preferredProvider: string;
  };
  forges: {
    githubAuth: "env" | "git-credential" | "gh-cli" | "unauthenticated";
    azdoAuth: "env" | "git-credential" | "az-cli" | "unauthenticated";
    azdoMcpAvailable: boolean;
  };
}

export interface BranchInfo {
  name: string;
  isRemote: boolean;
  isCurrent: boolean;
  isDefault: boolean;
}

export interface PullRequestSummary {
  number: number;
  title: string;
  author: string;
  state: string;
  headRefName: string;
  baseRefName: string;
  /** Opened from another repository (a fork); undefined when the forge didn't say. */
  crossRepository?: boolean;
  url: string;
  additions?: number;
  deletions?: number;
  body?: string;
}

export interface ResolvedTarget {
  rawInput: string;
  kind: TargetKind;
  repoPath: string;
  repoName: string;
  forge: ForgeRepoRef;
  repoFullName?: string;
  githubHost: string;
  defaultBranch: string;
  currentBranch: string;
  baseRef?: string;
  headRef: string;
  displayLabel: string;
  branchName?: string;
  prMetadata?: PullRequestSummary;
  availableBranches: BranchInfo[];
  openPullRequests: PullRequestSummary[];
  /** False for a plain folder: it has no branches, pull requests or changes to show. */
  isGitRepository: boolean;
}

/** Steps of opening a target the server reports; drawing the map is the browser's own last step. */
export type TargetLoadPhase = "resolving" | "reading" | "comparing" | "analysing";

/** How far a target switch is, sent to every open map while it runs. */
export interface TargetLoadProgress {
  /** Which switch this is: the time it started (epoch ms). */
  startedAt: number;
  /** The id the browser that asked for this switch sent with it. */
  requestId?: string;
  /** With `finished`: the snapshot the switch left on screen (the old one when it failed). */
  snapshotId?: string;
  /** `finished` once the switch is over, whether it worked or not. */
  phase: TargetLoadPhase | "finished";
  /** What was asked for (a path, a branch, a pull request); the repository name once known. */
  input: string;
  repoName?: string;
  /** Files read so far out of all of them, while reading. */
  done?: number;
  total?: number;
}

/** A repository, folder, branch or pull request opened before, to reopen in one click. */
export interface RecentTarget {
  id: string;
  kind: TargetKind;
  label: string;
  repoPath: string;
  repoName: string;
  input: string;
  branch?: string;
  base?: string;
  pr?: number;
  isGitRepository: boolean;
  openedAt: string;
}

export interface MemberField {
  name: string;
  typeName: string;
  visibility?: string;
  line: number;
  diffStatus: DiffStatus;
}

export interface MemberMethod {
  id: string;
  name: string;
  signature: string;
  visibility?: "public" | "private" | "protected" | "internal" | "export";
  returnType?: string;
  startLine: number;
  endLine: number;
  diffStatus: DiffStatus;
  summary?: string;
  codeSnippet?: string;
  diffHunk?: string;
  callsInternal: string[];
  callsExternal: string[];
  decisions?: DecisionFact[];
}

export type ArchNodeKind =
  | "class"
  | "interface"
  | "record"
  | "module"
  | "component"
  | "service"
  | "controller"
  | "repository"
  | "external";

export type SourceLanguage =
  | "csharp"
  | "typescript"
  | "javascript"
  | "python"
  | "other"
  | "external";

export type ExternalServiceKind =
  | "azure-eventhub"
  | "service-bus"
  | "blob-storage"
  | "sql-database"
  | "kusto"
  | "cosmos-nosql"
  | "redis-cache"
  | "key-vault"
  | "ai-provider"
  | "github"
  | "azure-devops"
  | "git-vcs"
  | "filesystem"
  | "http-api";

export interface ExternalDependencyBadgeInfo {
  kind: ExternalServiceKind;
  label: string;
}

export interface SubsystemInfo {
  id: string;
  name: string;
  rootPath: string;
  kind: "dotnet" | "node" | "python" | "go" | "rust" | "service" | "package";
  nodeCount: number;
  changedCount: number;
}

export interface ArchNode {
  id: string;
  name: string;
  displayName?: string;
  role?: string;
  kind: ArchNodeKind;
  externalServiceKind?: ExternalServiceKind;
  language: SourceLanguage;
  layer: ArchitectureLayer;
  filePath: string;
  startLine: number;
  endLine: number;
  diffStatus: DiffStatus;
  inBlastRadius: boolean;
  summary: string;
  /** Where `summary` came from: the author's doc comment, structural inference, or the AI operation. */
  summarySource?: "doc" | "structural" | "ai";
  /**
   * The author's doc comment when `summary` shows something else because the comment is not written
   * in the explanation language; still evidence for the AI operations.
   */
  authorDoc?: string;
  diffSummary?: string;
  changeRationale?: string;
  changeRationaleSource?: ChangeRationaleSource;
  diffHunk?: string;
  codeSnippet?: string;
  implementsInterfaces: string[];
  fields: MemberField[];
  methods: MemberMethod[];
  stageId?: string;
  subsystemId?: string;
  improvementIds: string[];
  decisions?: DecisionFact[];
  triggerKind?: TriggerKind;
  triggerLabel?: string;
  /** What `triggerLabel` says, as data, for wording it in the explanation language. */
  triggerPhrase?: TriggerPhrase;
  isBarrel?: boolean;
  isBootstrapRoot?: boolean;
}

export type ArchEdgeKind =
  | "calls"
  | "implements"
  | "injects"
  | "imports"
  | "external_io"
  | "layer_bypass";

export interface ArchEdge {
  id: string;
  source: string;
  target: string;
  kind: ArchEdgeKind;
  label?: string;
  sourceMethod?: string;
  targetMethod?: string;
  diffStatus: DiffStatus;
  isResolvedFromInterface?: boolean;
  viaInterface?: string;
  /** A direct call between the same two parts was folded into this edge (one edge per pair). */
  alsoCalledDirectly?: boolean;
  /**
   * Every call between the two parts, method by method (`sourceMethod`/`targetMethod` keep only the
   * first): which method of the caller calls which of the callee, as far as the analysis resolved it.
   */
  calledMethods?: Array<{ from: string; to: string }>;
}

export interface MainFlowStage {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  description: string;
  layer: ArchitectureLayer;
  nodeIds: string[];
  primaryFiles: string[];
  entrySymbols: string[];
  diffCounts: {
    added: number;
    modified: number;
    removed: number;
  };
  improvementIds: string[];
  externalDependencies?: ExternalDependencyBadgeInfo[];
}

export interface MainFlowEdge {
  id: string;
  sourceStageId: string;
  targetStageId: string;
  label: string;
  diffStatus: DiffStatus;
  underlyingEdgeIds: string[];
}

export interface SubFlowCluster {
  id: string;
  stageId: string;
  order: number;
  title: string;
  role: string;
  description: string;
  nodeIds: string[];
  diffCounts: {
    added: number;
    modified: number;
    removed: number;
  };
  improvementIds: string[];
  externalDependencies?: ExternalDependencyBadgeInfo[];
}

export interface SubFlowEdge {
  id: string;
  sourceSubFlowId: string;
  targetSubFlowId: string;
  label: string;
  diffStatus: DiffStatus;
}

export type ImprovementCategory =
  | "layer_bypass"
  | "high_coupling"
  | "circular_dependency"
  | "unhandled_external_io"
  | "god_component"
  | "missing_tests"
  | "ai_architecture";

export interface ImprovementRecommendation {
  id: string;
  title: string;
  severity: "high" | "medium" | "opportunity";
  category: ImprovementCategory;
  whatToChange: string;
  whyItMatters: string;
  affectedNodeIds: string[];
  affectedStageIds: string[];
  affectedFiles: string[];
  suggestedPrompt: string;
  source: "static" | "ai";
}

export interface PinnedChangeItem {
  id: string;
  targetType: "node" | "edge" | "stage" | "method" | "improvement";
  targetId: string;
  targetLabel: string;
  filePath?: string;
  line?: number;
  instruction: string;
  createdAt: string;
}

/** One half of a split: a name and the members (sub-layer ids, or module paths of a leaf) it keeps. */
export interface DesignSplitPart {
  name: string;
  purpose?: string;
  members: string[];
}

/**
 * A change to the design drawn on the architecture map: to the layers and calls, not to the code.
 * It stays in the draft until an agent turns the draft into a pull request.
 */
export type DesignDelta =
  | {
      op: "add-layer";
      /** The layer the new one sits in (`root` for the top level). */
      parentId: string;
      name: string;
      purpose: string;
      /** Siblings the new layer calls, and siblings that call it. */
      calls: string[];
      calledBy: string[];
    }
  | { op: "split-layer"; layerId: string; parts: DesignSplitPart[] }
  | { op: "merge-layers"; layerIds: string[]; name: string; purpose?: string }
  | { op: "rename-layer"; layerId: string; name: string }
  | { op: "move-module"; module: string; toLayerId: string }
  | { op: "remove-layer"; layerId: string; reason?: string }
  | { op: "add-call"; fromId: string; toId: string; why?: string }
  | { op: "remove-call"; fromId: string; toId: string; why?: string }
  /** The layer keeps its shape; what it does changes (one plain line). */
  | {
      op: "change-behaviour";
      layerId: string;
      what: string;
      /** The module the user pointed at inside that layer, when they pointed at one. */
      module?: string;
    };

/** What a draft is pointed at on its level: the whole level, one layer, one module or one call. */
export type DraftScope =
  | { kind: "level" }
  | { kind: "layer"; layerId: string }
  | { kind: "module"; layerId: string; path: string }
  | { kind: "call"; fromId: string; toId: string };

/** One change in a draft: a design delta and the reason it is there. */
export interface DesignDraftEdit {
  id: string;
  delta: DesignDelta;
  /** Why this edit serves what the user asked, in the draft's language. */
  reason: string;
  /** Plain one-liner of the edit, in the draft's language. */
  summary: string;
  /** The modules the edit touches (for the agent's brief). */
  affectedFiles: string[];
  /** The user looked at it and kept it. */
  kept?: boolean;
  /** The user drew it on the map themselves (a rename, a call added or taken away). */
  byUser?: boolean;
  /**
   * For an AI edit the user changed by hand (renamed): what the AI proposed. It is still the same
   * edit, so the model proposing it again is this edit, and dropping it drops both.
   */
  aiDelta?: DesignDelta;
}

/**
 * The one design change being shaped for a repository: what the user asked for, what MoleCode
 * understood, and the edits it drew on one level of the map. Kept in MoleCode's folder (`~/.molecode/drafts`), never in the repository.
 */
export interface DesignDraft {
  id: string;
  /** The level the draft is drawn on (`root` for the top level). */
  levelId: string;
  scope: DraftScope;
  /** What the user typed, newest request last. */
  intents: string[];
  /** "I understood: …" in plain words, in the draft's language. */
  understood: string;
  edits: DesignDraftEdit[];
  /** Changes the user dropped: never drawn or built again, even when the draft is redrawn. */
  dropped?: Array<{ summary: string; delta: DesignDelta }>;
  /** The commit the map showed when the draft was drawn: the agent builds on exactly this code. */
  baseCommit?: string;
  /** The layer tree it was drawn on (ids, modules, calls): another grouping makes it stale. */
  mapPrint?: string;
  /** How the draft was written: by the AI operation, or kept as the user's words without AI. */
  source: "ai" | "words";
  language?: string;
  createdAt: string;
  updatedAt: string;
  /** Filled in by the engine: true when the map no longer has a layer the draft names. */
  stale?: boolean;
  /** The revisions before this one, oldest first (kept by the server, never sent to the map). */
  history?: DesignDraft[];
  /** Filled in by the engine for the map: how many revisions Undo can step back through. */
  undoable?: number;
  /**
   * Changes the user drew by hand that the latest request or redraw could not keep (they no longer
   * fit the level or the rest of the draft), by summary: said once, on the revision that lost them.
   */
  lostHandEdits?: string[];
  /**
   * Parts elsewhere on the map (off the draft's level) the change would also need code in, as the AI
   * said, with why. The build may touch one only once the user includes it (`included`).
   */
  alsoAffects?: Array<{
    layerId: string;
    why: string;
    included?: boolean;
    /** The part's code when it was included: a yes holds only for that code. */
    includedPrint?: string;
    /** Named by an earlier revision, not the latest: kept out still (until the user lets it in), and shown so. */
    earlier?: boolean;
    /**
     * What the build is kept out of for it, as the map had it when it was named: still guarded if the
     * map regroups and its id goes.
     */
    guard?: { name: string; files: string[]; dirs?: string[] };
  }>;
  /** Parts the user had let the build change whose reason or code changed since: asked again, said once. */
  askedAgain?: string[];
}

/** The draft as the user saw it when they changed it: which revision, on which view. */
export interface DraftSeen {
  /** `id@updatedAt` of the draft on screen. */
  revision: string;
  /** The view it was on (`reviewedTargetOf`). */
  target: string;
}

export type DesignErrorCode =
  | "unknownOp"
  | "unknownEdit"
  | "noDraft"
  | "draftEmpty"
  | "intentEmpty"
  | "draftChanged"
  | "draftCancelled"
  | "draftUnclear"
  | "draftFailed"
  | "scopeOffLevel"
  | "codeMoved"
  | "noCommit"
  | "mapRegrouped"
  | "draftStale"
  | "draftElsewhere"
  | "nothingToUndo"
  | "mapChanged"
  | "badRequest"
  | "editsConflict"
  | "behaviourEmpty"
  | "unknownLayer"
  | "rootNotAllowed"
  | "nameRequired"
  | "nameTooLong"
  | "nameTaken"
  | "purposeTooLong"
  | "notSiblings"
  | "sameLayer"
  | "callExists"
  | "callMissing"
  | "splitNeedsTwo"
  | "splitEmptyPart"
  | "splitIncomplete"
  | "splitUnknownMember"
  | "splitOverlap"
  | "mergeNeedsTwo"
  | "moduleUnknown"
  | "moduleAlreadyThere"
  | "renameUnchanged";

export interface DesignError {
  code: DesignErrorCode;
  /** The id, name or path the error is about, when there is one. */
  subject?: string;
}


export type DesignOp = DesignDelta["op"];

export interface AgentRunState {
  runId: string;
  status: "running" | "succeeded" | "failed";
  mode: "pr" | "local";
  startedAt: string;
  finishedAt?: string;
  step: string;
  /** Where the run is, for a plain progress line: a copy, the agent, the checks, the pull request. */
  phase?: "preparing" | "changing" | "checking" | "publishing" | "done" | "failed";
  /** Why a failed run stopped, for one plain sentence (the technical error stays in `error`). */
  failure?: "nothingChanged" | "agent" | "git" | "draft" | "destination" | "prNotOpened" | "prMoved" | "prUnverified" | "outOfScope" | "outOfScopeLocal" | "busy";
  /** The branch the pull request went into when it is not the one the map showed (that one is not on the repository). */
  intoDefault?: string;
  /** The parts the user kept out that the agent changed anyway (outOfScope), by name. */
  keptOutTouched?: string[];
  branchName?: string;
  prUrl?: string;
  prNumber?: number;
  commitSha?: string;
  error?: string;
  logs: string[];
}

export interface DiscoveredConcept {
  term: string;
  fullName: string;
  category: string;
  shortTip: string;
  detailedExplanation: string;
  concreteExample: string;
}

export interface UnreachedModuleItem {
  nodeId: string;
  name: string;
  displayName: string;
  filePath: string;
  layer: ArchitectureLayer;
  kind: ArchNodeKind;
  diffStatus: DiffStatus;
  reason: "isolated_module" | "utility_or_config" | "unwired_component";
  evidence?: string;
}

export interface FlowCoverageSummary {
  totalNonTrivialModules: number;
  coveredModuleIds: string[];
  coveredCount: number;
  unreachedModules: UnreachedModuleItem[];
  detectedEntrypointCount: number;
  synthesizedFlowCount: number;
}

export type BuiltInMapLayerKind =
  | "change"
  | "planned"
  | "improvements"
  | "journeys"
  | "external-services"
  | "coverage"
  | "draft";

export type MapLayerKind = BuiltInMapLayerKind | (string & {});

export type LayerAnnotationState =
  | "added"
  | "modified"
  | "removed"
  | "planned"
  | "in_progress"
  | "pr_open"
  | "merged"
  | "hotspot"
  | "unreached"
  | "external"
  | "journey"
  | "proposed"
  | "fit"
  | "conflict";

export type MapLayerTint =
  | "amber"
  | "emerald"
  | "violet"
  | "sky"
  | "indigo"
  | "rose"
  | "teal"
  | "slate";

export interface MapLayerStyle {
  tint: MapLayerTint;
  borderStyle: "solid" | "dashed";
  badgeLabel?: string;
}

export interface LayerNodeAnnotationItem {
  id: string;
  state: LayerAnnotationState;
  badge?: string;
  headline: string;
  rationale?: string;
  severity?: "high" | "medium" | "opportunity";
  prUrl?: string;
  prNumber?: number;
  linkedId?: string;
  tags?: Array<{ id: string; label: string; kind?: string }>;
}

export interface LayerEdgeOverlay {
  id: string;
  sourceId: string;
  targetId: string;
  state: LayerAnnotationState;
  label?: string;
  count?: number;
  rationale?: string;
}

export interface LayerRegionOverlay {
  id: string;
  title: string;
  subtitle: string;
  state: LayerAnnotationState;
  items: Array<{
    id: string;
    title: string;
    subtitle: string;
    evidence?: string;
    filePath?: string;
    diffStatus?: DiffStatus;
  }>;
}

export interface ProposedLayerNode {
  id: string;
  title: string;
  role: string;
  summary: string;
  nearTargetId?: string;
  fitStatus: "fit" | "conflict" | "proposed";
  rationale?: string;
}

export type LayerDepthLevel = 0 | 1 | 2 | 3;

/**
 * The region an overlay covers. Overlays are sized to their scope, never to the whole project:
 * the map turns `anchorIds` into a rectangle from its own layout, and code-level overlays also
 * carry the exact source span they cover.
 */
export interface LayerExtent {
  /** Ids of the cards this overlay annotates (flows at L0, steps at L1, rules/contracts at L2, methods at L3). */
  anchorIds: string[];
  file?: { path: string; startLine: number; endLine: number };
}

export interface MapLayer {
  id: string;
  kind: MapLayerKind;
  depthLevel?: LayerDepthLevel;
  scopeId?: string;
  /**
   * Stable identity `${kind}:L${depthLevel}:${scopeId}`; one overlay per kind, level and scope.
   * Overlays scoped to an architecture layer use `${kind}:layer:${architectureLayerId}`.
   */
  key?: string;
  /** Set when the overlay is scoped to an architecture layer (or `root` for the top level). */
  architectureLayerId?: string;
  extent?: LayerExtent;
  bounds?: { x: number; y: number; width: number; height: number };
  title: string;
  subtitle: string;
  source: "builtin" | "ai" | "file" | "user";
  defaultVisible: boolean;
  defaultOpacity: number;
  style: MapLayerStyle;
  count: number;
  nodeAnnotations: Record<string, LayerNodeAnnotationItem[]>;
  edgeOverlays: LayerEdgeOverlay[];
  regionOverlays: LayerRegionOverlay[];
  proposedNodes?: ProposedLayerNode[];
}

/** A "this layer calls this layer" edge between two sibling layers, backed by real imports or calls. */
export interface ArchitectureLayerCall {
  toLayerId: string;
  /** Short plain reason the caller needs the callee. */
  why: string;
  /** Distinct module-to-module dependencies behind this edge. */
  weight: number;
}

/** A call into a layer from a layer beside its parent. */
export interface ArchitectureLayerEntry {
  fromLayerId: string;
  /** Distinct module-to-module dependencies behind it. */
  weight: number;
}

/** Overlay kinds that can be scoped to an architecture layer. */
export type ArchitectureOverlayKind = "change" | "improvements" | "coverage";

/**
 * One layer of the codebase as an engineer would draw it in a design doc. The top level is the big
 * picture; each layer splits into sub-layers until small cohesive groups of modules, the leaves.
 */
export interface ArchitectureLayerNode {
  id: string;
  /** Short engineer-style name, e.g. "Interfaces" or "Analysis engine". */
  name: string;
  /** One sentence: the single responsibility of this layer. */
  purpose: string;
  /** 0 for the top level. */
  depth: number;
  parentId?: string;
  /** `tooling` marks the quiet layer of scripts and assets the product does not depend on. */
  kind?: "tooling";
  /** True for layers a map should hide until asked (tooling). */
  hiddenByDefault?: boolean;
  /** Sub-layers. May be empty in a trimmed payload even when `childCount` > 0. */
  children: ArchitectureLayerNode[];
  childCount: number;
  /** Files owned directly; only leaves own files, so every module sits in exactly one leaf. */
  modules: string[];
  /**
   * Shared type and contract modules among `modules`: they belong here, but other layers using them
   * is not drawn as a call.
   */
  sharedKernel?: string[];
  /** Files in this layer and all its descendants. */
  moduleCount: number;
  /** Ids of the journeys (FlowScenario ids) that run through this layer. */
  flows: string[];
  /**
   * For each journey whose steps pass through this layer, the indexes of its steps that run here, in
   * order (a first index of 0 means the journey starts in this layer). Merging them across sibling
   * layers gives the journey's path through a level, revisits included.
   */
  flowSteps?: Record<string, number[]>;
  /** Layers outside this layer's parent (beside it or further out) that call into it. */
  enteredFrom?: ArchitectureLayerEntry[];
  /** Top level only: the zone of the system picture this layer runs in. */
  zoneId?: string;
  /**
   * Top level only: the ways into the system this layer handles, read from the code (a route group,
   * a message it consumes, a timer, a background worker), with a few words of what says so.
   */
  waysIn?: Array<{ kind: "http" | "message" | "timer" | "background"; group: string; evidence: string }>;
  /** Edges to sibling layers at the same level. */
  calls: ArchitectureLayerCall[];
  /** Overlay item counts for this layer and its descendants. */
  overlayCounts?: Partial<Record<ArchitectureOverlayKind, number>>;
}

export interface ArchitectureModel {
  /** `deterministic` until the AI operation refines the tree. */
  source: "deterministic" | "ai";
  /** Identity of the module set the tree was built for. */
  signature: string;
  /** Language its names, purposes and call reasons are written in. */
  language?: LanguageCode;
  /** The product's layers, big picture first. */
  layers: ArchitectureLayerNode[];
  /**
   * The running system around the top-level layers, the way its authors draw it: who starts work,
   * where data is kept, what is outside, the boundaries the parts run in, and labelled arrows for
   * what flows between them.
   */
  system?: SystemPicture;
  /** The exact evidence `system` was drawn from; a model kept on screen over newer evidence drops its picture. */
  systemFingerprint?: string;
  /**
   * Scripts, assets and other tooling the product does not depend on: kept beside the layers (not
   * part of the big picture) and hidden unless a reader asks for it.
   */
  tooling?: ArchitectureLayerNode;
  /**
   * Only on a deterministic tree that the AI should refine: whether it is reading the code now (the
   * map waits for it, the deterministic tree is not shown as the map), or can't (no AI tool set up,
   * or it failed), in which case the tree is shown labelled as a rough map.
   */
  refinement?: ArchitectureRefinement;
}

/** Something on the system picture that is not this repository's code: who starts work, where data is kept, an outside service. */
export interface SystemNode {
  id: string;
  /** `actor`: a person or system that starts work; `store`: where data is kept; `external`: a service outside this code. */
  kind: "actor" | "store" | "external";
  name: string;
  /** One short sentence on what it is for this system, when known. */
  purpose?: string;
  /** Zone it sits in. */
  zoneId?: string;
  /** Files that talk to it (stores and outside services): where to look in the code. */
  modules?: string[];
}

/** A boundary the parts run inside (a process, a region, a trust boundary), drawn as a frame. */
export interface SystemZone {
  id: string;
  name: string;
  /** The zone it sits inside. */
  parentId?: string;
}

/** A labelled arrow on the system picture: what flows from one part to another at run time. */
export interface SystemLink {
  id: string;
  /** Id of a top-level layer or a system node. */
  from: string;
  to: string;
  /** A few plain words for what flows ("place an order", "reads and writes"). */
  label: string;
  /** Fire-and-forget or background work, drawn dashed. */
  async?: boolean;
  /**
   * What in the code backs it, in its direction: a call at run time (`runtime`), the app host's wiring
   * (`host`), an entry point (`entry`) or a store or outside-service client (`client`). A plain
   * import never backs an arrow.
   */
  evidence: "runtime" | "host" | "entry" | "client";
}

/** One message in the central flow: from one part to another, in order. */
export interface SystemFlowStep {
  from: string;
  to: string;
  label: string;
  /** The files that do this step. */
  modules: string[];
}

/** The system's central flow ("life of a request"), told as a sequence across the parts. */
export interface SystemFlow {
  title: string;
  steps: SystemFlowStep[];
}

export interface SystemPicture {
  /** `ai` when the AI drew it from the evidence, `deterministic` when it was read from the runtime facts alone. */
  source: "deterministic" | "ai";
  nodes: SystemNode[];
  zones: SystemZone[];
  links: SystemLink[];
  centralFlow?: SystemFlow;
  /** Where the repository's own design docs and its code disagree, in plain words. */
  docNotes?: string[];
  /** Design docs the picture was read with, when there were any. */
  docs?: string[];
}

export interface ArchitectureRefinement {
  state: "reading" | "unavailable" | "failed";
  /** Epoch ms the AI started reading. */
  startedAt?: number;
  /** How long the whole read is likely to take, from earlier reads on this machine. */
  estimateMs?: number;
  /** Files it reads, for the progress line. */
  moduleCount?: number;
  /** The tree shown is the previous AI tree, kept while the AI reads files that were added or removed. */
  updating?: boolean;
  /** The tree shown is the AI's; only the system picture around it is being drawn (with `updating`). */
  drawingPicture?: boolean;
  /** From the second round on: the AI is fixing its own draft (round `attempt` of `maxAttempts`). */
  attempt?: number;
  maxAttempts?: number;
}

export interface MoleCodeSnapshot {
  generatedAt: string;
  /** Language every explanation in this snapshot is written in, deterministic and AI text alike. */
  language?: LanguageCode;
  target: ResolvedTarget;
  capabilities: EnvironmentCapabilities;
  stats: {
    totalFiles: number;
    totalNodes: number;
    totalEdges: number;
    addedNodes: number;
    modifiedNodes: number;
    removedNodes: number;
    blastRadiusNodes: number;
    improvementsCount: number;
  };
  mainFlow: {
    narrative: string;
    source: "deterministic" | "ai_enriched";
    stages: MainFlowStage[];
    edges: MainFlowEdge[];
    subFlows?: SubFlowCluster[];
    subFlowEdges?: SubFlowEdge[];
  };
  nodes: ArchNode[];
  edges: ArchEdge[];
  subsystems?: SubsystemInfo[];
  /** The codebase's real architecture layers, big picture first. */
  architecture?: ArchitectureModel;
  scenarios?: FlowScenario[];
  flowCoverage?: FlowCoverageSummary;
  layers?: MapLayer[];
  concepts?: DiscoveredConcept[];
  improvements: ImprovementRecommendation[];
  pinnedChanges: PinnedChangeItem[];
  /** The design change being drafted for this repository, if any (see `DesignDraft`). */
  designDraft?: DesignDraft;
  activeAgentRun?: AgentRunState;
}

export interface DeepQuestionRequest {
  question: string;
  elementType: "stage" | "node" | "edge" | "method" | "improvement";
  elementId: string;
  /**
   * Language to answer in; the server checks it with `isLanguageCode` and, when it is absent or
   * unknown, answers in the language chosen in the settings.
   */
  language?: LanguageCode;
}

export interface DeepQuestionResponse {
  answer: string;
  provider: string;
  referencedFiles: string[];
}

/** One example input a walkthrough asks for before its simulated run. */
export interface WalkthroughQuestion {
  id: string;
  /** What to ask, in plain words ("What does the user type?"). */
  question: string;
  /** A realistic answer, offered ready to accept. */
  example: string;
}

/** A real place where the app starts, offered as the starting point of a walkthrough. */
export interface WalkthroughStart {
  /** The journey (`FlowScenario` id) a run from here follows. */
  flowId: string;
  triggerKind: TriggerKind;
  /** What starts it, in plain words ("A user sends a message in the chat"). */
  label: string;
  /** One or two example inputs that matter for this run. */
  questions: WalkthroughQuestion[];
}

export interface WalkthroughStartsResponse {
  starts: WalkthroughStart[];
  source: "ai" | "fallback";
  /** True while the AI is still writing better starts; ask again with `wait` to get them. */
  pending: boolean;
  /** Whether an AI tells the walk; without one the walk asks for no example (it would change nothing). */
  ai: boolean;
}

/** The user's answer to one walkthrough question. */
export interface WalkthroughAnswer {
  questionId: string;
  question: string;
  answer: string;
}

export interface RunSimulationRequest {
  flowId: string;
  answers: WalkthroughAnswer[];
  language?: LanguageCode;
}

/** One step of a simulated run, tied to a real journey step. */
export interface RunSimulationStep {
  /** The journey step (`ScenarioStep` id). */
  stepId: string;
  /** The architecture layers the step's code sits in, top level first; empty when unknown. */
  layerPath: string[];
  /** What this step does with the example input, in one or two plain sentences. */
  narration: string;
  /** What the step adds to the data, as short fragments ("owner checked"). */
  dataAdded: string[];
  /** Where the run could take another turn here, as one sentence ("If …, it stops here."). */
  branch?: string;
}

/** A simulated run along one journey with the user's example input. */
export interface RunSimulation {
  flowId: string;
  language: LanguageCode;
  steps: RunSimulationStep[];
  /** What happened end to end, in up to three lines. */
  summary: string[];
  source: "ai" | "fallback";
}

export interface RunSimulationResponse {
  simulation: RunSimulation;
  /** True while the AI is still writing the narration; ask again with `wait` to get it. */
  pending: boolean;
}
/**
 * How far an answer is: reading what the map knows about the place asked about, asking a model
 * (the one being tried, by its provider id), or writing the answer from the map without one.
 */
export type AskStage =
  | { stage: "map" }
  | { stage: "asking"; provider: string }
  | { stage: "fallback" };

/** One neighbour of a layer on the card: who calls it (or whom it calls) and why, in plain words. */
export interface LayerExplanationCall {
  layerId: string;
  name: string;
  why: string;
}

/** One part of a layer: a sub-layer (opens on the map) or, in a leaf, one of its modules (opens its code). */
export interface LayerExplanationPart {
  kind: "layer" | "module";
  /** The sub-layer's id, or the module's file path. */
  id: string;
  name: string;
  /** What this part does for the layer, in one plain sentence ("" when nothing is known). */
  what: string;
}

/** One step of how a layer works: a short subject lead-in, then one plain sentence. */
export interface LayerExplanationStep {
  /** A few words naming what happens ("Reads the request"); "" when the model gave none. */
  lead: string;
  text: string;
}

/**
 * A layer explained in depth, for someone who has never seen its code: what it is for, how it works,
 * what it takes care of and what it leaves to others, its calls in and out, its parts and anything
 * worth knowing. Written by the AI from the layer's real code, or (`fallback`) only what the map knows.
 */
export interface LayerExplanation {
  layerId: string;
  language: LanguageCode;
  /** What the layer is for, in one or two sentences. */
  summary: string;
  /** How it works: steps in the order the work happens when `ordered`, otherwise points by part or concern (empty in the fallback). */
  steps: LayerExplanationStep[];
  /** The steps follow calls the code really makes, one after another: they are a numbered sequence. */
  ordered: boolean;
  /** What it is responsible for. */
  owns: string[];
  /** What it deliberately leaves to other layers. */
  avoids: string[];
  /** Layers that call it, and why. */
  callsIn: LayerExplanationCall[];
  /** Layers it calls, and why. */
  callsOut: LayerExplanationCall[];
  parts: LayerExplanationPart[];
  /** Anything notable or surprising: risks, hot spots, outside systems it reaches. */
  notes: string[];
  source: "ai" | "fallback";
}

export interface LayerExplanationResponse {
  explanation: LayerExplanation;
  /** True while the AI can still write it: ask again with `wait` to get it. */
  pending: boolean;
  /**
   * While a run for it is under way: `waiting` for its turn (other explanations, or the map's own
   * reading, come first) or `writing`.
   */
  phase?: "waiting" | "writing";
  /** Whether an AI can write it at all (without one the fallback is all there is). */
  ai: boolean;
}

export interface ApplyChangesRequest {
  mode: "pr" | "local";
  title?: string;
  items?: PinnedChangeItem[];
  improvementId?: string;
  /** Build the repository's design draft (its edits, checked again against the map). */
  draft?: boolean;
  /** The draft revision the user reviewed (`id@updatedAt`); any other revision is refused. */
  draftRevision?: string;
  /** The view it was reviewed on (`repoPath|displayLabel`): a build from any other view is refused. */
  reviewedTarget?: string;
  directInstruction?: {
    targetType: PinnedChangeItem["targetType"];
    targetId: string;
    targetLabel: string;
    filePath?: string;
    line?: number;
    instruction: string;
  };
}
