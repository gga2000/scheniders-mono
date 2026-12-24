import { formatIQD, getBaseOrderId } from "@/lib/utils";
import { orderListTotal } from "@/lib/order-money";
import { formatPhoneGrouped, normalizePhoneForSearch } from "@/lib/order-utils";
import { foldDigits } from "@/lib/order-server-search";
import type { ProductSearchMatch } from "@/lib/repositories/product-repository";
import type { QuickFindEntry } from "@/lib/quick-find";
import type { Order } from "@/types/order";
import { getAvailableStock } from "@/types/product";

export type SearchCategory = "all" | "orders" | "customers" | "products";

/** What a found row is about: all of it came with the search, so showing more of it costs no request. */
export type SearchResult = { id: string; title: string; subtitle: string; meta?: string; href: string } & (
    | { type: "order"; order: Order }
    /** `orders`: this customer's orders among the matches, newest first. */
    | { type: "customer"; orders: Order[] }
    | { type: "product"; product: ProductSearchMatch }
);

export type SearchGroup = "recent" | "goTo" | "places" | "orders" | "customers" | "products";

/** One line of the results list, in the order it is shown and walked with the arrows. */
export type SearchRow = {
    key: string;
    group: SearchGroup;
    /** Right whatever the server answers: a place named by what was typed. */
    sure: boolean;
} & ({ entry: QuickFindEntry } | { result: SearchResult });

export const entryRow = (entry: QuickFindEntry, group: SearchGroup, sure: boolean): SearchRow => ({ key: entry.id, group, sure, entry });
export const resultRow = (result: SearchResult): SearchRow => ({ key: `${result.type}-${result.id}`, group: `${result.type}s`, sure: false, result });

export function orderResult(order: Order): SearchResult {
    return {
        type: "order",
        id: order.id,
        title: order.customer_name || `#${getBaseOrderId(order.order_id)}`,
        subtitle: `#${getBaseOrderId(order.order_id)}  ·  ${formatPhoneGrouped(order.phone)}`,
        // What the customer pays, delivery included, as the order card lists it.
        meta: formatIQD(orderListTotal(order)),
        // The orders page honours ?search= and ranks the exact order
        // number first, without touching its date filter.
        href: `/orders?search=${encodeURIComponent(order.order_id)}`,
        order,
    };
}

/** Pieces free to sell, or null when a count would mislead: sold by weight, it is in steps. */
export function stockShown(product: ProductSearchMatch): number | null {
    const { stock_quantity, reserved_quantity = 0, sell_unit } = product;
    return stock_quantity === undefined || sell_unit ? null : getAvailableStock({ stock_quantity, reserved_quantity });
}

interface Found {
    query: string;
    orders: readonly Order[];
    products: readonly ProductSearchMatch[];
    category: SearchCategory;
    t: (key: string, vars?: Record<string, string | number>) => string;
    limit: number;
}

/** The orders, then their customers, then the products found, `limit` in all. */
export function foundResults({ query, orders, products, category, t, limit }: Found): SearchResult[] {
    const wants = (kind: SearchCategory) => category === "all" || category === kind;
    const lowerQuery = query.trim().toLowerCase();
    if (!lowerQuery) return [];
    const results: SearchResult[] = [];

    if (wants("orders")) results.push(...orders.map(orderResult));

    // Customers (unique by phone), from the matched orders. An order can
    // match on its number alone; its customer is only listed when the name
    // or phone is what matched.
    if (wants("customers")) {
        const phoneQuery = normalizePhoneForSearch(foldDigits(query));
        const byPhone = new Map<string, Order[]>();
        for (const order of orders) byPhone.set(order.phone, [...(byPhone.get(order.phone) ?? []), order]);
        for (const [phone, theirs] of byPhone) {
            const named = theirs.find((o) => (o.customer_name ?? "").toLowerCase().includes(lowerQuery));
            const matchesPhone = phoneQuery.length >= 4 && normalizePhoneForSearch(phone).includes(phoneQuery);
            if (!named && !matchesPhone) continue;
            results.push({
                type: "customer",
                id: phone,
                title: (named ?? theirs[0]).customer_name,
                subtitle: formatPhoneGrouped(phone),
                meta: t("search.customerOrders", { count: theirs.length }),
                href: `/customers?search=${phone}`,
                orders: [...theirs].sort((a, b) => b.created_at.localeCompare(a.created_at)),
            });
        }
    }

    if (wants("products")) {
        const seen = new Set<string>();
        for (const product of products) {
            const name = product.name.toLowerCase();
            if (seen.has(name)) continue;
            seen.add(name);
            results.push({
                type: "product",
                id: product.id,
                title: product.name,
                subtitle: "",
                meta: formatIQD(product.price),
                href: `/products?search=${encodeURIComponent(product.name)}`,
                product,
            });
        }
    }

    return results.slice(0, limit);
}
