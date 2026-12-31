/**
 * Every class the section library emits resolves to a real rule (W7.10).
 *
 * The plan called this "Storybook × variant visual regression". A screenshot
 * pipeline is the wrong instrument for this storefront and would not have
 * caught any of the three silent visual failures this program has hit. The
 * template's whole identity flows through CSS custom properties, so a pixel
 * diff across brand-kit directions would mostly be re-testing the browser,
 * while the actual bugs were classes in the shipped HTML that matched **no
 * rule at all**:
 *
 *   * 45 brand-kit opacity utilities (`text-bk-ink/60`, `bg-bk-ink/20`,
 *     `border-bk-ink/10`) compiled to nothing, because Tailwind cannot break
 *     a `var()` colour into channels. No warning, no error — muted text
 *     rendered at full ink and tinted panels had no tint.
 *   * A typo'd or renamed token fails exactly the same way, silently.
 *
 * So this renders every registered section, collects every class it actually
 * puts in the HTML, compiles the real stylesheet, and asserts the two sets
 * line up. It is the regression net that fits how this system works, and it
 * would have caught all 45 on the day they were written.
 */

import { describe, it, expect, beforeAll, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { listSections } from "@scheniders/sections";
import { StoreBaseProvider } from "@scheniders/sections/helpers/store-context";
import type { SectionRenderContext } from "@scheniders/sections/_types";
import { ShopPage } from "@/components/shop-link/shop-page";
import { aList, anAsk, aPage, aPlan } from "@/lib/testing/shop-page-rows";

vi.mock("next/navigation", async (importOriginal) => ({
    ...(await importOriginal<typeof import("next/navigation")>()),
    useRouter: () => ({ refresh: () => undefined }),
}));

const ROOT = path.resolve(__dirname, "..");

/**
 * Classes Tailwind deliberately emits no rule for. `group` and `peer` are
 * markers that only ever appear in another rule's selector, so their absence
 * from the stylesheet is correct, not a failure.
 */
const NO_RULE_BY_DESIGN = /^(group|peer)(\/[\w-]+)?$/;

const cssClasses = new Set<string>();

beforeAll(() => {
    // The real stylesheet, compiled from the real config against the real
    // sources — not a fixture, so a config change is covered too.
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bk-css-")), "out.css");
    execFileSync(
        "node",
        [
            // Resolve through Node rather than guessing a path: pnpm keeps the
            // real package under a content-addressed directory, not in a
            // predictable `node_modules/tailwindcss`.
            createRequire(path.join(ROOT, "package.json")).resolve(
                "tailwindcss/lib/cli.js",
            ),
            "-c", path.join(ROOT, "tailwind.config.ts"),
            "-i", path.join(ROOT, "app/globals.css"),
            "-o", out,
        ],
        { cwd: ROOT, stdio: "pipe" },
    );
    const css = fs.readFileSync(out, "utf8");

    // A class selector is a dot followed by name characters, where a character
    // may be escaped two different ways. Most are a plain backslash pair
    // (`.hover\:scale-105`, `.aspect-\[9\/16\]`). A few are a CSS hex escape
    // with a trailing space — a comma is written `\2c `, so
    // `transition-[color,opacity]` becomes `.transition-\[color\2c opacity\]`.
    // Reading the hex form as a backslash pair truncates the selector at the
    // space and reports a live class as missing.
    for (const m of css.matchAll(
        /\.((?:\\[0-9a-fA-F]{1,6} ?|\\.|[A-Za-z0-9_-])+)/g,
    )) {
        cssClasses.add(
            m[1].replace(/\\([0-9a-fA-F]{1,6}) ?|\\(.)/g, (_all, hex, ch) =>
                hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : ch,
            ),
        );
    }
}, 120_000);

const LOCALES = ["ar", "en", "ku"] as const;

function ctxFor(page: string, locale: string): SectionRenderContext {
    return {
        tenant: { id: "t", business_name: "متجر", store_config: {} },
        runtime: {
            page_id: page,
            breakpoint: "mobile",
            locale,
            audience_segments: [],
            ab_test_arms: {},
            now: new Date("2026-09-11T00:00:00Z"),
        },
        products: [],
        categories: [],
    } as unknown as SectionRenderContext;
}

/** The classes in a piece of HTML, as the browser reads them. */
function classesIn(html: string): string[] {
    return [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) =>
        // React escapes `&` in attributes, so an arbitrary variant like
        // `[&::-webkit-scrollbar]:hidden` arrives as `&amp;`. The class
        // the browser sees is the unescaped one.
        m[1]
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"')
            .replace(/&#x27;/g, "'")
            .split(/\s+/)
            .filter(Boolean),
    );
}

/** Every class the section puts in the HTML, across the pages it is valid on. */
function emittedClasses(
    section: ReturnType<typeof listSections>[number],
    ownRules = new Set<string>(),
): Set<string> {
    const found = new Set<string>();
    const pages = section.valid_on?.length ? section.valid_on : ["home"];
    for (const page of pages) {
        for (const locale of LOCALES) {
            const html = renderToStaticMarkup(
                React.createElement(
                    StoreBaseProvider,
                    { base: "" } as never,
                    React.createElement(section.render as never, {
                        props: section.defaultProps,
                        ctx: ctxFor(page, locale),
                    } as never),
                ),
            );
            // A look's section may ship its own drawings in a <style> it renders;
            // those rules travel with the markup, so they count too.
            for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
                for (const r of m[1].matchAll(/\.([A-Za-z][\w-]*)/g)) ownRules.add(r[1]);
            }
            for (const c of classesIn(html)) found.add(c);
        }
    }
    return found;
}

const sections = listSections();

describe("the section library", () => {
    it("has every section registered", () => {
        // A floor, not an exact count: it proves the registry loaded rather
        // than that the sweep below ran over an empty list. Main registers 61.
        expect(sections.length).toBeGreaterThanOrEqual(61);
    });

    it("renders every section on every page it claims, in every locale", () => {
        // A section that throws at render is dropped from the page with no
        // trace; this is the cheapest possible guard against that.
        const broken: string[] = [];
        for (const s of sections) {
            try {
                emittedClasses(s);
            } catch (e) {
                broken.push(`${s.type}: ${(e as Error).message}`);
            }
        }
        expect(broken).toEqual([]);
    });
});

describe("every emitted class resolves to a rule", () => {
    it.each(sections.map((s) => s.type))("%s", (type) => {
        const section = sections.find((s) => s.type === type)!;
        const own = new Set<string>();
        const missing = [...emittedClasses(section, own)]
            .filter((c) => !NO_RULE_BY_DESIGN.test(c))
            .filter((c) => !cssClasses.has(c) && !own.has(c))
            .sort();
        // A class here is in the shipped HTML and matches nothing in the
        // stylesheet — it does exactly nothing, silently.
        expect(missing).toEqual([]);
    });
});

describe("a wholesale shop's own page (/w/[code])", () => {
    // It draws with shared parts of @scheniders/ui. Their file has to be named
    // in tailwind.config.ts, or their classes match nothing in the store.
    const pages = [
        { name: "open", page: aPage({ lists: [aList(1)], asks: [anAsk(2)], plan: aPlan() }) },
        { name: "with the shutter down", page: aPage({ shut: { until: null }, goods: [] }) },
    ];
    it.each(pages)("$name", ({ page }) => {
        // All its tabs are in the HTML; the first one is only the one in sight.
        const html = renderToStaticMarkup(<ShopPage page={page} store="متجر" tenantId="t" code="c" locale="ar" whatsapp="07700000000" first="goods" />);
        const missing = [...new Set(classesIn(html))].filter((c) => !c.startsWith("lucide") && !NO_RULE_BY_DESIGN.test(c) && !cssClasses.has(c)).sort();
        expect(missing).toEqual([]);
    });
});

describe("the important mark", () => {
    it("is written the way this Tailwind reads it", () => {
        // `!absolute` is Tailwind 3, `absolute!` is Tailwind 4 (the merchant
        // app). The sweep above sees what a section draws first; a class that
        // arrives after a tap is only in the source.
        const src = path.resolve(ROOT, "../../packages/sections/src");
        const wrong = fs
            .readdirSync(src, { recursive: true, encoding: "utf8" })
            .filter((file) => file.endsWith(".tsx"))
            .flatMap((file) =>
                [...fs.readFileSync(path.join(src, file), "utf8").matchAll(/([^\s"'`]+)!(?=[\s"'`])/g)]
                    .filter((m) => cssClasses.has(m[1].replace(/^.*:/, "")))
                    .map((m) => `${file}: ${m[0]}`),
            );
        expect(wrong).toEqual([]);
    });
});
