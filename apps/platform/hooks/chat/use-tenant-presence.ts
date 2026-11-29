import { useEffect, useRef, useCallback, useMemo } from "react";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { useTenantMembers, type TenantMember } from "@/hooks/chat/use-tenant-members";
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

/** The part of a teammate's presence payload readers use: what only their own browser knows. */
const presenceMetaSchema = z.object({
    id: z.string(),
    online_at: z.string(),
    status: z.enum(["online", "idle", "away"]).catch("online"),
    activity: z.string().max(120).optional().catch(undefined),
});

/** The presence channel's state: every presence key with the payloads tracked under it. */
export type PresenceState = Record<string, readonly unknown[]>;

/**
 * Who is online, as the team list knows them. Each teammate's browser builds
 * its own payload AND picks its own presence key (Supabase Realtime does not
 * tie the key to the signed-in user), so neither is proof of who is there.
 * An entry counts only when its payload id equals its key and the key is an
 * active member of the shop, and the name, photo and role shown are the team
 * list's, never the payload's. That stops a member posing under a made-up
 * name or role, or as someone outside the team. It cannot stop a member
 * tracking under a colleague's key, which makes that real colleague look
 * online (with their real name; a tap messages the real colleague). Only
 * status and activity come from the payload. One person with several tabs
 * is shown once, from their freshest tab. Newest first.
 */
export function onlineMembers(state: PresenceState, members: readonly TenantMember[]): TenantPresenceUser[] {
    const byId = new Map(members.map((m) => [m.user_id, m]));
    const freshest = new Map<string, z.infer<typeof presenceMetaSchema>>();
    for (const [key, metas] of Object.entries(state)) {
        if (!byId.has(key)) continue;
        for (const raw of metas) {
            const meta = presenceMetaSchema.safeParse(raw);
            if (!meta.success || meta.data.id !== key) continue;
            const seen = freshest.get(key);
            if (!seen || Date.parse(meta.data.online_at) > Date.parse(seen.online_at)) freshest.set(key, meta.data);
        }
    }
    const users: TenantPresenceUser[] = [];
    for (const [id, meta] of freshest) {
        const member = byId.get(id);
        if (!member) continue;
        users.push({
            id,
            display_name: member.display_name,
            avatar_url: member.avatar_url ?? undefined,
            role: member.role,
            online_at: meta.online_at,
            activity: meta.activity,
            status: meta.status,
        });
    }
    return users.sort((a, b) => (Date.parse(b.online_at) || 0) - (Date.parse(a.online_at) || 0));
}

/**
 * Owns the shop's one live presence channel: tracks me and publishes who is
 * online into usePresenceStore. Mount exactly once (ChatRuntime); everything
 * else reads the store, since a second channel on the same topic/key makes
 * presence flicker.
 *
 * A support look-only view never joins: staff looking at a shop must not
 * show up online in that shop's team chat. The auth provider publishes the
 * tenant before it knows whether the sign-in is look-only, so the channel
 * waits for the tenant's access read: profileLoaded turns true in the same
 * render as supportView. It also needs a role in the tenant, because a
 * failed access read ends loading too, with no role and no look-only flag.
 */
export function useTenantPresence(activity?: string) {
    const { user, profile, tenantId, supportView, profileLoaded, role } = useAuth();
    const canJoin = profileLoaded && role !== null && supportView === null;
    const { data: members } = useTenantMembers();
    const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
    // The channel's last state and the team list, kept apart so either one
    // changing republishes who is online.
    const stateRef = useRef<PresenceState>({});
    const membersRef = useRef<readonly TenantMember[]>([]);
    const publish = useCallback(() => {
        usePresenceStore.getState().setUsers(onlineMembers(stateRef.current, membersRef.current));
    }, []);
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
        membersRef.current = members ?? [];
        publish();
    }, [members, publish]);

    useEffect(() => {
        if (!user?.id || !tenantId || !canJoin) return;
        const channel = supabase.channel(tenantPresenceTopic(tenantId), {
            config: { presence: { key: user.id }, private: true },
        });
        channelRef.current = channel;

        channel
            .on("presence", { event: "sync" }, () => {
                stateRef.current = channel.presenceState();
                publish();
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
            stateRef.current = {};
            usePresenceStore.getState().setUsers([]);
        };
    }, [user?.id, tenantId, canJoin, publish]);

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
