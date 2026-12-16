import type { createAdminClient } from "@/lib/admin-supabase";
import { WindowFactsDbSchema } from "@/lib/shop-window-facts";

type AdminDb = ReturnType<typeof createAdminClient>;

export type WindowOwner = { userId: string; email: string | null };

/**
 * The shop's owner as the window shows it: the first admin member to join,
 * leaving out staff and look-only logins (admin_shop_window_facts). Read on
 * the server for each owner step, so a step never acts on an id the browser
 * sent. null: no such shop, or a shop with no owner login.
 */
export async function readWindowOwner(supabase: AdminDb, tenantId: string): Promise<WindowOwner | null | "failed"> {
  const { data, error } = await supabase.rpc("admin_shop_window_facts", { _tenant_id: tenantId });
  if (error) {
    console.error("[window/owner] read failed:", tenantId, error.message);
    return "failed";
  }
  if (data === null) return null;
  const facts = WindowFactsDbSchema.safeParse(data);
  if (!facts.success) {
    console.error("[window/owner] unexpected answer:", tenantId, facts.error.message);
    return "failed";
  }
  const { user_id, email } = facts.data.owner;
  return user_id ? { userId: user_id, email } : null;
}
