import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { collectRuntimeFacts } from "../src/core/runtime-facts.js";
import { runCmd } from "../src/core/git-utils.js";

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

async function committedRepo(files: Record<string, string>): Promise<{ repo: string; commit: string }> {
  const repo = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "molecode-review-")));
  dirs.push(repo);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), body);
  }
  await runCmd("git", ["init", "-b", "main"], repo);
  await runCmd("git", ["add", "-A"], repo);
  await runCmd("git", ["-c", "user.name=MoleCode", "-c", "user.email=molecode@example.com", "commit", "-q", "-m", "init"], repo);
  const commit = (await runCmd("git", ["rev-parse", "HEAD"], repo)).stdout.trim();
  return { repo, commit };
}

describe("Runtime facts: calls to other hosts", () => {
  it("resolves a call to a host the repository runs, and keeps a call to any other host outside", async () => {
    const { repo } = await committedRepo({
      "docker-compose.yml": "services:\n  orders:\n    build: ./orders\n  web:\n    build: ./web\n",
      "orders/package.json": JSON.stringify({ name: "orders-service", dependencies: { express: "^4" } }),
      "orders/server.js": 'app.get("/orders", list);\n',
      "web/package.json": JSON.stringify({ name: "web-app", dependencies: { express: "^4" } }),
      "web/client.js": 'export async function load() {\n  await fetch("http://orders/orders");\n  await fetch("http://unrelated/orders");\n}\n'
    });
    const facts = await collectRuntimeFacts(repo);
    const calls = facts.calls.filter((c) => c.file === "web/client.js");
    expect(calls).toContainEqual(expect.objectContaining({ via: "http", path: "/orders", servedBy: "orders/server.js", service: "orders" }));
    expect(calls).toContainEqual({ file: "web/client.js", via: "http", host: "unrelated" });
    expect(calls.filter((c) => c.servedBy)).toHaveLength(1);
  });
});

describe("Runtime facts: byte budget", () => {
  const files = {
    "service/package.json": JSON.stringify({ name: "orders", dependencies: { express: "^4" } }),
    "service/server.ts": 'app.get("/orders", list);\n',
    ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`zz/big${i}.ts`, `app.get("/big${i}", h);\n${"// padding\n".repeat(400)}`]))
  };

  it("stops reading at the byte budget and still reads manifests and source first, at a commit and in the working tree", async () => {
    const { repo, commit } = await committedRepo(files);
    for (const revision of [commit, "WORKING"]) {
      const told: string[] = [];
      const facts = await collectRuntimeFacts(repo, { revision, maxBytes: 1000, log: (m) => told.push(m) });
      expect(facts.units.map((u) => u.name)).toEqual(["orders"]);
      expect(facts.endpoints).toEqual([{ file: "service/server.ts", method: "GET", path: "/orders" }]);
      expect(told.join(" ")).toMatch(/left out 6\b/);
    }
    const all = await collectRuntimeFacts(repo, { revision: commit });
    expect(all.endpoints).toHaveLength(7);
  });
});

describe("Runtime facts: Node stores, job queues and messaging", () => {
  it("reads PostgreSQL through kysely and pg, BullMQ queues, NATS subjects, and a unit's manifest dependencies", async () => {
    const { repo } = await committedRepo({
      "api/package.json": JSON.stringify({ name: "orders-api", dependencies: { express: "^4", kysely: "^0.27", pg: "^8", bullmq: "^5", nats: "^2" } }),
      "api/src/db.ts": 'import { Kysely, PostgresDialect } from "kysely";\nimport { Pool } from "pg";\nexport const db = new Kysely({ dialect: new PostgresDialect({ pool: new Pool() }) });\n',
      "api/src/queue.ts": 'import { Queue } from "bullmq";\nexport const emails = new Queue("emails", { connection });\nexport async function welcome(): Promise<void> {\n  await emails.add("welcome", {});\n}\n',
      "api/src/events.ts": 'import { connect } from "nats";\nconst nc = await connect();\nnc.publish("orders.created", data);\n',
      "mailer/package.json": JSON.stringify({ name: "mailer", dependencies: { bullmq: "^5" } }),
      "mailer/src/main.ts": 'import { Worker } from "bullmq";\nnew Worker("emails", async (job) => send(job), { connection });\n',
      "notifier/package.json": JSON.stringify({ name: "notifier", dependencies: { "@nats-io/transport-node": "^3" } }),
      "notifier/src/listen.ts": 'import { connect } from "@nats-io/transport-node";\nconst nc = await connect();\nnc.subscribe("orders.created");\n',
      "reports/package.json": JSON.stringify({ name: "reports", dependencies: { pg: "^8" } }),
      "reports/src/index.ts": 'import { query } from "./db-helpers";\nexport const run = () => query("select 1");\n'
    });
    const facts = await collectRuntimeFacts(repo);

    expect(facts.stores).toEqual(
      expect.arrayContaining([
        { file: "api/src/db.ts", kind: "PostgreSQL database" },
        { file: "api/src/queue.ts", kind: "Redis job queue (BullMQ)", name: "emails" },
        { file: "api/src/events.ts", kind: "NATS message bus" },
        { file: "notifier/src/listen.ts", kind: "NATS message bus" },
        // Manifest dependencies are evidence for the whole unit, even where no file imports the package.
        { file: "reports/package.json", kind: "PostgreSQL database" },
        { file: "mailer/package.json", kind: "Redis job queue (BullMQ)" }
      ])
    );
    // A SQL product named by the dialect or driver stands for the query builder's generic SQL database.
    expect(facts.stores.filter((s) => s.file.startsWith("api/") && s.kind === "sql database")).toEqual([]);
    expect(facts.stores.filter((s) => s.file === "api/package.json").map((s) => s.kind).sort()).toEqual([
      "NATS message bus",
      "PostgreSQL database",
      "Redis job queue (BullMQ)"
    ]);
    expect(facts.messages).toEqual(
      expect.arrayContaining([
        { file: "api/src/queue.ts", topic: "emails", role: "publishes" },
        { file: "mailer/src/main.ts", topic: "emails", role: "consumes" },
        { file: "api/src/events.ts", topic: "orders.created", role: "publishes" },
        { file: "notifier/src/listen.ts", topic: "orders.created", role: "consumes" }
      ])
    );
    expect(facts.workers).toContainEqual({ file: "mailer/src/main.ts", kind: "queue", name: "emails" });
  });
});
