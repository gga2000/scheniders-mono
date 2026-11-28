import { useEffect, useRef, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { tenantPresenceTopic } from "@/lib/chat/topics";
import { diag } from "@/lib/diag";
import { usePresenceStore } from "@/store/use-presence-store";

export type PresenceStatus = "online" | "idle" | "away";

export type TenantPresenceUser = {
    id: string;
    display_name: string;
    avatar_url?: string;
    role: string;
    online_at: string;
    activity?: string;       // e.g. "Order #7224"
    status: PresenceStatus;
    custom_emoji?: string;
    custom_text?: string;
};

const IDLE_MS = 5 * 60 * 1000;
const AWAY_MS = 15 * 60 * 1000;

/**
 * Owns the shop's one live presence channel: tracks me and publishes who is
 * online into usePresenceStore. Mount exactly once (ChatRuntime); everything
 * else reads the store, since a second channel on the same topic/key makes
 * presence flicker.
 */
export function useTenantPresence(activity?: string) {
    const { user, profile, tenantId } = useAuth();
    const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
    const subscribedRef = useRef(false);
    const activityRef = useRef(activity);
    activityRef.current = activity;
    const lastActiveRef = useRef<number>(Date.now());

    const buildPayload = useCallback((): TenantPresenceUser => {
        const idleFor = Date.now() - lastActiveRef.current;
        const status: PresenceStatus = idleFor > AWAY_MS ? "away" : idleFor > IDLE_MS ? "idle" : "online";
        return {
            id: user!.id,
            display_name: profile?.display_name || user!.email?.split("@")[0] || "User",
            avatar_url: profile?.avatar_url ?? undefined,
            role: profile?.role || "member",
            online_at: new Date().toISOString(),
            activity: activityRef.current,
            status,
        };
    }, [user, profile]);

    // Always hold the latest buildPayload so the subscribe/activity effects can
    // read fresh payloads without listing buildPayload in their deps. A `profile`
    // object-identity change (e.g. on token refresh) would otherwise tear down
    // and rebuild the whole presence channel.
    const buildPayloadRef = useRef(buildPayload);
    buildPayloadRef.current = buildPayload;

    useEffect(() => {
        if (!user?.id || !tenantId) return;
        const channel = supabase.channel(tenantPresenceTopic(tenantId), {
            config: { presence: { key: user.id }, private: true },
        });
        channelRef.current = channel;

        channel
            .on("presence", { event: "sync" }, () => {
                const state = channel.presenceState<TenantPresenceUser>();
                const users = Object.values(state).flat() as TenantPresenceUser[];
                const unique = Array.from(new Map(users.map((u) => [u.id, u])).values());
                unique.sort((a, b) => new Date(b.online_at).getTime() - new Date(a.online_at).getTime());
                usePresenceStore.getState().setUsers(unique);
            })
            .subscribe(async (status, err) => {
                if (status === "SUBSCRIBED") {
                    subscribedRef.current = true;
                    await channel.track(buildPayloadRef.current());
                } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    subscribedRef.current = false;
                    diag.warn(`[chat] presence channel ${status}${err ? ` ${err.message}` : ""}`);
                }
            });

        const markActive = () => { lastActiveRef.current = Date.now(); };
        const onVisible = () => {
            if (document.visibilityState === "visible") { markActive(); channel.track(buildPayloadRef.current()); }
        };
        window.addEventListener("mousemove", markActive, { passive: true });
        window.addEventListener("keydown", markActive);
        document.addEventListener("visibilitychange", onVisible);

        // re-track every 60s so idle status + activity stay fresh
        const interval = setInterval(() => { channel.track(buildPayloadRef.current()); }, 60_000);

        return () => {
            clearInterval(interval);
            window.removeEventListener("mousemove", markActive);
            window.removeEventListener("keydown", markActive);
            document.removeEventListener("visibilitychange", onVisible);
            subscribedRef.current = false;
            // removeChannel (not just unsubscribe) so the instance leaves
            // client.channels and the next mount builds a fresh one.
            supabase.removeChannel(channel);
            channelRef.current = null;
            usePresenceStore.getState().setUsers([]);
        };
    }, [user?.id, tenantId]);

    // push a new activity label without re-subscribing (only once joined)
    useEffect(() => {
        if (channelRef.current && subscribedRef.current) channelRef.current.track(buildPayloadRef.current());
    }, [activity]);
}

/** Teammates online right now, without me. Reads the store; opens no channel. */
export function useOnlineTeammates(): TenantPresenceUser[] {
    const { user } = useAuth();
    const users = usePresenceStore((s) => s.users);
    return useMemo(() => users.filter((u) => u.id !== user?.id), [users, user?.id]);
}
