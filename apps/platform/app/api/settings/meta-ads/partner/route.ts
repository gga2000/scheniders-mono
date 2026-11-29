import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { MetaAdsError } from "@/lib/meta-ads";
import { partnerConfig, sharedAccountsForShop } from "@/lib/meta-ads-partner";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * «I shared it»: the ad accounts shared with Fermi's Meta business that this
 * shop may link (no other shop has them, and their ads go to this shop's
 * store). Tenant admins only, like saving the link. Nothing is saved; Meta
 * gives Fermi's system user read access to the accounts it checks. 404 while
 * sharing is switched off.
 */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const partner = partnerConfig();
    if (!partner) return NextResponse.json({ success: false, error: "Sharing with Fermi is not switched on" }, { status: 404 });

    try {
        const accounts = await sharedAccountsForShop(createSupabaseServiceClient(), caller.tenantId, partner);
        return NextResponse.json({ success: true, accounts });
    } catch (e) {
        // Meta's own words are what the merchant needs to read.
        if (e instanceof MetaAdsError) return NextResponse.json({ success: false, error: e.message }, { status: 400 });
        throw e;
    }
}

export const POST = withFailureReport("api/settings/meta-ads/partner POST", handlePOST);
