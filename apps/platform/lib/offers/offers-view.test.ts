import { describe, expect, it } from "vitest";
import {
    EMPTY_STATS,
    bumpGroupWrites,
    groupBumps,
    hiddenReason,
    isLosing,
    offerDraftProblem,
    offerNumbers,
    offerSaveRefusal,
    offerStatsSchema,
    parseAmount,
    placementNumbers,
    returnRate,
    shopNumbers,
    takeRate,
    type BumpRow,
    type OfferProduct,
    type OfferStats,
} from "./offers-view";

const bump = (over: Partial<BumpRow>): BumpRow => ({
    id: "b1",
    product_id: "p1",
    bump_product_id: "add",
    discount_percentage: 0,
    fixed_price: 12000,
    is_active: true,
    headline: null,
    description: null,
    display_order: 0,
    loss_confirmed_at: null,
    starts_at: null,
    ends_at: null,
    ...over,
});

const line = (over: Partial<OfferStats["lines"][number]>): OfferStats["lines"][number] => ({
    source: "deal",
    offer_id: "d1",
    placement: "after_order",
    orders: 0,
    delivered_orders: 0,
    returned_orders: 0,
    delivered_qty: 0,
    returned_qty: 0,
    delivered_revenue: 0,
    delivered_cost: 0,
    cost_missing: false,
    ...over,
});

const product = (over: Partial<OfferProduct>): OfferProduct => ({
    id: "p",
    name: "Serum",
    price: 18000,
    status: "active",
    is_archived: false,
    is_supply: false,
    is_visible: true,
    ...over,
});

describe("the counts from offer_stats", () => {
    const stats: OfferStats = {
        events: [
            { source: "deal", offer_id: "d1", placement: "after_order", shown: 40, taken: 6, declined: 30 },
            { source: "deal", offer_id: "d1", placement: "last_chance", shown: 30, taken: 3, declined: 27 },
            { source: "deal", offer_id: "d1", placement: "confirm_helper", shown: 5, taken: 2, declined: 1 },
            { source: "bump", offer_id: "b1", placement: "form", shown: 10, taken: 4, declined: 0 },
            { source: "bump", offer_id: "b2", placement: "form", shown: 6, taken: 1, declined: 0 },
        ],
        lines: [
            line({ offer_id: "d1", placement: "after_order", orders: 6, delivered_orders: 4, returned_orders: 1, delivered_qty: 4, delivered_revenue: 76000, delivered_cost: 49588 }),
            line({ offer_id: "d1", placement: "last_chance", orders: 3, delivered_orders: 2, delivered_qty: 2, delivered_revenue: 38000, delivered_cost: 24794 }),
            line({ source: "bump", offer_id: "b1", placement: "form", orders: 4, delivered_orders: 3, delivered_qty: 3, delivered_revenue: 36000, delivered_cost: 22500 }),
        ],
        baseline: { closed: 100, returned: 10 },
        can_see_cost: true,
    };

    it("adds every placement of one offer, and keeps other offers out", () => {
        const n = offerNumbers(stats, "deal", "d1");
        expect(n).toMatchObject({ shown: 75, taken: 11, declined: 58, delivered: 6, returned: 1 });
        expect(n.profit).toBe(76000 - 49588 + 38000 - 24794);
    });

    it("narrows to the placements asked for", () => {
        expect(offerNumbers(stats, "deal", "d1", ["last_chance"]).taken).toBe(3);
        expect(offerNumbers(stats, "deal", "d1", ["after_order"]).shown).toBe(40);
    });

    it("adds the rows of an add-on group", () => {
        expect(offerNumbers(stats, "bump", ["b1", "b2"])).toMatchObject({ shown: 16, taken: 5, delivered: 3 });
    });

    it("shows no profit to a member who may not see cost, or while a delivered unit has no cost", () => {
        expect(offerNumbers({ ...stats, can_see_cost: false }, "deal", "d1").profit).toBeNull();
        const missing = { ...stats, lines: [line({ delivered_orders: 1, delivered_qty: 1, delivered_revenue: 19000, delivered_cost: null, cost_missing: true })] };
        expect(offerNumbers(missing, "deal", "d1").profit).toBeNull();
    });

    it("totals the shop and one placement", () => {
        const shop = shopNumbers(stats);
        expect(shop.orders).toBe(13);
        expect(shop.taken).toBe(16);
        expect(placementNumbers(stats, "confirm_helper")).toMatchObject({ shown: 5, taken: 2 });
    });

    it("reads a missing or broken answer as no numbers", () => {
        expect(offerStatsSchema.parse({ events: "x", lines: null, baseline: {}, can_see_cost: "yes" })).toEqual({
            events: [],
            lines: [],
            baseline: { closed: 0, returned: 0 },
            can_see_cost: false,
        });
        expect(offerNumbers(EMPTY_STATS, "deal", "d1")).toMatchObject({ shown: 0, taken: 0, profit: null });
    });

    it("warns when offer orders come back clearly more often than the rest", () => {
        const bad: OfferStats = { ...stats, lines: [line({ delivered_orders: 15, returned_orders: 6 })] };
        expect(offerNumbers(bad, "deal", "d1").refusalWarning).toBe(true);
        const fine: OfferStats = { ...stats, lines: [line({ delivered_orders: 18, returned_orders: 2 })] };
        expect(offerNumbers(fine, "deal", "d1").refusalWarning).toBe(false);
    });

    it("rounds rates and has none before anyone saw it", () => {
        expect(takeRate({ shown: 40, taken: 6 })).toBe(15);
        expect(takeRate({ shown: 0, taken: 0 })).toBeNull();
        expect(returnRate(0, 0)).toBeNull();
        expect(returnRate(3, 1)).toBe(33);
    });
});

describe("add-on groups", () => {
    it("puts rows with the same add-on, price and words together", () => {
        const groups = groupBumps([
            bump({ id: "b1", product_id: "p1" }),
            bump({ id: "b2", product_id: "p2", is_active: false }),
            bump({ id: "b3", product_id: "p3", fixed_price: 10000 }),
            bump({ id: "b4", product_id: "p4", fixed_price: null, discount_percentage: 20 }),
        ]);
        expect(groups.map((g) => g.rows.map((r) => r.id))).toEqual([["b1", "b2"], ["b3"], ["b4"]]);
        expect(groups[0]).toMatchObject({ trigger_product_ids: ["p1", "p2"], is_active: true, loss_confirmed: false });
    });

    it("keeps the below-cost mark of any row", () => {
        const [g] = groupBumps([bump({ id: "b1" }), bump({ id: "b2", product_id: "p2", loss_confirmed_at: "2026-12-06T00:00:00Z" })]);
        expect(g.loss_confirmed).toBe(true);
    });

    it("writes one row per trigger and removes only the group's rows that lost theirs", () => {
        const all = [
            bump({ id: "b1", product_id: "p1" }),
            bump({ id: "b2", product_id: "p2" }),
            bump({ id: "other", product_id: "p3", fixed_price: 9000 }),
        ];
        const previous = all.slice(0, 2);
        // p2 dropped, p3 moves in from another group (same pair: updated in place, not removed).
        expect(bumpGroupWrites(all, previous, "add", ["p1", "p3", "p3"])).toEqual({ upsertFor: ["p1", "p3"], removeIds: ["b2"] });
    });

    it("never offers a product as its own add-on", () => {
        expect(bumpGroupWrites([], [], "add", ["add", "p1"]).upsertFor).toEqual(["p1"]);
    });

    it("drops the old rows when the add-on product changes", () => {
        const previous = [bump({ id: "b1", product_id: "p1" })];
        expect(bumpGroupWrites(previous, previous, "new-add", ["p1"])).toEqual({ upsertFor: ["p1"], removeIds: ["b1"] });
    });
});

describe("losing money", () => {
    it("is a loss by visible cost or by the database's mark", () => {
        expect(isLosing([{ price: 10000, cost: 12397 }], false)).toBe(true);
        expect(isLosing([{ price: 19000, cost: 12397 }], false)).toBe(false);
        expect(isLosing([{ price: 19000, cost: null }], true)).toBe(true);
        expect(isLosing([{ price: null, cost: 12397 }], false)).toBe(false);
    });

    it("reads the database's refusals", () => {
        expect(offerSaveRefusal({ message: "offer_cost_missing", code: "P0001" })).toBe("cost_missing");
        expect(offerSaveRefusal({ message: "offer_below_cost", code: "P0001" })).toBe("below_cost");
        expect(offerSaveRefusal({ message: "dup", code: "23505" })).toBe("duplicate");
        expect(offerSaveRefusal(new Error("network"))).toBeNull();
        expect(offerSaveRefusal(null)).toBeNull();
    });
});

describe("when the store hides an offer", () => {
    it("names the reason the storefront would", () => {
        expect(hiddenReason(undefined)).toBe("missing");
        expect(hiddenReason(product({ status: "draft" }))).toBe("not_live");
        expect(hiddenReason(product({ is_visible: false }))).toBe("not_live");
        expect(hiddenReason(product({ variants: [{ is_enabled: true }] }))).toBe("by_variant");
        expect(hiddenReason(product({ variants: [{ is_enabled: false }] }))).toBeNull();
        expect(hiddenReason(product({ storefront_sold_out: true }))).toBe("out_of_stock");
        expect(hiddenReason(product({ storefront_stock: 0 }))).toBe("out_of_stock");
        expect(hiddenReason(product({}))).toBeNull();
    });
});

describe("the editor's checks", () => {
    const base = {
        type: "after" as const,
        offerProduct: product({ price: 24000 }),
        triggerCount: 0,
        priceMode: "fixed" as const,
        price: 19000,
        percent: null,
        lastChance: null,
    };

    it("reads Arabic and grouped digits as whole dinars", () => {
        expect(parseAmount("19,000")).toBe(19000);
        expect(parseAmount("١٩٠٠٠")).toBe(19000);
        expect(parseAmount("")).toBeNull();
        expect(parseAmount("0")).toBeNull();
    });

    it("lets an after-order offer run on any order", () => {
        expect(offerDraftProblem(base)).toBeNull();
    });

    it("asks for the product, a price below the store's, and a trigger for the form box", () => {
        expect(offerDraftProblem({ ...base, offerProduct: undefined })).toBe("offer");
        expect(offerDraftProblem({ ...base, price: null })).toBe("price");
        expect(offerDraftProblem({ ...base, price: 24000 })).toBe("price_high");
        expect(offerDraftProblem({ ...base, offerProduct: product({ price: 30000, website_price: 24000 }), price: 25000 })).toBe("price_high");
        expect(offerDraftProblem({ ...base, type: "form" })).toBe("trigger");
        expect(offerDraftProblem({ ...base, type: "form", triggerCount: 1, priceMode: "percent", percent: 100 })).toBe("percent");
        expect(offerDraftProblem({ ...base, type: "form", triggerCount: 1, priceMode: "percent", percent: 20 })).toBeNull();
    });

    it("checks the last chance's own product and price", () => {
        expect(offerDraftProblem({ ...base, lastChance: { product: undefined, price: 17000 } })).toBe("last_price");
        expect(offerDraftProblem({ ...base, lastChance: { product: product({ price: 24000 }), price: null } })).toBe("last_price");
        expect(offerDraftProblem({ ...base, lastChance: { product: product({ price: 24000 }), price: 24000 } })).toBe("last_high");
        expect(offerDraftProblem({ ...base, lastChance: { product: product({ price: 24000 }), price: 19000 } })).toBeNull();
    });
});
