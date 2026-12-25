// What the t8 templates share: the product page's order (the photo in the
// look's own frame and the buying first, then the product's own words, then
// the calm questions).

import type { I18nString, SectionInstance } from "@scheniders/shared";
import type { SectionFactory } from "../common";
import type { ContentPack } from "../content-packs/types";
import { lookGrid } from "../t3/shared";

export function setProduct(s: SectionFactory, pack: ContentPack, opts: { lookId: string; frame: "case" | "window" | "player" | "battery" | "slot"; more_i18n: I18nString }): SectionInstance[] {
    return [
        s("product_set", { frame: opts.frame }),
        s("product_story", { highlight_style: "lines" }),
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
