// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SHOP_IDENTITY_COLUMNS } from "@scheniders/shared";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "t1" }) }));

import { savedSaleOf, saleErrorOf, useTillStoreName } from "./use-till";

// The till receipt header names the store as its storefront does: a shop
// that signed up as "lm" and saved «بيت الحقائب» prints «بيت الحقائب».

afterEach(() => resetRecording());

function storeName(row: Record<string, string | null>) {
    respond(() => ({ data: row, error: null }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
    return renderHook(() => useTillStoreName(), { wrapper });
}

describe("useTillStoreName", () => {
    it("prints the name the live store shows, not the sign-up name", async () => {
        const { result } = storeName({ business_name: "lm", identity_name: "بيت الحقائب", slug: "lm" });
        await waitFor(() => expect(result.current.data).toBe("بيت الحقائب"));
        expect(queriesOn("tenants")[0].ops).toContainEqual({ op: "select", args: [`${SHOP_IDENTITY_COLUMNS}, slug`] });
    });

    it("falls back to the sign-up name, then the store's address", async () => {
        const signUp = storeName({ business_name: "متجر نور", identity_name: null, slug: "noor" });
        await waitFor(() => expect(signUp.result.current.data).toBe("متجر نور"));

        const slugOnly = storeName({ business_name: "  ", identity_name: null, slug: "noor" });
        await waitFor(() => expect(slugOnly.result.current.data).toBe("noor"));
    });
});

describe("a changed sale sent again after a lost answer (PT-11)", () => {
    const refusal = { message: "sale_already_saved", code: "23505", details: '{"order_id": "SH-12", "total": 25000}' };

    it("is told apart from a sale that did not save, with the order that did", () => {
        expect(saleErrorOf(refusal)).toBe("already_saved");
        expect(savedSaleOf(refusal)).toEqual({ order_id: "SH-12", total: 25000 });
    });

    it("names no order when the answer carries none", () => {
        expect(savedSaleOf({ message: "sale_already_saved", details: "Key exists." })).toBeNull();
        expect(savedSaleOf(new Error("x"))).toBeNull();
    });
});
