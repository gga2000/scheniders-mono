// @vitest-environment jsdom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/lib/supabase";
import type { LabelPrintResult } from "@/lib/orders/print-order-label";

const auth = vi.hoisted(() => ({ tenantId: "t1", role: "admin", permissions: [] as string[] }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => auth }));
vi.mock("@/hooks/use-language", () => {
    const t = (key: string) => key;
    return { useLanguage: () => ({ t }) };
});
const toast = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
vi.mock("@/hooks/use-warm-when-quiet", () => ({ useWarmWhenQuiet: () => {} }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/report-error", () => ({ reportError }));
type Job = { onRecorded: (count: number) => void };
const printOrderLabel = vi.hoisted(() => vi.fn<(job: Job) => Promise<LabelPrintResult>>());
vi.mock("@/lib/orders/print-order-label", () => ({ printOrderLabel }));
const printWindow = { close: vi.fn() };
const openPrintWindow = vi.hoisted(() => vi.fn());
vi.mock("@/lib/print-window", () => ({ openPrintWindow }));

import { DISPATCH_QUEUE_KEY } from "@/hooks/use-dispatch-queue";
import { orderKeys } from "@/hooks/use-orders-query";
import { useOrderLabelPrint } from "./use-order-label-print";

const row = (over: Partial<Order> = {}) =>
    ({ id: "o1", order_id: "4261225001", customer_name: "نور", phone: "07700000001", city: "بغداد", address_details: "الكرادة", items: [{ name: "عطر", quantity: 1, price: 1 }], status: "confirmed", print_count: 0, version: 3, ...over }) as Order;

function setup() {
    const queryClient = new QueryClient();
    queryClient.setQueryData(orderKeys.lists(), [row(), row({ id: "o2" })]);
    const invalidated = vi.spyOn(queryClient, "invalidateQueries");
    const catchUpOrder = vi.fn(async () => {});
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    const { result, rerender } = renderHook(() => useOrderLabelPrint(catchUpOrder), { wrapper });
    const print = (order = row()) => act(async () => result.current?.(order));
    const counts = () => queryClient.getQueryData<Order[]>(orderKeys.lists())?.map((o) => o.print_count);
    return { result, rerender, print, counts, catchUpOrder, invalidated };
}

beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(auth, { role: "admin", permissions: [] });
    openPrintWindow.mockReturnValue(printWindow);
});

describe("«اطبع الوصل» on an order's card", () => {
    it("marks the card as printed and reads the order back, so its next change starts from the new version", async () => {
        printOrderLabel.mockImplementation(async ({ onRecorded }) => {
            onRecorded(1);
            return { kind: "printed", printCount: 1 };
        });
        const { print, counts, catchUpOrder, invalidated } = setup();
        await print();
        expect(counts()).toEqual([1, 0]);
        expect(catchUpOrder).toHaveBeenCalledWith("o1", "labelPrinted");
        expect(invalidated).toHaveBeenCalledWith({ queryKey: DISPATCH_QUEUE_KEY });
        expect(printWindow.close).not.toHaveBeenCalled();
        expect(toast.error).not.toHaveBeenCalled();
        expect(toast.warning).not.toHaveBeenCalled();
    });

    it("says that a printed label was not saved as printed", async () => {
        printOrderLabel.mockResolvedValue({ kind: "printed", printCount: 0, recordError: "timeout" });
        const { print, counts } = setup();
        await print();
        expect(counts()).toEqual([0, 0]);
        expect(toast.error).toHaveBeenCalledWith("printing.notRecordedTitle", "timeout");
    });

    it("closes its window and marks the card when a colleague had printed the label", async () => {
        printOrderLabel.mockResolvedValue({ kind: "printed_before", printCount: 1 });
        const { print, counts } = setup();
        await print();
        expect(printWindow.close).toHaveBeenCalled();
        expect(counts()).toEqual([1, 0]);
        expect(toast.warning).toHaveBeenCalledWith("orders.label.printedBeforeTitle", "orders.label.printedBeforeBody");
    });

    it("closes its window and reads the order back when it is no longer confirmed", async () => {
        printOrderLabel.mockResolvedValue({ kind: "not_confirmed" });
        const { print, catchUpOrder } = setup();
        await print();
        expect(printWindow.close).toHaveBeenCalled();
        expect(catchUpOrder).toHaveBeenCalledWith("o1", "labelRefused");
        expect(toast.warning).toHaveBeenCalledWith("printing.primeReason.not_confirmed", "orders.label.changedBody");
    });

    it("does not open a window for an order without a phone or address", async () => {
        const { print } = setup();
        await print(row({ address_details: "", city: "" }));
        expect(openPrintWindow).not.toHaveBeenCalled();
        expect(toast.warning).toHaveBeenCalledWith("orders.label.incompleteTitle", "orders.label.incompleteBody");
    });

    it("tells the merchant when the browser blocked the window, or the label could not be made", async () => {
        openPrintWindow.mockReturnValueOnce(null);
        const { print } = setup();
        await print();
        expect(printOrderLabel).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenLastCalledWith("printing.popupBlockedTitle", "printing.popupBlockedBody");

        const broken = new Error("line down");
        printOrderLabel.mockRejectedValueOnce(broken);
        await print();
        expect(printWindow.close).toHaveBeenCalled();
        expect(reportError).toHaveBeenCalledWith(broken);
        expect(toast.error).toHaveBeenLastCalledWith("orders.label.failedTitle", "orders.label.failedBody");
    });

    it("is not offered to someone who may not open the shipping desk", () => {
        Object.assign(auth, { role: "viewer", permissions: [] });
        expect(setup().result.current).toBeUndefined();
    });

    it("stays the same function from one render to the next, so the cards are not drawn again", () => {
        const { result, rerender } = setup();
        const first = result.current;
        rerender();
        expect(result.current).toBe(first);
    });
});
