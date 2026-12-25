import type { AdNode } from "@/lib/ads-products";
import type { AdsetTotals } from "@/lib/ads-creatives";
import type { CampaignTotals, MetaAdsReport } from "@/hooks/use-meta-ads";

export const ADS_LEVELS = ["campaigns", "adsets", "ads"] as const;
export type AdsLevel = (typeof ADS_LEVELS)[number];

export interface AdsRow {
    id: string;
    name: string;
    parent: string | null;
    spendIqd: number;
    results: number;
    /** Orders and deliveries credited to the row; null when the links cannot tell. */
    orders: { placed: number; delivered: number } | null;
    /** Whether somebody counts its orders, so that none means none (lib/ads-products.ts readAd). */
    counted: boolean;
    frequency: number | null;
    lastSpendDate: string | null;
    fatigued: boolean;
    /** What holds it, closest first, and the ads in it: where its product can come from. */
    above: readonly string[];
    under: readonly AdNode[];
}

export const adsOf = (adsets: readonly AdsetTotals[] | null): AdNode[] => (adsets ?? []).flatMap((s) => s.ads);

/** Every campaign, ad set or ad of the range, biggest spend first. */
export function adsRows(level: AdsLevel, report: MetaAdsReport, adsets: readonly AdsetTotals[] | null): AdsRow[] {
    const campaignName = new Map(report.campaigns.map((c: CampaignTotals) => [c.campaignId, c.campaignName]));
    const perAd = report.links.adLevel > 0;
    const sumAds = (ids: readonly string[]) =>
        ids.reduce(
            (sum, id) => ({ placed: sum.placed + (report.byAd[id]?.orders ?? 0), delivered: sum.delivered + (report.byAd[id]?.delivered ?? 0) }),
            { placed: 0, delivered: 0 },
        );
    const ads = (adsets ?? []).flatMap((s) => s.ads);
    const adsIn = (campaignId: string) => ads.filter((a) => a.campaignId === campaignId);
    const metaCounts = report.results > 0;
    // An order whose link gave only the campaign can be any of its ads': there, none seen is not none.
    const anyAds = new Set(report.campaigns.filter((c) => c.orders > sumAds(adsIn(c.campaignId).map((a) => a.adId)).placed).map((c) => c.campaignId));
    const adCounted = (campaignId: string) => metaCounts || (perAd && !anyAds.has(campaignId));
    if (level === "campaigns") {
        const linksCount = report.campaigns.some((c) => c.orders > 0);
        const lastByCampaign = new Map<string, string>();
        for (const set of adsets ?? []) {
            const prev = lastByCampaign.get(set.campaignId);
            if (set.lastSpendDate && (!prev || set.lastSpendDate > prev)) lastByCampaign.set(set.campaignId, set.lastSpendDate);
        }
        return report.campaigns.map((c) => ({
            id: c.campaignId,
            name: c.campaignName,
            parent: null,
            spendIqd: c.spendIqd,
            results: c.results,
            orders: { placed: c.orders, delivered: c.delivered },
            counted: metaCounts || linksCount,
            frequency: null,
            lastSpendDate: lastByCampaign.get(c.campaignId) ?? null,
            fatigued: false,
            above: [],
            under: adsIn(c.campaignId),
        }));
    }
    if (level === "adsets") {
        return (adsets ?? []).map((s) => ({
            id: s.adsetId,
            name: s.adsetName,
            parent: campaignName.get(s.campaignId) ?? null,
            spendIqd: s.spendIqd,
            results: s.results,
            orders: perAd ? sumAds(s.ads.map((a) => a.adId)) : null,
            counted: adCounted(s.campaignId),
            frequency: null,
            lastSpendDate: s.lastSpendDate,
            fatigued: s.ads.some((a) => a.fatigued),
            above: [s.campaignId],
            under: s.ads,
        }));
    }
    return [...ads]
        .sort((a, b) => b.spendIqd - a.spendIqd)
        .map((a) => ({
            id: a.adId,
            name: a.adName,
            parent: a.adsetName,
            spendIqd: a.spendIqd,
            results: a.results,
            orders: perAd ? sumAds([a.adId]) : null,
            counted: adCounted(a.campaignId),
            frequency: a.frequency,
            lastSpendDate: a.lastSpendDate,
            fatigued: a.fatigued,
            above: [a.adsetId, a.campaignId],
            under: [],
        }));
}
