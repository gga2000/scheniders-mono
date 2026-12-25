import type { Product } from "@/types/product";
import type { SortField } from "@/store/use-product-store";

/** Margin as a share of the price; null when no cost is entered. */
export function productMargin(product: Pick<Product, "price" | "cost">): number | null {
    if (!product.cost || product.cost <= 0 || product.price <= 0) return null;
    return ((product.price - product.cost) / product.price) * 100;
}

/** Products in a chosen order. `reversed` turns the order around. */
export function sortProducts(
    products: readonly Product[],
    { by, reversed = false, locale }: { by: SortField; reversed?: boolean; locale: string },
): Product[] {
    const compare = (a: Product, b: Product): number => {
        switch (by) {
            case "revenue":
                return (b.total_revenue || 0) - (a.total_revenue || 0);
            case "price":
                return b.price - a.price;
            case "stock":
                return b.stock_quantity - a.stock_quantity;
            case "lowStock":
                return a.stock_quantity - b.stock_quantity;
            case "newest":
                return (b.created_at ?? "").localeCompare(a.created_at ?? "");
            case "name":
                return a.name.localeCompare(b.name, locale);
            case "displayOrder":
                return (a.display_order || 0) - (b.display_order || 0);
            case "margin":
                return (productMargin(b) ?? 0) - (productMargin(a) ?? 0);
            case "sales":
                return (b.times_sold || 0) - (a.times_sold || 0);
        }
    };
    const direction = reversed ? -1 : 1;
    return [...products].sort((a, b) => {
        if (by === "margin") {
            // A product with no cost has no margin to compare: last, whichever way round.
            const missing = Number(productMargin(a) === null) - Number(productMargin(b) === null);
            if (missing !== 0) return missing;
        }
        return compare(a, b) * direction;
    });
}
