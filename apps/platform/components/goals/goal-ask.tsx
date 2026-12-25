"use client";

import { X } from "lucide-react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { GoalSpan } from "@/lib/goals/goal-top";
import { goalPicks, type ShopDay } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { GoalPicks } from "./goal-picks";
import { NUMBER_FACE } from "./number-face";
import { PillSwitch } from "./pill-switch";

/** Asks a shop with no goal for one: a tap sets it, and the question can be sent away. */
export function GoalAsk({ day, saving, onPick, onOther, onClose, onSpan }: {
    day: ShopDay;
    saving: boolean;
    onPick: (goal: number) => void;
    onOther: () => void;
    onClose: () => void;
    /** The way back to the month's goal, in a shop that has only that one. */
    onSpan?: (span: GoalSpan) => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { picks, own } = goalPicks(day.before);
    return (
        <section
            data-testid="goal-ask"
            className={cn("relative flex flex-wrap items-center gap-x-8 gap-y-4 rounded-3xl bg-[#e8cfa6] py-5 pl-7 pr-16 text-[#1d1715]", balooArabic.variable, balooDigits.variable)}
        >
            <div className="min-w-[230px] flex-1 text-left" dir={dir}>
                {onSpan && (
                    <PillSwitch
                        look="paper" testId="goal-span" label={t("month.which")} value="day" onChange={onSpan}
                        options={[{ id: "day", label: t("goals.today") }, { id: "month", label: t("month.title") }]}
                    />
                )}
                <h2 className={cn("text-[30px] font-bold leading-tight", NUMBER_FACE)}>{t("goals.ask")}</h2>
                <p className="text-[15px]">{t(own ? "goals.ask.own" : "goals.ask.first")}</p>
            </div>
            <GoalPicks picks={picks} say={(id) => t(own ? `goals.pick.${id}` : `goals.pick.first.${id}`)} onPick={onPick} disabled={saving} className="w-[min(100%,470px)]" />
            <button
                type="button"
                onClick={onOther}
                className="h-11 rounded-full border-[1.5px] border-[#1d1715] px-5 text-[14px] font-semibold hover:bg-[#1d1715]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1715]"
            >
                {t("goals.other")}
            </button>
            <button
                type="button"
                onClick={onClose}
                aria-label={t("goals.dismiss")}
                title={t("goals.dismiss")}
                className="absolute right-4 top-4 grid size-9 place-items-center rounded-full hover:bg-[#1d1715]/10 focus-visible:outline-2 focus-visible:outline-[#1d1715]"
            >
                <X className="size-5" aria-hidden="true" />
            </button>
        </section>
    );
}
