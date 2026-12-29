import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { Order } from "@/types/order";

const H = vi.hoisted(() => ({ bulk: vi.fn(), warning: vi.fn(), not: vi.fn(), archived: [] as string[], reschedule: vi.fn(), catchUp: vi.fn() }));
vi.mock("@/lib/supabase", () => {
    const query = {
        update: () => query,
        in: () => query,
        not: (...a: unknown[]) => (H.not(...a), query),
        select: () => Promise.resolve({ data: H.archived.map((id) => ({ id })), error: null }),
    };
    return { supabase: { from: () => query } };
});
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { warning: H.warning, error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/lib/activity-logger", () => ({ activityLogger: { log: vi.fn() } }));
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { bulkUpdateStatus: H.bulk, bulkUpdateScheduledDate: H.reschedule } }));

vi.mock("@/hooks/use-orders-query", () => ({ orderKeys: { lists: () => ["orders", "list"] }, waitingBeforeKeys: { all: ["orders", "list", "waiting"] }, catchUpAfterOwnWrite: H.catchUp }));

import { createBulkActions } from "./bulk-actions";

const order = (id: string, over: Partial<Order>) => ({ id, order_id: id, version: 1, status: "in_transit", ...over }) as unknown as Order;

const actions = (orders: Order[], queryClient = new QueryClient(), realReason = (error: unknown) => error) => createBulkActions({
    orders, tenantId: "t1", session: null,
    authRef: { current: { user: null, profile: null, session: null } },
    tRef: { current: (k: string) => k },
    realReason,
    queryClient,
    catchUpRef: { current: new Map() },
    optimisticUpdate: (update) => queryClient.setQueryData<Order[]>(["orders", "list"], (old) => old && update(old)),
});

beforeEach(() => {
    H.catchUp.mockReset().mockResolvedValue(undefined);
    H.bulk.mockReset().mockImplementation(async (ids: string[]) => ({
        successfulOperations: ids.map((id) => ({ id, order: { id } })), failedOperations: [],
    }));
});

const calls = () => H.bulk.mock.calls.map(([ids, status, , , , , hooks]) => ({ ids, status, keepReason: hooks.keepReason }));

describe("bulkUpdateStatus", () => {
    it("gives each failure its real reason", async () => {
        H.bulk.mockResolvedValue({ successfulOperations: [], failedOperations: [{ id: "a", error: "raw" }] });
        const result = await actions([order("a", {})], new QueryClient(), (error) => `real: ${String(error)}`).bulkUpdateStatus(["a"], "confirmed");
        expect(result.failures).toEqual([{ id: "a", error: "real: raw" }]);
    });

    it("closes a refund as refund_delivered next to delivered sales", async () => {
        const result = await actions([order("sale", {}), order("rtn", { is_return: true })]).bulkUpdateStatus(["sale", "rtn"], "delivered");
        expect(calls()).toEqual([
            { ids: ["sale"], status: "delivered", keepReason: false },
            { ids: ["rtn"], status: "refund_delivered", keepReason: true },
        ]);
        expect(result).toMatchObject({ success: true, count: 2, attempted: 2, unchangedIds: [] });
    });

    it("skips orders already in the target status", async () => {
        const result = await actions([order("a", { status: "delivered" }), order("b", {}), order("r", { is_return: true, status: "refund_delivered" })])
            .bulkUpdateStatus(["a", "b", "r"], "delivered");
        expect(calls().flatMap((c) => c.ids)).toEqual(["b"]);
        expect(result).toMatchObject({ success: true, count: 1, attempted: 1, unchangedIds: ["a", "r"] });
    });

    it("counts progress over the whole selection", async () => {
        H.bulk.mockImplementation(async (ids: string[], _s, _r, _b, _a, _v, hooks) => {
            hooks.onProgress({ done: ids.length, total: ids.length, succeeded: ids.length, failed: 0 });
            return { successfulOperations: ids.map((id) => ({ id, order: { id } })), failedOperations: [] };
        });
        const onProgress = vi.fn();
        await actions([order("sale", {}), order("rtn", { is_return: true })]).bulkUpdateStatus(["sale", "rtn"], "delivered", { onProgress });
        expect(onProgress.mock.calls.map(([p]) => p)).toEqual([
            { done: 1, total: 2, succeeded: 1, failed: 0 },
            { done: 2, total: 2, succeeded: 2, failed: 0 },
        ]);
    });
});

describe("a second bulk change right after the first", () => {
    // The database writes the order twice in one move: the answer says 2, the row is at 3.
    const setup = () => {
        const client = new QueryClient();
        const rows = [order("a", { status: "new" }), order("b", { status: "new" })];
        client.setQueryData(["orders", "list"], rows);
        const written = async (ids: string[]) => ({
            successfulOperations: ids.map((id) => ({ id, order: order(id, { version: 2, status: "confirmed", updated_at: "2026-12-24T10:00:00Z" }) })),
            failedOperations: [],
        });
        H.bulk.mockImplementation(written);
        H.reschedule.mockReset().mockImplementation(written);
        let land = () => {};
        H.catchUp.mockImplementationOnce(() => new Promise<void>((done) => {
            land = () => {
                client.setQueryData<Order[]>(["orders", "list"], (old) => old?.map((o) => ({ ...o, version: 3 })));
                done();
            };
        }));
        return { bulk: actions(rows, client), land: () => land() };
    };

    it("waits for the rows' final version, so it is not refused as someone else's change", async () => {
        const { bulk, land } = setup();
        await bulk.bulkUpdateStatus(["a", "b"], "confirmed");
        expect(H.catchUp).toHaveBeenCalledWith(expect.anything(), "t1", { source: "bulkStatus", since: "2026-12-24T10:00:00Z" });

        const second = bulk.bulkUpdateStatus(["a", "b"], "in_transit");
        await new Promise((r) => setTimeout(r, 0));
        expect(H.bulk).toHaveBeenCalledTimes(1);
        land();
        await second;
        expect(H.bulk.mock.calls[1][5]).toEqual({ a: 3, b: 3 });
    });

    it("does the same after moving orders to another day", async () => {
        const { bulk, land } = setup();
        await bulk.bulkReschedule(["a", "b"], "2026-12-26");
        const second = bulk.bulkUpdateStatus(["a", "b"], "in_transit");
        land();
        await second;
        expect(H.bulk.mock.calls[0][5]).toEqual({ a: 3, b: 3 });
    });

    it("asks for nothing when no order changed", async () => {
        H.bulk.mockResolvedValue({ successfulOperations: [], failedOperations: [{ id: "a", error: new Error("x") }] });
        await actions([order("a", {})]).bulkUpdateStatus(["a"], "delivered", { notify: false });
        expect(H.catchUp).not.toHaveBeenCalled();
    });
});

describe("bulkArchive", () => {
    it("leaves confirmed and shipped orders in the list and says why", async () => {
        H.archived = ["done"];
        const result = await actions([order("done", { status: "completed" }), order("held", { status: "confirmed" })]).bulkArchive(["done", "held"]);
        expect(H.not).toHaveBeenCalledWith("status", "in", "(confirmed,in_transit,return_pending)");
        expect(result).toEqual({ success: true, archivedIds: ["done"] });
        expect(H.warning).toHaveBeenCalledWith("orders.toast.notArchived", "orders.toast.notArchivedOpen");
    });

    it("takes them out of the list and out of the orders still waiting", async () => {
        H.archived = ["old"];
        const queryClient = new QueryClient();
        const rows = [order("old", { status: "new" }), order("other", { status: "new" })];
        queryClient.setQueryData(["orders", "list"], rows);
        queryClient.setQueryData(["orders", "list", "waiting", "t1"], rows);
        await actions(rows, queryClient).bulkArchive(["old"]);
        expect(queryClient.getQueryData(["orders", "list"])).toEqual([rows[1]]);
        expect(queryClient.getQueryData(["orders", "list", "waiting", "t1"])).toEqual([rows[1]]);
    });
});
