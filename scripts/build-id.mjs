import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * One id for one version of the source: the UI and the server bundles both carry it, so a page
 * served by a server built from other source (an extension host still running the old version
 * after an update) can tell, and say so. Same source, same id, on every platform.
 */
export function computeBuildId(rootDir) {
  const hash = crypto.createHash("sha256");
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push(full);
    }
  };
  for (const dir of ["src", "skills"]) {
    const full = path.join(rootDir, dir);
    if (fs.existsSync(full)) walk(full);
  }
  files.push(path.join(rootDir, "package.json"));
  for (const file of files.sort()) {
    hash.update(path.relative(rootDir, file).replace(/\\/g, "/"));
    hash.update(fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"));
  }
  return hash.digest("hex").slice(0, 12);
}
