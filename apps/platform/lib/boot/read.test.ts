import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readBoot } from "./read";
import { BootPayloadSchema, BootRequestSchema } from "./schema";
import { FINANCIAL_MASK, formatIQD } from "@/lib/utils";
import { hashKey } from "@tanstack/react-query";
import { CUSTOMERS_PAGE_LIMIT, OPENING_CUSTOMER_FILTERS, customersListKey, customerStatsKey } from "@/lib/customers/list-read";
import { storeOverviewKey } from "@/lib/analytics/store-overview";
import { dashboardMetricsKey } from "@/lib/analytics/dashboard-metrics-read";
import { monthGoalKey } from "@/lib/goals/month-goal";
import { shopDayKey } from "@/lib/goals/shop-day";
import { shopRoadKey } from "@/lib/goals/shop-road";
import { ordersAggregatesKey, ordersAggregatesParams } from "@/lib/orders/aggregates-read";
import { ordersPerDayKey } from "@/lib/orders/per-day-read";
import { STUCK_ORDERS_HREF } from "@/lib/orders/stuck-in-transit";
import { inTransitKey } from "@/lib/orders/stuck-in-transit-read";
import { SHELF_PHOTO } from "@/lib/products/phone-shelf";
import { phoneWeek } from "./first-phone";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { ProductThumb } from "@/components/products/product-thumb";
import { GRID_PHOTO } from "@/lib/products/grid-photo";
import { FIRST_LOAD_PRODUCTS, categoryListKey, productListKey, productSalesKey } from "@/lib/products/list-read";
import { financeSummaryKey } from "@/lib/finance/summary-read";
import { openingSummaryDays } from "@/lib/finance/period";
import { livePayloadShape } from "@/lib/analytics/__fixtures__/dashboard-metrics";
import { financeSummaryFixture } from "@/lib/finance/__fixtures__/finance-summary";

/**
 * The first-load read answers with who the user is in the shop their profile
 * has open, and the page's first figures under the exact keys the page's hooks
 * read, all read as the user. Nothing in the request can name another shop.
 */

const USER = "u-1";
const SHOP = "t-own";

type Row = Record<string, unknown>;
interface Fake {
    profile: Row | null;
    profileError?: { code: string; message: string };
    memberRole: string | null;
    rpcFails?: Set<string>;
    /** What get_shop_day answers. */
    shopDay?: Row;
    /** The shop's goal for the month; unset: none. */
    monthGoal?: Row;
    /** How many orders the shop has ever had; unset: 40. */
    everOrders?: number;
    /** The shop's catalogue; unset: empty. */
    products?: Row[];
    /** The shop's own row; unset: not found. */
    shop?: Row;
    /** Orders by Baghdad day; unset: two of them. */
    perDay?: Record<string, number>;
    /** The shop's parcels on the road; unset: none. */
    onTheRoad?: Row[];
    /** The billing lock's answer; unset: that read fails. */
    locked?: boolean;
    calls: Array<{ kind: "from" | "rpc"; name: string; args: Record<string, unknown> }>;
}

function fakeClient(f: Fake): SupabaseClient {
    function from(table: string) {
        const filters: Record<string, unknown> = {};
        const chain: Record<string, unknown> = {};
        for (const op of ["select", "is", "in", "gt", "order", "limit", "neq", "range"]) chain[op] = () => chain;
        chain.eq = (column: string, value: unknown) => {
            filters[column] = value;
            return chain;
        };
        const answer = () => {
            f.calls.push({ kind: "from", name: table, args: { ...filters } });
            if (table === "user_profiles") return { data: f.profile, error: f.profile ? null : f.profileError ?? { code: "PGRST116", message: "no rows" } };
            if (table === "tenant_members") return { data: f.memberRole ? { role: f.memberRole } : null, error: null };
            if (table === "role_permissions") return { data: [{ role: "admin", permission: "orders.view" }, { role: "viewer", permission: "orders.read" }], error: null };
            if (table === "user_permissions") return { data: [{ permission: "extra.perm", is_granted: true }], error: null };
            if (table === "store_month_goals") return { data: f.monthGoal ?? null, error: null };
            if (table === "products") return { data: f.products ?? [], error: null };
            if (table === "orders") return { data: f.onTheRoad ?? [], error: null };
            if (table === "tenants") return { data: f.shop ?? null, error: null };
            if (table === "categories") return { data: [{ id: "c-1", name: "عطور" }], error: null };
            return { data: null, error: null };
        };
        chain.single = () => Promise.resolve(answer());
        chain.maybeSingle = () => Promise.resolve(answer());
        chain.then = (resolve: (r: unknown) => unknown) => Promise.resolve(answer()).then(resolve);
        return chain;
    }
    function rpc(name: string, args: Record<string, unknown>) {
        f.calls.push({ kind: "rpc", name, args });
        if (f.rpcFails?.has(name)) return Promise.resolve({ data: null, error: { message: `${name} refused` } });
        if (name === "product_costs" || name === "get_product_sales") {
            const rows = name === "product_costs" ? [{ product_id: "p-1", variant_id: null, cost: 10_000, cost_breakdown_json: null }] : [{ product_id: "p-2", units_sold: 40, revenue: 800_000, order_count: 30, units_sold_30d: 3, revenue_30d: 60_000 }, { product_id: "p-1", units_sold: 1200, revenue: 30_000_000, order_count: 900, units_sold_30d: 0, revenue_30d: 0 }];
            const paged = { order: () => paged, range: () => Promise.resolve({ data: rows, error: null }) };
            return paged;
        }
        if (name === "get_dashboard_metrics") {
            const metrics = livePayloadShape();
            return Promise.resolve({ data: { ...metrics, pipeline: metrics.pipeline.map((stage) => ({ ...stage, count: f.everOrders ?? 40 })) }, error: null });
        }
        if (name === "get_shop_day") return Promise.resolve({ data: f.shopDay ?? { day: "2026-12-25", goal: 15, orders: 3, hours: Array(24).fill(0), before: Array(14).fill(2), reached_at: null, last_order_at: null, first_order: null }, error: null });
        if (name === "get_shop_road") return Promise.resolve({ data: { delivered: 9, stages: [1, 25, 100, 500, 1000, 5000, 10000].map((at, i) => ({ at, reached_at: i ? null : "2026-12-01T09:00:00Z", noticed_at: i ? null : "2026-12-01T09:05:00Z" })) }, error: null });
        if (name === "get_orders_aggregates") return Promise.resolve({ data: { status_counts: { new: 3, contacted: 0, confirmed: 2, rejected: 0 }, stats: {}, cities: [], products: [], total_risk_count: 0 }, error: null });
        if (name === "get_finance_summary") return Promise.resolve({ data: financeSummaryFixture({ from: String(args._from), to: String(args._to) }), error: null });
        if (name === "get_cash_on_the_road") return Promise.resolve({ data: { in_transit: { count: 0, amount: 0 }, stuck: { count: 0, amount: 0 }, parcels: [], prime_held: { parcels: 0, collected: 0, fee: 0 } }, error: null });
        if (name === "get_orders_per_day") return Promise.resolve({ data: f.perDay ?? { "1970-01-01": 2 }, error: null });
        if (name === "get_store_overview") return Promise.resolve({ data: { days: [{ day: "2026-12-25", visitors: 1240, orders: 31, sales: 900_000 }] }, error: null });
        if (name === "billing_lock_status" && f.locked !== undefined) return Promise.resolve({ data: { locked: f.locked, reason: null, since: null, orders_left: null, allowance: 50, plan: "team", price_iqd: 25000, balance_iqd: null, can_pay: false }, error: null });
        if (name === "get_paginated_customers") return Promise.resolve({ data: [{ phone: "9647801234567", name: "Ali", governorate: "baghdad", city: "الكرادة", total_orders: 8, completed_count: 7, total_spent: 278000, total_count: 30 }], error: null, status: 200 });
        if (name === "get_customer_dashboard_stats") return Promise.resolve({ data: [{ total_customers: 30 }], error: null });
        return Promise.resolve({ data: null, error: { message: "unknown rpc" } });
    }
    return { from, rpc } as unknown as SupabaseClient;
}

const profileRow = { id: USER, email: "a@b.c", display_name: "A", role: "employee", avatar_url: null, current_tenant_id: SHOP };
const request = (q: Record<string, string>) => BootRequestSchema.parse(q);
const now = () => 1_000;
const PHOTO = "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/product-images/a.webp";
const product = (id: string, over: Row = {}): Row => ({ id, tenant_id: SHOP, name: id, price: 25_000, stock_quantity: 50, reserved_quantity: 0, low_stock_threshold: 5, category_id: "c-1", image_url: null, variants: [], is_archived: false, is_supply: false, is_filler: false, ...over });
const CATALOGUE = [
    product("p-3", { stock_quantity: 0, category_id: null }),
    product("p-2"),
    product("p-1", { name: "عطر ورد", stock_quantity: 4, image_url: PHOTO }),
    product("filler", { is_filler: true, stock_quantity: 0 }),
    product("supply", { is_supply: true, stock_quantity: 0 }),
    product("old", { is_archived: true }),
];
/** The page's own figures: the answer without what the frame reads on every page (frame.test.ts). */
const FRAME_KEYS = new Set(["tenant", "plan-switches", "billing_lock", "app-settings", "chat", "notification-prefs", "notification-settings", "notification-push-pref", "push-subscription-origins", "password-reminder", "merchant-guide-progress", "merchant-guide-events"]);
const pageKeys = (payload: Awaited<ReturnType<typeof readBoot>>) =>
    (payload.queries?.queries ?? []).map((q) => q.queryKey).filter((key) => !FRAME_KEYS.has(String(key[0])));

describe("first-load read", () => {
    it("reads the user's shop from their own profile, never from the request", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/dashboard", tenant_id: "t-other", tenantId: "t-other" }), now);

        expect(payload.session).toMatchObject({ userId: USER, tenantId: SHOP, role: "admin" });
        expect(payload.session?.permissions).toEqual(["orders.view", "extra.perm"]);
        const tenantsRead = f.calls.flatMap((c) => [c.args.tenant_id, c.args.p_tenant_id, c.args._tenant_id]).filter(Boolean);
        expect(new Set(tenantsRead)).toEqual(new Set([SHOP]));
        // What the server sends, the browser accepts.
        expect(BootPayloadSchema.safeParse(JSON.parse(JSON.stringify(payload))).success).toBe(true);
    });

    it("puts the dashboard's first figures under the keys its hooks read", async () => {
        const f: Fake = { profile: profileRow, memberRole: "employee", calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/dashboard", range: "30d" }), now);
        const keys = pageKeys(payload).map((key) => JSON.stringify(key));
        expect(keys).toEqual(expect.arrayContaining([
            JSON.stringify(dashboardMetricsKey("all", SHOP)),
            JSON.stringify(dashboardMetricsKey("30d", SHOP)),
            JSON.stringify(ordersAggregatesKey(ordersAggregatesParams(SHOP, {}))),
            JSON.stringify(storeOverviewKey(SHOP)),
            JSON.stringify(shopDayKey(SHOP)),
            JSON.stringify(monthGoalKey(SHOP)),
            JSON.stringify(shopRoadKey(SHOP)),
        ]));
        expect(keys).toHaveLength(7);
    });

    it("opens the dashboard on 7 days when the link names no period", async () => {
        const f: Fake = { profile: profileRow, memberRole: "employee", calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/dashboard", range: "90d" }), now);
        const keys = pageKeys(payload).map((key) => JSON.stringify(key));
        expect(keys).toContain(JSON.stringify(dashboardMetricsKey("7d", SHOP)));
    });

    it("reads Finances for the period this browser keeps, and its comparison", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", calls: [] };
        const stored = { preset: "last7", compareMode: "yoy" } as const;
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/finances", financePeriod: JSON.stringify(stored) }), now);
        const { current, compare } = openingSummaryDays(stored, "last30");
        const keys = pageKeys(payload).map((key) => JSON.stringify(key));
        expect(keys).toEqual([JSON.stringify(financeSummaryKey(SHOP, current)), JSON.stringify(financeSummaryKey(SHOP, compare))]);
        // The road is "now": one read serves the period and its comparison.
        expect(f.calls.filter((c) => c.kind === "rpc" && c.name === "get_cash_on_the_road")).toHaveLength(1);
        expect(f.calls.filter((c) => c.kind === "rpc" && c.name === "get_finance_summary")).toHaveLength(2);
    });

    it("opens Finances on the last 30 days when the kept choice is not one", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/finances", financePeriod: "{not json" }), now);
        const { current } = openingSummaryDays(null, "last30");
        expect(pageKeys(payload)[0]).toEqual([...financeSummaryKey(SHOP, current)]);
    });

    it("leaves out a read the database refuses, so the page asks for it itself", async () => {
        const f: Fake = { profile: profileRow, memberRole: "viewer", rpcFails: new Set(["get_finance_summary"]), calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/finances" }), now);
        expect(payload.session?.role).toBe("viewer");
        expect(pageKeys(payload)).toEqual([]);
    });

    it("reads the first customers and the counts, under the keys the page asks with", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/customers" }), now);
        // The page's filters on an empty URL also name the axes nobody picked, as undefined.
        const onThePage = { ...OPENING_CUSTOMER_FILTERS, tagId: undefined, valueFilter: undefined, riskFilter: undefined };
        const list = payload.queries?.queries.find((q) => q.queryHash === hashKey(customersListKey(SHOP, CUSTOMERS_PAGE_LIMIT, onThePage)));
        expect(list?.state.data).toMatchObject({ pages: [{ totalCount: 30, nextPage: 2, customers: [{ name: "Ali" }] }], pageParams: [1] });
        expect(payload.queries?.queries.find((q) => q.queryHash === hashKey(customerStatsKey(SHOP)))?.state.data).toMatchObject({ total_customers: 30 });
    });

    it("reads no customers for a link with filters: the page opens on another list", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/customers", linked: "1" }), now);
        expect(pageKeys(payload)).toEqual([]);
    });

    it("reads the products, what each sold and the categories, under the keys the page asks with", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", products: CATALOGUE, calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/products" }), now);
        expect(new Set(pageKeys(payload).map((key) => hashKey(key)))).toEqual(new Set([productListKey(SHOP), productSalesKey(SHOP), categoryListKey({}, SHOP)].map((key) => hashKey(key))));
        for (const read of f.calls.filter((c) => ["products", "categories"].includes(c.name))) expect(read.args.tenant_id).toBe(SHOP);
        for (const read of f.calls.filter((c) => ["product_costs", "get_product_sales"].includes(c.name))) expect(read.args).toEqual({ p_tenant_id: SHOP });
        // Sent as JSON and used as it arrives: nothing in it may be a Map.
        expect(JSON.parse(JSON.stringify(payload.queries))).toEqual(payload.queries);
        const rows = payload.queries?.queries.find((q) => hashKey(q.queryKey) === hashKey(productListKey(SHOP)))?.state.data as Row[];
        expect(rows.find((row) => row.id === "p-1")).toMatchObject({ cost: 10_000 });
    });

    it("leaves a big catalogue to the page, and reads nothing for a link to another tab", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", products: Array.from({ length: FIRST_LOAD_PRODUCTS + 1 }, (_, i) => product(`p-${i}`)), calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/products" }), now);
        expect(pageKeys(payload)).not.toContainEqual(productListKey(SHOP));
        expect(payload.first).toEqual([]);
        const linked = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/products", linked: "1" }), now);
        expect(pageKeys(linked)).toEqual([]);
    });

    it("reads no figures for a page that has none to start from", async () => {
        const f: Fake = { profile: profileRow, memberRole: "admin", calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/orders" }), now);
        expect(pageKeys(payload)).toEqual([]);
        expect(f.calls.filter((c) => c.kind === "rpc").map((c) => c.name)).toEqual(["billing_lock_status"]);
    });

    it("answers an unprovisioned sign-in with no profile", async () => {
        const f: Fake = { profile: null, memberRole: null, calls: [] };
        const payload = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/dashboard" }), now);
        expect(payload.session).toEqual({ userId: USER, profile: null, tenantId: null, role: null, permissions: [], supportView: null });
        expect(payload.queries).toBeNull();
    });

    it("fails, rather than calling the user unprovisioned, when the profile read fails", async () => {
        const f: Fake = { profile: null, profileError: { code: "57014", message: "timeout" }, memberRole: null, calls: [] };
        await expect(readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path: "/dashboard" }), now)).rejects.toThrow("profile read failed");
    });

    describe("the page's top as text", () => {
        const open = async (q: Record<string, string>, over: Partial<Fake> = {}) => {
            const f: Fake = { profile: profileRow, memberRole: "viewer", locked: false, calls: [], ...over };
            const { first } = await readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request(q), now);
            if (!Array.isArray(first)) throw new Error("a phone's words on the computer's page");
            return first;
        };

        it("words the first customers the way their cards do", async () => {
            expect(await open({ path: "/customers" })).toEqual([
                { name: "Ali", phone: "0780 123 4567", orders: "8 طلبات", place: "بغداد · الكرادة", spent: formatIQD(278000, "ar") },
            ]);
        });

        const period = "آخر 7 أيام";
        const day = { day: "2026-12-25", goal: null as number | null, orders: 3, hours: Array(24).fill(0) as number[], before: Array(14).fill(4) as number[], reached_at: null, last_order_at: "2026-12-25T08:00:00Z", first_order: null };

        it("words Home's six figures and never sends a sum of money", async () => {
            const [, ...figures] = await open({ path: "/dashboard" });
            expect(figures).toEqual([
                { label: "زوار المتجر", period, value: "1,240" },
                { label: "طلبات المتجر الإلكتروني", period, value: "31" },
                { label: "مبيعات المتجر الإلكتروني", period, value: FINANCIAL_MASK },
                { label: "معدل التحويل", period, value: "2.50%" },
                { label: "متوسط قيمة الطلب", period, value: FINANCIAL_MASK },
                { label: "المبيعات لكل زائر", period, value: FINANCIAL_MASK },
            ]);
        });

        const box = async (over: Partial<typeof day>, more: Partial<Fake> = {}) => (await open({ path: "/dashboard" }, { memberRole: "admin", shopDay: { ...day, ...over }, ...more }))[0];

        it("words the goal box as the page will show it", async () => {
            expect(await box({})).toEqual({
                looks: { "": ["ask", "none"], day: ["ask", "none"], month: ["ask", "none"] }, title: "شكد هدفك باليوم؟", note: "حسبناها من آخر أسبوعين إلك",
                pick0: "4", name0: "مثل أيامك العادية", pick1: "5", name1: "أعلى شوية", pick2: "6", name2: "يوم قوي",
            });
            const none = { "": ["none", "none"], day: ["none", "none"], month: ["none", "none"] };
            // Only a manager is asked.
            expect(await box({}, { memberRole: "viewer" })).toMatchObject({ looks: none });
            expect(await box({ goal: 15 }, { memberRole: "viewer" })).toEqual({
                looks: { "": ["band", "band"], day: ["band", "band"], month: ["band", "band"] }, title: "باقيلك 12 طلب", note: "البارحة وصلك 4 طلبات", count: "3", of: "من 15",
            });
            expect(await box({ goal: 2 })).toMatchObject({ looks: { "": ["band", "band"] }, title: "وصلت هدف اليوم", note: "وفوكاه طلب واحد" });
            expect(await box({ goal: 15, last_order_at: "2026-12-20T08:00:00Z" })).toMatchObject({ looks: { "": ["rest", "rest"], month: ["rest", "rest"] }, title: "هدفك 15 طلب باليوم" });
            // The day could not be read: no box.
            expect(await box({}, { rpcFails: new Set(["get_shop_day"]) })).toEqual({ looks: none, title: "", note: "" });
        });

        it("says where the page opens on the month's goal instead", async () => {
            const monthGoal = { kind: "orders", amount: 400 };
            // Picked on the device. A manager with none yet is asked for one there.
            for (const more of [{ monthGoal }, {}]) expect(await box({ goal: 15 }, more)).toMatchObject({ looks: { "": ["band", "band"], day: ["band", "band"], month: ["month", "month"] } });
            // The shop's only goal: today's question waits a press away, until it is closed.
            expect(await box({}, { monthGoal })).toMatchObject({ looks: { "": ["month", "month"], day: ["ask", "month"], month: ["month", "month"] }, title: "شكد هدفك باليوم؟" });
        });

        it("is empty for a period the plan may not open on, a link with filters, and a page without outlines", async () => {
            expect(await open({ path: "/dashboard", range: "30d" })).toEqual([]);
            expect(await open({ path: "/customers", linked: "1" })).toEqual([]);
            expect(await open({ path: "/products" })).toEqual([]);
        });

        it("words the best sellers the way their cards do, under the counts the page shows", async () => {
            const [head, ...cards] = await open({ path: "/products" }, { memberRole: "admin", products: CATALOGUE });
            expect(head).toEqual({ look: "alert filler", total: "4", sold: "1,240", critical: "1 نفد مخزونها", warning: "1 مخزونها منخفض", info: "", filler: "منتجات إضافية (1)" });
            expect(cards.map((card) => ({ ...card, photo: "" }))).toEqual([
                { look: "low", name: "عطر ورد", price: formatIQD(25_000), category: "عطور", stock: "مخزون منخفض (4)", photo: "" },
                { look: "in", name: "p-2", price: formatIQD(25_000), category: "عطور", stock: "متوفر (50)", photo: "" },
                { look: "out", name: "p-3", price: formatIQD(25_000), category: "بدون تصنيف", stock: "نفد المخزون (0)", photo: "" },
            ]);
        });

        it("asks for a product's photo exactly as its card does, so it is downloaded once", async () => {
            const [, first, second] = await open({ path: "/products" }, { memberRole: "admin", products: CATALOGUE });
            const card = renderToString(createElement(ProductThumb, { src: PHOTO, alt: "", sizes: GRID_PHOTO.sizes }));
            const set = /srcSet="([^"]+)"/.exec(card)?.[1].replaceAll("&amp;", "&");
            expect(set).toBeTruthy();
            expect(first).toMatchObject({ photo: set });
            expect(second).toMatchObject({ photo: "" });
        });

        it("leaves Home empty for an owner with hardly any orders: a new shop opens on its own first-days Home", async () => {
            expect(await open({ path: "/dashboard" }, { memberRole: "admin", everOrders: 2 })).toEqual([]);
            expect(await open({ path: "/dashboard" }, { memberRole: "admin" })).toHaveLength(7);
            expect(await open({ path: "/dashboard" }, { everOrders: 2 })).toHaveLength(7);
        });

        it("is empty when the page will not open: a locked shop, an unread lock, no role in the shop", async () => {
            for (const path of ["/customers", "/dashboard", "/products"]) {
                expect(await open({ path }, { products: CATALOGUE, locked: true })).toEqual([]);
                expect(await open({ path }, { products: CATALOGUE, locked: undefined })).toEqual([]);
                expect(await open({ path }, { products: CATALOGUE, memberRole: null })).toEqual([]);
            }
        });
    });

    describe("a phone's page", () => {
        const read = (path: string, over: Partial<Fake> = {}, more: Record<string, string> = {}) => {
            const shop = { id: SHOP, display_id: 100012, business_name: "شنايدر", branding: null, store_config_v2: null };
            const f: Fake = { profile: profileRow, memberRole: "admin", locked: false, shop, products: CATALOGUE, calls: [], ...over };
            return readBoot(fakeClient(f), { userId: USER, supportViewer: false }, request({ path, phone: "1", ...more }), now);
        };
        const words = async (path: string, over: Partial<Fake> = {}) => {
            const { first } = await read(path, over);
            if (Array.isArray(first)) throw new Error("the computer's words on a phone's page");
            return first;
        };
        const hashes = (keys: readonly (readonly unknown[])[]) => new Set(keys.map((key) => hashKey(key)));

        it("reads what its Home shows, and nothing only the computer's shows", async () => {
            const { from, to } = phoneWeek(now());
            expect(hashes(pageKeys(await read("/dashboard")))).toEqual(hashes([
                dashboardMetricsKey("all", SHOP), ordersAggregatesKey(ordersAggregatesParams(SHOP, {})), inTransitKey(SHOP), ordersPerDayKey(SHOP, from, to),
            ]));
            expect(hashes(pageKeys(await read("/products")))).toEqual(hashes([productListKey(SHOP)]));
            expect(pageKeys(await read("/products", {}, { linked: "1" }))).toEqual([]);
        });

        it("greets the person over the shop's name, for Home's title and More's account line", async () => {
            const { shop } = await words("/dashboard");
            expect(shop).toMatchObject({ name: "شنايدر", person: "A", initial: "A", number: "#100012" });
            expect(shop.greeting).toContain("A");
            expect((await words("/more")).shop).toEqual(shop);
        });

        it("words what waits on Home the way its lines do, late parcels last, and sends no sum", async () => {
            const long = "1969-11-01T00:00:00Z";
            const first = await words("/dashboard", { onTheRoad: [{ id: "o-1", updated_at: long }] });
            expect(first.needs).toEqual({ look: "work", waiting: "6" });
            expect([first["need-0"], first["need-1"], first["need-2"]]).toEqual([
                { count: "3", label: "طلبات جديدة تنتظر اتصال", action: "ابدأ", href: "/orders" },
                { count: "2", label: "مؤكدة وجاهزة للشحن", action: "افتح", href: expect.stringContaining("confirmed") },
                { count: "1", label: "طرود متأخرة بالطريق", action: "افتح", href: STUCK_ORDERS_HREF },
            ]);
            expect(first["need-3"]).toBeUndefined();
            expect(first.week).toEqual({ look: "orders" });
            expect((await words("/dashboard", { perDay: {} })).week).toEqual({ look: "none" });
            expect(first.today).toEqual({ orders: expect.stringMatching(/^\d+$/), yesterday: expect.any(String) });
            expect(JSON.stringify(first)).not.toContain("د.ع");
        });

        it("words the shelf the way its rows do, and says what this person may not change", async () => {
            const first = await words("/products");
            expect(first).toMatchObject({
                shelf: { look: "edit" },
                list: { look: "rows" },
                "tab-all": { look: "on", count: "3" },
                "tab-low_stock": { look: "off", count: "1" },
                "tab-out_of_stock": { look: "off", count: "1" },
                "product-0": { name: "p-3", href: "/products/p-3/edit", stock: "0", stockLabel: "نفد", price: formatIQD(25_000, "ar"), photo: "" },
                "product-2": { name: "عطر ورد", stock: "4", stockLabel: "قليل" },
            });
            expect(first["product-3"]).toBeUndefined();
            expect((await words("/products", { memberRole: "viewer" })).shelf).toEqual({ look: "read" });
            expect((await words("/products", { products: [] })).list).toEqual({ look: "none" });
            // Extra products alone: the page shows the row that opens them.
            expect((await words("/products", { products: [product("filler", { is_filler: true })] })).list).toBeUndefined();
        });

        it("asks for a product's photo exactly as its row does", async () => {
            const first = await words("/products");
            const row = renderToString(createElement(ProductThumb, { src: PHOTO, alt: "", sizes: SHELF_PHOTO.sizes }));
            expect(first["product-2"].photo).toBe(/srcSet="([^"]+)"/.exec(row)?.[1].replaceAll("&amp;", "&"));
        });

        it("is empty when the page will not open: a locked shop, an unread lock, no role in the shop", async () => {
            for (const path of ["/dashboard", "/products", "/more"]) {
                for (const shut of [{ locked: true }, { locked: undefined }, { memberRole: null }]) expect(await words(path, shut)).toEqual({});
            }
        });
    });
});
