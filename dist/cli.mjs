#!/usr/bin/env node
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/i18n/translator.ts
function plural(forms) {
  return { kind: "plural", ...forms };
}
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
function interpolate(template, params, direction, locale) {
  if (!params) {
    return template;
  }
  return template.replace(PLACEHOLDER_PATTERN, (placeholder, name) => {
    const value = params[name];
    if (value === void 0) {
      return placeholder;
    }
    if (typeof value === "number") {
      return new Intl.NumberFormat(locale).format(value);
    }
    return direction === "rtl" ? isolateBidi(value) : value;
  });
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
var FIRST_STRONG_ISOLATE, POP_DIRECTIONAL_ISOLATE, PLACEHOLDER_PATTERN;
var init_translator = __esm({
  "src/i18n/translator.ts"() {
    "use strict";
    FIRST_STRONG_ISOLATE = "\u2068";
    POP_DIRECTIONAL_ISOLATE = "\u2069";
    PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
  }
});

// src/i18n/locales/en.ts
var en;
var init_en = __esm({
  "src/i18n/locales/en.ts"() {
    "use strict";
    init_translator();
    en = {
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
          chipTitle: "{target} \u2014 switch repository, branch, or pull request",
          switching: "Switching...",
          popoverLabel: "Switch Repository, Branch, or PR",
          inputPlaceholder: "Paste GitHub/ADO PR URL, branch, base...head...",
          load: "Load",
          previewHint: "{badge}: {detail}"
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
          working: "Working"
        },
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
      composer: {
        placeholders: {
          ask: {
            long: "Ask how any journey works, what changed, or where a rule lives\u2026",
            medium: "Ask how any journey works or what changed\u2026",
            short: "Ask about any journey\u2026",
            minimal: "Ask\u2026"
          },
          build: {
            long: "Describe a feature or architectural change for the AI agent to build\u2026",
            medium: "Describe a feature or change to build\u2026",
            short: "Describe a change\u2026",
            minimal: "Describe\u2026"
          },
          scopedAsk: {
            long: "Ask anything about this \u2014 how it works, what breaks if it changes\u2026",
            medium: "Ask anything about this\u2026",
            short: "Ask about this\u2026",
            minimal: "Ask\u2026"
          },
          scopedBuild: {
            long: "Describe how this should change for the agent to build\u2026",
            medium: "Describe how this should change\u2026",
            short: "Describe the change\u2026",
            minimal: "Describe\u2026"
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
          callsOutArrow: "\u2192",
          callsInArrow: "\u2190",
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
          localRepo: "Local Repo",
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
          concreteExample: "If `CheckoutController` calls `SqlLedgerRepository` directly instead of going through `OrderOrchestrator`, MoleCode flags it as a Violet Improvement Hotspot."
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
          removedBadge: "\u2212 Removed",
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
        runPlanned: plural({ one: "Run {count} Planned \u2192 PR", other: "Run {count} Planned \u2192 PR" }),
        whereYouAreLabel: "Where you are: {path}",
        whereYouAre: "Where you are",
        howToExplore: "How to explore",
        closePanel: "Close navigation panel",
        data: "Data",
        repositoryFallback: "Repository",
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
        peekShort: "Base",
        runPlannedShort: plural({ one: "Run {count} \u2192 PR", other: "Run {count} \u2192 PR" }),
        runPlannedHint: plural({
          one: "Run {count} planned change and open a PR",
          other: "Run {count} planned changes and open a PR"
        })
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
        common: {
          namesAndMore: plural({ one: "{names} and {count} more", other: "{names} and {count} more" }),
          namesAndOtherParts: plural({
            one: "{names} and {count} other part",
            other: "{names} and {count} other parts"
          })
        },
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
          modules: "Modules ({count})",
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
          structuralContext: "MoleCode structural context for {id} in {repo}.",
          question: "Question",
          synthesizedNote: "Synthesized directly from MoleCode static AST, DI call graph, and Git diff."
        }
      }
    };
  }
});

// src/i18n/locales/he.ts
var he;
var init_he = __esm({
  "src/i18n/locales/he.ts"() {
    "use strict";
    init_translator();
    he = {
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
          pinChange: "\u05D4\u05D5\u05E1\u05E4\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05DC\u05EA\u05D5\u05DB\u05E0\u05D9\u05EA \u05E0\u05DB\u05E9\u05DC\u05D4.",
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
          chipTitle: "{target} \u2014 \u05DE\u05E2\u05D1\u05E8 \u05DC-repo, \u05DC-branch \u05D0\u05D5 \u05DC-pull request \u05D0\u05D7\u05E8",
          switching: "\u05DE\u05D7\u05DC\u05D9\u05E4\u05D9\u05DD\u2026",
          popoverLabel: "\u05D4\u05D7\u05DC\u05E4\u05EA repo, branch \u05D0\u05D5 PR",
          inputPlaceholder: "\u05D4\u05D3\u05D1\u05E7\u05EA URL \u05E9\u05DC PR \u05DE-GitHub/ADO, branch \u05D0\u05D5 base...head",
          load: "\u05D8\u05E2\u05D9\u05E0\u05D4",
          previewHint: "{badge}: {detail}"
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
          working: "\u05DE\u05E7\u05D5\u05DE\u05D9"
        },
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
      composer: {
        placeholders: {
          ask: {
            long: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05D9\u05DA \u05D6\u05E8\u05D9\u05DE\u05D4 \u05E2\u05D5\u05D1\u05D3\u05EA, \u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4 \u05D0\u05D5 \u05D0\u05D9\u05E4\u05D4 \u05D9\u05D5\u05E9\u05D1 \u05DB\u05DC\u05DC\u2026",
            medium: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05D9\u05DA \u05D6\u05E8\u05D9\u05DE\u05D4 \u05E2\u05D5\u05D1\u05D3\u05EA \u05D0\u05D5 \u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4\u2026",
            short: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05DB\u05DC \u05D6\u05E8\u05D9\u05DE\u05D4\u2026",
            minimal: "\u05E9\u05D0\u05DC\u05D4\u2026"
          },
          build: {
            long: "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05E9\u05DC \u05E4\u05D9\u05E6\u05F3\u05E8 \u05D0\u05D5 \u05E9\u05D9\u05E0\u05D5\u05D9 \u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E0\u05D9 \u05E9\u05E1\u05D5\u05DB\u05DF \u05D4-AI \u05D9\u05D1\u05E0\u05D4\u2026",
            medium: "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05E9\u05DC \u05E4\u05D9\u05E6\u05F3\u05E8 \u05D0\u05D5 \u05E9\u05D9\u05E0\u05D5\u05D9 \u05DC\u05D1\u05E0\u05D9\u05D9\u05D4\u2026",
            short: "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u2026",
            minimal: "\u05EA\u05D9\u05D0\u05D5\u05E8\u2026"
          },
          scopedAsk: {
            long: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05DB\u05DC \u05D3\u05D1\u05E8 \u05E2\u05DC \u05D6\u05D4 \u2014 \u05D0\u05D9\u05DA \u05D6\u05D4 \u05E2\u05D5\u05D1\u05D3, \u05DE\u05D4 \u05D9\u05D9\u05E9\u05D1\u05E8 \u05D0\u05DD \u05D9\u05E9\u05EA\u05E0\u05D4\u2026",
            medium: "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05DB\u05DC \u05D3\u05D1\u05E8 \u05E2\u05DC \u05D6\u05D4\u2026",
            short: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05D6\u05D4\u2026",
            minimal: "\u05E9\u05D0\u05DC\u05D4\u2026"
          },
          scopedBuild: {
            long: "\u05D0\u05D9\u05DA \u05D6\u05D4 \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05E9\u05EA\u05E0\u05D5\u05EA? \u05D4\u05E1\u05D5\u05DB\u05DF \u05D9\u05D1\u05E0\u05D4 \u05D0\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u2026",
            medium: "\u05D0\u05D9\u05DA \u05D6\u05D4 \u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05E9\u05EA\u05E0\u05D5\u05EA\u2026",
            short: "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u2026",
            minimal: "\u05EA\u05D9\u05D0\u05D5\u05E8\u2026"
          }
        },
        modes: {
          ask: "\u05E9\u05D0\u05DC\u05D4",
          askTitle: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05E9\u05D0\u05DC\u05D4",
          build: "\u05D1\u05E0\u05D9\u05D9\u05D4",
          buildTitle: "\u05DC\u05EA\u05EA \u05DC\u05E1\u05D5\u05DB\u05DF \u05DC\u05D1\u05E0\u05D5\u05EA \u05E9\u05D9\u05E0\u05D5\u05D9"
        },
        buildTargets: {
          groupLabel: "\u05DE\u05D4 \u05D4\u05E1\u05D5\u05DB\u05DF \u05D9\u05E2\u05E9\u05D4 \u05E2\u05DD \u05D6\u05D4",
          pr: {
            label: "PR",
            submit: "\u05D1\u05E0\u05D9\u05D9\u05D4",
            tooltip: "\u05DC\u05D1\u05E0\u05D5\u05EA \u05D5\u05DC\u05E4\u05EA\u05D5\u05D7 pull request"
          },
          local: {
            label: "\u05DE\u05E7\u05D5\u05DE\u05D9",
            submit: "\u05D4\u05D7\u05DC\u05D4",
            tooltip: "\u05DC\u05D4\u05D7\u05D9\u05DC \u05E2\u05DC \u05D4\u05E7\u05D5\u05D3 \u05D4\u05DE\u05E7\u05D5\u05DE\u05D9"
          },
          queue: {
            label: "\u05EA\u05D5\u05E8",
            submit: "\u05D4\u05D5\u05E1\u05E4\u05D4 \u05DC\u05EA\u05D5\u05E8",
            tooltip: "\u05DC\u05D4\u05D5\u05E1\u05D9\u05E3 \u05DC\u05EA\u05D5\u05DB\u05E0\u05D9\u05EA \u05D5\u05DC\u05D1\u05E0\u05D5\u05EA \u05D0\u05D7\u05E8 \u05DB\u05DA"
          }
        },
        scope: {
          clear: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05E2\u05DC \u05DB\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u05D1\u05DE\u05E7\u05D5\u05DD \u05E2\u05DC \u05D4\u05E4\u05E8\u05D9\u05D8 \u05D4\u05D6\u05D4"
        },
        input: {
          askAboutScope: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC {label}",
          changeScope: "\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D1-{label}",
          askAboutSystem: "\u05E9\u05D0\u05DC\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA",
          describeChange: "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05E9\u05D9\u05E0\u05D5\u05D9"
        },
        submit: {
          thinking: "\u05D7\u05D5\u05E9\u05D1",
          thinkingProgress: "\u05D7\u05D5\u05E9\u05D1\u2026",
          building: "\u05D1\u05D5\u05E0\u05D4",
          buildingProgress: "\u05D1\u05D5\u05E0\u05D4\u2026"
        },
        answer: {
          dismiss: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05EA\u05E9\u05D5\u05D1\u05D4",
          via: "\u05D3\u05E8\u05DA {provider}",
          about: "\u05D1\u05E0\u05D5\u05E9\u05D0: {label}",
          focusedFlow: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D1\u05DE\u05D5\u05E7\u05D3: {title}",
          failed: "\u05DC\u05D0 \u05D4\u05E6\u05DC\u05D7\u05E0\u05D5 \u05DC\u05E2\u05E0\u05D5\u05EA \u05E2\u05DC \u05D4\u05E9\u05D0\u05DC\u05D4."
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
          suggestion: "\u05D4\u05E6\u05E2\u05D4"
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
        handoff: {
          title: "\u05D4\u05E2\u05D1\u05E8\u05D4",
          sentence: "\u05D4\u05DE\u05E7\u05D5\u05DD \u05E9\u05D1\u05D5 \u05D7\u05DC\u05E7 \u05D0\u05D7\u05D3 \u05DE\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05DC\u05D7\u05DC\u05E7 \u05D4\u05D1\u05D0."
        },
        card: {
          ariaLabel: "{kind}: {title}",
          close: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1"
        },
        sections: {
          calls: "\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA",
          callsOut: "\u05E7\u05D5\u05E8\u05D0 \u05D0\u05DC",
          callsIn: "\u05E0\u05E7\u05E8\u05D0 \u05E2\u05DC \u05D9\u05D3\u05D9",
          callsOutArrow: "\u2190",
          callsInArrow: "\u2192",
          whatChanged: "\u05DE\u05D4 \u05D4\u05E9\u05EA\u05E0\u05D4",
          why: "\u05DC\u05DE\u05D4",
          couldBeBetter: "\u05DE\u05D4 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05E4\u05E8"
        },
        actions: {
          diveIn: "\u05DC\u05E6\u05DC\u05D5\u05DC \u05E4\u05E0\u05D9\u05DE\u05D4",
          nothingDeeper: "\u05D0\u05D9\u05DF \u05DB\u05D0\u05DF \u05E8\u05DE\u05D4 \u05E2\u05DE\u05D5\u05E7\u05D4 \u05D9\u05D5\u05EA\u05E8",
          viewCode: "\u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05EA \u05D4\u05E7\u05D5\u05D3",
          noSourceFile: "\u05D0\u05D9\u05DF \u05E7\u05D5\u05D1\u05E5 \u05DE\u05E7\u05D5\u05E8 \u05DC\u05E4\u05E8\u05D9\u05D8 \u05D4\u05D6\u05D4",
          ask: "\u05DC\u05E9\u05D0\u05D5\u05DC \u05E2\u05DC \u05D6\u05D4",
          change: "\u05DC\u05E9\u05E0\u05D5\u05EA \u05D0\u05EA \u05D6\u05D4"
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
          localRepo: "repo \u05DE\u05E7\u05D5\u05DE\u05D9",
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
          titleRunning: "\u05D4\u05E1\u05D5\u05DB\u05DF \u05DE\u05D1\u05E6\u05E2 \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D1\u05D0\u05E8\u05DB\u05D9\u05D8\u05E7\u05D8\u05D5\u05E8\u05D4",
          titlePrReadyNumbered: "Pull Request #{number} \u05DE\u05D5\u05DB\u05DF",
          titlePrReady: "\u05D4-Pull Request \u05DE\u05D5\u05DB\u05DF",
          titleApplied: "\u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D4\u05D5\u05D7\u05DC\u05D5 \u05D1\u05D4\u05E6\u05DC\u05D7\u05D4",
          titleStopped: "\u05E8\u05D9\u05E6\u05EA \u05D4\u05E1\u05D5\u05DB\u05DF \u05E0\u05E2\u05E6\u05E8\u05D4",
          viewingPrDiff: "\u05D4-diff \u05D4\u05D7\u05D9 \u05E9\u05DC \u05D4-PR \u05DE\u05D5\u05E6\u05D2 \u05D1\u05D2\u05E8\u05E3",
          viewPrDiff: "\u05D4\u05E6\u05D2\u05EA \u05D4-diff \u05E9\u05DC \u05D4-PR \u05D1\u05D2\u05E8\u05E3",
          prOpenedNumbered: "PR #{number} \u05E0\u05E4\u05EA\u05D7",
          prOpened: "\u05D4-PR \u05E0\u05E4\u05EA\u05D7",
          logs: "\u05DC\u05D5\u05D2\u05D9\u05DD ({count})",
          dismissAria: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05E9\u05DC \u05D4\u05E1\u05D5\u05DB\u05DF"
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
          concreteExample: "\u05D0\u05DD `CheckoutController` \u05E7\u05D5\u05E8\u05D0 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DC-`SqlLedgerRepository` \u05D1\u05DE\u05E7\u05D5\u05DD \u05DC\u05E2\u05D1\u05D5\u05E8 \u05D3\u05E8\u05DA `OrderOrchestrator`, MoleCode \u05DE\u05E1\u05DE\u05DF \u05D0\u05EA \u05D6\u05D4 \u05DB\u05E0\u05E7\u05D5\u05D3\u05D4 \u05D7\u05DE\u05D4 \u05DC\u05E9\u05D9\u05E4\u05D5\u05E8 (\u05D1\u05E1\u05D2\u05D5\u05DC)."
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
          },
          coverage: {
            count: plural({ one: "{count} \u05DC\u05DC\u05D0 \u05D6\u05E8\u05D9\u05DE\u05D4", other: "{count} \u05DC\u05DC\u05D0 \u05D6\u05E8\u05D9\u05DE\u05D4" }),
            title: "\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD \u05E9\u05D0\u05E3 \u05D6\u05E8\u05D9\u05DE\u05D4 \u05DC\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC\u05D9\u05D4\u05DD"
          }
        },
        diveInto: "\u05E6\u05DC\u05D9\u05DC\u05D4 \u05D0\u05DC {name}",
        diveIn: "\u05E6\u05DC\u05D9\u05DC\u05D4 \u05E4\u05E0\u05D9\u05DE\u05D4",
        hintZoomInToEnter: "\u05DE\u05DE\u05E9\u05D9\u05DB\u05D9\u05DD \u05DC\u05D4\u05D2\u05D3\u05D9\u05DC \u05DB\u05D3\u05D9 \u05DC\u05D4\u05D9\u05DB\u05E0\u05E1 \u05D0\u05DC {name}",
        hintZoomOutToGoUp: "\u05DE\u05DE\u05E9\u05D9\u05DB\u05D9\u05DD \u05DC\u05D4\u05E7\u05D8\u05D9\u05DF \u05DB\u05D3\u05D9 \u05DC\u05E2\u05DC\u05D5\u05EA \u05E9\u05DB\u05D1\u05D4",
        relations: {
          calls: "\u05E0\u05E7\u05E8\u05D0\u05EA \u05DE\u05DB\u05D0\u05DF",
          calledBy: "\u05E7\u05D5\u05E8\u05D0\u05EA \u05DC\u05DB\u05D0\u05DF",
          beside: "\u05E9\u05DB\u05E0\u05D4"
        },
        flyTo: "\u05DE\u05E2\u05D1\u05E8 \u05D0\u05DC {name}",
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
            coverage: "\u05E7\u05D5\u05D3 \u05DE\u05EA"
          },
          addedBadge: "+ \u05E0\u05D5\u05E1\u05E3",
          removedBadge: "\u2212 \u05D4\u05D5\u05E1\u05E8",
          what: "\u05DE\u05D4",
          why: "\u05DC\u05DE\u05D4",
          moreItems: "\u05D5\u05E2\u05D5\u05D3 {count}"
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
          step2: "{lead} \u05DC\u05D7\u05D9\u05E6\u05D4 \u05DB\u05E4\u05D5\u05DC\u05D4 \u05E2\u05DC \u05E9\u05DB\u05D1\u05D4, \u05D0\u05D5 \u05D4\u05D2\u05D3\u05DC\u05D4 \u05DC\u05EA\u05D5\u05DB\u05D4.",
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
        agentRunning: "\u05D4-agent \u05E2\u05D5\u05D1\u05D3\u2026",
        runPlanned: plural({
          one: "\u05DC\u05D4\u05E8\u05D9\u05E5 \u05E9\u05D9\u05E0\u05D5\u05D9 \u05DE\u05EA\u05D5\u05DB\u05E0\u05DF \u05D0\u05D7\u05D3 \u2190 PR",
          other: "\u05DC\u05D4\u05E8\u05D9\u05E5 {count} \u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD \u2190 PR"
        }),
        whereYouAreLabel: "\u05D4\u05DE\u05D9\u05E7\u05D5\u05DD \u05E9\u05DC\u05DA: {path}",
        whereYouAre: "\u05D4\u05DE\u05D9\u05E7\u05D5\u05DD \u05E9\u05DC\u05DA",
        howToExplore: "\u05D0\u05D9\u05DA \u05DC\u05E0\u05D5\u05D5\u05D8",
        closePanel: "\u05E1\u05D2\u05D9\u05E8\u05EA \u05D7\u05DC\u05D5\u05E0\u05D9\u05EA \u05D4\u05E0\u05D9\u05D5\u05D5\u05D8",
        data: "\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD",
        repositoryFallback: "\u05D4\u05E8\u05D9\u05E4\u05D5",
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
        peekShort: "\u05D1\u05E1\u05D9\u05E1",
        runPlannedShort: plural({ one: "\u05D4\u05E8\u05E6\u05D4 \u2190 PR", other: "\u05D4\u05E8\u05E6\u05EA {count} \u2190 PR" }),
        runPlannedHint: plural({
          one: "\u05D4\u05E8\u05E6\u05EA \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05DE\u05EA\u05D5\u05DB\u05E0\u05DF \u05D5\u05E4\u05EA\u05D9\u05D7\u05EA PR",
          other: "\u05D4\u05E8\u05E6\u05EA {count} \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9\u05D9\u05DD \u05D4\u05DE\u05EA\u05D5\u05DB\u05E0\u05E0\u05D9\u05DD \u05D5\u05E4\u05EA\u05D9\u05D7\u05EA PR"
        })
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
        common: {
          namesAndMore: plural({ one: "{names} \u05D5\u05E2\u05D5\u05D3 \u05D0\u05D7\u05D3", other: "{names} \u05D5\u05E2\u05D5\u05D3 {count}" }),
          namesAndOtherParts: plural({
            one: "{names} \u05D5\u05E8\u05DB\u05D9\u05D1 \u05E0\u05D5\u05E1\u05E3",
            two: "{names} \u05D5\u05E2\u05D5\u05D3 \u05E9\u05E0\u05D9 \u05E8\u05DB\u05D9\u05D1\u05D9\u05DD",
            other: "{names} \u05D5\u05E2\u05D5\u05D3 {count} \u05E8\u05DB\u05D9\u05D1\u05D9\u05DD"
          })
        },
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
          usesIts: "\u05E0\u05E2\u05D6\u05E8\u05EA \u05D1\u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC\u05D4: {terms}.",
          toolingName: "\u05DB\u05DC\u05D9 \u05E2\u05D6\u05E8",
          toolingPurpose: "\u05E7\u05D1\u05E6\u05D9 \u05E2\u05D6\u05E8 \u05DE\u05D7\u05D5\u05E5 \u05DC\u05DE\u05D5\u05E6\u05E8, \u05E9\u05D0\u05E3 \u05D7\u05DC\u05E7 \u05D1\u05D5 \u05DC\u05D0 \u05EA\u05DC\u05D5\u05D9 \u05D1\u05D4\u05DD: {files}.",
          integrationsName: "\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D5\u05EA",
          integrationsNameWithKinds: "\u05D0\u05D9\u05E0\u05D8\u05D2\u05E8\u05E6\u05D9\u05D5\u05EA ({kinds})",
          uiName: "\u05DE\u05DE\u05E9\u05E7 {name}",
          userInterfaceName: "\u05DE\u05DE\u05E9\u05E7 \u05D4\u05DE\u05E9\u05EA\u05DE\u05E9",
          accessName: "\u05D2\u05D9\u05E9\u05D4 \u05D0\u05DC {systems}",
          sharedPartsName: "\u05D7\u05DC\u05E7\u05D9\u05DD \u05DE\u05E9\u05D5\u05EA\u05E4\u05D9\u05DD",
          integrations: "\u05DE\u05D0\u05E4\u05E9\u05E8\u05EA \u05DC\u05E2\u05D1\u05D5\u05D3 \u05E2\u05DD {repo} \u05D3\u05E8\u05DA {audiences}.",
          drawsTopic: "\u05DE\u05E6\u05D9\u05D2\u05D4 \u05E2\u05DC \u05D4\u05DE\u05E1\u05DA: {terms}.",
          drawsScreen: "\u05DE\u05E6\u05D9\u05D2\u05D4 \u05D0\u05EA \u05DE\u05D4 \u05E9\u05E8\u05D5\u05D0\u05D9\u05DD \u05E2\u05DC \u05D4\u05DE\u05E1\u05DA.",
          talks: "\u05DE\u05EA\u05E7\u05E9\u05E8\u05EA \u05E2\u05DD {systems} \u05E2\u05D1\u05D5\u05E8 \u05E9\u05D0\u05E8 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC {repo}.",
          talksAbout: "\u05DE\u05EA\u05E7\u05E9\u05E8\u05EA \u05E2\u05DD {systems} \u05DC\u05E6\u05D5\u05E8\u05DA \u05E2\u05D1\u05D5\u05D3\u05D4 \u05E2\u05DD: {terms}.",
          handles: "\u05D0\u05D7\u05E8\u05D0\u05D9\u05EA \u05E2\u05DC: {terms}.",
          holdsCode: "\u05DE\u05DB\u05D9\u05DC\u05D4 \u05E7\u05D5\u05D3: {word}.",
          supports: "\u05EA\u05D5\u05DE\u05DB\u05EA \u05D1\u05E9\u05D0\u05E8 \u05D4\u05D7\u05DC\u05E7\u05D9\u05DD \u05E9\u05DC {repo}."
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
            gitInspection: "\u05E7\u05E8\u05D9\u05D0\u05EA \u05D0\u05D5\u05D1\u05D9\u05D9\u05E7\u05D8\u05D9\u05DD \u05D5-diff \u05DE-Git \u05D1\u05DC\u05D9 \u05DC\u05E9\u05E0\u05D5\u05EA \u05D3\u05D1\u05E8",
            stemProcessing: "\u05E2\u05D9\u05D1\u05D5\u05D3 {stem}"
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
            removed: "{title} \u05D4\u05D9\u05D4 \u05D7\u05DC\u05E7 \u05DE\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05D4\u05D6\u05D5; \u05D4\u05E9\u05D9\u05E0\u05D5\u05D9 \u05D4\u05D6\u05D4 \u05DE\u05E1\u05D9\u05E8 \u05D0\u05D5\u05EA\u05D5.",
            startsAndMovesOn: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05D0\u05DF \u05D5\u05DE\u05DE\u05E9\u05D9\u05DB\u05D4 \u05D0\u05DC {callees}.",
            endsReaching: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05DE\u05E1\u05EA\u05D9\u05D9\u05DE\u05EA \u05DB\u05D0\u05DF, \u05DB\u05E9\u05D4\u05D9\u05D0 \u05DE\u05D2\u05D9\u05E2\u05D4 \u05D0\u05DC {systems}.",
            startsHere: "\u05D4\u05D6\u05E8\u05D9\u05DE\u05D4 \u05DE\u05EA\u05D7\u05D9\u05DC\u05D4 \u05DB\u05D0\u05DF.",
            handsWorkTo: "\u05DE\u05DB\u05D0\u05DF \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4 \u05E2\u05D5\u05D1\u05E8\u05EA \u05D0\u05DC {callees}.",
            usedByAndCalls: "\u05DE\u05E9\u05DE\u05E9 \u05D0\u05EA {callers} \u05D5\u05E0\u05E2\u05D6\u05E8 \u05D1-{callees}.",
            usedBy: "\u05DE\u05E9\u05DE\u05E9 \u05D0\u05EA {callers}.",
            callsOn: "\u05E0\u05E2\u05D6\u05E8 \u05D1-{callees}.",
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
          modules: "\u05DE\u05D5\u05D3\u05D5\u05DC\u05D9\u05DD ({count})",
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
          structuralContext: "\u05D4\u05D4\u05E7\u05E9\u05E8 \u05D4\u05DE\u05D1\u05E0\u05D9 \u05E9\u05DC {id} \u05D1-{repo}, \u05DC\u05E4\u05D9 MoleCode.",
          question: "\u05D4\u05E9\u05D0\u05DC\u05D4",
          synthesizedNote: "\u05E0\u05D1\u05E0\u05D4 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA \u05DE\u05D4\u05E0\u05D9\u05EA\u05D5\u05D7 \u05D4\u05E1\u05D8\u05D8\u05D9 \u05E9\u05DC MoleCode: \u05D4-AST, \u05D2\u05E8\u05E3 \u05D4\u05E7\u05E8\u05D9\u05D0\u05D5\u05EA \u05D5\u05D4-DI, \u05D5\u05D4-diff \u05D1-Git."
        }
      }
    };
  }
});

// src/i18n/languages.ts
function isLanguageCode(value) {
  return typeof value === "string" && Object.hasOwn(LANGUAGES, value);
}
function isLanguagePreference(value) {
  return value === "auto" || isLanguageCode(value);
}
function getLanguage(code) {
  return LANGUAGES[code];
}
function matchLanguage(locale) {
  if (!locale) {
    return void 0;
  }
  const primarySubtag = locale.trim().toLowerCase().split(/[-_.@]/)[0];
  return LANGUAGE_CODES.find(
    (code) => code === primarySubtag || LANGUAGES[code].aliases.includes(primarySubtag)
  );
}
function detectLanguage(locales) {
  for (const locale of locales) {
    const match = matchLanguage(locale);
    if (match) {
      return match;
    }
  }
  return DEFAULT_LANGUAGE;
}
function resolveLanguage(preference, systemLocales2) {
  if (preference && preference !== "auto") {
    return preference;
  }
  return detectLanguage(systemLocales2);
}
function isWrittenIn(text, code) {
  const script = LANGUAGES[code].script;
  let pattern = scriptPatterns.get(script);
  if (!pattern) {
    pattern = new RegExp(`^\\p{Script=${script}}`, "u");
    scriptPatterns.set(script, pattern);
  }
  const words = text.match(WORD_PATTERN) ?? [];
  if (words.length === 0) return false;
  const inScript = words.filter((word) => pattern.test(word)).length;
  return inScript * 2 >= words.length;
}
var LANGUAGES, DEFAULT_LANGUAGE, LANGUAGE_CODES, WORD_PATTERN, scriptPatterns;
var init_languages = __esm({
  "src/i18n/languages.ts"() {
    "use strict";
    init_en();
    init_he();
    LANGUAGES = {
      en: {
        englishName: "English",
        nativeName: "English",
        locale: "en-US",
        dir: "ltr",
        script: "Latin",
        aliases: [],
        catalog: en
      },
      he: {
        englishName: "Hebrew",
        nativeName: "\u05E2\u05D1\u05E8\u05D9\u05EA",
        locale: "he-IL",
        dir: "rtl",
        script: "Hebrew",
        aliases: ["iw"],
        catalog: he
      }
    };
    DEFAULT_LANGUAGE = "en";
    LANGUAGE_CODES = Object.keys(LANGUAGES);
    WORD_PATTERN = new RegExp("\\p{L}+", "gu");
    scriptPatterns = /* @__PURE__ */ new Map();
  }
});

// src/providers/settings-store.ts
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
function getSettingsRevision() {
  return settingsRevision;
}
function createDefaultSettings() {
  return {
    ai: {
      understandingProvider: "auto",
      agentProvider: "auto",
      openai: {
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4.1"
      },
      ollama: {
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "qwen2.5-coder:latest"
      },
      anthropic: {
        baseUrl: "https://api.anthropic.com",
        model: "claude-sonnet-4-5"
      },
      gemini: {
        model: "gemini-2.5-pro"
      },
      customCli: {
        name: "",
        promptCommand: "",
        agentCommand: ""
      }
    },
    forges: {
      disconnectedProviders: {
        github: false,
        azdo: false
      },
      createPrAsDraft: false,
      branchPrefix: "molecode/",
      enableAzureDevOpsMcp: true
    },
    preferences: {
      language: "auto",
      theme: "dark",
      autoRefreshWatcher: true
    }
  };
}
function resolveHomeDirectory(options) {
  const env = options?.env ?? process.env;
  if (options?.homeDir) {
    return options.homeDir;
  }
  if (env.MOLECODE_HOME && env.MOLECODE_HOME.trim().length > 0) {
    return env.MOLECODE_HOME.trim();
  }
  return os.homedir();
}
function getSettingsFilePath(options) {
  const env = options?.env ?? process.env;
  if (options?.settingsPath) {
    return options.settingsPath;
  }
  if (env.MOLECODE_SETTINGS_PATH && env.MOLECODE_SETTINGS_PATH.trim().length > 0) {
    return env.MOLECODE_SETTINGS_PATH.trim();
  }
  const homeDir = resolveHomeDirectory(options);
  return path.join(homeDir, ".molecode", "settings.json");
}
function resolveSecretUpdate(incoming, existing) {
  if (incoming === void 0 || incoming === MASKED_SECRET) {
    return existing;
  }
  if (incoming === null) {
    return void 0;
  }
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : void 0;
}
function resolveOptionalString(incoming, existing) {
  if (incoming === void 0) {
    return existing;
  }
  if (incoming === null) {
    return void 0;
  }
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : void 0;
}
function normalizeProvider(value, fallback) {
  if (typeof value === "string" && VALID_AI_PROVIDERS.has(value)) {
    return value;
  }
  return fallback;
}
function normalizeDisconnectedProviders(incoming, existing) {
  if (incoming === null) {
    return { github: false, azdo: false };
  }
  const baseGithub = Boolean(existing?.github);
  const baseAzdo = Boolean(existing?.azdo);
  if (!incoming || typeof incoming !== "object") {
    return { github: baseGithub, azdo: baseAzdo };
  }
  const github = typeof incoming.github === "boolean" ? incoming.github : incoming.github === null ? false : baseGithub;
  const azdo = typeof incoming.azdo === "boolean" ? incoming.azdo : incoming.azdo === null ? false : baseAzdo;
  return { github, azdo };
}
function mergeSettings(current, partial) {
  if (!partial) {
    return structuredClone(current);
  }
  const ai = partial.ai ?? {};
  const forges = partial.forges ?? {};
  const preferences = partial.preferences ?? {};
  const language = isLanguagePreference(preferences.language) ? preferences.language : current.preferences.language;
  const theme = typeof preferences.theme === "string" && VALID_THEMES.has(preferences.theme) ? preferences.theme : current.preferences.theme;
  const openaiApiKey = resolveSecretUpdate(
    ai.openai?.apiKey,
    current.ai.openai.apiKey
  );
  const anthropicApiKey = resolveSecretUpdate(
    ai.anthropic?.apiKey,
    current.ai.anthropic.apiKey
  );
  const geminiApiKey = resolveSecretUpdate(
    ai.gemini?.apiKey,
    current.ai.gemini.apiKey
  );
  const geminiBaseUrl = resolveOptionalString(
    ai.gemini?.baseUrl,
    current.ai.gemini.baseUrl
  );
  const copilotModel = resolveOptionalString(
    ai.copilotModel,
    current.ai.copilotModel
  );
  const claudeModel = resolveOptionalString(
    ai.claudeModel,
    current.ai.claudeModel
  );
  const forgesRecord = forges;
  const githubToken = resolveSecretUpdate(
    forges.githubToken,
    current.forges.githubToken
  );
  const githubEnterpriseHostInput = forges.githubEnterpriseHost !== void 0 ? forges.githubEnterpriseHost : forgesRecord.githubHost;
  const githubEnterpriseHost = resolveOptionalString(
    githubEnterpriseHostInput,
    current.forges.githubEnterpriseHost
  );
  const azureDevOpsPat = resolveSecretUpdate(
    forges.azureDevOpsPat,
    current.forges.azureDevOpsPat
  );
  const azureDevOpsOrgInput = forges.azureDevOpsDefaultOrgUrl !== void 0 ? forges.azureDevOpsDefaultOrgUrl : forgesRecord.azureDevOpsOrgUrl;
  const azureDevOpsDefaultOrgUrl = resolveOptionalString(
    azureDevOpsOrgInput,
    current.forges.azureDevOpsDefaultOrgUrl
  );
  const disconnectedProviders = normalizeDisconnectedProviders(
    forges.disconnectedProviders,
    current.forges.disconnectedProviders
  );
  return {
    ai: {
      understandingProvider: normalizeProvider(
        ai.understandingProvider,
        current.ai.understandingProvider
      ),
      agentProvider: normalizeProvider(
        ai.agentProvider,
        current.ai.agentProvider
      ),
      ...copilotModel ? { copilotModel } : {},
      ...claudeModel ? { claudeModel } : {},
      openai: {
        baseUrl: typeof ai.openai?.baseUrl === "string" && ai.openai.baseUrl.trim().length > 0 ? ai.openai.baseUrl.trim() : current.ai.openai.baseUrl,
        ...openaiApiKey ? { apiKey: openaiApiKey } : {},
        model: typeof ai.openai?.model === "string" && ai.openai.model.trim().length > 0 ? ai.openai.model.trim() : current.ai.openai.model
      },
      ollama: {
        baseUrl: typeof ai.ollama?.baseUrl === "string" && ai.ollama.baseUrl.trim().length > 0 ? ai.ollama.baseUrl.trim() : current.ai.ollama.baseUrl,
        model: typeof ai.ollama?.model === "string" && ai.ollama.model.trim().length > 0 ? ai.ollama.model.trim() : current.ai.ollama.model
      },
      anthropic: {
        baseUrl: typeof ai.anthropic?.baseUrl === "string" && ai.anthropic.baseUrl.trim().length > 0 ? ai.anthropic.baseUrl.trim() : current.ai.anthropic.baseUrl,
        ...anthropicApiKey ? { apiKey: anthropicApiKey } : {},
        model: typeof ai.anthropic?.model === "string" && ai.anthropic.model.trim().length > 0 ? ai.anthropic.model.trim() : current.ai.anthropic.model
      },
      gemini: {
        ...geminiApiKey ? { apiKey: geminiApiKey } : {},
        ...geminiBaseUrl ? { baseUrl: geminiBaseUrl } : {},
        model: typeof ai.gemini?.model === "string" && ai.gemini.model.trim().length > 0 ? ai.gemini.model.trim() : current.ai.gemini.model
      },
      customCli: {
        name: typeof ai.customCli?.name === "string" ? ai.customCli.name.trim() : current.ai.customCli.name,
        promptCommand: typeof ai.customCli?.promptCommand === "string" ? ai.customCli.promptCommand.trim() : current.ai.customCli.promptCommand,
        agentCommand: typeof ai.customCli?.agentCommand === "string" ? ai.customCli.agentCommand.trim() : current.ai.customCli.agentCommand
      }
    },
    forges: {
      ...githubToken ? { githubToken } : {},
      ...githubEnterpriseHost ? { githubEnterpriseHost } : {},
      ...azureDevOpsPat ? { azureDevOpsPat } : {},
      ...azureDevOpsDefaultOrgUrl ? { azureDevOpsDefaultOrgUrl } : {},
      disconnectedProviders,
      createPrAsDraft: typeof forges.createPrAsDraft === "boolean" ? forges.createPrAsDraft : current.forges.createPrAsDraft,
      branchPrefix: typeof forges.branchPrefix === "string" && forges.branchPrefix.trim().length > 0 ? forges.branchPrefix.trim() : current.forges.branchPrefix,
      enableAzureDevOpsMcp: typeof forges.enableAzureDevOpsMcp === "boolean" ? forges.enableAzureDevOpsMcp : current.forges.enableAzureDevOpsMcp
    },
    preferences: {
      language,
      theme,
      autoRefreshWatcher: typeof preferences.autoRefreshWatcher === "boolean" ? preferences.autoRefreshWatcher : current.preferences.autoRefreshWatcher
    }
  };
}
function loadSettings(options) {
  const defaults = createDefaultSettings();
  const filePath = getSettingsFilePath(options);
  if (!fs.existsSync(filePath)) {
    return defaults;
  }
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return mergeSettings(defaults, parsed);
  } catch {
    return defaults;
  }
}
function saveSettings(partial, options) {
  const platform = options?.platform ?? process.platform;
  const filePath = getSettingsFilePath(options);
  const dirPath = path.dirname(filePath);
  const current = loadSettings(options);
  const next = mergeSettings(current, partial);
  fs.mkdirSync(dirPath, { recursive: true, mode: 448 });
  if (platform !== "win32") {
    try {
      fs.chmodSync(dirPath, 448);
    } catch {
    }
  }
  const tempFilePath = path.join(
    dirPath,
    `.settings.${process.pid}.${Date.now()}.${crypto.randomUUID()}.tmp`
  );
  const serialized = `${JSON.stringify(next, null, 2)}
`;
  try {
    fs.writeFileSync(tempFilePath, serialized, { encoding: "utf8", mode: 384 });
    if (platform !== "win32") {
      fs.chmodSync(tempFilePath, 384);
    }
    let lastRenameErr;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fs.renameSync(tempFilePath, filePath);
        lastRenameErr = void 0;
        break;
      } catch (renameErr) {
        lastRenameErr = renameErr;
        const code = renameErr instanceof Error && "code" in renameErr ? renameErr.code : void 0;
        if (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY") {
          throw renameErr;
        }
      }
    }
    if (lastRenameErr) {
      throw lastRenameErr;
    }
    if (platform !== "win32") {
      fs.chmodSync(filePath, 384);
    }
  } catch (error) {
    if (fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
      }
    }
    throw error;
  }
  settingsRevision += 1;
  return next;
}
function resolveExecutableInPath(binaryName, options) {
  const env = options?.env ?? process.env;
  const platform = options?.platform ?? process.platform;
  const rawPath = env.PATH ?? env.Path ?? env.path ?? "";
  if (!rawPath) {
    return void 0;
  }
  const pathDelimiter = platform === "win32" ? ";" : ":";
  const pathDirs = rawPath.split(pathDelimiter).map((entry) => entry.trim().replace(/^"(.*)"$/, "$1")).filter((entry) => entry.length > 0);
  const extensions = [];
  if (platform === "win32") {
    const rawPathExt = env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD;.PS1";
    const parsedExts = rawPathExt.split(";").map((ext) => ext.trim()).filter((ext) => ext.length > 0);
    const lowerBinary = binaryName.toLowerCase();
    const alreadyHasKnownExt = parsedExts.some(
      (ext) => lowerBinary.endsWith(ext.toLowerCase())
    );
    if (alreadyHasKnownExt) {
      extensions.push("");
    } else {
      for (const ext of parsedExts) {
        extensions.push(ext.toLowerCase(), ext.toUpperCase());
      }
      extensions.push("");
    }
  } else {
    extensions.push("");
  }
  const uniqueExtensions = Array.from(new Set(extensions));
  for (const dir of pathDirs) {
    for (const ext of uniqueExtensions) {
      const candidate = path.join(dir, `${binaryName}${ext}`);
      try {
        const stat = fs.statSync(candidate);
        if (!stat.isFile()) {
          continue;
        }
        if (platform !== "win32") {
          fs.accessSync(candidate, fs.constants.X_OK);
        }
        return candidate;
      } catch {
        continue;
      }
    }
  }
  return void 0;
}
var MASKED_SECRET, VALID_AI_PROVIDERS, VALID_THEMES, settingsRevision;
var init_settings_store = __esm({
  "src/providers/settings-store.ts"() {
    "use strict";
    init_languages();
    MASKED_SECRET = "********";
    VALID_AI_PROVIDERS = /* @__PURE__ */ new Set([
      "auto",
      "copilot",
      "claude",
      "codex",
      "gemini-cli",
      "cursor",
      "aider",
      "openai",
      "anthropic",
      "gemini",
      "ollama",
      "custom-cli"
    ]);
    VALID_THEMES = /* @__PURE__ */ new Set(["system", "dark", "light"]);
    settingsRevision = 0;
  }
});

// src/providers/agent-clis.ts
function isAgentCliKind(kind) {
  return Object.prototype.hasOwnProperty.call(AGENT_CLI_SPECS, kind);
}
function isAgentCliInstalled(kind, env = process.env) {
  return Boolean(resolveExecutableInPath(AGENT_CLI_SPECS[kind].binary, { env }));
}
function buildAgentCliInvocation(kind, mode, prompt, promptFilePath) {
  switch (kind) {
    case "codex":
      return {
        args: [
          "exec",
          "--sandbox",
          mode === "agent" ? "workspace-write" : "read-only",
          "-c",
          "approval_policy=never",
          "--skip-git-repo-check",
          "-"
        ],
        stdinText: prompt
      };
    case "gemini-cli":
      return {
        args: [
          "-p",
          GEMINI_STDIN_DIRECTIVE,
          "--skip-trust",
          ...mode === "agent" ? ["--approval-mode", "yolo"] : []
        ],
        stdinText: prompt
      };
    case "cursor":
      return {
        args: [
          "-p",
          "--trust",
          "--output-format",
          "text",
          ...mode === "agent" ? ["--force"] : ["--mode", "ask"],
          prompt
        ]
      };
    case "aider":
      if (mode === "ask") {
        throw new Error("Aider only makes changes; choose another provider to answer questions.");
      }
      if (!promptFilePath) {
        throw new Error("Aider reads its task from a file; promptFilePath is required.");
      }
      return {
        args: [
          "--message-file",
          promptFilePath,
          "--yes-always",
          "--no-auto-commits",
          "--no-gitignore",
          "--no-check-update",
          "--no-pretty"
        ]
      };
  }
}
var AGENT_CLI_SPECS, AGENT_CLI_KINDS, GEMINI_STDIN_DIRECTIVE;
var init_agent_clis = __esm({
  "src/providers/agent-clis.ts"() {
    "use strict";
    init_settings_store();
    AGENT_CLI_SPECS = {
      codex: { label: "OpenAI Codex CLI", binary: "codex", canAnswer: true },
      "gemini-cli": { label: "Gemini CLI", binary: "gemini", canAnswer: true },
      // The installer also adds a generic `agent` alias; only the unambiguous name is trusted.
      cursor: { label: "Cursor Agent CLI", binary: "cursor-agent", canAnswer: true },
      aider: { label: "Aider", binary: "aider", canAnswer: false }
    };
    AGENT_CLI_KINDS = Object.keys(AGENT_CLI_SPECS);
    GEMINI_STDIN_DIRECTIVE = "Do exactly what the input above asks.";
  }
});

// src/providers/ai-provider.ts
import { spawn } from "node:child_process";
import * as crypto2 from "node:crypto";
import * as fs4 from "node:fs";
import * as os3 from "node:os";
import * as path4 from "node:path";
function tokenizeCommandTemplate(command) {
  const tokens = [];
  let current = "";
  let inQuotes = null;
  let tokenStarted = false;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (inQuotes === "'") {
      if (ch === "'") {
        inQuotes = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (inQuotes === '"') {
      if (ch === "\\") {
        const next = command[i + 1];
        if (next === '"' || next === "\\") {
          current += next;
          i += 1;
          continue;
        }
      }
      if (ch === '"') {
        inQuotes = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuotes = ch;
      tokenStarted = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (tokenStarted) {
        tokens.push(current);
        current = "";
        tokenStarted = false;
      }
      continue;
    }
    current += ch;
    tokenStarted = true;
  }
  if (inQuotes !== null) {
    throw new Error(`Unterminated quote in custom CLI command: ${command}`);
  }
  if (tokenStarted) {
    tokens.push(current);
  }
  return tokens;
}
function escapeWinCmdArgument(arg) {
  const cleanArg = arg.replace(/\0/g, "");
  let escaped = cleanArg.replace(/(\\*)"/g, '$1$1\\"');
  escaped = escaped.replace(/(\\*)$/, "$1$1");
  escaped = `"${escaped}"`;
  return escaped.replace(/[()%!^"<>&|]/g, "^$&");
}
async function runSafeSubprocess(executable, args, options) {
  const env = { ...process.env, ...options?.env };
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const isBareName = !executable.includes("/") && !executable.includes("\\");
  const resolvedExecutable = isBareName ? resolveExecutableInPath(executable, { env }) ?? executable : executable;
  let spawnFile = resolvedExecutable;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolvedExecutable)) {
    const comSpec = env.ComSpec ?? env.COMSPEC ?? "cmd.exe";
    const quotedParts = [
      escapeWinCmdArgument(resolvedExecutable),
      ...args.map((arg) => escapeWinCmdArgument(arg))
    ];
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${quotedParts.join(" ")}"`];
    windowsVerbatimArguments = true;
  }
  return new Promise((resolve2, reject) => {
    const child = spawn(spawnFile, spawnArgs, {
      cwd: options?.cwd,
      env,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments,
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    let stdoutRemainder = "";
    let stderrRemainder = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(
          new Error(
            `Command "${executable}" timed out after ${timeoutMs}ms.`
          )
        );
      }
    }, timeoutMs);
    const flushLines = (chunkStr, isStderr) => {
      if (!options?.onLine) {
        return;
      }
      const combined = (isStderr ? stderrRemainder : stdoutRemainder) + chunkStr;
      const parts = combined.split(/\r?\n/);
      const remainder = parts.pop() ?? "";
      if (isStderr) {
        stderrRemainder = remainder;
      } else {
        stdoutRemainder = remainder;
      }
      for (const line of parts) {
        if (line.trim().length > 0) {
          options.onLine(line);
        }
      }
    };
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stdout += text;
      flushLines(text, false);
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderr += text;
      flushLines(text, true);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (settled) {
        return;
      }
      settled = true;
      if (options?.onLine) {
        if (stdoutRemainder.trim().length > 0) {
          options.onLine(stdoutRemainder);
        }
        if (stderrRemainder.trim().length > 0) {
          options.onLine(stderrRemainder);
        }
      }
      resolve2({
        stdout,
        stderr,
        exitCode: code ?? 1
      });
    });
    child.stdin.on("error", () => {
    });
    if (options?.stdinText !== void 0) {
      child.stdin.write(options.stdinText, "utf8");
    }
    child.stdin.end();
  });
}
function normalizeBaseUrl(url) {
  return url.trim().replace(/\/+$/, "");
}
function resolveOpenAiApiKey(settings, env = process.env) {
  return settings.ai.openai.apiKey?.trim() || env.OPENAI_API_KEY?.trim() || void 0;
}
function resolveAnthropicApiKey(settings, env = process.env) {
  return settings.ai.anthropic.apiKey?.trim() || env.ANTHROPIC_API_KEY?.trim() || void 0;
}
function resolveGeminiApiKey(settings, env = process.env) {
  return settings.ai.gemini.apiKey?.trim() || env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim() || void 0;
}
function buildAutoCandidates(settings, mode, env = process.env) {
  const candidates = [];
  const pushUnique = (kind) => {
    if (!candidates.includes(kind)) {
      candidates.push(kind);
    }
  };
  const hasCopilot = Boolean(resolveExecutableInPath("copilot", { env }));
  const hasClaude = Boolean(resolveExecutableInPath("claude", { env }));
  const installedAgentClis = AGENT_CLI_KINDS.filter((kind) => isAgentCliInstalled(kind, env));
  const hasOpenAiKey = Boolean(resolveOpenAiApiKey(settings, env));
  const hasAnthropicKey = Boolean(resolveAnthropicApiKey(settings, env));
  const hasGeminiKey = Boolean(resolveGeminiApiKey(settings, env));
  const hasCustomPrompt = settings.ai.customCli.promptCommand.trim().length > 0;
  const hasCustomAgent = settings.ai.customCli.agentCommand.trim().length > 0 || hasCustomPrompt;
  if (mode === "agent") {
    if (hasCopilot) {
      pushUnique("copilot");
    }
    if (hasClaude) {
      pushUnique("claude");
    }
    installedAgentClis.forEach(pushUnique);
    if (hasCustomAgent) {
      pushUnique("custom-cli");
    }
    if (hasOpenAiKey) {
      pushUnique("openai");
    }
    if (hasAnthropicKey) {
      pushUnique("anthropic");
    }
    if (hasGeminiKey) {
      pushUnique("gemini");
    }
    pushUnique("ollama");
    return candidates;
  }
  if (hasOpenAiKey) {
    pushUnique("openai");
  }
  if (hasAnthropicKey) {
    pushUnique("anthropic");
  }
  if (hasGeminiKey) {
    pushUnique("gemini");
  }
  if (hasCopilot) {
    pushUnique("copilot");
  }
  if (hasClaude) {
    pushUnique("claude");
  }
  installedAgentClis.filter((kind) => AGENT_CLI_SPECS[kind].canAnswer).forEach(pushUnique);
  if (hasCustomPrompt) {
    pushUnique("custom-cli");
  }
  pushUnique("ollama");
  return candidates;
}
async function completeWithOpenAiCompatible(providerKind, prompt, settings, options) {
  const config = providerKind === "openai" ? settings.ai.openai : settings.ai.ollama;
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
  const env = options?.env ?? process.env;
  const apiKey = providerKind === "openai" ? resolveOpenAiApiKey(settings, env) : void 0;
  if (providerKind === "openai" && !apiKey && baseUrl.includes("api.openai.com")) {
    throw new Error(
      "OpenAI API key is not configured in MoleCode settings or OPENAI_API_KEY."
    );
  }
  const messages = [];
  if (options?.systemPrompt) {
    messages.push({ role: "system", content: options.systemPrompt });
  }
  messages.push({ role: "user", content: prompt });
  const headers = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  const body = {
    model: config.model,
    messages
  };
  if (options?.jsonMode) {
    body.response_format = { type: "json_object" };
  }
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(
      `${providerKind} HTTP ${response.status}: ${rawBody.slice(0, 400)}`
    );
  }
  const parsed = JSON.parse(rawBody);
  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error(`${providerKind} response did not include message content.`);
  }
  return content.trim();
}
async function completeWithAnthropic(prompt, settings, options) {
  const env = options?.env ?? process.env;
  const apiKey = resolveAnthropicApiKey(settings, env);
  if (!apiKey) {
    throw new Error(
      "Anthropic API key is not configured in MoleCode settings or ANTHROPIC_API_KEY."
    );
  }
  const baseUrl = normalizeBaseUrl(settings.ai.anthropic.baseUrl);
  const endpoint = baseUrl.endsWith("/v1") ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`;
  let systemPrompt = options?.systemPrompt ?? "";
  if (options?.jsonMode) {
    const jsonInstruction = "Respond strictly with a single valid JSON object and no surrounding markdown fences or commentary.";
    systemPrompt = systemPrompt ? `${systemPrompt}

${jsonInstruction}` : jsonInstruction;
  }
  const body = {
    model: settings.ai.anthropic.model,
    max_tokens: 8192,
    messages: [{ role: "user", content: prompt }]
  };
  if (systemPrompt) {
    body.system = systemPrompt;
  }
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(
      `anthropic HTTP ${response.status}: ${rawBody.slice(0, 400)}`
    );
  }
  const parsed = JSON.parse(rawBody);
  const text = (parsed.content ?? []).filter((block) => block.type === "text" || typeof block.text === "string").map((block) => block.text ?? "").join("").trim();
  if (!text) {
    throw new Error("Anthropic response did not contain any text blocks.");
  }
  return text;
}
async function completeWithGemini(prompt, settings, options) {
  const env = options?.env ?? process.env;
  const apiKey = resolveGeminiApiKey(settings, env);
  if (!apiKey) {
    throw new Error(
      "Gemini API key is not configured in MoleCode settings or GEMINI_API_KEY."
    );
  }
  const rawBaseUrl = settings.ai.gemini.baseUrl?.trim() || env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com";
  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  const model = settings.ai.gemini.model || "gemini-2.5-pro";
  const endpoint = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }]
      }
    ]
  };
  if (options?.systemPrompt) {
    body.systemInstruction = {
      parts: [{ text: options.systemPrompt }]
    };
  }
  if (options?.jsonMode) {
    body.generationConfig = {
      responseMimeType: "application/json"
    };
  }
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const rawBody = await response.text();
  if (!response.ok) {
    throw new Error(`gemini HTTP ${response.status}: ${rawBody.slice(0, 400)}`);
  }
  const parsed = JSON.parse(rawBody);
  const text = (parsed.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("").trim();
  if (!text) {
    throw new Error("Gemini response did not contain candidate text.");
  }
  return text;
}
function combinePromptsForCli(prompt, options) {
  const parts = [];
  if (options?.systemPrompt) {
    parts.push(options.systemPrompt);
  }
  if (options?.jsonMode) {
    parts.push(
      "IMPORTANT: Output ONLY a single valid JSON object without markdown code fences or extra prose."
    );
  }
  parts.push(prompt);
  return parts.join("\n\n");
}
async function executeCustomCliTemplate(commandTemplate, fullPrompt, options) {
  const trimmedTemplate = commandTemplate.trim();
  if (!trimmedTemplate) {
    throw new Error("Custom CLI command is not configured.");
  }
  const rawTokens = tokenizeCommandTemplate(trimmedTemplate);
  if (rawTokens.length === 0) {
    throw new Error("Custom CLI command resolved to zero tokens.");
  }
  const usesPromptToken = rawTokens.some((tok) => tok.includes("{prompt}"));
  const usesPromptFile = rawTokens.some((tok) => tok.includes("{promptFile}"));
  let tempPromptFilePath;
  if (usesPromptFile) {
    tempPromptFilePath = path4.join(
      os3.tmpdir(),
      `molecode-prompt-${process.pid}-${crypto2.randomUUID()}.txt`
    );
    fs4.writeFileSync(tempPromptFilePath, fullPrompt, {
      encoding: "utf8",
      mode: 384
    });
  }
  try {
    const resolvedTokens = rawTokens.map((tok) => {
      let updated = tok;
      if (usesPromptToken) {
        updated = updated.replaceAll("{prompt}", fullPrompt);
      }
      if (usesPromptFile && tempPromptFilePath) {
        updated = updated.replaceAll("{promptFile}", tempPromptFilePath);
      }
      return updated;
    });
    const [executable, ...args] = resolvedTokens;
    const stdinText = !usesPromptToken && !usesPromptFile ? fullPrompt : void 0;
    const result = await runSafeSubprocess(executable, args, {
      cwd: options?.cwd,
      stdinText,
      timeoutMs: options?.timeoutMs,
      onLine: options?.onLine,
      env: options?.env
    });
    if (result.exitCode !== 0) {
      throw new Error(
        `Custom CLI exited with code ${result.exitCode}: ${(result.stderr || result.stdout).trim().slice(0, 400)}`
      );
    }
    return result.stdout.trim();
  } finally {
    if (tempPromptFilePath && fs4.existsSync(tempPromptFilePath)) {
      try {
        fs4.unlinkSync(tempPromptFilePath);
      } catch {
      }
    }
  }
}
function reflowLongLines(text) {
  return text.split("\n").map((line) => line.length <= MAX_PROMPT_FILE_LINE_CHARS ? line : breakOutsideStrings(line)).join("\n");
}
function breakOutsideStrings(line) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of line) {
    out += ch;
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === ",") {
      out += "\n";
    }
  }
  return out;
}
async function withCliSafePrompt(executable, fullPrompt, env, run) {
  const resolved = resolveExecutableInPath(executable, { env: { ...process.env, ...env } }) ?? "";
  const runsThroughShellShim = process.platform === "win32" && /\.(cmd|bat)$/i.test(resolved);
  const maxInline = runsThroughShellShim && /\n/.test(fullPrompt) ? 0 : MAX_INLINE_CLI_PROMPT_CHARS;
  if (fullPrompt.length <= maxInline) {
    return run(fullPrompt);
  }
  const promptFile = path4.join(
    os3.tmpdir(),
    `molecode-prompt-${crypto2.randomBytes(6).toString("hex")}.md`
  );
  fs4.writeFileSync(promptFile, reflowLongLines(fullPrompt), "utf8");
  try {
    return await run(
      `Your complete task is written in the file ${promptFile}. Read that whole file and follow its instructions exactly. Reply only with what it asks for.`
    );
  } finally {
    try {
      fs4.unlinkSync(promptFile);
    } catch {
    }
  }
}
function listAiderFiles(dir) {
  if (!dir || !fs4.existsSync(dir)) {
    return [];
  }
  return fs4.readdirSync(dir).filter((name) => name.startsWith(".aider"));
}
async function runAgentCli(kind, mode, prompt, options) {
  const spec = AGENT_CLI_SPECS[kind];
  const run = async (cliPrompt, promptFilePath) => {
    const invocation = buildAgentCliInvocation(kind, mode, cliPrompt, promptFilePath);
    const res = await runSafeSubprocess(spec.binary, invocation.args, {
      cwd: options.cwd,
      stdinText: invocation.stdinText,
      timeoutMs: options.timeoutMs,
      onLine: options.onLine,
      env: options.env
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `${spec.label} exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return res.stdout.trim();
  };
  if (kind === "aider") {
    const promptFile = path4.join(
      os3.tmpdir(),
      `molecode-task-${crypto2.randomBytes(6).toString("hex")}.md`
    );
    fs4.writeFileSync(promptFile, prompt, { encoding: "utf8", mode: 384 });
    const aiderFilesBefore = new Set(listAiderFiles(options.cwd));
    try {
      return await run(prompt, promptFile);
    } finally {
      fs4.rmSync(promptFile, { force: true });
      for (const name of listAiderFiles(options.cwd)) {
        if (!aiderFilesBefore.has(name)) {
          fs4.rmSync(path4.join(options.cwd, name), { recursive: true, force: true });
        }
      }
    }
  }
  if (kind === "cursor") {
    return withCliSafePrompt(spec.binary, prompt, options.env, (cliPrompt) => run(cliPrompt));
  }
  return run(prompt);
}
async function completeWithSingleProvider(provider, prompt, settings, options) {
  if (isAgentCliKind(provider)) {
    return runAgentCli(provider, "ask", combinePromptsForCli(prompt, options), {
      cwd: options?.cwd,
      timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
      env: options?.env
    });
  }
  switch (provider) {
    case "openai":
    case "ollama":
      return completeWithOpenAiCompatible(provider, prompt, settings, options);
    case "anthropic":
      return completeWithAnthropic(prompt, settings, options);
    case "gemini":
      return completeWithGemini(prompt, settings, options);
    case "copilot": {
      const fullPrompt = combinePromptsForCli(prompt, options);
      return withCliSafePrompt("copilot", fullPrompt, options?.env, async (cliPrompt) => {
        const args = ["-p", cliPrompt, "--silent"];
        if (settings.ai.copilotModel) {
          args.push("--model", settings.ai.copilotModel);
        }
        const res = await runSafeSubprocess("copilot", args, {
          cwd: options?.cwd,
          timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
          env: options?.env
        });
        if (res.exitCode !== 0) {
          throw new Error(
            `copilot CLI exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
          );
        }
        return res.stdout.trim();
      });
    }
    case "claude": {
      const fullPrompt = combinePromptsForCli(prompt, options);
      const args = ["-p", fullPrompt];
      if (settings.ai.claudeModel) {
        args.push("--model", settings.ai.claudeModel);
      }
      const res = await runSafeSubprocess("claude", args, {
        cwd: options?.cwd,
        timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
        env: options?.env
      });
      if (res.exitCode !== 0) {
        throw new Error(
          `claude CLI exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
        );
      }
      return res.stdout.trim();
    }
    case "custom-cli": {
      const fullPrompt = combinePromptsForCli(prompt, options);
      return executeCustomCliTemplate(
        settings.ai.customCli.promptCommand,
        fullPrompt,
        {
          cwd: options?.cwd,
          timeoutMs: options?.timeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
          env: options?.env
        }
      );
    }
  }
}
async function completePrompt(prompt, options) {
  const settings = options?.settings ?? loadSettings();
  const configured = options?.providerOverride ?? settings.ai.understandingProvider ?? "auto";
  if (configured !== "auto") {
    const text = await completeWithSingleProvider(
      configured,
      prompt,
      settings,
      options
    );
    return { text, providerUsed: configured };
  }
  const candidates = buildAutoCandidates(
    settings,
    "understanding",
    options?.env
  );
  const errors = [];
  for (const candidate of candidates) {
    try {
      const text = await completeWithSingleProvider(
        candidate,
        prompt,
        settings,
        options
      );
      return { text, providerUsed: candidate };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      errors.push(`${candidate}: ${msg}`);
    }
  }
  throw new Error(
    `All auto AI providers failed. Attempted: ${errors.join(" | ")}`
  );
}
function extractAzureDevOpsOrgSlug(orgOrUrl) {
  const trimmed = orgOrUrl.trim();
  if (!trimmed) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const vsMatch = /^([^.]+)\.visualstudio\.com$/i.exec(parsed.hostname);
      if (vsMatch?.[1]) {
        return vsMatch[1];
      }
      const firstSeg = parsed.pathname.split("/").map((seg) => seg.trim()).filter((seg) => seg.length > 0)[0];
      return firstSeg ? decodeURIComponent(firstSeg) : "";
    } catch {
      return trimmed;
    }
  }
  return trimmed.replace(/^\/+|\/+$/g, "");
}
function buildCopilotWorktreeArgs(params) {
  const args = ["-p", params.prompt, "--allow-all-tools"];
  if (params.settings.ai.copilotModel) {
    args.push("--model", params.settings.ai.copilotModel);
  }
  const rawOrg = params.azureDevOpsOrg ?? params.settings.forges.azureDevOpsDefaultOrgUrl;
  const orgSlug = rawOrg ? extractAzureDevOpsOrgSlug(rawOrg) : "";
  if (orgSlug && params.settings.forges.enableAzureDevOpsMcp) {
    const mcpConfig = JSON.stringify({
      mcpServers: {
        "azure-devops": {
          command: "npx",
          args: ["-y", "@azure-devops/mcp", orgSlug]
        }
      }
    });
    args.push("--additional-mcp-config", mcpConfig);
  }
  return args;
}
function resolveSafeWorktreePath(worktreePath, candidateFilePath) {
  if (!candidateFilePath || candidateFilePath.includes("\0")) {
    throw new Error("Invalid filePath in edit plan: empty or contains null byte.");
  }
  const trimmed = candidateFilePath.trim();
  if (trimmed.length === 0 || trimmed.startsWith("/") || trimmed.startsWith("\\") || /^[a-zA-Z]:/.test(trimmed)) {
    throw new Error(
      `Unsafe absolute or drive-prefixed path rejected: "${candidateFilePath}"`
    );
  }
  const normalizedSlashes = trimmed.replace(/\\/g, "/");
  const rawSegments = normalizedSlashes.split("/");
  const cleanSegments = [];
  for (const seg of rawSegments) {
    if (seg === "" || seg === ".") {
      continue;
    }
    if (seg === "..") {
      throw new Error(
        `Path traversal ("..") rejected for worktree edit: "${candidateFilePath}"`
      );
    }
    cleanSegments.push(seg);
  }
  if (cleanSegments.length === 0) {
    throw new Error(`Edit filePath resolves to worktree root: "${candidateFilePath}"`);
  }
  if (cleanSegments[0].toLowerCase() === ".git") {
    throw new Error(
      `Refusing to modify .git metadata inside worktree: "${candidateFilePath}"`
    );
  }
  const realWorktreeRoot = fs4.realpathSync(worktreePath);
  const resolvedTarget = path4.resolve(realWorktreeRoot, ...cleanSegments);
  const relativeFromRoot = path4.relative(realWorktreeRoot, resolvedTarget);
  if (!relativeFromRoot || relativeFromRoot.startsWith("..") || path4.isAbsolute(relativeFromRoot)) {
    throw new Error(
      `Resolved path escapes worktree boundary: "${candidateFilePath}"`
    );
  }
  let probePath = resolvedTarget;
  while (!fs4.existsSync(probePath)) {
    const parent = path4.dirname(probePath);
    if (parent === probePath) {
      break;
    }
    probePath = parent;
  }
  if (fs4.existsSync(probePath)) {
    const realAncestor = fs4.realpathSync(probePath);
    const ancestorRel = path4.relative(realWorktreeRoot, realAncestor);
    if (ancestorRel.startsWith("..") || path4.isAbsolute(ancestorRel)) {
      throw new Error(
        `Symlink escape outside worktree rejected: "${candidateFilePath}"`
      );
    }
  }
  try {
    const stat = fs4.lstatSync(resolvedTarget);
    if (stat.isSymbolicLink()) {
      const realLinkTarget = fs4.realpathSync(resolvedTarget);
      const linkRel = path4.relative(realWorktreeRoot, realLinkTarget);
      if (linkRel.startsWith("..") || path4.isAbsolute(linkRel)) {
        throw new Error(
          `Target symlink points outside worktree: "${candidateFilePath}"`
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
    } else {
      throw err;
    }
  }
  return resolvedTarget;
}
function parseStructuredEditPlan(rawOutput) {
  const trimmed = rawOutput.trim();
  const candidates = [trimmed];
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) {
    candidates.push(fenceMatch[1].trim());
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }
  let parsed;
  let parsedOk = false;
  for (const candidate of candidates) {
    try {
      parsed = JSON.parse(candidate);
      parsedOk = true;
      break;
    } catch {
      continue;
    }
  }
  if (!parsedOk || !parsed || typeof parsed !== "object") {
    throw new Error(
      `Model did not return a valid JSON edit plan: ${trimmed.slice(0, 300)}`
    );
  }
  const record = parsed;
  if (!Array.isArray(record.edits)) {
    throw new Error("Structured edit plan JSON is missing an 'edits' array.");
  }
  const summary = typeof record.summary === "string" && record.summary.trim().length > 0 ? record.summary.trim() : `Applied ${record.edits.length} file edit(s).`;
  const edits = record.edits.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Edit #${idx} is not an object.`);
    }
    const rawEdit = item;
    if (typeof rawEdit.filePath !== "string") {
      throw new Error(`Edit #${idx} is missing a string 'filePath'.`);
    }
    if (rawEdit.operation !== "modify" && rawEdit.operation !== "create" && rawEdit.operation !== "delete") {
      throw new Error(
        `Edit #${idx} has unsupported operation "${String(rawEdit.operation)}".`
      );
    }
    return {
      filePath: rawEdit.filePath,
      operation: rawEdit.operation,
      ...typeof rawEdit.search === "string" ? { search: rawEdit.search } : {},
      ...typeof rawEdit.replace === "string" ? { replace: rawEdit.replace } : {},
      ...typeof rawEdit.fullContent === "string" ? { fullContent: rawEdit.fullContent } : {}
    };
  });
  return { summary, edits };
}
function replaceSubstringLiterally(content, search, replacement) {
  if (search.length === 0) {
    throw new Error("Modify edit 'search' string cannot be empty.");
  }
  const directIdx = content.indexOf(search);
  if (directIdx !== -1) {
    return content.slice(0, directIdx) + replacement + content.slice(directIdx + search.length);
  }
  const usesCrlf = content.includes("\r\n");
  if (usesCrlf && !search.includes("\r\n") && search.includes("\n")) {
    const crlfSearch = search.replace(/\n/g, "\r\n");
    const crlfIdx = content.indexOf(crlfSearch);
    if (crlfIdx !== -1) {
      const crlfReplacement = replacement.includes("\r\n") ? replacement : replacement.replace(/\n/g, "\r\n");
      return content.slice(0, crlfIdx) + crlfReplacement + content.slice(crlfIdx + crlfSearch.length);
    }
  }
  throw new Error(
    `Could not find 'search' snippet in target file (${JSON.stringify(search.slice(0, 80))}).`
  );
}
function applyStructuredEditPlan(worktreePath, plan, onLog) {
  const virtualFiles = /* @__PURE__ */ new Map();
  const stagedActions = [];
  for (const edit of plan.edits) {
    const resolvedPath = resolveSafeWorktreePath(worktreePath, edit.filePath);
    const readCurrent = () => {
      if (virtualFiles.has(resolvedPath)) {
        const cached = virtualFiles.get(resolvedPath);
        return cached === null ? void 0 : cached;
      }
      if (!fs4.existsSync(resolvedPath)) {
        return void 0;
      }
      return fs4.readFileSync(resolvedPath, "utf8");
    };
    if (edit.operation === "create") {
      const content = edit.fullContent ?? edit.replace ?? "";
      virtualFiles.set(resolvedPath, content);
      stagedActions.push({
        kind: "write",
        resolvedPath,
        relPath: edit.filePath,
        op: "create",
        content
      });
    } else if (edit.operation === "modify") {
      const existing = readCurrent();
      if (existing === void 0) {
        throw new Error(
          `Cannot modify non-existent file "${edit.filePath}" inside worktree.`
        );
      }
      let updated;
      if (typeof edit.search === "string") {
        updated = replaceSubstringLiterally(
          existing,
          edit.search,
          edit.replace ?? ""
        );
      } else if (typeof edit.fullContent === "string") {
        updated = edit.fullContent;
      } else {
        throw new Error(
          `Modify edit for "${edit.filePath}" must provide either 'search'/'replace' or 'fullContent'.`
        );
      }
      virtualFiles.set(resolvedPath, updated);
      stagedActions.push({
        kind: "write",
        resolvedPath,
        relPath: edit.filePath,
        op: "modify",
        content: updated
      });
    } else if (edit.operation === "delete") {
      virtualFiles.set(resolvedPath, null);
      stagedActions.push({
        kind: "delete",
        resolvedPath,
        relPath: edit.filePath
      });
    }
  }
  for (const action of stagedActions) {
    if (action.kind === "write") {
      fs4.mkdirSync(path4.dirname(action.resolvedPath), { recursive: true });
      fs4.writeFileSync(action.resolvedPath, action.content, "utf8");
      onLog?.(`[${action.op}] ${action.relPath}`);
    } else if (fs4.existsSync(action.resolvedPath)) {
      fs4.unlinkSync(action.resolvedPath);
      onLog?.(`[delete] ${action.relPath}`);
    }
  }
}
function collectWorktreeContext(worktreePath, prompt) {
  const realRoot = fs4.realpathSync(worktreePath);
  const allRelativeFiles = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs4.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (IGNORED_WORKTREE_DIRS.has(entry.name)) {
        continue;
      }
      const fullPath = path4.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path4.extname(entry.name).toLowerCase();
        if (BINARY_EXTENSIONS.has(ext)) {
          continue;
        }
        const rel = path4.relative(realRoot, fullPath).replace(/\\/g, "/");
        allRelativeFiles.push(rel);
      }
    }
  };
  walk(realRoot);
  allRelativeFiles.sort();
  const lowerPrompt = prompt.toLowerCase();
  const promptTokens = Array.from(
    new Set(
      lowerPrompt.split(/[^a-z0-9_./-]+/).filter((tok) => tok.length >= 3)
    )
  );
  const scoredFiles = allRelativeFiles.map((relPath) => {
    const lowerPath = relPath.toLowerCase();
    const baseName = path4.posix.basename(lowerPath);
    let score = 0;
    if (lowerPrompt.includes(lowerPath)) {
      score += 100;
    } else if (lowerPrompt.includes(baseName)) {
      score += 50;
    }
    for (const tok of promptTokens) {
      if (lowerPath.includes(tok)) {
        score += 10;
      }
    }
    return { relPath, score };
  }).sort((a, b) => b.score - a.score || a.relPath.localeCompare(b.relPath));
  let totalBytes = 0;
  const fileSections = [];
  for (const { relPath } of scoredFiles) {
    if (totalBytes >= MAX_WORKTREE_CONTEXT_BYTES) {
      break;
    }
    const absPath = path4.join(realRoot, ...relPath.split("/"));
    let buf;
    try {
      buf = fs4.readFileSync(absPath);
    } catch {
      continue;
    }
    if (buf.subarray(0, 512).includes(0)) {
      continue;
    }
    const truncated = buf.byteLength > MAX_SINGLE_FILE_BYTES ? `${buf.subarray(0, MAX_SINGLE_FILE_BYTES).toString("utf8")}
/* ... truncated ... */` : buf.toString("utf8");
    const section = `--- FILE: ${relPath} ---
${truncated}`;
    const sectionBytes = Buffer.byteLength(section, "utf8");
    if (totalBytes + sectionBytes > MAX_WORKTREE_CONTEXT_BYTES && fileSections.length > 0) {
      break;
    }
    fileSections.push(section);
    totalBytes += sectionBytes;
  }
  return [
    `Workspace file tree (${allRelativeFiles.length} files):`,
    allRelativeFiles.map((f) => `- ${f}`).join("\n") || "(empty worktree)",
    "",
    "Relevant file contents:",
    fileSections.join("\n\n") || "(no existing text files)"
  ].join("\n");
}
async function executeWithSingleAgentProvider(provider, params, settings) {
  const { worktreePath, prompt, onLog } = params;
  const timeoutMs = params.timeoutMs ?? DEFAULT_AGENT_TIMEOUT_MS;
  if (!fs4.existsSync(worktreePath) || !fs4.statSync(worktreePath).isDirectory()) {
    throw new Error(`Worktree path does not exist or is not a directory: ${worktreePath}`);
  }
  if (provider === "copilot") {
    const args = buildCopilotWorktreeArgs({
      prompt,
      settings,
      azureDevOpsOrg: params.azureDevOpsOrg
    });
    const extraEnv = { ...params.env };
    if (settings.forges.azureDevOpsPat) {
      extraEnv.AZURE_DEVOPS_EXT_PAT = settings.forges.azureDevOpsPat;
    }
    onLog?.(`Running GitHub Copilot CLI agent in ${worktreePath}...`);
    const res = await runSafeSubprocess("copilot", args, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: extraEnv
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `copilot agent exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return {
      providerUsed: "copilot",
      summary: res.stdout.trim() || "Completed changes via GitHub Copilot CLI."
    };
  }
  if (provider === "claude") {
    const args = ["-p", prompt, "--dangerously-skip-permissions"];
    if (settings.ai.claudeModel) {
      args.push("--model", settings.ai.claudeModel);
    }
    onLog?.(`Running Claude Code CLI agent in ${worktreePath}...`);
    const res = await runSafeSubprocess("claude", args, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: params.env
    });
    if (res.exitCode !== 0) {
      throw new Error(
        `claude agent exited with code ${res.exitCode}: ${(res.stderr || res.stdout).trim().slice(0, 400)}`
      );
    }
    return {
      providerUsed: "claude",
      summary: res.stdout.trim() || "Completed changes via Claude Code CLI."
    };
  }
  if (isAgentCliKind(provider)) {
    const label = AGENT_CLI_SPECS[provider].label;
    onLog?.(`Running ${label} agent in ${worktreePath}...`);
    const output = await runAgentCli(provider, "agent", prompt, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: params.env
    });
    return {
      providerUsed: provider,
      summary: output || `Completed changes via ${label}.`
    };
  }
  if (provider === "custom-cli") {
    const cmdTemplate = settings.ai.customCli.agentCommand.trim() || settings.ai.customCli.promptCommand.trim();
    onLog?.(
      `Running custom CLI agent (${settings.ai.customCli.name || "custom-cli"}) in ${worktreePath}...`
    );
    const output = await executeCustomCliTemplate(cmdTemplate, prompt, {
      cwd: worktreePath,
      timeoutMs,
      onLine: onLog,
      env: params.env
    });
    return {
      providerUsed: "custom-cli",
      summary: output || "Completed changes via custom CLI agent."
    };
  }
  onLog?.(`Gathering worktree context for ${provider} structured file editor...`);
  const contextText = collectWorktreeContext(worktreePath, prompt);
  const systemPrompt = [
    "You are MoleCode's deterministic coding agent.",
    "Inspect the provided workspace files and produce a precise file edit plan as a strict JSON object with the exact schema:",
    '{ "summary": "concise summary of changes", "edits": [ { "filePath": "relative/path/inside/worktree.ts", "operation": "modify" | "create" | "delete", "search": "exact substring to replace (for modify)", "replace": "replacement substring (for modify)", "fullContent": "complete file contents (for create, or full-file modify)" } ] }',
    "Rules:",
    "1. Every filePath MUST be a relative path inside the workspace. Never use '..' or absolute paths.",
    "2. For 'modify', prefer exact 'search' and 'replace' snippets copied verbatim from the current file.",
    "3. Output ONLY valid JSON."
  ].join("\n");
  const fullUserPrompt = `${contextText}

--- TASK ---
${prompt}`;
  onLog?.(`Requesting structured edit plan from ${provider}...`);
  const completion = await completePrompt(fullUserPrompt, {
    systemPrompt,
    cwd: worktreePath,
    jsonMode: true,
    timeoutMs,
    settings,
    providerOverride: provider,
    env: params.env
  });
  const plan = parseStructuredEditPlan(completion.text);
  applyStructuredEditPlan(worktreePath, plan, onLog);
  return {
    providerUsed: provider,
    summary: plan.summary
  };
}
async function executeCodeChangesInWorktree(params) {
  const settings = params.settings ?? loadSettings();
  const configured = params.providerOverride ?? settings.ai.agentProvider ?? "auto";
  if (configured !== "auto") {
    return executeWithSingleAgentProvider(configured, params, settings);
  }
  const candidates = buildAutoCandidates(settings, "agent", params.env);
  const errors = [];
  for (const candidate of candidates) {
    try {
      return await executeWithSingleAgentProvider(candidate, params, settings);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      errors.push(`${candidate}: ${msg}`);
    }
  }
  throw new Error(
    `All auto agent providers failed. Attempted: ${errors.join(" | ")}`
  );
}
async function probeChangeOnlyCli(kind) {
  const spec = AGENT_CLI_SPECS[kind];
  const res = await runSafeSubprocess(spec.binary, ["--version"], {
    timeoutMs: CONNECTION_TEST_TIMEOUT_MS
  });
  if (res.exitCode !== 0) {
    throw new Error(`${spec.label} --version exited with code ${res.exitCode}.`);
  }
  const version = (res.stdout || res.stderr).trim().split(/\r?\n/)[0] ?? "";
  return `${spec.label} is installed (${version}). It makes changes only; questions use your main provider.`;
}
async function testAiConnection(overrideSettings, options) {
  const baseSettings = loadSettings();
  const effectiveSettings = mergeSettings(baseSettings, overrideSettings);
  const configuredProvider = options?.target === "agent" ? effectiveSettings.ai.agentProvider : effectiveSettings.ai.understandingProvider;
  const start = performance.now();
  const elapsed = () => Math.max(1, Math.round(performance.now() - start));
  try {
    if (isAgentCliKind(configuredProvider)) {
      const spec = AGENT_CLI_SPECS[configuredProvider];
      if (!isAgentCliInstalled(configuredProvider)) {
        throw new Error(`${spec.label} isn't installed: '${spec.binary}' was not found on PATH.`);
      }
      if (!spec.canAnswer) {
        const message = await probeChangeOnlyCli(configuredProvider);
        return { ok: true, provider: configuredProvider, latencyMs: elapsed(), message };
      }
    }
    const result = await completePrompt("Reply with the single word OK.", {
      settings: effectiveSettings,
      timeoutMs: CONNECTION_TEST_TIMEOUT_MS,
      providerOverride: configuredProvider
    });
    return {
      ok: true,
      provider: result.providerUsed,
      latencyMs: elapsed(),
      message: `Connected to ${result.providerUsed} (${result.text.slice(0, 80)})`
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      provider: configuredProvider,
      latencyMs: elapsed(),
      message
    };
  }
}
var DEFAULT_PROMPT_TIMEOUT_MS, DEFAULT_AGENT_TIMEOUT_MS, CONNECTION_TEST_TIMEOUT_MS, MAX_WORKTREE_CONTEXT_BYTES, MAX_SINGLE_FILE_BYTES, IGNORED_WORKTREE_DIRS, BINARY_EXTENSIONS, MAX_INLINE_CLI_PROMPT_CHARS, MAX_PROMPT_FILE_LINE_CHARS;
var init_ai_provider = __esm({
  "src/providers/ai-provider.ts"() {
    "use strict";
    init_agent_clis();
    init_settings_store();
    DEFAULT_PROMPT_TIMEOUT_MS = 12e4;
    DEFAULT_AGENT_TIMEOUT_MS = 6e5;
    CONNECTION_TEST_TIMEOUT_MS = 6e4;
    MAX_WORKTREE_CONTEXT_BYTES = 12e4;
    MAX_SINGLE_FILE_BYTES = 32e3;
    IGNORED_WORKTREE_DIRS = /* @__PURE__ */ new Set([
      ".git",
      "node_modules",
      "dist",
      "build",
      "out",
      ".next",
      ".nuxt",
      ".turbo",
      "coverage",
      "target",
      "vendor",
      ".venv",
      "venv",
      "__pycache__",
      ".molecode"
    ]);
    BINARY_EXTENSIONS = /* @__PURE__ */ new Set([
      ".png",
      ".jpg",
      ".jpeg",
      ".gif",
      ".webp",
      ".ico",
      ".bmp",
      ".pdf",
      ".zip",
      ".tar",
      ".gz",
      ".7z",
      ".rar",
      ".exe",
      ".dll",
      ".so",
      ".dylib",
      ".wasm",
      ".woff",
      ".woff2",
      ".ttf",
      ".otf",
      ".eot",
      ".mp3",
      ".mp4",
      ".mov",
      ".avi",
      ".sqlite",
      ".db"
    ]);
    MAX_INLINE_CLI_PROMPT_CHARS = 24e3;
    MAX_PROMPT_FILE_LINE_CHARS = 1500;
  }
});

// src/core/parse-cache.ts
import crypto3 from "node:crypto";
import fs5 from "node:fs";
import os4 from "node:os";
import path5 from "node:path";
function normalizeRelPath(filePath) {
  return filePath.replace(/\\/g, "/");
}
function normalizeAbsPath(absPath) {
  const resolved = path5.resolve(absPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function getParseCacheDir() {
  const home = process.env.MOLECODE_HOME?.trim() || os4.homedir();
  return path5.join(home, ".molecode", "cache", "parsed-blobs");
}
function buildParseCacheKeyHash(filePath, blobSha) {
  const normPath = normalizeRelPath(filePath);
  return crypto3.createHash("sha256").update(`${PARSE_CACHE_VERSION}|${normPath}|${blobSha}`).digest("hex");
}
function getDiskCacheFilePath(keyHash) {
  const prefix = keyHash.slice(0, 2);
  return path5.join(getParseCacheDir(), prefix, `${keyHash}.json`);
}
function insertIntoMemoryLru(keyHash, value) {
  if (memoryCache.has(keyHash)) {
    memoryCache.delete(keyHash);
  }
  memoryCache.set(keyHash, structuredClone(value));
  while (memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === void 0) {
      break;
    }
    memoryCache.delete(oldestKey);
  }
}
function computeGitBlobSha(buf) {
  return crypto3.createHash("sha1").update(`blob ${buf.byteLength}\0`).update(buf).digest("hex");
}
function getCachedWorkingFileBlobSha(absPath, size, mtimeMs) {
  const key = normalizeAbsPath(absPath);
  const existing = workingStatCache.get(key);
  if (!existing) {
    return null;
  }
  if (existing.size === size && existing.mtimeMs === mtimeMs) {
    return existing.blobSha;
  }
  workingStatCache.delete(key);
  return null;
}
function setCachedWorkingFileBlobSha(absPath, size, mtimeMs, blobSha) {
  const key = normalizeAbsPath(absPath);
  if (workingStatCache.has(key)) {
    workingStatCache.delete(key);
  }
  workingStatCache.set(key, { size, mtimeMs, blobSha });
  while (workingStatCache.size > MAX_WORKING_STAT_ENTRIES) {
    const oldestKey = workingStatCache.keys().next().value;
    if (oldestKey === void 0) {
      break;
    }
    workingStatCache.delete(oldestKey);
  }
}
function hasCachedParsedFile(filePath, blobSha) {
  const keyHash = buildParseCacheKeyHash(filePath, blobSha);
  if (memoryCache.has(keyHash)) {
    return true;
  }
  try {
    return fs5.existsSync(getDiskCacheFilePath(keyHash));
  } catch {
    return false;
  }
}
function getCachedParsedFile(filePath, blobSha) {
  const keyHash = buildParseCacheKeyHash(filePath, blobSha);
  const memEntry = memoryCache.get(keyHash);
  if (memEntry) {
    memoryCache.delete(keyHash);
    memoryCache.set(keyHash, memEntry);
    stats.memoryHits += 1;
    return structuredClone(memEntry);
  }
  const diskFile = getDiskCacheFilePath(keyHash);
  try {
    if (fs5.existsSync(diskFile)) {
      const raw = fs5.readFileSync(diskFile, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.filePath === "string" && Array.isArray(parsed.nodes)) {
        insertIntoMemoryLru(keyHash, parsed);
        stats.diskHits += 1;
        return structuredClone(parsed);
      }
    }
  } catch {
  }
  stats.misses += 1;
  return null;
}
function setCachedParsedFile(filePath, blobSha, result) {
  const keyHash = buildParseCacheKeyHash(filePath, blobSha);
  insertIntoMemoryLru(keyHash, result);
  const diskFile = getDiskCacheFilePath(keyHash);
  const dir = path5.dirname(diskFile);
  const tmpSuffix = `${process.pid}.${crypto3.randomBytes(6).toString("hex")}.tmp`;
  const tmpFile = `${diskFile}.${tmpSuffix}`;
  try {
    fs5.mkdirSync(dir, { recursive: true });
    fs5.writeFileSync(tmpFile, JSON.stringify(result), "utf8");
    fs5.renameSync(tmpFile, diskFile);
  } catch {
    try {
      if (fs5.existsSync(tmpFile)) {
        fs5.unlinkSync(tmpFile);
      }
    } catch {
    }
  }
}
var PARSE_CACHE_VERSION, MAX_MEMORY_CACHE_ENTRIES, MAX_WORKING_STAT_ENTRIES, memoryCache, workingStatCache, stats;
var init_parse_cache = __esm({
  "src/core/parse-cache.ts"() {
    "use strict";
    PARSE_CACHE_VERSION = "v9-parse-purpose";
    MAX_MEMORY_CACHE_ENTRIES = 4e3;
    MAX_WORKING_STAT_ENTRIES = 8e3;
    memoryCache = /* @__PURE__ */ new Map();
    workingStatCache = /* @__PURE__ */ new Map();
    stats = {
      memoryHits: 0,
      diskHits: 0,
      misses: 0
    };
  }
});

// src/core/subsystem-detector.ts
import path6 from "node:path";
function isSubsystemManifestPath(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  const segments = norm.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_SEGMENTS.has(segments[i].toLowerCase())) {
      return false;
    }
  }
  const base = path6.posix.basename(norm);
  const lowerBase = base.toLowerCase();
  return lowerBase.endsWith(".csproj") || lowerBase.endsWith(".fsproj") || lowerBase === "package.json" || lowerBase === "pyproject.toml" || lowerBase === "go.mod" || lowerBase === "cargo.toml";
}
function classifyManifestKind(manifestRelPath, rootPath) {
  const lower = path6.posix.basename(manifestRelPath).toLowerCase();
  if (lower.endsWith(".csproj") || lower.endsWith(".fsproj")) {
    return "dotnet";
  }
  if (lower === "pyproject.toml") {
    return "python";
  }
  if (lower === "go.mod") {
    return "go";
  }
  if (lower === "cargo.toml") {
    return "rust";
  }
  if (rootPath.startsWith("packages/") || rootPath.startsWith("libs/")) {
    return "package";
  }
  if (rootPath.startsWith("services/") || rootPath.startsWith("microservices/")) {
    return "service";
  }
  return "node";
}
function humanizeSubsystemName(rootPath, manifestPath) {
  let rawBase = path6.posix.basename(rootPath);
  if (manifestPath) {
    const ext = path6.posix.extname(manifestPath);
    if (ext.toLowerCase() === ".csproj" || ext.toLowerCase() === ".fsproj") {
      rawBase = path6.posix.basename(manifestPath, ext);
    }
  }
  const words = rawBase.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (words.length === 0) {
    return rootPath;
  }
  return words.map((w) => {
    const low = w.toLowerCase();
    if (low === "api" || low === "ui" || low === "cli" || low === "sdk" || low === "mcp") {
      return low.toUpperCase();
    }
    if (ACRONYMS.has(low) && w === w.toUpperCase()) {
      return w;
    }
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).join(" ");
}
function buildSubsystemId(rootPath) {
  return rootPath.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function detectSubsystems(nodes, allFilePaths, manifestPaths = []) {
  const candidatesByRoot = /* @__PURE__ */ new Map();
  for (const rawManifest of manifestPaths) {
    const norm = rawManifest.replace(/\\/g, "/");
    if (!isSubsystemManifestPath(norm)) {
      continue;
    }
    const dir = path6.posix.dirname(norm);
    if (!dir || dir === ".") {
      continue;
    }
    if (!candidatesByRoot.has(dir)) {
      candidatesByRoot.set(dir, {
        id: buildSubsystemId(dir),
        name: humanizeSubsystemName(dir, norm),
        rootPath: dir,
        kind: classifyManifestKind(norm, dir)
      });
    }
  }
  const allPaths = new Set(allFilePaths.map((p) => p.replace(/\\/g, "/")));
  for (const node of nodes) {
    if (node.kind !== "external" && node.filePath) {
      allPaths.add(node.filePath.replace(/\\/g, "/"));
    }
  }
  for (const filePath of allPaths) {
    const segments = filePath.split("/");
    if (segments.length < 3) {
      continue;
    }
    const container = segments[0].toLowerCase();
    const containerKind = MONOREPO_CONTAINER_KINDS[container];
    if (!containerKind) {
      continue;
    }
    const subFolder = segments[1];
    if (!subFolder || IGNORED_SEGMENTS.has(subFolder.toLowerCase())) {
      continue;
    }
    const rootPath = `${segments[0]}/${subFolder}`;
    if (!candidatesByRoot.has(rootPath)) {
      candidatesByRoot.set(rootPath, {
        id: buildSubsystemId(rootPath),
        name: humanizeSubsystemName(rootPath),
        rootPath,
        kind: containerKind
      });
    }
  }
  if (candidatesByRoot.size < 2) {
    for (const node of nodes) {
      delete node.subsystemId;
    }
    return [];
  }
  const sortedCandidates = Array.from(candidatesByRoot.values()).sort((a, b) => {
    if (b.rootPath.length !== a.rootPath.length) {
      return b.rootPath.length - a.rootPath.length;
    }
    return a.rootPath < b.rootPath ? -1 : a.rootPath > b.rootPath ? 1 : 0;
  });
  const seenIds = /* @__PURE__ */ new Set();
  for (const cand of sortedCandidates) {
    let uniqueId = cand.id;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${cand.id}-${suffix}`;
      suffix += 1;
    }
    cand.id = uniqueId;
    seenIds.add(uniqueId);
  }
  const nodeAssignments = /* @__PURE__ */ new Map();
  const countsByRoot = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    if (node.kind === "external") {
      continue;
    }
    const normPath = node.filePath.replace(/\\/g, "/");
    let matched;
    for (const cand of sortedCandidates) {
      if (normPath.startsWith(`${cand.rootPath}/`)) {
        matched = cand;
        break;
      }
    }
    if (!matched) {
      continue;
    }
    nodeAssignments.set(node, matched);
    const stat = countsByRoot.get(matched.rootPath) ?? {
      nodeCount: 0,
      changedCount: 0
    };
    stat.nodeCount += 1;
    if (node.diffStatus !== "unchanged") {
      stat.changedCount += 1;
    }
    countsByRoot.set(matched.rootPath, stat);
  }
  const activeRoots = Array.from(countsByRoot.entries()).filter(
    ([, c]) => c.nodeCount > 0
  );
  if (activeRoots.length < 2) {
    for (const node of nodes) {
      delete node.subsystemId;
    }
    return [];
  }
  for (const node of nodes) {
    const assigned = nodeAssignments.get(node);
    if (assigned) {
      node.subsystemId = assigned.id;
    } else {
      delete node.subsystemId;
    }
  }
  const subsystems = activeRoots.map(([rootPath, stat]) => {
    const cand = candidatesByRoot.get(rootPath);
    return {
      id: cand.id,
      name: cand.name,
      rootPath: cand.rootPath,
      kind: cand.kind,
      nodeCount: stat.nodeCount,
      changedCount: stat.changedCount
    };
  }).sort((a, b) => a.rootPath < b.rootPath ? -1 : a.rootPath > b.rootPath ? 1 : 0);
  return subsystems;
}
var IGNORED_SEGMENTS, MONOREPO_CONTAINER_KINDS, ACRONYMS;
var init_subsystem_detector = __esm({
  "src/core/subsystem-detector.ts"() {
    "use strict";
    IGNORED_SEGMENTS = /* @__PURE__ */ new Set([
      ".git",
      ".github",
      "node_modules",
      "dist",
      "build",
      "out",
      "coverage",
      ".next",
      ".nuxt",
      "bin",
      "obj",
      ".venv",
      "venv",
      "__pycache__",
      ".molecode",
      "test-results",
      "playwright-report",
      "scripts",
      "test",
      "tests",
      "__tests__",
      "e2e"
    ]);
    MONOREPO_CONTAINER_KINDS = {
      services: "service",
      microservices: "service",
      apps: "service",
      packages: "package",
      libs: "package"
    };
    ACRONYMS = /* @__PURE__ */ new Set([
      "api",
      "ui",
      "cli",
      "sdk",
      "mcp",
      "db",
      "sql",
      "http",
      "auth",
      "sso",
      "jwt",
      "ai",
      "ml",
      "io"
    ]);
  }
});

// src/core/git-utils.ts
import { execFile, spawn as spawn2 } from "node:child_process";
import fs6 from "node:fs";
import path7 from "node:path";
import { promisify } from "node:util";
async function runCmd(cmd, args, cwd, timeoutMs = 3e4) {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 25 * 1024 * 1024,
      windowsHide: true
    });
    return { stdout, stderr, code: 0 };
  } catch (err) {
    const e = err;
    return {
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? e.message ?? "",
      code: typeof e.code === "number" ? e.code : 1
    };
  }
}
async function resolveGitRoot(dirPath) {
  const resolved = path7.resolve(dirPath);
  if (!fs6.existsSync(resolved)) {
    return null;
  }
  let cur = resolved;
  try {
    const startStat = fs6.statSync(cur);
    if (!startStat.isDirectory()) {
      cur = path7.dirname(cur);
    }
    while (true) {
      const dotGit = path7.join(cur, ".git");
      if (fs6.existsSync(dotGit)) {
        const gitStat = fs6.statSync(dotGit);
        if (gitStat.isDirectory() && fs6.existsSync(path7.join(dotGit, "HEAD"))) {
          return path7.normalize(fs6.realpathSync.native(cur));
        }
        break;
      }
      const parent = path7.dirname(cur);
      if (parent === cur) {
        break;
      }
      cur = parent;
    }
  } catch {
  }
  const res = await runCmd("git", ["rev-parse", "--show-toplevel"], resolved);
  if (res.code !== 0 || !res.stdout.trim()) {
    return null;
  }
  return path7.normalize(res.stdout.trim());
}
async function detectDefaultBranch(repoPath) {
  try {
    const dotGit = path7.join(repoPath, ".git");
    if (fs6.existsSync(dotGit) && fs6.statSync(dotGit).isDirectory()) {
      const originHeadFile = path7.join(dotGit, "refs", "remotes", "origin", "HEAD");
      if (fs6.existsSync(originHeadFile)) {
        const raw = fs6.readFileSync(originHeadFile, "utf8").trim();
        const match = raw.match(/^ref:\s*refs\/remotes\/origin\/(.+)$/);
        if (match && match[1]) {
          return match[1].trim();
        }
      }
      const hasPackedRefs = fs6.existsSync(path7.join(dotGit, "packed-refs"));
      if (!hasPackedRefs) {
        for (const candidate of ["main", "master", "develop"]) {
          if (fs6.existsSync(path7.join(dotGit, "refs", "heads", candidate)) || fs6.existsSync(path7.join(dotGit, "refs", "remotes", "origin", candidate))) {
            return candidate;
          }
        }
      }
    }
  } catch {
  }
  const sym = await runCmd("git", ["symbolic-ref", "refs/remotes/origin/HEAD"], repoPath);
  if (sym.code === 0 && sym.stdout.trim()) {
    const ref = sym.stdout.trim().replace(/^refs\/remotes\/origin\//, "");
    if (ref) {
      return ref;
    }
  }
  const refsRes = await runCmd(
    "git",
    ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin"],
    repoPath
  );
  if (refsRes.code === 0 && refsRes.stdout.trim()) {
    const refSet = new Set(
      refsRes.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    );
    for (const candidate of ["main", "master", "develop"]) {
      if (refSet.has(`refs/heads/${candidate}`) || refSet.has(`refs/remotes/origin/${candidate}`)) {
        return candidate;
      }
    }
  }
  const cur = await getCurrentBranch(repoPath);
  return cur || "main";
}
async function getCurrentBranch(repoPath) {
  try {
    const dotGit = path7.join(repoPath, ".git");
    const headFile = path7.join(dotGit, "HEAD");
    if (fs6.existsSync(dotGit) && fs6.statSync(dotGit).isDirectory() && fs6.existsSync(headFile)) {
      const raw = fs6.readFileSync(headFile, "utf8").trim();
      if (raw.startsWith("ref: refs/heads/")) {
        const branch = raw.slice("ref: refs/heads/".length).trim();
        if (branch) {
          return branch;
        }
      }
    }
  } catch {
  }
  const res = await runCmd("git", ["branch", "--show-current"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    return res.stdout.trim();
  }
  const rev = await runCmd("git", ["rev-parse", "--short", "HEAD"], repoPath);
  return rev.code === 0 && rev.stdout.trim() ? rev.stdout.trim() : "main";
}
async function hasHeadCommit(repoPath) {
  try {
    const dotGit = path7.join(repoPath, ".git");
    const headFile = path7.join(dotGit, "HEAD");
    if (fs6.existsSync(dotGit) && fs6.statSync(dotGit).isDirectory() && fs6.existsSync(headFile)) {
      const raw = fs6.readFileSync(headFile, "utf8").trim();
      if (raw.startsWith("ref: ")) {
        const refRel = raw.slice("ref: ".length).trim().split("/");
        if (fs6.existsSync(path7.join(dotGit, ...refRel))) {
          return true;
        }
      } else if (/^[0-9a-f]{40}$/i.test(raw)) {
        return true;
      }
    }
  } catch {
  }
  const res = await runCmd("git", ["rev-parse", "--verify", "HEAD"], repoPath);
  return res.code === 0;
}
async function listBranches(repoPath, defaultBranch, currentBranch) {
  const res = await runCmd(
    "git",
    ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin"],
    repoPath
  );
  if (res.code !== 0) {
    return [];
  }
  const seenLocal = /* @__PURE__ */ new Set();
  const branches = [];
  for (const rawLine of res.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.endsWith("/HEAD")) {
      continue;
    }
    if (line.startsWith("refs/heads/")) {
      const name = line.slice("refs/heads/".length);
      seenLocal.add(name);
      branches.push({
        name,
        isRemote: false,
        isCurrent: name === currentBranch,
        isDefault: name === defaultBranch
      });
    } else if (line.startsWith("refs/remotes/origin/")) {
      const shortName = line.slice("refs/remotes/origin/".length);
      if (seenLocal.has(shortName)) {
        continue;
      }
      branches.push({
        name: `origin/${shortName}`,
        isRemote: true,
        isCurrent: false,
        isDefault: shortName === defaultBranch
      });
    }
  }
  branches.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (a.isRemote !== b.isRemote) return a.isRemote ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
  return branches;
}
function isInAnalysisIgnoredDir(relPath) {
  const segments = relPath.replace(/\\/g, "/").split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return true;
    }
  }
  return false;
}
function isSupportedSourceFile(relPath) {
  const normalized = relPath.replace(/\\/g, "/");
  const lower = normalized.toLowerCase();
  const segments = normalized.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return false;
    }
  }
  if (lower.endsWith(".min.js") || lower.endsWith(".bundle.js") || lower.endsWith(".d.ts") || /\.(?:test|spec|config)\.[a-z0-9]+$/i.test(lower) || lower.startsWith(".github/extensions/") && lower.endsWith("/extension.mjs")) {
    return false;
  }
  const ext = path7.posix.extname(normalized).toLowerCase();
  return SUPPORTED_SOURCE_EXTENSIONS.has(ext);
}
async function runGitBuffer(args, cwd, timeoutMs = 6e4) {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      encoding: "buffer",
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true
    });
    return {
      stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout),
      code: 0
    };
  } catch (err) {
    const e = err;
    const outBuf = Buffer.isBuffer(e.stdout) ? e.stdout : typeof e.stdout === "string" ? Buffer.from(e.stdout, "utf8") : Buffer.alloc(0);
    return {
      stdout: outBuf,
      code: typeof e.code === "number" ? e.code : 1
    };
  }
}
async function readGitBlobsBatch(cwd, blobShas) {
  const uniqueShas = Array.from(new Set(blobShas.filter((s) => s.length > 0)));
  const result = /* @__PURE__ */ new Map();
  if (uniqueShas.length === 0) {
    return result;
  }
  const rawOutput = await new Promise((resolve2) => {
    const chunks = [];
    let settled = false;
    const finish = (buf) => {
      if (!settled) {
        settled = true;
        resolve2(buf);
      }
    };
    let child;
    try {
      child = spawn2("git", ["cat-file", "--batch"], {
        cwd,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true
      });
    } catch {
      finish(Buffer.alloc(0));
      return;
    }
    child.stdout?.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    child.stdin?.on("error", () => {
    });
    child.on("error", () => {
      finish(Buffer.concat(chunks));
    });
    child.on("close", () => {
      finish(Buffer.concat(chunks));
    });
    child.stdin?.end(`${uniqueShas.join("\n")}
`, "utf8");
  });
  let offset = 0;
  let recordIdx = 0;
  while (offset < rawOutput.length) {
    const nlIdx = rawOutput.indexOf(10, offset);
    if (nlIdx === -1) {
      break;
    }
    const header = rawOutput.subarray(offset, nlIdx).toString("utf8").replace(/\r$/, "");
    offset = nlIdx + 1;
    if (!header) {
      continue;
    }
    const requestedSha = uniqueShas[recordIdx];
    recordIdx += 1;
    const parts = header.split(" ");
    const sha = parts[0] ?? "";
    const objType = parts[1] ?? "";
    if (objType === "missing" || parts.length < 3) {
      continue;
    }
    const byteSize = Number.parseInt(parts[2] ?? "0", 10);
    if (!Number.isFinite(byteSize) || byteSize < 0) {
      break;
    }
    const contentEnd = offset + byteSize;
    if (contentEnd > rawOutput.length) {
      break;
    }
    if (objType === "blob" && byteSize <= MAX_SOURCE_FILE_BYTES) {
      const text = rawOutput.subarray(offset, contentEnd).toString("utf8");
      result.set(sha, text);
      if (requestedSha && requestedSha !== sha) {
        result.set(requestedSha, text);
      }
    }
    offset = contentEnd;
    if (offset < rawOutput.length && rawOutput[offset] === 10) {
      offset += 1;
    }
  }
  return result;
}
async function readIndexedSourceTree(repoPath, ref, options) {
  let normalizedOnlyPaths;
  if (options?.onlyPaths !== void 0) {
    normalizedOnlyPaths = /* @__PURE__ */ new Set();
    for (const p of options.onlyPaths) {
      normalizedOnlyPaths.add(p.replace(/\\/g, "/"));
    }
    if (normalizedOnlyPaths.size === 0) {
      return [];
    }
  }
  const entries = [];
  if (ref === "WORKING") {
    const inspectWorkingFile = (relPath, absPath) => {
      if (!isSupportedSourceFile(relPath)) {
        return;
      }
      try {
        const stat = fs6.statSync(absPath);
        if (!stat.isFile() || stat.size > MAX_SOURCE_FILE_BYTES) {
          return;
        }
        const cachedSha = getCachedWorkingFileBlobSha(
          absPath,
          stat.size,
          stat.mtimeMs
        );
        if (cachedSha && hasCachedParsedFile(relPath, cachedSha)) {
          entries.push({ path: relPath, blobSha: cachedSha });
          return;
        }
        const buf2 = fs6.readFileSync(absPath);
        const blobSha = computeGitBlobSha(buf2);
        setCachedWorkingFileBlobSha(absPath, stat.size, stat.mtimeMs, blobSha);
        entries.push({
          path: relPath,
          blobSha,
          content: buf2.toString("utf8")
        });
      } catch {
      }
    };
    if (normalizedOnlyPaths) {
      for (const relPath of normalizedOnlyPaths) {
        const absPath = path7.join(repoPath, ...relPath.split("/"));
        inspectWorkingFile(relPath, absPath);
      }
    } else {
      const walk = (dir, relPrefix = "") => {
        let dirEntries;
        try {
          dirEntries = fs6.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of dirEntries) {
          if (entry.isDirectory()) {
            if (IGNORED_DIRS.has(entry.name.toLowerCase()) || IGNORED_DIRS.has(entry.name)) {
              continue;
            }
            walk(
              path7.join(dir, entry.name),
              relPrefix ? `${relPrefix}/${entry.name}` : entry.name
            );
          } else if (entry.isFile()) {
            const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
            if (options?.manifestPathsOut && isSubsystemManifestPath(relPath)) {
              options.manifestPathsOut.push(relPath);
            }
            inspectWorkingFile(relPath, path7.join(dir, entry.name));
          }
        }
      };
      walk(repoPath);
    }
    entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
    return entries;
  }
  const ls = await runGitBuffer(["ls-tree", "-r", "-z", ref], repoPath);
  if (ls.code !== 0 || ls.stdout.length === 0) {
    return entries;
  }
  const buf = ls.stdout;
  let recordStart = 0;
  while (recordStart < buf.length) {
    let nulIdx = buf.indexOf(0, recordStart);
    if (nulIdx === -1) {
      nulIdx = buf.length;
    }
    if (nulIdx > recordStart) {
      const record = buf.subarray(recordStart, nulIdx).toString("utf8");
      const tabIdx = record.indexOf("	");
      if (tabIdx !== -1) {
        const meta = record.slice(0, tabIdx).trim().split(/\s+/);
        const objType = meta[1];
        const blobSha = meta[2];
        const relPath = record.slice(tabIdx + 1).replace(/\\/g, "/");
        if (objType === "blob" && blobSha && relPath) {
          if (options?.manifestPathsOut && !normalizedOnlyPaths && isSubsystemManifestPath(relPath)) {
            options.manifestPathsOut.push(relPath);
          }
          if ((!normalizedOnlyPaths || normalizedOnlyPaths.has(relPath)) && isSupportedSourceFile(relPath)) {
            entries.push({ path: relPath, blobSha });
          }
        }
      }
    }
    recordStart = nulIdx + 1;
  }
  entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return entries;
}
function parseUnifiedDiff(rawDiff) {
  const result = /* @__PURE__ */ new Map();
  if (!rawDiff.trim()) {
    return result;
  }
  const blocks = rawDiff.split(/^diff --git /m).slice(1);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const header = lines[0] ?? "";
    const headerMatch = header.match(/^a\/(.+?) b\/(.+)$/);
    if (!headerMatch) {
      continue;
    }
    const oldPath = headerMatch[1];
    const newPath = headerMatch[2];
    let status = "modified";
    if (block.includes("\nnew file mode ") || block.includes("\r\nnew file mode ")) {
      status = "added";
    } else if (block.includes("\ndeleted file mode ") || block.includes("\r\ndeleted file mode ")) {
      status = "removed";
    } else if (block.includes("\nrename from ") || block.includes("\r\nrename from ") || oldPath !== newPath) {
      status = "renamed";
    }
    const addedLines = /* @__PURE__ */ new Set();
    const removedLines = /* @__PURE__ */ new Set();
    const hunkLines = [];
    let oldLine = 0;
    let newLine = 0;
    let inHunk = false;
    for (const line of lines.slice(1)) {
      const hunkMatch = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hunkMatch) {
        oldLine = Number.parseInt(hunkMatch[1], 10);
        newLine = Number.parseInt(hunkMatch[2], 10);
        inHunk = true;
        hunkLines.push(line);
        continue;
      }
      if (!inHunk) {
        continue;
      }
      if (line.startsWith("+") && !line.startsWith("+++")) {
        addedLines.add(newLine);
        newLine += 1;
        hunkLines.push(line);
      } else if (line.startsWith("-") && !line.startsWith("---")) {
        removedLines.add(oldLine);
        oldLine += 1;
        hunkLines.push(line);
      } else if (line.startsWith(" ")) {
        oldLine += 1;
        newLine += 1;
        hunkLines.push(line);
      }
    }
    const key = status === "removed" ? oldPath : newPath;
    result.set(key, {
      filePath: key,
      oldPath: oldPath !== newPath ? oldPath : void 0,
      status,
      addedLines,
      removedLines,
      hunks: hunkLines.slice(0, 1500).join("\n")
    });
  }
  return result;
}
async function computeGitDiffRecords(repoPath, baseRef, headRef) {
  if (!baseRef) {
    return /* @__PURE__ */ new Map();
  }
  if (headRef === "WORKING") {
    const hasHead = await hasHeadCommit(repoPath);
    const diffRes2 = hasHead ? await runCmd("git", ["--no-pager", "diff", "--unified=3", baseRef], repoPath) : { stdout: "", stderr: "", code: 0 };
    const map = parseUnifiedDiff(diffRes2.stdout);
    const untracked = await runCmd(
      "git",
      ["ls-files", "--others", "--exclude-standard"],
      repoPath
    );
    if (untracked.code === 0 && untracked.stdout.trim()) {
      for (const rawRel of untracked.stdout.split(/\r?\n/)) {
        const rel = rawRel.trim().replace(/\\/g, "/");
        if (!rel || !isSupportedSourceFile(rel)) {
          continue;
        }
        try {
          const full = path7.join(repoPath, rel);
          const content = fs6.readFileSync(full, "utf8");
          const lineCount = content.split(/\r?\n/).length;
          const addedLines = /* @__PURE__ */ new Set();
          for (let i = 1; i <= lineCount; i++) {
            addedLines.add(i);
          }
          const preview = content.split(/\r?\n/).slice(0, 400).map((l) => `+${l}`).join("\n");
          map.set(rel, {
            filePath: rel,
            status: "added",
            addedLines,
            removedLines: /* @__PURE__ */ new Set(),
            hunks: `@@ -0,0 +1,${lineCount} @@
${preview}`
          });
        } catch {
        }
      }
    }
    return map;
  }
  if (baseRef === headRef) {
    return /* @__PURE__ */ new Map();
  }
  let diffRes = await runCmd(
    "git",
    ["--no-pager", "diff", "--unified=3", `${baseRef}...${headRef}`],
    repoPath
  );
  if (diffRes.code !== 0) {
    diffRes = await runCmd(
      "git",
      ["--no-pager", "diff", "--unified=3", baseRef, headRef],
      repoPath
    );
  }
  return parseUnifiedDiff(diffRes.stdout);
}
async function extractCommitNotesByFile(repoPath, baseRef, headRef) {
  const result = /* @__PURE__ */ new Map();
  const hasHead = await hasHeadCommit(repoPath);
  if (!hasHead) {
    return result;
  }
  const rangeArgs = baseRef && headRef !== "WORKING" && baseRef !== headRef ? [`${baseRef}..${headRef}`] : ["-n", "5", "HEAD"];
  const logRes = await runCmd(
    "git",
    [
      "--no-pager",
      "log",
      "--no-merges",
      "-n",
      "25",
      "--name-only",
      "--pretty=format:__FL_COMMIT__%h%x1f%s%x1f%b%x1e",
      ...rangeArgs
    ],
    repoPath,
    6e3
  );
  if (logRes.code !== 0 || !logRes.stdout.trim()) {
    return result;
  }
  for (const chunk of logRes.stdout.split("__FL_COMMIT__")) {
    if (!chunk.trim()) continue;
    const recSepIdx = chunk.indexOf("");
    if (recSepIdx === -1) continue;
    const header = chunk.slice(0, recSepIdx);
    const filesBlock = chunk.slice(recSepIdx + 1);
    const [sha = "", subject = "", rawBody = ""] = header.split("");
    const cleanBody = rawBody.split(/\r?\n/).filter(
      (l) => !/^(?:Co-authored-by|Signed-off-by|Change-Id):/i.test(l.trim())
    ).join(" ").replace(/\s+/g, " ").trim();
    const note = {
      sha: sha.trim(),
      subject: subject.trim(),
      body: cleanBody
    };
    for (const rawFile of filesBlock.split(/\r?\n/)) {
      const norm = rawFile.trim().replace(/\\/g, "/");
      if (!norm) continue;
      const list = result.get(norm) ?? [];
      list.push(note);
      result.set(norm, list);
    }
  }
  return result;
}
var execFileAsync, MAX_SOURCE_FILE_BYTES, IGNORED_DIRS, SUPPORTED_SOURCE_EXTENSIONS;
var init_git_utils = __esm({
  "src/core/git-utils.ts"() {
    "use strict";
    init_parse_cache();
    init_subsystem_detector();
    execFileAsync = promisify(execFile);
    MAX_SOURCE_FILE_BYTES = 512 * 1024;
    IGNORED_DIRS = /* @__PURE__ */ new Set([
      ".git",
      ".github",
      "node_modules",
      "dist",
      "build",
      "out",
      "coverage",
      ".next",
      ".nuxt",
      "bin",
      "obj",
      ".venv",
      "venv",
      "__pycache__",
      ".molecode",
      "test-results",
      "playwright-report",
      "scripts",
      "test",
      "tests",
      "__tests__",
      "e2e"
    ]);
    SUPPORTED_SOURCE_EXTENSIONS = /* @__PURE__ */ new Set([
      ".cs",
      ".ts",
      ".tsx",
      ".js",
      ".jsx",
      ".mjs",
      ".cjs",
      ".py",
      ".go",
      ".rs",
      ".java"
    ]);
  }
});

// src/core/forge.ts
import { spawn as spawn3 } from "node:child_process";
import crypto4 from "node:crypto";
import fs7 from "node:fs";
import path8 from "node:path";
function getConfigFilePath() {
  const customSettingsPath = process.env.MOLECODE_SETTINGS_PATH?.trim();
  if (customSettingsPath) {
    return path8.join(path8.dirname(customSettingsPath), ".molecode-config.json");
  }
  return path8.join(resolveHomeDirectory(), ".molecode", "config.json");
}
function isProviderDisconnected(provider, settings) {
  const cfg = settings ?? loadSettings();
  return cfg.forges.disconnectedProviders?.[provider] === true;
}
function readStoredTokens() {
  try {
    const providerCfg = loadSettings();
    const filePath = getConfigFilePath();
    let legacy = {};
    if (fs7.existsSync(filePath)) {
      legacy = JSON.parse(fs7.readFileSync(filePath, "utf8"));
    }
    return {
      githubToken: providerCfg.forges.githubToken ?? legacy.githubToken,
      azdoToken: providerCfg.forges.azureDevOpsPat ?? legacy.azdoToken
    };
  } catch {
    return {};
  }
}
function saveStoredTokens(partial) {
  const filePath = getConfigFilePath();
  fs7.mkdirSync(path8.dirname(filePath), { recursive: true });
  const current = readStoredTokens();
  const merged = { ...current, ...partial };
  fs7.writeFileSync(filePath, JSON.stringify(merged, null, 2), {
    encoding: "utf8",
    mode: 384
  });
}
async function queryGitCredentialFill(host, urlPath = "") {
  return new Promise((resolve2) => {
    let settled = false;
    const finish = (val) => {
      if (!settled) {
        settled = true;
        resolve2(val);
      }
    };
    let child;
    try {
      child = spawn3("git", ["credential", "fill"], {
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          GCM_INTERACTIVE: "never"
        },
        windowsHide: true
      });
    } catch {
      finish(null);
      return;
    }
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
      }
      finish(null);
    }, 3e3);
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk.toString("utf8");
    });
    child.on("error", () => {
      clearTimeout(timer);
      finish(null);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !out.trim()) {
        finish(null);
        return;
      }
      const kv = /* @__PURE__ */ new Map();
      for (const line of out.split(/\r?\n/)) {
        const eq = line.indexOf("=");
        if (eq > 0) {
          kv.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
        }
      }
      const password = kv.get("password");
      if (!password) {
        finish(null);
        return;
      }
      finish({ username: kv.get("username"), password });
    });
    const payload = [
      "protocol=https",
      `host=${host}`,
      ...urlPath ? [`path=${urlPath.replace(/^\//, "")}`] : [],
      "",
      ""
    ].join("\n");
    child.stdin.write(payload);
    child.stdin.end();
  });
}
async function resolveGitHubAuth(host = "github.com", cwd = process.cwd()) {
  if (isProviderDisconnected("github")) {
    return { source: "unauthenticated" };
  }
  const stored = readStoredTokens();
  const envToken = stored.githubToken || process.env.MOLECODE_GITHUB_TOKEN || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (envToken?.trim()) {
    return { token: envToken.trim(), source: "env" };
  }
  const ghRes = await runCmd("gh", ["auth", "token", "--hostname", host], cwd, 4e3);
  if (ghRes.code === 0 && ghRes.stdout.trim()) {
    return { token: ghRes.stdout.trim(), source: "gh-cli" };
  }
  const cred = await queryGitCredentialFill(host);
  if (cred?.password) {
    return { token: cred.password, source: "git-credential" };
  }
  return { source: "unauthenticated" };
}
async function resolveAzdoAuth(host = "dev.azure.com", orgPath = "", cwd = process.cwd()) {
  if (isProviderDisconnected("azdo")) {
    return { source: "unauthenticated" };
  }
  const stored = readStoredTokens();
  const pat = stored.azdoToken || process.env.MOLECODE_AZDO_TOKEN || process.env.AZURE_DEVOPS_EXT_PAT || process.env.AZDO_PAT;
  if (pat?.trim()) {
    const basic = Buffer.from(`:${pat.trim()}`).toString("base64");
    return { header: `Basic ${basic}`, source: "env" };
  }
  if (process.env.SYSTEM_ACCESSTOKEN?.trim()) {
    return {
      header: `Bearer ${process.env.SYSTEM_ACCESSTOKEN.trim()}`,
      source: "env"
    };
  }
  const cred = await queryGitCredentialFill(host, orgPath);
  if (cred?.password) {
    const basic = Buffer.from(`${cred.username ?? ""}:${cred.password}`).toString(
      "base64"
    );
    return { header: `Basic ${basic}`, source: "git-credential" };
  }
  const azRes = await runCmd(
    "az",
    [
      "account",
      "get-access-token",
      "--resource",
      "499b84ac-1321-427f-aa17-267ca6975798",
      "--query",
      "accessToken",
      "-o",
      "tsv"
    ],
    cwd,
    6e3
  );
  if (azRes.code === 0 && azRes.stdout.trim()) {
    return { header: `Bearer ${azRes.stdout.trim()}`, source: "az-cli" };
  }
  return { source: "unauthenticated" };
}
function parseForgeUrlOrRemote(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  const azdoSsh = trimmed.match(
    /^git@ssh\.dev\.azure\.com:v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i
  );
  if (azdoSsh) {
    const [, org, project, repo] = azdoSsh;
    const webUrl = `https://dev.azure.com/${org}/${project}/_git/${repo}`;
    return {
      forge: {
        provider: "azdo",
        host: "dev.azure.com",
        ownerOrOrg: org,
        project: decodeURIComponent(project),
        repoName: decodeURIComponent(repo),
        fullName: `${org}/${decodeURIComponent(project)}/${decodeURIComponent(repo)}`,
        orgUrl: `https://dev.azure.com/${org}`,
        webUrl,
        cloneUrl: webUrl
      },
      targetKind: "repo"
    };
  }
  const vsSsh = trimmed.match(
    /^[^@]+@vs-ssh\.visualstudio\.com:v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i
  );
  if (vsSsh) {
    const [, org, project, repo] = vsSsh;
    const webUrl = `https://${org}.visualstudio.com/${project}/_git/${repo}`;
    return {
      forge: {
        provider: "azdo",
        host: `${org}.visualstudio.com`,
        ownerOrOrg: org,
        project: decodeURIComponent(project),
        repoName: decodeURIComponent(repo),
        fullName: `${org}/${decodeURIComponent(project)}/${decodeURIComponent(repo)}`,
        orgUrl: `https://${org}.visualstudio.com`,
        webUrl,
        cloneUrl: webUrl
      },
      targetKind: "repo"
    };
  }
  if (/^https?:\/\//i.test(trimmed)) {
    let parsedUrl;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return null;
    }
    const host = parsedUrl.hostname;
    const cleanHost = host.toLowerCase();
    const pathname = parsedUrl.pathname.replace(/\/+$/, "");
    if (cleanHost === "dev.azure.com") {
      const m = pathname.match(
        /^\/([^/]+)\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      );
      const shortM = !m ? pathname.match(/^\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i) : null;
      if (m || shortM) {
        const org = decodeURIComponent(m ? m[1] : shortM[1]);
        const project = decodeURIComponent(m ? m[2] : shortM[2]);
        const repo = decodeURIComponent(m ? m[3] : shortM[2]);
        const prStr = m ? m[4] : shortM[3];
        const webUrl = `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(
          project
        )}/_git/${encodeURIComponent(repo)}`;
        const versionParam = parsedUrl.searchParams.get("version");
        const branchFromVersion = versionParam && versionParam.startsWith("GB") ? versionParam.slice(2) : void 0;
        return {
          forge: {
            provider: "azdo",
            host: "dev.azure.com",
            ownerOrOrg: org,
            project,
            repoName: repo,
            fullName: `${org}/${project}/${repo}`,
            orgUrl: `https://dev.azure.com/${encodeURIComponent(org)}`,
            webUrl,
            cloneUrl: webUrl
          },
          targetKind: prStr ? "pr" : branchFromVersion ? "branch" : "repo",
          prNumber: prStr ? Number.parseInt(prStr, 10) : void 0,
          branchName: branchFromVersion
        };
      }
    }
    if (cleanHost.endsWith(".visualstudio.com")) {
      const org = host.split(".")[0];
      const withCol = pathname.match(
        /^\/(DefaultCollection|[^/]+Collection)\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      );
      const direct = !withCol ? pathname.match(
        /^\/([^/]+)\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i
      ) : null;
      const rootGit = !withCol && !direct ? pathname.match(/^\/_git\/([^/]+?)(?:\.git)?(?:\/pullrequest\/(\d+))?$/i) : null;
      if (withCol || direct || rootGit) {
        const collection = withCol ? decodeURIComponent(withCol[1]) : void 0;
        const project = decodeURIComponent(
          withCol ? withCol[2] : direct ? direct[1] : rootGit[1]
        );
        const repo = decodeURIComponent(
          withCol ? withCol[3] : direct ? direct[2] : rootGit[1]
        );
        const prStr = withCol ? withCol[4] : direct ? direct[3] : rootGit[2];
        const colPrefix = collection ? `/${collection}` : "";
        const webUrl = `https://${host}${colPrefix}/${encodeURIComponent(
          project
        )}/_git/${encodeURIComponent(repo)}`;
        const versionParam = parsedUrl.searchParams.get("version");
        const branchFromVersion = versionParam && versionParam.startsWith("GB") ? versionParam.slice(2) : void 0;
        return {
          forge: {
            provider: "azdo",
            host,
            ownerOrOrg: org,
            collection,
            project,
            repoName: repo,
            fullName: `${org}/${project}/${repo}`,
            orgUrl: `https://${host}${colPrefix}`,
            webUrl,
            cloneUrl: webUrl
          },
          targetKind: prStr ? "pr" : branchFromVersion ? "branch" : "repo",
          prNumber: prStr ? Number.parseInt(prStr, 10) : void 0,
          branchName: branchFromVersion
        };
      }
    }
    const ghPr = pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:\/.*)?$/i);
    if (ghPr) {
      const [, owner, repo, prNum] = ghPr;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "pr",
        prNumber: Number.parseInt(prNum, 10)
      };
    }
    const ghCompare = pathname.match(/^\/([^/]+)\/([^/]+)\/compare\/(.+?)\.\.\.?(.+)$/i);
    if (ghCompare) {
      const [, owner, repo, baseRef, headRef] = ghCompare;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "compare",
        baseRef: decodeURIComponent(baseRef),
        headRef: decodeURIComponent(headRef)
      };
    }
    const ghTree = pathname.match(/^\/([^/]+)\/([^/]+)\/tree\/(.+)$/i);
    if (ghTree) {
      const [, owner, repo, branchName] = ghTree;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "branch",
        branchName: decodeURIComponent(branchName)
      };
    }
    const ghRepo = pathname.match(/^\/([^/]+)\/([^/#?]+?)(?:\.git)?$/i);
    if (ghRepo && !pathname.includes("/_git/")) {
      const [, owner, repo] = ghRepo;
      const webUrl = `https://${host}/${owner}/${repo}`;
      return {
        forge: {
          provider: "github",
          host,
          ownerOrOrg: owner,
          repoName: repo,
          fullName: `${owner}/${repo}`,
          webUrl,
          cloneUrl: `${webUrl}.git`
        },
        targetKind: "repo"
      };
    }
  }
  const ghSsh = trimmed.match(/^git@([^:]+):([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (ghSsh) {
    const [, host, owner, repo] = ghSsh;
    const webUrl = `https://${host}/${owner}/${repo}`;
    return {
      forge: {
        provider: "github",
        host,
        ownerOrOrg: owner,
        repoName: repo,
        fullName: `${owner}/${repo}`,
        webUrl,
        cloneUrl: `${webUrl}.git`
      },
      targetKind: "repo"
    };
  }
  return null;
}
function buildLocalForgeRef(repoPath) {
  const repoName = path8.basename(repoPath);
  return {
    provider: "local",
    host: "localhost",
    fullName: repoName,
    repoName,
    ownerOrOrg: "local",
    webUrl: "",
    cloneUrl: repoPath
  };
}
async function detectRepoForge(repoPath) {
  const res = await runCmd("git", ["remote", "get-url", "origin"], repoPath);
  if (res.code === 0 && res.stdout.trim()) {
    const parsed = parseForgeUrlOrRemote(res.stdout.trim());
    if (parsed) {
      return parsed.forge;
    }
  }
  return buildLocalForgeRef(repoPath);
}
async function findMatchingLocalCheckout(targetForge, cwd) {
  const candidateRoots = /* @__PURE__ */ new Set();
  candidateRoots.add(path8.resolve(cwd));
  const parentDir = path8.dirname(path8.resolve(cwd));
  if (parentDir && parentDir !== path8.resolve(cwd)) {
    try {
      const entries = fs7.readdirSync(parentDir, { withFileTypes: true });
      for (const entry of entries.slice(0, 80)) {
        if (entry.isDirectory()) {
          candidateRoots.add(path8.join(parentDir, entry.name));
        }
      }
    } catch {
    }
  }
  if (process.env.MOLECODE_SEARCH_DIRS) {
    for (const root of process.env.MOLECODE_SEARCH_DIRS.split(path8.delimiter)) {
      if (!root.trim()) continue;
      try {
        const resolved = path8.resolve(root.trim());
        candidateRoots.add(resolved);
        for (const entry of fs7.readdirSync(resolved, { withFileTypes: true }).slice(0, 80)) {
          if (entry.isDirectory()) {
            candidateRoots.add(path8.join(resolved, entry.name));
          }
        }
      } catch {
      }
    }
  }
  const targetKey = `${targetForge.provider}:${targetForge.fullName}`.toLowerCase();
  for (const dir of candidateRoots) {
    if (!fs7.existsSync(path8.join(dir, ".git"))) {
      continue;
    }
    const forge = await detectRepoForge(dir);
    const key = `${forge.provider}:${forge.fullName}`.toLowerCase();
    if (key === targetKey) {
      return dir;
    }
  }
  return null;
}
function getGitHubApiBase(host) {
  return host.toLowerCase() === "github.com" ? "https://api.github.com" : `https://${host}/api/v3`;
}
function getAzdoApiBase(forge) {
  const base = forge.orgUrl ?? `https://${forge.host}/${forge.ownerOrOrg}`;
  const projectPart = forge.project ? `/${encodeURIComponent(forge.project)}` : "";
  return `${base}${projectPart}/_apis/git/repositories/${encodeURIComponent(
    forge.repoName
  )}`;
}
async function listForgeOpenPullRequests(repoPath, forge) {
  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      return [];
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    try {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${forge.ownerOrOrg}/${forge.repoName}/pulls?state=open&per_page=20`;
      const headers = {
        Accept: "application/vnd.github+json",
        "User-Agent": "MoleCode/1.0"
      };
      if (auth.token) {
        headers.Authorization = `Bearer ${auth.token}`;
      }
      const resp = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8e3)
      });
      if (resp.ok) {
        const items = await resp.json();
        return items.map((pr) => ({
          number: pr.number,
          title: pr.title,
          author: pr.user?.login ?? "unknown",
          state: pr.state.toUpperCase(),
          headRefName: pr.head.ref,
          baseRefName: pr.base.ref,
          url: pr.html_url
        }));
      }
    } catch {
    }
    const ghRes = await runCmd(
      "gh",
      [
        "pr",
        "list",
        "--repo",
        forge.host === "github.com" ? forge.fullName : `${forge.host}/${forge.fullName}`,
        "--state",
        "open",
        "--limit",
        "20",
        "--json",
        "number,title,author,state,headRefName,baseRefName,url"
      ],
      repoPath,
      8e3
    );
    if (ghRes.code === 0 && ghRes.stdout.trim()) {
      try {
        const parsed = JSON.parse(ghRes.stdout);
        return parsed.map((p) => ({
          number: p.number,
          title: p.title,
          author: p.author?.login ?? "unknown",
          state: p.state,
          headRefName: p.headRefName,
          baseRefName: p.baseRefName,
          url: p.url
        }));
      } catch {
        return [];
      }
    }
    return [];
  }
  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      return [];
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      try {
        const apiUrl = `${getAzdoApiBase(
          forge
        )}/pullrequests?searchCriteria.status=active&$top=20&api-version=7.1`;
        const resp = await fetch(apiUrl, {
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "MoleCode/1.0"
          },
          signal: AbortSignal.timeout(8e3)
        });
        if (resp.ok) {
          const data = await resp.json();
          return (data.value ?? []).map((pr) => ({
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? pr.createdBy?.uniqueName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`
          }));
        }
      } catch {
      }
    }
    if (forge.orgUrl && forge.project) {
      const azRes = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "list",
          "--org",
          forge.orgUrl,
          "--project",
          forge.project,
          "--repository",
          forge.repoName,
          "--status",
          "active",
          "-o",
          "json"
        ],
        repoPath,
        1e4
      );
      if (azRes.code === 0 && azRes.stdout.trim()) {
        try {
          const list = JSON.parse(azRes.stdout);
          return list.map((pr) => ({
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`
          }));
        } catch {
          return [];
        }
      }
    }
  }
  return [];
}
async function fetchForgePullRequestMetadata(repoPath, forge, prNumber) {
  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      return void 0;
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    try {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${forge.ownerOrOrg}/${forge.repoName}/pulls/${prNumber}`;
      const headers = {
        Accept: "application/vnd.github+json",
        "User-Agent": "MoleCode/1.0"
      };
      if (auth.token) {
        headers.Authorization = `Bearer ${auth.token}`;
      }
      const resp = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8e3)
      });
      if (resp.ok) {
        const pr = await resp.json();
        return {
          number: pr.number,
          title: pr.title,
          author: pr.user?.login ?? "unknown",
          state: pr.state.toUpperCase(),
          headRefName: pr.head.ref,
          baseRefName: pr.base.ref,
          url: pr.html_url,
          additions: pr.additions,
          deletions: pr.deletions,
          body: pr.body ?? void 0
        };
      }
    } catch {
    }
    const ghArgs = [
      "pr",
      "view",
      String(prNumber),
      "--repo",
      forge.host === "github.com" ? forge.fullName : `${forge.host}/${forge.fullName}`,
      "--json",
      "number,title,author,state,headRefName,baseRefName,url,additions,deletions,body"
    ];
    const ghRes = await runCmd("gh", ghArgs, repoPath, 1e4);
    if (ghRes.code === 0 && ghRes.stdout.trim()) {
      try {
        const p = JSON.parse(ghRes.stdout);
        return {
          number: p.number,
          title: p.title,
          author: p.author?.login ?? "unknown",
          state: p.state,
          headRefName: p.headRefName,
          baseRefName: p.baseRefName,
          url: p.url,
          additions: p.additions,
          deletions: p.deletions,
          body: p.body
        };
      } catch {
        return void 0;
      }
    }
  }
  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      return void 0;
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      try {
        const apiUrl = `${getAzdoApiBase(
          forge
        )}/pullrequests/${prNumber}?api-version=7.1`;
        const resp = await fetch(apiUrl, {
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "MoleCode/1.0"
          },
          signal: AbortSignal.timeout(8e3)
        });
        if (resp.ok) {
          const pr = await resp.json();
          return {
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? pr.createdBy?.uniqueName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`,
            body: pr.description
          };
        }
      } catch {
      }
    }
    if (forge.orgUrl) {
      const azRes = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "show",
          "--id",
          String(prNumber),
          "--org",
          forge.orgUrl,
          "-o",
          "json"
        ],
        repoPath,
        1e4
      );
      if (azRes.code === 0 && azRes.stdout.trim()) {
        try {
          const pr = JSON.parse(azRes.stdout);
          return {
            number: pr.pullRequestId,
            title: pr.title,
            author: pr.createdBy?.displayName ?? "unknown",
            state: pr.status.toUpperCase(),
            headRefName: pr.sourceRefName.replace(/^refs\/heads\//, ""),
            baseRefName: pr.targetRefName.replace(/^refs\/heads\//, ""),
            url: `${forge.webUrl}/pullrequest/${pr.pullRequestId}`,
            body: pr.description
          };
        } catch {
          return void 0;
        }
      }
    }
  }
  return void 0;
}
async function createForgePullRequest(input) {
  const { repoPath, forge, sourceBranch, targetBranch, title, body } = input;
  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      throw new Error("GitHub is disconnected. Reconnect in MoleCode before creating a PR.");
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    if (auth.token) {
      try {
        const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${forge.ownerOrOrg}/${forge.repoName}/pulls`;
        const resp = await fetch(apiUrl, {
          method: "POST",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${auth.token}`,
            "Content-Type": "application/json",
            "User-Agent": "MoleCode/1.0"
          },
          body: JSON.stringify({
            title,
            head: sourceBranch,
            base: targetBranch,
            body
          }),
          signal: AbortSignal.timeout(15e3)
        });
        if (resp.ok) {
          const created = await resp.json();
          return { number: created.number, url: created.html_url };
        }
      } catch {
      }
    }
    const ghCreate = await runCmd(
      "gh",
      [
        "pr",
        "create",
        "--head",
        sourceBranch,
        "--base",
        targetBranch,
        "--title",
        title,
        "--body",
        body
      ],
      repoPath,
      2e4
    );
    if (ghCreate.code === 0 && ghCreate.stdout.trim()) {
      const url = ghCreate.stdout.trim().split(/\r?\n/).pop().trim();
      const numMatch = url.match(/\/pull\/(\d+)/);
      return {
        number: numMatch ? Number.parseInt(numMatch[1], 10) : 1,
        url
      };
    }
    throw new Error(
      `Failed to create GitHub PR: ${ghCreate.stderr || "Configure GITHUB_TOKEN or authenticate git/gh."}`
    );
  }
  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      throw new Error(
        "Azure DevOps is disconnected. Reconnect in MoleCode before creating a PR."
      );
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      const apiUrl = `${getAzdoApiBase(forge)}/pullrequests?api-version=7.1`;
      const resp = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: auth.header,
          "Content-Type": "application/json",
          "User-Agent": "MoleCode/1.0"
        },
        body: JSON.stringify({
          sourceRefName: sourceBranch.startsWith("refs/heads/") ? sourceBranch : `refs/heads/${sourceBranch}`,
          targetRefName: targetBranch.startsWith("refs/heads/") ? targetBranch : `refs/heads/${targetBranch}`,
          title,
          description: body
        }),
        signal: AbortSignal.timeout(15e3)
      });
      if (resp.ok) {
        const created = await resp.json();
        return {
          number: created.pullRequestId,
          url: `${forge.webUrl}/pullrequest/${created.pullRequestId}`
        };
      }
    }
    if (forge.orgUrl && forge.project) {
      const azCreate = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "create",
          "--org",
          forge.orgUrl,
          "--project",
          forge.project,
          "--repository",
          forge.repoName,
          "--source-branch",
          sourceBranch,
          "--target-branch",
          targetBranch,
          "--title",
          title,
          "--description",
          body,
          "-o",
          "json"
        ],
        repoPath,
        2e4
      );
      if (azCreate.code === 0 && azCreate.stdout.trim()) {
        const parsed = JSON.parse(azCreate.stdout);
        return {
          number: parsed.pullRequestId,
          url: `${forge.webUrl}/pullrequest/${parsed.pullRequestId}`
        };
      }
    }
    throw new Error(
      "Failed to create Azure DevOps PR. Authenticate Git Credential Manager or set AZURE_DEVOPS_EXT_PAT."
    );
  }
  throw new Error("Cannot create a remote Pull Request on a local-only repository without an origin remote.");
}
async function mergeForgePullRequest(params) {
  const { repoPath, forge, prNumber, mergeMethod = "squash" } = params;
  if (forge.provider === "github") {
    if (isProviderDisconnected("github")) {
      throw new Error("GitHub is disconnected. Reconnect in MoleCode before merging a PR.");
    }
    const auth = await resolveGitHubAuth(forge.host, repoPath);
    if (auth.token) {
      const apiUrl = `${getGitHubApiBase(forge.host)}/repos/${forge.ownerOrOrg}/${forge.repoName}/pulls/${prNumber}/merge`;
      const resp = await fetch(apiUrl, {
        method: "PUT",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json",
          "User-Agent": "MoleCode/1.0"
        },
        body: JSON.stringify({ merge_method: mergeMethod }),
        signal: AbortSignal.timeout(15e3)
      });
      if (resp.ok) {
        return {
          merged: true,
          message: `Merged GitHub PR #${prNumber} (${mergeMethod}).`
        };
      }
      const errText = await resp.text();
      throw new Error(`GitHub merge refused (HTTP ${resp.status}): ${errText.slice(0, 180)}`);
    }
    const flag = mergeMethod === "rebase" ? "--rebase" : mergeMethod === "merge" ? "--merge" : "--squash";
    const ghMerge = await runCmd(
      "gh",
      ["pr", "merge", String(prNumber), flag],
      repoPath,
      2e4
    );
    if (ghMerge.code === 0) {
      return {
        merged: true,
        message: `Merged GitHub PR #${prNumber} via gh CLI.`
      };
    }
    throw new Error(
      `Failed to merge GitHub PR #${prNumber}: ${ghMerge.stderr || "Authentication required."}`
    );
  }
  if (forge.provider === "azdo") {
    if (isProviderDisconnected("azdo")) {
      throw new Error(
        "Azure DevOps is disconnected. Reconnect in MoleCode before merging a PR."
      );
    }
    const auth = await resolveAzdoAuth(forge.host, forge.ownerOrOrg, repoPath);
    if (auth.header) {
      const prApiUrl = `${getAzdoApiBase(forge)}/pullrequests/${prNumber}?api-version=7.1`;
      const getResp = await fetch(prApiUrl, {
        headers: {
          Accept: "application/json",
          Authorization: auth.header,
          "User-Agent": "MoleCode/1.0"
        },
        signal: AbortSignal.timeout(1e4)
      });
      if (!getResp.ok) {
        throw new Error(`Unable to read Azure DevOps PR #${prNumber} (HTTP ${getResp.status}).`);
      }
      const prInfo = await getResp.json();
      const mergeStrategy = mergeMethod === "rebase" ? "rebase" : mergeMethod === "merge" ? "noFastForward" : "squash";
      const patchResp = await fetch(prApiUrl, {
        method: "PATCH",
        headers: {
          Accept: "application/json",
          Authorization: auth.header,
          "Content-Type": "application/json",
          "User-Agent": "MoleCode/1.0"
        },
        body: JSON.stringify({
          status: "completed",
          lastMergeSourceCommit: prInfo.lastMergeSourceCommit,
          completionOptions: {
            mergeStrategy
          }
        }),
        signal: AbortSignal.timeout(15e3)
      });
      if (patchResp.ok) {
        return {
          merged: true,
          message: `Completed Azure DevOps PR #${prNumber} (${mergeMethod}).`
        };
      }
      const errText = await patchResp.text();
      throw new Error(`Azure DevOps merge refused (HTTP ${patchResp.status}): ${errText.slice(0, 180)}`);
    }
    if (forge.orgUrl) {
      const azMerge = await runCmd(
        "az",
        [
          "repos",
          "pr",
          "update",
          "--id",
          String(prNumber),
          "--org",
          forge.orgUrl,
          "--status",
          "completed",
          "-o",
          "json"
        ],
        repoPath,
        2e4
      );
      if (azMerge.code === 0) {
        return {
          merged: true,
          message: `Completed Azure DevOps PR #${prNumber}.`
        };
      }
    }
    throw new Error("Azure DevOps authentication required to complete PR.");
  }
  throw new Error("Repository has no connected GitHub or Azure DevOps remote.");
}
function invalidateConnectedAccountsCache() {
  connectedAccountsCache = null;
}
function normalizeGitHubHost(raw) {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).host;
    } catch {
    }
  }
  return trimmed.replace(/^https?:\/\//i, "").replace(/\/+.*$/, "").trim();
}
function normalizeAzdoOrgUrl(raw) {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return void 0;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    const parsed = parseForgeUrlOrRemote(trimmed);
    if (parsed?.forge.provider === "azdo" && parsed.forge.orgUrl) {
      return parsed.forge.orgUrl.replace(/\/+$/, "");
    }
    return trimmed;
  }
  const slug = trimmed.replace(/^\/+|\/+$/g, "");
  if (!slug) {
    return void 0;
  }
  return `https://dev.azure.com/${encodeURIComponent(slug)}`;
}
function parseAzdoHostAndOrgPath(orgUrl, repoForge) {
  if (orgUrl) {
    try {
      const parsed = new URL(orgUrl);
      const firstSeg = parsed.pathname.replace(/^\/+|\/+$/g, "").split("/")[0];
      return {
        host: parsed.hostname,
        orgPath: firstSeg ? decodeURIComponent(firstSeg) : ""
      };
    } catch {
    }
  }
  if (repoForge?.provider === "azdo") {
    return {
      host: repoForge.host || "dev.azure.com",
      orgPath: repoForge.ownerOrOrg || ""
    };
  }
  return { host: "dev.azure.com", orgPath: "" };
}
function escapeSvgText(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function buildFallbackAvatarUrl(name, email) {
  const cleanEmail = email?.trim().toLowerCase();
  if (cleanEmail && cleanEmail.includes("@")) {
    const md5 = crypto4.createHash("md5").update(cleanEmail).digest("hex");
    return `https://www.gravatar.com/avatar/${md5}?s=80&d=identicon`;
  }
  const cleanName = name?.trim();
  if (!cleanName) {
    return void 0;
  }
  const parts = cleanName.split(/[\s._@-]+/).filter(Boolean);
  const initials = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : cleanName.slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="#2563eb"/><text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-size="30" font-weight="600">${escapeSvgText(initials)}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
async function readGitUserIdentity(cwd) {
  const [nameRes, emailRes] = await Promise.all([
    runCmd("git", ["config", "user.name"], cwd, 2e3),
    runCmd("git", ["config", "user.email"], cwd, 2e3)
  ]);
  const name = nameRes.code === 0 ? nameRes.stdout.trim() : "";
  const email = emailRes.code === 0 ? emailRes.stdout.trim() : "";
  return {
    ...name ? { name } : {},
    ...email ? { email } : {}
  };
}
async function resolveGitHubConnectedProfile(params) {
  const {
    cwd,
    repoForge,
    settings,
    hasExplicitSettings,
    fetchFn,
    hasCustomFetch
  } = params;
  const forgesRec = settings.forges;
  const configuredHost = normalizeGitHubHost(
    (typeof forgesRec.githubHost === "string" ? forgesRec.githubHost : void 0) ?? settings.forges.githubEnterpriseHost
  );
  const repoHost = repoForge.provider === "github" ? normalizeGitHubHost(repoForge.host) : "";
  const githubHost = configuredHost || repoHost || "github.com";
  if (settings.forges.disconnectedProviders?.github === true) {
    return {
      provider: "github",
      connected: false,
      disconnectedByUser: true,
      authSource: "signed-out",
      hostOrOrg: githubHost
    };
  }
  const storedToken = hasExplicitSettings ? settings.forges.githubToken?.trim() : readStoredTokens().githubToken?.trim();
  const auth = hasExplicitSettings && storedToken ? { token: storedToken, source: "env" } : await resolveGitHubAuth(githubHost, cwd);
  if (auth.source === "unauthenticated") {
    return {
      provider: "github",
      connected: false,
      disconnectedByUser: false,
      hostOrOrg: githubHost,
      authSource: "unauthenticated"
    };
  }
  const authSource = auth.source === "env" ? storedToken ? "token" : "env" : auth.source;
  let apiUnreachable = false;
  if (auth.token) {
    try {
      const resp = await fetchFn(`${getGitHubApiBase(githubHost)}/user`, {
        method: "GET",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${auth.token}`,
          "User-Agent": "MoleCode/1.0",
          "X-GitHub-Api-Version": "2022-11-28"
        },
        signal: AbortSignal.timeout(4500)
      });
      if (resp.ok) {
        const user = await resp.json();
        if (user.login) {
          const avatarUrl = user.avatar_url || `https://github.com/${user.login}.png?size=80`;
          const profileUrl = user.html_url || `https://${githubHost}/${user.login}`;
          return {
            provider: "github",
            connected: true,
            disconnectedByUser: false,
            login: user.login,
            ...user.name ? { name: user.name } : {},
            ...user.email ? { email: user.email } : {},
            avatarUrl,
            profileUrl,
            hostOrOrg: githubHost,
            authSource
          };
        }
      }
    } catch {
      apiUnreachable = true;
    }
  }
  const shouldTryGhCli = !hasCustomFetch && (apiUnreachable || auth.source === "gh-cli" || !auth.token);
  if (shouldTryGhCli) {
    const ghArgs = githubHost.toLowerCase() === "github.com" ? [
      "api",
      "user",
      "--jq",
      "{login:.login,name:.name,email:.email,avatarUrl:.avatar_url,profileUrl:.html_url}"
    ] : [
      "api",
      "--hostname",
      githubHost,
      "user",
      "--jq",
      "{login:.login,name:.name,email:.email,avatarUrl:.avatar_url,profileUrl:.html_url}"
    ];
    const ghUserRes = await runCmd("gh", ghArgs, cwd, 3500);
    if (ghUserRes.code === 0 && ghUserRes.stdout.trim()) {
      try {
        const parsed = JSON.parse(ghUserRes.stdout);
        if (parsed.login) {
          const avatarUrl = parsed.avatarUrl || `https://github.com/${parsed.login}.png?size=80`;
          const profileUrl = parsed.profileUrl || `https://${githubHost}/${parsed.login}`;
          return {
            provider: "github",
            connected: true,
            disconnectedByUser: false,
            login: parsed.login,
            ...parsed.name ? { name: parsed.name } : {},
            ...parsed.email ? { email: parsed.email } : {},
            avatarUrl,
            profileUrl,
            hostOrOrg: githubHost,
            authSource
          };
        }
      } catch {
      }
    }
  }
  const gitUser = await readGitUserIdentity(cwd);
  const fallbackLogin = gitUser.name || (gitUser.email ? gitUser.email.split("@")[0] : void 0);
  const fallbackAvatar = buildFallbackAvatarUrl(gitUser.name, gitUser.email);
  return {
    provider: "github",
    connected: true,
    disconnectedByUser: false,
    ...fallbackLogin ? { login: fallbackLogin } : {},
    ...gitUser.name ? { name: gitUser.name } : {},
    ...gitUser.email ? { email: gitUser.email } : {},
    ...fallbackAvatar ? { avatarUrl: fallbackAvatar } : {},
    hostOrOrg: githubHost,
    authSource
  };
}
async function resolveAzdoConnectedProfile(params) {
  const { cwd, repoForge, settings, hasExplicitSettings, fetchFn } = params;
  const forgesRec = settings.forges;
  const configuredOrgRaw = (typeof forgesRec.azureDevOpsOrgUrl === "string" ? forgesRec.azureDevOpsOrgUrl : void 0) ?? settings.forges.azureDevOpsDefaultOrgUrl;
  const repoOrgUrl = repoForge.provider === "azdo" ? repoForge.orgUrl : void 0;
  const azdoOrgUrl = normalizeAzdoOrgUrl(configuredOrgRaw) ?? normalizeAzdoOrgUrl(repoOrgUrl);
  if (settings.forges.disconnectedProviders?.azdo === true) {
    return {
      provider: "azdo",
      connected: false,
      disconnectedByUser: true,
      authSource: "signed-out",
      ...azdoOrgUrl ? { hostOrOrg: azdoOrgUrl } : {}
    };
  }
  const { host: azHost, orgPath: azOrgPath } = parseAzdoHostAndOrgPath(
    azdoOrgUrl,
    repoForge
  );
  const storedPat = hasExplicitSettings ? settings.forges.azureDevOpsPat?.trim() : readStoredTokens().azdoToken?.trim();
  const auth = hasExplicitSettings && storedPat ? {
    header: `Basic ${Buffer.from(`:${storedPat}`).toString("base64")}`,
    source: "env"
  } : await resolveAzdoAuth(azHost, azOrgPath, cwd);
  if (auth.source === "unauthenticated") {
    return {
      provider: "azdo",
      connected: false,
      disconnectedByUser: false,
      ...azdoOrgUrl ? { hostOrOrg: azdoOrgUrl } : {},
      authSource: "unauthenticated"
    };
  }
  const authSource = auth.source === "env" ? storedPat ? "token" : "env" : auth.source;
  if (auth.header && azdoOrgUrl) {
    const cleanOrgUrl = azdoOrgUrl.replace(/\/+$/, "");
    try {
      const resp = await fetchFn(
        `${cleanOrgUrl}/_apis/connectionData?api-version=7.1-preview`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: auth.header,
            "User-Agent": "MoleCode/1.0"
          },
          signal: AbortSignal.timeout(4500)
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const au = data.authenticatedUser;
        const name = au?.providerDisplayName || au?.customDisplayName || void 0;
        const accountValue = typeof au?.properties?.Account === "string" ? au.properties.Account : au?.properties?.Account?.$value;
        const email = accountValue && accountValue.includes("@") ? accountValue : void 0;
        const login = accountValue || name || void 0;
        const directAvatar = au?.avatarUrl || au?._links?.avatar?.href;
        const avatarUrl = directAvatar || buildFallbackAvatarUrl(name ?? login, email);
        if (login || name) {
          return {
            provider: "azdo",
            connected: true,
            disconnectedByUser: false,
            ...login ? { login } : {},
            ...name ? { name } : {},
            ...email ? { email } : {},
            ...avatarUrl ? { avatarUrl } : {},
            profileUrl: cleanOrgUrl,
            hostOrOrg: cleanOrgUrl,
            authSource
          };
        }
      }
    } catch {
    }
  }
  const gitUser = await readGitUserIdentity(cwd);
  const fallbackLogin = gitUser.email || gitUser.name;
  const fallbackAvatar = buildFallbackAvatarUrl(gitUser.name, gitUser.email);
  return {
    provider: "azdo",
    connected: true,
    disconnectedByUser: false,
    ...fallbackLogin ? { login: fallbackLogin } : {},
    ...gitUser.name ? { name: gitUser.name } : {},
    ...gitUser.email ? { email: gitUser.email } : {},
    ...fallbackAvatar ? { avatarUrl: fallbackAvatar } : {},
    ...azdoOrgUrl ? {
      profileUrl: azdoOrgUrl.replace(/\/+$/, ""),
      hostOrOrg: azdoOrgUrl.replace(/\/+$/, "")
    } : {},
    authSource
  };
}
async function resolveConnectedAccounts(cwdOrOptions, maybeOptions) {
  const opts = typeof cwdOrOptions === "string" ? { ...maybeOptions, cwd: cwdOrOptions } : cwdOrOptions ?? {};
  const cwd = opts.cwd ?? process.cwd();
  const hasExplicitSettings = opts.settings !== void 0;
  const hasCustomFetch = opts.fetchImpl !== void 0;
  const settings = opts.settings ?? loadSettings();
  const fetchFn = opts.fetchImpl ?? fetch;
  const repoForge = opts.forge ?? await detectRepoForge(cwd);
  const cacheKey = [
    getSettingsFilePath(),
    String(getSettingsRevision()),
    cwd,
    repoForge.provider,
    repoForge.host,
    repoForge.orgUrl ?? "",
    String(Boolean(settings.forges.disconnectedProviders?.github)),
    String(Boolean(settings.forges.disconnectedProviders?.azdo))
  ].join("|");
  const canUseCache = !opts.forceRefresh && !hasExplicitSettings && !hasCustomFetch && connectedAccountsCache !== null && connectedAccountsCache.key === cacheKey && Date.now() < connectedAccountsCache.expiresAt;
  if (canUseCache && connectedAccountsCache) {
    return connectedAccountsCache.payload;
  }
  const [github, azdo] = await Promise.all([
    resolveGitHubConnectedProfile({
      cwd,
      repoForge,
      settings,
      hasExplicitSettings,
      fetchFn,
      hasCustomFetch
    }),
    resolveAzdoConnectedProfile({
      cwd,
      repoForge,
      settings,
      hasExplicitSettings,
      fetchFn
    })
  ]);
  const payload = {
    github,
    azdo,
    checkedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (!hasExplicitSettings && !hasCustomFetch) {
    connectedAccountsCache = {
      key: cacheKey,
      expiresAt: Date.now() + CONNECTED_ACCOUNTS_CACHE_TTL_MS,
      payload
    };
  }
  return payload;
}
function startForgeWebLogin(params) {
  const binary = params.provider === "github" ? "gh" : "az";
  const resolved = resolveExecutableInPath(binary, {
    ...params.env ? { env: params.env } : {}
  });
  if (!resolved) {
    const cliLabel = params.provider === "github" ? "GitHub CLI (gh)" : "Azure CLI (az)";
    return {
      webFlowStarted: false,
      message: `${cliLabel} is not installed. Install ${binary} or sign in with a Personal Access Token.`
    };
  }
  const githubHost = normalizeGitHubHost(params.hostOrOrg) || "github.com";
  const args = params.provider === "github" ? ["auth", "login", "--web", "-h", githubHost] : ["login"];
  let spawnFile = resolved;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolved)) {
    const comSpec = process.env.ComSpec ?? process.env.COMSPEC ?? "cmd.exe";
    const escaped = [resolved, ...args].map(
      (arg) => `"${arg.replace(/"/g, '\\"')}"`.replace(/[()%!^"<>&|]/g, "^$&")
    );
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${escaped.join(" ")}"`];
    windowsVerbatimArguments = true;
  }
  try {
    const child = spawn3(spawnFile, spawnArgs, {
      cwd: params.cwd ?? process.cwd(),
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      windowsVerbatimArguments
    });
    child.on("error", () => {
    });
    child.unref();
    const targetDesc = params.provider === "github" ? githubHost : "Azure DevOps";
    return {
      webFlowStarted: true,
      message: `Opened browser sign-in flow for ${targetDesc}. Complete sign-in in your browser.`
    };
  } catch (err) {
    return {
      webFlowStarted: false,
      message: err instanceof Error ? err.message : `Failed to start ${binary} browser login.`
    };
  }
}
var CONNECTED_ACCOUNTS_CACHE_TTL_MS, connectedAccountsCache;
var init_forge = __esm({
  "src/core/forge.ts"() {
    "use strict";
    init_settings_store();
    init_git_utils();
    CONNECTED_ACCOUNTS_CACHE_TTL_MS = 3e4;
    connectedAccountsCache = null;
  }
});

// src/i18n/index.ts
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
var translatorCache, RELATIVE_TIME_STEPS;
var init_i18n = __esm({
  "src/i18n/index.ts"() {
    "use strict";
    init_languages();
    init_translator();
    init_languages();
    init_translator();
    translatorCache = /* @__PURE__ */ new Map();
    RELATIVE_TIME_STEPS = [
      ["second", 60],
      ["minute", 60],
      ["hour", 24],
      ["day", 7],
      ["week", 4.345],
      ["month", 12],
      ["year", Number.POSITIVE_INFINITY]
    ];
  }
});

// src/core/architecture-model.ts
import crypto5 from "node:crypto";
import path9 from "node:path";
function normalizePath(p) {
  return p.replace(/\\/g, "/");
}
function humanizeName(raw) {
  const words = raw.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (words.length === 0) return raw;
  return words.map((w, i) => {
    const low = w.toLowerCase();
    if (ACRONYMS2.has(low)) return low.toUpperCase();
    return i === 0 ? low.charAt(0).toUpperCase() + low.slice(1) : low;
  }).join(" ");
}
function inSentence(name) {
  const first = name.split(" ")[0] ?? "";
  return first.length > 1 && first === first.toUpperCase() ? name : name.charAt(0).toLowerCase() + name.slice(1);
}
function moduleTitle(filePath) {
  const stem = path9.posix.basename(filePath).replace(/\.[^.]+$/, "");
  if (/^(index|main|mod|__init__|program)$/i.test(stem)) {
    const dir = path9.posix.basename(path9.posix.dirname(filePath));
    return SOURCE_ROOT_DIRS.has(dir.toLowerCase()) ? `Package ${stem.toLowerCase()}` : `${humanizeName(dir)} ${stem.toLowerCase()}`;
  }
  return humanizeName(stem);
}
function firstSentence(text, maxChars = 200) {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentence = clean.match(/^(.{12,}?[.!?])(?:\s|$)/)?.[1] ?? clean;
  return sentence.length > maxChars ? `${sentence.slice(0, maxChars - 1).trimEnd()}\u2026` : sentence;
}
function computeArchitectureSignature(repoName, modules) {
  const hash = crypto5.createHash("sha256");
  hash.update("architecture-v2:");
  hash.update(repoName);
  for (const m of [...modules].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) {
    hash.update(`|${m.path}:${m.tooling ? "t" : ""}${m.sharedKernel ? "k" : ""}`);
  }
  return hash.digest("hex").slice(0, 24);
}
function declaresOnlyTypes(node) {
  return !node.isBarrel && node.methods.length === 0 && node.fields.length > 0 && node.fields.every((f) => DECLARATION_ONLY_FIELD_TYPES.has(f.typeName));
}
function findSharedKernel(candidates, dependencies) {
  const kernel = new Set(candidates);
  for (let changed = true; changed; ) {
    changed = false;
    for (const f of Array.from(kernel)) {
      if (Array.from(dependencies.get(f) ?? []).some((g) => !kernel.has(g))) {
        kernel.delete(f);
        changed = true;
      }
    }
  }
  return kernel;
}
function topFolderOf(filePath) {
  const slash = filePath.indexOf("/");
  return slash < 0 ? "" : filePath.slice(0, slash);
}
function findTooling(paths, dependencies, flows, subsystemRoots) {
  const byFolder = /* @__PURE__ */ new Map();
  for (const p of paths) byFolder.set(topFolderOf(p), [...byFolder.get(topFolderOf(p)) ?? [], p]);
  const mainFolder = Array.from(byFolder.entries()).sort((a, b) => b[1].length - a[1].length)[0]?.[0];
  const tooling = /* @__PURE__ */ new Set();
  for (const [folder, files] of byFolder) {
    if (folder === "" || folder === mainFolder || files.length > paths.length * MAX_TOOLING_SHARE) continue;
    const inFolder = new Set(files);
    const usedFromOutside = Array.from(dependencies.entries()).some(
      ([from, targets]) => !inFolder.has(from) && Array.from(targets).some((t) => inFolder.has(t))
    );
    const reachedFromOutside = flows.some(
      (f) => f.modules.some((m) => inFolder.has(m)) && f.modules.some((m) => !inFolder.has(m))
    );
    const inSubsystem = files.some((f) => subsystemRoots.some((root) => f.startsWith(`${root}/`)));
    if (usedFromOutside || reachedFromOutside || inSubsystem) continue;
    files.forEach((f) => tooling.add(f));
  }
  return tooling;
}
function collectArchitectureEvidence(snapshot) {
  const fileOfNode = /* @__PURE__ */ new Map();
  const byPath = /* @__PURE__ */ new Map();
  const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const typeOnlyByPath = /* @__PURE__ */ new Map();
  const presentationVotes = /* @__PURE__ */ new Map();
  for (const node of snapshot.nodes) {
    if (node.kind === "external" || !node.filePath) continue;
    const filePath = normalizePath(node.filePath);
    fileOfNode.set(node.id, filePath);
    let mod = byPath.get(filePath);
    if (!mod) {
      mod = {
        path: filePath,
        nodeIds: [],
        title: moduleTitle(filePath),
        symbols: [],
        diffStatus: node.diffStatus,
        operations: [],
        actions: [],
        drawsScreen: false,
        externalSystems: [],
        presentation: false,
        sharedKernel: false,
        tooling: false
      };
      byPath.set(filePath, mod);
    }
    mod.nodeIds.push(node.id);
    if (node.kind !== "module" && !mod.symbols.includes(node.name)) mod.symbols.push(node.name);
    const authorDoc = node.authorDoc ?? (node.summarySource === "doc" ? node.summary : void 0);
    if (authorDoc && (!mod.doc || node.kind === "module")) {
      mod.doc = firstSentence(authorDoc, 240);
    }
    if (node.kind === "component") mod.drawsScreen = true;
    if (node.isBarrel) mod.reExportsOnly = true;
    if (!mod.triggerKind && node.triggerKind) mod.triggerKind = node.triggerKind;
    if (mod.diffStatus === "unchanged" && node.diffStatus !== "unchanged") mod.diffStatus = node.diffStatus;
    for (const m of node.methods) {
      const offered = m.visibility === "export" || m.visibility === "public";
      if (offered && m.name.length >= 3 && !mod.operations.includes(m.name)) mod.operations.push(m.name);
      const isCheck = m.returnType === "boolean" || /\bis\b/.test(m.returnType ?? "");
      const doesSomething = /^[a-z][a-z0-9]*[A-Z]/.test(m.name) && !isCheck && !/^use[A-Z]/.test(m.name);
      if (offered && doesSomething && !mod.actions.some((a) => a.name === m.name)) {
        mod.actions.push({ name: m.name, callerFiles: [] });
      }
    }
    typeOnlyByPath.set(filePath, (typeOnlyByPath.get(filePath) ?? true) && declaresOnlyTypes(node));
    presentationVotes.set(filePath, (presentationVotes.get(filePath) ?? 0) + (node.layer === "presentation" ? 1 : -1));
  }
  const dependencies = /* @__PURE__ */ new Map();
  for (const edge of snapshot.edges) {
    if (edge.diffStatus === "removed") continue;
    if (edge.kind === "external_io") {
      const mod = byPath.get(fileOfNode.get(edge.source) ?? "");
      const kind = nodeById.get(edge.target)?.externalServiceKind;
      if (mod && kind && !mod.externalSystems.includes(kind)) mod.externalSystems.push(kind);
      continue;
    }
    if (!DEPENDENCY_EDGE_KINDS.has(edge.kind)) continue;
    const from = fileOfNode.get(edge.source);
    const to = fileOfNode.get(edge.target);
    if (!from || !to || from === to) continue;
    if (edge.kind === "calls" && edge.targetMethod) {
      const action = byPath.get(to)?.actions.find((a) => a.name === edge.targetMethod);
      if (action && !action.callerFiles.includes(from)) action.callerFiles.push(from);
    }
    const set = dependencies.get(from) ?? /* @__PURE__ */ new Set();
    set.add(to);
    dependencies.set(from, set);
  }
  const flows = (snapshot.scenarios ?? []).map((sc) => {
    const files = /* @__PURE__ */ new Set();
    for (const st of sc.steps) {
      for (const nodeId of [st.nodeId, ...st.collaboratorNodeIds]) {
        const f = fileOfNode.get(nodeId);
        if (f) files.add(f);
      }
    }
    return { id: sc.id, title: sc.title, story: sc.story, modules: Array.from(files) };
  });
  const kernel = findSharedKernel(
    new Set(Array.from(typeOnlyByPath.entries()).filter(([, only]) => only).map(([p]) => p)),
    dependencies
  );
  const subsystems = (snapshot.subsystems ?? []).map((s) => ({ id: s.id, name: s.name, rootPath: s.rootPath }));
  const tooling = findTooling(Array.from(byPath.keys()), dependencies, flows, subsystems.map((s) => s.rootPath));
  for (const mod of byPath.values()) {
    mod.presentation = (presentationVotes.get(mod.path) ?? 0) > 0;
    mod.sharedKernel = kernel.has(mod.path);
    mod.tooling = tooling.has(mod.path);
    mod.operations = mod.operations.slice(0, 8);
  }
  const modules = Array.from(byPath.values()).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return {
    repoName: snapshot.target.repoName,
    projectPurpose: snapshot.mainFlow.narrative || void 0,
    modules,
    dependencies,
    flows,
    subsystems,
    ...isLanguageCode(snapshot.language) ? { language: snapshot.language } : {},
    signature: computeArchitectureSignature(snapshot.target.repoName, modules)
  };
}
function countDependencies(dependencies, fromFiles, toFiles) {
  const usedTargets = /* @__PURE__ */ new Map();
  for (const f of fromFiles) {
    for (const g of dependencies.get(f) ?? []) {
      if (toFiles.has(g)) usedTargets.set(g, (usedTargets.get(g) ?? 0) + 1);
    }
  }
  return usedTargets;
}
function joinNames(names, t, maxNamed = 2) {
  if (names.length <= maxNamed) return t.formatList(names);
  return t("fallback.common.namesAndMore", { names: names.slice(0, maxNamed).join(", "), count: names.length - maxNamed });
}
function joinTerms(names, t, maxNamed = 2) {
  if (names.length <= maxNamed) return names.join(", ");
  return t("fallback.common.namesAndMore", { names: names.slice(0, maxNamed).join(", "), count: names.length - maxNamed });
}
function splitWords(text) {
  return text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 2);
}
function moduleVocabulary(m) {
  return splitWords(
    [
      m.path,
      m.title,
      ...m.symbols,
      ...m.operations,
      ...m.actions.map((a) => a.name),
      m.doc ?? "",
      m.triggerKind ? ENTRY_KIND_LABELS[m.triggerKind] : "",
      ...m.externalSystems.map((k) => EXTERNAL_SYSTEM_LABELS[k])
    ].join(" ")
  );
}
function commonPrefixLength(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  return i;
}
function sameWordFamily(a, b) {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  const common = commonPrefixLength(a, b);
  if (shorter >= 3 && common === shorter) return true;
  return shorter >= 5 && common >= Math.max(4, shorter - 2);
}
function describeCall(evidence, usedTargets, t) {
  const titleByPath = new Map(evidence.modules.map((m) => [m.path, m.title]));
  const names = Array.from(usedTargets.entries()).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([p]) => inSentence(titleByPath.get(p) ?? p));
  return t("fallback.architecture.usesIts", { names: joinNames(names, t), terms: joinTerms(names, t) });
}
function toolingDraft(evidence, t) {
  const tooling = evidence.modules.filter((m) => m.tooling);
  if (tooling.length === 0) return null;
  return {
    id: TOOLING_LAYER_ID,
    name: t("fallback.architecture.toolingName"),
    purpose: t("fallback.architecture.toolingPurpose", {
      files: joinNames(
        tooling.map((m) => path9.posix.basename(m.path)),
        t,
        3
      )
    }),
    kind: "tooling",
    units: tooling.map((m) => m.path)
  };
}
function finalizeArchitecture(productDraft, evidence, productUnitFiles, source) {
  const t = createTranslator(evidence.language ?? DEFAULT_LANGUAGE);
  const tooling = toolingDraft(evidence, t);
  const draft = productDraft;
  const unitFiles = new Map(productUnitFiles);
  for (const u of tooling?.units ?? []) unitFiles.set(u, [u]);
  const kernel = new Set(evidence.modules.filter((m) => m.sharedKernel).map((m) => m.path));
  const callTargets = (files) => new Set(Array.from(files).filter((f) => !kernel.has(f)));
  const filesOf = /* @__PURE__ */ new Map();
  const collect = (layer) => {
    const files = layer.children && layer.children.length > 0 ? layer.children.flatMap(collect) : (layer.units ?? []).flatMap((u) => unitFiles.get(u) ?? []);
    filesOf.set(layer, files);
    return files;
  };
  draft.forEach(collect);
  const build = (siblings, depth, parentId) => {
    const siblingFiles = siblings.map((s) => new Set(filesOf.get(s) ?? []));
    return siblings.map((layer, i) => {
      const files = filesOf.get(layer) ?? [];
      const fileSet = siblingFiles[i];
      const draftedWhy = new Map((layer.calls ?? []).map((c) => [c.toLayerId, c.why]));
      const calls = [];
      siblings.forEach((other, j) => {
        if (j === i) return;
        const used = countDependencies(evidence.dependencies, fileSet, callTargets(siblingFiles[j]));
        if (used.size === 0) return;
        let weight = 0;
        for (const n of used.values()) weight += n;
        calls.push({
          toLayerId: other.id,
          why: draftedWhy.get(other.id) || describeCall(evidence, used, t),
          weight
        });
      });
      const children = layer.children && layer.children.length > 0 ? build(layer.children, depth + 1, layer.id) : [];
      const leafModules = children.length > 0 ? [] : [...files].sort();
      const sharedKernel = leafModules.filter((f) => kernel.has(f));
      return {
        id: layer.id,
        name: layer.name,
        purpose: layer.purpose,
        depth,
        ...parentId ? { parentId } : {},
        ...layer.kind === "tooling" ? { kind: "tooling", hiddenByDefault: true } : {},
        children,
        childCount: children.length,
        modules: leafModules,
        ...sharedKernel.length > 0 ? { sharedKernel } : {},
        moduleCount: files.length,
        flows: evidence.flows.filter((f) => f.modules.some((m) => fileSet.has(m))).map((f) => f.id),
        calls
      };
    });
  };
  if (tooling) collect(tooling);
  const toolingNode = tooling ? build([tooling], 0, void 0)[0] : void 0;
  return {
    source,
    signature: evidence.signature,
    language: t.language,
    layers: build(draft, 0, void 0),
    ...toolingNode ? { tooling: toolingNode } : {}
  };
}
function* walkArchitecture(layers) {
  for (const layer of layers) {
    yield layer;
    yield* walkArchitecture(layer.children);
  }
}
function findArchitectureLayer(model, layerId) {
  if (!model) return void 0;
  for (const layer of walkArchitecture(model.tooling ? [...model.layers, model.tooling] : model.layers)) {
    if (layer.id === layerId) return layer;
  }
  return void 0;
}
function filesInLayer(layer) {
  if (layer.children.length === 0) return layer.modules;
  return layer.children.flatMap(filesInLayer);
}
function trimArchitectureLayers(layers, levels) {
  return layers.map((layer) => ({
    ...layer,
    children: levels > 1 ? trimArchitectureLayers(layer.children, levels - 1) : []
  }));
}
function trimArchitecture(model, levels) {
  return model ? {
    ...model,
    layers: trimArchitectureLayers(model.layers, levels),
    ...model.tooling ? { tooling: trimArchitectureLayers([model.tooling], levels)[0] } : {}
  } : void 0;
}
function buildArchitectureLayerDetail(snapshot, layerId, overlays) {
  const model = snapshot.architecture;
  if (!model) return null;
  const isRoot = layerId === ARCHITECTURE_ROOT_ID;
  const layer = isRoot ? void 0 : findArchitectureLayer(model, layerId);
  if (!isRoot && !layer) return null;
  const scopeLayers = isRoot ? model.layers : layer.children;
  const scopeRoots = isRoot ? model.layers : [layer];
  const nodesByFile = /* @__PURE__ */ new Map();
  for (const n of snapshot.nodes) {
    if (n.kind === "external" || !n.filePath) continue;
    const p = normalizePath(n.filePath);
    const list = nodesByFile.get(p) ?? [];
    list.push({ id: n.id, diffStatus: n.diffStatus });
    nodesByFile.set(p, list);
  }
  const modules = [];
  const flowIds = /* @__PURE__ */ new Set();
  for (const top of scopeRoots) {
    for (const l of walkArchitecture([top])) {
      l.flows.forEach((f) => flowIds.add(f));
      if (l.children.length > 0) continue;
      for (const p of l.modules) {
        const fileNodes = nodesByFile.get(p) ?? [];
        modules.push({
          path: p,
          title: moduleTitle(p),
          nodeIds: fileNodes.map((n) => n.id),
          diffStatus: fileNodes.find((n) => n.diffStatus !== "unchanged")?.diffStatus ?? "unchanged",
          leafId: l.id
        });
      }
    }
  }
  const flows = (snapshot.scenarios ?? []).filter((sc) => flowIds.has(sc.id)).map((sc) => ({ id: sc.id, title: sc.title, triggerKind: sc.triggerKind }));
  let layerSummary = null;
  if (layer) {
    const { children: _children, ...rest } = layer;
    layerSummary = rest;
  }
  return {
    layer: layerSummary,
    children: trimArchitectureLayers(scopeLayers, 1),
    calls: layer?.calls ?? [],
    flows,
    modules,
    overlays
  };
}
var TOOLING_LAYER_ID, EXTERNAL_SYSTEM_LABELS, ENTRY_KIND_LABELS, ARCHITECTURE_ROOT_ID, DEPENDENCY_EDGE_KINDS, ACRONYMS2, SOURCE_ROOT_DIRS, DECLARATION_ONLY_FIELD_TYPES, MAX_TOOLING_SHARE, GroundingVocabulary;
var init_architecture_model = __esm({
  "src/core/architecture-model.ts"() {
    "use strict";
    init_i18n();
    TOOLING_LAYER_ID = "tooling";
    EXTERNAL_SYSTEM_LABELS = {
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
    };
    ENTRY_KIND_LABELS = {
      http_route: "HTTP",
      cli_command: "CLI",
      mcp_tool: "MCP",
      event_consumer: "background worker",
      scheduled_job: "scheduled jobs",
      ui_action: "UI",
      orchestrator: "orchestrator"
    };
    ARCHITECTURE_ROOT_ID = "root";
    DEPENDENCY_EDGE_KINDS = /* @__PURE__ */ new Set([
      "calls",
      "imports",
      "injects",
      "implements",
      "layer_bypass"
    ]);
    ACRONYMS2 = /* @__PURE__ */ new Set([
      "api",
      "ui",
      "cli",
      "sdk",
      "mcp",
      "db",
      "sql",
      "http",
      "https",
      "jwt",
      "sso",
      "ai",
      "ml",
      "io",
      "url",
      "json",
      "xml",
      "html",
      "css",
      "dto",
      "id",
      "pr",
      "ci",
      "ssh"
    ]);
    SOURCE_ROOT_DIRS = /* @__PURE__ */ new Set(["", ".", "src", "lib", "source", "app", "pkg"]);
    DECLARATION_ONLY_FIELD_TYPES = /* @__PURE__ */ new Set(["interface", "type", "enum"]);
    MAX_TOOLING_SHARE = 0.2;
    GroundingVocabulary = class {
      words;
      constructor(words) {
        this.words = new Set(words);
      }
      has(word) {
        if (this.words.has(word)) return true;
        for (const w of this.words) if (sameWordFamily(w, word)) return true;
        return false;
      }
    };
  }
});

// src/core/language.ts
function systemLocales(env = process.env) {
  const posixLocales = [env.LC_ALL, env.LC_MESSAGES, env.LANG, env.LANGUAGE?.split(":")[0]];
  let icuLocale;
  try {
    icuLocale = Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    icuLocale = void 0;
  }
  return [...posixLocales, icuLocale].filter(
    (locale) => typeof locale === "string" && locale.trim().length > 0 && !/^(c|posix)([._@]|$)/i.test(locale.trim())
  );
}
function detectSystemLanguage(env) {
  return detectLanguage(systemLocales(env));
}
function resolvePreferredLanguage(preference, env) {
  return resolveLanguage(preference, systemLocales(env));
}
function languageDisplayName(code) {
  const { englishName, nativeName } = getLanguage(code);
  return englishName === nativeName ? englishName : `${englishName} (${nativeName})`;
}
function renderLanguageInstruction(code) {
  const name = languageDisplayName(code);
  return [
    `Write every explanation (names, titles, purposes, stories, reasons and answers) in ${name}.`,
    `Write natural, native-quality ${getLanguage(code).englishName}, the way a native senior engineer would write it, not a translation from English.`,
    "Keep code identifiers, file paths, API names and quoted code exactly as written, left to right, and keep the technical terms engineers normally say in English (such as PR, API, cache) in English. Apart from those terms, never mix languages within a sentence.",
    "JSON keys, ids and other structured values stay exactly as specified."
  ].join(" ");
}
var init_language = __esm({
  "src/core/language.ts"() {
    "use strict";
    init_i18n();
  }
});

// src/core/agent-bridge.ts
import { randomUUID as randomUUID3 } from "node:crypto";
import fs8 from "node:fs";
import os5 from "node:os";
import path10 from "node:path";
function invalidateCapabilitiesCache() {
  authProbeCache = null;
}
async function commandExists(cmd, cwd) {
  const cached = cliProbeCache.get(cmd);
  if (cached !== void 0) {
    return cached;
  }
  const resolved = resolveExecutableInPath(cmd);
  if (resolved) {
    cliProbeCache.set(cmd, true);
    return true;
  }
  const res = await runCmd(cmd, ["--version"], cwd, 3500);
  const ok = res.code === 0;
  cliProbeCache.set(cmd, ok);
  return ok;
}
async function detectEnvironmentCapabilities(cwd, forge) {
  const [gitOk, copilotOk, claudeOk, codexOk, geminiOk, cursorOk, aiderOk, npxOk] = await Promise.all([
    commandExists("git", cwd),
    commandExists("copilot", cwd),
    commandExists("claude", cwd),
    commandExists("codex", cwd),
    commandExists("gemini", cwd),
    commandExists("cursor-agent", cwd),
    commandExists("aider", cwd),
    commandExists("npx", cwd)
  ]);
  const cacheKey = `${forge.provider}:${forge.host}:${forge.ownerOrOrg}`;
  let ghSource = "unauthenticated";
  let azSource = "unauthenticated";
  if (authProbeCache && authProbeCache.key === cacheKey && Date.now() < authProbeCache.expiresAt) {
    ghSource = authProbeCache.ghSource;
    azSource = authProbeCache.azSource;
  } else {
    const ghAuthPromise = resolveGitHubAuth(
      forge.provider === "github" ? forge.host : "github.com",
      cwd
    );
    const azAuthPromise = forge.provider === "azdo" ? resolveAzdoAuth(forge.host, forge.ownerOrOrg, cwd) : Promise.resolve({
      source: process.env.MOLECODE_AZDO_TOKEN || process.env.AZURE_DEVOPS_EXT_PAT || process.env.AZDO_PAT || process.env.SYSTEM_ACCESSTOKEN ? "env" : "unauthenticated"
    });
    const [ghAuth, azAuth] = await Promise.all([ghAuthPromise, azAuthPromise]);
    ghSource = ghAuth.source;
    azSource = azAuth.source;
    authProbeCache = {
      key: cacheKey,
      expiresAt: Date.now() + 6e4,
      ghSource,
      azSource
    };
  }
  const openAiKey = Boolean(
    process.env.OPENAI_API_KEY?.trim() || loadSettings().ai.openai.apiKey
  );
  const anthropicKey = Boolean(
    process.env.ANTHROPIC_API_KEY?.trim() || loadSettings().ai.anthropic.apiKey
  );
  const githubModelsToken = Boolean(
    process.env.GITHUB_TOKEN?.trim() || ghSource !== "unauthenticated"
  );
  let preferredProvider = "deterministic-structural";
  if (copilotOk) preferredProvider = "copilot-cli";
  else if (claudeOk) preferredProvider = "claude-cli";
  else if (codexOk) preferredProvider = "codex-cli";
  else if (geminiOk) preferredProvider = "gemini-cli";
  else if (cursorOk) preferredProvider = "cursor-agent";
  else if (anthropicKey) preferredProvider = "anthropic-api";
  else if (openAiKey) preferredProvider = "openai-api";
  return {
    platform: process.platform,
    gitAvailable: gitOk,
    agents: {
      copilotCli: copilotOk,
      claudeCli: claudeOk,
      codexCli: codexOk,
      geminiCli: geminiOk,
      cursorAgent: cursorOk,
      aider: aiderOk,
      openAiKey,
      anthropicKey,
      githubModelsToken,
      mcpHostReady: true,
      preferredProvider
    },
    forges: {
      githubAuth: ghSource,
      azdoAuth: azSource,
      azdoMcpAvailable: npxOk
    }
  };
}
function firstLines(text, maxLines) {
  const lines = text.split(/\r?\n/);
  return lines.length > maxLines ? `${lines.slice(0, maxLines).join("\n")}
\u2026` : text;
}
function codeFenceLanguage(filePath) {
  return path10.extname(filePath).replace(/^\./, "") || "text";
}
function buildScenarioContext(snapshot, scenario, t) {
  const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const steps = scenario.steps.map((step) => {
    const node = nodeById.get(step.nodeId);
    return {
      step,
      location: `${step.filePath}:${step.startLine}-${step.endLine}`,
      codeSnippet: step.codeSnippet ?? node?.codeSnippet,
      diffHunk: step.diffHunk ?? node?.diffHunk
    };
  });
  const referencedFiles = Array.from(
    new Set(
      steps.map(({ step }) => step.filePath).filter((f) => f && f !== "external")
    )
  );
  const stepSections = steps.map(
    ({ step, location, codeSnippet, diffHunk }) => [
      `Step ${step.order}: ${step.title} (${step.role}, diff: ${step.diffStatus}) at ${location}`,
      `What it does: ${step.story}`,
      step.behavioralChange ? `Behavioral change: ${step.behavioralChange}` : "",
      codeSnippet ? `Source Code:
${firstLines(codeSnippet, MAX_PROMPT_SNIPPET_LINES)}` : "",
      diffHunk ? `Git Diff Hunk:
${firstLines(diffHunk, MAX_PROMPT_SNIPPET_LINES)}` : ""
    ].filter(Boolean).join("\n")
  );
  const contextMarkdown = [
    `Selected Flow: ${scenario.title} [${scenario.triggerLabel}] (diff: ${scenario.diffStatus})`,
    `Story: ${scenario.story} ${scenario.outcome}`.trim(),
    scenario.behavioralDiffSummary ? `Behavioral diff: ${scenario.behavioralDiffSummary}` : "",
    `Steps (${steps.length}):`,
    ...stepSections
  ].filter(Boolean).join("\n\n");
  const evidence = steps.filter(({ codeSnippet }) => Boolean(codeSnippet)).slice(0, MAX_FALLBACK_EVIDENCE_STEPS).map(
    ({ step, location, codeSnippet }) => `\`${location}\` \u2014 ${step.title}
\`\`\`${codeFenceLanguage(step.filePath)}
${firstLines(
      codeSnippet,
      MAX_FALLBACK_SNIPPET_LINES
    )}
\`\`\``
  );
  const deterministicSummary = [
    `### ${scenario.title}`,
    `${scenario.story} ${scenario.outcome}`.trim(),
    `**${t("fallback.ask.steps", { count: steps.length })}:**
` + steps.map(
      ({ step, location }) => `${step.order}. **${step.title}** (\`${location}\`) \u2014 ${step.story}`
    ).join("\n"),
    evidence.length > 0 ? `**${t("fallback.ask.codeEvidence")}:**

${evidence.join("\n\n")}` : ""
  ].filter(Boolean).join("\n\n");
  return { contextMarkdown, referencedFiles, deterministicSummary };
}
function buildElementContext(snapshot, req, t) {
  const referencedFiles = /* @__PURE__ */ new Set();
  const sections = [
    `Repository: ${snapshot.target.repoName} (${snapshot.target.displayLabel})`,
    `Main System Flow: ${snapshot.mainFlow.narrative}`
  ];
  let deterministicSummary = "";
  const scenario = (snapshot.scenarios ?? []).find((sc) => sc.id === req.elementId);
  const archLayer = scenario ? void 0 : findArchitectureLayer(snapshot.architecture, req.elementId);
  if (scenario) {
    const flowContext = buildScenarioContext(snapshot, scenario, t);
    flowContext.referencedFiles.forEach((f) => referencedFiles.add(f));
    sections.push(flowContext.contextMarkdown);
    deterministicSummary = flowContext.deterministicSummary;
  } else if (archLayer) {
    const files = filesInLayer(archLayer);
    files.slice(0, 24).forEach((f) => referencedFiles.add(f));
    const siblings = (archLayer.parentId ? findArchitectureLayer(snapshot.architecture, archLayer.parentId)?.children : snapshot.architecture?.layers) ?? [];
    const nameOf = (id) => siblings.find((s) => s.id === id)?.name ?? id;
    const callsOut = archLayer.calls.map((c) => `- calls ${nameOf(c.toLayerId)}: ${c.why}`);
    const callsIn = siblings.flatMap(
      (s) => s.calls.filter((c) => c.toLayerId === archLayer.id).map((c) => `- called by ${s.name}: ${c.why}`)
    );
    const callsOutText = archLayer.calls.map(
      (c) => `- ${t("fallback.ask.callsLayer", { name: nameOf(c.toLayerId), why: c.why })}`
    );
    const callsInText = siblings.flatMap(
      (s) => s.calls.filter((c) => c.toLayerId === archLayer.id).map((c) => `- ${t("fallback.ask.calledByLayer", { name: s.name, why: c.why })}`)
    );
    const flows = (snapshot.scenarios ?? []).filter((sc) => archLayer.flows.includes(sc.id));
    sections.push(
      `Selected Architecture Layer: ${archLayer.name}`,
      `Purpose: ${archLayer.purpose}`,
      `Calls:
${[...callsOut, ...callsIn].join("\n") || "- none"}`,
      `Modules (${files.length}): ${files.slice(0, 40).join(", ")}`,
      `Flows through it (${flows.length}):
` + flows.slice(0, 8).map((sc) => `- ${sc.title}: ${sc.story}`).join("\n")
    );
    deterministicSummary = `### ${archLayer.name}

${archLayer.purpose}

` + (callsOutText.length + callsInText.length > 0 ? `**${t("fallback.ask.calls")}:**
${[...callsOutText, ...callsInText].join("\n")}

` : "") + `**${t("fallback.ask.modules", { count: files.length })}:** ${files.slice(0, 12).map((f) => `\`${f}\``).join(", ")}`;
  } else if (req.elementId === "system") {
    const scenarios = snapshot.scenarios ?? [];
    for (const sc of scenarios.slice(0, 5)) {
      for (const st of sc.steps.slice(0, 4)) {
        if (st.filePath && st.filePath !== "external") {
          referencedFiles.add(st.filePath);
        }
      }
    }
    sections.push(
      `End-to-End Scenarios (${scenarios.length}):
` + scenarios.slice(0, 6).map(
        (sc) => `- ${sc.title} [${sc.triggerLabel}] (${sc.diffStatus}): ${sc.story}`
      ).join("\n"),
      `Active Improvements (${snapshot.improvements.length}):
` + snapshot.improvements.slice(0, 5).map((imp) => `- [${imp.severity}] ${imp.title}: ${imp.whatToChange}`).join("\n")
    );
    deterministicSummary = `### ${t("fallback.ask.systemOverview", { repo: snapshot.target.repoName })}

${snapshot.mainFlow.narrative}

` + (scenarios.length > 0 ? `**${t("fallback.ask.primaryFlows")}:**
` + scenarios.slice(0, 4).map((sc) => `- **${sc.title}** \u2014 ${sc.story}`).join("\n") : "");
  } else if (req.elementType === "stage") {
    const stage = snapshot.mainFlow.stages.find((s) => s.id === req.elementId);
    if (stage) {
      stage.primaryFiles.forEach((f) => referencedFiles.add(f));
      const stageNodes = snapshot.nodes.filter((n) => stage.nodeIds.includes(n.id));
      sections.push(
        `Selected Main Flow Stage: ${stage.title} (${stage.layer})`,
        `Description: ${stage.description}`,
        `Primary Files: ${stage.primaryFiles.join(", ")}`,
        `Components (${stageNodes.length}):
` + stageNodes.slice(0, 12).map((n) => `- ${n.name} [${n.diffStatus}] (${n.filePath}:${n.startLine}): ${n.summary}`).join("\n")
      );
      deterministicSummary = `### ${stage.title}

${stage.description}

**${t("fallback.ask.keyComponents", { count: stageNodes.length })}:**
` + stageNodes.slice(0, 8).map(
        (n) => `- **\`${n.name}\`** (\`${n.filePath}:${n.startLine}\`, ${t("fallback.ask.status")}: \`${n.diffStatus}\`) \u2014 ${n.summary}`
      ).join("\n") + (stage.diffCounts.added + stage.diffCounts.modified + stage.diffCounts.removed > 0 ? `

**${t("fallback.ask.diffImpact")}:** ${t("fallback.ask.diffImpactCounts", {
        added: stage.diffCounts.added,
        modified: stage.diffCounts.modified,
        removed: stage.diffCounts.removed
      })}` : "");
    }
  } else if (req.elementType === "improvement") {
    const imp = snapshot.improvements.find((i) => i.id === req.elementId);
    if (imp) {
      imp.affectedFiles.forEach((f) => referencedFiles.add(f));
      sections.push(
        `Selected Improvement Hotspot: ${imp.title} (Severity: ${imp.severity})`,
        `What to change: ${imp.whatToChange}`,
        `Why it matters: ${imp.whyItMatters}`,
        `Affected files: ${imp.affectedFiles.join(", ")}`
      );
      deterministicSummary = `### \u2728 ${imp.title}

- **${t("fallback.ask.whatToChange")}:** ${imp.whatToChange}
- **${t("fallback.ask.whyItMatters")}:** ${imp.whyItMatters}
- **${t("fallback.ask.affectedFiles")}:** ${imp.affectedFiles.map((f) => `\`${f}\``).join(", ")}`;
    }
  } else if (req.elementType === "edge") {
    const edge = snapshot.edges.find((e) => e.id === req.elementId) ?? (() => {
      const fe = snapshot.mainFlow.edges.find((m) => m.id === req.elementId);
      return fe && fe.underlyingEdgeIds[0] ? snapshot.edges.find((e) => e.id === fe.underlyingEdgeIds[0]) : void 0;
    })();
    if (edge) {
      const src = snapshot.nodes.find((n) => n.id === edge.source);
      const dst = snapshot.nodes.find((n) => n.id === edge.target);
      if (src && src.filePath !== "external") referencedFiles.add(src.filePath);
      if (dst && dst.filePath !== "external") referencedFiles.add(dst.filePath);
      sections.push(
        `Selected Dependency Arrow: ${src?.name ?? edge.source} -> ${dst?.name ?? edge.target}`,
        `Relationship Kind: ${edge.kind} (${edge.label ?? "call"}), Diff Status: ${edge.diffStatus}`,
        src?.codeSnippet ? `Caller Snippet (${src.filePath}):
${src.codeSnippet}` : "",
        dst?.codeSnippet ? `Target Snippet (${dst.filePath}):
${dst.codeSnippet}` : ""
      );
      const layerName = (layer) => t("fallback.improvements.layerName", { layer: t(`labels.layers.${layer}`) });
      deterministicSummary = `### ${t("fallback.ask.flowConnection")}: \`${src?.name ?? edge.source}\` \u2192 \`${dst?.name ?? edge.target}\`

- **${t("fallback.ask.kind")}:** \`${edge.kind}\`${edge.viaInterface ? ` (${t("fallback.ask.resolvedViaInterface", { name: `\`${edge.viaInterface}\`` })})` : ""}
- **${t("fallback.ask.callOrTrigger")}:** \`${edge.label ?? t("fallback.ask.dependency")}\`
- **${t("fallback.ask.diffStatus")}:** \`${edge.diffStatus}\`
` + (src ? `- **${t("fallback.ask.source")}:** \`${src.filePath}:${src.startLine}\` (${layerName(src.layer)})
` : "") + (dst ? `- **${t("fallback.ask.target")}:** \`${dst.filePath}:${dst.startLine}\` (${layerName(dst.layer)})` : "");
    }
  } else {
    const node = snapshot.nodes.find((n) => n.id === req.elementId) ?? snapshot.nodes.find((n) => n.methods.some((m) => m.id === req.elementId));
    if (node) {
      if (node.filePath !== "external") referencedFiles.add(node.filePath);
      const inbound = snapshot.edges.filter((e) => e.target === node.id).map((e) => {
        const s = snapshot.nodes.find((n) => n.id === e.source);
        return `${s?.name ?? e.source} (${e.label ?? e.kind})`;
      });
      const outbound = snapshot.edges.filter((e) => e.source === node.id).map((e) => {
        const t2 = snapshot.nodes.find((n) => n.id === e.target);
        return `${t2?.name ?? e.target} (${e.label ?? e.kind})`;
      });
      sections.push(
        `Selected Component: ${node.name} (${node.kind}, layer: ${node.layer}, diff: ${node.diffStatus})`,
        `Location: ${node.filePath}:${node.startLine}-${node.endLine}`,
        `Summary: ${node.summary}`,
        node.diffSummary ? `Diff Summary: ${node.diffSummary}` : "",
        `Inbound Callers (${inbound.length}): ${inbound.join(", ") || "Entrypoint / None"}`,
        `Outbound Calls (${outbound.length}): ${outbound.join(", ") || "Leaf / None"}`,
        `Methods: ${node.methods.map((m) => `${m.signature} [${m.diffStatus}]`).join("; ")}`,
        node.codeSnippet ? `Source Code:
${node.codeSnippet}` : "",
        node.diffHunk ? `Git Diff Hunk:
${node.diffHunk}` : ""
      );
      deterministicSummary = `### \`${node.name}\` (${t("fallback.improvements.layerName", { layer: t(`labels.layers.${node.layer}`) })})

${node.summary}

- **${t("fallback.ask.location")}:** \`${node.filePath}:${node.startLine}-${node.endLine}\`
- **${t("fallback.ask.diffStatus")}:** \`${node.diffStatus}\`${node.diffSummary ? ` \u2014 ${node.diffSummary}` : ""}
- **${t("fallback.ask.inboundCallers", { count: inbound.length })}:** ${inbound.slice(0, 6).join(", ") || t("fallback.ask.topLevelEntrypoint")}
- **${t("fallback.ask.outboundDependencies", { count: outbound.length })}:** ${outbound.slice(0, 6).join(", ") || t("fallback.ask.noneLeaf")}
` + (node.methods.length > 0 ? `- **${t("fallback.ask.methods", { count: node.methods.length })}:** ${node.methods.slice(0, 6).map((m) => `\`${m.signature}\` (${m.diffStatus})`).join(", ")}` : "");
    }
  }
  return {
    contextMarkdown: sections.filter(Boolean).join("\n\n"),
    referencedFiles: Array.from(referencedFiles),
    deterministicFallback: deterministicSummary || t("fallback.ask.structuralContext", { id: `\`${req.elementId}\``, repo: snapshot.target.repoName })
  };
}
async function answerDeepQuestion(snapshot, req, customRunner) {
  const t = createTranslator(req.language);
  const { contextMarkdown, referencedFiles, deterministicFallback } = buildElementContext(snapshot, req, t);
  const fullPrompt = [
    "You are MoleCode, an architectural intelligence assistant.",
    "Answer the developer's question concisely and accurately using ONLY the grounded repository code, call graph, and Git diff context below.",
    renderLanguageInstruction(req.language),
    "Cite exact symbol names and file:line locations where relevant.",
    "",
    "=== GROUNDED GRAPH CONTEXT ===",
    contextMarkdown,
    "",
    "=== DEVELOPER QUESTION ===",
    req.question
  ].join("\n");
  if (customRunner) {
    const answer = await customRunner(fullPrompt, snapshot, req);
    return { answer, provider: "custom-agent", referencedFiles };
  }
  if (process.env.MOLECODE_DISABLE_CLI_AGENT !== "1") {
    try {
      const result = await completePrompt(fullPrompt, {
        cwd: snapshot.target.repoPath,
        timeoutMs: DEEP_QUESTION_TIMEOUT_MS
      });
      if (result.text.trim()) {
        return {
          answer: result.text.trim(),
          provider: result.providerUsed,
          referencedFiles
        };
      }
    } catch {
    }
  }
  return {
    answer: `${deterministicFallback}

> **${t("fallback.ask.question")}:** ${req.question}
> *${t("fallback.ask.synthesizedNote")}*`,
    provider: "deterministic-structural",
    referencedFiles
  };
}
function buildPrDescriptionWithAssessment(commitSha, items, forge) {
  const bulletSummary = items.map(
    (item) => `- **${item.targetLabel}**${item.filePath ? ` (\`${item.filePath}\`)` : ""}: ${item.instruction}`
  ).join("\n");
  if (forge.provider !== "github") {
    return [
      "## Summary",
      "Automated architectural update generated from interactive **MoleCode** graph review.",
      "",
      "### Applied Graph Instructions",
      bulletSummary
    ].join("\n");
  }
  return [
    "<!-- copilot-assessment:v1 -->",
    "### Agent assessment",
    "",
    "Self-reported assessment, not an independent review.",
    "",
    `Assessed revision: \`${commitSha}\``,
    "",
    "| Dimension | Assessment | Rationale |",
    "|---|---|---|",
    "| Change confidence | 8/10 | \u2191 Changes were generated against grounded MoleCode call-graph and file-span context in an isolated Git worktree.<br>\u2193 Downstream runtime integration and CI checks remain pending review. |",
    "<!-- /copilot-assessment -->",
    "",
    "## MoleCode Visual Architecture Update",
    "",
    bulletSummary
  ].join("\n");
}
function slugifyBranchSegment(text) {
  const clean = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28);
  return clean || "graph-update";
}
async function executeAgentChanges(snapshot, req, onProgress, customApplier) {
  const runId = randomUUID3().slice(0, 8);
  const items = [];
  if (req.items && req.items.length > 0) {
    items.push(...req.items);
  }
  if (req.improvementId) {
    const imp = snapshot.improvements.find((i) => i.id === req.improvementId);
    if (imp) {
      items.push({
        id: imp.id,
        targetType: "improvement",
        targetId: imp.id,
        targetLabel: imp.title,
        filePath: imp.affectedFiles[0],
        instruction: imp.suggestedPrompt,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
  }
  if (req.directInstruction) {
    items.push({
      id: `direct-${runId}`,
      ...req.directInstruction,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  if (items.length === 0 && snapshot.pinnedChanges.length > 0) {
    items.push(...snapshot.pinnedChanges);
  }
  if (items.length === 0) {
    throw new Error("No change instructions or improvement cards selected to apply.");
  }
  const state = {
    runId,
    status: "running",
    mode: req.mode,
    startedAt: (/* @__PURE__ */ new Date()).toISOString(),
    step: "Preparing architectural context...",
    logs: [`Queued ${items.length} graph change instruction(s).`]
  };
  const emit = (step, logLine) => {
    state.step = step;
    if (logLine) state.logs.push(logLine);
    onProgress({ ...state, logs: [...state.logs] });
  };
  emit(state.step);
  const agentPrompt = [
    "Apply the following architectural/code modifications cleanly and minimally in this repository.",
    "Preserve existing behavior outside the requested scope and keep imports/types valid.",
    "",
    ...items.map(
      (item, idx) => `${idx + 1}. Target: ${item.targetLabel}${item.filePath ? ` (File: ${item.filePath}${item.line ? `:${item.line}` : ""})` : ""}
   Instruction: ${item.instruction}`
    )
  ].join("\n");
  const runCodingCliInDir = async (workDir) => {
    if (customApplier) {
      await customApplier({ worktreePath: workDir, prompt: agentPrompt, items, snapshot });
      return;
    }
    await executeCodeChangesInWorktree({
      worktreePath: workDir,
      prompt: agentPrompt,
      azureDevOpsOrg: snapshot.target.forge.provider === "azdo" ? snapshot.target.forge.ownerOrOrg : void 0,
      onLog: (line) => {
        if (line.trim()) {
          state.logs.push(line.trim());
          onProgress({ ...state, logs: [...state.logs] });
        }
      }
    });
  };
  if (req.mode === "local") {
    try {
      emit("Running coding agent on working tree...", "Invoking coding agent in local checkout.");
      await runCodingCliInDir(snapshot.target.repoPath);
      state.status = "succeeded";
      state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
      emit("Changes applied to local working tree", "Working tree updated successfully.");
      return state;
    } catch (err) {
      state.status = "failed";
      state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
      state.error = err instanceof Error ? err.message : String(err);
      emit("Agent execution failed", state.error);
      return state;
    }
  }
  const repoPath = snapshot.target.repoPath;
  const baseBranch = snapshot.target.prMetadata?.baseRefName ?? snapshot.target.defaultBranch;
  const branchName = `molecode/${slugifyBranchSegment(
    req.title ?? items[0].targetLabel
  )}-${runId}`;
  const worktreeDir = path10.join(os5.tmpdir(), "molecode-worktrees", `wt-${runId}`);
  fs8.mkdirSync(path10.dirname(worktreeDir), { recursive: true });
  try {
    emit(
      `Creating isolated Git worktree (${branchName})...`,
      `Creating worktree at ${worktreeDir} from ${baseBranch}`
    );
    const startRefCheck = await runCmd(
      "git",
      ["rev-parse", "--verify", `origin/${baseBranch}`],
      repoPath
    );
    const startPoint = startRefCheck.code === 0 ? `origin/${baseBranch}` : baseBranch;
    const wtAdd = await runCmd(
      "git",
      ["worktree", "add", "-b", branchName, worktreeDir, startPoint],
      repoPath,
      3e4
    );
    if (wtAdd.code !== 0) {
      throw new Error(`Failed to create Git worktree: ${wtAdd.stderr}`);
    }
    emit("Running autonomous coding agent in isolated worktree...", "Agent modifying files...");
    await runCodingCliInDir(worktreeDir);
    const statusRes = await runCmd("git", ["status", "--porcelain"], worktreeDir);
    if (!statusRes.stdout.trim()) {
      throw new Error("Agent finished without producing any file changes.");
    }
    emit("Committing changes...", "Staging and committing changes with Co-authored-by trailer.");
    await runCmd("git", ["add", "-A"], worktreeDir);
    const commitTitle = req.title?.trim() || `MoleCode: ${items[0].targetLabel}`.slice(0, 72);
    const commitMsg = `${commitTitle}

Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>`;
    const commitRes = await runCmd(
      "git",
      [
        "-c",
        "user.name=MoleCode Agent",
        "-c",
        "user.email=molecode@users.noreply.github.com",
        "commit",
        "-m",
        commitMsg
      ],
      worktreeDir
    );
    if (commitRes.code !== 0) {
      throw new Error(`Git commit failed: ${commitRes.stderr || commitRes.stdout}`);
    }
    const shaRes = await runCmd("git", ["rev-parse", "HEAD"], worktreeDir);
    const commitSha = shaRes.stdout.trim();
    state.branchName = branchName;
    state.commitSha = commitSha;
    const hasOrigin = (await runCmd("git", ["remote", "get-url", "origin"], worktreeDir)).code === 0;
    if (hasOrigin) {
      emit(`Pushing branch ${branchName} to origin...`, `Pushing ${branchName}...`);
      const pushRes = await runCmd(
        "git",
        ["push", "-u", "origin", branchName],
        worktreeDir,
        45e3
      );
      if (pushRes.code === 0 && snapshot.target.forge.provider !== "local") {
        emit("Creating Pull Request...", "Opening Pull Request on forge...");
        const prBody = buildPrDescriptionWithAssessment(
          commitSha,
          items,
          snapshot.target.forge
        );
        const createdPr = await createForgePullRequest({
          repoPath: worktreeDir,
          forge: snapshot.target.forge,
          sourceBranch: branchName,
          targetBranch: baseBranch,
          title: commitTitle,
          body: prBody
        });
        state.prNumber = createdPr.number;
        state.prUrl = createdPr.url;
        state.logs.push(`Created Pull Request #${createdPr.number}: ${createdPr.url}`);
      } else if (pushRes.code !== 0) {
        state.logs.push(
          `Branch committed locally as ${branchName} (push skipped/failed: ${pushRes.stderr.trim()}).`
        );
      }
    }
    state.status = "succeeded";
    state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
    emit(
      state.prUrl ? `Pull Request #${state.prNumber} created \u2014 refreshing graph diff!` : `Branch ${branchName} committed \u2014 refreshing graph diff!`
    );
    return state;
  } catch (err) {
    state.status = "failed";
    state.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
    state.error = err instanceof Error ? err.message : String(err);
    emit("Agent PR workflow failed", state.error);
    return state;
  } finally {
    await runCmd("git", ["worktree", "remove", "--force", worktreeDir], repoPath, 15e3);
    try {
      fs8.rmSync(worktreeDir, { recursive: true, force: true });
    } catch {
    }
  }
}
var cliProbeCache, authProbeCache, MAX_PROMPT_SNIPPET_LINES, DEEP_QUESTION_TIMEOUT_MS, MAX_FALLBACK_SNIPPET_LINES, MAX_FALLBACK_EVIDENCE_STEPS;
var init_agent_bridge = __esm({
  "src/core/agent-bridge.ts"() {
    "use strict";
    init_ai_provider();
    init_settings_store();
    init_forge();
    init_architecture_model();
    init_git_utils();
    init_language();
    init_i18n();
    cliProbeCache = /* @__PURE__ */ new Map();
    authProbeCache = null;
    MAX_PROMPT_SNIPPET_LINES = 40;
    DEEP_QUESTION_TIMEOUT_MS = 12e4;
    MAX_FALLBACK_SNIPPET_LINES = 12;
    MAX_FALLBACK_EVIDENCE_STEPS = 3;
  }
});

// src/core/skill-loader.ts
import fs9 from "node:fs";
import path11 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
function loadSkillMarkdown(skillName, fallback) {
  const cached = cache.get(skillName);
  if (cached !== void 0) return cached;
  const here = path11.dirname(fileURLToPath2(import.meta.url));
  const candidates = [
    path11.resolve(here, "skills", skillName, "SKILL.md"),
    path11.resolve(here, "..", "skills", skillName, "SKILL.md"),
    path11.resolve(here, "..", "..", "skills", skillName, "SKILL.md"),
    path11.resolve(process.cwd(), "skills", skillName, "SKILL.md")
  ];
  for (const candidate of candidates) {
    try {
      if (fs9.existsSync(candidate)) {
        const text = fs9.readFileSync(candidate, "utf8").trim();
        cache.set(skillName, text);
        return text;
      }
    } catch {
    }
  }
  cache.set(skillName, fallback);
  return fallback;
}
var cache;
var init_skill_loader = __esm({
  "src/core/skill-loader.ts"() {
    "use strict";
    cache = /* @__PURE__ */ new Map();
  }
});

// src/core/comprehension-operation.ts
function loadComprehensionSkillMarkdown() {
  return loadSkillMarkdown(
    "molecode-comprehension",
    "Explain behavior and real-world effect using concrete everyday verbs, pair every change with both What Changed and Why It Changed, and surface helpful concept definitions."
  );
}
function isWithinBounds(value, minLen, maxLen) {
  if (typeof value !== "string") return false;
  const len = value.trim().length;
  return len >= minLen && len <= maxLen;
}
function normalizeForComparison(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function splitIdentifierWords(identifier) {
  return identifier.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase().trim();
}
function findProseProblem(evidence, text, draft) {
  if (evidence.countNamedIdentifiers(text) > MAX_IDENTIFIERS_IN_PROSE) {
    return "names more than two functions or code identifiers; explain the behaviour in plain words instead of listing what the code is called";
  }
  if (draft && normalizeForComparison(text) === normalizeForComparison(draft)) {
    return "repeats the machine draft word for word; write your own explanation from the evidence";
  }
  return null;
}
function findRoleProblem(role, layer, title) {
  const normalized = normalizeForComparison(role);
  if (role.length > MAX_ROLE_LENGTH || role.split(/\s+/).length > MAX_ROLE_WORDS) {
    return `must be a short label of at most ${MAX_ROLE_WORDS} words`;
  }
  if (layer && normalized === normalizeForComparison(layer)) {
    return "only repeats the architecture layer; name the job this part does in the journey";
  }
  if (title && normalized === normalizeForComparison(title)) {
    return "only repeats the title; name the job this part does in the journey";
  }
  return null;
}
function readTrimmed(value) {
  return typeof value === "string" ? value.trim() : void 0;
}
function validateComprehensionSubmission(input, raw) {
  if (!raw) {
    return {
      approved: false,
      issues: ["Response did not contain a valid JSON object."],
      normalized: null
    };
  }
  const issues = [];
  const evidence = new ProseEvidence(input);
  const validStageIds = new Set(input.stages.map((s) => s.id));
  const validSubFlowIds = new Set((input.subFlows ?? []).map((sf) => sf.id));
  const nodeInputById = new Map((input.nodes ?? []).map((n) => [n.id, n]));
  const scenarioInputById = new Map((input.scenarios ?? []).map((sc) => [sc.id, sc]));
  const stepInputById = new Map(
    (input.scenarios ?? []).flatMap((sc) => sc.steps.map((st) => [st.id, st]))
  );
  const acceptProse = (label, value, draft) => {
    if (!value) return void 0;
    const problem = findProseProblem(evidence, value, draft);
    if (problem) {
      issues.push(`${label} ${problem}.`);
      return void 0;
    }
    return value;
  };
  const acceptRole = (label, value, layer, title) => {
    if (!value) return void 0;
    const problem = findRoleProblem(value, layer, title);
    if (problem) {
      issues.push(`${label} role '${value}' ${problem}.`);
      return void 0;
    }
    return acceptProse(`${label} role`, value);
  };
  const acceptTitle = (label, value, draft) => {
    if (!value) return void 0;
    if (value.length > MAX_TITLE_LENGTH) {
      issues.push(`${label} title must be at most ${MAX_TITLE_LENGTH} characters.`);
      return void 0;
    }
    return acceptProse(`${label} title`, value, draft);
  };
  let narrative = readTrimmed(raw.narrative) ?? "";
  if (narrative.length > 0 && !isWithinBounds(narrative, 10, 560)) {
    issues.push("Field 'narrative' must be between 10 and 560 characters.");
  }
  narrative = acceptProse("Field 'narrative'", narrative) ?? "";
  const stagesOut = {};
  if (raw.stages && typeof raw.stages === "object" && !Array.isArray(raw.stages)) {
    for (const [id, val] of Object.entries(raw.stages)) {
      if (!validStageIds.has(id)) {
        issues.push(`Unknown stageId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const s = val;
        stagesOut[id] = {
          title: readTrimmed(s.title) ?? "",
          subtitle: readTrimmed(s.subtitle) ?? "",
          description: acceptProse(`Stage '${id}' description`, readTrimmed(s.description)) ?? ""
        };
      }
    }
  }
  const subFlowsOut = {};
  if (raw.subFlows && typeof raw.subFlows === "object" && !Array.isArray(raw.subFlows)) {
    for (const [id, val] of Object.entries(raw.subFlows)) {
      if (!validSubFlowIds.has(id)) {
        issues.push(`Unknown subFlowId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const u = val;
        subFlowsOut[id] = {
          title: readTrimmed(u.title) ?? "",
          role: readTrimmed(u.role) ?? "",
          description: acceptProse(`SubFlow '${id}' description`, readTrimmed(u.description)) ?? ""
        };
      }
    }
  }
  const nodesOut = {};
  if (raw.nodes && typeof raw.nodes === "object" && !Array.isArray(raw.nodes)) {
    for (const [id, val] of Object.entries(raw.nodes)) {
      const nodeInput = nodeInputById.get(id);
      if (!nodeInput) {
        issues.push(`Unknown nodeId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const n = val;
        let summary = readTrimmed(n.summary) ?? "";
        if (summary && !isWithinBounds(summary, 8, 520)) {
          issues.push(`Node '${id}' summary length must be 8..520 chars.`);
          summary = "";
        }
        const title = acceptTitle(
          `Node '${id}'`,
          readTrimmed(n.title),
          nodeInput.currentTitle
        );
        nodesOut[id] = {
          title,
          role: acceptRole(
            `Node '${id}'`,
            readTrimmed(n.role),
            nodeInput.layer,
            title ?? nodeInput.currentTitle
          ),
          summary: acceptProse(`Node '${id}' summary`, summary) ?? "",
          diffSummary: acceptProse(`Node '${id}' diffSummary`, readTrimmed(n.diffSummary)),
          changeRationale: acceptProse(
            `Node '${id}' changeRationale`,
            readTrimmed(n.changeRationale)
          )
        };
      }
    }
  }
  const scenariosOut = {};
  if (raw.scenarios && typeof raw.scenarios === "object" && !Array.isArray(raw.scenarios)) {
    for (const [id, val] of Object.entries(
      raw.scenarios
    )) {
      const scenarioInput = scenarioInputById.get(id);
      if (!scenarioInput) {
        issues.push(`Unknown scenarioId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const sc = val;
        let story = readTrimmed(sc.story) ?? "";
        if (story && !isWithinBounds(story, 8, 560)) {
          issues.push(`Scenario '${id}' story length must be 8..560 chars.`);
          story = "";
        }
        scenariosOut[id] = {
          title: acceptTitle(
            `Scenario '${id}'`,
            readTrimmed(sc.title),
            scenarioInput.currentTitle
          ),
          story: acceptProse(`Scenario '${id}' story`, story, scenarioInput.currentStory) ?? "",
          outcome: acceptProse(
            `Scenario '${id}' outcome`,
            readTrimmed(sc.outcome),
            scenarioInput.currentOutcome
          ),
          diffSummary: acceptProse(
            `Scenario '${id}' diffSummary`,
            readTrimmed(sc.diffSummary)
          ),
          changeRationale: acceptProse(
            `Scenario '${id}' changeRationale`,
            readTrimmed(sc.changeRationale)
          )
        };
      }
    }
  }
  const scenarioStepsOut = {};
  if (raw.scenarioSteps && typeof raw.scenarioSteps === "object" && !Array.isArray(raw.scenarioSteps)) {
    for (const [id, val] of Object.entries(
      raw.scenarioSteps
    )) {
      const stepInput = stepInputById.get(id);
      if (!stepInput) {
        issues.push(`Unknown scenarioStepId '${id}' not present in input.`);
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const st = val;
        let story = readTrimmed(st.story) ?? "";
        if (story && !isWithinBounds(story, 8, 560)) {
          issues.push(`ScenarioStep '${id}' story length must be 8..560 chars.`);
          story = "";
        }
        const title = acceptTitle(`ScenarioStep '${id}'`, readTrimmed(st.title));
        const stepLayer = nodeInputById.get(stepInput.nodeId)?.layer;
        scenarioStepsOut[id] = {
          title,
          role: acceptRole(
            `ScenarioStep '${id}'`,
            readTrimmed(st.role),
            stepLayer,
            title ?? stepInput.currentTitle
          ),
          story: acceptProse(`ScenarioStep '${id}' story`, story, stepInput.currentStory) ?? "",
          diffSummary: acceptProse(
            `ScenarioStep '${id}' diffSummary`,
            readTrimmed(st.diffSummary)
          ),
          changeRationale: acceptProse(
            `ScenarioStep '${id}' changeRationale`,
            readTrimmed(st.changeRationale)
          )
        };
      }
    }
  }
  const missingNodeIds = Array.from(nodeInputById.keys()).filter(
    (id) => !nodesOut[id]?.summary
  );
  if (input.phase === "shard" && missingNodeIds.length > 0) {
    issues.push(
      `No usable summary for ${missingNodeIds.length} node(s); explain every input node: ${missingNodeIds.slice(0, 12).join(", ")}.`
    );
  }
  const missingScenarioIds = Array.from(scenarioInputById.keys()).filter(
    (id) => !scenariosOut[id]?.story
  );
  if (missingScenarioIds.length > 0) {
    issues.push(
      `No usable story for ${missingScenarioIds.length} scenario(s); explain every input scenario: ${missingScenarioIds.slice(0, 12).join(", ")}.`
    );
  }
  const conceptsOut = [];
  if (Array.isArray(raw.concepts)) {
    for (const item of raw.concepts.slice(0, 12)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const c = item;
      const term = typeof c.term === "string" ? c.term.trim() : "";
      const fullName = typeof c.fullName === "string" ? c.fullName.trim() : term;
      const shortTip = typeof c.shortTip === "string" ? c.shortTip.trim() : "";
      const detailedExplanation = typeof c.detailedExplanation === "string" ? c.detailedExplanation.trim() : shortTip;
      const concreteExample = typeof c.concreteExample === "string" ? c.concreteExample.trim() : "";
      if (term.length >= 2 && shortTip.length >= 10) {
        conceptsOut.push({
          term,
          fullName,
          category: typeof c.category === "string" ? c.category.trim() : "Architecture",
          shortTip,
          detailedExplanation,
          concreteExample: concreteExample || createTranslator(input.language)("fallback.concepts.usedIn", { repo: input.repoName })
        });
      }
    }
  }
  return {
    approved: issues.length === 0,
    issues,
    normalized: {
      narrative,
      stages: stagesOut,
      subFlows: subFlowsOut,
      nodes: nodesOut,
      scenarios: scenariosOut,
      scenarioSteps: scenarioStepsOut,
      concepts: conceptsOut
    }
  };
}
function tryParseObject(candidate) {
  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
function findTopLevelObjectSpans(text) {
  const spans = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"' && depth > 0) {
      inString = true;
    } else if (ch === "{") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        spans.push(text.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return spans;
}
function parseJsonObjectFromText(rawText) {
  const whole = tryParseObject(rawText.trim());
  if (whole) return whole;
  const spans = findTopLevelObjectSpans(rawText);
  for (let i = spans.length - 1; i >= 0; i -= 1) {
    const parsed = tryParseObject(spans[i]);
    if (parsed && Object.keys(parsed).length > 0) return parsed;
  }
  return null;
}
function renderOperationPrompt(input, skillMarkdown, attempt, priorIssues) {
  const hasScenarios = Boolean(input.scenarios && input.scenarios.length > 0);
  const scenarioSchemaNote = hasScenarios ? ', "scenarios": { [scenarioId]: { "title"?: string, "story": string, "outcome"?: string, "diffSummary"?: string, "changeRationale"?: string } }, "scenarioSteps": { [stepId]: { "title"?: string, "role"?: string, "story": string, "diffSummary"?: string, "changeRationale"?: string } }' : "";
  const mission = input.phase === "journeys" ? "Write the title, story and outcome of every journey (flow) for someone deciding whether it matters to them: what it does for a person and why they would care. Also write the one-line system narrative." : input.phase === "reduce" ? "Synthesize shard summaries into one clear end-to-end system narrative, unified stage descriptions, and crystal-clear end-to-end scenario & step stories." : "Produce clear plain-language explanations of what each part does, what changed, why it changed, and helpful concept definitions.";
  const journeysSchema = '3. Submit ONLY valid JSON: { "narrative": string, "scenarios": { [scenarioId]: { "title": string, "story": string, "outcome": string, "diffSummary"?: string, "changeRationale"?: string } } } with an entry for EVERY input scenario id. Use entryAuthorDoc, entryCodeExcerpt, triggerLabel, externalSystems and the steps to learn what each journey does; never name internal components in the story.';
  const headerLines = [
    "# Mission",
    mission,
    "",
    "# Skill: molecode-comprehension",
    skillMarkdown,
    "",
    "# Language",
    renderLanguageInstruction(input.language),
    "",
    "# Instructions",
    `1. Read the structured JSON input at the end of this prompt (Attempt ${attempt} of ${MAX_ATTEMPTS}).`,
    "2. Apply the molecode-comprehension principles to write concrete, everyday whiteboard language, following the language rule above. Ground every claim in the evidence fields (authorDoc, codeExcerpt, calledBy, calls, externalSystems, decisions, diffExcerpt, commitNotes, prContext, shardHighlights). Fields named current* are machine drafts: use them only to know what exists, never copy their wording. You may read files in the repository (paths are given) when the excerpt is not enough to tell what a part does.",
    input.phase === "journeys" ? journeysSchema : input.phase === "reduce" ? `3. Submit ONLY valid JSON matching exact IDs: { "narrative": string, "stages": { [stageId]: { "title": string, "subtitle": string, "description": string } }${scenarioSchemaNote} }.` : '3. For changed items (diffStatus !== "unchanged"), include both "diffSummary" (what changed behaviorally) and "changeRationale" (why it changed, grounded in commitNotes, prContext, and diffExcerpt). Also include up to 4 domain/technical "concepts" worth hover-defining.',
    input.phase !== "shard" ? "4. Do not wrap JSON in commentary." : `4. Submit ONLY valid JSON matching exact input IDs: { "narrative": string, "stages": { [stageId]: { "title": string, "subtitle": string, "description": string } }, "subFlows": { [subFlowId]: { "title": string, "role": string, "description": string } }, "nodes": { [nodeId]: { "title": string, "role": string, "summary": string, "diffSummary"?: string, "changeRationale"?: string } }${scenarioSchemaNote}, "concepts"?: [{ "term": string, "fullName": string, "category": string, "shortTip": string, "detailedExplanation": string, "concreteExample": string }] }.`
  ];
  if (priorIssues.length > 0) {
    headerLines.push(
      "",
      `# Prior Submission Rejected (${MAX_ATTEMPTS - attempt + 1} attempt remaining)`,
      ...priorIssues.map((iss) => `- ${iss}`)
    );
  }
  headerLines.push("", JSON.stringify(input));
  return headerLines.join("\n");
}
function emptyOutput() {
  return {
    narrative: "",
    stages: {},
    subFlows: {},
    nodes: {},
    scenarios: {},
    scenarioSteps: {},
    concepts: []
  };
}
function mergeDefinedFields(target, fragment) {
  for (const [id, value] of Object.entries(fragment)) {
    const merged = { ...target[id] ?? {} };
    for (const [key, fieldValue] of Object.entries(value)) {
      if (fieldValue !== void 0 && fieldValue !== "") {
        merged[key] = fieldValue;
      }
    }
    target[id] = merged;
  }
}
function mergeAcceptedFields(target, fragment) {
  if (fragment.narrative) target.narrative = fragment.narrative;
  mergeDefinedFields(target.stages, fragment.stages);
  mergeDefinedFields(target.subFlows, fragment.subFlows);
  mergeDefinedFields(target.nodes, fragment.nodes);
  mergeDefinedFields(target.scenarios, fragment.scenarios);
  mergeDefinedFields(target.scenarioSteps, fragment.scenarioSteps);
  const seen = new Set(target.concepts.map((c) => c.term.toLowerCase()));
  for (const concept of fragment.concepts) {
    if (!seen.has(concept.term.toLowerCase())) {
      seen.add(concept.term.toLowerCase());
      target.concepts.push(concept);
    }
  }
}
async function runSemanticComprehensionOperation(input, runner, options) {
  const log = options?.log ?? (() => void 0);
  const label = options?.label ?? input.phase;
  const skillMarkdown = loadComprehensionSkillMarkdown();
  let lastSubmission = null;
  let lastIssues = [];
  const accepted = emptyOutput();
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const prompt = renderOperationPrompt(
        input,
        skillMarkdown,
        attempt,
        lastIssues
      );
      const startedAt = Date.now();
      log(`${label} attempt ${attempt}: sending ${prompt.length} chars`);
      const completion = await runner(prompt, {
        timeoutMs: options?.timeoutMs ?? 18e4
      });
      const parsed = parseJsonObjectFromText(completion.text);
      const verdict = validateComprehensionSubmission(input, parsed);
      log(
        `${label} attempt ${attempt}: ${verdict.approved ? "approved" : "rejected"} after ${Date.now() - startedAt}ms via ${completion.provider ?? "provider"}` + (verdict.issues.length > 0 ? ` (${verdict.issues.slice(0, 3).join(" | ")})` : "")
      );
      if (verdict.normalized) {
        mergeAcceptedFields(accepted, verdict.normalized);
        lastSubmission = accepted;
      }
      if (verdict.approved && verdict.normalized) {
        return {
          approved: true,
          attempts: attempt,
          output: accepted,
          issues: []
        };
      }
      lastIssues = verdict.issues;
    } catch (err) {
      lastIssues = [
        err instanceof Error ? err.message : "Model completion failed."
      ];
      log(`${label} attempt ${attempt}: failed (${lastIssues[0]})`);
    }
  }
  return {
    approved: false,
    attempts: MAX_ATTEMPTS,
    output: lastSubmission,
    issues: lastIssues
  };
}
var MAX_ATTEMPTS, MAX_IDENTIFIERS_IN_PROSE, MAX_ROLE_LENGTH, MAX_ROLE_WORDS, MAX_TITLE_LENGTH, ProseEvidence;
var init_comprehension_operation = __esm({
  "src/core/comprehension-operation.ts"() {
    "use strict";
    init_i18n();
    init_language();
    init_skill_loader();
    MAX_ATTEMPTS = 2;
    MAX_IDENTIFIERS_IN_PROSE = 2;
    MAX_ROLE_LENGTH = 40;
    MAX_ROLE_WORDS = 5;
    MAX_TITLE_LENGTH = 72;
    ProseEvidence = class {
      identifierForms;
      constructor(input) {
        const names = /* @__PURE__ */ new Set();
        for (const node of input.nodes ?? []) {
          for (const m of node.methods) {
            if (m.name.length >= 4 && /[a-z0-9][A-Z]|_/.test(m.name)) names.add(m.name);
          }
        }
        this.identifierForms = Array.from(names).map((raw) => ({
          raw: new RegExp(`(?<![\\w$])${raw.replace(/\$/g, "\\$")}(?![\\w$])`),
          words: splitIdentifierWords(raw)
        }));
      }
      /** How many distinct identifiers from the input code a sentence names, raw or spelled out. */
      countNamedIdentifiers(text) {
        const lowerText = ` ${normalizeForComparison(text)} `;
        let count = 0;
        for (const form of this.identifierForms) {
          if (form.raw.test(text) || lowerText.includes(` ${form.words} `)) count += 1;
        }
        const calledNames = new Set(text.match(/\b\w+\(\)/g) ?? []);
        return Math.max(count, calledNames.size);
      }
    };
  }
});

// src/core/ai-enricher.ts
import crypto6 from "node:crypto";
import fs10 from "node:fs";
import os6 from "node:os";
import path12 from "node:path";
function snapshotLanguage(snapshot) {
  return isLanguageCode(snapshot.language) ? snapshot.language : DEFAULT_LANGUAGE;
}
function getCacheDir() {
  const home = process.env.MOLECODE_HOME?.trim() || os6.homedir();
  return path12.join(home, ".molecode", "cache");
}
function writeJsonCacheAtomic(filePath, payload) {
  const dir = path12.dirname(filePath);
  const tmpFile = `${filePath}.${process.pid}.${crypto6.randomBytes(5).toString("hex")}.tmp`;
  try {
    fs10.mkdirSync(dir, { recursive: true });
    fs10.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), "utf8");
    fs10.renameSync(tmpFile, filePath);
  } catch {
    try {
      if (fs10.existsSync(tmpFile)) {
        fs10.unlinkSync(tmpFile);
      }
    } catch {
    }
  }
}
async function mapWithConcurrency(items, concurrency, worker) {
  if (items.length === 0) {
    return [];
  }
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array(items.length);
  let nextIdx = 0;
  const runner = async () => {
    while (true) {
      const currentIdx = nextIdx;
      nextIdx += 1;
      if (currentIdx >= items.length) {
        return;
      }
      results[currentIdx] = await worker(items[currentIdx], currentIdx);
    }
  };
  await Promise.all(Array.from({ length: limit }, () => runner()));
  return results;
}
function computeSemanticSignature(snapshot) {
  const hash = crypto6.createHash("sha256");
  hash.update("v7-evidence-grounded:");
  hash.update(snapshotLanguage(snapshot));
  hash.update("|");
  hash.update(snapshot.target.repoName);
  hash.update("|");
  hash.update(snapshot.target.baseRef ?? "");
  hash.update("|");
  hash.update(snapshot.target.headRef);
  hash.update("|");
  for (const stage of snapshot.mainFlow.stages) {
    hash.update(`${stage.id}:${stage.nodeIds.join(",")};`);
  }
  for (const sc of snapshot.scenarios ?? []) {
    hash.update(
      `${sc.id}:${sc.diffStatus}:${sc.steps.map((st) => st.id).join(",")};`
    );
  }
  for (const node of snapshot.nodes) {
    const hunkDigest = node.diffStatus !== "unchanged" && node.diffHunk ? crypto6.createHash("sha1").update(node.diffHunk).digest("hex").slice(0, 10) : "";
    hash.update(
      `${node.id}:${node.diffStatus}:${hunkDigest}:${node.methods.map((m) => `${m.name}:${m.diffStatus}`).join(",")};`
    );
  }
  return hash.digest("hex").slice(0, 24);
}
function computeShardSignature(snapshot, shardNodes) {
  const hash = crypto6.createHash("sha256");
  hash.update("v6-evidence-shard:");
  hash.update(snapshotLanguage(snapshot));
  hash.update("|");
  hash.update(snapshot.target.repoName);
  hash.update("|");
  const sorted = [...shardNodes].sort(
    (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  );
  for (const node of sorted) {
    const hunkDigest = node.diffStatus !== "unchanged" && node.diffHunk ? crypto6.createHash("sha1").update(node.diffHunk).digest("hex").slice(0, 12) : "";
    hash.update(
      `${node.id}|${node.layer}|${node.subsystemId ?? ""}|${node.diffStatus}|${hunkDigest}|${node.methods.map((m) => `${m.name}:${m.diffStatus}`).join(",")};`
    );
  }
  return hash.digest("hex").slice(0, 24);
}
function partitionSnapshotIntoShards(snapshot, maxNodesPerShard = DEFAULT_SHARD_SIZE) {
  const shardCap = Math.max(1, maxNodesPerShard);
  const codeNodes = snapshot.nodes.filter((n) => n.kind !== "external");
  if (codeNodes.length === 0) {
    return [];
  }
  const stageOrderById = /* @__PURE__ */ new Map();
  snapshot.mainFlow.stages.forEach((s, idx) => {
    stageOrderById.set(s.id, idx);
  });
  const buckets = /* @__PURE__ */ new Map();
  const sortedNodes = [...codeNodes].sort((a, b) => {
    const groupA = a.subsystemId ?? a.stageId ?? a.layer;
    const groupB = b.subsystemId ?? b.stageId ?? b.layer;
    if (groupA !== groupB) {
      const ordA = a.stageId !== void 0 ? stageOrderById.get(a.stageId) ?? 999 : 999;
      const ordB = b.stageId !== void 0 ? stageOrderById.get(b.stageId) ?? 999 : 999;
      if (!a.subsystemId && !b.subsystemId && ordA !== ordB) {
        return ordA - ordB;
      }
      return groupA < groupB ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  for (const node of sortedNodes) {
    const key = node.subsystemId ?? node.stageId ?? node.layer;
    const list = buckets.get(key) ?? [];
    list.push(node);
    buckets.set(key, list);
  }
  const graph = buildEvidenceGraph(snapshot);
  const weightById = new Map(
    codeNodes.map((n) => [n.id, JSON.stringify(describeNodeEvidence(n, graph)).length + 300])
  );
  const weightOf = (nodes) => nodes.reduce((sum, n) => sum + (weightById.get(n.id) ?? 0), 0);
  const packedGroups = [];
  let pendingNodes = [];
  let pendingKeys = [];
  const flushPending = () => {
    if (pendingNodes.length > 0) {
      packedGroups.push({
        groupKey: pendingKeys.join("+"),
        nodes: pendingNodes
      });
      pendingNodes = [];
      pendingKeys = [];
    }
  };
  for (const [key, bucketNodes] of buckets.entries()) {
    if (bucketNodes.length > shardCap || weightOf(bucketNodes) > MAX_SHARD_EVIDENCE_CHARS) {
      flushPending();
      let chunk = [];
      let chunkIndex = 1;
      for (const node of bucketNodes) {
        if (chunk.length > 0 && (chunk.length >= shardCap || weightOf(chunk) + (weightById.get(node.id) ?? 0) > MAX_SHARD_EVIDENCE_CHARS)) {
          packedGroups.push({ groupKey: `${key}#${chunkIndex}`, nodes: chunk });
          chunkIndex += 1;
          chunk = [];
        }
        chunk.push(node);
      }
      if (chunk.length > 0) {
        packedGroups.push({ groupKey: `${key}#${chunkIndex}`, nodes: chunk });
      }
      continue;
    }
    if (pendingNodes.length + bucketNodes.length > shardCap || weightOf(pendingNodes) + weightOf(bucketNodes) > MAX_SHARD_EVIDENCE_CHARS) {
      flushPending();
    }
    pendingNodes.push(...bucketNodes);
    pendingKeys.push(key);
  }
  flushPending();
  const subFlows = snapshot.mainFlow.subFlows ?? [];
  return packedGroups.map((grp, idx) => {
    const nodeIdSet = new Set(grp.nodes.map((n) => n.id));
    const stageIds = snapshot.mainFlow.stages.filter((s) => s.nodeIds.some((nid) => nodeIdSet.has(nid))).map((s) => s.id);
    const subFlowIds = subFlows.filter((sf) => sf.nodeIds.some((nid) => nodeIdSet.has(nid))).map((sf) => sf.id);
    return {
      shardIndex: idx,
      shardHash: computeShardSignature(snapshot, grp.nodes),
      groupKey: grp.groupKey,
      nodes: grp.nodes,
      stageIds,
      subFlowIds
    };
  });
}
function logAi(message) {
  if (process.env.MOLECODE_AI_LOG === "0") return;
  process.stderr.write(`[molecode:ai] ${message}
`);
}
function computeJourneysSignature(snapshot) {
  const hash = crypto6.createHash("sha256");
  hash.update("v1-journeys:");
  hash.update(snapshotLanguage(snapshot));
  hash.update("|");
  hash.update(snapshot.target.repoName);
  for (const sc of snapshot.scenarios ?? []) {
    hash.update(`${sc.id}:${sc.title}:${sc.diffStatus}:${sc.steps.map((st) => st.nodeId).join(",")};`);
  }
  for (const node of snapshot.nodes) {
    if (node.diffStatus !== "unchanged") hash.update(`${node.id}:${node.diffStatus};`);
  }
  return hash.digest("hex").slice(0, 24);
}
function buildJourneysOperationInput(snapshot) {
  const graph = buildEvidenceGraph(snapshot);
  const scenarios = (buildScenariosForOperationInput(snapshot) ?? []).map((sc) => {
    const full = (snapshot.scenarios ?? []).find((s) => s.id === sc.id);
    const entryNode = full ? graph.nodeById.get(full.steps[0]?.nodeId ?? "") : void 0;
    return {
      ...sc,
      ...entryNode && authorDocOf(entryNode) ? { entryAuthorDoc: authorDocOf(entryNode) } : {},
      ...entryNode ? { entryCodeExcerpt: buildCodeExcerpt(entryNode) } : {},
      ...full && full.externalDependencies.length > 0 ? { externalSystems: full.externalDependencies.map((d) => d.label) } : {},
      steps: sc.steps.map((st) => ({ ...st, currentStory: st.currentStory.slice(0, 220) }))
    };
  });
  return {
    phase: "journeys",
    language: snapshotLanguage(snapshot),
    repoName: snapshot.target.repoName,
    prContext: snapshot.target.prMetadata ? {
      number: snapshot.target.prMetadata.number,
      title: snapshot.target.prMetadata.title,
      bodyExcerpt: snapshot.target.prMetadata.body?.slice(0, 360)
    } : void 0,
    stages: [],
    scenarios
  };
}
async function runJourneysPass(snapshot, runner) {
  if ((snapshot.scenarios ?? []).length === 0) return null;
  const signature = computeJourneysSignature(snapshot);
  const cacheFile = path12.join(getCacheDir(), `semantic-journeys-${signature}.json`);
  try {
    if (fs10.existsSync(cacheFile)) {
      logAi("journeys: cache hit");
      return JSON.parse(fs10.readFileSync(cacheFile, "utf8"));
    }
  } catch {
  }
  const result = await runSemanticComprehensionOperation(
    buildJourneysOperationInput(snapshot),
    (prompt, opts) => runner(prompt, {
      cwd: snapshot.target.repoPath,
      jsonMode: true,
      timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS
    }),
    { timeoutMs: AI_CALL_TIMEOUT_MS, log: logAi, label: "journeys" }
  );
  if (!result.output || Object.keys(result.output.scenarios).length === 0) return null;
  const fragment = {
    narrative: result.output.narrative,
    stages: {},
    subFlows: {},
    nodes: {},
    scenarios: result.output.scenarios
  };
  if (result.approved) writeJsonCacheAtomic(cacheFile, fragment);
  return fragment;
}
function loadCachedSemanticEnrichment(signature) {
  try {
    const file = path12.join(getCacheDir(), `semantic-${signature}.json`);
    if (!fs10.existsSync(file)) return null;
    return JSON.parse(fs10.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function loadCachedSemanticShard(shardHash) {
  try {
    const file = path12.join(getCacheDir(), `semantic-shard-${shardHash}.json`);
    if (!fs10.existsSync(file)) return null;
    return JSON.parse(fs10.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function saveCachedSemanticEnrichment(signature, data) {
  const file = path12.join(getCacheDir(), `semantic-${signature}.json`);
  writeJsonCacheAtomic(file, data);
}
function saveCachedSemanticShard(shardHash, data) {
  const file = path12.join(getCacheDir(), `semantic-shard-${shardHash}.json`);
  writeJsonCacheAtomic(file, data);
}
function isValidTextBounds(text, minLen = 10, maxLen = 480) {
  if (typeof text !== "string") return false;
  const len = text.trim().length;
  return len >= minLen && len <= maxLen;
}
function compactDiffExcerpt(diffHunk, maxChars = 700) {
  if (!diffHunk) {
    return "";
  }
  const changedLines = diffHunk.split(/\r?\n/).filter(
    (line) => line.startsWith("+") && !line.startsWith("+++") || line.startsWith("-") && !line.startsWith("---") || line.startsWith("@@")
  ).slice(0, 24).join("\n");
  return changedLines.slice(0, maxChars);
}
function mergeFields(existing, incoming) {
  const merged = { ...existing ?? {} };
  for (const [key, value] of Object.entries(incoming)) {
    if (value !== void 0 && value !== "") merged[key] = value;
  }
  return merged;
}
function mergeEnrichmentInto(target, fragment) {
  if (fragment.narrative && !target.narrative) {
    target.narrative = fragment.narrative;
  }
  for (const [k, v] of Object.entries(fragment.stages ?? {})) {
    if (v && typeof v === "object") {
      target.stages[k] = v;
    }
  }
  for (const [k, v] of Object.entries(fragment.subFlows ?? {})) {
    if (v && typeof v === "object") {
      target.subFlows[k] = v;
    }
  }
  for (const [k, v] of Object.entries(fragment.nodes ?? {})) {
    if (v && typeof v === "object") {
      target.nodes[k] = v;
    }
  }
  if (fragment.scenarios && typeof fragment.scenarios === "object") {
    target.scenarios = target.scenarios ?? {};
    for (const [k, v] of Object.entries(fragment.scenarios)) {
      if (v && typeof v === "object") {
        target.scenarios[k] = mergeFields(target.scenarios[k], v);
      }
    }
  }
  if (fragment.scenarioSteps && typeof fragment.scenarioSteps === "object") {
    target.scenarioSteps = target.scenarioSteps ?? {};
    for (const [k, v] of Object.entries(fragment.scenarioSteps)) {
      if (v && typeof v === "object") {
        target.scenarioSteps[k] = v;
      }
    }
  }
  if (Array.isArray(fragment.concepts) && fragment.concepts.length > 0) {
    const existing = target.concepts ?? [];
    const seen = new Set(existing.map((c) => c.term.toLowerCase()));
    for (const c of fragment.concepts) {
      if (!seen.has(c.term.toLowerCase())) {
        seen.add(c.term.toLowerCase());
        existing.push(c);
      }
    }
    target.concepts = existing;
  }
}
function applySemanticEnrichmentToSnapshot(snapshot, enrichment) {
  const next = structuredClone(snapshot);
  if (isValidTextBounds(enrichment.narrative)) {
    next.mainFlow.narrative = enrichment.narrative.trim();
  }
  next.mainFlow.source = "ai_enriched";
  for (const stage of next.mainFlow.stages) {
    const s = enrichment.stages?.[stage.id];
    if (s) {
      if (typeof s.title === "string" && s.title.trim().length >= 4) {
        stage.title = s.title.trim();
      }
      if (typeof s.subtitle === "string" && s.subtitle.trim().length >= 4) {
        stage.subtitle = s.subtitle.trim();
      }
      if (isValidTextBounds(s.description)) {
        stage.description = s.description.trim();
      }
    }
  }
  for (const sf of next.mainFlow.subFlows ?? []) {
    const u = enrichment.subFlows?.[sf.id];
    if (u) {
      if (typeof u.title === "string" && u.title.trim().length >= 4) {
        sf.title = u.title.trim();
      }
      if (typeof u.role === "string" && u.role.trim().length >= 4) {
        sf.role = u.role.trim();
      }
      if (isValidTextBounds(u.description)) {
        sf.description = u.description.trim();
      }
    }
  }
  for (const node of next.nodes) {
    const n = enrichment.nodes?.[node.id];
    if (n) {
      if (typeof n.title === "string" && n.title.trim().length >= 3) {
        node.displayName = n.title.trim();
      }
      if (typeof n.role === "string" && n.role.trim().length >= 3) {
        node.role = n.role.trim();
      }
      if (isValidTextBounds(n.summary)) {
        node.summary = n.summary.trim();
        node.summarySource = "ai";
      }
      if (node.diffStatus !== "unchanged") {
        if (isValidTextBounds(n.diffSummary)) {
          node.diffSummary = n.diffSummary.trim();
        }
        if (isValidTextBounds(n.changeRationale)) {
          node.changeRationale = n.changeRationale.trim();
        }
      }
    }
  }
  for (const scenario of next.scenarios ?? []) {
    let anyStepNodeEnriched = false;
    for (const step of scenario.steps) {
      const n = enrichment.nodes?.[step.nodeId];
      if (n) {
        anyStepNodeEnriched = true;
        if (typeof n.title === "string" && n.title.trim().length >= 3) {
          step.title = n.title.trim();
        }
        if (typeof n.role === "string" && n.role.trim().length >= 3) {
          step.role = n.role.trim();
        }
        if (isValidTextBounds(n.summary, 8, 520)) {
          step.story = n.summary.trim();
        }
        if (step.diffStatus !== "unchanged") {
          if (isValidTextBounds(n.diffSummary, 8, 520)) {
            const cleanDiff = n.diffSummary.trim();
            step.behavioralChange = cleanDiff.replace(/\.$/, "");
            step.diffSummary = cleanDiff;
          }
          if (isValidTextBounds(n.changeRationale, 8, 520)) {
            step.changeRationale = n.changeRationale.trim();
          }
        }
      }
      const st = enrichment.scenarioSteps?.[step.id];
      if (st) {
        if (typeof st.title === "string" && st.title.trim().length >= 3) {
          step.title = st.title.trim();
        }
        if (typeof st.role === "string" && st.role.trim().length >= 3) {
          step.role = st.role.trim();
        }
        if (isValidTextBounds(st.story, 8, 560)) {
          step.story = st.story.trim();
        }
        if (step.diffStatus !== "unchanged") {
          if (isValidTextBounds(st.diffSummary, 8, 560)) {
            const cleanStepDiff = st.diffSummary.trim();
            step.behavioralChange = cleanStepDiff.replace(/\.$/, "");
            step.diffSummary = cleanStepDiff;
          }
          if (isValidTextBounds(st.changeRationale, 8, 560)) {
            step.changeRationale = st.changeRationale.trim();
          }
        }
      }
    }
    const sc = enrichment.scenarios?.[scenario.id];
    if (sc) {
      if (typeof sc.title === "string" && sc.title.trim().length >= 4) {
        scenario.title = sc.title.trim();
      }
      if (isValidTextBounds(sc.story, 8, 560)) {
        scenario.story = sc.story.trim();
      }
      if (isValidTextBounds(sc.outcome, 8, 480)) {
        scenario.outcome = sc.outcome.trim();
      }
      if (scenario.diffStatus !== "unchanged") {
        if (isValidTextBounds(sc.diffSummary, 8, 560)) {
          const cleanScenarioDiff = sc.diffSummary.trim();
          scenario.behavioralDiffSummary = cleanScenarioDiff;
          scenario.diffSummary = cleanScenarioDiff;
        }
        if (isValidTextBounds(sc.changeRationale, 8, 560)) {
          scenario.changeRationale = sc.changeRationale.trim();
        }
      }
    } else if (anyStepNodeEnriched && scenario.steps.length > 0) {
      if (scenario.diffStatus !== "unchanged") {
        const leadDiff = scenario.steps.find(
          (s) => s.diffStatus !== "unchanged" && Boolean(s.diffSummary)
        )?.diffSummary;
        if (leadDiff) {
          scenario.behavioralDiffSummary = leadDiff;
          scenario.diffSummary = leadDiff;
        }
      }
    }
    if (!scenario.changeRationale) {
      const leadRationale = scenario.steps.find((s) => Boolean(s.changeRationale))?.changeRationale;
      if (leadRationale) {
        scenario.changeRationale = leadRationale;
      }
    }
  }
  if (enrichment.concepts && enrichment.concepts.length > 0) {
    next.concepts = enrichment.concepts;
  }
  return next;
}
function buildScenariosForOperationInput(snapshot, mergedNodes) {
  const scenarios = snapshot.scenarios ?? [];
  if (scenarios.length === 0) {
    return void 0;
  }
  return scenarios.slice(0, 24).map((sc) => ({
    id: sc.id,
    currentTitle: sc.title,
    triggerLabel: sc.triggerLabel,
    diffStatus: sc.diffStatus,
    currentStory: sc.story,
    currentOutcome: sc.outcome,
    ...sc.diffStatus !== "unchanged" ? {
      currentDiffSummary: sc.diffSummary ?? sc.behavioralDiffSummary,
      currentChangeRationale: sc.changeRationale
    } : {},
    steps: sc.steps.map((st) => {
      const enrichedNode = mergedNodes?.[st.nodeId];
      return {
        id: st.id,
        nodeId: st.nodeId,
        currentTitle: enrichedNode?.title || st.title,
        currentRole: enrichedNode?.role || st.role,
        diffStatus: st.diffStatus,
        currentStory: enrichedNode?.summary || st.story,
        ...st.diffStatus !== "unchanged" ? {
          currentDiffSummary: enrichedNode?.diffSummary ?? st.diffSummary ?? st.behavioralChange,
          currentChangeRationale: enrichedNode?.changeRationale ?? st.changeRationale
        } : {}
      };
    })
  }));
}
function buildEvidenceGraph(snapshot) {
  const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const callersById = /* @__PURE__ */ new Map();
  const calleesById = /* @__PURE__ */ new Map();
  for (const edge of snapshot.edges) {
    if (edge.kind === "implements" || edge.source === edge.target) continue;
    const callers = callersById.get(edge.target) ?? /* @__PURE__ */ new Set();
    callers.add(edge.source);
    callersById.set(edge.target, callers);
    const callees = calleesById.get(edge.source) ?? /* @__PURE__ */ new Set();
    callees.add(edge.target);
    calleesById.set(edge.source, callees);
  }
  return { nodeById, callersById, calleesById };
}
function authorDocOf(node) {
  return node.authorDoc ?? (node.summarySource === "doc" ? node.summary : void 0);
}
function titleOf(node) {
  return node.displayName || node.name;
}
function buildCodeExcerpt(node) {
  const lines = [];
  for (const m of node.methods.slice(0, 8)) {
    const doc = m.summary && m.summary.length >= 22 && /\s/.test(m.summary) ? ` // ${m.summary}` : "";
    lines.push(`${m.signature}${doc}`);
  }
  const mainMethod = [...node.methods].filter((m) => Boolean(m.codeSnippet)).sort((a, b) => b.endLine - b.startLine - (a.endLine - a.startLine))[0];
  const body = (mainMethod?.codeSnippet ?? node.codeSnippet ?? "").split(/\r?\n/).filter((l) => l.trim() && !/^\s*(?:import|using|from\s+\S+\s+import)\b/.test(l)).slice(0, MAX_BODY_LINES_IN_EXCERPT);
  if (body.length > 0) {
    lines.push("---", ...body);
  }
  return lines.join("\n").slice(0, MAX_CODE_EXCERPT_CHARS);
}
function describeNodeEvidence(node, graph) {
  const neighbourTitles = (ids, externals) => Array.from(ids ?? []).map((id) => graph.nodeById.get(id)).filter((n) => n !== void 0 && n.kind === "external" === externals).map(titleOf).slice(0, MAX_NEIGHBOURS_IN_EVIDENCE);
  const calledBy = neighbourTitles(graph.callersById.get(node.id), false);
  const calls = neighbourTitles(graph.calleesById.get(node.id), false);
  const externalSystems = neighbourTitles(graph.calleesById.get(node.id), true);
  const decisions = (node.decisions ?? []).map((d) => d.plainLanguage).filter(Boolean).slice(0, MAX_DECISIONS_IN_EVIDENCE);
  return {
    ...authorDocOf(node) ? { authorDoc: authorDocOf(node) } : {},
    ...calledBy.length > 0 ? { calledBy } : {},
    ...calls.length > 0 ? { calls } : {},
    ...externalSystems.length > 0 ? { externalSystems } : {},
    ...decisions.length > 0 ? { decisions } : {},
    codeExcerpt: buildCodeExcerpt(node)
  };
}
function buildShardOperationInput(snapshot, shard, totalShards) {
  const stageSet = new Set(shard.stageIds);
  const subFlowSet = new Set(shard.subFlowIds);
  const graph = buildEvidenceGraph(snapshot);
  return {
    phase: "shard",
    language: snapshotLanguage(snapshot),
    shardIndex: shard.shardIndex,
    totalShards,
    groupKey: shard.groupKey,
    repoName: snapshot.target.repoName,
    prContext: snapshot.target.prMetadata ? {
      number: snapshot.target.prMetadata.number,
      title: snapshot.target.prMetadata.title,
      bodyExcerpt: snapshot.target.prMetadata.body?.slice(0, 360)
    } : void 0,
    stages: snapshot.mainFlow.stages.filter((s) => stageSet.has(s.id)).map((s) => ({
      id: s.id,
      layer: s.layer,
      currentTitle: s.title,
      files: s.primaryFiles
    })),
    subFlows: (snapshot.mainFlow.subFlows ?? []).filter((sf) => subFlowSet.has(sf.id)).map((sf) => ({
      id: sf.id,
      stageId: sf.stageId,
      currentTitle: sf.title,
      nodes: sf.nodeIds
    })),
    nodes: shard.nodes.map((n) => ({
      id: n.id,
      name: n.name,
      currentTitle: n.displayName,
      currentRole: n.role,
      layer: n.layer,
      subsystemId: n.subsystemId,
      file: n.filePath,
      diffStatus: n.diffStatus,
      ...describeNodeEvidence(n, graph),
      methods: n.methods.slice(0, 6).map((m) => ({
        name: m.name,
        diffStatus: m.diffStatus
      })),
      ...n.diffStatus !== "unchanged" ? {
        currentDiffSummary: n.diffSummary,
        commitNotes: n.changeRationale ? [n.changeRationale] : void 0,
        diffExcerpt: compactDiffExcerpt(n.diffHunk)
      } : {}
    })),
    ...totalShards === 1 ? { scenarios: buildScenariosForOperationInput(snapshot) } : {}
  };
}
function buildReduceOperationInput(snapshot, shardNarratives, mergedStages, mergedNodes) {
  return {
    phase: "reduce",
    language: snapshotLanguage(snapshot),
    repoName: snapshot.target.repoName,
    prContext: snapshot.target.prMetadata ? {
      number: snapshot.target.prMetadata.number,
      title: snapshot.target.prMetadata.title,
      bodyExcerpt: snapshot.target.prMetadata.body?.slice(0, 360)
    } : void 0,
    subsystems: (snapshot.subsystems ?? []).map((sub) => ({
      id: sub.id,
      name: sub.name,
      kind: sub.kind,
      nodeCount: sub.nodeCount,
      changedCount: sub.changedCount
    })),
    stages: snapshot.mainFlow.stages.map((s) => ({
      id: s.id,
      layer: s.layer,
      currentTitle: mergedStages[s.id]?.title ?? s.title,
      currentDescription: mergedStages[s.id]?.description ?? s.description
    })),
    scenarios: buildScenariosForOperationInput(snapshot, mergedNodes),
    shardHighlights: shardNarratives
  };
}
async function runBackgroundSemanticEnrichment(snapshot, signature, options) {
  if (process.env.MOLECODE_DISABLE_BG_AI === "1" && !options?.completeFn && !options?.ignoreDisableEnv) {
    return null;
  }
  const effectiveSig = signature || computeSemanticSignature(snapshot);
  const shards = partitionSnapshotIntoShards(snapshot, DEFAULT_SHARD_SIZE);
  if (shards.length === 0) {
    return null;
  }
  const runner = options?.completeFn ?? completePrompt;
  const concurrency = Math.max(
    1,
    Math.min(options?.concurrency ?? DEFAULT_SHARD_CONCURRENCY, 4)
  );
  const shardResults = new Array(shards.length).fill(
    null
  );
  const uncachedIndices = [];
  for (let i = 0; i < shards.length; i++) {
    const cachedShard = loadCachedSemanticShard(shards[i].shardHash);
    if (cachedShard) {
      shardResults[i] = cachedShard;
    } else {
      uncachedIndices.push(i);
    }
  }
  if (uncachedIndices.length === 0) {
    const cachedTop = loadCachedSemanticEnrichment(effectiveSig);
    if (cachedTop) {
      options?.onPartialSnapshot?.(
        applySemanticEnrichmentToSnapshot(snapshot, cachedTop)
      );
      return cachedTop;
    }
  }
  const merged = {
    narrative: "",
    stages: {},
    subFlows: {},
    nodes: {}
  };
  let cachedCount = 0;
  for (const res of shardResults) {
    if (res) {
      mergeEnrichmentInto(merged, res);
      cachedCount += 1;
    }
  }
  if (cachedCount > 0 && uncachedIndices.length > 0 && options?.onPartialSnapshot) {
    options.onPartialSnapshot(applySemanticEnrichmentToSnapshot(snapshot, merged));
  }
  logAi(`starting: ${shards.length} shard(s), ${uncachedIndices.length} uncached, concurrency ${concurrency}`);
  const journeysFragment = await runJourneysPass(snapshot, runner).catch(() => null);
  if (journeysFragment) {
    mergeEnrichmentInto(merged, journeysFragment);
    options?.onPartialSnapshot?.(applySemanticEnrichmentToSnapshot(snapshot, merged));
  }
  if (uncachedIndices.length > 0) {
    await mapWithConcurrency(uncachedIndices, concurrency, async (shardIdx) => {
      const shard = shards[shardIdx];
      const opInput = buildShardOperationInput(snapshot, shard, shards.length);
      const opResult = await runSemanticComprehensionOperation(
        opInput,
        (prompt, opts) => runner(prompt, {
          cwd: snapshot.target.repoPath,
          jsonMode: true,
          timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS
        }),
        { timeoutMs: AI_CALL_TIMEOUT_MS, log: logAi, label: `shard ${shardIdx + 1}/${shards.length}` }
      );
      if (!opResult.output) {
        return;
      }
      const fragment = {
        narrative: opResult.output.narrative,
        stages: opResult.output.stages,
        subFlows: opResult.output.subFlows,
        nodes: opResult.output.nodes,
        scenarios: opResult.output.scenarios,
        scenarioSteps: opResult.output.scenarioSteps,
        concepts: opResult.output.concepts
      };
      shardResults[shardIdx] = fragment;
      saveCachedSemanticShard(shard.shardHash, fragment);
      mergeEnrichmentInto(merged, fragment);
      options?.onPartialSnapshot?.(
        applySemanticEnrichmentToSnapshot(snapshot, merged)
      );
    });
  }
  const anyShardSucceeded = shardResults.some((r) => r !== null);
  if (!anyShardSucceeded) {
    return journeysFragment;
  }
  const orderedMerged = {
    narrative: "",
    stages: {},
    subFlows: {},
    nodes: {},
    scenarios: {},
    scenarioSteps: {}
  };
  const shardNarratives = [];
  if (journeysFragment) {
    mergeEnrichmentInto(orderedMerged, journeysFragment);
  }
  for (let i = 0; i < shards.length; i++) {
    const frag = shardResults[i];
    if (!frag) {
      continue;
    }
    mergeEnrichmentInto(orderedMerged, frag);
    if (frag.narrative) {
      shardNarratives.push({
        groupKey: shards[i].groupKey,
        narrative: frag.narrative
      });
    }
  }
  if (shards.length > 1) {
    const reduceInput = buildReduceOperationInput(
      snapshot,
      shardNarratives,
      orderedMerged.stages,
      orderedMerged.nodes
    );
    const reduceResult = await runSemanticComprehensionOperation(
      reduceInput,
      (prompt, opts) => runner(prompt, {
        cwd: snapshot.target.repoPath,
        jsonMode: true,
        timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS
      }),
      { timeoutMs: AI_CALL_TIMEOUT_MS, log: logAi, label: "reduce" }
    );
    if (reduceResult.output) {
      if (isValidTextBounds(reduceResult.output.narrative)) {
        orderedMerged.narrative = reduceResult.output.narrative.trim();
      }
      for (const [stageId, stageVal] of Object.entries(reduceResult.output.stages)) {
        if (stageVal && typeof stageVal === "object") {
          orderedMerged.stages[stageId] = {
            ...orderedMerged.stages[stageId],
            ...stageVal
          };
        }
      }
      for (const [scId, scVal] of Object.entries(reduceResult.output.scenarios)) {
        if (scVal && typeof scVal === "object") {
          orderedMerged.scenarios = orderedMerged.scenarios ?? {};
          orderedMerged.scenarios[scId] = mergeFields(orderedMerged.scenarios[scId], scVal);
        }
      }
      for (const [stId, stVal] of Object.entries(
        reduceResult.output.scenarioSteps
      )) {
        if (stVal && typeof stVal === "object") {
          orderedMerged.scenarioSteps = orderedMerged.scenarioSteps ?? {};
          orderedMerged.scenarioSteps[stId] = mergeFields(orderedMerged.scenarioSteps[stId], stVal);
        }
      }
    }
  }
  saveCachedSemanticEnrichment(effectiveSig, orderedMerged);
  if (shards.length > 1) {
    options?.onPartialSnapshot?.(
      applySemanticEnrichmentToSnapshot(snapshot, orderedMerged)
    );
  }
  return orderedMerged;
}
var DEFAULT_SHARD_SIZE, MAX_SHARD_EVIDENCE_CHARS, DEFAULT_SHARD_CONCURRENCY, AI_CALL_TIMEOUT_MS, MAX_NEIGHBOURS_IN_EVIDENCE, MAX_DECISIONS_IN_EVIDENCE, MAX_CODE_EXCERPT_CHARS, MAX_BODY_LINES_IN_EXCERPT;
var init_ai_enricher = __esm({
  "src/core/ai-enricher.ts"() {
    "use strict";
    init_ai_provider();
    init_comprehension_operation();
    init_i18n();
    DEFAULT_SHARD_SIZE = 14;
    MAX_SHARD_EVIDENCE_CHARS = 12e3;
    DEFAULT_SHARD_CONCURRENCY = 3;
    AI_CALL_TIMEOUT_MS = 18e4;
    MAX_NEIGHBOURS_IN_EVIDENCE = 6;
    MAX_DECISIONS_IN_EVIDENCE = 5;
    MAX_CODE_EXCERPT_CHARS = 700;
    MAX_BODY_LINES_IN_EXCERPT = 24;
  }
});

// src/core/analyzer/polyglot-parser.ts
import path13 from "node:path";
function detectLanguage2(filePath) {
  const ext = path13.posix.extname(filePath.replace(/\\/g, "/")).toLowerCase();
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
function cleanDocEvidence(doc, symbolName) {
  if (!doc) return "";
  const flattened = doc.replace(/`+/g, "").replace(/\s+/g, " ").trim();
  const firstSentence2 = flattened.match(/^(.+?[.!?])(?:\s|$)/)?.[1] ?? "";
  const cleaned = firstSentence2 || (flattened.length < 200 ? flattened : "");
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
function describeDecisionPlainLanguage(params) {
  const { kind, predicate, throwsInGuard, isWhileLoop, isSwitch, lookaheadLines } = params;
  const lower = predicate.toLowerCase();
  const subject = extractConditionSubject(predicate);
  if (kind === "guard") {
    const isNullOrEmptyCheck = lower.includes("isnullorempty") || lower.includes("isnullorwhitespace") || lower.includes("== null") || lower.includes("=== null") || lower.includes("!= null") || lower.includes("!== null") || lower.includes("undefined") || lower.includes("is none") || lower.startsWith("!") || lower.startsWith("not ") || lower.includes(".length === 0") || lower.includes(".length == 0");
    if (isNullOrEmptyCheck) {
      return subject ? `Guards against invalid or empty ${subject} before continuing` : "Guards against invalid or empty input before continuing";
    }
    if (lower.includes("auth") || lower.includes("token") || lower.includes("permission")) {
      return "Guards against unauthorized or unauthenticated access before continuing";
    }
    if (/[<>]=?\s*0\b/.test(lower) || lower.includes("isnan")) {
      return subject ? `Guards against out-of-range ${subject} before continuing` : "Guards against out-of-range numeric input before continuing";
    }
    if (throwsInGuard) {
      return subject ? `Rejects execution early when ${subject} validation fails` : "Rejects execution early when precondition validation fails";
    }
    return subject ? `Returns early when ${subject} precondition is not met` : "Guards against invalid state before continuing";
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
      return subject ? `Routes workflow across distinct ${subject} cases` : "Routes workflow across distinct execution cases";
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
    return subject ? `Branches workflow when ${subject} condition matches` : "Branches execution path when runtime condition matches";
  }
  if (kind === "loop") {
    if (isWhileLoop) {
      return subject ? `Repeats processing while ${subject} condition holds` : "Repeats processing while continuation condition holds";
    }
    return subject ? `Iterates through each item in ${subject}` : "Iterates through collection items in sequence";
  }
  if (kind === "try_catch") {
    const joinedLookahead = (lookaheadLines ?? []).join("\n").toLowerCase();
    if (joinedLookahead.includes("sql") || joinedLookahead.includes("db")) {
      return "Wraps execution in error recovery block for database operations";
    }
    if (joinedLookahead.includes("http") || joinedLookahead.includes("fetch") || joinedLookahead.includes("timeout")) {
      return "Wraps execution in error recovery block for external network calls";
    }
    return "Wraps execution in error recovery block";
  }
  if (lower.includes("argument") || lower.includes("valueerror") || lower.includes("typeerror") || lower.includes("validation")) {
    return subject ? `Raises validation error when ${subject} is invalid` : "Raises validation error when input violates domain rules";
  }
  if (lower.includes("unauthorized") || lower.includes("forbidden") || lower.includes("permission")) {
    return "Raises authorization error when caller lacks required access";
  }
  if (lower.includes("notfound") || lower.includes("keyerror")) {
    return "Raises not-found error when target record is missing";
  }
  return subject ? `Raises explicit failure when ${subject} operation cannot complete` : "Raises explicit error to halt invalid execution";
}
function extractDecisionsFromBody(nodeId, bodyLines, startLine, language, skipSignatureHeader = true) {
  const decisions = [];
  const seenLines = /* @__PURE__ */ new Set();
  const beginIdx = skipSignatureHeader && bodyLines.length > 1 ? 1 : 0;
  const pushDecision = (absLine, kind, predicateSource, plainLanguage) => {
    if (seenLines.has(absLine) || decisions.length >= 25 || (kind === "guard" || kind === "branch") && isTrivialPlumbingPredicate(predicateSource)) {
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
        describeDecisionPlainLanguage({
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
              describeDecisionPlainLanguage({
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
          describeDecisionPlainLanguage({ kind, predicate: cond })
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
            describeDecisionPlainLanguage({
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
        describeDecisionPlainLanguage({ kind, predicate: cond })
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
        describeDecisionPlainLanguage({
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
        describeDecisionPlainLanguage({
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
        describeDecisionPlainLanguage({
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
        triggerLabel: "User Action \xB7 Interactive UI"
      };
    }
    return null;
  }
  if (lowerPath.endsWith("mcp-server.ts") || lowerPath.endsWith("mcp-server.js") || lowerPath.includes("/mcp/") || node.layer === "api" && /\bMcpServer\b|["']tools\/call["']/.test(nodeSource)) {
    return {
      triggerKind: "mcp_tool",
      triggerLabel: "MCP \xB7 Agent Tool Request"
    };
  }
  if (lowerPath.endsWith("/cli.ts") || lowerPath === "cli.ts" || lowerPath.endsWith("/cli.js") || lowerPath.endsWith("/cli.py") || lowerName === "cli" || node.layer === "api" && /\bprocess\.argv\b|\bargparse\.ArgumentParser\b|\bSystem\.CommandLine\b/.test(
    nodeSource
  )) {
    return {
      triggerKind: "cli_command",
      triggerLabel: "CLI \xB7 Command Invocation"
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
        triggerLabel: hasSse ? "HTTP Server \xB7 Local API & SSE" : "HTTP Server \xB7 API Host"
      };
    }
    return {
      triggerKind: "http_route",
      triggerLabel: subject ? `HTTP API \xB7 ${subject} Request` : "HTTP API \xB7 Request Handler"
    };
  }
  if (/\b(?:EventHubConsumer\w*|ServiceBusProcessor\w*|KafkaConsumer\w*|BackgroundService)\b/.test(
    nodeSource
  ) || /(?:Consumer|Processor|Worker|Subscriber|Listener)$/i.test(node.name)) {
    if (node.language === "csharp" || node.language === "python" || /(?:Consumer|Worker|Subscriber|Listener)$/i.test(node.name)) {
      return {
        triggerKind: "event_consumer",
        triggerLabel: subject ? `Event Stream \xB7 ${subject} Consumer` : "Event Stream \xB7 Message Consumer"
      };
    }
  }
  if (/\b(?:TimerTrigger|CronJob|@Scheduled|cron\.schedule|Hangfire|Quartz)\b/.test(
    nodeSource
  ) || /(?:Scheduler|CronJob|NightlyJob|PeriodicSync)$/i.test(node.name)) {
    return {
      triggerKind: "scheduled_job",
      triggerLabel: subject ? `Scheduled Job \xB7 ${subject}` : "Scheduled Job \xB7 Periodic Task"
    };
  }
  const hasCopilotOrExtImport = imports.some(
    (imp) => /(?:@microsoft\/copilot-sdk|^vscode$)/.test(imp.toLowerCase())
  );
  if (hasCopilotOrExtImport || (lowerPath.endsWith("/extension.ts") || lowerPath === "extension.ts" || lowerPath.endsWith("/extension.js") || lowerPath.includes(".github/extensions/")) && /\b(?:joinSession|createCanvas|activate)\s*\(/.test(nodeSource)) {
    return {
      triggerKind: "mcp_tool",
      triggerLabel: "Copilot Extension \xB7 Canvas & Tools"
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
  const baseFileName = path13.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.[A-Za-z0-9]+$/, "");
  const moduleDisplayName = baseFileName === "index" ? `${path13.posix.basename(path13.posix.dirname(filePath.replace(/\\/g, "/")))}/index` : baseFileName;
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
  const moduleName = path13.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.py$/, "");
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
  const baseName = path13.posix.basename(filePath.replace(/\\/g, "/")).replace(/\.[A-Za-z0-9]+$/, "");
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
  const lang = detectLanguage2(normalizedPath);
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
      node.triggerLabel = trigger.triggerLabel;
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
var MIN_DOC_EVIDENCE_LENGTH, CODE_SYMBOL_EXTERNAL_PATTERNS, CALL_EXPRESSION_EXTERNAL_PATTERNS, IMPORT_PACKAGE_EXTERNAL_PATTERNS, NOISE_PREDICATE_TOKENS, ACRONYM_TOKENS, RETRY_SIGNAL_REGEX;
var init_polyglot_parser = __esm({
  "src/core/analyzer/polyglot-parser.ts"() {
    "use strict";
    init_i18n();
    MIN_DOC_EVIDENCE_LENGTH = 22;
    CODE_SYMBOL_EXTERNAL_PATTERNS = [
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
    CALL_EXPRESSION_EXTERNAL_PATTERNS = [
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
    IMPORT_PACKAGE_EXTERNAL_PATTERNS = [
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
    NOISE_PREDICATE_TOKENS = /* @__PURE__ */ new Set([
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
    ACRONYM_TOKENS = /* @__PURE__ */ new Set([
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
    RETRY_SIGNAL_REGEX = /\b(?:retry|retries|maxRetries|max_retries|retryCount|attempt|attempts|maxAttempts|backoff|TooManyRequests)\b|\bstatus\s*===\s*429\b|\bstatusCode\s*==\s*429\b|\b429\b/i;
  }
});

// src/core/parallel-analyzer.ts
import fs11 from "node:fs";
import os7 from "node:os";
import path14 from "node:path";
import { fileURLToPath as fileURLToPath3, pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
function resolveWorkerScriptPath() {
  try {
    const adjacentUrl = new URL("./parse-worker.mjs", import.meta.url);
    const adjacentPath = fileURLToPath3(adjacentUrl);
    if (fs11.existsSync(adjacentPath)) {
      return adjacentPath;
    }
  } catch {
  }
  try {
    const hereDir = path14.dirname(fileURLToPath3(import.meta.url));
    const distFromSrc = path14.resolve(hereDir, "../../dist/parse-worker.mjs");
    if (fs11.existsSync(distFromSrc)) {
      return distFromSrc;
    }
    const extFromSrc = path14.resolve(
      hereDir,
      "../../.github/extensions/molecode/parse-worker.mjs"
    );
    if (fs11.existsSync(extFromSrc)) {
      return extFromSrc;
    }
  } catch {
  }
  const cwdDist = path14.resolve(process.cwd(), "dist/parse-worker.mjs");
  if (fs11.existsSync(cwdDist)) {
    return cwdDist;
  }
  return null;
}
function runWorkerBatch(workerScriptPath, batch) {
  return new Promise((resolve2, reject) => {
    let settled = false;
    const worker = new Worker(pathToFileURL(workerScriptPath), {
      workerData: { batch }
    });
    worker.once("message", (msg) => {
      if (!settled) {
        settled = true;
        resolve2(Array.isArray(msg) ? msg : []);
      }
    });
    worker.once("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    worker.once("exit", (code) => {
      if (!settled) {
        settled = true;
        if (code === 0) {
          resolve2([]);
        } else {
          reject(new Error(`Parse worker exited with code ${code}`));
        }
      }
    });
  });
}
async function parseInlineChunked(items) {
  const results = [];
  const chunkSize = 16;
  for (let i = 0; i < items.length; i += chunkSize) {
    const slice = items.slice(i, i + chunkSize);
    for (const item of slice) {
      const parsed = parseSourceFile(item.filePath, item.content);
      setCachedParsedFile(item.filePath, item.blobSha, parsed);
      results.push(parsed);
    }
    if (i + chunkSize < items.length) {
      await new Promise((resolve2) => setImmediate(resolve2));
    }
  }
  return results;
}
async function parseUncachedFiles(uncached, options) {
  if (uncached.length === 0) {
    return { results: [], usedWorkers: false, workerCount: 0 };
  }
  const shouldTryWorkers = options?.forceWorkers === true || uncached.length >= WORKER_FILE_THRESHOLD;
  const workerScriptPath = shouldTryWorkers ? resolveWorkerScriptPath() : null;
  if (!shouldTryWorkers || !workerScriptPath) {
    const results = await parseInlineChunked(uncached);
    results.sort(
      (a, b) => a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return { results, usedWorkers: false, workerCount: 0 };
  }
  const cpuCount = Math.max(1, os7.cpus().length || 1);
  const maxAllowed = options?.maxWorkers ? Math.max(1, Math.min(options.maxWorkers, 8)) : 8;
  const workerCount = Math.max(
    1,
    Math.min(cpuCount, maxAllowed, Math.ceil(uncached.length / 8))
  );
  const partitions = Array.from(
    { length: workerCount },
    () => []
  );
  for (let i = 0; i < uncached.length; i++) {
    partitions[i % workerCount].push(uncached[i]);
  }
  const nonEmptyPartitions = partitions.filter((p) => p.length > 0);
  try {
    const shaByPath = /* @__PURE__ */ new Map();
    for (const item of uncached) {
      shaByPath.set(item.filePath, item.blobSha);
    }
    const batchOutputs = await Promise.all(
      nonEmptyPartitions.map(
        (part) => runWorkerBatch(
          workerScriptPath,
          part.map((item) => ({
            filePath: item.filePath,
            content: item.content
          }))
        )
      )
    );
    const combined = [];
    for (const batchResult of batchOutputs) {
      for (const parsed of batchResult) {
        const blobSha = shaByPath.get(parsed.filePath);
        if (blobSha) {
          setCachedParsedFile(parsed.filePath, blobSha, parsed);
        }
        combined.push(parsed);
      }
    }
    combined.sort(
      (a, b) => a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return {
      results: combined,
      usedWorkers: true,
      workerCount: nonEmptyPartitions.length
    };
  } catch {
    const results = await parseInlineChunked(uncached);
    results.sort(
      (a, b) => a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return { results, usedWorkers: false, workerCount: 0 };
  }
}
async function analyzeIndexedFiles(repoPath, ref, entries, options) {
  if (entries.length === 0) {
    return { results: [], usedWorkers: false, workerCount: 0 };
  }
  const cachedResults = [];
  const missingEntries = [];
  for (const entry of entries) {
    const cached = getCachedParsedFile(entry.path, entry.blobSha);
    if (cached) {
      cachedResults.push(cached);
    } else {
      missingEntries.push(entry);
    }
  }
  if (missingEntries.length === 0) {
    cachedResults.sort(
      (a, b) => a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    return { results: cachedResults, usedWorkers: false, workerCount: 0 };
  }
  const uncachedInputs = [];
  if (ref === "WORKING") {
    for (const entry of missingEntries) {
      let content = entry.content;
      if (content === void 0) {
        try {
          const absPath = path14.join(repoPath, ...entry.path.split("/"));
          content = fs11.readFileSync(absPath, "utf8");
        } catch {
          continue;
        }
      }
      uncachedInputs.push({
        filePath: entry.path,
        blobSha: entry.blobSha,
        content
      });
    }
  } else {
    const shasToFetch = missingEntries.filter((e) => e.content === void 0).map((e) => e.blobSha);
    const blobMap = await readGitBlobsBatch(repoPath, shasToFetch);
    for (const entry of missingEntries) {
      const content = entry.content ?? blobMap.get(entry.blobSha);
      if (content !== void 0) {
        uncachedInputs.push({
          filePath: entry.path,
          blobSha: entry.blobSha,
          content
        });
      }
    }
  }
  const parsedOutcome = await parseUncachedFiles(uncachedInputs, options);
  const allResults = [...cachedResults, ...parsedOutcome.results];
  allResults.sort(
    (a, b) => a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
  );
  return {
    results: allResults,
    usedWorkers: parsedOutcome.usedWorkers,
    workerCount: parsedOutcome.workerCount
  };
}
var WORKER_FILE_THRESHOLD;
var init_parallel_analyzer = __esm({
  "src/core/parallel-analyzer.ts"() {
    "use strict";
    init_polyglot_parser();
    init_git_utils();
    init_parse_cache();
    WORKER_FILE_THRESHOLD = 24;
  }
});

// src/core/analyzer/diff-engine.ts
import path15 from "node:path";
function hasAnyLineInRange(linesSet, startLine, endLine) {
  for (let ln = startLine; ln <= endLine; ln++) {
    if (linesSet.has(ln)) {
      return true;
    }
  }
  return false;
}
function buildIntentEdgeLabel(srcNode, targetNode, kind) {
  if (kind === "layer_bypass") {
    return "Direct layer bypass";
  }
  if (kind === "implements") {
    return "Fulfills contract";
  }
  if (kind === "external_io") {
    switch (targetNode.externalServiceKind) {
      case "azure-eventhub":
        return "Event stream";
      case "service-bus":
        return "Queue message";
      case "blob-storage":
        return "Blob storage I/O";
      case "sql-database":
        return "SQL read / write";
      case "kusto":
        return "Analytics query";
      case "cosmos-nosql":
        return "Document store";
      case "redis-cache":
        return "Cache lookup";
      case "key-vault":
        return "Secret lookup";
      case "ai-provider":
        return "Model inference";
      case "github":
      case "azure-devops":
        return "PR & repo API";
      case "git-vcs":
        return "Git ref inspection";
      case "filesystem":
        return "Disk storage";
      default:
        return "External call";
    }
  }
  if (srcNode.layer === "presentation" && targetNode.layer === "api") {
    return "User action";
  }
  if (srcNode.layer === "api" && targetNode.layer === "application") {
    return "Dispatches workflow";
  }
  if (targetNode.layer === "domain") {
    return "Applies domain rules";
  }
  if (targetNode.layer === "infrastructure") {
    return "Persists records";
  }
  return "Delegates flow";
}
function resolveImportToFilePath(fromFile, importSpec, knownFiles, language) {
  if (importSpec.startsWith(".")) {
    const fromDir = path15.posix.dirname(fromFile);
    const rawTarget = path15.posix.normalize(path15.posix.join(fromDir, importSpec)).replace(/\.(?:js|mjs|cjs)$/, "");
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
function buildGraphFromParsedFiles(parsedFiles, t = createTranslator(DEFAULT_LANGUAGE)) {
  const nodes = [];
  const nodeById = /* @__PURE__ */ new Map();
  const nodesByName = /* @__PURE__ */ new Map();
  const nodesByMethodName = /* @__PURE__ */ new Map();
  const nodesByFile = /* @__PURE__ */ new Map();
  const knownFiles = /* @__PURE__ */ new Set();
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
  const interfaceToImpls = /* @__PURE__ */ new Map();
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
  const edgeMap = /* @__PURE__ */ new Map();
  const externalNodesMap = /* @__PURE__ */ new Map();
  const addEdge = (edge) => {
    if (edge.source === edge.target) {
      return;
    }
    if (!edgeMap.has(edge.id)) {
      edgeMap.set(edge.id, edge);
    }
  };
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
  const directImportsByFile = /* @__PURE__ */ new Map();
  for (const pf of parsedFiles) {
    const set = /* @__PURE__ */ new Set();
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
  for (const pf of parsedFiles) {
    const sourceFileNodes = pf.nodes;
    const directImported = directImportsByFile.get(pf.filePath) ?? /* @__PURE__ */ new Set();
    const importedFileSet = new Set(directImported);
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
    const isExplicitImportLang = pf.language === "typescript" || pf.language === "javascript" || pf.language === "python";
    const isAllowedCrossFileTarget = (target) => {
      if (target.filePath === pf.filePath) {
        return true;
      }
      const targetAlsoExplicitImportLang = target.language === "typescript" || target.language === "javascript" || target.language === "python";
      if (isExplicitImportLang && targetAlsoExplicitImportLang) {
        return importedFileSet.has(target.filePath);
      }
      return true;
    };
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
    for (const call of pf.calls) {
      const srcNode = nodeById.get(call.sourceNodeId);
      if (!srcNode) continue;
      let matchedTargets = [];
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
            matchedTargets = srcNode.layer !== "presentation" ? byMethod.filter((n) => n.layer !== "presentation") : byMethod;
          }
        }
      }
      for (const target of matchedTargets) {
        if (target.id === srcNode.id) continue;
        const isBypass = (srcNode.layer === "presentation" || srcNode.layer === "api") && target.layer === "infrastructure" && target.kind !== "interface" && nodes.some((n) => n.layer === "application");
        const edgeKind = isBypass ? "layer_bypass" : "calls";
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
        label: srcNodeForExt ? buildIntentEdgeLabel(srcNodeForExt, extNode, "external_io") : "External I/O",
        sourceMethod: ext.sourceMethodName,
        diffStatus: "unchanged"
      });
    }
  }
  const serverNodesByRoute = /* @__PURE__ */ new Map();
  for (const pf of parsedFiles) {
    if (!pf.httpServerRoutes || pf.httpServerRoutes.length === 0 || pf.nodes.length === 0) {
      continue;
    }
    const srvNode = pf.nodes.find((n) => n.triggerKind === "http_route" || n.layer === "api") ?? pf.nodes[0];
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
          id: `http::${clientNode.id}->${srvNode.id}`,
          source: clientNode.id,
          target: srvNode.id,
          kind: "calls",
          label: "HTTP API request",
          diffStatus: "unchanged"
        });
      }
    }
  }
  const KIND_PRIORITY = {
    layer_bypass: 0,
    calls: 1,
    external_io: 2,
    injects: 3,
    implements: 4,
    imports: 5
  };
  const bestByPair = /* @__PURE__ */ new Map();
  for (const edge of edgeMap.values()) {
    const pairKey = `${edge.source}=>${edge.target}`;
    const existing = bestByPair.get(pairKey);
    if (!existing) {
      bestByPair.set(pairKey, { ...edge });
      continue;
    }
    const edgeRank = KIND_PRIORITY[edge.kind] - (edge.isResolvedFromInterface ? 0.2 : 0);
    const existingRank = KIND_PRIORITY[existing.kind] - (existing.isResolvedFromInterface ? 0.2 : 0);
    if (edgeRank < existingRank) {
      const nextIsBypass = edge.kind === "layer_bypass";
      bestByPair.set(pairKey, {
        ...edge,
        viaInterface: nextIsBypass ? void 0 : edge.viaInterface ?? existing.viaInterface,
        isResolvedFromInterface: nextIsBypass ? false : edge.isResolvedFromInterface || existing.isResolvedFromInterface
      });
    } else if (existing.kind !== "layer_bypass") {
      if (!existing.viaInterface && edge.viaInterface) {
        existing.viaInterface = edge.viaInterface;
        existing.isResolvedFromInterface = true;
      }
    }
  }
  const collapsedEdges = Array.from(bestByPair.values());
  for (const node of nodes) {
    const isOrchestratorCandidate = !node.triggerKind && !node.isBarrel && node.kind !== "interface" && node.kind !== "external" && node.kind !== "module" && node.layer !== "shared" && node.layer !== "presentation" && /(?:Engine|Orchestrator)$/i.test(node.name);
    if (!isOrchestratorCandidate) {
      continue;
    }
    const outboundCausalEdges = collapsedEdges.filter(
      (e) => e.source === node.id && e.target !== node.id && (e.kind === "calls" || e.kind === "injects" || e.kind === "layer_bypass")
    );
    if (outboundCausalEdges.length === 0) {
      continue;
    }
    const inboundCausalEdges = collapsedEdges.filter(
      (e) => e.target === node.id && (e.kind === "calls" || e.kind === "injects" || e.kind === "layer_bypass")
    );
    const hasNonUiApiCaller = inboundCausalEdges.some((e) => {
      const caller = nodeById.get(e.source);
      return caller !== void 0 && caller.layer !== "presentation" && caller.layer !== "api";
    });
    if (!hasNonUiApiCaller && node.methods.length > 0) {
      node.triggerKind = "orchestrator";
      node.triggerLabel = "Core Workflow \xB7 Orchestrator";
    }
  }
  return { nodes, edges: collapsedEdges };
}
function humanizePhrase(rawName) {
  const stripped = rawName.replace(/^_+/, "").replace(/_+$/, "").replace(/\(\)$/, "").replace(/^I([A-Z][a-z0-9])/, "$1");
  const words = stripped.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d+)/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (words.length === 0) {
    return "operation";
  }
  return words.map((w) => {
    const low = w.toLowerCase();
    if (DIFF_ACRONYMS.has(low)) {
      return low.toUpperCase();
    }
    return low;
  }).join(" ");
}
function humanizeNodeLabel(node) {
  if (node.displayName && node.displayName.trim().length > 0 && !node.displayName.includes("(") && !/\.[a-z0-9]{1,4}$/i.test(node.displayName)) {
    return node.displayName.trim().replace(/([A-Za-z])(\d+)/g, "$1 $2");
  }
  const phrase = humanizePhrase(node.name);
  return phrase.split(" ").map((w) => DIFF_ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
function joinNaturalList(items, t, maxItems = 3) {
  const unique = [];
  const seen = /* @__PURE__ */ new Set();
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
function extractConcreteHunkSignals(hunks) {
  const routes = [];
  const errorMessages = [];
  const uiLabels = [];
  const statusCodes = [];
  const configKeys = [];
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
function summarizeChangedDecisions(node, t) {
  const changed = (node.decisions ?? []).filter((d) => d.diffStatus !== "unchanged");
  const phrases = [];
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
function synthesizeConcreteNodeDiffSummary(node, allEdges, nodeById, t) {
  if (node.kind === "external" || node.diffStatus === "unchanged") {
    return void 0;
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
    const activeTargetLabels = outboundEdges.filter((e) => e.diffStatus !== "removed").map((e) => nodeById.get(e.target)).filter((t2) => t2 !== void 0 && t2.kind !== "interface").map((t2) => humanizeNodeLabel(t2));
    const decisionPhrases2 = summarizeChangedDecisions(node, t);
    if (node.layer === "presentation" || node.kind === "component") {
      const details = [
        hunkSignals.uiLabels.length > 0 ? t("fallback.changes.node.viewFor", { labels: joinNaturalList(hunkSignals.uiLabels, t, 2) }) : "",
        methodPhrases.length > 0 ? t("fallback.changes.node.viewTo", { actions: joinNaturalList(methodPhrases, t, 2) }) : "",
        activeTargetLabels.length > 0 ? t("fallback.changes.node.viewSendsTo", { targets: joinNaturalList(activeTargetLabels, t, 2) }) : ""
      ].join("");
      return t("fallback.changes.node.addsView", { title, details });
    }
    if (node.triggerKind === "http_route" || hunkSignals.routes.length > 0) {
      const routeLabel = hunkSignals.routes[0] ?? t("fallback.changes.node.incomingHttp");
      const details = [
        methodPhrases.length > 0 ? t("fallback.changes.node.routeTo", { actions: joinNaturalList(methodPhrases, t, 2) }) : "",
        activeTargetLabels.length > 0 ? t("fallback.changes.node.routeThrough", { targets: joinNaturalList(activeTargetLabels, t, 2) }) : ""
      ].join("");
      return t("fallback.changes.node.addsRoute", { title, route: routeLabel, details });
    }
    if (methodPhrases.length > 0) {
      const details = [
        activeTargetLabels.length > 0 ? t("fallback.changes.node.using", { targets: joinNaturalList(activeTargetLabels, t, 2) }) : "",
        decisionPhrases2.length > 0 ? t("fallback.changes.node.enforcing", { rules: joinNaturalList(decisionPhrases2, t, 2) }) : ""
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
    const formerCallers = inboundEdges.filter((e) => e.diffStatus === "removed").map((e) => nodeById.get(e.source)).filter((s) => s !== void 0).map((s) => humanizeNodeLabel(s));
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
  const clauses = [];
  const addedBypassTargets = outboundEdges.filter((e) => e.diffStatus === "added" && e.kind === "layer_bypass").map((e) => nodeById.get(e.target)).filter((t2) => t2 !== void 0).map((t2) => humanizeNodeLabel(t2));
  const addedRegularTargets = outboundEdges.filter((e) => e.diffStatus === "added" && e.kind !== "layer_bypass").map((e) => nodeById.get(e.target)).filter((t2) => t2 !== void 0 && t2.kind !== "interface").map((t2) => humanizeNodeLabel(t2));
  const removedTargets = outboundEdges.filter((e) => e.diffStatus === "removed").map((e) => nodeById.get(e.target)).filter((t2) => t2 !== void 0 && t2.kind !== "interface").map((t2) => humanizeNodeLabel(t2));
  if (addedBypassTargets.length > 0) {
    clauses.push(
      t("fallback.changes.clauses.callsDirectly", { targets: joinNaturalList(addedBypassTargets, t, 2) })
    );
  }
  if (addedRegularTargets.length > 0) {
    clauses.push(t("fallback.changes.clauses.nowConnectsTo", { targets: joinNaturalList(addedRegularTargets, t, 2) }));
  }
  const addedMethods = node.methods.filter((m) => m.diffStatus === "added").map((m) => humanizePhrase(m.name));
  const removedMethods = node.methods.filter((m) => m.diffStatus === "removed").map((m) => humanizePhrase(m.name));
  const modifiedMethods = node.methods.filter((m) => m.diffStatus === "modified").map((m) => humanizePhrase(m.name));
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
    clauses.push(t("fallback.changes.clauses.reportsError", { message: hunkSignals.errorMessages[0] }));
  }
  if (hunkSignals.uiLabels.length > 0 && clauses.length < 3) {
    clauses.push(t("fallback.changes.clauses.updatesControls", { label: hunkSignals.uiLabels[0] }));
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
    [...addedBypassTargets, ...addedRegularTargets].map((t2) => t2.toLowerCase())
  );
  const addedFields = node.fields.filter((f) => f.diffStatus === "added").map((f) => ({
    namePhrase: humanizePhrase(f.name),
    typePhrase: humanizePhrase(f.typeName)
  })).filter((f) => !coveredTargetWords.has(f.typePhrase.toLowerCase())).map((f) => f.namePhrase);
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
    const primaryAction = node.methods.length > 0 ? humanizePhrase(node.methods[0].name) : humanizePhrase(node.name);
    return t("fallback.changes.node.updatesLogic", { title, action: primaryAction });
  }
  const body = t.formatList(clauses.slice(0, 3));
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}.`;
}
function cleanCommitOrPrSentence(raw) {
  const stripped = raw.replace(/^(?:feat|fix|refactor|perf|chore|docs|test|style|build|ci)(?:\([^)]*\))?!?:\s*/i, "").replace(/^#+\s*/gm, "").replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").trim();
  if (!stripped) return "";
  const firstSentence2 = stripped.split(/(?<=[.!?])\s+/)[0] ?? stripped;
  const capped = firstSentence2.length > 180 ? `${firstSentence2.slice(0, 177).trim()}...` : firstSentence2;
  const formatted = capped.charAt(0).toUpperCase() + capped.slice(1);
  return /[.!?]$/.test(formatted) ? formatted : `${formatted}.`;
}
function extractAddedCommentRationale(hunks) {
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
function synthesizeNodeChangeRationale(params) {
  const { node, target, commitNotes, allEdges, t } = params;
  if (target.kind === "pr" && target.prMetadata) {
    const bodyLines = (target.prMetadata.body ?? "").replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/).map((l) => l.trim()).filter(
      (l) => l.length >= 20 && !l.startsWith("#") && !l.startsWith("|") && !l.startsWith("- [")
    );
    const prText = bodyLines[0] || target.prMetadata.title;
    const cleanedPr = cleanCommitOrPrSentence(prText);
    if (cleanedPr.length >= 12) {
      return { rationale: cleanedPr, source: "pr" };
    }
  }
  if (commitNotes.length > 0 && target.kind !== "working") {
    const latest = commitNotes[0];
    const rawReason = latest.body && latest.body.length >= 16 ? latest.body : latest.subject;
    const cleanedCommit = cleanCommitOrPrSentence(rawReason);
    if (cleanedCommit.length >= 12) {
      return { rationale: cleanedCommit, source: "commit" };
    }
  }
  const commentReason = extractAddedCommentRationale(node.diffHunk);
  if (commentReason) {
    return { rationale: commentReason, source: "inferred" };
  }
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
    (e) => e.source === node.id && e.kind === "external_io" && e.diffStatus === "added"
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
function localizeGraphProse(graph, context, language) {
  const t = createTranslator(language);
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  for (const node of graph.nodes) {
    if (node.kind === "external") {
      node.summary = t("fallback.changes.node.externalBoundary", { system: node.name });
      continue;
    }
    const facts = {
      kind: node.kind,
      layer: node.layer,
      triggerKind: node.triggerKind,
      touchesExternalSystems: node.methods.some((m) => (m.callsExternal?.length ?? 0) > 0)
    };
    node.role = describeStructuralRole(facts, t);
    if (node.summarySource === "doc" && !isWrittenIn(node.summary, language)) {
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
async function analyzeRepositoryGraph(target, options) {
  const t = createTranslator(options?.language ?? DEFAULT_LANGUAGE);
  const manifestPaths = [];
  const [headEntries, diffRecords, commitNotesByFile] = await Promise.all([
    readIndexedSourceTree(target.repoPath, target.headRef, {
      manifestPathsOut: manifestPaths
    }),
    computeGitDiffRecords(target.repoPath, target.baseRef, target.headRef),
    extractCommitNotesByFile(target.repoPath, target.baseRef, target.headRef)
  ]);
  const headParsedOutcome = await analyzeIndexedFiles(
    target.repoPath,
    target.headRef,
    headEntries,
    options
  );
  const parsedHeadFiles = headParsedOutcome.results;
  const headGraph = buildGraphFromParsedFiles(parsedHeadFiles, t);
  const baseChangedPaths = /* @__PURE__ */ new Set();
  const diffByBasePath = /* @__PURE__ */ new Map();
  for (const d of diffRecords.values()) {
    if (d.status === "modified" || d.status === "removed" || d.status === "renamed") {
      baseChangedPaths.add(d.filePath);
      diffByBasePath.set(d.filePath, d);
      if (d.oldPath) {
        baseChangedPaths.add(d.oldPath);
        diffByBasePath.set(d.oldPath, d);
      }
    }
  }
  const baseNodesById = /* @__PURE__ */ new Map();
  const baseEdgesById = /* @__PURE__ */ new Map();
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
      options
    );
    const baseParsedChangedFiles = baseChangedParsedOutcome.results;
    const unchangedBaseClones = [];
    for (const pf of parsedHeadFiles) {
      if (!diffRecords.has(pf.filePath) && !baseChangedPaths.has(pf.filePath)) {
        unchangedBaseClones.push(structuredClone(pf));
      }
    }
    const reconstructedBaseFiles = [
      ...unchangedBaseClones,
      ...baseParsedChangedFiles
    ].sort(
      (a, b) => a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
    );
    const baseGraph = buildGraphFromParsedFiles(reconstructedBaseFiles, t);
    for (const bn of baseGraph.nodes) {
      baseNodesById.set(bn.id, bn);
    }
    for (const be of baseGraph.edges) {
      baseEdgesById.set(be.id, be);
    }
  }
  const headNodeIds = /* @__PURE__ */ new Set();
  const matchedBaseNodeIds = /* @__PURE__ */ new Set();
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
    const renamedBaseId = fileDiff.oldPath ? `${fileDiff.oldPath}::${node.name}` : void 0;
    const baseNode = baseNodesById.get(node.id) ?? (renamedBaseId ? baseNodesById.get(renamedBaseId) : void 0);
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
    const decisionStatusByLine = /* @__PURE__ */ new Map();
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
            const nextStatus = !grewDecisions && hasRemovedLines ? "modified" : "added";
            dec.diffStatus = nextStatus;
            decisionStatusByLine.set(dec.line, nextStatus);
          }
        }
        if (hasAnyLineInRange(fileDiff.addedLines, method.startLine, method.endLine) || method.codeSnippet !== baseMethod.codeSnippet) {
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
        dec.diffStatus = existedSame && fileDiff.removedLines.size > 0 ? "modified" : "added";
      }
    }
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
    const nodeTouched = addedMembers > 0 || modifiedMembers > 0 || removedMembers > 0 || fileDiff.status === "renamed" || hasAnyLineInRange(fileDiff.addedLines, node.startLine, node.endLine) || node.codeSnippet !== baseNode.codeSnippet;
    if (nodeTouched) {
      node.diffStatus = "modified";
    }
  }
  for (const [baseId, baseNode] of baseNodesById.entries()) {
    if (baseNode.kind === "external" || headNodeIds.has(baseId) || matchedBaseNodeIds.has(baseId)) {
      continue;
    }
    const baseDiff = diffRecords.get(baseNode.filePath) ?? diffByBasePath.get(baseNode.filePath);
    if (!baseDiff) {
      continue;
    }
    const removedClone = {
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
  const headEdgeIds = /* @__PURE__ */ new Set();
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
  for (const [baseEdgeId, baseEdge] of baseEdgesById.entries()) {
    if (headEdgeIds.has(baseEdgeId)) {
      continue;
    }
    if (!finalNodeMap.has(baseEdge.source) || !finalNodeMap.has(baseEdge.target)) {
      continue;
    }
    const srcFilePath = finalNodeMap.get(baseEdge.source).filePath;
    const srcDiff = diffRecords.has(srcFilePath) || diffByBasePath.has(srcFilePath);
    const dstNode = finalNodeMap.get(baseEdge.target);
    const dstDiff = dstNode.kind === "external" || diffRecords.has(dstNode.filePath) || diffByBasePath.has(dstNode.filePath);
    if (srcDiff || dstDiff) {
      headGraph.edges.push({
        ...baseEdge,
        diffStatus: "removed"
      });
    }
  }
  const proseContext = { target, commitNotesByFile };
  localizeGraphProse(headGraph, proseContext, options?.language ?? DEFAULT_LANGUAGE);
  const directChangedIds = new Set(
    headGraph.nodes.filter((n) => n.diffStatus !== "unchanged").map((n) => n.id)
  );
  for (const node of headGraph.nodes) {
    if (directChangedIds.has(node.id)) {
      node.inBlastRadius = true;
    }
  }
  for (const edge of headGraph.edges) {
    if (edge.diffStatus !== "unchanged" || directChangedIds.has(edge.source) || directChangedIds.has(edge.target)) {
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
    diffRecords,
    proseContext
  };
}
var DIFF_ACRONYMS;
var init_diff_engine = __esm({
  "src/core/analyzer/diff-engine.ts"() {
    "use strict";
    init_git_utils();
    init_parallel_analyzer();
    init_subsystem_detector();
    init_polyglot_parser();
    init_i18n();
    DIFF_ACRONYMS = /* @__PURE__ */ new Set([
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
  }
});

// src/core/architecture-clustering.ts
import path16 from "node:path";
function classifySeeds(seeds, dependencies) {
  const seedOfFile = /* @__PURE__ */ new Map();
  seeds.forEach((s, i) => s.files.forEach((f) => seedOfFile.set(f, i)));
  const usedBy = seeds.map(() => /* @__PURE__ */ new Set());
  const uses = seeds.map(() => /* @__PURE__ */ new Set());
  for (const [from, targets] of dependencies) {
    const a = seedOfFile.get(from);
    if (a === void 0) continue;
    for (const to of targets) {
      const b = seedOfFile.get(to);
      if (b === void 0 || a === b) continue;
      uses[a].add(b);
      usedBy[b].add(a);
    }
  }
  const others = Math.max(1, seeds.length - 1);
  return seeds.map((s, i) => {
    if (uses[i].size === 0 && usedBy[i].size >= 3 && usedBy[i].size / others >= 0.3) return "foundation";
    return s.dir !== void 0 && s.files.length >= 2 ? "anchor" : "loose";
  });
}
function isUnder(file, dir) {
  return dir === "" || file.startsWith(`${dir}/`);
}
function relativeParts(file, scopeDir) {
  return (scopeDir ? file.slice(scopeDir.length + 1) : file).split("/");
}
function compressScope(files, scopeDir) {
  let scope = scopeDir;
  for (; ; ) {
    let shared;
    for (const f of files) {
      const parts = relativeParts(f, scope);
      if (parts.length < 2 || shared !== void 0 && parts[0] !== shared) return scope;
      shared = parts[0];
    }
    if (shared === void 0) return scope;
    scope = scope ? `${scope}/${shared}` : shared;
  }
}
function commonDir(files) {
  return compressScope(files, "");
}
function seedsAt(files, scopeDir, subsystems, titleOf2) {
  const byKey = /* @__PURE__ */ new Map();
  for (const f of files) {
    const sub = subsystems.find(
      (s) => s.rootPath !== scopeDir && isUnder(s.rootPath, scopeDir) && isUnder(f, s.rootPath)
    );
    let key;
    let seed;
    if (sub) {
      key = `sub:${sub.rootPath}`;
      seed = { files: [], dir: sub.rootPath, label: sub.name };
    } else {
      const parts = relativeParts(f, scopeDir);
      if (parts.length > 1) {
        const dir = scopeDir ? `${scopeDir}/${parts[0]}` : parts[0];
        key = `dir:${dir}`;
        seed = { files: [], dir, label: humanizeName(parts[0]) };
      } else {
        key = `file:${f}`;
        seed = { files: [], label: titleOf2(f) };
      }
    }
    const existing = byKey.get(key) ?? seed;
    existing.files.push(f);
    byKey.set(key, existing);
  }
  return Array.from(byKey.values());
}
function expandSeeds(seeds, minChildren, dominantShare, subsystems, titleOf2) {
  let current = seeds;
  const total = current.reduce((n, s) => n + s.files.length, 0);
  for (let guard = 0; guard < 8; guard += 1) {
    const sorted = [...current].sort((a, b) => b.files.length - a.files.length);
    const biggest = sorted[0];
    const tooFew = current.length < minChildren;
    const dominant = current.length > 1 && biggest?.dir !== void 0 && biggest.files.length / total >= dominantShare && biggest.files.length > ARCHITECTURE_LIMITS.leafTargetFiles;
    if (!tooFew && !dominant) break;
    const candidate = sorted.find((s) => s.dir !== void 0 && s.files.length > 1);
    if (!candidate) break;
    const inner = seedsAt(candidate.files, compressScope(candidate.files, candidate.dir), subsystems, titleOf2);
    if (inner.length < 2) break;
    current = current.filter((s) => s !== candidate).concat(inner);
  }
  return current;
}
function clusterSeeds(seeds, roles, dependencies, minCount, maxCount) {
  const n = seeds.length;
  const seedOfFile = /* @__PURE__ */ new Map();
  seeds.forEach((s, i) => s.files.forEach((f) => seedOfFile.set(f, i)));
  const adjacency = Array.from({ length: n }, () => /* @__PURE__ */ new Map());
  const internal = new Array(n).fill(0);
  for (const [from, targets] of dependencies) {
    const a = seedOfFile.get(from);
    if (a === void 0) continue;
    for (const to of targets) {
      const b = seedOfFile.get(to);
      if (b === void 0) continue;
      if (a === b) {
        internal[a] += 1;
      } else {
        adjacency[a].set(b, (adjacency[a].get(b) ?? 0) + 1);
        adjacency[b].set(a, (adjacency[b].get(a) ?? 0) + 1);
      }
    }
  }
  const degree = internal.map((w, i) => 2 * w + Array.from(adjacency[i].values()).reduce((x, y) => x + y, 0));
  const twoM = degree.reduce((x, y) => x + y, 0);
  const members = seeds.map((_, i) => [i]);
  const size = seeds.map((s) => s.files.length);
  const dirOf = seeds.map((s) => s.dir ?? path16.posix.dirname(s.files[0] ?? ""));
  const active = new Set(seeds.map((_, i) => i));
  const hasAnchor = roles.map((r) => r === "anchor");
  const closed = roles.map((r) => r === "foundation");
  const mayMergeFreely = (i, j) => !closed[i] && !closed[j] && !(hasAnchor[i] && hasAnchor[j]);
  const uses = seeds.map(() => /* @__PURE__ */ new Set());
  const usedBy = seeds.map(() => /* @__PURE__ */ new Set());
  for (const [from, targets] of dependencies) {
    const a = seedOfFile.get(from);
    if (a === void 0) continue;
    for (const to of targets) {
      const b = seedOfFile.get(to);
      if (b === void 0 || a === b) continue;
      uses[a].add(b);
      usedBy[b].add(a);
    }
  }
  const createsTwoWayDependency = (i, j) => {
    for (const k of /* @__PURE__ */ new Set([...uses[i], ...uses[j]])) {
      if (k === i || k === j) continue;
      const kUsesMerged = usedBy[i].has(k) || usedBy[j].has(k);
      const alreadyTwoWay = uses[i].has(k) && usedBy[i].has(k) || uses[j].has(k) && usedBy[j].has(k);
      if (kUsesMerged && !alreadyTwoWay) return true;
    }
    return false;
  };
  const better = (cand, best) => {
    if (!best) return true;
    if (Math.abs(cand.gain - best.gain) > 1e-12) return cand.gain > best.gain;
    return size[cand.i] + size[cand.j] < size[best.i] + size[best.j];
  };
  while (active.size > minCount) {
    const forced = active.size > maxCount;
    const findBest = (respectRules) => {
      let found = null;
      for (const i2 of active) {
        for (const [j2, w] of adjacency[i2]) {
          if (j2 <= i2 || respectRules && !mayMergeFreely(i2, j2)) continue;
          const gain = 2 * (w / twoM - degree[i2] / twoM * (degree[j2] / twoM));
          const cand = { i: i2, j: j2, gain };
          if (better(cand, found) && (!respectRules || !createsTwoWayDependency(i2, j2))) found = cand;
        }
      }
      return found;
    };
    let best = findBest(true);
    if (forced && !best) best = findBest(false);
    if (forced && (!best || best.gain <= 0)) {
      const isolated = Array.from(active).filter((i2) => degree[i2] === 0).sort((a, b) => size[a] - size[b])[0];
      if (isolated !== void 0) {
        const partner = Array.from(active).filter((j2) => j2 !== isolated).sort(
          (a, b) => Number(dirOf[b] === dirOf[isolated]) - Number(dirOf[a] === dirOf[isolated]) || size[a] - size[b]
        )[0];
        best = { i: Math.min(isolated, partner), j: Math.max(isolated, partner), gain: 0 };
      }
    }
    if (!best) {
      if (active.size <= maxCount) break;
      const [a, b] = Array.from(active).sort((x, y) => size[x] - size[y]);
      best = { i: Math.min(a, b), j: Math.max(a, b), gain: 0 };
    }
    if (best.gain <= 1e-12 && active.size <= maxCount) break;
    const { i, j } = best;
    members[i] = members[i].concat(members[j]);
    size[i] = size[i] + size[j];
    degree[i] = degree[i] + degree[j];
    hasAnchor[i] = hasAnchor[i] || hasAnchor[j] || closed[i] || closed[j];
    closed[i] = false;
    for (const [l, w] of adjacency[j]) {
      adjacency[l].delete(j);
      if (l === i) continue;
      adjacency[i].set(l, (adjacency[i].get(l) ?? 0) + w);
      adjacency[l].set(i, (adjacency[l].get(i) ?? 0) + w);
    }
    adjacency[i].delete(j);
    adjacency[j].clear();
    for (const k of uses[j]) {
      usedBy[k].delete(j);
      if (k !== i) {
        uses[i].add(k);
        usedBy[k].add(i);
      }
    }
    for (const k of usedBy[j]) {
      uses[k].delete(j);
      if (k !== i) {
        usedBy[i].add(k);
        uses[k].add(i);
      }
    }
    uses[i].delete(j);
    usedBy[i].delete(j);
    uses[j].clear();
    usedBy[j].clear();
    active.delete(j);
  }
  return Array.from(active).sort((a, b) => a - b).map((i) => members[i].map((s) => seeds[s]));
}
function slugify(name) {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "layer";
}
function rankByCentrality(files, dependencies) {
  const inGroup = new Set(files);
  const score = new Map(files.map((f) => [f, 0]));
  for (const f of files) {
    for (const g of dependencies.get(f) ?? []) {
      if (!inGroup.has(g)) continue;
      score.set(f, score.get(f) + 2);
      score.set(g, score.get(g) + 1);
    }
  }
  return [...files].sort((a, b) => score.get(b) - score.get(a) || (a < b ? -1 : 1));
}
function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function orderTopDown(dependsOn, sizes) {
  const n = sizes.length;
  const reach = dependsOn.map((row) => [...row]);
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        if (reach[i][k] && reach[k][j]) reach[i][j] = true;
      }
    }
  }
  const rank = new Array(n).fill(0);
  for (let pass = 0; pass < n; pass += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        if (i !== j && dependsOn[i][j] && !reach[j][i]) rank[j] = Math.max(rank[j], rank[i] + 1);
      }
    }
  }
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => rank[a] - rank[b] || sizes[b] - sizes[a]);
}
function integrationAudiences(modules) {
  const kinds = /* @__PURE__ */ new Map();
  for (const m of modules) {
    if (m.triggerKind && INTEGRATION_ENTRY_KINDS.has(m.triggerKind)) kinds.set(m.triggerKind, (kinds.get(m.triggerKind) ?? 0) + 1);
  }
  const entries = Array.from(kinds.values()).reduce((a, b) => a + b, 0);
  if (kinds.size === 0 || entries / Math.max(1, modules.length) < 0.4) return [];
  return Array.from(kinds.entries()).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
function accessedSystems(modules) {
  const systems = /* @__PURE__ */ new Map();
  for (const m of modules) {
    for (const k of m.externalSystems) if (k !== "filesystem") systems.set(k, (systems.get(k) ?? 0) + 1);
  }
  const touching = modules.filter((m) => m.externalSystems.some((k) => k !== "filesystem")).length;
  if (systems.size === 0 || touching / Math.max(1, modules.length) < 0.5) return [];
  const specific = Array.from(systems.entries()).filter(([k]) => !GENERIC_TRANSPORTS.has(k));
  const ranked = (specific.length > 0 ? specific : Array.from(systems.entries())).sort((a, b) => b[1] - a[1]);
  return ranked.filter(([, n]) => n * 2 >= ranked[0][1]).slice(0, 3).map(([k]) => k);
}
function buildDeterministicArchitectureDraft(evidence) {
  return new DeterministicArchitectureBuilder(evidence).build();
}
function buildDeterministicSubLayers(evidence, files, parentId, parentName) {
  const children = new DeterministicArchitectureBuilder(evidence).buildSubLayers(files, parentId, parentName);
  return children.length >= 2 ? children : [];
}
function buildDeterministicArchitecture(evidence) {
  const unitFiles = new Map(evidence.modules.map((m) => [m.path, [m.path]]));
  return finalizeArchitecture(buildDeterministicArchitectureDraft(evidence), evidence, unitFiles, "deterministic");
}
var ARCHITECTURE_LIMITS, INTEGRATION_ENTRY_KINDS, GENERIC_TRANSPORTS, ResponsibilityNamer, JOINING_WORDS, DETERMINERS, MIN_GROUNDING_WORD, MAX_PURPOSE_CHARS, DeterministicArchitectureBuilder;
var init_architecture_clustering = __esm({
  "src/core/architecture-clustering.ts"() {
    "use strict";
    init_architecture_model();
    init_i18n();
    ARCHITECTURE_LIMITS = {
      /** The top level is the big picture: 3 to 7 layers. */
      topMinChildren: 3,
      innerMinChildren: 2,
      maxChildren: 7,
      /** The deterministic builder stops splitting at this many files. */
      leafTargetFiles: 8,
      /** A leaf larger than this is not a "small cohesive group" any more. */
      leafMaxFiles: 12,
      maxDepth: 6
    };
    INTEGRATION_ENTRY_KINDS = /* @__PURE__ */ new Set([
      "cli_command",
      "http_route",
      "mcp_tool",
      "event_consumer",
      "scheduled_job"
    ]);
    GENERIC_TRANSPORTS = /* @__PURE__ */ new Set(["http-api", "filesystem"]);
    ResponsibilityNamer = class {
      constructor(evidence) {
        this.evidence = evidence;
        this.t = createTranslator(evidence.language ?? DEFAULT_LANGUAGE);
        this.moduleByPath = new Map(evidence.modules.map((m) => [m.path, m]));
        this.properNames = new Set(
          [evidence.repoName, ...Object.values(EXTERNAL_SYSTEM_LABELS)].flatMap((n) => n.toLowerCase().split(/\s+/))
        );
        for (const m of evidence.modules) {
          const functionNames = /* @__PURE__ */ new Set([...m.operations, ...m.actions.map((a) => a.name)]);
          for (const name of [m.title, path16.posix.basename(m.path).replace(/\.[^.]+$/, ""), ...m.symbols, ...functionNames]) {
            const words = splitWords(name);
            if (words.length >= 2) this.codeNames.add(words.join(" "));
          }
          for (const name of functionNames) {
            const words = splitWords(name);
            if (/^[a-z]/.test(name) && words.length >= 2) {
              this.leadingWordCount.set(words[0], (this.leadingWordCount.get(words[0]) ?? 0) + 1);
            }
          }
        }
        for (const m of evidence.modules) {
          const weights = /* @__PURE__ */ new Map();
          const add = (text, weight) => {
            for (const w of splitWords(text)) {
              if (w.length < 3) continue;
              const key = this.familyKey(w);
              weights.set(key, (weights.get(key) ?? 0) + weight);
              const forms = this.surfaceForms.get(key) ?? /* @__PURE__ */ new Map();
              forms.set(w, (forms.get(w) ?? 0) + weight);
              this.surfaceForms.set(key, forms);
            }
          };
          add(m.title, 3);
          m.symbols.forEach((s) => add(s, 2));
          m.operations.forEach((o) => add(o, 0.5));
          if (m.doc) add(m.doc, 0.5);
          this.wordsByPath.set(m.path, weights);
          for (const key of weights.keys()) this.moduleFrequency.set(key, (this.moduleFrequency.get(key) ?? 0) + 1);
        }
      }
      moduleByPath;
      wordsByPath = /* @__PURE__ */ new Map();
      /** How many modules use each word: words most modules use (get, build) say nothing. */
      moduleFrequency = /* @__PURE__ */ new Map();
      surfaceForms = /* @__PURE__ */ new Map();
      /** How many function names across the repository start with each word. */
      leadingWordCount = /* @__PURE__ */ new Map();
      /** Every module, type and function name of the repository as plain words ("world map canvas"). */
      codeNames = /* @__PURE__ */ new Set();
      /** Names of the project and of the outside systems: proper nouns, not code. */
      properNames;
      /** Speaks the language the evidence asks for; names and purposes come from the "fallback" catalog. */
      t;
      familyKey(word) {
        return word.length > 5 ? word.slice(0, 5) : word;
      }
      surfaceOf(key) {
        const forms = Array.from(this.surfaceForms.get(key)?.entries() ?? []);
        return forms.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0] ?? key;
      }
      /** Words that set each group apart from its siblings, best first. */
      distinctiveTerms(groups, excluded, dependencies) {
        const total = Math.max(1, this.evidence.modules.length);
        const perGroup = groups.map((files) => {
          const [mostCentral, nextCentral] = rankByCentrality(files, dependencies);
          const tf = /* @__PURE__ */ new Map();
          for (const f of files) {
            const boost = files.length <= 2 ? 1 : f === mostCentral ? 3 : f === nextCentral ? 2 : 1;
            for (const [k, w] of this.wordsByPath.get(f) ?? []) tf.set(k, (tf.get(k) ?? 0) + w * boost);
          }
          return tf;
        });
        return perGroup.map((tf, i) => {
          const scored = [];
          for (const [key, weight] of tf) {
            if (excluded.has(key)) continue;
            const siblingsWithIt = perGroup.filter((other) => other.has(key)).length;
            const repoWide = Math.log(total / (this.moduleFrequency.get(key) ?? 1));
            const amongSiblings = Math.log(1 + groups.length / siblingsWithIt);
            const spread = groups[i].filter((f) => this.wordsByPath.get(f)?.has(key)).length;
            scored.push([key, weight * repoWide * amongSiblings * Math.sqrt(spread)]);
          }
          return scored.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
        });
      }
      nameAll(groups, ancestorNames, dependencies) {
        const excluded = new Set(Array.from(ancestorNames).flatMap((n) => splitWords(n)).map((w) => this.familyKey(w)));
        const scoredTerms = this.distinctiveTerms(groups, excluded, dependencies);
        const terms = scoredTerms.map((list) => list.map(([k]) => k));
        const mods = groups.map((files) => files.map((f) => this.moduleByPath.get(f)).filter((m) => Boolean(m)));
        const presentationShare = mods.map((ms) => ms.filter((m) => m.presentation).length / Math.max(1, ms.length));
        const allPresentation = presentationShare.every((s) => s >= 0.6);
        const names = mods.map((ms, i) => {
          const entryLabels = /* @__PURE__ */ new Map();
          for (const m of ms) {
            if (m.triggerKind && INTEGRATION_ENTRY_KINDS.has(m.triggerKind)) {
              const label = this.t(`fallback.entryKinds.${m.triggerKind}`);
              entryLabels.set(label, (entryLabels.get(label) ?? 0) + 1);
            }
          }
          const entryCount = Array.from(entryLabels.values()).reduce((a, b) => a + b, 0);
          if (entryLabels.size >= 2 && entryCount / ms.length >= 0.4) {
            const labels = Array.from(entryLabels.entries()).sort((a, b) => b[1] - a[1]).map(([l]) => l);
            const full = this.t("fallback.architecture.integrationsNameWithKinds", { kinds: labels.join(", ") });
            return full.length <= 40 ? full : this.t("fallback.architecture.integrationsName");
          }
          const [best, runnerUp] = scoredTerms[i];
          const first = best ? this.surfaceOf(best[0]) : void 0;
          const second = best && runnerUp && runnerUp[1] >= 0.6 * best[1] ? this.surfaceOf(runnerUp[0]) : void 0;
          const phrase = first && second ? this.phraseFromTitle(ms, first, second) : void 0;
          if (presentationShare[i] >= 0.6 && !allPresentation) {
            const mainScreen = rankByCentrality(ms.filter((m) => m.drawsScreen).map((m) => m.path), dependencies).map((p) => this.moduleByPath.get(p).title.split(" ")).find((words) => words.length >= 2);
            const screenName = mainScreen ? capitalize(mainScreen.slice(0, 2).join(" ").toLowerCase()) : phrase ? capitalize(phrase.span) : first ? capitalize(first) : void 0;
            return screenName ? this.t("fallback.architecture.uiName", { name: screenName }) : this.t("fallback.architecture.userInterfaceName");
          }
          const systems = /* @__PURE__ */ new Map();
          for (const m of ms) {
            for (const k of m.externalSystems) if (k !== "filesystem") systems.set(k, (systems.get(k) ?? 0) + 1);
          }
          const touching = ms.filter((m) => m.externalSystems.some((k) => k !== "filesystem")).length;
          if (systems.size > 0 && touching / ms.length >= 0.5) {
            const specific = Array.from(systems.entries()).filter(([k]) => !GENERIC_TRANSPORTS.has(k));
            const ranked = (specific.length > 0 ? specific : Array.from(systems.entries())).sort((a, b) => b[1] - a[1]);
            const top = ranked.filter(([, n]) => n * 2 >= ranked[0][1]).slice(0, 2).map(([k]) => this.t(`fallback.externalSystemNouns.${k}`));
            return this.t("fallback.architecture.accessName", { systems: capitalize(top.join(" & ")) });
          }
          if (ms.length === 1) return ms[0].title;
          const orchestrator = ms.find((m) => m.triggerKind === "orchestrator");
          if (orchestrator && first && ms.length >= 3) {
            const own = orchestrator.title.toLowerCase();
            return own.split(" ").some((w) => sameWordFamily(w, first)) ? capitalize(own) : `${capitalize(first)} ${own}`;
          }
          if (phrase) return capitalize(ms.length <= 3 && phrase.title.split(" ").length <= 3 ? phrase.title : phrase.span);
          if (!first) return this.t("fallback.architecture.sharedPartsName");
          return second ? `${capitalize(first)} & ${second}` : capitalize(first);
        });
        for (let i = 0; i < names.length; i += 1) {
          if (names.filter((n) => n === names[i]).length < 2) continue;
          const extra = terms[i].map((k) => this.surfaceOf(k)).find((t) => !names[i].toLowerCase().includes(t));
          names[i] = extra ? `${names[i]}: ${extra}` : `${names[i]} ${i + 1}`;
        }
        return names.map((n) => n.length > 40 ? `${n.slice(0, 39).trimEnd()}\u2026` : n);
      }
      /** When both words come from one module's name ("world map canvas"), that name says it better. */
      phraseFromTitle(modules, first, second) {
        for (const m of modules) {
          const words = m.title.toLowerCase().split(" ");
          const a = words.findIndex((w) => sameWordFamily(w, first));
          const b = words.findIndex((w) => sameWordFamily(w, second));
          if (a < 0 || b < 0) continue;
          return { title: m.title.toLowerCase(), span: words.slice(Math.min(a, b), Math.max(a, b) + 1).join(" ") };
        }
        return void 0;
      }
      /** A function's leading word is a verb when several of the repository's function names start with it. */
      isVerb(word) {
        return (this.leadingWordCount.get(word) ?? 0) >= 2;
      }
      /**
       * The things a module's API is about, as noun phrases: each offered function without its leading
       * verb and cut before a joining word ("getCachedParsedFile" -> cached parsed file,
       * "resolveLayersFromSnapshot" -> layers), and the types and components it declares.
       */
      apiNouns(m) {
        const names = /* @__PURE__ */ new Set([...m.operations, ...m.actions.map((a) => a.name)]);
        for (const s of m.symbols) if (/[A-Z]/.test(s)) names.add(s);
        const phrases = [];
        for (const name of names) {
          let words = splitWords(name);
          if (/^use[A-Z]/.test(name)) {
            words = words.slice(1);
          } else if (/^[a-z]/.test(name)) {
            if (words.length < 2) continue;
            if (this.isVerb(words[0])) words = words.slice(1);
          }
          const joint = words.findIndex((w) => JOINING_WORDS.has(w));
          if (joint >= 0) words = words.slice(0, joint);
          words = words.filter((w) => w.length >= 3);
          if (words.length > 0) phrases.push({ name, words });
        }
        return phrases;
      }
      /**
       * What each sibling group's API is about, best first: the nouns its offered functions and types
       * share, weighted by how often other parts call the functions they come from, and said with the
       * modifier the code keeps using with them ("parsed file") or the one the project's own description
       * uses ("interactive map"). In a group of three or more modules a noun must recur in two of them,
       * so one module's inner workings never speak for the whole layer; only when no noun recurs does
       * the module the group is organised around speak for it. Nouns the siblings share, or that most of
       * the repository uses, say little and rank low.
       */
      topicsOf(groups, dependencies, depth) {
        const total = Math.max(1, this.evidence.modules.length);
        const perGroup = groups.map((ms) => {
          const inGroup = new Set(ms.map((m) => m.path));
          const nouns = /* @__PURE__ */ new Map();
          for (const m of ms) {
            for (const { words, name } of this.apiNouns(m)) {
              const callers = m.actions.find((a) => a.name === name)?.callerFiles.filter((f) => !inGroup.has(f)).length ?? 0;
              words.forEach((word, at) => {
                const isHead = at === words.length - 1;
                const key = this.familyKey(word);
                const entry = nouns.get(key) ?? { modules: /* @__PURE__ */ new Set(), uses: 0, heads: 0, forms: /* @__PURE__ */ new Map(), tails: /* @__PURE__ */ new Map() };
                entry.modules.add(m.path);
                entry.uses += (isHead ? 1 : 0.5) * (1 + callers);
                entry.forms.set(word, (entry.forms.get(word) ?? 0) + 1);
                if (isHead) {
                  entry.heads += 1;
                  for (let n = 2; n <= Math.min(3, words.length); n += 1) {
                    const tail = words.slice(-n).join(" ");
                    entry.tails.set(tail, (entry.tails.get(tail) ?? 0) + 1);
                  }
                }
                nouns.set(key, entry);
              });
            }
          }
          return nouns;
        });
        return perGroup.map((nouns, i) => {
          const ms = groups[i];
          const central = rankByCentrality(ms.map((m) => m.path), dependencies)[0];
          const rank = (keep) => {
            const scored2 = [];
            for (const [key, entry] of nouns) {
              const spread = entry.modules.size;
              if (entry.heads === 0) continue;
              if (keep === "recurring" ? spread < 2 : keep === "central" && !entry.modules.has(central ?? "")) continue;
              const repoWide = Math.log(1 + total / (this.moduleFrequency.get(key) ?? 1));
              const siblingsWithIt = perGroup.filter((other) => other.has(key)).length;
              const amongSiblings = Math.log(1 + groups.length / siblingsWithIt);
              const described = depth === 0 && Array.from(entry.forms.keys()).some((w) => this.describedAs(w));
              const head = Array.from(entry.forms.entries()).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
              scored2.push({ text: this.sayTopic(entry), head, described, score: spread * (1 + Math.log(1 + entry.uses)) * repoWide * amongSiblings });
            }
            return scored2.sort(
              (a, b) => Number(b.described) - Number(a.described) || b.score - a.score || (a.text < b.text ? -1 : 1)
            );
          };
          const recurring = ms.length >= 3 ? rank("recurring") : [];
          const scored = ms.length < 3 ? rank("all") : recurring.length > 0 ? recurring : rank("central");
          const [best, ...rest] = scored;
          if (!best) return [];
          const bestWords = best.text.split(" ");
          const distinct = (t) => !t.text.split(" ").some((w) => bestWords.some((b) => sameWordFamily(w, b)));
          const runnerUp = rest.find((t) => t.described === best.described && t.score >= 0.8 * best.score && distinct(t)) ?? (best.head.length < MIN_GROUNDING_WORD ? rest.find((t) => t.head.length >= MIN_GROUNDING_WORD && distinct(t)) : void 0);
          return runnerUp ? [best.text, runnerUp.text] : [best.text];
        });
      }
      /**
       * A noun with the modifier the project's own description gives it, or else the one the code keeps
       * using with it, unless that phrase is itself a code name.
       */
      sayTopic(entry) {
        const forms = Array.from(entry.forms.keys());
        const word = Array.from(entry.forms.entries()).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
        const described = this.describedAs(word);
        if (described) return described;
        const plural3 = forms.find((f) => f === `${word}s` || f === `${word}es`) ?? word;
        const tail = Array.from(entry.tails.entries()).filter(([text, n]) => n >= 2 && !this.containsCodeName(text)).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0];
        return tail ? tail.replace(new RegExp(`${word}$`), plural3) : plural3;
      }
      /** "map" -> "interactive map" when the project's description says "an interactive map". */
      describedAs(word) {
        const words = (this.evidence.projectPurpose ?? "").toLowerCase().split(/[^a-z-]+/).filter(Boolean);
        const at = words.findIndex((w, i) => i > 0 && sameWordFamily(w, word) && w.length - word.length <= 2);
        if (at < 1) return void 0;
        const modifier = words[at - 1];
        return modifier.length >= 4 && !DETERMINERS.has(modifier) && !JOINING_WORDS.has(modifier) ? `${modifier} ${words[at]}` : void 0;
      }
      /** Describes every group of one level; siblings are compared so each says what sets it apart. */
      describeAll(groups, dependencies, depth) {
        const modules = groups.map((files) => this.behaviourModules(files));
        const topics = this.topicsOf(modules, dependencies, depth);
        return modules.map((ms, i) => this.describe(ms, topics[i], dependencies, depth));
      }
      behaviourModules(files) {
        const all = files.map((f) => this.moduleByPath.get(f)).filter((m) => Boolean(m));
        return all.some((m) => !m.sharedKernel) ? all.filter((m) => !m.sharedKernel) : all;
      }
      /**
       * One short sentence saying what the layer is responsible for, from evidence that describes
       * behaviour rather than code names: the author's own doc, the ways in it offers, the screens it
       * draws, the system's own description for the layer that runs its main work, the outside systems
       * it talks to, otherwise the things its API is about. When the evidence is thin it says less.
       */
      describe(ms, topics, dependencies, depth) {
        const repo = this.evidence.repoName;
        const ownDoc = (m) => m && m.nodeIds.length === 1 && m.doc && this.readsAsProse(m.doc) ? m.doc : void 0;
        if (ms.length === 1 && ownDoc(ms[0])) return ownDoc(ms[0]);
        const t = this.t;
        const audiences = integrationAudiences(ms).map((k) => t(`fallback.entryAudiences.${k}`));
        if (audiences.length > 0) return t("fallback.architecture.integrations", { repo, audiences: t.formatList(audiences) });
        const topic = t.formatList(topics);
        const terms = topics.join(", ");
        const screens = ms.filter((m) => m.drawsScreen).length;
        const presentation = ms.filter((m) => m.presentation || m.drawsScreen).length;
        if (screens / ms.length >= 0.5 || screens > 0 && presentation / ms.length >= 0.6) {
          return topic ? t("fallback.architecture.drawsTopic", { topic, terms }) : t("fallback.architecture.drawsScreen");
        }
        const systemPurpose = this.systemPurpose();
        if (depth === 0 && systemPurpose && ms.some((m) => m.triggerKind === "orchestrator")) return systemPurpose;
        const systemKinds = accessedSystems(ms);
        if (systemKinds.length > 0) {
          const systems = t.formatList(systemKinds.map((k) => t(`fallback.externalSystems.${k}`)));
          const talks = t("fallback.architecture.talks", { systems, repo });
          const english = createTranslator(DEFAULT_LANGUAGE);
          const talksInEnglish = english("fallback.architecture.talks", {
            systems: english.formatList(systemKinds.map((k) => english(`fallback.externalSystems.${k}`))),
            repo
          });
          return this.grounded(talksInEnglish, ms) || !topic ? talks : t("fallback.architecture.talksAbout", { systems, topic, terms });
        }
        const centralDoc = ownDoc(this.moduleByPath.get(rankByCentrality(ms.map((m) => m.path), dependencies)[0] ?? ""));
        if (centralDoc) return centralDoc;
        if (topic) return t("fallback.architecture.handles", { topic, terms });
        const central = this.moduleByPath.get(rankByCentrality(ms.map((m) => m.path), dependencies)[0] ?? "");
        const titleWords = central ? splitWords(central.title) : [];
        const longEnough = (words) => [...words].reverse().find((w) => w.length >= MIN_GROUNDING_WORD);
        const word = longEnough(titleWords) ?? (central ? longEnough(splitWords(path16.posix.dirname(central.path))) : void 0) ?? titleWords.pop();
        return word ? t("fallback.architecture.holdsCode", { word }) : t("fallback.architecture.supports", { repo });
      }
      /** The project's own one-line description, without the leading project name, when it is short prose. */
      systemPurpose() {
        const repo = this.evidence.repoName;
        const raw = (this.evidence.projectPurpose ?? "").trim();
        const withoutName = raw.toLowerCase().startsWith(repo.toLowerCase()) ? raw.slice(repo.length).replace(/^\s*[—–:-]\s*/, "") : raw;
        const sentence = capitalize(withoutName.match(/^(.+?[.!?])(?:\s|$)/)?.[1] ?? withoutName);
        return sentence.length >= 12 && this.readsAsProse(sentence) ? sentence : void 0;
      }
      /**
       * Prose a newcomer can read: written in the explanation language (an author's English doc is not
       * shown as a Hebrew purpose), short, and free of code names (a camelCase or PascalCase word, a
       * snake_case or dotted name, or any of this repository's own module or function names).
       */
      readsAsProse(text) {
        if (!isWrittenIn(text, this.t.language)) return false;
        if (text.length > MAX_PURPOSE_CHARS || /[`_(){}<>]|\w\.\w/.test(text)) return false;
        return !text.split(/[^A-Za-z0-9-]+/).some((token) => this.isCodeToken(token));
      }
      /**
       * Whether a sentence uses a word (of four letters or more, in any inflection) that the modules
       * themselves use: the same floor the architecture operation holds the AI's purposes to.
       */
      grounded(text, ms) {
        const vocabulary = new GroundingVocabulary(ms.flatMap((m) => moduleVocabulary(m)));
        return splitWords(text).some((w) => w.length >= MIN_GROUNDING_WORD && vocabulary.has(w));
      }
      /** Whether any run of two or more of the words is one of the repository's module, type or function names. */
      containsCodeName(text) {
        const words = splitWords(text);
        for (let from = 0; from < words.length; from += 1) {
          for (let to = from + 2; to <= words.length; to += 1) {
            if (this.codeNames.has(words.slice(from, to).join(" "))) return true;
          }
        }
        return false;
      }
      isCodeToken(token) {
        if (!token || this.properNames.has(token.toLowerCase())) return false;
        if (/[a-z][A-Z]/.test(token)) return true;
        return /-/.test(token) && this.codeNames.has(splitWords(token).join(" "));
      }
    };
    JOINING_WORDS = /* @__PURE__ */ new Set(["from", "to", "for", "with", "in", "into", "on", "of", "by", "at", "as", "and", "or", "if"]);
    DETERMINERS = /* @__PURE__ */ new Set(["the", "a", "an", "any", "every", "each", "all", "some", "this", "that", "its", "your", "our", "their"]);
    MIN_GROUNDING_WORD = 4;
    MAX_PURPOSE_CHARS = 140;
    DeterministicArchitectureBuilder = class {
      constructor(evidence) {
        this.evidence = evidence;
        this.titleByPath = new Map(evidence.modules.map((m) => [m.path, m.title]));
        this.kernel = new Set(evidence.modules.filter((m) => m.sharedKernel).map((m) => m.path));
        this.namer = new ResponsibilityNamer(evidence);
      }
      titleByPath;
      kernel;
      namer;
      titleOf = (file) => this.titleByPath.get(file) ?? file;
      build() {
        const files = this.evidence.modules.filter((m) => !m.tooling).map((m) => m.path);
        if (files.length === 0) return [];
        return this.buildLevel(files, compressScope(files, ""), 0, void 0, /* @__PURE__ */ new Set());
      }
      /** Sub-layers for one group of files, as if it were a layer of this builder's own tree. */
      buildSubLayers(files, parentId, parentName) {
        return this.buildLevel(files, commonDir(files), 1, parentId, /* @__PURE__ */ new Set([parentName]));
      }
      /** The group that owns a shared-kernel module: the one whose modules use it most. */
      ownerOf(kernelFile, groups) {
        const users = groups.map((g) => g.files.filter((f) => this.evidence.dependencies.get(f)?.has(kernelFile)).length);
        const folder = path16.posix.dirname(kernelFile);
        const sameFolder = groups.map((g) => g.files.filter((f) => path16.posix.dirname(f) === folder).length);
        return groups.map((_, i) => i).sort((a, b) => users[b] - users[a] || sameFolder[b] - sameFolder[a] || groups[b].files.length - groups[a].files.length)[0];
      }
      buildLevel(files, scopeDir, depth, parentId, ancestorNames) {
        const minChildren = depth === 0 ? ARCHITECTURE_LIMITS.topMinChildren : ARCHITECTURE_LIMITS.innerMinChildren;
        const behaviourFiles = files.filter((f) => !this.kernel.has(f));
        const clusterFiles = behaviourFiles.length > 0 ? behaviourFiles : files;
        const dominantShare = depth === 0 ? 0.7 : 0.6;
        const seeds = expandSeeds(
          seedsAt(clusterFiles, scopeDir, this.evidence.subsystems, this.titleOf),
          minChildren,
          dominantShare,
          this.evidence.subsystems,
          this.titleOf
        );
        const clusters = clusterSeeds(
          seeds,
          classifySeeds(seeds, this.evidence.dependencies),
          this.evidence.dependencies,
          Math.min(ARCHITECTURE_LIMITS.topMinChildren, seeds.length),
          ARCHITECTURE_LIMITS.maxChildren
        );
        const groups = clusters.map((c) => ({ seeds: c, files: c.flatMap((s) => s.files).sort() }));
        if (groups.length < 2 && depth > 0) return [];
        const ownGroups = groups.map((g) => [...g.files]);
        if (clusterFiles !== files) {
          for (const k of files.filter((f) => this.kernel.has(f))) groups[this.ownerOf(k, groups)].files.push(k);
          groups.forEach((g) => g.files.sort());
        }
        const names = this.namer.nameAll(ownGroups, ancestorNames, this.evidence.dependencies);
        const purposes = this.namer.describeAll(groups.map((g) => g.files), this.evidence.dependencies, depth);
        const callable = groups.map((g) => new Set(g.files.filter((f) => !this.kernel.has(f))));
        const dependsOn = groups.map(
          (g, i) => callable.map(
            (target, j) => i !== j && g.files.some((f) => Array.from(this.evidence.dependencies.get(f) ?? []).some((t) => target.has(t)))
          )
        );
        const order = orderTopDown(dependsOn, groups.map((g) => g.files.length));
        const usedIds = /* @__PURE__ */ new Set();
        return order.map((i) => {
          const group = groups[i];
          const name = names[i];
          let id = parentId ? `${parentId}.${slugify(name)}` : slugify(name);
          if (id === ARCHITECTURE_ROOT_ID || id === TOOLING_LAYER_ID) id = `${id}-layer`;
          while (usedIds.has(id)) id = `${id}-${i + 1}`;
          usedIds.add(id);
          const purpose = purposes[i];
          const canSplit = group.files.length > ARCHITECTURE_LIMITS.leafTargetFiles && depth + 1 < ARCHITECTURE_LIMITS.maxDepth;
          const children = canSplit ? this.buildLevel(group.files, commonDir(group.files), depth + 1, id, /* @__PURE__ */ new Set([...ancestorNames, name])) : [];
          return children.length >= 2 ? { id, name, purpose, children } : { id, name, purpose, units: group.files };
        });
      }
    };
  }
});

// src/core/architecture-operation.ts
import fs12 from "node:fs";
import path17 from "node:path";
function loadArchitectureSkillMarkdown() {
  return loadSkillMarkdown(
    "molecode-architecture",
    "Explain the codebase like an engineer's design doc: big picture first, each layer has one clear responsibility, dependencies mostly point one way, name layers by responsibility and not by folder, 3 to 7 children per level."
  );
}
function filesUnder(layer, unitFiles) {
  if (layer.children && layer.children.length > 0) return layer.children.flatMap((c) => filesUnder(c, unitFiles));
  return (layer.units ?? []).flatMap((u) => unitFiles.get(u) ?? []);
}
function countLeaves(layers) {
  return layers.reduce((n, l) => n + (l.children && l.children.length > 0 ? countLeaves(l.children) : 1), 0);
}
function maxBranchDepth(layers, depth = 0) {
  return layers.reduce(
    (max, l) => Math.max(max, l.children && l.children.length > 0 ? maxBranchDepth(l.children, depth + 1) : depth),
    -1
  );
}
function collapseToLeafBudget(layers, unitFiles, maxLeaves) {
  let current = layers;
  while (countLeaves(current) > maxLeaves) {
    const deepest = maxBranchDepth(current);
    if (deepest <= 0) break;
    const collapse = (ls, depth) => ls.map((l) => {
      if (!l.children || l.children.length === 0) return l;
      if (depth === deepest - 1) return { id: l.id, name: l.name, purpose: l.purpose, units: filesUnder(l, unitFiles) };
      return { ...l, children: collapse(l.children, depth + 1) };
    });
    current = collapse(current, 0);
  }
  return current;
}
function buildArchitectureOperationInput(evidence, deterministicDraft) {
  const productModules = evidence.modules.filter((m) => !m.tooling);
  const kernel = new Set(productModules.filter((m) => m.sharedKernel).map((m) => m.path));
  const unitFiles = /* @__PURE__ */ new Map();
  let draft;
  if (productModules.length <= MAX_UNITS) {
    for (const m of productModules) unitFiles.set(m.path, [m.path]);
    draft = deterministicDraft;
  } else {
    const fileUnits = new Map(productModules.map((m) => [m.path, [m.path]]));
    const toGroupUnits = (ls) => ls.map((l) => {
      if (l.children && l.children.length > 0) return { ...l, children: toGroupUnits(l.children) };
      const unitId = `unit:${l.id}`;
      unitFiles.set(unitId, filesUnder(l, fileUnits));
      return { ...l, units: [unitId] };
    });
    draft = toGroupUnits(collapseToLeafBudget(deterministicDraft, fileUnits, MAX_UNITS));
  }
  const unitOfFile = /* @__PURE__ */ new Map();
  for (const [unitId, files] of unitFiles) for (const f of files) unitOfFile.set(f, unitId);
  const moduleByPath = new Map(evidence.modules.map((m) => [m.path, m]));
  const groupLabel = /* @__PURE__ */ new Map();
  const labelGroups = (ls) => {
    for (const l of ls) {
      if (l.children && l.children.length > 0) labelGroups(l.children);
      else for (const u of l.units ?? []) groupLabel.set(u, l.name);
    }
  };
  labelGroups(draft);
  const unitIsKernel = (files) => files.length > 0 && files.every((f) => kernel.has(f));
  const kernelUnits = new Set(Array.from(unitFiles.entries()).filter(([, files]) => unitIsKernel(files)).map(([id]) => id));
  const units = Array.from(unitFiles.entries()).map(([id, files]) => {
    const uses = /* @__PURE__ */ new Set();
    for (const f of files) {
      for (const g of evidence.dependencies.get(f) ?? []) {
        const target = unitOfFile.get(g);
        if (target && target !== id && !kernelUnits.has(target)) uses.add(target);
      }
    }
    const members = files.map((f) => moduleByPath.get(f)).filter((m) => Boolean(m));
    const single = members.length === 1 ? members[0] : void 0;
    const usedBy = kernelUnits.has(id) ? Array.from(unitFiles.entries()).filter(([other, otherFiles]) => other !== id && otherFiles.some((f) => files.some((k) => evidence.dependencies.get(f)?.has(k)))).map(([other]) => other).sort() : [];
    const externalSystems = Array.from(new Set(members.flatMap((m) => m.externalSystems))).map(
      (k) => EXTERNAL_SYSTEM_LABELS[k]
    );
    return {
      id,
      files: files.slice(0, 20),
      fileCount: files.length,
      title: single?.title ?? groupLabel.get(id) ?? id,
      ...single && single.symbols.length > 0 ? { symbols: single.symbols.slice(0, 5) } : {},
      ...single?.doc ? { doc: single.doc } : {},
      ...single?.triggerKind ? { entryKind: single.triggerKind } : {},
      ...single && single.operations.length > 0 ? { operations: single.operations } : {},
      ...externalSystems.length > 0 ? { externalSystems } : {},
      ...kernelUnits.has(id) ? { sharedKernel: true, usedBy } : {},
      ...single?.reExportsOnly ? { reExportsOnly: true } : {},
      uses: Array.from(uses).sort()
    };
  });
  const input = {
    language: evidence.language ?? DEFAULT_LANGUAGE,
    repoName: evidence.repoName,
    ...evidence.projectPurpose ? { projectPurpose: evidence.projectPurpose } : {},
    units,
    ...evidence.subsystems.length > 0 ? { subsystems: evidence.subsystems } : {},
    flows: evidence.flows.map((f) => ({
      id: f.id,
      title: f.title,
      story: f.story.slice(0, 220),
      units: Array.from(new Set(f.modules.map((m) => unitOfFile.get(m)).filter((u) => Boolean(u)))).slice(0, 24)
    })),
    draft,
    limits: {
      // Shared type units cannot be a layer on their own, so only behaviour units can make up top layers.
      topLevelLayers: [
        Math.min(ARCHITECTURE_LIMITS.topMinChildren, units.filter((u) => !u.sharedKernel).length),
        ARCHITECTURE_LIMITS.maxChildren
      ],
      childrenPerLayer: [ARCHITECTURE_LIMITS.innerMinChildren, ARCHITECTURE_LIMITS.maxChildren],
      maxFilesPerLeaf: ARCHITECTURE_LIMITS.leafMaxFiles,
      maxDepth: ARCHITECTURE_LIMITS.maxDepth
    }
  };
  return { input, unitFiles };
}
function unitVocabulary(unit) {
  const entryLabel = unit.entryKind ? ENTRY_KIND_LABELS[unit.entryKind] ?? "" : "";
  return splitWords(
    [
      ...unit.files,
      unit.title,
      ...unit.symbols ?? [],
      ...unit.operations ?? [],
      unit.doc ?? "",
      unit.entryKind ?? "",
      entryLabel,
      ...unit.externalSystems ?? []
    ].join(" ")
  );
}
function findUngroundedProse(input, layers) {
  if (input.language !== CODE_VOCABULARY_LANGUAGE) return [];
  const issues = [];
  const vocabularyByUnit = new Map(input.units.map((u) => [u.id, unitVocabulary(u)]));
  const unitsUnder = (layer) => layer.children && layer.children.length > 0 ? layer.children.flatMap(unitsUnder) : layer.units ?? [];
  const visit = (layer) => {
    const vocabulary = new GroundingVocabulary(unitsUnder(layer).flatMap((u) => vocabularyByUnit.get(u) ?? []));
    const nameWords = Array.from(new Set(splitWords(layer.name)));
    if (layer.name && !nameWords.some((w) => vocabulary.has(w))) {
      issues.push(
        `Layer '${layer.id}' name '${layer.name}' uses only words its own modules never use (${nameWords.join(", ")}); name it after what these modules do.`
      );
    }
    const purposeWords = splitWords(layer.purpose).filter(
      (w) => w.length >= MIN_SIGNIFICANT_WORD_LENGTH && vocabulary.has(w)
    );
    if (layer.purpose && purposeWords.length === 0) {
      issues.push(
        `Layer '${layer.id}' purpose does not say what its modules do; describe what they actually do, using what their files, types and functions show.`
      );
    }
    layer.children?.forEach(visit);
  };
  layers.forEach(visit);
  return issues;
}
function readTrimmed2(value) {
  return typeof value === "string" ? value.trim() : "";
}
function withoutBehaviour(unit) {
  return Boolean(unit?.sharedKernel || unit?.reExportsOnly);
}
function slugifyId(text) {
  return text.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9.]+/g, "-").replace(/^[-.]+|[-.]+$/g, "") || "layer";
}
function parseSubmittedTree(rawLayers) {
  const parse = (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const l = raw;
    const calls = Array.isArray(l.calls) ? l.calls.filter((c) => Boolean(c) && typeof c === "object").map((c) => ({ toLayerId: readTrimmed2(c.toLayerId), why: readTrimmed2(c.why) })).filter((c) => c.toLayerId) : [];
    const children = Array.isArray(l.children) ? l.children.map(parse).filter((x) => x !== null) : [];
    const units = Array.isArray(l.units) ? l.units.map(readTrimmed2).filter(Boolean) : [];
    return {
      id: readTrimmed2(l.id),
      name: readTrimmed2(l.name),
      purpose: readTrimmed2(l.purpose),
      calls,
      ...children.length > 0 ? { children } : {},
      ...units.length > 0 ? { units } : {}
    };
  };
  return rawLayers.map(parse).filter((x) => x !== null);
}
function repairSubmittedTree(input, layers) {
  const repairs = [];
  const unitById = new Map(input.units.map((u) => [u.id, u]));
  const codeNames = new CodeNameEvidence(input);
  const seen = /* @__PURE__ */ new Set();
  const renamed = /* @__PURE__ */ new Map();
  const fixIds = (ls) => {
    for (const l of ls) {
      let id = /^[a-z0-9][a-z0-9.-]*$/.test(l.id) ? l.id : slugifyId(l.id || l.name);
      if (id === ARCHITECTURE_ROOT_ID || id === TOOLING_LAYER_ID) id = `${id}-layer`;
      let unique = id;
      for (let n = 2; seen.has(unique); n += 1) unique = `${id}-${n}`;
      if (unique !== l.id) {
        if (!renamed.has(l.id)) renamed.set(l.id, unique);
        repairs.push(`renamed id '${l.id}' to '${unique}'`);
        l.id = unique;
      }
      seen.add(unique);
      fixIds(l.children ?? []);
    }
  };
  fixIds(layers);
  const placed = /* @__PURE__ */ new Set();
  const waiting = [];
  const known = (u) => {
    if (unitById.has(u)) return true;
    repairs.push(`dropped unknown unit '${u}'`);
    return false;
  };
  const placeLeaves = (ls) => {
    for (const l of ls) {
      const own = (l.units ?? []).filter(known);
      if (l.children && l.children.length > 0) {
        waiting.push(...own);
        delete l.units;
        placeLeaves(l.children);
        continue;
      }
      if (own.length > 0 && own.every((u) => withoutBehaviour(unitById.get(u)))) {
        waiting.push(...own);
        repairs.push(`folded layer '${l.id}' of shared types or re-exports into its owners`);
        delete l.units;
        continue;
      }
      l.units = own.filter((u) => {
        if (placed.has(u)) {
          repairs.push(`dropped repeated unit '${u}' from '${l.id}'`);
          return false;
        }
        placed.add(u);
        return true;
      });
    }
  };
  placeLeaves(layers);
  const homeless = Array.from(new Set(waiting.filter((u) => !placed.has(u))));
  const missing = input.units.filter((u) => !placed.has(u.id) && !homeless.includes(u.id)).map((u) => u.id);
  if (missing.length > 0) repairs.push(`placed ${missing.length} missing unit(s)`);
  homeless.push(...missing);
  const tidy = (ls) => ls.map((l) => {
    if (!l.children) return l;
    const children = tidy(l.children);
    if (children.length === 0) return { ...l, children: void 0 };
    if (children.length === 1) {
      const only = children[0];
      return { ...l, children: only.children, units: only.children ? void 0 : only.units };
    }
    return { ...l, children };
  }).filter((l) => l.children && l.children.length > 0 || l.units && l.units.length > 0);
  let tidied = tidy(layers);
  if (homeless.length > 0) {
    const leaves = [];
    const collect = (ls) => ls.forEach((l) => l.children && l.children.length > 0 ? collect(l.children) : leaves.push(l));
    collect(tidied);
    const behaviourLeaves = leaves.filter((l) => (l.units ?? []).some((u) => !withoutBehaviour(unitById.get(u))));
    const candidates = behaviourLeaves.length > 0 ? behaviourLeaves : leaves;
    const folderOf = (unitId) => path17.posix.dirname(unitById.get(unitId)?.files[0] ?? unitId);
    for (const u of homeless) {
      const unit = unitById.get(u);
      const related = /* @__PURE__ */ new Set([...unit.uses, ...unit.usedBy ?? []]);
      for (const other of input.units) if (other.uses.includes(u)) related.add(other.id);
      const score = (leaf) => [
        (leaf.units ?? []).filter((x) => related.has(x)).length,
        (leaf.units ?? []).filter((x) => folderOf(x) === folderOf(u)).length,
        (leaf.units ?? []).length
      ];
      const best = [...candidates].sort((a, b) => {
        const [sa, sb] = [score(a), score(b)];
        return sb[0] - sa[0] || sb[1] - sa[1] || sb[2] - sa[2];
      })[0];
      if (best) best.units = [...best.units ?? [], u];
    }
    tidied = tidy(tidied);
  }
  layers.splice(0, layers.length, ...tidied);
  const unitsUnder = (layer) => layer.children && layer.children.length > 0 ? layer.children.flatMap(unitsUnder) : layer.units ?? [];
  const fixCalls = (siblings) => {
    const unitsOf = new Map(siblings.map((l) => [l.id, new Set(unitsUnder(l))]));
    for (const layer of siblings) {
      const mine = unitsOf.get(layer.id);
      layer.calls = (layer.calls ?? []).map((c) => ({ ...c, toLayerId: renamed.get(c.toLayerId) ?? c.toLayerId })).filter((c) => {
        const target = unitsOf.get(c.toLayerId);
        const keep = target !== void 0 && c.toLayerId !== layer.id && Array.from(mine).some((u) => unitById.get(u)?.uses.some((t) => target.has(t)));
        if (!keep) repairs.push(`dropped call '${layer.id}' -> '${c.toLayerId}'`);
        return keep;
      }).map(
        (c) => c.why.length >= 3 && c.why.length <= MAX_WHY_LENGTH && codeNames.count(c.why) <= MAX_IDENTIFIERS_IN_PROSE2 ? c : { ...c, why: "" }
      );
      if (layer.children) fixCalls(layer.children);
    }
  };
  fixCalls(layers);
  return repairs;
}
function validateArchitectureSubmission(input, raw) {
  if (!raw || !Array.isArray(raw.layers) || raw.layers.length === 0) {
    return {
      approved: false,
      issues: ['Response must be a JSON object with a non-empty "layers" array.'],
      normalized: null,
      repairs: []
    };
  }
  const layers = parseSubmittedTree(raw.layers);
  const repairs = repairSubmittedTree(input, layers);
  const issues = [];
  const codeNames = new CodeNameEvidence(input);
  const judge = (siblings, depth, parent) => {
    const [min, max] = depth === 0 ? input.limits.topLevelLayers : input.limits.childrenPerLayer;
    if (depth === 0 && (siblings.length < min || siblings.length > max)) {
      issues.push(`The top level has ${siblings.length} layers; it must have ${min}..${max}.`);
    } else if (depth > 0 && siblings.length > max) {
      issues.push(`${parent} has ${siblings.length} children; a layer splits into at most ${max} sub-layers, so group them.`);
    }
    for (const l of siblings) {
      const label = `Layer '${l.id}'`;
      if (l.name.length < 2 || l.name.length > MAX_NAME_LENGTH) {
        issues.push(`${label} name must be 2..${MAX_NAME_LENGTH} characters.`);
      } else if (/[\\/]|\.(?:[cm]?[jt]sx?|py|cs|go|rs|java)\b/i.test(l.name)) {
        issues.push(`${label} name '${l.name}' is a path or file name; name the layer by its responsibility.`);
      }
      if (l.purpose.length < 10 || l.purpose.length > MAX_PURPOSE_LENGTH) {
        issues.push(`${label} purpose must be one sentence of 10..${MAX_PURPOSE_LENGTH} characters.`);
      } else if (codeNames.count(l.purpose) > MAX_IDENTIFIERS_IN_PROSE2) {
        issues.push(`${label} purpose lists code names; say what the layer is responsible for in plain words.`);
      }
      if (depth >= ARCHITECTURE_LIMITS.maxDepth) {
        issues.push(`${label} is nested deeper than ${ARCHITECTURE_LIMITS.maxDepth} levels.`);
      }
      if (l.children) judge(l.children, depth + 1, label);
    }
  };
  judge(layers, 0, "The top level");
  const placed = /* @__PURE__ */ new Set();
  const collectPlaced = (ls) => ls.forEach((l) => l.children && l.children.length > 0 ? collectPlaced(l.children) : l.units?.forEach((u) => placed.add(u)));
  collectPlaced(layers);
  const unplaced = input.units.filter((u) => !placed.has(u.id)).map((u) => u.id);
  if (unplaced.length > 0) {
    issues.push(`No leaf with behaviour is left to hold ${unplaced.length} unit(s); give every unit a leaf: ${unplaced.slice(0, 8).join(", ")}.`);
  }
  issues.push(...findUngroundedProse(input, layers));
  return { approved: issues.length === 0, issues, normalized: { layers }, repairs };
}
function renderPrompt(input, skillMarkdown, attempt, priorIssues, priorSubmission) {
  const [topMin, topMax] = input.limits.topLevelLayers;
  const [childMin, childMax] = input.limits.childrenPerLayer;
  const grounding = input.language === CODE_VOCABULARY_LANGUAGE ? "A name or purpose that shares no word with what the layer's own units do (their files, types, functions, docs, entry kinds or outside systems) is rejected as not grounded in this code." : "Each name and purpose must still say what the layer's own units do (their files, types, functions, docs, entry kinds or outside systems), never something that would fit any codebase.";
  const lines = [
    "# Mission",
    "Cut this codebase into its real architecture layers the way an engineer explains a design: the big picture first, then each layer split into the sub-layers it is made of, down to small cohesive groups of modules. Success: a newcomer reading only the layer names, purposes and calls understands how the code is structured and which part calls which.",
    "",
    "# Skill: molecode-architecture",
    skillMarkdown,
    "",
    "# Language",
    renderLanguageInstruction(input.language),
    "",
    "# Instructions",
    `1. Read the JSON input on the last line (attempt ${attempt} of ${MAX_ATTEMPTS2}). \`units\` are the product's modules with what the code says about them (files, types, functions, docs, entry kinds, outside systems), \`uses\` is the real import and call graph, \`flows\` are the user journeys and \`draft\` is a machine grouping from folders and the graph: use it to see what exists, then regroup and rename freely. Tooling outside the product is already set aside. You may open the files in the repository when a unit's evidence is not enough.`,
    `2. Decide the top level first: ${topMin} to ${topMax} layers that together are the whole product.`,
    `3. Split every layer that holds more than ${input.limits.maxFilesPerLeaf} files into ${childMin} to ${childMax} sub-layers, and keep going until each leaf is a small cohesive group. Let the code decide the depth of each branch. Units marked \`sharedKernel\` are shared types: put each in a leaf of the layer whose modules use it most, never in a layer of their own.`,
    `4. Give each layer a short name for its responsibility and a one-sentence purpose, following the skill and the language rule, in plain words rather than identifiers. ${grounding}`,
    "5. For each layer list `calls` to the sibling layers it really depends on (one of its units uses one of theirs), each with a short plain `why`. Siblings are the layers with the same parent (for top-level layers, the other top-level layers): a sub-layer never lists a call to a layer outside its parent, because that dependency is already drawn one level up between their ancestors. Calls the graph does not back are dropped, and real ones you leave out are added for you, so spend your care on the why.",
    `6. Submit ONLY valid JSON: { "layers": [Layer] } where Layer = { "id": unique kebab-case string, "name": string, "purpose": string, "calls": [{ "toLayerId": sibling id, "why": string }], and either "children": [Layer] or "units": [unit id] }. Every unit id goes in exactly one leaf. The host repairs mechanical slips itself (a missing or repeated unit, an invalid id, a call that is not between siblings, a leaf that is too large), so spend your attempts on the structure and the words. It then either accepts the tree or rejects it with reasons. On a rejection you get your previous tree back: fix every reason in it, keep everything the reasons do not mention exactly as it was, and submit the whole tree again. You have ${MAX_ATTEMPTS2} attempts in total.`,
    "7. Reply with the JSON itself as your answer, written once. Do not save it to a file, run scripts or tools to check it, or print it again after checking: the host does all the checking, faster, and sends back any reasons."
  ];
  if (priorIssues.length > 0) {
    const remaining = MAX_ATTEMPTS2 - attempt + 1;
    lines.push(
      "",
      `# Previous submission rejected (${remaining === 1 ? "final attempt" : `${remaining} attempts left`})`,
      ...priorIssues.slice(0, 30).map((i) => `- ${i}`)
    );
    if (priorSubmission) {
      lines.push("", "# Your previous tree (edit it; do not start over)", JSON.stringify(priorSubmission));
    }
  }
  lines.push("", JSON.stringify(input));
  return lines.join("\n");
}
async function runArchitectureOperation(input, runner, options) {
  const log = options?.log ?? (() => void 0);
  const skill = loadArchitectureSkillMarkdown();
  let lastSubmission = null;
  let issues = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS2; attempt += 1) {
    try {
      const startedAt = Date.now();
      const completion = await runner(renderPrompt(input, skill, attempt, issues, lastSubmission), {
        timeoutMs: options?.timeoutMs ?? AI_CALL_TIMEOUT_MS2
      });
      const verdict = validateArchitectureSubmission(input, parseJsonObjectFromText(completion.text));
      log(
        `architecture attempt ${attempt}: ${verdict.approved ? "accepted" : "rejected"} after ${Date.now() - startedAt}ms` + (verdict.repairs.length > 0 ? `, ${verdict.repairs.length} repair(s) made in code` : "") + (verdict.issues.length > 0 ? ` (${verdict.issues.slice(0, 3).join(" | ")})` : "")
      );
      if (verdict.normalized) lastSubmission = verdict.normalized;
      if (verdict.approved) {
        return { approved: true, attempts: attempt, output: verdict.normalized, issues: [] };
      }
      issues = verdict.issues;
    } catch (err) {
      issues = [err instanceof Error ? err.message : "Model completion failed."];
      log(`architecture attempt ${attempt}: failed (${issues[0]})`);
    }
  }
  return { approved: false, attempts: MAX_ATTEMPTS2, output: lastSubmission, issues };
}
function splitOversizedLeaves(layers, evidence, unitFiles) {
  return layers.map((l) => {
    if (l.children && l.children.length > 0) return { ...l, children: splitOversizedLeaves(l.children, evidence, unitFiles) };
    const units = l.units ?? [];
    const singleFileUnits = units.every((u) => (unitFiles.get(u)?.length ?? 0) === 1);
    if (units.length <= ARCHITECTURE_LIMITS.leafMaxFiles || !singleFileUnits) return l;
    const children = buildDeterministicSubLayers(evidence, units.flatMap((u) => [...unitFiles.get(u) ?? []]), l.id, l.name);
    return children.length >= 2 ? { id: l.id, name: l.name, purpose: l.purpose, calls: l.calls, children } : l;
  });
}
function architectureCacheKey(signature, language) {
  return `${signature}-${language}`;
}
function cacheFileFor(cacheKey) {
  return path17.join(getCacheDir(), `architecture-${cacheKey}.json`);
}
function readCachedArchitecture(signature, language) {
  const cacheKey = architectureCacheKey(signature, language);
  const inMemory = acceptedInMemory.get(cacheKey);
  if (inMemory) return inMemory;
  try {
    const file = cacheFileFor(cacheKey);
    if (!fs12.existsSync(file)) return null;
    const cached = JSON.parse(fs12.readFileSync(file, "utf8"));
    return cached.signature === signature && (cached.language ?? DEFAULT_LANGUAGE) === language && Array.isArray(cached.layers) ? cached : null;
  } catch {
    return null;
  }
}
function loadCachedArchitecture(evidence) {
  const cached = readCachedArchitecture(evidence.signature, evidence.language ?? DEFAULT_LANGUAGE);
  return cached ? finalizeArchitecture(cached.layers, evidence, new Map(cached.unitFiles), "ai") : null;
}
async function refineArchitectureWithAi(evidence, runner, options) {
  const cached = loadCachedArchitecture(evidence);
  if (cached) return cached;
  if (!evidence.modules.some((m) => !m.tooling && !m.sharedKernel)) return null;
  const { input, unitFiles } = buildArchitectureOperationInput(evidence, buildDeterministicArchitectureDraft(evidence));
  const result = await runArchitectureOperation(
    input,
    (prompt, opts) => runner(prompt, {
      cwd: options?.cwd,
      jsonMode: true,
      timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS2
    }),
    { log: options?.log }
  );
  if (!result.approved || !result.output) return null;
  const layers = splitOversizedLeaves(result.output.layers, evidence, unitFiles);
  const payload = {
    signature: evidence.signature,
    language: input.language,
    unitFiles: Array.from(unitFiles.entries()),
    layers
  };
  const cacheKey = architectureCacheKey(evidence.signature, input.language);
  acceptedInMemory.set(cacheKey, payload);
  writeJsonCacheAtomic(cacheFileFor(cacheKey), payload);
  return finalizeArchitecture(layers, evidence, unitFiles, "ai");
}
var MAX_UNITS, MAX_ATTEMPTS2, MAX_NAME_LENGTH, MAX_PURPOSE_LENGTH, MAX_WHY_LENGTH, MAX_IDENTIFIERS_IN_PROSE2, AI_CALL_TIMEOUT_MS2, MIN_SIGNIFICANT_WORD_LENGTH, CODE_VOCABULARY_LANGUAGE, CodeNameEvidence, acceptedInMemory;
var init_architecture_operation = __esm({
  "src/core/architecture-operation.ts"() {
    "use strict";
    init_ai_enricher();
    init_architecture_clustering();
    init_architecture_model();
    init_comprehension_operation();
    init_language();
    init_skill_loader();
    init_i18n();
    MAX_UNITS = 160;
    MAX_ATTEMPTS2 = 4;
    MAX_NAME_LENGTH = 40;
    MAX_PURPOSE_LENGTH = 240;
    MAX_WHY_LENGTH = 160;
    MAX_IDENTIFIERS_IN_PROSE2 = 2;
    AI_CALL_TIMEOUT_MS2 = 48e4;
    MIN_SIGNIFICANT_WORD_LENGTH = 4;
    CODE_VOCABULARY_LANGUAGE = "en";
    CodeNameEvidence = class {
      patterns;
      constructor(input) {
        const names = /* @__PURE__ */ new Set();
        for (const u of input.units) {
          for (const s of u.symbols ?? []) if (s.length >= 4 && /[a-z0-9][A-Z]|_/.test(s)) names.add(s);
          for (const f of u.files) names.add(path17.posix.basename(f));
        }
        this.patterns = Array.from(names).map(
          (n) => new RegExp(`(?<![\\w$.-])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w$])`)
        );
      }
      count(text) {
        return this.patterns.filter((p) => p.test(text)).length;
      }
    };
    acceptedInMemory = /* @__PURE__ */ new Map();
  }
});

// src/core/flow-synthesizer.ts
function cleanConceptStem(rawName) {
  if (rawName.includes("/")) {
    rawName = rawName.split("/")[0];
  }
  const stripped = rawName.replace(/^I([A-Z])/, "$1").replace(
    /(?:Controller|Endpoint|Router|Page|View|Canvas|Drawer|Modal|Banner|Bar|Sidebar|Node|Service|Orchestrator|Engine|Synthesizer|Resolver|Repository|Store|Provider|Adapter|Client|Gateway|Helper|Utils|Manager|Bridge|Parser|Analyzer)$/i,
    ""
  ).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  if (!stripped || stripped.length < 2) {
    return "";
  }
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length === 1 && GENERIC_STEM_SKIP.has(words[0].toLowerCase())) {
    return "";
  }
  return words.slice(0, 2).map((w) => {
    const lower = w.toLowerCase();
    if (ACRONYM_MAP[lower]) return ACRONYM_MAP[lower];
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).join(" ");
}
function buildDynamicStageTitle(layer, layerNodes, t) {
  if (layer === "external") {
    const extStems = Array.from(
      new Set(
        layerNodes.map(
          (n) => n.name.replace(/\s*\/.*$/, "").replace(/\b(?:External|Local|Engine|Store|Service|Runtime)\b/gi, "").trim()
        )
      )
    ).filter(Boolean);
    if (extStems.length === 1) return t("fallback.stages.titles.externalOne", { name: extStems[0] });
    if (extStems.length >= 2) {
      return t("fallback.stages.titles.externalMany", { names: extStems.slice(0, 2).join(" & ") });
    }
    return t("fallback.stages.titles.externalDefault");
  }
  const nonInterfaces = layerNodes.filter((n) => n.kind !== "interface");
  const sourceList = nonInterfaces.length > 0 ? nonInterfaces : layerNodes;
  const stems = [];
  for (const n of sourceList) {
    const stem = cleanConceptStem(n.name);
    if (stem && !stems.some((s) => s.toLowerCase() === stem.toLowerCase())) {
      stems.push(stem);
    }
    if (stems.length >= 2) break;
  }
  const conceptPrefix = stems.length === 0 ? "" : stems.length === 1 ? stems[0] : `${stems[0]} & ${stems[1]}`;
  switch (layer) {
    case "presentation":
    case "api":
    case "application":
    case "domain":
    case "infrastructure":
      return conceptPrefix ? t(`fallback.stages.titles.${layer}`, { concept: conceptPrefix }) : t(`fallback.stages.titles.${layer}Default`);
    case "shared":
      return t("fallback.stages.titles.shared");
    default:
      return conceptPrefix || t("fallback.stages.titles.default");
  }
}
function inferCapabilityThemes(layerNodes, t) {
  const themes = /* @__PURE__ */ new Set();
  const add = (theme) => {
    themes.add(t(`fallback.stages.themes.${theme}`));
  };
  for (const n of layerNodes) {
    const lower = `${n.name} ${n.filePath}`.toLowerCase();
    if (lower.includes("canvas") || lower.includes("node") || lower.includes("layout")) {
      add("graphVisualization");
    } else if (lower.includes("drawer") || lower.includes("inspector") || lower.includes("queue")) {
      add("inspectionControls");
    } else if (lower.includes("setting")) {
      add("providerConfiguration");
    } else if (lower.includes("http") || lower.includes("server")) {
      add("httpStreaming");
    } else if (lower.includes("mcp")) {
      add("mcpTools");
    } else if (lower.includes("cli") || lower.includes("extension")) {
      add("hostIntegration");
    } else if (lower.includes("target") || lower.includes("resolver")) {
      add("targetResolution");
    } else if (lower.includes("parser") || lower.includes("diff") || lower.includes("analyzer")) {
      add("codeAnalysis");
    } else if (lower.includes("improvement") || lower.includes("hotspot")) {
      add("hotspotDetection");
    } else if (lower.includes("agent") || lower.includes("ai-provider")) {
      add("aiAutomation");
    } else if (lower.includes("forge") || lower.includes("github") || lower.includes("azdo")) {
      add("forgeIntegration");
    } else if (lower.includes("fraud") || lower.includes("risk")) {
      add("riskValidation");
    } else if (lower.includes("checkout") || lower.includes("payment") || lower.includes("billing")) {
      add("payments");
    } else if (lower.includes("order") || lower.includes("invoice")) {
      add("orders");
    } else if (lower.includes("ledger") || lower.includes("sql") || lower.includes("repo")) {
      add("ledger");
    } else if (lower.includes("git")) {
      add("gitInspection");
    } else {
      const stem = cleanConceptStem(n.name);
      if (stem) {
        themes.add(t("fallback.stages.themes.stemProcessing", { stem: stem.toLowerCase() }));
      }
    }
  }
  return Array.from(themes).slice(0, 3);
}
function buildPlainEnglishStageDescription(bp, layerNodes, t) {
  if (bp.layer === "external") {
    const extLabels = layerNodes.map((n) => n.name.toLowerCase()).slice(0, 3);
    if (extLabels.length > 0) {
      return t("fallback.stages.externalDescription", { systems: extLabels.join(", ") });
    }
  }
  const trigger = t(`fallback.stages.blueprints.${bp.layer}.trigger`);
  const outcome = t(`fallback.stages.blueprints.${bp.layer}.outcome`);
  const themes = inferCapabilityThemes(layerNodes, t);
  if (themes.length > 0) {
    return t("fallback.stages.description", { trigger, themes: t.formatList(themes), outcome });
  }
  return t("fallback.stages.descriptionPlain", { trigger, outcome });
}
function classifyNodeSubFlowBucket(stage, node, t) {
  const lower = `${node.name} ${node.filePath}`.toLowerCase();
  const bucket = (key, entry, stem) => {
    const params = stem ? { stem, stemLower: stem.toLowerCase() } : void 0;
    return {
      key,
      title: t(`fallback.stages.subFlows.${entry}.title`, params),
      role: t(`fallback.stages.subFlows.${entry}.role`, params),
      description: t(`fallback.stages.subFlows.${entry}.description`, params)
    };
  };
  const stemOf = (fallbackKey, keyFallback) => {
    const stem = cleanConceptStem(node.name);
    return {
      key: (stem || keyFallback).toLowerCase(),
      display: stem || t(`fallback.stages.defaultStems.${fallbackKey}`)
    };
  };
  if (stage.layer === "presentation") {
    if (lower.includes("canvas") || lower.includes("node") || lower.includes("layout")) {
      return bucket("visual-canvas", "visualCanvas");
    }
    if (lower.includes("drawer") || lower.includes("inspector") || lower.includes("modal") || lower.includes("sidebar") || lower.includes("banner") || lower.includes("bar")) {
      return bucket("controls-drawers", "controlsDrawers");
    }
    return bucket("client-state", "clientState");
  }
  if (stage.layer === "api") {
    if (lower.includes("http") || lower.includes("server")) {
      return bucket("http-sse", "httpSse");
    }
    if (lower.includes("mcp") || lower.includes("extension") || lower.includes("cli") || lower.includes("integration")) {
      return bucket("host-entrypoints", "hostEntrypoints");
    }
    const stem = stemOf("request", "Request");
    return bucket(`api-${stem.key}`, "apiStem", stem.display);
  }
  if (stage.layer === "application") {
    if (lower.includes("parser") || lower.includes("diff") || lower.includes("analyzer")) {
      return bucket("code-diff-analysis", "codeDiffAnalysis");
    }
    if (lower.includes("target") || lower.includes("resolver")) {
      return bucket("target-resolution", "targetResolution");
    }
    if (lower.includes("agent") || lower.includes("enricher")) {
      return bucket("agent-execution", "agentExecution");
    }
    if (lower.includes("flow") || lower.includes("improvement") || lower.includes("engine")) {
      return bucket("flow-synthesis", "flowSynthesis");
    }
    if (lower.includes("fraud") || lower.includes("risk") || lower.includes("valid")) {
      return bucket("risk-validation", "riskValidation");
    }
    const stem = stemOf("core", "Core");
    return bucket(`app-${stem.key}`, "appStem", stem.display);
  }
  if (stage.layer === "domain") {
    if (lower.includes("forge")) {
      return bucket("forge-clients", "forgeClients");
    }
    if (lower.includes("ai-provider") || lower.includes("setting") || lower.includes("provider")) {
      return bucket("ai-settings", "aiSettings");
    }
    const stem = stemOf("domain", "Domain");
    return bucket(`dom-${stem.key}`, "domainStem", stem.display);
  }
  if (stage.layer === "infrastructure") {
    if (lower.includes("git")) {
      return bucket("git-vcs", "gitVcs");
    }
    const stem = stemOf("storage", "Storage");
    return bucket(`infra-${stem.key}`, "infraStem", stem.display);
  }
  if (stage.layer === "external") {
    return {
      key: `ext-${node.id}`,
      title: node.name,
      role: t("fallback.stages.subFlows.external.role"),
      description: t("fallback.stages.subFlows.external.description", { nameLower: node.name.toLowerCase() })
    };
  }
  return {
    key: `stage-default-${stage.id}`,
    title: stage.title,
    role: stage.subtitle,
    description: stage.description
  };
}
function buildPlainEnglishEdgeVerb(bucketEdges, t) {
  if (bucketEdges.some((e) => e.kind === "layer_bypass")) {
    return t("fallback.stages.edges.directBypass");
  }
  if (bucketEdges.some((e) => e.kind === "external_io")) {
    return t("fallback.stages.edges.externalIo");
  }
  if (bucketEdges.some((e) => e.isResolvedFromInterface)) {
    return t("fallback.stages.edges.serviceCall");
  }
  if (bucketEdges.some((e) => e.kind === "calls")) {
    return t("fallback.stages.edges.invokes");
  }
  return t("fallback.stages.edges.flowsTo");
}
function synthesizeMainSystemFlow(repoName, nodes, edges, language = DEFAULT_LANGUAGE) {
  const t = createTranslator(language);
  const nodesByLayer = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    const list = nodesByLayer.get(node.layer) ?? [];
    list.push(node);
    nodesByLayer.set(node.layer, list);
  }
  const stages = [];
  const nodeToStageId = /* @__PURE__ */ new Map();
  let seq = 1;
  for (const bp of STAGE_BLUEPRINTS) {
    const layerNodes = nodesByLayer.get(bp.layer) ?? [];
    if (layerNodes.length === 0) {
      continue;
    }
    if (bp.layer === "shared" && stages.length >= 2) {
      const fallbackStage = stages.find((s) => s.layer === "domain") ?? stages.find((s) => s.layer === "application") ?? stages[stages.length - 1];
      if (fallbackStage) {
        for (const n of layerNodes) {
          n.stageId = fallbackStage.id;
          fallbackStage.nodeIds.push(n.id);
          nodeToStageId.set(n.id, fallbackStage.id);
        }
        fallbackStage.diffCounts.added += layerNodes.filter(
          (n) => n.diffStatus === "added"
        ).length;
        fallbackStage.diffCounts.modified += layerNodes.filter(
          (n) => n.diffStatus === "modified"
        ).length;
        fallbackStage.diffCounts.removed += layerNodes.filter(
          (n) => n.diffStatus === "removed"
        ).length;
        continue;
      }
    }
    const stageId = `stage:${bp.layer}`;
    const primaryFiles = Array.from(
      new Set(
        layerNodes.filter((n) => n.filePath !== "external").map((n) => n.filePath)
      )
    ).slice(0, 6);
    const concreteFirst = [
      ...layerNodes.filter((n) => n.kind !== "interface"),
      ...layerNodes.filter((n) => n.kind === "interface")
    ];
    const entrySymbols = concreteFirst.slice(0, 5).map((n) => n.name);
    const diffCounts = {
      added: layerNodes.filter((n) => n.diffStatus === "added").length,
      modified: layerNodes.filter((n) => n.diffStatus === "modified").length,
      removed: layerNodes.filter((n) => n.diffStatus === "removed").length
    };
    for (const n of layerNodes) {
      n.stageId = stageId;
      nodeToStageId.set(n.id, stageId);
    }
    const dynamicTitle = buildDynamicStageTitle(bp.layer, concreteFirst, t);
    const description = buildPlainEnglishStageDescription(bp, concreteFirst, t);
    stages.push({
      id: stageId,
      order: seq++,
      title: dynamicTitle,
      subtitle: t(`fallback.stages.blueprints.${bp.layer}.subtitle`),
      description,
      layer: bp.layer,
      nodeIds: layerNodes.map((n) => n.id),
      primaryFiles,
      entrySymbols,
      diffCounts,
      improvementIds: []
    });
  }
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const subFlows = [];
  const nodeToSubFlowId = /* @__PURE__ */ new Map();
  for (const stage of stages) {
    const stageNodes = stage.nodeIds.map((id) => nodeById.get(id)).filter((n) => Boolean(n));
    const bucketMap = /* @__PURE__ */ new Map();
    for (const node of stageNodes) {
      const spec = classifyNodeSubFlowBucket(stage, node, t);
      const existing = bucketMap.get(spec.key);
      if (existing) {
        existing.members.push(node);
      } else {
        bucketMap.set(spec.key, { spec, members: [node] });
      }
    }
    const bucketList = Array.from(bucketMap.values());
    while (bucketList.length > 4) {
      const overflow = bucketList.pop();
      bucketList[bucketList.length - 1].members.push(...overflow.members);
    }
    bucketList.forEach((bucket, idx) => {
      const sfId = `${stage.id}::sub:${bucket.spec.key}`;
      for (const m of bucket.members) {
        nodeToSubFlowId.set(m.id, sfId);
      }
      subFlows.push({
        id: sfId,
        stageId: stage.id,
        order: idx + 1,
        title: bucket.spec.title,
        role: bucket.spec.role,
        description: bucket.spec.description,
        nodeIds: bucket.members.map((m) => m.id),
        diffCounts: {
          added: bucket.members.filter((m) => m.diffStatus === "added").length,
          modified: bucket.members.filter((m) => m.diffStatus === "modified").length,
          removed: bucket.members.filter((m) => m.diffStatus === "removed").length
        },
        improvementIds: []
      });
    });
  }
  const subFlowBuckets = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    const sfSrc = nodeToSubFlowId.get(edge.source);
    const sfDst = nodeToSubFlowId.get(edge.target);
    if (!sfSrc || !sfDst || sfSrc === sfDst) continue;
    const key = `${sfSrc}=>${sfDst}`;
    const b = subFlowBuckets.get(key) ?? {
      src: sfSrc,
      dst: sfDst,
      underlying: []
    };
    b.underlying.push(edge);
    subFlowBuckets.set(key, b);
  }
  const subFlowEdges = [];
  for (const [key, b] of subFlowBuckets.entries()) {
    let diffStatus = "unchanged";
    if (b.underlying.some((e) => e.diffStatus === "added")) {
      diffStatus = "added";
    } else if (b.underlying.some((e) => e.diffStatus === "modified")) {
      diffStatus = "modified";
    } else if (b.underlying.every((e) => e.diffStatus === "removed")) {
      diffStatus = "removed";
    }
    subFlowEdges.push({
      id: `subedge:${key}`,
      sourceSubFlowId: b.src,
      targetSubFlowId: b.dst,
      label: buildPlainEnglishEdgeVerb(b.underlying, t),
      diffStatus
    });
  }
  const stageEdgeBuckets = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    const srcStage = nodeToStageId.get(edge.source);
    const dstStage = nodeToStageId.get(edge.target);
    if (!srcStage || !dstStage || srcStage === dstStage) {
      continue;
    }
    const key = `${srcStage}=>${dstStage}`;
    const bucket = stageEdgeBuckets.get(key) ?? {
      sourceStageId: srcStage,
      targetStageId: dstStage,
      underlying: []
    };
    bucket.underlying.push(edge);
    stageEdgeBuckets.set(key, bucket);
  }
  const flowEdges = [];
  for (const [key, bucket] of stageEdgeBuckets.entries()) {
    let diffStatus = "unchanged";
    if (bucket.underlying.some((e) => e.diffStatus === "added")) {
      diffStatus = "added";
    } else if (bucket.underlying.some((e) => e.diffStatus === "modified")) {
      diffStatus = "modified";
    } else if (bucket.underlying.every((e) => e.diffStatus === "removed")) {
      diffStatus = "removed";
    }
    flowEdges.push({
      id: `flowedge:${key}`,
      sourceStageId: bucket.sourceStageId,
      targetStageId: bucket.targetStageId,
      label: buildPlainEnglishEdgeVerb(bucket.underlying, t),
      diffStatus,
      underlyingEdgeIds: bucket.underlying.map((e) => e.id)
    });
  }
  if (flowEdges.length === 0 && stages.length > 1) {
    for (let i = 0; i < stages.length - 1; i++) {
      flowEdges.push({
        id: `flowedge:${stages[i].id}=>${stages[i + 1].id}`,
        sourceStageId: stages[i].id,
        targetStageId: stages[i + 1].id,
        label: t("fallback.stages.edges.flowsTo"),
        diffStatus: "unchanged",
        underlyingEdgeIds: []
      });
    }
  }
  const changedStages = stages.filter(
    (s) => s.diffCounts.added + s.diffCounts.modified + s.diffCounts.removed > 0
  );
  const cleanStageSample = t.formatList(
    stages.slice(0, 2).map((s) => s.subtitle.toLowerCase())
  );
  const narrativeParams = {
    repo: repoName,
    stages: cleanStageSample || t("fallback.system.coreWorkflows")
  };
  const narrative = changedStages.length > 0 ? t("fallback.system.narrativeChanged", { ...narrativeParams, count: changedStages.length }) : t("fallback.system.narrative", narrativeParams);
  const collectExtBadgesForNodeIds = (memberIds) => {
    const memberSet = new Set(memberIds);
    const seenKinds = /* @__PURE__ */ new Set();
    const badges = [];
    const pushBadge = (extNode) => {
      if (!extNode || extNode.kind !== "external" || !extNode.externalServiceKind) {
        return;
      }
      if (seenKinds.has(extNode.externalServiceKind)) return;
      seenKinds.add(extNode.externalServiceKind);
      badges.push({
        kind: extNode.externalServiceKind,
        label: extNode.name
      });
    };
    for (const id of memberIds) {
      pushBadge(nodeById.get(id));
    }
    for (const edge of edges) {
      if (edge.kind === "external_io" && memberSet.has(edge.source)) {
        pushBadge(nodeById.get(edge.target));
      }
    }
    return badges.slice(0, 4);
  };
  for (const stage of stages) {
    stage.externalDependencies = collectExtBadgesForNodeIds(stage.nodeIds);
  }
  for (const sf of subFlows) {
    sf.externalDependencies = collectExtBadgesForNodeIds(sf.nodeIds);
  }
  return {
    narrative,
    source: "deterministic",
    stages,
    edges: flowEdges,
    subFlows,
    subFlowEdges
  };
}
var STAGE_BLUEPRINTS, ACRONYM_MAP, GENERIC_STEM_SKIP;
var init_flow_synthesizer = __esm({
  "src/core/flow-synthesizer.ts"() {
    "use strict";
    init_i18n();
    STAGE_BLUEPRINTS = [
      { layer: "presentation", order: 1 },
      { layer: "api", order: 2 },
      { layer: "application", order: 3 },
      { layer: "domain", order: 4 },
      { layer: "infrastructure", order: 5 },
      { layer: "shared", order: 6 },
      { layer: "external", order: 7 }
    ];
    ACRONYM_MAP = {
      ui: "UI",
      api: "API",
      http: "HTTP",
      sse: "SSE",
      mcp: "MCP",
      cli: "CLI",
      sql: "SQL",
      db: "DB",
      pr: "Pull Request",
      ai: "AI",
      ast: "Code",
      io: "I/O",
      git: "Git",
      azdo: "Azure DevOps"
    };
    GENERIC_STEM_SKIP = /* @__PURE__ */ new Set([
      "app",
      "main",
      "index",
      "types",
      "utils",
      "helpers",
      "common",
      "shared",
      "core",
      "base",
      "data",
      "demo",
      "i18n"
    ]);
  }
});

// src/core/improvements.ts
function detectImprovements(nodes, edges, stages, parsedFiles, allFilePaths, language = DEFAULT_LANGUAGE) {
  const t = createTranslator(language);
  const layerName = (layer) => t("fallback.improvements.layerName", { layer: t(`labels.layers.${layer}`) });
  const recommendations = [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const attachImprovement = (rec) => {
    const affectedStageIds = /* @__PURE__ */ new Set();
    for (const nid of rec.affectedNodeIds) {
      const node = nodeById.get(nid);
      if (node) {
        if (!node.improvementIds.includes(rec.id)) {
          node.improvementIds.push(rec.id);
        }
        if (node.stageId) {
          affectedStageIds.add(node.stageId);
        }
      }
    }
    rec.affectedStageIds = Array.from(affectedStageIds);
    for (const stage of stages) {
      if (affectedStageIds.has(stage.id) && !stage.improvementIds.includes(rec.id)) {
        stage.improvementIds.push(rec.id);
      }
    }
    recommendations.push(rec);
  };
  const seenBypassCallers = /* @__PURE__ */ new Set();
  for (const edge of edges) {
    if (edge.kind !== "layer_bypass") {
      continue;
    }
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || dst.kind === "interface") continue;
    const conceptKey = `${src.id}=>${dst.name.replace(/^I([A-Z])/, "$1")}`;
    if (seenBypassCallers.has(conceptKey)) continue;
    seenBypassCallers.add(conceptKey);
    const id = `imp:bypass:${src.name}->${dst.name}`;
    if (recommendations.some((r) => r.id === id)) continue;
    attachImprovement({
      id,
      title: t("fallback.improvements.bypass.title", { source: src.name, target: dst.name }),
      severity: "high",
      category: "layer_bypass",
      whatToChange: t("fallback.improvements.bypass.whatToChange", {
        source: src.name,
        sourceLayer: layerName(src.layer),
        target: dst.name,
        targetLayer: layerName(dst.layer),
        via: edge.label ?? t("fallback.improvements.directCall")
      }),
      whyItMatters: t("fallback.improvements.bypass.whyItMatters"),
      affectedNodeIds: [src.id, dst.id],
      affectedStageIds: [],
      affectedFiles: Array.from(/* @__PURE__ */ new Set([src.filePath, dst.filePath])),
      suggestedPrompt: `Refactor ${src.name} in ${src.filePath} so it delegates ${edge.label ?? "infrastructure operations"} through the application/service layer instead of calling ${dst.name} (${dst.filePath}) directly. Preserve existing behavior and add or update tests.`,
      source: "static"
    });
  }
  const directedPairs = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    if (edge.diffStatus === "removed") continue;
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || src.kind === "external" || dst.kind === "external") {
      continue;
    }
    if (edge.kind === "implements") continue;
    directedPairs.set(`${src.id}=>${dst.id}`, edge);
  }
  const reportedCycles = /* @__PURE__ */ new Set();
  for (const [pairKey] of directedPairs.entries()) {
    const [aId, bId] = pairKey.split("=>");
    if (directedPairs.has(`${bId}=>${aId}`)) {
      const canonical = [aId, bId].sort().join("<->");
      if (reportedCycles.has(canonical)) continue;
      reportedCycles.add(canonical);
      const nodeA = nodeById.get(aId);
      const nodeB = nodeById.get(bId);
      attachImprovement({
        id: `imp:cycle:${nodeA.name}-${nodeB.name}`,
        title: t("fallback.improvements.cycle.title", { first: nodeA.name, second: nodeB.name }),
        severity: "high",
        category: "circular_dependency",
        whatToChange: t("fallback.improvements.cycle.whatToChange", { first: nodeA.name, second: nodeB.name }),
        whyItMatters: t("fallback.improvements.cycle.whyItMatters"),
        affectedNodeIds: [nodeA.id, nodeB.id],
        affectedStageIds: [],
        affectedFiles: Array.from(/* @__PURE__ */ new Set([nodeA.filePath, nodeB.filePath])),
        suggestedPrompt: `Break the circular dependency between ${nodeA.name} (${nodeA.filePath}) and ${nodeB.name} (${nodeB.filePath}) by extracting shared contracts or inverting one direction cleanly.`,
        source: "static"
      });
    }
  }
  const unhandledByNode = /* @__PURE__ */ new Map();
  for (const pf of parsedFiles) {
    for (const ext of pf.externalCalls) {
      if (!ext.hasTryCatch && !unhandledByNode.has(ext.sourceNodeId)) {
        unhandledByNode.set(ext.sourceNodeId, {
          label: ext.externalLabel,
          method: ext.sourceMethodName
        });
      }
    }
  }
  for (const [nid, info] of Array.from(unhandledByNode.entries()).slice(0, 2)) {
    const node = nodeById.get(nid);
    if (!node || node.diffStatus === "removed") continue;
    attachImprovement({
      id: `imp:io:${node.name}`,
      title: t("fallback.improvements.io.title", { name: node.name }),
      severity: "medium",
      category: "unhandled_external_io",
      whatToChange: info.method ? t("fallback.improvements.io.whatToChangeInMethod", { system: info.label, method: info.method }) : t("fallback.improvements.io.whatToChange", { system: info.label }),
      whyItMatters: t("fallback.improvements.io.whyItMatters"),
      affectedNodeIds: [node.id],
      affectedStageIds: [],
      affectedFiles: [node.filePath],
      suggestedPrompt: `Add structured error handling and clear diagnostic failure messages around external ${info.label} calls in ${node.name} (${node.filePath}).`,
      source: "static"
    });
  }
  const outboundTargetsByNode = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    if (edge.diffStatus === "removed") continue;
    const set = outboundTargetsByNode.get(edge.source) ?? /* @__PURE__ */ new Set();
    set.add(edge.target);
    outboundTargetsByNode.set(edge.source, set);
  }
  const complexityCandidates = nodes.filter((node) => node.kind !== "external" && node.diffStatus !== "removed").map((node) => {
    const fanOut = outboundTargetsByNode.get(node.id)?.size ?? 0;
    const lineSpan = node.endLine - node.startLine + 1;
    const score = fanOut * 80 + node.methods.length * 25 + lineSpan;
    return { node, fanOut, lineSpan, score };
  }).filter(
    ({ fanOut, node, lineSpan }) => fanOut >= 7 || node.methods.length >= 15 || lineSpan >= 750
  ).sort((a, b) => b.score - a.score).slice(0, 2);
  for (const { node, fanOut, lineSpan } of complexityCandidates) {
    attachImprovement({
      id: `imp:complexity:${node.name}`,
      title: t("fallback.improvements.complexity.title", { name: node.name }),
      severity: fanOut >= 8 || lineSpan >= 950 ? "high" : "medium",
      category: "god_component",
      whatToChange: t("fallback.improvements.complexity.whatToChange", {
        name: node.name,
        stats: [
          t("fallback.improvements.complexity.lines", { count: lineSpan }),
          t("fallback.improvements.complexity.methods", { count: node.methods.length }),
          t("fallback.improvements.complexity.dependencies", { count: fanOut })
        ].join(", ")
      }),
      whyItMatters: t("fallback.improvements.complexity.whyItMatters"),
      affectedNodeIds: [node.id],
      affectedStageIds: [],
      affectedFiles: [node.filePath],
      suggestedPrompt: `Refactor ${node.name} in ${node.filePath} by extracting cohesive helper/collaborator modules so each unit has a single clear responsibility while keeping public behavior unchanged.`,
      source: "static"
    });
  }
  const hasAnyTestFiles = allFilePaths.some(
    (p) => /(?:test|spec)\.[A-Za-z0-9]+$/i.test(p) || p.toLowerCase().includes("test")
  );
  const changedCoreNodes = nodes.filter(
    (n) => (n.diffStatus === "added" || n.diffStatus === "modified") && (n.layer === "application" || n.layer === "domain" || n.layer === "api") && !/test|spec/i.test(n.filePath)
  );
  if (changedCoreNodes.length > 0 && !hasAnyTestFiles) {
    const topChanged = changedCoreNodes.slice(0, 3);
    attachImprovement({
      id: "imp:tests:changed-flow",
      title: t("fallback.improvements.tests.title", { names: topChanged.map((n) => n.name).join(", ") }),
      severity: "opportunity",
      category: "missing_tests",
      whatToChange: t("fallback.improvements.tests.whatToChange", {
        names: topChanged.map((n) => n.name).join(", ")
      }),
      whyItMatters: t("fallback.improvements.tests.whyItMatters"),
      affectedNodeIds: topChanged.map((n) => n.id),
      affectedStageIds: [],
      affectedFiles: Array.from(new Set(topChanged.map((n) => n.filePath))),
      suggestedPrompt: `Add focused automated behavioral tests covering ${topChanged.map((n) => `${n.name} (${n.filePath})`).join(", ")}, including happy path and failure edge cases.`,
      source: "static"
    });
  }
  return recommendations;
}
var init_improvements = __esm({
  "src/core/improvements.ts"() {
    "use strict";
    init_i18n();
  }
});

// src/core/map-layers.ts
import fs13 from "node:fs";
import path18 from "node:path";
function pushAnnotation(map, targetId, item) {
  if (!targetId) return;
  const list = map[targetId] ?? [];
  list.push(item);
  map[targetId] = list;
}
function layerKey(kind, level, scopeId) {
  return `${kind}:L${level}:${scopeId}`;
}
function anchorIdsOf(nodeAnnotations, edgeOverlays = []) {
  const ids = new Set(Object.keys(nodeAnnotations));
  for (const e of edgeOverlays) {
    ids.add(e.sourceId);
    ids.add(e.targetId);
  }
  return Array.from(ids);
}
function countDistinctItems(nodeAnnotations, regionOverlays = []) {
  const ids = /* @__PURE__ */ new Set();
  for (const list of Object.values(nodeAnnotations)) {
    for (const item of list) ids.add(item.linkedId ?? item.id);
  }
  for (const region of regionOverlays) {
    for (const item of region.items) ids.add(item.id);
  }
  return ids.size;
}
function isFlowChanged(sc) {
  return sc.diffStatus !== "unchanged" || sc.changedStepsCount > 0;
}
function changeStateOf(status) {
  return status === "added" ? "added" : status === "removed" ? "removed" : "modified";
}
function changeBadgeOf(status) {
  return status === "added" ? "+ ADDED" : status === "removed" ? "\u2212 REMOVED" : "~ MODIFIED";
}
function resolvePlanStatus(snapshot) {
  const run = snapshot.activeAgentRun;
  const isMerged = snapshot.target.prMetadata?.state === "MERGED" || snapshot.target.prMetadata?.state === "COMPLETED";
  const state = run?.status === "running" ? "in_progress" : run?.status === "succeeded" && run.prUrl ? isMerged ? "merged" : "pr_open" : "planned";
  const badge = state === "in_progress" ? "\u25CF IN PROGRESS" : state === "pr_open" ? `PR #${run?.prNumber ?? ""} OPEN`.trim() : state === "merged" ? "\u2713 MERGED" : "PLANNED";
  return { state, badge };
}
function pinTouchesStep(pin, st) {
  return pin.targetId === st.id || pin.targetId === st.nodeId || st.collaboratorNodeIds.includes(pin.targetId) || pin.filePath !== void 0 && pin.filePath === st.filePath;
}
function planAnnotation(snapshot, status, id, headline, linkedId) {
  const run = snapshot.activeAgentRun;
  return {
    id,
    state: status.state,
    badge: status.badge,
    headline,
    rationale: run?.step,
    prUrl: run?.prUrl,
    prNumber: run?.prNumber,
    linkedId
  };
}
function produceChangeLayer(snapshot) {
  const nodeAnnotations = {};
  const edgeOverlays = [];
  const scenarios = snapshot.scenarios ?? [];
  for (const sc of scenarios) {
    if (!isFlowChanged(sc)) continue;
    const state = changeStateOf(sc.diffStatus === "unchanged" ? "modified" : sc.diffStatus);
    pushAnnotation(nodeAnnotations, sc.id, {
      id: `chg-flow:${sc.id}`,
      state,
      badge: state === "added" ? "+ NEW" : state === "removed" ? "\u2212 REMOVED" : `~ ${sc.changedStepsCount || 1} CHANGED`,
      headline: sc.behavioralDiffSummary || sc.diffSummary || `Updated ${sc.changedStepsCount || 1} step${sc.changedStepsCount === 1 ? "" : "s"} in this flow`,
      rationale: sc.changeRationale,
      linkedId: sc.id
    });
  }
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  for (const sc of scenarios) {
    if (sc.parentFlowId || !isFlowChanged(sc)) continue;
    for (const dstId of sc.continuesInto ?? []) {
      const dst = byId.get(dstId);
      if (dst && isFlowChanged(dst)) {
        edgeOverlays.push({
          id: `chg-journey:${sc.id}->${dstId}`,
          sourceId: sc.id,
          targetId: dstId,
          state: "modified"
        });
      }
    }
  }
  const changedFlowCount = Object.keys(nodeAnnotations).length;
  return {
    id: "layer-change",
    kind: "change",
    depthLevel: 0,
    scopeId: SYSTEM_SCOPE_ID,
    key: layerKey("change", 0, SYSTEM_SCOPE_ID),
    extent: { anchorIds: anchorIdsOf(nodeAnnotations, edgeOverlays) },
    title: snapshot.target.kind === "pr" && snapshot.target.prMetadata?.number ? `PR #${snapshot.target.prMetadata.number} Changes` : "Branch / Working Changes",
    subtitle: changedFlowCount > 0 ? `${changedFlowCount} flow${changedFlowCount === 1 ? "" : "s"} behave differently in this change` : "No flow behaves differently in this change",
    source: "builtin",
    defaultVisible: snapshot.target.kind === "pr" && changedFlowCount > 0,
    defaultOpacity: 1,
    style: {
      tint: "amber",
      borderStyle: "solid",
      badgeLabel: "DIFF"
    },
    count: changedFlowCount,
    nodeAnnotations,
    edgeOverlays,
    regionOverlays: []
  };
}
function producePlannedChangesLayer(snapshot) {
  const nodeAnnotations = {};
  const pins = snapshot.pinnedChanges ?? [];
  const run = snapshot.activeAgentRun;
  const status = resolvePlanStatus(snapshot);
  const scenarios = snapshot.scenarios ?? [];
  const unanchored = [];
  for (const pin of pins) {
    let matchedAny = false;
    for (const sc of scenarios) {
      if (pin.targetId === sc.id) {
        pushAnnotation(
          nodeAnnotations,
          sc.id,
          planAnnotation(snapshot, status, `plan:${pin.id}:${sc.id}`, pin.instruction, pin.id)
        );
        matchedAny = true;
        continue;
      }
      const step = sc.steps.find((st) => pinTouchesStep(pin, st));
      if (step) {
        pushAnnotation(
          nodeAnnotations,
          sc.id,
          planAnnotation(
            snapshot,
            status,
            `plan-rollup:${pin.id}:${sc.id}`,
            `${step.title}: ${pin.instruction}`,
            pin.id
          )
        );
        matchedAny = true;
      }
    }
    if (!matchedAny) {
      unanchored.push({
        id: pin.id,
        title: pin.targetLabel,
        subtitle: pin.instruction,
        filePath: pin.filePath
      });
    }
  }
  if (pins.length === 0 && run && scenarios.length > 0) {
    const targetFlow = scenarios.find((s) => s.diffStatus !== "unchanged");
    if (targetFlow) {
      pushAnnotation(
        nodeAnnotations,
        targetFlow.id,
        planAnnotation(
          snapshot,
          status,
          `plan-run:${run.runId}`,
          run.step || "Agent change proposal",
          run.runId
        )
      );
    } else {
      unanchored.push({ id: run.runId, title: "Agent run", subtitle: run.step });
    }
  }
  const regionOverlays = unanchored.length > 0 ? [
    {
      id: "region-planned-unanchored",
      title: `Planned outside any flow (${unanchored.length})`,
      subtitle: "Proposals whose target is not part of a detected flow",
      state: status.state,
      items: unanchored
    }
  ] : [];
  const count = countDistinctItems(nodeAnnotations, regionOverlays);
  return {
    id: "layer-planned",
    kind: "planned",
    depthLevel: 0,
    scopeId: SYSTEM_SCOPE_ID,
    key: layerKey("planned", 0, SYSTEM_SCOPE_ID),
    extent: { anchorIds: anchorIdsOf(nodeAnnotations) },
    title: "Planned Changes",
    subtitle: "Pending proposals & autonomous agent runs anchored directly to the flows they touch",
    source: "builtin",
    defaultVisible: count > 0,
    defaultOpacity: 1,
    style: {
      tint: "indigo",
      borderStyle: "dashed",
      badgeLabel: status.badge
    },
    count,
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays
  };
}
function produceImprovementsLayer(snapshot) {
  const nodeAnnotations = {};
  const improvements = snapshot.improvements ?? [];
  const impById = new Map(improvements.map((i) => [i.id, i]));
  const anchoredIds = /* @__PURE__ */ new Set();
  for (const sc of snapshot.scenarios ?? []) {
    for (const impId of sc.improvementIds) {
      const imp = impById.get(impId);
      if (!imp) continue;
      anchoredIds.add(imp.id);
      pushAnnotation(nodeAnnotations, sc.id, {
        id: `imp:${imp.id}:${sc.id}`,
        state: "hotspot",
        badge: `\u2726 ${imp.severity.toUpperCase()}`,
        headline: imp.title,
        rationale: imp.whyItMatters,
        severity: imp.severity,
        linkedId: imp.id
      });
    }
  }
  const outsideFlows = improvements.filter((i) => !anchoredIds.has(i.id));
  const regionOverlays = outsideFlows.length > 0 ? [
    {
      id: "region-improvements-outside-flows",
      title: `Hotspots outside any flow (${outsideFlows.length})`,
      subtitle: "Suggestions for code no detected flow reaches",
      state: "hotspot",
      items: outsideFlows.map((imp) => ({
        id: imp.id,
        title: imp.title,
        subtitle: imp.whyItMatters,
        filePath: imp.affectedFiles[0]
      }))
    }
  ] : [];
  return {
    id: "layer-improvements",
    kind: "improvements",
    depthLevel: 0,
    scopeId: SYSTEM_SCOPE_ID,
    key: layerKey("improvements", 0, SYSTEM_SCOPE_ID),
    extent: { anchorIds: anchorIdsOf(nodeAnnotations) },
    title: "Improvements",
    subtitle: "Architectural hotspot suggestions placed at their exact flow & step",
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: "violet",
      borderStyle: "solid",
      badgeLabel: "INSIGHT"
    },
    count: countDistinctItems(nodeAnnotations, regionOverlays),
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays
  };
}
function produceJourneysLayer(snapshot) {
  const edgeOverlays = [];
  const byTarget = /* @__PURE__ */ new Map();
  for (const sc of snapshot.scenarios ?? []) {
    if (sc.parentFlowId) continue;
    for (const dstId of sc.continuesInto ?? []) {
      if (dstId === sc.id) continue;
      const list = byTarget.get(dstId) ?? [];
      if (!list.includes(sc.id)) {
        list.push(sc.id);
      }
      byTarget.set(dstId, list);
    }
  }
  for (const [dstId, sources] of byTarget.entries()) {
    for (const srcId of sources) {
      edgeOverlays.push({
        id: `jrn:${srcId}->${dstId}`,
        sourceId: srcId,
        targetId: dstId,
        state: "journey",
        label: sources.length > 1 ? `${sources.length} flows \u2192` : "continues in \u2192",
        count: sources.length
      });
    }
  }
  return {
    id: "layer-journeys",
    kind: "journeys",
    depthLevel: 0,
    scopeId: "system",
    title: "Journey Links",
    subtitle: "Cross-flow continuation routes bundling how entry flows hand off downstream",
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 0.9,
    style: {
      tint: "sky",
      borderStyle: "dashed",
      badgeLabel: "JOURNEY"
    },
    count: edgeOverlays.length,
    nodeAnnotations: {},
    edgeOverlays,
    regionOverlays: []
  };
}
function produceExternalServicesLayer(snapshot) {
  const nodeAnnotations = {};
  const uniqueServices = /* @__PURE__ */ new Set();
  for (const sc of snapshot.scenarios ?? []) {
    if (sc.externalDependencies.length > 0) {
      for (const d of sc.externalDependencies) {
        uniqueServices.add(`${d.kind}:${d.label}`);
      }
      pushAnnotation(nodeAnnotations, sc.id, {
        id: `ext:${sc.id}`,
        state: "external",
        headline: sc.externalDependencies.map((d) => d.label).join(" \xB7 "),
        tags: sc.externalDependencies.map((d) => ({
          id: `${d.kind}-${d.label}`,
          label: d.label,
          kind: d.kind
        }))
      });
    }
  }
  return {
    id: "layer-external-services",
    kind: "external-services",
    depthLevel: 0,
    scopeId: "system",
    title: "External Services",
    subtitle: "Databases, queues, cloud APIs, and Git forges touched by each flow",
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: "teal",
      borderStyle: "solid",
      badgeLabel: "I/O"
    },
    count: uniqueServices.size,
    nodeAnnotations,
    edgeOverlays: [],
    regionOverlays: []
  };
}
function produceCoverageLayer(snapshot) {
  const cov = snapshot.flowCoverage;
  const unreached = cov?.unreachedModules ?? [];
  return {
    id: "layer-coverage",
    kind: "coverage",
    depthLevel: 0,
    scopeId: "system",
    title: "Coverage & Dead Code",
    subtitle: unreached.length > 0 ? `${cov?.coveredCount ?? 0}/${cov?.totalNonTrivialModules ?? 0} modules covered \xB7 ${unreached.length} possibly dead` : `100% coverage \xB7 All ${cov?.totalNonTrivialModules ?? 0} modules reached by flows`,
    source: "builtin",
    defaultVisible: false,
    defaultOpacity: 1,
    style: {
      tint: unreached.length > 0 ? "rose" : "emerald",
      borderStyle: "dashed",
      badgeLabel: unreached.length > 0 ? "DEAD CODE?" : "100%"
    },
    count: unreached.length,
    nodeAnnotations: {},
    edgeOverlays: [],
    regionOverlays: [
      {
        id: "region-possibly-dead-code",
        title: unreached.length > 0 ? `Possibly dead code (${unreached.length})` : "Possibly dead code (0)",
        subtitle: unreached.length > 0 ? `${cov?.coveredCount ?? 0} of ${cov?.totalNonTrivialModules ?? 0} modules reached across ${cov?.synthesizedFlowCount ?? 0} flows` : `All ${cov?.totalNonTrivialModules ?? 0} non-trivial modules are reached across ${cov?.synthesizedFlowCount ?? 0} flows`,
        state: "unreached",
        items: unreached.map((u) => ({
          id: u.nodeId,
          title: u.displayName,
          subtitle: `${u.filePath} \xB7 ${u.layer}`,
          evidence: u.evidence,
          filePath: u.filePath,
          diffStatus: u.diffStatus
        }))
      }
    ]
  };
}
function loadUserFileLayers(repoPath) {
  const layersDir = path18.join(repoPath, ".molecode", "layers");
  if (!fs13.existsSync(layersDir)) {
    return [];
  }
  const loaded = [];
  try {
    const entries = fs13.readdirSync(layersDir).filter((f) => f.toLowerCase().endsWith(".json")).sort();
    for (const file of entries) {
      try {
        const raw = JSON.parse(
          fs13.readFileSync(path18.join(layersDir, file), "utf8")
        );
        if (!raw || typeof raw !== "object" || typeof raw.title !== "string") {
          continue;
        }
        const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `file-layer-${file.replace(/\.json$/i, "")}`;
        const tint = raw.style?.tint && [
          "amber",
          "emerald",
          "violet",
          "sky",
          "indigo",
          "rose",
          "teal",
          "slate"
        ].includes(raw.style.tint) ? raw.style.tint : "indigo";
        const nodeAnnotations = raw.nodeAnnotations && typeof raw.nodeAnnotations === "object" ? raw.nodeAnnotations : {};
        const edgeOverlays = Array.isArray(raw.edgeOverlays) ? raw.edgeOverlays : [];
        const regionOverlays = Array.isArray(raw.regionOverlays) ? raw.regionOverlays : [];
        const proposedNodes = Array.isArray(raw.proposedNodes) ? raw.proposedNodes : void 0;
        const count = typeof raw.count === "number" ? raw.count : Object.keys(nodeAnnotations).length + edgeOverlays.length + (proposedNodes?.length ?? 0);
        loaded.push({
          id,
          kind: typeof raw.kind === "string" ? raw.kind : "proposed-design",
          depthLevel: typeof raw.depthLevel === "number" && [0, 1, 2, 3].includes(raw.depthLevel) ? raw.depthLevel : 0,
          scopeId: typeof raw.scopeId === "string" ? raw.scopeId : "system",
          title: raw.title,
          subtitle: typeof raw.subtitle === "string" ? raw.subtitle : `Custom layer from .molecode/layers/${file}`,
          source: "file",
          defaultVisible: Boolean(raw.defaultVisible ?? true),
          defaultOpacity: typeof raw.defaultOpacity === "number" ? raw.defaultOpacity : 1,
          style: {
            tint,
            borderStyle: raw.style?.borderStyle === "solid" ? "solid" : "dashed",
            badgeLabel: raw.style?.badgeLabel ?? "CUSTOM"
          },
          count,
          nodeAnnotations,
          edgeOverlays,
          regionOverlays,
          proposedNodes
        });
      } catch {
      }
    }
  } catch {
  }
  return loaded;
}
function produceAllMapLayers(snapshot) {
  const layers = [];
  for (const prod of BUILTIN_PRODUCERS) {
    const built = prod(snapshot);
    if (built) layers.push(built);
  }
  for (const custom of customProducers) {
    const built = custom(snapshot);
    if (built) layers.push(built);
  }
  if (snapshot.target?.repoPath) {
    layers.push(...loadUserFileLayers(snapshot.target.repoPath));
  }
  for (const layer of layers) {
    const level = layer.depthLevel ?? 0;
    const scopeId = layer.scopeId ?? SYSTEM_SCOPE_ID;
    layer.key ??= layerKey(layer.kind, level, scopeId);
    layer.extent ??= { anchorIds: anchorIdsOf(layer.nodeAnnotations, layer.edgeOverlays) };
  }
  return layers;
}
function buildScopedLayer(spec) {
  const edgeOverlays = spec.edgeOverlays ?? [];
  const regionOverlays = spec.regionOverlays ?? [];
  const count = spec.count ?? countDistinctItems(spec.nodeAnnotations, regionOverlays);
  if (count === 0) return null;
  return {
    id: `layer-${spec.kind}:L${spec.level}:${spec.scopeId}`,
    kind: spec.kind,
    depthLevel: spec.level,
    scopeId: spec.scopeId,
    key: layerKey(spec.kind, spec.level, spec.scopeId),
    extent: {
      anchorIds: anchorIdsOf(spec.nodeAnnotations, edgeOverlays),
      ...spec.file ? { file: spec.file } : {}
    },
    title: spec.title,
    subtitle: spec.subtitle,
    source: "builtin",
    defaultVisible: spec.defaultVisible,
    defaultOpacity: 1,
    style: spec.style,
    count,
    nodeAnnotations: spec.nodeAnnotations,
    edgeOverlays,
    regionOverlays
  };
}
function plural2(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
function produceFlowLevelLayers(snapshot, flow) {
  const layers = [];
  const isPr = snapshot.target.kind === "pr";
  const changeNodes = {};
  for (const st of flow.steps) {
    if (st.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, st.id, {
      id: `chg-l1:${st.id}`,
      state: changeStateOf(st.diffStatus),
      badge: changeBadgeOf(st.diffStatus),
      headline: st.behavioralChange || st.diffSummary || `Updated ${st.title}`,
      rationale: st.changeRationale,
      linkedId: st.id
    });
  }
  const stepIdByNodeId = new Map(flow.steps.map((st) => [st.nodeId, st.id]));
  const changeEdgeByPair = /* @__PURE__ */ new Map();
  for (const e of snapshot.edges) {
    if (e.diffStatus === "unchanged") continue;
    if (e.kind !== "calls" && e.kind !== "layer_bypass") continue;
    const sourceStepId = stepIdByNodeId.get(e.source);
    const targetStepId = stepIdByNodeId.get(e.target);
    if (!sourceStepId || !targetStepId || sourceStepId === targetStepId) continue;
    const pairKey = `${sourceStepId}->${targetStepId}`;
    const existing = changeEdgeByPair.get(pairKey);
    if (existing) {
      if (e.kind === "layer_bypass") existing.label = "bypass";
      continue;
    }
    changeEdgeByPair.set(pairKey, {
      id: `chg-l1-edge:${pairKey}`,
      sourceId: sourceStepId,
      targetId: targetStepId,
      state: changeStateOf(e.diffStatus),
      label: e.kind === "layer_bypass" ? "bypass" : void 0
    });
  }
  const changeEdges = Array.from(changeEdgeByPair.values());
  const changedSteps = Object.keys(changeNodes).length;
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 1,
      scopeId: flow.id,
      title: `Changes in ${flow.title}`,
      subtitle: changeEdges.length > 0 ? `${plural2(changedSteps, "changed step")} \xB7 ${plural2(changeEdges.length, "changed call")}` : plural2(changedSteps, "changed step"),
      defaultVisible: isPr,
      style: CHANGE_STYLE,
      nodeAnnotations: changeNodes,
      edgeOverlays: changeEdges,
      count: changedSteps + changeEdges.length
    })
  );
  const status = resolvePlanStatus(snapshot);
  const plannedNodes = {};
  const wholeFlowPins = [];
  for (const pin of snapshot.pinnedChanges ?? []) {
    if (pin.targetId === flow.id) {
      wholeFlowPins.push({ id: pin.id, title: pin.targetLabel, subtitle: pin.instruction });
      continue;
    }
    for (const st of flow.steps) {
      if (!pinTouchesStep(pin, st)) continue;
      pushAnnotation(
        plannedNodes,
        st.id,
        planAnnotation(snapshot, status, `plan-l1:${pin.id}:${st.id}`, pin.instruction, pin.id)
      );
    }
  }
  layers.push(
    buildScopedLayer({
      kind: "planned",
      level: 1,
      scopeId: flow.id,
      title: `Planned in ${flow.title}`,
      subtitle: "Pending proposals inside this journey",
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes,
      regionOverlays: wholeFlowPins.length > 0 ? [
        {
          id: `region-planned-flow:${flow.id}`,
          title: "Planned for this whole journey",
          subtitle: flow.title,
          state: status.state,
          items: wholeFlowPins
        }
      ] : []
    })
  );
  const impById = new Map((snapshot.improvements ?? []).map((imp) => [imp.id, imp]));
  const impNodes = {};
  for (const st of flow.steps) {
    for (const iid of st.improvementIds) {
      const imp = impById.get(iid);
      if (!imp) continue;
      pushAnnotation(impNodes, st.id, {
        id: `imp-l1:${imp.id}:${st.id}`,
        state: "hotspot",
        badge: `\u2726 ${imp.severity.toUpperCase()}`,
        headline: imp.title,
        rationale: imp.whyItMatters,
        severity: imp.severity,
        linkedId: imp.id
      });
    }
  }
  layers.push(
    buildScopedLayer({
      kind: "improvements",
      level: 1,
      scopeId: flow.id,
      title: `Improvements in ${flow.title}`,
      subtitle: "Hotspot suggestions inside this journey",
      defaultVisible: false,
      style: IMPROVEMENT_STYLE,
      nodeAnnotations: impNodes
    })
  );
  const extNodes = {};
  for (const st of flow.steps) {
    if (st.externalDependencies.length === 0) continue;
    pushAnnotation(extNodes, st.id, {
      id: `ext-l1:${st.id}`,
      state: "external",
      headline: st.externalDependencies.map((d) => d.label).join(" \xB7 "),
      linkedId: st.id,
      tags: st.externalDependencies.map((d) => ({
        id: `${d.kind}-${d.label}`,
        label: d.label,
        kind: d.kind
      }))
    });
  }
  layers.push(
    buildScopedLayer({
      kind: "external-services",
      level: 1,
      scopeId: flow.id,
      title: `External I/O in ${flow.title}`,
      subtitle: "External dependencies touched by steps in this journey",
      defaultVisible: false,
      style: { tint: "teal", borderStyle: "solid", badgeLabel: "I/O" },
      nodeAnnotations: extNodes
    })
  );
  return layers.filter((l) => l !== null);
}
function produceDesignLevelLayers(snapshot, step) {
  const layers = [];
  const changeNodes = {};
  for (const d of step.decisions) {
    if (d.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, d.id, {
      id: `chg-l2:${d.id}`,
      state: changeStateOf(d.diffStatus),
      badge: changeBadgeOf(d.diffStatus),
      headline: d.plainLanguage,
      rationale: step.changeRationale,
      linkedId: d.id
    });
  }
  for (const c of step.contracts) {
    const changedFields = c.fields.filter((f) => f.diffStatus !== "unchanged");
    if (c.diffStatus === "unchanged" && changedFields.length === 0) continue;
    pushAnnotation(changeNodes, c.id, {
      id: `chg-l2:${c.id}`,
      state: changeStateOf(c.diffStatus === "unchanged" ? "modified" : c.diffStatus),
      badge: changeBadgeOf(c.diffStatus === "unchanged" ? "modified" : c.diffStatus),
      headline: changedFields.length > 0 ? `${c.displayName}: ${changedFields.slice(0, 4).map((f) => `${f.diffStatus === "removed" ? "\u2212" : f.diffStatus === "added" ? "+" : "~"} ${f.name}`).join(", ")}` : `${c.displayName} ${c.diffStatus}`,
      rationale: step.changeRationale,
      linkedId: c.id
    });
  }
  const rules = step.decisions.filter((d) => d.diffStatus !== "unchanged").length;
  const contracts = Object.keys(changeNodes).length - rules;
  const parts = [
    ...rules > 0 ? [plural2(rules, "rule") + " changed"] : [],
    ...contracts > 0 ? [plural2(contracts, "contract") + " changed"] : []
  ];
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 2,
      scopeId: step.id,
      title: `Design changes \xB7 ${step.title}`,
      subtitle: parts.join(" \xB7 "),
      defaultVisible: snapshot.target.kind === "pr",
      style: { tint: "amber", borderStyle: "solid", badgeLabel: "DESIGN DIFF" },
      nodeAnnotations: changeNodes
    })
  );
  const status = resolvePlanStatus(snapshot);
  const designIds = /* @__PURE__ */ new Set([...step.decisions.map((d) => d.id), ...step.contracts.map((c) => c.id)]);
  const plannedNodes = {};
  for (const pin of snapshot.pinnedChanges ?? []) {
    if (!designIds.has(pin.targetId)) continue;
    pushAnnotation(
      plannedNodes,
      pin.targetId,
      planAnnotation(snapshot, status, `plan-l2:${pin.id}`, pin.instruction, pin.id)
    );
  }
  layers.push(
    buildScopedLayer({
      kind: "planned",
      level: 2,
      scopeId: step.id,
      title: `Planned design changes \xB7 ${step.title}`,
      subtitle: "Proposals targeting this step's rules or contracts",
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes
    })
  );
  const impById = new Map((snapshot.improvements ?? []).map((imp) => [imp.id, imp]));
  const designHotspots = step.improvementIds.map((id) => impById.get(id)).filter((imp) => imp !== void 0);
  layers.push(
    buildScopedLayer({
      kind: "improvements",
      level: 2,
      scopeId: step.id,
      title: `Design improvements \xB7 ${step.title}`,
      subtitle: "Hotspot suggestions about how this step is built",
      defaultVisible: false,
      style: IMPROVEMENT_STYLE,
      nodeAnnotations: {},
      regionOverlays: designHotspots.length > 0 ? [
        {
          id: `region-improvements-design:${step.id}`,
          title: `Design hotspots (${designHotspots.length})`,
          subtitle: step.title,
          state: "hotspot",
          items: designHotspots.map((imp) => ({
            id: imp.id,
            title: imp.title,
            subtitle: imp.whyItMatters,
            evidence: imp.whatToChange,
            filePath: step.filePath
          }))
        }
      ] : []
    })
  );
  return layers.filter((l) => l !== null);
}
function produceCodeLevelLayers(snapshot, step) {
  const layers = [];
  const node = snapshot.nodes.find((n) => n.id === step.nodeId);
  const file = { path: step.filePath, startLine: step.startLine, endLine: step.endLine };
  const methodsInSpan = (node?.methods ?? []).filter(
    (m) => m.endLine >= step.startLine && m.startLine <= step.endLine
  );
  const changeNodes = {};
  for (const m of methodsInSpan) {
    if (m.diffStatus === "unchanged") continue;
    pushAnnotation(changeNodes, m.id, {
      id: `chg-l3:${m.id}`,
      state: changeStateOf(m.diffStatus),
      badge: changeBadgeOf(m.diffStatus),
      headline: `${m.name} \xB7 lines ${m.startLine}-${m.endLine}`,
      rationale: step.changeRationale,
      linkedId: m.id
    });
  }
  if (Object.keys(changeNodes).length === 0 && step.diffStatus !== "unchanged" && step.diffHunk) {
    const codeAnchorId = `${step.id}:code`;
    pushAnnotation(changeNodes, codeAnchorId, {
      id: `chg-l3:${codeAnchorId}`,
      state: changeStateOf(step.diffStatus),
      badge: changeBadgeOf(step.diffStatus),
      headline: `${step.title} \xB7 lines ${step.startLine}-${step.endLine}`,
      rationale: step.changeRationale,
      linkedId: codeAnchorId
    });
  }
  const changedMethods = Object.keys(changeNodes).length;
  layers.push(
    buildScopedLayer({
      kind: "change",
      level: 3,
      scopeId: step.id,
      title: `Code changes \xB7 ${step.title}`,
      subtitle: `${plural2(changedMethods, "changed block")} in ${step.filePath}`,
      defaultVisible: snapshot.target.kind === "pr",
      style: { tint: "amber", borderStyle: "solid", badgeLabel: "CODE DIFF" },
      nodeAnnotations: changeNodes,
      file
    })
  );
  const status = resolvePlanStatus(snapshot);
  const plannedNodes = {};
  for (const pin of snapshot.pinnedChanges ?? []) {
    const byMethodId = methodsInSpan.find((m) => m.id === pin.targetId);
    const byLine = pin.filePath === step.filePath && pin.line !== void 0 ? methodsInSpan.find((m) => pin.line >= m.startLine && pin.line <= m.endLine) : void 0;
    const method = byMethodId ?? byLine;
    if (!method) continue;
    pushAnnotation(
      plannedNodes,
      method.id,
      planAnnotation(snapshot, status, `plan-l3:${pin.id}`, pin.instruction, pin.id)
    );
  }
  layers.push(
    buildScopedLayer({
      kind: "planned",
      level: 3,
      scopeId: step.id,
      title: `Planned code changes \xB7 ${step.title}`,
      subtitle: `Proposals targeting lines in ${step.filePath}`,
      defaultVisible: true,
      style: { tint: "indigo", borderStyle: "dashed", badgeLabel: status.badge },
      nodeAnnotations: plannedNodes,
      file
    })
  );
  return layers.filter((l) => l !== null);
}
function findStep(snapshot, stepId) {
  for (const sc of snapshot.scenarios ?? []) {
    const st = sc.steps.find((s) => s.id === stepId);
    if (st) return st;
  }
  return void 0;
}
function produceScopedLayers(snapshot, level, scopeId) {
  if (level === 0) {
    return scopeId === SYSTEM_SCOPE_ID ? produceAllMapLayers(snapshot).filter((l) => (l.depthLevel ?? 0) === 0) : [];
  }
  if (level === 1) {
    const flow = (snapshot.scenarios ?? []).find((s) => s.id === scopeId);
    return flow ? produceFlowLevelLayers(snapshot, flow) : [];
  }
  const step = findStep(snapshot, scopeId);
  if (!step) return [];
  return level === 2 ? produceDesignLevelLayers(snapshot, step) : produceCodeLevelLayers(snapshot, step);
}
function produceScopedFlowLayers(snapshot, flowId) {
  const flow = (snapshot.scenarios ?? []).find((s) => s.id === flowId);
  if (!flow) return [];
  const layers = produceFlowLevelLayers(snapshot, flow);
  for (const st of flow.steps) {
    layers.push(...produceDesignLevelLayers(snapshot, st));
    layers.push(...produceCodeLevelLayers(snapshot, st));
  }
  return layers;
}
function architectureLayerKey(kind, layerId) {
  return `${kind}:layer:${layerId}`;
}
function normalizeFilePath(p) {
  return p.replace(/\\/g, "/");
}
function collectArchitectureOverlayItems(snapshot) {
  const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const fileOfNode = (nodeId) => {
    const node = nodeById.get(nodeId) ?? nodeById.get(nodeId.split("#")[0]);
    return node && node.kind !== "external" && node.filePath ? normalizeFilePath(node.filePath) : void 0;
  };
  const filesOfNodes = (ids) => {
    const files = /* @__PURE__ */ new Set();
    for (const id of ids) {
      const f = fileOfNode(id);
      if (f) files.add(f);
    }
    return Array.from(files);
  };
  const change = [];
  const changedByFile = /* @__PURE__ */ new Map();
  for (const node of snapshot.nodes) {
    if (node.kind === "external" || node.diffStatus === "unchanged" || !node.filePath) continue;
    const file = normalizeFilePath(node.filePath);
    if (!changedByFile.has(file)) changedByFile.set(file, node);
  }
  for (const [file, node] of changedByFile) {
    const name = node.displayName || node.name;
    change.push({
      id: file,
      files: [file],
      annotation: {
        state: changeStateOf(node.diffStatus),
        badge: changeBadgeOf(node.diffStatus),
        headline: node.diffSummary || `${name} was ${node.diffStatus === "added" ? "added" : node.diffStatus === "removed" ? "removed" : "changed"}`,
        rationale: node.changeRationale,
        linkedId: file
      }
    });
  }
  const status = resolvePlanStatus(snapshot);
  const improvements = snapshot.improvements ?? [];
  const impById = new Map(improvements.map((i) => [i.id, i]));
  const filesOfImprovement = (impId) => {
    const imp = impById.get(impId);
    if (!imp) return [];
    return Array.from(/* @__PURE__ */ new Set([...filesOfNodes(imp.affectedNodeIds), ...imp.affectedFiles.map(normalizeFilePath)]));
  };
  const pinFiles = (pin) => {
    const files = /* @__PURE__ */ new Set();
    if (pin.filePath) files.add(normalizeFilePath(pin.filePath));
    filesOfNodes([pin.targetId]).forEach((f) => files.add(f));
    const edge = snapshot.edges.find((e) => e.id === pin.targetId);
    if (edge) filesOfNodes([edge.source, edge.target]).forEach((f) => files.add(f));
    const stage = snapshot.mainFlow.stages.find((s) => s.id === pin.targetId);
    if (stage) filesOfNodes(stage.nodeIds).forEach((f) => files.add(f));
    for (const sc of snapshot.scenarios ?? []) {
      if (sc.id === pin.targetId) filesOfNodes(sc.steps.map((st) => st.nodeId)).forEach((f) => files.add(f));
      const step = sc.steps.find((st) => st.id === pin.targetId);
      if (step) filesOfNodes([step.nodeId]).forEach((f) => files.add(f));
    }
    filesOfImprovement(pin.targetId).forEach((f) => files.add(f));
    const layer = findArchitectureLayer(snapshot.architecture, pin.targetId);
    if (layer) filesInLayer(layer).forEach((f) => files.add(f));
    return Array.from(files);
  };
  const planned = (snapshot.pinnedChanges ?? []).map((pin) => {
    const { id: _id, ...annotation } = planAnnotation(snapshot, status, pin.id, pin.instruction, pin.id);
    return { id: pin.id, files: pinFiles(pin), annotation };
  });
  const improvementItems = improvements.map((imp) => ({
    id: imp.id,
    files: filesOfImprovement(imp.id),
    annotation: {
      state: "hotspot",
      badge: `\u2726 ${imp.severity.toUpperCase()}`,
      headline: imp.title,
      rationale: imp.whyItMatters,
      severity: imp.severity,
      linkedId: imp.id
    }
  }));
  const coverage = (snapshot.flowCoverage?.unreachedModules ?? []).map((u) => ({
    id: u.nodeId,
    files: [normalizeFilePath(u.filePath)],
    annotation: {
      state: "unreached",
      badge: "DEAD CODE?",
      headline: `${u.displayName} is not reached by any flow`,
      rationale: u.evidence,
      linkedId: u.nodeId
    }
  }));
  return { change, planned, improvements: improvementItems, coverage };
}
function itemIdsTouching(items, files) {
  const out = {};
  for (const kind of ARCHITECTURE_OVERLAY_KINDS) {
    out[kind] = new Set(items[kind].filter((it) => it.files.some((f) => files.has(f))).map((it) => it.id));
  }
  return out;
}
function withArchitectureOverlayCounts(snapshot) {
  const model = snapshot.architecture;
  if (!model) return void 0;
  const items = collectArchitectureOverlayItems(snapshot);
  const annotate = (layer) => {
    const ids = itemIdsTouching(items, new Set(filesInLayer(layer)));
    const overlayCounts = {};
    for (const kind of ARCHITECTURE_OVERLAY_KINDS) overlayCounts[kind] = ids[kind].size;
    return { ...layer, children: layer.children.map(annotate), overlayCounts };
  };
  return {
    ...model,
    layers: model.layers.map(annotate),
    ...model.tooling ? { tooling: annotate(model.tooling) } : {}
  };
}
function architectureOverlayTitle(kind, scopeName) {
  switch (kind) {
    case "change":
      return `Changes in ${scopeName}`;
    case "planned":
      return `Planned in ${scopeName}`;
    case "improvements":
      return `Improvements in ${scopeName}`;
    default:
      return `Possibly dead code in ${scopeName}`;
  }
}
function architectureOverlaySubtitle(kind, count) {
  switch (kind) {
    case "change":
      return `${plural2(count, "changed module")} in this layer`;
    case "planned":
      return `${plural2(count, "pending proposal")} touching this layer`;
    case "improvements":
      return `${plural2(count, "hotspot")} in this layer`;
    default:
      return `${plural2(count, "module")} no flow reaches`;
  }
}
function produceArchitectureLayerOverlays(snapshot, layerId) {
  const model = snapshot.architecture;
  if (!model) return [];
  const isRoot = layerId === ARCHITECTURE_ROOT_ID;
  const layer = isRoot ? void 0 : findArchitectureLayer(model, layerId);
  if (!isRoot && !layer) return [];
  const anchors = isRoot ? model.layers.map((l) => ({ id: l.id, files: new Set(filesInLayer(l)) })) : layer.children.length > 0 ? layer.children.map((l) => ({ id: l.id, files: new Set(filesInLayer(l)) })) : layer.modules.map((f) => ({ id: f, files: /* @__PURE__ */ new Set([f]) }));
  const scopeName = layer?.name ?? snapshot.target.repoName;
  const items = collectArchitectureOverlayItems(snapshot);
  const status = resolvePlanStatus(snapshot);
  const anchorOfFile = /* @__PURE__ */ new Map();
  for (const a of anchors) for (const f of a.files) anchorOfFile.set(f, a.id);
  const overlays = [];
  for (const kind of ARCHITECTURE_OVERLAY_KINDS) {
    const nodeAnnotations = {};
    const itemIds = /* @__PURE__ */ new Set();
    for (const item of items[kind]) {
      for (const anchor of anchors) {
        if (!item.files.some((f) => anchor.files.has(f))) continue;
        itemIds.add(item.id);
        pushAnnotation(nodeAnnotations, anchor.id, { id: `${kind}-arch:${item.id}:${anchor.id}`, ...item.annotation });
      }
    }
    const edgeOverlays = [];
    if (kind === "change") {
      const fileOfNode = new Map(
        snapshot.nodes.filter((n) => n.filePath).map((n) => [n.id, normalizeFilePath(n.filePath)])
      );
      const pairs = /* @__PURE__ */ new Map();
      for (const e of snapshot.edges) {
        if (e.diffStatus === "unchanged" || e.kind === "external_io") continue;
        const from = anchorOfFile.get(fileOfNode.get(e.source) ?? "");
        const to = anchorOfFile.get(fileOfNode.get(e.target) ?? "");
        if (!from || !to || from === to) continue;
        const key = `${from}->${to}`;
        const existing = pairs.get(key);
        if (existing) {
          existing.count = (existing.count ?? 1) + 1;
        } else {
          pairs.set(key, {
            id: `chg-arch-edge:${layerId}:${key}`,
            sourceId: from,
            targetId: to,
            state: changeStateOf(e.diffStatus),
            count: 1
          });
        }
      }
      edgeOverlays.push(...pairs.values());
    }
    const count = itemIds.size;
    if (count === 0 && edgeOverlays.length === 0) continue;
    const style = kind === "planned" ? { ...ARCHITECTURE_OVERLAY_STYLES.planned, badgeLabel: status.badge } : ARCHITECTURE_OVERLAY_STYLES[kind];
    overlays.push({
      id: `layer-${kind}:layer:${layerId}`,
      kind,
      scopeId: layerId,
      architectureLayerId: layerId,
      key: architectureLayerKey(kind, layerId),
      extent: { anchorIds: anchorIdsOf(nodeAnnotations, edgeOverlays) },
      title: architectureOverlayTitle(kind, scopeName),
      subtitle: architectureOverlaySubtitle(kind, count),
      source: "builtin",
      defaultVisible: kind === "planned" || kind === "change" && snapshot.target.kind === "pr",
      defaultOpacity: 1,
      style,
      count,
      nodeAnnotations,
      edgeOverlays,
      regionOverlays: []
    });
  }
  return overlays;
}
var customProducers, SYSTEM_SCOPE_ID, BUILTIN_PRODUCERS, CHANGE_STYLE, IMPROVEMENT_STYLE, ARCHITECTURE_OVERLAY_KINDS, ARCHITECTURE_OVERLAY_STYLES;
var init_map_layers = __esm({
  "src/core/map-layers.ts"() {
    "use strict";
    init_architecture_model();
    customProducers = [];
    SYSTEM_SCOPE_ID = "system";
    BUILTIN_PRODUCERS = [
      produceChangeLayer,
      producePlannedChangesLayer,
      produceImprovementsLayer,
      produceJourneysLayer,
      produceExternalServicesLayer,
      produceCoverageLayer
    ];
    CHANGE_STYLE = { tint: "amber", borderStyle: "solid", badgeLabel: "DIFF" };
    IMPROVEMENT_STYLE = {
      tint: "violet",
      borderStyle: "solid",
      badgeLabel: "INSIGHT"
    };
    ARCHITECTURE_OVERLAY_KINDS = [
      "change",
      "planned",
      "improvements",
      "coverage"
    ];
    ARCHITECTURE_OVERLAY_STYLES = {
      change: CHANGE_STYLE,
      planned: { tint: "indigo", borderStyle: "dashed", badgeLabel: "PLANNED" },
      improvements: IMPROVEMENT_STYLE,
      coverage: { tint: "rose", borderStyle: "dashed", badgeLabel: "DEAD CODE?" }
    };
  }
});

// src/core/scenario-synthesizer.ts
import fs14 from "node:fs";
import path19 from "node:path";
function sanitizeHumanText(raw) {
  return raw.replace(/\.[A-Za-z0-9]{1,4}\b/g, "").replace(/[\\/]+/g, " ").replace(/::|#/g, " ").replace(/\(\)/g, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}
function toTitleCaseWords(raw) {
  return sanitizeHumanText(raw).split(/\s+/).filter(Boolean).map((word) => {
    const lower = word.toLowerCase();
    if (ACRONYMS3.has(lower)) {
      return lower.toUpperCase();
    }
    if (lower === "azdo") {
      return "Azure DevOps";
    }
    return word.charAt(0).toUpperCase() + word.slice(1);
  }).join(" ");
}
function getCleanNodeTitle(node) {
  const raw = node.displayName || formatArchitecturalTitle(node.name, node.kind, node.layer);
  if (raw.includes("(") && raw.includes(")")) {
    return raw.replace(/\(\)/g, "").replace(/\.[A-Za-z0-9]{1,4}\b/g, "").trim();
  }
  return sanitizeHumanText(raw) || toTitleCaseWords(node.name);
}
function keepProductNames(text, names) {
  const spellings = /* @__PURE__ */ new Map();
  for (const name of names) {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!key) continue;
    const known = spellings.get(key);
    if (!known || !/[a-z][A-Z]/.test(known) && /[a-z][A-Z]/.test(trimmed)) spellings.set(key, trimmed);
  }
  let result = text;
  for (const spelling of spellings.values()) {
    const parts = spelling.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (parts.length < 2) continue;
    result = result.replace(new RegExp(`\\b${parts.join("[\\s_-]+")}\\b`, "gi"), spelling);
  }
  return result;
}
function readProductNames(repoPath) {
  const names = [];
  try {
    const pkg = JSON.parse(fs14.readFileSync(path19.join(repoPath, "package.json"), "utf8"));
    if (typeof pkg.name === "string") names.push(pkg.name.replace(/^@[^/]+\//, ""));
  } catch {
  }
  try {
    const heading = fs14.readFileSync(path19.join(repoPath, "README.md"), "utf8").match(/^#\s+(.+)$/m)?.[1];
    if (heading) names.push(heading.replace(/[*_`[\]]/g, "").trim());
  } catch {
  }
  return names;
}
function joinHumanList(items, t) {
  return t.formatList(Array.from(new Set(items.filter(Boolean))));
}
function slugifyId2(raw) {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
}
function isMeaningfulEntryMethod(methodName) {
  if (!methodName || methodName.startsWith("_") || methodName.length < 4) {
    return false;
  }
  return !LOW_SIGNAL_METHOD_PATTERN.test(methodName);
}
function humanizeMethodAction(methodName, t) {
  const words = toTitleCaseWords(methodName).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "";
  }
  if (words.length === 1) {
    return t("fallback.journeys.executeMethod", { name: words[0] });
  }
  return words.slice(0, 4).join(" ");
}
function extractDomainSubjectTitle(node) {
  const stripped = node.name.replace(/^I([A-Z])/, "$1").replace(
    /(?:Controller|Service|Repository|Orchestrator|Engine|Synthesizer|Resolver|Handler|Consumer|Worker|Processor|Component|Page|View|Server|Module|Helper|Util)$/i,
    ""
  ).trim();
  return toTitleCaseWords(stripped || node.name);
}
function buildScenarioTitle(params) {
  const { repoName, triggerLabel, triggerNode, triggerKind, focusMethod, activeSteps, externalDeps, t } = params;
  const product = repoName.trim() || t("fallback.journeys.theApp");
  const channel = triggerLabel.split("\xB7")[0]?.trim() ?? "";
  const domainSubject = extractDomainSubjectTitle(triggerNode);
  let leadPhrase = "";
  if (focusMethod && isMeaningfulEntryMethod(focusMethod.name)) {
    leadPhrase = humanizeMethodAction(focusMethod.name, t);
  } else if (triggerKind === "http_route") {
    leadPhrase = t("fallback.journeys.titles.http", { product });
  } else if (triggerKind === "cli_command") {
    leadPhrase = t("fallback.journeys.titles.cli", { product });
  } else if (triggerKind === "mcp_tool") {
    leadPhrase = channel ? t("fallback.journeys.titles.mcpVia", { product, channel }) : t("fallback.journeys.titles.mcp", { product });
  } else if (triggerKind === "event_consumer") {
    leadPhrase = t("fallback.journeys.titles.event", { subject: domainSubject });
  } else if (triggerKind === "scheduled_job") {
    leadPhrase = t("fallback.journeys.titles.scheduled", { subject: domainSubject });
  } else if (triggerKind === "ui_action") {
    leadPhrase = t("fallback.journeys.titles.ui", { product });
  } else {
    leadPhrase = t("fallback.journeys.titles.core", { subject: domainSubject });
  }
  const lastStep = activeSteps[activeSteps.length - 1];
  const lastSubject = lastStep ? extractDomainSubjectTitle(lastStep) : "";
  const hasSql = externalDeps.some(
    (d) => d.kind === "sql-database" || d.kind === "cosmos-nosql"
  );
  let tailPhrase = "";
  if (triggerKind === "http_route" && hasSql && !focusMethod) {
    const noun = lastSubject && !leadPhrase.toLowerCase().includes(lastSubject.toLowerCase()) ? t("fallback.journeys.titles.stateNoun", { subject: lastSubject }) : t("fallback.journeys.titles.orderLedgerState");
    tailPhrase = t("fallback.journeys.titles.persistTail", { noun });
  }
  const rawTitle = tailPhrase ? `${leadPhrase} & ${tailPhrase}` : leadPhrase;
  return rawTitle.replace(/\b([A-Za-z0-9]+)\s+\1\b/gi, "$1");
}
function buildContractsForStep(node, collaborators) {
  const shapes = [];
  const toContractShape = (owner, fields, suffix) => {
    let status = "unchanged";
    if (owner.diffStatus === "added") {
      status = "added";
    } else if (owner.diffStatus === "removed") {
      status = "removed";
    } else if (fields.some((f) => f.diffStatus !== "unchanged")) {
      status = "modified";
    }
    return {
      id: `${owner.id}:contract`,
      name: owner.name,
      displayName: `${getCleanNodeTitle(owner)} ${suffix}`,
      fields: fields.slice(0, 10).map((f) => ({
        name: f.name.replace(/^_+/, ""),
        typeName: f.typeName,
        diffStatus: f.diffStatus
      })),
      diffStatus: status
    };
  };
  if (node.fields.length > 0) {
    const isExportedTypes = node.fields.every((f) => f.visibility === "export");
    const suffix = node.kind === "record" ? "Payload" : isExportedTypes ? "Contracts" : "Dependencies & State";
    shapes.push(toContractShape(node, node.fields, suffix));
  }
  for (const collab of collaborators) {
    if (shapes.length >= 3) {
      break;
    }
    if (collab.fields.length > 0) {
      const suffix = collab.kind === "record" ? "Payload" : "Contract";
      shapes.push(toContractShape(collab, collab.fields, suffix));
    }
  }
  return shapes;
}
function extractFirstCleanSentence(rawSummary) {
  if (!rawSummary) return "";
  const trimmed = rawSummary.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^(.+?[.!?])(?:\s|$)/);
  const first = (match ? match[1] : trimmed).trim();
  return first.endsWith(".") ? first : `${first}.`;
}
function summarizeNames(names, t, max = 2) {
  const unique = Array.from(new Set(names.filter(Boolean)));
  if (unique.length <= max) return joinHumanList(unique, t);
  return t("fallback.common.namesAndOtherParts", {
    names: unique.slice(0, max).join(", "),
    count: unique.length - max
  });
}
function describeDecisionHabit(decisions, hasBypassOut, t) {
  if (hasBypassOut) {
    return t("fallback.journeys.habits.bypass");
  }
  if (decisions.some((d) => d.kind === "retry")) {
    return t("fallback.journeys.habits.retry");
  }
  if (decisions.some((d) => d.kind === "guard")) {
    return t("fallback.journeys.habits.guard");
  }
  if (decisions.some((d) => d.kind === "try_catch")) {
    return t("fallback.journeys.habits.tryCatch");
  }
  return "";
}
function buildStepStory(params) {
  const {
    node,
    stepIndex,
    totalSteps,
    callerTitles,
    calleeTitles,
    decisions,
    externalDeps,
    hasBypassOut,
    t
  } = params;
  const title = getCleanNodeTitle(node);
  if (node.diffStatus === "removed") {
    return t("fallback.journeys.steps.removed", { title });
  }
  const parts = [];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const extNames = joinHumanList(externalDeps.slice(0, 3).map((e) => e.label), t);
  const purpose = extractFirstCleanSentence(node.summary);
  const callers = summarizeNames(callerTitles, t);
  const callees = summarizeNames(calleeTitles, t);
  if (node.summarySource === "doc" && purpose) {
    parts.push(purpose);
    if (isFirst && callees) {
      parts.push(t("fallback.journeys.steps.startsAndMovesOn", { callees }));
    } else if (isLast && extNames) {
      parts.push(t("fallback.journeys.steps.endsReaching", { systems: extNames }));
    }
  } else {
    if (isFirst) {
      parts.push(purpose || t("fallback.journeys.steps.startsHere"));
      if (callees) parts.push(t("fallback.journeys.steps.handsWorkTo", { callees }));
    } else if (callers && callees) {
      parts.push(t("fallback.journeys.steps.usedByAndCalls", { callers, callees }));
    } else if (callers) {
      parts.push(t("fallback.journeys.steps.usedBy", { callers }));
    } else if (callees) {
      parts.push(t("fallback.journeys.steps.callsOn", { callees }));
    }
    if (extNames) {
      parts.push(t("fallback.journeys.steps.worksWith", { systems: extNames }));
    } else if (!isFirst && purpose) {
      parts.push(purpose);
    }
  }
  const habit = describeDecisionHabit(decisions, hasBypassOut, t);
  if (habit && parts.length < 3) {
    parts.push(habit);
  }
  return parts.join(" ");
}
function humanizeCamelWords(name) {
  return name.replace(/^_+/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase().trim();
}
function buildStepBehavioralChange(params) {
  const { node, bypassTargetTitles, addedCalleeTitles, t } = params;
  if (node.diffStatus === "unchanged" && bypassTargetTitles.length === 0) {
    return void 0;
  }
  if (node.diffStatus === "removed") {
    return t("fallback.changes.retiredStep");
  }
  if (node.diffStatus === "added") {
    const purpose = (node.diffSummary || node.summary || "").replace(/\.$/, "").trim();
    if (purpose) {
      return t("fallback.changes.newStep", {
        title: getCleanNodeTitle(node),
        purpose: `${purpose.charAt(0).toLowerCase()}${purpose.slice(1)}`
      });
    }
    return t("fallback.changes.addsToHandle", { title: getCleanNodeTitle(node), what: humanizeCamelWords(node.name) });
  }
  const details = [];
  if (bypassTargetTitles.length > 0) {
    details.push(t("fallback.changes.clauses.bypassCall", { targets: joinHumanList(bypassTargetTitles, t) }));
  }
  if (addedCalleeTitles.length > 0) {
    details.push(t("fallback.changes.clauses.connectsTo", { targets: joinHumanList(addedCalleeTitles, t) }));
  }
  const addedMethods = node.methods.filter((m) => m.diffStatus === "added" && isMeaningfulEntryMethod(m.name)).slice(0, 2).map((m) => humanizeCamelWords(m.name));
  if (addedMethods.length > 0) {
    details.push(t("fallback.changes.clauses.adds", { items: joinHumanList(addedMethods, t) }));
  }
  const removedMethods = node.methods.filter((m) => m.diffStatus === "removed" && isMeaningfulEntryMethod(m.name)).slice(0, 2).map((m) => humanizeCamelWords(m.name));
  if (removedMethods.length > 0) {
    details.push(t("fallback.changes.clauses.removes", { items: joinHumanList(removedMethods, t) }));
  }
  const addedOrChangedRule = (node.decisions ?? []).find(
    (d) => d.diffStatus === "added" || d.diffStatus === "modified"
  );
  if (addedOrChangedRule) {
    const plainRule = addedOrChangedRule.plainLanguage.replace(/\.$/, "").trim();
    if (plainRule) {
      details.push(
        t("fallback.changes.clauses.safetyCheck", {
          rule: `${plainRule.charAt(0).toLowerCase()}${plainRule.slice(1)}`
        })
      );
    }
  }
  if (details.length > 0) {
    const joined = t.formatList(details.slice(0, 3));
    return joined.charAt(0).toUpperCase() + joined.slice(1);
  }
  if (node.diffSummary) {
    return node.diffSummary.replace(/\.$/, "");
  }
  const modifiedMethods = node.methods.filter((m) => m.diffStatus === "modified" && isMeaningfulEntryMethod(m.name)).slice(0, 2).map((m) => humanizeCamelWords(m.name));
  if (modifiedMethods.length > 0) {
    return t("fallback.changes.updatesHow", {
      title: getCleanNodeTitle(node),
      methods: joinHumanList(modifiedMethods, t)
    });
  }
  return t("fallback.changes.refines", { title: getCleanNodeTitle(node) });
}
function buildScenarioStoryAndOutcome(params) {
  const { triggerKind, triggerLabel, orderedNodes, externalDeps, t } = params;
  const routeDetail = triggerLabel.includes("\xB7") ? triggerLabel.split("\xB7").slice(1).join("\xB7").trim() : "";
  const routeLooksLikePath = /^(?:GET|POST|PUT|PATCH|DELETE)?\s*\//i.test(routeDetail);
  const outcome = t(`fallback.journeys.outcomes.${triggerKind}`);
  const sentences = [
    triggerKind === "http_route" && routeLooksLikePath ? t("fallback.journeys.startsAtRoute", { route: routeDetail }) : t(`fallback.journeys.triggers.${triggerKind}`)
  ];
  const entryNode = orderedNodes[0];
  if (entryNode?.summarySource === "doc") {
    sentences.push(extractFirstCleanSentence(entryNode.summary));
  }
  const effects = Array.from(
    new Set(externalDeps.map((d) => t(`fallback.journeys.effects.${d.kind}`)))
  ).slice(0, 3);
  if (effects.length > 0) {
    sentences.push(t("fallback.journeys.alongTheWay", { effects: joinHumanList(effects, t) }));
  }
  if (sentences.length === 1) {
    sentences.push(outcome);
  }
  return {
    story: sentences.join(" "),
    outcome
  };
}
function buildScenarioBehavioralDiffSummary(steps, scenarioEdges, nodeById, t) {
  const addedSteps = steps.filter((s) => s.diffStatus === "added");
  const modifiedSteps = steps.filter((s) => s.diffStatus === "modified");
  const removedSteps = steps.filter((s) => s.diffStatus === "removed");
  const bypassEdges = scenarioEdges.filter(
    (e) => e.kind === "layer_bypass" && e.diffStatus !== "removed"
  );
  if (addedSteps.length === 0 && modifiedSteps.length === 0 && removedSteps.length === 0 && bypassEdges.length === 0) {
    return void 0;
  }
  const activeClauses = [];
  if (addedSteps.length > 0) {
    const firstAdded = addedSteps[0];
    const addedNode = nodeById.get(firstAdded.nodeId);
    const firstAddedMethods = (addedNode?.methods ?? []).filter((m) => isMeaningfulEntryMethod(m.name)).slice(0, 2).map((m) => humanizeCamelWords(m.name)).filter(Boolean);
    const purposeMethods = firstAddedMethods.length > 0 ? t.formatList(firstAddedMethods) : "";
    const addedTitles = joinHumanList(addedSteps.map((s) => s.title), t);
    activeClauses.push(
      addedSteps.length === 1 && purposeMethods ? t("fallback.changes.introducesTo", { steps: addedTitles, methods: purposeMethods }) : t("fallback.changes.introduces", { steps: addedTitles })
    );
  }
  const bypassCoveredNodeIds = /* @__PURE__ */ new Set();
  if (bypassEdges.length > 0) {
    const firstBypass = bypassEdges[0];
    const srcNode = nodeById.get(firstBypass.source);
    const dstNode = nodeById.get(firstBypass.target);
    if (srcNode && dstNode) {
      bypassCoveredNodeIds.add(srcNode.id);
      const clause = t("fallback.changes.bypassFromTo", {
        source: getCleanNodeTitle(srcNode),
        target: getCleanNodeTitle(dstNode)
      });
      activeClauses.push(
        activeClauses.length === 0 ? `${clause.charAt(0).toUpperCase()}${clause.slice(1)}` : clause
      );
    }
  }
  const remainingModified = modifiedSteps.filter(
    (s) => !bypassCoveredNodeIds.has(s.nodeId)
  );
  if (remainingModified.length > 0) {
    const concreteChange = remainingModified.map((s) => s.behavioralChange).find((b) => Boolean(b && b.trim().length > 0));
    if (concreteChange && activeClauses.length === 0) {
      activeClauses.push(concreteChange);
    } else if (concreteChange) {
      activeClauses.push(
        `${concreteChange.charAt(0).toLowerCase()}${concreteChange.slice(1)}`
      );
    }
  }
  let summary = t.formatList(activeClauses);
  if (removedSteps.length > 0) {
    const retiredText = joinHumanList(removedSteps.map((s) => s.title), t);
    summary = summary ? t("fallback.changes.retiresAfter", { summary, steps: retiredText }) : t("fallback.changes.retires", { steps: retiredText });
  }
  return summary || void 0;
}
function synthesizeScenariosWithCoverage(repoName, nodes, edges, options) {
  const t = createTranslator(options?.language ?? DEFAULT_LANGUAGE);
  const codeNodes = nodes.filter((n) => n.kind !== "external");
  if (codeNodes.length === 0) {
    return {
      scenarios: [],
      flowCoverage: {
        totalNonTrivialModules: 0,
        coveredModuleIds: [],
        coveredCount: 0,
        unreachedModules: [],
        detectedEntrypointCount: 0,
        synthesizedFlowCount: 0
      }
    };
  }
  const nodeById = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    nodeById.set(node.id, node);
  }
  const implsByInterface = /* @__PURE__ */ new Map();
  const interfacesByImpl = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    if (edge.kind === "implements") {
      const impl = nodeById.get(edge.source);
      const iface = nodeById.get(edge.target);
      if (impl && iface) {
        const implList = implsByInterface.get(iface.id) ?? [];
        if (!implList.some((n) => n.id === impl.id)) {
          implList.push(impl);
        }
        implsByInterface.set(iface.id, implList);
        const ifaceList = interfacesByImpl.get(impl.id) ?? [];
        if (!ifaceList.some((n) => n.id === iface.id)) {
          ifaceList.push(iface);
        }
        interfacesByImpl.set(impl.id, ifaceList);
      }
    }
  }
  const externalBadgesByNode = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    if (edge.kind === "external_io" && edge.diffStatus !== "removed") {
      const extNode = nodeById.get(edge.target);
      if (extNode && extNode.externalServiceKind) {
        const list = externalBadgesByNode.get(edge.source) ?? [];
        if (!list.some((b) => b.kind === extNode.externalServiceKind)) {
          list.push({
            kind: extNode.externalServiceKind,
            label: extNode.name
          });
        }
        externalBadgesByNode.set(edge.source, list);
      }
    }
  }
  const activeOutEdges = /* @__PURE__ */ new Map();
  const activeInCount = /* @__PURE__ */ new Map();
  const removedCalleesByCaller = /* @__PURE__ */ new Map();
  const allReferencedRemovedIds = /* @__PURE__ */ new Set();
  for (const edge of edges) {
    if (edge.kind === "implements" || edge.kind === "external_io") {
      continue;
    }
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (!src || !dst || dst.kind === "external") {
      continue;
    }
    if (edge.diffStatus === "removed" || dst.diffStatus === "removed") {
      const resolvedRemovedTargets = dst.kind === "interface" ? (implsByInterface.get(dst.id) ?? []).filter((n) => n.diffStatus === "removed") : dst.diffStatus === "removed" ? [dst] : [];
      for (const remTarget of resolvedRemovedTargets) {
        const list = removedCalleesByCaller.get(src.id) ?? [];
        if (!list.some((n) => n.id === remTarget.id)) {
          list.push(remTarget);
        }
        removedCalleesByCaller.set(src.id, list);
        allReferencedRemovedIds.add(remTarget.id);
      }
      continue;
    }
    if (src.diffStatus === "removed") {
      continue;
    }
    const outList = activeOutEdges.get(src.id) ?? [];
    outList.push(edge);
    activeOutEdges.set(src.id, outList);
    if (edge.kind !== "imports") {
      activeInCount.set(dst.id, (activeInCount.get(dst.id) ?? 0) + 1);
    }
  }
  for (const [nid, list] of activeOutEdges.entries()) {
    list.sort((a, b) => EDGE_KIND_WEIGHT[a.kind] - EDGE_KIND_WEIGHT[b.kind]);
    activeOutEdges.set(nid, list);
  }
  const isPureContractOrFixtureModule = (node) => {
    const lowerName = node.name.toLowerCase();
    if (lowerName === "types" || lowerName === "demodata") {
      return true;
    }
    if (node.methods.length === 0 && node.fields.length > 0 && node.fields.every((f) => f.visibility === "export")) {
      return true;
    }
    return false;
  };
  const isTrivialUtilityLeaf = (node) => {
    if (isPureContractOrFixtureModule(node)) {
      return true;
    }
    if (node.diffStatus !== "unchanged" || node.improvementIds.length > 0 || Boolean(node.triggerKind) || (externalBadgesByNode.get(node.id)?.length ?? 0) > 0) {
      return false;
    }
    const isSharedOrUtil = node.layer === "shared" || /^(?:types|constants|i18n|utils|helpers|demodata)$/i.test(node.name);
    if (!isSharedOrUtil) {
      return false;
    }
    const nonSharedOut = (activeOutEdges.get(node.id) ?? []).filter((e) => {
      const target = nodeById.get(e.target);
      return target !== void 0 && target.layer !== "shared";
    });
    return nonSharedOut.length === 0;
  };
  const nonTrivialCodeNodes = codeNodes.filter(
    (n) => n.diffStatus !== "removed" && n.kind !== "interface" && !n.isBarrel && !isPureContractOrFixtureModule(n)
  );
  const activeConcreteNodes = nonTrivialCodeNodes.filter(
    (n) => !isTrivialUtilityLeaf(n)
  );
  const triggerNodeIdSet = new Set(
    nonTrivialCodeNodes.filter((n) => Boolean(n.triggerKind)).map((n) => n.id)
  );
  for (const node of nonTrivialCodeNodes) {
    if (!node.isBootstrapRoot || node.triggerKind) continue;
    const outTargets = (activeOutEdges.get(node.id) ?? []).map((e) => e.target);
    const mountsExistingTrigger = outTargets.some(
      (tid) => triggerNodeIdSet.has(tid)
    );
    if (!mountsExistingTrigger) {
      node.triggerKind = node.layer === "presentation" ? "ui_action" : "orchestrator";
      node.triggerLabel = node.layer === "presentation" ? "Application Bootstrap \xB7 UI Entry" : "Application Bootstrap \xB7 Entry";
      triggerNodeIdSet.add(node.id);
    }
  }
  const seeds = [];
  for (const node of nonTrivialCodeNodes) {
    if (node.triggerKind) {
      seeds.push({
        triggerNode: node,
        triggerKind: node.triggerKind,
        triggerLabel: node.triggerLabel ?? "Core Workflow \xB7 Orchestrator",
        priority: TRIGGER_PRIORITY[node.triggerKind],
        inferred: false,
        entrypointId: node.id
      });
    }
  }
  const externallyInvokedMethods = /* @__PURE__ */ new Set();
  for (const e of edges) {
    if (e.diffStatus !== "removed" && e.source !== e.target && e.targetMethod) {
      externallyInvokedMethods.add(`${e.target}::${e.targetMethod}`);
    }
  }
  for (const node of nonTrivialCodeNodes) {
    const isClassOrControllerEntry = Boolean(node.triggerKind) && (node.kind === "class" || node.kind === "controller" || node.kind === "service");
    if (!isClassOrControllerEntry || node.methods.length < 2) {
      continue;
    }
    const publicOperations = node.methods.filter((method) => {
      if (method.diffStatus === "removed" || method.visibility === "private" || method.visibility === "protected" || method.visibility === "internal" || !isMeaningfulEntryMethod(method.name)) {
        return false;
      }
      const onlyDelegatesToSelf = method.callsInternal.length > 0 && method.callsExternal.length === 0 && method.callsInternal.every(
        (c) => node.methods.some(
          (other) => other.name !== method.name && (c === other.name || c.endsWith(`.${other.name}`))
        )
      );
      if (onlyDelegatesToSelf) {
        return false;
      }
      return externallyInvokedMethods.has(`${node.id}::${method.name}`);
    });
    if (publicOperations.length < 2) {
      continue;
    }
    for (const method of publicOperations) {
      seeds.push({
        triggerNode: node,
        triggerKind: node.triggerKind,
        triggerLabel: node.triggerLabel ?? "Core Workflow \xB7 Orchestrator",
        priority: TRIGGER_PRIORITY[node.triggerKind] + 0.4,
        focusMethod: method,
        inferred: false,
        entrypointId: method.id || `${node.id}::${method.name}`
      });
    }
  }
  const detectedEntrypointCount = seeds.length;
  if (seeds.length === 0) {
    const fallbacks = [...activeConcreteNodes].sort((a, b) => {
      const inDiff = (activeInCount.get(a.id) ?? 0) - (activeInCount.get(b.id) ?? 0);
      if (inDiff !== 0) return inDiff;
      const layerDiff = LAYER_CHRONOLOGY[a.layer] - LAYER_CHRONOLOGY[b.layer];
      if (layerDiff !== 0) return layerDiff;
      return (activeOutEdges.get(b.id)?.length ?? 0) - (activeOutEdges.get(a.id)?.length ?? 0);
    });
    const roots = fallbacks.filter((n) => (activeInCount.get(n.id) ?? 0) === 0);
    const chosenRoots = roots.length > 0 ? roots : fallbacks.slice(0, 4);
    for (const fb of chosenRoots) {
      const inferredKind = fb.layer === "presentation" ? "ui_action" : fb.layer === "api" ? "http_route" : "orchestrator";
      const subject = extractDomainSubjectTitle(fb);
      seeds.push({
        triggerNode: fb,
        triggerKind: inferredKind,
        triggerLabel: `Inferred Entry \xB7 ${subject || "Module Root"}`,
        priority: 9,
        inferred: true,
        entrypointId: fb.id
      });
    }
  }
  seeds.sort((a, b) => a.priority - b.priority);
  const orphanRemovedNodes = codeNodes.filter(
    (n) => n.diffStatus === "removed" && n.kind !== "interface" && !allReferencedRemovedIds.has(n.id)
  );
  const claimedOrphanRemovedIds = /* @__PURE__ */ new Set();
  const CROSS_BOUNDARY_TRIGGERS = /* @__PURE__ */ new Set([
    "http_route",
    "mcp_tool",
    "cli_command",
    "event_consumer",
    "scheduled_job",
    "ui_action"
  ]);
  const accepted = [];
  const usedScenarioIds = /* @__PURE__ */ new Set();
  for (const seed of seeds) {
    const { triggerNode, triggerKind, triggerLabel, focusMethod, inferred } = seed;
    const visited = /* @__PURE__ */ new Set([triggerNode.id]);
    const discoveredOrder = [triggerNode];
    const collaboratorsByStepNode = /* @__PURE__ */ new Map();
    const addCollaborator = (ownerId, collabId) => {
      if (ownerId === collabId) return;
      const set = collaboratorsByStepNode.get(ownerId) ?? /* @__PURE__ */ new Set();
      set.add(collabId);
      collaboratorsByStepNode.set(ownerId, set);
    };
    const queue = [
      { node: triggerNode, depth: 0 }
    ];
    while (queue.length > 0 && discoveredOrder.length < 18) {
      const { node: current, depth } = queue.shift();
      if (depth >= 6) {
        continue;
      }
      let rawEdges = activeOutEdges.get(current.id) ?? [];
      if (depth === 0 && focusMethod) {
        const calledNames = new Set(
          focusMethod.callsInternal.flatMap((c) => {
            const parts = c.split(".");
            return [parts[0], parts[parts.length - 1]];
          })
        );
        const methodSpecific = rawEdges.filter(
          (e) => e.sourceMethod === focusMethod.name || e.targetMethod !== void 0 && calledNames.has(e.targetMethod) || calledNames.has(nodeById.get(e.target)?.name ?? "")
        );
        if (methodSpecific.length > 0) {
          rawEdges = methodSpecific;
        }
      }
      const hasNonImportEdge = rawEdges.some((e) => e.kind !== "imports");
      const filteredEdges = hasNonImportEdge ? rawEdges.filter((e) => e.kind !== "imports") : rawEdges;
      if (hasNonImportEdge) {
        for (const impEdge of rawEdges) {
          if (impEdge.kind !== "imports") continue;
          const impTarget = nodeById.get(impEdge.target);
          if (!impTarget || impTarget.diffStatus === "removed" || impTarget.kind === "external" || isPureContractOrFixtureModule(impTarget)) {
            continue;
          }
          if (!impTarget.triggerKind) {
            addCollaborator(current.id, impTarget.id);
            for (const subEdge of activeOutEdges.get(impTarget.id) ?? []) {
              const subTarget = nodeById.get(subEdge.target);
              if (subTarget && subTarget.diffStatus !== "removed" && subTarget.kind !== "external" && !subTarget.triggerKind && !isPureContractOrFixtureModule(subTarget)) {
                addCollaborator(current.id, subTarget.id);
              }
            }
          }
        }
      }
      for (const edge of filteredEdges) {
        const rawTarget = nodeById.get(edge.target);
        if (!rawTarget || rawTarget.diffStatus === "removed") {
          continue;
        }
        if (rawTarget.id !== triggerNode.id && rawTarget.triggerKind && CROSS_BOUNDARY_TRIGGERS.has(rawTarget.triggerKind)) {
          continue;
        }
        if (rawTarget.kind === "interface") {
          addCollaborator(current.id, rawTarget.id);
          const concreteTargets = (implsByInterface.get(rawTarget.id) ?? []).filter(
            (impl) => impl.diffStatus !== "removed"
          );
          for (const impl of concreteTargets) {
            addCollaborator(impl.id, rawTarget.id);
            if (!visited.has(impl.id) && !isTrivialUtilityLeaf(impl)) {
              visited.add(impl.id);
              discoveredOrder.push(impl);
              queue.push({ node: impl, depth: depth + 1 });
            }
          }
          continue;
        }
        if (edge.viaInterface) {
          const matchingIface = codeNodes.find(
            (n) => n.kind === "interface" && n.name === edge.viaInterface
          );
          if (matchingIface) {
            addCollaborator(rawTarget.id, matchingIface.id);
          }
        }
        if (isTrivialUtilityLeaf(rawTarget)) {
          addCollaborator(current.id, rawTarget.id);
          continue;
        }
        if (!visited.has(rawTarget.id)) {
          visited.add(rawTarget.id);
          discoveredOrder.push(rawTarget);
          queue.push({ node: rawTarget, depth: depth + 1 });
        }
      }
    }
    let selectedActive = discoveredOrder;
    if (discoveredOrder.length > 7) {
      const directCalleeIds = new Set(
        (activeOutEdges.get(triggerNode.id) ?? []).map((e) => e.target)
      );
      const bypassNodeIds = /* @__PURE__ */ new Set();
      for (const e of edges) {
        if (e.kind === "layer_bypass" && visited.has(e.source) && visited.has(e.target)) {
          bypassNodeIds.add(e.source);
          bypassNodeIds.add(e.target);
        }
      }
      const scoredRest = discoveredOrder.slice(1).map((n, idx) => {
        let score = Math.max(0, 20 - idx);
        if (n.diffStatus !== "unchanged") score += 120;
        if (bypassNodeIds.has(n.id)) score += 80;
        if (n.improvementIds.length > 0) score += 60;
        if ((externalBadgesByNode.get(n.id)?.length ?? 0) > 0) score += 50;
        if (directCalleeIds.has(n.id)) score += 30;
        if ((n.decisions?.length ?? 0) > 0) score += 20;
        if (n.kind === "controller" || n.kind === "service" || n.kind === "repository") {
          score += 15;
        }
        return { node: n, score, idx };
      });
      scoredRest.sort((a, b) => b.score - a.score || a.idx - b.idx);
      const keptSet = /* @__PURE__ */ new Set([
        triggerNode.id,
        ...scoredRest.slice(0, 6).map((s) => s.node.id)
      ]);
      let lastKeptId = triggerNode.id;
      for (const n of discoveredOrder) {
        if (keptSet.has(n.id)) {
          lastKeptId = n.id;
        } else {
          addCollaborator(lastKeptId, n.id);
        }
      }
      selectedActive = discoveredOrder.filter((n) => keptSet.has(n.id));
    }
    const discoveryIndex = new Map(selectedActive.map((n, idx) => [n.id, idx]));
    const activeRest = selectedActive.slice(1);
    const activeSet = new Set(selectedActive.map((n) => n.id));
    const inDeg = /* @__PURE__ */ new Map();
    const localAdj = /* @__PURE__ */ new Map();
    for (const n of activeRest) {
      inDeg.set(n.id, 0);
      localAdj.set(n.id, []);
    }
    for (const edge of edges) {
      if (edge.diffStatus === "removed" || edge.kind === "implements" || edge.kind === "external_io") {
        continue;
      }
      if (edge.source !== triggerNode.id && activeSet.has(edge.source) && activeSet.has(edge.target) && inDeg.has(edge.source) && inDeg.has(edge.target)) {
        localAdj.get(edge.source).push(edge.target);
        inDeg.set(edge.target, (inDeg.get(edge.target) ?? 0) + 1);
      }
    }
    const orderedRest = [];
    const placedIds = /* @__PURE__ */ new Set();
    while (orderedRest.length < activeRest.length) {
      const ready = activeRest.filter(
        (n) => !placedIds.has(n.id) && (inDeg.get(n.id) ?? 0) === 0
      );
      const pool = ready.length > 0 ? ready : activeRest.filter((n) => !placedIds.has(n.id));
      pool.sort((a, b) => {
        const layerDiff = LAYER_CHRONOLOGY[a.layer] - LAYER_CHRONOLOGY[b.layer];
        if (layerDiff !== 0) return layerDiff;
        return (discoveryIndex.get(a.id) ?? 0) - (discoveryIndex.get(b.id) ?? 0);
      });
      const chosen = pool[0];
      orderedRest.push(chosen);
      placedIds.add(chosen.id);
      for (const nextId of localAdj.get(chosen.id) ?? []) {
        inDeg.set(nextId, Math.max(0, (inDeg.get(nextId) ?? 1) - 1));
      }
    }
    const orderedActiveNodes = [triggerNode, ...orderedRest];
    const candActiveIds = new Set(orderedActiveNodes.map((n) => n.id));
    const finalStepNodes = [];
    const includedNodeIds = /* @__PURE__ */ new Set();
    const hasChangedActive = orderedActiveNodes.some(
      (n) => n.diffStatus !== "unchanged"
    );
    for (const activeNode of orderedActiveNodes) {
      if (finalStepNodes.length >= 8) {
        break;
      }
      finalStepNodes.push(activeNode);
      includedNodeIds.add(activeNode.id);
      const retiredList = removedCalleesByCaller.get(activeNode.id) ?? [];
      for (const retiredNode of retiredList) {
        if (finalStepNodes.length < 8 && !includedNodeIds.has(retiredNode.id)) {
          finalStepNodes.push(retiredNode);
          includedNodeIds.add(retiredNode.id);
        }
      }
      if (hasChangedActive && orphanRemovedNodes.length > 0 && finalStepNodes.length < 8) {
        const activeDir = activeNode.filePath.includes("/") ? activeNode.filePath.slice(0, activeNode.filePath.lastIndexOf("/")) : "";
        for (const orphanRem of orphanRemovedNodes) {
          if (claimedOrphanRemovedIds.has(orphanRem.id) || includedNodeIds.has(orphanRem.id)) {
            continue;
          }
          const orphanDir = orphanRem.filePath.includes("/") ? orphanRem.filePath.slice(0, orphanRem.filePath.lastIndexOf("/")) : "";
          if (activeDir && activeDir === orphanDir) {
            finalStepNodes.push(orphanRem);
            includedNodeIds.add(orphanRem.id);
            claimedOrphanRemovedIds.add(orphanRem.id);
          }
        }
      }
    }
    for (const stepNode of finalStepNodes) {
      for (const iface of interfacesByImpl.get(stepNode.id) ?? []) {
        addCollaborator(stepNode.id, iface.id);
      }
    }
    const scenarioSlug = focusMethod ? `${slugifyId2(triggerNode.name)}-${slugifyId2(focusMethod.name)}` : slugifyId2(triggerNode.name);
    let scenarioId = `scenario-${scenarioSlug || accepted.length + 1}`;
    let suffixNum = 2;
    while (usedScenarioIds.has(scenarioId)) {
      scenarioId = `scenario-${scenarioSlug || accepted.length + 1}-${suffixNum}`;
      suffixNum += 1;
    }
    usedScenarioIds.add(scenarioId);
    const scenarioEdges = edges.filter(
      (e) => includedNodeIds.has(e.source) && includedNodeIds.has(e.target)
    );
    const stepNodeIds = new Set(finalStepNodes.map((n) => n.id));
    const titlesOfStepNeighbours = (nodeId, direction) => scenarioEdges.filter(
      (e) => e.kind !== "implements" && e.kind !== "external_io" && e.source !== e.target && (direction === "callers" ? e.target === nodeId : e.source === nodeId)
    ).map((e) => direction === "callers" ? e.source : e.target).filter((id) => stepNodeIds.has(id)).map((id) => nodeById.get(id)).filter((n) => n !== void 0).map((n) => getCleanNodeTitle(n));
    const steps = finalStepNodes.map((stepNode, idx) => {
      const collabSet = collaboratorsByStepNode.get(stepNode.id) ?? /* @__PURE__ */ new Set();
      const collaboratorIds = Array.from(collabSet).filter(
        (cid) => cid !== stepNode.id && !includedNodeIds.has(cid)
      );
      const collaboratorNodes = collaboratorIds.map((cid) => nodeById.get(cid)).filter((n) => n !== void 0);
      let anchorMethod;
      if (idx === 0 && focusMethod) {
        anchorMethod = focusMethod;
      } else {
        const incomingEdge = scenarioEdges.find(
          (e) => e.target === stepNode.id && Boolean(e.targetMethod)
        );
        if (incomingEdge?.targetMethod) {
          anchorMethod = stepNode.methods.find(
            (m) => m.name === incomingEdge.targetMethod
          );
        }
        if (!anchorMethod) {
          const outgoingEdge = scenarioEdges.find(
            (e) => e.source === stepNode.id && Boolean(e.sourceMethod)
          );
          if (outgoingEdge?.sourceMethod) {
            anchorMethod = stepNode.methods.find(
              (m) => m.name === outgoingEdge.sourceMethod
            );
          }
        }
        if (!anchorMethod) {
          anchorMethod = stepNode.methods.find(
            (m) => m.diffStatus !== "removed" && isMeaningfulEntryMethod(m.name)
          ) ?? stepNode.methods[0];
        }
      }
      const nodeSpan = stepNode.endLine - stepNode.startLine;
      const useMethodSlice = Boolean(anchorMethod?.codeSnippet) && nodeSpan > 140;
      const startLine = useMethodSlice ? anchorMethod.startLine : stepNode.startLine;
      const endLine = useMethodSlice ? anchorMethod.endLine : stepNode.endLine;
      const codeSnippet = useMethodSlice ? anchorMethod.codeSnippet : stepNode.codeSnippet;
      const allNodeDecisions = stepNode.decisions ?? [];
      const stepDecisions = useMethodSlice ? allNodeDecisions.filter((d) => d.line >= startLine && d.line <= endLine) : allNodeDecisions;
      const stepExtMap = /* @__PURE__ */ new Map();
      for (const b of externalBadgesByNode.get(stepNode.id) ?? []) {
        stepExtMap.set(b.kind, b);
      }
      for (const collab of collaboratorNodes) {
        for (const b of externalBadgesByNode.get(collab.id) ?? []) {
          stepExtMap.set(b.kind, b);
        }
      }
      const stepExternals = Array.from(stepExtMap.values());
      const stepImprovements = Array.from(
        /* @__PURE__ */ new Set([
          ...stepNode.improvementIds,
          ...collaboratorNodes.flatMap((c) => c.improvementIds)
        ])
      );
      const bypassTargetTitles = scenarioEdges.filter((e) => e.source === stepNode.id && e.kind === "layer_bypass").map((e) => nodeById.get(e.target)).filter((n) => n !== void 0).map((n) => getCleanNodeTitle(n));
      const addedCalleeTitles = scenarioEdges.filter(
        (e) => e.source === stepNode.id && e.kind !== "layer_bypass" && e.diffStatus === "added"
      ).map((e) => nodeById.get(e.target)).filter((n) => n !== void 0).map((n) => getCleanNodeTitle(n));
      const changedDecisionsCount = stepDecisions.filter(
        (d) => d.diffStatus !== "unchanged"
      ).length;
      const stepDiffChange = buildStepBehavioralChange({
        node: stepNode,
        bypassTargetTitles,
        addedCalleeTitles,
        changedDecisionsCount,
        t
      });
      return {
        id: `${scenarioId}:step:${idx + 1}`,
        order: idx + 1,
        title: getCleanNodeTitle(stepNode),
        role: stepNode.role ?? "Workflow Step",
        story: buildStepStory({
          node: stepNode,
          stepIndex: idx,
          totalSteps: finalStepNodes.length,
          callerTitles: titlesOfStepNeighbours(stepNode.id, "callers"),
          calleeTitles: titlesOfStepNeighbours(stepNode.id, "callees"),
          decisions: stepDecisions,
          externalDeps: externalBadgesByNode.get(stepNode.id) ?? [],
          hasBypassOut: bypassTargetTitles.length > 0,
          t
        }),
        diffStatus: stepNode.diffStatus,
        behavioralChange: stepDiffChange,
        diffSummary: stepDiffChange,
        changeRationale: stepNode.changeRationale,
        changeRationaleSource: stepNode.changeRationaleSource,
        nodeId: stepNode.id,
        collaboratorNodeIds: collaboratorIds,
        methodId: anchorMethod?.id,
        filePath: stepNode.filePath,
        startLine,
        endLine,
        decisions: stepDecisions,
        contracts: buildContractsForStep(stepNode, collaboratorNodes),
        externalDependencies: stepExternals,
        improvementIds: stepImprovements,
        codeSnippet,
        diffHunk: anchorMethod?.diffHunk ?? stepNode.diffHunk
      };
    });
    const scenarioExtMap = /* @__PURE__ */ new Map();
    for (const st of steps) {
      for (const b of st.externalDependencies) {
        scenarioExtMap.set(b.kind, b);
      }
    }
    const scenarioExternals = Array.from(scenarioExtMap.values());
    const scenarioImprovementIds = Array.from(
      new Set(steps.flatMap((s) => s.improvementIds))
    );
    const decisionsCount = steps.reduce((sum, s) => sum + s.decisions.length, 0);
    const changedStepsCount = steps.filter(
      (s) => s.diffStatus !== "unchanged"
    ).length;
    const scenarioDiffStatus = steps[0]?.diffStatus === "added" || steps.every((s) => s.diffStatus === "added") ? "added" : changedStepsCount > 0 || scenarioEdges.some((e) => e.diffStatus !== "unchanged") ? "modified" : "unchanged";
    const title = keepProductNames(buildScenarioTitle({
      repoName,
      triggerLabel,
      triggerNode,
      triggerKind,
      focusMethod,
      activeSteps: orderedActiveNodes,
      externalDeps: scenarioExternals,
      t
    }), [repoName, ...options?.productNames ?? []]);
    const { story, outcome } = buildScenarioStoryAndOutcome({
      triggerKind,
      triggerLabel,
      steps,
      orderedNodes: orderedActiveNodes,
      externalDeps: scenarioExternals,
      decisionsCount,
      t
    });
    const behavioralDiffSummary = buildScenarioBehavioralDiffSummary(
      steps,
      scenarioEdges,
      nodeById,
      t
    );
    const rationaleSourcePriority = {
      pr: 0,
      commit: 1,
      agent: 2,
      inferred: 3
    };
    const bestRationaleStep = [...steps].filter((s) => Boolean(s.changeRationale)).sort(
      (a, b) => (rationaleSourcePriority[a.changeRationaleSource ?? "inferred"] ?? 3) - (rationaleSourcePriority[b.changeRationaleSource ?? "inferred"] ?? 3)
    )[0];
    const allCoveredNodeIds = /* @__PURE__ */ new Set();
    for (const st of steps) {
      allCoveredNodeIds.add(st.nodeId);
      for (const cid of st.collaboratorNodeIds) {
        allCoveredNodeIds.add(cid);
      }
    }
    accepted.push({
      seed,
      activeNodeIds: candActiveIds,
      allCoveredNodeIds,
      priority: seed.priority,
      scenario: {
        id: scenarioId,
        rank: 0,
        title,
        triggerKind,
        triggerLabel,
        entrypointId: seed.entrypointId,
        ...inferred ? { inferred: true } : {},
        story,
        outcome,
        diffStatus: scenarioDiffStatus,
        behavioralDiffSummary,
        diffSummary: behavioralDiffSummary,
        changeRationale: bestRationaleStep?.changeRationale,
        changeRationaleSource: bestRationaleStep?.changeRationaleSource,
        steps,
        externalDependencies: scenarioExternals,
        improvementIds: scenarioImprovementIds,
        decisionsCount,
        changedStepsCount
      }
    });
  }
  const nodePrimaryByTriggerId = /* @__PURE__ */ new Map();
  for (const cand of accepted) {
    if (!cand.seed.focusMethod && !nodePrimaryByTriggerId.has(cand.seed.triggerNode.id)) {
      nodePrimaryByTriggerId.set(cand.seed.triggerNode.id, cand);
    }
  }
  for (const cand of accepted) {
    if (cand.seed.focusMethod) {
      const parent = nodePrimaryByTriggerId.get(cand.seed.triggerNode.id);
      if (parent && parent.scenario.id !== cand.scenario.id) {
        cand.scenario.parentFlowId = parent.scenario.id;
        cand.scenario.variantLabel = humanizeMethodAction(cand.seed.focusMethod.name, t);
        parent.scenario.variantIds = parent.scenario.variantIds ?? [];
        if (!parent.scenario.variantIds.includes(cand.scenario.id)) {
          parent.scenario.variantIds.push(cand.scenario.id);
        }
      }
    }
  }
  const primaryCands = accepted.filter((c) => !c.scenario.parentFlowId);
  for (let i = 0; i < primaryCands.length; i += 1) {
    const cand = primaryCands[i];
    if (cand.scenario.parentFlowId || (cand.scenario.variantIds?.length ?? 0) > 0) {
      continue;
    }
    for (let j = 0; j < i; j += 1) {
      const earlier = primaryCands[j];
      if (earlier.scenario.parentFlowId || earlier.scenario.triggerKind !== cand.scenario.triggerKind) {
        continue;
      }
      let overlap = 0;
      for (const nid of cand.activeNodeIds) {
        if (earlier.activeNodeIds.has(nid)) overlap += 1;
      }
      const unionSize = cand.activeNodeIds.size + earlier.activeNodeIds.size - overlap;
      const jaccard = unionSize > 0 ? overlap / unionSize : 0;
      if (jaccard >= 0.85 && cand.activeNodeIds.size > 1) {
        cand.scenario.parentFlowId = earlier.scenario.id;
        cand.scenario.variantLabel = getCleanNodeTitle(cand.seed.triggerNode);
        earlier.scenario.variantIds = earlier.scenario.variantIds ?? [];
        if (!earlier.scenario.variantIds.includes(cand.scenario.id)) {
          earlier.scenario.variantIds.push(cand.scenario.id);
        }
        break;
      }
    }
  }
  const candById = new Map(accepted.map((c) => [c.scenario.id, c]));
  const primaryByTriggerNode = /* @__PURE__ */ new Map();
  for (const cand of accepted) {
    if (!cand.scenario.parentFlowId) {
      primaryByTriggerNode.set(cand.seed.triggerNode.id, cand);
    }
  }
  for (const cand of accepted) {
    const srcFlow = cand.scenario;
    const srcEffectivePrimaryId = srcFlow.parentFlowId ?? srcFlow.id;
    const srcTriggerLayerRank = LAYER_CHRONOLOGY[cand.seed.triggerNode.layer];
    const flowContinues = /* @__PURE__ */ new Set();
    for (let stepIdx = 0; stepIdx < srcFlow.steps.length; stepIdx += 1) {
      const step = srcFlow.steps[stepIdx];
      const stepContinues = /* @__PURE__ */ new Set();
      const stepOwnedNodeIds = [step.nodeId, ...step.collaboratorNodeIds];
      if (stepIdx > 0) {
        const directTargetFlow = primaryByTriggerNode.get(step.nodeId);
        if (directTargetFlow && directTargetFlow.scenario.id !== srcEffectivePrimaryId) {
          const dstLayerRank = LAYER_CHRONOLOGY[directTargetFlow.seed.triggerNode.layer];
          if (srcTriggerLayerRank <= dstLayerRank) {
            stepContinues.add(directTargetFlow.scenario.id);
          }
        }
      }
      for (const ownerNid of stepOwnedNodeIds) {
        for (const outEdge of activeOutEdges.get(ownerNid) ?? []) {
          if (outEdge.kind === "imports") {
            continue;
          }
          const targetNode = nodeById.get(outEdge.target);
          if (!targetNode) continue;
          const candidateTargets = targetNode.kind === "interface" ? implsByInterface.get(targetNode.id) ?? [] : [targetNode];
          for (const concreteDst of candidateTargets) {
            const dstPrimary = primaryByTriggerNode.get(concreteDst.id);
            if (!dstPrimary || dstPrimary.scenario.id === srcEffectivePrimaryId) {
              continue;
            }
            const dstLayerRank = LAYER_CHRONOLOGY[dstPrimary.seed.triggerNode.layer];
            if (srcTriggerLayerRank <= dstLayerRank || outEdge.label === "HTTP API request") {
              stepContinues.add(dstPrimary.scenario.id);
            }
          }
        }
      }
      if (stepContinues.size > 0) {
        step.continuesInto = Array.from(stepContinues);
        for (const dstId of stepContinues) {
          flowContinues.add(dstId);
          const dstCand = candById.get(dstId);
          if (dstCand && !srcFlow.parentFlowId) {
            dstCand.scenario.calledFrom = dstCand.scenario.calledFrom ?? [];
            if (!dstCand.scenario.calledFrom.includes(srcFlow.id)) {
              dstCand.scenario.calledFrom.push(srcFlow.id);
            }
          }
        }
      }
    }
    if (flowContinues.size > 0) {
      srcFlow.continuesInto = Array.from(flowContinues);
    }
    const contained = Array.from(
      /* @__PURE__ */ new Set([...srcFlow.variantIds ?? [], ...flowContinues])
    ).filter((id) => id !== srcFlow.id && id !== srcFlow.parentFlowId);
    if (contained.length > 0) {
      srcFlow.subFlowIds = contained;
    }
  }
  const computeTransitiveReach = (flowId, seen = /* @__PURE__ */ new Set()) => {
    const out = /* @__PURE__ */ new Set();
    if (seen.has(flowId)) return out;
    seen.add(flowId);
    const cand = candById.get(flowId);
    if (!cand) return out;
    for (const nid of cand.allCoveredNodeIds) {
      const n = nodeById.get(nid);
      if (n && n.kind !== "external" && n.kind !== "interface" && n.diffStatus !== "removed" && !isPureContractOrFixtureModule(n)) {
        out.add(nid);
      }
    }
    for (const vid of cand.scenario.variantIds ?? []) {
      for (const nid of computeTransitiveReach(vid, seen)) {
        out.add(nid);
      }
    }
    for (const nextId of cand.scenario.continuesInto ?? []) {
      for (const nid of computeTransitiveReach(nextId, seen)) {
        out.add(nid);
      }
    }
    return out;
  };
  for (const cand of accepted) {
    cand.scenario.reachedModuleCount = computeTransitiveReach(
      cand.scenario.id
    ).size;
  }
  const journeyDepthById = /* @__PURE__ */ new Map();
  const resolveDepth = (flowId, stack = /* @__PURE__ */ new Set()) => {
    if (journeyDepthById.has(flowId)) {
      return journeyDepthById.get(flowId);
    }
    if (stack.has(flowId)) return 0;
    stack.add(flowId);
    const cand = candById.get(flowId);
    if (!cand) return 0;
    const effectiveId = cand.scenario.parentFlowId ?? flowId;
    if (effectiveId !== flowId) {
      const d = resolveDepth(effectiveId, stack);
      journeyDepthById.set(flowId, d);
      return d;
    }
    const callers = cand.scenario.calledFrom ?? [];
    if (callers.length === 0) {
      journeyDepthById.set(flowId, 0);
      return 0;
    }
    let minCallerDepth = Infinity;
    for (const callerId of callers) {
      minCallerDepth = Math.min(minCallerDepth, resolveDepth(callerId, stack));
    }
    const depth = Number.isFinite(minCallerDepth) ? minCallerDepth + 1 : 0;
    journeyDepthById.set(flowId, depth);
    return depth;
  };
  const resolveJourneyRoot = (flowId, stack = /* @__PURE__ */ new Set()) => {
    if (stack.has(flowId)) return flowId;
    stack.add(flowId);
    const cand = candById.get(flowId);
    if (!cand) return flowId;
    if (cand.scenario.parentFlowId) {
      return resolveJourneyRoot(cand.scenario.parentFlowId, stack);
    }
    const callers = cand.scenario.calledFrom ?? [];
    if (callers.length === 0) {
      return flowId;
    }
    const bestCaller = [...callers].sort(
      (a, b) => (candById.get(b)?.scenario.reachedModuleCount ?? 0) - (candById.get(a)?.scenario.reachedModuleCount ?? 0)
    )[0];
    return bestCaller ? resolveJourneyRoot(bestCaller, stack) : flowId;
  };
  for (const cand of accepted) {
    resolveDepth(cand.scenario.id);
    cand.scenario.journeyRootId = resolveJourneyRoot(cand.scenario.id);
  }
  for (const bootNode of nonTrivialCodeNodes) {
    if (!bootNode.isBootstrapRoot) continue;
    for (const outEdge of activeOutEdges.get(bootNode.id) ?? []) {
      const mountedFlow = primaryByTriggerNode.get(outEdge.target);
      if (mountedFlow && mountedFlow.scenario.steps[0]) {
        const entryStep = mountedFlow.scenario.steps[0];
        if (entryStep.nodeId !== bootNode.id && !entryStep.collaboratorNodeIds.includes(bootNode.id)) {
          entryStep.collaboratorNodeIds.unshift(bootNode.id);
        }
        mountedFlow.allCoveredNodeIds.add(bootNode.id);
      }
    }
  }
  for (const cand of accepted) {
    for (const step of cand.scenario.steps) {
      let stepExpanded = true;
      const stepNodes = /* @__PURE__ */ new Set([
        step.nodeId,
        ...step.collaboratorNodeIds
      ]);
      while (stepExpanded) {
        stepExpanded = false;
        for (const ownerId of Array.from(stepNodes)) {
          for (const outEdge of activeOutEdges.get(ownerId) ?? []) {
            const dst = nodeById.get(outEdge.target);
            if (dst && dst.diffStatus !== "removed" && dst.kind !== "external" && dst.kind !== "interface" && !dst.isBarrel && !dst.triggerKind && !isPureContractOrFixtureModule(dst) && !stepNodes.has(dst.id) && !cand.activeNodeIds.has(dst.id)) {
              stepNodes.add(dst.id);
              step.collaboratorNodeIds.push(dst.id);
              cand.allCoveredNodeIds.add(dst.id);
              stepExpanded = true;
            }
          }
        }
      }
    }
  }
  const globallyCoveredSet = /* @__PURE__ */ new Set();
  for (const cand of accepted) {
    for (const nid of cand.allCoveredNodeIds) {
      globallyCoveredSet.add(nid);
    }
  }
  const activeInboundFromMap = /* @__PURE__ */ new Map();
  for (const e of edges) {
    if (e.diffStatus === "removed" || e.kind === "implements" || e.kind === "external_io" || e.source === e.target) {
      continue;
    }
    const src = nodeById.get(e.source);
    if (!src || src.diffStatus === "removed" || src.isBarrel) continue;
    const list = activeInboundFromMap.get(e.target) ?? [];
    if (!list.includes(src.name)) {
      list.push(src.name);
    }
    activeInboundFromMap.set(e.target, list);
  }
  const coveredModuleIds = [];
  const unreachedModules = [];
  for (const mod of nonTrivialCodeNodes) {
    if (globallyCoveredSet.has(mod.id)) {
      coveredModuleIds.push(mod.id);
    } else {
      const inboundCallers = activeInboundFromMap.get(mod.id) ?? [];
      const hasAnyEdge = inboundCallers.length > 0 || (activeOutEdges.get(mod.id)?.length ?? 0) > 0;
      const reason = mod.layer === "shared" ? "utility_or_config" : hasAnyEdge ? "unwired_component" : "isolated_module";
      const evidence = inboundCallers.length === 0 ? t("fallback.journeys.unreached.noCallers") : t("fallback.journeys.unreached.referencedOnly", { callers: inboundCallers.slice(0, 2).join(", ") });
      unreachedModules.push({
        nodeId: mod.id,
        name: mod.name,
        displayName: getCleanNodeTitle(mod),
        filePath: mod.filePath,
        layer: mod.layer,
        kind: mod.kind,
        diffStatus: mod.diffStatus,
        reason,
        evidence
      });
    }
  }
  const orderedPrimaries = accepted.filter((c) => !c.scenario.parentFlowId).sort((a, b) => {
    const infA = a.scenario.inferred ? 1 : 0;
    const infB = b.scenario.inferred ? 1 : 0;
    if (infA !== infB) return infA - infB;
    const depthA = journeyDepthById.get(a.scenario.id) ?? 0;
    const depthB = journeyDepthById.get(b.scenario.id) ?? 0;
    if (depthA !== depthB) return depthA - depthB;
    const reachA = a.scenario.reachedModuleCount ?? 0;
    const reachB = b.scenario.reachedModuleCount ?? 0;
    if (reachA !== reachB) return reachB - reachA;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.scenario.steps.length - a.scenario.steps.length;
  });
  const finalScenarios = [];
  const emittedIds = /* @__PURE__ */ new Set();
  for (const primary of orderedPrimaries) {
    if (emittedIds.has(primary.scenario.id)) continue;
    emittedIds.add(primary.scenario.id);
    finalScenarios.push(primary.scenario);
    for (const varId of primary.scenario.variantIds ?? []) {
      const varCand = candById.get(varId);
      if (varCand && !emittedIds.has(varCand.scenario.id)) {
        emittedIds.add(varCand.scenario.id);
        finalScenarios.push(varCand.scenario);
      }
    }
  }
  for (const cand of accepted) {
    if (!emittedIds.has(cand.scenario.id)) {
      emittedIds.add(cand.scenario.id);
      finalScenarios.push(cand.scenario);
    }
  }
  const rankedScenarios = finalScenarios.map((sc, idx) => ({
    ...sc,
    rank: idx + 1
  }));
  return {
    scenarios: rankedScenarios,
    flowCoverage: {
      totalNonTrivialModules: nonTrivialCodeNodes.length,
      coveredModuleIds,
      coveredCount: coveredModuleIds.length,
      unreachedModules,
      detectedEntrypointCount,
      synthesizedFlowCount: rankedScenarios.length
    }
  };
}
var TRIGGER_PRIORITY, LAYER_CHRONOLOGY, EDGE_KIND_WEIGHT, ACRONYMS3, LOW_SIGNAL_METHOD_PATTERN;
var init_scenario_synthesizer = __esm({
  "src/core/scenario-synthesizer.ts"() {
    "use strict";
    init_i18n();
    init_polyglot_parser();
    TRIGGER_PRIORITY = {
      ui_action: 1,
      http_route: 2,
      cli_command: 3,
      mcp_tool: 4,
      event_consumer: 5,
      scheduled_job: 6,
      orchestrator: 7
    };
    LAYER_CHRONOLOGY = {
      presentation: 0,
      api: 1,
      application: 2,
      domain: 3,
      infrastructure: 4,
      shared: 5,
      external: 6
    };
    EDGE_KIND_WEIGHT = {
      layer_bypass: 0,
      calls: 1,
      injects: 2,
      imports: 3,
      external_io: 4,
      implements: 5
    };
    ACRONYMS3 = /* @__PURE__ */ new Set([
      "sql",
      "http",
      "sse",
      "mcp",
      "cli",
      "api",
      "ui",
      "ai",
      "pr",
      "db",
      "io",
      "id",
      "url",
      "sku",
      "adx"
    ]);
    LOW_SIGNAL_METHOD_PATTERN = /^(?:super|constructor|__init__|__new__|__repr__|__str__|entrypoint|main|init|dispose|destroy|close|valueOf|toLocaleString|toString|toJSON|fromJSON|toObject|serialize\w*|deserialize\w*|stringify\w*|parseJson\w*|readJson\w*|writeJson\w*|sendJson|stop\w*|setup\w*|clear\w*|getSnapshot|getPending\w*|addPinned\w*|removePinned\w*|render\w*|on[A-Z]\w*|is[A-Z]\w*|has[A-Z]\w*|as[A-Z]\w*)$/;
  }
});

// src/core/target-resolver.ts
import fs15 from "node:fs";
import os8 from "node:os";
import path20 from "node:path";
function parseTargetInput(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed === ".") {
    return { kind: "local" };
  }
  const forgeParsed = parseForgeUrlOrRemote(trimmed);
  if (forgeParsed) {
    if (forgeParsed.targetKind === "pr") {
      return {
        kind: "pr",
        forge: forgeParsed.forge,
        prNumber: forgeParsed.prNumber
      };
    }
    if (forgeParsed.targetKind === "compare") {
      return {
        kind: "compare",
        forge: forgeParsed.forge,
        baseRef: forgeParsed.baseRef,
        headRef: forgeParsed.headRef
      };
    }
    return {
      kind: "branch",
      forge: forgeParsed.forge,
      branchName: forgeParsed.branchName
    };
  }
  const qualifiedPrMatch = trimmed.match(
    /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/
  );
  if (qualifiedPrMatch) {
    const [, owner, repo, numStr] = qualifiedPrMatch;
    const webUrl = `https://github.com/${owner}/${repo}`;
    return {
      kind: "pr",
      forge: {
        provider: "github",
        host: "github.com",
        ownerOrOrg: owner,
        repoName: repo,
        fullName: `${owner}/${repo}`,
        webUrl,
        cloneUrl: `${webUrl}.git`
      },
      prNumber: Number.parseInt(numStr, 10)
    };
  }
  const localPrMatch = trimmed.match(/^(?:pr[:/\s#]*)?#(\d+)$/i) ?? trimmed.match(/^pr[:/\s]+(\d+)$/i);
  if (localPrMatch) {
    return {
      kind: "pr",
      prNumber: Number.parseInt(localPrMatch[1], 10)
    };
  }
  if (!fs15.existsSync(trimmed) && /^[^\s\\]+?\.\.\.[^\s\\]+$/.test(trimmed)) {
    const [baseRef, headRef] = trimmed.split("...");
    return {
      kind: "compare",
      baseRef,
      headRef
    };
  }
  if (trimmed.startsWith("branch:")) {
    return {
      kind: "branch",
      branchName: trimmed.slice("branch:".length).trim()
    };
  }
  return {
    kind: "local",
    localPath: trimmed
  };
}
async function ensureCachedRemoteRepo(forge, cacheRoot) {
  const safeSlug = `${forge.provider}__${forge.host}__${forge.fullName}`.replace(
    /[^A-Za-z0-9_.-]/g,
    "__"
  );
  const targetDir = path20.join(cacheRoot, safeSlug);
  fs15.mkdirSync(cacheRoot, { recursive: true });
  if (!fs15.existsSync(path20.join(targetDir, ".git"))) {
    const gitClone = await runCmd(
      "git",
      ["clone", "--filter=blob:none", forge.cloneUrl, targetDir],
      cacheRoot,
      9e4
    );
    if (gitClone.code !== 0) {
      if (forge.provider === "github") {
        const ghClone = await runCmd(
          "gh",
          ["repo", "clone", forge.fullName, targetDir, "--", "--filter=blob:none"],
          cacheRoot,
          9e4
        );
        if (ghClone.code === 0) {
          return targetDir;
        }
      }
      throw new Error(
        `Failed to clone ${forge.fullName}: ${gitClone.stderr || "Authentication or network error"}`
      );
    }
  } else {
    await runCmd("git", ["fetch", "origin", "--prune"], targetDir, 3e4);
  }
  return targetDir;
}
async function fetchPrDetailsAndRefs(repoPath, forge, prNumber) {
  let metadata = await fetchForgePullRequestMetadata(repoPath, forge, prNumber);
  const localPrRef = `refs/molecode/pr-${prNumber}`;
  let resolvedHeadRef;
  if (forge.provider === "azdo" && metadata?.headRefName) {
    const fetchAzBranch = await runCmd(
      "git",
      ["fetch", "origin", `+refs/heads/${metadata.headRefName}:${localPrRef}`],
      repoPath,
      3e4
    );
    if (fetchAzBranch.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }
  if (!resolvedHeadRef) {
    const fetchGhPr = await runCmd(
      "git",
      ["fetch", "origin", `+pull/${prNumber}/head:${localPrRef}`],
      repoPath,
      3e4
    );
    if (fetchGhPr.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }
  if (!resolvedHeadRef) {
    const fetchAzMerge = await runCmd(
      "git",
      ["fetch", "origin", `+refs/pull/${prNumber}/merge:${localPrRef}`],
      repoPath,
      3e4
    );
    if (fetchAzMerge.code === 0) {
      resolvedHeadRef = localPrRef;
    }
  }
  if (!resolvedHeadRef && metadata?.headRefName) {
    await runCmd("git", ["fetch", "origin", metadata.headRefName], repoPath, 2e4);
    for (const candidate of [`origin/${metadata.headRefName}`, metadata.headRefName]) {
      const check = await runCmd("git", ["rev-parse", "--verify", candidate], repoPath);
      if (check.code === 0) {
        resolvedHeadRef = candidate;
        break;
      }
    }
  }
  if (!resolvedHeadRef) {
    const existing = await runCmd("git", ["rev-parse", "--verify", localPrRef], repoPath);
    if (existing.code === 0) {
      resolvedHeadRef = localPrRef;
    } else {
      throw new Error(`Unable to fetch or resolve Pull Request #${prNumber} Git ref.`);
    }
  }
  const baseBranch = metadata?.baseRefName ?? await detectDefaultBranch(repoPath);
  await runCmd("git", ["fetch", "origin", baseBranch], repoPath, 2e4);
  let resolvedBaseRef = baseBranch;
  const checkOriginBase = await runCmd(
    "git",
    ["rev-parse", "--verify", `origin/${baseBranch}`],
    repoPath
  );
  if (checkOriginBase.code === 0) {
    resolvedBaseRef = `origin/${baseBranch}`;
  }
  if (!metadata) {
    const fallbackUrl = forge.provider === "azdo" ? `${forge.webUrl}/pullrequest/${prNumber}` : forge.provider === "github" ? `${forge.webUrl}/pull/${prNumber}` : `#${prNumber}`;
    metadata = {
      number: prNumber,
      title: `Pull Request #${prNumber}`,
      author: "unknown",
      state: "OPEN",
      headRefName: resolvedHeadRef,
      baseRefName: baseBranch,
      url: fallbackUrl
    };
  }
  return {
    headRef: resolvedHeadRef,
    baseRef: resolvedBaseRef,
    metadata
  };
}
async function resolveGitRef(repoPath, refName) {
  const direct = await runCmd("git", ["rev-parse", "--verify", refName], repoPath);
  if (direct.code === 0) {
    return refName;
  }
  const remoteRef = `origin/${refName}`;
  const remoteCheck = await runCmd("git", ["rev-parse", "--verify", remoteRef], repoPath);
  if (remoteCheck.code === 0) {
    return remoteRef;
  }
  await runCmd("git", ["fetch", "origin", refName], repoPath, 2e4);
  const afterFetch = await runCmd("git", ["rev-parse", "--verify", remoteRef], repoPath);
  if (afterFetch.code === 0) {
    return remoteRef;
  }
  throw new Error(`Git ref '${refName}' not found in ${repoPath}`);
}
async function resolveTarget(options) {
  const cwd = path20.resolve(options.cwd ?? process.cwd());
  const cacheDir = options.cacheDir ?? path20.join(os8.homedir(), ".molecode", "repos");
  let rawInput = options.input?.trim() ?? "";
  if (!rawInput && options.pr !== void 0) {
    rawInput = `#${String(options.pr).replace(/^#/, "")}`;
  }
  const parsed = parseTargetInput(rawInput);
  let repoPath = null;
  const cwdGitRoot = await resolveGitRoot(cwd);
  if (parsed.localPath) {
    repoPath = await resolveGitRoot(parsed.localPath);
    if (!repoPath) {
      const candidate = path20.resolve(cwd, parsed.localPath);
      if (fs15.existsSync(candidate) && fs15.statSync(candidate).isDirectory()) {
        repoPath = await resolveGitRoot(candidate) ?? candidate;
      } else if (cwdGitRoot) {
        const checkBranch = await runCmd(
          "git",
          ["rev-parse", "--verify", parsed.localPath],
          cwdGitRoot
        );
        const checkOriginBranch = await runCmd(
          "git",
          ["rev-parse", "--verify", `origin/${parsed.localPath}`],
          cwdGitRoot
        );
        if (checkBranch.code === 0 || checkOriginBranch.code === 0) {
          repoPath = cwdGitRoot;
          parsed.kind = "branch";
          parsed.branchName = parsed.localPath;
          parsed.localPath = void 0;
        }
      }
      if (!repoPath) {
        throw new Error(`Target path or reference not found: ${parsed.localPath}`);
      }
    }
  } else if (parsed.forge) {
    repoPath = await findMatchingLocalCheckout(parsed.forge, cwd);
    if (!repoPath) {
      repoPath = await ensureCachedRemoteRepo(parsed.forge, cacheDir);
    }
  } else {
    repoPath = cwdGitRoot ?? cwd;
  }
  const detectedForge = await detectRepoForge(repoPath);
  const forge = parsed.forge ?? (detectedForge.provider !== "local" ? detectedForge : buildLocalForgeRef(repoPath));
  const githubHost = forge.provider === "github" ? forge.host : "github.com";
  const repoFullName = forge.provider !== "local" ? forge.fullName : void 0;
  const repoName = forge.repoName || path20.basename(repoPath);
  const defaultBranch = await detectDefaultBranch(repoPath);
  const currentBranch = await getCurrentBranch(repoPath);
  const availableBranches = await listBranches(repoPath, defaultBranch, currentBranch);
  const openPullRequests = await listForgeOpenPullRequests(repoPath, forge);
  if (parsed.kind === "pr" && parsed.prNumber !== void 0) {
    const prData = await fetchPrDetailsAndRefs(repoPath, forge, parsed.prNumber);
    return {
      rawInput: rawInput || `#${parsed.prNumber}`,
      kind: "pr",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: prData.baseRef,
      headRef: prData.headRef,
      displayLabel: `PR #${prData.metadata.number}: ${prData.metadata.title}`,
      prMetadata: prData.metadata,
      availableBranches,
      openPullRequests
    };
  }
  if (parsed.kind === "compare" && parsed.baseRef && parsed.headRef || options.kind === "compare" && options.base && options.branch) {
    const baseInput = parsed.baseRef ?? options.base ?? defaultBranch;
    const headInput = parsed.headRef ?? options.branch ?? currentBranch;
    const resolvedBase = await resolveGitRef(repoPath, baseInput);
    const resolvedHead = await resolveGitRef(repoPath, headInput);
    return {
      rawInput: rawInput || `${baseInput}...${headInput}`,
      kind: "compare",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: resolvedBase,
      headRef: resolvedHead,
      branchName: headInput,
      displayLabel: `${baseInput} \u2190 ${headInput}`,
      availableBranches,
      openPullRequests
    };
  }
  const requestedBranch = parsed.branchName ?? options.branch;
  if (parsed.kind === "branch" || options.kind === "branch" || requestedBranch) {
    const branchToLoad = requestedBranch ?? defaultBranch;
    const resolvedHead = await resolveGitRef(repoPath, branchToLoad);
    const baseCandidate = options.base ?? defaultBranch;
    let resolvedBase;
    if (options.base !== "none") {
      try {
        const candidateRef = await resolveGitRef(repoPath, baseCandidate);
        if (candidateRef !== resolvedHead && branchToLoad !== baseCandidate) {
          resolvedBase = candidateRef;
        }
      } catch {
        resolvedBase = void 0;
      }
    }
    return {
      rawInput: rawInput || branchToLoad,
      kind: "branch",
      repoPath,
      repoName,
      forge,
      repoFullName,
      githubHost,
      defaultBranch,
      currentBranch,
      baseRef: resolvedBase,
      headRef: resolvedHead,
      branchName: branchToLoad,
      displayLabel: resolvedBase ? `Branch ${branchToLoad} (vs ${baseCandidate})` : `Branch ${branchToLoad}`,
      availableBranches,
      openPullRequests
    };
  }
  const hasCommit = await hasHeadCommit(repoPath);
  return {
    rawInput: rawInput || repoPath,
    kind: "working",
    repoPath,
    repoName,
    forge,
    repoFullName,
    githubHost,
    defaultBranch,
    currentBranch,
    baseRef: hasCommit ? options.base ?? "HEAD" : void 0,
    headRef: "WORKING",
    branchName: currentBranch,
    displayLabel: `${repoName} (Working Tree on ${currentBranch})`,
    availableBranches,
    openPullRequests
  };
}
var init_target_resolver = __esm({
  "src/core/target-resolver.ts"() {
    "use strict";
    init_forge();
    init_git_utils();
  }
});

// src/core/engine.ts
var engine_exports = {};
__export(engine_exports, {
  MoleCodeEngine: () => MoleCodeEngine
});
import { randomUUID as randomUUID4 } from "node:crypto";
import { EventEmitter } from "node:events";
import fs16 from "node:fs";
import path21 from "node:path";
function cleanHumanSentence(raw) {
  const stripped = raw.replace(/!\[[^\]]*]\([^)]*\)/g, "").replace(/\[([^\]]+)]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "").replace(/`+/g, "").replace(/\*\*|__/g, "").replace(/\s+/g, " ").trim();
  if (!stripped) return "";
  const firstSentence2 = stripped.match(/^(.{18,165}?[.!?])(?:\s|$)/)?.[1] ?? stripped.slice(0, 160);
  return firstSentence2.endsWith(".") || firstSentence2.endsWith("!") || firstSentence2.endsWith("?") ? firstSentence2 : `${firstSentence2}.`;
}
function readProjectDescription(repoPath, repoName) {
  try {
    const pkgPath = path21.join(repoPath, "package.json");
    if (fs16.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs16.readFileSync(pkgPath, "utf8"));
      if (typeof pkg.description === "string" && pkg.description.trim().length >= 16) {
        return `${repoName} \u2014 ${cleanHumanSentence(pkg.description)}`;
      }
    }
  } catch {
  }
  try {
    const readmeCandidates = ["README.md", "readme.md", "Readme.md"];
    for (const name of readmeCandidates) {
      const p = path21.join(repoPath, name);
      if (!fs16.existsSync(p)) continue;
      const lines = fs16.readFileSync(p, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("![") || trimmed.startsWith("[![") || trimmed.startsWith(">") || trimmed.startsWith("```") || trimmed.startsWith("|") || trimmed.startsWith("-")) {
          continue;
        }
        const cleaned = cleanHumanSentence(trimmed);
        if (cleaned.length >= 24) {
          return cleaned.toLowerCase().startsWith(repoName.toLowerCase()) ? cleaned : `${repoName} \u2014 ${cleaned}`;
        }
      }
    }
  } catch {
  }
  return "";
}
function extractHumanProjectPurpose(description, repoName, scenarios, t) {
  if (description && isWrittenIn(description, t.language)) return description;
  const inSentence2 = (title) => title.charAt(0).toLowerCase() !== title.charAt(0).toUpperCase() ? title.toLowerCase() : title;
  const primaryTitles = scenarios.filter((s) => !s.parentFlowId).slice(0, 3).map((s) => inSentence2(s.title.replace(/\s+/g, " ").trim()));
  if (primaryTitles.length >= 2) {
    return t("fallback.system.handlesTwo", { repo: repoName, first: primaryTitles[0], second: primaryTitles[1] });
  }
  if (primaryTitles.length === 1) {
    return t("fallback.system.runsOne", { repo: repoName, first: primaryTitles[0] });
  }
  return "";
}
var MoleCodeEngine;
var init_engine = __esm({
  "src/core/engine.ts"() {
    "use strict";
    init_agent_bridge();
    init_ai_enricher();
    init_diff_engine();
    init_architecture_clustering();
    init_architecture_model();
    init_architecture_operation();
    init_flow_synthesizer();
    init_git_utils();
    init_improvements();
    init_map_layers();
    init_scenario_synthesizer();
    init_target_resolver();
    init_language();
    init_ai_provider();
    init_settings_store();
    init_i18n();
    MoleCodeEngine = class extends EventEmitter {
      currentTargetOpts;
      snapshot = null;
      /** Last snapshot `refresh` emitted and its content, to skip emitting identical ones. */
      lastRefreshSnapshot = null;
      lastRefreshContentKey = "";
      pinnedChanges = [];
      activeAgentRun;
      watcher = null;
      debounceTimer = null;
      watchEnabled;
      forceWorkers;
      questionRunner;
      changeApplier;
      aiCompleteFn;
      fixedLanguage;
      prefetchOption;
      analysis;
      architecture;
      latestArchitectureEvidence;
      /** Signature (with language) of the semantic explanations the snapshot on screen should carry. */
      currentSemanticSignature = "";
      architectureRuns = /* @__PURE__ */ new Map();
      architectureFailures = /* @__PURE__ */ new Set();
      semanticRuns = /* @__PURE__ */ new Map();
      disposed = false;
      constructor(options = {}) {
        super();
        this.currentTargetOpts = options.initialTarget ?? { cwd: process.cwd() };
        this.watchEnabled = options.watch ?? true;
        this.forceWorkers = options.forceWorkers;
        this.questionRunner = options.questionRunner;
        this.changeApplier = options.changeApplier;
        this.aiCompleteFn = options.aiCompleteFn;
        this.fixedLanguage = options.language;
        this.prefetchOption = options.prefetchLanguages;
      }
      /** The language explanations are written in now: the fixed option, else the settings. */
      getLanguage() {
        return this.fixedLanguage ?? resolvePreferredLanguage(loadSettings().preferences.language);
      }
      async initialize() {
        const snap = await this.refresh();
        if (this.watchEnabled) {
          this.setupWatcher(snap.target.repoPath);
        }
        return snap;
      }
      async loadTarget(opts) {
        this.currentTargetOpts = {
          ...this.currentTargetOpts,
          ...opts
        };
        const snap = await this.refresh();
        if (this.watchEnabled) {
          this.setupWatcher(snap.target.repoPath);
        }
        return snap;
      }
      async getSnapshot() {
        if (!this.snapshot) {
          return this.initialize();
        }
        return this.snapshot;
      }
      async refresh() {
        const analysis = await this.analyze();
        const view = this.buildView(analysis, this.getLanguage());
        return this.present(view, { skipIfUnchanged: true });
      }
      /**
       * Shows the explanations in another language without analysing the code again: the prose is
       * re-derived from the current analysis, taken from that language's caches when it was explained
       * before, else written by the localized fallback and published at once while the AI text in
       * that language streams in over later snapshots. Without a language it follows the settings.
       */
      async switchLanguage(language) {
        if (language && this.fixedLanguage) this.fixedLanguage = language;
        const target = language ?? this.getLanguage();
        if (!this.analysis) return this.refresh();
        if (this.snapshot && this.snapshot.language === target) return this.snapshot;
        return this.present(this.buildView(this.analysis, target), { skipIfUnchanged: false });
      }
      /** Reads the code: resolves the target, parses and builds the graph. Language-free. */
      async analyze() {
        const resolvedTarget = await resolveTarget(this.currentTargetOpts);
        const [analysis, capabilities] = await Promise.all([
          analyzeRepositoryGraph(resolvedTarget, {
            forceWorkers: this.forceWorkers
          }),
          detectEnvironmentCapabilities(resolvedTarget.repoPath, resolvedTarget.forge)
        ]);
        this.analysis = {
          target: resolvedTarget,
          capabilities,
          graph: analysis.graph,
          parsedHeadFiles: analysis.parsedHeadFiles,
          proseContext: analysis.proseContext,
          productNames: readProductNames(resolvedTarget.repoPath),
          projectDescription: readProjectDescription(resolvedTarget.repoPath, resolvedTarget.repoName),
          prefetchScheduled: false
        };
        this.emit("analysis", { target: resolvedTarget });
        return this.analysis;
      }
      /**
       * Everything the map says, in one language, derived from an analysis without touching it: the
       * graph is copied, its prose written in that language, and the flows, improvements, architecture
       * and cached AI explanations for that language are laid over it. Nothing is published here.
       */
      buildView(analysis, language) {
        const t = createTranslator(language);
        const resolvedTarget = analysis.target;
        const graph = structuredClone(analysis.graph);
        localizeGraphProse(graph, analysis.proseContext, language);
        const mainFlow = synthesizeMainSystemFlow(
          resolvedTarget.repoName,
          graph.nodes,
          graph.edges,
          language
        );
        const improvements = detectImprovements(
          graph.nodes,
          graph.edges,
          mainFlow.stages,
          analysis.parsedHeadFiles,
          graph.allFilePaths,
          language
        );
        const nodeImpMap = new Map(graph.nodes.map((n) => [n.id, n.improvementIds]));
        for (const sf of mainFlow.subFlows) {
          const sfImps = /* @__PURE__ */ new Set();
          for (const nid of sf.nodeIds) {
            for (const impId of nodeImpMap.get(nid) ?? []) {
              sfImps.add(impId);
            }
          }
          sf.improvementIds = Array.from(sfImps);
        }
        const { scenarios, flowCoverage } = synthesizeScenariosWithCoverage(
          resolvedTarget.repoName,
          graph.nodes,
          graph.edges,
          { productNames: analysis.productNames, language }
        );
        const groundedPurpose = extractHumanProjectPurpose(
          analysis.projectDescription,
          resolvedTarget.repoName,
          scenarios,
          t
        );
        if (groundedPurpose) {
          mainFlow.narrative = groundedPurpose;
        }
        const addedNodes = graph.nodes.filter((n) => n.diffStatus === "added").length;
        const modifiedNodes = graph.nodes.filter((n) => n.diffStatus === "modified").length;
        const removedNodes = graph.nodes.filter((n) => n.diffStatus === "removed").length;
        const blastRadiusNodes = graph.nodes.filter((n) => n.inBlastRadius).length;
        let snapshot = {
          generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
          language,
          target: resolvedTarget,
          capabilities: analysis.capabilities,
          stats: {
            totalFiles: graph.totalFiles,
            totalNodes: graph.nodes.length,
            totalEdges: graph.edges.length,
            addedNodes,
            modifiedNodes,
            removedNodes,
            blastRadiusNodes,
            improvementsCount: improvements.length
          },
          mainFlow,
          nodes: graph.nodes,
          edges: graph.edges,
          subsystems: graph.subsystems,
          scenarios,
          flowCoverage,
          improvements,
          pinnedChanges: [...this.pinnedChanges],
          activeAgentRun: this.activeAgentRun
        };
        const evidence = collectArchitectureEvidence(snapshot);
        if (analysis.projectDescription) evidence.projectPurpose = analysis.projectDescription;
        const architecture = loadCachedArchitecture(evidence) ?? buildDeterministicArchitecture(evidence);
        const semanticSignature = computeSemanticSignature(snapshot);
        const enrichment = loadCachedSemanticEnrichment(semanticSignature);
        const plain = snapshot;
        if (enrichment) snapshot = applySemanticEnrichmentToSnapshot(snapshot, enrichment);
        return { analysis, language, plain, snapshot, evidence, architecture, semanticSignature, enriched: Boolean(enrichment) };
      }
      /**
       * Makes a view the one on screen: its architecture and snapshot are published at once, and the
       * AI explanations it does not have yet start in the background and stream in when they land.
       */
      present(view, options) {
        this.latestArchitectureEvidence = view.evidence;
        this.architecture = view.architecture;
        this.currentSemanticSignature = view.semanticSignature;
        const primary = [];
        if (this.aiAvailable(view.analysis)) {
          if (view.architecture.source === "deterministic") {
            primary.push(this.refineArchitectureInBackground(view.evidence, view.analysis.target.repoPath));
          }
          if (!view.enriched) primary.push(this.enrichInBackground(view.plain, view.semanticSignature));
        }
        this.schedulePrefetch(view.analysis, primary);
        const composed = this.compose(view.snapshot);
        const contentKey = JSON.stringify({ ...composed, generatedAt: void 0 });
        if (options.skipIfUnchanged && this.snapshot !== null && this.snapshot === this.lastRefreshSnapshot && contentKey === this.lastRefreshContentKey) {
          return this.snapshot;
        }
        this.snapshot = composed;
        this.lastRefreshSnapshot = composed;
        this.lastRefreshContentKey = contentKey;
        this.emit("snapshot", composed);
        return composed;
      }
      aiAvailable(analysis) {
        return Boolean(this.aiCompleteFn) || this.watchEnabled && analysis.capabilities.agents.preferredProvider !== "deterministic-structural";
      }
      /**
       * One semantic enrichment per snapshot signature (which includes the language), shared by
       * whoever asks for it: what it writes is published only while that signature is on screen.
       */
      enrichInBackground(snapshot, signature, concurrency) {
        const running = this.semanticRuns.get(signature);
        if (running) return running;
        const run = runBackgroundSemanticEnrichment(snapshot, signature, {
          completeFn: this.aiCompleteFn,
          concurrency,
          onPartialSnapshot: (partialSnap) => {
            if (this.currentSemanticSignature === signature) this.publish(partialSnap);
          }
        }).catch(() => null).then((enriched) => {
          this.semanticRuns.delete(signature);
          if (enriched && this.snapshot && this.currentSemanticSignature === signature) {
            this.publish(applySemanticEnrichmentToSnapshot(this.snapshot, enriched));
          }
        });
        this.semanticRuns.set(signature, run);
        return run;
      }
      /**
       * Explains the other languages in advance, once the language on screen is done: one language at
       * a time with a single AI call in flight, each result cached for its language, so switching later
       * is a cache swap. Skipped when no AI is available or prefetching is turned off.
       */
      schedulePrefetch(analysis, primary) {
        if (analysis.prefetchScheduled || !this.prefetchEnabled(analysis)) return;
        analysis.prefetchScheduled = true;
        void Promise.allSettled(primary).then(() => this.prefetchOtherLanguages(analysis));
      }
      prefetchEnabled(analysis) {
        if (!this.aiAvailable(analysis)) return false;
        if (process.env.MOLECODE_DISABLE_BG_AI === "1" && !this.aiCompleteFn) return false;
        return this.prefetchOption ?? process.env.MOLECODE_DISABLE_LANGUAGE_PREFETCH !== "1";
      }
      async prefetchOtherLanguages(analysis) {
        for (const language of LANGUAGE_CODES) {
          if (this.disposed || this.analysis !== analysis) return;
          if (language === this.snapshot?.language) continue;
          const view = this.buildView(analysis, language);
          const work = [];
          if (view.architecture.source === "deterministic") {
            work.push(this.refineArchitectureInBackground(view.evidence, analysis.target.repoPath));
          }
          if (!view.enriched) work.push(this.enrichInBackground(view.plain, view.semanticSignature, 1));
          await Promise.allSettled(work);
        }
      }
      /** Stores and broadcasts a snapshot carrying the engine's live state (pins, agent run, architecture). */
      publish(base) {
        this.snapshot = this.compose(base);
        this.emit("snapshot", this.snapshot);
      }
      compose(base) {
        const composed = {
          ...base,
          pinnedChanges: [...this.pinnedChanges],
          activeAgentRun: this.activeAgentRun,
          architecture: this.architecture
        };
        composed.architecture = withArchitectureOverlayCounts(composed);
        composed.layers = produceAllMapLayers(composed);
        return composed;
      }
      /**
       * Runs the AI architecture operation once per module set and language, and swaps the refined
       * tree in when it lands, as long as the repository still has the same modules and that language
       * is the one on screen.
       */
      refineArchitectureInBackground(evidence, repoPath) {
        const runKey = `${evidence.signature}:${evidence.language ?? ""}`;
        const running = this.architectureRuns.get(runKey);
        if (running) return running;
        if (process.env.MOLECODE_DISABLE_BG_AI === "1" && !this.aiCompleteFn || this.architectureFailures.has(runKey)) {
          return Promise.resolve();
        }
        const run = refineArchitectureWithAi(evidence, this.aiCompleteFn ?? completePrompt, {
          cwd: repoPath,
          log: (message) => {
            if (process.env.MOLECODE_AI_LOG !== "0") process.stderr.write(`[molecode:ai] ${message}
`);
          }
        }).catch(() => null).then((model) => {
          this.architectureRuns.delete(runKey);
          if (!model) {
            this.architectureFailures.add(runKey);
            return;
          }
          const latest = this.latestArchitectureEvidence;
          if (!latest || latest.signature !== model.signature || latest.language !== evidence.language || !this.snapshot) {
            return;
          }
          this.architecture = loadCachedArchitecture(latest) ?? model;
          this.publish(this.snapshot);
        });
        this.architectureRuns.set(runKey, run);
        return run;
      }
      addPinnedChange(input) {
        const item = {
          ...input,
          id: `pin-${randomUUID4().slice(0, 8)}`,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        this.pinnedChanges.push(item);
        if (this.snapshot) this.publish(this.snapshot);
        return item;
      }
      removePinnedChange(id) {
        this.pinnedChanges = this.pinnedChanges.filter((p) => p.id !== id);
        if (this.snapshot) this.publish(this.snapshot);
      }
      clearPinnedChanges() {
        this.pinnedChanges = [];
        if (this.snapshot) this.publish(this.snapshot);
      }
      getPendingFeedback() {
        return {
          target: this.snapshot?.target.displayLabel ?? "",
          repoPath: this.snapshot?.target.repoPath ?? process.cwd(),
          pinnedChanges: [...this.pinnedChanges],
          improvements: this.snapshot?.improvements ?? []
        };
      }
      async askQuestion(req) {
        const snap = await this.getSnapshot();
        const language = isLanguageCode(req.language) ? req.language : this.getLanguage();
        return answerDeepQuestion(snap, { ...req, language }, this.questionRunner);
      }
      async applyChanges(req) {
        const snap = await this.getSnapshot();
        const result = await executeAgentChanges(
          snap,
          req,
          (progress) => {
            this.activeAgentRun = progress;
            if (this.snapshot) this.snapshot = this.compose(this.snapshot);
            this.emit("agent-progress", progress);
          },
          this.changeApplier
        );
        if (result.status === "succeeded") {
          if (!req.directInstruction && !req.improvementId) {
            this.pinnedChanges = [];
          }
          if (result.prUrl) {
            await this.loadTarget({
              cwd: snap.target.repoPath,
              input: result.prUrl
            });
          } else if (result.branchName) {
            await this.loadTarget({
              cwd: snap.target.repoPath,
              kind: "branch",
              branch: result.branchName,
              base: snap.target.defaultBranch,
              input: ""
            });
          } else {
            await this.refresh();
          }
        }
        return result;
      }
      setupWatcher(repoPath) {
        this.stopWatcher();
        if (!fs16.existsSync(repoPath)) {
          return;
        }
        try {
          this.watcher = fs16.watch(
            repoPath,
            { recursive: true },
            (_eventType, filename) => {
              if (!filename) return;
              const norm = filename.replace(/\\/g, "/");
              const isGitRef = norm === ".git/HEAD" || norm.startsWith(".git/refs/");
              if (!isGitRef && isInAnalysisIgnoredDir(norm)) {
                return;
              }
              if (this.debounceTimer) {
                clearTimeout(this.debounceTimer);
              }
              this.debounceTimer = setTimeout(() => {
                if (this.snapshot?.target.kind === "working") {
                  void this.refresh().catch(() => {
                  });
                }
              }, 350);
            }
          );
        } catch {
        }
      }
      stopWatcher() {
        if (this.debounceTimer) {
          clearTimeout(this.debounceTimer);
          this.debounceTimer = null;
        }
        if (this.watcher) {
          try {
            this.watcher.close();
          } catch {
          }
          this.watcher = null;
        }
      }
      dispose() {
        this.disposed = true;
        this.stopWatcher();
        this.removeAllListeners();
      }
    };
  }
});

// src/cli.ts
import { execFile as execFile2 } from "node:child_process";

// src/integrations/agent-tools.ts
init_settings_store();
import fs3 from "node:fs";
import os2 from "node:os";
import path3 from "node:path";
import { fileURLToPath } from "node:url";

// src/integrations/config-files.ts
import fs2 from "node:fs";
import path2 from "node:path";
function skipString(text, start) {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "\\") i += 2;
    else if (text[i] === '"') return i + 1;
    else i += 1;
  }
  return i;
}
function stripJsonComments(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      const end = skipString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (ch === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
    } else if (ch === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else if (ch === "," && /^\s*[}\]]/.test(text.slice(i + 1, i + 200).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ""))) {
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readTextIfExists(filePath) {
  return fs2.existsSync(filePath) ? fs2.readFileSync(filePath, "utf8") : void 0;
}
function readJsonConfig(filePath) {
  const raw = readTextIfExists(filePath)?.replace(/^\uFEFF/, "");
  if (raw === void 0 || raw.trim().length === 0) {
    return {};
  }
  let parsed;
  try {
    parsed = JSON.parse(stripJsonComments(raw));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Can't update ${filePath}: it isn't valid JSON (${reason}). Fix or remove the file, then try again.`
    );
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`Can't update ${filePath}: its top level isn't a JSON object.`);
  }
  return parsed;
}
function writeFileAtomically(filePath, content) {
  const target = fs2.existsSync(filePath) ? fs2.realpathSync(filePath) : filePath;
  fs2.mkdirSync(path2.dirname(target), { recursive: true });
  const existingMode = fs2.existsSync(target) ? fs2.statSync(target).mode & 511 : void 0;
  const tempPath = `${target}.molecode-${process.pid}-${Date.now()}.tmp`;
  fs2.writeFileSync(tempPath, content, { encoding: "utf8", mode: existingMode ?? 420 });
  try {
    fs2.renameSync(tempPath, target);
  } catch (error) {
    fs2.rmSync(tempPath, { force: true });
    throw error;
  }
}
function editJsonConfigEntry(filePath, containerKey, entryName, entry) {
  const original = readTextIfExists(filePath);
  const config = readJsonConfig(filePath);
  const container = isPlainObject(config[containerKey]) ? config[containerKey] : void 0;
  if (entry === void 0) {
    if (!container || !(entryName in container)) {
      return { changed: false };
    }
    delete container[entryName];
  } else {
    if (container && JSON.stringify(container[entryName]) === JSON.stringify(entry)) {
      return { changed: false };
    }
    config[containerKey] = { ...container ?? {}, [entryName]: entry };
  }
  let backupPath;
  const originalText = original?.replace(/^\uFEFF/, "");
  if (originalText !== void 0 && stripJsonComments(originalText) !== originalText) {
    backupPath = `${filePath}.molecode.bak`;
    fs2.writeFileSync(backupPath, original, "utf8");
  }
  writeFileAtomically(filePath, `${JSON.stringify(config, null, 2)}
`);
  return { changed: true, ...backupPath ? { backupPath } : {} };
}
function hasJsonConfigEntry(filePath, containerKey, entryName) {
  try {
    const container = readJsonConfig(filePath)[containerKey];
    return isPlainObject(container) && entryName in container;
  } catch {
    return false;
  }
}
function tomlTableName(line) {
  const match = /^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(?:#.*)?$/.exec(line);
  return match?.[1]?.replace(/\s*\.\s*/g, ".").replace(/["']/g, "");
}
function removeTomlTableEntry(text, table, name) {
  const own = `${table}.${name}`;
  const inlineInParent = new RegExp(`^\\s*["']?${name}["']?\\s*=`);
  const dottedAtRoot = new RegExp(`^\\s*${table}\\s*\\.\\s*["']?${name}["']?\\s*=`);
  const kept = [];
  let currentTable = "";
  let skipping = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) {
      currentTable = tomlTableName(line) ?? "";
      skipping = currentTable === own || currentTable.startsWith(`${own}.`);
    }
    const isOwnLine = skipping || currentTable === table && inlineInParent.test(line) || currentTable === "" && dottedAtRoot.test(line);
    if (!isOwnLine) {
      kept.push(line);
    }
  }
  return kept.join("\n");
}
function hasTomlTableEntry(text, table, name) {
  return removeTomlTableEntry(text, table, name) !== text.split(/\r?\n/).join("\n");
}
function tomlString(value) {
  return JSON.stringify(value);
}
function editTomlConfigEntry(filePath, table, name, block) {
  const original = readTextIfExists(filePath) ?? "";
  if (block === void 0 && !hasTomlTableEntry(original, table, name)) {
    return { changed: false };
  }
  const rest = removeTomlTableEntry(original, table, name).trimEnd();
  const next = block === void 0 ? rest.length > 0 ? `${rest}
` : "" : `${rest.length > 0 ? `${rest}

` : ""}${block.trimEnd()}
`;
  if (next === original.replace(/\r\n/g, "\n")) {
    return { changed: false };
  }
  writeFileAtomically(filePath, next);
  return { changed: true };
}

// src/integrations/agent-tools.ts
var INTEGRATION_TOOL_IDS = [
  "copilot",
  "claude-code",
  "codex",
  "cursor",
  "windsurf",
  "vscode",
  "gemini",
  "claude-desktop"
];
var MCP_SERVER_NAME = "molecode";
function appConfigDir(env) {
  if (env.platform === "win32") {
    return env.env.APPDATA?.trim() || path3.join(env.homeDir, "AppData", "Roaming");
  }
  if (env.platform === "darwin") {
    return path3.join(env.homeDir, "Library", "Application Support");
  }
  return env.env.XDG_CONFIG_HOME?.trim() || path3.join(env.homeDir, ".config");
}
function copilotHome(env) {
  return env.env.COPILOT_HOME?.trim() || path3.join(env.homeDir, ".copilot");
}
function codexHome(env) {
  return env.env.CODEX_HOME?.trim() || path3.join(env.homeDir, ".codex");
}
var TOOL_SPECS = {
  copilot: {
    id: "copilot",
    name: "GitHub Copilot",
    kind: "extension",
    configPath: (env) => path3.join(copilotHome(env), "extensions", MCP_SERVER_NAME),
    homeDirs: (env) => [copilotHome(env)],
    binaries: ["copilot"]
  },
  "claude-code": {
    id: "claude-code",
    name: "Claude Code",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path3.join(env.homeDir, ".claude.json"),
    homeDirs: (env) => [path3.join(env.homeDir, ".claude")],
    binaries: ["claude"]
  },
  codex: {
    id: "codex",
    name: "OpenAI Codex",
    kind: "mcp",
    format: "codex-toml",
    configPath: (env) => path3.join(codexHome(env), "config.toml"),
    homeDirs: (env) => [codexHome(env)],
    binaries: ["codex"]
  },
  cursor: {
    id: "cursor",
    name: "Cursor",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path3.join(env.homeDir, ".cursor", "mcp.json"),
    homeDirs: (env) => [path3.join(env.homeDir, ".cursor")],
    binaries: ["cursor", "cursor-agent"]
  },
  windsurf: {
    id: "windsurf",
    name: "Windsurf",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path3.join(env.homeDir, ".codeium", "windsurf", "mcp_config.json"),
    homeDirs: (env) => [path3.join(env.homeDir, ".codeium", "windsurf")],
    binaries: ["windsurf"]
  },
  vscode: {
    id: "vscode",
    name: "VS Code",
    kind: "mcp",
    format: "vscode-servers-json",
    configPath: (env) => path3.join(appConfigDir(env), "Code", "User", "mcp.json"),
    homeDirs: (env) => [path3.join(appConfigDir(env), "Code", "User")],
    binaries: ["code"]
  },
  gemini: {
    id: "gemini",
    name: "Gemini CLI",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path3.join(env.homeDir, ".gemini", "settings.json"),
    homeDirs: (env) => [path3.join(env.homeDir, ".gemini")],
    binaries: ["gemini"]
  },
  "claude-desktop": {
    id: "claude-desktop",
    name: "Claude Desktop",
    kind: "mcp",
    format: "mcpServers-json",
    configPath: (env) => path3.join(appConfigDir(env), "Claude", "claude_desktop_config.json"),
    homeDirs: (env) => [path3.join(appConfigDir(env), "Claude")],
    binaries: []
  }
};
var TOOL_ALIASES = {
  claude: "claude-code",
  mcp: "claude-code",
  "claude-cli": "claude-code",
  "openai-codex": "codex",
  "codex-cli": "codex",
  "cursor-agent": "cursor",
  code: "vscode",
  "vs-code": "vscode",
  "gemini-cli": "gemini",
  "github-copilot": "copilot"
};
function resolveIntegrationToolId(raw) {
  const key = raw.trim().toLowerCase();
  if (INTEGRATION_TOOL_IDS.includes(key)) {
    return key;
  }
  return TOOL_ALIASES[key];
}
function resolveEnvironment(partial) {
  const env = partial?.env ?? process.env;
  return {
    env,
    platform: partial?.platform ?? process.platform,
    homeDir: partial?.homeDir ?? (env.MOLECODE_HOME?.trim() || os2.homedir())
  };
}
function findPackageRoot() {
  let dir = path3.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i += 1) {
    if (fs3.existsSync(path3.join(dir, "package.json"))) {
      return dir;
    }
    const parent = path3.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}
function resolveMcpServerLaunch() {
  const packageRoot = findPackageRoot();
  const cliPath = path3.join(packageRoot, "dist", "cli.mjs");
  const isNpxCache = packageRoot.split(/[\\/]/).includes("_npx");
  if (fs3.existsSync(cliPath) && !isNpxCache) {
    return { command: process.execPath, args: [cliPath, "mcp"] };
  }
  const npxArgs = ["-y", "github:dvireich/MoleCode", "mcp"];
  return process.platform === "win32" ? { command: "cmd", args: ["/c", "npx", ...npxArgs] } : { command: "npx", args: npxArgs };
}
function mcpEntry(format, launch) {
  return format === "vscode-servers-json" ? { type: "stdio", command: launch.command, args: launch.args } : { command: launch.command, args: launch.args };
}
function codexTomlBlock(launch) {
  return [
    `[mcp_servers.${MCP_SERVER_NAME}]`,
    `command = ${tomlString(launch.command)}`,
    `args = [${launch.args.map(tomlString).join(", ")}]`
  ].join("\n");
}
function jsonContainerKey(format) {
  return format === "vscode-servers-json" ? "servers" : "mcpServers";
}
function isInstalled(spec, env) {
  const configPath = spec.configPath(env);
  if (spec.kind === "extension") {
    return fs3.existsSync(path3.join(configPath, "extension.mjs"));
  }
  if (spec.format === "codex-toml") {
    return fs3.existsSync(configPath) && hasTomlTableEntry(fs3.readFileSync(configPath, "utf8"), "mcp_servers", MCP_SERVER_NAME);
  }
  return hasJsonConfigEntry(configPath, jsonContainerKey(spec.format), MCP_SERVER_NAME);
}
function isDetected(spec, env) {
  return [...spec.homeDirs(env), spec.configPath(env)].some((p) => fs3.existsSync(p)) || spec.binaries.some(
    (bin) => Boolean(resolveExecutableInPath(bin, { env: env.env, platform: env.platform }))
  );
}
function getIntegrationToolStatus(id, options) {
  const spec = TOOL_SPECS[id];
  const env = resolveEnvironment(options?.environment);
  return {
    id,
    name: spec.name,
    kind: spec.kind,
    detected: isDetected(spec, env),
    installed: isInstalled(spec, env),
    configPath: spec.configPath(env)
  };
}
function listIntegrationTools(options) {
  return INTEGRATION_TOOL_IDS.map((id) => getIntegrationToolStatus(id, options));
}
function countFiles(dir) {
  let count = 0;
  for (const entry of fs3.readdirSync(dir, { withFileTypes: true })) {
    count += entry.isDirectory() ? countFiles(path3.join(dir, entry.name)) : 1;
  }
  return count;
}
function installCopilotExtensionAt(destDir, sourceDir) {
  const srcDir = sourceDir ?? path3.join(findPackageRoot(), ".github", "extensions", MCP_SERVER_NAME);
  if (!fs3.existsSync(path3.join(srcDir, "extension.mjs"))) {
    throw new Error(
      `Built Copilot extension not found at ${path3.join(srcDir, "extension.mjs")}. Run 'npm run build' first.`
    );
  }
  if (path3.resolve(srcDir) !== path3.resolve(destDir)) {
    fs3.mkdirSync(path3.dirname(destDir), { recursive: true });
    fs3.rmSync(destDir, { recursive: true, force: true });
    fs3.cpSync(srcDir, destDir, { recursive: true });
  }
  return { changed: true };
}
function editToolConfig(spec, configPath, launch) {
  if (spec.format === "codex-toml") {
    return editTomlConfigEntry(
      configPath,
      "mcp_servers",
      MCP_SERVER_NAME,
      launch ? codexTomlBlock(launch) : void 0
    );
  }
  const format = spec.format;
  return editJsonConfigEntry(
    configPath,
    jsonContainerKey(format),
    MCP_SERVER_NAME,
    launch ? mcpEntry(format, launch) : void 0
  );
}
function installIntegrationTool(id, options) {
  const spec = TOOL_SPECS[id];
  const env = resolveEnvironment(options?.environment);
  const configPath = spec.configPath(env);
  if (spec.kind === "extension") {
    installCopilotExtensionAt(configPath, options?.extensionSourceDir);
    return {
      id,
      name: spec.name,
      configPath,
      changed: true,
      message: `Installed the MoleCode Canvas extension for ${spec.name} in ${configPath} (${countFiles(configPath)} files).`
    };
  }
  const edit = editToolConfig(spec, configPath, options?.launch ?? resolveMcpServerLaunch());
  return {
    id,
    name: spec.name,
    configPath,
    changed: edit.changed,
    message: edit.changed ? `Registered the MoleCode MCP server in ${spec.name} (${configPath}).` : `MoleCode is already registered in ${spec.name} (${configPath}).`,
    ...edit.backupPath ? { backupPath: edit.backupPath } : {}
  };
}
function uninstallIntegrationTool(id, options) {
  const spec = TOOL_SPECS[id];
  const env = resolveEnvironment(options?.environment);
  const configPath = spec.configPath(env);
  let changed;
  let backupPath;
  if (spec.kind === "extension") {
    changed = fs3.existsSync(configPath);
    fs3.rmSync(configPath, { recursive: true, force: true });
  } else {
    const edit = editToolConfig(spec, configPath, void 0);
    changed = edit.changed;
    backupPath = edit.backupPath;
  }
  return {
    id,
    name: spec.name,
    configPath,
    changed,
    message: changed ? `Removed MoleCode from ${spec.name} (${configPath}).` : `MoleCode wasn't registered in ${spec.name}.`,
    ...backupPath ? { backupPath } : {}
  };
}

// src/server/http-server.ts
init_agent_bridge();
init_engine();
init_architecture_model();
init_map_layers();
init_forge();
import fs17 from "node:fs";
import http from "node:http";
import path22 from "node:path";
import { fileURLToPath as fileURLToPath4 } from "node:url";

// src/core/settings.ts
init_ai_provider();

// src/providers/forge-provider.ts
init_settings_store();
import { spawn as spawn4 } from "node:child_process";
var AZURE_DEVOPS_ENTRA_RESOURCE = "499b84ac-1321-427f-aa17-267ca6975798";
var CREDENTIAL_TIMEOUT_MS = 5e3;
function stripDotGit(repoName) {
  return repoName.replace(/\.git$/i, "");
}
function buildGitHubRepoInfo(params) {
  const cleanRepo = stripDotGit(params.repo);
  const origin = `${params.protocol}://${params.host}`;
  const isPublicGitHub = params.host.toLowerCase() === "github.com";
  const apiBaseUrl = params.apiBaseUrl ?? (isPublicGitHub ? `${params.protocol}://api.github.com` : `${origin}/api/v3`);
  return {
    kind: "github",
    host: params.host,
    protocol: params.protocol,
    owner: params.owner,
    repo: cleanRepo,
    webUrl: `${origin}/${encodeURIComponent(params.owner)}/${encodeURIComponent(cleanRepo)}`,
    apiBaseUrl
  };
}
function buildAzureDevOpsRepoInfo(params) {
  const cleanRepo = stripDotGit(params.repo);
  const cleanOrgUrl = params.orgUrl.replace(/\/+$/, "");
  return {
    kind: "azdo",
    host: params.host,
    protocol: params.protocol,
    org: params.org,
    orgUrl: cleanOrgUrl,
    project: params.project,
    repo: cleanRepo,
    webUrl: `${cleanOrgUrl}/${encodeURIComponent(params.project)}/_git/${encodeURIComponent(cleanRepo)}`
  };
}
function extractAzDoVersionBranch(versionParam) {
  if (!versionParam) {
    return void 0;
  }
  if (versionParam.startsWith("GB") && versionParam.length > 2) {
    return versionParam.slice(2);
  }
  return void 0;
}
function isForgeRepoInfo(value) {
  if (!value || typeof value !== "object") {
    return false;
  }
  const kind = value.kind;
  return kind === "github" || kind === "azdo";
}
function parseForgeTarget(rawInput, contextOrOptions) {
  const options = isForgeRepoInfo(contextOrOptions) ? { contextRepo: contextOrOptions } : contextOrOptions;
  const input = rawInput.trim();
  if (!input) {
    return {};
  }
  const prOnlyMatch = /^#(\d+)$/.exec(input);
  if (prOnlyMatch?.[1]) {
    return {
      ...options?.contextRepo ? { repo: options.contextRepo } : {},
      prNumber: Number.parseInt(prOnlyMatch[1], 10)
    };
  }
  const ghShorthandMatch = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:#(\d+))?$/.exec(
    input
  );
  if (ghShorthandMatch?.[1] && ghShorthandMatch[2] && !input.includes(":")) {
    const configuredGhe = options?.settings?.forges.githubEnterpriseHost?.trim();
    const gheHost = configuredGhe ? configuredGhe.replace(/^https?:\/\//i, "").replace(/\/+$/, "") : void 0;
    const host2 = options?.contextRepo?.kind === "github" ? options.contextRepo.host : gheHost || "github.com";
    const protocol2 = options?.contextRepo?.kind === "github" ? options.contextRepo.protocol : "https";
    const repo = buildGitHubRepoInfo({
      protocol: protocol2,
      host: host2,
      owner: ghShorthandMatch[1],
      repo: ghShorthandMatch[2]
    });
    return {
      repo,
      ...ghShorthandMatch[3] ? { prNumber: Number.parseInt(ghShorthandMatch[3], 10) } : {}
    };
  }
  const adoSshMatch = /^(?:ssh:\/\/)?(?:[^@]+@)?ssh\.dev\.azure\.com(?::\d+)?[:/]v3\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (adoSshMatch?.[1] && adoSshMatch[2] && adoSshMatch[3]) {
    const org = decodeURIComponent(adoSshMatch[1]);
    const project = decodeURIComponent(adoSshMatch[2]);
    const repoName = decodeURIComponent(adoSshMatch[3]);
    return {
      repo: buildAzureDevOpsRepoInfo({
        protocol: "https",
        host: "dev.azure.com",
        org,
        orgUrl: `https://dev.azure.com/${encodeURIComponent(org)}`,
        project,
        repo: repoName
      })
    };
  }
  const vsSshMatch = /^ssh:\/\/([^@]+)@vs-ssh\.visualstudio\.com(?::\d+)?\/(?:DefaultCollection\/)?([^/]+)\/_ssh\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (vsSshMatch?.[1] && vsSshMatch[2] && vsSshMatch[3]) {
    const org = decodeURIComponent(vsSshMatch[1]);
    const project = decodeURIComponent(vsSshMatch[2]);
    const repoName = decodeURIComponent(vsSshMatch[3]);
    const hasDefaultCollection = /\/DefaultCollection\//i.test(input);
    const host2 = `${org}.visualstudio.com`;
    const orgUrl = hasDefaultCollection ? `https://${host2}/DefaultCollection` : `https://${host2}`;
    return {
      repo: buildAzureDevOpsRepoInfo({
        protocol: "https",
        host: host2,
        org,
        orgUrl,
        project,
        repo: repoName
      })
    };
  }
  const scpGitMatch = /^(?:ssh:\/\/)?git@([^/:]+)[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(
    input
  );
  if (scpGitMatch?.[1] && scpGitMatch[2] && scpGitMatch[3]) {
    const host2 = scpGitMatch[1];
    return {
      repo: buildGitHubRepoInfo({
        protocol: "https",
        host: host2,
        owner: decodeURIComponent(scpGitMatch[2]),
        repo: decodeURIComponent(scpGitMatch[3])
      })
    };
  }
  let url;
  try {
    url = new URL(input);
  } catch {
    return {};
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {};
  }
  const protocol = url.protocol === "http:" ? "http" : "https";
  const host = url.host;
  const origin = `${protocol}://${host}`;
  const rawSegments = url.pathname.split("/").filter((seg) => seg.length > 0);
  const segments = rawSegments.map((seg) => decodeURIComponent(seg));
  const vsDomainMatch = /^([^.]+)\.visualstudio\.com$/i.exec(url.hostname);
  const gitMarkerIdx = segments.findIndex(
    (seg) => seg.toLowerCase() === "_git"
  );
  if (vsDomainMatch?.[1] || gitMarkerIdx !== -1) {
    let org = "";
    let orgUrl = "";
    let project = "";
    let repoName = "";
    let rest = [];
    if (vsDomainMatch?.[1]) {
      org = vsDomainMatch[1];
      if (segments[0]?.toLowerCase() === "defaultcollection" && segments[2]?.toLowerCase() === "_git" && segments[1] && segments[3]) {
        orgUrl = `${origin}/DefaultCollection`;
        project = segments[1];
        repoName = segments[3];
        rest = segments.slice(4);
      } else if (segments[0]?.toLowerCase() === "defaultcollection" && segments[1]?.toLowerCase() === "_git" && segments[2]) {
        orgUrl = `${origin}/DefaultCollection`;
        project = segments[2];
        repoName = segments[2];
        rest = segments.slice(3);
      } else if (segments[1]?.toLowerCase() === "_git" && segments[0] && segments[2]) {
        orgUrl = origin;
        project = segments[0];
        repoName = segments[2];
        rest = segments.slice(3);
      } else if (segments[0]?.toLowerCase() === "_git" && segments[1]) {
        orgUrl = origin;
        project = segments[1];
        repoName = segments[1];
        rest = segments.slice(2);
      } else {
        return {};
      }
    } else if (gitMarkerIdx === 2 && segments[0] && segments[1] && segments[3]) {
      org = segments[0];
      orgUrl = `${origin}/${encodeURIComponent(org)}`;
      project = segments[1];
      repoName = segments[3];
      rest = segments.slice(4);
    } else if (gitMarkerIdx === 1 && segments[0] && segments[2]) {
      org = segments[0];
      orgUrl = `${origin}/${encodeURIComponent(org)}`;
      project = segments[2];
      repoName = segments[2];
      rest = segments.slice(3);
    } else {
      return {};
    }
    const repo = buildAzureDevOpsRepoInfo({
      protocol,
      host,
      org,
      orgUrl,
      project,
      repo: repoName
    });
    const result = { repo };
    if (rest[0]?.toLowerCase() === "pullrequest" && rest[1] && /^\d+$/.test(rest[1])) {
      result.prNumber = Number.parseInt(rest[1], 10);
    }
    const branchFromVersion = extractAzDoVersionBranch(
      url.searchParams.get("version")
    );
    if (branchFromVersion) {
      result.branch = branchFromVersion;
    }
    const baseVersion = extractAzDoVersionBranch(
      url.searchParams.get("baseVersion")
    );
    const targetVersion = extractAzDoVersionBranch(
      url.searchParams.get("targetVersion")
    );
    if (baseVersion) {
      result.baseBranch = baseVersion;
    }
    if (targetVersion) {
      result.headBranch = targetVersion;
      result.branch ??= targetVersion;
    }
    return result;
  }
  if (segments.length >= 2 && segments[0] && segments[1]) {
    let owner = segments[0];
    let repoName = segments[1];
    let rest = segments.slice(2);
    let customApiBaseUrl;
    if (segments[0].toLowerCase() === "api" && segments[1].toLowerCase() === "v3" && segments[2] && segments[3]) {
      owner = segments[2];
      repoName = segments[3];
      rest = segments.slice(4);
      customApiBaseUrl = `${origin}/api/v3`;
    }
    const repo = buildGitHubRepoInfo({
      protocol,
      host,
      owner,
      repo: repoName,
      apiBaseUrl: customApiBaseUrl
    });
    const result = { repo };
    if ((rest[0] === "pull" || rest[0] === "pulls") && rest[1] && /^\d+$/.test(rest[1])) {
      result.prNumber = Number.parseInt(rest[1], 10);
    } else if (rest[0] === "tree" && rest.length >= 2) {
      result.branch = rest.slice(1).join("/");
    } else if (rest[0] === "compare" && rest.length >= 2) {
      const compareExpr = rest.slice(1).join("/");
      const threeDotIdx = compareExpr.indexOf("...");
      const twoDotIdx = compareExpr.indexOf("..");
      if (threeDotIdx !== -1) {
        result.baseBranch = compareExpr.slice(0, threeDotIdx);
        result.headBranch = compareExpr.slice(threeDotIdx + 3);
        result.branch = result.headBranch;
      } else if (twoDotIdx !== -1) {
        result.baseBranch = compareExpr.slice(0, twoDotIdx);
        result.headBranch = compareExpr.slice(twoDotIdx + 2);
        result.branch = result.headBranch;
      }
    }
    return result;
  }
  return {};
}
async function runQuickCommand(executable, args, options) {
  const env = { ...process.env, ...options?.env };
  const resolved = resolveExecutableInPath(executable, { env });
  if (!resolved) {
    return null;
  }
  let spawnFile = resolved;
  let spawnArgs = args;
  let windowsVerbatimArguments = false;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolved)) {
    const comSpec = env.ComSpec ?? env.COMSPEC ?? "cmd.exe";
    const escaped = [resolved, ...args].map(
      (arg) => `"${arg.replace(/"/g, '\\"')}"`.replace(/[()%!^"<>&|]/g, "^$&")
    );
    spawnFile = comSpec;
    spawnArgs = ["/d", "/s", "/c", `"${escaped.join(" ")}"`];
    windowsVerbatimArguments = true;
  }
  const timeoutMs = options?.timeoutMs ?? CREDENTIAL_TIMEOUT_MS;
  return new Promise((resolve2) => {
    const child = spawn4(spawnFile, spawnArgs, {
      env,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments,
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        resolve2(null);
      }
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.on("error", () => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve2(null);
      }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve2({ stdout, exitCode: code ?? 1 });
      }
    });
    child.stdin.on("error", () => {
    });
    if (options?.stdinText !== void 0) {
      child.stdin.write(options.stdinText, "utf8");
    }
    child.stdin.end();
  });
}
async function queryGitCredentialFill2(params, options) {
  const lines = [`protocol=${params.protocol}`, `host=${params.host}`];
  if (params.path) {
    lines.push(`path=${params.path}`);
  }
  const stdinPayload = `${lines.join("\n")}

`;
  if (options?.gitCredentialRunner) {
    return options.gitCredentialRunner(stdinPayload);
  }
  const result = await runQuickCommand(
    "git",
    ["-c", "credential.interactive=never", "credential", "fill"],
    {
      stdinText: stdinPayload,
      timeoutMs: CREDENTIAL_TIMEOUT_MS,
      env: {
        ...options?.env,
        GIT_TERMINAL_PROMPT: "0",
        GCM_INTERACTIVE: "never",
        GIT_ASKPASS: "",
        SSH_ASKPASS: ""
      }
    }
  );
  if (!result || result.exitCode !== 0) {
    return null;
  }
  let username;
  let password;
  for (const rawLine of result.stdout.split(/\r?\n/)) {
    const eqIndex = rawLine.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const key = rawLine.slice(0, eqIndex).trim();
    const val = rawLine.slice(eqIndex + 1);
    if (key === "username" && val.length > 0) {
      username = val;
    } else if (key === "password" && val.length > 0) {
      password = val;
    }
  }
  if (!password) {
    return null;
  }
  return { username, password };
}
function encodeBasicPatHeader(pat, username = "") {
  const encoded = Buffer.from(`${username}:${pat}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}
function looksLikeJwtToken(token) {
  const parts = token.split(".");
  return parts.length === 3 && token.startsWith("eyJ");
}
async function resolveForgeCredential(target, options) {
  const settings = options?.settings ?? loadSettings();
  const env = options?.env ?? process.env;
  if (target.kind === "github") {
    if (settings.forges.disconnectedProviders?.github === true) {
      return null;
    }
    if (settings.forges.githubToken?.trim()) {
      return {
        authorizationHeader: `Bearer ${settings.forges.githubToken.trim()}`,
        authSource: "settings:githubToken"
      };
    }
    if (env.GITHUB_TOKEN?.trim()) {
      return {
        authorizationHeader: `Bearer ${env.GITHUB_TOKEN.trim()}`,
        authSource: "env:GITHUB_TOKEN"
      };
    }
    if (env.GH_TOKEN?.trim()) {
      return {
        authorizationHeader: `Bearer ${env.GH_TOKEN.trim()}`,
        authSource: "env:GH_TOKEN"
      };
    }
    if (!options?.skipGitCredentialFill) {
      const cred = await queryGitCredentialFill2(
        {
          protocol: target.protocol,
          host: target.host,
          path: target.orgOrOwner
        },
        options
      );
      if (cred?.password) {
        return {
          authorizationHeader: `Bearer ${cred.password}`,
          authSource: "git-credential-fill"
        };
      }
    }
    if (!options?.skipCliFallback) {
      const ghArgs = ["auth", "token"];
      if (target.host && target.host.toLowerCase() !== "github.com") {
        ghArgs.push("--hostname", target.host);
      }
      const ghRes = await runQuickCommand("gh", ghArgs, {
        env: { ...env, GH_PROMPT_DISABLED: "1" }
      });
      const ghToken = ghRes?.exitCode === 0 ? ghRes.stdout.trim() : "";
      if (ghToken) {
        return {
          authorizationHeader: `Bearer ${ghToken}`,
          authSource: "gh-cli"
        };
      }
    }
    return null;
  }
  if (settings.forges.disconnectedProviders?.azdo === true) {
    return null;
  }
  if (settings.forges.azureDevOpsPat?.trim()) {
    return {
      authorizationHeader: encodeBasicPatHeader(
        settings.forges.azureDevOpsPat.trim()
      ),
      authSource: "settings:azureDevOpsPat"
    };
  }
  if (env.AZURE_DEVOPS_EXT_PAT?.trim()) {
    return {
      authorizationHeader: encodeBasicPatHeader(
        env.AZURE_DEVOPS_EXT_PAT.trim()
      ),
      authSource: "env:AZURE_DEVOPS_EXT_PAT"
    };
  }
  if (env.SYSTEM_ACCESSTOKEN?.trim()) {
    const sysToken = env.SYSTEM_ACCESSTOKEN.trim();
    return {
      authorizationHeader: looksLikeJwtToken(sysToken) ? `Bearer ${sysToken}` : encodeBasicPatHeader(sysToken),
      authSource: "env:SYSTEM_ACCESSTOKEN"
    };
  }
  if (!options?.skipGitCredentialFill) {
    const cred = await queryGitCredentialFill2(
      {
        protocol: target.protocol,
        host: target.host,
        path: target.orgOrOwner
      },
      options
    );
    if (cred?.password) {
      const isBearer = cred.username?.toLowerCase() === "oauth" || looksLikeJwtToken(cred.password);
      return {
        authorizationHeader: isBearer ? `Bearer ${cred.password}` : encodeBasicPatHeader(cred.password),
        authSource: "git-credential-fill"
      };
    }
  }
  if (!options?.skipCliFallback) {
    const azRes = await runQuickCommand(
      "az",
      [
        "account",
        "get-access-token",
        "--resource",
        AZURE_DEVOPS_ENTRA_RESOURCE,
        "--query",
        "accessToken",
        "-o",
        "tsv"
      ],
      {
        env: {
          ...env,
          AZURE_CORE_NO_COLOR: "1",
          AZURE_CORE_ONLY_SHOW_ERRORS: "1"
        }
      }
    );
    const entraToken = azRes?.exitCode === 0 ? azRes.stdout.trim() : "";
    if (entraToken) {
      return {
        authorizationHeader: `Bearer ${entraToken}`,
        authSource: "az-cli"
      };
    }
  }
  return null;
}
function resolveAzDoOrgTarget(targetUrlOrOrg, settings) {
  const raw = targetUrlOrOrg?.trim() || settings.forges.azureDevOpsDefaultOrgUrl?.trim() || "";
  if (!raw) {
    return null;
  }
  const parsedTarget = parseForgeTarget(raw, { settings });
  if (parsedTarget.repo?.kind === "azdo") {
    return {
      protocol: parsedTarget.repo.protocol,
      host: parsedTarget.repo.host,
      org: parsedTarget.repo.org,
      orgUrl: parsedTarget.repo.orgUrl
    };
  }
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const protocol = url.protocol === "http:" ? "http" : "https";
      const origin = `${protocol}://${url.host}`;
      const segs = url.pathname.split("/").filter((s) => s.length > 0).map((s) => decodeURIComponent(s));
      const vsMatch = /^([^.]+)\.visualstudio\.com$/i.exec(url.hostname);
      if (vsMatch?.[1]) {
        const hasDefaultCollection = segs[0]?.toLowerCase() === "defaultcollection";
        return {
          protocol,
          host: url.host,
          org: vsMatch[1],
          orgUrl: hasDefaultCollection ? `${origin}/DefaultCollection` : origin
        };
      }
      const org = segs[0] ?? "";
      return {
        protocol,
        host: url.host,
        org,
        orgUrl: org ? `${origin}/${encodeURIComponent(org)}` : origin
      };
    } catch {
      return null;
    }
  }
  const slug = raw.replace(/^\/+|\/+$/g, "");
  return {
    protocol: "https",
    host: "dev.azure.com",
    org: slug,
    orgUrl: `https://dev.azure.com/${encodeURIComponent(slug)}`
  };
}
async function testForgeConnection(kind, targetUrlOrOrg, options) {
  const fetchFn = options?.fetchImpl ?? fetch;
  const settings = options?.settings ?? loadSettings();
  const timeoutMs = options?.timeoutMs ?? 15e3;
  if (kind === "github") {
    let protocol = "https";
    let host = "github.com";
    const rawTarget = targetUrlOrOrg?.trim() || settings.forges.githubEnterpriseHost?.trim() || "github.com";
    if (/^https?:\/\//i.test(rawTarget)) {
      try {
        const url = new URL(rawTarget);
        protocol = url.protocol === "http:" ? "http" : "https";
        host = url.host;
      } catch {
        return {
          ok: false,
          authSource: "none",
          message: `Invalid GitHub host URL: ${rawTarget}`
        };
      }
    } else {
      host = rawTarget.replace(/\/+$/, "");
    }
    const cred2 = await resolveForgeCredential(
      { kind: "github", protocol, host },
      options
    );
    if (!cred2) {
      return {
        ok: false,
        authSource: "none",
        message: `No GitHub credentials found for ${host}. Configure a token or sign in with git.`
      };
    }
    const apiBaseUrl = host.toLowerCase() === "github.com" ? `${protocol}://api.github.com` : `${protocol}://${host}/api/v3`;
    try {
      const response = await fetchFn(`${apiBaseUrl}/user`, {
        method: "GET",
        headers: {
          "user-agent": "MoleCode/1.0",
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
          authorization: cred2.authorizationHeader
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
      const raw = await response.text();
      if (!response.ok) {
        return {
          ok: false,
          authSource: cred2.authSource,
          message: `GitHub authentication failed (HTTP ${response.status}): ${raw.slice(0, 200)}`
        };
      }
      const parsed = JSON.parse(raw);
      const user = parsed.login || parsed.name;
      return {
        ok: true,
        authSource: cred2.authSource,
        ...user ? { user } : {},
        message: user ? `Authenticated to ${host} as ${user}` : `Authenticated to ${host}`
      };
    } catch (error) {
      return {
        ok: false,
        authSource: cred2.authSource,
        message: error instanceof Error ? error.message : String(error)
      };
    }
  }
  const azTarget = resolveAzDoOrgTarget(targetUrlOrOrg, settings);
  if (!azTarget) {
    return {
      ok: false,
      authSource: "none",
      message: "No Azure DevOps organization URL provided or configured in settings."
    };
  }
  const cred = await resolveForgeCredential(
    {
      kind: "azdo",
      protocol: azTarget.protocol,
      host: azTarget.host,
      orgOrOwner: azTarget.org
    },
    options
  );
  if (!cred) {
    return {
      ok: false,
      authSource: "none",
      message: `No Azure DevOps credentials found for ${azTarget.orgUrl}.`
    };
  }
  try {
    const connResponse = await fetchFn(
      `${azTarget.orgUrl}/_apis/connectionData?api-version=7.1-preview`,
      {
        method: "GET",
        headers: {
          "user-agent": "MoleCode/1.0",
          accept: "application/json",
          authorization: cred.authorizationHeader
        },
        signal: AbortSignal.timeout(timeoutMs)
      }
    );
    if (connResponse.status === 404) {
      const projResponse = await fetchFn(
        `${azTarget.orgUrl}/_apis/projects?$top=1&api-version=7.1`,
        {
          method: "GET",
          headers: {
            "user-agent": "MoleCode/1.0",
            accept: "application/json",
            authorization: cred.authorizationHeader
          },
          signal: AbortSignal.timeout(timeoutMs)
        }
      );
      const projRaw = await projResponse.text();
      if (!projResponse.ok) {
        return {
          ok: false,
          authSource: cred.authSource,
          message: `Azure DevOps authentication failed (HTTP ${projResponse.status}): ${projRaw.slice(0, 200)}`
        };
      }
      return {
        ok: true,
        authSource: cred.authSource,
        message: `Authenticated to ${azTarget.orgUrl}`
      };
    }
    const raw = await connResponse.text();
    if (!connResponse.ok) {
      return {
        ok: false,
        authSource: cred.authSource,
        message: `Azure DevOps authentication failed (HTTP ${connResponse.status}): ${raw.slice(0, 200)}`
      };
    }
    const parsed = JSON.parse(raw);
    const user = parsed.authenticatedUser?.customDisplayName || parsed.authenticatedUser?.providerDisplayName;
    return {
      ok: true,
      authSource: cred.authSource,
      ...user ? { user } : {},
      message: user ? `Authenticated to ${azTarget.orgUrl} as ${user}` : `Authenticated to ${azTarget.orgUrl}`
    };
  } catch (error) {
    return {
      ok: false,
      authSource: cred.authSource,
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

// src/core/settings.ts
init_settings_store();
init_agent_bridge();
init_forge();
init_language();
var DEFAULT_MCP_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      molecode: {
        command: "npx",
        args: ["-y", "github:dvireich/MoleCode", "mcp"]
      }
    }
  },
  null,
  2
);
function maskPreview(val) {
  if (!val || val.trim().length === 0) return void 0;
  if (val === MASKED_SECRET || val.includes("\u2022\u2022\u2022\u2022")) return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  const trimmed = val.trim();
  if (trimmed.length <= 8) return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  return `${trimmed.slice(0, 4)}\u2022\u2022\u2022\u2022${trimmed.slice(-4)}`;
}
function mapToProviderKind(raw) {
  if (!raw) return "auto";
  if (raw === "copilot" || raw === "copilot-cli") return "copilot";
  if (raw === "claude" || raw === "claude-cli") return "claude";
  if (raw === "codex" || raw === "codex-cli") return "codex";
  if (raw === "gemini-cli") return "gemini-cli";
  if (raw === "cursor" || raw === "cursor-agent") return "cursor";
  if (raw === "aider") return "aider";
  if (raw === "openai") return "openai";
  if (raw === "ollama") return "ollama";
  if (raw === "anthropic") return "anthropic";
  if (raw === "gemini") return "gemini";
  if (raw === "custom" || raw === "custom-cli") return "custom-cli";
  return "auto";
}
function isMaskedValue(val) {
  return typeof val === "string" && (val === MASKED_SECRET || val.includes("\u2022\u2022\u2022\u2022") || val === "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022");
}
function toProviderPartial(input) {
  const aiIn = typeof input.ai === "object" && input.ai !== null ? input.ai : input;
  const forgesIn = typeof input.forges === "object" && input.forges !== null ? input.forges : {};
  const prefsIn = typeof input.preferences === "object" && input.preferences !== null ? input.preferences : {};
  const understandingRaw = aiIn.understandingProvider ?? aiIn.provider;
  const agentRaw = aiIn.agentProvider ?? aiIn.provider;
  const genericApiKey = !isMaskedValue(aiIn.apiKey) ? aiIn.apiKey : void 0;
  const openAiKey = !isMaskedValue(aiIn.openAiApiKey) ? aiIn.openAiApiKey ?? (understandingRaw === "openai" ? genericApiKey : void 0) : MASKED_SECRET;
  const anthropicKey = !isMaskedValue(aiIn.anthropicApiKey) ? aiIn.anthropicApiKey ?? (understandingRaw === "anthropic" ? genericApiKey : void 0) : MASKED_SECRET;
  const geminiKey = !isMaskedValue(aiIn.geminiApiKey) ? aiIn.geminiApiKey ?? (understandingRaw === "gemini" ? genericApiKey : void 0) : MASKED_SECRET;
  const ghToken = !isMaskedValue(forgesIn.githubToken) ? forgesIn.githubToken : MASKED_SECRET;
  const azPat = !isMaskedValue(forgesIn.azdoPat ?? forgesIn.azureDevOpsPat) ? forgesIn.azdoPat ?? forgesIn.azureDevOpsPat : MASKED_SECRET;
  const customCmd = aiIn.customCliTemplate ?? aiIn.customCommand;
  const partial = {
    ai: {
      ...understandingRaw ? { understandingProvider: mapToProviderKind(understandingRaw) } : {},
      ...agentRaw ? { agentProvider: mapToProviderKind(agentRaw) } : {},
      openai: {
        ...typeof aiIn.openAiBaseUrl === "string" ? { baseUrl: aiIn.openAiBaseUrl } : typeof aiIn.baseUrl === "string" ? { baseUrl: aiIn.baseUrl } : {},
        ...typeof aiIn.openAiModel === "string" ? { model: aiIn.openAiModel } : typeof aiIn.model === "string" ? { model: aiIn.model } : {},
        ...openAiKey !== void 0 ? { apiKey: openAiKey } : {}
      },
      ollama: {
        ...typeof aiIn.ollamaBaseUrl === "string" ? { baseUrl: aiIn.ollamaBaseUrl } : {},
        ...typeof aiIn.ollamaModel === "string" ? { model: aiIn.ollamaModel } : {}
      },
      anthropic: {
        ...typeof aiIn.anthropicModel === "string" ? { model: aiIn.anthropicModel } : {},
        ...anthropicKey !== void 0 ? { apiKey: anthropicKey } : {}
      },
      gemini: {
        ...typeof aiIn.geminiModel === "string" ? { model: aiIn.geminiModel } : {},
        ...geminiKey !== void 0 ? { apiKey: geminiKey } : {}
      },
      ...customCmd !== void 0 ? {
        customCli: {
          name: "custom",
          promptCommand: customCmd,
          agentCommand: customCmd
        }
      } : {}
    },
    forges: {
      ...ghToken !== void 0 ? { githubToken: ghToken } : {},
      ...typeof forgesIn.githubHost === "string" ? { githubEnterpriseHost: forgesIn.githubHost } : {},
      ...azPat !== void 0 ? { azureDevOpsPat: azPat } : {},
      ...typeof forgesIn.azdoOrgUrl === "string" ? { azureDevOpsDefaultOrgUrl: forgesIn.azdoOrgUrl } : {},
      ...typeof forgesIn.createPrAsDraft === "boolean" ? { createPrAsDraft: forgesIn.createPrAsDraft } : {},
      ...typeof forgesIn.branchPrefix === "string" ? { branchPrefix: forgesIn.branchPrefix } : {},
      ...typeof forgesIn.enableAzdoMcp === "boolean" ? { enableAzureDevOpsMcp: forgesIn.enableAzdoMcp } : {}
    },
    preferences: {
      ...typeof prefsIn.language === "string" ? { language: prefsIn.language } : {},
      ...typeof prefsIn.theme === "string" ? { theme: prefsIn.theme } : {},
      ...typeof prefsIn.autoRefreshWatcher === "boolean" ? { autoRefreshWatcher: prefsIn.autoRefreshWatcher } : typeof prefsIn.autoRefreshOnSave === "boolean" ? { autoRefreshWatcher: prefsIn.autoRefreshOnSave } : {}
    }
  };
  return partial;
}
function findTool(tools, id) {
  return tools.some((tool) => tool.id === id && tool.installed);
}
var SETTINGS_PROBE_TTL_MS = 3e4;
var integrationProbe = null;
var forgeProbes = /* @__PURE__ */ new Map();
function probeIntegrationTools() {
  if (!integrationProbe || Date.now() - integrationProbe.at > SETTINGS_PROBE_TTL_MS) {
    integrationProbe = { at: Date.now(), tools: listIntegrationTools() };
  }
  return integrationProbe.tools;
}
async function probeRepoForge(cwd) {
  const cached = forgeProbes.get(cwd);
  if (cached && Date.now() - cached.at <= SETTINGS_PROBE_TTL_MS) return cached.forge;
  const forge = await detectRepoForge(cwd);
  forgeProbes.set(cwd, { at: Date.now(), forge });
  return forge;
}
function invalidateSettingsProbes() {
  integrationProbe = null;
  forgeProbes.clear();
}
function toUiSettings(raw, maskSecrets) {
  const activeKey = raw.ai.openai.apiKey || raw.ai.anthropic.apiKey || raw.ai.gemini.apiKey;
  const tools = probeIntegrationTools();
  return {
    ai: {
      provider: raw.ai.understandingProvider,
      understandingProvider: raw.ai.understandingProvider === "custom-cli" ? "custom" : raw.ai.understandingProvider,
      agentProvider: raw.ai.agentProvider === "custom-cli" ? "custom" : raw.ai.agentProvider,
      apiKey: maskSecrets ? maskPreview(activeKey) : activeKey,
      openAiApiKey: maskSecrets ? maskPreview(raw.ai.openai.apiKey) : raw.ai.openai.apiKey,
      openAiBaseUrl: raw.ai.openai.baseUrl,
      openAiModel: raw.ai.openai.model,
      ollamaBaseUrl: raw.ai.ollama.baseUrl,
      ollamaModel: raw.ai.ollama.model,
      anthropicApiKey: maskSecrets ? maskPreview(raw.ai.anthropic.apiKey) : raw.ai.anthropic.apiKey,
      anthropicModel: raw.ai.anthropic.model,
      geminiApiKey: maskSecrets ? maskPreview(raw.ai.gemini.apiKey) : raw.ai.gemini.apiKey,
      geminiModel: raw.ai.gemini.model,
      customCliTemplate: raw.ai.customCli.promptCommand
    },
    forges: {
      githubToken: maskSecrets ? maskPreview(raw.forges.githubToken) : raw.forges.githubToken,
      githubHost: raw.forges.githubEnterpriseHost || "github.com",
      azdoPat: maskSecrets ? maskPreview(raw.forges.azureDevOpsPat) : raw.forges.azureDevOpsPat,
      azdoOrgUrl: raw.forges.azureDevOpsDefaultOrgUrl || "",
      createPrAsDraft: raw.forges.createPrAsDraft,
      branchPrefix: raw.forges.branchPrefix,
      enableAzdoMcp: raw.forges.enableAzureDevOpsMcp
    },
    integrations: {
      copilotExtensionInstalled: findTool(tools, "copilot"),
      claudeMcpInstalled: findTool(tools, "claude-code"),
      mcpConfigSnippet: DEFAULT_MCP_SNIPPET,
      tools
    },
    preferences: toUiPreferences(raw)
  };
}
function toUiPreferences(raw) {
  return {
    language: raw.preferences.language,
    systemLanguage: detectSystemLanguage(),
    theme: raw.preferences.theme,
    autoRefreshWatcher: raw.preferences.autoRefreshWatcher,
    defaultView: "flow",
    autoRefreshOnSave: raw.preferences.autoRefreshWatcher,
    showImprovements: true
  };
}
function updateSettings(patch) {
  const providerPartial = toProviderPartial(patch);
  const previous = loadSettings();
  const next = saveSettings(providerPartial);
  if (JSON.stringify(previous.ai) !== JSON.stringify(next.ai) || JSON.stringify(previous.forges) !== JSON.stringify(next.forges)) {
    saveStoredTokens({
      githubToken: next.forges.githubToken,
      azdoToken: next.forges.azureDevOpsPat
    });
    invalidateCapabilitiesCache();
    invalidateSettingsProbes();
  }
  if (next.forges.enableAzureDevOpsMcp) {
    process.env.MOLECODE_ENABLE_AZDO_MCP = "1";
  }
}
async function buildSettingsResponse(cwd) {
  const raw = loadSettings();
  const forge = await probeRepoForge(cwd);
  const envCaps = await detectEnvironmentCapabilities(cwd, forge);
  const response = composeSettingsResponse(raw, envCaps);
  lastSettingsResponse = { cwd, response };
  return response;
}
var lastSettingsResponse = null;
async function buildPreferencesSettingsResponse(cwd) {
  if (!lastSettingsResponse || lastSettingsResponse.cwd !== cwd) {
    return buildSettingsResponse(cwd);
  }
  const { response } = lastSettingsResponse;
  return {
    ...response,
    settings: { ...response.settings, preferences: toUiPreferences(loadSettings()) }
  };
}
function composeSettingsResponse(raw, envCaps) {
  const activeKey = raw.ai.openai.apiKey || raw.ai.anthropic.apiKey || raw.ai.gemini.apiKey;
  const settings = toUiSettings(raw, true);
  return {
    settings,
    maskedSecrets: {
      hasAiApiKey: Boolean(activeKey),
      aiApiKeyPreview: maskPreview(activeKey),
      hasGithubToken: Boolean(raw.forges.githubToken),
      githubTokenPreview: maskPreview(raw.forges.githubToken),
      hasAzdoPat: Boolean(raw.forges.azureDevOpsPat),
      azdoPatPreview: maskPreview(raw.forges.azureDevOpsPat)
    },
    capabilities: {
      platform: envCaps.platform,
      gitAvailable: envCaps.gitAvailable,
      copilotCli: envCaps.agents.copilotCli,
      claudeCli: envCaps.agents.claudeCli,
      codexCli: envCaps.agents.codexCli,
      geminiCli: envCaps.agents.geminiCli,
      cursorAgent: envCaps.agents.cursorAgent,
      aider: envCaps.agents.aider,
      gitCredential: envCaps.forges.githubAuth === "git-credential" || envCaps.forges.azdoAuth === "git-credential",
      githubAuthSource: envCaps.forges.githubAuth,
      azdoAuthSource: envCaps.forges.azdoAuth,
      azdoMcpAvailable: envCaps.forges.azdoMcpAvailable,
      copilotExtensionInstalled: settings.integrations.copilotExtensionInstalled,
      claudeMcpInstalled: settings.integrations.claudeMcpInstalled,
      preferredProvider: raw.ai.understandingProvider !== "auto" ? raw.ai.understandingProvider : envCaps.agents.preferredProvider
    }
  };
}
async function testAiProviderConnection(_cwd, override) {
  const partial = override ? toProviderPartial(override) : void 0;
  const target = override?.testTarget === "agent" ? "agent" : "understanding";
  const result = await testAiConnection(partial, { target });
  return {
    ok: result.ok,
    provider: result.provider,
    latencyMs: result.latencyMs,
    message: result.message
  };
}
async function testForgeProviderConnection(_cwd, targetProvider = "github", override) {
  const base = loadSettings();
  const effective = override ? mergeSettings(base, toProviderPartial({ forges: override })) : base;
  const targetHostOrOrg = targetProvider === "github" ? effective.forges.githubEnterpriseHost || "github.com" : effective.forges.azureDevOpsDefaultOrgUrl || "https://dev.azure.com";
  const res = await testForgeConnection(targetProvider, targetHostOrOrg, {
    settings: effective
  });
  return {
    ok: res.ok,
    provider: targetProvider,
    message: res.message
  };
}

// src/server/http-server.ts
init_settings_store();

// src/server/integrations.ts
function resolveRequestedTools(requested, options, emptyRequest = "detected") {
  const parts = (Array.isArray(requested) ? requested : [requested]).flatMap((value) => typeof value === "string" ? value.split(",") : []).map((value) => value.trim().toLowerCase()).filter((value) => value.length > 0);
  if (parts.length === 0 && emptyRequest === "refuse") {
    throw new Error("Say which tool to change, e.g. 'codex', or 'all'.");
  }
  if (parts.length === 0 || parts.includes("detected")) {
    const detected = listIntegrationTools(options).filter((tool) => tool.detected).map((tool) => tool.id);
    return detected.length > 0 ? detected : ["copilot", "claude-code"];
  }
  if (parts.includes("all")) {
    return [...INTEGRATION_TOOL_IDS];
  }
  const ids = /* @__PURE__ */ new Set();
  for (const part of parts) {
    const expanded = part === "both" ? ["copilot", "claude-code"] : [resolveIntegrationToolId(part)];
    for (const id of expanded) {
      if (!id) {
        throw new Error(
          `Unknown tool "${part}". Use one of: ${INTEGRATION_TOOL_IDS.join(", ")}, all, detected.`
        );
      }
      ids.add(id);
    }
  }
  return [...ids];
}
function applyToTools(tools, change) {
  const results = [];
  const errors = [];
  for (const id of tools) {
    try {
      results.push(change(id));
    } catch (error) {
      errors.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return {
    ok: errors.length === 0,
    details: [...results.map((r) => r.message), ...errors].join(" "),
    paths: results.map((r) => r.configPath),
    results,
    errors
  };
}
function installIntegrations(requested, options) {
  return applyToTools(
    resolveRequestedTools(requested, options),
    (id) => installIntegrationTool(id, options)
  );
}
function uninstallIntegrations(requested, options) {
  return applyToTools(
    resolveRequestedTools(requested, options, "refuse"),
    (id) => uninstallIntegrationTool(id, options)
  );
}

// src/server/http-server.ts
init_i18n();
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};
function resolveDefaultStaticDir() {
  const here = path22.dirname(fileURLToPath4(import.meta.url));
  const candidates = [
    path22.join(here, "public"),
    path22.join(here, "..", "dist", "public"),
    path22.join(here, "..", "..", "dist", "public"),
    path22.join(process.cwd(), "dist", "public")
  ];
  for (const dir of candidates) {
    if (fs17.existsSync(path22.join(dir, "index.html"))) {
      return dir;
    }
  }
  return void 0;
}
function readJsonBody(req) {
  return new Promise((resolve2, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 5 * 1024 * 1024) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve2(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(body);
}
var SNAPSHOT_ARCHITECTURE_LEVELS = 2;
function toClientSnapshot(snap) {
  return snap.architecture ? { ...snap, architecture: trimArchitecture(snap.architecture, SNAPSHOT_ARCHITECTURE_LEVELS) } : snap;
}
function sameApartFromLanguage(a, b) {
  const withoutLanguage = (s) => JSON.stringify({ ...s, preferences: { ...s.preferences, language: void 0 } });
  return withoutLanguage(a) === withoutLanguage(b);
}
function fallbackHtml(repoName) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>MoleCode \u2014 ${repoName}</title>
  <style>
    :root { --status-bar-color: var(--background-color-default, #0f172a); }
    body { margin: 0; padding: 2rem; font-family: var(--font-sans, system-ui, sans-serif); background: var(--background-color-default, #0f172a); color: var(--text-color-default, #f8fafc); }
  </style>
</head>
<body>
  <h1>MoleCode</h1>
  <p>API active for <strong>${repoName}</strong>. Build static UI via <code>npm run build</code>.</p>
</body>
</html>`;
}
async function startMoleCodeServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 0;
  const engine = new MoleCodeEngine(options);
  await engine.initialize();
  const sseClients = /* @__PURE__ */ new Set();
  const broadcastSse = (eventName, data) => {
    const frame = `event: ${eventName}
data: ${JSON.stringify(data)}

`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  };
  engine.on("snapshot", (snap) => {
    broadcastSse("snapshot", toClientSnapshot(snap));
  });
  engine.on("agent-progress", (run) => {
    broadcastSse("agent_run", run);
  });
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        });
        res.end();
        return;
      }
      const reqUrl = new URL(req.url ?? "/", `http://${host}`);
      const pathname = reqUrl.pathname;
      if (req.method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*"
        });
        const currentSnap = await engine.getSnapshot();
        res.write(`event: status
data: ${JSON.stringify({ connected: true })}

`);
        if (reqUrl.searchParams.get("initial") !== "0") {
          res.write(`event: snapshot
data: ${JSON.stringify(toClientSnapshot(currentSnap))}

`);
        }
        sseClients.add(res);
        req.on("close", () => {
          sseClients.delete(res);
        });
        return;
      }
      if (req.method === "GET" && pathname === "/api/health") {
        const snap = await engine.getSnapshot();
        sendJson(res, 200, {
          ok: true,
          repoName: snap.target.repoName,
          target: snap.target.displayLabel
        });
        return;
      }
      if (req.method === "GET" && pathname === "/api/snapshot") {
        const snap = toClientSnapshot(await engine.getSnapshot());
        const lodParam = reqUrl.searchParams.get("lod");
        if (lodParam === "0" && snap.nodes.length > 120) {
          const compactSnap = {
            ...snap,
            nodes: snap.nodes.map((n) => ({
              ...n,
              codeSnippet: void 0,
              diffHunk: void 0,
              decisions: void 0,
              fields: [],
              methods: []
            })),
            scenarios: (snap.scenarios ?? []).map((sc) => ({
              ...sc,
              steps: sc.steps.map((st) => ({
                ...st,
                codeSnippet: void 0,
                diffHunk: void 0,
                decisions: [],
                contracts: []
              }))
            }))
          };
          sendJson(res, 200, compactSnap);
          return;
        }
        sendJson(res, 200, snap);
        return;
      }
      if (req.method === "GET" && pathname === "/api/layers") {
        const level = Number(reqUrl.searchParams.get("level") ?? "0");
        const scopeId = reqUrl.searchParams.get("scope") ?? SYSTEM_SCOPE_ID;
        if (![0, 1, 2, 3].includes(level)) {
          sendJson(res, 400, { error: "Query 'level' must be 0, 1, 2 or 3." });
          return;
        }
        const snap = await engine.getSnapshot();
        const layers = produceScopedLayers(snap, level, scopeId);
        sendJson(res, 200, { level, scopeId, layers });
        return;
      }
      if (req.method === "GET" && pathname.startsWith("/api/flow/") && pathname.endsWith("/detail")) {
        const rawId = pathname.slice(
          "/api/flow/".length,
          pathname.length - "/detail".length
        );
        const flowId = decodeURIComponent(rawId);
        const snap = await engine.getSnapshot();
        const flow = (snap.scenarios ?? []).find((s) => s.id === flowId);
        if (!flow) {
          sendJson(res, 404, { error: `Flow '${flowId}' not found.` });
          return;
        }
        const refNodeIds = /* @__PURE__ */ new Set();
        for (const st of flow.steps) {
          refNodeIds.add(st.nodeId);
          for (const cid of st.collaboratorNodeIds) {
            refNodeIds.add(cid);
          }
        }
        const nodes = snap.nodes.filter((n) => refNodeIds.has(n.id));
        const layers = produceScopedFlowLayers(snap, flow.id);
        sendJson(res, 200, { flow, nodes, layers });
        return;
      }
      if (req.method === "GET" && pathname.startsWith("/api/layer/")) {
        const layerId = decodeURIComponent(pathname.slice("/api/layer/".length));
        const snap = await engine.getSnapshot();
        const detail = buildArchitectureLayerDetail(
          snap,
          layerId,
          produceArchitectureLayerOverlays(snap, layerId)
        );
        if (!detail) {
          sendJson(res, 404, { error: `Layer '${layerId}' not found.` });
          return;
        }
        sendJson(res, 200, detail);
        return;
      }
      if (req.method === "GET" && pathname.startsWith("/api/node/") && pathname.endsWith("/detail")) {
        const rawId = pathname.slice(
          "/api/node/".length,
          pathname.length - "/detail".length
        );
        const nodeId = decodeURIComponent(rawId);
        const snap = await engine.getSnapshot();
        const node = snap.nodes.find((n) => n.id === nodeId);
        if (!node) {
          sendJson(res, 404, { error: `Node '${nodeId}' not found.` });
          return;
        }
        sendJson(res, 200, { node });
        return;
      }
      if (req.method === "POST" && pathname === "/api/target") {
        const body = await readJsonBody(req);
        const snap = await engine.loadTarget({
          input: body.target ?? body.input ?? "",
          base: body.baseRef ?? body.base,
          branch: body.branch,
          pr: body.pr,
          kind: body.kind
        });
        sendJson(res, 200, snap);
        return;
      }
      if (req.method === "POST" && pathname === "/api/refresh") {
        const snap = await engine.refresh();
        sendJson(res, 200, snap);
        return;
      }
      if (req.method === "POST" && pathname === "/api/ask") {
        const body = await readJsonBody(req);
        if (!body.question?.trim()) {
          sendJson(res, 400, { error: "Question is required." });
          return;
        }
        const answer = await engine.askQuestion({
          ...body,
          language: isLanguageCode(body.language) ? body.language : void 0
        });
        sendJson(res, 200, answer);
        return;
      }
      if (req.method === "GET" && pathname === "/api/changes") {
        sendJson(res, 200, engine.getPendingFeedback());
        return;
      }
      if (req.method === "POST" && pathname === "/api/changes") {
        const body = await readJsonBody(req);
        if (!body.instruction?.trim() || !body.targetId) {
          sendJson(res, 400, { error: "targetId and instruction are required." });
          return;
        }
        const added = engine.addPinnedChange(body);
        const snap = await engine.getSnapshot();
        sendJson(res, 200, { item: added, pinnedChanges: snap.pinnedChanges });
        return;
      }
      if (req.method === "DELETE" && pathname.startsWith("/api/changes/")) {
        const id = decodeURIComponent(pathname.slice("/api/changes/".length));
        engine.removePinnedChange(id);
        const snap = await engine.getSnapshot();
        sendJson(res, 200, { pinnedChanges: snap.pinnedChanges });
        return;
      }
      if (req.method === "DELETE" && pathname === "/api/changes") {
        engine.clearPinnedChanges();
        sendJson(res, 200, { pinnedChanges: [] });
        return;
      }
      if (req.method === "POST" && (pathname === "/api/apply" || pathname === "/api/apply-changes")) {
        const body = await readJsonBody(req);
        const run = await engine.applyChanges({
          ...body,
          mode: body.mode ?? "pr"
        });
        const snap = await engine.getSnapshot();
        sendJson(res, run.status === "failed" ? 422 : 200, {
          run,
          snapshot: snap
        });
        return;
      }
      if (req.method === "POST" && pathname === "/api/pr/merge") {
        const body = await readJsonBody(req);
        const currentSnap = await engine.getSnapshot();
        const prNum = body.prNumber ?? currentSnap.target.prMetadata?.number;
        if (!prNum) {
          sendJson(res, 400, { error: "No active Pull Request number to merge." });
          return;
        }
        const merged = await mergeForgePullRequest({
          repoPath: currentSnap.target.repoPath,
          forge: currentSnap.target.forge,
          prNumber: prNum,
          mergeMethod: body.mergeMethod ?? "squash"
        });
        const refreshedSnap = await engine.refresh();
        sendJson(res, 200, {
          ...merged,
          snapshot: refreshedSnap
        });
        return;
      }
      if (req.method === "GET" && pathname === "/api/auth/status") {
        const snap = await engine.getSnapshot();
        const refreshParam = reqUrl.searchParams.get("refresh");
        const forceRefresh = refreshParam === "1" || refreshParam === "true";
        const status = await resolveConnectedAccounts({
          cwd: snap.target.repoPath,
          forge: snap.target.forge,
          forceRefresh
        });
        sendJson(res, 200, status);
        return;
      }
      if (req.method === "POST" && pathname === "/api/auth/disconnect") {
        const body = await readJsonBody(req);
        if (body.provider !== "github" && body.provider !== "azdo") {
          sendJson(res, 400, { error: 'provider must be "github" or "azdo".' });
          return;
        }
        if (body.provider === "github") {
          saveSettings({
            forges: {
              githubToken: null,
              disconnectedProviders: { github: true }
            }
          });
          saveStoredTokens({ githubToken: void 0 });
        } else {
          saveSettings({
            forges: {
              azureDevOpsPat: null,
              disconnectedProviders: { azdo: true }
            }
          });
          saveStoredTokens({ azdoToken: void 0 });
        }
        invalidateConnectedAccountsCache();
        invalidateCapabilitiesCache();
        const snap = await engine.getSnapshot();
        const status = await resolveConnectedAccounts({
          cwd: snap.target.repoPath,
          forge: snap.target.forge,
          forceRefresh: true
        });
        broadcastSse("auth_status", status);
        sendJson(res, 200, status);
        return;
      }
      if (req.method === "POST" && pathname === "/api/auth/connect") {
        const body = await readJsonBody(req);
        if (body.provider !== "github" && body.provider !== "azdo") {
          sendJson(res, 400, { error: 'provider must be "github" or "azdo".' });
          return;
        }
        const mode = body.mode ?? "ambient";
        const trimmedToken = body.token?.trim();
        const trimmedHostOrOrg = body.hostOrOrg?.trim();
        const shouldSaveToken = mode === "token" && Boolean(trimmedToken);
        if (body.provider === "github") {
          const normalizedHost = trimmedHostOrOrg ? normalizeGitHubHost(trimmedHostOrOrg) : void 0;
          saveSettings({
            forges: {
              disconnectedProviders: { github: false },
              ...shouldSaveToken ? { githubToken: trimmedToken } : {},
              ...normalizedHost ? { githubEnterpriseHost: normalizedHost } : {}
            }
          });
          if (shouldSaveToken && trimmedToken) {
            saveStoredTokens({ githubToken: trimmedToken });
          }
        } else {
          const normalizedOrg = trimmedHostOrOrg ? normalizeAzdoOrgUrl(trimmedHostOrOrg) : void 0;
          saveSettings({
            forges: {
              disconnectedProviders: { azdo: false },
              ...shouldSaveToken ? { azureDevOpsPat: trimmedToken } : {},
              ...normalizedOrg ? { azureDevOpsDefaultOrgUrl: normalizedOrg } : {}
            }
          });
          if (shouldSaveToken && trimmedToken) {
            saveStoredTokens({ azdoToken: trimmedToken });
          }
        }
        invalidateConnectedAccountsCache();
        invalidateCapabilitiesCache();
        const snap = await engine.getSnapshot();
        if (mode === "web") {
          const currentSettings = loadSettings();
          const effectiveHostOrOrg = body.provider === "github" ? trimmedHostOrOrg || currentSettings.forges.githubEnterpriseHost || (snap.target.forge.provider === "github" ? snap.target.forge.host : "github.com") : trimmedHostOrOrg || currentSettings.forges.azureDevOpsDefaultOrgUrl || (snap.target.forge.provider === "azdo" ? snap.target.forge.orgUrl : void 0);
          const webResult = startForgeWebLogin({
            provider: body.provider,
            hostOrOrg: effectiveHostOrOrg,
            cwd: snap.target.repoPath
          });
          const status2 = await resolveConnectedAccounts({
            cwd: snap.target.repoPath,
            forge: snap.target.forge,
            forceRefresh: true
          });
          sendJson(res, 200, {
            ...status2,
            webFlowStarted: webResult.webFlowStarted,
            message: webResult.message
          });
          return;
        }
        const status = await resolveConnectedAccounts({
          cwd: snap.target.repoPath,
          forge: snap.target.forge,
          forceRefresh: true
        });
        broadcastSse("auth_status", status);
        sendJson(res, 200, status);
        return;
      }
      if (req.method === "GET" && pathname === "/api/settings") {
        const snap = await engine.getSnapshot();
        const resp = await buildSettingsResponse(snap.target.repoPath);
        sendJson(res, 200, resp);
        return;
      }
      if (req.method === "PUT" && pathname === "/api/settings") {
        const patch = await readJsonBody(req);
        const before = loadSettings();
        updateSettings(patch);
        const preferencesOnly = Object.keys(patch).every((key) => key === "preferences");
        if (!preferencesOnly) invalidateConnectedAccountsCache();
        const languageOnly = sameApartFromLanguage(before, loadSettings());
        const snap = await engine.getSnapshot();
        const resp = preferencesOnly ? await buildPreferencesSettingsResponse(snap.target.repoPath) : await buildSettingsResponse(snap.target.repoPath);
        sendJson(res, 200, resp);
        if (languageOnly) {
          setImmediate(() => void engine.switchLanguage().catch(() => void 0));
        } else if (!preferencesOnly) {
          void engine.refresh().catch(() => {
          });
        }
        return;
      }
      if (req.method === "POST" && pathname === "/api/settings/test-ai") {
        const body = await readJsonBody(req);
        const snap = await engine.getSnapshot();
        const result = await testAiProviderConnection(snap.target.repoPath, body);
        sendJson(res, 200, result);
        return;
      }
      if (req.method === "POST" && pathname === "/api/settings/test-forge") {
        const body = await readJsonBody(req);
        const snap = await engine.getSnapshot();
        const requested = body.provider ?? body.forge;
        const targetProvider = requested === "azdo" ? "azdo" : requested === "github" ? "github" : snap.target.forge.provider === "azdo" ? "azdo" : "github";
        const forgesOverride = typeof body.forges === "object" && body.forges !== null ? body.forges : body;
        const result = await testForgeProviderConnection(
          snap.target.repoPath,
          targetProvider,
          forgesOverride
        );
        sendJson(res, 200, result);
        return;
      }
      if (req.method === "GET" && pathname === "/api/integrations") {
        sendJson(res, 200, { tools: listIntegrationTools() });
        return;
      }
      if (req.method === "POST" && (pathname === "/api/integrations/install" || pathname === "/api/integrations/uninstall")) {
        const body = await readJsonBody(req);
        const requested = body.tool ?? body.target ?? body.integration;
        const removing = pathname.endsWith("/uninstall");
        let result;
        try {
          result = removing ? uninstallIntegrations(requested) : installIntegrations(requested ?? "both");
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          sendJson(res, 400, { ok: false, message, error: message });
          return;
        } finally {
          invalidateSettingsProbes();
        }
        sendJson(res, 200, {
          ok: result.ok,
          target: requested,
          installedPath: result.paths[0],
          results: result.results,
          details: result.details,
          message: result.details,
          tools: listIntegrationTools()
        });
        return;
      }
      const staticDir = options.staticDir ?? resolveDefaultStaticDir();
      if (staticDir) {
        const relReq = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const resolvedAsset = path22.resolve(staticDir, relReq);
        if (resolvedAsset.startsWith(path22.resolve(staticDir)) && fs17.existsSync(resolvedAsset) && fs17.statSync(resolvedAsset).isFile()) {
          const ext = path22.extname(resolvedAsset).toLowerCase();
          res.writeHead(200, {
            "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
            "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
          });
          fs17.createReadStream(resolvedAsset).pipe(res);
          return;
        }
        if (!pathname.startsWith("/api/")) {
          const indexFile = path22.join(staticDir, "index.html");
          if (fs17.existsSync(indexFile)) {
            res.writeHead(200, {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-cache"
            });
            fs17.createReadStream(indexFile).pipe(res);
            return;
          }
        }
      }
      if (!pathname.startsWith("/api/")) {
        const snap = await engine.getSnapshot();
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(fallbackHtml(snap.target.repoName));
        return;
      }
      sendJson(res, 404, { error: `Unknown endpoint: ${req.method} ${pathname}` });
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err)
      });
    }
  });
  await new Promise((resolve2, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => resolve2());
  });
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : requestedPort;
  const url = `http://${host}:${actualPort}/`;
  return {
    engine,
    server,
    port: actualPort,
    url,
    close: async () => {
      for (const client of sseClients) {
        try {
          client.end();
        } catch {
        }
      }
      sseClients.clear();
      engine.dispose();
      await new Promise((resolve2) => server.close(() => resolve2()));
    }
  };
}

// src/mcp/mcp-server.ts
var MCP_TOOLS = [
  {
    name: "molecode_open",
    description: "Start or update the interactive MoleCode visual server for a repository path, branch, branch comparison, GitHub PR URL, or Azure DevOps PR URL, returning the live loopback URL and Main System Flow summary.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description: "Optional repo path, #123, owner/repo#123, GitHub PR/branch/compare URL, or Azure DevOps PR/repo URL."
        },
        baseRef: {
          type: "string",
          description: "Optional base branch/ref when comparing a branch."
        }
      }
    }
  },
  {
    name: "molecode_summary",
    description: "Analyze a repository, branch, or Pull Request (GitHub or Azure DevOps) and return its Main System Flow stages, architectural diff blast radius (+added / ~modified / -removed), and Violet Improvement Recommendations.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description: "Optional repo path, #123, GitHub PR/branch/compare URL, or Azure DevOps PR URL."
        },
        baseRef: {
          type: "string",
          description: "Optional base branch/ref."
        }
      }
    }
  },
  {
    name: "molecode_pending_feedback",
    description: "Retrieve user-pinned change instructions and Improvement Hotspot recommendations from the active MoleCode visual graph so the coding agent can implement them.",
    inputSchema: {
      type: "object",
      properties: {
        clearAfterRead: {
          type: "boolean",
          description: "If true, clears the pinned queue after reading."
        }
      }
    }
  },
  {
    name: "molecode_ask",
    description: "Ask a grounded deep architectural question about a specific stage, class/module node, method, dependency arrow, or improvement hotspot in MoleCode.",
    inputSchema: {
      type: "object",
      properties: {
        elementType: {
          type: "string",
          enum: ["stage", "node", "edge", "method", "improvement"]
        },
        elementId: {
          type: "string",
          description: "ID of the graph element to inspect."
        },
        question: {
          type: "string",
          description: "Question to answer using exact source, callers/callees, and diff context."
        }
      },
      required: ["elementType", "elementId", "question"]
    }
  },
  {
    name: "molecode_refresh",
    description: "Refresh the live MoleCode architectural graph and broadcast the updated diff over SSE to all connected browser/Canvas viewers.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];
function formatSnapshotSummaryMarkdown(snap, url) {
  const lines = [
    `# MoleCode: ${snap.target.displayLabel}`,
    url ? `Live Interactive Graph: ${url}` : "",
    `Forge: ${snap.target.forge.provider.toUpperCase()} (${snap.target.forge.fullName})`,
    `Stats: ${snap.stats.totalNodes} components, ${snap.stats.totalEdges} edges | Diff: +${snap.stats.addedNodes} added, ~${snap.stats.modifiedNodes} modified, -${snap.stats.removedNodes} removed | \u2728 ${snap.stats.improvementsCount} improvements`,
    "",
    "## Main System Flow",
    snap.mainFlow.narrative,
    ...snap.mainFlow.stages.map(
      (s) => `${s.order}. **${s.title}** (${s.layer}) \u2014 ${s.description} [diff: +${s.diffCounts.added}/~${s.diffCounts.modified}/-${s.diffCounts.removed}, \u2728 ${s.improvementIds.length}]`
    )
  ];
  if (snap.improvements.length > 0) {
    lines.push("", "## \u2728 Violet Improvement Recommendations");
    for (const imp of snap.improvements) {
      lines.push(
        `- **[${imp.severity.toUpperCase()}] ${imp.title}** (\`${imp.id}\`)
  - What to change: ${imp.whatToChange}
  - Why it matters: ${imp.whyItMatters}`
      );
    }
  }
  return lines.filter(Boolean).join("\n");
}
async function runMcpStdioServer(initialCwd = process.cwd()) {
  let activeServer = null;
  let framingMode = null;
  const ensureServer = async (target, baseRef) => {
    if (!activeServer) {
      activeServer = await startMoleCodeServer({
        initialTarget: {
          cwd: initialCwd,
          input: target,
          base: baseRef
        }
      });
    } else if (target !== void 0 || baseRef !== void 0) {
      await activeServer.engine.loadTarget({
        cwd: initialCwd,
        input: target ?? "",
        base: baseRef
      });
    }
    return activeServer;
  };
  const writeResponse = (msg) => {
    const json = JSON.stringify(msg);
    if (framingMode === "content-length") {
      const byteLen = Buffer.byteLength(json, "utf8");
      process.stdout.write(`Content-Length: ${byteLen}\r
\r
${json}`);
    } else {
      process.stdout.write(`${json}
`);
    }
  };
  const handleRequest = async (req) => {
    if (req.id === void 0 || req.id === null) {
      return;
    }
    try {
      if (req.method === "initialize") {
        const clientVersion = req.params?.protocolVersion ?? "2024-11-05";
        writeResponse({
          jsonrpc: "2.0",
          id: req.id,
          result: {
            protocolVersion: clientVersion,
            capabilities: {
              tools: {}
            },
            serverInfo: {
              name: "molecode",
              version: "1.0.0"
            }
          }
        });
        return;
      }
      if (req.method === "ping") {
        writeResponse({ jsonrpc: "2.0", id: req.id, result: {} });
        return;
      }
      if (req.method === "tools/list") {
        writeResponse({
          jsonrpc: "2.0",
          id: req.id,
          result: { tools: MCP_TOOLS }
        });
        return;
      }
      if (req.method === "tools/call") {
        const toolName = String(req.params?.name ?? "");
        const args = req.params?.arguments ?? {};
        if (toolName === "molecode_open") {
          const srv = await ensureServer(
            args.target,
            args.baseRef
          );
          const snap = await srv.engine.getSnapshot();
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: formatSnapshotSummaryMarkdown(snap, srv.url)
                }
              ]
            }
          });
          return;
        }
        if (toolName === "molecode_summary") {
          const srv = await ensureServer(
            args.target,
            args.baseRef
          );
          const snap = await srv.engine.getSnapshot();
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: formatSnapshotSummaryMarkdown(snap, srv.url)
                }
              ]
            }
          });
          return;
        }
        if (toolName === "molecode_pending_feedback") {
          const srv = await ensureServer();
          const feedback = srv.engine.getPendingFeedback();
          if (args.clearAfterRead === true) {
            srv.engine.clearPinnedChanges();
          }
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(feedback, null, 2)
                }
              ]
            }
          });
          return;
        }
        if (toolName === "molecode_ask") {
          const srv = await ensureServer();
          const answer = await srv.engine.askQuestion({
            elementType: args.elementType,
            elementId: String(args.elementId ?? ""),
            question: String(args.question ?? "")
          });
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: answer.answer
                }
              ]
            }
          });
          return;
        }
        if (toolName === "molecode_refresh") {
          const srv = await ensureServer();
          const snap = await srv.engine.refresh();
          writeResponse({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              content: [
                {
                  type: "text",
                  text: formatSnapshotSummaryMarkdown(snap, srv.url)
                }
              ]
            }
          });
          return;
        }
        writeResponse({
          jsonrpc: "2.0",
          id: req.id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` }
        });
        return;
      }
      writeResponse({
        jsonrpc: "2.0",
        id: req.id,
        error: { code: -32601, message: `Method not found: ${req.method}` }
      });
    } catch (err) {
      writeResponse({
        jsonrpc: "2.0",
        id: req.id,
        error: {
          code: -32e3,
          message: err instanceof Error ? err.message : String(err)
        }
      });
    }
  };
  let buffer = Buffer.alloc(0);
  const drainBuffer = () => {
    while (buffer.length > 0) {
      const preview = buffer.subarray(0, Math.min(buffer.length, 64)).toString("utf8");
      if (preview.startsWith("Content-Length:")) {
        framingMode = framingMode ?? "content-length";
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) return;
        const headerStr = buffer.subarray(0, headerEnd).toString("utf8");
        const m = headerStr.match(/Content-Length:\s*(\d+)/i);
        if (!m) {
          buffer = buffer.subarray(headerEnd + 4);
          continue;
        }
        const bodyLen = Number.parseInt(m[1], 10);
        const totalNeeded = headerEnd + 4 + bodyLen;
        if (buffer.length < totalNeeded) return;
        const jsonBody = buffer.subarray(headerEnd + 4, totalNeeded).toString("utf8");
        buffer = buffer.subarray(totalNeeded);
        try {
          void handleRequest(JSON.parse(jsonBody));
        } catch {
        }
      } else {
        const nlIdx = buffer.indexOf("\n");
        if (nlIdx === -1) return;
        const line = buffer.subarray(0, nlIdx).toString("utf8").trim();
        buffer = buffer.subarray(nlIdx + 1);
        if (!line) continue;
        framingMode = framingMode ?? "line";
        try {
          void handleRequest(JSON.parse(line));
        } catch {
        }
      }
    }
  };
  process.stdin.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    drainBuffer();
  });
  const shutdown = async () => {
    if (activeServer) {
      await activeServer.close();
      activeServer = null;
    }
    process.exit(0);
  };
  process.stdin.on("end", () => {
    void shutdown();
  });
  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

// src/cli.ts
function openBrowserCrossPlatform(url) {
  if (process.env.MOLECODE_NO_OPEN === "1" || process.env.CI) {
    return;
  }
  try {
    if (process.platform === "win32") {
      execFile2("cmd", ["/c", "start", "", url], { windowsHide: true });
    } else if (process.platform === "darwin") {
      execFile2("open", [url]);
    } else {
      execFile2("xdg-open", [url]);
    }
  } catch {
  }
}
function readToolFlags(args) {
  const tools = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === "--tool" || arg === "-t") && args[i + 1]) {
      tools.push(args[++i]);
    } else if (arg.startsWith("--tool=")) {
      tools.push(arg.slice("--tool=".length));
    } else if (arg === "--all") {
      tools.push("all");
    } else if (arg === "--copilot" || arg === "--claude" || arg === "--both") {
      tools.push(arg.slice(2));
    }
  }
  return tools;
}
function printHelp() {
  process.stdout.write(`
MoleCode \u2014 Interactive System Flow, Visual Architecture Diff & Agent Control Plane

Usage:
  molecode [target] [options]
  molecode mcp [repo-path]
  molecode install [--tool <tool>[,<tool>...] | --all]
  molecode uninstall --tool <tool>[,<tool>...]
  molecode integrations
  molecode summary [target]

Tools (for install / uninstall):
  copilot, claude-code, codex, cursor, windsurf, vscode, gemini, claude-desktop
  'molecode install' with no --tool adds MoleCode to every tool found on this machine.
  'molecode integrations' lists each tool, whether it was found, and its config file.

Targets:
  .                                                    Current repository (Working Tree vs HEAD)
  /path/to/repo                                        Any local Git repository
  #123  or  owner/repo#123                             Pull Request by number
  https://github.com/owner/repo/pull/123               GitHub Pull Request URL
  https://github.com/owner/repo/tree/feature-branch    GitHub Branch URL
  https://github.com/owner/repo/compare/main...feat    GitHub Branch Comparison URL
  https://dev.azure.com/org/proj/_git/repo/pullrequest/42          Azure DevOps PR URL
  https://org.visualstudio.com/DefaultCollection/proj/_git/repo    Classic Azure DevOps URL

Options:
  --branch <name>       Inspect a branch without checking it out
  --base <ref>          Compare against a specific base ref (default: main/master)
  --pr <number>         Inspect a Pull Request by number
  --port <port>         Port to bind on 127.0.0.1 (default: 4477, or 0 for ephemeral)
  --no-open             Do not open browser automatically
  -h, --help            Show help
`);
}
async function main() {
  const args = process.argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    printHelp();
    return;
  }
  const subcmd = args[0];
  if (subcmd === "mcp") {
    const cwd = args[1] ?? process.cwd();
    await runMcpStdioServer(cwd);
    return;
  }
  if (subcmd === "install" || subcmd === "uninstall") {
    const tools = readToolFlags(args.slice(1));
    if (subcmd === "uninstall" && tools.length === 0) {
      throw new Error(
        `Say which tool to remove MoleCode from, e.g. 'molecode uninstall --tool codex' (or --tool all).`
      );
    }
    const res = subcmd === "install" ? installIntegrations(tools) : uninstallIntegrations(tools);
    for (const result of res.results) {
      process.stdout.write(`\u2713 ${result.message}
`);
      if (result.backupPath) {
        process.stdout.write(`  (the original, with its comments, is saved at ${result.backupPath})
`);
      }
    }
    for (const error of res.errors) {
      process.stderr.write(`\u2717 ${error}
`);
    }
    if (!res.ok) {
      process.exitCode = 1;
    }
    return;
  }
  if (subcmd === "integrations") {
    for (const tool of listIntegrationTools()) {
      const state = tool.installed ? "installed" : tool.detected ? "detected" : "not found";
      process.stdout.write(`${tool.id.padEnd(15)} ${state.padEnd(10)} ${tool.configPath}
`);
    }
    return;
  }
  const isSummaryOnly = subcmd === "summary";
  const effectiveArgs = isSummaryOnly ? args.slice(1) : args;
  let targetInput;
  let branch;
  let base;
  let pr;
  let port = Number.parseInt(process.env.MOLECODE_PORT ?? "4477", 10);
  let noOpen = false;
  for (let i = 0; i < effectiveArgs.length; i++) {
    const arg = effectiveArgs[i];
    if (arg === "--branch" && effectiveArgs[i + 1]) {
      branch = effectiveArgs[++i];
    } else if (arg === "--base" && effectiveArgs[i + 1]) {
      base = effectiveArgs[++i];
    } else if (arg === "--pr" && effectiveArgs[i + 1]) {
      pr = effectiveArgs[++i];
    } else if (arg === "--port" && effectiveArgs[i + 1]) {
      port = Number.parseInt(effectiveArgs[++i], 10);
    } else if (arg === "--no-open") {
      noOpen = true;
    } else if (!arg.startsWith("-") && !targetInput) {
      targetInput = arg;
    }
  }
  const kind = pr ? "pr" : branch && base ? "compare" : branch ? "branch" : void 0;
  if (isSummaryOnly) {
    const { MoleCodeEngine: MoleCodeEngine2 } = await Promise.resolve().then(() => (init_engine(), engine_exports));
    const engine = new MoleCodeEngine2({
      watch: false,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
    const snap2 = await engine.initialize();
    process.stdout.write(
      JSON.stringify(
        {
          target: snap2.target.displayLabel,
          forge: snap2.target.forge,
          stats: snap2.stats,
          mainFlow: snap2.mainFlow,
          improvements: snap2.improvements
        },
        null,
        2
      ) + "\n"
    );
    engine.dispose();
    return;
  }
  let running;
  try {
    running = await startMoleCodeServer({
      port,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
  } catch {
    running = await startMoleCodeServer({
      port: 0,
      initialTarget: {
        cwd: process.cwd(),
        input: targetInput,
        branch,
        base,
        pr,
        kind
      }
    });
  }
  const snap = await running.engine.getSnapshot();
  process.stdout.write(
    `
\u2728 MoleCode running at ${running.url}
   Target: ${snap.target.displayLabel}
   Graph:  ${snap.mainFlow.stages.length} flow stages \xB7 ${snap.stats.totalNodes} components \xB7 \u2728 ${snap.stats.improvementsCount} improvements
   Press Ctrl+C to stop.

`
  );
  if (!noOpen) {
    openBrowserCrossPlatform(running.url);
  }
  const shutdown = async () => {
    await running.close();
    process.exit(0);
  };
  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}
main().catch((err) => {
  process.stderr.write(
    `MoleCode error: ${err instanceof Error ? err.message : String(err)}
`
  );
  process.exit(1);
});
