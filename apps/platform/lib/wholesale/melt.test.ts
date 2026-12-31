import { describe, expect, it } from "vitest";
import { hasMelted, meltedAt, roughly, wallOf } from "./melt";
import type { Melt } from "./schemas";

const melt = (over: Partial<Melt> = {}): Melt & { rate: number } => ({
    today: "2026-12-31", rates_since: "2026-10-01", piece_cost: 10_000,
    debts: [
        { shop_id: "a", shop: "النور", day: "2026-10-02", owed: 3_600_000, rate: 1500 },
        { shop_id: "b", shop: "السلام", day: "2026-12-30", owed: 1_800_000, rate: 1600 },
        { shop_id: "a", shop: "النور", day: "2026-12-30", owed: 360_000, rate: 1600 },
    ],
    ...over, rate: 1600,
});

describe("what the dollar took from the debts", () => {
    it("counts the cartons they bought then and buy now", () => {
        const now = meltedAt(melt(), 1600);
        // A carton is 360,000 today, and was 337,500 at 1,500.
        expect([now.unit, now.owed, roughly(now.bought), roughly(now.buys)]).toEqual(["cartons", 5_760_000, 17, 16]);
        expect(now.bought).toBeCloseTo(3_600_000 / 337_500 + 6);
        expect(Math.round(now.lost)).toBe(240_000);
    });

    it("names the shops whose debt lost, with their oldest day", () => {
        expect(meltedAt(melt(), 1600).shops.map((s) => [s.id, s.owed, s.days, Math.round(s.lost)])).toEqual([["a", 3_960_000, 90, 240_000]]);
        expect(meltedAt(melt(), 1700).shops.map((s) => s.id)).toEqual(["a", "b"]);
        expect(meltedAt(melt(), 1500).shops).toEqual([]);
    });

    it("counts in hundreds of dollars where no cost is written", () => {
        const now = meltedAt(melt({ piece_cost: null }), 1600);
        expect([now.unit, roughly(now.buys)]).toEqual(["hundreds", 36]);
    });

    it("has nothing to say before the dollar moved", () => {
        expect(hasMelted(melt())).toBe(true);
        expect(hasMelted(melt({ debts: [{ shop_id: "a", shop: "النور", day: "2026-12-30", owed: 100, rate: 1600 }] }))).toBe(false);
        expect(hasMelted({ ...melt(), rate: null })).toBe(false);
    });

    it("draws one block for each carton, or a share of a full wall", () => {
        expect(wallOf({ bought: 26.4, buys: 22.1 })).toEqual({ blocks: 26, standing: 22, across: 8 });
        expect(wallOf({ bought: 400, buys: 300 })).toEqual({ blocks: 48, standing: 36, across: 12 });
        expect(wallOf({ bought: 20, buys: 25 })).toEqual({ blocks: 20, standing: 20, across: 8 });
    });
});
