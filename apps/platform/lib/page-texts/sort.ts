import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { z } from "zod";

/*
 * Sorts the Arabic texts by page when the app is built, so a page downloads its
 * own texts and not those of every page (216 KB zipped, the largest file of a
 * first visit). Nothing is sorted by hand: texts stay in lib/i18n-ar.ts and the
 * lib/i18n-<name>.ts files, and this reads which keys each page's code names.
 *
 * - "core": the keys the frame around every page names (the root layout).
 * - one file per entry: a "use client" file where the browser's code for a page
 *   begins, or the target of a dynamic import(). next.config.ts makes each entry
 *   import its texts first (lib/page-texts/loader.mjs).
 *
 * A key is named by any string that is that key or the beginning of it, or by a
 * template that fits it, so `t(`orders.${tab}.title`)` counts. A key put
 * together in a way this cannot see is still found at run time: the language
 * provider then fetches the whole dictionary (lib/missing-texts.ts).
 */

interface Module {
    client: boolean;
    imports: string[];
    lazy: string[];
    /** Whole strings that look like a key or the start of one. */
    names: string[];
    /** Templates with a dot in their fixed part, as the pattern of the keys they can make. */
    patterns: RegExp[];
}

export interface PageTexts {
    core: Set<string>;
    /** Entry file (absolute path) to the keys it brings along. */
    entries: Map<string, Set<string>>;
}

const APP_FILES = /^(?:page|layout|template|error|global-error|loading|not-found|default)\.tsx?$/;
const KEY_START = /^[A-Za-z]\w*\.[\w.-]*$/;
const PACKAGES = "@scheniders/";
/** `type.startsWith("prime.")` asks about a string; it names no text. */
const ASKING = new Set(["startsWith", "endsWith", "includes"]);

function filesUnder(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        return entry.isDirectory() ? filesUnder(path) : [path];
    });
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function read(path: string): Omit<Module, "imports" | "lazy"> & { specs: string[]; lazySpecs: string[] } {
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, false, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const specs: string[] = [];
    const lazySpecs: string[] = [];
    const names: string[] = [];
    const patterns: RegExp[] = [];
    let client = false;
    for (const statement of source.statements) {
        if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
        if (statement.expression.text === "use client") client = true;
    }
    const visit = (node: ts.Node): void => {
        if (ts.isImportDeclaration(node)) {
            if (!node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) specs.push(node.moduleSpecifier.text);
            return;
        }
        if (ts.isExportDeclaration(node)) {
            if (!node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) specs.push(node.moduleSpecifier.text);
            return;
        }
        if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
            const [target] = node.arguments;
            if (target && ts.isStringLiteral(target)) lazySpecs.push(target.text);
            return;
        }
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ASKING.has(node.expression.name.text)) {
            visit(node.expression.expression);
            return;
        }
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
            if (KEY_START.test(node.text)) names.push(node.text);
        } else if (ts.isTemplateExpression(node)) {
            const fixed = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
            if (KEY_START.test(node.head.text)) patterns.push(new RegExp(`^${fixed.map(escaped).join("[\\w.-]+")}`));
        }
        ts.forEachChild(node, visit);
    };
    ts.forEachChild(source, visit);
    return { client, specs, lazySpecs, names, patterns };
}

/** The source file an import names, or null for a package from node_modules. */
function sourceOf(root: string, spec: string, from: string): string | null {
    let base: string;
    if (spec.startsWith("@/")) base = join(root, spec.slice(2));
    else if (spec.startsWith(".")) base = join(dirname(from), spec);
    else if (spec.startsWith(PACKAGES)) {
        const [name, ...rest] = spec.slice(PACKAGES.length).split("/");
        base = join(root, "../../packages", name, "src", ...rest);
    } else return null;
    return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]
        .find((path) => /\.tsx?$/.test(path) && existsSync(path) && statSync(path).isFile()) ?? null;
}

/**
 * The whole Arabic dictionary, read from its TypeScript source. next.config.ts
 * cannot import it: Next compiles that file without our "@/" addresses.
 */
export function readTexts(root: string): Record<string, string> {
    const loaded = new Map<string, Record<string, unknown>>();
    const load = (path: string): Record<string, unknown> => {
        const known = loaded.get(path);
        if (known) return known;
        const made: Record<string, unknown> = {};
        loaded.set(path, made);
        const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
            fileName: path,
        });
        const nodeRequire = createRequire(path);
        const requireFrom = (spec: string): unknown => {
            const source = sourceOf(root, spec, path);
            return source ? load(source) : nodeRequire(spec);
        };
        new Function("require", "exports", outputText)(requireFrom, made);
        return made;
    };
    return z.record(z.string(), z.string()).parse(load(join(root, "lib/i18n-ar.ts")).ar);
}

export function sortTexts(root: string, keys: readonly string[]): PageTexts {
    const modules = new Map<string, Module>();
    const isTexts = (path: string) => /^lib\/(?:i18n|page-texts)[\w.-]*$/.test(relative(root, path));

    const locate = (spec: string, from: string): string | null => {
        const found = sourceOf(root, spec, from);
        return found && !isTexts(found) ? found : null;
    };
    const moduleAt = (path: string): Module => {
        const known = modules.get(path);
        if (known) return known;
        const { specs, lazySpecs, ...rest } = read(path);
        const at = (list: string[]) => list.map((spec) => locate(spec, path)).filter((found) => found !== null);
        const made: Module = { ...rest, imports: at(specs), lazy: at(lazySpecs) };
        modules.set(path, made);
        return made;
    };
    /** The files loaded together with `start`. */
    const loadedWith = (start: string): Set<string> => {
        const seen = new Set([start]);
        for (const path of seen) for (const next of moduleAt(path).imports) seen.add(next);
        return seen;
    };
    /** Where the browser's code begins under an app file: the first "use client" files on each way in. */
    const clientFilesUnder = (start: string): string[] => {
        const seen = new Set([start]);
        const found: string[] = [];
        for (const path of seen) {
            const { client, imports, lazy } = moduleAt(path);
            if (client) found.push(path);
            else for (const next of [...imports, ...lazy]) seen.add(next);
        }
        return found;
    };

    const sorted = [...keys].sort();
    const startingWith = (start: string): string[] => {
        let low = 0;
        for (let high = sorted.length; low < high;) {
            const middle = (low + high) >> 1;
            if (sorted[middle] < start) low = middle + 1;
            else high = middle;
        }
        let end = low;
        while (end < sorted.length && sorted[end].startsWith(start)) end++;
        return sorted.slice(low, end);
    };
    const namedIn = new Map<string, string[]>();
    const keysOfFile = (path: string): string[] => {
        const known = namedIn.get(path);
        if (known) return known;
        const { names, patterns } = moduleAt(path);
        const made = [...names.flatMap(startingWith), ...patterns.flatMap((pattern) => startingWith(pattern.source.slice(1).split("[")[0].replaceAll("\\", "")).filter((key) => pattern.test(key)))];
        namedIn.set(path, made);
        return made;
    };
    const keysOf = (files: Iterable<string>): Set<string> => new Set([...files].flatMap(keysOfFile));

    const appFiles = filesUnder(join(root, "app")).filter((path) => APP_FILES.test(path.slice(dirname(path).length + 1)));
    const framed = appFiles.filter((path) => dirname(path) === join(root, "app") && !/page\.tsx?$/.test(path)).flatMap(clientFilesUnder);
    const core = keysOf(framed.flatMap((path) => [...loadedWith(path)]));

    const loads = new Map<string, Set<string>>();
    const waiting = [...framed, ...appFiles.flatMap(clientFilesUnder)];
    for (const path of waiting) {
        if (loads.has(path)) continue;
        const files = loadedWith(path);
        loads.set(path, files);
        for (const file of files) waiting.push(...moduleAt(file).lazy);
    }

    const needs = new Map([...loads].map(([path, files]) => [path, new Set([...keysOf(files)].filter((key) => !core.has(key)))]));
    const inFrame = new Set(framed.flatMap((path) => [...loadedWith(path)]));
    // An entry another entry already contains brings its texts itself.
    const entries = new Map<string, Set<string>>();
    for (const [path, need] of needs) {
        if (inFrame.has(path)) continue;
        const own = new Set(need);
        for (const file of loads.get(path) ?? []) {
            if (file === path || inFrame.has(file) || loads.get(file)?.has(path)) continue;
            for (const key of needs.get(file) ?? []) own.delete(key);
        }
        if (own.size > 0) entries.set(path, own);
    }
    return { core, entries };
}

/**
 * Writes the sorted texts to `out`: core.js, one file per entry, and
 * entries.json, which says which file each entry imports.
 */
export function writeTexts(root: string, out: string, texts: Readonly<Record<string, string>>): void {
    const { core, entries } = sortTexts(root, Object.keys(texts));
    const pick = (keys: Iterable<string>) => JSON.stringify(Object.fromEntries([...keys].sort().map((key) => [key, texts[key]])));
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "core.js"), `export const pageTexts = ${pick(core)};\nexport const HAS_ALL_TEXTS = false;\n`);
    const files: Record<string, string> = {};
    const taken = new Map<string, number>();
    for (const [path, keys] of entries) {
        const entry = relative(root, path);
        // "store/v2" and "store-v2" would share a name without the count.
        const name = entry.replace(/\.tsx?$/, "").replace(/\W+/g, "-");
        const same = taken.get(name) ?? 0;
        taken.set(name, same + 1);
        const file = same === 0 ? `${name}.js` : `${name}.${same}.js`;
        writeFileSync(join(out, file), `import { pageTexts } from "./core.js";\nObject.assign(pageTexts, ${pick(keys)});\n`);
        files[entry] = file;
    }
    writeFileSync(join(out, "entries.json"), JSON.stringify(files, null, 2));
}
