/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

type Row = { id: string; order_id: string; status: string };
const ctx = {
    heldOrders: [] as Row[], filteredOrders: [], bulkUpdateStatus: vi.fn(), bulkReschedule: vi.fn(),
    bulkArchive: vi.fn(), bulkUnarchive: vi.fn(), bulkDelete: vi.fn(), createBatch: vi.fn(),
    ordersAreComplete: true, fetchOrders: vi.fn(),
};
vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => ctx }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/app/actions/deleted-orders", () => ({ restoreDeletedOrders: vi.fn() }));
// The courier export names its file after the store (Fermi B4).
vi.mock("@/hooks/chat/use-tenant-brand", () => ({ useTenantBrand: () => ({ name: "Store", logoUrl: null }) }));

const toastError = vi.fn();
const dismissToast = vi.fn();
vi.mock("@/hooks/use-toast", () => {
    const toast = Object.assign(vi.fn(), {
        loading: vi.fn(() => "toast-1"), error: (...a: unknown[]) => toastError(...a),
        success: vi.fn(), warning: vi.fn(),
    });
    return { toast, dismissToast: (...a: unknown[]) => dismissToast(...a), updateToast: vi.fn() };
});

import { toast } from "@/hooks/use-toast";
import { useOrderStore } from "@/store/use-order-store";
import { useOrderBulkOperations } from "./use-order-bulk-operations";

beforeEach(() => {
    vi.clearAllMocks();
    toastError.mockReset();
    dismissToast.mockReset();
    ctx.heldOrders = [];
    useOrderStore.getState().setSelectedOrders(new Set(["o1", "o2"]));
});

describe("bulk operations when the request throws", () => {
    it("archive clears its loading toast, reports the error and frees the bar", async () => {
        ctx.bulkArchive.mockRejectedValueOnce(new Error("offline"));
        const { result } = renderHook(() => useOrderBulkOperations());
        await act(async () => { await result.current.bulkActions.archive(); });
        expect(dismissToast).toHaveBeenCalledWith("toast-1");
        expect(toastError).toHaveBeenCalledWith("toast.archiveFailed", "offline");
        expect(result.current.isBulkProcessing).toBe(false);
    });

    it("delete closes its dialog, clears the toast and reports the error", async () => {
        ctx.bulkDelete.mockRejectedValueOnce(new Error("offline"));
        const { result } = renderHook(() => useOrderBulkOperations());
        await act(async () => { await result.current.executeDelete(); });
        expect(dismissToast).toHaveBeenCalledWith("toast-1");
        expect(toastError).toHaveBeenCalledWith("toast.deleteFailed", "offline");
        expect(result.current.isDeleting).toBe(false);
        expect(result.current.deleteConfirmOpen).toBe(false);
    });
});

describe("bulk archive", () => {
    it("says and undoes only what was really archived", async () => {
        ctx.bulkArchive.mockResolvedValueOnce({ success: true, archivedIds: ["o1"] });
        ctx.bulkUnarchive.mockResolvedValueOnce({ success: true });
        const { result } = renderHook(() => useOrderBulkOperations());
        await act(async () => { await result.current.bulkActions.archive(); });
        const [shown] = vi.mocked(toast).mock.calls[0];
        await act(async () => { shown.action?.onClick(); });
        expect(ctx.bulkUnarchive).toHaveBeenCalledWith(["o1"]);
    });

    it("leaves ticked the ones that could not be archived", async () => {
        ctx.bulkArchive.mockResolvedValueOnce({ success: true, archivedIds: ["o1"] });
        const { result } = renderHook(() => useOrderBulkOperations());
        await act(async () => { await result.current.bulkActions.archive(); });
        expect([...useOrderStore.getState().selectedOrders]).toEqual(["o2"]);
    });

    it("does not claim success when none was archived", async () => {
        ctx.bulkArchive.mockResolvedValueOnce({ success: true, archivedIds: [] });
        const { result } = renderHook(() => useOrderBulkOperations());
        await act(async () => { await result.current.bulkActions.archive(); });
        expect(toast).not.toHaveBeenCalled();
    });
});

describe("an order that changed after it was ticked", () => {
    const row = (id: string, status: string): Row => ({ id, order_id: id.toUpperCase(), status });
    const done = (ids: string[], failures: { id: string; error: unknown }[] = []) => ({
        success: failures.length === 0, count: ids.length, attempted: ids.length + failures.length,
        succeededIds: ids, failures, unchangedIds: [],
    });
    const ticked = () => [...useOrderStore.getState().selectedOrders];

    it("is unticked by name and the bulk action leaves it alone", async () => {
        ctx.heldOrders = [row("o1", "new"), row("o2", "new")];
        const { result, rerender } = renderHook(() => useOrderBulkOperations());
        ctx.heldOrders = [row("o1", "new"), row("o2", "cancelled")];
        act(() => rerender());
        expect(ticked()).toEqual(["o1"]);
        expect(vi.mocked(toast).mock.calls[0][0].title).toBe("bulkFail.unticked");

        ctx.bulkUpdateStatus.mockResolvedValueOnce(done(["o1"]));
        await act(async () => { await result.current.bulkActions.confirm(); });
        expect(ctx.bulkUpdateStatus.mock.calls[0][0]).toEqual(["o1"]);
    });

    it("closes the courier question when nothing is left ticked: it would mean the whole list", () => {
        ctx.heldOrders = [row("o1", "confirmed"), row("o2", "confirmed")];
        const { result, rerender } = renderHook(() => useOrderBulkOperations());
        act(() => result.current.setShipConfirmOpen(true));
        ctx.heldOrders = [row("o1", "cancelled"), row("o2", "cancelled")];
        act(() => rerender());
        expect(ticked()).toEqual([]);
        expect(result.current.shipConfirmOpen).toBe(false);
    });

    it("is not overwritten by the retry button of an earlier try", async () => {
        ctx.heldOrders = [row("o1", "new"), row("o2", "new")];
        const { result, rerender } = renderHook(() => useOrderBulkOperations());
        ctx.bulkUpdateStatus.mockResolvedValueOnce(done(["o1"], [{ id: "o2", error: new Error("CONFLICT_DETECTED") }]));
        await act(async () => { await result.current.bulkActions.confirm(); });
        expect(ticked()).toEqual(["o2"]);
        const retry = vi.mocked(toast).mock.calls[0][0].action;
        ctx.heldOrders = [row("o1", "confirmed"), row("o2", "cancelled")];
        act(() => rerender());
        await act(async () => { retry?.onClick(); });
        expect(ctx.bulkUpdateStatus).toHaveBeenCalledTimes(1);
    });

    it("a running action does not untick its own orders, and keeps what was ticked meanwhile", async () => {
        ctx.heldOrders = [row("o1", "new"), row("o2", "new"), row("o3", "new")];
        const { result, rerender } = renderHook(() => useOrderBulkOperations());
        ctx.bulkUpdateStatus.mockImplementationOnce(async () => {
            ctx.heldOrders = [row("o1", "confirmed"), row("o2", "confirmed"), row("o3", "new")];
            useOrderStore.getState().toggleOrderSelection("o3");
            rerender();
            return done(["o1", "o2"]);
        });
        await act(async () => { await result.current.bulkActions.confirm(); });
        expect(ticked()).toEqual(["o3"]);
        expect(vi.mocked(toast).mock.calls.some(([c]) => c.title === "bulkFail.unticked")).toBe(false);
    });
});
