import { describe, expect, it } from "vitest";
import type { PrintBatch } from "@/lib/supabase";
import { calculateBatchMetrics, summarizeBatches, type BatchOrder } from "./batch-metrics";

const live = (statuses: [string, string][]): Map<string, BatchOrder> =>
    new Map(statuses.map(([id, status]) => [id, { status, price: 10_000, city: "Basra" }]));

function batch(id: string, order_ids: string[]): PrintBatch {
    return {
        id, name: id, created_at: "2026-10-15T10:00:00.000Z", order_ids, order_count: order_ids.length,
        total_value: 100000, cities: ["Basra"],
    } as PrintBatch;
}

describe("calculateBatchMetrics", () => {
    it("delivery rate is delivered / (delivered + rejected): orders still in transit do not lower it", () => {
        const statuses = live([["a", "delivered"], ["b", "rejected"], ["c", "in_transit"], ["d", "in_transit"]]);
        const [m] = calculateBatchMetrics([batch("x", ["a", "b", "c", "d"])], statuses);
        expect(m?.deliveryRate).toBe(50);
        expect(m?.rejectionRate).toBe(50);
        expect(m?.status).toBe("mixed");
    });

    it("leaves out deleted orders (missing from the live status map) instead of counting them as unfinished", () => {
        const statuses = live([["a", "delivered"]]);
        const [m] = calculateBatchMetrics([batch("x", ["a", "gone1", "gone2"])], statuses);
        expect(m?.delivered).toBe(1);
        expect(m?.status).toBe("completed");
        expect(m?.deliveryRate).toBe(100);
    });

    it("a batch with no outcomes yet is pending at 0%, not NaN", () => {
        const [m] = calculateBatchMetrics([batch("x", ["a"])], live([["a", "in_transit"]]));
        expect(m?.deliveryRate).toBe(0);
        expect(m?.status).toBe("pending");
    });
});

describe("summarizeBatches", () => {
    it("pools the delivery rate over every outcome rather than averaging batch rates", () => {
        const bigIds = Array.from({ length: 100 }, (_, i) => `d${i}`);
        const orders = live([["s1", "rejected"], ...bigIds.map((id): [string, string] => [id, "delivered"])]);
        const batches = calculateBatchMetrics([batch("small", ["s1"]), batch("big", bigIds)], orders);
        // Mean of 0% and 100% would say 50%; 100 of 101 outcomes were delivered.
        expect(summarizeBatches(batches, orders).avgDeliveryRate).toBeCloseTo((100 / 101) * 100);
    });

    it("counts an order printed again once, at its price now (PG-5)", () => {
        const orders = new Map<string, BatchOrder>([
            ["a", { status: "delivered", price: 30_000, city: "Basra" }],
            ["b", { status: "rejected", price: 15_000, city: "Baghdad" }],
        ]);
        // Both printed on the morning, "a" again at noon and once more after its price was cut; each batch froze 100,000.
        const batches = calculateBatchMetrics([batch("one", ["a", "b"]), batch("two", ["a"]), batch("three", ["a"])], orders);
        const summary = summarizeBatches(batches, orders);
        expect(summary).toMatchObject({ totalBatches: 3, totalOrders: 2, totalValue: 45_000, avgDeliveryRate: 50 });
        expect(summary.topCities).toEqual([{ city: "Basra", count: 1 }, { city: "Baghdad", count: 1 }]);
        // What one batch holds on average is still the batches' own size.
        expect(summary.avgOrdersPerBatch).toBeCloseTo(4 / 3);
    });
});
