import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { financeSummaryFixture } from "./__fixtures__/finance-summary";
import { readFinanceSummary } from "./summary-read";
import { readCashOnTheRoad } from "./cash-on-the-road";

type Answer = { data: unknown; error: { message: string; code?: string } | null };

function client(answers: Record<string, Answer>) {
    const rpc = vi.fn((name: string) => Promise.resolve(answers[name] ?? { data: null, error: { message: `unknown rpc ${name}` } }));
    return { client: { rpc } as unknown as SupabaseClient, rpc };
}

const ROAD = {
    in_transit: { count: 7, amount: 165_000 },
    stuck: { count: 3, amount: 80_000 },
    parcels: [{ id: "p1", amount: 0, since: "2026-11-01T09:00:00+00:00" }],
    prime_held: { parcels: 2, collected: 80_000, fee: 10_000 },
};
const RANGE = { startDate: "2026-11-01", endDate: "2026-11-03" };

describe("readFinanceSummary", () => {
    it("shows the road the Advanced page shows: on the road and stuck come from get_cash_on_the_road (E-01, E-10)", async () => {
        const summary = financeSummaryFixture({});
        const { client: c, rpc } = client({
            get_finance_summary: { data: summary, error: null },
            get_cash_on_the_road: { data: ROAD, error: null },
        });
        const out = await readFinanceSummary(c, "shop-1", RANGE, readCashOnTheRoad(c, "shop-1"));

        expect(rpc).toHaveBeenCalledWith("get_finance_summary", { _tenant_id: "shop-1", _from: "2026-11-01", _to: "2026-11-03" });
        expect(rpc).toHaveBeenCalledWith("get_cash_on_the_road", { _tenant_id: "shop-1" });
        expect(out.cash.in_transit).toEqual(ROAD.in_transit);
        expect(out.cash.stuck).toEqual(ROAD.stuck);
        // Everything else is finance_summary_core's answer as it stands.
        expect({ ...out, cash: { ...out.cash, in_transit: summary.cash.in_transit, stuck: summary.cash.stuck } }).toEqual(summary);
    });

    it("fails when either read is refused, so the page never mixes a road with no summary", async () => {
        const refused = { data: null, error: { message: "this store is locked until its bill is paid", code: "PT402" } };
        const read = (answers: Record<string, Answer>) => {
            const { client: c } = client(answers);
            return readFinanceSummary(c, "shop-1", RANGE, readCashOnTheRoad(c, "shop-1"));
        };
        await expect(read({ get_finance_summary: refused, get_cash_on_the_road: { data: ROAD, error: null } })).rejects.toMatchObject({ code: "PT402" });
        await expect(read({ get_finance_summary: { data: financeSummaryFixture({}), error: null }, get_cash_on_the_road: refused })).rejects.toMatchObject({ code: "PT402" });
    });

    it("refuses a road answer that is not the shape the pages read", async () => {
        const { client: c } = client({
            get_finance_summary: { data: financeSummaryFixture({}), error: null },
            get_cash_on_the_road: { data: { in_transit: { count: 1, amount: 5 } }, error: null },
        });
        await expect(readFinanceSummary(c, "shop-1", RANGE, readCashOnTheRoad(c, "shop-1"))).rejects.toThrow();
    });

    it("lays the road it is handed over each period and never asks for it again", async () => {
        const { client: c, rpc } = client({
            get_finance_summary: { data: financeSummaryFixture({}), error: null },
            get_cash_on_the_road: { data: ROAD, error: null },
        });
        const road = readCashOnTheRoad(c, "shop-1");
        const [now, before] = await Promise.all([
            readFinanceSummary(c, "shop-1", RANGE, road),
            readFinanceSummary(c, "shop-1", { startDate: "2026-10-29", endDate: "2026-10-31" }, road),
        ]);
        expect(rpc.mock.calls.filter(([name]) => name === "get_cash_on_the_road")).toHaveLength(1);
        expect(now.cash.in_transit).toEqual(ROAD.in_transit);
        expect(before.cash.in_transit).toEqual(ROAD.in_transit);
    });
});
