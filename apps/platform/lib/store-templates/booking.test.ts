import { describe, expect, it } from "vitest";
import { getSection } from "@scheniders/sections";
import { bookingTemplate } from "./booking";
import { resolveContentPack } from "./content-packs";
import { bookingPack } from "./content-packs/booking";
import { recommendedTemplateForVertical } from "@/lib/starter-store";
import { packIdFor } from "@/lib/business-types";
import { WEIGHT_COMPLETE_FONTS } from "@/lib/weight-complete-fonts";
import { STORE_TEMPLATES } from "./index";

const home = bookingTemplate.pages.home ?? [];
const product = bookingTemplate.pages.product ?? [];

describe("booking template", () => {
    it("is the hero with the next free time, services, who, day and time, the facts and the bar", () => {
        expect(home.map((s) => s.type)).toEqual([
            "booking_hero",
            "service_picker",
            "staff_picker",
            "booking_slots",
            "booking_info",
            "booking_bar",
        ]);
    });

    it("books a category where it is listed, with no cart cards", () => {
        expect((bookingTemplate.pages.category ?? []).map((s) => s.type)).toEqual(["service_picker", "staff_picker", "booking_slots", "booking_bar"]);
    });

    it("books from a service's page, with no cart on it", () => {
        expect(product.map((s) => s.type)).toEqual(["pdp_gallery", "pdp_info_block", "booking_service", "accordion_richtext"]);
        expect(bookingTemplate.globals.header?.base).toMatchObject({ show_cart: false });
    });

    it("promises nothing it cannot back", () => {
        const words = JSON.stringify([bookingPack, home.map((s) => s.base), bookingTemplate.globals.footer?.base]);
        // No reminder (none is sent yet), no deposit, no scarcity, no reviews.
        expect(words).not.toMatch(/تذكير|نذكرك|remind|عربون|deposit|محدود|limited|آخر موعد|almost full/i);
        expect(bookingPack.testimonials).toEqual([]);
        expect((product.find((s) => s.type === "pdp_info_block")?.base as Record<string, unknown>).show_5_star_rating).toBe(false);
    });

    it("uses complete fonts and the concept's colours", () => {
        const { typography, colors } = bookingTemplate.brand_kit;
        for (const f of [typography.display, typography.body, typography.display_ar, typography.body_ar]) {
            expect(WEIGHT_COMPLETE_FONTS.has(f ?? ""), f).toBe(true);
        }
        expect(colors.primary).toBe("#0f766e");
        expect(colors.surface).toBe("#f6f8f5");
        expect(colors.ink).toBe("#142624");
        expect(colors.accent).toBe("#f3ece2");
        expect(colors.success).toBe("#1f7a4d");
        expect(typography.display_ar).toBe("Readex Pro");
        expect(typography.body_ar).toBe("IBM Plex Sans Arabic");
    });

    it("is what a salon or clinic starts from", () => {
        expect(recommendedTemplateForVertical("booking")).toBe("booking");
        expect(STORE_TEMPLATES.some((t) => t.id === "booking")).toBe(true);
        expect(packIdFor(["booking"])).toBe("booking");
        for (const name of ["Salons & Clinics", "صالونات وعيادات", "حلاق", "Barber"]) {
            expect(resolveContentPack(name).id, name).toBe("booking");
        }
        // A cosmetics shop still sells products.
        expect(resolveContentPack("Beauty & Cosmetics").id).toBe("beauty");
    });

    it("every section's props parse against the section's own schema", () => {
        for (const stack of [home, product]) {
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
