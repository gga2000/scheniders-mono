"use client";

import { Dialog, DialogContent } from "@scheniders/ui/dialog";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage } from "@/hooks/use-language";
import type { GoalSpan } from "@/lib/goals/goal-top";
import type { MonthGoal } from "@/lib/goals/month-goal";
import type { MonthRun } from "@/lib/goals/month-run";
import type { ShopDay } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { DayGoalForm } from "./day-goal-form";
import { MonthGoalForm } from "./month-goal-form";
import { PillSwitch } from "./pill-switch";

interface GoalDialogProps {
    /** Which of the two goals is being chosen. */
    span: GoalSpan;
    onSpan: (span: GoalSpan) => void;
    day: ShopDay;
    month: MonthGoal | null;
    saving: boolean;
    onSaveDay: (goal: number | null) => void;
    onSaveMonth: (goal: MonthGoal | null, run: MonthRun | null) => void;
    onClose: () => void;
}

/** Choose the shop's goals, for a day and for a month. */
export function GoalDialog({ span, onSpan, day, month, saving, onSaveDay, onSaveMonth, onClose }: GoalDialogProps) {
    const { t } = useLanguage();
    const switches = (
        <PillSwitch
            look="paper" testId="goal-for" label={t("month.which")} value={span} onChange={onSpan}
            options={[{ id: "day", label: t("month.span.day") }, { id: "month", label: t("month.span.month") }]}
        />
    );
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent data-testid="goal-dialog" className={cn("own-colours md:max-w-[560px]", balooArabic.variable, balooDigits.variable)}>
                {span === "day"
                    ? <DayGoalForm day={day} switches={switches} saving={saving} onSave={onSaveDay} />
                    : <MonthGoalForm goal={month} today={day.day} switches={switches} saving={saving} onSave={onSaveMonth} />}
            </DialogContent>
        </Dialog>
    );
}
