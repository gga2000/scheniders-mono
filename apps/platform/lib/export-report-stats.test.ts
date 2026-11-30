import { describe, it, expect } from "vitest";
import { exportReportStats } from "./export-report-stats";

type Row = Parameters<typeof exportReportStats>[0][number];
const row = (status: Row["status"], extra: Partial<Row> = {}): Row => ({
    status, is_return: false, price: 25_000, delivery_fee: 5_000, city: "بغداد",
    governorate_code: null, payment_status: "pending", ...extra,
} as Row);

describe("exportReportStats: export revenue is money earned", () => {
    it("counts only delivered and completed orders, not refused, cancelled, new, returns or tests", () => {
        const orders = [
            ...Array.from({ length: 6 }, () => row("delivered")),
            row("completed"),
            row("rejected"), row("cancelled"), row("new"),
            row("delivered", { is_return: true }),
            row("delivered", { is_test: true }),
        ];
        const s = exportReportStats(orders);
        expect(s.total).toBe(12);
        expect(s.realizedOrders).toBe(7);
        // The refund and the test order are no delivery either.
        expect(s.delivered).toBe(7);
        expect(s.rejected).toBe(1);
        expect(s.totalRevenue).toBe(175_000);
        expect(s.avgOrderValue).toBe(25_000);
        expect(s.byCity[0].revenue).toBe(175_000);
        expect(s.byPayment.pending.revenue).toBe(175_000);
    });

    it("takes the delivery charge once, from delivery_fee, on earned orders only", () => {
        const s = exportReportStats([
            row("delivered", { delivery_cost: 4_000 } as Partial<Row>),
            row("rejected"),
        ]);
        expect(s.totalDeliveryFees).toBe(5_000);
    });

    it("reports what customers paid in total: price plus the fee, never price minus the fee (board R2)", () => {
        const s = exportReportStats([row("delivered"), row("completed"), row("rejected")]);
        expect(s.totalRevenue).toBe(50_000);
        expect(s.totalDeliveryFees).toBe(10_000);
        expect(s.customersPaid).toBe(60_000);
    });
});

describe("exportReportStats: the delivery rate counts sales at the door", () => {
    it("does not count a failed refund as a customer refusing a parcel", () => {
        // Prod has refund orders marked `rejected`: their row reads «فشل الاسترجاع».
        const s = exportReportStats([row("delivered"), row("rejected", { is_return: true, price: -25_000 })]);
        expect(s.delivered).toBe(1);
        expect(s.rejected).toBe(0);
        expect(s.deliveryRate).toBe(100);
        expect(s.rejectionRate).toBe(0);
        expect(s.byCity).toEqual([
            { city: "بغداد", total: 2, delivered: 1, rejected: 0, revenue: 25_000, deliveryRate: 100 },
        ]);
    });

    it("leaves refunds the courier handed over and test orders out of delivered", () => {
        const s = exportReportStats([
            row("refund_delivered", { is_return: true, price: -25_000 }),
            row("delivered", { is_return: true, price: -25_000 }),
            row("delivered", { is_test: true }),
            row("rejected", { is_test: true }),
        ]);
        expect(s.delivered).toBe(0);
        expect(s.rejected).toBe(0);
        // No answer at the door yet: no rate, not 0%.
        expect(s.deliveryRate).toBe(0);
        expect(s.byCity[0]).toMatchObject({ total: 4, delivered: 0, rejected: 0 });
    });

    it("counts a refused sale per governorate, whether the order stored the name or the code", () => {
        const s = exportReportStats([
            row("rejected", { city: "", governorate_code: "NAS" }),
            row("delivered", { city: "ذي قار" }),
            row("completed", { city: "ذي قار" }),
        ]);
        expect(s.rejected).toBe(1);
        expect(s.byCity).toEqual([
            { city: "ذي قار", total: 3, delivered: 2, rejected: 1, revenue: 50_000, deliveryRate: (2 / 3) * 100 },
        ]);
    });
});
