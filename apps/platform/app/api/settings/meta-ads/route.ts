import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { FIRST_SYNC_WINDOW_DAYS, syncMetaAdsForTenant } from "@/lib/meta-ads-sync";
import { fetchTokenHealth, MetaAdsError, type TokenHealth } from "@/lib/meta-ads";
import { partnerConfig, sharedAccountsForShop } from "@/lib/meta-ads-partner";
import { withFailureReport } from "@/lib/job-monitor";
import { planLockedBody, shopHasFeature } from "@/lib/plan-gate";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const usdToIqd = z.number().int().min(1000).max(3000);

const connectSchema = z.object({
    adAccountId: z.string().regex(/^[0-9]{5,20}$/, "Digits only, no act_ prefix"),
    /** "partner": an account the shop shared with Fermi; no token of its own. */
    link: z.enum(["token", "partner"]).default("token"),
    /** Left out to keep the saved token while picking another of its accounts. */
    accessToken: z.string().trim().min(21).optional(),
    usdToIqd,
});

const rateSchema = z.object({ usdToIqd });

type Db = ReturnType<typeof createSupabaseServiceClient>;

/** Connecting and syncing Meta ads is a Team tool; null when the shop's plan has it. */
async function refuseWithoutAdsPlan(db: Db, tenantId: string): Promise<NextResponse | null> {
    const plan = await shopHasFeature(db, tenantId, "ads.meta");
    if (!plan.ok) return NextResponse.json({ success: false, error: plan.error }, { status: 500 });
    if (!plan.allowed) return NextResponse.json({ success: false, ...planLockedBody("ads.meta") }, { status: 403 });
    return null;
}

/**
 * Masked status. The token is never returned; only Meta's verdict on it (`tokenHealth`, null when Meta
 * could not be asked, and for an account shared with Fermi, whose token is Fermi's to keep). `partner` is
 * Fermi's Meta business id while sharing is switched on (merchants type it into Meta), else null.
 * Any member may see it (page shows sync health).
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;

    const partner = partnerConfig();
    const sharing = partner ? { businessId: partner.businessId } : null;
    const { data, error } = await createSupabaseServiceClient()
        .from("meta_ads_connections")
        .select("ad_account_id, link_kind, access_token, usd_to_iqd, is_active, last_synced_at, last_error")
        .eq("tenant_id", caller.tenantId)
        .maybeSingle();
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ success: true, connection: null, tokenHealth: null, partner: sharing });

    const { access_token: accessToken, ...connection } = data;
    let tokenHealth: TokenHealth | null = null;
    if (accessToken) {
        try {
            tokenHealth = await fetchTokenHealth(accessToken);
        } catch {
            // Meta unreachable or refusing: report "unknown" rather than failing the status call.
            tokenHealth = null;
        }
    }
    return NextResponse.json({ success: true, connection, tokenHealth, partner: sharing });
}

/**
 * Save credentials (tenant admins only), then run a first sync so a bad token
 * fails loudly now. A new shop, or a newly picked ad account, pulls 90 days so
 * the page opens with history; a reconnect of the same account pulls the usual week.
 * An account shared with Fermi is checked again here, never taken on the
 * browser's word: still shared, no other shop has it, its ads go to this shop's store.
 */
async function handlePUT(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    const parsed = connectSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
        return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }
    const { adAccountId, link, usdToIqd } = parsed.data;

    const db = createSupabaseServiceClient();
    const locked = await refuseWithoutAdsPlan(db, caller.tenantId);
    if (locked) return locked;
    const { data: before, error: readError } = await db
        .from("meta_ads_connections")
        .select("ad_account_id, link_kind, access_token")
        .eq("tenant_id", caller.tenantId)
        .maybeSingle();
    if (readError) return NextResponse.json({ success: false, error: readError.message }, { status: 500 });

    let accessToken: string | null = null;
    if (link === "partner") {
        const partner = partnerConfig();
        if (!partner) return NextResponse.json({ success: false, error: "Sharing with Fermi is not switched on" }, { status: 404 });
        // Meta's own words (the share was taken back) are what the merchant needs to read.
        const mine = await sharedAccountsForShop(db, caller.tenantId, partner).catch((e: unknown) => {
            if (e instanceof MetaAdsError) return e;
            throw e;
        });
        if (mine instanceof MetaAdsError) return NextResponse.json({ success: false, error: mine.message }, { status: 400 });
        if (!mine.some((a) => a.id === adAccountId)) {
            return NextResponse.json({ success: false, error: "not_your_shared_account" }, { status: 403 });
        }
    } else {
        // A new token, or the saved one while picking another account it reads (never Fermi's).
        accessToken = parsed.data.accessToken ?? (before?.link_kind === "token" ? before.access_token : null);
        if (!accessToken) return NextResponse.json({ success: false, error: "Paste an access token" }, { status: 400 });
    }
    const firstSync = before?.ad_account_id !== adAccountId;

    const { error } = await db.from("meta_ads_connections").upsert(
        {
            tenant_id: caller.tenantId,
            ad_account_id: adAccountId,
            link_kind: link,
            access_token: accessToken,
            usd_to_iqd: usdToIqd,
            is_active: true,
            last_error: null,
            updated_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id" },
    );
    // 23505: another shop claimed this shared account a moment ago (meta_ads_connections_partner_account_once).
    if (error?.code === "23505") return NextResponse.json({ success: false, error: "not_your_shared_account" }, { status: 409 });
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

    const outcome = await syncMetaAdsForTenant(
        db,
        { tenant_id: caller.tenantId, ad_account_id: adAccountId, link_kind: link, access_token: accessToken, usd_to_iqd: usdToIqd },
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
    const locked = await refuseWithoutAdsPlan(db, caller.tenantId);
    if (locked) return locked;
    const { data: conn, error } = await db
        .from("meta_ads_connections")
        .select("tenant_id, ad_account_id, link_kind, access_token, usd_to_iqd, last_synced_at")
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
