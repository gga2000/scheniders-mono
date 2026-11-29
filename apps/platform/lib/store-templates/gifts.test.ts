import { describe, expect, it } from "vitest";
import { getSection } from "@scheniders/sections";
import { emptyStoreConfigV2, GIFT_MESSAGE_MAX } from "@scheniders/shared";
import { adaptGiftsPack, giftsTemplate } from "./gifts";
import { CONTENT_PACKS, applyContentPack, resolveContentPack } from "./content-packs";
import { giftsPack } from "./content-packs/gifts";
import { recommendedTemplateForVertical } from "@/lib/starter-store";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import { STORE_TEMPLATES } from "./index";

const home = giftsTemplate.pages.home ?? [];
const product = giftsTemplate.pages.product ?? [];
const category = giftsTemplate.pages.category ?? [];
const search = giftsTemplate.pages.search ?? [];
const header = giftsTemplate.globals.header?.base as Record<string, unknown>;
const base = (stack: typeof home, type: string) =>
    stack.find((s) => s.type === type)?.base as Record<string, unknown> | undefined;

describe("gifts template", () => {
    it("is the occasion, the gifts, the card, three steps and the promises", () => {
        expect(home.map((s) => s.type)).toEqual(["hero_menu", "occasion_picker", "gift_flow", "order_timeline", "trust_strip"]);
        // The hero's button jumps to the occasions, which carry that anchor.
        expect(base(home, "hero_menu")?.cta_href).toBe("#occasion");
        // Every promise in one row on a wide screen.
        expect(base(home, "trust_strip")?.wide).toBe("row");
    });

    it("opens the gift flow from a one-column product page, after the size or colour", () => {
        const types = product.map((s) => s.type);
        // The gift is the one action: «أهديها» opens the sheet, no second
        // buy button; a gift sold in sizes or colours is picked first.
        expect(types).toEqual(["pdp_gallery", "pdp_info_block", "pdp_variants", "gift_flow", "accordion_richtext", "product_grid"]);
        expect(base(product, "pdp_variants")?.layout).toBe("axes");
        expect(base(product, "pdp_gallery")?.look).toBe("plain");
        expect(base(product, "pdp_gallery")?.layout).toBe("stacked");
        expect(base(product, "pdp_info_block")?.layout).toBe("calm");
        expect(base(product, "accordion_richtext")?.column).toBe(true);
        // Other gifts lead to their own pages; nothing adds to a cart.
        expect(base(product, "product_grid")?.layout).toBe("list");
        expect([...home, ...product, ...category, ...search].some((s) => s.type === "pdp_add_to_cart" || s.type === "cart_bar")).toBe(false);
    });

    it("browses every category, all gifts and the search on cards that open the gift", () => {
        for (const stack of [category, search]) {
            const grid = base(stack, "product_grid");
            expect(grid?.card_style).toBe("catalog");
            expect(grid?.card_action).toBe("gift");
            expect(grid?.catalog_controls).toBe(true);
        }
        expect(base(search, "product_grid")?.catalog_search).toBe(true);
        // No cart to fill, so none in the header; a question goes to WhatsApp.
        expect(header.show_cart).toBe(false);
        expect(header.ask_label_i18n).toBeDefined();
    });

    it("answers about, the questions and contact in its own words", () => {
        const about = giftsTemplate.pages.about ?? [];
        expect(about.map((s) => s.type)).toEqual(["brand_story", "trust_strip"]);
        expect(base(about, "brand_story")?.link_href).toBe("/products");
        for (const page of ["faq", "contact"] as const) {
            const items = base(giftsTemplate.pages[page] ?? [], "faq_contact_split")?.items;
            expect(Array.isArray(items) && items.length > 0, page).toBe(true);
        }
    });

    it("ships nothing it cannot back", () => {
        const hero = base(home, "hero_menu");
        expect(hero?.image_url).toBeUndefined();
        const words = JSON.stringify([
            hero,
            base(home, "trust_strip")?.pills,
            base(home, "order_timeline"),
            giftsTemplate.globals.footer?.base,
            base(product, "accordion_richtext")?.items,
            base(giftsTemplate.pages.about ?? [], "brand_story"),
            base(giftsTemplate.pages.about ?? [], "trust_strip")?.pills,
            base(giftsTemplate.pages.faq ?? [], "faq_contact_split")?.items,
            base(giftsTemplate.pages.contact ?? [], "faq_contact_split")?.items,
        ]);
        // No freshness, same-day or delivery-hour promises in the defaults.
        expect(words).not.toMatch(/طاز|fresh|بنفس اليوم|same.day|اليوم|today|ساعة|hours?\b|بغداد|Baghdad/i);
        // No guaranteed surprise, no promise about what reaches the
        // receiver's phone (the courier has their number), no call the
        // shop may not make: it confirms, by call or message.
        expect(words).not.toMatch(/مضمون|guarantee|real surprise|ما نرسل شي|send nothing|Nothing goes to|نتصل|we call|call you/i);
        // No check at the door (the merchant's own switch) and no return
        // window, anywhere but the footer's link to the returns page.
        const promises = words.replace(JSON.stringify(giftsTemplate.globals.footer?.base), "");
        expect(promises).not.toMatch(/قبل ما تدفع|before you pay|افتح|افحص|inspect|إرجاع|ترجيع|استبدال|return|exchange/i);
        expect(base(product, "pdp_info_block")?.show_5_star_rating).toBe(false);
        expect([...home, ...product].some((s) => s.type === "product_reviews" || s.type === "testimonials")).toBe(false);
    });

    it("keeps its own promises over any niche pack's", () => {
        for (const niche of CONTENT_PACKS) {
            const adapted = adaptGiftsPack(niche);
            const words = JSON.stringify([
                adapted.trust,
                adapted.trust_bottom,
                adapted.pdp_policies,
                adapted.faq,
                adapted.faq_orders,
                adapted.story,
                adapted.tagline_i18n,
            ]);
            expect(words, niche.id).not.toMatch(/قبل ما تدفع|before you pay|افتح|افحص|inspect|بغداد|Baghdad|ساعة|hours?\b|إرجاع|return|مضمون|guarantee/i);
            // The niche's own categories stay, and every store has ready messages.
            expect(adapted.categories, niche.id).toEqual(niche.categories);
            expect(adapted.gift_messages?.length, niche.id).toBeGreaterThan(0);
        }
    });

    it("the gift shop's own pack holds on any template", () => {
        // A gift seller may pick a template without the card writer, so
        // the pack promises no card, no receiver and no surprise.
        const words = JSON.stringify([
            giftsPack.hero,
            giftsPack.story,
            giftsPack.about,
            giftsPack.pillars,
            giftsPack.trust,
            giftsPack.faq,
            giftsPack.faq_orders,
            giftsPack.pdp_policies,
            giftsPack.tagline_i18n,
        ]);
        expect(words).not.toMatch(/كارت|card|مستلم|receiver|مفاجأة|surprise|بكلامك|your words/i);
    });

    it("every ready message fits on the card", () => {
        for (const m of giftsPack.gift_messages ?? []) {
            for (const text of Object.values(m.text_i18n)) {
                expect(Array.from(text ?? "").length, text).toBeLessThanOrEqual(GIFT_MESSAGE_MAX);
            }
        }
    });

    it("uses complete fonts and the concept's colours", () => {
        const { typography, colors } = giftsTemplate.brand_kit;
        for (const f of [typography.display, typography.body, typography.display_ar, typography.body_ar]) {
            expect(WEIGHT_COMPLETE_FONTS.has(f ?? ""), f).toBe(true);
        }
        expect(colors.surface).toBe("#fcf8f5");
        expect(colors.surface_alt).toBe("#f1e9f5");
        expect(colors.ink).toBe("#2b2233");
        expect(colors.primary).toBe("#6f4aa8");
        expect(typography.display_ar).toBe("Reem Kufi");
    });

    it("is what a flower or gift seller starts from", () => {
        expect(recommendedTemplateForVertical("gifts")).toBe("gifts");
        expect(STORE_TEMPLATES.some((t) => t.id === "gifts")).toBe(true);
        for (const name of ["Flowers & Gifts", "ورد وهدايا", "florist", "باقات"]) {
            expect(resolveContentPack(name).id, name).toBe("gifts");
        }
    });

    it("lays the pack's ready messages onto the gift flow", () => {
        const cfg = emptyStoreConfigV2();
        const flow = home.find((x) => x.type === "gift_flow");
        if (!flow) throw new Error("no gift_flow on the home page");
        const section = { ...flow, base: { ...(flow.base as object), messages: [] } };
        const page = cfg.pages.find((p) => p.page_id === "home");
        if (!page) throw new Error("no home page in an empty config");
        page.sections = [section];
        applyContentPack(cfg, giftsPack);
        const messages = (section.base as { messages: unknown[] }).messages;
        expect(messages).toHaveLength(giftsPack.gift_messages?.length ?? 0);
    });

    it("every section's props parse against the section's own schema", () => {
        for (const stack of [home, category, product]) {
            for (const s of stack) {
                const def = getSection(s.type);
                expect(def, s.type).toBeDefined();
                if (!def) continue;
                const parsed = def.schema.safeParse({ ...(def.defaultProps as object), ...s.base });
                expect(parsed.success, `${s.type}: ${parsed.error?.message ?? ""}`).toBe(true);
            }
        }
    });
});
