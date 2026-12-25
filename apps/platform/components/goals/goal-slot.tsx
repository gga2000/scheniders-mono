"use client";

import { useEffect, type ComponentType } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { useLanguage } from "@/hooks/use-language";
import { useMonthGoal, useSetMonthGoal } from "@/hooks/use-month-goal";
import { useSetDailyGoal, useShopDay } from "@/hooks/use-shop-day";
import { useShopRecords } from "@/hooks/use-shop-records";
import { toast } from "@/hooks/use-toast";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { amountWords } from "@/lib/goals/amount-words";
import { goalTop } from "@/lib/goals/goal-top";
import { hourNow } from "@/lib/goals/hour-words";
import type { MonthGoal } from "@/lib/goals/month-goal";
import type { MonthRun } from "@/lib/goals/month-run";
import { hasRecords } from "@/lib/goals/records";
import { skipMonthAlreadyMet } from "@/lib/goals/wins";
import { isAdminRole } from "@/lib/permissions";
import { reportError } from "@/lib/report-error";
import { GoalAsk } from "./goal-ask";
import { GoalBand } from "./goal-band";
import { GoalRest, type GoalRestProps } from "./goal-rest";
import { useGoalUi } from "./goal-ui-store";
import { MonthWaiting } from "./month-waiting";

const loadMonth = () => import("./month-slot").then((m) => m.MonthSlot);
const loadGoalDialog = () => import("./goal-dialog").then((m) => m.GoalDialog);
const loadRecordsDialog = () => import("./records-dialog").then((m) => m.RecordsDialog);

/**
 * The top of Home: today's goal or the month's, or the goal asleep in a quiet
 * shop, or the question that sets one. Until the day has loaded, and if it
 * cannot load, there is nothing here: Home below is whole without it.
 *
 * `ask` false leaves out the question: a shop with no order yet has one step to
 * do first. A goal it has set still shows. `Rest` is how the goal looks asleep.
 */
export function GoalSlot({ ask = true, Rest = GoalRest }: { ask?: boolean; Rest?: ComponentType<GoalRestProps> }) {
    const { role, tenantId } = useAuth();
    const { t } = useLanguage();
    const { data: day } = useShopDay();
    const { data: records } = useShopRecords();
    const { data: month, isPending: monthPending } = useMonthGoal();
    const setDaily = useSetDailyGoal();
    const setMonthly = useSetMonthGoal();
    const { choosing, choose, span: picked, showSpan, recordsOpen, setRecordsOpen, askClosed, closeAsk } = useGoalUi();
    // One press away from a day with a goal: its code comes once the page has its own.
    const held = useSideReadsHeld();
    const monthIsNear = !held && !!day && day.goal !== null;
    useEffect(() => {
        if (monthIsNear) warmPart(loadMonth);
    }, [monthIsNear]);
    if (!day || !tenantId || (picked === "month" && monthPending)) return null;

    const mayChange = isAdminRole(role);
    const { look, span, both } = goalTop(day, month, { mayChange, asks: ask && !askClosed.has(tenantId), picked });
    const saving = setDaily.isPending || setMonthly.isPending;
    const failedToSave = (error: Error) => {
        reportError(error);
        toast.error(t("goals.saveFailed"));
    };
    const saved = (title: string) => {
        choose(null);
        toast.success(title);
    };
    const saveDay = (goal: number | null) =>
        setDaily.mutate(goal, {
            onSuccess: () => {
                saved(goal === null ? t("goals.removed") : t("goals.saved", { count: goal }));
                if (goal !== null) showSpan("day");
            },
            onError: failedToSave,
        });
    const saveMonth = (goal: MonthGoal | null, over: MonthRun | null) => {
        // Before the save: the new goal is in the cache, and could be celebrated, by the time that is over.
        if (goal && over) skipMonthAlreadyMet(tenantId, day.day, { goal, run: over });
        setMonthly.mutate(goal, {
            onSuccess: () => {
                saved(goal === null ? t("goals.removed") : t("month.saved", { amount: amountWords(t, goal.kind, goal.amount) }));
                showSpan(goal === null ? "day" : "month");
            },
            onError: failedToSave,
        });
    };

    const head = {
        onChange: mayChange ? () => choose(span) : undefined,
        onRecords: records && hasRecords(records) ? () => setRecordsOpen(true) : undefined,
        onSpan: both ? showSpan : undefined,
    };

    return (
        <>
            {look === "ask" && <GoalAsk day={day} saving={saving} onPick={saveDay} onOther={() => choose("day")} onClose={() => closeAsk(tenantId)} onSpan={head.onSpan} />}
            {look === "rest" && <Rest day={day} onChange={head.onChange} onRecords={head.onRecords} />}
            {look === "band" && day.goal !== null && <GoalBand day={day} goal={day.goal} hour={hourNow()} {...head} />}
            {look === "month" && (
                <LazyPart
                    load={loadMonth} when fallback={<MonthWaiting {...head} />}
                    props={{ month: month ?? null, today: day.day, saving, onPick: saveMonth, onOther: () => choose("month"), ...head }}
                />
            )}
            {choosing && mayChange && (
                <LazyPart
                    load={loadGoalDialog} when onFail={() => choose(null)}
                    props={{ span: choosing, onSpan: choose, day, month: month ?? null, saving, onSaveDay: saveDay, onSaveMonth: saveMonth, onClose: () => choose(null) }}
                />
            )}
            {recordsOpen && records && (
                <LazyPart load={loadRecordsDialog} when onFail={() => setRecordsOpen(false)} props={{ records, today: day, onClose: () => setRecordsOpen(false) }} />
            )}
        </>
    );
}
