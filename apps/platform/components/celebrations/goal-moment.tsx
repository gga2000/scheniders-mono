"use client";

import { DrawnTick } from "@scheniders/ui/drawn-tick";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { GoalRing } from "@/components/goals/goal-ring";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { baghdadHour } from "@/lib/analytics/dashboard-calculations";
import { hourWords, timeWords } from "@/lib/goals/hour-words";
import { dayHill } from "@/lib/goals/shop-day";
import type { Win } from "@/lib/goals/wins";
import { cn } from "@/lib/utils";
import { WinCard } from "./win-card";

const { sky, hill, mark } = HILL_TONES.red;

/** The day's goal is reached: the last order closes the ring over the hill of the day. */
export function GoalMoment({ win, onClose }: { win: Extract<Win, { kind: "goal" }>; onClose: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { points } = dayHill(win.day.hours, baghdadHour(new Date(win.at)), (h) => hourWords(t, h));
    const yesterday = win.day.before[win.day.before.length - 1];
    return (
        <WinCard colour={sky} ground={hill} onClose={onClose} className="w-[440px]">
            <div className="flex items-center gap-5 px-7 pt-7">
                <GoalRing value={win.goal} from={win.goal - 1} goal={win.goal} size={112} colour={mark} track="#ffffff40">
                    <RollingNumber value={win.goal} from={win.goal - 1} className={cn("text-[36px] font-bold leading-none", NUMBER_FACE)} />
                    <DrawnTick className="mt-0.5 size-5 [&>path]:[animation-delay:1.2s]" />
                </GoalRing>
                <div className="min-w-0 flex-1 text-left" dir={dir}>
                    <h2 className={cn("text-[30px] font-bold leading-tight", NUMBER_FACE)}>{t("wins.goal.title")}</h2>
                    <p className="text-[15px] font-medium">{t("wins.goal.body", { count: win.goal, time: timeWords(t, win.at) })}</p>
                    {yesterday > 0 && <p className="text-[14px] text-white/90">{t("wins.goal.yesterday", { count: yesterday })}</p>}
                </div>
            </div>
            <HillChart points={points} label={t("goals.chart")} highlight={points.length - 1} draw className="h-[184px]" />
        </WinCard>
    );
}
