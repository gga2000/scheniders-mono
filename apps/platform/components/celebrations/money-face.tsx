"use client";

import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { MoneyHill } from "@/lib/goals/money-hill";
import { cn, formatIQD } from "@/lib/utils";

/** Money that arrived: the amount counts up over the hill it stands on. */
export function MoneyFace({ amount, orders, hill, wide = false }: {
    amount: number;
    /** How many orders it is for. */
    orders: number;
    hill: MoneyHill | null;
    /** Fills a window instead of a card in the corner. */
    wide?: boolean;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const about = t("wins.money.orders", { count: orders });
    return (
        <>
            <div dir={dir} className={cn("text-center", wide ? "px-8 pt-6" : "px-6 pt-8", !hill && "pb-8")}>
                <p className={cn("font-semibold", wide ? "text-[20px]" : "text-[17px]")} style={{ color: HILL_TONES.night.mark }}>{t("wins.money.title")}</p>
                <RollingNumber
                    value={amount}
                    from={0}
                    format={formatIQD}
                    duration={1.8}
                    className={cn("mt-1 block font-bold leading-[1.15]", wide ? "text-[clamp(44px,min(6.4vw,9.5vh),88px)]" : "text-[46px]", NUMBER_FACE)}
                />
                <p className="mt-1 text-[15px] font-medium">{hill ? `${about} · ${t(`wins.money.${hill.of}`)}` : about}</p>
            </div>
            {hill && <HillChart tone="night" points={hill.points} label={t(`wins.money.${hill.of}`)} highlight={hill.highlight} draw className={wide ? "h-[clamp(160px,24vh,230px)]" : "h-[176px]"} />}
        </>
    );
}
