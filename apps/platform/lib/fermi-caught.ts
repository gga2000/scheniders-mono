import { z } from "zod";
import { addDaysToDayKey, baghdadDayKey, baghdadDayStart } from "@/lib/order-window";

/** What Fermi did by itself for the shop (the database function fermi_caught), in the order Home says it. */
export const CAUGHT_KINDS = ["repeat", "refuser", "confirmed"] as const;
export type CaughtKind = (typeof CAUGHT_KINDS)[number];

export const caughtRowSchema = z.object({
    kind: z.enum(CAUGHT_KINDS),
    /** Every order of this kind in the period; the rows are only the latest. */
    total: z.number(),
    id: z.string(),
    order_id: z.string(),
    customer_name: z.string().nullable(),
    at: z.string(),
});
export type CaughtRow = z.infer<typeof caughtRowSchema>;

export interface Caught {
    kind: CaughtKind;
    total: number;
    orders: CaughtRow[];
}

/** One line for each kind that happened. A kind that did not is left out: a zero here says nothing good. */
export function caughtLines(rows: readonly CaughtRow[]): Caught[] {
    return CAUGHT_KINDS.flatMap((kind) => {
        const orders = rows.filter((row) => row.kind === kind);
        return orders.length ? [{ kind, total: orders[0].total, orders }] : [];
    });
}

/** The week Home looks back over: today and the six Baghdad days before it. */
export function caughtSince(now: number): string {
    return new Date(baghdadDayStart(addDaysToDayKey(baghdadDayKey(now), -6))).toISOString();
}
