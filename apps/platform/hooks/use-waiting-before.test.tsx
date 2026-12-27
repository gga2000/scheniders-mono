// @vitest-environment jsdom
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Order } from "@/types/order";

const api = vi.hoisted(() => ({ sideRead: vi.fn(), findByIds: vi.fn() }));
vi.mock("@/lib/side-read", () => ({ sideRead: api.sideRead }));
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { findByIds: api.findByIds } }));
vi.mock("@/hooks/orders-list-coverage", async (original) => ({
    ...(await original<typeof import("@/hooks/orders-list-coverage")>()),
    useOrdersListSettledOnce: () => true,
}));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: {}, clientReady: true, tenantId: "shop-1", user: { id: "u-1" } }),
}));

import { orderKeys, patchRow } from "@/hooks/use-orders-query";
import { useWaitingBeforeCount, useWaitingBeforeList, useWaitingBeforePending } from "./use-waiting-before";

const order = (id: string, status: Order["status"] = "new"): Order => ({ id, status, scheduled_date: null, customer_name: `name-${id}`, version: 1 } as Order);
const NO_LIVE: Order[] = [];

function setup(open: boolean, live: Order[] = NO_LIVE) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const view = renderHook(({ on }) => ({
        count: useWaitingBeforeCount(),
        list: useWaitingBeforeList(on, live),
        pending: useWaitingBeforePending(on),
    }), { wrapper, initialProps: { on: open } });
    return { client, ...view };
}

describe("the orders waiting from before today", () => {
    beforeEach(() => {
        api.sideRead.mockReset().mockResolvedValue([
            { id: "b", status: "new", scheduled_date: null },
            { id: "a", status: "contacted", scheduled_date: null },
        ]);
        api.findByIds.mockReset().mockResolvedValue([order("a", "contacted"), order("b")]);
    });

    it("counts them without reading a row until the list is opened", async () => {
        const { result, rerender } = setup(false);
        await waitFor(() => expect(result.current.count).toBe(2));
        expect(result.current).toMatchObject({ list: { shown: null, read: [] }, pending: false });
        expect(api.findByIds).not.toHaveBeenCalled();

        rerender({ on: true });
        expect(result.current).toMatchObject({ list: { shown: [] }, pending: true });
        await waitFor(() => expect(result.current.list.shown?.map((o) => o.id)).toEqual(["b", "a"]));
        expect(result.current.pending).toBe(false);
        expect(api.findByIds).toHaveBeenCalledWith("shop-1", ["a", "b"]);
    });

    it("lets go of an order the moment it is answered, without reading the rest again", async () => {
        const { client, result } = setup(true);
        await waitFor(() => expect(result.current.list.shown).toHaveLength(2));
        // What the status change writes into every cached list once the server has answered.
        act(() => {
            client.setQueriesData<Order[]>({ queryKey: orderKeys.lists() }, (rows) => patchRow(rows, { ...order("b", "confirmed"), version: 2 }));
        });
        await waitFor(() => expect(result.current.list.shown?.map((o) => o.id)).toEqual(["a"]));
        expect(result.current.count).toBe(1);
        // Still held, so a tick left on it is seen to have changed.
        expect(result.current.list.read.map((o) => `${o.id} ${o.status}`)).toEqual(["b confirmed", "a contacted"]);
        expect(api.findByIds).toHaveBeenCalledTimes(1);
    });

    it("lets go of an order postponed to a later day", async () => {
        const { client, result } = setup(true);
        await waitFor(() => expect(result.current.list.shown).toHaveLength(2));
        act(() => {
            client.setQueriesData<Order[]>({ queryKey: orderKeys.lists() }, (rows) => patchRow(rows, { ...order("a", "contacted"), scheduled_date: "2999-01-01", version: 2 }));
        });
        await waitFor(() => expect(result.current.list.shown?.map((o) => o.id)).toEqual(["b"]));
        expect(result.current.count).toBe(1);
    });

    it("shows the list's own copy of an order it already holds", async () => {
        const { result } = setup(true, [{ ...order("a", "contacted"), customer_name: "edited" }]);
        await waitFor(() => expect(result.current.list.shown).toHaveLength(2));
        expect(result.current.list.shown?.map((o) => o.customer_name)).toEqual(["name-b", "edited"]);
    });

    it("is done, not loading, when nothing waits", async () => {
        api.sideRead.mockResolvedValue([]);
        const { result } = setup(true);
        await waitFor(() => expect(result.current.pending).toBe(false));
        expect(result.current).toMatchObject({ count: 0, list: { shown: [] } });
        expect(api.findByIds).not.toHaveBeenCalled();
    });
});
