import { plural } from "../translator";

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
        other: "{detected} of {count} tools found on this machine; MoleCode is in {installed}. Restart a tool after installing so it loads MoleCode."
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
      chipTitle: "{target} — switch repository, folder, branch, or pull request",
      switching: "Switching...",
      popoverLabel: "Switch Repository, Folder, Branch, or PR",
      inputPlaceholder: "Paste a PR URL, branch, base...head, or folder path",
      load: "Load",
      previewHint: "{badge}: {detail}",
      folderBadge: "folder"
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
      working: "Local",
      recent: "Recent ({count})"
    },
    local: {
      workingTree: "Working tree of {repo}",
      reloadFolder: "Reload {repo}",
      pathLabel: "Repository or folder path",
      pathPlaceholder: "C:\\code\\my-app or ~/code/my-app",
      open: "Open",
      browse: "Browse…",
      hint: "Any folder works. A git repository also shows its branches, changes and pull requests.",
      recentTitle: "Recent local folders"
    },
    browser: {
      label: "Choose a folder",
      up: "Up one folder",
      home: "Home",
      openThis: "Open this folder",
      gitTag: "git",
      empty: "No folders here.",
      loading: "Loading…",
      close: "Close folder browser"
    },
    recent: {
      empty: "Nothing opened yet. Repositories, folders, branches and PRs you open appear here.",
      folderTag: "folder"
    },
    staleBuild:
      "MoleCode was updated, but this window still runs the old version. Close it and open it again to finish the update.",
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
  targets: {
    loading: {
      title: "Opening {target}",
      phases: {
        resolving: "Finding the repository",
        reading: "Reading its files",
        comparing: "Checking what changed",
        analysing: "Working out how the parts fit together",
        drawing: "Drawing the map"
      }
    },
    errors: {
      pathNotFound: "Can't find {path}. Check the path and try again.",
      notADirectory: "{path} is a file. Choose a folder.",
      notGitRepository:
        "{path} is a plain folder, so it has no branches, comparisons or pull requests.",
      notReadable: "MoleCode isn't allowed to read {path}.",
      emptyTarget: "No code MoleCode can read was found in {path}. The current map stays."
    }
  },
  workingLine: {
    count: "{done} of {total}",
    countOpen: "{done} so far",
    remaining: "about {seconds}s left",
    remainingMinutes: "about {minutes} min left",
    retry: "Try again",
    stop: "Stop",
    dismiss: "Dismiss"
  },
  composer: {
    placeholders: {
      ask: {
        long: "Ask how any journey works, what changed, or where a rule lives…",
        medium: "Ask how any journey works or what changed…",
        short: "Ask about any journey…",
        minimal: "Ask…"
      },
      change: {
        long: "Describe how this level should change, e.g. split a layer or add a cache…",
        medium: "Describe how this level should change…",
        short: "Describe the change…",
        minimal: "Describe…"
      },
      scopedAsk: {
        long: "Ask anything about this — how it works, what breaks if it changes…",
        medium: "Ask anything about this…",
        short: "Ask about this…",
        minimal: "Ask…"
      },
      scopedChange: {
        long: "Describe how this should change, e.g. split it in two and keep its API…",
        medium: "Describe how this should change…",
        short: "Describe the change…",
        minimal: "Describe…"
      }
    },
    modes: {
      ask: "Ask",
      askTitle: "Ask a question",
      build: "Change",
      buildTitle: "Describe a change to the design and see it drawn on the map first"
    },
    scope: {
      clear: "Ask about the whole system instead",
      thisLevel: "This level",
      thisLevelHint: "The change is about the whole level on screen. Select a layer or a call to point at it.",
      pointed: "@{label}",
      clearPoint: "Change the whole level instead"
    },
    input: {
      askAboutScope: "Ask about {label}",
      changeScope: "Describe how {label} should change",
      askAboutSystem: "Ask about the system",
      describeChange: "Describe how this level should change"
    },
    submit: {
      draft: "Draft change",
      updateDraft: "Update draft",
      drafting: "Drafting…",
      stop: "Stop",
      stopHint: "Stop drawing this draft"
    },
    answer: {
      region: "Answer",
      dismiss: "Close the answer",
      dismissHint: "Close (Esc)",
      via: "via {provider}",
      fromTheMap: "Written from the map, without AI",
      about: "About: {label}",
      focusedFlow: "Focused flow: {title}",
      thinking: "Thinking about your question",
      stages: {
        sending: "Sending your question",
        map: "Reading what the map knows",
        mapAbout: "Reading what the map knows about {label}",
        asking: "Asking {provider}",
        fallback: "Answering from what the map knows"
      },
      ready: "The answer is ready",
      noAnswer: "No answer this time",
      failures: {
        offline: "MoleCode can't be reached. Check that it's still running, then try again.",
        server: "Something went wrong while answering. Try again.",
        moved: "MoleCode read the code again while you asked. Ask again to get an answer about the map you see now.",
        gone: "What you asked about isn't on the map any more. Select it again on the map you see now, then ask."
      },
      stopped: "Stopped",
      stoppedHint: "Ask again whenever you like",
      showLayer: "Show {name} on the map",
      openModule: "Open {name}"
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
      call: "Call",
      suggestion: "Suggestion",
      systemFlow: "How a request flows"
    },
    systemFlow: {
      sentence: plural({ one: "{count} step from start to finish, each read from the code.", other: "{count} steps from start to finish, each read from the code." }),
      steps: "Step by step",
      stepTitle: "Step {number}: {from} to {to}",
      code: "The code that does it",
      previous: "Previous step",
      next: "Next step"
    },
    systemNode: {
      actor: "Starts work in the system.",
      store: "Where the system keeps data.",
      external: "A service outside this code that it calls.",
      usedBy: "The code that uses it"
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
    call: {
      sentence: "One layer uses the other here.",
      which: "Which call"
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
      uses: "Uses",
      usedBy: "Used by",
      whatChanged: "What changed",
      why: "Why",
      couldBeBetter: "Could be better"
    },
    explanation: {
      howItWorks: "How it works",
      owns: "What it takes care of",
      avoids: "What it leaves to others",
      parts: "Its parts",
      notes: "Worth knowing",
      writing: "Writing a fuller explanation",
      writingPhase: plural({
        one: "Reading the code of its one module",
        other: "Reading the code of its {count} modules"
      }),
      waitingTurn: "Waiting its turn: the map's own reading or another explanation comes first",
      shortNoAi: "A short version: with no AI set up, this is what the map itself knows.",
      shortFailed: "A short version: the AI couldn't write a fuller explanation this time.",
      retry: "Try again",
      openPart: "Show {name} on the map",
      openModule: "See the code of {name}",
      moreParts: plural({ one: "One more part", other: "{count} more parts" })
    },
    actions: {
      diveIn: "Dive in",
      nothingDeeper: "Nothing deeper to open here",
      viewCode: "View code",
      noSourceFile: "No source file for this item",
      ask: "Ask about this",
      change: "Change this",
      walk: "Walk me through it"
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
      localRepo: "Local repo or folder",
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
      building: "Building the change",
      prReadyNumbered: "PR #{number} is ready",
      prReady: "The PR is ready",
      appliedLocally: "The change is in your working copy",
      savedOnBranch: "The change is saved on a new branch",
      stopped: "The build stopped",
      phases: {
        preparing: "Preparing a copy of your code…",
        changing: "The agent is changing the code…",
        checking: "Checking the changes…",
        publishing: "Opening the PR…"
      },
      failures: {
        nothingChanged: "The agent finished without changing any code.",
        agent: "The coding agent stopped before it finished.",
        git: "MoleCode could not prepare or save the copy of your code.",
        draft: "The draft no longer fits the map.",
        destination: "There is no branch on your repository to open a pull request into.",
        prNotOpened: "The change is saved on a new branch, but the pull request could not be opened. Details says why.",
        prMoved: "The pull request got new commits after you reviewed this draft, so nothing was built. Open the pull request again to see them, then review the draft and build.",
        prUnverified: "MoleCode couldn't check the pull request's latest commit, so nothing was built. Check the connection to the repository, then try again. A pull request from a fork can be checked only on GitHub.",
        outOfScope: plural({ one: "The agent changed {parts}, which you kept out of the build, so nothing was published. Let the build change that part in Also affects, or describe the change another way, then build again.", other: "The agent changed {parts}, which you kept out of the build, so nothing was published. Let the build change those parts in Also affects, or describe the change another way, then build again." }),
        outOfScopeLocal: plural({ one: "{parts} changed while the agent ran, and you kept it out of the build. The changes are still in your working tree, so look them over and undo the ones you don't want.", other: "{parts} changed while the agent ran, and you kept them out of the build. The changes are still in your working tree, so look them over and undo the ones you don't want." }),
        busy: "Another build is still running. Wait for it to finish.",
        unknown: "Something went wrong before the build finished."
      },
      showingChanges: "Its changes are on the map.",
      intoDefault: "It went into {branch}, because the branch you were on isn't on your repository: the pull request also carries that branch's own commits.",
      showChanges: "Show its changes",
      openPr: "Open PR",
      retry: "Try again",
      details: "Details",
      hideDetails: "Hide details",
      dismissAria: "Close"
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
        "If `CheckoutController` calls `SqlLedgerRepository` directly instead of going through `OrderOrchestrator`, MoleCode shows it on the Improvements layer."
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
      }
    },
    diveInto: "Dive into {name}",
    diveIn: "Dive in",
    hintZoomInToEnter: "Keep zooming to enter {name}",
    hintZoomOutToGoUp: "Keep zooming out to go up a layer",
    levelCaption: {
      in: "Inside {name}",
      up: "Back to {name}",
      top: "Back to the whole system"
    },
    relations: {
      calls: "Used here",
      calledBy: "Uses this",
      beside: "Beside"
    },
    flyTo: "Fly to {name}",
    system: {
      kinds: {
        actor: "Starts work",
        store: "Keeps data",
        external: "Outside service"
      },
      nodeTitle: "{kind}: {name}",
      zoneTitle: "Runs inside {name}",
      linkTitle: "{from} → {to}: {label}",
      flowChipTitle: "Follow {title} step by step"
    },
    entry: {
      startsHere: "Starts here",
      from: "From {name}",
      more: plural({ one: "{count} more way in", other: "{count} more ways in" }),
      moreTitle: "Also starts from: {names}",
      outsideTitle: "Nothing in the code says how this level starts, so it starts where nothing on it calls in",
      sources: {
        http_route: "API request",
        ui_action: "Person on screen",
        cli_command: "Command line",
        mcp_tool: "AI assistant",
        event_consumer: "Incoming message",
        scheduled_job: "Timer",
        orchestrator: "App start",
        outside: "From outside"
      },
      sourceTitle: plural({
        one: "This level starts here: {label}, {count} journey. Show it",
        other: "This level starts here: {label}, {count} journeys. Show the main one"
      }),
      callerTitle: "{name} calls into this level here. Select {name}",
      step: "Step {count} of this journey"
    },
    callUses: "{from} uses {to}",
    reading: {
      title: "Reading {repo} with AI",
      phase: plural({
        one: "Understanding what its one file does",
        other: "Understanding how its {count} files fit together"
      }),
      waitNote: "The map appears once the AI has understood {repo}'s real parts, so you never see a guess.",
      revising: "Improving its draft (round {attempt} of {max})",
      showRough: "Show a rough map meanwhile",
      longer: "Taking longer than usual; the map appears as soon as it is ready",
      roughMeanwhile: "A rough map meanwhile; its names are guesses",
      updatingTitle: "Updating the map with AI",
      updatingPhase: "This map stays until the AI's new reading is ready",
      pictureTitle: "Drawing the system picture of {repo}",
      picturePhase: "The map is ready; the picture of the running system comes next",
      pictureFailedTitle: "No picture of the running system yet",
      pictureFailed: "The map is ready, but the AI couldn't draw the system picture of {repo} this time",
      ready: "The map is ready: AI understood {repo}'s real parts.",
      roughTitle: "Rough map without AI",
      roughTag: "Rough map",
      retryFailed: "The AI can't read the code right now. Check the AI tool in Settings.",
      roughUnavailable:
        "No AI tool is set up, so its names are guesses",
      roughFailed:
        "The AI couldn't read {repo} this time"
    },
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
        coverage: "Dead code",
        draft: "Draft"
      },
      addedBadge: "+ Added",
      removedBadge: "− Removed",
      what: "What",
      why: "Why",
      moreItems: "+{count} more"
    }
  },
  mapMenu: {
    ariaLabel: "Actions for {name}",
    callTitle: "{from} → {to}",
    kinds: {
      layer: "Layer",
      module: "Module",
      call: "Call",
      map: "Map"
    },
    groups: {
      navigate: "Navigate",
      layers: "Layers",
      copy: "Copy",
      map: "Map"
    },
    items: {
      diveIn: "Dive in",
      goUp: "Go up a level",
      viewCode: "View code",
      ask: "Ask about this",
      askCall: "Ask about this call",
      askCallFrom: "Ask how {from} calls {to}",
      goTo: "Go to {name}",
      changes: "Changes",
      improvements: "Improvements",
      deadCode: "Dead code",
      copyName: "Copy name",
      copyPath: "Copy path",
      copyFilePath: "Copy file path",
      copyCall: "Copy call",
      copyLink: "Copy link to this place",
      fitToView: "Fit to view",
      settings: "Settings…"
    },
    copied: "Copied to the clipboard",
    copyFailed: "Could not copy to the clipboard"
  },
  design: {
    summary: {
      topLevel: "the top level",
      addLayer: "Add “{name}” to {parent}",
      splitLayer: "Split “{name}” into {parts}",
      mergeLayers: "Merge {layers} into “{name}”",
      renameLayer: "Rename “{from}” to “{to}”",
      moveModule: "Move {module} to {to}",
      removeLayer: "Remove “{name}”",
      addCall: "Let {from} call {to}",
      removeCall: "Stop {from} calling {to}",
      changeBehaviour: "{name}: {what}",
      behaviourPublic: "Change what {name} does"
    },
    errors: {
      unknownOp: "MoleCode does not know that design change.",
      unknownEdit: "That change is no longer in the draft.",
      nothingToUndo: "There is nothing to undo: this is how the draft started.",
      noDraft: "There is no draft to build.",
      draftEmpty: "The draft has no changes left.",
      intentEmpty: "Describe the change first.",
      behaviourEmpty: "Say in a few words what should change.",
      unknownLayer: "The map has no layer “{subject}” any more.",
      rootNotAllowed: "The whole system cannot be changed this way.",
      nameRequired: "Give it a name.",
      nameTooLong: "Keep the name under 60 characters.",
      nameTaken: "There is already a layer called “{subject}” here.",
      purposeTooLong: "Keep it under 240 characters.",
      notSiblings: "This only works between layers that sit side by side.",
      sameLayer: "A layer cannot call itself.",
      callExists: "That call is already on the map.",
      callMissing: "That call is not on the map.",
      splitNeedsTwo: "A split needs two parts.",
      splitEmptyPart: "Each part needs at least one member.",
      splitIncomplete: "Put every member in one of the parts: {subject}.",
      splitUnknownMember: "“{subject}” is not in this layer.",
      splitOverlap: "“{subject}” is in both parts.",
      mergeNeedsTwo: "Pick at least one layer to merge with.",
      moduleUnknown: "No layer owns {subject}.",
      moduleAlreadyThere: "{subject} is already in that layer.",
      renameUnchanged: "That is already its name.",
      draftFailed: "Could not draw the draft. Try again.",
      draftCancelled: "Stopped. Nothing was changed.",
      draftUnclear: "MoleCode couldn't turn that into changes on this level. Try saying it another way.",
      scopeOffLevel: "What you pointed at is not on this level. Select it here, or go to the level it is on.",
      draftStale: "This draft no longer fits the map. Draw it again, or discard it to start a new one.",
      mapRegrouped: "The map's layers were regrouped since this draft was drawn. Draw it again to build it on the map as it is now.",
      noCommit: "MoleCode can't find the commit this map shows, so there is nothing to build on. Open the repository again and retry.",
      codeMoved: "The code changed since this draft was drawn. Draw it again to build it on the code as it is now.",
      draftChanged: "The draft changed while this was being worked on. Look at it again, then try once more.",
      draftElsewhere: "Your draft is on {subject}. Go there to change it, or discard it to start a new one here.",
      mapChanged: "The map changed while the draft was being drawn. Try again.",
      badRequest: "MoleCode could not read that request.",
      editsConflict: "Two changes in the draft contradict each other. Drop one of them."
    },
    marks: {
      newLayer: "+ New layer",
      splitPart: "+ From {name}",
      merged: "+ Merged",
      members: plural({ one: "{count} member", other: "{count} members" }),
      rename: "{from} → {to}",
      remove: "Removed",
      split: plural({ one: "Split", other: "Split in {count}" }),
      merge: "Merges into {name}",
      moveIn: "+ {module}",
      moveOut: "{module} → {to}",
      openReason: "{summary}. Open to see why, and keep or drop it."
    },
    draft: {
      fromEarlierProposals: "Your earlier proposals, gathered into one draft."
    },
    bar: {
      label: "Design draft",
      understood: "I understood:",
      inYourWords: "Kept in your words. Set up an AI provider in Settings to have it drawn as a design.",
      revising: "Drawing the draft…",
      changes: plural({ one: "{count} change", other: "{count} changes" }),
      reviewCue: "Select a mark on the map to see why, and keep or drop it",
      showOn: "Show on {name}",
      compare: "Compare with the map as it is",
      compareHint: "Compare the draft with the map as it is now (\\)",
      now: "Now",
      draft: "Draft",
      build: "Build PR",
      building: "Building…",
      buildHint: "An agent builds exactly this draft and opens a pull request (Ctrl+Enter)",
      buildBranch: "Build on a branch",
      buildBranchHint: "This repository has nowhere to open a pull request: an agent builds exactly this draft on a new branch (Ctrl+Enter)",
      discard: "Discard draft",
      discarded: "Draft discarded",
      stale: "The map was drawn again, so this draft no longer fits it.",
      redraw: "Draw again",
      undo: "Undo",
      undoHint: "Step back to the draft before your last change (Ctrl+Z)",
      undone: "Back to the draft before your last change",
      stillSaving: "One moment: your last change to the draft is still being saved.",
      empty: "Every change is dropped. Undo brings the last one back, or describe a new change.",
      nothingToBuild: "Nothing to build yet: every change is dropped",
      handEditsLost: "The new draft leaves out what you drew: {list}. Undo brings it back."
    },
    tweaks: {
      removeCall: "Take away the call from {from} to {to}",
      connect: "Draw a call from {name}",
      connectHint: "Drag to the layer {name} should call, or press here and then choose it",
      connecting: "Choose the layer {name} should call. Esc stops.",
      connectTo: "Make {from} call {to}"
    },
    also: {
      chipOne: "Also affects {name}",
      chipMany: plural({ one: "Also affects {count} part", other: "Also affects {count} parts" }),
      chipHint: "The change would also need code elsewhere on the map. Review where, and whether the build may change it.",
      title: "Also affects",
      intro: "This change would also need code in these parts, which are not on this level. MoleCode checks that the build leaves each one alone until you include it.",
      where: "In {path}",
      show: "Show",
      showHint: "Show {name} on the map",
      include: "Let the build change it",
      cardDot: plural({ one: "The draft also needs code in {count} part here", other: "The draft also needs code in {count} parts here" }),
      missing: "This part is no longer on the map; the build still leaves its files alone.",
      earlier: "Kept out earlier: the change no longer names it, so the build still leaves it alone unless you let it in.",
      askedAgain: "Look again at Also affects: the reason or the code changed for {list}, so the build won't change it until you say yes again.",
      close: "Close"
    },
    popover: {
      why: "Why:",
      noReason: "You asked for this in your own words.",
      takes: " takes ",
      listSeparator: ", ",
      keep: "Keep",
      kept: "Kept",
      drop: "Drop",
      dropHint: "Drop this change (Delete)",
      rename: "Rename",
      renameLabel: "New name",
      renameSave: "Save",
      byUser: "You drew this on the map.",
      close: "Close"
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
      step2: "{lead} double-click a layer, or zoom in over it (pinch, or {key} + scroll).",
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
    whereYouAreLabel: "Where you are: {path}",
    whereYouAre: "Where you are",
    howToExplore: "How to explore",
    closePanel: "Close navigation panel",
    data: "Data",
    repositoryFallback: "Repository",
    empty: {
      title: "Nothing to map here",
      reason: "{name} has no code MoleCode can read: no source files in a language it understands.",
      recentTitle: "Open one of these instead",
      noRecent: "Open a repository or folder from the switcher at the top."
    },
    pathSeparator: " › ",
    close: "Close",
    foldLevel: "Show only your path at this level",
    unfoldLevel: plural({
      one: "Show the {count} layer at this level",
      other: "Show all {count} layers at this level"
    }),
    collapse: "Collapse",
    layersHere: plural({ one: "{count} layer here", other: "{count} layers here" }),
    glassStrength: "{name} glass: {percent}%",
    peekHint: "Hold to peek at the base; click to keep it",
    compare: "Compare",
    peekShort: "Base"
  },
  walkthrough: {
    entry: "Walk me through it",
    entryTitle: "Watch a simulated run, step by step, with the mole as your guide",
    label: "Walkthrough",
    exit: "Leave the walkthrough (Esc)",
    starts: {
      title: "Where should we start?",
      lead: "Pick where a run begins, and I'll walk you through what happens, step by step.",
      finding: "Finding where it really starts…",
      none: "I couldn't find a place where this app starts yet.",
      failed: "I couldn't prepare the walkthrough. Try again in a moment."
    },
    kinds: {
      ui_action: "Someone uses the screen",
      http_route: "A request arrives",
      cli_command: "A command is run",
      mcp_tool: "An AI agent asks",
      event_consumer: "Work arrives",
      scheduled_job: "On a schedule",
      orchestrator: "Another part asks"
    },
    inputs: {
      lead: "Give me an example and I'll follow it all the way. Press Enter to use mine.",
      start: "Start the walk",
      back: "Other starting points"
    },
    walk: {
      stepOf: "Step {number} of {total}",
      inLayer: "In {name}",
      dataNow: "Data now",
      preparing: "Writing a closer look with your example…",
      dontWait: "Walk now without waiting",
      next: "Next",
      nextKey: "Next (→)",
      back: "Back",
      backKey: "Back (←)",
      finish: "Finish",
      play: "Auto-play",
      pause: "Pause",
      ask: "Ask about this step",
      turn: "Take this turn",
      turnTitle: "See how the run ends if it turns here"
    },
    end: {
      title: "That's the whole run",
      turnTitle: "If the run took that turn",
      backTo: "Back to step {number}",
      turnedAt: "At step {number} the run took the other turn:",
      again: "Try another starting point",
      done: "Done"
    }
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
  fallback: {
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
      packageEntry: "Package {stem}",
      toolingName: "Tooling",
      toolingPurpose: "Support files outside the product that nothing in it depends on.",
      integrationsName: "Integrations",
      integrationsNameWithKinds: "Integrations ({kinds})",
      uiName: "{name} UI",
      userInterfaceName: "User interface",
      accessName: "{systems} access",
      sharedPartsName: "Shared parts",
      integrations: "Lets you use {repo} from {audiences}.",
      drawsTopic: "Draws the {topic} on screen.",
      startsScreen: "Starts the app from its {file} file and draws it on screen.",
      starts: "Starts {repo} from its {file} file.",
      talks: "Talks to {systems} for the rest of {repo}.",
      talksAbout: "Talks to {systems} to work with the {topic}.",
      handles: "Handles the {topic}.",
      holdsCode: "Holds the {word} code.",
      supports: "Supports the rest of {repo}.",
      showsObjects: "Shows the {objects} on screen.",
      looksAfter: "Looks after {objects}.",
      foundation: "Code the rest of {repo} relies on.",
      orchestrates: "Runs the main work of {repo} and coordinates the other parts.",
      compoundName: "{modifier} {head}"
    },
    stages: {
      blueprints: {
        presentation: {
          subtitle: "User Interface & Interactive Views",
          trigger:
            "Captures user navigation, filtering, and interactive inspection across the visual workspace",
          outcome: "translating user intent into live state updates and backend requests"
        },
        api: {
          subtitle: "Request Ingress & Host Entrypoints",
          trigger:
            "Receives incoming requests from clients, command-line invocations, and connected agent hosts",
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
        gitInspection: "non-destructive Git object and diff inspection"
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
          description:
            "Orchestrates {stemLower} operations across domain policies and persistence boundaries."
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
          description:
            "Defines {stemLower} domain rules, calculations, and shared service contracts."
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
          description:
            "Persists and retrieves {stemLower} records across underlying database and storage systems."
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
          http_route:
            "Entry point for HTTP requests: it takes each request and passes it to the code that does the work.",
          cli_command:
            "Entry point for command-line runs: it reads what was asked for and starts the work.",
          mcp_tool:
            "Entry point for AI agent tool calls: it takes each call and passes it to the code that answers it.",
          ui_action: "Entry point for what the user does on screen.",
          event_consumer: "Picks up incoming events or messages and processes them.",
          scheduled_job: "Runs on a schedule, without anyone asking.",
          orchestrator: "Coordinates a workflow that other parts of the system start."
        },
        contract:
          "A contract that implementations follow, so callers depend on its shape rather than on one implementation.",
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
        infrastructureIo:
          "Reads from and writes to systems outside the code, such as files, Git or remote services.",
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
        removed: "This step used to run in this journey; this change removes it.",
        endsReaching: "The journey ends here, where it reaches {systems}.",
        startsHere: "The journey starts here.",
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
        referencedOnly:
          "Referenced only by unreached code ({callers}) — 0 paths from any entrypoint"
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
        reportsError: "reports \"{message}\" when validation fails",
        updatesControls: "updates \"{label}\" interface controls",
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
        whatToChange:
          "Extract cohesive sub-responsibilities from {name} ({stats}) into focused collaborator modules.",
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
      modules: plural({ one: "It is made of one module.", other: "It is made of {count} modules." }),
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
      structuralContext: "MoleCode structural context for {id} in {repo}."
    },
    decisions: {
      guardEmptySubject: "Guards against invalid or empty {subject} before continuing",
      guardEmpty: "Guards against invalid or empty input before continuing",
      guardAuth: "Guards against unauthorized or unauthenticated access before continuing",
      guardRangeSubject: "Guards against out-of-range {subject} before continuing",
      guardRange: "Guards against out-of-range numeric input before continuing",
      guardRejectsSubject: "Rejects execution early when {subject} validation fails",
      guardRejects: "Rejects execution early when precondition validation fails",
      guardReturnsSubject: "Returns early when {subject} precondition is not met",
      guardState: "Guards against invalid state before continuing",
      retryRate: "Retries operation when rate-limited or throttled by upstream service",
      retryBackoff: "Retries transient failure using exponential backoff",
      retryTransient: "Retries operation on transient failure across bounded attempts",
      branchSwitchSubject: "Routes workflow across distinct {subject} cases",
      branchSwitch: "Routes workflow across distinct execution cases",
      branchValidation: "Branches when fraud or validation condition matches",
      branchRoute: "Routes incoming request based on endpoint path or HTTP verb",
      branchCache: "Branches depending on whether cached state is available",
      branchStatus: "Branches execution based on operation status or outcome",
      branchWhenSubject: "Branches workflow when {subject} condition matches",
      branchWhen: "Branches execution path when runtime condition matches",
      loopWhileSubject: "Repeats processing while {subject} condition holds",
      loopWhile: "Repeats processing while continuation condition holds",
      loopEachSubject: "Iterates through each item in {subject}",
      loopEach: "Iterates through collection items in sequence",
      tryDatabase: "Wraps execution in error recovery block for database operations",
      tryNetwork: "Wraps execution in error recovery block for external network calls",
      tryAny: "Wraps execution in error recovery block",
      throwValidationSubject: "Raises validation error when {subject} is invalid",
      throwValidation: "Raises validation error when input violates domain rules",
      throwAuth: "Raises authorization error when caller lacks required access",
      throwNotFound: "Raises not-found error when target record is missing",
      throwFailureSubject: "Raises explicit failure when {subject} operation cannot complete",
      throwFailure: "Raises explicit error to halt invalid execution"
    },
    triggerLabels: {
      userAction: "User Action · Interactive UI",
      mcpTool: "MCP · Agent Tool Request",
      cli: "CLI · Command Invocation",
      httpServerSse: "HTTP Server · Local API & SSE",
      httpServer: "HTTP Server · API Host",
      httpApiSubject: "HTTP API · {subject} Request",
      httpApi: "HTTP API · Request Handler",
      eventSubject: "Event Stream · {subject} Consumer",
      event: "Event Stream · Message Consumer",
      scheduledSubject: "Scheduled Job · {subject}",
      scheduled: "Scheduled Job · Periodic Task",
      copilotExtension: "Copilot Extension · Canvas & Tools",
      coreWorkflow: "Core Workflow · Orchestrator",
      bootstrapUi: "Application Bootstrap · UI Entry",
      bootstrap: "Application Bootstrap · Entry",
      inferredSubject: "Inferred Entry · {subject}",
      inferred: "Inferred Entry · Module Root"
    },
    workflowStep: "Workflow Step",
    edges: {
      layerBypass: "Direct layer bypass",
      implements: "Fulfills contract",
      userAction: "User action",
      dispatches: "Dispatches workflow",
      domainRules: "Applies domain rules",
      persists: "Persists records",
      delegates: "Delegates flow",
      httpRequest: "HTTP API request",
      external: {
        "azure-eventhub": "Event stream",
        "service-bus": "Queue message",
        "blob-storage": "Blob storage I/O",
        "sql-database": "SQL read / write",
        kusto: "Analytics query",
        "cosmos-nosql": "Document store",
        "redis-cache": "Cache lookup",
        "key-vault": "Secret lookup",
        "ai-provider": "Model inference",
        github: "PR & repo API",
        "azure-devops": "PR & repo API",
        "git-vcs": "Git ref inspection",
        filesystem: "Disk storage",
        "http-api": "External call"
      }
    },
    verbs: {
      load: "loads",
      save: "saves",
      read: "reads",
      write: "writes",
      parse: "parses",
      build: "builds",
      render: "renders",
      draw: "draws",
      fetch: "fetches",
      send: "sends",
      resolve: "resolves",
      detect: "detects",
      compute: "computes",
      create: "creates",
      delete: "deletes",
      remove: "removes",
      update: "updates",
      edit: "edits",
      run: "runs",
      start: "starts",
      stop: "stops",
      validate: "validates",
      check: "checks",
      format: "formats",
      translate: "translates",
      list: "lists",
      install: "installs",
      uninstall: "uninstalls",
      merge: "merges",
      apply: "applies",
      normalize: "normalizes",
      analyze: "analyzes",
      open: "opens",
      close: "closes",
      watch: "watches",
      sync: "syncs",
      stream: "streams",
      serve: "serves",
      register: "registers",
      publish: "publishes",
      complete: "completes",
      ask: "asks",
      tokenize: "tokenizes",
      highlight: "highlights",
      route: "routes",
      test: "tests",
      mask: "masks",
      invalidate: "invalidates",
      collect: "collects",
      produce: "produces",
      synthesize: "synthesizes",
      summarize: "summarizes",
      describe: "describes",
      generate: "generates",
      execute: "executes",
      extract: "extracts",
      find: "finds",
      search: "searches",
      select: "selects",
      sort: "sorts",
      filter: "filters",
      group: "groups",
      split: "splits",
      convert: "converts",
      emit: "emits",
      enrich: "enriches",
      refine: "refines",
      trim: "trims",
      place: "places",
      layout: "lays out",
      scan: "scans",
      cache: "caches",
      store: "stores",
      encode: "encodes",
      decode: "decodes",
      authenticate: "authenticates",
      download: "downloads",
      upload: "uploads",
      import: "imports",
      export: "exports"
    },
    verbsTo: {
      connect: "connects",
      subscribe: "subscribes",
      listen: "listens"
    },
    actions: {
      direct: "{verbs} {object}",
      to: "{verbs} to {object}",
      thing: "the {thing}",
      sentence: "{actions}."
    },
    nouns: {
      setting: { the: "your {repo} settings", to: "your {repo} settings", of: "settings", name: "settings" },
      preference: { the: "your {repo} preferences", to: "your {repo} preferences", of: "preferences", name: "preferences" },
      config: { the: "the config", to: "the config", of: "config", name: "config" },
      configuration: { the: "the configuration", to: "the configuration", of: "configuration", name: "configuration" },
      map: { the: "the map", to: "the map", of: "map", name: "map" },
      screen: { the: "the screen", to: "the screen", of: "screen", name: "screen" },
      file: { the: "the files", to: "the files", of: "files", name: "files" },
      account: { the: "the accounts", to: "the accounts", of: "accounts", name: "accounts" },
      token: { the: "the tokens", to: "the tokens", of: "tokens", name: "tokens" },
      credential: { the: "the credentials", to: "the credentials", of: "credentials", name: "credentials" },
      password: { the: "the passwords", to: "the passwords", of: "passwords", name: "passwords" },
      secret: { the: "the secrets", to: "the secrets", of: "secrets", name: "secrets" },
      permission: { the: "the permissions", to: "the permissions", of: "permissions", name: "permissions" },
      cache: { the: "the cache", to: "the cache", of: "cache", name: "cache" },
      layout: { the: "the layout", to: "the layout", of: "layout", name: "layout" },
      journey: { the: "the journeys", to: "the journeys", of: "journeys", name: "journeys" },
      flow: { the: "the flows", to: "the flows", of: "flows", name: "flows" },
      scenario: { the: "the scenarios", to: "the scenarios", of: "scenarios", name: "scenarios" },
      translator: { the: "the translations", to: "the translations", of: "translations", name: "translations" },
      translation: { the: "the translations", to: "the translations", of: "translations", name: "translations" },
      language: { the: "the language", to: "the language", of: "language", name: "language" },
      text: { the: "the text", to: "the text", of: "text", name: "text" },
      code: { the: "the code", to: "the code", of: "code", name: "code" },
      repository: { the: "the repository", to: "the repository", of: "repository", name: "repository" },
      repo: { the: "the repository", to: "the repository", of: "repository", name: "repository" },
      branch: { the: "the branches", to: "the branches", of: "branches", name: "branches" },
      commit: { the: "the commits", to: "the commits", of: "commits", name: "commits" },
      "pull request": { the: "the pull requests", to: "the pull requests", of: "pull requests", name: "pull requests" },
      diff: { the: "the diff", to: "the diff", of: "diff", name: "diff" },
      change: { the: "the changes", to: "the changes", of: "changes", name: "changes" },
      snapshot: { the: "the snapshot", to: "the snapshot", of: "snapshot", name: "snapshot" },
      architecture: { the: "the architecture", to: "the architecture", of: "architecture", name: "architecture" },
      layer: { the: "the layers", to: "the layers", of: "layers", name: "layers" },
      engine: { the: "the engine", to: "the engine", of: "engine", name: "engine" },
      server: { the: "the server", to: "the server", of: "server", name: "server" },
      client: { the: "the clients", to: "the clients", of: "clients", name: "clients" },
      tool: { the: "the tools", to: "the tools", of: "tools", name: "tools" },
      integration: { the: "the integrations", to: "the integrations", of: "integrations", name: "integrations" },
      provider: { the: "the providers", to: "the providers", of: "providers", name: "providers" },
      model: { the: "the models", to: "the models", of: "models", name: "models" },
      prompt: { the: "the prompts", to: "the prompts", of: "prompts", name: "prompts" },
      connection: { the: "the connections", to: "the connections", of: "connections", name: "connections" },
      session: { the: "the sessions", to: "the sessions", of: "sessions", name: "sessions" },
      user: { the: "the users", to: "the users", of: "users", name: "users" },
      event: { the: "the events", to: "the events", of: "events", name: "events" },
      message: { the: "the messages", to: "the messages", of: "messages", name: "messages" },
      notification: { the: "the notifications", to: "the notifications", of: "notifications", name: "notifications" },
      test: { the: "the tests", to: "the tests", of: "tests", name: "tests" },
      log: { the: "the logs", to: "the logs", of: "logs", name: "logs" },
      report: { the: "the reports", to: "the reports", of: "reports", name: "reports" },
      worker: { the: "the workers", to: "the workers", of: "workers", name: "workers" },
      parser: { the: "the parser", to: "the parser", of: "parser", name: "parser" },
      analysis: { the: "the analysis", to: "the analysis", of: "analysis", name: "analysis" },
      graph: { the: "the graph", to: "the graph", of: "graph", name: "graph" },
      card: { the: "the cards", to: "the cards", of: "cards", name: "cards" },
      panel: { the: "the panels", to: "the panels", of: "panels", name: "panels" },
      sheet: { the: "the sheets", to: "the sheets", of: "sheets", name: "sheets" },
      canvas: { the: "the canvas", to: "the canvas", of: "canvas", name: "canvas" },
      theme: { the: "the theme", to: "the theme", of: "theme", name: "theme" },
      icon: { the: "the icons", to: "the icons", of: "icons", name: "icons" },
      camera: { the: "the camera", to: "the camera", of: "camera", name: "camera" },
      menu: { the: "the menus", to: "the menus", of: "menus", name: "menus" },
      button: { the: "the buttons", to: "the buttons", of: "buttons", name: "buttons" },
      window: { the: "the windows", to: "the windows", of: "windows", name: "windows" },
      dialog: { the: "the dialogs", to: "the dialogs", of: "dialogs", name: "dialogs" },
      popup: { the: "the popups", to: "the popups", of: "popups", name: "popups" },
      command: { the: "the commands", to: "the commands", of: "commands", name: "commands" },
      request: { the: "the requests", to: "the requests", of: "requests", name: "requests" },
      response: { the: "the responses", to: "the responses", of: "responses", name: "responses" },
      query: { the: "the queries", to: "the queries", of: "queries", name: "queries" },
      question: { the: "the questions", to: "the questions", of: "questions", name: "questions" },
      answer: { the: "the answers", to: "the answers", of: "answers", name: "answers" },
      order: { the: "the orders", to: "the orders", of: "orders", name: "orders" },
      payment: { the: "the payments", to: "the payments", of: "payments", name: "payments" },
      invoice: { the: "the invoices", to: "the invoices", of: "invoices", name: "invoices" },
      customer: { the: "the customers", to: "the customers", of: "customers", name: "customers" },
      product: { the: "the products", to: "the products", of: "products", name: "products" },
      task: { the: "the tasks", to: "the tasks", of: "tasks", name: "tasks" },
      job: { the: "the jobs", to: "the jobs", of: "jobs", name: "jobs" },
      queue: { the: "the queue", to: "the queue", of: "queue", name: "queue" },
      plugin: { the: "the plugins", to: "the plugins", of: "plugins", name: "plugins" },
      extension: { the: "the extensions", to: "the extensions", of: "extensions", name: "extensions" },
      skill: { the: "the skills", to: "the skills", of: "skills", name: "skills" },
      agent: { the: "the agents", to: "the agents", of: "agents", name: "agents" },
      operation: { the: "the operations", to: "the operations", of: "operations", name: "operations" },
      workflow: { the: "the workflows", to: "the workflows", of: "workflows", name: "workflows" },
      process: { the: "the processes", to: "the processes", of: "processes", name: "processes" },
      state: { the: "the state", to: "the state", of: "state", name: "state" },
      database: { the: "the database", to: "the database", of: "database", name: "database" },
      record: { the: "the records", to: "the records", of: "records", name: "records" },
      schema: { the: "the schemas", to: "the schemas", of: "schemas", name: "schemas" },
      data: { the: "the data", to: "the data", of: "data", name: "data" },
      document: { the: "the documents", to: "the documents", of: "documents", name: "documents" },
      page: { the: "the pages", to: "the pages", of: "pages", name: "pages" },
      view: { the: "the views", to: "the views", of: "views", name: "views" },
      component: { the: "the components", to: "the components", of: "components", name: "components" },
      module: { the: "the modules", to: "the modules", of: "modules", name: "modules" },
      package: { the: "the packages", to: "the packages", of: "packages", name: "packages" },
      dependency: { the: "the dependencies", to: "the dependencies", of: "dependencies", name: "dependencies" },
      subsystem: { the: "the subsystems", to: "the subsystems", of: "subsystems", name: "subsystems" },
      route: { the: "the routes", to: "the routes", of: "routes", name: "routes" },
      path: { the: "the paths", to: "the paths", of: "paths", name: "paths" },
      service: { the: "the services", to: "the services", of: "services", name: "services" },
      error: { the: "the errors", to: "the errors", of: "errors", name: "errors" },
      template: { the: "the templates", to: "the templates", of: "templates", name: "templates" },
      chart: { the: "the charts", to: "the charts", of: "charts", name: "charts" },
      table: { the: "the tables", to: "the tables", of: "tables", name: "tables" },
      form: { the: "the forms", to: "the forms", of: "forms", name: "forms" },
      result: { the: "the results", to: "the results", of: "results", name: "results" },
      item: { the: "the items", to: "the items", of: "items", name: "items" },
      insight: { the: "the insights", to: "the insights", of: "insights", name: "insights" },
      improvement: { the: "the improvements", to: "the improvements", of: "improvements", name: "improvements" },
      context: { the: "the context", to: "the context", of: "context", name: "context" },
      summary: { the: "the summaries", to: "the summaries", of: "summaries", name: "summaries" },
      concept: { the: "the concepts", to: "the concepts", of: "concepts", name: "concepts" },
      image: { the: "the images", to: "the images", of: "images", name: "images" },
      email: { the: "the emails", to: "the emails", of: "emails", name: "emails" },
      input: { the: "the input", to: "the input", of: "input", name: "input" },
      output: { the: "the output", to: "the output", of: "output", name: "output" },
      navigation: { the: "the navigation", to: "the navigation", of: "navigation", name: "navigation" },
      navigator: { the: "the navigation", to: "the navigation", of: "navigation", name: "navigation" },
      search: { the: "the search", to: "the search", of: "search", name: "search" },
      capability: { the: "the capabilities", to: "the capabilities", of: "capabilities", name: "capabilities" },
      environment: { the: "the environment", to: "the environment", of: "environment", name: "environment" },
      target: { the: "the targets", to: "the targets", of: "targets", name: "targets" },
      line: { the: "the lines", to: "the lines", of: "lines", name: "lines" }
    },
    externalSystemsTo: {
      "azure-eventhub": "Event Hubs",
      "service-bus": "Service Bus",
      "blob-storage": "blob storage",
      "sql-database": "the SQL database",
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
    walkthrough: {
      questions: {
        ui_action: "What does the person do on screen?",
        http_route: "What does the request ask for?",
        cli_command: "Which command is run?",
        mcp_tool: "What does the AI agent ask for?",
        event_consumer: "What work arrives?",
        scheduled_job: "What is waiting when it runs?",
        orchestrator: "What is it asked to do?"
      },
      examples: {
        ui_action: "Opens {repo} and picks the first thing on screen",
        http_route: "A typical request from the {repo} screen",
        cli_command: "The main {repo} command, run in this folder",
        mcp_tool: "Show me how {repo} is built",
        event_consumer: "One new piece of work to handle",
        scheduled_job: "A normal day's worth of work",
        orchestrator: "Its usual job, with typical input"
      },
      firstStep: "It starts here with “{answer}”. {story}",
      firstStepBare: "It starts here with “{answer}”.",
      stepBare: "Next, {name} does its part.",
      branch: "Another way out: {rule}.",
      dataInput: "your example",
      dataChecked: "checked",
      dataReached: "{system} used",
      summaryStart: "It began with “{answer}”.",
      summaryStartBare: "The run: {title}.",
      summaryPath: plural({
        one: "It went through {count} step, in {layers}.",
        other: "It went through {count} steps, across {layers}."
      }),
      summarySteps: plural({ one: "It went through {count} step.", other: "It went through {count} steps." })
    },
    layerExplanation: {
      reaches: "It reaches outside the app: {systems}.",
      journeys: plural({ one: "One journey runs through it.", other: "{count} journeys run through it." }),
      changed: plural({ one: "One of its modules changed.", other: "{count} of its modules changed." })
    }
  },
  mapLayers: {
    badges: {
      added: "+ ADDED",
      removed: "− REMOVED",
      modified: "~ MODIFIED",
      newFlow: "+ NEW",
      changedSteps: plural({ one: "~ {count} CHANGED", other: "~ {count} CHANGED" }),
      inProgress: "● IN PROGRESS",
      prOpen: "PR #{number} OPEN",
      merged: "✓ MERGED",
      planned: "PLANNED",
      draft: "DRAFT",
      diff: "DIFF",
      insight: "INSIGHT",
      journey: "JOURNEY",
      io: "I/O",
      deadCode: "DEAD CODE?",
      fullCoverage: "100%",
      custom: "CUSTOM",
      designDiff: "DESIGN DIFF",
      codeDiff: "CODE DIFF",
      severity: "✦ {severity}"
    },
    severity: {
      high: "HIGH",
      medium: "MEDIUM",
      low: "LOW",
      opportunity: "OPPORTUNITY"
    },
    updatedSteps: plural({ one: "Updated {count} step in this flow", other: "Updated {count} steps in this flow" }),
    updatedStep: "Updated {title}",
    change: {
      prTitle: "PR #{number} Changes",
      title: "Branch / Working Changes",
      subtitle: plural({
        zero: "No flow behaves differently in this change",
        one: "{count} flow behaves differently in this change",
        other: "{count} flows behave differently in this change"
      })
    },
    planned: {
      title: "Planned Changes",
      subtitle: "Pending proposals & autonomous agent runs anchored directly to the flows they touch",
      agentProposal: "Agent change proposal",
      agentRun: "Agent run",
      outsideTitle: "Planned outside any flow ({count})",
      outsideSubtitle: "Proposals whose target is not part of a detected flow"
    },
    improvements: {
      title: "Improvements",
      subtitle: "Architectural hotspot suggestions placed at their exact flow & step",
      outsideTitle: "Hotspots outside any flow ({count})",
      outsideSubtitle: "Suggestions for code no detected flow reaches"
    },
    journeys: {
      title: "Journey Links",
      subtitle: "Cross-flow continuation routes bundling how entry flows hand off downstream",
      manyFlows: "{count} flows →",
      continuesIn: "continues in →"
    },
    external: {
      title: "External Services",
      subtitle: "Databases, queues, cloud APIs, and Git forges touched by each flow"
    },
    coverage: {
      title: "Coverage & Dead Code",
      subtitle: "{covered}/{total} modules covered · {unreached} possibly dead",
      subtitleFull: "100% coverage · All {total} modules reached by flows",
      regionTitle: "Possibly dead code ({count})",
      regionSubtitle: "{covered} of {total} modules reached across {flows} flows",
      regionSubtitleFull: "All {total} non-trivial modules are reached across {flows} flows",
      notReached: "{name} is not reached by any flow"
    },
    custom: {
      subtitle: "Custom layer from .molecode/layers/{file}"
    },
    flow: {
      changesTitle: "Changes in {flow}",
      changedSteps: plural({ one: "{count} changed step", other: "{count} changed steps" }),
      changedCalls: plural({ one: "{count} changed call", other: "{count} changed calls" }),
      plannedTitle: "Planned in {flow}",
      plannedSubtitle: "Pending proposals inside this journey",
      plannedWholeTitle: "Planned for this whole journey",
      improvementsTitle: "Improvements in {flow}",
      improvementsSubtitle: "Hotspot suggestions inside this journey",
      externalTitle: "External I/O in {flow}",
      externalSubtitle: "External dependencies touched by steps in this journey",
      bypass: "bypass"
    },
    step: {
      designChangesTitle: "Design changes · {step}",
      changedRules: plural({ one: "{count} rule changed", other: "{count} rules changed" }),
      changedContracts: plural({ one: "{count} contract changed", other: "{count} contracts changed" }),
      plannedDesignTitle: "Planned design changes · {step}",
      plannedDesignSubtitle: "Proposals targeting this step's rules or contracts",
      designImprovementsTitle: "Design improvements · {step}",
      designImprovementsSubtitle: "Hotspot suggestions about how this step is built",
      designHotspotsTitle: "Design hotspots ({count})",
      contractChanged: "{name} modified",
      contractAdded: "{name} added",
      contractRemoved: "{name} removed",
      lines: "{name} · lines {start}-{end}",
      codeChangesTitle: "Code changes · {step}",
      changedBlocks: plural({ one: "{count} changed block in {file}", other: "{count} changed blocks in {file}" }),
      plannedCodeTitle: "Planned code changes · {step}",
      plannedCodeSubtitle: "Proposals targeting lines in {file}"
    },
    architecture: {
      changeTitle: "Changes in {scope}",
      plannedTitle: "Planned in {scope}",
      draftTitle: "Draft for {scope}",
      improvementsTitle: "Improvements in {scope}",
      coverageTitle: "Possibly dead code in {scope}",
      changeSubtitle: plural({ one: "{count} changed module in this layer", other: "{count} changed modules in this layer" }),
      plannedSubtitle: plural({ one: "{count} pending proposal touching this layer", other: "{count} pending proposals touching this layer" }),
      improvementsSubtitle: plural({ one: "{count} hotspot in this layer", other: "{count} hotspots in this layer" }),
      coverageSubtitle: plural({ one: "{count} module no flow reaches", other: "{count} modules no flow reaches" }),
      moduleChanged: "{name} was changed",
      moduleAdded: "{name} was added",
      moduleRemoved: "{name} was removed"
    }
  }
};
