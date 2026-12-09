import {
  createDemoSnapshot,
  DEFAULT_MCP_SNIPPET,
  DEFAULT_SETTINGS
} from "./demoData";
import {
  getActiveTranslator,
  isLanguageCode,
  isLanguagePreference,
  translate
} from "./i18n";
import type {
  AgentRunFailure,
  AgentRunPhase,
  AgentRunState,
  ApplyChangesRequest,
  ArchEdge,
  ArchitectureLayerDetail,
  ArchitectureLayerNode,
  SystemLink,
  SystemNode,
  SystemPicture,
  SystemZone,
  ArchitectureModel,
  ArchitectureRefinement,
  ArchNode,
  AskStage,
  AuthStatusPayload,
  ConnectedAccountProfile,
  ConnectionTestResult,
  DataContractShape,
  DecisionFact,
  DecisionKind,
  DeepQuestionRequest,
  DeepQuestionResponse,
  DesignDelta,
  DraftSeen,
  DesignDraft,
  DesignError,
  DraftScope,
  DiffStatus,
  ExternalDependencyBadgeInfo,
  MoleCodeSettings,
  MoleCodeSnapshot,
  FlowScenario,
  ImprovementRecommendation,
  IntegrationInstallResult,
  IntegrationToolId,
  IntegrationToolStatus,
  MainFlowEdge,
  MainFlowStage,
  MapLayer,
  PinnedChangeItem,
  RecentTarget,
  ScenarioStep,
  SubFlowCluster,
  SubFlowEdge,
  TargetLoadProgress,
  TargetSwitchPayload,
  TriggerKind,
  DirectoryListing,
  RunSimulationResponse,
  WalkthroughAnswer,
  WalkthroughStartsResponse,
  LayerExplanationResponse} from "./types";
import { BUILD_ID, isStaleServer } from "../build-id";
import { ASK_STREAM_TYPE, type AskStreamLine } from "../core/ask-stream";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

function normalizeExtDeps(raw: unknown): ExternalDependencyBadgeInfo[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isRecord)
    .map((item) => ({
      kind: asString(
        item.kind,
        "http-api"
      ) as ExternalDependencyBadgeInfo["kind"],
      label: asString(item.label, "External Service")
    }));
}

const VALID_DIFF_STATUSES = new Set<DiffStatus>([
  "added",
  "modified",
  "removed",
  "unchanged"
]);

function normalizeDiffStatus(raw: unknown): DiffStatus {
  const str = asString(raw, "unchanged") as DiffStatus;
  return VALID_DIFF_STATUSES.has(str) ? str : "unchanged";
}

const VALID_DECISION_KINDS = new Set<DecisionKind>([
  "guard",
  "branch",
  "retry",
  "loop",
  "try_catch",
  "throw"
]);

function normalizeDecision(raw: unknown, idx: number): DecisionFact {
  const obj = isRecord(raw) ? raw : {};
  const kindStr = asString(obj.kind, "guard") as DecisionKind;
  return {
    id: asString(obj.id, `decision-${idx + 1}`),
    kind: VALID_DECISION_KINDS.has(kindStr) ? kindStr : "guard",
    predicateSource: asString(obj.predicateSource, ""),
    plainLanguage: asString(
      obj.plainLanguage,
      asString(obj.predicateSource, "Conditional execution rule")
    ),
    line: Math.max(1, asNumber(obj.line, 1)),
    diffStatus: normalizeDiffStatus(obj.diffStatus)
  };
}

function normalizeDecisions(raw: unknown): DecisionFact[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(normalizeDecision);
}

function normalizeContract(raw: unknown, idx: number): DataContractShape {
  const obj = isRecord(raw) ? raw : {};
  const name = asString(obj.name, `Contract${idx + 1}`);
  return {
    id: asString(obj.id, `contract-${idx + 1}`),
    name,
    displayName: asString(obj.displayName, name),
    diffStatus: normalizeDiffStatus(obj.diffStatus),
    fields: Array.isArray(obj.fields)
      ? obj.fields.map((f, fIdx) => {
          const field = isRecord(f) ? f : {};
          return {
            name: asString(field.name, `field_${fIdx + 1}`),
            typeName: asString(field.typeName, "unknown"),
            diffStatus: normalizeDiffStatus(field.diffStatus)
          };
        })
      : []
  };
}

function normalizeContracts(raw: unknown): DataContractShape[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(normalizeContract);
}

const VALID_TRIGGER_KINDS = new Set<TriggerKind>([
  "http_route",
  "cli_command",
  "mcp_tool",
  "event_consumer",
  "scheduled_job",
  "ui_action",
  "orchestrator"
]);

function normalizeTriggerKind(
  raw: unknown,
  fallback: TriggerKind = "orchestrator"
): TriggerKind {
  const str = asString(raw, fallback) as TriggerKind;
  return VALID_TRIGGER_KINDS.has(str) ? str : fallback;
}

function normalizeScenarioStep(raw: unknown, idx: number): ScenarioStep {
  const obj = isRecord(raw) ? raw : {};
  return {
    id: asString(obj.id, `step-${idx + 1}`),
    order: asNumber(obj.order, idx + 1),
    title: asString(obj.title, `Execution Step ${idx + 1}`),
    role: asString(obj.role, "Flow Step"),
    story: asString(obj.story, ""),
    diffStatus: normalizeDiffStatus(obj.diffStatus),
    behavioralChange: obj.behavioralChange
      ? asString(obj.behavioralChange)
      : obj.diffSummary
        ? asString(obj.diffSummary)
        : undefined,
    diffSummary: obj.diffSummary
      ? asString(obj.diffSummary)
      : obj.behavioralChange
        ? asString(obj.behavioralChange)
        : undefined,
    changeRationale: obj.changeRationale
      ? asString(obj.changeRationale)
      : undefined,
    changeRationaleSource: obj.changeRationaleSource
      ? (asString(obj.changeRationaleSource) as ScenarioStep["changeRationaleSource"])
      : undefined,
    nodeId: asString(obj.nodeId, ""),
    collaboratorNodeIds: asStringArray(obj.collaboratorNodeIds),
    continuesInto: Array.isArray(obj.continuesInto)
      ? asStringArray(obj.continuesInto)
      : undefined,
    methodId: obj.methodId ? asString(obj.methodId) : undefined,
    filePath: asString(obj.filePath, ""),
    startLine: Math.max(1, asNumber(obj.startLine, 1)),
    endLine: Math.max(1, asNumber(obj.endLine, asNumber(obj.startLine, 1))),
    decisions: normalizeDecisions(obj.decisions),
    contracts: normalizeContracts(obj.contracts),
    externalDependencies: normalizeExtDeps(obj.externalDependencies),
    improvementIds: asStringArray(obj.improvementIds),
    codeSnippet: obj.codeSnippet ? asString(obj.codeSnippet) : undefined,
    diffHunk: obj.diffHunk ? asString(obj.diffHunk) : undefined
  };
}

function normalizeScenario(raw: unknown, idx: number): FlowScenario {
  const obj = isRecord(raw) ? raw : {};
  const steps = Array.isArray(obj.steps)
    ? obj.steps
        .map(normalizeScenarioStep)
        .sort((a, b) => a.order - b.order)
    : [];
  const computedDecisionsCount = steps.reduce(
    (sum, s) => sum + s.decisions.length,
    0
  );
  const computedChangedSteps = steps.filter(
    (s) => s.diffStatus !== "unchanged"
  ).length;
  return {
    id: asString(obj.id, `scenario-${idx + 1}`),
    rank: asNumber(obj.rank, idx + 1),
    title: asString(obj.title, `End-to-End Flow ${idx + 1}`),
    triggerKind: normalizeTriggerKind(obj.triggerKind, "orchestrator"),
    triggerLabel: asString(obj.triggerLabel, "System Entry"),
    entrypointId: obj.entrypointId ? asString(obj.entrypointId) : undefined,
    inferred: obj.inferred === true ? true : undefined,
    parentFlowId: obj.parentFlowId ? asString(obj.parentFlowId) : undefined,
    variantLabel: obj.variantLabel ? asString(obj.variantLabel) : undefined,
    variantIds: Array.isArray(obj.variantIds)
      ? asStringArray(obj.variantIds)
      : undefined,
    subFlowIds: Array.isArray(obj.subFlowIds)
      ? asStringArray(obj.subFlowIds)
      : undefined,
    calledFrom: Array.isArray(obj.calledFrom)
      ? asStringArray(obj.calledFrom)
      : undefined,
    continuesInto: Array.isArray(obj.continuesInto)
      ? asStringArray(obj.continuesInto)
      : undefined,
    journeyRootId: obj.journeyRootId ? asString(obj.journeyRootId) : undefined,
    reachedModuleCount:
      typeof obj.reachedModuleCount === "number"
        ? obj.reachedModuleCount
        : undefined,
    story: asString(obj.story, ""),
    outcome: asString(obj.outcome, ""),
    diffStatus: normalizeDiffStatus(obj.diffStatus),
    behavioralDiffSummary: obj.behavioralDiffSummary
      ? asString(obj.behavioralDiffSummary)
      : obj.diffSummary
        ? asString(obj.diffSummary)
        : undefined,
    diffSummary: obj.diffSummary
      ? asString(obj.diffSummary)
      : obj.behavioralDiffSummary
        ? asString(obj.behavioralDiffSummary)
        : undefined,
    changeRationale: obj.changeRationale
      ? asString(obj.changeRationale)
      : undefined,
    changeRationaleSource: obj.changeRationaleSource
      ? (asString(obj.changeRationaleSource) as FlowScenario["changeRationaleSource"])
      : undefined,
    steps,
    externalDependencies: normalizeExtDeps(obj.externalDependencies),
    improvementIds: asStringArray(obj.improvementIds),
    decisionsCount:
      typeof obj.decisionsCount === "number"
        ? obj.decisionsCount
        : computedDecisionsCount,
    changedStepsCount:
      typeof obj.changedStepsCount === "number"
        ? obj.changedStepsCount
        : computedChangedSteps
  };
}

function formatPlainSymbolTitle(rawName: string): string {
  const withoutParens = rawName.replace(/\(\)/g, "").trim();
  const base = withoutParens.includes("/")
    ? withoutParens.split("/")[0]
    : withoutParens;
  return base
    .replace(/Async$/i, "")
    .replace(/Controller$/i, " Request Handler")
    .replace(/Repository$/i, " Persistence")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inferTriggerFromNode(node?: ArchNode): {
  kind: TriggerKind;
  label: string;
} {
  if (node?.triggerKind) {
    return {
      kind: node.triggerKind,
      label: node.triggerLabel || formatPlainSymbolTitle(node.name)
    };
  }
  const lowerName = (node?.name ?? "").toLowerCase();
  const lowerPath = (node?.filePath ?? "").toLowerCase();
  if (node?.kind === "controller" || lowerName.includes("controller")) {
    return {
      kind: "http_route",
      label: node?.triggerLabel || "HTTP Endpoint"
    };
  }
  if (lowerName.includes("mcp") || lowerPath.includes("mcp")) {
    return { kind: "mcp_tool", label: "MCP Tool" };
  }
  if (lowerName.includes("cli") || lowerPath.includes("cli")) {
    return { kind: "cli_command", label: "CLI Command" };
  }
  if (lowerName.includes("webhook") || lowerName.includes("consumer")) {
    return { kind: "event_consumer", label: "Event Consumer" };
  }
  if (node?.layer === "presentation" || node?.kind === "component") {
    return { kind: "ui_action", label: "User Interaction" };
  }
  return { kind: "orchestrator", label: "System Workflow" };
}

export function synthesizeFallbackScenarios(params: {
  stages: MainFlowStage[];
  nodes: ArchNode[];
  edges: ArchEdge[];
  improvements: ImprovementRecommendation[];
  narrative?: string;
}): FlowScenario[] {
  const { stages, nodes, edges, improvements, narrative } = params;
  if (stages.length === 0 && nodes.length === 0) {
    return [];
  }

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const orderedStages = [...stages].sort((a, b) => a.order - b.order);

  const collectNodeExtDeps = (
    nodeList: ArchNode[],
    stageDeps?: ExternalDependencyBadgeInfo[]
  ): ExternalDependencyBadgeInfo[] => {
    const seen = new Set<string>();
    const out: ExternalDependencyBadgeInfo[] = [];
    for (const d of stageDeps ?? []) {
      const k = `${d.kind}:${d.label}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(d);
      }
    }
    for (const n of nodeList) {
      if (n.externalServiceKind) {
        const label = n.displayName || formatPlainSymbolTitle(n.name);
        const k = `${n.externalServiceKind}:${label}`;
        if (!seen.has(k)) {
          seen.add(k);
          out.push({ kind: n.externalServiceKind, label });
        }
      }
    }
    return out;
  };

  if (orderedStages.length > 0) {
    const steps: ScenarioStep[] = orderedStages.map((stage, sIdx) => {
      const stageNodes = nodes.filter(
        (n) => stage.nodeIds.includes(n.id) || n.stageId === stage.id
      );
      const primaryNode =
        stageNodes.find((n) => n.diffStatus !== "unchanged") ??
        stageNodes[0] ??
        nodes[0];
      const collaborators = stageNodes
        .filter((n) => n.id !== primaryNode?.id)
        .map((n) => n.id);
      if (primaryNode) {
        for (const e of edges) {
          if (
            e.source === primaryNode.id &&
            !collaborators.includes(e.target) &&
            nodeById.has(e.target)
          ) {
            collaborators.push(e.target);
          }
        }
      }

      const stepDiffStatus: DiffStatus =
        stage.diffCounts.added > 0
          ? "added"
          : stage.diffCounts.modified > 0
            ? "modified"
            : stage.diffCounts.removed > 0
              ? "removed"
              : primaryNode?.diffStatus ?? "unchanged";

      const gatheredDecisions: DecisionFact[] = [];
      for (const n of stageNodes) {
        for (const d of n.decisions ?? []) {
          gatheredDecisions.push(d);
        }
        for (const m of n.methods ?? []) {
          for (const d of m.decisions ?? []) {
            if (!gatheredDecisions.some((existing) => existing.id === d.id)) {
              gatheredDecisions.push(d);
            }
          }
        }
      }

      const contracts: DataContractShape[] = stageNodes
        .filter((n) => n.fields.length > 0)
        .slice(0, 2)
        .map((n) => ({
          id: `synth-contract-${n.id}`,
          name: n.name,
          displayName: formatPlainSymbolTitle(n.name),
          diffStatus: n.diffStatus,
          fields: n.fields.slice(0, 4).map((f) => ({
            name: f.name,
            typeName: f.typeName,
            diffStatus: f.diffStatus
          }))
        }));

      const matchedImps = improvements
        .filter(
          (imp) =>
            stage.improvementIds.includes(imp.id) ||
            imp.affectedStageIds.includes(stage.id) ||
            stageNodes.some((sn) => imp.affectedNodeIds.includes(sn.id))
        )
        .map((imp) => imp.id);

      const primaryMethod = primaryNode?.methods[0];
      return {
        id: `synth-step-${stage.id}`,
        order: sIdx + 1,
        title: stage.title.replace(/\(\)/g, ""),
        role: stage.subtitle || `${stage.layer.toUpperCase()} Stage`,
        story:
          stage.description ||
          primaryNode?.summary ||
          `Executes ${stage.title} responsibilities within the flow.`,
        diffStatus: stepDiffStatus,
        behavioralChange: primaryNode?.diffSummary,
        nodeId: primaryNode?.id ?? "",
        collaboratorNodeIds: collaborators.slice(0, 4),
        methodId: primaryMethod?.id,
        filePath:
          stage.primaryFiles[0] || primaryNode?.filePath || "src/index.ts",
        startLine: primaryMethod?.startLine ?? primaryNode?.startLine ?? 1,
        endLine: primaryMethod?.endLine ?? primaryNode?.endLine ?? 25,
        decisions: gatheredDecisions,
        contracts,
        externalDependencies: collectNodeExtDeps(
          stageNodes,
          stage.externalDependencies
        ),
        improvementIds: Array.from(new Set(matchedImps)),
        codeSnippet: primaryMethod?.codeSnippet ?? primaryNode?.codeSnippet,
        diffHunk: primaryMethod?.diffHunk ?? primaryNode?.diffHunk
      };
    });

    const entryNode =
      nodes.find(
        (n) =>
          orderedStages[0].nodeIds.includes(n.id) ||
          n.stageId === orderedStages[0].id
      ) ?? nodes[0];
    const trigger = inferTriggerFromNode(entryNode);
    const changedStepsCount = steps.filter(
      (s) => s.diffStatus !== "unchanged"
    ).length;
    const scenarioDiff: DiffStatus = steps.some((s) => s.diffStatus === "added")
      ? "added"
      : changedStepsCount > 0
        ? "modified"
        : "unchanged";

    const allExt = collectNodeExtDeps(
      nodes,
      steps.flatMap((s) => s.externalDependencies)
    );
    const allImps = Array.from(new Set(steps.flatMap((s) => s.improvementIds)));
    const changedDiffSummaries = steps
      .map((s) => s.behavioralChange)
      .filter((v): v is string => Boolean(v));

    return [
      {
        id: "synth-primary-scenario",
        rank: 1,
        title: `${orderedStages[0].title} to ${
          orderedStages[orderedStages.length - 1].title
        }`.replace(/\(\)/g, ""),
        triggerKind: trigger.kind,
        triggerLabel: trigger.label,
        story:
          narrative ||
          `Traces end-to-end execution across ${steps.length} architectural stages from ingress to completion.`,
        outcome:
          orderedStages[orderedStages.length - 1].description ||
          "Completes end-to-end processing and commits downstream effects.",
        diffStatus: scenarioDiff,
        behavioralDiffSummary: changedDiffSummaries[0],
        steps,
        externalDependencies: allExt,
        improvementIds: allImps,
        decisionsCount: steps.reduce((acc, s) => acc + s.decisions.length, 0),
        changedStepsCount
      }
    ];
  }

  // Fallback when stages are empty but nodes exist
  const steps: ScenarioStep[] = nodes.slice(0, 6).map((node, idx) => ({
    id: `synth-node-step-${node.id}`,
    order: idx + 1,
    title: formatPlainSymbolTitle(node.displayName || node.name),
    role: node.role || `${node.layer.toUpperCase()} ${node.kind}`,
    story:
      node.summary ||
      `Executes ${formatPlainSymbolTitle(node.name)} responsibilities.`,
    diffStatus: node.diffStatus,
    behavioralChange: node.diffSummary,
    nodeId: node.id,
    collaboratorNodeIds: edges
      .filter((e) => e.source === node.id)
      .map((e) => e.target)
      .slice(0, 3),
    methodId: node.methods[0]?.id,
    filePath: node.filePath || "src/index.ts",
    startLine: node.startLine || 1,
    endLine: node.endLine || 20,
    decisions: node.decisions ?? [],
    contracts: [],
    externalDependencies: collectNodeExtDeps([node]),
    improvementIds: node.improvementIds ?? [],
    codeSnippet: node.codeSnippet,
    diffHunk: node.diffHunk
  }));

  const trigger = inferTriggerFromNode(nodes[0]);
  const changedStepsCount = steps.filter(
    (s) => s.diffStatus !== "unchanged"
  ).length;
  return [
    {
      id: "synth-nodes-scenario",
      rank: 1,
      title: `${formatPlainSymbolTitle(nodes[0].name)} Execution Flow`,
      triggerKind: trigger.kind,
      triggerLabel: trigger.label,
      story:
        narrative ||
        `End-to-end execution across ${steps.length} discovered modules.`,
      outcome: "Completes component flow execution.",
      diffStatus: changedStepsCount > 0 ? "modified" : "unchanged",
      steps,
      externalDependencies: collectNodeExtDeps(nodes),
      improvementIds: Array.from(
        new Set(steps.flatMap((s) => s.improvementIds))
      ),
      decisionsCount: steps.reduce((acc, s) => acc + s.decisions.length, 0),
      changedStepsCount
    }
  ];
}

function normalizeNode(raw: unknown, idx: number): ArchNode {
  const obj = isRecord(raw) ? raw : {};
  return {
    id: asString(obj.id, `node-${idx}`),
    name: asString(obj.name, `Component ${idx + 1}`),
    displayName: obj.displayName ? asString(obj.displayName) : undefined,
    role: obj.role ? asString(obj.role) : undefined,
    kind: (asString(obj.kind, "class") as ArchNode["kind"]),
    externalServiceKind: obj.externalServiceKind
      ? (asString(obj.externalServiceKind) as ArchNode["externalServiceKind"])
      : undefined,
    language: (asString(obj.language, "typescript") as ArchNode["language"]),
    layer: (asString(obj.layer, "application") as ArchNode["layer"]),
    filePath: asString(obj.filePath, ""),
    startLine: asNumber(obj.startLine, 1),
    endLine: asNumber(obj.endLine, 1),
    diffStatus: (asString(obj.diffStatus, "unchanged") as ArchNode["diffStatus"]),
    inBlastRadius: asBoolean(obj.inBlastRadius, false),
    summary: asString(obj.summary, ""),
    diffSummary: obj.diffSummary ? asString(obj.diffSummary) : undefined,
    changeRationale: obj.changeRationale
      ? asString(obj.changeRationale)
      : undefined,
    changeRationaleSource: obj.changeRationaleSource
      ? (asString(obj.changeRationaleSource) as ArchNode["changeRationaleSource"])
      : undefined,
    diffHunk: obj.diffHunk ? asString(obj.diffHunk) : undefined,
    codeSnippet: obj.codeSnippet ? asString(obj.codeSnippet) : undefined,
    implementsInterfaces: asStringArray(obj.implementsInterfaces),
    fields: Array.isArray(obj.fields)
      ? obj.fields.map((f, fIdx) => {
          const field = isRecord(f) ? f : {};
          return {
            name: asString(field.name, `field_${fIdx}`),
            typeName: asString(field.typeName, "unknown"),
            visibility: field.visibility ? asString(field.visibility) : undefined,
            line: asNumber(field.line, 1),
            diffStatus: (asString(
              field.diffStatus,
              "unchanged"
            ) as ArchNode["diffStatus"])
          };
        })
      : [],
    methods: Array.isArray(obj.methods)
      ? obj.methods.map((m, mIdx) => {
          const method = isRecord(m) ? m : {};
          const name = asString(method.name, `method_${mIdx}`);
          return {
            id: asString(method.id, `${asString(obj.id, `node-${idx}`)}:${name}`),
            name,
            signature: asString(method.signature, `${name}()`),
            returnType: method.returnType ? asString(method.returnType) : undefined,
            startLine: asNumber(method.startLine, 1),
            endLine: asNumber(method.endLine, 1),
            diffStatus: (asString(
              method.diffStatus,
              "unchanged"
            ) as ArchNode["diffStatus"]),
            summary: method.summary ? asString(method.summary) : undefined,
            codeSnippet: method.codeSnippet
              ? asString(method.codeSnippet)
              : undefined,
            diffHunk: method.diffHunk ? asString(method.diffHunk) : undefined,
            callsInternal: asStringArray(method.callsInternal),
            callsExternal: asStringArray(method.callsExternal),
            decisions: Array.isArray(method.decisions)
              ? normalizeDecisions(method.decisions)
              : undefined
          };
        })
      : [],
    stageId: obj.stageId ? asString(obj.stageId) : undefined,
    improvementIds: asStringArray(obj.improvementIds),
    decisions: Array.isArray(obj.decisions)
      ? normalizeDecisions(obj.decisions)
      : undefined,
    triggerKind: obj.triggerKind
      ? normalizeTriggerKind(obj.triggerKind)
      : undefined,
    triggerLabel: obj.triggerLabel ? asString(obj.triggerLabel) : undefined
  };
}

function normalizeEdge(raw: unknown, idx: number): ArchEdge {
  const obj = isRecord(raw) ? raw : {};
  return {
    id: asString(obj.id, `edge-${idx}`),
    source: asString(obj.source, ""),
    target: asString(obj.target, ""),
    kind: (asString(obj.kind, "calls") as ArchEdge["kind"]),
    label: obj.label ? asString(obj.label) : undefined,
    sourceMethod: obj.sourceMethod ? asString(obj.sourceMethod) : undefined,
    targetMethod: obj.targetMethod ? asString(obj.targetMethod) : undefined,
    diffStatus: (asString(obj.diffStatus, "unchanged") as ArchEdge["diffStatus"]),
    isResolvedFromInterface: asBoolean(obj.isResolvedFromInterface, false),
    viaInterface: obj.viaInterface ? asString(obj.viaInterface) : undefined,
    alsoCalledDirectly: obj.alsoCalledDirectly === true ? true : undefined
  };
}

function normalizeStage(raw: unknown, idx: number): MainFlowStage {
  const obj = isRecord(raw) ? raw : {};
  const counts = isRecord(obj.diffCounts) ? obj.diffCounts : {};
  return {
    id: asString(obj.id, `stage-${idx + 1}`),
    order: asNumber(obj.order, idx + 1),
    title: asString(obj.title, `Stage ${idx + 1}`),
    subtitle: asString(obj.subtitle, ""),
    description: asString(obj.description, ""),
    layer: (asString(obj.layer, "application") as MainFlowStage["layer"]),
    nodeIds: asStringArray(obj.nodeIds),
    primaryFiles: asStringArray(obj.primaryFiles),
    entrySymbols: asStringArray(obj.entrySymbols),
    diffCounts: {
      added: asNumber(counts.added, 0),
      modified: asNumber(counts.modified, 0),
      removed: asNumber(counts.removed, 0)
    },
    improvementIds: asStringArray(obj.improvementIds),
    externalDependencies: normalizeExtDeps(obj.externalDependencies)
  };
}

function normalizeMainFlowEdge(raw: unknown, idx: number): MainFlowEdge {
  const obj = isRecord(raw) ? raw : {};
  return {
    id: asString(obj.id, `mf-edge-${idx}`),
    sourceStageId: asString(obj.sourceStageId, ""),
    targetStageId: asString(obj.targetStageId, ""),
    label: asString(obj.label, ""),
    diffStatus: (asString(
      obj.diffStatus,
      "unchanged"
    ) as MainFlowEdge["diffStatus"]),
    underlyingEdgeIds: asStringArray(obj.underlyingEdgeIds)
  };
}

function normalizeSubFlow(raw: unknown, idx: number): SubFlowCluster {
  const obj = isRecord(raw) ? raw : {};
  const counts = isRecord(obj.diffCounts) ? obj.diffCounts : {};
  return {
    id: asString(obj.id, `subflow-${idx + 1}`),
    stageId: asString(obj.stageId, ""),
    order: asNumber(obj.order, idx + 1),
    title: asString(obj.title, `Sub-Flow ${idx + 1}`),
    role: asString(obj.role, "Functional Pipeline"),
    description: asString(obj.description, ""),
    nodeIds: asStringArray(obj.nodeIds),
    diffCounts: {
      added: asNumber(counts.added, 0),
      modified: asNumber(counts.modified, 0),
      removed: asNumber(counts.removed, 0)
    },
    improvementIds: asStringArray(obj.improvementIds),
    externalDependencies: normalizeExtDeps(obj.externalDependencies)
  };
}

function normalizeSubFlowEdge(raw: unknown, idx: number): SubFlowEdge {
  const obj = isRecord(raw) ? raw : {};
  return {
    id: asString(obj.id, `sf-edge-${idx}`),
    sourceSubFlowId: asString(obj.sourceSubFlowId, ""),
    targetSubFlowId: asString(obj.targetSubFlowId, ""),
    label: asString(obj.label, ""),
    diffStatus: (asString(
      obj.diffStatus,
      "unchanged"
    ) as SubFlowEdge["diffStatus"])
  };
}

function normalizeImprovement(
  raw: unknown,
  idx: number
): ImprovementRecommendation {
  const obj = isRecord(raw) ? raw : {};
  const sev = asString(obj.severity, "medium");
  return {
    id: asString(obj.id, `imp-${idx + 1}`),
    title: asString(obj.title, "Architectural Improvement"),
    severity:
      sev === "high" || sev === "medium" || sev === "opportunity"
        ? sev
        : "medium",
    category: (asString(
      obj.category,
      "ai_architecture"
    ) as ImprovementRecommendation["category"]),
    whatToChange: asString(
      obj.whatToChange,
      asString(obj.description, "Refine component boundary and responsibilities.")
    ),
    whyItMatters: asString(
      obj.whyItMatters,
      asString(obj.impact, "Reduces coupling and prevents regression blast radius.")
    ),
    affectedNodeIds: asStringArray(obj.affectedNodeIds),
    affectedStageIds: asStringArray(obj.affectedStageIds),
    affectedFiles: asStringArray(obj.affectedFiles),
    suggestedPrompt: asString(obj.suggestedPrompt, asString(obj.whatToChange, "")),
    source: asString(obj.source) === "ai" ? "ai" : "static"
  };
}

const AGENT_RUN_PHASES: readonly AgentRunPhase[] = ["preparing", "changing", "checking", "publishing", "done", "failed"];
// Every reason the server can give, checked by the compiler: one left out here would reach the screen as "unknown".
const AGENT_RUN_FAILURE_KINDS = {
  nothingChanged: true,
  agent: true,
  git: true,
  draft: true,
  destination: true,
  prNotOpened: true,
  prMoved: true,
  prUnverified: true,
  outOfScope: true,
  outOfScopeLocal: true,
  busy: true
} satisfies Record<AgentRunFailure, true>;
export const AGENT_RUN_FAILURES = Object.keys(AGENT_RUN_FAILURE_KINDS) as AgentRunFailure[];

export function normalizeAgentRun(raw: unknown): AgentRunState | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const statusRaw = asString(raw.status, "running");
  const status: AgentRunState["status"] =
    statusRaw === "succeeded" || statusRaw === "failed" ? statusRaw : "running";
  return {
    runId: asString(raw.runId, "run-live"),
    status,
    mode: asString(raw.mode) === "local" ? "local" : "pr",
    startedAt: asString(raw.startedAt, new Date().toISOString()),
    finishedAt: raw.finishedAt ? asString(raw.finishedAt) : undefined,
    step: asString(
      raw.step,
      status === "succeeded"
        ? translate("api.agentRun.completed")
        : translate("api.agentRun.working")
    ),
    phase: AGENT_RUN_PHASES.find((p) => p === raw.phase),
    failure: AGENT_RUN_FAILURES.find((f) => f === raw.failure),
    intoDefault: typeof raw.intoDefault === "string" ? raw.intoDefault : undefined,
    keptOutTouched: Array.isArray(raw.keptOutTouched) ? raw.keptOutTouched.filter((p: unknown): p is string => typeof p === "string") : undefined,
    branchName: raw.branchName ? asString(raw.branchName) : undefined,
    prUrl: raw.prUrl ? asString(raw.prUrl) : undefined,
    prNumber: typeof raw.prNumber === "number" ? raw.prNumber : undefined,
    commitSha: raw.commitSha ? asString(raw.commitSha) : undefined,
    error: raw.error ? asString(raw.error) : undefined,
    logs: asStringArray(raw.logs)
  };
}

export function normalizeArchitectureLayer(
  raw: unknown,
  depth = 0,
  parentId?: string
): ArchitectureLayerNode | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id, "");
  if (!id) return null;
  const layerDepth = asNumber(raw.depth, depth);
  const children = Array.isArray(raw.children)
    ? raw.children
        .map((c) => normalizeArchitectureLayer(c, layerDepth + 1, id))
        .filter((c): c is ArchitectureLayerNode => c !== null)
    : [];
  const calls = Array.isArray(raw.calls)
    ? raw.calls.flatMap((c) => {
        if (!isRecord(c)) return [];
        const toLayerId = asString(c.toLayerId, "");
        return toLayerId
          ? [{ toLayerId, why: asString(c.why, ""), weight: asNumber(c.weight, 1) }]
          : [];
      })
    : [];
  const overlayCounts = isRecord(raw.overlayCounts)
    ? (Object.fromEntries(
        Object.entries(raw.overlayCounts).filter(
          ([, v]) => typeof v === "number" && Number.isFinite(v)
        )
      ) as ArchitectureLayerNode["overlayCounts"])
    : undefined;
  const flowSteps = isRecord(raw.flowSteps)
    ? Object.fromEntries(
        Object.entries(raw.flowSteps).flatMap(([id, steps]) => {
          const at = Array.isArray(steps)
            ? steps.filter((n): n is number => typeof n === "number" && Number.isFinite(n))
            : [];
          return at.length > 0 ? [[id, at] as const] : [];
        })
      )
    : undefined;
  const enteredFrom = Array.isArray(raw.enteredFrom)
    ? raw.enteredFrom.flatMap((e) => {
        if (!isRecord(e)) return [];
        const fromLayerId = asString(e.fromLayerId, "");
        return fromLayerId ? [{ fromLayerId, weight: asNumber(e.weight, 1) }] : [];
      })
    : undefined;
  return {
    id,
    name: asString(raw.name, id),
    purpose: asString(raw.purpose, ""),
    depth: layerDepth,
    parentId: raw.parentId ? asString(raw.parentId) : parentId,
    children,
    childCount: Math.max(children.length, asNumber(raw.childCount, children.length)),
    modules: asStringArray(raw.modules),
    moduleCount: asNumber(raw.moduleCount, 0),
    flows: asStringArray(raw.flows),
    ...(flowSteps ? { flowSteps } : {}),
    ...(enteredFrom ? { enteredFrom } : {}),
    ...(typeof raw.zoneId === "string" && raw.zoneId ? { zoneId: raw.zoneId } : {}),
    calls,
    overlayCounts
  };
}

/** The system picture as the server sent it, keeping only well-formed parts. */
export function normalizeSystemPicture(raw: unknown): SystemPicture | undefined {
  if (!isRecord(raw)) return undefined;
  const kinds = new Set(["actor", "store", "external"]);
  const nodes: SystemNode[] = Array.isArray(raw.nodes)
    ? raw.nodes.flatMap((n) => {
        if (!isRecord(n)) return [];
        const id = asString(n.id, "");
        const kind = asString(n.kind, "");
        if (!id || !kinds.has(kind)) return [];
        return [
          {
            id,
            kind: kind as SystemNode["kind"],
            name: asString(n.name, id),
            ...(typeof n.purpose === "string" && n.purpose ? { purpose: n.purpose } : {}),
            ...(typeof n.zoneId === "string" && n.zoneId ? { zoneId: n.zoneId } : {}),
            ...(Array.isArray(n.modules) ? { modules: asStringArray(n.modules) } : {})
          }
        ];
      })
    : [];
  const zones: SystemZone[] = Array.isArray(raw.zones)
    ? raw.zones.flatMap((z) => {
        if (!isRecord(z)) return [];
        const id = asString(z.id, "");
        return id ? [{ id, name: asString(z.name, id), ...(typeof z.parentId === "string" && z.parentId ? { parentId: z.parentId } : {}) }] : [];
      })
    : [];
  const evidence = new Set(["runtime", "host", "entry", "client"]);
  const links: SystemLink[] = Array.isArray(raw.links)
    ? raw.links.flatMap((l) => {
        if (!isRecord(l)) return [];
        const from = asString(l.from, "");
        const to = asString(l.to, "");
        if (!from || !to) return [];
        const ev = asString(l.evidence, "");
        // An arrow is drawn only with what in the code backs it.
        if (!evidence.has(ev)) return [];
        return [
          {
            id: asString(l.id, `${from}->${to}`),
            from,
            to,
            label: asString(l.label, ""),
            ...(l.async === true ? { async: true } : {}),
            evidence: ev as SystemLink["evidence"]
          }
        ];
      })
    : [];
  const flow = isRecord(raw.centralFlow) && Array.isArray(raw.centralFlow.steps) ? raw.centralFlow : null;
  const centralFlow = flow
    ? {
        title: asString(flow.title, ""),
        steps: (flow.steps as unknown[]).flatMap((s) =>
          isRecord(s) && typeof s.from === "string" && typeof s.to === "string"
            ? [{ from: s.from, to: s.to, label: asString(s.label, ""), modules: asStringArray(s.modules) }]
            : []
        )
      }
    : undefined;
  return {
    source: asString(raw.source) === "ai" ? "ai" : "deterministic",
    nodes,
    zones,
    links,
    ...(centralFlow && centralFlow.steps.length > 0 ? { centralFlow } : {}),
    ...(Array.isArray(raw.docNotes) ? { docNotes: asStringArray(raw.docNotes) } : {}),
    ...(Array.isArray(raw.docs) ? { docs: asStringArray(raw.docs) } : {})
  };
}

export function normalizeArchitecture(raw: unknown): ArchitectureModel | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.layers)) return undefined;
  const layers = raw.layers
    .map((l) => normalizeArchitectureLayer(l, 0))
    .filter((l): l is ArchitectureLayerNode => l !== null);
  if (layers.length === 0) return undefined;
  const system = normalizeSystemPicture(raw.system);
  return {
    source: asString(raw.source) === "ai" ? "ai" : "deterministic",
    signature: asString(raw.signature, ""),
    layers,
    ...(system ? { system } : {}),
    refinement: normalizeRefinement(raw.refinement)
  };
}

function normalizeRefinement(raw: unknown): ArchitectureRefinement | undefined {
  if (!isRecord(raw)) return undefined;
  const state = asString(raw.state);
  if (state !== "reading" && state !== "unavailable" && state !== "failed") return undefined;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  return {
    state,
    startedAt: num(raw.startedAt),
    estimateMs: num(raw.estimateMs),
    moduleCount: num(raw.moduleCount),
    updating: raw.updating === true ? true : undefined,
    drawingPicture: raw.drawingPicture === true ? true : undefined,
    attempt: num(raw.attempt),
    maxAttempts: num(raw.maxAttempts)
  };
}

export function normalizeSnapshot(payload: unknown): MoleCodeSnapshot {
  const unwrapped =
    isRecord(payload) && isRecord(payload.snapshot)
      ? payload.snapshot
      : isRecord(payload) && isRecord(payload.data)
        ? payload.data
        : payload;

  const root = isRecord(unwrapped) ? unwrapped : {};
  const targetObj = isRecord(root.target) ? root.target : {};
  const forgeObj = isRecord(targetObj.forge) ? targetObj.forge : {};
  const capsObj = isRecord(root.capabilities) ? root.capabilities : {};
  const agentsObj = isRecord(capsObj.agents) ? capsObj.agents : {};
  const forgesObj = isRecord(capsObj.forges) ? capsObj.forges : {};
  const mainFlowObj = isRecord(root.mainFlow) ? root.mainFlow : {};
  const statsObj = isRecord(root.stats) ? root.stats : {};

  const nodes = Array.isArray(root.nodes)
    ? root.nodes.map(normalizeNode)
    : [];
  const edges = Array.isArray(root.edges)
    ? root.edges
        .map(normalizeEdge)
        .filter((e) => Boolean(e.source) && Boolean(e.target))
    : [];
  const stages = Array.isArray(mainFlowObj.stages)
    ? mainFlowObj.stages.map(normalizeStage)
    : [];
  const mainFlowEdges = Array.isArray(mainFlowObj.edges)
    ? mainFlowObj.edges
        .map(normalizeMainFlowEdge)
        .filter((e) => Boolean(e.sourceStageId) && Boolean(e.targetStageId))
    : [];
  const improvements = Array.isArray(root.improvements)
    ? root.improvements.map(normalizeImprovement)
    : [];
  const normalizedScenarios = Array.isArray(root.scenarios)
    ? root.scenarios.map(normalizeScenario)
    : [];
  const narrativeText = asString(
    mainFlowObj.narrative,
    `End-to-end architecture flow across ${stages.length || nodes.length} system components.`
  );
  const scenarios =
    normalizedScenarios.length > 0
      ? normalizedScenarios
      : synthesizeFallbackScenarios({
          stages,
          nodes,
          edges,
          improvements,
          narrative: narrativeText
        });
  const pinnedChanges: PinnedChangeItem[] = Array.isArray(root.pinnedChanges)
    ? root.pinnedChanges.map((p, idx) => {
        const item = isRecord(p) ? p : {};
        return {
          id: asString(item.id, `pin-${idx}`),
          targetType: (asString(
            item.targetType,
            "node"
          ) as PinnedChangeItem["targetType"]),
          targetId: asString(item.targetId, ""),
          targetLabel: asString(item.targetLabel, "Target"),
          filePath: item.filePath ? asString(item.filePath) : undefined,
          line: typeof item.line === "number" ? item.line : undefined,
          instruction: asString(item.instruction, ""),
          createdAt: asString(item.createdAt, new Date().toISOString())
        };
      })
    : [];

  const repoName = asString(
    targetObj.repoName,
    asString(forgeObj.repoName, "Repository")
  );
  const prMeta = isRecord(targetObj.prMetadata)
    ? {
        number: asNumber(targetObj.prMetadata.number, 0),
        title: asString(targetObj.prMetadata.title, ""),
        author: asString(targetObj.prMetadata.author, ""),
        state: asString(targetObj.prMetadata.state, "OPEN"),
        headRefName: asString(targetObj.prMetadata.headRefName, ""),
        baseRefName: asString(targetObj.prMetadata.baseRefName, ""),
        url: asString(targetObj.prMetadata.url, ""),
        additions:
          typeof targetObj.prMetadata.additions === "number"
            ? targetObj.prMetadata.additions
            : undefined,
        deletions:
          typeof targetObj.prMetadata.deletions === "number"
            ? targetObj.prMetadata.deletions
            : undefined,
        body: targetObj.prMetadata.body
          ? asString(targetObj.prMetadata.body)
          : undefined
      }
    : undefined;

  return {
    generatedAt: asString(root.generatedAt, new Date().toISOString()),
    target: {
      rawInput: asString(targetObj.rawInput, ""),
      kind: (asString(targetObj.kind, "working") as MoleCodeSnapshot["target"]["kind"]),
      repoPath: asString(targetObj.repoPath, "."),
      repoName,
      forge: {
        provider: (asString(
          forgeObj.provider,
          "github"
        ) as MoleCodeSnapshot["target"]["forge"]["provider"]),
        host: asString(forgeObj.host, "github.com"),
        fullName: asString(forgeObj.fullName, repoName),
        repoName: asString(forgeObj.repoName, repoName),
        ownerOrOrg: asString(forgeObj.ownerOrOrg, ""),
        project: forgeObj.project ? asString(forgeObj.project) : undefined,
        collection: forgeObj.collection ? asString(forgeObj.collection) : undefined,
        orgUrl: forgeObj.orgUrl ? asString(forgeObj.orgUrl) : undefined,
        webUrl: asString(forgeObj.webUrl, ""),
        cloneUrl: asString(forgeObj.cloneUrl, "")
      },
      repoFullName: targetObj.repoFullName
        ? asString(targetObj.repoFullName)
        : undefined,
      githubHost: asString(targetObj.githubHost, "github.com"),
      defaultBranch: asString(targetObj.defaultBranch, "main"),
      currentBranch: asString(targetObj.currentBranch, "main"),
      baseRef: targetObj.baseRef ? asString(targetObj.baseRef) : undefined,
      headRef: asString(targetObj.headRef, "HEAD"),
      displayLabel: asString(targetObj.displayLabel, repoName),
      branchName: targetObj.branchName ? asString(targetObj.branchName) : undefined,
      prMetadata: prMeta,
      availableBranches: Array.isArray(targetObj.availableBranches)
        ? targetObj.availableBranches.map((b) => {
            const br = isRecord(b) ? b : {};
            return {
              name: asString(br.name, "main"),
              isRemote: asBoolean(br.isRemote, false),
              isCurrent: asBoolean(br.isCurrent, false),
              isDefault: asBoolean(br.isDefault, false)
            };
          })
        : [],
      openPullRequests: Array.isArray(targetObj.openPullRequests)
        ? targetObj.openPullRequests.map((pr) => {
            const p = isRecord(pr) ? pr : {};
            return {
              number: asNumber(p.number, 0),
              title: asString(p.title, ""),
              author: asString(p.author, ""),
              state: asString(p.state, "OPEN"),
              headRefName: asString(p.headRefName, ""),
              baseRefName: asString(p.baseRefName, ""),
              url: asString(p.url, ""),
              additions:
                typeof p.additions === "number" ? p.additions : undefined,
              deletions:
                typeof p.deletions === "number" ? p.deletions : undefined
            };
          })
        : [],
      isGitRepository: asBoolean(targetObj.isGitRepository, true)
    },
    capabilities: {
      platform: asString(capsObj.platform, "unknown"),
      gitAvailable: asBoolean(capsObj.gitAvailable, true),
      agents: {
        copilotCli: asBoolean(agentsObj.copilotCli, false),
        claudeCli: asBoolean(agentsObj.claudeCli, false),
        codexCli: asBoolean(agentsObj.codexCli, false),
        geminiCli: asBoolean(agentsObj.geminiCli, false),
        cursorAgent: asBoolean(agentsObj.cursorAgent, false),
        aider: asBoolean(agentsObj.aider, false),
        openAiKey: asBoolean(agentsObj.openAiKey, false),
        anthropicKey: asBoolean(agentsObj.anthropicKey, false),
        githubModelsToken: asBoolean(agentsObj.githubModelsToken, false),
        mcpHostReady: asBoolean(agentsObj.mcpHostReady, true),
        preferredProvider: asString(
          agentsObj.preferredProvider,
          "deterministic-structural"
        ),
        geminiKey: asBoolean(agentsObj.geminiKey, false),
        ollamaAvailable: asBoolean(agentsObj.ollamaAvailable, false),
        copilotExtensionInstalled: asBoolean(
          agentsObj.copilotExtensionInstalled,
          false
        ),
        claudeMcpInstalled: asBoolean(agentsObj.claudeMcpInstalled, false)
      },
      forges: {
        githubAuth: asString(forgesObj.githubAuth, "unauthenticated"),
        azdoAuth: asString(forgesObj.azdoAuth, "unauthenticated"),
        azdoMcpAvailable: asBoolean(forgesObj.azdoMcpAvailable, false)
      }
    },
    stats: {
      totalFiles: asNumber(statsObj.totalFiles, nodes.length),
      totalNodes: asNumber(statsObj.totalNodes, nodes.length),
      totalEdges: asNumber(statsObj.totalEdges, edges.length),
      addedNodes: asNumber(
        statsObj.addedNodes,
        nodes.filter((n) => n.diffStatus === "added").length
      ),
      modifiedNodes: asNumber(
        statsObj.modifiedNodes,
        nodes.filter((n) => n.diffStatus === "modified").length
      ),
      removedNodes: asNumber(
        statsObj.removedNodes,
        nodes.filter((n) => n.diffStatus === "removed").length
      ),
      blastRadiusNodes: asNumber(
        statsObj.blastRadiusNodes,
        nodes.filter((n) => n.inBlastRadius).length
      ),
      improvementsCount: asNumber(
        statsObj.improvementsCount,
        improvements.length
      )
    },
    mainFlow: {
      narrative: asString(
        mainFlowObj.narrative,
        `End-to-end architecture flow across ${stages.length || nodes.length} system components.`
      ),
      source:
        asString(mainFlowObj.source) === "ai_enriched"
          ? "ai_enriched"
          : "deterministic",
      stages,
      edges: mainFlowEdges,
      subFlows: Array.isArray(mainFlowObj.subFlows)
        ? mainFlowObj.subFlows.map(normalizeSubFlow)
        : [],
      subFlowEdges: Array.isArray(mainFlowObj.subFlowEdges)
        ? mainFlowObj.subFlowEdges
            .map(normalizeSubFlowEdge)
            .filter((e) => Boolean(e.sourceSubFlowId) && Boolean(e.targetSubFlowId))
        : []
    },
    nodes,
    edges,
    scenarios,
    architecture: normalizeArchitecture(root.architecture),
    subsystems: Array.isArray(root.subsystems)
      ? (root.subsystems as MoleCodeSnapshot["subsystems"])
      : undefined,
    concepts: Array.isArray(root.concepts)
      ? (root.concepts as MoleCodeSnapshot["concepts"])
      : undefined,
    flowCoverage: isRecord(root.flowCoverage)
      ? {
          totalNonTrivialModules: asNumber(
            root.flowCoverage.totalNonTrivialModules,
            0
          ),
          coveredModuleIds: asStringArray(root.flowCoverage.coveredModuleIds),
          coveredCount: asNumber(root.flowCoverage.coveredCount, 0),
          unreachedModules: Array.isArray(root.flowCoverage.unreachedModules)
            ? root.flowCoverage.unreachedModules.map((u) => {
                const item = isRecord(u) ? u : {};
                return {
                  nodeId: asString(item.nodeId, ""),
                  name: asString(item.name, ""),
                  displayName: asString(
                    item.displayName,
                    asString(item.name, "Module")
                  ),
                  filePath: asString(item.filePath, ""),
                  layer: (asString(
                    item.layer,
                    "shared"
                  ) as MoleCodeSnapshot["nodes"][number]["layer"]),
                  kind: (asString(
                    item.kind,
                    "module"
                  ) as MoleCodeSnapshot["nodes"][number]["kind"]),
                  diffStatus: normalizeDiffStatus(item.diffStatus),
                  reason: (asString(
                    item.reason,
                    "isolated_module"
                  ) as NonNullable<
                    MoleCodeSnapshot["flowCoverage"]
                  >["unreachedModules"][number]["reason"]),
                  evidence: item.evidence ? asString(item.evidence) : undefined
                };
              })
            : [],
          detectedEntrypointCount: asNumber(
            root.flowCoverage.detectedEntrypointCount,
            scenarios.length
          ),
          synthesizedFlowCount: asNumber(
            root.flowCoverage.synthesizedFlowCount,
            scenarios.length
          )
        }
      : undefined,
    layers: Array.isArray(root.layers)
      ? (root.layers as MoleCodeSnapshot["layers"])
      : undefined,
    improvements,
    pinnedChanges,
    designDraft: isRecord(root.designDraft) ? (root.designDraft as unknown as DesignDraft) : undefined,
    activeAgentRun: normalizeAgentRun(root.activeAgentRun)
  };
}

const INTEGRATION_TOOL_IDS = new Set<IntegrationToolId>([
  "copilot",
  "claude-code",
  "codex",
  "cursor",
  "windsurf",
  "vscode",
  "gemini",
  "claude-desktop"
]);

function normalizeIntegrationTools(raw: unknown): IntegrationToolStatus[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((item): IntegrationToolStatus[] => {
    const obj = isRecord(item) ? item : {};
    const id = asString(obj.id, "") as IntegrationToolId;
    if (!INTEGRATION_TOOL_IDS.has(id)) {
      return [];
    }
    return [
      {
        id,
        name: asString(obj.name, id),
        kind: obj.kind === "extension" ? "extension" : "mcp",
        detected: asBoolean(obj.detected, false),
        installed: asBoolean(obj.installed, false),
        configPath: asString(obj.configPath, "")
      }
    ];
  });
}

export function normalizeSettings(
  payload: unknown,
  snapshot?: MoleCodeSnapshot | null
): MoleCodeSettings {
  const unwrapped =
    isRecord(payload) && isRecord(payload.settings)
      ? payload.settings
      : payload;
  const root = isRecord(unwrapped) ? unwrapped : {};
  const ai = isRecord(root.ai) ? root.ai : root;
  const forges = isRecord(root.forges) ? root.forges : root;
  const integrations = isRecord(root.integrations) ? root.integrations : root;
  const preferences = isRecord(root.preferences) ? root.preferences : root;
  const status = isRecord(root.status) ? root.status : {};

  const caps = snapshot?.capabilities;
  return {
    ai: {
      understandingProvider: (asString(
        ai.understandingProvider ?? ai.questionProvider,
        DEFAULT_SETTINGS.ai.understandingProvider
      ) as MoleCodeSettings["ai"]["understandingProvider"]),
      agentProvider: (asString(
        ai.agentProvider ?? ai.changeProvider,
        DEFAULT_SETTINGS.ai.agentProvider
      ) as MoleCodeSettings["ai"]["agentProvider"]),
      openAiApiKey: asString(ai.openAiApiKey, ""),
      openAiBaseUrl: asString(
        ai.openAiBaseUrl,
        DEFAULT_SETTINGS.ai.openAiBaseUrl
      ),
      openAiModel: asString(ai.openAiModel, DEFAULT_SETTINGS.ai.openAiModel),
      ollamaBaseUrl: asString(
        ai.ollamaBaseUrl,
        DEFAULT_SETTINGS.ai.ollamaBaseUrl
      ),
      ollamaModel: asString(ai.ollamaModel, DEFAULT_SETTINGS.ai.ollamaModel),
      anthropicApiKey: asString(ai.anthropicApiKey, ""),
      anthropicModel: asString(
        ai.anthropicModel,
        DEFAULT_SETTINGS.ai.anthropicModel
      ),
      geminiApiKey: asString(ai.geminiApiKey, ""),
      geminiModel: asString(ai.geminiModel, DEFAULT_SETTINGS.ai.geminiModel),
      customCliTemplate: asString(
        ai.customCliTemplate ?? ai.customAgentCommand,
        DEFAULT_SETTINGS.ai.customCliTemplate
      )
    },
    forges: {
      githubToken: asString(forges.githubToken, ""),
      githubHost: asString(
        forges.githubHost,
        snapshot?.target.githubHost || DEFAULT_SETTINGS.forges.githubHost
      ),
      azdoPat: asString(forges.azdoPat ?? forges.azdoToken, ""),
      azdoOrgUrl: asString(
        forges.azdoOrgUrl,
        snapshot?.target.forge.orgUrl || DEFAULT_SETTINGS.forges.azdoOrgUrl
      ),
      createPrAsDraft: asBoolean(forges.createPrAsDraft, false),
      branchPrefix: asString(
        forges.branchPrefix,
        DEFAULT_SETTINGS.forges.branchPrefix
      ),
      enableAzdoMcp: asBoolean(
        forges.enableAzdoMcp,
        caps?.forges.azdoMcpAvailable ?? true
      )
    },
    integrations: {
      copilotExtensionInstalled: asBoolean(
        integrations.copilotExtensionInstalled,
        caps?.agents.copilotExtensionInstalled ?? Boolean(caps?.agents.copilotCli)
      ),
      claudeMcpInstalled: asBoolean(
        integrations.claudeMcpInstalled,
        caps?.agents.claudeMcpInstalled ?? Boolean(caps?.agents.claudeCli)
      ),
      mcpConfigSnippet: asString(
        integrations.mcpConfigSnippet,
        DEFAULT_MCP_SNIPPET
      ),
      tools: normalizeIntegrationTools(integrations.tools)
    },
    preferences: {
      language: isLanguagePreference(preferences.language)
        ? preferences.language
        : DEFAULT_SETTINGS.preferences.language,
      systemLanguage: isLanguageCode(preferences.systemLanguage)
        ? preferences.systemLanguage
        : undefined,
      theme: (asString(
        preferences.theme,
        DEFAULT_SETTINGS.preferences.theme
      ) as MoleCodeSettings["preferences"]["theme"]),
      autoRefreshWatcher: asBoolean(preferences.autoRefreshWatcher, true)
    },
    status: {
      checkedAt: asString(status.checkedAt, new Date().toISOString()),
      aiConnected: asBoolean(
        status.aiConnected,
        Boolean(
          caps?.agents.copilotCli ||
          caps?.agents.claudeCli ||
          caps?.agents.openAiKey ||
          caps?.agents.anthropicKey
        )
      ),
      aiStatusText: asString(
        status.aiStatusText,
        caps?.agents.preferredProvider || "auto"
      ),
      githubAuthSource: asString(
        status.githubAuthSource,
        caps?.forges.githubAuth || "unauthenticated"
      ),
      azdoAuthSource: asString(
        status.azdoAuthSource,
        caps?.forges.azdoAuth || "unauthenticated"
      )
    }
  };
}

export function isDemoModeRequested(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get("demo") === "1" || params.get("mock") === "1";
}

/** A failed request; `code` says why when the server knows (for a target: see `targetErrorMessage`). */
export type ApiError = Error & { status?: number; code?: string; path?: string };

/** Why a target could not be opened, in the user's language; the server's text otherwise. */
export function targetErrorMessage(err: unknown): string {
  const apiErr = err as ApiError;
  // A path reads left to right inside a right-to-left sentence too.
  const at = { path: `\u2068${apiErr?.path ?? ""}\u2069` };
  switch (apiErr?.code) {
    case "path_not_found":
      return translate("targets.errors.pathNotFound", at);
    case "not_a_directory":
      return translate("targets.errors.notADirectory", at);
    case "not_git_repository":
      return translate("targets.errors.notGitRepository", at);
    case "not_readable":
      return translate("targets.errors.notReadable", at);
    case "empty_target":
      return translate("targets.errors.emptyTarget", at);
    default:
      return err instanceof Error && err.message
        ? err.message
        : translate("app.errors.switchTarget");
  }
}

async function requestJson<T>(
  url: string,
  init?: RequestInit
): Promise<{ status: number; data: T; headers: Headers }> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });
  const text = await response.text();
  let parsed: unknown = {};
  if (text.trim().length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }
  if (!response.ok) {
    const errMsg =
      (isRecord(parsed) &&
        (asString(parsed.error) || asString(parsed.message))) ||
      translate("api.errors.requestFailed", { status: String(response.status) });
    const error = new Error(errMsg) as ApiError;
    error.status = response.status;
    if (isRecord(parsed)) {
      if (typeof parsed.code === "string") error.code = parsed.code;
      if (typeof parsed.path === "string") error.path = parsed.path;
    }
    throw error;
  }
  return { status: response.status, data: parsed as T, headers: response.headers };
}

const flowDetailCache = new Map<
  string,
  { flow: FlowScenario; nodes: ArchNode[]; layers: MapLayer[] }
>();
const inFlightFlowDetail = new Map<
  string,
  Promise<{ flow: FlowScenario; nodes: ArchNode[]; layers: MapLayer[] } | null>
>();

/**
 * Which map the detail caches belong to (its target) and the snapshot on screen. Details are
 * fetched by ids that another repository can share: each request names the snapshot it is for, the
 * server refuses it (409) when it now holds another target, and an answer that lands after the
 * target changed here is dropped, never cached or shown on the new map.
 */
let detailScope = "";
let shownSnapshotId = "";
/** The reading of the code the map on screen comes from; details from another are never shown. */
let shownAnalysis = "";
const ANALYSIS_ID_HEADER = "X-MoleCode-Analysis";

/** The id and analysis the server gave a snapshot (from its answer). */
const snapshotIdentity = new WeakMap<object, { id: string; analysis: string }>();

/** The reading of the code a snapshot came from, as the server named it. */
export function snapshotAnalysisOf(snapshot: unknown): string {
  return snapshot && typeof snapshot === "object" ? snapshotIdentity.get(snapshot)?.analysis ?? "" : "";
}

export function snapshotIdOf(snapshot: unknown): string {
  return snapshot && typeof snapshot === "object" ? snapshotIdentity.get(snapshot)?.id ?? "" : "";
}

function withSnapshotId(snapshot: MoleCodeSnapshot, id: string, headers?: Headers): MoleCodeSnapshot {
  if (id) snapshotIdentity.set(snapshot, { id, analysis: headers?.get(ANALYSIS_ID_HEADER) ?? "" });
  return snapshot;
}

/** A copy of a snapshot (code merged in, a hydrated flow) is still that snapshot. */
export function keepSnapshotIdentity<T extends object>(from: object, copy: T): T {
  const identity = snapshotIdentity.get(from);
  if (identity && copy !== from) snapshotIdentity.set(copy, identity);
  return copy;
}

/**
 * Call with the snapshot put on screen. Another analysis (a switch, a refresh, another target) or
 * another layer tree (the AI's tree landing in place of the rough one, a fall back to it, another
 * language) empties every detail cache: layer details name the layers of the tree they came from.
 * The AI re-publishing explanations on the same analysis and tree keeps them.
 */
export function setDetailScope(scope: string, snapshot: MoleCodeSnapshot): void {
  const identity = snapshotIdentity.get(snapshot);
  shownSnapshotId = identity?.id || shownSnapshotId;
  shownAnalysis = identity?.analysis ?? "";
  const nextScope = `${scope}#${shownAnalysis}#${architectureTreeKey(snapshot.architecture)}`;
  if (nextScope === detailScope) return;
  detailScope = nextScope;
  clearClientFlowDetailCache();
  clearClientLayerDetailCache();
}

/** Which layer tree a map shows: who drew it, for which files, and its top-level names (their language). */
export function architectureTreeKey(model: ArchitectureModel | undefined): string {
  if (!model) return "";
  return `${model.source}:${model.signature}:${model.layers.map((l) => `${l.id}=${l.name}`).join("|")}`;
}

/** A detail answer belongs on the map on screen: same scope, and the same analysis. */
function answersShownMap(scope: string, headers: Headers): boolean {
  const analysis = headers.get(ANALYSIS_ID_HEADER) ?? "";
  return scope === detailScope && (!analysis || !shownAnalysis || analysis === shownAnalysis);
}

/** A detail URL that names the snapshot on screen, so the server can refuse another target's. */
function detailUrl(path: string): string {
  if (!shownSnapshotId) return path;
  return `${path}${path.includes("?") ? "&" : "?"}snapshot=${encodeURIComponent(shownSnapshotId)}`;
}

/** Resolves to null when the target changed while `request` ran. */
function inScope<T>(request: Promise<T | null>): Promise<T | null> {
  const scope = detailScope;
  return request.then((value) => (scope === detailScope ? value : null));
}

export function clearClientFlowDetailCache(): void {
  flowDetailCache.clear();
  inFlightFlowDetail.clear();
  nodeDetailCache.clear();
}

const nodeDetailCache = new Map<string, Promise<ArchNode | null>>();

/**
 * One node with its code, methods, fields and decisions, which the lean snapshot leaves out on
 * large maps; null in demo mode or on failure (a failure is not cached).
 */
export function fetchNodeDetail(nodeId: string): Promise<ArchNode | null> {
  if (!nodeId || isDemoModeRequested()) return Promise.resolve(null);
  const cached = nodeDetailCache.get(nodeId);
  if (cached) return cached;
  const scope = detailScope;
  const req: Promise<ArchNode | null> = requestJson<{ node?: unknown }>(
    detailUrl(`/api/node/${encodeURIComponent(nodeId)}/detail`)
  )
    .then(({ data, headers }) => (answersShownMap(scope, headers) && data?.node ? normalizeNode(data.node, 0) : null))
    .catch(() => {
      if (nodeDetailCache.get(nodeId) === req) nodeDetailCache.delete(nodeId);
      return null;
    });
  nodeDetailCache.set(nodeId, req);
  return inScope(req);
}

export async function fetchFlowDetail(
  flowId: string,
  options: { fresh?: boolean } = {}
): Promise<{
  flow: FlowScenario;
  nodes: ArchNode[];
  layers: MapLayer[];
} | null> {
  if (!flowId || isDemoModeRequested()) {
    return null;
  }
  // `fresh` reads it again (code carried over from an earlier map may be stale).
  const cached = options.fresh ? undefined : flowDetailCache.get(flowId);
  if (cached) {
    return cached;
  }
  const inflight = options.fresh ? undefined : inFlightFlowDetail.get(flowId);
  if (inflight) {
    return inflight;
  }
  const scope = detailScope;
  const req: Promise<{ flow: FlowScenario; nodes: ArchNode[]; layers: MapLayer[] } | null> = requestJson<{
    flow?: unknown;
    nodes?: unknown[];
    layers?: unknown[];
  }>(detailUrl(`/api/flow/${encodeURIComponent(flowId)}/detail`))
    .then(({ data, headers }) => {
      if (!answersShownMap(scope, headers)) return null;
      if (!data?.flow) return null;
      const normalized = {
        flow: normalizeScenario(data.flow, 0),
        nodes: Array.isArray(data.nodes) ? data.nodes.map(normalizeNode) : [],
        layers: Array.isArray(data.layers) ? (data.layers as MapLayer[]) : []
      };
      flowDetailCache.set(flowId, normalized);
      return normalized;
    })
    .catch(() => null)
    .finally(() => {
      // Only its own entry: a request for another target may have taken the place meanwhile.
      if (inFlightFlowDetail.get(flowId) === req) inFlightFlowDetail.delete(flowId);
    });
  inFlightFlowDetail.set(flowId, req);
  return inScope(req);
}

/** The overlays of exactly one (level, scope) from `/api/layers`; null in demo mode or on failure. */
export async function fetchScopedLayers(
  level: 0 | 1 | 2 | 3,
  scopeId: string
): Promise<MapLayer[] | null> {
  if (!scopeId || isDemoModeRequested()) {
    return null;
  }
  const query = `level=${level}&scope=${encodeURIComponent(scopeId)}`;
  const scope = detailScope;
  try {
    const { data, headers } = await requestJson<{ layers?: unknown[] }>(detailUrl(`/api/layers?${query}`));
    if (!answersShownMap(scope, headers)) return null;
    return Array.isArray(data?.layers) ? (data.layers as MapLayer[]) : [];
  } catch {
    return null;
  }
}

const layerDetailCache = new Map<string, ArchitectureLayerDetail>();
const inFlightLayerDetail = new Map<string, Promise<ArchitectureLayerDetail | null>>();

export function clearClientLayerDetailCache(): void {
  layerDetailCache.clear();
  inFlightLayerDetail.clear();
  layerExplanationCache.clear();
}

/** Explanations the AI wrote for the map on screen, by layer and language: re-selecting a layer is instant. */
const layerExplanationCache = new Map<string, LayerExplanationResponse>();

/**
 * What asking for a layer's explanation came to: the server's answer; `stale` when it belongs to
 * another map than the one on screen (refused with 409, or the map changed while it was asked, or
 * the ask was called off), so the card simply asks again for the new map; or `failed`.
 */
export type LayerExplanationFetch =
  | { status: "answer"; response: LayerExplanationResponse }
  | { status: "stale" }
  | { status: "failed" };

/**
 * One layer explained in depth, for the map on screen. Without `wait` it answers at once (`pending`
 * when the AI can write more); with `wait` the AI writes it (`retry` asks again after a failed run)
 * and it returns when it lands. Demo mode never asks.
 */
export async function fetchLayerExplanation(
  layerId: string,
  options: { wait?: boolean; retry?: boolean; signal?: AbortSignal } = {}
): Promise<LayerExplanationFetch> {
  if (!layerId || isDemoModeRequested()) return { status: "failed" };
  const language = getActiveTranslator().language;
  const key = `${layerId}\u0000${language}`;
  const cached = options.retry ? undefined : layerExplanationCache.get(key);
  if (cached) return { status: "answer", response: cached };
  const scope = detailScope;
  const query = `language=${encodeURIComponent(language)}${options.wait ? "&wait=1" : ""}${options.retry ? "&retry=1" : ""}`;
  try {
    const { data, headers } = await requestJson<LayerExplanationResponse>(
      detailUrl(`/api/layer/${encodeURIComponent(layerId)}/explanation?${query}`),
      { signal: options.signal }
    );
    if (!answersShownMap(scope, headers)) return { status: "stale" };
    if (!data?.explanation) return { status: "failed" };
    const response: LayerExplanationResponse = {
      explanation: data.explanation,
      pending: data.pending === true,
      ai: data.ai === true,
      ...(data.phase === "waiting" || data.phase === "writing" ? { phase: data.phase } : {})
    };
    // Only what the AI wrote is kept: a short version may become a full one once an AI is set up.
    if (!response.pending && response.explanation.source === "ai") layerExplanationCache.set(key, response);
    return { status: "answer", response };
  } catch (err) {
    const status = (err as ApiError | undefined)?.status;
    return options.signal?.aborted || status === 409 || scope !== detailScope ? { status: "stale" } : { status: "failed" };
  }
}

/**
 * One architecture layer (or `root`) with its sub-layers and scoped overlays; null in demo mode or
 * on failure. `fresh` skips the cache (the overlays changed but the layers did not).
 */
export async function fetchLayerDetail(
  layerId: string,
  options: { fresh?: boolean } = {}
): Promise<ArchitectureLayerDetail | null> {
  if (!layerId || isDemoModeRequested()) {
    return null;
  }
  const cached = options.fresh ? undefined : layerDetailCache.get(layerId);
  if (cached) return cached;
  if (options.fresh) inFlightLayerDetail.delete(layerId);
  const inflight = inFlightLayerDetail.get(layerId);
  if (inflight) return inflight;
  const scope = detailScope;
  const req: Promise<ArchitectureLayerDetail | null> = requestJson<Record<string, unknown>>(
    detailUrl(`/api/layer/${encodeURIComponent(layerId)}`)
  )
    .then(({ data, headers }) => {
      if (!answersShownMap(scope, headers)) return null;
      const layer = data.layer ? normalizeArchitectureLayer(data.layer) : null;
      const children = Array.isArray(data.children)
        ? data.children
            .map((c) => normalizeArchitectureLayer(c, layer ? layer.depth + 1 : 0, layer?.id))
            .filter((c): c is ArchitectureLayerNode => c !== null)
        : [];
      const detail: ArchitectureLayerDetail = {
        layer: layer ? (({ children: _c, ...rest }) => rest)(layer) : null,
        children,
        calls: layer?.calls ?? [],
        flows: Array.isArray(data.flows)
          ? (data.flows as ArchitectureLayerDetail["flows"])
          : [],
        modules: Array.isArray(data.modules)
          ? (data.modules as ArchitectureLayerDetail["modules"])
          : [],
        overlays: Array.isArray(data.overlays) ? (data.overlays as MapLayer[]) : []
      };
      layerDetailCache.set(layerId, detail);
      return detail;
    })
    .catch(() => null)
    .finally(() => {
      if (inFlightLayerDetail.get(layerId) === req) inFlightLayerDetail.delete(layerId);
    });
  inFlightLayerDetail.set(layerId, req);
  return inScope(req);
}

export async function fetchSnapshot(options?: {
  lod?: 0 | "full";
}): Promise<{
  snapshot: MoleCodeSnapshot;
  isDemo: boolean;
}> {
  if (isDemoModeRequested()) {
    return { snapshot: createDemoSnapshot(), isDemo: true };
  }
  try {
    const query = options?.lod === 0 ? "?lod=0" : "";
    // The first load goes on screen right after it resolves, before any live one is fetched.
    const endOwnLoad = beginOwnSnapshotLoad();
    try {
      const { data, headers } = await requestJson<unknown>(`/api/snapshot${query}`);
      const id = headers.get(SNAPSHOT_ID_HEADER) ?? "";
      acceptSnapshotId(id);
      return { snapshot: withSnapshotId(normalizeSnapshot(data), id, headers), isDemo: false };
    } finally {
      window.setTimeout(endOwnLoad, 0);
    }
  } catch (err) {
    if (isDemoModeRequested()) {
      return { snapshot: createDemoSnapshot(), isDemo: true };
    }
    throw err;
  }
}

/**
 * One transfer per snapshot. Live events only announce a snapshot by id; a map fetches it when the
 * id is not the one it shows. While this browser's own switch runs, announcements wait: the switch
 * answers with its snapshot, and only a different (newer) one is fetched afterwards.
 */
const SNAPSHOT_ID_HEADER = "X-MoleCode-Snapshot-Id";
const snapshotGate = {
  /** Snapshots this browser is fetching itself (the first load, a switch): they win. */
  ownLoadsInFlight: 0,
  /** Id of the newest snapshot on screen, or on its way there. */
  lastId: "",
  /** Newest id announced while an own load ran. */
  pendingId: null as string | null,
  fetching: false,
  refetch: false,
  retryTimer: 0,
  deliver: null as ((snapshot: MoleCodeSnapshot) => void) | null
};

const RETRY_SNAPSHOT_MS = 2000;

/**
 * Whether snapshot id `a` is newer than `b`. Ids are `<server start>.<sequence>`: within one server
 * the sequence orders them; an id from another server (it restarted) always counts as newer.
 */
export function isNewerSnapshotId(a: string, b: string): boolean {
  if (!a) return false;
  if (!b) return true;
  const [bootA, seqA] = a.split(".");
  const [bootB, seqB] = b.split(".");
  if (bootA !== bootB) return true;
  return Number.parseInt(seqA ?? "", 36) > Number.parseInt(seqB ?? "", 36);
}

/** Takes `id` as the newest snapshot on screen; false when a newer one is already there. */
function acceptSnapshotId(id: string): boolean {
  if (id && !isNewerSnapshotId(id, snapshotGate.lastId)) return false;
  snapshotGate.lastId = id;
  return true;
}

function announceSnapshot(id: string): void {
  if (id && !isNewerSnapshotId(id, snapshotGate.lastId)) return;
  if (snapshotGate.ownLoadsInFlight > 0) {
    if (!snapshotGate.pendingId || isNewerSnapshotId(id, snapshotGate.pendingId)) {
      snapshotGate.pendingId = id;
    }
    return;
  }
  void pullAnnouncedSnapshot();
}

/**
 * Fetches the announced snapshot. Announcements during the fetch end in one more fetch, a failed
 * fetch is tried again, and an answer older than what is on screen (or than an own load that
 * started meanwhile) is dropped.
 */
async function pullAnnouncedSnapshot(): Promise<void> {
  if (snapshotGate.fetching) {
    snapshotGate.refetch = true;
    return;
  }
  window.clearTimeout(snapshotGate.retryTimer);
  snapshotGate.fetching = true;
  try {
    do {
      snapshotGate.refetch = false;
      const { data, headers } = await requestJson<unknown>("/api/snapshot?lod=0");
      const id = headers.get(SNAPSHOT_ID_HEADER) ?? "";
      if (snapshotGate.ownLoadsInFlight > 0) {
        // An own load started meanwhile; its answer decides what is on screen first.
        announceSnapshot(id);
        break;
      }
      // With nobody to show it to, it is not taken as seen: the next subscriber fetches it.
      if (!snapshotGate.deliver) break;
      if (!acceptSnapshotId(id)) continue;
      snapshotGate.deliver(withSnapshotId(normalizeSnapshot(data), id, headers));
    } while (snapshotGate.refetch);
  } catch {
    // After unsubscribing nobody waits for it: no retry.
    if (!snapshotGate.deliver) return;
    snapshotGate.retryTimer = window.setTimeout(
      () => void pullAnnouncedSnapshot(),
      RETRY_SNAPSHOT_MS
    );
  } finally {
    snapshotGate.fetching = false;
  }
}

/**
 * Holds live snapshots back while this browser loads one itself (call the returned end once its
 * snapshot is on screen); a newer one announced meanwhile is fetched after that.
 */
export function beginOwnSnapshotLoad(): () => void {
  snapshotGate.ownLoadsInFlight++;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    snapshotGate.ownLoadsInFlight--;
    if (snapshotGate.ownLoadsInFlight > 0) return;
    const pending = snapshotGate.pendingId;
    snapshotGate.pendingId = null;
    if (pending !== null && (!pending || isNewerSnapshotId(pending, snapshotGate.lastId))) {
      void pullAnnouncedSnapshot();
    }
  };
}

/**
 * Switches the server to another target. Call between `beginOwnSnapshotLoad()` and its end, so a
 * live snapshot cannot overtake the answer on screen.
 */
export async function switchTarget(
  payload: TargetSwitchPayload,
  requestId?: string
): Promise<MoleCodeSnapshot> {
  if (isDemoModeRequested()) {
    const demo = createDemoSnapshot();
    const label =
      payload.input ||
      (payload.base && payload.branch
        ? `${payload.base}...${payload.branch}`
        : payload.branch || demo.target.displayLabel);
    demo.target.displayLabel = label;
    demo.target.rawInput = payload.input ?? label;
    if (payload.kind) {
      demo.target.kind = payload.kind;
    }
    return demo;
  }
  const { data, headers } = await requestJson<unknown>("/api/target", {
    method: "POST",
    body: JSON.stringify({ ...payload, requestId })
  });
  const id = headers.get(SNAPSHOT_ID_HEADER) ?? "";
  acceptSnapshotId(id);
  return withSnapshotId(normalizeSnapshot(data), id, headers);
}

const TARGET_LOAD_PHASES = new Set(["resolving", "reading", "comparing", "analysing", "finished"]);

function normalizeTargetProgress(raw: Record<string, unknown>): TargetLoadProgress | null {
  const phase = asString(raw.phase);
  if (!TARGET_LOAD_PHASES.has(phase) || typeof raw.startedAt !== "number") return null;
  const count = (v: unknown): number | undefined =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
  return {
    startedAt: raw.startedAt,
    requestId: asString(raw.requestId) || undefined,
    snapshotId: asString(raw.snapshotId) || undefined,
    phase: phase as TargetLoadProgress["phase"],
    input: asString(raw.input),
    repoName: asString(raw.repoName) || undefined,
    done: count(raw.done),
    total: count(raw.total)
  };
}

function normalizeRecentTarget(value: unknown): RecentTarget | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  const repoPath = asString(value.repoPath);
  const input = asString(value.input);
  if (!id || !repoPath || !input) return null;
  return {
    id,
    kind: asString(value.kind, "working") as RecentTarget["kind"],
    label: asString(value.label, repoPath),
    repoPath,
    repoName: asString(value.repoName, repoPath),
    input,
    branch: value.branch ? asString(value.branch) : undefined,
    base: value.base ? asString(value.base) : undefined,
    pr: typeof value.pr === "number" ? value.pr : undefined,
    isGitRepository: asBoolean(value.isGitRepository, true),
    openedAt: asString(value.openedAt)
  };
}

/** True when the server runs an older build than this page (updated files, old process). */
export async function fetchServerIsStale(): Promise<boolean> {
  if (isDemoModeRequested()) return false;
  const { data } = await requestJson<unknown>("/api/health");
  const serverBuildId = isRecord(data) && typeof data.buildId === "string" ? data.buildId : undefined;
  return isStaleServer(BUILD_ID, serverBuildId);
}

/** Repositories, folders, branches and pull requests opened lately, newest first. */
export async function fetchRecentTargets(): Promise<RecentTarget[]> {
  if (isDemoModeRequested()) return [];
  const { data } = await requestJson<unknown>("/api/targets/recent");
  const list = isRecord(data) && Array.isArray(data.recentTargets) ? data.recentTargets : [];
  return list.map(normalizeRecentTarget).filter((r): r is RecentTarget => r !== null);
}

/** What to send to reopen a recent target, read in its own repository. */
export function recentTargetPayload(target: RecentTarget): TargetSwitchPayload {
  return {
    kind: target.kind,
    input: target.input,
    branch: target.branch,
    base: target.base,
    pr: target.pr,
    repoPath: target.repoPath
  };
}

/** The sub-folders of a folder (the home folder when none is given), git repositories marked. */
export async function listDirectory(dirPath?: string): Promise<DirectoryListing> {
  const query = dirPath ? `?path=${encodeURIComponent(dirPath)}` : "";
  const { data } = await requestJson<unknown>(`/api/fs/list${query}`);
  const root = isRecord(data) ? data : {};
  return {
    path: asString(root.path),
    parent: root.parent ? asString(root.parent) : undefined,
    isGitRepository: asBoolean(root.isGitRepository, false),
    entries: Array.isArray(root.entries)
      ? root.entries.filter(isRecord).map((e) => ({
          name: asString(e.name),
          path: asString(e.path),
          isGitRepository: asBoolean(e.isGitRepository, false)
        }))
      : [],
    home: asString(root.home),
    roots: asStringArray(root.roots)
  };
}

/**
 * Reads the code again. The answer is not taken as seen yet: call `takeSnapshot` when it goes on
 * screen (a switch running meanwhile may decide otherwise, and then the next announcement of the
 * same snapshot must still be fetched).
 */
export async function refreshSnapshot(): Promise<MoleCodeSnapshot | null> {
  if (isDemoModeRequested()) {
    return createDemoSnapshot();
  }
  const { data, headers } = await requestJson<unknown>("/api/refresh", {
    method: "POST",
    body: JSON.stringify({})
  });
  return withSnapshotId(normalizeSnapshot(data), headers.get(SNAPSHOT_ID_HEADER) ?? "", headers);
}

/** Takes a snapshot as the one on screen; false when a newer one already is (drop it). */
export function takeSnapshot(snapshot: MoleCodeSnapshot): boolean {
  return acceptSnapshotId(snapshotIdOf(snapshot));
}

/** Asks the server to read the architecture with AI again; the result arrives as a snapshot. */
export async function retryArchitectureRead(): Promise<void> {
  await requestJson<unknown>("/api/architecture/retry", { method: "POST", body: JSON.stringify({}) });
}

/** An answer belongs to the map that asked: the same reading of the code (or, unnamed, the map on screen). */
function answersMap(scope: string, from: AskFollow["from"], headers: Headers): boolean {
  if (!from?.analysis) return answersShownMap(scope, headers);
  const analysis = headers.get(ANALYSIS_ID_HEADER) ?? "";
  const shown = from.shownAnalysis?.();
  return (!analysis || analysis === from.analysis) && (!shown || shown === from.analysis);
}

/** Why a question got no answer, said on screen in plain words (`composer.answer.failures.*`). */
/** `gone`: the same reading of the code, but the part asked about is not on its map any more. */
export type AskFailure = "offline" | "server" | "moved" | "gone";

/** A question that could not be answered; `kind` picks the sentence shown. */
export class AskFailed extends Error {
  constructor(
    readonly kind: AskFailure,
    message: string,
    /** For `moved`: the reading of the code the question was asked from. */
    readonly askedAnalysis = ""
  ) {
    super(message);
  }
}

export interface AskFollow {
  /** Told each stage as the server starts it. */
  onStage?: (stage: AskStage) => void;
  /** Stop: the request is closed, which stops the model call on the server. */
  signal?: AbortSignal;
  /**
   * The map that asked, as it was on screen: the server answers from it or refuses, and an answer
   * from another reading of the code is dropped. Without it, the map last put on screen.
   */
  from?: {
    snapshotId: string;
    analysis: string;
    /** The reading of the map on screen when the answer lands; another one drops the answer. */
    shownAnalysis?: () => string;
  };
}

const DEMO_STAGE_MS = 450;

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const id = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        window.clearTimeout(id);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}

/**
 * Asks a question and follows its answer as it is written: the server says each stage as it
 * starts (reading the map, asking a model, writing from the map), then sends the answer.
 * Rejects with the abort reason when stopped, and with `AskFailed` when no answer came.
 */
export async function askDeepQuestion(
  req: DeepQuestionRequest,
  follow: AskFollow = {}
): Promise<DeepQuestionResponse> {
  const { onStage, signal, from } = follow;
  if (isDemoModeRequested()) {
    onStage?.({ stage: "map" });
    await pause(DEMO_STAGE_MS, signal);
    onStage?.({ stage: "asking", provider: "copilot" });
    await pause(DEMO_STAGE_MS, signal);
    return {
      answer: translate("api.ask.demoAnswer", { element: `\`${req.elementId}\`` }),
      provider: "copilot",
      referencedFiles: [
        "src/Api/CheckoutController.cs",
        "src/Application/OrderOrchestrator.cs",
        "src/Infrastructure/SqlLedgerRepository.cs"
      ]
    };
  }
  // The question names the map that asked it; an answer for another reading of the code is dropped.
  const scope = detailScope;
  let response: Response;
  try {
    const url = from?.snapshotId ? `/api/ask?snapshot=${encodeURIComponent(from.snapshotId)}` : detailUrl("/api/ask");
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: ASK_STREAM_TYPE },
      // Answer in the language the interface is showing, unless the caller asked for another one.
      body: JSON.stringify({ ...req, language: req.language ?? getActiveTranslator().language }),
      signal
    });
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    throw new AskFailed("offline", err instanceof Error ? err.message : String(err));
  }
  if (response.status === 409) {
    const code = ((await response.json().catch(() => ({}))) as { code?: unknown }).code;
    throw new AskFailed(code === "unknown_element" ? "gone" : "moved", translate("api.ask.noResponse"), from?.analysis);
  }
  if (!response.ok || !response.body) {
    throw new AskFailed("server", translate("api.errors.requestFailed", { status: String(response.status) }));
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffered += decoder.decode(value, { stream: !done });
      const lines = buffered.split("\n");
      buffered = done ? "" : lines.pop()!;
      for (const raw of lines) {
        if (!raw.trim()) continue;
        const line = JSON.parse(raw) as AskStreamLine;
        if (line.type === "stage") onStage?.(line);
        else if (line.type === "error") throw new AskFailed("server", line.message);
        else if (!answersMap(scope, from, response.headers)) throw new AskFailed("moved", translate("api.ask.noResponse"), from?.analysis);
        else
          return {
            answer: asString(line.answer, translate("api.ask.noResponse")),
            provider: asString(line.provider, "molecode"),
            referencedFiles: asStringArray(line.referencedFiles)
          };
      }
      if (done) break;
    }
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    if (err instanceof AskFailed) throw err;
    throw new AskFailed("offline", err instanceof Error ? err.message : String(err));
  } finally {
    reader.releaseLock();
  }
  throw new AskFailed("server", translate("api.ask.noResponse"));
}

/** Where a walkthrough can start; `wait` returns the AI's starts once they are written. */
export async function fetchWalkthroughStarts(
  options: { wait?: boolean; signal?: AbortSignal; flowId?: string } = {}
): Promise<WalkthroughStartsResponse> {
  const { data } = await requestJson<WalkthroughStartsResponse>("/api/walkthrough/starts", {
    method: "POST",
    signal: options.signal,
    body: JSON.stringify({
      language: getActiveTranslator().language,
      wait: options.wait === true,
      flowId: options.flowId
    })
  });
  return {
    starts: Array.isArray(data.starts) ? data.starts : [],
    source: data.source === "ai" ? "ai" : "fallback",
    pending: data.pending === true,
    ai: data.ai === true
  };
}

/** A simulated run along one journey; `wait` returns the AI's narration once it is written. */
export async function fetchRunSimulation(
  req: { flowId: string; answers: WalkthroughAnswer[] },
  options: { wait?: boolean; signal?: AbortSignal } = {}
): Promise<RunSimulationResponse> {
  const { data } = await requestJson<RunSimulationResponse>("/api/walkthrough/run", {
    method: "POST",
    signal: options.signal,
    body: JSON.stringify({ ...req, language: getActiveTranslator().language, wait: options.wait === true })
  });
  return { simulation: data.simulation, pending: data.pending === true };
}

/** A draft request the server refused, with every reason (translated on screen from `code`). */
export class DraftRejected extends Error {
  constructor(
    message: string,
    readonly errors: DesignError[]
  ) {
    super(message);
  }
}

let demoDraft: DesignDraft | null = null;

async function draftRequest(url: string, init: RequestInit): Promise<DesignDraft | null> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
  const data: unknown = await response.json().catch(() => ({}));
  const obj = isRecord(data) ? data : {};
  if (!response.ok) {
    const errors = Array.isArray(obj.errors) ? (obj.errors as DesignError[]) : [];
    throw new DraftRejected(asString(obj.error, translate("design.errors.draftFailed")), errors);
  }
  return isRecord(obj.draft) ? (obj.draft as unknown as DesignDraft) : null;
}

/**
 * Asks for a draft of the change the user described, on the level they are looking at and pointed
 * at `scope`; the open draft is revised in place. Resolves with the draft the server saved.
 */
export async function requestDraft(req: {
  levelId: string;
  scope: DraftScope;
  intent: string;
  /** Without a server (the demo), the one-line summary of the user's words. */
  demoSummary?: (layerId: string) => string;
  /** Aborted when the engineer presses Stop. */
  signal?: AbortSignal;
}): Promise<DesignDraft> {
  if (isDemoModeRequested()) {
    const now = new Date().toISOString();
    const layerId =
      req.scope.kind === "layer" || req.scope.kind === "module"
        ? req.scope.layerId
        : req.scope.kind === "call"
          ? req.scope.fromId
          : req.levelId;
    const edit = {
      id: `edit-${Math.random().toString(36).slice(2, 10)}`,
      delta: { op: "change-behaviour" as const, layerId, what: req.intent },
      reason: "",
      summary: req.demoSummary?.(layerId) ?? req.intent,
      affectedFiles: []
    };
    demoDraft = {
      id: demoDraft?.id ?? "draft-demo",
      levelId: demoDraft?.levelId ?? req.levelId,
      scope: req.scope,
      intents: [...(demoDraft?.intents ?? []), req.intent],
      understood: demoDraft?.understood ?? req.intent,
      edits: [...(demoDraft?.edits ?? []), edit],
      source: "words",
      createdAt: demoDraft?.createdAt ?? now,
      updatedAt: now
    };
    return demoDraft;
  }
  const draft = await draftRequest("/api/draft", {
    method: "POST",
    body: JSON.stringify({ levelId: req.levelId, scope: req.scope, intent: req.intent }),
    signal: req.signal
  });
  if (!draft) throw new DraftRejected(translate("design.errors.draftFailed"), []);
  return draft;
}

/** Keeps or drops one edit of the draft; resolves with the draft left (null when it was the last). */
export async function reviewDraftEdit(editId: string, action: "keep" | "drop"): Promise<DesignDraft | null> {
  if (isDemoModeRequested()) {
    if (!demoDraft) return null;
    const edits =
      action === "drop"
        ? demoDraft.edits.filter((e) => e.id !== editId)
        : demoDraft.edits.map((e) => (e.id === editId ? { ...e, kept: true } : e));
    demoDraft = edits.length > 0 ? { ...demoDraft, edits } : null;
    return demoDraft;
  }
  return draftRequest(`/api/draft/edits/${encodeURIComponent(editId)}/${action}`, { method: "POST" });
}

/** Steps the draft back to its revision before the last change. */
/** Steps the draft on screen (seen) back one revision; a draft changed since is refused. */
export async function undoDraft(seen: DraftSeen): Promise<DesignDraft | null> {
  if (isDemoModeRequested()) return demoDraft;
  return draftRequest("/api/draft/undo", { method: "POST", body: JSON.stringify({ seen }) });
}

/**
 * A change drawn on the map itself (a rename, a call drawn or taken away), checked on the server
 * like the AI's, on the draft on screen (`seen`); `replaceEditId` rewrites that edit (a new name for a
 * new layer).
 */
export async function tweakDraft(delta: DesignDelta, seen: DraftSeen, replaceEditId?: string): Promise<DesignDraft | null> {
  if (isDemoModeRequested()) return demoDraft;
  return draftRequest("/api/draft/edits", { method: "POST", body: JSON.stringify({ delta, replaceEditId, seen }) });
}

/** Lets the build reach into a part elsewhere on the map the draft needs (or keeps it out), on the draft on screen. */
export async function includeAlsoAffected(layerId: string, include: boolean, seen: DraftSeen): Promise<DesignDraft | null> {
  if (isDemoModeRequested()) return demoDraft;
  return draftRequest(`/api/draft/also/${encodeURIComponent(layerId)}`, { method: "POST", body: JSON.stringify({ include, seen }) });
}

/** Draws a draft the map no longer fits again from what the user asked for. */
export async function redrawDraft(): Promise<DesignDraft> {
  if (isDemoModeRequested()) {
    if (!demoDraft) throw new DraftRejected(translate("design.errors.noDraft"), []);
    return demoDraft;
  }
  const draft = await draftRequest("/api/draft/redraw", { method: "POST" });
  if (!draft) throw new DraftRejected(translate("design.errors.draftFailed"), []);
  return draft;
}

/** Stops the draft being written; its answer, when it comes, is thrown away. */
export async function cancelDraftChange(): Promise<void> {
  if (isDemoModeRequested()) return;
  await draftRequest("/api/draft/cancel", { method: "POST" });
}

export async function discardDraft(): Promise<void> {
  if (isDemoModeRequested()) {
    demoDraft = null;
    return;
  }
  await draftRequest("/api/draft", { method: "DELETE" });
}

export async function applyChanges(
  req: ApplyChangesRequest
): Promise<{ run?: AgentRunState; snapshot?: MoleCodeSnapshot }> {
  if (isDemoModeRequested()) {
    return {
      run: {
        runId: "demo-run-43",
        status: "succeeded",
        phase: "done",
        mode: req.mode,
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        step:
          req.mode === "pr"
            ? translate("api.agentRun.demo.openedPr", { number: "43" })
            : translate("api.agentRun.demo.appliedLocally"),
        branchName: "molecode/decouple-ledger-idempotency",
        prNumber: req.mode === "pr" ? 43 : undefined,
        prUrl:
          req.mode === "pr"
            ? "https://github.com/dvireich/MoleCode/pull/43"
            : undefined,
        logs: [
          translate("api.agentRun.demo.createdWorktree", {
            branch: "molecode/decouple-ledger-idempotency"
          }),
          translate("api.agentRun.demo.executedChanges", { count: 3 }),
          translate("api.agentRun.demo.verifiedBuild"),
          req.mode === "pr"
            ? translate("api.agentRun.demo.createdPr", { number: "43" })
            : translate("api.agentRun.demo.syncedLocal")
        ]
      }
    };
  }
  // A refused build still answers with its run (why it stopped), so it is read on any status.
  const response = await fetch("/api/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req)
  });
  const data: unknown = await response.json().catch(() => ({}));
  const obj = isRecord(data) ? data : {};
  if (!response.ok && !isRecord(obj.run)) {
    throw new Error(asString(obj.error, translate("api.errors.requestFailed", { status: String(response.status) })));
  }
  const run = normalizeAgentRun(isRecord(obj.run) ? obj.run : obj);
  const snapshot = isRecord(obj.snapshot)
    ? normalizeSnapshot(obj.snapshot)
    : undefined;
  return { run, snapshot };
}

export async function mergePullRequest(params: {
  prNumber?: number;
  mergeMethod?: "squash" | "merge" | "rebase";
}): Promise<{
  merged: boolean;
  message: string;
  snapshot?: MoleCodeSnapshot;
}> {
  if (isDemoModeRequested()) {
    const demo = createDemoSnapshot();
    if (demo.target.prMetadata) {
      demo.target.prMetadata.state = "MERGED";
    }
    return {
      merged: true,
      message: translate("api.merge.demoMerged", {
        number: String(params.prNumber ?? 42),
        method: params.mergeMethod ?? "squash"
      }),
      snapshot: demo
    };
  }
  const { data } = await requestJson<unknown>("/api/pr/merge", {
    method: "POST",
    body: JSON.stringify(params)
  });
  const obj = isRecord(data) ? data : {};
  return {
    merged: asBoolean(obj.merged, true),
    message: asString(obj.message, translate("api.merge.merged")),
    snapshot: isRecord(obj.snapshot) ? normalizeSnapshot(obj.snapshot) : undefined
  };
}

export async function fetchSettings(
  snapshot?: MoleCodeSnapshot | null
): Promise<MoleCodeSettings> {
  if (isDemoModeRequested()) {
    return DEFAULT_SETTINGS;
  }
  try {
    const { data } = await requestJson<unknown>("/api/settings");
    return normalizeSettings(data, snapshot);
  } catch {
    return normalizeSettings({}, snapshot);
  }
}

export async function saveSettings(
  settings: MoleCodeSettings,
  snapshot?: MoleCodeSnapshot | null
): Promise<MoleCodeSettings> {
  if (isDemoModeRequested()) {
    return {
      ...settings,
      status: {
        ...settings.status,
        checkedAt: new Date().toISOString()
      }
    };
  }
  const { data } = await requestJson<unknown>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(settings)
  });
  return normalizeSettings(data, snapshot);
}

export async function testAiConnection(
  settings: MoleCodeSettings,
  target: "understanding" | "agent" = "understanding"
): Promise<ConnectionTestResult> {
  const started = performance.now();
  const testedProvider =
    target === "agent" ? settings.ai.agentProvider : settings.ai.understandingProvider;
  if (isDemoModeRequested()) {
    return {
      ok: true,
      health: "connected",
      provider: testedProvider === "auto" ? "GitHub Copilot CLI" : testedProvider,
      latencyMs: 118,
      message: translate("api.aiTest.demoVerified"),
      checkedAt: new Date().toISOString()
    };
  }
  try {
    const { data } = await requestJson<unknown>("/api/settings/test-ai", {
      method: "POST",
      body: JSON.stringify({ ai: settings.ai, ...settings.ai, testTarget: target })
    });
    const obj = isRecord(data) ? data : {};
    const ok = asBoolean(obj.ok ?? obj.success, true);
    const latencyMs = asNumber(
      obj.latencyMs,
      Math.round(performance.now() - started)
    );
    return {
      ok,
      health: ok ? "connected" : "missing",
      provider: asString(obj.provider, testedProvider),
      latencyMs,
      message: asString(
        obj.message,
        ok ? translate("api.aiTest.ok") : translate("api.aiTest.rejected")
      ),
      checkedAt: new Date().toISOString()
    };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const isUnknown = !status || status >= 500;
    return {
      ok: false,
      health: isUnknown ? "unknown" : "missing",
      latencyMs: Math.round(performance.now() - started),
      message:
        err instanceof Error
          ? err.message
          : translate("api.aiTest.unverified"),
      checkedAt: new Date().toISOString()
    };
  }
}

export async function testForgeConnection(
  forge: "github" | "azdo",
  settings: MoleCodeSettings
): Promise<ConnectionTestResult> {
  const started = performance.now();
  if (isDemoModeRequested()) {
    return {
      ok: true,
      health: "connected",
      provider: forge === "github" ? "GitHub" : "Azure DevOps",
      latencyMs: forge === "github" ? 94 : 136,
      message:
        forge === "github"
          ? translate("api.forgeTest.demoGithub", { host: settings.forges.githubHost })
          : translate("api.forgeTest.demoAzdo", { org: settings.forges.azdoOrgUrl }),
      checkedAt: new Date().toISOString()
    };
  }
  try {
    const { data } = await requestJson<unknown>("/api/settings/test-forge", {
      method: "POST",
      body: JSON.stringify({
        forge,
        provider: forge,
        forges: settings.forges,
        ...settings.forges
      })
    });
    const obj = isRecord(data) ? data : {};
    const ok = asBoolean(obj.ok ?? obj.success, true);
    return {
      ok,
      health: ok ? "connected" : "missing",
      provider: forge,
      latencyMs: asNumber(
        obj.latencyMs,
        Math.round(performance.now() - started)
      ),
      message: asString(
        obj.message,
        ok ? translate("api.forgeTest.ok") : translate("api.forgeTest.missing")
      ),
      checkedAt: new Date().toISOString()
    };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const isUnknown = !status || status >= 500;
    return {
      ok: false,
      health: isUnknown ? "unknown" : "missing",
      provider: forge,
      latencyMs: Math.round(performance.now() - started),
      message:
        err instanceof Error
          ? err.message
          : translate("api.forgeTest.unverified"),
      checkedAt: new Date().toISOString()
    };
  }
}

/** Adds MoleCode to a tool (`action: "install"`) or removes it (`action: "uninstall"`). */
export async function changeIntegration(
  tool: IntegrationToolId,
  action: "install" | "uninstall" = "install"
): Promise<IntegrationInstallResult> {
  if (isDemoModeRequested()) {
    const tools = DEFAULT_SETTINGS.integrations.tools.map((t) =>
      t.id === tool ? { ...t, installed: action === "install" } : t
    );
    const name = tools.find((t) => t.id === tool)?.name ?? tool;
    return {
      ok: true,
      target: tool,
      message:
        action === "install"
          ? translate("api.integrations.registeredIn", { name })
          : translate("api.integrations.removedFrom", { name }),
      tools
    };
  }
  const { data } = await requestJson<unknown>(`/api/integrations/${action}`, {
    method: "POST",
    body: JSON.stringify({ tool })
  });
  const obj = isRecord(data) ? data : {};
  return {
    ok: asBoolean(obj.ok ?? obj.success, true),
    target: tool,
    installedPath: obj.installedPath ? asString(obj.installedPath) : undefined,
    message: asString(
      obj.message,
      action === "install"
        ? translate("api.integrations.installedFor", { tool })
        : translate("api.integrations.removedFor", { tool })
    ),
    snippet: obj.snippet ? asString(obj.snippet) : undefined,
    tools: Array.isArray(obj.tools) ? normalizeIntegrationTools(obj.tools) : undefined
  };
}

function normalizeAccountProfile(
  raw: unknown,
  provider: "github" | "azdo"
): ConnectedAccountProfile {
  const obj = isRecord(raw) ? raw : {};
  return {
    provider,
    connected: asBoolean(obj.connected, false),
    disconnectedByUser: asBoolean(obj.disconnectedByUser, false),
    login: obj.login ? asString(obj.login) : undefined,
    name: obj.name ? asString(obj.name) : undefined,
    email: obj.email ? asString(obj.email) : undefined,
    avatarUrl: obj.avatarUrl ? asString(obj.avatarUrl) : undefined,
    profileUrl: obj.profileUrl ? asString(obj.profileUrl) : undefined,
    hostOrOrg: obj.hostOrOrg ? asString(obj.hostOrOrg) : undefined,
    authSource: asString(obj.authSource, "unauthenticated")
  };
}

function normalizeAuthStatus(raw: unknown): AuthStatusPayload {
  const obj = isRecord(raw) ? raw : {};
  return {
    github: normalizeAccountProfile(obj.github, "github"),
    azdo: normalizeAccountProfile(obj.azdo, "azdo"),
    checkedAt: asString(obj.checkedAt, new Date().toISOString()),
    webFlowStarted:
      typeof obj.webFlowStarted === "boolean" ? obj.webFlowStarted : undefined,
    message: obj.message ? asString(obj.message) : undefined
  };
}

export async function fetchAuthStatus(
  snapshot?: MoleCodeSnapshot | null
): Promise<AuthStatusPayload> {
  if (isDemoModeRequested()) {
    return {
      github: {
        provider: "github",
        connected: true,
        disconnectedByUser: false,
        login: "dvireich",
        name: "Dvir Reich",
        avatarUrl: "https://github.com/dvireich.png?size=80",
        profileUrl: "https://github.com/dvireich",
        hostOrOrg: "github.com",
        authSource: "gh-cli"
      },
      azdo: {
        provider: "azdo",
        connected: false,
        disconnectedByUser: false,
        authSource: "unauthenticated"
      },
      checkedAt: new Date().toISOString()
    };
  }
  try {
    const { data } = await requestJson<unknown>("/api/auth/status");
    return normalizeAuthStatus(data);
  } catch {
    const ghAuth = snapshot?.capabilities.forges.githubAuth ?? "unauthenticated";
    const azAuth = snapshot?.capabilities.forges.azdoAuth ?? "unauthenticated";
    return {
      github: {
        provider: "github",
        connected: ghAuth !== "unauthenticated",
        disconnectedByUser: false,
        hostOrOrg: "github.com",
        authSource: ghAuth
      },
      azdo: {
        provider: "azdo",
        connected: azAuth !== "unauthenticated",
        disconnectedByUser: false,
        authSource: azAuth
      },
      checkedAt: new Date().toISOString()
    };
  }
}

export async function disconnectAccount(
  provider: "github" | "azdo"
): Promise<AuthStatusPayload> {
  if (isDemoModeRequested()) {
    const cur = await fetchAuthStatus();
    cur[provider] = {
      provider,
      connected: false,
      disconnectedByUser: true,
      authSource: "signed-out"
    };
    return cur;
  }
  const { data } = await requestJson<unknown>("/api/auth/disconnect", {
    method: "POST",
    body: JSON.stringify({ provider })
  });
  return normalizeAuthStatus(data);
}

export async function connectAccount(params: {
  provider: "github" | "azdo";
  mode?: "ambient" | "token" | "web";
  token?: string;
  hostOrOrg?: string;
}): Promise<AuthStatusPayload> {
  if (isDemoModeRequested()) {
    return fetchAuthStatus();
  }
  const { data } = await requestJson<unknown>("/api/auth/connect", {
    method: "POST",
    body: JSON.stringify(params)
  });
  return normalizeAuthStatus(data);
}

export interface LiveEventHandlers {
  onSnapshot: (snapshot: MoleCodeSnapshot) => void;
  /** A target switch (from this map or another one) moved on; `finished` ends it. */
  onTargetProgress?: (progress: TargetLoadProgress) => void;
  onAgentRun: (run: AgentRunState) => void;
  onStatus?: (message: string) => void;
  /** Design proposals changed; the rest of the snapshot did not. */
  onDraft?: (draft: DesignDraft | null) => void;
  onConnectionChange: (connected: boolean) => void;
}

export function subscribeToLiveEvents(handlers: LiveEventHandlers): () => void {
  if (typeof window === "undefined" || isDemoModeRequested()) {
    handlers.onConnectionChange(true);
    return () => {};
  }

  let es: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let disposed = false;
  snapshotGate.deliver = handlers.onSnapshot;

  const handlePayload = (eventType: string, rawData: string): void => {
    if (!rawData) {
      return;
    }
    try {
      const parsed: unknown = JSON.parse(rawData);
      const obj = isRecord(parsed) ? parsed : {};
      const resolvedType = asString(obj.type, eventType);

      if (resolvedType === "progress") {
        const progress = normalizeTargetProgress(obj);
        if (progress) handlers.onTargetProgress?.(progress);
        return;
      }

      if (resolvedType === "draft") {
        handlers.onDraft?.(isRecord(obj.draft) ? (obj.draft as unknown as DesignDraft) : null);
        return;
      }

      if (resolvedType === "snapshot") {
        announceSnapshot(asString(obj.id));
        return;
      }

      if (
        resolvedType === "agent_run" ||
        resolvedType === "agent-progress" ||
        isRecord(obj.run) ||
        typeof obj.runId === "string"
      ) {
        const run = normalizeAgentRun(isRecord(obj.run) ? obj.run : obj);
        if (run) {
          handlers.onAgentRun(run);
        }
        return;
      }

      if (resolvedType === "status" && handlers.onStatus) {
        handlers.onStatus(asString(obj.message, asString(obj.status, "")));
      }
    } catch {
      // Ignore non-JSON heartbeat lines
    }
  };

  const connect = (): void => {
    if (disposed) {
      return;
    }
    try {
      es = new EventSource("/api/events");
      es.onopen = () => {
        handlers.onConnectionChange(true);
      };
      es.onmessage = (evt) => {
        handlePayload("message", evt.data);
      };
      es.addEventListener("snapshot", (evt) => {
        handlePayload("snapshot", (evt as MessageEvent).data);
      });
      es.addEventListener("progress", (evt) => {
        handlePayload("progress", (evt as MessageEvent).data);
      });
      es.addEventListener("agent_run", (evt) => {
        handlePayload("agent_run", (evt as MessageEvent).data);
      });
      es.addEventListener("agent-progress", (evt) => {
        handlePayload("agent_run", (evt as MessageEvent).data);
      });
      es.addEventListener("status", (evt) => {
        handlePayload("status", (evt as MessageEvent).data);
      });
      es.addEventListener("draft", (evt) => {
        handlePayload("draft", (evt as MessageEvent).data);
      });
      es.onerror = () => {
        handlers.onConnectionChange(false);
        if (es) {
          es.close();
          es = null;
        }
        if (!disposed && reconnectTimer === null) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 2500);
        }
      };
    } catch {
      handlers.onConnectionChange(false);
    }
  };

  connect();

  return () => {
    disposed = true;
    snapshotGate.deliver = null;
    window.clearTimeout(snapshotGate.retryTimer);
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (es) {
      es.close();
    }
  };
}
