import { describe, expect, it } from "vitest";
import {
    NEW_DRAFT,
    dayEnd,
    dayStart,
    draftAsRule,
    draftFromRow,
    draftProblem,
    keptByProduct,
    offerState,
    rowFromDraft,
    type OfferDraft,
} from "./builder-model";

const draft = (patch: Partial<OfferDraft>): OfferDraft => ({ ...NEW_DRAFT, ...patch });

describe("dates", () => {
    it("runs a Baghdad day from its midnight to the next", () => {
        expect(dayStart("2026-12-20")).toBe("2026-12-19T21:00:00.000Z");
        expect(dayEnd("2026-12-31")).toBe("2026-12-31T21:00:00.000Z");
    });
    it("reads back the days it saved", () => {
        const row = { ...rowFromDraft(draft({ startsOn: "2026-12-20", endsOn: "2026-12-31" }), "x"), id: "o", created_at: "", loss_confirmed_at: null };
        const back = draftFromRow(row);
        expect([back.startsOn, back.endsOn]).toEqual(["2026-12-20", "2026-12-31"]);
    });
});

describe("rowFromDraft", () => {
    it("keeps conditions on a delivery offer", () => {
        const row = rowFromDraft(draft({ minSubtotalIqd: 50_000, governorates: ["BG"] }), "x");
        expect(row).toMatchObject({ reward_kind: "free_delivery", reward_value: null, min_subtotal_iqd: 50_000, governorates: ["BG"] });
    });
    it("drops conditions from a price offer: the store prices it on every order", () => {
        const row = rowFromDraft(draft({ rewardKind: "percent", rewardValue: 10, minSubtotalIqd: 50_000, minPieces: 3 }), "x");
        expect(row).toMatchObject({ min_subtotal_iqd: null, min_pieces: null, governorates: null, reward_value: 10 });
    });
    it("sends no product list for a store offer", () => {
        expect(rowFromDraft(draft({ productIds: ["a"] }), "x").product_ids).toEqual([]);
    });
});

describe("draftProblem", () => {
    it("asks for products, a value, a sane percent and dates in order", () => {
        expect(draftProblem(draft({ scopeKind: "products" }), [])).toBe("products");
        expect(draftProblem(draft({ rewardKind: "amount", rewardValue: null }), [])).toBe("value");
        expect(draftProblem(draft({ rewardKind: "percent", rewardValue: 120 }), [])).toBe("percent");
        expect(draftProblem(draft({ startsOn: "2026-12-31", endsOn: "2026-12-20" }), [])).toBe("dates");
        expect(draftProblem(draft({ rewardKind: "fixed_price", rewardValue: 40_000 }), [29_750, 36_750])).toBe("fixed_high");
        expect(draftProblem(draft({}), [])).toBeNull();
    });
});

describe("keptByProduct", () => {
    const products = [
        { id: "envoy", name: "Envoy", price: 29_750, cost: 12_000 },
        { id: "fusion", name: "Fusion", price: 36_750, cost: null },
    ];
    it("puts the worst product first and counts the per-order cost once", () => {
        const rows = keptByProduct(draft({ rewardKind: "percent", rewardValue: 10 }), products, 55, 5_000);
        expect(rows[0]).toMatchObject({ id: "envoy", after: 26_750, kept: 26_750 - 12_000 - 55 });
        expect(rows[1]).toMatchObject({ id: "fusion", kept: null });
    });
    it("takes off the delivery the shop now pays on a free-delivery offer", () => {
        expect(keptByProduct(draft({}), products, 55, 5_000)[0].kept).toBe(29_750 - 12_000 - 55 - 5_000);
        expect(keptByProduct(draft({ rewardKind: "delivery_fee", rewardValue: 2_000 }), products, 55, 5_000)[0].kept).toBe(29_750 - 12_000 - 55 - 3_000);
    });
});

describe("offerState", () => {
    const now = Date.parse("2026-12-20T10:00:00Z");
    it("reads off, soon, live and over", () => {
        expect(offerState({ is_active: false, starts_at: null, ends_at: null }, now)).toBe("off");
        expect(offerState({ is_active: true, starts_at: "2026-12-21T00:00:00Z", ends_at: null }, now)).toBe("soon");
        expect(offerState({ is_active: true, starts_at: null, ends_at: "2026-12-20T09:00:00Z" }, now)).toBe("over");
        expect(offerState({ is_active: true, starts_at: null, ends_at: null }, now)).toBe("live");
    });
});

describe("draftAsRule", () => {
    it("prices a discount on every order, whatever the draft held from a delivery offer", () => {
        const rule = draftAsRule(draft({ rewardKind: "percent", rewardValue: 10, minSubtotalIqd: 50_000 }));
        expect(rule?.condition.minSubtotalIqd).toBeNull();
    });
});
