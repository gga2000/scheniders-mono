import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasPhonePicks, phoneOrdersList, type PhoneListFacts, type PhoneListPicks } from "@/lib/orders/phone-list";
import type { Order } from "@/types/order";

const order = (id: string, extra: Partial<Order> = {}) =>
    ({ id, phone: id, created_at: "2026-10-20T08:00:00.000Z", status: "new", items: [], ...extra }) as unknown as Order;
const ids = (rows: Order[]) => rows.map((row) => row.id);

const NO_PICKS: PhoneListPicks = { riskLevel: undefined, dueToday: false, duplicatesOnly: false, stuckOnly: false };
const facts = (extra: Partial<PhoneListFacts> = {}): PhoneListFacts => ({ rowsAre: "days", stuckIds: new Set(), ordersOf: () => 1, ...extra });

const rows = [
    order("old", { created_at: "2026-10-01T10:00:00.000Z" }),
    order("new", { created_at: "2026-10-20T08:00:00.000Z" }),
    order("due", { created_at: "2026-10-05T10:00:00.000Z", scheduled_date: "2026-10-20" }),
    order("parked", { created_at: "2026-10-20T08:30:00.000Z", scheduled_date: "2026-10-28" }),
    order("refused", { created_at: "2026-10-02T10:00:00.000Z", status: "rejected" }),
];

describe("the phone's orders list", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-10-20T09:00:00.000Z"));
    });
    afterEach(() => vi.useRealTimers());

    it("shows the picked days newest first, orders kept for a later day last, and leaves the rows it was given alone", () => {
        const given = [...rows];
        expect(ids(phoneOrdersList(given, NO_PICKS, facts()))).toEqual(["new", "due", "refused", "old", "parked"]);
        expect(ids(given)).toEqual(ids(rows));
    });

    it("narrows to each pick by the computer list's own rule", () => {
        expect(ids(phoneOrdersList(rows, { ...NO_PICKS, dueToday: true }, facts()))).toEqual(["due"]);
        expect(ids(phoneOrdersList(rows, { ...NO_PICKS, riskLevel: "flagged" }, facts()))).toContain("refused");
        expect(ids(phoneOrdersList(rows, { ...NO_PICKS, duplicatesOnly: true }, facts({ ordersOf: (phone) => (phone === "old" ? 2 : 1) })))).toEqual(["old"]);
        expect(ids(phoneOrdersList(rows, { ...NO_PICKS, stuckOnly: true }, facts({ stuckIds: new Set(["refused"]) })))).toEqual(["refused"]);
    });

    it("keeps a Prime queue in the order its work goes", () => {
        expect(ids(phoneOrdersList(rows, NO_PICKS, facts({ rowsAre: "queue" })))).toEqual(ids(rows));
        expect(ids(phoneOrdersList(rows, { ...NO_PICKS, dueToday: true }, facts({ rowsAre: "queue" })))).toEqual(["due"]);
    });

    it("shows what a search found as it came, whatever else is picked", () => {
        const everything: PhoneListPicks = { riskLevel: "flagged", dueToday: true, duplicatesOnly: true, stuckOnly: true };
        expect(ids(phoneOrdersList(rows, everything, facts({ rowsAre: "found" })))).toEqual(ids(rows));
    });

    it("knows when nothing is picked", () => {
        expect(hasPhonePicks(NO_PICKS)).toBe(false);
        expect(hasPhonePicks({ ...NO_PICKS, stuckOnly: true })).toBe(true);
        expect(hasPhonePicks({ ...NO_PICKS, riskLevel: "high" })).toBe(true);
    });
});
