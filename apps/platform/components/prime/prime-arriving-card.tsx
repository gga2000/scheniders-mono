"use client";

import { ChevronRight, Truck } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardData } from "@/hooks/use-prime-board";
import { formatCount } from "@/lib/utils";

/** Cities named before «وغيرها». */
const CITIES_SHOWN = 3;

/** «يوصل اليوم»: the parcels out with Prime's drivers right now, their cash, and where they are going (idea c3). */
export function PrimeArrivingCard({ data, onOpen }: { data: PrimeBoardData; onOpen: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const ids = data.board.lists.arriving_today;
    if (ids.length === 0) return null;
    const cities = new Map<string, number>();
    for (const id of ids) {
        const city = data.orders.get(id)?.city;
        if (city) cities.set(city, (cities.get(city) ?? 0) + 1);
    }
    const top = [...cities].sort((a, b) => b[1] - a[1]);
    return (
        <button
            type="button"
            data-prime-arriving={ids.length}
            onClick={onOpen}
            className="group flex flex-col gap-3 rounded-[22px] bg-[var(--card-bg)] p-5 text-left shadow-[var(--card-shadow)] transition-shadow hover:shadow-[var(--card-shadow-hover)]"
        >
            <span className="flex w-full items-center justify-between gap-3">
                <b className="inline-flex items-center gap-2 text-base text-foreground">
                    <Truck className="h-[18px] w-[18px] text-[#315EA8] dark:text-sky-300" aria-hidden="true" />
                    {t("prime.arriving.title")}
                </b>
                <ChevronRight className="rtl:-scale-x-100 h-4 w-4 text-[#A8A29E] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
            <span className="flex w-full items-baseline justify-between gap-3">
                <b className="text-[28px] font-bold leading-none tracking-tight tabular-nums text-foreground">{ids.length}</b>
                <span className="text-sm font-semibold tabular-nums text-foreground">
                    {formatCount(Math.round(data.board.cash.arriving_today))} <span className="text-xs font-medium text-muted">{t("common.iqd")}</span>
                </span>
            </span>
            {top.length > 0 && (
                <span dir={dir} className="w-full truncate text-left text-[13px] text-muted">
                    {top.slice(0, CITIES_SHOWN).map(([city, count]) => `${city} ${count}`).join(" · ")}
                    {top.length > CITIES_SHOWN && ` · ${t("prime.arriving.more")}`}
                </span>
            )}
        </button>
    );
}
