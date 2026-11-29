import { defineConfig } from "vitest/config";
import path from "node:path";
import { sectionsLazyAlias } from "./vitest.lazy-alias";

export default defineConfig({
  resolve: {
    alias: [
      sectionsLazyAlias,
      { find: "@scheniders/shared", replacement: path.resolve(__dirname, "../shared/src") },
    ],
  },
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "node",
    globals: false,
    setupFiles: [path.resolve(__dirname, "src/_test-setup.ts")],
  },
});
