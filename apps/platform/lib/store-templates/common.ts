// =====================================================================
// Store template — shared page builders
// =====================================================================
// Cart, checkout, order-tracking and the four policy pages are functional
// rather than expressive: every direction needs the same sections there,
// and the visual difference comes from the brand kit, not the stack. They
// live here so the five template files stay focused on the pages that
// actually carry the direction (home, category, product, about, faq).
// =====================================================================

import type { PageId, SectionInstance } from "@scheniders/shared";
import { section } from "./types";

/**
 * Per-template section factory with an auto-incrementing placeholder id,
 * so a template file never has to hand-number its sections.
 */
export function makeSectionFactory(
    templateId: string,
): (type: string, overrides?: Record<string, unknown>) => SectionInstance {
    let n = 0;
    return (type, overrides) => section(templateId, ++n, type, overrides);
}

export type SectionFactory = ReturnType<typeof makeSectionFactory>;

/** Trust marquee copy shared by the directions that use a marquee: only
 *  what the platform itself keeps (cash on delivery, every governorate),
 *  never a return window or a reply speed the shop has not set. */
export const TRUST_MESSAGES = [
    { en: "Cash on delivery", ar: "الدفع عند الاستلام" },
    { en: "Delivery to every governorate", ar: "توصيل لكل المحافظات" },
    { en: "Message us on WhatsApp", ar: "راسلنا على واتساب" },
];

/** WhatsApp-wired secondary CTA for hero sections. */
export const WHATSAPP_CTA = {
    secondary_cta_kind: "whatsapp",
    secondary_cta_value: "",
    secondary_cta_label_i18n: {
        en: "Order on WhatsApp",
        ar: "اطلب عبر واتساب",
    },
};

/**
 * Cart, checkout, order-tracking and policy pages. Identical across every
 * direction — the brand kit is what makes them look different.
 */
export function commercePages(
    s: SectionFactory,
    opts: {
        /** Product card style for the search + thank-you grids, so a
         *  template that uses `price_pill` on its own grids doesn't fall
         *  back to the Candy Bento card on these two pages. */
        productCardStyle?: "price_pill";
    } = {},
): Partial<Record<PageId, SectionInstance[]>> {
    const cardStyle = opts.productCardStyle
        ? { card_style: opts.productCardStyle }
        : undefined;
    return {
        search: [s("search_results_grid", cardStyle)],
        // No free_gift_strip by default: it promises "spend X to unlock a
        // gift" that nothing in commerce config backs, so a fresh store made
        // a false offer to every COD shopper. Merchants who run a real gift
        // threshold add the section deliberately.
        cart: [
            s("cart_line_items"),
            s("cart_summary"),
            s("trust_strip"),
            s("sticky_cta_bar"),
        ],
        checkout: [
            s("checkout_form"),
            s("checkout_order_summary"),
            s("trust_strip"),
        ],
        // The thank-you page leads with the confirmation (order number,
        // "we'll call you", next steps, WhatsApp) — the tracker with its
        // lookup form stays on /track only.
        checkout_success: [
            s("order_confirmation"),
            s("product_grid", cardStyle),
        ],
        // order_tracker ships its own lookup form — seeding
        // track_order_lookup beside it rendered two lookup forms on /track.
        track: [s("order_tracker")],
        policy_shipping: [s("policy_content")],
        policy_returns: [s("policy_content")],
        policy_privacy: [s("policy_content")],
        policy_terms: [s("policy_content")],
    };
}
