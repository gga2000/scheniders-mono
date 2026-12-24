"use client";

import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { reportError } from "@/lib/report-error";
import type { GuideEventRow } from "@/lib/merchant-guide/daily";
import { missingGuideEvents, type GuideEvent } from "@/lib/merchant-guide/events";

const recordedSchema = z.array(z.object({ event: z.string(), created_at: z.string() }));

export function guideEventsKey(tenantId: string, userId: string) {
    return ["merchant-guide-events", tenantId, userId] as const;
}

async function fetchRecorded(tenantId: string, userId: string): Promise<GuideEventRow[]> {
    const { data, error } = await supabase
        .from("merchant_guide_events")
        .select("event, created_at")
        .eq("tenant_id", tenantId)
        .eq("user_id", userId);
    if (error) throw error;
    return recordedSchema.parse(data);
}

/** This person's record: each step with the time it was first reached. */
export function useGuideEvents(tenantId: string | null, userId: string | null, enabled: boolean) {
    return useQuery({
        queryKey: guideEventsKey(tenantId ?? "", userId ?? ""),
        queryFn: () => fetchRecorded(tenantId ?? "", userId ?? ""),
        enabled: enabled && !!tenantId && !!userId,
        staleTime: Infinity,
    });
}

/**
 * Writes each guide step this person has reached, once, the first time
 * (lib/merchant-guide/events). Silent on purpose: the merchant sees nothing,
 * and a failed write never touches the guide. It is reported, and the step
 * is written on the next visit, because the list of reached steps is worked
 * out again from the real shop every time.
 */
/** `reached` must keep its identity between renders (useMemo), or every render re-checks. */
export function useGuideEventLog(tenantId: string | null, userId: string | null, enabled: boolean, reached: readonly GuideEvent[]): void {
    const queryClient = useQueryClient();
    const on = enabled && !!tenantId && !!userId;
    const recorded = useGuideEvents(tenantId, userId, enabled).data;
    // Steps already sent in this visit, so one that failed is not sent on every render.
    const sent = useRef(new Set<string>());

    useEffect(() => {
        if (!on || !tenantId || !userId || !recorded) return;
        const fresh = missingGuideEvents(
            reached,
            recorded.map((row) => row.event),
        ).filter((event) => !sent.current.has(`${tenantId}:${userId}:${event}`));
        if (fresh.length === 0) return;
        for (const event of fresh) sent.current.add(`${tenantId}:${userId}:${event}`);
        void supabase
            .from("merchant_guide_events")
            .upsert(
                fresh.map((event) => ({ tenant_id: tenantId, user_id: userId, event })),
                { onConflict: "tenant_id,user_id,event", ignoreDuplicates: true },
            )
            .then(({ error }) => {
                if (error) {
                    reportError(error, { tags: { area: "merchant-guide-events" } });
                    return;
                }
                const created_at = new Date().toISOString();
                queryClient.setQueryData(guideEventsKey(tenantId, userId), (old: GuideEventRow[] | undefined) => [
                    ...(old ?? []),
                    ...fresh.map((event) => ({ event, created_at })),
                ]);
            });
    }, [on, tenantId, userId, recorded, reached, queryClient]);
}
