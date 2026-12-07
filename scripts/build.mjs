import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeBuildId } from "./build-id.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");
const extDir = path.join(rootDir, ".github", "extensions", "molecode");

fs.mkdirSync(distDir, { recursive: true });
fs.mkdirSync(extDir, { recursive: true });

const commonOptions = {
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  sourcemap: false,
  logLevel: "info",
  // Same id as the UI bundle (vite.config.ts), so the UI can tell a server from other source.
  define: { __MOLECODE_BUILD_ID__: JSON.stringify(computeBuildId(rootDir)) }
};

await build({
  ...commonOptions,
  entryPoints: [path.join(rootDir, "src", "index.ts")],
  outfile: path.join(distDir, "index.mjs")
});

await build({
  ...commonOptions,
  entryPoints: [path.join(rootDir, "src", "cli.ts")],
  outfile: path.join(distDir, "cli.mjs"),
  banner: {
    js: "#!/usr/bin/env node"
  }
});

await build({
  ...commonOptions,
  entryPoints: [path.join(rootDir, "src", "core", "parse-worker.ts")],
  outfile: path.join(distDir, "parse-worker.mjs")
});

fs.copyFileSync(
  path.join(distDir, "parse-worker.mjs"),
  path.join(extDir, "parse-worker.mjs")
);

await build({
  ...commonOptions,
  entryPoints: [path.join(rootDir, "src", "extension.ts")],
  outfile: path.join(extDir, "extension.mjs"),
  external: ["@microsoft/copilot-sdk/extension"]
});

const publicSrc = path.join(distDir, "public");
const extPublicDest = path.join(extDir, "public");
if (fs.existsSync(publicSrc)) {
  fs.rmSync(extPublicDest, { recursive: true, force: true });
  fs.cpSync(publicSrc, extPublicDest, { recursive: true });
}

const skillsSrc = path.join(rootDir, "skills");
const extSkillsDest = path.join(extDir, "skills");
if (fs.existsSync(skillsSrc)) {
  fs.rmSync(extSkillsDest, { recursive: true, force: true });
  fs.cpSync(skillsSrc, extSkillsDest, { recursive: true });
}
