import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeShopName, SHOP_NAME_MAX } from "@scheniders/shared";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { assertNotBlocked, blockedResponseBody, TenantBlockedError } from "@/lib/restrictions";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

/* ─────────────────────────────────────────────────────────────────── */
/* The shop's name and logo: the one save                               */
/* ─────────────────────────────────────────────────────────────────── */
/*
 * PATCH /api/tenant/identity   (tenant admin)
 *   Body: { name?: string, logo_url?: string | null }
 *   A field left out stays as it is; logo_url null removes the logo.
 *
 * Settings › Store info and the setup guide's shop card both save here
 * (lib/shop-identity.ts). set_shop_identity writes, in one transaction:
 * the live store config's brand_kit.identity (the storefront shows it at
 * once), the draft when the shop has one (never a new draft, so nothing else
 * in it goes live), and tenants.business_name / branding.logo_url, which the
 * rest of the app reads (migration 20261129205244). The store editor's own
 * identity field stays a draft edit; publishing it updates the same columns.
 *
 * The shop is the caller's active, membership-verified shop
 * (requireRequestCaller), never one named in the request. Renaming the shop
 * is a store setting: admins only, as in Settings, and locked while the bill
 * is unpaid (Fermi A1).
 */

/** Room for spaces the save squeezes out; the name itself is checked after. */
const RAW_NAME_MAX = SHOP_NAME_MAX * 4;
const LOGO_URL_MAX = 2048;

const bodySchema = z.object({
    name: z.string().max(RAW_NAME_MAX).optional(),
    logo_url: z.string().max(LOGO_URL_MAX).nullable().optional(),
});

const savedSchema = z.object({
    name: z.string().nullable(),
    set_logo: z.boolean(),
    logo_url: z.string().nullable(),
    live: z.boolean(),
    draft: z.boolean(),
});

/** A logo is a web address (http or https), never a script or data URL. */
function isLogoAddress(raw: string): boolean {
    try {
        const url = new URL(raw);
        return url.protocol === "https:" || url.protocol === "http:";
    } catch {
        return false;
    }
}

function refuse(status: number, error: string, extra: Record<string, unknown> = {}): NextResponse {
    return NextResponse.json({ success: false, error, ...extra }, { status });
}

let _admin: ReturnType<typeof createSupabaseServiceClient> | null = null;
const admin = () => (_admin ??= createSupabaseServiceClient());

async function handlePATCH(request: Request): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;

    let raw: unknown;
    try {
        raw = await request.json();
    } catch {
        return refuse(400, "Invalid JSON body");
    }
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) return refuse(400, "Bad payload");

    const name = parsed.data.name === undefined ? undefined : normalizeShopName(parsed.data.name);
    const logo = parsed.data.logo_url === undefined ? undefined : parsed.data.logo_url?.trim() || null;
    if (name === undefined && logo === undefined) {
        return refuse(422, "Nothing to save", { reason: "empty" });
    }
    if (name !== undefined && name.length === 0) {
        return refuse(422, "The shop name is empty", { reason: "name_empty" });
    }
    if (name !== undefined && name.length > SHOP_NAME_MAX) {
        return refuse(422, "The shop name is too long", { reason: "name_too_long", max: SHOP_NAME_MAX });
    }
    if (logo && !isLogoAddress(logo)) {
        return refuse(422, "Invalid logo address", { reason: "logo" });
    }

    // A paused shop's store is frozen (the tenants trigger refuses it too).
    try {
        await assertNotBlocked(caller.tenantId, "storefront_writes");
    } catch (err) {
        if (err instanceof TenantBlockedError) return NextResponse.json(blockedResponseBody(err), { status: 423 });
        throw err;
    }

    const { data, error } = await admin().rpc("set_shop_identity", {
        p_tenant_id: caller.tenantId,
        p_name: name ?? null,
        p_set_logo: logo !== undefined,
        p_logo_url: logo ?? null,
    });
    if (error) {
        if (error.code === "55000") {
            // Nothing written: the shop has no store config to keep its name in.
            return refuse(409, "The shop has no store yet", { code: "no_store_config" });
        }
        if (error.code === "22023") return refuse(422, "Invalid shop name or logo", { reason: "invalid" });
        if (error.code === "P0002") return refuse(404, "Shop not found");
        if (error.code === "P0001" && error.hint?.startsWith("TENANT_PAUSED")) {
            return refuse(423, "The shop is paused", { code: "TENANT_PAUSED" });
        }
        console.error("[tenant/identity] set_shop_identity failed:", error);
        return refuse(500, "Save failed");
    }

    const saved = savedSchema.safeParse(data);
    if (!saved.success) {
        console.error("[tenant/identity] unexpected set_shop_identity result:", data);
        return refuse(500, "Save failed");
    }
    return NextResponse.json({ success: true, data: saved.data });
}

export const PATCH = withFailureReport("api/tenant/identity PATCH", handlePATCH);
