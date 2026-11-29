import { describe, expect, it } from "vitest";
import { getSection } from "@scheniders/sections";
import { showroomTemplate } from "./showroom";
import { recommendedTemplateForVertical } from "@/lib/starter-store";
import { FALLBACK_INDUSTRIES } from "@/lib/wizard-industry-types";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import { STORE_TEMPLATES } from "./index";

const home = showroomTemplate.pages.home ?? [];
const product = showroomTemplate.pages.product ?? [];
const category = showroomTemplate.pages.category ?? [];
const cart = showroomTemplate.pages.cart ?? [];
const base = (stack: typeof home, type: string) =>
    stack.find((s) => s.type === type)?.base as Record<string, unknown> | undefined;

describe("showroom template", () => {
    it("opens on the room, then the rooms, the pieces, the steps and the ask pill", () => {
        expect(home.map((s) => s.type)).toEqual([
            "shop_the_look",
            "category_grid",
            "product_grid",
            "order_timeline",
            "trust_strip",
            "ask_pill",
        ]);
        expect(base(home, "shop_the_look")?.layout).toBe("hero");
        expect(base(home, "category_grid")?.layout).toBe("rooms");
        expect(base(home, "product_grid")?.card_style).toBe("showroom");
        expect(base(home, "order_timeline")?.tone).toBe("dark");
    });

    it("answers \"will it fit?\" and \"how long?\" on the product page", () => {
        const types = product.map((s) => s.type);
        expect(types.indexOf("fit_preview")).toBeGreaterThan(types.indexOf("pdp_variants"));
        expect(base(product, "pdp_info_block")?.layout).toBe("calm");
        expect(base(product, "order_timeline")?.lead_step).toBe(true);
        const list = base(product, "product_grid");
        expect(list?.layout).toBe("list");
        expect((list?.query as Record<string, unknown> | undefined)?.same_category).toBe(true);
        expect(base(product, "pdp_add_to_cart")?.show_quantity_picker).toBe(false);
    });

    it("ships nothing it cannot back", () => {
        // The room photo and its dots are the merchant's own.
        const hero = base(home, "shop_the_look");
        expect(hero?.image_url).toBe("");
        expect(hero?.hotspots).toEqual([]);
        const words = JSON.stringify([
            showroomTemplate.globals.footer?.base,
            base(home, "trust_strip")?.pills,
            base(home, "order_timeline"),
            base(product, "order_timeline"),
            base(product, "accordion_richtext")?.items,
            base(showroomTemplate.pages.faq ?? [], "faq_accordion")?.items,
        ]);
        // No warranty, assembly, free delivery, delivery times or city promises.
        expect(words).not.toMatch(/ضمان|warrant|تركيب|assembl|مجاني|free|ساعة|hours?\b|خلال \d|within \d|بغداد|Baghdad|بنفس اليوم|same.day/i);
        expect(base(product, "pdp_info_block")?.show_5_star_rating).toBe(false);
        expect(base(product, "pdp_info_block")?.show_stock_urgency).toBe(false);
        expect([...home, ...product].some((s) => s.type === "product_reviews" || s.type === "testimonials")).toBe(false);
    });

    it("uses complete fonts and the clay and sand colours", () => {
        const { typography, colors, motion } = showroomTemplate.brand_kit;
        for (const f of [typography.display, typography.body, typography.display_ar, typography.body_ar]) {
            expect(WEIGHT_COMPLETE_FONTS.has(f ?? ""), f).toBe(true);
        }
        expect(colors.primary).toBe("#b9573a");
        expect(colors.surface).toBe("#faf6ef");
        expect(motion.speed).toBe("slow");
    });

    it("is what a home and furniture seller starts from", () => {
        expect(recommendedTemplateForVertical("home_goods")).toBe("showroom");
        expect(FALLBACK_INDUSTRIES.find((i) => i.id === "home_goods")?.recommended_template_id).toBe("showroom");
        expect(STORE_TEMPLATES.some((t) => t.id === "showroom")).toBe(true);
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
