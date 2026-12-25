// What the t8 templates share: the product page's order (the photo in the
// look's own frame and the buying first, then the product's own words, then
// the calm questions), and the shelves a new shop opens with.

import type { I18nString, SectionInstance } from "@scheniders/shared";
import type { SectionFactory } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import { generalPack } from "../content-packs/general";
import { packShelves, type Shelves } from "../content-packs/shelves";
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

/** A shop of electronics, or of nothing in particular, opens with the look's
 *  own shelves. Any other trade keeps its own. */
export const withShelves = (from: ContentPack, shelves: Shelves): ContentPack =>
    from.id === electronicsPack.id || from.id === generalPack.id ? { ...from, ...packShelves(shelves), attributes: electronicsPack.attributes } : from;
