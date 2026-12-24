import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchMonthlyInvoice } from "./fetch-monthly-invoice";

type Row = { type: string; amount_iqd: number; balance_after_iqd: number; description: string | null; reference_id: string | null; payment_method: string | null; created_at: string };

/** Just enough of PostgREST for this read: the filters, order and range it asks for, on real rows. */
function client(ledger: Row[]) {
    const reads: number[] = [];
    const from = (table: string) => {
        if (table === "tenants") {
            const store = { select: () => store, eq: () => store, single: async () => ({ data: { business_name: "متجر", branding: null }, error: null }) };
            return store;
        }
        let rows = [...ledger];
        const query = {
            select: () => query,
            eq: () => query,
            neq: (_: string, type: string) => ((rows = rows.filter((r) => r.type !== type)), query),
            gte: (_: string, at: string) => ((rows = rows.filter((r) => Date.parse(r.created_at) >= Date.parse(at))), query),
            lt: (_: string, at: string) => ((rows = rows.filter((r) => Date.parse(r.created_at) < Date.parse(at))), query),
            order: (column: string, { ascending }: { ascending: boolean }) => {
                if (column === "created_at") rows.sort((a, b) => a.created_at.localeCompare(b.created_at) * (ascending ? 1 : -1));
                return query;
            },
            range: async (a: number, b: number) => (reads.push(b - a + 1), { data: rows.slice(a, b + 1), error: null }),
        };
        return query;
    };
    return { client: { from } as unknown as SupabaseClient, reads };
}

const row = (created_at: string, amount_iqd: number, balance_after_iqd: number, over: Partial<Row> = {}): Row => ({
    type: amount_iqd > 0 ? "topup" : "charge", amount_iqd, balance_after_iqd, description: null, reference_id: null, payment_method: null, created_at, ...over,
});

describe("fetchMonthlyInvoice", () => {
    it("opens on the balance before the month, in one read, and skips free days", async () => {
        const { client: db, reads } = client([
            row("2026-10-20T10:00:00Z", 10_000, 10_000),
            row("2026-10-21T10:00:00Z", -55, 9945),
            row("2026-10-22T10:00:00Z", 0, 10_000, { type: "gift" }),
            row("2026-11-02T10:00:00Z", -55, 9890, { description: "Delivered order 1" }),
        ]);
        const inv = await fetchMonthlyInvoice(db, { id: "t", displayId: 7 }, "2026-11");
        expect([inv.openingBalance, inv.closingBalance]).toEqual([9945, 9890]);
        expect(reads).toHaveLength(2);
    });

    it("reads on past more tied rows than one page holds", async () => {
        // 250 fees of one bulk delivery, all at one time, in no order.
        const tied = Array.from({ length: 250 }, (_, i) => row("2026-10-25T10:00:00Z", -55, 100_000 - 55 * (i + 1))).reverse();
        const { client: db } = client([row("2026-10-20T10:00:00Z", 100_000, 100_000), ...tied]);
        const inv = await fetchMonthlyInvoice(db, { id: "t", displayId: 7 }, "2026-11");
        expect(inv.openingBalance).toBe(100_000 - 250 * 55);
        expect(inv.closingBalance).toBe(inv.openingBalance);
    });
});
