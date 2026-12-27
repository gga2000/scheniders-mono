"use client";

import { useEffect, useEffectEvent } from "react";
import { useDashboardMetricsQuery } from "@/hooks/use-dashboard-metrics-query";
import { useHydrated } from "@/hooks/use-sidebar-collapsed";
import { DASHBOARD_EVENTS, useTrackEvent, type TrackedEvent } from "@/lib/analytics/track-event";
import { perfTrace } from "@/lib/perf-trace";

/**
 * What Home records about itself on either screen: that it was opened, when its
 * first real (non-skeleton) figures are on screen, and each failure to load them
 * that a merchant sees (OBS-D1).
 */
export function useHomeTracking(isMobile: boolean): void {
    const { data, errorUpdatedAt: failedAt } = useDashboardMetricsQuery("all");
    const track = useTrackEvent();
    const record = useEffectEvent((event: TrackedEvent) => track(event, { is_mobile: isMobile }));
    const shown = useHydrated() && data !== undefined;

    useEffect(() => {
        if (!shown) return;
        // First-wins, and it auto-emits the critical-path summary to the console.
        perfTrace.mark("dashboard:first-paint");
        record(DASHBOARD_EVENTS.opened);
    }, [shown]);

    useEffect(() => {
        if (failedAt) record(DASHBOARD_EVENTS.metricsFailed);
    }, [failedAt]);
}
