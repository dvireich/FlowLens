export interface ConceptDefinition {
  id: string;
  term: string;
  fullName: string;
  category:
    | "Web & Networking"
    | "Architecture"
    | "Git & Code Review"
    | "Cloud & Data"
    | "AI & Agents"
    | "Reliability";
  aliases: string[];
  caseSensitive?: boolean;
  shortTip: string;
  detailedExplanation: string;
  concreteExample: string;
  exampleSnippet?: string;
  exampleLang?: string;
}

export const CONCEPT_CATALOG: ConceptDefinition[] = [
  {
    id: "api",
    term: "API",
    fullName: "Application Programming Interface",
    category: "Web & Networking",
    aliases: ["API", "APIs"],
    caseSensitive: true,
    shortTip:
      "A clear menu of requests a frontend or external app can send to the server to read data or trigger an action.",
    detailedExplanation:
      "An API is the front desk between two parts of software. Instead of reaching directly into another module's internal files or database, one part sends a structured request (like 'get the current snapshot' or 'submit an order') and receives a structured answer back.",
    concreteExample:
      "When MoleCode opens in your browser, the UI calls GET /api/snapshot to fetch the flow diagram and POST /api/ask when you ask a question.",
    exampleSnippet: `// UI asks the server API for the current flow snapshot\nconst response = await fetch("/api/snapshot");\nconst data = await response.json();`,
    exampleLang: "ts"
  },
  {
    id: "sse",
    term: "SSE",
    fullName: "Server-Sent Events",
    category: "Web & Networking",
    aliases: ["SSE", "Server-Sent Events"],
    caseSensitive: true,
    shortTip:
      "A live one-way connection where the server automatically pushes instant updates to the browser the moment something changes.",
    detailedExplanation:
      "Normally a browser has to keep asking the server 'did anything change yet?'. With Server-Sent Events (SSE), the browser opens one lightweight HTTP connection and keeps listening — whenever a file changes on disk or an AI agent finishes a step, the server pushes the update immediately.",
    concreteExample:
      "MoleCode opens /api/events via EventSource so the moment you edit a file or an AI agent creates a branch, your flow diagram refreshes live with zero manual reload.",
    exampleSnippet: `const stream = new EventSource("/api/events");\nstream.addEventListener("snapshot", (event) => {\n  updateDiagram(JSON.parse(event.data));\n});`,
    exampleLang: "ts"
  },
  {
    id: "mcp",
    term: "MCP",
    fullName: "Model Context Protocol",
    category: "AI & Agents",
    aliases: ["MCP", "Model Context Protocol"],
    caseSensitive: true,
    shortTip:
      "An open standard (like USB-C for AI agents) that lets tools like Claude Code or GitHub Copilot call local tools and inspect context.",
    detailedExplanation:
      "Model Context Protocol (MCP) gives AI coding assistants a standard way to discover and run external tools safely over local messages. Instead of building a custom plugin for every AI assistant, one MCP server lets any compatible AI read your architecture and pinned review notes.",
    concreteExample:
      "Running `npx molecode mcp` exposes tools like `molecode_summary` and `molecode_pending_feedback` so Claude Code or Copilot can inspect your system flow directly.",
    exampleSnippet: `{\n  "mcpServers": {\n    "molecode": { "command": "npx", "args": ["molecode", "mcp"] }\n  }\n}`,
    exampleLang: "json"
  },
  {
    id: "json-rpc",
    term: "JSON-RPC",
    fullName: "JSON Remote Procedure Call",
    category: "Web & Networking",
    aliases: ["JSON-RPC"],
    shortTip:
      "A simple message format where one program calls a function in another program by sending a small JSON request and matching the reply by ID.",
    detailedExplanation:
      "JSON-RPC is a lightweight protocol for two processes to talk over standard input/output or a socket. Every request has a `method` name, `params`, and an `id`, and the receiver replies with `{ id, result }`.",
    concreteExample:
      "GitHub Copilot extensions and MCP servers communicate over stdio using JSON-RPC 2.0 messages.",
    exampleSnippet: `{"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}`,
    exampleLang: "json"
  },
  {
    id: "rest",
    term: "REST",
    fullName: "Representational State Transfer (HTTP API)",
    category: "Web & Networking",
    aliases: ["REST"],
    caseSensitive: true,
    shortTip:
      "The standard web style of organizing server URLs around resources using GET (read), POST (create/run), PUT (update), and DELETE.",
    detailedExplanation:
      "A REST API uses ordinary HTTP URLs and verbs so any browser, CLI, or service can interact with it predictably: GET reads information without changing anything, while POST/PUT/DELETE modify state.",
    concreteExample:
      "Merging a GitHub Pull Request sends `PUT /repos/{owner}/{repo}/pulls/{number}/merge` over GitHub's REST API.",
    exampleSnippet: `PUT https://api.github.com/repos/acme/app/pulls/42/merge\n{"merge_method": "squash"}`,
    exampleLang: "http"
  },
  {
    id: "ast",
    term: "AST",
    fullName: "Abstract Syntax Tree",
    category: "Architecture",
    aliases: ["AST"],
    caseSensitive: true,
    shortTip:
      "A structured tree representation of source code (classes, functions, calls, and if-guards) rather than raw plain text.",
    detailedExplanation:
      "When a parser reads code, it turns raw text into a structured tree of declarations, methods, imports, and control-flow branches. Analyzing code structurally avoids false matches inside comments or strings.",
    concreteExample:
      "MoleCode extracts classes, methods, `if` guards, and `SqlConnection` calls from real code structure while ignoring text inside comments or string quotes.",
    exampleSnippet: `ClassDeclaration(CheckoutController)\n  └─ Method(SubmitCheckout)\n       └─ Guard(sku == "blocked")`,
    exampleLang: "ts"
  },
  {
    id: "di",
    term: "DI",
    fullName: "Dependency Injection",
    category: "Architecture",
    aliases: ["DI", "Dependency Injection"],
    caseSensitive: true,
    shortTip:
      "Passing a component its collaborators from the outside (often through an interface) instead of hardcoding `new Database()` inside it.",
    detailedExplanation:
      "With Dependency Injection, a service asks for an interface contract (such as `ILedgerRepository`) in its constructor, and the app wires the real implementation (`SqlLedgerRepository`) at startup. That keeps business logic easy to test and swap.",
    concreteExample:
      "`OrderOrchestrator` calls `_ledger.RecordEntry()`, and MoleCode traces that interface call straight to `SqlLedgerRepository` (`ILedgerRepository → SqlLedgerRepository`).",
    exampleSnippet: `public class OrderOrchestrator(ILedgerRepository ledger)\n{\n    public Task Process(string sku) => ledger.RecordEntry(sku);\n}`,
    exampleLang: "cs"
  },
  {
    id: "layer-bypass",
    term: "Layer Bypass",
    fullName: "Architectural Layer Bypass",
    category: "Architecture",
    aliases: ["Layer Bypass", "layer bypass", "direct bypass"],
    shortTip:
      "A shortcut where a top-level UI or API controller skips the business layer and writes straight to a database or repository.",
    detailedExplanation:
      "Clean architectures separate HTTP/UI handling from business rules and database storage. When a controller bypasses the orchestration layer to touch storage directly, validation rules, retries, and audit logs get skipped.",
    concreteExample:
      "If `CheckoutController` calls `SqlLedgerRepository` directly instead of going through `OrderOrchestrator`, MoleCode flags it as a Violet Improvement Hotspot.",
    exampleSnippet: `// Shortcut that skips OrderOrchestrator rules:\nawait _directLedger.RecordEntry(sku);`,
    exampleLang: "cs"
  },
  {
    id: "blast-radius",
    term: "Blast Radius",
    fullName: "Change Blast Radius",
    category: "Git & Code Review",
    aliases: ["Blast Radius", "blast radius"],
    shortTip:
      "The set of flows, components, and immediate neighbors that could be affected by a code change.",
    detailedExplanation:
      "Even a small 5-line edit inside a shared service can affect three upstream endpoints and two downstream databases. The Blast Radius highlights both the edited components and the immediate callers/callees connected to them.",
    concreteExample:
      "Toggling 'Changed Only' focuses the diagram on modified steps and their direct neighbors so you review impact in seconds."
  },
  {
    id: "worktree",
    term: "Worktree",
    fullName: "Git Worktree (Isolated Checkout)",
    category: "Git & Code Review",
    aliases: ["Worktree", "worktree", "worktrees"],
    shortTip:
      "A separate temporary folder linked to your Git repo so an AI agent can edit, test, and commit on a new branch without touching your open files.",
    detailedExplanation:
      "Normally switching branches in Git changes all the files in your working folder. `git worktree` creates a clean side-folder on its own branch sharing the same Git history, so an AI coding agent can build a PR in parallel while your main folder stays untouched.",
    concreteExample:
      "When you click 'Build' (with PR selected) in MoleCode, the agent edits and runs tests inside a temporary worktree, pushes a new branch, opens the PR, and cleans up the temp folder.",
    exampleSnippet: `git worktree add ../temp-run -b molecode/fix-retry main`,
    exampleLang: "sh"
  },
  {
    id: "pull-request",
    term: "Pull Request",
    fullName: "Pull Request (PR)",
    category: "Git & Code Review",
    aliases: ["Pull Request", "Pull Requests", "PR", "PRs"],
    caseSensitive: true,
    shortTip:
      "A proposed set of code changes on a branch ready for visual review, discussion, automated checks, and merging into `main`.",
    detailedExplanation:
      "A Pull Request (PR) packages commits on a feature branch so teammates (or you reviewing an AI agent's work) can inspect what changed behaviorally before merging it into the main codebase.",
    concreteExample:
      "Paste any GitHub or Azure DevOps PR link into MoleCode (`⌘K`) to review its behavioral changes flow-by-flow and merge it right from the sidebar."
  },
  {
    id: "dto",
    term: "DTO",
    fullName: "Data Transfer Object (Data Contract)",
    category: "Architecture",
    aliases: ["DTO", "DTOs"],
    caseSensitive: true,
    shortTip:
      "A plain data object (fields & types, no heavy logic) used to pass structured information cleanly between steps or over an API.",
    detailedExplanation:
      "A DTO defines the exact shape of data crossing a boundary — for example, `OrderRequest` with `sku`, `amount`, and `currency` — so both caller and receiver agree on every field.",
    concreteExample:
      "Expanding 'Rules & Design' on a step card shows the Data Contracts and highlights any newly added or modified fields.",
    exampleSnippet: `export interface CheckoutRequest {\n  sku: string;\n  amount: number;\n}`,
    exampleLang: "ts"
  },
  {
    id: "orchestrator",
    term: "Orchestrator",
    fullName: "Workflow Orchestrator",
    category: "Architecture",
    aliases: ["Orchestrator", "orchestrator", "orchestration"],
    shortTip:
      "A coordinator service that runs multi-step business work in the right order (validate → check fraud → charge → save).",
    detailedExplanation:
      "Instead of letting controllers or UI components call five services directly, an Orchestrator owns the step-by-step sequence, error handling, and rollback logic in one clear place.",
    concreteExample:
      "`OrderOrchestrator` coordinates fraud scoring, invoice calculation, and SQL ledger persistence in sequence."
  },
  {
    id: "sql",
    term: "SQL",
    fullName: "Structured Query Language (Relational Database)",
    category: "Cloud & Data",
    aliases: ["SQL"],
    caseSensitive: true,
    shortTip:
      "A relational database (like PostgreSQL, SQL Server, or SQLite) that stores structured tables with strict ACID transaction guarantees.",
    detailedExplanation:
      "SQL databases organize data into rows and tables with schemas, indexes, and atomic transactions — ideal for financial ledgers, orders, and user accounts where data must stay consistent.",
    concreteExample:
      "MoleCode detects `SqlConnection`, `DbContext`, `PrismaClient`, or `Npgsql` and marks the step with a SQL Database emblem.",
    exampleSnippet: `SELECT id, amount, status FROM orders WHERE customer_id = @id;`,
    exampleLang: "sql"
  },
  {
    id: "event-hubs",
    term: "Event Hubs",
    fullName: "Azure Event Hubs (Event Streaming)",
    category: "Cloud & Data",
    aliases: ["Event Hubs", "Event Hub"],
    shortTip:
      "A high-throughput cloud event stream (similar to Kafka) capable of ingesting millions of telemetry or domain events per second.",
    detailedExplanation:
      "Instead of making a user wait while analytics, fraud audit, and billing systems all run synchronously, a service publishes an event to Event Hubs in milliseconds and downstream consumers process the stream independently.",
    concreteExample:
      "`FraudRiskEngine` publishes real-time checkout risk telemetry via `EventHubProducerClient`."
  },
  {
    id: "blob-storage",
    term: "Blob Storage",
    fullName: "Cloud Object / Blob Storage (Azure Blob / AWS S3)",
    category: "Cloud & Data",
    aliases: ["Blob Storage", "Object Storage"],
    shortTip:
      "Durable cloud storage for files, audit snapshots, images, and large documents rather than database rows.",
    detailedExplanation:
      "Object/Blob storage (Azure Blob Storage, Amazon S3) stores arbitrary files cheaply and durably over HTTPS, organized into containers/buckets.",
    concreteExample:
      "Archiving raw payment audit payloads into an `audit` container with `BlobContainerClient`."
  },
  {
    id: "kusto",
    term: "Kusto",
    fullName: "Azure Data Explorer (Kusto / KQL)",
    category: "Cloud & Data",
    aliases: ["Kusto", "KQL"],
    shortTip:
      "A fast log and telemetry analytics engine queried with Kusto Query Language (KQL) across billions of time-series events.",
    detailedExplanation:
      "Kusto (Azure Data Explorer) indexes streaming logs, metrics, and business events so engineers and services can filter, aggregate, and spot anomalies in seconds.",
    concreteExample:
      "`StormEvents | where State == 'TEXAS' | summarize count() by EventType`"
  },
  {
    id: "redis",
    term: "Redis",
    fullName: "Redis In-Memory Cache & Store",
    category: "Cloud & Data",
    aliases: ["Redis"],
    shortTip:
      "An ultra-fast in-memory key-value store (<1ms) used for caching hot data, rate-limiting, and short-lived locks.",
    detailedExplanation:
      "Reading from disk or a remote SQL query can take 10–50ms; Redis keeps frequently accessed data in RAM so repeated lookups return in sub-millisecond time.",
    concreteExample:
      "Caching session tokens or idempotency keys in Redis with a 15-minute expiration (`TTL`)."
  },
  {
    id: "cosmos-db",
    term: "Cosmos DB",
    fullName: "Azure Cosmos DB (Distributed NoSQL)",
    category: "Cloud & Data",
    aliases: ["Cosmos DB", "NoSQL"],
    shortTip:
      "A globally distributed document database that stores flexible JSON documents with low-latency reads and writes.",
    detailedExplanation:
      "Document/NoSQL stores like Cosmos DB, MongoDB, and DynamoDB store JSON-like records partitioned by a key instead of rigid relational joins, scaling horizontally across regions.",
    concreteExample:
      "Storing per-tenant JSON configuration or shopping cart documents via `CosmosClient`."
  },
  {
    id: "key-vault",
    term: "Key Vault",
    fullName: "Cloud Secret & Key Vault",
    category: "Cloud & Data",
    aliases: ["Key Vault"],
    shortTip:
      "A secure encrypted vault for API keys, certificates, and connection strings so secrets never sit in source code.",
    detailedExplanation:
      "Instead of hardcoding passwords or tokens in config files, services authenticate with managed identity (`DefaultAzureCredential`) and fetch secrets from Key Vault at runtime.",
    concreteExample:
      "`await secretClient.GetSecretAsync(\"PaymentGatewayApiKey\")`"
  },
  {
    id: "idempotency",
    term: "Idempotency",
    fullName: "Idempotent Operation Guarantee",
    category: "Reliability",
    aliases: ["Idempotency", "idempotency", "idempotent"],
    shortTip:
      "Ensuring that if the same request is accidentally sent twice (e.g. double-click or network retry), the side effect only happens once.",
    detailedExplanation:
      "Networks drop responses all the time. If a client retries a payment request with the same `Idempotency-Key`, an idempotent server recognizes the key and returns the original receipt instead of charging the card a second time.",
    concreteExample:
      "Checking `IdempotencyKey` before inserting a ledger entry prevents duplicate charges on retry."
  },
  {
    id: "retry",
    term: "Retry",
    fullName: "Transient Fault Retry & Backoff",
    category: "Reliability",
    aliases: ["Retry", "Retries", "retry", "backoff"],
    shortTip:
      "Automatically re-attempting a temporary network or rate-limit failure (429 / 503) after a short pause instead of failing immediately.",
    detailedExplanation:
      "Cloud calls occasionally blip for 100ms or hit a rate limit (`HTTP 429`). Exponential backoff waits `200ms`, `400ms`, `800ms` between retries so temporary hiccups heal automatically without overwhelming the downstream service.",
    concreteExample:
      "Retrying an external fraud-check API up to 3 times on `HTTP 429` before surfacing an error."
  },
  {
    id: "webhook",
    term: "Webhook",
    fullName: "HTTP Event Callback (Webhook)",
    category: "Web & Networking",
    aliases: ["Webhook", "Webhooks", "webhook"],
    shortTip:
      "An HTTP POST notification that an external service sends to your server URL whenever an event occurs (like 'payment succeeded' or 'PR opened').",
    detailedExplanation:
      "Instead of polling Stripe or GitHub every minute to check if an event happened, you register a callback URL (`/webhooks/stripe`) and they POST the event payload to you right when it happens.",
    concreteExample:
      "GitHub sends a `pull_request.synchronize` webhook payload whenever new commits are pushed to a PR."
  },
  {
    id: "cli",
    term: "CLI",
    fullName: "Command-Line Interface",
    category: "Architecture",
    aliases: ["CLI", "CLIs"],
    caseSensitive: true,
    shortTip:
      "A terminal command (`npx molecode`, `git`, `gh`) that runs directly from the shell or can be invoked by automation and AI agents.",
    detailedExplanation:
      "CLIs take text flags and arguments (`molecode --port 4200`) and return exit codes and structured output, making them fast for both developers and AI agents to compose.",
    concreteExample:
      "Running `npx molecode` in any Git repository launches the local server and opens the interactive visual workspace."
  },
  {
    id: "sdk",
    term: "SDK",
    fullName: "Software Development Kit",
    category: "Architecture",
    aliases: ["SDK", "SDKs"],
    caseSensitive: true,
    shortTip:
      "An official library of typed functions and classes (`@microsoft/copilot-sdk`, `@azure/storage-blob`) that wraps a platform's raw protocol.",
    detailedExplanation:
      "Rather than hand-crafting raw HTTP headers, retries, or JSON-RPC frames, an SDK gives you ready-made functions (`joinSession()`, `createCanvas()`) with TypeScript types.",
    concreteExample:
      "MoleCode uses `@microsoft/copilot-sdk/extension` to register its side-panel Canvas inside GitHub Copilot."
  },
  {
    id: "pat",
    term: "PAT",
    fullName: "Personal Access Token",
    category: "Git & Code Review",
    aliases: ["PAT"],
    caseSensitive: true,
    shortTip:
      "A scoped secret token generated in GitHub or Azure DevOps that lets tools authenticate to APIs on your behalf without using your password.",
    detailedExplanation:
      "Unlike a full account password, a PAT can be restricted to specific permissions (such as `repo` or `Code Read & Write`) and revoked anytime.",
    concreteExample:
      "MoleCode automatically reuses your existing `gh` CLI or Git Credential Manager login so you rarely even need to paste a PAT manually."
  },
  {
    id: "oauth",
    term: "OAuth",
    fullName: "Open Authorization (Delegated Sign-In)",
    category: "Web & Networking",
    aliases: ["OAuth"],
    shortTip:
      "The secure 'Sign in with GitHub / Microsoft' flow that grants an app a scoped access token without ever sharing your password.",
    detailedExplanation:
      "With OAuth, you approve access in the provider's browser page, and the app receives a short-lived token limited to only the permissions you approved.",
    concreteExample:
      "`gh auth login` uses OAuth device sign-in to store a GitHub token securely in your OS keychain."
  },
  {
    id: "telemetry",
    term: "Telemetry",
    fullName: "Application Telemetry (Logs, Metrics & Traces)",
    category: "Reliability",
    aliases: ["Telemetry", "telemetry"],
    shortTip:
      "Live operational signals (timings, error rates, and event traces) emitted by running code so you can see how it behaves in production.",
    detailedExplanation:
      "Telemetry answers 'is the system healthy right now and why was that request slow?' by recording structured events, latency histograms, and distributed request IDs.",
    concreteExample:
      "Streaming fraud-score latency and decision outcomes to Azure Event Hubs or OpenTelemetry."
  },
  {
    id: "websocket",
    term: "WebSocket",
    fullName: "Two-Way Persistent WebSocket",
    category: "Web & Networking",
    aliases: ["WebSocket", "WebSockets"],
    shortTip:
      "A persistent two-way connection where both browser and server can send messages back and forth at any instant.",
    detailedExplanation:
      "While SSE streams live updates one-way from server to browser over standard HTTP, WebSockets upgrade the connection into a full two-way pipe for multiplayer apps or live chat.",
    concreteExample:
      "Live collaborative cursors and multiplayer whiteboards stream coordinates over a WebSocket."
  }
];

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
