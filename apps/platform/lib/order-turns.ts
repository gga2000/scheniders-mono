import { supabase } from "@/lib/supabase";
import type { Order } from "@/types/order";

/**
 * Two changes to one order made before the first is answered start from the
 * same version, so the second was refused as somebody else's edit. Here the
 * second waits for the first and then starts from what the first made.
 */

export interface LandedWrite {
    /** The version the write was based on. */
    base: number;
    /** The version the server answered with. */
    version: number;
}

/** What a change based on `base` must be based on after `before` landed. */
export async function versionAfter(orderId: string, base: number, before: LandedWrite | null): Promise<number> {
    if (!before || before.base !== base) return base;
    const { data, error } = await supabase.from("orders").select("version").eq("id", orderId).maybeSingle();
    if (error) throw error;
    const now: unknown = data?.version;
    // Our write raises the version once, and the database's own history step
    // may raise it once more. Any further, and somebody else changed the order:
    // the old base then makes the server refuse, as it should.
    return typeof now === "number" && now <= before.version + 1 ? now : base;
}

const lastTurn = new Map<string, Promise<LandedWrite | null>>();

/** Run `write` after this page's earlier writes to the same order, from the version they left. */
export async function inTurn(orderId: string, base: number | undefined, write: (version: number | undefined) => Promise<Order>): Promise<Order> {
    const before = lastTurn.get(orderId) ?? Promise.resolve(null);
    const result = before.then(async (landed) => write(base === undefined ? undefined : await versionAfter(orderId, base, landed)));
    const turn = result.then(
        (order): LandedWrite | null => (base === undefined || order.version === undefined ? null : { base, version: order.version }),
        () => before,
    );
    lastTurn.set(orderId, turn);
    try {
        return await result;
    } finally {
        if (lastTurn.get(orderId) === turn) lastTurn.delete(orderId);
    }
}
