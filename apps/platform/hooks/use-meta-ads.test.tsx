import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { apiPage, queriesOn, resetRecording, respond, type RecordedQuery } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop-1", session: { access_token: "t" } }) }));
vi.mock("@/lib/first-load-hold", () => ({ useSideReadsHeld: () => false }));

import { useMetaAdsRangeReport } from "./use-meta-ads";

const RANGE = { since: "2026-12-01", until: "2026-12-30" };

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

async function readReport() {
    const { result } = renderHook(() => useMetaAdsRangeReport(RANGE, false), { wrapper });
    await waitFor(() => expect(result.current.current.data).toBeDefined());
    const report = result.current.current.data;
    if (!report) throw new Error("no report");
    return report;
}

const carries = (query: RecordedQuery, op: string, ...args: unknown[]) =>
    query.ops.some((o) => o.op === op && JSON.stringify(o.args) === JSON.stringify(args));

beforeEach(resetRecording);

describe("the Ads page's report", () => {
    it("adds up every spend row of a shop with more than 1,000 of them (PG-9)", async () => {
        const spend = Array.from({ length: 1050 }, (_, i) => ({
            spend_date: "2026-12-05", campaign_id: `c${i}`, campaign_name: `c${i}`,
            spend_usd: 1, spend_iqd: 1500, impressions: 10, clicks: 1, results: 1,
        }));
        respond((q) => ({ data: q.target === "ad_spend_daily" ? apiPage(q, spend) : [], error: null }));

        const report = await readReport();
        expect(report.spendIqd).toBe(1050 * 1500);
        expect(report.campaigns).toHaveLength(1050);
    });

    it("leaves out trashed orders, unfinished checkouts and stock taken in person (PG-4)", async () => {
        await readReport();
        const reads = queriesOn("orders");
        expect(reads).toHaveLength(2);
        for (const query of reads) {
            expect(carries(query, "eq", "tenant_id", "shop-1")).toBe(true);
            expect(carries(query, "is", "deleted_at", null)).toBe(true);
            expect(carries(query, "is", "take_kind", null)).toBe(true);
        }
        // The placed read names the checkout state; the delivered read asks for delivered ones only.
        expect(reads.filter((query) => carries(query, "neq", "status", "pending_checkout"))).toHaveLength(1);
        expect(reads.filter((query) => carries(query, "in", "status", ["delivered", "completed"]))).toHaveLength(1);
    });

    it("counts an order with no delivery stamp on the day it was completed, as Finances does", async () => {
        respond((q) => ({
            data: q.target === "orders" && q.ops.some((o) => o.op === "in")
                ? [{ delivered_at: null, completed_at: "2026-12-10T10:00:00Z", ad_channel: null, attribution: null }]
                : [],
            error: null,
        }));
        const report = await readReport();
        expect(report.deliveredOrders).toBe(1);
        expect(report.daily.find((d) => d.date === "2026-12-10")?.delivered).toBe(1);
    });

    it("counts the first product of each campaign's orders, and leaves out a return", async () => {
        const order = (product: string) => ({ created_at: "2026-12-10T10:00:00Z", status: "new", ad_channel: "meta", attribution: { campaignId: "c1" }, first_product: product });
        respond((q) => {
            if (q.target === "ad_spend_daily") {
                return { data: apiPage(q, [{ spend_date: "2026-12-05", campaign_id: "c1", campaign_name: "Oud", spend_usd: 1, spend_iqd: 1500, impressions: 1, clicks: 1, results: 1 }]), error: null };
            }
            const placed = q.target === "orders" && carries(q, "neq", "status", "pending_checkout");
            return { data: placed ? apiPage(q, [order("oud"), order("oud"), order("musk")]) : [], error: null };
        });
        expect((await readReport()).productsByCampaign).toEqual({ c1: { oud: 2, musk: 1 } });
        const [placed] = queriesOn("orders").filter((q) => carries(q, "neq", "status", "pending_checkout"));
        expect(placed && carries(placed, "or", "is_return.is.null,is_return.eq.false")).toBe(true);
    });
});
