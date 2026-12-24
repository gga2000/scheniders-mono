import { describe, expect, it, vi } from "vitest";
import { apiPage, queriesOn, recordingSupabase, respond } from "@/lib/__fixtures__/recording-supabase";
import { addDaysToDayKey } from "@/lib/order-window";

vi.mock("@/lib/meta-ads", async (original) => ({
    ...(await original<typeof import("@/lib/meta-ads")>()),
    fetchCampaignInsights: async () => [],
    fetchAdInsights: async () => [],
}));

import { isoDay, syncMetaAdsForTenant } from "./meta-ads-sync";

describe("isoDay", () => {
    it("names the day in Baghdad time, not UTC", () => {
        // 23:35 UTC on 5 Nov is 02:35 on 6 Nov in Baghdad.
        expect(isoDay(new Date("2026-11-05T23:35:00Z"))).toBe("2026-11-06");
    });

    it("keeps the same day before Baghdad midnight", () => {
        expect(isoDay(new Date("2026-11-05T20:59:00Z"))).toBe("2026-11-05");
    });
});

describe("syncMetaAdsForTenant", () => {
    it("posts every day of a first connect with more than 1,000 campaign rows (PG-9)", async () => {
        // 91 days x 12 campaigns, 1,000 IQD each: 1,092 rows, one page over the API's cap.
        const spend = Array.from({ length: 91 * 12 }, (_, i) => ({
            spend_date: addDaysToDayKey("2026-09-25", Math.floor(i / 12)), campaign_id: `c${i % 12}`, spend_iqd: 1000,
        }));
        respond((q) => ({ data: q.target === "ad_spend_daily" ? apiPage(q, spend) : [], error: null }));

        const outcome = await syncMetaAdsForTenant(
            recordingSupabase as unknown as Parameters<typeof syncMetaAdsForTenant>[0],
            { tenant_id: "shop-1", ad_account_id: "act_1", link_kind: "token", access_token: "t", usd_to_iqd: 1500 },
            new Date("2026-12-24T10:00:00Z"),
            90,
        );
        expect(outcome).toEqual({ ok: true, rows: 0 });

        const posted = queriesOn("expenses").flatMap((q) => q.ops).find((o) => o.op === "insert")?.args[0] as { amount: number }[];
        expect(posted).toHaveLength(91);
        expect(new Set(posted.map((row) => row.amount))).toEqual(new Set([12_000]));
    });
});
