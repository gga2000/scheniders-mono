import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { fetchAdAccounts, MetaAdsError } from "@/lib/meta-ads";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
    /** A token the merchant just pasted; left out to list what the saved token can see. */
    accessToken: z.string().trim().min(21).optional(),
});

/**
 * The ad accounts a Meta token can read, so the setup lets the merchant pick
 * one instead of typing its id. Tenant admins only, like saving the link; the
 * token is read here and never sent back. Nothing is saved.
 */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
        return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }

    let accessToken: string;
    if (parsed.data.accessToken) {
        accessToken = parsed.data.accessToken;
    } else {
        const { data, error } = await createSupabaseServiceClient()
            .from("meta_ads_connections")
            .select("access_token")
            .eq("tenant_id", caller.tenantId)
            .maybeSingle();
        if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        // A link shared with Fermi keeps no token of its own: its accounts come from /partner.
        if (!data?.access_token) return NextResponse.json({ success: false, error: "No saved token" }, { status: 404 });
        accessToken = data.access_token;
    }

    try {
        return NextResponse.json({ success: true, accounts: await fetchAdAccounts(accessToken) });
    } catch (e) {
        // Meta's own words (a wrong or expired token) are what the merchant needs to read.
        if (e instanceof MetaAdsError) return NextResponse.json({ success: false, error: e.message }, { status: 400 });
        throw e;
    }
}

export const POST = withFailureReport("api/settings/meta-ads/accounts POST", handlePOST);
