// The API answers with at most 1,000 rows and says nothing about the rest: a
// busy shop's counts and a creator's statement must still hold every order.
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const TENANT = "t1";
const PAGE = 1000;
const tables: Record<string, Array<Record<string, unknown>>> = {};

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: TENANT }) }));
vi.mock("@/lib/supabase", () => {
    /** Answers like the API: the asked range, never more than a page. */
    const read = (name: string) => {
        let rows = tables[name] ?? [];
        const query = {
            select: () => query,
            order: () => query,
            gte: () => query,
            eq: (column: string, value: unknown) => {
                rows = rows.filter((r) => !(column in r) || r[column] === value);
                return query;
            },
            range: async (from: number, to: number) => ({ data: rows.slice(from, Math.min(to + 1, from + PAGE)), error: null }),
            then: (done: (answer: { data: unknown; error: null }) => unknown) => Promise.resolve({ data: rows.slice(0, PAGE), error: null }).then(done),
        };
        return query;
    };
    return { supabase: { from: read, rpc: read } };
});

import { useBuilderOfferOrders } from "./use-offer-builder";
import { usePartnerStatement } from "./use-offer-codes";

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

beforeEach(() => {
    for (const name of Object.keys(tables)) delete tables[name];
});

describe("lists longer than one answer of the API", () => {
    it("counts every order an offer was on, once per order", async () => {
        tables.order_offers = Array.from({ length: 2300 }, (_, i) => ({ tenant_id: TENANT, offer_id: i < 2200 ? "ten" : "free", order_id: `o${i % 2200}` }));
        const { result } = renderHook(() => useBuilderOfferOrders(), { wrapper });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data?.get("ten")).toBe(2200);
        expect(result.current.data?.get("free")).toBe(100);
    });

    it("puts all of a creator's orders in the statement", async () => {
        tables.partner_statement_orders = Array.from({ length: 1500 }, (_, i) => ({
            order_id: `o${i}`, order_no: String(i), placed_at: "2026-12-20T10:00:00Z", delivered_at: null, code_id: "c1", outcome: "open", own_order: false, base: 1000, commission: 100,
        }));
        tables.partner_payments = [];
        const { result } = renderHook(() => usePartnerStatement("p1"), { wrapper });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data?.orders).toHaveLength(1500);
    });
});
