import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { collectRuntimeFacts, hasRuntimeFacts, routeMatches, waysIn, type RuntimeFacts } from "../src/core/runtime-facts.js";
import { runCmd } from "../src/core/git-utils.js";
import { runSystemPhase, summarizeRuntime, validateSystemSubmission, type SystemContext } from "../src/core/system-picture.js";
import type { ArchitectureModel } from "../src/core/types.js";
import type { ArchitectureEvidence } from "../src/core/architecture-model.js";
import { CARD_MARK_RISE, layoutSystemPicture, liveSystemHover, systemPathD } from "../src/ui/systemLayout.js";
import { forgetSystemPictureFailure, loadCachedArchitecture, refineArchitectureWithAi, systemFingerprintOf, systemPictureState } from "../src/core/architecture-operation.js";
import { MoleCodeEngine } from "../src/core/engine.js";
import { collectArchitectureEvidence, EXTERNAL_SYSTEM_LABELS } from "../src/core/architecture-model.js";
import { writeAspireNamesRepo } from "./fixtures/aspire-names.js";
import { scriptedShopModel, writeShopRepo } from "./fixtures/shop-system.js";

const dirs: string[] = [];
async function shop(withDesignDoc = false): Promise<string> {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-shop-")));
  dirs.push(dir);
  return writeShopRepo(dir, { withDesignDoc });
}
afterAll(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe("Runtime facts read from code", () => {
  async function gitRepo(files: Record<string, string>): Promise<string> {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-facts-")));
    dirs.push(dir);
    for (const [rel, body] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), body);
    }
    await runCmd("git", ["init", "-b", "main"], dir);
    await runCmd("git", ["add", "-A"], dir);
    return dir;
  }

  it("finds the processes, routes, calls, stores and wiring of a multi-process system", async () => {
    const facts = await collectRuntimeFacts(await shop());
    const unit = (name: string) => facts.units.find((u) => u.name === name)!;

    expect(unit("Shop.Api")).toMatchObject({ kind: "web", hostName: "order-api" });
    expect(unit("Shop.Fulfilment")).toMatchObject({ kind: "worker", hostName: "fulfilment" });
    expect(unit("storefront")).toMatchObject({ kind: "ui", hostName: "storefront" });
    expect(unit("Shop.AppHost").kind).toBe("host");

    // Route constants and C# interpolation ({{ }} are literal braces) resolve to the real path.
    expect(facts.endpoints).toEqual(
      expect.arrayContaining([
        { file: "src/Shop.Api/OrderEndpoints.cs", method: "POST", path: "/orders", auth: "required" },
        { file: "src/Shop.Api/OrderEndpoints.cs", method: "GET", path: "/orders/{orderId}", auth: "required" },
        expect.objectContaining({ file: "src/Shop.Payments/Program.cs", method: "POST", path: "/payments/charge" })
      ])
    );
    // The storefront's fetch reaches the API's route; the worker reaches payments through its generated client.
    expect(facts.calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ file: "ui/storefront/src/orders.ts", via: "http", path: "/orders", servedBy: "src/Shop.Api/OrderEndpoints.cs" }),
        expect.objectContaining({ file: "src/Shop.Fulfilment/FulfilmentWorker.cs", via: "client", service: "src/Shop.Payments" }),
        expect.objectContaining({ file: "src/Shop.Payments/PaymentGateway.cs", host: "api.cardnetwork.net" })
      ])
    );
    expect(facts.messages).toEqual(
      expect.arrayContaining([
        { file: "src/Shop.Api/OrderBook.cs", topic: "OrderPlacedEvent", role: "publishes" },
        { file: "src/Shop.Fulfilment/FulfilmentWorker.cs", topic: "OrderPlacedEvent", role: "consumes" }
      ])
    );
    expect(facts.stores).toContainEqual({ file: "src/Shop.Api/OrderBook.cs", kind: "cosmos container", name: "orders" });
    expect(facts.workers).toContainEqual({ file: "src/Shop.Fulfilment/FulfilmentWorker.cs", kind: "background", name: "FulfilmentWorker" });
    // The app host declares the database with its container, and wires the processes to them.
    expect(facts.resources.find((r) => r.name === "orders")).toMatchObject({ kind: "container", parent: "cosmos/orders-db" });
    expect(facts.resources.find((r) => r.id === "cosmos")?.usedBy).toEqual(["src/Shop.Api"]);
    expect(facts.hostLinks).toEqual(
      expect.arrayContaining([
        { from: "src/Shop.Fulfilment", to: "src/Shop.Payments" },
        { from: "ui/storefront", to: "src/Shop.Api" }
      ])
    );
  });

  it("lists each way in by kind: route groups only outside code calls, consumed messages, workers", async () => {
    const ways = waysIn(await collectRuntimeFacts(await shop()));
    // The storefront places orders and the worker calls payments: only reading an order comes from outside.
    expect(ways.filter((w) => w.kind === "http")).toEqual([
      { kind: "http", group: "/orders", handlers: ["src/Shop.Api/OrderEndpoints.cs"], evidence: "GET /orders/{orderId}" }
    ]);
    expect(ways).toEqual(
      expect.arrayContaining([
        { kind: "message", group: "OrderPlacedEvent", handlers: ["src/Shop.Fulfilment/FulfilmentWorker.cs"], evidence: "consumes OrderPlacedEvent" },
        { kind: "background", group: "FulfilmentWorker", handlers: ["src/Shop.Fulfilment/FulfilmentWorker.cs"], evidence: "background FulfilmentWorker" }
      ])
    );
  });

  it("matches a call to a route only on its literal segments", () => {
    expect(routeMatches("/stores/{storeId}/orders", "/stores/{storeId:guid}/orders")).toBe(true);
    expect(routeMatches("/stores/{id}/orders", "/api/stores/{storeId}/orders")).toBe(true);
    expect(routeMatches("/orders/{id}", "/stores/{storeId}/orders/{orderId}")).toBe(false);
    // A call relative to a base address with one word could be any route.
    expect(routeMatches("/{id}/files", "/agents/{agentName}")).toBe(false);
    expect(routeMatches("/files", "/stores/{id}/files")).toBe(false);
    expect(routeMatches("/orders", "/orders")).toBe(true);
  });

  it("reads a pull request's commit, not the working tree, and the working tree only for a working target", async () => {
    const repo = await shop();
    const commit = (await runCmd("git", ["rev-parse", "HEAD"], repo)).stdout.trim();
    const routes = path.join(repo, "src/Shop.Contracts/ShopRoutes.cs");
    fs.writeFileSync(routes, fs.readFileSync(routes, "utf8").replace('Orders = "/orders"', 'Orders = "/baskets"'));
    fs.writeFileSync(path.join(repo, "src/Shop.Api/HealthEndpoints.cs"), 'public static class Health { public static void Map(WebApplication app) => app.MapGet("/health", () => "ok"); }\n');
    const routesOf = (facts: RuntimeFacts) => facts.endpoints.map((e) => `${e.method} ${e.path}`);

    const committed = routesOf(await collectRuntimeFacts(repo, { revision: commit }));
    expect(committed).toContain("POST /orders");
    expect(committed).not.toContain("POST /baskets");
    expect(committed).not.toContain("GET /health");

    const working = routesOf(await collectRuntimeFacts(repo, { revision: "WORKING" }));
    expect(working).toEqual(expect.arrayContaining(["POST /baskets", "GET /health"]));
    expect(working).not.toContain("POST /orders");
  });

  it("never reads through a link that points outside the repository", async () => {
    const repo = await shop();
    const outside = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-outside-")));
    dirs.push(outside);
    fs.writeFileSync(path.join(outside, "Secret.cs"), 'public static class Secret { public static void Map(WebApplication app) => app.MapGet("/secret", () => "x"); }\n');
    let linked = 0;
    try {
      fs.symlinkSync(path.join(outside, "Secret.cs"), path.join(repo, "src/Shop.Api/Secret.cs"), "file");
      linked += 1;
    } catch {
      /* creating file links needs extra rights on some Windows machines */
    }
    try {
      fs.symlinkSync(outside, path.join(repo, "src/Shop.Api/Linked"), process.platform === "win32" ? "junction" : "dir");
      linked += 1;
    } catch {
      /* no directory links here either */
    }
    if (linked === 0) return;
    const facts = await collectRuntimeFacts(repo);
    expect(facts.endpoints.map((e) => e.path)).not.toContain("/secret");
    expect(facts.endpoints.map((e) => e.path)).toContain("/orders");
  });

  it("takes calls only from HTTP client arguments, and leaves a call with the wrong verb unresolved", async () => {
    const repo = await shop();
    fs.writeFileSync(
      path.join(repo, "ui/storefront/src/history.ts"),
      `const ORDERS_LABEL = "/orders";
export function label(): string { return ORDERS_LABEL; }
export async function forget(id: string): Promise<void> {
  console.log("/orders");
  await fetch(\`/orders/\${id}\`, { method: "DELETE" });
}
`
    );
    const facts = await collectRuntimeFacts(repo);
    const calls = facts.calls.filter((c) => c.file === "ui/storefront/src/history.ts");
    expect(calls).toEqual([{ file: "ui/storefront/src/history.ts", via: "http", method: "DELETE", path: "/orders/{}" }]);
    // The real POST still reaches the API.
    expect(facts.calls).toContainEqual(expect.objectContaining({ file: "ui/storefront/src/orders.ts", method: "POST", servedBy: "src/Shop.Api/OrderEndpoints.cs" }));
  });

  it("matches a generated client whose name holds regular-expression characters", async () => {
    const repo = await gitRepo({
      "svc/package.json": JSON.stringify({ name: "pay[ments", dependencies: { express: "^4" } }),
      "svc/server.ts": 'app.post("/charge", handler);\n',
      "client/package.json": JSON.stringify({ name: "pay[ments-client" }),
      "client/index.ts": "export class PaymentsApi { charge(): void {} }\n",
      "app/package.json": JSON.stringify({ name: "shop-app" }),
      "app/main.ts": 'import { PaymentsApi } from "pay[ments-client";\nnew PaymentsApi().charge();\n'
    });
    const facts = await collectRuntimeFacts(repo);
    expect(facts.calls).toContainEqual({ file: "app/main.ts", via: "client", path: "pay[ments-client", service: "svc" });
  });

  it("reads manifests and source before tests when a repository has more files than the limit", async () => {
    const tests = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`app/case${i}.test.ts`, 'app.get("/fake", h);\n']));
    const repo = await gitRepo({
      ...tests,
      "service/package.json": JSON.stringify({ name: "orders", dependencies: { express: "^4" } }),
      "service/server.ts": 'app.get("/orders", list);\n'
    });
    const told: string[] = [];
    const facts = await collectRuntimeFacts(repo, { maxFiles: 3, log: (m) => told.push(m) });
    expect(facts.units.map((u) => u.name)).toEqual(["orders"]);
    expect(facts.endpoints).toContainEqual({ file: "service/server.ts", method: "GET", path: "/orders" });
    expect(told.join(" ")).toMatch(/left out 9\b/);
  });

  it("links a front end to the service its generated SDK's operations reach", async () => {
    const repo = await gitRepo({
      "server/package.json": JSON.stringify({ name: "agents-server", dependencies: { "@nestjs/core": "^10" } }),
      "server/src/agents.controller.ts": `@Controller("agents")
export class AgentsController {
  @Get()
  list() { return []; }
  @Post(":name/runs")
  start(@Param("name") name: string) { return name; }
}
`,
      "sdk/package.json": JSON.stringify({ name: "@acme/agents-sdk", description: "Generated client for the agents API" }),
      "sdk/src/client.ts": `// Code generated by TypeSpec. DO NOT EDIT.
export function listAvailableAgents(opts?: RequestOpts) {
  return runtime.fetchJson<Agent[]>("/agents", { ...opts });
}
export function startRun(name: string, opts?: RequestOpts) {
  return runtime.fetchJson<Run>(\`/agents/\${encodeURIComponent(name)}/runs\${QS.query({ wait: true })}\`, { ...opts, method: "POST" });
}
`,
      "ui/package.json": JSON.stringify({ name: "agents-ui", dependencies: { "@acme/agents-sdk": "workspace:*", vite: "^5" } }),
      "ui/src/agents.ts": `import { listAvailableAgents } from "@acme/agents-sdk";
const label = "/agents";
export const load = (signal: AbortSignal) => listAvailableAgents({ signal });
`,
      "ui/src/about.ts": "export const title = (s: { list(): void }) => s.list();\n"
    });
    const facts = await collectRuntimeFacts(repo);
    expect(facts.endpoints).toEqual(
      expect.arrayContaining([
        { file: "server/src/agents.controller.ts", method: "GET", path: "/agents" },
        { file: "server/src/agents.controller.ts", method: "POST", path: "/agents/:name/runs" }
      ])
    );
    expect(facts.calls.filter((c) => c.file.startsWith("ui/"))).toEqual([{ file: "ui/src/agents.ts", via: "client", path: "@acme/agents-sdk", service: "server" }]);
  });

  it("knows a plain library has no runtime facts", async () => {
    const repo = await gitRepo({ "package.json": JSON.stringify({ name: "left-pad" }), "index.js": "module.exports = (s) => s;\n" });
    expect(hasRuntimeFacts(await collectRuntimeFacts(repo))).toBe(false);
    expect(hasRuntimeFacts(await collectRuntimeFacts(await shop()))).toBe(true);
  });
});

describe("The system picture", () => {
  const context = (): SystemContext => ({
    language: "en",
    repoName: "shop",
    layers: [
      { id: "storefront", name: "Storefront", purpose: "Shows products.", units: ["ui"] },
      { id: "orders", name: "Order API", purpose: "Takes orders.", units: ["api"] },
      { id: "payments", name: "Payments", purpose: "Charges cards.", units: ["pay"] }
    ],
    units: [
      { id: "ui", title: "orders", files: ["ui/storefront/src/orders.ts"], uses: [], entryKind: "ui_action", runtime: { calls: ["POST /orders on unit api"] } },
      { id: "api", title: "order book", files: ["src/Shop.Api/OrderBook.cs"], uses: [], runtime: { serves: ["POST /orders"], stores: ["cosmos container orders"] } },
      { id: "pay", title: "payment gateway", files: ["src/Shop.Payments/PaymentGateway.cs"], uses: [], runtime: { serves: ["POST /payments/charge"] } }
    ],
    runtime: {
      processes: [],
      resources: [],
      hostWiring: [],
      unitLinks: [{ from: "ui", to: "api", via: "http", what: "POST /orders" }],
      outsideHosts: [],
      calledFromOutside: []
    }
  });

  it("keeps only arrows the code backs, and drops what no kept arrow reaches", () => {
    const verdict = validateSystemSubmission(context(), {
      actors: [{ id: "customer", name: "Customer", purpose: "Places orders." }],
      stores: [{ id: "orders-db", name: "Orders container", units: ["api"] }],
      externals: [{ id: "bank", name: "Payment network" }],
      zones: [{ id: "cloud", name: "Shop cloud" }, { id: "empty", name: "Nothing here" }],
      placement: { orders: "cloud", "orders-db": "cloud" },
      links: [
        { from: "customer", to: "storefront", label: "browses and buys" },
        { from: "storefront", to: "orders", label: "place order" },
        { from: "orders", to: "orders-db", label: "save order" },
        // No call, import or wiring connects these two: it is not drawn.
        { from: "storefront", to: "payments", label: "pays" },
        { from: "payments", to: "bank", label: "settles" }
      ],
      centralFlow: {
        title: "Placing an order",
        steps: [
          { from: "customer", to: "storefront", label: "Picks a product" },
          { from: "storefront", to: "orders", label: "Sends the order", units: ["ui", "pay"] },
          { from: "orders", to: "orders-db", label: "Saves it", units: ["api"] },
          { from: "storefront", to: "payments", label: "Pays" }
        ]
      }
    });

    expect(verdict.approved).toBe(true);
    expect(verdict.draft!.links.map((l) => `${l.from}>${l.to}:${l.evidence}`)).toEqual([
      "customer>storefront:entry",
      "storefront>orders:runtime",
      "orders>orders-db:client"
    ]);
    expect(verdict.draft!.externals).toEqual([]);
    expect(verdict.draft!.zones.map((z) => z.id)).toEqual(["cloud"]);
    // A step's code is only code of its two ends; an unbacked step is dropped.
    expect(verdict.draft!.centralFlow!.steps.map((s) => s.units ?? [])).toEqual([[], ["ui"], ["api"]]);
    expect(verdict.repairCounts).toMatchObject({ "link-ungrounded": 2, "external-unlinked": 1, "zone-empty": 1, "step-ungrounded": 1 });
  });

  it("sends back an answer with nothing the code backs", () => {
    const verdict = validateSystemSubmission(context(), { links: [{ from: "storefront", to: "payments", label: "pays" }] });
    expect(verdict.approved).toBe(false);
  });

  const unit = (ctx: SystemContext, id: string) => ctx.units.find((u) => u.id === id)!;
  const arrows = (ctx: SystemContext, links: unknown[], extra: Record<string, unknown> = {}) =>
    validateSystemSubmission(ctx, { links, ...extra }).draft!;

  it("keeps a store only when its units have evidence of the product it names", () => {
    const ctx = context();
    unit(ctx, "api").runtime = { serves: ["POST /orders"], stores: ["cache"] };
    unit(ctx, "api").externalSystems = ["Redis"];
    const verdict = validateSystemSubmission(ctx, {
      stores: [
        { id: "orders-db", name: "Orders database (PostgreSQL)", units: ["api"] },
        { id: "order-cache", name: "Order cache (Redis)", units: ["api"] }
      ],
      links: [
        { from: "orders", to: "orders-db", label: "save order" },
        { from: "orders", to: "order-cache", label: "keep recent orders" }
      ]
    });
    expect(verdict.draft!.stores.map((s) => s.id)).toEqual(["order-cache"]);
    expect(verdict.repairCounts["stores-claim-unbacked"]).toBe(1);
  });

  it("keeps a Hebrew store by the product it names in parentheses only when the evidence has it", () => {
    const hebrew = (resource: { name: string; kind: string }) => {
      const ctx = { ...context(), language: "he" as const };
      unit(ctx, "api").runtime = { runsIn: ["order-api (Shop.Api): web"], stores: ["database"] };
      ctx.runtime = { ...ctx.runtime!, resources: [{ ...resource, usedBy: ["order-api (Shop.Api)"] }] };
      return arrows(
        ctx,
        [
          { from: "orders", to: "orders-db", label: "שומר הזמנה" },
          { from: "orders", to: "files", label: "שומר קבצים" }
        ],
        { stores: [{ id: "orders-db", name: "מסד ההזמנות (PostgreSQL)", units: ["api"] }, { id: "files", name: "קבצים", units: ["api"] }] }
      ).stores.map((s) => s.id);
    };
    expect(hebrew({ name: "postgres", kind: "database" })).toEqual(["orders-db", "files"]);
    // Without postgres in the evidence only the store that names no product stands, on its unit's store evidence.
    expect(hebrew({ name: "redis", kind: "cache" })).toEqual(["files"]);
  });

  it("drops a step between two parts that no runtime evidence joins, even when it lists a unit", () => {
    const steps = [
      { from: "customer", to: "storefront", label: "Picks a product" },
      { from: "storefront", to: "orders", label: "Sends the order", units: ["ui"] },
      { from: "orders", to: "orders", label: "Books it", units: ["api"] },
      { from: "storefront", to: "payments", label: "Pays", units: ["ui"] },
      { from: "payments", to: "payments", label: "Charges", units: ["api"] }
    ];
    const verdict = validateSystemSubmission(context(), {
      actors: [{ id: "customer", name: "Customer" }],
      links: [
        { from: "customer", to: "storefront", label: "browses and buys" },
        { from: "storefront", to: "orders", label: "place order" }
      ],
      centralFlow: { title: "Placing an order", steps }
    });
    expect(verdict.draft!.centralFlow!.steps.map((s) => s.label)).toEqual(["Picks a product", "Sends the order", "Books it"]);
    expect(verdict.repairCounts["step-ungrounded"]).toBe(2);
  });

  it("does not draw an arrow that only an import backs", () => {
    const ctx = context();
    unit(ctx, "ui").uses = ["pay"];
    const draft = arrows(ctx, [
      { from: "storefront", to: "orders", label: "place order" },
      { from: "storefront", to: "payments", label: "pays" }
    ]);
    expect(draft.links.map((l) => `${l.from}>${l.to}`)).toEqual(["storefront>orders"]);
  });

  it("draws an arrow only the way the call goes", () => {
    const draft = arrows(context(), [
      { from: "storefront", to: "orders", label: "place order" },
      { from: "orders", to: "storefront", label: "order status" }
    ]);
    expect(draft.links.map((l) => `${l.from}>${l.to}`)).toEqual(["storefront>orders"]);
  });

  it("keeps async only on message work, and drops a label claiming a protocol the evidence does not show", () => {
    const ctx = context();
    ctx.runtime!.unitLinks.push({ from: "api", to: "pay", via: "message", what: "OrderPlacedEvent" });
    const verdict = validateSystemSubmission(ctx, {
      links: [
        { from: "storefront", to: "orders", label: "place order", async: true },
        { from: "storefront", to: "orders", label: "gRPC order call" },
        { from: "orders", to: "payments", label: "order placed", async: true }
      ]
    });
    expect(verdict.draft!.links.map((l) => `${l.from}>${l.to}:${l.async ?? false}`)).toEqual(["storefront>orders:false", "orders>payments:true"]);
    expect(verdict.repairCounts).toMatchObject({ "link-async-unbacked": 1, "link-label-contradicted": 1 });
  });

  it("places each part in one boundary its processes agree with", () => {
    const ctx = context();
    unit(ctx, "ui").runtime = { ...unit(ctx, "ui").runtime, runsIn: ["storefront: ui"] };
    unit(ctx, "api").runtime = { ...unit(ctx, "api").runtime, runsIn: ["order-api (Shop.Api): web"] };
    // Payments runs in the same process as the order API.
    unit(ctx, "pay").runtime = { ...unit(ctx, "pay").runtime, runsIn: ["order-api (Shop.Api): web"] };
    const draft = arrows(
      ctx,
      [
        { from: "storefront", to: "orders", label: "place order" },
        { from: "orders", to: "orders-db", label: "save order" }
      ],
      {
        stores: [{ id: "orders-db", name: "Orders container", units: ["api"] }],
        zones: [{ id: "browser", name: "Browser" }, { id: "server", name: "Order server" }, { id: "edge", name: "Edge" }],
        placement: { storefront: "browser", orders: ["server", "browser"], payments: "edge", "orders-db": "browser" }
      }
    );
    expect(draft.placement).toEqual({ storefront: "browser", orders: "server" });
    expect(draft.zones.map((z) => z.id)).toEqual(["browser", "server"]);
  });

  it("matches the app host's wiring on whole process names", () => {
    const wiredAs = (from: string) => {
      const ctx = context();
      unit(ctx, "ui").runtime = { ...unit(ctx, "ui").runtime, runsIn: ["web-admin: ui"] };
      unit(ctx, "pay").runtime = { ...unit(ctx, "pay").runtime, runsIn: ["payments: service"] };
      ctx.runtime!.hostWiring = [{ from, to: "payments" }];
      return arrows(ctx, [{ from: "storefront", to: "payments", label: "pays" }]).links.map((l) => l.evidence);
    };
    expect(wiredAs("web")).toEqual([]);
    expect(wiredAs("web-admin")).toEqual(["host"]);
  });

  it("grounds a store named by its host name in any language, by the resource that holds it", async () => {
    const facts = await collectRuntimeFacts(await shop());
    const unitFiles = new Map([
      ["api", ["src/Shop.Api/OrderEndpoints.cs", "src/Shop.Api/OrderBook.cs"]],
      ["ui", ["ui/storefront/src/orders.ts"]]
    ]);
    const { perUnit, overview } = summarizeRuntime(facts, unitFiles);
    const ctx: SystemContext = {
      language: "he",
      repoName: "shop",
      layers: [
        { id: "storefront", name: "חלון הראווה", purpose: "מציג מוצרים.", units: ["ui"] },
        { id: "orders", name: "שירות ההזמנות", purpose: "מקבל הזמנות.", units: ["api"] }
      ],
      units: Array.from(unitFiles, ([id, files]) => ({ id, title: id, files, uses: [], ...(perUnit.get(id) ? { runtime: perUnit.get(id) } : {}) })),
      runtime: overview!
    };
    const draft = arrows(ctx, [{ from: "orders", to: "orders-db", label: "שומר הזמנה" }], {
      stores: [{ id: "orders-db", name: "orders-db", units: ["api"] }],
      zones: [{ id: "shop-backend", name: "שרתי החנות" }],
      placement: { orders: "shop-backend", "orders-db": "shop-backend" }
    });
    expect(draft.links.map((l) => `${l.from}>${l.to}:${l.evidence}`)).toEqual(["orders>orders-db:client"]);
    expect(draft.placement["orders-db"]).toBe("shop-backend");
  });

  it("grounds stores and wiring an eShop-style app host names by Aspire names, not project folders", async () => {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-aspire-")));
    dirs.push(dir);
    const facts = await collectRuntimeFacts(await writeAspireNamesRepo(dir));
    const files = {
      basket: "src/Basket.API/Repositories/RedisBasketRepository.cs",
      catalog: "src/Catalog.API/Infrastructure/CatalogContext.cs",
      bus: "src/EventBusRabbitMQ/RabbitMQEventBus.cs",
      web: "src/WebApp/Program.cs"
    };
    const unitFiles = new Map(Object.entries(files).map(([id, file]) => [id, [file]]));
    const { perUnit, overview } = summarizeRuntime(facts, unitFiles);
    const ctx: SystemContext = {
      language: "en",
      repoName: "eShop",
      layers: [
        { id: "web-app", name: "Web app", purpose: "The shop's pages.", units: ["web"] },
        { id: "basket-service", name: "Basket", purpose: "Keeps shopping baskets.", units: ["basket"] },
        { id: "catalog-service", name: "Catalog", purpose: "Lists products and announces changes.", units: ["catalog", "bus"] }
      ],
      units: Array.from(unitFiles, ([id, unitFilesOf]) => ({ id, title: id, files: unitFilesOf, uses: [], ...(perUnit.get(id) ? { runtime: perUnit.get(id) } : {}) })),
      runtime: overview!
    };
    const verdict = validateSystemSubmission(ctx, {
      stores: [
        { id: "basket-cache", name: "Basket cache (Redis)", units: ["basket"] },
        { id: "catalog-db", name: "Catalog database (PostgreSQL)", units: ["catalog"] },
        { id: "event-bus", name: "Event bus (RabbitMQ)", units: ["bus"] }
      ],
      links: [
        { from: "web-app", to: "basket-service", label: "gets the basket" },
        { from: "basket-service", to: "basket-cache", label: "reads and writes baskets" },
        { from: "catalog-service", to: "catalog-db", label: "reads products" },
        { from: "catalog-service", to: "event-bus", label: "publishes catalog events", async: true }
      ]
    });
    expect(verdict.draft!.stores.map((s) => s.id)).toEqual(["basket-cache", "catalog-db", "event-bus"]);
    expect(verdict.draft!.links.map((l) => `${l.from}>${l.to}:${l.evidence}`)).toEqual([
      "web-app>basket-service:host",
      "basket-service>basket-cache:client",
      "catalog-service>catalog-db:client",
      "catalog-service>event-bus:client"
    ]);
    expect(verdict.repairCounts["stores-claim-unbacked"]).toBeUndefined();
  });
  it("asks once more when the central flow is lost, and keeps the first picture if that fails", async () => {
    const picture = {
      actors: [{ id: "customer", name: "Customer" }],
      links: [
        { from: "customer", to: "storefront", label: "browses and buys" },
        { from: "storefront", to: "orders", label: "place order" }
      ]
    };
    const lostFlow = { ...picture, centralFlow: { title: "Placing an order", steps: [{ from: "shopper", to: "storefront", label: "Picks a product" }] } };
    const withFlow = {
      ...picture,
      centralFlow: {
        title: "Placing an order",
        steps: [
          { from: "customer", to: "storefront", label: "Picks a product" },
          { from: "storefront", to: "orders", label: "Sends the order", units: ["ui"] },
          { from: "orders", to: "orders", label: "Books it", units: ["api"] }
        ]
      }
    };
    const options = { skillMarkdown: "", languageInstruction: "", parse: (t: string) => JSON.parse(t) as Record<string, unknown> };
    const prompts: string[] = [];
    const answers = [lostFlow, withFlow];
    const recovered = await runSystemPhase(context(), async (prompt) => {
      prompts.push(prompt);
      return { text: JSON.stringify(answers[prompts.length - 1]) };
    }, options);
    expect(recovered!.centralFlow!.steps).toHaveLength(3);
    expect(prompts[1]).toContain("shopper");

    let calls = 0;
    const kept = await runSystemPhase(context(), async () => {
      calls += 1;
      if (calls > 1) throw new Error("timeout");
      return { text: JSON.stringify(lostFlow) };
    }, options);
    expect(kept!.links).toHaveLength(2);
    expect(kept!.centralFlow).toBeUndefined();
  });

  it("draws the picture apart from the tree: a failure waits for new evidence or a retry, and a new route redraws only the picture", async () => {
    const repo = await shop();
    const bgAi = process.env.MOLECODE_DISABLE_BG_AI;
    process.env.MOLECODE_DISABLE_BG_AI = "1";
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en", prefetchLanguages: false });
    const snap = await engine.initialize();
    engine.dispose();
    if (bgAi === undefined) delete process.env.MOLECODE_DISABLE_BG_AI;
    else process.env.MOLECODE_DISABLE_BG_AI = bgAi;
    const evidence = collectArchitectureEvidence(snap);
    evidence.runtime = await collectRuntimeFacts(repo);
    // Both attempts at the picture fail; the tree is read.
    const model = scriptedShopModel({ failPictures: 2 });
    const read = (ev: typeof evidence) => refineArchitectureWithAi(ev, model.fn as never);

    const first = await read(evidence);
    expect(first?.source).toBe("ai");
    expect(first?.system).toBeUndefined();
    // Each top-level layer carries the ways in its code handles: one rule for every reader.
    expect(first!.layers.find((l) => l.id === "orders")?.waysIn?.some((w) => w.kind === "http")).toBe(true);
    expect(systemPictureState(evidence)).toBe("failed");
    // Opening the same code again does not ask again.
    const asked = model.seen.systemPrompts.length;
    await read(evidence);
    expect(model.seen.systemPrompts.length).toBe(asked);
    // Asking explicitly does.
    forgetSystemPictureFailure(evidence);
    expect((await read(evidence))?.system?.links.length).toBeGreaterThan(0);

    // A new route: the old picture is never shown over it, and only the picture is drawn again.
    const trees = model.seen.treePrompts;
    const runtime = evidence.runtime;
    const changed = { ...evidence, runtime: { ...runtime, endpoints: [...runtime.endpoints, { ...runtime.endpoints[0]!, path: "/orders/{id}/refund" }] } };
    expect(systemPictureState(changed)).toBe("missing");
    expect(loadCachedArchitecture(changed)?.system).toBeUndefined();
    expect((await read(changed))?.system).toBeDefined();
    expect(model.seen.treePrompts).toBe(trees);
  }, 60_000);

  it("draws a picture the layout library finds awkward (nested zones, actors first) instead of failing", () => {
    // The shape of a real picture that once made the layout throw, with its names blanked.
    const picture = {"layers":[{"id":"p1","width":230,"height":72},{"id":"p2","width":230,"height":72,"zoneId":"p3"},{"id":"p4","width":230,"height":72,"zoneId":"p3"},{"id":"p5","width":230,"height":72,"zoneId":"p3"},{"id":"p6","width":230,"height":72,"zoneId":"p7"},{"id":"p8","width":230,"height":72,"zoneId":"p3"},{"id":"p9","width":230,"height":72,"zoneId":"p3"},{"id":"p10","width":230,"height":72},{"id":"p11","width":230,"height":72,"zoneId":"p3"}],"nodes":[{"id":"p12","kind":"actor","name":"xxxxxxxxxxx"},{"id":"p13","kind":"actor","name":"xxxxxxxxxxx"},{"id":"p14","kind":"store","name":"xxxxxxxxxxxxxxxxxxxxxx","zoneId":"p15"},{"id":"p16","kind":"store","name":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx","zoneId":"p15"},{"id":"p17","kind":"store","name":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx","zoneId":"p18"},{"id":"p19","kind":"store","name":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx","zoneId":"p15"},{"id":"p20","kind":"external","name":"xxxxxxxxxxxxxxxxxxxxxxxxxx"}],"links":[{"id":"l0","from":"p12","to":"p1","label":"xxxxxxxxxxxxxxxxxxxx"},{"id":"l1","from":"p13","to":"p2","label":"xxxxxxxxxxxxxxxxxxxxxxxxxxx"},{"id":"l2","from":"p1","to":"p4","label":"xxxxxxxxxxxxxxxxxxxxxxxxxx"},{"id":"l3","from":"p2","to":"p14","label":"xxxxxxxxxxxxxxxxxxxxxx"},{"id":"l4","from":"p2","to":"p16","label":"xxxxxxxxxxxxxxxxxx"},{"id":"l5","from":"p4","to":"p14","label":"xxxxxxxxxxxxxxxxx"},{"id":"l6","from":"p4","to":"p9","label":"xxxxxxxxxxxxxxxxx"},{"id":"l7","from":"p4","to":"p5","label":"xxxxxxxxxxxxxxxxxx"},{"id":"l8","from":"p5","to":"p19","label":"xxxxxxxxxxxxxxxxx"},{"id":"l9","from":"p5","to":"p16","label":"xxxxxxxxxxxxxxxxx"},{"id":"l10","from":"p5","to":"p8","label":"xxxxxxxxxxxxxxxxxxxx"},{"id":"l11","from":"p5","to":"p6","label":"xxxxxxxxxxxxxxxxxxxxxxxx"},{"id":"l12","from":"p4","to":"p6","label":"xxxxxxxxxxxxxxxxx"},{"id":"l13","from":"p6","to":"p17","label":"xxxxxxxxxxxxxxxxxxxxx"},{"id":"l14","from":"p6","to":"p8","label":"xxxxxxxxxxxxxxxxxxxxxx"},{"id":"l15","from":"p6","to":"p20","label":"xxxxxxxxxxxxxxxxxx"}],"zones":[{"id":"p15","name":"xxxxxxxxxxxxxx"},{"id":"p3","name":"xxxxxxxxxxxxxxxxxxxxxxxxx","parentId":"p15"},{"id":"p18","name":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx","parentId":"p15"},{"id":"p7","name":"xxxxxxxxxxxxxxxxxxxxxx","parentId":"p18"}]};
    const layout = layoutSystemPicture({ ...picture, sources: [], screen: { width: 1400, height: 760 } } as never);
    expect(layout.links.size).toBe(picture.links.length);
    const along = (id: string) => {
      const p = layout.positions.get(id)!;
      const s = layout.sizes.get(id)!;
      return layout.direction === "TB" ? p.y + s.height / 2 : p.x + s.width / 2;
    };
    const others = [...layout.positions.keys()].filter((id) => !["p12", "p13", "p10"].includes(id));
    for (const actor of ["p12", "p13"]) for (const id of others) expect(along(actor)).toBeLessThan(along(id));
  });

  it("reads the tree once when a route is saved during the read, then draws the picture for the code as it is now", async () => {
    const home = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-home-"));
    const repo = await shop();
    const model = scriptedShopModel();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let inTree!: () => void;
    const treeAsked = new Promise<void>((resolve) => (inTree = resolve));
    const fn = async (prompt: string, ...rest: unknown[]) => {
      if (prompt.includes("# Skill: molecode-architecture")) {
        inTree();
        await gate;
      }
      return (model.fn as (p: string, ...r: unknown[]) => Promise<{ text: string }>)(prompt, ...rest);
    };
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en", prefetchLanguages: false, aiCompleteFn: fn as never });
    try {
      const pictureFor = (ev: ArchitectureEvidence) =>
        new Promise<ArchitectureModel>((resolve) => {
          const check = () => {
            const a = engine.currentSnapshot?.architecture;
            if (a?.system && a.systemFingerprint === systemFingerprintOf(ev)) resolve(a);
          };
          engine.on("snapshot", check);
          check();
        });
      void engine.initialize();
      await treeAsked;
      // A new route saved while the AI reads the tree.
      const endpoints = path.join(repo, "src/Shop.Api/OrderEndpoints.cs");
      fs.writeFileSync(endpoints, fs.readFileSync(endpoints, "utf8").replace("book.FindAsync(orderId));", "book.FindAsync(orderId));\n        orders.MapDelete($\"/{{{ShopRoutes.OrderId}}}\", (string orderId, OrderBook book) => book.CancelAsync(orderId));"));
      const changed = await engine.refresh();
      const latest = collectArchitectureEvidence(changed);
      latest.runtime = await collectRuntimeFacts(repo);
      release();
      const drawn = await pictureFor(latest);
      expect(drawn.system).toBeDefined();
      expect(model.seen.treePrompts).toBe(1);

      // Only who may call a route changes: the picture drawn for the old code never shows over the new.
      fs.writeFileSync(endpoints, fs.readFileSync(endpoints, "utf8").replace(".RequireAuthorization()", ""));
      const authOnly = await engine.refresh();
      expect(authOnly.architecture?.system).toBeUndefined();
      expect(model.seen.treePrompts).toBe(1);

      // A new file: the AI tree stays on screen while the AI reads again, without the picture it no longer matches.
      const authEvidence = collectArchitectureEvidence(authOnly);
      authEvidence.runtime = await collectRuntimeFacts(repo);
      await pictureFor(authEvidence);
      expect(engine.currentSnapshot?.architecture?.system).toBeDefined();
      fs.writeFileSync(path.join(repo, "src/Shop.Api/Refunds.cs"), "namespace Shop.Api;\n\npublic sealed class Refunds { }\n");
      const kept = await engine.refresh();
      expect(kept.architecture?.source).toBe("ai");
      expect(kept.architecture?.signature).not.toBe(collectArchitectureEvidence(kept).signature);
      expect(kept.architecture?.system).toBeUndefined();
    } finally {
      engine.dispose();
      if (home === undefined) delete process.env.MOLECODE_HOME;
      else process.env.MOLECODE_HOME = home;
    }
  }, 120_000);

  it("reads a branch's routes at its commit, not from the working tree", async () => {
    const home = process.env.MOLECODE_HOME;
    process.env.MOLECODE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-home-"));
    const repo = await shop();
    const endpoints = path.join(repo, "src/Shop.Api/OrderEndpoints.cs");
    const original = fs.readFileSync(endpoints, "utf8");
    const withRoute = (route: string) =>
      original.replace("book.FindAsync(orderId));", `book.FindAsync(orderId));\n        orders.MapPost("/${route}", (OrderBook book) => book.PlaceAsync(null!));`);
    await runCmd("git", ["checkout", "-q", "-b", "feature"], repo);
    fs.writeFileSync(endpoints, withRoute("refunds"));
    await runCmd("git", ["commit", "-q", "-am", "refunds"], repo);
    await runCmd("git", ["checkout", "-q", "main"], repo);
    // Uncommitted on main: only a working-tree read would see it.
    fs.writeFileSync(endpoints, withRoute("discounts"));
    const model = scriptedShopModel();
    const engine = new MoleCodeEngine({
      watch: false,
      initialTarget: { cwd: repo, kind: "branch", branch: "feature" },
      language: "en",
      prefetchLanguages: false,
      aiCompleteFn: model.fn as never
    });
    try {
      await engine.initialize();
      for (let i = 0; i < 200 && model.seen.systemPrompts.length === 0; i += 1) await new Promise((r) => setTimeout(r, 50));
      const prompt = model.seen.systemPrompts[0] ?? "";
      expect(prompt).toContain("/refunds");
      expect(prompt).not.toContain("/discounts");
    } finally {
      engine.dispose();
      if (home === undefined) delete process.env.MOLECODE_HOME;
      else process.env.MOLECODE_HOME = home;
    }
  }, 120_000);

  it("lets a hover lapse when the picture is redrawn, even over a node with the same name", () => {
    const hover = { id: "orders-db", picture: "sig-1:print-1:" };
    expect(liveSystemHover(hover, "sig-1:print-1:", ["orders-db"])).toBe("orders-db");
    expect(liveSystemHover(hover, "sig-1:print-2:", ["orders-db"])).toBeNull();
    expect(liveSystemHover(hover, "sig-1:print-1:orders", ["orders-db"])).toBeNull();
    expect(liveSystemHover(hover, "sig-1:print-1:", ["payments"])).toBeNull();
  });

  it("draws each arrow through its label, not beside it", () => {
    // The middle point is where the layout put the label.
    const d = systemPathD([{ x: 0, y: 0 }, { x: 40, y: 120 }, { x: 160, y: 120 }, { x: 200, y: 0 }]);
    const ends = [...d.matchAll(/C [^C]*? (-?[\d.]+) (-?[\d.]+)(?= C|$)/g)].map((m) => `${m[1]},${m[2]}`);
    expect(ends).toEqual(["40,120", "160,120", "200,0"]);
  });

  it("keeps a zone's first row low enough that a card's starts-here pill clears the zone's name", () => {
    const layout = layoutSystemPicture({
      layers: [
        { id: "web", width: 200, height: 72, zoneId: "cloud" },
        { id: "api", width: 200, height: 72, zoneId: "inner" }
      ],
      nodes: [
        { id: "user", kind: "actor", name: "User" },
        { id: "db", kind: "store", name: "Orders", zoneId: "inner" }
      ],
      links: [
        { id: "l1", from: "user", to: "web", label: "uses" },
        { id: "l2", from: "web", to: "api", label: "asks" },
        { id: "l3", from: "api", to: "db", label: "saves" }
      ],
      zones: [{ id: "cloud", name: "Cloud" }, { id: "inner", name: "Back end", parentId: "cloud" }],
      sources: [],
      screen: { width: 1400, height: 800 }
    } as never);
    const zoneOf: Record<string, string[]> = { cloud: ["web", "api", "db"], inner: ["api", "db"] };
    for (const zone of layout.zones) {
      const firstTop = Math.min(...zoneOf[zone.id]!.map((id) => layout.positions.get(id)!.y));
      // Caption: 3px from the zone's top, 12px text; the pill rises CARD_MARK_RISE above its card.
      expect(firstTop - CARD_MARK_RISE).toBeGreaterThanOrEqual(zone.box.y + 21);
    }
  });

  it("never runs an arrow through a box that is not one of its ends, nor along another arrow", () => {
    const through = (a: { x: number; y: number }, b: { x: number; y: number }, box: { x: number; y: number; width: number; height: number }) => {
      for (let i = 1; i < 40; i += 1) {
        const x = a.x + ((b.x - a.x) * i) / 40;
        const y = a.y + ((b.y - a.y) * i) / 40;
        if (x > box.x + 3 && x < box.x + box.width - 3 && y > box.y + 3 && y < box.y + box.height - 3) return true;
      }
      return false;
    };
    const stores = ["s1", "s2", "s3", "s4"];
    const picture = {
      layers: ["web", "orders", "baskets", "catalog"].map((id) => ({ id, width: 230, height: 72 })),
      nodes: [{ id: "user", kind: "actor", name: "Shopper" }, ...stores.map((id) => ({ id, kind: "store", name: `Store ${id}` }))],
      links: [
        { id: "l0", from: "user", to: "web", label: "shops" },
        { id: "l1", from: "web", to: "orders", label: "places order" },
        { id: "l2", from: "web", to: "baskets", label: "fills basket" },
        { id: "l3", from: "web", to: "catalog", label: "browses" },
        { id: "l4", from: "orders", to: "s1", label: "saves orders" },
        { id: "l5", from: "baskets", to: "s3", label: "keeps baskets" },
        { id: "l6", from: "catalog", to: "s1", label: "reads products" },
        { id: "l7", from: "orders", to: "s4", label: "writes ledger" },
        { id: "l8", from: "catalog", to: "s2", label: "reads images" }
      ],
      zones: [],
      sources: []
    };
    for (const screen of [{ width: 1400, height: 500 }, { width: 700, height: 1400 }]) {
      const layout = layoutSystemPicture({ ...picture, screen } as never);
      // No two arrows share a trunk: straight runs on the same line never overlap.
      const runs = picture.links.flatMap((link) => {
        const pts = layout.links.get(link.id)!.points;
        return pts.slice(1).flatMap((b, i) => {
          const a = pts[i]!;
          if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 4) return [{ id: link.id, line: `x${Math.round(a.x)}`, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) }];
          if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 4) return [{ id: link.id, line: `y${Math.round(a.y)}`, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) }];
          return [];
        });
      });
      for (const r of runs) {
        for (const s of runs) {
          if (r.id < s.id && r.line === s.line) expect(Math.min(r.hi, s.hi) - Math.max(r.lo, s.lo), `${r.id} and ${s.id} share ${r.line}`).toBeLessThan(1);
        }
      }
      for (const link of picture.links) {
        const points = layout.links.get(link.id)!.points;
        for (const [id, p] of layout.positions) {
          if (id === link.from || id === link.to) continue;
          const box = { ...p, ...layout.sizes.get(id)! };
          for (let i = 1; i < points.length; i += 1) expect(through(points[i - 1]!, points[i]!, box), `${link.id} through ${id} (${layout.direction})`).toBe(false);
        }
      }
    }
  });

  it("puts top-level layers no arrow reaches on a shelf beneath the running system", () => {
    const layout = layoutSystemPicture({
      layers: [
        { id: "web", width: 200, height: 72 },
        { id: "api", width: 200, height: 72 },
        { id: "docs", width: 200, height: 72 }
      ],
      nodes: [{ id: "user", kind: "actor", name: "User" }],
      links: [
        { id: "l1", from: "user", to: "web", label: "uses" },
        { id: "l2", from: "web", to: "api", label: "asks" }
      ],
      zones: [],
      sources: [],
      screen: { width: 1400, height: 800 }
    } as never);
    const bottom = (id: string) => layout.positions.get(id)!.y + layout.sizes.get(id)!.height;
    const docsTop = layout.positions.get("docs")!.y;
    for (const id of ["user", "web", "api"]) expect(docsTop).toBeGreaterThan(bottom(id));
  });

  it("says each unit's runtime facts in the operation's own units", async () => {
    const facts = await collectRuntimeFacts(await shop());
    const unitFiles = new Map([
      ["ui", ["ui/storefront/src/orders.ts"]],
      ["api", ["src/Shop.Api/OrderEndpoints.cs", "src/Shop.Api/OrderBook.cs"]]
    ]);
    const { perUnit, overview } = summarizeRuntime(facts, unitFiles);
    expect(perUnit.get("api")?.serves).toContain("POST /orders, callers must sign in");
    expect(perUnit.get("api")?.runsIn).toContain("order-api (Shop.Api): web");
    expect(overview!.unitLinks).toContainEqual({ from: "ui", to: "api", via: "http", what: "POST /orders" });
  });
});
