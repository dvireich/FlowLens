// src/core/parse-worker.ts
import { parentPort, workerData } from "node:worker_threads";

// src/core/analyzer/polyglot-parser.ts
import path from "node:path";

// src/i18n/translator.ts
function plural(forms) {
  return { kind: "plural", ...forms };
}
var FIRST_STRONG_ISOLATE = "\u2068";
var POP_DIRECTIONAL_ISOLATE = "\u2069";
var PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
function isPluralForms(value) {
  return typeof value === "object" && value !== null && value.kind === "plural";
}
function lookupCatalogEntry(catalog, key) {
  let node = catalog;
  for (const segment of key.split(".")) {
    if (typeof node !== "object" || node === null || isPluralForms(node)) {
      return void 0;
    }
    node = node[segment];
  }
  if (typeof node === "string" || isPluralForms(node)) {
    return node;
  }
  return void 0;
}
function selectPluralForm(forms, count, locale) {
  if (count === 0 && forms.zero !== void 0) {
    return forms.zero;
  }
  const category = new Intl.PluralRules(locale).select(count);
  return forms[category] ?? forms.other;
}
function isolateBidi(text) {
  return `${FIRST_STRONG_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`;
}
var RIGHT_TO_LEFT_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}]/u;
var LEFT_TO_RIGHT_RUN = new RegExp("\\p{Script=Latin}[\\p{Script=Latin}\\d]*(?:[\\s.,:;\\/\\\\_\\-&+'#@*\xB7]+[\\p{Script=Latin}\\d]+)*", "gu");
var ISOLATED_SPAN = /(\u2068[^\u2069]*\u2069)/u;
var PREFIXED_PLACEHOLDER = /([\p{Script=Hebrew}\p{Script=Arabic}])-\{(\w+)\}/gu;
function isolateLeftToRightRuns(text) {
  if (!RIGHT_TO_LEFT_LETTER.test(text)) return text;
  return text.split(ISOLATED_SPAN).map((part) => part.startsWith(FIRST_STRONG_ISOLATE) ? part : part.replace(LEFT_TO_RIGHT_RUN, (run) => isolateBidi(run))).join("");
}
function interpolate(template, params, direction, locale) {
  if (!params) {
    return direction === "rtl" ? isolateLeftToRightRuns(template) : template;
  }
  const text = template.replace(PREFIXED_PLACEHOLDER, (whole, prefix, name) => {
    const value = params[name];
    return typeof value === "string" && RIGHT_TO_LEFT_LETTER.test(value.trimStart().charAt(0)) ? `${prefix}{${name}}` : whole;
  }).replace(PLACEHOLDER_PATTERN, (placeholder, name) => {
    const value = params[name];
    if (value === void 0) {
      return placeholder;
    }
    if (typeof value === "number") {
      return new Intl.NumberFormat(locale).format(value);
    }
    if (direction !== "rtl" || RIGHT_TO_LEFT_LETTER.test(value)) return value;
    return value.includes(FIRST_STRONG_ISOLATE) ? value : isolateBidi(value);
  });
  return direction === "rtl" ? isolateLeftToRightRuns(text) : text;
}
function resolveTemplate(source, key, count) {
  const entry = lookupCatalogEntry(source.catalog, key) ?? (source.fallbackCatalog ? lookupCatalogEntry(source.fallbackCatalog, key) : void 0);
  if (entry === void 0) {
    return key;
  }
  if (typeof entry === "string") {
    return entry;
  }
  return selectPluralForm(entry, count ?? 0, source.locale);
}
function translateWith(source, key, params) {
  const count = typeof params?.count === "number" ? params.count : void 0;
  const template = resolveTemplate(source, key, count);
  return interpolate(template, params, source.dir, source.locale);
}

// src/i18n/locales/en.ts
var en = {
  common: {
    close: "Close",
    cancel: "Cancel",
    save: "Save",
    back: "Back",
    retry: "Retry",
    loading: "Loading\u2026",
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
    sectionHint: "The interface and every AI explanation use this language. Code, file paths and identifiers always stay as written.",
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
        verifiedWithLatency: "Verified \xB7 {latency}ms",
        unreachable: "Unreachable",
        needsSetup: "Needs setup",
        ready: "Ready",
        staticMode: "Static mode"
      },
      reasons: {
        ready: "Signed-in AI runtime detected and ready for flow explanations, Q&A, and automated PRs.",
        staticMode: "Deterministic code & flow analysis works immediately; connect an AI provider below for Q&A and PR automation."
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
        description: "Route worktree code changes to a dedicated coding agent (for example Codex, Cursor or Aider) while questions stay on your primary model."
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
        missingReason: "Connect only when working with dev.azure.com or visualstudio.com repositories.",
        orgUrlLabel: "Default Organization URL",
        patPlaceholder: "Azure DevOps PAT"
      },
      workflow: {
        heading: "Pull Request Workflow Defaults",
        draftLabel: "Open agent pull requests as Draft",
        draftDescription: "Creates newly generated PRs in Draft state so you can review the visual diff before marking Ready.",
        azdoMcpLabel: "Enable Azure DevOps MCP bridge",
        azdoMcpDescription: "Allows local MCP hosts to inspect Azure DevOps pull request threads and metadata.",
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
        description: "Automatically refreshes flows via Server-Sent Events the instant files change on disk."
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
    summary: "{provider} \xB7 {identity}",
    summaryWithMore: plural({
      one: "{provider} + {count} more \xB7 {identity}",
      other: "{provider} + {count} more \xB7 {identity}"
    }),
    popoverTitle: "Connected Accounts",
    closeMenu: "Close accounts menu"
  },
  omnibar: {
    search: {
      placeholderLong: "Search flows, files, or concepts\u2026",
      placeholderMedium: "Search flows and files\u2026",
      placeholderShort: "Search\u2026",
      ariaLabel: "Search map",
      clear: "Clear search"
    },
    hitKind: {
      flow: "Flow",
      step: "Step"
    },
    target: {
      chipTitle: "{target} \u2014 switch repository, folder, branch, or pull request",
      switching: "Switching...",
      popoverLabel: "Switch Repository, Folder, Branch, or PR",
      inputPlaceholder: "Paste a PR URL, branch, base...head, or folder path",
      load: "Load",
      previewHint: "{badge}: {detail}",
      folderBadge: "folder"
    },
    sync: {
      liveTitle: "Live sync active \u2014 click to refresh snapshot",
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
      browse: "Browse\u2026",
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
      loading: "Loading\u2026",
      close: "Close folder browser"
    },
    recent: {
      empty: "Nothing opened yet. Repositories, folders, branches and PRs you open appear here.",
      folderTag: "folder"
    },
    staleBuild: "MoleCode was updated, but this window still runs the old version. Close it and open it again to finish the update.",
    prList: {
      empty: "No open PRs listed \u2014 paste any PR URL above."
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
      notGitRepository: "{path} is a plain folder, so it has no branches, comparisons or pull requests.",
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
        long: "Ask how any journey works, what changed, or where a rule lives\u2026",
        medium: "Ask how any journey works or what changed\u2026",
        short: "Ask about any journey\u2026",
        minimal: "Ask\u2026"
      },
      change: {
        long: "Describe how this level should change, e.g. split a layer or add a cache\u2026",
        medium: "Describe how this level should change\u2026",
        short: "Describe the change\u2026",
        minimal: "Describe\u2026"
      },
      scopedAsk: {
        long: "Ask anything about this \u2014 how it works, what breaks if it changes\u2026",
        medium: "Ask anything about this\u2026",
        short: "Ask about this\u2026",
        minimal: "Ask\u2026"
      },
      scopedChange: {
        long: "Describe how this should change, e.g. split it in two and keep its API\u2026",
        medium: "Describe how this should change\u2026",
        short: "Describe the change\u2026",
        minimal: "Describe\u2026"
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
      drafting: "Drafting\u2026",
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
      labelVia: "{label} \xB7 via {iface}",
      layerBypass: "Layer Bypass",
      directLayerBypass: "Direct layer bypass",
      serviceContract: "service contract",
      calls: plural({ one: "{count} call", other: "{count} calls" }),
      labelWithCalls: plural({ one: "{label} \xB7 {count} call", other: "{label} \xB7 {count} calls" }),
      flowsTo: "flows to",
      continuesIn: "continues in \u2192",
      flowBundle: plural({ one: "{count} flow \u2192", other: "{count} flows \u2192" }),
      stepHandoff: "{from} \u2192 {to}",
      stepHandoffSummary: "Causal handoff from Step {fromOrder} ({fromTitle}) into Step {toOrder} ({toTitle})."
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
      rangeDetail: "{base} \u2192 {head}"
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
      variantPill: "\u21B3 {label}",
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
      continuesIn: "Continues in \u2192 {title}",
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
      subFlowSteps: plural({ one: "{count} step \u2192", other: "{count} steps \u2192" })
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
      removedBadge: "\u2212 REMOVED",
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
        high: "\u2726 HIGH",
        medium: "\u2726 MEDIUM",
        opportunity: "\u2726 OPPORTUNITY"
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
    linearExecution: "Deterministic linear execution \u2014 click any line on the right to spotlight it.",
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
    crumbSeparator: "\u203A"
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
        preparing: "Preparing a copy of your code\u2026",
        changing: "The agent is changing the code\u2026",
        checking: "Checking the changes\u2026",
        publishing: "Opening the PR\u2026"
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
      askAi: "Ask AI how this project uses {term} \u2192"
    },
    api: {
      shortTip: "A clear menu of requests a frontend or external app can send to the server to read data or trigger an action.",
      detailedExplanation: "An API is the front desk between two parts of software. Instead of reaching directly into another module's internal files or database, one part sends a structured request (like 'get the current snapshot' or 'submit an order') and receives a structured answer back.",
      concreteExample: "When MoleCode opens in your browser, the UI calls GET /api/snapshot to fetch the flow diagram and POST /api/ask when you ask a question."
    },
    sse: {
      shortTip: "A live one-way connection where the server automatically pushes instant updates to the browser the moment something changes.",
      detailedExplanation: "Normally a browser has to keep asking the server 'did anything change yet?'. With Server-Sent Events (SSE), the browser opens one lightweight HTTP connection and keeps listening \u2014 whenever a file changes on disk or an AI agent finishes a step, the server pushes the update immediately.",
      concreteExample: "MoleCode opens /api/events via EventSource so the moment you edit a file or an AI agent creates a branch, your flow diagram refreshes live with zero manual reload."
    },
    mcp: {
      shortTip: "An open standard (like USB-C for AI agents) that lets tools like Claude Code or GitHub Copilot call local tools and inspect context.",
      detailedExplanation: "Model Context Protocol (MCP) gives AI coding assistants a standard way to discover and run external tools safely over local messages. Instead of building a custom plugin for every AI assistant, one MCP server lets any compatible AI read your architecture and pinned review notes.",
      concreteExample: "Running `npx molecode mcp` exposes tools like `molecode_summary` and `molecode_pending_feedback` so Claude Code or Copilot can inspect your system flow directly."
    },
    jsonRpc: {
      shortTip: "A simple message format where one program calls a function in another program by sending a small JSON request and matching the reply by ID.",
      detailedExplanation: "JSON-RPC is a lightweight protocol for two processes to talk over standard input/output or a socket. Every request has a `method` name, `params`, and an `id`, and the receiver replies with `{ id, result }`.",
      concreteExample: "GitHub Copilot extensions and MCP servers communicate over stdio using JSON-RPC 2.0 messages."
    },
    rest: {
      shortTip: "The standard web style of organizing server URLs around resources using GET (read), POST (create/run), PUT (update), and DELETE.",
      detailedExplanation: "A REST API uses ordinary HTTP URLs and verbs so any browser, CLI, or service can interact with it predictably: GET reads information without changing anything, while POST/PUT/DELETE modify state.",
      concreteExample: "Merging a GitHub Pull Request sends `PUT /repos/{owner}/{repo}/pulls/{number}/merge` over GitHub's REST API."
    },
    ast: {
      shortTip: "A structured tree representation of source code (classes, functions, calls, and if-guards) rather than raw plain text.",
      detailedExplanation: "When a parser reads code, it turns raw text into a structured tree of declarations, methods, imports, and control-flow branches. Analyzing code structurally avoids false matches inside comments or strings.",
      concreteExample: "MoleCode extracts classes, methods, `if` guards, and `SqlConnection` calls from real code structure while ignoring text inside comments or string quotes."
    },
    di: {
      shortTip: "Passing a component its collaborators from the outside (often through an interface) instead of hardcoding `new Database()` inside it.",
      detailedExplanation: "With Dependency Injection, a service asks for an interface contract (such as `ILedgerRepository`) in its constructor, and the app wires the real implementation (`SqlLedgerRepository`) at startup. That keeps business logic easy to test and swap.",
      concreteExample: "`OrderOrchestrator` calls `_ledger.RecordEntry()`, and MoleCode traces that interface call straight to `SqlLedgerRepository` (`ILedgerRepository \u2192 SqlLedgerRepository`)."
    },
    layerBypass: {
      shortTip: "A shortcut where a top-level UI or API controller skips the business layer and writes straight to a database or repository.",
      detailedExplanation: "Clean architectures separate HTTP/UI handling from business rules and database storage. When a controller bypasses the orchestration layer to touch storage directly, validation rules, retries, and audit logs get skipped.",
      concreteExample: "If `CheckoutController` calls `SqlLedgerRepository` directly instead of going through `OrderOrchestrator`, MoleCode shows it on the Improvements layer."
    },
    blastRadius: {
      shortTip: "The set of flows, components, and immediate neighbors that could be affected by a code change.",
      detailedExplanation: "Even a small 5-line edit inside a shared service can affect three upstream endpoints and two downstream databases. The Blast Radius highlights both the edited components and the immediate callers/callees connected to them.",
      concreteExample: "Toggling 'Changed Only' focuses the diagram on modified steps and their direct neighbors so you review impact in seconds."
    },
    worktree: {
      shortTip: "A separate temporary folder linked to your Git repo so an AI agent can edit, test, and commit on a new branch without touching your open files.",
      detailedExplanation: "Normally switching branches in Git changes all the files in your working folder. `git worktree` creates a clean side-folder on its own branch sharing the same Git history, so an AI coding agent can build a PR in parallel while your main folder stays untouched.",
      concreteExample: "When you click 'Build' (with PR selected) in MoleCode, the agent edits and runs tests inside a temporary worktree, pushes a new branch, opens the PR, and cleans up the temp folder."
    },
    pullRequest: {
      shortTip: "A proposed set of code changes on a branch ready for visual review, discussion, automated checks, and merging into `main`.",
      detailedExplanation: "A Pull Request (PR) packages commits on a feature branch so teammates (or you reviewing an AI agent's work) can inspect what changed behaviorally before merging it into the main codebase.",
      concreteExample: "Paste any GitHub or Azure DevOps PR link into MoleCode (`\u2318K`) to review its behavioral changes flow-by-flow and merge it right from the sidebar."
    },
    dto: {
      shortTip: "A plain data object (fields & types, no heavy logic) used to pass structured information cleanly between steps or over an API.",
      detailedExplanation: "A DTO defines the exact shape of data crossing a boundary \u2014 for example, `OrderRequest` with `sku`, `amount`, and `currency` \u2014 so both caller and receiver agree on every field.",
      concreteExample: "Expanding 'Rules & Design' on a step card shows the Data Contracts and highlights any newly added or modified fields."
    },
    orchestrator: {
      shortTip: "A coordinator service that runs multi-step business work in the right order (validate \u2192 check fraud \u2192 charge \u2192 save).",
      detailedExplanation: "Instead of letting controllers or UI components call five services directly, an Orchestrator owns the step-by-step sequence, error handling, and rollback logic in one clear place.",
      concreteExample: "`OrderOrchestrator` coordinates fraud scoring, invoice calculation, and SQL ledger persistence in sequence."
    },
    sql: {
      shortTip: "A relational database (like PostgreSQL, SQL Server, or SQLite) that stores structured tables with strict ACID transaction guarantees.",
      detailedExplanation: "SQL databases organize data into rows and tables with schemas, indexes, and atomic transactions \u2014 ideal for financial ledgers, orders, and user accounts where data must stay consistent.",
      concreteExample: "MoleCode detects `SqlConnection`, `DbContext`, `PrismaClient`, or `Npgsql` and marks the step with a SQL Database emblem."
    },
    eventHubs: {
      shortTip: "A high-throughput cloud event stream (similar to Kafka) capable of ingesting millions of telemetry or domain events per second.",
      detailedExplanation: "Instead of making a user wait while analytics, fraud audit, and billing systems all run synchronously, a service publishes an event to Event Hubs in milliseconds and downstream consumers process the stream independently.",
      concreteExample: "`FraudRiskEngine` publishes real-time checkout risk telemetry via `EventHubProducerClient`."
    },
    blobStorage: {
      shortTip: "Durable cloud storage for files, audit snapshots, images, and large documents rather than database rows.",
      detailedExplanation: "Object/Blob storage (Azure Blob Storage, Amazon S3) stores arbitrary files cheaply and durably over HTTPS, organized into containers/buckets.",
      concreteExample: "Archiving raw payment audit payloads into an `audit` container with `BlobContainerClient`."
    },
    kusto: {
      shortTip: "A fast log and telemetry analytics engine queried with Kusto Query Language (KQL) across billions of time-series events.",
      detailedExplanation: "Kusto (Azure Data Explorer) indexes streaming logs, metrics, and business events so engineers and services can filter, aggregate, and spot anomalies in seconds.",
      concreteExample: "`StormEvents | where State == 'TEXAS' | summarize count() by EventType`"
    },
    redis: {
      shortTip: "An ultra-fast in-memory key-value store (<1ms) used for caching hot data, rate-limiting, and short-lived locks.",
      detailedExplanation: "Reading from disk or a remote SQL query can take 10\u201350ms; Redis keeps frequently accessed data in RAM so repeated lookups return in sub-millisecond time.",
      concreteExample: "Caching session tokens or idempotency keys in Redis with a 15-minute expiration (`TTL`)."
    },
    cosmosDb: {
      shortTip: "A globally distributed document database that stores flexible JSON documents with low-latency reads and writes.",
      detailedExplanation: "Document/NoSQL stores like Cosmos DB, MongoDB, and DynamoDB store JSON-like records partitioned by a key instead of rigid relational joins, scaling horizontally across regions.",
      concreteExample: "Storing per-tenant JSON configuration or shopping cart documents via `CosmosClient`."
    },
    keyVault: {
      shortTip: "A secure encrypted vault for API keys, certificates, and connection strings so secrets never sit in source code.",
      detailedExplanation: "Instead of hardcoding passwords or tokens in config files, services authenticate with managed identity (`DefaultAzureCredential`) and fetch secrets from Key Vault at runtime.",
      concreteExample: '`await secretClient.GetSecretAsync("PaymentGatewayApiKey")`'
    },
    idempotency: {
      shortTip: "Ensuring that if the same request is accidentally sent twice (e.g. double-click or network retry), the side effect only happens once.",
      detailedExplanation: "Networks drop responses all the time. If a client retries a payment request with the same `Idempotency-Key`, an idempotent server recognizes the key and returns the original receipt instead of charging the card a second time.",
      concreteExample: "Checking `IdempotencyKey` before inserting a ledger entry prevents duplicate charges on retry."
    },
    retry: {
      shortTip: "Automatically re-attempting a temporary network or rate-limit failure (429 / 503) after a short pause instead of failing immediately.",
      detailedExplanation: "Cloud calls occasionally blip for 100ms or hit a rate limit (`HTTP 429`). Exponential backoff waits `200ms`, `400ms`, `800ms` between retries so temporary hiccups heal automatically without overwhelming the downstream service.",
      concreteExample: "Retrying an external fraud-check API up to 3 times on `HTTP 429` before surfacing an error."
    },
    webhook: {
      shortTip: "An HTTP POST notification that an external service sends to your server URL whenever an event occurs (like 'payment succeeded' or 'PR opened').",
      detailedExplanation: "Instead of polling Stripe or GitHub every minute to check if an event happened, you register a callback URL (`/webhooks/stripe`) and they POST the event payload to you right when it happens.",
      concreteExample: "GitHub sends a `pull_request.synchronize` webhook payload whenever new commits are pushed to a PR."
    },
    cli: {
      shortTip: "A terminal command (`npx molecode`, `git`, `gh`) that runs directly from the shell or can be invoked by automation and AI agents.",
      detailedExplanation: "CLIs take text flags and arguments (`molecode --port 4200`) and return exit codes and structured output, making them fast for both developers and AI agents to compose.",
      concreteExample: "Running `npx molecode` in any Git repository launches the local server and opens the interactive visual workspace."
    },
    sdk: {
      shortTip: "An official library of typed functions and classes (`@microsoft/copilot-sdk`, `@azure/storage-blob`) that wraps a platform's raw protocol.",
      detailedExplanation: "Rather than hand-crafting raw HTTP headers, retries, or JSON-RPC frames, an SDK gives you ready-made functions (`joinSession()`, `createCanvas()`) with TypeScript types.",
      concreteExample: "MoleCode uses `@microsoft/copilot-sdk/extension` to register its side-panel Canvas inside GitHub Copilot."
    },
    pat: {
      shortTip: "A scoped secret token generated in GitHub or Azure DevOps that lets tools authenticate to APIs on your behalf without using your password.",
      detailedExplanation: "Unlike a full account password, a PAT can be restricted to specific permissions (such as `repo` or `Code Read & Write`) and revoked anytime.",
      concreteExample: "MoleCode automatically reuses your existing `gh` CLI or Git Credential Manager login so you rarely even need to paste a PAT manually."
    },
    oauth: {
      shortTip: "The secure 'Sign in with GitHub / Microsoft' flow that grants an app a scoped access token without ever sharing your password.",
      detailedExplanation: "With OAuth, you approve access in the provider's browser page, and the app receives a short-lived token limited to only the permissions you approved.",
      concreteExample: "`gh auth login` uses OAuth device sign-in to store a GitHub token securely in your OS keychain."
    },
    telemetry: {
      shortTip: "Live operational signals (timings, error rates, and event traces) emitted by running code so you can see how it behaves in production.",
      detailedExplanation: "Telemetry answers 'is the system healthy right now and why was that request slow?' by recording structured events, latency histograms, and distributed request IDs.",
      concreteExample: "Streaming fraud-score latency and decision outcomes to Azure Event Hubs or OpenTelemetry."
    },
    websocket: {
      shortTip: "A persistent two-way connection where both browser and server can send messages back and forth at any instant.",
      detailedExplanation: "While SSE streams live updates one-way from server to browser over standard HTTP, WebSockets upgrade the connection into a full two-way pipe for multiplayer apps or live chat.",
      concreteExample: "Live collaborative cursors and multiplayer whiteboards stream coordinates over a WebSocket."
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
      linkTitle: "{from} \u2192 {to}: {label}",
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
      roughUnavailable: "No AI tool is set up, so its names are guesses",
      roughFailed: "The AI couldn't read {repo} this time"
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
      removedBadge: "\u2212 Removed",
      what: "What",
      why: "Why",
      moreItems: "+{count} more"
    }
  },
  mapMenu: {
    ariaLabel: "Actions for {name}",
    callTitle: "{from} \u2192 {to}",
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
      settings: "Settings\u2026"
    },
    copied: "Copied to the clipboard",
    copyFailed: "Could not copy to the clipboard"
  },
  design: {
    summary: {
      topLevel: "the top level",
      addLayer: "Add \u201C{name}\u201D to {parent}",
      splitLayer: "Split \u201C{name}\u201D into {parts}",
      mergeLayers: "Merge {layers} into \u201C{name}\u201D",
      renameLayer: "Rename \u201C{from}\u201D to \u201C{to}\u201D",
      moveModule: "Move {module} to {to}",
      removeLayer: "Remove \u201C{name}\u201D",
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
      unknownLayer: "The map has no layer \u201C{subject}\u201D any more.",
      rootNotAllowed: "The whole system cannot be changed this way.",
      nameRequired: "Give it a name.",
      nameTooLong: "Keep the name under 60 characters.",
      nameTaken: "There is already a layer called \u201C{subject}\u201D here.",
      purposeTooLong: "Keep it under 240 characters.",
      notSiblings: "This only works between layers that sit side by side.",
      sameLayer: "A layer cannot call itself.",
      callExists: "That call is already on the map.",
      callMissing: "That call is not on the map.",
      splitNeedsTwo: "A split needs two parts.",
      splitEmptyPart: "Each part needs at least one member.",
      splitIncomplete: "Put every member in one of the parts: {subject}.",
      splitUnknownMember: "\u201C{subject}\u201D is not in this layer.",
      splitOverlap: "\u201C{subject}\u201D is in both parts.",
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
      rename: "{from} \u2192 {to}",
      remove: "Removed",
      split: plural({ one: "Split", other: "Split in {count}" }),
      merge: "Merges into {name}",
      moveIn: "+ {module}",
      moveOut: "{module} \u2192 {to}",
      openReason: "{summary}. Open to see why, and keep or drop it."
    },
    draft: {
      fromEarlierProposals: "Your earlier proposals, gathered into one draft."
    },
    bar: {
      label: "Design draft",
      understood: "I understood:",
      inYourWords: "Kept in your words. Set up an AI provider in Settings to have it drawn as a design.",
      revising: "Drawing the draft\u2026",
      changes: plural({ one: "{count} change", other: "{count} changes" }),
      reviewCue: "Select a mark on the map to see why, and keep or drop it",
      showOn: "Show on {name}",
      compare: "Compare with the map as it is",
      compareHint: "Compare the draft with the map as it is now (\\)",
      now: "Now",
      draft: "Draft",
      build: "Build PR",
      building: "Building\u2026",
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
    pathSeparator: " \u203A ",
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
      finding: "Finding where it really starts\u2026",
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
      preparing: "Writing a closer look with your example\u2026",
      dontWait: "Walk now without waiting",
      next: "Next",
      nextKey: "Next (\u2192)",
      back: "Back",
      backKey: "Back (\u2190)",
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
      demoAnswer: "This element coordinates the verified execution path for {element}: inbound requests validate idempotency keys, evaluate fraud signals before ledger mutation, and commit balanced double-entry records prior to external gateway settlement."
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
      unverified: "Couldn't verify AI connection \u2014 check network or server."
    },
    forgeTest: {
      demoGithub: "Authenticated to {host} (repo & PR scopes active).",
      demoAzdo: "Authenticated to {org} via Git Credential Manager.",
      ok: "Forge authentication verified.",
      missing: "Forge authentication missing.",
      unverified: "Couldn't check forge credentials \u2014 try again."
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
      handlesTwo: "{repo} \u2014 Handles {first} and {second} end to end.",
      runsOne: "{repo} \u2014 Runs {first} end to end.",
      narrative: "{repo} \u2014 Coordinates {stages} end to end.",
      narrativeChanged: plural({
        one: "{repo} \u2014 Coordinates {stages} end to end ({count} area modified in this diff).",
        other: "{repo} \u2014 Coordinates {stages} end to end ({count} areas modified in this diff)."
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
      externalDescription: "Connects the application to {systems}, handling external network requests, persistence stores, and host runtime operations.",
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
          description: "Computes non-overlapping layouts, routes directional flow arrows, and renders interactive cards across zoom levels."
        },
        controlsDrawers: {
          title: "Navigation, Inspection & Review Panels",
          role: "Sidebar, Q&A & Change Controls",
          description: "Provides target switching, deep architectural Q&A, improvement review cards, and queued agent change controls."
        },
        clientState: {
          title: "Workspace State & Live Event Sync",
          role: "Application Shell & Server Sync",
          description: "Coordinates application state, theme preferences, API calls, and live Server-Sent Events synchronization."
        },
        httpSse: {
          title: "HTTP API & Live Event Stream",
          role: "REST Endpoints & SSE Broadcast",
          description: "Serves the web interface, handles target and review API requests, and streams real-time graph updates to clients."
        },
        hostEntrypoints: {
          title: "CLI, Copilot Canvas & MCP Entrypoints",
          role: "Developer & Agent Host Bridges",
          description: "Connects command-line invocations, GitHub Copilot side-panel canvases, and MCP coding agents to the live engine."
        },
        apiStem: {
          title: "{stem} Request Handling",
          role: "Endpoint Validation & Dispatch",
          description: "Accepts incoming {stemLower} requests, validates inputs, and dispatches execution to application services."
        },
        codeDiffAnalysis: {
          title: "Code Structure & Git Diff Analysis",
          role: "AST Extraction & Blast Radius",
          description: "Extracts classes, interfaces, and call edges across languages while mapping added, modified, and removed code changes."
        },
        targetResolution: {
          title: "Repository, Branch & PR Resolution",
          role: "Non-Destructive Ref Loader",
          description: "Resolves local checkouts, branch comparisons, and remote GitHub or Azure DevOps pull requests without altering working files."
        },
        agentExecution: {
          title: "AI Insights & Worktree PR Automation",
          role: "Grounded Q&A & Autonomous Edits",
          description: "Answers deep architectural questions and applies queued code changes inside isolated Git worktrees to open pull requests."
        },
        flowSynthesis: {
          title: "System Flow & Hotspot Orchestration",
          role: "Pipeline Synthesis & Quality Checks",
          description: "Synthesizes end-to-end system flows, detects architectural improvement hotspots, and coordinates live workspace refreshes."
        },
        riskValidation: {
          title: "Risk & Policy Validation",
          role: "Pre-Execution Safety Checks",
          description: "Evaluates business rules and real-time risk signals before allowing downstream state mutations."
        },
        appStem: {
          title: "{stem} Workflow Coordination",
          role: "Business Process Orchestration",
          description: "Orchestrates {stemLower} operations across domain policies and persistence boundaries."
        },
        forgeClients: {
          title: "GitHub & Azure DevOps Forge Clients",
          role: "Multi-Forge Auth & PR Operations",
          description: "Authenticates via environment tokens or Git credentials to inspect and create pull requests across GitHub and Azure DevOps."
        },
        aiSettings: {
          title: "Pluggable AI Providers & Settings",
          role: "Model Routing & Configuration",
          description: "Manages pluggable AI backends, encrypted local settings, and structured multi-file edit plans."
        },
        domainStem: {
          title: "{stem} Domain Rules",
          role: "Core Entities & Contracts",
          description: "Defines {stemLower} domain rules, calculations, and shared service contracts."
        },
        gitVcs: {
          title: "Git Object & Diff Inspection",
          role: "Version Control Adapter",
          description: "Reads source trees directly from Git commits, branches, and pull request refs while parsing unified diffs."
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
        referencedOnly: "Referenced only by unreached code ({callers}) \u2014 0 paths from any entrypoint"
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
        whatToChange: "Route {source} ({sourceLayer}) through an application service or interface instead of calling {target} ({targetLayer}) directly via {via}.",
        whyItMatters: "Direct entrypoint-to-infrastructure coupling bypasses domain validation, duplicates orchestration rules across entrypoints, and makes unit testing harder."
      },
      cycle: {
        title: "Break circular dependency between {first} and {second}",
        whatToChange: "Extract the shared contract or callback shared by {first} and {second} into a dedicated interface or domain event so dependency flow becomes one-way.",
        whyItMatters: "Mutual dependencies create tight ripple effects during AI-assisted edits, complicate initialization order, and prevent isolated module testing."
      },
      io: {
        title: "Guard external I/O boundary in {name}",
        whatToChange: "Add structured error handling, timeout/cancellation awareness, and actionable failure context around {system} calls.",
        whatToChangeInMethod: "Add structured error handling, timeout/cancellation awareness, and actionable failure context around {system} calls in {method}().",
        whyItMatters: "Unguarded external I/O boundaries propagate raw network, CLI, or storage exceptions up the call stack without diagnostic context."
      },
      complexity: {
        title: "Split responsibilities in hotspot {name}",
        lines: plural({ one: "{count} line", other: "{count} lines" }),
        methods: plural({ one: "{count} method", other: "{count} methods" }),
        dependencies: plural({ one: "{count} outbound dependency", other: "{count} outbound dependencies" }),
        whatToChange: "Extract cohesive sub-responsibilities from {name} ({stats}) into focused collaborator modules.",
        whyItMatters: "Concentrating too many responsibilities in one component increases merge conflicts, cognitive load during code review, and blast radius on every change."
      },
      tests: {
        title: "Add behavioral tests covering modified {names}",
        whatToChange: "Create focused automated tests exercising the primary scenarios and failure edge cases of {names}.",
        whyItMatters: "Automated behavioral contracts catch regressions immediately when AI coding agents iterate on these components."
      }
    },
    ask: {
      steps: "Steps ({count})",
      codeEvidence: "Code evidence",
      calls: "Calls",
      callsLayer: "calls {name}: {why}",
      calledByLayer: "called by {name}: {why}",
      modules: plural({ one: "It is made of one module.", other: "It is made of {count} modules." }),
      systemOverview: "{repo} \u2014 System Overview",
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
      userAction: "User Action \xB7 Interactive UI",
      mcpTool: "MCP \xB7 Agent Tool Request",
      cli: "CLI \xB7 Command Invocation",
      httpServerSse: "HTTP Server \xB7 Local API & SSE",
      httpServer: "HTTP Server \xB7 API Host",
      httpApiSubject: "HTTP API \xB7 {subject} Request",
      httpApi: "HTTP API \xB7 Request Handler",
      eventSubject: "Event Stream \xB7 {subject} Consumer",
      event: "Event Stream \xB7 Message Consumer",
      scheduledSubject: "Scheduled Job \xB7 {subject}",
      scheduled: "Scheduled Job \xB7 Periodic Task",
      copilotExtension: "Copilot Extension \xB7 Canvas & Tools",
      coreWorkflow: "Core Workflow \xB7 Orchestrator",
      bootstrapUi: "Application Bootstrap \xB7 UI Entry",
      bootstrap: "Application Bootstrap \xB7 Entry",
      inferredSubject: "Inferred Entry \xB7 {subject}",
      inferred: "Inferred Entry \xB7 Module Root"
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
      firstStep: "It starts here with \u201C{answer}\u201D. {story}",
      firstStepBare: "It starts here with \u201C{answer}\u201D.",
      stepBare: "Next, {name} does its part.",
      branch: "Another way out: {rule}.",
      dataInput: "your example",
      dataChecked: "checked",
      dataReached: "{system} used",
      summaryStart: "It began with \u201C{answer}\u201D.",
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
      removed: "\u2212 REMOVED",
      modified: "~ MODIFIED",
      newFlow: "+ NEW",
      changedSteps: plural({ one: "~ {count} CHANGED", other: "~ {count} CHANGED" }),
      inProgress: "\u25CF IN PROGRESS",
      prOpen: "PR #{number} OPEN",
      merged: "\u2713 MERGED",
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
      severity: "\u2726 {severity}"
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
      manyFlows: "{count} flows \u2192",
      continuesIn: "continues in \u2192"
    },
    external: {
      title: "External Services",
      subtitle: "Databases, queues, cloud APIs, and Git forges touched by each flow"
    },
    coverage: {
      title: "Coverage & Dead Code",
      subtitle: "{covered}/{total} modules covered \xB7 {unreached} possibly dead",
      subtitleFull: "100% coverage \xB7 All {total} modules reached by flows",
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
      designChangesTitle: "Design changes \xB7 {step}",
      changedRules: plural({ one: "{count} rule changed", other: "{count} rules changed" }),
      changedContracts: plural({ one: "{count} contract changed", other: "{count} contracts changed" }),
      plannedDesignTitle: "Planned design changes \xB7 {step}",
      plannedDesignSubtitle: "Proposals targeting this step's rules or contracts",
      designImprovementsTitle: "Design improvements \xB7 {step}",
      designImprovementsSubtitle: "Hotspot suggestions about how this step is built",
      designHotspotsTitle: "Design hotspots ({count})",
      contractChanged: "{name} modified",
      contractAdded: "{name} added",
      contractRemoved: "{name} removed",
      lines: "{name} \xB7 lines {start}-{end}",
      codeChangesTitle: "Code changes \xB7 {step}",
      changedBlocks: plural({ one: "{count} changed block in {file}", other: "{count} changed blocks in {file}" }),
      plannedCodeTitle: "Planned code changes \xB7 {step}",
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

// src/i18n/locales/he.ts
var he = {
  common: {
    close: "\u05E1\u05D2\u05D9\u05E8\u05D4",
    cancel: "\u05D1\u05D9\u05D8\u05D5\u05DC",
    save: "\u05E9\u05DE\u05D9\u05E8\u05D4",
    back: "\u05D7\u05D6\u05E8\u05D4",
    retry: "\u05E0\u05D9\u05E1\u05D9\u05D5\u05DF \u05D7\u05D5\u05D6\u05E8",
    loading: "\u05D1\u05D8\u05E2\u05D9\u05E0\u05D4\u2026",
    copy: "\u05D4\u05E2\u05EA\u05E7\u05D4",
    copied: "\u05D4\u05D5\u05E2\u05EA\u05E7",
    open: "\u05E4\u05EA\u05D9\u05D7\u05D4",
    more: "\u05E2\u05D5\u05D3",
    less: "\u05E4\u05D7\u05D5\u05EA",
    showMore: "\u05D4\u05E6\u05D2\u05EA \u05E2\u05D5\u05D3",
    showLess: "\u05D4\u05E6\u05D2\u05EA \u05E4\u05D7\u05D5\u05EA",
    dismiss: "\u05D4\u05E1\u05EA\u05E8\u05D4",
    unknown: "\u05DC\u05D0 \u05D9\u05D3\u05D5\u05E2",
    none: "\u05D0\u05D9\u05DF",
    files: plural({ one: "\u05E7\u05D5\u05D1\u05E5 \u05D0\u05D7\u05D3", two: "\u05E9\u05E0\u05D9 \u05E7\u05D1\u05E6\u05D9\u05DD", other: "{count} \u05E7\u05D1\u05E6\u05D9\u05DD" }),
    items: plural({ one: "\u05E4\u05E8\u05D9\u05D8 \u05D0\u05D7\u05D3", two: "\u05E9\u05E0\u05D9 \u05E4\u05E8\u05D9\u05D8\u05D9\u05DD", other: "{count} \u05E4\u05E8\u05D9\u05D8\u05D9\u05DD" })
  },
  language: {
    sectionTitle: "\u05E9\u05E4\u05EA \u05D4\u05D4\u05E1\u05D1\u05E8\u05D9\u05DD",
    sectionHint: "\u05D4\u05DE\u05DE\u05E9\u05E7 \u05D5\u05DB\u05DC \u05D4\u05D4\u05E1\u05D1\u05E8\u05D9\u05DD \u05E9\u05DC \u05D4-AI \u05D9\u05D5\u05E6\u05D2\u05D5 \u05D1\u05E9\u05E4\u05D4 \u05D4\u05D6\u05D5. \u05E7\u05D5\u05D3, \u05E0\u05EA\u05D9\u05D1\u05D9 \u05E7\u05D1\u05E6\u05D9\u05DD \u05D5\u05DE\u05D6\u05D4\u05D9\u05DD \u05E0\u05E9\u05D0\u05E8\u05D9\u05DD \u05EA\u05DE\u05D9\u05D3 \u05DB\u05DE\u05D5 \u05E9\u05D4\u05DD.",
    systemDefault: "\u05DC\u05E4\u05D9 \u05D4\u05D2\u05D3\u05E8\u05D5\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
    systemDefaultHint: "\u05DB\u05E8\u05D2\u05E2: {language}",
    switchedTo: "\u05E9\u05E4\u05EA \u05D4\u05DE\u05DE\u05E9\u05E7: {language}"
  },
  labels: {
    layers: {
      presentation: "\u05EA\u05E6\u05D5\u05D2\u05D4",
      api: "API \u05D5\u05E0\u05D9\u05EA\u05D5\u05D1",
      application: "\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4",
      domain: "\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF",
      infrastructure: "\u05EA\u05E9\u05EA\u05D9\u05EA",
      shared: "\u05DE\u05E9\u05D5\u05EA\u05E3",
      external: "\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D5\u05EA"
    },
    diff: {
      added: "\u05E0\u05D5\u05E1\u05E3",
      modified: "\u05E9\u05D5\u05E0\u05D4",
      removed: "\u05D4\u05D5\u05E1\u05E8",
      unchanged: "\u05DC\u05DC\u05D0 \u05E9\u05D9\u05E0\u05D5\u05D9"
    },
    improvementCategories: {
      layer_bypass: "\u05E2\u05E7\u05D9\u05E4\u05EA \u05E9\u05DB\u05D1\u05D4",
      high_coupling: "\u05E6\u05D9\u05DE\u05D5\u05D3 \u05D2\u05D1\u05D5\u05D4",
      circular_dependency: "\u05EA\u05DC\u05D5\u05EA \u05DE\u05E2\u05D2\u05DC\u05D9\u05EA",
      unhandled_external_io: "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA \u05DC\u05DC\u05D0 \u05D4\u05D2\u05E0\u05D4",
      god_component: "\u05E8\u05DB\u05D9\u05D1 \u05E2\u05DE\u05D5\u05E1 \u05DE\u05D3\u05D9",
      missing_tests: "\u05D7\u05E1\u05E8\u05D5\u05EA \u05D1\u05D3\u05D9\u05E7\u05D5\u05EA",
      ai_architecture: "\u05D4\u05D6\u05D3\u05DE\u05E0\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8 \u05D4\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4"
    },
    nodeKinds: {
      controller: "Controller",
      service: "Service",
      repository: "Repository",
      interface: "\u05DE\u05DE\u05E9\u05E7",
      class: "\u05DE\u05D7\u05DC\u05E7\u05D4",
      record: "Record",
      component: "\u05E8\u05DB\u05D9\u05D1",
      module: "\u05DE\u05D5\u05D3\u05D5\u05DC",
      external: "\u05D7\u05D9\u05E6\u05D5\u05E0\u05D9"
    }
  },
  app: {
    loading: {
      title: "\u05DE\u05DB\u05D9\u05E0\u05D9\u05DD \u05D0\u05EA \u05DE\u05E4\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D5\u05D4\u05E9\u05DB\u05D1\u05D5\u05EA",
      detail: "\u05DE\u05E0\u05EA\u05D7\u05D9\u05DD \u05E1\u05DE\u05DC\u05D9\u05DD, \u05E9\u05E8\u05E9\u05E8\u05D0\u05D5\u05EA \u05E7\u05E8\u05D9\u05D0\u05D4 \u05D5\u05D0\u05EA \u05D4\u05D9\u05E7\u05E3 \u05D4\u05D4\u05E9\u05E4\u05E2\u05D4 \u05E9\u05DC \u05D4-diff\u2026"
    },
    unreachable: {
      title: "\u05D0\u05D9\u05DF \u05D7\u05D9\u05D1\u05D5\u05E8 \u05DC\u05E9\u05E8\u05EA \u05E9\u05DC MoleCode",
      serverDown: "\u05D0\u05D9\u05DF \u05D2\u05D9\u05E9\u05D4 \u05DC\u05E9\u05E8\u05EA \u05D4\u05DE\u05E7\u05D5\u05DE\u05D9 \u05E9\u05DC MoleCode ({endpoint}).",
      startServer: "\u05D9\u05E9 \u05DC\u05D4\u05E4\u05E2\u05D9\u05DC \u05D0\u05EA \u05D4\u05E9\u05E8\u05EA \u05E9\u05DC MoleCode \u05D5\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1.",
      retryConnection: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05DC\u05D4\u05EA\u05D7\u05D1\u05E8 \u05E9\u05D5\u05D1",
      exploreDemo: "\u05DC\u05E2\u05D9\u05D9\u05DF \u05D1\u05D4\u05D3\u05D2\u05DE\u05D4 \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9\u05EA"
    },
    errors: {
      switchTarget: "\u05D4\u05D7\u05DC\u05E4\u05EA \u05D4\u05D9\u05E2\u05D3 \u05E0\u05DB\u05E9\u05DC\u05D4.",
      refresh: "\u05E8\u05E2\u05E0\u05D5\u05DF \u05EA\u05DE\u05D5\u05E0\u05EA \u05D4\u05DE\u05E6\u05D1 \u05E0\u05DB\u05E9\u05DC.",
      agentRun: "\u05D4\u05E8\u05E6\u05EA \u05D4\u05E1\u05D5\u05DB\u05DF \u05E0\u05DB\u05E9\u05DC\u05D4.",
      connectAccount: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D4\u05D7\u05E9\u05D1\u05D5\u05DF \u05E0\u05DB\u05E9\u05DC.",
      signOut: "\u05D4\u05D4\u05EA\u05E0\u05EA\u05E7\u05D5\u05EA \u05E0\u05DB\u05E9\u05DC\u05D4.",
      mergePullRequest: "\u05D4-merge \u05E9\u05DC \u05D4-pull request \u05E0\u05DB\u05E9\u05DC."
    },
    agentRun: {
      preparingPr: "\u05DE\u05DB\u05D9\u05E0\u05D9\u05DD branch \u05D1-worktree \u05D5\u05DE\u05E4\u05E2\u05D9\u05DC\u05D9\u05DD \u05D0\u05EA \u05E1\u05D5\u05DB\u05DF \u05D4\u05E7\u05D5\u05D3\u2026",
      applyingLocal: "\u05DE\u05D7\u05D9\u05DC\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D4\u05DE\u05D1\u05D5\u05E7\u05E9\u05D9\u05DD \u05E2\u05DC \u05D4\u05E7\u05D5\u05D3 \u05D4\u05DE\u05E7\u05D5\u05DE\u05D9\u2026"
    },
    codeSheet: {
      backToFlow: "\u05D7\u05D6\u05E8\u05D4 \u05DC\u05D6\u05E8\u05D9\u05DE\u05D4",
      backToMap: "\u05D7\u05D6\u05E8\u05D4 \u05DC\u05DE\u05E4\u05D4"
    },
    conceptQuestion: "\u05D0\u05D9\u05DA \u05D4\u05E4\u05E8\u05D5\u05D9\u05E7\u05D8 \u05D4\u05D6\u05D4 \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1-{term} ({fullName})?"
  },
  settings: {
    dialogLabel: "\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA MoleCode",
    title: "\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA",
    subtitle: "\u05DE\u05E0\u05D5\u05E2 AI, \u05D7\u05E9\u05D1\u05D5\u05E0\u05D5\u05EA Git, \u05EA\u05D5\u05E1\u05E4\u05D9\u05DD \u05DC\u05E2\u05D5\u05E8\u05DA \u05D5\u05D4\u05E2\u05D3\u05E4\u05D5\u05EA \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4",
    verifyConnections: "\u05D1\u05D3\u05D9\u05E7\u05EA \u05D7\u05D9\u05D1\u05D5\u05E8\u05D9\u05DD",
    closeSettings: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA",
    nav: {
      label: "\u05E7\u05D8\u05D2\u05D5\u05E8\u05D9\u05D5\u05EA \u05D4\u05D2\u05D3\u05E8\u05D5\u05EA",
      ai: "\u05DE\u05E0\u05D5\u05E2 AI",
      forges: "Git \u05D5-Pull Requests",
      integrations: "\u05EA\u05D5\u05E1\u05E4\u05D9\u05DD \u05DC\u05E2\u05D5\u05E8\u05DA \u05D5-MCP",
      preferences: "\u05DE\u05E8\u05D0\u05D4"
    },
    ai: {
      activeRuntime: "\u05DE\u05E0\u05D5\u05E2 \u05D4-AI \u05D4\u05E4\u05E2\u05D9\u05DC",
      verify: "\u05D1\u05D3\u05D9\u05E7\u05D4",
      chooseProvider: "\u05D1\u05D7\u05D9\u05E8\u05EA \u05E1\u05E4\u05E7 AI",
      hideKeys: "\u05D4\u05E1\u05EA\u05E8\u05EA \u05DE\u05E4\u05EA\u05D7\u05D5\u05EA",
      revealKeys: "\u05D4\u05E6\u05D2\u05EA \u05DE\u05E4\u05EA\u05D7\u05D5\u05EA",
      status: {
        verified: "\u05D0\u05D5\u05DE\u05EA",
        verifiedWithLatency: "\u05D0\u05D5\u05DE\u05EA \xB7 {latency}ms",
        unreachable: "\u05DC\u05D0 \u05D6\u05DE\u05D9\u05DF",
        needsSetup: "\u05D3\u05D5\u05E8\u05E9 \u05D4\u05D2\u05D3\u05E8\u05D4",
        ready: "\u05DE\u05D5\u05DB\u05DF",
        staticMode: "\u05DE\u05E6\u05D1 \u05E1\u05D8\u05D8\u05D9"
      },
      reasons: {
        ready: "\u05D6\u05D5\u05D4\u05D4 \u05D7\u05D9\u05D1\u05D5\u05E8 \u05E4\u05E2\u05D9\u05DC \u05DC-AI, \u05DE\u05D5\u05DB\u05DF \u05DC\u05D4\u05E1\u05D1\u05E8\u05D9 \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA, \u05DC\u05E9\u05D0\u05DC\u05D5\u05EA \u05D5\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA \u05D5\u05DC-PR \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05D9\u05DD.",
        staticMode: "\u05E0\u05D9\u05EA\u05D5\u05D7 \u05D4\u05E7\u05D5\u05D3 \u05D5\u05D4\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05E2\u05D5\u05D1\u05D3 \u05DE\u05D9\u05D3 \u05D2\u05DD \u05D1\u05DC\u05D9 AI. \u05DC\u05E9\u05D0\u05DC\u05D5\u05EA \u05D5\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA \u05D5\u05DC-PR \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05D9\u05DD \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D7\u05D1\u05E8 \u05E1\u05E4\u05E7 AI \u05DB\u05D0\u05DF \u05DC\u05DE\u05D8\u05D4."
      },
      recommended: "\u05DE\u05D5\u05DE\u05DC\u05E5",
      readiness: {
        ready: "\u05DE\u05D5\u05DB\u05DF",
        auto: "\u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9",
        detected: "\u05D6\u05D5\u05D4\u05D4",
        cli: "CLI",
        keySet: "\u05DE\u05E4\u05EA\u05D7 \u05D4\u05D5\u05D2\u05D3\u05E8",
        apiKey: "\u05DE\u05E4\u05EA\u05D7 API",
        local: "\u05DE\u05E7\u05D5\u05DE\u05D9",
        configured: "\u05DE\u05D5\u05D2\u05D3\u05E8",
        template: "\u05EA\u05D1\u05E0\u05D9\u05EA"
      },
      providers: {
        auto: {
          title: "\u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9 (\u05D1\u05DC\u05D9 \u05D4\u05D2\u05D3\u05E8\u05D5\u05EA)",
          subtitle: "\u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1\u05E1\u05D5\u05DB\u05DF \u05D4\u05E7\u05D5\u05D3 \u05D0\u05D5 \u05D1\u05DE\u05E4\u05EA\u05D7 \u05D4-API \u05D4\u05E8\u05D0\u05E9\u05D5\u05DF \u05E9\u05DE\u05D7\u05D5\u05D1\u05E8 \u05D1\u05DE\u05D7\u05E9\u05D1"
        },
        copilot: {
          title: "GitHub Copilot",
          subtitle: "\u05E9\u05D9\u05DC\u05D5\u05D1 \u05DE\u05D5\u05D1\u05E0\u05D4 \u05E2\u05DD Copilot CLI \u05D5\u05E2\u05DD \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4"
        },
        claude: {
          title: "Claude Code",
          subtitle: "\u05E1\u05D5\u05DB\u05DF Claude Code CLI \u05DE\u05E7\u05D5\u05DE\u05D9 \u05E9\u05DC Anthropic"
        },
        codex: {
          title: "OpenAI Codex",
          subtitle: "Codex CLI ({command}) \u05D1-worktree \u05DE\u05D1\u05D5\u05D3\u05D3"
        },
        geminiCli: {
          title: "Gemini CLI",
          subtitle: "\u05E1\u05D5\u05DB\u05DF Gemini CLI \u05E9\u05DC Google, \u05D1\u05DE\u05E6\u05D1 headless"
        },
        cursor: {
          title: "Cursor Agent",
          subtitle: "\u05D4-agent CLI \u05E9\u05DC Cursor ({command})"
        },
        openai: {
          title: "OpenAI / \u05EA\u05D5\u05D0\u05DD",
          subtitle: "GPT-4.1, o3, Azure OpenAI \u05D0\u05D5 \u05DB\u05DC chat endpoint \u05EA\u05D5\u05D0\u05DD v1"
        },
        anthropic: {
          title: "Anthropic API",
          subtitle: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D9\u05E9\u05D9\u05E8 \u05DC-Claude Sonnet / Opus \u05E2\u05DD \u05DE\u05E4\u05EA\u05D7 API"
        },
        gemini: {
          title: "Google Gemini",
          subtitle: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D9\u05E9\u05D9\u05E8 \u05DC-Gemini Pro / Flash \u05E2\u05DD \u05DE\u05E4\u05EA\u05D7 API"
        },
        ollama: {
          title: "Ollama (\u05DE\u05E7\u05D5\u05DE\u05D9)",
          subtitle: "\u05DE\u05D5\u05D3\u05DC\u05D9\u05DD \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD, \u05D0\u05D5\u05E4\u05DC\u05D9\u05D9\u05DF \u05DC\u05D2\u05DE\u05E8\u05D9, \u05E2\u05DC localhost:11434"
        },
        custom: {
          title: "\u05E1\u05D5\u05DB\u05DF CLI \u05DE\u05D5\u05EA\u05D0\u05DD",
          subtitle: "\u05DB\u05DC \u05E4\u05E7\u05D5\u05D3\u05EA shell \u05D0\u05D5 \u05E1\u05D5\u05DB\u05DF \u05E4\u05E0\u05D9\u05DE\u05D9 \u05E9\u05DC \u05D4\u05D0\u05E8\u05D2\u05D5\u05DF"
        },
        aider: {
          title: "Aider",
          subtitle: "Aider \u05D1-worktree, \u05DC\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05DC\u05D1\u05D3"
        }
      },
      drawers: {
        openai: "OpenAI / endpoint \u05EA\u05D5\u05D0\u05DD",
        anthropic: "Anthropic Claude API",
        gemini: "Google Gemini API",
        ollama: "Ollama \u05DE\u05E7\u05D5\u05DE\u05D9",
        custom: "\u05E4\u05E7\u05D5\u05D3\u05EA CLI \u05DC\u05E1\u05D5\u05DB\u05DF \u05DE\u05D5\u05EA\u05D0\u05DD"
      },
      fields: {
        apiKey: "\u05DE\u05E4\u05EA\u05D7 API",
        model: "\u05DE\u05D5\u05D3\u05DC",
        baseUrl: "\u05DB\u05EA\u05D5\u05D1\u05EA \u05D1\u05E1\u05D9\u05E1",
        geminiApiKey: "\u05DE\u05E4\u05EA\u05D7 API \u05E9\u05DC Gemini",
        localModel: "\u05DE\u05D5\u05D3\u05DC \u05DE\u05E7\u05D5\u05DE\u05D9",
        commandTemplate: "\u05EA\u05D1\u05E0\u05D9\u05EA \u05DC\u05E4\u05E7\u05D5\u05D3\u05EA shell (\u05EA\u05D5\u05DE\u05DB\u05EA \u05D1-{prompt} \u05D0\u05D5 \u05D1-{promptFile})"
      },
      separateAgent: {
        label: "\u05E1\u05D5\u05DB\u05DF \u05E0\u05E4\u05E8\u05D3 \u05DC\u05E2\u05E8\u05D9\u05DB\u05D5\u05EA \u05E7\u05D5\u05D3 \u05D1-Pull Requests",
        description: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9 \u05E7\u05D5\u05D3 \u05D1-worktree \u05E2\u05D5\u05D1\u05E8\u05D9\u05DD \u05DC\u05E1\u05D5\u05DB\u05DF \u05E7\u05D5\u05D3 \u05D9\u05D9\u05E2\u05D5\u05D3\u05D9 (\u05DC\u05DE\u05E9\u05DC Codex, Cursor \u05D0\u05D5 Aider), \u05D5\u05D4\u05E9\u05D0\u05DC\u05D5\u05EA \u05E0\u05E9\u05D0\u05E8\u05D5\u05EA \u05D1\u05DE\u05D5\u05D3\u05DC \u05D4\u05E8\u05D0\u05E9\u05D9."
      },
      testAgent: "\u05D1\u05D3\u05D9\u05E7\u05EA \u05D4\u05E1\u05D5\u05DB\u05DF"
    },
    forges: {
      test: "\u05D1\u05D3\u05D9\u05E7\u05D4",
      configure: "\u05D4\u05D2\u05D3\u05E8\u05D4",
      tokenOptional: "Personal Access Token (\u05D0\u05D5\u05E4\u05E6\u05D9\u05D5\u05E0\u05DC\u05D9)",
      status: {
        connected: "\u05DE\u05D7\u05D5\u05D1\u05E8",
        needsSignIn: "\u05E0\u05D3\u05E8\u05E9\u05EA \u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA",
        notSignedIn: "\u05DC\u05D0 \u05DE\u05D7\u05D5\u05D1\u05E8",
        notConfigured: "\u05DC\u05D0 \u05DE\u05D5\u05D2\u05D3\u05E8",
        optional: "\u05D0\u05D5\u05E4\u05E6\u05D9\u05D5\u05E0\u05DC\u05D9"
      },
      github: {
        connectedReason: "\u05DE\u05D7\u05D5\u05D1\u05E8 \u05DC-{host}: \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D3\u05D5\u05E7, \u05DC\u05D9\u05E6\u05D5\u05E8 \u05D5\u05DC\u05DE\u05D6\u05D2 PR.",
        missingReason: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05EA\u05D7\u05D1\u05E8 \u05D3\u05E8\u05DA GitHub CLI \u05E2\u05DD \u05D4\u05E4\u05E7\u05D5\u05D3\u05D4 {command}, \u05D0\u05D5 \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 Personal Access Token.",
        hostLabel: "\u05E9\u05E8\u05EA GitHub / Enterprise",
        tokenPlaceholder: "ghp_... \u05D0\u05D5 github_pat_..."
      },
      azdo: {
        connectedReason: "\u05DE\u05D7\u05D5\u05D1\u05E8 \u05DC-Azure DevOps \u05DC\u05E6\u05E4\u05D9\u05D9\u05D4 \u05D1-pull requests \u05D5\u05DC\u05D4\u05E9\u05D5\u05D5\u05D0\u05EA branches.",
        missingReason: "\u05E0\u05D3\u05E8\u05E9 \u05E8\u05E7 \u05DC\u05E2\u05D1\u05D5\u05D3\u05D4 \u05E2\u05DD repos \u05D1-dev.azure.com \u05D0\u05D5 \u05D1-visualstudio.com.",
        orgUrlLabel: "\u05DB\u05EA\u05D5\u05D1\u05EA \u05D0\u05E8\u05D2\u05D5\u05DF \u05D1\u05E8\u05D9\u05E8\u05EA \u05DE\u05D7\u05D3\u05DC",
        patPlaceholder: "PAT \u05E9\u05DC Azure DevOps"
      },
      workflow: {
        heading: "\u05D1\u05E8\u05D9\u05E8\u05D5\u05EA \u05DE\u05D7\u05D3\u05DC \u05DC-Pull Requests",
        draftLabel: "\u05E4\u05EA\u05D9\u05D7\u05EA PR \u05E9\u05DC \u05D4\u05E1\u05D5\u05DB\u05DF \u05DB\u05D8\u05D9\u05D5\u05D8\u05D4",
        draftDescription: "PR \u05D7\u05D3\u05E9\u05D9\u05DD \u05E0\u05E4\u05EA\u05D7\u05D9\u05DD \u05D1\u05DE\u05E6\u05D1 Draft, \u05DB\u05DA \u05E9\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E2\u05D1\u05D5\u05E8 \u05E2\u05DC \u05D4-diff \u05D4\u05D5\u05D5\u05D9\u05D6\u05D5\u05D0\u05DC\u05D9 \u05DC\u05E4\u05E0\u05D9 \u05E9\u05DE\u05E1\u05DE\u05E0\u05D9\u05DD \u05D0\u05D5\u05EA\u05DD \u05DB-Ready.",
        azdoMcpLabel: "\u05D4\u05E4\u05E2\u05DC\u05EA \u05D2\u05E9\u05E8 MCP \u05DC-Azure DevOps",
        azdoMcpDescription: "\u05DE\u05D0\u05E4\u05E9\u05E8 \u05DC-MCP hosts \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD \u05DC\u05E7\u05E8\u05D5\u05D0 \u05E9\u05E8\u05E9\u05D5\u05E8\u05D9 \u05D3\u05D9\u05D5\u05DF \u05D5-metadata \u05E9\u05DC pull requests \u05D1-Azure DevOps.",
        branchPrefix: "\u05EA\u05D7\u05D9\u05DC\u05D9\u05EA \u05DC-branches \u05E9\u05E0\u05D5\u05E6\u05E8\u05D9\u05DD"
      }
    },
    integrations: {
      changeFailed: "\u05DC\u05D0 \u05E0\u05D9\u05EA\u05DF \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA \u05D4\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D4.",
      registeredInAll: "MoleCode \u05E0\u05E8\u05E9\u05DD \u05D1-{names}.",
      registeredInSomeThenFailed: "MoleCode \u05E0\u05E8\u05E9\u05DD \u05D1-{names}. {error}",
      bannerTitle: "MoleCode \u05D1\u05EA\u05D5\u05DA \u05DB\u05DC\u05D9 \u05D4\u05E7\u05D5\u05D3",
      bannerSummary: plural({
        one: "\u05D1\u05DE\u05D7\u05E9\u05D1 \u05E0\u05DE\u05E6\u05D0\u05D5 {detected} \u05DE\u05EA\u05D5\u05DA \u05DB\u05DC\u05D9 \u05D0\u05D7\u05D3, \u05D5-MoleCode \u05DE\u05D5\u05EA\u05E7\u05DF \u05D1-{installed}. \u05D0\u05D7\u05E8\u05D9 \u05D4\u05EA\u05E7\u05E0\u05D4 \u05D9\u05E9 \u05DC\u05D4\u05E4\u05E2\u05D9\u05DC \u05D0\u05EA \u05D4\u05DB\u05DC\u05D9 \u05DE\u05D7\u05D3\u05E9 \u05DB\u05D3\u05D9 \u05E9\u05D9\u05D8\u05E2\u05DF \u05D0\u05EA MoleCode.",
        other: "\u05D1\u05DE\u05D7\u05E9\u05D1 \u05E0\u05DE\u05E6\u05D0\u05D5 {detected} \u05DE\u05EA\u05D5\u05DA {count} \u05DB\u05DC\u05D9\u05DD, \u05D5-MoleCode \u05DE\u05D5\u05EA\u05E7\u05DF \u05D1-{installed} \u05DE\u05D4\u05DD. \u05D0\u05D7\u05E8\u05D9 \u05D4\u05EA\u05E7\u05E0\u05D4 \u05D9\u05E9 \u05DC\u05D4\u05E4\u05E2\u05D9\u05DC \u05D0\u05EA \u05D4\u05DB\u05DC\u05D9 \u05DE\u05D7\u05D3\u05E9 \u05DB\u05D3\u05D9 \u05E9\u05D9\u05D8\u05E2\u05DF \u05D0\u05EA MoleCode."
      }),
      installAllDetected: "\u05D4\u05EA\u05E7\u05E0\u05D4 \u05D1\u05DB\u05DC \u05D4\u05DB\u05DC\u05D9\u05DD \u05E9\u05D6\u05D5\u05D4\u05D5",
      toolsLabel: "\u05DB\u05DC\u05D9 \u05E7\u05D5\u05D3",
      update: "\u05E2\u05D3\u05DB\u05D5\u05DF",
      install: "\u05D4\u05EA\u05E7\u05E0\u05D4",
      remove: "\u05D4\u05E1\u05E8\u05D4",
      copyJson: "\u05D4\u05E2\u05EA\u05E7\u05EA JSON",
      status: {
        installed: "\u05DE\u05D5\u05EA\u05E7\u05DF",
        detected: "\u05D6\u05D5\u05D4\u05D4",
        notFound: "\u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0"
      },
      tools: {
        copilot: "\u05D4-Canvas \u05E9\u05DC MoleCode \u05D1\u05D7\u05DC\u05D5\u05E0\u05D9\u05EA \u05D4\u05E6\u05D3, \u05D5\u05D2\u05DD \u05DB\u05DC\u05D9 {tools}.",
        claudeCode: "\u05E9\u05E8\u05EA MCP \u05DC-Claude Code CLI.",
        codex: "\u05E9\u05E8\u05EA MCP \u05DC-Codex: \u05D4-CLI, \u05D4\u05EA\u05D5\u05E1\u05E3 \u05DC-IDE \u05D5\u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4.",
        cursor: "\u05E9\u05E8\u05EA MCP \u05DC\u05E1\u05D5\u05DB\u05DF \u05E9\u05DC Cursor \u05D5\u05DC-CLI \u05E9\u05DC\u05D5.",
        windsurf: "\u05E9\u05E8\u05EA MCP \u05DC\u05E1\u05D5\u05DB\u05DF Cascade \u05E9\u05DC Windsurf.",
        vscode: "\u05E9\u05E8\u05EA MCP \u05DC\u05DE\u05E6\u05D1 agent \u05D1-VS Code.",
        gemini: "\u05E9\u05E8\u05EA MCP \u05DC-Gemini CLI \u05E9\u05DC Google.",
        claudeDesktop: "\u05E9\u05E8\u05EA MCP \u05DC\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D9\u05EA Claude \u05DC\u05D3\u05E1\u05E7\u05D8\u05D5\u05E4."
      },
      mcp: {
        heading: "\u05DB\u05DC MCP host \u05D0\u05D7\u05E8",
        hint: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05D0\u05EA \u05D4\u05E9\u05E8\u05EA \u05D4\u05D6\u05D4 \u05DC\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA \u05D4-MCP \u05E9\u05DC \u05D4-host \u05DB\u05D3\u05D9 \u05DC\u05EA\u05EA \u05DC\u05D5 \u05D0\u05EA \u05D4\u05DB\u05DC\u05D9\u05DD \u05E9\u05DC MoleCode."
      }
    },
    preferences: {
      themeTitle: "\u05E2\u05E8\u05DB\u05EA \u05E0\u05D5\u05E9\u05D0",
      themes: {
        dark: {
          title: "Obsidian \u05DB\u05D4\u05D4",
          subtitle: "\u05D0\u05E4\u05D5\u05E8-\u05DB\u05D7\u05DC\u05D7\u05DC \u05E2\u05DE\u05D5\u05E7 \u05D1\u05E0\u05D9\u05D2\u05D5\u05D3\u05D9\u05D5\u05EA \u05D2\u05D1\u05D5\u05D4\u05D4"
        },
        light: {
          title: "Alabaster \u05D1\u05D4\u05D9\u05E8",
          subtitle: "\u05D1\u05D4\u05D9\u05E8 \u05D5\u05E0\u05E7\u05D9, \u05DB\u05DE\u05D5 \u05E0\u05D9\u05D9\u05E8 \u05D1\u05D0\u05D5\u05E8 \u05D9\u05D5\u05DD"
        },
        system: {
          title: "\u05DC\u05E4\u05D9 \u05D4\u05DE\u05D0\u05E8\u05D7 / \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
          subtitle: "\u05DE\u05E1\u05D5\u05E0\u05DB\u05E8\u05DF \u05E2\u05DD \u05E2\u05E8\u05DB\u05EA \u05D4\u05E0\u05D5\u05E9\u05D0 \u05E9\u05DC Copilot"
        }
      },
      watcher: {
        label: "\u05DE\u05E2\u05E7\u05D1 \u05D7\u05D9 \u05D0\u05D7\u05E8 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05E7\u05D1\u05E6\u05D9\u05DD",
        description: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05DE\u05EA\u05E8\u05E2\u05E0\u05E0\u05D5\u05EA \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05EA \u05D3\u05E8\u05DA SSE \u05D1\u05E8\u05D2\u05E2 \u05E9\u05E7\u05D1\u05E6\u05D9\u05DD \u05DE\u05E9\u05EA\u05E0\u05D9\u05DD \u05D1\u05D3\u05D9\u05E1\u05E7."
      }
    },
    footer: {
      saved: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05E0\u05E9\u05DE\u05E8\u05D5",
      saveChanges: "\u05E9\u05DE\u05D9\u05E8\u05EA \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD"
    },
    externalService: {
      dependencyTitle: "\u05EA\u05DC\u05D5\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA: {service}",
      labels: {
        aiProvider: "\u05E1\u05D1\u05D9\u05D1\u05EA AI",
        filesystem: "\u05D0\u05D7\u05E1\u05D5\u05DF \u05D1\u05D3\u05D9\u05E1\u05E7"
      }
    }
  },
  account: {
    authSource: {
      ghCli: "GitHub CLI",
      gitCredential: "\u05E4\u05E8\u05D8\u05D9 \u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05E9\u05DC Git",
      token: "token \u05D0\u05D9\u05E9\u05D9",
      env: "\u05DE\u05E9\u05EA\u05E0\u05D9 \u05E1\u05D1\u05D9\u05D1\u05D4",
      azCli: "Azure CLI",
      signedOut: "\u05DE\u05E0\u05D5\u05EA\u05E7",
      notConnected: "\u05DC\u05D0 \u05DE\u05D7\u05D5\u05D1\u05E8"
    },
    connectedUser: "\u05DE\u05E9\u05EA\u05DE\u05E9 \u05DE\u05D7\u05D5\u05D1\u05E8",
    authenticatedAccount: "\u05D7\u05E9\u05D1\u05D5\u05DF \u05DE\u05D7\u05D5\u05D1\u05E8",
    signedOut: "\u05DE\u05E0\u05D5\u05EA\u05E7",
    notSignedIn: "\u05DC\u05D0 \u05DE\u05D7\u05D5\u05D1\u05E8",
    openProfile: "\u05E4\u05EA\u05D9\u05D7\u05EA \u05D4\u05E4\u05E8\u05D5\u05E4\u05D9\u05DC",
    disconnectedHint: {
      github: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05EA\u05D7\u05D1\u05E8 \u05DB\u05D3\u05D9 \u05DC\u05D8\u05E2\u05D5\u05DF PR \u05E4\u05E8\u05D8\u05D9\u05D9\u05DD \u05DE-GitHub \u05D5\u05DC\u05DE\u05D6\u05D2 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA.",
      azdo: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05EA\u05D7\u05D1\u05E8 \u05DB\u05D3\u05D9 \u05DC\u05E6\u05E4\u05D5\u05EA \u05D1-PR \u05D5\u05D1-branches \u05E9\u05DC Azure DevOps."
    },
    signOut: "\u05D4\u05EA\u05E0\u05EA\u05E7\u05D5\u05EA",
    signIn: "\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA",
    signInTitle: "\u05D6\u05D9\u05D4\u05D5\u05D9 \u05D7\u05E9\u05D1\u05D5\u05DF \u05E9\u05DB\u05D1\u05E8 \u05DE\u05D7\u05D5\u05D1\u05E8 \u05D1-CLI \u05D0\u05D5 \u05D1-Git Credential Manager",
    token: "Token",
    tokenTitle: "\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05E2\u05DD Personal Access Token",
    tokenPlaceholder: {
      github: "\u05D4\u05D3\u05D1\u05E7\u05EA token \u05E9\u05DC GitHub (ghp_... \u05D0\u05D5 github_pat_...)",
      azdo: "\u05D4\u05D3\u05D1\u05E7\u05EA PAT \u05E9\u05DC Azure DevOps\u2026"
    },
    githubHostPlaceholder: "github.com (\u05E9\u05E8\u05EA GHE, \u05D0\u05D5\u05E4\u05E6\u05D9\u05D5\u05E0\u05DC\u05D9)",
    connect: "\u05D7\u05D9\u05D1\u05D5\u05E8",
    menuLabel: "\u05EA\u05E4\u05E8\u05D9\u05D8 \u05D7\u05E9\u05D1\u05D5\u05DF \u05D5\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA",
    signedInAs: "\u05DE\u05D7\u05D5\u05D1\u05E8 \u05DB-{name} (\u05DC\u05D7\u05D9\u05E6\u05D4 \u05DC\u05E0\u05D9\u05D4\u05D5\u05DC)",
    accountFallback: "\u05D7\u05E9\u05D1\u05D5\u05DF",
    signInPrompt: "\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05DC-GitHub \u05D0\u05D5 \u05DC-Azure DevOps",
    connected: "\u05DE\u05D7\u05D5\u05D1\u05E8",
    signInShort: "\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05DC-GitHub / ADO",
    connectPrompt: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D7\u05E9\u05D1\u05D5\u05DF \u05DC-PR \u05E4\u05E8\u05D8\u05D9\u05D9\u05DD",
    summary: "{provider} \xB7 {identity}",
    summaryWithMore: plural({
      one: "{provider} \u05D5\u05E2\u05D5\u05D3 \u05D7\u05E9\u05D1\u05D5\u05DF \xB7 {identity}",
      two: "{provider} \u05D5\u05E2\u05D5\u05D3 \u05E9\u05E0\u05D9\u05D9\u05DD \xB7 {identity}",
      other: "{provider} \u05D5\u05E2\u05D5\u05D3 {count} \xB7 {identity}"
    }),
    popoverTitle: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D5\u05EA \u05DE\u05D7\u05D5\u05D1\u05E8\u05D9\u05DD",
    closeMenu: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05EA\u05E4\u05E8\u05D9\u05D8 \u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D5\u05EA"
  },
  omnibar: {
    search: {
      placeholderLong: "\u05D7\u05D9\u05E4\u05D5\u05E9 \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA, \u05E7\u05D1\u05E6\u05D9\u05DD \u05D0\u05D5 \u05DE\u05D5\u05E9\u05D2\u05D9\u05DD\u2026",
      placeholderMedium: "\u05D7\u05D9\u05E4\u05D5\u05E9 \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05D5\u05E7\u05D1\u05E6\u05D9\u05DD\u2026",
      placeholderShort: "\u05D7\u05D9\u05E4\u05D5\u05E9\u2026",
      ariaLabel: "\u05D7\u05D9\u05E4\u05D5\u05E9 \u05D1\u05DE\u05E4\u05D4",
      clear: "\u05E0\u05D9\u05E7\u05D5\u05D9 \u05D4\u05D7\u05D9\u05E4\u05D5\u05E9"
    },
    hitKind: {
      flow: "\u05D6\u05E8\u05D9\u05DE\u05D4",
      step: "\u05E9\u05DC\u05D1"
    },
    target: {
      chipTitle: "{target} \u2014 \u05DE\u05E2\u05D1\u05E8 \u05DC-repo, \u05DC\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4, \u05DC-branch \u05D0\u05D5 \u05DC-pull request \u05D0\u05D7\u05E8",
      switching: "\u05DE\u05D7\u05DC\u05D9\u05E4\u05D9\u05DD\u2026",
      popoverLabel: "\u05D4\u05D7\u05DC\u05E4\u05EA repo, \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4, branch \u05D0\u05D5 PR",
      inputPlaceholder: "\u05D4\u05D3\u05D1\u05E7\u05EA URL \u05E9\u05DC PR, branch, base...head \u05D0\u05D5 \u05E0\u05EA\u05D9\u05D1 \u05DC\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4",
      load: "\u05D8\u05E2\u05D9\u05E0\u05D4",
      previewHint: "{badge}: {detail}",
      folderBadge: "\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4"
    },
    sync: {
      liveTitle: "\u05E1\u05E0\u05DB\u05E8\u05D5\u05DF \u05D7\u05D9 \u05E4\u05E2\u05D9\u05DC \u2014 \u05DC\u05D7\u05D9\u05E6\u05D4 \u05DE\u05E8\u05E2\u05E0\u05E0\u05EA \u05D0\u05EA \u05EA\u05DE\u05D5\u05E0\u05EA \u05D4\u05DE\u05E6\u05D1",
      refresh: "\u05E8\u05E2\u05E0\u05D5\u05DF \u05EA\u05DE\u05D5\u05E0\u05EA \u05D4\u05DE\u05E6\u05D1"
    },
    settings: {
      title: "\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA \u05D5\u05E1\u05E4\u05E7\u05D9 AI",
      ariaLabel: "\u05E4\u05EA\u05D9\u05D7\u05EA \u05D4\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA"
    },
    pr: {
      open: "\u05E4\u05EA\u05D9\u05D7\u05EA \u05D4-PR",
      merge: "\u05DE\u05D9\u05D6\u05D5\u05D2 \u05D4-PR",
      mergeMethods: {
        squash: "Squash",
        merge: "Merge",
        rebase: "Rebase"
      },
      confirmMerge: "\u05D0\u05D9\u05E9\u05D5\u05E8 \u05D4-merge",
      merging: "\u05DE\u05D1\u05E6\u05E2\u05D9\u05DD merge\u2026"
    },
    tabs: {
      prs: "PR-\u05D9\u05DD ({count})",
      branches: "branch-\u05D9\u05DD ({count})",
      working: "\u05DE\u05E7\u05D5\u05DE\u05D9",
      recent: "\u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD ({count})"
    },
    local: {
      workingTree: "\u05E2\u05E5 \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05E9\u05DC {repo}",
      reloadFolder: "\u05D8\u05E2\u05D9\u05E0\u05D4 \u05DE\u05D7\u05D3\u05E9 \u05E9\u05DC {repo}",
      pathLabel: "\u05E0\u05EA\u05D9\u05D1 \u05DC-repo \u05D0\u05D5 \u05DC\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4",
      pathPlaceholder: "C:\\code\\my-app \u05D0\u05D5 ~/code/my-app",
      open: "\u05E4\u05EA\u05D9\u05D7\u05D4",
      browse: "\u05E2\u05D9\u05D5\u05DF\u2026",
      hint: "\u05DB\u05DC \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05DE\u05EA\u05D0\u05D9\u05DE\u05D4. \u05D1-repo \u05E9\u05DC git \u05E8\u05D5\u05D0\u05D9\u05DD \u05D2\u05DD \u05D0\u05EA \u05D4-branch-\u05D9\u05DD, \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D5\u05D4-PR-\u05D9\u05DD.",
      recentTitle: "\u05EA\u05D9\u05E7\u05D9\u05D5\u05EA \u05DE\u05E7\u05D5\u05DE\u05D9\u05D5\u05EA \u05D0\u05D7\u05E8\u05D5\u05E0\u05D5\u05EA"
    },
    browser: {
      label: "\u05D1\u05D7\u05D9\u05E8\u05EA \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4",
      up: "\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05D0\u05D7\u05EA \u05DC\u05DE\u05E2\u05DC\u05D4",
      home: "\u05EA\u05D9\u05E7\u05D9\u05D9\u05EA \u05D4\u05D1\u05D9\u05EA",
      openThis: "\u05E4\u05EA\u05D9\u05D7\u05EA \u05D4\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05D4\u05D6\u05D5",
      gitTag: "git",
      empty: "\u05D0\u05D9\u05DF \u05DB\u05D0\u05DF \u05EA\u05D9\u05E7\u05D9\u05D5\u05EA.",
      loading: "\u05D8\u05D5\u05E2\u05E0\u05D9\u05DD\u2026",
      close: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05E2\u05D9\u05D5\u05DF \u05D1\u05EA\u05D9\u05E7\u05D9\u05D5\u05EA"
    },
    recent: {
      empty: "\u05E2\u05D5\u05D3 \u05DC\u05D0 \u05E0\u05E4\u05EA\u05D7 \u05DB\u05DC\u05D5\u05DD. repo-\u05D9\u05DD, \u05EA\u05D9\u05E7\u05D9\u05D5\u05EA, branch-\u05D9\u05DD \u05D5-PR-\u05D9\u05DD \u05E9\u05EA\u05E4\u05EA\u05D7\u05D5 \u05D9\u05D5\u05E4\u05D9\u05E2\u05D5 \u05DB\u05D0\u05DF.",
      folderTag: "\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4"
    },
    staleBuild: "MoleCode \u05E2\u05D5\u05D3\u05DB\u05DF, \u05D0\u05D1\u05DC \u05D4\u05D7\u05DC\u05D5\u05DF \u05D4\u05D6\u05D4 \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05E8\u05D9\u05E5 \u05D0\u05EA \u05D4\u05D2\u05E8\u05E1\u05D4 \u05D4\u05E7\u05D5\u05D3\u05DE\u05EA. \u05DB\u05D3\u05D9 \u05DC\u05E1\u05D9\u05D9\u05DD \u05D0\u05EA \u05D4\u05E2\u05D3\u05DB\u05D5\u05DF \u05E6\u05E8\u05D9\u05DA \u05DC\u05E1\u05D2\u05D5\u05E8 \u05D0\u05D5\u05EA\u05D5 \u05D5\u05DC\u05E4\u05EA\u05D5\u05D7 \u05E9\u05D5\u05D1.",
    prList: {
      empty: "\u05D0\u05D9\u05DF PR-\u05D9\u05DD \u05E4\u05EA\u05D5\u05D7\u05D9\u05DD \u2014 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D3\u05D1\u05D9\u05E7 \u05DC\u05DE\u05E2\u05DC\u05D4 URL \u05E9\u05DC \u05DB\u05DC PR."
    },
    branches: {
      comparingAgainst: "\u05D4\u05E9\u05D5\u05D5\u05D0\u05D4 \u05DE\u05D5\u05DC {base}",
      clearBase: "\u05E0\u05D9\u05E7\u05D5\u05D9 \u05D4-base",
      compareAgainst: "\u05D4\u05E9\u05D5\u05D5\u05D0\u05D4 \u05DE\u05D5\u05DC {base}\u2026",
      filterPlaceholder: "\u05E1\u05D9\u05E0\u05D5\u05DF branch-\u05D9\u05DD\u2026",
      empty: "\u05D0\u05D9\u05DF branch-\u05D9\u05DD \u05EA\u05D5\u05D0\u05DE\u05D9\u05DD.",
      head: "head"
    }
  },
  targets: {
    loading: {
      title: "\u05E4\u05D5\u05EA\u05D7\u05D9\u05DD \u05D0\u05EA {target}",
      phases: {
        resolving: "\u05DE\u05D0\u05EA\u05E8\u05D9\u05DD \u05D0\u05EA \u05D4\u05DE\u05D0\u05D2\u05E8",
        reading: "\u05E7\u05D5\u05E8\u05D0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E7\u05D1\u05E6\u05D9\u05DD",
        comparing: "\u05D1\u05D5\u05D3\u05E7\u05D9\u05DD \u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4",
        analysing: "\u05DE\u05D1\u05D9\u05E0\u05D9\u05DD \u05D0\u05D9\u05DA \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05DE\u05EA\u05D7\u05D1\u05E8\u05D9\u05DD",
        drawing: "\u05DE\u05E6\u05D9\u05D9\u05E8\u05D9\u05DD \u05D0\u05EA \u05D4\u05DE\u05E4\u05D4"
      }
    },
    errors: {
      pathNotFound: "\u05DC\u05D0 \u05DE\u05E6\u05D0\u05E0\u05D5 \u05D0\u05EA {path}. \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05D4\u05E0\u05EA\u05D9\u05D1 \u05D5\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1.",
      notADirectory: "{path} \u05D4\u05D5\u05D0 \u05E7\u05D5\u05D1\u05E5. \u05E6\u05E8\u05D9\u05DA \u05DC\u05D1\u05D7\u05D5\u05E8 \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4.",
      notGitRepository: "{path} \u05D4\u05D9\u05D0 \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05E8\u05D2\u05D9\u05DC\u05D4, \u05D5\u05DC\u05DB\u05DF \u05D0\u05D9\u05DF \u05D1\u05D4 branch-\u05D9\u05DD, \u05D4\u05E9\u05D5\u05D5\u05D0\u05D5\u05EA \u05D0\u05D5 pull request-\u05D9\u05DD.",
      notReadable: "\u05DC-MoleCode \u05D0\u05D9\u05DF \u05D4\u05E8\u05E9\u05D0\u05D4 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D0\u05EA {path}.",
      emptyTarget: "\u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05D1-{path} \u05E7\u05D5\u05D3 \u05E9-MoleCode \u05D9\u05D5\u05D3\u05E2 \u05DC\u05E7\u05E8\u05D5\u05D0. \u05D4\u05DE\u05E4\u05D4 \u05D4\u05E0\u05D5\u05DB\u05D7\u05D9\u05EA \u05E0\u05E9\u05D0\u05E8\u05EA."
    }
  },
  workingLine: {
    count: "{done} \u05DE\u05EA\u05D5\u05DA {total}",
    countOpen: "{done} \u05E2\u05D3 \u05E2\u05DB\u05E9\u05D9\u05D5",
    remaining: "\u05E2\u05D5\u05D3 \u05DB-{seconds} \u05E9\u05E0\u05D9\u05D5\u05EA",
    remainingMinutes: "\u05E2\u05D5\u05D3 \u05DB-{minutes} \u05D3\u05E7\u05D5\u05EA",
    retry: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1",
    stop: "\u05DC\u05E2\u05E6\u05D5\u05E8",
    dismiss: "\u05E1\u05D2\u05D9\u05E8\u05D4"
  },
  composer: {
    placeholders: {
      ask: {
        long: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05D9\u05DA \u05D6\u05E8\u05D9\u05DE\u05D4 \u05E2\u05D5\u05D1\u05D3\u05EA, \u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4 \u05D0\u05D5 \u05D0\u05D9\u05E4\u05D4 \u05D9\u05D5\u05E9\u05D1 \u05DB\u05DC\u05DC\u2026",
        medium: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05D9\u05DA \u05D6\u05E8\u05D9\u05DE\u05D4 \u05E2\u05D5\u05D1\u05D3\u05EA \u05D0\u05D5 \u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4\u2026",
        short: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05DB\u05DC \u05D6\u05E8\u05D9\u05DE\u05D4\u2026",
        minimal: "\u05E9\u05D0\u05DC\u05D4\u2026"
      },
      change: {
        long: "\u05D0\u05D9\u05DA \u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5 \u05E6\u05E8\u05D9\u05DB\u05D4 \u05DC\u05D4\u05E9\u05EA\u05E0\u05D5\u05EA? \u05DC\u05DE\u05E9\u05DC \u05DC\u05E4\u05E6\u05DC \u05E9\u05DB\u05D1\u05D4 \u05D0\u05D5 \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05E9\u05DB\u05D1\u05D4 \u05D7\u05D3\u05E9\u05D4\u2026",
        medium: "\u05D0\u05D9\u05DA \u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5 \u05E6\u05E8\u05D9\u05DB\u05D4 \u05DC\u05D4\u05E9\u05EA\u05E0\u05D5\u05EA\u2026",
        short: "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u2026",
        minimal: "\u05EA\u05D9\u05D0\u05D5\u05E8\u2026"
      },
      scopedAsk: {
        long: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05DB\u05DC \u05D3\u05D1\u05E8 \u05E2\u05DC \u05D6\u05D4 \u2014 \u05D0\u05D9\u05DA \u05D6\u05D4 \u05E2\u05D5\u05D1\u05D3, \u05DE\u05D4 \u05D9\u05D9\u05E9\u05D1\u05E8 \u05D0\u05DD \u05D9\u05E9\u05EA\u05E0\u05D4\u2026",
        medium: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05DB\u05DC \u05D3\u05D1\u05E8 \u05E2\u05DC \u05D6\u05D4\u2026",
        short: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05D6\u05D4\u2026",
        minimal: "\u05E9\u05D0\u05DC\u05D4\u2026"
      },
      scopedChange: {
        long: "\u05D0\u05D9\u05DA \u05D6\u05D4 \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05E9\u05EA\u05E0\u05D5\u05EA? \u05DC\u05DE\u05E9\u05DC \u05DC\u05E4\u05E6\u05DC \u05DC\u05E9\u05E0\u05D9\u05D9\u05DD \u05D5\u05DC\u05E9\u05DE\u05D5\u05E8 \u05E2\u05DC \u05D4-API\u2026",
        medium: "\u05D0\u05D9\u05DA \u05D6\u05D4 \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05E9\u05EA\u05E0\u05D5\u05EA\u2026",
        short: "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u2026",
        minimal: "\u05EA\u05D9\u05D0\u05D5\u05E8\u2026"
      }
    },
    modes: {
      ask: "\u05E9\u05D0\u05DC\u05D4",
      askTitle: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05E9\u05D0\u05DC\u05D4",
      build: "\u05E9\u05D9\u05E0\u05D5\u05D9",
      buildTitle: "\u05DC\u05EA\u05D0\u05E8 \u05E9\u05D9\u05E0\u05D5\u05D9 \u05D1\u05E2\u05D9\u05E6\u05D5\u05D1 \u05D5\u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D5\u05EA\u05D5 \u05DE\u05E6\u05D5\u05D9\u05E8 \u05E2\u05DC \u05D4\u05DE\u05E4\u05D4 \u05DC\u05E4\u05E0\u05D9 \u05E9\u05D1\u05D5\u05E0\u05D9\u05DD"
    },
    scope: {
      clear: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05E2\u05DC \u05DB\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D1\u05DE\u05E7\u05D5\u05DD \u05E2\u05DC \u05D4\u05E4\u05E8\u05D9\u05D8 \u05D4\u05D6\u05D4",
      thisLevel: "\u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5",
      thisLevelHint: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E0\u05D5\u05D2\u05E2 \u05DC\u05DB\u05DC \u05D4\u05E8\u05DE\u05D4 \u05E9\u05E2\u05DC \u05D4\u05DE\u05E1\u05DA. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05E9\u05DB\u05D1\u05D4 \u05D0\u05D5 \u05E7\u05E8\u05D9\u05D0\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05DB\u05D5\u05D5\u05DF \u05D0\u05DC\u05D9\u05D4.",
      pointed: "{label}",
      clearPoint: "\u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA \u05DB\u05DC \u05D4\u05E8\u05DE\u05D4 \u05D1\u05DE\u05E7\u05D5\u05DD"
    },
    input: {
      askAboutScope: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC {label}",
      changeScope: "\u05D0\u05D9\u05DA \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA {label}",
      askAboutSystem: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
      describeChange: "\u05D0\u05D9\u05DA \u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5 \u05E6\u05E8\u05D9\u05DB\u05D4 \u05DC\u05D4\u05E9\u05EA\u05E0\u05D5\u05EA"
    },
    submit: {
      draft: "\u05E9\u05E8\u05D8\u05D5\u05D8 \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9",
      updateDraft: "\u05E2\u05D3\u05DB\u05D5\u05DF \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4",
      drafting: "\u05DE\u05E9\u05E8\u05D8\u05D8\u05D9\u05DD\u2026",
      stop: "\u05E2\u05E6\u05D9\u05E8\u05D4",
      stopHint: "\u05DC\u05E2\u05E6\u05D5\u05E8 \u05D0\u05EA \u05E9\u05E8\u05D8\u05D5\u05D8 \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4"
    },
    answer: {
      region: "\u05EA\u05E9\u05D5\u05D1\u05D4",
      dismiss: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05EA\u05E9\u05D5\u05D1\u05D4",
      dismissHint: "\u05E1\u05D2\u05D9\u05E8\u05D4 (Esc)",
      via: "\u05D3\u05E8\u05DA {provider}",
      fromTheMap: "\u05E0\u05DB\u05EA\u05D1 \u05DE\u05D4\u05DE\u05E4\u05D4, \u05D1\u05DC\u05D9 AI",
      about: "\u05D1\u05E0\u05D5\u05E9\u05D0: {label}",
      focusedFlow: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D1\u05DE\u05D5\u05E7\u05D3: {title}",
      thinking: "\u05D7\u05D5\u05E9\u05D1 \u05E2\u05DC \u05D4\u05E9\u05D0\u05DC\u05D4 \u05E9\u05DC\u05DA",
      stages: {
        sending: "\u05E9\u05D5\u05DC\u05D7 \u05D0\u05EA \u05D4\u05E9\u05D0\u05DC\u05D4",
        map: "\u05E7\u05D5\u05E8\u05D0 \u05DE\u05D4 \u05D4\u05DE\u05E4\u05D4 \u05D9\u05D5\u05D3\u05E2\u05EA",
        mapAbout: "\u05E7\u05D5\u05E8\u05D0 \u05DE\u05D4 \u05D4\u05DE\u05E4\u05D4 \u05D9\u05D5\u05D3\u05E2\u05EA \u05E2\u05DC {label}",
        asking: "\u05E9\u05D5\u05D0\u05DC \u05D0\u05EA {provider}",
        fallback: "\u05E2\u05D5\u05E0\u05D4 \u05DE\u05DE\u05D4 \u05E9\u05D4\u05DE\u05E4\u05D4 \u05D9\u05D5\u05D3\u05E2\u05EA"
      },
      ready: "\u05D4\u05EA\u05E9\u05D5\u05D1\u05D4 \u05DE\u05D5\u05DB\u05E0\u05D4",
      noAnswer: "\u05D4\u05E4\u05E2\u05DD \u05DC\u05D0 \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05EA\u05E9\u05D5\u05D1\u05D4",
      failures: {
        offline: "\u05D0\u05D9\u05DF \u05D7\u05D9\u05D1\u05D5\u05E8 \u05DC-MoleCode. \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05E9\u05D4\u05D5\u05D0 \u05E2\u05D3\u05D9\u05D9\u05DF \u05E4\u05D5\u05E2\u05DC \u05D5\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1.",
        server: "\u05DE\u05E9\u05D4\u05D5 \u05D4\u05E9\u05EA\u05D1\u05E9 \u05D1\u05D6\u05DE\u05DF \u05D4\u05DB\u05EA\u05D9\u05D1\u05D4 \u05E9\u05DC \u05D4\u05EA\u05E9\u05D5\u05D1\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1.",
        moved: "MoleCode \u05E7\u05E8\u05D0 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05DE\u05D7\u05D3\u05E9 \u05D1\u05D6\u05DE\u05DF \u05D4\u05E9\u05D0\u05DC\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05E9\u05D5\u05D1 \u05DB\u05D3\u05D9 \u05DC\u05E7\u05D1\u05DC \u05EA\u05E9\u05D5\u05D1\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E4\u05D4 \u05E9\u05DE\u05D5\u05E6\u05D2\u05EA \u05E2\u05DB\u05E9\u05D9\u05D5.",
        gone: "\u05DE\u05D4 \u05E9\u05E9\u05D0\u05DC\u05EA \u05E2\u05DC\u05D9\u05D5 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05D1\u05DE\u05E4\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05D0\u05D5\u05EA\u05D5 \u05E9\u05D5\u05D1 \u05D1\u05DE\u05E4\u05D4 \u05E9\u05DE\u05D5\u05E6\u05D2\u05EA \u05E2\u05DB\u05E9\u05D9\u05D5 \u05D5\u05D0\u05D6 \u05DC\u05E9\u05D0\u05D5\u05DC."
      },
      stopped: "\u05E0\u05E2\u05E6\u05E8",
      stoppedHint: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05E9\u05D5\u05D1 \u05DE\u05EA\u05D9 \u05E9\u05E8\u05D5\u05E6\u05D9\u05DD",
      showLayer: "\u05D4\u05E6\u05D2\u05EA {name} \u05D1\u05DE\u05E4\u05D4",
      openModule: "\u05E4\u05EA\u05D9\u05D7\u05EA {name}"
    }
  },
  contextCard: {
    kinds: {
      layer: "\u05E9\u05DB\u05D1\u05D4",
      flow: "\u05D6\u05E8\u05D9\u05DE\u05D4",
      step: "\u05E9\u05DC\u05D1 {number}",
      rule: "\u05DB\u05DC\u05DC",
      area: "\u05D0\u05D6\u05D5\u05E8",
      subflow: "\u05EA\u05EA-\u05D6\u05E8\u05D9\u05DE\u05D4",
      file: "\u05E7\u05D5\u05D1\u05E5",
      method: "\u05DE\u05EA\u05D5\u05D3\u05D4",
      handoff: "\u05D4\u05E2\u05D1\u05E8\u05D4",
      call: "\u05E7\u05E8\u05D9\u05D0\u05D4",
      suggestion: "\u05D4\u05E6\u05E2\u05D4",
      systemFlow: "\u05D0\u05D9\u05DA \u05D1\u05E7\u05E9\u05D4 \u05E2\u05D5\u05D1\u05E8\u05EA \u05D1\u05DE\u05E2\u05E8\u05DB\u05EA"
    },
    systemFlow: {
      sentence: plural({ one: "\u05E9\u05DC\u05D1 \u05D0\u05D7\u05D3 \u05DE\u05D4\u05D4\u05EA\u05D7\u05DC\u05D4 \u05D5\u05E2\u05D3 \u05D4\u05E1\u05D5\u05E3, \u05DB\u05E4\u05D9 \u05E9\u05D4\u05D5\u05D0 \u05D1\u05E7\u05D5\u05D3.", two: "\u05E9\u05E0\u05D9 \u05E9\u05DC\u05D1\u05D9\u05DD \u05DE\u05D4\u05D4\u05EA\u05D7\u05DC\u05D4 \u05D5\u05E2\u05D3 \u05D4\u05E1\u05D5\u05E3, \u05DB\u05DC \u05D0\u05D7\u05D3 \u05DB\u05E4\u05D9 \u05E9\u05D4\u05D5\u05D0 \u05D1\u05E7\u05D5\u05D3.", other: "{count} \u05E9\u05DC\u05D1\u05D9\u05DD \u05DE\u05D4\u05D4\u05EA\u05D7\u05DC\u05D4 \u05D5\u05E2\u05D3 \u05D4\u05E1\u05D5\u05E3, \u05DB\u05DC \u05D0\u05D7\u05D3 \u05DB\u05E4\u05D9 \u05E9\u05D4\u05D5\u05D0 \u05D1\u05E7\u05D5\u05D3." }),
      steps: "\u05E9\u05DC\u05D1 \u05D0\u05D7\u05E8 \u05E9\u05DC\u05D1",
      stepTitle: "\u05E9\u05DC\u05D1 {number}: {from} \u05D0\u05DC {to}",
      code: "\u05D4\u05E7\u05D5\u05D3 \u05E9\u05E2\u05D5\u05E9\u05D4 \u05D0\u05EA \u05D6\u05D4",
      previous: "\u05D4\u05E9\u05DC\u05D1 \u05D4\u05E7\u05D5\u05D3\u05DD",
      next: "\u05D4\u05E9\u05DC\u05D1 \u05D4\u05D1\u05D0"
    },
    systemNode: {
      actor: "\u05DE\u05EA\u05D7\u05D9\u05DC \u05E2\u05D1\u05D5\u05D3\u05D4 \u05D1\u05DE\u05E2\u05E8\u05DB\u05EA.",
      store: "\u05D4\u05DE\u05E7\u05D5\u05DD \u05E9\u05D1\u05D5 \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05E9\u05D5\u05DE\u05E8\u05EA \u05DE\u05D9\u05D3\u05E2.",
      external: "\u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05D7\u05D5\u05E5 \u05DC\u05E7\u05D5\u05D3 \u05D4\u05D6\u05D4 \u05E9\u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05E4\u05D5\u05E0\u05D4 \u05D0\u05DC\u05D9\u05D5.",
      usedBy: "\u05D4\u05E7\u05D5\u05D3 \u05E9\u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1\u05D5"
    },
    layer: {
      modulesChanged: plural({
        one: "\u05DE\u05D5\u05D3\u05D5\u05DC \u05D0\u05D7\u05D3 \u05D4\u05E9\u05EA\u05E0\u05D4 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5.",
        two: "\u05E9\u05E0\u05D9 \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05D4\u05E9\u05EA\u05E0\u05D5 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5.",
        other: "{count} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05D4\u05E9\u05EA\u05E0\u05D5 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5."
      })
    },
    rule: {
      checkedIn: "\u05E0\u05D1\u05D3\u05E7 \u05D1-{step} \u05DC\u05E4\u05E0\u05D9 \u05E9\u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05DE\u05DE\u05E9\u05D9\u05DB\u05D4.",
      changed: {
        added: "\u05D4\u05DB\u05DC\u05DC \u05D4\u05D6\u05D4 \u05E0\u05D5\u05E1\u05E3 \u05D1\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4.",
        modified: "\u05D4\u05DB\u05DC\u05DC \u05D4\u05D6\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4 \u05D1\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4.",
        removed: "\u05D4\u05DB\u05DC\u05DC \u05D4\u05D6\u05D4 \u05D4\u05D5\u05E1\u05E8 \u05D1\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4."
      }
    },
    call: {
      sentence: "\u05DB\u05D0\u05DF \u05E9\u05DB\u05D1\u05D4 \u05D0\u05D7\u05EA \u05E0\u05E2\u05D6\u05E8\u05EA \u05D1\u05E9\u05E0\u05D9\u05D9\u05D4.",
      which: "\u05D0\u05D9\u05D6\u05D5 \u05E7\u05E8\u05D9\u05D0\u05D4"
    },
    handoff: {
      title: "\u05D4\u05E2\u05D1\u05E8\u05D4",
      sentence: "\u05D4\u05DE\u05E7\u05D5\u05DD \u05E9\u05D1\u05D5 \u05D7\u05DC\u05E7 \u05D0\u05D7\u05D3 \u05DE\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05DC\u05D7\u05DC\u05E7 \u05D4\u05D1\u05D0."
    },
    card: {
      ariaLabel: "{kind}: {title}",
      close: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1"
    },
    sections: {
      uses: "\u05DE\u05E9\u05EA\u05DE\u05E9\u05EA \u05D1-",
      usedBy: "\u05DE\u05E9\u05DE\u05E9\u05EA \u05D0\u05EA",
      whatChanged: "\u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4",
      why: "\u05DC\u05DE\u05D4",
      couldBeBetter: "\u05DE\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E4\u05E8"
    },
    explanation: {
      howItWorks: "\u05D0\u05D9\u05DA \u05D4\u05D9\u05D0 \u05E2\u05D5\u05D1\u05D3\u05EA",
      owns: "\u05E2\u05DC \u05DE\u05D4 \u05D4\u05D9\u05D0 \u05D0\u05D7\u05E8\u05D0\u05D9\u05EA",
      avoids: "\u05DE\u05D4 \u05D4\u05D9\u05D0 \u05DE\u05E9\u05D0\u05D9\u05E8\u05D4 \u05DC\u05D0\u05D7\u05E8\u05D9\u05DD",
      parts: "\u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC\u05D4",
      notes: "\u05DB\u05D3\u05D0\u05D9 \u05DC\u05D3\u05E2\u05EA",
      writing: "\u05DB\u05D5\u05EA\u05D1 \u05D4\u05E1\u05D1\u05E8 \u05DE\u05DC\u05D0 \u05D9\u05D5\u05EA\u05E8",
      writingPhase: plural({
        one: "\u05E7\u05D5\u05E8\u05D0 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05E9\u05DC \u05D4\u05DE\u05D5\u05D3\u05D5\u05DC \u05E9\u05DC\u05D4",
        two: "\u05E7\u05D5\u05E8\u05D0 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05E9\u05DC \u05E9\u05E0\u05D9 \u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05DC\u05D4",
        other: "\u05E7\u05D5\u05E8\u05D0 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05E9\u05DC {count} \u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05DC\u05D4"
      }),
      waitingTurn: "\u05DE\u05DE\u05EA\u05D9\u05DF \u05DC\u05EA\u05D5\u05E8\u05D5: \u05E7\u05D5\u05D3\u05DD \u05E7\u05E8\u05D9\u05D0\u05EA \u05D4\u05DE\u05E4\u05D4 \u05E2\u05E6\u05DE\u05D4 \u05D0\u05D5 \u05D4\u05E1\u05D1\u05E8 \u05D0\u05D7\u05E8",
      shortNoAi: "\u05D2\u05E8\u05E1\u05D4 \u05E7\u05E6\u05E8\u05D4: \u05D0\u05D9\u05DF AI \u05DE\u05D5\u05D2\u05D3\u05E8, \u05D0\u05D6 \u05D6\u05D4 \u05DE\u05D4 \u05E9\u05D4\u05DE\u05E4\u05D4 \u05E2\u05E6\u05DE\u05D4 \u05D9\u05D5\u05D3\u05E2\u05EA.",
      shortFailed: "\u05D2\u05E8\u05E1\u05D4 \u05E7\u05E6\u05E8\u05D4: \u05D4-AI \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D9\u05D7 \u05DC\u05DB\u05EA\u05D5\u05D1 \u05D4\u05E1\u05D1\u05E8 \u05DE\u05DC\u05D0 \u05D9\u05D5\u05EA\u05E8 \u05D4\u05E4\u05E2\u05DD.",
      retry: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1",
      openPart: "\u05DC\u05D4\u05E6\u05D9\u05D2 \u05D0\u05EA {name} \u05D1\u05DE\u05E4\u05D4",
      openModule: "\u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05E9\u05DC {name}",
      moreParts: plural({ one: "\u05E2\u05D5\u05D3 \u05D7\u05DC\u05E7 \u05D0\u05D7\u05D3", two: "\u05E2\u05D5\u05D3 \u05E9\u05E0\u05D9 \u05D7\u05DC\u05E7\u05D9\u05DD", other: "\u05E2\u05D5\u05D3 {count} \u05D7\u05DC\u05E7\u05D9\u05DD" })
    },
    actions: {
      diveIn: "\u05DC\u05E6\u05DC\u05D5\u05DC \u05E4\u05E0\u05D9\u05DE\u05D4",
      nothingDeeper: "\u05D0\u05D9\u05DF \u05DB\u05D0\u05DF \u05E8\u05DE\u05D4 \u05E2\u05DE\u05D5\u05E7\u05D4 \u05D9\u05D5\u05EA\u05E8",
      viewCode: "\u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3",
      noSourceFile: "\u05D0\u05D9\u05DF \u05E7\u05D5\u05D1\u05E5 \u05DE\u05E7\u05D5\u05E8 \u05DC\u05E4\u05E8\u05D9\u05D8 \u05D4\u05D6\u05D4",
      ask: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05E2\u05DC \u05D6\u05D4",
      change: "\u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA \u05D6\u05D4",
      walk: "\u05E1\u05D9\u05D5\u05E8 \u05DE\u05D5\u05D3\u05E8\u05DA"
    }
  },
  worldMap: {
    triggerKinds: {
      http_route: "HTTP API",
      cli_command: "CLI",
      mcp_tool: "\u05DB\u05DC\u05D9 MCP",
      event_consumer: "\u05D6\u05E8\u05DD \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD",
      scheduled_job: "\u05DE\u05E9\u05D9\u05DE\u05D4 \u05DE\u05EA\u05D5\u05D6\u05DE\u05E0\u05EA",
      ui_action: "\u05E4\u05E2\u05D5\u05DC\u05EA \u05DE\u05E9\u05EA\u05DE\u05E9",
      orchestrator: "\u05EA\u05D4\u05DC\u05D9\u05DA \u05E2\u05D1\u05D5\u05D3\u05D4"
    },
    decisionKinds: {
      guard: "\u05EA\u05E0\u05D0\u05D9 \u05DE\u05E7\u05D3\u05D9\u05DD",
      branch: "\u05D4\u05E1\u05EA\u05E2\u05E4\u05D5\u05EA",
      retry: "\u05E0\u05D9\u05E1\u05D9\u05D5\u05DF \u05D7\u05D5\u05D6\u05E8",
      loop: "\u05DC\u05D5\u05DC\u05D0\u05D4",
      try_catch: "Try/Catch",
      throw: "\u05D7\u05E8\u05D9\u05D2\u05D4"
    },
    diffBadges: {
      added: "+ \u05E0\u05D5\u05E1\u05E3",
      modified: "~ \u05E9\u05D5\u05E0\u05D4",
      removed: "- \u05D4\u05D5\u05E1\u05E8"
    },
    edges: {
      via: "\u05D3\u05E8\u05DA {iface}",
      labelVia: "{label} \xB7 \u05D3\u05E8\u05DA {iface}",
      layerBypass: "\u05E2\u05E7\u05D9\u05E4\u05EA \u05E9\u05DB\u05D1\u05D4",
      directLayerBypass: "\u05E2\u05E7\u05D9\u05E4\u05EA \u05E9\u05DB\u05D1\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4",
      serviceContract: "\u05D7\u05D5\u05D6\u05D4 \u05E9\u05D9\u05E8\u05D5\u05EA",
      calls: plural({ one: "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D0\u05D7\u05EA", two: "\u05E9\u05EA\u05D9 \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA", other: "{count} \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA" }),
      labelWithCalls: plural({
        one: "{label} \xB7 \u05E7\u05E8\u05D9\u05D0\u05D4 \u05D0\u05D7\u05EA",
        two: "{label} \xB7 \u05E9\u05EA\u05D9 \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA",
        other: "{label} \xB7 {count} \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA"
      }),
      flowsTo: "\u05DE\u05DE\u05E9\u05D9\u05DA \u05D0\u05DC",
      continuesIn: "\u05D4\u05DE\u05E9\u05DA \u2190",
      flowBundle: plural({ one: "\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D7\u05EA \u2190", two: "\u05E9\u05EA\u05D9 \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u2190", other: "{count} \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u2190" }),
      stepHandoff: "{from} \u2190 {to}",
      stepHandoffSummary: "\u05E9\u05DC\u05D1 {fromOrder} ({fromTitle}) \u05DE\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05D8\u05D9\u05E4\u05D5\u05DC \u05DC\u05E9\u05DC\u05D1 {toOrder} ({toTitle})."
    },
    fallbackSubFlows: {
      core: "\u05D4\u05DC\u05D9\u05D1\u05D4 \u05E9\u05DC {stage}",
      collaborators: "\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05E0\u05DC\u05D5\u05D5\u05D9\u05DD \u05DC-{stage}",
      role: "\u05E9\u05E8\u05E9\u05E8\u05EA \u05E2\u05D9\u05D1\u05D5\u05D3"
    },
    omniboxPreview: {
      emptyBadge: "\u05D9\u05E2\u05D3",
      emptyDetail: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D3\u05D1\u05D9\u05E7 \u05DB\u05EA\u05D5\u05D1\u05EA PR \u05DE-GitHub \u05D0\u05D5 \u05DE-Azure DevOps, branch, base...head \u05D0\u05D5 \u05E0\u05EA\u05D9\u05D1",
      githubPr: "GitHub PR #{number}",
      githubPrDetail: "{repo} \u05D1-{host}",
      azdoPr: "Azure DevOps PR #{number}",
      azdoPrDetail: "repo {repo}",
      compareRange: "\u05D8\u05D5\u05D5\u05D7 \u05D4\u05E9\u05D5\u05D5\u05D0\u05D4",
      branchDiff: "diff \u05D1\u05D9\u05DF branches",
      localRepo: "repo \u05D0\u05D5 \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD",
      branchRef: "Branch / Ref",
      rangeDetail: "{base} \u2190 {head}"
    },
    outline: {
      entryPoints: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4",
      background: "\u05D1\u05E8\u05E7\u05E2"
    },
    neighbours: {
      eyebrow: "\u05E9\u05DB\u05E0\u05D4",
      tooltip: "\u05DE\u05E2\u05D1\u05E8 \u05DC\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D4\u05E9\u05DB\u05E0\u05D4: {title}",
      ariaLabel: "\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05E9\u05DB\u05E0\u05D5\u05EA"
    },
    card: {
      variantPill: "\u21B2 {label}",
      stepCount: plural({ one: "\u05E9\u05DC\u05D1 \u05D0\u05D7\u05D3", two: "\u05E9\u05E0\u05D9 \u05E9\u05DC\u05D1\u05D9\u05DD", other: "{count} \u05E9\u05DC\u05D1\u05D9\u05DD" }),
      diveIntoSubFlow: "\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05EA\u05EA-\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4",
      diveIntoFlowSteps: "\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05E9\u05DC\u05D1\u05D9 \u05D4\u05D6\u05E8\u05D9\u05DE\u05D4",
      dive: "\u05DB\u05E0\u05D9\u05E1\u05D4",
      inferred: "\u05DE\u05E9\u05D5\u05E2\u05E8",
      whatChanged: "\u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4:",
      why: "\u05DC\u05DE\u05D4:",
      prLink: "PR #{number}",
      prLinkNoNumber: "\u05DC\u05E4\u05EA\u05D5\u05D7 PR"
    },
    step: {
      continuesIn: "\u05DE\u05DE\u05E9\u05D9\u05DA \u05D1-{title} \u2190",
      hideDesign: "\u05D4\u05E1\u05EA\u05E8\u05EA \u05D4\u05E2\u05D9\u05E6\u05D5\u05D1",
      rulesAndDesign: "\u05DB\u05DC\u05DC\u05D9\u05DD \u05D5\u05E2\u05D9\u05E6\u05D5\u05D1",
      code: "\u05E7\u05D5\u05D3",
      collaborators: "\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05E7\u05E9\u05D5\u05E8\u05D9\u05DD ({count})",
      rulesAndGuards: "\u05DB\u05DC\u05DC\u05D9\u05DD \u05D5\u05EA\u05E0\u05D0\u05D9\u05DD ({count})"
    },
    region: {
      youAreInside: "\u05E0\u05DE\u05E6\u05D0\u05D9\u05DD \u05D1\u05EA\u05D5\u05DA",
      collapse: "\u05DB\u05D9\u05D5\u05D5\u05E5",
      containedSubFlows: "\u05EA\u05EA-\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA ({count})",
      subFlowSteps: plural({ one: "\u05E9\u05DC\u05D1 \u05D0\u05D7\u05D3 \u2190", two: "\u05E9\u05E0\u05D9 \u05E9\u05DC\u05D1\u05D9\u05DD \u2190", other: "{count} \u05E9\u05DC\u05D1\u05D9\u05DD \u2190" })
    },
    coverage: {
      openCodeFor: "\u05DC\u05E4\u05EA\u05D5\u05D7 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05E9\u05DC {title}",
      moreUnreached: plural({
        one: "+ \u05DE\u05D5\u05D3\u05D5\u05DC \u05E0\u05D5\u05E1\u05E3 \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA",
        other: "+{count} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E0\u05D5\u05E1\u05E4\u05D9\u05DD \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA"
      })
    },
    hints: {
      zoomInToEnter: "\u05E2\u05D5\u05D3 \u05E7\u05E6\u05EA \u05D6\u05D5\u05DD \u05E4\u05E0\u05D9\u05DE\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D4\u05D9\u05DB\u05E0\u05E1 \u05D0\u05DC {title}",
      zoomInToInspect: "\u05E2\u05D5\u05D3 \u05E7\u05E6\u05EA \u05D6\u05D5\u05DD \u05E4\u05E0\u05D9\u05DE\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D1\u05D7\u05D5\u05DF \u05D0\u05EA {title}",
      zoomOutToGoUp: "\u05E2\u05D5\u05D3 \u05E7\u05E6\u05EA \u05D6\u05D5\u05DD \u05D4\u05D7\u05D5\u05E6\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D7\u05D6\u05D5\u05E8 \u05E8\u05DE\u05D4 \u05DC\u05DE\u05E2\u05DC\u05D4",
      zoomOutToJourney: "\u05E2\u05D5\u05D3 \u05E7\u05E6\u05EA \u05D6\u05D5\u05DD \u05D4\u05D7\u05D5\u05E6\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D7\u05D6\u05D5\u05E8 \u05DC\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D4\u05D6\u05D5"
    },
    zoom: {
      controlsAria: "\u05E4\u05E7\u05D3\u05D9 \u05D6\u05D5\u05DD \u05E9\u05DC \u05D4\u05DE\u05E4\u05D4",
      zoomOutAria: "\u05D6\u05D5\u05DD \u05D4\u05D7\u05D5\u05E6\u05D4",
      zoomOut: "\u05D6\u05D5\u05DD \u05D4\u05D7\u05D5\u05E6\u05D4",
      zoomInAria: "\u05D6\u05D5\u05DD \u05E4\u05E0\u05D9\u05DE\u05D4",
      zoomIn: "\u05D6\u05D5\u05DD \u05E4\u05E0\u05D9\u05DE\u05D4",
      fitMap: "\u05D4\u05EA\u05D0\u05DE\u05D4 \u05DC\u05DB\u05DC \u05D4\u05DE\u05E4\u05D4"
    },
    fallbackLayers: {
      newBadge: "+ \u05D7\u05D3\u05E9",
      changedBadge: plural({ one: "~ \u05E9\u05D9\u05E0\u05D5\u05D9 \u05D0\u05D7\u05D3", two: "~ \u05E9\u05E0\u05D9 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD", other: "~ {count} \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD" }),
      addedBadge: "+ \u05E0\u05D5\u05E1\u05E3",
      removedBadge: "\u2212 \u05D4\u05D5\u05E1\u05E8",
      modifiedBadge: "~ \u05E9\u05D5\u05E0\u05D4",
      plannedBadge: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF",
      behavioralUpdate: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05D1\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D4\u05D6\u05D5",
      change: {
        title: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1-branch \u05D0\u05D5 \u05D1-PR",
        subtitle: "\u05E9\u05DB\u05D1\u05EA diff \u05E9\u05E7\u05D5\u05E4\u05D4 \u05DE\u05E2\u05DC \u05DE\u05E4\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
        badge: "DIFF"
      },
      planned: {
        title: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD",
        subtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05E9\u05D9\u05E0\u05D5\u05D9 \u05E9\u05DE\u05DE\u05EA\u05D9\u05E0\u05D5\u05EA, \u05DE\u05E2\u05D5\u05D2\u05E0\u05D5\u05EA \u05DC\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05D4\u05D9\u05E2\u05D3",
        badge: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF"
      },
      improvements: {
        title: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD",
        subtitle: "\u05D4\u05DE\u05DC\u05E6\u05D5\u05EA \u05E2\u05DC \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05D1\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4, \u05E2\u05DC \u05D2\u05D1\u05D9 \u05D4\u05DE\u05E4\u05D4",
        badge: "\u05EA\u05D5\u05D1\u05E0\u05D4"
      },
      journeys: {
        title: "\u05E7\u05D9\u05E9\u05D5\u05E8\u05D9\u05DD \u05D1\u05D9\u05DF \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA",
        subtitle: "\u05D4\u05DE\u05E9\u05DB\u05D9\u05DD \u05DE\u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D6\u05E8\u05D9\u05DE\u05D4",
        badge: "\u05D4\u05DE\u05E9\u05DA"
      },
      externalServices: {
        title: "\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D9\u05DD",
        subtitle: "\u05DE\u05E1\u05D3\u05D9 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD, \u05EA\u05D5\u05E8\u05D9\u05DD \u05D5-APIs \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D9\u05DD",
        badge: "I/O"
      },
      coverage: {
        title: "\u05DB\u05D9\u05E1\u05D5\u05D9 \u05D5\u05E7\u05D5\u05D3 \u05DE\u05EA",
        subtitle: "\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC\u05D9\u05D4\u05DD",
        regionTitle: "\u05E7\u05D5\u05D3 \u05E9\u05D0\u05D5\u05DC\u05D9 \u05DE\u05EA ({count})",
        regionSubtitle: "{covered}/{total} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05DE\u05DB\u05D5\u05E1\u05D9\u05DD"
      },
      severity: {
        high: "\u2726 \u05D2\u05D1\u05D5\u05D4\u05D4",
        medium: "\u2726 \u05D1\u05D9\u05E0\u05D5\u05E0\u05D9\u05EA",
        opportunity: "\u2726 \u05D4\u05D6\u05D3\u05DE\u05E0\u05D5\u05EA"
      }
    }
  },
  microscope: {
    diffBadges: {
      added: "+ \u05D7\u05D3\u05E9",
      modified: "~ \u05E9\u05D5\u05E0\u05D4",
      removed: "- \u05D4\u05D5\u05E1\u05E8"
    },
    empty: {
      title: "\u05D0\u05D9\u05DF \u05E7\u05D5\u05D3 \u05DE\u05E7\u05D5\u05E8 \u05DC\u05D4\u05E6\u05D2\u05D4",
      body: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05E9\u05DC\u05D1 \u05D1\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D5 \u05E8\u05DB\u05D9\u05D1 \u05D1\u05DE\u05E2\u05E8\u05DB\u05EA \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05D4\u05DE\u05D3\u05D5\u05D9\u05E7."
    },
    stepsAria: "\u05E9\u05DC\u05D1\u05D9 \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2",
    logicPaneAria: "\u05DC\u05D5\u05D2\u05D9\u05E7\u05EA \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05D5\u05D4\u05D4\u05D7\u05DC\u05D8\u05D5\u05EA",
    codePaneAria: "\u05E7\u05D5\u05D3 \u05D4\u05DE\u05E7\u05D5\u05E8 \u05D5\u05D4-diff \u05DC\u05E4\u05D9 \u05DE\u05E1\u05E4\u05E8\u05D9 \u05D4\u05E9\u05D5\u05E8\u05D5\u05EA \u05D4\u05D0\u05DE\u05D9\u05EA\u05D9\u05D9\u05DD",
    riskHotspots: plural({ one: "\u05E0\u05E7\u05D5\u05D3\u05D4 \u05D7\u05DE\u05D4 \u05D0\u05D7\u05EA", two: "\u05E9\u05EA\u05D9 \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA", other: "{count} \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA" }),
    behavioralDelta: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D1\u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA:",
    collaboratorsAndIo: "\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05E7\u05E9\u05D5\u05E8\u05D9\u05DD \u05D5-I/O \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9",
    decisionBlocks: "\u05D1\u05D9\u05E6\u05D5\u05E2 \u05D5\u05D4\u05D7\u05DC\u05D8\u05D5\u05EA ({count})",
    linearExecution: "\u05D1\u05D9\u05E6\u05D5\u05E2 \u05DC\u05D9\u05E0\u05D9\u05D0\u05E8\u05D9 \u05D1\u05DC\u05D9 \u05D4\u05E1\u05EA\u05E2\u05E4\u05D5\u05D9\u05D5\u05EA. \u05DC\u05D7\u05D9\u05E6\u05D4 \u05E2\u05DC \u05E9\u05D5\u05E8\u05D4 \u05D1\u05E7\u05D5\u05D3 \u05DE\u05D3\u05D2\u05D9\u05E9\u05D4 \u05D0\u05D5\u05EA\u05D4.",
    linePill: "\u05E9\u05D5\u05E8\u05D4 {line}",
    dataContracts: "\u05D7\u05D5\u05D6\u05D9 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD ({count})",
    contractState: "\u05D4\u05DE\u05E6\u05D1 \u05E9\u05DC {name}",
    roleFallback: "{kind} \xB7 {layer}",
    askAi: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA \u05D4-AI \u05E2\u05DC \u05D4\u05DC\u05D5\u05D2\u05D9\u05E7\u05D4 \u05D4\u05D6\u05D5",
    steer: "\u05D1\u05E7\u05E9\u05EA \u05E9\u05D9\u05E0\u05D5\u05D9",
    unifiedDiff: "diff \u05DE\u05D0\u05D5\u05D7\u05D3",
    fullSource: "\u05E7\u05D5\u05D3 \u05DE\u05DC\u05D0",
    noCode: "\u05DC\u05D0 \u05E0\u05E9\u05DE\u05E8\u05D5 diff \u05D0\u05D5 \u05E7\u05D8\u05E2 \u05E7\u05D5\u05D3 \u05E2\u05D1\u05D5\u05E8 {file}."
  },
  codeSheet: {
    dialogAria: "\u05EA\u05E6\u05D5\u05D2\u05EA \u05E7\u05D5\u05D3 \u05D5-diff",
    closeAria: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05EA\u05E6\u05D5\u05D2\u05EA \u05D4\u05E7\u05D5\u05D3",
    stepCrumb: "\u05E9\u05DC\u05D1 {order}: {title}",
    executionCode: "\u05E7\u05D5\u05D3 \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2",
    allComponents: "\u05DB\u05DC \u05E8\u05DB\u05D9\u05D1\u05D9 \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
    codeAndDiff: "\u05E7\u05D5\u05D3 \u05D5-diff",
    crumbSeparator: "\u2039"
  },
  banners: {
    agentRun: {
      building: "\u05D1\u05D5\u05E0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9",
      prReadyNumbered: "PR #{number} \u05DE\u05D5\u05DB\u05DF",
      prReady: "\u05D4-PR \u05DE\u05D5\u05DB\u05DF",
      appliedLocally: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E0\u05DE\u05E6\u05D0 \u05D1\u05E2\u05D5\u05EA\u05E7 \u05D4\u05DE\u05E7\u05D5\u05DE\u05D9 \u05E9\u05DC\u05DA",
      savedOnBranch: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E0\u05E9\u05DE\u05E8 \u05D1-branch \u05D7\u05D3\u05E9",
      stopped: "\u05D4\u05D1\u05E0\u05D9\u05D9\u05D4 \u05E0\u05E2\u05E6\u05E8\u05D4",
      phases: {
        preparing: "\u05DE\u05DB\u05D9\u05E0\u05D9\u05DD \u05E2\u05D5\u05EA\u05E7 \u05E9\u05DC \u05D4\u05E7\u05D5\u05D3\u2026",
        changing: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05DE\u05E9\u05E0\u05D4 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3\u2026",
        checking: "\u05D1\u05D5\u05D3\u05E7\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD\u2026",
        publishing: "\u05E4\u05D5\u05EA\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4-PR\u2026"
      },
      failures: {
        nothingChanged: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05E1\u05D9\u05D9\u05DD \u05D1\u05DC\u05D9 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05E3 \u05E9\u05D5\u05E8\u05EA \u05E7\u05D5\u05D3.",
        agent: "\u05E1\u05D5\u05DB\u05DF \u05D4\u05E7\u05D5\u05D3 \u05E0\u05E2\u05E6\u05E8 \u05DC\u05E4\u05E0\u05D9 \u05E9\u05E1\u05D9\u05D9\u05DD.",
        git: "MoleCode \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D9\u05D7 \u05DC\u05D4\u05DB\u05D9\u05DF \u05D0\u05D5 \u05DC\u05E9\u05DE\u05D5\u05E8 \u05D0\u05EA \u05D4\u05E2\u05D5\u05EA\u05E7 \u05E9\u05DC \u05D4\u05E7\u05D5\u05D3.",
        draft: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05DE\u05EA\u05D0\u05D9\u05DE\u05D4 \u05DC\u05DE\u05E4\u05D4.",
        destination: "\u05D0\u05D9\u05DF \u05D1\u05DE\u05D0\u05D2\u05E8 \u05E9\u05DC\u05DA branch \u05E9\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05D0\u05DC\u05D9\u05D5 pull request.",
        prNotOpened: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E0\u05E9\u05DE\u05E8 \u05D1-branch \u05D7\u05D3\u05E9, \u05D0\u05D1\u05DC \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05D0\u05EA \u05D4-pull request. \u05D1\u05E4\u05E8\u05D8\u05D9\u05DD \u05DB\u05EA\u05D5\u05D1 \u05DC\u05DE\u05D4.",
        prMoved: "\u05D4-pull request \u05E7\u05D9\u05D1\u05DC commits \u05D7\u05D3\u05E9\u05D9\u05DD \u05D0\u05D7\u05E8\u05D9 \u05E9\u05D1\u05D3\u05E7\u05EA \u05D0\u05EA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4, \u05D5\u05DC\u05DB\u05DF \u05DC\u05D0 \u05E0\u05D1\u05E0\u05D4 \u05DB\u05DC\u05D5\u05DD. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05D0\u05EA \u05D4-pull request \u05E9\u05D5\u05D1 \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D5\u05EA\u05DD, \u05DC\u05E2\u05D1\u05D5\u05E8 \u05E2\u05DC \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D5\u05D0\u05D6 \u05DC\u05D1\u05E0\u05D5\u05EA.",
        prUnverified: "MoleCode \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D9\u05D7 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05D4-commit \u05D4\u05D0\u05D7\u05E8\u05D5\u05DF \u05E9\u05DC \u05D4-pull request, \u05D5\u05DC\u05DB\u05DF \u05DC\u05D0 \u05E0\u05D1\u05E0\u05D4 \u05DB\u05DC\u05D5\u05DD. \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05D4\u05D7\u05D9\u05D1\u05D5\u05E8 \u05DC\u05DE\u05D0\u05D2\u05E8 \u05D5\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1. pull request \u05DE-fork \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05E8\u05E7 \u05D1-GitHub.",
        outOfScope: plural({ one: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05E9\u05D9\u05E0\u05D4 \u05D0\u05EA {parts}, \u05E9\u05D4\u05E9\u05D0\u05E8\u05EA\u05DD \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4, \u05D5\u05DC\u05DB\u05DF \u05E9\u05D5\u05DD \u05D3\u05D1\u05E8 \u05DC\u05D0 \u05E4\u05D5\u05E8\u05E1\u05DD. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA \u05D4\u05D7\u05DC\u05E7 \u05D4\u05D6\u05D4 \u05D1'\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC', \u05D0\u05D5 \u05DC\u05EA\u05D0\u05E8 \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D0\u05D7\u05E8\u05EA, \u05D5\u05D0\u05D6 \u05DC\u05D1\u05E0\u05D5\u05EA \u05E9\u05D5\u05D1.", other: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05E9\u05D9\u05E0\u05D4 \u05D0\u05EA {parts}, \u05E9\u05D4\u05E9\u05D0\u05E8\u05EA\u05DD \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4, \u05D5\u05DC\u05DB\u05DF \u05E9\u05D5\u05DD \u05D3\u05D1\u05E8 \u05DC\u05D0 \u05E4\u05D5\u05E8\u05E1\u05DD. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05D4\u05D0\u05DC\u05D4 \u05D1'\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC', \u05D0\u05D5 \u05DC\u05EA\u05D0\u05E8 \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D0\u05D7\u05E8\u05EA, \u05D5\u05D0\u05D6 \u05DC\u05D1\u05E0\u05D5\u05EA \u05E9\u05D5\u05D1." }),
        outOfScopeLocal: plural({ one: "{parts} \u05D4\u05E9\u05EA\u05E0\u05D4 \u05D1\u05D6\u05DE\u05DF \u05E9\u05D4\u05E1\u05D5\u05DB\u05DF \u05E2\u05D1\u05D3, \u05D5\u05D4\u05E9\u05D0\u05E8\u05EA\u05DD \u05D0\u05D5\u05EA\u05D5 \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4. \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05E0\u05DE\u05E6\u05D0\u05D9\u05DD \u05D1\u05E7\u05D5\u05D3 \u05E9\u05D1\u05DE\u05D7\u05E9\u05D1 \u05E9\u05DC\u05DB\u05DD, \u05D0\u05D6 \u05DB\u05D3\u05D0\u05D9 \u05DC\u05E2\u05D1\u05D5\u05E8 \u05E2\u05DC\u05D9\u05D4\u05DD \u05D5\u05DC\u05D1\u05D8\u05DC \u05D0\u05EA \u05DE\u05D4 \u05E9\u05DC\u05D0 \u05E8\u05E6\u05D9\u05EA\u05DD.", other: "{parts} \u05D4\u05E9\u05EA\u05E0\u05D5 \u05D1\u05D6\u05DE\u05DF \u05E9\u05D4\u05E1\u05D5\u05DB\u05DF \u05E2\u05D1\u05D3, \u05D5\u05D4\u05E9\u05D0\u05E8\u05EA\u05DD \u05D0\u05D5\u05EA\u05DD \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4. \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05E0\u05DE\u05E6\u05D0\u05D9\u05DD \u05D1\u05E7\u05D5\u05D3 \u05E9\u05D1\u05DE\u05D7\u05E9\u05D1 \u05E9\u05DC\u05DB\u05DD, \u05D0\u05D6 \u05DB\u05D3\u05D0\u05D9 \u05DC\u05E2\u05D1\u05D5\u05E8 \u05E2\u05DC\u05D9\u05D4\u05DD \u05D5\u05DC\u05D1\u05D8\u05DC \u05D0\u05EA \u05DE\u05D4 \u05E9\u05DC\u05D0 \u05E8\u05E6\u05D9\u05EA\u05DD." }),
        busy: "\u05D1\u05E0\u05D9\u05D9\u05D4 \u05D0\u05D7\u05E8\u05EA \u05E2\u05D3\u05D9\u05D9\u05DF \u05E8\u05E6\u05D4. \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D7\u05DB\u05D5\u05EA \u05E9\u05EA\u05E1\u05EA\u05D9\u05D9\u05DD.",
        unknown: "\u05DE\u05E9\u05D4\u05D5 \u05D4\u05E9\u05EA\u05D1\u05E9 \u05DC\u05E4\u05E0\u05D9 \u05E9\u05D4\u05D1\u05E0\u05D9\u05D9\u05D4 \u05D4\u05E1\u05EA\u05D9\u05D9\u05DE\u05D4."
      },
      showingChanges: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05E9\u05DC\u05D5 \u05DE\u05D5\u05E6\u05D2\u05D9\u05DD \u05E2\u05DC \u05D4\u05DE\u05E4\u05D4.",
      intoDefault: "\u05D4\u05D5\u05D0 \u05E0\u05E4\u05EA\u05D7 \u05D0\u05DC {branch}, \u05DB\u05D9 \u05D4-branch \u05E9\u05E2\u05D1\u05D3\u05EA \u05E2\u05DC\u05D9\u05D5 \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05D1\u05DE\u05D0\u05D2\u05E8: \u05D4-pull request \u05DB\u05D5\u05DC\u05DC \u05D2\u05DD \u05D0\u05EA \u05D4-commits \u05E9\u05DC \u05D4-branch \u05D4\u05D6\u05D4.",
      showChanges: "\u05D4\u05E6\u05D2\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05E9\u05DC\u05D5",
      openPr: "\u05E4\u05EA\u05D9\u05D7\u05EA \u05D4-PR",
      retry: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1",
      details: "\u05E4\u05E8\u05D8\u05D9\u05DD",
      hideDetails: "\u05D4\u05E1\u05EA\u05E8\u05EA \u05D4\u05E4\u05E8\u05D8\u05D9\u05DD",
      dismissAria: "\u05E1\u05D2\u05D9\u05E8\u05D4"
    },
    system: {
      coverage: "{covered}/{total} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05DE\u05DB\u05D5\u05E1\u05D9\u05DD"
    }
  },
  concepts: {
    categories: {
      webNetworking: "\u05D5\u05D5\u05D1 \u05D5\u05E8\u05E9\u05EA\u05D5\u05EA",
      architecture: "\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4",
      gitCodeReview: "Git \u05D5\u05E1\u05E7\u05D9\u05E8\u05EA \u05E7\u05D5\u05D3",
      cloudData: "\u05E2\u05E0\u05DF \u05D5\u05D3\u05D0\u05D8\u05D4",
      aiAgents: "AI \u05D5\u05E1\u05D5\u05DB\u05E0\u05D9\u05DD",
      reliability: "\u05D0\u05DE\u05D9\u05E0\u05D5\u05EA"
    },
    tooltip: {
      termAria: "\u05DE\u05D5\u05E9\u05D2: {term} ({fullName})",
      cta: "\u05DC\u05D7\u05D9\u05E6\u05D4 \u05DC\u05D4\u05E1\u05D1\u05E8 \u05DE\u05E4\u05D5\u05E8\u05D8 \u05D5\u05DC\u05D3\u05D5\u05D2\u05DE\u05D4"
    },
    popup: {
      closeAria: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D7\u05DC\u05D5\u05DF \u05D4\u05DE\u05D5\u05E9\u05D2",
      meaningHeading: "\u05DE\u05D4 \u05D6\u05D4 \u05D0\u05D5\u05DE\u05E8, \u05D1\u05DE\u05D9\u05DC\u05D9\u05DD \u05E4\u05E9\u05D5\u05D8\u05D5\u05EA",
      exampleHeading: "\u05D3\u05D5\u05D2\u05DE\u05D4 \u05DE\u05E2\u05E9\u05D9\u05EA",
      askAi: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA \u05D4-AI \u05D0\u05D9\u05DA \u05D4\u05E4\u05E8\u05D5\u05D9\u05E7\u05D8 \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1-{term} \u2190"
    },
    api: {
      shortTip: "\u05EA\u05E4\u05E8\u05D9\u05D8 \u05DE\u05E1\u05D5\u05D3\u05E8 \u05E9\u05DC \u05D1\u05E7\u05E9\u05D5\u05EA \u05E9\u05D4-frontend \u05D0\u05D5 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E9\u05DC\u05D5\u05D7 \u05DC\u05E9\u05E8\u05EA, \u05DB\u05D3\u05D9 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D0\u05D5 \u05DC\u05D4\u05E4\u05E2\u05D9\u05DC \u05E4\u05E2\u05D5\u05DC\u05D4.",
      detailedExplanation: 'API \u05D4\u05D5\u05D0 \u05D3\u05DC\u05E4\u05E7 \u05D4\u05E7\u05D1\u05DC\u05D4 \u05D1\u05D9\u05DF \u05E9\u05E0\u05D9 \u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC \u05EA\u05D5\u05DB\u05E0\u05D4. \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05E9\u05DC\u05D5\u05D7 \u05D9\u05D3 \u05D9\u05E9\u05E8 \u05DC\u05E7\u05D1\u05E6\u05D9\u05DD \u05D4\u05E4\u05E0\u05D9\u05DE\u05D9\u05D9\u05DD \u05D0\u05D5 \u05DC\u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1 \u05E9\u05DC \u05DE\u05D5\u05D3\u05D5\u05DC \u05D0\u05D7\u05E8, \u05D7\u05DC\u05E7 \u05D0\u05D7\u05D3 \u05E9\u05D5\u05DC\u05D7 \u05D1\u05E7\u05E9\u05D4 \u05DE\u05D5\u05D1\u05E0\u05D9\u05EA (\u05DC\u05DE\u05E9\u05DC "\u05DE\u05D4 \u05D4-snapshot \u05D4\u05E0\u05D5\u05DB\u05D7\u05D9?" \u05D0\u05D5 "\u05D4\u05E0\u05D4 \u05D4\u05D6\u05DE\u05E0\u05D4 \u05D7\u05D3\u05E9\u05D4") \u05D5\u05DE\u05E7\u05D1\u05DC \u05D1\u05D7\u05D6\u05E8\u05D4 \u05EA\u05E9\u05D5\u05D1\u05D4 \u05DE\u05D5\u05D1\u05E0\u05D9\u05EA.',
      concreteExample: "\u05DB\u05E9-MoleCode \u05E0\u05E4\u05EA\u05D7 \u05D1\u05D3\u05E4\u05D3\u05E4\u05DF, \u05D4\u05DE\u05DE\u05E9\u05E7 \u05E7\u05D5\u05E8\u05D0 \u05DC-GET /api/snapshot \u05DB\u05D3\u05D9 \u05DC\u05D8\u05E2\u05D5\u05DF \u05D0\u05EA \u05EA\u05E8\u05E9\u05D9\u05DD \u05D4\u05D6\u05E8\u05D9\u05DE\u05D4, \u05D5\u05DC-POST /api/ask \u05DB\u05E9\u05E9\u05D5\u05D0\u05DC\u05D9\u05DD \u05E9\u05D0\u05DC\u05D4."
    },
    sse: {
      shortTip: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D7\u05D9 \u05D1\u05DB\u05D9\u05D5\u05D5\u05DF \u05D0\u05D7\u05D3: \u05D4\u05E9\u05E8\u05EA \u05D3\u05D5\u05D7\u05E3 \u05DC\u05D3\u05E4\u05D3\u05E4\u05DF \u05E2\u05D3\u05DB\u05D5\u05DF \u05DE\u05D9\u05D9\u05D3\u05D9 \u05D1\u05E8\u05D2\u05E2 \u05E9\u05DE\u05E9\u05D4\u05D5 \u05DE\u05E9\u05EA\u05E0\u05D4.",
      detailedExplanation: '\u05D1\u05D3\u05E8\u05DA \u05DB\u05DC\u05DC \u05D4\u05D3\u05E4\u05D3\u05E4\u05DF \u05E6\u05E8\u05D9\u05DA \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA \u05D4\u05E9\u05E8\u05EA \u05E9\u05D5\u05D1 \u05D5\u05E9\u05D5\u05D1 "\u05D4\u05E9\u05EA\u05E0\u05D4 \u05DE\u05E9\u05D4\u05D5?". \u05E2\u05DD Server-Sent Events (SSE) \u05D4\u05D3\u05E4\u05D3\u05E4\u05DF \u05E4\u05D5\u05EA\u05D7 \u05D7\u05D9\u05D1\u05D5\u05E8 HTTP \u05E7\u05DC\u05D9\u05DC \u05D0\u05D7\u05D3 \u05D5\u05E4\u05E9\u05D5\u05D8 \u05DE\u05E7\u05E9\u05D9\u05D1 \u2014 \u05D1\u05E8\u05D2\u05E2 \u05E9\u05E7\u05D5\u05D1\u05E5 \u05DE\u05E9\u05EA\u05E0\u05D4 \u05D1\u05D3\u05D9\u05E1\u05E7 \u05D0\u05D5 \u05E9\u05E1\u05D5\u05DB\u05DF AI \u05DE\u05E1\u05D9\u05D9\u05DD \u05E9\u05DC\u05D1, \u05D4\u05E9\u05E8\u05EA \u05D3\u05D5\u05D7\u05E3 \u05D0\u05EA \u05D4\u05E2\u05D3\u05DB\u05D5\u05DF \u05DE\u05D9\u05D3.',
      concreteExample: "MoleCode \u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA /api/events \u05D3\u05E8\u05DA EventSource, \u05DB\u05DA \u05E9\u05D1\u05E8\u05D2\u05E2 \u05E9\u05E2\u05D5\u05E8\u05DB\u05D9\u05DD \u05E7\u05D5\u05D1\u05E5 \u05D0\u05D5 \u05E9\u05E1\u05D5\u05DB\u05DF AI \u05D9\u05D5\u05E6\u05E8 branch, \u05EA\u05E8\u05E9\u05D9\u05DD \u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05DE\u05EA\u05E2\u05D3\u05DB\u05DF \u05D1\u05D6\u05DE\u05DF \u05D0\u05DE\u05EA \u05D1\u05DC\u05D9 \u05E9\u05D5\u05DD \u05E8\u05D9\u05E2\u05E0\u05D5\u05DF \u05D9\u05D3\u05E0\u05D9."
    },
    mcp: {
      shortTip: "\u05EA\u05E7\u05DF \u05E4\u05EA\u05D5\u05D7 (\u05DE\u05E2\u05D9\u05DF USB-C \u05DC\u05E1\u05D5\u05DB\u05E0\u05D9 AI) \u05E9\u05DE\u05D0\u05E4\u05E9\u05E8 \u05DC\u05DB\u05DC\u05D9\u05DD \u05DB\u05DE\u05D5 Claude Code \u05D0\u05D5 GitHub Copilot \u05DC\u05D4\u05E4\u05E2\u05D9\u05DC \u05DB\u05DC\u05D9\u05DD \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD \u05D5\u05DC\u05E7\u05D1\u05DC \u05D4\u05E7\u05E9\u05E8.",
      detailedExplanation: "Model Context Protocol (MCP) \u05E0\u05D5\u05EA\u05DF \u05DC\u05E2\u05D5\u05D6\u05E8\u05D9 \u05E7\u05D5\u05D3 \u05DE\u05D1\u05D5\u05E1\u05E1\u05D9 AI \u05D3\u05E8\u05DA \u05E1\u05D8\u05E0\u05D3\u05E8\u05D8\u05D9\u05EA \u05DC\u05D2\u05DC\u05D5\u05EA \u05DB\u05DC\u05D9\u05DD \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D9\u05DD \u05D5\u05DC\u05D4\u05E8\u05D9\u05E5 \u05D0\u05D5\u05EA\u05DD \u05D1\u05D1\u05D8\u05D7\u05D4, \u05D1\u05D0\u05DE\u05E6\u05E2\u05D5\u05EA \u05D4\u05D5\u05D3\u05E2\u05D5\u05EA \u05DE\u05E7\u05D5\u05DE\u05D9\u05D5\u05EA. \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05D1\u05E0\u05D5\u05EA plugin \u05E0\u05E4\u05E8\u05D3 \u05DC\u05DB\u05DC \u05E2\u05D5\u05D6\u05E8 AI, \u05E9\u05E8\u05EA MCP \u05D0\u05D7\u05D3 \u05DE\u05D0\u05E4\u05E9\u05E8 \u05DC\u05DB\u05DC AI \u05EA\u05D5\u05D0\u05DD \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D0\u05EA \u05D4\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4 \u05D5\u05D0\u05EA \u05D4\u05E2\u05E8\u05D5\u05EA \u05D4\u05E1\u05E7\u05D9\u05E8\u05D4 \u05D4\u05DE\u05D5\u05E6\u05DE\u05D3\u05D5\u05EA.",
      concreteExample: "\u05D4\u05E8\u05E6\u05EA `npx molecode mcp` \u05D7\u05D5\u05E9\u05E4\u05EA \u05DB\u05DC\u05D9\u05DD \u05DB\u05DE\u05D5 `molecode_summary` \u05D5-`molecode_pending_feedback`, \u05DB\u05DA \u05E9-Claude Code \u05D0\u05D5 Copilot \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05D1\u05D7\u05D5\u05DF \u05D0\u05EA \u05D6\u05E8\u05D9\u05DE\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA."
    },
    jsonRpc: {
      shortTip: "\u05E4\u05D5\u05E8\u05DE\u05D8 \u05D4\u05D5\u05D3\u05E2\u05D5\u05EA \u05E4\u05E9\u05D5\u05D8: \u05EA\u05D5\u05DB\u05E0\u05D4 \u05D0\u05D7\u05EA \u05E7\u05D5\u05E8\u05D0\u05EA \u05DC\u05E4\u05D5\u05E0\u05E7\u05E6\u05D9\u05D4 \u05D1\u05EA\u05D5\u05DB\u05E0\u05D4 \u05D0\u05D7\u05E8\u05EA \u05D1\u05E2\u05D6\u05E8\u05EA \u05D1\u05E7\u05E9\u05EA JSON \u05E7\u05D8\u05E0\u05D4, \u05D5\u05DE\u05E9\u05D9\u05D9\u05DB\u05EA \u05D0\u05EA \u05D4\u05EA\u05E9\u05D5\u05D1\u05D4 \u05DC\u05D1\u05E7\u05E9\u05D4 \u05DC\u05E4\u05D9 ID.",
      detailedExplanation: "JSON-RPC \u05D4\u05D5\u05D0 \u05E4\u05E8\u05D5\u05D8\u05D5\u05E7\u05D5\u05DC \u05E7\u05DC\u05D9\u05DC \u05E9\u05D1\u05D5 \u05E9\u05E0\u05D9 \u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD \u05DE\u05D3\u05D1\u05E8\u05D9\u05DD \u05D3\u05E8\u05DA standard input/output \u05D0\u05D5 socket. \u05DC\u05DB\u05DC \u05D1\u05E7\u05E9\u05D4 \u05D9\u05E9 \u05E9\u05DD `method`, `params` \u05D5-`id`, \u05D5\u05D4\u05E6\u05D3 \u05D4\u05DE\u05E7\u05D1\u05DC \u05E2\u05D5\u05E0\u05D4 \u05D1-`{ id, result }`.",
      concreteExample: "\u05EA\u05D5\u05E1\u05E4\u05D9\u05DD \u05E9\u05DC GitHub Copilot \u05D5\u05E9\u05E8\u05EA\u05D9 MCP \u05DE\u05EA\u05E7\u05E9\u05E8\u05D9\u05DD \u05D3\u05E8\u05DA stdio \u05D1\u05D4\u05D5\u05D3\u05E2\u05D5\u05EA JSON-RPC 2.0."
    },
    rest: {
      shortTip: "\u05D4\u05E1\u05D2\u05E0\u05D5\u05DF \u05D4\u05DE\u05E7\u05D5\u05D1\u05DC \u05D1\u05D5\u05D5\u05D1 \u05DC\u05D0\u05E8\u05D2\u05D5\u05DF \u05DB\u05EA\u05D5\u05D1\u05D5\u05EA \u05D4\u05E9\u05E8\u05EA \u05E1\u05D1\u05D9\u05D1 \u05DE\u05E9\u05D0\u05D1\u05D9\u05DD, \u05E2\u05DD GET (\u05E7\u05E8\u05D9\u05D0\u05D4), POST (\u05D9\u05E6\u05D9\u05E8\u05D4 \u05D0\u05D5 \u05D4\u05E8\u05E6\u05D4), PUT (\u05E2\u05D3\u05DB\u05D5\u05DF) \u05D5-DELETE.",
      detailedExplanation: "REST API \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1\u05DB\u05EA\u05D5\u05D1\u05D5\u05EA \u05D5\u05D1\u05E4\u05E2\u05DC\u05D9\u05DD \u05E8\u05D2\u05D9\u05DC\u05D9\u05DD \u05E9\u05DC HTTP, \u05DB\u05DA \u05E9\u05DB\u05DC \u05D3\u05E4\u05D3\u05E4\u05DF, CLI \u05D0\u05D5 \u05E9\u05D9\u05E8\u05D5\u05EA \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E2\u05D1\u05D5\u05D3 \u05DE\u05D5\u05DC\u05D5 \u05D1\u05E6\u05D5\u05E8\u05D4 \u05E6\u05E4\u05D5\u05D9\u05D4: GET \u05E7\u05D5\u05E8\u05D0 \u05DE\u05D9\u05D3\u05E2 \u05D1\u05DC\u05D9 \u05DC\u05E9\u05E0\u05D5\u05EA \u05DB\u05DC\u05D5\u05DD, \u05D5-POST/PUT/DELETE \u05DE\u05E9\u05E0\u05D9\u05DD \u05DE\u05E6\u05D1.",
      concreteExample: "\u05DE\u05D9\u05D6\u05D5\u05D2 \u05E9\u05DC Pull Request \u05D1-GitHub \u05E9\u05D5\u05DC\u05D7 `PUT /repos/{owner}/{repo}/pulls/{number}/merge` \u05D3\u05E8\u05DA \u05D4-REST API \u05E9\u05DC GitHub."
    },
    ast: {
      shortTip: "\u05D9\u05D9\u05E6\u05D5\u05D2 \u05E9\u05DC \u05E7\u05D5\u05D3 \u05D4\u05DE\u05E7\u05D5\u05E8 \u05DB\u05E2\u05E5 \u05DE\u05D5\u05D1\u05E0\u05D4 (\u05DE\u05D7\u05DC\u05E7\u05D5\u05EA, \u05E4\u05D5\u05E0\u05E7\u05E6\u05D9\u05D5\u05EA, \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05D5\u05EA\u05E0\u05D0\u05D9 if) \u05D1\u05DE\u05E7\u05D5\u05DD \u05DB\u05D8\u05E7\u05E1\u05D8 \u05D2\u05D5\u05DC\u05DE\u05D9.",
      detailedExplanation: "\u05DB\u05E9-parser \u05E7\u05D5\u05E8\u05D0 \u05E7\u05D5\u05D3, \u05D4\u05D5\u05D0 \u05D4\u05D5\u05E4\u05DA \u05D0\u05EA \u05D4\u05D8\u05E7\u05E1\u05D8 \u05D4\u05D2\u05D5\u05DC\u05DE\u05D9 \u05DC\u05E2\u05E5 \u05DE\u05D5\u05D1\u05E0\u05D4 \u05E9\u05DC \u05D4\u05E6\u05D4\u05E8\u05D5\u05EA, \u05DE\u05EA\u05D5\u05D3\u05D5\u05EA, imports \u05D5\u05D4\u05E1\u05EA\u05E2\u05E4\u05D5\u05D9\u05D5\u05EA \u05E9\u05DC \u05D6\u05E8\u05D9\u05DE\u05EA \u05D4\u05D1\u05E7\u05E8\u05D4. \u05E0\u05D9\u05EA\u05D5\u05D7 \u05DE\u05D1\u05E0\u05D9 \u05E9\u05DC \u05D4\u05E7\u05D5\u05D3 \u05DE\u05D5\u05E0\u05E2 \u05D4\u05EA\u05D0\u05DE\u05D5\u05EA \u05E9\u05D2\u05D5\u05D9\u05D5\u05EA \u05D1\u05EA\u05D5\u05DA \u05D4\u05E2\u05E8\u05D5\u05EA \u05D0\u05D5 \u05DE\u05D7\u05E8\u05D5\u05D6\u05D5\u05EA.",
      concreteExample: "MoleCode \u05DE\u05D7\u05DC\u05E5 \u05DE\u05D7\u05DC\u05E7\u05D5\u05EA, \u05DE\u05EA\u05D5\u05D3\u05D5\u05EA, \u05EA\u05E0\u05D0\u05D9 `if` \u05D5\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05DC-`SqlConnection` \u05DE\u05EA\u05D5\u05DA \u05D4\u05DE\u05D1\u05E0\u05D4 \u05D4\u05D0\u05DE\u05D9\u05EA\u05D9 \u05E9\u05DC \u05D4\u05E7\u05D5\u05D3, \u05D5\u05DE\u05EA\u05E2\u05DC\u05DD \u05DE\u05D8\u05E7\u05E1\u05D8 \u05E9\u05E0\u05DE\u05E6\u05D0 \u05D1\u05EA\u05D5\u05DA \u05D4\u05E2\u05E8\u05D5\u05EA \u05D0\u05D5 \u05DE\u05D7\u05E8\u05D5\u05D6\u05D5\u05EA."
    },
    di: {
      shortTip: "\u05DE\u05E2\u05D1\u05D9\u05E8\u05D9\u05DD \u05DC\u05E8\u05DB\u05D9\u05D1 \u05D0\u05EA \u05D4\u05EA\u05DC\u05D5\u05D9\u05D5\u05EA \u05E9\u05DC\u05D5 \u05DE\u05D1\u05D7\u05D5\u05E5 (\u05D1\u05D3\u05E8\u05DA \u05DB\u05DC\u05DC \u05D3\u05E8\u05DA interface), \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05DB\u05EA\u05D5\u05D1 \u05D1\u05EA\u05D5\u05DB\u05D5 `new Database()`.",
      detailedExplanation: "\u05D1-Dependency Injection, \u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05D1\u05E7\u05E9 \u05D1-constructor \u05D7\u05D5\u05D6\u05D4 \u05E9\u05DC interface (\u05DB\u05DE\u05D5 `ILedgerRepository`), \u05D5\u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05DE\u05D7\u05D1\u05E8\u05EA \u05D0\u05EA \u05D4\u05DE\u05D9\u05DE\u05D5\u05E9 \u05D4\u05D0\u05DE\u05D9\u05EA\u05D9 (`SqlLedgerRepository`) \u05D1\u05D6\u05DE\u05DF \u05D4\u05E2\u05DC\u05D9\u05D9\u05D4. \u05DB\u05DA \u05E7\u05DC \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05D4\u05DC\u05D5\u05D2\u05D9\u05E7\u05D4 \u05D4\u05E2\u05E1\u05E7\u05D9\u05EA \u05D5\u05DC\u05D4\u05D7\u05DC\u05D9\u05E3 \u05DE\u05D9\u05DE\u05D5\u05E9\u05D9\u05DD.",
      concreteExample: "`OrderOrchestrator` \u05E7\u05D5\u05E8\u05D0 \u05DC-`_ledger.RecordEntry()`, \u05D5-MoleCode \u05E2\u05D5\u05E7\u05D1 \u05D0\u05D7\u05E8\u05D9 \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D3\u05E8\u05DA \u05D4-interface \u05D9\u05E9\u05E8 \u05E2\u05D3 `SqlLedgerRepository` (`ILedgerRepository \u2192 SqlLedgerRepository`)."
    },
    layerBypass: {
      shortTip: "\u05E7\u05D9\u05E6\u05D5\u05E8 \u05D3\u05E8\u05DA \u05E9\u05D1\u05D5 controller \u05E9\u05DC UI \u05D0\u05D5 \u05E9\u05DC API \u05DE\u05D3\u05DC\u05D2 \u05E2\u05DC \u05D4\u05E9\u05DB\u05D1\u05D4 \u05D4\u05E2\u05E1\u05E7\u05D9\u05EA \u05D5\u05DB\u05D5\u05EA\u05D1 \u05D9\u05E9\u05E8 \u05DC\u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1 \u05D0\u05D5 \u05DC-repository.",
      detailedExplanation: "\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4 \u05E0\u05E7\u05D9\u05D9\u05D4 \u05DE\u05E4\u05E8\u05D9\u05D3\u05D4 \u05D1\u05D9\u05DF \u05D4\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1-HTTP/UI, \u05D4\u05D7\u05D5\u05E7\u05D9\u05DD \u05D4\u05E2\u05E1\u05E7\u05D9\u05D9\u05DD \u05D5\u05D4\u05D0\u05D7\u05E1\u05D5\u05DF \u05D1\u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1. \u05DB\u05E9-controller \u05E2\u05D5\u05E7\u05E3 \u05D0\u05EA \u05E9\u05DB\u05D1\u05EA \u05D4\u05EA\u05D6\u05DE\u05D5\u05E8 \u05D5\u05E0\u05D9\u05D2\u05E9 \u05D9\u05E9\u05E8 \u05DC\u05D0\u05D7\u05E1\u05D5\u05DF, \u05DB\u05DC\u05DC\u05D9 \u05D4\u05D5\u05D5\u05DC\u05D9\u05D3\u05E6\u05D9\u05D4, \u05D4-retries \u05D5\u05DC\u05D5\u05D2\u05D9 \u05D4-audit \u05E4\u05E9\u05D5\u05D8 \u05DC\u05D0 \u05E8\u05E6\u05D9\u05DD.",
      concreteExample: "\u05D0\u05DD `CheckoutController` \u05E7\u05D5\u05E8\u05D0 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DC-`SqlLedgerRepository` \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05E2\u05D1\u05D5\u05E8 \u05D3\u05E8\u05DA `OrderOrchestrator`, MoleCode \u05DE\u05E6\u05D9\u05D2 \u05D0\u05EA \u05D6\u05D4 \u05D1\u05E9\u05DB\u05D1\u05EA \u05D4\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD."
    },
    blastRadius: {
      shortTip: "\u05DB\u05DC \u05D4\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA, \u05D4\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05D5\u05D4\u05E9\u05DB\u05E0\u05D9\u05DD \u05D4\u05E7\u05E8\u05D5\u05D1\u05D9\u05DD \u05E9\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D1\u05E7\u05D5\u05D3 \u05E2\u05DC\u05D5\u05DC \u05DC\u05D4\u05E9\u05E4\u05D9\u05E2 \u05E2\u05DC\u05D9\u05D4\u05DD.",
      detailedExplanation: "\u05D2\u05DD \u05E9\u05D9\u05E0\u05D5\u05D9 \u05E7\u05D8\u05DF \u05E9\u05DC 5 \u05E9\u05D5\u05E8\u05D5\u05EA \u05D1\u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05E9\u05D5\u05EA\u05E3 \u05D9\u05DB\u05D5\u05DC \u05DC\u05D4\u05E9\u05E4\u05D9\u05E2 \u05E2\u05DC \u05E9\u05DC\u05D5\u05E9\u05D4 endpoints \u05E9\u05E7\u05D5\u05E8\u05D0\u05D9\u05DD \u05DC\u05D5 \u05D5\u05E2\u05DC \u05E9\u05E0\u05D9 \u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1\u05D9\u05DD \u05E9\u05D4\u05D5\u05D0 \u05DB\u05D5\u05EA\u05D1 \u05D0\u05DC\u05D9\u05D4\u05DD. \u05D4-Blast Radius \u05DE\u05D3\u05D2\u05D9\u05E9 \u05D2\u05DD \u05D0\u05EA \u05D4\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05E9\u05E0\u05E2\u05E8\u05DB\u05D5 \u05D5\u05D2\u05DD \u05D0\u05EA \u05DE\u05D9 \u05E9\u05E7\u05D5\u05E8\u05D0 \u05DC\u05D4\u05DD \u05D5\u05D0\u05EA \u05DE\u05D9 \u05E9\u05D4\u05DD \u05E7\u05D5\u05E8\u05D0\u05D9\u05DD \u05DC\u05D5 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA.",
      concreteExample: "\u05D4\u05E6\u05D2\u05D4 \u05E9\u05DC \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05DC\u05D1\u05D3 \u05DE\u05DE\u05E7\u05D3\u05EA \u05D0\u05EA \u05D4\u05EA\u05E8\u05E9\u05D9\u05DD \u05D1\u05E9\u05DC\u05D1\u05D9\u05DD \u05E9\u05E9\u05D5\u05E0\u05D5 \u05D5\u05D1\u05E9\u05DB\u05E0\u05D9\u05DD \u05D4\u05D9\u05E9\u05D9\u05E8\u05D9\u05DD \u05E9\u05DC\u05D4\u05DD, \u05DB\u05DA \u05E9\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E1\u05E7\u05D5\u05E8 \u05D0\u05EA \u05D4\u05D4\u05E9\u05E4\u05E2\u05D4 \u05EA\u05D5\u05DA \u05E9\u05E0\u05D9\u05D5\u05EA."
    },
    worktree: {
      shortTip: "\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05D6\u05DE\u05E0\u05D9\u05EA \u05E0\u05E4\u05E8\u05D3\u05EA \u05E9\u05DE\u05E7\u05D5\u05E9\u05E8\u05EA \u05DC-repo, \u05DB\u05D3\u05D9 \u05E9\u05E1\u05D5\u05DB\u05DF AI \u05D9\u05D5\u05DB\u05DC \u05DC\u05E2\u05E8\u05D5\u05DA, \u05DC\u05D4\u05E8\u05D9\u05E5 \u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D5\u05DC\u05E2\u05E9\u05D5\u05EA commit \u05D1-branch \u05D7\u05D3\u05E9 \u05D1\u05DC\u05D9 \u05DC\u05D2\u05E2\u05EA \u05D1\u05E7\u05D1\u05E6\u05D9\u05DD \u05D4\u05E4\u05EA\u05D5\u05D7\u05D9\u05DD.",
      detailedExplanation: "\u05D1\u05D3\u05E8\u05DA \u05DB\u05DC\u05DC, \u05DE\u05E2\u05D1\u05E8 \u05D1\u05D9\u05DF branches \u05D1-Git \u05DE\u05E9\u05E0\u05D4 \u05D0\u05EA \u05DB\u05DC \u05D4\u05E7\u05D1\u05E6\u05D9\u05DD \u05D1\u05EA\u05D9\u05E7\u05D9\u05D9\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4. `git worktree` \u05D9\u05D5\u05E6\u05E8 \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05E6\u05D3\u05D3\u05D9\u05EA \u05E0\u05E7\u05D9\u05D9\u05D4 \u05E2\u05DD branch \u05DE\u05E9\u05DC\u05D4, \u05E9\u05D7\u05D5\u05DC\u05E7\u05EA \u05D0\u05EA \u05D0\u05D5\u05EA\u05D4 \u05D4\u05D9\u05E1\u05D8\u05D5\u05E8\u05D9\u05D9\u05EA Git, \u05DB\u05DA \u05E9\u05E1\u05D5\u05DB\u05DF AI \u05D9\u05DB\u05D5\u05DC \u05DC\u05D1\u05E0\u05D5\u05EA PR \u05D1\u05DE\u05E7\u05D1\u05D9\u05DC \u05D5\u05D4\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05D4\u05E8\u05D0\u05E9\u05D9\u05EA \u05E0\u05E9\u05D0\u05E8\u05EA \u05D1\u05D3\u05D9\u05D5\u05E7 \u05DB\u05DE\u05D5 \u05E9\u05D4\u05D9\u05D9\u05EA\u05D4.",
      concreteExample: "\u05DB\u05E9\u05DE\u05E4\u05E2\u05D9\u05DC\u05D9\u05DD Build \u05D1-MoleCode (\u05E2\u05DD PR \u05DE\u05E1\u05D5\u05DE\u05DF), \u05D4\u05E1\u05D5\u05DB\u05DF \u05E2\u05D5\u05E8\u05DA \u05D5\u05DE\u05E8\u05D9\u05E5 \u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D1\u05EA\u05D5\u05DA worktree \u05D6\u05DE\u05E0\u05D9, \u05D3\u05D5\u05D7\u05E3 branch \u05D7\u05D3\u05E9, \u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4-PR \u05D5\u05DE\u05E0\u05E7\u05D4 \u05D0\u05EA \u05D4\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05D4\u05D6\u05DE\u05E0\u05D9\u05EA."
    },
    pullRequest: {
      shortTip: "\u05E1\u05D8 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05DE\u05D5\u05E6\u05E2 \u05E2\u05DC branch, \u05DE\u05D5\u05DB\u05DF \u05DC\u05E1\u05E7\u05D9\u05E8\u05D4 \u05D5\u05D9\u05D6\u05D5\u05D0\u05DC\u05D9\u05EA, \u05DC\u05D3\u05D9\u05D5\u05DF, \u05DC\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05D5\u05EA \u05D5\u05DC-merge \u05DC-`main`.",
      detailedExplanation: "Pull Request (PR) \u05D0\u05D5\u05E8\u05D6 commits \u05DE-feature branch, \u05DB\u05D3\u05D9 \u05E9\u05D7\u05D1\u05E8\u05D9 \u05D4\u05E6\u05D5\u05D5\u05EA \u05D9\u05D5\u05DB\u05DC\u05D5 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4 \u05D1\u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05DC\u05E4\u05E0\u05D9 \u05D4-merge \u05DC\u05E7\u05D5\u05D3 \u05D4\u05E8\u05D0\u05E9\u05D9. \u05D0\u05D5\u05EA\u05D5 \u05D3\u05D1\u05E8 \u05DB\u05E9\u05E1\u05D5\u05E7\u05E8\u05D9\u05DD \u05E2\u05D1\u05D5\u05D3\u05D4 \u05E9\u05DC \u05E1\u05D5\u05DB\u05DF AI.",
      concreteExample: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D3\u05D1\u05D9\u05E7 \u05D1-MoleCode (`\u2318K`) \u05DB\u05DC \u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC-PR \u05D1-GitHub \u05D0\u05D5 \u05D1-Azure DevOps, \u05DC\u05E1\u05E7\u05D5\u05E8 \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D7\u05E8 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05D5\u05DC\u05E2\u05E9\u05D5\u05EA merge \u05D9\u05E9\u05E8 \u05DE\u05D4\u05E1\u05E8\u05D2\u05DC \u05D4\u05E6\u05D3\u05D3\u05D9."
    },
    dto: {
      shortTip: "\u05D0\u05D5\u05D1\u05D9\u05D9\u05E7\u05D8 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05E4\u05E9\u05D5\u05D8 (\u05E9\u05D3\u05D5\u05EA \u05D5\u05D8\u05D9\u05E4\u05D5\u05E1\u05D9\u05DD, \u05D1\u05DC\u05D9 \u05DC\u05D5\u05D2\u05D9\u05E7\u05D4 \u05DB\u05D1\u05D3\u05D4) \u05E9\u05DE\u05E2\u05D1\u05D9\u05E8 \u05DE\u05D9\u05D3\u05E2 \u05DE\u05D5\u05D1\u05E0\u05D4 \u05D1\u05E6\u05D5\u05E8\u05D4 \u05E0\u05E7\u05D9\u05D9\u05D4 \u05D1\u05D9\u05DF \u05E9\u05DC\u05D1\u05D9\u05DD \u05D0\u05D5 \u05D3\u05E8\u05DA API.",
      detailedExplanation: "DTO \u05DE\u05D2\u05D3\u05D9\u05E8 \u05D1\u05D3\u05D9\u05D5\u05E7 \u05D0\u05EA \u05DE\u05D1\u05E0\u05D4 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05E9\u05D7\u05D5\u05E6\u05D9\u05DD \u05D2\u05D1\u05D5\u05DC \u2014 \u05DC\u05DE\u05E9\u05DC `OrderRequest` \u05E2\u05DD `sku`, `amount` \u05D5-`currency` \u2014 \u05DB\u05DA \u05E9\u05D4\u05E6\u05D3 \u05E9\u05E9\u05D5\u05DC\u05D7 \u05D5\u05D4\u05E6\u05D3 \u05E9\u05DE\u05E7\u05D1\u05DC \u05DE\u05E1\u05DB\u05D9\u05DE\u05D9\u05DD \u05E2\u05DC \u05DB\u05DC \u05E9\u05D3\u05D4.",
      concreteExample: '\u05E4\u05EA\u05D9\u05D7\u05D4 \u05E9\u05DC "\u05D7\u05D5\u05E7\u05D9\u05DD \u05D5\u05E2\u05D9\u05E6\u05D5\u05D1" \u05D1\u05DB\u05E8\u05D8\u05D9\u05E1 \u05E9\u05DC \u05E9\u05DC\u05D1 \u05DE\u05E6\u05D9\u05D2\u05D4 \u05D0\u05EA \u05D7\u05D5\u05D6\u05D9 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D5\u05DE\u05D3\u05D2\u05D9\u05E9\u05D4 \u05E9\u05D3\u05D5\u05EA \u05E9\u05E0\u05D5\u05E1\u05E4\u05D5 \u05D0\u05D5 \u05D4\u05E9\u05EA\u05E0\u05D5.'
    },
    orchestrator: {
      shortTip: "\u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05EA\u05D0\u05DD \u05E9\u05DE\u05E8\u05D9\u05E5 \u05E2\u05D1\u05D5\u05D3\u05D4 \u05E2\u05E1\u05E7\u05D9\u05EA \u05DE\u05E8\u05D5\u05D1\u05EA \u05E9\u05DC\u05D1\u05D9\u05DD \u05D1\u05E1\u05D3\u05E8 \u05D4\u05E0\u05DB\u05D5\u05DF (\u05D5\u05DC\u05D9\u05D3\u05E6\u05D9\u05D4 \u2190 \u05D1\u05D3\u05D9\u05E7\u05EA \u05D4\u05D5\u05E0\u05D0\u05D4 \u2190 \u05D7\u05D9\u05D5\u05D1 \u2190 \u05E9\u05DE\u05D9\u05E8\u05D4).",
      detailedExplanation: "\u05D1\u05DE\u05E7\u05D5\u05DD \u05E9-controllers \u05D0\u05D5 \u05E8\u05DB\u05D9\u05D1\u05D9 UI \u05D9\u05E7\u05E8\u05D0\u05D5 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DC\u05D7\u05DE\u05D9\u05E9\u05D4 \u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD, \u05D4-Orchestrator \u05DE\u05D7\u05D6\u05D9\u05E7 \u05D1\u05DE\u05E7\u05D5\u05DD \u05D0\u05D7\u05D3 \u05D5\u05D1\u05E8\u05D5\u05E8 \u05D0\u05EA \u05E8\u05E6\u05E3 \u05D4\u05E9\u05DC\u05D1\u05D9\u05DD, \u05D0\u05EA \u05D4\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA \u05D5\u05D0\u05EA \u05DC\u05D5\u05D2\u05D9\u05E7\u05EA \u05D4-rollback.",
      concreteExample: "`OrderOrchestrator` \u05DE\u05EA\u05D0\u05DD \u05DC\u05E4\u05D9 \u05D4\u05E1\u05D3\u05E8 \u05D0\u05EA \u05E6\u05D9\u05D5\u05DF \u05D4\u05D4\u05D5\u05E0\u05D0\u05D4, \u05D7\u05D9\u05E9\u05D5\u05D1 \u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA \u05D5\u05D4\u05E9\u05DE\u05D9\u05E8\u05D4 \u05D1-ledger \u05D1-SQL."
    },
    sql: {
      shortTip: "\u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1 \u05E8\u05DC\u05E6\u05D9\u05D5\u05E0\u05D9 (\u05DB\u05DE\u05D5 PostgreSQL, SQL Server \u05D0\u05D5 SQLite) \u05E9\u05E9\u05D5\u05DE\u05E8 \u05D8\u05D1\u05DC\u05D0\u05D5\u05EA \u05DE\u05D5\u05D1\u05E0\u05D5\u05EA \u05E2\u05DD \u05D4\u05D1\u05D8\u05D7\u05D5\u05EA \u05D8\u05E8\u05E0\u05D6\u05E7\u05E6\u05D9\u05D4 \u05E7\u05E4\u05D3\u05E0\u05D9\u05D5\u05EA \u05E9\u05DC ACID.",
      detailedExplanation: "\u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1\u05D9\u05DD \u05E9\u05DC SQL \u05DE\u05D0\u05E8\u05D2\u05E0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D1\u05E9\u05D5\u05E8\u05D5\u05EA \u05D5\u05D1\u05D8\u05D1\u05DC\u05D0\u05D5\u05EA \u05E2\u05DD \u05E1\u05DB\u05DE\u05D5\u05EA, \u05D0\u05D9\u05E0\u05D3\u05E7\u05E1\u05D9\u05DD \u05D5\u05D8\u05E8\u05E0\u05D6\u05E7\u05E6\u05D9\u05D5\u05EA \u05D0\u05D8\u05D5\u05DE\u05D9\u05D5\u05EA \u2014 \u05DE\u05D5\u05E9\u05DC\u05DD \u05DC-ledgers \u05E4\u05D9\u05E0\u05E0\u05E1\u05D9\u05D9\u05DD, \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05D5\u05D7\u05E9\u05D1\u05D5\u05E0\u05D5\u05EA \u05DE\u05E9\u05EA\u05DE\u05E9\u05D9\u05DD, \u05E9\u05D1\u05D4\u05DD \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D7\u05D9\u05D9\u05D1\u05D9\u05DD \u05DC\u05D4\u05D9\u05E9\u05D0\u05E8 \u05E2\u05E7\u05D1\u05D9\u05D9\u05DD.",
      concreteExample: "MoleCode \u05DE\u05D6\u05D4\u05D4 `SqlConnection`, `DbContext`, `PrismaClient` \u05D0\u05D5 `Npgsql` \u05D5\u05DE\u05E1\u05DE\u05DF \u05D0\u05EA \u05D4\u05E9\u05DC\u05D1 \u05D1\u05E1\u05DE\u05DC \u05E9\u05DC \u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1 SQL."
    },
    eventHubs: {
      shortTip: "\u05D6\u05E8\u05DD \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05D1\u05E2\u05E0\u05DF \u05E2\u05DD throughput \u05D2\u05D1\u05D5\u05D4 (\u05D1\u05D3\u05D5\u05DE\u05D4 \u05DC-Kafka), \u05E9\u05DE\u05E1\u05D5\u05D2\u05DC \u05DC\u05E7\u05DC\u05D5\u05D8 \u05DE\u05D9\u05DC\u05D9\u05D5\u05E0\u05D9 \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9 \u05D8\u05DC\u05DE\u05D8\u05E8\u05D9\u05D4 \u05D0\u05D5 \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05E2\u05E1\u05E7\u05D9\u05D9\u05DD \u05D1\u05E9\u05E0\u05D9\u05D9\u05D4.",
      detailedExplanation: "\u05D1\u05DE\u05E7\u05D5\u05DD \u05E9\u05D4\u05DE\u05E9\u05EA\u05DE\u05E9 \u05D9\u05D7\u05DB\u05D4 \u05E2\u05D3 \u05E9\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA \u05D4\u05D0\u05E0\u05DC\u05D9\u05D8\u05D9\u05E7\u05D4, \u05D1\u05E7\u05E8\u05EA \u05D4\u05D4\u05D5\u05E0\u05D0\u05D5\u05EA \u05D5\u05D4\u05D7\u05D9\u05D5\u05D1 \u05D9\u05E8\u05D5\u05E6\u05D5 \u05D0\u05D7\u05EA \u05D0\u05D7\u05E8\u05D9 \u05D4\u05E9\u05E0\u05D9\u05D9\u05D4, \u05D4\u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05E4\u05E8\u05E1\u05DD \u05D0\u05D9\u05E8\u05D5\u05E2 \u05DC-Event Hubs \u05EA\u05D5\u05DA \u05D0\u05DC\u05E4\u05D9\u05D5\u05EA \u05E9\u05E0\u05D9\u05D9\u05D4, \u05D5\u05D4\u05E6\u05E8\u05DB\u05E0\u05D9\u05DD \u05D1\u05D4\u05DE\u05E9\u05DA \u05D4\u05D3\u05E8\u05DA \u05DE\u05E2\u05D1\u05D3\u05D9\u05DD \u05D0\u05EA \u05D4\u05D6\u05E8\u05DD \u05DB\u05DC \u05D0\u05D7\u05D3 \u05D1\u05E7\u05E6\u05D1 \u05E9\u05DC\u05D5.",
      concreteExample: "`FraudRiskEngine` \u05DE\u05E4\u05E8\u05E1\u05DD \u05D1\u05D6\u05DE\u05DF \u05D0\u05DE\u05EA \u05D8\u05DC\u05DE\u05D8\u05E8\u05D9\u05D4 \u05E2\u05DC \u05E1\u05D9\u05DB\u05D5\u05DF \u05D1-checkout \u05D3\u05E8\u05DA `EventHubProducerClient`."
    },
    blobStorage: {
      shortTip: "\u05D0\u05D7\u05E1\u05D5\u05DF \u05E2\u05DE\u05D9\u05D3 \u05D1\u05E2\u05E0\u05DF \u05DC\u05E7\u05D1\u05E6\u05D9\u05DD, \u05DC-snapshots \u05E9\u05DC audit, \u05DC\u05EA\u05DE\u05D5\u05E0\u05D5\u05EA \u05D5\u05DC\u05DE\u05E1\u05DE\u05DB\u05D9\u05DD \u05D2\u05D3\u05D5\u05DC\u05D9\u05DD \u2014 \u05D1\u05DE\u05E7\u05D5\u05DD \u05E9\u05D5\u05E8\u05D5\u05EA \u05D1\u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1.",
      detailedExplanation: "\u05D0\u05D7\u05E1\u05D5\u05DF Object/Blob (\u05DB\u05DE\u05D5 Azure Blob Storage \u05D0\u05D5 Amazon S3) \u05E9\u05D5\u05DE\u05E8 \u05E7\u05D1\u05E6\u05D9\u05DD \u05DE\u05DB\u05DC \u05E1\u05D5\u05D2 \u05D1\u05D6\u05D5\u05DC \u05D5\u05D1\u05D0\u05DE\u05D9\u05E0\u05D5\u05EA \u05D3\u05E8\u05DA HTTPS, \u05DE\u05D0\u05D5\u05E8\u05D2\u05E0\u05D9\u05DD \u05D1-containers \u05D0\u05D5 \u05D1-buckets.",
      concreteExample: "\u05D0\u05E8\u05DB\u05D5\u05D1 \u05E9\u05DC payloads \u05D2\u05D5\u05DC\u05DE\u05D9\u05D9\u05DD \u05DE\u05D4-audit \u05E9\u05DC \u05D4\u05EA\u05E9\u05DC\u05D5\u05DE\u05D9\u05DD \u05D1-container \u05D1\u05E9\u05DD `audit` \u05D1\u05E2\u05D6\u05E8\u05EA `BlobContainerClient`."
    },
    kusto: {
      shortTip: "\u05DE\u05E0\u05D5\u05E2 \u05D0\u05E0\u05DC\u05D9\u05D8\u05D9\u05E7\u05D4 \u05DE\u05D4\u05D9\u05E8 \u05DC\u05DC\u05D5\u05D2\u05D9\u05DD \u05D5\u05DC\u05D8\u05DC\u05DE\u05D8\u05E8\u05D9\u05D4, \u05E9\u05DE\u05EA\u05E9\u05D0\u05DC\u05D9\u05DD \u05D0\u05D5\u05EA\u05D5 \u05D1-Kusto Query Language (KQL) \u05E2\u05DC \u05E4\u05E0\u05D9 \u05DE\u05D9\u05DC\u05D9\u05D0\u05E8\u05D3\u05D9 \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05DC\u05D0\u05D5\u05E8\u05DA \u05D6\u05DE\u05DF.",
      detailedExplanation: "Kusto (Azure Data Explorer) \u05DE\u05D0\u05E0\u05D3\u05E7\u05E1 \u05DC\u05D5\u05D2\u05D9\u05DD, \u05DE\u05D8\u05E8\u05D9\u05E7\u05D5\u05EA \u05D5\u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05E2\u05E1\u05E7\u05D9\u05D9\u05DD \u05D1\u05D6\u05DE\u05DF \u05E9\u05D4\u05DD \u05D6\u05D5\u05E8\u05DE\u05D9\u05DD, \u05DB\u05DA \u05E9\u05DE\u05D4\u05E0\u05D3\u05E1\u05D9\u05DD \u05D5\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E1\u05E0\u05DF, \u05DC\u05E1\u05DB\u05DD \u05D5\u05DC\u05D6\u05D4\u05D5\u05EA \u05D7\u05E8\u05D9\u05D2\u05D5\u05EA \u05EA\u05D5\u05DA \u05E9\u05E0\u05D9\u05D5\u05EA.",
      concreteExample: "`StormEvents | where State == 'TEXAS' | summarize count() by EventType`"
    },
    redis: {
      shortTip: "\u05DE\u05D0\u05D2\u05E8 key-value \u05DE\u05D4\u05D9\u05E8 \u05D1\u05DE\u05D9\u05D5\u05D7\u05D3 \u05D1\u05D6\u05D9\u05DB\u05E8\u05D5\u05DF (\u05E4\u05D7\u05D5\u05EA \u05DE-1ms), \u05DC-cache \u05E9\u05DC \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D7\u05DE\u05D9\u05DD, \u05DC-rate limiting \u05D5\u05DC\u05E0\u05E2\u05D9\u05DC\u05D5\u05EA \u05E7\u05E6\u05E8\u05D5\u05EA.",
      detailedExplanation: "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05DE\u05D4\u05D3\u05D9\u05E1\u05E7 \u05D0\u05D5 \u05E9\u05D0\u05D9\u05DC\u05EA\u05EA SQL \u05DE\u05E8\u05D5\u05D7\u05E7\u05EA \u05D9\u05DB\u05D5\u05DC\u05D5\u05EA \u05DC\u05E7\u05D7\u05EA 10\u201350ms. Redis \u05DE\u05D7\u05D6\u05D9\u05E7 \u05D1-RAM \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05E9\u05E0\u05D9\u05D2\u05E9\u05D9\u05DD \u05D0\u05DC\u05D9\u05D4\u05DD \u05D4\u05E8\u05D1\u05D4, \u05DB\u05DA \u05E9\u05E9\u05DC\u05D9\u05E4\u05D5\u05EA \u05D7\u05D5\u05D6\u05E8\u05D5\u05EA \u05DE\u05E1\u05EA\u05D9\u05D9\u05DE\u05D5\u05EA \u05D1\u05E4\u05D7\u05D5\u05EA \u05DE\u05D0\u05DC\u05E4\u05D9\u05EA \u05E9\u05E0\u05D9\u05D9\u05D4.",
      concreteExample: "\u05E9\u05DE\u05D9\u05E8\u05D4 \u05E9\u05DC session tokens \u05D0\u05D5 idempotency keys \u05D1-Redis \u05E2\u05DD \u05EA\u05E4\u05D5\u05D2\u05D4 \u05E9\u05DC 15 \u05D3\u05E7\u05D5\u05EA (`TTL`)."
    },
    cosmosDb: {
      shortTip: "\u05D3\u05D0\u05D8\u05D4\u05D1\u05D9\u05D9\u05E1 \u05DE\u05E1\u05DE\u05DB\u05D9\u05DD \u05DE\u05D1\u05D5\u05D6\u05E8 \u05D2\u05DC\u05D5\u05D1\u05DC\u05D9\u05EA \u05E9\u05E9\u05D5\u05DE\u05E8 \u05DE\u05E1\u05DE\u05DB\u05D9 JSON \u05D2\u05DE\u05D9\u05E9\u05D9\u05DD, \u05E2\u05DD latency \u05E0\u05DE\u05D5\u05DA \u05D1\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D5\u05D1\u05DB\u05EA\u05D9\u05D1\u05D4.",
      detailedExplanation: "\u05DE\u05D0\u05D2\u05E8\u05D9 \u05DE\u05E1\u05DE\u05DB\u05D9\u05DD \u05D0\u05D5 NoSQL \u05DB\u05DE\u05D5 Cosmos DB, MongoDB \u05D5-DynamoDB \u05E9\u05D5\u05DE\u05E8\u05D9\u05DD \u05E8\u05E9\u05D5\u05DE\u05D5\u05EA \u05D1\u05E1\u05D2\u05E0\u05D5\u05DF JSON, \u05DE\u05D7\u05D5\u05DC\u05E7\u05D5\u05EA \u05DC\u05E4\u05D9 \u05DE\u05E4\u05EA\u05D7 \u05D1\u05DE\u05E7\u05D5\u05DD joins \u05E8\u05DC\u05E6\u05D9\u05D5\u05E0\u05D9\u05D9\u05DD \u05E0\u05D5\u05E7\u05E9\u05D9\u05DD, \u05D5\u05DE\u05EA\u05E8\u05D7\u05D1\u05D9\u05DD \u05D0\u05D5\u05E4\u05E7\u05D9\u05EA \u05E2\u05DC \u05E4\u05E0\u05D9 \u05DB\u05DE\u05D4 regions.",
      concreteExample: "\u05E9\u05DE\u05D9\u05E8\u05D4 \u05E9\u05DC \u05E7\u05D5\u05E0\u05E4\u05D9\u05D2\u05D5\u05E8\u05E6\u05D9\u05D9\u05EA JSON \u05DC\u05DB\u05DC tenant \u05D0\u05D5 \u05E9\u05DC \u05DE\u05E1\u05DE\u05DB\u05D9 \u05E2\u05D2\u05DC\u05EA \u05E7\u05E0\u05D9\u05D5\u05EA \u05D3\u05E8\u05DA `CosmosClient`."
    },
    keyVault: {
      shortTip: "\u05DB\u05E1\u05E4\u05EA \u05DE\u05D0\u05D5\u05D1\u05D8\u05D7\u05EA \u05D5\u05DE\u05D5\u05E6\u05E4\u05E0\u05EA \u05DC\u05DE\u05E4\u05EA\u05D7\u05D5\u05EA API, \u05DC\u05EA\u05E2\u05D5\u05D3\u05D5\u05EA \u05D5\u05DC-connection strings, \u05DB\u05D3\u05D9 \u05E9\u05E1\u05D5\u05D3\u05D5\u05EA \u05D0\u05E3 \u05E4\u05E2\u05DD \u05DC\u05D0 \u05D9\u05D9\u05E9\u05D1\u05D5 \u05D1\u05E7\u05D5\u05D3 \u05D4\u05DE\u05E7\u05D5\u05E8.",
      detailedExplanation: "\u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05DB\u05EA\u05D5\u05D1 \u05E1\u05D9\u05E1\u05DE\u05D0\u05D5\u05EA \u05D0\u05D5 tokens \u05D1\u05E7\u05D5\u05D1\u05E6\u05D9 \u05E7\u05D5\u05E0\u05E4\u05D9\u05D2\u05D5\u05E8\u05E6\u05D9\u05D4, \u05D4\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05DE\u05D6\u05D3\u05D4\u05D9\u05DD \u05E2\u05DD managed identity (`DefaultAzureCredential`) \u05D5\u05E9\u05D5\u05DC\u05E4\u05D9\u05DD \u05D0\u05EA \u05D4\u05E1\u05D5\u05D3\u05D5\u05EA \u05DE-Key Vault \u05D1\u05D6\u05DE\u05DF \u05E8\u05D9\u05E6\u05D4.",
      concreteExample: '`await secretClient.GetSecretAsync("PaymentGatewayApiKey")`'
    },
    idempotency: {
      shortTip: "\u05D4\u05D1\u05D8\u05D7\u05D4 \u05E9\u05D0\u05DD \u05D0\u05D5\u05EA\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05E0\u05E9\u05DC\u05D7\u05EA \u05D1\u05D8\u05E2\u05D5\u05EA \u05E4\u05E2\u05DE\u05D9\u05D9\u05DD (\u05D3\u05D0\u05D1\u05DC-\u05E7\u05DC\u05D9\u05E7 \u05D0\u05D5 retry \u05D1\u05E8\u05E9\u05EA), \u05D4\u05E4\u05E2\u05D5\u05DC\u05D4 \u05E2\u05E6\u05DE\u05D4 \u05DE\u05EA\u05D1\u05E6\u05E2\u05EA \u05E8\u05E7 \u05E4\u05E2\u05DD \u05D0\u05D7\u05EA.",
      detailedExplanation: "\u05D1\u05E8\u05E9\u05EA, \u05EA\u05E9\u05D5\u05D1\u05D5\u05EA \u05D4\u05D5\u05DC\u05DB\u05D5\u05EA \u05DC\u05D0\u05D9\u05D1\u05D5\u05D3 \u05DB\u05DC \u05D4\u05D6\u05DE\u05DF. \u05D0\u05DD \u05DC\u05E7\u05D5\u05D7 \u05E9\u05D5\u05DC\u05D7 \u05E9\u05D5\u05D1 \u05D1\u05E7\u05E9\u05EA \u05EA\u05E9\u05DC\u05D5\u05DD \u05E2\u05DD \u05D0\u05D5\u05EA\u05D5 `Idempotency-Key`, \u05E9\u05E8\u05EA idempotent \u05DE\u05D6\u05D4\u05D4 \u05D0\u05EA \u05D4\u05DE\u05E4\u05EA\u05D7 \u05D5\u05DE\u05D7\u05D6\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E7\u05D1\u05DC\u05D4 \u05D4\u05DE\u05E7\u05D5\u05E8\u05D9\u05EA, \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05D7\u05D9\u05D9\u05D1 \u05D0\u05EA \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05E4\u05E2\u05DD \u05E9\u05E0\u05D9\u05D9\u05D4.",
      concreteExample: "\u05D1\u05D3\u05D9\u05E7\u05D4 \u05E9\u05DC `IdempotencyKey` \u05DC\u05E4\u05E0\u05D9 \u05E9\u05DE\u05D5\u05E1\u05D9\u05E4\u05D9\u05DD \u05E8\u05E9\u05D5\u05DE\u05D4 \u05DC-ledger \u05DE\u05D5\u05E0\u05E2\u05EA \u05D7\u05D9\u05D5\u05D1 \u05DB\u05E4\u05D5\u05DC \u05DB\u05E9\u05D9\u05E9 retry."
    },
    retry: {
      shortTip: "\u05E0\u05D9\u05E1\u05D9\u05D5\u05DF \u05D7\u05D5\u05D6\u05E8 \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9 \u05D0\u05D7\u05E8\u05D9 \u05DB\u05E9\u05DC \u05D6\u05DE\u05E0\u05D9 \u05D1\u05E8\u05E9\u05EA \u05D0\u05D5 \u05D7\u05E8\u05D9\u05D2\u05D4 \u05DE\u05DE\u05D2\u05D1\u05DC\u05EA \u05E7\u05E6\u05D1 (429 / 503), \u05D0\u05D7\u05E8\u05D9 \u05D4\u05DE\u05EA\u05E0\u05D4 \u05E7\u05E6\u05E8\u05D4, \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05D4\u05D9\u05DB\u05E9\u05DC \u05DE\u05D9\u05D3.",
      detailedExplanation: "\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05D1\u05E2\u05E0\u05DF \u05E0\u05EA\u05E7\u05E2\u05D5\u05EA \u05DC\u05E4\u05E2\u05DE\u05D9\u05DD \u05DC-100ms \u05D0\u05D5 \u05E0\u05EA\u05E7\u05DC\u05D5\u05EA \u05D1-rate limit (`HTTP 429`). \u05E2\u05DD exponential backoff \u05DE\u05DE\u05EA\u05D9\u05E0\u05D9\u05DD `200ms`, `400ms`, `800ms` \u05D1\u05D9\u05DF \u05E0\u05D9\u05E1\u05D9\u05D5\u05DF \u05DC\u05E0\u05D9\u05E1\u05D9\u05D5\u05DF, \u05DB\u05DA \u05E9\u05EA\u05E7\u05DC\u05D5\u05EA \u05E8\u05D2\u05E2\u05D9\u05D5\u05EA \u05E0\u05E4\u05EA\u05E8\u05D5\u05EA \u05DE\u05E2\u05E6\u05DE\u05DF \u05D1\u05DC\u05D9 \u05DC\u05D4\u05E6\u05D9\u05E3 \u05D0\u05EA \u05D4\u05E9\u05D9\u05E8\u05D5\u05EA \u05E9\u05D1\u05E6\u05D3 \u05D4\u05E9\u05E0\u05D9.",
      concreteExample: "\u05E2\u05D3 3 \u05E0\u05D9\u05E1\u05D9\u05D5\u05E0\u05D5\u05EA \u05D7\u05D5\u05D6\u05E8\u05D9\u05DD \u05DE\u05D5\u05DC API \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9 \u05DC\u05D1\u05D3\u05D9\u05E7\u05EA \u05D4\u05D5\u05E0\u05D0\u05D4 \u05DB\u05E9\u05DE\u05EA\u05E7\u05D1\u05DC `HTTP 429`, \u05D5\u05E8\u05E7 \u05D0\u05D6 \u05DE\u05E6\u05D9\u05D2\u05D9\u05DD \u05E9\u05D2\u05D9\u05D0\u05D4."
    },
    webhook: {
      shortTip: '\u05D4\u05EA\u05E8\u05D0\u05EA HTTP POST \u05E9\u05E9\u05D9\u05E8\u05D5\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9 \u05E9\u05D5\u05DC\u05D7 \u05DC\u05DB\u05EA\u05D5\u05D1\u05EA \u05D1\u05E9\u05E8\u05EA \u05E9\u05DC\u05E0\u05D5 \u05D1\u05DB\u05DC \u05E4\u05E2\u05DD \u05E9\u05E7\u05D5\u05E8\u05D4 \u05D0\u05D9\u05E8\u05D5\u05E2 (\u05DB\u05DE\u05D5 "\u05D4\u05EA\u05E9\u05DC\u05D5\u05DD \u05D4\u05E6\u05DC\u05D9\u05D7" \u05D0\u05D5 "\u05E0\u05E4\u05EA\u05D7 PR").',
      detailedExplanation: "\u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA Stripe \u05D0\u05D5 \u05D0\u05EA GitHub \u05DB\u05DC \u05D3\u05E7\u05D4 \u05D0\u05DD \u05E7\u05E8\u05D4 \u05DE\u05E9\u05D4\u05D5, \u05E8\u05D5\u05E9\u05DE\u05D9\u05DD \u05D0\u05E6\u05DC\u05DD \u05DB\u05EA\u05D5\u05D1\u05EA callback (`/webhooks/stripe`), \u05D5\u05D4\u05DD \u05E9\u05D5\u05DC\u05D7\u05D9\u05DD POST \u05E2\u05DD \u05D4-payload \u05E9\u05DC \u05D4\u05D0\u05D9\u05E8\u05D5\u05E2 \u05D1\u05E8\u05D2\u05E2 \u05E9\u05D4\u05D5\u05D0 \u05E7\u05D5\u05E8\u05D4.",
      concreteExample: "GitHub \u05E9\u05D5\u05DC\u05D7 webhook \u05DE\u05E1\u05D5\u05D2 `pull_request.synchronize` \u05D1\u05DB\u05DC \u05E4\u05E2\u05DD \u05E9\u05E0\u05D3\u05D7\u05E4\u05D9\u05DD commits \u05D7\u05D3\u05E9\u05D9\u05DD \u05DC-PR."
    },
    cli: {
      shortTip: "\u05E4\u05E7\u05D5\u05D3\u05EA \u05D8\u05E8\u05DE\u05D9\u05E0\u05DC (`npx molecode`, `git`, `gh`) \u05E9\u05E8\u05E6\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05D4-shell, \u05D5\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E4\u05E2\u05D9\u05DC \u05D0\u05D5\u05EA\u05D4 \u05D2\u05DD \u05DE\u05D0\u05D5\u05D8\u05D5\u05DE\u05E6\u05D9\u05D5\u05EA \u05D5\u05DE\u05E1\u05D5\u05DB\u05E0\u05D9 AI.",
      detailedExplanation: "\u05DB\u05DC\u05D9 CLI \u05DE\u05E7\u05D1\u05DC\u05D9\u05DD flags \u05D5\u05D0\u05E8\u05D2\u05D5\u05DE\u05E0\u05D8\u05D9\u05DD \u05DB\u05D8\u05E7\u05E1\u05D8 (`molecode --port 4200`) \u05D5\u05DE\u05D7\u05D6\u05D9\u05E8\u05D9\u05DD exit codes \u05D5\u05E4\u05DC\u05D8 \u05DE\u05D5\u05D1\u05E0\u05D4, \u05D5\u05DC\u05DB\u05DF \u05E7\u05DC \u05D5\u05DE\u05D4\u05D9\u05E8 \u05DC\u05E9\u05DC\u05D1 \u05D0\u05D5\u05EA\u05DD \u2014 \u05D2\u05DD \u05DC\u05DE\u05E4\u05EA\u05D7\u05D9\u05DD \u05D5\u05D2\u05DD \u05DC\u05E1\u05D5\u05DB\u05E0\u05D9 AI.",
      concreteExample: "\u05D4\u05E8\u05E6\u05D4 \u05E9\u05DC `npx molecode` \u05D1\u05DB\u05DC repo \u05E9\u05DC Git \u05DE\u05E4\u05E2\u05D9\u05DC\u05D4 \u05D0\u05EA \u05D4\u05E9\u05E8\u05EA \u05D4\u05DE\u05E7\u05D5\u05DE\u05D9 \u05D5\u05E4\u05D5\u05EA\u05D7\u05EA \u05D0\u05EA \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D4\u05D5\u05D5\u05D9\u05D6\u05D5\u05D0\u05DC\u05D9\u05EA \u05D5\u05D4\u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9\u05EA."
    },
    sdk: {
      shortTip: "\u05E1\u05E4\u05E8\u05D9\u05D9\u05D4 \u05E8\u05E9\u05DE\u05D9\u05EA \u05E9\u05DC \u05E4\u05D5\u05E0\u05E7\u05E6\u05D9\u05D5\u05EA \u05D5\u05DE\u05D7\u05DC\u05E7\u05D5\u05EA \u05E2\u05DD \u05D8\u05D9\u05E4\u05D5\u05E1\u05D9\u05DD (`@microsoft/copilot-sdk`, `@azure/storage-blob`) \u05E9\u05E2\u05D5\u05D8\u05E4\u05EA \u05D0\u05EA \u05D4\u05E4\u05E8\u05D5\u05D8\u05D5\u05E7\u05D5\u05DC \u05D4\u05D2\u05D5\u05DC\u05DE\u05D9 \u05E9\u05DC \u05D4\u05E4\u05DC\u05D8\u05E4\u05D5\u05E8\u05DE\u05D4.",
      detailedExplanation: "\u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05D1\u05E0\u05D5\u05EA \u05D9\u05D3\u05E0\u05D9\u05EA HTTP headers, retries \u05D0\u05D5 \u05D4\u05D5\u05D3\u05E2\u05D5\u05EA JSON-RPC \u05D2\u05D5\u05DC\u05DE\u05D9\u05D5\u05EA, \u05D4-SDK \u05E0\u05D5\u05EA\u05DF \u05E4\u05D5\u05E0\u05E7\u05E6\u05D9\u05D5\u05EA \u05DE\u05D5\u05DB\u05E0\u05D5\u05EA (`joinSession()`, `createCanvas()`) \u05E2\u05DD \u05D8\u05D9\u05E4\u05D5\u05E1\u05D9 TypeScript.",
      concreteExample: "MoleCode \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1-`@microsoft/copilot-sdk/extension` \u05DB\u05D3\u05D9 \u05DC\u05E8\u05E9\u05D5\u05DD \u05D0\u05EA \u05D4-Canvas \u05E9\u05DC\u05D5 \u05D1\u05D7\u05DC\u05D5\u05E0\u05D9\u05EA \u05D4\u05E6\u05D3 \u05E9\u05DC GitHub Copilot."
    },
    pat: {
      shortTip: "token \u05E1\u05D5\u05D3\u05D9 \u05E2\u05DD \u05D4\u05E8\u05E9\u05D0\u05D5\u05EA \u05DE\u05D5\u05D2\u05D1\u05DC\u05D5\u05EA, \u05E9\u05E0\u05D5\u05E6\u05E8 \u05D1-GitHub \u05D0\u05D5 \u05D1-Azure DevOps \u05D5\u05DE\u05D0\u05E4\u05E9\u05E8 \u05DC\u05DB\u05DC\u05D9\u05DD \u05DC\u05D4\u05D6\u05D3\u05D4\u05D5\u05EA \u05DE\u05D5\u05DC APIs \u05D1\u05E9\u05DD \u05D4\u05DE\u05E9\u05EA\u05DE\u05E9, \u05D1\u05DC\u05D9 \u05D4\u05E1\u05D9\u05E1\u05DE\u05D4.",
      detailedExplanation: "\u05D1\u05E0\u05D9\u05D2\u05D5\u05D3 \u05DC\u05E1\u05D9\u05E1\u05DE\u05D4 \u05E9\u05DC \u05D4\u05D7\u05E9\u05D1\u05D5\u05DF \u05DB\u05D5\u05DC\u05D5, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D2\u05D1\u05D9\u05DC PAT \u05DC\u05D4\u05E8\u05E9\u05D0\u05D5\u05EA \u05DE\u05E1\u05D5\u05D9\u05DE\u05D5\u05EA (\u05DB\u05DE\u05D5 `repo` \u05D0\u05D5 `Code Read & Write`) \u05D5\u05DC\u05D1\u05D8\u05DC \u05D0\u05D5\u05EA\u05D5 \u05D1\u05DB\u05DC \u05E8\u05D2\u05E2.",
      concreteExample: "MoleCode \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05EA \u05D1\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05E9\u05DB\u05D1\u05E8 \u05E7\u05D9\u05D9\u05DE\u05EA \u05D1-CLI \u05E9\u05DC `gh` \u05D0\u05D5 \u05D1-Git Credential Manager, \u05DB\u05DA \u05E9\u05DB\u05DE\u05E2\u05D8 \u05D0\u05E3 \u05E4\u05E2\u05DD \u05DC\u05D0 \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05D3\u05D1\u05D9\u05E7 PAT \u05D9\u05D3\u05E0\u05D9\u05EA."
    },
    oauth: {
      shortTip: '\u05D4\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05D4\u05DE\u05D0\u05D5\u05D1\u05D8\u05D7\u05EA \u05E9\u05DC "Sign in with GitHub / Microsoft", \u05E9\u05E0\u05D5\u05EA\u05E0\u05EA \u05DC\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 access token \u05DE\u05D5\u05D2\u05D1\u05DC \u05D1\u05D4\u05E8\u05E9\u05D0\u05D5\u05EA \u05D1\u05DC\u05D9 \u05DC\u05D7\u05E9\u05D5\u05E3 \u05D0\u05EA \u05D4\u05E1\u05D9\u05E1\u05DE\u05D4.',
      detailedExplanation: "\u05D1-OAuth \u05DE\u05D0\u05E9\u05E8\u05D9\u05DD \u05D0\u05EA \u05D4\u05D2\u05D9\u05E9\u05D4 \u05D1\u05D3\u05E3 \u05E9\u05DC \u05D4\u05E1\u05E4\u05E7 \u05D1\u05D3\u05E4\u05D3\u05E4\u05DF, \u05D5\u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05DE\u05E7\u05D1\u05DC\u05EA token \u05E7\u05E6\u05E8-\u05DE\u05D5\u05E2\u05D3 \u05E9\u05DE\u05D5\u05D2\u05D1\u05DC \u05E8\u05E7 \u05DC\u05D4\u05E8\u05E9\u05D0\u05D5\u05EA \u05E9\u05D0\u05D5\u05E9\u05E8\u05D5.",
      concreteExample: "`gh auth login` \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA OAuth \u05DE\u05E1\u05D5\u05D2 device \u05DB\u05D3\u05D9 \u05DC\u05E9\u05DE\u05D5\u05E8 token \u05E9\u05DC GitHub \u05D1\u05E6\u05D5\u05E8\u05D4 \u05DE\u05D0\u05D5\u05D1\u05D8\u05D7\u05EA \u05D1-keychain \u05E9\u05DC \u05DE\u05E2\u05E8\u05DB\u05EA \u05D4\u05D4\u05E4\u05E2\u05DC\u05D4."
    },
    telemetry: {
      shortTip: "\u05D0\u05D5\u05EA\u05D5\u05EA \u05EA\u05E4\u05E2\u05D5\u05DC\u05D9\u05D9\u05DD \u05D7\u05D9\u05D9\u05DD (\u05D6\u05DE\u05E0\u05D9 \u05EA\u05D2\u05D5\u05D1\u05D4, \u05E9\u05D9\u05E2\u05D5\u05E8\u05D9 \u05E9\u05D2\u05D9\u05D0\u05D5\u05EA \u05D5-traces \u05E9\u05DC \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD) \u05E9\u05D4\u05E7\u05D5\u05D3 \u05E4\u05D5\u05DC\u05D8 \u05D1\u05D6\u05DE\u05DF \u05E8\u05D9\u05E6\u05D4, \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D9\u05DA \u05D4\u05D5\u05D0 \u05DE\u05EA\u05E0\u05D4\u05D2 \u05D1-production.",
      detailedExplanation: '\u05D8\u05DC\u05DE\u05D8\u05E8\u05D9\u05D4 \u05E2\u05D5\u05E0\u05D4 \u05E2\u05DC \u05D4\u05E9\u05D0\u05DC\u05D4 "\u05D4\u05D0\u05DD \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D1\u05E8\u05D9\u05D0\u05D4 \u05E2\u05DB\u05E9\u05D9\u05D5, \u05D5\u05DC\u05DE\u05D4 \u05D4\u05D1\u05E7\u05E9\u05D4 \u05D4\u05D6\u05D5 \u05D4\u05D9\u05D9\u05EA\u05D4 \u05D0\u05D9\u05D8\u05D9\u05EA?", \u05D1\u05E2\u05D6\u05E8\u05EA \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05DE\u05D5\u05D1\u05E0\u05D9\u05DD, \u05D4\u05D9\u05E1\u05D8\u05D5\u05D2\u05E8\u05DE\u05D5\u05EA \u05E9\u05DC latency \u05D5\u05DE\u05D6\u05D4\u05D9 \u05D1\u05E7\u05E9\u05D4 \u05E9\u05E2\u05D5\u05D1\u05E8\u05D9\u05DD \u05D1\u05D9\u05DF \u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD.',
      concreteExample: "\u05D4\u05D6\u05E8\u05DE\u05D4 \u05E9\u05DC \u05D4-latency \u05E9\u05DC \u05E6\u05D9\u05D5\u05DF \u05D4\u05D4\u05D5\u05E0\u05D0\u05D4 \u05D5\u05E9\u05DC \u05EA\u05D5\u05E6\u05D0\u05D5\u05EA \u05D4\u05D4\u05D7\u05DC\u05D8\u05D4 \u05DC-Azure Event Hubs \u05D0\u05D5 \u05DC-OpenTelemetry."
    },
    websocket: {
      shortTip: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05E7\u05D1\u05D5\u05E2 \u05D5\u05D3\u05D5-\u05DB\u05D9\u05D5\u05D5\u05E0\u05D9, \u05E9\u05D1\u05D5 \u05D2\u05DD \u05D4\u05D3\u05E4\u05D3\u05E4\u05DF \u05D5\u05D2\u05DD \u05D4\u05E9\u05E8\u05EA \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E9\u05DC\u05D5\u05D7 \u05D4\u05D5\u05D3\u05E2\u05D5\u05EA \u05D4\u05DC\u05D5\u05DA \u05D5\u05E9\u05D5\u05D1 \u05D1\u05DB\u05DC \u05E8\u05D2\u05E2.",
      detailedExplanation: "SSE \u05DE\u05D6\u05E8\u05D9\u05DD \u05E2\u05D3\u05DB\u05D5\u05E0\u05D9\u05DD \u05D7\u05D9\u05D9\u05DD \u05D1\u05DB\u05D9\u05D5\u05D5\u05DF \u05D0\u05D7\u05D3, \u05DE\u05D4\u05E9\u05E8\u05EA \u05DC\u05D3\u05E4\u05D3\u05E4\u05DF, \u05E2\u05DC HTTP \u05E8\u05D2\u05D9\u05DC. WebSockets \u05DE\u05E9\u05D3\u05E8\u05D2\u05D9\u05DD \u05D0\u05EA \u05D4\u05D7\u05D9\u05D1\u05D5\u05E8 \u05DC\u05E6\u05D9\u05E0\u05D5\u05E8 \u05D3\u05D5-\u05DB\u05D9\u05D5\u05D5\u05E0\u05D9 \u05DE\u05DC\u05D0, \u05D1\u05E9\u05D1\u05D9\u05DC \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D5\u05EA \u05DE\u05E8\u05D5\u05D1\u05D5\u05EA \u05DE\u05E9\u05EA\u05EA\u05E4\u05D9\u05DD \u05D0\u05D5 \u05E6'\u05D0\u05D8 \u05D7\u05D9.",
      concreteExample: "\u05E1\u05DE\u05E0\u05D9\u05DD \u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD \u05D1\u05D6\u05DE\u05DF \u05D0\u05DE\u05EA \u05D5\u05DC\u05D5\u05D7\u05D5\u05EA \u05E6\u05D9\u05D5\u05E8 \u05E9\u05D9\u05EA\u05D5\u05E4\u05D9\u05D9\u05DD \u05DE\u05D6\u05E8\u05D9\u05DE\u05D9\u05DD \u05E7\u05D5\u05D0\u05D5\u05E8\u05D3\u05D9\u05E0\u05D8\u05D5\u05EA \u05D3\u05E8\u05DA WebSocket."
    }
  },
  architecture: {
    counts: {
      modules: plural({ one: "\u05DE\u05D5\u05D3\u05D5\u05DC \u05D0\u05D7\u05D3", two: "\u05E9\u05E0\u05D9 \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD", other: "{count} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD" }),
      flows: plural({ one: "\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D7\u05EA", two: "\u05E9\u05EA\u05D9 \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA", other: "{count} \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA" }),
      layers: plural({ one: "\u05E9\u05DB\u05D1\u05D4 \u05D0\u05D7\u05EA", two: "\u05E9\u05EA\u05D9 \u05E9\u05DB\u05D1\u05D5\u05EA", other: "{count} \u05E9\u05DB\u05D1\u05D5\u05EA" })
    },
    overlays: {
      change: {
        count: plural({ one: "{count} \u05D4\u05E9\u05EA\u05E0\u05D4", other: "{count} \u05D4\u05E9\u05EA\u05E0\u05D5" }),
        title: "\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05D4\u05E9\u05EA\u05E0\u05D5"
      },
      planned: {
        count: plural({ one: "{count} \u05DE\u05EA\u05D5\u05DB\u05E0\u05DF", other: "{count} \u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD" }),
        title: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD"
      },
      improvements: {
        count: plural({ one: "{count} \u05E0\u05E7\u05D5\u05D3\u05D4 \u05D7\u05DE\u05D4", other: "{count} \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA" }),
        title: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8"
      }
    },
    diveInto: "\u05E6\u05DC\u05D9\u05DC\u05D4 \u05D0\u05DC {name}",
    diveIn: "\u05E6\u05DC\u05D9\u05DC\u05D4 \u05E4\u05E0\u05D9\u05DE\u05D4",
    hintZoomInToEnter: "\u05DE\u05DE\u05E9\u05D9\u05DB\u05D9\u05DD \u05DC\u05D4\u05D2\u05D3\u05D9\u05DC \u05DB\u05D3\u05D9 \u05DC\u05D4\u05D9\u05DB\u05E0\u05E1 \u05D0\u05DC {name}",
    hintZoomOutToGoUp: "\u05DE\u05DE\u05E9\u05D9\u05DB\u05D9\u05DD \u05DC\u05D4\u05E7\u05D8\u05D9\u05DF \u05DB\u05D3\u05D9 \u05DC\u05E2\u05DC\u05D5\u05EA \u05E9\u05DB\u05D1\u05D4",
    levelCaption: {
      in: "\u05D1\u05EA\u05D5\u05DA {name}",
      up: "\u05D7\u05D6\u05E8\u05D4 \u05D0\u05DC {name}",
      top: "\u05D7\u05D6\u05E8\u05D4 \u05D0\u05DC \u05DB\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA"
    },
    relations: {
      calls: "\u05DE\u05E9\u05DE\u05E9\u05EA \u05DB\u05D0\u05DF",
      calledBy: "\u05DE\u05E9\u05EA\u05DE\u05E9\u05EA \u05D1\u05D6\u05D5",
      beside: "\u05E9\u05DB\u05E0\u05D4"
    },
    flyTo: "\u05DE\u05E2\u05D1\u05E8 \u05D0\u05DC {name}",
    system: {
      kinds: {
        actor: "\u05DE\u05EA\u05D7\u05D9\u05DC \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4",
        store: "\u05E9\u05D5\u05DE\u05E8 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
        external: "\u05E9\u05D9\u05E8\u05D5\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9"
      },
      nodeTitle: "{kind}: {name}",
      zoneTitle: "\u05E8\u05E5 \u05D1\u05EA\u05D5\u05DA {name}",
      linkTitle: "{from} \u2190 {to}: {label}",
      flowChipTitle: "\u05DC\u05E2\u05E7\u05D5\u05D1 \u05D0\u05D7\u05E8\u05D9 {title} \u05E9\u05DC\u05D1 \u05D0\u05D7\u05E8 \u05E9\u05DC\u05D1"
    },
    entry: {
      startsHere: "\u05DE\u05EA\u05D7\u05D9\u05DC \u05DB\u05D0\u05DF",
      from: "\u05DE\u05EA\u05D5\u05DA {name}",
      more: plural({ one: "\u05E2\u05D5\u05D3 \u05DB\u05E0\u05D9\u05E1\u05D4 \u05D0\u05D7\u05EA", two: "\u05E2\u05D5\u05D3 \u05E9\u05EA\u05D9 \u05DB\u05E0\u05D9\u05E1\u05D5\u05EA", other: "\u05E2\u05D5\u05D3 {count} \u05DB\u05E0\u05D9\u05E1\u05D5\u05EA" }),
      moreTitle: "\u05DE\u05EA\u05D7\u05D9\u05DC \u05D2\u05DD \u05DE: {names}",
      outsideTitle: "\u05E9\u05D5\u05DD \u05D3\u05D1\u05E8 \u05D1\u05E7\u05D5\u05D3 \u05DC\u05D0 \u05D0\u05D5\u05DE\u05E8 \u05D0\u05D9\u05DA \u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5 \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4, \u05D5\u05DC\u05DB\u05DF \u05D4\u05D9\u05D0 \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05D1\u05DE\u05E7\u05D5\u05DD \u05E9\u05D0\u05E3 \u05E9\u05DB\u05D1\u05D4 \u05D1\u05D4 \u05DC\u05D0 \u05E7\u05D5\u05E8\u05D0\u05EA \u05D0\u05DC\u05D9\u05D5",
      sources: {
        http_route: "\u05D1\u05E7\u05E9\u05EA API",
        ui_action: "\u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1\u05DE\u05E1\u05DA",
        cli_command: "\u05E4\u05E7\u05D5\u05D3\u05D4 \u05D1\u05D8\u05E8\u05DE\u05D9\u05E0\u05DC",
        mcp_tool: "\u05E2\u05D5\u05D6\u05E8 AI",
        event_consumer: "\u05D4\u05D5\u05D3\u05E2\u05D4 \u05E0\u05DB\u05E0\u05E1\u05EA",
        scheduled_job: "\u05EA\u05D6\u05DE\u05D5\u05DF",
        orchestrator: "\u05D4\u05E4\u05E2\u05DC\u05EA \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4",
        outside: "\u05DE\u05D1\u05D7\u05D5\u05E5"
      },
      sourceTitle: plural({
        one: "\u05DB\u05D0\u05DF \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5: {label}, \u05DE\u05E1\u05E2 \u05D0\u05D7\u05D3. \u05D4\u05E6\u05D2\u05EA\u05D5",
        two: "\u05DB\u05D0\u05DF \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5: {label}, \u05E9\u05E0\u05D9 \u05DE\u05E1\u05E2\u05D5\u05EA. \u05D4\u05E6\u05D2\u05EA \u05D4\u05E2\u05D9\u05E7\u05E8\u05D9",
        other: "\u05DB\u05D0\u05DF \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05D4\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5: {label}, {count} \u05DE\u05E1\u05E2\u05D5\u05EA. \u05D4\u05E6\u05D2\u05EA \u05D4\u05E2\u05D9\u05E7\u05E8\u05D9"
      }),
      callerTitle: "{name} \u05E7\u05D5\u05E8\u05D0\u05EA \u05DC\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5 \u05DE\u05DB\u05D0\u05DF. \u05D1\u05D7\u05D9\u05E8\u05EA {name}",
      step: "\u05E9\u05DC\u05D1 {count} \u05D1\u05DE\u05E1\u05E2"
    },
    callUses: "{from} \u05DE\u05E9\u05EA\u05DE\u05E9\u05EA \u05D1-{to}",
    reading: {
      title: "\u05E7\u05D5\u05E8\u05D0\u05D9\u05DD \u05D0\u05EA {repo} \u05D1\u05E2\u05D6\u05E8\u05EA AI",
      phase: plural({
        one: "\u05DE\u05D1\u05D9\u05E0\u05D9\u05DD \u05DE\u05D4 \u05D4\u05E7\u05D5\u05D1\u05E5 \u05E9\u05DC\u05D5 \u05E2\u05D5\u05E9\u05D4",
        two: "\u05DE\u05D1\u05D9\u05E0\u05D9\u05DD \u05D0\u05D9\u05DA \u05E9\u05E0\u05D9 \u05D4\u05E7\u05D1\u05E6\u05D9\u05DD \u05E9\u05DC\u05D5 \u05DE\u05EA\u05D7\u05D1\u05E8\u05D9\u05DD",
        other: "\u05DE\u05D1\u05D9\u05E0\u05D9\u05DD \u05D0\u05D9\u05DA {count} \u05D4\u05E7\u05D1\u05E6\u05D9\u05DD \u05E9\u05DC\u05D5 \u05DE\u05EA\u05D7\u05D1\u05E8\u05D9\u05DD \u05D6\u05D4 \u05DC\u05D6\u05D4"
      }),
      waitNote: "\u05D4\u05DE\u05E4\u05D4 \u05EA\u05D5\u05E4\u05D9\u05E2 \u05D1\u05E8\u05D2\u05E2 \u05E9\u05D4-AI \u05D9\u05D1\u05D9\u05DF \u05D0\u05EA \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05D4\u05D0\u05DE\u05D9\u05EA\u05D9\u05D9\u05DD \u05E9\u05DC {repo}, \u05DB\u05D3\u05D9 \u05E9\u05DC\u05D0 \u05EA\u05E8\u05D0\u05D5 \u05E0\u05D9\u05D7\u05D5\u05E9.",
      revising: "\u05DE\u05E9\u05E4\u05E8\u05D9\u05DD \u05D0\u05EA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 (\u05E1\u05D1\u05D1 {attempt} \u05DE\u05EA\u05D5\u05DA {max})",
      showRough: "\u05DC\u05D4\u05E6\u05D9\u05D2 \u05DE\u05E4\u05D4 \u05D2\u05E1\u05D4 \u05D1\u05D9\u05E0\u05EA\u05D9\u05D9\u05DD",
      longer: "\u05D6\u05D4 \u05DC\u05D5\u05E7\u05D7 \u05D9\u05D5\u05EA\u05E8 \u05D6\u05DE\u05DF \u05DE\u05D4\u05E8\u05D2\u05D9\u05DC, \u05D5\u05D4\u05DE\u05E4\u05D4 \u05EA\u05D5\u05E4\u05D9\u05E2 \u05D1\u05E8\u05D2\u05E2 \u05E9\u05EA\u05D4\u05D9\u05D4 \u05DE\u05D5\u05DB\u05E0\u05D4",
      roughMeanwhile: "\u05DE\u05E4\u05D4 \u05D2\u05E1\u05D4 \u05D1\u05D9\u05E0\u05EA\u05D9\u05D9\u05DD, \u05D5\u05D4\u05E9\u05DE\u05D5\u05EA \u05D1\u05D4 \u05D4\u05DD \u05E0\u05D9\u05D7\u05D5\u05E9\u05D9\u05DD",
      updatingTitle: "\u05DE\u05E2\u05D3\u05DB\u05E0\u05D9\u05DD \u05D0\u05EA \u05D4\u05DE\u05E4\u05D4 \u05D1\u05E2\u05D6\u05E8\u05EA AI",
      updatingPhase: "\u05D4\u05DE\u05E4\u05D4 \u05D4\u05D6\u05D5 \u05E0\u05E9\u05D0\u05E8\u05EA \u05E2\u05D3 \u05E9\u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D4\u05D7\u05D3\u05E9\u05D4 \u05E9\u05DC \u05D4-AI \u05EA\u05D4\u05D9\u05D4 \u05DE\u05D5\u05DB\u05E0\u05D4",
      pictureTitle: "\u05DE\u05E6\u05D9\u05D9\u05E8\u05D9\u05DD \u05D0\u05EA \u05EA\u05DE\u05D5\u05E0\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05E9\u05DC {repo}",
      picturePhase: "\u05D4\u05DE\u05E4\u05D4 \u05DE\u05D5\u05DB\u05E0\u05D4, \u05D5\u05EA\u05DE\u05D5\u05E0\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D1\u05D6\u05DE\u05DF \u05E8\u05D9\u05E6\u05D4 \u05EA\u05D2\u05D9\u05E2 \u05DE\u05D9\u05D3 \u05D0\u05D7\u05E8\u05D9\u05D4",
      pictureFailedTitle: "\u05E2\u05D3\u05D9\u05D9\u05DF \u05D0\u05D9\u05DF \u05EA\u05DE\u05D5\u05E0\u05D4 \u05E9\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D1\u05D6\u05DE\u05DF \u05E8\u05D9\u05E6\u05D4",
      pictureFailed: "\u05D4\u05DE\u05E4\u05D4 \u05DE\u05D5\u05DB\u05E0\u05D4, \u05D0\u05D1\u05DC \u05D4-AI \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D9\u05D7 \u05D4\u05E4\u05E2\u05DD \u05DC\u05E6\u05D9\u05D9\u05E8 \u05D0\u05EA \u05EA\u05DE\u05D5\u05E0\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05E9\u05DC {repo}",
      ready: "\u05D4\u05DE\u05E4\u05D4 \u05DE\u05D5\u05DB\u05E0\u05D4: \u05D4-AI \u05D4\u05D1\u05D9\u05DF \u05D0\u05EA \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05D4\u05D0\u05DE\u05D9\u05EA\u05D9\u05D9\u05DD \u05E9\u05DC {repo}.",
      roughTitle: "\u05DE\u05E4\u05D4 \u05D2\u05E1\u05D4, \u05D1\u05DC\u05D9 AI",
      roughTag: "\u05DE\u05E4\u05D4 \u05D2\u05E1\u05D4",
      retryFailed: "\u05D4-AI \u05DC\u05D0 \u05D9\u05DB\u05D5\u05DC \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05DB\u05E8\u05D2\u05E2. \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05DB\u05DC\u05D9 \u05D4-AI \u05D1\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA.",
      roughUnavailable: "\u05DC\u05D0 \u05D4\u05D5\u05D2\u05D3\u05E8 \u05DB\u05DC\u05D9 AI, \u05D5\u05DC\u05DB\u05DF \u05D4\u05E9\u05DE\u05D5\u05EA \u05D1\u05D4 \u05D4\u05DD \u05E0\u05D9\u05D7\u05D5\u05E9\u05D9\u05DD",
      roughFailed: "\u05D4-AI \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D9\u05D7 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D0\u05EA {repo} \u05D4\u05E4\u05E2\u05DD"
    },
    neighbouringLayers: "\u05E9\u05DB\u05D1\u05D5\u05EA \u05E9\u05DB\u05E0\u05D5\u05EA",
    zoomControls: "\u05E9\u05DC\u05D9\u05D8\u05D4 \u05D1\u05D6\u05D5\u05DD \u05E9\u05DC \u05D4\u05DE\u05E4\u05D4",
    zoomOut: "\u05D4\u05E7\u05D8\u05E0\u05D4",
    zoomIn: "\u05D4\u05D2\u05D3\u05DC\u05D4",
    fitToView: "\u05D4\u05EA\u05D0\u05DE\u05D4 \u05DC\u05EA\u05E6\u05D5\u05D2\u05D4",
    sections: {
      flows: "\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA",
      modules: "\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD"
    },
    allFlows: plural({ one: "\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D7\u05EA", two: "\u05E9\u05EA\u05D9 \u05D4\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA", other: "\u05DB\u05DC {count} \u05D4\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA" }),
    openCodeFor: "\u05E4\u05EA\u05D9\u05D7\u05EA \u05D4\u05E7\u05D5\u05D3 \u05E9\u05DC {name}",
    viewCode: "\u05D4\u05E6\u05D2\u05EA \u05D4\u05E7\u05D5\u05D3",
    sheets: {
      kinds: {
        change: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD",
        planned: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF",
        improvements: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD",
        coverage: "\u05E7\u05D5\u05D3 \u05DE\u05EA",
        draft: "\u05D8\u05D9\u05D5\u05D8\u05D4"
      },
      addedBadge: "+ \u05E0\u05D5\u05E1\u05E3",
      removedBadge: "\u2212 \u05D4\u05D5\u05E1\u05E8",
      what: "\u05DE\u05D4",
      why: "\u05DC\u05DE\u05D4",
      moreItems: "\u05D5\u05E2\u05D5\u05D3 {count}"
    }
  },
  mapMenu: {
    ariaLabel: "\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA \u05E2\u05D1\u05D5\u05E8 {name}",
    callTitle: "{from} \u2190 {to}",
    kinds: {
      layer: "\u05E9\u05DB\u05D1\u05D4",
      module: "\u05DE\u05D5\u05D3\u05D5\u05DC",
      call: "\u05E7\u05E8\u05D9\u05D0\u05D4",
      map: "\u05DE\u05E4\u05D4"
    },
    groups: {
      navigate: "\u05E0\u05D9\u05D5\u05D5\u05D8",
      layers: "\u05E9\u05DB\u05D1\u05D5\u05EA \u05EA\u05E6\u05D5\u05D2\u05D4",
      copy: "\u05D4\u05E2\u05EA\u05E7\u05D4",
      map: "\u05DE\u05E4\u05D4"
    },
    items: {
      diveIn: "\u05E6\u05DC\u05D9\u05DC\u05D4 \u05E4\u05E0\u05D9\u05DE\u05D4",
      goUp: "\u05E2\u05DC\u05D9\u05D9\u05D4 \u05E8\u05DE\u05D4 \u05D0\u05D7\u05EA",
      viewCode: "\u05D4\u05E6\u05D2\u05EA \u05D4\u05E7\u05D5\u05D3",
      ask: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05D6\u05D4",
      askCall: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D4\u05D6\u05D5",
      askCallFrom: "\u05E9\u05D0\u05DC\u05D4 \u05D0\u05D9\u05DA {from} \u05E7\u05D5\u05E8\u05D0\u05EA \u05DC{to}",
      goTo: "\u05DE\u05E2\u05D1\u05E8 \u05D0\u05DC {name}",
      changes: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD",
      improvements: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD",
      deadCode: "\u05E7\u05D5\u05D3 \u05DE\u05EA",
      copyName: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05D4\u05E9\u05DD",
      copyPath: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05D4\u05E0\u05EA\u05D9\u05D1",
      copyFilePath: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05E0\u05EA\u05D9\u05D1 \u05D4\u05E7\u05D5\u05D1\u05E5",
      copyCall: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4",
      copyLink: "\u05D4\u05E2\u05EA\u05E7\u05EA \u05E7\u05D9\u05E9\u05D5\u05E8 \u05DC\u05DE\u05E7\u05D5\u05DD \u05D4\u05D6\u05D4",
      fitToView: "\u05D4\u05EA\u05D0\u05DE\u05D4 \u05DC\u05EA\u05E6\u05D5\u05D2\u05D4",
      settings: "\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA\u2026"
    },
    copied: "\u05D4\u05D5\u05E2\u05EA\u05E7 \u05DC\u05DC\u05D5\u05D7",
    copyFailed: "\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05D4\u05E2\u05EA\u05D9\u05E7 \u05DC\u05DC\u05D5\u05D7"
  },
  design: {
    summary: {
      topLevel: "\u05D4\u05E8\u05DE\u05D4 \u05D4\u05E2\u05DC\u05D9\u05D5\u05E0\u05D4",
      addLayer: '\u05D4\u05D5\u05E1\u05E4\u05EA "{name}" \u05D0\u05DC {parent}',
      splitLayer: '\u05E4\u05D9\u05E6\u05D5\u05DC "{name}" \u05DC\u05E9\u05DB\u05D1\u05D5\u05EA: {parts}',
      mergeLayers: '\u05D0\u05D9\u05D7\u05D5\u05D3 {layers} \u05DC\u05E9\u05DB\u05D1\u05D4 "{name}"',
      renameLayer: '\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05E9\u05DD \u05DE-"{from}" \u05DC-"{to}"',
      moveModule: "\u05D4\u05E2\u05D1\u05E8\u05EA {module} \u05D0\u05DC {to}",
      removeLayer: '\u05D4\u05E1\u05E8\u05EA "{name}"',
      addCall: "{from} \u05EA\u05E7\u05E8\u05D0 \u05DC-{to}",
      removeCall: "{from} \u05EA\u05E4\u05E1\u05D9\u05E7 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05DC-{to}",
      changeBehaviour: "{name}: {what}",
      behaviourPublic: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D1\u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05E9\u05DC {name}"
    },
    errors: {
      unknownOp: "MoleCode \u05DC\u05D0 \u05DE\u05DB\u05D9\u05E8 \u05D0\u05EA \u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05E2\u05D9\u05E6\u05D5\u05D1 \u05D4\u05D6\u05D4.",
      nothingToUndo: "\u05D0\u05D9\u05DF \u05DE\u05D4 \u05DC\u05D1\u05D8\u05DC: \u05DB\u05DA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D4\u05EA\u05D7\u05D9\u05DC\u05D4.",
      unknownEdit: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05D1\u05D8\u05D9\u05D5\u05D8\u05D4.",
      noDraft: "\u05D0\u05D9\u05DF \u05D8\u05D9\u05D5\u05D8\u05D4 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4.",
      draftEmpty: "\u05DC\u05D0 \u05E0\u05E9\u05D0\u05E8\u05D5 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05D8\u05D9\u05D5\u05D8\u05D4.",
      intentEmpty: "\u05E7\u05D5\u05D3\u05DD \u05E6\u05E8\u05D9\u05DA \u05DC\u05EA\u05D0\u05E8 \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9.",
      behaviourEmpty: "\u05E6\u05E8\u05D9\u05DA \u05DC\u05D5\u05DE\u05E8 \u05D1\u05DB\u05DE\u05D4 \u05DE\u05D9\u05DC\u05D9\u05DD \u05DE\u05D4 \u05DE\u05E9\u05EA\u05E0\u05D4.",
      unknownLayer: '\u05D1\u05DE\u05E4\u05D4 \u05DB\u05D1\u05E8 \u05D0\u05D9\u05DF \u05E9\u05DB\u05D1\u05D4 \u05D1\u05E9\u05DD "{subject}".',
      rootNotAllowed: "\u05D0\u05D9 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E0\u05D5\u05EA \u05DB\u05DA \u05D0\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05DB\u05D5\u05DC\u05D4.",
      nameRequired: "\u05E6\u05E8\u05D9\u05DA \u05DC\u05EA\u05EA \u05E9\u05DD.",
      nameTooLong: "\u05D4\u05E9\u05DD \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05D9\u05D5\u05EA \u05E7\u05E6\u05E8 \u05DE-60 \u05EA\u05D5\u05D5\u05D9\u05DD.",
      nameTaken: '\u05DB\u05D1\u05E8 \u05D9\u05E9 \u05DB\u05D0\u05DF \u05E9\u05DB\u05D1\u05D4 \u05D1\u05E9\u05DD "{subject}".',
      purposeTooLong: "\u05D4\u05D8\u05E7\u05E1\u05D8 \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05D9\u05D5\u05EA \u05E7\u05E6\u05E8 \u05DE-240 \u05EA\u05D5\u05D5\u05D9\u05DD.",
      notSiblings: "\u05D6\u05D4 \u05E2\u05D5\u05D1\u05D3 \u05E8\u05E7 \u05D1\u05D9\u05DF \u05E9\u05DB\u05D1\u05D5\u05EA \u05E9\u05E0\u05DE\u05E6\u05D0\u05D5\u05EA \u05D6\u05D5 \u05DC\u05E6\u05D3 \u05D6\u05D5.",
      sameLayer: "\u05E9\u05DB\u05D1\u05D4 \u05DC\u05D0 \u05D9\u05DB\u05D5\u05DC\u05D4 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05DC\u05E2\u05E6\u05DE\u05D4.",
      callExists: "\u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D4\u05D6\u05D5 \u05DB\u05D1\u05E8 \u05D1\u05DE\u05E4\u05D4.",
      callMissing: "\u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D4\u05D6\u05D5 \u05DC\u05D0 \u05D1\u05DE\u05E4\u05D4.",
      splitNeedsTwo: "\u05E4\u05D9\u05E6\u05D5\u05DC \u05E6\u05E8\u05D9\u05DA \u05E9\u05E0\u05D9 \u05D7\u05DC\u05E7\u05D9\u05DD.",
      splitEmptyPart: "\u05DB\u05DC \u05D7\u05DC\u05E7 \u05E6\u05E8\u05D9\u05DA \u05DC\u05E4\u05D7\u05D5\u05EA \u05E8\u05DB\u05D9\u05D1 \u05D0\u05D7\u05D3.",
      splitIncomplete: "\u05DB\u05DC \u05E8\u05DB\u05D9\u05D1 \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05D9\u05D5\u05EA \u05D1\u05D0\u05D7\u05D3 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD: {subject}.",
      splitUnknownMember: '"{subject}" \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5.',
      splitOverlap: '"{subject}" \u05E0\u05DE\u05E6\u05D0 \u05D1\u05E9\u05E0\u05D9 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD.',
      mergeNeedsTwo: "\u05E6\u05E8\u05D9\u05DA \u05DC\u05D1\u05D7\u05D5\u05E8 \u05DC\u05E4\u05D7\u05D5\u05EA \u05E9\u05DB\u05D1\u05D4 \u05D0\u05D7\u05EA \u05DC\u05D0\u05D9\u05D7\u05D5\u05D3.",
      moduleUnknown: "\u05D0\u05E3 \u05E9\u05DB\u05D1\u05D4 \u05DC\u05D0 \u05DE\u05D7\u05D6\u05D9\u05E7\u05D4 \u05D0\u05EA {subject}.",
      moduleAlreadyThere: "{subject} \u05DB\u05D1\u05E8 \u05E0\u05DE\u05E6\u05D0 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5.",
      renameUnchanged: "\u05D6\u05D4 \u05DB\u05D1\u05E8 \u05D4\u05E9\u05DD \u05E9\u05DC\u05D4.",
      draftFailed: "\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05E9\u05E8\u05D8\u05D8 \u05D0\u05EA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1.",
      draftCancelled: "\u05E0\u05E2\u05E6\u05E8. \u05E9\u05D5\u05DD \u05D3\u05D1\u05E8 \u05DC\u05D0 \u05D4\u05E9\u05EA\u05E0\u05D4.",
      draftUnclear: "MoleCode \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D9\u05D7 \u05DC\u05D4\u05E4\u05D5\u05DA \u05D0\u05EA \u05D6\u05D4 \u05DC\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E0\u05E1\u05D5\u05EA \u05DC\u05E0\u05E1\u05D7 \u05D0\u05EA \u05D6\u05D4 \u05D0\u05D7\u05E8\u05EA.",
      scopeOffLevel: "\u05DE\u05D4 \u05E9\u05D1\u05D7\u05E8\u05EA \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05D1\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05DE\u05E9\u05D4\u05D5 \u05DB\u05D0\u05DF, \u05D0\u05D5 \u05DC\u05E2\u05D1\u05D5\u05E8 \u05DC\u05E8\u05DE\u05D4 \u05E9\u05D1\u05D4 \u05D4\u05D5\u05D0 \u05E0\u05DE\u05E6\u05D0.",
      draftStale: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D4\u05D6\u05D5 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05DE\u05EA\u05D0\u05D9\u05DE\u05D4 \u05DC\u05DE\u05E4\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E8\u05D8\u05D8 \u05D0\u05D5\u05EA\u05D4 \u05E9\u05D5\u05D1, \u05D0\u05D5 \u05DC\u05D1\u05D8\u05DC \u05D0\u05D5\u05EA\u05D4 \u05D5\u05DC\u05D4\u05EA\u05D7\u05D9\u05DC \u05D8\u05D9\u05D5\u05D8\u05D4 \u05D7\u05D3\u05E9\u05D4.",
      mapRegrouped: "\u05D4\u05E9\u05DB\u05D1\u05D5\u05EA \u05D1\u05DE\u05E4\u05D4 \u05E1\u05D5\u05D3\u05E8\u05D5 \u05DE\u05D7\u05D3\u05E9 \u05DE\u05D0\u05D6 \u05E9\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E9\u05D5\u05E8\u05D8\u05D8\u05D4. \u05DB\u05D3\u05D9 \u05DC\u05D1\u05E0\u05D5\u05EA \u05D0\u05D5\u05EA\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E4\u05D4 \u05DB\u05E4\u05D9 \u05E9\u05D4\u05D9\u05D0 \u05E2\u05DB\u05E9\u05D9\u05D5, \u05E6\u05E8\u05D9\u05DA \u05DC\u05E9\u05E8\u05D8\u05D8 \u05D0\u05D5\u05EA\u05D4 \u05E9\u05D5\u05D1.",
      noCommit: "MoleCode \u05DC\u05D0 \u05DE\u05D5\u05E6\u05D0 \u05D0\u05EA \u05D4-commit \u05E9\u05D4\u05DE\u05E4\u05D4 \u05DE\u05E6\u05D9\u05D2\u05D4, \u05D0\u05D6 \u05D0\u05D9\u05DF \u05E2\u05DC \u05DE\u05D4 \u05DC\u05D1\u05E0\u05D5\u05EA. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05D0\u05EA \u05D4\u05DE\u05D0\u05D2\u05E8 \u05E9\u05D5\u05D1 \u05D5\u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1.",
      codeMoved: "\u05D4\u05E7\u05D5\u05D3 \u05D4\u05E9\u05EA\u05E0\u05D4 \u05DE\u05D0\u05D6 \u05E9\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E9\u05D5\u05E8\u05D8\u05D8\u05D4. \u05DB\u05D3\u05D9 \u05DC\u05D1\u05E0\u05D5\u05EA \u05D0\u05D5\u05EA\u05D4 \u05E2\u05DC \u05D4\u05E7\u05D5\u05D3 \u05D4\u05E2\u05D3\u05DB\u05E0\u05D9, \u05E6\u05E8\u05D9\u05DA \u05DC\u05E9\u05E8\u05D8\u05D8 \u05D0\u05D5\u05EA\u05D4 \u05E9\u05D5\u05D1.",
      draftChanged: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D4\u05E9\u05EA\u05E0\u05EA\u05D4 \u05D1\u05D6\u05DE\u05DF \u05E9\u05E2\u05D1\u05D3\u05E0\u05D5 \u05E2\u05DC\u05D9\u05D4. \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D4\u05E1\u05EA\u05DB\u05DC \u05E2\u05DC\u05D9\u05D4 \u05E9\u05D5\u05D1 \u05D5\u05DC\u05E0\u05E1\u05D5\u05EA \u05E2\u05D5\u05D3 \u05E4\u05E2\u05DD.",
      draftElsewhere: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E9\u05DC\u05DA \u05E0\u05DE\u05E6\u05D0\u05EA \u05D1-{subject}. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E2\u05D1\u05D5\u05E8 \u05DC\u05E9\u05DD \u05DB\u05D3\u05D9 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05D5\u05EA\u05D4, \u05D0\u05D5 \u05DC\u05D1\u05D8\u05DC \u05D0\u05D5\u05EA\u05D4 \u05D5\u05DC\u05D4\u05EA\u05D7\u05D9\u05DC \u05DB\u05D0\u05DF \u05D8\u05D9\u05D5\u05D8\u05D4 \u05D7\u05D3\u05E9\u05D4.",
      mapChanged: "\u05D4\u05DE\u05E4\u05D4 \u05D4\u05E9\u05EA\u05E0\u05EA\u05D4 \u05D1\u05D6\u05DE\u05DF \u05E9\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E9\u05D5\u05E8\u05D8\u05D8\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1.",
      badRequest: "MoleCode \u05DC\u05D0 \u05D4\u05E6\u05DC\u05D9\u05D7 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D0\u05EA \u05D4\u05D1\u05E7\u05E9\u05D4.",
      editsConflict: "\u05E9\u05E0\u05D9 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E1\u05D5\u05EA\u05E8\u05D9\u05DD \u05D6\u05D4 \u05D0\u05EA \u05D6\u05D4. \u05E6\u05E8\u05D9\u05DA \u05DC\u05D5\u05D5\u05EA\u05E8 \u05E2\u05DC \u05D0\u05D7\u05D3 \u05DE\u05D4\u05DD."
    },
    marks: {
      newLayer: "+ \u05E9\u05DB\u05D1\u05D4 \u05D7\u05D3\u05E9\u05D4",
      splitPart: "+ \u05DE\u05EA\u05D5\u05DA {name}",
      merged: "+ \u05DE\u05D0\u05D5\u05D7\u05D3\u05EA",
      members: plural({ one: "\u05E8\u05DB\u05D9\u05D1 \u05D0\u05D7\u05D3", two: "\u05E9\u05E0\u05D9 \u05E8\u05DB\u05D9\u05D1\u05D9\u05DD", other: "{count} \u05E8\u05DB\u05D9\u05D1\u05D9\u05DD" }),
      rename: "{from} \u2190 {to}",
      remove: "\u05DC\u05D4\u05E1\u05E8\u05D4",
      split: plural({ one: "\u05E4\u05D9\u05E6\u05D5\u05DC", two: "\u05E4\u05D9\u05E6\u05D5\u05DC \u05DC\u05E9\u05EA\u05D9\u05D9\u05DD", other: "\u05E4\u05D9\u05E6\u05D5\u05DC \u05DC-{count}" }),
      merge: "\u05DE\u05EA\u05D0\u05D7\u05D3\u05EA \u05DC\u05EA\u05D5\u05DA {name}",
      moveIn: "+ {module}",
      moveOut: "{module} \u2190 {to}",
      openReason: "{summary}. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05DC\u05DE\u05D4, \u05D5\u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05D0\u05D5 \u05DC\u05D4\u05E1\u05D9\u05E8."
    },
    draft: {
      fromEarlierProposals: "\u05D4\u05D4\u05E6\u05E2\u05D5\u05EA \u05D4\u05E7\u05D5\u05D3\u05DE\u05D5\u05EA \u05E9\u05DC\u05DA, \u05DE\u05E7\u05D5\u05D1\u05E6\u05D5\u05EA \u05D1\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D0\u05D7\u05EA."
    },
    bar: {
      label: "\u05D8\u05D9\u05D5\u05D8\u05EA \u05E2\u05D9\u05E6\u05D5\u05D1",
      understood: "\u05D4\u05D1\u05E0\u05EA\u05D9:",
      inYourWords: "\u05E0\u05E9\u05DE\u05E8\u05D4 \u05D1\u05DE\u05D9\u05DC\u05D9\u05DD \u05E9\u05DC\u05DA. \u05DB\u05D3\u05D9 \u05DC\u05E9\u05E8\u05D8\u05D8 \u05D0\u05D5\u05EA\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E4\u05D4, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D2\u05D3\u05D9\u05E8 \u05E1\u05E4\u05E7 AI \u05D1\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA.",
      revising: "\u05DE\u05E9\u05E8\u05D8\u05D8\u05D9\u05DD \u05D0\u05EA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4\u2026",
      changes: plural({ one: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D0\u05D7\u05D3", two: "\u05E9\u05E0\u05D9 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD", other: "{count} \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD" }),
      reviewCue: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05E1\u05D9\u05DE\u05D5\u05DF \u05E2\u05DC \u05D4\u05DE\u05E4\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05DC\u05DE\u05D4, \u05D5\u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05D0\u05D5 \u05DC\u05D4\u05E1\u05D9\u05E8 \u05D0\u05D5\u05EA\u05D5",
      showOn: "\u05D4\u05E6\u05D2\u05D4 \u05D1-{name}",
      compare: "\u05D4\u05E9\u05D5\u05D5\u05D0\u05D4 \u05DC\u05DE\u05E4\u05D4 \u05DB\u05E4\u05D9 \u05E9\u05D4\u05D9\u05D0",
      compareHint: "\u05D4\u05E9\u05D5\u05D5\u05D0\u05D4 \u05E9\u05DC \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05DC\u05DE\u05E4\u05D4 \u05DB\u05E4\u05D9 \u05E9\u05D4\u05D9\u05D0 \u05E2\u05DB\u05E9\u05D9\u05D5 (\\)",
      now: "\u05E2\u05DB\u05E9\u05D9\u05D5",
      draft: "\u05D8\u05D9\u05D5\u05D8\u05D4",
      build: "\u05D9\u05E6\u05D9\u05E8\u05EA PR",
      building: "\u05D1\u05D5\u05E0\u05D9\u05DD\u2026",
      buildHint: "\u05E1\u05D5\u05DB\u05DF \u05D1\u05D5\u05E0\u05D4 \u05D1\u05D3\u05D9\u05D5\u05E7 \u05D0\u05EA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D4\u05D6\u05D5 \u05D5\u05E4\u05D5\u05EA\u05D7 PR (Ctrl+Enter)",
      buildBranch: "\u05D1\u05E0\u05D9\u05D9\u05D4 \u05D1-branch",
      buildBranchHint: "\u05DC\u05DE\u05D0\u05D2\u05E8 \u05D4\u05D6\u05D4 \u05D0\u05D9\u05DF \u05DC\u05D0\u05DF \u05DC\u05E4\u05EA\u05D5\u05D7 PR: \u05E1\u05D5\u05DB\u05DF \u05D1\u05D5\u05E0\u05D4 \u05D1\u05D3\u05D9\u05D5\u05E7 \u05D0\u05EA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D4\u05D6\u05D5 \u05D1-branch \u05D7\u05D3\u05E9 (Ctrl+Enter)",
      discard: "\u05DE\u05D7\u05D9\u05E7\u05EA \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4",
      discarded: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E0\u05DE\u05D7\u05E7\u05D4",
      stale: "\u05D4\u05DE\u05E4\u05D4 \u05E9\u05D5\u05E8\u05D8\u05D8\u05D4 \u05DE\u05D7\u05D3\u05E9, \u05D5\u05DC\u05DB\u05DF \u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05DE\u05EA\u05D0\u05D9\u05DE\u05D4 \u05DC\u05D4.",
      redraw: "\u05DC\u05E9\u05E8\u05D8\u05D8 \u05E9\u05D5\u05D1",
      undo: "\u05D1\u05D9\u05D8\u05D5\u05DC",
      undoHint: "\u05D7\u05D6\u05E8\u05D4 \u05DC\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E9\u05DC\u05E4\u05E0\u05D9 \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D0\u05D7\u05E8\u05D5\u05DF (Ctrl+Z)",
      undone: "\u05D7\u05D6\u05E8\u05E0\u05D5 \u05DC\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E9\u05DC\u05E4\u05E0\u05D9 \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D0\u05D7\u05E8\u05D5\u05DF",
      stillSaving: "\u05E8\u05E7 \u05E8\u05D2\u05E2: \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D0\u05D7\u05E8\u05D5\u05DF \u05E9\u05DC\u05DB\u05DD \u05D1\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E2\u05D3\u05D9\u05D9\u05DF \u05E0\u05E9\u05DE\u05E8.",
      empty: "\u05DB\u05DC \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D4\u05D5\u05E1\u05E8\u05D5. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D8\u05DC \u05DB\u05D3\u05D9 \u05DC\u05D4\u05D7\u05D6\u05D9\u05E8 \u05D0\u05EA \u05D4\u05D0\u05D7\u05E8\u05D5\u05DF, \u05D0\u05D5 \u05DC\u05EA\u05D0\u05E8 \u05E9\u05D9\u05E0\u05D5\u05D9 \u05D7\u05D3\u05E9.",
      nothingToBuild: "\u05D0\u05D9\u05DF \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05D4 \u05DC\u05D1\u05E0\u05D5\u05EA: \u05DB\u05DC \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D4\u05D5\u05E1\u05E8\u05D5",
      handEditsLost: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05D4\u05D7\u05D3\u05E9\u05D4 \u05DE\u05E9\u05DE\u05D9\u05D8\u05D4 \u05D0\u05EA \u05DE\u05D4 \u05E9\u05E9\u05E8\u05D8\u05D8\u05EA: {list}. \u05D1\u05D9\u05D8\u05D5\u05DC \u05DE\u05D7\u05D6\u05D9\u05E8 \u05D0\u05D5\u05EA\u05D5."
    },
    tweaks: {
      removeCall: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05D0\u05EA \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05DE-{from} \u05D0\u05DC {to}",
      connect: "\u05DC\u05E9\u05E8\u05D8\u05D8 \u05E7\u05E8\u05D9\u05D0\u05D4 \u05DE-{name}",
      connectHint: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D2\u05E8\u05D5\u05E8 \u05D0\u05DC \u05D4\u05E9\u05DB\u05D1\u05D4 \u05E9-{name} \u05E6\u05E8\u05D9\u05DB\u05D4 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05DC\u05D4, \u05D0\u05D5 \u05DC\u05DC\u05D7\u05D5\u05E5 \u05DB\u05D0\u05DF \u05D5\u05D0\u05D6 \u05DC\u05D1\u05D7\u05D5\u05E8 \u05D0\u05D5\u05EA\u05D4",
      connecting: "\u05D1\u05D7\u05E8\u05D5 \u05D0\u05EA \u05D4\u05E9\u05DB\u05D1\u05D4 \u05E9-{name} \u05E6\u05E8\u05D9\u05DB\u05D4 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05DC\u05D4. Esc \u05DE\u05E4\u05E1\u05D9\u05E7.",
      connectTo: "\u05E9-{from} \u05EA\u05E7\u05E8\u05D0 \u05DC-{to}"
    },
    also: {
      chipOne: "\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC {name}",
      chipMany: plural({ one: "\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC \u05D7\u05DC\u05E7 \u05D0\u05D7\u05D3", two: "\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC \u05E9\u05E0\u05D9 \u05D7\u05DC\u05E7\u05D9\u05DD", other: "\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC {count} \u05D7\u05DC\u05E7\u05D9\u05DD" }),
      chipHint: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D9\u05E6\u05D8\u05E8\u05DA \u05E7\u05D5\u05D3 \u05D2\u05DD \u05D1\u05DE\u05E7\u05D5\u05DE\u05D5\u05EA \u05D0\u05D7\u05E8\u05D9\u05DD \u05D1\u05DE\u05E4\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05D9\u05E4\u05D4, \u05D5\u05DC\u05D4\u05D7\u05DC\u05D9\u05D8 \u05D0\u05DD \u05D4\u05D1\u05E0\u05D9\u05D9\u05D4 \u05EA\u05E9\u05E0\u05D4 \u05D0\u05D5\u05EA\u05DD.",
      title: "\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC",
      intro: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D9\u05E6\u05D8\u05E8\u05DA \u05E7\u05D5\u05D3 \u05D2\u05DD \u05D1\u05D7\u05DC\u05E7\u05D9\u05DD \u05D4\u05D0\u05DC\u05D4, \u05E9\u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0\u05D9\u05DD \u05D1\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5. MoleCode \u05D1\u05D5\u05D3\u05E7 \u05E9\u05D4\u05D1\u05E0\u05D9\u05D9\u05D4 \u05DC\u05D0 \u05E0\u05D5\u05D2\u05E2\u05EA \u05D1\u05D7\u05DC\u05E7 \u05E2\u05D3 \u05E9\u05EA\u05DB\u05DC\u05DC\u05D5 \u05D0\u05D5\u05EA\u05D5.",
      where: "\u05D1\u05EA\u05D5\u05DA {path}",
      show: "\u05D4\u05E6\u05D2\u05D4",
      showHint: "\u05D4\u05E6\u05D2\u05EA {name} \u05D1\u05DE\u05E4\u05D4",
      include: "\u05DC\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05D5\u05EA\u05D5",
      cardDot: plural({ one: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E6\u05E8\u05D9\u05DB\u05D4 \u05E7\u05D5\u05D3 \u05D2\u05DD \u05D1\u05D7\u05DC\u05E7 \u05D0\u05D7\u05D3 \u05DB\u05D0\u05DF", two: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E6\u05E8\u05D9\u05DB\u05D4 \u05E7\u05D5\u05D3 \u05D2\u05DD \u05D1\u05E9\u05E0\u05D9 \u05D7\u05DC\u05E7\u05D9\u05DD \u05DB\u05D0\u05DF", other: "\u05D4\u05D8\u05D9\u05D5\u05D8\u05D4 \u05E6\u05E8\u05D9\u05DB\u05D4 \u05E7\u05D5\u05D3 \u05D2\u05DD \u05D1-{count} \u05D7\u05DC\u05E7\u05D9\u05DD \u05DB\u05D0\u05DF" }),
      missing: "\u05D4\u05D7\u05DC\u05E7 \u05D4\u05D6\u05D4 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05DE\u05D5\u05E4\u05D9\u05E2 \u05D1\u05DE\u05E4\u05D4, \u05D5\u05D4\u05D1\u05E0\u05D9\u05D9\u05D4 \u05E2\u05D3\u05D9\u05D9\u05DF \u05DC\u05D0 \u05E0\u05D5\u05D2\u05E2\u05EA \u05D1\u05E7\u05D1\u05E6\u05D9\u05DD \u05E9\u05DC\u05D5.",
      earlier: "\u05D4\u05D5\u05E9\u05D0\u05E8 \u05D1\u05D7\u05D5\u05E5 \u05E7\u05D5\u05D3\u05DD: \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05DE\u05D6\u05DB\u05D9\u05E8 \u05D0\u05D5\u05EA\u05D5, \u05D5\u05DC\u05DB\u05DF \u05D4\u05D1\u05E0\u05D9\u05D9\u05D4 \u05DE\u05DE\u05E9\u05D9\u05DB\u05D4 \u05DC\u05D0 \u05DC\u05D2\u05E2\u05EA \u05D1\u05D5, \u05D0\u05DC\u05D0 \u05D0\u05DD \u05EA\u05D0\u05E4\u05E9\u05E8\u05D5.",
      askedAgain: "\u05DB\u05D3\u05D0\u05D9 \u05DC\u05D4\u05E6\u05D9\u05E5 \u05E9\u05D5\u05D1 \u05D1'\u05DE\u05E9\u05E4\u05D9\u05E2 \u05D2\u05DD \u05E2\u05DC': \u05D4\u05E1\u05D9\u05D1\u05D4 \u05D0\u05D5 \u05D4\u05E7\u05D5\u05D3 \u05D4\u05E9\u05EA\u05E0\u05D5 \u05E2\u05D1\u05D5\u05E8 {list}, \u05D5\u05DC\u05DB\u05DF \u05D4\u05D1\u05E0\u05D9\u05D9\u05D4 \u05DC\u05D0 \u05EA\u05E9\u05E0\u05D4 \u05D0\u05D5\u05EA\u05D5 \u05E2\u05D3 \u05E9\u05EA\u05D0\u05E9\u05E8\u05D5 \u05E9\u05D5\u05D1.",
      close: "\u05E1\u05D2\u05D9\u05E8\u05D4"
    },
    popover: {
      why: "\u05DC\u05DE\u05D4:",
      noReason: "\u05D1\u05D9\u05E7\u05E9\u05EA \u05D0\u05EA \u05D6\u05D4 \u05D1\u05DE\u05D9\u05DC\u05D9\u05DD \u05E9\u05DC\u05DA.",
      takes: " \u05DE\u05E7\u05D1\u05DC\u05EA \u05D0\u05EA ",
      listSeparator: ", ",
      keep: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05E8",
      kept: "\u05D4\u05D5\u05E9\u05D0\u05E8",
      drop: "\u05DC\u05D4\u05E1\u05D9\u05E8",
      dropHint: "\u05D4\u05E1\u05E8\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4 (Delete)",
      rename: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E9\u05DD",
      renameLabel: "\u05E9\u05DD \u05D7\u05D3\u05E9",
      renameSave: "\u05E9\u05DE\u05D9\u05E8\u05D4",
      byUser: "\u05E9\u05E8\u05D8\u05D8\u05EA \u05D0\u05EA \u05D6\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E4\u05D4.",
      close: "\u05E1\u05D2\u05D9\u05E8\u05D4"
    }
  },
  navigator: {
    overlayShort: {
      change: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD",
      planned: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF",
      improvements: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD",
      coverage: "\u05E7\u05D5\u05D3 \u05DE\u05EA",
      journeys: "\u05DE\u05E1\u05E2\u05D5\u05EA",
      externalServices: "\u05D7\u05D9\u05E6\u05D5\u05E0\u05D9"
    },
    coach: {
      label: "\u05D0\u05D9\u05DA \u05D4\u05DE\u05E4\u05D4 \u05E2\u05D5\u05D1\u05D3\u05EA",
      title: "\u05D0\u05D9\u05DA \u05DC\u05D7\u05E7\u05D5\u05E8 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3",
      dismiss: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05DE\u05D3\u05E8\u05D9\u05DA",
      step1Lead: "\u05DB\u05DC \u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05D5\u05D0 \u05E9\u05DB\u05D1\u05D4 \u05D0\u05D7\u05EA",
      step1: "{lead} \u05D1\u05E7\u05D5\u05D3, \u05D5\u05D4\u05D7\u05D9\u05E6\u05D9\u05DD \u05DE\u05E8\u05D0\u05D9\u05DD \u05D0\u05D9\u05D6\u05D5 \u05E9\u05DB\u05D1\u05D4 \u05E7\u05D5\u05E8\u05D0\u05EA \u05DC\u05D0\u05D9\u05D6\u05D5.",
      step2Lead: "\u05E6\u05DC\u05D9\u05DC\u05D4 \u05E4\u05E0\u05D9\u05DE\u05D4:",
      step2: "{lead} \u05DC\u05D7\u05D9\u05E6\u05D4 \u05DB\u05E4\u05D5\u05DC\u05D4 \u05E2\u05DC \u05E9\u05DB\u05D1\u05D4, \u05D0\u05D5 \u05D4\u05D2\u05D3\u05DC\u05D4 \u05DE\u05E2\u05DC\u05D9\u05D4 (\u05E6\u05D1\u05D9\u05D8\u05D4, \u05D0\u05D5 {key} + \u05D2\u05DC\u05D9\u05DC\u05D4).",
      step3Lead: "\u05E9\u05DB\u05D1\u05D5\u05EA \u05D6\u05DB\u05D5\u05DB\u05D9\u05EA",
      step3: "\u05D1\u05DB\u05DC \u05E8\u05DE\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D3\u05DC\u05D9\u05E7 {lead} \u05DB\u05DE\u05D5 {changes}.",
      gotIt: "\u05D4\u05D1\u05E0\u05EA\u05D9"
    },
    youAreHere: "\u05D4\u05DE\u05D9\u05E7\u05D5\u05DD \u05E9\u05DC\u05DA",
    changed: "\u05D4\u05E9\u05EA\u05E0\u05D4",
    fewer: "\u05E4\u05D7\u05D5\u05EA",
    showAll: "\u05D4\u05DB\u05D5\u05DC ({count})",
    architectureLayers: "\u05E9\u05DB\u05D1\u05D5\u05EA \u05D4\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4",
    systemLayers: "\u05E9\u05DB\u05D1\u05D5\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
    glassLabel: "\u05D6\u05DB\u05D5\u05DB\u05D9\u05EA: {name}",
    opacityLabel: "\u05E9\u05E7\u05D9\u05E4\u05D5\u05EA: {name}",
    peekingBase: "\u05DE\u05D5\u05E6\u05D2 \u05D4\u05D1\u05E1\u05D9\u05E1",
    compareWithBase: "\u05D4\u05E9\u05D5\u05D5\u05D0\u05D4 \u05DC\u05D1\u05E1\u05D9\u05E1",
    whereYouAreLabel: "\u05D4\u05DE\u05D9\u05E7\u05D5\u05DD \u05E9\u05DC\u05DA: {path}",
    whereYouAre: "\u05D4\u05DE\u05D9\u05E7\u05D5\u05DD \u05E9\u05DC\u05DA",
    howToExplore: "\u05D0\u05D9\u05DA \u05DC\u05E0\u05D5\u05D5\u05D8",
    closePanel: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D7\u05DC\u05D5\u05E0\u05D9\u05EA \u05D4\u05E0\u05D9\u05D5\u05D5\u05D8",
    data: "\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
    repositoryFallback: "\u05D4\u05E8\u05D9\u05E4\u05D5",
    empty: {
      title: "\u05D0\u05D9\u05DF \u05DB\u05D0\u05DF \u05DE\u05D4 \u05DC\u05DE\u05E4\u05D5\u05EA",
      reason: "\u05D1-{name} \u05D0\u05D9\u05DF \u05E7\u05D5\u05D3 \u05E9-MoleCode \u05D9\u05D5\u05D3\u05E2 \u05DC\u05E7\u05E8\u05D5\u05D0: \u05D0\u05D9\u05DF \u05D1\u05D4 \u05E7\u05D5\u05D1\u05E6\u05D9 \u05DE\u05E7\u05D5\u05E8 \u05D1\u05E9\u05E4\u05D4 \u05E9\u05D4\u05D5\u05D0 \u05DE\u05DB\u05D9\u05E8.",
      recentTitle: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E4\u05EA\u05D5\u05D7 \u05D1\u05DE\u05E7\u05D5\u05DD \u05D0\u05D7\u05D3 \u05DE\u05D0\u05DC\u05D4",
      noRecent: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E4\u05EA\u05D5\u05D7 repo \u05D0\u05D5 \u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05DE\u05D4\u05DE\u05D7\u05DC\u05D9\u05E3 \u05E9\u05D1\u05E8\u05D0\u05E9 \u05D4\u05DE\u05E1\u05DA."
    },
    pathSeparator: " \u2039 ",
    close: "\u05E1\u05D2\u05D9\u05E8\u05D4",
    foldLevel: "\u05D4\u05E6\u05D2\u05EA \u05D4\u05E0\u05EA\u05D9\u05D1 \u05D1\u05DC\u05D1\u05D3 \u05D1\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5",
    unfoldLevel: plural({
      one: "\u05D4\u05E6\u05D2\u05EA \u05D4\u05E9\u05DB\u05D1\u05D4 \u05D1\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5",
      other: "\u05D4\u05E6\u05D2\u05EA \u05DB\u05DC {count} \u05D4\u05E9\u05DB\u05D1\u05D5\u05EA \u05D1\u05E8\u05DE\u05D4 \u05D4\u05D6\u05D5"
    }),
    collapse: "\u05E6\u05DE\u05E6\u05D5\u05DD",
    layersHere: plural({ one: "\u05E9\u05DB\u05D1\u05D4 \u05D0\u05D7\u05EA \u05DB\u05D0\u05DF", other: "{count} \u05E9\u05DB\u05D1\u05D5\u05EA \u05DB\u05D0\u05DF" }),
    glassStrength: "\u05D6\u05DB\u05D5\u05DB\u05D9\u05EA {name}: {percent}%",
    peekHint: "\u05DC\u05D7\u05D9\u05E6\u05D4 \u05DE\u05DE\u05D5\u05E9\u05DB\u05EA \u05DC\u05D4\u05E6\u05E6\u05D4 \u05D1\u05D1\u05E1\u05D9\u05E1; \u05DC\u05D7\u05D9\u05E6\u05D4 \u05E7\u05E6\u05E8\u05D4 \u05DC\u05D4\u05E9\u05D0\u05E8\u05EA\u05D5",
    compare: "\u05D4\u05E9\u05D5\u05D5\u05D0\u05D4",
    peekShort: "\u05D1\u05E1\u05D9\u05E1"
  },
  walkthrough: {
    entry: "\u05E1\u05D9\u05D5\u05E8 \u05DE\u05D5\u05D3\u05E8\u05DA",
    entryTitle: "\u05E6\u05E4\u05D9\u05D9\u05D4 \u05D1\u05E8\u05D9\u05E6\u05D4 \u05DE\u05D3\u05D5\u05DE\u05D4, \u05E6\u05E2\u05D3 \u05D0\u05D7\u05E8 \u05E6\u05E2\u05D3, \u05E2\u05DD \u05D4\u05D7\u05E4\u05E8\u05E4\u05E8\u05EA \u05DB\u05DE\u05D3\u05E8\u05D9\u05DB\u05D4",
    label: "\u05E1\u05D9\u05D5\u05E8 \u05DE\u05D5\u05D3\u05E8\u05DA",
    exit: "\u05D9\u05E6\u05D9\u05D0\u05D4 \u05DE\u05D4\u05E1\u05D9\u05D5\u05E8 (Esc)",
    starts: {
      title: "\u05DE\u05D0\u05D9\u05E4\u05D4 \u05E0\u05EA\u05D7\u05D9\u05DC?",
      lead: "\u05D1\u05D7\u05E8\u05D5 \u05D0\u05D9\u05E4\u05D4 \u05E8\u05D9\u05E6\u05D4 \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4, \u05D5\u05D0\u05E8\u05D0\u05D4 \u05DC\u05DB\u05DD \u05DE\u05D4 \u05E7\u05D5\u05E8\u05D4 \u05D1\u05D4, \u05E6\u05E2\u05D3 \u05D0\u05D7\u05E8 \u05E6\u05E2\u05D3.",
      finding: "\u05DE\u05D0\u05EA\u05E8\u05D9\u05DD \u05D0\u05D9\u05E4\u05D4 \u05D4\u05DB\u05D5\u05DC \u05D1\u05D0\u05DE\u05EA \u05DE\u05EA\u05D7\u05D9\u05DC\u2026",
      none: "\u05E2\u05D5\u05D3 \u05DC\u05D0 \u05DE\u05E6\u05D0\u05EA\u05D9 \u05DE\u05E7\u05D5\u05DD \u05E9\u05D1\u05D5 \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05D4\u05D6\u05D5 \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4.",
      failed: "\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05EA\u05D9 \u05DC\u05D4\u05DB\u05D9\u05DF \u05D0\u05EA \u05D4\u05E1\u05D9\u05D5\u05E8. \u05E0\u05E1\u05D5 \u05E9\u05D5\u05D1 \u05D1\u05E2\u05D5\u05D3 \u05E8\u05D2\u05E2."
    },
    kinds: {
      ui_action: "\u05DE\u05D9\u05E9\u05D4\u05D5 \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D1\u05DE\u05E1\u05DA",
      http_route: "\u05DE\u05D2\u05D9\u05E2\u05D4 \u05D1\u05E7\u05E9\u05D4",
      cli_command: "\u05DE\u05E8\u05D9\u05E6\u05D9\u05DD \u05E4\u05E7\u05D5\u05D3\u05D4",
      mcp_tool: "\u05E1\u05D5\u05DB\u05DF AI \u05DE\u05D1\u05E7\u05E9",
      event_consumer: "\u05DE\u05D2\u05D9\u05E2\u05D4 \u05E2\u05D1\u05D5\u05D3\u05D4",
      scheduled_job: "\u05DC\u05E4\u05D9 \u05DC\u05D5\u05D7 \u05D6\u05DE\u05E0\u05D9\u05DD",
      orchestrator: "\u05D7\u05DC\u05E7 \u05D0\u05D7\u05E8 \u05DE\u05D1\u05E7\u05E9"
    },
    inputs: {
      lead: "\u05EA\u05E0\u05D5 \u05DC\u05D9 \u05D3\u05D5\u05D2\u05DE\u05D4 \u05D5\u05D0\u05E2\u05E7\u05D5\u05D1 \u05D0\u05D7\u05E8\u05D9\u05D4 \u05E2\u05D3 \u05D4\u05E1\u05D5\u05E3. \u05DC\u05D7\u05D9\u05E6\u05D4 \u05E2\u05DC Enter \u05EA\u05E9\u05EA\u05DE\u05E9 \u05D1\u05D3\u05D5\u05D2\u05DE\u05D4 \u05E9\u05DC\u05D9.",
      start: "\u05D9\u05D5\u05E6\u05D0\u05D9\u05DD \u05DC\u05D3\u05E8\u05DA",
      back: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D4\u05EA\u05D7\u05DC\u05D4 \u05D0\u05D7\u05E8\u05D5\u05EA"
    },
    walk: {
      stepOf: "\u05E6\u05E2\u05D3 {number} \u05DE\u05EA\u05D5\u05DA {total}",
      inLayer: "\u05D1-{name}",
      dataNow: "\u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05E2\u05DB\u05E9\u05D9\u05D5",
      preparing: "\u05DE\u05DB\u05D9\u05E0\u05D9\u05DD \u05D4\u05E1\u05D1\u05E8 \u05DE\u05E4\u05D5\u05E8\u05D8 \u05E2\u05DD \u05D4\u05D3\u05D5\u05D2\u05DE\u05D4 \u05E9\u05DC\u05DB\u05DD\u2026",
      dontWait: "\u05DC\u05D4\u05EA\u05D7\u05D9\u05DC \u05E2\u05DB\u05E9\u05D9\u05D5 \u05D1\u05DC\u05D9 \u05DC\u05D7\u05DB\u05D5\u05EA",
      next: "\u05D4\u05D1\u05D0",
      nextKey: "\u05D4\u05D1\u05D0 (\u2190)",
      back: "\u05D4\u05E7\u05D5\u05D3\u05DD",
      backKey: "\u05D4\u05E7\u05D5\u05D3\u05DD (\u2192)",
      finish: "\u05DC\u05E1\u05D9\u05D5\u05DD",
      play: "\u05E0\u05D9\u05D2\u05D5\u05DF \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9",
      pause: "\u05D4\u05E9\u05D4\u05D9\u05D4",
      ask: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05E2\u05DC \u05D4\u05E6\u05E2\u05D3 \u05D4\u05D6\u05D4",
      turn: "\u05DC\u05E4\u05E0\u05D5\u05EA \u05DC\u05DB\u05D0\u05DF",
      turnTitle: "\u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D9\u05DA \u05D4\u05E8\u05D9\u05E6\u05D4 \u05DE\u05E1\u05EA\u05D9\u05D9\u05DE\u05EA \u05D0\u05DD \u05D4\u05D9\u05D0 \u05E4\u05D5\u05E0\u05D4 \u05DB\u05D0\u05DF"
    },
    end: {
      title: "\u05D6\u05D5 \u05DB\u05DC \u05D4\u05E8\u05D9\u05E6\u05D4",
      turnTitle: "\u05D0\u05DD \u05D4\u05E8\u05D9\u05E6\u05D4 \u05D4\u05D9\u05D9\u05EA\u05D4 \u05E4\u05D5\u05E0\u05D4 \u05DC\u05E9\u05DD",
      backTo: "\u05D7\u05D6\u05E8\u05D4 \u05DC\u05E6\u05E2\u05D3 {number}",
      turnedAt: "\u05D1\u05E6\u05E2\u05D3 {number} \u05D4\u05E8\u05D9\u05E6\u05D4 \u05E4\u05E0\u05EA\u05D4 \u05DC\u05D3\u05E8\u05DA \u05D4\u05D0\u05D7\u05E8\u05EA:",
      again: "\u05DC\u05E0\u05E1\u05D5\u05EA \u05E0\u05E7\u05D5\u05D3\u05EA \u05D4\u05EA\u05D7\u05DC\u05D4 \u05D0\u05D7\u05E8\u05EA",
      done: "\u05E1\u05D9\u05D5\u05DD"
    }
  },
  api: {
    errors: {
      requestFailed: "\u05D4\u05D1\u05E7\u05E9\u05D4 \u05E0\u05DB\u05E9\u05DC\u05D4 ({status})"
    },
    ask: {
      noResponse: "\u05D4\u05E1\u05E4\u05E7 \u05DC\u05D0 \u05D4\u05D7\u05D6\u05D9\u05E8 \u05EA\u05E9\u05D5\u05D1\u05D4.",
      demoAnswer: "\u05D4\u05E8\u05DB\u05D9\u05D1 \u05DE\u05E8\u05DB\u05D6 \u05D0\u05EA \u05D6\u05E8\u05D9\u05DE\u05EA \u05D4\u05D0\u05D9\u05DE\u05D5\u05EA \u05D5\u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05E2\u05D1\u05D5\u05E8 {element}: \u05E7\u05E8\u05D9\u05D0\u05D4 \u05E0\u05DB\u05E0\u05E1\u05EA \u05E2\u05D5\u05D1\u05E8\u05EA \u05D3\u05E8\u05DA \u05E9\u05DB\u05D1\u05EA \u05D4\u05EA\u05D9\u05D0\u05D5\u05DD, \u05DE\u05E4\u05E2\u05D9\u05DC\u05D4 \u05D1\u05D3\u05D9\u05E7\u05EA \u05E1\u05D9\u05DB\u05D5\u05DF \u05E1\u05D9\u05E0\u05DB\u05E8\u05D5\u05E0\u05D9\u05EA \u05D5\u05DE\u05EA\u05E2\u05D3\u05EA \u05E8\u05E9\u05D5\u05DE\u05D5\u05EA \u05DE\u05D0\u05D5\u05D6\u05E0\u05D5\u05EA \u05DC\u05E4\u05E0\u05D9 \u05E4\u05E0\u05D9\u05D9\u05D4 \u05DC\u05E9\u05E2\u05E8 \u05D4\u05EA\u05E9\u05DC\u05D5\u05DE\u05D9\u05DD \u05D4\u05D7\u05D9\u05E6\u05D5\u05E0\u05D9."
    },
    agentRun: {
      completed: "\u05D4\u05D5\u05E9\u05DC\u05DD",
      working: "\u05D1\u05E2\u05D1\u05D5\u05D3\u05D4\u2026",
      demo: {
        openedPr: "\u05E0\u05E4\u05EA\u05D7 PR #{number} \u05D5\u05D4\u05DE\u05E4\u05D4 \u05D4\u05D7\u05D9\u05D4 \u05E2\u05D1\u05E8\u05D4 \u05DC-diff \u05E9\u05DC \u05D4-PR",
        appliedLocally: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D4\u05D5\u05D7\u05DC\u05D5 \u05D1\u05D4\u05E6\u05DC\u05D7\u05D4 \u05E2\u05DC \u05D4\u05E7\u05D5\u05D3 \u05D4\u05DE\u05E7\u05D5\u05DE\u05D9",
        createdWorktree: "\u05E0\u05D5\u05E6\u05E8 branch \u05DE\u05D1\u05D5\u05D3\u05D3 \u05D1-worktree: {branch}",
        executedChanges: plural({
          one: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05D1\u05D9\u05E6\u05E2 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05E7\u05D5\u05D1\u05E5 \u05D0\u05D7\u05D3",
          two: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05D1\u05D9\u05E6\u05E2 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05E9\u05E0\u05D9 \u05E7\u05D1\u05E6\u05D9\u05DD",
          other: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05D1\u05D9\u05E6\u05E2 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1-{count} \u05E7\u05D1\u05E6\u05D9\u05DD"
        }),
        verifiedBuild: "\u05D4-build \u05D5\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D4\u05D9\u05D7\u05D9\u05D3\u05D4 \u05E2\u05D1\u05E8\u05D5",
        createdPr: "\u05E0\u05D5\u05E6\u05E8 pull request #{number} \u05D1-GitHub",
        syncedLocal: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05E1\u05D5\u05E0\u05DB\u05E8\u05E0\u05D5 \u05DC\u05E2\u05D5\u05EA\u05E7 \u05D4\u05DE\u05E7\u05D5\u05DE\u05D9"
      }
    },
    merge: {
      demoMerged: "\u05D4-PR #{number} \u05DE\u05D5\u05D6\u05D2 ({method}).",
      merged: "\u05D4-pull request \u05DE\u05D5\u05D6\u05D2."
    },
    aiTest: {
      demoVerified: "\u05D4\u05D7\u05D9\u05D1\u05D5\u05E8 \u05DC\u05DE\u05D5\u05D3\u05DC \u05D0\u05D5\u05DE\u05EA \u05D5\u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05EA\u05E9\u05D5\u05D1\u05D4 \u05DE\u05D5\u05D1\u05E0\u05D9\u05EA.",
      ok: "\u05E1\u05E4\u05E7 \u05D4-AI \u05E2\u05E0\u05D4 \u05DB\u05DE\u05D5 \u05E9\u05E6\u05E8\u05D9\u05DA.",
      rejected: "\u05D4\u05E1\u05E4\u05E7 \u05D3\u05D7\u05D4 \u05D0\u05EA \u05E4\u05E8\u05D8\u05D9 \u05D4\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA.",
      unverified: "\u05DC\u05D0 \u05E0\u05D9\u05EA\u05DF \u05DC\u05D0\u05DE\u05EA \u05D0\u05EA \u05D4\u05D7\u05D9\u05D1\u05D5\u05E8 \u05DC-AI \u2014 \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05D4\u05E8\u05E9\u05EA \u05D0\u05D5 \u05D0\u05EA \u05D4\u05E9\u05E8\u05EA."
    },
    forgeTest: {
      demoGithub: "\u05DE\u05D7\u05D5\u05D1\u05E8 \u05DC-{host} (\u05D4\u05E8\u05E9\u05D0\u05D5\u05EA repo \u05D5-PR \u05E4\u05E2\u05D9\u05DC\u05D5\u05EA).",
      demoAzdo: "\u05DE\u05D7\u05D5\u05D1\u05E8 \u05DC-{org} \u05D3\u05E8\u05DA Git Credential Manager.",
      ok: "\u05D4\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05DC\u05E9\u05D9\u05E8\u05D5\u05EA \u05D4-Git \u05D0\u05D5\u05DE\u05EA\u05D4.",
      missing: "\u05D0\u05D9\u05DF \u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u05DC\u05E9\u05D9\u05E8\u05D5\u05EA \u05D4-Git.",
      unverified: "\u05DC\u05D0 \u05E0\u05D9\u05EA\u05DF \u05DC\u05D1\u05D3\u05D5\u05E7 \u05D0\u05EA \u05E4\u05E8\u05D8\u05D9 \u05D4\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA \u2014 \u05DB\u05D3\u05D0\u05D9 \u05DC\u05E0\u05E1\u05D5\u05EA \u05E9\u05D5\u05D1."
    },
    integrations: {
      registeredIn: "MoleCode \u05E0\u05E8\u05E9\u05DD \u05D1-{name}.",
      removedFrom: "MoleCode \u05D4\u05D5\u05E1\u05E8 \u05DE-{name}.",
      installedFor: "\u05D4\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D4 \u05E9\u05DC MoleCode \u05D4\u05D5\u05EA\u05E7\u05E0\u05D4 \u05E2\u05D1\u05D5\u05E8 {tool}.",
      removedFor: "\u05D4\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D4 \u05E9\u05DC MoleCode \u05D4\u05D5\u05E1\u05E8\u05D4 \u05DE-{tool}."
    }
  },
  fallback: {
    system: {
      handlesTwo: "{repo} \u2014 \u05DE\u05D0\u05E4\u05E9\u05E8 {first} \u05D5\u05D2\u05DD {second}, \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4.",
      runsOne: "{repo} \u2014 \u05DE\u05D0\u05E4\u05E9\u05E8 {first}, \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4.",
      narrative: "{repo} \u2014 \u05DE\u05EA\u05D0\u05DD \u05D0\u05EA {stages} \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4.",
      narrativeChanged: plural({
        one: "{repo} \u2014 \u05DE\u05EA\u05D0\u05DD \u05D0\u05EA {stages} \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4 (\u05D0\u05D6\u05D5\u05E8 \u05D0\u05D7\u05D3 \u05D4\u05E9\u05EA\u05E0\u05D4 \u05D1-diff \u05D4\u05D6\u05D4).",
        two: "{repo} \u2014 \u05DE\u05EA\u05D0\u05DD \u05D0\u05EA {stages} \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4 (\u05E9\u05E0\u05D9 \u05D0\u05D6\u05D5\u05E8\u05D9\u05DD \u05D4\u05E9\u05EA\u05E0\u05D5 \u05D1-diff \u05D4\u05D6\u05D4).",
        other: "{repo} \u2014 \u05DE\u05EA\u05D0\u05DD \u05D0\u05EA {stages} \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4 ({count} \u05D0\u05D6\u05D5\u05E8\u05D9\u05DD \u05D4\u05E9\u05EA\u05E0\u05D5 \u05D1-diff \u05D4\u05D6\u05D4)."
      }),
      coreWorkflows: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05D4\u05DC\u05D9\u05D1\u05D4 \u05E9\u05DC \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4"
    },
    concepts: {
      usedIn: "\u05DE\u05E9\u05DE\u05E9 \u05D1\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD \u05E9\u05DC {repo}."
    },
    externalSystems: {
      "azure-eventhub": "Event Hubs",
      "service-bus": "Service Bus",
      "blob-storage": "blob storage",
      "sql-database": "\u05DE\u05E1\u05D3 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD SQL",
      kusto: "Kusto",
      "cosmos-nosql": "Cosmos DB",
      "redis-cache": "Redis",
      "key-vault": "Key Vault",
      "ai-provider": "\u05DE\u05D5\u05D3\u05DC\u05D9 AI",
      github: "GitHub",
      "azure-devops": "Azure DevOps",
      "git-vcs": "Git",
      filesystem: "\u05E7\u05D1\u05E6\u05D9\u05DD \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD",
      "http-api": "\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9 web"
    },
    externalSystemNouns: {
      "azure-eventhub": "Event Hubs",
      "service-bus": "Service Bus",
      "blob-storage": "blob storage",
      "sql-database": "\u05DE\u05E1\u05D3 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD SQL",
      kusto: "Kusto",
      "cosmos-nosql": "Cosmos DB",
      "redis-cache": "Redis",
      "key-vault": "Key Vault",
      "ai-provider": "\u05DE\u05D5\u05D3\u05DC\u05D9 AI",
      github: "GitHub",
      "azure-devops": "Azure DevOps",
      "git-vcs": "Git",
      filesystem: "\u05E7\u05D1\u05E6\u05D9\u05DD \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD",
      "http-api": "\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9 web"
    },
    entryKinds: {
      http_route: "HTTP",
      cli_command: "CLI",
      mcp_tool: "MCP",
      event_consumer: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05E8\u05E7\u05E2",
      scheduled_job: "\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA \u05DE\u05EA\u05D5\u05D6\u05DE\u05E0\u05D5\u05EA",
      ui_action: "UI",
      orchestrator: "\u05EA\u05D6\u05DE\u05D5\u05E8"
    },
    entryAudiences: {
      cli_command: "\u05D4\u05D8\u05E8\u05DE\u05D9\u05E0\u05DC",
      http_route: "\u05D3\u05E4\u05D3\u05E4\u05DF \u05D0\u05D5 \u05DB\u05DC \u05DC\u05E7\u05D5\u05D7 HTTP",
      mcp_tool: "\u05E1\u05D5\u05DB\u05E0\u05D9 AI \u05D1-MCP",
      event_consumer: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05E8\u05E7\u05E2",
      scheduled_job: "\u05EA\u05D6\u05DE\u05D5\u05DF \u05E7\u05D1\u05D5\u05E2",
      ui_action: "\u05D4\u05DE\u05E1\u05DA",
      orchestrator: "\u05E7\u05D5\u05D3 \u05D0\u05D7\u05E8"
    },
    architecture: {
      packageEntry: "\u05D7\u05D1\u05D9\u05DC\u05EA {stem}",
      toolingName: "\u05DB\u05DC\u05D9 \u05E2\u05D6\u05E8",
      toolingPurpose: "\u05E7\u05D1\u05E6\u05D9 \u05E2\u05D6\u05E8 \u05DE\u05D7\u05D5\u05E5 \u05DC\u05DE\u05D5\u05E6\u05E8, \u05E9\u05D0\u05E3 \u05D7\u05DC\u05E7 \u05D1\u05D5 \u05DC\u05D0 \u05EA\u05DC\u05D5\u05D9 \u05D1\u05D4\u05DD.",
      integrationsName: "\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D5\u05EA",
      integrationsNameWithKinds: "\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D5\u05EA ({kinds})",
      uiName: "\u05DE\u05DE\u05E9\u05E7 {name}",
      userInterfaceName: "\u05DE\u05DE\u05E9\u05E7 \u05D4\u05DE\u05E9\u05EA\u05DE\u05E9",
      accessName: "\u05D7\u05D9\u05D1\u05D5\u05E8 {systemsTo}",
      sharedPartsName: "\u05D7\u05DC\u05E7\u05D9\u05DD \u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD",
      integrations: "\u05DE\u05D0\u05E4\u05E9\u05E8\u05EA \u05DC\u05E2\u05D1\u05D5\u05D3 \u05E2\u05DD {repo} \u05D3\u05E8\u05DA {audiences}.",
      drawsTopic: "\u05DE\u05E6\u05D9\u05D2\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E1\u05DA: {terms}.",
      startsScreen: "\u05DE\u05E4\u05E2\u05D9\u05DC\u05D4 \u05D0\u05EA \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05DE\u05E7\u05D5\u05D1\u05E5 \u05D4-{file} \u05E9\u05DC\u05D4 \u05D5\u05DE\u05E6\u05D9\u05D2\u05D4 \u05D0\u05D5\u05EA\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E1\u05DA.",
      starts: "\u05DE\u05E4\u05E2\u05D9\u05DC\u05D4 \u05D0\u05EA {repo} \u05DE\u05E7\u05D5\u05D1\u05E5 \u05D4-{file} \u05E9\u05DC\u05D4.",
      talks: "\u05DE\u05EA\u05E7\u05E9\u05E8\u05EA \u05E2\u05DD {systems} \u05E2\u05D1\u05D5\u05E8 \u05E9\u05D0\u05E8 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC {repo}.",
      talksAbout: "\u05DE\u05EA\u05E7\u05E9\u05E8\u05EA \u05E2\u05DD {systems} \u05DC\u05E6\u05D5\u05E8\u05DA \u05E2\u05D1\u05D5\u05D3\u05D4 \u05E2\u05DD: {terms}.",
      handles: "\u05D0\u05D7\u05E8\u05D0\u05D9\u05EA \u05E2\u05DC: {terms}.",
      holdsCode: "\u05DE\u05DB\u05D9\u05DC\u05D4 \u05E7\u05D5\u05D3: {word}.",
      supports: "\u05EA\u05D5\u05DE\u05DB\u05EA \u05D1\u05E9\u05D0\u05E8 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC {repo}.",
      showsObjects: "\u05DE\u05E6\u05D9\u05D2\u05D4 \u05D0\u05EA {objects}.",
      looksAfter: "\u05D0\u05D7\u05E8\u05D0\u05D9\u05EA \u05E2\u05DC {objects}.",
      foundation: "\u05E7\u05D5\u05D3 \u05E9\u05E9\u05D0\u05E8 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC {repo} \u05E0\u05E9\u05E2\u05E0\u05D9\u05DD \u05E2\u05DC\u05D9\u05D5.",
      orchestrates: "\u05DE\u05E8\u05D9\u05E6\u05D4 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D4\u05DE\u05E8\u05DB\u05D6\u05D9\u05EA \u05E9\u05DC {repo} \u05D5\u05DE\u05EA\u05D0\u05DE\u05EA \u05D1\u05D9\u05DF \u05E9\u05D0\u05E8 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD.",
      compoundName: "{head} {modifier}"
    },
    stages: {
      blueprints: {
        presentation: {
          subtitle: "\u05DE\u05DE\u05E9\u05E7 \u05DE\u05E9\u05EA\u05DE\u05E9 \u05D5\u05EA\u05E6\u05D5\u05D2\u05D5\u05EA \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9\u05D5\u05EA",
          trigger: "\u05E7\u05D5\u05DC\u05D8 \u05E0\u05D9\u05D5\u05D5\u05D8, \u05E1\u05D9\u05E0\u05D5\u05DF \u05D5\u05D1\u05D3\u05D9\u05E7\u05D4 \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9\u05EA \u05D1\u05DB\u05DC \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D4\u05D7\u05D6\u05D5\u05EA\u05D9\u05EA",
          outcome: "\u05DE\u05EA\u05E8\u05D2\u05DD \u05D0\u05EA \u05DE\u05D4 \u05E9\u05D4\u05DE\u05E9\u05EA\u05DE\u05E9\u05D9\u05DD \u05DE\u05D1\u05E7\u05E9\u05D9\u05DD \u05DC\u05E2\u05D3\u05DB\u05D5\u05E0\u05D9 state \u05D7\u05D9\u05D9\u05DD \u05D5\u05DC\u05D1\u05E7\u05E9\u05D5\u05EA \u05DC-backend"
        },
        api: {
          subtitle: "\u05E7\u05D1\u05DC\u05EA \u05D1\u05E7\u05E9\u05D5\u05EA \u05D5\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4",
          trigger: "\u05DE\u05E7\u05D1\u05DC \u05D1\u05E7\u05E9\u05D5\u05EA \u05E0\u05DB\u05E0\u05E1\u05D5\u05EA \u05DE\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA, \u05DE\u05D4\u05E8\u05E6\u05D5\u05EA \u05D1\u05E9\u05D5\u05E8\u05EA \u05D4\u05E4\u05E7\u05D5\u05D3\u05D4 \u05D5\u05DE\u05E1\u05D5\u05DB\u05E0\u05D9\u05DD \u05DE\u05D7\u05D5\u05D1\u05E8\u05D9\u05DD",
          outcome: "\u05DE\u05D0\u05DE\u05EA \u05E4\u05E8\u05DE\u05D8\u05E8\u05D9\u05DD \u05D5\u05DE\u05E0\u05EA\u05D1 \u05E4\u05E7\u05D5\u05D3\u05D5\u05EA \u05DC\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05D4\u05DC\u05D9\u05D1\u05D4 \u05E9\u05DC \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4"
        },
        application: {
          subtitle: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05DC\u05D9\u05D1\u05D4 \u05D5\u05EA\u05D6\u05DE\u05D5\u05E8",
          trigger: "\u05DE\u05EA\u05D0\u05DD \u05D0\u05EA \u05D4\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD \u05D4\u05E2\u05E1\u05E7\u05D9\u05D9\u05DD \u05D5\u05D0\u05EA \u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05D4\u05E0\u05D9\u05EA\u05D5\u05D7 \u05D4\u05E2\u05D9\u05E7\u05E8\u05D9\u05D9\u05DD \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4",
          outcome: "\u05D0\u05D5\u05DB\u05E3 \u05D7\u05D5\u05E7\u05D9\u05DD, \u05DE\u05DE\u05D9\u05E8 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D5\u05DE\u05EA\u05D6\u05DE\u05E8 \u05D0\u05EA \u05D4\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05E9\u05D1\u05D4\u05DE\u05E9\u05DA"
        },
        domain: {
          subtitle: "\u05D7\u05D5\u05E7\u05D9 \u05D3\u05D5\u05DE\u05D9\u05D9\u05DF \u05D5\u05D7\u05D5\u05D6\u05D9 \u05E9\u05D9\u05E8\u05D5\u05EA",
          trigger: "\u05DE\u05E8\u05DB\u05D6 \u05D0\u05EA \u05D9\u05E9\u05D5\u05D9\u05D5\u05EA \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF, \u05D0\u05EA \u05D4\u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA \u05E9\u05DC \u05D4\u05E1\u05E4\u05E7\u05D9\u05DD \u05D5\u05D0\u05EA \u05D4\u05D0\u05D9\u05E0\u05D5\u05D5\u05E8\u05D9\u05D0\u05E0\u05D8\u05D9\u05DD \u05D4\u05E2\u05E1\u05E7\u05D9\u05D9\u05DD",
          outcome: "\u05E9\u05D5\u05DE\u05E8 \u05E2\u05DC \u05D7\u05D5\u05E7\u05D9 \u05D4\u05DC\u05D9\u05D1\u05D4 \u05E2\u05E7\u05D1\u05D9\u05D9\u05DD \u05D5\u05D1\u05DC\u05D9 \u05EA\u05DC\u05D5\u05EA \u05D1\u05E4\u05E8\u05D8\u05D9 \u05D4\u05EA\u05E7\u05E9\u05D5\u05E8\u05EA \u05D4\u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA"
        },
        infrastructure: {
          subtitle: "\u05E9\u05DE\u05D9\u05E8\u05EA \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D5\u05DE\u05EA\u05D0\u05DE\u05D9 \u05DE\u05E2\u05E8\u05DB\u05EA",
          trigger: "\u05DE\u05D1\u05E6\u05E2 \u05E9\u05DE\u05D9\u05E8\u05EA \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD, \u05E9\u05D0\u05D9\u05DC\u05EA\u05D5\u05EA repository \u05D5\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA \u05DE\u05E2\u05E8\u05DB\u05EA \u05D1\u05E8\u05DE\u05D4 \u05E0\u05DE\u05D5\u05DB\u05D4",
          outcome: "\u05DE\u05D2\u05E9\u05E8 \u05D1\u05D9\u05DF \u05E4\u05E2\u05D5\u05DC\u05D5\u05EA \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF \u05D4\u05E4\u05E0\u05D9\u05DE\u05D9\u05D5\u05EA \u05DC\u05D1\u05D9\u05DF \u05DE\u05EA\u05D0\u05DE\u05D9 \u05D4\u05D0\u05D7\u05E1\u05D5\u05DF \u05D5\u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E8\u05D9\u05E6\u05D4"
        },
        shared: {
          subtitle: "\u05E1\u05DB\u05DE\u05D5\u05EA \u05D5\u05DB\u05DC\u05D9\u05DD \u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD",
          trigger: "\u05DE\u05D2\u05D3\u05D9\u05E8 \u05DE\u05D5\u05D3\u05DC\u05D9 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD \u05D5\u05D7\u05D5\u05D6\u05D9\u05DD \u05E9\u05D7\u05D5\u05E6\u05D9\u05DD \u05D0\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
          outcome: "\u05DE\u05D1\u05D8\u05D9\u05D7 \u05EA\u05E7\u05E9\u05D5\u05E8\u05EA type-safe \u05D1\u05D9\u05DF \u05DB\u05DC \u05E9\u05DB\u05D1\u05D5\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA"
        },
        external: {
          subtitle: "\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D9\u05DD \u05D5\u05D2\u05D1\u05D5\u05DC\u05D5\u05EA \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E8\u05D9\u05E6\u05D4",
          trigger: "\u05DE\u05E9\u05EA\u05DC\u05D1 \u05E2\u05DD APIs \u05D1\u05E8\u05E9\u05EA, \u05E2\u05DD \u05DE\u05E1\u05D3\u05D9 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D5\u05E2\u05DD \u05E1\u05D1\u05D9\u05D1\u05D5\u05EA \u05E8\u05D9\u05E6\u05D4 \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D5\u05EA",
          outcome: "\u05DE\u05E9\u05DC\u05D9\u05DD \u05D0\u05EA \u05D4-I/O \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4 \u05DE\u05D5\u05DC \u05DE\u05E2\u05E8\u05DB\u05D5\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D5\u05EA"
        }
      },
      description: "{trigger}, \u05E2\u05DD \u05D3\u05D2\u05E9 \u05E2\u05DC {themes}. {outcome}.",
      descriptionPlain: "{trigger}. {outcome}.",
      externalDescription: "\u05DE\u05D7\u05D1\u05E8 \u05D0\u05EA \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05D0\u05DC {systems}, \u05D5\u05DE\u05D8\u05E4\u05DC \u05D1\u05D1\u05E7\u05E9\u05D5\u05EA \u05E8\u05E9\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D5\u05EA, \u05D1\u05D0\u05D7\u05E1\u05D5\u05DF \u05D5\u05D1\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA \u05E9\u05DC \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E8\u05D9\u05E6\u05D4.",
      titles: {
        externalOne: "\u05D4\u05D2\u05D1\u05D5\u05DC \u05DE\u05D5\u05DC {name}",
        externalMany: "\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA {names}",
        externalDefault: "\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA \u05D5\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D9\u05DD",
        presentation: "\u05D4\u05D7\u05D5\u05D5\u05D9\u05D4 \u05D4\u05D7\u05D6\u05D5\u05EA\u05D9\u05EA \u05E9\u05DC {concept}",
        presentationDefault: "\u05E1\u05D1\u05D9\u05D1\u05EA \u05E2\u05D1\u05D5\u05D3\u05D4 \u05D7\u05D6\u05D5\u05EA\u05D9\u05EA \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9\u05EA",
        api: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05D1\u05E7\u05E9\u05D5\u05EA {concept}",
        apiDefault: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05D1\u05E7\u05E9\u05D5\u05EA \u05D5\u05DC\u05DE\u05D0\u05E8\u05D7\u05D9\u05DD",
        application: "\u05E6\u05D9\u05E0\u05D5\u05E8 \u05D4\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD \u05E9\u05DC {concept}",
        applicationDefault: "\u05EA\u05D6\u05DE\u05D5\u05E8 \u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05D4\u05DC\u05D9\u05D1\u05D4",
        domain: "\u05DC\u05D5\u05D2\u05D9\u05E7\u05EA \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF \u05E9\u05DC {concept}",
        domainDefault: "\u05D7\u05D5\u05E7\u05D9 \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF \u05D5\u05D4\u05E1\u05E4\u05E7\u05D9\u05DD \u05D4\u05DE\u05E8\u05DB\u05D6\u05D9\u05D9\u05DD",
        infrastructure: "\u05DE\u05EA\u05D0\u05DE\u05D9 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D5\u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05E9\u05DC {concept}",
        infrastructureDefault: "\u05E9\u05DE\u05D9\u05E8\u05EA \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D5\u05DE\u05EA\u05D0\u05DE\u05D9 \u05DE\u05E2\u05E8\u05DB\u05EA",
        shared: "\u05D7\u05D5\u05D6\u05D9\u05DD \u05D5\u05E1\u05DB\u05DE\u05D5\u05EA \u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD",
        default: "\u05E9\u05DC\u05D1 \u05D1\u05D6\u05E8\u05D9\u05DE\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA"
      },
      themes: {
        graphVisualization: "\u05D4\u05E6\u05D2\u05D4 \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9\u05EA \u05E9\u05DC \u05D4\u05D2\u05E8\u05E3",
        inspectionControls: "\u05DB\u05DC\u05D9 \u05D1\u05D3\u05D9\u05E7\u05D4 \u05D5\u05E1\u05E7\u05D9\u05E8\u05D4 \u05DC\u05E4\u05D9 \u05D4\u05E7\u05E9\u05E8",
        providerConfiguration: "\u05D4\u05D2\u05D3\u05E8\u05EA \u05E1\u05E4\u05E7\u05D9\u05DD \u05D5\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05EA\u05E7\u05D9\u05E0\u05D5\u05EA",
        httpStreaming: "\u05E9\u05E8\u05EA HTTP \u05DE\u05E7\u05D5\u05DE\u05D9 \u05D5\u05D4\u05D6\u05E8\u05DE\u05EA \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05D7\u05D9\u05D4",
        mcpTools: "\u05DB\u05DC\u05D9\u05DD \u05DC\u05E1\u05D5\u05DB\u05E0\u05D9\u05DD \u05D1-Model Context Protocol",
        hostIntegration: "\u05E9\u05D9\u05DC\u05D5\u05D1 \u05E2\u05DD \u05E9\u05D5\u05E8\u05EA \u05D4\u05E4\u05E7\u05D5\u05D3\u05D4 \u05D5\u05E2\u05DD \u05D4-IDE",
        targetResolution: "\u05D6\u05D9\u05D4\u05D5\u05D9 repository, branch \u05D5-pull request",
        codeAnalysis: "\u05E0\u05D9\u05EA\u05D5\u05D7 \u05DE\u05D1\u05E0\u05D4 \u05D4\u05E7\u05D5\u05D3 \u05D1\u05DB\u05DE\u05D4 \u05E9\u05E4\u05D5\u05EA \u05D5\u05E0\u05D9\u05EA\u05D5\u05D7 diff \u05E1\u05DE\u05E0\u05D8\u05D9",
        hotspotDetection: "\u05D0\u05D9\u05EA\u05D5\u05E8 \u05D9\u05D6\u05D5\u05DD \u05E9\u05DC \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05D1\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4",
        aiAutomation: "\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA AI \u05DC\u05E9\u05D0\u05DC\u05D5\u05EA \u05D5-pull requests \u05DE-worktree \u05DE\u05D1\u05D5\u05D3\u05D3",
        forgeIntegration: "\u05E9\u05D9\u05DC\u05D5\u05D1 pull requests \u05E9\u05DC GitHub \u05D5-Azure DevOps",
        riskValidation: "\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D4\u05D5\u05E0\u05D0\u05D4 \u05D5\u05E1\u05D9\u05DB\u05D5\u05DF \u05D1\u05D6\u05DE\u05DF \u05D0\u05DE\u05EA",
        payments: "checkout \u05D5\u05E2\u05D9\u05D1\u05D5\u05D3 \u05EA\u05E9\u05DC\u05D5\u05DE\u05D9\u05DD",
        orders: "\u05DE\u05D7\u05D6\u05D5\u05E8 \u05D4\u05D7\u05D9\u05D9\u05DD \u05E9\u05DC \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05D5\u05D7\u05D9\u05E9\u05D5\u05D1 \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA",
        ledger: "\u05E9\u05DE\u05D9\u05E8\u05D4 \u05E2\u05DE\u05D9\u05D3\u05D4 \u05E9\u05DC \u05D4-ledger \u05D1\u05DE\u05E1\u05D3 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
        gitInspection: "\u05E7\u05E8\u05D9\u05D0\u05EA \u05D0\u05D5\u05D1\u05D9\u05D9\u05E7\u05D8\u05D9\u05DD \u05D5-diff \u05DE-Git \u05D1\u05DC\u05D9 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D3\u05D1\u05E8"
      },
      defaultStems: {
        request: "API",
        core: "\u05D4\u05DC\u05D9\u05D1\u05D4",
        domain: "\u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF",
        storage: "\u05D4\u05D0\u05D7\u05E1\u05D5\u05DF"
      },
      subFlows: {
        visualCanvas: {
          title: "\u05E7\u05E0\u05D1\u05E1 \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9 \u05E9\u05DC \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05D5\u05D2\u05E8\u05E3",
          role: "\u05E8\u05D9\u05E0\u05D3\u05D5\u05E8 \u05DE\u05E8\u05D7\u05D1\u05D9 \u05D5\u05D6\u05D5\u05DD \u05E1\u05DE\u05E0\u05D8\u05D9",
          description: "\u05DE\u05D7\u05E9\u05D1 \u05E4\u05E8\u05D9\u05E1\u05D5\u05EA \u05D1\u05DC\u05D9 \u05D7\u05E4\u05D9\u05E4\u05D5\u05EA, \u05DE\u05E0\u05EA\u05D1 \u05D0\u05EA \u05D7\u05D9\u05E6\u05D9 \u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D5\u05DE\u05E6\u05D9\u05D2 \u05DB\u05E8\u05D8\u05D9\u05E1\u05D9\u05DD \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9\u05D9\u05DD \u05D1\u05DB\u05DC \u05E8\u05DE\u05D5\u05EA \u05D4\u05D6\u05D5\u05DD."
        },
        controlsDrawers: {
          title: "\u05E4\u05D0\u05E0\u05DC\u05D9\u05DD \u05DC\u05E0\u05D9\u05D5\u05D5\u05D8, \u05D1\u05D3\u05D9\u05E7\u05D4 \u05D5\u05E1\u05E7\u05D9\u05E8\u05D4",
          role: "\u05E1\u05E8\u05D2\u05DC \u05E6\u05D3, \u05E9\u05D0\u05DC\u05D5\u05EA \u05D5\u05D1\u05E7\u05E8\u05EA \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD",
          description: "\u05DE\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D7\u05DC\u05D9\u05E3 \u05D9\u05E2\u05D3, \u05DC\u05E9\u05D0\u05D5\u05DC \u05E9\u05D0\u05DC\u05D5\u05EA \u05E2\u05D5\u05DE\u05E7 \u05E2\u05DC \u05D4\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4, \u05DC\u05E1\u05E7\u05D5\u05E8 \u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8 \u05D5\u05DC\u05E0\u05D4\u05DC \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05E9\u05DE\u05DE\u05EA\u05D9\u05E0\u05D9\u05DD \u05DC\u05E1\u05D5\u05DB\u05DF."
        },
        clientState: {
          title: "\u05DE\u05E6\u05D1 \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D5\u05E1\u05E0\u05DB\u05E8\u05D5\u05DF \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05D7\u05D9",
          role: "\u05DE\u05E2\u05D8\u05E4\u05EA \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05D5\u05E1\u05E0\u05DB\u05E8\u05D5\u05DF \u05DE\u05D5\u05DC \u05D4\u05E9\u05E8\u05EA",
          description: "\u05DE\u05EA\u05D0\u05DD \u05D0\u05EA \u05D4-state \u05E9\u05DC \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4, \u05D0\u05EA \u05D4\u05E2\u05D3\u05E4\u05D5\u05EA \u05D4\u05EA\u05E6\u05D5\u05D2\u05D4, \u05D0\u05EA \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05D4-API \u05D5\u05D0\u05EA \u05D4\u05E1\u05E0\u05DB\u05E8\u05D5\u05DF \u05D4\u05D7\u05D9 \u05D1-Server-Sent Events."
        },
        httpSse: {
          title: "HTTP API \u05D5\u05D6\u05E8\u05DD \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05D7\u05D9",
          role: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05E7\u05E6\u05D4 REST \u05D5\u05E9\u05D9\u05D3\u05D5\u05E8 SSE",
          description: "\u05DE\u05D2\u05D9\u05E9 \u05D0\u05EA \u05DE\u05DE\u05E9\u05E7 \u05D4-web, \u05DE\u05D8\u05E4\u05DC \u05D1\u05D1\u05E7\u05E9\u05D5\u05EA API \u05E9\u05DC \u05D9\u05E2\u05D3\u05D9\u05DD \u05D5\u05E1\u05E7\u05D9\u05E8\u05D5\u05EA, \u05D5\u05DE\u05D6\u05E8\u05D9\u05DD \u05DC\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05E2\u05D3\u05DB\u05D5\u05E0\u05D9 \u05D2\u05E8\u05E3 \u05D1\u05D6\u05DE\u05DF \u05D0\u05DE\u05EA."
        },
        hostEntrypoints: {
          title: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DE-CLI, \u05DE-Copilot Canvas \u05D5\u05DE-MCP",
          role: "\u05D2\u05E9\u05E8\u05D9\u05DD \u05DC\u05DE\u05E4\u05EA\u05D7\u05D9\u05DD \u05D5\u05DC\u05E1\u05D5\u05DB\u05E0\u05D9\u05DD",
          description: "\u05DE\u05D7\u05D1\u05E8 \u05D0\u05EA \u05D4\u05DE\u05E0\u05D5\u05E2 \u05D4\u05D7\u05D9 \u05DC\u05D4\u05E8\u05E6\u05D5\u05EA \u05DE\u05E9\u05D5\u05E8\u05EA \u05D4\u05E4\u05E7\u05D5\u05D3\u05D4, \u05DC\u05E7\u05E0\u05D1\u05E1\u05D9\u05DD \u05D1\u05E4\u05D0\u05E0\u05DC \u05D4\u05E6\u05D3 \u05E9\u05DC GitHub Copilot \u05D5\u05DC\u05E1\u05D5\u05DB\u05E0\u05D9 \u05E7\u05D5\u05D3 \u05D1-MCP."
        },
        apiStem: {
          title: "\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05D1\u05E7\u05E9\u05D5\u05EA {stem}",
          role: "\u05D0\u05D9\u05DE\u05D5\u05EA \u05D1\u05E7\u05E9\u05D5\u05EA \u05D5\u05E0\u05D9\u05EA\u05D5\u05D1\u05DF",
          description: "\u05DE\u05E7\u05D1\u05DC \u05D1\u05E7\u05E9\u05D5\u05EA {stemLower} \u05E0\u05DB\u05E0\u05E1\u05D5\u05EA, \u05DE\u05D0\u05DE\u05EA \u05D0\u05EA \u05D4\u05E7\u05DC\u05D8 \u05D5\u05DE\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05DC\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9 \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4."
        },
        codeDiffAnalysis: {
          title: "\u05E0\u05D9\u05EA\u05D5\u05D7 \u05DE\u05D1\u05E0\u05D4 \u05D4\u05E7\u05D5\u05D3 \u05D5\u05D4-diff \u05D1-Git",
          role: "\u05D7\u05D9\u05DC\u05D5\u05E5 AST \u05D5\u05E8\u05D3\u05D9\u05D5\u05E1 \u05D4\u05E9\u05E4\u05E2\u05D4",
          description: "\u05DE\u05D7\u05DC\u05E5 \u05DE\u05D7\u05DC\u05E7\u05D5\u05EA, \u05DE\u05DE\u05E9\u05E7\u05D9\u05DD \u05D5\u05E7\u05E9\u05E8\u05D9 \u05E7\u05E8\u05D9\u05D0\u05D4 \u05D1\u05DB\u05DE\u05D4 \u05E9\u05E4\u05D5\u05EA, \u05D5\u05DE\u05DE\u05E4\u05D4 \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3 \u05E9\u05E0\u05D5\u05E1\u05E3, \u05E9\u05D5\u05E0\u05D4 \u05D0\u05D5 \u05D4\u05D5\u05E1\u05E8."
        },
        targetResolution: {
          title: "\u05D6\u05D9\u05D4\u05D5\u05D9 repository, branch \u05D5-PR",
          role: "\u05D8\u05E2\u05D9\u05E0\u05EA refs \u05D1\u05DC\u05D9 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D3\u05D1\u05E8",
          description: "\u05DE\u05D6\u05D4\u05D4 checkouts \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD, \u05D4\u05E9\u05D5\u05D5\u05D0\u05D5\u05EA \u05D1\u05D9\u05DF branches \u05D5-pull requests \u05DE\u05E8\u05D5\u05D7\u05E7\u05D9\u05DD \u05D1-GitHub \u05D0\u05D5 \u05D1-Azure DevOps, \u05D1\u05DC\u05D9 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA \u05E7\u05D1\u05E6\u05D9 \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4."
        },
        agentExecution: {
          title: "\u05EA\u05D5\u05D1\u05E0\u05D5\u05EA AI \u05D5\u05D0\u05D5\u05D8\u05D5\u05DE\u05E6\u05D9\u05D9\u05EA PR \u05DE-worktree",
          role: "\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA \u05DE\u05D1\u05D5\u05E1\u05E1\u05D5\u05EA \u05E7\u05D5\u05D3 \u05D5\u05E2\u05E8\u05D9\u05DB\u05D5\u05EA \u05D0\u05D5\u05D8\u05D5\u05E0\u05D5\u05DE\u05D9\u05D5\u05EA",
          description: "\u05E2\u05D5\u05E0\u05D4 \u05E2\u05DC \u05E9\u05D0\u05DC\u05D5\u05EA \u05E2\u05D5\u05DE\u05E7 \u05D1\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4 \u05D5\u05DE\u05D7\u05D9\u05DC \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9 \u05E7\u05D5\u05D3 \u05E9\u05DE\u05DE\u05EA\u05D9\u05E0\u05D9\u05DD \u05D1\u05EA\u05D5\u05E8 \u05D1\u05EA\u05D5\u05DA worktrees \u05DE\u05D1\u05D5\u05D3\u05D3\u05D9\u05DD \u05E9\u05DC Git, \u05DB\u05D3\u05D9 \u05DC\u05E4\u05EA\u05D5\u05D7 pull requests."
        },
        flowSynthesis: {
          title: "\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D5\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA",
          role: "\u05D1\u05E0\u05D9\u05D9\u05EA \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05D5\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D0\u05D9\u05DB\u05D5\u05EA",
          description: "\u05D1\u05D5\u05E0\u05D4 \u05D0\u05EA \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4, \u05DE\u05D0\u05EA\u05E8 \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8 \u05D4\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4 \u05D5\u05DE\u05EA\u05D0\u05DD \u05E8\u05E2\u05E0\u05D5\u05DF \u05D7\u05D9 \u05E9\u05DC \u05E1\u05D1\u05D9\u05D1\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4."
        },
        riskValidation: {
          title: "\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05E1\u05D9\u05DB\u05D5\u05DF \u05D5\u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA",
          role: "\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D1\u05D8\u05D9\u05D7\u05D5\u05EA \u05DC\u05E4\u05E0\u05D9 \u05D1\u05D9\u05E6\u05D5\u05E2",
          description: "\u05D1\u05D5\u05D3\u05E7 \u05D7\u05D5\u05E7\u05D9\u05DD \u05E2\u05E1\u05E7\u05D9\u05D9\u05DD \u05D5\u05D0\u05D5\u05EA\u05D5\u05EA \u05E1\u05D9\u05DB\u05D5\u05DF \u05D1\u05D6\u05DE\u05DF \u05D0\u05DE\u05EA, \u05DC\u05E4\u05E0\u05D9 \u05E9\u05D4\u05D5\u05D0 \u05DE\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E0\u05D5\u05EA state \u05D1\u05D4\u05DE\u05E9\u05DA \u05D4\u05D3\u05E8\u05DA."
        },
        appStem: {
          title: "\u05EA\u05D9\u05D0\u05D5\u05DD \u05D4\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD \u05E9\u05DC {stem}",
          role: "\u05EA\u05D6\u05DE\u05D5\u05E8 \u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD \u05E2\u05E1\u05E7\u05D9\u05D9\u05DD",
          description: "\u05DE\u05EA\u05D6\u05DE\u05E8 \u05D0\u05EA \u05E4\u05E2\u05D5\u05DC\u05D5\u05EA {stemLower} \u05DE\u05D5\u05DC \u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF \u05D5\u05D2\u05D1\u05D5\u05DC\u05D5\u05EA \u05D4\u05E9\u05DE\u05D9\u05E8\u05D4."
        },
        forgeClients: {
          title: "\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA GitHub \u05D5-Azure DevOps",
          role: "\u05D4\u05D6\u05D3\u05D4\u05D5\u05EA \u05DE\u05D5\u05DC \u05DB\u05DE\u05D4 forges \u05D5\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA PR",
          description: "\u05DE\u05D6\u05D3\u05D4\u05D4 \u05E2\u05DD tokens \u05DE\u05D4\u05E1\u05D1\u05D9\u05D1\u05D4 \u05D0\u05D5 \u05E2\u05DD \u05E4\u05E8\u05D8\u05D9 \u05D4\u05D2\u05D9\u05E9\u05D4 \u05E9\u05DC Git, \u05DB\u05D3\u05D9 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D5\u05DC\u05D9\u05E6\u05D5\u05E8 pull requests \u05D1-GitHub \u05D5\u05D1-Azure DevOps."
        },
        aiSettings: {
          title: "\u05E1\u05E4\u05E7\u05D9 AI \u05DE\u05EA\u05D7\u05DC\u05E4\u05D9\u05DD \u05D5\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA",
          role: "\u05E0\u05D9\u05EA\u05D5\u05D1 \u05DE\u05D5\u05D3\u05DC\u05D9\u05DD \u05D5\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA",
          description: "\u05DE\u05E0\u05D4\u05DC backends \u05DE\u05EA\u05D7\u05DC\u05E4\u05D9\u05DD \u05E9\u05DC AI, \u05D4\u05D2\u05D3\u05E8\u05D5\u05EA \u05DE\u05E7\u05D5\u05DE\u05D9\u05D5\u05EA \u05DE\u05D5\u05E6\u05E4\u05E0\u05D5\u05EA \u05D5\u05EA\u05D5\u05DB\u05E0\u05D9\u05D5\u05EA \u05E2\u05E8\u05D9\u05DB\u05D4 \u05DE\u05D5\u05D1\u05E0\u05D5\u05EA \u05DC\u05DB\u05DE\u05D4 \u05E7\u05D1\u05E6\u05D9\u05DD."
        },
        domainStem: {
          title: "\u05D7\u05D5\u05E7\u05D9 \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF \u05E9\u05DC {stem}",
          role: "\u05D9\u05E9\u05D5\u05D9\u05D5\u05EA \u05D5\u05D7\u05D5\u05D6\u05D9\u05DD \u05DE\u05E8\u05DB\u05D6\u05D9\u05D9\u05DD",
          description: "\u05DE\u05D2\u05D3\u05D9\u05E8 \u05D0\u05EA \u05D7\u05D5\u05E7\u05D9 \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF, \u05D4\u05D7\u05D9\u05E9\u05D5\u05D1\u05D9\u05DD \u05D5\u05D7\u05D5\u05D6\u05D9 \u05D4\u05E9\u05D9\u05E8\u05D5\u05EA \u05D4\u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD \u05E9\u05DC {stemLower}."
        },
        gitVcs: {
          title: "\u05E7\u05E8\u05D9\u05D0\u05EA \u05D0\u05D5\u05D1\u05D9\u05D9\u05E7\u05D8\u05D9\u05DD \u05D5-diff \u05DE-Git",
          role: "\u05DE\u05EA\u05D0\u05DD \u05DC\u05E0\u05D9\u05D4\u05D5\u05DC \u05D2\u05E8\u05E1\u05D0\u05D5\u05EA",
          description: "\u05E7\u05D5\u05E8\u05D0 \u05E2\u05E6\u05D9 \u05E7\u05D5\u05D3 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DE-commits, \u05DE-branches \u05D5\u05DE-refs \u05E9\u05DC pull requests \u05D1-Git, \u05D5\u05DE\u05E4\u05E8\u05E7 unified diffs."
        },
        infraStem: {
          title: "\u05E9\u05DE\u05D9\u05E8\u05D4 \u05D5\u05E9\u05E2\u05E8\u05D9\u05DD \u05E9\u05DC {stem}",
          role: "\u05DE\u05EA\u05D0\u05DD Repository \u05D5\u05D0\u05D7\u05E1\u05D5\u05DF",
          description: "\u05E9\u05D5\u05DE\u05E8 \u05D5\u05E9\u05D5\u05DC\u05E3 \u05E8\u05E9\u05D5\u05DE\u05D5\u05EA \u05E9\u05DC {stemLower} \u05DE\u05DE\u05E1\u05D3\u05D9 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D5\u05DE\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA \u05D4\u05D0\u05D7\u05E1\u05D5\u05DF \u05E9\u05DE\u05EA\u05D7\u05EA."
        },
        external: {
          role: "\u05D2\u05D1\u05D5\u05DC \u05DE\u05D5\u05DC \u05DE\u05E2\u05E8\u05DB\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA",
          description: "\u05D2\u05D1\u05D5\u05DC \u05D4\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D4 \u05D4\u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA \u05DC\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA \u05E9\u05DC {nameLower}."
        }
      },
      edges: {
        directBypass: "\u05E2\u05E7\u05D9\u05E4\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4",
        externalIo: "I/O \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9",
        serviceCall: "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05DC\u05E9\u05D9\u05E8\u05D5\u05EA",
        invokes: "\u05DE\u05E4\u05E2\u05D9\u05DC",
        flowsTo: "\u05DE\u05DE\u05E9\u05D9\u05DA \u05D0\u05DC"
      }
    },
    structure: {
      roles: {
        trigger: {
          http_route: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC-HTTP",
          cli_command: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DE\u05E9\u05D5\u05E8\u05EA \u05D4\u05E4\u05E7\u05D5\u05D3\u05D4",
          mcp_tool: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05DB\u05DC\u05D9 \u05E1\u05D5\u05DB\u05DF",
          ui_action: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DE\u05D4\u05DE\u05E1\u05DA",
          event_consumer: "\u05DE\u05D8\u05E4\u05DC \u05D1\u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD",
          scheduled_job: "\u05DE\u05E9\u05D9\u05DE\u05D4 \u05DE\u05EA\u05D5\u05D6\u05DE\u05E0\u05EA",
          orchestrator: "\u05DE\u05EA\u05D0\u05DD \u05EA\u05D4\u05DC\u05D9\u05DA"
        },
        layer: {
          presentation: "\u05E8\u05DB\u05D9\u05D1 \u05DE\u05E1\u05DA",
          api: "\u05DE\u05D8\u05E4\u05DC \u05D1\u05D1\u05E7\u05E9\u05D5\u05EA",
          application: "\u05DE\u05EA\u05D0\u05DD \u05EA\u05D4\u05DC\u05D9\u05DA",
          domain: "\u05D7\u05D5\u05E7\u05D9\u05DD \u05E2\u05E1\u05E7\u05D9\u05D9\u05DD",
          infrastructure: "\u05DE\u05EA\u05D0\u05DD \u05EA\u05E9\u05EA\u05D9\u05EA",
          shared: "\u05D8\u05D9\u05E4\u05D5\u05E1\u05D9\u05DD \u05D5\u05DB\u05DC\u05D9\u05DD \u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD",
          external: "\u05DE\u05E2\u05E8\u05DB\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA"
        },
        contract: "\u05D7\u05D5\u05D6\u05D4",
        dataStore: "\u05DE\u05D0\u05D2\u05E8 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
        dataShape: "\u05DE\u05D1\u05E0\u05D4 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
        ioAdapter: "\u05DE\u05EA\u05D0\u05DD I/O",
        buildingBlock: "\u05D0\u05D1\u05DF \u05D1\u05E0\u05D9\u05D9\u05DF"
      },
      purposes: {
        trigger: {
          http_route: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05D4\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05D1\u05E7\u05E9\u05D5\u05EA HTTP: \u05DE\u05E7\u05D1\u05DC\u05EA \u05DB\u05DC \u05D1\u05E7\u05E9\u05D4 \u05D5\u05DE\u05E2\u05D1\u05D9\u05E8\u05D4 \u05D0\u05D5\u05EA\u05D4 \u05DC\u05E7\u05D5\u05D3 \u05E9\u05E2\u05D5\u05E9\u05D4 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4.",
          cli_command: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05D4\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05D4\u05E8\u05E6\u05D5\u05EA \u05DE\u05E9\u05D5\u05E8\u05EA \u05D4\u05E4\u05E7\u05D5\u05D3\u05D4: \u05E7\u05D5\u05E8\u05D0\u05EA \u05DE\u05D4 \u05D4\u05EA\u05D1\u05E7\u05E9 \u05D5\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4.",
          mcp_tool: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05D4\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05E9\u05DC \u05E1\u05D5\u05DB\u05E0\u05D9 AI \u05DC\u05DB\u05DC\u05D9\u05DD: \u05DE\u05E7\u05D1\u05DC\u05EA \u05DB\u05DC \u05E7\u05E8\u05D9\u05D0\u05D4 \u05D5\u05DE\u05E2\u05D1\u05D9\u05E8\u05D4 \u05D0\u05D5\u05EA\u05D4 \u05DC\u05E7\u05D5\u05D3 \u05E9\u05E2\u05D5\u05E0\u05D4 \u05E2\u05DC\u05D9\u05D4.",
          ui_action: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05D4\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05DE\u05D4 \u05E9\u05E2\u05D5\u05E9\u05D9\u05DD \u05E2\u05DC \u05D4\u05DE\u05E1\u05DA.",
          event_consumer: "\u05D0\u05D5\u05E1\u05E3 \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \u05D0\u05D5 \u05D4\u05D5\u05D3\u05E2\u05D5\u05EA \u05E0\u05DB\u05E0\u05E1\u05D9\u05DD \u05D5\u05DE\u05E2\u05D1\u05D3 \u05D0\u05D5\u05EA\u05DD.",
          scheduled_job: "\u05E8\u05E5 \u05DC\u05E4\u05D9 \u05EA\u05D6\u05DE\u05D5\u05DF, \u05D1\u05DC\u05D9 \u05E9\u05DE\u05D9\u05E9\u05D4\u05D5 \u05D9\u05D1\u05E7\u05E9.",
          orchestrator: "\u05DE\u05EA\u05D0\u05DD \u05EA\u05D4\u05DC\u05D9\u05DA \u05E9\u05D7\u05DC\u05E7\u05D9\u05DD \u05D0\u05D7\u05E8\u05D9\u05DD \u05D1\u05DE\u05E2\u05E8\u05DB\u05EA \u05DE\u05EA\u05D7\u05D9\u05DC\u05D9\u05DD."
        },
        contract: "\u05D7\u05D5\u05D6\u05D4 \u05E9\u05D4\u05DE\u05D9\u05DE\u05D5\u05E9\u05D9\u05DD \u05DE\u05E7\u05D9\u05D9\u05DE\u05D9\u05DD, \u05DB\u05DA \u05E9\u05D4\u05E7\u05D5\u05E8\u05D0\u05D9\u05DD \u05EA\u05DC\u05D5\u05D9\u05D9\u05DD \u05D1\u05DE\u05D1\u05E0\u05D4 \u05E9\u05DC\u05D5 \u05D5\u05DC\u05D0 \u05D1\u05DE\u05D9\u05DE\u05D5\u05E9 \u05DE\u05E1\u05D5\u05D9\u05DD.",
        dataShape: "\u05DE\u05D1\u05E0\u05D4 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05E9\u05E2\u05D5\u05D1\u05E8 \u05D1\u05D9\u05DF \u05D7\u05DC\u05E7\u05D9 \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA.",
        layer: {
          presentation: "\u05D7\u05DC\u05E7 \u05DE\u05DE\u05DE\u05E9\u05E7 \u05D4\u05DE\u05E9\u05EA\u05DE\u05E9.",
          api: "\u05DE\u05E7\u05D1\u05DC \u05D1\u05E7\u05E9\u05D5\u05EA \u05DE\u05D1\u05D7\u05D5\u05E5 \u05D5\u05DE\u05E2\u05D1\u05D9\u05E8 \u05D0\u05D5\u05EA\u05DF \u05DC\u05E7\u05D5\u05D3 \u05E9\u05E2\u05D5\u05E9\u05D4 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4.",
          application: "\u05DE\u05EA\u05D0\u05DD \u05E2\u05D1\u05D5\u05D3\u05D4 \u05D1\u05D9\u05DF \u05D7\u05DC\u05E7\u05D9\u05DD \u05D0\u05D7\u05E8\u05D9\u05DD \u05D1\u05E7\u05D5\u05D3.",
          domain: "\u05DE\u05D7\u05D6\u05D9\u05E7 \u05DC\u05D5\u05D2\u05D9\u05E7\u05D4 \u05E9\u05D7\u05DC\u05E7\u05D9\u05DD \u05D0\u05D7\u05E8\u05D9\u05DD \u05D1\u05E7\u05D5\u05D3 \u05EA\u05DC\u05D5\u05D9\u05D9\u05DD \u05D1\u05D4.",
          infrastructure: "\u05EA\u05E9\u05EA\u05D9\u05EA \u05D1\u05E1\u05D9\u05E1\u05D9\u05EA \u05E9\u05D7\u05DC\u05E7\u05D9\u05DD \u05D0\u05D7\u05E8\u05D9\u05DD \u05E0\u05E9\u05E2\u05E0\u05D9\u05DD \u05E2\u05DC\u05D9\u05D4.",
          shared: "\u05D8\u05D9\u05E4\u05D5\u05E1\u05D9\u05DD \u05D5\u05DB\u05DC\u05D9 \u05E2\u05D6\u05E8 \u05E9\u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD \u05DC\u05DB\u05DE\u05D4 \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD.",
          external: "\u05DE\u05E2\u05E8\u05DB\u05EA \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D1\u05E1\u05D9\u05E1 \u05D4\u05E7\u05D5\u05D3, \u05E9\u05D4\u05E7\u05D5\u05D3 \u05DE\u05EA\u05E7\u05E9\u05E8 \u05D0\u05D9\u05EA\u05D4."
        },
        infrastructureIo: "\u05E7\u05D5\u05E8\u05D0 \u05D5\u05DB\u05D5\u05EA\u05D1 \u05DC\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA \u05DE\u05D7\u05D5\u05E5 \u05DC\u05E7\u05D5\u05D3, \u05DB\u05DE\u05D5 \u05E7\u05D1\u05E6\u05D9\u05DD, Git \u05D0\u05D5 \u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05DE\u05E8\u05D5\u05D7\u05E7\u05D9\u05DD.",
        buildingBlock: "\u05D0\u05D1\u05DF \u05D1\u05E0\u05D9\u05D9\u05DF \u05E9\u05D7\u05DC\u05E7\u05D9\u05DD \u05D0\u05D7\u05E8\u05D9\u05DD \u05D1\u05E7\u05D5\u05D3 \u05DE\u05E9\u05EA\u05DE\u05E9\u05D9\u05DD \u05D1\u05D4."
      }
    },
    journeys: {
      theApp: "\u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4",
      executeMethod: "\u05D4\u05E8\u05E6\u05EA {name}",
      titles: {
        http: "\u05E9\u05D9\u05DE\u05D5\u05E9 \u05D1-{product} \u05D3\u05E8\u05DA HTTP",
        cli: "\u05E9\u05D9\u05DE\u05D5\u05E9 \u05D1-{product} \u05DE\u05D4\u05D8\u05E8\u05DE\u05D9\u05E0\u05DC",
        mcp: "\u05E1\u05D5\u05DB\u05E0\u05D9 AI \u05E2\u05D5\u05D1\u05D3\u05D9\u05DD \u05E2\u05DD {product}",
        mcpVia: "\u05E1\u05D5\u05DB\u05E0\u05D9 AI \u05E2\u05D5\u05D1\u05D3\u05D9\u05DD \u05E2\u05DD {product} \u05D3\u05E8\u05DA {channel}",
        event: "\u05E2\u05D9\u05D1\u05D5\u05D3 {subject} \u05D1\u05E8\u05E7\u05E2",
        scheduled: "\u05D4\u05E8\u05E6\u05D4 \u05DE\u05EA\u05D5\u05D6\u05DE\u05E0\u05EA \u05E9\u05DC {subject}",
        ui: "\u05E9\u05D9\u05DE\u05D5\u05E9 \u05D1-{product} \u05E2\u05DC \u05D4\u05DE\u05E1\u05DA",
        core: "\u05D4\u05E8\u05E6\u05EA \u05E2\u05D1\u05D5\u05D3\u05EA \u05D4\u05DC\u05D9\u05D1\u05D4 \u05E9\u05DC {subject}",
        persistTail: "\u05E9\u05DE\u05D9\u05E8\u05EA {noun} \u05D1-SQL",
        stateNoun: "\u05D4\u05DE\u05E6\u05D1 \u05E9\u05DC {subject}",
        orderLedgerState: "\u05DE\u05E6\u05D1 \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05D5\u05D4-ledger"
      },
      habits: {
        bypass: "\u05DB\u05D5\u05EA\u05D1 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DC\u05D0\u05D7\u05E1\u05D5\u05DF, \u05D5\u05DE\u05D3\u05DC\u05D2 \u05E2\u05DC \u05D4\u05E9\u05DB\u05D1\u05D4 \u05E9\u05D1\u05D3\u05E8\u05DA \u05DB\u05DC\u05DC \u05E0\u05DE\u05E6\u05D0\u05EA \u05D1\u05D0\u05DE\u05E6\u05E2.",
        retry: "\u05DE\u05E0\u05E1\u05D4 \u05E9\u05D5\u05D1 \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05E9\u05E0\u05DB\u05E9\u05DC\u05D5, \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05D5\u05D5\u05EA\u05E8 \u05DE\u05D9\u05D3.",
        guard: "\u05E2\u05D5\u05E6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05D4\u05E7\u05DC\u05D8 \u05DC\u05D0 \u05E9\u05DE\u05D9\u05E9.",
        tryCatch: "\u05EA\u05D5\u05E4\u05E1 \u05DB\u05E9\u05DC\u05D9\u05DD, \u05DB\u05DA \u05E9\u05E9\u05D2\u05D9\u05D0\u05D4 \u05D0\u05D7\u05EA \u05DC\u05D0 \u05E2\u05D5\u05E6\u05E8\u05EA \u05D0\u05EA \u05DB\u05DC \u05D4\u05E8\u05D9\u05E6\u05D4."
      },
      steps: {
        removed: "\u05D4\u05E9\u05DC\u05D1 \u05D4\u05D6\u05D4 \u05D4\u05D9\u05D4 \u05D7\u05DC\u05E7 \u05DE\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4; \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4 \u05DE\u05E1\u05D9\u05E8 \u05D0\u05D5\u05EA\u05D5.",
        endsReaching: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05DE\u05E1\u05EA\u05D9\u05D9\u05DE\u05EA \u05DB\u05D0\u05DF, \u05DB\u05E9\u05D4\u05D9\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC {systems}.",
        startsHere: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05D0\u05DF.",
        worksWith: "\u05E2\u05D5\u05D1\u05D3 \u05DE\u05D5\u05DC {systems}."
      },
      triggers: {
        ui_action: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05E9\u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05D0\u05D5 \u05DE\u05E7\u05DC\u05D9\u05D3\u05D9\u05DD \u05D1\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4.",
        http_route: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05E9\u05DE\u05D2\u05D9\u05E2\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05D1-HTTP.",
        cli_command: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05E9\u05DE\u05E8\u05D9\u05E6\u05D9\u05DD \u05E4\u05E7\u05D5\u05D3\u05D4 \u05D1\u05D8\u05E8\u05DE\u05D9\u05E0\u05DC.",
        mcp_tool: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05E9\u05E1\u05D5\u05DB\u05DF AI \u05E7\u05D5\u05E8\u05D0 \u05DC\u05D0\u05D7\u05D3 \u05D4\u05DB\u05DC\u05D9\u05DD \u05E9\u05DC\u05D4.",
        event_consumer: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05E9\u05DE\u05D2\u05D9\u05E2\u05D4 \u05E2\u05D1\u05D5\u05D3\u05D4 \u05D7\u05D3\u05E9\u05D4 \u05D1\u05E8\u05E7\u05E2.",
        scheduled_job: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DC\u05E4\u05D9 \u05EA\u05D6\u05DE\u05D5\u05DF, \u05D1\u05DC\u05D9 \u05E9\u05DE\u05D9\u05E9\u05D4\u05D5 \u05D9\u05D1\u05E7\u05E9.",
        orchestrator: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05E9\u05D7\u05DC\u05E7 \u05D0\u05D7\u05E8 \u05D1\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05DE\u05D1\u05E7\u05E9 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D4\u05D6\u05D5."
      },
      startsAtRoute: "\u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05E9\u05DE\u05D2\u05D9\u05E2\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DC-{route}.",
      outcomes: {
        ui_action: "\u05D4\u05DE\u05E1\u05DA \u05DE\u05EA\u05E2\u05D3\u05DB\u05DF \u05D5\u05DE\u05E6\u05D9\u05D2 \u05D0\u05EA \u05D4\u05EA\u05D5\u05E6\u05D0\u05D4.",
        http_route: "\u05DE\u05D9 \u05E9\u05E7\u05E8\u05D0 \u05DE\u05E7\u05D1\u05DC \u05D0\u05EA \u05D4\u05EA\u05E9\u05D5\u05D1\u05D4 \u05D1\u05D7\u05D6\u05E8\u05D4.",
        cli_command: "\u05D4\u05EA\u05D5\u05E6\u05D0\u05D4 \u05DE\u05D5\u05E6\u05D2\u05EA \u05D1\u05D8\u05E8\u05DE\u05D9\u05E0\u05DC \u05D0\u05D5 \u05D1\u05D3\u05E4\u05D3\u05E4\u05DF.",
        mcp_tool: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05DE\u05E7\u05D1\u05DC \u05D0\u05EA \u05D4\u05EA\u05E9\u05D5\u05D1\u05D4 \u05D5\u05DE\u05DE\u05E9\u05D9\u05DA \u05DC\u05E2\u05D1\u05D5\u05D3 \u05D0\u05D9\u05EA\u05D4.",
        event_consumer: "\u05D4\u05EA\u05D5\u05E6\u05D0\u05D4 \u05D7\u05D5\u05D6\u05E8\u05EA \u05DC\u05D7\u05DC\u05E7 \u05E9\u05E9\u05DC\u05D7 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4.",
        scheduled_job: "\u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05DE\u05E1\u05EA\u05D9\u05D9\u05DE\u05EA \u05D5\u05E0\u05E9\u05DE\u05E8\u05EA \u05DC\u05D4\u05DE\u05E9\u05DA.",
        orchestrator: "\u05D4\u05EA\u05D5\u05E6\u05D0\u05D4 \u05D7\u05D5\u05D6\u05E8\u05EA \u05DC\u05D7\u05DC\u05E7 \u05E9\u05D1\u05D9\u05E7\u05E9 \u05D0\u05D5\u05EA\u05D4."
      },
      alongTheWay: "\u05D1\u05D3\u05E8\u05DA \u05D4\u05D9\u05D0 {effects}.",
      effects: {
        filesystem: "\u05E7\u05D5\u05E8\u05D0\u05EA \u05D5\u05E9\u05D5\u05DE\u05E8\u05EA \u05E7\u05D1\u05E6\u05D9\u05DD \u05D1\u05DE\u05D7\u05E9\u05D1 \u05D4\u05D6\u05D4",
        "git-vcs": "\u05E7\u05D5\u05E8\u05D0\u05EA \u05D0\u05EA \u05D4\u05D9\u05E1\u05D8\u05D5\u05E8\u05D9\u05D9\u05EA \u05D4-Git",
        github: "\u05DE\u05EA\u05E7\u05E9\u05E8\u05EA \u05E2\u05DD GitHub",
        "azure-devops": "\u05DE\u05EA\u05E7\u05E9\u05E8\u05EA \u05E2\u05DD Azure DevOps",
        "ai-provider": "\u05E4\u05D5\u05E0\u05D4 \u05DC\u05DE\u05D5\u05D3\u05DC AI",
        "http-api": "\u05E7\u05D5\u05E8\u05D0\u05EA \u05DC\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9 web",
        "sql-database": "\u05E7\u05D5\u05E8\u05D0\u05EA \u05D5\u05DB\u05D5\u05EA\u05D1\u05EA \u05DC\u05DE\u05E1\u05D3 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
        "cosmos-nosql": "\u05E7\u05D5\u05E8\u05D0\u05EA \u05D5\u05DB\u05D5\u05EA\u05D1\u05EA \u05DC\u05DE\u05D0\u05D2\u05E8 \u05D4\u05DE\u05E1\u05DE\u05DB\u05D9\u05DD",
        "redis-cache": "\u05DE\u05E9\u05EA\u05DE\u05E9\u05EA \u05D1-cache \u05DE\u05D4\u05D9\u05E8",
        "blob-storage": "\u05E9\u05D5\u05DE\u05E8\u05EA \u05D5\u05E9\u05D5\u05DC\u05E4\u05EA \u05E7\u05D1\u05E6\u05D9\u05DD \u05DE\u05D0\u05D7\u05E1\u05D5\u05DF \u05D1\u05E2\u05E0\u05DF",
        "service-bus": "\u05E9\u05D5\u05DC\u05D7\u05EA \u05D5\u05DE\u05E7\u05D1\u05DC\u05EA \u05D4\u05D5\u05D3\u05E2\u05D5\u05EA \u05D1\u05EA\u05D5\u05E8",
        "azure-eventhub": "\u05DE\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD",
        kusto: "\u05DE\u05E8\u05D9\u05E6\u05D4 \u05E9\u05D0\u05D9\u05DC\u05EA\u05D5\u05EA \u05E2\u05DC \u05DE\u05D0\u05D2\u05E8 \u05D4\u05D0\u05E0\u05DC\u05D9\u05D8\u05D9\u05E7\u05D4",
        "key-vault": "\u05E9\u05D5\u05DC\u05E4\u05EA \u05E1\u05D5\u05D3\u05D5\u05EA"
      },
      unreached: {
        noCallers: "\u05D0\u05D9\u05DF \u05DC\u05D5 \u05D0\u05E3 \u05E7\u05D5\u05E8\u05D0 \u05D5\u05D0\u05E3 import \u05DE\u05D0\u05E3 \u05DE\u05D5\u05D3\u05D5\u05DC \u05D1-repository",
        referencedOnly: "\u05DE\u05D5\u05D6\u05DB\u05E8 \u05E8\u05E7 \u05D1\u05E7\u05D5\u05D3 \u05E9\u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D9\u05DD \u05D0\u05DC\u05D9\u05D5 ({callers}) \u2014 \u05D0\u05D9\u05DF \u05D0\u05DC\u05D9\u05D5 \u05D0\u05E3 \u05DE\u05E1\u05DC\u05D5\u05DC \u05DE\u05E0\u05E7\u05D5\u05D3\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4"
      }
    },
    changes: {
      retiredStep: "\u05E9\u05DC\u05D1 \u05D9\u05E9\u05DF \u05E9\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4 \u05DE\u05E1\u05D9\u05E8",
      newStep: "\u05E9\u05DC\u05D1 \u05D7\u05D3\u05E9 ({title}): {purpose}",
      addsToHandle: "\u05D4\u05D5\u05E1\u05E4\u05EA {title} \u05DC\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1-{what}",
      updatesHow: "\u05E2\u05D3\u05DB\u05D5\u05DF \u05D4\u05D0\u05D5\u05E4\u05DF \u05E9\u05D1\u05D5 {title} \u05DE\u05D8\u05E4\u05DC \u05D1-{methods}",
      refines: "\u05E9\u05D9\u05E4\u05D5\u05E8 \u05D4\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05D1\u05E7\u05E9\u05D5\u05EA \u05D5\u05D1\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D1\u05EA\u05D5\u05DA {title}",
      introduces: "\u05D4\u05D5\u05E1\u05E4\u05EA {steps}",
      introducesTo: "\u05D4\u05D5\u05E1\u05E4\u05EA {steps} \u05DC\u05D8\u05D5\u05D1\u05EA {methods}",
      bypassFromTo: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05E7\u05E8\u05D9\u05D0\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4 \u05DE-{source} \u05D0\u05DC {target}, \u05E9\u05E2\u05D5\u05E7\u05E4\u05EA \u05D0\u05EA \u05D4\u05E9\u05DB\u05D1\u05D4 \u05E9\u05D1\u05D9\u05E0\u05D9\u05D4\u05DD",
      retires: "\u05D4\u05E1\u05E8\u05EA {steps}",
      retiresAfter: "{summary}; \u05D4\u05E1\u05E8\u05EA {steps}",
      clauses: {
        bypassCall: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05E7\u05E8\u05D9\u05D0\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4 \u05E9\u05E2\u05D5\u05E7\u05E4\u05EA \u05E9\u05DB\u05D1\u05D4 \u05D0\u05DC {targets}",
        connectsTo: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D0\u05DC {targets}",
        adds: "\u05D4\u05D5\u05E1\u05E4\u05EA {items}",
        removes: "\u05D4\u05E1\u05E8\u05EA {items}",
        safetyCheck: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05D1\u05D3\u05D9\u05E7\u05EA \u05D1\u05D8\u05D9\u05D7\u05D5\u05EA ({rule})",
        callsDirectly: "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4 \u05D0\u05DC {targets}, \u05DE\u05E2\u05D1\u05E8 \u05DC\u05D2\u05D1\u05D5\u05DC\u05D5\u05EA \u05D4\u05E9\u05DB\u05D1\u05D5\u05EA",
        nowConnectsTo: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D7\u05D3\u05E9 \u05D0\u05DC {targets}",
        addsSupport: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05EA\u05DE\u05D9\u05DB\u05D4 \u05D1-{actions}",
        handlesRoutes: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05D8\u05D9\u05E4\u05D5\u05DC \u05D1-{routes}",
        reportsError: '\u05D4\u05D7\u05D6\u05E8\u05EA \u05D4\u05E9\u05D2\u05D9\u05D0\u05D4 "{message}" \u05DB\u05E9\u05D4\u05D1\u05D3\u05D9\u05E7\u05D4 \u05E0\u05DB\u05E9\u05DC\u05EA',
        updatesControls: '\u05E2\u05D3\u05DB\u05D5\u05DF \u05D4\u05E4\u05E7\u05D3\u05D9\u05DD \u05E9\u05DC "{label}" \u05D1\u05DE\u05DE\u05E9\u05E7',
        updatesStatus: "\u05E2\u05D3\u05DB\u05D5\u05DF \u05D4\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA HTTP {codes}",
        readsSettings: "\u05E7\u05E8\u05D9\u05D0\u05EA \u05D4\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA {keys}",
        tracks: "\u05DE\u05E2\u05E7\u05D1 \u05D0\u05D7\u05E8\u05D9 {fields}",
        updates: "\u05E2\u05D3\u05DB\u05D5\u05DF {actions}",
        retiresCalls: "\u05D4\u05E1\u05E8\u05EA \u05D4\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05D0\u05DC {targets}"
      },
      decisions: {
        guard: "\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05EA\u05E7\u05D9\u05E0\u05D5\u05EA \u05DC\u05E7\u05DC\u05D8",
        retry: "\u05E0\u05D9\u05E1\u05D9\u05D5\u05E0\u05D5\u05EA \u05D7\u05D5\u05D6\u05E8\u05D9\u05DD \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05D9\u05DD",
        errors: "\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA",
        branch: "\u05D7\u05D5\u05E7\u05D9 \u05E0\u05D9\u05EA\u05D5\u05D1 \u05DE\u05D5\u05EA\u05E0\u05D9\u05DD",
        loop: "\u05E2\u05D9\u05D1\u05D5\u05D3 \u05D1\u05D0\u05E6\u05D5\u05D5\u05EA \u05D1\u05DC\u05D5\u05DC\u05D0\u05D4"
      },
      node: {
        addsView: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05D4\u05DE\u05E1\u05DA {title}{details}.",
        viewFor: " \u05E2\u05D1\u05D5\u05E8 {labels}",
        viewTo: " \u05E9\u05DE\u05D0\u05E4\u05E9\u05E8 {actions}",
        viewSendsTo: " \u05D5\u05E9\u05D5\u05DC\u05D7 \u05E4\u05E2\u05D5\u05DC\u05D5\u05EA \u05D0\u05DC {targets}",
        addsRoute: "\u05D4\u05D5\u05E1\u05E4\u05EA {title} \u05DC\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05D1\u05E7\u05E9\u05D5\u05EA {route}{details}.",
        incomingHttp: "HTTP \u05E0\u05DB\u05E0\u05E1\u05D5\u05EA",
        routeTo: " \u05DB\u05D3\u05D9 \u05DC\u05D1\u05E6\u05E2 {actions}",
        routeThrough: " \u05D3\u05E8\u05DA {targets}",
        introducesActions: "\u05D4\u05D5\u05E1\u05E4\u05EA {title} \u05DB\u05D3\u05D9 \u05DC\u05D1\u05E6\u05E2 {actions}{details}.",
        using: " \u05D1\u05E2\u05D6\u05E8\u05EA {targets}",
        enforcing: " \u05EA\u05D5\u05DA \u05D0\u05DB\u05D9\u05E4\u05EA {rules}",
        introducesContract: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05D7\u05D5\u05D6\u05D4 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD {title}, \u05E9\u05E2\u05D5\u05E7\u05D1 \u05D0\u05D7\u05E8\u05D9 {fields}.",
        introducesConnecting: "\u05D4\u05D5\u05E1\u05E4\u05EA {title}, \u05E9\u05DE\u05D7\u05D1\u05E8 \u05E9\u05DC\u05D1\u05D9\u05DD \u05D1\u05EA\u05D4\u05DC\u05D9\u05DA \u05E2\u05DD {targets}.",
        introducesHandling: "\u05D4\u05D5\u05E1\u05E4\u05EA {title} \u05DC\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA {what} \u05D1\u05EA\u05D4\u05DC\u05D9\u05DA.",
        removesSoNoLonger: "\u05D4\u05E1\u05E8\u05EA {title}, \u05DB\u05DA \u05E9-{callers} \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05DE\u05E8\u05D9\u05E5 \u05D0\u05EA {actions}.",
        removesDisconnects: "\u05D4\u05E1\u05E8\u05EA {title} \u05D5\u05E0\u05D9\u05EA\u05D5\u05E7\u05D5 \u05DE-{callers}.",
        removesRetires: "\u05D4\u05E1\u05E8\u05EA {title} \u05D9\u05D7\u05D3 \u05E2\u05DD \u05D4\u05DC\u05D5\u05D2\u05D9\u05E7\u05D4 \u05E9\u05DC {actions}.",
        removes: "\u05D4\u05E1\u05E8\u05EA {title} \u05DE\u05D4\u05EA\u05D4\u05DC\u05D9\u05DA \u05D4\u05E4\u05E2\u05D9\u05DC \u05E9\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA.",
        updatesLogic: "\u05E2\u05D3\u05DB\u05D5\u05DF \u05D4\u05DC\u05D5\u05D2\u05D9\u05E7\u05D4 \u05E9\u05DC {title} \u05E2\u05D1\u05D5\u05E8 {action}.",
        externalBoundary: "\u05D2\u05D1\u05D5\u05DC \u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D4 \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9 \u05E9\u05DE\u05D7\u05D1\u05E8 \u05D0\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D0\u05DC {system}."
      },
      rationale: {
        retired: "\u05D4\u05E1\u05E8\u05EA \u05E7\u05D5\u05D3 \u05D9\u05E9\u05DF \u05E9\u05DC\u05D0 \u05D1\u05E9\u05D9\u05DE\u05D5\u05E9, \u05DB\u05D3\u05D9 \u05E9\u05DB\u05DC \u05D4\u05E7\u05D5\u05E8\u05D0\u05D9\u05DD \u05D9\u05E2\u05D1\u05E8\u05D5 \u05D1\u05DE\u05E1\u05DC\u05D5\u05DC \u05E4\u05E2\u05D9\u05DC \u05D0\u05D7\u05D3 \u05D5\u05D1\u05E8\u05D5\u05E8.",
        resilience: "\u05DB\u05D3\u05D9 \u05E9\u05EA\u05E7\u05DC\u05D5\u05EA \u05D6\u05DE\u05E0\u05D9\u05D5\u05EA \u05D1\u05E8\u05E9\u05EA \u05D0\u05D5 \u05D1\u05E9\u05D9\u05E8\u05D5\u05EA \u05DC\u05D0 \u05D9\u05E4\u05D9\u05DC\u05D5 \u05D0\u05EA \u05D4\u05D1\u05E7\u05E9\u05D4.",
        validation: "\u05DB\u05D3\u05D9 \u05DC\u05EA\u05E4\u05D5\u05E1 \u05E7\u05DC\u05D8 \u05DC\u05D0 \u05EA\u05E7\u05D9\u05DF \u05D0\u05D5 \u05DE\u05E1\u05D5\u05DB\u05DF \u05DE\u05D5\u05E7\u05D3\u05DD, \u05DC\u05E4\u05E0\u05D9 \u05E9\u05D4-state \u05DE\u05E9\u05EA\u05E0\u05D4 \u05D1\u05D4\u05DE\u05E9\u05DA.",
        external: "\u05DB\u05D3\u05D9 \u05DC\u05D7\u05D1\u05E8 \u05D0\u05EA \u05D4\u05E9\u05DC\u05D1 \u05D4\u05D6\u05D4 \u05DC\u05D0\u05D7\u05E1\u05D5\u05DF \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9 \u05D0\u05D5 \u05DC-APIs \u05E9\u05D4\u05E4\u05D9\u05E6'\u05E8 \u05E6\u05E8\u05D9\u05DA.",
        screen: "\u05DB\u05D3\u05D9 \u05DC\u05EA\u05EA \u05EA\u05DE\u05D5\u05E0\u05D4 \u05D1\u05E8\u05D5\u05E8\u05D4 \u05D9\u05D5\u05EA\u05E8 \u05D5\u05E9\u05DC\u05D9\u05D8\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4 \u05DE\u05EA\u05D5\u05DA \u05D4\u05DE\u05E1\u05DA.",
        general: "\u05DB\u05D3\u05D9 \u05DC\u05EA\u05DE\u05D5\u05DA \u05D1\u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05D4\u05DE\u05E2\u05D5\u05D3\u05DB\u05E0\u05EA \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4 \u05D1-branch \u05D4\u05D6\u05D4."
      }
    },
    improvements: {
      layerName: "\u05E9\u05DB\u05D1\u05EA {layer}",
      directCall: "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4",
      bypass: {
        title: "\u05E0\u05D9\u05EA\u05D5\u05E7 \u05D4\u05D2\u05D9\u05E9\u05D4 \u05D4\u05D9\u05E9\u05D9\u05E8\u05D4 \u05E9\u05DC {source} \u05D0\u05DC {target}",
        whatToChange: "\u05DC\u05D4\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA {source} ({sourceLayer}) \u05D3\u05E8\u05DA \u05E9\u05D9\u05E8\u05D5\u05EA \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05D0\u05D5 \u05DE\u05DE\u05E9\u05E7, \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05E7\u05E8\u05D5\u05D0 \u05DC-{target} ({targetLayer}) \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05D3\u05E8\u05DA {via}.",
        whyItMatters: "\u05E6\u05D9\u05DE\u05D5\u05D3 \u05D9\u05E9\u05D9\u05E8 \u05D1\u05D9\u05DF \u05E0\u05E7\u05D5\u05D3\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DC\u05EA\u05E9\u05EA\u05D9\u05EA \u05E2\u05D5\u05E7\u05E3 \u05D0\u05EA \u05D4\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05E9\u05DC \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF, \u05DE\u05E9\u05DB\u05E4\u05DC \u05D7\u05D5\u05E7\u05D9 \u05EA\u05D6\u05DE\u05D5\u05E8 \u05D1\u05D9\u05DF \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D4\u05DB\u05E0\u05D9\u05E1\u05D4 \u05D5\u05DE\u05E7\u05E9\u05D4 \u05E2\u05DC \u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D9\u05D7\u05D9\u05D3\u05D4."
      },
      cycle: {
        title: "\u05E9\u05D1\u05D9\u05E8\u05EA \u05D4\u05EA\u05DC\u05D5\u05EA \u05D4\u05DE\u05E2\u05D2\u05DC\u05D9\u05EA \u05D1\u05D9\u05DF {first} \u05DC-{second}",
        whatToChange: "\u05DC\u05D7\u05DC\u05E5 \u05D0\u05EA \u05D4\u05D7\u05D5\u05D6\u05D4 \u05D0\u05D5 \u05D0\u05EA \u05D4-callback \u05E9-{first} \u05D5-{second} \u05D7\u05D5\u05DC\u05E7\u05D9\u05DD \u05DC\u05DE\u05DE\u05E9\u05E7 \u05D9\u05D9\u05E2\u05D5\u05D3\u05D9 \u05D0\u05D5 \u05DC-domain event, \u05DB\u05DA \u05E9\u05D4\u05EA\u05DC\u05D5\u05EA \u05EA\u05D6\u05E8\u05D5\u05DD \u05DC\u05DB\u05D9\u05D5\u05D5\u05DF \u05D0\u05D7\u05D3 \u05D1\u05DC\u05D1\u05D3.",
        whyItMatters: "\u05EA\u05DC\u05D5\u05EA \u05D4\u05D3\u05D3\u05D9\u05EA \u05D2\u05D5\u05E8\u05DE\u05EA \u05DC\u05DB\u05DC \u05E2\u05E8\u05D9\u05DB\u05D4, \u05D2\u05DD \u05D1\u05E2\u05D6\u05E8\u05EA AI, \u05DC\u05D4\u05EA\u05D2\u05DC\u05D2\u05DC \u05DC\u05E9\u05E0\u05D9 \u05D4\u05E6\u05D3\u05D3\u05D9\u05DD, \u05DE\u05E1\u05D1\u05DB\u05EA \u05D0\u05EA \u05E1\u05D3\u05E8 \u05D4\u05D0\u05EA\u05D7\u05D5\u05DC \u05D5\u05DE\u05D5\u05E0\u05E2\u05EA \u05D1\u05D3\u05D9\u05E7\u05D4 \u05DE\u05D1\u05D5\u05D3\u05D3\u05EA \u05E9\u05DC \u05DB\u05DC \u05DE\u05D5\u05D3\u05D5\u05DC."
      },
      io: {
        title: "\u05D4\u05D2\u05E0\u05D4 \u05E2\u05DC \u05D2\u05D1\u05D5\u05DC \u05D4-I/O \u05D4\u05D7\u05D9\u05E6\u05D5\u05E0\u05D9 \u05D1-{name}",
        whatToChange: "\u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05D8\u05D9\u05E4\u05D5\u05DC \u05DE\u05D5\u05D1\u05E0\u05D4 \u05D1\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA, \u05EA\u05DE\u05D9\u05DB\u05D4 \u05D1-timeout \u05D5\u05D1\u05D1\u05D9\u05D8\u05D5\u05DC, \u05D5\u05D4\u05E7\u05E9\u05E8 \u05D1\u05E8\u05D5\u05E8 \u05DC\u05DB\u05E9\u05DC\u05D9\u05DD \u05E1\u05D1\u05D9\u05D1 \u05D4\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05DC-{system}.",
        whatToChangeInMethod: "\u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05D8\u05D9\u05E4\u05D5\u05DC \u05DE\u05D5\u05D1\u05E0\u05D4 \u05D1\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA, \u05EA\u05DE\u05D9\u05DB\u05D4 \u05D1-timeout \u05D5\u05D1\u05D1\u05D9\u05D8\u05D5\u05DC, \u05D5\u05D4\u05E7\u05E9\u05E8 \u05D1\u05E8\u05D5\u05E8 \u05DC\u05DB\u05E9\u05DC\u05D9\u05DD \u05E1\u05D1\u05D9\u05D1 \u05D4\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05DC-{system} \u05D1-{method}().",
        whyItMatters: "\u05DB\u05E9\u05D2\u05D1\u05D5\u05DC I/O \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9 \u05DC\u05D0 \u05DE\u05D5\u05D2\u05DF, \u05D7\u05E8\u05D9\u05D2\u05D5\u05EA \u05D2\u05D5\u05DC\u05DE\u05D9\u05D5\u05EA \u05E9\u05DC \u05E8\u05E9\u05EA, CLI \u05D0\u05D5 \u05D0\u05D7\u05E1\u05D5\u05DF \u05E2\u05D5\u05DC\u05D5\u05EA \u05D1\u05DE\u05E2\u05DC\u05D4 \u05DE\u05D7\u05E1\u05E0\u05D9\u05EA \u05D4\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05D1\u05DC\u05D9 \u05E9\u05D5\u05DD \u05D4\u05E7\u05E9\u05E8 \u05DC\u05D0\u05D1\u05D7\u05D5\u05DF."
      },
      complexity: {
        title: "\u05E4\u05D9\u05E6\u05D5\u05DC \u05EA\u05D7\u05D5\u05DE\u05D9 \u05D4\u05D0\u05D7\u05E8\u05D9\u05D5\u05EA \u05D1\u05E0\u05E7\u05D5\u05D3\u05D4 \u05D4\u05D7\u05DE\u05D4 {name}",
        lines: plural({ one: "\u05E9\u05D5\u05E8\u05D4 \u05D0\u05D7\u05EA", two: "\u05E9\u05EA\u05D9 \u05E9\u05D5\u05E8\u05D5\u05EA", other: "{count} \u05E9\u05D5\u05E8\u05D5\u05EA" }),
        methods: plural({ one: "\u05DE\u05EA\u05D5\u05D3\u05D4 \u05D0\u05D7\u05EA", two: "\u05E9\u05EA\u05D9 \u05DE\u05EA\u05D5\u05D3\u05D5\u05EA", other: "{count} \u05DE\u05EA\u05D5\u05D3\u05D5\u05EA" }),
        dependencies: plural({
          one: "\u05EA\u05DC\u05D5\u05EA \u05D9\u05D5\u05E6\u05D0\u05EA \u05D0\u05D7\u05EA",
          two: "\u05E9\u05EA\u05D9 \u05EA\u05DC\u05D5\u05D9\u05D5\u05EA \u05D9\u05D5\u05E6\u05D0\u05D5\u05EA",
          other: "{count} \u05EA\u05DC\u05D5\u05D9\u05D5\u05EA \u05D9\u05D5\u05E6\u05D0\u05D5\u05EA"
        }),
        whatToChange: "\u05DC\u05D7\u05DC\u05E5 \u05DE-{name} ({stats}) \u05EA\u05D7\u05D5\u05DE\u05D9 \u05D0\u05D7\u05E8\u05D9\u05D5\u05EA \u05DE\u05D2\u05D5\u05D1\u05E9\u05D9\u05DD \u05DC\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05DE\u05DE\u05D5\u05E7\u05D3\u05D9\u05DD \u05E9\u05E2\u05D5\u05D1\u05D3\u05D9\u05DD \u05D9\u05D7\u05D3.",
        whyItMatters: "\u05E8\u05D9\u05DB\u05D5\u05D6 \u05E9\u05DC \u05D9\u05D5\u05EA\u05E8 \u05DE\u05D3\u05D9 \u05EA\u05D7\u05D5\u05DE\u05D9 \u05D0\u05D7\u05E8\u05D9\u05D5\u05EA \u05D1\u05E8\u05DB\u05D9\u05D1 \u05D0\u05D7\u05D3 \u05DE\u05D2\u05D3\u05D9\u05DC \u05D0\u05EA \u05D4\u05E1\u05D9\u05DB\u05D5\u05D9 \u05DC\u05E7\u05D5\u05E0\u05E4\u05DC\u05D9\u05E7\u05D8\u05D9\u05DD \u05D1-merge, \u05D0\u05EA \u05D4\u05E2\u05D5\u05DE\u05E1 \u05D1-code review \u05D5\u05D0\u05EA \u05E8\u05D3\u05D9\u05D5\u05E1 \u05D4\u05D4\u05E9\u05E4\u05E2\u05D4 \u05E9\u05DC \u05DB\u05DC \u05E9\u05D9\u05E0\u05D5\u05D9."
      },
      tests: {
        title: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05DC-{names} \u05E9\u05E9\u05D5\u05E0\u05D5",
        whatToChange: "\u05DC\u05DB\u05EA\u05D5\u05D1 \u05D1\u05D3\u05D9\u05E7\u05D5\u05EA \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05D5\u05EA \u05DE\u05DE\u05D5\u05E7\u05D3\u05D5\u05EA \u05DC\u05EA\u05E8\u05D7\u05D9\u05E9\u05D9\u05DD \u05D4\u05E2\u05D9\u05E7\u05E8\u05D9\u05D9\u05DD \u05D5\u05DC\u05DE\u05E7\u05E8\u05D9 \u05D4\u05E7\u05E6\u05D4 \u05E9\u05DC \u05DB\u05E9\u05DC \u05D1-{names}.",
        whyItMatters: "\u05D7\u05D5\u05D6\u05D9\u05DD \u05D4\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA\u05D9\u05D9\u05DD \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05D9\u05DD \u05EA\u05D5\u05E4\u05E1\u05D9\u05DD \u05E8\u05D2\u05E8\u05E1\u05D9\u05D5\u05EA \u05DE\u05D9\u05D3, \u05DB\u05E9\u05E1\u05D5\u05DB\u05E0\u05D9 \u05E7\u05D5\u05D3 \u05DE\u05D1\u05D5\u05E1\u05E1\u05D9 AI \u05E2\u05D5\u05D1\u05D3\u05D9\u05DD \u05E2\u05DC \u05D4\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05D4\u05D0\u05DC\u05D4."
      }
    },
    ask: {
      steps: "\u05E9\u05DC\u05D1\u05D9\u05DD ({count})",
      codeEvidence: "\u05E8\u05D0\u05D9\u05D5\u05EA \u05DE\u05D4\u05E7\u05D5\u05D3",
      calls: "\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA",
      callsLayer: "\u05E7\u05D5\u05E8\u05D0\u05EA \u05D0\u05DC {name}: {why}",
      calledByLayer: "\u05E0\u05E7\u05E8\u05D0\u05EA \u05E2\u05DC \u05D9\u05D3\u05D9 {name}: {why}",
      modules: plural({ one: "\u05D9\u05E9 \u05D1\u05D4 \u05DE\u05D5\u05D3\u05D5\u05DC \u05D0\u05D7\u05D3.", two: "\u05D9\u05E9 \u05D1\u05D4 \u05E9\u05E0\u05D9 \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD.", other: "\u05D9\u05E9 \u05D1\u05D4 {count} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD." }),
      systemOverview: "{repo} \u2014 \u05E1\u05E7\u05D9\u05E8\u05EA \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
      primaryFlows: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05D4\u05E2\u05D9\u05E7\u05E8\u05D9\u05D5\u05EA \u05DE\u05E7\u05E6\u05D4 \u05DC\u05E7\u05E6\u05D4",
      keyComponents: "\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05DE\u05E8\u05DB\u05D6\u05D9\u05D9\u05DD ({count})",
      status: "\u05E1\u05D8\u05D8\u05D5\u05E1",
      diffImpact: "\u05D4\u05D4\u05E9\u05E4\u05E2\u05D4 \u05E9\u05DC \u05D4-diff",
      diffImpactCounts: "+{added} \u05E0\u05D5\u05E1\u05E4\u05D5, ~{modified} \u05E9\u05D5\u05E0\u05D5, -{removed} \u05D4\u05D5\u05E1\u05E8\u05D5.",
      whatToChange: "\u05DE\u05D4 \u05DC\u05E9\u05E0\u05D5\u05EA",
      whyItMatters: "\u05DC\u05DE\u05D4 \u05D6\u05D4 \u05D7\u05E9\u05D5\u05D1",
      affectedFiles: "\u05E7\u05D1\u05E6\u05D9\u05DD \u05DE\u05D5\u05E9\u05E4\u05E2\u05D9\u05DD",
      flowConnection: "\u05D7\u05D9\u05D1\u05D5\u05E8 \u05D1\u05D6\u05E8\u05D9\u05DE\u05D4",
      kind: "\u05E1\u05D5\u05D2",
      resolvedViaInterface: "\u05D3\u05E8\u05DA \u05DE\u05DE\u05E9\u05E7 \u05D4-DI {name}",
      callOrTrigger: "\u05E7\u05E8\u05D9\u05D0\u05D4 / \u05D8\u05E8\u05D9\u05D2\u05E8",
      dependency: "\u05EA\u05DC\u05D5\u05EA",
      diffStatus: "\u05E1\u05D8\u05D8\u05D5\u05E1 \u05D1-diff",
      source: "\u05DE\u05E7\u05D5\u05E8",
      target: "\u05D9\u05E2\u05D3",
      layerName: "\u05E9\u05DB\u05D1\u05EA {layer}",
      location: "\u05DE\u05D9\u05E7\u05D5\u05DD",
      inboundCallers: "\u05E7\u05D5\u05E8\u05D0\u05D9\u05DD \u05E0\u05DB\u05E0\u05E1\u05D9\u05DD ({count})",
      topLevelEntrypoint: "\u05E0\u05E7\u05D5\u05D3\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05D1\u05E8\u05DE\u05D4 \u05D4\u05E2\u05DC\u05D9\u05D5\u05E0\u05D4",
      outboundDependencies: "\u05EA\u05DC\u05D5\u05D9\u05D5\u05EA \u05D9\u05D5\u05E6\u05D0\u05D5\u05EA ({count})",
      noneLeaf: "\u05D0\u05D9\u05DF (\u05E8\u05DB\u05D9\u05D1 \u05E2\u05DC\u05D4)",
      methods: "\u05DE\u05EA\u05D5\u05D3\u05D5\u05EA ({count})",
      structuralContext: "\u05D4\u05D4\u05E7\u05E9\u05E8 \u05D4\u05DE\u05D1\u05E0\u05D9 \u05E9\u05DC {id} \u05D1-{repo}, \u05DC\u05E4\u05D9 MoleCode."
    },
    decisions: {
      guardEmptySubject: "\u05E2\u05D5\u05E6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9-{subject} \u05E8\u05D9\u05E7 \u05D0\u05D5 \u05DC\u05D0 \u05EA\u05E7\u05D9\u05DF",
      guardEmpty: "\u05E2\u05D5\u05E6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05D4\u05E7\u05DC\u05D8 \u05E8\u05D9\u05E7 \u05D0\u05D5 \u05DC\u05D0 \u05EA\u05E7\u05D9\u05DF",
      guardAuth: "\u05E2\u05D5\u05E6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05D0\u05D9\u05DF \u05D4\u05E8\u05E9\u05D0\u05D4 \u05D0\u05D5 \u05D4\u05D6\u05D3\u05D4\u05D5\u05EA",
      guardRangeSubject: "\u05E2\u05D5\u05E6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9-{subject} \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D8\u05D5\u05D5\u05D7",
      guardRange: "\u05E2\u05D5\u05E6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05E7\u05DC\u05D8 \u05DE\u05E1\u05E4\u05E8\u05D9 \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D8\u05D5\u05D5\u05D7",
      guardRejectsSubject: "\u05D3\u05D5\u05D7\u05D4 \u05D0\u05EA \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05D4\u05D1\u05D3\u05D9\u05E7\u05D4 \u05E9\u05DC {subject} \u05E0\u05DB\u05E9\u05DC\u05EA",
      guardRejects: "\u05D3\u05D5\u05D7\u05D4 \u05D0\u05EA \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05D1\u05D3\u05D9\u05E7\u05EA \u05EA\u05E0\u05D0\u05D9 \u05DE\u05E7\u05D3\u05D9\u05DD \u05E0\u05DB\u05E9\u05DC\u05EA",
      guardReturnsSubject: "\u05D7\u05D5\u05D6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05D4\u05EA\u05E0\u05D0\u05D9 \u05D4\u05DE\u05E7\u05D3\u05D9\u05DD \u05E9\u05DC {subject} \u05DC\u05D0 \u05DE\u05EA\u05E7\u05D9\u05D9\u05DD",
      guardState: "\u05E2\u05D5\u05E6\u05E8 \u05DE\u05D5\u05E7\u05D3\u05DD \u05DB\u05E9\u05D4\u05DE\u05E6\u05D1 \u05DC\u05D0 \u05EA\u05E7\u05D9\u05DF",
      retryRate: "\u05DE\u05E0\u05E1\u05D4 \u05E9\u05D5\u05D1 \u05DB\u05E9\u05D4\u05E9\u05D9\u05E8\u05D5\u05EA \u05E9\u05DE\u05E2\u05DC\u05D9\u05D5 \u05DE\u05D2\u05D1\u05D9\u05DC \u05E7\u05E6\u05D1",
      retryBackoff: "\u05DE\u05E0\u05E1\u05D4 \u05E9\u05D5\u05D1 \u05D0\u05D7\u05E8\u05D9 \u05DB\u05E9\u05DC \u05D6\u05DE\u05E0\u05D9, \u05E2\u05DD \u05D4\u05DE\u05EA\u05E0\u05D4 \u05E9\u05D2\u05D3\u05DC\u05D4 \u05D1\u05DB\u05DC \u05E0\u05D9\u05E1\u05D9\u05D5\u05DF",
      retryTransient: "\u05DE\u05E0\u05E1\u05D4 \u05E9\u05D5\u05D1 \u05D0\u05D7\u05E8\u05D9 \u05DB\u05E9\u05DC \u05D6\u05DE\u05E0\u05D9, \u05D1\u05DE\u05E1\u05E4\u05E8 \u05E0\u05D9\u05E1\u05D9\u05D5\u05E0\u05D5\u05EA \u05DE\u05D5\u05D2\u05D1\u05DC",
      branchSwitchSubject: "\u05DE\u05E0\u05EA\u05D1 \u05D0\u05EA \u05D4\u05EA\u05D4\u05DC\u05D9\u05DA \u05DC\u05E4\u05D9 \u05D4\u05E2\u05E8\u05DB\u05D9\u05DD \u05D4\u05E9\u05D5\u05E0\u05D9\u05DD \u05E9\u05DC {subject}",
      branchSwitch: "\u05DE\u05E0\u05EA\u05D1 \u05D0\u05EA \u05D4\u05EA\u05D4\u05DC\u05D9\u05DA \u05D1\u05D9\u05DF \u05DB\u05DE\u05D4 \u05DE\u05E7\u05E8\u05D9\u05DD \u05E0\u05E4\u05E8\u05D3\u05D9\u05DD",
      branchValidation: "\u05DE\u05EA\u05E4\u05E6\u05DC \u05DB\u05E9\u05EA\u05E0\u05D0\u05D9 \u05E9\u05DC \u05D4\u05D5\u05E0\u05D0\u05D4 \u05D0\u05D5 \u05E9\u05DC \u05D1\u05D3\u05D9\u05E7\u05EA \u05EA\u05E7\u05D9\u05E0\u05D5\u05EA \u05DE\u05EA\u05E7\u05D9\u05D9\u05DD",
      branchRoute: "\u05DE\u05E0\u05EA\u05D1 \u05D1\u05E7\u05E9\u05D4 \u05E0\u05DB\u05E0\u05E1\u05EA \u05DC\u05E4\u05D9 \u05D4\u05E0\u05EA\u05D9\u05D1 \u05D0\u05D5 \u05DC\u05E4\u05D9 \u05D4-HTTP verb",
      branchCache: "\u05DE\u05EA\u05E4\u05E6\u05DC \u05DC\u05E4\u05D9 \u05D4\u05D0\u05DD \u05D9\u05E9 \u05DE\u05E6\u05D1 \u05E9\u05DE\u05D5\u05E8 \u05D1-cache",
      branchStatus: "\u05DE\u05EA\u05E4\u05E6\u05DC \u05DC\u05E4\u05D9 \u05D4\u05E1\u05D8\u05D8\u05D5\u05E1 \u05D0\u05D5 \u05D4\u05EA\u05D5\u05E6\u05D0\u05D4 \u05E9\u05DC \u05D4\u05E4\u05E2\u05D5\u05DC\u05D4",
      branchWhenSubject: "\u05DE\u05EA\u05E4\u05E6\u05DC \u05DB\u05E9\u05D4\u05EA\u05E0\u05D0\u05D9 \u05E2\u05DC {subject} \u05DE\u05EA\u05E7\u05D9\u05D9\u05DD",
      branchWhen: "\u05DE\u05EA\u05E4\u05E6\u05DC \u05DB\u05E9\u05EA\u05E0\u05D0\u05D9 \u05D1\u05D6\u05DE\u05DF \u05E8\u05D9\u05E6\u05D4 \u05DE\u05EA\u05E7\u05D9\u05D9\u05DD",
      loopWhileSubject: "\u05D7\u05D5\u05D6\u05E8 \u05E2\u05DC \u05D4\u05E2\u05D9\u05D1\u05D5\u05D3 \u05DB\u05DC \u05E2\u05D5\u05D3 \u05D4\u05EA\u05E0\u05D0\u05D9 \u05E2\u05DC {subject} \u05DE\u05EA\u05E7\u05D9\u05D9\u05DD",
      loopWhile: "\u05D7\u05D5\u05D6\u05E8 \u05E2\u05DC \u05D4\u05E2\u05D9\u05D1\u05D5\u05D3 \u05DB\u05DC \u05E2\u05D5\u05D3 \u05EA\u05E0\u05D0\u05D9 \u05D4\u05D4\u05DE\u05E9\u05DA \u05DE\u05EA\u05E7\u05D9\u05D9\u05DD",
      loopEachSubject: "\u05E2\u05D5\u05D1\u05E8 \u05E2\u05DC \u05DB\u05DC \u05E4\u05E8\u05D9\u05D8 \u05D1-{subject}",
      loopEach: "\u05E2\u05D5\u05D1\u05E8 \u05E2\u05DC \u05D4\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD \u05D1\u05D0\u05D5\u05E1\u05E3 \u05D0\u05D7\u05D3 \u05D0\u05D7\u05E8\u05D9 \u05D4\u05E9\u05E0\u05D9",
      tryDatabase: "\u05E2\u05D5\u05D8\u05E3 \u05D0\u05EA \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05D1\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA \u05E9\u05DC \u05E4\u05E2\u05D5\u05DC\u05D5\u05EA \u05E2\u05DC \u05DE\u05E1\u05D3 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
      tryNetwork: "\u05E2\u05D5\u05D8\u05E3 \u05D0\u05EA \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05D1\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA \u05E9\u05DC \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05E8\u05E9\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D5\u05EA",
      tryAny: "\u05E2\u05D5\u05D8\u05E3 \u05D0\u05EA \u05D4\u05D1\u05D9\u05E6\u05D5\u05E2 \u05D1\u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA",
      throwValidationSubject: "\u05D6\u05D5\u05E8\u05E7 \u05E9\u05D2\u05D9\u05D0\u05EA \u05D5\u05DC\u05D9\u05D3\u05E6\u05D9\u05D4 \u05DB\u05E9-{subject} \u05DC\u05D0 \u05EA\u05E7\u05D9\u05DF",
      throwValidation: "\u05D6\u05D5\u05E8\u05E7 \u05E9\u05D2\u05D9\u05D0\u05EA \u05D5\u05DC\u05D9\u05D3\u05E6\u05D9\u05D4 \u05DB\u05E9\u05D4\u05E7\u05DC\u05D8 \u05DE\u05E4\u05E8 \u05D0\u05EA \u05D7\u05D5\u05E7\u05D9 \u05D4\u05D3\u05D5\u05DE\u05D9\u05D9\u05DF",
      throwAuth: "\u05D6\u05D5\u05E8\u05E7 \u05E9\u05D2\u05D9\u05D0\u05EA \u05D4\u05E8\u05E9\u05D0\u05D4 \u05DB\u05E9\u05DC\u05E7\u05D5\u05E8\u05D0 \u05D0\u05D9\u05DF \u05D0\u05EA \u05D4\u05D2\u05D9\u05E9\u05D4 \u05D4\u05E0\u05D3\u05E8\u05E9\u05EA",
      throwNotFound: "\u05D6\u05D5\u05E8\u05E7 \u05E9\u05D2\u05D9\u05D0\u05EA not found \u05DB\u05E9\u05D4\u05E8\u05E9\u05D5\u05DE\u05D4 \u05D4\u05DE\u05D1\u05D5\u05E7\u05E9\u05EA \u05D7\u05E1\u05E8\u05D4",
      throwFailureSubject: "\u05D6\u05D5\u05E8\u05E7 \u05E9\u05D2\u05D9\u05D0\u05D4 \u05DE\u05E4\u05D5\u05E8\u05E9\u05EA \u05DB\u05E9\u05D4\u05E4\u05E2\u05D5\u05DC\u05D4 \u05E2\u05DC {subject} \u05DC\u05D0 \u05D9\u05DB\u05D5\u05DC\u05D4 \u05DC\u05D4\u05E1\u05EA\u05D9\u05D9\u05DD",
      throwFailure: "\u05D6\u05D5\u05E8\u05E7 \u05E9\u05D2\u05D9\u05D0\u05D4 \u05DE\u05E4\u05D5\u05E8\u05E9\u05EA \u05DB\u05D3\u05D9 \u05DC\u05E2\u05E6\u05D5\u05E8 \u05D1\u05D9\u05E6\u05D5\u05E2 \u05DC\u05D0 \u05EA\u05E7\u05D9\u05DF"
    },
    triggerLabels: {
      userAction: "\u05E4\u05E2\u05D5\u05DC\u05EA \u05DE\u05E9\u05EA\u05DE\u05E9 \xB7 \u05DE\u05DE\u05E9\u05E7 \u05D0\u05D9\u05E0\u05D8\u05E8\u05D0\u05E7\u05D8\u05D9\u05D1\u05D9",
      mcpTool: "MCP \xB7 \u05D1\u05E7\u05E9\u05D4 \u05DC\u05DB\u05DC\u05D9 \u05E9\u05DC \u05E1\u05D5\u05DB\u05DF",
      cli: "CLI \xB7 \u05D4\u05E8\u05E6\u05EA \u05E4\u05E7\u05D5\u05D3\u05D4",
      httpServerSse: "\u05E9\u05E8\u05EA HTTP \xB7 API \u05DE\u05E7\u05D5\u05DE\u05D9 \u05D5-SSE",
      httpServer: "\u05E9\u05E8\u05EA HTTP \xB7 \u05DE\u05D0\u05E8\u05D7 API",
      httpApiSubject: "HTTP API \xB7 \u05D1\u05E7\u05E9\u05D5\u05EA {subject}",
      httpApi: "HTTP API \xB7 \u05D8\u05D9\u05E4\u05D5\u05DC \u05D1\u05D1\u05E7\u05E9\u05D5\u05EA",
      eventSubject: "\u05D6\u05E8\u05DD \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \xB7 \u05E6\u05E8\u05DB\u05DF {subject}",
      event: "\u05D6\u05E8\u05DD \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD \xB7 \u05E6\u05E8\u05DB\u05DF \u05D4\u05D5\u05D3\u05E2\u05D5\u05EA",
      scheduledSubject: "\u05DE\u05E9\u05D9\u05DE\u05D4 \u05DE\u05EA\u05D5\u05D6\u05DE\u05E0\u05EA \xB7 {subject}",
      scheduled: "\u05DE\u05E9\u05D9\u05DE\u05D4 \u05DE\u05EA\u05D5\u05D6\u05DE\u05E0\u05EA \xB7 \u05DE\u05E9\u05D9\u05DE\u05D4 \u05DE\u05D7\u05D6\u05D5\u05E8\u05D9\u05EA",
      copilotExtension: "Copilot Extension \xB7 \u05E7\u05E0\u05D1\u05E1 \u05D5\u05DB\u05DC\u05D9\u05DD",
      coreWorkflow: "\u05EA\u05D4\u05DC\u05D9\u05DA \u05DC\u05D9\u05D1\u05D4 \xB7 \u05EA\u05D6\u05DE\u05D5\u05E8",
      bootstrapUi: "\u05D0\u05EA\u05D7\u05D5\u05DC \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \xB7 \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DE\u05D4-UI",
      bootstrap: "\u05D0\u05EA\u05D7\u05D5\u05DC \u05D4\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \xB7 \u05DB\u05E0\u05D9\u05E1\u05D4",
      inferredSubject: "\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DE\u05E9\u05D5\u05E2\u05E8\u05EA \xB7 {subject}",
      inferred: "\u05DB\u05E0\u05D9\u05E1\u05D4 \u05DE\u05E9\u05D5\u05E2\u05E8\u05EA \xB7 \u05E9\u05D5\u05E8\u05E9 \u05D4\u05DE\u05D5\u05D3\u05D5\u05DC"
    },
    workflowStep: "\u05E9\u05DC\u05D1 \u05D1\u05EA\u05D4\u05DC\u05D9\u05DA",
    edges: {
      layerBypass: "\u05E2\u05E7\u05D9\u05E4\u05EA \u05E9\u05DB\u05D1\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D4",
      implements: "\u05DE\u05DE\u05DE\u05E9 \u05D7\u05D5\u05D6\u05D4",
      userAction: "\u05E4\u05E2\u05D5\u05DC\u05EA \u05DE\u05E9\u05EA\u05DE\u05E9",
      dispatches: "\u05DE\u05E4\u05E2\u05D9\u05DC \u05EA\u05D4\u05DC\u05D9\u05DA",
      domainRules: "\u05DE\u05D7\u05D9\u05DC \u05D7\u05D5\u05E7\u05D9 \u05D3\u05D5\u05DE\u05D9\u05D9\u05DF",
      persists: "\u05E9\u05D5\u05DE\u05E8 \u05E8\u05E9\u05D5\u05DE\u05D5\u05EA",
      delegates: "\u05DE\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05D6\u05E8\u05D9\u05DE\u05D4",
      httpRequest: "\u05D1\u05E7\u05E9\u05EA HTTP API",
      external: {
        "azure-eventhub": "\u05D6\u05E8\u05DD \u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD",
        "service-bus": "\u05D4\u05D5\u05D3\u05E2\u05D4 \u05D1\u05EA\u05D5\u05E8",
        "blob-storage": "I/O \u05DE\u05D5\u05DC blob storage",
        "sql-database": "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D5\u05DB\u05EA\u05D9\u05D1\u05D4 \u05D1-SQL",
        kusto: "\u05E9\u05D0\u05D9\u05DC\u05EA\u05EA \u05D0\u05E0\u05DC\u05D9\u05D8\u05D9\u05E7\u05D4",
        "cosmos-nosql": "\u05DE\u05D0\u05D2\u05E8 \u05DE\u05E1\u05DE\u05DB\u05D9\u05DD",
        "redis-cache": "\u05E9\u05DC\u05D9\u05E4\u05D4 \u05DE\u05D4-cache",
        "key-vault": "\u05E9\u05DC\u05D9\u05E4\u05EA \u05E1\u05D5\u05D3",
        "ai-provider": "\u05D4\u05E8\u05E6\u05EA \u05DE\u05D5\u05D3\u05DC",
        github: "API \u05E9\u05DC PR \u05D5-repo",
        "azure-devops": "API \u05E9\u05DC PR \u05D5-repo",
        "git-vcs": "\u05E7\u05E8\u05D9\u05D0\u05EA refs \u05D1-Git",
        filesystem: "\u05D0\u05D7\u05E1\u05D5\u05DF \u05D1\u05D3\u05D9\u05E1\u05E7",
        "http-api": "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05EA"
      }
    },
    verbs: {
      load: "\u05D8\u05D5\u05E2\u05E0\u05EA",
      save: "\u05E9\u05D5\u05DE\u05E8\u05EA",
      read: "\u05E7\u05D5\u05E8\u05D0\u05EA",
      write: "\u05DB\u05D5\u05EA\u05D1\u05EA",
      parse: "\u05DE\u05E4\u05E8\u05E7\u05EA",
      build: "\u05D1\u05D5\u05E0\u05D4",
      render: "\u05DE\u05E6\u05D9\u05D2\u05D4",
      draw: "\u05DE\u05E6\u05D9\u05D9\u05E8\u05EA",
      fetch: "\u05DE\u05D1\u05D9\u05D0\u05D4",
      send: "\u05E9\u05D5\u05DC\u05D7\u05EA",
      resolve: "\u05DE\u05D0\u05EA\u05E8\u05EA",
      detect: "\u05DE\u05D6\u05D4\u05D4",
      compute: "\u05DE\u05D7\u05E9\u05D1\u05EA",
      create: "\u05D9\u05D5\u05E6\u05E8\u05EA",
      delete: "\u05DE\u05D5\u05D7\u05E7\u05EA",
      remove: "\u05DE\u05E1\u05D9\u05E8\u05D4",
      update: "\u05DE\u05E2\u05D3\u05DB\u05E0\u05EA",
      edit: "\u05E2\u05D5\u05E8\u05DB\u05EA",
      run: "\u05DE\u05E8\u05D9\u05E6\u05D4",
      start: "\u05DE\u05E4\u05E2\u05D9\u05DC\u05D4",
      stop: "\u05E2\u05D5\u05E6\u05E8\u05EA",
      validate: "\u05DE\u05D0\u05DE\u05EA\u05EA",
      check: "\u05D1\u05D5\u05D3\u05E7\u05EA",
      format: "\u05DE\u05E2\u05E6\u05D1\u05EA",
      translate: "\u05DE\u05EA\u05E8\u05D2\u05DE\u05EA",
      list: "\u05DE\u05E4\u05E8\u05D8\u05EA",
      install: "\u05DE\u05EA\u05E7\u05D9\u05E0\u05D4",
      uninstall: "\u05DE\u05E1\u05D9\u05E8\u05D4",
      merge: "\u05DE\u05DE\u05D6\u05D2\u05EA",
      apply: "\u05DE\u05D7\u05D9\u05DC\u05D4",
      normalize: "\u05DE\u05E0\u05E8\u05DE\u05DC\u05EA",
      analyze: "\u05DE\u05E0\u05EA\u05D7\u05EA",
      open: "\u05E4\u05D5\u05EA\u05D7\u05EA",
      close: "\u05E1\u05D5\u05D2\u05E8\u05EA",
      watch: "\u05DE\u05E0\u05D8\u05E8\u05EA",
      sync: "\u05DE\u05E1\u05E0\u05DB\u05E8\u05E0\u05EA",
      stream: "\u05DE\u05D6\u05E8\u05D9\u05DE\u05D4",
      serve: "\u05DE\u05D2\u05D9\u05E9\u05D4",
      register: "\u05E8\u05D5\u05E9\u05DE\u05EA",
      publish: "\u05DE\u05E4\u05E8\u05E1\u05DE\u05EA",
      complete: "\u05DE\u05E9\u05DC\u05D9\u05DE\u05D4",
      ask: "\u05E9\u05D5\u05D0\u05DC\u05EA",
      tokenize: "\u05DE\u05E4\u05E8\u05E7\u05EA",
      highlight: "\u05DE\u05D3\u05D2\u05D9\u05E9\u05D4",
      route: "\u05DE\u05E0\u05EA\u05D1\u05EA",
      test: "\u05D1\u05D5\u05D3\u05E7\u05EA",
      mask: "\u05DE\u05E1\u05EA\u05D9\u05E8\u05D4",
      invalidate: "\u05DE\u05D1\u05D8\u05DC\u05EA",
      collect: "\u05D0\u05D5\u05E1\u05E4\u05EA",
      produce: "\u05DE\u05E4\u05D9\u05E7\u05D4",
      synthesize: "\u05DE\u05E8\u05DB\u05D9\u05D1\u05D4",
      summarize: "\u05DE\u05E1\u05DB\u05DE\u05EA",
      describe: "\u05DE\u05EA\u05D0\u05E8\u05EA",
      generate: "\u05DE\u05D9\u05D9\u05E6\u05E8\u05EA",
      execute: "\u05DE\u05D1\u05E6\u05E2\u05EA",
      extract: "\u05DE\u05D7\u05DC\u05E6\u05EA",
      find: "\u05DE\u05D5\u05E6\u05D0\u05EA",
      search: "\u05DE\u05D7\u05E4\u05E9\u05EA",
      select: "\u05D1\u05D5\u05D7\u05E8\u05EA",
      sort: "\u05DE\u05DE\u05D9\u05D9\u05E0\u05EA",
      filter: "\u05DE\u05E1\u05E0\u05E0\u05EA",
      group: "\u05DE\u05E7\u05D1\u05E6\u05EA",
      split: "\u05DE\u05E4\u05E6\u05DC\u05EA",
      convert: "\u05DE\u05DE\u05D9\u05E8\u05D4",
      emit: "\u05DE\u05E9\u05D3\u05E8\u05EA",
      enrich: "\u05DE\u05E2\u05E9\u05D9\u05E8\u05D4",
      refine: "\u05DE\u05E9\u05E4\u05E8\u05EA",
      trim: "\u05DE\u05E7\u05E6\u05E6\u05EA",
      place: "\u05DE\u05DE\u05E7\u05DE\u05EA",
      layout: "\u05E4\u05D5\u05E8\u05E1\u05EA",
      scan: "\u05E1\u05D5\u05E8\u05E7\u05EA",
      cache: "\u05E9\u05D5\u05DE\u05E8\u05EA \u05D1-cache",
      store: "\u05DE\u05D0\u05D7\u05E1\u05E0\u05EA",
      encode: "\u05DE\u05E7\u05D5\u05D3\u05D3\u05EA",
      decode: "\u05DE\u05E4\u05E2\u05E0\u05D7\u05EA",
      authenticate: "\u05DE\u05D0\u05DE\u05EA\u05EA",
      download: "\u05DE\u05D5\u05E8\u05D9\u05D3\u05D4",
      upload: "\u05DE\u05E2\u05DC\u05D4",
      import: "\u05DE\u05D9\u05D9\u05D1\u05D0\u05EA",
      export: "\u05DE\u05D9\u05D9\u05E6\u05D0\u05EA"
    },
    verbsTo: {
      connect: "\u05DE\u05EA\u05D7\u05D1\u05E8\u05EA",
      subscribe: "\u05E0\u05E8\u05E9\u05DE\u05EA",
      listen: "\u05DE\u05D0\u05D6\u05D9\u05E0\u05D4"
    },
    actions: {
      direct: "{verbs} \u05D0\u05EA {object}",
      to: "{verbs} {objectTo}",
      thing: "{thing}",
      sentence: "{actions}."
    },
    nouns: {
      setting: { the: "\u05D4\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA \u05E9\u05DC {repo}", to: "\u05DC\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA \u05E9\u05DC {repo}", of: "\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA", name: "\u05D4\u05D2\u05D3\u05E8\u05D5\u05EA" },
      preference: { the: "\u05D4\u05D4\u05E2\u05D3\u05E4\u05D5\u05EA \u05E9\u05DC {repo}", to: "\u05DC\u05D4\u05E2\u05D3\u05E4\u05D5\u05EA \u05E9\u05DC {repo}", of: "\u05D4\u05E2\u05D3\u05E4\u05D5\u05EA", name: "\u05D4\u05E2\u05D3\u05E4\u05D5\u05EA" },
      config: { the: "\u05E7\u05D5\u05D1\u05E6\u05D9 \u05D4\u05EA\u05E6\u05D5\u05E8\u05D4", to: "\u05DC\u05E7\u05D5\u05D1\u05E6\u05D9 \u05D4\u05EA\u05E6\u05D5\u05E8\u05D4", of: "\u05EA\u05E6\u05D5\u05E8\u05EA", name: "\u05E7\u05D5\u05D1\u05E6\u05D9 \u05EA\u05E6\u05D5\u05E8\u05D4" },
      configuration: { the: "\u05D4\u05EA\u05E6\u05D5\u05E8\u05D4", to: "\u05DC\u05EA\u05E6\u05D5\u05E8\u05D4", of: "\u05EA\u05E6\u05D5\u05E8\u05EA", name: "\u05EA\u05E6\u05D5\u05E8\u05D4" },
      map: { the: "\u05D4\u05DE\u05E4\u05D4", to: "\u05DC\u05DE\u05E4\u05D4", of: "\u05DE\u05E4\u05EA", name: "\u05DE\u05E4\u05D4" },
      screen: { the: "\u05D4\u05DE\u05E1\u05DA", to: "\u05DC\u05DE\u05E1\u05DA", of: "\u05DE\u05E1\u05DA", name: "\u05DE\u05E1\u05DA" },
      file: { the: "\u05D4\u05E7\u05D1\u05E6\u05D9\u05DD", to: "\u05DC\u05E7\u05D1\u05E6\u05D9\u05DD", of: "\u05E7\u05D5\u05D1\u05E5", name: "\u05E7\u05D1\u05E6\u05D9\u05DD" },
      account: { the: "\u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D5\u05EA", to: "\u05DC\u05D7\u05E9\u05D1\u05D5\u05E0\u05D5\u05EA", of: "\u05D7\u05E9\u05D1\u05D5\u05DF", name: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D5\u05EA" },
      token: { the: "\u05D4\u05D8\u05D5\u05E7\u05E0\u05D9\u05DD", to: "\u05DC\u05D8\u05D5\u05E7\u05E0\u05D9\u05DD", of: "\u05D8\u05D5\u05E7\u05DF", name: "\u05D8\u05D5\u05E7\u05E0\u05D9\u05DD" },
      credential: { the: "\u05E4\u05E8\u05D8\u05D9 \u05D4\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA", to: "\u05DC\u05E4\u05E8\u05D8\u05D9 \u05D4\u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA", of: "\u05E4\u05E8\u05D8\u05D9 \u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA", name: "\u05E4\u05E8\u05D8\u05D9 \u05D4\u05EA\u05D7\u05D1\u05E8\u05D5\u05EA" },
      password: { the: "\u05D4\u05E1\u05D9\u05E1\u05DE\u05D0\u05D5\u05EA", to: "\u05DC\u05E1\u05D9\u05E1\u05DE\u05D0\u05D5\u05EA", of: "\u05E1\u05D9\u05E1\u05DE\u05EA", name: "\u05E1\u05D9\u05E1\u05DE\u05D0\u05D5\u05EA" },
      secret: { the: "\u05D4\u05E1\u05D5\u05D3\u05D5\u05EA", to: "\u05DC\u05E1\u05D5\u05D3\u05D5\u05EA", of: "\u05E1\u05D5\u05D3", name: "\u05E1\u05D5\u05D3\u05D5\u05EA" },
      permission: { the: "\u05D4\u05D4\u05E8\u05E9\u05D0\u05D5\u05EA", to: "\u05DC\u05D4\u05E8\u05E9\u05D0\u05D5\u05EA", of: "\u05D4\u05E8\u05E9\u05D0\u05EA", name: "\u05D4\u05E8\u05E9\u05D0\u05D5\u05EA" },
      cache: { the: "\u05D4-cache", to: "\u05DC-cache", of: "cache", name: "cache" },
      layout: { the: "\u05D4\u05E4\u05E8\u05D9\u05E1\u05D4", to: "\u05DC\u05E4\u05E8\u05D9\u05E1\u05D4", of: "\u05E4\u05E8\u05D9\u05E1\u05EA", name: "\u05E4\u05E8\u05D9\u05E1\u05D4" },
      journey: { the: "\u05D4\u05DE\u05E1\u05E2\u05D5\u05EA", to: "\u05DC\u05DE\u05E1\u05E2\u05D5\u05EA", of: "\u05DE\u05E1\u05E2", name: "\u05DE\u05E1\u05E2\u05D5\u05EA" },
      flow: { the: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA", to: "\u05DC\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA", of: "\u05D6\u05E8\u05D9\u05DE\u05EA", name: "\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA" },
      scenario: { the: "\u05D4\u05EA\u05E8\u05D7\u05D9\u05E9\u05D9\u05DD", to: "\u05DC\u05EA\u05E8\u05D7\u05D9\u05E9\u05D9\u05DD", of: "\u05EA\u05E8\u05D7\u05D9\u05E9", name: "\u05EA\u05E8\u05D7\u05D9\u05E9\u05D9\u05DD" },
      translator: { the: "\u05D4\u05EA\u05E8\u05D2\u05D5\u05DE\u05D9\u05DD", to: "\u05DC\u05EA\u05E8\u05D2\u05D5\u05DE\u05D9\u05DD", of: "\u05EA\u05E8\u05D2\u05D5\u05DD", name: "\u05EA\u05E8\u05D2\u05D5\u05DE\u05D9\u05DD" },
      translation: { the: "\u05D4\u05EA\u05E8\u05D2\u05D5\u05DE\u05D9\u05DD", to: "\u05DC\u05EA\u05E8\u05D2\u05D5\u05DE\u05D9\u05DD", of: "\u05EA\u05E8\u05D2\u05D5\u05DD", name: "\u05EA\u05E8\u05D2\u05D5\u05DE\u05D9\u05DD" },
      language: { the: "\u05D4\u05E9\u05E4\u05D4", to: "\u05DC\u05E9\u05E4\u05D4", of: "\u05E9\u05E4\u05EA", name: "\u05E9\u05E4\u05D4" },
      text: { the: "\u05D4\u05D8\u05E7\u05E1\u05D8", to: "\u05DC\u05D8\u05E7\u05E1\u05D8", of: "\u05D8\u05E7\u05E1\u05D8", name: "\u05D8\u05E7\u05E1\u05D8" },
      code: { the: "\u05D4\u05E7\u05D5\u05D3", to: "\u05DC\u05E7\u05D5\u05D3", of: "\u05E7\u05D5\u05D3", name: "\u05E7\u05D5\u05D3" },
      repository: { the: "\u05D4-repository", to: "\u05DC-repository", of: "repository", name: "repository" },
      repo: { the: "\u05D4-repository", to: "\u05DC-repository", of: "repository", name: "repository" },
      branch: { the: "\u05D4-branches", to: "\u05DC-branches", of: "branches", name: "branches" },
      commit: { the: "\u05D4-commits", to: "\u05DC-commits", of: "commits", name: "commits" },
      "pull request": { the: "\u05D4-pull requests", to: "\u05DC-pull requests", of: "pull requests", name: "pull requests" },
      diff: { the: "\u05D4-diff", to: "\u05DC-diff", of: "diff", name: "diff" },
      change: { the: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD", to: "\u05DC\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD", of: "\u05E9\u05D9\u05E0\u05D5\u05D9", name: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD" },
      snapshot: { the: "\u05D4-snapshot", to: "\u05DC-snapshot", of: "snapshot", name: "snapshot" },
      architecture: { the: "\u05D4\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4", to: "\u05DC\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4", of: "\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05EA", name: "\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4" },
      layer: { the: "\u05D4\u05E9\u05DB\u05D1\u05D5\u05EA", to: "\u05DC\u05E9\u05DB\u05D1\u05D5\u05EA", of: "\u05E9\u05DB\u05D1\u05EA", name: "\u05E9\u05DB\u05D1\u05D5\u05EA" },
      engine: { the: "\u05D4\u05DE\u05E0\u05D5\u05E2", to: "\u05DC\u05DE\u05E0\u05D5\u05E2", of: "\u05DE\u05E0\u05D5\u05E2", name: "\u05DE\u05E0\u05D5\u05E2" },
      server: { the: "\u05D4\u05E9\u05E8\u05EA", to: "\u05DC\u05E9\u05E8\u05EA", of: "\u05E9\u05E8\u05EA", name: "\u05E9\u05E8\u05EA" },
      client: { the: "\u05D4\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA", to: "\u05DC\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA", of: "\u05DC\u05E7\u05D5\u05D7", name: "\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA" },
      tool: { the: "\u05D4\u05DB\u05DC\u05D9\u05DD", to: "\u05DC\u05DB\u05DC\u05D9\u05DD", of: "\u05DB\u05DC\u05D9", name: "\u05DB\u05DC\u05D9\u05DD" },
      integration: { the: "\u05D4\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D5\u05EA", to: "\u05DC\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D5\u05EA", of: "\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D9\u05EA", name: "\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D5\u05EA" },
      provider: { the: "\u05D4\u05E1\u05E4\u05E7\u05D9\u05DD", to: "\u05DC\u05E1\u05E4\u05E7\u05D9\u05DD", of: "\u05E1\u05E4\u05E7", name: "\u05E1\u05E4\u05E7\u05D9\u05DD" },
      model: { the: "\u05D4\u05DE\u05D5\u05D3\u05DC\u05D9\u05DD", to: "\u05DC\u05DE\u05D5\u05D3\u05DC\u05D9\u05DD", of: "\u05DE\u05D5\u05D3\u05DC", name: "\u05DE\u05D5\u05D3\u05DC\u05D9\u05DD" },
      prompt: { the: "\u05D4\u05E4\u05E8\u05D5\u05DE\u05E4\u05D8\u05D9\u05DD", to: "\u05DC\u05E4\u05E8\u05D5\u05DE\u05E4\u05D8\u05D9\u05DD", of: "\u05E4\u05E8\u05D5\u05DE\u05E4\u05D8", name: "\u05E4\u05E8\u05D5\u05DE\u05E4\u05D8\u05D9\u05DD" },
      connection: { the: "\u05D4\u05D7\u05D9\u05D1\u05D5\u05E8\u05D9\u05DD", to: "\u05DC\u05D7\u05D9\u05D1\u05D5\u05E8\u05D9\u05DD", of: "\u05D7\u05D9\u05D1\u05D5\u05E8", name: "\u05D7\u05D9\u05D1\u05D5\u05E8\u05D9\u05DD" },
      session: { the: "\u05D4\u05E1\u05E9\u05E0\u05D9\u05DD", to: "\u05DC\u05E1\u05E9\u05E0\u05D9\u05DD", of: "\u05E1\u05E9\u05DF", name: "\u05E1\u05E9\u05E0\u05D9\u05DD" },
      user: { the: "\u05D4\u05DE\u05E9\u05EA\u05DE\u05E9\u05D9\u05DD", to: "\u05DC\u05DE\u05E9\u05EA\u05DE\u05E9\u05D9\u05DD", of: "\u05DE\u05E9\u05EA\u05DE\u05E9", name: "\u05DE\u05E9\u05EA\u05DE\u05E9\u05D9\u05DD" },
      event: { the: "\u05D4\u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD", to: "\u05DC\u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD", of: "\u05D0\u05D9\u05E8\u05D5\u05E2", name: "\u05D0\u05D9\u05E8\u05D5\u05E2\u05D9\u05DD" },
      message: { the: "\u05D4\u05D4\u05D5\u05D3\u05E2\u05D5\u05EA", to: "\u05DC\u05D4\u05D5\u05D3\u05E2\u05D5\u05EA", of: "\u05D4\u05D5\u05D3\u05E2\u05EA", name: "\u05D4\u05D5\u05D3\u05E2\u05D5\u05EA" },
      notification: { the: "\u05D4\u05D4\u05EA\u05E8\u05D0\u05D5\u05EA", to: "\u05DC\u05D4\u05EA\u05E8\u05D0\u05D5\u05EA", of: "\u05D4\u05EA\u05E8\u05D0\u05EA", name: "\u05D4\u05EA\u05E8\u05D0\u05D5\u05EA" },
      test: { the: "\u05D4\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA", to: "\u05DC\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA", of: "\u05D1\u05D3\u05D9\u05E7\u05EA", name: "\u05D1\u05D3\u05D9\u05E7\u05D5\u05EA" },
      log: { the: "\u05D4\u05DC\u05D5\u05D2\u05D9\u05DD", to: "\u05DC\u05DC\u05D5\u05D2\u05D9\u05DD", of: "\u05DC\u05D5\u05D2", name: "\u05DC\u05D5\u05D2\u05D9\u05DD" },
      report: { the: "\u05D4\u05D3\u05D5\u05D7\u05D5\u05EA", to: "\u05DC\u05D3\u05D5\u05D7\u05D5\u05EA", of: "\u05D3\u05D5\u05D7", name: "\u05D3\u05D5\u05D7\u05D5\u05EA" },
      worker: { the: "\u05D4-workers", to: "\u05DC-workers", of: "workers", name: "workers" },
      parser: { the: "\u05D4-parser", to: "\u05DC-parser", of: "parser", name: "parser" },
      analysis: { the: "\u05D4\u05E0\u05D9\u05EA\u05D5\u05D7", to: "\u05DC\u05E0\u05D9\u05EA\u05D5\u05D7", of: "\u05E0\u05D9\u05EA\u05D5\u05D7", name: "\u05E0\u05D9\u05EA\u05D5\u05D7" },
      graph: { the: "\u05D4\u05D2\u05E8\u05E3", to: "\u05DC\u05D2\u05E8\u05E3", of: "\u05D2\u05E8\u05E3", name: "\u05D2\u05E8\u05E3" },
      card: { the: "\u05D4\u05DB\u05E8\u05D8\u05D9\u05E1\u05D9\u05DD", to: "\u05DC\u05DB\u05E8\u05D8\u05D9\u05E1\u05D9\u05DD", of: "\u05DB\u05E8\u05D8\u05D9\u05E1", name: "\u05DB\u05E8\u05D8\u05D9\u05E1\u05D9\u05DD" },
      panel: { the: "\u05D4\u05E4\u05D0\u05E0\u05DC\u05D9\u05DD", to: "\u05DC\u05E4\u05D0\u05E0\u05DC\u05D9\u05DD", of: "\u05E4\u05D0\u05E0\u05DC", name: "\u05E4\u05D0\u05E0\u05DC\u05D9\u05DD" },
      sheet: { the: "\u05D4\u05D2\u05D9\u05DC\u05D9\u05D5\u05E0\u05D5\u05EA", to: "\u05DC\u05D2\u05D9\u05DC\u05D9\u05D5\u05E0\u05D5\u05EA", of: "\u05D2\u05D9\u05DC\u05D9\u05D5\u05DF", name: "\u05D2\u05D9\u05DC\u05D9\u05D5\u05E0\u05D5\u05EA" },
      canvas: { the: "\u05D4\u05E7\u05E0\u05D1\u05E1", to: "\u05DC\u05E7\u05E0\u05D1\u05E1", of: "\u05E7\u05E0\u05D1\u05E1", name: "\u05E7\u05E0\u05D1\u05E1" },
      theme: { the: "\u05E2\u05E8\u05DB\u05EA \u05D4\u05E0\u05D5\u05E9\u05D0", to: "\u05DC\u05E2\u05E8\u05DB\u05EA \u05D4\u05E0\u05D5\u05E9\u05D0", of: "\u05E2\u05E8\u05DB\u05EA \u05E0\u05D5\u05E9\u05D0", name: "\u05E2\u05E8\u05DB\u05EA \u05E0\u05D5\u05E9\u05D0" },
      icon: { the: "\u05D4\u05D0\u05D9\u05D9\u05E7\u05D5\u05E0\u05D9\u05DD", to: "\u05DC\u05D0\u05D9\u05D9\u05E7\u05D5\u05E0\u05D9\u05DD", of: "\u05D0\u05D9\u05D9\u05E7\u05D5\u05DF", name: "\u05D0\u05D9\u05D9\u05E7\u05D5\u05E0\u05D9\u05DD" },
      camera: { the: "\u05D4\u05DE\u05E6\u05DC\u05DE\u05D4", to: "\u05DC\u05DE\u05E6\u05DC\u05DE\u05D4", of: "\u05DE\u05E6\u05DC\u05DE\u05EA", name: "\u05DE\u05E6\u05DC\u05DE\u05D4" },
      menu: { the: "\u05D4\u05EA\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD", to: "\u05DC\u05EA\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD", of: "\u05EA\u05E4\u05E8\u05D9\u05D8", name: "\u05EA\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD" },
      button: { the: "\u05D4\u05DB\u05E4\u05EA\u05D5\u05E8\u05D9\u05DD", to: "\u05DC\u05DB\u05E4\u05EA\u05D5\u05E8\u05D9\u05DD", of: "\u05DB\u05E4\u05EA\u05D5\u05E8", name: "\u05DB\u05E4\u05EA\u05D5\u05E8\u05D9\u05DD" },
      window: { the: "\u05D4\u05D7\u05DC\u05D5\u05E0\u05D5\u05EA", to: "\u05DC\u05D7\u05DC\u05D5\u05E0\u05D5\u05EA", of: "\u05D7\u05DC\u05D5\u05DF", name: "\u05D7\u05DC\u05D5\u05E0\u05D5\u05EA" },
      dialog: { the: "\u05D4\u05D3\u05D9\u05D0\u05DC\u05D5\u05D2\u05D9\u05DD", to: "\u05DC\u05D3\u05D9\u05D0\u05DC\u05D5\u05D2\u05D9\u05DD", of: "\u05D3\u05D9\u05D0\u05DC\u05D5\u05D2", name: "\u05D3\u05D9\u05D0\u05DC\u05D5\u05D2\u05D9\u05DD" },
      popup: { the: "\u05D4\u05D7\u05DC\u05D5\u05E0\u05D5\u05EA \u05D4\u05E7\u05D5\u05E4\u05E6\u05D9\u05DD", to: "\u05DC\u05D7\u05DC\u05D5\u05E0\u05D5\u05EA \u05D4\u05E7\u05D5\u05E4\u05E6\u05D9\u05DD", of: "\u05D7\u05DC\u05D5\u05E0\u05D5\u05EA \u05E7\u05D5\u05E4\u05E6\u05D9\u05DD", name: "\u05D7\u05DC\u05D5\u05E0\u05D5\u05EA \u05E7\u05D5\u05E4\u05E6\u05D9\u05DD" },
      command: { the: "\u05D4\u05E4\u05E7\u05D5\u05D3\u05D5\u05EA", to: "\u05DC\u05E4\u05E7\u05D5\u05D3\u05D5\u05EA", of: "\u05E4\u05E7\u05D5\u05D3\u05EA", name: "\u05E4\u05E7\u05D5\u05D3\u05D5\u05EA" },
      request: { the: "\u05D4\u05D1\u05E7\u05E9\u05D5\u05EA", to: "\u05DC\u05D1\u05E7\u05E9\u05D5\u05EA", of: "\u05D1\u05E7\u05E9\u05EA", name: "\u05D1\u05E7\u05E9\u05D5\u05EA" },
      response: { the: "\u05D4\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA", to: "\u05DC\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA", of: "\u05EA\u05E9\u05D5\u05D1\u05EA", name: "\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA" },
      query: { the: "\u05D4\u05E9\u05D0\u05D9\u05DC\u05EA\u05D5\u05EA", to: "\u05DC\u05E9\u05D0\u05D9\u05DC\u05EA\u05D5\u05EA", of: "\u05E9\u05D0\u05D9\u05DC\u05EA\u05EA", name: "\u05E9\u05D0\u05D9\u05DC\u05EA\u05D5\u05EA" },
      question: { the: "\u05D4\u05E9\u05D0\u05DC\u05D5\u05EA", to: "\u05DC\u05E9\u05D0\u05DC\u05D5\u05EA", of: "\u05E9\u05D0\u05DC\u05EA", name: "\u05E9\u05D0\u05DC\u05D5\u05EA" },
      answer: { the: "\u05D4\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA", to: "\u05DC\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA", of: "\u05EA\u05E9\u05D5\u05D1\u05EA", name: "\u05EA\u05E9\u05D5\u05D1\u05D5\u05EA" },
      order: { the: "\u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA", to: "\u05DC\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA", of: "\u05D4\u05D6\u05DE\u05E0\u05EA", name: "\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA" },
      payment: { the: "\u05D4\u05EA\u05E9\u05DC\u05D5\u05DE\u05D9\u05DD", to: "\u05DC\u05EA\u05E9\u05DC\u05D5\u05DE\u05D9\u05DD", of: "\u05EA\u05E9\u05DC\u05D5\u05DD", name: "\u05EA\u05E9\u05DC\u05D5\u05DE\u05D9\u05DD" },
      invoice: { the: "\u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA", to: "\u05DC\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA", of: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA", name: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA" },
      customer: { the: "\u05D4\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA", to: "\u05DC\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA", of: "\u05DC\u05E7\u05D5\u05D7", name: "\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA" },
      product: { the: "\u05D4\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD", to: "\u05DC\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD", of: "\u05DE\u05D5\u05E6\u05E8", name: "\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD" },
      task: { the: "\u05D4\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA", to: "\u05DC\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA", of: "\u05DE\u05E9\u05D9\u05DE\u05EA", name: "\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA" },
      job: { the: "\u05D4\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA", to: "\u05DC\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA", of: "\u05DE\u05E9\u05D9\u05DE\u05EA", name: "\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA" },
      queue: { the: "\u05D4\u05EA\u05D5\u05E8", to: "\u05DC\u05EA\u05D5\u05E8", of: "\u05EA\u05D5\u05E8", name: "\u05EA\u05D5\u05E8" },
      plugin: { the: "\u05D4\u05EA\u05D5\u05E1\u05E4\u05D9\u05DD", to: "\u05DC\u05EA\u05D5\u05E1\u05E4\u05D9\u05DD", of: "\u05EA\u05D5\u05E1\u05E3", name: "\u05EA\u05D5\u05E1\u05E4\u05D9\u05DD" },
      extension: { the: "\u05D4\u05D4\u05E8\u05D7\u05D1\u05D5\u05EA", to: "\u05DC\u05D4\u05E8\u05D7\u05D1\u05D5\u05EA", of: "\u05D4\u05E8\u05D7\u05D1\u05EA", name: "\u05D4\u05E8\u05D7\u05D1\u05D5\u05EA" },
      skill: { the: "\u05D4-skills", to: "\u05DC-skills", of: "skills", name: "skills" },
      agent: { the: "\u05D4\u05E1\u05D5\u05DB\u05E0\u05D9\u05DD", to: "\u05DC\u05E1\u05D5\u05DB\u05E0\u05D9\u05DD", of: "\u05E1\u05D5\u05DB\u05DF", name: "\u05E1\u05D5\u05DB\u05E0\u05D9\u05DD" },
      operation: { the: "\u05D4\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA", to: "\u05DC\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA", of: "\u05E4\u05E2\u05D5\u05DC\u05EA", name: "\u05E4\u05E2\u05D5\u05DC\u05D5\u05EA" },
      workflow: { the: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4", to: "\u05DC\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4", of: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05E2\u05D1\u05D5\u05D3\u05D4", name: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9 \u05E2\u05D1\u05D5\u05D3\u05D4" },
      process: { the: "\u05D4\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD", to: "\u05DC\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD", of: "\u05EA\u05D4\u05DC\u05D9\u05DA", name: "\u05EA\u05D4\u05DC\u05D9\u05DB\u05D9\u05DD" },
      state: { the: "\u05D4-state", to: "\u05DC-state", of: "state", name: "state" },
      database: { the: "\u05DE\u05E1\u05D3 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD", to: "\u05DC\u05DE\u05E1\u05D3 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD", of: "\u05DE\u05E1\u05D3 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD", name: "\u05DE\u05E1\u05D3 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD" },
      record: { the: "\u05D4\u05E8\u05E9\u05D5\u05DE\u05D5\u05EA", to: "\u05DC\u05E8\u05E9\u05D5\u05DE\u05D5\u05EA", of: "\u05E8\u05E9\u05D5\u05DE\u05EA", name: "\u05E8\u05E9\u05D5\u05DE\u05D5\u05EA" },
      schema: { the: "\u05D4\u05E1\u05DB\u05DE\u05D5\u05EA", to: "\u05DC\u05E1\u05DB\u05DE\u05D5\u05EA", of: "\u05E1\u05DB\u05DE\u05EA", name: "\u05E1\u05DB\u05DE\u05D5\u05EA" },
      data: { the: "\u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD", to: "\u05DC\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD", of: "\u05E0\u05EA\u05D5\u05E0\u05D9", name: "\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD" },
      document: { the: "\u05D4\u05DE\u05E1\u05DE\u05DB\u05D9\u05DD", to: "\u05DC\u05DE\u05E1\u05DE\u05DB\u05D9\u05DD", of: "\u05DE\u05E1\u05DE\u05DA", name: "\u05DE\u05E1\u05DE\u05DB\u05D9\u05DD" },
      page: { the: "\u05D4\u05D3\u05E4\u05D9\u05DD", to: "\u05DC\u05D3\u05E4\u05D9\u05DD", of: "\u05D3\u05E3", name: "\u05D3\u05E4\u05D9\u05DD" },
      view: { the: "\u05D4\u05EA\u05E6\u05D5\u05D2\u05D5\u05EA", to: "\u05DC\u05EA\u05E6\u05D5\u05D2\u05D5\u05EA", of: "\u05EA\u05E6\u05D5\u05D2\u05EA", name: "\u05EA\u05E6\u05D5\u05D2\u05D5\u05EA" },
      component: { the: "\u05D4\u05E7\u05D5\u05DE\u05E4\u05D5\u05E0\u05E0\u05D8\u05D5\u05EA", to: "\u05DC\u05E7\u05D5\u05DE\u05E4\u05D5\u05E0\u05E0\u05D8\u05D5\u05EA", of: "\u05E7\u05D5\u05DE\u05E4\u05D5\u05E0\u05E0\u05D8\u05EA", name: "\u05E7\u05D5\u05DE\u05E4\u05D5\u05E0\u05E0\u05D8\u05D5\u05EA" },
      module: { the: "\u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD", to: "\u05DC\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD", of: "\u05DE\u05D5\u05D3\u05D5\u05DC", name: "\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD" },
      package: { the: "\u05D4\u05D7\u05D1\u05D9\u05DC\u05D5\u05EA", to: "\u05DC\u05D7\u05D1\u05D9\u05DC\u05D5\u05EA", of: "\u05D7\u05D1\u05D9\u05DC\u05EA", name: "\u05D7\u05D1\u05D9\u05DC\u05D5\u05EA" },
      dependency: { the: "\u05D4\u05EA\u05DC\u05D5\u05D9\u05D5\u05EA", to: "\u05DC\u05EA\u05DC\u05D5\u05D9\u05D5\u05EA", of: "\u05EA\u05DC\u05D5\u05EA", name: "\u05EA\u05DC\u05D5\u05D9\u05D5\u05EA" },
      subsystem: { the: "\u05EA\u05EA\u05D9-\u05D4\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA", to: "\u05DC\u05EA\u05EA\u05D9-\u05D4\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA", of: "\u05EA\u05EA-\u05DE\u05E2\u05E8\u05DB\u05EA", name: "\u05EA\u05EA\u05D9-\u05DE\u05E2\u05E8\u05DB\u05D5\u05EA" },
      route: { the: "\u05D4\u05E0\u05EA\u05D9\u05D1\u05D9\u05DD", to: "\u05DC\u05E0\u05EA\u05D9\u05D1\u05D9\u05DD", of: "\u05E0\u05EA\u05D9\u05D1", name: "\u05E0\u05EA\u05D9\u05D1\u05D9\u05DD" },
      path: { the: "\u05D4\u05E0\u05EA\u05D9\u05D1\u05D9\u05DD", to: "\u05DC\u05E0\u05EA\u05D9\u05D1\u05D9\u05DD", of: "\u05E0\u05EA\u05D9\u05D1", name: "\u05E0\u05EA\u05D9\u05D1\u05D9\u05DD" },
      service: { the: "\u05D4\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD", to: "\u05DC\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD", of: "\u05E9\u05D9\u05E8\u05D5\u05EA", name: "\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD" },
      error: { the: "\u05D4\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA", to: "\u05DC\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA", of: "\u05E9\u05D2\u05D9\u05D0\u05EA", name: "\u05E9\u05D2\u05D9\u05D0\u05D5\u05EA" },
      template: { the: "\u05D4\u05EA\u05D1\u05E0\u05D9\u05D5\u05EA", to: "\u05DC\u05EA\u05D1\u05E0\u05D9\u05D5\u05EA", of: "\u05EA\u05D1\u05E0\u05D9\u05EA", name: "\u05EA\u05D1\u05E0\u05D9\u05D5\u05EA" },
      chart: { the: "\u05D4\u05EA\u05E8\u05E9\u05D9\u05DE\u05D9\u05DD", to: "\u05DC\u05EA\u05E8\u05E9\u05D9\u05DE\u05D9\u05DD", of: "\u05EA\u05E8\u05E9\u05D9\u05DD", name: "\u05EA\u05E8\u05E9\u05D9\u05DE\u05D9\u05DD" },
      table: { the: "\u05D4\u05D8\u05D1\u05DC\u05D0\u05D5\u05EA", to: "\u05DC\u05D8\u05D1\u05DC\u05D0\u05D5\u05EA", of: "\u05D8\u05D1\u05DC\u05EA", name: "\u05D8\u05D1\u05DC\u05D0\u05D5\u05EA" },
      form: { the: "\u05D4\u05D8\u05E4\u05E1\u05D9\u05DD", to: "\u05DC\u05D8\u05E4\u05E1\u05D9\u05DD", of: "\u05D8\u05D5\u05E4\u05E1", name: "\u05D8\u05E4\u05E1\u05D9\u05DD" },
      result: { the: "\u05D4\u05EA\u05D5\u05E6\u05D0\u05D5\u05EA", to: "\u05DC\u05EA\u05D5\u05E6\u05D0\u05D5\u05EA", of: "\u05EA\u05D5\u05E6\u05D0\u05EA", name: "\u05EA\u05D5\u05E6\u05D0\u05D5\u05EA" },
      item: { the: "\u05D4\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD", to: "\u05DC\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD", of: "\u05E4\u05E8\u05D9\u05D8", name: "\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD" },
      insight: { the: "\u05D4\u05EA\u05D5\u05D1\u05E0\u05D5\u05EA", to: "\u05DC\u05EA\u05D5\u05D1\u05E0\u05D5\u05EA", of: "\u05EA\u05D5\u05D1\u05E0\u05EA", name: "\u05EA\u05D5\u05D1\u05E0\u05D5\u05EA" },
      improvement: { the: "\u05D4\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8", to: "\u05DC\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8", of: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8", name: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8" },
      context: { the: "\u05D4\u05D4\u05E7\u05E9\u05E8", to: "\u05DC\u05D4\u05E7\u05E9\u05E8", of: "\u05D4\u05E7\u05E9\u05E8", name: "\u05D4\u05E7\u05E9\u05E8" },
      summary: { the: "\u05D4\u05E1\u05D9\u05DB\u05D5\u05DE\u05D9\u05DD", to: "\u05DC\u05E1\u05D9\u05DB\u05D5\u05DE\u05D9\u05DD", of: "\u05E1\u05D9\u05DB\u05D5\u05DD", name: "\u05E1\u05D9\u05DB\u05D5\u05DE\u05D9\u05DD" },
      concept: { the: "\u05D4\u05DE\u05D5\u05E9\u05D2\u05D9\u05DD", to: "\u05DC\u05DE\u05D5\u05E9\u05D2\u05D9\u05DD", of: "\u05DE\u05D5\u05E9\u05D2", name: "\u05DE\u05D5\u05E9\u05D2\u05D9\u05DD" },
      image: { the: "\u05D4\u05EA\u05DE\u05D5\u05E0\u05D5\u05EA", to: "\u05DC\u05EA\u05DE\u05D5\u05E0\u05D5\u05EA", of: "\u05EA\u05DE\u05D5\u05E0\u05EA", name: "\u05EA\u05DE\u05D5\u05E0\u05D5\u05EA" },
      email: { the: "\u05D4\u05DE\u05D9\u05D9\u05DC\u05D9\u05DD", to: "\u05DC\u05DE\u05D9\u05D9\u05DC\u05D9\u05DD", of: "\u05DE\u05D9\u05D9\u05DC", name: "\u05DE\u05D9\u05D9\u05DC\u05D9\u05DD" },
      input: { the: "\u05D4\u05E7\u05DC\u05D8", to: "\u05DC\u05E7\u05DC\u05D8", of: "\u05E7\u05DC\u05D8", name: "\u05E7\u05DC\u05D8" },
      output: { the: "\u05D4\u05E4\u05DC\u05D8", to: "\u05DC\u05E4\u05DC\u05D8", of: "\u05E4\u05DC\u05D8", name: "\u05E4\u05DC\u05D8" },
      navigation: { the: "\u05D4\u05E0\u05D9\u05D5\u05D5\u05D8", to: "\u05DC\u05E0\u05D9\u05D5\u05D5\u05D8", of: "\u05E0\u05D9\u05D5\u05D5\u05D8", name: "\u05E0\u05D9\u05D5\u05D5\u05D8" },
      navigator: { the: "\u05D4\u05E0\u05D9\u05D5\u05D5\u05D8", to: "\u05DC\u05E0\u05D9\u05D5\u05D5\u05D8", of: "\u05E0\u05D9\u05D5\u05D5\u05D8", name: "\u05E0\u05D9\u05D5\u05D5\u05D8" },
      search: { the: "\u05D4\u05D7\u05D9\u05E4\u05D5\u05E9", to: "\u05DC\u05D7\u05D9\u05E4\u05D5\u05E9", of: "\u05D7\u05D9\u05E4\u05D5\u05E9", name: "\u05D7\u05D9\u05E4\u05D5\u05E9" },
      capability: { the: "\u05D4\u05D9\u05DB\u05D5\u05DC\u05D5\u05EA", to: "\u05DC\u05D9\u05DB\u05D5\u05DC\u05D5\u05EA", of: "\u05D9\u05DB\u05D5\u05DC\u05EA", name: "\u05D9\u05DB\u05D5\u05DC\u05D5\u05EA" },
      environment: { the: "\u05D4\u05E1\u05D1\u05D9\u05D1\u05D4", to: "\u05DC\u05E1\u05D1\u05D9\u05D1\u05D4", of: "\u05E1\u05D1\u05D9\u05D1\u05EA", name: "\u05E1\u05D1\u05D9\u05D1\u05D4" },
      target: { the: "\u05D4\u05D9\u05E2\u05D3\u05D9\u05DD", to: "\u05DC\u05D9\u05E2\u05D3\u05D9\u05DD", of: "\u05D9\u05E2\u05D3", name: "\u05D9\u05E2\u05D3\u05D9\u05DD" },
      line: { the: "\u05D4\u05E9\u05D5\u05E8\u05D5\u05EA", to: "\u05DC\u05E9\u05D5\u05E8\u05D5\u05EA", of: "\u05E9\u05D5\u05E8\u05EA", name: "\u05E9\u05D5\u05E8\u05D5\u05EA" }
    },
    externalSystemsTo: {
      "azure-eventhub": "\u05DC-Event Hubs",
      "service-bus": "\u05DC-Service Bus",
      "blob-storage": "\u05DC-blob storage",
      "sql-database": "\u05DC\u05DE\u05E1\u05D3 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD SQL",
      kusto: "\u05DC-Kusto",
      "cosmos-nosql": "\u05DC-Cosmos DB",
      "redis-cache": "\u05DC-Redis",
      "key-vault": "\u05DC-Key Vault",
      "ai-provider": "\u05DC\u05DE\u05D5\u05D3\u05DC\u05D9 AI",
      github: "\u05DC-GitHub",
      "azure-devops": "\u05DC-Azure DevOps",
      "git-vcs": "\u05DC-Git",
      filesystem: "\u05DC\u05E7\u05D1\u05E6\u05D9\u05DD \u05DE\u05E7\u05D5\u05DE\u05D9\u05D9\u05DD",
      "http-api": "\u05DC\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9 web"
    },
    walkthrough: {
      questions: {
        ui_action: "\u05DE\u05D4 \u05D4\u05D0\u05D3\u05DD \u05E2\u05D5\u05E9\u05D4 \u05D1\u05DE\u05E1\u05DA?",
        http_route: "\u05DE\u05D4 \u05D4\u05D1\u05E7\u05E9\u05D4 \u05DE\u05D1\u05E7\u05E9\u05EA?",
        cli_command: "\u05D0\u05D9\u05D6\u05D5 \u05E4\u05E7\u05D5\u05D3\u05D4 \u05DE\u05E8\u05D9\u05E6\u05D9\u05DD?",
        mcp_tool: "\u05DE\u05D4 \u05E1\u05D5\u05DB\u05DF \u05D4-AI \u05DE\u05D1\u05E7\u05E9?",
        event_consumer: "\u05D0\u05D9\u05D6\u05D5 \u05E2\u05D1\u05D5\u05D3\u05D4 \u05DE\u05D2\u05D9\u05E2\u05D4?",
        scheduled_job: "\u05DE\u05D4 \u05DE\u05D7\u05DB\u05D4 \u05DC\u05D8\u05D9\u05E4\u05D5\u05DC \u05DB\u05E9\u05D4\u05EA\u05D6\u05DE\u05D5\u05DF \u05DE\u05D5\u05E4\u05E2\u05DC?",
        orchestrator: "\u05DE\u05D4 \u05DE\u05D1\u05E7\u05E9\u05D9\u05DD \u05DE\u05DE\u05E0\u05D5 \u05DC\u05E2\u05E9\u05D5\u05EA?"
      },
      examples: {
        ui_action: "\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA {repo} \u05D5\u05D1\u05D5\u05D7\u05E8 \u05D1\u05D3\u05D1\u05E8 \u05D4\u05E8\u05D0\u05E9\u05D5\u05DF \u05E9\u05E2\u05DC \u05D4\u05DE\u05E1\u05DA",
        http_route: "\u05D1\u05E7\u05E9\u05D4 \u05E8\u05D2\u05D9\u05DC\u05D4 \u05DE\u05D4\u05DE\u05E1\u05DA \u05E9\u05DC {repo}",
        cli_command: "\u05D4\u05E4\u05E7\u05D5\u05D3\u05D4 \u05D4\u05E8\u05D0\u05E9\u05D9\u05EA \u05E9\u05DC {repo}, \u05D1\u05EA\u05D9\u05E7\u05D9\u05D9\u05D4 \u05D4\u05D6\u05D5",
        mcp_tool: "\u05EA\u05E8\u05D0\u05D4 \u05DC\u05D9 \u05D0\u05D9\u05DA {repo} \u05D1\u05E0\u05D5\u05D9",
        event_consumer: "\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D7\u05D3\u05E9\u05D4 \u05D0\u05D7\u05EA \u05DC\u05D8\u05E4\u05DC \u05D1\u05D4",
        scheduled_job: "\u05DB\u05DE\u05D5\u05EA \u05E2\u05D1\u05D5\u05D3\u05D4 \u05E9\u05DC \u05D9\u05D5\u05DD \u05E8\u05D2\u05D9\u05DC",
        orchestrator: "\u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D4\u05E8\u05D2\u05D9\u05DC\u05D4 \u05E9\u05DC\u05D5, \u05E2\u05DD \u05E7\u05DC\u05D8 \u05E8\u05D2\u05D9\u05DC"
      },
      firstStep: '\u05D4\u05DB\u05D5\u05DC \u05DE\u05EA\u05D7\u05D9\u05DC \u05DB\u05D0\u05DF \u05E2\u05DD "{answer}". {story}',
      firstStepBare: '\u05D4\u05DB\u05D5\u05DC \u05DE\u05EA\u05D7\u05D9\u05DC \u05DB\u05D0\u05DF \u05E2\u05DD "{answer}".',
      stepBare: "\u05E2\u05DB\u05E9\u05D9\u05D5 {name} \u05E2\u05D5\u05E9\u05D4 \u05D0\u05EA \u05D4\u05D7\u05DC\u05E7 \u05E9\u05DC\u05D5.",
      branch: "\u05D3\u05E8\u05DA \u05D9\u05E6\u05D9\u05D0\u05D4 \u05E0\u05D5\u05E1\u05E4\u05EA: {rule}.",
      dataInput: "\u05D4\u05D3\u05D5\u05D2\u05DE\u05D4 \u05E9\u05DC\u05DB\u05DD",
      dataChecked: "\u05E0\u05D1\u05D3\u05E7",
      dataReached: "\u05E9\u05D9\u05DE\u05D5\u05E9 \u05D1-{system}",
      summaryStart: '\u05D4\u05E8\u05D9\u05E6\u05D4 \u05D4\u05EA\u05D7\u05D9\u05DC\u05D4 \u05E2\u05DD "{answer}".',
      summaryStartBare: "\u05D4\u05E8\u05D9\u05E6\u05D4: {title}.",
      summaryPath: plural({
        one: "\u05D4\u05D9\u05D0 \u05E2\u05D1\u05E8\u05D4 \u05E6\u05E2\u05D3 \u05D0\u05D7\u05D3, \u05D3\u05E8\u05DA {layers}.",
        two: "\u05D4\u05D9\u05D0 \u05E2\u05D1\u05E8\u05D4 \u05E9\u05E0\u05D9 \u05E6\u05E2\u05D3\u05D9\u05DD, \u05D3\u05E8\u05DA {layers}.",
        other: "\u05D4\u05D9\u05D0 \u05E2\u05D1\u05E8\u05D4 {count} \u05E6\u05E2\u05D3\u05D9\u05DD, \u05D3\u05E8\u05DA {layers}."
      }),
      summarySteps: plural({ one: "\u05D4\u05D9\u05D0 \u05E2\u05D1\u05E8\u05D4 \u05E6\u05E2\u05D3 \u05D0\u05D7\u05D3.", two: "\u05D4\u05D9\u05D0 \u05E2\u05D1\u05E8\u05D4 \u05E9\u05E0\u05D9 \u05E6\u05E2\u05D3\u05D9\u05DD.", other: "\u05D4\u05D9\u05D0 \u05E2\u05D1\u05E8\u05D4 {count} \u05E6\u05E2\u05D3\u05D9\u05DD." })
    },
    layerExplanation: {
      reaches: "\u05D4\u05D9\u05D0 \u05E4\u05D5\u05E0\u05D4 \u05D0\u05DC \u05DE\u05D7\u05D5\u05E5 \u05DC\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4: {systems}.",
      journeys: plural({ one: "\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D7\u05EA \u05E2\u05D5\u05D1\u05E8\u05EA \u05D3\u05E8\u05DB\u05D4.", two: "\u05E9\u05EA\u05D9 \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05E2\u05D5\u05D1\u05E8\u05D5\u05EA \u05D3\u05E8\u05DB\u05D4.", other: "{count} \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05E2\u05D5\u05D1\u05E8\u05D5\u05EA \u05D3\u05E8\u05DB\u05D4." }),
      changed: plural({ one: "\u05D0\u05D7\u05D3 \u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05DC\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4.", two: "\u05E9\u05E0\u05D9\u05D9\u05DD \u05DE\u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05DC\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D5.", other: "{count} \u05DE\u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05DC\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D5." })
    }
  },
  mapLayers: {
    badges: {
      added: "+ \u05E0\u05D5\u05E1\u05E3",
      removed: "\u2212 \u05D4\u05D5\u05E1\u05E8",
      modified: "~ \u05E9\u05D5\u05E0\u05D4",
      newFlow: "+ \u05D7\u05D3\u05E9",
      changedSteps: plural({ one: "~ \u05E9\u05DC\u05D1 \u05D0\u05D7\u05D3 \u05E9\u05D5\u05E0\u05D4", two: "~ \u05E9\u05E0\u05D9 \u05E9\u05DC\u05D1\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5", other: "~ {count} \u05E9\u05DC\u05D1\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5" }),
      inProgress: "\u25CF \u05D1\u05D1\u05D9\u05E6\u05D5\u05E2",
      prOpen: "PR #{number} \u05E4\u05EA\u05D5\u05D7",
      merged: "\u2713 \u05DE\u05D5\u05D6\u05D2",
      planned: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF",
      draft: "\u05D8\u05D9\u05D5\u05D8\u05D4",
      diff: "DIFF",
      insight: "\u05EA\u05D5\u05D1\u05E0\u05D4",
      journey: "\u05DE\u05E1\u05E2",
      io: "I/O",
      deadCode: "\u05E7\u05D5\u05D3 \u05DE\u05EA?",
      fullCoverage: "100%",
      custom: "\u05DE\u05D5\u05EA\u05D0\u05DD",
      designDiff: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E2\u05D9\u05E6\u05D5\u05D1",
      codeDiff: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05E7\u05D5\u05D3",
      severity: "\u2726 {severity}"
    },
    severity: {
      high: "\u05D2\u05D1\u05D5\u05D4\u05D4",
      medium: "\u05D1\u05D9\u05E0\u05D5\u05E0\u05D9\u05EA",
      low: "\u05E0\u05DE\u05D5\u05DB\u05D4",
      opportunity: "\u05D4\u05D6\u05D3\u05DE\u05E0\u05D5\u05EA"
    },
    updatedSteps: plural({
      one: "\u05E9\u05DC\u05D1 \u05D0\u05D7\u05D3 \u05E2\u05D5\u05D3\u05DB\u05DF \u05D1\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D4\u05D6\u05D5",
      two: "\u05E9\u05E0\u05D9 \u05E9\u05DC\u05D1\u05D9\u05DD \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5 \u05D1\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D4\u05D6\u05D5",
      other: "{count} \u05E9\u05DC\u05D1\u05D9\u05DD \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5 \u05D1\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D4\u05D6\u05D5"
    }),
    updatedStep: "\u05E2\u05D5\u05D3\u05DB\u05DF: {title}",
    change: {
      prTitle: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1-PR #{number}",
      title: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1-branch \u05D0\u05D5 \u05D1\u05E2\u05D5\u05EA\u05E7 \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4",
      subtitle: plural({
        zero: "\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D0 \u05DE\u05EA\u05E0\u05D4\u05D2\u05EA \u05D0\u05D7\u05E8\u05EA \u05D1\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4",
        one: "\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D0\u05D7\u05EA \u05DE\u05EA\u05E0\u05D4\u05D2\u05EA \u05D0\u05D7\u05E8\u05EA \u05D1\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4",
        two: "\u05E9\u05EA\u05D9 \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05DE\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05D0\u05D7\u05E8\u05EA \u05D1\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4",
        other: "{count} \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05DE\u05EA\u05E0\u05D4\u05D2\u05D5\u05EA \u05D0\u05D7\u05E8\u05EA \u05D1\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4"
      })
    },
    planned: {
      title: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD",
      subtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05E9\u05DE\u05DE\u05EA\u05D9\u05E0\u05D5\u05EA \u05D5\u05D4\u05E8\u05E6\u05D5\u05EA \u05E9\u05DC \u05E1\u05D5\u05DB\u05E0\u05D9\u05DD, \u05DE\u05E2\u05D5\u05D2\u05E0\u05D5\u05EA \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DC\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05E9\u05D4\u05DF \u05E0\u05D5\u05D2\u05E2\u05D5\u05EA \u05D1\u05D4\u05DF",
      agentProposal: "\u05D4\u05E6\u05E2\u05EA \u05E9\u05D9\u05E0\u05D5\u05D9 \u05E9\u05DC \u05E1\u05D5\u05DB\u05DF",
      agentRun: "\u05D4\u05E8\u05E6\u05EA \u05E1\u05D5\u05DB\u05DF",
      outsideTitle: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF \u05DE\u05D7\u05D5\u05E5 \u05DC\u05DB\u05DC \u05D6\u05E8\u05D9\u05DE\u05D4 ({count})",
      outsideSubtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05E9\u05D4\u05D9\u05E2\u05D3 \u05E9\u05DC\u05D4\u05DF \u05DC\u05D0 \u05E9\u05D9\u05D9\u05DA \u05DC\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05E9\u05D6\u05D5\u05D4\u05EA\u05D4"
    },
    improvements: {
      title: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD",
      subtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8 \u05D4\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4, \u05D1\u05DE\u05E7\u05D5\u05DD \u05D4\u05DE\u05D3\u05D5\u05D9\u05E7 \u05D1\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D5\u05D1\u05E9\u05DC\u05D1",
      outsideTitle: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05DE\u05D7\u05D5\u05E5 \u05DC\u05DB\u05DC \u05D6\u05E8\u05D9\u05DE\u05D4 ({count})",
      outsideSubtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E7\u05D5\u05D3 \u05E9\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05E9\u05D6\u05D5\u05D4\u05EA\u05D4 \u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC\u05D9\u05D5"
    },
    journeys: {
      title: "\u05E7\u05D9\u05E9\u05D5\u05E8\u05D9\u05DD \u05D1\u05D9\u05DF \u05DE\u05E1\u05E2\u05D5\u05EA",
      subtitle: "\u05DE\u05E1\u05DC\u05D5\u05DC\u05D9 \u05D4\u05DE\u05E9\u05DA \u05D1\u05D9\u05DF \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA: \u05D0\u05D9\u05DA \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u05DB\u05E0\u05D9\u05E1\u05D4 \u05DE\u05E2\u05D1\u05D9\u05E8\u05D5\u05EA \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05D4\u05DC\u05D0\u05D4",
      manyFlows: "{count} \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA \u2190",
      continuesIn: "\u05DE\u05DE\u05E9\u05D9\u05DA \u05D0\u05DC \u2190"
    },
    external: {
      title: "\u05E9\u05D9\u05E8\u05D5\u05EA\u05D9\u05DD \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D9\u05DD",
      subtitle: "\u05DE\u05E1\u05D3\u05D9 \u05E0\u05EA\u05D5\u05E0\u05D9\u05DD, \u05EA\u05D5\u05E8\u05D9\u05DD, APIs \u05D1\u05E2\u05E0\u05DF \u05D5-Git forges \u05E9\u05DB\u05DC \u05D6\u05E8\u05D9\u05DE\u05D4 \u05E0\u05D5\u05D2\u05E2\u05EA \u05D1\u05D4\u05DD"
    },
    coverage: {
      title: "\u05DB\u05D9\u05E1\u05D5\u05D9 \u05D5\u05E7\u05D5\u05D3 \u05DE\u05EA",
      subtitle: "{covered}/{total} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05DE\u05DB\u05D5\u05E1\u05D9\u05DD \xB7 {unreached} \u05D0\u05D5\u05DC\u05D9 \u05DE\u05EA\u05D9\u05DD",
      subtitleFull: "\u05DB\u05D9\u05E1\u05D5\u05D9 100% \xB7 \u05DB\u05DC {total} \u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05DE\u05D5\u05E9\u05D2\u05D9\u05DD \u05DE\u05D6\u05E8\u05D9\u05DE\u05D5\u05EA",
      regionTitle: "\u05D0\u05D5\u05DC\u05D9 \u05E7\u05D5\u05D3 \u05DE\u05EA ({count})",
      regionSubtitle: "{covered} \u05DE\u05EA\u05D5\u05DA {total} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05DE\u05D5\u05E9\u05D2\u05D9\u05DD \u05D1-{flows} \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA",
      regionSubtitleFull: "\u05DB\u05DC {total} \u05D4\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05D4\u05DE\u05E9\u05DE\u05E2\u05D5\u05EA\u05D9\u05D9\u05DD \u05DE\u05D5\u05E9\u05D2\u05D9\u05DD \u05D1-{flows} \u05D6\u05E8\u05D9\u05DE\u05D5\u05EA",
      notReached: "\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC {name}"
    },
    custom: {
      subtitle: "\u05E9\u05DB\u05D1\u05D4 \u05DE\u05D5\u05EA\u05D0\u05DE\u05EA \u05DE\u05EA\u05D5\u05DA .molecode/layers/{file}"
    },
    flow: {
      changesTitle: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \xB7 {flow}",
      changedSteps: plural({ one: "\u05E9\u05DC\u05D1 \u05D0\u05D7\u05D3 \u05E9\u05D5\u05E0\u05D4", two: "\u05E9\u05E0\u05D9 \u05E9\u05DC\u05D1\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5", other: "{count} \u05E9\u05DC\u05D1\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5" }),
      changedCalls: plural({ one: "\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D0\u05D7\u05EA \u05E9\u05D5\u05E0\u05EA\u05D4", two: "\u05E9\u05EA\u05D9 \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05E9\u05D5\u05E0\u05D5", other: "{count} \u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05E9\u05D5\u05E0\u05D5" }),
      plannedTitle: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF \xB7 {flow}",
      plannedSubtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05E9\u05DE\u05DE\u05EA\u05D9\u05E0\u05D5\u05EA \u05D1\u05EA\u05D5\u05DA \u05D4\u05DE\u05E1\u05E2 \u05D4\u05D6\u05D4",
      plannedWholeTitle: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF \u05DC\u05DB\u05DC \u05D4\u05DE\u05E1\u05E2",
      improvementsTitle: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD \xB7 {flow}",
      improvementsSubtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8 \u05D1\u05EA\u05D5\u05DA \u05D4\u05DE\u05E1\u05E2 \u05D4\u05D6\u05D4",
      externalTitle: "I/O \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9 \xB7 {flow}",
      externalSubtitle: "\u05EA\u05DC\u05D5\u05D9\u05D5\u05EA \u05D7\u05D9\u05E6\u05D5\u05E0\u05D9\u05D5\u05EA \u05E9\u05D4\u05E9\u05DC\u05D1\u05D9\u05DD \u05D1\u05DE\u05E1\u05E2 \u05D4\u05D6\u05D4 \u05E0\u05D5\u05D2\u05E2\u05D9\u05DD \u05D1\u05D4\u05DF",
      bypass: "\u05E2\u05E7\u05D9\u05E4\u05D4"
    },
    step: {
      designChangesTitle: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9 \u05E2\u05D9\u05E6\u05D5\u05D1 \xB7 {step}",
      changedRules: plural({ one: "\u05DB\u05DC\u05DC \u05D0\u05D7\u05D3 \u05E9\u05D5\u05E0\u05D4", two: "\u05E9\u05E0\u05D9 \u05DB\u05DC\u05DC\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5", other: "{count} \u05DB\u05DC\u05DC\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5" }),
      changedContracts: plural({ one: "\u05D7\u05D5\u05D6\u05D4 \u05D0\u05D7\u05D3 \u05E9\u05D5\u05E0\u05D4", two: "\u05E9\u05E0\u05D9 \u05D7\u05D5\u05D6\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5", other: "{count} \u05D7\u05D5\u05D6\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5" }),
      plannedDesignTitle: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9 \u05E2\u05D9\u05E6\u05D5\u05D1 \u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD \xB7 {step}",
      plannedDesignSubtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05E9\u05DE\u05DB\u05D5\u05D5\u05E0\u05D5\u05EA \u05DC\u05DB\u05DC\u05DC\u05D9\u05DD \u05D0\u05D5 \u05DC\u05D7\u05D5\u05D6\u05D9\u05DD \u05E9\u05DC \u05D4\u05E9\u05DC\u05D1 \u05D4\u05D6\u05D4",
      designImprovementsTitle: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9 \u05E2\u05D9\u05E6\u05D5\u05D1 \xB7 {step}",
      designImprovementsSubtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8 \u05D4\u05D0\u05D5\u05E4\u05DF \u05E9\u05D1\u05D5 \u05D4\u05E9\u05DC\u05D1 \u05D4\u05D6\u05D4 \u05D1\u05E0\u05D5\u05D9",
      designHotspotsTitle: "\u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05D1\u05E2\u05D9\u05E6\u05D5\u05D1 ({count})",
      contractChanged: "\u05D4\u05D7\u05D5\u05D6\u05D4 {name} \u05D4\u05E9\u05EA\u05E0\u05D4",
      contractAdded: "\u05D4\u05D7\u05D5\u05D6\u05D4 {name} \u05E0\u05D5\u05E1\u05E3",
      contractRemoved: "\u05D4\u05D7\u05D5\u05D6\u05D4 {name} \u05D4\u05D5\u05E1\u05E8",
      lines: "{name} \xB7 \u05E9\u05D5\u05E8\u05D5\u05EA {start}-{end}",
      codeChangesTitle: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9 \u05E7\u05D5\u05D3 \xB7 {step}",
      changedBlocks: plural({
        one: "\u05D1\u05DC\u05D5\u05E7 \u05D0\u05D7\u05D3 \u05E9\u05D5\u05E0\u05D4 \u05D1-{file}",
        two: "\u05E9\u05E0\u05D9 \u05D1\u05DC\u05D5\u05E7\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5 \u05D1-{file}",
        other: "{count} \u05D1\u05DC\u05D5\u05E7\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5 \u05D1-{file}"
      }),
      plannedCodeTitle: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9 \u05E7\u05D5\u05D3 \u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD \xB7 {step}",
      plannedCodeSubtitle: "\u05D4\u05E6\u05E2\u05D5\u05EA \u05E9\u05DE\u05DB\u05D5\u05D5\u05E0\u05D5\u05EA \u05DC\u05E9\u05D5\u05E8\u05D5\u05EA \u05D1-{file}"
    },
    architecture: {
      changeTitle: "\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \xB7 {scope}",
      plannedTitle: "\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF \xB7 {scope}",
      draftTitle: "\u05D8\u05D9\u05D5\u05D8\u05D4 \xB7 {scope}",
      improvementsTitle: "\u05E9\u05D9\u05E4\u05D5\u05E8\u05D9\u05DD \xB7 {scope}",
      coverageTitle: "\u05D0\u05D5\u05DC\u05D9 \u05E7\u05D5\u05D3 \u05DE\u05EA \xB7 {scope}",
      changeSubtitle: plural({
        one: "\u05DE\u05D5\u05D3\u05D5\u05DC \u05D0\u05D7\u05D3 \u05E9\u05D5\u05E0\u05D4 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5",
        two: "\u05E9\u05E0\u05D9 \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5",
        other: "{count} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05D5\u05E0\u05D5 \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5"
      }),
      plannedSubtitle: plural({
        one: "\u05D4\u05E6\u05E2\u05D4 \u05D0\u05D7\u05EA \u05DE\u05DE\u05EA\u05D9\u05E0\u05D4 \u05E9\u05E0\u05D5\u05D2\u05E2\u05EA \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5",
        two: "\u05E9\u05EA\u05D9 \u05D4\u05E6\u05E2\u05D5\u05EA \u05DE\u05DE\u05EA\u05D9\u05E0\u05D5\u05EA \u05E9\u05E0\u05D5\u05D2\u05E2\u05D5\u05EA \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5",
        other: "{count} \u05D4\u05E6\u05E2\u05D5\u05EA \u05DE\u05DE\u05EA\u05D9\u05E0\u05D5\u05EA \u05E9\u05E0\u05D5\u05D2\u05E2\u05D5\u05EA \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5"
      }),
      improvementsSubtitle: plural({
        one: "\u05E0\u05E7\u05D5\u05D3\u05D4 \u05D7\u05DE\u05D4 \u05D0\u05D7\u05EA \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5",
        two: "\u05E9\u05EA\u05D9 \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5",
        other: "{count} \u05E0\u05E7\u05D5\u05D3\u05D5\u05EA \u05D7\u05DE\u05D5\u05EA \u05D1\u05E9\u05DB\u05D1\u05D4 \u05D4\u05D6\u05D5"
      }),
      coverageSubtitle: plural({
        one: "\u05DE\u05D5\u05D3\u05D5\u05DC \u05D0\u05D7\u05D3 \u05E9\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC\u05D9\u05D5",
        two: "\u05E9\u05E0\u05D9 \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC\u05D9\u05D4\u05DD",
        other: "{count} \u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC\u05D9\u05D4\u05DD"
      }),
      moduleChanged: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D1-{name}",
      moduleAdded: "\u05E0\u05D5\u05E1\u05E3: {name}",
      moduleRemoved: "\u05D4\u05D5\u05E1\u05E8: {name}"
    }
  }
};

// src/i18n/languages.ts
var LANGUAGES = {
  en: {
    englishName: "English",
    nativeName: "English",
    locale: "en-US",
    dir: "ltr",
    script: "Latin",
    aliases: [],
    sequence: {
      starts: ["then", "afterwards", "afterward", "after that", "finally", "lastly", "subsequently", "eventually"],
      openers: ["first", "firstly", "second", "secondly", "third", "thirdly", "next", "later"],
      commaOpeners: ["at the end", "in the end"],
      links: ["and then", "and finally", "and afterwards", "and afterward", "and after that", "and later"],
      pronouns: ["it", "they", "this", "these", "we", "you"],
      articles: ["the", "a", "an"],
      conditions: ["if", "when", "whenever", "once", "unless", "while"]
    },
    catalog: en
  },
  he: {
    englishName: "Hebrew",
    nativeName: "\u05E2\u05D1\u05E8\u05D9\u05EA",
    locale: "he-IL",
    dir: "rtl",
    script: "Hebrew",
    aliases: ["iw"],
    sequence: {
      conjunction: "\u05D5",
      starts: ["\u05E8\u05D0\u05E9\u05D9\u05EA", "\u05E9\u05E0\u05D9\u05EA", "\u05E9\u05DC\u05D9\u05E9\u05D9\u05EA", "\u05E7\u05D5\u05D3\u05DD", "\u05EA\u05D7\u05D9\u05DC\u05D4", "\u05D1\u05D4\u05EA\u05D7\u05DC\u05D4", "\u05D0\u05D6"],
      openers: ["\u05D1\u05E1\u05D5\u05E3"],
      commaOpeners: ["\u05D1\u05D4\u05DE\u05E9\u05DA"],
      links: ["\u05D5\u05D0\u05D6", "\u05D5\u05D1\u05E1\u05D5\u05E3", "\u05DC\u05D0\u05D7\u05E8 \u05DE\u05DB\u05DF", "\u05D0\u05D7\u05E8\u05D9 \u05D6\u05D4", "\u05D0\u05D7\u05E8 \u05DB\u05DA", "\u05DC\u05D1\u05E1\u05D5\u05E3", "\u05D1\u05E9\u05DC\u05D1 \u05D4\u05D1\u05D0"],
      pronouns: ["\u05D4\u05D9\u05D0", "\u05D4\u05D5\u05D0", "\u05D4\u05DD", "\u05D4\u05DF", "\u05D6\u05D4", "\u05D6\u05D5"],
      articles: [],
      // A verb ("שומרת"), not a definite noun ("הקובץ"), "כל" ("בסוף כל בקשה"), or the head of a
      // construct phrase, which a definite noun follows ("בסוף יום העבודה", like "at the end of").
      verbForm: "(?!\u05D4|\u05DB\u05DC(?!\\p{L}))\\p{L}{2,}(?!\\s+\u05D4\\p{L})",
      conditions: ["\u05D0\u05DD", "\u05DB\u05D0\u05E9\u05E8", "\u05D1\u05E2\u05D5\u05D3"],
      // "When" written onto the next word ("כשבקשה מגיעה", "ברגע שהמטמון ריק")…
      conditionPrefixes: ["\u05DB\u05E9", "\u05D1\u05E8\u05D2\u05E2 \u05E9", "\u05D1\u05D6\u05DE\u05DF \u05E9"],
      // …but not words that only start like it ("כשלון", failure).
      conditionLookalikes: ["\u05DB\u05E9\u05DC", "\u05DB\u05E9\u05DC\u05D9\u05DD", "\u05DB\u05E9\u05DC\u05D5\u05DF", "\u05DB\u05E9\u05DC\u05D5\u05E0\u05D5\u05EA", "\u05DB\u05E9\u05E8", "\u05DB\u05E9\u05E8\u05D5\u05DF", "\u05DB\u05E9\u05E8\u05D5\u05EA", "\u05DB\u05E9\u05D9\u05E8", "\u05DB\u05E9\u05D9\u05E8\u05D5\u05EA"]
    },
    catalog: he
  }
};
var DEFAULT_LANGUAGE = "en";
var LANGUAGE_CODES = Object.keys(LANGUAGES);
function getLanguage(code) {
  return LANGUAGES[code];
}
var WORD_PATTERN = new RegExp("\\p{L}+", "gu");

// src/i18n/index.ts
var translatorCache = /* @__PURE__ */ new Map();
var RELATIVE_TIME_STEPS = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 7],
  ["week", 4.345],
  ["month", 12],
  ["year", Number.POSITIVE_INFINITY]
];
function buildTranslator(language) {
  const definition = getLanguage(language);
  const source = {
    language,
    locale: definition.locale,
    dir: definition.dir,
    catalog: definition.catalog,
    fallbackCatalog: language === "en" ? void 0 : LANGUAGES.en.catalog
  };
  const translate = ((key, params) => translateWith(source, key, params));
  return Object.assign(translate, {
    language,
    locale: definition.locale,
    dir: definition.dir,
    template: (key, count) => resolveTemplate(source, key, count),
    formatNumber: (value, options) => new Intl.NumberFormat(definition.locale, options).format(value),
    formatList: (items, type = "conjunction") => new Intl.ListFormat(definition.locale, { style: "long", type }).format(items),
    formatDateTime: (value, options) => new Intl.DateTimeFormat(definition.locale, options).format(
      value instanceof Date ? value : new Date(value)
    ),
    formatTimeAgo: (elapsedMs) => {
      const formatter = new Intl.RelativeTimeFormat(definition.locale, {
        numeric: "auto"
      });
      let amount = Math.max(0, elapsedMs) / 1e3;
      for (const [unit, unitsInNext] of RELATIVE_TIME_STEPS) {
        if (amount < unitsInNext) {
          return formatter.format(-Math.round(amount), unit);
        }
        amount /= unitsInNext;
      }
      return formatter.format(-Math.round(amount), "year");
    }
  });
}
function createTranslator(language) {
  let translator = translatorCache.get(language);
  if (!translator) {
    translator = buildTranslator(language);
    translatorCache.set(language, translator);
  }
  return translator;
}

// src/core/analyzer/polyglot-parser.ts
function detectLanguage(filePath) {
  const ext = path.posix.extname(filePath.replace(/\\/g, "/")).toLowerCase();
  if (ext === ".cs") return "csharp";
  if (ext === ".ts" || ext === ".tsx") return "typescript";
  if (ext === ".js" || ext === ".jsx" || ext === ".mjs" || ext === ".cjs") {
    return "javascript";
  }
  if (ext === ".py") return "python";
  return "other";
}
function classifyLayer(filePath, symbolName, kind, content) {
  const norm = filePath.replace(/\\/g, "/").toLowerCase();
  const lowerName = symbolName.toLowerCase();
  if (norm.includes("/ui/") || norm.includes("/components/") || norm.includes("/pages/") || norm.includes("/views/") || norm.includes("/frontend/") || norm.endsWith(".tsx") || norm.endsWith(".jsx")) {
    return "presentation";
  }
  if (norm.includes("/controllers/") || norm.includes("/endpoints/") || norm.includes("/routes/") || norm.includes("/api/") && !norm.includes("/ui/") || norm.includes("/mcp/") || norm.includes("/server/") || norm.endsWith("cli.ts") || norm.endsWith("extension.ts") || kind === "controller" || lowerName.endsWith("controller") || lowerName.endsWith("endpoint") || lowerName.endsWith("router") || /^\s*\[ApiController\]/m.test(content) || /^\s*@Controller\b/m.test(content)) {
    return "api";
  }
  if (norm.includes("/repositories/") || norm.includes("/persistence/") || norm.includes("/data/") || norm.includes("/infra/") || norm.includes("/infrastructure/") || norm.includes("/adapters/") || norm.includes("/gateways/") || kind === "repository" || lowerName.endsWith("repository") || lowerName.endsWith("dbcontext") || lowerName.endsWith("gateway") || lowerName.endsWith("client") || lowerName.includes("git")) {
    return "infrastructure";
  }
  if (norm.includes("/services/") || norm.includes("/application/") || norm.includes("/usecases/") || norm.includes("/handlers/") || norm.includes("/orchestrat") || norm.includes("/analyzer/") || kind === "service" || lowerName.endsWith("service") || lowerName.endsWith("handler") || lowerName.endsWith("orchestrator") || lowerName.endsWith("synthesizer") || lowerName.endsWith("resolver") || lowerName.endsWith("bridge") || lowerName.endsWith("engine")) {
    return "application";
  }
  if (norm.includes("/types") || norm.includes("/shared/") || norm.includes("/common/") || norm.includes("/utils/") || lowerName.endsWith("options") || lowerName.endsWith("config") || lowerName.endsWith("types")) {
    return "shared";
  }
  return "domain";
}
function findMatchingBraceLine(lines, startIndex) {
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
function extractLeadingDocComment(lines, zeroBasedLine) {
  const collected = [];
  for (let i = zeroBasedLine - 1; i >= Math.max(0, zeroBasedLine - 10); i--) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("///") || trimmed.startsWith("*") || trimmed.startsWith("/**") || trimmed.startsWith("*/") || trimmed.startsWith("//") || trimmed.startsWith("#")) {
      const cleaned = trimmed.replace(/^\/\/\/?\s?/, "").replace(/^\/\*\*?\s?/, "").replace(/^\*\/$/, "").replace(/^\*\s?/, "").replace(/^#\s?/, "").replace(/<\/?summary>/gi, "").trim();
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
function humanizeIdentifier(name) {
  return name.replace(/^I([A-Z])/, "$1").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
}
function formatArchitecturalTitle(symbolName, kind, layer) {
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
  const words = base.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().split(/\s+/).filter(Boolean).map((w) => {
    const lw = w.toLowerCase();
    if (["sql", "http", "sse", "mcp", "cli", "api", "ui", "ai", "pr", "db", "io", "id", "url", "adx"].includes(
      lw
    )) {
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
function describeStructuralRole(facts, t = createTranslator(DEFAULT_LANGUAGE)) {
  if (facts.triggerKind) return t(`fallback.structure.roles.trigger.${facts.triggerKind}`);
  if (facts.kind === "interface") return t("fallback.structure.roles.contract");
  if (facts.kind === "repository") return t("fallback.structure.roles.dataStore");
  if (facts.kind === "record") return t("fallback.structure.roles.dataShape");
  if (facts.layer === "infrastructure" && facts.touchesExternalSystems) {
    return t("fallback.structure.roles.ioAdapter");
  }
  return facts.layer ? t(`fallback.structure.roles.layer.${facts.layer}`) : t("fallback.structure.roles.buildingBlock");
}
function synthesizeRolePhrase(_symbolName, kind, layer) {
  return describeStructuralRole({ kind, layer });
}
var MIN_DOC_EVIDENCE_LENGTH = 22;
function cleanDocEvidence(doc, symbolName) {
  if (!doc) return "";
  const flattened = doc.replace(/`+/g, "").replace(/\s+/g, " ").trim();
  const firstSentence = flattened.match(/^(.+?[.!?])(?:\s|$)/)?.[1] ?? "";
  const cleaned = firstSentence || (flattened.length < 200 ? flattened : "");
  if (cleaned.length < MIN_DOC_EVIDENCE_LENGTH) return "";
  const lower = cleaned.toLowerCase();
  if (lower.includes("copyright") || lower.includes("license") || lower.includes("important:") || lower.startsWith("todo") || lower.startsWith("eslint") || lower.startsWith("@ts-")) {
    return "";
  }
  if (symbolName && lower === humanizeIdentifier(symbolName).toLowerCase()) {
    return "";
  }
  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}
function describeNodePurpose(params) {
  const { name, kind, layer, docComment, methods } = params;
  const doc = cleanDocEvidence(docComment, name);
  if (doc) {
    return { summary: doc, summarySource: "doc" };
  }
  return {
    summary: describeStructuralPurpose({
      kind,
      layer,
      touchesExternalSystems: methods.some((m) => m.callsExternal.length > 0)
    }),
    summarySource: "structural"
  };
}
function describeStructuralPurpose(facts, t = createTranslator(DEFAULT_LANGUAGE)) {
  if (facts.triggerKind) return t(`fallback.structure.purposes.trigger.${facts.triggerKind}`);
  if (facts.kind === "interface") return t("fallback.structure.purposes.contract");
  if (facts.kind === "record") return t("fallback.structure.purposes.dataShape");
  if (facts.layer === "infrastructure" && facts.touchesExternalSystems) {
    return t("fallback.structure.purposes.infrastructureIo");
  }
  return facts.layer ? t(`fallback.structure.purposes.layer.${facts.layer}`) : t("fallback.structure.purposes.buildingBlock");
}
var CODE_SYMBOL_EXTERNAL_PATTERNS = [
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
var CALL_EXPRESSION_EXTERNAL_PATTERNS = [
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
var IMPORT_PACKAGE_EXTERNAL_PATTERNS = [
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
function stripCommentsAndLiterals(source) {
  const out = [];
  const len = source.length;
  let i = 0;
  let lastNonSpace = "";
  const regexFollowers = /* @__PURE__ */ new Set([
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
    if (ch === "/" && next === "/") {
      while (i < len && source[i] !== "\n") {
        out.push(" ");
        i += 1;
      }
      continue;
    }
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
    if (ch !== " " && ch !== "	" && ch !== "\r" && ch !== "\n") {
      lastNonSpace = ch;
    }
    i += 1;
  }
  return out.join("");
}
function isTrivialPlumbingPredicate(predicate) {
  const p = predicate.trim();
  if (!p) return true;
  if (/\b(?:typeof\s+(?:window|document|localStorage|navigator|value|raw|obj)|window\.innerWidth|document\.activeElement|target\?\.tagName|isContentEditable)\b/.test(
    p
  )) {
    return true;
  }
  if (/\b(?:e|evt|event)\.(?:key|metaKey|ctrlKey|altKey|shiftKey|button)\b/.test(p)) {
    return true;
  }
  if (/^(?:isRecord|Array\.isArray)\s*\([^)]+\)$/.test(p)) {
    return true;
  }
  return false;
}
function extractBalancedParenFromLines(lines, startIdx, openParenCol) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  const parts = [];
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
function truncatePredicate(raw) {
  const compact = raw.replace(/\s+/g, " ").trim();
  if (compact.length <= 90) {
    return compact;
  }
  return `${compact.slice(0, 87).trimEnd()}...`;
}
var NOISE_PREDICATE_TOKENS = /* @__PURE__ */ new Set([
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
var ACRONYM_TOKENS = /* @__PURE__ */ new Set([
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
function extractConditionSubject(raw) {
  const withoutStrings = raw.replace(/"[^"]*"/g, " ").replace(/'[^']*'/g, " ").replace(/`[^`]*`/g, " ");
  const rawTokens = withoutStrings.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  const words = [];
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
      const formatted = lower === "pr" ? "pull request" : ACRONYM_TOKENS.has(lower) ? lower.toUpperCase() : lower;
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
function isEarlyExitBody(bodyLines, afterCondLineIdx, remainderOnCondLine, language, condLineIndent) {
  const trimmedRem = remainderOnCondLine.replace(/^:\s*/, "").trim();
  if (/^(?:return|throw|raise)\b/.test(trimmedRem)) {
    return {
      isGuard: true,
      throwsError: /^(?:throw|raise)\b/.test(trimmedRem)
    };
  }
  if (language === "python") {
    let stmtIdx2 = -1;
    for (let k = afterCondLineIdx + 1; k <= Math.min(bodyLines.length - 1, afterCondLineIdx + 3); k++) {
      const candidate = bodyLines[k];
      if (!candidate.trim() || candidate.trim().startsWith("#")) {
        continue;
      }
      stmtIdx2 = k;
      break;
    }
    if (stmtIdx2 === -1) {
      return { isGuard: false, throwsError: false };
    }
    const stmtLine2 = bodyLines[stmtIdx2];
    const stmtIndent = stmtLine2.match(/^(\s*)/)?.[1].length ?? 0;
    const stmtTrimmed = stmtLine2.trim();
    if (stmtIndent <= condLineIndent || !/^(?:return|raise)\b/.test(stmtTrimmed)) {
      return { isGuard: false, throwsError: false };
    }
    for (let k = stmtIdx2 + 1; k <= Math.min(bodyLines.length - 1, stmtIdx2 + 3); k++) {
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
function describeDecision(params) {
  const { kind, predicate, throwsInGuard, isWhileLoop, isSwitch, lookaheadLines } = params;
  const lower = predicate.toLowerCase();
  const subject = extractConditionSubject(predicate);
  const about = (withSubject, without) => subject ? { key: withSubject, subject } : { key: without };
  if (kind === "guard") {
    const isNullOrEmptyCheck = lower.includes("isnullorempty") || lower.includes("isnullorwhitespace") || lower.includes("== null") || lower.includes("=== null") || lower.includes("!= null") || lower.includes("!== null") || lower.includes("undefined") || lower.includes("is none") || lower.startsWith("!") || lower.startsWith("not ") || lower.includes(".length === 0") || lower.includes(".length == 0");
    if (isNullOrEmptyCheck) return about("guardEmptySubject", "guardEmpty");
    if (lower.includes("auth") || lower.includes("token") || lower.includes("permission")) {
      return { key: "guardAuth" };
    }
    if (/[<>]=?\s*0\b/.test(lower) || lower.includes("isnan")) return about("guardRangeSubject", "guardRange");
    if (throwsInGuard) return about("guardRejectsSubject", "guardRejects");
    return about("guardReturnsSubject", "guardState");
  }
  if (kind === "retry") {
    if (lower.includes("429") || lower.includes("rate") || lower.includes("throttl")) return { key: "retryRate" };
    if (lower.includes("backoff")) return { key: "retryBackoff" };
    return { key: "retryTransient" };
  }
  if (kind === "branch") {
    if (isSwitch) return about("branchSwitchSubject", "branchSwitch");
    if (lower.includes("fraud") || lower.includes("risk") || lower.includes("valid")) return { key: "branchValidation" };
    if (lower.includes("pathname") || lower.includes("route") || lower.includes("method ===")) {
      return { key: "branchRoute" };
    }
    if (lower.includes("cache")) return { key: "branchCache" };
    if (lower.includes("status") || lower.includes("code")) return { key: "branchStatus" };
    return about("branchWhenSubject", "branchWhen");
  }
  if (kind === "loop") {
    return isWhileLoop ? about("loopWhileSubject", "loopWhile") : about("loopEachSubject", "loopEach");
  }
  if (kind === "try_catch") {
    const joinedLookahead = (lookaheadLines ?? []).join("\n").toLowerCase();
    if (joinedLookahead.includes("sql") || joinedLookahead.includes("db")) return { key: "tryDatabase" };
    if (joinedLookahead.includes("http") || joinedLookahead.includes("fetch") || joinedLookahead.includes("timeout")) {
      return { key: "tryNetwork" };
    }
    return { key: "tryAny" };
  }
  if (lower.includes("argument") || lower.includes("valueerror") || lower.includes("typeerror") || lower.includes("validation")) {
    return about("throwValidationSubject", "throwValidation");
  }
  if (lower.includes("unauthorized") || lower.includes("forbidden") || lower.includes("permission")) {
    return { key: "throwAuth" };
  }
  if (lower.includes("notfound") || lower.includes("keyerror")) return { key: "throwNotFound" };
  return about("throwFailureSubject", "throwFailure");
}
function wordDecision(phrase, t) {
  return t(`fallback.decisions.${phrase.key}`, phrase.subject ? { subject: phrase.subject } : void 0);
}
function wordTriggerLabel(phrase, t) {
  return t(`fallback.triggerLabels.${phrase.key}`, phrase.subject ? { subject: phrase.subject } : void 0);
}
var ENGLISH = createTranslator(DEFAULT_LANGUAGE);
var RETRY_SIGNAL_REGEX = /\b(?:retry|retries|maxRetries|max_retries|retryCount|attempt|attempts|maxAttempts|backoff|TooManyRequests)\b|\bstatus\s*===\s*429\b|\bstatusCode\s*==\s*429\b|\b429\b/i;
function extractDecisionsFromBody(nodeId, bodyLines, startLine, language, skipSignatureHeader = true) {
  const decisions = [];
  const seenLines = /* @__PURE__ */ new Set();
  const beginIdx = skipSignatureHeader && bodyLines.length > 1 ? 1 : 0;
  const pushDecision = (absLine, kind, predicateSource, phrase) => {
    if (seenLines.has(absLine) || decisions.length >= 25 || (kind === "guard" || kind === "branch") && isTrivialPlumbingPredicate(predicateSource)) {
      return;
    }
    seenLines.add(absLine);
    decisions.push({
      id: `${nodeId}:dec:${absLine}`,
      kind,
      predicateSource: truncatePredicate(predicateSource),
      // English for compatibility; the snapshot rewords it from `phrase` in the explanation language.
      plainLanguage: wordDecision(phrase, ENGLISH),
      phrase,
      line: absLine,
      diffStatus: "unchanged"
    });
  };
  for (let relIdx = beginIdx; relIdx < bodyLines.length; relIdx++) {
    const rawLine = bodyLines[relIdx];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
      continue;
    }
    const absLine = startLine + relIdx;
    const indent = rawLine.match(/^(\s*)/)?.[1].length ?? 0;
    if (language === "python" && /^try\s*:/.test(trimmed) || language !== "python" && /^try(?:\s*\{|\s*$)/.test(trimmed)) {
      const lookahead = bodyLines.slice(relIdx + 1, relIdx + 30);
      const catchLine = lookahead.find(
        (l) => language === "python" ? /^\s*except\b/.test(l) : /^\s*(?:\}\s*)?catch\b/.test(l)
      );
      const catchLabel = catchLine ? catchLine.trim().replace(/^}\s*/, "").replace(/\s*\{$/, "") : language === "python" ? "except" : "catch";
      pushDecision(
        absLine,
        "try_catch",
        `try ... ${catchLabel}`,
        describeDecision({
          kind: "try_catch",
          predicate: catchLabel,
          lookaheadLines: lookahead
        })
      );
      continue;
    }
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
              describeDecision({
                kind: "guard",
                predicate: cond,
                throwsInGuard: guardInfo.throwsError
              })
            );
            continue;
          }
        }
        const kind = RETRY_SIGNAL_REGEX.test(cond) ? "retry" : "branch";
        pushDecision(
          absLine,
          kind,
          cond,
          describeDecision({ kind, predicate: cond })
        );
        continue;
      }
      const pyLoopMatch = trimmed.match(/^(?:async\s+)?(for|while)\s+(.+?)\s*:/);
      if (pyLoopMatch) {
        const loopKw = pyLoopMatch[1];
        const loopHeader = pyLoopMatch[2];
        const isRetry = RETRY_SIGNAL_REGEX.test(loopHeader);
        const kind = isRetry ? "retry" : "loop";
        pushDecision(
          absLine,
          kind,
          `${loopKw} ${loopHeader}`,
          describeDecision({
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
          describeDecision({ kind: "throw", predicate: expr })
        );
        continue;
      }
      continue;
    }
    const cLikeIfMatch = rawLine.match(/^\s*(?:\}\s*)?(else\s+)?if\s*\(/);
    if (cLikeIfMatch) {
      const isElseIf = Boolean(cLikeIfMatch[1]);
      const openParenCol = rawLine.indexOf("(", rawLine.indexOf("if"));
      const parsed = openParenCol >= 0 ? extractBalancedParenFromLines(bodyLines, relIdx, openParenCol) : null;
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
            describeDecision({
              kind: "guard",
              predicate: cond,
              throwsInGuard: guardInfo.throwsError
            })
          );
          continue;
        }
      }
      const kind = RETRY_SIGNAL_REGEX.test(cond) ? "retry" : "branch";
      pushDecision(
        absLine,
        kind,
        cond,
        describeDecision({ kind, predicate: cond })
      );
      continue;
    }
    const switchMatch = rawLine.match(/^\s*switch\s*\(/);
    if (switchMatch) {
      const openParenCol = rawLine.indexOf("(");
      const parsed = openParenCol >= 0 ? extractBalancedParenFromLines(bodyLines, relIdx, openParenCol) : null;
      const expr = parsed?.condition ?? trimmed;
      pushDecision(
        absLine,
        "branch",
        `switch (${expr})`,
        describeDecision({
          kind: "branch",
          predicate: expr,
          isSwitch: true
        })
      );
      continue;
    }
    const loopMatch = rawLine.match(/^\s*(for\s+await|foreach|for|while)\s*\(/);
    if (loopMatch) {
      const loopKw = loopMatch[1].replace(/\s+/g, " ");
      const openParenCol = rawLine.indexOf("(");
      const parsed = openParenCol >= 0 ? extractBalancedParenFromLines(bodyLines, relIdx, openParenCol) : null;
      const header = parsed?.condition ?? trimmed;
      const nearBody = bodyLines.slice(relIdx, Math.min(bodyLines.length, relIdx + 5)).join(" ");
      const isRetry = RETRY_SIGNAL_REGEX.test(header) || RETRY_SIGNAL_REGEX.test(nearBody) && /\b(?:attempt|retry|backoff|429)\b/i.test(header);
      const kind = isRetry ? "retry" : "loop";
      pushDecision(
        absLine,
        kind,
        `${loopKw} (${header})`,
        describeDecision({
          kind,
          predicate: header,
          isWhileLoop: loopKw === "while"
        })
      );
      continue;
    }
    const throwMatch = trimmed.match(/^throw\b\s*(.*?);?\s*$/);
    if (throwMatch) {
      const thrownExpr = throwMatch[1].trim();
      pushDecision(
        absLine,
        "throw",
        thrownExpr ? `throw ${thrownExpr}` : "throw",
        describeDecision({
          kind: "throw",
          predicate: thrownExpr || "exception"
        })
      );
    }
  }
  return decisions;
}
function collectNodeDecisions(nodeId, methods, fallbackBodyLines, fallbackStartLine = 1, language = "other") {
  const byLine = /* @__PURE__ */ new Map();
  const methodRanges = [];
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
function formatTitleCaseSubject(rawName) {
  const stripped = rawName.includes("/") ? rawName.split("/")[0] : rawName;
  const cleaned = humanizeIdentifier(stripped).replace(
    /\b(?:Controller|Endpoint|Router|Consumer|Processor|Worker|Listener|Subscriber|Server|Page|Sidebar|Canvas|View|App|Service|Engine|Orchestrator)\b/gi,
    ""
  ).trim();
  const base = cleaned || humanizeIdentifier(stripped);
  return base.split(/\s+/).filter(Boolean).map((w) => {
    const lw = w.toLowerCase();
    if (ACRONYM_TOKENS.has(lw)) {
      return lw.toUpperCase();
    }
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(" ");
}
function detectNodeTrigger(node, strippedLines, imports = []) {
  if (node.kind === "interface" || node.kind === "external" || node.layer === "shared" || node.isBarrel) {
    return null;
  }
  const normPath = node.filePath.replace(/\\/g, "/");
  const lowerPath = normPath.toLowerCase();
  const lowerName = node.name.toLowerCase();
  if (/(?:demodata|fixture|mock|sample)/i.test(lowerName) || lowerPath.includes("/analyzer/")) {
    return null;
  }
  const contextStart = Math.max(0, node.startLine - 4);
  const nodeSource = strippedLines.slice(contextStart, node.endLine).join("\n");
  const subject = formatTitleCaseSubject(node.name);
  const isPresentationUiModule = node.layer === "presentation" || lowerPath.includes("/ui/");
  if (isPresentationUiModule) {
    const isReactViewFile = lowerPath.endsWith(".tsx") || lowerPath.endsWith(".jsx");
    const isChildComponentDir = lowerPath.includes("/components/");
    if (isReactViewFile && !isChildComponentDir && (/(?:Page|App|Workspace|Dashboard)$/i.test(node.name) || lowerName === "app")) {
      return {
        triggerKind: "ui_action",
        phrase: { key: "userAction" }
      };
    }
    return null;
  }
  if (lowerPath.endsWith("mcp-server.ts") || lowerPath.endsWith("mcp-server.js") || lowerPath.includes("/mcp/") || node.layer === "api" && /\bMcpServer\b|["']tools\/call["']/.test(nodeSource)) {
    return {
      triggerKind: "mcp_tool",
      phrase: { key: "mcpTool" }
    };
  }
  if (lowerPath.endsWith("/cli.ts") || lowerPath === "cli.ts" || lowerPath.endsWith("/cli.js") || lowerPath.endsWith("/cli.py") || lowerName === "cli" || node.layer === "api" && /\bprocess\.argv\b|\bargparse\.ArgumentParser\b|\bSystem\.CommandLine\b/.test(
    nodeSource
  )) {
    return {
      triggerKind: "cli_command",
      phrase: { key: "cli" }
    };
  }
  const hasHttpServer = node.layer === "api" && /\bhttp\.createServer\b|\bhttps\.createServer\b/.test(nodeSource) || lowerName === "http-server";
  const hasCSharpControllerAttr = node.language === "csharp" && /^\s*\[\s*(?:ApiController|Http(?:Get|Post|Put|Delete|Patch)|Route)\b/m.test(
    nodeSource
  );
  const hasPythonRouteDecorator = node.language === "python" && /^\s*@(?:app|router)\.(?:get|post|put|delete|patch|route)\b/m.test(nodeSource);
  const hasApiRouteCheck = node.layer === "api" && /\bpathname\s*===\s*|\bpathname\.startsWith\s*\(/.test(nodeSource);
  const hasHttpRoute = hasHttpServer || node.kind === "controller" || /(?:Controller|Endpoint|Router)$/i.test(node.name) || hasCSharpControllerAttr || hasPythonRouteDecorator || hasApiRouteCheck;
  if (hasHttpRoute) {
    if (hasHttpServer) {
      const hasSse = /\bwriteHead\b|\bsseClients\b|\bsse\b/i.test(nodeSource);
      return {
        triggerKind: "http_route",
        phrase: { key: hasSse ? "httpServerSse" : "httpServer" }
      };
    }
    return {
      triggerKind: "http_route",
      phrase: subject ? { key: "httpApiSubject", subject } : { key: "httpApi" }
    };
  }
  if (/\b(?:EventHubConsumer\w*|ServiceBusProcessor\w*|KafkaConsumer\w*|BackgroundService)\b/.test(
    nodeSource
  ) || /(?:Consumer|Processor|Worker|Subscriber|Listener)$/i.test(node.name)) {
    if (node.language === "csharp" || node.language === "python" || /(?:Consumer|Worker|Subscriber|Listener)$/i.test(node.name)) {
      return {
        triggerKind: "event_consumer",
        phrase: subject ? { key: "eventSubject", subject } : { key: "event" }
      };
    }
  }
  if (/\b(?:TimerTrigger|CronJob|@Scheduled|cron\.schedule|Hangfire|Quartz)\b/.test(
    nodeSource
  ) || /(?:Scheduler|CronJob|NightlyJob|PeriodicSync)$/i.test(node.name)) {
    return {
      triggerKind: "scheduled_job",
      phrase: subject ? { key: "scheduledSubject", subject } : { key: "scheduled" }
    };
  }
  const hasCopilotOrExtImport = imports.some(
    (imp) => /(?:@microsoft\/copilot-sdk|^vscode$)/.test(imp.toLowerCase())
  );
  if (hasCopilotOrExtImport || (lowerPath.endsWith("/extension.ts") || lowerPath === "extension.ts" || lowerPath.endsWith("/extension.js") || lowerPath.includes(".github/extensions/")) && /\b(?:joinSession|createCanvas|activate)\s*\(/.test(nodeSource)) {
    return {
      triggerKind: "mcp_tool",
      phrase: { key: "copilotExtension" }
    };
  }
  return null;
}
function scanMethodCallsAndExternals(nodeId, methodName, bodyLines, startLine, fieldTypeMap, callsOut, externalsOut, methodInternalOut, methodExternalOut) {
  const fullBody = bodyLines.join("\n");
  const strippedBody = stripCommentsAndLiterals(fullBody);
  const strippedLines = strippedBody.split("\n");
  const hasTryCatch = /\btry\s*\{|\btry\s*:|\.catch\s*\(/.test(strippedBody);
  const isMockOrDemoFile = /(?:^|\/)(?:demoData|__mocks__|fixtures?)(?:\.|\/)/i.test(
    nodeId.split("::")[0] ?? ""
  );
  if (!isMockOrDemoFile) {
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
    for (const ext of CALL_EXPRESSION_EXTERNAL_PATTERNS) {
      const matchIndex = bodyLines.findIndex((l) => {
        const t = l.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("#") || /^\s*regex\s*:/.test(l)) {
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
  const ignoredVerbs = /* @__PURE__ */ new Set([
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
  const seenCalls = /* @__PURE__ */ new Set();
  for (let idx = 0; idx < bodyLines.length; idx++) {
    const line = bodyLines[idx];
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*")) {
      continue;
    }
    const memberCallRegex = /(?:this\.)?([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    let m;
    while ((m = memberCallRegex.exec(line)) !== null) {
      const rawReceiver = m[1];
      const calleeMethod = m[2];
      if (ignoredVerbs.has(rawReceiver) || ignoredVerbs.has(calleeMethod)) {
        continue;
      }
      const mappedType = fieldTypeMap.get(rawReceiver) ?? fieldTypeMap.get(`_${rawReceiver}`) ?? rawReceiver;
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
    const newInstanceCallRegex = /\bnew\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:<[^<>()]*>)?\s*\([^()]*\)\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    while ((m = newInstanceCallRegex.exec(line)) !== null) {
      const typeName = m[1];
      const calleeMethod = m[2];
      if (ignoredVerbs.has(typeName) || ignoredVerbs.has(calleeMethod)) continue;
      const key = `${typeName}.${calleeMethod}`;
      if (!seenCalls.has(key)) {
        seenCalls.add(key);
        callsOut.push({
          sourceNodeId: nodeId,
          sourceMethodName: methodName,
          receiverName: typeName,
          targetName: calleeMethod,
          line: startLine + idx
        });
        methodInternalOut.push(key);
      }
    }
    const directCallRegex = /\b(?:new\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    while ((m = directCallRegex.exec(line)) !== null) {
      const fnName = m[1];
      if (ignoredVerbs.has(fnName) || fnName === methodName || fnName.length < 3) {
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
function inferNodeKind(declaredKind, symbolName, filePath) {
  const lower = symbolName.toLowerCase();
  if (declaredKind === "interface") return "interface";
  if (declaredKind === "record" || declaredKind === "struct") return "record";
  if (lower.endsWith("controller") || lower.endsWith("endpoint")) return "controller";
  if (lower.endsWith("repository") || lower.endsWith("store") || lower.endsWith("dbcontext")) {
    return "repository";
  }
  if (lower.endsWith("service") || lower.endsWith("handler") || lower.endsWith("orchestrator") || lower.endsWith("resolver") || lower.endsWith("synthesizer") || lower.endsWith("engine")) {
    return "service";
  }
  if (filePath.endsWith(".tsx") || filePath.endsWith(".jsx")) {
    return "component";
  }
  if (declaredKind === "module") return "module";
  return "class";
}
function parseCSharpFile(filePath, content) {
  const lines = content.split(/\r?\n/);
  const nodes = [];
  const imports = [];
  const calls = [];
  const externalCalls = [];
  const diRegistrations = [];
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
  const typeRegex = /^\s*(?:public|internal|private|protected|sealed|abstract|partial|static|\s)*\b(class|interface|record|struct)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?(?:\s*\(([^)]*)\))?(?:\s*:\s*([^{]+))?/;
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
    const implementsInterfaces = baseListRaw.split(",").map((s) => s.trim().replace(/<.*>$/, "")).filter((s) => s.length > 0 && !s.includes("("));
    const fields = [];
    const fieldTypeMap = /* @__PURE__ */ new Map();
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
    const methods = [];
    const typeBodyLines = lines.slice(i + 1, endLine - 1);
    const propOrFieldRegex = /^\s*(public|private|protected|internal)?\s*(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_<>?[\]]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:\{\s*get;|;|=)/;
    const methodRegex = /^\s*(public|private|protected|internal)?\s*(?:static\s+|virtual\s+|override\s+|async\s+)*([A-Za-z_][A-Za-z0-9_<>?[\]]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/;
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
      if (fieldMatch && !line.includes("(") && !["return", "var", "await", "throw", "using"].includes(fieldMatch[2])) {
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
      if (mMatch && !["if", "for", "foreach", "while", "switch", "catch", "using"].includes(mMatch[3]) && mMatch[3] !== typeName) {
        const mStart = absIdx + 1;
        const mEnd = kind === "interface" || line.trim().endsWith(";") ? mStart : findMatchingBraceLine(lines, absIdx);
        const mBody = lines.slice(absIdx, mEnd);
        const callsInternal = [];
        const callsExternal = [];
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
        const doc2 = extractLeadingDocComment(lines, absIdx);
        const methodDecisions = kind === "interface" ? [] : extractDecisionsFromBody(nodeId, mBody, mStart, "csharp", true);
        const rawCsVis = (mMatch[1] ?? "").trim().toLowerCase();
        const csVisibility = kind === "interface" || rawCsVis === "public" ? "public" : rawCsVis === "protected" ? "protected" : rawCsVis === "internal" ? "internal" : "private";
        methods.push({
          id: `${nodeId}#${mMatch[3]}`,
          name: mMatch[3],
          signature: `${mMatch[3]}(${mMatch[4].trim()})`,
          visibility: csVisibility,
          returnType: mMatch[2],
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary: doc2 || `${humanizeIdentifier(mMatch[3])} -> ${mMatch[2]}`,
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
      ...describeNodePurpose({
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
function parseTsJsFile(filePath, content, language) {
  const lines = content.split(/\r?\n/);
  const nodes = [];
  const imports = [];
  const calls = [];
  const externalCalls = [];
  const diRegistrations = [];
  const importedSymbolMap = /* @__PURE__ */ new Map();
  const multiLineImportRegex = /\bimport\s+(?:type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  let impMatch;
  while ((impMatch = multiLineImportRegex.exec(content)) !== null) {
    const clause = impMatch[1];
    const spec = impMatch[2];
    imports.push(spec);
    const braceMatch = clause.match(/\{([\s\S]*?)\}/);
    if (braceMatch) {
      for (const token of braceMatch[1].split(",")) {
        const clean = token.replace(/\btype\s+/, "").trim().split(/\s+as\s+/).pop()?.trim();
        if (clean) {
          importedSymbolMap.set(clean, spec);
        }
      }
    }
  }
  const extraModuleRefRegex = /(?:\bexport\s+[\s\S]*?\s+from\s+|\bimport\s*\(\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;
  let extraRefMatch;
  while ((extraRefMatch = extraModuleRefRegex.exec(content)) !== null) {
    if (extraRefMatch[1] && !imports.includes(extraRefMatch[1])) {
      imports.push(extraRefMatch[1]);
    }
  }
  const classOrInterfaceRegex = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(class|interface)\s+([A-Za-z_][A-Za-z0-9_]*)(?:<[^>]+>)?(?:\s+extends\s+([A-Za-z0-9_.,\s<>]+))?(?:\s+implements\s+([A-Za-z0-9_.,\s<>]+))?\s*\{/;
  const coveredLines = /* @__PURE__ */ new Set();
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(classOrInterfaceRegex);
    if (!m) {
      continue;
    }
    const rawKind = m[1];
    const typeName = m[2];
    const extendsPart = m[3] ?? "";
    const implPart = m[4] ?? "";
    const endLine = findMatchingBraceLine(lines, i);
    const isArchitecturalInterface = /^I[A-Z]/.test(typeName) || /(?:Service|Repository|Gateway|Client|Store|Engine|Orchestrator|Bus)$/i.test(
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
    const implementsInterfaces = [...extendsPart.split(","), ...implPart.split(",")].map((s) => s.trim().replace(/<.*>$/, "")).filter((s) => s.length > 0);
    const fields = [];
    const fieldTypeMap = /* @__PURE__ */ new Map();
    const methods = [];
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
      const ctorParamRegex = /\b(?:private|public|protected|readonly)\s+(?:readonly\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z0-9_<>]+)/g;
      if (line.includes("constructor")) {
        let cm;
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
      const isInterfaceOrAbstractMethod = rawKind === "interface" || /\babstract\b/.test(line) || line.trim().endsWith("{");
      if (methodMatch && isInterfaceOrAbstractMethod && ![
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
      ].includes(methodMatch[1])) {
        const mStart = absIdx + 1;
        const mEnd = line.trim().endsWith(";") ? mStart : findMatchingBraceLine(lines, absIdx);
        const mBody = lines.slice(absIdx, mEnd);
        const callsInternal = [];
        const callsExternal = [];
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
        const methodDecisions = kind === "interface" || line.trim().endsWith(";") ? [] : extractDecisionsFromBody(nodeId, mBody, mStart, language, true);
        const tsMethodVis = /\bprivate\b/.test(line) || methodMatch[1].startsWith("#") ? "private" : /\bprotected\b/.test(line) ? "protected" : "public";
        methods.push({
          id: `${nodeId}#${methodMatch[1]}`,
          name: methodMatch[1],
          signature: `${methodMatch[1]}(${methodMatch[2].trim()})`,
          visibility: tsMethodVis,
          returnType: methodMatch[3]?.trim(),
          startLine: mStart,
          endLine: mEnd,
          diffStatus: "unchanged",
          summary: extractLeadingDocComment(lines, absIdx) || humanizeIdentifier(methodMatch[1]),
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
      ...describeNodePurpose({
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
  const baseFileName = path.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.[A-Za-z0-9]+$/, "");
  const moduleDisplayName = baseFileName === "index" ? `${path.posix.basename(path.posix.dirname(filePath.replace(/\\/g, "/")))}/index` : baseFileName;
  const moduleMethods = [];
  const moduleFields = [];
  const moduleNodeId = `${filePath}::${moduleDisplayName}`;
  const fnStartRegex = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:<[^>]*>)?\s*\(/;
  const arrowFnRegex = /^\s*(?:export\s+)?const\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*[^=]+)?=\s*(?:async\s*)?\(([^)]*)\)\s*(?::\s*[^=]+)?=>/;
  const exportedInterfaceRegex = /^\s*export\s+(?:interface|type)\s+([A-Za-z_][A-Za-z0-9_]*)/;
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
      const fnName = (fnStartMatch ?? arrowMatch)[1];
      let fnParams = "";
      let fnRet;
      let braceSearchIdx = i;
      if (fnStartMatch) {
        const openCol = line.indexOf("(", line.indexOf(fnName));
        const balanced = openCol >= 0 ? extractBalancedParenFromLines(lines, i, openCol) : null;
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
      const callsInternal = [];
      const callsExternal = [];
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
        summary: extractLeadingDocComment(lines, i) || humanizeIdentifier(fnName),
        codeSnippet: mBody.slice(0, 120).join("\n"),
        callsInternal,
        callsExternal,
        decisions: fnDecisions
      });
      i = Math.max(i, mEnd - 1);
    }
  }
  if (moduleMethods.length > 0 || nodes.length === 0 && moduleFields.length > 0) {
    const kind = inferNodeKind("module", moduleDisplayName, filePath);
    const layer = classifyLayer(filePath, moduleDisplayName, kind, content);
    if (moduleMethods.length === 0) {
      scanMethodCallsAndExternals(
        moduleNodeId,
        void 0,
        lines,
        1,
        importedSymbolMap,
        calls,
        externalCalls,
        [],
        []
      );
    }
    const uncoveredScriptLines = lines.map(
      (ln, idx) => coveredLines.has(idx + 1) ? "" : ln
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
      ...describeNodePurpose({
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
    const strippedWhole = stripCommentsAndLiterals(content);
    const nonBlankStatements = strippedWhole.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const isReExportBarrel = nonBlankStatements.length > 0 && nonBlankStatements.every(
      (l) => /^(?:export\s+(?:\*|type\b|\{)|import\s+(?:type\b|\{|\*|[A-Za-z_])|[A-Za-z0-9_,\s]+\s*\}\s*from\b)/.test(
        l
      )
    );
    const kind = inferNodeKind("module", moduleDisplayName, filePath);
    const layer = classifyLayer(filePath, moduleDisplayName, kind, content);
    const callsInternal = [];
    const callsExternal = [];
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
    const entryDecisions = isReExportBarrel ? [] : extractDecisionsFromBody(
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
      isBarrel: isReExportBarrel ? true : void 0,
      summary: isReExportBarrel ? `Re-exports public ${humanizeIdentifier(moduleDisplayName)} contracts and modules.` : `${humanizeIdentifier(moduleDisplayName)} entrypoint module`,
      codeSnippet: lines.slice(0, 140).join("\n"),
      implementsInterfaces: [],
      fields: [],
      methods: isReExportBarrel ? [] : [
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
function parsePythonFile(filePath, content) {
  const lines = content.split(/\r?\n/);
  const nodes = [];
  const imports = [];
  const calls = [];
  const externalCalls = [];
  for (const line of lines) {
    const imp = line.match(/^\s*(?:from\s+([A-Za-z0-9_.]+)\s+import|import\s+([A-Za-z0-9_.]+))/);
    if (imp) {
      imports.push(imp[1] ?? imp[2]);
    }
  }
  const findPythonBlockEnd = (startIdx, baseIndent) => {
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
  const moduleName = path.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.py$/, "");
  const moduleNodeId = `${filePath}::${moduleName}`;
  const moduleMethods = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const clsMatch = line.match(/^class\s+([A-Za-z_][A-Za-z0-9_]*)(?:\(([^)]*)\))?\s*:/);
    if (clsMatch) {
      const clsName = clsMatch[1];
      const bases = (clsMatch[2] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const endLine = findPythonBlockEnd(i, 0);
      const nodeId = `${filePath}::${clsName}`;
      const kind = inferNodeKind("class", clsName, filePath);
      const layer = classifyLayer(filePath, clsName, kind, content);
      const methods = [];
      const fields = [];
      const fieldMap = /* @__PURE__ */ new Map();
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
          const callsInternal = [];
          const callsExternal = [];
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
        ...describeNodePurpose({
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
      const callsInternal = [];
      const callsExternal = [];
      scanMethodCallsAndExternals(
        moduleNodeId,
        topDefMatch[1],
        mBody,
        mStart,
        /* @__PURE__ */ new Map(),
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
      ...describeNodePurpose({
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
function parseGenericFile(filePath, content) {
  const lines = content.split(/\r?\n/);
  const baseName = path.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.[A-Za-z0-9]+$/, "");
  const nodeId = `${filePath}::${baseName}`;
  const layer = classifyLayer(filePath, baseName, "module", content);
  const calls = [];
  const externalCalls = [];
  scanMethodCallsAndExternals(
    nodeId,
    baseName,
    lines,
    1,
    /* @__PURE__ */ new Map(),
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
function normalizeApiRoutePrefix(rawRoute) {
  const clean = rawRoute.trim().split("?")[0]?.replace(/\/+$/, "") ?? "";
  const m = clean.match(/^(\/api\/[A-Za-z0-9_-]+)/);
  return m ? m[1].toLowerCase() : null;
}
function extractHttpRoutesFromFile(filePath, lines) {
  if (/(?:^|\/)(?:demoData|__mocks__|fixtures?)(?:\.|\/)/i.test(filePath)) {
    return { clientPaths: [], serverRoutes: [] };
  }
  const clientSet = /* @__PURE__ */ new Set();
  const serverSet = /* @__PURE__ */ new Set();
  const clientRegex = /\b(?:fetch|requestJson|EventSource|axios\.(?:get|post|put|patch|delete))\s*(?:<[^>]*>)?\s*\(\s*[`"'](\/api\/[A-Za-z0-9/_-]+)/g;
  const serverRegex = /(?:pathname\s*===\s*|pathname\.startsWith\s*\(\s*|\b(?:app|router)\.(?:get|post|put|patch|delete)\s*\(\s*|\[Http(?:Get|Post|Put|Patch|Delete)\s*\(\s*)[`"'](\/api\/[A-Za-z0-9/_-]+)/g;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("#")) {
      continue;
    }
    let m;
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
function parseSourceFile(filePath, content) {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const lang = detectLanguage(normalizedPath);
  const res = lang === "csharp" ? parseCSharpFile(normalizedPath, content) : lang === "typescript" || lang === "javascript" ? parseTsJsFile(normalizedPath, content, lang) : lang === "python" ? parsePythonFile(normalizedPath, content) : parseGenericFile(normalizedPath, content);
  const allLines = content.split(/\r?\n/);
  const isMockOrDemoFile = /(?:^|\/)(?:demoData|__mocks__|fixtures?)(?:\.|\/)/i.test(
    normalizedPath
  );
  if (!isMockOrDemoFile && res.nodes.length > 0 && res.imports.length > 0) {
    const primaryNode = res.nodes[0];
    for (const impSpec of res.imports) {
      for (const pkgPat of IMPORT_PACKAGE_EXTERNAL_PATTERNS) {
        if (pkgPat.regex.test(impSpec) && !res.externalCalls.some((e) => e.externalCategory === pkgPat.category)) {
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
  const isBootstrapFile = !isMockOrDemoFile && (/\b(?:createRoot|hydrateRoot|ReactDOM\.render|createApp|bootstrapApplication)\s*\(/.test(
    strippedWholeContent
  ) || /\b(?:WebApplication\.CreateBuilder|Host\.CreateDefaultBuilder)\s*\(/.test(
    strippedWholeContent
  ) || /\bif\s+__name__\s*==\s*['"]__main__['"]/.test(content));
  const fileHeaderDoc = extractFileHeaderComment(allLines);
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
      node.triggerPhrase = trigger.phrase;
      node.triggerLabel = wordTriggerLabel(trigger.phrase, ENGLISH);
    }
    if (node.summarySource !== "doc") {
      const doc = findDocEvidenceForNode(node, fileHeaderDoc);
      if (doc) {
        node.summary = doc;
        node.summarySource = "doc";
      } else if (node.kind !== "external") {
        node.summary = describeStructuralPurpose({
          kind: node.kind,
          layer: node.layer,
          triggerKind: node.triggerKind,
          touchesExternalSystems: node.methods.some((m) => m.callsExternal.length > 0)
        });
        node.summarySource = "structural";
      }
    }
    node.role = describeStructuralRole({
      kind: node.kind,
      layer: node.layer,
      triggerKind: node.triggerKind,
      touchesExternalSystems: node.methods.some((m) => m.callsExternal.length > 0)
    });
  }
  return res;
}
function extractFileHeaderComment(lines) {
  const collected = [];
  let closeDelimiter = null;
  for (const raw of lines.slice(0, 40)) {
    const trimmed = raw.trim();
    if (closeDelimiter) {
      const end = trimmed.indexOf(closeDelimiter);
      if (end >= 0) {
        collected.push(trimmed.slice(0, end).replace(/^\*\s?/, ""));
        closeDelimiter = null;
        break;
      }
      collected.push(trimmed.replace(/^\*\s?/, ""));
      continue;
    }
    if (!trimmed) {
      if (collected.length > 0) break;
      continue;
    }
    if (trimmed.startsWith("#!") || /^["']use (?:strict|client)["'];?$/.test(trimmed)) {
      continue;
    }
    const blockOpen = trimmed.startsWith("/*") ? { open: trimmed.startsWith("/**") ? "/**" : "/*", close: "*/" } : trimmed.startsWith('"""') || trimmed.startsWith("'''") ? { open: trimmed.slice(0, 3), close: trimmed.slice(0, 3) } : null;
    if (blockOpen) {
      const body = trimmed.slice(blockOpen.open.length);
      const end = body.indexOf(blockOpen.close);
      if (end >= 0) {
        collected.push(body.slice(0, end));
        break;
      }
      collected.push(body);
      closeDelimiter = blockOpen.close;
      continue;
    }
    if (trimmed.startsWith("//") || trimmed.startsWith("#") && !trimmed.startsWith("#include")) {
      collected.push(trimmed.replace(/^\/\/\/?\s?/, "").replace(/^#\s?/, ""));
      continue;
    }
    break;
  }
  if (closeDelimiter) return "";
  return collected.map((l) => l.trim()).filter((l) => l && !l.startsWith("@")).join(" ").slice(0, 260);
}
function findDocEvidenceForNode(node, fileHeaderDoc) {
  const isFileLevelNode = node.kind === "module" || node.kind === "component" || node.startLine === 1;
  return isFileLevelNode ? cleanDocEvidence(fileHeaderDoc) : "";
}

// src/core/parse-worker.ts
function executeBatch(batch, progressEvery = 0) {
  const results = [];
  for (const item of batch) {
    results.push(parseSourceFile(item.filePath, item.content));
    if (progressEvery > 0 && results.length % progressEvery === 0 && results.length < batch.length) {
      parentPort?.postMessage({ parsed: results.length });
    }
  }
  return results;
}
var initialPayload = workerData;
if (initialPayload && Array.isArray(initialPayload.batch)) {
  const results = executeBatch(initialPayload.batch, initialPayload.progressEvery);
  parentPort?.postMessage(results);
} else if (parentPort) {
  parentPort.on("message", (payload) => {
    const batch = Array.isArray(payload?.batch) ? payload.batch : [];
    const results = executeBatch(batch);
    parentPort?.postMessage(results);
  });
}
