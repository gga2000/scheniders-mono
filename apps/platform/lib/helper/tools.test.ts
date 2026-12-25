import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "@/lib/mcp/__fixtures__/fake-db";
import type { McpCaller } from "@/lib/mcp/caller";
import { PERMISSIONS } from "@/lib/permissions";
import { PhoneMarks } from "./phones";
import type { HelperCard } from "./protocol";

vi.mock("@/lib/env", async (original) => {
    const real = await original<typeof import("@/lib/env")>();
    return { ...real, env: { ...real.env, SUPABASE_SERVICE_ROLE_KEY: "test-service-key" } };
});

const held = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/auth/member-has-permission", () => ({ memberHasPermission: async (member: { role: string }, permission: string) => member.role === "admin" || held.has(permission) }));

import { findOrders, howTo, shopNumbers, stock, waitingNow } from "./tools-read";
import { proposePrice, proposeStock } from "./tools-propose";
import type { HelperTool } from "./tool";
import { HELPER_TOPICS } from "./topics";

const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const order = (n: number, over: Record<string, unknown> = {}) => ({
    id: id(n), order_id: `4261220${n}`, tenant_id: "a", status: "delivered", price: 10_000, city: "بغداد", items: [], customer_name: "احمد", rejection_reason: null,
    is_return: false, is_test: false, is_archived: false, take_kind: null, deleted_at: null, created_at: "2026-12-10T08:00:00Z", updated_at: "2026-12-01T00:00:00Z", ...over,
});
const product = (n: number, name: string, over: Record<string, unknown> = {}) => ({
    id: id(n), tenant_id: "a", name, sku: null, price: 30_000, website_price: null, compare_at_price: null, stock_quantity: 20, reserved_quantity: 0,
    low_stock_threshold: 5, is_archived: false, is_visible: true, sell_unit: null, unit_step: null, product_variants: [], ...over,
});
const size = (n: number, productId: string, name: string, over: Record<string, unknown> = {}) => ({
    id: id(n), tenant_id: "a", product_id: productId, name, sku: null, price: null, compare_at_price: null, stock_quantity: 10, reserved_quantity: 0,
    low_stock_threshold: 5, is_enabled: true, ...over,
});

let tables: Record<string, Record<string, unknown>[]>;
let cards: HelperCard[];
const nothing = vi.fn();
async function use(tool: HelperTool, input: Record<string, unknown>, role = "admin") {
    const { db } = fakeDb(tables, { search_orders_v2: () => tables.orders });
    // A set-returning function's columns are chosen after it, unlike in the shared stand-in.
    const search = { select: () => Promise.resolve({ data: tables.orders, error: null }) };
    db.rpc = (() => search) as unknown as typeof db.rpc;
    const caller = { userId: "u", tenantId: "a", role, db } as unknown as McpCaller;
    return tool.run({ caller, phones: new PhoneMarks(), playApp: false, card: (card) => cards.push(card), nothing }, input);
}
beforeEach(() => {
    held.clear();
    nothing.mockClear();
    cards = [];
    tables = { orders: [], products: [], product_variants: [], order_status_history: [], after_sale_items: [] };
});

describe("the shop's numbers", () => {
    it("leaves out what the app's own pages leave out", async () => {
        tables.orders = [order(1), order(2, { is_archived: true }), order(3, { take_kind: "gift" }), order(4, { is_test: true }), order(5, { is_return: true }), order(6, { tenant_id: "b" })];
        const says = await use(shopNumbers, { from: "2026-12-01", to: "2026-12-20" });
        expect(says).toContain("1 orders made; of these 1 delivered");
        // Finances counts an archived sale; an order that is hidden from the list still brought its money.
        expect(says).toContain("sales money: 20,000 IQD from 2 orders that were delivered in these days");
        expect(cards[0]).toMatchObject({ now: { orders: 1, revenue: 20_000 } });
    });
});

describe("stock", () => {
    it("finds a name however it is written, and offers the names when it finds none", async () => {
        tables.products = [product(1, "عطر أحمر"), product(2, "Envoy")];
        expect(await use(stock, { search: "احمر" })).toContain("عطر أحمر: 20 available");
        expect(await use(stock, { search: "العطر الاحمر" })).toContain("عطر أحمر: 20 available");
        expect(nothing).not.toHaveBeenCalled();
        expect(await use(stock, { search: "انفوي" })).toBe('No product matches "انفوي". The shop\'s products: عطر أحمر | Envoy');
        expect(nothing).toHaveBeenCalledTimes(1);
    });

    it("says what the website charges for a product without sizes, and for a size that follows it", async () => {
        tables.products = [
            product(1, "Envoy", { website_price: 29_000 }),
            product(2, "Fusion", { website_price: 25_000, product_variants: [size(3, id(2), "50ml"), size(4, id(2), "100ml", { price: 40_000 })] }),
        ];
        expect(await use(stock, { search: "envoy" })).toContain("price 30,000 IQD, website charges 29,000 IQD");
        const fusion = await use(stock, { search: "fusion" });
        expect(fusion).toContain("50ml: 10 available (10 on the shelf, 0 held by confirmed orders), price 30,000 IQD, website charges 25,000 IQD");
        expect(fusion).toMatch(/100ml: .*price 40,000 IQD$/m);
    });

    it("reads weight in the shop's unit, not in steps", async () => {
        tables.products = [product(1, "لوز", { sell_unit: "kg", unit_step: 0.25, stock_quantity: 10, price: 5_000 })];
        expect(await use(stock, {})).toContain("2.5 kg available (2.5 kg on the shelf, 0 kg held by confirmed orders), price 5,000 IQD per 250 g");
        expect(cards[0]).toMatchObject({ rows: [{ available: 10, soldBy: { unit: "kg", step: 0.25 } }] });
    });
});

describe("what waits", () => {
    it("counts low products, not low sizes, and reads 400 parcels out in small requests", async () => {
        tables.products = [product(1, "Envoy", { stock_quantity: 4, product_variants: [size(3, id(1), "S", { stock_quantity: 2 }), size(4, id(1), "M", { stock_quantity: 2 })] })];
        tables.orders = [
            ...Array.from({ length: 400 }, (_, i) => order(1, { id: `out-${i}`, status: "in_transit" })),
            order(2, { status: "confirmed" }),
            order(3, { status: "return_pending" }),
        ];
        const says = await use(waitingNow, {});
        expect(says).toContain("Products running low: 1");
        expect(says).toContain("Confirmed, not sent yet: 2");
        expect(says).toMatch(/days or more: 400/);
    });

    it("leaves out the returns desk for someone who may not open it", async () => {
        expect(await use(waitingNow, {}, "employee")).toContain("Pieces that must come back");
        expect(await use(waitingNow, {}, "viewer")).not.toContain("Pieces that must come back");
        const [staff, viewer] = cards.map((c) => (c.kind === "waiting" ? c.rows.map((r) => r.what) : []));
        expect(staff).toEqual(["confirm", "send", "late", "returns", "stock"]);
        expect(viewer).toEqual(["confirm", "send", "late", "stock"]);
    });
});

describe("how to do something", () => {
    const expense = { topic: "expense" };

    it("shows the steps and the page to someone who may open it", async () => {
        expect(await use(howTo, expense)).toContain("إضافة مصروف");
        expect(cards).toMatchObject([{ kind: "page", href: "/finances?tab=expenses" }]);
        expect(await use(howTo, { topic: "print_labels" }, "employee")).toContain("مكتب الشحن");
        expect(cards[1]).toMatchObject({ kind: "page", href: "/printing" });
    });

    it("sends nobody to a page that turns them away", async () => {
        const says = await use(howTo, expense, "employee");
        expect(says).toContain("an admin does it");
        expect(says).not.toContain("إضافة مصروف");
        expect(cards).toEqual([]);
    });

    it("tells nobody to press a button they don't have", async () => {
        // Every member opens Products; changing many prices at once takes a right an employee does not start with.
        expect(await use(howTo, { topic: "bulk_price" }, "employee")).toContain("an admin does it");
        expect(cards).toEqual([]);
        held.add(PERMISSIONS.MANAGE_PRODUCTS);
        expect(await use(howTo, { topic: "bulk_price" }, "employee")).toContain("تعديل السعر");
        expect(cards).toHaveLength(1);
    });

    it("counts a right given to one person, not only the role", async () => {
        held.add(PERMISSIONS.VIEW_FINANCIALS);
        held.add(PERMISSIONS.EDIT_FINANCIALS);
        expect(await use(howTo, expense, "employee")).toContain("إضافة مصروف");
        expect(cards).toHaveLength(1);
    });

    it("knows where a page or a setting is by the names on the screen, and makes up no steps", async () => {
        const says = await use(howTo, { topic: "setting:store-name" });
        expect(says).toContain("الإعدادات › معلومات المتجر › اسم المتجر");
        expect(says).toContain("Only the place is known");
        expect(cards).toMatchObject([{ title: { en: "Settings › Store info › Business name" }, href: "/settings?section=business&focus=store-name" }]);
        expect(await use(howTo, { topic: "/finances?tab=salaries" }, "employee")).toContain("an admin does it");
        expect(cards).toHaveLength(1);
    });

    it("offers only topics it has, each once and named in both languages", () => {
        const ids = HELPER_TOPICS.map((topic) => topic.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const { id: topic, title, href } of HELPER_TOPICS) {
            expect(howTo.input.safeParse({ topic }).success).toBe(true);
            expect(title.ar, topic).toMatch(/[\u0600-\u06ff]/);
            expect(title.en, topic).toMatch(/[a-z]/i);
            expect(`${title.ar}${title.en}`, topic).not.toMatch(/undefined/);
            expect(href.startsWith("/"), topic).toBe(true);
        }
        expect(howTo.input.safeParse({ topic: "شلون أغيّر سعر التوصيل" }).success).toBe(false);
    });
});

describe("finding orders", () => {
    it("says «at least» when the search stopped counting, and leaves test orders out", async () => {
        tables.orders = Array.from({ length: 200 }, (_, i) => order(1, { id: `o${i}`, is_test: i === 0 }));
        expect(await use(findOrders, { query: "احمد" })).toContain("At least 199 order(s)");
        expect(cards[0]).toMatchObject({ total: 199, atLeast: true });
        expect(nothing).not.toHaveBeenCalled();
    });

    it("says so when no order matches", async () => {
        expect(await use(findOrders, { query: "حيدر" })).toBe("No orders match.");
        expect(nothing).toHaveBeenCalledTimes(1);
        expect(cards).toEqual([]);
    });

    it("keeps to the city asked for", async () => {
        tables.orders = [order(1), order(2, { city: "البصرة" })];
        expect(await use(findOrders, { query: "احمد", city: "البصره" })).toContain("1 order(s)");
    });
});

describe("change cards", () => {
    it("asks which size when every size has its own price", async () => {
        tables.products = [product(1, "Fusion")];
        tables.product_variants = [size(3, id(1), "50ml", { price: 20_000 }), size(4, id(1), "100ml", { price: 40_000 })];
        await expect(use(proposePrice, { product: "Fusion", price: 25_000 })).rejects.toThrow(/Ask which size: 50ml 20,000 IQD, 100ml 40,000 IQD/);
        expect(cards).toEqual([]);
    });

    it("says which sizes keep their own price", async () => {
        tables.products = [product(1, "Fusion")];
        tables.product_variants = [size(3, id(1), "50ml"), size(4, id(1), "100ml", { price: 40_000 })];
        expect(await use(proposePrice, { product: "Fusion", price: 25_000 })).toContain("keep their own price; say so: 100ml");
        expect(cards[0]).toMatchObject({ change: { ownSizes: 1, website: null } });
    });

    it("shows the website price moving when a size stops following the product", async () => {
        tables.products = [product(1, "Fusion", { website_price: 27_000 })];
        tables.product_variants = [size(3, id(1), "50ml")];
        expect(await use(proposePrice, { product: "Fusion", variant: "50ml", price: 25_000 })).toContain("charges 27,000 IQD now and will charge 25,000 IQD");
        expect(cards[0]).toMatchObject({ change: { followedProduct: true, website: { from: 27_000, to: 25_000 } } });
        await use(proposePrice, { product: "Fusion", price: 25_000 });
        expect(cards[1]).toMatchObject({ change: { website: { from: 27_000, to: 27_000 } } });
    });

    it("tells shelf pieces from pieces left to sell", async () => {
        tables.products = [product(1, "Envoy", { reserved_quantity: 3 })];
        expect(await use(proposeStock, { product: "Envoy", mode: "set", amount: 10 })).toContain("confirmed orders hold 3 of them, so 7 will be left to sell");
        expect(cards[0]).toMatchObject({ change: { from: 20, to: 10, held: 3 } });
    });
});
