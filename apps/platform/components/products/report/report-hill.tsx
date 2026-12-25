"use client";

import { useMemo, useState } from "react";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { layoutHill, type HillPoint } from "@scheniders/ui/hill-layout";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { useLanguage } from "@/hooks/use-language";
import { shortDay } from "@/lib/offers/offer-dates";
import { aroundMarks, curvePoints, groupMarks, orderCount, type ProductReport, type ReportPeriod } from "@/lib/products/product-report";
import { cn, formatCount } from "@/lib/utils";
import { MarkCompare } from "./mark-compare";
import { useMarkFace } from "./use-mark-face";

const TONE = HILL_TONES.red;
/** A pin's width with the air beside it, in pixels. */
const PIN_ROOM = 44;

/**
 * The product's orders over the period as Fermi's hill, with a pin under it on
 * each day something changed. One change is open: what sales did in the two
 * weeks before it and the two weeks after.
 */
export function ReportHill({ report, period }: { report: ProductReport; period: ReportPeriod }) {
    const { t } = useLanguage();
    const face = useMarkFace();
    const [ref, { width }] = useElementSize<HTMLDivElement>();
    const points = useMemo(() => curvePoints(report.days, period), [report.days, period]);
    const hill = useMemo<HillPoint[]>(() => points.map((p) => ({ label: shortDay(p.from), value: p.orders })), [points]);

    // Pins stand under the hill's own points, so their ends come from its layout.
    const placed = width > 0 ? layoutHill(hill, width, 200).points : [];
    const left = placed[0]?.x ?? 0;
    const room = Math.max(1, (placed[placed.length - 1]?.x ?? 0) - left);
    const groups = groupMarks(report.marks, points, PIN_ROOM / room);
    const [picked, setPicked] = useState<string | null>(null);
    // First the latest change with enough days on both sides: one of yesterday has nothing to show yet.
    const compared = groups.findLast((g) => aroundMarks(report, g.marks) !== null);
    const open = groups.find((g) => g.marks.some((m) => m.at === picked)) ?? compared ?? groups[groups.length - 1];

    return (
        <section className="overflow-hidden rounded-[28px]" style={{ background: TONE.sky, color: TONE.ink }} data-testid="product-report-hill">
            <div className="flex items-end justify-between gap-6 px-8 pt-7">
                <div className="flex items-end gap-4">
                    <span className="text-[72px] font-bold leading-[0.8] tabular-nums [font-family:var(--font-fermi-digits),inherit]">{formatCount(orderCount(report.outcomes))}</span>
                    <span className="text-xl font-bold leading-snug" dir="auto">
                        {t(`productReport.orders.${period}`)}
                    </span>
                </div>
                <span className="text-sm font-semibold" dir="auto">
                    {t(`productReport.per.${period}`)}
                </span>
            </div>
            <HillChart points={hill} label={t(`productReport.per.${period}`)} className="h-[300px]" />
            <div style={{ background: TONE.hill }}>
                <div ref={ref} className="relative h-12">
                    {groups.map((g) => {
                        const { Icon } = face(g.marks[0]);
                        const on = g === open;
                        const words = g.marks.map((m) => face(m).text).join("، ");
                        return (
                            <button
                                key={g.marks[0].at}
                                type="button"
                                aria-pressed={on}
                                aria-label={words}
                                title={words}
                                onClick={() => setPicked(g.marks[0].at)}
                                className={cn(
                                    "absolute top-0 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full border-2 transition-colors",
                                    on ? "border-transparent text-[#1d1715]" : "border-white/70 text-white hover:border-white hover:bg-white/15",
                                )}
                                style={{ left: left + g.place * room, background: on ? TONE.mark : undefined }}
                                data-testid="product-report-mark"
                            >
                                <Icon className="h-4 w-4" aria-hidden="true" />
                                {g.marks.length > 1 && (
                                    <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[11px] font-bold tabular-nums text-[#1d1715]">{g.marks.length}</span>
                                )}
                            </button>
                        );
                    })}
                </div>
                {open ? (
                    <MarkCompare marks={open.marks} report={report} />
                ) : (
                    <p className="px-8 pb-7 pt-1 text-left text-sm font-semibold text-white/80" dir="auto">
                        {t("productReport.noMarks")}
                    </p>
                )}
            </div>
        </section>
    );
}
