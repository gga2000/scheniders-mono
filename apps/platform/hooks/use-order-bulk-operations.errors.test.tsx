/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

const ctx = {
    orders: [], filteredOrders: [], bulkUpdateStatus: vi.fn(), bulkReschedule: vi.fn(),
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

    it("does not claim success when none was archived", async () => {
        ctx.bulkArchive.mockResolvedValueOnce({ success: true, archivedIds: [] });
        const { result } = renderHook(() => useOrderBulkOperations());
        await act(async () => { await result.current.bulkActions.archive(); });
        expect(toast).not.toHaveBeenCalled();
    });
});
