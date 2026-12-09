// Draws a system picture in one neutral style, so a judge compares what two pictures say and not
// how each tool styles it: the authors' answer key and MoleCode's prediction become the same kind
// of mermaid flowchart (actors as rounded boxes, stores as cylinders, outside services as
// hexagons, parts as boxes, boundaries as frames, a label on every arrow), rendered to PNG.
//
//   node eval/system-picture/run.mjs eval/system-picture/neutral.mts key <key.json> <out.png>
//   node eval/system-picture/run.mjs eval/system-picture/neutral.mts prediction <prediction.json> <out.png>
import fs from "node:fs";
import { chromium } from "@playwright/test";

interface Box {
  id: string;
  name: string;
  kind: "actor" | "part" | "store" | "external";
  zone?: string;
}
interface Zone {
  id: string;
  name: string;
  parent?: string;
}
interface Arrow {
  from: string;
  to: string;
  label: string;
}

const [which, input, out] = process.argv.slice(2);
if (!which || !input || !out) {
  console.error("usage: neutral <key|prediction> <file.json> <out.png>");
  process.exit(2);
}
const data = JSON.parse(fs.readFileSync(input, "utf8"));

function fromKey(k: {
  actors: Array<{ id: string; name: string }>;
  components: Array<{ id: string; name: string }>;
  stores: Array<{ id: string; name: string }>;
  externals: Array<{ id: string; name: string }>;
  zones: Array<{ id: string; name: string; members: string[]; parentId?: string }>;
  edges: Array<{ from: string; to: string; label: string }>;
}): { boxes: Box[]; zones: Zone[]; arrows: Arrow[] } {
  const zoneOf = new Map<string, string>();
  for (const z of k.zones) for (const m of z.members) zoneOf.set(m, z.id);
  const box = (kind: Box["kind"]) => (b: { id: string; name: string }): Box => ({ id: b.id, name: b.name, kind, zone: zoneOf.get(b.id) });
  return {
    boxes: [...k.actors.map(box("actor")), ...k.components.map(box("part")), ...k.stores.map(box("store")), ...k.externals.map(box("external"))],
    zones: k.zones.map((z) => ({ id: z.id, name: z.name, parent: z.parentId })),
    arrows: k.edges.map((e) => ({ from: e.from, to: e.to, label: e.label }))
  };
}

function fromPrediction(p: {
  layers: Array<{ id: string; name: string; zoneId?: string }>;
  system: {
    nodes: Array<{ id: string; kind: "actor" | "store" | "external"; name: string; zoneId?: string }>;
    zones: Array<{ id: string; name: string; parentId?: string }>;
    links: Array<{ from: string; to: string; label: string }>;
  } | null;
}): { boxes: Box[]; zones: Zone[]; arrows: Arrow[] } {
  const s = p.system ?? { nodes: [], zones: [], links: [] };
  const linked = new Set(s.links.flatMap((l) => [l.from, l.to]));
  return {
    // Only what the picture shows on its runtime path (layers no arrow reaches sit apart on the map).
    boxes: [
      ...p.layers.filter((l) => linked.has(l.id) || s.links.length === 0).map((l): Box => ({ id: l.id, name: l.name, kind: "part", zone: l.zoneId })),
      ...s.nodes.map((n): Box => ({ id: n.id, name: n.name, kind: n.kind, zone: n.zoneId }))
    ],
    zones: s.zones.map((z) => ({ id: z.id, name: z.name, parent: z.parentId })),
    arrows: s.links.map((l) => ({ from: l.from, to: l.to, label: l.label }))
  };
}

const picture = which === "key" ? fromKey(data) : fromPrediction(data);
const safe = (id: string) => `n_${id.replace(/[^A-Za-z0-9_]/g, "_")}`;
const text = (t: string) => t.replace(/"/g, "'");
const shape = (b: Box) => {
  const n = text(b.name);
  return b.kind === "actor" ? `${safe(b.id)}(["${n}"])` : b.kind === "store" ? `${safe(b.id)}[("${n}")]` : b.kind === "external" ? `${safe(b.id)}{{"${n}"}}` : `${safe(b.id)}["${n}"]`;
};
const lines = ["flowchart TB"];
const zoneIds = new Set(picture.zones.map((z) => z.id));
const emitZone = (z: Zone, depth: number) => {
  lines.push(`${"  ".repeat(depth)}subgraph ${safe(`z_${z.id}`)}["${text(z.name)}"]`);
  for (const b of picture.boxes.filter((x) => x.zone === z.id)) lines.push(`${"  ".repeat(depth + 1)}${shape(b)}`);
  for (const child of picture.zones.filter((c) => c.parent === z.id)) emitZone(child, depth + 1);
  lines.push(`${"  ".repeat(depth)}end`);
};
for (const z of picture.zones.filter((z) => !z.parent || !zoneIds.has(z.parent))) emitZone(z, 1);
for (const b of picture.boxes.filter((x) => !x.zone || !zoneIds.has(x.zone))) lines.push(`  ${shape(b)}`);
const known = new Set(picture.boxes.map((b) => b.id));
for (const a of picture.arrows) if (known.has(a.from) && known.has(a.to)) lines.push(`  ${safe(a.from)} -->|"${text(a.label)}"| ${safe(a.to)}`);
const source = lines.join("\n");
fs.writeFileSync(`${out}.mmd`, source);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1200 } });
const html = `<html><body style="background:#fff;margin:0"><pre class="mermaid">${source.replace(/</g, "&lt;")}</pre><script type="module">import m from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs"; m.initialize({ startOnLoad: false, theme: "neutral", flowchart: { htmlLabels: true } }); await m.run(); document.body.dataset.done = "1";</script></body></html>`;
fs.writeFileSync(`${out}.html`, html);
await page.goto(`file:///${out.replace(/\\/g, "/")}.html`);
await page.waitForSelector("body[data-done='1'] svg", { timeout: 60_000 });
await (await page.$("svg"))!.screenshot({ path: out });
await browser.close();
fs.rmSync(`${out}.html`, { force: true });
console.error(`[neutral] ${out}: ${picture.boxes.length} boxes, ${picture.zones.length} zones, ${picture.arrows.length} arrows`);
