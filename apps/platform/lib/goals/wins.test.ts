import { beforeEach, describe, expect, it } from "vitest";
import type { ShopDay } from "./shop-day";
import type { ShopRecords } from "./records";
import { isTimeForWin, nextWin, readSeenWins, rememberWin, skipGoalAlreadyMet, type Win } from "./wins";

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
        if (win) rememberWin("a", win, 0);
        expect(nextWin(day(), readSeenWins("a"))).toBeNull();
        expect(nextWin(day({ day: "2026-12-25" }), readSeenWins("a"))).not.toBeNull();
        // Raised after it was reached, then reached again.
        expect(nextWin(day({ goal: 5, orders: 5 }), readSeenWins("a"))).not.toBeNull();
    });

    it("the first order ever comes before the goal it also made", () => {
        const both = day({ goal: 1, orders: 1, first_order: first });
        const win = nextWin(both, readSeenWins("b"));
        expect(win?.kind).toBe("first");
        if (win) rememberWin("b", win, 0);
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

describe("records", () => {
    const ago = (days: number) => new Date(Date.UTC(2026, 11, 24 - days)).toISOString().slice(0, 10);
    const records: ShopRecords = {
        until: ago(1), since: ago(60), from: "2026-10-01", days: zeros(84),
        hour: { day: ago(30), hour: 16, orders: 4, hours: zeros(24) }, day: { day: ago(30), orders: 9 }, week: null, month: null,
    };
    const rush = day({ orders: 10, hours: zeros(24).map((n, i) => (i === 13 ? 10 : n)) });

    it("come after the goal, the day before its hour, each once", () => {
        const kinds: string[] = [];
        for (let win = nextWin(rush, readSeenWins("r"), records); win; win = nextWin(rush, readSeenWins("r"), records)) {
            kinds.push(win.kind);
            rememberWin("r", win, 0);
        }
        expect(kinds).toEqual(["goal", "day", "hour"]);
        expect(nextWin(rush, readSeenWins("q"))?.kind).toBe("goal");
    });

    it("a day told as the best of its month is told again when it becomes the best of all, not the other way", () => {
        const win: Win = { kind: "day", day: "2026-12-24", orders: 8, ever: false, before: { day: "2026-12-01", orders: 7 }, days: [] };
        rememberWin("s", win, 0);
        const seen = { ...readSeenWins("s"), goal: "2026-12-24:3" };
        expect(nextWin(rush, seen, records)).toMatchObject({ kind: "day", ever: true });
        rememberWin("s", { ...win, ever: true }, 0);
        expect(nextWin(rush, { ...readSeenWins("s"), goal: "2026-12-24:3" }, records)?.kind).toBe("hour");
    });
});

it("two wins of the same minute come apart", () => {
    rememberWin("t", { kind: "goal", day: day(), goal: 3, at: "" }, 1_000_000);
    expect(isTimeForWin(1_010_000)).toBe(false);
    expect(isTimeForWin(1_045_000)).toBe(true);
});
