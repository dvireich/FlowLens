import path from "node:path";
import type { FileCommitNote, FileDiffRecord } from "../git-utils.js";
import {
  computeGitDiffRecords,
  extractCommitNotesByFile,
  readIndexedSourceTree
} from "../git-utils.js";
import {
  analyzeIndexedFiles,
  type ParallelAnalyzeOptions
} from "../parallel-analyzer.js";
import { detectSubsystems } from "../subsystem-detector.js";
import type {
  ArchEdge,
  ArchNode,
  ChangeRationaleSource,
  DecisionFact,
  DiffStatus,
  ResolvedTarget,
  SubsystemInfo
} from "../types.js";
import {
  describeStructuralPurpose,
  describeStructuralRole,
  wordDecision,
  wordTriggerLabel,
  type ParsedFileResult
} from "./polyglot-parser.js";
import {
  createTranslator,
  DEFAULT_LANGUAGE,
  isWrittenIn,
  type Catalog,
  type LanguageCode,
  type Translator
} from "../../i18n/index.js";

export interface AnalyzedGraphResult {
  totalFiles: number;
  nodes: ArchNode[];
  edges: ArchEdge[];
  allFilePaths: string[];
  subsystems: SubsystemInfo[];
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

type ExternalEdgeKey = `external.${keyof Catalog["fallback"]["edges"]["external"]}`;
type IntentEdgeKey = Exclude<keyof Catalog["fallback"]["edges"], "external"> | ExternalEdgeKey;

/** Which sentence describes what an edge does, from its kind and the layers it connects. */
function intentEdgeKey(srcNode: ArchNode, targetNode: ArchNode, kind: ArchEdge["kind"]): IntentEdgeKey {
  if (kind === "layer_bypass") return "layerBypass";
  if (kind === "implements") return "implements";
  if (kind === "external_io") return `external.${targetNode.externalServiceKind ?? "http-api"}`;
  if (srcNode.layer === "presentation" && targetNode.layer === "api") return "userAction";
  if (srcNode.layer === "api" && targetNode.layer === "application") return "dispatches";
  if (targetNode.layer === "domain") return "domainRules";
  if (targetNode.layer === "infrastructure") return "persists";
  return "delegates";
}

function buildIntentEdgeLabel(
  srcNode: ArchNode,
  targetNode: ArchNode,
  kind: ArchEdge["kind"],
  t: Translator = ENGLISH
): string {
  return t(`fallback.edges.${intentEdgeKey(srcNode, targetNode, kind)}`);
}

const ENGLISH = createTranslator(DEFAULT_LANGUAGE);
const HTTP_REQUEST_EDGE_PREFIX = "http::";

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
  parsedFiles: ParsedFileResult[],
  t: Translator = createTranslator(DEFAULT_LANGUAGE)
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

  // Every call between two parts, method by method, as it is found: edges are kept by an id that
  // names only the called method, so two methods calling the same one would otherwise be one.
  const methodsByPair = new Map<string, Map<string, { from: string; to: string }>>();
  const recordCallMethods = (source: string, target: string, from: string | undefined, to: string): void => {
    if (!from || source === target) return;
    const pairKey = `${source}=>${target}`;
    const pairs = methodsByPair.get(pairKey) ?? new Map<string, { from: string; to: string }>();
    pairs.set(`${from}->${to}`, { from, to });
    methodsByPair.set(pairKey, pairs);
  };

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
        recordCallMethods(srcNode.id, target.id, call.sourceMethodName, call.targetName);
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
          recordCallMethods(srcNode.id, impl.id, call.sourceMethodName, call.targetName);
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
          summary: t("fallback.changes.node.externalBoundary", { system: ext.externalLabel }),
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
          id: `${HTTP_REQUEST_EDGE_PREFIX}${clientNode.id}->${srvNode.id}`,
          source: clientNode.id,
          target: srvNode.id,
          kind: "calls",
          label: ENGLISH("fallback.edges.httpRequest"),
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
  // Pairs with a direct call: an injection edge may win the pair, but the code still calls it.
  const calledDirectly = new Set<string>();
  for (const edge of edgeMap.values()) {
    const pairKey = `${edge.source}=>${edge.target}`;
    if ((edge.kind === "calls" || edge.kind === "layer_bypass") && !edge.id.startsWith("di::")) {
      calledDirectly.add(pairKey);
    }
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
  for (const edge of collapsedEdges) {
    if (edge.id.startsWith("di::") && calledDirectly.has(`${edge.source}=>${edge.target}`)) {
      edge.alsoCalledDirectly = true;
    }
    const methods = methodsByPair.get(`${edge.source}=>${edge.target}`);
    const only = methods && methods.size === 1 ? Array.from(methods.values())[0]! : undefined;
    // Kept unless the edge itself already names its one call.
    if (methods && !(only && only.from === edge.sourceMethod && only.to === edge.targetMethod)) {
      edge.calledMethods = Array.from(methods.values());
    }
  }

  // Promote top-level Engine / Orchestrator / Service nodes with 0 inbound non-UI/API callers
  for (const node of nodes) {
    const isOrchestratorCandidate =
      !node.triggerKind &&
      !node.isBarrel &&
      node.kind !== "interface" &&
      node.kind !== "external" &&
      node.kind !== "module" &&
      node.layer !== "shared" &&
      node.layer !== "presentation" &&
      /(?:Engine|Orchestrator)$/i.test(node.name);

    if (!isOrchestratorCandidate) {
      continue;
    }

    const outboundCausalEdges = collapsedEdges.filter(
      (e) =>
        e.source === node.id &&
        e.target !== node.id &&
        (e.kind === "calls" || e.kind === "injects" || e.kind === "layer_bypass")
    );
    if (outboundCausalEdges.length === 0) {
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

const DIFF_ACRONYMS = new Set([
  "sql",
  "http",
  "https",
  "api",
  "ui",
  "cli",
  "mcp",
  "json",
  "sse",
  "url",
  "id",
  "ai",
  "db",
  "pr",
  "jwt",
  "sso",
  "io"
]);

function humanizePhrase(rawName: string): string {
  const stripped = rawName
    .replace(/^_+/, "")
    .replace(/_+$/, "")
    .replace(/\(\)$/, "")
    .replace(/^I([A-Z][a-z0-9])/, "$1");

  const words = stripped
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d+)/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "operation";
  }

  return words
    .map((w) => {
      const low = w.toLowerCase();
      if (DIFF_ACRONYMS.has(low)) {
        return low.toUpperCase();
      }
      return low;
    })
    .join(" ");
}

function humanizeNodeLabel(node: ArchNode): string {
  if (
    node.displayName &&
    node.displayName.trim().length > 0 &&
    !node.displayName.includes("(") &&
    !/\.[a-z0-9]{1,4}$/i.test(node.displayName)
  ) {
    return node.displayName.trim().replace(/([A-Za-z])(\d+)/g, "$1 $2");
  }
  const phrase = humanizePhrase(node.name);
  return phrase
    .split(" ")
    .map((w) => (DIFF_ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

function joinNaturalList(items: string[], t: Translator, maxItems = 3): string {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const clean = item.trim();
    if (!clean) {
      continue;
    }
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(clean);
    }
    if (unique.length >= maxItems) {
      break;
    }
  }
  return t.formatList(unique);
}

interface ConcreteHunkSignals {
  routes: string[];
  errorMessages: string[];
  uiLabels: string[];
  statusCodes: string[];
  configKeys: string[];
}

function extractConcreteHunkSignals(hunks: string | undefined): ConcreteHunkSignals {
  const routes: string[] = [];
  const errorMessages: string[] = [];
  const uiLabels: string[] = [];
  const statusCodes: string[] = [];
  const configKeys: string[] = [];

  if (!hunks) {
    return { routes, errorMessages, uiLabels, statusCodes, configKeys };
  }

  for (const rawLine of hunks.split(/\r?\n/)) {
    if (!rawLine.startsWith("+") || rawLine.startsWith("+++")) {
      continue;
    }
    const line = rawLine.slice(1).trim();
    if (!line || line.startsWith("//") || line.startsWith("*") || line.startsWith("#")) {
      continue;
    }

    const routeMatch = line.match(/["'`](\/api\/[a-zA-Z0-9/_-]+)["'`]/);
    if (routeMatch && routeMatch[1]) {
      routes.push(routeMatch[1]);
    }

    const errMatch = line.match(
      /(?:throw\s+new\s+\w+\s*\(|error\s*:\s*|message\s*:\s*)["'`]([A-Za-z0-9 ,.'-]{4,56})["'`]/
    );
    if (errMatch && errMatch[1] && !errMatch[1].includes("(")) {
      errorMessages.push(errMatch[1].trim().replace(/\.$/, ""));
    }

    const jsxMatch = line.match(
      /<(?:h[1-4]|button|label)[^>]*>([A-Za-z0-9][A-Za-z0-9 /:&'-]{2,36})<\//
    );
    if (jsxMatch && jsxMatch[1]) {
      uiLabels.push(jsxMatch[1].trim());
    } else {
      const attrMatch = line.match(
        /(?:aria-label|placeholder|title)=["']([A-Za-z0-9][A-Za-z0-9 /:&'-]{2,36})["']/
      );
      if (attrMatch && attrMatch[1]) {
        uiLabels.push(attrMatch[1].trim());
      }
    }

    const statusMatch = line.match(
      /\b(?:status\s*===?\s*|sendJson\([^,]+,\s*|\.status\()(201|204|400|401|403|404|409|422|429|500|502|503)\b/
    );
    if (statusMatch && statusMatch[1]) {
      statusCodes.push(statusMatch[1]);
    }

    const envMatch = line.match(/process\.env\.([A-Z][A-Z0-9_]{2,36})/);
    if (envMatch && envMatch[1]) {
      configKeys.push(humanizePhrase(envMatch[1]));
    }
  }

  return { routes, errorMessages, uiLabels, statusCodes, configKeys };
}

function summarizeChangedDecisions(node: ArchNode, t: Translator): string[] {
  const changed = (node.decisions ?? []).filter((d) => d.diffStatus !== "unchanged");
  const phrases: string[] = [];
  if (changed.some((d) => d.kind === "guard")) {
    phrases.push(t("fallback.changes.decisions.guard"));
  }
  if (changed.some((d) => d.kind === "retry")) {
    phrases.push(t("fallback.changes.decisions.retry"));
  }
  if (changed.some((d) => d.kind === "try_catch" || d.kind === "throw")) {
    phrases.push(t("fallback.changes.decisions.errors"));
  }
  if (changed.some((d) => d.kind === "branch")) {
    phrases.push(t("fallback.changes.decisions.branch"));
  }
  if (changed.some((d) => d.kind === "loop")) {
    phrases.push(t("fallback.changes.decisions.loop"));
  }
  return phrases;
}

function synthesizeConcreteNodeDiffSummary(
  node: ArchNode,
  allEdges: ArchEdge[],
  nodeById: Map<string, ArchNode>,
  t: Translator
): string | undefined {
  if (node.kind === "external" || node.diffStatus === "unchanged") {
    return undefined;
  }

  const title = humanizeNodeLabel(node);
  const outboundEdges = allEdges.filter(
    (e) => e.source === node.id && e.kind !== "implements"
  );
  const inboundEdges = allEdges.filter(
    (e) => e.target === node.id && e.kind !== "implements"
  );
  const hunkSignals = extractConcreteHunkSignals(node.diffHunk);

  if (node.diffStatus === "added") {
    const methodPhrases = node.methods.map((m) => humanizePhrase(m.name));
    const activeTargetLabels = outboundEdges
      .filter((e) => e.diffStatus !== "removed")
      .map((e) => nodeById.get(e.target))
      .filter((t): t is ArchNode => t !== undefined && t.kind !== "interface")
      .map((t) => humanizeNodeLabel(t));
    const decisionPhrases = summarizeChangedDecisions(node, t);

    if (node.layer === "presentation" || node.kind === "component") {
      const details = [
        hunkSignals.uiLabels.length > 0
          ? t("fallback.changes.node.viewFor", { labels: joinNaturalList(hunkSignals.uiLabels, t, 2) })
          : "",
        methodPhrases.length > 0
          ? t("fallback.changes.node.viewTo", { actions: joinNaturalList(methodPhrases, t, 2) })
          : "",
        activeTargetLabels.length > 0
          ? t("fallback.changes.node.viewSendsTo", { targets: joinNaturalList(activeTargetLabels, t, 2) })
          : ""
      ].join("");
      return t("fallback.changes.node.addsView", { title, details });
    }

    if (node.triggerKind === "http_route" || hunkSignals.routes.length > 0) {
      const routeLabel = hunkSignals.routes[0] ?? t("fallback.changes.node.incomingHttp");
      const details = [
        methodPhrases.length > 0
          ? t("fallback.changes.node.routeTo", { actions: joinNaturalList(methodPhrases, t, 2) })
          : "",
        activeTargetLabels.length > 0
          ? t("fallback.changes.node.routeThrough", { targets: joinNaturalList(activeTargetLabels, t, 2) })
          : ""
      ].join("");
      return t("fallback.changes.node.addsRoute", { title, route: routeLabel, details });
    }

    if (methodPhrases.length > 0) {
      const details = [
        activeTargetLabels.length > 0
          ? t("fallback.changes.node.using", { targets: joinNaturalList(activeTargetLabels, t, 2) })
          : "",
        decisionPhrases.length > 0
          ? t("fallback.changes.node.enforcing", { rules: joinNaturalList(decisionPhrases, t, 2) })
          : ""
      ].join("");
      return t("fallback.changes.node.introducesActions", {
        title,
        actions: joinNaturalList(methodPhrases, t, 2),
        details
      });
    }

    if (node.fields.length > 0) {
      const fieldList = joinNaturalList(
        node.fields.map((f) => humanizePhrase(f.name)),
        t,
        3
      );
      return t("fallback.changes.node.introducesContract", { title, fields: fieldList });
    }

    if (activeTargetLabels.length > 0) {
      return t("fallback.changes.node.introducesConnecting", {
        title,
        targets: joinNaturalList(activeTargetLabels, t, 2)
      });
    }

    return t("fallback.changes.node.introducesHandling", { title, what: humanizePhrase(node.name) });
  }

  if (node.diffStatus === "removed") {
    const retiredActions = node.methods.map((m) => humanizePhrase(m.name));
    const formerCallers = inboundEdges
      .filter((e) => e.diffStatus === "removed")
      .map((e) => nodeById.get(e.source))
      .filter((s): s is ArchNode => s !== undefined)
      .map((s) => humanizeNodeLabel(s));

    if (formerCallers.length > 0 && retiredActions.length > 0) {
      return t("fallback.changes.node.removesSoNoLonger", {
        title,
        callers: joinNaturalList(formerCallers, t, 2),
        actions: joinNaturalList(retiredActions, t, 2)
      });
    }
    if (formerCallers.length > 0) {
      return t("fallback.changes.node.removesDisconnects", { title, callers: joinNaturalList(formerCallers, t, 2) });
    }
    if (retiredActions.length > 0) {
      return t("fallback.changes.node.removesRetires", { title, actions: joinNaturalList(retiredActions, t, 2) });
    }
    return t("fallback.changes.node.removes", { title });
  }

  // node.diffStatus === "modified"
  const clauses: string[] = [];

  const addedBypassTargets = outboundEdges
    .filter((e) => e.diffStatus === "added" && e.kind === "layer_bypass")
    .map((e) => nodeById.get(e.target))
    .filter((t): t is ArchNode => t !== undefined)
    .map((t) => humanizeNodeLabel(t));

  const addedRegularTargets = outboundEdges
    .filter((e) => e.diffStatus === "added" && e.kind !== "layer_bypass")
    .map((e) => nodeById.get(e.target))
    .filter((t): t is ArchNode => t !== undefined && t.kind !== "interface")
    .map((t) => humanizeNodeLabel(t));

  const removedTargets = outboundEdges
    .filter((e) => e.diffStatus === "removed")
    .map((e) => nodeById.get(e.target))
    .filter((t): t is ArchNode => t !== undefined && t.kind !== "interface")
    .map((t) => humanizeNodeLabel(t));

  if (addedBypassTargets.length > 0) {
    clauses.push(
      t("fallback.changes.clauses.callsDirectly", { targets: joinNaturalList(addedBypassTargets, t, 2) })
    );
  }
  if (addedRegularTargets.length > 0) {
    clauses.push(t("fallback.changes.clauses.nowConnectsTo", { targets: joinNaturalList(addedRegularTargets, t, 2) }));
  }

  const addedMethods = node.methods
    .filter((m) => m.diffStatus === "added")
    .map((m) => humanizePhrase(m.name));
  const removedMethods = node.methods
    .filter((m) => m.diffStatus === "removed")
    .map((m) => humanizePhrase(m.name));
  const modifiedMethods = node.methods
    .filter((m) => m.diffStatus === "modified")
    .map((m) => humanizePhrase(m.name));

  if (addedMethods.length > 0) {
    clauses.push(t("fallback.changes.clauses.addsSupport", { actions: joinNaturalList(addedMethods, t, 2) }));
  }
  if (removedMethods.length > 0) {
    clauses.push(t("fallback.changes.clauses.removes", { items: joinNaturalList(removedMethods, t, 2) }));
  }

  const decisionPhrases = summarizeChangedDecisions(node, t);
  if (decisionPhrases.length > 0) {
    clauses.push(t("fallback.changes.clauses.adds", { items: joinNaturalList(decisionPhrases, t, 2) }));
  }

  if (hunkSignals.routes.length > 0) {
    clauses.push(t("fallback.changes.clauses.handlesRoutes", { routes: joinNaturalList(hunkSignals.routes, t, 2) }));
  }
  if (hunkSignals.errorMessages.length > 0 && clauses.length < 3) {
    clauses.push(t("fallback.changes.clauses.reportsError", { message: hunkSignals.errorMessages[0]! }));
  }
  if (hunkSignals.uiLabels.length > 0 && clauses.length < 3) {
    clauses.push(t("fallback.changes.clauses.updatesControls", { label: hunkSignals.uiLabels[0]! }));
  }
  if (hunkSignals.statusCodes.length > 0 && clauses.length < 3) {
    clauses.push(
      t("fallback.changes.clauses.updatesStatus", { codes: joinNaturalList(hunkSignals.statusCodes, t, 2) })
    );
  }
  if (hunkSignals.configKeys.length > 0 && clauses.length < 3) {
    clauses.push(t("fallback.changes.clauses.readsSettings", { keys: joinNaturalList(hunkSignals.configKeys, t, 2) }));
  }

  const coveredTargetWords = new Set(
    [...addedBypassTargets, ...addedRegularTargets].map((t) => t.toLowerCase())
  );
  const addedFields = node.fields
    .filter((f) => f.diffStatus === "added")
    .map((f) => ({
      namePhrase: humanizePhrase(f.name),
      typePhrase: humanizePhrase(f.typeName)
    }))
    .filter((f) => !coveredTargetWords.has(f.typePhrase.toLowerCase()))
    .map((f) => f.namePhrase);

  if (addedFields.length > 0 && clauses.length < 2) {
    clauses.push(t("fallback.changes.clauses.tracks", { fields: joinNaturalList(addedFields, t, 2) }));
  }

  if (modifiedMethods.length > 0 && clauses.length < 2) {
    clauses.push(t("fallback.changes.clauses.updates", { actions: joinNaturalList(modifiedMethods, t, 2) }));
  }

  if (removedTargets.length > 0) {
    clauses.push(t("fallback.changes.clauses.retiresCalls", { targets: joinNaturalList(removedTargets, t, 2) }));
  }

  if (clauses.length === 0) {
    const primaryAction =
      node.methods.length > 0
        ? humanizePhrase(node.methods[0]!.name)
        : humanizePhrase(node.name);
    return t("fallback.changes.node.updatesLogic", { title, action: primaryAction });
  }

  const body = t.formatList(clauses.slice(0, 3));
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}.`;
}

function cleanCommitOrPrSentence(raw: string): string {
  const stripped = raw
    .replace(/^(?:feat|fix|refactor|perf|chore|docs|test|style|build|ci)(?:\([^)]*\))?!?:\s*/i, "")
    .replace(/^#+\s*/gm, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!stripped) return "";
  const firstSentence = stripped.split(/(?<=[.!?])\s+/)[0] ?? stripped;
  const capped =
    firstSentence.length > 180
      ? `${firstSentence.slice(0, 177).trim()}...`
      : firstSentence;
  const formatted = capped.charAt(0).toUpperCase() + capped.slice(1);
  return /[.!?]$/.test(formatted) ? formatted : `${formatted}.`;
}

function extractAddedCommentRationale(hunks: string | undefined): string | null {
  if (!hunks) return null;
  for (const rawLine of hunks.split(/\r?\n/)) {
    if (!rawLine.startsWith("+") || rawLine.startsWith("+++")) continue;
    const line = rawLine.slice(1).trim();
    const commentMatch = line.match(/^(?:\/\/\/?|#)\s*([A-Za-z][A-Za-z0-9 ,.'():;-]{16,140})$/);
    if (commentMatch && commentMatch[1]) {
      const cleaned = commentMatch[1].trim();
      if (!cleaned.toLowerCase().startsWith("todo") && !cleaned.toLowerCase().startsWith("eslint")) {
        return cleanCommitOrPrSentence(cleaned);
      }
    }
  }
  return null;
}

function synthesizeNodeChangeRationale(params: {
  node: ArchNode;
  target: ResolvedTarget;
  commitNotes: FileCommitNote[];
  allEdges: ArchEdge[];
  t: Translator;
}): { rationale: string; source: ChangeRationaleSource } {
  const { node, target, commitNotes, allEdges, t } = params;

  // 1. Pull Request context when viewing an active PR
  if (target.kind === "pr" && target.prMetadata) {
    const bodyLines = (target.prMetadata.body ?? "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length >= 20 &&
          !l.startsWith("#") &&
          !l.startsWith("|") &&
          !l.startsWith("- [")
      );
    const prText = bodyLines[0] || target.prMetadata.title;
    const cleanedPr = cleanCommitOrPrSentence(prText);
    if (cleanedPr.length >= 12) {
      return { rationale: cleanedPr, source: "pr" };
    }
  }

  // 2. Commit message touching this exact file in base..head
  if (commitNotes.length > 0 && target.kind !== "working") {
    const latest = commitNotes[0]!;
    const rawReason =
      latest.body && latest.body.length >= 16 ? latest.body : latest.subject;
    const cleanedCommit = cleanCommitOrPrSentence(rawReason);
    if (cleanedCommit.length >= 12) {
      return { rationale: cleanedCommit, source: "commit" };
    }
  }

  // 3. Explanatory inline comment added inside the diff hunk
  const commentReason = extractAddedCommentRationale(node.diffHunk);
  if (commentReason) {
    return { rationale: commentReason, source: "inferred" };
  }

  // 4. Concrete plain-English intent derived from structural behavior
  if (node.diffStatus === "removed") {
    return {
      rationale: t("fallback.changes.rationale.retired"),
      source: "inferred"
    };
  }

  const changedDecisions = (node.decisions ?? []).filter(
    (d) => d.diffStatus !== "unchanged"
  );
  if (changedDecisions.some((d) => d.kind === "retry" || d.kind === "try_catch")) {
    return {
      rationale: t("fallback.changes.rationale.resilience"),
      source: "inferred"
    };
  }
  if (changedDecisions.some((d) => d.kind === "guard" || d.kind === "throw")) {
    return {
      rationale: t("fallback.changes.rationale.validation"),
      source: "inferred"
    };
  }

  const hasAddedExt = allEdges.some(
    (e) =>
      e.source === node.id &&
      e.kind === "external_io" &&
      e.diffStatus === "added"
  );
  if (hasAddedExt) {
    return {
      rationale: t("fallback.changes.rationale.external"),
      source: "inferred"
    };
  }

  if (node.layer === "presentation" || node.kind === "component") {
    return {
      rationale: t("fallback.changes.rationale.screen"),
      source: "inferred"
    };
  }

  return {
    rationale: t("fallback.changes.rationale.general"),
    source: "inferred"
  };
}

/** What the graph's prose is written from besides the graph itself: the target and its commit notes. */
export interface GraphProseContext {
  target: ResolvedTarget;
  commitNotesByFile: Map<string, FileCommitNote[]>;
}

/**
 * Writes every language-dependent text of an analysed graph (structural roles and purposes, the
 * outside-system summaries, what changed and why) in the given language, from facts the analysis
 * already holds. Changing the language calls this on a copy of the graph instead of analysing again.
 */
export function localizeGraphProse(
  graph: { nodes: ArchNode[]; edges: ArchEdge[] },
  context: GraphProseContext,
  language: LanguageCode
): void {
  const t = createTranslator(language);
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  for (const edge of graph.edges) {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (edge.id.startsWith(HTTP_REQUEST_EDGE_PREFIX)) {
      edge.label = t("fallback.edges.httpRequest");
    } else if (source && target && edge.label === buildIntentEdgeLabel(source, target, edge.kind)) {
      edge.label = buildIntentEdgeLabel(source, target, edge.kind, t);
    }
  }
  for (const node of graph.nodes) {
    if (node.triggerPhrase) node.triggerLabel = wordTriggerLabel(node.triggerPhrase, t);
    for (const decision of node.decisions ?? []) localizeDecision(decision, t);
    for (const method of node.methods) {
      for (const decision of method.decisions ?? []) localizeDecision(decision, t);
    }
    if (node.kind === "external") {
      node.summary = t("fallback.changes.node.externalBoundary", { system: node.name });
      continue;
    }
    // Parsing (and the parse cache) is language-free: structural roles and purposes are said here,
    // from the same facts the parser used.
    const facts = {
      kind: node.kind,
      layer: node.layer,
      triggerKind: node.triggerKind,
      touchesExternalSystems: node.methods.some((m) => (m.callsExternal?.length ?? 0) > 0)
    };
    node.role = describeStructuralRole(facts, t);
    if (node.summarySource === "doc" && !isWrittenIn(node.summary, language)) {
      // The author's words are shown only in the language they were written in; elsewhere the
      // structural purpose speaks, and the comment stays evidence for the AI.
      node.authorDoc = node.summary;
      node.summarySource = "structural";
    }
    if (node.summarySource === "structural") node.summary = describeStructuralPurpose(facts, t);
    if (node.diffStatus === "unchanged") continue;
    node.diffSummary = synthesizeConcreteNodeDiffSummary(node, graph.edges, nodeById, t);
    const why = synthesizeNodeChangeRationale({
      node,
      target: context.target,
      commitNotes: context.commitNotesByFile.get(node.filePath) ?? [],
      allEdges: graph.edges,
      t
    });
    node.changeRationale = why.rationale;
    node.changeRationaleSource = why.source;
  }
}

function localizeDecision(decision: DecisionFact, t: Translator): void {
  if (decision.phrase) decision.plainLanguage = wordDecision(decision.phrase, t);
}

export async function analyzeRepositoryGraph(
  target: ResolvedTarget,
  options?: ParallelAnalyzeOptions & { language?: LanguageCode }
): Promise<{
  graph: AnalyzedGraphResult;
  parsedHeadFiles: ParsedFileResult[];
  /** Each source file read, by path: the git id of its full content (working-tree files included). */
  headFileVersions: Map<string, string>;
  diffRecords: Map<string, FileDiffRecord>;
  /** Pass to `localizeGraphProse` to say the graph's prose in another language. */
  proseContext: GraphProseContext;
}> {
  const t = createTranslator(options?.language ?? DEFAULT_LANGUAGE);
  const manifestPaths: string[] = [];
  const history = Promise.all([
    computeGitDiffRecords(target.repoPath, target.baseRef, target.headRef),
    extractCommitNotesByFile(target.repoPath, target.baseRef, target.headRef)
  ]);
  let historyRead = false;
  void history.then(() => (historyRead = true), () => undefined);
  const headEntries = await readIndexedSourceTree(target.repoPath, target.headRef, {
    manifestPathsOut: manifestPaths,
    onFound: options?.onProgress ? (found) => options.onProgress?.(found) : undefined
  });
  // The files are read; git may still be working out what changed (slow on a large tree).
  if (!historyRead) options?.onComparing?.();
  const [diffRecords, commitNotesByFile] = await history;

  const headParsedOutcome = await analyzeIndexedFiles(
    target.repoPath,
    target.headRef,
    headEntries,
    options
  );
  const parsedHeadFiles = headParsedOutcome.results;
  // What follows runs in one go; the caller can say so (and let that reach the screen) first.
  await options?.onBuilding?.();
  const headGraph = buildGraphFromParsedFiles(parsedHeadFiles, t);

  // Surgical baseRef diffing: collect ONLY modified, removed, or renamed paths from diffRecords
  const baseChangedPaths = new Set<string>();
  const diffByBasePath = new Map<string, FileDiffRecord>();
  for (const d of diffRecords.values()) {
    if (
      d.status === "modified" ||
      d.status === "removed" ||
      d.status === "renamed"
    ) {
      baseChangedPaths.add(d.filePath);
      diffByBasePath.set(d.filePath, d);
      if (d.oldPath) {
        baseChangedPaths.add(d.oldPath);
        diffByBasePath.set(d.oldPath, d);
      }
    }
  }

  const baseNodesById = new Map<string, ArchNode>();
  const baseEdgesById = new Map<string, ArchEdge>();

  if (target.baseRef && baseChangedPaths.size > 0) {
    const baseChangedEntries = await readIndexedSourceTree(
      target.repoPath,
      target.baseRef,
      { onlyPaths: baseChangedPaths }
    );
    const baseChangedParsedOutcome = await analyzeIndexedFiles(
      target.repoPath,
      target.baseRef,
      baseChangedEntries,
      // Progress counts the files on screen (the head); the base's changed files are extra.
      { ...options, onProgress: undefined }
    );
    const baseParsedChangedFiles = baseChangedParsedOutcome.results;

    // Reconstruct full base graph combining unchanged head ASTs + surgically parsed base changed ASTs
    const unchangedBaseClones: ParsedFileResult[] = [];
    for (const pf of parsedHeadFiles) {
      if (!diffRecords.has(pf.filePath) && !baseChangedPaths.has(pf.filePath)) {
        unchangedBaseClones.push(structuredClone(pf));
      }
    }

    const reconstructedBaseFiles = [
      ...unchangedBaseClones,
      ...baseParsedChangedFiles
    ].sort((a, b) =>
      a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );

    const baseGraph = buildGraphFromParsedFiles(reconstructedBaseFiles, t);
    for (const bn of baseGraph.nodes) {
      baseNodesById.set(bn.id, bn);
    }
    for (const be of baseGraph.edges) {
      baseEdgesById.set(be.id, be);
    }
  }

  // Classify DiffStatus on Head Nodes, Fields, and Methods
  const headNodeIds = new Set<string>();
  const matchedBaseNodeIds = new Set<string>();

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
    const renamedBaseId = fileDiff.oldPath
      ? `${fileDiff.oldPath}::${node.name}`
      : undefined;
    const baseNode =
      baseNodesById.get(node.id) ??
      (renamedBaseId ? baseNodesById.get(renamedBaseId) : undefined);

    if (baseNode) {
      matchedBaseNodeIds.add(baseNode.id);
    }

    if (fileDiff.status === "added" || !baseNode) {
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
      continue;
    }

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
      fileDiff.status === "renamed" ||
      hasAnyLineInRange(fileDiff.addedLines, node.startLine, node.endLine) ||
      node.codeSnippet !== baseNode.codeSnippet;

    if (nodeTouched) {
      node.diffStatus = "modified";
    }
  }

  // Reconstruct completely removed nodes (from deleted files or deleted classes)
  for (const [baseId, baseNode] of baseNodesById.entries()) {
    if (
      baseNode.kind === "external" ||
      headNodeIds.has(baseId) ||
      matchedBaseNodeIds.has(baseId)
    ) {
      continue;
    }
    const baseDiff =
      diffRecords.get(baseNode.filePath) ?? diffByBasePath.get(baseNode.filePath);
    if (!baseDiff) {
      continue;
    }
    const removedClone: ArchNode = {
      ...baseNode,
      diffStatus: "removed",
      inBlastRadius: true,
      diffHunk: baseDiff.hunks,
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
    const srcFilePath = finalNodeMap.get(baseEdge.source)!.filePath;
    const srcDiff =
      diffRecords.has(srcFilePath) || diffByBasePath.has(srcFilePath);
    const dstNode = finalNodeMap.get(baseEdge.target)!;
    const dstDiff =
      dstNode.kind === "external" ||
      diffRecords.has(dstNode.filePath) ||
      diffByBasePath.has(dstNode.filePath);
    if (srcDiff || dstDiff) {
      headGraph.edges.push({
        ...baseEdge,
        diffStatus: "removed"
      });
    }
  }

  const proseContext: GraphProseContext = { target, commitNotesByFile };
  localizeGraphProse(headGraph, proseContext, options?.language ?? DEFAULT_LANGUAGE);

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

  const allFilePaths = headEntries.map((e) => e.path);
  const subsystems = detectSubsystems(
    headGraph.nodes,
    allFilePaths,
    manifestPaths
  );

  return {
    graph: {
      totalFiles: headEntries.length,
      nodes: headGraph.nodes,
      edges: headGraph.edges,
      allFilePaths,
      subsystems
    },
    parsedHeadFiles,
    headFileVersions: new Map(headEntries.map((e) => [e.path, e.blobSha])),
    diffRecords,
    proseContext
  };
}
