import { hasPassed } from "@/components/settings/billing/billing-format";
import { isBillingExempt } from "@/lib/billing-exempt";
import type { TenantRow } from "@/lib/frame-reads";

/** A real shop whose free week is still running: the days the guide's daily steps are for. */
export function inRunningTrial(tenant: TenantRow | null | undefined): boolean {
    return tenant?.status === "trial" && !isBillingExempt(tenant.plan) && !tenant.is_demo && !!tenant.trial_ends_at && !hasPassed(tenant.trial_ends_at);
}
