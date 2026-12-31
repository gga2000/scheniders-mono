import { describe, expect, it } from "vitest";
import { accountText, askText, cancelledListText, correctedText, droppedText, greetText, listText, needText, onTheRoadText, receiptText, whoOf, withLink } from "./messages";
import { aPaper } from "./test-rows";

const paper = aPaper();

describe("what a shop reads", () => {
    it("asks for a part, or for all of it", () => {
        expect(askText("أبو علي", 1_430_000, 500_000)).toBe("هلا أبو علي، شلونك؟ حسابك عدنا 1,430,000. تكدر تدز 500,000 اليوم؟");
        expect(askText("أبو علي", 500_000, 500_000)).toBe("هلا أبو علي، شلونك؟ حسابك عدنا 500,000. تكدر تدزه اليوم؟");
        expect(needText("أبو علي", 1_430_000, 500_000, "2026-12-31", "2027-01-07")).toBe("هلا أبو علي، شلونك؟ حسابك عدنا 1,430,000. أحتاج منك 500,000 لحد يوم الخميس. تكدر؟");
        expect(needText("أبو علي", 500_000, 500_000, "2026-12-31", "2027-01-01")).toContain("أحتاج منك الحساب كله لحد باجر");
        expect(needText("أبو علي", 500_000, 500_000, "2026-12-31", "2027-01-14")).toContain("لحد يوم الخميس 14/1");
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

    it("says goods on trial are not owed, and leaves the account out of it unless money came with them", () => {
        const text = listText({ ...paper, kind: "trial", off: 0, due_on: null, paid: 0, after: 100_000 }, "شنايدر");
        expect(text).toContain("قائمة تصريف 1027 من شنايدر");
        expect(text).toContain("تصريف: تدفع على اللي ينباع");
        expect(text).not.toMatch(/الحساب السابق|الباقي عليك|موعد الدفع/);
        expect(listText({ ...paper, kind: "trial", off: 0, due_on: null }, "شنايدر")).toContain("الباقي عليك 500,000");
    });

    it("says what a count found sold, without a list number", () => {
        const text = listText({ ...paper, kind: "sold", list_no: null, off: 0, due_on: null, paid: 0, stage: null }, "شنايدر");
        expect(text.startsWith("هذا اللي انباع من بضاعة التصريف اللي عندك.\nشنايدر\n")).toBe(true);
        expect(text).toContain("مجموع اللي انباع: 440,000");
        expect(text).not.toContain("null");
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

    it("puts the shop's page under a message about its account, open on the account", () => {
        expect(withLink("الباقي عليك 500", "https://x.usefermi.com/w/abc")).toBe("الباقي عليك 500\n\nحسابك كامل برابطك:\nhttps://x.usefermi.com/w/abc?see=account");
        expect(withLink("الباقي عليك 500", null)).toBe("الباقي عليك 500");
    });
});
