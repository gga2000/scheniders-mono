import type { createAdminClient } from "@/lib/admin-supabase";
import { SupportTasksSchema, type SupportTask } from "@/lib/support";

/**
 * "My calls due" on the Merchants toolbar: the shops a staff member owns
 * (support_shop_owners) with an open first-week task due by the end of today
 * in Baghdad, late ones included. Read from support_tasks_due(), the same
 * read as the support desk's Today list (GET /api/support/tasks), so the two
 * can never count differently.
 */

/**
 * The shops among `tasks` whose support person is `staffId`, each once, the
 * latest call first (the tasks come ordered by when they fell due).
 */
export function myCallsDueShopIds(tasks: readonly Pick<SupportTask, "tenant_id" | "owner_id">[], staffId: string): string[] {
  const shops = new Set<string>();
  for (const task of tasks) {
    if (task.owner_id === staffId) shops.add(task.tenant_id);
  }
  return [...shops];
}

/** The shop ids of `staffId`'s calls due now. `staffId` is the signed-in person, never a value the browser sent. */
export async function readMyCallsDue(supabase: ReturnType<typeof createAdminClient>, staffId: string): Promise<string[]> {
  const { data, error } = await supabase.rpc("support_tasks_due");
  if (error) throw error;
  return myCallsDueShopIds(SupportTasksSchema.parse(data), staffId);
}
