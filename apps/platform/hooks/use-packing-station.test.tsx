import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/types/order";
import type { SerialElsewhere } from "./use-order-serials";

const findByOrderId = vi.hoisted(() => vi.fn());
const findByScanRef = vi.hoisted(() => vi.fn());
const fetchOrderSerials = vi.hoisted(() => vi.fn());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { findByOrderId, findByScanRef } }));
vi.mock("@/lib/returns/sounds", () => ({ playScanBeep: vi.fn(), playErrorBuzz: vi.fn() }));
vi.mock("./use-order-serials", () => ({ fetchOrderSerials }));

import { usePackingStation } from "./use-packing-station";

const order = (over: Partial<Order> = {}): Order =>
    ({
        id: "o1",
        order_id: "4261224001",
        sequence_number: 7741,
        status: "confirmed",
        customer_name: "أحمد",
        items: [{ name: "Phone", product_id: "phone", quantity: 2, price: 1 }],
        ...over,
    }) as Order;

const calls: string[] = [];
const actions = {
    packed: vi.fn(async () => void calls.push("packed")),
    cannot: vi.fn(async () => undefined),
    undo: vi.fn(async () => undefined),
};
const serialActions = {
    save: vi.fn(async (_order: string, line: { serials: readonly string[] }) => void calls.push(`save ${line.serials.join(",")}`)),
    findElsewhere: vi.fn(async (): Promise<SerialElsewhere | null> => null),
};

function station(tracked: string[], orders: Order[] = [order()]) {
    return renderHook(() =>
        usePackingStation({ orders, packs: new Map(), barcodes: new Map(), actions, serialProducts: new Set(tracked), serialActions, onDeskChanged: () => undefined }),
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
    findByOrderId.mockImplementation(async (_t: string, id: string) => order({ order_id: id }));
    findByScanRef.mockResolvedValue(null);
    fetchOrderSerials.mockResolvedValue([]);
});

describe("packing a product with serial numbers", () => {
    it("closes the parcel after the last piece's number, numbers saved first", async () => {
        const { result } = station(["phone"]);
        await act(() => result.current.scan("4261224001"));
        const key = result.current.parcel!.lines[0].key;
        await act(async () => result.current.tapLine(key));
        expect(actions.packed).not.toHaveBeenCalled();
        let ack;
        await act(async () => { ack = await result.current.scan("SN-1"); });
        expect(ack).toMatchObject({ result: "pack_serial" });
        await act(async () => { ack = await result.current.scan("SN-2"); });
        expect(ack).toMatchObject({ result: "pack_done" });
        expect(calls).toEqual(["save SN-1,SN-2", "packed"]);
        expect(result.current.parcel).toBeNull();
    });

    it("does not take a short number that is also a desk order's for a label", async () => {
        const { result } = station(["phone"]);
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("7741"));
        expect([...result.current.parcel!.serials.values()]).toEqual([["7741"]]);
    });

    it("opens the next parcel when its label is scanned instead of a number", async () => {
        const { result } = station(["phone"], [order(), order({ id: "o2", order_id: "4261224002", sequence_number: 7742 })]);
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("4261224002"));
        expect(result.current.parcel!.order.order_id).toBe("4261224002");
    });

    it("refuses one number twice in a parcel", async () => {
        const { result } = station(["phone"]);
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("SN-1"));
        await act(() => result.current.scan("sn 1"));
        expect(result.current.notice).toEqual({ kind: "serialTwice", code: "sn 1" });
        expect([...result.current.parcel!.serials.values()]).toEqual([["SN-1"]]);
    });

    it("asks before keeping a number another customer's order has", async () => {
        serialActions.findElsewhere.mockResolvedValueOnce({ orderId: "4261200001", customerName: "سارة" });
        const { result } = station(["phone"]);
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("SN-1"));
        expect(result.current.parcel!.serialAsk).toMatchObject({ serial: "SN-1", elsewhere: { customerName: "سارة" } });
        expect([...result.current.parcel!.serials.values()].flat()).toEqual([]);
        await act(async () => result.current.answerSerial(true));
        expect([...result.current.parcel!.serials.values()]).toEqual([["SN-1"]]);
        expect(result.current.parcel!.serialAsk).toBeNull();
    });

    it("packs without a lost number, keeping the ones it has", async () => {
        const { result } = station(["phone"]);
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("SN-1"));
        await act(async () => result.current.packWithoutSerials());
        expect(actions.packed).not.toHaveBeenCalled(); // the product itself is not confirmed yet
        await act(async () => result.current.tapLine(result.current.parcel!.lines[0].key));
        await act(async () => result.current.packWithoutSerials());
        expect(calls).toEqual(["save SN-1", "packed"]);
    });

    it("starts from the numbers the order already has", async () => {
        fetchOrderSerials.mockResolvedValue([{ order_id: "o1", product_id: "phone", variant_id: null, serial: "SN-1", added_at: "" }, { order_id: "o1", product_id: "phone", variant_id: null, serial: "SN-2", added_at: "" }]);
        const { result } = station(["phone"]);
        await act(() => result.current.scan("4261224001"));
        await act(async () => result.current.tapLine(result.current.parcel!.lines[0].key));
        expect(calls).toEqual(["save SN-1,SN-2", "packed"]);
    });
});

describe("packing without serial numbers", () => {
    it("closes on the photo tap as before, and reads or writes no numbers", async () => {
        const { result } = station([]);
        await act(() => result.current.scan("4261224001"));
        await act(async () => result.current.tapLine(result.current.parcel!.lines[0].key));
        expect(calls).toEqual(["packed"]);
        expect(fetchOrderSerials).not.toHaveBeenCalled();
    });

    it("an unknown code is still looked up as an order", async () => {
        const { result } = station([]);
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("SN-1"));
        expect(result.current.notice).toEqual({ kind: "notFound", code: "SN-1" });
    });
});
