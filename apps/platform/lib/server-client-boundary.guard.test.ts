import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, join, relative } from "node:path";

/*
 * Code that only ever runs on the server (route handlers, server actions, the
 * Claude connector tools) must not reach a module marked "use client". Next
 * swaps such a module's exports for client references on the server, and
 * calling one throws "Attempted to call normalizeOrder() from the server"
 * (SCHENIDERS-2P: every connector tool that looks up an order failed). Unit
 * tests cannot see it: under vitest the directive is just a string.
 *
 * Followed through every value import, starting from the server-only files.
 * `import type` is erased at build time and is not followed.
 */

const root = join(__dirname, "..");
const SERVER_ROOTS = [/^app\/api\//, /^lib\/mcp\//, /^app\/actions\//];
const USE_CLIENT = /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use client["']/;
const USE_SERVER = /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use server["']/;
const SERVER_ONLY_MODULES = new Set(["next/headers", "server-only", ...builtinModules]);
const isServerOnly = (spec: string) => spec.startsWith("node:") || SERVER_ONLY_MODULES.has(spec);
const BOTH_DICTIONARIES = /^\s*import\s*\{[^}]*\btranslations\b[^}]*\}\s*from\s*["']@\/lib\/i18n["']/m;
const VALUE_IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm;

function sourceFiles(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name.startsWith(".")) continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) sourceFiles(path, out);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
    }
    return out;
}

function resolve(spec: string, from: string): string | null {
    let base: string;
    if (spec.startsWith("@/")) base = join(root, spec.slice(2));
    else if (spec.startsWith(".")) base = join(dirname(from), spec);
    else return null;
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
        // Code only: a stylesheet import (./orders-dark.css) has no imports to follow.
        if (/\.tsx?$/.test(candidate) && existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    }
    return null;
}

describe("server-only code and \"use client\" modules", () => {
    it("no route handler, server action or connector tool reaches a \"use client\" module", () => {
        const files = ["app", "lib"].flatMap((d) => sourceFiles(join(root, d)));
        const starts = files.filter((f) => {
            const rel = relative(root, f);
            return SERVER_ROOTS.some((re) => re.test(rel)) || USE_SERVER.test(readFileSync(f, "utf8"));
        });

        const offenders = new Set<string>();
        const seen = new Set<string>();
        const visit = (file: string, from: string) => {
            const src = readFileSync(file, "utf8");
            if (USE_CLIENT.test(src)) {
                offenders.add(`${relative(root, from)} -> ${relative(root, file)}`);
                return;
            }
            if (seen.has(file)) return;
            seen.add(file);
            for (const [, spec] of src.matchAll(VALUE_IMPORT)) {
                const next = resolve(spec, file);
                if (next) visit(next, file);
            }
        };
        for (const start of starts) visit(start, start);

        expect([...offenders].sort()).toEqual([]);
    });

    /*
     * The other way round: a "use client" module is also bundled for the
     * browser, so nothing it reaches may import next/headers (cookies(),
     * headers()) or "server-only". The build fails on it, and CI does not
     * build every PR: #1861 passed CI and failed the production build when an
     * order screen reached lib/supabase-server.ts through lib/prime/client.ts.
     *
     * Nor Node's own modules: the build does not fail on those, it ships a
     * browser stand-in, and node:crypto alone is 133 KB zipped.
     *
     * Nor a module that holds both dictionaries: lib/i18n-split.guard.test.ts
     * lets named server code do that, and this keeps that code on the server.
     */
    it("no \"use client\" module reaches server-only code", () => {
        const files = ["app", "components", "hooks", "lib", "store"]
            .filter((d) => existsSync(join(root, d)))
            .flatMap((d) => sourceFiles(join(root, d)));
        const starts = files.filter((f) => USE_CLIENT.test(readFileSync(f, "utf8")));

        const offenders = new Set<string>();
        const seen = new Set<string>();
        const visit = (file: string, start: string) => {
            if (seen.has(file)) return;
            seen.add(file);
            const src = readFileSync(file, "utf8");
            // A "use server" module reaches the browser only as references to its actions.
            if (USE_SERVER.test(src)) return;
            if (BOTH_DICTIONARIES.test(src)) offenders.add(`${relative(root, start)} -> ... -> ${relative(root, file)} imports both dictionaries`);
            for (const [, spec] of src.matchAll(VALUE_IMPORT)) {
                if (isServerOnly(spec)) {
                    offenders.add(`${relative(root, start)} -> ... -> ${relative(root, file)} imports ${spec}`);
                    continue;
                }
                const next = resolve(spec, file);
                if (next) visit(next, start);
            }
        };
        for (const start of starts) visit(start, start);

        expect([...offenders].sort()).toEqual([]);
    });
});
