import { defineConfig } from "vitest/config";
import path from "node:path";
import { sectionsLazyAlias } from "../../packages/sections/vitest.lazy-alias";

// Vitest config for the storefront app. Maps the `@/*` and
// `@scheniders/shared` aliases so test files can import storefront
// modules and the shared package the same way Next.js does.
export default defineConfig({
  resolve: {
    alias: [
      sectionsLazyAlias,
      { find: "@/lib", replacement: path.resolve(__dirname, "./lib") },
      { find: "@/components", replacement: path.resolve(__dirname, "./components") },
      { find: "@/app", replacement: path.resolve(__dirname, "./app") },
      { find: "@/templates", replacement: path.resolve(__dirname, "./templates") },
      { find: "@scheniders/sections", replacement: path.resolve(__dirname, "../../packages/sections/src") },
      { find: "@scheniders/shared", replacement: path.resolve(__dirname, "../../packages/shared/src") },
      { find: "@scheniders/ui", replacement: path.resolve(__dirname, "../../packages/ui/src") },
    ],
  },
  test: {
    environment: "node",
    setupFiles: [path.resolve(__dirname, "./vitest.setup.ts")],
    // Match both relative (when run from `apps/storefront`) and absolute
    // (when run from the repo root with a path filter) test locations.
    include: [
      "components/**/*.test.ts",
      "components/**/*.test.tsx",
      "lib/**/*.test.ts",
      "lib/**/*.test.tsx",
      "app/**/*.test.ts",
      "app/**/*.test.tsx",
      "apps/storefront/components/**/*.test.ts",
      "apps/storefront/components/**/*.test.tsx",
      "apps/storefront/lib/**/*.test.ts",
      "apps/storefront/lib/**/*.test.tsx",
      "apps/storefront/app/**/*.test.ts",
      "apps/storefront/app/**/*.test.tsx",
    ],
    // Component DOM tests need jsdom; section render-smoke tests use SSR
    // and stay on node. Match by glob so each test gets the right env
    // without forcing the whole suite onto jsdom.
    environmentMatchGlobs: [
      ["**/components/**/*.test.tsx", "jsdom"],
      ["**/components/**/*.test.ts", "jsdom"],
    ],
  },
});
