import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { isPlanFeature } from "@scheniders/shared/plan-features";
import { describe, expect, it } from "vitest";
import { ar } from "@/lib/i18n-ar";

/*
 * A page that asks for a text by a name nobody wrote shows the bare name to the
 * merchant, and in a production build it also fetches the whole dictionary
 * (219 KB zipped) to look for it (lib/missing-texts.ts). It happens when a text
 * is renamed on one side only: «قيد التوصيل» on the phone's Home did, 25 Dec 2026.
 */
const ROOT = path.resolve(__dirname, "..");
const NAMESPACES = new Set(Object.keys(ar).map((key) => key.split(".")[0]));

const known = (key: string) => key in ar || `${key}.other` in ar;
/** A literal may also be the start of names built at run time (`phone.home.need` + `.new`). */
const startsNames = (key: string) => Object.keys(ar).some((name) => name.startsWith(`${key}.`));

function sources(dir: string): string[] {
    return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "node_modules" || entry.name.startsWith(".") ? [] : sources(file);
        return /\.tsx?$/.test(entry.name) && !/\.(test|stories)\./.test(entry.name) && !file.startsWith(path.join("lib", "i18n")) ? [file] : [];
    });
}
const missing = (files: string[], names: RegExp, exists: (key: string) => boolean) =>
    files.flatMap((file) =>
        [...readFileSync(path.join(ROOT, file), "utf8").matchAll(names)].map((match) => match[2]).filter((key) => !exists(key)).map((key) => `${file}: ${key}`));

describe("texts asked for by name", () => {
    it("exist, wherever t() is called", () => {
        const files = ["app", "components", "hooks", "lib"].flatMap(sources);
        expect(files.length).toBeGreaterThan(1000);
        expect(missing(files, /\bt\(\s*(["'])([a-zA-Z]\w*(?:\.[\w-]+)+)\1/g, known)).toEqual([]);
    });

    it("exist in the phone app's lists of names too", () => {
        const files = [...sources("components/mobile"), "lib/phone-app.ts"];
        const notAText = (name: string) => !NAMESPACES.has(name.split(".")[0]) || isPlanFeature(name);
        const inUse = (key: string) => notAText(key) || known(key) || startsNames(key);
        expect(missing(files, /(["'])([a-z][a-zA-Z]*(?:\.\w+)+)\1/g, inUse)).toEqual([]);
    });
});
