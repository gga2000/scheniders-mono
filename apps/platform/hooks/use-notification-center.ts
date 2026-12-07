// apps/platform/hooks/use-notification-center.ts
//
// What the bell shows around the feed (round 1 of the notification center,
// 7 Dec 2026): how many lines each kind and each person has
// (notification_facets), and the «يحتاجك» strip (notification_attention):
// what still needs someone, checked live, so a line leaves when the thing is
// fixed rather than when it is read.

import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { diag } from "@/lib/diag";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/components/providers/language-provider";
import { notificationKeys } from "@/hooks/use-notification-feed";
import { isNotificationKind, NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notification-kinds";

export interface KindCount {
    total: number;
    unread: number;
    /** The unread new orders' total in IQD; null for people who may not see money. */
    amount: number | null;
}

export interface ActorCount {
    /** actor_name as stored ("Automation", "Prime", a teammate's name). */
    name: string;
    total: number;
    unread: number;
}

export interface NotificationFacets {
    kinds: Record<NotificationKind, KindCount>;
    /** People behind new orders and changes, busiest first. */
    actors: ActorCount[];
}

const EMPTY_COUNT: KindCount = { total: 0, unread: 0, amount: null };

const emptyKinds = (): Record<NotificationKind, KindCount> =>
    Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, EMPTY_COUNT])) as Record<NotificationKind, KindCount>;

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Counts per kind and per person since `since` (ISO; null = the last 90 days). */
export function useNotificationFacets(since: string | null = null, enabled = true) {
    const { user } = useAuth();
    const held = useSideReadsHeld();
    const userId = user?.id;
    return useQuery({
        queryKey: [...notificationKeys.facets, userId, since],
        enabled: enabled && !!userId && !held,
        staleTime: 30_000,
        queryFn: async (): Promise<NotificationFacets> => {
            const { data, error } = await supabase.rpc("notification_facets", since ? { p_since: since } : {});
            if (error) throw error;
            const kinds = emptyKinds();
            const actors: ActorCount[] = [];
            for (const row of (data ?? []) as Record<string, unknown>[]) {
                if (row.facet === "kind" && isNotificationKind(row.key)) {
                    kinds[row.key] = {
                        total: num(row.total),
                        unread: num(row.unread),
                        amount: typeof row.amount === "number" ? row.amount : null,
                    };
                } else if (row.facet === "actor" && typeof row.key === "string") {
                    actors.push({ name: row.key, total: num(row.total), unread: num(row.unread) });
                }
            }
            actors.sort((a, b) => b.total - a.total);
            return { kinds, actors };
        },
    });
}

/** One line of the «يحتاجك» strip. */
export interface AttentionLine {
    /** The notification id, or "orders.waiting" for the live waiting-orders count. */
    key: string;
    type: string;
    /** The notification behind the line; null for "orders.waiting". */
    id: string | null;
    entity_type: string | null;
    entity_id: string | null;
    entity_label: string | null;
    payload: Record<string, unknown>;
    priority: string;
    created_at: string;
}

export const WAITING_ORDERS = "orders.waiting";

const toLine = (row: Record<string, unknown>): AttentionLine | null => {
    if (typeof row.key !== "string" || typeof row.type !== "string" || typeof row.created_at !== "string") return null;
    const str = (v: unknown) => (typeof v === "string" ? v : null);
    return {
        key: row.key,
        type: row.type,
        id: str(row.id),
        entity_type: str(row.entity_type),
        entity_id: str(row.entity_id),
        entity_label: str(row.entity_label),
        payload: row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
            ? (row.payload as Record<string, unknown>)
            : {},
        priority: str(row.priority) ?? "normal",
        created_at: row.created_at,
    };
};

/**
 * The waiting-orders line is counted live, with no notification behind it to
 * hide; × remembers what it said on this device, and it comes back once more
 * orders wait or the oldest one changes.
 */
const waitingStamp = (line: AttentionLine) => `${String(line.payload.count)}|${String(line.payload.oldest)}`;
const waitingStorageKey = (userId: string, tenantId: string) => `notifWaitingHidden:${userId}:${tenantId}`;

function readHiddenWaiting(userId: string | undefined, tenantId: string | null | undefined): string | null {
    if (!userId || !tenantId) return null;
    try {
        return localStorage.getItem(waitingStorageKey(userId, tenantId));
    } catch (err) {
        diag.warn("[notifications] localStorage unreadable — the waiting-orders line shows again", err);
        return null;
    }
}

/** The «يحتاجك» strip for the shop that is open. */
export function useNotificationAttention(enabled = true) {
    const { user, tenantId } = useAuth();
    const held = useSideReadsHeld();
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const userId = user?.id;
    const key = useMemo(() => [...notificationKeys.attention, userId, tenantId] as const, [userId, tenantId]);
    // What × hid, for this person in this shop; read again when either changes.
    const scope = userId && tenantId ? `${userId}:${tenantId}` : null;
    const [hidden, setHidden] = useState(() => ({ scope, stamp: readHiddenWaiting(userId, tenantId) }));
    if (hidden.scope !== scope) setHidden({ scope, stamp: readHiddenWaiting(userId, tenantId) });
    const hiddenWaiting = hidden.stamp;

    const query = useQuery({
        queryKey: key,
        enabled: enabled && !!userId && !!tenantId && !held,
        staleTime: 30_000,
        queryFn: async (): Promise<AttentionLine[]> => {
            const { data, error } = await supabase.rpc("notification_attention");
            if (error) throw error;
            return ((data ?? []) as Record<string, unknown>[])
                .map(toLine)
                .filter((l): l is AttentionLine => l !== null);
        },
    });

    const lines = useMemo(
        () => (query.data ?? []).filter((l) => l.key !== WAITING_ORDERS || waitingStamp(l) !== hiddenWaiting),
        [query.data, hiddenWaiting],
    );

    const dismiss = useMutation({
        onMutate: (line: AttentionLine) => {
            queryClient.setQueryData<AttentionLine[]>(key, (prev) => prev?.filter((l) => l.key !== line.key));
        },
        mutationFn: async (line: AttentionLine) => {
            if (!userId || !line.id) return;
            const now = new Date().toISOString();
            const { error } = await supabase.from("notification_user_state").upsert(
                { notification_id: line.id, user_id: userId, read_at: now, dismissed_at: now },
                { onConflict: "notification_id,user_id" },
            );
            if (error) throw error;
        },
        onError: (error) => {
            diag.warn(`[notifications] hiding a needs-you line failed: ${(error as Error).message}`);
            toast.error(t("notifications.dismissFailed", "Couldn't dismiss that notification"));
        },
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
        },
    });

    const hide = useCallback(
        (line: AttentionLine) => {
            if (line.key !== WAITING_ORDERS) {
                dismiss.mutate(line);
                return;
            }
            const stamp = waitingStamp(line);
            setHidden({ scope, stamp });
            if (!userId || !tenantId) return;
            try {
                localStorage.setItem(waitingStorageKey(userId, tenantId), stamp);
            } catch (err) {
                diag.warn("[notifications] localStorage unwritable — the waiting-orders line comes back next load", err);
            }
        },
        [dismiss, userId, tenantId, scope],
    );

    return { lines, isLoading: query.isLoading, hide };
}
