import { priceForStep, pricePerUnit, productSoldBy, type SoldBy } from "@scheniders/shared";
import type { productRepository } from "@/lib/repositories/product-repository";
import type { Product } from "@/lib/supabase";
import { movesSizes, sameForEverySize } from "@/lib/products/size-price";
import { clearsCompareAt } from "@/lib/utils/bulk-price";

// The products whose cost went up while their price stayed (cost_rises in the
// database), and the price that brings the profit back. Amounts here are the
// ones people read: of one piece, or of one kilo for something sold by weight.

/** A row of cost_rises, in the amounts the database keeps (one step of a product sold by weight). */
export interface CostRise {
    product_id: string;
    old_cost: number;
    new_cost: number;
    price: number;
    /** The store's own price; null = the store charges `price`. */
    website_price: number | null;
    since: string;
}

export interface RiseRow {
    id: string;
    product: Product;
    /** The rise as the database keeps it: what a new price replaces and Undo brings back. */
    rise: CostRise;
    /** Null = by the piece. */
    by: SoldBy | null;
    oldCost: number;
    newCost: number;
    price: number;
    websitePrice: number | null;
    /** The price with the rise added, rounded up to 250. */
    suggested: number;
}

const PRICE_STEP = 250;

/**
 * The rises with the product they belong to; one whose product is not in the
 * list yet waits for it. Sizes with prices or costs of their own have no one
 * price that brings the profit back: they are priced on the product's page.
 */
export function riseRows(rises: readonly CostRise[], products: readonly Product[]): RiseRow[] {
    const byId = new Map(products.map((p) => [p.id, p]));
    return rises.flatMap((rise) => {
        const product = byId.get(rise.product_id);
        if (!product || !sameForEverySize(product, "price") || !sameForEverySize(product, "cost")) return [];
        const by = productSoldBy(product);
        const read = (amount: number) => (by ? pricePerUnit(amount, by.step) : amount);
        const oldCost = read(rise.old_cost);
        const newCost = read(rise.new_cost);
        const price = read(rise.price);
        return [
            {
                id: rise.product_id,
                product,
                rise,
                by,
                oldCost,
                newCost,
                price,
                websitePrice: rise.website_price === null ? null : read(rise.website_price),
                suggested: Math.ceil((price + newCost - oldCost) / PRICE_STEP) * PRICE_STEP,
            },
        ];
    });
}

/** The store's own price goes up by as much as the price does. */
export const raisedWebsitePrice = (row: RiseRow, newPrice: number): number | null =>
    row.websitePrice === null ? null : row.websitePrice + newPrice - row.price;

/** One product's new price, in the amounts the database keeps. */
export interface PriceRaise {
    id: string;
    price: number;
    /** The price this one replaces; the save is refused when someone changed it meanwhile. */
    expectedPrice: number;
    /** Null = the product has no price of its own on the store. */
    websitePrice: number | null;
    clearCompareAt: boolean;
    /** The sizes share the product's price and move with it. */
    withSizes: boolean;
}

export function priceRaise(row: RiseRow, newPrice: number): PriceRaise {
    const { by, product, rise } = row;
    const stored = (amount: number) => (by ? priceForStep(amount, by.step) : amount);
    const website = raisedWebsitePrice(row, newPrice);
    const price = stored(newPrice);
    const websitePrice = website === null ? null : stored(website);
    return {
        id: row.id,
        price,
        // The price the rise was read with, not the list's: the list can be older.
        expectedPrice: rise.price,
        websitePrice,
        clearCompareAt: clearsCompareAt({ ...product, website_price: websitePrice }, price, false),
        withSizes: movesSizes(product),
    };
}

/** What takes a raise back: the prices the product had. */
export function undoRaise({ id, product, rise }: RiseRow, raise: PriceRaise): Parameters<typeof productRepository.restorePrices>[0][number] {
    return {
        id,
        price: rise.price,
        compare_at_price: product.compare_at_price ?? null,
        website_price: rise.website_price,
        currentPrice: raise.price,
        restoreCompareAt: raise.clearCompareAt,
        restoreWebsite: raise.websitePrice !== null,
        withSizes: raise.withSizes,
    };
}
