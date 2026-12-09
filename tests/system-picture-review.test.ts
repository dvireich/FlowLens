import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { getCacheDir } from "../src/core/ai-enricher.js";
import { collectArchitectureEvidence, type ArchitectureEvidence } from "../src/core/architecture-model.js";
import { loadCachedArchitecture, refineArchitectureWithAi, systemFingerprintOf, systemPictureState } from "../src/core/architecture-operation.js";
import { MoleCodeEngine } from "../src/core/engine.js";
import { collectRuntimeFacts, emptyRuntimeFacts, type RuntimeFacts } from "../src/core/runtime-facts.js";
import { runCmd } from "../src/core/git-utils.js";
import { summarizeRuntime, validateSystemSubmission, type SystemContext } from "../src/core/system-picture.js";
import { scriptedShopModel, writeShopRepo } from "./fixtures/shop-system.js";
import { writeAspireEventShopRepo } from "./fixtures/aspire-event-shop.js";

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/**
 * A shop with an order API that only serves reads, a worker that syncs customers to a CRM vendor and
 * calls back on a hook, and a payments service that calls the card network and keeps a ledger.
 */
function shopContext(): SystemContext {
  return {
    language: "en",
    repoName: "shop",
    layers: [
      { id: "orders", name: "Order API", purpose: "Shows orders.", units: ["orders-ep"] },
      { id: "sync", name: "Customer sync", purpose: "Copies customers to the CRM.", units: ["sync-job", "sync-hook"] },
      { id: "payments", name: "Payments", purpose: "Charges cards.", units: ["pay"] }
    ],
    units: [
      {
        id: "orders-ep",
        title: "order endpoints",
        files: ["src/Shop.Api/OrderEndpoints.cs"],
        uses: [],
        entryKind: "http_route",
        runtime: { runsIn: ["orders-api (Shop.Api): web"], serves: ["GET /orders", "GET /orders/{id}"], stores: ["cosmos container orders"] }
      },
      {
        id: "sync-job",
        title: "customer sync",
        files: ["src/Shop.Sync/CustomerSync.cs"],
        uses: [],
        runtime: { runsIn: ["sync-worker: worker"], calls: ["the outside host api.acmecrm.com"], background: ["background: CustomerSync"] }
      },
      {
        id: "sync-hook",
        title: "crm hook",
        files: ["src/Shop.Sync/CrmHook.cs"],
        uses: [],
        entryKind: "http_route",
        runtime: { runsIn: ["sync-worker: worker"], serves: ["POST /hooks/customer-updates"], calls: ["the outside host api.acmecrm.com"] }
      },
      {
        id: "pay",
        title: "payment gateway",
        files: ["src/Shop.Payments/PaymentGateway.cs"],
        uses: [],
        runtime: { runsIn: ["payments: service"], serves: ["POST /payments/charge"], calls: ["the outside host api.cardnetwork.net"], stores: ["database ledger"] }
      }
    ],
    runtime: {
      processes: [
        { name: "orders-api (Shop.Api)", kind: "web" },
        { name: "sync-worker", kind: "worker" },
        { name: "payments", kind: "service" }
      ],
      resources: [
        { name: "orders", kind: "container", usedBy: ["orders-api"] },
        { name: "ledger", kind: "database", usedBy: ["payments"] }
      ],
      hostWiring: [],
      unitLinks: [],
      outsideHosts: [
        { host: "api.acmecrm.com", from: ["sync-job", "sync-hook"] },
        { host: "api.cardnetwork.net", from: ["pay"] }
      ],
      calledFromOutside: [
        { unit: "orders-ep", routes: ["GET /orders", "GET /orders/{id}"] },
        { unit: "sync-hook", routes: ["POST /hooks/customer-updates"] },
        { unit: "pay", routes: ["POST /payments/charge"] }
      ]
    }
  };
}

const crm = { id: "crm", name: "Acme CRM", units: ["sync-job", "sync-hook"] };
const cardNetwork = { id: "card-network", name: "Card network", units: ["pay"] };
const arrowsOf = (draft: { links: Array<{ from: string; to: string }> }) => draft.links.map((l) => `${l.from}>${l.to}`);

describe("The system picture draws only relationships the code backs", () => {
  it("drops the reviewer's invented vendor arrow, its unsupported action and the invented zone it sat in", () => {
    const verdict = validateSystemSubmission(shopContext(), {
      externals: [crm],
      zones: [{ id: "isolated", name: "Isolated production network" }],
      placement: { orders: "isolated" },
      links: [
        { from: "sync", to: "crm", label: "sends customer updates" },
        // The worker calls the vendor; nothing says the vendor calls the order API.
        { from: "crm", to: "orders", label: "Deletes customer records" }
      ]
    });
    expect(verdict.approved).toBe(true);
    expect(arrowsOf(verdict.draft!)).toEqual(["sync>crm"]);
    expect(verdict.draft!.zones).toEqual([]);
    expect(verdict.draft!.placement).toEqual({});
    expect(verdict.repairCounts).toMatchObject({ "link-ungrounded": 1, "zone-ungrounded": 1 });
  });

  it("lets a person in through a web app nothing calls, never through a service nothing calls", () => {
    const ctx = shopContext();
    ctx.layers.push({ id: "admin", name: "Admin site", purpose: "Lets staff manage the shop.", units: ["admin-ui"] });
    ctx.layers.push({ id: "flags", name: "Flag service", purpose: "Serves feature flags.", units: ["flags-svc"] });
    ctx.units.push(
      { id: "admin-ui", title: "admin pages", files: ["src/Shop.Admin/Pages.cs"], uses: [], runtime: { runsIn: ["admin (Shop.Admin): web"] } },
      { id: "flags-svc", title: "flag service", files: ["src/flags/main.ex"], uses: [], runtime: { runsIn: ["flags: service"] } }
    );
    ctx.runtime!.processes.push({ name: "admin (Shop.Admin)", kind: "web" }, { name: "flags", kind: "service" });
    const draft = validateSystemSubmission(ctx, {
      actors: [{ id: "staff", name: "Staff" }],
      links: [
        { from: "staff", to: "admin", label: "manages the shop" },
        { from: "staff", to: "flags", label: "turns flags on and off" }
      ]
    }).draft!;
    expect(arrowsOf(draft)).toEqual(["staff>admin"]);
  });

  it("keeps an app on people's phones out of the boundary its servers run in", () => {
    const ctx = shopContext();
    ctx.layers.push({ id: "phone", name: "Shop app", purpose: "Lets customers shop on their phones.", units: ["phone-app"] });
    ctx.units.push({ id: "phone-app", title: "shop app", files: ["app/App.tsx"], uses: [], runtime: { runsIn: ["shop-app: ui"] } });
    ctx.runtime!.processes.push({ name: "shop-app", kind: "ui" });
    const draft = validateSystemSubmission(ctx, {
      zones: [{ id: "back", name: "Shop web services" }],
      placement: { orders: "back", phone: "back" }
    }).draft!;
    expect(draft.placement).toEqual({ orders: "back" });
  });

  it("draws an outside service into a part only through a route it calls back on or one named after it", () => {
    const ctx = shopContext();
    ctx.units.find((u) => u.id === "orders-ep")!.runtime!.serves!.push("POST /acmecrm/events");
    ctx.runtime!.calledFromOutside[0]!.routes.push("POST /acmecrm/events");
    const draft = validateSystemSubmission(ctx, {
      externals: [crm, cardNetwork],
      links: [
        // The worker calls the CRM and serves a hook: the CRM calls back on it.
        { from: "crm", to: "sync", label: "customer changed" },
        // A route named after the CRM.
        { from: "crm", to: "orders", label: "order events" },
        // The card network is called by payments, which has no callback route and no route named after it.
        { from: "card-network", to: "payments", label: "charge result" }
      ]
    }).draft!;
    expect(draft.links.map((l) => `${l.from}>${l.to}:${l.evidence}`)).toEqual(["crm>sync:entry", "crm>orders:entry"]);
  });

  it("keeps an outside service only with the parts that call that vendor, not another", () => {
    const verdict = validateSystemSubmission(shopContext(), {
      // Payments calls the card network, never the CRM.
      externals: [{ id: "crm", name: "Acme CRM", units: ["pay", "sync-job"] }, cardNetwork],
      links: [
        { from: "payments", to: "crm", label: "updates the customer" },
        { from: "sync", to: "crm", label: "sends customers" },
        { from: "payments", to: "card-network", label: "authorize charge" }
      ]
    });
    expect(arrowsOf(verdict.draft!)).toEqual(["sync>crm", "payments>card-network"]);
    expect(verdict.draft!.externals.find((e) => e.id === "crm")?.units).toEqual(["sync-job"]);
    expect(verdict.repairCounts).toMatchObject({ "externals-units-unbacked": 1, "link-ungrounded": 1 });
  });

  it("keeps a store only with the parts that use it, and draws no arrow from a part that uses another store", () => {
    const verdict = validateSystemSubmission(shopContext(), {
      stores: [
        // The order API keeps the orders container; the ledger is the payments service's.
        { id: "ledger", name: "Payment ledger", units: ["orders-ep"] },
        { id: "orders-db", name: "Orders container", units: ["orders-ep", "pay"] }
      ],
      links: [
        { from: "orders", to: "ledger", label: "records payments" },
        { from: "orders", to: "orders-db", label: "reads orders" },
        { from: "payments", to: "orders-db", label: "reads orders" }
      ]
    });
    expect(arrowsOf(verdict.draft!)).toEqual(["orders>orders-db"]);
    // Only the units that back a store are kept with it, so the picture points at the right code.
    expect(verdict.draft!.stores.map((s) => [s.id, s.units])).toEqual([["orders-db", ["orders-ep"]]]);
    expect(verdict.repairCounts).toMatchObject({ "stores-units-unbacked": 2, "link-ungrounded": 2 });
  });

  it("drops a label that says data is changed over routes that only read, and keeps one that reads", () => {
    const verdict = validateSystemSubmission(shopContext(), {
      actors: [{ id: "customer", name: "Customer" }],
      links: [
        { from: "customer", to: "orders", label: "deletes old orders" },
        { from: "customer", to: "orders", label: "looks up an order" }
      ]
    });
    expect(verdict.draft!.links.map((l) => l.label)).toEqual(["looks up an order"]);
    expect(verdict.repairCounts["link-label-action-unbacked"]).toBe(1);
  });

  it("holds each step of the central flow to the evidence of its hand-off, like an arrow", () => {
    const verdict = validateSystemSubmission(shopContext(), {
      actors: [{ id: "customer", name: "Customer" }],
      externals: [crm],
      links: [
        { from: "customer", to: "orders", label: "looks up an order" },
        { from: "sync", to: "crm", label: "sends customers" }
      ],
      centralFlow: {
        title: "Looking up an order",
        steps: [
          { from: "customer", to: "orders", label: "Asks for the order", units: ["orders-ep"] },
          { from: "customer", to: "orders", label: "Updates the order", units: ["orders-ep"] },
          { from: "crm", to: "orders", label: "Sends the customer", units: ["orders-ep"] },
          { from: "orders", to: "orders", label: "Reads it from the orders container", units: ["orders-ep"] },
          { from: "sync", to: "crm", label: "Copies the customer over gRPC", units: ["sync-job"] },
          { from: "sync", to: "crm", label: "Copies the customer", units: ["sync-job"] }
        ]
      }
    });
    expect(verdict.draft!.centralFlow!.steps.map((s) => s.label)).toEqual([
      "Asks for the order",
      "Reads it from the orders container",
      "Copies the customer"
    ]);
    expect(verdict.repairCounts).toMatchObject({ "step-label-action-unbacked": 1, "step-ungrounded": 1, "step-label-contradicted": 1 });
  });

  it("keeps a zone the deployment names and drops one it doesn't, leaving its parts outside every zone", () => {
    const verdict = validateSystemSubmission(shopContext(), {
      actors: [{ id: "customer", name: "Customer" }],
      externals: [cardNetwork],
      zones: [
        { id: "web", name: "Orders API server" },
        { id: "dmz", name: "Hardened DMZ" }
      ],
      placement: { orders: "web", payments: "dmz" },
      links: [
        { from: "customer", to: "orders", label: "looks up an order" },
        { from: "payments", to: "card-network", label: "authorize charge" }
      ]
    });
    expect(verdict.draft!.zones.map((z) => z.id)).toEqual(["web"]);
    expect(verdict.draft!.placement).toEqual({ orders: "web" });
    expect(verdict.repairCounts).toMatchObject({ "zone-ungrounded": 1, "placement-dropped": 1 });
  });
});

describe("Stores a package manifest declares", () => {
  const facts = (): RuntimeFacts => ({
    ...emptyRuntimeFacts(),
    units: [{ id: "jobs", name: "jobs", kind: "worker", manifest: "jobs/package.json", references: [] }],
    unitOfFile: new Map([
      ["jobs/package.json", "jobs"],
      ["jobs/src/worker.ts", "jobs"],
      ["jobs/src/report.ts", "jobs"]
    ]),
    stores: [{ file: "jobs/package.json", kind: "Redis job queue (BullMQ)" }]
  });

  it("belong to every part of that package, though the manifest is in no part", () => {
    const { perUnit } = summarizeRuntime(facts(), new Map([["worker", ["jobs/src/worker.ts"]], ["report", ["jobs/src/report.ts"]]]));
    expect(perUnit.get("worker")?.stores).toEqual(["Redis job queue (BullMQ)"]);
    expect(perUnit.get("report")?.stores).toEqual(["Redis job queue (BullMQ)"]);
  });

  it("back a store and its arrow for the parts of that package", () => {
    const unitFiles = new Map([["worker", ["jobs/src/worker.ts"]]]);
    const { perUnit, overview } = summarizeRuntime(facts(), unitFiles);
    const ctx: SystemContext = {
      language: "en",
      repoName: "jobs",
      layers: [{ id: "jobs", name: "Background jobs", purpose: "Runs the queued jobs.", units: ["worker"] }],
      units: [{ id: "worker", title: "worker", files: ["jobs/src/worker.ts"], uses: [], runtime: perUnit.get("worker") }],
      runtime: overview!
    };
    const verdict = validateSystemSubmission(ctx, {
      stores: [{ id: "queue", name: "Job queue (BullMQ)", units: ["worker"] }],
      links: [{ from: "jobs", to: "queue", label: "takes the next job" }]
    });
    expect(verdict.draft!.links.map((l) => `${l.from}>${l.to}:${l.evidence}`)).toEqual(["jobs>queue:client"]);
  });

  it("reach the picture's evidence from a real package.json's dependencies", async () => {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-review-pkg-")));
    dirs.push(dir);
    const files: Record<string, string> = {
      "api/package.json": JSON.stringify({ name: "orders-api", dependencies: { express: "^4", pg: "^8" } }),
      "api/src/server.ts": 'app.get("/orders", list);\n'
    };
    for (const [rel, body] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), body);
    }
    await runCmd("git", ["init", "-b", "main"], dir);
    await runCmd("git", ["add", "-A"], dir);
    const collected = await collectRuntimeFacts(dir);
    const { perUnit } = summarizeRuntime(collected, new Map([["server", ["api/src/server.ts"]]]));
    expect(perUnit.get("server")?.stores?.some((s) => /PostgreSQL/.test(s))).toBe(true);
  });
});

describe("An eShop-shaped Aspire system keeps the picture its code backs", () => {
  const files = {
    web: ["src/WebApp/Program.cs", "src/WebApp/Services/OrderStatusChangedHandler.cs"],
    phone: ["src/ClientApp/Views/CatalogView.cs"],
    catalog: ["src/Catalog.API/Program.cs", "src/Catalog.API/IntegrationEvents/OrderStartedIntegrationEventHandler.cs"],
    "catalog-db": ["src/Catalog.API/Infrastructure/CatalogContext.cs"],
    ordering: ["src/Ordering.API/Program.cs", "src/Ordering.API/OrderService.cs"],
    "ordering-db": ["src/Ordering.API/Infrastructure/OrderingContext.cs"],
    bus: ["src/EventBusRabbitMQ/RabbitMQEventBus.cs", "src/EventBus/Abstractions/IEventBus.cs"]
  };
  async function eventShop(): Promise<SystemContext> {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-review-events-")));
    dirs.push(dir);
    const facts = await collectRuntimeFacts(await writeAspireEventShopRepo(dir));
    const unitFiles = new Map(Object.entries(files));
    const { perUnit, overview } = summarizeRuntime(facts, unitFiles);
    return {
      language: "en",
      repoName: "event-shop",
      layers: [
        { id: "web-shop", name: "Web shop", purpose: "The shop's pages.", units: ["web"] },
        { id: "mobile-app", name: "Phone app", purpose: "The shop on a phone.", units: ["phone"] },
        { id: "catalog", name: "Catalog", purpose: "Lists products and holds stock.", units: ["catalog", "catalog-db"] },
        { id: "ordering", name: "Ordering", purpose: "Takes orders.", units: ["ordering", "ordering-db"] },
        { id: "platform", name: "Event bus", purpose: "Carries events between services.", units: ["bus"] }
      ],
      units: Array.from(unitFiles, ([id, unitFilesOf]) => ({ id, title: id, files: unitFilesOf, uses: [], ...(perUnit.get(id) ? { runtime: perUnit.get(id) } : {}) })),
      runtime: overview!
    };
  }

  it("reads the app host's projects, databases and event bus, and who publishes and subscribes", async () => {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-review-events-")));
    dirs.push(dir);
    const facts = await collectRuntimeFacts(await writeAspireEventShopRepo(dir));
    const unit = (id: string) => facts.units.find((u) => u.id === id)!;
    // An Exe with the Aspire app host package is the host, a MAUI app has screens, and projects added by folder learn their Aspire names.
    expect(unit("src/Shop.AppHost").kind).toBe("host");
    expect(unit("src/ClientApp").kind).toBe("ui");
    expect(unit("src/WebApp").hostName).toBe("webapp");
    expect(facts.hostLinks).toEqual(
      expect.arrayContaining([
        { from: "src/WebApp", to: "src/Catalog.API" },
        { from: "src/WebApp", to: "src/Ordering.API" }
      ])
    );
    expect(facts.resources.find((r) => r.name === "eventbus")?.usedBy).toEqual(["src/Catalog.API", "src/Ordering.API", "src/WebApp"]);
    expect(facts.messages).toEqual(
      expect.arrayContaining([
        { file: "src/Ordering.API/OrderService.cs", topic: "OrderStartedIntegrationEvent", role: "publishes" },
        { file: "src/Catalog.API/Program.cs", topic: "OrderStartedIntegrationEvent", role: "consumes" },
        { file: "src/WebApp/Services/OrderStatusChangedHandler.cs", topic: "OrderStatusChangedIntegrationEvent", role: "consumes" }
      ])
    );
  });

  it("keeps the shopper's ways in, one box for the per-service databases, and the event bus as a hub", async () => {
    const ctx = await eventShop();
    const verdict = validateSystemSubmission(ctx, {
      actors: [{ id: "shopper", name: "Shopper" }],
      stores: [
        { id: "databases", name: "Shop databases (PostgreSQL)", units: ["catalog-db", "ordering-db"] },
        // The model lists only the bus's own code: the publishers and subscribers are found from their messages.
        { id: "event-bus", name: "Event bus (RabbitMQ)", units: ["bus"] }
      ],
      zones: [{ id: "host", name: "Shop app host (.NET Aspire)" }],
      placement: { "web-shop": "host", catalog: "host", ordering: "host", databases: "host", "event-bus": "host" },
      links: [
        { from: "shopper", to: "web-shop", label: "browse and check out" },
        { from: "shopper", to: "mobile-app", label: "shop on the phone" },
        { from: "web-shop", to: "ordering", label: "place an order" },
        { from: "catalog", to: "databases", label: "reads and writes" },
        { from: "ordering", to: "databases", label: "reads and writes" },
        { from: "ordering", to: "event-bus", label: "order events", async: true },
        { from: "event-bus", to: "catalog", label: "order started", async: true },
        { from: "event-bus", to: "web-shop", label: "order status updates", async: true },
        // Not backed: the web shop keeps no database, and nothing in ordering subscribes to the bus.
        { from: "web-shop", to: "databases", label: "reads orders" },
        { from: "event-bus", to: "ordering", label: "stock confirmed", async: true }
      ],
      centralFlow: {
        title: "Placing an order",
        steps: [
          { from: "shopper", to: "web-shop", label: "checks out the basket", units: ["web"] },
          { from: "web-shop", to: "ordering", label: "sends the new order (POST /api/orders)", units: ["ordering"] },
          { from: "ordering", to: "databases", label: "saves the order", units: ["ordering-db"] },
          { from: "ordering", to: "event-bus", label: "announces the order started", units: ["ordering"] },
          { from: "event-bus", to: "catalog", label: "delivers it to the catalog", units: ["catalog"] }
        ]
      }
    });
    expect(verdict.draft!.links.map((l) => `${l.from}>${l.to}`)).toEqual([
      "shopper>web-shop",
      "shopper>mobile-app",
      "web-shop>ordering",
      "catalog>databases",
      "ordering>databases",
      "ordering>event-bus",
      "event-bus>catalog",
      "event-bus>web-shop"
    ]);
    expect(verdict.draft!.centralFlow?.steps).toHaveLength(5);
    expect(verdict.draft!.zones.map((z) => z.id)).toEqual(["host"]);
    expect(verdict.repairCounts).toEqual({ "link-ungrounded": 2 });
    // A hub listed with its publishers and subscribers keeps them: they build on the RabbitMQ bus it names.
    const listed = validateSystemSubmission(ctx, {
      stores: [{ id: "event-bus", name: "Event bus (RabbitMQ)", units: ["bus", "ordering", "catalog"] }],
      links: [{ from: "ordering", to: "event-bus", label: "order events" }]
    });
    expect(listed.draft!.stores[0]?.units).toEqual(["bus", "ordering", "catalog"]);
  });

  it("still drops a label that changes data over a read-only way in, a wrong store and an invented zone in this shape", async () => {
    const ctx = await eventShop();
    const verdict = validateSystemSubmission(ctx, {
      actors: [{ id: "shopper", name: "Shopper" }],
      stores: [{ id: "catalog-db", name: "Catalog database", units: ["ordering-db"] }],
      zones: [{ id: "dmz", name: "Hardened DMZ" }],
      placement: { catalog: "dmz" },
      links: [
        { from: "shopper", to: "catalog", label: "deletes products" },
        { from: "shopper", to: "catalog", label: "browses products" },
        { from: "ordering", to: "catalog-db", label: "reads products" }
      ]
    });
    expect(verdict.draft!.links.map((l) => `${l.from}>${l.to}:${l.label}`)).toEqual(["shopper>catalog:browses products"]);
    expect(verdict.draft!.zones).toEqual([]);
    expect(verdict.repairCounts).toMatchObject({ "link-label-action-unbacked": 1, "stores-units-unbacked": 1, "zone-ungrounded": 1 });
  });
});

describe("The cached system picture follows all of its evidence", () => {
  it("draws again when only who may call a route changes, and never shows the old picture over it", async () => {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-review-shop-")));
    dirs.push(dir);
    const repo = await writeShopRepo(dir, { withDesignDoc: false });
    const bgAi = process.env.MOLECODE_DISABLE_BG_AI;
    process.env.MOLECODE_DISABLE_BG_AI = "1";
    const engine = new MoleCodeEngine({ watch: false, initialTarget: { cwd: repo }, language: "en", prefetchLanguages: false });
    const snap = await engine.initialize();
    engine.dispose();
    if (bgAi === undefined) delete process.env.MOLECODE_DISABLE_BG_AI;
    else process.env.MOLECODE_DISABLE_BG_AI = bgAi;
    const evidence = collectArchitectureEvidence(snap);
    evidence.runtime = await collectRuntimeFacts(repo);
    const model = scriptedShopModel();
    const drawn = await refineArchitectureWithAi(evidence, model.fn as never);
    // The scripted picture is grounded: its back-end zone and its card-network arrow stand.
    expect(drawn?.system?.zones.map((z) => z.id)).toEqual(["shop-backend"]);
    expect(drawn?.system?.links.some((l) => l.to === "card-network")).toBe(true);
    expect(systemPictureState(evidence)).toBe("drawn");

    const runtime = evidence.runtime;
    const variants: Array<[string, ArchitectureEvidence]> = [
      ["auth", { ...evidence, runtime: { ...runtime, endpoints: runtime.endpoints.map((e) => (e.auth === "required" ? { ...e, auth: "anonymous" as const } : e)) } }],
      ["worker", { ...evidence, runtime: { ...runtime, workers: [...runtime.workers, { file: runtime.workers[0]!.file, kind: "timer" as const, name: "Reminder" }] } }],
      ["handler", { ...evidence, runtime: { ...runtime, calls: runtime.calls.map((c) => (c.servedBy ? { ...c, servedBy: "src/Shop.Api/Program.cs" } : c)) } }],
      ["trust", { ...evidence, runtime: { ...runtime, auth: [...runtime.auth, { file: "src/Shop.Api/Program.cs", kind: "gets-tokens" as const }] } }]
    ];
    for (const [what, changed] of variants) {
      expect(systemFingerprintOf(changed), what).not.toBe(systemFingerprintOf(evidence));
      expect(systemPictureState(changed), what).toBe("missing");
      expect(loadCachedArchitecture(changed)?.system, what).toBeUndefined();
    }
    // Facts the same in another order of keys are the same evidence.
    const reordered = { ...evidence, runtime: Object.fromEntries(Object.entries(runtime).reverse()) as typeof runtime };
    expect(systemFingerprintOf(reordered)).toBe(systemFingerprintOf(evidence));
    // The same facts in another repository are another picture.
    expect(systemFingerprintOf({ ...evidence, repoName: `${evidence.repoName}-fork` })).not.toBe(systemFingerprintOf(evidence));
  }, 60_000);
});

describe("Pictures found missing are looked for again", () => {
  afterEach(() => vi.restoreAllMocks());

  const evidenceFor = (repoName: string, hostLinks: Array<{ from: string; to: string }> = []): ArchitectureEvidence => ({
    repoName,
    modules: [],
    dependencies: new Map(),
    flows: [],
    subsystems: [],
    signature: `sig-${repoName}`,
    language: "en",
    runtime: { ...emptyRuntimeFacts(), hostLinks }
  });
  /** Another process draws the picture of this evidence. */
  const drawElsewhere = (evidence: ArchitectureEvidence) => {
    const fingerprint = systemFingerprintOf(evidence);
    fs.mkdirSync(getCacheDir(), { recursive: true });
    fs.writeFileSync(
      path.join(getCacheDir(), `system-picture-${fingerprint}-en.json`),
      JSON.stringify({ fingerprint, language: "en", system: { actors: [], stores: [], externals: [], zones: [], placement: {}, links: [] } })
    );
  };

  it("once the repository's evidence changes", () => {
    const before = evidenceFor("missing-on-change");
    expect(systemPictureState(before)).toBe("missing");
    drawElsewhere(before);
    // Remembered as missing: the disk is not read on every compose.
    expect(systemPictureState(before)).toBe("missing");
    expect(systemPictureState(evidenceFor("missing-on-change", [{ from: "a", to: "b" }]))).toBe("missing");
    expect(systemPictureState(before)).toBe("drawn");
  });

  it("after a while, so a picture another process drew is found", () => {
    const evidence = evidenceFor("missing-for-a-while");
    expect(systemPictureState(evidence)).toBe("missing");
    drawElsewhere(evidence);
    expect(systemPictureState(evidence)).toBe("missing");
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 10 * 60_000);
    expect(systemPictureState(evidence)).toBe("drawn");
  });
});
