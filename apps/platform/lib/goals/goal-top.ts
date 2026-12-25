import type { MonthGoal } from "./month-goal";
import { isResting, type ShopDay } from "./shop-day";

/** The two goals a shop can have: today's and the month's. */
export type GoalSpan = "day" | "month";

/** Which of the two Home shows on this device, once someone picked one. */
export const GOAL_SPAN_KEY = "fermiGoalSpan";
/** The shops, by comma, whose question was closed on this device. */
export const GOAL_ASK_CLOSED_KEY = "fermiGoalAskClosed";

export interface GoalTop {
    /** Today's goal, the month's (or the question that sets it), the goal asleep, or the question that sets today's. */
    look: "band" | "month" | "rest" | "ask" | "none";
    /** The goal it is about. */
    span: GoalSpan;
    /** There is something to show for each of the two, so one can be swapped for the other. */
    both: boolean;
}

/** A goal asleep keeps its number on screen; a shop with only a month's goal has none for the day. */
export function restTitle(t: (key: string, vars?: Record<string, string | number>) => string, { goal }: ShopDay): string {
    return goal === null ? t("month.title") : t("goals.rest.goal", { count: goal });
}

/** What the top of Home shows. The page and its loading screen (lib/boot/first-page.ts) both ask here. */
export function goalTop(day: ShopDay, month: MonthGoal | null | undefined, { mayChange, asks, picked }: {
    /** Only managers are asked for a goal. */
    mayChange: boolean;
    /** Today's question may be asked: not once it was closed. */
    asks: boolean;
    /** The goal picked on this device; null until someone picks one. */
    picked: GoalSpan | null;
}): GoalTop {
    const hasDay = day.goal !== null || (mayChange && asks);
    // The month comes second: only a shop that has a goal for its day is asked for one.
    const hasMonth = !!month || (month === null && mayChange && day.goal !== null);
    const wanted = picked ?? (day.goal === null && month ? "month" : "day");
    const span = hasMonth && (wanted === "month" || !hasDay) ? "month" : "day";
    const look = () => {
        if (isResting(day) && (day.goal !== null || month)) return "rest";
        if (span === "month") return "month";
        if (day.goal !== null) return "band";
        return hasDay ? "ask" : "none";
    };
    return { look: look(), span, both: hasDay && hasMonth };
}
