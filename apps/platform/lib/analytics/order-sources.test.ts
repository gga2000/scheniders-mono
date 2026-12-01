import { describe, expect, it } from "vitest";
import type { ReportOrder } from "./report-order-facts";
import { calculateOrderSources } from "./order-sources";

function order(over: Partial<ReportOrder>): ReportOrder {
    return {
        created_at: "2026-10-15T10:00:00.000Z", scheduled_date: null, status: "new", delivered_at: null,
        contact_count: 1, city: "Baghdad", governorate_code: "BG", validated_governorate_code: null,
        rejection_reason: null, phone: "07701234567", needs_attention: false, attention_reasons: null,
        source: "storefront", is_return: false, notes: null, price: 10000,
        refund_status: null, is_replacement: null, order_id: null, ad_channel: null, ...over,
    };
}

describe("calculateOrderSources", () => {
    const orders = [
        order({ ad_channel: "instagram", status: "delivered", price: 40000 }),
        order({ ad_channel: "instagram", status: "rejected" }),
        order({ ad_channel: "instagram", status: "new" }),
        order({ ad_channel: "tiktok", status: "completed", price: 90000, source: "lightfunnels" }),
        order({ source: "storefront", status: "delivered", price: 20000 }),
        order({ source: "whatsapp", status: "new" }),
        order({ source: "", status: "new" }),
    ];

    it("puts every order in one row, so the rows add up to the period's orders", () => {
        const s = calculateOrderSources(orders, true);
        expect(s.rows.reduce((sum, r) => sum + r.orders, 0)).toBe(orders.length);
        expect(s.rows.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(100);
        expect(s.totalOrders).toBe(7);
    });

    it("counts an order under its ad channel, and under its entry system only when it has none", () => {
        const { rows } = calculateOrderSources(orders, true);
        expect(rows.find((r) => r.kind === "channel" && r.key === "tiktok")?.orders).toBe(1);
        expect(rows.find((r) => r.kind === "source" && r.key === "lightfunnels")).toBeUndefined();
        expect(rows.find((r) => r.kind === "source" && r.key === "storefront")?.orders).toBe(1);
        expect(rows.find((r) => r.kind === "source" && r.key === "other")?.orders).toBe(1);
    });

    it("ranks by money that landed, with the delivery rate over delivered and rejected only", () => {
        const s = calculateOrderSources(orders, true);
        expect(s.rows.map((r) => r.key).slice(0, 3)).toEqual(["tiktok", "instagram", "storefront"]);
        const instagram = s.rows.find((r) => r.key === "instagram");
        expect(instagram?.revenue).toBe(40000);
        expect(instagram?.deliveryRate).toBe(50);
        expect(instagram?.perOrder).toBe(13333);
        expect(s.totalRevenue).toBe(150000);
        expect(s.adShare).toBeCloseTo((4 / 7) * 100);
    });

    it("hides every money figure and ranks by orders when the viewer may not see money", () => {
        const s = calculateOrderSources(orders, false);
        expect(s.totalRevenue).toBeNull();
        expect(s.rows.every((r) => r.revenue === null && r.perOrder === null)).toBe(true);
        expect(s.rows[0].key).toBe("instagram");
    });

    it("gives no delivery rate until an order of the row has resolved, and nothing for an empty period", () => {
        expect(calculateOrderSources(orders, true).rows.find((r) => r.key === "whatsapp")?.deliveryRate).toBeNull();
        expect(calculateOrderSources([], true)).toEqual({ rows: [], totalOrders: 0, totalRevenue: 0, adShare: 0 });
    });
});
