import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { env } from "@/lib/env";
import { allowlistIncludes, parseTenantAllowlist } from "@/lib/tenant-allowlist";
import { sharedSenderAllows } from "@/lib/interakt";
import { whatsappSendCheck } from "@/lib/whatsapp-wallet";
import {
    AUTOMATIC_SEND_SOURCES,
    FAILING_STREAK,
    autoSendProblem,
    failedInRow,
    type AutoSendStatus,
} from "@/lib/auto-send-health";

export const dynamic = "force-dynamic";

/** Sends read for the failing streak: a few more than the streak, newest first. */
const RECENT_SENDS = FAILING_STREAK + 2;

/**
 * GET /api/settings/auto-send/status
 * Whether the caller's shop's automatic WhatsApp messages are really going
 * out (lib/auto-send-health), and when the last one did. Any member may read
 * it; everything is scoped to the caller's own shop.
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const tenantId = caller.tenantId;
    const db = createSupabaseServiceClient();

    const [sendCheck, recent, lastSent] = await Promise.all([
        whatsappSendCheck(tenantId, "utility"),
        db
            .from("whatsapp_logs")
            .select("status")
            .eq("tenant_id", tenantId)
            .eq("direction", "outbound")
            .in("payload->>source", [...AUTOMATIC_SEND_SOURCES])
            .in("status", ["sent", "failed"])
            .order("created_at", { ascending: false })
            .limit(RECENT_SENDS),
        db
            .from("whatsapp_logs")
            .select("created_at")
            .eq("tenant_id", tenantId)
            .eq("direction", "outbound")
            .eq("status", "sent")
            .in("payload->>source", [...AUTOMATIC_SEND_SOURCES])
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
    ]);
    if (recent.error) return NextResponse.json({ error: recent.error.message }, { status: 500 });
    if (lastSent.error) return NextResponse.json({ error: lastSent.error.message }, { status: 500 });

    const outcomes = (recent.data ?? []).map((row) => (row.status === "sent" ? "sent" : "failed") as "sent" | "failed");
    const status: AutoSendStatus = {
        problem: autoSendProblem({
            sendCheck,
            sharedSenderAllowed: sharedSenderAllows(tenantId),
            storefrontConfirmAllowed: allowlistIncludes(parseTenantAllowlist(env.STOREFRONT_WA_CONFIRM_TENANT_IDS), tenantId),
            recentOutcomes: outcomes,
        }),
        lastSentAt: lastSent.data?.created_at ?? null,
        failedInRow: failedInRow(outcomes),
        // A hand send goes through the same shared sender (lib/interakt sendRefusal); a demo or unknown shop never sends.
        handSendOn: sharedSenderAllows(tenantId) && sendCheck !== "demo" && sendCheck !== "unknown_shop",
    };
    return NextResponse.json(status);
}

export const GET = withFailureReport("api/settings/auto-send/status GET", handleGET);
