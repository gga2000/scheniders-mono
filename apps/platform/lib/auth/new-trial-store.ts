import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

/** How long a store on trial counts as new. */
export const NEW_TRIAL_STORE_HOURS = 24;

const TenantAge = z.object({ status: z.string(), created_at: z.string() });

export type NewTrialStore = { ok: true; newTrial: boolean } | { ok: false; error: string };

/**
 * Whether the store is on trial and opened less than a day ago. Anyone can
 * sign up, and each fresh store used to get every paid allowance in full, so
 * the paid AI meters give such a store half (audit C-02). A store that is not
 * found is not new; a failed read is reported, and the meter refuses then.
 */
export async function readNewTrialStore(tenantId: string, now: number = Date.now()): Promise<NewTrialStore> {
    const { data, error } = await createSupabaseServiceClient()
        .from("tenants")
        .select("status, created_at")
        .eq("id", tenantId)
        .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (data === null) return { ok: true, newTrial: false };
    const tenant = TenantAge.safeParse(data);
    if (!tenant.success) return { ok: false, error: "tenant row has no status or created_at" };
    const ageMs = now - Date.parse(tenant.data.created_at);
    return { ok: true, newTrial: tenant.data.status === "trial" && ageMs < NEW_TRIAL_STORE_HOURS * 60 * 60 * 1000 };
}
