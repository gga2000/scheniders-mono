"use client";

import { Trophy } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useMonthGoal } from "@/hooks/use-month-goal";
import { useShopDay } from "@/hooks/use-shop-day";
import { useShopRecords } from "@/hooks/use-shop-records";
import { hasRecords } from "@/lib/goals/records";
import { useGoalUi } from "./goal-ui-store";
import { HOME_HEADER_BUTTON } from "./home-header-button";

/** The way to the shop's records while it has no goal; with one, the goal's own band has it. */
export function RecordsHeaderButton() {
    const { t } = useLanguage();
    const { data: day } = useShopDay();
    const { data: month } = useMonthGoal();
    const { data: records } = useShopRecords();
    const { setRecordsOpen } = useGoalUi();
    if (!day || day.goal !== null || month || !records || !hasRecords(records)) return null;
    return (
        <button
            type="button"
            onClick={() => setRecordsOpen(true)}
            title={t("records.title")}
            aria-label={t("records.title")}
            data-testid="records-open"
            className={HOME_HEADER_BUTTON}
        >
            <Trophy className="size-5" aria-hidden="true" />
        </button>
    );
}
