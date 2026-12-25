"use client";

import Link from "next/link";
import { ArrowUpRight, PackageOpen, PackagePlus } from "lucide-react";
import { ProductThumb } from "@/components/offers/offers-ui";
import { useAdsLowStock } from "@/hooks/use-ad-products";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import type { AdLowStock } from "@/lib/ads-products";
import { formatDayNumbers } from "@/lib/orders/date-presets";
import { cn } from "@/lib/utils";
import { BUTTON, BUTTON_DARK, adsManagerAdsUrl } from "../page/ads-ui";

const ORDER_MORE = "/products?tab=stock&part=order";
const MAX_ROWS = 3;

interface AdsStockBandProps {
    today: string;
    adAccountId: string;
}

/** On top of the page: an ad is spending on a product whose pieces are about to end. */
export function AdsStockBand({ today, adAccountId }: AdsStockBandProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { productCount } = useLineAmount();
    const low = useAdsLowStock(true);
    if (!low.data || low.data.length === 0) return null;

    const what = (p: AdLowStock) => {
        const name = `\u2068${p.name}\u2069`;
        if (p.closed) return t("adsPage.stock.closed", { name });
        if (p.pieces === 0) return t("adsPage.stock.out", { name });
        const amount = productCount(p.unit, p.pieces);
        return amount ? t("adsPage.stock.lowAmount", { name, amount }) : t("adsPage.stock.low", { name, count: p.pieces });
    };
    const when = (p: AdLowStock) => {
        if (p.closed) return t("adsPage.stock.wasted");
        if (p.pieces === 0) return t("adsPage.stock.outSells");
        return p.daysLeft === 0 ? t("adsPage.stock.today") : t("adsPage.stock.ends", { count: p.daysLeft });
    };
    const coming = (p: AdLowStock) => {
        if (p.coming <= 0) return null;
        const date = p.comingOn ? formatDayNumbers([p.comingOn, p.comingOn], today) : null;
        const amount = productCount(p.unit, p.coming);
        if (amount) return date ? t("adsPage.stock.comingAmount", { amount, date }) : t("adsPage.stock.comingAmountNoDate", { amount });
        return date ? t("adsPage.stock.coming", { count: p.coming, date }) : t("adsPage.stock.comingNoDate", { count: p.coming });
    };

    return (
        <section className="overflow-hidden rounded-2xl border border-amber-500/30 bg-amber-500/10" data-testid="ads-low-stock">
            <ul className="divide-y divide-amber-500/20">
                {low.data.slice(0, MAX_ROWS).map((p) => (
                    <li key={p.productId} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5" data-product={p.productId}>
                        <ProductThumb src={p.imageUrl} size={48} />
                        <div className="min-w-[220px] flex-1">
                            <p className={cn("text-left text-[15px] font-semibold", p.pieces === 0 ? "text-rose-700 dark:text-rose-300" : "text-amber-950 dark:text-amber-50")} dir={dir}>
                                {what(p)}
                            </p>
                            <p className="mt-0.5 text-left text-[13px] text-amber-900/80 dark:text-amber-100/80" dir={dir}>{[when(p), coming(p)].filter(Boolean).join(" ")}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <a href={adsManagerAdsUrl(adAccountId, p.adIds)} target="_blank" rel="noopener noreferrer" className={BUTTON}>
                                {t("adsPage.stock.openAd")}
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </a>
                            {/* The switch that shows it as sold out is in the product itself. */}
                            <Link href={p.closed ? `/products/${p.productId}/edit` : ORDER_MORE} className={BUTTON_DARK}>
                                {p.closed ? <PackageOpen className="size-4" aria-hidden="true" /> : <PackagePlus className="size-4" aria-hidden="true" />}
                                {t(p.closed ? "adsPage.stock.openProduct" : "adsPage.stock.order")}
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
            {low.data.length > MAX_ROWS && (
                <p className="border-t border-amber-500/20 px-4 py-2.5 text-left text-[13px] text-amber-900/80 dark:text-amber-100/80" dir={dir}>
                    {t("adsPage.stock.more", { count: low.data.length - MAX_ROWS })}
                </p>
            )}
        </section>
    );
}
