import { describe, expect, it } from "vitest";
import { foldOrderLines, foldedSizesText, totalPieces } from "./fold-lines";

const shirt = (variant_name: string, quantity = 1) => ({ name: "تيشيرت", product_id: "p1", variant_name, quantity });

describe("foldOrderLines", () => {
    it("folds sizes of one product into one entry with the summed pieces", () => {
        const folded = foldOrderLines([shirt("M"), shirt("L", 2), { name: "حقيبة", quantity: 1 }, shirt("XL")]);
        expect(folded).toHaveLength(2);
        expect(folded[0]).toMatchObject({ name: "تيشيرت", quantity: 4, sizes: [{ label: "M", quantity: 1 }, { label: "L", quantity: 2 }, { label: "XL", quantity: 1 }] });
        expect(folded[0].lines).toHaveLength(3);
        expect(folded[1]).toMatchObject({ name: "حقيبة", quantity: 1, sizes: [] });
    });

    it("adds up a size that appears twice", () => {
        const [entry] = foldOrderLines([shirt("M"), shirt("M", 2)]);
        expect(entry.sizes).toEqual([{ label: "M", quantity: 3 }]);
    });

    it("keeps different products apart even with the same name when ids differ", () => {
        const folded = foldOrderLines([shirt("M"), { ...shirt("L"), product_id: "p2" }]);
        expect(folded).toHaveLength(2);
    });

    it("never folds lines the packer must see on their own", () => {
        const folded = foldOrderLines([
            shirt("M"),
            { ...shirt("L"), gift_wrap: true },
            { ...shirt("XL"), is_open_box: true },
            { ...shirt("S"), box_pieces: [{ product_id: "x", name: "y" }] },
            { ...shirt("XXL"), note: "الأسود" },
            { name: "تيشيرت", product_id: "p1", quantity: 1 },
        ]);
        expect(folded).toHaveLength(6);
    });
});

describe("foldedSizesText / totalPieces", () => {
    it("writes the count only above one", () => {
        expect(foldedSizesText([{ label: "M", quantity: 1 }, { label: "L", quantity: 2 }])).toBe("M L×2");
    });
    it("counts pieces, not lines", () => {
        expect(totalPieces([{ quantity: 10 }])).toBe(10);
        expect(totalPieces([{ quantity: 2 }, { quantity: 1 }])).toBe(3);
    });
    it("counts a line sold by the kilo as one piece", () => {
        expect(totalPieces([{ quantity: 6, unit: "kg", unit_step: 0.25 }, { quantity: 2 }])).toBe(3);
    });
});
