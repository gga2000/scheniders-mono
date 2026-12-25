"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { classifyScannedOrder, type ScanResult } from "@/lib/returns/classify-scan";
import { findScannedOrders, type FoundScan } from "@/lib/returns/find-scanned";
import { playScanBeep, playErrorBuzz } from "@/lib/returns/sounds";
import { returnsPairingTopic } from "@/lib/returns/pairing-topic";
import type { Order } from "@/types/order";

export type { ScanResult };

export interface ScannedReturn {
    key: string;            // unique row key
    orderId: string;        // scanned reference (order_id / sequence number / QR ref)
    order: Order | null;    // resolved order (null if not found)
    result: ScanResult;
    /** The order has after-sale lines (a refund or replacement, not the half of a split). */
    afterSaleLines?: boolean;
    /** The scanned number is on more than one open order: a person says which came. */
    shared?: boolean;
    ts: number;
}

const LIST_TTL_MS = 12 * 60 * 60 * 1000; // expire a working list after 12h

function makeToken(): string {
    const raw = (typeof crypto !== "undefined" && crypto.randomUUID)
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    return raw.replace(/-/g, "").slice(0, 16);
}

export function useReturnsSession(open: boolean) {
    // Read through a ref so a late-arriving tenant never re-subscribes the
    // pairing channel. With no tenant yet, a scan resolves to "not found".
    const { tenantId } = useAuth();
    const tenantIdRef = useRef(tenantId);
    useEffect(() => { tenantIdRef.current = tenantId; }, [tenantId]);
    const findScanned = useCallback(async (ref: string, exact: boolean): Promise<FoundScan[]> => {
        const current = tenantIdRef.current;
        return current ? findScannedOrders(current, ref, { exact }) : [];
    }, []);

    const [token] = useState<string>(() => {
        if (typeof window === "undefined") return makeToken();
        const existing = window.localStorage.getItem("returns:lastToken");
        const t = existing || makeToken();
        window.localStorage.setItem("returns:lastToken", t);
        return t;
    });

    const storageKey = `returns:list:${token}`;
    const [items, setItems] = useState<ScannedReturn[]>(() => {
        if (typeof window === "undefined") return [];
        try {
            const raw = window.localStorage.getItem(`returns:list:${token}`);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.items) && typeof parsed.savedAt === "number") {
                if (Date.now() - parsed.savedAt > LIST_TTL_MS) return [];
                return parsed.items;
            }
            if (Array.isArray(parsed)) return parsed; // legacy bare-array format
            return [];
        } catch { return []; }
    });
    const itemsRef = useRef(items);
    useEffect(() => { itemsRef.current = items; }, [items]);

    /**
     * Puts a scan on the list: a row for each order it stands for, or one that
     * says nothing matched. No new row when every one of them is there already.
     */
    const listScan = useCallback(async (ref: string, exact = false): Promise<{ rows: ScannedReturn[]; duplicate: ScannedReturn | null }> => {
        const same = itemsRef.current.find((i) => i.orderId === ref);
        if (same) return { rows: [], duplicate: same };
        let found: FoundScan[] = [];
        try { found = await findScanned(ref, exact); } catch { found = []; }
        const ts = Date.now();
        if (found.length === 0) {
            const row: ScannedReturn = { key: `${ref}-${ts}`, orderId: ref, order: null, result: "not_found", ts };
            setItems((prev) => [row, ...prev]);
            return { rows: [row], duplicate: null };
        }
        const listed = (id: string) => itemsRef.current.find((i) => i.order?.id === id);
        const rows = found.filter((f) => !listed(f.order.id)).map(({ order, afterSaleLines }): ScannedReturn => {
            // A refund or swap found by its label keeps its own number, so two of them never share a row's name.
            const orderId = found.length > 1 || afterSaleLines ? order.order_id : ref;
            return { key: `${orderId}-${ts}`, orderId, order, result: classifyScannedOrder(order, afterSaleLines), afterSaleLines, shared: found.length > 1, ts };
        });
        if (rows.length === 0) return { rows, duplicate: listed(found[0].order.id) ?? null };
        setItems((prev) => [...rows, ...prev]);
        return { rows, duplicate: null };
    }, [findScanned]);

    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [phoneConnected, setPhoneConnected] = useState(false);

    const pairingUrl = useMemo(() => {
        if (typeof window === "undefined" || !tenantId) return "";
        return `${window.location.origin}/returns/scan?t=${tenantId}&s=${token}`;
    }, [token, tenantId]);

    useEffect(() => {
        try {
            window.localStorage.setItem(storageKey, JSON.stringify({ savedAt: Date.now(), items }));
        } catch { /* ignore quota */ }
    }, [items, storageKey]);

    useEffect(() => {
        if (!open || !tenantId) return;
        const topic = returnsPairingTopic(tenantId, token);
        if (!topic) return;
        const channel = supabase.channel(topic, { config: { private: true, presence: { key: "cockpit" } } });
        channel
            .on("presence", { event: "sync" }, () => {
                const state = channel.presenceState() as Record<string, Array<{ role?: string }>>;
                const roles = Object.values(state).flat().map((p) => p.role);
                setPhoneConnected(roles.includes("scanner"));
            })
            .on("broadcast", { event: "scan" }, async ({ payload }) => {
                const orderId = String(payload?.order_id ?? "").trim();
                if (!orderId) return;
                const { rows: [first], duplicate } = await listScan(orderId);
                if (!first) {
                    playErrorBuzz(); // scanned twice
                    channel.send({ type: "broadcast", event: "ack", payload: { order_id: orderId, result: "duplicate", customer: duplicate?.order?.customer_name } });
                    return;
                }
                if (first.order) playScanBeep(); else playErrorBuzz(); // accepted vs not found
                setSelectedKey((cur) => cur ?? first.key);
                channel.send({
                    type: "broadcast", event: "ack",
                    payload: { order_id: orderId, result: first.result, customer: first.order?.customer_name },
                });
            })
            .subscribe(async (status) => {
                if (status === "SUBSCRIBED") await channel.track({ role: "cockpit", online_at: new Date().toISOString() });
            });
        return () => { channel.unsubscribe(); };
    }, [open, token, tenantId, listScan]);

    const markProcessed = useCallback((orderId: string) => {
        setItems((prev) => prev.map((i) => (i.orderId === orderId ? { ...i, result: "done" as ScanResult } : i)));
    }, []);

    const markUnprocessed = useCallback((orderId: string) => {
        setItems((prev) => prev.map((i) => (i.orderId === orderId ? { ...i, result: classifyScannedOrder(i.order, i.afterSaleLines) } : i)));
    }, []);

    const removeItem = useCallback((key: string) => {
        setItems((prev) => prev.filter((i) => i.key !== key));
    }, []);

    // Re-fetch an item's order so the panel reflects the current status (it may
    // have changed on another device since it was scanned).
    const refreshItem = useCallback(async (key: string) => {
        const item = itemsRef.current.find((i) => i.key === key);
        if (!item) return;
        let found: FoundScan | undefined;
        try { [found] = await findScanned(item.order?.order_id ?? item.orderId, item.order !== null); } catch { return; }
        const order = found?.order ?? null;
        const afterSaleLines = found?.afterSaleLines ?? false;
        setItems((prev) => prev.map((i) => i.key === key
            ? { ...i, order, afterSaleLines, result: i.result === "done" ? "done" : classifyScannedOrder(order, afterSaleLines) }
            : i));
    }, [findScanned]);

    const clearSession = useCallback(() => {
        setItems([]);
        setSelectedKey(null);
        try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ }
    }, [storageKey]);

    /** `exact`: the number comes from the app's own lists, not from a label or a person. */
    const addByOrderId = useCallback(async (orderIdRaw: string, { exact = false }: { exact?: boolean } = {}) => {
        const orderId = (orderIdRaw || "").trim();
        if (!orderId) return;
        const { rows: [first], duplicate } = await listScan(orderId, exact);
        if (first?.order) playScanBeep(); else playErrorBuzz();
        setSelectedKey(first?.key ?? duplicate?.key ?? null);
    }, [listScan]);

    const counts = useMemo(() => ({
        scanned: items.length,
        processed: items.filter((i) => i.result === "done").length,
        anomalies: items.filter((i) => i.result === "anomaly" || i.result === "not_found" || i.result === "never_shipped").length,
    }), [items]);

    return {
        token, pairingUrl, phoneConnected, items, counts, selectedKey, setSelectedKey,
        markProcessed, markUnprocessed, removeItem, clearSession, addByOrderId, refreshItem,
    };
}
