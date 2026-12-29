// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { Order } from "@/lib/supabase";
import type { PrimeSendResult } from "@/hooks/use-prime-link";
import { resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

// Order path audit E3: the desk shipped an order a colleague had cancelled a
// moment before: it got a label, a line in the Excel file, and went from
// cancelled to in transit.

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
const downloadLabelPdf = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/pdf-download", () => ({ downloadLabelPdf }));
vi.mock("@/lib/after-sale/label-pickups", () => ({ loadAfterSalePickups: vi.fn(async () => new Map()) }));
vi.mock("@/lib/shipping-labels", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/shipping-labels")>()),
    shippingLabelsDocument: (orders: Order[]) => orders.map((o) => o.id).join(","),
}));

import { useDispatchRun } from "./use-dispatch-run";

type RunOptions = Parameters<typeof useDispatchRun>[0];
type Linked = Extract<PrimeSendResult, { connected: true }>;

const order = (id: string, over: Partial<Order> = {}): Order =>
    ({
        id,
        order_id: `10${id}`,
        customer_name: "x",
        phone: "07700000002",
        city: "Baghdad",
        address_details: "Karrada",
        items: [{ name: "Bag", quantity: 1, price: 1 }],
        price: 35000,
        status: "confirmed",
        is_test: false,
        ...over,
    }) as Order;

/** `reads` is what each look at the statuses finds, in turn; the last one repeats. */
function setup(reads: Record<string, string>[], answer?: Partial<Linked>) {
    let read = 0;
    respond((query) => {
        if (query.target !== "orders") return { data: [], error: null };
        const statuses = reads[Math.min(read++, reads.length - 1)];
        return { data: Object.entries(statuses).map(([id, status]) => ({ id, status })), error: null };
    });
    const printing = {
        recordPrint: vi.fn(async () => ({ success: true })),
        downloadPrimeFile: vi.fn<(orders: Order[], name: string) => Promise<{ success: boolean }>>(async () => ({ success: true })),
        recordPrimeRun: vi.fn<(orders: Order[]) => Promise<boolean>>(async () => true),
    };
    const send = vi.fn(async (ids: string[]) => ({ connected: true, sent: ids.map((orderId) => ({ orderId, caseId: 1 })), skipped: [], failed: [], ...answer }));
    const bulkUpdateStatus = vi.fn(async (ids: string[]) => ({ count: ids.length, succeededIds: ids }));
    const onMoved = vi.fn<(ids: string[]) => void>();
    const { result } = renderHook(() =>
        useDispatchRun({
            printing: printing as unknown as RunOptions["printing"],
            bulkUpdateStatus,
            prime: { connected: answer !== undefined, send } as unknown as RunOptions["prime"],
            labelBrand: {} as RunOptions["labelBrand"],
            withPrime: true,
        }),
    );
    const ship = async (orders: Order[]) => {
        let done = false;
        await act(async () => {
            done = await result.current.ship(orders, { moveToTransit: true, onMoved });
        });
        return done;
    };
    return { ship, printing, send, bulkUpdateStatus, onMoved, result };
}

const idsOf = (orders: Order[]) => orders.map((o) => o.id);

beforeEach(() => {
    vi.clearAllMocks();
    resetRecording();
});

describe("orders that must not ship", () => {
    it.each(["not_confirmed", "not_found", "prime_closed"] as const)("one Prime's route refused as %s is in neither the Excel file nor the move, and is named", async (reason) => {
        const run = setup([{ "1": "confirmed", "2": "confirmed", "3": "confirmed" }], {
            sent: [{ orderId: "1", caseId: 9 }],
            failed: [{ orderId: "2", reason }, { orderId: "3", reason: "bad_phone" }],
        });
        expect(await run.ship([order("1"), order("2"), order("3")])).toBe(true);

        expect(idsOf(run.printing.downloadPrimeFile.mock.calls[0][0])).toEqual(["3"]);
        expect(run.bulkUpdateStatus).toHaveBeenCalledWith(["1", "3"], "in_transit");
        expect(idsOf(run.printing.recordPrimeRun.mock.calls[0][0])).toEqual(["1", "3"]);
        expect(toast.warning).toHaveBeenCalledWith("printing.leftOutTitle", `printing.primeReason.${reason}: 102`);
    });

    it("one cancelled while the desk was open gets no label, no file and no move", async () => {
        const run = setup([{ "1": "confirmed", "2": "cancelled" }]);
        await run.ship([order("1"), order("2")]);

        expect(downloadLabelPdf).toHaveBeenCalledWith("1", expect.any(String), "t", "80mm", "120mm");
        expect(idsOf(run.printing.downloadPrimeFile.mock.calls[0][0])).toEqual(["1"]);
        expect(run.bulkUpdateStatus).toHaveBeenCalledWith(["1"], "in_transit");
        expect(toast.warning).toHaveBeenCalledWith("printing.leftOutTitle", "printing.primeReason.not_confirmed: 102");
    });

    it("the drawn printer hears of the labels that are really in the file, and when it is here", async () => {
        const { result } = setup([{ "1": "confirmed", "2": "cancelled" }]);
        let fileIsHere = () => {};
        downloadLabelPdf.mockImplementationOnce(() => new Promise<undefined>((resolve) => (fileIsHere = () => resolve(undefined))));
        let shipped: Promise<boolean> | undefined;
        await act(async () => {
            shipped = result.current.ship([order("1"), order("2")], { moveToTransit: true });
            await vi.waitFor(() => expect(downloadLabelPdf).toHaveBeenCalled());
        });
        expect(result.current.labelsFile).toEqual({ orders: [order("1")], here: false });
        await act(async () => {
            fileIsHere();
            await shipped;
        });
        expect(result.current.labelsFile).toEqual({ orders: [order("1")], here: true });
    });

    it("one cancelled during the hand-off stays cancelled", async () => {
        const run = setup([{ "1": "confirmed", "2": "confirmed" }, { "1": "confirmed", "2": "cancelled" }], {});
        await run.ship([order("1"), order("2")]);
        expect(run.send).toHaveBeenCalledWith(["1", "2"], expect.any(Function));
        expect(run.bulkUpdateStatus).toHaveBeenCalledWith(["1"], "in_transit");
    });

    it("the desk is told only about the orders that really moved", async () => {
        const run = setup([{ "1": "confirmed", "2": "confirmed", "3": "confirmed" }, { "1": "confirmed", "2": "cancelled", "3": "confirmed" }], {});
        // Order 3 was edited by someone else in the same second, so its move was refused.
        run.bulkUpdateStatus.mockResolvedValueOnce({ count: 1, succeededIds: ["1"] });
        expect(await run.ship([order("1"), order("2"), order("3")])).toBe(true);
        expect(run.onMoved.mock.calls).toEqual([[["1"]]]);
    });

    it("a refund ships from return_pending, not from confirmed", async () => {
        const run = setup([{ "1": "return_pending", "2": "confirmed" }], {});
        await run.ship([order("1", { is_return: true, status: "return_pending" }), order("2", { is_return: true, status: "return_pending" })]);
        expect(run.bulkUpdateStatus).toHaveBeenCalledWith(["1"], "in_transit");
    });

    it("when the statuses cannot be read, nothing ships", async () => {
        const run = setup([{}], {});
        respond(() => ({ data: null, error: { message: "offline" } }));
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        expect(await run.ship([order("1")])).toBe(false);
        expect(downloadLabelPdf).not.toHaveBeenCalled();
        expect(run.send).not.toHaveBeenCalled();
        expect(run.bulkUpdateStatus).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalledWith("printing.statusCheckFailedTitle", "printing.statusCheckFailedBody");
    });
});
