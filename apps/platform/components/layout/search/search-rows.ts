import { formatIQD, getBaseOrderId } from "@/lib/utils";
import { orderListTotal } from "@/lib/order-money";
import { formatPhoneGrouped, normalizePhoneForSearch } from "@/lib/order-utils";
import { foldDigits } from "@/lib/order-server-search";
import { productFilterHref } from "@/lib/product-filter-param";
import type { ProductSearchMatch } from "@/lib/repositories/product-repository";
import type { QuickFindEntry } from "@/lib/quick-find";
import type { Order } from "@/types/order";
import { getAvailableStock } from "@/types/product";

export type SearchCategory = "all" | "orders" | "customers" | "products";

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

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

/** Whose order it is. A sale at the till often has no name: it says so instead of a blank. */
export function orderName(order: Pick<Order, "customer_name" | "source" | "is_shop_order">, t: Translate): string {
    return order.customer_name?.trim() || t(order.source === "shop" || order.is_shop_order ? "till.history.walkIn" : "orders.drafts.noName");
}

export function orderResult(order: Order, t: Translate): SearchResult {
    return {
        type: "order",
        id: order.id,
        title: orderName(order, t),
        // A sale at the till may have no phone either.
        subtitle: [`#${getBaseOrderId(order.order_id)}`, formatPhoneGrouped(order.phone)].filter(Boolean).join("  ·  "),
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

/**
 * Where a product found opens: the products list on its name. The list leaves
 * out archived products unless asked, and never shows supplies (they have their
 * own tab, which opens a supply on its page).
 */
export function productHref(product: ProductSearchMatch): string {
    if (product.is_supply) return `/products/${product.id}/edit`;
    const search = `search=${encodeURIComponent(product.name)}`;
    return product.is_archived ? `${productFilterHref({ showArchived: true })}&${search}` : `/products?${search}`;
}

interface Found {
    query: string;
    orders: readonly Order[];
    /** The server was asked for at most this many orders: with that many back, there may be more. */
    ordersLimit: number;
    products: readonly ProductSearchMatch[];
    category: SearchCategory;
    t: Translate;
    limit: number;
}

/** Lines the orders leave to each of the other kinds, when it has something to show. */
const KEPT_LINES = 2;

/**
 * The orders, then their customers, then the products found, `limit` in all.
 * The orders never take every line: one customer with eight orders would hide
 * the customer, and every product, behind them.
 */
export function foundResults({ query, orders, ordersLimit, products, category, t, limit }: Found): SearchResult[] {
    const wants = (kind: SearchCategory) => category === "all" || category === kind;
    const lowerQuery = query.trim().toLowerCase();
    if (!lowerQuery) return [];

    const orderResults = wants("orders") ? orders.map((order) => orderResult(order, t)) : [];

    // Customers (unique by phone), from the matched orders. An order can
    // match on its number alone; its customer is only listed when the name
    // or phone is what matched. A sale with no phone has no customer to open.
    const customers: SearchResult[] = [];
    if (wants("customers")) {
        const phoneQuery = normalizePhoneForSearch(foldDigits(query));
        // With the list cut short, a customer may have more orders than those that came.
        const countKey = orders.length >= ordersLimit ? "search.customerOrdersMore" : "search.customerOrders";
        const byPhone = new Map<string, Order[]>();
        for (const order of orders) {
            if (order.phone?.trim()) byPhone.set(order.phone, [...(byPhone.get(order.phone) ?? []), order]);
        }
        for (const [phone, theirs] of byPhone) {
            const named = theirs.find((o) => (o.customer_name ?? "").toLowerCase().includes(lowerQuery));
            const matchesPhone = phoneQuery.length >= 4 && normalizePhoneForSearch(phone).includes(phoneQuery);
            if (!named && !matchesPhone) continue;
            customers.push({
                type: "customer",
                id: phone,
                title: orderName(named ?? theirs.find((o) => o.customer_name?.trim()) ?? theirs[0], t),
                subtitle: formatPhoneGrouped(phone),
                meta: t(countKey, { count: theirs.length }),
                href: `/customers?search=${phone}`,
                orders: [...theirs].sort((a, b) => b.created_at.localeCompare(a.created_at)),
            });
        }
    }

    const productResults: SearchResult[] = [];
    if (wants("products")) {
        const seen = new Set<string>();
        for (const product of products) {
            const name = product.name.toLowerCase();
            if (seen.has(name)) continue;
            seen.add(name);
            productResults.push({
                type: "product",
                id: product.id,
                title: product.name,
                subtitle: "",
                meta: formatIQD(product.price),
                href: productHref(product),
                product,
            });
        }
    }

    const kept = Math.min(customers.length, KEPT_LINES) + Math.min(productResults.length, KEPT_LINES);
    return [...orderResults.slice(0, Math.max(limit - kept, 0)), ...customers, ...productResults].slice(0, limit);
}
