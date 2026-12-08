#!/usr/bin/env node
// Deterministically generates a large synthetic TypeScript repository for the
// performance harness: ~200 entrypoint flows, ~1500 modules, cross-flow calls,
// nested service chains and a git history with a feature-branch diff.
//
// Usage: node scripts/gen-large-repo.mjs [outDir] [--seed <n>] [--domains <n>]
// `--domains 8` makes a ~600-file repository (the perf gate's target-switch fixture).
// Prints the generated repository path on stdout.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const BASE_BRANCH = "main";
export const FEATURE_BRANCH = "feature/perf-diff";

const DOMAINS = [
  "Orders", "Payments", "Billing", "Inventory", "Shipping",
  "Catalog", "Customers", "Accounts", "Identity", "Notifications",
  "Reports", "Analytics", "Pricing", "Promotions", "Reviews",
  "Search", "Support", "Subscriptions", "Tax", "Fulfillment"
];

const ACTIONS = [
  "Create", "Update", "Cancel", "Approve", "Export", "Import", "Reconcile",
  "Archive", "Refund", "Sync", "Audit", "Publish", "Merge", "Split",
  "Transfer", "Verify"
];

const NOUNS = [
  "Ledger", "Quote", "Invoice", "Policy", "Batch", "Profile", "Ticket",
  "Session", "Snapshot", "Score", "Plan", "Workflow", "Allocation",
  "Settlement", "Window", "Balance", "Contract", "Bundle", "Voucher", "Manifest"
];

const VERBS = [
  "submit", "calculate", "approve", "reconcile", "persist", "load",
  "publish", "allocate", "settle", "verify", "transform", "archive"
];

/** Entry kinds and how many flows of each kind to generate (total 200). */
const ENTRY_MIX = [
  { kind: "http", count: 60 },
  { kind: "cli", count: 40 },
  { kind: "ui", count: 40 },
  { kind: "mcp", count: 30 },
  { kind: "event", count: 30 }
];

// 20 domains x 55 modules + 200 entrypoints + 200 use cases = 1500 modules.
const PER_DOMAIN = { services: 15, models: 17, repositories: 13, gateways: 5, shared: 5 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function camel(name) {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

function relImport(fromFile, toFile) {
  let rel = path.posix.relative(path.posix.dirname(fromFile), toFile).replace(/\.tsx?$/, ".js");
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

function buildModel(seed, domainCount = DOMAINS.length) {
  const domains = DOMAINS.slice(0, Math.max(1, Math.min(DOMAINS.length, domainCount)));
  // Fewer domains, proportionally fewer flows: every flow still gets its own domain and action.
  const entryMix = ENTRY_MIX.map((e) => ({ ...e, count: Math.round((e.count * domains.length) / DOMAINS.length) }));
  const rnd = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const pickN = (arr, n) => {
    const copy = [...arr];
    const out = [];
    while (out.length < n && copy.length > 0) {
      out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
    }
    return out;
  };

  /** @type {Map<string, any>} */
  const modules = new Map();
  const byKind = { service: [], model: [], repository: [], gateway: [], shared: [], usecase: [], entry: [] };
  const add = (mod) => {
    modules.set(mod.name, mod);
    byKind[mod.kind].push(mod);
    return mod;
  };

  for (const domain of domains) {
    const lower = domain.toLowerCase();
    for (let i = 0; i < PER_DOMAIN.shared; i++) {
      const name = `${domain}${NOUNS[i]}Format`;
      add({ kind: "shared", domain, name, file: `src/shared/${lower}/${name}.ts`, deps: [] });
    }
    for (let i = 0; i < PER_DOMAIN.repositories; i++) {
      const name = `${domain}${NOUNS[i]}Repository`;
      add({ kind: "repository", domain, name, file: `src/repositories/${lower}/${name}.ts`, deps: [] });
    }
    for (let i = 0; i < PER_DOMAIN.gateways; i++) {
      const name = `${domain}${NOUNS[NOUNS.length - 1 - i]}Gateway`;
      add({ kind: "gateway", domain, name, file: `src/gateways/${lower}/${name}.ts`, deps: [] });
    }
    for (let i = 0; i < PER_DOMAIN.models; i++) {
      const name = `${domain}${NOUNS[i]}Model`;
      add({ kind: "model", domain, name, file: `src/domain/${lower}/${name}.ts`, deps: [] });
    }
    for (let i = 0; i < PER_DOMAIN.services; i++) {
      const name = `${domain}${NOUNS[i]}Service`;
      add({ kind: "service", domain, name, file: `src/services/${lower}/${name}.ts`, deps: [], tier: i });
    }
  }

  const ofDomain = (kind, domain) => byKind[kind].filter((m) => m.domain === domain);

  for (const model of byKind.model) {
    model.deps = pickN(ofDomain("shared", model.domain), 1 + Math.floor(rnd() * 2));
  }
  for (const repo of byKind.repository) {
    repo.deps = pickN(ofDomain("shared", repo.domain), 1);
  }
  for (const svc of byKind.service) {
    const deps = [
      ...pickN(ofDomain("model", svc.domain), 1 + Math.floor(rnd() * 2)),
      ...pickN(ofDomain("repository", svc.domain), 1)
    ];
    if (rnd() < 0.3) deps.push(pick(ofDomain("gateway", svc.domain)));
    // Nested service chains: only call a deeper tier to stay acyclic (depth up to ~5).
    const deeper = byKind.service.filter((s) => s.tier > svc.tier && s.tier <= svc.tier + 4);
    if (deeper.length > 0 && rnd() < 0.55) {
      const sameDomain = deeper.filter((s) => s.domain === svc.domain);
      deps.push(rnd() < 0.7 && sameDomain.length > 0 ? pick(sameDomain) : pick(deeper));
    }
    svc.deps = deps;
  }

  const combos = [];
  for (const action of ACTIONS) for (const domain of domains) combos.push({ domain, action });
  const ordered = pickN(combos, combos.length);
  let cursor = 0;
  for (const { kind, count } of entryMix) {
    for (let i = 0; i < count; i++) {
      const { domain, action } = ordered[cursor++];
      const lower = domain.toLowerCase();
      const base = `${domain}${action}`;
      const entry = { kind: "entry", entryKind: kind, domain, deps: [] };
      if (kind === "http") Object.assign(entry, { name: `${base}Controller`, file: `src/controllers/${lower}/${base}Controller.ts` });
      if (kind === "cli") Object.assign(entry, { name: `${base}Command`, file: `src/server/commands/${lower}/${base}Command.ts` });
      if (kind === "ui") Object.assign(entry, { name: `${base}Page`, file: `src/ui/pages/${lower}/${base}Page.tsx` });
      if (kind === "mcp") Object.assign(entry, { name: `${base}Tool`, file: `src/mcp/tools/${lower}/${base}Tool.ts` });
      if (kind === "event") Object.assign(entry, { name: `${base}Consumer`, file: `src/workers/${lower}/${base}Consumer.ts` });
      // Clean-architecture use case between the entrypoint and the services, so services
      // always have an application-layer caller and stay steps rather than standalone flows.
      const useCase = {
        kind: "usecase", domain, name: `${base}UseCase`,
        file: `src/usecases/${lower}/${base}UseCase.ts`,
        deps: pickN(ofDomain("service", domain).filter((s) => s.tier < 8), 1 + Math.floor(rnd() * 2))
      };
      if (rnd() < 0.35) useCase.deps.push(pick(byKind.service.filter((s) => s.domain !== domain && s.tier < 6)));
      add(useCase);
      entry.deps = [useCase];
      add(entry);
    }
  }

  // Every service, model and repository gets at least one non-entrypoint caller.
  const callers = new Set([...modules.values()].flatMap((m) => m.deps.map((d) => d.name)));
  for (const svc of byKind.service.filter((s) => !callers.has(s.name))) {
    const upstream = byKind.service.filter((s) => s.domain === svc.domain && s.tier < svc.tier);
    const owner = upstream.length > 0 ? pick(upstream) : pick(byKind.usecase.filter((u) => u.domain === svc.domain));
    owner.deps.push(svc);
    callers.add(svc.name);
  }
  for (const leaf of [...byKind.model, ...byKind.repository, ...byKind.gateway]) {
    if (callers.has(leaf.name)) continue;
    pick(ofDomain("service", leaf.domain)).deps.push(leaf);
    callers.add(leaf.name);
  }

  // Cross-flow calls: an entrypoint delegating to an earlier HTTP flow (acyclic by index).
  const httpEntries = byKind.entry.filter((e) => e.entryKind === "http");
  byKind.entry.forEach((entry, index) => {
    if (entry.entryKind === "ui" || index === 0 || rnd() >= 0.25) return;
    const earlier = httpEntries.filter((h) => byKind.entry.indexOf(h) < index);
    if (earlier.length > 0) entry.deps.push(pick(earlier));
  });

  return { modules, byKind, rnd, pick, pickN, domains };
}

const ENTRY_HANDLERS = { http: "handleRequest", cli: "execute", mcp: "invokeTool", event: "consumeMessage", ui: "render" };

function methodNamesFor(mod) {
  if (mod.kind === "entry") return [ENTRY_HANDLERS[mod.entryKind]];
  if (mod.kind === "usecase") return ["run"];
  const seed = [...mod.name].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const first = VERBS[seed % VERBS.length];
  const second = VERBS[(seed >> 3) % VERBS.length];
  const subject = mod.name.replace(/(Service|Model|Repository|Gateway|Format)$/, "");
  const names = [`${first}${subject}`];
  if (second !== first) names.push(`${second}${subject}`);
  return names;
}

function callExpression(dep) {
  return `${camel(dep.name)}.${methodNamesFor(dep)[0]}(input)`;
}

function renderClassModule(mod, variant) {
  const lines = [];
  for (const dep of mod.deps) {
    lines.push(`import { ${dep.name} } from "${relImport(mod.file, dep.file)}";`);
  }
  if (lines.length > 0) lines.push("");
  const methods = methodNamesFor(mod);
  lines.push(`/// ${mod.name} owns the ${mod.domain.toLowerCase()} ${mod.kind} responsibilities.`);
  lines.push(`export class ${mod.name} {`);
  if (mod.deps.length > 0) {
    const params = mod.deps.map((d) => `private readonly ${camel(d.name)}: ${d.name}`).join(", ");
    lines.push(`  constructor(${params}) {}`);
    lines.push("");
  }
  methods.forEach((method, index) => {
    lines.push(`  async ${method}(input: Record<string, unknown>): Promise<Record<string, unknown>> {`);
    lines.push(`    if (!input || Object.keys(input).length === 0) {`);
    lines.push(`      throw new Error("${mod.name}.${method} requires a non-empty payload");`);
    lines.push(`    }`);
    const ownDeps = mod.deps.filter((_, i) => i % methods.length === index);
    for (const dep of ownDeps) {
      lines.push(`    await this.${callExpression(dep)};`);
    }
    if (mod.kind === "gateway") {
      lines.push(`    const response = await fetch("https://${mod.domain.toLowerCase()}.partner.example/api/${method}");`);
      lines.push(`    return { ...input, status: response.status };`);
    } else if (mod.kind === "repository") {
      lines.push(`    const rows = this.cache.get(String(input.id)) ?? [];`);
      lines.push(`    this.cache.set(String(input.id), [...rows, input]);`);
      lines.push(`    return { ...input, stored: rows.length + 1 };`);
    } else {
      lines.push(`    const total = Number(input.amount ?? 0) * ${(index + 2) * 3};`);
      lines.push(`    return { ...input, total, handledBy: "${mod.name}"${variant ? `, revision: ${variant}` : ""} };`);
    }
    lines.push(`  }`);
    lines.push("");
  });
  if (variant) {
    lines.push(`  async revise${mod.name.replace(/(Service|Model|Repository|Gateway|Format)$/, "")}(input: Record<string, unknown>): Promise<Record<string, unknown>> {`);
    lines.push(`    if (Number(input.amount ?? 0) > ${variant * 100}) {`);
    lines.push(`      throw new Error("${mod.name} revision ${variant} rejects oversized payloads");`);
    lines.push(`    }`);
    lines.push(`    return this.${methods[0]}(input);`);
    lines.push(`  }`);
    lines.push("");
  }
  if (mod.kind === "repository") {
    lines.push(`  private readonly cache = new Map<string, Record<string, unknown>[]>();`);
  }
  lines.push(`}`);
  return lines.join("\n") + "\n";
}

function renderEntryModule(mod, variant) {
  const imports = mod.deps.map((d) => `import { ${d.name} } from "${relImport(mod.file, d.file)}";`);
  if (mod.entryKind === "ui") {
    const body = mod.deps
      .map((d) => `  const ${camel(d.name)} = new ${d.name}();\n  void ${callExpression(d)};`)
      .join("\n");
    return `${imports.join("\n")}

/// ${mod.name} lets a user ${mod.name.replace(/Page$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} from the browser.
export function ${mod.name}() {
  const input: Record<string, unknown> = { amount: ${variant ?? 1}, source: "ui" };
${body}
  return input;
}
`;
  }
  const params = mod.deps.map((d) => `private readonly ${camel(d.name)}: ${d.name}`).join(", ");
  const calls = mod.deps.map((d) => `    await this.${callExpression(d)};`).join("\n");
  let header = "";
  let handler = "handle";
  let preamble = "";
  if (mod.entryKind === "http") {
    handler = "handleRequest";
    header = `/// HTTP route POST /api/${mod.domain.toLowerCase()}/${mod.name.replace(/Controller$/, "").toLowerCase()}`;
  } else if (mod.entryKind === "cli") {
    handler = "execute";
    header = `/// CLI command: app ${mod.name.replace(/Command$/, "").replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase()}`;
    preamble = `    const args = process.argv.slice(2);\n    input.args = args;\n`;
  } else if (mod.entryKind === "mcp") {
    handler = "invokeTool";
    header = `/// MCP tool registered with the agent McpServer ("tools/call").`;
  } else if (mod.entryKind === "event") {
    handler = "consumeMessage";
    header = `/// Event consumer for the ${mod.domain.toLowerCase()} topic.`;
  }
  const revision = variant
    ? `    if (Number(input.amount ?? 0) > ${variant * 50}) {\n      throw new Error("${mod.name} rejects oversized payloads (rev ${variant})");\n    }\n`
    : "";
  return `${imports.join("\n")}

${header}
export class ${mod.name} {
  constructor(${params}) {}

  async ${handler}(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!input) {
      throw new Error("${mod.name} received an empty request");
    }
${preamble}${revision}${calls}
    return { ok: true, handledBy: "${mod.name}" };
  }
}
`;
}

function render(mod, variant) {
  return mod.kind === "entry" ? renderEntryModule(mod, variant) : renderClassModule(mod, variant);
}

function writeModule(root, mod, variant) {
  const abs = path.join(root, ...mod.file.split("/"));
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, render(mod, variant));
}

function git(root, args) {
  execFileSync("git", args, { cwd: root, stdio: ["ignore", "ignore", "pipe"] });
}

/**
 * Generates the synthetic repository.
 * @param {{ outDir?: string, seed?: number, domains?: number }} [options]
 * @returns {{ repoDir: string, baseBranch: string, featureBranch: string, stats: Record<string, number> }}
 */
export function generateLargeRepo(options = {}) {
  const seed = options.seed ?? 20261207;
  const repoDir = options.outDir ?? fs.mkdtempSync(path.join(os.tmpdir(), "molecode-perf-repo-"));
  fs.mkdirSync(repoDir, { recursive: true });

  const { modules, byKind, pickN, domains } = buildModel(seed, options.domains);

  git(repoDir, ["init", "-q", "-b", BASE_BRANCH]);
  git(repoDir, ["config", "user.name", "MoleCode Perf"]);
  git(repoDir, ["config", "user.email", "perf@molecode.dev"]);
  git(repoDir, ["config", "commit.gpgsign", "false"]);
  git(repoDir, ["config", "core.autocrlf", "false"]);

  fs.writeFileSync(path.join(repoDir, "package.json"), JSON.stringify({ name: "perf-mega-platform", version: "1.0.0", type: "module" }, null, 2) + "\n");
  fs.writeFileSync(path.join(repoDir, "README.md"), "# Perf Mega Platform\n\nSynthetic repository generated by scripts/gen-large-repo.mjs.\n");
  for (const mod of modules.values()) writeModule(repoDir, mod);
  git(repoDir, ["add", "-A"]);
  git(repoDir, ["commit", "-q", "-m", "Initial platform with 200 entrypoint flows"]);

  git(repoDir, ["checkout", "-q", "-b", FEATURE_BRANCH]);

  // Change layer content: deleted models (callers rewritten), modified modules, new flows.
  const deleted = pickN(byKind.model, 10);
  const deletedNames = new Set(deleted.map((m) => m.name));
  const rewired = [];
  for (const mod of modules.values()) {
    const kept = mod.deps.filter((d) => !deletedNames.has(d.name));
    if (kept.length !== mod.deps.length) {
      mod.deps = kept;
      rewired.push(mod);
    }
  }
  for (const mod of deleted) fs.rmSync(path.join(repoDir, ...mod.file.split("/")));

  const modified = [
    ...new Set([...rewired, ...pickN(byKind.service, 40), ...pickN(byKind.entry, 25), ...pickN(byKind.repository, 15)])
  ];
  modified.forEach((mod, index) => writeModule(repoDir, mod, (index % 7) + 2));

  const added = [];
  domains.slice(0, 10).forEach((domain, index) => {
    const lower = domain.toLowerCase();
    const repo = byKind.repository.find((r) => r.domain === domain);
    const model = byKind.model.find((m) => m.domain === domain && !deletedNames.has(m.name));
    const svc = { kind: "service", domain, name: `${domain}FraudShieldService`, file: `src/services/${lower}/${domain}FraudShieldService.ts`, deps: [model, repo] };
    const useCase = {
      kind: "usecase", domain, name: `${domain}FraudShieldUseCase`,
      file: `src/usecases/${lower}/${domain}FraudShieldUseCase.ts`,
      deps: [svc, byKind.service.find((s) => s.domain === domain)]
    };
    const ctrl = {
      kind: "entry", entryKind: "http", domain, name: `${domain}FraudShieldController`,
      file: `src/controllers/${lower}/${domain}FraudShieldController.ts`,
      deps: [useCase]
    };
    added.push(svc, useCase, ctrl);
    for (const mod of [svc, useCase, ctrl]) writeModule(repoDir, mod, index + 1);
  });
  git(repoDir, ["add", "-A"]);
  git(repoDir, ["commit", "-q", "-m", "Add fraud shield flows and revise payload limits"]);

  return {
    repoDir,
    baseBranch: BASE_BRANCH,
    featureBranch: FEATURE_BRANCH,
    stats: {
      modules: modules.size,
      entrypoints: byKind.entry.length,
      modified: modified.length,
      added: added.length,
      deleted: deleted.length
    }
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const seedIndex = args.indexOf("--seed");
  const seed = seedIndex >= 0 ? Number.parseInt(args[seedIndex + 1], 10) : undefined;
  const domainsIndex = args.indexOf("--domains");
  const domains = domainsIndex >= 0 ? Number.parseInt(args[domainsIndex + 1], 10) : undefined;
  const outDir = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--seed" && args[i - 1] !== "--domains");
  const result = generateLargeRepo({ outDir: outDir ? path.resolve(outDir) : undefined, seed, domains });
  process.stderr.write(`Generated ${JSON.stringify(result.stats)} (${result.baseBranch}...${result.featureBranch})\n`);
  process.stdout.write(`${result.repoDir}\n`);
}
