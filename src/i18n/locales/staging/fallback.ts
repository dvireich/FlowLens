// Staging strings for the "fallback" namespace (merged into ../en.ts and ../he.ts before release).
// Deterministic explanations shown before (or instead of) the AI's: layer purposes, flow stories,
// change summaries and reasons, improvement cards and offline Ask answers. Placeholders carry code
// names, file paths and other structured values, which stay exactly as the code writes them.
import { plural } from "../../translator";

export const en = {
  common: {
    namesAndMore: plural({ one: "{names} and {count} more", other: "{names} and {count} more" }),
    namesAndOtherParts: plural({
      one: "{names} and {count} other part",
      other: "{names} and {count} other parts"
    })
  },
  system: {
    handlesTwo: "{repo} — Handles {first} and {second} end to end.",
    runsOne: "{repo} — Runs {first} end to end.",
    narrative: "{repo} — Coordinates {stages} end to end.",
    narrativeChanged: plural({
      one: "{repo} — Coordinates {stages} end to end ({count} area modified in this diff).",
      other: "{repo} — Coordinates {stages} end to end ({count} areas modified in this diff)."
    }),
    coreWorkflows: "core application workflows"
  },
  concepts: {
    usedIn: "Used in {repo} workflows."
  },
  externalSystems: {
    "azure-eventhub": "Event Hubs",
    "service-bus": "Service Bus",
    "blob-storage": "blob storage",
    "sql-database": "SQL database",
    kusto: "Kusto",
    "cosmos-nosql": "Cosmos DB",
    "redis-cache": "Redis",
    "key-vault": "Key Vault",
    "ai-provider": "AI models",
    github: "GitHub",
    "azure-devops": "Azure DevOps",
    "git-vcs": "Git",
    filesystem: "local files",
    "http-api": "web services"
  },
  /** One outside system as the thing a layer gives access to ("GitHub access", "AI model access"). */
  externalSystemNouns: {
    "azure-eventhub": "Event Hub",
    "service-bus": "Service Bus",
    "blob-storage": "blob storage",
    "sql-database": "SQL database",
    kusto: "Kusto",
    "cosmos-nosql": "Cosmos DB",
    "redis-cache": "Redis",
    "key-vault": "Key Vault",
    "ai-provider": "AI model",
    github: "GitHub",
    "azure-devops": "Azure DevOps",
    "git-vcs": "Git",
    filesystem: "local file",
    "http-api": "web service"
  },
  entryKinds: {
    http_route: "HTTP",
    cli_command: "CLI",
    mcp_tool: "MCP",
    event_consumer: "background worker",
    scheduled_job: "scheduled jobs",
    ui_action: "UI",
    orchestrator: "orchestrator"
  },
  /** How each way in reaches the product, said from the user's side. */
  entryAudiences: {
    cli_command: "the terminal",
    http_route: "a browser or any HTTP client",
    mcp_tool: "AI agents over MCP",
    event_consumer: "background workers",
    scheduled_job: "a schedule",
    ui_action: "the screen",
    orchestrator: "other code"
  },
  architecture: {
    usesIts: "Uses its {names}.",
    toolingName: "Tooling",
    toolingPurpose: "Support files outside the product that nothing in it depends on: {files}.",
    integrationsName: "Integrations",
    integrationsNameWithKinds: "Integrations ({kinds})",
    uiName: "{name} UI",
    userInterfaceName: "User interface",
    accessName: "{systems} access",
    sharedPartsName: "Shared parts",
    integrations: "Lets you use {repo} from {audiences}.",
    drawsTopic: "Draws the {topic} on screen.",
    drawsScreen: "Draws what you see on screen.",
    talks: "Talks to {systems} for the rest of {repo}.",
    talksAbout: "Talks to {systems} to work with the {topic}.",
    handles: "Handles the {topic}.",
    holdsCode: "Holds the {word} code.",
    supports: "Supports the rest of {repo}."
  },
  stages: {
    blueprints: {
      presentation: {
        subtitle: "User Interface & Interactive Views",
        trigger: "Captures user navigation, filtering, and interactive inspection across the visual workspace",
        outcome: "translating user intent into live state updates and backend requests"
      },
      api: {
        subtitle: "Request Ingress & Host Entrypoints",
        trigger: "Receives incoming requests from clients, command-line invocations, and connected agent hosts",
        outcome: "validating parameters and routing commands into core application workflows"
      },
      application: {
        subtitle: "Core Workflows & Orchestration",
        trigger: "Coordinates the primary business and analysis workflows end to end",
        outcome: "enforcing rules, transforming data, and orchestrating downstream services"
      },
      domain: {
        subtitle: "Domain Rules & Service Contracts",
        trigger: "Encapsulates core domain entities, provider policies, and business invariants",
        outcome: "keeping core rules consistent and independent of external transport details"
      },
      infrastructure: {
        subtitle: "Persistence & System Adapters",
        trigger: "Executes data storage, repository queries, and low-level system operations",
        outcome: "bridging internal domain operations with concrete storage and runtime adapters"
      },
      shared: {
        subtitle: "Shared Schemas & Utilities",
        trigger: "Defines shared data models and cross-cutting contracts",
        outcome: "ensuring type-safe communication across every system layer"
      },
      external: {
        subtitle: "External Services & Runtime Boundaries",
        trigger: "Integrates with external network APIs, databases, and host runtimes",
        outcome: "completing end-to-end I/O across external system boundaries"
      }
    },
    description: "{trigger}, focusing on {themes} and {outcome}.",
    descriptionPlain: "{trigger}, {outcome}.",
    externalDescription:
      "Connects the application to {systems}, handling external network requests, persistence stores, and host runtime operations.",
    titles: {
      externalOne: "{name} Boundary",
      externalMany: "{names} Systems",
      externalDefault: "External Systems & Services",
      presentation: "{concept} Visual Experience",
      presentationDefault: "Interactive Visual Workspace",
      api: "{concept} Request Entrypoints",
      apiDefault: "Request & Host Entrypoints",
      application: "{concept} Workflow Pipeline",
      applicationDefault: "Core Workflow Orchestration",
      domain: "{concept} Domain Logic",
      domainDefault: "Core Domain Rules & Providers",
      infrastructure: "{concept} Data & System Adapters",
      infrastructureDefault: "Data Persistence & System Adapters",
      shared: "Shared Contracts & Schemas",
      default: "System Flow Stage"
    },
    themes: {
      graphVisualization: "interactive graph visualization",
      inspectionControls: "contextual inspection and review controls",
      providerConfiguration: "provider configuration and health checks",
      httpStreaming: "local HTTP and live event streaming",
      mcpTools: "Model Context Protocol agent tools",
      hostIntegration: "command-line and IDE host integration",
      targetResolution: "repository, branch, and pull request resolution",
      codeAnalysis: "multi-language code structure and semantic diff analysis",
      hotspotDetection: "proactive architectural hotspot detection",
      aiAutomation: "AI question answering and isolated worktree pull requests",
      forgeIntegration: "GitHub and Azure DevOps pull request integration",
      riskValidation: "real-time fraud and risk validation",
      payments: "checkout and payment processing",
      orders: "order lifecycle and invoice calculation",
      ledger: "durable ledger and database persistence",
      gitInspection: "non-destructive Git object and diff inspection",
      stemProcessing: "{stem} processing"
    },
    defaultStems: {
      request: "Request",
      core: "Core",
      domain: "Domain",
      storage: "Storage"
    },
    subFlows: {
      visualCanvas: {
        title: "Interactive Flow & Graph Canvas",
        role: "Spatial Rendering & Semantic Zoom",
        description:
          "Computes non-overlapping layouts, routes directional flow arrows, and renders interactive cards across zoom levels."
      },
      controlsDrawers: {
        title: "Navigation, Inspection & Review Panels",
        role: "Sidebar, Q&A & Change Controls",
        description:
          "Provides target switching, deep architectural Q&A, improvement review cards, and queued agent change controls."
      },
      clientState: {
        title: "Workspace State & Live Event Sync",
        role: "Application Shell & Server Sync",
        description:
          "Coordinates application state, theme preferences, API calls, and live Server-Sent Events synchronization."
      },
      httpSse: {
        title: "HTTP API & Live Event Stream",
        role: "REST Endpoints & SSE Broadcast",
        description:
          "Serves the web interface, handles target and review API requests, and streams real-time graph updates to clients."
      },
      hostEntrypoints: {
        title: "CLI, Copilot Canvas & MCP Entrypoints",
        role: "Developer & Agent Host Bridges",
        description:
          "Connects command-line invocations, GitHub Copilot side-panel canvases, and MCP coding agents to the live engine."
      },
      apiStem: {
        title: "{stem} Request Handling",
        role: "Endpoint Validation & Dispatch",
        description:
          "Accepts incoming {stemLower} requests, validates inputs, and dispatches execution to application services."
      },
      codeDiffAnalysis: {
        title: "Code Structure & Git Diff Analysis",
        role: "AST Extraction & Blast Radius",
        description:
          "Extracts classes, interfaces, and call edges across languages while mapping added, modified, and removed code changes."
      },
      targetResolution: {
        title: "Repository, Branch & PR Resolution",
        role: "Non-Destructive Ref Loader",
        description:
          "Resolves local checkouts, branch comparisons, and remote GitHub or Azure DevOps pull requests without altering working files."
      },
      agentExecution: {
        title: "AI Insights & Worktree PR Automation",
        role: "Grounded Q&A & Autonomous Edits",
        description:
          "Answers deep architectural questions and applies queued code changes inside isolated Git worktrees to open pull requests."
      },
      flowSynthesis: {
        title: "System Flow & Hotspot Orchestration",
        role: "Pipeline Synthesis & Quality Checks",
        description:
          "Synthesizes end-to-end system flows, detects architectural improvement hotspots, and coordinates live workspace refreshes."
      },
      riskValidation: {
        title: "Risk & Policy Validation",
        role: "Pre-Execution Safety Checks",
        description:
          "Evaluates business rules and real-time risk signals before allowing downstream state mutations."
      },
      appStem: {
        title: "{stem} Workflow Coordination",
        role: "Business Process Orchestration",
        description: "Orchestrates {stemLower} operations across domain policies and persistence boundaries."
      },
      forgeClients: {
        title: "GitHub & Azure DevOps Forge Clients",
        role: "Multi-Forge Auth & PR Operations",
        description:
          "Authenticates via environment tokens or Git credentials to inspect and create pull requests across GitHub and Azure DevOps."
      },
      aiSettings: {
        title: "Pluggable AI Providers & Settings",
        role: "Model Routing & Configuration",
        description:
          "Manages pluggable AI backends, encrypted local settings, and structured multi-file edit plans."
      },
      domainStem: {
        title: "{stem} Domain Rules",
        role: "Core Entities & Contracts",
        description: "Defines {stemLower} domain rules, calculations, and shared service contracts."
      },
      gitVcs: {
        title: "Git Object & Diff Inspection",
        role: "Version Control Adapter",
        description:
          "Reads source trees directly from Git commits, branches, and pull request refs while parsing unified diffs."
      },
      infraStem: {
        title: "{stem} Persistence & Gateways",
        role: "Repository & Storage Adapter",
        description: "Persists and retrieves {stemLower} records across underlying database and storage systems."
      },
      external: {
        role: "External System Boundary",
        description: "External integration boundary for {nameLower} operations."
      }
    },
    edges: {
      directBypass: "direct bypass",
      externalIo: "external I/O",
      serviceCall: "service call",
      invokes: "invokes",
      flowsTo: "flows to"
    }
  },
  structure: {
    roles: {
      trigger: {
        http_route: "HTTP entry point",
        cli_command: "Command-line entry point",
        mcp_tool: "Agent tool entry point",
        ui_action: "UI entry point",
        event_consumer: "Event handler",
        scheduled_job: "Scheduled job",
        orchestrator: "Workflow coordinator"
      },
      layer: {
        presentation: "Screen component",
        api: "Request handler",
        application: "Workflow coordinator",
        domain: "Business rules",
        infrastructure: "Infrastructure adapter",
        shared: "Shared types & helpers",
        external: "External system"
      },
      contract: "Contract",
      dataStore: "Data store",
      dataShape: "Data shape",
      ioAdapter: "I/O adapter",
      buildingBlock: "Building block"
    },
    purposes: {
      trigger: {
        http_route: "Entry point for HTTP requests: it takes each request and passes it to the code that does the work.",
        cli_command: "Entry point for command-line runs: it reads what was asked for and starts the work.",
        mcp_tool: "Entry point for AI agent tool calls: it takes each call and passes it to the code that answers it.",
        ui_action: "Entry point for what the user does on screen.",
        event_consumer: "Picks up incoming events or messages and processes them.",
        scheduled_job: "Runs on a schedule, without anyone asking.",
        orchestrator: "Coordinates a workflow that other parts of the system start."
      },
      contract: "A contract that implementations follow, so callers depend on its shape rather than on one implementation.",
      dataShape: "A data shape passed between parts of the system.",
      layer: {
        presentation: "Part of the user interface.",
        api: "Takes requests from outside and passes them to the code that does the work.",
        application: "Coordinates work across other parts of the code.",
        domain: "Holds logic that other parts of the code depend on.",
        infrastructure: "Low-level plumbing that other parts build on.",
        shared: "Types and helpers shared across modules.",
        external: "A system outside this codebase that the code talks to."
      },
      infrastructureIo: "Reads from and writes to systems outside the code, such as files, Git or remote services.",
      buildingBlock: "A building block used by other parts of the code."
    }
  },
  journeys: {
    theApp: "the app",
    executeMethod: "Execute {name}",
    titles: {
      http: "Use {product} over HTTP",
      cli: "Use {product} from the terminal",
      mcp: "Let AI agents use {product}",
      mcpVia: "Let AI agents use {product} via {channel}",
      event: "Process {subject} work in the background",
      scheduled: "Run scheduled {subject} work",
      ui: "Use {product} on screen",
      core: "Run the core {subject} work",
      persistTail: "Persist SQL {noun}",
      stateNoun: "{subject} State",
      orderLedgerState: "Order & Ledger State"
    },
    habits: {
      bypass: "It writes straight to storage, skipping the layer that normally sits in between.",
      retry: "It retries calls that fail instead of giving up at once.",
      guard: "It stops early when the input is not usable.",
      tryCatch: "It catches failures so one error does not stop the whole run."
    },
    steps: {
      removed: "{title} used to take part in this journey; this change removes it.",
      startsAndMovesOn: "The journey starts here and moves on to {callees}.",
      endsReaching: "The journey ends here, where it reaches {systems}.",
      startsHere: "The journey starts here.",
      handsWorkTo: "It hands the work to {callees}.",
      usedByAndCalls: "Used by {callers}, it calls on {callees}.",
      usedBy: "Used by {callers}.",
      callsOn: "It calls on {callees}.",
      worksWith: "It works with {systems}."
    },
    triggers: {
      ui_action: "Starts when you click or type in the app.",
      http_route: "Starts when a request arrives over HTTP.",
      cli_command: "Starts when you run a command in the terminal.",
      mcp_tool: "Starts when an AI agent calls one of its tools.",
      event_consumer: "Starts when new work arrives in the background.",
      scheduled_job: "Starts on a schedule, without anyone asking.",
      orchestrator: "Starts when another part of the app asks for this work."
    },
    startsAtRoute: "Starts when a request arrives at {route}.",
    outcomes: {
      ui_action: "The screen updates to show you the result.",
      http_route: "The caller gets the answer back.",
      cli_command: "You get the result in the terminal or in your browser.",
      mcp_tool: "The agent gets the answer back to use in its work.",
      event_consumer: "The result is handed back to the part that sent the work.",
      scheduled_job: "The work is done and saved for later.",
      orchestrator: "The result goes back to the part that asked for it."
    },
    alongTheWay: "Along the way it {effects}.",
    effects: {
      filesystem: "reads and saves files on this computer",
      "git-vcs": "reads your Git history",
      github: "talks to GitHub",
      "azure-devops": "talks to Azure DevOps",
      "ai-provider": "asks an AI model",
      "http-api": "calls web services",
      "sql-database": "reads and writes the database",
      "cosmos-nosql": "reads and writes the document store",
      "redis-cache": "uses a fast cache",
      "blob-storage": "stores and fetches files in cloud storage",
      "service-bus": "sends and receives queue messages",
      "azure-eventhub": "streams events",
      kusto: "queries the analytics store",
      "key-vault": "fetches secrets"
    },
    unreached: {
      noCallers: "0 callers and 0 imports from any module in the repository",
      referencedOnly: "Referenced only by unreached code ({callers}) — 0 paths from any entrypoint"
    }
  },
  changes: {
    retiredStep: "Retired legacy step removed in this change",
    newStep: "New step ({title}): {purpose}",
    addsToHandle: "Adds {title} to handle {what}",
    updatesHow: "Updates how {title} handles {methods}",
    refines: "Refines the request and data handling inside {title}",
    introduces: "Introduces {steps}",
    introducesTo: "Introduces {steps} to {methods}",
    bypassFromTo: "adds a direct bypass call from {source} straight to {target}",
    retires: "Retires {steps}",
    retiresAfter: "{summary}; retires {steps}",
    clauses: {
      bypassCall: "adds a direct Layer Bypass call straight to {targets}",
      connectsTo: "connects to {targets}",
      adds: "adds {items}",
      removes: "removes {items}",
      safetyCheck: "adds a safety check ({rule})",
      callsDirectly: "now calls {targets} directly across layers",
      nowConnectsTo: "now connects to {targets}",
      addsSupport: "adds support to {actions}",
      handlesRoutes: "adds handling for {routes}",
      reportsError: 'reports "{message}" when validation fails',
      updatesControls: 'updates "{label}" interface controls',
      updatesStatus: "updates HTTP {codes} response handling",
      readsSettings: "reads {keys} settings",
      tracks: "tracks {fields}",
      updates: "updates {actions}",
      retiresCalls: "retires calls to {targets}"
    },
    decisions: {
      guard: "input validation guards",
      retry: "automatic retry checks",
      errors: "error handling checks",
      branch: "conditional routing rules",
      loop: "batch loop processing"
    },
    node: {
      addsView: "Adds the {title} interface view{details}.",
      viewFor: " for {labels}",
      viewTo: " to {actions}",
      viewSendsTo: " and send actions to {targets}",
      addsRoute: "Adds {title} handling {route} requests{details}.",
      incomingHttp: "incoming HTTP",
      routeTo: " to {actions}",
      routeThrough: " through {targets}",
      introducesActions: "Introduces {title} to {actions}{details}.",
      using: " using {targets}",
      enforcing: " while enforcing {rules}",
      introducesContract: "Introduces {title} data contract tracking {fields}.",
      introducesConnecting: "Introduces {title} connecting workflow steps with {targets}.",
      introducesHandling: "Introduces {title} to handle {what} operations in the workflow.",
      removesSoNoLonger: "Removes {title} so {callers} no longer runs {actions}.",
      removesDisconnects: "Removes {title} and disconnects it from {callers}.",
      removesRetires: "Removes {title} and retires its {actions} logic.",
      removes: "Removes {title} from the active system workflow.",
      updatesLogic: "Updates {title} logic for {action}.",
      externalBoundary: "External integration boundary connecting the system to {system}."
    },
    rationale: {
      retired: "Retires unused legacy code so callers follow one clear active path.",
      resilience: "Keeps temporary network or service failures from crashing the request.",
      validation: "Catches invalid or risky inputs early before downstream state changes.",
      external: "Connects this step to live external storage or APIs needed by the feature.",
      screen: "Gives the user clearer visibility and direct controls right from the screen.",
      general: "Supports the updated end-to-end behavior on this branch."
    }
  },
  improvements: {
    layerName: "{layer} layer",
    directCall: "direct call",
    bypass: {
      title: "Decouple {source} from direct {target} access",
      whatToChange:
        "Route {source} ({sourceLayer}) through an application service or interface instead of calling {target} ({targetLayer}) directly via {via}.",
      whyItMatters:
        "Direct entrypoint-to-infrastructure coupling bypasses domain validation, duplicates orchestration rules across entrypoints, and makes unit testing harder."
    },
    cycle: {
      title: "Break circular dependency between {first} and {second}",
      whatToChange:
        "Extract the shared contract or callback shared by {first} and {second} into a dedicated interface or domain event so dependency flow becomes one-way.",
      whyItMatters:
        "Mutual dependencies create tight ripple effects during AI-assisted edits, complicate initialization order, and prevent isolated module testing."
    },
    io: {
      title: "Guard external I/O boundary in {name}",
      whatToChange:
        "Add structured error handling, timeout/cancellation awareness, and actionable failure context around {system} calls.",
      whatToChangeInMethod:
        "Add structured error handling, timeout/cancellation awareness, and actionable failure context around {system} calls in {method}().",
      whyItMatters:
        "Unguarded external I/O boundaries propagate raw network, CLI, or storage exceptions up the call stack without diagnostic context."
    },
    complexity: {
      title: "Split responsibilities in hotspot {name}",
      lines: plural({ one: "{count} line", other: "{count} lines" }),
      methods: plural({ one: "{count} method", other: "{count} methods" }),
      dependencies: plural({ one: "{count} outbound dependency", other: "{count} outbound dependencies" }),
      whatToChange: "Extract cohesive sub-responsibilities from {name} ({stats}) into focused collaborator modules.",
      whyItMatters:
        "Concentrating too many responsibilities in one component increases merge conflicts, cognitive load during code review, and blast radius on every change."
    },
    tests: {
      title: "Add behavioral tests covering modified {names}",
      whatToChange:
        "Create focused automated tests exercising the primary scenarios and failure edge cases of {names}.",
      whyItMatters:
        "Automated behavioral contracts catch regressions immediately when AI coding agents iterate on these components."
    }
  },
  ask: {
    steps: "Steps ({count})",
    codeEvidence: "Code evidence",
    calls: "Calls",
    callsLayer: "calls {name}: {why}",
    calledByLayer: "called by {name}: {why}",
    modules: "Modules ({count})",
    systemOverview: "{repo} — System Overview",
    primaryFlows: "Primary End-to-End Flows",
    keyComponents: "Key Components ({count})",
    status: "status",
    diffImpact: "Active Diff Impact",
    diffImpactCounts: "+{added} added, ~{modified} modified, -{removed} removed.",
    whatToChange: "What to change",
    whyItMatters: "Why it matters",
    affectedFiles: "Affected files",
    flowConnection: "Flow Connection",
    kind: "Kind",
    resolvedViaInterface: "resolved via DI interface {name}",
    callOrTrigger: "Call / Trigger",
    dependency: "dependency",
    diffStatus: "Diff Status",
    source: "Source",
    target: "Target",
    layerName: "{layer} layer",
    location: "Location",
    inboundCallers: "Inbound Callers ({count})",
    topLevelEntrypoint: "Top-level entrypoint",
    outboundDependencies: "Outbound Dependencies ({count})",
    noneLeaf: "None (leaf component)",
    methods: "Methods ({count})",
    structuralContext: "MoleCode structural context for {id} in {repo}.",
    question: "Question",
    synthesizedNote: "Synthesized directly from MoleCode static AST, DI call graph, and Git diff."
  }
};

export const he: typeof en = {
  common: {
    namesAndMore: plural({ one: "{names} ועוד אחד", other: "{names} ועוד {count}" }),
    namesAndOtherParts: plural({
      one: "{names} ורכיב נוסף",
      two: "{names} ועוד שני רכיבים",
      other: "{names} ועוד {count} רכיבים"
    })
  },
  system: {
    handlesTwo: "{repo} — מאפשר {first} וגם {second}, מקצה לקצה.",
    runsOne: "{repo} — מאפשר {first}, מקצה לקצה.",
    narrative: "{repo} — מתאם את {stages} מקצה לקצה.",
    narrativeChanged: plural({
      one: "{repo} — מתאם את {stages} מקצה לקצה (אזור אחד השתנה ב-diff הזה).",
      two: "{repo} — מתאם את {stages} מקצה לקצה (שני אזורים השתנו ב-diff הזה).",
      other: "{repo} — מתאם את {stages} מקצה לקצה ({count} אזורים השתנו ב-diff הזה)."
    }),
    coreWorkflows: "תהליכי הליבה של האפליקציה"
  },
  concepts: {
    usedIn: "משמש בתהליכים של {repo}."
  },
  externalSystems: {
    "azure-eventhub": "Event Hubs",
    "service-bus": "Service Bus",
    "blob-storage": "blob storage",
    "sql-database": "מסד נתונים SQL",
    kusto: "Kusto",
    "cosmos-nosql": "Cosmos DB",
    "redis-cache": "Redis",
    "key-vault": "Key Vault",
    "ai-provider": "מודלי AI",
    github: "GitHub",
    "azure-devops": "Azure DevOps",
    "git-vcs": "Git",
    filesystem: "קבצים מקומיים",
    "http-api": "שירותי web"
  },
  externalSystemNouns: {
    "azure-eventhub": "Event Hubs",
    "service-bus": "Service Bus",
    "blob-storage": "blob storage",
    "sql-database": "מסד הנתונים SQL",
    kusto: "Kusto",
    "cosmos-nosql": "Cosmos DB",
    "redis-cache": "Redis",
    "key-vault": "Key Vault",
    "ai-provider": "מודלי AI",
    github: "GitHub",
    "azure-devops": "Azure DevOps",
    "git-vcs": "Git",
    filesystem: "קבצים מקומיים",
    "http-api": "שירותי web"
  },
  entryKinds: {
    http_route: "HTTP",
    cli_command: "CLI",
    mcp_tool: "MCP",
    event_consumer: "תהליכי רקע",
    scheduled_job: "משימות מתוזמנות",
    ui_action: "UI",
    orchestrator: "תזמור"
  },
  entryAudiences: {
    cli_command: "הטרמינל",
    http_route: "דפדפן או כל לקוח HTTP",
    mcp_tool: "סוכני AI ב-MCP",
    event_consumer: "תהליכי רקע",
    scheduled_job: "תזמון קבוע",
    ui_action: "המסך",
    orchestrator: "קוד אחר"
  },
  architecture: {
    usesIts: "משתמשת ב-{names} שלה.",
    toolingName: "כלי עזר",
    toolingPurpose: "קבצי עזר מחוץ למוצר, שאף חלק בו לא תלוי בהם: {files}.",
    integrationsName: "אינטגרציות",
    integrationsNameWithKinds: "אינטגרציות ({kinds})",
    uiName: "ממשק {name}",
    userInterfaceName: "ממשק המשתמש",
    accessName: "גישה אל {systems}",
    sharedPartsName: "חלקים משותפים",
    integrations: "מאפשרת לעבוד עם {repo} דרך {audiences}.",
    drawsTopic: "מציגה על המסך את {topic}.",
    drawsScreen: "מציגה את מה שרואים על המסך.",
    talks: "מתקשרת עם {systems} עבור שאר החלקים של {repo}.",
    talksAbout: "מתקשרת עם {systems} כדי לעבוד עם {topic}.",
    handles: "מטפלת ב-{topic}.",
    holdsCode: "מכילה את הקוד של {word}.",
    supports: "תומכת בשאר החלקים של {repo}."
  },
  stages: {
    blueprints: {
      presentation: {
        subtitle: "ממשק משתמש ותצוגות אינטראקטיביות",
        trigger: "קולט ניווט, סינון ובדיקה אינטראקטיבית בכל סביבת העבודה החזותית",
        outcome: "מתרגם את מה שהמשתמשים מבקשים לעדכוני state חיים ולבקשות ל-backend"
      },
      api: {
        subtitle: "קבלת בקשות ונקודות כניסה",
        trigger: "מקבל בקשות נכנסות מלקוחות, מהרצות בשורת הפקודה ומסוכנים מחוברים",
        outcome: "מאמת פרמטרים ומנתב פקודות לתהליכי הליבה של האפליקציה"
      },
      application: {
        subtitle: "תהליכי ליבה ותזמור",
        trigger: "מתאם את התהליכים העסקיים ואת תהליכי הניתוח העיקריים מקצה לקצה",
        outcome: "אוכף חוקים, ממיר נתונים ומתזמר את השירותים שבהמשך"
      },
      domain: {
        subtitle: "חוקי דומיין וחוזי שירות",
        trigger: "מרכז את ישויות הדומיין, את המדיניות של הספקים ואת האינווריאנטים העסקיים",
        outcome: "שומר על חוקי הליבה עקביים ובלי תלות בפרטי התקשורת החיצונית"
      },
      infrastructure: {
        subtitle: "שמירת נתונים ומתאמי מערכת",
        trigger: "מבצע שמירת נתונים, שאילתות repository ופעולות מערכת ברמה נמוכה",
        outcome: "מגשר בין פעולות הדומיין הפנימיות לבין מתאמי האחסון וסביבת הריצה"
      },
      shared: {
        subtitle: "סכמות וכלים משותפים",
        trigger: "מגדיר מודלי נתונים משותפים וחוזים שחוצים את המערכת",
        outcome: "מבטיח תקשורת type-safe בין כל שכבות המערכת"
      },
      external: {
        subtitle: "שירותים חיצוניים וגבולות סביבת הריצה",
        trigger: "משתלב עם APIs ברשת, עם מסדי נתונים ועם סביבות ריצה חיצוניות",
        outcome: "משלים את ה-I/O מקצה לקצה מול מערכות חיצוניות"
      }
    },
    description: "{trigger}, עם דגש על {themes}. {outcome}.",
    descriptionPlain: "{trigger}. {outcome}.",
    externalDescription:
      "מחבר את האפליקציה אל {systems}, ומטפל בבקשות רשת חיצוניות, באחסון ובפעולות של סביבת הריצה.",
    titles: {
      externalOne: "הגבול מול {name}",
      externalMany: "מערכות {names}",
      externalDefault: "מערכות ושירותים חיצוניים",
      presentation: "החוויה החזותית של {concept}",
      presentationDefault: "סביבת עבודה חזותית אינטראקטיבית",
      api: "נקודות כניסה לבקשות {concept}",
      apiDefault: "נקודות כניסה לבקשות ולמארחים",
      application: "צינור התהליכים של {concept}",
      applicationDefault: "תזמור תהליכי הליבה",
      domain: "לוגיקת הדומיין של {concept}",
      domainDefault: "חוקי הדומיין והספקים המרכזיים",
      infrastructure: "מתאמי הנתונים והמערכת של {concept}",
      infrastructureDefault: "שמירת נתונים ומתאמי מערכת",
      shared: "חוזים וסכמות משותפים",
      default: "שלב בזרימת המערכת"
    },
    themes: {
      graphVisualization: "הצגה אינטראקטיבית של הגרף",
      inspectionControls: "כלי בדיקה וסקירה לפי הקשר",
      providerConfiguration: "הגדרת ספקים ובדיקות תקינות",
      httpStreaming: "שרת HTTP מקומי והזרמת אירועים חיה",
      mcpTools: "כלים לסוכנים ב-Model Context Protocol",
      hostIntegration: "שילוב עם שורת הפקודה ועם ה-IDE",
      targetResolution: "זיהוי repository, branch ו-pull request",
      codeAnalysis: "ניתוח מבנה הקוד בכמה שפות וניתוח diff סמנטי",
      hotspotDetection: "איתור יזום של נקודות חמות בארכיטקטורה",
      aiAutomation: "תשובות AI לשאלות ו-pull requests מ-worktree מבודד",
      forgeIntegration: "שילוב pull requests של GitHub ו-Azure DevOps",
      riskValidation: "בדיקות הונאה וסיכון בזמן אמת",
      payments: "checkout ועיבוד תשלומים",
      orders: "מחזור החיים של הזמנות וחישוב חשבוניות",
      ledger: "שמירה עמידה של ה-ledger במסד הנתונים",
      gitInspection: "קריאת אובייקטים ו-diff מ-Git בלי לשנות דבר",
      stemProcessing: "עיבוד {stem}"
    },
    defaultStems: {
      request: "API",
      core: "הליבה",
      domain: "הדומיין",
      storage: "האחסון"
    },
    subFlows: {
      visualCanvas: {
        title: "קנבס אינטראקטיבי של זרימות וגרף",
        role: "רינדור מרחבי וזום סמנטי",
        description: "מחשב פריסות בלי חפיפות, מנתב את חיצי הזרימה ומציג כרטיסים אינטראקטיביים בכל רמות הזום."
      },
      controlsDrawers: {
        title: "פאנלים לניווט, בדיקה וסקירה",
        role: "סרגל צד, שאלות ובקרת שינויים",
        description:
          "מאפשר להחליף יעד, לשאול שאלות עומק על הארכיטקטורה, לסקור הצעות לשיפור ולנהל שינויים שממתינים לסוכן."
      },
      clientState: {
        title: "מצב סביבת העבודה וסנכרון אירועים חי",
        role: "מעטפת האפליקציה וסנכרון מול השרת",
        description: "מתאם את ה-state של האפליקציה, את העדפות התצוגה, את קריאות ה-API ואת הסנכרון החי ב-Server-Sent Events."
      },
      httpSse: {
        title: "HTTP API וזרם אירועים חי",
        role: "נקודות קצה REST ושידור SSE",
        description: "מגיש את ממשק ה-web, מטפל בבקשות API של יעדים וסקירות, ומזרים ללקוחות עדכוני גרף בזמן אמת."
      },
      hostEntrypoints: {
        title: "נקודות כניסה מ-CLI, מ-Copilot Canvas ומ-MCP",
        role: "גשרים למפתחים ולסוכנים",
        description: "מחבר את המנוע החי להרצות משורת הפקודה, לקנבסים בפאנל הצד של GitHub Copilot ולסוכני קוד ב-MCP."
      },
      apiStem: {
        title: "טיפול בבקשות {stem}",
        role: "אימות בקשות וניתובן",
        description: "מקבל בקשות {stemLower} נכנסות, מאמת את הקלט ומעביר את הביצוע לשירותי האפליקציה."
      },
      codeDiffAnalysis: {
        title: "ניתוח מבנה הקוד וה-diff ב-Git",
        role: "חילוץ AST ורדיוס השפעה",
        description: "מחלץ מחלקות, ממשקים וקשרי קריאה בכמה שפות, וממפה את הקוד שנוסף, שונה או הוסר."
      },
      targetResolution: {
        title: "זיהוי repository, branch ו-PR",
        role: "טעינת refs בלי לשנות דבר",
        description:
          "מזהה checkouts מקומיים, השוואות בין branches ו-pull requests מרוחקים ב-GitHub או ב-Azure DevOps, בלי לשנות את קבצי העבודה."
      },
      agentExecution: {
        title: "תובנות AI ואוטומציית PR מ-worktree",
        role: "תשובות מבוססות קוד ועריכות אוטונומיות",
        description:
          "עונה על שאלות עומק בארכיטקטורה ומחיל שינויי קוד שממתינים בתור בתוך worktrees מבודדים של Git, כדי לפתוח pull requests."
      },
      flowSynthesis: {
        title: "זרימות המערכת ונקודות חמות",
        role: "בניית זרימות ובדיקות איכות",
        description: "בונה את זרימות המערכת מקצה לקצה, מאתר נקודות חמות לשיפור הארכיטקטורה ומתאם רענון חי של סביבת העבודה."
      },
      riskValidation: {
        title: "בדיקות סיכון ומדיניות",
        role: "בדיקות בטיחות לפני ביצוע",
        description: "בודק חוקים עסקיים ואותות סיכון בזמן אמת, לפני שהוא מאפשר לשנות state בהמשך הדרך."
      },
      appStem: {
        title: "תיאום התהליכים של {stem}",
        role: "תזמור תהליכים עסקיים",
        description: "מתזמר את פעולות {stemLower} מול מדיניות הדומיין וגבולות השמירה."
      },
      forgeClients: {
        title: "לקוחות GitHub ו-Azure DevOps",
        role: "הזדהות מול כמה forges ופעולות PR",
        description:
          "מזדהה עם tokens מהסביבה או עם פרטי הגישה של Git, כדי לקרוא וליצור pull requests ב-GitHub וב-Azure DevOps."
      },
      aiSettings: {
        title: "ספקי AI מתחלפים והגדרות",
        role: "ניתוב מודלים והגדרות",
        description: "מנהל backends מתחלפים של AI, הגדרות מקומיות מוצפנות ותוכניות עריכה מובנות לכמה קבצים."
      },
      domainStem: {
        title: "חוקי הדומיין של {stem}",
        role: "ישויות וחוזים מרכזיים",
        description: "מגדיר את חוקי הדומיין, החישובים וחוזי השירות המשותפים של {stemLower}."
      },
      gitVcs: {
        title: "קריאת אובייקטים ו-diff מ-Git",
        role: "מתאם לניהול גרסאות",
        description: "קורא עצי קוד ישירות מ-commits, מ-branches ומ-refs של pull requests ב-Git, ומפרק unified diffs."
      },
      infraStem: {
        title: "שמירה ושערים של {stem}",
        role: "מתאם Repository ואחסון",
        description: "שומר ושולף רשומות של {stemLower} ממסדי הנתונים וממערכות האחסון שמתחת."
      },
      external: {
        role: "גבול מול מערכת חיצונית",
        description: "גבול האינטגרציה החיצונית לפעולות של {nameLower}."
      }
    },
    edges: {
      directBypass: "עקיפה ישירה",
      externalIo: "I/O חיצוני",
      serviceCall: "קריאה לשירות",
      invokes: "מפעיל",
      flowsTo: "ממשיך אל"
    }
  },
  structure: {
    roles: {
      trigger: {
        http_route: "נקודת כניסה ל-HTTP",
        cli_command: "נקודת כניסה משורת הפקודה",
        mcp_tool: "נקודת כניסה לכלי סוכן",
        ui_action: "נקודת כניסה מהמסך",
        event_consumer: "מטפל באירועים",
        scheduled_job: "משימה מתוזמנת",
        orchestrator: "מתאם תהליך"
      },
      layer: {
        presentation: "רכיב מסך",
        api: "מטפל בבקשות",
        application: "מתאם תהליך",
        domain: "חוקים עסקיים",
        infrastructure: "מתאם תשתית",
        shared: "טיפוסים וכלים משותפים",
        external: "מערכת חיצונית"
      },
      contract: "חוזה",
      dataStore: "מאגר נתונים",
      dataShape: "מבנה נתונים",
      ioAdapter: "מתאם I/O",
      buildingBlock: "אבן בניין"
    },
    purposes: {
      trigger: {
        http_route: "נקודת הכניסה לבקשות HTTP: מקבלת כל בקשה ומעבירה אותה לקוד שעושה את העבודה.",
        cli_command: "נקודת הכניסה להרצות משורת הפקודה: קוראת מה התבקש ומתחילה את העבודה.",
        mcp_tool: "נקודת הכניסה לקריאות של סוכני AI לכלים: מקבלת כל קריאה ומעבירה אותה לקוד שעונה עליה.",
        ui_action: "נקודת הכניסה למה שעושים על המסך.",
        event_consumer: "אוסף אירועים או הודעות נכנסים ומעבד אותם.",
        scheduled_job: "רץ לפי תזמון, בלי שמישהו יבקש.",
        orchestrator: "מתאם תהליך שחלקים אחרים במערכת מתחילים."
      },
      contract: "חוזה שהמימושים מקיימים, כך שהקוראים תלויים במבנה שלו ולא במימוש מסוים.",
      dataShape: "מבנה נתונים שעובר בין חלקי המערכת.",
      layer: {
        presentation: "חלק מממשק המשתמש.",
        api: "מקבל בקשות מבחוץ ומעביר אותן לקוד שעושה את העבודה.",
        application: "מתאם עבודה בין חלקים אחרים בקוד.",
        domain: "מחזיק לוגיקה שחלקים אחרים בקוד תלויים בה.",
        infrastructure: "תשתית בסיסית שחלקים אחרים נשענים עליה.",
        shared: "טיפוסים וכלי עזר שמשותפים לכמה מודולים.",
        external: "מערכת מחוץ לבסיס הקוד, שהקוד מתקשר איתה."
      },
      infrastructureIo: "קורא וכותב למערכות מחוץ לקוד, כמו קבצים, Git או שירותים מרוחקים.",
      buildingBlock: "אבן בניין שחלקים אחרים בקוד משתמשים בה."
    }
  },
  journeys: {
    theApp: "האפליקציה",
    executeMethod: "הרצת {name}",
    titles: {
      http: "שימוש ב-{product} דרך HTTP",
      cli: "שימוש ב-{product} מהטרמינל",
      mcp: "סוכני AI עובדים עם {product}",
      mcpVia: "סוכני AI עובדים עם {product} דרך {channel}",
      event: "עיבוד {subject} ברקע",
      scheduled: "הרצה מתוזמנת של {subject}",
      ui: "שימוש ב-{product} על המסך",
      core: "הרצת עבודת הליבה של {subject}",
      persistTail: "שמירת {noun} ב-SQL",
      stateNoun: "המצב של {subject}",
      orderLedgerState: "מצב ההזמנות וה-ledger"
    },
    habits: {
      bypass: "כותב ישירות לאחסון, ומדלג על השכבה שבדרך כלל נמצאת באמצע.",
      retry: "מנסה שוב קריאות שנכשלו, במקום לוותר מיד.",
      guard: "עוצר מוקדם כשהקלט לא שמיש.",
      tryCatch: "תופס כשלים, כך ששגיאה אחת לא עוצרת את כל הריצה."
    },
    steps: {
      removed: "{title} היה חלק מהזרימה הזו; השינוי הזה מסיר אותו.",
      startsAndMovesOn: "הזרימה מתחילה כאן וממשיכה אל {callees}.",
      endsReaching: "הזרימה מסתיימת כאן, כשהיא מגיעה אל {systems}.",
      startsHere: "הזרימה מתחילה כאן.",
      handsWorkTo: "מכאן העבודה עוברת אל {callees}.",
      usedByAndCalls: "משמש את {callers} ונעזר ב-{callees}.",
      usedBy: "משמש את {callers}.",
      callsOn: "נעזר ב-{callees}.",
      worksWith: "עובד מול {systems}."
    },
    triggers: {
      ui_action: "מתחילה כשלוחצים או מקלידים באפליקציה.",
      http_route: "מתחילה כשמגיעה בקשה ב-HTTP.",
      cli_command: "מתחילה כשמריצים פקודה בטרמינל.",
      mcp_tool: "מתחילה כשסוכן AI קורא לאחד הכלים שלה.",
      event_consumer: "מתחילה כשמגיעה עבודה חדשה ברקע.",
      scheduled_job: "מתחילה לפי תזמון, בלי שמישהו יבקש.",
      orchestrator: "מתחילה כשחלק אחר באפליקציה מבקש את העבודה הזו."
    },
    startsAtRoute: "מתחילה כשמגיעה בקשה ל-{route}.",
    outcomes: {
      ui_action: "המסך מתעדכן ומציג את התוצאה.",
      http_route: "מי שקרא מקבל את התשובה בחזרה.",
      cli_command: "התוצאה מוצגת בטרמינל או בדפדפן.",
      mcp_tool: "הסוכן מקבל את התשובה וממשיך לעבוד איתה.",
      event_consumer: "התוצאה חוזרת לחלק ששלח את העבודה.",
      scheduled_job: "העבודה מסתיימת ונשמרת להמשך.",
      orchestrator: "התוצאה חוזרת לחלק שביקש אותה."
    },
    alongTheWay: "בדרך היא {effects}.",
    effects: {
      filesystem: "קוראת ושומרת קבצים במחשב הזה",
      "git-vcs": "קוראת את היסטוריית ה-Git",
      github: "מתקשרת עם GitHub",
      "azure-devops": "מתקשרת עם Azure DevOps",
      "ai-provider": "פונה למודל AI",
      "http-api": "קוראת לשירותי web",
      "sql-database": "קוראת וכותבת למסד הנתונים",
      "cosmos-nosql": "קוראת וכותבת למאגר המסמכים",
      "redis-cache": "משתמשת ב-cache מהיר",
      "blob-storage": "שומרת ושולפת קבצים מאחסון בענן",
      "service-bus": "שולחת ומקבלת הודעות בתור",
      "azure-eventhub": "מזרימה אירועים",
      kusto: "מריצה שאילתות על מאגר האנליטיקה",
      "key-vault": "שולפת סודות"
    },
    unreached: {
      noCallers: "אין לו אף קורא ואף import מאף מודול ב-repository",
      referencedOnly: "מוזכר רק בקוד שלא מגיעים אליו ({callers}) — אין אליו אף מסלול מנקודת כניסה"
    }
  },
  changes: {
    retiredStep: "שלב ישן שהשינוי הזה מסיר",
    newStep: "שלב חדש ({title}): {purpose}",
    addsToHandle: "הוספת {title} לטיפול ב-{what}",
    updatesHow: "עדכון האופן שבו {title} מטפל ב-{methods}",
    refines: "שיפור הטיפול בבקשות ובנתונים בתוך {title}",
    introduces: "הוספת {steps}",
    introducesTo: "הוספת {steps} לטובת {methods}",
    bypassFromTo: "הוספת קריאה ישירה מ-{source} אל {target}, שעוקפת את השכבה שביניהם",
    retires: "הסרת {steps}",
    retiresAfter: "{summary}; הסרת {steps}",
    clauses: {
      bypassCall: "הוספת קריאה ישירה שעוקפת שכבה אל {targets}",
      connectsTo: "חיבור אל {targets}",
      adds: "הוספת {items}",
      removes: "הסרת {items}",
      safetyCheck: "הוספת בדיקת בטיחות ({rule})",
      callsDirectly: "קריאה ישירה אל {targets}, מעבר לגבולות השכבות",
      nowConnectsTo: "חיבור חדש אל {targets}",
      addsSupport: "הוספת תמיכה ב-{actions}",
      handlesRoutes: "הוספת טיפול ב-{routes}",
      reportsError: 'החזרת השגיאה "{message}" כשהבדיקה נכשלת',
      updatesControls: 'עדכון הפקדים של "{label}" בממשק',
      updatesStatus: "עדכון הטיפול בתשובות HTTP {codes}",
      readsSettings: "קריאת ההגדרות {keys}",
      tracks: "מעקב אחרי {fields}",
      updates: "עדכון {actions}",
      retiresCalls: "הסרת הקריאות אל {targets}"
    },
    decisions: {
      guard: "בדיקות תקינות לקלט",
      retry: "ניסיונות חוזרים אוטומטיים",
      errors: "טיפול בשגיאות",
      branch: "חוקי ניתוב מותנים",
      loop: "עיבוד באצוות בלולאה"
    },
    node: {
      addsView: "הוספת המסך {title}{details}.",
      viewFor: " עבור {labels}",
      viewTo: " שמאפשר {actions}",
      viewSendsTo: " ושולח פעולות אל {targets}",
      addsRoute: "הוספת {title} לטיפול בבקשות {route}{details}.",
      incomingHttp: "HTTP נכנסות",
      routeTo: " כדי לבצע {actions}",
      routeThrough: " דרך {targets}",
      introducesActions: "הוספת {title} כדי לבצע {actions}{details}.",
      using: " בעזרת {targets}",
      enforcing: " תוך אכיפת {rules}",
      introducesContract: "הוספת חוזה הנתונים {title}, שעוקב אחרי {fields}.",
      introducesConnecting: "הוספת {title}, שמחבר שלבים בתהליך עם {targets}.",
      introducesHandling: "הוספת {title} לטיפול בפעולות {what} בתהליך.",
      removesSoNoLonger: "הסרת {title}, כך ש-{callers} כבר לא מריץ את {actions}.",
      removesDisconnects: "הסרת {title} וניתוקו מ-{callers}.",
      removesRetires: "הסרת {title} יחד עם הלוגיקה של {actions}.",
      removes: "הסרת {title} מהתהליך הפעיל של המערכת.",
      updatesLogic: "עדכון הלוגיקה של {title} עבור {action}.",
      externalBoundary: "גבול אינטגרציה חיצוני שמחבר את המערכת אל {system}."
    },
    rationale: {
      retired: "הסרת קוד ישן שלא בשימוש, כדי שכל הקוראים יעברו במסלול פעיל אחד וברור.",
      resilience: "כדי שתקלות זמניות ברשת או בשירות לא יפילו את הבקשה.",
      validation: "כדי לתפוס קלט לא תקין או מסוכן מוקדם, לפני שה-state משתנה בהמשך.",
      external: "כדי לחבר את השלב הזה לאחסון חיצוני או ל-APIs שהפיצ'ר צריך.",
      screen: "כדי לתת תמונה ברורה יותר ושליטה ישירה מתוך המסך.",
      general: "כדי לתמוך בהתנהגות המעודכנת מקצה לקצה ב-branch הזה."
    }
  },
  improvements: {
    layerName: "שכבת {layer}",
    directCall: "קריאה ישירה",
    bypass: {
      title: "ניתוק הגישה הישירה של {source} אל {target}",
      whatToChange:
        "להעביר את {source} ({sourceLayer}) דרך שירות אפליקציה או ממשק, במקום לקרוא ל-{target} ({targetLayer}) ישירות דרך {via}.",
      whyItMatters:
        "צימוד ישיר בין נקודת כניסה לתשתית עוקף את הבדיקות של הדומיין, משכפל חוקי תזמור בין נקודות הכניסה ומקשה על בדיקות יחידה."
    },
    cycle: {
      title: "שבירת התלות המעגלית בין {first} ל-{second}",
      whatToChange:
        "לחלץ את החוזה או את ה-callback ש-{first} ו-{second} חולקים לממשק ייעודי או ל-domain event, כך שהתלות תזרום לכיוון אחד בלבד.",
      whyItMatters:
        "תלות הדדית גורמת לכל עריכה, גם בעזרת AI, להתגלגל לשני הצדדים, מסבכת את סדר האתחול ומונעת בדיקה מבודדת של כל מודול."
    },
    io: {
      title: "הגנה על גבול ה-I/O החיצוני ב-{name}",
      whatToChange:
        "להוסיף טיפול מובנה בשגיאות, תמיכה ב-timeout ובביטול, והקשר ברור לכשלים סביב הקריאות ל-{system}.",
      whatToChangeInMethod:
        "להוסיף טיפול מובנה בשגיאות, תמיכה ב-timeout ובביטול, והקשר ברור לכשלים סביב הקריאות ל-{system} ב-{method}().",
      whyItMatters:
        "כשגבול I/O חיצוני לא מוגן, חריגות גולמיות של רשת, CLI או אחסון עולות במעלה מחסנית הקריאות בלי שום הקשר לאבחון."
    },
    complexity: {
      title: "פיצול תחומי האחריות בנקודה החמה {name}",
      lines: plural({ one: "שורה אחת", two: "שתי שורות", other: "{count} שורות" }),
      methods: plural({ one: "מתודה אחת", two: "שתי מתודות", other: "{count} מתודות" }),
      dependencies: plural({ one: "תלות יוצאת אחת", two: "שתי תלויות יוצאות", other: "{count} תלויות יוצאות" }),
      whatToChange: "לחלץ מ-{name} ({stats}) תחומי אחריות מגובשים למודולים ממוקדים שעובדים יחד.",
      whyItMatters:
        "ריכוז של יותר מדי תחומי אחריות ברכיב אחד מגדיל את הסיכוי לקונפליקטים ב-merge, את העומס ב-code review ואת רדיוס ההשפעה של כל שינוי."
    },
    tests: {
      title: "הוספת בדיקות התנהגות ל-{names} ששונו",
      whatToChange: "לכתוב בדיקות אוטומטיות ממוקדות לתרחישים העיקריים ולמקרי הקצה של כשל ב-{names}.",
      whyItMatters: "חוזים התנהגותיים אוטומטיים תופסים רגרסיות מיד, כשסוכני קוד מבוססי AI עובדים על הרכיבים האלה."
    }
  },
  ask: {
    steps: "שלבים ({count})",
    codeEvidence: "ראיות מהקוד",
    calls: "קריאות",
    callsLayer: "קוראת אל {name}: {why}",
    calledByLayer: "נקראת על ידי {name}: {why}",
    modules: "מודולים ({count})",
    systemOverview: "{repo} — סקירת המערכת",
    primaryFlows: "הזרימות העיקריות מקצה לקצה",
    keyComponents: "רכיבים מרכזיים ({count})",
    status: "סטטוס",
    diffImpact: "ההשפעה של ה-diff",
    diffImpactCounts: "+{added} נוספו, ~{modified} שונו, -{removed} הוסרו.",
    whatToChange: "מה לשנות",
    whyItMatters: "למה זה חשוב",
    affectedFiles: "קבצים מושפעים",
    flowConnection: "חיבור בזרימה",
    kind: "סוג",
    resolvedViaInterface: "דרך ממשק ה-DI {name}",
    callOrTrigger: "קריאה / טריגר",
    dependency: "תלות",
    diffStatus: "סטטוס ב-diff",
    source: "מקור",
    target: "יעד",
    layerName: "שכבת {layer}",
    location: "מיקום",
    inboundCallers: "קוראים נכנסים ({count})",
    topLevelEntrypoint: "נקודת כניסה ברמה העליונה",
    outboundDependencies: "תלויות יוצאות ({count})",
    noneLeaf: "אין (רכיב עלה)",
    methods: "מתודות ({count})",
    structuralContext: "ההקשר המבני של {id} ב-{repo}, לפי MoleCode.",
    question: "השאלה",
    synthesizedNote: "נבנה ישירות מהניתוח הסטטי של MoleCode: ה-AST, גרף הקריאות וה-DI, וה-diff ב-Git."
  }
};
