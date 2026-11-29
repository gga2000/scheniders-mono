import { describe, expect, it } from "vitest";
import type { ReportOrder } from "./report-order-facts";
import {
    calculateAttentionFlags,
    calculateCityPerformance,
    calculateContactAttempts,
    calculateKPIs,
    calculateOrderFunnel,
    calculateRejectionReasons,
    calculateStatusFlow,
    calculateTimeAnalysis,
} from "./reports-calculations";
import { calculateSourcePerformance } from "./source-metrics";

function order(over: Partial<ReportOrder> = {}): ReportOrder {
    return {
        created_at: "2026-10-15T10:00:00.000Z", scheduled_date: null, status: "delivered", delivered_at: null,
        contact_count: 1, city: "Baghdad", governorate_code: "BG", validated_governorate_code: null,
        rejection_reason: null, phone: "07701234567", needs_attention: false, attention_reasons: null,
        source: "manual", is_return: false, notes: null, price: 10000,
        refund_status: null, is_replacement: null, order_id: null, ad_channel: null, ...over,
    };
}

describe("calculateOrderFunnel", () => {
    it("puts every order in one bucket, so the leaks add back up to what arrived", () => {
        const statuses = [
            "new", "contacted", "no_response", "no_response", "cancelled", "suspended", "confirmed",
            "in_transit", "rejected", "delivered", "completed", "completed", "return_pending", "refund_delivered", "brand_new_status",
        ];
        const f = calculateOrderFunnel(statuses.map((status) => order({ status })));
        expect(f.arrived).toBe(15);
        expect(f.waiting).toBe(3);
        expect(f.noResponse).toBe(2);
        expect(f.cancelled).toBe(1);
        expect(f.suspended).toBe(1);
        expect(f.delivered).toBe(3);
        expect(f.returnedAfterDelivery).toBe(2);
        expect(f.shipped).toBe(f.inTransit + f.rejected + f.delivered + f.returnedAfterDelivery);
        expect(f.confirmed).toBe(f.shipped + f.confirmedNotShipped);
        expect(f.confirmed + f.waiting + f.noResponse + f.cancelled + f.suspended).toBe(f.arrived);
    });

    it("counts delivered the way the KPI does, so the band and the funnel agree", () => {
        const orders = ["delivered", "completed", "rejected", "in_transit", "new"].map((status) => order({ status }));
        expect(calculateOrderFunnel(orders).delivered).toBe(calculateKPIs(orders).deliveredCount);
    });

    it("an empty period is all zeros", () => {
        const f = calculateOrderFunnel([]);
        for (const v of Object.values(f)) expect(v).toBe(0);
    });
});

describe("calculateKPIs", () => {
    it("delivery and rejection rates share one denominator: delivered + rejected", () => {
        const k = calculateKPIs([
            order({ status: "delivered" }), order({ status: "completed" }),
            order({ status: "rejected" }), order({ status: "new" }), order({ status: "in_transit" }),
        ]);
        expect(k.deliveryRate).toBeCloseTo((2 / 3) * 100);
        expect(k.rejectionRate).toBeCloseTo((1 / 3) * 100);
        expect((k.deliveryRate ?? 0) + (k.rejectionRate ?? 0)).toBeCloseTo(100);
        expect(k.deliveredCount).toBe(2);
        expect(k.decidedCount).toBe(3);
    });

    it("an empty period has no rates and no time, and nothing is NaN", () => {
        const k = calculateKPIs([]);
        const { deliveryRate, contactSuccessRate, rejectionRate, noResponseRate, avgProcessingTime, ...rest } = k;
        for (const v of Object.values(rest)) expect(Number.isFinite(v)).toBe(true);
        expect([deliveryRate, contactSuccessRate, rejectionRate, noResponseRate, avgProcessingTime]).toEqual([null, null, null, null, null]);
        expect(k.totalOrders).toBe(0);
    });

    it("a week where nothing finished shows no rejection rate or processing time, and no trend against the week before (round 19)", () => {
        const k = calculateKPIs(
            [order({ status: "in_transit" })],
            [order({ delivered_at: "2026-10-16T10:00:00.000Z" }), order({ status: "rejected" })],
        );
        expect(k.rejectionRate).toBeNull();
        expect(k.rejectionRateChange).toBe(0);
        expect(k.avgProcessingTime).toBeNull();
        expect(k.avgProcessingTimeChange).toBe(0);
        // The order was contacted, so its no-answer share is a real 0%.
        expect(k.noResponseRate).toBe(0);
    });

    it("has no delivery rate, and no fall in it, while no order has an answer at the door", () => {
        const k = calculateKPIs([order({ status: "in_transit" })], [order(), order({ status: "rejected" })]);
        expect(k.deliveryRate).toBeNull();
        expect(k.decidedCount).toBe(0);
        expect(k.deliveryRateChange).toBe(0);
    });

    it("shows no change at all when the previous period is empty", () => {
        const k = calculateKPIs([order()], []);
        expect(k.totalOrdersChange).toBe(0);
        expect(k.deliveryRateChange).toBe(0);
    });

    it("rate change is in percentage points, count change is relative", () => {
        const cur = [order(), order(), order({ status: "rejected" }), order({ status: "rejected" })];
        const prev = [order(), order(), order(), order({ status: "rejected" })];
        const k = calculateKPIs(cur, prev);
        expect(k.deliveryRateChange).toBeCloseTo(50 - 75);
        expect(k.totalOrdersChange).toBe(0);
        expect(calculateKPIs([...cur, ...cur], prev).totalOrdersChange).toBe(100);
    });

    it("averages processing time over delivered orders only", () => {
        const k = calculateKPIs([
            order({ delivered_at: "2026-10-15T22:00:00.000Z" }),
            order({ delivered_at: "2026-10-16T10:00:00.000Z" }),
            order({ status: "new" }),
        ]);
        expect(k.avgProcessingTime).toBeCloseTo(18);
    });
});

describe("calculateStatusFlow", () => {
    it("percentages are of all orders and unknown statuses are not dropped silently from the total", () => {
        const flow = calculateStatusFlow([order({ status: "new" }), order({ status: "new" }), order()]);
        expect(flow.map((f) => f.status)).toEqual(["new", "delivered"]);
        expect(flow[0]?.percentage).toBeCloseTo(200 / 3);
    });

    it("counts «مكتمل» and «مؤكد» by the Orders chips' rules (round 13)", () => {
        const flow = calculateStatusFlow([
            order({ status: "completed" }),
            order({ status: "completed", refund_status: "refunded" }),
            order({ status: "completed", refund_status: "pending" }),
            order({ status: "completed", is_replacement: true }),
            order({ status: "return_pending" }),
            order({ status: "confirmed" }),
        ]);
        const count = (s: string) => flow.find((f) => f.status === s)?.count ?? 0;
        // Orders' «مكتمل» chip leaves refunds and replacements out: so does Reports.
        expect(count("completed")).toBe(1);
        expect(count("refund_or_replacement")).toBe(3);
        // A return waiting for pickup sits on the «مؤكد» chip.
        expect(count("confirmed")).toBe(2);
        expect(count("return_pending")).toBe(0);
        expect(flow.reduce((s, f) => s + f.count, 0)).toBe(6);
    });
});

describe("calculateContactAttempts", () => {
    it("buckets 3+ together and counts confirmations per bucket", () => {
        const r = calculateContactAttempts([
            order({ contact_count: 0, status: "new" }),
            order({ contact_count: 5, status: "confirmed" }),
            order({ contact_count: 3, status: "no_response" }),
        ]);
        expect(r.map((b) => b.count)).toEqual([1, 0, 0, 2]);
        expect(r[3]?.confirmationRate).toBe(50);
        expect(r[1]?.confirmationRate).toBe(0);
    });
});

describe("calculateCityPerformance", () => {
    it("ranks by volume and computes delivery days only from delivered orders with a date", () => {
        const r = calculateCityPerformance([
            order({ city: "Basra", delivered_at: "2026-10-17T10:00:00.000Z" }),
            order({ city: "Basra", status: "rejected" }),
            order({ city: "Erbil" }),
            order({ city: "Erbil" }),
            order({ city: "Erbil", status: "no_response" }),
        ]);
        expect(r[0]?.city).toBe("Erbil");
        const basra = r.find((c) => c.city === "Basra");
        expect(basra?.deliveryRate).toBe(50);
        expect(basra?.avgDeliveryDays).toBeCloseTo(2);
        expect(r.find((c) => c.city === "Erbil")?.noResponse).toBe(1);
    });

    it("gives a city with no delivered or rejected order no rate, not a red 0%", () => {
        const r = calculateCityPerformance([order({ city: "Najaf", status: "in_transit" })]);
        expect(r[0]?.deliveryRate).toBeNull();
    });

    it("falls back to the governorate code, then Unknown", () => {
        const r = calculateCityPerformance([
            order({ city: "", governorate_code: "NI" }),
            order({ city: "", governorate_code: "" }),
        ]);
        expect(r.map((c) => c.city).sort()).toEqual(["NI", "Unknown"]);
    });
});

describe("calculateRejectionReasons", () => {
    it("ignores non-rejected orders and groups blank reasons as Unknown", () => {
        const r = calculateRejectionReasons([
            order({ status: "rejected", rejection_reason: "Price", city: "A" }),
            order({ status: "rejected", rejection_reason: "Price", city: "B" }),
            order({ status: "rejected", rejection_reason: "Price", city: "B" }),
            order({ status: "rejected" }),
            order({ status: "delivered", rejection_reason: "Price" }),
        ]);
        expect(r.map((x) => [x.reason, x.count])).toEqual([["Price", 3], ["Unknown", 1]]);
        expect(r[0]?.topCity).toBe("B");
        expect(r[0]?.percentage).toBe(75);
    });
});

describe("calculateTimeAnalysis", () => {
    it("buckets by the Baghdad clock, not the runner's", () => {
        // 22:30 UTC on a Saturday is 01:30 Sunday in Baghdad (UTC+3).
        const t = calculateTimeAnalysis([order({ created_at: "2026-10-17T22:30:00.000Z" })]);
        expect(t.hourlyDistribution[1]?.count).toBe(1);
        expect(t.dailyDistribution.find((d) => d.day === "Sun")?.count).toBe(1);
        expect(t.dailyDistribution.find((d) => d.day === "Sat")?.count).toBe(0);
    });

    it("places delivery times in the right processing bucket", () => {
        const base = "2026-10-15T10:00:00.000Z";
        const at = (hours: number) => new Date(new Date(base).getTime() + hours * 3_600_000).toISOString();
        const t = calculateTimeAnalysis([
            order({ delivered_at: at(23) }), order({ delivered_at: at(24) }), order({ delivered_at: at(200) }),
            order({ status: "new" }),
        ]);
        const get = (b: string) => t.processingTimeDistribution.find((x) => x.bucket === b)?.count;
        expect(get("< 24h")).toBe(1);
        expect(get("1-2 days")).toBe(1);
        expect(get("7+ days")).toBe(1);
    });
});

describe("calculateAttentionFlags", () => {
    it("only returns flags that occurred", () => {
        const f = calculateAttentionFlags([
            order({ phone: " " }),
            order({ needs_attention: true, attention_reasons: ["missing_product", "price_changed"] }),
            order({ attention_reasons: ["address_issue"] }),
            order(),
        ]);
        expect(f.map((x) => [x.flagType, x.count])).toEqual([
            ["missing_phone", 1], ["missing_product", 1], ["invalid_address", 1], ["price_issues", 1],
        ]);
    });
});

describe("calculateAttentionFlags address signal", () => {
    it("counts address_issue from attention_reasons and never reads address_status (it is unwritten, so every order sat at the default)", () => {
        // ReportOrder no longer carries address_status; a stray default must not create a flag.
        const strayDefault = { ...order(), address_status: "needs_review" } as ReportOrder;
        expect(calculateAttentionFlags([strayDefault, strayDefault])).toEqual([]);
        const f = calculateAttentionFlags([
            order({ attention_reasons: ["address_issue", "previous_rejection"] }),
            order({ needs_attention: false, attention_reasons: ["address_issue"] }),
            order(),
        ]);
        expect(f.map((x) => [x.flagType, x.count])).toEqual([["invalid_address", 2]]);
    });
});

describe("calculateSourcePerformance", () => {
    it("delivery rate is delivered / (delivered + rejected) per source", () => {
        const r = calculateSourcePerformance([
            order({ source: "prime" }), order({ source: "prime", status: "rejected" }),
            order({ source: "prime", status: "new" }),
        ]);
        const prime = r.find((s) => s.sourceKey === "prime");
        expect(prime?.ordersProcessed).toBe(3);
        expect(prime?.deliveryRate).toBe(50);
    });
});
