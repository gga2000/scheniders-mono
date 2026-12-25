"use client";

import { Target } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { useMonthGoal } from "@/hooks/use-month-goal";
import { useShopDay } from "@/hooks/use-shop-day";
import { isAdminRole } from "@/lib/permissions";
import { useGoalUi } from "./goal-ui-store";
import { HOME_HEADER_BUTTON } from "./home-header-button";

/** The way back to setting a goal once the question on Home was closed. */
export function GoalHeaderButton() {
    const { role, tenantId } = useAuth();
    const { t } = useLanguage();
    const { data: day } = useShopDay();
    const { data: month } = useMonthGoal();
    const { askClosed, choose } = useGoalUi();
    if (!day || day.goal !== null || month || !tenantId || !askClosed.has(tenantId) || !isAdminRole(role)) return null;
    return (
        <button
            type="button"
            onClick={() => choose("day")}
            title={t("goals.today")}
            aria-label={t("goals.today")}
            data-testid="goal-header-button"
            className={HOME_HEADER_BUTTON}
        >
            <Target className="size-5" aria-hidden="true" />
        </button>
    );
}
