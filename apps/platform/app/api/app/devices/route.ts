// apps/platform/app/api/app/devices/route.ts
//
// POST   links a Fermi Android app install to the signed-in person and their
//        active store, so new orders ring that phone.
// DELETE unlinks it (signing out on the phone), so it stops ringing for them.
//
// Auth: the person's bearer token. The store is their resolved active
// membership, never a value from the client. Writes use the service role
// because the browser has no write grant on app_devices at all.
// docs/superpowers/specs/2026-12-04-android-order-alerts-design.md

import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken, createSupabaseServiceClient } from "@/lib/supabase-server";
import { resolveActiveTenant } from "@/lib/auth/resolve-active-tenant";
import { withFailureReport } from "@/lib/job-monitor";
import { AppDeviceLinkSchema, AppDeviceUnlinkSchema } from "@/lib/android-app";
import { deviceSecretMatches, hashDeviceSecret, releaseTokenFromOtherDevices } from "@/lib/app-devices-server";

export const dynamic = "force-dynamic";

async function bearerUser(request: NextRequest) {
    const raw = request.headers.get("Authorization")?.replace("Bearer ", "");
    if (!raw) return null;
    const { user, error } = await verifyAccessToken(raw);
    return error || !user ? null : user;
}

async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const user = await bearerUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = AppDeviceLinkSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    const link = body.data;

    const active = await resolveActiveTenant(user.id);
    if (!active.ok) return NextResponse.json({ error: active.error }, { status: active.status });
    if (active.readOnly) return NextResponse.json({ error: "Read-only session" }, { status: 403 });

    const db = createSupabaseServiceClient();
    const { data: existing, error: readError } = await db
        .from("app_devices")
        .select("user_id, secret_hash, alerts_on")
        .eq("id", link.deviceId)
        .maybeSingle();
    if (readError) throw new Error(`app_devices read failed: ${readError.message}`);

    // The install id is the phone's own; only the phone that made it knows the
    // secret. A different secret means someone is trying to take the id over.
    if (existing && !deviceSecretMatches(link.secret, existing.secret_hash)) {
        return NextResponse.json({ error: "Device mismatch" }, { status: 409 });
    }

    if (link.fcmToken) await releaseTokenFromOtherDevices(link.fcmToken, link.deviceId);

    const { error: upsertError } = await db.from("app_devices").upsert(
        {
            id: link.deviceId,
            user_id: user.id,
            tenant_id: active.tenantId,
            secret_hash: hashDeviceSecret(link.secret),
            fcm_token: link.fcmToken,
            app_version: link.appVersion,
            device_label: link.label,
            // A phone handed to someone else rings for them by default; the
            // same person keeps the choice they made.
            alerts_on: existing && existing.user_id === user.id ? existing.alerts_on : true,
            last_seen_at: new Date().toISOString(),
        },
        { onConflict: "id" },
    );
    if (upsertError) throw new Error(`app_devices upsert failed: ${upsertError.message}`);

    return NextResponse.json({ ok: true, ringing: link.fcmToken !== null });
}

async function handleDELETE(request: NextRequest): Promise<NextResponse> {
    const user = await bearerUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = AppDeviceUnlinkSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

    const { error } = await createSupabaseServiceClient()
        .from("app_devices")
        .delete()
        .eq("id", body.data.deviceId)
        .eq("user_id", user.id);
    if (error) throw new Error(`app_devices delete failed: ${error.message}`);

    return NextResponse.json({ ok: true });
}

export const POST = withFailureReport("api/app/devices POST", handlePOST);
export const DELETE = withFailureReport("api/app/devices DELETE", handleDELETE);
