import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { OrderWindow } from "@/lib/order-window";

/**
 * Production bug, 2026-10-12: the Confirmed chip read 1 over "No confirmed
 * orders". Filter state settles over two renders — a seed first, then the
 * merchant's saved filter — and the first fetch started with the SEED window.
 * The refetch for the real window then joined that in-flight request (React
 * Query only cancels a refetch when data already exists), so the cache held the
 * seed window, marked fresh.
 *
 * The rule pinned here: no fetch runs until filters have settled, and the first
 * one uses the settled window.
 */

const H = vi.hoisted(() => ({ findWindow: vi.fn(), findLatestUpdatedAt: vi.fn(), report: vi.fn(), tenantId: "tenant-1" as string | null }));

vi.mock("@/lib/repositories/order-repository", () => ({
    orderRepository: { findWindow: H.findWindow, findLatestUpdatedAt: H.findLatestUpdatedAt },
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: H.report }));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: { access_token: "t" }, clientReady: true, tenantId: H.tenantId, user: { id: "user-1" } }),
}));
vi.mock("@/app/actions/orders", () => ({ createOrderAction: vi.fn() }));

import { useOrdersQuery } from "./use-orders-query";
import { setBookStorageForTests, writePersistedBook, type BookStorage } from "@/lib/orders/persisted-book";
import type { Order } from "@/types/order";

function memoryStorage(): BookStorage {
    const map = new Map<string, unknown>();
    return {
        get: async (k) => structuredClone(map.get(k)),
        set: async (k, v) => { map.set(k, structuredClone(v)); },
        del: async (k) => { map.delete(k); },
        keys: async () => [...map.keys()],
    };
}

const TODAY = { fromInstant: Date.parse("2026-10-11T21:00:00.000Z"), toInstant: Date.parse("2026-10-12T20:59:59.999Z"), fromDay: "2026-10-12", toDay: "2026-10-12" } satisfies NonNullable<OrderWindow>;

function wrapper() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
}

beforeEach(() => {
    H.findWindow.mockReset();
    H.findWindow.mockResolvedValue([]);
    H.findLatestUpdatedAt.mockReset();
    H.findLatestUpdatedAt.mockResolvedValue("2026-10-12T09:00:00.000Z");
    H.report.mockReset();
    H.tenantId = "tenant-1";
    setBookStorageForTests(memoryStorage());
});

describe("useOrdersQuery window gating", () => {
    it("does not fetch the seed window, and fetches the settled window once", async () => {
        const { rerender } = renderHook(
            ({ window, settled }: { window: OrderWindow; settled: boolean }) => useOrdersQuery(window, settled),
            { wrapper: wrapper(), initialProps: { window: TODAY as OrderWindow, settled: false } },
        );

        // The seed (Today) is on screen in filter state but must not be fetched.
        await new Promise((r) => setTimeout(r, 20));
        expect(H.findWindow).not.toHaveBeenCalled();

        // The saved filter arrives: All Orders.
        rerender({ window: null, settled: true });

        await waitFor(() => expect(H.findWindow).toHaveBeenCalled());
        expect(H.findWindow).toHaveBeenCalledTimes(1);
        expect(H.findWindow).toHaveBeenCalledWith("tenant-1", null, { onPreview: expect.any(Function), trace: "list" });
    });

    it("refuses a saved book of a different window", async () => {
        await writePersistedBook({
            userId: "user-1", tenantId: "tenant-1", windowKey: `${TODAY.fromInstant}-${TODAY.toInstant}`,
            rows: [{ id: "today-row", tenant_id: "tenant-1", status: "new" } as unknown as Order], mark: null, savedAt: Date.now(),
        });

        const { result } = renderHook(() => useOrdersQuery(null, true), { wrapper: wrapper() });

        await waitFor(() => expect(H.findWindow).toHaveBeenCalledWith("tenant-1", null, { onPreview: expect.any(Function), trace: "list" }));
        await waitFor(() => expect(result.current.data).toEqual([]));
    });

    it("does not fetch until the active tenant is known", async () => {
        // RLS alone would return every tenant the user belongs to; the list is
        // one tenant's book, so with no tenant there is nothing to ask for.
        H.tenantId = null;
        renderHook(() => useOrdersQuery(null, true), { wrapper: wrapper() });
        await new Promise((r) => setTimeout(r, 20));
        expect(H.findWindow).not.toHaveBeenCalled();
    });

    it.each([
        ["no answer on a weak line", { message: "AbortError: Supabase request timed out after 10s", code: "20" }, 0],
        ["a refusal", { message: "permission denied for table orders", code: "42501" }, 1],
    ])("still loads the list when its mark got %s, and reports only a refusal", async (_what, error, reports) => {
        H.findLatestUpdatedAt.mockRejectedValue(error);
        const { result } = renderHook(() => useOrdersQuery(null, true), { wrapper: wrapper() });
        await waitFor(() => expect(result.current.data).toEqual([]));
        expect(H.report).toHaveBeenCalledTimes(reports);
    });
});
