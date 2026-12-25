"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useGuideProgress } from "@/components/merchant-guide/use-merchant-guide-data";
import { useGuideEvents } from "@/components/merchant-guide/use-guide-event-log";
import { useTenant } from "@/hooks/use-tenant";
import { dayBriefSchema, writeBriefDay, type DayBriefFacts } from "@/lib/day-brief/brief";
import { DAILY_EVENTS, DAILY_STEPS } from "@/lib/merchant-guide/daily";
import { inRunningTrial } from "@/lib/merchant-guide/running-trial";
import { reportError } from "@/lib/report-error";
import { supabase } from "@/lib/supabase";

const FRESH_MS = 60_000;

const dayBriefKey = (tenantId: string, userId: string, day: string) => ["day-brief", tenantId, userId, day] as const;

async function readDayBrief(tenantId: string): Promise<DayBriefFacts> {
    const { data, error } = await supabase.rpc("get_day_brief", { p_tenant_id: tenantId });
    if (error) throw error;
    return dayBriefSchema.parse(data);
}

export function useDayBriefFacts(tenantId: string, userId: string, day: string, enabled: boolean) {
    return useQuery({
        queryKey: dayBriefKey(tenantId, userId, day),
        queryFn: () => readDayBrief(tenantId),
        enabled,
        staleTime: FRESH_MS,
    });
}

/** Remembers that this person had the day's card: on the device at once, and in the database for their other devices. */
export function useMarkBriefSeen(tenantId: string, userId: string, day: string): () => void {
    const queryClient = useQueryClient();
    return useCallback(() => {
        writeBriefDay(tenantId, userId, day);
        queryClient.setQueryData(dayBriefKey(tenantId, userId, day), (old: DayBriefFacts | undefined) => old && { ...old, seen: true });
        void supabase.rpc("mark_day_brief_seen", { p_tenant_id: tenantId }).then(({ error }) => {
            if (error) reportError(error, { tags: { area: "day-brief" } });
        });
    }, [queryClient, tenantId, userId, day]);
}

/**
 * The trial's own daily card has this morning (one card a morning): the owner
 * of a shop in its free week with setup or a daily step still to do. True too
 * while that is not known yet.
 */
export function useTrialStepsFirst(tenantId: string, userId: string, role: string, enabled: boolean): boolean {
    const { data: tenant } = useTenant();
    const trialOwner = enabled && role === "admin" && inRunningTrial(tenant);
    const progress = useGuideProgress(tenantId, userId, trialOwner).data;
    const events = useGuideEvents(tenantId, userId, trialOwner).data;
    if (tenant === undefined) return true;
    if (!trialOwner) return false;
    if (progress === undefined || events === undefined) return true;
    if (!progress?.foundation_done_at) return true;
    if (progress.phases.list_hidden_at) return false;
    const done = new Set(events.map((row) => row.event));
    // Opening the shop is the setup itself, checked above.
    return DAILY_STEPS.some((step) => step !== "open" && !done.has(DAILY_EVENTS[step]));
}
