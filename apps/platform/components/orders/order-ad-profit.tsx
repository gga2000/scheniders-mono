"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useMetaAdsConnection, useMetaAdsReport } from "@/hooks/use-meta-ads";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useOrderCostDefaults } from "@/hooks/use-order-cost-defaults";
import { useOrderCostSnapshots } from "@/hooks/use-order-cost-snapshots";
import { useOrderProfits } from "@/hooks/use-order-profits";
import { matchOrdersToCampaigns } from "@/lib/ads-report";
import { adProfitLines, campaignAdCostPerOrder, showsAdProfit } from "@/lib/order-ad-profit";
import { canAccessRoute } from "@/lib/route-permissions";
import { cn, formatIQD } from "@/lib/utils";
import type { Order } from "@/types/order";

/** "card" stands alone (phone sheet); "inline" sits inside the order window's products card. */
type AdProfitVariant = "card" | "inline";

function Line({ label, value, tone }: { label: string; value: string; tone?: "neg" | "pos" }) {
    return (
        <div className="flex justify-between gap-3 border-t border-[var(--card-border)] py-2 first:border-t-0">
            <span className="text-muted">{label}</span>
            <span className={cn("font-medium tabular-nums", tone === "neg" && "text-red-600", tone === "pos" && "text-emerald-600")}>{value}</span>
        </div>
    );
}

function AdProfitCard({ order, variant }: { order: Order; variant: AdProfitVariant }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [showLines, setShowLines] = useState(false);
    const report = useMetaAdsReport("30", false).current.data;
    const { products } = useProductsCrud();
    const snapshots = useOrderCostSnapshots();
    const costDefaults = useOrderCostDefaults();
    const { calculateOrderCost } = useOrderProfits([], products, 0, snapshots, costDefaults);

    if (!report) return null;
    const campaignId = [...matchOrdersToCampaigns(report.campaigns, [{ ad_channel: order.ad_channel ?? null, attribution: order.attribution }], report.linkedIds).byCampaign.keys()][0];
    const campaign = report.campaigns.find((c) => c.campaignId === campaignId);
    const adCost = campaign ? campaignAdCostPerOrder(campaign) : null;
    if (!campaign || adCost === null) return null;

    const lines = adProfitLines(calculateOrderCost(order), adCost);
    const allLines = (
        <div className="flex flex-col">
            <Line label={t("orders.adProfit.total")} value={formatIQD(lines.revenue)} />
            <Line label={t("orders.adProfit.productCost")} value={formatIQD(-lines.productCost)} tone="neg" />
            <Line label={t("orders.adProfit.otherCosts")} value={formatIQD(-lines.otherCosts)} tone="neg" />
            <Line label={t("orders.adProfit.adCost").replace("{campaign}", campaign.campaignName)} value={formatIQD(-lines.adCost)} tone="neg" />
            <Line label={t("orders.adProfit.profit")} value={formatIQD(lines.profitAfterAds)} tone={lines.profitAfterAds < 0 ? "neg" : "pos"} />
        </div>
    );

    // Inside the order window's products card: the profit and its three costs on
    // two lines, the full sum one press away.
    if (variant === "inline") {
        return (
            <section className="border-t border-[var(--card-border)] px-4 py-3 text-sm" data-testid="order-ad-profit">
                <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-foreground">{t("orders.adProfit.profit")}</span>
                    <span className={cn("text-[15px] font-bold tabular-nums", lines.profitAfterAds < 0 ? "text-red-600" : "text-emerald-700 dark:text-emerald-400")}>
                        {formatIQD(lines.profitAfterAds)}
                    </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3">
                    <span className="text-xs text-muted tabular-nums">
                        <bdi dir={dir}>
                            {t("orderWindow.profit.breakdown", {
                                product: formatIQD(lines.productCost),
                                other: formatIQD(lines.otherCosts),
                                ad: formatIQD(lines.adCost),
                            })}
                        </bdi>
                    </span>
                    <button
                        type="button"
                        onClick={() => setShowLines((shown) => !shown)}
                        aria-expanded={showLines}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-foreground underline underline-offset-4"
                    >
                        {t("orderWindow.profit.details")}
                        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showLines && "rotate-180")} />
                    </button>
                </div>
                {showLines && (
                    <div className="mt-2 rounded-xl bg-[var(--background-soft)] px-3 py-1">
                        {allLines}
                        <p className="pb-2 text-xs text-muted">{t("orders.adProfit.note")}</p>
                    </div>
                )}
            </section>
        );
    }

    return (
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-sm" data-testid="order-ad-profit">
            {allLines}
            <p className="mt-2 text-xs text-muted">{t("orders.adProfit.note")}</p>
        </section>
    );
}

/**
 * Profit after the campaign's average ad cost, in the order details. Only for people who may open /ads
 * (they also see cost), on connected stores, for live sales that came in through an ad campaign.
 * Ad spend is already an expense in Finances, so this is a view: nothing is subtracted twice anywhere.
 */
export function OrderAdProfit({ order, variant = "card" }: { order: Order; variant?: AdProfitVariant }) {
    const { role, permissions } = useAuth();
    const connection = useMetaAdsConnection();
    if (!order.ad_channel || !showsAdProfit(order) || !canAccessRoute("/ads", role, permissions) || !connection.data) return null;
    return <AdProfitCard order={order} variant={variant} />;
}
