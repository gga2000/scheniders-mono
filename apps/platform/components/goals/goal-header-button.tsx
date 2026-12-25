"use client";

import { Target } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { useShopDay } from "@/hooks/use-shop-day";
import { isAdminRole } from "@/lib/permissions";
import { useGoalUi } from "./goal-ui-store";

/** The way back to setting a goal once the question on Home was closed. */
export function GoalHeaderButton() {
    const { role, tenantId } = useAuth();
    const { t } = useLanguage();
    const { data: day } = useShopDay();
    const { askClosed, setDialogOpen } = useGoalUi();
    if (!day || day.goal !== null || !tenantId || !askClosed.has(tenantId) || !isAdminRole(role)) return null;
    return (
        <button
            type="button"
            onClick={() => setDialogOpen(true)}
            title={t("goals.today")}
            aria-label={t("goals.today")}
            data-testid="goal-header-button"
            className="grid size-12 place-items-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground shadow-sm hover:bg-[var(--background)]"
        >
            <Target className="size-5" aria-hidden="true" />
        </button>
    );
}
