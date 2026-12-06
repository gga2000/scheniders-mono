"use client";

import type { Format } from "@number-flow/react";
import { motion, useReducedMotion } from "framer-motion";
import { NumberTicker } from "@/components/ui/number-ticker";
import { ChangeChip, isShownChange } from "@/components/finances/summary/change-chip";
import { StripCell } from "@/components/finances/summary/strip-cell";
import { formatWhole } from "@/components/finances/summary/money";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { changePct } from "@/lib/finance/summary";
import type { OrderFunnel } from "@/lib/analytics/reports-calculations";
import { durationText } from "./duration";

export interface ReportsStripFigures {
    funnel: OrderFunnel;
    previousFunnel: OrderFunnel;
    /** Money from delivered orders; null when the viewer may not see money. */
    revenue: number | null;
    previousRevenue: number | null;
    /** Average hours from order to delivery; null while nothing was delivered. */
    hoursToDeliver: number | null;
    previousHoursToDeliver: number | null;
}

const WHOLE: Format = { maximumFractionDigits: 0 };
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/**
 * The dark band that opens the reports page, in the Finances strip's look:
 * delivered orders large and in lime, then the five figures a merchant checks
 * next. Each says what it is measured against («مقابل 355»), which is why the
 * page no longer needs a separate period-comparison box.
 */
export function ReportsStrip({ funnel, previousFunnel, revenue, previousRevenue, hoursToDeliver, previousHoursToDeliver }: ReportsStripFigures) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduceMotion = useReducedMotion();
    const hasBefore = previousFunnel.arrived > 0;
    const before = (n: number) => (hasBefore ? t("reports.strip.vs", { n: formatWhole(n) }) : null);

    const deliveredShare = funnel.arrived > 0 ? Math.round((funnel.delivered / funnel.arrived) * 100) : null;
    const deliveredChange = hasBefore ? changePct(funnel.delivered, previousFunnel.delivered) : null;
    const notCompleted = funnel.noResponse + funnel.cancelled + funnel.suspended;
    const notCompletedNote = [
        funnel.noResponse > 0 ? t("reports.strip.noResponse", { n: formatWhole(funnel.noResponse) }) : null,
        funnel.cancelled > 0 ? t("reports.strip.cancelled", { n: formatWhole(funnel.cancelled) }) : null,
        funnel.suspended > 0 ? t("reports.strip.suspended", { n: formatWhole(funnel.suspended) }) : null,
    ].filter(Boolean).join(" · ");

    const iqd = (n: number) => (
        <span dir={dir}>
            <bdi dir="ltr"><NumberTicker value={Math.round(n)} format={WHOLE} /></bdi>
            <span className="ms-1.5 text-[0.5em] font-medium text-stone-400">{t("common.iqd")}</span>
        </span>
    );
    const duration = (hours: number) => <span dir={dir}>{durationText(hours, t)}</span>;

    return (
        <section
            aria-label={t("reports.strip.label")}
            className="flex items-stretch max-xl:flex-col max-xl:gap-4 rounded-2xl bg-stone-900 px-6 py-5 text-stone-50 shadow-lg shadow-black/10 ring-1 ring-white/5 dark:bg-[#1d1c1a] dark:ring-white/10"
            data-testid="reports-strip"
        >
            <motion.div
                className="shrink-0 pe-7 max-xl:self-start max-xl:pe-0"
                title={t("reports.strip.delivered.hint")}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EASE_OUT }}
            >
                <div className="text-[13px] text-stone-400">{t("reports.strip.delivered")}</div>
                <div className="mt-1 whitespace-nowrap text-[42px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#dcfb3a]" data-stat="delivered" dir={dir}>
                    <bdi dir="ltr"><NumberTicker value={funnel.delivered} format={WHOLE} /></bdi>
                    <span className="ms-2 text-[15px] font-medium tracking-normal text-stone-400">{t("reports.strip.ordersUnit")}</span>
                </div>
                <div className="mt-2 flex min-h-[18px] items-center gap-2 whitespace-nowrap text-[12px] text-stone-400">
                    {deliveredShare !== null && <span dir={dir}>{t("reports.strip.deliveredShare", { pct: deliveredShare })}</span>}
                    {isShownChange(deliveredChange) && (
                        <>
                            <ChangeChip value={deliveredChange} />
                            <span dir={dir}>{before(previousFunnel.delivered)}</span>
                        </>
                    )}
                </div>
            </motion.div>

            {/* Below 1280 px (an iPad): the big figure sits above and these five
                fill three columns (two on a phone), so long amounts never run
                into each other. 1280 px and wider: one row, as always. */}
            <div className="grid min-w-0 flex-1 grid-cols-5 items-center max-xl:grid-cols-3 max-xl:gap-x-6 max-xl:gap-y-4 max-xl:border-t max-xl:border-white/10 max-xl:pt-4 max-md:grid-cols-2">
                <StripCell
                    order={1}
                    testId="orders"
                    label={t("reports.strip.orders")}
                    hint={t("reports.strip.orders.hint")}
                    value={<NumberTicker value={funnel.arrived} format={WHOLE} />}
                    change={hasBefore ? changePct(funnel.arrived, previousFunnel.arrived) : null}
                    note={<span dir={dir}>{before(previousFunnel.arrived)}</span>}
                />
                <StripCell
                    order={2}
                    testId="revenue"
                    label={t("reports.strip.revenue")}
                    hint={t("reports.strip.revenue.hint")}
                    value={revenue === null ? "—" : iqd(revenue)}
                    change={revenue === null ? null : changePct(revenue, previousRevenue)}
                />
                <StripCell
                    order={3}
                    testId="not_completed"
                    label={t("reports.strip.notCompleted")}
                    hint={t("reports.strip.notCompleted.hint")}
                    value={<span className={notCompleted > 0 ? "text-rose-300" : undefined}><NumberTicker value={notCompleted} format={WHOLE} /></span>}
                    note={notCompletedNote ? <span dir={dir}>{notCompletedNote}</span> : null}
                />
                <StripCell
                    order={4}
                    testId="in_transit"
                    label={t("reports.strip.inTransit")}
                    hint={t("reports.strip.inTransit.hint")}
                    value={<NumberTicker value={funnel.inTransit} format={WHOLE} />}
                    note={<span dir={dir}>{t("reports.strip.inTransit.note")}</span>}
                />
                <StripCell
                    order={5}
                    testId="time_to_deliver"
                    label={t("reports.strip.timeToDeliver")}
                    hint={t("reports.strip.timeToDeliver.hint")}
                    value={hoursToDeliver === null ? "—" : duration(hoursToDeliver)}
                    change={hoursToDeliver === null ? null : changePct(hoursToDeliver, previousHoursToDeliver)}
                    lowerIsBetter
                />
            </div>
        </section>
    );
}
