import { plural } from "../translator";
import * as fallback from "./staging/fallback";

/** English strings: the source catalog every other language is typed against. */
export const en = {
  common: {
    close: "Close",
    cancel: "Cancel",
    save: "Save",
    back: "Back",
    retry: "Retry",
    loading: "Loading…",
    copy: "Copy",
    copied: "Copied",
    open: "Open",
    more: "More",
    less: "Less",
    showMore: "Show more",
    showLess: "Show less",
    dismiss: "Dismiss",
    unknown: "Unknown",
    none: "None",
    files: plural({ one: "{count} file", other: "{count} files" }),
    items: plural({ one: "{count} item", other: "{count} items" })
  },
  language: {
    sectionTitle: "Explanation language",
    sectionHint:
      "The interface and every AI explanation use this language. Code, file paths and identifiers always stay as written.",
    systemDefault: "Match my system",
    systemDefaultHint: "Currently {language}",
    switchedTo: "Language switched to {language}"
  },
  labels: {
    layers: {
      presentation: "Presentation",
      api: "API & Routing",
      application: "Application",
      domain: "Domain",
      infrastructure: "Infrastructure",
      shared: "Shared",
      external: "External I/O"
    },
    diff: {
      added: "Added",
      modified: "Modified",
      removed: "Removed",
      unchanged: "Unchanged"
    },
    improvementCategories: {
      layer_bypass: "Layer Bypass",
      high_coupling: "High Coupling",
      circular_dependency: "Circular Dependency",
      unhandled_external_io: "Unhandled External I/O",
      god_component: "Oversized Component",
      missing_tests: "Missing Test Coverage",
      ai_architecture: "Architecture Opportunity"
    },
    nodeKinds: {
      controller: "Controller",
      service: "Service",
      repository: "Repository",
      interface: "Interface",
      class: "Class",
      record: "Record",
      component: "Component",
      module: "Module",
      external: "External"
    }
  },
  app: {
    loading: {
      title: "Synthesizing System Map & Layers",
      detail: "Analyzing symbols, call chains, and diff blast radius..."
    },
    unreachable: {
      title: "MoleCode Backend Unreachable",
      serverDown: "Unable to reach MoleCode local server ({endpoint}).",
      startServer: "Start the MoleCode server and retry.",
      retryConnection: "Retry Connection",
      exploreDemo: "Explore Interactive Demo Snapshot"
    },
    errors: {
      switchTarget: "Failed to switch target.",
      refresh: "Failed to refresh snapshot.",
      pinChange: "Failed to pin change.",
      agentRun: "Agent execution failed.",
      connectAccount: "Failed to connect account.",
      signOut: "Failed to sign out.",
      mergePullRequest: "Failed to merge Pull Request."
    },
    agentRun: {
      preparingPr: "Preparing worktree branch and invoking coding agent...",
      applyingLocal: "Applying requested changes to working tree..."
    },
    codeSheet: {
      backToFlow: "Back to Flow",
      backToMap: "Back to Map"
    },
    conceptQuestion: "How does this project use {term} ({fullName})?"
  },
  settings: {
    dialogLabel: "MoleCode Settings",
    title: "Settings",
    subtitle: "AI engine, Git accounts, editor plugins & workspace preferences",
    verifyConnections: "Verify Connections",
    closeSettings: "Close settings",
    nav: {
      label: "Settings Categories",
      ai: "AI Engine",
      forges: "Git & Pull Requests",
      integrations: "Editor & MCP Plugins",
      preferences: "Appearance"
    },
    ai: {
      activeRuntime: "Active AI Runtime",
      verify: "Verify",
      chooseProvider: "Choose AI Provider",
      hideKeys: "Hide keys",
      revealKeys: "Reveal keys",
      status: {
        verified: "Verified",
        verifiedWithLatency: "Verified · {latency}ms",
        unreachable: "Unreachable",
        needsSetup: "Needs setup",
        ready: "Ready",
        staticMode: "Static mode"
      },
      reasons: {
        ready:
          "Signed-in AI runtime detected and ready for flow explanations, Q&A, and automated PRs.",
        staticMode:
          "Deterministic code & flow analysis works immediately; connect an AI provider below for Q&A and PR automation."
      },
      recommended: "Recommended",
      readiness: {
        ready: "Ready",
        auto: "Auto",
        detected: "Detected",
        cli: "CLI",
        keySet: "Key set",
        apiKey: "API key",
        local: "Local",
        configured: "Configured",
        template: "Template"
      },
      providers: {
        auto: {
          title: "Auto (Zero-Config)",
          subtitle: "Uses the first signed-in coding agent or API key on this machine"
        },
        copilot: {
          title: "GitHub Copilot",
          subtitle: "Native Copilot CLI & workspace session integration"
        },
        claude: {
          title: "Claude Code",
          subtitle: "Local Anthropic Claude Code CLI agent"
        },
        codex: {
          title: "OpenAI Codex",
          subtitle: "Codex CLI ({command}) in a sandboxed worktree"
        },
        geminiCli: {
          title: "Gemini CLI",
          subtitle: "Google's Gemini CLI agent, headless"
        },
        cursor: {
          title: "Cursor Agent",
          subtitle: "Cursor's agent CLI ({command})"
        },
        openai: {
          title: "OpenAI / Compatible",
          subtitle: "GPT-4.1, o3, Azure OpenAI, or any v1 chat endpoint"
        },
        anthropic: {
          title: "Anthropic API",
          subtitle: "Direct Claude Sonnet / Opus API key connection"
        },
        gemini: {
          title: "Google Gemini",
          subtitle: "Direct Gemini Pro / Flash API key connection"
        },
        ollama: {
          title: "Ollama (Local)",
          subtitle: "100% offline local models on localhost:11434"
        },
        custom: {
          title: "Custom Agent CLI",
          subtitle: "Bring any shell command or internal company agent"
        },
        aider: {
          title: "Aider",
          subtitle: "Aider in the worktree; changes only"
        }
      },
      drawers: {
        openai: "OpenAI / Compatible Endpoint",
        anthropic: "Anthropic Claude API",
        gemini: "Google Gemini API",
        ollama: "Ollama Local Runtime",
        custom: "Custom Agent CLI Command"
      },
      fields: {
        apiKey: "API Key",
        model: "Model",
        baseUrl: "Base URL",
        geminiApiKey: "Gemini API Key",
        localModel: "Local Model",
        commandTemplate: "Shell command template (supports {prompt} or {promptFile})"
      },
      separateAgent: {
        label: "Use a separate agent for Pull Request code edits",
        description:
          "Route worktree code changes to a dedicated coding agent (for example Codex, Cursor or Aider) while questions stay on your primary model."
      },
      testAgent: "Test agent"
    },
    forges: {
      test: "Test",
      configure: "Configure",
      tokenOptional: "Personal Access Token (optional)",
      status: {
        connected: "Connected",
        needsSignIn: "Needs sign-in",
        notSignedIn: "Not signed in",
        notConfigured: "Not configured",
        optional: "Optional"
      },
      github: {
        connectedReason: "Authenticated to {host} for PR inspection, creation, and merging.",
        missingReason: "Sign in via GitHub CLI ({command}) or add a Personal Access Token.",
        hostLabel: "GitHub / Enterprise Host",
        tokenPlaceholder: "ghp_... or github_pat_..."
      },
      azdo: {
        connectedReason: "Authenticated for Azure DevOps pull requests and branch comparisons.",
        missingReason:
          "Connect only when working with dev.azure.com or visualstudio.com repositories.",
        orgUrlLabel: "Default Organization URL",
        patPlaceholder: "Azure DevOps PAT"
      },
      workflow: {
        heading: "Pull Request Workflow Defaults",
        draftLabel: "Open agent pull requests as Draft",
        draftDescription:
          "Creates newly generated PRs in Draft state so you can review the visual diff before marking Ready.",
        azdoMcpLabel: "Enable Azure DevOps MCP bridge",
        azdoMcpDescription:
          "Allows local MCP hosts to inspect Azure DevOps pull request threads and metadata.",
        branchPrefix: "Generated Branch Prefix"
      }
    },
    integrations: {
      changeFailed: "Couldn't change the integration.",
      registeredInAll: "Registered MoleCode in {names}.",
      registeredInSomeThenFailed: "Registered MoleCode in {names}. {error}",
      bannerTitle: "Use MoleCode inside your coding tools",
      bannerSummary: plural({
        one: "{detected} of {count} tool found on this machine; MoleCode is in {installed}. Restart a tool after installing so it loads MoleCode.",
        other:
          "{detected} of {count} tools found on this machine; MoleCode is in {installed}. Restart a tool after installing so it loads MoleCode."
      }),
      installAllDetected: "Install in all detected",
      toolsLabel: "Coding tools",
      update: "Update",
      install: "Install",
      remove: "Remove",
      copyJson: "Copy JSON",
      status: {
        installed: "Installed",
        detected: "Detected",
        notFound: "Not found"
      },
      tools: {
        copilot: "The MoleCode Canvas in the side panel, plus {tools} tools.",
        claudeCode: "MCP server for the Claude Code CLI.",
        codex: "MCP server for the Codex CLI, IDE extension and app.",
        cursor: "MCP server for Cursor's agent and its CLI.",
        windsurf: "MCP server for Windsurf's Cascade agent.",
        vscode: "MCP server for agent mode in VS Code.",
        gemini: "MCP server for Google's Gemini CLI.",
        claudeDesktop: "MCP server for the Claude desktop app."
      },
      mcp: {
        heading: "Any other MCP host",
        hint: "Add this server to the host's MCP config to give it the MoleCode tools."
      }
    },
    preferences: {
      themeTitle: "Appearance Theme",
      themes: {
        dark: {
          title: "Obsidian Dark",
          subtitle: "High-contrast deep slate"
        },
        light: {
          title: "Alabaster Light",
          subtitle: "Crisp daylight paper"
        },
        system: {
          title: "Match Host / OS",
          subtitle: "Syncs with Copilot theme"
        }
      },
      watcher: {
        label: "Live Working-Tree Watcher",
        description:
          "Automatically refreshes flows via Server-Sent Events the instant files change on disk."
      }
    },
    footer: {
      saved: "Saved changes",
      saveChanges: "Save Changes"
    },
    externalService: {
      dependencyTitle: "External dependency: {service}",
      labels: {
        aiProvider: "AI Runtime",
        filesystem: "Disk Storage"
      }
    }
  },
  account: {
    authSource: {
      ghCli: "GitHub CLI",
      gitCredential: "Git Credentials",
      token: "Personal Token",
      env: "Environment",
      azCli: "Azure CLI",
      signedOut: "Signed out",
      notConnected: "Not connected"
    },
    connectedUser: "Connected user",
    authenticatedAccount: "Authenticated Account",
    signedOut: "Signed out",
    notSignedIn: "Not signed in",
    openProfile: "Open profile",
    disconnectedHint: {
      github: "Sign in to load private GitHub PRs and merge directly.",
      azdo: "Sign in to inspect Azure DevOps PRs and branches."
    },
    signOut: "Sign out",
    signIn: "Sign in",
    signInTitle: "Detect signed-in CLI or Git Credential Manager account",
    token: "Token",
    tokenTitle: "Sign in with Personal Access Token",
    tokenPlaceholder: {
      github: "Paste GitHub token (ghp_... or github_pat_...)",
      azdo: "Paste Azure DevOps PAT..."
    },
    githubHostPlaceholder: "github.com (optional GHE host)",
    connect: "Connect",
    menuLabel: "Account and Sign-In Menu",
    signedInAs: "Signed in as {name} (click to manage)",
    accountFallback: "Account",
    signInPrompt: "Sign in to GitHub or Azure DevOps",
    connected: "Connected",
    signInShort: "Sign in to GitHub / ADO",
    connectPrompt: "Connect account for private PRs",
    summary: "{provider} · {identity}",
    summaryWithMore: plural({
      one: "{provider} + {count} more · {identity}",
      other: "{provider} + {count} more · {identity}"
    }),
    popoverTitle: "Connected Accounts",
    closeMenu: "Close accounts menu"
  },
  omnibar: {
    search: {
      placeholderLong: "Search flows, files, or concepts…",
      placeholderMedium: "Search flows and files…",
      placeholderShort: "Search…",
      ariaLabel: "Search map",
      clear: "Clear search"
    },
    hitKind: {
      flow: "Flow",
      step: "Step"
    },
    target: {
      chipTitle: "{target} — switch repository, branch, or pull request",
      switching: "Switching...",
      popoverLabel: "Switch Repository, Branch, or PR",
      inputPlaceholder: "Paste GitHub/ADO PR URL, branch, base...head...",
      load: "Load",
      previewHint: "{badge}: {detail}"
    },
    sync: {
      liveTitle: "Live sync active — click to refresh snapshot",
      refresh: "Refresh snapshot"
    },
    settings: {
      title: "Settings & AI Providers",
      ariaLabel: "Open Settings"
    },
    pr: {
      open: "Open PR",
      merge: "Merge PR",
      mergeMethods: {
        squash: "Squash",
        merge: "Merge",
        rebase: "Rebase"
      },
      confirmMerge: "Confirm Merge",
      merging: "Merging..."
    },
    tabs: {
      prs: "PRs ({count})",
      branches: "Branches ({count})",
      working: "Working"
    },
    prList: {
      empty: "No open PRs listed — paste any PR URL above."
    },
    branches: {
      comparingAgainst: "Comparing against {base}",
      clearBase: "Clear base",
      compareAgainst: "Compare against {base}...",
      filterPlaceholder: "Filter branches...",
      empty: "No matching branches.",
      head: "head"
    }
  },
  composer: {
    placeholders: {
      ask: {
        long: "Ask how any journey works, what changed, or where a rule lives…",
        medium: "Ask how any journey works or what changed…",
        short: "Ask about any journey…",
        minimal: "Ask…"
      },
      build: {
        long: "Describe a feature or architectural change for the AI agent to build…",
        medium: "Describe a feature or change to build…",
        short: "Describe a change…",
        minimal: "Describe…"
      },
      scopedAsk: {
        long: "Ask anything about this — how it works, what breaks if it changes…",
        medium: "Ask anything about this…",
        short: "Ask about this…",
        minimal: "Ask…"
      },
      scopedBuild: {
        long: "Describe how this should change for the agent to build…",
        medium: "Describe how this should change…",
        short: "Describe the change…",
        minimal: "Describe…"
      }
    },
    modes: {
      ask: "Ask",
      askTitle: "Ask a question",
      build: "Build",
      buildTitle: "Have the agent build a change"
    },
    buildTargets: {
      groupLabel: "What the agent does with it",
      pr: {
        label: "PR",
        submit: "Build",
        tooltip: "Build it and open a pull request"
      },
      local: {
        label: "Local",
        submit: "Apply",
        tooltip: "Apply it to your working tree"
      },
      queue: {
        label: "Queue",
        submit: "Queue",
        tooltip: "Pin it to the plan and build it later"
      }
    },
    scope: {
      clear: "Ask about the whole system instead"
    },
    input: {
      askAboutScope: "Ask about {label}",
      changeScope: "Change {label}",
      askAboutSystem: "Ask about the system",
      describeChange: "Describe a change"
    },
    submit: {
      thinking: "Thinking",
      thinkingProgress: "Thinking...",
      building: "Building",
      buildingProgress: "Building..."
    },
    answer: {
      dismiss: "Dismiss answer",
      via: "via {provider}",
      about: "About: {label}",
      focusedFlow: "Focused flow: {title}",
      failed: "Failed to answer question."
    }
  },
  contextCard: {
    kinds: {
      layer: "Layer",
      flow: "Flow",
      step: "Step {number}",
      rule: "Rule",
      area: "Area",
      subflow: "Sub-flow",
      file: "File",
      method: "Method",
      handoff: "Handoff",
      suggestion: "Suggestion"
    },
    layer: {
      modulesChanged: plural({
        one: "{count} module changed in this layer.",
        other: "{count} modules changed in this layer."
      })
    },
    rule: {
      checkedIn: "Checked in {step} before the work can continue.",
      changed: {
        added: "This rule was added in this change.",
        modified: "This rule was modified in this change.",
        removed: "This rule was removed in this change."
      }
    },
    handoff: {
      title: "Handoff",
      sentence: "Where one part hands the work to the next."
    },
    card: {
      ariaLabel: "{kind}: {title}",
      close: "Close card"
    },
    sections: {
      calls: "Calls",
      callsOut: "Calls",
      callsIn: "Called by",
      callsOutArrow: "→",
      callsInArrow: "←",
      whatChanged: "What changed",
      why: "Why",
      couldBeBetter: "Could be better"
    },
    actions: {
      diveIn: "Dive in",
      nothingDeeper: "Nothing deeper to open here",
      viewCode: "View code",
      noSourceFile: "No source file for this item",
      ask: "Ask about this",
      change: "Change this"
    }
  },
  worldMap: {
    triggerKinds: {
      http_route: "HTTP API",
      cli_command: "CLI",
      mcp_tool: "MCP Tool",
      event_consumer: "Event Stream",
      scheduled_job: "Scheduled Job",
      ui_action: "User Action",
      orchestrator: "Workflow"
    },
    decisionKinds: {
      guard: "Guard",
      branch: "Branch",
      retry: "Retry",
      loop: "Loop",
      try_catch: "Try/Catch",
      throw: "Throw"
    },
    diffBadges: {
      added: "+ ADDED",
      modified: "~ MODIFIED",
      removed: "- REMOVED"
    },
    edges: {
      via: "via {iface}",
      labelVia: "{label} · via {iface}",
      layerBypass: "Layer Bypass",
      directLayerBypass: "Direct layer bypass",
      serviceContract: "service contract",
      calls: plural({ one: "{count} call", other: "{count} calls" }),
      labelWithCalls: plural({ one: "{label} · {count} call", other: "{label} · {count} calls" }),
      flowsTo: "flows to",
      continuesIn: "continues in →",
      flowBundle: plural({ one: "{count} flow →", other: "{count} flows →" }),
      stepHandoff: "{from} → {to}",
      stepHandoffSummary:
        "Causal handoff from Step {fromOrder} ({fromTitle}) into Step {toOrder} ({toTitle})."
    },
    fallbackSubFlows: {
      core: "{stage} Core",
      collaborators: "{stage} Collaborators",
      role: "Functional Pipeline"
    },
    omniboxPreview: {
      emptyBadge: "Target",
      emptyDetail: "Paste GitHub/Azure DevOps PR URL, branch, base...head, or path",
      githubPr: "GitHub PR #{number}",
      githubPrDetail: "{repo} on {host}",
      azdoPr: "Azure DevOps PR #{number}",
      azdoPrDetail: "Repository {repo}",
      compareRange: "Compare Range",
      branchDiff: "Branch Diff",
      localRepo: "Local Repo",
      branchRef: "Branch / Ref",
      rangeDetail: "{base} → {head}"
    },
    outline: {
      entryPoints: "Entry points",
      background: "Background"
    },
    neighbours: {
      eyebrow: "Neighbouring",
      tooltip: "Fly to neighbouring journey: {title}",
      ariaLabel: "Neighbouring journeys"
    },
    card: {
      variantPill: "↳ {label}",
      stepCount: plural({ one: "{count} step", other: "{count} steps" }),
      diveIntoSubFlow: "Dive into sub-flow",
      diveIntoFlowSteps: "Dive into flow steps",
      dive: "Dive",
      inferred: "INFERRED",
      whatChanged: "What changed:",
      why: "Why:",
      prLink: "PR #{number}",
      prLinkNoNumber: "PR #Open"
    },
    step: {
      continuesIn: "Continues in → {title}",
      hideDesign: "Hide Design",
      rulesAndDesign: "Rules & Design",
      code: "Code",
      collaborators: "Collaborators ({count})",
      rulesAndGuards: "Rules & Guards ({count})"
    },
    region: {
      youAreInside: "You are inside",
      collapse: "Collapse",
      containedSubFlows: "Contained Sub-Flows ({count})",
      subFlowSteps: plural({ one: "{count} step →", other: "{count} steps →" })
    },
    coverage: {
      openCodeFor: "Open code for {title}",
      moreUnreached: plural({
        one: "+{count} more unreached module",
        other: "+{count} more unreached modules"
      })
    },
    hints: {
      zoomInToEnter: "Keep zooming in to enter {title}",
      zoomInToInspect: "Keep zooming in to inspect {title}",
      zoomOutToGoUp: "Keep zooming out to go back up",
      zoomOutToJourney: "Keep zooming out to return to this journey"
    },
    zoom: {
      controlsAria: "Map Zoom Controls",
      zoomOutAria: "Zoom out detail",
      zoomOut: "Zoom out",
      zoomInAria: "Zoom in detail",
      zoomIn: "Zoom in",
      fitMap: "Fit entire map"
    },
    fallbackLayers: {
      newBadge: "+ NEW",
      changedBadge: plural({ one: "~ {count} CHANGED", other: "~ {count} CHANGED" }),
      addedBadge: "+ ADDED",
      removedBadge: "− REMOVED",
      modifiedBadge: "~ MODIFIED",
      plannedBadge: "PLANNED",
      behavioralUpdate: "Behavioral update in this flow",
      change: {
        title: "Branch / PR Changes",
        subtitle: "Tracing-paper diff sheet over the base system map",
        badge: "DIFF"
      },
      planned: {
        title: "Planned Changes",
        subtitle: "Pending change proposals anchored to target flows",
        badge: "PLANNED"
      },
      improvements: {
        title: "Improvements",
        subtitle: "Architectural hotspot recommendations on the map",
        badge: "INSIGHT"
      },
      journeys: {
        title: "Journey Links",
        subtitle: "Cross-flow continuation routes",
        badge: "JOURNEY"
      },
      externalServices: {
        title: "External Services",
        subtitle: "External databases, queues, and APIs",
        badge: "I/O"
      },
      coverage: {
        title: "Coverage & Dead Code",
        subtitle: "Modules not reached by any flow",
        regionTitle: "Possibly dead code ({count})",
        regionSubtitle: "{covered}/{total} modules covered"
      },
      severity: {
        high: "✦ HIGH",
        medium: "✦ MEDIUM",
        opportunity: "✦ OPPORTUNITY"
      }
    }
  },
  microscope: {
    diffBadges: {
      added: "+ NEW",
      modified: "~ CHANGED",
      removed: "- REMOVED"
    },
    empty: {
      title: "No Component Source Available",
      body: "Select a scenario step or system component to inspect exact code."
    },
    stepsAria: "Execution Steps",
    logicPaneAria: "Execution Logic and Decisions",
    codePaneAria: "Exact Source and True-Line Unified Diff",
    riskHotspots: plural({ one: "{count} Risk Hotspot", other: "{count} Risk Hotspots" }),
    behavioralDelta: "Behavioral Delta:",
    collaboratorsAndIo: "Collaborators & External I/O",
    decisionBlocks: "Execution & Decision Blocks ({count})",
    linearExecution: "Deterministic linear execution — click any line on the right to spotlight it.",
    linePill: "L{line}",
    dataContracts: "Data Contracts ({count})",
    contractState: "{name} State",
    roleFallback: "{layerCode} {kindCode}",
    askAi: "Ask AI about this logic",
    steer: "Steer / Request Change",
    unifiedDiff: "Unified Diff",
    fullSource: "Full Source",
    noCode: "No inline diff hunk or source excerpt captured for {file}."
  },
  codeSheet: {
    dialogAria: "Code and Unified Diff Viewer",
    closeAria: "Close code view",
    stepCrumb: "Step {order}: {title}",
    executionCode: "Execution Code",
    allComponents: "All System Components",
    codeAndDiff: "Code & Unified Diff",
    crumbSeparator: "›"
  },
  banners: {
    agentRun: {
      titleRunning: "Agent Executing Architectural Changes",
      titlePrReadyNumbered: "Pull Request #{number} Ready",
      titlePrReady: "Pull Request Ready",
      titleApplied: "Changes Applied Cleanly",
      titleStopped: "Agent Run Stopped",
      viewingPrDiff: "Viewing Live PR Diff on Graph",
      viewPrDiff: "View PR Diff on Graph",
      prOpenedNumbered: "PR #{number} Opened",
      prOpened: "PR Opened",
      logs: "Logs ({count})",
      dismissAria: "Dismiss agent banner"
    },
    system: {
      coverage: "{covered}/{total} modules covered"
    }
  },
  concepts: {
    categories: {
      webNetworking: "Web & Networking",
      architecture: "Architecture",
      gitCodeReview: "Git & Code Review",
      cloudData: "Cloud & Data",
      aiAgents: "AI & Agents",
      reliability: "Reliability"
    },
    tooltip: {
      termAria: "Concept: {term} ({fullName})",
      cta: "Click for detailed explanation & example"
    },
    popup: {
      closeAria: "Close concept window",
      meaningHeading: "What it means in plain words",
      exampleHeading: "Concrete Example",
      askAi: "Ask AI how this project uses {term} →"
    },
    api: {
      shortTip:
        "A clear menu of requests a frontend or external app can send to the server to read data or trigger an action.",
      detailedExplanation:
        "An API is the front desk between two parts of software. Instead of reaching directly into another module's internal files or database, one part sends a structured request (like 'get the current snapshot' or 'submit an order') and receives a structured answer back.",
      concreteExample:
        "When MoleCode opens in your browser, the UI calls GET /api/snapshot to fetch the flow diagram and POST /api/ask when you ask a question."
    },
    sse: {
      shortTip:
        "A live one-way connection where the server automatically pushes instant updates to the browser the moment something changes.",
      detailedExplanation:
        "Normally a browser has to keep asking the server 'did anything change yet?'. With Server-Sent Events (SSE), the browser opens one lightweight HTTP connection and keeps listening — whenever a file changes on disk or an AI agent finishes a step, the server pushes the update immediately.",
      concreteExample:
        "MoleCode opens /api/events via EventSource so the moment you edit a file or an AI agent creates a branch, your flow diagram refreshes live with zero manual reload."
    },
    mcp: {
      shortTip:
        "An open standard (like USB-C for AI agents) that lets tools like Claude Code or GitHub Copilot call local tools and inspect context.",
      detailedExplanation:
        "Model Context Protocol (MCP) gives AI coding assistants a standard way to discover and run external tools safely over local messages. Instead of building a custom plugin for every AI assistant, one MCP server lets any compatible AI read your architecture and pinned review notes.",
      concreteExample:
        "Running `npx molecode mcp` exposes tools like `molecode_summary` and `molecode_pending_feedback` so Claude Code or Copilot can inspect your system flow directly."
    },
    jsonRpc: {
      shortTip:
        "A simple message format where one program calls a function in another program by sending a small JSON request and matching the reply by ID.",
      detailedExplanation:
        "JSON-RPC is a lightweight protocol for two processes to talk over standard input/output or a socket. Every request has a `method` name, `params`, and an `id`, and the receiver replies with `{ id, result }`.",
      concreteExample:
        "GitHub Copilot extensions and MCP servers communicate over stdio using JSON-RPC 2.0 messages."
    },
    rest: {
      shortTip:
        "The standard web style of organizing server URLs around resources using GET (read), POST (create/run), PUT (update), and DELETE.",
      detailedExplanation:
        "A REST API uses ordinary HTTP URLs and verbs so any browser, CLI, or service can interact with it predictably: GET reads information without changing anything, while POST/PUT/DELETE modify state.",
      concreteExample:
        "Merging a GitHub Pull Request sends `PUT /repos/{owner}/{repo}/pulls/{number}/merge` over GitHub's REST API."
    },
    ast: {
      shortTip:
        "A structured tree representation of source code (classes, functions, calls, and if-guards) rather than raw plain text.",
      detailedExplanation:
        "When a parser reads code, it turns raw text into a structured tree of declarations, methods, imports, and control-flow branches. Analyzing code structurally avoids false matches inside comments or strings.",
      concreteExample:
        "MoleCode extracts classes, methods, `if` guards, and `SqlConnection` calls from real code structure while ignoring text inside comments or string quotes."
    },
    di: {
      shortTip:
        "Passing a component its collaborators from the outside (often through an interface) instead of hardcoding `new Database()` inside it.",
      detailedExplanation:
        "With Dependency Injection, a service asks for an interface contract (such as `ILedgerRepository`) in its constructor, and the app wires the real implementation (`SqlLedgerRepository`) at startup. That keeps business logic easy to test and swap.",
      concreteExample:
        "`OrderOrchestrator` calls `_ledger.RecordEntry()`, and MoleCode traces that interface call straight to `SqlLedgerRepository` (`ILedgerRepository → SqlLedgerRepository`)."
    },
    layerBypass: {
      shortTip:
        "A shortcut where a top-level UI or API controller skips the business layer and writes straight to a database or repository.",
      detailedExplanation:
        "Clean architectures separate HTTP/UI handling from business rules and database storage. When a controller bypasses the orchestration layer to touch storage directly, validation rules, retries, and audit logs get skipped.",
      concreteExample:
        "If `CheckoutController` calls `SqlLedgerRepository` directly instead of going through `OrderOrchestrator`, MoleCode flags it as a Violet Improvement Hotspot."
    },
    blastRadius: {
      shortTip:
        "The set of flows, components, and immediate neighbors that could be affected by a code change.",
      detailedExplanation:
        "Even a small 5-line edit inside a shared service can affect three upstream endpoints and two downstream databases. The Blast Radius highlights both the edited components and the immediate callers/callees connected to them.",
      concreteExample:
        "Toggling 'Changed Only' focuses the diagram on modified steps and their direct neighbors so you review impact in seconds."
    },
    worktree: {
      shortTip:
        "A separate temporary folder linked to your Git repo so an AI agent can edit, test, and commit on a new branch without touching your open files.",
      detailedExplanation:
        "Normally switching branches in Git changes all the files in your working folder. `git worktree` creates a clean side-folder on its own branch sharing the same Git history, so an AI coding agent can build a PR in parallel while your main folder stays untouched.",
      concreteExample:
        "When you click 'Build' (with PR selected) in MoleCode, the agent edits and runs tests inside a temporary worktree, pushes a new branch, opens the PR, and cleans up the temp folder."
    },
    pullRequest: {
      shortTip:
        "A proposed set of code changes on a branch ready for visual review, discussion, automated checks, and merging into `main`.",
      detailedExplanation:
        "A Pull Request (PR) packages commits on a feature branch so teammates (or you reviewing an AI agent's work) can inspect what changed behaviorally before merging it into the main codebase.",
      concreteExample:
        "Paste any GitHub or Azure DevOps PR link into MoleCode (`⌘K`) to review its behavioral changes flow-by-flow and merge it right from the sidebar."
    },
    dto: {
      shortTip:
        "A plain data object (fields & types, no heavy logic) used to pass structured information cleanly between steps or over an API.",
      detailedExplanation:
        "A DTO defines the exact shape of data crossing a boundary — for example, `OrderRequest` with `sku`, `amount`, and `currency` — so both caller and receiver agree on every field.",
      concreteExample:
        "Expanding 'Rules & Design' on a step card shows the Data Contracts and highlights any newly added or modified fields."
    },
    orchestrator: {
      shortTip:
        "A coordinator service that runs multi-step business work in the right order (validate → check fraud → charge → save).",
      detailedExplanation:
        "Instead of letting controllers or UI components call five services directly, an Orchestrator owns the step-by-step sequence, error handling, and rollback logic in one clear place.",
      concreteExample:
        "`OrderOrchestrator` coordinates fraud scoring, invoice calculation, and SQL ledger persistence in sequence."
    },
    sql: {
      shortTip:
        "A relational database (like PostgreSQL, SQL Server, or SQLite) that stores structured tables with strict ACID transaction guarantees.",
      detailedExplanation:
        "SQL databases organize data into rows and tables with schemas, indexes, and atomic transactions — ideal for financial ledgers, orders, and user accounts where data must stay consistent.",
      concreteExample:
        "MoleCode detects `SqlConnection`, `DbContext`, `PrismaClient`, or `Npgsql` and marks the step with a SQL Database emblem."
    },
    eventHubs: {
      shortTip:
        "A high-throughput cloud event stream (similar to Kafka) capable of ingesting millions of telemetry or domain events per second.",
      detailedExplanation:
        "Instead of making a user wait while analytics, fraud audit, and billing systems all run synchronously, a service publishes an event to Event Hubs in milliseconds and downstream consumers process the stream independently.",
      concreteExample:
        "`FraudRiskEngine` publishes real-time checkout risk telemetry via `EventHubProducerClient`."
    },
    blobStorage: {
      shortTip:
        "Durable cloud storage for files, audit snapshots, images, and large documents rather than database rows.",
      detailedExplanation:
        "Object/Blob storage (Azure Blob Storage, Amazon S3) stores arbitrary files cheaply and durably over HTTPS, organized into containers/buckets.",
      concreteExample:
        "Archiving raw payment audit payloads into an `audit` container with `BlobContainerClient`."
    },
    kusto: {
      shortTip:
        "A fast log and telemetry analytics engine queried with Kusto Query Language (KQL) across billions of time-series events.",
      detailedExplanation:
        "Kusto (Azure Data Explorer) indexes streaming logs, metrics, and business events so engineers and services can filter, aggregate, and spot anomalies in seconds.",
      concreteExample: "`StormEvents | where State == 'TEXAS' | summarize count() by EventType`"
    },
    redis: {
      shortTip:
        "An ultra-fast in-memory key-value store (<1ms) used for caching hot data, rate-limiting, and short-lived locks.",
      detailedExplanation:
        "Reading from disk or a remote SQL query can take 10–50ms; Redis keeps frequently accessed data in RAM so repeated lookups return in sub-millisecond time.",
      concreteExample:
        "Caching session tokens or idempotency keys in Redis with a 15-minute expiration (`TTL`)."
    },
    cosmosDb: {
      shortTip:
        "A globally distributed document database that stores flexible JSON documents with low-latency reads and writes.",
      detailedExplanation:
        "Document/NoSQL stores like Cosmos DB, MongoDB, and DynamoDB store JSON-like records partitioned by a key instead of rigid relational joins, scaling horizontally across regions.",
      concreteExample:
        "Storing per-tenant JSON configuration or shopping cart documents via `CosmosClient`."
    },
    keyVault: {
      shortTip:
        "A secure encrypted vault for API keys, certificates, and connection strings so secrets never sit in source code.",
      detailedExplanation:
        "Instead of hardcoding passwords or tokens in config files, services authenticate with managed identity (`DefaultAzureCredential`) and fetch secrets from Key Vault at runtime.",
      concreteExample: "`await secretClient.GetSecretAsync(\"PaymentGatewayApiKey\")`"
    },
    idempotency: {
      shortTip:
        "Ensuring that if the same request is accidentally sent twice (e.g. double-click or network retry), the side effect only happens once.",
      detailedExplanation:
        "Networks drop responses all the time. If a client retries a payment request with the same `Idempotency-Key`, an idempotent server recognizes the key and returns the original receipt instead of charging the card a second time.",
      concreteExample:
        "Checking `IdempotencyKey` before inserting a ledger entry prevents duplicate charges on retry."
    },
    retry: {
      shortTip:
        "Automatically re-attempting a temporary network or rate-limit failure (429 / 503) after a short pause instead of failing immediately.",
      detailedExplanation:
        "Cloud calls occasionally blip for 100ms or hit a rate limit (`HTTP 429`). Exponential backoff waits `200ms`, `400ms`, `800ms` between retries so temporary hiccups heal automatically without overwhelming the downstream service.",
      concreteExample:
        "Retrying an external fraud-check API up to 3 times on `HTTP 429` before surfacing an error."
    },
    webhook: {
      shortTip:
        "An HTTP POST notification that an external service sends to your server URL whenever an event occurs (like 'payment succeeded' or 'PR opened').",
      detailedExplanation:
        "Instead of polling Stripe or GitHub every minute to check if an event happened, you register a callback URL (`/webhooks/stripe`) and they POST the event payload to you right when it happens.",
      concreteExample:
        "GitHub sends a `pull_request.synchronize` webhook payload whenever new commits are pushed to a PR."
    },
    cli: {
      shortTip:
        "A terminal command (`npx molecode`, `git`, `gh`) that runs directly from the shell or can be invoked by automation and AI agents.",
      detailedExplanation:
        "CLIs take text flags and arguments (`molecode --port 4200`) and return exit codes and structured output, making them fast for both developers and AI agents to compose.",
      concreteExample:
        "Running `npx molecode` in any Git repository launches the local server and opens the interactive visual workspace."
    },
    sdk: {
      shortTip:
        "An official library of typed functions and classes (`@microsoft/copilot-sdk`, `@azure/storage-blob`) that wraps a platform's raw protocol.",
      detailedExplanation:
        "Rather than hand-crafting raw HTTP headers, retries, or JSON-RPC frames, an SDK gives you ready-made functions (`joinSession()`, `createCanvas()`) with TypeScript types.",
      concreteExample:
        "MoleCode uses `@microsoft/copilot-sdk/extension` to register its side-panel Canvas inside GitHub Copilot."
    },
    pat: {
      shortTip:
        "A scoped secret token generated in GitHub or Azure DevOps that lets tools authenticate to APIs on your behalf without using your password.",
      detailedExplanation:
        "Unlike a full account password, a PAT can be restricted to specific permissions (such as `repo` or `Code Read & Write`) and revoked anytime.",
      concreteExample:
        "MoleCode automatically reuses your existing `gh` CLI or Git Credential Manager login so you rarely even need to paste a PAT manually."
    },
    oauth: {
      shortTip:
        "The secure 'Sign in with GitHub / Microsoft' flow that grants an app a scoped access token without ever sharing your password.",
      detailedExplanation:
        "With OAuth, you approve access in the provider's browser page, and the app receives a short-lived token limited to only the permissions you approved.",
      concreteExample:
        "`gh auth login` uses OAuth device sign-in to store a GitHub token securely in your OS keychain."
    },
    telemetry: {
      shortTip:
        "Live operational signals (timings, error rates, and event traces) emitted by running code so you can see how it behaves in production.",
      detailedExplanation:
        "Telemetry answers 'is the system healthy right now and why was that request slow?' by recording structured events, latency histograms, and distributed request IDs.",
      concreteExample:
        "Streaming fraud-score latency and decision outcomes to Azure Event Hubs or OpenTelemetry."
    },
    websocket: {
      shortTip:
        "A persistent two-way connection where both browser and server can send messages back and forth at any instant.",
      detailedExplanation:
        "While SSE streams live updates one-way from server to browser over standard HTTP, WebSockets upgrade the connection into a full two-way pipe for multiplayer apps or live chat.",
      concreteExample:
        "Live collaborative cursors and multiplayer whiteboards stream coordinates over a WebSocket."
    }
  },
  architecture: {
    counts: {
      modules: plural({ one: "{count} module", other: "{count} modules" }),
      flows: plural({ one: "{count} flow", other: "{count} flows" }),
      layers: plural({ one: "{count} layer", other: "{count} layers" })
    },
    overlays: {
      change: {
        count: plural({ one: "{count} changed", other: "{count} changed" }),
        title: "Changed modules"
      },
      planned: {
        count: plural({ one: "{count} planned", other: "{count} planned" }),
        title: "Planned changes"
      },
      improvements: {
        count: plural({ one: "{count} hotspot", other: "{count} hotspots" }),
        title: "Improvement hotspots"
      },
      coverage: {
        count: plural({ one: "{count} unreached", other: "{count} unreached" }),
        title: "Modules no flow reaches"
      }
    },
    diveInto: "Dive into {name}",
    diveIn: "Dive in",
    hintZoomInToEnter: "Keep zooming to enter {name}",
    hintZoomOutToGoUp: "Keep zooming out to go up a layer",
    relations: {
      calls: "Calls",
      calledBy: "Called by",
      beside: "Beside"
    },
    flyTo: "Fly to {name}",
    neighbouringLayers: "Neighbouring layers",
    zoomControls: "Map Zoom Controls",
    zoomOut: "Zoom out",
    zoomIn: "Zoom in",
    fitToView: "Fit to view",
    sections: {
      flows: "Flows",
      modules: "Modules"
    },
    allFlows: plural({ one: "All {count} flow", other: "All {count} flows" }),
    openCodeFor: "Open code for {name}",
    viewCode: "View code",
    sheets: {
      kinds: {
        change: "Changes",
        planned: "Planned",
        improvements: "Improvements",
        coverage: "Dead code"
      },
      addedBadge: "+ Added",
      removedBadge: "− Removed",
      what: "What",
      why: "Why",
      moreItems: "+{count} more"
    }
  },
  navigator: {
    overlayShort: {
      change: "Changes",
      planned: "Planned",
      improvements: "Improvements",
      coverage: "Dead code",
      journeys: "Journeys",
      externalServices: "External"
    },
    coach: {
      label: "How this map works",
      title: "How to explore your code",
      dismiss: "Dismiss guide",
      step1Lead: "Each card is one layer",
      step1: "{lead} of your code; arrows show which layer calls which.",
      step2Lead: "Dive in:",
      step2: "{lead} double-click a layer or zoom into it.",
      step3Lead: "Toggle glass sheets",
      step3: "{lead} like {changes} on any level.",
      gotIt: "Got it"
    },
    youAreHere: "You are here",
    changed: "Changed",
    fewer: "Fewer",
    showAll: "All {count}",
    architectureLayers: "Architecture layers",
    systemLayers: "System layers",
    glassLabel: "{name} glass",
    opacityLabel: "{name} opacity",
    peekingBase: "Peeking base",
    compareWithBase: "Compare vs Base",
    agentRunning: "Agent running...",
    runPlanned: plural({ one: "Run {count} Planned → PR", other: "Run {count} Planned → PR" }),
    whereYouAreLabel: "Where you are: {path}",
    whereYouAre: "Where you are",
    howToExplore: "How to explore",
    closePanel: "Close navigation panel",
    data: "Data",
    repositoryFallback: "Repository",
    pathSeparator: " › "
  },
  api: {
    errors: {
      requestFailed: "Request failed ({status})"
    },
    ask: {
      noResponse: "No response returned by provider.",
      demoAnswer:
        "This element coordinates the verified execution path for {element}: inbound requests validate idempotency keys, evaluate fraud signals before ledger mutation, and commit balanced double-entry records prior to external gateway settlement."
    },
    agentRun: {
      completed: "Completed",
      working: "Working...",
      demo: {
        openedPr: "Opened PR #{number} and switched live graph to PR diff",
        appliedLocally: "Applied changes cleanly to working tree",
        createdWorktree: "Created isolated worktree branch {branch}",
        executedChanges: plural({
          one: "Executed agent changes across {count} file",
          other: "Executed agent changes across {count} files"
        }),
        verifiedBuild: "Verified build & unit tests passed",
        createdPr: "Created Pull Request #{number} on GitHub",
        syncedLocal: "Synced changes into local checkout"
      }
    },
    merge: {
      demoMerged: "Merged PR #{number} ({method}).",
      merged: "Pull Request merged."
    },
    aiTest: {
      demoVerified: "Verified live model handshake and structured response.",
      ok: "AI provider responded cleanly.",
      rejected: "Provider rejected credentials.",
      unverified: "Couldn't verify AI connection — check network or server."
    },
    forgeTest: {
      demoGithub: "Authenticated to {host} (repo & PR scopes active).",
      demoAzdo: "Authenticated to {org} via Git Credential Manager.",
      ok: "Forge authentication verified.",
      missing: "Forge authentication missing.",
      unverified: "Couldn't check forge credentials — try again."
    },
    integrations: {
      registeredIn: "Registered MoleCode in {name}.",
      removedFrom: "Removed MoleCode from {name}.",
      installedFor: "Installed MoleCode integration for {tool}.",
      removedFor: "Removed MoleCode integration for {tool}."
    }
  },
  fallback: fallback.en
};
