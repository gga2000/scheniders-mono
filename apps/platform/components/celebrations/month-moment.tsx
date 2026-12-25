"use client";

import { DrawnTick } from "@scheniders/ui/drawn-tick";
import { HILL_TONES, HillChart, type HillPoint } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { GoalRing } from "@/components/goals/goal-ring";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { amountWords } from "@/lib/goals/amount-words";
import { dateWords } from "@/lib/goals/day-words";
import { hourNow } from "@/lib/goals/hour-words";
import { inParts, monthClimb } from "@/lib/goals/month-run";
import type { Win } from "@/lib/goals/wins";
import { cn, formatCount } from "@/lib/utils";
import { WinCard } from "./win-card";

const { sky, mark } = HILL_TONES.dusk;

/** The month's goal is reached, with days of the month to spare: the climb over the dotted line. */
export function MonthMoment({ win: { goal, run, day }, onClose }: { win: Extract<Win, { kind: "month" }>; onClose: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { revealed } = useFinancialVisibility();
    const { total, daysLeft, points } = monthClimb(run, goal.amount, day, hourNow(), (at) => dateWords(language, at, day));
    const covered = goal.kind === "sales" && !revealed;
    const words = (covered ? inParts(points, goal.amount) : points).map((point, i): HillPoint => (i === points.length - 1 ? { ...point, text: "", label: "" } : point));
    return (
        <WinCard colour={sky} onClose={onClose} className="w-[460px]">
            <div className="flex items-center gap-5 px-7 pt-7">
                <GoalRing value={1} from={0.8} goal={1} size={112} colour={mark} track="#ffffff33">
                    <RollingNumber
                        value={goal.kind === "sales" ? 100 : total}
                        from={goal.kind === "sales" ? 80 : Math.floor(total * 0.8)}
                        format={goal.kind === "sales" ? (n) => `${n}%` : formatCount}
                        className={cn("font-bold leading-none", total < 1_000 || goal.kind === "sales" ? "text-[34px]" : "text-[26px]", NUMBER_FACE)}
                    />
                    <DrawnTick className="mt-0.5 size-5 [&>path]:[animation-delay:1.2s]" />
                </GoalRing>
                <div className="min-w-0 flex-1 text-left" dir={dir}>
                    <h2 className={cn("text-[30px] font-bold leading-tight", NUMBER_FACE)}>{t("month.reached")}</h2>
                    <p className="text-[15px] font-medium">
                        {covered
                            ? t("month.daysLeft", { count: daysLeft })
                            : t("wins.month.body", { amount: amountWords(t, goal.kind, total), count: daysLeft })}
                    </p>
                </div>
            </div>
            <HillChart tone="dusk" goal={goal.amount} points={words} label={t(`month.chart.${goal.kind}`)} highlight={points.length - 1} draw className="h-[176px]" />
        </WinCard>
    );
}
