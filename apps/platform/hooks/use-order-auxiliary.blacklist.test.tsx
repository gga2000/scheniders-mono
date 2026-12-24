// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { resetRecording } from "@/lib/__fixtures__/recording-supabase";

const H = vi.hoisted(() => ({ sideRead: vi.fn<(name: string, tenantId: string) => Promise<unknown[]>>() }));

vi.mock("@/lib/side-read", () => ({ sideRead: H.sideRead }));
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

beforeEach(() => {
    resetRecording();
    H.sideRead.mockReset();
});

describe("the blocked list", () => {
    it("is read again by itself after one failed read", async () => {
        H.sideRead.mockRejectedValueOnce(new Error("fetch failed")).mockResolvedValue([blocked]);
        const hook = setup(2);
        await waitFor(() => expect(hook.result.current.isBlacklisted("07701234567")).toBe(true));
        expect(hook.result.current.blacklistFailed).toBe(false);
    });

    it("says it could not be loaded, and a retry brings the marks back", async () => {
        H.sideRead.mockRejectedValue(new Error("fetch failed"));
        const hook = setup(0);
        await waitFor(() => expect(hook.result.current.blacklistFailed).toBe(true));
        expect(hook.result.current.isBlacklisted("07701234567")).toBe(false);

        H.sideRead.mockResolvedValue([blocked]);
        act(() => hook.result.current.retryBlacklist());
        await waitFor(() => expect(hook.result.current.isBlacklisted("07701234567")).toBe(true));
        expect(hook.result.current.blacklistFailed).toBe(false);
    });

    it("marks a customer blocked here without waiting for the next read", async () => {
        const rows: unknown[] = [];
        H.sideRead.mockImplementation(async () => [...rows]);
        const hook = setup(0);
        await waitFor(() => expect(H.sideRead).toHaveBeenCalledTimes(1));
        rows.push(blocked);
        await act(() => hook.result.current.addToBlacklist("07701234567", "يرفض الطلبات"));
        await waitFor(() => expect(hook.result.current.getBlacklistEntry("07701234567")?.reason).toBe("يرفض الطلبات"));
    });
});
