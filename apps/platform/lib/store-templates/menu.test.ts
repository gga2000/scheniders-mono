import { describe, expect, it } from "vitest";
import { getSection } from "@scheniders/sections";
import { menuTemplate } from "./menu";
import { recommendedTemplateForVertical } from "@/lib/starter-store";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import { STORE_TEMPLATES } from "./index";

const home = menuTemplate.pages.home ?? [];
const cart = menuTemplate.pages.cart ?? [];
const product = menuTemplate.pages.product ?? [];
const category = menuTemplate.pages.category ?? [];
const base = (stack: typeof home, type: string) =>
    stack.find((s) => s.type === type)?.base as Record<string, unknown> | undefined;

describe("menu template", () => {
    it("is one scrolling menu: hero, delivery time, the box, the dishes, the cart bar", () => {
        expect(home.map((s) => s.type)).toEqual([
            "hero_menu",
            "delivery_when",
            "box_builder",
            "menu_list",
            "trust_strip",
            "cart_bar",
        ]);
        // The hero jumps to the menu, which carries that anchor.
        expect(base(home, "hero_menu")?.cta_href).toBe("#menu");
    });

    it("shows the chosen delivery time again in the cart", () => {
        expect(cart.map((s) => s.type)).toContain("delivery_when");
        expect(cart.map((s) => s.type).indexOf("delivery_when")).toBeGreaterThan(cart.map((s) => s.type).indexOf("cart_line_items"));
    });

    it("ships nothing it cannot back", () => {
        const hero = base(home, "hero_menu");
        expect(hero?.image_url).toBeUndefined();
        const words = JSON.stringify([hero?.title_i18n, hero?.sub_i18n]);
        // No freshness or delivery promises in the defaults.
        expect(words).not.toMatch(/طاز|fresh|اليوم|today|ساعة|hour|بغداد|Baghdad/i);
        // Nor in the footer, the product page policies or the FAQ.
        const rest = JSON.stringify([
            menuTemplate.globals.footer?.base,
            base(product, "accordion_richtext")?.items,
            base(menuTemplate.pages.faq ?? [], "faq_accordion")?.items,
        ]);
        expect(rest).not.toMatch(/طاز|fresh|بنفس اليوم|same.day|بغداد|Baghdad|ساعة|hours?\b|واتساب|WhatsApp/i);
        const trust = JSON.stringify(base(home, "trust_strip")?.pills);
        expect(trust).not.toMatch(/same.day|بنفس اليوم|fresh|طاز/i);
        expect(base(product, "pdp_info_block")?.show_5_star_rating).toBe(false);
        expect([...home, ...product].some((s) => s.type === "product_reviews" || s.type === "testimonials")).toBe(false);
    });

    it("uses complete fonts and the warm menu colours", () => {
        const { typography, colors } = menuTemplate.brand_kit;
        for (const f of [typography.display, typography.body, typography.display_ar, typography.body_ar]) {
            expect(WEIGHT_COMPLETE_FONTS.has(f ?? ""), f).toBe(true);
        }
        expect(colors.surface).toBe("#fff9ef");
        expect(colors.primary).toBe("#5f7f22");
    });

    it("is what a food seller starts from", () => {
        expect(recommendedTemplateForVertical("food")).toBe("menu");
        expect(STORE_TEMPLATES.some((t) => t.id === "menu")).toBe(true);
    });

    it("every section's props parse against the section's own schema", () => {
        for (const stack of [home, category, product, cart]) {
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
