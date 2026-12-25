import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prime/payment-check", () => ({ actorName: vi.fn().mockResolvedValue("Noor") }));

import type { PrimeClient } from "./client";
import { closePrimeDelivered } from "./close-delivered";
import { primeAmountAgrees, primeDeliveredAsAsked } from "./delivered-amount";

const sale = { price: 36_000, delivery_fee: 0, payment_status: "cod" };
const refund = { price: -34_750, delivery_fee: 5_000, payment_status: "cod", is_return: true };
const swap = { price: 8_000, delivery_fee: 5_000, payment_status: "cod", is_replacement: true };

describe("primeDeliveredAsAsked", () => {
    it("reads a refund or replacement delivered in part as done when the money agrees", () => {
        expect(primeDeliveredAsAsked("PART_DELIVERED", -29_750, refund)).toBe(true);
        expect(primeDeliveredAsAsked("PART_DELIVERED", 1, refund)).toBe(true);
        expect(primeDeliveredAsAsked("PART_DELIVERED", 13_000, swap)).toBe(true);
        expect(primeDeliveredAsAsked("PART_DELIVERED", 10_000, swap)).toBe(false);
        expect(primeDeliveredAsAsked("PART_DELIVERED", undefined, refund)).toBe(false);
    });

    it("never closes a sale delivered in part by itself, even when the money agrees", () => {
        expect(primeDeliveredAsAsked("PART_DELIVERED", 36_000, sale)).toBe(false);
    });

    it("takes a new price only when it is the order's price", () => {
        expect(primeDeliveredAsAsked("DELIVERED_CHANGE_PRICE", 36_000, sale)).toBe(true);
        expect(primeDeliveredAsAsked("DELIVERED_CHANGE_PRICE", 30_000, sale)).toBe(false);
        expect(primeAmountAgrees(1, sale)).toBe(false);
    });
});

describe("closePrimeDelivered", () => {
    const prime = {
        caseHistory: () => Promise.resolve([{ stepCode: "PARTLY", enteredAt: "2026-11-04 18:30:00", status: "PART_DELIVERED" }]),
    } as unknown as PrimeClient;
    type Filters = [string, unknown][];
    function fakeDb(row: unknown, written = 1) {
        const reads: Filters = [];
        const writes: { payload: Record<string, unknown>; filters: Filters }[] = [];
        const from = (table: string) => {
            let filters = reads;
            const builder = {
                select: () => builder,
                update: (payload: Record<string, unknown>) => {
                    expect(table).toBe("orders");
                    filters = [];
                    writes.push({ payload, filters });
                    return builder;
                },
                eq: (col: string, v: unknown) => (filters.push([col, v]), builder),
                is: () => builder,
                maybeSingle: () => Promise.resolve({ data: row, error: null }),
                then: (resolve: (r: { data: unknown; error: null }) => void) => resolve({ data: Array.from({ length: written }, () => ({ id: "o1" })), error: null }),
            };
            return builder;
        };
        return { db: { from } as unknown as Parameters<typeof closePrimeDelivered>[0], reads, writes };
    }
    const row = (over: Record<string, unknown> = {}, order: Record<string, unknown> = {}) => ({
        case_id: 7,
        shipment_status: "PART_DELIVERED",
        receipt_amount_iqd: -29_750,
        orders: { id: "o1", status: "in_transit", version: 3, attention_reasons: ["delivery_partial_delivery", "address_unclear"], ...refund, ...order },
        ...over,
    });

    it("closes a refund as refunded, under the person's name, in this store and version only", async () => {
        const { db, reads, writes } = fakeDb(row());
        expect(await closePrimeDelivered(db, prime, "t1", "o1", "u1")).toEqual({ ok: true, status: "refund_delivered" });
        expect(reads).toEqual([["tenant_id", "t1"], ["order_id", "o1"], ["orders.tenant_id", "t1"]]);
        expect(writes[0].payload).toMatchObject({ status: "refund_delivered", refund_paid_at: "2026-11-04T15:30:00.000Z", last_status_changed_by_name: "Noor", attention_reasons: ["address_unclear"] });
        expect(writes[0].filters).toEqual([["tenant_id", "t1"], ["id", "o1"], ["version", 3]]);
    });

    it("closes an order opened again after a plain delivery", async () => {
        const { db } = fakeDb(row({ shipment_status: "DELIVERED" }));
        expect(await closePrimeDelivered(db, prime, "t1", "o1", "u1")).toMatchObject({ ok: true });
    });

    it("refuses while the money differs, once closed, on a parcel still out, and on a lost race", async () => {
        const refused = async (r: unknown, written = 1) => {
            const { db, writes } = fakeDb(r, written);
            const result = await closePrimeDelivered(db, prime, "t1", "o1", "u1");
            return [result.ok ? "ok" : result.reason, writes.length];
        };
        expect(await refused(row({ receipt_amount_iqd: -20_000 }))).toEqual(["amount_differs", 0]);
        expect(await refused(row({}, { status: "refund_delivered" }))).toEqual(["not_waiting", 0]);
        expect(await refused(row({ shipment_status: "ONWAY" }))).toEqual(["not_waiting", 0]);
        expect(await refused(null)).toEqual(["not_found", 0]);
        expect(await refused(row(), 0)).toEqual(["conflict", 1]);
    });
});
