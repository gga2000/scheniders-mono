// The pages the five t2 templates share in shape: search and category open on
// the look's own grid with the full catalogue controls, the product page puts
// the choice and the button right after the price, and the working pages come
// from the common builders. A template passes what is its own.

import type { I18nString, PageId, SectionInstance } from "@scheniders/shared";
import { commercePages, storyPages, type SectionFactory } from "../common";
import type { ContentPack } from "../content-packs/types";

/** The look's grid. */
export function lookProducts(s: SectionFactory, lookId: string, overrides: Record<string, unknown> = {}): SectionInstance {
    return s("product_grid", {
        mode: "auto",
        query: { sort: "newest", limit: 10, sold_out_last: true },
        look_id: lookId,
        // Not a best-sellers shelf: the pack leaves this grid's heading alone.
        card_style: "catalog",
        low_stock_threshold: 3,
        heading_i18n: undefined,
        ...overrides,
    });
}

const catalogue = (s: SectionFactory, lookId: string, search: boolean) =>
    lookProducts(s, lookId, {
        query: { sort: "newest", limit: 48, sold_out_last: true },
        catalog_controls: true,
        catalog_page_size: 12,
        ...(search ? { catalog_search: true } : {}),
    });

export function lookPages(
    s: SectionFactory,
    opts: {
        lookId: string;
        pack: ContentPack;
        home: SectionInstance[];
        /** How the product page draws its facts. */
        facts: "tiles" | "rows" | "plate";
        /** Right under the photo, over the name. */
        productNumbers?: SectionInstance[];
        /** Asked beside the photo, right over the button. */
        productAsk?: SectionInstance[];
        /** Right under the button: what goes with the product. */
        productWith?: SectionInstance[];
        /** Across the page, right after the facts; on a computer the questions still go on beside the photo. */
        productScene?: SectionInstance[];
        related: I18nString;
        /** How many related products fill whole rows of the look's grid. */
        relatedCount?: number;
        gallery?: Record<string, unknown>;
    },
): Partial<Record<PageId, SectionInstance[]>> {
    const { lookId, pack } = opts;
    return {
        home: opts.home,
        category: [catalogue(s, lookId, false)],
        product: [
            s("pdp_gallery", {
                layout: "stacked",
                show_zoom: true,
                show_thumbnails: true,
                aspect: "square",
                stage_tint: false,
                look: "stage",
                letter_without_photo: true,
                ...opts.gallery,
            }),
            ...(opts.productNumbers ?? []),
            s("pdp_info_block", { show_stock_urgency: true, show_5_star_rating: false, show_sku: false, look: "plain" }),
            s("pdp_variants", { layout: "axes", low_stock_threshold: 3, colour_photos: true }),
            ...(opts.productAsk ?? []),
            s("pdp_add_to_cart", {
                primary_label_i18n: { ar: "ضيف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
                show_quantity_picker: true,
                show_price_breaks: true,
                sticky_on_mobile: true,
                bar_shows_product: true,
                // What an Iraqi shopper asks with a thumb on the button.
                note_i18n: { ar: "تدفع لما تستلم", en: "Pay when it reaches you", ku: "پارە لە کاتی وەرگرتن دەدەیت" },
            }),
            ...(opts.productWith ?? []),
            s("product_facts", { style: opts.facts }),
            ...(opts.productScene ?? []),
            // Beside the photo too, not at the end of the page: paying on
            // delivery and sending it back are part of the decision.
            s("accordion_richtext", {
                layout: "quiet",
                heading_i18n: undefined,
                column: true,
                items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
            }),
            lookProducts(s, lookId, {
                query: {
                    sort: "bestsellers",
                    limit: opts.relatedCount ?? 4,
                    exclude_out_of_stock: true,
                    // What goes with the product stands under its button already.
                    ...(opts.productWith ? { skip_shown: true } : {}),
                },
                heading_i18n: opts.related,
            }),
        ],
        ...commercePages(s, { lookId, trust: [...pack.trust], oneOrderButton: true }),
        search: [catalogue(s, lookId, true)],
        ...storyPages(s, pack),
    };
}

/** Paying on delivery is what an Iraqi shopper looks for first. */
const cashFirst = (trust: ContentPack["trust"]) => [...trust].sort((a, b) => Number(b.en === "Cash on delivery") - Number(a.en === "Cash on delivery"));

type Drawing = "cash" | "map" | "chat" | "measure" | "agree" | "open" | "desk";

/** The drawing that says the same thing as a pack's promise line, read from
 *  its English words. A line none of these fits stands on its words alone. */
const DRAWINGS: [RegExp, Drawing][] = [
    [/cash|pay when|pay on/i, "cash"],
    [/deliver|governorate/i, "map"],
    [/whatsapp|ask us|message us/i, "chat"],
    [/check with you|confirm|make sure/i, "agree"],
    [/desk/i, "desk"],
    [/size|specification|measure/i, "measure"],
    [/check|inspect|open/i, "open"],
];

export const promiseDrawing = (label: I18nString): Drawing | undefined => DRAWINGS.find(([words]) => words.test(label.en ?? ""))?.[1];

export const PROMISES = (s: SectionFactory, pack: ContentPack, style: "tiles" | "lines" | "sign" | "band" | "cells") =>
    s("shop_promises", {
        style,
        promises: cashFirst(pack.trust).map((label_i18n) => {
            const icon = promiseDrawing(label_i18n);
            return { label_i18n, ...(icon ? { icon } : {}) };
        }),
    });

/** No strip above the header: these looks open on their own first screen,
 *  and the same promises sit in the page. The merchant can switch it on, and
 *  then it wears the look's own colour. */
export const quietPromoBar = (s: SectionFactory, bg: "butter" | "pink" | "ink"): SectionInstance => ({ ...s("announcement_bar", { bg }), enabled: false });
