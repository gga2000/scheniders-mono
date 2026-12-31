import { describe, expect, it } from "vitest";
import { askable, goalRange, goalView, pickShops, type Asked } from "./need";
import { aPlan, aShop, someSides } from "./test-rows";

const BY = "2027-01-07";
const debt = (shop_id: string, owed: number, due_on: string) => ({ shop_id, owed, day: "2026-12-01", due_on });
const habit = (shop_id: string, most: number, gap: number | null = 7) => ({ shop_id, pays: 4, usual: most, most, gap });
const lately = { last_pay: "2026-12-20" };
const names = (list: readonly Asked[]) => list.map((one) => one.shop.name);

describe("who can bring money by that day", () => {
    it("puts a promise first, then who pays and is due, then who is new or silent, and a favour last", () => {
        const shops = [aShop("بعيد", lately), aShop("جديد"), aShop("ساكت", { last_pay: "2026-10-01" }), aShop("يدفع", lately), aShop("وعد", { promise_on: "2027-01-02", promise_amount: 100_000 }), aShop("صافي")];
        const sides = someSides({
            debts: [debt("بعيد", 900_000, "2027-01-20"), debt("جديد", 800_000, "2026-12-20"), debt("ساكت", 700_000, "2026-11-20"), debt("يدفع", 600_000, "2027-01-03"), debt("وعد", 500_000, "2027-02-01")],
            habits: [habit("بعيد", 1_000_000), habit("ساكت", 1_000_000), habit("يدفع", 1_000_000)],
        });
        const all = askable(sides, shops, BY);
        expect(names(all)).toEqual(["وعد", "يدفع", "جديد", "ساكت", "بعيد"]);
        expect(all.map((one) => one.trust)).toEqual([0, 1, 2, 2, 3]);
        expect(all.map((one) => one.why)).toEqual(["promise", "due", "late", "late", "due"]);
        expect(all[0]).toMatchObject({ amount: 100_000, paid: false, day: "2027-01-02" });
        expect(all[2]).toMatchObject({ day: "2026-12-20" });
    });

    it("asks for what is due by then, never more than the shop ever paid in a day", () => {
        const sides = someSides({ debts: [debt("النور", 3_000_000, "2026-12-20"), debt("النور", 500_000, "2027-01-20")], habits: [habit("النور", 1_200_000)] });
        expect(askable(sides, [aShop("النور", lately)], BY)[0].amount).toBe(1_200_000);
        // It promised more than it ever paid: its own word.
        expect(askable(sides, [aShop("النور", { ...lately, promise_on: "2027-01-01", promise_amount: 2_000_000 })], BY)[0].amount).toBe(2_000_000);
    });

    it("does not count on a shop that broke its promise", () => {
        const sides = someSides({ debts: [debt("النور", 500_000, "2026-12-20")], habits: [habit("النور", 500_000)] });
        expect(askable(sides, [aShop("النور", { ...lately, promise_on: "2026-12-28", promise_amount: 500_000 })], BY)[0].trust).toBe(2);
    });

    it("asks a shop with a plan for its steps until that day", () => {
        const plan = aPlan({ total: 1_000_000, step: 250_000, first_on: "2026-12-28", still: 1_000_000, agreed_on: "2026-12-20", agreed_by: "me" });
        const sides = someSides({ debts: [debt("النور", 1_000_000, "2026-12-10")] });
        expect(askable(sides, [aShop("النور", { plan })], BY)[0].amount).toBe(500_000);
    });
});

describe("the fewest shops that get him there", () => {
    const one = (name: string, amount: number, trust: Asked["trust"] = 1): Asked => ({ shop: aShop(name), amount, why: "due", day: BY, gap: 7, paid: true, trust });
    const ALL = [one("وعد", 200, 0), one("أ", 3_000), one("ب", 2_500), one("ج", 1_200), one("د", 900), one("هـ", 5_000, 2)];

    it("takes the biggest first and ends with the smallest that is enough", () => {
        expect(names(pickShops(ALL, 6_500).picked)).toEqual(["وعد", "أ", "ب", "د"]);
        expect(pickShops(ALL, 6_500).sum).toBe(6_600);
    });

    it("leaves alone whoever is not needed in the end", () => {
        expect(names(pickShops(ALL, 3_000).picked)).toEqual(["أ"]);
    });

    it("goes to the next kind only when the first ones are not enough, and says so when nobody is left", () => {
        // The big doubtful one alone would make some of the good ones needless; they stay.
        expect(names(pickShops(ALL, 7_900).picked)).toEqual(["وعد", "أ", "ب", "ج", "د", "هـ"]);
        expect(pickShops(ALL, 50_000).sum).toBe(12_800);
    });

    it("keeps his own hand", () => {
        const without = pickShops(ALL, 3_000, { أ: false });
        expect(names(without.picked)).not.toContain("أ");
        expect(without.sum).toBeGreaterThanOrEqual(3_000);
        expect(names(pickShops(ALL, 3_000, { هـ: true }).picked)).toEqual(["هـ"]);
    });

    it("has a slider that ends at what they can all bring", () => {
        expect(goalRange([one("أ", 3_100_000), one("ب", 900_000)])).toEqual({ least: 250_000, most: 4_000_000, step: 250_000 });
        expect(goalRange([one("أ", 120_000)])).toEqual({ least: 50_000, most: 150_000, step: 50_000 });
    });
});

describe("the money climbing", () => {
    const goal = { id: "g", day: "2026-12-30", amount: 1_000_000, by_on: "2027-01-02", got: 450_000, shops: [
        { shop_id: "أ", amount: 500_000, sent_on: null, link_code: null, got: 0 }, { shop_id: "ب", amount: 300_000, sent_on: "2026-12-30", link_code: null, got: 0 }, { shop_id: "ج", amount: 400_000, sent_on: "2026-12-30", link_code: null, got: 350_000 },
    ] };
    it("puts who paid first, and counts who paid without being asked", () => {
        const view = goalView(goal, ["أ", "ب", "ج"].map((name) => aShop(name)), "2026-12-31");
        expect(view.shops.map((row) => row.shop.name)).toEqual(["ج", "ب", "أ"]);
        expect(view).toMatchObject({ others: 100_000, paid: 1, reached: false, over: false });
        expect(view.waiting.map((row) => row.shop.name)).toEqual(["أ"]);
        expect(goalView({ ...goal, got: 1_000_000 }, [], "2027-01-03")).toMatchObject({ reached: true, over: true });
    });
});
