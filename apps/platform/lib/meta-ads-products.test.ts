import { describe, expect, it } from "vitest";
import { linksIn, matchAdProducts, type ActiveAd } from "./meta-ads-products";

const products = [
    { id: "p1", slug: "perseviron", names: ["بيرسيفيرون"] },
    { id: "p2", slug: "envoy", names: ["إنفوي", "Envoy"] },
    { id: "p3", slug: null, names: ["ساعة جلد"] },
];
const ad = (over: Partial<ActiveAd>): ActiveAd => ({ id: "a1", name: "", adsetId: null, campaignId: null, links: [], ...over });
type Orders = { campaign: string | null; adId: string | null; productId: string }[];
const match = (ads: ActiveAd[], orders: Orders = [], spend: [string, number][] = [], named: [string, string | null][] = []) =>
    matchAdProducts({ ads, orders, products, spendByAd: new Map(spend), named: new Map(named) });
const order = (productId: string, campaign: string | null, adId: string | null = null) => ({ campaign, adId, productId });

describe("matchAdProducts", () => {
    it("goes by what the merchant said before anything it could guess", () => {
        const one = ad({ adsetId: "s1", campaignId: "c1", links: ["https://shop.example/products/envoy"] });
        expect(match([one], [], [], [["c1", "p1"]])).toEqual(["p1"]);
        // The closest name wins, and an ad of the whole store shows no one product.
        expect(match([one], [], [], [["c1", "p1"], ["a1", "p3"]])).toEqual(["p3"]);
        expect(match([one], [], [], [["s1", null]])).toEqual([]);
        // Named after a product the store no longer shows.
        expect(match([one], [], [], [["c1", "gone"]])).toEqual([]);
    });
    it("reads the product from the ad's own link, by address or by id", () => {
        expect(match([ad({ links: ["https://shop.example/products/envoy?utm_source=fb"] })])).toEqual(["p2"]);
        expect(match([ad({ links: ["https://shop.example/products/p3"] })])).toEqual(["p3"]);
    });
    it("without a link, takes what the ad's buyers ordered most", () => {
        // Ads Manager wraps Arabic names in invisible direction marks.
        const hidden = ad({ name: "\u2067حملة الشتاء\u2069" });
        expect(match([hidden], [order("p1", "حملة الشتاء"), order("p1", "حملة الشتاء"), order("p2", "حملة الشتاء")])).toEqual(["p1"]);
        expect(match([ad({ adsetId: "s9" })], [order("p2", null, "s9"), order("p2", null, "s9")])).toEqual(["p2"]);
    });
    it("does not guess from one order or a tie", () => {
        expect(match([ad({ name: "x" })], [order("p1", "x")])).toEqual([]);
        expect(match([ad({ name: "x" })], [order("p1", "x"), order("p1", "x"), order("p2", "x"), order("p2", "x")])).toEqual([]);
    });
    it("last, takes a product whose name the ad holds, spelled close to it", () => {
        expect(match([ad({ name: "فيديو بيرسيفرون 2" })])).toEqual(["p1"]);
        expect(match([ad({ name: "فيديو جديد" })])).toEqual([]);
    });
    it("puts the ad that spent most first, once per product", () => {
        const ads = [ad({ id: "a", links: ["https://s/products/envoy"] }), ad({ id: "b", links: ["https://s/products/perseviron"] }), ad({ id: "c", links: ["https://s/products/envoy"] })];
        expect(match(ads, [], [["a", 1], ["b", 9]])).toEqual(["p1", "p2"]);
    });
    it("drops an ordered product the store no longer shows", () => {
        expect(match([ad({ name: "x" })], [order("gone", "x"), order("gone", "x")])).toEqual([]);
    });
});

describe("linksIn", () => {
    it("finds addresses wherever the creative keeps them", () => {
        expect(linksIn({ a: { link: "https://x/1" }, b: [{ website_url: "http://x/2" }, "text"], c: 3, d: null })).toEqual(["https://x/1", "http://x/2"]);
    });
});
