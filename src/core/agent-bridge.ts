import { createHash, randomUUID } from "node:crypto";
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
import { renderLanguageInstruction } from "./language.js";
import { detectedStarts } from "./flow-starts.js";
import { loadSkillMarkdown } from "./skill-loader.js";
import { createTranslator, type LanguageCode, type Translator } from "../i18n/index.js";
import type {
  AgentRunState,
  ApplyChangesRequest,
  ArchitectureLayerNode,
  AskStage,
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
  req: DeepQuestionInput,
  options: { signal?: AbortSignal }
) => Promise<string>;

/** How an answer is followed while it is written, and stopped. */
export interface DeepQuestionOptions {
  /** Stops the model call; the answer then rejects instead of falling back to the map. */
  signal?: AbortSignal;
  onStage?: (stage: AskStage) => void;
}

export function loadAnswerSkillMarkdown(): string {
  return loadSkillMarkdown(
    "molecode-answer",
    "Answer the question in the first sentence, in short everyday words. Name the parts the way the map names them, in bold, describe the code in plain words instead of naming it, never cite files or lines, and never invent what the evidence does not show."
  );
}

/** Typed input of the Ask operation: the question and the language the answer is written in. */
export interface DeepQuestionInput extends DeepQuestionRequest {
  language: LanguageCode;
}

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
  scenario: FlowScenario,
  t: Translator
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
      ({ step, codeSnippet }) =>
        `**${step.title}**\n\`\`\`${codeFenceLanguage(step.filePath)}\n${firstLines(
          codeSnippet!,
          MAX_FALLBACK_SNIPPET_LINES
        )}\n\`\`\``
    );

  const deterministicSummary = [
    `### ${scenario.title}`,
    `${scenario.story} ${scenario.outcome}`.trim(),
    `**${t("fallback.ask.steps", { count: steps.length })}:**\n` +
      steps
        .map(
          ({ step }) =>
            `${step.order}. **${step.title}** — ${step.story}`
        )
        .join("\n"),
    evidence.length > 0 ? `**${t("fallback.ask.codeEvidence")}:**\n\n${evidence.join("\n\n")}` : ""
  ]
    .filter(Boolean)
    .join("\n\n");

  return { contextMarkdown, referencedFiles, deterministicSummary };
}

/**
 * Where control enters a layer, the way the map draws it: journeys found in the code that start in
 * it (a route, a command, a timer, a person on screen), and layers further out that call into it.
 */
function waysIn(snapshot: MoleCodeSnapshot, layer: ArchitectureLayerNode): string[] {
  // The same rule the map draws its ways in by.
  const byId = new Map((snapshot.scenarios ?? []).map((sc) => [sc.id, sc]));
  const siblings =
    (layer.parentId ? findArchitectureLayer(snapshot.architecture, layer.parentId)?.children : snapshot.architecture?.layers) ?? [layer];
  const starts = detectedStarts(siblings, byId, !layer.parentId)
    .filter((s) => s.layerId === layer.id)
    .slice(0, 6)
    .map(({ journey }) => `- starts here: ${journey.title} (${journey.triggerLabel})`);
  const callers = (layer.enteredFrom ?? [])
    .slice(0, 6)
    .map((e) => `- called from ${findArchitectureLayer(snapshot.architecture, e.fromLayerId)?.name ?? e.fromLayerId}`);
  return [...starts, ...callers];
}

/** The journey a question is about: by its id, or by one of its steps (a step with no part of its own). */
function questionScenario(snapshot: MoleCodeSnapshot, id: string): FlowScenario | undefined {
  return (snapshot.scenarios ?? []).find((sc) => sc.id === id || sc.steps.some((st) => st.id === id));
}

/** The stage a question is about: by its id, or the stage a sub-flow of it belongs to. */
function questionStage(snapshot: MoleCodeSnapshot, id: string) {
  const stages = snapshot.mainFlow.stages;
  const subFlow = (snapshot.mainFlow.subFlows ?? []).find((sf) => sf.id === id);
  return stages.find((s) => s.id === id) ?? (subFlow ? stages.find((s) => s.id === subFlow.stageId) : undefined);
}

/**
 * Whether the map a question is answered from holds what it was asked about: the whole system, a
 * journey, a layer of this tree, a stage, an improvement, a call or a part. A question about
 * something this map doesn't have (an older layer tree, another target) is refused, never answered
 * with unrelated context.
 */
export function knowsQuestionElement(snapshot: MoleCodeSnapshot, req: DeepQuestionRequest): boolean {
  const id = req.elementId;
  if (id === "system") return true;
  if (questionScenario(snapshot, id)) return true;
  if (findArchitectureLayer(snapshot.architecture, id)) return true;
  switch (req.elementType) {
    case "stage":
      return Boolean(questionStage(snapshot, id));
    case "improvement":
      return snapshot.improvements.some((i) => i.id === id);
    case "edge":
      return snapshot.edges.some((e) => e.id === id) || snapshot.mainFlow.edges.some((e) => e.id === id);
    default:
      return snapshot.nodes.some((n) => n.id === id || n.methods.some((m) => m.id === id));
  }
}
function buildElementContext(
  snapshot: MoleCodeSnapshot,
  req: DeepQuestionRequest,
  t: Translator
): {
  contextMarkdown: string;
  referencedFiles: string[];
  deterministicFallback: string;
} {
  const referencedFiles = new Set<string>();
  const sections: string[] = [
    `Repository: ${snapshot.target.repoName} (${snapshot.target.displayLabel})`,
    `System overview: ${snapshot.mainFlow.narrative}`
  ];

  let deterministicSummary = "";
  const scenario = questionScenario(snapshot, req.elementId);
  const archLayer = scenario ? undefined : findArchitectureLayer(snapshot.architecture, req.elementId);

  if (scenario) {
    const flowContext = buildScenarioContext(snapshot, scenario, t);
    flowContext.referencedFiles.forEach((f) => referencedFiles.add(f));
    sections.push(flowContext.contextMarkdown);
    // A question about one step of the journey: the rest of the journey is only its setting.
    const askedStep = scenario.id === req.elementId ? undefined : scenario.steps.find((st) => st.id === req.elementId);
    if (askedStep) {
      sections.push(
        `Selected step: ${askedStep.title} (step ${askedStep.order}). The question is about this step; the other steps are context.`
      );
    }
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
    const callsOutText = archLayer.calls.map(
      (c) => `- ${t("fallback.ask.callsLayer", { name: nameOf(c.toLayerId), why: c.why })}`
    );
    const callsInText = siblings.flatMap((s) =>
      s.calls
        .filter((c) => c.toLayerId === archLayer.id)
        .map((c) => `- ${t("fallback.ask.calledByLayer", { name: s.name, why: c.why })}`)
    );
    const flows = (snapshot.scenarios ?? []).filter((sc) => archLayer.flows.includes(sc.id));
    sections.push(
      `Selected Architecture Layer: ${archLayer.name}`,
      `Purpose: ${archLayer.purpose}`,
      `Where control comes in:\n${waysIn(snapshot, archLayer).join("\n") || "- only from the layers beside it"}`,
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
      (callsOutText.length + callsInText.length > 0
        ? `**${t("fallback.ask.calls")}:**\n${[...callsOutText, ...callsInText].join("\n")}\n\n`
        : "") +
      t("fallback.ask.modules", { count: files.length });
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
      `### ${t("fallback.ask.systemOverview", { repo: snapshot.target.repoName })}\n\n` +
      `${snapshot.mainFlow.narrative}\n\n` +
      (scenarios.length > 0
        ? `**${t("fallback.ask.primaryFlows")}:**\n` +
          scenarios
            .slice(0, 4)
            .map((sc) => `- **${sc.title}** — ${sc.story}`)
            .join("\n")
        : "");
  } else if (req.elementType === "stage") {
    const stage = questionStage(snapshot, req.elementId);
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
        `**${t("fallback.ask.keyComponents", { count: stageNodes.length })}:**\n` +
        stageNodes
          .slice(0, 8)
          .map(
            (n) =>
              `- **\`${n.name}\`** (\`${n.filePath}:${n.startLine}\`, ${t("fallback.ask.status")}: \`${n.diffStatus}\`) — ${n.summary}`
          )
          .join("\n") +
        (stage.diffCounts.added + stage.diffCounts.modified + stage.diffCounts.removed > 0
          ? `\n\n**${t("fallback.ask.diffImpact")}:** ${t("fallback.ask.diffImpactCounts", {
              added: stage.diffCounts.added,
              modified: stage.diffCounts.modified,
              removed: stage.diffCounts.removed
            })}`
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
        `- **${t("fallback.ask.whatToChange")}:** ${imp.whatToChange}\n` +
        `- **${t("fallback.ask.whyItMatters")}:** ${imp.whyItMatters}\n` +
        `- **${t("fallback.ask.affectedFiles")}:** ${imp.affectedFiles.map((f) => `\`${f}\``).join(", ")}`;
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
      const layerName = (layer: MoleCodeSnapshot["nodes"][number]["layer"]): string =>
        t("fallback.improvements.layerName", { layer: t(`labels.layers.${layer}`) });
      deterministicSummary =
        `### ${t("fallback.ask.flowConnection")}: \`${src?.name ?? edge.source}\` → \`${dst?.name ?? edge.target}\`\n\n` +
        `- **${t("fallback.ask.kind")}:** \`${edge.kind}\`${
          edge.viaInterface ? ` (${t("fallback.ask.resolvedViaInterface", { name: `\`${edge.viaInterface}\`` })})` : ""
        }\n` +
        `- **${t("fallback.ask.callOrTrigger")}:** \`${edge.label ?? t("fallback.ask.dependency")}\`\n` +
        `- **${t("fallback.ask.diffStatus")}:** \`${edge.diffStatus}\`\n` +
        (src ? `- **${t("fallback.ask.source")}:** \`${src.filePath}:${src.startLine}\` (${layerName(src.layer)})\n` : "") +
        (dst ? `- **${t("fallback.ask.target")}:** \`${dst.filePath}:${dst.startLine}\` (${layerName(dst.layer)})` : "");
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
        `### \`${node.name}\` (${t("fallback.improvements.layerName", { layer: t(`labels.layers.${node.layer}`) })})\n\n` +
        `${node.summary}\n\n` +
        `- **${t("fallback.ask.location")}:** \`${node.filePath}:${node.startLine}-${node.endLine}\`\n` +
        `- **${t("fallback.ask.diffStatus")}:** \`${node.diffStatus}\`${node.diffSummary ? ` — ${node.diffSummary}` : ""}\n` +
        `- **${t("fallback.ask.inboundCallers", { count: inbound.length })}:** ${
          inbound.slice(0, 6).join(", ") || t("fallback.ask.topLevelEntrypoint")
        }\n` +
        `- **${t("fallback.ask.outboundDependencies", { count: outbound.length })}:** ${
          outbound.slice(0, 6).join(", ") || t("fallback.ask.noneLeaf")
        }\n` +
        (node.methods.length > 0
          ? `- **${t("fallback.ask.methods", { count: node.methods.length })}:** ${node.methods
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
      t("fallback.ask.structuralContext", { id: `\`${req.elementId}\``, repo: snapshot.target.repoName })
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
  req: DeepQuestionInput,
  customRunner?: CustomQuestionRunner,
  options: DeepQuestionOptions = {}
): Promise<DeepQuestionResponse> {
  const { signal, onStage } = options;
  const t = createTranslator(req.language);
  onStage?.({ stage: "map" });
  const { contextMarkdown, referencedFiles, deterministicFallback } =
    buildElementContext(snapshot, req, t);

  const fullPrompt = [
    "You are MoleCode. Answer the person's question about this repository using ONLY the grounded map, code and Git diff context below.",
    "",
    loadAnswerSkillMarkdown(),
    "",
    renderLanguageInstruction(req.language),
    "",
    "=== GROUNDED MAP CONTEXT ===",
    contextMarkdown,
    "",
    "=== QUESTION ===",
    req.question
  ].join("\n");

  if (customRunner) {
    signal?.throwIfAborted();
    onStage?.({ stage: "asking", provider: "custom-agent" });
    const answer = await customRunner(fullPrompt, snapshot, req, { signal });
    signal?.throwIfAborted();
    return { answer, provider: "custom-agent", referencedFiles };
  }

  // Unified BYO-AI provider pipeline (Auto / Copilot / Claude / OpenAI / Ollama / Anthropic / Gemini / Custom CLI)
  if (process.env.MOLECODE_DISABLE_CLI_AGENT !== "1") {
    try {
      const result = await completePrompt(fullPrompt, {
        cwd: snapshot.target.repoPath,
        timeoutMs: DEEP_QUESTION_TIMEOUT_MS,
        signal,
        onAttempt: (provider) => onStage?.({ stage: "asking", provider })
      });
      if (result.text.trim()) {
        return {
          answer: result.text.trim(),
          provider: result.providerUsed,
          referencedFiles
        };
      }
    } catch (error) {
      // Stopped by the person asking: no answer at all, not one written from the map instead.
      if (signal?.aborted) throw error;
      // Otherwise fall through to deterministic structural synthesis below
    }
  }

  // Deterministic structural fallback (zero-setup / offline guarantee)
  signal?.throwIfAborted();
  onStage?.({ stage: "fallback" });
  return {
    // The panel says it was written from the map; the answer itself is only what the map knows.
    answer: deterministicFallback,
    provider: "deterministic-structural",
    referencedFiles
  };
}
/** Items made from the edits of a design draft, as opposed to pins and typed instructions. */
function isDesignItem(item: PinnedChangeItem): boolean {
  return item.id.startsWith("design-");
}

/**
 * The design edits in plain words, each followed by the exact brief the agent worked from, so
 * the review happens at the level of the decision.
 */
function designSection(items: PinnedChangeItem[]): string[] {
  // The engineer's own words and what they dropped are a private brief for the agent, not for PR readers.
  const design = items.filter((item) => isDesignItem(item) && !item.id.startsWith("design-request-"));
  if (design.length === 0) return [];
  return [
    "### Design changes",
    "",
    // Public: the reviewed changes in plain words only. The agent's briefs (which may carry the
    // engineer's own words) stay in its prompt.
    ...design.map((item) => `- ${item.targetLabel}`),
    ""
  ];
}

function buildPrDescriptionWithAssessment(
  commitSha: string,
  items: PinnedChangeItem[],
  forge: ForgeRepoRef
): string {
  const bulletSummary = items
    .filter((item) => !isDesignItem(item))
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
      ...designSection(items),
      ...(bulletSummary ? ["### Applied Graph Instructions", bulletSummary] : [])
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
    ...designSection(items),
    bulletSummary
  ].join("\n");
}

function slugifyBranchSegment(text: string): string {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 28)
    .replace(/^-+|-+$/g, "");
  return clean || "graph-update";
}

/**
 * The commit a pull request's head is at on origin now. On GitHub the pull request's own ref is
 * authoritative wherever the branch lives (a same-named branch on origin is not a fork's head);
 * elsewhere it is its source branch on origin. Undefined when it can't be read.
 */
export async function readPullRequestHead(
  provider: string,
  pr: { number: number; headRefName: string; crossRepository?: boolean },
  repoPath: string,
  headCommits: ReadonlyMap<string, string>
): Promise<string | undefined> {
  // Without pull refs, only a branch known to live on origin is the pull request's head.
  if (provider !== "github") return pr.crossRepository === false ? headCommits.get(pr.headRefName) : undefined;
  const ref = await runCmd("git", ["ls-remote", "origin", `refs/pull/${pr.number}/head`], repoPath, 20000);
  return ref.code === 0 ? ref.stdout.split("\t")[0]?.trim() || undefined : undefined;
}

/**
 * Where a change built on a pull request goes: into the pull request's own branch only when the
 * forge says it lives in this repository. A fork's branch can share its name, and even its commit,
 * with one on origin, so a fork, or a pull request the forge said nothing about, gets the change in
 * the branch it merges into instead.
 */
export function pullRequestDestination(pr: { headRefName: string; baseRefName: string; crossRepository?: boolean }): string {
  return pr.crossRepository === false ? pr.headRefName : pr.baseRefName;
}

/**
 * A part elsewhere on the map the user kept out of a build: its name, the files it is made of, and
 * the folders that hold only its files (a new file there is part of it too).
 */
export interface KeptOutPart {
  name: string;
  files: string[];
  dirs?: string[];
}

const slash = (p: string) => p.replace(/\\/g, "/");
// Windows and macOS file systems usually ignore case: "Src/Data/DB.ts" is src/data/db.ts there.
const pathKey = (p: string) => (process.platform === "win32" || process.platform === "darwin" ? slash(p).toLowerCase() : slash(p));

/** Paths in `git status` (unquoted and NUL-separated, so any name reads as it is; a rename gives both). */
async function changedPaths(repoPath: string): Promise<string[] | null> {
  const res = await runCmd("git", ["-c", "core.quotePath=false", "status", "--porcelain", "-z", "--untracked-files=all"], repoPath);
  if (res.code !== 0) return null;
  const tokens = res.stdout.split("\0");
  const paths: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token.length < 4) continue;
    paths.push(slash(token.slice(3)));
    // A rename or copy is followed by its old path, on its own.
    if (token[0] === "R" || token[0] === "C") paths.push(slash(tokens[(i += 1)] ?? ""));
  }
  return paths.filter(Boolean);
}

/** Each path's content now (null when it is not there), to see what an agent changed in place. */
function contentPrint(repoPath: string, paths: Iterable<string>): Map<string, string | null> {
  const print = new Map<string, string | null>();
  for (const file of paths) {
    try {
      print.set(pathKey(file), createHash("sha1").update(fs.readFileSync(path.join(repoPath, file))).digest("hex"));
    } catch {
      print.set(pathKey(file), null);
    }
  }
  return print;
}

/**
 * Everything inside these folders as it is on disk (Git-ignored files too, links never followed):
 * each file's size and time, each link's target.
 */
function folderPrint(repoPath: string, folders: readonly string[]): Map<string, string> {
  const print = new Map<string, string>();
  const walk = (rel: string) => {
    let names: string[];
    try {
      names = fs.readdirSync(path.join(repoPath, rel));
    } catch {
      return;
    }
    for (const name of names) {
      if (name === ".git") continue;
      const child = `${rel}/${name}`;
      let stat: fs.Stats;
      try {
        stat = fs.lstatSync(path.join(repoPath, child));
      } catch {
        continue;
      }
      if (stat.isDirectory()) walk(child);
      else if (stat.isSymbolicLink()) print.set(pathKey(child), `link:${fs.readlinkSync(path.join(repoPath, child))}`);
      else print.set(pathKey(child), `${stat.size}:${stat.mtimeMs}`);
    }
  };
  for (const folder of new Set(folders.map(slash))) walk(folder);
  return print;
}

/** The files the commits after `from` up to `to` touch, or null when `to` does not come from `from` or Git can't say. */
async function committedPaths(repoPath: string, from: string | null, to: string): Promise<string[] | null> {
  // From nothing (a repository that had no commit): all of its history is new.
  if (from !== null) {
    const fromStart = await runCmd("git", ["--no-replace-objects", "merge-base", "--is-ancestor", from, to], repoPath);
    if (fromStart.code !== 0) return null;
  }
  const log = await runCmd(
    "git",
    ["--no-replace-objects", "-c", "core.quotePath=false", "log", "--format=", "--name-only", "-z", "--no-renames", "-m", from === null ? to : `${from}..${to}`],
    repoPath
  );
  return log.code === 0 ? log.stdout.split("\0").filter(Boolean).map(slash) : null;
}

/** The kept-out parts any of these changed paths belong to (a file of theirs, or a new one in their folders), by name. */
export function partsTouched(keepOut: readonly KeptOutPart[], changed: readonly string[]): string[] {
  const paths = changed.map(pathKey);
  return keepOut
    .filter((part) => {
      const files = new Set(part.files.map(pathKey));
      const dirs = new Set((part.dirs ?? []).map(pathKey));
      const under = (p: string) => {
        for (let dir = path.posix.dirname(p); dir !== "." && dir !== "/" && dir !== ""; dir = path.posix.dirname(dir)) if (dirs.has(dir)) return true;
        return false;
      };
      return paths.some((p) => files.has(p) || under(p));
    })
    .map((part) => part.name);
}
export async function executeAgentChanges(
  snapshot: MoleCodeSnapshot,
  req: ApplyChangesRequest,
  onProgress: (state: AgentRunState) => void,
  customApplier?: CustomChangeApplier,
  /** Where the copy starts and which branch the PR targets: the code the user reviewed, when known. */
  place?: { startPoint: string; targetBranch: string },
  /** Parts the user kept out of the build: a change to any of their files stops it before anything is kept. */
  keepOut: KeptOutPart[] = []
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
    phase: "preparing",
    logs: [`Queued ${items.length} graph change instruction(s).`]
  };
  const emit = (step: string, logLine?: string, phase?: AgentRunState["phase"]): void => {
    state.step = step;
    if (phase) state.phase = phase;
    if (logLine) state.logs.push(logLine);
    onProgress({ ...state, logs: [...state.logs] });
  };
  emit(state.step);

  const agentPrompt = [
    "Apply the following architectural/code modifications cleanly and minimally in this repository.",
    "Preserve existing behavior outside the requested scope and keep imports/types valid.",
    ...(items.some(isDesignItem)
      ? [
          "Some of them are design changes drawn on MoleCode's architecture map (layers are groups of modules; calls are imports between them).",
          "Restructure the code so a map built from it shows the new design: move, rename, split or merge modules and folders and update every import. Change what the code does only where an edit says so."
        ]
      : []),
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
      emit("Running coding agent on working tree...", "Invoking coding agent in local checkout.", "changing");
      // The working tree may hold the user's own edits: what the agent did is what changed while it ran
      // (a kept-out file, or anything already changed or new in a kept-out part, whose content moved; a
      // path that became changed; and any commit it made).
      const root = snapshot.target.repoPath;
      let before: { head: string; status: Set<string>; print: Map<string, string | null>; folders: Map<string, string> } | null = null;
      const folders = keepOut.flatMap((p) => p.dirs ?? []);
      if (keepOut.length > 0) {
        // A repository with no commit yet has no HEAD: then every commit the agent makes is new.
        const headRes = await runCmd("git", ["rev-parse", "--verify", "-q", "HEAD"], root);
        const head = headRes.code === 0 ? headRes.stdout.trim() : "";
        const status = await changedPaths(root);
        // What the tree held before can't be read: the agent can't be held to the parts kept out, so it doesn't run.
        if (status === null) {
          state.status = "failed";
          state.finishedAt = new Date().toISOString();
          state.error = "Git could not say what is changed in your working tree, so the agent did not run.";
          state.failure = "git";
          emit("Working tree could not be read", state.error, "failed");
          return state;
        }
        const watched = [...keepOut.flatMap((p) => p.files), ...status.filter((p) => partsTouched(keepOut, [p]).length > 0)];
        before = { head, status: new Set(status.map(pathKey)), print: contentPrint(root, watched), folders: folderPrint(root, folders) };
      }
      await runCodingCliInDir(root);
      if (before) {
        const { print, status } = before;
        const after = await changedPaths(root);
        const headRes = await runCmd("git", ["rev-parse", "--verify", "-q", "HEAD"], root);
        const head = headRes.code === 0 ? headRes.stdout.trim() : "";
        const committed = head === before.head ? [] : await committedPaths(root, before.head || null, head);
        const now = contentPrint(root, print.keys());
        // Everything in a kept-out part's folders, Git-ignored files too: anything new, gone or rewritten there.
        const nowFolders = folderPrint(root, folders);
        const changed = [
          ...[...print].filter(([file, hash]) => now.get(file) !== hash).map(([file]) => file),
          ...(after ?? []).filter((p) => !print.has(pathKey(p)) && !status.has(pathKey(p))),
          ...(committed ?? []),
          ...[...new Set([...before.folders.keys(), ...nowFolders.keys()])].filter((p) => before!.folders.get(p) !== nowFolders.get(p))
        ];
        // Unreadable status, or commits that can't be read: not taken on trust.
        const touched = after === null || committed === null ? keepOut.map((p) => p.name) : partsTouched(keepOut, changed);
        if (touched.length > 0) {
          state.status = "failed";
          state.finishedAt = new Date().toISOString();
          state.error = `${touched.join(", ")} changed while the agent ran, and you kept it out of the build; the changes are left in your working tree for you to look at.`;
          state.failure = "outOfScopeLocal";
          state.keptOutTouched = touched;
          emit("A part kept out of the build changed", state.error, "failed");
          return state;
        }
      }
      state.status = "succeeded";
      state.finishedAt = new Date().toISOString();
      emit("Changes applied to local working tree", "Working tree updated successfully.", "done");
      return state;
    } catch (err: unknown) {
      state.status = "failed";
      state.finishedAt = new Date().toISOString();
      state.error = err instanceof Error ? err.message : String(err);
      state.failure = "agent";
      emit("Agent execution failed", state.error, "failed");
      return state;
    }
  }

  // Isolated Git Worktree -> Branch -> Commit -> Push -> Pull Request flow
  const repoPath = snapshot.target.repoPath;
  let baseBranch =
    place?.targetBranch ?? snapshot.target.prMetadata?.baseRefName ?? snapshot.target.defaultBranch;
  const branchName = `molecode/${slugifyBranchSegment(
    req.title ?? items[0].targetLabel
  )}-${runId}`;
  const worktreeDir = path.join(os.tmpdir(), "molecode-worktrees", `wt-${runId}`);

  fs.mkdirSync(path.dirname(worktreeDir), { recursive: true });
  let failure: NonNullable<AgentRunState["failure"]> = "git";
  // Set when the change is refused after it was committed: the branch then goes too.
  let dropBranch = false;

  try {
    emit(
      `Creating isolated Git worktree (${branchName})...`,
      `Creating worktree at ${worktreeDir} from ${baseBranch}`
    );

    // The reviewed code is built on exactly; if it cannot be found, nothing is guessed in its place.
    const reviewed = place
      ? (await runCmd("git", ["rev-parse", "--verify", `${place.startPoint}^{commit}`], repoPath)).stdout.trim()
      : "";
    if (place && !reviewed) {
      throw new Error(`The reviewed commit ${place.startPoint} is not in this repository.`);
    }

    // A pull request goes into a branch the repository has: the one the map showed (a pushed branch,
    // a pull request in this repository), else the branch it would merge into, said so on screen.
    const hasRemote = (await runCmd("git", ["remote", "get-url", "origin"], repoPath)).code === 0;
    if (place && hasRemote && snapshot.target.forge.provider !== "local") {
      // One listing of the repository's branches, matched exactly (no suffix or pattern matches);
      // a repository that cannot be reached is a Git failure, not a missing branch.
      const listing = await runCmd("git", ["ls-remote", "--heads", "origin"], repoPath, 20000);
      if (listing.code !== 0) throw new Error(`Could not reach origin: ${listing.stderr.trim()}`);
      const headCommits = new Map(
        listing.stdout
          .split("\n")
          .map((line) => line.split("\t").map((part) => part.trim()))
          .filter(([, ref]) => ref?.startsWith("refs/heads/"))
          .map(([sha, ref]) => [ref!.slice("refs/heads/".length), sha!] as const)
      );
      const heads = new Set(headCommits.keys());
      const onRemote = async (branch: string) => heads.has(branch);
      // A pull request is built on the head the draft was reviewed on. One that got new commits
      // since is refused: the change would land on code the user never saw.
      const pr = snapshot.target.kind === "pr" ? snapshot.target.prMetadata : undefined;
      if (pr && reviewed) {
        // A head that can't be read is not taken on trust: nothing is built.
        const live = await readPullRequestHead(snapshot.target.forge.provider, pr, repoPath, headCommits);
        if (!live) {
          failure = "prUnverified";
          throw new Error(`Could not read the current head of pull request #${pr.number}.`);
        }
        if (live !== reviewed) {
          failure = "prMoved";
          throw new Error(`Pull request #${pr.number} moved from ${reviewed.slice(0, 12)} to ${live.slice(0, 12)} since the draft was reviewed.`);
        }
        const into = pullRequestDestination(pr);
        // Said whenever it may be a fork, even when its base shares the branch's name.
        if (pr.crossRepository !== false) {
          state.logs.push(`Pull request #${pr.number} may come from another repository, so the change goes into ${into} as a new pull request, which also carries the commits of #${pr.number}.`);
          baseBranch = into;
          state.intoDefault = into;
        }
      }
      baseBranch = baseBranch.replace(/^origin\//, "");
      if (!(await onRemote(baseBranch))) {
        const fallback = snapshot.target.defaultBranch;
        if (!(await onRemote(fallback))) {
          failure = "destination";
          throw new Error(`Neither ${baseBranch} nor ${fallback} is a branch on origin to open a pull request into.`);
        }
        state.logs.push(`${baseBranch} is not on origin; the pull request goes into ${fallback}.`);
        baseBranch = fallback;
        state.intoDefault = fallback;
      }
    }

    const startRefCheck = await runCmd(
      "git",
      ["rev-parse", "--verify", `origin/${baseBranch}`],
      repoPath
    );
    const startPoint = reviewed || (startRefCheck.code === 0 ? `origin/${baseBranch}` : baseBranch);

    const wtAdd = await runCmd(
      "git",
      ["worktree", "add", "-b", branchName, worktreeDir, startPoint],
      repoPath,
      30000
    );
    if (wtAdd.code !== 0) {
      throw new Error(`Failed to create Git worktree: ${wtAdd.stderr}`);
    }
    // What the copy starts from: whatever the agent does (commits included), the change is measured from here.
    const startSha = (await runCmd("git", ["rev-parse", "HEAD"], worktreeDir)).stdout.trim();

    emit("Running autonomous coding agent in isolated worktree...", "Agent modifying files...", "changing");
    try {
      await runCodingCliInDir(worktreeDir);
    } catch (err) {
      failure = "agent";
      throw err;
    }

    emit("Checking the changes...", undefined, "checking");
    const statusRes = await runCmd("git", ["status", "--porcelain", "--untracked-files=all"], worktreeDir);
    const agentCommitted = (await runCmd("git", ["rev-parse", "HEAD"], worktreeDir)).stdout.trim() !== startSha;
    if (!statusRes.stdout.trim() && !agentCommitted) {
      failure = "nothingChanged";
      throw new Error("Agent finished without producing any file changes.");
    }

    emit("Committing changes...", "Staging and committing changes with Co-authored-by trailer.");
    await runCmd("git", ["add", "-A"], worktreeDir);

    const commitTitle =
      req.title?.trim() || `MoleCode: ${items[0].targetLabel}`.slice(0, 72);
    const commitMsg = `${commitTitle}\n\nCo-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>`;

    if (statusRes.stdout.trim()) {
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
    }

    // What is published is one commit, resolved once: it is checked, and that same commit is what the
    // branch points at and what is pushed.
    const commitSha = (await runCmd("git", ["rev-parse", "HEAD"], worktreeDir)).stdout.trim();

    // The commit published comes from the code that was reviewed, whatever the agent did to history.
    // The parts the user kept out stay out: every commit that would be published (the agent's own
    // included, even one a later commit undid) is checked before anything leaves this machine, and a
    // hit keeps nothing.
    const published = await committedPaths(worktreeDir, startSha, commitSha);
    if (published === null) {
      dropBranch = true;
      throw new Error("The agent's work could not be traced back to the code you reviewed, so nothing was kept.");
    }
    if (keepOut.length > 0) {
      const touched = partsTouched(keepOut, published);
      if (touched.length > 0) {
        dropBranch = true;
        failure = "outOfScope";
        state.keptOutTouched = touched;
        throw new Error(`The agent changed ${touched.join(", ")}, which you kept out of the build.`);
      }
    }

    // The branch points at the checked commit, and the push names that commit itself, never a ref that
    // could have moved since.
    const pinned = await runCmd("git", ["update-ref", `refs/heads/${branchName}`, commitSha], worktreeDir);
    if (pinned.code !== 0) throw new Error(`Could not keep the change on ${branchName}: ${pinned.stderr.trim()}`);
    state.branchName = branchName;
    state.commitSha = commitSha;

    // If the repository has an origin remote, push and open PR (GitHub or Azure DevOps)
    if (hasRemote) {
      emit(`Pushing branch ${branchName} to origin...`, `Pushing ${branchName}...`, "publishing");
      const pushRes = await runCmd(
        "git",
        ["push", "origin", `${commitSha}:refs/heads/${branchName}`],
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
        // The branch is pushed by now: a pull request that will not open is its own, plain failure.
        failure = "prNotOpened";
        const createdPr = await createForgePullRequest({
          repoPath: worktreeDir,
          forge: snapshot.target.forge,
          sourceBranch: branchName,
          targetBranch: baseBranch,
          title: commitTitle,
          body: prBody
        });
        failure = "git";
        state.prNumber = createdPr.number;
        state.prUrl = createdPr.url;
        state.logs.push(`Created Pull Request #${createdPr.number}: ${createdPr.url}`);
      } else if (pushRes.code !== 0) {
        // Not published: the run stops here, so the draft stays to build again.
        throw new Error(`Branch committed locally as ${branchName}, but the push failed: ${pushRes.stderr.trim()}`);
      }
    }

    state.status = "succeeded";
    state.finishedAt = new Date().toISOString();
    emit(
      state.prUrl
        ? `Pull Request #${state.prNumber} created — refreshing graph diff!`
        : `Branch ${branchName} committed — refreshing graph diff!`,
      undefined,
      "done"
    );
    return state;
  } catch (err: unknown) {
    state.status = "failed";
    state.finishedAt = new Date().toISOString();
    state.error = err instanceof Error ? err.message : String(err);
    state.failure = failure;
    emit("Agent PR workflow failed", state.error, "failed");
    return state;
  } finally {
    await runCmd("git", ["worktree", "remove", "--force", worktreeDir], repoPath, 15000);
    try {
      fs.rmSync(worktreeDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup error
    }
    // A refused change is not kept anywhere, not even as a local branch.
    if (dropBranch) await runCmd("git", ["branch", "-D", branchName], repoPath, 15000);
  }
}
