import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/**
 * The tenant_members SELECT policy returns the rows of every shop the caller
 * belongs to, so the team list filters to the current shop itself: a member
 * of two shops sees only this shop's team in the directory, the @mention
 * picker and «Online now».
 */

const SHOP_A = "10000000-0000-4000-8000-00000000000a";
const SHOP_B = "10000000-0000-4000-8000-00000000000b";

const H = vi.hoisted(() => ({
    auth: { user: { id: "u-me" } as { id: string } | null, tenantId: "10000000-0000-4000-8000-00000000000a" as string | null },
    reads: [] as Array<Record<string, unknown>>,
    // What RLS returns: both shops' members.
    rows: [
        { tenant_id: "10000000-0000-4000-8000-00000000000a", user_id: "u-sara", status: "active", user_profiles: { display_name: "Sara", avatar_url: null, role: "employee" } },
        { tenant_id: "10000000-0000-4000-8000-00000000000b", user_id: "u-zaid", status: "active", user_profiles: { display_name: "Zaid", avatar_url: null, role: "admin" } },
    ],
}));

vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: () => {
            const filters: Record<string, unknown> = {};
            const chain = {
                select: () => chain,
                eq: (column: string, value: unknown) => {
                    filters[column] = value;
                    return chain;
                },
                then: (resolve: (r: { data: unknown; error: null }) => unknown) => {
                    H.reads.push({ ...filters });
                    const data = H.rows.filter((r) => Object.entries(filters).every(([k, v]) => r[k as keyof typeof r] === v));
                    return Promise.resolve({ data, error: null }).then(resolve);
                },
            };
            return chain;
        },
    },
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => H.auth }));

import { useTenantMembers } from "./use-tenant-members";

function setup() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    return { qc, ...renderHook(() => useTenantMembers(), { wrapper }) };
}

beforeEach(() => {
    H.reads = [];
    H.auth.user = { id: "u-me" };
    H.auth.tenantId = SHOP_A;
});

describe("useTenantMembers", () => {
    it("lists only the current shop's members for a member of two shops", async () => {
        const { result } = setup();
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(H.reads).toEqual([{ tenant_id: SHOP_A, status: "active" }]);
        expect(result.current.data?.map((m) => m.user_id)).toEqual(["u-sara"]);
    });

    it("keeps each shop's team under its own cache key", async () => {
        const { result, rerender, qc } = setup();
        await waitFor(() => expect(result.current.data?.map((m) => m.user_id)).toEqual(["u-sara"]));
        H.auth.tenantId = SHOP_B;
        rerender();
        await waitFor(() => expect(result.current.data?.map((m) => m.user_id)).toEqual(["u-zaid"]));
        expect(qc.getQueryData(["chat", "tenant-members", SHOP_A])).toEqual([expect.objectContaining({ user_id: "u-sara" })]);
        expect(qc.getQueryData(["chat", "tenant-members", SHOP_B])).toEqual([expect.objectContaining({ user_id: "u-zaid" })]);
    });

    it("does not read until the shop is known", async () => {
        H.auth.tenantId = null;
        const { result } = setup();
        await new Promise((r) => setTimeout(r, 20));
        expect(H.reads).toEqual([]);
        expect(result.current.data).toBeUndefined();
        expect(result.current.fetchStatus).toBe("idle");
    });
});
