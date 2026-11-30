"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { Money, formatWhole } from "@/components/finances/summary/money";
import { formatDayNumbers } from "@/lib/orders/date-presets";
import type { DailyAdsPoint } from "@/lib/ads-report";
import { CARD, CARD_TITLE, SPEND_COLOR } from "./ads-ui";

interface AdsDayChartProps {
    points: readonly DailyAdsPoint[];
    /** The last day with spend when the ads have stopped: a marker goes after it. */
    stoppedAfter: string | null;
    today: string;
}

const W = 720;
const SPEND_H = 112;
const ORDERS_H = 64;
const TOP = 6;
const BAR_MAX = 18;
const RADIUS = 4;

/** A bar with its two top corners rounded, standing on the baseline. */
function barPath(x: number, w: number, base: number, h: number): string {
    const r = Math.min(RADIUS, w / 2, h);
    return `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + w - r}Q${x + w},${base - h} ${x + w},${base - h + r}V${base}Z`;
}

/**
 * «يوم بيوم»: spend and new orders for every day of the range, as two small
 * charts on one time line (never one chart with two scales). Hovering a day
 * shows its spend, new and delivered orders; a dashed line marks where the ads
 * stopped.
 */
export function AdsDayChart({ points, stoppedAfter, today }: AdsDayChartProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [hover, setHover] = useState<number | null>(null);
    const n = points.length;
    if (n === 0) return null;

    const slot = W / n;
    const bar = Math.max(2, Math.min(BAR_MAX, slot * 0.62));
    const maxSpend = Math.max(...points.map((p) => p.spendIqd), 1);
    const maxOrders = Math.max(...points.map((p) => p.orders), 1);
    const cx = (i: number) => i * slot + slot / 2;
    const spendBase = TOP + SPEND_H;
    const orderY = (v: number) => TOP + ORDERS_H - (v / maxOrders) * (ORDERS_H - 4);
    const line = points.map((p, i) => `${cx(i).toFixed(1)},${orderY(p.orders).toFixed(1)}`).join(" ");
    const stopIndex = stoppedAfter ? points.findIndex((p) => p.date === stoppedAfter) : -1;
    const stopX = stopIndex >= 0 && stopIndex < n - 1 ? (stopIndex + 1) * slot : null;
    const ticks = n <= 1 ? [0] : [...new Set([0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round((3 * (n - 1)) / 4), n - 1])];
    const day = (date: string) => formatDayNumbers([date, date], today);
    const at = hover === null ? null : points[hover];
    const pctX = (x: number) => `${(x / W) * 100}%`;

    const crosshair = (h: number) =>
        hover === null ? null : <line x1={cx(hover)} x2={cx(hover)} y1={0} y2={h} stroke="currentColor" strokeOpacity={0.25} strokeWidth={1} />;
    const stopLine = (h: number) =>
        stopX === null ? null : <line x1={stopX} x2={stopX} y1={0} y2={h} stroke="#b45309" strokeDasharray="4 4" strokeWidth={1.2} />;

    return (
        <section className={cn(CARD, "p-6")} data-testid="ads-day-chart">
            <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.chart.title")}</h2>

            <div className="relative mt-4" onMouseLeave={() => setHover(null)}>
                {stopX !== null && (
                    <span
                        className="absolute top-0 z-10 ms-2 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"
                        style={{ left: pctX(stopX) }}
                        dir={dir}
                    >
                        {t("adsPage.chart.stopped")}
                    </span>
                )}

                <div className="flex items-center justify-between pt-7 text-[12px] text-muted">
                    <span className="flex items-center gap-1.5" dir={dir}>
                        <span className="size-2.5 rounded-[3px]" style={{ background: SPEND_COLOR }} aria-hidden="true" />
                        {t("adsPage.chart.spend")}
                    </span>
                    <Money value={maxSpend} className="text-[11.5px]" />
                </div>
                <svg viewBox={`0 0 ${W} ${spendBase + 1}`} className="mt-1 block h-auto w-full text-foreground" aria-hidden="true">
                    <line x1={0} x2={W} y1={TOP} y2={TOP} stroke="currentColor" strokeOpacity={0.08} strokeDasharray="3 4" />
                    <line x1={0} x2={W} y1={TOP + SPEND_H / 2} y2={TOP + SPEND_H / 2} stroke="currentColor" strokeOpacity={0.08} strokeDasharray="3 4" />
                    <line x1={0} x2={W} y1={spendBase} y2={spendBase} stroke="currentColor" strokeOpacity={0.15} />
                    {points.map((p, i) => {
                        const x = cx(i) - bar / 2;
                        if (p.spendIqd <= 0) return <rect key={p.date} x={x} y={spendBase - 3} width={bar} height={3} rx={1.5} fill="currentColor" fillOpacity={0.15} />;
                        const h = Math.max(3, (p.spendIqd / maxSpend) * SPEND_H);
                        return <path key={p.date} d={barPath(x, bar, spendBase, h)} fill={SPEND_COLOR} fillOpacity={hover === null || hover === i ? 1 : 0.55} />;
                    })}
                    {stopLine(spendBase)}
                    {crosshair(spendBase)}
                </svg>

                <div className="mt-4 flex items-center justify-between text-[12px] text-muted">
                    <span className="flex items-center gap-1.5" dir={dir}>
                        <span className="h-0.5 w-3.5 rounded bg-foreground" aria-hidden="true" />
                        {t("adsPage.chart.orders")}
                    </span>
                    <span className="tabular-nums">{formatWhole(maxOrders)}</span>
                </div>
                <svg viewBox={`0 0 ${W} ${TOP + ORDERS_H + 1}`} className="mt-1 block h-auto w-full text-foreground" aria-hidden="true">
                    <line x1={0} x2={W} y1={TOP + ORDERS_H} y2={TOP + ORDERS_H} stroke="currentColor" strokeOpacity={0.15} />
                    <polyline points={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    {stopLine(TOP + ORDERS_H)}
                    {crosshair(TOP + ORDERS_H)}
                    {at && hover !== null && <circle cx={cx(hover)} cy={orderY(at.orders)} r={4.5} fill="currentColor" stroke="var(--card-bg)" strokeWidth={2} />}
                </svg>

                <div className="relative mt-2 h-4 text-[11px] tabular-nums text-muted" aria-hidden="true">
                    {ticks.map((i) => (
                        <span
                            key={i}
                            className={cn("absolute", i === 0 ? "" : i === n - 1 ? "-translate-x-full" : "-translate-x-1/2")}
                            style={{ left: i === 0 ? 0 : i === n - 1 ? "100%" : pctX(cx(i)) }}
                        >
                            {day(points[i].date)}
                        </span>
                    ))}
                </div>

                {/* One hit column per day, wider than its bar. */}
                <div className="absolute inset-x-0 bottom-6 top-7 flex" aria-hidden="true">
                    {points.map((p, i) => (
                        <div key={p.date} className="h-full flex-1" onMouseEnter={() => setHover(i)} />
                    ))}
                </div>

                {at && hover !== null && (
                    <div
                        className="pointer-events-none absolute top-8 z-20 min-w-[168px] rounded-xl bg-stone-900 px-3.5 py-2.5 text-[12.5px] text-stone-50 shadow-xl dark:bg-stone-50 dark:text-stone-900"
                        style={{ left: pctX(cx(hover)), transform: `translateX(${hover < n / 2 ? "12px" : "calc(-100% - 12px)"})` }}
                    >
                        <div className="mb-1.5 font-semibold tabular-nums">{day(at.date)}</div>
                        <Row label={t("adsPage.chart.spend")} swatch={SPEND_COLOR}><Money value={at.spendIqd} /></Row>
                        <Row label={t("adsPage.chart.orders")}>{formatWhole(at.orders)}</Row>
                        <Row label={t("adsPage.chart.delivered")}>{formatWhole(at.delivered)}</Row>
                    </div>
                )}
            </div>

            <table className="sr-only">
                <caption>{t("adsPage.chart.aria")}</caption>
                <thead>
                    <tr>
                        <th scope="col">{t("adsPage.chart.day")}</th>
                        <th scope="col">{t("adsPage.chart.spend")}</th>
                        <th scope="col">{t("adsPage.chart.orders")}</th>
                        <th scope="col">{t("adsPage.chart.delivered")}</th>
                    </tr>
                </thead>
                <tbody>
                    {points.map((p) => (
                        <tr key={p.date}>
                            <th scope="row">{day(p.date)}</th>
                            <td>{formatWhole(p.spendIqd)}</td>
                            <td>{p.orders}</td>
                            <td>{p.delivered}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </section>
    );
}

function Row({ label, swatch, children }: { label: string; swatch?: string; children: ReactNode }) {
    const dir = useTextDir();
    return (
        <div className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 opacity-75" dir={dir}>
                {swatch && <span className="size-2 rounded-[2px]" style={{ background: swatch }} />}
                {label}
            </span>
            <span className="font-semibold tabular-nums">{children}</span>
        </div>
    );
}
