// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, cleanup } from "@testing-library/react";

vi.mock("@/lib/supabase", () => ({
    supabase: { rpc: async () => ({ data: [], error: null }) },
}));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: { user: { id: "u1" } }, clientReady: true, tenantId: "t1" }),
}));

import { productKeys } from "./use-products-query";
import { useStockTodayQuery } from "./use-stock-today-query";

/** How the stock-today read is set up for one screen. */
function readFor(enabled: boolean, options?: { live?: boolean }) {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
    renderHook(() => useStockTodayQuery(enabled, options), { wrapper });
    const query = client.getQueryCache().find({ queryKey: [...productKeys.all, "stock-today", "t1"] });
    return query?.observers[0]?.options;
}

afterEach(cleanup);

describe("useStockTodayQuery", () => {
    it("keeps the stock-today dialog current: every 30 seconds, on focus and on reconnect", () => {
        expect(readFor(true)).toMatchObject({ refetchInterval: 30_000, refetchOnWindowFocus: true, refetchOnReconnect: true });
    });

    it("reads once per open for the stock count, so its columns never change while the merchant types", () => {
        expect(readFor(true, { live: false })).toMatchObject({
            enabled: true,
            refetchInterval: false,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
        });
    });

    it("reads nothing while the screen is closed", () => {
        expect(readFor(false, { live: false })).toMatchObject({ enabled: false, refetchInterval: false });
    });
});
