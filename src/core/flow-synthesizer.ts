import type {
  ArchitectureLayer,
  ArchEdge,
  ArchNode,
  DiffStatus,
  MainFlowEdge,
  MainFlowStage
} from "./types.js";

const STAGE_BLUEPRINTS: Array<{
  layer: ArchitectureLayer;
  order: number;
  subtitle: string;
  actionPhrase: string;
}> = [
  {
    layer: "presentation",
    order: 1,
    subtitle: "User Interface & Interactive Views",
    actionPhrase: "renders interactive views, visual state, and user-driven actions"
  },
  {
    layer: "api",
    order: 2,
    subtitle: "Request Ingress & Command Routing",
    actionPhrase: "receives incoming requests, validates inputs, and dispatches handlers"
  },
  {
    layer: "application",
    order: 3,
    subtitle: "Core Workflows & Business Services",
    actionPhrase: "orchestrates business workflows, analysis rules, and cross-component coordination"
  },
  {
    layer: "domain",
    order: 4,
    subtitle: "Domain Entities & Business Rules",
    actionPhrase: "enforces core domain models, policies, and state invariants"
  },
  {
    layer: "infrastructure",
    order: 5,
    subtitle: "Data Persistence & System Adapters",
    actionPhrase: "manages persistence stores, repositories, and low-level system adapters"
  },
  {
    layer: "shared",
    order: 6,
    subtitle: "Shared Contracts & Helpers",
    actionPhrase: "defines shared data schemas, contracts, and cross-cutting utilities"
  },
  {
    layer: "external",
    order: 7,
    subtitle: "External Systems & I/O Boundaries",
    actionPhrase: "communicates with external APIs, databases, and runtime boundaries"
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
  pr: "PR",
  ai: "AI",
  ast: "AST",
  io: "I/O",
  git: "Git",
  azdo: "Azure DevOps"
};

function cleanConceptStem(rawName: string): string {
  if (rawName.includes("/index")) {
    rawName = rawName.replace(/\/index$/, "");
  }
  const stripped = rawName
    .replace(/^I([A-Z])/, "$1")
    .replace(
      /(?:Controller|Endpoint|Router|Page|View|Canvas|Drawer|Modal|Banner|Bar|Node|Service|Orchestrator|Engine|Synthesizer|Resolver|Repository|Store|Provider|Adapter|Client|Gateway|Helper|Utils|Manager|Bridge)$/i,
      ""
    )
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();

  const base = stripped.length >= 2 ? stripped : rawName.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return base
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => {
      const lower = w.toLowerCase();
      if (ACRONYM_MAP[lower]) return ACRONYM_MAP[lower];
      return w.charAt(0).toUpperCase() + w.slice(1);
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
    if (extStems.length === 1) return `${extStems[0]} Integration`;
    if (extStems.length >= 2) {
      return `${extStems.slice(0, 2).join(" & ")} Integrations`;
    }
    return "External System Integrations";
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
      return conceptPrefix ? `${conceptPrefix} UI & Views` : "Interactive UI & Views";
    case "api":
      return conceptPrefix ? `${conceptPrefix} API & Ingress` : "API & Request Ingress";
    case "application":
      return conceptPrefix
        ? `${conceptPrefix} Orchestration`
        : "Core Workflow Orchestration";
    case "domain":
      return conceptPrefix ? `${conceptPrefix} Domain Model` : "Core Domain Model";
    case "infrastructure":
      return conceptPrefix
        ? `${conceptPrefix} Persistence & Adapters`
        : "Persistence & Infrastructure";
    case "shared":
      return "Shared Contracts & Schemas";
    default:
      return conceptPrefix || "System Stage";
  }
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

    // Fold pure `shared` contracts/types into the nearest domain/application stage whenever
    // at least 2 real flow stages exist, eliminating cross-stage type-import spaghetti!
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

    const topNames = entrySymbols.slice(0, 3).join(", ");
    const keyOperations = Array.from(
      new Set(
        concreteFirst
          .flatMap((n) => n.methods.map((m) => m.name))
          .filter((m) => m !== "entrypoint" && !m.startsWith("_"))
      )
    )
      .slice(0, 3)
      .map((m) => `${m}()`);

    const opsClause =
      keyOperations.length > 0
        ? ` Key methods: ${keyOperations.join(", ")}.`
        : "";
    const description = `${topNames} ${bp.actionPhrase}.${opsClause}`;
    const dynamicTitle = buildDynamicStageTitle(bp.layer, concreteFirst);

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

    const sampleLabels = Array.from(
      new Set(
        bucket.underlying
          .map((e) => e.label)
          .filter((l): l is string => Boolean(l && l !== "imports"))
      )
    ).slice(0, 2);

    const label =
      sampleLabels.length > 0
        ? `${sampleLabels.join(", ")}${
            bucket.underlying.length > sampleLabels.length
              ? ` (+${bucket.underlying.length - sampleLabels.length})`
              : ""
          }`
        : `${bucket.underlying.length} dependency link${
            bucket.underlying.length === 1 ? "" : "s"
          }`;

    flowEdges.push({
      id: `flowedge:${key}`,
      sourceStageId: bucket.sourceStageId,
      targetStageId: bucket.targetStageId,
      label,
      diffStatus,
      underlyingEdgeIds: bucket.underlying.map((e) => e.id)
    });
  }

  // If disconnected stages exist in a tiny repo without explicit call edges, connect sequential stages cleanly
  if (flowEdges.length === 0 && stages.length > 1) {
    for (let i = 0; i < stages.length - 1; i++) {
      flowEdges.push({
        id: `flowedge:${stages[i].id}=>${stages[i + 1].id}`,
        sourceStageId: stages[i].id,
        targetStageId: stages[i + 1].id,
        label: "pipeline flow",
        diffStatus: "unchanged",
        underlyingEdgeIds: []
      });
    }
  }

  const stageSummaryNames = stages.map((s) => s.title).join(" → ");
  const changedStages = stages.filter(
    (s) => s.diffCounts.added + s.diffCounts.modified + s.diffCounts.removed > 0
  );
  const diffSentence =
    changedStages.length > 0
      ? ` Active changes touch ${changedStages.length} stage${
          changedStages.length === 1 ? "" : "s"
        } (${changedStages.map((s) => s.title).join(", ")}).`
      : " Working tree matches the baseline reference.";

  const narrative = `${repoName} flows across ${stages.length} architectural stage${
    stages.length === 1 ? "" : "s"
  }: ${stageSummaryNames}.${diffSentence}`;

  return {
    narrative,
    source: "deterministic",
    stages,
    edges: flowEdges
  };
}
