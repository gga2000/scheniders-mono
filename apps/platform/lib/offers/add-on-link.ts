/** An add-on to start on the Offers page: a sleeping product offered beside the ones that sell. */
export interface AddOnStart {
    offerId: string;
    withIds: string[];
    /** Without one the add-on starts at 10% off. */
    price?: number;
}

/** The Offers page with this add-on open and ready to save. */
export function addOnHref({ offerId, withIds, price }: AddOnStart): string {
    const params = new URLSearchParams({ new: "form", offer: offerId, with: withIds.join(",") });
    if (price !== undefined) params.set("price", String(price));
    return `/offers?${params}`;
}

/** The add-on an address asks for; null when it asks for none, or for products this shop does not have. */
export function addOnFromSearch(search: string, known: ReadonlySet<string>): AddOnStart | null {
    const params = new URLSearchParams(search);
    const offerId = params.get("offer") ?? "";
    const withIds = (params.get("with") ?? "").split(",").filter((id) => known.has(id) && id !== offerId);
    if (params.get("new") !== "form" || !known.has(offerId) || withIds.length === 0) return null;
    const price = Number(params.get("price"));
    return { offerId, withIds, ...(Number.isInteger(price) && price > 0 ? { price } : {}) };
}
