import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { PrimeClient } from "@/lib/prime/client";
import type { PrimeConnection } from "@/lib/prime/connection";
import type { PrimeReceived, PrimeReceivedMethod } from "@/lib/prime/money-state";
import { baghdadDayKey } from "@/lib/order-window";
import { actorName } from "@/lib/prime/payment-check";
import { PRIME_STATEMENTS_PAGE } from "@/lib/prime/statement";
import { primeStatementEntry } from "@/lib/prime/statement-load";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** The payments whose money the store said it has in hand (prime_payment_receipts). */
export async function loadPrimeReceived(db: ServiceDb, tenantId: string, paymentIds: readonly number[]): Promise<Map<number, PrimeReceived>> {
    const received = new Map<number, PrimeReceived>();
    if (paymentIds.length === 0) return received;
    const { data, error } = await db
        .from("prime_payment_receipts")
        .select("payment_id, method, received_on, marked_by_name")
        .eq("tenant_id", tenantId)
        .in("payment_id", [...paymentIds]);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
        received.set(Number(row.payment_id), { on: row.received_on, method: row.method as PrimeReceivedMethod, by: row.marked_by_name });
    }
    return received;
}

export type PrimeReceivedOutcome = { kind: "received"; received: PrimeReceived } | { kind: "unknown_payment" } | { kind: "future_day" };

/**
 * «وصلتني الفلوس»: notes that a payment's money is in the store's hands, with
 * the Baghdad day and the way it came. The amount is read from Prime here,
 * never from the request. Ticking again replaces the day and the way.
 */
export async function markPrimeReceived(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    connection: PrimeConnection,
    paymentId: number,
    tick: { on: string; method: PrimeReceivedMethod },
    userId: string,
): Promise<PrimeReceivedOutcome> {
    if (tick.on > baghdadDayKey()) return { kind: "future_day" };
    const receipt = (await client.paymentReceipts(connection.merchantLoginId, 0, PRIME_STATEMENTS_PAGE)).find((r) => r.id === paymentId);
    if (!receipt) return { kind: "unknown_payment" };

    const by = await actorName(db, userId);
    const { error } = await db.from("prime_payment_receipts").upsert(
        {
            tenant_id: tenantId,
            payment_id: paymentId,
            amount: primeStatementEntry(receipt).amount,
            method: tick.method,
            received_on: tick.on,
            marked_by: userId,
            marked_by_name: by,
            marked_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id,payment_id" },
    );
    if (error) throw new Error(error.message);
    return { kind: "received", received: { on: tick.on, method: tick.method, by } };
}

/** Takes the tick back: the money of this payment has not arrived after all. */
export async function unmarkPrimeReceived(db: ServiceDb, tenantId: string, paymentId: number): Promise<void> {
    const { error } = await db.from("prime_payment_receipts").delete().eq("tenant_id", tenantId).eq("payment_id", paymentId);
    if (error) throw new Error(error.message);
}
