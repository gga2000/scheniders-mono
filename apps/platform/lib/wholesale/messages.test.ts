import { describe, expect, it } from "vitest";
import { accountText, askText, cancelledListText, correctedText, droppedText, greetText, listText, onTheRoadText, receiptText, whoOf } from "./messages";
import type { Paper } from "./schemas";

const paper: Paper = {
    id: "m", kind: "list", day: "2026-12-30", at: "2026-12-30T09:00:00Z", amount: 440_000, off: 10_000, note: null, voided: false, rev: 1, list_no: 1027, due_on: "2027-01-13", stage: "pack", cartons: 2,
    carrier: "driver", method: null, before: 100_000, paid: 40_000, after: 500_000, closed: null, returned: false,
    shop: { id: "s", name: "محل النور", city: "BGD", contact: "أبو علي", phone: "07700000101" },
    lines: [{ product_id: "a", variant_id: null, name: "ويفر", qty: 24, price: 18_750 }],
};

describe("what a shop reads", () => {
    it("asks for a part, or for all of it", () => {
        expect(askText("أبو علي", 1_430_000, 500_000)).toBe("هلا أبو علي، شلونك؟ حسابك عدنا 1,430,000. تكدر تدز 500,000 اليوم؟");
        expect(askText("أبو علي", 500_000, 500_000)).toBe("هلا أبو علي، شلونك؟ حسابك عدنا 500,000. تكدر تدزه اليوم؟");
        expect([whoOf(paper.shop), whoOf({ name: "محل النور", contact: null })]).toEqual(["أبو علي", "محل النور"]);
        expect(greetText("أبو علي", 36)).toContain("صارلك 36 يوم ما مريت");
    });

    it("writes a list whose numbers add up", () => {
        expect(listText(paper, "شنايدر").split("\n")).toEqual([
            "قائمة 1027 من شنايدر", "إلى: محل النور، 30/12/2026", "", "ويفر: درزنين × 18,750 = 450,000", "", "خصم: 10,000", "مجموع القائمة: 440,000",
            "الحساب السابق: 100,000", "الواصل: 40,000", "الباقي عليك 500,000", "موعد الدفع: 13/1/2027",
        ]);
    });

    it("leaves out what is not there, and says it kindly when the shop has money with us", () => {
        const text = listText({ ...paper, off: 0, before: -500_000, paid: 0, after: -60_000, due_on: null, note: "ويا السايق" }, "شنايدر");
        expect(text).toContain("إلك عدنا من قبل: 500,000");
        expect(text).toContain("إلك عدنا 60,000");
        expect(text).not.toMatch(/خصم|الواصل|موعد الدفع|عليك/);
        expect(text.endsWith("ويا السايق")).toBe(true);
    });

    it("names the lists a payment closed, not the ones it only made smaller", () => {
        const text = receiptText({ ...paper, kind: "pay", amount: 750_000, method: "zain", after: 0, closed: [{ kind: "list", list_no: 1011, paid: 65_000, left: 0 }, { kind: "list", list_no: 1020, paid: 435_000, left: 477_000 }, { kind: "open", list_no: null, paid: 1, left: 0 }] }, "شنايدر");
        expect(text).toBe("وصل من شنايدر، 30/12/2026\nوصلنا من محل النور: 750,000 د.ع (زين كاش)\nقائمة 1011 تسددت\nحسابك صافي");
    });

    it("tells the shop when something it was sent has changed", () => {
        expect(correctedText("أبو علي", 40_000, 400_000, 500_000)).toBe("هلا أبو علي، صلّحنا الوصل: المبلغ 40,000 مو 400,000. الباقي عليك 500,000.");
        expect(droppedText("أبو علي", 400_000, 0)).toContain("انكتب بالغلط. حسابك صافي.");
        expect(cancelledListText("أبو علي", 1027)).toContain("1027");
        expect(onTheRoadText("أبو علي", 1027, 2)).toContain("كارتونين");
        expect(accountText("أبو علي", 0, "شنايدر", "2026-12-30")).toContain("حسابك عدنا صافي لحد يوم 30/12/2026");
        expect(accountText("أبو علي", -500, "شنايدر", "2026-12-30")).toContain("إلك عدنا 500 لحد");
    });
});
