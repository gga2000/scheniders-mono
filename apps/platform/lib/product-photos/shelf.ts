import { normalizeArabic, searchTokens } from "@scheniders/shared";
import { z } from "zod";

/**
 * The shelf walk («جولة على الرف»): which products still need a photo, and
 * which product a scanned barcode names. Pure rules, kept apart from the camera.
 */

const nullableText = z.string().nullable();

export const shelfRow = z.object({
    id: z.string(),
    name: z.string(),
    short_name: nullableText,
    sku: nullableText,
    barcode: nullableText,
    image_url: nullableText,
    gallery_urls: z.unknown(),
    price: z.number(),
    box_slots: z.number().nullable(),
    product_images: z.array(z.object({ count: z.number() })),
    product_variants: z.array(z.object({ name: z.string(), sku: nullableText, barcode: nullableText })),
});

export type ShelfRow = z.infer<typeof shelfRow>;

export interface ShelfProduct {
    id: string;
    name: string;
    imageUrl: string | null;
    barcode: string | null;
    /** Its sizes' barcodes: any of them opens the product. */
    sizeBarcodes: readonly string[];
    hasSizes: boolean;
    /** A box the shopper fills. */
    isBox: boolean;
    price: number;
    /** Photos it already has in the store: the main one and the strip beside it. */
    photos: number;
    searchText: string;
}

export function toShelfProduct(row: ShelfRow): ShelfProduct {
    const main = row.image_url?.trim() || null;
    const imported = Array.isArray(row.gallery_urls)
        ? row.gallery_urls.filter((url) => typeof url === "string" && url.trim() !== "" && url !== main).length
        : 0;
    const words = [row.name, row.short_name, row.sku, row.barcode, ...row.product_variants.flatMap((v) => [v.name, v.sku, v.barcode])];
    return {
        id: row.id,
        name: row.name,
        imageUrl: main,
        barcode: row.barcode?.trim() || null,
        sizeBarcodes: row.product_variants.flatMap((v) => (v.barcode?.trim() ? [v.barcode.trim()] : [])),
        hasSizes: row.product_variants.length > 0,
        isBox: (row.box_slots ?? 0) > 0,
        price: row.price,
        photos: (main ? 1 : 0) + imported + (row.product_images[0]?.count ?? 0),
        searchText: normalizeArabic(words.filter(Boolean).join(" ")),
    };
}

/**
 * One code, however the reader spells it: a 12-digit UPC-A is the same bars as
 * the 13-digit EAN that starts with 0, and phones report either.
 */
export function codeKey(code: string): string {
    const text = code.trim();
    return /^0\d{12}$/.test(text) ? text.slice(1) : text.toLowerCase();
}

export function productForCode(products: readonly ShelfProduct[], code: string): ShelfProduct | null {
    const key = codeKey(code);
    if (!key) return null;
    return (
        products.find((p) => p.barcode !== null && codeKey(p.barcode) === key) ??
        products.find((p) => p.sizeBarcodes.some((barcode) => codeKey(barcode) === key)) ??
        null
    );
}

/**
 * Whether a new code can be kept on this product. One that has a code keeps
 * it, and a product sold in sizes has one code per size, which a scan alone
 * cannot place.
 */
export function canTakeCode(product: ShelfProduct): boolean {
    return product.barcode === null && !product.hasSizes;
}

/** Whether a product is one of those searched for. */
export function shelfMatcher(query: string): (product: ShelfProduct) => boolean {
    const tokens = searchTokens(query);
    return ({ searchText }) => tokens.every((token) => searchText.includes(token));
}

/** The products a search keeps, those without a photo first. The order inside each part stays as given. */
export function searchShelf(products: readonly ShelfProduct[], query: string): ShelfProduct[] {
    const matches = shelfMatcher(query);
    const kept = products.filter(matches);
    return [...kept.filter((p) => p.photos === 0), ...kept.filter((p) => p.photos > 0)];
}
