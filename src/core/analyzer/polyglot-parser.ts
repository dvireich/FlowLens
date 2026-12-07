import path from "node:path";
import type {
  ArchitectureLayer,
  ArchNode,
  ArchNodeKind,
  DecisionFact,
  DecisionKind,
  ExternalServiceKind,
  MemberField,
  MemberMethod,
  SourceLanguage,
  TriggerKind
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
  serviceKind: ExternalServiceKind;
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
  httpClientPaths?: string[];
  httpServerRoutes?: string[];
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
    (norm.includes("/api/") && !norm.includes("/ui/")) ||
    norm.includes("/mcp/") ||
    norm.includes("/server/") ||
    norm.endsWith("cli.ts") ||
    norm.endsWith("extension.ts") ||
    kind === "controller" ||
    lowerName.endsWith("controller") ||
    lowerName.endsWith("endpoint") ||
    lowerName.endsWith("router") ||
    /^\s*\[ApiController\]/m.test(content) ||
    /^\s*@Controller\b/m.test(content)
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

export function formatArchitecturalTitle(
  symbolName: string,
  kind: ArchNodeKind,
  layer: ArchitectureLayer
): string {
  const lower = symbolName.toLowerCase();
  const exactMap: Record<string, string> = {
    "polyglot-parser": "Multi-Language Code Analyzer",
    "diff-engine": "Semantic Diff & Impact Engine",
    "flow-synthesizer": "System Flow Synthesizer",
    "scenario-synthesizer": "End-to-End Scenario Synthesizer",
    "target-resolver": "Target, Branch & PR Loader",
    "agent-bridge": "AI Q&A & Worktree PR Runner",
    "ai-enricher": "Semantic Flow Enricher",
    "http-server": "Local Web & Live Event Host",
    "mcp-server": "Agent Protocol Bridge (MCP)",
    "ai-provider": "Pluggable AI Model Router",
    "forge-provider": "GitHub & Azure DevOps Client",
    forge: "Multi-Forge PR Connector",
    "settings-store": "Encrypted Settings Store",
    settings: "Workspace Preferences & Auth",
    "git-utils": "Git Object & Diff Reader",
    improvements: "Architectural Hotspot Detector",
    integrations: "Copilot & Claude Installer",
    cli: "Command-Line Entrypoint",
    extension: "GitHub Copilot Canvas Bridge",
    flowlensengine: "Core Workspace Orchestrator",
    app: "Interactive Workspace Shell",
    api: "Frontend Live Sync Client",
    layout: "Spatial Graph & Zoom Engine",
    i18n: "Localization & Directionality",
    demodata: "Sample Architecture Fixture"
  };
  if (exactMap[lower]) {
    return exactMap[lower];
  }

  let base = symbolName.includes("/") ? symbolName.split("/")[0] : symbolName;
  if (kind === "interface" && /^I[A-Z]/.test(base)) {
    base = `${base.slice(1)} Contract`;
  } else if (/Controller$/i.test(base)) {
    base = `${base.replace(/Controller$/i, "")} Request Handler`;
  } else if (/Repository$/i.test(base)) {
    base = `${base.replace(/Repository$/i, "")} Persistence`;
  } else if (/Deprecated|Legacy/i.test(base)) {
    base = base.replace(/Helper|Util|Service/gi, "").trim();
  }

  const words = base
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const lw = w.toLowerCase();
      if (
        ["sql", "http", "sse", "mcp", "cli", "api", "ui", "ai", "pr", "db", "io", "id", "url", "adx"].includes(
          lw
        )
      ) {
        return lw.toUpperCase();
      }
      if (lw === "azdo") return "Azure DevOps";
      return w.charAt(0).toUpperCase() + w.slice(1);
    });

  if (words.length === 1 && layer === "presentation") {
    return `${words[0]} View`;
  }
  return words.join(" ");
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

const LOW_LEVEL_HELPER_PATTERN =
  /^(?:entrypoint|main|init|constructor|render\w*|is[A-Z]\w*|as[A-Z]\w*|to[A-Z]\w*|from[A-Z]\w*|has[A-Z]\w*|walk|clamp|noop|sleep|delay|escape\w*|unescape\w*|mask\w*|clean\w*|slugify\w*|tokenize\w*|strip\w*|ensure\w*|parseOmnibox\w*|findMatching\w*|extractLeading\w*|humanize\w*|readJsonBody|sendJson|fallbackHtml|resolveTextDir|formatTime\w*)$/;

function isMeaningfulDomainMethod(methodName: string): boolean {
  if (!methodName || methodName.startsWith("_") || methodName.length < 4) {
    return false;
  }
  return !LOW_LEVEL_HELPER_PATTERN.test(methodName);
}

function verbToGerund(word: string): string {
  const lower = word.toLowerCase();
  const irregular: Record<string, string> = {
    run: "running",
    get: "retrieving",
    set: "updating",
    put: "saving",
    add: "adding",
    ask: "answering questions on",
    pin: "pinning",
    map: "mapping",
    log: "logging",
    fit: "fitting"
  };
  if (irregular[lower]) return irregular[lower];
  if (lower.endsWith("ie")) return `${lower.slice(0, -2)}ying`;
  if (lower.endsWith("e") && !lower.endsWith("ee")) {
    return `${lower.slice(0, -1)}ing`;
  }
  return `${lower}ing`;
}

function methodToPlainPhrase(methodName: string): string {
  const words = humanizeIdentifier(methodName)
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  const first = words[0].toLowerCase();
  const rest = words
    .slice(1)
    .map((w) => {
      const lw = w.toLowerCase();
      if (["pr", "prs", "api", "ui", "sql", "http", "sse", "mcp", "ai", "di", "ast", "cli", "id", "ids", "url"].includes(lw)) {
        return lw === "prs" ? "pull requests" : lw === "pr" ? "pull request" : lw.toUpperCase();
      }
      return lw;
    })
    .join(" ");

  const knownVerbs = new Set([
    "create",
    "build",
    "submit",
    "process",
    "place",
    "save",
    "record",
    "evaluate",
    "validate",
    "calculate",
    "compute",
    "analyze",
    "synthesize",
    "detect",
    "resolve",
    "fetch",
    "load",
    "switch",
    "refresh",
    "apply",
    "execute",
    "start",
    "open",
    "install",
    "test",
    "query",
    "list",
    "filter",
    "select",
    "subscribe",
    "answer",
    "handle",
    "charge",
    "verify",
    "remove",
    "clear",
    "update"
  ]);

  if (knownVerbs.has(first)) {
    const gerund = verbToGerund(first);
    return rest ? `${gerund} ${rest}` : gerund;
  }
  return [first, rest].filter(Boolean).join(" ");
}

function cleanHumanSubject(name: string): string {
  const base = name.includes("/") ? name.split("/")[0] : name;
  const words = humanizeIdentifier(base)
    .replace(
      /\b(?:Controller|Service|Repository|Orchestrator|Engine|Synthesizer|Resolver|Provider|Component|Drawer|Modal|Canvas|Banner|Node|Module|Impl)\b/gi,
      ""
    )
    .trim();
  const subject = (words || humanizeIdentifier(base)).toLowerCase();
  return subject
    .replace(/\bmcp\b/g, "MCP")
    .replace(/\bhttp\b/g, "HTTP")
    .replace(/\bsql\b/g, "SQL")
    .replace(/\bapi\b/g, "API")
    .replace(/\bui\b/g, "UI")
    .replace(/\bpr\b/g, "pull request")
    .replace(/\bai\b/g, "AI")
    .replace(/\bcli\b/g, "CLI");
}

const NON_COLLABORATOR_TYPES = new Set([
  "string",
  "number",
  "boolean",
  "bigint",
  "symbol",
  "object",
  "int",
  "long",
  "decimal",
  "float",
  "double",
  "void",
  "any",
  "unknown",
  "never",
  "null",
  "undefined",
  "date",
  "regexp",
  "error",
  "buffer",
  "uint8array",
  "interface",
  "type",
  "record",
  "partial",
  "readonly",
  "omit",
  "pick",
  "exclude",
  "extract",
  "array",
  "readonlyarray",
  "map",
  "set",
  "weakmap",
  "weakset",
  "promise",
  "htmlelement",
  "htmlinputelement",
  "htmltextareaelement",
  "htmlbuttonelement",
  "htmldivelement",
  "element",
  "node",
  "document",
  "window",
  "event",
  "mouseevent",
  "keyboardevent",
  "abortcontroller",
  "abortsignal",
  "eventemitter",
  "timeout",
  "url",
  "urlsearchparams",
  "response",
  "request",
  "headers",
  "math",
  "json",
  "console",
  "process",
  "crypto",
  "react",
  "refobject",
  "mutable"
]);

function extractCleanCollaboratorType(rawType: string): string | null {
  let cleaned = rawType.replace(/\breadonly\b/g, "").trim();
  for (let i = 0; i < 3; i += 1) {
    const wrapped = cleaned.match(
      /^(?:Promise|Array|ReadonlyArray|Partial|Readonly|Required|NonNullable)\s*<(.+)>$/
    );
    if (!wrapped) break;
    cleaned = wrapped[1].trim();
  }

  const unionParts = cleaned
    .split(/[|&]/)
    .map((part) =>
      part
        .replace(/<.*>$/, "")
        .replace(/(?:\[\])+$/, "")
        .replace(/\?$/, "")
        .trim()
    )
    .filter(
      (part) =>
        part.length > 3 &&
        /^[A-Z][A-Za-z0-9_]*$/.test(part) &&
        !NON_COLLABORATOR_TYPES.has(part.toLowerCase()) &&
        !/(?:Snapshot|Options|Params|Props|State|Config|Settings|Result|Input|Output|Payload|Record|Entry|Summary|Info|Status|Error|Event|Flag|Kind|Mode)$/i.test(
          part
        )
    );

  return unionParts[0] ?? null;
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
  if (
    docComment &&
    docComment.trim().length >= 22 &&
    !docComment.toLowerCase().includes("important:") &&
    !docComment.toLowerCase().includes("copyright")
  ) {
    const cleaned = docComment.trim();
    return cleaned.endsWith(".") ? cleaned : `${cleaned}.`;
  }

  const domainSubject = cleanHumanSubject(name);
  const meaningfulMethods = methods
    .map((m) => m.name)
    .filter(isMeaningfulDomainMethod);

  const actionPhrases = Array.from(
    new Set(meaningfulMethods.map(methodToPlainPhrase).filter(Boolean))
  ).slice(0, 3);

  const collaboratorRoles = Array.from(
    new Set(
      [
        ...fields
          .map((f) => extractCleanCollaboratorType(f.typeName))
          .filter((t): t is string => t !== null),
        ...methods.flatMap((m) =>
          m.callsInternal
            .map((c) => c.split(".")[0])
            .filter(
              (c) =>
                c.length > 3 &&
                /^[A-Z][A-Za-z0-9_]*$/.test(c) &&
                !NON_COLLABORATOR_TYPES.has(c.toLowerCase())
            )
        )
      ]
        .filter((c) => c !== name)
        .map((c) => cleanHumanSubject(c))
        .filter((c) => c.length > 2 && c !== domainSubject)
    )
  ).slice(0, 2);

  const externals = Array.from(
    new Set(
      methods
        .flatMap((m) => m.callsExternal)
        .map((e) => e.toLowerCase())
    )
  ).slice(0, 2);

  if (kind === "interface") {
    return actionPhrases.length > 0
      ? `Sets a clear interface contract for ${actionPhrases.join(" and ")} via Dependency Injection so callers stay decoupled.`
      : `Defines the shared interface contract for ${domainSubject} so implementations can be swapped cleanly.`;
  }

  const leadByLayer: Record<ArchitectureLayer, string> = {
    presentation: `Renders the ${domainSubject} screen and handles user interactions`,
    api: `Receives ${domainSubject} API requests and routes them into the app`,
    application: `Coordinates the ${domainSubject} workflow step by step`,
    domain: `Checks core ${domainSubject} business rules and calculations`,
    infrastructure: `Reads and writes ${domainSubject} data to storage or external services`,
    shared: `Defines shared ${domainSubject} data shapes used across modules`,
    external: `Connects the app to external ${domainSubject} services`
  };

  let sentence = leadByLayer[layer] ?? `Handles ${domainSubject} operations`;

  if (actionPhrases.length > 0) {
    const joinedActions =
      actionPhrases.length === 1
        ? actionPhrases[0]
        : `${actionPhrases.slice(0, -1).join(", ")} and ${
            actionPhrases[actionPhrases.length - 1]
          }`;
    sentence += `, including ${joinedActions}`;
  }

  if (collaboratorRoles.length > 0) {
    sentence += ` across ${collaboratorRoles.join(" and ")} components`;
  }

  if (externals.length > 0) {
    sentence += ` while integrating with ${externals.join(" and ")}`;
  }

  return `${sentence}.`;
}

const CODE_SYMBOL_EXTERNAL_PATTERNS: Array<{
  regex: RegExp;
  serviceKind: ExternalServiceKind;
  category: string;
  label: string;
}> = [
  {
    regex: /\b(?:EventHubProducerClient|EventHubConsumerClient|EventHubClient)\b/,
    serviceKind: "azure-eventhub",
    category: "ext:azure-eventhub",
    label: "Azure Event Hubs"
  },
  {
    regex: /\b(?:ServiceBusClient|ServiceBusSender|ServiceBusProcessor)\b/,
    serviceKind: "service-bus",
    category: "ext:service-bus",
    label: "Message Queue / Service Bus"
  },
  {
    regex: /\b(?:BlobServiceClient|BlobContainerClient|S3Client|CloudStorageAccount)\b/,
    serviceKind: "blob-storage",
    category: "ext:blob-storage",
    label: "Blob / Object Storage"
  },
  {
    regex: /\b(?:CslQueryProvider|KustoClient|KustoConnectionStringBuilder)\b/,
    serviceKind: "kusto",
    category: "ext:kusto",
    label: "Azure Data Explorer (Kusto)"
  },
  {
    regex: /\b(?:CosmosClient|MongoClient|DynamoDBClient)\b/,
    serviceKind: "cosmos-nosql",
    category: "ext:cosmos-nosql",
    label: "Cosmos DB / NoSQL Store"
  },
  {
    regex: /\b(?:IConnectionMultiplexer|RedisCache)\b/,
    serviceKind: "redis-cache",
    category: "ext:redis-cache",
    label: "Redis Cache"
  },
  {
    regex: /\b(?:SecretClient|KeyVaultClient|DefaultAzureCredential)\b/,
    serviceKind: "key-vault",
    category: "ext:key-vault",
    label: "Azure Key Vault & Identity"
  },
  {
    regex: /\b(?:DbContext|SqlConnection|NpgsqlConnection|PrismaClient|SqliteConnection)\b/,
    serviceKind: "sql-database",
    category: "ext:sql-database",
    label: "SQL Database"
  },
  {
    regex: /\b(?:Octokit|GitHubClient)\b/,
    serviceKind: "github",
    category: "ext:github",
    label: "GitHub API"
  },
  {
    regex: /\b(?:LibGit2Sharp)\b/,
    serviceKind: "git-vcs",
    category: "ext:git-vcs",
    label: "Git Version Control"
  },
  {
    regex: /\b(?:joinSession|createCanvas|OpenAIClient|Anthropic)\b/,
    serviceKind: "ai-provider",
    category: "ext:ai-provider",
    label: "AI Model & Agent Runtime"
  },
  {
    regex: /\b(?:fs\.(?:readFile|readFileSync|writeFile|writeFileSync|readdir|readdirSync|watch|cpSync|mkdirSync)|File\.(?:ReadAll|WriteAll)|FileSystemWatcher)\b/,
    serviceKind: "filesystem",
    category: "ext:filesystem",
    label: "Local Disk Storage"
  },
  {
    regex: /\b(?:HttpClient|fetch\s*\(|axios\b)/,
    serviceKind: "http-api",
    category: "ext:http-api",
    label: "External HTTP / REST API"
  }
];

const CALL_EXPRESSION_EXTERNAL_PATTERNS: Array<{
  regex: RegExp;
  serviceKind: ExternalServiceKind;
  category: string;
  label: string;
}> = [
  {
    regex: /\b(?:runCmd|execFile|spawn)\(\s*["']gh["']|["'`]https:\/\/api\.github\.com\b/,
    serviceKind: "github",
    category: "ext:github",
    label: "GitHub API"
  },
  {
    regex: /\b(?:runCmd|execFile|spawn)\(\s*["']az["']|["'`]https:\/\/dev\.azure\.com\b/,
    serviceKind: "azure-devops",
    category: "ext:azure-devops",
    label: "Azure DevOps Services"
  },
  {
    regex: /\b(?:runCmd|execFile|spawn)\(\s*["']git["']/,
    serviceKind: "git-vcs",
    category: "ext:git-vcs",
    label: "Git Version Control"
  },
  {
    regex: /\b(?:runCmd|execFile|spawn)\(\s*["'](?:copilot|claude|codex)["']|["'`]https:\/\/(?:api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com)\b/,
    serviceKind: "ai-provider",
    category: "ext:ai-provider",
    label: "AI Model & Agent Runtime"
  }
];

const IMPORT_PACKAGE_EXTERNAL_PATTERNS: Array<{
  regex: RegExp;
  serviceKind: ExternalServiceKind;
  category: string;
  label: string;
}> = [
  {
    regex: /^(?:@azure\/event-hubs|Azure\.Messaging\.EventHubs)$/,
    serviceKind: "azure-eventhub",
    category: "ext:azure-eventhub",
    label: "Azure Event Hubs"
  },
  {
    regex: /^(?:@azure\/service-bus|Azure\.Messaging\.ServiceBus|amqplib|kafkajs|Confluent\.Kafka)$/,
    serviceKind: "service-bus",
    category: "ext:service-bus",
    label: "Message Queue / Service Bus"
  },
  {
    regex: /^(?:@azure\/storage-blob|Azure\.Storage\.Blobs|@aws-sdk\/client-s3)$/,
    serviceKind: "blob-storage",
    category: "ext:blob-storage",
    label: "Blob / Object Storage"
  },
  {
    regex: /^(?:azure-kusto-data|Kusto\.Data)$/,
    serviceKind: "kusto",
    category: "ext:kusto",
    label: "Azure Data Explorer (Kusto)"
  },
  {
    regex: /^(?:@azure\/cosmos|mongodb|mongoose|@aws-sdk\/client-dynamodb)$/,
    serviceKind: "cosmos-nosql",
    category: "ext:cosmos-nosql",
    label: "Cosmos DB / NoSQL Store"
  },
  {
    regex: /^(?:ioredis|redis|StackExchange\.Redis)$/,
    serviceKind: "redis-cache",
    category: "ext:redis-cache",
    label: "Redis Cache"
  },
  {
    regex: /^(?:@azure\/keyvault-secrets|@azure\/identity|Azure\.Security\.KeyVault)$/,
    serviceKind: "key-vault",
    category: "ext:key-vault",
    label: "Azure Key Vault & Identity"
  },
  {
    regex: /^(?:pg|mysql2|typeorm|@prisma\/client|better-sqlite3|sqlite3|Microsoft\.EntityFrameworkCore|System\.Data\.SqlClient|Microsoft\.Data\.SqlClient|Npgsql)$/,
    serviceKind: "sql-database",
    category: "ext:sql-database",
    label: "SQL Database"
  },
  {
    regex: /^(?:@octokit\/rest|octokit)$/,
    serviceKind: "github",
    category: "ext:github",
    label: "GitHub API"
  },
  {
    regex: /^(?:azure-devops-node-api)$/,
    serviceKind: "azure-devops",
    category: "ext:azure-devops",
    label: "Azure DevOps Services"
  },
  {
    regex: /^(?:@microsoft\/copilot-sdk(?:\/extension)?|openai|@anthropic-ai\/sdk)$/,
    serviceKind: "ai-provider",
    category: "ext:ai-provider",
    label: "AI Model & Agent Runtime"
  },
  {
    regex: /^(?:requests|httpx|aiohttp|axios)$/,
    serviceKind: "http-api",
    category: "ext:http-api",
    label: "External HTTP / REST API"
  }
];

/**
 * Strips comments, string literals ('...', "...", `...`), and regex literals (/.../)
 * while preserving exact line breaks (`\n`) so line numbers remain 100% aligned
 * and string/regex tables never cause false-positive SDK matches.
 */
export function stripCommentsAndLiterals(source: string): string {
  const out: string[] = [];
  const len = source.length;
  let i = 0;
  let lastNonSpace = "";

  const regexFollowers = new Set([
    "(",
    "=",
    ":",
    ",",
    "[",
    "!",
    "&",
    "|",
    "?",
    "{",
    ";",
    ""
  ]);

  while (i < len) {
    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : "";

    // Line comment //
    if (ch === "/" && next === "/") {
      while (i < len && source[i] !== "\n") {
        out.push(" ");
        i += 1;
      }
      continue;
    }

    // Block comment /* ... */
    if (ch === "/" && next === "*") {
      out.push(" ", " ");
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) {
        out.push(source[i] === "\n" ? "\n" : " ");
        i += 1;
      }
      if (i < len) {
        out.push(" ", " ");
        i += 2;
      }
      continue;
    }

    // String or template literal
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out.push(quote);
      i += 1;
      while (i < len && source[i] !== quote) {
        if (source[i] === "\\") {
          out.push(" ", i + 1 < len && source[i + 1] === "\n" ? "\n" : " ");
          i += 2;
          continue;
        }
        out.push(source[i] === "\n" ? "\n" : " ");
        i += 1;
      }
      if (i < len) {
        out.push(quote);
        i += 1;
      }
      lastNonSpace = quote;
      continue;
    }

    // Regex literal /.../
    if (ch === "/" && next !== "/" && next !== "*" && regexFollowers.has(lastNonSpace)) {
      out.push(" ");
      i += 1;
      let inCharClass = false;
      while (i < len) {
        const rc = source[i];
        if (rc === "\n") {
          break;
        }
        if (rc === "\\") {
          out.push(" ", " ");
          i += 2;
          continue;
        }
        if (rc === "[") inCharClass = true;
        else if (rc === "]") inCharClass = false;
        else if (rc === "/" && !inCharClass) {
          out.push(" ");
          i += 1;
          while (i < len && /[gimsuy]/.test(source[i])) {
            out.push(" ");
            i += 1;
          }
          break;
        }
        out.push(" ");
        i += 1;
      }
      lastNonSpace = "/";
      continue;
    }

    out.push(ch);
    if (ch !== " " && ch !== "\t" && ch !== "\r" && ch !== "\n") {
      lastNonSpace = ch;
    }
    i += 1;
  }

  return out.join("");
}

function isTrivialPlumbingPredicate(predicate: string): boolean {
  const p = predicate.trim();
  if (!p) return true;
  if (
    /\b(?:typeof\s+(?:window|document|localStorage|navigator|value|raw|obj)|window\.innerWidth|document\.activeElement|target\?\.tagName|isContentEditable)\b/.test(
      p
    )
  ) {
    return true;
  }
  if (
    /\b(?:e|evt|event)\.(?:key|metaKey|ctrlKey|altKey|shiftKey|button)\b/.test(p)
  ) {
    return true;
  }
  if (/^(?:isRecord|Array\.isArray)\s*\([^)]+\)$/.test(p)) {
    return true;
  }
  return false;
}

function extractBalancedParenFromLines(
  lines: string[],
  startIdx: number,
  openParenCol: number
): { condition: string; endIdx: number; remainder: string } | null {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  const parts: string[] = [];
  const maxIdx = Math.min(lines.length - 1, startIdx + 4);

  for (let idx = startIdx; idx <= maxIdx; idx++) {
    const line = lines[idx];
    const startCol = idx === startIdx ? openParenCol : 0;
    let sliceStart = idx === startIdx ? openParenCol + 1 : 0;

    for (let c = startCol; c < line.length; c++) {
      const ch = line[c];
      const prev = c > 0 ? line[c - 1] : "";
      if (ch === "'" && !inDouble && prev !== "\\") {
        inSingle = !inSingle;
      } else if (ch === '"' && !inSingle && prev !== "\\") {
        inDouble = !inDouble;
      } else if (!inSingle && !inDouble) {
        if (ch === "(") {
          depth += 1;
          if (depth === 1) {
            sliceStart = c + 1;
          }
        } else if (ch === ")") {
          depth -= 1;
          if (depth === 0) {
            parts.push(line.slice(sliceStart, c).trim());
            return {
              condition: parts.filter(Boolean).join(" "),
              endIdx: idx,
              remainder: line.slice(c + 1).trim()
            };
          }
        }
      }
    }

    if (depth > 0) {
      parts.push(line.slice(sliceStart).trim());
    }
  }

  return null;
}

function truncatePredicate(raw: string): string {
  const compact = raw.replace(/\s+/g, " ").trim();
  if (compact.length <= 90) {
    return compact;
  }
  return `${compact.slice(0, 87).trimEnd()}...`;
}

const NOISE_PREDICATE_TOKENS = new Set([
  "string",
  "isnullorempty",
  "isnullorwhitespace",
  "null",
  "undefined",
  "none",
  "true",
  "false",
  "this",
  "self",
  "await",
  "async",
  "typeof",
  "instanceof",
  "nameof",
  "new",
  "var",
  "let",
  "const",
  "int",
  "float",
  "double",
  "decimal",
  "bool",
  "boolean",
  "number",
  "object",
  "array",
  "isarray",
  "keys",
  "values",
  "entries",
  "length",
  "count",
  "size",
  "trim",
  "tolowercase",
  "touppercase",
  "startswith",
  "endswith",
  "includes",
  "contains",
  "has",
  "get",
  "set",
  "not",
  "and",
  "or",
  "in",
  "of",
  "is",
  "as",
  "from",
  "return",
  "throw",
  "raise",
  "error",
  "exception",
  "argumentexception",
  "argumentnullexception",
  "invalidoperationexception",
  "valueerror",
  "typeerror",
  "runtimeerror",
  "math",
  "parseint",
  "parsefloat",
  "isnan",
  "range",
  "len"
]);

const ACRONYM_TOKENS = new Set([
  "sku",
  "id",
  "ids",
  "api",
  "url",
  "sql",
  "http",
  "sse",
  "mcp",
  "cli",
  "ui",
  "ai",
  "pr",
  "db",
  "io"
]);

function extractConditionSubject(raw: string): string {
  const withoutStrings = raw
    .replace(/"[^"]*"/g, " ")
    .replace(/'[^']*'/g, " ")
    .replace(/`[^`]*`/g, " ");
  const rawTokens = withoutStrings.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  const words: string[] = [];

  for (const token of rawTokens) {
    const cleaned = token.replace(/^_+/, "");
    if (!cleaned || NOISE_PREDICATE_TOKENS.has(cleaned.toLowerCase())) {
      continue;
    }
    const splitParts = humanizeIdentifier(cleaned).split(/\s+/).filter(Boolean);
    for (const part of splitParts) {
      const lower = part.toLowerCase();
      if (NOISE_PREDICATE_TOKENS.has(lower) || lower.length <= 1) {
        if (!ACRONYM_TOKENS.has(lower)) {
          continue;
        }
      }
      const formatted =
        lower === "pr"
          ? "pull request"
          : ACRONYM_TOKENS.has(lower)
            ? lower.toUpperCase()
            : lower;
      if (!words.includes(formatted)) {
        words.push(formatted);
      }
      if (words.length >= 3) {
        break;
      }
    }
    if (words.length >= 3) {
      break;
    }
  }

  return words.join(" ");
}

function isEarlyExitBody(
  bodyLines: string[],
  afterCondLineIdx: number,
  remainderOnCondLine: string,
  language: SourceLanguage,
  condLineIndent: number
): { isGuard: boolean; throwsError: boolean } {
  const trimmedRem = remainderOnCondLine.replace(/^:\s*/, "").trim();
  if (/^(?:return|throw|raise)\b/.test(trimmedRem)) {
    return {
      isGuard: true,
      throwsError: /^(?:throw|raise)\b/.test(trimmedRem)
    };
  }

  if (language === "python") {
    let stmtIdx = -1;
    for (let k = afterCondLineIdx + 1; k <= Math.min(bodyLines.length - 1, afterCondLineIdx + 3); k++) {
      const candidate = bodyLines[k];
      if (!candidate.trim() || candidate.trim().startsWith("#")) {
        continue;
      }
      stmtIdx = k;
      break;
    }
    if (stmtIdx === -1) {
      return { isGuard: false, throwsError: false };
    }
    const stmtLine = bodyLines[stmtIdx];
    const stmtIndent = stmtLine.match(/^(\s*)/)?.[1].length ?? 0;
    const stmtTrimmed = stmtLine.trim();
    if (stmtIndent <= condLineIndent || !/^(?:return|raise)\b/.test(stmtTrimmed)) {
      return { isGuard: false, throwsError: false };
    }
    for (let k = stmtIdx + 1; k <= Math.min(bodyLines.length - 1, stmtIdx + 3); k++) {
      const after = bodyLines[k];
      if (!after.trim() || after.trim().startsWith("#")) {
        continue;
      }
      const afterIndent = after.match(/^(\s*)/)?.[1].length ?? 0;
      if (afterIndent > condLineIndent) {
        return { isGuard: false, throwsError: false };
      }
      if (/^(?:else\s*:|elif\b)/.test(after.trim()) && afterIndent === condLineIndent) {
        return { isGuard: false, throwsError: false };
      }
      break;
    }
    return {
      isGuard: true,
      throwsError: /^raise\b/.test(stmtTrimmed)
    };
  }

  const sawOpenBrace = trimmedRem === "{" || trimmedRem.endsWith("{");
  let openBraceSeen = sawOpenBrace;
  let stmtLine = "";
  let stmtIdx = -1;

  for (let k = afterCondLineIdx + 1; k <= Math.min(bodyLines.length - 1, afterCondLineIdx + 3); k++) {
    const t = bodyLines[k].trim();
    if (!t || t.startsWith("//") || t.startsWith("*")) {
      continue;
    }
    if (t === "{") {
      openBraceSeen = true;
      continue;
    }
    stmtLine = t;
    stmtIdx = k;
    break;
  }

  if (!stmtLine || !/^(?:return|throw)\b/.test(stmtLine)) {
    return { isGuard: false, throwsError: false };
  }

  const throwsError = /^throw\b/.test(stmtLine);
  if (!openBraceSeen) {
    const nextAfterStmt = bodyLines[stmtIdx + 1]?.trim() ?? "";
    if (/^else\b/.test(nextAfterStmt)) {
      return { isGuard: false, throwsError: false };
    }
    return { isGuard: true, throwsError };
  }

  if (stmtLine.includes("}")) {
    const hasInlineElse = /\}\s*else\b/.test(stmtLine);
    return { isGuard: !hasInlineElse, throwsError };
  }

  for (let k = stmtIdx + 1; k <= Math.min(bodyLines.length - 1, stmtIdx + 3); k++) {
    const closeCandidate = bodyLines[k].trim();
    if (!closeCandidate || closeCandidate.startsWith("//")) {
      continue;
    }
    if (closeCandidate === "}") {
      const following = bodyLines[k + 1]?.trim() ?? "";
      if (/^else\b/.test(following)) {
        return { isGuard: false, throwsError: false };
      }
      return { isGuard: true, throwsError };
    }
    return { isGuard: false, throwsError: false };
  }

  return { isGuard: true, throwsError };
}

function describeDecisionPlainLanguage(params: {
  kind: DecisionKind;
  predicate: string;
  throwsInGuard?: boolean;
  isWhileLoop?: boolean;
  isSwitch?: boolean;
  lookaheadLines?: string[];
}): string {
  const { kind, predicate, throwsInGuard, isWhileLoop, isSwitch, lookaheadLines } = params;
  const lower = predicate.toLowerCase();
  const subject = extractConditionSubject(predicate);

  if (kind === "guard") {
    const isNullOrEmptyCheck =
      lower.includes("isnullorempty") ||
      lower.includes("isnullorwhitespace") ||
      lower.includes("== null") ||
      lower.includes("=== null") ||
      lower.includes("!= null") ||
      lower.includes("!== null") ||
      lower.includes("undefined") ||
      lower.includes("is none") ||
      lower.startsWith("!") ||
      lower.startsWith("not ") ||
      lower.includes(".length === 0") ||
      lower.includes(".length == 0");

    if (isNullOrEmptyCheck) {
      return subject
        ? `Guards against invalid or empty ${subject} before continuing`
        : "Guards against invalid or empty input before continuing";
    }
    if (lower.includes("auth") || lower.includes("token") || lower.includes("permission")) {
      return "Guards against unauthorized or unauthenticated access before continuing";
    }
    if (/[<>]=?\s*0\b/.test(lower) || lower.includes("isnan")) {
      return subject
        ? `Guards against out-of-range ${subject} before continuing`
        : "Guards against out-of-range numeric input before continuing";
    }
    if (throwsInGuard) {
      return subject
        ? `Rejects execution early when ${subject} validation fails`
        : "Rejects execution early when precondition validation fails";
    }
    return subject
      ? `Returns early when ${subject} precondition is not met`
      : "Guards against invalid state before continuing";
  }

  if (kind === "retry") {
    if (lower.includes("429") || lower.includes("rate") || lower.includes("throttl")) {
      return "Retries operation when rate-limited or throttled by upstream service";
    }
    if (lower.includes("backoff")) {
      return "Retries transient failure using exponential backoff";
    }
    return "Retries operation on transient failure across bounded attempts";
  }

  if (kind === "branch") {
    if (isSwitch) {
      return subject
        ? `Routes workflow across distinct ${subject} cases`
        : "Routes workflow across distinct execution cases";
    }
    if (lower.includes("fraud") || lower.includes("risk") || lower.includes("valid")) {
      return "Branches when fraud or validation condition matches";
    }
    if (lower.includes("pathname") || lower.includes("route") || lower.includes("method ===")) {
      return "Routes incoming request based on endpoint path or HTTP verb";
    }
    if (lower.includes("cache")) {
      return "Branches depending on whether cached state is available";
    }
    if (lower.includes("status") || lower.includes("code")) {
      return "Branches execution based on operation status or outcome";
    }
    return subject
      ? `Branches workflow when ${subject} condition matches`
      : "Branches execution path when runtime condition matches";
  }

  if (kind === "loop") {
    if (isWhileLoop) {
      return subject
        ? `Repeats processing while ${subject} condition holds`
        : "Repeats processing while continuation condition holds";
    }
    return subject
      ? `Iterates through each item in ${subject}`
      : "Iterates through collection items in sequence";
  }

  if (kind === "try_catch") {
    const joinedLookahead = (lookaheadLines ?? []).join("\n").toLowerCase();
    if (joinedLookahead.includes("sql") || joinedLookahead.includes("db")) {
      return "Wraps execution in error recovery block for database operations";
    }
    if (
      joinedLookahead.includes("http") ||
      joinedLookahead.includes("fetch") ||
      joinedLookahead.includes("timeout")
    ) {
      return "Wraps execution in error recovery block for external network calls";
    }
    return "Wraps execution in error recovery block";
  }

  // kind === "throw"
  if (
    lower.includes("argument") ||
    lower.includes("valueerror") ||
    lower.includes("typeerror") ||
    lower.includes("validation")
  ) {
    return subject
      ? `Raises validation error when ${subject} is invalid`
      : "Raises validation error when input violates domain rules";
  }
  if (lower.includes("unauthorized") || lower.includes("forbidden") || lower.includes("permission")) {
    return "Raises authorization error when caller lacks required access";
  }
  if (lower.includes("notfound") || lower.includes("keyerror")) {
    return "Raises not-found error when target record is missing";
  }
  return subject
    ? `Raises explicit failure when ${subject} operation cannot complete`
    : "Raises explicit error to halt invalid execution";
}

const RETRY_SIGNAL_REGEX =
  /\b(?:retry|retries|maxRetries|max_retries|retryCount|attempt|attempts|maxAttempts|backoff|TooManyRequests)\b|\bstatus\s*===\s*429\b|\bstatusCode\s*==\s*429\b|\b429\b/i;

export function extractDecisionsFromBody(
  nodeId: string,
  bodyLines: string[],
  startLine: number,
  language: SourceLanguage,
  skipSignatureHeader = true
): DecisionFact[] {
  const decisions: DecisionFact[] = [];
  const seenLines = new Set<number>();
  const beginIdx = skipSignatureHeader && bodyLines.length > 1 ? 1 : 0;

  const pushDecision = (
    absLine: number,
    kind: DecisionKind,
    predicateSource: string,
    plainLanguage: string
  ): void => {
    if (
      seenLines.has(absLine) ||
      decisions.length >= 25 ||
      ((kind === "guard" || kind === "branch") &&
        isTrivialPlumbingPredicate(predicateSource))
    ) {
      return;
    }
    seenLines.add(absLine);
    decisions.push({
      id: `${nodeId}:dec:${absLine}`,
      kind,
      predicateSource: truncatePredicate(predicateSource),
      plainLanguage,
      line: absLine,
      diffStatus: "unchanged"
    });
  };

  for (let relIdx = beginIdx; relIdx < bodyLines.length; relIdx++) {
    const rawLine = bodyLines[relIdx];
    const trimmed = rawLine.trim();
    if (
      !trimmed ||
      trimmed.startsWith("//") ||
      trimmed.startsWith("#") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("/*")
    ) {
      continue;
    }

    const absLine = startLine + relIdx;
    const indent = rawLine.match(/^(\s*)/)?.[1].length ?? 0;

    // 1. try / catch / except
    if (
      (language === "python" && /^try\s*:/.test(trimmed)) ||
      (language !== "python" && /^try(?:\s*\{|\s*$)/.test(trimmed))
    ) {
      const lookahead = bodyLines.slice(relIdx + 1, relIdx + 30);
      const catchLine = lookahead.find((l) =>
        language === "python"
          ? /^\s*except\b/.test(l)
          : /^\s*(?:\}\s*)?catch\b/.test(l)
      );
      const catchLabel = catchLine
        ? catchLine.trim().replace(/^}\s*/, "").replace(/\s*\{$/, "")
        : language === "python"
          ? "except"
          : "catch";
      pushDecision(
        absLine,
        "try_catch",
        `try ... ${catchLabel}`,
        describeDecisionPlainLanguage({
          kind: "try_catch",
          predicate: catchLabel,
          lookaheadLines: lookahead
        })
      );
      continue;
    }

    // 2. Python control-flow statements
    if (language === "python") {
      const pyIfMatch = trimmed.match(/^(if|elif)\s+(.+?)\s*:\s*(.*)$/);
      if (pyIfMatch) {
        const keyword = pyIfMatch[1];
        const cond = pyIfMatch[2];
        const inlineBody = pyIfMatch[3] ?? "";
        if (keyword === "if") {
          const guardInfo = isEarlyExitBody(
            bodyLines,
            relIdx,
            inlineBody,
            "python",
            indent
          );
          if (guardInfo.isGuard) {
            pushDecision(
              absLine,
              "guard",
              cond,
              describeDecisionPlainLanguage({
                kind: "guard",
                predicate: cond,
                throwsInGuard: guardInfo.throwsError
              })
            );
            continue;
          }
        }
        const kind: DecisionKind = RETRY_SIGNAL_REGEX.test(cond) ? "retry" : "branch";
        pushDecision(
          absLine,
          kind,
          cond,
          describeDecisionPlainLanguage({ kind, predicate: cond })
        );
        continue;
      }

      const pyLoopMatch = trimmed.match(/^(?:async\s+)?(for|while)\s+(.+?)\s*:/);
      if (pyLoopMatch) {
        const loopKw = pyLoopMatch[1];
        const loopHeader = pyLoopMatch[2];
        const isRetry = RETRY_SIGNAL_REGEX.test(loopHeader);
        const kind: DecisionKind = isRetry ? "retry" : "loop";
        pushDecision(
          absLine,
          kind,
          `${loopKw} ${loopHeader}`,
          describeDecisionPlainLanguage({
            kind,
            predicate: loopHeader,
            isWhileLoop: loopKw === "while"
          })
        );
        continue;
      }

      const pyRaiseMatch = trimmed.match(/^raise\b\s*(.*)$/);
      if (pyRaiseMatch) {
        const expr = pyRaiseMatch[1].trim() || "raise";
        pushDecision(
          absLine,
          "throw",
          `raise ${expr}`.trim(),
          describeDecisionPlainLanguage({ kind: "throw", predicate: expr })
        );
        continue;
      }

      continue;
    }

    // 3. C# / TypeScript / JavaScript if & else if
    const cLikeIfMatch = rawLine.match(/^\s*(?:\}\s*)?(else\s+)?if\s*\(/);
    if (cLikeIfMatch) {
      const isElseIf = Boolean(cLikeIfMatch[1]);
      const openParenCol = rawLine.indexOf("(", rawLine.indexOf("if"));
      const parsed =
        openParenCol >= 0
          ? extractBalancedParenFromLines(bodyLines, relIdx, openParenCol)
          : null;
      const cond = parsed?.condition ?? trimmed;
      const endRel = parsed?.endIdx ?? relIdx;
      const rem = parsed?.remainder ?? "";

      if (!isElseIf) {
        const guardInfo = isEarlyExitBody(bodyLines, endRel, rem, language, indent);
        if (guardInfo.isGuard) {
          pushDecision(
            absLine,
            "guard",
            cond,
            describeDecisionPlainLanguage({
              kind: "guard",
              predicate: cond,
              throwsInGuard: guardInfo.throwsError
            })
          );
          continue;
        }
      }

      const kind: DecisionKind = RETRY_SIGNAL_REGEX.test(cond) ? "retry" : "branch";
      pushDecision(
        absLine,
        kind,
        cond,
        describeDecisionPlainLanguage({ kind, predicate: cond })
      );
      continue;
    }

    // 4. switch (...)
    const switchMatch = rawLine.match(/^\s*switch\s*\(/);
    if (switchMatch) {
      const openParenCol = rawLine.indexOf("(");
      const parsed =
        openParenCol >= 0
          ? extractBalancedParenFromLines(bodyLines, relIdx, openParenCol)
          : null;
      const expr = parsed?.condition ?? trimmed;
      pushDecision(
        absLine,
        "branch",
        `switch (${expr})`,
        describeDecisionPlainLanguage({
          kind: "branch",
          predicate: expr,
          isSwitch: true
        })
      );
      continue;
    }

    // 5. for / foreach / while loops (and retry loops)
    const loopMatch = rawLine.match(/^\s*(for\s+await|foreach|for|while)\s*\(/);
    if (loopMatch) {
      const loopKw = loopMatch[1].replace(/\s+/g, " ");
      const openParenCol = rawLine.indexOf("(");
      const parsed =
        openParenCol >= 0
          ? extractBalancedParenFromLines(bodyLines, relIdx, openParenCol)
          : null;
      const header = parsed?.condition ?? trimmed;
      const nearBody = bodyLines.slice(relIdx, Math.min(bodyLines.length, relIdx + 5)).join(" ");
      const isRetry =
        RETRY_SIGNAL_REGEX.test(header) ||
        (RETRY_SIGNAL_REGEX.test(nearBody) && /\b(?:attempt|retry|backoff|429)\b/i.test(header));
      const kind: DecisionKind = isRetry ? "retry" : "loop";
      pushDecision(
        absLine,
        kind,
        `${loopKw} (${header})`,
        describeDecisionPlainLanguage({
          kind,
          predicate: header,
          isWhileLoop: loopKw === "while"
        })
      );
      continue;
    }

    // 6. Explicit throw
    const throwMatch = trimmed.match(/^throw\b\s*(.*?);?\s*$/);
    if (throwMatch) {
      const thrownExpr = throwMatch[1].trim();
      pushDecision(
        absLine,
        "throw",
        thrownExpr ? `throw ${thrownExpr}` : "throw",
        describeDecisionPlainLanguage({
          kind: "throw",
          predicate: thrownExpr || "exception"
        })
      );
    }
  }

  return decisions;
}

function collectNodeDecisions(
  nodeId: string,
  methods: MemberMethod[],
  fallbackBodyLines?: string[],
  fallbackStartLine = 1,
  language: SourceLanguage = "other"
): DecisionFact[] {
  const byLine = new Map<number, DecisionFact>();
  const methodRanges: Array<[number, number]> = [];
  for (const method of methods) {
    methodRanges.push([method.startLine, method.endLine]);
    for (const dec of method.decisions ?? []) {
      byLine.set(dec.line, dec);
    }
  }
  if (fallbackBodyLines && fallbackBodyLines.length > 0) {
    const extra = extractDecisionsFromBody(
      nodeId,
      fallbackBodyLines,
      fallbackStartLine,
      language,
      false
    );
    for (const dec of extra) {
      const insideMethod = methodRanges.some(
        ([s, e]) => dec.line >= s && dec.line <= e
      );
      if (!insideMethod && !byLine.has(dec.line)) {
        byLine.set(dec.line, dec);
      }
    }
  }
  return Array.from(byLine.values()).sort((a, b) => a.line - b.line);
}

function formatTitleCaseSubject(rawName: string): string {
  const stripped = rawName
    .includes("/")
    ? rawName.split("/")[0]
    : rawName;
  const cleaned = humanizeIdentifier(stripped)
    .replace(
      /\b(?:Controller|Endpoint|Router|Consumer|Processor|Worker|Listener|Subscriber|Server|Page|Sidebar|Canvas|View|App|Service|Engine|Orchestrator)\b/gi,
      ""
    )
    .trim();
  const base = cleaned || humanizeIdentifier(stripped);
  return base
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const lw = w.toLowerCase();
      if (ACRONYM_TOKENS.has(lw)) {
        return lw.toUpperCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function detectNodeTrigger(
  node: ArchNode,
  strippedLines: string[],
  imports: string[] = []
): { triggerKind: TriggerKind; triggerLabel: string } | null {
  if (
    node.kind === "interface" ||
    node.kind === "external" ||
    node.layer === "shared" ||
    node.isBarrel
  ) {
    return null;
  }

  const normPath = node.filePath.replace(/\\/g, "/");
  const lowerPath = normPath.toLowerCase();
  const lowerName = node.name.toLowerCase();

  if (
    /(?:demodata|fixture|mock|sample)/i.test(lowerName) ||
    lowerPath.includes("/analyzer/")
  ) {
    return null;
  }

  const contextStart = Math.max(0, node.startLine - 4);
  const nodeSource = strippedLines.slice(contextStart, node.endLine).join("\n");
  const subject = formatTitleCaseSubject(node.name);
  const isPresentationUiModule =
    node.layer === "presentation" || lowerPath.includes("/ui/");

  if (isPresentationUiModule) {
    const isReactViewFile =
      lowerPath.endsWith(".tsx") || lowerPath.endsWith(".jsx");
    const isChildComponentDir = lowerPath.includes("/components/");
    if (
      isReactViewFile &&
      !isChildComponentDir &&
      (/(?:Page|App|Workspace|Dashboard)$/i.test(node.name) ||
        lowerName === "app")
    ) {
      return {
        triggerKind: "ui_action",
        triggerLabel: "User Action · Interactive UI"
      };
    }
    return null;
  }

  if (
    lowerPath.endsWith("mcp-server.ts") ||
    lowerPath.endsWith("mcp-server.js") ||
    lowerPath.includes("/mcp/") ||
    (node.layer === "api" && /\bMcpServer\b|["']tools\/call["']/.test(nodeSource))
  ) {
    return {
      triggerKind: "mcp_tool",
      triggerLabel: "MCP · Agent Tool Request"
    };
  }

  if (
    lowerPath.endsWith("/cli.ts") ||
    lowerPath === "cli.ts" ||
    lowerPath.endsWith("/cli.js") ||
    lowerPath.endsWith("/cli.py") ||
    lowerName === "cli" ||
    (node.layer === "api" &&
      /\bprocess\.argv\b|\bargparse\.ArgumentParser\b|\bSystem\.CommandLine\b/.test(
        nodeSource
      ))
  ) {
    return {
      triggerKind: "cli_command",
      triggerLabel: "CLI · Command Invocation"
    };
  }

  const hasHttpServer =
    (node.layer === "api" &&
      /\bhttp\.createServer\b|\bhttps\.createServer\b/.test(nodeSource)) ||
    lowerName === "http-server";
  const hasCSharpControllerAttr =
    node.language === "csharp" &&
    /^\s*\[\s*(?:ApiController|Http(?:Get|Post|Put|Delete|Patch)|Route)\b/m.test(
      nodeSource
    );
  const hasPythonRouteDecorator =
    node.language === "python" &&
    /^\s*@(?:app|router)\.(?:get|post|put|delete|patch|route)\b/m.test(nodeSource);
  const hasApiRouteCheck =
    node.layer === "api" &&
    /\bpathname\s*===\s*|\bpathname\.startsWith\s*\(/.test(nodeSource);
  const hasHttpRoute =
    hasHttpServer ||
    node.kind === "controller" ||
    /(?:Controller|Endpoint|Router)$/i.test(node.name) ||
    hasCSharpControllerAttr ||
    hasPythonRouteDecorator ||
    hasApiRouteCheck;

  if (hasHttpRoute) {
    if (hasHttpServer) {
      const hasSse = /\bwriteHead\b|\bsseClients\b|\bsse\b/i.test(nodeSource);
      return {
        triggerKind: "http_route",
        triggerLabel: hasSse
          ? "HTTP Server · Local API & SSE"
          : "HTTP Server · API Host"
      };
    }
    return {
      triggerKind: "http_route",
      triggerLabel: subject
        ? `HTTP API · ${subject} Request`
        : "HTTP API · Request Handler"
    };
  }

  if (
    /\b(?:EventHubConsumer\w*|ServiceBusProcessor\w*|KafkaConsumer\w*|BackgroundService)\b/.test(
      nodeSource
    ) ||
    /(?:Consumer|Processor|Worker|Subscriber|Listener)$/i.test(node.name)
  ) {
    if (
      node.language === "csharp" ||
      node.language === "python" ||
      /(?:Consumer|Worker|Subscriber|Listener)$/i.test(node.name)
    ) {
      return {
        triggerKind: "event_consumer",
        triggerLabel: subject
          ? `Event Stream · ${subject} Consumer`
          : "Event Stream · Message Consumer"
      };
    }
  }

  if (
    /\b(?:TimerTrigger|CronJob|@Scheduled|cron\.schedule|Hangfire|Quartz)\b/.test(
      nodeSource
    ) ||
    /(?:Scheduler|CronJob|NightlyJob|PeriodicSync)$/i.test(node.name)
  ) {
    return {
      triggerKind: "scheduled_job",
      triggerLabel: subject
        ? `Scheduled Job · ${subject}`
        : "Scheduled Job · Periodic Task"
    };
  }

  const hasCopilotOrExtImport = imports.some((imp) =>
    /(?:@microsoft\/copilot-sdk|^vscode$)/.test(imp.toLowerCase())
  );
  if (
    hasCopilotOrExtImport ||
    ((lowerPath.endsWith("/extension.ts") ||
      lowerPath === "extension.ts" ||
      lowerPath.endsWith("/extension.js") ||
      lowerPath.includes(".github/extensions/")) &&
      /\b(?:joinSession|createCanvas|activate)\s*\(/.test(nodeSource))
  ) {
    return {
      triggerKind: "mcp_tool",
      triggerLabel: "Copilot Extension · Canvas & Tools"
    };
  }

  return null;
}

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
  const strippedBody = stripCommentsAndLiterals(fullBody);
  const strippedLines = strippedBody.split("\n");
  const hasTryCatch = /\btry\s*\{|\btry\s*:|\.catch\s*\(/.test(strippedBody);
  const isMockOrDemoFile = /(?:^|\/)(?:demoData|__mocks__|fixtures?)(?:\.|\/)/i.test(
    nodeId.split("::")[0] ?? ""
  );

  if (!isMockOrDemoFile) {
    // 1. Stripped AST-safe symbol detection (zero string/comment/regex false positives!)
    for (const ext of CODE_SYMBOL_EXTERNAL_PATTERNS) {
      const matchIndex = strippedLines.findIndex((l) => ext.regex.test(l));
      if (matchIndex !== -1) {
        externalsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          serviceKind: ext.serviceKind,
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

    // 2. Real subprocess & endpoint URL call expressions (skipping comments & regex tables)
    for (const ext of CALL_EXPRESSION_EXTERNAL_PATTERNS) {
      const matchIndex = bodyLines.findIndex((l) => {
        const t = l.trim();
        if (
          t.startsWith("//") ||
          t.startsWith("*") ||
          t.startsWith("#") ||
          /^\s*regex\s*:/.test(l)
        ) {
          return false;
        }
        return ext.regex.test(l);
      });
      if (matchIndex !== -1 && !methodExternalOut.includes(ext.label)) {
        externalsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          serviceKind: ext.serviceKind,
          externalCategory: ext.category,
          externalLabel: ext.label,
          hasTryCatch,
          line: startLine + matchIndex
        });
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
        methodInternalOut.push(fnName);
      }
    }

    // JSX component mounts (`<App />`, `<LeftSidebar />`) for imported React/UI components
    const jsxMountRegex = /<([A-Z][A-Za-z0-9_]*)\b/g;
    while ((m = jsxMountRegex.exec(line)) !== null) {
      const compName = m[1];
      if (fieldTypeMap.has(compName) && !seenCalls.has(compName)) {
        seenCalls.add(compName);
        callsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          targetName: compName,
          line: startLine + idx
        });
        methodInternalOut.push(compName);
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
        const methodDecisions =
          kind === "interface"
            ? []
            : extractDecisionsFromBody(nodeId, mBody, mStart, "csharp", true);
        const rawCsVis = (mMatch[1] ?? "").trim().toLowerCase();
        const csVisibility =
          kind === "interface" || rawCsVis === "public"
            ? "public"
            : rawCsVis === "protected"
              ? "protected"
              : rawCsVis === "internal"
                ? "internal"
                : "private";
        methods.push({
          id: `${nodeId}#${mMatch[3]}`,
          name: mMatch[3],
          signature: `${mMatch[3]}(${mMatch[4].trim()})`,
          visibility: csVisibility,
          returnType: mMatch[2],
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary: doc || `${humanizeIdentifier(mMatch[3])} -> ${mMatch[2]}`,
          codeSnippet: mBody.slice(0, 120).join("\n"),
          callsInternal,
          callsExternal,
          decisions: methodDecisions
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
      codeSnippet: lines.slice(i, Math.min(endLine, i + 140)).join("\n"),
      implementsInterfaces,
      fields,
      methods,
      decisions: collectNodeDecisions(nodeId, methods),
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

  // Also capture re-exports (`export * from "./..."`), dynamic `import("./...")`, and `require("./...")`
  const extraModuleRefRegex =
    /(?:\bexport\s+[\s\S]*?\s+from\s+|\bimport\s*\(\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;
  let extraRefMatch: RegExpExecArray | null;
  while ((extraRefMatch = extraModuleRefRegex.exec(content)) !== null) {
    if (extraRefMatch[1] && !imports.includes(extraRefMatch[1])) {
      imports.push(extraRefMatch[1]);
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
      const isInterfaceOrAbstractMethod =
        rawKind === "interface" ||
        /\babstract\b/.test(line) ||
        line.trim().endsWith("{");
      if (
        methodMatch &&
        isInterfaceOrAbstractMethod &&
        ![
          "if",
          "for",
          "while",
          "switch",
          "catch",
          "constructor",
          "super",
          "return",
          "throw",
          "await",
          "typeof",
          "delete",
          "new"
        ].includes(methodMatch[1])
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
        const methodDecisions =
          kind === "interface" || line.trim().endsWith(";")
            ? []
            : extractDecisionsFromBody(nodeId, mBody, mStart, language, true);
        const tsMethodVis =
          /\bprivate\b/.test(line) || methodMatch[1].startsWith("#")
            ? "private"
            : /\bprotected\b/.test(line)
              ? "protected"
              : "public";
        methods.push({
          id: `${nodeId}#${methodMatch[1]}`,
          name: methodMatch[1],
          signature: `${methodMatch[1]}(${methodMatch[2].trim()})`,
          visibility: tsMethodVis,
          returnType: methodMatch[3]?.trim(),
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary:
            extractLeadingDocComment(lines, absIdx) ||
            humanizeIdentifier(methodMatch[1]),
          codeSnippet: mBody.slice(0, 120).join("\n"),
          callsInternal,
          callsExternal,
          decisions: methodDecisions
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
      codeSnippet: lines.slice(i, Math.min(endLine, i + 140)).join("\n"),
      implementsInterfaces,
      fields,
      methods,
      decisions: collectNodeDecisions(nodeId, methods),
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

  const fnStartRegex =
    /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:<[^>]*>)?\s*\(/;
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

    const fnStartMatch = line.match(fnStartRegex);
    const arrowMatch = fnStartMatch ? null : line.match(arrowFnRegex);
    if (fnStartMatch || arrowMatch) {
      const fnName = (fnStartMatch ?? arrowMatch)![1];
      let fnParams = "";
      let fnRet: string | undefined;
      let braceSearchIdx = i;

      if (fnStartMatch) {
        const openCol = line.indexOf("(", line.indexOf(fnName));
        const balanced =
          openCol >= 0 ? extractBalancedParenFromLines(lines, i, openCol) : null;
        fnParams = balanced?.condition ?? "";
        braceSearchIdx = balanced?.endIdx ?? i;
        const rem = balanced?.remainder ?? "";
        const retMatch = rem.match(/^:\s*([^{]+)/);
        if (retMatch) {
          fnRet = retMatch[1].trim();
        }
      } else if (arrowMatch) {
        fnParams = arrowMatch[2] ?? "";
      }

      const mStart = i + 1;
      const mEnd = findMatchingBraceLine(lines, braceSearchIdx);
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
      const fnDecisions = extractDecisionsFromBody(
        moduleNodeId,
        mBody,
        mStart,
        language,
        true
      );
      const isExportedFn = /^\s*export\b/.test(line);
      moduleMethods.push({
        id: `${moduleNodeId}#${fnName}`,
        name: fnName,
        signature: `${fnName}(${fnParams.trim()})`,
        visibility: isExportedFn ? "export" : "private",
        returnType: fnRet,
        startLine: mStart,
        endLine: mEnd,
        diffStatus: "unchanged",
        summary:
          extractLeadingDocComment(lines, i) || humanizeIdentifier(fnName),
        codeSnippet: mBody.slice(0, 120).join("\n"),
        callsInternal,
        callsExternal,
        decisions: fnDecisions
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

    const uncoveredScriptLines = lines.map((ln, idx) =>
      coveredLines.has(idx + 1) ? "" : ln
    );

    nodes.push({
      id: moduleNodeId,
      name: moduleDisplayName,
      displayName: formatArchitecturalTitle(moduleDisplayName, kind, layer),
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
      codeSnippet: lines.slice(0, 140).join("\n"),
      implementsInterfaces: [],
      fields: moduleFields.slice(0, 18),
      methods: moduleMethods,
      decisions: collectNodeDecisions(
        moduleNodeId,
        moduleMethods,
        uncoveredScriptLines,
        1,
        language
      ),
      improvementIds: []
    });
  } else if (nodes.length === 0 && lines.length > 0) {
    // Distinguish pure re-export barrels (`export * from ...`) from top-level entrypoint scripts
    const strippedWhole = stripCommentsAndLiterals(content);
    const nonBlankStatements = strippedWhole
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const isReExportBarrel =
      nonBlankStatements.length > 0 &&
      nonBlankStatements.every((l) =>
        /^(?:export\s+(?:\*|type\b|\{)|import\s+(?:type\b|\{|\*|[A-Za-z_])|[A-Za-z0-9_,\s]+\s*\}\s*from\b)/.test(
          l
        )
      );

    const kind = inferNodeKind("module", moduleDisplayName, filePath);
    const layer = classifyLayer(filePath, moduleDisplayName, kind, content);
    const callsInternal: string[] = [];
    const callsExternal: string[] = [];
    if (!isReExportBarrel) {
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
    }
    const entryDecisions = isReExportBarrel
      ? []
      : extractDecisionsFromBody(
          moduleNodeId,
          lines,
          1,
          language,
          false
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
      isBarrel: isReExportBarrel ? true : undefined,
      summary: isReExportBarrel
        ? `Re-exports public ${humanizeIdentifier(moduleDisplayName)} contracts and modules.`
        : `${humanizeIdentifier(moduleDisplayName)} entrypoint module`,
      codeSnippet: lines.slice(0, 140).join("\n"),
      implementsInterfaces: [],
      fields: [],
      methods: isReExportBarrel
        ? []
        : [
            {
              id: `${moduleNodeId}#entrypoint`,
              name: "entrypoint",
              signature: "entrypoint()",
              visibility: "private",
              startLine: 1,
              endLine: lines.length,
              diffStatus: "unchanged",
              summary: "Module top-level execution",
              codeSnippet: lines.slice(0, 120).join("\n"),
              callsInternal,
              callsExternal,
              decisions: entryDecisions
            }
          ],
      decisions: entryDecisions,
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
          const pyMethodDecisions = extractDecisionsFromBody(
            nodeId,
            mBody,
            mStart,
            "python",
            true
          );
          methods.push({
            id: `${nodeId}#${defMatch[1]}`,
            name: defMatch[1],
            signature: `${defMatch[1]}(${defMatch[2].trim()})`,
            startLine: mStart,
            endLine: mEnd,
            diffStatus: "unchanged",
            summary: humanizeIdentifier(defMatch[1]),
            codeSnippet: mBody.slice(0, 120).join("\n"),
            callsInternal,
            callsExternal,
            decisions: pyMethodDecisions
          });
          j = Math.max(j, mEnd - 1);
        }
      }

      nodes.push({
        id: nodeId,
        name: clsName,
        role: synthesizeRolePhrase(clsName, kind, layer),
        kind,
        language: "python",
        layer,
        filePath,
        startLine: i + 1,
        endLine,
        diffStatus: "unchanged",
        inBlastRadius: false,
        summary: synthesizeFunctionalSummary({
          name: clsName,
          kind,
          layer,
          methods,
          fields
        }),
        codeSnippet: lines.slice(i, Math.min(endLine, i + 140)).join("\n"),
        implementsInterfaces: bases,
        fields,
        methods,
        decisions: collectNodeDecisions(nodeId, methods),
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
      const pyTopDecisions = extractDecisionsFromBody(
        moduleNodeId,
        mBody,
        mStart,
        "python",
        true
      );
      moduleMethods.push({
        id: `${moduleNodeId}#${topDefMatch[1]}`,
        name: topDefMatch[1],
        signature: `${topDefMatch[1]}(${topDefMatch[2].trim()})`,
        startLine: mStart,
        endLine: mEnd,
        diffStatus: "unchanged",
        summary: humanizeIdentifier(topDefMatch[1]),
        codeSnippet: mBody.slice(0, 120).join("\n"),
        callsInternal,
        callsExternal,
        decisions: pyTopDecisions
      });
      i = Math.max(i, mEnd - 1);
    }
  }

  if (moduleMethods.length > 0 || nodes.length === 0) {
    const layer = classifyLayer(filePath, moduleName, "module", content);
    nodes.push({
      id: moduleNodeId,
      name: moduleName,
      role: synthesizeRolePhrase(moduleName, "module", layer),
      kind: "module",
      language: "python",
      layer,
      filePath,
      startLine: 1,
      endLine: lines.length,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: synthesizeFunctionalSummary({
        name: moduleName,
        kind: "module",
        layer,
        methods: moduleMethods,
        fields: []
      }),
      codeSnippet: lines.slice(0, 140).join("\n"),
      implementsInterfaces: [],
      fields: [],
      methods: moduleMethods,
      decisions: collectNodeDecisions(moduleNodeId, moduleMethods),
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
        codeSnippet: lines.slice(0, 140).join("\n"),
        implementsInterfaces: [],
        fields: [],
        methods: [],
        decisions: extractDecisionsFromBody(nodeId, lines, 1, "other", false),
        improvementIds: []
      }
    ],
    imports: [],
    calls,
    externalCalls,
    diRegistrations: []
  };
}

function normalizeApiRoutePrefix(rawRoute: string): string | null {
  const clean = rawRoute.trim().split("?")[0]?.replace(/\/+$/, "") ?? "";
  const m = clean.match(/^(\/api\/[A-Za-z0-9_-]+)/);
  return m ? m[1].toLowerCase() : null;
}

function extractHttpRoutesFromFile(
  filePath: string,
  lines: string[]
): { clientPaths: string[]; serverRoutes: string[] } {
  if (/(?:^|\/)(?:demoData|__mocks__|fixtures?)(?:\.|\/)/i.test(filePath)) {
    return { clientPaths: [], serverRoutes: [] };
  }

  const clientSet = new Set<string>();
  const serverSet = new Set<string>();

  const clientRegex =
    /\b(?:fetch|requestJson|EventSource|axios\.(?:get|post|put|patch|delete))\s*(?:<[^>]*>)?\s*\(\s*[`"'](\/api\/[A-Za-z0-9/_-]+)/g;
  const serverRegex =
    /(?:pathname\s*===\s*|pathname\.startsWith\s*\(\s*|\b(?:app|router)\.(?:get|post|put|patch|delete)\s*\(\s*|\[Http(?:Get|Post|Put|Patch|Delete)\s*\(\s*)[`"'](\/api\/[A-Za-z0-9/_-]+)/g;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("#")) {
      continue;
    }
    let m: RegExpExecArray | null;
    clientRegex.lastIndex = 0;
    while ((m = clientRegex.exec(line)) !== null) {
      const prefix = normalizeApiRoutePrefix(m[1]);
      if (prefix) clientSet.add(prefix);
    }
    serverRegex.lastIndex = 0;
    while ((m = serverRegex.exec(line)) !== null) {
      const prefix = normalizeApiRoutePrefix(m[1]);
      if (prefix) serverSet.add(prefix);
    }
  }

  return {
    clientPaths: Array.from(clientSet),
    serverRoutes: Array.from(serverSet)
  };
}

export function parseSourceFile(filePath: string, content: string): ParsedFileResult {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const lang = detectLanguage(normalizedPath);
  const res =
    lang === "csharp"
      ? parseCSharpFile(normalizedPath, content)
      : lang === "typescript" || lang === "javascript"
        ? parseTsJsFile(normalizedPath, content, lang)
        : lang === "python"
          ? parsePythonFile(normalizedPath, content)
          : parseGenericFile(normalizedPath, content);

  const allLines = content.split(/\r?\n/);
  const isMockOrDemoFile = /(?:^|\/)(?:demoData|__mocks__|fixtures?)(?:\.|\/)/i.test(
    normalizedPath
  );

  // Attach external dependencies from real package/namespace imports
  if (!isMockOrDemoFile && res.nodes.length > 0 && res.imports.length > 0) {
    const primaryNode = res.nodes[0];
    for (const impSpec of res.imports) {
      for (const pkgPat of IMPORT_PACKAGE_EXTERNAL_PATTERNS) {
        if (
          pkgPat.regex.test(impSpec) &&
          !res.externalCalls.some((e) => e.externalCategory === pkgPat.category)
        ) {
          res.externalCalls.push({
            sourceNodeId: primaryNode.id,
            serviceKind: pkgPat.serviceKind,
            externalCategory: pkgPat.category,
            externalLabel: pkgPat.label,
            hasTryCatch: true,
            line: 1
          });
        }
      }
    }
  }

  const routes = extractHttpRoutesFromFile(normalizedPath, allLines);
  res.httpClientPaths = routes.clientPaths;
  res.httpServerRoutes = routes.serverRoutes;

  const strippedWholeContent = stripCommentsAndLiterals(content);
  const strippedLines = strippedWholeContent.split(/\r?\n/);
  const isBootstrapFile =
    !isMockOrDemoFile &&
    (/\b(?:createRoot|hydrateRoot|ReactDOM\.render|createApp|bootstrapApplication)\s*\(/.test(
      strippedWholeContent
    ) ||
      /\b(?:WebApplication\.CreateBuilder|Host\.CreateDefaultBuilder)\s*\(/.test(
        strippedWholeContent
      ) ||
      /\bif\s+__name__\s*==\s*['"]__main__['"]/.test(content));

  for (const node of res.nodes) {
    if (isBootstrapFile) {
      node.isBootstrapRoot = true;
    }
    if (!node.displayName) {
      node.displayName = formatArchitecturalTitle(
        node.name,
        node.kind,
        node.layer
      );
    }
    const trigger = detectNodeTrigger(node, strippedLines, res.imports);
    if (trigger) {
      node.triggerKind = trigger.triggerKind;
      node.triggerLabel = trigger.triggerLabel;
    }
  }
  return res;
}
