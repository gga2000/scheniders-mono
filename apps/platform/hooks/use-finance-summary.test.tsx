import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { financeSummaryFixture } from "@/lib/finance/__fixtures__/finance-summary";

const ROAD = {
    in_transit: { count: 7, amount: 165_000 },
    stuck: { count: 3, amount: 80_000 },
    parcels: [{ id: "p1", amount: 0, since: "2026-11-01T09:00:00+00:00" }],
    prime_held: { parcels: 0, collected: 0, fee: 0 },
};

const rpc = vi.fn((name: string, args: Record<string, unknown>) => {
    if (name === "get_finance_summary") return Promise.resolve({ data: financeSummaryFixture({ from: String(args._from), to: String(args._to) }), error: null });
    if (name === "get_cash_on_the_road") return Promise.resolve({ data: ROAD, error: null });
    return Promise.resolve({ data: null, error: { message: `unknown rpc ${name}` } });
});

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop-1" }) }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: (name: string, args: Record<string, unknown>) => rpc(name, args) } }));

import { useFinanceSummary } from "./use-finance-summary";

describe("useFinanceSummary", () => {
    it("reads the road once for the period and its comparison, and lays it over both", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        const { result } = renderHook(
            () => useFinanceSummary({ startDate: "2026-11-01", endDate: "2026-11-30" }, { startDate: "2026-10-01", endDate: "2026-10-31" }),
            { wrapper },
        );
        await waitFor(() => expect(result.current.current.data && result.current.previous?.data).toBeTruthy());

        expect(rpc.mock.calls.filter(([name]) => name === "get_finance_summary")).toHaveLength(2);
        expect(rpc.mock.calls.filter(([name]) => name === "get_cash_on_the_road")).toHaveLength(1);
        expect(result.current.current.data?.cash.in_transit).toEqual(ROAD.in_transit);
        expect(result.current.previous?.data?.cash.in_transit).toEqual(ROAD.in_transit);
    });
});
