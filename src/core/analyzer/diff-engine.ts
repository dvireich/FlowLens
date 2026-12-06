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

function resolveImportToFilePath(
  fromFile: string,
  importSpec: string,
  knownFiles: Set<string>
): string | null {
  if (!importSpec.startsWith(".")) {
    return null;
  }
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
    `${rawTarget}/index.ts`,
    `${rawTarget}/index.tsx`,
    `${rawTarget}/index.js`
  ];
  for (const c of candidates) {
    if (knownFiles.has(c)) {
      return c;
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

  // Add method call, DI injection, import, and external I/O edges
  for (const pf of parsedFiles) {
    // Module import relationships
    const sourceFileNodes = pf.nodes;
    for (const imp of pf.imports) {
      const resolvedFile = resolveImportToFilePath(pf.filePath, imp, knownFiles);
      if (resolvedFile && sourceFileNodes.length > 0) {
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

    // Field injection relationships
    for (const srcNode of pf.nodes) {
      for (const field of srcNode.fields) {
        const cleanType = field.typeName.replace(/<.*>$/, "").replace(/\?$/, "").trim();
        const targets = nodesByName.get(cleanType) ?? [];
        for (const target of targets) {
          if (target.id === srcNode.id) continue;
          addEdge({
            id: `inj::${srcNode.id}->${target.id}`,
            source: srcNode.id,
            target: target.id,
            kind: "injects",
            label: field.name,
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
              label: `via ${target.name}`,
              diffStatus: "unchanged",
              isResolvedFromInterface: true,
              viaInterface: target.name
            });
          }
        }
      }
    }

    // Call relationships
    for (const call of pf.calls) {
      const srcNode = nodeById.get(call.sourceNodeId);
      if (!srcNode) continue;

      let matchedTargets: ArchNode[] = [];
      if (call.receiverName) {
        matchedTargets = nodesByName.get(call.receiverName) ?? [];
      }
      if (matchedTargets.length === 0) {
        const byType = nodesByName.get(call.targetName) ?? [];
        if (byType.length > 0) {
          matchedTargets = byType;
        } else {
          const byMethod = nodesByMethodName.get(call.targetName) ?? [];
          if (byMethod.length <= 3) {
            matchedTargets = byMethod;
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

        addEdge({
          id: `call::${srcNode.id}->${target.id}::${call.targetName}`,
          source: srcNode.id,
          target: target.id,
          kind: isBypass ? "layer_bypass" : "calls",
          label: `${call.targetName}()`,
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
            label: `${call.targetName}() via ${target.name}`,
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
          kind: "external",
          language: "external",
          layer: "external",
          filePath: "external",
          startLine: 1,
          endLine: 1,
          diffStatus: "unchanged",
          inBlastRadius: false,
          summary: `External boundary: ${ext.externalLabel}`,
          implementsInterfaces: [],
          fields: [],
          methods: [],
          improvementIds: []
        };
        externalNodesMap.set(ext.externalCategory, extNode);
        nodes.push(extNode);
        nodeById.set(extNode.id, extNode);
      }

      addEdge({
        id: `ext::${ext.sourceNodeId}->${extNode.id}`,
        source: ext.sourceNodeId,
        target: extNode.id,
        kind: "external_io",
        label: ext.sourceMethodName ? `from ${ext.sourceMethodName}()` : "I/O",
        sourceMethod: ext.sourceMethodName,
        diffStatus: "unchanged"
      });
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

  return { nodes, edges: Array.from(bestByPair.values()) };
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
      }
      const mNames = node.methods
        .map((m) => `${m.name}()`)
        .filter((m) => m !== "entrypoint()")
        .slice(0, 3);
      node.diffSummary =
        mNames.length > 0
          ? `Added ${node.kind} introducing ${mNames.join(", ")}`
          : `Newly added ${node.kind} in ${node.layer} layer`;
      continue;
    }

    const baseNode = baseNodesById.get(node.id)!;
    const baseMethodMap = new Map(baseNode.methods.map((m) => [m.name, m]));
    const baseFieldNames = new Set(baseNode.fields.map((f) => f.name));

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

    for (const method of node.methods) {
      if (!baseMethodMap.has(method.name)) {
        method.diffStatus = "added";
        method.diffHunk = fileDiff.hunks;
        addedMembers += 1;
      } else if (
        hasAnyLineInRange(fileDiff.addedLines, method.startLine, method.endLine) ||
        method.codeSnippet !== baseMethodMap.get(method.name)?.codeSnippet
      ) {
        method.diffStatus = "modified";
        method.diffHunk = fileDiff.hunks;
        modifiedMembers += 1;
      }
    }

    // Re-attach removed methods inside a modified class as dashed removed items!
    const currentMethodNames = new Set(node.methods.map((m) => m.name));
    for (const baseMethod of baseNode.methods) {
      if (!currentMethodNames.has(baseMethod.name)) {
        node.methods.push({
          ...baseMethod,
          diffStatus: "removed",
          diffHunk: fileDiff.hunks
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
      const addedM = node.methods
        .filter((m) => m.diffStatus === "added")
        .map((m) => `+${m.name}()`)
        .slice(0, 2);
      const modM = node.methods
        .filter((m) => m.diffStatus === "modified")
        .map((m) => `~${m.name}()`)
        .slice(0, 2);
      const remM = node.methods
        .filter((m) => m.diffStatus === "removed")
        .map((m) => `-${m.name}()`)
        .slice(0, 2);
      const addedF = node.fields
        .filter((f) => f.diffStatus === "added")
        .map((f) => `+${f.name}`)
        .slice(0, 2);

      const namedTokens = [...addedM, ...modM, ...remM, ...addedF];
      if (namedTokens.length > 0) {
        node.diffSummary = `Changed: ${namedTokens.join(", ")}`;
      } else {
        const parts: string[] = [];
        if (addedMembers > 0) parts.push(`+${addedMembers} added`);
        if (modifiedMembers > 0) parts.push(`~${modifiedMembers} modified`);
        if (removedMembers > 0) parts.push(`-${removedMembers} removed`);
        node.diffSummary =
          parts.length > 0 ? `Updated (${parts.join(", ")})` : "Internal logic updated";
      }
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
    const removedMethods = baseNode.methods
      .map((m) => `${m.name}()`)
      .slice(0, 2)
      .join(", ");
    const removedClone: ArchNode = {
      ...baseNode,
      diffStatus: "removed",
      inBlastRadius: true,
      diffHunk: baseDiff.hunks,
      diffSummary: removedMethods
        ? `Deleted ${baseNode.kind} (${removedMethods})`
        : `Deleted ${baseNode.kind}`,
      fields: baseNode.fields.map((f) => ({ ...f, diffStatus: "removed" })),
      methods: baseNode.methods.map((m) => ({ ...m, diffStatus: "removed" }))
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
