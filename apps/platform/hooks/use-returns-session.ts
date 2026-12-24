"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { orderRepository } from "@/lib/repositories/order-repository";
import { useAuth } from "@/components/auth/auth-provider";
import { classifyScannedOrder, type ScanResult } from "@/lib/returns/classify-scan";
import { ordersWithAfterSaleLines } from "@/lib/returns/process-return";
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
    ts: number;
}

interface FoundScan {
    order: Order | null;
    afterSaleLines: boolean;
}

const NOTHING_FOUND: FoundScan = { order: null, afterSaleLines: false };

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
    const findScanned = useCallback(async (ref: string): Promise<FoundScan> => {
        const current = tenantIdRef.current;
        if (!current) return NOTHING_FOUND;
        // A code that is no order's number may be the serial number of the piece that came back.
        const order = (await orderRepository.findByScanRef(current, ref)) ?? (await orderRepository.findBySerial(current, ref));
        if (!order) return NOTHING_FOUND;
        return { order, afterSaleLines: (await ordersWithAfterSaleLines(current, [order])).has(order.id) };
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
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [phoneConnected, setPhoneConnected] = useState(false);
    const itemsRef = useRef(items);
    useEffect(() => { itemsRef.current = items; }, [items]);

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
                const dup = itemsRef.current.find((i) => i.orderId === orderId);
                if (dup) {
                    playErrorBuzz(); // scanned twice
                    channel.send({ type: "broadcast", event: "ack", payload: { order_id: orderId, result: "duplicate", customer: dup.order?.customer_name } });
                    return;
                }
                // findByScanRef is limited to the active tenant and resolves
                // order_id, the short sequence_number, or the carrier QR id.
                let found = NOTHING_FOUND;
                try { found = await findScanned(orderId); } catch { found = NOTHING_FOUND; }
                const { order, afterSaleLines } = found;
                const result = classifyScannedOrder(order, afterSaleLines);
                if (order) playScanBeep(); else playErrorBuzz(); // accepted vs not found
                const row: ScannedReturn = { key: `${orderId}-${Date.now()}`, orderId, order, result, afterSaleLines, ts: Date.now() };
                setItems((prev) => [row, ...prev]);
                setSelectedKey((cur) => cur ?? row.key);
                channel.send({
                    type: "broadcast", event: "ack",
                    payload: { order_id: orderId, result: order ? result : "not_found", customer: order?.customer_name },
                });
            })
            .subscribe(async (status) => {
                if (status === "SUBSCRIBED") await channel.track({ role: "cockpit", online_at: new Date().toISOString() });
            });
        return () => { channel.unsubscribe(); };
    }, [open, token, tenantId, findScanned]);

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
        let found: FoundScan;
        try { found = await findScanned(item.orderId); } catch { return; }
        const { order, afterSaleLines } = found;
        setItems((prev) => prev.map((i) => i.key === key
            ? { ...i, order, afterSaleLines, result: i.result === "done" ? "done" : classifyScannedOrder(order, afterSaleLines) }
            : i));
    }, [findScanned]);

    const clearSession = useCallback(() => {
        setItems([]);
        setSelectedKey(null);
        try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ }
    }, [storageKey]);

    const addByOrderId = useCallback(async (orderIdRaw: string) => {
        const orderId = (orderIdRaw || "").trim();
        if (!orderId) return;
        const existing = itemsRef.current.find((i) => i.orderId === orderId);
        if (existing) { playErrorBuzz(); setSelectedKey(existing.key); return; }
        let found = NOTHING_FOUND;
        try { found = await findScanned(orderId); } catch { found = NOTHING_FOUND; }
        const { order, afterSaleLines } = found;
        if (order) playScanBeep(); else playErrorBuzz();
        const row: ScannedReturn = { key: `${orderId}-${Date.now()}`, orderId, order, result: classifyScannedOrder(order, afterSaleLines), afterSaleLines, ts: Date.now() };
        setItems((prev) => [row, ...prev]);
        setSelectedKey(row.key);
    }, [findScanned]);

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
