import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { getSection } from "@scheniders/sections";
import { adaptMenuPack, menuTemplate } from "./menu";
import { buildStarterStoreConfigV2, recommendedTemplateForVertical } from "@/lib/starter-store";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import { STORE_TEMPLATES, applyStoreTemplate, packForTemplate } from "./index";
import { applyContentPack } from "./content-packs";
import { foodPack } from "./content-packs/food";

const home = menuTemplate.pages.home ?? [];
const cart = menuTemplate.pages.cart ?? [];
const product = menuTemplate.pages.product ?? [];
const category = menuTemplate.pages.category ?? [];
const search = menuTemplate.pages.search ?? [];
const checkout = menuTemplate.pages.checkout ?? [];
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
        for (const stack of Object.values(menuTemplate.pages)) {
            for (const s of stack) {
                const def = getSection(s.type);
                expect(def, s.type).toBeDefined();
                if (!def) continue;
                const parsed = def.schema.safeParse({ ...(def.defaultProps as object), ...s.base });
                expect(parsed.success, `${s.type}: ${parsed.error?.message ?? ""}`).toBe(true);
            }
        }
    });

    it("browses every category, all products and the search on the same calm cards", () => {
        for (const stack of [category, search]) {
            const grid = stack[0];
            expect(grid?.type).toBe("product_grid");
            expect(grid?.base).toMatchObject({ card_style: "catalog", card_tint: true, catalog_controls: true });
        }
        expect(search[0]?.base).toMatchObject({ catalog_search: true });
        expect(category.map((s) => s.type)).toContain("cart_bar");
    });

    it("has a page behind every footer link: about, questions and contact", () => {
        for (const id of ["about", "faq", "contact"] as const) {
            expect(menuTemplate.pages[id]?.length, id).toBeGreaterThan(0);
        }
        // The story leads back to the menu, not to a catalogue it does not lead with.
        expect(base(menuTemplate.pages.about ?? [], "brand_story")?.link_href).toBe("/#menu");
    });

    it("sells from the product page in the cart's own word, one calm column", () => {
        expect(base(product, "pdp_gallery")).toMatchObject({ layout: "stacked", look: "plain" });
        expect(base(product, "pdp_add_to_cart")?.primary_label_i18n).toMatchObject({ ar: "أضف للسلة" });
    });

    it("shows its promises under the cart and the order form too", () => {
        const labels = (stack: typeof home) =>
            ((base(stack, "trust_strip")?.pills ?? []) as { label_i18n: { ar?: string } }[]).map((p) => p.label_i18n.ar);
        const own = labels(home);
        expect(own).toHaveLength(4);
        expect(labels(cart)).toEqual(own);
        expect(labels(checkout)).toEqual(own);
    });
});

describe("menu template on a new store", () => {
    // What every new Menu store is given: the food pack, as Menu adapts it.
    const seeded = () => {
        const cfg = applyStoreTemplate(emptyStoreConfigV2(), menuTemplate);
        applyContentPack(cfg, packForTemplate(menuTemplate, foodPack));
        return cfg;
    };

    it("keeps Menu's own words: the pack overlay changes no section", () => {
        const plain = applyStoreTemplate(emptyStoreConfigV2(), menuTemplate);
        const strip = (pages: typeof plain.pages) => pages.map((p) => p.sections.map((s) => ({ type: s.type, base: s.base })));
        expect(strip(seeded().pages)).toEqual(strip(plain.pages));
        expect(seeded().globals.footer?.base).toEqual(plain.globals.footer?.base);
    });

    it("never opens with the food pack's same-day or freshness promises", () => {
        const words = JSON.stringify(seeded());
        expect(words).not.toMatch(/طاز|fresh|نفس اليوم|same.day|بغداد|Baghdad/i);
        // Built the way sign-up builds it, too.
        const store = JSON.stringify(buildStarterStoreConfigV2({ templateId: "menu", packId: "food", businessName: "حلويات" }));
        expect(store).not.toMatch(/طاز|fresh|نفس اليوم|same.day|بغداد|Baghdad/i);
    });

    it("promises no check at the door: that is the merchant's own switch", () => {
        const adapted = adaptMenuPack(foodPack);
        const words = JSON.stringify([adapted.trust, adapted.story, adapted.pdp_policies, adapted.faq, adapted.faq_orders, adapted.tagline_i18n]);
        expect(words).not.toMatch(/قبل ما تدفع|before you pay|تفحص|inspect/i);
    });

    it("keeps the pack's categories and filters", () => {
        const adapted = adaptMenuPack(foodPack);
        expect(adapted.categories).toBe(foodPack.categories);
        expect(adapted.id).toBe(foodPack.id);
    });
});
