import { describe, expect, it } from "vitest";
import type { Order } from "@/types/order";
import { phoneRows } from "./phone-rows";

// Midday in Baghdad, 25 December.
const NOW = Date.parse("2026-12-25T09:00:00.000Z");
const order = (id: string, at: string, scheduled_date?: string) => ({ id, created_at: at, status: "new", scheduled_date }) as unknown as Order;
const lines = (orders: Order[], byDay = true) => phoneRows(orders, byDay, NOW).map((row) => (row.kind === "order" ? row.id : `${row.day ?? "later"} (${row.count})`));

describe("the phone list's day headings", () => {
    it("a list of one day has none", () => {
        expect(lines([order("b", "2026-12-25T08:00:00Z"), order("a", "2026-12-25T06:00:00Z")])).toEqual(["b", "a"]);
        expect(lines([])).toEqual([]);
    });

    it("a queue or a search has none: its rows come in their own order", () => {
        expect(lines([order("a", "2026-12-20T08:00:00Z"), order("b", "2026-12-25T08:00:00Z")], false)).toEqual(["a", "b"]);
    });

    it("each day gets its own, by Baghdad's midnight", () => {
        expect(lines([
            order("c", "2026-12-25T08:00:00Z"),
            // 00:30 in Baghdad on the 25th, still the 24th in UTC.
            order("b", "2026-12-24T21:30:00Z"),
            order("a", "2026-12-24T20:30:00Z"),
        ])).toEqual(["2026-12-25 (2)", "c", "b", "2026-12-24 (1)", "a"]);
    });

    it("orders put off to a later day wait under one heading, whatever day they arrived", () => {
        expect(lines([
            order("today", "2026-12-25T08:00:00Z"),
            order("later-2", "2026-12-25T07:00:00Z", "2026-12-27"),
            order("later-1", "2026-12-23T07:00:00Z", "2026-12-26"),
        ])).toEqual(["2026-12-25 (1)", "today", "later (2)", "later-2", "later-1"]);
    });
});
