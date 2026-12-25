"use client";

import { useRef } from "react";
import { Check } from "lucide-react";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { PaperStrips } from "@/components/celebrations/paper-strips";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { hourWords } from "@/lib/goals/hour-words";
import { dayHill, type ShopDay } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { GoalBandFrame } from "./goal-band-frame";
import type { GoalBandHeadProps } from "./goal-band-head";
import { GoalRing } from "./goal-ring";
import { NUMBER_FACE } from "./number-face";
import { useGoalCheer } from "./use-goal-cheer";

const { sky, mark } = HILL_TONES.red;

/** Today's goal over the curve of the day: what is left, in one look. */
export function GoalBand({ day, goal, hour, ...head }: GoalBandHeadProps & {
    day: ShopDay;
    goal: number;
    /** The Baghdad hour it is now: where today's curve ends. */
    hour: number;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reached = day.orders >= goal;
    const band = useRef<HTMLElement>(null);
    const cheering = useGoalCheer(band, day);
    const { points, best } = dayHill(day.hours, hour, (h) => hourWords(t, h));
    const yesterday = day.before[day.before.length - 1];

    return (
        <GoalBandFrame
            ref={band}
            span="day"
            testId="goal-band"
            label={t("goals.today")}
            sky={sky}
            title={reached ? t("goals.reached") : t("goals.left", { count: goal - day.orders })}
            line={reached ? t("goals.over", { count: day.orders - goal }) : t("goals.yesterday", { count: yesterday })}
            side={
                <GoalRing value={day.orders} goal={goal} size={140} colour={reached ? mark : "#ffffff"} track="#ffffff40">
                    <RollingNumber value={day.orders} className={cn("text-[44px] font-bold leading-none", NUMBER_FACE)} />
                    <span dir={dir} className="mt-1 inline-flex items-center gap-1 text-[14px] font-semibold">
                        {reached && <Check className="size-4" strokeWidth={3} style={{ color: mark }} aria-hidden="true" />}
                        {t("goals.of", { goal })}
                    </span>
                </GoalRing>
            }
            {...head}
        >
            {cheering && <div data-testid="goal-cheer"><PaperStrips wide /></div>}
            <HillChart points={points} label={t("goals.chart")} highlight={best} className="absolute inset-x-0 bottom-0 h-[215px]" />
        </GoalBandFrame>
    );
}
