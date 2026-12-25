"use client";

import { CircleX, PackageCheck, PhoneMissed, Truck, Undo2, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { CARD } from "@/components/offers/offers-ui";
import { REPORT_OUTCOMES, orderCount, type ProductReport, type ReportOutcome } from "@/lib/products/product-report";
import { cn, formatCount } from "@/lib/utils";

/** The offer results' colours, with «ما رد» apart from cancelled. */
const LOOK: Record<ReportOutcome, { icon: LucideIcon; fill: string; ink: string }> = {
    delivered: { icon: PackageCheck, fill: "bg-[#0E9F6E]", ink: "text-[#0B7D57] dark:text-[#34D399]" },
    open: { icon: Truck, fill: "bg-[#E8A400]", ink: "text-[#8A6100] dark:text-[#FBBF24]" },
    no_answer: { icon: PhoneMissed, fill: "bg-[#8B857A] dark:bg-[#8F8F8F]", ink: "text-muted" },
    cancelled: { icon: CircleX, fill: "bg-[#C9C4BA] dark:bg-[#5C5C5C]", ink: "text-muted" },
    returned: { icon: Undo2, fill: "bg-[#E5243B]", ink: "text-[#C81E32] dark:text-[#F87171]" },
};

/** How this product's orders ended: one bar, each part as wide as its share, and the numbers under it. */
export function ReportOutcomes({ outcomes }: { outcomes: ProductReport["outcomes"] }) {
    const { t } = useLanguage();
    const all = orderCount(outcomes);
    const parts = REPORT_OUTCOMES.filter((o) => outcomes[o] > 0);
    return (
        <section className={cn(CARD, "flex flex-col gap-6 p-7")} data-testid="product-report-outcomes">
            <h2 className="text-left text-lg font-black text-foreground">{t("productReport.outcomes")}</h2>
            <div className="flex h-7 w-full gap-[2px]" aria-hidden="true">
                {parts.map((o) => (
                    <span key={o} className={cn("h-full min-w-[6px] first:rounded-l-full last:rounded-r-full", LOOK[o].fill)} style={{ flexGrow: outcomes[o], flexBasis: 0 }} title={`${t(`productReport.o.${o}`)} ${outcomes[o]}`} />
                ))}
            </div>
            <dl className="grid grid-cols-5 gap-3">
                {REPORT_OUTCOMES.map((o) => {
                    const { icon: Icon, ink } = LOOK[o];
                    return (
                        <div key={o} className="flex min-w-0 flex-col gap-1.5" data-testid={`product-report-${o}`}>
                            <dt className={cn("flex items-center gap-1.5 text-[13px] font-bold", ink)}>
                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                {t(`productReport.o.${o}`)}
                            </dt>
                            <dd className="flex items-baseline gap-2">
                                <span className="text-[34px] font-black leading-none tabular-nums tracking-[-0.03em] text-foreground">{formatCount(outcomes[o])}</span>
                                {all > 0 && <span className="text-sm font-semibold tabular-nums text-muted">{Math.round((outcomes[o] / all) * 100)}%</span>}
                            </dd>
                        </div>
                    );
                })}
            </dl>
        </section>
    );
}
