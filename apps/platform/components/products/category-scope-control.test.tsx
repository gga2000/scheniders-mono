import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ar } from "@/lib/i18n-ar";
import { en } from "@/lib/i18n-en";

/**
 * Both places that show who a category is for build the hover hint's name as
 * `${labelKey}Hint`, so a search for the full name finds nothing and the text
 * looks unused. One was deleted that way on 2026-12-24.
 */
const USERS = [
    "components/products/category-scope-control.tsx",
    "components/categories/v2/category-filters-bar.tsx",
];

describe("category audience hints", () => {
    it.each(USERS)("%s: every choice has its hint in Arabic and English", (file) => {
        const source = readFileSync(path.resolve(__dirname, "../..", file), "utf8");
        const keys = [...source.matchAll(/labelKey: "([^"]+)"/g)].map((m) => m[1]);
        expect(keys).toContain("categories.scope.both");
        for (const key of keys) {
            expect(ar, key).toHaveProperty([`${key}Hint`]);
            expect(en, key).toHaveProperty([`${key}Hint`]);
        }
    });
});
