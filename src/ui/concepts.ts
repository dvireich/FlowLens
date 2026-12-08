import { translate, type Catalog, type TranslationKey } from "./i18n";

export type ConceptCategory =
  | "Web & Networking"
  | "Architecture"
  | "Git & Code Review"
  | "Cloud & Data"
  | "AI & Agents"
  | "Reliability";

/**
 * A concept the overlay can explain. For built-in concepts `shortTip`,
 * `detailedExplanation` and `concreteExample` read in the active UI language;
 * `term` and `fullName` are the technical names and stay as written.
 */
export interface ConceptDefinition {
  id: string;
  term: string;
  fullName: string;
  category: ConceptCategory;
  aliases: string[];
  caseSensitive?: boolean;
  shortTip: string;
  detailedExplanation: string;
  concreteExample: string;
  exampleSnippet?: string;
  exampleLang?: string;
}

type ConceptStrings = Catalog["concepts"];
type ConceptTextKey = Exclude<keyof ConceptStrings, "categories" | "tooltip" | "popup">;

const CATEGORY_TEXT_KEYS: Record<ConceptCategory, keyof ConceptStrings["categories"]> = {
  "Web & Networking": "webNetworking",
  Architecture: "architecture",
  "Git & Code Review": "gitCodeReview",
  "Cloud & Data": "cloudData",
  "AI & Agents": "aiAgents",
  Reliability: "reliability"
};

/** Catalog key of a category's display name. */
export function conceptCategoryKey(category: ConceptCategory): TranslationKey {
  return `concepts.categories.${CATEGORY_TEXT_KEYS[category]}`;
}

type ConceptProse = "shortTip" | "detailedExplanation" | "concreteExample";

interface BuiltInConcept extends Omit<ConceptDefinition, ConceptProse> {
  textKey: ConceptTextKey;
}

/** The prose is looked up on every read, so it follows a language switch. */
function withTranslatedProse({ textKey, ...data }: BuiltInConcept): ConceptDefinition {
  return {
    ...data,
    get shortTip() {
      return translate(`concepts.${textKey}.shortTip`);
    },
    get detailedExplanation() {
      return translate(`concepts.${textKey}.detailedExplanation`);
    },
    get concreteExample() {
      return translate(`concepts.${textKey}.concreteExample`);
    }
  };
}

const BUILT_IN_CONCEPTS: BuiltInConcept[] = [
  {
    id: "api",
    textKey: "api",
    term: "API",
    fullName: "Application Programming Interface",
    category: "Web & Networking",
    aliases: ["API", "APIs"],
    caseSensitive: true,
    exampleSnippet: `// UI asks the server API for the current flow snapshot\nconst response = await fetch("/api/snapshot");\nconst data = await response.json();`,
    exampleLang: "ts"
  },
  {
    id: "sse",
    textKey: "sse",
    term: "SSE",
    fullName: "Server-Sent Events",
    category: "Web & Networking",
    aliases: ["SSE", "Server-Sent Events"],
    caseSensitive: true,
    exampleSnippet: `const stream = new EventSource("/api/events");\n// The event names the new map; the map itself is fetched once.\nstream.addEventListener("snapshot", async (event) => {\n  const { id } = JSON.parse(event.data);\n  if (id !== shownId) updateDiagram(await (await fetch("/api/snapshot?lod=0")).json());\n});`,
    exampleLang: "ts"
  },
  {
    id: "mcp",
    textKey: "mcp",
    term: "MCP",
    fullName: "Model Context Protocol",
    category: "AI & Agents",
    aliases: ["MCP", "Model Context Protocol"],
    caseSensitive: true,
    exampleSnippet: `{\n  "mcpServers": {\n    "molecode": { "command": "npx", "args": ["molecode", "mcp"] }\n  }\n}`,
    exampleLang: "json"
  },
  {
    id: "json-rpc",
    textKey: "jsonRpc",
    term: "JSON-RPC",
    fullName: "JSON Remote Procedure Call",
    category: "Web & Networking",
    aliases: ["JSON-RPC"],
    exampleSnippet: `{"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}`,
    exampleLang: "json"
  },
  {
    id: "rest",
    textKey: "rest",
    term: "REST",
    fullName: "Representational State Transfer (HTTP API)",
    category: "Web & Networking",
    aliases: ["REST"],
    caseSensitive: true,
    exampleSnippet: `PUT https://api.github.com/repos/acme/app/pulls/42/merge\n{"merge_method": "squash"}`,
    exampleLang: "http"
  },
  {
    id: "ast",
    textKey: "ast",
    term: "AST",
    fullName: "Abstract Syntax Tree",
    category: "Architecture",
    aliases: ["AST"],
    caseSensitive: true,
    exampleSnippet: `ClassDeclaration(CheckoutController)\n  └─ Method(SubmitCheckout)\n       └─ Guard(sku == "blocked")`,
    exampleLang: "ts"
  },
  {
    id: "di",
    textKey: "di",
    term: "DI",
    fullName: "Dependency Injection",
    category: "Architecture",
    aliases: ["DI", "Dependency Injection"],
    caseSensitive: true,
    exampleSnippet: `public class OrderOrchestrator(ILedgerRepository ledger)\n{\n    public Task Process(string sku) => ledger.RecordEntry(sku);\n}`,
    exampleLang: "cs"
  },
  {
    id: "layer-bypass",
    textKey: "layerBypass",
    term: "Layer Bypass",
    fullName: "Architectural Layer Bypass",
    category: "Architecture",
    aliases: ["Layer Bypass", "layer bypass", "direct bypass"],
    exampleSnippet: `// Shortcut that skips OrderOrchestrator rules:\nawait _directLedger.RecordEntry(sku);`,
    exampleLang: "cs"
  },
  {
    id: "blast-radius",
    textKey: "blastRadius",
    term: "Blast Radius",
    fullName: "Change Blast Radius",
    category: "Git & Code Review",
    aliases: ["Blast Radius", "blast radius"]
  },
  {
    id: "worktree",
    textKey: "worktree",
    term: "Worktree",
    fullName: "Git Worktree (Isolated Checkout)",
    category: "Git & Code Review",
    aliases: ["Worktree", "worktree", "worktrees"],
    exampleSnippet: `git worktree add ../temp-run -b molecode/fix-retry main`,
    exampleLang: "sh"
  },
  {
    id: "pull-request",
    textKey: "pullRequest",
    term: "Pull Request",
    fullName: "Pull Request (PR)",
    category: "Git & Code Review",
    aliases: ["Pull Request", "Pull Requests", "PR", "PRs"],
    caseSensitive: true,
  },
  {
    id: "dto",
    textKey: "dto",
    term: "DTO",
    fullName: "Data Transfer Object (Data Contract)",
    category: "Architecture",
    aliases: ["DTO", "DTOs"],
    caseSensitive: true,
    exampleSnippet: `export interface CheckoutRequest {\n  sku: string;\n  amount: number;\n}`,
    exampleLang: "ts"
  },
  {
    id: "orchestrator",
    textKey: "orchestrator",
    term: "Orchestrator",
    fullName: "Workflow Orchestrator",
    category: "Architecture",
    aliases: ["Orchestrator", "orchestrator", "orchestration"]
  },
  {
    id: "sql",
    textKey: "sql",
    term: "SQL",
    fullName: "Structured Query Language (Relational Database)",
    category: "Cloud & Data",
    aliases: ["SQL"],
    caseSensitive: true,
    exampleSnippet: `SELECT id, amount, status FROM orders WHERE customer_id = @id;`,
    exampleLang: "sql"
  },
  {
    id: "event-hubs",
    textKey: "eventHubs",
    term: "Event Hubs",
    fullName: "Azure Event Hubs (Event Streaming)",
    category: "Cloud & Data",
    aliases: ["Event Hubs", "Event Hub"]
  },
  {
    id: "blob-storage",
    textKey: "blobStorage",
    term: "Blob Storage",
    fullName: "Cloud Object / Blob Storage (Azure Blob / AWS S3)",
    category: "Cloud & Data",
    aliases: ["Blob Storage", "Object Storage"]
  },
  {
    id: "kusto",
    textKey: "kusto",
    term: "Kusto",
    fullName: "Azure Data Explorer (Kusto / KQL)",
    category: "Cloud & Data",
    aliases: ["Kusto", "KQL"]
  },
  {
    id: "redis",
    textKey: "redis",
    term: "Redis",
    fullName: "Redis In-Memory Cache & Store",
    category: "Cloud & Data",
    aliases: ["Redis"]
  },
  {
    id: "cosmos-db",
    textKey: "cosmosDb",
    term: "Cosmos DB",
    fullName: "Azure Cosmos DB (Distributed NoSQL)",
    category: "Cloud & Data",
    aliases: ["Cosmos DB", "NoSQL"]
  },
  {
    id: "key-vault",
    textKey: "keyVault",
    term: "Key Vault",
    fullName: "Cloud Secret & Key Vault",
    category: "Cloud & Data",
    aliases: ["Key Vault"]
  },
  {
    id: "idempotency",
    textKey: "idempotency",
    term: "Idempotency",
    fullName: "Idempotent Operation Guarantee",
    category: "Reliability",
    aliases: ["Idempotency", "idempotency", "idempotent"]
  },
  {
    id: "retry",
    textKey: "retry",
    term: "Retry",
    fullName: "Transient Fault Retry & Backoff",
    category: "Reliability",
    aliases: ["Retry", "Retries", "retry", "backoff"]
  },
  {
    id: "webhook",
    textKey: "webhook",
    term: "Webhook",
    fullName: "HTTP Event Callback (Webhook)",
    category: "Web & Networking",
    aliases: ["Webhook", "Webhooks", "webhook"]
  },
  {
    id: "cli",
    textKey: "cli",
    term: "CLI",
    fullName: "Command-Line Interface",
    category: "Architecture",
    aliases: ["CLI", "CLIs"],
    caseSensitive: true,
  },
  {
    id: "sdk",
    textKey: "sdk",
    term: "SDK",
    fullName: "Software Development Kit",
    category: "Architecture",
    aliases: ["SDK", "SDKs"],
    caseSensitive: true,
  },
  {
    id: "pat",
    textKey: "pat",
    term: "PAT",
    fullName: "Personal Access Token",
    category: "Git & Code Review",
    aliases: ["PAT"],
    caseSensitive: true,
  },
  {
    id: "oauth",
    textKey: "oauth",
    term: "OAuth",
    fullName: "Open Authorization (Delegated Sign-In)",
    category: "Web & Networking",
    aliases: ["OAuth"]
  },
  {
    id: "telemetry",
    textKey: "telemetry",
    term: "Telemetry",
    fullName: "Application Telemetry (Logs, Metrics & Traces)",
    category: "Reliability",
    aliases: ["Telemetry", "telemetry"]
  },
  {
    id: "websocket",
    textKey: "websocket",
    term: "WebSocket",
    fullName: "Two-Way Persistent WebSocket",
    category: "Web & Networking",
    aliases: ["WebSocket", "WebSockets"]
  }
];


export const CONCEPT_CATALOG: ConceptDefinition[] = BUILT_IN_CONCEPTS.map(withTranslatedProse);

interface AliasEntry {
  alias: string;
  aliasLower: string;
  caseSensitive: boolean;
  concept: ConceptDefinition;
}

const SORTED_ALIASES: AliasEntry[] = CONCEPT_CATALOG.flatMap((concept) =>
  concept.aliases.map((alias) => ({
    alias,
    aliasLower: alias.toLowerCase(),
    caseSensitive: Boolean(concept.caseSensitive && alias.length <= 4),
    concept
  }))
).sort((a, b) => b.alias.length - a.alias.length);

let dynamicAliases: AliasEntry[] = [];

/** Built-in + dynamic aliases, longest first, bucketed by lower-cased first character. */
let aliasesByFirstChar = indexAliases(SORTED_ALIASES);
/** Map tiles re-render the same titles over and over (e.g. every dive-out remount). */
const segmentCache = new Map<string, ConceptTextSegment[]>();
const SEGMENT_CACHE_LIMIT = 4000;

function indexAliases(sorted: AliasEntry[]): Map<string, AliasEntry[]> {
  const index = new Map<string, AliasEntry[]>();
  for (const entry of sorted) {
    const key = entry.alias[0]!.toLowerCase();
    const bucket = index.get(key);
    if (bucket) bucket.push(entry);
    else index.set(key, [entry]);
  }
  return index;
}

function rebuildAliasIndex(): void {
  aliasesByFirstChar = indexAliases(
    dynamicAliases.length > 0
      ? [...SORTED_ALIASES, ...dynamicAliases].sort(
          (a, b) => b.alias.length - a.alias.length
        )
      : SORTED_ALIASES
  );
  segmentCache.clear();
}

export function registerDynamicConcepts(
  discovered?: Array<{
    term: string;
    fullName: string;
    category?: string;
    shortTip: string;
    detailedExplanation: string;
    concreteExample: string;
  }>
): void {
  if (!discovered || discovered.length === 0) {
    dynamicAliases = [];
    rebuildAliasIndex();
    return;
  }
  const builtInLower = new Set(SORTED_ALIASES.map((a) => a.aliasLower));
  dynamicAliases = discovered
    .filter((d) => d.term && !builtInLower.has(d.term.toLowerCase()))
    .map((d, idx) => {
      const concept: ConceptDefinition = {
        id: `dyn-${idx}-${d.term.toLowerCase()}`,
        term: d.term,
        fullName: d.fullName || d.term,
        category: "Architecture",
        aliases: [d.term],
        caseSensitive: d.term.length <= 4 && d.term === d.term.toUpperCase(),
        shortTip: d.shortTip,
        detailedExplanation: d.detailedExplanation || d.shortTip,
        concreteExample: d.concreteExample
      };
      return {
        alias: d.term,
        aliasLower: d.term.toLowerCase(),
        caseSensitive: Boolean(concept.caseSensitive),
        concept
      };
    });
  rebuildAliasIndex();
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[A-Za-z0-9_]/.test(ch);
}

export type ConceptTextSegment =
  | { kind: "text"; text: string }
  | { kind: "concept"; text: string; concept: ConceptDefinition };

/**
 * Splits plain text into alternating plain text and matched Concept terms using
 * strict word boundaries and case-awareness for short acronyms (`API`, `SSE`, `MCP`, `DI`, `PR`).
 */
export function segmentTextWithConcepts(text: string): ConceptTextSegment[] {
  if (!text || text.length < 2) {
    return [{ kind: "text", text }];
  }
  const cached = segmentCache.get(text);
  if (cached) return cached;
  const segments = segmentUncached(text);
  if (segmentCache.size >= SEGMENT_CACHE_LIMIT) segmentCache.clear();
  segmentCache.set(text, segments);
  return segments;
}

function segmentUncached(text: string): ConceptTextSegment[] {
  const segments: ConceptTextSegment[] = [];
  let cursor = 0;
  let plainStart = 0;
  const len = text.length;

  while (cursor < len) {
    const prevChar = cursor > 0 ? text[cursor - 1] : undefined;
    if (!isWordChar(prevChar)) {
      let matchedEntry: AliasEntry | null = null;

      for (const entry of aliasesByFirstChar.get(text[cursor]!.toLowerCase()) ?? []) {
        const endIdx = cursor + entry.alias.length;
        if (endIdx > len) continue;
        const afterChar = endIdx < len ? text[endIdx] : undefined;
        if (isWordChar(afterChar)) continue;

        const candidate = text.slice(cursor, endIdx);
        const isMatch = entry.caseSensitive
          ? candidate === entry.alias
          : candidate.toLowerCase() === entry.aliasLower;
        if (isMatch) {
          matchedEntry = entry;
          break;
        }
      }

      if (matchedEntry) {
        if (cursor > plainStart) {
          segments.push({
            kind: "text",
            text: text.slice(plainStart, cursor)
          });
        }
        const matchedText = text.slice(
          cursor,
          cursor + matchedEntry.alias.length
        );
        segments.push({
          kind: "concept",
          text: matchedText,
          concept: matchedEntry.concept
        });
        cursor += matchedEntry.alias.length;
        plainStart = cursor;
        continue;
      }
    }
    cursor += 1;
  }

  if (plainStart < len) {
    segments.push({
      kind: "text",
      text: text.slice(plainStart)
    });
  }

  return segments.length > 0 ? segments : [{ kind: "text", text }];
}
