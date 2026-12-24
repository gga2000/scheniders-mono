import { describe, expect, it } from "vitest";
import { primeMonthReport } from "@/lib/prime/month-report";
import { primeMonthParcel, type PrimeMonthRow } from "./use-prime-month-report";

/*
 * Money N-04: a parcel where the driver pays the customer goes to Prime with
 * the 1 IQD placeholder on its receipt. The month's cash collected (and each
 * parcel's in the accountant's file and the day batches) added it for each
 * such parcel delivered; it counts 0.
 */

const row = (orderNumber: string, receipt: number | null, orders: Partial<PrimeMonthRow["orders"]> = {}): PrimeMonthRow => ({
    sent_at: "2026-11-04T06:00:00Z",
    step_name: "تم التسليم",
    step_code: "DLEIVERD",
    shipment_status: "DELIVERED",
    cancelled_at: null,
    receipt_amount_iqd: receipt,
    shipment_charge: 5_000,
    orders: {
        order_id: orderNumber,
        customer_name: "زبون",
        city: "بغداد",
        status: "delivered",
        price: 25_000,
        delivery_fee: 5_000,
        payment_status: "cod",
        is_return: false,
        is_replacement: false,
        ...orders,
    },
});

describe("the Prime month report's cash collected", () => {
    it("counts 0 for the placeholder on a delivered refund and on a swap that paid the customer", () => {
        const parcels = [
            row("sale", 30_000),
            row("refund", 1, { price: -20_000, delivery_fee: 0, is_return: true }),
            row("swap", 1, { price: -5_000, delivery_fee: 0, is_replacement: true }),
        ].map(primeMonthParcel);
        expect(parcels.map((p) => p.collected)).toEqual([30_000, 0, 0]);
        expect(primeMonthReport(parcels)).toMatchObject({ delivered: 3, collected: 30_000 });
    });

    it("keeps a sale's receipt, and leaves a parcel Prime has not reported an amount for empty", () => {
        const parcels = [row("sale", 1), row("not-reported", null), row("dearer-swap", 10_000, { price: 7_000, delivery_fee: 3_000, is_replacement: true })].map(
            primeMonthParcel,
        );
        expect(parcels.map((p) => p.collected)).toEqual([1, null, 10_000]);
        expect(primeMonthReport(parcels).collected).toBe(10_001);
    });
});
