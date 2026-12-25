import { addDaysToDayKey } from "@/lib/order-window";
import { rangeLength } from "@/lib/ads-report";

/**
 * The Ads page's reading of the numbers (Ali's concept 3A, 2026-11-29): is the
 * money coming back, what is wrong right now, and the few things worth doing
 * next. Pure, so the page and the tests read the same verdicts.
 */

/** How the Meta ids on ad orders line up with the shop's ads. */
export interface LinkHealth {
    /** Orders that came from an ad network (ad_channel set). */
    adOrders: number;
    /** Carry an ad id Meta knows as an ad: these can be credited to one ad. */
    adLevel: number;
    /** Carry only a campaign or ad set id, or just a campaign name (an older link). */
    campaignLevel: number;
    /** Carry no Meta id or name at all. */
    none: number;
}

/** Ads, ad sets and campaigns Meta reported for the range, by id. */
export interface KnownMetaIds {
    ads: ReadonlySet<string>;
    adsets: ReadonlySet<string>;
    campaigns: ReadonlySet<string>;
}

interface AttributionIds {
    adId: string | null;
    campaignId: string | null;
    term: string | null;
    campaign: string | null;
}

function idsOf(attribution: unknown): AttributionIds {
    const empty = { adId: null, campaignId: null, term: null, campaign: null };
    if (typeof attribution !== "object" || attribution === null) return empty;
    const a = attribution as Record<string, unknown>;
    const clean = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
    return { adId: clean(a.adId), campaignId: clean(a.campaignId), term: clean(a.term), campaign: clean(a.campaign) };
}

/** The ad an order came from, when its link named one Meta knows as an ad. */
export function adIdOf(attribution: unknown, known: KnownMetaIds): string | null {
    const { adId } = idsOf(attribution);
    return adId !== null && known.ads.has(adId) ? adId : null;
}

/**
 * Ads made before our URL parameters often put the campaign id where the ad id
 * belongs (utm_id={{campaign.id}}). Those orders still match their campaign,
 * but never one ad, so the page asks the merchant to paste the new link.
 */
export function linkHealth(orders: ReadonlyArray<{ ad_channel: string | null; attribution: unknown }>, known: KnownMetaIds): LinkHealth {
    const health: LinkHealth = { adOrders: 0, adLevel: 0, campaignLevel: 0, none: 0 };
    for (const o of orders) {
        if (!o.ad_channel) continue;
        health.adOrders++;
        const ids = idsOf(o.attribution);
        if (ids.adId !== null && known.ads.has(ids.adId)) health.adLevel++;
        else if (ids.adId !== null || ids.campaignId !== null || ids.term !== null || ids.campaign !== null) health.campaignLevel++;
        else health.none++;
    }
    return health;
}

/** Below this many ad orders the share is noise, so no link warning. */
const LINK_ALERT_MIN_ORDERS = 5;

/** True when most ad orders cannot be credited to one ad because the links are the old kind. */
export function linksNeedUpdate(health: LinkHealth, known: KnownMetaIds): boolean {
    if (known.ads.size === 0 || health.adOrders < LINK_ALERT_MIN_ORDERS) return false;
    return health.adLevel * 2 < health.adOrders && health.campaignLevel > health.adLevel;
}

export type AdsVerdict = "profitable" | "losing" | "unknown";

export interface ProfitReading {
    verdict: AdsVerdict;
    /** Ad cost per delivered order: spend over every delivered order in the range. */
    costPerDelivered: number | null;
    breakEven: number | null;
    /** What each delivered order could still take in ads before it loses money; negative when over. */
    headroomPerOrder: number | null;
    /** The most the range's ads could have cost, with the same orders, before profit hit zero. */
    maxSpend: number | null;
}

export function readProfit(input: { spendIqd: number; deliveredOrders: number; netProfit: number | null; breakEven: number | null }): ProfitReading {
    const { spendIqd, deliveredOrders, netProfit, breakEven } = input;
    const costPerDelivered = deliveredOrders > 0 && spendIqd > 0 ? Math.round(spendIqd / deliveredOrders) : null;
    if (costPerDelivered === null || breakEven === null) {
        return { verdict: "unknown", costPerDelivered, breakEven, headroomPerOrder: null, maxSpend: null };
    }
    return {
        verdict: costPerDelivered <= breakEven ? "profitable" : "losing",
        costPerDelivered,
        breakEven,
        headroomPerOrder: breakEven - costPerDelivered,
        maxSpend: netProfit !== null && netProfit > 0 ? Math.round(spendIqd + netProfit) : null,
    };
}

/** Where the marker and the break-even tick sit on the meter, as fractions of its width. */
export function meterPositions(costPerDelivered: number, breakEven: number): { marker: number; breakEven: number } {
    // Break-even sits at 70% unless the cost runs past the end; then the scale stretches to fit it.
    const max = Math.max(breakEven / 0.7, costPerDelivered * 1.12);
    return { marker: Math.min(1, costPerDelivered / max), breakEven: breakEven / max };
}

export interface AdsStopped {
    /** Last Baghdad day with any spend. */
    lastSpendDay: string;
    /** Whole days since then, counting today. */
    days: number;
}

/** No spend yesterday or today, after spending before: the ads are off. */
export function adsStopped(lastSpendDay: string | null, today: string): AdsStopped | null {
    if (lastSpendDay === null) return null;
    if (lastSpendDay >= addDaysToDayKey(today, -1)) return null;
    return { lastSpendDay, days: rangeLength({ since: lastSpendDay, until: today }) - 1 };
}

/** Average orders a day in the week up to the last spend day, and since then. */
export function ordersBeforeAndSince(
    perDay: Readonly<Record<string, number>>,
    lastSpendDay: string,
    today: string,
): { before: number; since: number } | null {
    const avg = (from: string, to: string) => {
        if (to < from) return null;
        let sum = 0;
        const n = rangeLength({ since: from, until: to });
        for (let i = 0; i < n; i++) sum += perDay[addDaysToDayKey(from, i)] ?? 0;
        return Math.round(sum / n);
    };
    const before = avg(addDaysToDayKey(lastSpendDay, -6), lastSpendDay);
    const since = avg(addDaysToDayKey(lastSpendDay, 1), addDaysToDayKey(today, -1));
    return before === null || since === null ? null : { before, since };
}

export interface AdStat {
    id: string;
    name: string;
    spendIqd: number;
    /** Purchases Meta reported. */
    results: number;
    fatigued: boolean;
    /** Costs more than its product can pay (lib/ads-products.ts), so it is never one to spend more on. */
    losing: boolean;
}

/** The running ad that lost the most, against its own product's limit. */
export interface LosingAd {
    name: string;
    product: string | null;
    /** What one order cost; null when no order of it was seen. */
    cost: number | null;
    limit: number;
    spendIqd: number;
}

export type AdsTip =
    | { kind: "restart"; lastSpendDay: string; ordersBefore: number | null }
    | { kind: "overspend"; costPerDelivered: number; breakEven: number }
    | { kind: "losing"; ad: LosingAd & { cost: number } }
    | { kind: "silent"; name: string; spendIqd: number }
    | { kind: "best"; name: string; results: number; costPerResult: number }
    | { kind: "cheap"; name: string; costPerResult: number; spendIqd: number }
    | { kind: "tired"; name: string };

const BEST_MIN_RESULTS = 5;
const CHEAP_MIN_RESULTS = 3;
/** A cheap ad has to beat the average cost per purchase by this much. */
const CHEAP_MAX_OF_AVERAGE = 0.85;
/** ... while getting less than this share of the money. */
const CHEAP_MAX_SPEND_SHARE = 0.2;
export const MAX_TIPS = 3;

/** At most three things to do next, most urgent first. */
export function adsTips(input: {
    stopped: AdsStopped | null;
    ordersBefore: number | null;
    profit: ProfitReading;
    ads: readonly AdStat[];
    losing: LosingAd | null;
}): AdsTip[] {
    const tips: AdsTip[] = [];
    if (input.stopped) tips.push({ kind: "restart", lastSpendDay: input.stopped.lastSpendDay, ordersBefore: input.ordersBefore });
    const { profit } = input;
    if (profit.verdict === "losing" && profit.costPerDelivered !== null && profit.breakEven !== null) {
        tips.push({ kind: "overspend", costPerDelivered: profit.costPerDelivered, breakEven: profit.breakEven });
    }

    if (input.losing) {
        const { cost, name, spendIqd } = input.losing;
        tips.push(cost === null ? { kind: "silent", name, spendIqd } : { kind: "losing", ad: { ...input.losing, cost } });
    }

    const totalSpend = input.ads.reduce((t, a) => t + a.spendIqd, 0);
    const totalResults = input.ads.reduce((t, a) => t + a.results, 0);
    const best = input.ads.filter((a) => !a.losing && a.results >= BEST_MIN_RESULTS).sort((a, b) => b.results - a.results || a.spendIqd - b.spendIqd)[0];
    if (best) tips.push({ kind: "best", name: best.name, results: best.results, costPerResult: Math.round(best.spendIqd / best.results) });

    if (totalResults > 0 && totalSpend > 0) {
        const average = totalSpend / totalResults;
        const cheap = input.ads
            .filter((a) => a.id !== best?.id && !a.losing && a.results >= CHEAP_MIN_RESULTS)
            .filter((a) => a.spendIqd / a.results <= average * CHEAP_MAX_OF_AVERAGE && a.spendIqd / totalSpend < CHEAP_MAX_SPEND_SHARE)
            .sort((a, b) => a.spendIqd / a.results - b.spendIqd / b.results)[0];
        if (cheap) tips.push({ kind: "cheap", name: cheap.name, costPerResult: Math.round(cheap.spendIqd / cheap.results), spendIqd: Math.round(cheap.spendIqd) });
    }

    const tired = input.ads.find((a) => a.fatigued);
    if (tired) tips.push({ kind: "tired", name: tired.name });
    return tips.slice(0, MAX_TIPS);
}
