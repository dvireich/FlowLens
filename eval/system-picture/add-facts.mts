// Adds the runtime facts of a repository to an earlier read's result (for the scorer's grounding
// check), the same way run-read exports them. Facts depend only on the code, so no model is asked.
//
//   node eval/system-picture/run.mjs eval/system-picture/add-facts.mts <repoPath> <prediction.json>
import fs from "node:fs";
import { collectRuntimeFacts, processesOf } from "../../src/core/runtime-facts.ts";
import { MoleCodeEngine } from "../../src/core/engine.ts";
import { collectArchitectureEvidence } from "../../src/core/architecture-model.ts";

const [repo, file] = process.argv.slice(2);
const pred = JSON.parse(fs.readFileSync(file!, "utf8"));
const facts = await collectRuntimeFacts(repo!);
// The outside systems the code talks to, found from what each file imports (no model asked).
process.env.MOLECODE_DISABLE_BG_AI = "1";
const engine = new MoleCodeEngine({ initialTarget: { cwd: repo! }, watch: false, prefetchLanguages: false });
const snap = await engine.initialize();
engine.dispose();
const outsideSystems = Object.fromEntries(collectArchitectureEvidence(snap).modules.filter((m) => m.externalSystems.length > 0).map((m) => [m.path, m.externalSystems]));
pred.facts = {
  calls: facts.calls.map((c) => ({ file: c.file, servedBy: c.servedBy, via: c.via, service: c.service, host: c.host })),
  hostLinks: facts.hostLinks,
  units: facts.units.map((u) => ({ id: u.id, kind: u.kind, hostName: u.hostName, references: u.references })),
  processes: Object.fromEntries(processesOf(facts)),
  unitOfFile: Object.fromEntries(facts.unitOfFile),
  messages: facts.messages.map((m) => ({ file: m.file, role: m.role, topic: m.topic })),
  stores: facts.stores.map((s) => ({ file: s.file, kind: s.kind, name: s.name })),
  endpoints: facts.endpoints.map((e) => ({ file: e.file, method: e.method, path: e.path })),
  workers: facts.workers.map((w) => ({ file: w.file, kind: w.kind })),
  resources: facts.resources.map((r) => ({ id: r.id, name: r.name, kind: r.kind, usedBy: r.usedBy })),
  outsideSystems
};
fs.writeFileSync(file!, JSON.stringify(pred, null, 2));
console.error(`[facts] ${file}: ${facts.calls.length} calls, ${facts.hostLinks.length} host links, ${Object.keys(outsideSystems).length} files with outside systems`);
process.exit(0);
