import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/types/order";
import type { SerialElsewhere } from "./use-order-serials";

const save = vi.hoisted(() => vi.fn(async () => undefined));
const findElsewhere = vi.hoisted(() => vi.fn());
const stickerProduct = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => true }) }));
vi.mock("@/hooks/use-order-serials", () => ({
    useSerialProducts: () => ({ tracked: new Set(["oud", "phone"]), stickers: new Set(["oud"]), ready: true }),
    useOrderSerials: () => ({ data: [{ order_id: "o1", product_id: "oud", variant_id: null, serial: "P3WR8TNC6H", added_at: "" }] }),
    useSerialActions: () => ({ save, findElsewhere, stickerProduct }),
}));

import { useOrderLineSerials } from "./use-order-line-serials";

const oud = { product_id: "oud", quantity: 2 };
const phone = { product_id: "phone", quantity: 1 };
const window = () => renderHook(() => useOrderLineSerials({ id: "o1", status: "confirmed" } as Order, [oud, phone])).result.current;

beforeEach(() => {
    vi.clearAllMocks();
    findElsewhere.mockResolvedValue(null);
    stickerProduct.mockImplementation(async (code: string) => (code === "K7M2A9QXA4" ? "oud" : null));
});

describe("a number typed in the order window", () => {
    it("asks the sticker's product for a sticker, any other tracked product for a number", () => {
        expect(window().views.map(({ sticker, missing }) => [sticker, missing])).toEqual([[true, 1], [false, 1]]);
    });

    it("keeps a sticker by its code, next to the ones already there", async () => {
        expect(await window().add(oud, "https://rafidain.usefermi.com/check/k7m2a9qxa4")).toEqual({ kind: "added" });
        expect(save).toHaveBeenCalledWith("o1", { productId: "oud", variantId: null, serials: ["P3WR8TNC6H", "K7M2A9QXA4"] });
    });

    it("refuses any other code for a product checked by sticker", async () => {
        for (const code of ["6291106812345", "AAAABBBBCC"]) expect(await window().add(oud, code), code).toEqual({ kind: "notSticker" });
        expect(await window().add(oud, "اففحس://قشبهيشهى.عسثبثقةه.ؤخة/ؤاثؤن/")).toEqual({ kind: "arabicKeys" });
        expect(save).not.toHaveBeenCalled();
    });

    it("refuses a sticker on another product's line, and keeps a box number as it is written", async () => {
        expect(await window().add(phone, "K7M2A9QXA4")).toEqual({ kind: "notSticker" });
        expect(await window().add(phone, "35-209900 176148")).toEqual({ kind: "added" });
        expect(save.mock.calls).toEqual([["o1", { productId: "phone", variantId: null, serials: ["35-209900 176148"] }]]);
    });

    it("says no to a number twice, and asks about one another order still has", async () => {
        const elsewhere: SerialElsewhere = { orderId: "4261200001", customerName: "سارة" };
        expect(await window().add(oud, "p3wr 8tnc 6h")).toEqual({ kind: "twice" });
        findElsewhere.mockResolvedValue(elsewhere);
        expect(await window().add(oud, "K7M2A9QXA4")).toEqual({ kind: "elsewhere", serial: "K7M2A9QXA4", order: elsewhere });
        expect(await window().add(oud, "K7M2A9QXA4", true)).toEqual({ kind: "added" });
    });
});
