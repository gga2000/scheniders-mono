/** The little the products list has to say for an order line to find its photo. */
export interface ProductPhoto {
    id: string;
    name: string;
    short_name?: string | null;
    image_url?: string | null;
    variants?: readonly { id: string; image_url?: string | null }[] | null;
}

export interface PhotoLine {
    product_id?: string | null;
    variant_id?: string | null;
    name?: string | null;
    image_url?: string | null;
}

export interface PhotoIndex {
    /** By product id and by variant id: both are unique across the shop. */
    byId: ReadonlyMap<string, string>;
    byName: ReadonlyMap<string, string>;
}

const nameKey = (name: string | null | undefined) => (name ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** A name two products share says nothing about which photo is right, so it is left out. */
export function buildPhotoIndex(products: readonly ProductPhoto[]): PhotoIndex {
    const byId = new Map<string, string>();
    const byName = new Map<string, string>();
    const seen = new Set<string>();
    for (const { id, name, short_name, image_url, variants } of products) {
        if (image_url) byId.set(id, image_url);
        for (const variant of variants ?? []) if (variant.image_url) byId.set(variant.id, variant.image_url);
        for (const key of new Set([nameKey(name), nameKey(short_name)])) {
            if (!key) continue;
            if (seen.has(key)) byName.delete(key);
            else if (image_url) byName.set(key, image_url);
            seen.add(key);
        }
    }
    return { byId, byName };
}

const indexes = new WeakMap<readonly ProductPhoto[], PhotoIndex>();

/** One index per products list, however many cards ask for it. */
export function photoIndexOf(products: readonly ProductPhoto[]): PhotoIndex {
    let index = indexes.get(products);
    if (!index) indexes.set(products, (index = buildPhotoIndex(products)));
    return index;
}

/**
 * The photo of an order line: the one saved with the order, or, when the order
 * kept none or its link is dead, the photo of the colour or size that was sold,
 * then the product's own. A line that names its product is matched by that
 * product only; older lines without one go by their exact name.
 */
export function linePhoto(line: PhotoLine, index: PhotoIndex | undefined, failed: ReadonlySet<string>): string | null {
    const works = (url: string | null | undefined) => (url && !failed.has(url) ? url : null);
    const own = works(line.image_url);
    if (own || !index) return own;
    if (!line.product_id) return works(index.byName.get(nameKey(line.name)));
    return works(line.variant_id ? index.byId.get(line.variant_id) : null) ?? works(index.byId.get(line.product_id));
}
