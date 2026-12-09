// The independent grounding check: every statement the picture makes is backed again here from the
// runtime facts the read exported, never from MoleCode's own `evidence` field. Each statement needs the
// fact that backs that very statement: an arrow to a store needs the source's use of that kind of store, an
// arrow in from a person or an outside system needs the matching kind of entry point on its target,
// an arrow out to an outside system needs a call to that vendor, a label's action must fit the routes
// it lands on, and a zone needs a deployment or process fact.

export interface Facts {
  calls: Array<{ file: string; servedBy?: string; via: string; service?: string; host?: string }>;
  hostLinks: Array<{ from: string; to: string }>;
  units: Array<{ id: string; kind: string; hostName?: string; references?: string[] }>;
  /** For every deploy unit, the processes it runs in. */
  processes?: Record<string, string[]>;
  unitOfFile: Record<string, string>;
  messages: Array<{ file: string; role: string; topic: string }>;
  stores: Array<{ file: string; kind: string; name?: string }>;
  endpoints: Array<{ file: string; method: string; path: string }>;
  workers: Array<{ file: string; kind: string }>;
  resources: Array<{ id: string; name: string; kind: string; usedBy: string[] }>;
  /** File -> the outside systems it talks to, found from its imports. */
  outsideSystems?: Record<string, string[]>;
}
export interface GroundingPrediction {
  layers: Array<{ id: string; name: string; zoneId?: string; files: string[] }>;
  system: {
    nodes: Array<{ id: string; kind: string; name: string; zoneId?: string; modules?: string[] }>;
    zones: Array<{ id: string; name: string; parentId?: string }>;
    links: Array<{ from: string; to: string; label: string }>;
    centralFlow?: { steps: Array<{ from: string; to: string; label: string; modules: string[] }> };
  } | null;
  facts?: Facts;
}
export interface Ungrounded {
  what: string;
  reason: string;
}
type Verdict = { ok: true; how: string } | { ok: false; reason: string };

const squash = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const tokens = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
// Words that name no vendor or product on their own.
const GENERIC = new Set([
  "the", "and", "api", "apis", "app", "apps", "service", "services", "server", "servers", "client", "clients", "web", "http", "https",
  "com", "org", "net", "www", "cloud", "outside", "external", "system", "systems", "site", "sites", "calls", "requests", "container",
  "containers", "deployment", "stack", "process", "processes", "host", "hosted", "local", "shared", "platform", "cluster"
]);
const vendorTokens = (text: string) => [...new Set([...tokens(text), ...text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3)])].filter((w) => !GENERIC.has(w));

// Store families: what kind of store a name or a fact is about.
const FAMILY_WORDS: Record<string, RegExp> = {
  sql: /\b(?:postgres\w*|pg|sql|mysql|mariadb|sqlite|mssql|relational|tables?|databases?|db|dbs|\w+db)\b/,
  cache: /\b(?:redis|valkey|memcached?|garnet|cache|caches|caching)\b/,
  queue: /\b(?:kafka|rabbitmq|rabbit|queues?|bus|broker|topics?|eventhubs?|event hubs?|sqs|sns|nats|pubsub|streams?|events?|messages?|messaging)\b/,
  document: /\b(?:mongo\w*|cosmos|documents?|dynamo\w*|couch\w*|firestore|collections?)\b/,
  blob: /\b(?:blobs?|buckets?|s3|files?|storage|disk|media|objects?|uploads?|volumes?|photos?|videos?|images?)\b/
};
export function familiesOf(text: string): Set<string> {
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return new Set(Object.entries(FAMILY_WORDS).filter(([, re]) => re.test(lower)).map(([f]) => f));
}
// A fact's family. `database` alone (GetDatabase) is said by Redis and Cosmos clients too.
function familiesOfFactKind(kind: string): Set<string> {
  if (kind === "database") return new Set(["sql", "document", "cache"]);
  return familiesOf(kind.replace(/-/g, " "));
}
const OUTSIDE_FAMILY: Record<string, string> = {
  "sql-database": "sql",
  "redis-cache": "cache",
  "service-bus": "queue",
  "azure-eventhub": "queue",
  "cosmos-nosql": "document",
  "blob-storage": "blob",
  filesystem: "blob"
};
// The words an outside-system kind found from imports is known by.
const OUTSIDE_VENDOR_WORDS: Record<string, string[]> = {
  "ai-provider": ["openai", "model", "models", "llm", "gpt", "anthropic", "claude", "ollama", "foundry", "gemini", "copilot", "mistral", "inference"],
  github: ["github"],
  "azure-devops": ["azure", "devops", "ado"],
  "git-vcs": ["git"],
  "key-vault": ["vault", "secret", "secrets", "keyvault"],
  kusto: ["kusto", "explorer", "adx"],
  "service-bus": ["service", "bus", "servicebus"],
  "azure-eventhub": ["eventhub", "eventhubs", "event", "hub"],
  "blob-storage": ["blob", "storage"],
  "cosmos-nosql": ["cosmos"],
  "redis-cache": ["redis"],
  "sql-database": ["sql", "database"]
};
const GENERIC_OUTSIDE = new Set(["http-api", "filesystem"]);

const WRITE_WORDS = /\b(?:writes?|saves?|saving|stores?|inserts?|creates?|creating|uploads?|uploading|submits?|posts?|places?|placing|adds?|updates?|edits?|deletes?|deleting|removes?|charges?|pays?|puts?|patch(?:es)?)\b/i;
const DELETE_WORDS = /\b(?:deletes?|deleting|removes?|removing)\b/i;
const READ_WORDS = /\b(?:reads?|loads?|fetch(?:es)?|gets?|lists?|brows(?:es|ing)?|views?|quer(?:y|ies)|looks?|search(?:es)?|shows?|opens?|downloads?)\b/i;
const PUBLISH_WORDS = /\b(?:publish(?:es)?|emits?|sends?|produces?)\b/i;
const CONSUME_WORDS = /\b(?:consumes?|receives?|subscribes?|listens?)\b/i;
const CALLBACK_PATH = /hook|callback|notif|event|ingest|receive|inbound|oauth|redirect|signin|webmention/i;
const CLIENT_LIKE = /\b(?:client|clients|app|apps|browser|mobile|cli|sdk|frontend|user|users|tool|tools)\b/i;

/** `backed`, when given, collects every statement that held and the fact that held it. */
export function findUngrounded(pred: GroundingPrediction, backed?: Array<{ what: string; how: string }>): Ungrounded[] {
  const system = pred.system ?? { nodes: [], zones: [], links: [] };
  const facts = pred.facts;
  const out: Ungrounded[] = [];
  if (!facts) out.push({ what: "the read", reason: "it exported no runtime facts: rerun it with the current run-read" });
  for (const l of pred.layers) if (l.files.length === 0) out.push({ what: `layer ${l.name}`, reason: "holds no code" });
  for (const n of system.nodes) {
    if (!system.links.some((l) => l.from === n.id || l.to === n.id)) out.push({ what: `${n.kind} ${n.name}`, reason: "reached by no arrow" });
  }
  if (!facts) return out;

  const layerOf = (id: string) => pred.layers.find((l) => l.id === id);
  const nodeOf = (id: string) => system.nodes.find((n) => n.id === id);
  const kindOf = (id: string) => (layerOf(id) ? "layer" : nodeOf(id)?.kind ?? "unknown");
  const nameOf = (id: string) => layerOf(id)?.name ?? nodeOf(id)?.name ?? id;
  const filesOf = (id: string) => new Set(layerOf(id)?.files ?? nodeOf(id)?.modules ?? []);
  const unitsOf = (files: Set<string>) => new Set([...files].map((f) => facts.unitOfFile[f]).filter((u): u is string => u !== undefined));
  // The processes the files run in: their own unit, or the services that include a library.
  const processesOf = (files: Set<string>) => new Set([...unitsOf(files)].flatMap((u) => [u, ...(facts.processes?.[u] ?? [])]));
  // An app host names a process its own way (`basket-api` for src/Basket.API): whole names, ignoring
  // case and separators, by the unit's folder or its host name.
  const processNames = (process: string) => {
    const unit = facts.units.find((x) => x.id === process);
    return [process, process.split("/").pop() ?? process, unit?.hostName ?? ""].filter(Boolean).map(squash);
  };
  const namesOf = (files: Set<string>) => new Set([...processesOf(files)].flatMap(processNames));
  const usedByAny = (names: Set<string>, usedBy: readonly string[]) => usedBy.some((u) => names.has(squash(u)) || names.has(squash(u.split("/").pop() ?? u)));
  const STORE_RESOURCE = /storage|database|container|cache|queue|blob|table|bucket|kafka|redis|postgres|sql|mongo/i;

  // The store families a set of files uses, each with the fact that says so.
  function storeUse(files: Set<string>): Map<string, string> {
    const use = new Map<string, string>();
    const add = (fams: Set<string>, why: string) => fams.forEach((f) => use.has(f) || use.set(f, why));
    for (const s of facts!.stores) if (files.has(s.file)) add(familiesOfFactKind(`${s.kind} ${s.name ?? ""}`.trim()), `${s.kind} client in ${s.file}`);
    for (const f of files) for (const k of facts!.outsideSystems?.[f] ?? []) if (OUTSIDE_FAMILY[k]) add(new Set([OUTSIDE_FAMILY[k]!]), `${k} import in ${f}`);
    for (const m of facts!.messages) if (files.has(m.file)) add(new Set(["queue"]), `${m.role} ${m.topic} in ${m.file}`);
    const names = namesOf(files);
    for (const r of facts!.resources) {
      if (STORE_RESOURCE.test(`${r.kind} ${r.name}`) && usedByAny(names, r.usedBy)) add(familiesOfFactKind(`${r.kind} ${r.name}`), `deployment gives it ${r.name} (${r.kind})`);
    }
    return use;
  }
  const describeUse = (use: Map<string, string>) => (use.size === 0 ? "no store" : [...use.keys()].join(", "));

  function storeCheck(layerId: string, storeId: string, inbound: boolean): Verdict {
    const node = nodeOf(storeId)!;
    const fams = familiesOf(node.name);
    const use = storeUse(filesOf(layerId));
    if (fams.size === 0) {
      // A name that tells no kind of store: the read must point at files of this layer that use one.
      const mods = new Set(node.modules ?? []);
      const hit = facts!.stores.find((s) => mods.has(s.file) && filesOf(layerId).has(s.file));
      return hit ? { ok: true, how: `${hit.kind} client in ${hit.file}` } : { ok: false, reason: `"${node.name}" names no kind of store and none of its files is a store client of ${nameOf(layerId)}` };
    }
    if (inbound && fams.has("queue") && fams.size === 1) {
      const consumes = facts!.messages.find((m) => filesOf(layerId).has(m.file) && m.role === "consumes");
      const client = [...use.entries()].find(([f]) => f === "queue");
      if (consumes) return { ok: true, how: `consumes ${consumes.topic}` };
      if (client) return { ok: true, how: client[1] };
      return { ok: false, reason: `${nameOf(layerId)} consumes nothing from a queue` };
    }
    const match = [...fams].find((f) => use.has(f));
    if (match) return { ok: true, how: use.get(match)! };
    return { ok: false, reason: `"${node.name}" is a ${[...fams].join("/")} store, but ${nameOf(layerId)} uses ${describeUse(use)}` };
  }

  function outboundCheck(layerId: string, externalId: string): Verdict {
    const node = nodeOf(externalId)!;
    const F = filesOf(layerId);
    const want = new Set(vendorTokens(node.name));
    const wantFams = familiesOf(node.name);
    const seen: string[] = [];
    for (const c of facts!.calls) {
      if (!F.has(c.file) || c.servedBy || !c.host) continue;
      seen.push(c.host);
      if (vendorTokens(c.host.replace(/\./g, " ")).some((w) => want.has(w))) return { ok: true, how: `calls ${c.host} from ${c.file}` };
    }
    for (const f of F) {
      for (const k of facts!.outsideSystems?.[f] ?? []) {
        if (GENERIC_OUTSIDE.has(k)) continue;
        seen.push(k);
        if ((OUTSIDE_VENDOR_WORDS[k] ?? [k]).some((w) => want.has(w)) || (OUTSIDE_FAMILY[k] && wantFams.has(OUTSIDE_FAMILY[k]!))) return { ok: true, how: `${k} import in ${f}` };
      }
    }
    const names = namesOf(F);
    for (const r of facts!.resources) {
      if (!usedByAny(names, r.usedBy)) continue;
      seen.push(r.name);
      if (vendorTokens(r.name).some((w) => want.has(w))) return { ok: true, how: `deployment gives it ${r.name}` };
    }
    // The libraries in this repository a part's own projects build on: one named after the vendor
    // ("DurableTask", "EventBusRabbitMQ") brings that vendor into the part.
    for (const f of F) {
      const unit = facts!.units.find((u) => u.id === facts!.unitOfFile[f]);
      for (const ref of unit?.references ?? []) {
        const lib = ref.split("/").pop() ?? ref;
        seen.push(lib);
        if (vendorTokens(lib.replace(/[._-]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2")).some((w) => want.has(w))) return { ok: true, how: `builds on ${lib}` };
      }
    }
    // A vendor the code reaches by a plain web call (a URL from settings): the read must name the call
    // site, and that file must call nothing more specific.
    const mods = new Set(node.modules ?? []);
    const site = [...F].find(
      (f) =>
        mods.has(f) &&
        (facts!.outsideSystems?.[f] ?? []).includes("http-api") &&
        !(facts!.outsideSystems?.[f] ?? []).some((k) => !GENERIC_OUTSIDE.has(k)) &&
        !facts!.calls.some((c) => c.file === f && !c.servedBy && c.host)
    );
    if (site) return { ok: true, how: `plain web call in ${site}, which the read names` };
    return {
      ok: false,
      reason: seen.length === 0 ? `${nameOf(layerId)} makes no outside call` : `${nameOf(layerId)} calls ${[...new Set(seen)].join(", ")}; none is "${node.name}"`
    };
  }

  // The routes a caller lands on, to check the label's action against their HTTP verbs.
  function actionCheck(label: string, routes: Array<{ method: string; path: string }>, target: string): Verdict | null {
    if (routes.length === 0) return null;
    const methods = new Set(routes.map((r) => r.method.toUpperCase().replace(/^HTTPMETHODS\./, "")));
    if (methods.has("ANY") || methods.has("ALL")) return null;
    const writes = WRITE_WORDS.test(label);
    const reads = READ_WORDS.test(label);
    if (DELETE_WORDS.test(label) && !methods.has("DELETE")) return { ok: false, reason: `label "${label}" deletes, but ${target} serves only ${[...methods].join("/")}` };
    if (writes && !reads && !["POST", "PUT", "PATCH", "DELETE"].some((m) => methods.has(m))) return { ok: false, reason: `label "${label}" writes, but ${target} serves only ${[...methods].join("/")}` };
    if (reads && !writes && !methods.has("GET")) return { ok: false, reason: `label "${label}" reads, but ${target} serves only ${[...methods].join("/")}` };
    return null;
  }

  function inboundCheck(callerId: string, layerId: string, label: string): Verdict {
    const T = filesOf(layerId);
    const routes = facts!.endpoints.filter((e) => T.has(e.file));
    const caller = nodeOf(callerId)!;
    const action = actionCheck(label, routes, nameOf(layerId));
    if (action) return action;
    if (caller.kind === "actor" || CLIENT_LIKE.test(caller.name)) {
      if (routes.length > 0) return { ok: true, how: `${routes.length} web routes in ${nameOf(layerId)}` };
      const unit = [...unitsOf(T)].map((u) => facts!.units.find((x) => x.id === u)).find((u) => u && ["ui", "web", "cli"].includes(u.kind));
      return unit ? { ok: true, how: `${unit.kind} entry ${unit.id || "(root)"}` } : { ok: false, reason: `${nameOf(layerId)} has no web route, screen or command a ${caller.kind === "actor" ? "person" : "client"} could use` };
    }
    const hook = routes.find((r) => CALLBACK_PATH.test(r.path));
    if (hook) return { ok: true, how: `callback route ${hook.method} ${hook.path}` };
    if (familiesOf(caller.name).has("queue")) {
      const consumes = facts!.messages.find((m) => T.has(m.file) && m.role === "consumes");
      if (consumes) return { ok: true, how: `consumes ${consumes.topic}` };
    }
    return { ok: false, reason: `${nameOf(layerId)} has no webhook or callback route for "${caller.name}" to call` };
  }

  function layerCheck(from: string, to: string, label: string): Verdict {
    const F = filesOf(from);
    const T = filesOf(to);
    const served = facts!.calls.filter((c) => F.has(c.file) && c.servedBy !== undefined && T.has(c.servedBy));
    if (served.length > 0) {
      const files = new Set(served.filter((c) => c.via === "http").map((c) => c.servedBy!));
      const action = actionCheck(label, facts!.endpoints.filter((e) => files.has(e.file)), nameOf(to));
      return action ?? { ok: true, how: `${served[0]!.via} call to ${served[0]!.servedBy}` };
    }
    const pt = processesOf(T);
    // A typed or generated client of a service that runs the other end's code.
    const client = facts!.calls.find((c) => F.has(c.file) && !c.servedBy && c.service !== undefined && pt.has(c.service));
    if (client) return actionCheck(label, facts!.endpoints.filter((e) => T.has(e.file)), nameOf(to)) ?? { ok: true, how: `client of ${client.service}` };
    const pf = processesOf(F);
    if (facts!.hostLinks.some((h) => pf.has(h.from) && pt.has(h.to))) return { ok: true, how: "host wiring" };
    // The app host gives the caller a reference to the other end's process (`WithReference`, `depends_on`).
    const nt = namesOf(T);
    const nf = namesOf(F);
    const ref = facts!.resources.find((r) => nt.has(squash(r.name)) && usedByAny(nf, r.usedBy));
    if (ref) return { ok: true, how: `deployment references ${ref.name}` };
    const published = new Set(facts!.messages.filter((m) => F.has(m.file) && m.role === "publishes").map((m) => m.topic));
    const consumed = facts!.messages.find((m) => T.has(m.file) && m.role === "consumes" && published.has(m.topic));
    if (consumed) return { ok: true, how: `message ${consumed.topic}` };
    return { ok: false, reason: `no call, client, host reference or shared message from ${nameOf(from)} to ${nameOf(to)}` };
  }

  function queueAction(from: string, to: string, label: string): Verdict | null {
    const storeId = kindOf(to) === "store" ? to : from;
    if (!familiesOf(nodeOf(storeId)!.name).has("queue")) return null;
    if (kindOf(to) === "store") {
      const roles = new Set(facts!.messages.filter((m) => filesOf(from).has(m.file)).map((m) => m.role));
      if (CONSUME_WORDS.test(label) && !PUBLISH_WORDS.test(label) && roles.size > 0 && !roles.has("consumes")) return { ok: false, reason: `label "${label}" consumes, but ${nameOf(from)} only publishes` };
      if (PUBLISH_WORDS.test(label) && !CONSUME_WORDS.test(label) && roles.size > 0 && !roles.has("publishes")) return { ok: false, reason: `label "${label}" publishes, but ${nameOf(from)} only consumes` };
    }
    return null;
  }

  function check(from: string, to: string, label: string): Verdict {
    const kf = kindOf(from);
    const kt = kindOf(to);
    if (kf === "layer" && kt === "layer") return layerCheck(from, to, label);
    if (kf === "layer" && kt === "store") return queueAction(from, to, label) ?? storeCheck(from, to, false);
    if (kf === "store" && kt === "layer") return queueAction(from, to, label) ?? storeCheck(to, from, true);
    if (kf === "layer" && kt === "external") return outboundCheck(from, to);
    if ((kf === "actor" || kf === "external") && kt === "layer") return inboundCheck(from, to, label);
    return { ok: false, reason: `no runtime fact can back an arrow from a ${kf} to a ${kt}` };
  }

  for (const l of system.links) {
    const v = check(l.from, l.to, l.label);
    if (!v.ok) out.push({ what: `arrow ${l.from} → ${l.to} ("${l.label}")`, reason: v.reason });
    else backed?.push({ what: `arrow ${l.from} → ${l.to} ("${l.label}")`, how: v.how });
  }
  for (const s of system.centralFlow?.steps ?? []) {
    if (s.from === s.to) {
      if (s.modules.length === 0) out.push({ what: `step ${s.from} → ${s.to} ("${s.label}")`, reason: "an inside step that names no code" });
      continue;
    }
    const v = check(s.from, s.to, s.label);
    if (!v.ok) out.push({ what: `step ${s.from} → ${s.to} ("${s.label}")`, reason: v.reason });
    else backed?.push({ what: `step ${s.from} → ${s.to} ("${s.label}")`, how: v.how });
  }

  // Zones: a frame stands for a deployment or process boundary the facts know.
  const deployedNames = new Set([...facts.resources.map((r) => squash(r.name)), ...facts.units.map((u) => squash(u.hostName ?? "")).filter(Boolean)]);
  const deployedNameList = [...facts.resources.map((r) => r.name), ...facts.units.map((u) => u.hostName ?? "")].filter(Boolean);
  // A word most deployed names share (the product's own prefix, "immich-") tells no unit apart.
  const tokenCount = new Map<string, number>();
  for (const n of deployedNameList) for (const w of new Set(vendorTokens(n))) tokenCount.set(w, (tokenCount.get(w) ?? 0) + 1);
  const deployedTokens = new Set([...tokenCount].filter(([, c]) => deployedNameList.length < 3 || c <= deployedNameList.length / 2).map(([w]) => w));
  const subtree = (id: string): string[] => [id, ...system.zones.filter((z) => z.parentId === id).flatMap((z) => subtree(z.id))];
  for (const z of system.zones) {
    const ids = new Set(subtree(z.id));
    const layers = pred.layers.filter((l) => l.zoneId && ids.has(l.zoneId));
    const nodes = system.nodes.filter((n) => n.zoneId && ids.has(n.zoneId));
    const whatText = `zone ${z.name}`;
    if (layers.length === 0 && nodes.length === 0) {
      out.push({ what: whatText, reason: "frames nothing" });
      continue;
    }
    for (const n of nodes) {
      if (n.kind !== "store") continue;
      const fams = familiesOf(n.name);
      const deployed = facts.resources.find((r) => STORE_RESOURCE.test(`${r.kind} ${r.name}`) && [...familiesOfFactKind(`${r.kind} ${r.name}`)].some((f) => fams.has(f)));
      if (!deployed) out.push({ what: whatText, reason: `it holds store ${n.name}, but no deployment fact deploys such a store` });
    }
    if (layers.length === 0) continue;
    const byName = vendorTokens(z.name).find((w) => deployedTokens.has(w));
    const processSets = layers.map((l) => processesOf(new Set(l.files)));
    const common = [...(processSets[0] ?? [])].filter((p) => processSets.every((s) => s.has(p)));
    const undeployed = layers.filter((l) => ![...processesOf(new Set(l.files))].some((p) => processNames(p).some((n) => deployedNames.has(n))));
    if (byName || common.length > 0 || undeployed.length === 0) {
      backed?.push({ what: whatText, how: byName ? `named for deployed ${byName}` : common.length > 0 ? `one process: ${common[0] || "(root)"}` : "every part is deployed by a manifest" });
      continue;
    }
    out.push({
      what: whatText,
      reason: `its name matches no deployed unit, its parts run in ${new Set(processSets.flatMap((s) => [...s])).size} processes, and ${undeployed.map((l) => l.name).join(", ")} ${undeployed.length === 1 ? "is" : "are"} deployed by no manifest`
    });
  }
  return out;
}
