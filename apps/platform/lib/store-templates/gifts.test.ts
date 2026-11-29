import { describe, expect, it } from "vitest";
import { getSection } from "@scheniders/sections";
import { emptyStoreConfigV2, GIFT_MESSAGE_MAX } from "@scheniders/shared";
import { giftsTemplate } from "./gifts";
import { applyContentPack, resolveContentPack } from "./content-packs";
import { giftsPack } from "./content-packs/gifts";
import { recommendedTemplateForVertical } from "@/lib/starter-store";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import { STORE_TEMPLATES } from "./index";

const home = giftsTemplate.pages.home ?? [];
const product = giftsTemplate.pages.product ?? [];
const category = giftsTemplate.pages.category ?? [];
const base = (stack: typeof home, type: string) =>
    stack.find((s) => s.type === type)?.base as Record<string, unknown> | undefined;

describe("gifts template", () => {
    it("is the occasion, the gifts, the card, three steps and the promises", () => {
        expect(home.map((s) => s.type)).toEqual(["hero_menu", "occasion_picker", "gift_flow", "order_timeline", "trust_strip"]);
        // The hero's button jumps to the occasions, which carry that anchor.
        expect(base(home, "hero_menu")?.cta_href).toBe("#occasion");
    });

    it("opens the gift flow from the product page", () => {
        const types = product.map((s) => s.type);
        // The gift is the one action: «أهدي» opens the sheet, no second buy button.
        expect(types).toEqual(["pdp_gallery", "pdp_info_block", "gift_flow", "accordion_richtext"]);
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
            base(giftsTemplate.pages.faq ?? [], "faq_accordion")?.items,
        ]);
        // No freshness, same-day or delivery-hour promises in the defaults.
        expect(words).not.toMatch(/طاز|fresh|بنفس اليوم|same.day|اليوم|today|ساعة|hours?\b|بغداد|Baghdad/i);
        expect(base(product, "pdp_info_block")?.show_5_star_rating).toBe(false);
        expect([...home, ...product].some((s) => s.type === "product_reviews" || s.type === "testimonials")).toBe(false);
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
