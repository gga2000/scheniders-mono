import type { PrimeClient } from "@/lib/prime/client";
import { primeHistoryTime } from "@/lib/prime/track";

/** Statuses that say the trip reached the customer. */
const FINISHED: ReadonlySet<string> = new Set(["DELIVERED", "PART_DELIVERED", "DELIVERED_CHANGE_PRICE"]);

/**
 * When Prime finished a parcel, from its own history: the first movement of
 * its last run of finished statuses, so a later office step (cash handed in)
 * does not push the day. Null when Prime's history does not say, or could not
 * be read: the caller then has the time the link saw the change, which is
 * right to within one read.
 */
export async function primeFinishedAt(client: PrimeClient, caseId: number): Promise<string | null> {
    // The day is a detail of closing the parcel: a history Prime cannot give must not keep it open.
    const moves = await client.caseHistory(Number(caseId)).catch(() => []);
    let at: string | null = null;
    for (const move of moves) {
        if (!move.status || !FINISHED.has(move.status)) at = null;
        else if (at === null && move.enteredAt) at = primeHistoryTime(move.enteredAt);
    }
    return at !== null && Date.parse(at) <= Date.now() ? at : null;
}

/**
 * The day field an order closed by Prime carries: when the refund was paid at
 * the door, or when the sale was delivered. Empty without a day, so the
 * database stamps the moment of the write.
 */
export function finishDayPatch(order: { is_return?: boolean | null }, finishedAt: string | null): { refund_paid_at?: string; delivered_at?: string } {
    if (finishedAt === null) return {};
    return order.is_return ? { refund_paid_at: finishedAt } : { delivered_at: finishedAt };
}
