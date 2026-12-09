// Bundles a TypeScript entry with esbuild (into node_modules/.cache) and runs it:
//   node eval/system-picture/run.mjs <entry.mts> [args]
// Each run has its own bundle, so several reads can run side by side.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [entry, ...args] = process.argv.slice(2);
const out = path.join(process.cwd(), "node_modules", ".cache", "molecode-scratch", `${path.basename(entry).replace(/\.mts$/, "")}-${process.pid}.bundle.mjs`);
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", logLevel: "error", sourcemap: "inline" });
const r = spawnSync(process.execPath, [...(process.env.NODE_FLAGS ? process.env.NODE_FLAGS.split(" ") : []), "--enable-source-maps", out, ...args], { stdio: "inherit" });
fs.rmSync(out, { force: true });
process.exit(r.status ?? 1);
