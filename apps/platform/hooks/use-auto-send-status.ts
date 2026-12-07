"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { authedFetch } from "@/lib/authed-fetch";
import { autoSendStatsSchema, autoSendStatusSchema, type AutoSendStats, type AutoSendStatus } from "@/lib/auto-send-health";

/**
 * Whether the shop's automatic WhatsApp is really going out, and when the last
 * one did (api/settings/auto-send/status). Read with the orders page, so the
 * toolbar button can turn amber without being opened.
 */
export function useAutoSendStatus() {
    const { session, tenantId } = useAuth();
    const held = useSideReadsHeld();
    const token = session?.access_token ?? "";
    return useQuery({
        queryKey: ["settings", "auto-send-status", tenantId],
        enabled: token !== "" && !!tenantId && !held,
        staleTime: 2 * 60_000,
        queryFn: async (): Promise<AutoSendStatus> => {
            const res = await authedFetch("/api/settings/auto-send/status");
            if (!res.ok) throw new Error(`auto-send status failed: ${res.status}`);
            return autoSendStatusSchema.parse(await res.json());
        },
    });
}

/** Last 30 days per automatic message; read only while the panel is open. */
export function useAutoSendStats(open: boolean) {
    const { session, tenantId } = useAuth();
    const token = session?.access_token ?? "";
    return useQuery({
        queryKey: ["settings", "auto-send-stats", tenantId],
        enabled: open && token !== "" && !!tenantId,
        staleTime: 10 * 60_000,
        queryFn: async (): Promise<AutoSendStats> => {
            const res = await authedFetch("/api/settings/auto-send/stats");
            if (!res.ok) throw new Error(`auto-send stats failed: ${res.status}`);
            return autoSendStatsSchema.parse(await res.json());
        },
    });
}
