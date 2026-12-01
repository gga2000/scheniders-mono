import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { translations } from "./i18n";

/**
 * t() returns the key itself when a dictionary lacks it, so a missing key
 * ships as raw text: the POS branch strip on Till › Shops showed
 * "shops.branches.nextPrice" under its headline (new-merchant test C4 review).
 * This checks every key the till area passes to t(), including both arms of
 * a `t(cond ? "a" : "b")`, against both dictionaries.
 */
const ROOT = join(dirname(__filename), "..");
const SCAN = ["app/till", "components/shops", "components/till", "lib/till", "hooks/use-shops.ts"];

// Dotted lower-camel keys only: skips incidental strings like "@" or "en".
const DOTTED_KEY = /^[a-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+$/;

function sourceFiles(path: string): string[] {
    if (!statSync(path).isDirectory()) return [path];
    return readdirSync(path).flatMap((name) => {
        const full = join(path, name);
        if (statSync(full).isDirectory()) return sourceFiles(full);
        return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [full] : [];
    });
}

/** The keys in the first argument of every t( call: a literal, or the literals of a ternary. */
function keysPassedToT(source: string): string[] {
    const keys: string[] = [];
    for (const call of source.matchAll(/\bt\(/g)) {
        const start = (call.index ?? 0) + call[0].length;
        let depth = 1;
        let end = start;
        for (; end < source.length; end++) {
            const c = source[end];
            if (c === "(" || c === "[" || c === "{") depth++;
            else if (c === ")" || c === "]" || c === "}") depth--;
            if (depth === 0 || (c === "," && depth === 1)) break;
        }
        for (const literal of source.slice(start, end).matchAll(/"([^"\\]+)"/g)) {
            if (DOTTED_KEY.test(literal[1])) keys.push(literal[1]);
        }
    }
    return keys;
}

const files = SCAN.flatMap((p) => sourceFiles(join(ROOT, p)));
const used = new Map<string, string>();
for (const file of files) {
    for (const key of keysPassedToT(readFileSync(file, "utf8"))) {
        if (!used.has(key)) used.set(key, relative(ROOT, file));
    }
}

describe("till-area translation keys exist", () => {
    it("reads both arms of a ternary and stops at the first argument", () => {
        expect(keysPassedToT(`t(paid ? "a.now" : "a.later", { n: f("b.not") })`)).toEqual(["a.now", "a.later"]);
        expect(keysPassedToT(`t("a.plain") + set("b.not")`)).toEqual(["a.plain"]);
    });

    it("scans the till area", () => {
        expect(files.length).toBeGreaterThan(30);
        expect(used.has("shops.branches.price")).toBe(true);
        // A key only ever passed in a ternary, and one passed on to a helper.
        expect(used.has("shops.branches.paidWithPlan")).toBe(true);
        expect(used.has("shops.branches.askOwnerPlan")).toBe(true);
    });

    it.each(["en", "ar"] as const)("every key resolves in %s", (locale) => {
        const missing = [...used].filter(([key]) => !(key in translations[locale])).map(([k, f]) => `${k} (${f})`);
        expect(missing).toEqual([]);
    });
});
