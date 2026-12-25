"use client";

import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { WEEKDAY_KEYS } from "@/lib/goals/day-words";
import type { RecordWin } from "@/lib/goals/records";
import { cn } from "@/lib/utils";
import { WinCard } from "./win-card";

const { sky, hill } = HILL_TONES.night;

/** The week that just ended: the day that won it, and the day this shop can count on. */
export function BestWeekdayMoment({ win, onClose }: { win: Extract<RecordWin, { kind: "week" }>; onClose: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const name = (column: number) => t(WEEKDAY_KEYS[column]);
    return (
        <WinCard colour={sky} ground={hill} onClose={onClose} className="w-[480px]" calm>
            <div className="px-7 pr-14 pt-7 text-left" dir={dir}>
                <h2 className={cn("text-[28px] font-bold leading-tight", NUMBER_FACE)}>{t("wins.week.title", { day: name(win.best) })}</h2>
                {win.usual !== null && (
                    <p className="mt-0.5 text-[15px] font-medium text-white/90">
                        {win.usual === win.best ? t("wins.week.usual.same") : t("wins.week.usual", { day: name(win.usual) })}
                    </p>
                )}
            </div>
            <HillChart
                tone="night"
                points={win.days.map((value, i) => ({ value, label: name(i) }))}
                label={t("wins.week.chart")}
                highlight={win.best}
                draw
                className="h-[230px]"
            />
        </WinCard>
    );
}
