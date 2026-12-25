"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import type { MonthGoalKind } from "@/lib/goals/month-goal";
import { ordersRun, salesRun, type MonthRun } from "@/lib/goals/month-run";
import { monthOf, monthStart, shiftMonth } from "@/lib/orders/date-presets";
import { CACHE_PRESETS } from "@/lib/query-config";
import { supabase } from "@/lib/supabase";
import { useShopDay } from "./use-shop-day";
import { useShopRecords } from "./use-shop-records";

interface MonthRunState {
    /** Null until it is there. */
    run: MonthRun | null;
    failed: boolean;
    retry: () => void;
}

/**
 * This month so far, in orders or in sales; nothing is read for null. Orders
 * come from reads the app has already made. Sales come from the Finances
 * summary, the one place money is added up, and only for people who may see it.
 */
export function useMonthRun(kind: MonthGoalKind | null): MonthRunState {
    const { tenantId } = useAuth();
    const { canReveal } = useFinancialVisibility();
    const { data: day } = useShopDay();
    const records = useShopRecords();
    const today = day?.day;
    const sales = useQuery({
        queryKey: ["month-sales", tenantId, today],
        queryFn: async () => {
            if (!tenantId || !today) throw new Error("the month's sales were asked for without a shop");
            // Only shops with a goal in sales need it, so Home does not carry it for the rest.
            const { readStatementSummary } = await import("@/lib/finance/summary-read");
            const { daily } = await readStatementSummary(supabase, tenantId, { startDate: monthStart(shiftMonth(monthOf(today), -1)), endDate: today });
            return salesRun(daily, today);
        },
        enabled: kind === "sales" && canReveal && !!tenantId && !!today,
        staleTime: CACHE_PRESETS.STANDARD.staleTime,
    });
    if (kind === "sales") return { run: sales.data ?? null, failed: sales.isError, retry: () => void sales.refetch() };
    return {
        run: kind && day && records.data ? ordersRun(records.data, day) : null,
        failed: records.isError,
        retry: () => void records.refetch(),
    };
}
