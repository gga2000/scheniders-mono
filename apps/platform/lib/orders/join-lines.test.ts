import { describe, expect, it } from "vitest";
import { addOrJoinLine, sameLine } from "./join-lines";

const tee = (extra: Record<string, unknown> = {}) => ({ product_id: "p1", variant_id: "xl", name: "تيشيرت", price: 13000, quantity: 1, ...extra });

describe("addOrJoinLine", () => {
    it("joins the same product and size into one line", () => {
        const { lines, joinedAt } = addOrJoinLine([tee()], tee());
        expect(lines).toHaveLength(1);
        expect(lines[0].quantity).toBe(2);
        expect(joinedAt).toBe(0);
    });
    it("keeps another size as its own line", () => {
        const { lines, joinedAt } = addOrJoinLine([tee()], tee({ variant_id: "l" }));
        expect(lines).toHaveLength(2);
        expect(joinedAt).toBeNull();
    });
    it("never joins a different price, an open box, a note, a gift wrap or an offer line", () => {
        for (const extra of [{ price: 12000 }, { is_open_box: true }, { note: "الأسود" }, { gift_wrap: true }, { offer: { kind: "addon" } }]) {
            expect(sameLine(tee(), tee(extra))).toBe(false);
            expect(sameLine(tee(extra), tee())).toBe(false);
        }
    });
    it("never joins lines without a product id", () => {
        expect(sameLine({ ...tee(), product_id: undefined }, { ...tee(), product_id: undefined })).toBe(false);
    });
    it("does not change the lines it was given", () => {
        const before = [tee()];
        addOrJoinLine(before, tee());
        expect(before[0].quantity).toBe(1);
    });
});
