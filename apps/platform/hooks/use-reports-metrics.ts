"use client";

import { useMemo } from "react";
import type { ReportOrder } from "@/lib/analytics/report-order-facts";
import {
    calculateStatusFlow,
    calculateKPIs,
    calculateContactAttempts,
    calculateCityPerformance,
    calculateRejectionReasons,
    calculateTimeAnalysis,
    calculateAttentionFlags,
    StatusFlowMetrics,
    KPIMetrics,
    ContactAttemptMetrics,
    CityPerformanceMetrics,
    RejectionReasonMetrics,
    TimeAnalysisMetrics,
    AttentionFlagMetrics,
} from "@/lib/analytics/reports-calculations";

export interface ReportsMetrics {
    statusFlow: StatusFlowMetrics[];
    kpis: KPIMetrics;
    contactAttempts: ContactAttemptMetrics[];
    cityPerformance: CityPerformanceMetrics[];
    rejectionReasons: RejectionReasonMetrics[];
    timeAnalysis: TimeAnalysisMetrics;
    attentionFlags: AttentionFlagMetrics[];
}

export interface DateRange {
    from: Date;
    to: Date;
}

/**
 * Metrics for the report's orders. `current` and `previous` are already split by
 * range (see splitReportOrders), so the numbers cover the whole range, not
 * whatever the shared orders list happened to load.
 */
export function useReportsMetrics(
    current: ReportOrder[],
    previous: ReportOrder[]
): ReportsMetrics {
    return useMemo(() => ({
        statusFlow: calculateStatusFlow(current),
        kpis: calculateKPIs(current, previous),
        contactAttempts: calculateContactAttempts(current),
        cityPerformance: calculateCityPerformance(current),
        rejectionReasons: calculateRejectionReasons(current),
        timeAnalysis: calculateTimeAnalysis(current),
        attentionFlags: calculateAttentionFlags(current),
    }), [current, previous]);
}
