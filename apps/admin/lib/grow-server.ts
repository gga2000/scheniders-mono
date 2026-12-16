import type { PostgrestError } from "@supabase/supabase-js";
import { createAdminClient } from "./admin-supabase";
import { GOAL_KEY, MESSAGE_REFUSALS, readGoal, type Goal } from "./grow";

/** The paying-shops goal, or null when none is set. */
export async function readPayingGoal(): Promise<Goal | null> {
  const { data, error } = await createAdminClient().from("admin_settings").select("value").eq("key", GOAL_KEY).maybeSingle();
  if (error) throw error;
  return readGoal(data?.value ?? null);
}

/**
 * A message function's refusal (a known RAISE from 20261216060300), as the
 * answer the page shows in words; null for a real failure.
 */
export function messageRefusal(error: PostgrestError): { success: false; error: string; detail: string | null } | null {
  const known = (MESSAGE_REFUSALS as readonly string[]).includes(error.message);
  return known ? { success: false, error: error.message, detail: error.details || null } : null;
}
