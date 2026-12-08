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
const NOW = Date.parse("2026-12-08T09:00:00Z");
const none = { deals: [], bumps: [], products, dismissed: new Set<string>(), now: NOW };
type Deal = Parameters<typeof buildSuggestions>[0]["deals"][number];
type Bump = Parameters<typeof buildSuggestions>[0]["bumps"][number];
const running = { is_active: true, starts_at: null, ends_at: null };
const dealOf = (over: Partial<Deal>): Deal => ({ ...running, trigger_product_ids: [], trigger_category_ids: [], offer_product_id: "x", last_chance_product_id: null, ...over }) as Deal;
const bumpOf = (over: Partial<Bump>): Bump => ({ ...running, ...over }) as Bump;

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
        const deal = dealOf({ trigger_product_ids: ["fusion"] });
        const bump = bumpOf({ product_id: "wayfer", bump_product_id: "envoy" });
        expect(buildSuggestions({ ...none, insights, deals: [deal], bumps: [bump] }).map((i) => i.key)).toEqual(["after:envoy:fusion"]);
        expect(buildSuggestions({ ...none, insights, dismissed: new Set(["after:fusion:envoy"]) }).map((i) => i.key)).toEqual(["after:envoy:fusion", "form:wayfer:envoy"]);
        // The same two products are one idea, the bigger one.
        expect(buildSuggestions({ ...none, insights }).map((i) => i.key)).toEqual(["after:fusion:envoy", "form:wayfer:envoy"]);
    });

    it("no form add-on for B after A when the thank-you page after A already sells B", () => {
        const deal = dealOf({ trigger_product_ids: ["envoy"], offer_product_id: "wayfer", last_chance_product_id: "fusion" });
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

    it("offers switched off or past their end cover nothing", () => {
        const insights = { later: [{ from_id: "fusion", to_id: "envoy", count: 9 }], together: [{ from_id: "wayfer", to_id: "envoy", count: 6 }], quantity: [] };
        const ended = new Date(NOW - 60_000).toISOString();
        const deals = [dealOf({ trigger_product_ids: ["fusion"], is_active: false }), dealOf({ trigger_product_ids: ["fusion"], ends_at: ended })];
        const bumps = [bumpOf({ product_id: "wayfer", bump_product_id: "envoy", ends_at: ended })];
        expect(buildSuggestions({ ...none, insights, deals, bumps }).map((i) => i.key)).toEqual(["after:fusion:envoy", "form:wayfer:envoy"]);
    });

    it("a deal on A's category covers A", () => {
        const withCat = new Map(products);
        withCat.set("fusion", product("fusion", 36750, 10650, { category_id: "oud" }));
        const insights = { later: [{ from_id: "fusion", to_id: "envoy", count: 9 }], together: [], quantity: [] };
        const deal = dealOf({ trigger_category_ids: ["oud"] });
        expect(buildSuggestions({ ...none, products: withCat, insights, deals: [deal] })).toEqual([]);
    });

    it("a trigger product sold by options still gets ideas; the offered one must not have options", () => {
        const withOptions = new Map(products);
        withOptions.set("fusion", product("fusion", 36750, 10650, { variants: [{ is_enabled: true, price: 36750 }] }));
        const insights = {
            later: [
                { from_id: "fusion", to_id: "envoy", count: 9 },
                { from_id: "envoy", to_id: "fusion", count: 8 },
            ],
            together: [],
            quantity: [],
        };
        expect(buildSuggestions({ ...none, products: withOptions, insights }).map((i) => i.key)).toEqual(["after:fusion:envoy"]);
    });

    it("prices an idea below a saved one-piece price, which the store charges", () => {
        const insights = { later: [{ from_id: "fusion", to_id: "envoy", count: 9 }], together: [], quantity: [] };
        const tiers = [{ product_id: "envoy", min_quantity: 1, max_quantity: null, price: 30000 }];
        expect(buildSuggestions({ ...none, insights, tiers })[0]).toMatchObject({ storePrice: 30000, price: 27000 });
    });
});

