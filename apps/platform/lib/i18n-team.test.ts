import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ar } from "./i18n-team";
import { en } from "./i18n-team.en";

const team = { ar, en };

/**
 * i18n-en.ts and i18n-ar.ts spread these in first, so a later literal key of the same name in
 * that file silently wins (`team.title` once did, turning "Team & Permissions"
 * into "Team Dashboard"). Keys here must not be redefined there.
 */
describe("team strings do not collide with the main dictionary", () => {
    for (const locale of ["en", "ar"] as const) {
        it(`${locale}: no key is redefined in i18n-${locale}.ts`, () => {
            const source = readFileSync(join(__dirname, `i18n-${locale}.ts`), "utf8");
            const clashes = Object.keys(team[locale]).filter((key) =>
                new RegExp(`^\\s*"${key.replace(/\./g, "\\.")}":`, "m").test(source),
            );
            expect(clashes).toEqual([]);
        });
    }
});
