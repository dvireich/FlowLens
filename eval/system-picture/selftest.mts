// Proves the grounding check catches what it should: every negative fixture is flagged for its one
// invented statement (the arrow, and the flow step that repeats it) and nothing else, and the positive
// fixture is fully grounded.
//
//   node eval/system-picture/run.mjs eval/system-picture/selftest.mts
import fs from "node:fs";
import path from "node:path";
import { findUngrounded, type GroundingPrediction } from "./grounding.mts";

interface Fixture extends GroundingPrediction {
  about: string;
  expect: { grounded: true } | { flagged: { what: string; reason: string } };
}

// Run from the repository root, like every script here (run.mjs bundles into node_modules/.cache).
const fixtureDir = path.join("eval", "system-picture", "fixtures");
let failures = 0;
for (const name of fs.readdirSync(fixtureDir).filter((f) => f.endsWith(".json")).sort()) {
  const fixture = JSON.parse(fs.readFileSync(path.join(fixtureDir, name), "utf8")) as Fixture;
  const found = findUngrounded(fixture);
  const shown = found.map((u) => `${u.what}: ${u.reason}`).join("; ") || "nothing";
  let pass: boolean;
  if ("grounded" in fixture.expect) pass = found.length === 0;
  else {
    const want = fixture.expect.flagged;
    pass = found.length > 0 && found.every((u) => u.what.includes(want.what) && u.reason.includes(want.reason));
  }
  if (!pass) failures += 1;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}: flagged ${shown}`);
}
if (failures > 0) {
  console.error(`${failures} fixture(s) failed`);
  process.exit(1);
}
console.log("all fixtures behave");
