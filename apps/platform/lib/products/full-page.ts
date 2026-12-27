// On a phone the products page opens as a short list (components/mobile/products).
// The computer's page, with its tabs, filters and views, is one tap away there.

/** Opens the computer's products page on a phone. */
export const FULL_PRODUCTS_HREF = "/products?tab=products";

/** Whether a link names a tab, a view or a filter: only the computer's page has those, so it opens on a phone too. */
export function opensFullProducts(query: { has: (key: string) => boolean }): boolean {
    return ["tab", "view", "filters", "filter"].some((key) => query.has(key));
}
