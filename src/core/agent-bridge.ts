import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  completePrompt,
  executeCodeChangesInWorktree
} from "../providers/ai-provider.js";
import {
  loadSettings as loadStoreSettings,
  resolveExecutableInPath
} from "../providers/settings-store.js";
import { createForgePullRequest, resolveAzdoAuth, resolveGitHubAuth } from "./forge.js";
import { filesInLayer, findArchitectureLayer } from "./architecture-model.js";
import { runCmd } from "./git-utils.js";
import type {
  AgentRunState,
  ApplyChangesRequest,
  DeepQuestionRequest,
  DeepQuestionResponse,
  EnvironmentCapabilities,
  MoleCodeSnapshot,
  FlowScenario,
  ForgeRepoRef,
  PinnedChangeItem
} from "./types.js";

export type CustomQuestionRunner = (
  prompt: string,
  snapshot: MoleCodeSnapshot,
  req: DeepQuestionRequest
) => Promise<string>;

export type CustomChangeApplier = (ctx: {
  worktreePath: string;
  prompt: string;
  items: PinnedChangeItem[];
  snapshot: MoleCodeSnapshot;
}) => Promise<void>;

const cliProbeCache = new Map<string, boolean>();
let authProbeCache: {
  expiresAt: number;
  key: string;
  ghSource: EnvironmentCapabilities["forges"]["githubAuth"];
  azSource: EnvironmentCapabilities["forges"]["azdoAuth"];
} | null = null;

export function invalidateCapabilitiesCache(): void {
  authProbeCache = null;
}

async function commandExists(cmd: string, cwd: string): Promise<boolean> {
  const cached = cliProbeCache.get(cmd);
  if (cached !== undefined) {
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

export async function detectEnvironmentCapabilities(
  cwd: string,
  forge: ForgeRepoRef
): Promise<EnvironmentCapabilities> {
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
  let ghSource: EnvironmentCapabilities["forges"]["githubAuth"] = "unauthenticated";
  let azSource: EnvironmentCapabilities["forges"]["azdoAuth"] = "unauthenticated";

  if (authProbeCache && authProbeCache.key === cacheKey && Date.now() < authProbeCache.expiresAt) {
    ghSource = authProbeCache.ghSource;
    azSource = authProbeCache.azSource;
  } else {
    const ghAuthPromise = resolveGitHubAuth(
      forge.provider === "github" ? forge.host : "github.com",
      cwd
    );
    const azAuthPromise =
      forge.provider === "azdo"
        ? resolveAzdoAuth(forge.host, forge.ownerOrOrg, cwd)
        : Promise.resolve({
            source: (process.env.MOLECODE_AZDO_TOKEN ||
            process.env.AZURE_DEVOPS_EXT_PAT ||
            process.env.AZDO_PAT ||
            process.env.SYSTEM_ACCESSTOKEN
              ? "env"
              : "unauthenticated") as EnvironmentCapabilities["forges"]["azdoAuth"]
          });

    const [ghAuth, azAuth] = await Promise.all([ghAuthPromise, azAuthPromise]);
    ghSource = ghAuth.source;
    azSource = azAuth.source;
    authProbeCache = {
      key: cacheKey,
      expiresAt: Date.now() + 60_000,
      ghSource,
      azSource
    };
  }

  const openAiKey = Boolean(
    process.env.OPENAI_API_KEY?.trim() || loadStoreSettings().ai.openai.apiKey
  );
  const anthropicKey = Boolean(
    process.env.ANTHROPIC_API_KEY?.trim() || loadStoreSettings().ai.anthropic.apiKey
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

const MAX_PROMPT_SNIPPET_LINES = 40;
/** CLI agents (e.g. Copilot CLI) need ~20s to cold-start and ~40s for a grounded flow prompt. */
const DEEP_QUESTION_TIMEOUT_MS = 120_000;
const MAX_FALLBACK_SNIPPET_LINES = 12;
const MAX_FALLBACK_EVIDENCE_STEPS = 3;

function firstLines(text: string, maxLines: number): string {
  const lines = text.split(/\r?\n/);
  return lines.length > maxLines
    ? `${lines.slice(0, maxLines).join("\n")}\n…`
    : text;
}

function codeFenceLanguage(filePath: string): string {
  return path.extname(filePath).replace(/^\./, "") || "text";
}

/** Grounds a question about one flow (journey) in its steps' code locations, snippets, and diffs. */
function buildScenarioContext(
  snapshot: MoleCodeSnapshot,
  scenario: FlowScenario
): {
  contextMarkdown: string;
  referencedFiles: string[];
  deterministicSummary: string;
} {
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
      steps
        .map(({ step }) => step.filePath)
        .filter((f) => f && f !== "external")
    )
  );

  const stepSections = steps.map(({ step, location, codeSnippet, diffHunk }) =>
    [
      `Step ${step.order}: ${step.title} (${step.role}, diff: ${step.diffStatus}) at ${location}`,
      `What it does: ${step.story}`,
      step.behavioralChange ? `Behavioral change: ${step.behavioralChange}` : "",
      codeSnippet
        ? `Source Code:\n${firstLines(codeSnippet, MAX_PROMPT_SNIPPET_LINES)}`
        : "",
      diffHunk ? `Git Diff Hunk:\n${firstLines(diffHunk, MAX_PROMPT_SNIPPET_LINES)}` : ""
    ]
      .filter(Boolean)
      .join("\n")
  );

  const contextMarkdown = [
    `Selected Flow: ${scenario.title} [${scenario.triggerLabel}] (diff: ${scenario.diffStatus})`,
    `Story: ${scenario.story} ${scenario.outcome}`.trim(),
    scenario.behavioralDiffSummary
      ? `Behavioral diff: ${scenario.behavioralDiffSummary}`
      : "",
    `Steps (${steps.length}):`,
    ...stepSections
  ]
    .filter(Boolean)
    .join("\n\n");

  const evidence = steps
    .filter(({ codeSnippet }) => Boolean(codeSnippet))
    .slice(0, MAX_FALLBACK_EVIDENCE_STEPS)
    .map(
      ({ step, location, codeSnippet }) =>
        `\`${location}\` — ${step.title}\n\`\`\`${codeFenceLanguage(step.filePath)}\n${firstLines(
          codeSnippet!,
          MAX_FALLBACK_SNIPPET_LINES
        )}\n\`\`\``
    );

  const deterministicSummary = [
    `### ${scenario.title}`,
    `${scenario.story} ${scenario.outcome}`.trim(),
    `**Steps (${steps.length}):**\n` +
      steps
        .map(
          ({ step, location }) =>
            `${step.order}. **${step.title}** (\`${location}\`) — ${step.story}`
        )
        .join("\n"),
    evidence.length > 0 ? `**Code evidence:**\n\n${evidence.join("\n\n")}` : ""
  ]
    .filter(Boolean)
    .join("\n\n");

  return { contextMarkdown, referencedFiles, deterministicSummary };
}

function buildElementContext(
  snapshot: MoleCodeSnapshot,
  req: DeepQuestionRequest
): {
  contextMarkdown: string;
  referencedFiles: string[];
  deterministicFallback: string;
} {
  const referencedFiles = new Set<string>();
  const sections: string[] = [
    `Repository: ${snapshot.target.repoName} (${snapshot.target.displayLabel})`,
    `Main System Flow: ${snapshot.mainFlow.narrative}`
  ];

  let deterministicSummary = "";
  const scenario = (snapshot.scenarios ?? []).find((sc) => sc.id === req.elementId);
  const archLayer = scenario ? undefined : findArchitectureLayer(snapshot.architecture, req.elementId);

  if (scenario) {
    const flowContext = buildScenarioContext(snapshot, scenario);
    flowContext.referencedFiles.forEach((f) => referencedFiles.add(f));
    sections.push(flowContext.contextMarkdown);
    deterministicSummary = flowContext.deterministicSummary;
  } else if (archLayer) {
    const files = filesInLayer(archLayer);
    files.slice(0, 24).forEach((f) => referencedFiles.add(f));
    const siblings =
      (archLayer.parentId
        ? findArchitectureLayer(snapshot.architecture, archLayer.parentId)?.children
        : snapshot.architecture?.layers) ?? [];
    const nameOf = (id: string) => siblings.find((s) => s.id === id)?.name ?? id;
    const callsOut = archLayer.calls.map((c) => `- calls ${nameOf(c.toLayerId)}: ${c.why}`);
    const callsIn = siblings.flatMap((s) =>
      s.calls
        .filter((c) => c.toLayerId === archLayer.id)
        .map((c) => `- called by ${s.name}: ${c.why}`)
    );
    const flows = (snapshot.scenarios ?? []).filter((sc) => archLayer.flows.includes(sc.id));
    sections.push(
      `Selected Architecture Layer: ${archLayer.name}`,
      `Purpose: ${archLayer.purpose}`,
      `Calls:\n${[...callsOut, ...callsIn].join("\n") || "- none"}`,
      `Modules (${files.length}): ${files.slice(0, 40).join(", ")}`,
      `Flows through it (${flows.length}):\n` +
        flows
          .slice(0, 8)
          .map((sc) => `- ${sc.title}: ${sc.story}`)
          .join("\n")
    );
    deterministicSummary =
      `### ${archLayer.name}\n\n${archLayer.purpose}\n\n` +
      (callsOut.length + callsIn.length > 0 ? `**Calls:**\n${[...callsOut, ...callsIn].join("\n")}\n\n` : "") +
      `**Modules (${files.length}):** ${files
        .slice(0, 12)
        .map((f) => `\`${f}\``)
        .join(", ")}`;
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
      `End-to-End Scenarios (${scenarios.length}):\n` +
        scenarios
          .slice(0, 6)
          .map(
            (sc) =>
              `- ${sc.title} [${sc.triggerLabel}] (${sc.diffStatus}): ${sc.story}`
          )
          .join("\n"),
      `Active Improvements (${snapshot.improvements.length}):\n` +
        snapshot.improvements
          .slice(0, 5)
          .map((imp) => `- [${imp.severity}] ${imp.title}: ${imp.whatToChange}`)
          .join("\n")
    );
    deterministicSummary =
      `### ${snapshot.target.repoName} — System Overview\n\n` +
      `${snapshot.mainFlow.narrative}\n\n` +
      (scenarios.length > 0
        ? `**Primary End-to-End Flows:**\n` +
          scenarios
            .slice(0, 4)
            .map((sc) => `- **${sc.title}** — ${sc.story}`)
            .join("\n")
        : "");
  } else if (req.elementType === "stage") {
    const stage = snapshot.mainFlow.stages.find((s) => s.id === req.elementId);
    if (stage) {
      stage.primaryFiles.forEach((f) => referencedFiles.add(f));
      const stageNodes = snapshot.nodes.filter((n) => stage.nodeIds.includes(n.id));
      sections.push(
        `Selected Main Flow Stage: ${stage.title} (${stage.layer})`,
        `Description: ${stage.description}`,
        `Primary Files: ${stage.primaryFiles.join(", ")}`,
        `Components (${stageNodes.length}):\n` +
          stageNodes
            .slice(0, 12)
            .map((n) => `- ${n.name} [${n.diffStatus}] (${n.filePath}:${n.startLine}): ${n.summary}`)
            .join("\n")
      );
      deterministicSummary =
        `### ${stage.title}\n\n` +
        `${stage.description}\n\n` +
        `**Key Components (${stageNodes.length}):**\n` +
        stageNodes
          .slice(0, 8)
          .map(
            (n) =>
              `- **\`${n.name}\`** (\`${n.filePath}:${n.startLine}\`, status: \`${n.diffStatus}\`) — ${n.summary}`
          )
          .join("\n") +
        (stage.diffCounts.added + stage.diffCounts.modified + stage.diffCounts.removed > 0
          ? `\n\n**Active Diff Impact:** +${stage.diffCounts.added} added, ~${stage.diffCounts.modified} modified, -${stage.diffCounts.removed} removed.`
          : "");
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
      deterministicSummary =
        `### ✨ ${imp.title}\n\n` +
        `- **What to change:** ${imp.whatToChange}\n` +
        `- **Why it matters:** ${imp.whyItMatters}\n` +
        `- **Affected files:** ${imp.affectedFiles.map((f) => `\`${f}\``).join(", ")}`;
    }
  } else if (req.elementType === "edge") {
    const edge =
      snapshot.edges.find((e) => e.id === req.elementId) ??
      (() => {
        const fe = snapshot.mainFlow.edges.find((m) => m.id === req.elementId);
        return fe && fe.underlyingEdgeIds[0]
          ? snapshot.edges.find((e) => e.id === fe.underlyingEdgeIds[0])
          : undefined;
      })();
    if (edge) {
      const src = snapshot.nodes.find((n) => n.id === edge.source);
      const dst = snapshot.nodes.find((n) => n.id === edge.target);
      if (src && src.filePath !== "external") referencedFiles.add(src.filePath);
      if (dst && dst.filePath !== "external") referencedFiles.add(dst.filePath);
      sections.push(
        `Selected Dependency Arrow: ${src?.name ?? edge.source} -> ${dst?.name ?? edge.target}`,
        `Relationship Kind: ${edge.kind} (${edge.label ?? "call"}), Diff Status: ${edge.diffStatus}`,
        src?.codeSnippet ? `Caller Snippet (${src.filePath}):\n${src.codeSnippet}` : "",
        dst?.codeSnippet ? `Target Snippet (${dst.filePath}):\n${dst.codeSnippet}` : ""
      );
      deterministicSummary =
        `### Flow Connection: \`${src?.name ?? edge.source}\` → \`${dst?.name ?? edge.target}\`\n\n` +
        `- **Kind:** \`${edge.kind}\`${edge.viaInterface ? ` (resolved via DI interface \`${edge.viaInterface}\`)` : ""}\n` +
        `- **Call / Trigger:** \`${edge.label ?? "dependency"}\`\n` +
        `- **Diff Status:** \`${edge.diffStatus}\`\n` +
        (src ? `- **Source:** \`${src.filePath}:${src.startLine}\` (${src.layer} layer)\n` : "") +
        (dst ? `- **Target:** \`${dst.filePath}:${dst.startLine}\` (${dst.layer} layer)` : "");
    }
  } else {
    // Node or Method
    const node =
      snapshot.nodes.find((n) => n.id === req.elementId) ??
      snapshot.nodes.find((n) => n.methods.some((m) => m.id === req.elementId));
    if (node) {
      if (node.filePath !== "external") referencedFiles.add(node.filePath);
      const inbound = snapshot.edges
        .filter((e) => e.target === node.id)
        .map((e) => {
          const s = snapshot.nodes.find((n) => n.id === e.source);
          return `${s?.name ?? e.source} (${e.label ?? e.kind})`;
        });
      const outbound = snapshot.edges
        .filter((e) => e.source === node.id)
        .map((e) => {
          const t = snapshot.nodes.find((n) => n.id === e.target);
          return `${t?.name ?? e.target} (${e.label ?? e.kind})`;
        });

      sections.push(
        `Selected Component: ${node.name} (${node.kind}, layer: ${node.layer}, diff: ${node.diffStatus})`,
        `Location: ${node.filePath}:${node.startLine}-${node.endLine}`,
        `Summary: ${node.summary}`,
        node.diffSummary ? `Diff Summary: ${node.diffSummary}` : "",
        `Inbound Callers (${inbound.length}): ${inbound.join(", ") || "Entrypoint / None"}`,
        `Outbound Calls (${outbound.length}): ${outbound.join(", ") || "Leaf / None"}`,
        `Methods: ${node.methods.map((m) => `${m.signature} [${m.diffStatus}]`).join("; ")}`,
        node.codeSnippet ? `Source Code:\n${node.codeSnippet}` : "",
        node.diffHunk ? `Git Diff Hunk:\n${node.diffHunk}` : ""
      );

      deterministicSummary =
        `### \`${node.name}\` (${node.layer} layer)\n\n` +
        `${node.summary}\n\n` +
        `- **Location:** \`${node.filePath}:${node.startLine}-${node.endLine}\`\n` +
        `- **Diff Status:** \`${node.diffStatus}\`${node.diffSummary ? ` — ${node.diffSummary}` : ""}\n` +
        `- **Inbound Callers (${inbound.length}):** ${inbound.slice(0, 6).join(", ") || "Top-level entrypoint"}\n` +
        `- **Outbound Dependencies (${outbound.length}):** ${outbound.slice(0, 6).join(", ") || "None (leaf component)"}\n` +
        (node.methods.length > 0
          ? `- **Methods (${node.methods.length}):** ${node.methods
              .slice(0, 6)
              .map((m) => `\`${m.signature}\` (${m.diffStatus})`)
              .join(", ")}`
          : "");
    }
  }

  return {
    contextMarkdown: sections.filter(Boolean).join("\n\n"),
    referencedFiles: Array.from(referencedFiles),
    deterministicFallback:
      deterministicSummary ||
      `MoleCode structural context for \`${req.elementId}\` in ${snapshot.target.repoName}.`
  };
}

async function queryDirectLlmApi(prompt: string): Promise<{ text: string; provider: string } | null> {
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: process.env.MOLECODE_ANTHROPIC_MODEL || "claude-3-7-sonnet-latest",
          max_tokens: 900,
          messages: [{ role: "user", content: prompt }]
        }),
        signal: AbortSignal.timeout(25000)
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          content?: Array<{ type: string; text?: string }>;
        };
        const text = data.content?.find((c) => c.type === "text")?.text?.trim();
        if (text) return { text, provider: "anthropic-api" };
      }
    } catch {
      // Fall through
    }
  }

  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: process.env.MOLECODE_OPENAI_MODEL || "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 900
        }),
        signal: AbortSignal.timeout(25000)
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return { text, provider: "openai-api" };
      }
    } catch {
      // Fall through
    }
  }

  return null;
}

export async function answerDeepQuestion(
  snapshot: MoleCodeSnapshot,
  req: DeepQuestionRequest,
  customRunner?: CustomQuestionRunner
): Promise<DeepQuestionResponse> {
  const { contextMarkdown, referencedFiles, deterministicFallback } =
    buildElementContext(snapshot, req);

  const fullPrompt = [
    "You are MoleCode, an architectural intelligence assistant.",
    "Answer the developer's question concisely and accurately using ONLY the grounded repository code, call graph, and Git diff context below.",
    "Reply in the same language as the developer's question (e.g., Hebrew if asked in Hebrew, English if asked in English).",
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

  // Unified BYO-AI provider pipeline (Auto / Copilot / Claude / OpenAI / Ollama / Anthropic / Gemini / Custom CLI)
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
      // Fall through to deterministic structural synthesis below
    }
  }

  // Deterministic structural fallback (zero-setup / offline guarantee)
  return {
    answer: `${deterministicFallback}\n\n> **Question:** ${req.question}\n> *Synthesized directly from MoleCode static AST, DI call graph, and Git diff.*`,
    provider: "deterministic-structural",
    referencedFiles
  };
}

function buildPrDescriptionWithAssessment(
  commitSha: string,
  items: PinnedChangeItem[],
  forge: ForgeRepoRef
): string {
  const bulletSummary = items
    .map(
      (item) =>
        `- **${item.targetLabel}**${item.filePath ? ` (\`${item.filePath}\`)` : ""}: ${
          item.instruction
        }`
    )
    .join("\n");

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
    "| Change confidence | 8/10 | ↑ Changes were generated against grounded MoleCode call-graph and file-span context in an isolated Git worktree.<br>↓ Downstream runtime integration and CI checks remain pending review. |",
    "<!-- /copilot-assessment -->",
    "",
    "## MoleCode Visual Architecture Update",
    "",
    bulletSummary
  ].join("\n");
}

function slugifyBranchSegment(text: string): string {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  return clean || "graph-update";
}

export async function executeAgentChanges(
  snapshot: MoleCodeSnapshot,
  req: ApplyChangesRequest,
  onProgress: (state: AgentRunState) => void,
  customApplier?: CustomChangeApplier
): Promise<AgentRunState> {
  const runId = randomUUID().slice(0, 8);
  const items: PinnedChangeItem[] = [];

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
        createdAt: new Date().toISOString()
      });
    }
  }
  if (req.directInstruction) {
    items.push({
      id: `direct-${runId}`,
      ...req.directInstruction,
      createdAt: new Date().toISOString()
    });
  }

  if (items.length === 0 && snapshot.pinnedChanges.length > 0) {
    items.push(...snapshot.pinnedChanges);
  }

  if (items.length === 0) {
    throw new Error("No change instructions or improvement cards selected to apply.");
  }

  const state: AgentRunState = {
    runId,
    status: "running",
    mode: req.mode,
    startedAt: new Date().toISOString(),
    step: "Preparing architectural context...",
    logs: [`Queued ${items.length} graph change instruction(s).`]
  };
  const emit = (step: string, logLine?: string): void => {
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
      (item, idx) =>
        `${idx + 1}. Target: ${item.targetLabel}${
          item.filePath ? ` (File: ${item.filePath}${item.line ? `:${item.line}` : ""})` : ""
        }\n   Instruction: ${item.instruction}`
    )
  ].join("\n");

  const runCodingCliInDir = async (workDir: string): Promise<void> => {
    if (customApplier) {
      await customApplier({ worktreePath: workDir, prompt: agentPrompt, items, snapshot });
      return;
    }

    await executeCodeChangesInWorktree({
      worktreePath: workDir,
      prompt: agentPrompt,
      azureDevOpsOrg:
        snapshot.target.forge.provider === "azdo"
          ? snapshot.target.forge.ownerOrOrg
          : undefined,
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
      state.finishedAt = new Date().toISOString();
      emit("Changes applied to local working tree", "Working tree updated successfully.");
      return state;
    } catch (err: unknown) {
      state.status = "failed";
      state.finishedAt = new Date().toISOString();
      state.error = err instanceof Error ? err.message : String(err);
      emit("Agent execution failed", state.error);
      return state;
    }
  }

  // Isolated Git Worktree -> Branch -> Commit -> Push -> Pull Request flow
  const repoPath = snapshot.target.repoPath;
  const baseBranch =
    snapshot.target.prMetadata?.baseRefName ?? snapshot.target.defaultBranch;
  const branchName = `molecode/${slugifyBranchSegment(
    req.title ?? items[0].targetLabel
  )}-${runId}`;
  const worktreeDir = path.join(os.tmpdir(), "molecode-worktrees", `wt-${runId}`);

  fs.mkdirSync(path.dirname(worktreeDir), { recursive: true });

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
      30000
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

    const commitTitle =
      req.title?.trim() || `MoleCode: ${items[0].targetLabel}`.slice(0, 72);
    const commitMsg = `${commitTitle}\n\nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>`;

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

    // If the repository has an origin remote, push and open PR (GitHub or Azure DevOps)
    const hasOrigin =
      (await runCmd("git", ["remote", "get-url", "origin"], worktreeDir)).code === 0;

    if (hasOrigin) {
      emit(`Pushing branch ${branchName} to origin...`, `Pushing ${branchName}...`);
      const pushRes = await runCmd(
        "git",
        ["push", "-u", "origin", branchName],
        worktreeDir,
        45000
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
    state.finishedAt = new Date().toISOString();
    emit(
      state.prUrl
        ? `Pull Request #${state.prNumber} created — refreshing graph diff!`
        : `Branch ${branchName} committed — refreshing graph diff!`
    );
    return state;
  } catch (err: unknown) {
    state.status = "failed";
    state.finishedAt = new Date().toISOString();
    state.error = err instanceof Error ? err.message : String(err);
    emit("Agent PR workflow failed", state.error);
    return state;
  } finally {
    await runCmd("git", ["worktree", "remove", "--force", worktreeDir], repoPath, 15000);
    try {
      fs.rmSync(worktreeDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup error
    }
  }
}
