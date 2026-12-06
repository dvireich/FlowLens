import type { ParsedFileResult } from "./analyzer/polyglot-parser.js";
import type {
  ArchEdge,
  ArchNode,
  ImprovementRecommendation,
  MainFlowStage
} from "./types.js";

export function detectImprovements(
  nodes: ArchNode[],
  edges: ArchEdge[],
  stages: MainFlowStage[],
  parsedFiles: ParsedFileResult[],
  allFilePaths: string[]
): ImprovementRecommendation[] {
  const recommendations: ImprovementRecommendation[] = [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const attachImprovement = (rec: ImprovementRecommendation): void => {
    const affectedStageIds = new Set<string>();
    for (const nid of rec.affectedNodeIds) {
      const node = nodeById.get(nid);
      if (node) {
        if (!node.improvementIds.includes(rec.id)) {
          node.improvementIds.push(rec.id);
        }
        if (node.stageId) {
          affectedStageIds.add(node.stageId);
        }
      }
    }
    rec.affectedStageIds = Array.from(affectedStageIds);
    for (const stage of stages) {
      if (affectedStageIds.has(stage.id) && !stage.improvementIds.includes(rec.id)) {
        stage.improvementIds.push(rec.id);
      }
    }
    recommendations.push(rec);
  };

  // 1. Layer Bypass Detection (Presentation / API directly invoking concrete Infrastructure / Repository)
  const seenBypassCallers = new Set<string>();
  for (const edge of edges) {
    if (edge.kind !== "layer_bypass") {
      continue;
    }
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || dst.kind === "interface") continue;

    const conceptKey = `${src.id}=>${dst.name.replace(/^I([A-Z])/, "$1")}`;
    if (seenBypassCallers.has(conceptKey)) continue;
    seenBypassCallers.add(conceptKey);

    const id = `imp:bypass:${src.name}->${dst.name}`;
    if (recommendations.some((r) => r.id === id)) continue;

    attachImprovement({
      id,
      title: `Decouple ${src.name} from direct ${dst.name} access`,
      severity: "high",
      category: "layer_bypass",
      whatToChange: `Route ${src.name} (${src.layer} layer) through an application service or interface instead of calling ${dst.name} (${dst.layer} layer) directly via ${edge.label ?? "direct call"}.`,
      whyItMatters:
        "Direct entrypoint-to-infrastructure coupling bypasses domain validation, duplicates orchestration rules across entrypoints, and makes unit testing harder.",
      affectedNodeIds: [src.id, dst.id],
      affectedStageIds: [],
      affectedFiles: Array.from(new Set([src.filePath, dst.filePath])),
      suggestedPrompt: `Refactor ${src.name} in ${src.filePath} so it delegates ${
        edge.label ?? "infrastructure operations"
      } through the application/service layer instead of calling ${dst.name} (${dst.filePath}) directly. Preserve existing behavior and add or update tests.`,
      source: "static"
    });
  }

  // 2. Bidirectional / Cyclic Component Dependency Detection (A -> B and B -> A)
  const directedPairs = new Map<string, ArchEdge>();
  for (const edge of edges) {
    if (edge.diffStatus === "removed") continue;
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || src.kind === "external" || dst.kind === "external") {
      continue;
    }
    if (edge.kind === "implements") continue;
    directedPairs.set(`${src.id}=>${dst.id}`, edge);
  }

  const reportedCycles = new Set<string>();
  for (const [pairKey] of directedPairs.entries()) {
    const [aId, bId] = pairKey.split("=>");
    if (directedPairs.has(`${bId}=>${aId}`)) {
      const canonical = [aId, bId].sort().join("<->");
      if (reportedCycles.has(canonical)) continue;
      reportedCycles.add(canonical);

      const nodeA = nodeById.get(aId)!;
      const nodeB = nodeById.get(bId)!;
      attachImprovement({
        id: `imp:cycle:${nodeA.name}-${nodeB.name}`,
        title: `Break circular dependency between ${nodeA.name} and ${nodeB.name}`,
        severity: "high",
        category: "circular_dependency",
        whatToChange: `Extract the shared contract or callback shared by ${nodeA.name} and ${nodeB.name} into a dedicated interface or domain event so dependency flow becomes one-way.`,
        whyItMatters:
          "Mutual dependencies create tight ripple effects during AI-assisted edits, complicate initialization order, and prevent isolated module testing.",
        affectedNodeIds: [nodeA.id, nodeB.id],
        affectedStageIds: [],
        affectedFiles: Array.from(new Set([nodeA.filePath, nodeB.filePath])),
        suggestedPrompt: `Break the circular dependency between ${nodeA.name} (${nodeA.filePath}) and ${nodeB.name} (${nodeB.filePath}) by extracting shared contracts or inverting one direction cleanly.`,
        source: "static"
      });
    }
  }

  // 3. Unhandled External I/O Boundary Detection
  const unhandledByNode = new Map<string, { label: string; method?: string }>();
  for (const pf of parsedFiles) {
    for (const ext of pf.externalCalls) {
      if (!ext.hasTryCatch && !unhandledByNode.has(ext.sourceNodeId)) {
        unhandledByNode.set(ext.sourceNodeId, {
          label: ext.externalLabel,
          method: ext.sourceMethodName
        });
      }
    }
  }
  for (const [nid, info] of Array.from(unhandledByNode.entries()).slice(0, 2)) {
    const node = nodeById.get(nid);
    if (!node || node.diffStatus === "removed") continue;
    attachImprovement({
      id: `imp:io:${node.name}`,
      title: `Guard external I/O boundary in ${node.name}`,
      severity: "medium",
      category: "unhandled_external_io",
      whatToChange: `Add structured error handling, timeout/cancellation awareness, and actionable failure context around ${info.label} calls${
        info.method ? ` in ${info.method}()` : ""
      }.`,
      whyItMatters:
        "Unguarded external I/O boundaries propagate raw network, CLI, or storage exceptions up the call stack without diagnostic context.",
      affectedNodeIds: [node.id],
      affectedStageIds: [],
      affectedFiles: [node.filePath],
      suggestedPrompt: `Add structured error handling and clear diagnostic failure messages around external ${info.label} calls in ${node.name} (${node.filePath}).`,
      source: "static"
    });
  }

  // 4. High Fan-Out / God Component Hotspot Detection (curated top architectural hotspots)
  const outboundTargetsByNode = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (edge.diffStatus === "removed") continue;
    const set = outboundTargetsByNode.get(edge.source) ?? new Set<string>();
    set.add(edge.target);
    outboundTargetsByNode.set(edge.source, set);
  }

  const complexityCandidates = nodes
    .filter((node) => node.kind !== "external" && node.diffStatus !== "removed")
    .map((node) => {
      const fanOut = outboundTargetsByNode.get(node.id)?.size ?? 0;
      const lineSpan = node.endLine - node.startLine + 1;
      const score = fanOut * 80 + node.methods.length * 25 + lineSpan;
      return { node, fanOut, lineSpan, score };
    })
    .filter(
      ({ fanOut, node, lineSpan }) =>
        fanOut >= 7 || node.methods.length >= 15 || lineSpan >= 750
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  for (const { node, fanOut, lineSpan } of complexityCandidates) {
    attachImprovement({
      id: `imp:complexity:${node.name}`,
      title: `Split responsibilities in hotspot ${node.name}`,
      severity: fanOut >= 8 || lineSpan >= 950 ? "high" : "medium",
      category: "god_component",
      whatToChange: `Extract cohesive sub-responsibilities from ${node.name} (${lineSpan} lines, ${node.methods.length} methods, ${fanOut} outbound dependencies) into focused collaborator modules.`,
      whyItMatters:
        "Concentrating too many responsibilities in one component increases merge conflicts, cognitive load during code review, and blast radius on every change.",
      affectedNodeIds: [node.id],
      affectedStageIds: [],
      affectedFiles: [node.filePath],
      suggestedPrompt: `Refactor ${node.name} in ${node.filePath} by extracting cohesive helper/collaborator modules so each unit has a single clear responsibility while keeping public behavior unchanged.`,
      source: "static"
    });
  }

  // 5. Changed Core Component Without Corresponding Tests (Opportunity)
  const hasAnyTestFiles = allFilePaths.some((p) =>
    /(?:test|spec)\.[A-Za-z0-9]+$/i.test(p) || p.toLowerCase().includes("test")
  );
  const changedCoreNodes = nodes.filter(
    (n) =>
      (n.diffStatus === "added" || n.diffStatus === "modified") &&
      (n.layer === "application" || n.layer === "domain" || n.layer === "api") &&
      !/test|spec/i.test(n.filePath)
  );
  if (changedCoreNodes.length > 0 && !hasAnyTestFiles) {
    const topChanged = changedCoreNodes.slice(0, 3);
    attachImprovement({
      id: "imp:tests:changed-flow",
      title: `Add behavioral tests covering modified ${topChanged.map((n) => n.name).join(", ")}`,
      severity: "opportunity",
      category: "missing_tests",
      whatToChange: `Create focused automated tests exercising the primary scenarios and failure edge cases of ${topChanged
        .map((n) => n.name)
        .join(", ")}.`,
      whyItMatters:
        "Automated behavioral contracts catch regressions immediately when AI coding agents iterate on these components.",
      affectedNodeIds: topChanged.map((n) => n.id),
      affectedStageIds: [],
      affectedFiles: Array.from(new Set(topChanged.map((n) => n.filePath))),
      suggestedPrompt: `Add focused automated behavioral tests covering ${topChanged
        .map((n) => `${n.name} (${n.filePath})`)
        .join(", ")}, including happy path and failure edge cases.`,
      source: "static"
    });
  }

  return recommendations;
}
