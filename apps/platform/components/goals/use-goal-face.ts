"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { useLanguage } from "@/hooks/use-language";
import { useMonthGoal } from "@/hooks/use-month-goal";
import { useMonthRun } from "@/hooks/use-month-run";
import { useShopDay } from "@/hooks/use-shop-day";
import { dayFace, goalQuestion, monthFace, restFace, type GoalFace, type GoalQuestion } from "@/lib/goals/goal-face";
import { goalTop } from "@/lib/goals/goal-top";
import { hourNow } from "@/lib/goals/hour-words";
import { isAdminRole } from "@/lib/permissions";
import { useGoalUi } from "./goal-ui-store";

/**
 * The shop's goal as it stands now, small enough for any page: the same one the
 * top of Home shows. Null while there is none. Reads nothing of its own: the
 * celebrations read all of it on every page.
 */
export function useGoalFace(): GoalFace | GoalQuestion | null {
    const { role, tenantId } = useAuth();
    const { t } = useLanguage();
    const { revealed } = useFinancialVisibility();
    const { data: day } = useShopDay();
    const { data: month, isPending: monthPending } = useMonthGoal();
    const { run } = useMonthRun(month?.kind ?? null);
    const picked = useGoalUi((s) => s.span);
    const askClosed = useGoalUi((s) => s.askClosed);
    if (!day || !tenantId) return null;
    // Whether it is the month's goal that belongs here is not known yet.
    if (monthPending && (picked === "month" || day.goal === null)) return null;

    // A shop with no order yet has its first one to get before anyone asks for a goal.
    const asks = day.last_order_at !== null && !askClosed.has(tenantId);
    const { look } = goalTop(day, month, { mayChange: isAdminRole(role), asks, picked });
    if (look === "rest") return restFace(t, day);
    if (look === "month" && month) return run && monthFace(t, month, run, !revealed);
    if (day.goal !== null) return dayFace(t, day, day.goal, hourNow());
    return look === "ask" ? goalQuestion(t) : null;
}
