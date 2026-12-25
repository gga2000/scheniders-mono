import { beforeEach, describe, expect, it } from "vitest";
import type { ShopDay } from "./shop-day";
import { nextWin, readSeenWins, rememberWin, skipGoalAlreadyMet } from "./wins";

const zeros = (n: number) => Array.from({ length: n }, () => 0);
const day = (over: Partial<ShopDay> = {}): ShopDay => ({
    day: "2026-12-24", goal: 3, orders: 3, hours: zeros(24), before: zeros(14),
    reached_at: "2026-12-24T15:12:00Z", last_order_at: "2026-12-24T15:12:00Z", first_order: null, ...over,
});
const first = { id: "11111111-1111-4111-8111-111111111111", order_id: "4261224001", customer: "زينب كريم", city: "بغداد", price: 25_000, at: "2026-12-24T09:00:00Z" };

beforeEach(() => localStorage.clear());

describe("nextWin", () => {
    it("celebrates the goal once for a day and a goal", () => {
        const win = nextWin(day(), readSeenWins("a"));
        expect(win).toMatchObject({ kind: "goal", goal: 3 });
        if (win) rememberWin("a", win);
        expect(nextWin(day(), readSeenWins("a"))).toBeNull();
        expect(nextWin(day({ day: "2026-12-25" }), readSeenWins("a"))).not.toBeNull();
        // Raised after it was reached, then reached again.
        expect(nextWin(day({ goal: 5, orders: 5 }), readSeenWins("a"))).not.toBeNull();
    });

    it("the first order ever comes before the goal it also made", () => {
        const both = day({ goal: 1, orders: 1, first_order: first });
        const win = nextWin(both, readSeenWins("b"));
        expect(win?.kind).toBe("first");
        if (win) rememberWin("b", win);
        expect(nextWin(both, readSeenWins("b"))?.kind).toBe("goal");
    });

    it("says nothing with no goal, or before it is reached", () => {
        expect(nextWin(day({ goal: null, reached_at: null }), {})).toBeNull();
        expect(nextWin(day({ orders: 2, reached_at: null }), {})).toBeNull();
    });

    it("a goal set under what already came in is not a win", () => {
        skipGoalAlreadyMet("c", day(), 2);
        expect(nextWin(day({ goal: 2 }), readSeenWins("c"))).toBeNull();
        skipGoalAlreadyMet("d", day(), 9);
        expect(readSeenWins("d")).toEqual({});
    });
});

it("one shop's celebrations are not another's, and a broken note is no note", () => {
    localStorage.setItem("fermiWins:e", "not json");
    expect(readSeenWins("e")).toEqual({});
    localStorage.setItem("fermiWins:f", JSON.stringify({ first: true }));
    expect(readSeenWins("f")).toEqual({ first: true });
    expect(readSeenWins("g")).toEqual({});
});
