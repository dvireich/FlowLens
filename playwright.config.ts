import { defineConfig } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// The specs run the MoleCode server in-process: keep the developer's own settings (language,
// AI provider, accounts) out of them so every run starts from the defaults.
if (!process.env.MOLECODE_SETTINGS_PATH) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-e2e-settings-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(dir, "settings.json");
}

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  retries: 0,
  use: {
    headless: true,
    viewport: { width: 1440, height: 900 }
  }
});
