import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import type { Order } from "@/types/order";
import type { Product } from "@/types/product";
import type { FinanceSummary } from "@/lib/finance/summary";
import { useFinanceOverview } from "./use-finance-overview";
import { periodBucket as bucketKey } from "@/lib/finance/buckets";

describe("bucketKey", () => {
    it("files the first Baghdad hours under the Baghdad day, not the UTC day", () => {
        // 00:30 Baghdad on 5 Oct is 21:30 UTC on 4 Oct.
        const { key } = bucketKey(new Date("2026-10-04T21:30:00.000Z"), "day");
        expect(key).toBe("2026-10-05");
    });

    it("keeps the last Baghdad minute on the same day", () => {
        const { key } = bucketKey(new Date("2026-10-05T20:59:00.000Z"), "day");
        expect(key).toBe("2026-10-05");
    });

    it("anchors weeks on the Monday of the Baghdad week", () => {
        // 2026-10-04 is a Sunday; its week starts Monday 2026-09-28.
        const { key } = bucketKey(new Date("2026-10-04T10:00:00.000Z"), "week");
        expect(key).toBe("2026-09-28");
    });
});

describe("useFinanceOverview profit", () => {
    const order = (over: Partial<Order>): Order =>
        ({ id: "o", status: "completed", price: 0, items: [], created_at: "2026-10-10T09:00:00.000Z", updated_at: "2026-10-10T09:00:00.000Z", ...over }) as Order;
    const interval = { start: new Date("2026-10-01T00:00:00.000Z"), end: new Date("2026-10-31T20:59:59.000Z") };
    const none = { current: null, previous: null };

    /** A month as get_finance_summary answers it (only the parts the statement reads). */
    const month = (day: string): FinanceSummary =>
        ({
            sales: { orders: 2, revenue: 100_000, units: 2, product_cost: 40_000, missing_cost_units: 1, paid_orders: 0 },
            refunds: { count: 1, amount: 5_000 },
            expenses: [
                { category: "marketing", amount: 10_000 },
                { category: "packaging", amount: 2_000 },
                { category: "shipping", amount: 1_000 },
                // Stock bought: its cost counts when it sells.
                { category: "product_cost", amount: 70_000 },
            ],
            salaries_paid: 7_000,
            courier: { prime_fee: 9_000, prime_parcels: 2, file_fee: 0, file_orders: 0, customer_fee: 4_000, customer_orders: 1, refund_trip_fee: 0, refund_trips: 0 },
            failed: { refused_orders: 0, refused_value: 0, prime_returned_parcels: 0, prime_returned_fee: 5_000 },
            daily: [{ day, orders: 2, revenue: 100_000, product_cost: 40_000, courier: 5_000, courier_file: 0, refunds: 5_000, expenses: 13_000, salaries: 7_000 }],
        }) as unknown as FinanceSummary;

    it("is the Finances page's profit: delivery and salaries are costs, stock purchases are not", () => {
        // Placed for 60,000; what was delivered is the statement's.
        const orders = [order({ id: "sale", price: 60_000 })];
        const { result } = renderHook(() =>
            useFinanceOverview(orders, [], { current: month("2026-10-11"), previous: null }, interval, null, "day"),
        );
        const o = result.current;
        expect(o).toMatchObject({
            gross_revenue: 60_000, delivered_revenue: 100_000, product_cost: 40_000, missing_cost_units: 1,
            // 9,000 fee - 4,000 paid by customers + 1,000 typed bill; the customer pays the 5,000 on returned parcels.
            delivery_cost: 6_000, refund_value: 5_000, expenses: 12_000, marketing_cost: 10_000, salaries: 7_000,
            gross_profit: 60_000, net_profit: 30_000, margin_pct: 30,
        });
        expect(o.delivered_revenue - o.product_cost - o.delivery_cost - o.refund_value - o.expenses - o.salaries).toBe(o.net_profit);
        expect(o.series.reduce((sum, b) => sum + b.profit, 0)).toBe(30_000);
        expect(o.series.find((b) => b.bucket === "2026-10-11")).toMatchObject({ delivered_revenue: 100_000, salaries: 7_000 });
        expect(o.series.find((b) => b.bucket === "2026-10-10")).toMatchObject({ revenue: 60_000, profit: 0 });
    });

    it("compares with the earlier period's own statement", () => {
        const prevInterval = { start: new Date("2026-09-01T00:00:00.000Z"), end: new Date("2026-09-30T20:59:59.000Z") };
        const { result } = renderHook(() =>
            useFinanceOverview([], [], { current: null, previous: month("2026-09-10") }, interval, prevInterval, "day"),
        );
        expect(result.current.net_profit).toBe(0);
        expect(result.current.prev_net_profit).toBe(30_000);
    });

    it("takes an order's discount off its products and keeps the frozen cost", () => {
        const orders = [order({ id: "sale", price: 8_000, items: [{ name: "Shirt", product_id: "p1", quantity: 1, price: 10_000 }] })];
        const repriced = [{ id: "p1", name: "Shirt", cost: 9_000 }] as Product[];
        const { result } = renderHook(() => useFinanceOverview(orders, repriced, none, interval, null, "day", new Map([["sale", [4_000]]])));
        expect(result.current.by_product[0]).toMatchObject({ revenue: 8_000, profit: 4_000 });
    });

    it("leaves a test order out of the chart as well as the totals", () => {
        const orders = [order({ id: "sale", price: 10_000 }), order({ id: "test", price: 15_000, is_test: true })];
        const { result } = renderHook(() => useFinanceOverview(orders, [], none, interval, null, "day"));
        expect(result.current.gross_revenue).toBe(10_000);
        expect(result.current.series.reduce((sum, b) => sum + b.revenue, 0)).toBe(10_000);
    });
});
