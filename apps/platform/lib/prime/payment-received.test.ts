import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrimeClient } from "./client";
import { loadPrimeReceived, markPrimeReceived, unmarkPrimeReceived } from "./payment-received";

type Call = { table: string; op: string; payload?: unknown; filters: [string, unknown][] };

function fakeDb(rows: unknown[] = []) {
    const calls: Call[] = [];
    const from = (table: string) => {
        const call: Call = { table, op: "select", filters: [] };
        calls.push(call);
        const builder = {
            select: () => builder,
            upsert: (payload: unknown) => ((call.op = "upsert"), (call.payload = payload), builder),
            delete: () => ((call.op = "delete"), builder),
            eq: (col: string, v: unknown) => (call.filters.push([col, v]), builder),
            in: (col: string, v: unknown) => (call.filters.push([col, v]), builder),
            maybeSingle: async () => ({ data: { display_name: "علي" }, error: null }),
            then: (resolve: (r: unknown) => void) => resolve({ data: rows, error: null }),
        };
        return builder;
    };
    return { db: { from } as unknown as Parameters<typeof loadPrimeReceived>[0], calls };
}

const connection = { merchantLoginId: "m1", shopId: 7, branchName: null };
const client = { paymentReceipts: vi.fn().mockResolvedValue([{ id: 88014, transactionAmountIqd: 61_000, createdDateTime: "2026-12-16 18:00:00", confirmedReception: false }]) } as unknown as PrimeClient;

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-23T22:30:00Z") }));
afterEach(() => void vi.useRealTimers());

describe("markPrimeReceived", () => {
    it("keeps the amount Prime states, under the caller's tenant", async () => {
        const { db, calls } = fakeDb();
        // 01:30 on 24 Dec in Baghdad: that day has begun.
        const outcome = await markPrimeReceived(db, client, "t1", connection, 88014, { on: "2026-12-24", method: "cash" }, "user-1");
        expect(outcome).toEqual({ kind: "received", received: { on: "2026-12-24", method: "cash", by: "علي" } });
        expect(calls.find((c) => c.op === "upsert")).toMatchObject({
            table: "prime_payment_receipts",
            payload: { tenant_id: "t1", payment_id: 88014, amount: 61_000, method: "cash", received_on: "2026-12-24", marked_by: "user-1" },
        });
    });

    it("refuses a day that has not come and a payment Prime does not list, writing nothing", async () => {
        const { db, calls } = fakeDb();
        expect(await markPrimeReceived(db, client, "t1", connection, 88014, { on: "2026-12-25", method: "qi" }, "user-1")).toEqual({ kind: "future_day" });
        expect(await markPrimeReceived(db, client, "t1", connection, 1, { on: "2026-12-20", method: "qi" }, "user-1")).toEqual({ kind: "unknown_payment" });
        expect(calls.some((c) => c.op === "upsert")).toBe(false);
    });
});

describe("the tick", () => {
    it("is read and removed only inside the tenant", async () => {
        const { db, calls } = fakeDb([{ payment_id: "88014", method: "transfer", received_on: "2026-12-20", marked_by_name: null }]);
        expect((await loadPrimeReceived(db, "t1", [88014])).get(88014)).toEqual({ on: "2026-12-20", method: "transfer", by: null });
        await unmarkPrimeReceived(db, "t1", 88014);
        expect(calls[0].filters).toContainEqual(["tenant_id", "t1"]);
        expect(calls[1]).toMatchObject({ op: "delete", filters: [["tenant_id", "t1"], ["payment_id", 88014]] });
    });
});
