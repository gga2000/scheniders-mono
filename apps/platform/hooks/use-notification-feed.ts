// apps/platform/hooks/use-notification-feed.ts
//
// The unified notification feed. Replaces the split between
// `useOrderActivityNotifications` (tenant-wide order activity) and the feed half
// of `useMentionNotifications` (per-recipient chat mentions): both are rows in
// `notifications` now, distinguished by `category`.
//
// Reads go through the `notification_feed` RPC rather than a view. The RPC
// resolves the tenant list and the user's watermark ONCE into locals, which is
// what let the query drop from 506ms (sequential scan over every row) to ~10ms,
// and it takes a `before` cursor so the feed can page past the first screen.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
    type InfiniteData,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { sideRead } from "@/lib/side-read";
import { diag } from "@/lib/diag";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/components/providers/language-provider";
import { useNotificationChime } from "@/hooks/use-notification-chime";
import { countBellUnread, FEED_PAGE_SIZE } from "@/lib/notification-feed-sections";
import { isNotificationKind, notificationKind, type NotificationKind } from "@/lib/notification-kinds";
import { PHOTOS_READY, READY_PHOTOS_PATH } from "@/lib/product-photos/links";
import { parseOrderEdit, type OrderEdit } from "@/lib/order-edit";

export type NotificationCategory =
    | "orders"
    | "chat"
    | "inventory"
    | "delivery"
    | "finance"
    | "customer"
    | "team"
    /** Our support team answered or closed the merchant's support chat. */
    | "support"
    | "system";

/**
 * What the feed lists: everything, a kind (the bell's buttons, see
 * lib/notification-kinds.ts), or the older single-purpose lists the chat
 * mentions hook still reads ("mentions", "unread", "prime").
 */
export type NotificationFilter = "all" | "unread" | "mentions" | "prime" | NotificationKind;

/** The order a line is about, as it stands now (order lines only). */
export interface FeedOrder {
    customer: string | null;
    city: string | null;
    /** IQD, whole. The order's price, shown as on the order card. */
    total: number | null;
    /** The first item's name. */
    item: string | null;
    /** The first item's quantity. */
    qty: number;
    /** How many item lines the order has. */
    lines: number;
    image: string | null;
    /** orders.source: storefront, whatsapp, manual... */
    source: string | null;
    /** Where the order is now (it may have moved on since the line). */
    status: string | null;
    /** For an edit line: what changed, from the order's history. */
    edit: OrderEdit | null;
}

/** One request to the feed: a kind, and the drawer's narrowing. */
export interface FeedQuery {
    filter?: NotificationFilter;
    /** Only lines by this person (actor_name as stored). */
    actor?: string | null;
    /** Order number, customer name, or 4+ phone digits. */
    search?: string;
    /** ISO time: only lines since then. */
    since?: string | null;
    /** Only unread lines, with any kind. */
    unreadOnly?: boolean;
}

export interface FeedNotification {
    id: string;
    /** Dotted event name, e.g. "order.status_changed", "chat.mention". */
    type: string;
    category: NotificationCategory;
    actor_name: string | null;
    actor_avatar: string | null;
    entity_type: string | null;
    entity_id: string | null;
    /** What the reader recognises the subject by, e.g. "#7388". */
    entity_label: string | null;
    payload: Record<string, unknown>;
    priority: string;
    group_key: string | null;
    created_at: string;
    is_read: boolean;
    /** Which of the bell's buttons it belongs to (public.notification_kind). */
    kind: NotificationKind;
    order: FeedOrder | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const notificationKeys = {
    all: ["notifications"] as const,
    feed: (userId: string | undefined, query: Required<FeedQuery>) =>
        ["notifications", "feed", userId, query.filter, query.actor, query.search, query.since, query.unreadOnly] as const,
    unread: (userId: string | undefined) =>
        ["notifications", "unread", userId] as const,
    /** Counts per kind and person (use-notification-center.ts). */
    facets: ["notifications", "facets"] as const,
    /** The «يحتاجك» strip (use-notification-center.ts). */
    attention: ["notifications", "attention"] as const,
};

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function toFeedOrder(row: Record<string, unknown>): FeedOrder | null {
    if (row.entity_type !== "order") return null;
    const order: FeedOrder = {
        customer: text(row.order_customer),
        city: text(row.order_city),
        total: num(row.order_total),
        item: text(row.order_item),
        qty: num(row.order_item_qty) ?? 1,
        lines: num(row.order_item_lines) ?? 0,
        image: text(row.order_item_image),
        source: text(row.order_source),
        status: text(row.order_status),
        edit: parseOrderEdit(row.order_edit),
    };
    // The order is gone (deleted, another shop's id): nothing to show.
    return order.customer || order.item || order.total !== null ? order : null;
}

function toFeedNotification(row: Record<string, unknown>): FeedNotification | null {
    const id = row.id;
    const created = row.created_at;
    if (typeof id !== "string" || typeof created !== "string") return null;
    return {
        id,
        type: typeof row.type === "string" ? row.type : "unknown",
        category: (typeof row.category === "string"
            ? row.category
            : "system") as NotificationCategory,
        actor_name: typeof row.actor_name === "string" ? row.actor_name : null,
        actor_avatar: typeof row.actor_avatar === "string" ? row.actor_avatar : null,
        entity_type: typeof row.entity_type === "string" ? row.entity_type : null,
        entity_id: typeof row.entity_id === "string" ? row.entity_id : null,
        entity_label: typeof row.entity_label === "string" ? row.entity_label : null,
        payload:
            row.payload && typeof row.payload === "object"
                ? (row.payload as Record<string, unknown>)
                : {},
        priority: typeof row.priority === "string" ? row.priority : "normal",
        group_key: typeof row.group_key === "string" ? row.group_key : null,
        created_at: created,
        is_read: row.is_read === true,
        kind: isNotificationKind(row.kind)
            ? row.kind
            : notificationKind(typeof row.type === "string" ? row.type : "", typeof row.category === "string" ? row.category : ""),
        order: toFeedOrder(row),
    };
}

const toFeedPage = (rows: Record<string, unknown>[]): FeedNotification[] =>
    rows.map(toFeedNotification).filter((n): n is FeedNotification => n !== null);

/** The bell as it opens: every kind, no search and no filter. */
const isPlainFeed = (q: Required<FeedQuery>): boolean =>
    q.filter === "all" && !q.actor && !q.search && !q.since && !q.unreadOnly;

export interface NotificationFeedOptions {
    /**
     * False while the panel is open. A live feed that re-sorts under the cursor
     * is unreadable, so arrivals are counted and held behind a "show new" pill
     * instead of being spliced into the list someone is reading.
     */
    live?: boolean;
    /**
     * The dropdown mounts twice (desktop and mobile bars, both present even when
     * one is CSS-hidden). Only one instance may make a sound, or every
     * notification arrives as a double beat.
     */
    sound?: boolean;
}

/**
 * The locale last written to notification_settings, per user and tenant. The
 * feed hook runs in every mounted notifications dropdown (the top bar mounts
 * more than one), and it wrote the locale on each mount of each: two writes on
 * every page load for a value that almost never changes. Now a value is
 * written once per page load, and not at all when this device already wrote
 * it (remembered in localStorage).
 */
const syncedLocales = new Map<string, string>();
const localeStorageKey = (scope: string) => `notificationLocale:${scope}`;

function localeAlreadySynced(scope: string, locale: string): boolean {
    if (syncedLocales.get(scope) === locale) return true;
    try {
        if (localStorage.getItem(localeStorageKey(scope)) === locale) {
            syncedLocales.set(scope, locale);
            return true;
        }
    } catch (err) {
        diag.warn("[notifications] localStorage unreadable — syncing the locale once per page load", err);
    }
    return false;
}

function rememberSyncedLocale(scope: string, locale: string): void {
    try {
        localStorage.setItem(localeStorageKey(scope), locale);
    } catch (err) {
        diag.warn("[notifications] localStorage unwritable — the locale will be synced again next load", err);
    }
}

/** Tests: forget what this page load has written. */
export function resetLocaleSyncForTests(): void {
    syncedLocales.clear();
}

export function useNotificationFeed(
    query: NotificationFilter | FeedQuery = "all",
    { live = true, sound = false }: NotificationFeedOptions = {},
) {
    const { user, profile, tenantId } = useAuth();
    const { t, language } = useLanguage();
    const queryClient = useQueryClient();
    const router = useRouter();
    const userId = user?.id;
    const asked: FeedQuery = typeof query === "string" ? { filter: query } : query;
    const feedQuery: Required<FeedQuery> = {
        filter: asked.filter ?? "all",
        actor: asked.actor ?? null,
        search: asked.search?.trim() ?? "",
        since: asked.since ?? null,
        unreadOnly: asked.unreadOnly ?? false,
    };
    const feedKey = notificationKeys.feed(userId, feedQuery);
    const unreadKey = notificationKeys.unread(userId);
    const me = profile?.display_name ?? null;

    // Per-instance channel name: the dropdown mounts in both the desktop and the
    // mobile top bar, and StrictMode double-invokes effects — a static name made
    // realtime-js dedupe to one channel and reject the second `.on()`.
    const instanceId = useId();

    // Read inside the realtime callback; a ref keeps the subscription from being
    // torn down and rebuilt whenever the profile loads.
    const actorNameRef = useRef<string | null>(null);
    actorNameRef.current = profile?.display_name ?? null;
    const held = useSideReadsHeld();

    const {
        data,
        isLoading,
        isLoadingError,
        refetch,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
    } = useInfiniteQuery({
        queryKey: feedKey,
        enabled: !!userId && !!tenantId && !held,
        staleTime: 30_000,
        initialPageParam: null as string | null,
        queryFn: async ({ pageParam }): Promise<FeedNotification[]> => {
            // What every page load asks for goes with the other small reads.
            if (tenantId && pageParam === null && isPlainFeed(feedQuery)) {
                return toFeedPage(await sideRead("notificationFeed", tenantId));
            }
            const { data: rows, error } = await supabase.rpc("notification_feed", {
                p_limit: FEED_PAGE_SIZE,
                p_before: pageParam ?? undefined,
                p_filter: feedQuery.filter,
                ...(feedQuery.actor ? { p_actor: feedQuery.actor } : {}),
                ...(feedQuery.search ? { p_search: feedQuery.search } : {}),
                ...(feedQuery.since ? { p_since: feedQuery.since } : {}),
                ...(feedQuery.unreadOnly ? { p_unread: true } : {}),
            });
            if (error) throw error;
            return toFeedPage((rows ?? []) as unknown as Record<string, unknown>[]);
        },
        // The cursor is the oldest row we've seen; a short page means the end.
        getNextPageParam: (lastPage) =>
            lastPage.length < FEED_PAGE_SIZE
                ? undefined
                : lastPage[lastPage.length - 1]?.created_at ?? undefined,
    });

    const notifications = useMemo(
        () => data?.pages.flat() ?? [],
        [data],
    );

    // Counted server-side: deriving it from the loaded pages would silently cap
    // the badge at the page size once paging exists.
    const { data: unreadCount = 0 } = useQuery({
        queryKey: unreadKey,
        enabled: !!userId && !!tenantId && !held,
        staleTime: 30_000,
        queryFn: async (): Promise<number> => (tenantId ? sideRead("notificationUnread", tenantId) : 0),
    });

    /**
     * Record which language this person reads. The in-app feed renders in the
     * browser's language, but push copy is composed server-side in the edge
     * function, which has no other way to know — so it would otherwise go out in
     * English to everyone.
     */
    useEffect(() => {
        if (!userId || !tenantId || held) return;
        if (language !== "ar" && language !== "en") return;
        const scope = `${userId}:${tenantId}`;
        if (localeAlreadySynced(scope, language)) return;
        // Claimed before the request, so a second mount in the same render
        // does not write too; released on failure so a later mount retries.
        syncedLocales.set(scope, language);
        void (async () => {
            const { error } = await supabase.from("notification_settings").upsert(
                { user_id: userId, tenant_id: tenantId, locale: language },
                { onConflict: "user_id,tenant_id" },
            );
            if (error) {
                if (syncedLocales.get(scope) === language) syncedLocales.delete(scope);
                diag.warn(`[notifications] locale sync failed: ${error.message}`);
                return;
            }
            rememberSyncedLocale(scope, language);
        })();
    }, [userId, tenantId, language, held]);

    const invalidateAll = useCallback(() => {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    }, [queryClient]);

    // The bell's number, the buttons' counts and the «يحتاجك» strip all move
    // when a line is read or hidden.
    const invalidateUnread = useCallback(() => {
        void queryClient.invalidateQueries({ queryKey: unreadKey });
        void queryClient.invalidateQueries({ queryKey: notificationKeys.facets });
        void queryClient.invalidateQueries({ queryKey: notificationKeys.attention });
    }, [queryClient, unreadKey]);

    // Held arrivals. `heldRef` records that something changed at all (an edit or
    // a dismissal elsewhere, not just an insert); `pendingCount` is what the
    // pill shows, so it only counts genuinely new entries.
    const [pendingCount, setPendingCount] = useState(0);
    const heldRef = useRef(false);
    const liveRef = useRef(live);
    liveRef.current = live;

    const chime = useNotificationChime();
    const soundRef = useRef(sound);
    soundRef.current = sound;

    const refresh = useCallback(() => {
        heldRef.current = false;
        setPendingCount(0);
        invalidateAll();
    }, [invalidateAll]);

    // Closing the panel releases whatever was held while it was open.
    useEffect(() => {
        if (live && heldRef.current) refresh();
    }, [live, refresh]);

    useEffect(() => {
        if (!userId || !tenantId) return;
        const channel = supabase
            .channel(`notifications:${userId}:${instanceId}`)
            .on(
                "postgres_changes",
                // The tenant filter runs in Realtime before the per-row RLS check,
                // so other shops' notifications are never evaluated for this tab
                // (Realtime polling was the DB's top consumer, audit R1 speed #6).
                { event: "*", schema: "public", table: "notifications", filter: `tenant_id=eq.${tenantId}` },
                (payload) => {
                    if (liveRef.current) {
                        invalidateAll();
                    } else {
                        // The badge stays honest even while the list is frozen.
                        heldRef.current = true;
                        invalidateUnread();
                        if (payload.eventType === "INSERT") setPendingCount((c) => c + 1);
                    }

                    // F2. Something urgent shouldn't wait for someone to open the
                    // bell. RLS already filtered this event to what this user may
                    // see, so anything arriving here is theirs.
                    if (payload.eventType !== "INSERT") return;
                    const row = payload.new as Record<string, unknown> | null;
                    if (!row) return;

                    // A shop did something on its own page: the wholesale pages and the menu's number read it again.
                    if (typeof row.type === "string" && row.type.startsWith("wholesale.")) void queryClient.invalidateQueries({ queryKey: ["wholesale", tenantId] });

                    // Don't announce someone's own action back at them.
                    const isOwnAction =
                        typeof row.actor_name === "string"
                        && row.actor_name === actorNameRef.current;

                    if (soundRef.current) {
                        chime({
                            category: typeof row.category === "string" ? row.category : "system",
                            isOwnAction,
                            type: typeof row.type === "string" ? row.type : "",
                            payload: isRecord(row.payload) ? row.payload : {},
                        });
                    }

                    // He asked for them and went on with something else. The photo page shows them by itself.
                    if (row.type === PHOTOS_READY && soundRef.current && !window.location.pathname.startsWith("/products/photos")) {
                        toast.success(t("photos.told.title"), {
                            description: typeof row.entity_label === "string" ? row.entity_label : undefined,
                            duration: 12_000,
                            action: { label: t("photos.told.open"), onClick: () => router.push(READY_PHOTOS_PATH) },
                        });
                        return;
                    }

                    if (row.priority !== "urgent" || isOwnAction) return;
                    toast.warning(
                        t("notifications.urgentToast", "Something needs attention"),
                        typeof row.entity_label === "string" ? row.entity_label : undefined,
                    );
                },
            )
            .subscribe((status, err) => {
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    diag.warn(
                        `[notifications] channel ${status}${err ? ` ${err.message}` : ""}`,
                    );
                }
            });
        return () => {
            void supabase.removeChannel(channel);
        };
    }, [userId, tenantId, instanceId, invalidateAll, invalidateUnread, chime, t, router]);

    /**
     * Acting on a row edits the loaded pages in place. Refetching instead would
     * re-run every page the reader has scrolled through and rebuild the list
     * under their cursor, which is exactly the churn the freeze is there to
     * prevent — and the outcome of these two mutations is already known.
     */
    /**
     * Edits the loaded pages and lowers the bell by what the edit cleared.
     * The bell only counts lines that need someone, new orders and team lines
     * (lib/notification-kinds.ts), so reading a status change leaves it.
     */
    const patchFeed = useCallback(
        (fn: (n: FeedNotification) => FeedNotification | null) => {
            const current = queryClient.getQueryData<InfiniteData<FeedNotification[], string | null>>(feedKey);
            if (!current) return;
            const before = countBellUnread(current.pages.flat(), me);
            const next = {
                ...current,
                pages: current.pages.map((page) =>
                    page.map(fn).filter((n): n is FeedNotification => n !== null),
                ),
            };
            queryClient.setQueryData(feedKey, next);
            const cleared = before - countBellUnread(next.pages.flat(), me);
            if (cleared > 0) {
                queryClient.setQueryData<number>(unreadKey, (c) => Math.max(0, (c ?? 0) - cleared));
            }
        },
        [queryClient, feedKey, unreadKey, me],
    );

    const markRead = useMutation({
        onMutate: (ids: string[]) => {
            const set = new Set(ids);
            patchFeed((n) => (set.has(n.id) ? { ...n, is_read: true } : n));
        },
        mutationFn: async (ids: string[]) => {
            if (!userId || ids.length === 0) return;
            const now = new Date().toISOString();
            const { error } = await supabase.from("notification_user_state").upsert(
                ids.map((id) => ({ notification_id: id, user_id: userId, read_at: now })),
                { onConflict: "notification_id,user_id" },
            );
            if (error) throw error;
        },
        onError: (error) => {
            diag.warn(`[notifications] mark read failed: ${(error as Error).message}`);
            toast.error(t("notifications.markReadFailed", "Couldn't mark as read"));
            // The optimistic edit was wrong; put the server's answer back.
            invalidateAll();
        },
        onSettled: invalidateUnread,
    });

    const dismissOne = useMutation({
        onMutate: (ids: string[]) => {
            const set = new Set(ids);
            patchFeed((n) => (set.has(n.id) ? null : n));
        },
        mutationFn: async (ids: string[]) => {
            if (!userId || ids.length === 0) return;
            const now = new Date().toISOString();
            const { error } = await supabase.from("notification_user_state").upsert(
                ids.map((id) => ({ notification_id: id, user_id: userId, read_at: now, dismissed_at: now })),
                { onConflict: "notification_id,user_id" },
            );
            if (error) throw error;
        },
        onError: (error) => {
            diag.warn(`[notifications] dismiss failed: ${(error as Error).message}`);
            toast.error(t("notifications.dismissFailed", "Couldn't dismiss that notification"));
            // The row is gone from the list but not from the server; put it back.
            invalidateAll();
        },
        onSettled: invalidateUnread,
    });

    /**
     * Bulk actions set a per-user watermark server-side. Acting on the loaded
     * page only would clear one screen of a long backlog; stamping the time in
     * the browser would let a fast clock swallow genuinely new notifications.
     */
    const bulk = useMutation({
        mutationFn: async (op: "clear" | "read") => {
            const { error } = await supabase.rpc(
                op === "clear" ? "clear_notification_feed" : "mark_notifications_read",
            );
            if (error) throw error;
        },
        onError: (error, op) => {
            diag.warn(`[notifications] ${op} failed: ${(error as Error).message}`);
            toast.error(
                op === "clear"
                    ? t("notifications.clearFailed", "Couldn't clear notifications")
                    : t("notifications.markReadFailed", "Couldn't mark as read"),
            );
        },
        onSettled: invalidateAll,
    });

    return {
        notifications,
        unreadCount,
        /** Arrivals held back while the panel is open. */
        pendingCount,
        /** Pull the held arrivals in — and whatever else changed meanwhile. */
        refresh,
        isLoading,
        /** The first page did not arrive: nothing is known, so nothing may read as empty. */
        failed: isLoadingError,
        retry: () => void refetch(),
        hasMore: !!hasNextPage,
        isLoadingMore: isFetchingNextPage,
        loadMore: () => void fetchNextPage(),
        /** One id, or every id of a grouped line (an hour of status changes). */
        markAsRead: (ids: string | string[]) => markRead.mutate(typeof ids === "string" ? [ids] : ids),
        dismiss: (ids: string | string[]) => dismissOne.mutate(typeof ids === "string" ? [ids] : ids),
        markAllAsRead: () => bulk.mutate("read"),
        clearAll: () => bulk.mutate("clear"),
    };
}
