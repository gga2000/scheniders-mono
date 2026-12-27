"use client";

import { useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeReturns } from "@/hooks/use-prime-returns";
import { cn, formatCount } from "@/lib/utils";
import { PrimeReasonBars } from "./prime-reason-bars";
import { PrimeRepeatReturners } from "./prime-repeat-returners";
import { PrimeReturnsAreas } from "./prime-returns-areas";
import { PrimeReturnsMap } from "./prime-returns-map";
import { PrimeReturnsMonths } from "./prime-returns-months";
import { PrimeReturnsProducts } from "./prime-returns-products";

const card = "min-w-0 rounded-[22px] bg-[var(--card-bg)] p-[22px] shadow-[var(--card-shadow)]";
const REASONS_SHOWN = 6;

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

/** One small fact under the big rate. */
function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
    const dir = useTextDir();
    return (
        <div className="flex items-baseline justify-between gap-3 border-t border-[#F0EDE7] py-2.5 dark:border-white/10">
            <span dir={dir} className="min-w-0 text-left text-[13px] text-muted">
                {label}
                {hint && <span className="block text-xs opacity-80">{hint}</span>}
            </span>
            <b className="shrink-0 text-base tabular-nums text-foreground">{value}</b>
        </div>
    );
}

/**
 * The Returns tab in the work desk's look (delivery page ideas n2, n3, n10):
 * how much arrives and why the rest comes back, the map of Iraq coloured by
 * it, the governorates beside the map, then the products and the months.
 */
export function PrimeReturnsDesk() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { summary, isPending, isError } = usePrimeReturns(true);
    const [area, setArea] = useState<string | null>(null);

    if (isPending) return <div className="h-[480px] animate-pulse rounded-[22px] bg-[var(--card-bg)]" aria-busy="true" />;
    if (isError || !summary) return <p dir={dir} className={cn(card, "text-left text-sm text-muted")}>{t("prime.page.loadFailed")}</p>;
    if (summary.rate === null) return <p dir={dir} className={cn(card, "text-center text-sm text-muted")}>{t("prime.returns.empty")}</p>;

    const delivered = oneDecimal(100 - summary.rate);
    const change = summary.previousRate === null ? null : oneDecimal(summary.previousRate - summary.rate);
    return (
        <div data-prime-returns-desk className="flex flex-col gap-[18px]">
            <div className="grid grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,330px)] items-stretch gap-[18px] max-xl:grid-cols-2 max-md:grid-cols-1">
                <section className={cn(card, "flex flex-col")}>
                    <h2 dir={dir} className="text-left text-[13px] font-medium text-muted">
                        {t("prime.desk.delivered")}
                    </h2>
                    <b className="mt-1 text-[44px] font-bold leading-none tracking-tight tabular-nums text-foreground">{delivered}%</b>
                    {change !== null && change !== 0 && (
                        <span
                            dir={dir}
                            className={cn("mt-2.5 inline-flex items-center gap-1.5 self-start text-[13px] font-semibold", change > 0 ? "text-[#165C39] dark:text-emerald-300" : "text-[#8F1D13] dark:text-rose-300")}
                        >
                            {change > 0 ? <TrendingUp className="h-4 w-4" aria-hidden="true" /> : <TrendingDown className="h-4 w-4" aria-hidden="true" />}
                            {t(change > 0 ? "prime.desk.better" : "prime.desk.worse", { n: Math.abs(change) })}
                        </span>
                    )}
                    <div className="mt-4">
                        <Fact label={t("prime.returns.returned")} value={formatCount(summary.returned)} hint={t("prime.returns.ofFinished", { count: summary.finished })} />
                        {summary.hoursToDeliver !== null && <Fact label={t("prime.returns.hours")} value={formatCount(Math.round(summary.hoursToDeliver))} />}
                        <Fact label={t("prime.returns.saved")} value={formatCount(summary.savedByResend)} />
                    </div>
                    {summary.reasons.length > 0 && (
                        <>
                            <h3 dir={dir} className="mb-3 mt-4 text-left text-[15px] font-bold text-foreground">
                                {t("prime.returns.title")}
                            </h3>
                            <PrimeReasonBars reasons={summary.reasons} limit={REASONS_SHOWN} />
                        </>
                    )}
                </section>
                <section className={cn(card, "flex flex-col gap-3 max-xl:order-last max-xl:col-span-2 max-md:col-span-1")} aria-label={t("prime.returns.areas")}>
                    <PrimeReturnsMap areas={summary.areas} selected={area} onSelect={setArea} />
                </section>
                <section className={cn(card, "flex flex-col gap-3")}>
                    <PrimeReturnsAreas areas={summary.areas} selected={area} onSelect={setArea} />
                </section>
            </div>
            <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-stretch gap-[18px] max-md:grid-cols-1">
                <section className={card}>
                    <PrimeReturnsProducts storeRate={summary.rate} />
                </section>
                <section className={card}>
                    <PrimeReturnsMonths />
                </section>
            </div>
            <PrimeRepeatReturners />
        </div>
    );
}
