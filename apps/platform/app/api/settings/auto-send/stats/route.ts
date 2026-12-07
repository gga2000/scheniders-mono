import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { autoSendStatsSchema } from "@/lib/auto-send-health";

export const dynamic = "force-dynamic";

/** The panel's numbers cover this many days. */
const STATS_DAYS = 30;

/**
 * GET /api/settings/auto-send/stats
 * Last 30 days of the caller's shop's automatic WhatsApp: per message, how
 * many went out and how many of those orders were confirmed after it
 * (whatsapp_auto_send_stats, service role only, called with the caller's own
 * shop). Any member may read it.
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const { data, error } = await createSupabaseServiceClient().rpc("whatsapp_auto_send_stats", {
        _tenant_id: caller.tenantId,
        _days: STATS_DAYS,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ days: STATS_DAYS, ...autoSendStatsSchema.parse(data ?? {}) });
}

export const GET = withFailureReport("api/settings/auto-send/stats GET", handleGET);
