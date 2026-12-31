import { planSteps, weeklyStep, type Plan, type PlanStep } from "@scheniders/shared/wholesale";
import { dayAfter, weekdayOf } from "./days";
import type { ShopPlan } from "./schemas";

/** A debt in weekly steps, as the merchant draws it up and follows it. */

/** Less than this is asked for once. */
export const WORTH_STEPS = 25_000;
const FEWEST = 2;
const MOST = 16;
/** The least note a step is paid in, so a small debt has fewer weeks to choose from. */
const NOTE = 5_000;

export const weeksToChoose = (total: number): { fewest: number; most: number } => ({ fewest: FEWEST, most: Math.max(FEWEST, Math.min(MOST, Math.floor(total / NOTE))) });

/** The next such day of the week, never today: the shop is told first. */
export const nextWeekday = (today: string, weekday: number): string => dayAfter(today, ((weekday - weekdayOf(today) + 6) % 7) + 1);

export const newPlan = (total: number, weeks: number, firstOn: string): Plan => ({ total, step: weeklyStep(total, weeks), first_on: firstOn, still: total });

/** Its steps today. Nothing is late on a plan the shop did not say yes to. */
export const stepsOf = (plan: ShopPlan, today: string): PlanStep[] => planSteps(plan, plan.agreed_on ? today : plan.first_on);

/** What is left of the step whose day is today. */
export const dueToday = (plan: ShopPlan | null, today: string): number => {
    const step = plan?.agreed_on ? planSteps(plan, today).find((s) => s.day === today) : undefined;
    return step ? step.amount - step.paid : 0;
};
