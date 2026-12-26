// What the t6 templates share: the product page's order (the photo and the
// buying first, then the product's own words, then the calm questions).

import type { I18nString, SectionInstance } from "@scheniders/shared";
import type { SectionFactory } from "../common";
import type { ContentPack } from "../content-packs/types";
import { lookGrid } from "../t3/shared";

export function sceneProduct(
    s: SectionFactory,
    pack: ContentPack,
    opts: {
        lookId: string;
        scene: "tea" | "thread" | "garden" | "ride" | "camp" | "dress" | "jacket" | "bear" | "silk" | "bale" | "rouge" | "strand" | "enamel" | "satin" | "zip";
        more_i18n: I18nString;
        /** Sections between the product's story and the rest of the shop. */
        between?: SectionInstance[];
    },
): SectionInstance[] {
    return [
        s("product_scene", { scene: opts.scene }),
        s("product_story", { highlight_style: "lines" }),
        ...(opts.between ?? []),
        s("product_attributes", { layout: "table", heading_i18n: { ar: "التفاصيل", en: "Details", ku: "وردەکاری" } }),
        s("accordion_richtext", {
            layout: "quiet",
            heading_i18n: undefined,
            items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
        }),
        lookGrid(s, opts.lookId, {
            query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
            catalog_controls: false,
            heading_i18n: opts.more_i18n,
        }),
    ];
}

/** What any shop here does, and nothing about where its stock comes from. */
const PLAIN_TRUST: ContentPack["trust"] = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
    { ar: "نأكد الطلب وياك", en: "We confirm your order" },
    { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate" },
    { ar: "نجاوب عالواتساب", en: "We answer on WhatsApp" },
];

/** The merchant's word pack with this look's own titles over its shelves, on
 *  the home page and under a product: a new shop has no best sellers yet, so
 *  none is claimed. */
export const shopWords =
    (words: { shelf: I18nString; shelfSub: I18nString; more: I18nString; tagline: I18nString; about: I18nString }) =>
    (pack: ContentPack): ContentPack => ({
        ...pack,
        tagline_i18n: words.tagline,
        story: { ...pack.story, title_i18n: { ar: "منو احنا؟", en: "Who we are" }, body_i18n: words.about },
        trust: PLAIN_TRUST,
        bestsellers: { ...pack.bestsellers, heading_i18n: words.shelf, sub_i18n: words.shelfSub },
        bestsellers_pdp: { eyebrow_i18n: {}, heading_i18n: words.more, sub_i18n: {} },
    });
