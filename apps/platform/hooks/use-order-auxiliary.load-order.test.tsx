// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const H = vi.hoisted(() => ({ listSettled: false, sideRead: vi.fn(async (_name: string, _tenantId: string) => []) }));

vi.mock("@/lib/side-read", () => ({ sideRead: H.sideRead }));
vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ user: { id: "u1" }, profile: null, tenantId: "tenant-1", session: { access_token: "t" }, clientReady: true }),
}));
vi.mock("@/hooks/orders-list-coverage", () => ({
    useOrdersListSettledOnce: () => H.listSettled,
}));
vi.mock("@/hooks/use-customer-order-counts", () => ({ useCustomerOrderCounts: () => undefined }));

import { useOrderAuxiliary } from "./use-order-auxiliary";

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

beforeEach(() => H.sideRead.mockClear());

describe("useOrderAuxiliary load order", () => {
    it("reads the blacklist with the tenant, and templates only once the list is in", async () => {
        H.listSettled = false;
        const hook = renderHook(() => useOrderAuxiliary({ orders: [], archivedOrders: [], searchOrders: null }), { wrapper });

        await waitFor(() => expect(H.sideRead.mock.calls).toEqual([["blacklist", "tenant-1"]]));

        H.listSettled = true;
        hook.rerender();
        await waitFor(() => expect(H.sideRead.mock.calls).toEqual([["blacklist", "tenant-1"], ["messageTemplates", "tenant-1"]]));
    });
});
