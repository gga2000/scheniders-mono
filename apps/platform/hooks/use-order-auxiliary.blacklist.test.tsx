// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ user: { id: "u1", email: "a@b.co" }, profile: null, tenantId: "tenant-1" }),
}));
vi.mock("@/hooks/orders-list-coverage", () => ({ useOrdersListSettledOnce: () => false }));
vi.mock("@/hooks/use-customer-order-counts", () => ({ useCustomerOrderCounts: () => undefined }));

import { useOrderAuxiliary } from "./use-order-auxiliary";

const blocked = { phone: "+9647701234567", reason: "يرفض الطلبات", notes: null, added_by: null };

function setup(retry: number) {
    const client = new QueryClient({ defaultOptions: { queries: { retry, retryDelay: 0 } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook(() => useOrderAuxiliary({ orders: [], archivedOrders: [], searchOrders: null }), { wrapper });
}

beforeEach(resetRecording);

describe("the blocked list", () => {
    it("is read again by itself after one failed read", async () => {
        let reads = 0;
        respond(() => (reads++ === 0 ? { data: null, error: { message: "fetch failed" } } : { data: [blocked], error: null }));
        const hook = setup(2);
        await waitFor(() => expect(hook.result.current.isBlacklisted("07701234567")).toBe(true));
        expect(hook.result.current.blacklistFailed).toBe(false);
    });

    it("says it could not be loaded, and a retry brings the marks back", async () => {
        respond(() => ({ data: null, error: { message: "fetch failed" } }));
        const hook = setup(0);
        await waitFor(() => expect(hook.result.current.blacklistFailed).toBe(true));
        expect(hook.result.current.isBlacklisted("07701234567")).toBe(false);

        respond(() => ({ data: [blocked], error: null }));
        act(() => hook.result.current.retryBlacklist());
        await waitFor(() => expect(hook.result.current.isBlacklisted("07701234567")).toBe(true));
        expect(hook.result.current.blacklistFailed).toBe(false);
    });

    it("marks a customer blocked here without waiting for the next read", async () => {
        const rows: unknown[] = [];
        respond(() => ({ data: [...rows], error: null }));
        const hook = setup(0);
        await waitFor(() => expect(queriesOn("blacklist")).toHaveLength(1));
        rows.push(blocked);
        await act(() => hook.result.current.addToBlacklist("07701234567", "يرفض الطلبات"));
        await waitFor(() => expect(hook.result.current.getBlacklistEntry("07701234567")?.reason).toBe("يرفض الطلبات"));
    });
});
