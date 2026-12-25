"use client";

import { Check } from "lucide-react";
import { HILL_TONES, HillChart, type HillPoint } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { amountWords, shortAmountWords } from "@/lib/goals/amount-words";
import { dateWords } from "@/lib/goals/day-words";
import type { MonthGoal } from "@/lib/goals/month-goal";
import { inParts, monthClimb, partOf, type MonthRun } from "@/lib/goals/month-run";
import { cn, formatCount, formatSigned } from "@/lib/utils";
import { GoalBandFrame } from "./goal-band-frame";
import type { GoalBandHeadProps } from "./goal-band-head";
import { GoalRing } from "./goal-ring";
import { MonthMarks } from "./month-marks";
import { NUMBER_FACE } from "./number-face";

const { sky, mark } = HILL_TONES.dusk;

/** The month climbing to its goal, with a dotted line for an even month: ahead or behind, in one look. */
export function MonthBand({ goal, run, today, hour, covered, ...head }: GoalBandHeadProps & {
    goal: MonthGoal;
    run: MonthRun;
    /** The Baghdad day and hour it is now: where the climb stops. */
    today: string;
    hour: number;
    /** The shop's money is covered: a goal in sales then speaks in parts of itself. */
    covered: boolean;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { kind, amount } = goal;
    const { total, ahead, left, perDay, daysLeft, points } = monthClimb(run, amount, today, hour, (day) => dateWords(language, day, today));
    const reached = left === 0;
    const parts = kind === "sales" && covered;
    const part = (n: number) => partOf(amount, n);
    const say = (n: number) => amountWords(t, kind, n);

    const now: Pick<HillPoint, "text" | "label"> = ahead === 0
        ? { text: t("month.onLine"), label: "" }
        : { text: parts ? formatSigned(part(ahead), "%") : formatSigned(ahead), label: t(ahead > 0 ? "month.ahead" : "month.behind") };
    const words = (parts ? inParts(points, amount) : points).map((point, i): HillPoint => (i === points.length - 1 ? { ...point, ...now } : point));

    const title = reached ? t("month.reached") : parts ? t("month.part", { part: part(total) }) : t("month.left", { amount: say(left) });
    const line = parts
        ? t("month.daysLeft", { count: daysLeft })
        : !reached
            ? t("month.perDay", { count: daysLeft, amount: say(perDay) })
            : total > amount ? t("month.over", { amount: say(total - amount) }) : t("goals.over", { count: 0 });

    return (
        <GoalBandFrame
            span="month"
            testId="month-band"
            label={t("month.title")}
            sky={sky}
            title={title}
            line={line}
            side={
                <GoalRing value={total} goal={amount} size={140} colour={reached ? mark : "#ffffff"} track="#ffffff33">
                    <RollingNumber
                        value={kind === "sales" ? part(total) : total}
                        format={kind === "sales" ? (n) => `${formatCount(n)}%` : formatCount}
                        className={cn("font-bold leading-none", kind === "orders" && total < 1_000 ? "text-[44px]" : "text-[34px]", NUMBER_FACE)}
                    />
                    <span dir={dir} className={cn("mt-1 inline-flex items-center gap-1 font-semibold", kind === "sales" ? "text-[13px]" : "text-[14px]")}>
                        {reached && <Check className="size-4" strokeWidth={3} style={{ color: mark }} aria-hidden="true" />}
                        {parts ? t("month.ofGoal") : t("goals.of", { goal: shortAmountWords(t, kind, amount) })}
                    </span>
                </GoalRing>
            }
            {...head}
        >
            <HillChart tone="dusk" goal={amount} points={words} label={t(`month.chart.${kind}`)} highlight={points.length - 1} className="absolute inset-x-0 bottom-0 h-[191px]">
                <MonthMarks today={today} />
            </HillChart>
        </GoalBandFrame>
    );
}
