"use client";

import { useMemo } from "react";
import { usePermission } from "@/hooks/use-permission";
import { useOrderSerials, useSerialActions, useSerialProducts, type SerialElsewhere } from "@/hooks/use-order-serials";
import { PERMISSIONS } from "@/lib/permissions";
import { cleanSerial, needsSerials, serialKey, serialLineKey, serialsByLine, stickerCodeOf, typedOnArabicKeys, type SerialLine } from "@/lib/serials/serials";
import type { Order } from "@/types/order";

/** Statuses where the piece is picked or gone, so its number can be known. */
const HAS_PIECE = new Set(["confirmed", "in_transit", "delivered", "completed", "return_pending"]);

export type AddSerialResult =
    | { kind: "added" }
    /** Nothing in it, or longer than any number. */
    | { kind: "empty" }
    | { kind: "twice" }
    | { kind: "elsewhere"; serial: string; order: SerialElsewhere }
    /** A sticker of another product, or a product checked by sticker given any other code. */
    | { kind: "notSticker" }
    /** Its sticker was scanned with the computer's keyboard on Arabic. */
    | { kind: "arabicKeys" };

export interface LineSerialsView {
    serials: readonly string[];
    /** Pieces still without a number that can take one now; 0 also when this member may not write. */
    missing: number;
    /** The number is the code of the Fermi sticker on the piece. */
    sticker: boolean;
}

/**
 * The serial numbers of an order's lines for the order window: what each line
 * shows, and writing one number at a time. A number saves at once, on its own;
 * it is not part of the order's edit, so packing and editing never collide.
 */
export function useOrderLineSerials(order: Order, lines: readonly SerialLine[]) {
    const { can } = usePermission();
    const { tracked, stickers } = useSerialProducts();
    const { data: rows } = useOrderSerials(order);
    const actions = useSerialActions();
    const canWrite = can(PERMISSIONS.EDIT_ORDERS) && !order.is_return && HAS_PIECE.has(order.status);

    const views = useMemo<LineSerialsView[]>(() => {
        const { byLine } = serialsByLine(lines, rows ?? []);
        return lines.map((line, index) => ({
            serials: byLine[index],
            missing: rows && canWrite && needsSerials(line, tracked) ? Math.max(0, line.quantity - byLine[index].length) : 0,
            sticker: needsSerials(line, stickers),
        }));
    }, [lines, rows, tracked, stickers, canWrite]);

    /** The whole list of this line's product and size: what a save replaces. */
    const listOf = (line: SerialLine) => (rows ?? []).filter((row) => serialLineKey(row) === serialLineKey(line)).map((row) => row.serial);
    const write = async (line: SerialLine, serials: string[]) => {
        if (!line.product_id) return;
        await actions.save(order.id, { productId: line.product_id, variantId: line.variant_id ?? null, serials });
    };

    return {
        views,
        canWrite,
        /** Adds one number; a number another customer's order still has is asked about first, unless `sure`. */
        add: async (line: SerialLine, raw: string, sure = false): Promise<AddSerialResult> => {
            const needsSticker = needsSerials(line, stickers);
            if (needsSticker && typedOnArabicKeys(raw)) return { kind: "arabicKeys" };
            const typed = cleanSerial(raw);
            if (!typed) return { kind: "empty" };
            if ((rows ?? []).some((row) => serialKey(row.serial) === serialKey(typed))) return { kind: "twice" };
            // A sticker goes on its own product only, and a product checked by sticker takes no other code:
            // the buyer who scans it would read that the shop never sold the piece.
            const code = stickerCodeOf(raw);
            const stickerOf = code && (await actions.stickerProduct(code));
            if (stickerOf ? stickerOf !== line.product_id : needsSticker) return { kind: "notSticker" };
            const serial = (stickerOf && code) || typed;
            const elsewhere = sure ? null : await actions.findElsewhere(serial, order.id);
            if (elsewhere) return { kind: "elsewhere", serial, order: elsewhere };
            await write(line, [...listOf(line), serial]);
            return { kind: "added" };
        },
        drop: (line: SerialLine, serial: string) => write(line, listOf(line).filter((s) => s !== serial)),
    };
}
