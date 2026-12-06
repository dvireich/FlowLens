import path from "node:path";
import type {
  ArchitectureLayer,
  ArchNode,
  ArchNodeKind,
  MemberField,
  MemberMethod,
  SourceLanguage
} from "../types.js";

export interface RawCallRef {
  sourceNodeId: string;
  sourceMethodName?: string;
  receiverName?: string;
  targetName: string;
  line: number;
}

export interface RawExternalCall {
  sourceNodeId: string;
  sourceMethodName?: string;
  externalCategory: string;
  externalLabel: string;
  hasTryCatch: boolean;
  line: number;
}

export interface DiRegistration {
  interfaceName: string;
  implementationName: string;
  filePath: string;
}

export interface ParsedFileResult {
  filePath: string;
  language: SourceLanguage;
  nodes: ArchNode[];
  imports: string[];
  calls: RawCallRef[];
  externalCalls: RawExternalCall[];
  diRegistrations: DiRegistration[];
}

export function detectLanguage(filePath: string): SourceLanguage {
  const ext = path.posix.extname(filePath.replace(/\\/g, "/")).toLowerCase();
  if (ext === ".cs") return "csharp";
  if (ext === ".ts" || ext === ".tsx") return "typescript";
  if (ext === ".js" || ext === ".jsx" || ext === ".mjs" || ext === ".cjs") {
    return "javascript";
  }
  if (ext === ".py") return "python";
  return "other";
}

export function classifyLayer(
  filePath: string,
  symbolName: string,
  kind: ArchNodeKind,
  content: string
): ArchitectureLayer {
  const norm = filePath.replace(/\\/g, "/").toLowerCase();
  const lowerName = symbolName.toLowerCase();

  if (
    norm.includes("/ui/") ||
    norm.includes("/components/") ||
    norm.includes("/pages/") ||
    norm.includes("/views/") ||
    norm.includes("/frontend/") ||
    norm.endsWith(".tsx") ||
    norm.endsWith(".jsx")
  ) {
    return "presentation";
  }

  if (
    norm.includes("/controllers/") ||
    norm.includes("/endpoints/") ||
    norm.includes("/routes/") ||
    norm.includes("/api/") ||
    norm.includes("/mcp/") ||
    norm.includes("/server/") ||
    norm.endsWith("cli.ts") ||
    norm.endsWith("extension.ts") ||
    kind === "controller" ||
    lowerName.endsWith("controller") ||
    lowerName.endsWith("endpoint") ||
    lowerName.endsWith("router") ||
    content.includes("[ApiController]") ||
    content.includes("@Controller")
  ) {
    return "api";
  }

  if (
    norm.includes("/repositories/") ||
    norm.includes("/persistence/") ||
    norm.includes("/data/") ||
    norm.includes("/infra/") ||
    norm.includes("/infrastructure/") ||
    norm.includes("/adapters/") ||
    norm.includes("/gateways/") ||
    kind === "repository" ||
    lowerName.endsWith("repository") ||
    lowerName.endsWith("dbcontext") ||
    lowerName.endsWith("gateway") ||
    lowerName.endsWith("client") ||
    lowerName.includes("git")
  ) {
    return "infrastructure";
  }

  if (
    norm.includes("/services/") ||
    norm.includes("/application/") ||
    norm.includes("/usecases/") ||
    norm.includes("/handlers/") ||
    norm.includes("/orchestrat") ||
    norm.includes("/analyzer/") ||
    kind === "service" ||
    lowerName.endsWith("service") ||
    lowerName.endsWith("handler") ||
    lowerName.endsWith("orchestrator") ||
    lowerName.endsWith("synthesizer") ||
    lowerName.endsWith("resolver") ||
    lowerName.endsWith("bridge") ||
    lowerName.endsWith("engine")
  ) {
    return "application";
  }

  if (
    norm.includes("/types") ||
    norm.includes("/shared/") ||
    norm.includes("/common/") ||
    norm.includes("/utils/") ||
    lowerName.endsWith("options") ||
    lowerName.endsWith("config") ||
    lowerName.endsWith("types")
  ) {
    return "shared";
  }

  return "domain";
}

function findMatchingBraceLine(lines: string[], startIndex: number): number {
  let depth = 0;
  let seenOpen = false;
  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === "{") {
        depth += 1;
        seenOpen = true;
      } else if (ch === "}") {
        depth -= 1;
        if (seenOpen && depth <= 0) {
          return i + 1;
        }
      }
    }
    if (!seenOpen && line.trim().endsWith(";") && i > startIndex) {
      return i + 1;
    }
  }
  return Math.min(lines.length, startIndex + 25);
}

function extractLeadingDocComment(lines: string[], zeroBasedLine: number): string {
  const collected: string[] = [];
  for (let i = zeroBasedLine - 1; i >= Math.max(0, zeroBasedLine - 10); i--) {
    const trimmed = lines[i].trim();
    if (
      trimmed.startsWith("///") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("/**") ||
      trimmed.startsWith("*/") ||
      trimmed.startsWith("//") ||
      trimmed.startsWith("#")
    ) {
      const cleaned = trimmed
        .replace(/^\/\/\/?\s?/, "")
        .replace(/^\/\*\*?\s?/, "")
        .replace(/^\*\/$/, "")
        .replace(/^\*\s?/, "")
        .replace(/^#\s?/, "")
        .replace(/<\/?summary>/gi, "")
        .trim();
      if (cleaned && !cleaned.startsWith("@")) {
        collected.unshift(cleaned);
      }
    } else if (trimmed.startsWith("[") || trimmed.startsWith("@")) {
      continue;
    } else {
      break;
    }
  }
  return collected.join(" ").slice(0, 220);
}

function humanizeIdentifier(name: string): string {
  return name
    .replace(/^I([A-Z])/, "$1")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
}

function synthesizeRolePhrase(
  symbolName: string,
  kind: ArchNodeKind,
  layer: ArchitectureLayer
): string {
  const lower = symbolName.toLowerCase();
  if (kind === "interface") return "Service Contract & Boundary";
  if (kind === "controller" || lower.includes("controller") || lower.includes("router")) {
    return "API Ingress & Request Routing";
  }
  if (lower.includes("mcp")) return "MCP Protocol Server";
  if (lower.includes("http") || lower.includes("server")) return "Loopback HTTP & SSE Host";
  if (lower.includes("cli")) return "Command-Line Entrypoint";
  if (lower.includes("extension") || lower.includes("canvas")) {
    return "Copilot Canvas & Tool Bridge";
  }
  if (lower.includes("resolver") || lower.includes("target")) {
    return "Target, PR & Branch Resolution";
  }
  if (lower.includes("parser") || lower.includes("analyzer")) {
    return "Polyglot AST & Call Extraction";
  }
  if (lower.includes("diff")) return "Semantic Git Diff & Blast Radius";
  if (lower.includes("synthesizer") || lower.includes("flow")) {
    return "System Flow Stage Synthesis";
  }
  if (lower.includes("improvement") || lower.includes("hotspot")) {
    return "Architectural Hotspot Detector";
  }
  if (lower.includes("forge") || lower.includes("github") || lower.includes("azdo")) {
    return "GitHub & Azure DevOps Client";
  }
  if (lower.includes("agent") || lower.includes("bridge") || lower.includes("ai")) {
    return "AI Q&A & Worktree PR Runner";
  }
  if (lower.includes("setting") || lower.includes("config")) {
    return "Configuration & Secret Store";
  }
  if (lower.includes("fraud") || lower.includes("risk") || lower.includes("validat")) {
    return "Policy & Risk Validation";
  }
  if (lower.includes("orchestrat") || lower.includes("workflow")) {
    return "Core Workflow Orchestration";
  }
  if (kind === "repository" || lower.includes("repo") || lower.includes("ledger") || lower.includes("store")) {
    return "Data Persistence & Storage";
  }
  if (layer === "presentation" || kind === "component") {
    return "Interactive UI View Component";
  }
  if (layer === "domain" || kind === "record") {
    return "Domain Entity & Rules";
  }
  if (layer === "infrastructure") {
    return "Infrastructure & System Adapter";
  }
  if (layer === "shared") {
    return "Shared Contracts & Helpers";
  }
  return `${humanizeIdentifier(symbolName)} Service`;
}

function synthesizeFunctionalSummary(params: {
  name: string;
  kind: ArchNodeKind;
  layer: ArchitectureLayer;
  docComment?: string;
  methods: MemberMethod[];
  fields: MemberField[];
}): string {
  const { name, kind, layer, docComment, methods, fields } = params;
  if (docComment && docComment.trim().length >= 18) {
    return docComment.trim();
  }

  const publicMethods = methods
    .map((m) => m.name)
    .filter((m) => m !== "entrypoint" && !m.startsWith("_"));
  const topMethods = publicMethods.slice(0, 3).map((m) => `${m}()`);

  const collaborators = Array.from(
    new Set(
      [
        ...fields
          .map((f) => f.typeName.replace(/<.*>$/, "").replace(/\?$/, "").trim())
          .filter(
            (t) =>
              t.length > 2 &&
              !/^(string|number|boolean|int|decimal|float|double|void|any|unknown|Date|interface|type)$/i.test(
                t
              )
          ),
        ...methods.flatMap((m) =>
          m.callsInternal.map((c) => c.split(".")[0]).filter((c) => c.length > 2)
        )
      ].filter((c) => c !== name)
    )
  ).slice(0, 3);

  const externals = Array.from(
    new Set(methods.flatMap((m) => m.callsExternal))
  ).slice(0, 2);

  if (kind === "interface") {
    return topMethods.length > 0
      ? `Defines the ${humanizeIdentifier(name)} contract (${topMethods.join(
          ", "
        )}) decoupling callers from concrete implementations.`
      : `Defines the ${humanizeIdentifier(name)} abstraction boundary across layers.`;
  }

  const parts: string[] = [];
  if (topMethods.length > 0) {
    const actionVerb =
      layer === "presentation"
        ? "Renders interactive UI state and handles"
        : layer === "api"
          ? "Handles incoming requests via"
          : layer === "infrastructure"
            ? "Executes infrastructure operations through"
            : layer === "domain"
              ? "Enforces domain logic and invariants via"
              : "Coordinates core workflow operations through";
    parts.push(`${actionVerb} ${topMethods.join(", ")}`);
  } else if (fields.length > 0) {
    parts.push(
      `Models ${fields
        .slice(0, 3)
        .map((f) => f.name)
        .join(", ")} data contracts`
    );
  } else {
    parts.push(`Implements ${humanizeIdentifier(name).toLowerCase()} logic in the ${layer} layer`);
  }

  if (collaborators.length > 0) {
    parts.push(`delegating across ${collaborators.join(", ")}`);
  }
  if (externals.length > 0) {
    parts.push(`and interfacing with ${externals.join(" & ")}`);
  }

  return `${parts.join(", ")}.`;
}

const EXTERNAL_PATTERNS: Array<{
  regex: RegExp;
  category: string;
  label: string;
}> = [
  {
    regex: /\b(?:HttpClient|fetch|axios)\b/,
    category: "ext:http",
    label: "External HTTP / REST API"
  },
  {
    regex: /\b(?:DbContext|SqlConnection|Npgsql|PrismaClient|mongoose|sqlite|SELECT\s+.+\s+FROM|INSERT\s+INTO)\b/i,
    category: "ext:database",
    label: "Database / Persistence Store"
  },
  {
    regex: /\b(?:runCmd\(\s*["']git["']|execFile\([^)]*["']git["']|\bgit\s+(?:diff|fetch|clone|worktree))\b/,
    category: "ext:git",
    label: "Git VCS Engine"
  },
  {
    regex: /\b(?:runCmd\(\s*["']gh["']|execFile\([^)]*["']gh["']|\bgh\s+pr\b)/,
    category: "ext:github",
    label: "GitHub CLI / API"
  },
  {
    regex: /\b(?:copilot-sdk|joinSession|createCanvas|runCmd\(\s*["'](?:copilot|claude)["'])\b/,
    category: "ext:agent",
    label: "Copilot / Claude Agent Runtime"
  },
  {
    regex: /\b(?:fs\.(?:readFile|writeFile|readdir|watch|cpSync|mkdirSync)|File\.(?:ReadAll|WriteAll)|FileSystemWatcher)\b/,
    category: "ext:filesystem",
    label: "Local File System"
  },
  {
    regex: /\b(?:ServiceBus|RabbitMQ|Kafka|Redis|S3Client|BlobServiceClient)\b/,
    category: "ext:cloud",
    label: "Cloud Queue / Blob Service"
  }
];

function scanMethodCallsAndExternals(
  nodeId: string,
  methodName: string | undefined,
  bodyLines: string[],
  startLine: number,
  fieldTypeMap: Map<string, string>,
  callsOut: RawCallRef[],
  externalsOut: RawExternalCall[],
  methodInternalOut: string[],
  methodExternalOut: string[]
): void {
  const fullBody = bodyLines.join("\n");
  const hasTryCatch = /\btry\s*\{|\btry\s*:|\.catch\s*\(/.test(fullBody);

  for (const ext of EXTERNAL_PATTERNS) {
    const matchIndex = bodyLines.findIndex((l) => ext.regex.test(l));
    if (matchIndex !== -1) {
      externalsOut.push({
        sourceNodeId: nodeId,
        sourceMethodName: methodName,
        externalCategory: ext.category,
        externalLabel: ext.label,
        hasTryCatch,
        line: startLine + matchIndex
      });
      if (!methodExternalOut.includes(ext.label)) {
        methodExternalOut.push(ext.label);
      }
    }
  }

  const ignoredVerbs = new Set([
    "if",
    "for",
    "while",
    "switch",
    "catch",
    "return",
    "new",
    "typeof",
    "sizeof",
    "nameof",
    "await",
    "throw",
    "super",
    "console",
    "Math",
    "JSON",
    "Object",
    "Array",
    "Promise",
    "String",
    "Number",
    "Boolean",
    "Set",
    "Map",
    "Date",
    "RegExp",
    "Error",
    "path",
    "fs"
  ]);

  const seenCalls = new Set<string>();

  for (let idx = 0; idx < bodyLines.length; idx++) {
    const line = bodyLines[idx];
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*")) {
      continue;
    }

    // Receiver calls: _repo.Save(), this.svc.Run(), OrderHelper.Validate()
    const memberCallRegex =
      /(?:this\.)?([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    let m: RegExpExecArray | null;
    while ((m = memberCallRegex.exec(line)) !== null) {
      const rawReceiver = m[1];
      const calleeMethod = m[2];
      if (ignoredVerbs.has(rawReceiver) || ignoredVerbs.has(calleeMethod)) {
        continue;
      }
      const mappedType =
        fieldTypeMap.get(rawReceiver) ??
        fieldTypeMap.get(`_${rawReceiver}`) ??
        rawReceiver;
      const key = `${mappedType}.${calleeMethod}`;
      if (!seenCalls.has(key)) {
        seenCalls.add(key);
        callsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          receiverName: mappedType,
          targetName: calleeMethod,
          line: startLine + idx
        });
        methodInternalOut.push(key);
      }
    }

    // Direct function / constructor calls: analyzeWorkspace(...), new SqlOrderRepo(...)
    const directCallRegex = /\b(?:new\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    while ((m = directCallRegex.exec(line)) !== null) {
      const fnName = m[1];
      if (
        ignoredVerbs.has(fnName) ||
        fnName === methodName ||
        fnName.length < 3
      ) {
        continue;
      }
      if (!seenCalls.has(fnName)) {
        seenCalls.add(fnName);
        callsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          targetName: fnName,
          line: startLine + idx
        });
      }
    }
  }
}

function inferNodeKind(
  declaredKind: string,
  symbolName: string,
  filePath: string
): ArchNodeKind {
  const lower = symbolName.toLowerCase();
  if (declaredKind === "interface") return "interface";
  if (declaredKind === "record" || declaredKind === "struct") return "record";
  if (lower.endsWith("controller") || lower.endsWith("endpoint")) return "controller";
  if (lower.endsWith("repository") || lower.endsWith("store") || lower.endsWith("dbcontext")) {
    return "repository";
  }
  if (
    lower.endsWith("service") ||
    lower.endsWith("handler") ||
    lower.endsWith("orchestrator") ||
    lower.endsWith("resolver") ||
    lower.endsWith("synthesizer") ||
    lower.endsWith("engine")
  ) {
    return "service";
  }
  if (filePath.endsWith(".tsx") || filePath.endsWith(".jsx")) {
    return "component";
  }
  if (declaredKind === "module") return "module";
  return "class";
}

function parseCSharpFile(filePath: string, content: string): ParsedFileResult {
  const lines = content.split(/\r?\n/);
  const nodes: ArchNode[] = [];
  const imports: string[] = [];
  const calls: RawCallRef[] = [];
  const externalCalls: RawExternalCall[] = [];
  const diRegistrations: DiRegistration[] = [];

  for (const line of lines) {
    const usingMatch = line.match(/^\s*using\s+([A-Za-z0-9_.]+)\s*;/);
    if (usingMatch) {
      imports.push(usingMatch[1]);
    }
    const diMatch = line.match(
      /\bAdd(?:Scoped|Transient|Singleton)\s*<\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)\s*>/
    );
    if (diMatch) {
      diRegistrations.push({
        interfaceName: diMatch[1],
        implementationName: diMatch[2],
        filePath
      });
    }
  }

  const typeRegex =
    /^\s*(?:public|internal|private|protected|sealed|abstract|partial|static|\s)*\b(class|interface|record|struct)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?(?:\s*\(([^)]*)\))?(?:\s*:\s*([^{]+))?/;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(typeRegex);
    if (!match) {
      continue;
    }
    const rawKind = match[1];
    const typeName = match[2];
    const primaryCtorParams = match[3] ?? "";
    const baseListRaw = match[4] ?? "";
    const startLine = i + 1;
    const endLine = findMatchingBraceLine(lines, i);
    const kind = inferNodeKind(rawKind, typeName, filePath);
    const layer = classifyLayer(filePath, typeName, kind, content);
    const nodeId = `${filePath}::${typeName}`;

    const implementsInterfaces = baseListRaw
      .split(",")
      .map((s) => s.trim().replace(/<.*>$/, ""))
      .filter((s) => s.length > 0 && !s.includes("("));

    const fields: MemberField[] = [];
    const fieldTypeMap = new Map<string, string>();

    if (primaryCtorParams.trim()) {
      for (const param of primaryCtorParams.split(",")) {
        const pm = param.trim().match(/([A-Za-z0-9_<>?]+)\s+([A-Za-z_][A-Za-z0-9_]*)$/);
        if (pm) {
          const cleanType = pm[1].replace(/<.*>$/, "").replace(/\?$/, "");
          fields.push({
            name: pm[2],
            typeName: pm[1],
            visibility: "ctor",
            line: startLine,
            diffStatus: "unchanged"
          });
          fieldTypeMap.set(pm[2], cleanType);
        }
      }
    }

    const methods: MemberMethod[] = [];
    const typeBodyLines = lines.slice(i + 1, endLine - 1);

    const propOrFieldRegex =
      /^\s*(public|private|protected|internal)?\s*(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_<>?[\]]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:\{\s*get;|;|=)/;
    const methodRegex =
      /^\s*(public|private|protected|internal)?\s*(?:static\s+|virtual\s+|override\s+|async\s+)*([A-Za-z_][A-Za-z0-9_<>?[\]]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/;
    const ctorRegex = new RegExp(
      `^\\s*(?:public|private|protected|internal)\\s+${typeName}\\s*\\(([^)]*)\\)`
    );

    for (let relIdx = 0; relIdx < typeBodyLines.length; relIdx++) {
      const absIdx = i + 1 + relIdx;
      const line = typeBodyLines[relIdx];

      const ctorMatch = line.match(ctorRegex);
      if (ctorMatch) {
        const params = ctorMatch[1];
        for (const p of params.split(",")) {
          const pm = p.trim().match(/([A-Za-z0-9_<>?]+)\s+([A-Za-z_][A-Za-z0-9_]*)$/);
          if (pm) {
            const cleanType = pm[1].replace(/<.*>$/, "").replace(/\?$/, "");
            fieldTypeMap.set(pm[2], cleanType);
            if (!fields.some((f) => f.name === pm[2] || f.name === `_${pm[2]}`)) {
              fields.push({
                name: pm[2],
                typeName: pm[1],
                visibility: "injected",
                line: absIdx + 1,
                diffStatus: "unchanged"
              });
            }
          }
        }
        continue;
      }

      const fieldMatch = line.match(propOrFieldRegex);
      if (
        fieldMatch &&
        !line.includes("(") &&
        !["return", "var", "await", "throw", "using"].includes(fieldMatch[2])
      ) {
        const cleanType = fieldMatch[2].replace(/<.*>$/, "").replace(/\?$/, "");
        fields.push({
          name: fieldMatch[3],
          typeName: fieldMatch[2],
          visibility: fieldMatch[1] ?? "private",
          line: absIdx + 1,
          diffStatus: "unchanged"
        });
        fieldTypeMap.set(fieldMatch[3], cleanType);
        continue;
      }

      const mMatch = line.match(methodRegex);
      if (
        mMatch &&
        !["if", "for", "foreach", "while", "switch", "catch", "using"].includes(mMatch[3]) &&
        mMatch[3] !== typeName
      ) {
        const mStart = absIdx + 1;
        const mEnd =
          kind === "interface" || line.trim().endsWith(";")
            ? mStart
            : findMatchingBraceLine(lines, absIdx);
        const mBody = lines.slice(absIdx, mEnd);
        const callsInternal: string[] = [];
        const callsExternal: string[] = [];
        scanMethodCallsAndExternals(
          nodeId,
          mMatch[3],
          mBody,
          mStart,
          fieldTypeMap,
          calls,
          externalCalls,
          callsInternal,
          callsExternal
        );

        const doc = extractLeadingDocComment(lines, absIdx);
        methods.push({
          id: `${nodeId}#${mMatch[3]}`,
          name: mMatch[3],
          signature: `${mMatch[3]}(${mMatch[4].trim()})`,
          returnType: mMatch[2],
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary: doc || `${humanizeIdentifier(mMatch[3])} -> ${mMatch[2]}`,
          codeSnippet: mBody.slice(0, 35).join("\n"),
          callsInternal,
          callsExternal
        });
        relIdx += Math.max(0, mEnd - mStart);
      }
    }

    const doc = extractLeadingDocComment(lines, i);
    nodes.push({
      id: nodeId,
      name: typeName,
      role: synthesizeRolePhrase(typeName, kind, layer),
      kind,
      language: "csharp",
      layer,
      filePath,
      startLine,
      endLine,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: synthesizeFunctionalSummary({
        name: typeName,
        kind,
        layer,
        docComment: doc,
        methods,
        fields
      }),
      codeSnippet: lines.slice(i, Math.min(endLine, i + 45)).join("\n"),
      implementsInterfaces,
      fields,
      methods,
      improvementIds: []
    });
  }

  return {
    filePath,
    language: "csharp",
    nodes,
    imports,
    calls,
    externalCalls,
    diRegistrations
  };
}

function parseTsJsFile(
  filePath: string,
  content: string,
  language: "typescript" | "javascript"
): ParsedFileResult {
  const lines = content.split(/\r?\n/);
  const nodes: ArchNode[] = [];
  const imports: string[] = [];
  const calls: RawCallRef[] = [];
  const externalCalls: RawExternalCall[] = [];
  const diRegistrations: DiRegistration[] = [];

  const importedSymbolMap = new Map<string, string>();

  const multiLineImportRegex =
    /\bimport\s+(?:type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  let impMatch: RegExpExecArray | null;
  while ((impMatch = multiLineImportRegex.exec(content)) !== null) {
    const clause = impMatch[1];
    const spec = impMatch[2];
    imports.push(spec);
    const braceMatch = clause.match(/\{([\s\S]*?)\}/);
    if (braceMatch) {
      for (const token of braceMatch[1].split(",")) {
        const clean = token
          .replace(/\btype\s+/, "")
          .trim()
          .split(/\s+as\s+/)
          .pop()
          ?.trim();
        if (clean) {
          importedSymbolMap.set(clean, spec);
        }
      }
    }
  }

  // 1. Parse explicit classes & major interfaces
  const classOrInterfaceRegex =
    /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(class|interface)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?(?:\s+extends\s+([A-Za-z0-9_.,\s<>]+))?(?:\s+implements\s+([A-Za-z0-9_.,\s<>]+))?\s*\{/;

  const coveredLines = new Set<number>();

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(classOrInterfaceRegex);
    if (!m) {
      continue;
    }
    const rawKind = m[1];
    const typeName = m[2];
    const extendsPart = m[3] ?? "";
    const implPart = m[4] ?? "";

    // Only promote TypeScript interfaces to standalone graph nodes when they represent
    // architectural service/port contracts (e.g. IOrderService, PaymentGateway); fold
    // data/options/props/handler interfaces into their module so graphs stay crystal-clear.
    const endLine = findMatchingBraceLine(lines, i);
    const isArchitecturalInterface =
      /^I[A-Z]/.test(typeName) ||
      /(?:Service|Repository|Gateway|Client|Store|Engine|Orchestrator|Bus)$/i.test(
        typeName
      );
    if (rawKind === "interface" && !isArchitecturalInterface) {
      continue;
    }

    for (let ln = i + 1; ln <= endLine; ln++) {
      coveredLines.add(ln);
    }

    const startLine = i + 1;
    const kind = inferNodeKind(rawKind, typeName, filePath);
    const layer = classifyLayer(filePath, typeName, kind, content);
    const nodeId = `${filePath}::${typeName}`;

    const implementsInterfaces = [...extendsPart.split(","), ...implPart.split(",")]
      .map((s) => s.trim().replace(/<.*>$/, ""))
      .filter((s) => s.length > 0);

    const fields: MemberField[] = [];
    const fieldTypeMap = new Map<string, string>();
    const methods: MemberMethod[] = [];

    for (let absIdx = i + 1; absIdx < endLine - 1; absIdx++) {
      const line = lines[absIdx];
      const fieldMatch = line.match(
        /^\s*(?:public|private|protected|readonly|\s)*([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*([A-Za-z0-9_<>[\]|&\s]+?)\s*[;=]/
      );
      if (fieldMatch && !line.includes("(")) {
        const cleanType = fieldMatch[2].trim().replace(/<.*>$/, "");
        fields.push({
          name: fieldMatch[1],
          typeName: fieldMatch[2].trim(),
          line: absIdx + 1,
          diffStatus: "unchanged"
        });
        fieldTypeMap.set(fieldMatch[1], cleanType);
        continue;
      }

      const ctorParamRegex =
        /\b(?:private|public|protected|readonly)\s+(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z0-9_<>]+)/g;
      if (line.includes("constructor")) {
        let cm: RegExpExecArray | null;
        while ((cm = ctorParamRegex.exec(line)) !== null) {
          const cleanType = cm[2].replace(/<.*>$/, "");
          fields.push({
            name: cm[1],
            typeName: cm[2],
            visibility: "injected",
            line: absIdx + 1,
            diffStatus: "unchanged"
          });
          fieldTypeMap.set(cm[1], cleanType);
        }
      }

      const methodMatch = line.match(
        /^\s*(?:public|private|protected|async|static|\s)*([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)(?:\s*:\s*([^{;]+))?\s*[{;]/
      );
      if (
        methodMatch &&
        !["if", "for", "while", "switch", "catch", "constructor"].includes(
          methodMatch[1]
        )
      ) {
        const mStart = absIdx + 1;
        const mEnd = line.trim().endsWith(";")
          ? mStart
          : findMatchingBraceLine(lines, absIdx);
        const mBody = lines.slice(absIdx, mEnd);
        const callsInternal: string[] = [];
        const callsExternal: string[] = [];
        scanMethodCallsAndExternals(
          nodeId,
          methodMatch[1],
          mBody,
          mStart,
          fieldTypeMap,
          calls,
          externalCalls,
          callsInternal,
          callsExternal
        );
        methods.push({
          id: `${nodeId}#${methodMatch[1]}`,
          name: methodMatch[1],
          signature: `${methodMatch[1]}(${methodMatch[2].trim()})`,
          returnType: methodMatch[3]?.trim(),
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary:
            extractLeadingDocComment(lines, absIdx) ||
            humanizeIdentifier(methodMatch[1]),
          codeSnippet: mBody.slice(0, 35).join("\n"),
          callsInternal,
          callsExternal
        });
        absIdx = Math.max(absIdx, mEnd - 1);
      }
    }

    nodes.push({
      id: nodeId,
      name: typeName,
      role: synthesizeRolePhrase(typeName, kind, layer),
      kind,
      language,
      layer,
      filePath,
      startLine,
      endLine,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: synthesizeFunctionalSummary({
        name: typeName,
        kind,
        layer,
        docComment: extractLeadingDocComment(lines, i),
        methods,
        fields
      }),
      codeSnippet: lines.slice(i, Math.min(endLine, i + 45)).join("\n"),
      implementsInterfaces,
      fields,
      methods,
      improvementIds: []
    });
  }

  // 2. Module-level exported/top-level functions, React components & data contracts
  const baseFileName = path.posix
    .basename(filePath.replace(/\\/g, "/"))
    .replace(/\.[A-Za-z0-9]+$/, "");
  const moduleDisplayName =
    baseFileName === "index"
      ? `${path.posix.basename(path.posix.dirname(filePath.replace(/\\/g, "/")))}/index`
      : baseFileName;

  const moduleMethods: MemberMethod[] = [];
  const moduleFields: MemberField[] = [];
  const moduleNodeId = `${filePath}::${moduleDisplayName}`;

  const fnRegex =
    /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:<[^>]*>)?\s*\(([^)]*)\)(?:\s*:\s*([^{]+))?/;
  const arrowFnRegex =
    /^\s*(?:export\s+)?const\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*[^=]+)?=\s*(?:async\s*)?\(([^)]*)\)\s*(?::\s*[^=]+)?=>/;
  const exportedInterfaceRegex =
    /^\s*export\s+(?:interface|type)\s+([A-Za-z_][A-Za-z0-9_]*)/;

  for (let i = 0; i < lines.length; i++) {
    if (coveredLines.has(i + 1)) {
      continue;
    }
    const line = lines[i];

    const ifaceMatch = line.match(exportedInterfaceRegex);
    if (ifaceMatch) {
      moduleFields.push({
        name: ifaceMatch[1],
        typeName: line.includes("interface ") ? "interface" : "type",
        visibility: "export",
        line: i + 1,
        diffStatus: "unchanged"
      });
      continue;
    }

    const fnMatch = line.match(fnRegex) ?? line.match(arrowFnRegex);
    if (fnMatch) {
      const fnName = fnMatch[1];
      const fnParams = fnMatch[2] ?? "";
      const fnRet = fnMatch[3]?.trim();
      const mStart = i + 1;
      const mEnd = findMatchingBraceLine(lines, i);
      const mBody = lines.slice(i, mEnd);
      const callsInternal: string[] = [];
      const callsExternal: string[] = [];
      scanMethodCallsAndExternals(
        moduleNodeId,
        fnName,
        mBody,
        mStart,
        importedSymbolMap,
        calls,
        externalCalls,
        callsInternal,
        callsExternal
      );
      moduleMethods.push({
        id: `${moduleNodeId}#${fnName}`,
        name: fnName,
        signature: `${fnName}(${fnParams.trim()})`,
        returnType: fnRet,
        startLine: mStart,
        endLine: mEnd,
        diffStatus: "unchanged",
        summary:
          extractLeadingDocComment(lines, i) || humanizeIdentifier(fnName),
        codeSnippet: mBody.slice(0, 35).join("\n"),
        callsInternal,
        callsExternal
      });
      i = Math.max(i, mEnd - 1);
    }
  }

  if (moduleMethods.length > 0 || (nodes.length === 0 && moduleFields.length > 0)) {
    const kind = inferNodeKind("module", moduleDisplayName, filePath);
    const layer = classifyLayer(filePath, moduleDisplayName, kind, content);

    // Also scan top-level script body if there were no named functions (e.g. CLI / extension entrypoint)
    if (moduleMethods.length === 0) {
      scanMethodCallsAndExternals(
        moduleNodeId,
        undefined,
        lines,
        1,
        importedSymbolMap,
        calls,
        externalCalls,
        [],
        []
      );
    }

    nodes.push({
      id: moduleNodeId,
      name: moduleDisplayName,
      role: synthesizeRolePhrase(moduleDisplayName, kind, layer),
      kind,
      language,
      layer,
      filePath,
      startLine: 1,
      endLine: lines.length,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: synthesizeFunctionalSummary({
        name: moduleDisplayName,
        kind,
        layer,
        docComment: extractLeadingDocComment(lines, 0),
        methods: moduleMethods,
        fields: moduleFields
      }),
      codeSnippet: lines.slice(0, 45).join("\n"),
      implementsInterfaces: [],
      fields: moduleFields.slice(0, 18),
      methods: moduleMethods,
      improvementIds: []
    });
  } else if (nodes.length === 0 && lines.length > 0) {
    // Top-level entrypoint script (e.g.cli/extension wiring)
    const kind = inferNodeKind("module", moduleDisplayName, filePath);
    const layer = classifyLayer(filePath, moduleDisplayName, kind, content);
    const callsInternal: string[] = [];
    const callsExternal: string[] = [];
    scanMethodCallsAndExternals(
      moduleNodeId,
      "main",
      lines,
      1,
      importedSymbolMap,
      calls,
      externalCalls,
      callsInternal,
      callsExternal
    );
    nodes.push({
      id: moduleNodeId,
      name: moduleDisplayName,
      kind,
      language,
      layer,
      filePath,
      startLine: 1,
      endLine: lines.length,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: `${humanizeIdentifier(moduleDisplayName)} entrypoint module`,
      codeSnippet: lines.slice(0, 45).join("\n"),
      implementsInterfaces: [],
      fields: [],
      methods: [
        {
          id: `${moduleNodeId}#entrypoint`,
          name: "entrypoint",
          signature: "entrypoint()",
          startLine: 1,
          endLine: lines.length,
          diffStatus: "unchanged",
          summary: "Module top-level execution",
          codeSnippet: lines.slice(0, 30).join("\n"),
          callsInternal,
          callsExternal
        }
      ],
      improvementIds: []
    });
  }

  return {
    filePath,
    language,
    nodes,
    imports,
    calls,
    externalCalls,
    diRegistrations
  };
}

function parsePythonFile(filePath: string, content: string): ParsedFileResult {
  const lines = content.split(/\r?\n/);
  const nodes: ArchNode[] = [];
  const imports: string[] = [];
  const calls: RawCallRef[] = [];
  const externalCalls: RawExternalCall[] = [];

  for (const line of lines) {
    const imp = line.match(/^\s*(?:from\s+([A-Za-z0-9_.]+)\s+import|import\s+([A-Za-z0-9_.]+))/);
    if (imp) {
      imports.push(imp[1] ?? imp[2]);
    }
  }

  const findPythonBlockEnd = (startIdx: number, baseIndent: number): number => {
    for (let j = startIdx + 1; j < lines.length; j++) {
      const l = lines[j];
      if (!l.trim() || l.trim().startsWith("#")) {
        continue;
      }
      const indent = l.match(/^(\s*)/)?.[1].length ?? 0;
      if (indent <= baseIndent) {
        return j;
      }
    }
    return lines.length;
  };

  const moduleName = path.posix
    .basename(filePath.replace(/\\/g, "/"))
    .replace(/\.py$/, "");
  const moduleNodeId = `${filePath}::${moduleName}`;
  const moduleMethods: MemberMethod[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const clsMatch = line.match(/^class\s+([A-Za-z_][A-Za-z0-9_]*)(?:\(([^)]*)\))?\s*:/);
    if (clsMatch) {
      const clsName = clsMatch[1];
      const bases = (clsMatch[2] ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const endLine = findPythonBlockEnd(i, 0);
      const nodeId = `${filePath}::${clsName}`;
      const kind = inferNodeKind("class", clsName, filePath);
      const layer = classifyLayer(filePath, clsName, kind, content);
      const methods: MemberMethod[] = [];
      const fields: MemberField[] = [];
      const fieldMap = new Map<string, string>();

      for (let j = i + 1; j < endLine; j++) {
        const sub = lines[j];
        const fieldAttr = sub.match(/^\s{4}([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z0-9_[\], ]+)/);
        if (fieldAttr) {
          fields.push({
            name: fieldAttr[1],
            typeName: fieldAttr[2].trim(),
            line: j + 1,
            diffStatus: "unchanged"
          });
          fieldMap.set(fieldAttr[1], fieldAttr[2].trim());
        }
        const defMatch = sub.match(/^\s{4}(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/);
        if (defMatch) {
          const mStart = j + 1;
          const mEnd = findPythonBlockEnd(j, 4);
          const mBody = lines.slice(j, mEnd);
          const callsInternal: string[] = [];
          const callsExternal: string[] = [];
          scanMethodCallsAndExternals(
            nodeId,
            defMatch[1],
            mBody,
            mStart,
            fieldMap,
            calls,
            externalCalls,
            callsInternal,
            callsExternal
          );
          methods.push({
            id: `${nodeId}#${defMatch[1]}`,
            name: defMatch[1],
            signature: `${defMatch[1]}(${defMatch[2].trim()})`,
            startLine: mStart,
            endLine: mEnd,
            diffStatus: "unchanged",
            summary: humanizeIdentifier(defMatch[1]),
            codeSnippet: mBody.slice(0, 30).join("\n"),
            callsInternal,
            callsExternal
          });
          j = Math.max(j, mEnd - 1);
        }
      }

      nodes.push({
        id: nodeId,
        name: clsName,
        kind,
        language: "python",
        layer,
        filePath,
        startLine: i + 1,
        endLine,
        diffStatus: "unchanged",
        inBlastRadius: false,
        summary: `${humanizeIdentifier(clsName)} (${kind} in ${layer} layer)`,
        codeSnippet: lines.slice(i, Math.min(endLine, i + 40)).join("\n"),
        implementsInterfaces: bases,
        fields,
        methods,
        improvementIds: []
      });
      i = Math.max(i, endLine - 1);
      continue;
    }

    const topDefMatch = line.match(/^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/);
    if (topDefMatch) {
      const mStart = i + 1;
      const mEnd = findPythonBlockEnd(i, 0);
      const mBody = lines.slice(i, mEnd);
      const callsInternal: string[] = [];
      const callsExternal: string[] = [];
      scanMethodCallsAndExternals(
        moduleNodeId,
        topDefMatch[1],
        mBody,
        mStart,
        new Map(),
        calls,
        externalCalls,
        callsInternal,
        callsExternal
      );
      moduleMethods.push({
        id: `${moduleNodeId}#${topDefMatch[1]}`,
        name: topDefMatch[1],
        signature: `${topDefMatch[1]}(${topDefMatch[2].trim()})`,
        startLine: mStart,
        endLine: mEnd,
        diffStatus: "unchanged",
        summary: humanizeIdentifier(topDefMatch[1]),
        codeSnippet: mBody.slice(0, 30).join("\n"),
        callsInternal,
        callsExternal
      });
      i = Math.max(i, mEnd - 1);
    }
  }

  if (moduleMethods.length > 0 || nodes.length === 0) {
    const layer = classifyLayer(filePath, moduleName, "module", content);
    nodes.push({
      id: moduleNodeId,
      name: moduleName,
      kind: "module",
      language: "python",
      layer,
      filePath,
      startLine: 1,
      endLine: lines.length,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: `${humanizeIdentifier(moduleName)} Python module (${moduleMethods.length} functions)`,
      codeSnippet: lines.slice(0, 40).join("\n"),
      implementsInterfaces: [],
      fields: [],
      methods: moduleMethods,
      improvementIds: []
    });
  }

  return {
    filePath,
    language: "python",
    nodes,
    imports,
    calls,
    externalCalls,
    diRegistrations: []
  };
}

function parseGenericFile(filePath: string, content: string): ParsedFileResult {
  const lines = content.split(/\r?\n/);
  const baseName = path.posix
    .basename(filePath.replace(/\\/g, "/"))
    .replace(/\.[A-Za-z0-9]+$/, "");
  const nodeId = `${filePath}::${baseName}`;
  const layer = classifyLayer(filePath, baseName, "module", content);
  const calls: RawCallRef[] = [];
  const externalCalls: RawExternalCall[] = [];
  scanMethodCallsAndExternals(
    nodeId,
    baseName,
    lines,
    1,
    new Map(),
    calls,
    externalCalls,
    [],
    []
  );
  return {
    filePath,
    language: "other",
    nodes: [
      {
        id: nodeId,
        name: baseName,
        kind: "module",
        language: "other",
        layer,
        filePath,
        startLine: 1,
        endLine: lines.length,
        diffStatus: "unchanged",
        inBlastRadius: false,
        summary: `${humanizeIdentifier(baseName)} source module`,
        codeSnippet: lines.slice(0, 40).join("\n"),
        implementsInterfaces: [],
        fields: [],
        methods: [],
        improvementIds: []
      }
    ],
    imports: [],
    calls,
    externalCalls,
    diRegistrations: []
  };
}

export function parseSourceFile(filePath: string, content: string): ParsedFileResult {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const lang = detectLanguage(normalizedPath);
  if (lang === "csharp") {
    return parseCSharpFile(normalizedPath, content);
  }
  if (lang === "typescript" || lang === "javascript") {
    return parseTsJsFile(normalizedPath, content, lang);
  }
  if (lang === "python") {
    return parsePythonFile(normalizedPath, content);
  }
  return parseGenericFile(normalizedPath, content);
}
