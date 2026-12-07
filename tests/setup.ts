import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

// Tests never read or write the developer's own settings and caches (~/.molecode): a language or an
// AI provider chosen in the app must not change what the tests see.
let isolatedHome: string | undefined;
if (!process.env.MOLECODE_HOME) {
  isolatedHome = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-test-home-"));
  process.env.MOLECODE_HOME = isolatedHome;
}

afterAll(() => {
  if (!isolatedHome) return;
  try {
    fs.rmSync(isolatedHome, { recursive: true, force: true });
  } catch {
    // A worker may still hold a cache file open on Windows.
  }
});
