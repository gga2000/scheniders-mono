import { z } from "zod";

/** One order's result at the packing station (table order_packs). */
export const PACK_REASONS = ["out_of_stock", "damaged", "label_unreadable", "other"] as const;
export type PackReason = (typeof PACK_REASONS)[number];

export const ORDER_PACK_COLUMNS = "order_id, state, verified, reason, note, wrong_scans, packed_by, packed_at";

const orderPackRowSchema = z.object({
    order_id: z.string(),
    state: z.enum(["packed", "cannot"]),
    verified: z.enum(["barcode", "photo"]).nullable(),
    reason: z.enum(PACK_REASONS).nullable(),
    note: z.string().nullable(),
    wrong_scans: z.number(),
    packed_by: z.string().nullable(),
    packed_at: z.string(),
});

export interface OrderPack {
    orderId: string;
    state: "packed" | "cannot";
    verified: "barcode" | "photo" | null;
    reason: PackReason | null;
    note: string | null;
    wrongScans: number;
    /** Null once that member's login is gone. */
    packedBy: string | null;
    packedAt: string;
}

export function readOrderPacks(rows: unknown): OrderPack[] {
    return z.array(orderPackRowSchema).parse(rows).map((row) => ({
        orderId: row.order_id,
        state: row.state,
        verified: row.verified,
        reason: row.reason,
        note: row.note,
        wrongScans: row.wrong_scans,
        packedBy: row.packed_by,
        packedAt: row.packed_at,
    }));
}

/** Who packed a set of orders: per person, the ones nobody checked, and the wrong products caught. */
export interface PackSummary {
    /** Packed parcels per member id ("" = a member since removed), most first. */
    byPacker: { packedBy: string; count: number }[];
    packed: number;
    cannot: number;
    /** Orders of the set with no row: shipped without the check. */
    unchecked: number;
    wrongCaught: number;
}

export function summarizePacks(orderIds: readonly string[], packs: ReadonlyMap<string, OrderPack>): PackSummary {
    const counts = new Map<string, number>();
    const summary: PackSummary = { byPacker: [], packed: 0, cannot: 0, unchecked: 0, wrongCaught: 0 };
    for (const id of orderIds) {
        const pack = packs.get(id);
        if (!pack) {
            summary.unchecked += 1;
            continue;
        }
        summary.wrongCaught += pack.wrongScans;
        if (pack.state === "cannot") {
            summary.cannot += 1;
            continue;
        }
        summary.packed += 1;
        const who = pack.packedBy ?? "";
        counts.set(who, (counts.get(who) ?? 0) + 1);
    }
    summary.byPacker = [...counts].map(([packedBy, count]) => ({ packedBy, count })).sort((a, b) => b.count - a.count);
    return summary;
}
