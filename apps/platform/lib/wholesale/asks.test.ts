import { describe, expect, it } from "vitest";
import { askedPieces, askedTotal, listOfAsk, usualCarrier } from "./asks";
import type { Ask } from "./schemas";
import { aGood, SETTINGS } from "./test-rows";

const line = (product_id: string, qty: number, price: number) => ({ product_id, variant_id: null, name: product_id, image: null, qty, price });
const ask = (lines: Ask["lines"], city: string | null = "BGD"): Ask => ({ id: "a", at: "2026-12-30T09:00:00Z", day: "2026-12-30", note: "بسرعة", shop: { id: "s", name: "النور", city, contact: null, phone: null }, lines });

describe("a list a shop sent from its link", () => {
    it("goes out whole when the shelf has it, at the prices the shop saw", () => {
        const sent = ask([line("rose", 24, 9000), line("oud", 12, 20_000)]);
        const goods = { settings: SETTINGS, items: [aGood("rose", { free: 60, price: 11_000 }), aGood("oud", { free: 12, price: 25_000 })] };
        const list = listOfAsk(sent, goods);
        expect(list.missing).toEqual([]);
        expect(list.total).toBe(24 * 9000 + 12 * 20_000);
        expect(list.total).toBe(askedTotal(sent));
        expect(list.pieces).toBe(askedPieces(sent));
        // The price is this list's alone: nothing becomes the shop's own price for later.
        expect(list.lines.map((l) => l.keep)).toEqual([null, null]);
        expect(list.draft.note).toBe("بسرعة");
    });

    it("gives what there is and names what is missing, also goods that are gone", () => {
        const goods = { settings: SETTINGS, items: [aGood("rose", { name: "rose", short_name: "ورد", free: 17 })] };
        const list = listOfAsk(ask([line("rose", 24, 9000), line("oud", 12, 20_000)]), goods);
        expect(list.pieces).toBe(17);
        expect(list.total).toBe(17 * 9000);
        expect(list.missing).toEqual([{ name: "ورد", pieces: 7 }, { name: "oud", pieces: 12 }]);
    });

    it("is empty when nothing is on the shelf", () => {
        const list = listOfAsk(ask([line("rose", 24, 9000)]), { settings: SETTINGS, items: [aGood("rose", { free: -3 })] });
        expect(list.lines).toEqual([]);
        expect(list.missing[0].pieces).toBe(24);
    });

    it("goes with his driver in Baghdad and by garage elsewhere", () => {
        expect(usualCarrier("BGD")).toBe("driver");
        expect(usualCarrier("BSR")).toBe("garage");
        expect(usualCarrier(null)).toBe("garage");
    });
});
