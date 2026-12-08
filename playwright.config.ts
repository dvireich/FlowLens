import { defineConfig } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// The specs run the MoleCode server in-process: keep the developer's own settings (language,
// AI provider, accounts) out of them so every run starts from the defaults. Each worker process
// loads this file again and gets a file of its own: workers run specs side by side, and one
// spec's language or recent targets must never show up in another's.
const settingsOwner = process.env.MOLECODE_E2E_SETTINGS_PID;
if (!process.env.MOLECODE_SETTINGS_PATH || (settingsOwner && settingsOwner !== String(process.pid))) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "molecode-e2e-settings-"));
  process.env.MOLECODE_SETTINGS_PATH = path.join(dir, "settings.json");
  process.env.MOLECODE_E2E_SETTINGS_PID = String(process.pid);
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
