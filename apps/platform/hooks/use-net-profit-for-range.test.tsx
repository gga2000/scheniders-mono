import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";
import { financeSummaryFixture } from "@/lib/finance/__fixtures__/finance-summary";
import { buildStatement } from "@/lib/finance/summary";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop-1" }) }));

import { useNetProfitForRange } from "./use-net-profit-for-range";

const ROAD = { in_transit: { count: 0, amount: 0 }, stuck: { count: 0, amount: 0 }, parcels: [], prime_held: { parcels: 0, collected: 0, fee: 0 } };

function wrapperFor(client: QueryClient) {
    return function Wrapper({ children }: { children: ReactNode }) {
        return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    };
}
const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

beforeEach(resetRecording);

describe("useNetProfitForRange", () => {
    it("is Finances' net profit: salaries and courier fees come off, stock purchases do not (PG-3)", async () => {
        const base = financeSummaryFixture();
        const summary = financeSummaryFixture({ expenses: [...base.expenses, { category: "product_cost", amount: 500_000 }] });
        respond((q) => ({ data: q.target === "get_cash_on_the_road" ? ROAD : summary, error: null }));

        const { result } = renderHook(() => useNetProfitForRange({ since: "2026-11-01", until: "2026-11-30" }), { wrapper: wrapperFor(newClient()) });
        await waitFor(() => expect(result.current.loading).toBe(false));

        // 400,000 sales - 150,000 goods - 60,000 ads - 45,000 delivery - 40,000 refunds - 20,000 other - 20,000 salaries
        expect(result.current).toEqual({ netProfit: 65_000, marketingCost: 60_000, loading: false, error: null });
        expect(result.current.netProfit).toBe(buildStatement(summary).netProfit);
        expect(queriesOn("get_finance_summary")[0].rpcArgs).toEqual({ _tenant_id: "shop-1", _from: "2026-11-01", _to: "2026-11-30" });
    });

    it("is loading, not the old period's profit, while a new period is read", async () => {
        let hold = false;
        respond((q) => {
            if (hold && q.target === "get_finance_summary") return new Promise(() => undefined);
            return { data: q.target === "get_cash_on_the_road" ? ROAD : financeSummaryFixture(), error: null };
        });
        const { result, rerender } = renderHook((range: { since: string; until: string }) => useNetProfitForRange(range), {
            wrapper: wrapperFor(newClient()),
            initialProps: { since: "2026-11-01", until: "2026-11-30" },
        });
        await waitFor(() => expect(result.current.loading).toBe(false));
        hold = true;
        rerender({ since: "2026-10-01", until: "2026-10-31" });
        expect(result.current.loading).toBe(true);
    });

    it("says when the database refuses the read", async () => {
        respond(() => ({ data: null, error: { message: "not allowed", code: "42501" } }));
        const { result } = renderHook(() => useNetProfitForRange({ since: "2026-11-01", until: "2026-11-30" }), { wrapper: wrapperFor(newClient()) });
        await waitFor(() => expect(result.current.error).toBe("not allowed"));
        expect(result.current.loading).toBe(false);
    });
});
