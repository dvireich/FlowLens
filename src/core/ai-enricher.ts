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
import type { ArchNode, DiscoveredConcept, FlowLensSnapshot } from "./types.js";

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
      role?: string;
      summary: string;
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
  onPartialSnapshot?: (snapshot: FlowLensSnapshot) => void;
  concurrency?: number;
  ignoreDisableEnv?: boolean;
}

export interface SemanticShardPlan {
  shardIndex: number;
  shardHash: string;
  groupKey: string;
  nodes: ArchNode[];
  stageIds: string[];
  subFlowIds: string[];
}

const DEFAULT_SHARD_SIZE = 24;
const DEFAULT_SHARD_CONCURRENCY = 4;

function getCacheDir(): string {
  const home = process.env.FLOWLENS_HOME?.trim() || os.homedir();
  return path.join(home, ".flowlens", "cache");
}

function writeJsonCacheAtomic(filePath: string, payload: unknown): void {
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

export function computeSemanticSignature(snapshot: FlowLensSnapshot): string {
  const hash = crypto.createHash("sha256");
  hash.update("v3-sharded-plain-english:");
  hash.update(snapshot.target.repoName);
  hash.update("|");
  hash.update(snapshot.target.baseRef ?? "");
  hash.update("|");
  hash.update(snapshot.target.headRef);
  hash.update("|");
  for (const stage of snapshot.mainFlow.stages) {
    hash.update(`${stage.id}:${stage.nodeIds.join(",")};`);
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
  snapshot: FlowLensSnapshot,
  shardNodes: ArchNode[]
): string {
  const hash = crypto.createHash("sha256");
  hash.update("v3-semantic-shard:");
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
  snapshot: FlowLensSnapshot,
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
    if (bucketNodes.length > shardCap) {
      flushPending();
      for (let i = 0; i < bucketNodes.length; i += shardCap) {
        const chunk = bucketNodes.slice(i, i + shardCap);
        packedGroups.push({
          groupKey: `${key}#${Math.floor(i / shardCap) + 1}`,
          nodes: chunk
        });
      }
      continue;
    }

    if (pendingNodes.length + bucketNodes.length > shardCap) {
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
  snapshot: FlowLensSnapshot,
  enrichment: CachedSemanticEnrichment
): FlowLensSnapshot {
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
      if (typeof n.role === "string" && n.role.trim().length >= 3) {
        node.role = n.role.trim();
      }
      if (isValidTextBounds(n.summary)) {
        node.summary = n.summary.trim();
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

  // Propagate refreshed diffSummary & changeRationale onto matching changed ScenarioSteps & FlowScenarios
  for (const scenario of next.scenarios ?? []) {
    for (const step of scenario.steps) {
      if (step.diffStatus === "unchanged") {
        continue;
      }
      const n = enrichment.nodes?.[step.nodeId];
      if (n) {
        if (isValidTextBounds(n.diffSummary)) {
          step.behavioralChange = n.diffSummary.trim().replace(/\.$/, "");
        }
        if (isValidTextBounds(n.changeRationale)) {
          step.changeRationale = n.changeRationale.trim();
        }
      }
    }
    const leadRationale = scenario.steps.find((s) => Boolean(s.changeRationale))
      ?.changeRationale;
    if (leadRationale) {
      scenario.changeRationale = leadRationale;
    }
  }

  if (enrichment.concepts && enrichment.concepts.length > 0) {
    next.concepts = enrichment.concepts;
  }

  return next;
}

function buildShardOperationInput(
  snapshot: FlowLensSnapshot,
  shard: SemanticShardPlan,
  totalShards: number
): ComprehensionOperationInput {
  const stageSet = new Set(shard.stageIds);
  const subFlowSet = new Set(shard.subFlowIds);

  return {
    phase: "shard",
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
      layer: n.layer,
      subsystemId: n.subsystemId,
      file: n.filePath,
      diffStatus: n.diffStatus,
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
    }))
  };
}

function buildReduceOperationInput(
  snapshot: FlowLensSnapshot,
  shardNarratives: Array<{ groupKey: string; narrative: string }>,
  mergedStages: CachedSemanticEnrichment["stages"]
): ComprehensionOperationInput {
  return {
    phase: "reduce",
    repoName: snapshot.target.repoName,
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
    shardHighlights: shardNarratives
  };
}

export async function runBackgroundSemanticEnrichment(
  snapshot: FlowLensSnapshot,
  signature?: string,
  options?: SemanticEnrichmentOptions
): Promise<CachedSemanticEnrichment | null> {
  if (
    process.env.FLOWLENS_DISABLE_BG_AI === "1" &&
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
    Math.min(options?.concurrency ?? DEFAULT_SHARD_CONCURRENCY, DEFAULT_SHARD_CONCURRENCY)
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

  if (uncachedIndices.length > 0) {
    await mapWithConcurrency(uncachedIndices, concurrency, async (shardIdx) => {
      const shard = shards[shardIdx]!;
      const opInput = buildShardOperationInput(snapshot, shard, shards.length);
      const opResult = await runSemanticComprehensionOperation(
        opInput,
        (prompt, opts) =>
          runner(prompt, {
            cwd: snapshot.target.repoPath,
            jsonMode: true,
            timeoutMs: opts?.timeoutMs ?? 40_000
          }),
        { timeoutMs: 40_000 }
      );
      if (!opResult.output) {
        return;
      }
      const fragment: CachedSemanticEnrichment = {
        narrative: opResult.output.narrative,
        stages: opResult.output.stages,
        subFlows: opResult.output.subFlows,
        nodes: opResult.output.nodes,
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
    return null;
  }

  // Rebuild merged in deterministic shard order so later-finishing shards never vary stage precedence
  const orderedMerged: CachedSemanticEnrichment = {
    narrative: "",
    stages: {},
    subFlows: {},
    nodes: {}
  };
  const shardNarratives: Array<{ groupKey: string; narrative: string }> = [];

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
    const reduceInput = buildReduceOperationInput(
      snapshot,
      shardNarratives,
      orderedMerged.stages
    );
    const reduceResult = await runSemanticComprehensionOperation(
      reduceInput,
      (prompt, opts) =>
        runner(prompt, {
          cwd: snapshot.target.repoPath,
          jsonMode: true,
          timeoutMs: opts?.timeoutMs ?? 30_000
        }),
      { timeoutMs: 30_000 }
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
