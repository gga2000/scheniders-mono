import type { Product } from "@/types/product";

type SizedProduct = Pick<Product, "price" | "cost" | "variants">;

/**
 * Sizes (or colours) keep a price and a cost of their own: the size's price is
 * what the customer pays, its cost is what the money counts, and a size
 * without one follows the product. While every size stands at the product's
 * number, it is one number for all of them and a change made from a list moves
 * them together (set_product_prices with_sizes, save_product_sheet). Sizes
 * that differ are changed one by one on the product's page.
 */
export function sameForEverySize(product: SizedProduct, field: "price" | "cost"): boolean {
    const own = product[field] || 0;
    return (product.variants ?? []).every((size) => !size[field] || size[field] === own);
}

/** Whether a new price has to be written on the sizes too. */
export const movesSizes = (product: SizedProduct): boolean => (product.variants?.length ?? 0) > 0 && sameForEverySize(product, "price");
