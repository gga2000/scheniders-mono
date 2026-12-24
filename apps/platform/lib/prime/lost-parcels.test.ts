import { describe, expect, it, vi } from "vitest";
import { adoptLostParcels, primeLookupDue } from "./lost-parcels";
import type { PrimeClient } from "./client";

type Row = Record<string, unknown>;

function fakeDb(orders: Row[], insertError: { code: string; message: string } | null = null) {
    const inserts: Row[] = [];
    const filters: unknown[][] = [];
    const from = () => {
        const note = (...f: unknown[]) => (filters.push(f), builder);
        const builder = {
            select: () => builder,
            eq: (...a: unknown[]) => note("eq", ...a),
            is: (...a: unknown[]) => note("is", ...a),
            or: (...a: unknown[]) => note("or", ...a),
            not: (...a: unknown[]) => note("not", ...a),
            gte: (...a: unknown[]) => note("gte", ...a),
            order: () => builder,
            limit: () => Promise.resolve({ data: orders, error: null }),
            insert: (row: Row) => {
                inserts.push(row);
                return Promise.resolve({ error: insertError });
            },
        };
        return builder;
    };
    return { db: { from } as unknown as Parameters<typeof adoptLostParcels>[0], inserts, filters };
}

const merchant = { merchantLoginId: "shop", shopId: 5510 };
const NOW = Date.parse("2026-12-24T18:05:00Z");
const clientFinding = (cases: Record<string, number>) => {
    const findByReceipt = vi.fn(async (receipt: string) => cases[receipt] ?? null);
    return { client: { findByReceipt } as unknown as PrimeClient, findByReceipt };
};

describe("adoptLostParcels", () => {
    it("saves the parcel Prime holds for an order with no record, and leaves the ones Prime does not know", async () => {
        const { db, inserts } = fakeDb([{ id: "o1", order_id: "1261" }, { id: "o2", order_id: "1262" }]);
        const { client, findByReceipt } = clientFinding({ "1261": 901 });

        expect(await adoptLostParcels(db, client, "t1", merchant, NOW)).toBe(1);

        expect(findByReceipt).toHaveBeenCalledWith("1261", 5510);
        expect(inserts).toEqual([{ tenant_id: "t1", order_id: "o1", receipt_no: "1261", case_id: 901, shipment_status: "ONWAY" }]);
    });

    it("reads this shop's own orders only, and never a refund or replacement (they ship under the first sale's number)", async () => {
        const { db, filters } = fakeDb([]);
        await adoptLostParcels(db, clientFinding({}).client, "t1", merchant, NOW);

        expect(filters).toContainEqual(["eq", "tenant_id", "t1"]);
        expect(filters).toContainEqual(["is", "prime_shipments", null]);
        expect(filters).toContainEqual(["not", "is_return", "is", true]);
        expect(filters).toContainEqual(["not", "is_replacement", "is", true]);
    });

    it("a case another order already holds is not taken", async () => {
        const { db } = fakeDb([{ id: "o1", order_id: "1261" }], { code: "23505", message: "prime_shipments_case_unique" });
        expect(await adoptLostParcels(db, clientFinding({ "1261": 901 }).client, "t1", merchant, NOW)).toBe(0);
    });

    it("runs once an hour", () => {
        const due = [0, 15, 30, 45].map((m) => primeLookupDue(Date.parse("2026-12-24T18:00:00Z") + m * 60_000));
        expect(due).toEqual([true, false, false, false]);
    });
});
