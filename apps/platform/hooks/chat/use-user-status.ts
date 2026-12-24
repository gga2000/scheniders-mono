import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";

const HEARTBEAT_MS = 60_000;

/**
 * Heartbeat last_seen on an interval + when the tab is hidden / unloaded.
 * Call once high in the tree. Mirrors the interval/cleanup pattern in
 * use-tenant-presence.ts.
 */
export function useLastSeenHeartbeat() {
    const { user, tenantId } = useAuth();
    const userId = user?.id;

    useEffect(() => {
        if (!userId || !tenantId) return;

        const beat = () => {
            const now = new Date().toISOString();
            // Fire-and-forget upsert; a failed heartbeat must not crash the app.
            void supabase
                .from("chat_user_status")
                .upsert({
                    user_id: userId,
                    tenant_id: tenantId,
                    last_seen_at: now,
                    updated_at: now,
                });
        };

        // Beat immediately so last_seen is fresh on mount, then on an interval.
        beat();
        const interval = setInterval(beat, HEARTBEAT_MS);

        const onVisibility = () => {
            if (document.visibilityState === "hidden") beat();
        };
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("beforeunload", beat);

        return () => {
            clearInterval(interval);
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("beforeunload", beat);
        };
    }, [userId, tenantId]);
}
