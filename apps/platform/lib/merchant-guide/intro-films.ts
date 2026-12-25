// =====================================================================
// Merchant guide: which shop the intro film shows
// =====================================================================
// The intro's morning chapter shows a shop with the night's orders
// waiting. A merchant should see their own kind of shop there (Ali, 24
// Dec: "impress the merchant"), so the chapter has one clip per kind of
// goods, picked from what the shop said it sells at signup
// (tenants.business_types, in the order ticked). Kinds without their own
// clip keep the perfume shop, Fermi's first store.
// =====================================================================

/** The perfume shop: the morning chapter's clip when nothing ticked has its own. */
export const DEFAULT_SHOP_FILM = "shop";

/** public/onboarding/<clip>.mp4 for each kind of goods that has its own morning shop. */
const SHOP_FILM_BY_TYPE: Readonly<Record<string, string>> = {
    perfume: DEFAULT_SHOP_FILM,
    clothing: "shop-clothing",
    accessories: "shop-clothing",
    beauty: "shop-beauty",
    electronics: "shop-electronics",
};

/** The morning chapter's clip: the first ticked kind of goods that has one, else the perfume shop. */
export function shopFilmFor(businessTypes: readonly string[]): string {
    for (const type of businessTypes) {
        const film = SHOP_FILM_BY_TYPE[type];
        if (film) return film;
    }
    return DEFAULT_SHOP_FILM;
}
