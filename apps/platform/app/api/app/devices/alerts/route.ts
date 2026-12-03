// apps/platform/app/api/app/devices/alerts/route.ts
//
// The person muting or unmuting new-order ringing on their own phone. Only the
// owner of the install can flip it (user_id match), whatever id is sent.

import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken, createSupabaseServiceClient } from "@/lib/supabase-server";
import { withFailureReport } from "@/lib/job-monitor";
import { AppDeviceAlertsSchema } from "@/lib/android-app";

export const dynamic = "force-dynamic";

async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const raw = request.headers.get("Authorization")?.replace("Bearer ", "");
    if (!raw) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { user, error: authError } = await verifyAccessToken(raw);
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = AppDeviceAlertsSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

    const { data, error } = await createSupabaseServiceClient()
        .from("app_devices")
        .update({ alerts_on: body.data.on })
        .eq("id", body.data.deviceId)
        .eq("user_id", user.id)
        .select("alerts_on")
        .maybeSingle();
    if (error) throw new Error(`app_devices alerts update failed: ${error.message}`);
    if (!data) return NextResponse.json({ error: "Unknown device" }, { status: 404 });

    return NextResponse.json({ ok: true, on: data.alerts_on });
}

export const POST = withFailureReport("api/app/devices/alerts POST", handlePOST);
