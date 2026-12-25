import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ar } from "@/lib/i18n-ar";
import pageTextsLoader from "./loader.mjs";
import { readTexts, sortTexts, writeTexts } from "./sort";

let root = "";
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** An app of these files, in a folder of its own. */
function app(files: Record<string, string>): string {
    root = mkdtempSync(join(tmpdir(), "page-texts-"));
    for (const [path, text] of Object.entries({ "app/layout.tsx": "export default 1;", ...files })) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
    }
    return root;
}

function sorted(files: Record<string, string>, keys: string[]) {
    const { core, entries } = sortTexts(app(files), keys);
    return {
        core: [...core].sort(),
        entries: Object.fromEntries([...entries].map(([path, own]) => [relative(root, path), [...own].sort()])),
    };
}

describe("sortTexts", () => {
    it("gives the frame its texts and each page only its own", () => {
        expect(sorted({
            "app/layout.tsx": `import "@/components/menu";`,
            "components/menu.tsx": `"use client"; t("nav.orders");`,
            "app/orders/page.tsx": `"use client"; t("nav.orders"); t("orders.title");`,
            "app/reports/page.tsx": `"use client"; t("reports.title");`,
        }, ["nav.orders", "orders.title", "reports.title", "till.title"])).toEqual({
            core: ["nav.orders"],
            entries: { "app/orders/page.tsx": ["orders.title"], "app/reports/page.tsx": ["reports.title"] },
        });
    });

    it("hangs a server page's texts on the browser file under it", () => {
        expect(sorted({
            "app/till/page.tsx": `import { Till } from "@/components/till";`,
            "components/till.tsx": `// The till.\n"use client";\nt("till.title");`,
        }, ["till.title"]).entries).toEqual({ "components/till.tsx": ["till.title"] });
    });

    it("sends a window's texts with the window, not with the page that may open it", () => {
        expect(sorted({
            "app/orders/page.tsx": `"use client"; t("orders.title"); const W = dynamic(() => import("@/components/window"));`,
            "components/window.tsx": `t("window.title");`,
        }, ["orders.title", "window.title"]).entries).toEqual({
            "app/orders/page.tsx": ["orders.title"],
            "components/window.tsx": ["window.title"],
        });
    });

    it("sees keys built from a beginning, a template or a suffix, and every plural form", () => {
        expect(sorted({
            "app/page.tsx": `"use client";
                t("a.count", { count }); t(\`b.\${tab}.title\`); t("c.status." + s);
                const labelKey = "d.scope"; t(\`\${labelKey}Hint\`);`,
        }, ["a.count", "a.count.few", "b.x.title", "b.x.body", "c.status.new", "d.scope", "d.scopeHint", "e.other"]).entries)
            .toEqual({ "app/page.tsx": ["a.count", "a.count.few", "b.x.title", "c.status.new", "d.scope", "d.scopeHint"] });
    });

    it("is not fooled by a question about a string or by a type", () => {
        expect(sorted({
            "app/page.tsx": `"use client"; import type { T } from "@/lib/other"; type.startsWith("prime.");`,
            "lib/other.ts": `export const other = "other.title";`,
        }, ["prime.title", "other.title"]).entries).toEqual({});
    });

    it("keeps a text that two files including each other both need", () => {
        const { entries } = sorted({
            "app/a/page.tsx": `"use client"; import "@/components/b"; t("x.title");`,
            "components/b.tsx": `import "@/app/a/page"; t("x.title");`,
            "app/b/page.tsx": `"use client"; const B = import("@/components/b");`,
        }, ["x.title"]);
        expect(entries["app/a/page.tsx"]).toEqual(["x.title"]);
        expect(entries["components/b.tsx"]).toEqual(["x.title"]);
    });
});

describe("writeTexts and the loader", () => {
    it("writes texts that add up at run time, and an entry that imports them right after \"use client\"", () => {
        app({ "app/orders/page.tsx": `/* Orders. */\n"use client";\n\nt("orders.title");` });
        const out = join(root, ".page-texts");
        writeTexts(root, out, { "orders.title": "الطلبات" });
        const files: Record<string, string> = JSON.parse(readFileSync(join(out, "entries.json"), "utf8"));
        expect(files).toEqual({ "app/orders/page.tsx": "app-orders-page.js" });
        expect(readFileSync(join(out, "app-orders-page.js"), "utf8")).toContain(`{"orders.title":"الطلبات"}`);

        const page = join(root, "app/orders/page.tsx");
        const context = { resourcePath: page, getOptions: () => ({ texts: join(out, "app-orders-page.js") }) };
        expect(pageTextsLoader.call(context, readFileSync(page, "utf8")))
            .toBe(`/* Orders. */\n"use client";\n\nimport "../../.page-texts/app-orders-page.js";t("orders.title");`);
    });
});

it("reads the whole dictionary from its source", () => {
    expect(readTexts(join(__dirname, "../.."))).toEqual(ar);
});
