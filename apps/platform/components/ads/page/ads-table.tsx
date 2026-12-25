"use client";

import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatWhole } from "@/components/finances/summary/money";
import { InfoTip } from "@/components/finances/summary/info-tip";
import { ratio } from "@/lib/ads-report";
import type { AdsetTotals } from "@/lib/ads-creatives";
import type { CampaignTotals, MetaAdsReport } from "@/hooks/use-meta-ads";
import { CARD, CARD_TITLE, PILL, PILL_ADS, PILL_GOOD, PILL_QUIET, SPEND_COLOR } from "./ads-ui";
import { usePlanFeature } from "@/hooks/use-plan-feature";

export const ADS_LEVELS = ["campaigns", "adsets", "ads"] as const;
export type AdsLevel = (typeof ADS_LEVELS)[number];

interface Row {
    id: string;
    name: string;
    parent: string | null;
    spendIqd: number;
    results: number;
    /** Orders and deliveries credited to the row; null when the links cannot tell. */
    orders: { placed: number; delivered: number } | null;
    frequency: number | null;
    lastSpendDate: string | null;
    fatigued: boolean;
}

interface AdsTableProps {
    report: MetaAdsReport;
    /** Ad sets with their ads; null while they load. */
    adsets: readonly AdsetTotals[] | null;
    /** Yesterday when the range reaches it, so «شغّال» / «واكف» mean today; else null and no status shows. */
    runningSince: string | null;
    /** Show only this many rows, with «شوف الكل» opening the full list. */
    limit?: number;
    onSeeAll?: () => void;
}

const BEST_MIN_RESULTS = 5;
const CHEAP_MIN_RESULTS = 3;
const TILE_TINTS = [
    "bg-[#4f63d8]/12 text-[#3a4cc0] dark:text-[#a9b4ff]",
    "bg-amber-500/15 text-amber-800 dark:text-amber-200",
    "bg-teal-500/12 text-teal-700 dark:text-teal-300",
    "bg-rose-500/12 text-rose-700 dark:text-rose-300",
];

function tintFor(id: string): string {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return TILE_TINTS[h % TILE_TINTS.length];
}

/** The first letter of a name, skipping marks and symbols. */
function initialOf(name: string): string {
    const m = name.match(/\p{L}|\p{N}/u);
    return m ? m[0].toUpperCase() : "·";
}

function rowsFor(level: AdsLevel, report: MetaAdsReport, adsets: readonly AdsetTotals[] | null): Row[] {
    const campaignName = new Map(report.campaigns.map((c: CampaignTotals) => [c.campaignId, c.campaignName]));
    const perAd = report.links.adLevel > 0;
    const sumAds = (ids: readonly string[]) =>
        ids.reduce(
            (sum, id) => ({ placed: sum.placed + (report.byAd[id]?.orders ?? 0), delivered: sum.delivered + (report.byAd[id]?.delivered ?? 0) }),
            { placed: 0, delivered: 0 },
        );
    if (level === "campaigns") {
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
            frequency: null,
            lastSpendDate: lastByCampaign.get(c.campaignId) ?? null,
            fatigued: false,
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
            frequency: null,
            lastSpendDate: s.lastSpendDate,
            fatigued: s.ads.some((a) => a.fatigued),
        }));
    }
    return (adsets ?? [])
        .flatMap((s) => s.ads)
        .sort((a, b) => b.spendIqd - a.spendIqd)
        .map((a) => ({
            id: a.adId,
            name: a.adName,
            parent: a.adsetName,
            spendIqd: a.spendIqd,
            results: a.results,
            orders: perAd ? sumAds([a.adId]) : null,
            frequency: a.frequency,
            lastSpendDate: a.lastSpendDate,
            fatigued: a.fatigued,
        }));
}

/** The row with the most purchases (fewer dinars wins a tie), and the cheapest purchase among the rest. */
function standouts(rows: readonly Row[]): { best: string | null; cheap: string | null } {
    const best = [...rows].filter((r) => r.results >= BEST_MIN_RESULTS).sort((a, b) => b.results - a.results || a.spendIqd - b.spendIqd)[0];
    const cheap = [...rows]
        .filter((r) => r.id !== best?.id && r.results >= CHEAP_MIN_RESULTS && r.spendIqd > 0)
        .sort((a, b) => a.spendIqd / a.results - b.spendIqd / b.results)[0];
    const bestCost = best ? best.spendIqd / best.results : null;
    return { best: best?.id ?? null, cheap: cheap && (bestCost === null || cheap.spendIqd / cheap.results < bestCost) ? cheap.id : null };
}

/**
 * Every campaign, ad set or ad of the range, biggest spend first: its share of
 * the money, Meta's purchases and their cost, and the orders the shop's own
 * links credit to it. «الأقوى» marks the most purchases, «أرخص شراء» the
 * cheapest one, «مستهلك» an ad people have tired of.
 */
export function AdsTable({ report, adsets, runningSince, limit, onSeeAll }: AdsTableProps) {
    const { t } = useLanguage();
    const adsPro = usePlanFeature("ads.pro");
    const dir = useTextDir();
    const hasAdLevel = (adsets?.length ?? 0) > 0;
    const [chosen, setChosen] = useState<AdsLevel | null>(null);
    const level: AdsLevel = chosen ?? (hasAdLevel ? "ads" : "campaigns");

    const rows = useMemo(() => rowsFor(level, report, adsets), [level, report, adsets]);
    const marks = useMemo(() => standouts(rows), [rows]);
    const total = rows.reduce((sum, r) => sum + r.spendIqd, 0);
    const shown = limit === undefined ? rows : rows.slice(0, limit);
    const showFrequency = level === "ads";
    const needsAdLevel = level !== "campaigns" && !hasAdLevel;

    return (
        <section className={cn(CARD, "px-3 pb-3 pt-5")} data-testid="ads-table" data-level={level}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-4">
                <div>
                    <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.table.title")}</h2>
                    {rows.length > 0 && (
                        <p className="mt-1 text-left text-[13px] text-muted" dir={dir}>
                            {t(`adsPage.table.count.${level}`, { count: rows.length })} · {t("adsPage.table.bySpend")}
                        </p>
                    )}
                </div>
                <div className="flex rounded-xl border border-[var(--card-border)] p-1 text-[13px]" role="tablist">
                    {ADS_LEVELS.map((l) => (
                        <button
                            key={l}
                            type="button"
                            role="tab"
                            aria-selected={l === level}
                            onClick={() => setChosen(l)}
                            className={cn(
                                "rounded-lg px-3 py-1.5 font-medium transition-colors",
                                l === level ? "bg-stone-900 text-stone-50 dark:bg-primary dark:text-primary-foreground" : "text-muted hover:text-foreground",
                            )}
                            data-testid={`ads-level-${l}`}
                        >
                            {t(`adsPage.table.level.${l}`)}
                        </button>
                    ))}
                </div>
            </div>

            {rows.length === 0 ? (
                <p className="px-3 py-10 text-center text-[13.5px] text-muted" dir={dir}>
                    {needsAdLevel && report.campaigns.length > 0 ? t("adsPage.table.noAdData") : t("adsPage.table.empty")}
                </p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[14px]">
                        <thead>
                            <tr className="text-left text-[12px] font-semibold text-muted">
                                <th className="px-3 pb-2.5 font-semibold" dir={dir}>{t(`adsPage.table.col.${level}`)}</th>
                                {runningSince && <th className="px-3 pb-2.5 font-semibold" dir={dir}>{t("adsPage.table.col.status")}</th>}
                                <th className="px-3 pb-2.5 font-semibold" dir={dir}>{t("adsPage.table.col.spend")}</th>
                                <th className="w-[150px] px-3 pb-2.5 font-semibold" dir={dir}>{t("adsPage.table.col.share")}</th>
                                <th className="px-3 pb-2.5 font-semibold" dir={dir}>{t("adsPage.table.col.results")}</th>
                                <th className="px-3 pb-2.5 font-semibold" dir={dir}>{t("adsPage.table.col.cpr")}</th>
                                <th className="px-3 pb-2.5 font-semibold">
                                    <span className="inline-flex items-center gap-1" dir={dir}>
                                        {t("adsPage.table.col.orders")}
                                        {level !== "campaigns" && report.links.adLevel === 0 && <InfoTip text={t("adsPage.table.ordersUnknown")} textDir={dir} align="end" />}
                                    </span>
                                </th>
                                {showFrequency && <th className="px-3 pb-2.5 font-semibold" dir={dir}>{t("adsPage.table.col.frequency")}</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((r) => {
                                const cpr = ratio(r.spendIqd, r.results);
                                const share = total > 0 ? r.spendIqd / total : 0;
                                const running = r.lastSpendDate !== null && runningSince !== null && r.lastSpendDate >= runningSince;
                                return (
                                    <tr key={r.id} className="border-t border-[var(--card-border)]" data-row={r.id}>
                                        <td className="px-3 py-3">
                                            <div className="flex items-center gap-3">
                                                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl text-[15px] font-semibold", tintFor(r.id))} aria-hidden="true">
                                                    {initialOf(r.name)}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="max-w-[260px] truncate text-left font-semibold" dir="auto" title={r.name}>{r.name}</div>
                                                    {r.parent && <div className="max-w-[260px] truncate text-left text-[12px] text-muted" dir="auto">{r.parent}</div>}
                                                </div>
                                            </div>
                                        </td>
                                        {runningSince && (
                                            <td className="px-3 py-3">
                                                <span className={cn(PILL, running ? PILL_GOOD : PILL_QUIET)}>{t(running ? "adsPage.table.running" : "adsPage.table.stopped")}</span>
                                            </td>
                                        )}
                                        <td className="px-3 py-3 tabular-nums">{formatWhole(r.spendIqd)}</td>
                                        <td className="px-3 py-3">
                                            <div className="flex items-center gap-2">
                                                <div className="h-1.5 flex-1 rounded-full bg-stone-500/10">
                                                    <div className="h-1.5 rounded-full" style={{ width: `${Math.max(share * 100, 1)}%`, background: SPEND_COLOR }} />
                                                </div>
                                                <span className="w-9 text-right text-[12px] tabular-nums text-muted">{Math.round(share * 100)}%</span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 tabular-nums">{formatWhole(r.results)}</td>
                                        <td className="px-3 py-3">
                                            <span className="flex flex-wrap items-center gap-2">
                                                <span className="tabular-nums">{cpr === null ? "—" : formatWhole(cpr)}</span>
                                                {marks.best === r.id && <span className={cn(PILL, PILL_GOOD)}>{t("adsPage.table.best")}</span>}
                                                {marks.cheap === r.id && <span className={cn(PILL, PILL_ADS)}>{t("adsPage.table.cheap")}</span>}
                                                {/* The tired-ad mark is Business's advanced ads (ads.pro). */}
                                                {r.fatigued && adsPro.allowed && (
                                                    <span className={cn(PILL, PILL_QUIET)} title={t("adsPage.table.tired.hint")}>{t("adsPage.table.tired")}</span>
                                                )}
                                            </span>
                                        </td>
                                        <td className="px-3 py-3 tabular-nums">
                                            {r.orders === null ? <span className="text-muted">—</span> : `${formatWhole(r.orders.placed)} · ${formatWhole(r.orders.delivered)}`}
                                        </td>
                                        {showFrequency && <td className="px-3 py-3 tabular-nums">{r.frequency === null ? "—" : r.frequency.toFixed(2)}</td>}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-2">
                {level === "campaigns" && report.unmatched.orders > 0 ? (
                    <p className="text-left text-[12.5px] text-muted" dir={dir}>{t("adsPage.table.unmatched", { count: report.unmatched.orders })}</p>
                ) : (
                    <span />
                )}
                {limit !== undefined && rows.length > limit && onSeeAll && (
                    <button type="button" onClick={onSeeAll} className="inline-flex items-center gap-1 py-1 text-[13px] font-semibold underline decoration-foreground/30 underline-offset-4 hover:decoration-current">
                        {t("adsPage.table.seeAll", { n: rows.length })}
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                )}
            </div>
        </section>
    );
}
