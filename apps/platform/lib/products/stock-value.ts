import type { Product } from "@/types/product";

export type ShelfProduct = Pick<Product, "product_type" | "is_archived" | "cost" | "price" | "stock_quantity" | "variants">;

interface ShelfLine {
    /** Never below zero: a count that went negative is no stock, not negative stock. */
    pieces: number;
    /** Null when no cost is entered (0 means "not entered yet"). */
    cost: number | null;
    price: number;
}

const entered = (cost: number | null | undefined): number | null => (typeof cost === "number" && cost > 0 ? cost : null);

/**
 * What a product has on the shelf, by the Finances stock card's rule
 * (finance_summary_core's shelf): archived and non-physical products are not on
 * it, a product with variants keeps its pieces on the variants, and a variant
 * without its own cost uses the product's.
 */
export function shelfLines(product: ShelfProduct): ShelfLine[] {
    if (product.is_archived || product.product_type !== "physical") return [];
    const variants = product.variants ?? [];
    if (variants.length === 0) {
        return [{ pieces: Math.max(product.stock_quantity ?? 0, 0), cost: entered(product.cost), price: product.price }];
    }
    return variants.map((v) => ({
        pieces: Math.max(v.stock_quantity ?? 0, 0),
        cost: entered(v.cost) ?? entered(product.cost),
        price: v.price ?? product.price,
    }));
}

/** The shelf's worth: at cost (the figure Finances shows) and at the selling price. */
export function stockValue(products: readonly ShelfProduct[]): { cost: number; retail: number } {
    let cost = 0;
    let retail = 0;
    for (const line of products.flatMap(shelfLines)) {
        cost += line.pieces * (line.cost ?? 0);
        retail += line.pieces * line.price;
    }
    return { cost, retail };
}
