import { describe, expect, it } from "vitest";
import { buildSuggestions, suggestedPrice } from "./offer-suggestions";
import type { OfferProduct } from "./offers-view";

const product = (id: string, price: number, cost: number | null, over: Partial<OfferProduct> = {}): OfferProduct => ({
    id,
    name: id,
    price,
    cost,
    status: "active",
    is_archived: false,
    is_supply: false,
    is_visible: true,
    ...over,
});
const products = new Map([
    ["envoy", product("envoy", 38500, 14200)],
    ["fusion", product("fusion", 36750, 10650)],
    ["wayfer", product("wayfer", 36750, 12000)],
    ["hidden", product("hidden", 30000, 9000, { is_visible: false })],
]);
const none = { deals: [], bumps: [], products, dismissed: new Set<string>() };

describe("offer ideas", () => {
    it("prices an idea about 9% off, never at or below cost", () => {
        expect(suggestedPrice(38500, 14200)).toBe(35000);
        expect(suggestedPrice(10000, 9500)).toBeNull();
        expect(suggestedPrice(800, null)).toBeNull();
    });

    it("turns the biggest pairs into at most two ideas", () => {
        const ideas = buildSuggestions({
            ...none,
            insights: {
                later: [
                    { from_id: "fusion", to_id: "envoy", count: 2 },
                    { from_id: "wayfer", to_id: "envoy", count: 5 },
                ],
                together: [{ from_id: "envoy", to_id: "fusion", count: 3 }],
                quantity: [],
            },
        });
        expect(ideas.map((i) => i.key)).toEqual(["after:wayfer:envoy", "form:envoy:fusion"]);
        expect(ideas[0]).toMatchObject({ price: 35000, storePrice: 38500, count: 5 });
    });

    it("skips what the shop already offers, closed ideas, hidden products and the same pair twice", () => {
        const insights = {
            later: [
                { from_id: "fusion", to_id: "envoy", count: 9 },
                { from_id: "envoy", to_id: "fusion", count: 8 },
                { from_id: "hidden", to_id: "envoy", count: 7 },
            ],
            together: [{ from_id: "wayfer", to_id: "envoy", count: 6 }],
            quantity: [],
        };
        const deal = { trigger_product_ids: ["fusion"], trigger_category_ids: [] } as unknown as Parameters<typeof buildSuggestions>[0]["deals"][number];
        const bump = { product_id: "wayfer", bump_product_id: "envoy" } as unknown as Parameters<typeof buildSuggestions>[0]["bumps"][number];
        expect(buildSuggestions({ ...none, insights, deals: [deal], bumps: [bump] }).map((i) => i.key)).toEqual(["after:envoy:fusion"]);
        expect(buildSuggestions({ ...none, insights, dismissed: new Set(["after:fusion:envoy"]) }).map((i) => i.key)).toEqual(["after:envoy:fusion", "form:wayfer:envoy"]);
        // The same two products are one idea, the bigger one.
        expect(buildSuggestions({ ...none, insights }).map((i) => i.key)).toEqual(["after:fusion:envoy", "form:wayfer:envoy"]);
    });

    it("no form add-on for B after A when the thank-you page after A already sells B", () => {
        const deal = { trigger_product_ids: ["envoy"], trigger_category_ids: [], offer_product_id: "wayfer", last_chance_product_id: "fusion" } as unknown as Parameters<typeof buildSuggestions>[0]["deals"][number];
        const insights = {
            later: [],
            together: [
                { from_id: "envoy", to_id: "wayfer", count: 9 },
                { from_id: "envoy", to_id: "fusion", count: 8 },
                { from_id: "fusion", to_id: "wayfer", count: 7 },
            ],
            quantity: [],
        };
        expect(buildSuggestions({ ...none, insights, deals: [deal] }).map((i) => i.key)).toEqual(["form:fusion:wayfer"]);
    });
});
