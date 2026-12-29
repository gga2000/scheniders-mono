"use client";

import { Moon, Trophy } from "lucide-react";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { restTitle } from "@/lib/goals/goal-top";
import { daysSince, type ShopDay } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { NUMBER_FACE } from "./number-face";

const { sky, mark } = HILL_TONES.night;
const REST_BUTTON =
    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-4 text-[14px] font-semibold hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export interface GoalRestProps {
    day: ShopDay;
    /** Left out for people who may not change the goal. */
    onChange?: () => void;
    /** Left out while the shop is too new to have records. */
    onRecords?: () => void;
}

/** The goal of a shop that is quiet, often on purpose: its number stays, with no red and no missed days. */
export function GoalRest({ day, onChange, onRecords }: GoalRestProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <section
            data-testid="goal-rest"
            className={cn("flex items-center gap-5 rounded-3xl px-7 py-5 text-white dark:ring-1 dark:ring-white/10", balooArabic.variable, balooDigits.variable)}
            style={{ background: sky }}
        >
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/10" aria-hidden="true">
                <Moon className="size-7" style={{ color: mark }} fill="currentColor" strokeWidth={0} />
            </span>
            <div className="min-w-0 flex-1 text-left" dir={dir}>
                <h2 className={cn("text-[26px] font-bold leading-tight", NUMBER_FACE)}>{restTitle(t, day)}</h2>
                <p className="text-[15px] text-white/85">
                    {t("goals.rest.body")} {t("goals.rest.last", { count: daysSince(day) })}
                </p>
            </div>
            {onRecords && (
                <button type="button" onClick={onRecords} data-testid="records-open" className={REST_BUTTON}>
                    <Trophy className="size-4" aria-hidden="true" />
                    <span dir={dir}>{t("records.title")}</span>
                </button>
            )}
            {onChange && <button type="button" onClick={onChange} className={REST_BUTTON}>{t("goals.change")}</button>}
        </section>
    );
}
