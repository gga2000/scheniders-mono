"use client";

import { ArrowUpRight, CircleSlash, Play, Repeat, SearchX, TrendingDown, TrendingUp, Zap, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useMoneyText } from "@/components/finances/summary/money";
import { formatDayNumbers } from "@/lib/orders/date-presets";
import type { AdsTip } from "@/lib/ads-insights";
import { BUTTON, CARD, CARD_TITLE } from "./ads-ui";

interface AdsNextStepsProps {
    tips: readonly AdsTip[];
    hasAds: boolean;
    today: string;
    adsManagerHref: string;
}

const LOOK: Record<AdsTip["kind"], { icon: LucideIcon; tile: string }> = {
    restart: { icon: Play, tile: "bg-amber-500/15 text-amber-800 dark:text-amber-200" },
    overspend: { icon: TrendingDown, tile: "bg-rose-500/12 text-rose-700 dark:text-rose-300" },
    losing: { icon: CircleSlash, tile: "bg-rose-500/12 text-rose-700 dark:text-rose-300" },
    silent: { icon: SearchX, tile: "bg-amber-500/15 text-amber-800 dark:text-amber-200" },
    best: { icon: TrendingUp, tile: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" },
    cheap: { icon: Zap, tile: "bg-[#4f63d8]/12 text-[#3a4cc0] dark:text-[#a9b4ff]" },
    tired: { icon: Repeat, tile: "bg-stone-500/12 text-stone-700 dark:text-stone-300" },
};

/** «شنو تسوي هسه»: at most three things worth doing, most urgent first (lib/ads-insights adsTips). */
export function AdsNextSteps({ tips, hasAds, today, adsManagerHref }: AdsNextStepsProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const money = useMoneyText();
    const day = (d: string) => formatDayNumbers([d, d], today);

    const words = (tip: AdsTip): { title: string; body: string } => {
        switch (tip.kind) {
            case "restart":
                return {
                    title: t("adsPage.tips.restart"),
                    body:
                        tip.ordersBefore !== null && tip.ordersBefore > 0
                            ? t("adsPage.tips.restart.body", { date: day(tip.lastSpendDay), n: tip.ordersBefore, count: tip.ordersBefore })
                            : t("adsPage.tips.restart.bodyShort", { date: day(tip.lastSpendDay) }),
                };
            case "overspend":
                return { title: t("adsPage.tips.overspend"), body: t("adsPage.tips.overspend.body", { cost: money(tip.costPerDelivered), limit: money(tip.breakEven) }) };
            case "losing": {
                const { name, product, cost, limit } = tip.ad;
                const sells = product === null ? t("adsPage.product.store") : `\u2068${product}\u2069`;
                return {
                    title: t("adsPage.tips.losing", { name }),
                    body:
                        limit <= 0
                            ? t("adsPage.tips.losing.noRoom", { cost: money(cost), product: sells })
                            : t("adsPage.tips.losing.body", { cost: money(cost), limit: money(limit), product: sells }),
                };
            }
            case "silent":
                return { title: t("adsPage.tips.silent", { name: tip.name }), body: t("adsPage.tips.silent.body", { spend: money(tip.spendIqd) }) };
            case "best":
                return { title: t("adsPage.tips.best", { name: tip.name }), body: t("adsPage.tips.best.body", { n: tip.results, cost: money(tip.costPerResult) }) };
            case "cheap":
                return { title: t("adsPage.tips.cheap", { name: tip.name }), body: t("adsPage.tips.cheap.body", { cost: money(tip.costPerResult), spend: money(tip.spendIqd) }) };
            case "tired":
                return { title: t("adsPage.tips.tired", { name: tip.name }), body: t("adsPage.tips.tired.body") };
        }
    };

    return (
        <section className={cn(CARD, "flex flex-col p-6")} data-testid="ads-next-steps">
            <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.tips.title")}</h2>
            {tips.length === 0 ? (
                <p className="mt-4 text-left text-[13.5px] text-muted" dir={dir}>{hasAds ? t("adsPage.tips.none") : t("adsPage.tips.noAds")}</p>
            ) : (
                <ul className="mt-4 flex flex-col gap-4">
                    {tips.map((tip) => {
                        const { icon: Icon, tile } = LOOK[tip.kind];
                        const { title, body } = words(tip);
                        return (
                            <li key={tip.kind} className="flex gap-3" data-tip={tip.kind}>
                                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", tile)}>
                                    <Icon className="size-[18px]" aria-hidden="true" />
                                </span>
                                <div className="min-w-0">
                                    <div className="text-left text-[14px] font-semibold" dir={dir}>{title}</div>
                                    <div className="mt-0.5 text-left text-[13px] leading-relaxed text-muted" dir={dir}>{body}</div>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
            <div className="mt-auto pt-5">
                <a href={adsManagerHref} target="_blank" rel="noopener noreferrer" className={cn(BUTTON, "w-full justify-center")}>
                    {t("adsPage.openAdsManager")}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
            </div>
        </section>
    );
}
