import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { PrimeClient } from "@/lib/prime/client";
import type { PrimeMerchant } from "@/lib/prime/shipment-payload";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** Orders shipped longer ago than this are left to the "no record" card: Prime's search will not find them later either. */
const LOOK_BACK_DAYS = 3;
/** Orders looked up in one run, so one bad day at Prime cannot eat the whole run. */
const MAX_LOOKUPS = 20;
/** The part of each hour in which the look-up runs: once per hour at the sync's 15-minute rhythm. */
const LOOKUP_MINUTES = 15;
/** Postgres unique_violation. */
const UNIQUE_VIOLATION = "23505";

/** Whether this status read is the one of the hour that also looks for parcels without a record. */
export function primeLookupDue(now: number): boolean {
    return new Date(now).getUTCMinutes() < LOOKUP_MINUTES;
}

/**
 * Orders on the road with Prime that have no record of their parcel: sent
 * with the Excel file while Prime was not answering, or created at Prime and
 * then not saved here. Nothing reads their status, so they would stay "in
 * transit" for good. Each one is looked up at Prime by its order number, and
 * the parcel found is saved as if it was just sent: the next status read
 * catches it up. Returns how many were found.
 *
 * Refunds and replacements are never looked up: they ship under the original
 * order's number, so the search could answer with the first sale's parcel.
 */
export async function adoptLostParcels(db: ServiceDb, client: PrimeClient, tenantId: string, merchant: PrimeMerchant, now: number): Promise<number> {
    const { data, error } = await db
        .from("orders")
        .select("id, order_id, prime_shipments(id)")
        .eq("tenant_id", tenantId)
        .eq("status", "in_transit")
        .is("deleted_at", null)
        .is("prime_shipments", null)
        .or("delivery_company.is.null,delivery_company.eq.prime")
        .is("courier_name", null)
        .not("is_test", "is", true)
        .not("is_return", "is", true)
        .not("is_replacement", "is", true)
        .gte("updated_at", new Date(now - LOOK_BACK_DAYS * 86_400_000).toISOString())
        .order("updated_at", { ascending: false })
        .limit(MAX_LOOKUPS);
    if (error) throw new Error(error.message);

    let adopted = 0;
    for (const order of data) {
        const receipt = String(order.order_id);
        const caseId = await client.findByReceipt(receipt, merchant.shopId);
        if (caseId === null) continue;
        const { error: insertError } = await db.from("prime_shipments").insert({
            tenant_id: tenantId,
            order_id: order.id,
            receipt_no: receipt,
            case_id: caseId,
            shipment_status: "ONWAY",
        });
        // The desk saved it meanwhile, or another order holds this case: not ours to take.
        if (insertError?.code === UNIQUE_VIOLATION) continue;
        if (insertError) throw new Error(insertError.message);
        adopted += 1;
    }
    return adopted;
}
