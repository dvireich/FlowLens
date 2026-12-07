import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { computeBuildId } from "./scripts/build-id.mjs";

export default defineConfig({
  plugins: [react()],
  base: "./",
  // The server bundles carry the same id (scripts/build.mjs): the UI knows when it is served by
  // a server built from other source.
  define: {
    __MOLECODE_BUILD_ID__: JSON.stringify(computeBuildId(__dirname))
  },
  build: {
    outDir: path.resolve(__dirname, "dist/public"),
    emptyOutDir: true,
    sourcemap: false
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:4477"
    }
  },
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**", "dist/**"],
    setupFiles: ["tests/setup.ts"],
    testTimeout: 30000
  }
});
