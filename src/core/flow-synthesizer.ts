import { type Catalog, createTranslator, DEFAULT_LANGUAGE, type LanguageCode, type Translator } from "../i18n/index.js";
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

type FallbackCatalog = Catalog["fallback"];

/** Stage order; each stage's subtitle and description clauses come from the "fallback.stages" catalog. */
const STAGE_BLUEPRINTS: Array<{
  layer: ArchitectureLayer;
  order: number;
}> = [
  { layer: "presentation", order: 1 },
  { layer: "api", order: 2 },
  { layer: "application", order: 3 },
  { layer: "domain", order: 4 },
  { layer: "infrastructure", order: 5 },
  { layer: "shared", order: 6 },
  { layer: "external", order: 7 }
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
  layerNodes: ArchNode[],
  t: Translator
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
    if (extStems.length === 1) return t("fallback.stages.titles.externalOne", { name: extStems[0]! });
    if (extStems.length >= 2) {
      return t("fallback.stages.titles.externalMany", { names: extStems.slice(0, 2).join(" & ") });
    }
    return t("fallback.stages.titles.externalDefault");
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
    case "api":
    case "application":
    case "domain":
    case "infrastructure":
      return conceptPrefix
        ? t(`fallback.stages.titles.${layer}`, { concept: conceptPrefix })
        : t(`fallback.stages.titles.${layer}Default`);
    case "shared":
      return t("fallback.stages.titles.shared");
    default:
      return conceptPrefix || t("fallback.stages.titles.default");
  }
}

type CapabilityTheme = Exclude<keyof FallbackCatalog["stages"]["themes"], "stemProcessing">;

function inferCapabilityThemes(layerNodes: ArchNode[], t: Translator): string[] {
  const themes = new Set<string>();
  const add = (theme: CapabilityTheme): void => {
    themes.add(t(`fallback.stages.themes.${theme}`));
  };
  for (const n of layerNodes) {
    const lower = `${n.name} ${n.filePath}`.toLowerCase();
    if (lower.includes("canvas") || lower.includes("node") || lower.includes("layout")) {
      add("graphVisualization");
    } else if (lower.includes("drawer") || lower.includes("inspector") || lower.includes("queue")) {
      add("inspectionControls");
    } else if (lower.includes("setting")) {
      add("providerConfiguration");
    } else if (lower.includes("http") || lower.includes("server")) {
      add("httpStreaming");
    } else if (lower.includes("mcp")) {
      add("mcpTools");
    } else if (lower.includes("cli") || lower.includes("extension")) {
      add("hostIntegration");
    } else if (lower.includes("target") || lower.includes("resolver")) {
      add("targetResolution");
    } else if (lower.includes("parser") || lower.includes("diff") || lower.includes("analyzer")) {
      add("codeAnalysis");
    } else if (lower.includes("improvement") || lower.includes("hotspot")) {
      add("hotspotDetection");
    } else if (lower.includes("agent") || lower.includes("ai-provider")) {
      add("aiAutomation");
    } else if (lower.includes("forge") || lower.includes("github") || lower.includes("azdo")) {
      add("forgeIntegration");
    } else if (lower.includes("fraud") || lower.includes("risk")) {
      add("riskValidation");
    } else if (lower.includes("checkout") || lower.includes("payment") || lower.includes("billing")) {
      add("payments");
    } else if (lower.includes("order") || lower.includes("invoice")) {
      add("orders");
    } else if (lower.includes("ledger") || lower.includes("sql") || lower.includes("repo")) {
      add("ledger");
    } else if (lower.includes("git")) {
      add("gitInspection");
    } else {
      const stem = cleanConceptStem(n.name);
      if (stem) {
        themes.add(t("fallback.stages.themes.stemProcessing", { stem: stem.toLowerCase() }));
      }
    }
  }
  return Array.from(themes).slice(0, 3);
}

function buildPlainEnglishStageDescription(
  bp: (typeof STAGE_BLUEPRINTS)[number],
  layerNodes: ArchNode[],
  t: Translator
): string {
  if (bp.layer === "external") {
    const extLabels = layerNodes.map((n) => n.name.toLowerCase()).slice(0, 3);
    if (extLabels.length > 0) {
      return t("fallback.stages.externalDescription", { systems: extLabels.join(", ") });
    }
  }

  const trigger = t(`fallback.stages.blueprints.${bp.layer}.trigger`);
  const outcome = t(`fallback.stages.blueprints.${bp.layer}.outcome`);
  const themes = inferCapabilityThemes(layerNodes, t);
  if (themes.length > 0) {
    return t("fallback.stages.description", { trigger, themes: t.formatList(themes), outcome });
  }

  return t("fallback.stages.descriptionPlain", { trigger, outcome });
}

interface SubFlowBucketSpec {
  key: string;
  title: string;
  role: string;
  description: string;
}

type SubFlowBucketKey = Exclude<keyof FallbackCatalog["stages"]["subFlows"], "external">;

function classifyNodeSubFlowBucket(
  stage: MainFlowStage,
  node: ArchNode,
  t: Translator
): SubFlowBucketSpec {
  const lower = `${node.name} ${node.filePath}`.toLowerCase();
  /** A bucket's words come from the catalog; its key stays the same in every language. */
  const bucket = (key: string, entry: SubFlowBucketKey, stem?: string): SubFlowBucketSpec => {
    const params = stem ? { stem, stemLower: stem.toLowerCase() } : undefined;
    return {
      key,
      title: t(`fallback.stages.subFlows.${entry}.title`, params),
      role: t(`fallback.stages.subFlows.${entry}.role`, params),
      description: t(`fallback.stages.subFlows.${entry}.description`, params)
    };
  };
  /** The node's concept stem, or a catalog default when its name has none; the key uses the English stem. */
  const stemOf = (fallbackKey: "request" | "core" | "domain" | "storage", keyFallback: string) => {
    const stem = cleanConceptStem(node.name);
    return {
      key: (stem || keyFallback).toLowerCase(),
      display: stem || t(`fallback.stages.defaultStems.${fallbackKey}`)
    };
  };

  if (stage.layer === "presentation") {
    if (lower.includes("canvas") || lower.includes("node") || lower.includes("layout")) {
      return bucket("visual-canvas", "visualCanvas");
    }
    if (
      lower.includes("drawer") ||
      lower.includes("inspector") ||
      lower.includes("modal") ||
      lower.includes("sidebar") ||
      lower.includes("banner") ||
      lower.includes("bar")
    ) {
      return bucket("controls-drawers", "controlsDrawers");
    }
    return bucket("client-state", "clientState");
  }

  if (stage.layer === "api") {
    if (lower.includes("http") || lower.includes("server")) {
      return bucket("http-sse", "httpSse");
    }
    if (lower.includes("mcp") || lower.includes("extension") || lower.includes("cli") || lower.includes("integration")) {
      return bucket("host-entrypoints", "hostEntrypoints");
    }
    const stem = stemOf("request", "Request");
    return bucket(`api-${stem.key}`, "apiStem", stem.display);
  }

  if (stage.layer === "application") {
    if (lower.includes("parser") || lower.includes("diff") || lower.includes("analyzer")) {
      return bucket("code-diff-analysis", "codeDiffAnalysis");
    }
    if (lower.includes("target") || lower.includes("resolver")) {
      return bucket("target-resolution", "targetResolution");
    }
    if (lower.includes("agent") || lower.includes("enricher")) {
      return bucket("agent-execution", "agentExecution");
    }
    if (lower.includes("flow") || lower.includes("improvement") || lower.includes("engine")) {
      return bucket("flow-synthesis", "flowSynthesis");
    }
    if (lower.includes("fraud") || lower.includes("risk") || lower.includes("valid")) {
      return bucket("risk-validation", "riskValidation");
    }
    const stem = stemOf("core", "Core");
    return bucket(`app-${stem.key}`, "appStem", stem.display);
  }

  if (stage.layer === "domain") {
    if (lower.includes("forge")) {
      return bucket("forge-clients", "forgeClients");
    }
    if (lower.includes("ai-provider") || lower.includes("setting") || lower.includes("provider")) {
      return bucket("ai-settings", "aiSettings");
    }
    const stem = stemOf("domain", "Domain");
    return bucket(`dom-${stem.key}`, "domainStem", stem.display);
  }

  if (stage.layer === "infrastructure") {
    if (lower.includes("git")) {
      return bucket("git-vcs", "gitVcs");
    }
    const stem = stemOf("storage", "Storage");
    return bucket(`infra-${stem.key}`, "infraStem", stem.display);
  }

  if (stage.layer === "external") {
    return {
      key: `ext-${node.id}`,
      title: node.name,
      role: t("fallback.stages.subFlows.external.role"),
      description: t("fallback.stages.subFlows.external.description", { nameLower: node.name.toLowerCase() })
    };
  }

  return {
    key: `stage-default-${stage.id}`,
    title: stage.title,
    role: stage.subtitle,
    description: stage.description
  };
}

function buildPlainEnglishEdgeVerb(bucketEdges: ArchEdge[], t: Translator): string {
  if (bucketEdges.some((e) => e.kind === "layer_bypass")) {
    return t("fallback.stages.edges.directBypass");
  }
  if (bucketEdges.some((e) => e.kind === "external_io")) {
    return t("fallback.stages.edges.externalIo");
  }
  if (bucketEdges.some((e) => e.isResolvedFromInterface)) {
    return t("fallback.stages.edges.serviceCall");
  }
  if (bucketEdges.some((e) => e.kind === "calls")) {
    return t("fallback.stages.edges.invokes");
  }
  return t("fallback.stages.edges.flowsTo");
}

export function synthesizeMainSystemFlow(
  repoName: string,
  nodes: ArchNode[],
  edges: ArchEdge[],
  language: LanguageCode = DEFAULT_LANGUAGE
): {
  narrative: string;
  source: "deterministic" | "ai_enriched";
  stages: MainFlowStage[];
  edges: MainFlowEdge[];
  subFlows: SubFlowCluster[];
  subFlowEdges: SubFlowEdge[];
} {
  const t = createTranslator(language);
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

    const dynamicTitle = buildDynamicStageTitle(bp.layer, concreteFirst, t);
    const description = buildPlainEnglishStageDescription(bp, concreteFirst, t);

    stages.push({
      id: stageId,
      order: seq++,
      title: dynamicTitle,
      subtitle: t(`fallback.stages.blueprints.${bp.layer}.subtitle`),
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
      const spec = classifyNodeSubFlowBucket(stage, node, t);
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
      label: buildPlainEnglishEdgeVerb(b.underlying, t),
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
      label: buildPlainEnglishEdgeVerb(bucket.underlying, t),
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
        label: t("fallback.stages.edges.flowsTo"),
        diffStatus: "unchanged",
        underlyingEdgeIds: []
      });
    }
  }

  const changedStages = stages.filter(
    (s) => s.diffCounts.added + s.diffCounts.modified + s.diffCounts.removed > 0
  );
  const cleanStageSample = t.formatList(
    stages.slice(0, 2).map((s) => s.subtitle.toLowerCase())
  );
  const narrativeParams = {
    repo: repoName,
    stages: cleanStageSample || t("fallback.system.coreWorkflows")
  };
  const narrative =
    changedStages.length > 0
      ? t("fallback.system.narrativeChanged", { ...narrativeParams, count: changedStages.length })
      : t("fallback.system.narrative", narrativeParams);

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
