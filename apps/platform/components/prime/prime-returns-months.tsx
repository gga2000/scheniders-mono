"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeMonthRates } from "@/hooks/use-prime-returns";
import { cn, formatCount } from "@/lib/utils";

/** «ستة أشهر» (idea n10): the share delivered each month, full height being every parcel; a month without parcels keeps its empty place. */
export function PrimeReturnsMonths() {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { months, isPending, isError } = usePrimeMonthRates();
    const nameOf = (key: string) => {
        const [year, month] = key.split("-").map(Number);
        return new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString(language === "ar" ? "ar-IQ-u-nu-latn" : "en-US", { month: "short", timeZone: "UTC" });
    };
    return (
        <div data-prime-months className="flex h-full flex-col gap-4">
            <h2 dir={dir} className="text-left text-[15px] font-bold text-foreground">
                {t("prime.months.title")}
            </h2>
            {isPending ? (
                <div className="h-56 animate-pulse rounded-2xl bg-black/[0.03] dark:bg-white/5" aria-busy="true" />
            ) : isError ? (
                <p dir={dir} className="py-6 text-left text-sm text-muted">
                    {t("prime.page.loadFailed")}
                </p>
            ) : (
                <ol className="grid min-h-[220px] flex-1 grid-cols-6 gap-3">
                    {months.map((m, i) => {
                        const total = m.delivered + m.returned;
                        return (
                            <li key={m.month} data-month={m.month} className="flex min-w-0 flex-col items-center gap-2" title={total > 0 ? t("prime.months.hint", { delivered: formatCount(m.delivered), returned: formatCount(m.returned) }) : undefined}>
                                <b className={cn("text-sm tabular-nums", m.deliveredRate === null ? "text-[#C9C4BC] dark:text-white/30" : "text-foreground")}>{m.deliveredRate === null ? "—" : `${Math.round(m.deliveredRate)}%`}</b>
                                <span aria-hidden="true" className={cn("flex w-full flex-1 max-w-[56px] items-end overflow-hidden rounded-xl", total > 0 ? "bg-[#F6DDD9] dark:bg-rose-400/20" : "bg-[#F5F3EF] dark:bg-white/[0.05]")}>
                                    {m.deliveredRate !== null && <span className={cn("block w-full", i === months.length - 1 ? "bg-[#2F7D56]" : "bg-[#A5D0B6] dark:bg-[#6FAE8B]")} style={{ height: `${m.deliveredRate}%` }} />}
                                </span>
                                <span className="w-full truncate text-center text-xs text-muted max-md:whitespace-normal max-md:leading-tight">{nameOf(m.month)}</span>
                            </li>
                        );
                    })}
                </ol>
            )}
            <p className="flex items-center justify-center gap-4 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                    <i aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#2F7D56]" />
                    {t("prime.months.delivered")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <i aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#F6DDD9] dark:bg-rose-400/40" />
                    {t("prime.months.returned")}
                </span>
            </p>
        </div>
    );
}
