"use client";

import { Moon } from "lucide-react";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { dateWords } from "@/lib/goals/day-words";
import { restTitle } from "@/lib/goals/goal-top";
import { daysSince } from "@/lib/goals/shop-day";
import { addDaysToDayKey } from "@/lib/order-window";
import { GoalBandFrame } from "./goal-band-frame";
import type { GoalRestProps } from "./goal-rest";
import { GoalRing } from "./goal-ring";

const { sky, mark } = HILL_TONES.night;

/** A quiet shop's goal at full size: its number under a moon, over the two weeks behind it. */
export function RestBand({ day, ...head }: GoalRestProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const days = day.before.map((value, i) => {
        const date = addDaysToDayKey(day.day, i - day.before.length);
        return value > 0 ? { value, label: dateWords(language, date, day.day) } : { value, label: "", text: "" };
    });
    const best = Math.max(...day.before);
    return (
        <GoalBandFrame
            span="day"
            testId="rest-band"
            label={t("goals.today")}
            sky={sky}
            title={restTitle(t, day)}
            line={`${t("goals.rest.body")} ${t("goals.rest.last", { count: daysSince(day) })}`}
            side={
                <GoalRing value={day.orders} goal={day.goal ?? 1} size={140} colour="#ffffff" track="#ffffff26">
                    <Moon className="size-11" style={{ color: mark }} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                    {day.goal !== null && <span dir={dir} className="mt-1 text-[14px] font-semibold">{t("goals.of", { goal: day.goal })}</span>}
                </GoalRing>
            }
            {...head}
        >
            <HillChart
                tone="night" points={days} label={t("goals.rest.chart")} highlight={best > 0 ? day.before.indexOf(best) : undefined}
                className="absolute inset-x-0 bottom-0 h-[215px]"
            />
        </GoalBandFrame>
    );
}
