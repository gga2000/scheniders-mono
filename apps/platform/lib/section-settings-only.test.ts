import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import sectionSettingsOnly from "../build-loaders/section-settings-only.js";

const REPO = join(__dirname, "../../..");
const read = (dir: string) =>
    readdirSync(join(REPO, dir), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|node_modules|\.next/.test(file))
        .map((file) => ({ file, source: readFileSync(join(REPO, dir, file), "utf8") }));

describe("section-settings-only loader", () => {
    const sections = read("packages/sections/src").filter(({ file, source }) => file.endsWith(".tsx") && /^registerSection\(/m.test(source));

    it("takes the drawing out of every section, and nothing else", () => {
        expect(sections.length).toBeGreaterThan(100);
        for (const { file, source } of sections) {
            const before = source.split("\n");
            const after = sectionSettingsOnly(source).split("\n");
            const changed = before.filter((line, i) => line !== after[i]);
            expect(after.length, file).toBe(before.length);
            expect(changed, file).toEqual([expect.stringMatching(/^ {2}render: /)]);
        }
    });

    it("leaves a file that registers no section alone", () => {
        const source = "const table = {\n  render: Row,\n};\n";
        expect(sectionSettingsOnly(source)).toBe(source);
    });

    // The drawing is missing in the browser, so nothing here may ask for it.
    it("finds no merchant app code that draws a section", () => {
        const drawing = ["app", "components", "hooks", "lib"]
            .flatMap((dir) => read(`apps/platform/${dir}`))
            .filter(({ source }) => /\bRender(Section|Page)\b[^;]*from "@scheniders\/sections"/.test(source));
        expect(drawing.map(({ file }) => file)).toEqual([]);
    });
});
