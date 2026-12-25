"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useAuth } from "@/components/auth/auth-provider";
import { isAdminRole } from "@/lib/permissions";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { presetRange, weekStartFor } from "@/lib/orders/date-presets";
import { breakEvenCostPerDelivered, type DayRange } from "@/lib/ads-report";
import { adsStopped, adsTips, linksNeedUpdate, ordersBeforeAndSince, readProfit, type AdStat } from "@/lib/ads-insights";
import { adRunningSince } from "@/lib/ads-products";
import { worstLosingAd } from "../products/losing-ad";
import { AdsStockBand } from "../products/ads-stock-band";
import { useAdsAndProducts } from "../products/use-ads-and-products";
import { tokenWarning } from "@/lib/meta-token-warning";
import { useNetProfitForRange } from "@/hooks/use-net-profit-for-range";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { useOrdersPerDay } from "@/hooks/use-orders-per-day";
import {
    useMetaAdInsights,
    useMetaAdsAutoRefresh,
    useMetaAdsLastSpendDay,
    useMetaAdsRangeReport,
    useMetaAdsSyncNow,
    type MetaAdsConnection,
} from "@/hooks/use-meta-ads";
import { AdsHeader } from "./ads-header";
import { AdsTabs, isAdsTab, type AdsTab } from "./ads-tabs";
import { AdsStrip } from "./ads-strip";
import { AdsAlerts } from "./ads-alerts";
import { AdsVerdict, type VerdictBlocker } from "./ads-verdict";
import { AdsPath } from "./ads-path";
import { AdsDayChart } from "./ads-day-chart";
import { AdsNextSteps } from "./ads-next-steps";
import { adsRows } from "./ads-rows";
import { AdsTable } from "./ads-table";
import { AdsLinkCard } from "./ads-link-card";
import { AdsAccountCard, AdsTrust } from "./ads-account-card";
import { CARD, adsManagerUrl } from "./ads-ui";
import { toast } from "@/hooks/use-toast";

/** Where the setup should open when the merchant asks to change the link. */
export type SetupEntry = "connect" | "account";

interface AdsDashboardProps {
    connection: MetaAdsConnection;
    onOpenSetup: (entry: SetupEntry) => void;
}

const SUMMARY_ROWS = 5;
const CLOCK_MS = 30_000;

/** The page every day (Ali's concept 3A): is the money coming back, what is wrong, and what to do next. */
export function AdsDashboard({ connection, onOpenSetup }: AdsDashboardProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { role } = useAuth();
    const admin = isAdminRole(role);
    const rawTab = searchParams?.get("tab");
    const tab: AdsTab = isAdsTab(rawTab) ? rawTab : "summary";
    const openTab = (next: AdsTab) => router.push(next === "summary" ? "/ads" : `/ads?tab=${next}`, { scroll: false });

    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), CLOCK_MS);
        return () => clearInterval(id);
    }, []);
    const today = baghdadDayKey(now);

    const [picked, setPicked] = useState<{ range: DayRange; preset: string | null }>(() => {
        const [since, until] = presetRange("last30", baghdadDayKey(), weekStartFor(language));
        return { range: { since, until }, preset: "last30" };
    });
    const [compare, setCompare] = useState(false);
    const { range } = picked;

    const sync = useMetaAdsSyncNow();
    // On Start (plan switch ads.meta) the numbers already pulled stay; syncing
    // stops, and «sync» opens the upgrade panel.
    const adsPlan = usePlanFeature("ads.meta");
    const showUpgrade = useUpgradeStore((s) => s.show);
    useMetaAdsAutoRefresh(connection.is_active && admin && adsPlan.allowed);
    const syncNow = adsPlan.allowed ? () => sync.mutate({ force: true }, { onError: (error) => toast.error(t("errorText.adsSync"), error.message) }) : () => showUpgrade("ads.meta");
    const { current, previous } = useMetaAdsRangeReport(range, compare);
    const report = current.data;
    const insights = useMetaAdInsights(range);
    const profit = useNetProfitForRange(range);
    const lastSpend = useMetaAdsLastSpendDay(true);
    const stopped = lastSpend.data === undefined ? null : adsStopped(lastSpend.data, today);
    const perDay = useOrdersPerDay(stopped ? addDaysToDayKey(stopped.lastSpendDay, -6) : today, today, stopped !== null);
    const drop = stopped && perDay.data ? ordersBeforeAndSince(perDay.data, stopped.lastSpendDay, today) : null;

    const profitReady = !profit.loading && !profit.error;
    const breakEven = report && profitReady ? breakEvenCostPerDelivered(profit.netProfit, profit.marketingCost, report.deliveredOrders) : null;
    const reading = readProfit({
        spendIqd: report?.spendIqd ?? 0,
        deliveredOrders: report?.deliveredOrders ?? 0,
        netProfit: profitReady ? profit.netProfit : null,
        breakEven,
    });
    const blocker: VerdictBlocker | null = !report
        ? "loading"
        : report.spendIqd <= 0
          ? "noSpend"
          : report.deliveredOrders <= 0
            ? "noDelivered"
            : !profitReady
              ? "loading"
              : breakEven === null
                ? "noMargin"
                : null;

    const adsets = useMemo(() => (insights.data ? [...insights.data.values()].flat().sort((a, b) => b.spendIqd - a.spendIqd) : null), [insights.data]);
    const known = useAdsAndProducts(report, adsets, admin && adsPlan.allowed);
    const yesterday = addDaysToDayKey(today, -1);
    const runningSince = range.until >= yesterday ? yesterday : null;
    // Told to stop: only an ad that still spends, so one stopped last night is out of it this morning.
    const spendingSince = adRunningSince(today, connection.last_synced_at);
    const stoppable = range.until >= spendingSince ? spendingSince : null;
    const { adStats, losing } = useMemo(() => {
        const rows = (report ? adsRows("ads", report, adsets) : []).map((row) => ({ row, answer: known?.of(row) ?? null }));
        const stats: AdStat[] = rows.map(({ row, answer }) => ({
            id: row.id,
            name: row.name,
            spendIqd: row.spendIqd,
            results: row.results,
            fatigued: row.fatigued,
            losing: answer?.reading?.verdict === "losing",
        }));
        return { adStats: stats, losing: worstLosingAd(rows, stoppable) };
    }, [report, adsets, known, stoppable]);
    const tips = adsTips({ stopped, ordersBefore: drop?.before ?? null, profit: reading, ads: adStats, losing });

    const warning = tokenWarning(connection.tokenHealth, now);
    const healthy = warning === null && !connection.last_error;
    const adsHref = adsManagerUrl(connection.ad_account_id);
    const adCount = adsets ? adsets.reduce((n, s) => n + s.ads.length, 0) : null;

    return (
        <div className="space-y-5">
            <AdsHeader
                range={range}
                preset={picked.preset}
                onRangeChange={(next, preset) => setPicked({ range: next, preset })}
                compare={compare}
                onCompareChange={setCompare}
                lastSyncedAt={connection.last_synced_at}
                syncProblem={!healthy}
                syncing={sync.isPending}
                onSync={admin ? syncNow : null}
                onOpenSettings={() => openTab("link")}
                now={now}
            />
            <AdsTabs active={tab} onChange={openTab} adCount={adCount} />
            {tab !== "link" && <AdsStockBand today={today} adAccountId={connection.ad_account_id} />}

            {current.isError ? (
                <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-left text-[13.5px] text-rose-700 dark:text-rose-300" dir={dir}>
                    {t("adsPage.loadFailed")}
                </p>
            ) : !report ? (
                <div className="space-y-5" aria-busy="true">
                    <div className="h-[118px] animate-pulse rounded-2xl bg-stone-900/90" />
                    <div className="grid gap-5 lg:grid-cols-2">
                        <div className="h-64 animate-pulse rounded-2xl bg-[var(--card-bg)]" />
                        <div className="h-64 animate-pulse rounded-2xl bg-[var(--card-bg)]" />
                    </div>
                </div>
            ) : (
                <>
                    {tab === "summary" && (
                        <>
                            <AdsStrip report={report} previous={compare ? (previous.data ?? null) : null} netProfit={profitReady ? profit.netProfit : null} breakEven={breakEven} />
                            <AdsAlerts
                                stopped={stopped}
                                ordersBeforeAndSince={drop}
                                linksOld={linksNeedUpdate(report.links, report.known)}
                                token={warning ? { warning, expiresAt: connection.tokenHealth?.expiresAt ?? null } : null}
                                syncError={connection.last_error}
                                today={today}
                                adsManagerHref={adsHref}
                                onFixLinks={() => openTab("link")}
                                onReconnect={admin ? () => onOpenSetup("connect") : null}
                                onRetrySync={admin ? syncNow : null}
                            />
                            <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
                                <AdsVerdict reading={reading} blocker={blocker} />
                                <AdsPath spendIqd={report.spendIqd} results={report.results} orders={report.orders} delivered={report.deliveredOrders} />
                            </div>
                            <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
                                <AdsDayChart points={report.daily} stoppedAfter={stopped?.lastSpendDay ?? null} today={today} />
                                <AdsNextSteps tips={tips} hasAds={adStats.length > 0 || report.campaigns.length > 0} today={today} adsManagerHref={adsHref} />
                            </div>
                            <AdsTable report={report} adsets={adsets} runningSince={runningSince} known={known} limit={SUMMARY_ROWS} onSeeAll={() => openTab("ads")} />
                            <div className="grid gap-5 lg:grid-cols-2">
                                <AdsLinkCard links={report.links} adsManagerHref={adsHref} compact />
                                <AdsAccountCard connection={connection} healthy={healthy} onChangeAccount={null} onNewToken={null} compact onEdit={() => openTab("link")} />
                            </div>
                        </>
                    )}

                    {tab === "ads" && <AdsTable report={report} adsets={adsets} runningSince={runningSince} known={known} />}

                    {tab === "link" && (
                        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
                            <div className="space-y-5">
                                <AdsLinkCard links={report.links} adsManagerHref={adsHref} />
                                <AdsAccountCard
                                    connection={connection}
                                    healthy={healthy}
                                    onChangeAccount={admin ? () => onOpenSetup("account") : null}
                                    onNewToken={admin ? () => onOpenSetup("connect") : null}
                                />
                            </div>
                            <section className={`${CARD} h-fit p-6`}>
                                <AdsTrust />
                            </section>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
