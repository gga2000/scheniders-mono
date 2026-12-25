import { describe, expect, it } from "vitest";
import {
    adIdOf,
    adsStopped,
    adsTips,
    linkHealth,
    linksNeedUpdate,
    meterPositions,
    ordersBeforeAndSince,
    readProfit,
    type AdStat,
    type KnownMetaIds,
} from "./ads-insights";

const known: KnownMetaIds = {
    ads: new Set(["ad-1", "ad-2"]),
    adsets: new Set(["set-1"]),
    campaigns: new Set(["camp-1"]),
};

describe("link health", () => {
    it("sorts ad orders by how much of the link names an ad", () => {
        const orders = [
            { ad_channel: "meta", attribution: { adId: "ad-1" } },
            // The old template: the campaign id sits where the ad id belongs.
            { ad_channel: "meta", attribution: { adId: "camp-1", term: "set-1" } },
            { ad_channel: "meta", attribution: { campaign: "Winter" } },
            { ad_channel: "meta", attribution: {} },
            { ad_channel: "meta", attribution: null },
            { ad_channel: null, attribution: { adId: "ad-1" } },
        ];
        expect(linkHealth(orders, known)).toEqual({ adOrders: 5, adLevel: 1, campaignLevel: 2, none: 2 });
    });

    it("credits an order to an ad only when Meta knows that id as an ad", () => {
        expect(adIdOf({ adId: " ad-2 " }, known)).toBe("ad-2");
        expect(adIdOf({ adId: "camp-1" }, known)).toBeNull();
        expect(adIdOf("not an object", known)).toBeNull();
    });

    it("asks for the new link when most ad orders carry only a campaign", () => {
        expect(linksNeedUpdate({ adOrders: 260, adLevel: 0, campaignLevel: 233, none: 27 }, known)).toBe(true);
        expect(linksNeedUpdate({ adOrders: 260, adLevel: 200, campaignLevel: 50, none: 10 }, known)).toBe(false);
    });

    it("stays quiet on a handful of orders or before any ad data has synced", () => {
        expect(linksNeedUpdate({ adOrders: 4, adLevel: 0, campaignLevel: 4, none: 0 }, known)).toBe(false);
        const noAds: KnownMetaIds = { ads: new Set(), adsets: new Set(), campaigns: new Set(["camp-1"]) };
        expect(linksNeedUpdate({ adOrders: 50, adLevel: 0, campaignLevel: 50, none: 0 }, noAds)).toBe(false);
    });
});

describe("profit reading", () => {
    it("is profitable when a delivered order costs less in ads than it can carry", () => {
        const r = readProfit({ spendIqd: 2_080_077, deliveredOrders: 194, netProfit: 1_608_600, breakEven: 19_014 });
        expect(r.verdict).toBe("profitable");
        expect(r.costPerDelivered).toBe(10_722);
        expect(r.headroomPerOrder).toBe(8_292);
        expect(r.maxSpend).toBe(3_688_677);
    });

    it("is losing above break-even, with no ceiling to show while profit is below zero", () => {
        const r = readProfit({ spendIqd: 500_000, deliveredOrders: 10, netProfit: -100_000, breakEven: 40_000 });
        expect(r.verdict).toBe("losing");
        expect(r.headroomPerOrder).toBe(-10_000);
        expect(r.maxSpend).toBeNull();
    });

    it("cannot say without spend, deliveries or a break-even", () => {
        expect(readProfit({ spendIqd: 0, deliveredOrders: 10, netProfit: 1, breakEven: 5 }).verdict).toBe("unknown");
        expect(readProfit({ spendIqd: 10, deliveredOrders: 0, netProfit: 1, breakEven: 5 }).verdict).toBe("unknown");
        expect(readProfit({ spendIqd: 10, deliveredOrders: 1, netProfit: 1, breakEven: null }).verdict).toBe("unknown");
    });

    it("puts break-even at 70% of the meter until the cost runs past the end", () => {
        expect(meterPositions(10_722, 19_014).breakEven).toBeCloseTo(0.7);
        const over = meterPositions(50_000, 19_014);
        expect(over.marker).toBeLessThan(1);
        expect(over.breakEven).toBeLessThan(0.7);
    });
});

describe("ads stopped", () => {
    it("reads as stopped with no spend yesterday or today", () => {
        expect(adsStopped("2026-11-07", "2026-11-29")).toEqual({ lastSpendDay: "2026-11-07", days: 22 });
    });

    it("is running with spend yesterday, and unknown before any spend", () => {
        expect(adsStopped("2026-11-28", "2026-11-29")).toBeNull();
        expect(adsStopped("2026-11-29", "2026-11-29")).toBeNull();
        expect(adsStopped(null, "2026-11-29")).toBeNull();
    });

    it("averages orders in the week up to the stop and in the days since", () => {
        const perDay: Record<string, number> = {};
        for (let d = 1; d <= 7; d++) perDay[`2026-11-0${d}`] = 51;
        perDay["2026-11-10"] = 2;
        perDay["2026-11-12"] = 1;
        // Today is still running, so it is left out of "since".
        perDay["2026-11-13"] = 40;
        expect(ordersBeforeAndSince(perDay, "2026-11-07", "2026-11-13")).toEqual({ before: 51, since: 1 });
    });

    it("has no since when the stop was yesterday", () => {
        expect(ordersBeforeAndSince({}, "2026-11-28", "2026-11-29")).toBeNull();
    });
});

describe("tips", () => {
    const ads: AdStat[] = [
        { id: "a", name: "بيرسيفيرون", spendIqd: 1_189_932, results: 96, fatigued: false, losing: false },
        { id: "b", name: "انفوي", spendIqd: 778_179, results: 62, fatigued: false, losing: false },
        { id: "c", name: "فيوجن", spendIqd: 111_966, results: 12, fatigued: false, losing: false },
    ];
    const profitable = readProfit({ spendIqd: 2_080_077, deliveredOrders: 194, netProfit: 1_608_600, breakEven: 19_014 });

    it("leads with restarting stopped ads, then the best ad, then a cheap one starved of money", () => {
        const tips = adsTips({ stopped: { lastSpendDay: "2026-11-07", days: 22 }, ordersBefore: 51, profit: profitable, ads, losing: null });
        expect(tips.map((t) => t.kind)).toEqual(["restart", "best", "cheap"]);
        expect(tips[1]).toMatchObject({ name: "بيرسيفيرون", results: 96, costPerResult: 12_395 });
        expect(tips[2]).toMatchObject({ name: "فيوجن", costPerResult: 9_331 });
    });

    it("warns about overspend when losing, and never gives more than three", () => {
        const losing = readProfit({ spendIqd: 500_000, deliveredOrders: 10, netProfit: -1, breakEven: 40_000 });
        const tired = ads.map((a) => ({ ...a, fatigued: true }));
        const tips = adsTips({ stopped: { lastSpendDay: "2026-11-07", days: 22 }, ordersBefore: null, profit: losing, ads: tired, losing: null });
        expect(tips.map((t) => t.kind)).toEqual(["restart", "overspend", "best"]);
    });

    it("tells to stop a losing ad first, and never to spend more on one", () => {
        const ad = { name: "بيرسيفيرون", product: "Perseviron", cost: 12_395, limit: 9_500, spendIqd: 1_189_932 };
        const marked = ads.map((a) => ({ ...a, losing: a.id === "a" }));
        const tips = adsTips({ stopped: null, ordersBefore: null, profit: profitable, ads: marked, losing: ad });
        expect(tips[0]).toEqual({ kind: "losing", ad });
        expect(tips.find((tip) => tip.kind === "best")).toMatchObject({ name: "انفوي" });
    });

    it("asks to check an ad no order was seen from, and does not call it losing", () => {
        const ad = { name: "x", product: null, cost: null, limit: 9_500, spendIqd: 60_000 };
        expect(adsTips({ stopped: null, ordersBefore: null, profit: profitable, ads: [], losing: ad })).toEqual([{ kind: "silent", name: "x", spendIqd: 60_000 }]);
    });

    it("gives nothing for ads with too few purchases to judge", () => {
        const few: AdStat[] = [{ id: "a", name: "x", spendIqd: 10_000, results: 2, fatigued: false, losing: false }];
        expect(adsTips({ stopped: null, ordersBefore: null, profit: profitable, ads: few, losing: null })).toEqual([]);
    });
});
