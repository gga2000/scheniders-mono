"use client";

import { Timer } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { bandSaving, hoursAndMinutes, ordersSavedMinutes, type OrdersBand } from "@/lib/merchant-guide/value";

/**
 * What Fermi has given back so far, at the top of «دليلك» (Ali, 16 Dec:
 * keep reminding them of the value). With real orders it counts them; before
 * the first one it shows the day their own answer promised.
 */
export function GuideValueMeter({ orders, band }: { orders: number; band?: OrdersBand }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const saved = hoursAndMinutes(ordersSavedMinutes(orders));
    const time = [
        saved.hours > 0 ? t("guide.meter.hours", { count: saved.hours }) : null,
        saved.minutes > 0 ? t("guide.value.minutes", { count: saved.minutes }) : null,
    ]
        .filter(Boolean)
        .join(t("guide.meter.and"));
    const day = bandSaving(band ?? "10_30");

    return (
        <div className="grid gap-1 rounded-xl bg-white/10 p-3" data-testid="merchant-guide-meter">
            <p className="flex items-center gap-2 text-xs font-semibold text-neutral-300">
                <Timer className="h-4 w-4 shrink-0 text-[var(--nav-accent)]" aria-hidden="true" />
                <span dir={dir} className="flex-1 text-left">{orders > 0 ? t("guide.meter.title") : t("guide.meter.titleAhead")}</span>
            </p>
            {orders > 0 ? (
                <>
                    <p dir={dir} className="text-left text-xl font-extrabold tabular-nums text-[var(--nav-accent)]" data-testid="merchant-guide-meter-time">
                        {time}
                    </p>
                    <p dir={dir} className="text-left text-xs text-neutral-400">{t("guide.meter.from", { count: orders })}</p>
                </>
            ) : (
                <p dir={dir} className="text-left text-sm font-bold text-[var(--nav-accent)]" data-testid="merchant-guide-meter-ahead">
                    {t("guide.value.win", { orders: day.orders })} {t("guide.value.win.day", { count: day.savedHoursPerDay })}
                </p>
            )}
        </div>
    );
}
