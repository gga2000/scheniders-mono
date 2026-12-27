/** The built-in store page parts' row ids: a refused save opens them, and a change's name leads to them. */
export const PART = {
    description: "section-store-page",
    cards: "section-notes",
    specs: "section-attributes",
    size: "section-size",
    sizes: "section-variants",
} as const;

/** The rare options a refused save can open. */
export const MORE_ROW = { codes: "more-codes", link: "more-link", storePrice: "more-store-price", tiers: "more-tiers" } as const;
