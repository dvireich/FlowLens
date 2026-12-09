import type { LanguageCode, LanguagePreference } from "../i18n/types";
import type { AgentRunState as CoreAgentRunState, DesignDraft, SystemPicture } from "../core/types";

/** The design draft and walkthroughs are one model shared with the server (type-only, so nothing of it is bundled). */
export type {
  DesignDelta,
  DesignError,
  DesignErrorCode,
  DesignDraft,
  DesignDraftEdit,
  DesignOp,
  DesignSplitPart,
  DraftScope,
  DraftSeen,
  LayerExplanation,
  LayerExplanationCall,
  LayerExplanationPart,
  LayerExplanationResponse,
  LayerExplanationStep,
  RunSimulation,
  RunSimulationResponse,
  RunSimulationStep,
  SystemFlow,
  SystemFlowStep,
  SystemLink,
  SystemNode,
  SystemPicture,
  SystemZone,
  WalkthroughAnswer,
  WalkthroughQuestion,
  WalkthroughStart,
  WalkthroughStartsResponse,
  AskStage
} from "../core/types";

export type DiffStatus = "added" | "modified" | "removed" | "unchanged";

export type DecisionKind =
  | "guard"
  | "branch"
  | "retry"
  | "loop"
  | "try_catch"
  | "throw";

export interface DecisionFact {
  id: string;
  kind: DecisionKind;
  predicateSource: string;
  plainLanguage: string;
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

export interface DiscoveredConcept {
  term: string;
  fullName: string;
  category: string;
  shortTip: string;
  detailedExplanation: string;
  concreteExample: string;
}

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
  entrypointId?: string;
  inferred?: boolean;
  parentFlowId?: string;
  variantLabel?: string;
  variantIds?: string[];
  subFlowIds?: string[];
  calledFrom?: string[];
  continuesInto?: string[];
  journeyRootId?: string;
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

export type ZoomRung = 1 | 2 | 3 | 4;
export type WorkspaceLens = "scenarios" | "system-map";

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
    geminiCli?: boolean;
    cursorAgent?: boolean;
    aider?: boolean;
    openAiKey: boolean;
    anthropicKey: boolean;
    githubModelsToken: boolean;
    mcpHostReady: boolean;
    preferredProvider: string;
    geminiKey?: boolean;
    ollamaAvailable?: boolean;
    copilotExtensionInstalled?: boolean;
    claudeMcpInstalled?: boolean;
  };
  forges: {
    githubAuth: "env" | "git-credential" | "gh-cli" | "unauthenticated" | string;
    azdoAuth: "env" | "git-credential" | "az-cli" | "unauthenticated" | string;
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

/** What to send to switch the map to a target. */
export interface TargetSwitchPayload {
  input?: string;
  kind?: TargetKind;
  branch?: string;
  base?: string;
  pr?: number | string;
  /** The repository the input is read in; the loaded one when absent. */
  repoPath?: string;
}

/** Steps of opening a target the server reports (`progress` events); `finished` ends it. */
export type TargetLoadPhase = "resolving" | "reading" | "comparing" | "analysing" | "finished";

/** How far a target switch is, as the server reports it to every open map. */
export interface TargetLoadProgress {
  /** Which switch this is: the time it started (epoch ms, server clock). */
  startedAt: number;
  /** The id the browser that asked for this switch sent with it. */
  requestId?: string;
  /** With `finished`: the snapshot the switch left on screen (the old one when it failed). */
  snapshotId?: string;
  phase: TargetLoadPhase;
  input: string;
  repoName?: string;
  done?: number;
  total?: number;
}

export interface DirectoryEntry {
  name: string;
  path: string;
  isGitRepository: boolean;
}

export interface DirectoryListing {
  path: string;
  parent?: string;
  isGitRepository: boolean;
  entries: DirectoryEntry[];
  home: string;
  roots: string[];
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
  kind:
    | "dotnet"
    | "node"
    | "python"
    | "go"
    | "rust"
    | "service"
    | "package";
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

export type SemanticZoomLevel = "macro" | "subflow" | "component";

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

export type AgentRunPhase = "preparing" | "changing" | "checking" | "publishing" | "done" | "failed";
/** Why a build stopped: the server's own list, so a new reason can't be missed here. */
export type AgentRunFailure = NonNullable<CoreAgentRunState["failure"]>;

export interface AgentRunState {
  runId: string;
  status: "running" | "succeeded" | "failed";
  mode: "pr" | "local";
  startedAt: string;
  finishedAt?: string;
  /** The server's own step text: for Details only, never the default view. */
  step: string;
  phase?: AgentRunPhase;
  failure?: AgentRunFailure;
  /** The branch the PR went into when the one the map showed is not on the repository. */
  intoDefault?: string;
  keptOutTouched?: string[];
  branchName?: string;
  prUrl?: string;
  prNumber?: number;
  commitSha?: string;
  error?: string;
  logs: string[];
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

export interface MapLayer {
  id: string;
  kind: MapLayerKind;
  depthLevel?: LayerDepthLevel;
  scopeId?: string;
  /** Overlays scoped to an architecture layer use `${kind}:layer:${architectureLayerId}`. */
  key?: string;
  /** Set when the overlay is scoped to an architecture layer (or `root` for the top level). */
  architectureLayerId?: string;
  extent?: { anchorIds: string[] };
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

/** A "this layer calls this layer" edge between two sibling layers. */
export interface ArchitectureLayerCall {
  toLayerId: string;
  /** Short plain reason the caller needs the callee. */
  why: string;
  /** Distinct module-to-module dependencies behind this edge. */
  weight: number;
}

export type ArchitectureOverlayKind = "change" | "improvements" | "coverage";

/** One layer of the codebase as an engineer would draw it; the top level is the big picture. */
export interface ArchitectureLayerNode {
  id: string;
  name: string;
  /** One sentence: the single responsibility of this layer. */
  purpose: string;
  /** 0 for the top level. */
  depth: number;
  parentId?: string;
  /** Sub-layers. May be empty in a trimmed payload even when `childCount` > 0. */
  children: ArchitectureLayerNode[];
  childCount: number;
  /** Files owned directly; only leaves own files. */
  modules: string[];
  /** Files in this layer and all its descendants. */
  moduleCount: number;
  /** Ids of the journeys (FlowScenario ids) that run through this layer. */
  flows: string[];
  /** Indexes of each journey's steps that run in this layer, in order (first 0: it starts here). */
  flowSteps?: Record<string, number[]>;
  /** Layers outside this layer's parent (beside it or further out) that call into it. */
  enteredFrom?: Array<{ fromLayerId: string; weight: number }>;
  /** Top level only: the zone of the system picture this layer runs in. */
  zoneId?: string;
  /** Edges to sibling layers at the same level. */
  calls: ArchitectureLayerCall[];
  overlayCounts?: Partial<Record<ArchitectureOverlayKind, number>>;
}

export interface ArchitectureModel {
  source: "deterministic" | "ai";
  signature: string;
  layers: ArchitectureLayerNode[];
  /** The running system around the top-level layers (see the server's `SystemPicture`). */
  system?: SystemPicture;
  /** Which evidence the system picture was drawn from: a new one is a new picture. */
  systemFingerprint?: string;
  /** Only on a deterministic tree: whether the AI is still reading the code, or can't. */
  refinement?: ArchitectureRefinement;
}

/** See the server's `ArchitectureRefinement`. */
export interface ArchitectureRefinement {
  state: "reading" | "unavailable" | "failed";
  startedAt?: number;
  estimateMs?: number;
  moduleCount?: number;
  updating?: boolean;
  /** The tree shown is the AI's; only the system picture around it is being drawn, or failed. */
  drawingPicture?: boolean;
  attempt?: number;
  maxAttempts?: number;
}

/** What `/api/layer/:id` returns: a layer with its direct sub-layers and scoped overlays. */
export interface ArchitectureLayerDetail {
  layer: Omit<ArchitectureLayerNode, "children"> | null;
  children: ArchitectureLayerNode[];
  calls: ArchitectureLayerCall[];
  flows: Array<{ id: string; title: string; triggerKind: TriggerKind }>;
  modules: Array<{
    path: string;
    title: string;
    nodeIds: string[];
    diffStatus: DiffStatus;
    leafId: string;
  }>;
  overlays: MapLayer[];
}

export interface MoleCodeSnapshot {
  generatedAt: string;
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
  /** The codebase's real architecture layers (top two levels; deeper ones load lazily). */
  architecture?: ArchitectureModel;
  scenarios?: FlowScenario[];
  flowCoverage?: FlowCoverageSummary;
  layers?: MapLayer[];
  subsystems?: SubsystemInfo[];
  concepts?: DiscoveredConcept[];
  improvements: ImprovementRecommendation[];
  pinnedChanges: PinnedChangeItem[];
  /** The design change being drafted for this repository, if any. */
  designDraft?: DesignDraft;
  activeAgentRun?: AgentRunState;
}

export interface DeepQuestionRequest {
  question: string;
  elementType: "stage" | "node" | "edge" | "method" | "improvement";
  elementId: string;
  /** Language to answer in; defaults to the language the interface is showing. */
  language?: LanguageCode;
}

export interface DeepQuestionResponse {
  answer: string;
  provider: string;
  referencedFiles: string[];
}

export interface ApplyChangesRequest {
  mode: "pr" | "local";
  title?: string;
  items?: PinnedChangeItem[];
  improvementId?: string;
  /** Build the repository's design draft. */
  draft?: boolean;
  /** The draft revision the user reviewed (`id@updatedAt`). */
  draftRevision?: string;
  /** The view it was reviewed on (`repoPath|displayLabel`). */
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

export type ViewMode = "main-flow" | "architecture" | "blast-radius";

export type ExplorerView = "overview" | "flow" | "components";

export interface CodeSheetState {
  lens: "scenarios" | "system-map";
  scenarioId?: string | null;
  stepId?: string | null;
  nodeId?: string | null;
  methodId?: string | null;
  line?: number | null;
  returnLabel: string;
}

export type GraphDirection = "LR" | "TB";

export type UiLanguage = LanguagePreference;

export type UiTheme = "dark" | "light" | "system";

export type AiProviderId =
  | "auto"
  | "copilot"
  | "claude"
  | "codex"
  | "gemini-cli"
  | "cursor"
  | "aider"
  | "openai"
  | "ollama"
  | "anthropic"
  | "gemini"
  | "custom";

/** A coding tool MoleCode plugs into (Copilot through its Canvas extension, the rest over MCP). */
export type IntegrationToolId =
  | "copilot"
  | "claude-code"
  | "codex"
  | "cursor"
  | "windsurf"
  | "vscode"
  | "gemini"
  | "claude-desktop";

export interface IntegrationToolStatus {
  id: IntegrationToolId;
  name: string;
  kind: "extension" | "mcp";
  detected: boolean;
  installed: boolean;
  configPath: string;
}

export interface MoleCodeSettings {
  ai: {
    understandingProvider: AiProviderId;
    agentProvider: AiProviderId;
    openAiApiKey: string;
    openAiBaseUrl: string;
    openAiModel: string;
    ollamaBaseUrl: string;
    ollamaModel: string;
    anthropicApiKey: string;
    anthropicModel: string;
    geminiApiKey: string;
    geminiModel: string;
    customCliTemplate: string;
  };
  forges: {
    githubToken: string;
    githubHost: string;
    azdoPat: string;
    azdoOrgUrl: string;
    createPrAsDraft: boolean;
    branchPrefix: string;
    enableAzdoMcp: boolean;
  };
  integrations: {
    copilotExtensionInstalled: boolean;
    claudeMcpInstalled: boolean;
    mcpConfigSnippet: string;
    tools: IntegrationToolStatus[];
  };
  preferences: {
    language: UiLanguage;
    /** The server's system-locale language, used when `language` is "auto". */
    systemLanguage?: LanguageCode;
    theme: UiTheme;
    autoRefreshWatcher: boolean;
  };
  status?: {
    checkedAt?: string;
    aiConnected?: boolean;
    aiStatusText?: string;
    githubAuthSource?: string;
    azdoAuthSource?: string;
  };
}

export type CheckHealthState = "connected" | "detected" | "missing" | "unknown";

export interface ConnectionTestResult {
  ok: boolean;
  health: CheckHealthState;
  provider?: string;
  latencyMs?: number;
  message: string;
  checkedAt: string;
}

export interface IntegrationInstallResult {
  ok: boolean;
  target: string;
  installedPath?: string;
  message: string;
  snippet?: string;
  /** Every tool's status after the change, when the server reports it. */
  tools?: IntegrationToolStatus[];
}

export interface ConnectedAccountProfile {
  provider: "github" | "azdo";
  connected: boolean;
  disconnectedByUser: boolean;
  login?: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
  profileUrl?: string;
  hostOrOrg?: string;
  authSource: string;
}

export interface AuthStatusPayload {
  github: ConnectedAccountProfile;
  azdo: ConnectedAccountProfile;
  checkedAt: string;
  webFlowStarted?: boolean;
  message?: string;
}

export type SelectedElement =
  | { kind: "layer"; id: string }
  | { kind: "scenario"; id: string; /** The layer whose chip it was picked from, when it was. */ fromLayerId?: string }
  | { kind: "step"; scenarioId: string; stepId: string }
  | { kind: "stage"; id: string }
  | { kind: "subflow"; id: string }
  | { kind: "node"; id: string }
  | { kind: "method"; nodeId: string; methodId: string }
  | { kind: "edge"; id: string; isMainFlow?: boolean; label?: string; summary?: string; diffStatus?: DiffStatus }
  | { kind: "improvement"; id: string }
  | { kind: "rule"; scenarioId: string; stepId: string; ruleId: string }
  /** The system's central flow, told step by step on the system picture; `step` is the one shown. */
  | { kind: "system-flow"; step: number }
  /** An actor, store or outside service on the system picture. */
  | { kind: "system-node"; id: string };
