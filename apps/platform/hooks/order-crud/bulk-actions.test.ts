import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { Order } from "@/types/order";

const H = vi.hoisted(() => ({ bulk: vi.fn(), warning: vi.fn(), not: vi.fn(), archived: [] as string[] }));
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
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { bulkUpdateStatus: H.bulk } }));

import { createBulkActions } from "./bulk-actions";

const order = (id: string, over: Partial<Order>) => ({ id, order_id: id, version: 1, status: "in_transit", ...over }) as unknown as Order;

const actions = (orders: Order[]) => createBulkActions({
    orders, tenantId: "t1", session: null,
    authRef: { current: { user: null, profile: null, session: null } },
    tRef: { current: (k: string) => k },
    queryClient: new QueryClient(),
    optimisticUpdate: vi.fn(),
});

beforeEach(() => {
    H.bulk.mockReset().mockImplementation(async (ids: string[]) => ({
        successfulOperations: ids.map((id) => ({ id, order: { id } })), failedOperations: [],
    }));
});

const calls = () => H.bulk.mock.calls.map(([ids, status, , , , , hooks]) => ({ ids, status, keepReason: hooks.keepReason }));

describe("bulkUpdateStatus", () => {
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

describe("bulkArchive", () => {
    it("leaves confirmed and shipped orders in the list and says why", async () => {
        H.archived = ["done"];
        const result = await actions([order("done", { status: "completed" }), order("held", { status: "confirmed" })]).bulkArchive(["done", "held"]);
        expect(H.not).toHaveBeenCalledWith("status", "in", "(confirmed,in_transit,return_pending)");
        expect(result).toEqual({ success: true, archivedIds: ["done"] });
        expect(H.warning).toHaveBeenCalledWith("orders.toast.notArchived", "orders.toast.notArchivedOpen");
    });
});
