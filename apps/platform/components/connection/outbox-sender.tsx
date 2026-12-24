"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useConnection } from "@/hooks/use-connection";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { orderWriteErrorMessage } from "@/lib/order-status-guard";
import { reportOrderError } from "@/lib/order-telemetry";
import { leftChanges, setOutboxOwner } from "@/lib/outbox";
import type { FailedChange } from "@/lib/outbox-send";

/** A page that just closed may take a moment to be gone; also how often to look again. */
const LOOK_AFTER_MS = 2_000;
const LOOK_AGAIN_MS = 60_000;
/** Long: the person may be away from the screen, and nothing else says it again. */
const FAILED_SHOWN_MS = 10 * 60_000;
/** One page sends at a time. */
const SENDER_LOCK = "outbox-sender";

const FAILED_TITLE = {
    orderStatus: "connection.left.failed.order",
    orderEdit: "connection.left.failed.order",
    orderCreate: "connection.left.failed.create",
    note: "connection.left.failed.note",
} as const;

/** Sends the changes a closed page left on this device (lib/outbox) and says how it went. */
export function OutboxSender() {
    const { user, tenantId, clientReady, profileLoaded, connectionLost, supportView } = useAuth();
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const online = useConnection() === "online";
    const userId = user?.id;

    useEffect(() => {
        setOutboxOwner(userId && tenantId && !supportView ? { userId, tenantId } : null);
    }, [userId, tenantId, supportView]);

    const tRef = useRef(t);
    useEffect(() => { tRef.current = t; }, [t]);

    const ready = online && clientReady && profileLoaded && !connectionLost && !supportView;
    useEffect(() => {
        if (!ready || !userId || !tenantId || !("locks" in navigator)) return;
        const owner = { userId, tenantId };
        const why = ({ reason }: FailedChange) => {
            if (reason === "old") return tRef.current("connection.left.old");
            if (reason.error instanceof Error && reason.error.message === "CONFLICT_DETECTED") return tRef.current("connection.left.changed");
            return orderWriteErrorMessage(reason.error, tRef.current);
        };
        const send = () => navigator.locks.request(SENDER_LOCK, { ifAvailable: true }, async (lock) => {
            if (!lock) return;
            const left = await leftChanges(owner);
            if (left.length === 0) return;
            // Rarely needed, and this component is on every page.
            const [{ sendLeftChanges }, { orderKeys }] = await Promise.all([import("@/lib/outbox-send"), import("@/hooks/use-orders-query")]);
            const { sent, failed } = await sendLeftChanges(left, Date.now());
            for (const change of failed) {
                toast({
                    title: tRef.current(FAILED_TITLE[change.kept.change.kind], { label: change.kept.label }),
                    description: why(change),
                    variant: "error",
                    duration: FAILED_SHOWN_MS,
                });
            }
            if (sent > 0) toast({ title: tRef.current("connection.left.sent", { count: sent }), variant: "success" });
            if (sent + failed.length > 0) {
                await Promise.all([
                    queryClient.invalidateQueries({ queryKey: orderKeys.lists() }),
                    queryClient.invalidateQueries({ queryKey: ["customer-profile"] }),
                ]);
            }
        }).catch((err: unknown) => reportOrderError(err, { operation: "outbox-send", tenantId }));
        const first = setTimeout(() => void send(), LOOK_AFTER_MS);
        const again = setInterval(() => void send(), LOOK_AGAIN_MS);
        return () => {
            clearTimeout(first);
            clearInterval(again);
        };
    }, [ready, userId, tenantId, queryClient]);

    return null;
}
