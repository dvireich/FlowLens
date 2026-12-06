import type {
  ArchitectureLayer,
  ArchEdge,
  ArchNode,
  DiffStatus,
  ExternalDependencyBadgeInfo,
  MainFlowEdge,
  MainFlowStage,
  SubFlowCluster,
  SubFlowEdge
} from "./types.js";

const STAGE_BLUEPRINTS: Array<{
  layer: ArchitectureLayer;
  order: number;
  subtitle: string;
  triggerClause: string;
  outcomeClause: string;
}> = [
  {
    layer: "presentation",
    order: 1,
    subtitle: "User Interface & Interactive Views",
    triggerClause:
      "Captures user navigation, filtering, and interactive inspection across the visual workspace",
    outcomeClause:
      "translating user intent into live state updates and backend requests"
  },
  {
    layer: "api",
    order: 2,
    subtitle: "Request Ingress & Host Entrypoints",
    triggerClause:
      "Receives incoming requests from clients, command-line invocations, and connected agent hosts",
    outcomeClause:
      "validating parameters and routing commands into core application workflows"
  },
  {
    layer: "application",
    order: 3,
    subtitle: "Core Workflows & Orchestration",
    triggerClause:
      "Coordinates the primary business and analysis workflows end to end",
    outcomeClause:
      "enforcing rules, transforming data, and orchestrating downstream services"
  },
  {
    layer: "domain",
    order: 4,
    subtitle: "Domain Rules & Service Contracts",
    triggerClause:
      "Encapsulates core domain entities, provider policies, and business invariants",
    outcomeClause:
      "keeping core rules consistent and independent of external transport details"
  },
  {
    layer: "infrastructure",
    order: 5,
    subtitle: "Persistence & System Adapters",
    triggerClause:
      "Executes data storage, repository queries, and low-level system operations",
    outcomeClause:
      "bridging internal domain operations with concrete storage and runtime adapters"
  },
  {
    layer: "shared",
    order: 6,
    subtitle: "Shared Schemas & Utilities",
    triggerClause:
      "Defines shared data models and cross-cutting contracts",
    outcomeClause:
      "ensuring type-safe communication across every system layer"
  },
  {
    layer: "external",
    order: 7,
    subtitle: "External Services & Runtime Boundaries",
    triggerClause:
      "Integrates with external network APIs, databases, and host runtimes",
    outcomeClause:
      "completing end-to-end I/O across external system boundaries"
  }
];

const ACRONYM_MAP: Record<string, string> = {
  ui: "UI",
  api: "API",
  http: "HTTP",
  sse: "SSE",
  mcp: "MCP",
  cli: "CLI",
  sql: "SQL",
  db: "DB",
  pr: "Pull Request",
  ai: "AI",
  ast: "Code",
  io: "I/O",
  git: "Git",
  azdo: "Azure DevOps"
};

const GENERIC_STEM_SKIP = new Set([
  "app",
  "main",
  "index",
  "types",
  "utils",
  "helpers",
  "common",
  "shared",
  "core",
  "base",
  "data",
  "demo",
  "i18n"
]);

function cleanConceptStem(rawName: string): string {
  if (rawName.includes("/")) {
    rawName = rawName.split("/")[0];
  }
  const stripped = rawName
    .replace(/^I([A-Z])/, "$1")
    .replace(
      /(?:Controller|Endpoint|Router|Page|View|Canvas|Drawer|Modal|Banner|Bar|Sidebar|Node|Service|Orchestrator|Engine|Synthesizer|Resolver|Repository|Store|Provider|Adapter|Client|Gateway|Helper|Utils|Manager|Bridge|Parser|Analyzer)$/i,
      ""
    )
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();

  if (!stripped || stripped.length < 2) {
    return "";
  }
  const words = stripped.split(/\s+/).filter(Boolean);
  if (
    words.length === 1 &&
    GENERIC_STEM_SKIP.has(words[0].toLowerCase())
  ) {
    return "";
  }

  return words
    .slice(0, 2)
    .map((w) => {
      const lower = w.toLowerCase();
      if (ACRONYM_MAP[lower]) return ACRONYM_MAP[lower];
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ");
}

function buildDynamicStageTitle(
  layer: ArchitectureLayer,
  layerNodes: ArchNode[]
): string {
  if (layer === "external") {
    const extStems = Array.from(
      new Set(
        layerNodes.map((n) =>
          n.name
            .replace(/\s*\/.*$/, "")
            .replace(/\b(?:External|Local|Engine|Store|Service|Runtime)\b/gi, "")
            .trim()
        )
      )
    ).filter(Boolean);
    if (extStems.length === 1) return `${extStems[0]} Boundary`;
    if (extStems.length >= 2) {
      return `${extStems.slice(0, 2).join(" & ")} Systems`;
    }
    return "External Systems & Services";
  }

  const nonInterfaces = layerNodes.filter((n) => n.kind !== "interface");
  const sourceList = nonInterfaces.length > 0 ? nonInterfaces : layerNodes;
  const stems: string[] = [];
  for (const n of sourceList) {
    const stem = cleanConceptStem(n.name);
    if (
      stem &&
      !stems.some((s) => s.toLowerCase() === stem.toLowerCase())
    ) {
      stems.push(stem);
    }
    if (stems.length >= 2) break;
  }

  const conceptPrefix =
    stems.length === 0
      ? ""
      : stems.length === 1
        ? stems[0]
        : `${stems[0]} & ${stems[1]}`;

  switch (layer) {
    case "presentation":
      return conceptPrefix
        ? `${conceptPrefix} Visual Experience`
        : "Interactive Visual Workspace";
    case "api":
      return conceptPrefix
        ? `${conceptPrefix} Request Entrypoints`
        : "Request & Host Entrypoints";
    case "application":
      return conceptPrefix
        ? `${conceptPrefix} Workflow Pipeline`
        : "Core Workflow Orchestration";
    case "domain":
      return conceptPrefix
        ? `${conceptPrefix} Domain Logic`
        : "Core Domain Rules & Providers";
    case "infrastructure":
      return conceptPrefix
        ? `${conceptPrefix} Data & System Adapters`
        : "Data Persistence & System Adapters";
    case "shared":
      return "Shared Contracts & Schemas";
    default:
      return conceptPrefix || "System Flow Stage";
  }
}

function inferCapabilityThemes(layerNodes: ArchNode[]): string[] {
  const themes = new Set<string>();
  for (const n of layerNodes) {
    const lower = `${n.name} ${n.filePath}`.toLowerCase();
    if (lower.includes("canvas") || lower.includes("node") || lower.includes("layout")) {
      themes.add("interactive graph visualization");
    } else if (lower.includes("drawer") || lower.includes("inspector") || lower.includes("queue")) {
      themes.add("contextual inspection and review controls");
    } else if (lower.includes("setting")) {
      themes.add("provider configuration and health checks");
    } else if (lower.includes("http") || lower.includes("server")) {
      themes.add("local HTTP and live event streaming");
    } else if (lower.includes("mcp")) {
      themes.add("Model Context Protocol agent tools");
    } else if (lower.includes("cli") || lower.includes("extension")) {
      themes.add("command-line and IDE host integration");
    } else if (lower.includes("target") || lower.includes("resolver")) {
      themes.add("repository, branch, and pull request resolution");
    } else if (lower.includes("parser") || lower.includes("diff") || lower.includes("analyzer")) {
      themes.add("multi-language code structure and semantic diff analysis");
    } else if (lower.includes("improvement") || lower.includes("hotspot")) {
      themes.add("proactive architectural hotspot detection");
    } else if (lower.includes("agent") || lower.includes("ai-provider")) {
      themes.add("AI question answering and isolated worktree pull requests");
    } else if (lower.includes("forge") || lower.includes("github") || lower.includes("azdo")) {
      themes.add("GitHub and Azure DevOps pull request integration");
    } else if (lower.includes("fraud") || lower.includes("risk")) {
      themes.add("real-time fraud and risk validation");
    } else if (lower.includes("checkout") || lower.includes("payment") || lower.includes("billing")) {
      themes.add("checkout and payment processing");
    } else if (lower.includes("order") || lower.includes("invoice")) {
      themes.add("order lifecycle and invoice calculation");
    } else if (lower.includes("ledger") || lower.includes("sql") || lower.includes("repo")) {
      themes.add("durable ledger and database persistence");
    } else if (lower.includes("git")) {
      themes.add("non-destructive Git object and diff inspection");
    } else {
      const stem = cleanConceptStem(n.name);
      if (stem) {
        themes.add(`${stem.toLowerCase()} processing`);
      }
    }
  }
  return Array.from(themes).slice(0, 3);
}

function buildPlainEnglishStageDescription(
  bp: (typeof STAGE_BLUEPRINTS)[number],
  layerNodes: ArchNode[]
): string {
  if (bp.layer === "external") {
    const extLabels = layerNodes.map((n) => n.name.toLowerCase()).slice(0, 3);
    if (extLabels.length > 0) {
      return `Connects the application to ${extLabels.join(
        ", "
      )}, handling external network requests, persistence stores, and host runtime operations.`;
    }
  }

  const themes = inferCapabilityThemes(layerNodes);
  if (themes.length > 0) {
    const joinedThemes =
      themes.length === 1
        ? themes[0]
        : `${themes.slice(0, -1).join(", ")} and ${themes[themes.length - 1]}`;
    return `${bp.triggerClause}, focusing on ${joinedThemes} and ${bp.outcomeClause}.`;
  }

  return `${bp.triggerClause}, ${bp.outcomeClause}.`;
}

interface SubFlowBucketSpec {
  key: string;
  title: string;
  role: string;
  description: string;
}

function classifyNodeSubFlowBucket(
  stage: MainFlowStage,
  node: ArchNode
): SubFlowBucketSpec {
  const lower = `${node.name} ${node.filePath}`.toLowerCase();

  if (stage.layer === "presentation") {
    if (lower.includes("canvas") || lower.includes("node") || lower.includes("layout")) {
      return {
        key: "visual-canvas",
        title: "Interactive Flow & Graph Canvas",
        role: "Spatial Rendering & Semantic Zoom",
        description:
          "Computes non-overlapping layouts, routes directional flow arrows, and renders interactive cards across zoom levels."
      };
    }
    if (
      lower.includes("drawer") ||
      lower.includes("inspector") ||
      lower.includes("modal") ||
      lower.includes("sidebar") ||
      lower.includes("banner") ||
      lower.includes("bar")
    ) {
      return {
        key: "controls-drawers",
        title: "Navigation, Inspection & Review Panels",
        role: "Sidebar, Q&A & Change Controls",
        description:
          "Provides target switching, deep architectural Q&A, improvement review cards, and queued agent change controls."
      };
    }
    return {
      key: "client-state",
      title: "Workspace State & Live Event Sync",
      role: "Application Shell & Server Sync",
      description:
        "Coordinates application state, theme preferences, API calls, and live Server-Sent Events synchronization."
    };
  }

  if (stage.layer === "api") {
    if (lower.includes("http") || lower.includes("server")) {
      return {
        key: "http-sse",
        title: "HTTP API & Live Event Stream",
        role: "REST Endpoints & SSE Broadcast",
        description:
          "Serves the web interface, handles target and review API requests, and streams real-time graph updates to clients."
      };
    }
    if (lower.includes("mcp") || lower.includes("extension") || lower.includes("cli") || lower.includes("integration")) {
      return {
        key: "host-entrypoints",
        title: "CLI, Copilot Canvas & MCP Entrypoints",
        role: "Developer & Agent Host Bridges",
        description:
          "Connects command-line invocations, GitHub Copilot side-panel canvases, and MCP coding agents to the live engine."
      };
    }
    const stem = cleanConceptStem(node.name) || "Request";
    return {
      key: `api-${stem.toLowerCase()}`,
      title: `${stem} Request Handling`,
      role: "Endpoint Validation & Dispatch",
      description: `Accepts incoming ${stem.toLowerCase()} requests, validates inputs, and dispatches execution to application services.`
    };
  }

  if (stage.layer === "application") {
    if (lower.includes("parser") || lower.includes("diff") || lower.includes("analyzer")) {
      return {
        key: "code-diff-analysis",
        title: "Code Structure & Git Diff Analysis",
        role: "AST Extraction & Blast Radius",
        description:
          "Extracts classes, interfaces, and call edges across languages while mapping added, modified, and removed code changes."
      };
    }
    if (lower.includes("target") || lower.includes("resolver")) {
      return {
        key: "target-resolution",
        title: "Repository, Branch & PR Resolution",
        role: "Non-Destructive Ref Loader",
        description:
          "Resolves local checkouts, branch comparisons, and remote GitHub or Azure DevOps pull requests without altering working files."
      };
    }
    if (lower.includes("agent") || lower.includes("enricher")) {
      return {
        key: "agent-execution",
        title: "AI Insights & Worktree PR Automation",
        role: "Grounded Q&A & Autonomous Edits",
        description:
          "Answers deep architectural questions and applies queued code changes inside isolated Git worktrees to open pull requests."
      };
    }
    if (lower.includes("flow") || lower.includes("improvement") || lower.includes("engine")) {
      return {
        key: "flow-synthesis",
        title: "System Flow & Hotspot Orchestration",
        role: "Pipeline Synthesis & Quality Checks",
        description:
          "Synthesizes end-to-end system flows, detects architectural improvement hotspots, and coordinates live workspace refreshes."
      };
    }
    if (lower.includes("fraud") || lower.includes("risk") || lower.includes("valid")) {
      return {
        key: "risk-validation",
        title: "Risk & Policy Validation",
        role: "Pre-Execution Safety Checks",
        description:
          "Evaluates business rules and real-time risk signals before allowing downstream state mutations."
      };
    }
    const stem = cleanConceptStem(node.name) || "Core";
    return {
      key: `app-${stem.toLowerCase()}`,
      title: `${stem} Workflow Coordination`,
      role: "Business Process Orchestration",
      description: `Orchestrates ${stem.toLowerCase()} operations across domain policies and persistence boundaries.`
    };
  }

  if (stage.layer === "domain") {
    if (lower.includes("forge")) {
      return {
        key: "forge-clients",
        title: "GitHub & Azure DevOps Forge Clients",
        role: "Multi-Forge Auth & PR Operations",
        description:
          "Authenticates via environment tokens or Git credentials to inspect and create pull requests across GitHub and Azure DevOps."
      };
    }
    if (lower.includes("ai-provider") || lower.includes("setting") || lower.includes("provider")) {
      return {
        key: "ai-settings",
        title: "Pluggable AI Providers & Settings",
        role: "Model Routing & Configuration",
        description:
          "Manages pluggable AI backends, encrypted local settings, and structured multi-file edit plans."
      };
    }
    const stem = cleanConceptStem(node.name) || "Domain";
    return {
      key: `dom-${stem.toLowerCase()}`,
      title: `${stem} Domain Rules`,
      role: "Core Entities & Contracts",
      description: `Defines ${stem.toLowerCase()} domain rules, calculations, and shared service contracts.`
    };
  }

  if (stage.layer === "infrastructure") {
    if (lower.includes("git")) {
      return {
        key: "git-vcs",
        title: "Git Object & Diff Inspection",
        role: "Version Control Adapter",
        description:
          "Reads source trees directly from Git commits, branches, and pull request refs while parsing unified diffs."
      };
    }
    const stem = cleanConceptStem(node.name) || "Storage";
    return {
      key: `infra-${stem.toLowerCase()}`,
      title: `${stem} Persistence & Gateways`,
      role: "Repository & Storage Adapter",
      description: `Persists and retrieves ${stem.toLowerCase()} records across underlying database and storage systems.`
    };
  }

  if (stage.layer === "external") {
    return {
      key: `ext-${node.id}`,
      title: node.name,
      role: "External System Boundary",
      description: `External integration boundary for ${node.name.toLowerCase()} operations.`
    };
  }

  return {
    key: `stage-default-${stage.id}`,
    title: stage.title,
    role: stage.subtitle,
    description: stage.description
  };
}

function buildPlainEnglishEdgeVerb(bucketEdges: ArchEdge[]): string {
  if (bucketEdges.some((e) => e.kind === "layer_bypass")) {
    return "direct bypass";
  }
  if (bucketEdges.some((e) => e.kind === "external_io")) {
    return "external I/O";
  }
  if (bucketEdges.some((e) => e.isResolvedFromInterface)) {
    return "service call";
  }
  if (bucketEdges.some((e) => e.kind === "calls")) {
    return "invokes";
  }
  return "flows to";
}

export function synthesizeMainSystemFlow(
  repoName: string,
  nodes: ArchNode[],
  edges: ArchEdge[]
): {
  narrative: string;
  source: "deterministic" | "ai_enriched";
  stages: MainFlowStage[];
  edges: MainFlowEdge[];
  subFlows: SubFlowCluster[];
  subFlowEdges: SubFlowEdge[];
} {
  const nodesByLayer = new Map<ArchitectureLayer, ArchNode[]>();
  for (const node of nodes) {
    const list = nodesByLayer.get(node.layer) ?? [];
    list.push(node);
    nodesByLayer.set(node.layer, list);
  }

  const stages: MainFlowStage[] = [];
  const nodeToStageId = new Map<string, string>();

  let seq = 1;
  for (const bp of STAGE_BLUEPRINTS) {
    const layerNodes = nodesByLayer.get(bp.layer) ?? [];
    if (layerNodes.length === 0) {
      continue;
    }

    if (bp.layer === "shared" && stages.length >= 2) {
      const fallbackStage =
        stages.find((s) => s.layer === "domain") ??
        stages.find((s) => s.layer === "application") ??
        stages[stages.length - 1];
      if (fallbackStage) {
        for (const n of layerNodes) {
          n.stageId = fallbackStage.id;
          fallbackStage.nodeIds.push(n.id);
          nodeToStageId.set(n.id, fallbackStage.id);
        }
        fallbackStage.diffCounts.added += layerNodes.filter(
          (n) => n.diffStatus === "added"
        ).length;
        fallbackStage.diffCounts.modified += layerNodes.filter(
          (n) => n.diffStatus === "modified"
        ).length;
        fallbackStage.diffCounts.removed += layerNodes.filter(
          (n) => n.diffStatus === "removed"
        ).length;
        continue;
      }
    }

    const stageId = `stage:${bp.layer}`;
    const primaryFiles = Array.from(
      new Set(
        layerNodes
          .filter((n) => n.filePath !== "external")
          .map((n) => n.filePath)
      )
    ).slice(0, 6);

    const concreteFirst = [
      ...layerNodes.filter((n) => n.kind !== "interface"),
      ...layerNodes.filter((n) => n.kind === "interface")
    ];
    const entrySymbols = concreteFirst.slice(0, 5).map((n) => n.name);

    const diffCounts = {
      added: layerNodes.filter((n) => n.diffStatus === "added").length,
      modified: layerNodes.filter((n) => n.diffStatus === "modified").length,
      removed: layerNodes.filter((n) => n.diffStatus === "removed").length
    };

    for (const n of layerNodes) {
      n.stageId = stageId;
      nodeToStageId.set(n.id, stageId);
    }

    const dynamicTitle = buildDynamicStageTitle(bp.layer, concreteFirst);
    const description = buildPlainEnglishStageDescription(bp, concreteFirst);

    stages.push({
      id: stageId,
      order: seq++,
      title: dynamicTitle,
      subtitle: bp.subtitle,
      description,
      layer: bp.layer,
      nodeIds: layerNodes.map((n) => n.id),
      primaryFiles,
      entrySymbols,
      diffCounts,
      improvementIds: []
    });
  }

  // Synthesize Level-2 Sub-Flows inside each Macro Stage
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const subFlows: SubFlowCluster[] = [];
  const nodeToSubFlowId = new Map<string, string>();

  for (const stage of stages) {
    const stageNodes = stage.nodeIds
      .map((id) => nodeById.get(id))
      .filter((n): n is ArchNode => Boolean(n));

    const bucketMap = new Map<
      string,
      { spec: SubFlowBucketSpec; members: ArchNode[] }
    >();
    for (const node of stageNodes) {
      const spec = classifyNodeSubFlowBucket(stage, node);
      const existing = bucketMap.get(spec.key);
      if (existing) {
        existing.members.push(node);
      } else {
        bucketMap.set(spec.key, { spec, members: [node] });
      }
    }

    // Cap at max 4 cohesive sub-flows per stage so Level-2 stays super clean
    const bucketList = Array.from(bucketMap.values());
    while (bucketList.length > 4) {
      const overflow = bucketList.pop()!;
      bucketList[bucketList.length - 1].members.push(...overflow.members);
    }

    bucketList.forEach((bucket, idx) => {
      const sfId = `${stage.id}::sub:${bucket.spec.key}`;
      for (const m of bucket.members) {
        nodeToSubFlowId.set(m.id, sfId);
      }
      subFlows.push({
        id: sfId,
        stageId: stage.id,
        order: idx + 1,
        title: bucket.spec.title,
        role: bucket.spec.role,
        description: bucket.spec.description,
        nodeIds: bucket.members.map((m) => m.id),
        diffCounts: {
          added: bucket.members.filter((m) => m.diffStatus === "added").length,
          modified: bucket.members.filter((m) => m.diffStatus === "modified")
            .length,
          removed: bucket.members.filter((m) => m.diffStatus === "removed")
            .length
        },
        improvementIds: []
      });
    });
  }

  // Build SubFlowEdges from real ArchEdges
  const subFlowBuckets = new Map<
    string,
    { src: string; dst: string; underlying: ArchEdge[] }
  >();
  for (const edge of edges) {
    const sfSrc = nodeToSubFlowId.get(edge.source);
    const sfDst = nodeToSubFlowId.get(edge.target);
    if (!sfSrc || !sfDst || sfSrc === sfDst) continue;
    const key = `${sfSrc}=>${sfDst}`;
    const b = subFlowBuckets.get(key) ?? {
      src: sfSrc,
      dst: sfDst,
      underlying: []
    };
    b.underlying.push(edge);
    subFlowBuckets.set(key, b);
  }

  const subFlowEdges: SubFlowEdge[] = [];
  for (const [key, b] of subFlowBuckets.entries()) {
    let diffStatus: DiffStatus = "unchanged";
    if (b.underlying.some((e) => e.diffStatus === "added")) {
      diffStatus = "added";
    } else if (b.underlying.some((e) => e.diffStatus === "modified")) {
      diffStatus = "modified";
    } else if (b.underlying.every((e) => e.diffStatus === "removed")) {
      diffStatus = "removed";
    }
    subFlowEdges.push({
      id: `subedge:${key}`,
      sourceSubFlowId: b.src,
      targetSubFlowId: b.dst,
      label: buildPlainEnglishEdgeVerb(b.underlying),
      diffStatus
    });
  }

  // Build MainFlowEdges grounded in real cross-stage ArchEdges
  const stageEdgeBuckets = new Map<
    string,
    {
      sourceStageId: string;
      targetStageId: string;
      underlying: ArchEdge[];
    }
  >();

  for (const edge of edges) {
    const srcStage = nodeToStageId.get(edge.source);
    const dstStage = nodeToStageId.get(edge.target);
    if (!srcStage || !dstStage || srcStage === dstStage) {
      continue;
    }
    const key = `${srcStage}=>${dstStage}`;
    const bucket = stageEdgeBuckets.get(key) ?? {
      sourceStageId: srcStage,
      targetStageId: dstStage,
      underlying: []
    };
    bucket.underlying.push(edge);
    stageEdgeBuckets.set(key, bucket);
  }

  const flowEdges: MainFlowEdge[] = [];
  for (const [key, bucket] of stageEdgeBuckets.entries()) {
    let diffStatus: DiffStatus = "unchanged";
    if (bucket.underlying.some((e) => e.diffStatus === "added")) {
      diffStatus = "added";
    } else if (bucket.underlying.some((e) => e.diffStatus === "modified")) {
      diffStatus = "modified";
    } else if (bucket.underlying.every((e) => e.diffStatus === "removed")) {
      diffStatus = "removed";
    }

    flowEdges.push({
      id: `flowedge:${key}`,
      sourceStageId: bucket.sourceStageId,
      targetStageId: bucket.targetStageId,
      label: buildPlainEnglishEdgeVerb(bucket.underlying),
      diffStatus,
      underlyingEdgeIds: bucket.underlying.map((e) => e.id)
    });
  }

  if (flowEdges.length === 0 && stages.length > 1) {
    for (let i = 0; i < stages.length - 1; i++) {
      flowEdges.push({
        id: `flowedge:${stages[i].id}=>${stages[i + 1].id}`,
        sourceStageId: stages[i].id,
        targetStageId: stages[i + 1].id,
        label: "flows to",
        diffStatus: "unchanged",
        underlyingEdgeIds: []
      });
    }
  }

  const changedStages = stages.filter(
    (s) => s.diffCounts.added + s.diffCounts.modified + s.diffCounts.removed > 0
  );
  const firstTitle = stages[0]?.title.toLowerCase() ?? "entrypoints";
  const lastTitle =
    stages[stages.length - 1]?.title.toLowerCase() ?? "downstream systems";
  const diffSentence =
    changedStages.length > 0
      ? ` Active changes affect ${changedStages.length} flow stage${
          changedStages.length === 1 ? "" : "s"
        }, spanning ${changedStages
          .slice(0, 3)
          .map((s) => s.title.toLowerCase())
          .join(", ")}.`
      : " All stages currently match the baseline reference with zero uncommitted drift.";

  const narrative = `${repoName} processes end-to-end execution from ${firstTitle} through core orchestration and domain logic to ${lastTitle}.${diffSentence}`;

  // Attach recognizable External Dependency badges to every Stage & SubFlow that interacts with external services
  const collectExtBadgesForNodeIds = (
    memberIds: string[]
  ): ExternalDependencyBadgeInfo[] => {
    const memberSet = new Set(memberIds);
    const seenKinds = new Set<string>();
    const badges: ExternalDependencyBadgeInfo[] = [];

    const pushBadge = (extNode: ArchNode | undefined): void => {
      if (!extNode || extNode.kind !== "external" || !extNode.externalServiceKind) {
        return;
      }
      if (seenKinds.has(extNode.externalServiceKind)) return;
      seenKinds.add(extNode.externalServiceKind);
      badges.push({
        kind: extNode.externalServiceKind,
        label: extNode.name
      });
    };

    for (const id of memberIds) {
      pushBadge(nodeById.get(id));
    }
    for (const edge of edges) {
      if (edge.kind === "external_io" && memberSet.has(edge.source)) {
        pushBadge(nodeById.get(edge.target));
      }
    }
    return badges.slice(0, 4);
  };

  for (const stage of stages) {
    stage.externalDependencies = collectExtBadgesForNodeIds(stage.nodeIds);
  }
  for (const sf of subFlows) {
    sf.externalDependencies = collectExtBadgesForNodeIds(sf.nodeIds);
  }

  return {
    narrative,
    source: "deterministic",
    stages,
    edges: flowEdges,
    subFlows,
    subFlowEdges
  };
}
