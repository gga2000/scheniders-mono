import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

/** The merchant app's token shape (apps/platform/lib/prime/address-request). */
export const addressTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{24,64}$/);

export interface AddressRequest {
  orderNumber: string;
  /** What the customer already sent through this link. */
  address: string | null;
  answeredAt: string | null;
}

const rowSchema = z.object({
  address: z.string().nullable(),
  answered_at: z.string().nullable(),
  orders: z.object({ order_id: z.string() }),
});

/**
 * One open address link of this store, or null when the token is unknown,
 * another store's or expired. Only the order's number is read: the page must
 * not tell a stranger holding the link the customer's name, phone or address.
 */
export async function readAddressRequest(tenantId: string, token: string, now: Date): Promise<AddressRequest | null> {
  if (!addressTokenSchema.safeParse(token).success) return null;
  const { data, error } = await createSupabaseServiceClient()
    .from("order_address_requests")
    .select("address, answered_at, orders!inner(order_id)")
    .eq("token", token)
    .eq("tenant_id", tenantId)
    .gt("expires_at", now.toISOString())
    .maybeSingle();
  if (error) throw new Error(`Address link read failed: ${error.message}`);
  if (!data) return null;
  const row = rowSchema.parse(data);
  return { orderNumber: row.orders.order_id, address: row.address, answeredAt: row.answered_at };
}
