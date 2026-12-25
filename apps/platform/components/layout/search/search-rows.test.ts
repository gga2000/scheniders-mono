import { describe, expect, it } from "vitest";
import { EMPTY_ADVANCED_FILTERS } from "@/components/products/advanced-filters";
import { parseFilterParam } from "@/lib/product-filter-param";
import type { ProductSearchMatch } from "@/lib/repositories/product-repository";
import type { Order } from "@/types/order";
import { foundResults, orderResult, productHref, type SearchCategory } from "./search-rows";

const t = (key: string, vars?: Record<string, string | number>) => (vars?.count !== undefined ? `${key}:${vars.count}` : key);

const order = (n: number, over: Partial<Order> = {}) =>
    ({
        id: `o${n}`, order_id: `LF-${n}`, phone: "07701112222", customer_name: "Ahmed Ali", price: 25000, status: "delivered",
        created_at: `2026-10-${String(n).padStart(2, "0")}T10:00:00Z`, items: [], ...over,
    }) as unknown as Order;
const product = (n: number, over: Partial<ProductSearchMatch> = {}): ProductSearchMatch => ({ id: `p${n}`, name: `Ahmed Oud ${n}`, price: 15000, ...over });
const orders = (count: number) => Array.from({ length: count }, (_, i) => order(i + 1));

const find = (over: { query?: string; orders?: Order[]; ordersLimit?: number; products?: ProductSearchMatch[]; category?: SearchCategory }) =>
    foundResults({ query: "ahmed", orders: [], ordersLimit: 8, products: [], category: "all", t, limit: 8, ...over });
const kinds = (results: ReturnType<typeof find>) => results.map((r) => r.type);

describe("the lines each kind gets", () => {
    it("leaves room for the customer and the products behind one customer's many orders", () => {
        const found = find({ orders: orders(8), products: [product(1), product(2), product(3)] });
        expect(kinds(found)).toEqual(["order", "order", "order", "order", "order", "customer", "product", "product"]);
    });

    it("gives the orders every line nobody else needs", () => {
        expect(kinds(find({ query: "LF", orders: orders(8) }))).toEqual(Array(8).fill("order"));
        expect(kinds(find({ orders: orders(2), products: [product(1), product(2), product(3), product(4)] })))
            .toEqual(["order", "order", "customer", "product", "product", "product", "product"]);
    });

    it("says a customer may have more orders when the list came back full", () => {
        const count = (found: ReturnType<typeof find>) => found.find((r) => r.type === "customer")?.meta;
        expect(count(find({ orders: orders(3) }))).toBe("search.customerOrders:3");
        expect(count(find({ orders: orders(8) }))).toBe("search.customerOrdersMore:8");
    });
});

describe("a sale at the till, with no name and no phone", () => {
    const sale = order(5, { customer_name: "", phone: "", source: "shop" });

    it("says it was a walk-in, and shows the number alone instead of an empty phone", () => {
        expect(orderResult(sale, t)).toMatchObject({ title: "till.history.walkIn", subtitle: "#LF-5" });
        expect(orderResult(order(6, { customer_name: "" }), t).title).toBe("orders.drafts.noName");
    });

    it("is nobody's page: it makes no customer row", () => {
        // An empty name is part of every search, so it used to match as a customer.
        expect(kinds(find({ query: "LF-5", orders: [sale] }))).toEqual(["order"]);
        expect(find({ query: "shop", orders: [sale, order(6, { customer_name: "", source: "shop" })], category: "customers" })).toEqual([]);
    });
});

describe("where a product opens", () => {
    const params = (href: string) => new URL(href, "https://x.test").searchParams;

    it("is the products list on its name", () => {
        expect(params(productHref(product(1, { name: "عطر 50% & عود" }))).get("search")).toBe("عطر 50% & عود");
    });

    it("lists an archived product too, and opens a supply on its own page: the list never shows one", () => {
        const archived = params(productHref(product(1, { is_archived: true })));
        expect(archived.get("search")).toBe("Ahmed Oud 1");
        expect(parseFilterParam(archived.get("filters") ?? "")).toEqual({ ...EMPTY_ADVANCED_FILTERS, showArchived: true });
        expect(productHref(product(2, { is_supply: true }))).toBe("/products/p2/edit");
    });
});
