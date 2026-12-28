import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2, lookExamplesFor } from "@scheniders/shared";
import type { PageId } from "@scheniders/shared";
import { getManifestEntry } from "@/lib/sections-manifest";
import { TITLE_ONLY_FONTS, WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import {
    LEGACY_TEMPLATE_ALIAS,
    LOOK_TEMPLATES,
    STORE_TEMPLATES,
    applyStoreTemplate,
    getStoreTemplate,
    storeTemplateSections,
} from "./index";
import { LOOK_PLANS } from "../look-shops/plans";
import { SIGNUP_TEMPLATE_ID, starterTaxonomy } from "../starter-store";
import { CONTENT_PACKS } from "./content-packs";
import { ORIGINAL_ID } from "./scheniders-original";

const RADIUS = ["none", "soft", "round", "pill"];
const BORDER = ["none", "thin", "thick", "chunky"];
const SHADOW = ["flat", "soft", "hard-offset", "elevated"];
const ROTATION = ["none", "subtle", "playful", "wild"];
const SPEED = ["slow", "normal", "snappy"];
const FORMALITY = ["formal", "casual", "playful", "luxe"];
const HEX = /^#[0-9a-f]{6}$/;

describe("store templates", () => {
    it("ships the twelve directions, then the looks, with unique ids", () => {
        // The looks (sections/src/looks) come after them all, five to a family.
        expect(STORE_TEMPLATES).toHaveLength(12 + LOOK_TEMPLATES.length);
        expect(STORE_TEMPLATES.slice(12)).toEqual(LOOK_TEMPLATES);
        const ids = STORE_TEMPLATES.map((t) => t.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    // A new shop is filled with these until it has its own products. Without
    // them the store falls back to its trade's plain four, silently.
    it("every look brings its own example products", () => {
        const bare = LOOK_TEMPLATES.filter((tpl) => lookExamplesFor(tpl.id).length === 0);
        expect(bare.map((tpl) => tpl.id)).toEqual([]);
    });

    // A look's rooms, aisles and pages are its categories: an example in one
    // the shop is not started with would leave them empty.
    it("every example stands in a category its look starts a shop with", () => {
        for (const tpl of LOOK_TEMPLATES) {
            // Of the trade it is drawn for: a shop of another trade starts with that trade's own.
            const starts = new Set(starterTaxonomy(LOOK_PLANS[tpl.id].pack, tpl.id).categories.map((c) => c.slug));
            const stray = lookExamplesFor(tpl.id).filter((e) => e.category && !starts.has(e.category));
            expect(stray.map((e) => e.slug), tpl.id).toEqual([]);
        }
    });

    // Sign-up opens the trade's plain categories, and setup keeps every
    // address that is already there: one shared by two different shelves
    // would leave the look's under the other's name.
    it("no look gives one of sign-up's categories another name", () => {
        const signup = new Map(CONTENT_PACKS.flatMap(({ id }) => starterTaxonomy(id, SIGNUP_TEMPLATE_ID).categories.map((c) => [`${c.slug}: ${c.name}`, c.slug])));
        const taken = new Set(signup.values());
        for (const tpl of LOOK_TEMPLATES) {
            const renamed = starterTaxonomy("general", tpl.id).categories.filter((c) => taken.has(c.slug) && !signup.has(`${c.slug}: ${c.name}`));
            expect(renamed.map((c) => `${c.slug}: ${c.name}`), tpl.id).toEqual([]);
        }
    });

    it("every referenced section type exists in the manifest", () => {
        for (const tpl of STORE_TEMPLATES) {
            const types = [
                tpl.globals.header.type,
                tpl.globals.footer.type,
                ...Object.values(tpl.pages).flatMap((s) => s.map((x) => x.type)),
            ];
            for (const type of types) {
                expect(getManifestEntry(type), `${tpl.id} → ${type}`).toBeDefined();
            }
        }
    });

    it("every section is valid on the page it is placed on", () => {
        for (const tpl of STORE_TEMPLATES) {
            for (const [pageId, sections] of Object.entries(tpl.pages)) {
                for (const s of sections) {
                    const entry = getManifestEntry(s.type);
                    expect(
                        entry?.valid_on.includes(pageId as PageId),
                        `${tpl.id}: ${s.type} is not valid on ${pageId}`,
                    ).toBe(true);
                }
            }
        }
    });

    it("globals carry the header and footer sections", () => {
        for (const tpl of STORE_TEMPLATES) {
            expect(tpl.globals.header.type).toBe("site_header");
            expect(tpl.globals.footer.type).toBe("site_footer");
        }
    });

    // The line's own first colour is a pastel none of these looks has.
    it("the tech looks keep the offers line for the merchant to switch on, in a colour of the look", () => {
        const lines = LOOK_TEMPLATES.filter((tpl) => tpl.id.startsWith("t2_")).map((tpl) => [tpl.id, tpl.globals.promo_bar?.enabled, tpl.globals.promo_bar?.base.bg]);
        expect(lines).toEqual([
            ["t2_volt", false, "ink"],
            ["t2_nightdesk", false, "butter"],
            ["t2_enamel", false, "butter"],
            ["t2_livery", false, "ink"],
            ["t2_workshop", false, "pink"],
        ]);
    });

    it("every brand kit uses legal enum values and hex colours", () => {
        for (const tpl of STORE_TEMPLATES) {
            const bk = tpl.brand_kit;
            for (const [key, value] of Object.entries(bk.colors)) {
                expect(value, `${tpl.id}.colors.${key}`).toMatch(HEX);
            }
            expect(RADIUS).toContain(bk.shape.radius);
            expect(BORDER).toContain(bk.shape.border_thickness);
            expect(SHADOW).toContain(bk.shape.shadow_style);
            expect(ROTATION).toContain(bk.shape.rotation_intensity);
            expect(SPEED).toContain(bk.motion.speed);
            expect(FORMALITY).toContain(bk.voice.formality);
            expect(bk.typography.display_ar, `${tpl.id} arabic display`).toBeTruthy();
            expect(bk.typography.body_ar, `${tpl.id} arabic body`).toBeTruthy();
        }
    });

    it("only uses fonts that ship every weight the storefront renders", () => {
        for (const tpl of STORE_TEMPLATES) {
            const { display, body, display_ar, body_ar } = tpl.brand_kit.typography;
            for (const family of [body, body_ar, display, display_ar]) {
                if (!family) continue;
                const title = family !== body && family !== body_ar;
                expect(
                    WEIGHT_COMPLETE_FONTS.has(family) || (title && TITLE_ONLY_FONTS.has(family)),
                    `${tpl.id}: "${family}" is not a verified weight-complete family`,
                ).toBe(true);
            }
        }
    });

    it("the directions are visually distinct on primary and surface", () => {
        // The original is the Signature look as the original store runs it
        // today, so it shares Signature's colours on purpose.
        const distinct = STORE_TEMPLATES.filter((t) => t.id !== ORIGINAL_ID);
        const primaries = distinct.map((t) => t.brand_kit.colors.primary);
        const surfaces = distinct.map((t) => t.brand_kit.colors.surface);
        expect(new Set(primaries).size).toBe(distinct.length);
        expect(new Set(surfaces).size).toBe(distinct.length);
    });

    it("every direction covers home, product, and the four policy pages", () => {
        const required: PageId[] = [
            "home",
            "category",
            "product",
            "cart",
            "checkout",
            "about",
            "faq",
            "policy_shipping",
            "policy_returns",
            "policy_privacy",
            "policy_terms",
        ];
        for (const tpl of STORE_TEMPLATES) {
            for (const pageId of required) {
                expect(
                    (tpl.pages[pageId] ?? []).length,
                    `${tpl.id} is missing ${pageId}`,
                ).toBeGreaterThan(0);
            }
        }
    });

    it("every home page can be ordered from: WhatsApp CTA plus a product grid", () => {
        for (const tpl of STORE_TEMPLATES) {
            const home = tpl.pages.home ?? [];
            // A look brings its own opening section; its header, footer and
            // cards must all be its own, and home must list the products.
            if (LOOK_TEMPLATES.includes(tpl)) {
                const grid = home.find((s) => s.type === "product_grid");
                expect((grid?.base as Record<string, unknown> | undefined)?.look_id, `${tpl.id} grid`).toBe(tpl.id);
                for (const g of [tpl.globals.header, tpl.globals.footer]) {
                    expect((g.base as Record<string, unknown>).look_id, `${tpl.id} ${g.type}`).toBe(tpl.id);
                }
                continue;
            }
            // A menu home lists every dish with its own quick add, so the
            // menu is the grid and the hero only jumps down to it. A gifts
            // home does the same with its row of gifts under the occasions,
            // each with «أهديها», and a kids home with its grid by age, each
            // card with its own quick add.
            // A booking home sells times, not parcels: the services, the
            // free times and the bar that books one are the "grid".
            if (home[0]?.type === "booking_hero") {
                for (const t of ["service_picker", "booking_slots", "booking_bar"]) {
                    expect(home.some((s) => s.type === t), `${tpl.id} ${t}`).toBe(true);
                }
                continue;
            }
            if (home[0]?.type === "hero_menu") {
                expect(home.some((s) => s.type === "menu_list" || s.type === "occasion_picker" || s.type === "age_grid"), `${tpl.id} menu`).toBe(true);
                continue;
            }
            expect(home.some((s) => s.type === "product_grid")).toBe(true);
            // A search-first home opens on the search and the catalogue,
            // and a colour-field hero opens on the products themselves; in
            // both every card adds straight to the cart: no hero to wire.
            if (home[0]?.type === "search_bar_live" || home[0]?.type === "hero_color_field") {
                const grid = home.find((s) => s.type === "product_grid");
                expect((grid?.base as Record<string, unknown>).card_style, `${tpl.id} grid`).toBe("catalog");
                continue;
            }
            // A stories hero opens on the pieces themselves, and a piece is
            // ordered from its own page once a colour and a size are picked:
            // every editorial card and every story leads there.
            if (home[0]?.type === "hero_stories") {
                const grid = home.find((s) => s.type === "product_grid");
                expect((grid?.base as Record<string, unknown>).card_style, `${tpl.id} grid`).toBe("editorial");
                continue;
            }
            // A room hero opens on the merchant's own room photo: each dot
            // and every showroom card leads to the piece's page, and the
            // question goes to WhatsApp from «اسألنا» in the header.
            if (home[0]?.type === "shop_the_look") {
                expect((home[0].base as Record<string, unknown>).layout, `${tpl.id} room hero`).toBe("hero");
                const grid = home.find((s) => s.type === "product_grid");
                expect((grid?.base as Record<string, unknown>).card_style, `${tpl.id} grid`).toBe("showroom");
                expect((tpl.globals.header?.base as Record<string, unknown> | undefined)?.ask_label_i18n, `${tpl.id} ask`).toBeDefined();
                continue;
            }
            const hero = home.find((s) => s.type.startsWith("hero_"));
            expect(hero, `${tpl.id} has no hero`).toBeDefined();
            expect(
                (hero!.base as Record<string, unknown>).secondary_cta_kind,
                `${tpl.id} hero is not wired to WhatsApp`,
            ).toBe("whatsapp");
        }
    });
});

describe("getStoreTemplate", () => {
    it("resolves by id", () => {
        expect(getStoreTemplate("souq")?.id).toBe("souq");
    });

    it("resolves legacy page-template ids through the alias map", () => {
        for (const [legacy, target] of Object.entries(LEGACY_TEMPLATE_ALIAS)) {
            expect(getStoreTemplate(legacy)?.id, legacy).toBe(target);
        }
    });

    it("returns undefined for an unknown id", () => {
        expect(getStoreTemplate("nope")).toBeUndefined();
    });
});

describe("applyStoreTemplate", () => {
    it("writes the brand kit but preserves identity", () => {
        const cfg = emptyStoreConfigV2();
        cfg.brand_kit.identity.name = "متجر نور";
        applyStoreTemplate(cfg, STORE_TEMPLATES[0]);
        expect(cfg.brand_kit.colors.primary).toBe(
            STORE_TEMPLATES[0].brand_kit.colors.primary,
        );
        expect(cfg.brand_kit.identity.name).toBe("متجر نور");
    });

    it("never mutates the canonical template object", () => {
        const tpl = STORE_TEMPLATES[1];
        const before = JSON.stringify(tpl);
        const cfg = applyStoreTemplate(emptyStoreConfigV2(), tpl);
        const home = cfg.pages.find((p) => p.page_id === "home");
        (home!.sections[0].base as Record<string, unknown>).mutated = true;
        expect(JSON.stringify(tpl)).toBe(before);
    });

    it("mints unique, non-placeholder ids across every page and global", () => {
        const cfg = applyStoreTemplate(emptyStoreConfigV2(), STORE_TEMPLATES[2]);
        const ids = [
            cfg.globals.header!.id,
            cfg.globals.footer!.id,
            ...cfg.pages.flatMap((p) => p.sections.map((s) => s.id)),
        ];
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) expect(id).not.toMatch(/^__/);
    });

    it("re-applying the same template produces different ids", () => {
        const a = applyStoreTemplate(emptyStoreConfigV2(), STORE_TEMPLATES[3]);
        const b = applyStoreTemplate(emptyStoreConfigV2(), STORE_TEMPLATES[3]);
        const aHome = a.pages.find((p) => p.page_id === "home")!.sections[0].id;
        const bHome = b.pages.find((p) => p.page_id === "home")!.sections[0].id;
        expect(aHome).not.toBe(bHome);
    });
});

describe("storeTemplateSections", () => {
    it("returns fresh sections for a page and an empty list for uncovered pages", () => {
        const tpl = STORE_TEMPLATES[4];
        expect(storeTemplateSections(tpl, "home").length).toBeGreaterThan(0);
        expect(storeTemplateSections(tpl, "not_found")).toEqual([]);
    });
});
