// Usefulness test: can a newcomer answer the design doc's questions from MoleCode's map alone?
//
//   node eval/system-picture/run.mjs eval/system-picture/usefulness.mts <key.json> <prediction.json> [--json]
//
// A fresh model gets only what the map shows at the top (the parts with their purposes, who starts
// work, stores, outside services, zones, labelled arrows and the central flow) and answers the
// key's questions; a second call judges each answer against the doc's answer: 1 (right), 0.5
// (partly), 0 (wrong or not answered).
import fs from "node:fs";
import { completePrompt } from "../../src/providers/ai-provider.ts";

interface Key {
  name: string;
  questions: Array<{ q: string; answer: string }>;
}
interface Prediction {
  layers: Array<{ id: string; name: string; purpose: string; zoneId?: string; calls?: Array<{ to: string; why: string }> }>;
  system: {
    nodes: Array<{ id: string; kind: string; name: string; purpose?: string; zoneId?: string }>;
    zones: Array<{ id: string; name: string; parentId?: string }>;
    links: Array<{ from: string; to: string; label: string; async?: boolean }>;
    centralFlow?: { title: string; steps: Array<{ from: string; to: string; label: string }> };
  } | null;
}

const [keyPath, predPath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const key = JSON.parse(fs.readFileSync(keyPath!, "utf8")) as Key;
const pred = JSON.parse(fs.readFileSync(predPath!, "utf8")) as Prediction;

/** The map's top level, said in words: exactly what a reader sees on it. */
function mapAsText(p: Prediction): string {
  const name = new Map<string, string>([...p.layers.map((l) => [l.id, l.name] as const), ...(p.system?.nodes ?? []).map((n) => [n.id, n.name] as const)]);
  const zone = new Map((p.system?.zones ?? []).map((z) => [z.id, z.name]));
  const lines = ["Parts of the system:"];
  for (const l of p.layers) lines.push(`- ${l.name}${l.zoneId ? ` (inside ${zone.get(l.zoneId) ?? l.zoneId})` : ""}: ${l.purpose}`);
  if (p.system) {
    for (const n of p.system.nodes) lines.push(`- ${n.name} [${n.kind}]${n.zoneId ? ` (inside ${zone.get(n.zoneId) ?? n.zoneId})` : ""}${n.purpose ? `: ${n.purpose}` : ""}`);
    if (p.system.zones.length > 0) {
      lines.push("Boundaries:");
      for (const z of p.system.zones) lines.push(`- ${z.name}${z.parentId ? ` (inside ${zone.get(z.parentId) ?? z.parentId})` : ""}`);
    }
    lines.push("Arrows:");
    for (const l of p.system.links) lines.push(`- ${name.get(l.from) ?? l.from} -> ${name.get(l.to) ?? l.to}: ${l.label}${l.async ? " (background)" : ""}`);
    if (p.system.centralFlow) {
      lines.push(`Central flow, "${p.system.centralFlow.title}":`);
      p.system.centralFlow.steps.forEach((s, i) => lines.push(`${i + 1}. ${name.get(s.from) ?? s.from} -> ${name.get(s.to) ?? s.to}: ${s.label}`));
    }
  } else {
    // Without a picture the map draws the layers' calls to each other, each with its reason.
    lines.push("Calls:");
    for (const l of p.layers) for (const c of l.calls ?? []) lines.push(`- ${l.name} -> ${name.get(c.to) ?? c.to}: ${c.why}`);
  }
  return lines.join("\n");
}

const parse = (text: string) => JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Record<string, unknown>;
const map = mapAsText(pred);
const answered = parse(
  (
    await completePrompt(
      [
        "You are new to this codebase. All you have is the architecture map below. Answer each question from the map alone, in one or two sentences. If the map does not say, answer \"The map does not say.\"",
        'Reply with ONLY JSON: { "answers": [string, ...] } in the order of the questions.',
        "# Map",
        map,
        "# Questions",
        JSON.stringify(key.questions.map((q) => q.q))
      ].join("\n"),
      { jsonMode: true, timeoutMs: 240_000, toolFree: true }
    )
  ).text
).answers as string[];
const judged = parse(
  (
    await completePrompt(
      [
        "Judge each answer against the design doc's answer to the same question: 1 when it says what the doc says, 0.5 when it is partly right, 0 when it is wrong or does not answer.",
        'Reply with ONLY JSON: { "scores": [number, ...] } in the same order.',
        JSON.stringify(key.questions.map((q, i) => ({ question: q.q, docAnswer: q.answer, answer: answered[i] ?? "" })))
      ].join("\n"),
      { jsonMode: true, timeoutMs: 240_000, toolFree: true }
    )
  ).text
).scores as number[];
const score = judged.reduce((a, b) => a + b, 0) / Math.max(1, judged.length);
const result = { repo: key.name, score, questions: key.questions.map((q, i) => ({ q: q.q, answer: answered[i], score: judged[i] })) };
if (process.argv.includes("--json")) console.log(JSON.stringify(result, null, 2));
else {
  console.log(`${key.name}: ${Math.round(score * 100)}% (${judged.join(" ")})`);
  for (const q of result.questions) console.log(`  [${q.score}] ${q.q}\n        ${q.answer}`);
}
