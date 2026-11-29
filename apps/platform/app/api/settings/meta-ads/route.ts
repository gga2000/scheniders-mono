import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { FIRST_SYNC_WINDOW_DAYS, syncMetaAdsForTenant } from "@/lib/meta-ads-sync";
import { fetchTokenHealth, type TokenHealth } from "@/lib/meta-ads";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const usdToIqd = z.number().int().min(1000).max(3000);

const connectSchema = z.object({
    adAccountId: z.string().regex(/^[0-9]{5,20}$/, "Digits only, no act_ prefix"),
    /** Left out to keep the saved token while picking another of its accounts. */
    accessToken: z.string().trim().min(21).optional(),
    usdToIqd,
});

const rateSchema = z.object({ usdToIqd });

/**
 * Masked status. The token is never returned; only Meta's verdict on it (`tokenHealth`, null when Meta
 * could not be asked). Any member may see it (page shows sync health).
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;

    const { data, error } = await createSupabaseServiceClient()
        .from("meta_ads_connections")
        .select("ad_account_id, access_token, usd_to_iqd, is_active, last_synced_at, last_error")
        .eq("tenant_id", caller.tenantId)
        .maybeSingle();
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ success: true, connection: null, tokenHealth: null });

    const { access_token: accessToken, ...connection } = data;
    let tokenHealth: TokenHealth | null = null;
    try {
        tokenHealth = await fetchTokenHealth(accessToken);
    } catch {
        // Meta unreachable or refusing: report "unknown" rather than failing the status call.
        tokenHealth = null;
    }
    return NextResponse.json({ success: true, connection, tokenHealth });
}

/**
 * Save credentials (tenant admins only), then run a first sync so a bad token
 * fails loudly now. A new shop, or a newly picked ad account, pulls 90 days so
 * the page opens with history; a reconnect of the same account pulls the usual week.
 */
async function handlePUT(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const parsed = connectSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
        return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }
    const { adAccountId, usdToIqd } = parsed.data;

    const db = createSupabaseServiceClient();
    const { data: before, error: readError } = await db
        .from("meta_ads_connections")
        .select("ad_account_id, access_token")
        .eq("tenant_id", caller.tenantId)
        .maybeSingle();
    if (readError) return NextResponse.json({ success: false, error: readError.message }, { status: 500 });
    const accessToken = parsed.data.accessToken ?? before?.access_token;
    if (!accessToken) return NextResponse.json({ success: false, error: "Paste an access token" }, { status: 400 });
    const firstSync = before?.ad_account_id !== adAccountId;

    const { error } = await db.from("meta_ads_connections").upsert(
        {
            tenant_id: caller.tenantId,
            ad_account_id: adAccountId,
            access_token: accessToken,
            usd_to_iqd: usdToIqd,
            is_active: true,
            last_error: null,
            updated_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id" },
    );
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

    const outcome = await syncMetaAdsForTenant(
        db,
        { tenant_id: caller.tenantId, ad_account_id: adAccountId, access_token: accessToken, usd_to_iqd: usdToIqd },
        new Date(),
        firstSync ? FIRST_SYNC_WINDOW_DAYS : undefined,
    );
    return NextResponse.json({ success: outcome.ok, rows: outcome.rows, error: outcome.error });
}

/** Change the dollar rate (tenant admins only). Days already synced keep the rate they were priced at, except the week the next sync re-pulls. */
async function handlePATCH(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const parsed = rateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
        return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }
    const { data, error } = await createSupabaseServiceClient()
        .from("meta_ads_connections")
        .update({ usd_to_iqd: parsed.data.usdToIqd, updated_at: new Date().toISOString() })
        .eq("tenant_id", caller.tenantId)
        .select("tenant_id");
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    if (!data || data.length === 0) return NextResponse.json({ success: false, error: "Meta Ads is not connected" }, { status: 404 });
    return NextResponse.json({ success: true });
}

/** Auto-refresh calls skip Meta when the last sync is newer than this; "Sync now" passes ?force=1. */
const AUTO_SYNC_MIN_AGE_MS = 4 * 60_000;

/** Sync (tenant admins only). Throttled unless ?force=1, so a page left open cannot hammer Meta. */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const db = createSupabaseServiceClient();
    const { data: conn, error } = await db
        .from("meta_ads_connections")
        .select("tenant_id, ad_account_id, access_token, usd_to_iqd, last_synced_at")
        .eq("tenant_id", caller.tenantId)
        .eq("is_active", true)
        .maybeSingle();
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    if (!conn) return NextResponse.json({ success: false, error: "Meta Ads is not connected" }, { status: 404 });

    const force = new URL(request.url).searchParams.get("force") === "1";
    const age = conn.last_synced_at ? Date.now() - new Date(conn.last_synced_at).getTime() : Infinity;
    if (!force && age < AUTO_SYNC_MIN_AGE_MS) {
        return NextResponse.json({ success: true, rows: 0, skipped: true });
    }

    const outcome = await syncMetaAdsForTenant(db, conn);
    return NextResponse.json({ success: outcome.ok, rows: outcome.rows, error: outcome.error });
}

export const GET = withFailureReport("api/settings/meta-ads GET", handleGET);
export const PUT = withFailureReport("api/settings/meta-ads PUT", handlePUT);
export const PATCH = withFailureReport("api/settings/meta-ads PATCH", handlePATCH);
export const POST = withFailureReport("api/settings/meta-ads POST", handlePOST);
