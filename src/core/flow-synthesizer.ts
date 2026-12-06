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
  defaultTitle: string;
  defaultSubtitle: string;
  rolePhrase: string;
}> = [
  {
    layer: "presentation",
    order: 1,
    defaultTitle: "Interactive UI & Visual Experience",
    defaultSubtitle: "Presentation & User Surfaces",
    rolePhrase: "renders the user interface, visual graph views, and interactive controls"
  },
  {
    layer: "api",
    order: 2,
    defaultTitle: "Entrypoints, API & Host Integrations",
    defaultSubtitle: "CLI, HTTP/SSE, MCP & Copilot Canvas",
    rolePhrase: "accepts user, CLI, HTTP/SSE, MCP, and Copilot Canvas requests and routes commands"
  },
  {
    layer: "application",
    order: 3,
    defaultTitle: "Core Orchestration & Analysis Pipeline",
    defaultSubtitle: "Application Services & Engines",
    rolePhrase: "coordinates structural code extraction, diff synthesis, flow modeling, and agent execution"
  },
  {
    layer: "domain",
    order: 4,
    defaultTitle: "Domain Models & Business Rules",
    defaultSubtitle: "Core Entities & Contracts",
    rolePhrase: "encapsulates core domain models, invariants, and business logic"
  },
  {
    layer: "infrastructure",
    order: 5,
    defaultTitle: "Persistence, Git & Infrastructure",
    defaultSubtitle: "Repositories, VCS & Gateways",
    rolePhrase: "manages Git refs/worktrees, persistence, and low-level system adapters"
  },
  {
    layer: "shared",
    order: 6,
    defaultTitle: "Shared Contracts & Utilities",
    defaultSubtitle: "Cross-Cutting Schemas & Helpers",
    rolePhrase: "provides shared data schemas, contracts, and foundational utilities"
  },
  {
    layer: "external",
    order: 7,
    defaultTitle: "External Runtimes & Systems",
    defaultSubtitle: "Git, GitHub, AI Agents & External I/O",
    rolePhrase: "interfaces with external runtimes, Git/GitHub CLIs, databases, and network APIs"
  }
];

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

    // Keep `shared` folded out of the main linear spine if there are already >=3 active flow stages
    // and no diffs/improvements exist in `shared`, unless `shared` is one of few layers.
    const hasChangesInLayer = layerNodes.some((n) => n.diffStatus !== "unchanged");
    if (
      bp.layer === "shared" &&
      stages.length >= 3 &&
      !hasChangesInLayer &&
      nodes.length > 8
    ) {
      // Attach shared nodes to nearest application/domain stage so clicking still drills down cleanly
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

    const entrySymbols = layerNodes.slice(0, 5).map((n) => n.name);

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
        layerNodes
          .flatMap((n) => n.methods.map((m) => m.name))
          .filter((m) => m !== "entrypoint" && !m.startsWith("_"))
      )
    )
      .slice(0, 4)
      .map((m) => `${m}()`);

    const opsClause =
      keyOperations.length > 0
        ? ` Key operations: ${keyOperations.join(", ")}.`
        : "";
    const description = `${topNames} ${bp.rolePhrase}.${opsClause}`;

    stages.push({
      id: stageId,
      order: seq++,
      title: bp.defaultTitle,
      subtitle: bp.defaultSubtitle,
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
