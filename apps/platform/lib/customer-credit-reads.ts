import type { SupabaseClient } from "@supabase/supabase-js";
import { creditCardSchema, type CreditCard } from "@/lib/customer-credit";

/**
 * What a number holds and what this person may do with it. `number` is a
 * creditPhone(). A GET: Claude's own requests may write nothing they are not
 * listed for (mcp_request_guard), and that is every POST.
 */
export async function readCreditCard(db: SupabaseClient, tenantId: string, number: string): Promise<CreditCard> {
    const { data, error } = await db.rpc("customer_credit_card", { p_tenant_id: tenantId, p_phone: number }, { get: true });
    if (error) throw error;
    return creditCardSchema.parse(data);
}

/** The sorry credit an order took. Its discount holds it, so never more than that discount is the customer's (customer_credit_held). */
export async function readOrderCredit(db: SupabaseClient, tenantId: string, orderId: string): Promise<number> {
    const { data, error } = await db.from("customer_credit_uses").select("amount_iqd").eq("tenant_id", tenantId).eq("order_id", orderId);
    if (error) throw error;
    return data.reduce((sum, use) => sum + use.amount_iqd, 0);
}
