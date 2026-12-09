// Scores a system picture MoleCode drew against an answer key taken from the authors' design docs.
//
//   node eval/system-picture/run.mjs eval/system-picture/score.mts <key.json> <prediction.json> [--json] [--judge] [--report]
//
// Deterministic: components are matched by the files they hold (the key's code paths), other
// boxes by the files that talk to them or by their names, arrows by their mapped ends and
// direction, the central flow by an edit distance over its steps. `--report` explains every
// authors' arrow: found, reversed, found only through a merged box, or missing, and why. Grounding
// is a hard gate, checked statement by statement against the runtime facts the read exported (grounding.mts).
import fs from "node:fs";
import { familiesOf, findUngrounded, type GroundingPrediction } from "./grounding.mts";

interface KeyItem {
  id: string;
  name: string;
  aliases?: string[];
  codePaths?: string[];
}
interface Key {
  name: string;
  split: string;
  actors: KeyItem[];
  components: KeyItem[];
  stores: KeyItem[];
  externals: KeyItem[];
  zones: Array<{ id: string; name: string; members: string[]; parentId?: string }>;
  edges: Array<{ from: string; to: string; label: string; async?: boolean }>;
  centralFlow?: { title: string; steps: Array<{ from: string; to: string; label: string }> };
}
interface Prediction {
  layers: Array<{ id: string; name: string; zoneId?: string; files: string[] }>;
  system: {
    nodes: Array<{ id: string; kind: string; name: string; zoneId?: string; modules?: string[] }>;
    zones: Array<{ id: string; name: string; parentId?: string }>;
    links: Array<{ from: string; to: string; label: string; evidence?: string }>;
    centralFlow?: { title: string; steps: Array<{ from: string; to: string; label: string; modules: string[] }> };
  } | null;
}

const [keyPath, predPath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const asJson = process.argv.includes("--json");
const asReport = process.argv.includes("--report");
const key = JSON.parse(fs.readFileSync(keyPath!, "utf8")) as Key;
const pred = JSON.parse(fs.readFileSync(predPath!, "utf8")) as Prediction;
const system = pred.system ?? { nodes: [], zones: [], links: [] };

const under = (file: string, paths: readonly string[] = []) => paths.some((p) => file === p || file.startsWith(`${p.replace(/\/$/, "")}/`));
const STOP = new Set(["the", "and", "of", "a", "an", "to", "for", "in", "on", "or", "with", "its", "their", "service", "services"]);
const words = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2 && !STOP.has(w))
    .map((w) => w.replace(/(?:ies|es|s|ing|ed)$/, ""));
function nameSimilarity(a: string, names: readonly string[]): number {
  const wa = new Set(words(a));
  let best = 0;
  for (const n of names) {
    const wb = new Set(words(n));
    if (wa.size === 0 || wb.size === 0) continue;
    const inter = [...wa].filter((w) => wb.has(w)).length;
    best = Math.max(best, inter / Math.min(wa.size, wb.size), inter / new Set([...wa, ...wb]).size);
  }
  return best;
}

// 1. Components: predicted layers and the authors' components are paired one to one, best overlap
// first (an F-score of the shared files), so two boxes merged into one layer count as one found.
const allKeyItems = [...key.actors, ...key.components, ...key.stores, ...key.externals];
const layerToKey = new Map<string, string>();
const componentReport: Array<{ key: string; layers: string[]; share: number; found: boolean }> = [];
const extraLayers: string[] = [];
const keyFiles = new Map(key.components.map((k) => [k.id, pred.layers.reduce((s, l) => s + l.files.filter((f) => under(f, k.codePaths)).length, 0)]));
const coveredOf = new Map(pred.layers.map((l) => [l.id, l.files.filter((f) => key.components.some((k) => under(f, k.codePaths))).length]));
const pairs: Array<{ layer: string; key: string; f: number; purity: number; coverage: number }> = [];
for (const l of pred.layers) {
  if ((coveredOf.get(l.id) ?? 0) === 0) {
    extraLayers.push(l.name);
    continue;
  }
  for (const k of key.components) {
    const n = l.files.filter((f) => under(f, k.codePaths)).length;
    if (n === 0) continue;
    const purity = n / coveredOf.get(l.id)!;
    const coverage = n / Math.max(1, keyFiles.get(k.id) ?? 0);
    pairs.push({ layer: l.id, key: k.id, f: (2 * purity * coverage) / (purity + coverage), purity, coverage });
  }
}
const pairedKeys = new Set<string>();
for (const p of pairs.sort((a, b) => b.f - a.f)) {
  if (layerToKey.has(p.layer) || pairedKeys.has(p.key) || p.purity < 0.3 || p.coverage < 0.3) continue;
  layerToKey.set(p.layer, p.key);
  pairedKeys.add(p.key);
}
const coveredLayers = pred.layers.filter((l) => (coveredOf.get(l.id) ?? 0) > 0).length;
const preciseLayers = layerToKey.size;
for (const k of key.components) {
  const holders = pred.layers
    .map((l) => ({ l, n: l.files.filter((f) => under(f, k.codePaths)).length }))
    .filter((h) => h.n > 0)
    .sort((a, b) => b.n - a.n);
  const paired = [...layerToKey.entries()].find(([, kk]) => kk === k.id)?.[0];
  const share = paired ? (pred.layers.find((l) => l.id === paired)!.files.filter((f) => under(f, k.codePaths)).length / Math.max(1, keyFiles.get(k.id) ?? 0)) : 0;
  componentReport.push({ key: k.id, layers: holders.map((h) => h.l.name), share, found: Boolean(paired) });
}
const codedComponents = key.components.filter((k) => (k.codePaths ?? []).length > 0).length;
const componentRecall = componentReport.filter((c) => c.found).length / Math.max(1, codedComponents);
const componentPrecision = preciseLayers / Math.max(1, coveredLayers);

// 2. Other boxes: by the files that talk to them, else by name; one predicted box per key box.
// A box only stands for a box of a fitting kind: a store named for its shoppers is not the shopper.
const kindFits = (nodeKind: string, k: KeyItem) =>
  key.actors.includes(k) ? nodeKind === "actor" : key.components.includes(k) ? nodeKind === "external" : ["store", "external"].includes(nodeKind);
const nodeToKey = new Map<string, string>();
const mapReason = new Map<string, string>();
const candidates: Array<{ node: string; key: string; score: number; byCode: number; byName: number }> = [];
for (const n of system.nodes) {
  for (const k of allKeyItems) {
    if (!kindFits(n.kind, k)) continue;
    // A store named for one kind of store (a SQL database) is never the authors' store of another (a queue).
    const fn = familiesOf(n.name);
    const fk = familiesOf([k.name, ...(k.aliases ?? [])].join(" "));
    if (key.stores.includes(k) && fn.size > 0 && fk.size > 0 && ![...fn].some((f) => fk.has(f))) continue;
    const byCode = (n.modules ?? []).length > 0 && (k.codePaths ?? []).length > 0 ? (n.modules ?? []).filter((m) => under(m, k.codePaths)).length / (n.modules ?? []).length : 0;
    const byName = nameSimilarity(n.name, [k.name, ...(k.aliases ?? [])]);
    const score = Math.max(byCode, byName);
    if (score >= 0.5) candidates.push({ node: n.id, key: k.id, score, byCode, byName });
  }
}
const usedKeys = new Set<string>(layerToKey.values());
for (const [layer, k] of layerToKey) {
  const l = pred.layers.find((x) => x.id === layer)!;
  mapReason.set(`${layer}>${k}`, `layer "${l.name}" holds ${Math.round((100 * l.files.filter((f) => under(f, key.components.find((c) => c.id === k)!.codePaths)).length) / Math.max(1, keyFiles.get(k) ?? 0))}% of ${k}'s files`);
}
// Best first; on a tie of names (every PostgreSQL database is "PostgreSQL"), the files decide.
for (const c of candidates.sort((a, b) => b.score - a.score || b.byCode - a.byCode)) {
  if (nodeToKey.has(c.node) || usedKeys.has(c.key)) continue;
  nodeToKey.set(c.node, c.key);
  usedKeys.add(c.key);
  const n = system.nodes.find((x) => x.id === c.node)!;
  mapReason.set(`${c.node}>${c.key}`, `${n.kind} "${n.name}" by ${c.byCode >= c.byName ? `its files (${Math.round(c.byCode * 100)}%)` : "name"}`);
}
const mapId = (id: string) => layerToKey.get(id) ?? nodeToKey.get(id);

// Merged boxes: one predicted box that stands for several of the authors' boxes (one "PostgreSQL"
// for four per-service databases, one layer for two apps). Arrows matched only through such a box
// are reported apart, so the main numbers stay one-to-one.
const mergedOf = new Map<string, Set<string>>();
const addMerged = (pid: string, kid: string, why: string) => {
  if (mapId(pid) === kid) return;
  mergedOf.set(pid, (mergedOf.get(pid) ?? new Set()).add(kid));
  mapReason.set(`${pid}>${kid}`, why);
};
for (const l of pred.layers) {
  for (const k of key.components) {
    const n = l.files.filter((f) => under(f, k.codePaths)).length;
    const coverage = n / Math.max(1, keyFiles.get(k.id) ?? 0);
    if (n > 0 && coverage >= 0.5) addMerged(l.id, k.id, `merged layer "${l.name}" also holds ${Math.round(coverage * 100)}% of ${k.id}'s files`);
  }
}
for (const c of candidates) {
  const k = allKeyItems.find((x) => x.id === c.key)!;
  if (!key.stores.includes(k) && !key.externals.includes(k)) continue;
  const n = system.nodes.find((x) => x.id === c.node)!;
  const sameKind = [...familiesOf(n.name)].some((f) => familiesOf([k.name, ...(k.aliases ?? [])].join(" ")).has(f));
  if (key.stores.includes(k) && !sameKind && c.byCode < 0.5) continue;
  addMerged(c.node, c.key, `merged ${n.kind} "${n.name}" is the same product as ${c.key} (${c.byCode >= c.byName ? "by its files" : "by name"})`);
}
const mapAll = (id: string) => [...new Set([mapId(id), ...(mergedOf.get(id) ?? [])].filter((x): x is string => Boolean(x)))];
const boxesFound = (items: KeyItem[]) => items.filter((k) => [...nodeToKey.values()].includes(k.id)).length;

// A model judges the names the deterministic match left open (`--judge`): which predicted box is
// which of the authors' boxes, when only the words differ (a cloud host name for the service the authors drew).
const judged: Record<string, string> = {};
if (process.argv.includes("--judge")) {
  const { completePrompt } = await import("../../src/providers/ai-provider.ts");
  const openPred = [
    ...system.nodes.filter((n) => !nodeToKey.has(n.id)).map((n) => ({ id: n.id, kind: n.kind, name: n.name })),
    ...pred.layers.filter((l) => !layerToKey.has(l.id)).map((l) => ({ id: l.id, kind: "component", name: l.name }))
  ];
  const openKey = allKeyItems.filter((k) => !usedKeys.has(k.id)).map((k) => ({ id: k.id, name: k.name, aliases: k.aliases ?? [] }));
  if (openPred.length > 0 && openKey.length > 0) {
    const prompt = [
      "Match boxes of a predicted architecture diagram to the boxes of the authors' diagram of the same system.",
      "A predicted box matches an authors' box only when a reader would agree they are the same thing under another name. Each authors' box matches at most one predicted box. Leave a box unmatched when unsure.",
      'Reply with ONLY JSON: { "matches": { "<predicted id>": "<authors id>" } }.',
      JSON.stringify({ predicted: openPred, authors: openKey })
    ].join("\n");
    try {
      const answer = await completePrompt(prompt, { jsonMode: true, timeoutMs: 180_000, toolFree: true });
      const parsed = JSON.parse(answer.text.slice(answer.text.indexOf("{"), answer.text.lastIndexOf("}") + 1)) as { matches?: Record<string, string> };
      for (const [p, k] of Object.entries(parsed.matches ?? {})) {
        if (!openPred.some((x) => x.id === p) || !openKey.some((x) => x.id === k) || usedKeys.has(k)) continue;
        usedKeys.add(k);
        judged[p] = k;
        mapReason.set(`${p}>${k}`, "a model judged the names the same");
        if (pred.layers.some((l) => l.id === p)) layerToKey.set(p, k);
        else nodeToKey.set(p, k);
      }
    } catch (err) {
      console.error(`[score] judge failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

// 3. Arrows: mapped ends, direction, labels. Direct pairs use the one-to-one mapping; merged pairs
// reach an authors' box only through a merged predicted box.
type PredLink = { from: string; to: string; label: string };
const predPairs = new Map<string, PredLink[]>();
const mergedPairs = new Map<string, PredLink[]>();
const push = (m: Map<string, PredLink[]>, k: string, l: PredLink) => m.set(k, [...(m.get(k) ?? []), l]);
for (const l of system.links) {
  const a = mapId(l.from);
  const b = mapId(l.to);
  if (a && b && a !== b) push(predPairs, `${a}>${b}`, l);
  for (const x of mapAll(l.from)) for (const y of mapAll(l.to)) if (x !== y && !(x === a && y === b)) push(mergedPairs, `${x}>${y}`, l);
}
let edgesFound = 0;
let edgesFoundUndirected = 0;
let edgesMerged = 0;
let edgesMergedReversed = 0;
const labelScores: number[] = [];
const edgeReport: string[] = [];
const edgeDetails: Array<{ key: string; mark: string; matched: string[]; why: string }> = [];
const showLinks = (ls: PredLink[]) => ls.map((l) => `${l.from} → ${l.to} "${l.label}"`);
const endsWhy = (ls: PredLink[], kf: string, kt: string, reversed: boolean) => {
  const l = ls[0]!;
  const [pf, pt] = reversed ? [l.to, l.from] : [l.from, l.to];
  return `${kf} = ${mapReason.get(`${pf}>${kf}`) ?? pf}; ${kt} = ${mapReason.get(`${pt}>${kt}`) ?? pt}`;
};
const predsFor = (kid: string) => [...pred.layers.map((l) => l.id), ...system.nodes.map((n) => n.id)].filter((p) => mapAll(p).includes(kid));
for (const e of key.edges) {
  const forward = predPairs.get(`${e.from}>${e.to}`);
  const backward = predPairs.get(`${e.to}>${e.from}`);
  const mergedForward = mergedPairs.get(`${e.from}>${e.to}`);
  const mergedBackward = mergedPairs.get(`${e.to}>${e.from}`);
  if (forward) {
    edgesFound += 1;
    labelScores.push(Math.max(...forward.map((p) => nameSimilarity(p.label, [e.label]))));
  }
  if (forward || backward) edgesFoundUndirected += 1;
  else if (mergedForward) edgesMerged += 1;
  else if (mergedBackward) edgesMergedReversed += 1;
  const mark = forward ? "✓" : backward ? "↔" : mergedForward ? "≈" : mergedBackward ? "≈↔" : "✗";
  const hit = forward ?? backward ?? mergedForward ?? mergedBackward;
  let why: string;
  if (hit) why = endsWhy(hit, e.from, e.to, !forward && !mergedForward && Boolean(backward ?? mergedBackward));
  else {
    const pf = predsFor(e.from);
    const pt = predsFor(e.to);
    why =
      pf.length === 0 && pt.length === 0
        ? `nothing drawn stands for ${e.from} or ${e.to}`
        : pf.length === 0
          ? `nothing drawn stands for ${e.from}`
          : pt.length === 0
            ? `nothing drawn stands for ${e.to}`
            : `${pf.join("/")} (${e.from}) and ${pt.join("/")} (${e.to}) are drawn, but no arrow joins them`;
  }
  edgeReport.push(`${mark} ${e.from} → ${e.to} (${e.label})${forward ? ` ≈ "${forward.map((l) => l.label).join(" / ")}"` : ""}`);
  edgeDetails.push({ key: `${e.from} → ${e.to} (${e.label})`, mark, matched: hit ? showLinks(hit) : [], why });
}
const keyPairs = new Set(key.edges.map((e) => `${e.from}>${e.to}`));
// With `--judge`, a model says whether each found arrow's label means what the authors' label means.
let judgedLabels: number | null = null;
if (process.argv.includes("--judge")) {
  const found = key.edges.flatMap((e) => (predPairs.get(`${e.from}>${e.to}`) ? [{ authors: e.label, predicted: predPairs.get(`${e.from}>${e.to}`)!.map((l) => l.label).join(" / ") }] : []));
  if (found.length > 0) {
    const { completePrompt } = await import("../../src/providers/ai-provider.ts");
    const prompt = [
      "For each pair, say whether the predicted arrow label tells a reader the same thing as the authors' label for the same arrow: 1 (same meaning), 0.5 (related, partly), 0 (different).",
      'Reply with ONLY JSON: { "scores": [number, ...] } in the same order.',
      JSON.stringify(found)
    ].join("\n");
    try {
      const answer = await completePrompt(prompt, { jsonMode: true, timeoutMs: 180_000, toolFree: true });
      const scores = (JSON.parse(answer.text.slice(answer.text.indexOf("{"), answer.text.lastIndexOf("}") + 1)) as { scores?: number[] }).scores ?? [];
      if (scores.length === found.length) judgedLabels = scores.reduce((a, b) => a + b, 0) / scores.length;
    } catch (err) {
      console.error(`[score] label judge failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
const mappedLinks = [...predPairs.keys()];
const edgePrecision = mappedLinks.filter((p) => keyPairs.has(p)).length / Math.max(1, mappedLinks.length);
// Every drawn arrow whose ends stand for something, counted right when any reading of its ends is an authors' arrow.
const placedLinks = system.links.filter((l) => mapAll(l.from).length > 0 && mapAll(l.to).length > 0);
const edgePrecisionWithMerged =
  placedLinks.filter((l) => mapAll(l.from).some((x) => mapAll(l.to).some((y) => keyPairs.has(`${x}>${y}`)))).length / Math.max(1, placedLinks.length);

// 4. Central flow: Levenshtein over the steps' mapped (from > to) pairs.
function levenshtein(a: readonly string[], b: readonly string[]): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0]![j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length]![b.length]!;
}
const keySteps = (key.centralFlow?.steps ?? []).map((s) => `${s.from}>${s.to}`);
const predSteps = (system.centralFlow?.steps ?? []).map((s) => `${mapId(s.from) ?? `?${s.from}`}>${mapId(s.to) ?? `?${s.to}`}`);
// Consecutive repeats of one hand-off count once, so telling a step in two halves is not a miss.
const dedupe = (steps: string[]) => steps.filter((s, i) => s !== steps[i - 1]);
const sequenceSimilarity =
  keySteps.length === 0 ? null : 1 - levenshtein(dedupe(predSteps), dedupe(keySteps)) / Math.max(dedupe(predSteps).length, dedupe(keySteps).length, 1);

// 5. Zones: each key zone's best predicted zone by mapped members (Jaccard).
const predZoneMembers = new Map<string, Set<string>>();
for (const l of pred.layers) if (l.zoneId && mapId(l.id)) predZoneMembers.set(l.zoneId, (predZoneMembers.get(l.zoneId) ?? new Set()).add(mapId(l.id)!));
for (const n of system.nodes) if (n.zoneId && mapId(n.id)) predZoneMembers.set(n.zoneId, (predZoneMembers.get(n.zoneId) ?? new Set()).add(mapId(n.id)!));
const zoneScores = key.zones.map((z) => {
  const members = new Set(z.members);
  let best = 0;
  for (const set of predZoneMembers.values()) {
    const inter = [...set].filter((m) => members.has(m)).length;
    best = Math.max(best, inter / new Set([...set, ...members]).size);
  }
  return best;
});

// 6. Grounding: the hard gate, checked independently and statement by statement (grounding.mts).
const groundedItems: Array<{ what: string; how: string }> = [];
const ungrounded = findUngrounded(pred as GroundingPrediction, groundedItems);
const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const result = {
  repo: key.name,
  split: key.split,
  components: { recall: componentRecall, precision: componentPrecision, extraLayers, report: componentReport },
  actors: { found: boxesFound(key.actors), of: key.actors.length },
  stores: { found: boxesFound(key.stores), of: key.stores.length },
  externals: { found: boxesFound(key.externals), of: key.externals.length },
  mapping: { direct: Object.fromEntries([...layerToKey, ...nodeToKey]), merged: Object.fromEntries([...mergedOf].map(([p, ks]) => [p, [...ks]])) },
  edges: {
    recall: edgesFound / Math.max(1, key.edges.length),
    recallUndirected: edgesFoundUndirected / Math.max(1, key.edges.length),
    precision: edgePrecision,
    mergedMatches: edgesMerged,
    mergedMatchesReversed: edgesMergedReversed,
    precisionWithMerged: edgePrecisionWithMerged,
    labelAgreement: judgedLabels ?? mean(labelScores),
    labelsJudged: judgedLabels !== null,
    report: edgeDetails
  },
  sequence: { similarity: sequenceSimilarity, predicted: predSteps, key: keySteps },
  zones: { meanBestJaccard: mean(zoneScores), predicted: system.zones.length, key: key.zones.length },
  grounding: { ungrounded: ungrounded.length, items: ungrounded, grounded: groundedItems }
};
if (asJson) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const pct = (x: number | null) => (x === null ? "n/a" : `${Math.round(x * 100)}%`);
  const merged = edgesMerged + edgesMergedReversed > 0 ? ` · +${edgesMerged} merged${edgesMergedReversed ? ` (+${edgesMergedReversed} reversed)` : ""}` : "";
  console.log(`| ${key.name} (${key.split}) | ${pct(componentRecall)} / ${pct(componentPrecision)} | ${result.actors.found}/${result.actors.of} · ${result.stores.found}/${result.stores.of} · ${result.externals.found}/${result.externals.of} | ${pct(result.edges.recall)} (${pct(result.edges.recallUndirected)} any dir) / ${pct(edgePrecision)}${merged} | ${pct(result.edges.labelAgreement)} | ${pct(sequenceSimilarity)} | ${pct(result.zones.meanBestJaccard)} | ${ungrounded.length} |`);
  console.log("\ncomponents:");
  for (const c of componentReport) console.log(`  ${c.found ? "✓" : "✗"} ${c.key}: ${c.layers.join(", ") || "-"} (${Math.round(c.share * 100)}%)`);
  if (extraLayers.length) console.log(`  extra layers: ${extraLayers.join(", ")}`);
  console.log("nodes mapped:", JSON.stringify(Object.fromEntries(nodeToKey)), Object.keys(judged).length ? `judged: ${JSON.stringify(judged)}` : "");
  if (mergedOf.size) console.log("merged boxes:", JSON.stringify(result.mapping.merged));
  if (asReport) {
    console.log("edges (✓ same direction, ↔ reversed, ≈ only through a merged box, ✗ missing):");
    for (const d of edgeDetails) console.log(`  ${d.mark} ${d.key}${d.matched.length ? `\n      matched ${d.matched.join(" | ")}` : ""}\n      why: ${d.why}`);
    const unmatched = system.links.filter((l) => !mapAll(l.from).some((x) => mapAll(l.to).some((y) => keyPairs.has(`${x}>${y}`) || keyPairs.has(`${y}>${x}`))));
    if (unmatched.length) console.log("drawn arrows the authors did not draw:\n  " + unmatched.map((l) => `${l.from} → ${l.to} "${l.label}" (= ${mapAll(l.from).join("/") || "?"} → ${mapAll(l.to).join("/") || "?"})`).join("\n  "));
  } else {
    console.log("edges:\n  " + edgeReport.join("\n  "));
  }
  console.log("sequence:\n  pred " + predSteps.join(" | ") + "\n  key  " + keySteps.join(" | "));
  if (asReport && groundedItems.length) console.log("grounded:\n  " + groundedItems.map((g) => `${g.what}: ${g.how}`).join("\n  "));
  if (ungrounded.length) console.log("UNGROUNDED:\n  " + ungrounded.map((u) => `${u.what}: ${u.reason}`).join("\n  "));
}
