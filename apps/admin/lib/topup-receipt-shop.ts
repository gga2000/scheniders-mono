import type { createAdminClient } from "@/lib/admin-supabase";

/**
 * The shop a transfer receipt belongs to, read before a step on it so the
 * step's staff log row names the shop (its page's timeline lists it). Null
 * when there is no such receipt; a failed read throws, before anything changes.
 */
export async function receiptShop(
  supabase: ReturnType<typeof createAdminClient>,
  requestId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("wallet_topup_requests")
    .select("tenant_id")
    .eq("id", requestId)
    .maybeSingle();
  if (error) throw error;
  return data?.tenant_id ?? null;
}
