import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import sectionSettingsOnly from "../build-loaders/section-settings-only.mjs";

const REPO = join(__dirname, "../../..");
const read = (dir: string) =>
    readdirSync(join(REPO, dir), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|node_modules|\.next/.test(file))
        .map((file) => ({ file, source: readFileSync(join(REPO, dir, file), "utf8") }));

/** The names a set of files uses and nobody declares: TypeScript's "Cannot find name". */
function missingNames(sources: Map<string, string>): string[] {
    const program = ts.createProgram([...sources.keys()], { noResolve: true, noLib: true, jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ESNext }, {
        getSourceFile: (name, target) => ts.createSourceFile(name, sources.get(name)!, target, false, ts.ScriptKind.TSX),
        getDefaultLibFileName: () => "",
        writeFile: () => {},
        getCurrentDirectory: () => "/",
        getCanonicalFileName: (name) => name,
        useCaseSensitiveFileNames: () => true,
        getNewLine: () => "\n",
        fileExists: (name) => sources.has(name),
        readFile: (name) => sources.get(name),
    });
    return [...sources.keys()].flatMap((name) =>
        program
            .getSemanticDiagnostics(program.getSourceFile(name))
            .map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "))
            .filter((text) => /^(Cannot find name|No value exists in scope)/.test(text))
            .map((text) => `${name}: ${text}`),
    );
}

describe("section-settings-only loader", () => {
    const sections = read("packages/sections/src").filter(({ file, source }) => file.endsWith(".tsx") && /^registerSection\(/m.test(source));

    it("takes the drawing out of every section, with the parts only the drawing used", () => {
        expect(sections.length).toBeGreaterThan(100);
        for (const { file, source } of sections) {
            const before = source.split("\n");
            const after = sectionSettingsOnly(source).split("\n");
            expect(after.length, file).toBe(before.length);
            // The drawing in every section, and in some of them which products it picks or shows.
            const rewritten = after.filter((line, i) => !before[i].endsWith(line)).map((line) => /^ {2}(\w+): \(\) => \{ throw /.exec(line)?.[1] ?? line);
            expect(rewritten.filter((part) => part !== "shows" && part !== "picks"), file).toEqual(["render"]);
            // What reaches React or draws a look would come back to the store editor's download.
            const imported = [...after.join("\n").matchAll(/^import (?!type )[\s\S]*? from "([^"]+)";/gm)].map((m) => m[1]);
            expect(imported.filter((path) => /^(react|next)\b|\.(lazy|client)$|\/looks$/.test(path)), file).toEqual([]);
        }
    });

    // Which products a section picks or shows is worked out by the store, from word lists
    // and shop facts the merchant app has no use for.
    it("takes out what a section picks and shows, on as many lines as before", () => {
        const source = [
            'import { registerSection } from "./_registry";',
            'import { shopKinds } from "./kinds";',
            'import { picksFrom } from "./picked-products";',
            "const defaultProps = { picks: [] };",
            "const definition = {",
            '  type: "row",',
            "  defaultProps,",
            '  picks: picksFrom("product_ids"),',
            "  shows: (props, ctx) => {",
            "    return shopKinds(ctx);",
            "  },",
            "  render: Row,",
            "};",
            "registerSection(definition);",
        ];
        const kept = sectionSettingsOnly(source.join("\n")).split("\n");
        expect(kept).toHaveLength(source.length);
        expect(kept.join("\n")).not.toMatch(/shopKinds|picksFrom|\bRow\b/);
        expect(kept.slice(3, 7)).toEqual(source.slice(3, 7));
    });

    it("never takes out a name the settings still use", () => {
        const named = (edit: (source: string) => string) => new Map(sections.map(({ file, source }) => [`/${file}`, edit(source)]));
        // The language's own names are unknown to this small check in both; `Error` is the stand-in's.
        const before = new Set(missingNames(named((source) => `${source}\nnew Error();`)));
        expect(missingNames(named(sectionSettingsOnly)).filter((line) => !before.has(line))).toEqual([]);
        // The check itself works: a name taken out by hand is reported.
        expect(missingNames(new Map([["/x.tsx", "const a = b;\n"]]))).toEqual(["/x.tsx: Cannot find name 'b'."]);
    });

    it("leaves a file that registers no section alone", () => {
        const source = "const table = {\n  render: Row,\n};\n";
        expect(sectionSettingsOnly(source)).toBe(source);
    });

    // What the loader takes out is missing in the browser, so nothing here may ask for it.
    it("finds no merchant app code that draws a section or asks which products it shows", () => {
        const drawing = ["app", "components", "hooks", "lib"]
            .flatMap((dir) => read(`apps/platform/${dir}`))
            .filter(({ source }) => /\b(Render(Section|Page)|pagePicks|pageContexts)\b[^;]*from "@scheniders\/sections"/.test(source));
        expect(drawing.map(({ file }) => file)).toEqual([]);
    });
});
