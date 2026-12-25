"use client";

import { X } from "lucide-react";
import type { TrialReportFacts } from "@scheniders/shared/trial-report";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { HillStage } from "@/components/shared/hill-stage";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { trialClock } from "./trial-stops";

/**
 * The trial report of a shop with no order yet (Ali's vote, 24 Dec): what is
 * ready and who came to look, the trial's days, and the way to the first
 * order, never the bill. When the trial got three days by itself, it says so
 * and those days are gold.
 */
export function TrialWaitingCard({
    facts,
    firstOrderHref = null,
    onHide,
    className,
}: {
    facts: TrialReportFacts;
    /** Where this page helps bring the first order, when it does. */
    firstOrderHref?: string | null;
    onHide: (() => void) | null;
    className?: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const clock = facts.ended ? null : trialClock(facts);
    const extra = clock ? (facts.extra_days ?? 0) : 0;
    const ready = [
        { key: "visitors", count: facts.visitors },
        { key: "products", count: facts.products },
    ].filter((number) => number.count > 0);

    return (
        <section
            aria-labelledby="trial-waiting-title"
            data-testid="trial-waiting-card"
            className={cn(balooArabic.variable, balooDigits.variable, "relative overflow-hidden rounded-[32px]", className)}
        >
            <HillStage className="flex min-h-[350px] flex-col justify-between gap-8 p-8">
                <div className="flex flex-wrap items-start justify-between gap-x-12 gap-y-6 pe-12">
                    <div className="min-w-0">
                        <h2 id="trial-waiting-title" dir={dir} className={cn(FERMI_DISPLAY, "text-left text-3xl font-extrabold sm:text-[40px] leading-tight")}>
                            {extra > 0 ? t("value.extra.title", { count: extra }) : t("value.ready.title")}
                        </h2>
                        <p dir={dir} className="mt-1 text-left text-base font-medium text-white/85">
                            {t(extra > 0 ? "value.extra.body" : "value.ready.body")}
                        </p>
                    </div>
                    <dl className="flex flex-wrap gap-x-6 gap-y-4 sm:gap-x-10">
                        {ready.map(({ key, count }) => (
                            <div key={key} className="flex flex-col-reverse items-center" data-testid={`trial-waiting-${key}`}>
                                <dt dir={dir} className="text-base font-semibold">{t(`value.${key}`, { count })}</dt>
                                <dd className="text-[52px] font-extrabold sm:text-[72px] leading-[0.95] tabular-nums" style={{ fontFamily: "var(--font-fermi-digits), var(--font-geist-sans)" }}>
                                    {count.toLocaleString("en-US")}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-6">
                    {clock ? (
                        <ol className="flex flex-wrap gap-2" aria-label={t("value.extra.days")} data-testid="trial-waiting-days">
                            {Array.from({ length: clock.total }, (_, i) => i + 1).map((day) => {
                                const added = day > clock.total - extra;
                                const past = !added && day <= facts.days;
                                return (
                                    <li
                                        key={day}
                                        className={cn("grid h-11 w-11 place-items-center rounded-full text-lg font-bold tabular-nums", past && "bg-white/20 text-white", !past && !added && "ring-2 ring-inset ring-white/40")}
                                        style={added ? { background: HILL_TONES.red.mark, color: HILL_TONES.red.hill } : undefined}
                                    >
                                        {day}
                                    </li>
                                );
                            })}
                        </ol>
                    ) : <span />}
                    {firstOrderHref && (
                        <a href={firstOrderHref} className="inline-flex h-12 items-center rounded-full bg-[#E5243B] px-8 text-lg font-extrabold text-white hover:brightness-110">
                            <span dir={dir}>{t("value.firstOrder")}</span>
                        </a>
                    )}
                </div>
            </HillStage>
            {onHide && (
                <button
                    type="button"
                    onClick={onHide}
                    aria-label={t("trialReport.hideToday")}
                    title={t("trialReport.hideToday")}
                    className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full bg-black/15 text-white hover:bg-black/30"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            )}
        </section>
    );
}
