"use client";

import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { useMonthRun } from "@/hooks/use-month-run";
import { hourNow } from "@/lib/goals/hour-words";
import type { MonthGoal } from "@/lib/goals/month-goal";
import type { MonthRun } from "@/lib/goals/month-run";
import type { GoalBandHeadProps } from "./goal-band-head";
import { MonthAsk } from "./month-ask";
import { MonthBand } from "./month-band";
import { MonthWaiting } from "./month-waiting";

/** The month on Home: its goal and how far it has come, or the question that sets one. */
export function MonthSlot({ month, today, saving, onPick, onOther, ...head }: GoalBandHeadProps & {
    /** Null: none is set yet. */
    month: MonthGoal | null;
    /** The Baghdad day it is. */
    today: string;
    saving: boolean;
    onPick: (goal: MonthGoal, run: MonthRun) => void;
    onOther: () => void;
}) {
    const { revealed } = useFinancialVisibility();
    const { run, failed, retry } = useMonthRun(month?.kind ?? "orders");
    if (!run) return <MonthWaiting onRetry={failed ? retry : undefined} {...head} />;
    if (month) return <MonthBand goal={month} run={run} today={today} hour={hourNow()} covered={!revealed} {...head} />;
    return (
        <MonthAsk
            run={run} today={today} hour={hourNow()} saving={saving}
            onPick={(amount) => onPick({ kind: "orders", amount }, run)} onOther={onOther}
            onRecords={head.onRecords} onSpan={head.onSpan}
        />
    );
}
