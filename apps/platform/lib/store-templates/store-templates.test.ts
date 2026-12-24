import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import type { PageId } from "@scheniders/shared";
import { getManifestEntry } from "@/lib/sections-manifest";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import {
    LEGACY_TEMPLATE_ALIAS,
    LOOK_TEMPLATES,
    STORE_TEMPLATES,
    applyStoreTemplate,
    getStoreTemplate,
    storeTemplateSections,
} from "./index";
import { ORIGINAL_ID } from "./scheniders-original";

const RADIUS = ["none", "soft", "round", "pill"];
const BORDER = ["none", "thin", "thick", "chunky"];
const SHADOW = ["flat", "soft", "hard-offset", "elevated"];
const ROTATION = ["none", "subtle", "playful", "wild"];
const SPEED = ["slow", "normal", "snappy"];
const FORMALITY = ["formal", "casual", "playful", "luxe"];
const HEX = /^#[0-9a-f]{6}$/;

describe("store templates", () => {
    it("ships the seventeen directions, then the looks, with unique ids", () => {
        // Eighth: One Product (T1), the first of the "how the store sells"
        // templates. Ninth: Souq (T4), search-first for shops with many products.
        // Tenth: Beauty (T3), each product on its own colour.
        // Eleventh: Boutique (T2), clothing picked by colour and size.
        // Twelfth: Menu (T6), one scrolling menu for food sellers.
        // Thirteenth: Showroom (T5), furniture shown in a room and to size.
        // Fourteenth: Gifts (T8), a card written for someone else.
        // Fifteenth: Kids (T9), sizes picked by the child's age.
        // Sixteenth: Booking (T10), a time instead of a parcel.
        // Seventeenth (and first): the original store, the sign-up default.
        // Then the looks (sections/src/looks), five to a family, after them all.
        expect(STORE_TEMPLATES).toHaveLength(17 + LOOK_TEMPLATES.length);
        expect(STORE_TEMPLATES.slice(17)).toEqual(LOOK_TEMPLATES);
        const ids = STORE_TEMPLATES.map((t) => t.id);
        expect(new Set(ids).size).toBe(ids.length);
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
            for (const family of [display, body, display_ar, body_ar]) {
                if (!family) continue;
                expect(
                    WEIGHT_COMPLETE_FONTS.has(family),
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
        expect(getStoreTemplate("kinetic_ink")?.id).toBe("kinetic_ink");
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
