"use client";

import { Copy, MoonStar } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import type { PrimeDayClose } from "@/lib/prime/day-close";
import { formatPrimeDay } from "@/lib/prime/when";
import { baghdadDayKey } from "@/lib/order-window";
import { cn, formatCount } from "@/lib/utils";

/** «إغلاق اليوم» (idea n8): the day with Prime in one glance, and one tap copies it as text. */
export function PrimeDayCloseCard({ day, readAt }: { day: PrimeDayClose; readAt: number }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const date = formatPrimeDay(baghdadDayKey(readAt), language);
    const facts = (["handed", "delivered", "back", "left"] as const).map((id) => ({ id, label: t(`prime.dayClose.${id}`), value: day[id] }));
    const cash = t("prime.dayClose.cash", { amount: formatCount(Math.round(day.cash)) });

    const copy = async () => {
        const text = [`${t("prime.dayClose.title")} · ${date}`, ...facts.map((f) => `${f.label}: ${f.value}`), cash].join("\n");
        try {
            await navigator.clipboard.writeText(text);
            toast.success(t("prime.dayClose.copied"));
        } catch {
            toast.error(t("prime.calls.copyFailed"));
        }
    };

    return (
        <section data-prime-day-close className="flex flex-col gap-4 rounded-[22px] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
            <div className="flex items-center justify-between gap-3">
                <h2 className="inline-flex min-w-0 items-center gap-2 font-bold text-foreground">
                    <MoonStar className="h-[18px] w-[18px] shrink-0 text-[#6B5BB5] dark:text-violet-300" aria-hidden="true" />
                    {t("prime.dayClose.title")}
                    <span dir={dir} className="truncate text-xs font-medium text-muted">{date}</span>
                </h2>
                <button
                    type="button"
                    onClick={() => void copy()}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 text-xs font-semibold text-foreground transition-colors hover:bg-black/[0.04] dark:hover:bg-white/10"
                >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("prime.dayClose.copy")}
                </button>
            </div>
            <dl className="grid grid-cols-4 gap-2">
                {facts.map((f) => (
                    <div key={f.id} data-day-fact={f.id} className="flex min-w-0 flex-col-reverse justify-end">
                        <dt className="truncate text-xs text-muted">{f.label}</dt>
                        <dd className={cn("text-[22px] font-bold leading-tight tabular-nums", f.id === "left" && f.value > 0 ? "text-[#8F1D13] dark:text-rose-300" : "text-foreground")}>{f.value}</dd>
                    </div>
                ))}
            </dl>
            <p dir={dir} className="border-t border-[#F0EDE7] pt-3 text-left text-[13px] font-semibold text-foreground dark:border-white/10">
                {cash}
            </p>
        </section>
    );
}
