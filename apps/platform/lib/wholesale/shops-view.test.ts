import { describe, expect, it } from "vitest";
import type { Home, HomeShop } from "./schemas";
import { asksOfToday, goneQuiet, matchesShop, owedInAll, shopsBy, sortShops } from "./shops-view";
import { aPlan, aShop } from "./test-rows";

const shop = aShop;
const home = (...shops: HomeShop[]): Home => ({ today: "2026-12-30", shops, owed: [], away: [], shut: null });
const names = (shops: readonly HomeShop[]) => shops.map((s) => s.name);

describe("who to ask today", () => {
    it("asks for the step of today, with what is late before it", () => {
        const plan = aPlan({ agreed_on: "2026-12-20", first_on: "2026-12-30", next_on: "2026-12-30" });
        const asks = asksOfToday(home(
            shop("late", { balance: 900, late: 800 }),
            shop("today", { balance: 4_000_000, plan }),
            shop("both", { balance: 4_000_000, late: 500_000, plan: { ...plan, first_on: "2026-12-23", late: 500_000, next_on: "2026-12-23" } }),
            shop("next week", { balance: 4_000_000, plan: { ...plan, first_on: "2027-01-06", next_on: "2027-01-06" } }),
            shop("not agreed", { balance: 4_000_000, plan: { ...plan, agreed_on: null } }),
        ));
        expect(asks.map((a) => [a.shop.name, a.amount, a.why])).toEqual([["today", 500_000, "step"], ["both", 1_000_000, "late"], ["late", 800, "late"]]);
    });

    it("puts a due promise first, then the most late money, and the ones reminded today last", () => {
        const asks = asksOfToday(home(
            shop("late small", { balance: 300, late: 100 }),
            shop("late big", { balance: 900, late: 800 }),
            shop("promised", { balance: 500, promise_on: "2026-12-30", promise_amount: 50 }),
            shop("reminded", { balance: 5000, late: 5000, reminded_on: "2026-12-30" }),
            shop("reminded before", { balance: 700, late: 700, reminded_on: "2026-12-28" }),
        ));
        expect(asks.map((a) => [a.shop.name, a.amount])).toEqual([["promised", 50], ["late big", 800], ["reminded before", 700], ["late small", 100], ["reminded", 5000]]);
    });

    it("waits for a promise of a later day, even when money is late", () => {
        expect(asksOfToday(home(shop("a", { balance: 500, late: 500, promise_on: "2027-01-02", promise_amount: 500 })))).toEqual([]);
    });

    it("never asks for more than what is owed, nor from a shop that owes nothing", () => {
        const asks = asksOfToday(home(
            shop("paid some", { balance: 200, promise_on: "2026-12-29", promise_amount: 900 }),
            shop("no amount", { balance: 150, promise_on: "2026-12-29" }),
            shop("clean", { balance: 0, promise_on: "2026-12-29", promise_amount: 900 }),
            shop("credit", { balance: -400, promise_on: "2026-12-29" }),
        ));
        expect(asks.map((a) => [a.shop.name, a.amount])).toEqual([["paid some", 200], ["no amount", 150]]);
    });
});

describe("shops that stopped coming", () => {
    it("means more than twice their usual time, the longest first", () => {
        const gone = goneQuiet(home(
            shop("exactly twice", { last_list: "2026-12-10", usual_days: 10 }),
            shop("a day more", { last_list: "2026-12-09", usual_days: 10 }),
            shop("long gone", { last_list: "2026-10-01", usual_days: 14 }),
            shop("no habit yet", { last_list: "2026-01-01" }),
            shop("greeted today", { last_list: "2026-10-01", usual_days: 5, greeted_on: "2026-12-30" }),
        ));
        expect(gone.map((g) => [g.shop.name, g.days])).toEqual([["long gone", 90], ["a day more", 21]]);
    });
});

describe("filters, order and search", () => {
    const all = [
        shop("محل النور", { balance: 500, late: 10, oldest: "2026-12-01", debt_limit: 400, contact: "أبو علي", phone: "07700000101", area: "الكرادة" }),
        shop("أسواق الفرات", { balance: 900, late: 10, oldest: "2026-11-01" }),
        shop("عطور سامراء", { balance: 0 }),
        shop("شموع بابل", { balance: -50 }),
    ];

    it("keeps the right shops in each filter", () => {
        const by = shopsBy(home(...all));
        expect(names(by.over)).toEqual(["محل النور"]);
        expect(names(by.clean)).toEqual(["عطور سامراء", "شموع بابل"]);
        expect(names(by.ask)).toEqual(["محل النور", "أسواق الفرات"]);
        expect(by.all).toHaveLength(4);
    });

    it("finds the shops that hold goods on trial, whatever they owe", () => {
        expect(names(shopsBy(home(shop("واحد", { trial_pieces: 4 }), shop("ثاني", { balance: 5 }))).trial)).toEqual(["واحد"]);
    });

    it("sorts without touching the list it was given", () => {
        expect(names(sortShops(all, "late")).slice(0, 2)).toEqual(["أسواق الفرات", "محل النور"]);
        expect(names(sortShops(all, "most"))).toEqual(["أسواق الفرات", "محل النور", "عطور سامراء", "شموع بابل"]);
        expect(names(sortShops(all, "oldest")).slice(0, 2)).toEqual(["أسواق الفرات", "محل النور"]);
        expect(names(sortShops(all, "name"))).toEqual(["أسواق الفرات", "شموع بابل", "عطور سامراء", "محل النور"]);
        expect(all[0].name).toBe("محل النور");
    });

    it.each(["النور", "ابو علي", "بغداد النور", "الكراده", "0770 000 0101", "٠٧٧٠", "+964 770 000 0101", "009647700000101", "  "])("finds a shop by «%s»", (search) => {
        expect(matchesShop(all[0], "بغداد", search)).toBe(true);
    });

    it.each(["الفرات", "0781", "النور البصرة"])("does not find it by «%s»", (search) => {
        expect(matchesShop(all[0], "بغداد", search)).toBe(false);
    });

    it("does not take what the merchant owes one shop off what the others owe", () => {
        expect(owedInAll(all)).toBe(1400);
    });
});
