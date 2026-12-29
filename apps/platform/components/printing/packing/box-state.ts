// What stands in the packing station's box: the open parcel's confirmed pieces,
// and after it is saved the same box, until the next label. Kept apart from the
// drawing (packing-box.tsx), which only shows this state.

import type { OpenParcel } from "@/hooks/use-packing-station";
import { labelReceiptNumber } from "@/lib/dispatch-label";
import { serialsLeft, type PackLine } from "@/lib/packing/pack-scan";

/** Pieces of one line shown in the box: more of the same photo says nothing new. */
const MOST_COPIES = 3;

export interface BoxPiece {
    /** Its place in line: 0 is the first piece that went in. */
    n: number;
    lineKey: string;
    /** 0, 1, 2: which of the line's pieces this is. */
    copy: number;
    imageUrl: string | null;
}

export interface PackBox {
    /** Goes up with every new box, so a used one is never emptied in front of the packer. */
    round: number;
    orderId: string | null;
    orderNumber: string;
    pieces: readonly BoxPiece[];
    /** Saved: the parcel is kept as packed, and the box shuts once its last piece is in. */
    state: "open" | "saved" | "shut";
}

export const FIRST_BOX: PackBox = { round: 0, orderId: null, orderNumber: "", pieces: [], state: "open" };

/** An empty box in place of this one; an empty one simply stays. */
export function newBox(box: PackBox): PackBox {
    const used = box.pieces.length > 0 || box.state !== "open";
    return { ...FIRST_BOX, round: used ? box.round + 1 : box.round };
}

/** The box after the station moved on. Returns the same object when nothing in it changed. */
export function nextBox(box: PackBox, parcel: OpenParcel | null, packedId: string | null): PackBox {
    if (!parcel) {
        if (box.orderId === null || box.state !== "open") return box;
        return packedId === box.orderId ? { ...box, state: "saved" } : newBox(box);
    }
    if (box.orderId !== parcel.order.id || box.state !== "open") {
        const orderNumber = labelReceiptNumber(parcel.order.order_id);
        return { ...newBox(box), orderId: parcel.order.id, orderNumber, pieces: fill([], parcel) };
    }
    const pieces = fill(box.pieces, parcel);
    return pieces === box.pieces ? box : { ...box, pieces };
}

/** A tracked product goes in with each number that is read off it, any other as soon as its line is confirmed. */
function countIn(parcel: OpenParcel, line: PackLine): number {
    if (!parcel.confirmed.has(line.key)) return 0;
    return Math.min(MOST_COPIES, Math.ceil(line.quantity - serialsLeft(line, parcel.serials)));
}

function fill(pieces: readonly BoxPiece[], parcel: OpenParcel): readonly BoxPiece[] {
    const counts = new Map(parcel.lines.map((line) => [line.key, countIn(parcel, line)]));
    const stay = pieces.filter((piece) => piece.copy < (counts.get(piece.lineKey) ?? 0));
    let n = stay.length > 0 ? stay[stay.length - 1].n : -1;
    const come = parcel.lines.flatMap((line) => {
        const already = stay.filter((piece) => piece.lineKey === line.key).length;
        return Array.from({ length: (counts.get(line.key) ?? 0) - already }, (_, i) => ({ n: ++n, lineKey: line.key, copy: already + i, imageUrl: line.imageUrl }));
    });
    return come.length === 0 && stay.length === pieces.length ? pieces : [...stay, ...come];
}
