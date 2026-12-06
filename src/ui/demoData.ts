import type { FlowLensSettings, FlowLensSnapshot } from "./types";

export const DEFAULT_MCP_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      flowlens: {
        command: "npx",
        args: ["-y", "flowlens", "--mcp"]
      }
    }
  },
  null,
  2
);

export const DEFAULT_SETTINGS: FlowLensSettings = {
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
    branchPrefix: "flowlens/",
    enableAzdoMcp: true
  },
  integrations: {
    copilotExtensionInstalled: true,
    claudeMcpInstalled: true,
    mcpConfigSnippet: DEFAULT_MCP_SNIPPET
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

export function createDemoSnapshot(): FlowLensSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    target: {
      rawInput: "https://github.com/dvireich/FlowLens/pull/42",
      kind: "pr",
      repoPath: "C:\\Repositories\\OrderPulse",
      repoName: "OrderPulse",
      repoFullName: "dvireich/OrderPulse",
      githubHost: "github.com",
      defaultBranch: "main",
      currentBranch: "feat/realtime-settlement-pipeline",
      baseRef: "main",
      headRef: "feat/realtime-settlement-pipeline",
      displayLabel: "PR #42 · Realtime Settlement & Fraud Guard",
      branchName: "feat/realtime-settlement-pipeline",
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
        url: "https://github.com/dvireich/FlowLens/pull/42",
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
          url: "https://github.com/dvireich/FlowLens/pull/42",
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
          url: "https://github.com/dvireich/FlowLens/pull/39",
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
-    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, cancellationToken);
+    var existing = await _sqlLedger.FindByIdempotencyKeyAsync(idempotencyKey, cancellationToken);
+    if (existing is not null) return Ok(existing);
+    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, idempotencyKey, cancellationToken);
     return Accepted(receipt);
   }`,
        codeSnippet: `public sealed class CheckoutController : ControllerBase
{
  private readonly OrderOrchestrator _orchestrator;
  private readonly SqlLedgerRepository _sqlLedger;

  public async Task<IActionResult> SubmitCheckoutAsync(
    CheckoutRequest request,
    string idempotencyKey,
    CancellationToken cancellationToken)
  {
    var existing = await _sqlLedger.FindByIdempotencyKeyAsync(idempotencyKey, cancellationToken);
    if (existing is not null) return Ok(existing);
    var receipt = await _orchestrator.ExecuteOrderFlowAsync(request, idempotencyKey, cancellationToken);
    return Accepted(receipt);
  }
}`,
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
            endLine: 56,
            diffStatus: "modified",
            summary:
              "Validates idempotency header and dispatches checkout flow.",
            callsInternal: [],
            callsExternal: [
              "SqlLedgerRepository.FindByIdempotencyKeyAsync",
              "OrderOrchestrator.ExecuteOrderFlowAsync"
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
