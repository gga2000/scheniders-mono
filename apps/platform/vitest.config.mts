import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { sectionsLazyAlias } from "../../packages/sections/vitest.lazy-alias";

// Vitest config for the platform app. Mirrors the Next.js `@/*` aliases
// so test files can import platform modules the same way the app does.
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: [
            sectionsLazyAlias,
            { find: "@/hooks", replacement: path.resolve(__dirname, "./hooks") },
            { find: "@/lib", replacement: path.resolve(__dirname, "./lib") },
            { find: "@/components", replacement: path.resolve(__dirname, "./components") },
            { find: "@/app", replacement: path.resolve(__dirname, "./app") },
            { find: "@/types", replacement: path.resolve(__dirname, "./types") },
            { find: "@/store", replacement: path.resolve(__dirname, "./store") },
            { find: "@scheniders/shared", replacement: path.resolve(__dirname, "../../packages/shared/src") },
            { find: "@scheniders/sections", replacement: path.resolve(__dirname, "../../packages/sections/src") },
        ],
    },
    test: {
        environment: "jsdom",
        globals: false,
        setupFiles: [path.resolve(__dirname, "./vitest.setup.ts")],
        env: {
            // Stub the runtime supabase env so modules that import
            // `lib/supabase.ts` transitively (e.g. section-list-panel
            // pulling in section-edit-panel → AutoForm) don't trip the
            // env-validation guard during tests.
            NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co",
            NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
        },
        include: [
            "components/**/*.test.ts",
            "components/**/*.test.tsx",
            "hooks/**/*.test.ts",
            "hooks/**/*.test.tsx",
            "lib/**/*.test.ts",
            "lib/**/*.test.tsx",
            "app/api/**/*.test.ts",
            // Server actions are public POST endpoints; their guard tests
            // must be collected like the API routes'.
            "app/actions/**/*.test.ts",
            // Route handlers outside /api (the Google link claim) are public
            // GET endpoints too.
            "app/link-google/**/*.test.ts",
            // Root-document tests (layout / global-error) sit beside the files
            // they render, at the top of app/.
            "app/*.test.tsx",
            // ARCH-6: store/ had no include pattern, so a test placed beside the
            // Zustand slices was silently never collected.
            "store/**/*.test.ts",
            "apps/platform/store/**/*.test.ts",
            "apps/platform/components/**/*.test.ts",
            "apps/platform/components/**/*.test.tsx",
            "apps/platform/hooks/**/*.test.ts",
            "apps/platform/hooks/**/*.test.tsx",
            "apps/platform/lib/**/*.test.ts",
            "apps/platform/lib/**/*.test.tsx",
            "apps/platform/app/api/**/*.test.ts",
            "apps/platform/app/actions/**/*.test.ts",
            "apps/platform/app/link-google/**/*.test.ts",
            "apps/platform/app/*.test.tsx",
        ],
    },
});
