import { describe, expect, it } from "vitest";
import type { MetaAdsReport } from "@/hooks/use-meta-ads";
import type { AdsetTotals } from "@/lib/ads-creatives";
import { adsRows, type AdsLevel } from "./ads-rows";

const adset = (campaignId: string, adsetId: string, ...adIds: string[]) =>
    ({
        campaignId,
        adsetId,
        adsetName: adsetId,
        spendIqd: 0,
        results: 0,
        lastSpendDate: null,
        ads: adIds.map((adId) => ({ adId, adName: adId, adsetId, adsetName: adsetId, campaignId, spendIqd: 0, results: 0, frequency: null, lastSpendDate: null, fatigued: false })),
    }) as unknown as AdsetTotals;
const ADSETS = [adset("c1", "s1", "a1", "a2"), adset("c2", "s2", "b1")];

/** `campaigns`: the orders of each; `byAd`: those whose link named the ad. */
const report = (over: { results?: number; campaigns?: Record<string, number>; byAd?: Record<string, number> }) => {
    const byAd = over.byAd ?? {};
    return {
        results: over.results ?? 0,
        campaigns: ["c1", "c2"].map((id) => ({ campaignId: id, campaignName: id, spendIqd: 0, results: 0, orders: over.campaigns?.[id] ?? 0, delivered: 0 })),
        links: { adLevel: Object.values(byAd).reduce((sum, n) => sum + n, 0) },
        byAd: Object.fromEntries(Object.entries(byAd).map(([id, orders]) => [id, { orders, delivered: 0 }])),
    } as unknown as MetaAdsReport;
};
const counted = (level: AdsLevel, r: MetaAdsReport) => Object.fromEntries(adsRows(level, r, ADSETS).map((row) => [row.id, row.counted]));

describe("whether anybody counts an ad's orders", () => {
    it("Meta does, for every ad, once it counted one purchase", () => {
        const meta = report({ results: 3 });
        expect(counted("ads", meta)).toEqual({ a1: true, a2: true, b1: true });
        expect(counted("campaigns", meta)).toEqual({ c1: true, c2: true });
    });

    it("the links do, where every order of the campaign names its ad", () => {
        const links = report({ campaigns: { c1: 4, c2: 2 }, byAd: { a1: 4 } });
        // An order of c2 came through a link with no ad in it: it can be b1's.
        expect(counted("ads", links)).toEqual({ a1: true, a2: true, b1: false });
        expect(counted("adsets", links)).toEqual({ s1: true, s2: false });
        expect(counted("campaigns", links)).toEqual({ c1: true, c2: true });
    });

    it("nobody does when the ads sell in messages, so none there is not none", () => {
        const none = report({});
        expect(counted("ads", none)).toEqual({ a1: false, a2: false, b1: false });
        expect(counted("campaigns", none)).toEqual({ c1: false, c2: false });
    });
});
