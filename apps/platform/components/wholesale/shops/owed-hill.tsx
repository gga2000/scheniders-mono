"use client";

import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { shortDay } from "@/lib/wholesale/days";
import { owedInAll } from "@/lib/wholesale/shops-view";
import type { Home } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { DISPLAY } from "../look";

/** Under a million the hill counts in thousands. */
const inShort = (amount: number, millions: boolean) => (amount === 0 ? "0" : millions ? (amount / 1_000_000).toFixed(1) : formatCount(Math.round(amount / 1000)));

/** All the money out with the shops: today's number, and how it grew. */
export function OwedHill({ home }: { home: Home }) {
    const { t } = useLanguage();
    const owed = owedInAll(home.shops);
    const millions = Math.max(...home.owed.map((o) => o.owed), owed) >= 1_000_000;
    const last = home.owed.length - 1;
    return (
        <section className="relative flex min-h-[430px] flex-col overflow-hidden rounded-[24px] text-white max-md:min-h-[380px]" style={{ background: HILL_TONES.red.sky }}>
            <div className="px-7 pt-6 max-md:px-5 max-md:pt-5">
                <h2 className="text-base font-bold">{t("wholesale.owed.title")}</h2>
                <p className={cn("text-[clamp(44px,5.4vw,76px)] font-bold leading-[1.05]", DISPLAY)}><RollingNumber value={owed} format={formatCount} /></p>
            </div>
            <p className="absolute right-6 top-7 text-sm font-semibold text-white/85 max-md:hidden">{millions ? t("wholesale.owed.inMillions") : t("wholesale.owed.inThousands")}</p>
            <HillChart
                className="min-h-[240px] flex-1" label={t("wholesale.owed.title")} tone="red" foot highlight={last}
                points={home.owed.map(({ day, owed: value }, i) => ({ label: i === last ? t("wholesale.ago.today") : shortDay(day), value, text: i === last ? "" : inShort(value, millions) }))}
            />
        </section>
    );
}
