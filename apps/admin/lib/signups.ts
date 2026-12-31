import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";
import { lastDaysStart } from "@/lib/baghdad-day";
import { CUSTOMER_SHOP } from "@/lib/customer-shops";

/** How many of the newest shops the phone app lists. */
export const SIGNUP_LIST_LIMIT = 30;

const signupShopSchema = z.object({
  id: z.string(),
  display_id: z.number().nullable(),
  business_name: z.string(),
  business_types: z.array(z.string()).nullable(),
  city: z.string().nullable(),
  contact_phone: z.string().nullable(),
  signup_source: z.string().nullable(),
  created_at: z.string(),
});

export const signupsSchema = z.object({
  today: z.number(),
  week: z.number(),
  shops: z.array(signupShopSchema),
});

export type Signups = z.infer<typeof signupsSchema>;
export type SignupShop = Signups["shops"][number];

/**
 * The newest customer shops, for the phone app's Sign-ups page, with how many
 * opened today and in the last 7 days (Baghdad days). The demo store and
 * prospect stores are no customers (lib/customer-shops).
 */
export async function readSignups(supabase: ReturnType<typeof createAdminClient>, now: Date): Promise<Signups> {
  const openedSince = (days: number) =>
    supabase
      .from("tenants")
      .select("id", { count: "exact", head: true })
      .match(CUSTOMER_SHOP)
      .gte("created_at", lastDaysStart(days, now));
  const [list, today, week] = await Promise.all([
    supabase
      .from("tenants")
      .select("id, display_id, business_name, business_types, city, contact_phone, signup_source, created_at")
      .match(CUSTOMER_SHOP)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .limit(SIGNUP_LIST_LIMIT),
    openedSince(1),
    openedSince(7),
  ]);
  const failed = list.error ?? today.error ?? week.error;
  if (failed) throw new Error(`Could not read the new shops: ${failed.message}`);
  return signupsSchema.parse({ today: today.count ?? 0, week: week.count ?? 0, shops: list.data ?? [] });
}
