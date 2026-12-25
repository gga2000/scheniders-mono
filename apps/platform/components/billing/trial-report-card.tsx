"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import {
    expectedCostText,
    expectedMonthlyCost,
    trialCaught,
    trialReportLines,
    trialReportPeriod,
    type TrialReportFacts,
} from "@scheniders/shared/trial-report";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { FinancialValue } from "@/components/ui/financial-value";
import { BILLING_PAY_PATH } from "@/lib/billing/lock-routes";
import { TrialStops } from "./trial-stops";

/** What the card offers about paying: the way to it, that the wallet covers it already, or nothing. */
export type TrialReportPay = "go" | "covered" | null;

/** A day's name for its point on the hill: «الخميس». */
function weekday(day: string, language: "ar" | "en"): string {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(language === "en" ? "en-US" : "ar-IQ-u-nu-latn", { weekday: language === "en" ? "short" : "long", timeZone: "UTC" });
}

/**
 * The trial report as the merchant reads it (Ali's vote, 24 Dec): first what
 * the shop got, its orders day by day, the customers who are now its own and
 * how often Fermi looked out for it, then the price, last and in one line.
 * The money lines and the parts of the cost wait behind «التفاصيل», in the
 * words the team sends on WhatsApp. A number that is 0 is not shown. For a
 * shop that had orders; without one it is TrialWaitingCard.
 */
export function TrialReportCard({
    facts,
    pay,
    stops = false,
    onHide,
    className,
}: {
    facts: TrialReportFacts;
    pay: TrialReportPay;
    /** While the trial runs, on Home: the details say what stops on Start, with the plans. */
    stops?: boolean;
    /** Null where the card stays: beside the lock. */
    onHide: (() => void) | null;
    className?: string;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const lang = language === "en" ? "en" : "ar";
    const [open, setOpen] = useState(false);
    const cost = expectedMonthlyCost(facts);
    const costText = cost && expectedCostText(cost, lang);
    const lines = trialReportLines(facts, lang).filter((line) => line.key !== "orders");
    const got = [
        { key: "orders", count: facts.orders },
        { key: "customers", count: facts.customers },
        { key: "caught", count: trialCaught(facts) },
    ].filter((number) => number.count > 0);
    const best = facts.by_day.reduce((top, day, i) => (day.orders > facts.by_day[top].orders ? i : top), 0);
    const quiet = "inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground";

    return (
        <section
            aria-labelledby="trial-report-title"
            data-testid="trial-report-card"
            className={cn(balooArabic.variable, balooDigits.variable, "@container flex flex-col overflow-hidden rounded-[32px] border border-(--card-border) bg-(--card-bg) shadow-sm", className)}
        >
            <div className="flex flex-1 flex-col text-white" style={{ background: HILL_TONES.red.sky }}>
                <div className="flex flex-wrap items-start justify-between gap-x-12 gap-y-6 px-8 pt-8">
                    <div className="min-w-0">
                        <h2 id="trial-report-title" dir={dir} className={cn(FERMI_DISPLAY, "text-left text-3xl font-extrabold sm:text-[40px] leading-tight")}>
                            {t(facts.days <= 7 ? "value.title.week" : "value.title.trial")}
                        </h2>
                        <p dir={dir} className="mt-1 text-left text-base font-medium text-white/80">
                            {trialReportPeriod(facts, lang)}
                        </p>
                    </div>
                    <dl className="flex flex-wrap gap-x-6 gap-y-4 sm:gap-x-10">
                        {got.map(({ key, count }) => (
                            <div key={key} className="flex flex-col-reverse items-center" data-testid={`trial-report-${key}`}>
                                <dt dir={dir} className="text-base font-semibold">{t(`value.${key}`, { count })}</dt>
                                <dd className="text-[52px] font-extrabold sm:text-[72px] leading-[0.95] tabular-nums" style={{ fontFamily: "var(--font-fermi-digits), var(--font-geist-sans)" }}>
                                    {count.toLocaleString("en-US")}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>
                <HillChart
                    className="min-h-60 flex-1"
                    label={t("value.byDay")}
                    points={facts.by_day.map((day) => ({ label: weekday(day.day, lang), value: day.orders }))}
                    highlight={best}
                />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-8 py-5">
                {pay && costText ? (
                    <p dir={dir} className="text-left text-lg text-foreground" data-testid="trial-report-price">
                        {pay === "covered" ? t("value.covered") : (
                            <>
                                {t("value.price")} <strong className="font-bold">{costText.amount}</strong>
                            </>
                        )}
                    </p>
                ) : <span />}
                <div className="flex flex-wrap items-center gap-2">
                    {onHide && (
                        <button type="button" onClick={onHide} className={quiet}>
                            <span dir={dir}>{t("trialReport.hideToday")}</span>
                        </button>
                    )}
                    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={quiet}>
                        <span dir={dir}>{t("value.details")}</span>
                        <ChevronDown className={cn("h-4 w-4", open && "rotate-180")} aria-hidden="true" />
                    </button>
                    {pay === "go" && (
                        <Link href={BILLING_PAY_PATH} className="inline-flex h-12 items-center rounded-full bg-[#E5243B] px-9 text-lg font-extrabold text-white hover:brightness-110">
                            <span dir={dir}>{t("value.continue")}</span>
                        </Link>
                    )}
                </div>
            </div>

            {open && (
                <div className="grid gap-x-10 gap-y-5 border-t border-(--card-border) px-8 py-6 @4xl:grid-cols-2" data-testid="trial-report-details">
                    <div className="min-w-0">
                        <dl className="divide-y divide-(--card-border)">
                            {lines.map((line) => (
                                <div key={line.key} className="flex items-baseline justify-between gap-4 py-2.5" data-testid={`trial-report-${line.key}`}>
                                    <dt dir={dir} className="text-left text-sm text-foreground">
                                        {line.label}
                                        {line.note && <span className="mt-0.5 block text-xs text-muted-foreground"><bdi>{line.note}</bdi></span>}
                                    </dt>
                                    <dd className="shrink-0 text-sm font-bold tabular-nums text-foreground">
                                        {line.amountIqd === undefined ? line.value : <FinancialValue amount={line.amountIqd} />}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        {costText && (
                            <div className="mt-3 rounded-2xl bg-muted/40 px-4 py-3" data-testid="trial-report-cost">
                                <p dir={dir} className="text-left text-sm text-foreground">
                                    {costText.label}: <strong className="font-bold">{costText.amount}</strong>
                                </p>
                                <p dir={dir} className="mt-0.5 text-left text-sm text-muted-foreground">{costText.parts}</p>
                            </div>
                        )}
                    </div>
                    {stops && <TrialStops facts={facts} />}
                </div>
            )}
        </section>
    );
}
