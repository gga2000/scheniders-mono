import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";

/*
 * Reem Kufi (and its Fun and Ink cuts) is banned from every screen, store
 * look and printed paper (owner's rule). This reads the source of every app
 * and package, so naming the font anywhere fails here.
 */

const BANNED = /reem[\s_+-]?kufi/i;
const SOURCE = /\.(tsx?|css|mjs|json|html)$/;
const REPO = join(__dirname, "../../..");

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) return [];
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return SOURCE.test(entry.name) && entry.name !== basename(__filename) ? [path] : [];
    });
}

describe("the banned font", () => {
    it("is named nowhere in the apps or packages", () => {
        const files = [...sourceFiles(join(REPO, "apps")), ...sourceFiles(join(REPO, "packages"))];
        expect(files.length).toBeGreaterThan(1000);
        const offenders = files.filter((path) => BANNED.test(readFileSync(path, "utf8"))).map((path) => relative(REPO, path));
        expect(offenders).toEqual([]);
    });

    it("is recognised however it is written", () => {
        for (const name of ["Reem Kufi", "Reem+Kufi", "Reem_Kufi", "ReemKufi", "reem-kufi", "Reem Kufi Fun"]) {
            expect(BANNED.test(name), name).toBe(true);
        }
        expect(BANNED.test("Noto Kufi Arabic")).toBe(false);
    });
});
