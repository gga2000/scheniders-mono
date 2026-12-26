import type { QueryClient } from "@tanstack/react-query";
import { getImageProps } from "next/image";
import { isOptimizableImage } from "@scheniders/ui/optimizable-image";
import { text } from "@/lib/boot/arabic";
import { FIRST_PRODUCTS } from "@/lib/boot/first-text";
import { countFiller, applyFillerVisibility } from "@/lib/product-filler";
import { GRID_PHOTO } from "@/lib/products/grid-photo";
import { categoryListKey, productListKey, productSalesKey, salesByProduct, withSales, type ProductSalesRow } from "@/lib/products/list-read";
import { sortProducts } from "@/lib/products/sort-products";
import { STOCK_ALERT_COUNT_KEY, stockAlertGroups } from "@/lib/products/stock-alert";
import { stockLabelKey } from "@/lib/products/stock-label";
import { productCountText, unitPriceText } from "@/lib/products/unit-text";
import { formatCount } from "@/lib/utils";
import { formatStockCount, getAvailableStock, getStockStatus, type Category, type Product, type StockStatus } from "@/types/product";

/** What stands above the products as ready text (components/products/products-page-skeleton.tsx). `look` names the strips the page will show. */
export interface FirstProductsHead {
    look: string;
    total: string;
    sold: string;
    critical: string;
    warning: string;
    info: string;
    filler: string;
}

/** One product as ready text; `look` is its stock's state, in one word a class name can hold. */
export interface FirstProduct {
    look: string;
    name: string;
    price: string;
    category: string;
    stock: string;
    /** The photo's `srcset`, the same the card asks for, so the picture is downloaded once. */
    photo: string;
}

export type FirstProducts = [FirstProductsHead, ...FirstProduct[]];

const STOCK_LOOK = { in_stock: "in", low_stock: "low", out_of_stock: "out" } as const satisfies Record<StockStatus, string>;

/** The `srcset` next/image makes for a photo that fills its box; nothing for one that is shown as it is. */
export function photoSet(product: Product, asked: { sizes: string; quality: number }): string {
    if (!product.image_url || !isOptimizableImage(product.image_url)) return "";
    return getImageProps({ src: product.image_url, alt: "", fill: true, ...asked }).props.srcSet ?? "";
}

function productText(product: Product, categories: ReadonlyMap<string, string>): FirstProduct {
    const available = getAvailableStock(product);
    const status = getStockStatus(product);
    return {
        look: STOCK_LOOK[status],
        name: product.name,
        price: unitPriceText(product.price, { unit: product.sell_unit, unit_step: product.unit_step }, text),
        category: (product.category_id && categories.get(product.category_id)) || text("products.category.uncategorized"),
        stock: `${text(stockLabelKey(status, available))} (${productCountText(product, available, "ar") ?? formatStockCount(available)})`,
        photo: photoSet(product, GRID_PHOTO),
    };
}

/**
 * The top of the Products page, picked, sorted and worded by the functions the
 * page uses, for the view it opens on by default (best sellers first). Empty
 * unless every read it is made of is in: sales decide the order.
 */
export function firstProducts(cache: QueryClient, tenantId: string): FirstProducts | [] {
    const rows = cache.getQueryData<Product[]>(productListKey(tenantId));
    const sold = cache.getQueryData<ProductSalesRow[]>(productSalesKey(tenantId));
    const categories = cache.getQueryData<Category[]>(categoryListKey({}, tenantId));
    if (!rows?.length || !sold || !categories) return [];
    const products = withSales(rows, salesByProduct(sold), true);
    const active = products.filter((p) => !p.is_archived && !p.is_supply);
    const listed = sortProducts(applyFillerVisibility(active, { showFiller: false, searching: false }), { by: "sales", locale: "ar" });
    const alert = Object.fromEntries(stockAlertGroups(products).map((g) => [g.severity, text(STOCK_ALERT_COUNT_KEY[g.severity], { count: g.products.length })]));
    const filler = countFiller(products);
    const names = new Map(categories.map((c) => [c.id, c.name]));
    return [
        {
            look: [Object.keys(alert).length > 0 && "alert", filler > 0 && "filler"].filter(Boolean).join(" "),
            total: formatCount(active.length),
            sold: formatCount(active.reduce((sum, p) => sum + p.times_sold, 0)),
            critical: alert.critical ?? "",
            warning: alert.warning ?? "",
            info: alert.info ?? "",
            filler: filler > 0 ? `${text("products.filler.group")} (${filler})` : "",
        },
        ...listed.slice(0, FIRST_PRODUCTS).map((product) => productText(product, names)),
    ];
}
