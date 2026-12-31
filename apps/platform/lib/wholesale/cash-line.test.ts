import { describe, expect, it } from "vitest";
import { billToDelay, cashLine, comingFrom, goingOut } from "./cash-line";
import { aBill, aPlan, aShop, someSides } from "./test-rows";

const debt = (shop_id: string, owed: number, due_on: string, day = "2026-12-01") => ({ shop_id, owed, day, due_on });
const read = (list: ReturnType<typeof comingFrom>) => list.map((one) => [one.day, one.amount, one.why]);

describe("the money the shops will bring", () => {
    it("comes on its own day, and what is late has none", () => {
        const sides = someSides({ debts: [debt("النور", 300_000, "2026-12-25"), debt("النور", 500_000, "2027-01-04"), debt("الورد", 200_000, "2026-12-31")] });
        expect(read(comingFrom(sides, [aShop("النور"), aShop("الورد"), aShop("صافي")]))).toEqual([["2026-12-31", 200_000, "due"], ["2027-01-04", 500_000, "due"], [null, 300_000, "late"]]);
    });

    it("comes on the day a shop promised, for its oldest debts first, and never twice", () => {
        const sides = someSides({ debts: [debt("النور", 300_000, "2026-12-25"), debt("النور", 500_000, "2027-01-04")] });
        expect(read(comingFrom(sides, [aShop("النور", { promise_on: "2027-01-02", promise_amount: 400_000 })]))).toEqual([["2027-01-02", 400_000, "promise"], ["2027-01-04", 400_000, "due"]]);
        // With no number it promised all of it.
        expect(read(comingFrom(sides, [aShop("النور", { promise_on: "2027-01-02" })]))).toEqual([["2027-01-02", 800_000, "promise"]]);
        // A promise that was not kept says nothing any more.
        expect(read(comingFrom(sides, [aShop("النور", { promise_on: "2026-12-30", promise_amount: 400_000 })]))).toEqual([["2027-01-04", 500_000, "due"], [null, 300_000, "late"]]);
    });

    it("follows the steps of an agreed plan, and the newer list on its own day", () => {
        const plan = aPlan({ total: 1_000_000, step: 500_000, first_on: "2026-12-28", still: 900_000, agreed_on: "2026-12-20", agreed_by: "me" });
        const sides = someSides({ debts: [debt("النور", 900_000, "2026-12-10"), debt("النور", 250_000, "2027-01-20")] });
        expect(read(comingFrom(sides, [aShop("النور", { plan })]))).toEqual([["2027-01-04", 500_000, "step"], ["2027-01-20", 250_000, "due"], [null, 400_000, "late"]]);
        // Nobody agreed to it: the debt stands on its own day.
        expect(read(comingFrom(sides, [aShop("النور", { plan: { ...plan, agreed_on: null } })]))).toEqual([["2027-01-20", 250_000, "due"], [null, 900_000, "late"]]);
    });
});

describe("the next thirty days", () => {
    const bills = [
        aBill("دبي", { currency: "usd", rate: 1450, total: 2000, paid: 500, due_on: "2027-01-10" }),
        aBill("المخزن", { total: 750_000, due_on: "2026-12-29" }),
        aBill("بلا موعد", { total: 9_000_000 }),
        aBill("خالصة", { total: 100, paid: 100, paid_on: "2026-12-30", due_on: "2027-01-01" }),
    ];

    it("takes a dollar debt at today's dollar, and a day that passed means now", () => {
        const going = goingOut(someSides({ bills }));
        expect(going.map((one) => [one.bill.id, one.day, one.amount])).toEqual([["دبي", "2027-01-10", 2_250_000], ["المخزن", "2026-12-31", 750_000], ["بلا موعد", null, 9_000_000]]);
        // No dollar was ever written: the one of the bill.
        expect(goingOut(someSides({ bills, rate: null }))[0].amount).toBe(2_175_000);
    });

    it("finds the first short day and how much is missing", () => {
        const sides = someSides({ bills, debts: [debt("النور", 1_000_000, "2027-01-20")] });
        const line = cashLine(sides, { now: 1_500_000, daily: 0 }, comingFrom(sides, [aShop("النور")]), goingOut(sides));
        expect(line.days).toHaveLength(31);
        expect(line.days[0].cash).toBe(750_000);
        expect(line.days[30].cash).toBe(-500_000);
        expect(line.short).toEqual({ day: "2027-01-10", in_days: 10, most: 1_500_000 });
    });

    it("adds what the store and the till bring, from tomorrow", () => {
        const sides = someSides({ bills });
        const line = cashLine(sides, { now: 1_500_000, daily: 200_000 }, [], goingOut(sides));
        expect([line.days[0].cash, line.days[1].cash]).toEqual([750_000, 950_000]);
        expect(line.short).toBeNull();
        expect(billToDelay(line, goingOut(sides))).toBeNull();
    });

    it("asks one week more for the biggest bill before the short day, and shows what that does", () => {
        const sides = someSides({ bills, debts: [debt("النور", 1_500_000, "2027-01-14")] });
        const coming = comingFrom(sides, [aShop("النور")]);
        const short = cashLine(sides, { now: 1_500_000, daily: 0 }, coming, goingOut(sides));
        const delay = billToDelay(short, goingOut(sides));
        expect(delay).toMatchObject({ bill: { id: "دبي" }, day: "2027-01-17" });
        expect(cashLine(sides, { now: 1_500_000, daily: 0 }, coming, goingOut(sides, { دبي: "2027-01-17" })).short).toBeNull();
    });
});
