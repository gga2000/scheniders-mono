import type { SupabaseClient } from "@supabase/supabase-js";
import { switchOpen } from "@scheniders/shared/plan-features";
import { openingReportDays, reportRangeOf } from "@/lib/analytics/report-days";
import { readReportOrders, reportOrdersSpan } from "@/lib/analytics/report-orders-read";
import type { BootReport } from "@/lib/boot/report";
import type { StoredPeriod } from "@/lib/finance/period";
import { readPlanSwitches } from "@/lib/frame-reads";
import { getRouteRule } from "@/lib/route-permissions";
import { readProfileRow, readTenantAccess } from "@/lib/session-context";

/**
 * The orders the signed-in user's Reports page opens on (`stored`: the period
 * their browser keeps, or null), or null when there are none to send (no shop, or a user who may not open Reports: the rows
 * carry prices). The shop is the one their profile has open, never one the
 * request names, and every read runs under RLS as that user. Throws when a
 * read fails: the page then reads the orders itself.
 */
export async function readBootReport(client: SupabaseClient, userId: string, stored: StoredPeriod | null, now: number): Promise<BootReport | null> {
    const read = await readProfileRow(client, userId);
    if (read.kind === "failed") throw new Error(`profile read failed: ${read.message}`);
    const tenantId = read.kind === "row" ? read.profile.current_tenant_id : null;
    if (read.kind !== "row" || !tenantId) return null;

    const [access, switches] = await Promise.all([
        // A support look-only sign-in is a viewer, who may not open Reports: no need to look it up.
        readTenantAccess(client, { userId, tenantId, platformRole: read.profile.role, isSupportViewer: async () => false }),
        readPlanSwitches(client, tenantId),
    ]);
    if (!access.role || !getRouteRule("/reports")?.roles.includes(access.role)) return null;

    const historyAllowed = switchOpen(switches, "analytics.history") ?? true;
    // The language only moves week presets, and the page opens on none of them by name.
    const range = reportRangeOf(openingReportDays(stored, historyAllowed, "ar", now));
    return { v: 1, userId, tenantId, ...reportOrdersSpan(range), rows: await readReportOrders(client, tenantId, range) };
}
