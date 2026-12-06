import path from "node:path";
import type { FileDiffRecord } from "../git-utils.js";
import { computeGitDiffRecords, readSourceTree } from "../git-utils.js";
import type { ArchEdge, ArchNode, DiffStatus, ResolvedTarget } from "../types.js";
import { type ParsedFileResult, parseSourceFile } from "./polyglot-parser.js";

export interface AnalyzedGraphResult {
  totalFiles: number;
  nodes: ArchNode[];
  edges: ArchEdge[];
  allFilePaths: string[];
}

function hasAnyLineInRange(
  linesSet: Set<number>,
  startLine: number,
  endLine: number
): boolean {
  for (let ln = startLine; ln <= endLine; ln++) {
    if (linesSet.has(ln)) {
      return true;
    }
  }
  return false;
}

function buildIntentEdgeLabel(
  srcNode: ArchNode,
  targetNode: ArchNode,
  kind: ArchEdge["kind"]
): string {
  if (kind === "layer_bypass") {
    return "Direct layer bypass";
  }
  if (kind === "implements") {
    return "Fulfills contract";
  }
  if (kind === "external_io") {
    switch (targetNode.externalServiceKind) {
      case "azure-eventhub":
        return "Event stream";
      case "service-bus":
        return "Queue message";
      case "blob-storage":
        return "Blob storage I/O";
      case "sql-database":
        return "SQL read / write";
      case "kusto":
        return "Analytics query";
      case "cosmos-nosql":
        return "Document store";
      case "redis-cache":
        return "Cache lookup";
      case "key-vault":
        return "Secret lookup";
      case "ai-provider":
        return "Model inference";
      case "github":
      case "azure-devops":
        return "PR & repo API";
      case "git-vcs":
        return "Git ref inspection";
      case "filesystem":
        return "Disk storage";
      default:
        return "External call";
    }
  }
  if (srcNode.layer === "presentation" && targetNode.layer === "api") {
    return "User action";
  }
  if (srcNode.layer === "api" && targetNode.layer === "application") {
    return "Dispatches workflow";
  }
  if (targetNode.layer === "domain") {
    return "Applies domain rules";
  }
  if (targetNode.layer === "infrastructure") {
    return "Persists records";
  }
  return "Delegates flow";
}

function resolveImportToFilePath(
  fromFile: string,
  importSpec: string,
  knownFiles: Set<string>,
  language?: string
): string | null {
  if (importSpec.startsWith(".")) {
    const fromDir = path.posix.dirname(fromFile);
    const rawTarget = path.posix
      .normalize(path.posix.join(fromDir, importSpec))
      .replace(/\.(?:js|mjs|cjs)$/, "");

    const candidates = [
      rawTarget,
      `${rawTarget}.ts`,
      `${rawTarget}.tsx`,
      `${rawTarget}.js`,
      `${rawTarget}.jsx`,
      `${rawTarget}.mjs`,
      `${rawTarget}.py`,
      `${rawTarget}/index.ts`,
      `${rawTarget}/index.tsx`,
      `${rawTarget}/index.js`,
      `${rawTarget}/__init__.py`
    ];
    for (const c of candidates) {
      if (knownFiles.has(c)) {
        return c;
      }
    }
    return null;
  }

  if (language === "python") {
    const pyPath = importSpec.replace(/\./g, "/");
    const pyCandidates = [
      `${pyPath}.py`,
      `src/${pyPath}.py`,
      `${pyPath}/__init__.py`
    ];
    for (const c of pyCandidates) {
      if (knownFiles.has(c)) {
        return c;
      }
    }
  }

  return null;
}

function buildGraphFromParsedFiles(
  parsedFiles: ParsedFileResult[]
): { nodes: ArchNode[]; edges: ArchEdge[] } {
  const nodes: ArchNode[] = [];
  const nodeById = new Map<string, ArchNode>();
  const nodesByName = new Map<string, ArchNode[]>();
  const nodesByMethodName = new Map<string, ArchNode[]>();
  const nodesByFile = new Map<string, ArchNode[]>();
  const knownFiles = new Set<string>();

  for (const pf of parsedFiles) {
    knownFiles.add(pf.filePath);
    nodesByFile.set(pf.filePath, pf.nodes);
    for (const node of pf.nodes) {
      nodes.push(node);
      nodeById.set(node.id, node);

      const byName = nodesByName.get(node.name) ?? [];
      byName.push(node);
      nodesByName.set(node.name, byName);

      for (const method of node.methods) {
        const byMethod = nodesByMethodName.get(method.name) ?? [];
        byMethod.push(node);
        nodesByMethodName.set(method.name, byMethod);
      }
    }
  }

  // Map Interface -> Concrete Implementation(s) from both `implements` / `:` AND explicit DI registrations
  const interfaceToImpls = new Map<string, ArchNode[]>();

  for (const node of nodes) {
    for (const ifaceName of node.implementsInterfaces) {
      const ifaceNodes = nodesByName.get(ifaceName) ?? [];
      for (const ifaceNode of ifaceNodes) {
        if (ifaceNode.kind === "interface" || ifaceName.startsWith("I")) {
          const list = interfaceToImpls.get(ifaceNode.id) ?? [];
          if (!list.some((n) => n.id === node.id)) {
            list.push(node);
          }
          interfaceToImpls.set(ifaceNode.id, list);
        }
      }
    }
  }

  for (const pf of parsedFiles) {
    for (const reg of pf.diRegistrations) {
      const ifaceNodes = nodesByName.get(reg.interfaceName) ?? [];
      const implNodes = nodesByName.get(reg.implementationName) ?? [];
      for (const ifaceNode of ifaceNodes) {
        const list = interfaceToImpls.get(ifaceNode.id) ?? [];
        for (const impl of implNodes) {
          if (!list.some((n) => n.id === impl.id)) {
            list.push(impl);
          }
        }
        interfaceToImpls.set(ifaceNode.id, list);
      }
    }
  }

  const edgeMap = new Map<string, ArchEdge>();
  const externalNodesMap = new Map<string, ArchNode>();

  const addEdge = (edge: ArchEdge): void => {
    if (edge.source === edge.target) {
      return;
    }
    if (!edgeMap.has(edge.id)) {
      edgeMap.set(edge.id, edge);
    }
  };

  // Add implements edges
  for (const [ifaceId, impls] of interfaceToImpls.entries()) {
    for (const impl of impls) {
      addEdge({
        id: `impl::${impl.id}->${ifaceId}`,
        source: impl.id,
        target: ifaceId,
        kind: "implements",
        label: "implements",
        diffStatus: "unchanged"
      });
    }
  }

  // Precompute direct + 1-hop barrel imports per file
  const directImportsByFile = new Map<string, Set<string>>();
  for (const pf of parsedFiles) {
    const set = new Set<string>();
    for (const imp of pf.imports) {
      const resolved = resolveImportToFilePath(
        pf.filePath,
        imp,
        knownFiles,
        pf.language
      );
      if (resolved) {
        set.add(resolved);
      }
    }
    directImportsByFile.set(pf.filePath, set);
  }

  // Add method call, DI injection, import, and external I/O edges
  for (const pf of parsedFiles) {
    // Module import relationships (direct + 1-hop re-export barrel files)
    const sourceFileNodes = pf.nodes;
    const directImported = directImportsByFile.get(pf.filePath) ?? new Set<string>();
    const importedFileSet = new Set<string>(directImported);
    for (const impFile of directImported) {
      if (/\/(?:index|__init__)\.[A-Za-z0-9]+$/.test(impFile)) {
        const barrelTargets = directImportsByFile.get(impFile);
        if (barrelTargets) {
          for (const bt of barrelTargets) {
            importedFileSet.add(bt);
          }
        }
      }
    }

    for (const resolvedFile of directImported) {
      if (sourceFileNodes.length > 0) {
        const targetFileNodes = nodesByFile.get(resolvedFile) ?? [];
        if (targetFileNodes.length > 0) {
          const src = sourceFileNodes[0];
          const dst = targetFileNodes[0];
          addEdge({
            id: `imp::${src.id}->${dst.id}`,
            source: src.id,
            target: dst.id,
            kind: "imports",
            label: "imports",
            diffStatus: "unchanged"
          });
        }
      }
    }

    const isExplicitImportLang =
      pf.language === "typescript" ||
      pf.language === "javascript" ||
      pf.language === "python";

    const isAllowedCrossFileTarget = (target: ArchNode): boolean => {
      if (target.filePath === pf.filePath) {
        return true;
      }
      const targetAlsoExplicitImportLang =
        target.language === "typescript" ||
        target.language === "javascript" ||
        target.language === "python";
      if (isExplicitImportLang && targetAlsoExplicitImportLang) {
        return importedFileSet.has(target.filePath);
      }
      return true;
    };

    // Field injection relationships
    for (const srcNode of pf.nodes) {
      for (const field of srcNode.fields) {
        const cleanType = field.typeName.replace(/<.*>$/, "").replace(/\?$/, "").trim();
        const targets = (nodesByName.get(cleanType) ?? []).filter(
          isAllowedCrossFileTarget
        );
        for (const target of targets) {
          if (target.id === srcNode.id) continue;
          addEdge({
            id: `inj::${srcNode.id}->${target.id}`,
            source: srcNode.id,
            target: target.id,
            kind: "injects",
            label: buildIntentEdgeLabel(srcNode, target, "injects"),
            diffStatus: "unchanged"
          });
          // Resolve interface to concrete implementation
          const concreteImpls = interfaceToImpls.get(target.id) ?? [];
          for (const impl of concreteImpls) {
            addEdge({
              id: `di::${srcNode.id}->${impl.id}`,
              source: srcNode.id,
              target: impl.id,
              kind: "calls",
              label: buildIntentEdgeLabel(srcNode, impl, "calls"),
              diffStatus: "unchanged",
              isResolvedFromInterface: true,
              viaInterface: target.name
            });
          }
        }
      }
    }

    // Call relationships (import-scoped for TS/JS/Python; namespace/DI-resolved for C#)
    for (const call of pf.calls) {
      const srcNode = nodeById.get(call.sourceNodeId);
      if (!srcNode) continue;

      let matchedTargets: ArchNode[] = [];
      if (call.receiverName) {
        matchedTargets = (nodesByName.get(call.receiverName) ?? []).filter(
          isAllowedCrossFileTarget
        );
      }
      if (matchedTargets.length === 0) {
        const byType = (nodesByName.get(call.targetName) ?? []).filter(
          isAllowedCrossFileTarget
        );
        if (byType.length > 0) {
          matchedTargets = byType;
        } else {
          const byMethod = nodesByMethodName.get(call.targetName) ?? [];
          const importedMethodMatches = byMethod.filter(
            (n) => n.filePath === pf.filePath || importedFileSet.has(n.filePath)
          );
          if (importedMethodMatches.length > 0) {
            matchedTargets = importedMethodMatches;
          } else if (!isExplicitImportLang && byMethod.length <= 3) {
            matchedTargets =
              srcNode.layer !== "presentation"
                ? byMethod.filter((n) => n.layer !== "presentation")
                : byMethod;
          }
        }
      }

      for (const target of matchedTargets) {
        if (target.id === srcNode.id) continue;

        const isBypass =
          (srcNode.layer === "presentation" || srcNode.layer === "api") &&
          target.layer === "infrastructure" &&
          target.kind !== "interface" &&
          nodes.some((n) => n.layer === "application");

        const edgeKind: ArchEdge["kind"] = isBypass ? "layer_bypass" : "calls";
        addEdge({
          id: `call::${srcNode.id}->${target.id}::${call.targetName}`,
          source: srcNode.id,
          target: target.id,
          kind: edgeKind,
          label: buildIntentEdgeLabel(srcNode, target, edgeKind),
          sourceMethod: call.sourceMethodName,
          targetMethod: call.targetName,
          diffStatus: "unchanged"
        });

        const concreteImpls = interfaceToImpls.get(target.id) ?? [];
        for (const impl of concreteImpls) {
          addEdge({
            id: `dicall::${srcNode.id}->${impl.id}::${call.targetName}`,
            source: srcNode.id,
            target: impl.id,
            kind: "calls",
            label: buildIntentEdgeLabel(srcNode, impl, "calls"),
            sourceMethod: call.sourceMethodName,
            targetMethod: call.targetName,
            diffStatus: "unchanged",
            isResolvedFromInterface: true,
            viaInterface: target.name
          });
        }
      }
    }

    // External I/O nodes & edges
    for (const ext of pf.externalCalls) {
      let extNode = externalNodesMap.get(ext.externalCategory);
      if (!extNode) {
        extNode = {
          id: ext.externalCategory,
          name: ext.externalLabel,
          role: "External Dependency Boundary",
          kind: "external",
          externalServiceKind: ext.serviceKind,
          language: "external",
          layer: "external",
          filePath: "external",
          startLine: 1,
          endLine: 1,
          diffStatus: "unchanged",
          inBlastRadius: false,
          summary: `External integration boundary connecting the system to ${ext.externalLabel}.`,
          implementsInterfaces: [],
          fields: [],
          methods: [],
          improvementIds: []
        };
        externalNodesMap.set(ext.externalCategory, extNode);
        nodes.push(extNode);
        nodeById.set(extNode.id, extNode);
      }

      const srcNodeForExt = nodeById.get(ext.sourceNodeId);
      addEdge({
        id: `ext::${ext.sourceNodeId}->${extNode.id}`,
        source: ext.sourceNodeId,
        target: extNode.id,
        kind: "external_io",
        label: srcNodeForExt
          ? buildIntentEdgeLabel(srcNodeForExt, extNode, "external_io")
          : "External I/O",
        sourceMethod: ext.sourceMethodName,
        diffStatus: "unchanged"
      });
    }
  }

  // Bridge Client-to-Server HTTP `/api/...` route boundaries truthfully
  const serverNodesByRoute = new Map<string, ArchNode[]>();
  for (const pf of parsedFiles) {
    if (!pf.httpServerRoutes || pf.httpServerRoutes.length === 0 || pf.nodes.length === 0) {
      continue;
    }
    const srvNode =
      pf.nodes.find((n) => n.triggerKind === "http_route" || n.layer === "api") ??
      pf.nodes[0];
    for (const route of pf.httpServerRoutes) {
      const list = serverNodesByRoute.get(route) ?? [];
      if (!list.some((n) => n.id === srvNode.id)) {
        list.push(srvNode);
      }
      serverNodesByRoute.set(route, list);
    }
  }

  for (const pf of parsedFiles) {
    if (!pf.httpClientPaths || pf.httpClientPaths.length === 0 || pf.nodes.length === 0) {
      continue;
    }
    const clientNode = pf.nodes[0];
    for (const clientRoute of pf.httpClientPaths) {
      const srvTargets = serverNodesByRoute.get(clientRoute) ?? [];
      for (const srvNode of srvTargets) {
        if (srvNode.filePath === clientNode.filePath) continue;
        addEdge({
          id: `http::${clientNode.id}->${srvNode.id}`,
          source: clientNode.id,
          target: srvNode.id,
          kind: "calls",
          label: "HTTP API request",
          diffStatus: "unchanged"
        });
      }
    }
  }

  // Collapse parallel edges between the same (source => target) pair so arrows & labels never overlap
  const KIND_PRIORITY: Record<ArchEdge["kind"], number> = {
    layer_bypass: 0,
    calls: 1,
    external_io: 2,
    injects: 3,
    implements: 4,
    imports: 5
  };

  const bestByPair = new Map<string, ArchEdge>();
  for (const edge of edgeMap.values()) {
    const pairKey = `${edge.source}=>${edge.target}`;
    const existing = bestByPair.get(pairKey);
    if (!existing) {
      bestByPair.set(pairKey, { ...edge });
      continue;
    }
    const edgeRank = KIND_PRIORITY[edge.kind] - (edge.isResolvedFromInterface ? 0.2 : 0);
    const existingRank =
      KIND_PRIORITY[existing.kind] - (existing.isResolvedFromInterface ? 0.2 : 0);
    if (edgeRank < existingRank) {
      const nextIsBypass = edge.kind === "layer_bypass";
      bestByPair.set(pairKey, {
        ...edge,
        viaInterface: nextIsBypass
          ? undefined
          : (edge.viaInterface ?? existing.viaInterface),
        isResolvedFromInterface: nextIsBypass
          ? false
          : (edge.isResolvedFromInterface || existing.isResolvedFromInterface)
      });
    } else if (existing.kind !== "layer_bypass") {
      if (!existing.viaInterface && edge.viaInterface) {
        existing.viaInterface = edge.viaInterface;
        existing.isResolvedFromInterface = true;
      }
    }
  }

  const collapsedEdges = Array.from(bestByPair.values());

  // Promote top-level Engine / Orchestrator / Service nodes with 0 inbound non-UI/API callers
  for (const node of nodes) {
    const isOrchestratorCandidate =
      !node.triggerKind &&
      node.kind !== "interface" &&
      node.kind !== "external" &&
      node.layer !== "shared" &&
      (node.kind === "service" || /(?:Engine|Orchestrator|Service)$/i.test(node.name));

    if (!isOrchestratorCandidate) {
      continue;
    }

    const inboundCausalEdges = collapsedEdges.filter(
      (e) =>
        e.target === node.id &&
        (e.kind === "calls" || e.kind === "injects" || e.kind === "layer_bypass")
    );
    const hasNonUiApiCaller = inboundCausalEdges.some((e) => {
      const caller = nodeById.get(e.source);
      return (
        caller !== undefined &&
        caller.layer !== "presentation" &&
        caller.layer !== "api"
      );
    });

    if (!hasNonUiApiCaller && node.methods.length > 0) {
      node.triggerKind = "orchestrator";
      node.triggerLabel = "Core Workflow · Orchestrator";
    }
  }

  return { nodes, edges: collapsedEdges };
}

export async function analyzeRepositoryGraph(
  target: ResolvedTarget
): Promise<{
  graph: AnalyzedGraphResult;
  parsedHeadFiles: ParsedFileResult[];
  diffRecords: Map<string, FileDiffRecord>;
}> {
  const headFiles = await readSourceTree(target.repoPath, target.headRef);
  const diffRecords = await computeGitDiffRecords(
    target.repoPath,
    target.baseRef,
    target.headRef
  );

  const parsedHeadFiles: ParsedFileResult[] = [];
  for (const [filePath, content] of headFiles.entries()) {
    parsedHeadFiles.push(parseSourceFile(filePath, content));
  }

  const headGraph = buildGraphFromParsedFiles(parsedHeadFiles);

  // If there is a baseRef and modified/removed files exist, parse base versions of changed files
  // so we can accurately detect newly added classes/methods AND reconstruct removed nodes/methods/edges!
  const baseChangedPaths = Array.from(diffRecords.values())
    .filter((d) => d.status === "modified" || d.status === "removed")
    .map((d) => d.oldPath ?? d.filePath);

  const baseNodesById = new Map<string, ArchNode>();
  const baseEdgesById = new Map<string, ArchEdge>();

  if (target.baseRef && baseChangedPaths.length > 0) {
    const baseTree = await readSourceTree(target.repoPath, target.baseRef);
    const parsedBaseSubset: ParsedFileResult[] = [];
    for (const [fp, content] of baseTree.entries()) {
      parsedBaseSubset.push(parseSourceFile(fp, content));
    }
    const baseGraph = buildGraphFromParsedFiles(parsedBaseSubset);
    for (const bn of baseGraph.nodes) {
      baseNodesById.set(bn.id, bn);
    }
    for (const be of baseGraph.edges) {
      baseEdgesById.set(be.id, be);
    }
  }

  // Classify DiffStatus on Head Nodes, Fields, and Methods
  const headNodeIds = new Set<string>();
  for (const node of headGraph.nodes) {
    headNodeIds.add(node.id);
    if (node.kind === "external") {
      continue;
    }

    const fileDiff = diffRecords.get(node.filePath);
    if (!fileDiff) {
      node.diffStatus = "unchanged";
      continue;
    }

    node.diffHunk = fileDiff.hunks;
    const existedInBase = baseNodesById.has(node.id);

    if (fileDiff.status === "added" || !existedInBase) {
      node.diffStatus = "added";
      for (const f of node.fields) f.diffStatus = "added";
      for (const m of node.methods) {
        m.diffStatus = "added";
        m.diffHunk = fileDiff.hunks;
        for (const dec of m.decisions ?? []) {
          dec.diffStatus = "added";
        }
      }
      for (const dec of node.decisions ?? []) {
        dec.diffStatus = "added";
      }
      node.diffSummary = `New architectural capability added in the ${node.layer} layer.`;
      continue;
    }

    const baseNode = baseNodesById.get(node.id)!;
    const baseMethodMap = new Map(baseNode.methods.map((m) => [m.name, m]));
    const baseFieldNames = new Set(baseNode.fields.map((f) => f.name));
    const baseNodeDecisionSignatures = new Set(
      (baseNode.decisions ?? []).map((d) => `${d.kind}:${d.predicateSource}`)
    );

    let addedMembers = 0;
    let modifiedMembers = 0;
    let removedMembers = 0;

    for (const field of node.fields) {
      if (!baseFieldNames.has(field.name)) {
        field.diffStatus = "added";
        addedMembers += 1;
      } else if (hasAnyLineInRange(fileDiff.addedLines, field.line, field.line)) {
        field.diffStatus = "modified";
        modifiedMembers += 1;
      }
    }

    const decisionStatusByLine = new Map<number, DiffStatus>();

    for (const method of node.methods) {
      const baseMethod = baseMethodMap.get(method.name);
      if (!baseMethod) {
        method.diffStatus = "added";
        method.diffHunk = fileDiff.hunks;
        for (const dec of method.decisions ?? []) {
          dec.diffStatus = "added";
          decisionStatusByLine.set(dec.line, "added");
        }
        addedMembers += 1;
      } else {
        const baseDecList = baseMethod.decisions ?? [];
        const curDecList = method.decisions ?? [];
        const grewDecisions = curDecList.length > baseDecList.length;
        const hasRemovedLines = fileDiff.removedLines.size > 0;

        for (const dec of curDecList) {
          if (fileDiff.addedLines.has(dec.line)) {
            const nextStatus: DiffStatus =
              !grewDecisions && hasRemovedLines ? "modified" : "added";
            dec.diffStatus = nextStatus;
            decisionStatusByLine.set(dec.line, nextStatus);
          }
        }

        if (
          hasAnyLineInRange(fileDiff.addedLines, method.startLine, method.endLine) ||
          method.codeSnippet !== baseMethod.codeSnippet
        ) {
          method.diffStatus = "modified";
          method.diffHunk = fileDiff.hunks;
          modifiedMembers += 1;
        }
      }
    }

    for (const dec of node.decisions ?? []) {
      const mappedStatus = decisionStatusByLine.get(dec.line);
      if (mappedStatus) {
        dec.diffStatus = mappedStatus;
      } else if (fileDiff.addedLines.has(dec.line)) {
        const existedSame = baseNodeDecisionSignatures.has(
          `${dec.kind}:${dec.predicateSource}`
        );
        dec.diffStatus =
          existedSame && fileDiff.removedLines.size > 0 ? "modified" : "added";
      }
    }

    // Re-attach removed methods inside a modified class as dashed removed items!
    const currentMethodNames = new Set(node.methods.map((m) => m.name));
    for (const baseMethod of baseNode.methods) {
      if (!currentMethodNames.has(baseMethod.name)) {
        node.methods.push({
          ...baseMethod,
          diffStatus: "removed",
          diffHunk: fileDiff.hunks,
          decisions: baseMethod.decisions?.map((d) => ({
            ...d,
            diffStatus: "removed"
          }))
        });
        removedMembers += 1;
      }
    }

    const nodeTouched =
      addedMembers > 0 ||
      modifiedMembers > 0 ||
      removedMembers > 0 ||
      hasAnyLineInRange(fileDiff.addedLines, node.startLine, node.endLine) ||
      node.codeSnippet !== baseNode.codeSnippet;

    if (nodeTouched) {
      node.diffStatus = "modified";
      const impactParts: string[] = [];
      if (addedMembers > 0) {
        impactParts.push(
          addedMembers === 1
            ? "expanded with a new capability or dependency"
            : `expanded with ${addedMembers} new capabilities or dependencies`
        );
      }
      if (modifiedMembers > 0) {
        impactParts.push(
          modifiedMembers === 1
            ? "updated core behavior"
            : `updated ${modifiedMembers} behavioral paths`
        );
      }
      if (removedMembers > 0) {
        impactParts.push(
          removedMembers === 1
            ? "retired a legacy operation"
            : `retired ${removedMembers} legacy operations`
        );
      }
      node.diffSummary =
        impactParts.length > 0
          ? `Behavior updated: ${impactParts.join(", ")}.`
          : "Refined internal logic and execution flow.";
    }
  }

  // Reconstruct completely removed nodes (from deleted files or deleted classes)
  for (const [baseId, baseNode] of baseNodesById.entries()) {
    if (baseNode.kind === "external" || headNodeIds.has(baseId)) {
      continue;
    }
    const baseDiff = diffRecords.get(baseNode.filePath);
    if (!baseDiff) {
      continue;
    }
    const removedClone: ArchNode = {
      ...baseNode,
      diffStatus: "removed",
      inBlastRadius: true,
      diffHunk: baseDiff.hunks,
      diffSummary: "Capability retired and removed from the active architecture.",
      fields: baseNode.fields.map((f) => ({ ...f, diffStatus: "removed" })),
      methods: baseNode.methods.map((m) => ({
        ...m,
        diffStatus: "removed",
        decisions: m.decisions?.map((d) => ({ ...d, diffStatus: "removed" }))
      })),
      decisions: baseNode.decisions?.map((d) => ({ ...d, diffStatus: "removed" }))
    };
    headGraph.nodes.push(removedClone);
    headNodeIds.add(removedClone.id);
  }

  const finalNodeMap = new Map(headGraph.nodes.map((n) => [n.id, n]));

  // Classify DiffStatus on Head Edges
  const headEdgeIds = new Set<string>();
  for (const edge of headGraph.edges) {
    headEdgeIds.add(edge.id);
    const src = finalNodeMap.get(edge.source);
    const dst = finalNodeMap.get(edge.target);
    if (src?.diffStatus === "added" || dst?.diffStatus === "added") {
      edge.diffStatus = "added";
    } else if (baseEdgesById.size > 0 && !baseEdgesById.has(edge.id)) {
      if (src?.diffStatus === "modified" || dst?.diffStatus === "modified") {
        edge.diffStatus = "added";
      }
    } else if (src?.diffStatus === "modified" && edge.sourceMethod) {
      const srcMethod = src.methods.find((m) => m.name === edge.sourceMethod);
      if (srcMethod?.diffStatus === "added") {
        edge.diffStatus = "added";
      } else if (srcMethod?.diffStatus === "modified") {
        edge.diffStatus = "modified";
      }
    }
  }

  // Reconstruct removed edges (severed call paths or edges to/from removed nodes)
  for (const [baseEdgeId, baseEdge] of baseEdgesById.entries()) {
    if (headEdgeIds.has(baseEdgeId)) {
      continue;
    }
    if (!finalNodeMap.has(baseEdge.source) || !finalNodeMap.has(baseEdge.target)) {
      continue;
    }
    const srcDiff = diffRecords.has(finalNodeMap.get(baseEdge.source)!.filePath);
    const dstNode = finalNodeMap.get(baseEdge.target)!;
    const dstDiff =
      dstNode.kind === "external" || diffRecords.has(dstNode.filePath);
    if (srcDiff || dstDiff) {
      headGraph.edges.push({
        ...baseEdge,
        diffStatus: "removed"
      });
    }
  }

  // Compute Blast Radius (direct diff nodes + 1-hop callers/callees)
  const directChangedIds = new Set(
    headGraph.nodes.filter((n) => n.diffStatus !== "unchanged").map((n) => n.id)
  );
  for (const node of headGraph.nodes) {
    if (directChangedIds.has(node.id)) {
      node.inBlastRadius = true;
    }
  }
  for (const edge of headGraph.edges) {
    if (
      edge.diffStatus !== "unchanged" ||
      directChangedIds.has(edge.source) ||
      directChangedIds.has(edge.target)
    ) {
      const src = finalNodeMap.get(edge.source);
      const dst = finalNodeMap.get(edge.target);
      if (src) src.inBlastRadius = true;
      if (dst) dst.inBlastRadius = true;
    }
  }

  return {
    graph: {
      totalFiles: headFiles.size,
      nodes: headGraph.nodes,
      edges: headGraph.edges,
      allFilePaths: Array.from(headFiles.keys())
    },
    parsedHeadFiles,
    diffRecords
  };
}
