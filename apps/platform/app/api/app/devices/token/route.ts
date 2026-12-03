// apps/platform/app/api/app/devices/token/route.ts
//
// The Fermi Android app reporting a new push token on its own, while nobody has
// the app open (Firebase rotates tokens). Auth is the install's own secret, the
// one only that phone holds; it can change the token of that install and
// nothing else. An install that was never linked, or was unlinked, gets 404 and
// sends its token again with the next launch.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { withFailureReport } from "@/lib/job-monitor";
import { AppDeviceTokenSchema } from "@/lib/android-app";
import { deviceSecretMatches, releaseTokenFromOtherDevices } from "@/lib/app-devices-server";

export const dynamic = "force-dynamic";

async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const body = AppDeviceTokenSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    const { deviceId, secret, fcmToken } = body.data;

    const db = createSupabaseServiceClient();
    const { data: device, error: readError } = await db
        .from("app_devices")
        .select("secret_hash")
        .eq("id", deviceId)
        .maybeSingle();
    if (readError) throw new Error(`app_devices read failed: ${readError.message}`);
    // Same answer for "no such install" and "wrong secret": nothing to probe.
    if (!device || !deviceSecretMatches(secret, device.secret_hash)) {
        return NextResponse.json({ error: "Unknown device" }, { status: 404 });
    }

    await releaseTokenFromOtherDevices(fcmToken, deviceId);
    const { error } = await db
        .from("app_devices")
        .update({ fcm_token: fcmToken, last_seen_at: new Date().toISOString() })
        .eq("id", deviceId);
    if (error) throw new Error(`app_devices token update failed: ${error.message}`);

    return NextResponse.json({ ok: true });
}

export const POST = withFailureReport("api/app/devices/token POST", handlePOST);
