"use client";

import { useState } from "react";
import { HILL_TONES, HillChart, type HillPoint } from "@scheniders/ui/hill-chart";
import { useLanguage } from "@/hooks/use-language";
import { dateWords } from "@/lib/goals/day-words";
import { monthClimb, monthPicks, type MonthRun } from "@/lib/goals/month-run";
import { formatCount } from "@/lib/utils";
import { GoalBandFrame } from "./goal-band-frame";
import type { GoalBandHeadProps } from "./goal-band-head";
import { GoalPicks } from "./goal-picks";
import { MonthMarks } from "./month-marks";

/**
 * Asks for the month's goal over the month as it stands. The dotted line turns
 * to the goal under the pointer, so its size is seen before it is picked.
 */
export function MonthAsk({ run, today, hour, saving, onPick, onOther, ...head }: GoalBandHeadProps & {
    /** The month in orders. */
    run: MonthRun;
    /** The Baghdad day and hour it is now. */
    today: string;
    hour: number;
    saving: boolean;
    onPick: (orders: number) => void;
    onOther: () => void;
}) {
    const { t, language } = useLanguage();
    const [pointed, setPointed] = useState<number | null>(null);
    const { picks, own } = monthPicks(run, today);
    const goal = pointed ?? picks.higher;
    const { points } = monthClimb(run, goal, today, hour, (day) => dateWords(language, day, today));
    const words = points.map((point, i): HillPoint => (i === points.length - 1 ? { ...point, label: t("month.now") } : point));
    return (
        <GoalBandFrame
            span="month"
            testId="month-ask"
            label={t("month.title")}
            sky={HILL_TONES.dusk.sky}
            title={<span className="block @max-[52rem]:text-[36px]">{t("month.ask")}</span>}
            line={t("month.ask.band")}
            side={
                <div className="flex shrink-0 items-center gap-4 @max-[52rem]:flex-col-reverse @max-[52rem]:items-end @max-[52rem]:gap-2">
                    <GoalPicks
                        picks={picks} say={(id) => t(own ? `month.pick.${id}` : `month.pick.first.${id}`)} write={formatCount}
                        onPick={onPick} onPoint={setPointed} disabled={saving} className="w-[min(46vw,470px)] @max-[52rem]:w-[372px]"
                    />
                    <button
                        type="button"
                        onClick={onOther}
                        className="h-11 shrink-0 rounded-full border-[1.5px] border-white px-5 @max-[52rem]:h-9 text-[14px] font-semibold hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                        {t("goals.other")}
                    </button>
                </div>
            }
            {...head}
        >
            <HillChart
                tone="dusk" goal={goal} most={picks.strong} points={words} label={t("month.chart.orders")} highlight={points.length - 1}
                className="absolute inset-x-0 bottom-0 h-[191px]"
            >
                <MonthMarks today={today} />
            </HillChart>
        </GoalBandFrame>
    );
}
