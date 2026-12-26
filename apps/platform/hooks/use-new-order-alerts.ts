"use client";

import { useEffect, useId, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { showArrival } from "@/components/orders/liquid/arrivals";
import { warmLiquid } from "@/components/orders/liquid/loaded";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { notificationService } from "@/lib/notification-service";
import { whenPageQuiet } from "@/lib/page-quiet";
import { formatIQD } from "@/lib/utils";
import { diag } from "@/lib/diag";
import { DASHBOARD_KEY } from "@/lib/analytics/dashboard-metrics-read";
import { shopDayKey } from "@/lib/goals/shop-day";
import { useArrivedOrders } from "@/store/use-arrived-orders";

/** The part of a realtime INSERT payload the alert reads. */
const NewOrderRowSchema = z.object({
    id: z.string().nullish(),
    order_id: z.string(),
    customer_name: z.string().nullish(),
    city: z.string().nullish(),
    price: z.coerce.number().nullish(),
    delivery_fee: z.coerce.number().nullish(),
    status: z.string().nullish(),
    priority: z.enum(["normal", "high", "urgent"]).nullish(),
    is_archived: z.boolean().nullish(),
    created_at: z.string().nullish(),
    /** Who typed it into the app; nobody for an order from the store. */
    entered_by: z.string().nullish(),
    // Only for the photo: whatever else may be in it, the order is announced.
    items: z.array(z.object({ image_url: z.string().nullish() })).nullish().catch(null),
});
type NewOrderRow = z.infer<typeof NewOrderRowSchema>;

/** What the order comes to, delivery included, as its card says. */
const orderTotal = (order: NewOrderRow): number => (order.price ?? 0) + (order.delivery_fee ?? 0);

/** Statuses a new order rings for; an unfinished checkout is not an order yet. */
const RINGING_STATUSES = new Set(["new", "confirmed"]);

/** Orders that land together (a busy minute) refresh the figures once. */
const REFRESH_MS = 1_500;

/** How long the in-app message stays: as long as the pop-up. */
const IN_APP_MS = 10_000;

/**
 * Whether this browser holds a web push subscription. When it does, the server
 * push announces the order (push_rings, 7 Dec 2026) and a second pop-up from
 * the open tab would show the same order twice.
 */
async function browserHasPush(): Promise<boolean> {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration || !("pushManager" in registration)) return false;
    return (await registration.pushManager.getSubscription()) !== null;
}

const nameOf = (order: NewOrderRow, t: (key: string) => string): string => order.customer_name?.trim() || t("notifications.popup.customer");

const hrefOf = (order: NewOrderRow): string =>
    order.id ? `/orders?order=${order.id}` : `/orders?search=${encodeURIComponent(order.order_id)}`;

/** "Sara · الكرادة · #4261207011" */
function orderLine(order: NewOrderRow, t: (key: string) => string): string {
    return [nameOf(order, t), order.city?.trim(), `#${order.order_id}`].filter(Boolean).join(" · ");
}

/**
 * The new-order pop-up from an open tab, on every route, for browsers that do
 * not have web push switched on (most shops). Worded like the server push and
 * the phone card: «طلب جديد · 34,000 د.ع», customer and place. Pressing it
 * opens the order.
 *
 * Inside the app the order is seen arriving, pop-up or push or neither: a red
 * drop that opens into its card on Orders and into a pill anywhere else, and
 * ends in the menu's Orders button, which counts it. Not for an order the
 * person here has just typed. Where that cannot be drawn and pop-ups are not
 * allowed, the same words show in a notice, except on Orders, where the order
 * lands in the list.
 *
 * Scoped to the active tenant: RLS admits every tenant the user belongs to, and
 * another tenant's orders must not be announced here. Archived inserts and
 * unfinished checkouts are not announced.
 *
 * Realtime does not replay what was missed, so after a dropped connection the
 * orders that came in meanwhile are read once and announced in ONE pop-up.
 *
 * Both also refresh the shop's day (the goal band and the celebrations) and
 * Home, whose thin lines open with the order they waited for; push or no push.
 */
export function useNewOrderAlerts(): void {
    const { tenantId, user } = useAuth();
    const { t } = useLanguage();
    const dir = useTextDir();
    const queryClient = useQueryClient();
    const instanceId = useId();
    // Read at alert time, so a language switch applies without resubscribing.
    const tRef = useRef(t);
    const dirRef = useRef(dir);
    const meRef = useRef(user?.id);
    useEffect(() => {
        tRef.current = t;
        dirRef.current = dir;
        meRef.current = user?.id;
    }, [t, dir, user?.id]);
    const router = useRouter();
    const pathname = usePathname();
    const pathRef = useRef(pathname);
    useEffect(() => {
        pathRef.current = pathname;
        if (pathname?.startsWith("/orders")) useArrivedOrders.getState().seen();
    }, [pathname]);

    useEffect(() => (tenantId ? whenPageQuiet(queryClient, warmLiquid) : undefined), [tenantId, queryClient]);

    useEffect(() => {
        if (!tenantId) return;
        let refresh: ReturnType<typeof setTimeout> | undefined;
        const refreshFigures = () => {
            refresh ??= setTimeout(() => {
                refresh = undefined;
                void queryClient.invalidateQueries({ queryKey: shopDayKey(tenantId) });
                // Home reads the whole book: a hidden tab only marks it old, and reads when it is looked at.
                void queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY, refetchType: document.hidden ? "none" : "active" });
            }, REFRESH_MS);
        };
        let stopped = false;
        let dropped = false;
        let catchUps = Promise.resolve();
        // Every order up to here was announced, or was there when the tab opened.
        let seenUpTo = Date.now();
        const markSeen = (createdAt: string | null | undefined) => {
            const at = createdAt ? Date.parse(createdAt) : NaN;
            // An order can be dated ahead by hand; that must not hide the ones before it.
            if (at > seenUpTo) seenUpTo = Math.min(at, Math.max(seenUpTo, Date.now()));
        };

        const onOrders = () => pathRef.current?.startsWith("/orders") ?? false;
        const countInMenu = (orders: number) => {
            if (!onOrders()) useArrivedOrders.getState().add(orders);
        };

        /** `seen`: it is shown arriving in the app already. */
        const show = ({ href, seen = false, ...alert }: { title: string; body: string; tag: string; requireInteraction?: boolean; href: string; seen?: boolean }) => {
            const onClick = () => router.push(href);
            if (notificationService.isEnabled()) return notificationService.showNotification({ ...alert, onClick });
            if (seen || onOrders()) return;
            toast({
                title: alert.title,
                description: alert.body,
                duration: IN_APP_MS,
                action: { label: tRef.current("notifications.popup.open"), onClick },
            });
        };

        const arrive = (order: NewOrderRow): boolean => {
            if (order.entered_by && order.entered_by === meRef.current) return false;
            const shown = showArrival(
                {
                    id: order.id ?? null,
                    name: nameOf(order, tRef.current),
                    city: order.city?.trim() || null,
                    total: orderTotal(order),
                    photo: order.items?.find((item) => item.image_url)?.image_url ?? null,
                    href: hrefOf(order),
                },
                { t: tRef.current, dir: dirRef.current, open: (href) => router.push(href), landed: countInMenu },
            );
            if (!shown) countInMenu(1);
            return shown;
        };

        const announceOne = (order: NewOrderRow, seen = false) => {
            const tr = tRef.current;
            const total = orderTotal(order);
            return show({
                title: total > 0
                    ? tr("notifications.popup.newOrderAmount", { amount: formatIQD(total) })
                    : tr("notifications.popup.newOrder"),
                body: orderLine(order, tr),
                tag: `order:${order.id ?? order.order_id}`,
                requireInteraction: order.priority === "urgent",
                href: hrefOf(order),
                seen,
            });
        };

        const catchUp = async () => {
            if (stopped || await browserHasPush()) return;
            const { data, count, error } = await supabase
                .from("orders")
                .select("id, order_id, customer_name, city, price, delivery_fee, status, priority, is_archived, created_at", { count: "exact" })
                .eq("tenant_id", tenantId)
                .eq("is_archived", false)
                .is("deleted_at", null)
                .in("status", [...RINGING_STATUSES])
                .gt("created_at", new Date(seenUpTo).toISOString())
                .order("created_at", { ascending: false })
                .limit(1);
            if (stopped) return;
            if (error) {
                // Asked again at the next reconnect, from the same point.
                dropped = true;
                diag.warn(`[new-order-alerts] catch-up failed: ${error.message}`);
                return;
            }
            const newest = NewOrderRowSchema.safeParse(data?.[0]);
            if (!newest.success) return;
            markSeen(newest.data.created_at);
            const missed = count ?? 1;
            if (missed === 1) return announceOne(newest.data);
            const tr = tRef.current;
            return show({
                title: tr("notifications.popup.missed", { count: missed }),
                body: tr("notifications.popup.missedBody", { order: orderLine(newest.data, tr) }),
                tag: "orders:missed",
                href: "/orders",
            });
        };

        const channel = supabase
            .channel(`orders_new_alerts:${tenantId}:${instanceId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "orders", filter: `tenant_id=eq.${tenantId}` },
                (payload) => {
                    const row = NewOrderRowSchema.safeParse(payload.new);
                    if (!row.success) {
                        diag.warn(`[new-order-alerts] unexpected INSERT payload: ${row.error.message}`);
                        return;
                    }
                    const order = row.data;
                    markSeen(order.created_at);
                    if (order.is_archived) return;
                    if (!RINGING_STATUSES.has(order.status ?? "new")) return;
                    refreshFigures();
                    const seen = arrive(order);
                    void browserHasPush().then((hasPush) => {
                        if (hasPush) return;
                        return announceOne(order, seen);
                    });
                },
            )
            .subscribe((status, err) => {
                if (status === "SUBSCRIBED") {
                    if (!dropped) return;
                    dropped = false;
                    refreshFigures();
                    catchUps = catchUps.then(catchUp).catch((e: unknown) => {
                        dropped = true;
                        diag.warn(`[new-order-alerts] catch-up failed: ${String(e)}`);
                    });
                    return;
                }
                dropped = true;
                if (status !== "CLOSED") {
                    diag.warn(`[new-order-alerts] channel ${status}${err ? ` ${err.message}` : ""}`);
                }
            });
        return () => {
            stopped = true;
            clearTimeout(refresh);
            void supabase.removeChannel(channel);
        };
    }, [tenantId, instanceId, queryClient, router]);
}
