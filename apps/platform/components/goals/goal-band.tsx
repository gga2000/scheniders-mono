"use client";

import { useRef } from "react";
import { Check, Pencil, Trophy } from "lucide-react";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { PaperStrips } from "@/components/celebrations/paper-strips";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { hourWords } from "@/lib/goals/hour-words";
import { dayHill, type ShopDay } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { GoalRing } from "./goal-ring";
import { NUMBER_FACE } from "./number-face";
import { useGoalCheer } from "./use-goal-cheer";

const { sky, mark } = HILL_TONES.red;
const BAND_BUTTON =
    "inline-flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-[14px] font-semibold hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** Today's goal over the curve of the day: what is left, in one look. */
export function GoalBand({ day, goal, hour, onChange, onRecords }: {
    day: ShopDay;
    goal: number;
    /** The Baghdad hour it is now: where today's curve ends. */
    hour: number;
    /** Left out for people who may not change the goal. */
    onChange?: () => void;
    /** Left out while the shop is too new to have records. */
    onRecords?: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reached = day.orders >= goal;
    const band = useRef<HTMLElement>(null);
    const cheering = useGoalCheer(band, day);
    const { points, best } = dayHill(day.hours, hour, (h) => hourWords(t, h));
    const yesterday = day.before[day.before.length - 1];

    return (
        <section
            ref={band}
            data-testid="goal-band"
            aria-label={t("goals.today")}
            className={cn("relative overflow-hidden rounded-3xl text-white", balooArabic.variable, balooDigits.variable)}
            style={{ background: sky }}
        >
            {cheering && <div data-testid="goal-cheer"><PaperStrips wide /></div>}
            <div className="relative z-10 flex items-start justify-between gap-8 px-8 pt-6">
                <div className="min-w-0 text-left">
                    <div className="flex h-9 items-center gap-3">
                        <p dir={dir} className="text-[15px] font-semibold">{t("goals.today")}</p>
                        {onChange && (
                            <button type="button" onClick={onChange} className={BAND_BUTTON}>
                                <Pencil className="size-3.5" aria-hidden="true" />
                                <span dir={dir}>{t("goals.change")}</span>
                            </button>
                        )}
                        {onRecords && (
                            <button type="button" onClick={onRecords} data-testid="records-open" className={BAND_BUTTON}>
                                <Trophy className="size-3.5" aria-hidden="true" />
                                <span dir={dir}>{t("records.title")}</span>
                            </button>
                        )}
                    </div>
                    <h2 dir={dir} className={cn("mt-1 text-[clamp(34px,3.4vw,52px)] font-bold leading-[1.15]", NUMBER_FACE)}>
                        {reached ? t("goals.reached") : t("goals.left", { count: goal - day.orders })}
                    </h2>
                    <p dir={dir} className="mt-1 text-[15px] font-medium">
                        {reached ? t("goals.over", { count: day.orders - goal }) : t("goals.yesterday", { count: yesterday })}
                    </p>
                </div>
                <GoalRing value={day.orders} goal={goal} size={140} colour={reached ? mark : "#ffffff"} track="#ffffff40">
                    <RollingNumber value={day.orders} className={cn("text-[44px] font-bold leading-none", NUMBER_FACE)} />
                    <span dir={dir} className="mt-1 inline-flex items-center gap-1 text-[14px] font-semibold">
                        {reached && <Check className="size-4" strokeWidth={3} style={{ color: mark }} aria-hidden="true" />}
                        {t("goals.of", { goal })}
                    </span>
                </GoalRing>
            </div>
            <HillChart points={points} label={t("goals.chart")} highlight={best} className="-mt-6 h-[215px]" />
        </section>
    );
}
