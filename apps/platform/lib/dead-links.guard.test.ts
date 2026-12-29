import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every address the merchant app writes in its own code opens a page that
 * exists. The phone's products once opened /products/<id>, which has no page:
 * each test checked the address it wrote, and none that anything stood there.
 */
const ROOT = join(__dirname, "..");
/** These write addresses of the shopper's store, not of this app. */
const STORE_LINKS = ["lib/store-templates/", "lib/look-switch/"];
const LINK = /(?:\bhref\s*[:=]\s*\{?|\b(?:push|replace|go|redirect)\((?:\w+,\s*)?)["'`](\/(?!\/)[^"'`\s]*)["'`]/g;

const filesUnder = (folder: string): string[] =>
    readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));

const routes = filesUnder("app")
    .filter((file) => /(?:^|\/)(?:page\.tsx|route\.tsx?)$/.test(file))
    .map((file) => file.split("/").slice(1, -1).filter((part) => !part.startsWith("(")));

const opens = (path: string): boolean => {
    const parts = path.split("/").filter(Boolean);
    return routes.some((route) => {
        const rest = route.findIndex((part) => part.startsWith("[..."));
        if (rest === -1 ? route.length !== parts.length : parts.length <= rest) return false;
        return route.slice(0, rest === -1 ? undefined : rest).every((part, at) => part.startsWith("[") || part === parts[at]);
    });
};

/** «/products/${product.id}?tab=1» as the address that opens. */
const addressOf = (written: string) => written.replace(/\$\{[^}]*\}/g, "x").replace(/[?#].*$/, "");

describe("links inside the merchant app", () => {
    it("open a page that exists", () => {
        const dead = ["app", "components", "hooks", "lib", "store"]
            .flatMap(filesUnder)
            .filter((file) => /\.tsx?$/.test(file) && !/\.(?:test|stories)\./.test(file) && !STORE_LINKS.some((start) => file.startsWith(start)))
            .flatMap((file) =>
                [...readFileSync(join(ROOT, file), "utf8").matchAll(LINK)]
                    .map(([, written]) => written)
                    // A picture or a download, up to where its name is put together.
                    .filter((written) => !existsSync(join(ROOT, "public", written.replace(/\$\{.*$/, ""))))
                    .filter((written) => !opens(addressOf(written)))
                    .map((written) => `${file}: ${written}`),
            );
        expect(dead).toEqual([]);
    });

    it("notices an address with no page", () => {
        expect(opens("/products/x")).toBe(false);
        expect(opens("/products/x/edit")).toBe(true);
    });
});
