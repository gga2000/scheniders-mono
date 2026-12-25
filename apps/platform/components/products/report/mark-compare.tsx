"use client";

import { ArrowRight } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { shortDay } from "@/lib/offers/offer-dates";
import { aroundMarks, COMPARE_DAYS, otherChangeNear, reportDay, type ProductReport, type ReportMark } from "@/lib/products/product-report";
import { useMarkFace } from "./use-mark-face";

const rate = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 1 : 0 });

/** One change (or a few of the same days): what it was, and orders a day in the two weeks on each side of it. */
export function MarkCompare({ marks, report }: { marks: readonly ReportMark[]; report: ProductReport }) {
    const { t } = useLanguage();
    const face = useMarkFace();
    const from = reportDay(marks[0].at);
    const to = reportDay(marks[marks.length - 1].at);
    const around = aroundMarks(report, marks);
    const change = around && around.before > 0 ? Math.round(((around.after - around.before) / around.before) * 100) : null;
    const notes = around
        ? [around.few && t("productReport.fewOrders"), otherChangeNear(report.marks, from, to) && t("productReport.otherNear")].filter((n): n is string => !!n)
        : [];

    return (
        <div className="grid items-center gap-x-10 gap-y-5 border-t border-white/15 px-8 py-6 text-white lg:grid-cols-[minmax(0,1fr)_auto]" data-testid="product-report-compare">
            <div className="flex min-w-0 flex-col gap-2">
                {marks.map((m) => {
                    const { Icon, text } = face(m);
                    return (
                        <p key={`${m.kind}${m.at}`} className="flex min-w-0 items-center gap-2.5 text-lg font-bold">
                            <Icon className="h-4 w-4 shrink-0 text-[#ffd29a]" aria-hidden="true" />
                            <span className="truncate" dir="auto">
                                {text}
                            </span>
                            <span className="shrink-0 text-sm font-semibold tabular-nums text-white/70">{shortDay(reportDay(m.at))}</span>
                        </p>
                    );
                })}
                {!around && (
                    <p className="text-left text-sm text-white/80" dir="auto">
                        {t("productReport.tooSoon")}
                    </p>
                )}
                {notes.map((note) => (
                    <p key={note} className="text-left text-sm text-white/80" dir="auto">
                        {note}
                    </p>
                ))}
            </div>
            {around && (
                <div className="flex items-center gap-6">
                    <Side label={around.beforeDays === COMPARE_DAYS ? t("productReport.before") : t("productReport.beforeDays", { count: around.beforeDays })} value={rate(around.before)} unit={t("productReport.aDay")} />
                    <ArrowRight className="h-6 w-6 shrink-0 text-white/60" aria-hidden="true" />
                    <Side label={around.afterDays === COMPARE_DAYS ? t("productReport.after") : t("productReport.afterDays", { count: around.afterDays })} value={rate(around.after)} unit={t("productReport.aDay")} strong />
                    {change !== null && (
                        <span className="rounded-full bg-white/12 px-4 py-2 text-sm font-bold" dir="auto" data-testid="product-report-change">
                            {change === 0 ? t("productReport.same") : t(change > 0 ? "productReport.up" : "productReport.down", { pct: Math.abs(change) })}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}

function Side({ label, value, unit, strong = false }: { label: string; value: string; unit: string; strong?: boolean }) {
    return (
        <div className="flex flex-col gap-1">
            <span className="text-left text-sm font-semibold text-white/80" dir="auto">
                {label}
            </span>
            <span className="flex items-baseline gap-2">
                <span className={`text-[40px] font-bold leading-none tabular-nums [font-family:var(--font-fermi-digits),inherit] ${strong ? "text-[#ffd29a]" : "text-white"}`}>{value}</span>
                <span className="text-sm font-semibold text-white/70">{unit}</span>
            </span>
        </div>
    );
}
