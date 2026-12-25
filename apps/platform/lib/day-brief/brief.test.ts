import { describe, expect, it } from "vitest";
import { dayBriefDue, dayBriefView, type DayBriefFacts, type DayBriefRights } from "./brief";

const ALL: DayBriefRights = { confirm: true, pack: true, returns: true };
const quiet: DayBriefFacts = {
    day: "2026-12-24",
    first_day: false,
    night: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    yesterday: { hours: Array.from({ length: 24 }, () => 0), delivered: 0, sales: 0 },
    waiting: 0,
    to_pack: 0,
    returns_ready: 0,
    seen: false,
};
const yesterdayAt = (hours: Record<number, number>, delivered = 0): DayBriefFacts["yesterday"] => ({
    hours: Array.from({ length: 24 }, (_, h) => hours[h] ?? 0),
    delivered,
    sales: delivered * 25_000,
});
const due = (facts: DayBriefFacts, rights = ALL): boolean => dayBriefDue(facts, dayBriefView(facts, rights));

describe("dayBriefView", () => {
    it("leads with the night, and yesterday keeps its own order count", () => {
        const view = dayBriefView({ ...quiet, night: [1, 0, 2], yesterday: yesterdayAt({ 12: 4 }, 3) }, ALL);
        expect(view.lead).toEqual({ kind: "night", orders: 3, hours: [{ hour: 0, count: 1 }, { hour: 1, count: 0 }, { hour: 2, count: 2 }] });
        expect(view.yesterday).toEqual({ orders: 4, delivered: 3, sales: 75_000 });
    });

    it("leads with yesterday after a night with no orders, without saying its count twice", () => {
        const view = dayBriefView({ ...quiet, yesterday: yesterdayAt({ 0: 1, 1: 1, 23: 5 }, 2) }, ALL);
        expect(view.lead).toMatchObject({ kind: "yesterday", orders: 7 });
        if (view.lead.kind !== "yesterday") throw new Error("expected yesterday");
        expect(view.lead.hours).toHaveLength(12);
        expect(view.lead.hours[0]).toEqual({ hour: 0, count: 2 });
        expect(view.lead.hours[11]).toEqual({ hour: 22, count: 5 });
        expect(view.yesterday?.orders).toBeNull();
    });

    it("leaves yesterday out when there is nothing to add", () => {
        expect(dayBriefView({ ...quiet, night: [1] }, ALL).yesterday).toBeNull();
        expect(dayBriefView({ ...quiet, yesterday: yesterdayAt({ 9: 1 }) }, ALL).yesterday).toBeNull();
    });

    it("shows only the work this person can do", () => {
        const facts = { ...quiet, waiting: 3, to_pack: 14, returns_ready: 2 };
        expect(dayBriefView(facts, ALL).rows.map((row) => [row.id, row.count])).toEqual([["waiting", 3], ["toPack", 14], ["returns", 2]]);
        expect(dayBriefView(facts, { confirm: false, pack: true, returns: false }).rows.map((row) => row.id)).toEqual(["toPack"]);
    });
});

describe("dayBriefDue", () => {
    it("comes up for orders, deliveries or work, never for an empty morning", () => {
        expect(due({ ...quiet, night: [1] })).toBe(true);
        expect(due({ ...quiet, yesterday: yesterdayAt({}, 1) })).toBe(true);
        expect(due({ ...quiet, waiting: 1 })).toBe(true);
        expect(due(quiet)).toBe(false);
        expect(due({ ...quiet, returns_ready: 1 }, { ...ALL, returns: false })).toBe(false);
    });

    it("comes once, and not on a shop's first day", () => {
        expect(due({ ...quiet, waiting: 1, seen: true })).toBe(false);
        expect(due({ ...quiet, waiting: 1, first_day: true })).toBe(false);
    });
});
