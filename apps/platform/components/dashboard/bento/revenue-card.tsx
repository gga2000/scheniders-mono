"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useTrendFacts } from "@/hooks/use-dashboard-order-facts";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { WidgetLoadError, WidgetPending } from "@/components/dashboard/widget-query-state";
import {
    BENTO_FACT_DAYS,
    revenueCardFigures,
    revenueWindowShown,
    type RevenueMeasure,
    type RevenueWindow,
    type RevenueWindowPick,
} from "@/lib/analytics/dashboard-bento";
import type { DateRangeKey } from "@/lib/analytics/dashboard-calculations";
import { cn, formatIQD } from "@/lib/utils";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { BentoCard } from "./bento-card";
import { Delta } from "./delta";
import { Segmented } from "./segmented";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { formatIqdCompact } from "@scheniders/shared";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { MOTION } from "@scheniders/ui/motion";
import { RollingNumber } from "@scheniders/ui/rolling-number";

const WINDOWS: RevenueWindow[] = [7, 14, 30];
/** The hill's sky fills the card, so everything on it takes the hill's inks: words, switches, arrows. */
const ON_RED = {
    background: HILL_TONES.red.sky,
    borderColor: "transparent",
    color: HILL_TONES.red.ink,
    "--foreground": HILL_TONES.red.ink,
    "--foreground-muted": "rgb(255 255 255 / 0.84)",
    "--card-bg": "rgb(29 23 21 / 0.24)",
    "--card-border": "transparent",
    "--background-soft": "rgb(29 23 21 / 0.24)",
    "--bento-thumb": HILL_TONES.red.hill,
    "--bento-up": HILL_TONES.red.ink,
    "--bento-down": HILL_TONES.red.mark,
} as CSSProperties;
const whole = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Revenue (or orders) over the last 7/14/30 Baghdad days, with the window before
 * it as the comparison. Replaces the old Order Trends chart.
 *
 * VIS-D1 still holds: one measure at a time on its own scale. Revenue is offered
 * only while money is revealed; otherwise the card shows orders, which every role
 * may see. Revenue is realized revenue (COR-D1), dated by delivery.
 */
export function RevenueCard({ range, pick, onPick }: { range: DateRangeKey; pick: RevenueWindowPick; onPick: (pick: RevenueWindowPick) => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { revealed, canReveal } = useFinancialVisibility();
    const facts = useTrendFacts(BENTO_FACT_DAYS);
    // Opens on the header's period (7 days for today and 7 days, 30 for 30 days and all);
    // a window picked here holds until the header's period changes. The page keeps the
    // pick, so it survives a tab switch that unmounts the card (round 16 critic).
    // Start sees the last 7 days (analytics.history); 14 and 30 carry the lock.
    const history = usePlanFeature("analytics.history");
    const showUpgrade = useUpgradeStore((s) => s.show);
    const days = history.allowed ? revenueWindowShown(range, pick) : 7;
    const setDays = (next: RevenueWindow) => onPick({ range, days: next });
    const [picked, setPicked] = useState<RevenueMeasure>("revenue");
    // The day under the mouse on the hill: the big number says that day's.
    const [pointed, setPointed] = useState<number | null>(null);
    const moneyOn = revealed && canReveal;
    const measure: RevenueMeasure = moneyOn ? picked : "orders";
    const locale = language === "ar" ? "ar" : "en";

    const fig = useMemo(
        () => (facts.data ? revenueCardFigures(facts.data, days, measure, locale) : null),
        [facts.data, days, measure, locale],
    );

    const looked = pointed === null ? undefined : fig?.series[pointed];

    // A read that failed is said on a plain card, in the words and colours of the other cards.
    const failed = facts.isError && !facts.data;
    const points = fig?.series.map((p) => ({ label: p.label, value: p.value, text: measure === "revenue" ? formatIqdCompact(p.value) : whole(p.value) })) ?? [];
    const top = Math.max(0, ...points.map((p) => p.value));
    const best = top > 0 ? points.findIndex((p) => p.value === top) : undefined;

    return (
        <BentoCard label={t("dashboard.bento.revenue")} style={failed ? undefined : ON_RED} className={cn(balooArabic.variable, balooDigits.variable, "flex flex-col")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="m-0 text-[13px] font-medium tracking-[-0.01em] text-[var(--foreground-muted)]">
                    {measure === "revenue" ? t("dashboard.bento.revenue") : t("dashboard.bento.orders")}
                </h3>
                <div className="flex items-center gap-2">
                    {moneyOn && (
                        <Segmented
                            label={t("dashboard.bento.measure")}
                            value={picked}
                            onChange={setPicked}
                            items={[
                                { value: "revenue", label: t("dashboard.bento.revenue") },
                                { value: "orders", label: t("dashboard.bento.orders") },
                            ]}
                        />
                    )}
                    <Segmented
                        label={t("dashboard.bento.window")}
                        value={days}
                        onChange={setDays}
                        onLocked={() => showUpgrade("analytics.history")}
                        items={WINDOWS.map((d) => {
                            const locked = d > 7 && !history.allowed;
                            return {
                                value: d,
                                label: t("dashboard.bento.days", { count: d }),
                                locked,
                                mark: locked ? <PlanTabLock feature="analytics.history" className="size-3.5" /> : undefined,
                            };
                        })}
                    />
                </div>
            </div>

            {failed ? (
                <WidgetLoadError onRetry={() => void facts.refetch()} className="mt-4 min-h-[260px]" />
            ) : !fig ? (
                <WidgetPending className="mt-4 min-h-[260px]" />
            ) : (
                <>
                    <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2.5 font-(family-name:--font-fermi-digits) text-[56px] font-bold leading-none tabular-nums">
                        {/* The unit in the page's language, laid out its way: the number first in Arabic too. */}
                        <span dir={dir} className="inline-flex items-baseline gap-x-2.5">
                            <RollingNumber from={0} value={looked?.value ?? fig.total} format={whole} duration={looked ? MOTION.spread : MOTION.roll} />
                            {measure === "revenue" && <span className="font-sans text-[13px] font-normal tracking-normal text-[var(--foreground-muted)]">{t("common.iqd")}</span>}
                        </span>
                        <Delta pct={fig.deltaPct} className={cn("self-center text-sm", looked && "invisible")} />
                    </div>
                    <p className="mt-2 text-[13px] tracking-[-0.01em] text-[var(--foreground-muted)]">
                        {/* In orders mode the line opens with its number; isolated, it reads from the right. */}
                        {looked ? (
                            <bdi data-testid="looked-day" className="font-semibold" style={{ color: HILL_TONES.red.mark }}>{looked.day}</bdi>
                        ) : (
                        <bdi>
                        {measure === "revenue" ? (
                            <>
                                {t("dashboard.bento.avgOrder")}{" "}
                                <span className="font-medium text-foreground/80">
                                    {fig.realizedOrders > 0 ? formatIQD(fig.total / fig.realizedOrders) : "—"}
                                </span>
                                {" · "}{t("dashboard.bento.realizedNote")}
                            </>
                        ) : (
                            <>
                                {/* One phrase, so the noun agrees with its number: «طلب واحد يومياً», «12 طلباً يومياً». */}
                                {/* A few orders over the period round to 0 a day: say under one, not none. */}
                                <span className="font-medium text-foreground/80">
                                    {fig.total > 0 && Math.round(fig.total / days) === 0
                                        ? t("dashboard.bento.perDayUnderOne")
                                        : t("dashboard.bento.perDay", { count: Math.round(fig.total / days) })}
                                </span>
                            </>
                        )}
                        {fig.deltaPct !== null && <>{" · "}{t("dashboard.bento.vsPrevious", { count: days })}</>}
                        </bdi>
                        )}
                    </p>
                    {/* The hill runs to the card's edges and closes its bottom. */}
                    <div className="-mx-6 -mb-6 mt-1 min-h-[260px] flex-1">
                        <HillChart
                            points={points}
                            label={`${measure === "revenue" ? t("dashboard.bento.revenue") : t("dashboard.bento.orders")}, ${t("dashboard.bento.lastDays", { count: days })}`}
                            highlight={best}
                            onPoint={setPointed}
                        />
                    </div>
                </>
            )}
        </BentoCard>
    );
}
