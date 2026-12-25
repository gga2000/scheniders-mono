// A store is what the shop says and sells, dressed in a look: its pages'
// parts, colours, letters, header, footer and the line over them. This takes
// the clothes of one copy of a store and puts them on another.

import type { PageId, StoreConfigV2 } from "@scheniders/shared";

/** The look a copy wears. Null for a design of the shop's own, which no look
 *  was ever chosen for. */
export function lookOf(config: Pick<StoreConfigV2, "template"> | null | undefined): string | null {
    return config?.template?.direction_id ?? null;
}

/** The colours of a shop's own hand, on its buttons and marks. The grounds and
 *  inks are the look's, so its pages stay readable in anyone's colours. */
export function handColors(config: Pick<StoreConfigV2, "brand_kit">): Pick<StoreConfigV2["brand_kit"]["colors"], "primary" | "secondary" | "accent"> {
    const { primary, secondary, accent } = config.brand_kit.colors;
    return { primary, secondary, accent };
}

/** The shop as it is `today`, dressed as in `wore`: that copy's pages,
 *  colours, header and footer, over everything that is not a look (name and
 *  logo, commerce, languages, redirects, how its pages show in search). */
export function dressedAs(today: StoreConfigV2, wore: StoreConfigV2): StoreConfigV2 {
    const metaToday = new Map<PageId, StoreConfigV2["pages"][number]["meta"]>(today.pages.map((p) => [p.page_id, p.meta]));
    const { header: _header, footer: _footer, promo_bar: _bar, ...globals } = today.globals;
    const { custom_css: _css, template: _template, ...rest } = today;
    const { header, footer, promo_bar } = wore.globals;
    return {
        ...rest,
        brand_kit: { ...wore.brand_kit, identity: today.brand_kit.identity },
        pages: wore.pages.map((page) => {
            const meta = metaToday.get(page.page_id) ?? page.meta;
            return { page_id: page.page_id, sections: page.sections, ...(meta ? { meta } : {}) };
        }),
        globals: { ...globals, ...(header ? { header } : {}), ...(footer ? { footer } : {}), ...(promo_bar ? { promo_bar } : {}) },
        ...(wore.template ? { template: chosen(wore.template) } : {}),
        ...(wore.custom_css ? { custom_css: wore.custom_css } : {}),
    };
}

/** What of a store no look touches. */
export function undressed({ brand_kit, globals, pages: _pages, template: _template, custom_css: _css, ...rest }: StoreConfigV2): unknown {
    const { header: _header, footer: _footer, promo_bar: _bar, ...others } = globals;
    return { ...rest, identity: brand_kit.identity, globals: others };
}

/** A look's stamp once a merchant chose it: no longer the one a shop is
 *  signed up with, which sends its merchant to the first setup. */
function chosen({ source: _source, ...stamp }: NonNullable<StoreConfigV2["template"]>): StoreConfigV2["template"] {
    return stamp;
}
