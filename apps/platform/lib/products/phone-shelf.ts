import { applyFillerVisibility } from "@/lib/product-filler";
import { GRID_PHOTO } from "@/lib/products/grid-photo";
import { productCountText, unitPriceText } from "@/lib/products/unit-text";
import { formatStockCount, getAvailableStock, getStockStatus, type Product, type StockStatus } from "@/types/product";

// What the phone's Products tab lists and says, for the page and for its first
// text (lib/boot/first-phone.ts).

export type ShelfFilter = "all" | "low_stock" | "out_of_stock";
export const SHELF_FILTERS: readonly { id: ShelfFilter; labelKey: string }[] = [
    { id: "all", labelKey: "phone.products.all" },
    { id: "low_stock", labelKey: "phone.products.low" },
    { id: "out_of_stock", labelKey: "phone.products.out" },
];

/** How a row asks for its photo; its outline asks the same way, so the picture is downloaded once. */
export const SHELF_PHOTO = { sizes: "64px", quality: GRID_PHOTO.quality } as const;

const onFilter = (product: Product, filter: ShelfFilter) => filter === "all" || getStockStatus(product) === filter;

/**
 * The products on the shelf and how many each filter shows. Packing supplies
 * are not on it. Extra products (lib/product-filler.ts) come after the others,
 * in a group of their own; a search looks through them too.
 */
export function phoneShelf(products: readonly Product[], { query, filter }: { query: string; filter: ShelfFilter }) {
    const needle = query.trim().toLowerCase();
    const searching = needle !== "";
    const active = products.filter((product) => !product.is_archived && !product.is_supply);
    const shelf = applyFillerVisibility(active, { showFiller: false, searching });
    const count = (id: ShelfFilter) => shelf.filter((product) => onFilter(product, id)).length;
    const counts: Record<ShelfFilter, number> = { all: shelf.length, low_stock: count("low_stock"), out_of_stock: count("out_of_stock") };
    const shown = shelf.filter((product) => onFilter(product, filter)
        && (!searching || product.name.toLowerCase().includes(needle) || (product.sku ?? "").toLowerCase().includes(needle)));
    const extra = searching ? [] : active.filter((product) => product.is_filler && onFilter(product, filter));
    return { counts, shown, extra };
}

const STOCK_LOOK: Record<StockStatus, { labelKey: string; colour: string }> = {
    in_stock: { labelKey: "phone.products.inStock", colour: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200" },
    low_stock: { labelKey: "phone.products.low", colour: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200" },
    out_of_stock: { labelKey: "phone.products.out", colour: "bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-200" },
};

/** What a row says of its product: the price, and on the stock's tile what is left, in words and colour. */
export function shelfRow(product: Product, t: (key: string) => string, language: "ar" | "en") {
    const available = getAvailableStock(product);
    const { labelKey, colour } = STOCK_LOOK[getStockStatus(product)];
    return {
        price: unitPriceText(product.price, { unit: product.sell_unit, unit_step: product.unit_step }, t),
        stock: productCountText(product, available, language) ?? formatStockCount(available),
        stockLabel: t(labelKey),
        stockColour: colour,
    };
}

/** Whether the count can be fixed from the list: a product sold in sizes or by weight has its stock on its own page. */
export const stockFixedHere = (product: Product): boolean => !product.stock_by_size && !product.sell_unit;
