"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import type { SoldBy } from "@scheniders/shared";
import { CARD, QUIET_BTN } from "@/components/offers/offers-ui";
import { CostRiseDialog } from "@/components/products/cost-rise/cost-rise-dialog";
import { useLanguage } from "@/hooks/use-language";
import type { LoadedReport } from "@/hooks/use-product-report";
import type { RiseRow } from "@/lib/products/cost-rise";
import { reportDate, steps } from "@/lib/products/product-report";
import { cn, formatCount } from "@/lib/utils";
import { CostPriceChart } from "./cost-price-chart";

const SHOWN = 6;

interface ReportCostsProps {
    productId: string;
    report: LoadedReport & { costs: NonNullable<LoadedReport["costs"]> };
    /** Null = by the piece. */
    by: SoldBy | null;
    /** The cost went up and nobody decided on the price yet. */
    rise: RiseRow | undefined;
}

/** What the product cost over time beside its price, and each time the cost changed. */
export function ReportCosts({ productId, report, by, rise }: ReportCostsProps) {
    const { t } = useLanguage();
    const [deciding, setDeciding] = useState(false);
    const rows = report.costs;
    const known = rows.some((r) => r.cost !== null);
    const times = [...rows, ...report.prices].map((r) => Date.parse(r.at));
    // This device's clock can run behind the database's: a price changed a moment ago still ends the line.
    const now = Math.max(report.readAt, ...times);
    // From the first price or cost on file, so the whole story shows whatever the period above.
    const from = Math.min(now - 14 * 86_400_000, ...times);
    const cost = steps(rows.map((r) => ({ at: r.at, value: r.cost })), from, now);
    const price = steps(report.prices.map((r) => ({ at: r.at, value: r.price })), from, now);
    const changes = rows
        .map((r, i) => ({ at: r.at, to: r.cost, was: rows[i - 1]?.cost ?? null }))
        .filter((c, i) => i > 0 && c.to !== null)
        .reverse()
        .slice(0, SHOWN);

    return (
        <section className={cn(CARD, "flex flex-col gap-6 p-7")} data-testid="product-report-costs">
            <h2 className="flex items-baseline gap-2 text-left text-lg font-black text-foreground">
                {t("productReport.costs")}
                {by && <span className="text-sm font-semibold text-muted">{t("costRise.perUnit", { unit: t(`sellUnit.${by.unit}`) })}</span>}
            </h2>
            {rise && (
                <div className="flex items-center gap-3 rounded-2xl bg-[#E5243B]/8 px-5 py-3 dark:bg-[#F87171]/12" data-testid="product-report-rise">
                    <TrendingUp className="h-5 w-5 shrink-0 text-[#C81E32] dark:text-[#F87171]" aria-hidden="true" />
                    <p className="min-w-0 flex-1 text-left text-sm font-bold text-foreground" dir="auto">
                        {t("productReport.rise", { amount: formatCount(rise.newCost - rise.oldCost) })}
                    </p>
                    <button type="button" className={cn(QUIET_BTN, "h-10 bg-[var(--card-bg)]")} onClick={() => setDeciding(true)}>
                        {t("productReport.riseOpen")}
                    </button>
                </div>
            )}
            {rise && deciding && <CostRiseDialog rows={[rise]} onClose={() => setDeciding(false)} />}
            {!known ? (
                <div className="flex items-center justify-between gap-4">
                    <p className="text-left text-sm text-muted" dir="auto">
                        {t("productReport.noCost")}
                    </p>
                    <Link href={`/products/${productId}/edit`} className={QUIET_BTN}>
                        {t("productReport.addCost")}
                    </Link>
                </div>
            ) : (
                <div className="grid gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                    <CostPriceChart price={price} cost={cost} from={from} to={now} />
                    {changes.length === 0 ? (
                        <p className="self-center text-left text-sm leading-relaxed text-muted" dir="auto">
                            {t("productReport.costSince", { day: reportDate(Date.parse(rows[0].at), now) })}
                        </p>
                    ) : (
                        <ul className="flex flex-col divide-y divide-[var(--card-border)]">
                            {changes.map((c) => {
                                const gap = c.was === null || c.to === null ? 0 : c.to - c.was;
                                const Icon = gap > 0 ? TrendingUp : TrendingDown;
                                return (
                                    <li key={c.at} className="flex items-center gap-3 py-3 text-sm first:pt-0">
                                        <span className="min-w-12 shrink-0 font-semibold tabular-nums text-muted">{reportDate(Date.parse(c.at), now)}</span>
                                        <span className="flex items-center gap-2 text-base font-bold tabular-nums text-foreground">
                                            {c.was !== null && (
                                                <>
                                                    <span className="font-semibold text-muted">{formatCount(c.was)}</span>
                                                    <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                                                </>
                                            )}
                                            {formatCount(c.to ?? 0)}
                                        </span>
                                        {gap !== 0 && (
                                            <span className={cn("ml-auto flex items-center gap-1.5 font-semibold", gap > 0 ? "text-[#C81E32] dark:text-[#F87171]" : "text-[#0B7D57] dark:text-[#34D399]")} dir="auto">
                                                {t(gap > 0 ? "productReport.costUp" : "productReport.costDown", { amount: formatCount(Math.abs(gap)) })}
                                                <Icon className="h-4 w-4" aria-hidden="true" />
                                            </span>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </section>
    );
}
