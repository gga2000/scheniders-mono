/** The little the products list has to say for an order line to find its photo. */
export interface ProductPhoto {
    id: string;
    name: string;
    image_url: string | null;
}

export interface PhotoLine {
    product_id?: string | null;
    name?: string | null;
    image_url?: string | null;
}

export interface PhotoIndex {
    byId: ReadonlyMap<string, string>;
    byName: ReadonlyMap<string, string>;
}

const nameKey = (name: string | null | undefined) => (name ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** A name two products share says nothing about which photo is right, so it is left out. */
export function buildPhotoIndex(products: readonly ProductPhoto[]): PhotoIndex {
    const byId = new Map<string, string>();
    const byName = new Map<string, string>();
    const seen = new Set<string>();
    for (const { id, name, image_url } of products) {
        if (image_url) byId.set(id, image_url);
        const key = nameKey(name);
        if (!key) continue;
        if (seen.has(key)) byName.delete(key);
        else if (image_url) byName.set(key, image_url);
        seen.add(key);
    }
    return { byId, byName };
}

/**
 * The photo of an order line: the one saved with the order, or the product's own
 * when the order kept none or its link is dead. A line that names its product is
 * matched by that product only; older lines without one go by their exact name.
 */
export function linePhoto(line: PhotoLine, index: PhotoIndex | undefined, failed: ReadonlySet<string>): string | null {
    const works = (url: string | null | undefined) => (url && !failed.has(url) ? url : null);
    return works(line.image_url) ?? works(line.product_id ? index?.byId.get(line.product_id) : index?.byName.get(nameKey(line.name)));
}
