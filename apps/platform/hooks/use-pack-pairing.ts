"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { returnsPairingTopic } from "@/lib/returns/pairing-topic";

/** What the station answers the phone after each scan (worded on the phone, app/returns/scan). */
export type PackAck =
    | "pack_open"
    | "pack_line"
    | "pack_serial"
    | "pack_serial_twice"
    | "pack_serial_ask"
    | "pack_sticker"
    | "pack_not_sticker"
    | "pack_which"
    | "pack_done"
    | "pack_wrong"
    | "pack_gone"
    | "pack_already"
    | "not_found";

const TOKEN_KEY = "packing:lastToken";

function makeToken(): string {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

/**
 * Pairs the packing station with a phone used as its scanner. It is the
 * returns cockpit's pairing (same private channel rule: a signed-in member of
 * the shop who may edit orders, same phone page), on a token of its own so a
 * returns session open on another computer never receives packing scans.
 */
export function usePackPairing(open: boolean, onScan: (code: string) => Promise<{ result: PackAck; customer?: string }>) {
    const { tenantId } = useAuth();
    const [token] = useState<string>(() => {
        if (typeof window === "undefined") return "";
        const saved = window.localStorage.getItem(TOKEN_KEY) || makeToken();
        window.localStorage.setItem(TOKEN_KEY, saved);
        return saved;
    });
    const [phoneConnected, setPhoneConnected] = useState(false);
    // Read through a ref: the station's scan handler changes with every parcel and must not re-open the channel.
    const onScanRef = useRef(onScan);
    useEffect(() => {
        onScanRef.current = onScan;
    }, [onScan]);

    const pairingUrl = useMemo(() => {
        if (typeof window === "undefined" || !tenantId || !token) return "";
        return `${window.location.origin}/returns/scan?t=${tenantId}&s=${token}&m=pack`;
    }, [tenantId, token]);

    useEffect(() => {
        if (!open || !tenantId) return;
        const topic = returnsPairingTopic(tenantId, token);
        if (!topic) return;
        const channel = supabase.channel(topic, { config: { private: true, presence: { key: "cockpit" } } });
        channel
            .on("presence", { event: "sync" }, () => {
                const state = channel.presenceState() as Record<string, Array<{ role?: string }>>;
                setPhoneConnected(Object.values(state).flat().some((p) => p.role === "scanner"));
            })
            .on("broadcast", { event: "scan" }, ({ payload }) => {
                const code = String(payload?.order_id ?? "").trim();
                if (!code) return;
                void onScanRef.current(code).then((answer) =>
                    channel.send({ type: "broadcast", event: "ack", payload: { order_id: code, result: answer.result, customer: answer.customer } }),
                );
            })
            .subscribe((status) => {
                if (status === "SUBSCRIBED") void channel.track({ role: "cockpit", online_at: new Date().toISOString() });
            });
        return () => {
            setPhoneConnected(false);
            void channel.unsubscribe();
        };
    }, [open, tenantId, token]);

    return { pairingUrl, phoneConnected };
}
