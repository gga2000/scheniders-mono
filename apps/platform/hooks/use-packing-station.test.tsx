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
    stickerProduct: vi.fn(async (code: string): Promise<string | null> => STICKERS[code] ?? null),
};
/** The shop's own stickers and the product each was printed for. */
const STICKERS: Record<string, string> = { K7M2A9QXA4: "oud", P3WR8TNC6H: "oud", ZZQ4MBX7D2: "musk" };
const link = (code: string) => `https://rafidain.usefermi.com/check/${code}`;

interface Setup {
    orders?: Order[];
    /** Products whose number is a Fermi sticker. */
    stickers?: string[];
    barcodes?: Record<string, string>;
}

function station(tracked: string[], { orders = [order()], stickers = [], barcodes = {} }: Setup = {}) {
    return renderHook(() =>
        usePackingStation({
            orders, packs: new Map(), barcodes: new Map(Object.entries(barcodes)), actions,
            serialProducts: new Set(tracked), stickerProducts: new Set(stickers), serialActions, onDeskChanged: () => undefined,
        }),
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
        const { result } = station(["phone"], { orders: [order(), order({ id: "o2", order_id: "4261224002", sequence_number: 7742 })] });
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

describe("packing a product with a Fermi sticker", () => {
    const oud = { name: "Oud", product_id: "oud", quantity: 1, price: 1 };
    const wax = { name: "Wax", product_id: "wax", quantity: 1, price: 1 };
    const withItems = (...items: object[]) => findByOrderId.mockImplementation(async (_t: string, id: string) => order({ order_id: id, items: items as Order["items"] }));
    const numbers = (result: { current: ReturnType<typeof usePackingStation> }) => [...result.current.parcel!.serials.values()].flat();

    it("closes on the sticker alone: it names the product and is the number", async () => {
        withItems(oud);
        const { result } = station(["oud"], { stickers: ["oud"], barcodes: { oud: "111" } });
        await act(() => result.current.scan("4261224001"));
        let ack;
        await act(async () => { ack = await result.current.scan(link("K7M2A9QXA4")); });
        expect(ack).toMatchObject({ result: "pack_done" });
        expect(calls).toEqual(["save K7M2A9QXA4", "packed"]);
        expect(actions.packed).toHaveBeenCalledWith("o1", "barcode", 0);
    });

    it("takes no other code for it: not the box's barcode, not a sticker nobody made", async () => {
        withItems(oud);
        const { result } = station(["oud"], { stickers: ["oud"] });
        await act(() => result.current.scan("4261224001"));
        for (const code of ["6291106812345", "AAAABBBBCC"]) {
            let ack;
            await act(async () => { ack = await result.current.scan(code); });
            expect(ack, code).toMatchObject({ result: "pack_not_sticker" });
            expect(result.current.notice).toEqual({ kind: "notSticker" });
        }
        expect(numbers(result)).toEqual([]);
        expect(calls).toEqual([]);
    });

    it("says the keyboard is on Arabic instead of calling the right piece wrong", async () => {
        withItems(oud);
        const { result } = station(["oud"], { stickers: ["oud"], barcodes: { oud: "111" } });
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("اففحس://قشبهيشهى.عسثبثقةه.ؤخة/ؤاثؤن/"));
        expect(result.current.notice).toEqual({ kind: "arabicKeys" });
        expect(result.current.parcel!.wrongScans).toBe(0);
    });

    it("stops the sticker of a product the parcel does not hold", async () => {
        withItems(oud, wax);
        const { result } = station(["oud"], { stickers: ["oud"] });
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan(link("ZZQ4MBX7D2")));
        expect(result.current.notice).toEqual({ kind: "wrong", code: "ZZQ4MBX7D2" });
        expect(result.current.parcel!.wrongScans).toBe(1);
        expect(numbers(result)).toEqual([]);
    });

    it("stops one piece too many, and knows a double scan", async () => {
        withItems(oud, wax);
        const { result } = station(["oud"], { stickers: ["oud"] });
        await act(() => result.current.scan("4261224001"));
        await act(() => result.current.scan("K7M2A9QXA4"));
        await act(() => result.current.scan("K7M2A9QXA4"));
        expect(result.current.notice).toEqual({ kind: "serialTwice", code: "K7M2A9QXA4" });
        await act(() => result.current.scan("P3WR8TNC6H"));
        expect(result.current.notice).toEqual({ kind: "wrong", code: "P3WR8TNC6H" });
        expect(numbers(result)).toEqual(["K7M2A9QXA4"]);
    });

    it("never lands on another product that waits for its box number", async () => {
        withItems(oud, { name: "Phone", product_id: "phone", quantity: 1, price: 1 });
        const { result } = station(["oud", "phone"], { stickers: ["oud"] });
        await act(() => result.current.scan("4261224001"));
        const [oudLine, phoneLine] = result.current.parcel!.lines;
        await act(async () => result.current.tapLine(phoneLine.key));
        await act(() => result.current.scan(link("K7M2A9QXA4")));
        await act(async () => { await result.current.scan("35-209900 176148"); });
        expect(calls).toEqual(["save K7M2A9QXA4", "save 35-209900 176148", "packed"]);
        expect(oudLine.sticker).toBe(true);
        expect(phoneLine.sticker).toBe(false);
    });

    it("asks which one when two sizes wait, and still wants the size confirmed after a sticker", async () => {
        withItems({ ...oud, variant_id: "s" }, { ...oud, variant_id: "m" });
        const { result } = station(["oud"], { stickers: ["oud"], barcodes: { "oud:s": "111", "oud:m": "222" } });
        await act(() => result.current.scan("4261224001"));
        let ack;
        await act(async () => { ack = await result.current.scan(link("K7M2A9QXA4")); });
        expect(ack).toMatchObject({ result: "pack_which" });
        await act(async () => { ack = await result.current.scan("222"); });
        expect(ack).toMatchObject({ result: "pack_sticker" });
        await act(() => result.current.scan(link("K7M2A9QXA4")));
        // The small one is the only one left to number: its sticker is kept, its size still needs a scan.
        await act(() => result.current.scan(link("P3WR8TNC6H")));
        expect(actions.packed).not.toHaveBeenCalled();
        await act(() => result.current.scan("111"));
        expect(calls).toEqual(["save P3WR8TNC6H", "save K7M2A9QXA4", "packed"]);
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
        expect(serialActions.stickerProduct).not.toHaveBeenCalled();
    });
});
