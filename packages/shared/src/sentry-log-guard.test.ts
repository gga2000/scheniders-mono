import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Server warnings and errors go to Sentry Logs (consoleLoggingIntegration in
 * every app's server and edge config). The log line is util.format of the
 * console arguments, so an object argument lands in it whole, a customer's
 * name included. scrubSentryLog rebuilds the line from the scrubbed
 * arguments when the call is `console.warn("text", value, ...)`. Two other
 * shapes leave no arguments to rebuild from, so they stay out of the code:
 * an object as the first argument, and %s-style substitutions in the text.
 */

const ROOT = join(__dirname, "..", "..", "..");
const OBJECT_FIRST = /console\.(?:warn|error)\(\s*\{/;
const SUBSTITUTION = /console\.(?:warn|error)\(\s*(["'`])(?:(?!\1)[^\\]|\\.)*%[sdifocOj]/;

function sourceFiles(dir: string, out: string[]): string[] {
    for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name.startsWith(".") || name === "graphify-out" || name === "public") continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) sourceFiles(path, out);
        else if (/\.tsx?$/.test(name) && !/\.(test|spec|stories)\.tsx?$/.test(name)) out.push(path);
    }
    return out;
}

describe("console lines that become Sentry logs", () => {
    it("never log an object first or use %s substitutions in warn or error", () => {
        const files = [
            ...["platform", "storefront", "admin"].flatMap((app) => sourceFiles(join(ROOT, "apps", app), [])),
            ...readdirSync(join(ROOT, "packages")).flatMap((pkg) => sourceFiles(join(ROOT, "packages", pkg, "src"), [])),
        ];
        expect(files.length).toBeGreaterThan(500);
        const offenders = files.filter((file) => {
            const source = readFileSync(file, "utf8");
            return OBJECT_FIRST.test(source) || SUBSTITUTION.test(source);
        });
        expect(offenders.map((file) => file.slice(ROOT.length + 1))).toEqual([]);
    });

    it("catches both shapes", () => {
        expect(OBJECT_FIRST.test('console.error({ customer_name }, "send failed")')).toBe(true);
        expect(SUBSTITUTION.test('console.warn("send failed for %s", name)')).toBe(true);
        expect(SUBSTITUTION.test("console.error(`order %d`, id)")).toBe(true);
        expect(OBJECT_FIRST.test('console.error("send failed", { customer_name })')).toBe(false);
        expect(SUBSTITUTION.test('console.warn("100% done", value)')).toBe(false);
    });
});
