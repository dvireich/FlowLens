import {
  createDemoSnapshot,
  DEFAULT_MCP_SNIPPET,
  DEFAULT_SETTINGS
} from "./demoData";
import type {
  AgentRunState,
  ApplyChangesRequest,
  ArchEdge,
  ArchNode,
  ConnectionTestResult,
  DeepQuestionRequest,
  DeepQuestionResponse,
  FlowLensSettings,
  FlowLensSnapshot,
  ImprovementRecommendation,
  IntegrationInstallResult,
  MainFlowEdge,
  MainFlowStage,
  PinnedChangeItem
} from "./types";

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

function normalizeNode(raw: unknown, idx: number): ArchNode {
  const obj = isRecord(raw) ? raw : {};
  return {
    id: asString(obj.id, `node-${idx}`),
    name: asString(obj.name, `Component ${idx + 1}`),
    role: obj.role ? asString(obj.role) : undefined,
    kind: (asString(obj.kind, "class") as ArchNode["kind"]),
    language: (asString(obj.language, "typescript") as ArchNode["language"]),
    layer: (asString(obj.layer, "application") as ArchNode["layer"]),
    filePath: asString(obj.filePath, ""),
    startLine: asNumber(obj.startLine, 1),
    endLine: asNumber(obj.endLine, 1),
    diffStatus: (asString(obj.diffStatus, "unchanged") as ArchNode["diffStatus"]),
    inBlastRadius: asBoolean(obj.inBlastRadius, false),
    summary: asString(obj.summary, ""),
    diffSummary: obj.diffSummary ? asString(obj.diffSummary) : undefined,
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
            callsExternal: asStringArray(method.callsExternal)
          };
        })
      : [],
    stageId: obj.stageId ? asString(obj.stageId) : undefined,
    improvementIds: asStringArray(obj.improvementIds)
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
    viaInterface: obj.viaInterface ? asString(obj.viaInterface) : undefined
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
    improvementIds: asStringArray(obj.improvementIds)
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
    step: asString(raw.step, status === "succeeded" ? "Completed" : "Working..."),
    branchName: raw.branchName ? asString(raw.branchName) : undefined,
    prUrl: raw.prUrl ? asString(raw.prUrl) : undefined,
    prNumber: typeof raw.prNumber === "number" ? raw.prNumber : undefined,
    commitSha: raw.commitSha ? asString(raw.commitSha) : undefined,
    error: raw.error ? asString(raw.error) : undefined,
    logs: asStringArray(raw.logs)
  };
}

export function normalizeSnapshot(payload: unknown): FlowLensSnapshot {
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
      kind: (asString(targetObj.kind, "working") as FlowLensSnapshot["target"]["kind"]),
      repoPath: asString(targetObj.repoPath, "."),
      repoName,
      forge: {
        provider: (asString(
          forgeObj.provider,
          "github"
        ) as FlowLensSnapshot["target"]["forge"]["provider"]),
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
        : []
    },
    capabilities: {
      platform: asString(capsObj.platform, "unknown"),
      gitAvailable: asBoolean(capsObj.gitAvailable, true),
      agents: {
        copilotCli: asBoolean(agentsObj.copilotCli, false),
        claudeCli: asBoolean(agentsObj.claudeCli, false),
        codexCli: asBoolean(agentsObj.codexCli, false),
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
      edges: mainFlowEdges
    },
    nodes,
    edges,
    improvements,
    pinnedChanges,
    activeAgentRun: normalizeAgentRun(root.activeAgentRun)
  };
}

export function normalizeSettings(
  payload: unknown,
  snapshot?: FlowLensSnapshot | null
): FlowLensSettings {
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
      ) as FlowLensSettings["ai"]["understandingProvider"]),
      agentProvider: (asString(
        ai.agentProvider ?? ai.changeProvider,
        DEFAULT_SETTINGS.ai.agentProvider
      ) as FlowLensSettings["ai"]["agentProvider"]),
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
      )
    },
    preferences: {
      language: (asString(
        preferences.language,
        DEFAULT_SETTINGS.preferences.language
      ) as FlowLensSettings["preferences"]["language"]),
      theme: (asString(
        preferences.theme,
        DEFAULT_SETTINGS.preferences.theme
      ) as FlowLensSettings["preferences"]["theme"]),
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

async function requestJson<T>(
  url: string,
  init?: RequestInit
): Promise<{ status: number; data: T }> {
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
      `Request failed (${response.status})`;
    const error = new Error(errMsg) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return { status: response.status, data: parsed as T };
}

export async function fetchSnapshot(): Promise<{
  snapshot: FlowLensSnapshot;
  isDemo: boolean;
}> {
  if (isDemoModeRequested()) {
    return { snapshot: createDemoSnapshot(), isDemo: true };
  }
  try {
    const { data } = await requestJson<unknown>("/api/snapshot");
    return { snapshot: normalizeSnapshot(data), isDemo: false };
  } catch (err) {
    if (isDemoModeRequested()) {
      return { snapshot: createDemoSnapshot(), isDemo: true };
    }
    throw err;
  }
}

export async function switchTarget(payload: {
  input?: string;
  kind?: FlowLensSnapshot["target"]["kind"];
  branch?: string;
  base?: string;
  pr?: number | string;
}): Promise<FlowLensSnapshot> {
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
  const { data } = await requestJson<unknown>("/api/target", {
    method: "POST",
    body: JSON.stringify(payload)
  });
  return normalizeSnapshot(data);
}

export async function refreshSnapshot(): Promise<FlowLensSnapshot> {
  if (isDemoModeRequested()) {
    return createDemoSnapshot();
  }
  const { data } = await requestJson<unknown>("/api/refresh", {
    method: "POST",
    body: JSON.stringify({})
  });
  return normalizeSnapshot(data);
}

export async function askDeepQuestion(
  req: DeepQuestionRequest
): Promise<DeepQuestionResponse> {
  if (isDemoModeRequested()) {
    return {
      answer: containsHebrewText(req.question)
        ? `הרכיב מרכז את זרימת האימות והביצוע עבור \`${req.elementId}\`: קריאה נכנסת עוברת דרך שכבת התיאום, מפעילה בדיקת סיכון סינכרונית ומתעדת רשומות מאוזנות לפני פנייה לשער התשלומים החיצוני.`
        : `This element coordinates the verified execution path for \`${req.elementId}\`: inbound requests validate idempotency keys, evaluate fraud signals before ledger mutation, and commit balanced double-entry records prior to external gateway settlement.`,
      provider: "copilot-cli (demo)",
      referencedFiles: [
        "src/Api/CheckoutController.cs",
        "src/Application/OrderOrchestrator.cs",
        "src/Infrastructure/SqlLedgerRepository.cs"
      ]
    };
  }
  const { data } = await requestJson<unknown>("/api/ask", {
    method: "POST",
    body: JSON.stringify(req)
  });
  const obj = isRecord(data) ? data : {};
  return {
    answer: asString(obj.answer, "No response returned by provider."),
    provider: asString(obj.provider, "flowlens"),
    referencedFiles: asStringArray(obj.referencedFiles)
  };
}

function containsHebrewText(value: string): boolean {
  return /[\u0590-\u05FF]/.test(value);
}

export async function addPinnedChange(
  input: Omit<PinnedChangeItem, "id" | "createdAt">
): Promise<{ item?: PinnedChangeItem; snapshot?: FlowLensSnapshot }> {
  if (isDemoModeRequested()) {
    return {
      item: {
        ...input,
        id: `pin-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: new Date().toISOString()
      }
    };
  }
  const { data } = await requestJson<unknown>("/api/changes", {
    method: "POST",
    body: JSON.stringify(input)
  });
  const obj = isRecord(data) ? data : {};
  const snapshot = isRecord(obj.snapshot)
    ? normalizeSnapshot(obj.snapshot)
    : Array.isArray(obj.nodes)
      ? normalizeSnapshot(obj)
      : undefined;
  const rawItem = isRecord(obj.item) ? obj.item : obj;
  const item: PinnedChangeItem | undefined = rawItem.id
    ? {
        id: asString(rawItem.id),
        targetType: (asString(
          rawItem.targetType,
          input.targetType
        ) as PinnedChangeItem["targetType"]),
        targetId: asString(rawItem.targetId, input.targetId),
        targetLabel: asString(rawItem.targetLabel, input.targetLabel),
        filePath: rawItem.filePath
          ? asString(rawItem.filePath)
          : input.filePath,
        line: typeof rawItem.line === "number" ? rawItem.line : input.line,
        instruction: asString(rawItem.instruction, input.instruction),
        createdAt: asString(rawItem.createdAt, new Date().toISOString())
      }
    : undefined;
  return { item, snapshot };
}

export async function removePinnedChange(
  id: string
): Promise<{ snapshot?: FlowLensSnapshot }> {
  if (isDemoModeRequested()) {
    return {};
  }
  const { data } = await requestJson<unknown>(
    `/api/changes/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
  if (isRecord(data) && (isRecord(data.snapshot) || Array.isArray(data.nodes))) {
    return { snapshot: normalizeSnapshot(data) };
  }
  return {};
}

export async function clearAllPinnedChanges(): Promise<void> {
  if (isDemoModeRequested()) {
    return;
  }
  await requestJson<unknown>("/api/changes", { method: "DELETE" });
}

export async function applyChanges(
  req: ApplyChangesRequest
): Promise<{ run?: AgentRunState; snapshot?: FlowLensSnapshot }> {
  if (isDemoModeRequested()) {
    return {
      run: {
        runId: "demo-run-43",
        status: "succeeded",
        mode: req.mode,
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        step:
          req.mode === "pr"
            ? "Opened PR #43 and switched live graph to PR diff"
            : "Applied changes cleanly to working tree",
        branchName: "flowlens/decouple-ledger-idempotency",
        prNumber: req.mode === "pr" ? 43 : undefined,
        prUrl:
          req.mode === "pr"
            ? "https://github.com/dvireich/FlowLens/pull/43"
            : undefined,
        logs: [
          "Created isolated worktree branch flowlens/decouple-ledger-idempotency",
          "Executed agent changes across 3 files",
          "Verified build & unit tests passed",
          req.mode === "pr"
            ? "Created Pull Request #43 on GitHub"
            : "Synced changes into local checkout"
        ]
      }
    };
  }
  const { data } = await requestJson<unknown>("/api/apply", {
    method: "POST",
    body: JSON.stringify(req)
  });
  const obj = isRecord(data) ? data : {};
  const run = normalizeAgentRun(isRecord(obj.run) ? obj.run : obj);
  const snapshot = isRecord(obj.snapshot)
    ? normalizeSnapshot(obj.snapshot)
    : undefined;
  return { run, snapshot };
}

export async function fetchSettings(
  snapshot?: FlowLensSnapshot | null
): Promise<FlowLensSettings> {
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
  settings: FlowLensSettings,
  snapshot?: FlowLensSnapshot | null
): Promise<FlowLensSettings> {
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
  settings: FlowLensSettings
): Promise<ConnectionTestResult> {
  const started = performance.now();
  if (isDemoModeRequested()) {
    return {
      ok: true,
      health: "connected",
      provider:
        settings.ai.understandingProvider === "auto"
          ? "GitHub Copilot CLI"
          : settings.ai.understandingProvider,
      latencyMs: 118,
      message: "Verified live model handshake and structured response.",
      checkedAt: new Date().toISOString()
    };
  }
  try {
    const { data } = await requestJson<unknown>("/api/settings/test-ai", {
      method: "POST",
      body: JSON.stringify({ ai: settings.ai, ...settings.ai })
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
      provider: asString(obj.provider, settings.ai.understandingProvider),
      latencyMs,
      message: asString(
        obj.message,
        ok ? "AI provider responded cleanly." : "Provider rejected credentials."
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
          : "Couldn't verify AI connection — check network or server.",
      checkedAt: new Date().toISOString()
    };
  }
}

export async function testForgeConnection(
  forge: "github" | "azdo",
  settings: FlowLensSettings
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
          ? `Authenticated to ${settings.forges.githubHost} (repo & PR scopes active).`
          : `Authenticated to ${settings.forges.azdoOrgUrl} via Git Credential Manager.`,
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
        ok ? "Forge authentication verified." : "Forge authentication missing."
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
          : "Couldn't check forge credentials — try again.",
      checkedAt: new Date().toISOString()
    };
  }
}

export async function installIntegration(
  target: "copilot" | "claude" | "mcp"
): Promise<IntegrationInstallResult> {
  if (isDemoModeRequested()) {
    return {
      ok: true,
      target,
      installedPath:
        target === "copilot"
          ? ".github/extensions/flowlens/extension.mjs"
          : "~/.claude/claude_desktop_config.json",
      message:
        target === "copilot"
          ? "Installed FlowLens extension into GitHub Copilot."
          : "Registered FlowLens MCP server in Claude Code.",
      snippet: DEFAULT_MCP_SNIPPET
    };
  }
  const { data } = await requestJson<unknown>("/api/integrations/install", {
    method: "POST",
    body: JSON.stringify({ target, integration: target })
  });
  const obj = isRecord(data) ? data : {};
  return {
    ok: asBoolean(obj.ok ?? obj.success, true),
    target,
    installedPath: obj.installedPath ? asString(obj.installedPath) : undefined,
    message: asString(
      obj.message,
      `Installed FlowLens integration for ${target}.`
    ),
    snippet: obj.snippet ? asString(obj.snippet) : undefined
  };
}

export interface LiveEventHandlers {
  onSnapshot: (snapshot: FlowLensSnapshot) => void;
  onAgentRun: (run: AgentRunState) => void;
  onStatus?: (message: string) => void;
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

  const handlePayload = (eventType: string, rawData: string): void => {
    if (!rawData) {
      return;
    }
    try {
      const parsed: unknown = JSON.parse(rawData);
      const obj = isRecord(parsed) ? parsed : {};
      const resolvedType = asString(obj.type, eventType);

      if (
        resolvedType === "snapshot" ||
        Array.isArray(obj.nodes) ||
        isRecord(obj.snapshot)
      ) {
        handlers.onSnapshot(normalizeSnapshot(obj));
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
      es.addEventListener("agent_run", (evt) => {
        handlePayload("agent_run", (evt as MessageEvent).data);
      });
      es.addEventListener("agent-progress", (evt) => {
        handlePayload("agent_run", (evt as MessageEvent).data);
      });
      es.addEventListener("status", (evt) => {
        handlePayload("status", (evt as MessageEvent).data);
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
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (es) {
      es.close();
    }
  };
}
