import type { MoleCodeSettings, MoleCodeSnapshot } from "./types";

export const DEFAULT_MCP_SNIPPET = JSON.stringify(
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

export const DEFAULT_SETTINGS: MoleCodeSettings = {
  ai: {
    understandingProvider: "auto",
    agentProvider: "auto",
    openAiApiKey: "",
    openAiBaseUrl: "https://api.openai.com/v1",
    openAiModel: "gpt-4.1",
    ollamaBaseUrl: "http://localhost:11434/v1",
    ollamaModel: "qwen2.5-coder:14b",
    anthropicApiKey: "",
    anthropicModel: "claude-sonnet-4-20250514",
    geminiApiKey: "",
    geminiModel: "gemini-2.5-pro",
    customCliTemplate: "copilot -p {{prompt}}"
  },
  forges: {
    githubToken: "",
    githubHost: "github.com",
    azdoPat: "",
    azdoOrgUrl: "https://dev.azure.com/contoso",
    createPrAsDraft: false,
    branchPrefix: "molecode/",
    enableAzdoMcp: true
  },
  integrations: {
    copilotExtensionInstalled: true,
    claudeMcpInstalled: true,
    mcpConfigSnippet: DEFAULT_MCP_SNIPPET,
    tools: [
      { id: "copilot", name: "GitHub Copilot", kind: "extension", detected: true, installed: true, configPath: "~/.copilot/extensions/molecode" },
      { id: "claude-code", name: "Claude Code", kind: "mcp", detected: true, installed: true, configPath: "~/.claude.json" },
      { id: "codex", name: "OpenAI Codex", kind: "mcp", detected: true, installed: false, configPath: "~/.codex/config.toml" },
      { id: "cursor", name: "Cursor", kind: "mcp", detected: true, installed: false, configPath: "~/.cursor/mcp.json" },
      { id: "windsurf", name: "Windsurf", kind: "mcp", detected: false, installed: false, configPath: "~/.codeium/windsurf/mcp_config.json" },
      { id: "vscode", name: "VS Code", kind: "mcp", detected: true, installed: false, configPath: "~/.config/Code/User/mcp.json" },
      { id: "gemini", name: "Gemini CLI", kind: "mcp", detected: false, installed: false, configPath: "~/.gemini/settings.json" },
      { id: "claude-desktop", name: "Claude Desktop", kind: "mcp", detected: false, installed: false, configPath: "~/.config/Claude/claude_desktop_config.json" }
    ]
  },
  preferences: {
    language: "auto",
    theme: "dark",
    autoRefreshWatcher: true
  },
  status: {
    checkedAt: new Date().toISOString(),
    aiConnected: true,
    aiStatusText: "GitHub Copilot CLI ready",
    githubAuthSource: "gh-cli",
    azdoAuthSource: "git-credential"
  }
};

export function createDemoSnapshot(): MoleCodeSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    target: {
      rawInput: "https://github.com/dvireich/MoleCode/pull/42",
      kind: "pr",
      repoPath: "/workspace/OrderPulse",
      repoName: "OrderPulse",
      repoFullName: "dvireich/OrderPulse",
      githubHost: "github.com",
      defaultBranch: "main",
      currentBranch: "feat/realtime-settlement-pipeline",
      baseRef: "main",
      headRef: "feat/realtime-settlement-pipeline",
      displayLabel: "PR #42 · Realtime Settlement & Fraud Guard",
      branchName: "feat/realtime-settlement-pipeline",
      isGitRepository: true,
      forge: {
        provider: "github",
        host: "github.com",
        fullName: "dvireich/OrderPulse",
        repoName: "OrderPulse",
        ownerOrOrg: "dvireich",
        webUrl: "https://github.com/dvireich/OrderPulse",
        cloneUrl: "https://github.com/dvireich/OrderPulse.git"
      },
      prMetadata: {
        number: 42,
        title: "Add realtime fraud guard & Stripe webhook reconciliation",
        author: "copilot-swe-agent",
        state: "OPEN",
        headRefName: "feat/realtime-settlement-pipeline",
        baseRefName: "main",
        url: "https://github.com/dvireich/MoleCode/pull/42",
        additions: 418,
        deletions: 74
      },
      availableBranches: [
        { name: "main", isRemote: false, isCurrent: false, isDefault: true },
        {
          name: "feat/realtime-settlement-pipeline",
          isRemote: false,
          isCurrent: true,
          isDefault: false
        },
        {
          name: "feat/azdo-multi-tenant-sync",
          isRemote: true,
          isCurrent: false,
          isDefault: false
        },
        {
          name: "fix/idempotency-lock-ttl",
          isRemote: true,
          isCurrent: false,
          isDefault: false
        }
      ],
      openPullRequests: [
        {
          number: 42,
          title: "Add realtime fraud guard & Stripe webhook reconciliation",
          author: "copilot-swe-agent",
          state: "OPEN",
          headRefName: "feat/realtime-settlement-pipeline",
          baseRefName: "main",
          url: "https://github.com/dvireich/MoleCode/pull/42",
          additions: 418,
          deletions: 74
        },
        {
          number: 39,
          title: "Migrate invoice ledger queries to read-replica pool",
          author: "dvireich",
          state: "OPEN",
          headRefName: "perf/ledger-read-pool",
          baseRefName: "main",
          url: "https://github.com/dvireich/MoleCode/pull/39",
          additions: 126,
          deletions: 41
        }
      ]
    },
    capabilities: {
      platform: "win32",
      gitAvailable: true,
      agents: {
        copilotCli: true,
        claudeCli: true,
        codexCli: false,
        openAiKey: true,
        anthropicKey: false,
        githubModelsToken: true,
        mcpHostReady: true,
        preferredProvider: "copilot-cli",
        copilotExtensionInstalled: true,
        claudeMcpInstalled: true
      },
      forges: {
        githubAuth: "gh-cli",
        azdoAuth: "git-credential",
        azdoMcpAvailable: true
      }
    },
    stats: {
      totalFiles: 34,
      totalNodes: 8,
      totalEdges: 9,
      addedNodes: 2,
      modifiedNodes: 3,
      removedNodes: 1,
      blastRadiusNodes: 7,
      improvementsCount: 3
    },
    mainFlow: {
      narrative:
        "Checkout requests enter CheckoutController, pass through OrderOrchestrator with the new FraudRiskEvaluator pre-authorization gate, persist atomic ledger entries via SqlLedgerRepository, and stream settlement webhooks to StripeGatewayClient.",
      source: "ai_enriched",
      stages: [
        {
          id: "stage-ingress",
          order: 1,
          title: "API Ingress & Validation",
          subtitle: "REST checkout & webhook signature verification",
          description:
            "Validates incoming checkout payloads, enforces idempotency headers, and dispatches verified commands to orchestration.",
          layer: "api",
          nodeIds: ["node-checkout-controller"],
          primaryFiles: ["src/Api/CheckoutController.cs"],
          entrySymbols: ["SubmitCheckoutAsync", "HandleWebhookAsync"],
          diffCounts: { added: 0, modified: 1, removed: 0 },
          improvementIds: ["imp-layer-bypass"]
        },
        {
          id: "stage-orchestration",
          order: 2,
          title: "Order & Fraud Orchestration",
          subtitle: "Pre-auth risk scoring & settlement workflow",
          description:
            "Coordinates fraud risk scoring, reservation locking, and payment authorization before committing the order.",
          layer: "application",
          nodeIds: [
            "node-order-orchestrator",
            "node-fraud-evaluator",
            "node-legacy-rule-checker"
          ],
          primaryFiles: [
            "src/Application/OrderOrchestrator.cs",
            "src/Application/FraudRiskEvaluator.cs"
          ],
          entrySymbols: ["ExecuteOrderFlowAsync", "EvaluateRiskScoreAsync"],
          diffCounts: { added: 1, modified: 1, removed: 1 },
          improvementIds: ["imp-missing-tests"]
        },
        {
          id: "stage-domain",
          order: 3,
          title: "Settlement Domain Policy",
          subtitle: "Immutable ledger invariants & currency rules",
          description:
            "Enforces double-entry settlement invariants, fee splits, and multi-currency rounding guarantees.",
          layer: "domain",
          nodeIds: ["node-settlement-policy", "node-ledger-interface"],
          primaryFiles: ["src/Domain/SettlementPolicy.cs"],
          entrySymbols: ["BuildBalancedEntries"],
          diffCounts: { added: 0, modified: 0, removed: 0 },
          improvementIds: []
        },
        {
          id: "stage-infra",
          order: 4,
          title: "Ledger & Payment Gateways",
          subtitle: "Transactional SQL ledger & Stripe settlement I/O",
          description:
            "Commits transactional double-entry rows and executes outbound Stripe capture calls.",
          layer: "infrastructure",
          nodeIds: ["node-sql-ledger-repo", "node-stripe-gateway"],
          primaryFiles: [
            "src/Infrastructure/SqlLedgerRepository.cs",
            "src/Infrastructure/StripeGatewayClient.cs"
          ],
          entrySymbols: ["AppendEntriesAsync", "CapturePaymentIntentAsync"],
          diffCounts: { added: 1, modified: 1, removed: 0 },
          improvementIds: ["imp-external-timeout"]
        }
      ],
      edges: [
        {
          id: "mf-1-2",
          sourceStageId: "stage-ingress",
          targetStageId: "stage-orchestration",
          label: "Verified CheckoutCommand",
          diffStatus: "modified",
          underlyingEdgeIds: ["edge-ctrl-orch"]
        },
        {
          id: "mf-2-3",
          sourceStageId: "stage-orchestration",
          targetStageId: "stage-domain",
          label: "Risk-cleared Settlement",
          diffStatus: "added",
          underlyingEdgeIds: ["edge-orch-policy"]
        },
        {
          id: "mf-3-4",
          sourceStageId: "stage-domain",
          targetStageId: "stage-infra",
          label: "Balanced Ledger Entries",
          diffStatus: "modified",
          underlyingEdgeIds: ["edge-orch-repo", "edge-orch-stripe"]
        }
      ]
    },
    nodes: [
      {
        id: "node-checkout-controller",
        name: "CheckoutController",
        kind: "controller",
        language: "csharp",
        layer: "api",
        filePath: "src/Api/CheckoutController.cs",
        startLine: 14,
        endLine: 112,
        diffStatus: "modified",
        inBlastRadius: true,
        triggerKind: "http_route",
        triggerLabel: "POST /api/checkout",
        summary:
          "HTTP entry point for customer checkouts and signed Stripe settlement webhooks.",
        diffSummary:
          "Added X-Idempotency-Key propagation and direct audit read from SqlLedgerRepository.",
        diffHunk: `@@ -42,8 +42,14 @@ public sealed class CheckoutController : ControllerBase
   [HttpPost("checkout")]
   public async Task<IActionResult> SubmitCheckoutAsync(
     [FromBody] CheckoutRequest request,
+    [FromHeader(Name = "X-Idempotency-Key")] string idempotencyKey,
     CancellationToken cancellationToken)
   {
+    if (string.IsNullOrWhiteSpace(idempotencyKey))
+      return BadRequest("Missing X-Idempotency-Key header.");
-    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, cancellationToken);
+    var existing = await _sqlLedger.FindByIdempotencyKeyAsync(idempotencyKey, cancellationToken);
+    if (existing is not null) return Ok(existing);
+    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, idempotencyKey, cancellationToken);
     return Accepted(receipt);
   }`,
        codeSnippet: `  [HttpPost("checkout")]
  public async Task<IActionResult> SubmitCheckoutAsync(
    [FromBody] CheckoutRequest request,
    [FromHeader(Name = "X-Idempotency-Key")] string idempotencyKey,
    CancellationToken cancellationToken)
  {
    if (string.IsNullOrWhiteSpace(idempotencyKey))
      return BadRequest("Missing X-Idempotency-Key header.");
    var existing = await _sqlLedger.FindByIdempotencyKeyAsync(idempotencyKey, cancellationToken);
    if (existing is not null) return Ok(existing);
    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, idempotencyKey, cancellationToken);
    return Accepted(receipt);
  }`,
        decisions: [
          {
            id: "dec-ctrl-missing-key",
            kind: "guard",
            predicateSource: "string.IsNullOrWhiteSpace(idempotencyKey)",
            plainLanguage:
              "Reject checkout requests missing an X-Idempotency-Key header with HTTP 400.",
            line: 47,
            diffStatus: "added"
          },
          {
            id: "dec-ctrl-existing-receipt",
            kind: "guard",
            predicateSource: "existing is not null",
            plainLanguage:
              "Return the previously settled OrderReceipt immediately when X-Idempotency-Key matches.",
            line: 50,
            diffStatus: "added"
          }
        ],
        implementsInterfaces: [],
        fields: [
          {
            name: "_orchestrator",
            typeName: "OrderOrchestrator",
            visibility: "private",
            line: 17,
            diffStatus: "unchanged"
          },
          {
            name: "_sqlLedger",
            typeName: "SqlLedgerRepository",
            visibility: "private",
            line: 18,
            diffStatus: "added"
          }
        ],
        methods: [
          {
            id: "m-submit-checkout",
            name: "SubmitCheckoutAsync",
            signature:
              "SubmitCheckoutAsync(CheckoutRequest, string, CancellationToken): Task<IActionResult>",
            returnType: "Task<IActionResult>",
            startLine: 42,
            endLine: 55,
            diffStatus: "modified",
            summary:
              "Validates idempotency header and dispatches checkout flow.",
            callsInternal: [],
            callsExternal: [
              "SqlLedgerRepository.FindByIdempotencyKeyAsync",
              "OrderOrchestrator.ExecuteOrderFlowAsync"
            ],
            decisions: [
              {
                id: "dec-ctrl-missing-key",
                kind: "guard",
                predicateSource: "string.IsNullOrWhiteSpace(idempotencyKey)",
                plainLanguage:
                  "Reject checkout requests missing an X-Idempotency-Key header with HTTP 400.",
                line: 47,
                diffStatus: "added"
              },
              {
                id: "dec-ctrl-existing-receipt",
                kind: "guard",
                predicateSource: "existing is not null",
                plainLanguage:
                  "Return the previously settled OrderReceipt immediately when X-Idempotency-Key matches.",
                line: 50,
                diffStatus: "added"
              }
            ]
          },
          {
            id: "m-webhook",
            name: "HandleWebhookAsync",
            signature: "HandleWebhookAsync(CancellationToken): Task<IActionResult>",
            returnType: "Task<IActionResult>",
            startLine: 60,
            endLine: 98,
            diffStatus: "unchanged",
            callsInternal: [],
            callsExternal: ["OrderOrchestrator.ReconcileWebhookAsync"]
          }
        ],
        stageId: "stage-ingress",
        improvementIds: ["imp-layer-bypass"]
      },
      {
        id: "node-order-orchestrator",
        name: "OrderOrchestrator",
        kind: "service",
        language: "csharp",
        layer: "application",
        filePath: "src/Application/OrderOrchestrator.cs",
        startLine: 10,
        endLine: 148,
        diffStatus: "modified",
        inBlastRadius: true,
        summary:
          "Application service coordinating risk evaluation, domain settlement rules, and gateway capture.",
        diffSummary:
          "Replaced LegacyRuleChecker with FraudRiskEvaluator and wired StripeGatewayClient capture.",
        diffHunk: `@@ -29,9 +29,11 @@ public sealed class OrderOrchestrator
-    var allowed = _legacyChecker.IsAllowed(request);
-    if (!allowed) throw new OrderDeclinedException();
+    var risk = await _fraudEvaluator.EvaluateRiskScoreAsync(request, cancellationToken);
+    if (risk.Score >= 0.82m)
+      return OrderReceipt.Declined(risk.ReasonCode);
     var entries = _settlementPolicy.BuildBalancedEntries(request, risk.FeeTier);
     await _ledgerRepository.AppendEntriesAsync(entries, cancellationToken);
+    await _stripeGateway.CapturePaymentIntentAsync(request.PaymentIntentId, cancellationToken);`,
        implementsInterfaces: ["IOrderOrchestrator"],
        fields: [
          {
            name: "_fraudEvaluator",
            typeName: "FraudRiskEvaluator",
            visibility: "private",
            line: 13,
            diffStatus: "added"
          },
          {
            name: "_ledgerRepository",
            typeName: "ILedgerRepository",
            visibility: "private",
            line: 14,
            diffStatus: "unchanged"
          },
          {
            name: "_stripeGateway",
            typeName: "StripeGatewayClient",
            visibility: "private",
            line: 15,
            diffStatus: "added"
          }
        ],
        methods: [
          {
            id: "m-exec-flow",
            name: "ExecuteOrderFlowAsync",
            signature:
              "ExecuteOrderFlowAsync(CheckoutRequest, string, CancellationToken): Task<OrderReceipt>",
            returnType: "Task<OrderReceipt>",
            startLine: 24,
            endLine: 84,
            diffStatus: "modified",
            callsInternal: ["BuildAuditContext"],
            callsExternal: [
              "FraudRiskEvaluator.EvaluateRiskScoreAsync",
              "SettlementPolicy.BuildBalancedEntries",
              "ILedgerRepository.AppendEntriesAsync",
              "StripeGatewayClient.CapturePaymentIntentAsync"
            ]
          },
          {
            id: "m-reconcile",
            name: "ReconcileWebhookAsync",
            signature:
              "ReconcileWebhookAsync(StripeEvent, CancellationToken): Task",
            returnType: "Task",
            startLine: 88,
            endLine: 132,
            diffStatus: "unchanged",
            callsInternal: [],
            callsExternal: ["ILedgerRepository.AppendEntriesAsync"]
          }
        ],
        stageId: "stage-orchestration",
        improvementIds: []
      },
      {
        id: "node-fraud-evaluator",
        name: "FraudRiskEvaluator",
        kind: "service",
        language: "csharp",
        layer: "application",
        filePath: "src/Application/FraudRiskEvaluator.cs",
        startLine: 1,
        endLine: 94,
        diffStatus: "added",
        inBlastRadius: true,
        summary:
          "New real-time velocity, BIN mismatch, and geo-anomaly risk scorer introduced in PR #42.",
        diffSummary:
          "Newly added scoring engine with weighted signals and deterministic fallback.",
        diffHunk: `@@ -0,0 +1,28 @@
+public sealed class FraudRiskEvaluator
+{
+  public async Task<RiskDecision> EvaluateRiskScoreAsync(
+    CheckoutRequest request,
+    CancellationToken cancellationToken)
+  {
+    var velocity = await ComputeCardVelocityAsync(request.CardFingerprint, cancellationToken);
+    var geoDelta = MeasureIpBillingDistance(request.ClientIp, request.BillingCountry);
+    return RiskDecision.FromSignals(velocity, geoDelta, request.AmountCents);
+  }
+}`,
        implementsInterfaces: ["IFraudRiskEvaluator"],
        fields: [
          {
            name: "HighRiskThreshold",
            typeName: "decimal",
            visibility: "public",
            line: 8,
            diffStatus: "added"
          }
        ],
        methods: [
          {
            id: "m-eval-risk",
            name: "EvaluateRiskScoreAsync",
            signature:
              "EvaluateRiskScoreAsync(CheckoutRequest, CancellationToken): Task<RiskDecision>",
            returnType: "Task<RiskDecision>",
            startLine: 18,
            endLine: 52,
            diffStatus: "added",
            callsInternal: ["ComputeCardVelocityAsync", "MeasureIpBillingDistance"],
            callsExternal: []
          }
        ],
        stageId: "stage-orchestration",
        improvementIds: ["imp-missing-tests"]
      },
      {
        id: "node-legacy-rule-checker",
        name: "LegacyRuleChecker",
        kind: "class",
        language: "csharp",
        layer: "application",
        filePath: "src/Application/LegacyRuleChecker.cs",
        startLine: 1,
        endLine: 62,
        diffStatus: "removed",
        inBlastRadius: true,
        summary:
          "Deprecated static country blocklist replaced by FraudRiskEvaluator.",
        diffSummary: "Removed deprecated static rule evaluator.",
        implementsInterfaces: [],
        fields: [],
        methods: [
          {
            id: "m-is-allowed",
            name: "IsAllowed",
            signature: "IsAllowed(CheckoutRequest): bool",
            returnType: "bool",
            startLine: 12,
            endLine: 44,
            diffStatus: "removed",
            callsInternal: [],
            callsExternal: []
          }
        ],
        stageId: "stage-orchestration",
        improvementIds: []
      },
      {
        id: "node-settlement-policy",
        name: "SettlementPolicy",
        kind: "class",
        language: "csharp",
        layer: "domain",
        filePath: "src/Domain/SettlementPolicy.cs",
        startLine: 6,
        endLine: 88,
        diffStatus: "unchanged",
        inBlastRadius: true,
        summary:
          "Pure domain policy computing balanced debit/credit entries and platform fee splits.",
        implementsInterfaces: [],
        fields: [],
        methods: [
          {
            id: "m-balanced-entries",
            name: "BuildBalancedEntries",
            signature:
              "BuildBalancedEntries(CheckoutRequest, FeeTier): IReadOnlyList<LedgerEntry>",
            returnType: "IReadOnlyList<LedgerEntry>",
            startLine: 19,
            endLine: 72,
            diffStatus: "unchanged",
            callsInternal: [],
            callsExternal: []
          }
        ],
        stageId: "stage-domain",
        improvementIds: []
      },
      {
        id: "node-ledger-interface",
        name: "ILedgerRepository",
        kind: "interface",
        language: "csharp",
        layer: "domain",
        filePath: "src/Domain/ILedgerRepository.cs",
        startLine: 1,
        endLine: 26,
        diffStatus: "unchanged",
        inBlastRadius: false,
        summary: "Domain repository port for immutable settlement ledger persistence.",
        implementsInterfaces: [],
        fields: [],
        methods: [
          {
            id: "m-iface-append",
            name: "AppendEntriesAsync",
            signature:
              "AppendEntriesAsync(IReadOnlyList<LedgerEntry>, CancellationToken): Task",
            startLine: 9,
            endLine: 12,
            diffStatus: "unchanged",
            callsInternal: [],
            callsExternal: []
          }
        ],
        stageId: "stage-domain",
        improvementIds: []
      },
      {
        id: "node-sql-ledger-repo",
        name: "SqlLedgerRepository",
        kind: "repository",
        language: "csharp",
        layer: "infrastructure",
        filePath: "src/Infrastructure/SqlLedgerRepository.cs",
        startLine: 11,
        endLine: 136,
        diffStatus: "modified",
        inBlastRadius: true,
        summary:
          "PostgreSQL double-entry ledger store with serializable transaction isolation.",
        diffSummary:
          "Added FindByIdempotencyKeyAsync lookup index query.",
        implementsInterfaces: ["ILedgerRepository"],
        fields: [
          {
            name: "_dataSource",
            typeName: "NpgsqlDataSource",
            visibility: "private",
            line: 14,
            diffStatus: "unchanged"
          }
        ],
        methods: [
          {
            id: "m-find-idemp",
            name: "FindByIdempotencyKeyAsync",
            signature:
              "FindByIdempotencyKeyAsync(string, CancellationToken): Task<OrderReceipt?>",
            startLine: 22,
            endLine: 48,
            diffStatus: "added",
            callsInternal: [],
            callsExternal: []
          },
          {
            id: "m-append-sql",
            name: "AppendEntriesAsync",
            signature:
              "AppendEntriesAsync(IReadOnlyList<LedgerEntry>, CancellationToken): Task",
            startLine: 52,
            endLine: 118,
            diffStatus: "unchanged",
            callsInternal: [],
            callsExternal: []
          }
        ],
        stageId: "stage-infra",
        improvementIds: []
      },
      {
        id: "node-stripe-gateway",
        name: "StripeGatewayClient",
        kind: "service",
        language: "csharp",
        layer: "infrastructure",
        filePath: "src/Infrastructure/StripeGatewayClient.cs",
        startLine: 1,
        endLine: 86,
        diffStatus: "added",
        inBlastRadius: true,
        summary:
          "Outbound HTTP client capturing authorized Stripe PaymentIntents after ledger commit.",
        diffSummary: "Added Stripe PaymentIntent capture client.",
        diffHunk: `@@ -0,0 +1,22 @@
+public sealed class StripeGatewayClient
+{
+  private readonly HttpClient _httpClient;
+
+  public async Task CapturePaymentIntentAsync(string intentId, CancellationToken ct)
+  {
+    using var response = await _httpClient.PostAsync($"/v1/payment_intents/{intentId}/capture", null, ct);
+    response.EnsureSuccessStatusCode();
+  }
+}`,
        implementsInterfaces: ["IPaymentGateway"],
        fields: [
          {
            name: "_httpClient",
            typeName: "HttpClient",
            visibility: "private",
            line: 9,
            diffStatus: "added"
          }
        ],
        methods: [
          {
            id: "m-capture-intent",
            name: "CapturePaymentIntentAsync",
            signature: "CapturePaymentIntentAsync(string, CancellationToken): Task",
            startLine: 16,
            endLine: 42,
            diffStatus: "added",
            callsInternal: [],
            callsExternal: []
          }
        ],
        stageId: "stage-infra",
        improvementIds: ["imp-external-timeout"]
      }
    ],
    edges: [
      {
        id: "edge-ctrl-orch",
        source: "node-checkout-controller",
        target: "node-order-orchestrator",
        kind: "calls",
        label: "ExecuteOrderFlowAsync",
        sourceMethod: "SubmitCheckoutAsync",
        targetMethod: "ExecuteOrderFlowAsync",
        diffStatus: "modified"
      },
      {
        id: "edge-ctrl-sql-bypass",
        source: "node-checkout-controller",
        target: "node-sql-ledger-repo",
        kind: "layer_bypass",
        label: "FindByIdempotencyKeyAsync",
        sourceMethod: "SubmitCheckoutAsync",
        targetMethod: "FindByIdempotencyKeyAsync",
        diffStatus: "added"
      },
      {
        id: "edge-orch-fraud",
        source: "node-order-orchestrator",
        target: "node-fraud-evaluator",
        kind: "calls",
        label: "EvaluateRiskScoreAsync",
        sourceMethod: "ExecuteOrderFlowAsync",
        targetMethod: "EvaluateRiskScoreAsync",
        diffStatus: "added",
        isResolvedFromInterface: true,
        viaInterface: "IFraudRiskEvaluator"
      },
      {
        id: "edge-orch-legacy",
        source: "node-order-orchestrator",
        target: "node-legacy-rule-checker",
        kind: "calls",
        label: "IsAllowed",
        sourceMethod: "ExecuteOrderFlowAsync",
        targetMethod: "IsAllowed",
        diffStatus: "removed"
      },
      {
        id: "edge-orch-policy",
        source: "node-order-orchestrator",
        target: "node-settlement-policy",
        kind: "calls",
        label: "BuildBalancedEntries",
        diffStatus: "unchanged"
      },
      {
        id: "edge-orch-repo",
        source: "node-order-orchestrator",
        target: "node-sql-ledger-repo",
        kind: "calls",
        label: "AppendEntriesAsync",
        diffStatus: "unchanged",
        isResolvedFromInterface: true,
        viaInterface: "ILedgerRepository"
      },
      {
        id: "edge-sql-impl-iface",
        source: "node-sql-ledger-repo",
        target: "node-ledger-interface",
        kind: "implements",
        label: "implements",
        diffStatus: "unchanged"
      },
      {
        id: "edge-orch-stripe",
        source: "node-order-orchestrator",
        target: "node-stripe-gateway",
        kind: "external_io",
        label: "CapturePaymentIntentAsync",
        diffStatus: "added",
        isResolvedFromInterface: true,
        viaInterface: "IPaymentGateway"
      }
    ],
    improvements: [
      {
        id: "imp-layer-bypass",
        title: "API Controller bypasses Application & Domain directly into SqlLedgerRepository",
        severity: "high",
        category: "layer_bypass",
        whatToChange:
          "העבר את בדיקת ה-Idempotency לתוך OrderOrchestrator דרך הממשק ILedgerRepository במקום להזריק את SqlLedgerRepository ישירות ל-CheckoutController.",
        whyItMatters:
          "צימוד ישיר בין שכבת ה-API לתשתית ה-SQL שובר את בידוד השכבות, מקשה על בדיקות יחידה של ה-Controller ועוקף מדיניות הרשאות ולוגים.",
        affectedNodeIds: ["node-checkout-controller", "node-sql-ledger-repo"],
        affectedStageIds: ["stage-ingress"],
        affectedFiles: [
          "src/Api/CheckoutController.cs",
          "src/Application/OrderOrchestrator.cs",
          "src/Domain/ILedgerRepository.cs"
        ],
        suggestedPrompt:
          "Move FindByIdempotencyKeyAsync behind ILedgerRepository and invoke it inside OrderOrchestrator.ExecuteOrderFlowAsync instead of injecting SqlLedgerRepository into CheckoutController.",
        source: "ai"
      },
      {
        id: "imp-external-timeout",
        title: "Outbound Stripe capture runs after SQL commit without Resilience / Outbox retry",
        severity: "high",
        category: "unhandled_external_io",
        whatToChange:
          "Add timeout + idempotent retry policy (Polly / ResiliencePipeline) and persist an outbox settlement state in StripeGatewayClient so transient 5xx responses never leave ledger entries captured without Stripe settlement.",
        whyItMatters:
          "If Stripe returns a transient timeout right after AppendEntriesAsync commits, the ledger records a settled order while no funds were captured.",
        affectedNodeIds: ["node-stripe-gateway", "node-order-orchestrator"],
        affectedStageIds: ["stage-infra"],
        affectedFiles: [
          "src/Infrastructure/StripeGatewayClient.cs",
          "src/Application/OrderOrchestrator.cs"
        ],
        suggestedPrompt:
          "Wrap StripeGatewayClient.CapturePaymentIntentAsync with an idempotent timeout/retry policy and Stripe Idempotency-Key header.",
        source: "ai"
      },
      {
        id: "imp-missing-tests",
        title: "Newly added FraudRiskEvaluator has 0 threshold boundary unit tests",
        severity: "opportunity",
        category: "missing_tests",
        whatToChange:
          "Add focused scenario tests covering velocity spikes, boundary score == 0.82m, and deterministic fallback when geo IP lookup is absent.",
        whyItMatters:
          "Off-by-one threshold drift on 0.82m can silently approve high-risk cards or reject valid checkouts in production.",
        affectedNodeIds: ["node-fraud-evaluator"],
        affectedStageIds: ["stage-orchestration"],
        affectedFiles: ["src/Application/FraudRiskEvaluator.cs"],
        suggestedPrompt:
          "Create tests/FraudRiskEvaluatorTests.cs covering score < 0.82m, score == 0.82m, and velocity spike scenarios.",
        source: "static"
      }
    ],
    architecture: {
      source: "deterministic",
      signature: "demo",
      layers: [
        {
          id: "demo-api",
          name: "API",
          purpose: "Takes checkout requests and webhooks from the outside world.",
          depth: 0,
          children: [],
          childCount: 0,
          modules: ["src/Api/CheckoutController.cs"],
          moduleCount: 1,
          flows: ["scen-realtime-checkout", "scen-webhook-reconciliation"],
          calls: [{ toLayerId: "demo-application", why: "Hands each order to the orchestrator", weight: 3 }],
          overlayCounts: { change: 1 }
        },
        {
          id: "demo-application",
          name: "Application",
          purpose: "Runs the checkout: fraud checks, orchestration and legacy rules.",
          depth: 0,
          children: [
            {
              id: "demo-orchestration",
              name: "Orchestration",
              purpose: "Coordinates each order from request to settlement.",
              depth: 1,
              parentId: "demo-application",
              children: [],
              childCount: 0,
              modules: ["src/Application/OrderOrchestrator.cs"],
              moduleCount: 1,
              flows: ["scen-realtime-checkout", "scen-webhook-reconciliation"],
              calls: [{ toLayerId: "demo-risk", why: "Scores every payment before capture", weight: 2 }]
            },
            {
              id: "demo-risk",
              name: "Risk",
              purpose: "Decides whether a payment looks fraudulent.",
              depth: 1,
              parentId: "demo-application",
              children: [],
              childCount: 0,
              modules: ["src/Application/FraudRiskEvaluator.cs", "src/Application/LegacyRuleChecker.cs"],
              moduleCount: 2,
              flows: ["scen-realtime-checkout"],
              calls: []
            }
          ],
          childCount: 2,
          modules: [],
          moduleCount: 3,
          flows: ["scen-realtime-checkout", "scen-webhook-reconciliation"],
          calls: [
            { toLayerId: "demo-domain", why: "Applies settlement rules", weight: 2 },
            { toLayerId: "demo-infrastructure", why: "Records entries and charges cards", weight: 3 }
          ],
          overlayCounts: { change: 1, improvements: 1 }
        },
        {
          id: "demo-domain",
          name: "Domain",
          purpose: "Holds the settlement policy and the ledger contract.",
          depth: 0,
          children: [],
          childCount: 0,
          modules: ["src/Domain/SettlementPolicy.cs", "src/Domain/ILedgerRepository.cs"],
          moduleCount: 2,
          flows: ["scen-realtime-checkout", "scen-nightly-trial-balance"],
          calls: []
        },
        {
          id: "demo-infrastructure",
          name: "Infrastructure",
          purpose: "Talks to SQL and the Stripe payment gateway.",
          depth: 0,
          children: [],
          childCount: 0,
          modules: ["src/Infrastructure/SqlLedgerRepository.cs", "src/Infrastructure/StripeGatewayClient.cs"],
          moduleCount: 2,
          flows: ["scen-realtime-checkout", "scen-nightly-trial-balance"],
          calls: [{ toLayerId: "demo-domain", why: "Implements the ledger contract", weight: 1 }]
        }
      ]
    },
    scenarios: [
      {
        id: "scen-realtime-checkout",
        rank: 1,
        title: "Realtime Customer Checkout & Fraud Settlement",
        triggerKind: "http_route",
        triggerLabel: "POST /api/checkout",
        story:
          "Customer checkout requests arrive over HTTP with an idempotency token, score real-time card velocity and geographic anomalies before authorization, and commit balanced double-entry rows prior to gateway capture.",
        outcome:
          "Returns an idempotent settlement receipt once PostgreSQL ledger entries and Stripe funds capture complete, or declines high-risk attempts before any ledger mutation.",
        diffStatus: "modified",
        behavioralDiffSummary:
          "Adds pre-flight SQL idempotency lookup at API ingress, replaces the static country blocklist with weighted 0.82 fraud scoring, and captures Stripe PaymentIntents post-commit.",
        externalDependencies: [
          { kind: "sql-database", label: "PostgreSQL Ledger" },
          { kind: "http-api", label: "Stripe Capture API" }
        ],
        improvementIds: [
          "imp-layer-bypass",
          "imp-missing-tests",
          "imp-external-timeout"
        ],
        decisionsCount: 7,
        changedStepsCount: 3,
        steps: [
          {
            id: "step-checkout-ingress",
            order: 1,
            title: "Validate Idempotency Token & Deduplicate Request",
            role: "API Ingress & Deduplication",
            story:
              "Validates the inbound checkout payload and checks whether X-Idempotency-Key already produced a settled receipt. Duplicate retries return the cached receipt immediately while new orders advance to orchestration.",
            diffStatus: "modified",
            behavioralChange:
              "Propagates X-Idempotency-Key header and queries PostgreSQL directly from the API controller before orchestration.",
            nodeId: "node-checkout-controller",
            collaboratorNodeIds: [
              "node-sql-ledger-repo",
              "node-order-orchestrator"
            ],
            methodId: "m-submit-checkout",
            filePath: "src/Api/CheckoutController.cs",
            startLine: 42,
            endLine: 54,
            decisions: [
              {
                id: "dec-s1-missing-key",
                kind: "guard",
                predicateSource: "string.IsNullOrWhiteSpace(idempotencyKey)",
                plainLanguage:
                  "Reject checkout requests missing an X-Idempotency-Key header with HTTP 400.",
                line: 47,
                diffStatus: "added"
              },
              {
                id: "dec-s1-existing-receipt",
                kind: "guard",
                predicateSource: "existing is not null",
                plainLanguage:
                  "Short-circuit and return HTTP 200 immediately if a settled receipt already exists for this key.",
                line: 50,
                diffStatus: "added"
              }
            ],
            contracts: [
              {
                id: "ct-checkout-request",
                name: "CheckoutRequest",
                displayName: "Checkout Request Payload",
                diffStatus: "modified",
                fields: [
                  {
                    name: "PaymentIntentId",
                    typeName: "string",
                    diffStatus: "unchanged"
                  },
                  {
                    name: "AmountCents",
                    typeName: "long",
                    diffStatus: "unchanged"
                  },
                  {
                    name: "CardFingerprint",
                    typeName: "string",
                    diffStatus: "added"
                  },
                  {
                    name: "ClientIp",
                    typeName: "string",
                    diffStatus: "added"
                  }
                ]
              }
            ],
            externalDependencies: [
              { kind: "sql-database", label: "PostgreSQL Ledger" }
            ],
            improvementIds: ["imp-layer-bypass"],
            codeSnippet: `  [HttpPost("checkout")]
  public async Task<IActionResult> SubmitCheckoutAsync(
    [FromBody] CheckoutRequest request,
    [FromHeader(Name = "X-Idempotency-Key")] string idempotencyKey,
    CancellationToken cancellationToken)
  {
    if (string.IsNullOrWhiteSpace(idempotencyKey))
      return BadRequest("Missing X-Idempotency-Key header.");
    var existing = await _sqlLedger.FindByIdempotencyKeyAsync(idempotencyKey, cancellationToken);
    if (existing is not null) return Ok(existing);
    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, idempotencyKey, cancellationToken);
    return Accepted(receipt);
  }`,
            diffHunk: `@@ -42,8 +42,13 @@ public sealed class CheckoutController : ControllerBase
   [HttpPost("checkout")]
   public async Task<IActionResult> SubmitCheckoutAsync(
     [FromBody] CheckoutRequest request,
+    [FromHeader(Name = "X-Idempotency-Key")] string idempotencyKey,
     CancellationToken cancellationToken)
   {
+    if (string.IsNullOrWhiteSpace(idempotencyKey))
+      return BadRequest("Missing X-Idempotency-Key header.");
-    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, cancellationToken);
+    var existing = await _sqlLedger.FindByIdempotencyKeyAsync(idempotencyKey, cancellationToken);
+    if (existing is not null) return Ok(existing);
+    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, idempotencyKey, cancellationToken);
     return Accepted(receipt);
   }`
          },
          {
            id: "step-fraud-scoring",
            order: 2,
            title: "Evaluate Real-Time Card Velocity & Geo Risk Gate",
            role: "Pre-Authorization Fraud Scoring",
            story:
              "Measures sliding-window card attempt velocity and IP-to-billing country distance before funds move. Declines checkouts scoring at or above 0.82 cleanly without mutating the settlement ledger.",
            diffStatus: "added",
            behavioralChange:
              "Replaces deprecated LegacyRuleChecker blocklist with weighted real-time risk scoring and deterministic fallback.",
            nodeId: "node-fraud-evaluator",
            collaboratorNodeIds: [
              "node-order-orchestrator",
              "node-legacy-rule-checker"
            ],
            methodId: "m-eval-risk",
            filePath: "src/Application/FraudRiskEvaluator.cs",
            startLine: 12,
            endLine: 25,
            decisions: [
              {
                id: "dec-s2-geo-fallback",
                kind: "branch",
                predicateSource: "string.IsNullOrEmpty(request.ClientIp)",
                plainLanguage:
                  "Fall back to neutral 0.15 distance weight when client IP metadata is absent from proxy headers.",
                line: 17,
                diffStatus: "added"
              },
              {
                id: "dec-s2-decline-threshold",
                kind: "guard",
                predicateSource: "score >= HighRiskThreshold",
                plainLanguage:
                  "Decline order pre-settlement with HIGH_VELOCITY_RISK when composite risk score reaches 0.82 or higher.",
                line: 21,
                diffStatus: "added"
              }
            ],
            contracts: [
              {
                id: "ct-risk-decision",
                name: "RiskDecision",
                displayName: "Fraud Risk Decision",
                diffStatus: "added",
                fields: [
                  {
                    name: "Score",
                    typeName: "decimal",
                    diffStatus: "added"
                  },
                  {
                    name: "FeeTier",
                    typeName: "FeeTier",
                    diffStatus: "added"
                  },
                  {
                    name: "ReasonCode",
                    typeName: "string?",
                    diffStatus: "added"
                  }
                ]
              }
            ],
            externalDependencies: [],
            improvementIds: ["imp-missing-tests"],
            codeSnippet: `  public async Task<RiskDecision> EvaluateRiskScoreAsync(
    CheckoutRequest request,
    CancellationToken cancellationToken)
  {
    var velocity = await ComputeCardVelocityAsync(request.CardFingerprint, cancellationToken);
    var geoWeight = string.IsNullOrEmpty(request.ClientIp)
      ? 0.15m
      : MeasureIpBillingDistance(request.ClientIp, request.BillingCountry);
    var score = Math.Round(velocity * 0.65m + geoWeight * 0.35m, 2);
    if (score >= HighRiskThreshold)
      return RiskDecision.Declined(score, "HIGH_VELOCITY_RISK");
    return RiskDecision.Approved(score, FeeTier.FromScore(score));
  }`,
            diffHunk: `@@ -12,8 +12,14 @@ public sealed class FraudRiskEvaluator : IFraudRiskEvaluator
   public async Task<RiskDecision> EvaluateRiskScoreAsync(
     CheckoutRequest request,
     CancellationToken cancellationToken)
   {
-    var allowed = LegacyCountryList.Contains(request.BillingCountry);
-    if (!allowed) return RiskDecision.Declined(1.0m, "COUNTRY_BLOCKED");
-    return RiskDecision.Approved(0.0m, FeeTier.Standard);
+    var velocity = await ComputeCardVelocityAsync(request.CardFingerprint, cancellationToken);
+    var geoWeight = string.IsNullOrEmpty(request.ClientIp)
+      ? 0.15m
+      : MeasureIpBillingDistance(request.ClientIp, request.BillingCountry);
+    var score = Math.Round(velocity * 0.65m + geoWeight * 0.35m, 2);
+    if (score >= HighRiskThreshold)
+      return RiskDecision.Declined(score, "HIGH_VELOCITY_RISK");
+    return RiskDecision.Approved(score, FeeTier.FromScore(score));
   }`
          },
          {
            id: "step-ledger-commit",
            order: 3,
            title: "Compute & Commit Balanced Double-Entry Ledger",
            role: "Domain Policy & SQL Persistence",
            story:
              "Constructs balanced customer debit, merchant credit, and platform fee entries for the approved risk tier. Appends all rows atomically inside a serializable PostgreSQL transaction.",
            diffStatus: "unchanged",
            nodeId: "node-settlement-policy",
            collaboratorNodeIds: [
              "node-sql-ledger-repo",
              "node-ledger-interface"
            ],
            methodId: "m-balanced-entries",
            filePath: "src/Domain/SettlementPolicy.cs",
            startLine: 19,
            endLine: 31,
            decisions: [
              {
                id: "dec-s3-invariant",
                kind: "throw",
                predicateSource: "debitSum != creditSum",
                plainLanguage:
                  "Abort transaction with LedgerImbalanceException if computed debits and credits diverge by even one cent.",
                line: 27,
                diffStatus: "unchanged"
              }
            ],
            contracts: [
              {
                id: "ct-ledger-entry",
                name: "LedgerEntry",
                displayName: "Immutable Ledger Entry",
                diffStatus: "unchanged",
                fields: [
                  {
                    name: "EntryId",
                    typeName: "Guid",
                    diffStatus: "unchanged"
                  },
                  {
                    name: "Direction",
                    typeName: "Debit | Credit",
                    diffStatus: "unchanged"
                  },
                  {
                    name: "AmountCents",
                    typeName: "long",
                    diffStatus: "unchanged"
                  }
                ]
              }
            ],
            externalDependencies: [
              { kind: "sql-database", label: "PostgreSQL Ledger" }
            ],
            improvementIds: [],
            codeSnippet: `  public IReadOnlyList<LedgerEntry> BuildBalancedEntries(
    CheckoutRequest request,
    FeeTier feeTier)
  {
    var feeCents = feeTier.ComputePlatformFee(request.AmountCents);
    var entries = LedgerEntry.CreateBalancedPair(request.OrderId, request.AmountCents, feeCents);
    var (debitSum, creditSum) = LedgerMath.SumSides(entries);
    if (debitSum != creditSum)
      throw new LedgerImbalanceException(request.OrderId, debitSum, creditSum);
    return entries;
  }`
          },
          {
            id: "step-gateway-capture",
            order: 4,
            title: "Capture Authorized Funds via Stripe Gateway",
            role: "External Payment Capture I/O",
            story:
              "Executes the outbound Stripe PaymentIntent capture call once double-entry ledger rows commit. Confirms HTTP 2xx settlement status before returning the final receipt.",
            diffStatus: "added",
            behavioralChange:
              "Adds synchronous POST /v1/payment_intents/{id}/capture call immediately after SQL commit.",
            nodeId: "node-stripe-gateway",
            collaboratorNodeIds: ["node-order-orchestrator"],
            methodId: "m-capture-intent",
            filePath: "src/Infrastructure/StripeGatewayClient.cs",
            startLine: 12,
            endLine: 24,
            decisions: [
              {
                id: "dec-s4-empty-intent",
                kind: "guard",
                predicateSource: "string.IsNullOrWhiteSpace(intentId)",
                plainLanguage:
                  "Guard against empty PaymentIntent identifiers before issuing an outbound HTTP POST.",
                line: 15,
                diffStatus: "added"
              },
              {
                id: "dec-s4-http-status",
                kind: "throw",
                predicateSource: "!response.IsSuccessStatusCode",
                plainLanguage:
                  "Raise PaymentCaptureException when Stripe responds with a non-2xx HTTP status code.",
                line: 21,
                diffStatus: "added"
              }
            ],
            contracts: [
              {
                id: "ct-order-receipt",
                name: "OrderReceipt",
                displayName: "Settlement Receipt",
                diffStatus: "modified",
                fields: [
                  {
                    name: "OrderId",
                    typeName: "Guid",
                    diffStatus: "unchanged"
                  },
                  {
                    name: "Status",
                    typeName: "ReceiptStatus",
                    diffStatus: "modified"
                  },
                  {
                    name: "CapturedAtUtc",
                    typeName: "DateTimeOffset?",
                    diffStatus: "added"
                  },
                  {
                    name: "LegacyRuleTag",
                    typeName: "string",
                    diffStatus: "removed"
                  }
                ]
              }
            ],
            externalDependencies: [
              { kind: "http-api", label: "Stripe Capture API" }
            ],
            improvementIds: ["imp-external-timeout"],
            codeSnippet: `  public async Task CapturePaymentIntentAsync(
    string intentId,
    CancellationToken ct)
  {
    if (string.IsNullOrWhiteSpace(intentId))
      throw new ArgumentException("PaymentIntent ID is required.", nameof(intentId));
    using var response = await _httpClient.PostAsync(
      $"/v1/payment_intents/{intentId}/capture",
      content: null,
      ct);
    if (!response.IsSuccessStatusCode)
      throw new PaymentCaptureException(intentId, response.StatusCode);
  }`,
            diffHunk: `@@ -12,4 +12,13 @@ public sealed class StripeGatewayClient : IPaymentGateway
   public async Task CapturePaymentIntentAsync(
     string intentId,
     CancellationToken ct)
   {
+    if (string.IsNullOrWhiteSpace(intentId))
+      throw new ArgumentException("PaymentIntent ID is required.", nameof(intentId));
+    using var response = await _httpClient.PostAsync(
+      $"/v1/payment_intents/{intentId}/capture",
+      content: null,
+      ct);
+    if (!response.IsSuccessStatusCode)
+      throw new PaymentCaptureException(intentId, response.StatusCode);
   }`
          }
        ]
      },
      {
        id: "scen-webhook-reconciliation",
        rank: 2,
        title: "Streaming Webhook Reconciliation & Audit Archival",
        triggerKind: "event_consumer",
        triggerLabel: "Event Hub · settlement-webhooks",
        story:
          "Signed Stripe settlement events stream from Azure Event Hubs into the webhook consumer, verify HMAC replay windows, archive raw signed envelopes to Blob Storage, and reconcile SQL ledger status.",
        outcome:
          "Guarantees eventual ledger reconciliation and immutable compliance archives even when synchronous capture calls time out.",
        diffStatus: "added",
        behavioralDiffSummary:
          "Introduces Azure Event Hubs partition consumer with Blob Storage raw payload archival and idempotent SQL ledger reconciliation.",
        externalDependencies: [
          { kind: "azure-eventhub", label: "Settlement Event Hub" },
          { kind: "blob-storage", label: "Audit Blob Archive" },
          { kind: "sql-database", label: "PostgreSQL Ledger" }
        ],
        improvementIds: [],
        decisionsCount: 4,
        changedStepsCount: 2,
        steps: [
          {
            id: "step-webhook-verify",
            order: 1,
            title: "Consume Event Hub Batch & Verify Signature Window",
            role: "Event Stream Ingress",
            story:
              "Reads partitioned settlement envelopes from Azure Event Hubs and validates cryptographic HMAC signatures within a 5-minute replay tolerance. Invalid or expired envelopes route to dead-letter quarantine.",
            diffStatus: "added",
            behavioralChange:
              "Adds HMAC signature timestamp guard before deserializing webhook envelopes.",
            nodeId: "node-checkout-controller",
            collaboratorNodeIds: ["node-order-orchestrator"],
            methodId: "m-webhook",
            filePath: "src/Api/CheckoutController.cs",
            startLine: 62,
            endLine: 74,
            decisions: [
              {
                id: "dec-w1-sig",
                kind: "guard",
                predicateSource: "!StripeSignature.Verify(rawJson, sigHeader, toleranceSeconds: 300)",
                plainLanguage:
                  "Reject unsigned or replay-expired webhook payloads before touching reconciliation state.",
                line: 66,
                diffStatus: "added"
              },
              {
                id: "dec-w1-try",
                kind: "try_catch",
                predicateSource: "catch (JsonException ex)",
                plainLanguage:
                  "Quarantine malformed event payloads to dead-letter storage without blocking the Event Hub partition.",
                line: 71,
                diffStatus: "added"
              }
            ],
            contracts: [
              {
                id: "ct-stripe-event",
                name: "StripeSettlementEvent",
                displayName: "Signed Webhook Envelope",
                diffStatus: "added",
                fields: [
                  {
                    name: "EventId",
                    typeName: "string",
                    diffStatus: "added"
                  },
                  {
                    name: "PaymentIntentId",
                    typeName: "string",
                    diffStatus: "added"
                  },
                  {
                    name: "SettledAmountCents",
                    typeName: "long",
                    diffStatus: "added"
                  }
                ]
              }
            ],
            externalDependencies: [
              { kind: "azure-eventhub", label: "Settlement Event Hub" }
            ],
            improvementIds: [],
            codeSnippet: `  public async Task<IActionResult> HandleWebhookAsync(
    string rawJson,
    string sigHeader,
    CancellationToken ct)
  {
    if (!StripeSignature.Verify(rawJson, sigHeader, toleranceSeconds: 300))
      return Unauthorized("Invalid or expired webhook signature.");
    try
    {
      var evt = StripeSettlementEvent.Parse(rawJson);
      await _orchestrator.ReconcileWebhookAsync(evt, ct);
      return Ok();
    }
    catch (JsonException ex) { return BadRequest(ex.Message); }
  }`,
            diffHunk: `@@ -62,6 +62,14 @@ public sealed class CheckoutController : ControllerBase
   public async Task<IActionResult> HandleWebhookAsync(
     string rawJson,
     string sigHeader,
     CancellationToken ct)
   {
+    if (!StripeSignature.Verify(rawJson, sigHeader, toleranceSeconds: 300))
+      return Unauthorized("Invalid or expired webhook signature.");
+    try
+    {
       var evt = StripeSettlementEvent.Parse(rawJson);
       await _orchestrator.ReconcileWebhookAsync(evt, ct);
       return Ok();
+    }
+    catch (JsonException ex) { return BadRequest(ex.Message); }
   }`
          },
          {
            id: "step-webhook-archive-reconcile",
            order: 2,
            title: "Archive Signed Envelope & Reconcile SQL Ledger",
            role: "Audit Archive & Ledger Reconciliation",
            story:
              "Writes the immutable signed webhook payload to Azure Blob Storage with exponential retry on transient storage throttling, then appends any missing settlement entries in PostgreSQL.",
            diffStatus: "added",
            behavioralChange:
              "Persists compliance blob archive prior to marking ledger partition settled.",
            nodeId: "node-order-orchestrator",
            collaboratorNodeIds: ["node-sql-ledger-repo"],
            methodId: "m-reconcile",
            filePath: "src/Application/OrderOrchestrator.cs",
            startLine: 88,
            endLine: 100,
            decisions: [
              {
                id: "dec-w2-retry",
                kind: "retry",
                predicateSource: "RetryPolicy.Exponential(maxAttempts: 3)",
                plainLanguage:
                  "Retry Blob Storage archival up to 3 attempts with exponential backoff on HTTP 429/503 responses.",
                line: 92,
                diffStatus: "added"
              },
              {
                id: "dec-w2-already-settled",
                kind: "guard",
                predicateSource: "await _ledgerRepository.IsEventReconciledAsync(evt.EventId, ct)",
                plainLanguage:
                  "Skip duplicate Event Hub redeliveries when EventId is already recorded in PostgreSQL.",
                line: 95,
                diffStatus: "unchanged"
              }
            ],
            contracts: [
              {
                id: "ct-reconcile-checkpoint",
                name: "ReconciliationRecord",
                displayName: "Reconciliation Checkpoint",
                diffStatus: "added",
                fields: [
                  {
                    name: "EventId",
                    typeName: "string",
                    diffStatus: "added"
                  },
                  {
                    name: "BlobUri",
                    typeName: "Uri",
                    diffStatus: "added"
                  },
                  {
                    name: "ReconciledAtUtc",
                    typeName: "DateTimeOffset",
                    diffStatus: "unchanged"
                  }
                ]
              }
            ],
            externalDependencies: [
              { kind: "blob-storage", label: "Audit Blob Archive" },
              { kind: "sql-database", label: "PostgreSQL Ledger" }
            ],
            improvementIds: [],
            codeSnippet: `  public async Task ReconcileWebhookAsync(
    StripeSettlementEvent evt,
    CancellationToken ct)
  {
    var blobUri = await RetryPolicy.Exponential(maxAttempts: 3)
      .ExecuteAsync(() => _auditBlobStore.ArchiveEventAsync(evt, ct));
    if (await _ledgerRepository.IsEventReconciledAsync(evt.EventId, ct))
      return;
    var entries = _settlementPolicy.BuildReconciliationEntries(evt, blobUri);
    await _ledgerRepository.AppendEntriesAsync(entries, ct);
  }`,
            diffHunk: `@@ -88,7 +88,11 @@ public sealed class OrderOrchestrator
   public async Task ReconcileWebhookAsync(
     StripeSettlementEvent evt,
     CancellationToken ct)
   {
+    var blobUri = await RetryPolicy.Exponential(maxAttempts: 3)
+      .ExecuteAsync(() => _auditBlobStore.ArchiveEventAsync(evt, ct));
     if (await _ledgerRepository.IsEventReconciledAsync(evt.EventId, ct))
       return;
-    var entries = _settlementPolicy.BuildReconciliationEntries(evt);
+    var entries = _settlementPolicy.BuildReconciliationEntries(evt, blobUri);
     await _ledgerRepository.AppendEntriesAsync(entries, ct);
   }`
          }
        ]
      },
      {
        id: "scen-nightly-trial-balance",
        rank: 3,
        title: "Nightly Multi-Currency Trial Balance & Snapshot",
        triggerKind: "orchestrator",
        triggerLabel: "Scheduled · 00:15 UTC Close",
        story:
          "Scheduled settlement verification scans finalized PostgreSQL ledger partitions across currencies, validates zero-sum double-entry invariants, and exports signed daily manifests to Blob Storage.",
        outcome:
          "Produces an immutable finance close snapshot and raises an immediate balance alert if any currency book drifts.",
        diffStatus: "unchanged",
        externalDependencies: [
          { kind: "sql-database", label: "PostgreSQL Ledger" },
          { kind: "blob-storage", label: "Snapshot Blob Store" }
        ],
        improvementIds: [],
        decisionsCount: 2,
        changedStepsCount: 0,
        steps: [
          {
            id: "step-trial-scan",
            order: 1,
            title: "Aggregate Partition Totals Across Currency Books",
            role: "SQL Read-Replica Aggregation",
            story:
              "Streams closed settlement entries from PostgreSQL grouped by ISO currency code and verifies debit-credit parity before generating export manifests.",
            diffStatus: "unchanged",
            nodeId: "node-sql-ledger-repo",
            collaboratorNodeIds: ["node-ledger-interface"],
            methodId: "m-append-sql",
            filePath: "src/Infrastructure/SqlLedgerRepository.cs",
            startLine: 102,
            endLine: 114,
            decisions: [
              {
                id: "dec-tb-loop",
                kind: "loop",
                predicateSource: "foreach (var book in currencyBooks)",
                plainLanguage:
                  "Iterate each active ISO currency book and verify net settlement balance equals zero.",
                line: 107,
                diffStatus: "unchanged"
              }
            ],
            contracts: [
              {
                id: "ct-currency-book",
                name: "CurrencyTrialBalance",
                displayName: "Currency Trial Balance",
                diffStatus: "unchanged",
                fields: [
                  {
                    name: "CurrencyCode",
                    typeName: "string",
                    diffStatus: "unchanged"
                  },
                  {
                    name: "NetDeltaCents",
                    typeName: "long",
                    diffStatus: "unchanged"
                  }
                ]
              }
            ],
            externalDependencies: [
              { kind: "sql-database", label: "PostgreSQL Ledger" }
            ],
            improvementIds: [],
            codeSnippet: `  public async Task<IReadOnlyList<CurrencyTrialBalance>> ReadDailyBalancesAsync(
    DateOnly closeDate,
    CancellationToken ct)
  {
    var currencyBooks = await QueryPartitionTotalsAsync(closeDate, ct);
    foreach (var book in currencyBooks)
      book.EnsureBalanced();
    return currencyBooks;
  }`
          },
          {
            id: "step-trial-export",
            order: 2,
            title: "Export Signed Close Manifest to Blob Storage",
            role: "Compliance Snapshot Export",
            story:
              "Serializes the verified multi-currency trial balance into a SHA-256 signed manifest and uploads it to immutable Azure Blob Storage.",
            diffStatus: "unchanged",
            nodeId: "node-settlement-policy",
            collaboratorNodeIds: ["node-sql-ledger-repo"],
            filePath: "src/Domain/SettlementPolicy.cs",
            startLine: 74,
            endLine: 84,
            decisions: [
              {
                id: "dec-tb-empty",
                kind: "guard",
                predicateSource: "books.Count == 0",
                plainLanguage:
                  "Emit an empty-day heartbeat manifest when zero settlement transactions occurred during the close window.",
                line: 78,
                diffStatus: "unchanged"
              }
            ],
            contracts: [],
            externalDependencies: [
              { kind: "blob-storage", label: "Snapshot Blob Store" }
            ],
            improvementIds: [],
            codeSnippet: `  public DailyCloseManifest BuildDailyManifest(
    DateOnly closeDate,
    IReadOnlyList<CurrencyTrialBalance> books)
  {
    if (books.Count == 0)
      return DailyCloseManifest.EmptyHeartbeat(closeDate);
    return DailyCloseManifest.FromVerifiedBooks(closeDate, books);
  }`
          }
        ]
      }
    ],
    pinnedChanges: [
      {
        id: "pin-demo-1",
        targetType: "node",
        targetId: "node-checkout-controller",
        targetLabel: "CheckoutController",
        filePath: "src/Api/CheckoutController.cs",
        line: 48,
        instruction:
          "נתק את התלות הישירה ב-SqlLedgerRepository והעבר את בדיקת ה-Idempotency לתוך OrderOrchestrator.",
        createdAt: new Date().toISOString()
      }
    ]
  };
}
