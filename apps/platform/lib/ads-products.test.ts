import { describe, expect, it } from "vitest";
import { adLimit, adRunningSince, guessAdProducts, productNamedIn, readAd, sellsOf, type AdNode, type AdOrders, type EndedOrders } from "./ads-products";

const ad = (adId: string, adName: string, adsetId = "s1", campaignId = "c1", adsetName = "Set"): AdNode => ({ adId, adName, adsetId, adsetName, campaignId });
const product = (id: string, name: string, short_name: string | null = null) => ({ id, name, short_name, is_archived: false, is_supply: false });
const PRODUCTS = [product("fusion", "Fusion"), product("intense", "Fusion Intense"), product("envoy", "Envoy", "انفوي"), product("oil", "Oud oil")];

describe("what an ad sells", () => {
    const one = ad("a1", "x");
    const two = ad("a2", "y");
    const inAd = (id: string) => ({ id, above: ["s1", "c1"], under: [] });
    const campaign = { id: "c1", above: [], under: [one, two] };

    it("the closest name wins", () => {
        const links = new Map([["c1", "fusion"], ["a2", "envoy"]]);
        expect(sellsOf(inAd("a1"), links)).toEqual({ kind: "product", productId: "fusion", own: false });
        expect(sellsOf(inAd("a2"), links)).toEqual({ kind: "product", productId: "envoy", own: true });
        expect(sellsOf(campaign, links)).toEqual({ kind: "mixed" });
    });

    it("a campaign takes its ads' product only once all of them agree", () => {
        expect(sellsOf(campaign, new Map([["a1", "envoy"]]))).toEqual({ kind: "unknown" });
        expect(sellsOf(campaign, new Map([["a1", "envoy"], ["a2", "envoy"]]))).toEqual({ kind: "product", productId: "envoy", own: false });
        expect(sellsOf(campaign, new Map([["c1", "fusion"], ["a1", "envoy"], ["a2", "envoy"]]))).toEqual({ kind: "product", productId: "envoy", own: false });
        expect(sellsOf(campaign, new Map([["c1", "fusion"]]))).toEqual({ kind: "product", productId: "fusion", own: true });
    });

    it("an ad of the whole store is not an ad nobody named", () => {
        expect(sellsOf(inAd("a1"), new Map([["s1", null]]))).toEqual({ kind: "store", own: false });
        expect(sellsOf(inAd("a1"), new Map())).toEqual({ kind: "unknown" });
    });
});

describe("Fermi's guess", () => {
    it("reads the product in a name, whole words only", () => {
        expect(productNamedIn("Fusion | video_3", PRODUCTS)).toBe("fusion");
        expect(productNamedIn("فيديو انفوي الجديد", PRODUCTS)).toBe("envoy");
        expect(productNamedIn("FUSION-INTENSE reel", PRODUCTS)).toBe("intense");
        expect(productNamedIn("Diffusion test", PRODUCTS)).toBeNull();
        expect(productNamedIn("Envoy + Fusion", PRODUCTS)).toBe("several");
    });

    it("names a whole campaign once when all its ads agree, so tomorrow's ads are named too", () => {
        const campaigns = [{ campaignId: "c1", campaignName: "Fusion December" }];
        const { rows, save } = guessAdProducts({ campaigns, ads: [ad("a1", "video 1"), ad("a2", "Fusion reel")], links: new Map(), products: PRODUCTS, ordered: {} });
        expect(save).toEqual([{ id: "c1", productId: "fusion" }]);
        expect([...rows.keys()].sort()).toEqual(["a1", "a2", "c1", "s1"]);
    });

    it("names ad by ad when they differ, and leaves alone what the merchant named", () => {
        const campaigns = [{ campaignId: "c1", campaignName: "Sales" }, { campaignId: "c2", campaignName: "Envoy" }];
        const ads = [ad("a1", "Fusion"), ad("a2", "Envoy"), ad("a3", "Both Fusion and Envoy"), ad("b1", "Envoy", "s2", "c2")];
        const { save } = guessAdProducts({ campaigns, ads, links: new Map([["a2", "oil"], ["c2", null]]), products: PRODUCTS, ordered: {} });
        expect(save).toEqual([{ id: "a1", productId: "fusion" }]);
    });

    it("goes by the orders when the names say nothing, if nearly all held one product", () => {
        const campaigns = [{ campaignId: "c1", campaignName: "Sales" }];
        const input = { campaigns, ads: [ad("a1", "video")], links: new Map(), products: PRODUCTS };
        expect(guessAdProducts({ ...input, ordered: { c1: { envoy: 8, fusion: 2 } } }).save).toEqual([{ id: "c1", productId: "envoy" }]);
        expect(guessAdProducts({ ...input, ordered: { c1: { envoy: 6, fusion: 4 } } }).save).toEqual([]);
        expect(guessAdProducts({ ...input, ordered: { c1: { envoy: 4 } } }).save).toEqual([]);
        expect(guessAdProducts({ ...input, ordered: { c1: { deleted: 20 } } }).save).toEqual([]);
    });
});

describe("the most an order may cost", () => {
    const ended = (over: Partial<EndedOrders>): EndedOrders => ({ productId: "fusion", ended: 20, paid: 14, refused: 4, cancelled: 2, uncosted: 0, kept: 280_000, ...over });
    const priced = { price: 30_000, website_price: null, cost: 10_000 };

    it("spreads the profit of the sold ones over every order that ended", () => {
        expect(adLimit(priced, ended({}), undefined)).toMatchObject({ kind: "measured", amount: 14_000 });
        // The same profit with more refused parcels leaves less for the ad.
        expect(adLimit(priced, ended({ ended: 28, refused: 12 }), undefined)).toMatchObject({ amount: 10_000 });
    });

    it("takes paid orders with no cost to have earned what the others did, and asks when none has one", () => {
        expect(adLimit(priced, ended({ uncosted: 7, kept: 140_000 }), undefined)).toMatchObject({ kind: "measured", amount: 14_000 });
        expect(adLimit(priced, ended({ uncosted: 14, kept: -8_000 }), undefined)).toEqual({ kind: "noCost" });
    });

    it("estimates a new product from its profit and the store's paid share", () => {
        const store = ended({ productId: null, ended: 100, paid: 80 });
        expect(adLimit(priced, ended({ ended: 3 }), store)).toEqual({ kind: "estimate", amount: 16_000, paidShare: 0.8 });
        expect(adLimit({ ...priced, website_price: 25_000 }, undefined, store)).toMatchObject({ amount: 12_000 });
        expect(adLimit({ ...priced, cost: null, variants: [{ cost: 8_000 }, { cost: 12_000 }] }, undefined, store)).toMatchObject({ amount: 16_000 });
        expect(adLimit({ ...priced, cost: null }, undefined, store)).toEqual({ kind: "noCost" });
        expect(adLimit(priced, undefined, ended({ productId: null, ended: 5 }))).toEqual({ kind: "tooFew" });
    });

    it("an ad of the whole store goes by the whole store", () => {
        const store = ended({ productId: null });
        expect(adLimit(null, store, store)).toMatchObject({ kind: "measured", amount: 14_000 });
        expect(adLimit(null, undefined, undefined)).toEqual({ kind: "tooFew" });
    });
});

describe("is the ad worth it", () => {
    const read = (ad: Partial<AdOrders>, limit = 9_500) => readAd({ spendIqd: 0, results: 0, placed: null, counted: true, ...ad }, limit);

    it("compares what an order cost with the limit, from three orders up", () => {
        expect(read({ spendIqd: 42_000, results: 10 })).toEqual({ cost: 4_200, verdict: "winning" });
        expect(read({ spendIqd: 120_000, results: 10 })).toEqual({ cost: 12_000, verdict: "losing" });
    });

    it("waits with fewer, unless the money is plainly gone", () => {
        expect(read({ spendIqd: 15_000, results: 1 })).toEqual({ cost: 15_000, verdict: "early" });
        expect(read({ spendIqd: 25_000, results: 1 })).toEqual({ cost: 25_000, verdict: "losing" });
        expect(read({})).toEqual({ cost: null, verdict: "early" });
    });

    it("an ad with no order seen is not called losing, and is not judged at all where nobody counts", () => {
        expect(read({ spendIqd: 25_000, placed: 0 })).toEqual({ cost: null, verdict: "silent" });
        expect(read({ spendIqd: 15_000, placed: 0 })).toEqual({ cost: null, verdict: "early" });
        expect(read({ spendIqd: 900_000, counted: false })).toBeNull();
        expect(read({ spendIqd: 42_000, results: 10, counted: false })).toMatchObject({ verdict: "winning" });
    });

    it("counts the shop's own orders when Meta counted none, and loses at any cost without a profit", () => {
        expect(read({ spendIqd: 40_000, placed: 8 })).toEqual({ cost: 5_000, verdict: "winning" });
        expect(read({ spendIqd: 3_000, results: 5 }, -1_000)).toMatchObject({ verdict: "losing" });
    });
});

describe("which ads run now", () => {
    it("is those that spent today once the morning's numbers are in, and yesterday's before that", () => {
        // 08:00 in Baghdad is 05:00 UTC.
        expect(adRunningSince("2026-12-25", "2026-12-25T05:00:00Z")).toBe("2026-12-25");
        expect(adRunningSince("2026-12-25", "2026-12-25T04:59:00Z")).toBe("2026-12-24");
        expect(adRunningSince("2026-12-25", null)).toBe("2026-12-24");
    });
});
