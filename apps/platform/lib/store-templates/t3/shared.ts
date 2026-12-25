// What the t3 templates share: the product page's order (buy first, then
// the product's own words) and the calm fold of delivery and payment
// questions under it.

import type { I18nString, PageId, SectionInstance } from "@scheniders/shared";
import { commercePages, type SectionFactory } from "../common";
import type { ContentPack } from "../content-packs/types";

export const scene = (templateId: string, name: string) => `/example-products/looks/${templateId}/${name}.webp`;

export function lookGrid(s: SectionFactory, lookId: string, overrides: Record<string, unknown> = {}): SectionInstance {
    return s("product_grid", {
        look_id: lookId,
        mode: "auto",
        query: { sort: "bestsellers", limit: 24, sold_out_last: true },
        catalog_controls: true,
        catalog_toolbar: false,
        catalog_page_search: true,
        catalog_page_size: 12,
        low_stock_threshold: 3,
        ...overrides,
    });
}

/** A category keeps its whole catalogue with sort and filters. The page of
 *  every product is made from it, so a line under its title goes here. */
export const lookCategory = (s: SectionFactory, lookId: string, subheading_i18n?: I18nString) => [
    lookGrid(s, lookId, { heading_i18n: undefined, ...(subheading_i18n ? { subheading_i18n } : {}), catalog_toolbar: true }),
];

/** Search lands on the look's own cards, with its field and its count. */
export const lookSearch = (s: SectionFactory, lookId: string) => [
    lookGrid(s, lookId, {
        heading_i18n: undefined,
        catalog_toolbar: true,
        catalog_search: true,
        catalog_page_search: false,
    }),
];

const SOFT = new Set(["cart_line_items", "cart_summary", "checkout_form", "checkout_order_summary"]);

/** Cart, checkout and the pages after them, in the soft style: these looks
 *  have no hard outlines anywhere else. */
export function lookCommerce(s: SectionFactory, lookId: string, pack: ContentPack): Partial<Record<PageId, SectionInstance[]>> {
    const pages = commercePages(s, { lookId, trust: pack.trust.slice(0, 2) });
    const soften = (sections: SectionInstance[] = []) =>
        sections.map((it) => (SOFT.has(it.type) ? s(it.type, { style: "soft" }) : it));
    return { ...pages, cart: soften(pages.cart), checkout: soften(pages.checkout) };
}

export function lookProduct(
    s: SectionFactory,
    pack: ContentPack,
    opts: {
        lookId: string;
        scene: "sky" | "sunlit" | "counter" | "patchwork" | "toy_box";
        highlights?: "lines" | "labels" | "patches" | "blocks";
        add_i18n: I18nString;
        whatsapp_i18n: I18nString;
        more_i18n: I18nString;
        /** The look's own telling of the product, in place of the shared
         *  story and details table. */
        story?: SectionInstance[];
        /** Sections between the product's story and the rest of the shop. */
        between?: SectionInstance[];
    },
): SectionInstance[] {
    return [
        s("product_stage", {
            scene: opts.scene,
            add_label_i18n: opts.add_i18n,
            whatsapp_label_i18n: opts.whatsapp_i18n,
        }),
        ...(opts.story ?? [
            s("product_story", { highlight_style: opts.highlights ?? "lines" }),
            ...(opts.between ?? []),
            s("product_attributes", { layout: "table", heading_i18n: { ar: "التفاصيل", en: "Details", ku: "وردەکاری" } }),
        ]),
        s("accordion_richtext", {
            layout: "quiet",
            heading_i18n: undefined,
            column: true,
            items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
        }),
        lookGrid(s, opts.lookId, {
            query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
            catalog_controls: false,
            heading_i18n: opts.more_i18n,
        }),
    ];
}

/** The pack's words with the look's own title over its shelf: a new shop
 *  has no best sellers yet, so none is claimed. */
export const withShelfTitle =
    (heading_i18n: I18nString, sub_i18n: I18nString, extra: Partial<ContentPack> = {}) =>
    (pack: ContentPack): ContentPack => ({
        ...pack,
        ...extra,
        bestsellers: { ...pack.bestsellers, heading_i18n, sub_i18n },
    });
