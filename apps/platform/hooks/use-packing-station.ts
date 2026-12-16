"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { orderRepository } from "@/lib/repositories/order-repository";
import { extractScannedOrderId } from "@/lib/scan-utils";
import { playErrorBuzz, playScanBeep } from "@/lib/returns/sounds";
import { classifyProductScan, findDeskOrder, packLines, packVerifiedBy, stillOnDesk, type BarcodeBook, type PackLine } from "@/lib/packing/pack-scan";
import type { OrderPack, PackReason } from "@/lib/packing/order-packs";
import type { OrderPackActions } from "@/hooks/use-order-packs";
import type { PackAck } from "@/hooks/use-pack-pairing";
import type { Order } from "@/types/order";

/** The parcel on the table: its lines and which are confirmed so far. */
export interface OpenParcel {
    order: Order;
    lines: PackLine[];
    confirmed: ReadonlySet<string>;
    /** Lines confirmed by tapping the photo instead of a barcode. */
    tapped: ReadonlySet<string>;
    wrongScans: number;
}

/** What the station says about the last thing that happened. */
export type PackNotice =
    | { kind: "packed"; order: Order }
    | { kind: "cannot"; order: Order }
    | { kind: "wrong"; code: string }
    | { kind: "already"; order: Order }
    /** Cancelled, changed or shipped since the label was printed: take it out of the pile. */
    | { kind: "gone"; order: Order }
    | { kind: "notFound"; code: string }
    | { kind: "failed"; message: string };

interface StationInput {
    /** Every order on the desk; a label outside the ticked set still opens. */
    orders: readonly Order[];
    packs: ReadonlyMap<string, OrderPack>;
    barcodes: BarcodeBook;
    actions: OrderPackActions;
    /** The desk's list is out of date (an order left it): read it again. */
    onDeskChanged: () => void;
}

/** The message of a thrown error; database errors arrive as plain objects with a `message`. */
function messageOf(err: unknown): string {
    if (typeof err === "object" && err !== null && "message" in err && typeof err.message === "string") return err.message;
    return String(err);
}

/**
 * The packing station's working state: one open parcel, and what each code
 * (USB scanner, typed number, paired phone) does to it. The rules live in
 * lib/packing/pack-scan.ts; this adds the fresh read of the order, the save
 * and the sounds.
 */
export function usePackingStation({ orders, packs, barcodes, actions, onDeskChanged }: StationInput) {
    const { tenantId } = useAuth();
    const [parcel, setParcel] = useState<OpenParcel | null>(null);
    const [notice, setNotice] = useState<PackNotice | null>(null);
    const [busy, setBusy] = useState(false);
    // The scan handler reads the latest parcel without waiting for a render: a
    // scanner sends the label and the box barcode a few hundred ms apart.
    const parcelRef = useRef<OpenParcel | null>(null);
    const put = useCallback((next: OpenParcel | null) => {
        parcelRef.current = next;
        setParcel(next);
    }, []);

    const finish = useCallback(
        async (done: OpenParcel): Promise<boolean> => {
            setBusy(true);
            try {
                await actions.packed(done.order.id, packVerifiedBy(done.lines, done.tapped), done.wrongScans);
                put(null);
                setNotice({ kind: "packed", order: done.order });
                playScanBeep();
                return true;
            } catch (err) {
                setNotice({ kind: "failed", message: messageOf(err) });
                playErrorBuzz();
                return false;
            } finally {
                setBusy(false);
            }
        },
        [actions, put],
    );

    /** Confirms one line; the last line closes the parcel as packed. */
    const confirmLine = useCallback(
        async (key: string, byTap: boolean): Promise<PackAck> => {
            const current = parcelRef.current;
            if (!current || current.confirmed.has(key)) return "pack_line";
            const next: OpenParcel = {
                ...current,
                confirmed: new Set(current.confirmed).add(key),
                tapped: byTap ? new Set(current.tapped).add(key) : current.tapped,
            };
            put(next);
            setNotice(null);
            if (next.lines.every((line) => next.confirmed.has(line.key))) return (await finish(next)) ? "pack_done" : "not_found";
            playScanBeep();
            return "pack_line";
        },
        [finish, put],
    );

    const openOrder = useCallback(
        async (ref: string): Promise<{ result: PackAck; customer?: string }> => {
            if (!tenantId) return { result: "not_found" };
            const onDesk = findDeskOrder(orders, ref);
            // Read the order again: the desk's list is as old as the page, and an
            // order cancelled or edited after its label printed must not be packed.
            const fresh = onDesk ? await orderRepository.findByOrderId(tenantId, onDesk.order_id) : await orderRepository.findByScanRef(tenantId, ref);
            if (!fresh) {
                setNotice({ kind: "notFound", code: ref });
                playErrorBuzz();
                return { result: "not_found" };
            }
            if (!stillOnDesk(fresh)) {
                put(null);
                setNotice({ kind: "gone", order: fresh });
                playErrorBuzz();
                onDeskChanged();
                return { result: "pack_gone", customer: fresh.customer_name };
            }
            if (packs.get(fresh.id)?.state === "packed") {
                setNotice({ kind: "already", order: fresh });
                playErrorBuzz();
                return { result: "pack_already", customer: fresh.customer_name };
            }
            if (!onDesk) onDeskChanged();
            put({ order: fresh, lines: packLines(fresh, barcodes), confirmed: new Set(), tapped: new Set(), wrongScans: 0 });
            setNotice(null);
            playScanBeep();
            return { result: "pack_open", customer: fresh.customer_name };
        },
        [tenantId, orders, packs, barcodes, put, onDeskChanged],
    );

    /** One scanned or typed code. Answers what the paired phone should show. */
    const scan = useCallback(
        async (raw: string): Promise<{ result: PackAck; customer?: string }> => {
            const code = extractScannedOrderId(raw);
            if (!code) return { result: "not_found" };
            const current = parcelRef.current;
            try {
                if (current) {
                    const hit = classifyProductScan(code, current.lines, current.confirmed, barcodes);
                    if (hit.kind === "line") return { result: await confirmLine(hit.key, false), customer: current.order.customer_name };
                    if (hit.kind === "repeat") {
                        playScanBeep();
                        return { result: "pack_line", customer: current.order.customer_name };
                    }
                    // A code no order answers to, while a barcode is still awaited, is a product this parcel does not hold.
                    const awaitsBarcode = current.lines.some((line) => line.barcode !== null && !current.confirmed.has(line.key));
                    if (hit.kind === "wrong" || (awaitsBarcode && !findDeskOrder(orders, code) && !(tenantId && (await orderRepository.findByScanRef(tenantId, code))))) {
                        put({ ...current, wrongScans: current.wrongScans + 1 });
                        setNotice({ kind: "wrong", code });
                        playErrorBuzz();
                        return { result: "pack_wrong", customer: current.order.customer_name };
                    }
                }
                return await openOrder(code);
            } catch (err) {
                setNotice({ kind: "failed", message: messageOf(err) });
                playErrorBuzz();
                return { result: "not_found" };
            }
        },
        [barcodes, confirmLine, openOrder, orders, put, tenantId],
    );

    /** «ما أكدر أغلّفه»: the open parcel is set aside with its reason. */
    const cannotPack = useCallback(
        async (reason: PackReason, note: string) => {
            const current = parcelRef.current;
            if (!current) return;
            setBusy(true);
            try {
                await actions.cannot(current.order.id, reason, note, current.wrongScans);
                put(null);
                setNotice({ kind: "cannot", order: current.order });
            } catch (err) {
                setNotice({ kind: "failed", message: messageOf(err) });
            } finally {
                setBusy(false);
            }
        },
        [actions, put],
    );

    const undo = useCallback(
        async (orderId: string) => {
            setBusy(true);
            try {
                await actions.undo(orderId);
                setNotice(null);
            } catch (err) {
                setNotice({ kind: "failed", message: messageOf(err) });
            } finally {
                setBusy(false);
            }
        },
        [actions],
    );

    return useMemo(
        () => ({
            parcel,
            notice,
            busy,
            scan,
            tapLine: (key: string) => void confirmLine(key, true),
            cannotPack,
            undo,
            /** Puts the open parcel back, unpacked. */
            leave: () => put(null),
            clearNotice: () => setNotice(null),
        }),
        [parcel, notice, busy, scan, confirmLine, cannotPack, undo, put],
    );
}
