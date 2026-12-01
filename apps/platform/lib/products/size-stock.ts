import type { Product, ProductVariant } from "@/types/product";

/** Text as written, not by locale: ISO times and ids sort as they read. */
function compareText(a: string | null | undefined, b: string | null | undefined): number {
    if (a === b) return 0;
    return (a ?? "") < (b ?? "") ? -1 : 1;
}

/** What putting sizes in order reads: the product page's ProductVariant and a server row both fit. */
export interface SizeOrderFields {
    id: string;
    display_order?: number | null;
    created_at?: string | null;
}

/**
 * The merchant's order of a product's sizes (or colours), the same on the
 * product page, in the order picker and in the stock count: display_order,
 * then the order they were added in, then id. The product page adds sizes
 * one by one in the order it lists them and leaves display_order at 0, so
 * most sizes tie on it. The database returns a product's sizes in no set
 * order (a stock change can move a row), so without the tiebreak S, M, L
 * could come back as M, L, S.
 */
export function bySizeOrder(a: SizeOrderFields, b: SizeOrderFields): number {
    return (
        (a.display_order ?? 0) - (b.display_order ?? 0) ||
        compareText(a.created_at, b.created_at) ||
        compareText(a.id, b.id)
    );
}

/**
 * The sizes (or colours) a product is sold in: every one not switched off,
 * in the merchant's order (bySizeOrder). Only an explicit `is_enabled: false`
 * takes a size off sale, as on the storefront.
 */
export function sizesOnSale(product: Pick<Product, "variants">): ProductVariant[] {
    return (product.variants ?? []).filter((v) => v.is_enabled !== false).sort(bySizeOrder);
}

/**
 * A product sold in sizes keeps its stock on its sizes: an order reserves and
 * takes the size's units, a return or a count puts them back on the size, and
 * nothing moves the product's own row (Fermi B10). The products screens read
 * the stock, the reserved units and the open-box units of such a product as
 * the sum over its enabled sizes, so a shirt with 12 left in M is never shown
 * as sold out, and its health score counts what is really on the shelf.
 *
 * `stock_by_size` tells a screen not to offer a product-level stock change for
 * it: that would move a number nothing sells from.
 */
export function withSizeStock(product: Product): Product {
    const sizes = sizesOnSale(product);
    if (sizes.length === 0) return product;
    let stock = 0;
    let reserved = 0;
    let openBox = 0;
    for (const size of sizes) {
        stock += size.stock_quantity ?? 0;
        reserved += size.reserved_quantity ?? 0;
        openBox += size.open_box_quantity ?? 0;
    }
    return {
        ...product,
        stock_quantity: stock,
        reserved_quantity: reserved,
        open_box_quantity: openBox,
        stock_by_size: true,
    };
}
