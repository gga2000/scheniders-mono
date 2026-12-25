"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { orderRepository } from "@/lib/repositories/order-repository";
import { extractScannedOrderId } from "@/lib/scan-utils";
import { playErrorBuzz, playScanBeep } from "@/lib/returns/sounds";
import {
    classifyProductScan,
    findDeskOrder,
    packLines,
    packVerifiedBy,
    serialsLeft,
    serialTaken,
    serialTarget,
    serialWrites,
    startSerials,
    stickerConfirms,
    stickerTarget,
    stillOnDesk,
    type BarcodeBook,
    type PackLine,
    type ParcelSerials,
} from "@/lib/packing/pack-scan";
import { cleanSerial, stickerCodeOf, typedOnArabicKeys } from "@/lib/serials/serials";
import type { OrderPack, PackReason } from "@/lib/packing/order-packs";
import type { OrderPackActions } from "@/hooks/use-order-packs";
import type { PackAck } from "@/hooks/use-pack-pairing";
import { fetchOrderSerials, type SerialActions, type SerialElsewhere } from "@/hooks/use-order-serials";
import type { Order } from "@/types/order";

/** The parcel on the table: its lines and which are confirmed so far. */
export interface OpenParcel {
    order: Order;
    lines: PackLine[];
    confirmed: ReadonlySet<string>;
    /** Lines confirmed by tapping the photo instead of a barcode. */
    tapped: ReadonlySet<string>;
    wrongScans: number;
    /** Serial numbers taken so far, for the products that need one per piece. */
    serials: ParcelSerials;
    /** A number another customer's order already carries: waits for a yes. */
    serialAsk: { serial: string; lineKey: string; elsewhere: SerialElsewhere } | null;
}

/** Every line confirmed, and every tracked piece has its number. */
function isComplete(parcel: OpenParcel): boolean {
    return parcel.lines.every((line) => parcel.confirmed.has(line.key) && serialsLeft(line, parcel.serials) === 0);
}

/** What the parcel waits for after a right scan, as the paired phone says it. */
function nextStep(parcel: OpenParcel): PackAck {
    const line = serialTarget(parcel.lines, parcel.confirmed, parcel.serials);
    if (!line) return "pack_line";
    return line.sticker ? "pack_sticker" : "pack_serial";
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
    /** This number is already on another piece of the same parcel. */
    | { kind: "serialTwice"; code: string }
    /** The piece needs its Fermi sticker, and this code is not one of the shop's. */
    | { kind: "notSticker" }
    /** Same, and the scanner typed Arabic letters: the computer's keyboard is on Arabic. */
    | { kind: "arabicKeys" }
    /** A sticker of a product that is on two lines: which one is in hand. */
    | { kind: "whichPiece" }
    | { kind: "failed"; message: string };

interface StationInput {
    /** Every order on the desk; a label outside the ticked set still opens. */
    orders: readonly Order[];
    packs: ReadonlyMap<string, OrderPack>;
    barcodes: BarcodeBook;
    actions: OrderPackActions;
    /** The products that take a serial number per piece. */
    serialProducts: ReadonlySet<string>;
    /** Those of them whose number is the code of the Fermi sticker on the piece. */
    stickerProducts: ReadonlySet<string>;
    serialActions: SerialActions;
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
export function usePackingStation({ orders, packs, barcodes, actions, serialProducts, stickerProducts, serialActions, onDeskChanged }: StationInput) {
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
                // The numbers first: a parcel is only marked packed once they are kept.
                for (const line of serialWrites(done.lines, done.serials)) await serialActions.save(done.order.id, line);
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
        [actions, serialActions, put],
    );

    /** Confirms one line; the last thing missing closes the parcel as packed. */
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
            if (isComplete(next)) return (await finish(next)) ? "pack_done" : "not_found";
            playScanBeep();
            return nextStep(next);
        },
        [finish, put],
    );

    /** Says no to a scan; the parcel stays as it was. */
    const refuse = useCallback((why: PackNotice, answer: PackAck): PackAck => {
        setNotice(why);
        playErrorBuzz();
        return answer;
    }, []);

    /** A piece this parcel does not hold: counted, to show what scanning caught. */
    const wrongPiece = useCallback(
        (code: string): PackAck => {
            const current = parcelRef.current;
            if (current) put({ ...current, wrongScans: current.wrongScans + 1 });
            return refuse({ kind: "wrong", code }, "pack_wrong");
        },
        [put, refuse],
    );

    /** Writes a number on a line of the open parcel. A sticker also says the product is the right one. */
    const addSerial = useCallback(
        async (lineKey: string, serial: string): Promise<PackAck> => {
            const current = parcelRef.current;
            const line = current?.lines.find((l) => l.key === lineKey);
            if (!current || !line) return "not_found";
            const next: OpenParcel = {
                ...current,
                confirmed: stickerConfirms(line) ? new Set(current.confirmed).add(lineKey) : current.confirmed,
                serials: new Map(current.serials).set(lineKey, [...(current.serials.get(lineKey) ?? []), serial]),
                serialAsk: null,
            };
            put(next);
            setNotice(null);
            if (isComplete(next)) return (await finish(next)) ? "pack_done" : "not_found";
            playScanBeep();
            return nextStep(next);
        },
        [finish, put],
    );

    /**
     * A scanned number: refused when it is in this parcel already, asked about
     * when another order still has it. `stickerOf` is the product a sticker was
     * printed for: its code goes on that product's line and on no other.
     */
    const takeSerial = useCallback(
        async (orderId: string, serial: string, stickerOf: string | null): Promise<PackAck> => {
            const elsewhere = await serialActions.findElsewhere(serial, orderId);
            // Read the parcel after the lookup: another scan may have landed meanwhile.
            const current = parcelRef.current;
            if (!current || current.order.id !== orderId) return "not_found";
            if (serialTaken(serial, current.serials)) return refuse({ kind: "serialTwice", code: serial }, "pack_serial_twice");
            const { lines, confirmed, serials } = current;
            const line = stickerOf === null ? serialTarget(lines, confirmed, serials) : stickerTarget(lines, confirmed, serials, stickerOf);
            if (line === "which") return refuse({ kind: "whichPiece" }, "pack_which");
            if (!line) return stickerOf === null ? "not_found" : wrongPiece(serial);
            if (elsewhere) {
                put({ ...current, serialAsk: { serial, lineKey: line.key, elsewhere } });
                setNotice(null);
                playErrorBuzz();
                return "pack_serial_ask";
            }
            return addSerial(line.key, serial);
        },
        [addSerial, put, refuse, serialActions, wrongPiece],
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
            const lines = packLines(fresh, barcodes, serialProducts, stickerProducts);
            const saved = lines.some((line) => line.serials) ? await fetchOrderSerials(tenantId, fresh.id) : [];
            put({ order: fresh, lines, confirmed: new Set(), tapped: new Set(), wrongScans: 0, serials: startSerials(lines, saved), serialAsk: null });
            setNotice(null);
            playScanBeep();
            return { result: "pack_open", customer: fresh.customer_name };
        },
        [tenantId, orders, packs, barcodes, serialProducts, stickerProducts, put, onDeskChanged],
    );

    /** One scanned or typed code. Answers what the paired phone should show. */
    const scan = useCallback(
        async (raw: string): Promise<{ result: PackAck; customer?: string }> => {
            const code = extractScannedOrderId(raw);
            if (!code) return { result: "not_found" };
            const current = parcelRef.current;
            try {
                if (current) {
                    const customer = current.order.customer_name;
                    const hit = classifyProductScan(code, current.lines, current.confirmed, barcodes);
                    if (hit.kind === "line") return { result: await confirmLine(hit.key, false), customer };
                    if (hit.kind === "repeat") {
                        playScanBeep();
                        return { result: "pack_line", customer };
                    }
                    if (hit.kind === "wrong") return { result: wrongPiece(code), customer };
                    const awaitsSticker = current.lines.some((line) => line.sticker && serialsLeft(line, current.serials) > 0);
                    if (awaitsSticker && typedOnArabicKeys(code)) return { result: refuse({ kind: "arabicKeys" }, "pack_not_sticker"), customer };
                    // One of the shop's own stickers: it names its product, whichever line waits.
                    const sticker = stickerCodeOf(code);
                    const stickerOf = sticker && (await serialActions.stickerProduct(sticker));
                    if (sticker && stickerOf) return { result: await takeSerial(current.order.id, sticker, stickerOf), customer };
                    // Not a barcode of the shop's and not a label on the desk: the number of the piece in hand.
                    // (A label's code is the long order or receipt number; a short number may be a serial.)
                    const label = findDeskOrder(orders, code);
                    const serial = cleanSerial(code);
                    const target = serialTarget(current.lines, current.confirmed, current.serials);
                    if (serial && target && (!label || String(label.sequence_number) === code)) {
                        const result = target.sticker ? refuse({ kind: "notSticker" }, "pack_not_sticker") : await takeSerial(current.order.id, serial, null);
                        return { result, customer };
                    }
                    // A code no order answers to, while a barcode is still awaited, is a product this parcel does not hold.
                    const awaitsBarcode = current.lines.some((line) => line.barcode !== null && !current.confirmed.has(line.key));
                    if (awaitsBarcode && !label && !(tenantId && (await orderRepository.findByScanRef(tenantId, code)))) return { result: wrongPiece(code), customer };
                }
                return await openOrder(code);
            } catch (err) {
                setNotice({ kind: "failed", message: messageOf(err) });
                playErrorBuzz();
                return { result: "not_found" };
            }
        },
        [barcodes, confirmLine, openOrder, orders, refuse, serialActions, takeSerial, tenantId, wrongPiece],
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
            /** Takes one number back off a line. */
            dropSerial: (lineKey: string, serial: string) => {
                const current = parcelRef.current;
                if (!current) return;
                put({ ...current, serials: new Map(current.serials).set(lineKey, (current.serials.get(lineKey) ?? []).filter((s) => s !== serial)) });
            },
            /** Answers "this number is on another order": keep it, or scan another. */
            answerSerial: (keep: boolean) => {
                const current = parcelRef.current;
                if (!current?.serialAsk) return;
                if (keep) void addSerial(current.serialAsk.lineKey, current.serialAsk.serial);
                else put({ ...current, serialAsk: null });
            },
            /** Closes a fully confirmed parcel although some numbers are missing. */
            packWithoutSerials: () => {
                const current = parcelRef.current;
                if (current && current.lines.every((line) => current.confirmed.has(line.key))) void finish(current);
            },
            cannotPack,
            undo,
            /** Puts the open parcel back, unpacked. */
            leave: () => put(null),
            clearNotice: () => setNotice(null),
        }),
        [parcel, notice, busy, scan, confirmLine, addSerial, finish, cannotPack, undo, put],
    );
}
