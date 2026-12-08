import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { completePrompt } from "../providers/ai-provider.js";
import type { CompletePromptOptions } from "../providers/types.js";
import {
  runSemanticComprehensionOperation,
  type ComprehensionOperationInput
} from "./comprehension-operation.js";
import type { ArchNode, DiscoveredConcept, MoleCodeSnapshot } from "./types.js";
import { DEFAULT_LANGUAGE, isLanguageCode, type LanguageCode } from "../i18n/index.js";

/** The language a snapshot's explanations are written in; every AI input and cache key carries it. */
export function snapshotLanguage(snapshot: MoleCodeSnapshot): LanguageCode {
  return isLanguageCode(snapshot.language) ? snapshot.language : DEFAULT_LANGUAGE;
}

export interface CachedSemanticEnrichment {
  narrative: string;
  stages: Record<
    string,
    {
      title: string;
      subtitle: string;
      description: string;
    }
  >;
  subFlows: Record<
    string,
    {
      title: string;
      role: string;
      description: string;
    }
  >;
  nodes: Record<
    string,
    {
      title?: string;
      role?: string;
      summary: string;
      diffSummary?: string;
      changeRationale?: string;
    }
  >;
  scenarios?: Record<
    string,
    {
      title?: string;
      story: string;
      outcome?: string;
      diffSummary?: string;
      changeRationale?: string;
    }
  >;
  scenarioSteps?: Record<
    string,
    {
      title?: string;
      role?: string;
      story: string;
      diffSummary?: string;
      changeRationale?: string;
    }
  >;
  concepts?: DiscoveredConcept[];
}

export type PromptCompletionFn = (
  prompt: string,
  options?: CompletePromptOptions
) => Promise<{ text: string; provider?: string }>;

export interface SemanticEnrichmentOptions {
  completeFn?: PromptCompletionFn;
  onPartialSnapshot?: (snapshot: MoleCodeSnapshot) => void;
  concurrency?: number;
  ignoreDisableEnv?: boolean;
  /**
   * Asked before every model call (journeys, each shard, the reduce); it may wait for more urgent
   * work. False means the result is no longer wanted: no further call is made and nothing is cached
   * at the top level, so a later run picks up from the shards already done.
   */
  beforeEachCall?: () => Promise<boolean>;
}

export interface SemanticShardPlan {
  shardIndex: number;
  shardHash: string;
  groupKey: string;
  nodes: ArchNode[];
  stageIds: string[];
  subFlowIds: string[];
}

const DEFAULT_SHARD_SIZE = 14;
const MAX_SHARD_EVIDENCE_CHARS = 12_000;
const DEFAULT_SHARD_CONCURRENCY = 3;
// Evidence-grounded prompts make the model read real code, which takes longer than paraphrasing names.
const AI_CALL_TIMEOUT_MS = 180_000;

export function getCacheDir(): string {
  const home = process.env.MOLECODE_HOME?.trim() || os.homedir();
  return path.join(home, ".molecode", "cache");
}

export function writeJsonCacheAtomic(filePath: string, payload: unknown): void {
  const dir = path.dirname(filePath);
  const tmpFile = `${filePath}.${process.pid}.${crypto.randomBytes(5).toString("hex")}.tmp`;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmpFile, filePath);
  } catch {
    try {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    } catch {
      // Ignore read-only or concurrent cleanup errors
    }
  }
}

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) {
    return [];
  }
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIdx = 0;

  const runner = async (): Promise<void> => {
    while (true) {
      const currentIdx = nextIdx;
      nextIdx += 1;
      if (currentIdx >= items.length) {
        return;
      }
      results[currentIdx] = await worker(items[currentIdx]!, currentIdx);
    }
  };

  await Promise.all(Array.from({ length: limit }, () => runner()));
  return results;
}

export function computeSemanticSignature(snapshot: MoleCodeSnapshot): string {
  const hash = crypto.createHash("sha256");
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
    const hunkDigest =
      node.diffStatus !== "unchanged" && node.diffHunk
        ? crypto.createHash("sha1").update(node.diffHunk).digest("hex").slice(0, 10)
        : "";
    hash.update(
      `${node.id}:${node.diffStatus}:${hunkDigest}:${node.methods.map((m) => `${m.name}:${m.diffStatus}`).join(",")};`
    );
  }
  return hash.digest("hex").slice(0, 24);
}

export function computeShardSignature(
  snapshot: MoleCodeSnapshot,
  shardNodes: ArchNode[]
): string {
  const hash = crypto.createHash("sha256");
  hash.update("v6-evidence-shard:");
  hash.update(snapshotLanguage(snapshot));
  hash.update("|");
  hash.update(snapshot.target.repoName);
  hash.update("|");
  const sorted = [...shardNodes].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  );
  for (const node of sorted) {
    const hunkDigest =
      node.diffStatus !== "unchanged" && node.diffHunk
        ? crypto.createHash("sha1").update(node.diffHunk).digest("hex").slice(0, 12)
        : "";
    hash.update(
      `${node.id}|${node.layer}|${node.subsystemId ?? ""}|${node.diffStatus}|${hunkDigest}|${node.methods.map((m) => `${m.name}:${m.diffStatus}`).join(",")};`
    );
  }
  return hash.digest("hex").slice(0, 24);
}

export function partitionSnapshotIntoShards(
  snapshot: MoleCodeSnapshot,
  maxNodesPerShard = DEFAULT_SHARD_SIZE
): SemanticShardPlan[] {
  const shardCap = Math.max(1, maxNodesPerShard);
  const codeNodes = snapshot.nodes.filter((n) => n.kind !== "external");
  if (codeNodes.length === 0) {
    return [];
  }

  const stageOrderById = new Map<string, number>();
  snapshot.mainFlow.stages.forEach((s, idx) => {
    stageOrderById.set(s.id, idx);
  });

  // Group deterministically by subsystemId first (if multi-subsystem), otherwise by stageId / layer
  const buckets = new Map<string, ArchNode[]>();
  const sortedNodes = [...codeNodes].sort((a, b) => {
    const groupA = a.subsystemId ?? a.stageId ?? a.layer;
    const groupB = b.subsystemId ?? b.stageId ?? b.layer;
    if (groupA !== groupB) {
      const ordA = a.stageId !== undefined ? (stageOrderById.get(a.stageId) ?? 999) : 999;
      const ordB = b.stageId !== undefined ? (stageOrderById.get(b.stageId) ?? 999) : 999;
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

  // Shards are capped by evidence size as well as node count, so each prompt stays small enough
  // to pass inline to CLI providers and to be read by the model in one go.
  const graph = buildEvidenceGraph(snapshot);
  const weightById = new Map(
    codeNodes.map((n) => [n.id, JSON.stringify(describeNodeEvidence(n, graph)).length + 300])
  );
  const weightOf = (nodes: ArchNode[]): number =>
    nodes.reduce((sum, n) => sum + (weightById.get(n.id) ?? 0), 0);

  const packedGroups: Array<{ groupKey: string; nodes: ArchNode[] }> = [];
  let pendingNodes: ArchNode[] = [];
  let pendingKeys: string[] = [];

  const flushPending = (): void => {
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
      let chunk: ArchNode[] = [];
      let chunkIndex = 1;
      for (const node of bucketNodes) {
        if (
          chunk.length > 0 &&
          (chunk.length >= shardCap ||
            weightOf(chunk) + (weightById.get(node.id) ?? 0) > MAX_SHARD_EVIDENCE_CHARS)
        ) {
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

    if (
      pendingNodes.length + bucketNodes.length > shardCap ||
      weightOf(pendingNodes) + weightOf(bucketNodes) > MAX_SHARD_EVIDENCE_CHARS
    ) {
      flushPending();
    }
    pendingNodes.push(...bucketNodes);
    pendingKeys.push(key);
  }
  flushPending();

  const subFlows = snapshot.mainFlow.subFlows ?? [];

  return packedGroups.map((grp, idx) => {
    const nodeIdSet = new Set(grp.nodes.map((n) => n.id));
    const stageIds = snapshot.mainFlow.stages
      .filter((s) => s.nodeIds.some((nid) => nodeIdSet.has(nid)))
      .map((s) => s.id);
    const subFlowIds = subFlows
      .filter((sf) => sf.nodeIds.some((nid) => nodeIdSet.has(nid)))
      .map((sf) => sf.id);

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

function logAi(message: string): void {
  if (process.env.MOLECODE_AI_LOG === "0") return;
  process.stderr.write(`[molecode:ai] ${message}\n`);
}

function computeJourneysSignature(snapshot: MoleCodeSnapshot): string {
  const hash = crypto.createHash("sha256");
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

function buildJourneysOperationInput(snapshot: MoleCodeSnapshot): ComprehensionOperationInput {
  const graph = buildEvidenceGraph(snapshot);
  const scenarios = (buildScenariosForOperationInput(snapshot) ?? []).map((sc) => {
    const full = (snapshot.scenarios ?? []).find((s) => s.id === sc.id);
    const entryNode = full ? graph.nodeById.get(full.steps[0]?.nodeId ?? "") : undefined;
    return {
      ...sc,
      ...(entryNode && authorDocOf(entryNode) ? { entryAuthorDoc: authorDocOf(entryNode) } : {}),
      ...(entryNode ? { entryCodeExcerpt: buildCodeExcerpt(entryNode) } : {}),
      ...(full && full.externalDependencies.length > 0
        ? { externalSystems: full.externalDependencies.map((d) => d.label) }
        : {}),
      steps: sc.steps.map((st) => ({ ...st, currentStory: st.currentStory.slice(0, 220) }))
    };
  });
  return {
    phase: "journeys",
    language: snapshotLanguage(snapshot),
    repoName: snapshot.target.repoName,
    prContext: snapshot.target.prMetadata
      ? {
          number: snapshot.target.prMetadata.number,
          title: snapshot.target.prMetadata.title,
          bodyExcerpt: snapshot.target.prMetadata.body?.slice(0, 360)
        }
      : undefined,
    stages: [],
    scenarios
  };
}

/**
 * Journey titles and stories are the first thing on the map, so they get their own small call
 * that runs before the per-part shards; waiting for the final reduce pass took ~10 minutes.
 */
async function runJourneysPass(
  snapshot: MoleCodeSnapshot,
  runner: PromptCompletionFn
): Promise<CachedSemanticEnrichment | null> {
  if ((snapshot.scenarios ?? []).length === 0) return null;
  const signature = computeJourneysSignature(snapshot);
  const cacheFile = path.join(getCacheDir(), `semantic-journeys-${signature}.json`);
  try {
    if (fs.existsSync(cacheFile)) {
      logAi("journeys: cache hit");
      return JSON.parse(fs.readFileSync(cacheFile, "utf8")) as CachedSemanticEnrichment;
    }
  } catch {
    // Unreadable cache entry; recompute below.
  }
  const result = await runSemanticComprehensionOperation(
    buildJourneysOperationInput(snapshot),
    (prompt, opts) =>
      runner(prompt, {
        cwd: snapshot.target.repoPath,
        jsonMode: true,
        timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS
      }),
    { timeoutMs: AI_CALL_TIMEOUT_MS, log: logAi, label: "journeys" }
  );
  if (!result.output || Object.keys(result.output.scenarios).length === 0) return null;
  const fragment: CachedSemanticEnrichment = {
    narrative: result.output.narrative,
    stages: {},
    subFlows: {},
    nodes: {},
    scenarios: result.output.scenarios
  };
  if (result.approved) writeJsonCacheAtomic(cacheFile, fragment);
  return fragment;
}

export function loadCachedSemanticEnrichment(
  signature: string
): CachedSemanticEnrichment | null {
  try {
    const file = path.join(getCacheDir(), `semantic-${signature}.json`);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8")) as CachedSemanticEnrichment;
  } catch {
    return null;
  }
}

export function loadCachedSemanticShard(
  shardHash: string
): CachedSemanticEnrichment | null {
  try {
    const file = path.join(getCacheDir(), `semantic-shard-${shardHash}.json`);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8")) as CachedSemanticEnrichment;
  } catch {
    return null;
  }
}

function saveCachedSemanticEnrichment(
  signature: string,
  data: CachedSemanticEnrichment
): void {
  const file = path.join(getCacheDir(), `semantic-${signature}.json`);
  writeJsonCacheAtomic(file, data);
}

function saveCachedSemanticShard(
  shardHash: string,
  data: CachedSemanticEnrichment
): void {
  const file = path.join(getCacheDir(), `semantic-shard-${shardHash}.json`);
  writeJsonCacheAtomic(file, data);
}

function isValidTextBounds(text: unknown, minLen = 10, maxLen = 480): text is string {
  if (typeof text !== "string") return false;
  const len = text.trim().length;
  return len >= minLen && len <= maxLen;
}

function compactDiffExcerpt(diffHunk: string | undefined, maxChars = 700): string {
  if (!diffHunk) {
    return "";
  }
  const changedLines = diffHunk
    .split(/\r?\n/)
    .filter(
      (line) =>
        (line.startsWith("+") && !line.startsWith("+++")) ||
        (line.startsWith("-") && !line.startsWith("---")) ||
        line.startsWith("@@")
    )
    .slice(0, 24)
    .join("\n");
  return changedLines.slice(0, maxChars);
}

/** Keeps every field already present unless the fragment brings a non-empty replacement. */
function mergeFields<T extends object>(existing: T | undefined, incoming: T): T {
  const merged: Record<string, unknown> = { ...((existing ?? {}) as Record<string, unknown>) };
  for (const [key, value] of Object.entries(incoming)) {
    if (value !== undefined && value !== "") merged[key] = value;
  }
  return merged as T;
}

function mergeEnrichmentInto(
  target: CachedSemanticEnrichment,
  fragment: CachedSemanticEnrichment
): void {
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

export function applySemanticEnrichmentToSnapshot(
  snapshot: MoleCodeSnapshot,
  enrichment: CachedSemanticEnrichment
): MoleCodeSnapshot {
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

  // 1. Propagate enriched node comprehension + explicit scenarioSteps / scenarios onto FlowScenarios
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
      // Before the reduce pass writes the journey story, keep the structural journey story (it is
      // about the whole flow); gluing two step summaries together reads as two unrelated facts.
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
      const leadRationale = scenario.steps.find((s) => Boolean(s.changeRationale))
        ?.changeRationale;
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

function buildScenariosForOperationInput(
  snapshot: MoleCodeSnapshot,
  mergedNodes?: CachedSemanticEnrichment["nodes"]
): ComprehensionOperationInput["scenarios"] {
  const scenarios = snapshot.scenarios ?? [];
  if (scenarios.length === 0) {
    return undefined;
  }
  return scenarios.slice(0, 24).map((sc) => ({
    id: sc.id,
    currentTitle: sc.title,
    triggerLabel: sc.triggerLabel,
    diffStatus: sc.diffStatus,
    currentStory: sc.story,
    currentOutcome: sc.outcome,
    ...(sc.diffStatus !== "unchanged"
      ? {
          currentDiffSummary: sc.diffSummary ?? sc.behavioralDiffSummary,
          currentChangeRationale: sc.changeRationale
        }
      : {}),
    steps: sc.steps.map((st) => {
      const enrichedNode = mergedNodes?.[st.nodeId];
      return {
        id: st.id,
        nodeId: st.nodeId,
        currentTitle: enrichedNode?.title || st.title,
        currentRole: enrichedNode?.role || st.role,
        diffStatus: st.diffStatus,
        currentStory: enrichedNode?.summary || st.story,
        ...(st.diffStatus !== "unchanged"
          ? {
              currentDiffSummary:
                enrichedNode?.diffSummary ??
                st.diffSummary ??
                st.behavioralChange,
              currentChangeRationale:
                enrichedNode?.changeRationale ?? st.changeRationale
            }
          : {})
      };
    })
  }));
}

interface EvidenceGraph {
  nodeById: Map<string, ArchNode>;
  callersById: Map<string, Set<string>>;
  calleesById: Map<string, Set<string>>;
}

const MAX_NEIGHBOURS_IN_EVIDENCE = 6;
const MAX_DECISIONS_IN_EVIDENCE = 5;
const MAX_CODE_EXCERPT_CHARS = 700;
const MAX_BODY_LINES_IN_EXCERPT = 24;

function buildEvidenceGraph(snapshot: MoleCodeSnapshot): EvidenceGraph {
  const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const callersById = new Map<string, Set<string>>();
  const calleesById = new Map<string, Set<string>>();
  for (const edge of snapshot.edges) {
    if (edge.kind === "implements" || edge.source === edge.target) continue;
    const callers = callersById.get(edge.target) ?? new Set<string>();
    callers.add(edge.source);
    callersById.set(edge.target, callers);
    const callees = calleesById.get(edge.source) ?? new Set<string>();
    callees.add(edge.target);
    calleesById.set(edge.source, callees);
  }
  return { nodeById, callersById, calleesById };
}

/** The author's own doc comment for a part, whether or not the map shows it in this language. */
function authorDocOf(node: ArchNode): string | undefined {
  return node.authorDoc ?? (node.summarySource === "doc" ? node.summary : undefined);
}

function titleOf(node: ArchNode): string {
  return node.displayName || node.name;
}

/**
 * The code itself, trimmed to what explains it: doc lines and signatures of every function, then
 * the body of the largest one. Import lines and blank lines carry no meaning and are dropped.
 */
function buildCodeExcerpt(node: ArchNode): string {
  const lines: string[] = [];
  for (const m of node.methods.slice(0, 8)) {
    const doc = m.summary && m.summary.length >= 22 && /\s/.test(m.summary) ? ` // ${m.summary}` : "";
    lines.push(`${m.signature}${doc}`);
  }
  const mainMethod = [...node.methods]
    .filter((m) => Boolean(m.codeSnippet))
    .sort((a, b) => b.endLine - b.startLine - (a.endLine - a.startLine))[0];
  const body = (mainMethod?.codeSnippet ?? node.codeSnippet ?? "")
    .split(/\r?\n/)
    .filter((l) => l.trim() && !/^\s*(?:import|using|from\s+\S+\s+import)\b/.test(l))
    .slice(0, MAX_BODY_LINES_IN_EXCERPT);
  if (body.length > 0) {
    lines.push("---", ...body);
  }
  return lines.join("\n").slice(0, MAX_CODE_EXCERPT_CHARS);
}

function describeNodeEvidence(
  node: ArchNode,
  graph: EvidenceGraph
): Pick<
  NonNullable<ComprehensionOperationInput["nodes"]>[number],
  "authorDoc" | "calledBy" | "calls" | "externalSystems" | "decisions" | "codeExcerpt"
> {
  const neighbourTitles = (ids: Set<string> | undefined, externals: boolean): string[] =>
    Array.from(ids ?? [])
      .map((id) => graph.nodeById.get(id))
      .filter((n): n is ArchNode => n !== undefined && (n.kind === "external") === externals)
      .map(titleOf)
      .slice(0, MAX_NEIGHBOURS_IN_EVIDENCE);

  const calledBy = neighbourTitles(graph.callersById.get(node.id), false);
  const calls = neighbourTitles(graph.calleesById.get(node.id), false);
  const externalSystems = neighbourTitles(graph.calleesById.get(node.id), true);
  const decisions = (node.decisions ?? [])
    .map((d) => d.plainLanguage)
    .filter(Boolean)
    .slice(0, MAX_DECISIONS_IN_EVIDENCE);

  return {
    ...(authorDocOf(node) ? { authorDoc: authorDocOf(node) } : {}),
    ...(calledBy.length > 0 ? { calledBy } : {}),
    ...(calls.length > 0 ? { calls } : {}),
    ...(externalSystems.length > 0 ? { externalSystems } : {}),
    ...(decisions.length > 0 ? { decisions } : {}),
    codeExcerpt: buildCodeExcerpt(node)
  };
}

function buildShardOperationInput(
  snapshot: MoleCodeSnapshot,
  shard: SemanticShardPlan,
  totalShards: number
): ComprehensionOperationInput {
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
    prContext: snapshot.target.prMetadata
      ? {
          number: snapshot.target.prMetadata.number,
          title: snapshot.target.prMetadata.title,
          bodyExcerpt: snapshot.target.prMetadata.body?.slice(0, 360)
        }
      : undefined,
    stages: snapshot.mainFlow.stages
      .filter((s) => stageSet.has(s.id))
      .map((s) => ({
        id: s.id,
        layer: s.layer,
        currentTitle: s.title,
        files: s.primaryFiles
      })),
    subFlows: (snapshot.mainFlow.subFlows ?? [])
      .filter((sf) => subFlowSet.has(sf.id))
      .map((sf) => ({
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
      ...(n.diffStatus !== "unchanged"
        ? {
            currentDiffSummary: n.diffSummary,
            commitNotes: n.changeRationale ? [n.changeRationale] : undefined,
            diffExcerpt: compactDiffExcerpt(n.diffHunk)
          }
        : {})
    })),
    ...(totalShards === 1
      ? { scenarios: buildScenariosForOperationInput(snapshot) }
      : {})
  };
}

function buildReduceOperationInput(
  snapshot: MoleCodeSnapshot,
  shardNarratives: Array<{ groupKey: string; narrative: string }>,
  mergedStages: CachedSemanticEnrichment["stages"],
  mergedNodes: CachedSemanticEnrichment["nodes"]
): ComprehensionOperationInput {
  return {
    phase: "reduce",
    language: snapshotLanguage(snapshot),
    repoName: snapshot.target.repoName,
    prContext: snapshot.target.prMetadata
      ? {
          number: snapshot.target.prMetadata.number,
          title: snapshot.target.prMetadata.title,
          bodyExcerpt: snapshot.target.prMetadata.body?.slice(0, 360)
        }
      : undefined,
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

export async function runBackgroundSemanticEnrichment(
  snapshot: MoleCodeSnapshot,
  signature?: string,
  options?: SemanticEnrichmentOptions
): Promise<CachedSemanticEnrichment | null> {
  if (
    process.env.MOLECODE_DISABLE_BG_AI === "1" &&
    !options?.completeFn &&
    !options?.ignoreDisableEnv
  ) {
    return null;
  }

  const effectiveSig = signature || computeSemanticSignature(snapshot);
  const shards = partitionSnapshotIntoShards(snapshot, DEFAULT_SHARD_SIZE);
  if (shards.length === 0) {
    return null;
  }

  const runner: PromptCompletionFn = options?.completeFn ?? completePrompt;
  const concurrency = Math.max(
    1,
    Math.min(options?.concurrency ?? DEFAULT_SHARD_CONCURRENCY, 4)
  );

  const shardResults = new Array<CachedSemanticEnrichment | null>(shards.length).fill(
    null
  );
  const uncachedIndices: number[] = [];

  for (let i = 0; i < shards.length; i++) {
    const cachedShard = loadCachedSemanticShard(shards[i]!.shardHash);
    if (cachedShard) {
      shardResults[i] = cachedShard;
    } else {
      uncachedIndices.push(i);
    }
  }

  // Fast path: every shard hit cache AND top-level merged cache exists
  if (uncachedIndices.length === 0) {
    const cachedTop = loadCachedSemanticEnrichment(effectiveSig);
    if (cachedTop) {
      options?.onPartialSnapshot?.(
        applySemanticEnrichmentToSnapshot(snapshot, cachedTop)
      );
      return cachedTop;
    }
  }

  const merged: CachedSemanticEnrichment = {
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

  const beforeEachCall = options?.beforeEachCall ?? (async () => true);
  let superseded = false;
  const mayCall = async (): Promise<boolean> => {
    if (!superseded && !(await beforeEachCall())) superseded = true;
    return !superseded;
  };
  // Every call goes through the gate, retries inside an operation included.
  const gatedRunner: PromptCompletionFn = async (prompt, opts) => {
    if (!(await mayCall())) throw new Error("Superseded: the explanation is no longer on screen.");
    return runner(prompt, opts);
  };

  logAi(`starting: ${shards.length} shard(s), ${uncachedIndices.length} uncached, concurrency ${concurrency}`);
  if (!(await mayCall())) return null;
  // Journeys go first and are shown the moment they land: they are what the map opens on.
  const journeysFragment = await runJourneysPass(snapshot, gatedRunner).catch(() => null);
  if (journeysFragment) {
    mergeEnrichmentInto(merged, journeysFragment);
    options?.onPartialSnapshot?.(applySemanticEnrichmentToSnapshot(snapshot, merged));
  }

  if (uncachedIndices.length > 0) {
    await mapWithConcurrency(uncachedIndices, concurrency, async (shardIdx) => {
      if (!(await mayCall())) return;
      const shard = shards[shardIdx]!;
      const opInput = buildShardOperationInput(snapshot, shard, shards.length);
      const opResult = await runSemanticComprehensionOperation(
        opInput,
        (prompt, opts) =>
          gatedRunner(prompt, {
            cwd: snapshot.target.repoPath,
            jsonMode: true,
            timeoutMs: opts?.timeoutMs ?? AI_CALL_TIMEOUT_MS
          }),
        { timeoutMs: AI_CALL_TIMEOUT_MS, log: logAi, label: `shard ${shardIdx + 1}/${shards.length}` }
      );
      if (!opResult.output) {
        return;
      }
      const fragment: CachedSemanticEnrichment = {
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

  if (superseded) {
    logAi("stopped: no longer on screen");
    return null;
  }
  const anyShardSucceeded = shardResults.some((r) => r !== null);
  if (!anyShardSucceeded) {
    return journeysFragment;
  }

  // Rebuild merged in deterministic shard order so later-finishing shards never vary stage precedence
  const orderedMerged: CachedSemanticEnrichment = {
    narrative: "",
    stages: {},
    subFlows: {},
    nodes: {},
    scenarios: {},
    scenarioSteps: {}
  };
  const shardNarratives: Array<{ groupKey: string; narrative: string }> = [];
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
        groupKey: shards[i]!.groupKey,
        narrative: frag.narrative
      });
    }
  }

  // Top-level Reduce merge when multiple shards exist
  if (shards.length > 1) {
    if (!(await mayCall())) return null;
    const reduceInput = buildReduceOperationInput(
      snapshot,
      shardNarratives,
      orderedMerged.stages,
      orderedMerged.nodes
    );
    const reduceResult = await runSemanticComprehensionOperation(
      reduceInput,
      (prompt, opts) =>
        gatedRunner(prompt, {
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

  // A reduce cut short by the gate is not a complete explanation; the shard caches stay.
  if (superseded) {
    logAi("stopped: no longer on screen");
    return null;
  }
  saveCachedSemanticEnrichment(effectiveSig, orderedMerged);
  if (shards.length > 1) {
    options?.onPartialSnapshot?.(
      applySemanticEnrichmentToSnapshot(snapshot, orderedMerged)
    );
  }
  return orderedMerged;
}
