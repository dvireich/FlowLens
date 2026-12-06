import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { completePrompt } from "../providers/ai-provider.js";
import type { FlowLensSnapshot } from "./types.js";

interface CachedSemanticEnrichment {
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
    }
  >;
}

function getCacheDir(): string {
  const home = process.env.FLOWLENS_HOME?.trim() || os.homedir();
  return path.join(home, ".flowlens", "cache");
}

export function computeSemanticSignature(snapshot: FlowLensSnapshot): string {
  const hash = crypto.createHash("sha256");
  hash.update("v2-plain-english:");
  hash.update(snapshot.target.repoName);
  hash.update("|");
  hash.update(snapshot.target.headRef);
  hash.update("|");
  for (const stage of snapshot.mainFlow.stages) {
    hash.update(`${stage.id}:${stage.nodeIds.join(",")};`);
  }
  for (const node of snapshot.nodes) {
    hash.update(
      `${node.id}:${node.diffStatus}:${node.methods.map((m) => m.name).join(",")};`
    );
  }
  return hash.digest("hex").slice(0, 24);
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

function saveCachedSemanticEnrichment(
  signature: string,
  data: CachedSemanticEnrichment
): void {
  try {
    const dir = getCacheDir();
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `semantic-${signature}.json`);
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // Ignore read-only cache errors
  }
}

function isCleanEnglishProse(text: unknown): text is string {
  if (typeof text !== "string") return false;
  const t = text.trim();
  if (t.length < 12 || t.length > 420) return false;
  if (t.includes("Key methods:") || t.includes("Key operations:")) return false;
  return true;
}

export function applySemanticEnrichmentToSnapshot(
  snapshot: FlowLensSnapshot,
  enrichment: CachedSemanticEnrichment
): FlowLensSnapshot {
  const next = structuredClone(snapshot);
  if (isCleanEnglishProse(enrichment.narrative)) {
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
      if (isCleanEnglishProse(s.description)) {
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
      if (isCleanEnglishProse(u.description)) {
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
      if (isCleanEnglishProse(n.summary)) {
        node.summary = n.summary.trim();
      }
    }
  }

  return next;
}

export async function runBackgroundSemanticEnrichment(
  snapshot: FlowLensSnapshot,
  signature: string
): Promise<CachedSemanticEnrichment | null> {
  if (process.env.FLOWLENS_DISABLE_BG_AI === "1") {
    return null;
  }

  const promptPayload = {
    repoName: snapshot.target.repoName,
    stages: snapshot.mainFlow.stages.map((s) => ({
      id: s.id,
      layer: s.layer,
      currentTitle: s.title,
      files: s.primaryFiles
    })),
    subFlows: (snapshot.mainFlow.subFlows ?? []).map((sf) => ({
      id: sf.id,
      stageId: sf.stageId,
      currentTitle: sf.title,
      nodes: sf.nodeIds
    })),
    nodes: snapshot.nodes
      .filter((n) => n.kind !== "external")
      .slice(0, 32)
      .map((n) => ({
        id: n.id,
        name: n.name,
        layer: n.layer,
        file: n.filePath,
        methods: n.methods.slice(0, 5).map((m) => m.name)
      }))
  };

  const prompt = [
    "You are a Principal Software Architect writing clear, plain-English explanations for an interactive architecture map.",
    "STRICT RULES:",
    "1. Write 100% natural, crystal-clear English prose explaining WHAT each flow, sub-flow, and component actually does in practice (inputs/triggers, core responsibility, and outcome).",
    "2. NEVER list raw filenames, camelCase function names, or 'Key methods: ...' in descriptions.",
    "3. Return ONLY valid JSON matching exact IDs: { \"narrative\": string, \"stages\": { [stageId]: { \"title\": string, \"subtitle\": string, \"description\": string } }, \"subFlows\": { [subFlowId]: { \"title\": string, \"role\": string, \"description\": string } }, \"nodes\": { [nodeId]: { \"role\": string, \"summary\": string } } }.",
    "",
    JSON.stringify(promptPayload)
  ].join("\n");

  try {
    const res = await completePrompt(prompt, {
      cwd: snapshot.target.repoPath,
      jsonMode: true,
      timeoutMs: 40_000
    });
    const rawText = res.text.trim();
    const jsonStart = rawText.indexOf("{");
    const jsonEnd = rawText.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd <= jsonStart) {
      return null;
    }
    const parsed = JSON.parse(
      rawText.slice(jsonStart, jsonEnd + 1)
    ) as CachedSemanticEnrichment;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    saveCachedSemanticEnrichment(signature, parsed);
    return parsed;
  } catch {
    return null;
  }
}
