"use client";

import { useState, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import { goalPicks, MAX_DAILY_GOAL, type ShopDay } from "@/lib/goals/shop-day";
import { GoalForm } from "./goal-form";
import { GoalPicks } from "./goal-picks";

/** The orders a shop asks of a day. */
export function DayGoalForm({ day, switches, saving, onSave }: {
    day: ShopDay;
    switches: ReactNode;
    saving: boolean;
    /** Null takes the goal away. */
    onSave: (goal: number | null) => void;
}) {
    const { t } = useLanguage();
    const [goal, setGoal] = useState(day.goal ?? 0);
    const { picks, own } = goalPicks(day.before);
    return (
        <GoalForm
            title={t("goals.ask")}
            hint={t(own ? "goals.ask.own" : "goals.ask.first")}
            switches={switches}
            picks={<GoalPicks picks={picks} say={(id) => t(own ? `goals.pick.${id}` : `goals.pick.first.${id}`)} chosen={goal} onPick={setGoal} />}
            value={goal}
            onChange={setGoal}
            unit={t("records.unit", { count: goal })}
            problem={goal > MAX_DAILY_GOAL ? t("goals.tooBig", { count: MAX_DAILY_GOAL }) : null}
            saving={saving}
            onSave={() => onSave(goal)}
            onRemove={day.goal === null ? undefined : () => onSave(null)}
        />
    );
}
