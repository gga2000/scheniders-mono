"use client";

import { useEffect, useId, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { supabase } from "@/lib/supabase";
import { notificationService } from "@/lib/notification-service";
import { formatIQD } from "@/lib/utils";
import { diag } from "@/lib/diag";
import { shopDayKey } from "@/lib/goals/shop-day";

/** The part of a realtime INSERT payload the alert reads. */
const NewOrderRowSchema = z.object({
    id: z.string().nullish(),
    order_id: z.string(),
    customer_name: z.string().nullish(),
    city: z.string().nullish(),
    price: z.coerce.number().nullish(),
    status: z.string().nullish(),
    priority: z.enum(["normal", "high", "urgent"]).nullish(),
    is_archived: z.boolean().nullish(),
});

/** Statuses a new order rings for; an unfinished checkout is not an order yet. */
const RINGING_STATUSES = new Set(["new", "confirmed"]);

/** Orders that land together (a busy minute) ask for the shop's day once. */
const DAY_REFRESH_MS = 1_500;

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

/**
 * The new-order pop-up from an open tab, on every route, for browsers that do
 * not have web push switched on (most shops). Worded like the server push and
 * the phone card: «طلب جديد · 34,000 د.ع», customer and place.
 *
 * Scoped to the active tenant: RLS admits every tenant the user belongs to, and
 * another tenant's orders must not be announced here. Archived inserts and
 * unfinished checkouts are not announced.
 *
 * The same event refreshes the shop's day (the goal band and the celebrations),
 * push or no push.
 */
export function useNewOrderAlerts(): void {
    const { tenantId } = useAuth();
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const instanceId = useId();
    // Read at alert time, so a language switch applies without resubscribing.
    const tRef = useRef(t);
    useEffect(() => {
        tRef.current = t;
    }, [t]);

    useEffect(() => {
        if (!tenantId) return;
        let refresh: ReturnType<typeof setTimeout> | undefined;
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
                    if (order.is_archived) return;
                    if (!RINGING_STATUSES.has(order.status ?? "new")) return;
                    refresh ??= setTimeout(() => {
                        refresh = undefined;
                        void queryClient.invalidateQueries({ queryKey: shopDayKey(tenantId) });
                    }, DAY_REFRESH_MS);
                    void browserHasPush().then((hasPush) => {
                        if (hasPush) return;
                        const tr = tRef.current;
                        const title = order.price && order.price > 0
                            ? tr("notifications.popup.newOrderAmount", { amount: formatIQD(order.price) })
                            : tr("notifications.popup.newOrder");
                        const who = order.customer_name?.trim() || tr("notifications.popup.customer");
                        return notificationService.showNotification(
                            {
                                title,
                                body: [who, order.city?.trim(), `#${order.order_id}`].filter(Boolean).join(" · "),
                                tag: `order:${order.id ?? order.order_id}`,
                                requireInteraction: order.priority === "urgent",
                            },
                        );
                    });
                },
            )
            .subscribe((status, err) => {
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    diag.warn(`[new-order-alerts] channel ${status}${err ? ` ${err.message}` : ""}`);
                }
            });
        return () => {
            clearTimeout(refresh);
            void supabase.removeChannel(channel);
        };
    }, [tenantId, instanceId, queryClient]);
}
