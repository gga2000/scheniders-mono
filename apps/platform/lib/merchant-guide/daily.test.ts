import { describe, expect, it } from "vitest";
import { DAILY_STEPS, calmPage, dailyView, streakOf, type DailyFacts } from "./daily";

const NOTHING: DailyFacts = { open: true, order: false, products: false, delivery: false, share: false, ring: false, look: false };
const dayOf = (iso: string): string => iso.slice(0, 10);
const view = (facts: Partial<DailyFacts>, recorded: { event: string; created_at: string }[], today: string) =>
    dailyView({ facts: { ...NOTHING, ...facts }, recorded, today, dayOf });

describe("the streak", () => {
    it("counts days in a row up to today", () => {
        expect(streakOf(new Set(["2026-12-22", "2026-12-23", "2026-12-24"]), "2026-12-24")).toBe(3);
    });

    it("is not broken by a day that is still open", () => {
        expect(streakOf(new Set(["2026-12-22", "2026-12-23"]), "2026-12-24")).toBe(2);
    });

    it("starts again after a missed day", () => {
        expect(streakOf(new Set(["2026-12-21", "2026-12-22"]), "2026-12-24")).toBe(0);
        expect(streakOf(new Set(["2026-12-21", "2026-12-22", "2026-12-24"]), "2026-12-24")).toBe(1);
    });

    it("runs over a month and a year end", () => {
        expect(streakOf(new Set(["2026-12-31", "2027-01-01"]), "2027-01-01")).toBe(2);
    });
});

describe("where the merchant stands", () => {
    const opened = { event: "basics_done", created_at: "2026-12-23T10:00:00Z" };

    it("starts with the shop opened and the first order next", () => {
        const v = view({}, [opened], "2026-12-24");
        expect(v).toMatchObject({ doneCount: 1, next: "order", doneToday: false, streak: 1 });
    });

    it("counts a step the shop shows but the record doesn't hold yet as today's", () => {
        const v = view({ order: true }, [opened], "2026-12-24");
        expect(v).toMatchObject({ doneCount: 2, next: "products", doneToday: true, streak: 2 });
    });

    it("keeps a recorded step done after the shop changes, and skips one done early", () => {
        const v = view({}, [opened, { event: "day_products_done", created_at: "2026-12-23T11:00:00Z" }], "2026-12-24");
        expect(v.steps.find((s) => s.id === "products")?.done).toBe(true);
        expect(v.next).toBe("order");
    });

    it("has nothing next once all seven are done", () => {
        const all = Object.fromEntries(DAILY_STEPS.map((id) => [id, true]));
        expect(view(all, [opened], "2026-12-24")).toMatchObject({ doneCount: 7, next: null });
    });
});

it("opens by itself only over lists and overviews", () => {
    expect(calmPage("/orders")).toBe(true);
    expect(calmPage("/products/new")).toBe(false);
    expect(calmPage("/store/edit")).toBe(false);
    expect(calmPage("/till")).toBe(false);
});
