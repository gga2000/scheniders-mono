"use client";

import type { Format } from "@number-flow/react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { NumberTicker } from "@/components/ui/number-ticker";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { StripCell } from "@/components/finances/summary/strip-cell";
import { formatWhole } from "@/components/finances/summary/money";
import { pctChange, ratio } from "@/lib/ads-report";
import type { MetaAdsReport } from "@/hooks/use-meta-ads";

interface AdsStripProps {
    report: MetaAdsReport;
    /** The same window before, when comparing. */
    previous: MetaAdsReport | null;
    /** Finances' net profit for the range; null while it loads or when it could not be worked out. */
    netProfit: number | null;
    breakEven: number | null;
}

const WHOLE: Format = { maximumFractionDigits: 0 };
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

function change(now: number | null, before: number | null | undefined): number | null {
    return now === null || before === null || before === undefined ? null : pctChange(now, before);
}

/**
 * The dark strip that opens the Ads page (the Finances strip's look): net
 * profit after ads in lime, then spend, cost per delivered order against the
 * shop's limit, delivered orders, Meta's purchases and their cost.
 */
export function AdsStrip({ report, previous, netProfit, breakEven }: AdsStripProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduceMotion = useReducedMotion();
    const unit = <span className="ms-1.5 text-[0.5em] font-medium text-stone-400">{t("common.iqd")}</span>;
    const iqd = (n: number) => (
        <span dir={dir}>
            <bdi dir="ltr">
                <NumberTicker value={Math.round(n)} format={WHOLE} />
            </bdi>
            {unit}
        </span>
    );
    const count = (n: number) => <NumberTicker value={n} format={WHOLE} />;

    const cpd = ratio(report.spendIqd, report.deliveredOrders);
    const cpr = ratio(report.spendIqd, report.results);
    const before = previous;
    const loss = netProfit !== null && netProfit < 0;

    return (
        <section
            aria-label={t("adsPage.strip.label")}
            className="flex items-stretch max-xl:flex-col max-xl:gap-4 rounded-2xl bg-stone-900 px-6 py-5 text-stone-50 shadow-lg shadow-black/10 ring-1 ring-white/5 dark:bg-[#1d1c1a] dark:ring-white/10"
            data-guide="ads-numbers"
            data-testid="ads-strip"
        >
            <motion.div
                className="shrink-0 pe-7 max-xl:self-start max-xl:pe-0"
                title={t("adsPage.strip.net.hint")}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EASE_OUT }}
            >
                <div className="text-[13px] text-stone-400">{t("adsPage.strip.net")}</div>
                <div
                    className={cn("mt-1 whitespace-nowrap text-[42px] font-semibold leading-none tracking-[-0.03em] tabular-nums", loss ? "text-rose-400" : "text-[#dcfb3a]")}
                    data-stat="net_profit"
                    dir={dir}
                >
                    {netProfit === null ? (
                        <span className="inline-block h-[42px] w-44 animate-pulse rounded-lg bg-white/10 align-middle" />
                    ) : (
                        <>
                            <bdi dir="ltr">
                                <NumberTicker value={Math.round(netProfit)} format={WHOLE} />
                            </bdi>
                            <span className="ms-2 text-[15px] font-medium tracking-normal text-stone-400">{t("common.iqd")}</span>
                        </>
                    )}
                </div>
                <div className="mt-2 text-[12px] text-stone-400">{t("adsPage.strip.net.note")}</div>
            </motion.div>

            {/* Below 1280 px (an iPad): the big figure sits above and these five
                fill three columns (two on a phone), so long amounts never run
                into each other. 1280 px and wider: one row, as always. */}
            <div className="grid min-w-0 flex-1 grid-cols-5 items-center max-xl:grid-cols-3 max-xl:gap-x-6 max-xl:gap-y-4 max-xl:border-t max-xl:border-white/10 max-xl:pt-4 max-md:grid-cols-2">
                <StripCell
                    order={1}
                    testId="spend"
                    label={t("adsPage.strip.spend")}
                    hint={t("adsPage.strip.spend.hint")}
                    value={iqd(report.spendIqd)}
                    change={change(report.spendIqd, before?.spendIqd)}
                    note={<span dir="ltr" className="tabular-nums">${report.spendUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>}
                />
                <StripCell
                    order={2}
                    testId="cost_per_delivered"
                    label={t("adsPage.strip.cpd")}
                    hint={t("adsPage.strip.cpd.hint")}
                    value={cpd === null ? "—" : iqd(cpd)}
                    change={change(cpd, before ? ratio(before.spendIqd, before.deliveredOrders) : null)}
                    lowerIsBetter
                    note={breakEven === null ? null : t("adsPage.strip.cpd.note", { amount: formatWhole(breakEven) })}
                />
                <StripCell
                    order={3}
                    testId="delivered"
                    label={t("adsPage.strip.delivered")}
                    hint={t("adsPage.strip.delivered.hint")}
                    value={count(report.deliveredOrders)}
                    change={change(report.deliveredOrders, before?.deliveredOrders)}
                    note={t("adsPage.strip.delivered.note", { n: formatWhole(report.orders), count: report.orders })}
                />
                <StripCell
                    order={4}
                    testId="results"
                    label={t("adsPage.strip.results")}
                    hint={t("adsPage.strip.results.hint")}
                    value={count(report.results)}
                    change={change(report.results, before?.results)}
                    note={t("adsPage.strip.results.note")}
                />
                <StripCell
                    order={5}
                    testId="cost_per_result"
                    label={t("adsPage.strip.cpr")}
                    hint={t("adsPage.strip.cpr.hint")}
                    value={cpr === null ? "—" : iqd(cpr)}
                    change={change(cpr, before ? ratio(before.spendIqd, before.results) : null)}
                    lowerIsBetter
                    note={t("adsPage.strip.cpr.note")}
                />
            </div>
        </section>
    );
}
