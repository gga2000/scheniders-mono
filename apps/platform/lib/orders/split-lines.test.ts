import { describe, expect, it } from "vitest";
import type { OrderItem } from "@/types/order";
import { moveOnePiece } from "./split-lines";

const shirt = (variant_id: string, quantity: number): OrderItem =>
    ({ name: "تيشيرت", product_id: "p1", variant_id, variant_name: variant_id, price: 13000, quantity }) as OrderItem;

describe("moveOnePiece", () => {
    it("moves the size that was clicked, not another size of the same product", () => {
        const { from, to } = moveOnePiece([shirt("M", 1), shirt("L", 2)], [], shirt("L", 2));
        expect(from).toEqual([shirt("M", 1), shirt("L", 1)]);
        expect(to).toEqual([shirt("L", 1)]);
    });

    it("joins a piece to its own line and drops an emptied line", () => {
        const once = moveOnePiece([shirt("M", 1)], [shirt("M", 1)], shirt("M", 1));
        expect(once.from).toEqual([]);
        expect(once.to).toEqual([shirt("M", 2)]);
    });

    it("keeps new and open-box pieces apart", () => {
        const open = { ...shirt("M", 1), is_open_box: true } as OrderItem;
        const { from, to } = moveOnePiece([shirt("M", 1), open], [], open);
        expect(from).toEqual([shirt("M", 1)]);
        expect(to).toEqual([open]);
    });
});
