import { describe, expect, it } from "vitest";
import { creditAmounts, creditErrorKey, creditLink, creditMessage, creditPhone, creditState, isCreditChanged, usualAmount } from "./customer-credit";

describe("sorry credit amounts", () => {
    it("offers an admin every quick amount and opens on the usual one", () => {
        expect(creditAmounts(null)).toEqual([2_500, 5_000, 10_000]);
        expect(usualAmount(creditAmounts(null))).toBe(5_000);
    });

    it("never offers a staff member more than their room, and fills it to the note", () => {
        expect(creditAmounts(5_000)).toEqual([2_500, 5_000]);
        expect(creditAmounts(3_100)).toEqual([2_500, 3_000]);
        expect(creditAmounts(1_000)).toEqual([1_000]);
        expect(usualAmount(creditAmounts(1_000))).toBe(1_000);
        expect(creditAmounts(20_000)).toEqual([2_500, 5_000, 10_000]);
        expect(creditAmounts(100)).toEqual([]);
        expect(creditAmounts(0)).toEqual([]);
    });
});

describe("where a credit stands", () => {
    const credit = { amount_iqd: 5_000, used_iqd: 0, last_day: "2026-12-24", cancelled_at: null };
    it("waits through its last day, then ends", () => {
        expect(creditState(credit, "2026-12-24")).toBe("waiting");
        expect(creditState(credit, "2026-12-25")).toBe("ended");
    });
    it("reads a half-used one as waiting and a fully used one as used, even past its day", () => {
        expect(creditState({ ...credit, used_iqd: 2_000 }, "2026-12-01")).toBe("waiting");
        expect(creditState({ ...credit, used_iqd: 5_000 }, "2027-01-01")).toBe("used");
        expect(creditState({ ...credit, cancelled_at: "2026-12-02T10:00:00Z" }, "2026-12-03")).toBe("takenBack");
    });
});

describe("what the customer gets", () => {
    it("names the order, the amount, the last day and the link", () => {
        const message = creditMessage({ name: " زينب ", amount: 5_000, lastDay: "2027-02-22", link: creditLink("https://shop.example/", "0123456789abcdef0123"), orderNumber: "4261224001" });
        expect(message).toContain("مرحباً زينب، حقك علينا بطلبك رقم 4261224001.");
        expect(message).toContain("5,000 دينار");
        expect(message).toContain("22");
        expect(message.endsWith("https://shop.example/c/0123456789abcdef0123")).toBe(true);
    });
    it("reads well with no name and no order", () => {
        expect(creditMessage({ name: "", amount: 2_500, lastDay: "2027-02-22", link: "x" }).startsWith("حقك علينا.")).toBe(true);
    });
    it("greets by the first name, and by none for a stand-in", () => {
        const start = (name: string) => creditMessage({ name, amount: 2_500, lastDay: "2027-02-22", link: "x" }).split("\n")[0];
        expect(start("أبو علي الخفاجي")).toBe("مرحباً أبو علي، حقك علينا.");
        expect(start("بدون اسم")).toBe("حقك علينا.");
    });
});

it("holds credit only on an Iraqi mobile", () => {
    expect(creditPhone("+964 770 123 4567")).toBe("07701234567");
    expect(creditPhone("7701234567")).toBe("07701234567");
    expect(creditPhone("0770123")).toBeNull();
    expect(creditPhone(null)).toBeNull();
});

it("words each refusal", () => {
    expect(creditErrorKey({ hint: "CREDIT_OVER_LIMIT" })).toBe("credit.error.overLimit");
    expect(creditErrorKey({ code: "42501" })).toBe("credit.error.notAllowed");
    expect(creditErrorKey(new Error("offline"))).toBe("credit.error.failed");
    expect(isCreditChanged(new Error("CREDIT_CHANGED: this number has less credit"))).toBe(true);
    expect(isCreditChanged(new Error("other"))).toBe(false);
});
