import path from "node:path";
import type { LanguageCode } from "../i18n/index.js";
import { sameWordFamily, splitWords } from "./architecture-model.js";
import type { DesignDocSection } from "./design-docs.js";
import { processesOf, type DeployUnit, type RuntimeFacts } from "./runtime-facts.js";
import { collapseWhitespace, fitLabel, fitSentences, tidyLabel } from "./text-fit.js";
import type { SystemFlow, SystemLink, SystemNode, SystemPicture, SystemZone } from "./types.js";

/**
 * The system picture: the running system around the top-level layers, the way its authors draw it
 * in a design doc. The layers are its components; around them are the actors that start work, the
 * stores where data is kept and the outside services they call, the zones they run in, and labelled
 * arrows for what flows between them. Every arrow and every step is backed by something in the code.
 */

// ---------------------------------------------------------------------------------------------
// Runtime evidence, said per unit of the architecture operation
// ---------------------------------------------------------------------------------------------

/** What the runtime facts say about one unit of the architecture operation. */
export interface UnitRuntime {
  /** The processes it runs in ("web (Shop.Api)"). */
  runsIn?: string[];
  /** Routes it serves ("POST /stores/{storeId}/orders, callers must sign in"). */
  serves?: string[];
  /** What it calls at run time ("POST /responses on unit X", "the payments service"). */
  calls?: string[];
  messages?: string[];
  /** Where it keeps data ("cosmos container orders"). */
  stores?: string[];
  /** Work it runs in the background ("background: ShipmentScheduler"). */
  background?: string[];
  /** Where trust is checked or carried ("checks callers", "gets tokens"). */
  trust?: string[];
}

/** What the runtime facts say about the whole system, for the prompt. */
export interface RuntimeOverview {
  /** The parts that run on their own: web apps, services, workers, UIs. */
  processes: Array<{ name: string; kind: string; container?: true; buildsOn?: string[] }>;
  /** Databases, queues, models and templates an app host, compose file or template declares. */
  resources: Array<{ name: string; kind: string; inside?: string; usedBy?: string[] }>;
  /** The app hosts that declare these processes and resources ("Shop.AppHost (Aspire app host)"). */
  appHosts?: string[];
  /** Which process the app host wires to which. */
  hostWiring: Array<{ from: string; to: string }>;
  /** Unit-to-unit calls at run time: over HTTP, gRPC, a generated client, or a message topic. */
  unitLinks: Array<{ from: string; to: string; via: string; what: string }>;
  /** Outside hosts the code calls. */
  outsideHosts: Array<{ host: string; from: string[] }>;
  /** Routes no code in this repository calls: something outside does. */
  calledFromOutside: Array<{ unit: string; routes: string[] }>;
}

const MAX_PER_UNIT_LIST = 6;
const MAX_UNIT_LINKS = 80;
const MAX_HOSTS = 12;

const STORE_KINDS = /database|container|blob|queue|cache|storage|table|bucket|collection|topic|scheduler/i;

function processName(u: DeployUnit): string {
  return u.hostName && u.hostName !== u.name ? `${u.hostName} (${u.name})` : u.name;
}

function push(list: string[] | undefined, value: string): string[] {
  const out = list ?? [];
  if (!out.includes(value) && out.length < MAX_PER_UNIT_LIST) out.push(value);
  return out;
}

/** The runtime facts said in terms of the operation's units (one file, or a group of files). */
export function summarizeRuntime(
  facts: RuntimeFacts | undefined,
  unitFiles: ReadonlyMap<string, readonly string[]>
): { perUnit: Map<string, UnitRuntime>; overview: RuntimeOverview | undefined } {
  const perUnit = new Map<string, UnitRuntime>();
  if (!facts) return { perUnit, overview: undefined };
  const unitOf = new Map<string, string>();
  for (const [id, files] of unitFiles) for (const f of files) unitOf.set(f, id);
  const get = (file: string): UnitRuntime | undefined => {
    const id = unitOf.get(file);
    if (!id) return undefined;
    const r = perUnit.get(id) ?? {};
    perUnit.set(id, r);
    return r;
  };
  const unitById = new Map(facts.units.map((u) => [u.id, u]));
  const included = processesOf(facts);
  for (const [file, deployId] of facts.unitOfFile) {
    const procs = (included.get(deployId) ?? []).map((p) => unitById.get(p)).filter((u): u is DeployUnit => Boolean(u));
    if (procs.length === 0 || !unitOf.has(file)) continue;
    const r = get(file)!;
    for (const p of procs.slice(0, 3)) r.runsIn = push(r.runsIn, `${processName(p)}: ${p.kind}`);
  }
  const calledRoutes = new Set(facts.calls.filter((c) => c.path && c.servedBy).map((c) => `${c.servedBy}|${c.path}`));
  const calledServices = new Set(facts.calls.filter((c) => c.service !== undefined && c.via === "client").map((c) => c.service!));
  const outside = new Map<string, string[]>();
  for (const e of facts.endpoints) {
    const r = get(e.file);
    if (!r) continue;
    const auth = e.auth === "required" ? ", callers must sign in" : e.auth === "anonymous" ? ", open to anyone" : "";
    r.serves = push(r.serves, `${e.method} ${e.path}${auth}`);
    const deploy = facts.unitOfFile.get(e.file);
    if (!calledRoutes.has(`${e.file}|${e.path}`) && !(deploy !== undefined && calledServices.has(deploy))) {
      const unit = unitOf.get(e.file)!;
      outside.set(unit, push(outside.get(unit), `${e.method} ${e.path}`));
    }
  }
  // Unit-to-unit links: a call to a route, a gRPC service or a generated client, or a shared topic.
  const links = new Map<string, { from: string; to: string; via: string; what: string }>();
  const addLink = (from: string | undefined, to: string | undefined, via: string, what: string) => {
    if (!from || !to || from === to) return;
    const key = `${from}|${to}|${via}|${what}`;
    if (!links.has(key)) links.set(key, { from, to, via, what });
  };
  const servingUnits = (deployId: string): string[] => {
    const serving = new Set(facts.endpoints.filter((e) => facts.unitOfFile.get(e.file) === deployId).map((e) => unitOf.get(e.file)).filter((u): u is string => Boolean(u)));
    if (serving.size > 0) return Array.from(serving).slice(0, 2);
    const any = Array.from(facts.unitOfFile.entries()).find(([f, d]) => d === deployId && unitOf.has(f));
    return any ? [unitOf.get(any[0])!] : [];
  };
  const hosts = new Map<string, Set<string>>();
  for (const c of facts.calls) {
    const r = get(c.file);
    const from = unitOf.get(c.file);
    if (c.host) {
      if (r) r.calls = push(r.calls, `the outside host ${c.host}`);
      if (from) hosts.set(c.host, (hosts.get(c.host) ?? new Set()).add(from));
      continue;
    }
    if (c.via === "client" && c.service !== undefined) {
      const service = unitById.get(c.service);
      const label = service ? processName(service) : c.service;
      if (r) r.calls = push(r.calls, `the ${label} service through its client ${c.path ?? ""}`.trim());
      for (const to of servingUnits(c.service)) addLink(from, to, "client", `client of ${label}`);
      continue;
    }
    const to = c.servedBy ? unitOf.get(c.servedBy) : undefined;
    const what = c.via === "grpc" ? `gRPC ${c.path}` : `${c.method ?? ""} ${c.path ?? ""}`.trim();
    if (r) r.calls = push(r.calls, to ? `${what} on unit ${to}` : what);
    addLink(from, to, c.via, what);
  }
  const topics = new Map<string, { pub: Set<string>; sub: Set<string> }>();
  for (const m of facts.messages) {
    const r = get(m.file);
    const unit = unitOf.get(m.file);
    if (r) r.messages = push(r.messages, `${m.role} ${m.topic}`);
    if (!unit) continue;
    const t = topics.get(m.topic) ?? { pub: new Set(), sub: new Set() };
    (m.role === "publishes" ? t.pub : t.sub).add(unit);
    topics.set(m.topic, t);
  }
  for (const [topic, t] of topics) for (const p of t.pub) for (const s of t.sub) addLink(p, s, "message", topic);
  // A store a package manifest declares (its dependencies) belongs to every part of that package: the
  // manifest itself is rarely in any unit, and the store is used by the package's code.
  const unitsOfDeploy = new Map<string, Set<string>>();
  for (const [file, unit] of unitOf) {
    const deployId = facts.unitOfFile.get(file);
    if (deployId !== undefined) unitsOfDeploy.set(deployId, (unitsOfDeploy.get(deployId) ?? new Set()).add(unit));
  }
  for (const s of facts.stores) {
    const label = s.name ? `${s.kind} ${s.name}` : s.kind;
    const deployId =
      path.posix.basename(s.file.replace(/\\/g, "/")) === "package.json"
        ? facts.unitOfFile.get(s.file) ?? facts.units.find((u) => u.manifest === s.file)?.id
        : undefined;
    const holders = deployId !== undefined ? Array.from(unitsOfDeploy.get(deployId) ?? []) : [];
    if (holders.length === 0) {
      const r = get(s.file);
      if (r) r.stores = push(r.stores, label);
      continue;
    }
    for (const unit of holders) {
      const r = perUnit.get(unit) ?? {};
      perUnit.set(unit, r);
      r.stores = push(r.stores, label);
    }
  }
  for (const w of facts.workers) {
    const r = get(w.file);
    if (r) r.background = push(r.background, `${w.kind}: ${w.name}`);
  }
  const trustWords: Record<string, string> = {
    "checks-callers": "checks who is calling",
    "gets-tokens": "gets tokens for its own calls",
    "adds-headers": "adds credentials to outgoing calls",
    "forwards-requests": "forwards requests to another service"
  };
  for (const a of facts.auth) {
    const r = get(a.file);
    if (r) r.trust = push(r.trust, trustWords[a.kind]!);
  }

  const runs = new Set(["web", "service", "worker", "ui", "cli", "function"]);
  const nameOf = (id: string) => {
    const u = unitById.get(id);
    return u ? processName(u) : id;
  };
  // A .NET project is an app host only when it is an Aspire one.
  const appHosts = facts.units.filter((u) => u.kind === "host").map((u) => (/\.[cf]sproj$/i.test(u.manifest) ? `${u.name} (Aspire app host)` : u.name));
  const overview: RuntimeOverview = {
    processes: facts.units
      .filter((u) => runs.has(u.kind))
      .map((u) => ({
        name: processName(u),
        kind: u.kind,
        ...(u.container ? { container: true as const } : {}),
        ...(u.references.length > 0 ? { buildsOn: u.references.map(nameOf).slice(0, 10) } : {})
      })),
    resources: facts.resources.slice(0, 30).map((r) => ({
      name: r.name,
      kind: r.kind,
      ...(r.parent ? { inside: facts.resources.find((p) => p.id === r.parent)?.name ?? r.parent } : {}),
      ...(r.usedBy.length > 0 ? { usedBy: r.usedBy.map(nameOf) } : {})
    })),
    ...(appHosts.length > 0 ? { appHosts } : {}),
    hostWiring: facts.hostLinks.map((l) => ({ from: nameOf(l.from), to: nameOf(l.to) })),
    unitLinks: Array.from(links.values()).slice(0, MAX_UNIT_LINKS),
    outsideHosts: Array.from(hosts.entries())
      .slice(0, MAX_HOSTS)
      .map(([host, from]) => ({ host, from: Array.from(from).slice(0, 4) })),
    calledFromOutside: Array.from(outside.entries())
      .slice(0, 24)
      .map(([unit, routes]) => ({ unit, routes }))
  };
  return { perUnit, overview };
}

// ---------------------------------------------------------------------------------------------
// What the model submits, and how it is checked
// ---------------------------------------------------------------------------------------------

/** The system picture as the model submits it: ids of top-level layers and units, before files are attached. */
export interface SystemDraft {
  actors: Array<{ id: string; name: string; purpose?: string }>;
  stores: Array<{ id: string; name: string; purpose?: string; units?: string[] }>;
  externals: Array<{ id: string; name: string; purpose?: string; units?: string[] }>;
  zones: Array<{ id: string; name: string; parentId?: string }>;
  /** Layer or node id -> zone id. */
  placement: Record<string, string>;
  links: Array<{ from: string; to: string; label: string; async?: boolean; evidence?: SystemLink["evidence"] }>;
  centralFlow?: { title: string; steps: Array<{ from: string; to: string; label: string; units?: string[] }> };
  docNotes?: string[];
}

/** What the system phase knows: the accepted top level and the evidence about each unit. */
export interface SystemContext {
  language: LanguageCode;
  repoName: string;
  projectPurpose?: string;
  /** The accepted top-level layers and the units each holds. */
  layers: Array<{ id: string; name: string; purpose: string; units: string[] }>;
  units: Array<{
    id: string;
    title: string;
    files: string[];
    uses: string[];
    entryKind?: string;
    externalSystems?: string[];
    runtime?: UnitRuntime;
    doc?: string;
    symbols?: string[];
    operations?: string[];
  }>;
  runtime?: RuntimeOverview;
  designDocs?: DesignDocSection[];
}

export const SYSTEM_LIMITS = {
  actors: 3,
  stores: 4,
  externals: 4,
  zones: 4,
  links: 16,
  flowSteps: [3, 16] as [number, number],
  nameLength: 40,
  labelLength: 48,
  stepLabelLength: 64,
  purposeLength: 180
} as const;

export interface SystemVerdict {
  approved: boolean;
  draft: SystemDraft | null;
  problems: string[];
  repairCounts: Record<string, number>;
  /** An accepted picture that is still missing something worth one more attempt (its central flow). */
  improve?: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? collapseWhitespace(v).trim() : "");
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "part"
  );
}

/** Words used anywhere in the evidence (code, runtime facts, docs), for the grounding floor of node names. */
function evidenceWords(ctx: SystemContext): WordSet {
  const text = [
    ctx.repoName,
    ctx.projectPurpose ?? "",
    ...ctx.units.flatMap((u) => [
      u.title,
      ...u.files,
      u.doc ?? "",
      ...(u.symbols ?? []),
      ...(u.operations ?? []),
      ...(u.externalSystems ?? []),
      u.entryKind ?? "",
      JSON.stringify(u.runtime ?? {})
    ]),
    JSON.stringify(ctx.runtime ?? {}),
    ...(ctx.designDocs ?? []).flatMap((d) => [d.heading, d.text])
  ].join(" ");
  return new WordSet(tokensOf(text));
}

/** Lower-case words of a text: each token whole ("postgresql", "shop.api" -> "shop", "api") and its identifier parts. */
function tokensOf(text: string): string[] {
  const out = new Set<string>();
  for (const token of text.split(/[^\p{L}\p{N}]+/u)) {
    if (token.length >= 2) out.add(token.toLowerCase());
    for (const w of splitWords(token)) out.add(w);
  }
  return Array.from(out);
}

/** Two words of one family, judged only on words long enough to carry meaning ("orders"/"order", not "and"/"android"). */
function related(a: string, b: string): boolean {
  return a === b || (Math.min(a.length, b.length) >= 4 && sameWordFamily(a, b));
}

class WordSet {
  private readonly words: Set<string>;

  constructor(words: Iterable<string>) {
    this.words = new Set(words);
  }

  has(word: string): boolean {
    if (this.words.has(word)) return true;
    if (word.length < 4) return false;
    for (const w of this.words) if (related(w, word)) return true;
    return false;
  }
}

/** Whether a name shares a meaningful word (four letters or more, when it has one) with the evidence. */
function groundedName(name: string, vocabulary: WordSet): boolean {
  const words = tokensOf(name);
  const meaningful = words.filter((w) => w.length >= 4);
  return (meaningful.length > 0 ? meaningful : words).some((w) => vocabulary.has(w));
}

/**
 * The product, protocol or code names a name or label claims, each as a group of words: what it gives in
 * parentheses ("Orders database (PostgreSQL)"), and words written as names (`PostgreSQL`, `gRPC`, `HTTP`).
 * In another language every Latin-script word is such a name, because the plain words are not English.
 */
function productClaims(text: string, english: boolean): string[][] {
  const groups: string[][] = [];
  for (const m of text.matchAll(/\(([^)]*)\)/g)) {
    const tokens = m[1]!
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 2 && /[A-Za-z]/.test(t))
      .map((t) => t.toLowerCase());
    if (tokens.length > 0) groups.push(tokens);
  }
  // A code or host name ("orders-db", "Shop.Api") is one claim: its long words carry it, not each fragment.
  for (const run of text.replace(/\([^)]*\)/g, " ").matchAll(/[A-Za-z][A-Za-z0-9]*(?:[-._/][A-Za-z0-9]+)*/g)) {
    const tokens = run[0].split(/[-._/]/).filter((t) => t.length >= 2);
    if (!english) {
      if (tokens.length > 0) groups.push(tokens.map((t) => t.toLowerCase()));
      continue;
    }
    for (const t of tokens) {
      const named = (/[a-z]/.test(t) && /[A-Z]/.test(t.slice(1))) || (t.length >= 4 && t === t.toUpperCase());
      if (named) groups.push([t.toLowerCase()]);
    }
  }
  return groups;
}

/** A claim group is backed when its long words are all in the evidence (or, with none, any of its words). */
function claimsBacked(groups: readonly string[][], words: WordSet): boolean {
  return groups.every((g) => {
    const strong = g.filter((t) => t.length >= 4);
    return strong.length > 0 ? strong.every((t) => words.has(t)) : g.some((t) => words.has(t));
  });
}

/** The process a runtime line names: "order-api (Shop.Api): web" -> "order-api (Shop.Api)". */
function processOf(runsIn: string): string {
  const cut = runsIn.lastIndexOf(": ");
  return cut > 0 ? runsIn.slice(0, cut) : runsIn;
}

/** A name as it is spelled whatever its separators and case: `basket-api`, `Basket.API` -> `basketapi`. */
function spelledAlike(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** A name written as a proper name ("Redis", "Cosmos DB"), not a description of a kind ("SQL database"). */
function isProperName(text: string): boolean {
  return text.split(/\s+/).every((w) => /^\p{Lu}/u.test(w));
}

const STORE_SYSTEMS = /db|sql|redis|kusto|event|bus|files/i;
const QUEUE_KINDS = /queue|topic|bus|event|message/i;
const NOT_OUTSIDE_RESOURCES = /app|template|registry/i;
/** A route an outside system calls back on: a webhook, a callback or a notification. */
const CALLBACK_ROUTE = /call-?backs?|web-?hooks?|\/hooks?\b|notif/i;
/** HTTP verbs that only read. */
const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
/**
 * An English label that says data is changed ("deletes customer records", "saves the order"). The
 * verbs say what an HTTP route can do, so a label claiming a change over routes that only read is
 * contradicted by the evidence itself. Other languages are left to the model.
 */
const CHANGES_DATA = /\b(delet|remov|eras|purg|destroy|wipe|creat|writ|wrote|sav|updat|modif|edit|insert|upload|overwrit)/i;
/** Labels of a host name that say nothing about which system it is ("api.example.com" is the example). */
const HOST_SCAFFOLDING = new Set(["www", "api", "apis", "com", "net", "org", "io", "dev", "co"]);
/**
 * The words an English zone name may use for the boundary a process of each kind runs in: a UI runs
 * in the browser, a web app on a server. They are what the deployment facts say, said the way a reader would.
 */
const BOUNDARY_WORDS: Record<string, string> = {
  web: "web server back end site",
  service: "service server back end",
  worker: "worker background jobs",
  ui: "browser client front end app",
  cli: "command line terminal machine",
  function: "function serverless",
  host: "host"
};

/** What backs an arrow: its kind of evidence, whether that evidence is background or message work, and its words. */
interface Backing {
  evidence: NonNullable<SystemLink["evidence"]>;
  async: boolean;
  words: string[];
  /** The HTTP verbs of the routes behind it, when the evidence is only HTTP routes with known verbs. */
  methods?: string[];
}

/** "POST /orders, callers must sign in" -> "POST"; undefined when the line is not a route with its verb. */
function routeMethod(route: string): string | undefined {
  const verb = /^([A-Z]+) \//.exec(route)?.[1];
  return verb && verb !== "ANY" ? verb : undefined;
}

/** The verbs of a list of routes, or undefined when any of them has none. */
function routeMethods(routes: readonly string[]): string[] | undefined {
  const verbs = routes.map(routeMethod);
  return verbs.length > 0 && verbs.every((v): v is string => Boolean(v)) ? Array.from(new Set(verbs)) : undefined;
}

/**
 * Reads, repairs and checks a submitted system picture. Everything mechanical is fixed in code:
 * ids made valid and unique, unknown references and units dropped, names and labels fitted,
 * zones without members dropped, limits kept. An arrow or a step is kept only when runtime evidence
 * backs it in its direction (a call or message between the parts' units, the app host's wiring, an
 * entry point, a unit that uses the store or outside service, or a route that outside service calls
 * back on); imports are not runtime evidence. A way in is a route, a command, background work, an
 * app with screens, or a web app nothing in the repository calls; a message hub drawn as a store is
 * reached by the parts that publish to it or subscribe through it. A store or outside service keeps only the units that
 * have evidence of its kind, of any product it names, and of no other store or service the evidence
 * names. Async flags, labels (a product, a protocol, or a change to data over routes that only read)
 * and zones the evidence contradicts are dropped, and a zone the deployment facts don't show leaves
 * what it held unplaced. Only an unreadable answer, or one with nothing left to draw, is sent back.
 */
export function validateSystemSubmission(ctx: SystemContext, raw: unknown): SystemVerdict {
  const repairs: Record<string, number> = {};
  const repair = (kind: string) => (repairs[kind] = (repairs[kind] ?? 0) + 1);
  const root = isObject(raw) && isObject(raw.system) ? raw.system : raw;
  if (!isObject(root)) {
    return { approved: false, draft: null, problems: ["The answer was not a JSON object with the system picture."], repairCounts: repairs };
  }
  const english = ctx.language === "en";
  const layerIds = new Set(ctx.layers.map((l) => l.id));
  const unitsOfLayer = new Map(ctx.layers.map((l) => [l.id, new Set(l.units)]));
  const unitById = new Map(ctx.units.map((u) => [u.id, u]));
  const vocabulary = english ? evidenceWords(ctx) : null;
  const taken = new Set<string>(layerIds);
  const renamed = new Map<string, string>();
  const fitName = (text: string) => fitLabel(tidyLabel(text), { min: 2, max: SYSTEM_LIMITS.nameLength }) ?? "";
  const fitPurpose = (text: string) => (text ? fitSentences(text, 6, SYSTEM_LIMITS.purposeLength) ?? undefined : undefined);
  const uniqueId = (raw: string, name: string) => {
    let id = /^[a-z0-9][a-z0-9-]*$/.test(raw) ? raw : slug(raw || name);
    if (id !== raw) repair("id");
    let unique = id;
    for (let n = 2; taken.has(unique); n += 1) unique = `${id}-${n}`;
    if (unique !== id) repair("id-collision");
    taken.add(unique);
    if (raw && raw !== unique) renamed.set(raw, unique);
    return unique;
  };

  // What each unit's runtime facts say about where it runs, what it keeps and what outside it calls.
  const processesOfUnit = (u: string) => new Set((unitById.get(u)?.runtime?.runsIn ?? []).map(processOf));
  // The names a unit's processes go by: an app host calls "Basket.API" `basket-api`, and "order-api (Shop.Api)" goes by both.
  const processNamesOfUnit = (u: string) =>
    new Set(Array.from(processesOfUnit(u)).flatMap((p) => [p, ...(/^(.*) \((.*)\)$/.exec(p)?.slice(1) ?? [])].map(spelledAlike)));
  // The libraries a unit's processes build on ("EventBusRabbitMQ"): the products they bring in are the process's own.
  const processByName = new Map((ctx.runtime?.processes ?? []).map((p) => [p.name, p]));
  const buildsOnOfUnit = (u: string) => Array.from(processesOfUnit(u)).flatMap((p) => processByName.get(p)?.buildsOn ?? []);
  // A resource a unit's process uses, and everything declared inside it (a database in its account, a container in its database).
  const resourcesOfUnit = (u: string) => {
    const names = processNamesOfUnit(u);
    const all = ctx.runtime?.resources ?? [];
    const used = all.filter((r) => r.usedBy?.some((p) => names.has(spelledAlike(p))));
    for (let i = 0; i < used.length; i += 1) for (const r of all) if (r.inside === used[i]!.name && !used.includes(r)) used.push(r);
    return used;
  };
  const isStoreSystem = (s: string) => STORE_KINDS.test(s) || STORE_SYSTEMS.test(s);
  const storeResources = (u: string) => resourcesOfUnit(u).filter((r) => STORE_KINDS.test(r.kind));
  const outsideResources = (u: string) => resourcesOfUnit(u).filter((r) => !STORE_KINDS.test(r.kind) && !NOT_OUTSIDE_RESOURCES.test(r.kind));
  const storeEvidence = (u: string): string[] => {
    const unit = unitById.get(u);
    return [
      ...(unit?.runtime?.stores ?? []),
      ...(unit?.runtime?.messages ?? []),
      ...(unit?.externalSystems ?? []).filter(isStoreSystem),
      ...storeResources(u).flatMap((r) => [r.name, r.kind, r.inside ?? ""])
    ].filter(Boolean);
  };
  const outsideEvidence = (u: string): string[] => {
    const unit = unitById.get(u);
    return [
      ...(unit?.runtime?.calls ?? []).filter((c) => c.startsWith("the outside host")),
      ...(ctx.runtime?.outsideHosts ?? []).filter((h) => h.from.includes(u)).map((h) => h.host),
      ...(unit?.externalSystems ?? []).filter((s) => !isStoreSystem(s)),
      ...outsideResources(u).flatMap((r) => [r.name, r.kind])
    ];
  };
  const kindEvidence = (u: string, kind: "store" | "external") => (kind === "store" ? storeEvidence(u) : outsideEvidence(u));
  /**
   * The things of this kind the evidence calls by name: the resources a unit's processes use (and what holds them),
   * the hosts it calls, and the outside systems recognised by their proper names ("Redis", not "SQL database").
   * When the evidence names none, a product the model names can't be contradicted, only left unconfirmed.
   */
  const namedThings = (u: string, kind: "store" | "external"): string[] => {
    const unit = unitById.get(u);
    const systems = (unit?.externalSystems ?? []).filter((s) => isStoreSystem(s) === (kind === "store") && isProperName(s));
    return kind === "store"
      ? [...systems, ...storeResources(u).flatMap((r) => [r.name, r.inside ?? ""])].filter(Boolean)
      : [...systems, ...(ctx.runtime?.outsideHosts ?? []).filter((h) => h.from.includes(u)).map((h) => h.host), ...outsideResources(u).map((r) => r.name)];
  };
  /** A unit backs a node's product claims when its evidence or its own code names each product, or names no product at all. */
  const backsClaims = (u: string, kind: "store" | "external", claims: readonly string[][]) => {
    if (claims.length === 0) return true;
    const unit = unitById.get(u);
    const named = new WordSet(tokensOf([...kindEvidence(u, kind), ...buildsOnOfUnit(u), unit?.title ?? "", ...(unit?.files ?? []), ...(unit?.symbols ?? [])].join(" ")));
    const contradicted = namedThings(u, kind).length > 0;
    return claims.every((g) => claimsBacked([g], named) || !contradicted);
  };
  // The words of every store or outside service the evidence names anywhere ("orders", "cardnetwork"), and of what each unit uses.
  const nameWords = (things: readonly string[]) => tokensOf(things.join(" ")).filter((w) => w.length >= 4 && !HOST_SCAFFOLDING.has(w));
  const knownNames = {
    store: new WordSet(ctx.units.flatMap((u) => nameWords(namedThings(u.id, "store")))),
    external: new WordSet(ctx.units.flatMap((u) => nameWords(namedThings(u.id, "external"))))
  };
  /**
   * A unit can't back a node whose name names another store or service the evidence knows: a part that
   * calls the card network does not talk to "CRM vendor", even when another part does.
   */
  const namesAnother = (u: string, kind: "store" | "external", name: string) => {
    const own = new WordSet(tokensOf([...kindEvidence(u, kind), ...namedThings(u, kind)].join(" ")));
    return tokensOf(name).some((w) => w.length >= 4 && knownNames[kind].has(w) && !own.has(w));
  };
  // Where the parts run, as the deployment facts say it: the system, its processes and their kinds,
  // the resources a host or template declares, outside hosts, and the authors' own design docs.
  const deployment = ctx.runtime;
  const processKinds = [
    ...(deployment?.processes ?? []).map((p) => p.kind),
    ...ctx.units.flatMap((u) => (u.runtime?.runsIn ?? []).flatMap((r) => (r.includes(": ") ? [r.slice(r.lastIndexOf(": ") + 2)] : [])))
  ];
  const deploymentWords = new WordSet(
    tokensOf(
      [
        ctx.repoName,
        ...ctx.units.flatMap((u) => u.runtime?.runsIn ?? []),
        ...(deployment?.processes ?? []).flatMap((p) => [p.name, p.kind, p.container ? "container" : ""]),
        ...(deployment?.resources ?? []).flatMap((r) => [r.name, r.kind, r.inside ?? ""]),
        ...(deployment?.appHosts ?? []),
        ...(deployment?.hostWiring ?? []).flatMap((w) => [w.from, w.to]),
        ...(deployment?.outsideHosts ?? []).map((h) => h.host),
        ...(english ? processKinds.map((k) => BOUNDARY_WORDS[k] ?? "") : []),
        ...(ctx.designDocs ?? []).flatMap((d) => [d.heading, d.text])
      ].join(" ")
    )
  );
  const hasDeployment = processKinds.length > 0 || (deployment?.resources.length ?? 0) > 0;
  /** In English a zone's name must share a word with where the parts run; in any language, every product it names must be there. */
  const zoneGrounded = (name: string) =>
    claimsBacked(productClaims(name, english), deploymentWords) && (english ? groundedName(name, deploymentWords) : hasDeployment);

  // Actors are outside the code by nature: they are kept when an arrow reaches an entry point, whatever their name.
  // A store or outside service is backed by the units it lists that have evidence of its kind and of any product it names,
  // and only those units are kept with it.
  const backedUnits = new Map<string, string[]>();
  const readNodes = (key: string, limit: number, kind?: "store" | "external") => {
    const list = Array.isArray(root[key]) ? (root[key] as unknown[]).filter(isObject) : [];
    if (list.length > limit) repair(`${key}-over-limit`);
    return list.slice(0, limit).flatMap((n) => {
      const name = fitName(str(n.name));
      if (!name) {
        repair(`${key}-unnamed`);
        return [];
      }
      if (kind && vocabulary && !groundedName(name, vocabulary)) {
        repair(`${key}-ungrounded`);
        return [];
      }
      const listed = strList(n.units).filter((u) => unitById.has(u));
      let units = listed;
      if (kind) {
        const claims = productClaims(name, english);
        units = listed.filter((u) => kindEvidence(u, kind).length > 0 && backsClaims(u, kind, claims) && !namesAnother(u, kind, name));
        if (units.length < listed.length) repair(`${key}-units-unbacked`);
        if (claims.length > 0 && units.length === 0) {
          repair(`${key}-claim-unbacked`);
          return [];
        }
      }
      const purpose = fitPurpose(str(n.purpose));
      const id = uniqueId(str(n.id), name);
      if (kind) backedUnits.set(id, units);
      return [{ id, name, ...(purpose ? { purpose } : {}), ...(units.length > 0 ? { units } : {}) }];
    });
  };
  const actors = readNodes("actors", SYSTEM_LIMITS.actors).map(({ units: _u, ...a }) => a);
  const stores = readNodes("stores", SYSTEM_LIMITS.stores, "store");
  const externals = readNodes("externals", SYSTEM_LIMITS.externals, "external");
  const kindOf = new Map<string, "layer" | "actor" | "store" | "external">([
    ...ctx.layers.map((l) => [l.id, "layer"] as const),
    ...actors.map((a) => [a.id, "actor"] as const),
    ...stores.map((s) => [s.id, "store"] as const),
    ...externals.map((e) => [e.id, "external"] as const)
  ]);
  const nameOf = new Map<string, string>([...ctx.layers, ...actors, ...stores, ...externals].map((p) => [p.id, p.name]));
  const resolve = (id: string) => (kindOf.has(id) ? id : renamed.get(id) ?? id);

  // Runtime evidence between parts, in the direction of the arrow.
  const unitsOf = (id: string): Set<string> => unitsOfLayer.get(id) ?? new Set();
  const runsIn = (layer: string) => new Set(Array.from(unitsOf(layer)).flatMap((u) => Array.from(processesOfUnit(u))));
  // The app host's wiring: links it declares, and each process's reference to another process the host
  // declares as a resource (`webapp` referencing `basket-api`). Names match whole, whatever their case and separators.
  const hostEdges = [
    ...(ctx.runtime?.hostWiring ?? []),
    ...(ctx.runtime?.resources ?? []).flatMap((r) => (r.usedBy ?? []).map((user) => ({ from: user, to: r.name })))
  ];
  const processNamesOf = (layer: string) => new Set(Array.from(unitsOf(layer)).flatMap((u) => Array.from(processNamesOfUnit(u))));
  const wiring = (a: string, b: string) => {
    const na = processNamesOf(a);
    const nb = processNamesOf(b);
    return hostEdges.filter((w) => na.has(spelledAlike(w.from)) && nb.has(spelledAlike(w.to)));
  };
  const between = (a: string, b: string): Backing | null => {
    const ua = unitsOf(a);
    const ub = unitsOf(b);
    const calls = (ctx.runtime?.unitLinks ?? []).filter((l) => ua.has(l.from) && ub.has(l.to));
    if (calls.length > 0) {
      const methods = calls.every((l) => l.via === "http") ? routeMethods(calls.map((l) => l.what)) : undefined;
      return { evidence: "runtime", async: calls.some((l) => l.via === "message"), words: calls.flatMap((l) => [l.via, l.what]), ...(methods ? { methods } : {}) };
    }
    const wires = wiring(a, b);
    // The host wires one process to another, which is then called on the routes it serves.
    if (wires.length > 0) return { evidence: "host", async: false, words: [...wires.flatMap((w) => [w.from, w.to]), ...unitList(b).flatMap((u) => u.runtime?.serves ?? [])] };
    return null;
  };
  const unitList = (layer: string) => Array.from(unitsOf(layer)).map((u) => unitById.get(u)).filter((u): u is SystemContext["units"][number] => Boolean(u));
  const consumes = (u: SystemContext["units"][number] | undefined) =>
    Boolean(u?.runtime?.messages?.some((m) => m.startsWith("consumes")) || u?.runtime?.background?.some((b) => b.startsWith("queue")));
  // Processes something in this repository calls: the host wires to them, or a call arrives at their units (a message is not a call).
  const reachedProcesses = new Set([
    ...hostEdges.map((w) => spelledAlike(w.to)),
    ...(ctx.runtime?.unitLinks ?? []).filter((l) => l.via !== "message").flatMap((l) => Array.from(processNamesOfUnit(l.to)))
  ]);
  /**
   * A front door: a unit that runs in an app with screens, or in a web app that nothing in
   * this repository wires to or calls and whose routes are not known (pages, say), so whatever reaches
   * it comes from outside, through ways in the facts can't list. A process with known routes is
   * entered through those routes.
   */
  const servingProcesses = new Set(ctx.units.filter((u) => u.runtime?.serves?.length).flatMap((u) => Array.from(processesOfUnit(u.id))));
  const frontDoor = (u: SystemContext["units"][number]) => {
    const lines = u.runtime?.runsIn ?? [];
    // Every process it runs in is one: a library a screen app also pulls in is still the service's code.
    return lines.length > 0 && lines.every((line) => {
      const kind = line.slice(line.lastIndexOf(": ") + 2);
      if (kind === "ui") return true;
      // A plain service or function that nothing calls may as well be a worker: only a web app is a door a person uses.
      if (kind !== "web") return false;
      const p = processOf(line);
      if (servingProcesses.has(p)) return false;
      return ![p, ...(/^(.*) \((.*)\)$/.exec(p)?.slice(1) ?? [])].some((n) => reachedProcesses.has(spelledAlike(n)));
    });
  };
  const servesWork = (u: SystemContext["units"][number]) => Boolean(u.entryKind || u.runtime?.serves?.length || u.runtime?.background?.length);
  const isEntry = (layer: string) => unitList(layer).some((u) => servesWork(u) || frontDoor(u));
  const startsInBackground = (layer: string) =>
    unitList(layer).some((u) => Boolean(u.runtime?.background?.length || consumes(u) || u.entryKind === "event_consumer" || u.entryKind === "scheduled_job"));
  const entryWords = (layer: string) =>
    unitList(layer).flatMap((u) => [
      u.entryKind ?? "",
      ...(u.runtime?.serves ?? []),
      ...(u.runtime?.background ?? []),
      ...(u.runtime?.messages ?? []),
      ...(frontDoor(u) ? u.runtime?.runsIn ?? [] : [])
    ]);
  // The verbs of a part's ways in, when every way in is a route it serves (a screen or a worker can do anything).
  const entryMethods = (layer: string) => {
    const entries = unitList(layer).filter((u) => servesWork(u) || frontDoor(u));
    const onlyRoutes = entries.every(
      (u) => !frontDoor(u) && !u.runtime?.background?.length && (!u.entryKind || u.entryKind === "http_route") && u.runtime?.serves?.length
    );
    return onlyRoutes ? routeMethods(entries.flatMap((u) => u.runtime?.serves ?? [])) : undefined;
  };
  const sharedUnits = (layer: string, node: string) => (backedUnits.get(node) ?? []).filter((u) => unitsOf(layer).has(u));
  /**
   * The units of a part that publish to (or consume from) a message hub the picture draws as a store: one
   * box for the event bus every service uses. A unit joins the hub when it does that message work and
   * uses the same queue the hub's own units use (the app host's resource), or runs in a process the
   * hub's code runs in. Nothing else about a store is taken this way.
   */
  const hubUnits = (layer: string, store: string, role: "publishes" | "consumes"): string[] => {
    const hub = backedUnits.get(store) ?? [];
    if (!hub.some((u) => storeEvidence(u).some((e) => QUEUE_KINDS.test(e)))) return [];
    const queues = new Set(hub.flatMap((u) => storeResources(u).filter((r) => QUEUE_KINDS.test(r.kind)).map((r) => r.name)));
    const hubProcesses = new Set(hub.flatMap((u) => Array.from(processesOfUnit(u))));
    return unitList(layer)
      .filter((u) => (role === "consumes" ? consumes(u) : u.runtime?.messages?.some((m) => m.startsWith("publishes"))))
      .filter((u) => storeResources(u.id).some((r) => queues.has(r.name)) || Array.from(processesOfUnit(u.id)).some((p) => hubProcesses.has(p)))
      .map((u) => u.id);
  };
  /**
   * What an outside service sends into a part: a route of that part only outside code calls, either
   * named after that service (its host or product) or a callback on a part that itself calls the
   * service. Any route at all is not enough: an outside service that one part calls does not call
   * every part that serves a route.
   */
  const inboundFrom = (external: string, layer: string): Backing | null => {
    const callers = backedUnits.get(external) ?? [];
    if (callers.length === 0) return null;
    const service = new WordSet(nameWords(callers.flatMap((u) => namedThings(u, "external"))));
    const callsBack = callers.some((u) => unitsOf(layer).has(u));
    const routes = (ctx.runtime?.calledFromOutside ?? [])
      .filter((c) => unitsOf(layer).has(c.unit))
      .flatMap((c) => c.routes)
      .filter((r) => tokensOf(r.replace(/^[A-Z]+ /, "")).some((w) => w.length >= 4 && service.has(w)) || (callsBack && CALLBACK_ROUTE.test(r)));
    if (routes.length === 0) return null;
    const methods = routeMethods(routes);
    return { evidence: "entry", async: false, words: [...routes, ...callers.flatMap(outsideEvidence)], ...(methods ? { methods } : {}) };
  };
  const evidenceFor = (from: string, to: string): Backing | null => {
    const kf = kindOf.get(from);
    const kt = kindOf.get(to);
    if (!kf || !kt || from === to) return null;
    if (kf === "layer" && kt === "layer") return between(from, to);
    // The way in points from whoever starts the work to the part that receives it.
    if (kf === "actor" && kt === "layer") {
      if (!isEntry(to)) return null;
      const methods = entryMethods(to);
      return { evidence: "entry", async: startsInBackground(to), words: entryWords(to), ...(methods ? { methods } : {}) };
    }
    if (kf === "layer" && (kt === "store" || kt === "external")) {
      const units = Array.from(new Set([...sharedUnits(from, to), ...(kt === "store" ? hubUnits(from, to, "publishes") : [])]));
      if (units.length === 0) return null;
      const evidence = units.flatMap((u) => kindEvidence(u, kt));
      return { evidence: "client", async: kt === "store" && evidence.some((e) => QUEUE_KINDS.test(e)), words: evidence };
    }
    // From a store to a part only when that part consumes what the store holds (a queue to its consumer).
    if (kf === "store" && kt === "layer") {
      const units = Array.from(new Set([...sharedUnits(to, from).filter((u) => consumes(unitById.get(u))), ...hubUnits(to, from, "consumes")]));
      return units.length > 0 ? { evidence: "client", async: true, words: units.flatMap(storeEvidence) } : null;
    }
    if (kf === "external" && kt === "layer") return inboundFrom(from, to);
    return null;
  };
  /** What a unit's own code and runtime facts say, for a step that stays within one part. */
  const codeWords = (u: string): string[] => {
    const unit = unitById.get(u);
    return [unit?.title ?? "", ...(unit?.files ?? []), ...(unit?.symbols ?? []), ...(unit?.operations ?? []), ...(unit?.externalSystems ?? []), JSON.stringify(unit?.runtime ?? {})];
  };
  /**
   * Why a label says more than the evidence behind it, or null when it does not: a product or protocol
   * the evidence does not name, or a change to data over routes that only read.
   */
  const labelProblem = (label: string, backing: Pick<Backing, "words" | "methods">, ends: readonly string[]): "contradicted" | "action-unbacked" | null => {
    const words = new WordSet(tokensOf([...backing.words, ...ends.flatMap((e) => [nameOf.get(e) ?? "", e])].join(" ")));
    if (!claimsBacked(productClaims(label, english), words)) return "contradicted";
    if (english && backing.methods && backing.methods.every((m) => READ_ONLY_METHODS.has(m)) && CHANGES_DATA.test(label)) return "action-unbacked";
    return null;
  };

  const rawLinks = Array.isArray(root.links) ? (root.links as unknown[]).filter(isObject) : [];
  const links: SystemDraft["links"] = [];
  const seenLinks = new Set<string>();
  for (const l of rawLinks) {
    const from = resolve(str(l.from));
    const to = resolve(str(l.to));
    const label = fitLabel(tidyLabel(str(l.label)), { min: 2, max: SYSTEM_LIMITS.labelLength });
    if (!kindOf.has(from) || !kindOf.has(to) || from === to) {
      repair("link-unknown-end");
      continue;
    }
    if (!label) {
      repair("link-unlabelled");
      continue;
    }
    const backing = evidenceFor(from, to);
    if (!backing) {
      repair("link-ungrounded");
      continue;
    }
    const problem = labelProblem(label, backing, [from, to]);
    if (problem) {
      repair(`link-label-${problem}`);
      continue;
    }
    let async = l.async === true;
    if (async && !backing.async) {
      repair("link-async-unbacked");
      async = false;
    }
    const key = `${from}|${to}|${label.toLowerCase()}`;
    if (seenLinks.has(key)) continue;
    seenLinks.add(key);
    links.push({ from, to, label, ...(async ? { async: true } : {}), evidence: backing.evidence });
  }
  if (links.length > SYSTEM_LIMITS.links) {
    repair("links-over-limit");
    links.splice(SYSTEM_LIMITS.links);
  }

  // Nodes no kept arrow reaches have nothing backing them on the picture.
  const reached = new Set(links.flatMap((l) => [l.from, l.to]));
  const keep = <T extends { id: string }>(list: T[], kind: string) =>
    list.filter((n) => {
      if (reached.has(n.id)) return true;
      repair(`${kind}-unlinked`);
      return false;
    });
  const keptActors = keep(actors, "actor");
  const keptStores = keep(stores, "store");
  const keptExternals = keep(externals, "external");
  const present = new Set([...layerIds, ...keptActors.map((a) => a.id), ...keptStores.map((s) => s.id), ...keptExternals.map((e) => e.id)]);

  // Zones: valid ids, known parents without cycles, and a name the deployment facts back. A boundary is
  // where a process, container or declared resource runs; a zone named for none of them is invented,
  // so it is dropped and what was placed in it is left outside every zone.
  const rawZones = Array.isArray(root.zones) ? (root.zones as unknown[]).filter(isObject) : [];
  const placedIn = new Set(Object.values(isObject(root.placement) ? root.placement : {}).flatMap((v) => (Array.isArray(v) ? v.map(str) : [str(v)])));
  const zones = rawZones.slice(0, SYSTEM_LIMITS.zones).flatMap((z) => {
    const name = fitName(str(z.name));
    if (!name) return [];
    if (!zoneGrounded(name)) {
      repair(placedIn.has(str(z.id)) ? "zone-ungrounded" : "zone-empty");
      return [];
    }
    return [{ id: uniqueId(str(z.id), name), name, parentRaw: str(z.parentId) }];
  });
  const zoneIds = new Set(zones.map((z) => z.id));
  const withParents = zones.map((z) => {
    const parent = renamed.get(z.parentRaw) ?? z.parentRaw;
    return { id: z.id, name: z.name, ...(parent && zoneIds.has(parent) && parent !== z.id ? { parentId: parent } : {}) };
  });
  for (const z of withParents) {
    const seen = new Set<string>([z.id]);
    for (let p = z.parentId; p; p = withParents.find((x) => x.id === p)?.parentId) {
      if (seen.has(p)) {
        delete (z as { parentId?: string }).parentId;
        repair("zone-cycle");
        break;
      }
      seen.add(p);
    }
  }
  const parentOf = new Map(withParents.map((z) => [z.id, z.parentId]));
  const within = (inner: string, outer: string) => {
    for (let z: string | undefined = inner; z; z = parentOf.get(z)) if (z === outer) return true;
    return false;
  };
  const apart = (a: string, b: string) => !within(a, b) && !within(b, a);

  // Placement: one zone per part, consistent with where the evidence says each part runs. A process sits
  // in one boundary (a part can't run in two zones that don't hold each other), and a store sits only
  // where some process that uses it runs. Where the evidence can't say, a single placement stands.
  const candidates = new Map<string, string[]>();
  const rawPlacement = isObject(root.placement) ? root.placement : {};
  for (const [key, value] of Object.entries(rawPlacement)) {
    const id = resolve(key);
    for (const v of Array.isArray(value) ? value.map(str) : [str(value)]) {
      const zone = renamed.get(v) ?? v;
      if (!present.has(id) || !zoneIds.has(zone)) {
        repair("placement-dropped");
        continue;
      }
      const list = candidates.get(id) ?? [];
      if (!list.includes(zone)) list.push(zone);
      candidates.set(id, list);
    }
  }
  const processesOfPart = (id: string): Set<string> => {
    const kind = kindOf.get(id);
    if (kind === "layer") return runsIn(id);
    if (kind === "store") return new Set((backedUnits.get(id) ?? []).flatMap((u) => Array.from(processesOfUnit(u))));
    return new Set();
  };
  const placement: Record<string, string> = {};
  const zoneOfProcess = new Map<string, string>();
  const zoneProcesses = (zone: string) =>
    new Set(
      Object.entries(placement)
        .filter(([id, z]) => kindOf.get(id) === "layer" && within(z, zone))
        .flatMap(([id]) => Array.from(runsIn(id)))
    );
  const order = { layer: 0, store: 1, external: 2, actor: 3 } as const;
  const parts = Array.from(candidates.keys()).sort((a, b) => order[kindOf.get(a)!] - order[kindOf.get(b)!]);
  for (const id of parts) {
    const zonesOf = candidates.get(id)!;
    const procs = processesOfPart(id);
    const consistent = zonesOf.filter((zone) => {
      for (const p of procs) {
        const other = zoneOfProcess.get(p);
        if (other && apart(other, zone)) return false;
      }
      if (kindOf.get(id) !== "store" || procs.size === 0) return true;
      const users = zoneProcesses(zone);
      return users.size === 0 || Array.from(procs).some((p) => users.has(p));
    });
    const chosen = consistent[0];
    for (const zone of zonesOf) if (zone !== chosen) repair(consistent.includes(zone) ? "placement-conflict" : "placement-inconsistent");
    if (!chosen) continue;
    placement[id] = chosen;
    if (kindOf.get(id) !== "layer") continue;
    for (const p of procs) {
      const other = zoneOfProcess.get(p);
      if (!other || within(chosen, other)) zoneOfProcess.set(p, chosen);
    }
  }

  // An app that runs on people's devices (a phone or desktop app) is deployed by no server manifest:
  // it never shares a boundary with the parts that run on servers.
  const kindsOfLayer = (id: string) =>
    new Set(unitList(id).flatMap((u) => (u.runtime?.runsIn ?? []).map((line) => line.slice(line.lastIndexOf(": ") + 2))));
  const onDevices = (id: string) => {
    const kinds = kindsOfLayer(id);
    return kinds.size > 0 && [...kinds].every((k) => k === "ui");
  };
  for (const [id, zone] of Object.entries(placement)) {
    if (kindOf.get(id) !== "layer" || !onDevices(id)) continue;
    const servers = Object.entries(placement).some(
      ([other, z]) => other !== id && kindOf.get(other) === "layer" && !onDevices(other) && kindsOfLayer(other).size > 0 && (within(z, zone) || within(zone, z))
    );
    if (servers) {
      delete placement[id];
      repair("placement-inconsistent");
    }
  }

  // Only zones that hold something are drawn.
  const holds = (zoneId: string): boolean =>
    Object.values(placement).includes(zoneId) || withParents.some((c) => c.parentId === zoneId && holds(c.id));
  const finalZones = withParents.filter((z) => {
    if (holds(z.id)) return true;
    repair("zone-empty");
    return false;
  });

  // Central flow: known parts, fitted labels, units that belong to the step's ends, and code behind each step.
  let centralFlow: SystemDraft["centralFlow"];
  let flowProblem: string | undefined;
  const rawFlow = isObject(root.centralFlow) ? root.centralFlow : null;
  if (rawFlow) {
    const rawSteps = Array.isArray(rawFlow.steps) ? (rawFlow.steps as unknown[]).filter(isObject) : [];
    const steps: NonNullable<SystemDraft["centralFlow"]>["steps"] = [];
    const unknownEnds = new Set<string>();
    for (const s of rawSteps.slice(0, SYSTEM_LIMITS.flowSteps[1])) {
      const from = resolve(str(s.from));
      const to = resolve(str(s.to));
      const label = fitLabel(tidyLabel(str(s.label)), { min: 2, max: SYSTEM_LIMITS.stepLabelLength });
      if (!present.has(from) || !present.has(to) || !label) {
        for (const end of [from, to]) if (!present.has(end)) unknownEnds.add(end || "(empty)");
        repair("step-dropped");
        continue;
      }
      const ends = new Set([...unitsOf(from), ...unitsOf(to)]);
      const listed = strList(s.units);
      const units = listed.filter((u) => ends.has(u));
      if (units.length < listed.length) repair("step-units-dropped");
      // A step within one part is backed by that part's own units; a step between two parts by runtime evidence between them.
      // Its label is held to that evidence the way an arrow's is.
      const backing: Pick<Backing, "words" | "methods"> | null =
        from === to ? (units.length > 0 ? { words: units.flatMap(codeWords) } : null) : evidenceFor(from, to);
      if (!backing) {
        repair("step-ungrounded");
        continue;
      }
      const problem = labelProblem(label, backing, [from, to]);
      if (problem) {
        repair(`step-label-${problem}`);
        continue;
      }
      steps.push({ from, to, label, ...(units.length > 0 ? { units } : {}) });
    }
    if (rawSteps.length > SYSTEM_LIMITS.flowSteps[1]) repair("steps-over-limit");
    const title = fitName(str(rawFlow.title));
    if (steps.length >= SYSTEM_LIMITS.flowSteps[0] && title) centralFlow = { title, steps };
    else {
      repair("flow-dropped");
      flowProblem =
        `The central flow was left out: ` +
        (title ? "" : `its title must be 2 to ${SYSTEM_LIMITS.nameLength} characters; `) +
        (steps.length < SYSTEM_LIMITS.flowSteps[0] ? `only ${steps.length} of its ${rawSteps.length} steps could be kept; ` : "") +
        (unknownEnds.size > 0 ? `steps went from or to ids that are not in the picture (${[...unknownEnds].slice(0, 6).join(", ")}); ` : "") +
        `use only ids of the components, actors, stores and outside services you kept, and give each step units of its ends.`;
    }
  }

  const docNotes = strList(root.docNotes)
    .map((n) => fitSentences(n, 10, 240))
    .filter((n): n is string => Boolean(n))
    .slice(0, 3);

  const draft: SystemDraft = {
    actors: keptActors,
    stores: keptStores,
    externals: keptExternals,
    zones: finalZones,
    placement,
    links,
    ...(centralFlow ? { centralFlow } : {}),
    ...(docNotes.length > 0 ? { docNotes } : {})
  };
  const problems = links.length === 0 ? ["No arrow is left that the code backs: draw the arrows the runtime facts and calls show, from the ids given."] : [];
  if (!rawFlow) flowProblem = "The central flow is missing: tell the system's most important request as numbered steps.";
  return { approved: problems.length === 0, draft, problems, repairCounts: repairs, ...(flowProblem ? { improve: [flowProblem] } : {}) };
}

// ---------------------------------------------------------------------------------------------
// The finished picture
// ---------------------------------------------------------------------------------------------

/** The accepted draft with files in place of unit ids, ready for the snapshot. */
export function finalizeSystemPicture(
  draft: SystemDraft,
  unitFiles: ReadonlyMap<string, readonly string[]>,
  source: SystemPicture["source"],
  docs?: readonly string[]
): SystemPicture {
  const filesOf = (units: readonly string[] | undefined) => Array.from(new Set((units ?? []).flatMap((u) => unitFiles.get(u) ?? []))).sort();
  const nodes: SystemNode[] = [
    ...draft.actors.map((a) => ({ id: a.id, kind: "actor" as const, name: a.name, ...(a.purpose ? { purpose: a.purpose } : {}) })),
    ...draft.stores.map((s) => ({ id: s.id, kind: "store" as const, name: s.name, ...(s.purpose ? { purpose: s.purpose } : {}), ...(s.units ? { modules: filesOf(s.units) } : {}) })),
    ...draft.externals.map((e) => ({ id: e.id, kind: "external" as const, name: e.name, ...(e.purpose ? { purpose: e.purpose } : {}), ...(e.units ? { modules: filesOf(e.units) } : {}) }))
  ].map((n) => (draft.placement[n.id] ? { ...n, zoneId: draft.placement[n.id] } : n));
  // Only arrows the validator backed with evidence are drawn.
  const links: SystemLink[] = draft.links.flatMap((l, i) =>
    l.evidence
      ? [
          {
            id: `${l.from}->${l.to}${draft.links.findIndex((o) => o.from === l.from && o.to === l.to) === i ? "" : `#${i}`}`,
            from: l.from,
            to: l.to,
            label: l.label,
            ...(l.async ? { async: true } : {}),
            evidence: l.evidence
          }
        ]
      : []
  );
  const centralFlow: SystemFlow | undefined = draft.centralFlow
    ? { title: draft.centralFlow.title, steps: draft.centralFlow.steps.map((s) => ({ from: s.from, to: s.to, label: s.label, modules: filesOf(s.units) })) }
    : undefined;
  return {
    source,
    nodes,
    zones: draft.zones as SystemZone[],
    links,
    ...(centralFlow ? { centralFlow } : {}),
    ...(draft.docNotes ? { docNotes: draft.docNotes } : {}),
    ...(docs && docs.length > 0 ? { docs: [...docs] } : {})
  };
}

// ---------------------------------------------------------------------------------------------
// The system phase of the architecture operation
// ---------------------------------------------------------------------------------------------

const SYSTEM_MAX_ATTEMPTS = 2;
const SYSTEM_TIMEOUT_MS = 480_000;
const UNITS_PER_LAYER_IN_PROMPT = 14;

/** Units of a layer for the prompt: those with runtime facts or entry points first, so the evidence that matters fits. */
function promptUnits(ctx: SystemContext, layer: SystemContext["layers"][number]) {
  const byId = new Map(ctx.units.map((u) => [u.id, u]));
  const weight = (id: string) => {
    const u = byId.get(id);
    const r = u?.runtime;
    return (u?.entryKind ? 4 : 0) + (r?.serves?.length ?? 0) * 2 + (r?.calls?.length ?? 0) * 2 + (r?.stores?.length ?? 0) + (r?.background?.length ?? 0) + (r?.messages?.length ?? 0) + (r?.trust?.length ?? 0);
  };
  return [...layer.units]
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, UNITS_PER_LAYER_IN_PROMPT)
    .map((id) => byId.get(id))
    .filter((u): u is SystemContext["units"][number] => Boolean(u))
    .map((u) => ({
      id: u.id,
      title: u.title,
      files: u.files.slice(0, 3),
      ...(u.doc ? { doc: u.doc.slice(0, 200) } : {}),
      ...(u.entryKind ? { entryKind: u.entryKind } : {}),
      ...(u.externalSystems ? { externalSystems: u.externalSystems } : {}),
      ...(u.runtime ? { runtime: u.runtime } : {})
    }));
}

export function renderSystemPrompt(
  ctx: SystemContext,
  skillMarkdown: string,
  languageInstruction: string,
  attempt: number,
  priorProblems: readonly string[]
): string {
  const limits = SYSTEM_LIMITS;
  const input = {
    language: ctx.language,
    repoName: ctx.repoName,
    ...(ctx.projectPurpose ? { projectPurpose: ctx.projectPurpose } : {}),
    components: ctx.layers.map((l) => ({ id: l.id, name: l.name, purpose: l.purpose, units: promptUnits(ctx, l) })),
    ...(ctx.runtime ? { runtime: ctx.runtime } : {}),
    ...(ctx.designDocs && ctx.designDocs.length > 0 ? { designDocs: ctx.designDocs } : {})
  };
  const lines = [
    "# Mission",
    "Draw this system the way its own authors would at the top of their design doc, in a \"system at a glance\" diagram: the people and systems that start work, the main running parts, where data is kept, the outside services it calls, the boundaries the parts run in, and arrows that say what flows. Then tell its central flow (the life of one request) as a numbered sequence. Success: a newcomer who reads only this picture understands how a request travels through the system and where each part runs, as fast as from the authors' own diagram.",
    "",
    "# Skill: molecode-system-picture",
    skillMarkdown,
    "",
    "# Language",
    languageInstruction,
    "",
    "# Instructions",
    `1. Read the JSON input on the last line (attempt ${attempt} of ${SYSTEM_MAX_ATTEMPTS}). \`components\` are the accepted top-level layers, with the units each holds and what the code says each unit does at run time (\`runtime\`: the processes it runs in, routes it serves, calls it makes, stores it uses, background work, where it checks trust). \`runtime\` at the top is the whole system: its processes, the resources its app host or templates declare, how the host wires them, unit-to-unit calls (\`unitLinks\`), outside hosts, and routes nothing in the repository calls (\`calledFromOutside\`: something outside does). ${ctx.designDocs?.length ? "`designDocs` are the authors' own design docs: use their names for the parts when the code agrees, and when the code says something else, say so in `docNotes`." : "There are no design docs: the code is the only evidence."} You may open files in the repository when the evidence is not enough.`,
    `2. Actors (at most ${limits.actors}): who or what starts work: people, other systems, operators or CI. Find them from the ways in: routes called from outside, screens, commands, schedules, and who checks whose identity.`,
    `3. Stores (at most ${limits.stores}) and outside services (at most ${limits.externals}): where data is kept (databases, containers, blobs, queues) and services outside this code it calls (models, cloud APIs, proxies). Name each in plain words a newcomer recognises, keeping the product it is when the code names one (\"Orders database (PostgreSQL)\", \"Uploaded photos\", \"Subscriber webhooks\"); never a variable, setting, path or class name. Group what is one store to the reader (one database, not each of its tables). List in \`units\` the units that talk to it. When the same messages or topics are published and consumed in several places, draw the message hub they pass through (the event bus or broker) as a store, with its publishers and consumers in \`units\`, rather than a tangle of arrows between every publisher and consumer.`,
    `4. Zones (at most ${limits.zones}): the boundaries the parts run in when the system is deployed, such as a process, a container, a region or a trust boundary, read from the processes, containers, infrastructure templates and where identity is checked, and named for what they are there (a zone the deployment facts do not show is dropped); a local development host is not a boundary of the running system. Zones may nest (\`parentId\`). Put components, stores and outside services in them with \`placement\` (id -> zone id). Leave a part outside every zone when no boundary holds it.`,
    `5. Links (at most ${limits.links}): the main runtime path, as the authors' first diagram would draw it: about 10 to 15 boxes in all, so leave out parts that are not on that path (a separate product sharing the repository, side tools, telemetry). Each link is { from, to, label, async? } between ids of components, actors, stores and outside services, with a label of 2 to 5 plain words saying what flows (\"place an order\", \"reads and writes\", \"authorized request\"); \`async\` for background or fire-and-forget work. Leave out arrows that only share code. Every arrow must be backed by the code in its direction: a call in \`unitLinks\` or between the components' units, the host's wiring, an entry point (for an actor), a unit that uses the store or service (for a message hub, a part that publishes to it or subscribes through it), or (from an outside service into a component) a route of that component that service calls, such as its webhook or callback. Its label must say no more than that evidence: a label that deletes or saves over routes that only read is dropped, and so are arrows the code does not back.`,
    `6. Central flow: { title, steps } telling the system's most important request from start to finish as ${limits.flowSteps[0]} to ${limits.flowSteps[1]} steps, each { from, to, label, units } where from and to are ids above, label says what is sent or done, held to the same evidence as an arrow (a step may go from a part to itself), and \`units\` are the units of from or to that do it.`,
    `7. Names are at most ${limits.nameLength} characters, labels at most ${limits.labelLength} (steps ${limits.stepLabelLength}). Write them in the requested language; keep product, cloud and code names as written.`,
    '8. Reply with ONLY valid JSON, written once: { "actors": [{ "id", "name", "purpose" }], "stores": [{ "id", "name", "purpose", "units" }], "externals": [{ "id", "name", "purpose", "units" }], "zones": [{ "id", "name", "parentId"? }], "placement": { id: zoneId }, "links": [{ "from", "to", "label", "async"? }], "centralFlow": { "title", "steps": [{ "from", "to", "label", "units" }] }, "docNotes": [string] }. Ids are kebab-case and must not repeat a component id. Do not run tools to check it: the host checks it, repairs slips and drops anything the code does not back.'
  ];
  if (priorProblems.length > 0) {
    lines.push("", "# Previous answer rejected", ...priorProblems.map((p) => `- ${p}`));
  }
  lines.push("", JSON.stringify(input));
  return lines.join("\n");
}

export type SystemPromptRunner = (prompt: string, options?: { timeoutMs?: number }) => Promise<{ text: string; provider?: string }>;

/**
 * Asks the model for the system picture around an accepted top level. Never throws; returns null
 * when no answer could be used, and the caller then draws the picture from the runtime facts alone.
 */
export async function runSystemPhase(
  ctx: SystemContext,
  runner: SystemPromptRunner,
  options: {
    skillMarkdown: string;
    languageInstruction: string;
    parse: (text: string) => Record<string, unknown> | null;
    log?: (message: string) => void;
    beforeEachCall?: () => Promise<boolean>;
    timeoutMs?: number;
  }
): Promise<SystemDraft | null> {
  const log = options.log ?? (() => undefined);
  let problems: string[] = [];
  // A usable picture that lacked its central flow: kept while one more attempt tries to add it.
  let fallback: SystemDraft | null = null;
  for (let attempt = 1; attempt <= SYSTEM_MAX_ATTEMPTS; attempt += 1) {
    if (options.beforeEachCall && !(await options.beforeEachCall())) return fallback;
    const startedAt = Date.now();
    try {
      const prompt = renderSystemPrompt(ctx, options.skillMarkdown, options.languageInstruction, attempt, problems);
      const completion = await runner(prompt, { timeoutMs: options.timeoutMs ?? SYSTEM_TIMEOUT_MS });
      const verdict = validateSystemSubmission(ctx, options.parse(completion.text));
      const repaired = Object.entries(verdict.repairCounts)
        .map(([k, n]) => `${k}×${n}`)
        .join(", ");
      log(
        `system picture attempt ${attempt}: ${verdict.approved ? "accepted" : "rejected"} after ${Date.now() - startedAt}ms;` +
          ` prompt ${prompt.length} chars, answer ${completion.text.length} chars` +
          (verdict.draft ? `; ${verdict.draft.links.length} arrows, ${verdict.draft.centralFlow?.steps.length ?? 0} steps` : "") +
          (repaired ? `; repaired in code: ${repaired}` : "")
      );
      if (verdict.approved && verdict.draft && verdict.improve?.length && attempt < SYSTEM_MAX_ATTEMPTS) {
        fallback = verdict.draft;
        problems = verdict.improve;
        continue;
      }
      if (verdict.approved) return verdict.draft;
      problems = verdict.problems;
    } catch (err) {
      problems = [err instanceof Error ? err.message : "Model completion failed."];
      log(`system picture attempt ${attempt}: failed after ${Date.now() - startedAt}ms`);
    }
  }
  return fallback;
}
